# dsh-voice-tts · 语音TTS

Local read-aloud for the DeepSeek Harness web GUI. Every assistant reply gets one **🔊**
at the end; click it to speak, click again to stop. With **自动朗读新回复** enabled
the reply is spoken as soon as it finishes streaming.

Audio is produced by **your own TTS backend** — no cloud provider, no API key. The
backend is addressed behind a `provider` field, so more engines can be added without
touching the browser half.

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

The status dot at the top right of the settings page probes `{apiUrl}/health`
automatically: green = backend reachable, amber = starting, red = down. With
`autoStart` on, a down backend is launched again automatically (20 s cooldown),
no button to press.

While a conversation is open, a small speaker sits at the leftmost position of the
session header's icon row, just left of the panel toggle and the more-actions button.
It mutes/unmutes every read-aloud button at once.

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

```
cd C:\GPT-SoVITS-Official\app
python.exe api_v2.py -a 127.0.0.1 -p 9880 -c GPT_SoVITS/configs/tts_infer.yaml
```

The working directory matters: `tts_infer.yaml` uses relative weight paths.

## Notes

- Playback uses an `<audio>` element, so the browser's autoplay policy applies. A
  silent clip is primed on your first click/keypress in the page.
- Markdown is stripped of code blocks, tables, images and math before speaking.
- Only the **last** assistant step of a turn is auto-read, so reasoning steps are not
  narrated.

## Changelog

### 0.1.11

- Speed factor now uses the same rounded dropdown style as the other two selectors:
  click the caret to pick 0.5 / 0.75 / 1 / 1.25 / 1.5 / 1.75 / 2, or type any other
  value directly into the field.

### 0.1.10

- Speed input shrinks to the same width as the other controls.
- The voice-library filter placeholder is now "搜索".

### 0.1.9

- Voice library now reads the new resource site: category, subcategory and model lists
  come from the public `/api/resources/entries` API on `www.acgnai.top`, paginated
  32 entries at a time.
- Model zips still resolve through `pan.acgnai.top` (`/api/fs/get` on the `/acgnai`
  mount), so downloads keep hitting the ModelScope CDN directly.

### 0.1.8

- Settings now only expose 合成文本语言, 语速倍率 and 切句方式, plus the voice library;
  切句方式 became a cut0–cut5 selector.

### 0.1.7

- The header speaker button now follows the icon row every animation frame, so it no
  longer lags behind while the sidebar is dragged or resized.
- Muted state is dimmer and unmuted is brighter, with the dim fading in step with the
  slash animation.

### 0.1.6

- Fix the global mute button drawing the speaking waveform on top of the speaker glyph:
  the hide rules only existed for per-message buttons, so both glyphs rendered at once.
  The mute button now hides the waveform by default.
- While muted, the speaker and its sound waves stay in place and only the slash slides
  in, keeping the icon visually balanced.

### 0.1.5

- The global mute button is now a fixed overlay anchored to the session header's icon
  row instead of a node inserted into the framework-rendered header. Re-renders during
  streaming can no longer wipe it, so the button no longer flickers, resets its icon
  state, or restarts the slash animation. Its position is recomputed on every scan and
  on window resize, and it hides itself when the chat header is not present.
- `package.json` rewritten as clean UTF-8 JSON (the previous description field had
  broken bytes and made the manifest invalid).

### 0.1.3

- Move the global mute button to the leftmost position of the session header's icon
  row (the `headerUtilities` container), left of the panel and more-actions buttons.
- The icon-row slot cannot place an entry before native siblings, so the button is
  injected directly and re-inserted if the framework re-renders the row.
- Add a mount beacon (`POST /dsh-voice-tts/debug`, written to
  `~/.dsh/voice-tts-debug.log`) for troubleshooting.

### 0.1.2

- Register the global mute button into the official `conversation.header.leading`
  slot (left edge of the session header) instead of guessing the header's
  more-actions anchor, so it survives DSH 0.3 layout changes.
- Slightly faster slash animation on the mute icon (0.34 s).

### 0.1.1

- Adapt to DSH 0.3: the session header's **更多操作** button moved out of the
  `conversation.session.header.utilities` slot, which made the global speaker
  disappear. The anchor is now found by the `headerUtilities` container and the
  `data-context-menu-trigger` attribute, with the old locator as fallback.
- Settings page: backend status is detected automatically (top-right dot) and a
  down backend is started again automatically when `autoStart` is on.

MIT.
