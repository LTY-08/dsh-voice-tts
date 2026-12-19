# dsh-voice-tts · 语音TTS

Local read-aloud for the DeepSeek Harness web GUI. Every assistant reply gets one **🔊**
at the end; click it to speak, click again to stop. With **自动朗读新回复** enabled
the reply is spoken as soon as it finishes streaming.

Audio is produced by **your own TTS backend** — no cloud provider, no API key. The
backend is addressed behind a `provider` field, so more engines can be added without
touching the browser half.

## Install

This package is not on npm yet. Mount it as a normal DSH plugin:

1. Clone this repo into the profile's `local-plugins/` and link it into the profile's `node_modules/`, or publish it to npm and run `dsh plugin --profile web add dsh-voice-tts`.
2. The bundled `cordis.patch.yml` mounts the host half automatically; restart DSH.
3. Open 设置 → 语音TTS, fill 后端地址 / 参考音频路径 / 参考音频文本, then click 🔊 on any reply.

## How it fits together

```
browser                        host (dsh)                     backend
─────────────────────────────  ─────────────────────────────  ─────────────────────
🔊 click
  └─ POST /dsh-voice-tts/speak ──► build engine payload
       { text }                    └─ POST {apiUrl}/tts ──────► GPT-SoVITS api_v2
                                   ◄── raw audio bytes ◄───────
  ◄── audio/wav ──────────────────┘
  └─ new Audio(blobURL).play()
```

The client never learns which engine ran: it always posts plain text and gets audio
back. Adding an engine means adding a payload builder in `dsh/index.js` and one option
in the `provider` enum.

## Settings

**设置 → 语音TTS**

| Field | Meaning |
|---|---|
| 后端引擎 | currently `gpt-sovits` |
| 后端地址 | engine base URL, e.g. `http://127.0.0.1:9880` |
| 参考音频路径 | reference audio — this is what defines the voice |
| 参考音频文本 | transcript of the reference audio (must be non-empty) |
| 参考音频语言 / 合成文本语言 | `auto` = CJK if the text contains CJK, else English |
| 语速倍率 | 0.5 – 2.0 |
| 切句方式 | `cut0` – `cut5` |
| 单次最大字数 / 请求超时 | truncation and timeout guards |
| 自动朗读新回复 | auto-speak each finished reply |

**测试后端连接** probes `{apiUrl}/docs` and reports reachability.

Settings persist to `~/.dsh/voice-tts.json` and are re-read on every request, so a save
takes effect without restarting dsh.

## Routes

| Route | Purpose |
|---|---|
| `GET /dsh-voice-tts/config` | `{ schema, value }` |
| `POST /dsh-voice-tts/config` | persist `{ config }`, returns the effective value |
| `GET /dsh-voice-tts/health` | probe the backend |
| `POST /dsh-voice-tts/speak` | `{ text }` → raw audio bytes |

## Backend

GPT-SoVITS `api_v2.py` must be running and reachable, e.g.

```powershell
cd <GPT-SoVITS 安装目录>\app
<python 环境>\python.exe api_v2.py -a 127.0.0.1 -p 9880 -c GPT_SoVITS/configs/tts_infer.yaml
```

The working directory matters: `tts_infer.yaml` uses relative weight paths.

## Notes

- Playback uses an `<audio>` element, so the browser's autoplay policy applies. A
  silent clip is primed on your first click/keypress in the page.
- Markdown is stripped of code blocks, tables, images and math before speaking.
- Only the **last** assistant step of a turn is auto-read, so reasoning steps are not
  narrated.

MIT.
