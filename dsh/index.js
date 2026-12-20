// DSH plugin: 语音TTS — host 半边。管理配置、拉起后端、提供 /dsh-voice-tts/* 路由。
import { spawn } from 'node:child_process'
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { homedir } from 'node:os'
import { Readable } from 'node:stream'
import z from '@deepseek-ai/schemastery'
import {
  activateVoice,
  cancelDownload,
  getTask,
  listCategories,
  listInstalled,
  listModels,
  listSubcategories,
  removeVoice,
  startDownload,
} from './voices.js'

const ZH = 'zh'
const LANGS = ['zh', 'en', 'ja', 'ko', 'yue', 'auto']

/** Plugin config schema — rendered as the 语音TTS settings section. */
export const Config = z.object({
  provider: z
    .union([z.const('gpt-sovits')])
    .description('TTS 后端 / backend engine')
    .default('gpt-sovits'),
  apiUrl: z
    .string()
    .description('后端地址 / backend base URL (e.g. http://127.0.0.1:9880)')
    .default('http://127.0.0.1:9880'),
  autoStart: z
    .boolean()
    .description('dsh 启动时自动拉起后端，且点 🔊 时可冷启动 / start the backend with dsh')
    .default(true),
  streaming: z
    .boolean()
    .description('流式播放：边合成边出声，首句更快 / stream audio as it is synthesized')
    .default(true),
  appDir: z
    .string()
    .description('后端工作目录（相对权重路径的基准）/ backend working directory')
    .default('C:\\Users\\29461\\GPT-SoVITS-Official\\app'),
  voiceDir: z
    .string()
    .description('音色库安装根目录，音色包解压到它的 v4/ 下 / voice library root')
    .default('C:\\Users\\29461\\GPT-SoVITS-Official'),
  pythonExe: z
    .string()
    .description('后端 Python 解释器 / python executable used to launch the backend')
    .default('C:\\Users\\29461\\anaconda3\\envs\\GPTSoVits\\python.exe'),
  serverScript: z.string().description('启动脚本 / entry script').default('api_v2.py'),
  serverConfig: z
    .string()
    .description('推理配置（相对 appDir）/ inference config, relative to appDir')
    .default('GPT_SoVITS/configs/tts_infer.yaml'),
  startTimeoutMs: z
    .number()
    .description('等待后端就绪的超时(毫秒)，模型加载通常 20~60 秒 / readiness timeout')
    .default(180000),
  refAudioPath: z
    .string()
    .description('参考音频路径，决定音色 / reference audio path (defines the voice)')
    .default(
      'C:\\Users\\29461\\GPT-SoVITS-Official\\v4\\菲比_ZH\\reference_audios\\中文\\emotions\\【默认】在此之前，请您务必继续享受旅居拉古那的时光。.wav',
    ),
  promptText: z
    .string()
    .description('参考音频对应的文本，必须非空 / transcript of the reference audio (must be non-empty)')
    .default('在此之前，请您务必继续享受旅居拉古那的时光。'),
  promptLang: z
    .union(LANGS.map((l) => z.const(l)))
    .description('参考音频语言 / reference text language')
    .default(ZH),
  textLang: z
    .union(LANGS.map((l) => z.const(l)))
    .description('合成文本语言；auto = 含中文按中文，否则英文 / auto-detect')
    .default('auto'),
  speedFactor: z.number().description('语速倍率 / speed factor').default(1.05),
  textSplitMethod: z
    .string()
    .description('切句方式 / text split method (cut0~cut5)')
    .default('cut0'),
  autoSpeak: z
    .boolean()
    .description('自动朗读新回复（可随时点小喇叭停止）/ auto read new replies')
    .default(true),
  maxChars: z
    .number()
    .description('单次朗读的最大字数，超出截断 / max characters per request')
    .default(1200),
  muted: z
    .boolean()
    .description('全局静音：不向合成后端发送任何内容 / master mute — send nothing to the engine')
    .default(false),
  activeVoice: z
    .string()
    .description('当前音色（音色库目录名），后端每次拉起后自动套用 / active installed voice')
    .default(''),
  timeoutMs: z.number().description('后端请求超时(毫秒) / request timeout (ms)').default(120000),
})

export const name = 'dsh-voice-tts'
export const inject = []

/** Persistent settings file (written by the settings UI route). */
const CONFIG_PATH = homedir() + '/.dsh/voice-tts.json'
const LOG_PATH = homedir() + '/.dsh/voice-tts-server.log'

/**
 * Module scope on purpose: a live patch reload disposes and re-applies this
 * plugin, and the backend must survive that instead of being killed and
 * reloaded (which costs 20-60s of model loading).
 */
let ownedChild = null
let startingPromise = null

function readSettingsFile() {
  try {
    const parsed = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeSettingsFile(next) {
  mkdirSync(homedir() + '/.dsh', { recursive: true })
  writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2), 'utf-8')
}

/** cordis patch config < persistent settings file. */
function effectiveConfig(baseConfig) {
  return { ...baseConfig, ...readSettingsFile() }
}

/** Clamp/whitelist so the client never receives a broken config. */
function normalize(next) {
  const out = { ...(next || {}) }
  if (out.provider !== 'gpt-sovits') out.provider = 'gpt-sovits'
  for (const key of [
    'apiUrl',
    'appDir',
    'voiceDir',
    'pythonExe',
    'serverScript',
    'serverConfig',
    'refAudioPath',
    'promptText',
    'textSplitMethod',
    'activeVoice',
  ]) {
    if (typeof out[key] !== 'string') delete out[key]
  }
  for (const key of ['promptLang', 'textLang']) {
    if (!LANGS.includes(out[key])) out[key] = key === 'promptLang' ? ZH : 'auto'
  }
  if (typeof out.autoStart !== 'boolean') out.autoStart = true
  if (typeof out.streaming !== 'boolean') out.streaming = true
  if (typeof out.muted !== 'boolean') out.muted = false
  if (typeof out.autoSpeak !== 'boolean') out.autoSpeak = true
  const speed = Number(out.speedFactor)
  out.speedFactor = Number.isFinite(speed) ? Math.min(2, Math.max(0.5, speed)) : 1.05
  const maxChars = Number(out.maxChars)
  out.maxChars = Number.isFinite(maxChars) ? Math.min(10000, Math.max(1, Math.trunc(maxChars))) : 1200
  const timeout = Number(out.timeoutMs)
  out.timeoutMs = Number.isFinite(timeout) ? Math.min(600000, Math.max(1000, Math.trunc(timeout))) : 120000
  const startTimeout = Number(out.startTimeoutMs)
  out.startTimeoutMs = Number.isFinite(startTimeout)
    ? Math.min(900000, Math.max(5000, Math.trunc(startTimeout)))
    : 180000
  return out
}

/** Correct language code: explicit setting, or CJK-detection when 'auto'. */
function resolveLang(configured, text) {
  if (configured && configured !== 'auto') return configured
  return /[\u3000-\u303f\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(text)
    ? ZH
    : 'en'
}

/**
 * Strip markup that must never be spoken: code is the important one, but links,
 * tables and heading/bullet markers all read badly too.
 *
 * The browser half already drops code containers from the DOM; this is the
 * second layer, keyed on markdown syntax, so nothing survives a renderer that
 * marks code up some other way.
 */
function stripMarkupForTts(text) {
  // Every line-anchored pattern uses [ \t] rather than \s: \s also matches
  // newlines, so `^\s{4,}` would run across blank lines and swallow the next
  // real line of prose.
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ') // fenced code blocks
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/`[^`\n]*`/g, ' ') // inline code
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links keep their label
    .replace(/^[ \t]*\|.*\|[ \t]*$/gm, ' ') // table rows
    .replace(/^[ \t]{4,}\S.*$/gm, ' ') // indented code lines
    .replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm, '') // headings
    .replace(/^[ \t]{0,3}>[ \t]?/gm, '') // block quotes
    .replace(/^[ \t]*[-*+][ \t]+/gm, '') // bullets
    .replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, ' ') // horizontal rules
    .replace(/\*\*([^*]+)\*\*/g, '$1') // bold
    .replace(/__([^_]+)__/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1') // strikethrough
    .replace(/(^|[ \t])[*_](\S[^*_]*)[*_]/g, '$1$2') // italic
}

/**
 * Make text safe to hand to the engine.
 *
 * Emoji and pictographs are not speakable, and GPT-SoVITS prints the raw text
 * on a GBK stdout on Chinese Windows, so an emoji like ✅ would abort the whole
 * request. Strip what the engine can neither print nor pronounce; the spawn
 * environment forces UTF-8 as a second line of defence.
 */
function sanitizeForTts(text) {
  return stripMarkupForTts(text)
    .replace(/[\u{1F000}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}]/gu, '') // emoji, pictographs, flags
    .replace(/[\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}]/gu, '') // dingbats, arrows
    .replace(/[\u{FE00}-\u{FE0F}\u{200D}\u{20E3}\u{2122}\u{2139}]/gu, '') // selectors, ZWJ, keycaps
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '') // control characters
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .trim()
}

/** Split apiUrl into the -a/-p pair the backend expects. */
function apiParts(apiUrl) {
  const url = new URL(apiUrl)
  return { host: url.hostname || '127.0.0.1', port: url.port || '9880' }
}

/**
 * True when something is listening on the backend port.
 *
 * A TCP connect, not an HTTP probe: api_v2.py is a single-worker uvicorn, so
 * while it is synthesizing it answers nothing at all. An HTTP probe would time
 * out mid-request, read as "backend down", and spawn a duplicate that then
 * fails to bind — so liveness must be judged by the socket, not the app.
 */
function probe(cfg, timeoutMs = 2000) {
  const { host, port } = apiParts(cfg.apiUrl)
  return new Promise((resolve) => {
    const socket = connect({ host, port: Number(port) })
    const done = (ok) => {
      try { socket.destroy() } catch { /* ignore */ }
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => done(true))
    socket.once('timeout', () => done(false))
    socket.once('error', () => done(false))
  })
}

function childAlive() {
  return !!(ownedChild && ownedChild.exitCode === null && !ownedChild.killed)
}

/** Spawn the backend; returns as soon as the process is launched. */
function spawnBackend(cfg) {
  const { host, port } = apiParts(cfg.apiUrl)
  mkdirSync(homedir() + '/.dsh', { recursive: true })
  const out = openSync(LOG_PATH, 'a')
  let child
  try {
    child = spawn(cfg.pythonExe, [cfg.serverScript, '-a', host, '-p', String(port), '-c', cfg.serverConfig], {
      cwd: cfg.appDir,
      stdio: ['ignore', out, out],
      windowsHide: true,
      // 后端会在 GBK stdout 上打印请求文本，遇到 emoji 会直接抛错；强制 UTF-8。
      env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
    })
  } finally {
    closeSync(out)
  }
  ownedChild = child
  child.on('exit', () => { if (ownedChild === child) ownedChild = null })
  child.on('error', () => { if (ownedChild === child) ownedChild = null })
  return child
}

/**
 * Bring the backend up if it is not already answering, then wait for readiness.
 * Returns a plain result the routes can serialize.
 */
async function ensureBackend(cfg) {
  if (await probe(cfg)) return { ok: true, already: true, owned: childAlive() }
  if (!cfg.autoStart) {
    return { ok: false, error: `后端未运行，且「自动拉起后端」已关闭 / backend down at ${cfg.apiUrl}` }
  }
  if (!startingPromise) {
    try {
      spawnBackend(cfg)
      startingPromise = (async () => {
        const deadline = Date.now() + cfg.startTimeoutMs
        while (Date.now() < deadline) {
          if (await probe(cfg, 2000)) return true
          if (!childAlive()) return false
          await new Promise((r) => setTimeout(r, 1000))
        }
        return false
      })().finally(() => { startingPromise = null })
    } catch (error) {
      startingPromise = null
      return { ok: false, error: `启动后端失败 / failed to spawn: ${String((error && error.message) || error)}` }
    }
  }
  const ready = await startingPromise
  if (ready) return { ok: true, already: false, owned: true }
  return { ok: false, error: `等待后端就绪超时 / backend did not become ready — 见日志 ${LOG_PATH}` }
}

function buildPayload(cfg, text, streaming) {
  return {
    text,
    text_lang: resolveLang(cfg.textLang, text),
    ref_audio_path: cfg.refAudioPath,
    prompt_lang: cfg.promptLang || ZH,
    prompt_text: cfg.promptText,
    media_type: 'wav',
    // 2 = stream, whole segments (best quality stream); 3 = stream fixed-length
    // chunks, faster first byte but lower quality.
    streaming_mode: streaming ? 2 : false,
    text_split_method: cfg.textSplitMethod || 'cut0',
    batch_size: 1,
    speed_factor: cfg.speedFactor,
  }
}

async function requestSpeech(cfg, text) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs)
  try {
    const res = await fetch(cfg.apiUrl.replace(/\/+$/, '') + '/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPayload(cfg, text)),
      signal: controller.signal,
    })
    const type = String(res.headers.get('content-type') || '')
    const buf = Buffer.from(await res.arrayBuffer())
    if (type.includes('application/json')) {
      let detail = buf.toString('utf8')
      try {
        detail = JSON.parse(detail).Exception || detail
      } catch {
        /* keep raw text */
      }
      return { ok: false, status: 502, error: `后端返回错误 / backend error: ${detail}` }
    }
    if (!res.ok || !buf.length) {
      return { ok: false, status: 502, error: `后端响应异常 / bad response: status=${res.status} bytes=${buf.length}` }
    }
    return { ok: true, buf, contentType: type || 'audio/wav' }
  } catch (error) {
    const aborted = error && error.name === 'AbortError'
    return {
      ok: false,
      status: 504,
      error: aborted
        ? `请求超时(${cfg.timeoutMs}ms) / timeout — 后端在 ${cfg.apiUrl}`
        : `无法连接后端 ${cfg.apiUrl} / cannot reach backend: ${String((error && error.message) || error)}`,
    }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Open a streaming synthesis request and hand back the upstream body.
 *
 * api_v2.py answers a streaming request with a WAV header followed by raw PCM,
 * so the body is a progressively-written WAV. The browser cannot hand that to an
 * <audio> element, but it can decode it chunk by chunk through Web Audio — which
 * is what makes playback start on the first segment instead of the last.
 *
 * The headers arrive before synthesis finishes, so the abort timer covers only
 * the connect phase; the body itself may legitimately run for minutes.
 */
async function openSpeechStream(cfg, text) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 30000)
  try {
    const res = await fetch(cfg.apiUrl.replace(/\/+$/, '') + '/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPayload(cfg, text, true)),
      signal: controller.signal,
    })
    clearTimeout(timer)
    const type = String(res.headers.get('content-type') || '')
    if (type.includes('application/json') || !res.ok || !res.body) {
      let detail = ''
      try {
        const buf = Buffer.from(await res.arrayBuffer())
        detail = buf.toString('utf8')
        try {
          detail = JSON.parse(detail).Exception || detail
        } catch {
          /* keep raw text */
        }
      } catch {
        /* ignore */
      }
      return { ok: false, status: 502, error: `后端返回错误 / backend error: ${detail || res.status}` }
    }
    return { ok: true, body: res.body }
  } catch (error) {
    clearTimeout(timer)
    return {
      ok: false,
      status: 504,
      error: `无法连接后端 ${cfg.apiUrl} / cannot reach backend: ${String((error && error.message) || error)}`,
    }
  }
}

/**
 * 换音色只在后端进程里生效：进程重启后权重回到 tts_infer.yaml，
 * 所以每次拉起后端都要把 activeVoice 再套一遍。失败只记日志，不挡住朗读。
 */
async function applyActiveVoice(cfg) {
  if (!cfg.activeVoice) return
  try {
    await activateVoice(cfg, cfg.voiceDir, cfg.activeVoice)
  } catch (error) {
    try {
      writeFileSync(LOG_PATH, `[dsh-voice-tts] 套用音色 ${cfg.activeVoice} 失败: ${String((error && error.message) || error)}\n`, {
        flag: 'a',
      })
    } catch {
      /* 日志写不进去也没别的办法 */
    }
  }
}

export function apply(ctx, config = {}) {
  const getEffective = () => normalize(effectiveConfig(config))

  // Kill only a backend this plugin spawned; never one the user started by hand.
  const killOwned = () => {
    if (childAlive()) {
      try { ownedChild.kill() } catch { /* ignore */ }
    }
    ownedChild = null
  }

  if (ctx && typeof ctx.on === 'function') {
    try { ctx.on('dispose', killOwned) } catch { /* ignore */ }
  }
  if (typeof process !== 'undefined' && typeof process.once === 'function') {
    process.once('exit', killOwned)
  }

  // Bring the backend up alongside dsh. Fire-and-forget: model loading must not
  // block plugin activation.
  const cfgAtBoot = getEffective()
  if (cfgAtBoot.autoStart) {
    ensureBackend(cfgAtBoot)
      .then((ready) => {
        if (ready.ok) applyActiveVoice(cfgAtBoot)
      })
      .catch(() => {})
  }

  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (scope) => {
      const sendJson = (res, status, body) => {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(body))
      }
      const readBody = async (req) => {
        let raw = ''
        for await (const chunk of req) raw += chunk
        try {
          return JSON.parse(raw || '{}')
        } catch {
          return null
        }
      }

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/config',
        handler: async (req, res) => {
          if (req.method === 'GET') {
            sendJson(res, 200, { schema: Config.toJSON(), value: getEffective(), logPath: LOG_PATH })
            return
          }
          if (req.method === 'POST') {
            const parsed = await readBody(req)
            if (!parsed) {
              sendJson(res, 400, { ok: false, error: 'invalid JSON body' })
              return
            }
            try {
              const incoming = parsed && parsed.config && typeof parsed.config === 'object' ? parsed.config : {}
              const merged = normalize({ ...getEffective(), ...incoming })
              writeSettingsFile(merged)
              sendJson(res, 200, { ok: true, value: merged })
            } catch (error) {
              sendJson(res, 400, { ok: false, error: String((error && error.message) || error) })
            }
            return
          }
          res.writeHead(405, { allow: 'GET, POST' })
          res.end()
        },
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/debug',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, { allow: 'POST' })
            res.end()
            return
          }
          const body = await readBody(req)
          try {
            appendFileSync(
              `${homedir()}/.dsh/voice-tts-debug.log`,
              `${new Date().toISOString()} ${JSON.stringify(body || {})}\n`,
            )
          } catch { /* ignore */ }
          sendJson(res, 200, { ok: true })
        },
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/health',
        handler: async (req, res) => {
          const cfg = getEffective()
          const alive = await probe(cfg)
          sendJson(res, 200, {
            ok: alive,
            reachable: alive,
            apiUrl: cfg.apiUrl,
            autoStart: cfg.autoStart,
            ownedProcess: childAlive(),
            starting: !!startingPromise,
            logPath: LOG_PATH,
          })
        },
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/start',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, { allow: 'POST' })
            res.end()
            return
          }
          const result = await ensureBackend(getEffective())
          if (result.ok && !result.already) await applyActiveVoice(getEffective())
          sendJson(res, result.ok ? 200 : 502, result)
        },
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/stop',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, { allow: 'POST' })
            res.end()
            return
          }
          if (!childAlive()) {
            sendJson(res, 200, { ok: true, stopped: false, reason: '没有由本插件启动的后端进程 / nothing owned' })
            return
          }
          killOwned()
          sendJson(res, 200, { ok: true, stopped: true })
        },
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/speak',
        handler: async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, { allow: 'POST' })
            res.end()
            return
          }
          const parsed = await readBody(req)
          if (!parsed) {
            sendJson(res, 400, { ok: false, error: 'invalid JSON body' })
            return
          }
          const cfg = getEffective()
          // 全局静音以后端为准：客户端就算漏判，也一个字都不发出去。
          if (cfg.muted) {
            res.writeHead(204, { 'Cache-Control': 'no-store' })
            res.end()
            return
          }
          let text = typeof parsed.text === 'string' ? sanitizeForTts(parsed.text) : ''
          if (!text) {
            sendJson(res, 400, { ok: false, error: '没有可朗读的文本（清洗后为空）/ empty text after sanitizing' })
            return
          }
          if (text.length > cfg.maxChars) text = text.slice(0, cfg.maxChars)
          if (!cfg.refAudioPath) {
            sendJson(res, 400, { ok: false, error: '未配置参考音频路径 / refAudioPath is empty' })
            return
          }
          // A cold backend is brought up transparently on the first request.
          const ready = await ensureBackend(cfg)
          if (!ready.ok) {
            sendJson(res, 502, { ok: false, error: ready.error })
            return
          }

          // Streaming: relay the backend's progressive WAV to the browser.
          if (cfg.streaming && parsed.stream !== false) {
            const opened = await openSpeechStream(cfg, text)
            if (!opened.ok) {
              sendJson(res, opened.status, { ok: false, error: opened.error })
              return
            }
            res.writeHead(200, {
              'Content-Type': 'audio/wav',
              'Cache-Control': 'no-store',
              'X-Accel-Buffering': 'no',
            })
            const nodeStream = Readable.fromWeb(opened.body)
            nodeStream.on('error', () => { try { res.end() } catch { /* ignore */ } })
            res.on('close', () => { try { nodeStream.destroy() } catch { /* ignore */ } })
            nodeStream.pipe(res)
            return
          }

          const out = await requestSpeech(cfg, text)
          if (!out.ok) {
            sendJson(res, out.status, { ok: false, error: out.error })
            return
          }
          res.writeHead(200, {
            'Content-Type': out.contentType,
            'Content-Length': String(out.buf.length),
            'Cache-Control': 'no-store',
          })
          res.end(out.buf)
        },
      })

      /* ── 音色库：目录来自 res.ai-lab.top，包体来自 pan.acgnai.top ── */

      const query = (req) => new URL(req.url || '/', 'http://localhost').searchParams
      const guard = (fn) => async (req, res) => {
        try {
          await fn(req, res)
        } catch (error) {
          sendJson(res, 502, { ok: false, error: String((error && error.message) || error) })
        }
      }

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/categories',
        handler: guard(async (req, res) => {
          sendJson(res, 200, { ok: true, categories: await listCategories() })
        }),
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/subcategories',
        handler: guard(async (req, res) => {
          sendJson(res, 200, {
            ok: true,
            subcategories: await listSubcategories(query(req).get('category') || ''),
          })
        }),
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/models',
        handler: guard(async (req, res) => {
          const q = query(req)
          const list = await listModels(q.get('category') || '', q.get('subcategory') || '')
          sendJson(res, 200, {
            ok: true,
            models: (Array.isArray(list) ? list : []).map((m) => ({ name: m.dataname, downloads: m.dl_count })),
          })
        }),
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/task',
        handler: (req, res) => sendJson(res, 200, { ok: true, task: getTask() }),
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/download',
        handler: guard(async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, { allow: 'POST' })
            res.end()
            return
          }
          const body = await readBody(req)
          if (!body || !body.dataname) {
            sendJson(res, 400, { ok: false, error: 'dataname is required' })
            return
          }
          const cfg = getEffective()
          sendJson(res, 200, {
            ok: true,
            task: startDownload({
              voiceDir: cfg.voiceDir,
              category: String(body.category || ''),
              subcategory: String(body.subcategory || ''),
              dataname: String(body.dataname),
            }),
          })
        }),
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/cancel',
        handler: (req, res) => sendJson(res, 200, { ok: true, cancelled: cancelDownload() }),
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/installed',
        handler: (req, res) => {
          const cfg = getEffective()
          sendJson(res, 200, { ok: true, voices: listInstalled(cfg.voiceDir), active: cfg.activeVoice })
        },
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/activate',
        handler: guard(async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, { allow: 'POST' })
            res.end()
            return
          }
          const body = await readBody(req)
          if (!body || !body.name) {
            sendJson(res, 400, { ok: false, error: 'name is required' })
            return
          }
          const cfg = getEffective()
          const ready = await ensureBackend(cfg)
          if (!ready.ok) {
            sendJson(res, 502, { ok: false, error: ready.error })
            return
          }
          const voice = await activateVoice(cfg, cfg.voiceDir, String(body.name))
          const merged = normalize({
            ...cfg,
            activeVoice: voice.name,
            refAudioPath: voice.refAudio || cfg.refAudioPath,
            promptText: voice.promptText || cfg.promptText,
          })
          writeSettingsFile(merged)
          sendJson(res, 200, { ok: true, value: merged, voice })
        }),
      })

      scope.webServer.register({
        kind: 'exact',
        path: '/dsh-voice-tts/voices/remove',
        handler: guard(async (req, res) => {
          if (req.method !== 'POST') {
            res.writeHead(405, { allow: 'POST' })
            res.end()
            return
          }
          const body = await readBody(req)
          if (!body || !body.name) {
            sendJson(res, 400, { ok: false, error: 'name is required' })
            return
          }
          const cfg = getEffective()
          removeVoice(cfg.voiceDir, String(body.name))
          const merged = cfg.activeVoice === body.name ? normalize({ ...cfg, activeVoice: '' }) : cfg
          if (merged !== cfg) writeSettingsFile(merged)
          sendJson(res, 200, { ok: true, value: merged, voices: listInstalled(merged.voiceDir) })
        }),
      })
    })
  }
}

export {
  CONFIG_PATH,
  LOG_PATH,
  effectiveConfig,
  normalize,
  resolveLang,
  sanitizeForTts,
  stripMarkupForTts,
  ensureBackend,
  probe,
}
