// DSH plugin: 语音TTS — 音色库。浏览 AI-Hobbyist 的 GPT-SoVITS 音色包并下载到本地。
//
// 目录来自新资源站 www.acgnai.top 的公开接口 /api/resources/entries；真正的字节
// 在 pan.acgnai.top（OpenList）的 /acgnai 挂载下，只有 /api/fs/get 才会给出
// ModelScope CDN 直链，所以下载必须走两步。
import {
  closeSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  renameSync,
  rmSync,
  statSync,
  statSync as stat,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { inflateRawSync } from 'node:zlib'

const SITE = 'https://www.acgnai.top'
const PAN = 'https://pan.acgnai.top'
const PAN_ROOT = '/acgnai'
const LIB_ROOT = '模型/GPT-Sovits'
const PAGE_SIZE = 32
const DOWNLOAD_DIR = '.voicetts-download'
const LANG_CODE = { 中文: 'ZH', 日语: 'JA', 英语: 'EN', 韩语: 'KO', 粤语: 'YUE' }

/**
 * 上游资源站经常直接拒连（连接建立阶段就 fail），单次请求不可靠，统一重试。
 */
async function fetchJson(url, body, tries = 4) {
  let last = null
  for (let attempt = 0; attempt < tries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 45000)
    try {
      const res = await fetch(url, {
        method: body === undefined ? 'GET' : 'POST',
        headers:
          body === undefined
            ? { accept: 'application/json' }
            : { 'Content-Type': 'application/json', accept: 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (error) {
      last = error
    } finally {
      clearTimeout(timer)
    }
    await new Promise((r) => setTimeout(r, 1200))
  }
  throw new Error(`资源站不可达 / unreachable: ${String((last && last.message) || last)}`)
}

function entriesUrl(path, page) {
  const q = new URLSearchParams({ path, page: String(page), pageSize: String(PAGE_SIZE) })
  return `${SITE}/api/resources/entries?${q}`
}

/** 接口每页最多 32 条，按 total 翻页取全。 */
async function listEntries(path) {
  const first = await fetchJson(entriesUrl(path, 1))
  const items = Array.isArray(first.items) ? [...first.items] : []
  const total = Number(first.total) || items.length
  const size = Number(first.pageSize) || PAGE_SIZE
  for (let page = 2; page <= Math.ceil(total / size); page++) {
    const next = await fetchJson(entriesUrl(path, page))
    if (!Array.isArray(next.items) || next.items.length === 0) break
    items.push(...next.items)
  }
  return items
}

export const listCategories = async () =>
  (await listEntries(LIB_ROOT)).filter((entry) => entry.isDir).map((entry) => entry.name)

export const listSubcategories = async (category) =>
  (await listEntries(`${LIB_ROOT}/${category}`)).filter((entry) => entry.isDir).map((entry) => entry.name)

/** 模型条目是 zip 文件；dataname 去掉 .zip，与下载/激活链路保持一致。 */
export const listModels = async (category, subcategory) =>
  (await listEntries(`${LIB_ROOT}/${category}/${subcategory}`))
    .filter((entry) => !entry.isDir && /\.zip$/i.test(entry.name))
    .map((entry) => ({ dataname: entry.name.replace(/\.zip$/i, ''), dl_count: Number(entry.downloadCount) || 0 }))

/** OpenList 不会直接把文件给出去，必须换它自己解析出来的 CDN 直链。 */
async function resolveRaw(category, subcategory, dataname) {
  const request = { path: `${PAN_ROOT}/${LIB_ROOT}/${category}/${subcategory}/${dataname}.zip`, password: '' }
  let last = null
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(`${PAN}/api/fs/get`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      })
      const json = await res.json()
      if (json && json.code === 200 && json.data && json.data.raw_url) {
        return { rawUrl: json.data.raw_url, size: Number(json.data.size) || 0 }
      }
      last = new Error(`code=${json && json.code} ${(json && json.message) || ''}`)
    } catch (error) {
      last = error
    }
    await new Promise((r) => setTimeout(r, 1200))
  }
  throw new Error(`取不到下载直链 / no raw url: ${String((last && last.message) || last)}`)
}

/* ────────────────────────────── 下载任务 ────────────────────────────── */

let task = null

export function getTask() {
  if (!task) return null
  const { controller, ...rest } = task
  return rest
}

export function cancelDownload() {
  if (!task || task.state !== 'running') return false
  task.controller.abort()
  return true
}

export function startDownload(options) {
  if (task && task.state === 'running') {
    throw new Error('已有音色包正在下载 / a download is already running')
  }
  const controller = new AbortController()
  task = {
    state: 'running',
    phase: 'resolving',
    name: options.dataname,
    category: options.category,
    subcategory: options.subcategory,
    received: 0,
    total: 0,
    error: '',
    installed: [],
    startedAt: Date.now(),
    controller,
  }
  runDownload(options, task, controller).catch(() => {})
  return getTask()
}

async function runDownload(options, t, controller) {
  const { voiceDir, category, subcategory, dataname } = options
  try {
    const raw = await resolveRaw(category, subcategory, dataname)
    t.total = raw.size

    const tmpDir = join(voiceDir, DOWNLOAD_DIR)
    mkdirSync(tmpDir, { recursive: true })
    const zipPath = join(tmpDir, `${dataname}.zip`)

    // CDN 支持 Range，半途中断的包可以从断点继续。
    let have = existsSync(zipPath) ? statSync(zipPath).size : 0
    if (raw.size > 0 && have >= raw.size) have = 0
    const headers = have > 0 ? { Range: `bytes=${have}-` } : {}

    t.phase = 'downloading'
    const res = await fetch(raw.rawUrl, { headers, signal: controller.signal })
    if (!res.ok || !res.body) throw new Error(`下载失败 / download failed: HTTP ${res.status}`)
    if (have > 0 && res.status !== 206) have = 0
    if (!t.total) t.total = have + Number(res.headers.get('content-length') || 0)
    t.received = have

    const out = createWriteStream(zipPath, { flags: have > 0 ? 'a' : 'w' })
    try {
      for await (const chunk of res.body) {
        if (controller.signal.aborted) throw new Error('已取消 / cancelled')
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r))
        t.received += chunk.length
      }
    } finally {
      await new Promise((r) => out.end(r))
    }

    t.phase = 'extracting'
    t.installed = installFromZip(zipPath, voiceDir, subcategory)
    t.phase = 'done'
    t.state = 'done'
    t.finishedAt = Date.now()
    try {
      unlinkSync(zipPath)
    } catch {
      /* 包已经解压完，删不掉也不影响 */
    }
    /* 新站没有单独的打点接口，下载计数由站点自身统计。 */
  } catch (error) {
    t.state = controller.signal.aborted ? 'cancelled' : 'error'
    t.phase = 'idle'
    t.error = String((error && error.message) || error)
    t.finishedAt = Date.now()
  }
}

/* ────────────────────────────── 本地音色 ────────────────────────────── */

/** 参考音频的文本就是文件名：去掉 .wav 和开头的【默认】标记。 */
function promptFromAudio(file) {
  if (!file) return ''
  return basename(file)
    .replace(/\.wav$/i, '')
    .replace(/^【[^】]*】/, '')
    .trim()
}

function describeVoice(dir, name) {
  const found = { ckpt: '', pth: '', refAudio: '' }
  const walk = (d) => {
    for (const item of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, item.name)
      if (item.isDirectory()) walk(full)
      else if (item.name.toLowerCase().endsWith('.ckpt')) found.ckpt = found.ckpt || full
      else if (item.name.toLowerCase().endsWith('.pth')) found.pth = found.pth || full
      else if (item.name.toLowerCase().endsWith('.wav')) found.refAudio = found.refAudio || full
    }
  }
  walk(dir)
  return { name, dir, ckpt: found.ckpt, pth: found.pth, refAudio: found.refAudio, promptText: promptFromAudio(found.refAudio) }
}

function voiceRoot(voiceDir) {
  const v4 = join(voiceDir, 'v4')
  return existsSync(v4) ? v4 : voiceDir
}

export function listInstalled(voiceDir) {
  const root = voiceRoot(voiceDir)
  if (!existsSync(root)) return []
  const out = []
  for (const name of readdirSync(root)) {
    const dir = join(root, name)
    try {
      if (!statSync(dir).isDirectory()) continue
      const voice = describeVoice(dir, name)
      if (voice.ckpt || voice.pth) out.push(voice)
    } catch {
      /* 单个目录读不了就跳过 */
    }
  }
  return out
}

export function removeVoice(voiceDir, name) {
  const voice = listInstalled(voiceDir).find((v) => v.name === name)
  if (!voice) throw new Error(`音色不存在 / not installed: ${name}`)
  rmSync(voice.dir, { recursive: true, force: true })
  return true
}

/**
 * 后端 api_v2.py 提供 /set_gpt_weights、/set_sovits_weights、/set_refer_audio，
 * 所以换音色不需要重启进程、也不用等模型重新加载。
 */
export async function activateVoice(cfg, voiceDir, name) {
  const voice = listInstalled(voiceDir).find((v) => v.name === name)
  if (!voice) throw new Error(`音色不存在 / not installed: ${name}`)
  const base = String(cfg.apiUrl || '').replace(/\/+$/, '')
  const call = async (route, param, value) => {
    if (!value) return
    const res = await fetch(`${base}${route}?${param}=${encodeURIComponent(value)}`)
    const text = await res.text()
    if (!res.ok) throw new Error(`${route} 失败 / failed: HTTP ${res.status} ${text.slice(0, 200)}`)
  }
  await call('/set_gpt_weights', 'weights_path', voice.ckpt)
  await call('/set_sovits_weights', 'weights_path', voice.pth)
  await call('/set_refer_audio', 'refer_audio_path', voice.refAudio)
  return voice
}

/* ────────────────────────────── zip 解压 ────────────────────────────── */

let gbkDecoder = null

/** 包内的中文条目名是 GBK 而不是 UTF-8，按 zip 的通用位标记决定怎么解码。 */
function zipName(bytes, isUtf8) {
  if (isUtf8) return bytes.toString('utf8')
  try {
    if (!gbkDecoder) gbkDecoder = new TextDecoder('gbk')
    return gbkDecoder.decode(bytes)
  } catch {
    return bytes.toString('utf8')
  }
}

/** 读中央目录：局部头里的压缩长度可能被数据描述符占位为 0，中央目录才是准的。 */
function zipEntries(fd, size) {
  const tailLen = Math.min(size, 66000)
  const tail = Buffer.allocUnsafe(tailLen)
  readSync(fd, tail, 0, tailLen, size - tailLen)
  let eocd = -1
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('不是有效的 zip / not a zip archive')
  const count = tail.readUInt16LE(eocd + 10)
  let off = tail.readUInt32LE(eocd + 16) - (size - tailLen)
  const entries = []
  for (let i = 0; i < count; i++) {
    if (off < 0 || off + 46 > tail.length || tail.readUInt32LE(off) !== 0x02014b50) {
      throw new Error('zip 中央目录损坏 / corrupt central directory')
    }
    const flags = tail.readUInt16LE(off + 8)
    const nameLen = tail.readUInt16LE(off + 28)
    entries.push({
      name: zipName(tail.subarray(off + 46, off + 46 + nameLen), (flags & 0x800) !== 0),
      method: tail.readUInt16LE(off + 10),
      compSize: tail.readUInt32LE(off + 20),
      rawSize: tail.readUInt32LE(off + 24),
      localOff: tail.readUInt32LE(off + 42),
    })
    off += 46 + nameLen + tail.readUInt16LE(off + 30) + tail.readUInt16LE(off + 32)
  }
  return entries
}

/** 条目名不可信任：解析后的路径必须仍落在目标目录内。 */
function safeJoin(base, name) {
  const target = resolve(base, name)
  if (!target.startsWith(resolve(base) + sep)) {
    throw new Error(`非法的包内路径 / illegal entry path: ${name}`)
  }
  return target
}

function extractZip(zipPath, dest) {
  const fd = openSync(zipPath, 'r')
  try {
    const entries = zipEntries(fd, stat(zipPath).size)
    const head = Buffer.allocUnsafe(30)
    for (const entry of entries) {
      const target = safeJoin(dest, entry.name)
      if (entry.name.endsWith('/')) {
        mkdirSync(target, { recursive: true })
        continue
      }
      if (entry.rawSize === 0xffffffff || entry.compSize === 0xffffffff) {
        throw new Error('不支持 zip64 / zip64 not supported')
      }
      readSync(fd, head, 0, 30, entry.localOff)
      if (head.readUInt32LE(0) !== 0x04034b50) throw new Error('zip 局部头损坏 / bad local header')
      const dataStart = entry.localOff + 30 + head.readUInt16LE(26) + head.readUInt16LE(28)
      const raw = Buffer.allocUnsafe(entry.compSize)
      readSync(fd, raw, 0, entry.compSize, dataStart)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, entry.method === 0 ? raw : inflateRawSync(raw))
    }
  } finally {
    closeSync(fd)
  }
}

/**
 * 包内固定是 v4/<角色名>/，同一角色的不同语言会重名，所以先解到暂存目录，
 * 再按 <角色名>_<语言> 落盘（与本机已有的 菲比_ZH 一致）。
 */
function installFromZip(zipPath, voiceDir, subcategory) {
  const stage = join(voiceDir, '.voicetts-stage')
  rmSync(stage, { recursive: true, force: true })
  mkdirSync(stage, { recursive: true })
  extractZip(zipPath, stage)

  const v4 = join(stage, 'v4')
  const nested = existsSync(v4)
  const srcRoot = nested ? v4 : stage
  const outRoot = nested ? join(voiceDir, 'v4') : voiceDir
  mkdirSync(outRoot, { recursive: true })

  const suffix = LANG_CODE[subcategory] || subcategory
  const installed = []
  for (const name of readdirSync(srcRoot)) {
    const src = join(srcRoot, name)
    if (!statSync(src).isDirectory()) continue
    const target = join(outRoot, `${name}_${suffix}`)
    rmSync(target, { recursive: true, force: true })
    renameSync(src, target)
    installed.push(describeVoice(target, `${name}_${suffix}`))
  }
  rmSync(stage, { recursive: true, force: true })
  return installed
}
