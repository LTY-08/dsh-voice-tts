// dsh-voice-tts web client. 浏览器半边：注入朗读喇叭、按消息朗读、设置面板。
window.__ModuleLoader__.load({ id: "dsh-voice-tts", factory: (require) => {
  var module = { exports: {} };
  var exports = module.exports;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  const react = require("react");

  const NS = "voice-tts";
  const CONFIG_URL = "/dsh-voice-tts/config";
  const SPEAK_URL = "/dsh-voice-tts/speak";
  const HEALTH_URL = "/dsh-voice-tts/health";
  const VOICES_URL = "/dsh-voice-tts/voices";

  /* ── 矢量图标 ── */
  const SPK_BODY = 'M9.31006 14.8936C9.30005 14.9767 9.26249 15.2257 9.03858 15.4171C8.95084 15.492 8.84784 15.5468 8.73682 15.5782C8.45324 15.6584 8.22543 15.5514 8.15088 15.5137C8.07158 15.4737 7.98931 15.4174 7.95068 15.3917L3.15479 12.1944H2.86572C2.50642 12.1944 2.18033 12.195 1.91358 12.1661C1.63391 12.1357 1.33732 12.0666 1.0669 11.8702C0.922729 11.7654 0.795709 11.6383 0.690919 11.4942C0.494309 11.2236 0.424376 10.9264 0.394044 10.6466C0.365138 10.3798 0.365724 10.0538 0.365724 9.69441V6.29206C0.365723 5.933 0.365196 5.60754 0.394044 5.34089C0.42437 5.06099 0.494281 4.76388 0.690919 4.49323C0.795763 4.34895 0.922602 4.22209 1.0669 4.11726C1.33741 3.92073 1.6338 3.85073 1.91358 3.82038C2.18033 3.79148 2.50642 3.79206 2.86572 3.79206H3.71826L7.91065 0.647532C7.95088 0.617359 8.03247 0.555178 8.11084 0.509836C8.18041 0.469607 8.41182 0.341459 8.71045 0.41511C8.79681 0.436447 8.87927 0.471498 8.95361 0.519602L9.0249 0.57136L9.10498 0.647532C9.27169 0.829111 9.30067 1.03833 9.30908 1.10847C9.31986 1.19842 9.31885 1.30131 9.31885 1.35163V14.6593C9.31885 14.7057 9.32069 14.8054 9.31006 14.8936ZM1.76611 9.69441C1.76611 10.0846 1.76686 10.3213 1.78565 10.4952C1.79436 10.5757 1.805 10.6216 1.81299 10.6466C1.81667 10.658 1.81947 10.6644 1.8208 10.6671C1.8219 10.6693 1.82275 10.671 1.82275 10.671C1.84121 10.6964 1.86377 10.7189 1.88916 10.7374C1.88916 10.7374 1.8908 10.7382 1.89307 10.7393C1.89569 10.7406 1.90216 10.7435 1.91358 10.7471C1.93852 10.7551 1.98446 10.7658 2.06494 10.7745C2.23879 10.7933 2.47538 10.795 2.86572 10.795H3.57959L7.91943 13.6876V2.3907L4.18408 5.19245H2.86572C2.47542 5.19245 2.23878 5.19317 2.06494 5.21198C1.98446 5.2207 1.93852 5.23134 1.91358 5.23933C1.90209 5.24302 1.8957 5.24584 1.89307 5.24714C1.89068 5.24833 1.88916 5.25007 1.88916 5.25007C1.86389 5.26851 1.84114 5.29117 1.82275 5.31648L1.8208 5.31941C1.8195 5.32203 1.81666 5.3285 1.81299 5.33991C1.805 5.36486 1.79436 5.4108 1.78565 5.49128C1.76682 5.66512 1.76611 5.90173 1.76611 6.29206V9.69441Z';
  const SPK_WAVE_NEAR = 'M11.2036 4.90008C12.9119 6.60839 12.9118 9.37826 11.2036 11.0866L10.2133 10.0964C11.3748 8.93476 11.3749 7.05189 10.2133 5.89032L11.2036 4.90008Z';
  const SPK_WAVE_FAR = 'M13.4306 2.67302C16.3689 5.61129 16.3688 10.3753 13.4306 13.3136L12.4404 12.3234C14.8319 9.93183 14.8319 6.0548 12.4404 3.66326L13.4306 2.67302Z';

  // 朗读中：4 根竖条，中点固定 y=8，长度各自伸缩（周期错开，有胀有缩）。
  // 颜色固定为 #5686FE，不跟随主题，也不跟随按钮的 opacity 之外任何状态。
  // 缓动：四个关键帧之间用 ease-in-out（spline），去掉线性运动那种生硬的机械感。
  // y 和 height 用完全相同的 keyTimes / keySplines，两者同步插值，
  // 又因为每个关键帧的「中点 = y + height/2」都等于 8，所以整个周期里中点恒为 8。
  // 竖条 x 2/5.333/8.667/12、宽 2，整体占 x 2~14，居中于 8。
  const BAR_EASE = 'calcMode="spline" keyTimes="0;.333;.667;1" keySplines=".45 0 .55 1;.45 0 .55 1;.45 0 .55 1"';
  const BAR = (x, y0, h0, ys, hs, dur) =>
    '<rect x="' + x + '" y="' + y0 + '" width="2" height="' + h0 + '" rx="1">' +
    '<animate attributeName="y" values="' + ys + '" dur="' + dur + '" repeatCount="indefinite" ' + BAR_EASE + '/>' +
    '<animate attributeName="height" values="' + hs + '" dur="' + dur + '" repeatCount="indefinite" ' + BAR_EASE + '/>' +
    '</rect>';

  const SVG_VOL_SPEAKING =
    '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="#5686FE">' +
    BAR(2, 5.333, 5.334, "5.333;3.333;6.667;5.333", "5.334;9.334;2.666;5.334", "1.6s") +
    BAR(5.333, 4, 8, "4;6.667;2.667;4", "8;2.666;10.666;8", "1.3s") +
    BAR(8.667, 5.333, 5.334, "5.333;2.667;6;5.333", "5.334;10.666;4;5.334", "1.9s") +
    BAR(12, 6, 4, "6;3.333;6.667;6", "4;9.334;2.666;4", "2.2s") +
    '</svg>';

  // 喇叭、静音斜杠、朗读竖条合成一个 SVG，按钮只切换类名、不重建元素：
  // 元素反复重建时斜杠的 stroke-dashoffset 过渡不会播放，斜线会直接跳出来。
  const SPEAKING_GLYPH = SVG_VOL_SPEAKING.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "");
  const SVG_ICONS =
    '<svg viewBox="0 0 16 16" width="1em" height="1em" fill="currentColor">' +
    '<g class="vt-sound"><path d="' + SPK_BODY + '"/><g class="vt-wave"><path d="' + SPK_WAVE_NEAR + '"/><path d="' + SPK_WAVE_FAR + '"/></g>' +
    '<line class="voicetts-slash" x1="1.4" y1="1.4" x2="14.6" y2="14.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></g>' +
    '<g class="vt-bars" fill="#5686FE">' + SPEAKING_GLYPH + '</g></svg>';

  const LANGS = ["auto", "zh", "en", "ja", "ko", "yue"];
  const SPLIT_METHODS = ["cut0", "cut1", "cut2", "cut3", "cut4", "cut5"];
  const FIELDS = [
    { key: "textLang", label: "合成文本语言", type: "select", options: LANGS, group: "音色" },
  { key: "speedFactor", label: "语速倍率", type: "speed", group: "音色" },
    { key: "textSplitMethod", label: "切句方式", type: "select", options: SPLIT_METHODS, group: "音色" }
  ];
  // 设置页只暴露合成语言、语速、切句三项与音色库；后端/朗读/限制参数用默认值。
  const GROUPS = ["音色"];

  /* ══════════════════════════ 共享状态 ══════════════════════════ */

  const cfg = {
    provider: "gpt-sovits",
    apiUrl: "http://127.0.0.1:9880",
    autoStart: true,
    streaming: true,
    muted: false,
    appDir: "",
    pythonExe: "",
    serverScript: "api_v2.py",
    serverConfig: "",
    startTimeoutMs: 180000,
    refAudioPath: "",
    promptText: "",
    promptLang: "zh",
    textLang: "auto",
    speedFactor: 1.05,
    textSplitMethod: "cut5",
    maxChars: 1200,
    timeoutMs: 120000,
    autoSpeak: true
  };

  let currentKey = null;        // flow key of the message currently being spoken
  let currentAudio = null;
  let currentUrl = null;
  let unlocked = false;

  /* ══════════════════════════ 样式 ══════════════════════════ */

  let cssInjected = false;

  function injectCss() {
    if (cssInjected) return;
    cssInjected = true;
    const s = document.createElement("style");
    s.id = "voicetts-style";
    s.textContent = `
/* 单条朗读喇叭直接长在原生图标行里（时间 / 复制 / 分支 那一排），尺寸和配色
   照抄那一排的原生按钮，否则会比旁边的图标矮一截、颜色也对不上。
   图标行整体由原生 CSS 控制悬停才显形，这里不再自己管显隐。 */
.voicetts-speak-btn{position:relative;box-sizing:border-box;width:calc(28px + var(--dsh-content-font-delta,0px));
  height:calc(28px + var(--dsh-content-font-delta,0px));padding:6px;border:none;border-radius:28px;
  background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;
  display:inline-flex;justify-content:center;align-items:center}
.voicetts-speak-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
.voicetts-speak-btn svg{display:block;width:calc(15px + var(--dsh-content-font-delta,0px));
  height:calc(15px + var(--dsh-content-font-delta,0px))}
/* 悬停提示：文案由 renderSpeaking() 写进 data-tip；浮层挂在 body 上，
   不受消息行 overflow / 层叠上下文裁切，永远画在最上层。 */
.voicetts-tip{position:fixed;z-index:2147483647;padding:3px 7px;border-radius:8px;
  background:var(--dsw-alias-tooltip-bg,rgba(28,28,32,.92));
  color:var(--dsw-static-neutral-bluish-00,#fff);font-size:13px;line-height:20px;white-space:nowrap;
  opacity:0;pointer-events:none;transition:opacity .12s var(--ds-ease-in-out,ease-in-out)}
.voicetts-tip.voicetts-tip-visible{opacity:1}
.voicetts-speak-btn.voicetts-busy{cursor:progress}
/* 同一个 SVG 里两套图标：默认喇叭，朗读中竖条；静音斜杠靠类名与 dashoffset 过渡滑出 */
.voicetts-speak-btn .vt-bars{display:none}
.voicetts-speak-btn.voicetts-speaking .vt-sound{display:none}
.voicetts-speak-btn.voicetts-speaking .vt-bars{display:inline}
.voicetts-mute-btn .vt-bars{display:none}
.voicetts-mute-btn.voicetts-speaking .vt-sound{display:none}
.voicetts-mute-btn.voicetts-speaking .vt-bars{display:inline}
.voicetts-off .voicetts-slash{stroke-dashoffset:0}
/* 全局静音时单条喇叭也画叉：斜杠平时靠 dashoffset 藏起来，这里让它露出来 */
.voicetts-speak-btn.voicetts-global-muted .voicetts-slash{stroke-dashoffset:0}
/* 全局静音开关由会话头左侧插槽渲染，尺寸与原生图标按钮保持一致。 */
.voicetts-mute-btn{flex:none;box-sizing:border-box;width:28px;height:28px;padding:6px;border:none;
  border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;-webkit-app-region:no-drag;
  transition:opacity .34s ease-in-out,background-color .15s,color .34s ease-in-out}
.voicetts-mute-btn svg{display:block;width:16px;height:16px;color:inherit}
.voicetts-mute-btn.voicetts-on{opacity:1}
.voicetts-mute-btn.voicetts-off{opacity:.55;color:var(--dsw-alias-label-tertiary)}
.voicetts-mute-btn.voicetts-speaking{color:#5686FE}
.voicetts-mute-btn:hover{opacity:1;background:var(--dsw-alias-interactive-bg-hover);
  color:var(--dsw-alias-label-secondary)}
.voicetts-mute-btn:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.voicetts-mute-fixed{position:fixed;bottom:20px;right:20px;z-index:2147483000}
/* 那条 45° 斜杠一直画在 SVG 里，靠 stroke-dashoffset 决定露出多少：
   线长 13.2×√2 ≈ 18.67，取 18.7 —— dashoffset 18.7 时整条线都落在间隙里（看不见），
   dashoffset 0 时整条线画满。
   开启 → 关闭：dashoffset 由 18.7 过渡到 0，斜线自左上端向下「滑」出来。
   关闭 → 开启：再过渡回 18.7，斜线自右下端往回缩，最后在左上端消失。
   滑出与收回都是 .34s。 */
.voicetts-slash{stroke-dasharray:18.7;stroke-dashoffset:18.7;transition:stroke-dashoffset .34s ease-in-out}
.voicetts-mute-btn.voicetts-off .voicetts-slash{stroke-dashoffset:0}
.vt-statusbar{display:flex;align-items:center;justify-content:flex-end;gap:8px;width:100%;
  max-width:760px;padding:0 2px}
.vt-status-dot{box-sizing:border-box;width:8px;height:8px;border-radius:50%;flex:none;
  background:var(--dsw-alias-label-tertiary)}
.vt-status-dot[data-state="ok"]{background:var(--dsw-alias-state-success-primary,#16a34a)}
.vt-status-dot[data-state="bad"]{background:var(--dsw-alias-state-error-primary,#dc2626)}
.vt-status-dot[data-state="busy"]{background:var(--dsw-alias-state-warning-primary,#d97706)}
.vt-status-text{font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.vt-section{display:flex;flex-direction:column;gap:16px;width:100%;max-width:760px}
.vt-group{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);
  border-radius:16px;display:flex;flex-direction:column;padding:20px}
.vt-head{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:600;line-height:20px;padding:0 2px 10px}
.vt-row{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:12px 2px;
  border-bottom:1px solid var(--dsw-alias-border-l2)}
.vt-row:last-child{border-bottom:none}
.vt-label{color:var(--dsw-alias-label-primary);font-size:14px;line-height:22px;min-width:0}
.vt-ctl{flex:none;display:flex;align-items:center;gap:6px}
.vt-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-top:4px}
.vt-input{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);
  color:var(--dsw-alias-label-primary);font:inherit;border-radius:8px;padding:4px 8px;font-size:13px;
  line-height:20px;width:240px}
.vt-input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.vt-input[data-wide="1"]{width:420px}
.vt-input[data-num="1"]{width:72px}
.vt-select{box-sizing:border-box;-webkit-appearance:none;appearance:none;width:76px;border:1px solid var(--dsw-alias-border-l2);
  background-color:var(--dsw-alias-bg-layer-3);background-repeat:no-repeat;background-position:right 7px center;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M3 4.6 6 7.4 9 4.6' fill='none' stroke='%238a8a8a' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-size:12px 12px;color:var(--dsw-alias-label-primary);font:inherit;border-radius:8px;padding:4px 22px 4px 8px;
  font-size:13px;line-height:20px;max-width:none;cursor:pointer}
.vt-select:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.vt-select.vt-combo{position:relative;display:inline-flex;align-items:center;gap:4px;width:76px;
  box-sizing:border-box;padding:4px 6px 4px 8px;background-image:none;max-width:none;cursor:text}
.vt-combo-input{box-sizing:border-box;flex:1;min-width:0;width:100%;border:none;background:transparent;
  color:inherit;font:inherit;line-height:20px;padding:0;outline:none;text-align:left}
.vt-combo-input::-webkit-outer-spin-button,.vt-combo-input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
.vt-combo-caret{display:inline-flex;align-items:center;justify-content:center;width:12px;
  color:var(--dsw-alias-label-tertiary);pointer-events:none}
.vt-combo-menu{position:absolute;top:calc(100% + 4px);right:0;min-width:88px;box-sizing:border-box;
  background:var(--dsw-alias-bg-layer-3);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;
  padding:4px;z-index:60;box-shadow:0 6px 20px rgba(0,0,0,.18)}
.vt-combo-item{padding:3px 10px;border-radius:6px;font-size:13px;line-height:20px;
  color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}
.vt-combo-item:hover{background:var(--dsw-alias-bg-layer-2)}
.vt-switch{position:relative;display:inline-flex;cursor:pointer;flex:none}
.vt-switch input{opacity:0;width:1px;height:1px;margin:0;position:absolute}
.vt-track{box-sizing:border-box;width:36px;height:20px;border-radius:10px;border:1px solid var(--dsw-alias-border-l2);
  background:var(--dsw-alias-bg-layer-2);padding:2px;display:inline-flex;align-items:center;
  transition:background .15s,border-color .15s}
.vt-thumb{width:14px;height:14px;border-radius:50%;background:var(--dsw-alias-label-tertiary);
  transition:transform .15s,background .15s}
.vt-switch:hover .vt-track{border-color:var(--dsw-alias-label-dimmed)}
.vt-switch input:checked+.vt-track{border-color:var(--dsw-alias-button-primary-fill);background:var(--dsw-alias-button-primary-fill)}
.vt-switch input:checked+.vt-track .vt-thumb{background:var(--dsw-alias-bg-layer-3);transform:translate(16px)}
.vt-btn{appearance:none;font:inherit;cursor:pointer;color:var(--dsw-alias-label-secondary);background:0 0;
  border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:5px 14px;font-size:13px}
.vt-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.vt-msg{font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.vt-msg[data-state="ok"]{color:var(--dsw-alias-state-success-primary,#16a34a)}
.vt-msg[data-state="bad"]{color:var(--dsw-alias-state-error-primary,#dc2626)}
.vt-msg[data-state="busy"]{color:var(--dsw-alias-label-secondary)}
.vt-lib-list{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;
  max-height:280px;overflow:auto;margin:4px 2px 0}
.vt-lib-item{display:flex;align-items:center;gap:10px;padding:8px 12px;
  border-bottom:1px solid var(--dsw-alias-border-l2);font-size:13px}
.vt-lib-item:last-child{border-bottom:none}
.vt-lib-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--dsw-alias-label-primary)}
.vt-lib-meta{flex:none;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.vt-lib-empty{padding:10px 12px;font-size:12px;line-height:17px;color:var(--dsw-alias-label-tertiary)}
.vt-lib-bar{box-sizing:border-box;width:150px;height:6px;border-radius:3px;overflow:hidden;
  background:var(--dsw-alias-bg-layer-2)}
.vt-lib-bar>i{display:block;height:100%;background:var(--dsw-alias-button-primary-fill);transition:width .2s}
.vt-btn[data-on="1"]{color:var(--dsw-alias-state-business-primary);border-color:var(--dsw-alias-state-business-primary)}
.vt-btn:disabled{opacity:.45;cursor:default}
.vt-btn:disabled:hover{background:0 0;color:var(--dsw-alias-label-secondary)}
`;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ══════════════════════════ 配置 ══════════════════════════ */

  async function loadConfig() {
    try {
      const res = await fetch(CONFIG_URL, { headers: { accept: "application/json" } });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.value && typeof data.value === "object") Object.assign(cfg, data.value);
    } catch { /* keep defaults */ }
  }

  async function saveConfig(patch) {
    const res = await fetch(CONFIG_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config: patch })
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || `HTTP ${res.status}`);
    if (data.value) Object.assign(cfg, data.value);
    return data.value;
  }

  /* ══════════════════════════ 播放 ══════════════════════════ */

  // Autoplay policy: an <audio> element may be blocked until the document has
  // been interacted with. Prime it on the first gesture with a silent clip.
  const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=";

  function unlockAudio() {
    if (unlocked) return;
    unlocked = true;
    getAudioCtx(); // Web Audio 也需要一次用户手势才能出声
    try {
      const a = new Audio(SILENT_WAV);
      a.volume = 0;
      const p = a.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch { /* ignore */ }
  }

  /* ---- streaming playback (Web Audio) ----------------------------------
   * A streaming /tts answer is one WAV header followed by raw PCM, so it can
   * never be handed to an <audio> element as a whole file. Web Audio can take
   * it as it arrives: parse the header once, then schedule each PCM chunk on
   * the context clock, which starts sound on the first segment instead of the
   * last. */

  let audioCtx = null;
  let playCursor = 0;
  const activeSources = new Set();

  function getAudioCtx() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") {
        const p = audioCtx.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
      return audioCtx;
    } catch { return null; }
  }

  /** Minimal RIFF walker — enough to find fmt/ and data. */
  function parseWavHeader(bytes) {
    if (bytes.length < 44) return null;
    const tag = (o) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
    if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    let off = 12;
    let fmt = null;
    while (off + 8 <= bytes.length) {
      const id = tag(off);
      const size = dv.getUint32(off + 4, true);
      if (id === "fmt ") {
        fmt = {
          channels: dv.getUint16(off + 10, true),
          sampleRate: dv.getUint32(off + 12, true),
          bits: dv.getUint16(off + 22, true)
        };
      } else if (id === "data") {
        if (!fmt || fmt.bits !== 16 || !fmt.channels || !fmt.sampleRate) return null;
        return { ...fmt, dataOffset: off + 8 };
      }
      off += 8 + size + (size % 2);
    }
    return null;
  }

  /** Turn one raw PCM chunk into a scheduled AudioBufferSourceNode. */
  function schedulePcm(ctx, bytes, fmt) {
    const frameBytes = fmt.channels * 2;
    const frames = Math.floor(bytes.length / frameBytes);
    if (!frames) return;
    const buffer = ctx.createBuffer(fmt.channels, frames, fmt.sampleRate);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    for (let c = 0; c < fmt.channels; c++) {
      const out = buffer.getChannelData(c);
      for (let i = 0; i < frames; i++) out[i] = view.getInt16((i * fmt.channels + c) * 2, true) / 32768;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const now = ctx.currentTime;
    if (playCursor < now + 0.06) playCursor = now + 0.06; // gapless cursor, with slack
    src.start(playCursor);
    segScheduled = true;
    playCursor += buffer.duration;
    activeSources.add(src);
    src.onended = () => activeSources.delete(src);
  }

  /* ---- 断句：一句一句发，绝不重发全文 ----
   *
   * 流式回复是不断变长的，之前"整段重发"的写法会把每一轮的全文都合成一遍，
   * 一轮比一轮长。改成：以断句符号为界，只把「上一个断句符号之后 ~ 这一个
   * 断句符号之前」的那一句发给后端，游标只前进不回头。 */

  const MAX_BUFFER = 200; // 一直没出现断句符号时的兜底长度

  /** 缓冲区里最后一个断句位置（含紧跟的收尾引号/括号）；-1 = 还没有。 */
  function lastBoundaryIndex(s) {
    let cut = -1;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === "。" || ch === "！" || ch === "？") cut = i;
    }
    return cut;
  }

  let readKey = null; // 正在朗读的消息
  let readText = ""; // 这条消息当前已知的全文
  let readDone = false; // 这条消息不会再变长了
  let readDaemon = false; // 守护循环是否已启动（只启动一次，永不退出）
  let segAbort = null;
  let segScheduled = false; // 当前这段是否已经排进播放时间轴

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function abortSegment() {
    if (segAbort) { try { segAbort.abort(); } catch { /* ignore */ } segAbort = null; }
  }

  function stopSources() {
    for (const src of activeSources) { try { src.stop(); } catch { /* ignore */ } }
    activeSources.clear();
    playCursor = 0;
  }

  /**
   * 每条消息的朗读进度：「已经发出去的那段原文前缀」。
   *
   * 用"前缀"而不是"游标数字"，是因为流式过程中 markdown 会重排、代码块闭合后
   * 会被整段移除，文本会非单调地变化。数字游标一旦错位就会整段跳过；前缀比对
   * 在变化时退回最长公共前缀，最坏是重读一点，绝不会漏读。
   *
   * 进度按消息保存——重开一次朗读会接着上次的位置继续，而不是从头发一遍。
   * 只有显式"恢复本条（从头读）"才清掉它。
   */
  const readProgress = new Map(); // key -> { sent: string }

  function progressOf(key) {
    let p = readProgress.get(key);
    if (!p) { p = { sent: "" }; readProgress.set(key, p); }
    return p;
  }

  /** 开始/切换朗读目标。循环常驻，只跟随 readKey。 */
  function readStart(key) {
    if (readKey !== key) {
      abortSegment();
      stopSources();
      readText = "";
      readDone = false;
    }
    readKey = key;
    currentKey = key;
    renderSpeaking();
    if (!readDaemon) {
      readDaemon = true;
      readLoop().catch(() => { readDaemon = false; });
    }
  }

  /** 喂入最新全文；false = 这条不是当前正在朗读的消息。 */
  function readFeed(key, text, done) {
    if (readKey !== key) return false;
    readText = text;
    if (done) readDone = true;
    return true;
  }

  /**
   * 常驻守护循环：永不退出，readKey 为空时休眠。启动/退出条件不再和
   * readStart 抢时序，避免"循环死了但标记还在"或攒出多个循环。
   */
  async function readLoop() {
    let failures = 0;
    for (;;) {
      const key = readKey;
      if (!key || cfg.muted) {
        if (key) stopAudio();
        failures = 0;
        await sleep(150);
        continue;
      }

      const progress = progressOf(key);
      // 文本非单调变化（重排、代码块闭合后被移除）时退回最长公共前缀。
      if (!readText.startsWith(progress.sent)) {
        let i = 0;
        const n = Math.min(progress.sent.length, readText.length);
        while (i < n && progress.sent[i] === readText[i]) i++;
        progress.sent = progress.sent.slice(0, i);
      }
      const rest = readText.slice(progress.sent.length);

      if (!rest) {
        if (readDone) {
          // 文本发完了，等音频播完再收尾
          const ctx = audioCtx;
          if (ctx) {
            const remaining = playCursor - ctx.currentTime;
            if (remaining > 0) await sleep(remaining * 1000 + 250);
          }
          if (readKey === key) stopAudio();
          failures = 0;
          continue;
        }
        await sleep(120);
        continue;
      }

      // 缓冲区里出现断句符号就整段发出去；没有就继续攒。
      let take = -1;
      const cut = lastBoundaryIndex(rest);
      if (readDone) take = rest.length;
      else if (cut >= 0) take = cut + 1;
      else if (rest.length >= MAX_BUFFER) take = rest.length;
      if (take < 0) { await sleep(100); continue; }

      const raw = rest.slice(0, take);
      const before = progress.sent;
      progress.sent += raw; // 推进的是原文前缀，保证它始终是 readText 的前缀
      const segment = raw.trim();
      if (!segment) continue;
      try {
        await speakSegment(segment, key);
        failures = 0;
      } catch (error) {
        if (readKey !== key) continue;
        // 失败重发只在"这一段还没排出任何声音"时做，否则会重播已经响过的部分
        if (!segScheduled) progress.sent = before;
        failures++;
        if (failures > 5) { stopAudio(); continue; }
        await sleep(900);
      }
    }
  }

  /** 合成一句，排进播放时间轴。 */
  async function speakSegment(text, key) {
    const ctx = getAudioCtx();
    const wantStream = !!cfg.streaming && !!ctx;
    const ac = new AbortController();
    segAbort = ac;
    segScheduled = false;
    const res = await fetch(SPEAK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, stream: wantStream }),
      signal: ac.signal
    });
    if (res.status === 204) return; // host 侧全局静音，什么都没发
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try { const j = await res.json(); if (j && j.error) msg = j.error; } catch { /* ignore */ }
      throw new Error(msg);
    }
    if (readKey !== key) return;

    const ct = String(res.headers.get("content-type") || "");
    if (wantStream && ct.indexOf("audio") >= 0 && res.body && res.body.getReader) {
      await consumeWavStream(ctx, res.body, ac, key);
      return;
    }
    if (!ctx) throw new Error("浏览器不支持 Web Audio");
    scheduleBuffer(ctx, await ctx.decodeAudioData(await res.arrayBuffer()));
  }

  /** 流式 WAV = 一个头 + 连续裸 PCM，逐块排进时间轴。 */
  async function consumeWavStream(ctx, body, ac, key) {
    const reader = body.getReader();
    let pending = new Uint8Array(0);
    let fmt = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (segAbort !== ac || readKey !== key) { try { reader.cancel(); } catch { /* ignore */ } return; }
      if (value && value.length) {
        const merged = new Uint8Array(pending.length + value.length);
        merged.set(pending, 0);
        merged.set(value, pending.length);
        pending = merged;
      }
      if (!fmt) {
        const parsed = parseWavHeader(pending);
        if (!parsed) continue; // 头还没收全
        fmt = parsed;
        pending = pending.subarray(parsed.dataOffset);
      }
      const frameBytes = fmt.channels * 2;
      const usable = pending.length - (pending.length % frameBytes);
      if (usable > 0) {
        schedulePcm(ctx, pending.subarray(0, usable), fmt);
        pending = pending.subarray(usable);
      }
    }
    if (fmt) {
      const frameBytes = fmt.channels * 2;
      const usable = pending.length - (pending.length % frameBytes);
      if (usable > 0) schedulePcm(ctx, pending.subarray(0, usable), fmt);
    }
  }

  function scheduleBuffer(ctx, buffer) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    const now = ctx.currentTime;
    if (playCursor < now + 0.06) playCursor = now + 0.06;
    src.start(playCursor);
    segScheduled = true;
    playCursor += buffer.duration;
    activeSources.add(src);
    src.onended = () => activeSources.delete(src);
  }

  function stopAudio() {
    abortSegment();
    stopSources();
    try { if (currentAudio) { currentAudio.pause(); currentAudio.src = ""; } } catch { /* ignore */ }
    try { if (currentUrl) URL.revokeObjectURL(currentUrl); } catch { /* ignore */ }
    currentAudio = null;
    currentUrl = null;
    readKey = null;
    readText = "";
    readDone = false;
    currentKey = null;
    renderSpeaking();
  }

  /**
   * 图标只装配一次，之后只切换类名。
   *
   * 关键一：SVG 里的 SMIL 动画一旦被重新插入 DOM 就会从第 0 帧重来，
   *         朗读中的均衡器会不停抖。
   * 关键二：静音斜杠靠 stroke-dashoffset 过渡，写 innerHTML 会新建元素、
   *         没有任何上一帧的值可过渡，斜线就只能直接出现。
   */
  function setIcon(btn, name) {
    if (!btn.dataset.voicettsIcon) {
      btn.dataset.voicettsIcon = "1";
      btn.innerHTML = SVG_ICONS;
    }
    btn.classList.toggle("voicetts-speaking", name === "speaking");
    btn.classList.toggle("voicetts-off", name === "mute");
  }

  function renderSpeaking() {
    markSelfMutation();
    const muted = !!cfg.muted;
    document.querySelectorAll("[data-voicetts-speak]").forEach((btn) => {
      const key = btn.dataset.key || "";
      const on = !!key && currentKey === key;
      btn.classList.toggle("voicetts-speaking", on);
      btn.classList.toggle("voicetts-global-muted", muted);
      btn.dataset.tip = muted ? "已关闭语音合成" : on ? "正在播放中" : "已开启语音合成";
      setIcon(btn, muted ? "mute" : on ? "speaking" : "on");
    });
    notifyMute();
  }

  /**
   * 朗读入口。
   *
   * 不再一次性把全文发出去：这里只登记朗读目标并启动读循环，之后由
   * autoSpeakScan 不断把「最新全文」喂进来，循环按断句符号逐句发送。
   *
   * 手动点击同一条 = 开/关；自动朗读重复进入同一条 = 只更新文本，不打断。
   * 全局静音时**不向合成后端发送任何内容**。
   */
  function speak(text, key, opts) {
    const auto = !!(opts && opts.auto);
    const done = !!(opts && opts.done);
    const k = key || "";
    if (cfg.muted) return;
    if (k && readKey === k) {
      if (auto) { readFeed(k, text, done); return; }
      stopAudio();
      return;
    }
    const clean = (text || "").trim();
    if (!clean) return;
    readStart(k);
    readFeed(k, clean, done);
  }

  /* ══════════════════════════ DOM 注入 ══════════════════════════ */

  /** Readable plain text of a markdown container.
   *
   * Code must never reach the speaker: fenced blocks, inline spans, tables,
   * math and attachments are dropped before the text is read. Selectors are
   * deliberately broad — the renderer's hashed class names are not stable, so
   * substring matches on `code` join the real tags. */
  function extractText(md) {
    try {
      const clone = md.cloneNode(true);
      clone
        .querySelectorAll(
          "pre, code, kbd, samp, var, table, svg, img, button, style, script, " +
            "[class*=code], [class*=Code], [class*=highlight], [class*=katex], " +
            "[class*=attachment], [data-voicetts-speak]"
        )
        .forEach((n) => n.remove());
      let text = (clone.innerText || clone.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
      // Second layer: markdown code syntax that survived the DOM pass.
      text = text.replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]*`/g, " ");
      text = text.replace(/[ \t]{2,}/g, " ").trim();
      const MAX = Number(cfg.maxChars) || 1200;
      if (text.length > MAX) text = text.slice(0, MAX);
      return text;
    } catch { return ""; }
  }

  function flowKeyOf(item) {
    return item.getAttribute("data-chat-flow-key") || item.getAttribute("data-chat-anchor-key") || "";
  }

  // 两个 key 属性都没有时的兜底 key。必须**粘住**：React 换掉 step 元素后新元素
  // 上没有 data-voicetts-key，若重新生成，同一条消息就会被当成新消息从头再读一遍。
  // 是否真的换了消息，交给前缀比对去判断。
  let keySeq = 0;
  let stickyKey = "";
  function keyFor(el) {
    if (!el) return "";
    const k = flowKeyOf(el);
    if (k) return k;
    if (!stickyKey) stickyKey = "vt-" + ++keySeq;
    return stickyKey;
  }

  /** One speaker per turn, planted in that turn's native icon row (time / copy /
   * branch) so it lines up with the built-in icons — never in a markdown block,
   * which would let the renderer push it around.
   *
   * EVERY turn's row is already in the DOM: the newest one is shown outright,
   * older ones are merely faded out by `[data-actions-reveal=hover]` (opacity
   * 0 → 1 on hover / focus-within). Planting the button inside the row therefore
   * inherits the native reveal with no visibility CSS of our own.
   *
   * The row belongs to the turn tail node, a SIBLING flow item of the steps, so
   * `actionsRowFor` recovers it from the shared flow container. A turn can be
   * composed of several assistant steps (preamble, reasoning, final answer) but
   * carries a single row, so steps are grouped by the row they precede and the
   * LAST step mapping to a row owns that row's button. */
  function injectSpeakers() {
    if (!document.body) return;
    markSelfMutation();

    const hosts = new Map(); // 图标行 -> 该行读数的那条助手消息
    const tailsByScope = new Map(); // 父节点 -> 它里面的轮次尾节点，每个父节点只查一次
    for (const step of document.querySelectorAll('[data-chat-flow-kind="assistant-step"]')) {
      if (!step.querySelector("[class*=markdown]")) continue;
      const scope = step.parentElement;
      if (!scope) continue;
      let tails = tailsByScope.get(scope);
      if (!tails) {
        tails = [...scope.querySelectorAll('[data-chat-flow-kind="turn-tail"]')];
        tailsByScope.set(scope, tails);
      }
      // 只认排在这条消息之后的第一个轮次尾节点里的图标行；后面的 step 会覆盖前面的，
      // 于是本轮最后一段自然成为这一行的主人。
      for (const tail of tails) {
        if (!(step.compareDocumentPosition(tail) & 4)) continue;
        const row = tail.querySelector('[class*="_actions"]');
        if (row) hosts.set(row, step);
        break;
      }
    }

    // 消息被卸载 / React 整排换掉时，按钮会留在孤儿节点里，清掉。
    document.querySelectorAll("[data-voicetts-speak]").forEach((btn) => {
      if (!hosts.has(btn.parentElement)) btn.remove();
    });

    for (const [host, step] of hosts) attachSpeaker(host, step);
    renderSpeaking();
  }

  /** 图标行里那个喇叭：已经在就更新 key 再摆回锚点后面，不在才新建。 */
  function attachSpeaker(host, step) {
    const key = keyFor(step);
    const btn = host.querySelector("[data-voicetts-speak]");
    if (btn) {
      btn.dataset.key = key;
      // React 会往这一排里插节点，把我们的按钮顶走：每轮都按锚点摆回去。
      placeInRow(host, btn);
      return;
    }

    const el = document.createElement("button");
    el.type = "button";
    el.className = "voicetts-speak-btn";
    el.dataset.voicettsSpeak = "1";
    el.dataset.key = key;
    el.setAttribute("aria-label", "朗读这一条");
    setIcon(el, "on");
    el.addEventListener("pointerenter", () => showTip(el));
    el.addEventListener("pointerleave", hideTip);
    el.addEventListener("focus", () => showTip(el));
    el.addEventListener("blur", hideTip);
    el.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      unlockAudio();
      // 现取 DOM：注入时捕获的节点在流式过程中会被 React 换掉
      const owner = ownerStepOf(el) || step;
      const list = owner ? owner.querySelectorAll("[class*=markdown]") : [];
      const liveKey = keyFor(owner) || el.dataset.key || key;
      el.dataset.key = liveKey;
      if (list.length) toggleMessage(list[list.length - 1], liveKey);
    });
    placeInRow(host, el);
  }

  /* 悬停提示浮层：挂在 body 上，避免被消息行或滚动容器裁切。 */
  let tipEl = null;

  function tipNode() {
    if (!tipEl || !tipEl.isConnected) {
      tipEl = document.createElement("div");
      tipEl.className = "voicetts-tip";
      document.body.appendChild(tipEl);
    }
    return tipEl;
  }

  function showTip(btn) {
    const text = btn.getAttribute("data-tip") || "";
    if (!text) return;
    const t = tipNode();
    t.textContent = text;
    const r = btn.getBoundingClientRect();
    t.style.left = Math.round(r.left + r.width / 2) + "px";
    t.style.top = "0px";
    t.style.transform = "translateX(-50%)";
    t.classList.add("voicetts-tip-visible");
    const tr = t.getBoundingClientRect();
    let top = r.bottom + 8;
    if (top + tr.height > window.innerHeight - 8 && r.top - 8 - tr.height >= 8) {
      top = r.top - 8 - tr.height;
    }
    let left = r.left + r.width / 2;
    const half = tr.width / 2;
    if (left - half < 8) left = 8 + half;
    if (left + half > window.innerWidth - 8) left = window.innerWidth - 8 - half;
    t.style.left = Math.round(left) + "px";
    t.style.top = Math.round(top) + "px";
  }

  function hideTip() {
    if (tipEl) tipEl.classList.remove("voicetts-tip-visible");
  }

  /** 把喇叭摆在「分支」那个原生图标后面。
   *
   * 原生图标按钮都带同一个 `_action` 类（构建哈希，只能子串匹配），其中排在最后
   * 的就是分支按钮；摆到它后面即可，用量 / 用时那几个小标签出现时也不会被拆散。
   * 一行里一个原生图标都没有时退回行尾，至少不会掉出去。 */
  function placeInRow(host, el) {
    let anchor = null;
    for (const b of host.querySelectorAll('button[class*="_action"]')) if (b !== el) anchor = b;
    if (anchor) { if (anchor.nextElementSibling !== el) anchor.after(el); return; }
    if (host.lastElementChild !== el) host.appendChild(el);
  }

  /** 原生图标行：时间 / 复制 / 分支 那一排。
   *
   * 类名是构建哈希（形如 xzv4MW_actions），只能按子串匹配；但同样带 `_actions`
   * 的还有用户气泡行和工具调用行，按子串直接扫会挂错地方。真正的那一行一定在
   * 轮次尾节点 `[data-chat-flow-kind="turn-tail"]` 里，所以先找排在消息之后的
   * 第一个尾节点，再取它里面的图标行 —— 既不会串到上一轮，这一轮还没收尾
   * （图标行尚未渲染）时也自然返回 null，不会把按钮挂到旧消息下面。 */
  function actionsRowFor(step) {
    if (!step) return null;
    const scope = step.parentElement;
    if (!scope) return null;
    for (const tail of scope.querySelectorAll('[data-chat-flow-kind="turn-tail"]')) {
      if (!(step.compareDocumentPosition(tail) & 4)) continue;
      return tail.querySelector('[class*="_actions"]');
    }
    return null;
  }

  /** 图标行反查它读数的那条助手消息（两者平级，没有父子关系）。 */
  function ownerStepOf(el) {
    const host = el.parentElement;
    const steps = [...document.querySelectorAll('[data-chat-flow-kind="assistant-step"]')];
    for (let i = steps.length - 1; i >= 0; i--) if (actionsRowFor(steps[i]) === host) return steps[i];
    return steps.length ? steps[steps.length - 1] : null;
  }

  /**
   * 单条消息的朗读开关（原生图标行里那个喇叭）。
   *
   * 正在读这一条 → 停；没在读 → 停止别条，从头读这一条。
   */
  function toggleMessage(md, key) {
    if (!key) return;
    if (cfg.muted) return;
    if (readKey === key) { stopAudio(); return; }
    stopAudio();
    readProgress.delete(key); // 从头读一遍：显式清掉这条的发送进度
    readStart(key);
    readFeed(key, extractText(md), true);
  }

  /* ══════════════════════════ 自动朗读 ══════════════════════════ */

  const pendingAuto = new Map(); // key -> { text, at }, text still settling
  const autoSpokenKeys = new Set(); // keys already read aloud; never re-read
  const observed = new Map(); // key -> { len, grew }: did we watch it stream?

  /**
   * Auto read-aloud fires at most ONCE per reply.
   *
   * Streaming text grows in bursts, so "stable for 1.5s" alone is not a
   * completion signal: every pause mid-stream would fire a fresh synthesis of
   * everything written so far, each one longer than the last — a queue of
   * re-synthesized prefixes the engine never catches up with. Two gates fix it:
   * the text must settle, AND the whole page must have been quiet, meaning the
   * turn actually finished. Once spoken, a key is never spoken again.
   */
  let lastFirstKey = "";

  function autoSpeakScan() {
    if (!cfg.autoSpeak || cfg.muted) { pendingAuto.clear(); return; }
    const all = [...document.querySelectorAll('[data-chat-flow-kind="assistant-step"]')];
    if (!all.length) { lastFirstKey = ""; return; }

    // 首条助手消息变了 = 换了会话（或整段历史被替换）。此时界面上的内容是
    // 一次性渲染出来的历史，必须当作"没见过"重新观察，否则键复用会让它被
    // 误判成"正在增长"，于是又把整段历史拿去合成。
    const firstKey = flowKeyOf(all[0]);
    if (firstKey !== lastFirstKey) {
      lastFirstKey = firstKey;
      observed.clear();
      pendingAuto.clear();
    }

    const last = all[all.length - 1];
    const mds = last.querySelectorAll("[class*=markdown]");
    if (!mds.length) return;
    const key = keyFor(last);
    if (!key) return;

    const text = extractText(mds[mds.length - 1]);
    if (!text) return;

    // 只朗读"亲眼看着它变长"的消息：历史消息长度不变，不会被误读。否则打开
    // 网页就会把界面上每条历史回复都丢给合成后端。
    const seen = observed.get(key);
    if (!seen) {
      if (observed.size > 500) observed.clear();
      observed.set(key, { len: text.length, grew: false });
      pendingAuto.set(key, { text, at: Date.now() });
      return;
    }
    if (text.length > seen.len) seen.grew = true;
    if (!seen.grew) {
      pendingAuto.set(key, { text, at: Date.now() });
      return;
    }

    const now = Date.now();
    const prev = pendingAuto.get(key);
    if (!prev || prev.text !== text) {
      pendingAuto.set(key, { text, at: now });
      return;
    }
    // 句子可以在流式过程中就发出去，所以"文本稳定"的门槛很短（400ms）；
    // "整页安静 2.5s"才用来判定这一轮真的写完了，好把最后半句也发出去。
    const settled = now - prev.at > 400;
    const quiet = now - lastMutationAt > 2500;
    if (!settled && !quiet) return;
    const done = quiet && now - prev.at > 1500;

    if (autoSpokenKeys.has(key)) {
      // 这条已经在读了：只把新文本喂进去，绝不重头再来
      if (readKey === key) readFeed(key, text, done);
      return;
    }
    autoSpokenKeys.add(key);
    if (autoSpokenKeys.size > 200) autoSpokenKeys.delete(autoSpokenKeys.values().next().value);
    speak(text, key, { auto: true, done });
  }

  /* ══════════════════════════ 观察器 ══════════════════════════ */

  let observer = null;
  let scanTimer = null;
  let pollTimer = null;
  let lastMutationAt = Date.now(); // last time the page did something not our own
  let selfMutationUntil = 0; // ignore our own DOM writes as "activity"

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      ensureDomMute();
      injectSpeakers();
      autoSpeakScan();
    }, 300);
  }

  /** Mark a window in which mutations are ours, not the stream's. */
  function markSelfMutation() {
    selfMutationUntil = Date.now() + 250;
  }

  function onMutations(records) {
    if (Date.now() >= selfMutationUntil) {
      for (const record of records) {
        const target = record.target;
        const own = target && target.nodeType === 1 && target.closest
          && (target.closest("[data-voicetts-speak]") || target.querySelector("[data-voicetts-speak]"));
        if (own) continue;
        lastMutationAt = Date.now();
        break;
      }
    }
    scheduleScan();
  }

  function startObserver() {
    if (!observer && document.body) {
      observer = new MutationObserver(onMutations);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    if (!pollTimer) pollTimer = setInterval(scheduleScan, 900);
  }

  /* ══════════════════════════ 全局喇叭开关 ══════════════════════════ */

  const muteSubs = new Set();

  function notifyMute() {
    for (const fn of muteSubs) {
      try { fn(); } catch { /* ignore */ }
    }
  }

  function toggleGlobalMute(ev) {
    if (ev) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    cfg.muted = !cfg.muted;
    if (cfg.muted) stopAudio();
    notifyMute();
    renderSpeaking();
    injectSpeakers();
    saveConfig({ muted: cfg.muted }).catch(() => {});
  }

  /* 图标行注入：把按钮插进会话头图标行（会话面板 / 更多操作 那一排）的最左边。
     行容器刷新或位置失效时自动补回；真挂不上就退化成右上角固定悬浮按钮，
     保证一定看得见。 */

  let domMuteBtn = null;

  function visibleInPage(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 &&
      r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  }

  function pickMuteHost() {
    for (const row of document.querySelectorAll('[class*="headerUtilities"]')) {
      if (visibleInPage(row)) return row;
    }
    const anchor = document.querySelector('[data-context-menu-trigger]');
    const parent = anchor && anchor.parentElement;
    if (parent && visibleInPage(parent)) return parent;
    const leading = document.querySelector('[data-conversation-header-leading]');
    if (leading && visibleInPage(leading)) return leading;
    return null;
  }

  function beacon(event) {
    try {
      const row = document.querySelector('[class*="headerUtilities"]');
      const anchor = document.querySelector('[data-context-menu-trigger]');
      const btn = domMuteBtn;
      let rect = null;
      if (btn) {
        const r = btn.getBoundingClientRect();
        rect = [r.left, r.top, r.width, r.height].map((n) => Math.round(n));
      }
      fetch("/dsh-voice-tts/debug", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          event,
          at: Date.now(),
          row: row ? String(row.className).slice(0, 80) : null,
          rowVisible: row ? visibleInPage(row) : false,
          more: anchor ? anchor.getAttribute("aria-label") : null,
          mode: btn ? btn.dataset.voicettsMode || "host" : null,
          rect,
          probe: probeDom()
        })
      }).catch(() => {});
    } catch { /* ignore */ }
  }

  /* 探针：把「更多操作」按钮及其父容器、窗口头部的真实类名报回来，
     用来确定图标行容器的选择器。 */
  function probeDom() {
    const info = { more: [], hdr: [], actions: 0 };
    const more = document.querySelectorAll('[data-context-menu-trigger]');
    for (let i = 0; i < more.length && i < 3; i++) {
      const el = more[i];
      const p = el.parentElement;
      const pp = p && p.parentElement;
      info.more.push({
        label: el.getAttribute("aria-label"),
        cls: String(el.className).slice(0, 60),
        parent: p ? String(p.className).slice(0, 90) : null,
        grand: pp ? String(pp.className).slice(0, 90) : null
      });
    }
    for (const el of document.querySelectorAll('[class*="header"]')) {
      if (info.hdr.length >= 6) break;
      if (!visibleInPage(el)) continue;
      info.hdr.push(String(el.className).slice(0, 100));
    }
    info.actions = document.querySelectorAll('button[class*="_action"]').length;
    // 会话头各图标行里都有哪些按钮（标签用于确认「显示会话面板」是哪一个）。
    const rowsInfo = [];
    for (const el of document.querySelectorAll('[class*="headerActions"],[class*="headerUtilities"],[class*="headerCorner"]')) {
      if (!visibleInPage(el) || rowsInfo.length >= 4) continue;
      const kids = [];
      for (const b of el.querySelectorAll("button")) {
        if (kids.length >= 8) break;
        kids.push((b.getAttribute("aria-label") || b.title || b.textContent || "").slice(0, 24));
      }
      rowsInfo.push({ cls: String(el.className).slice(0, 70), kids });
    }
    info.rows = rowsInfo;
    return info;
  }

  function syncDomMute() {
    if (!domMuteBtn) return;
    const muted = !!cfg.muted;
    const label = muted ? "取消全局静音" : "全局静音";
    if (!domMuteBtn.dataset.voicettsIcon) setIcon(domMuteBtn, muted ? "mute" : "on");
    // 大喇叭不跟随朗读状态，朗读时保持静态喇叭图标
    domMuteBtn.classList.remove("voicetts-speaking");
    domMuteBtn.classList.toggle("voicetts-off", muted);
    domMuteBtn.classList.toggle("voicetts-on", !muted);
    domMuteBtn.setAttribute("aria-label", label);
    domMuteBtn.title = label;
    domMuteBtn.dataset.tip = label;
  }

  function attachFixed(btn) {
    btn.dataset.voicettsMode = "fixed";
    btn.classList.add("voicetts-mute-fixed");
    if (btn.parentElement !== document.body) document.body.appendChild(btn);
  }

  function createDomMute() {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "voicetts-mute-btn";
    btn.setAttribute("data-voicetts-mute-dom", "1");
    btn.style.position = "fixed";
    btn.style.zIndex = "2147483000";
    btn.addEventListener("click", toggleGlobalMute);
    btn.addEventListener("pointerenter", () => showTip(btn));
    btn.addEventListener("pointerleave", hideTip);
    btn.addEventListener("focus", () => showTip(btn));
    btn.addEventListener("blur", hideTip);
    return btn;
  }

  let domMuteHideTimer = 0;
  let domMuteHost = null;
  let domMuteRaf = 0;

  /* 每帧跟随：拖侧边栏等连续布局变化时也贴住图标行，不再等下一次扫描。 */
  function updateMutePosition() {
    let host = domMuteHost;
    if (!host || !host.isConnected || !visibleInPage(host)) host = pickMuteHost();
    domMuteHost = host;
    if (!domMuteBtn) return;
    if (!host) {
      if (!domMuteHideTimer) {
        domMuteHideTimer = setTimeout(() => {
          domMuteHideTimer = 0;
          if (!pickMuteHost() && domMuteBtn) domMuteBtn.style.display = "none";
        }, 700);
      }
      return;
    }
    const r = host.getBoundingClientRect();
    if (!(r.width > 0)) return;
    if (domMuteHideTimer) {
      clearTimeout(domMuteHideTimer);
      domMuteHideTimer = 0;
    }
    domMuteBtn.style.display = "";
    domMuteBtn.style.right = "auto";
    domMuteBtn.style.bottom = "auto";
    domMuteBtn.style.left = Math.round(r.left - 34) + "px";
    domMuteBtn.style.top = Math.round(r.top + (r.height - 28) / 2) + "px";
  }

  function placeDomMute() {
    updateMutePosition();
  }

  function startMuteTracker() {
    if (domMuteRaf) return;
    const tick = () => {
      domMuteRaf = requestAnimationFrame(tick);
      if (document.hidden) return;
      updateMutePosition();
    };
    domMuteRaf = requestAnimationFrame(tick);
  }

  function ensureDomMute() {
    // 悬浮层挂 body，按图标行的坐标定位：React 重渲染不会清掉它，
    // 状态图标也不会被反复重建。
    let existing = document.querySelector('[data-voicetts-mute-dom]');
    if (!existing || !existing.isConnected) {
      domMuteBtn = createDomMute();
      attachFixed(domMuteBtn);
      existing = domMuteBtn;
    }
    domMuteBtn = existing;
    updateMutePosition();
    syncDomMute();
    startMuteTracker();
  }

  muteSubs.add(syncDomMute);

  /* ══════════════════════════ 设置页 ══════════════════════════ */

  const h = react.createElement;

  const SPEED_PRESETS = ["0.5", "0.75", "1", "1.25", "1.5", "1.75", "2"];

  function SpeedControl(props) {
    const { value, onChange } = props;
    const v = value === undefined || value === null ? "" : String(value);
    const [open, setOpen] = react.useState(false);
    const timer = react.useRef(null);
    const inputRef = react.useRef(null);
    const openMenu = () => {
      if (timer.current) clearTimeout(timer.current);
      setOpen(true);
    };
    const closeMenu = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setOpen(false), 120);
    };
    const pick = (preset) => {
      if (timer.current) clearTimeout(timer.current);
      setOpen(false);
      onChange("speedFactor", preset);
    };
    return h(
      "div",
      {
        className: "vt-select vt-combo",
        onClick: () => {
          openMenu();
          if (inputRef.current) inputRef.current.focus();
        }
      },
      h(
        "input",
        {
          ref: inputRef,
          className: "vt-combo-input",
          type: "number",
          step: "0.05",
          min: "0.25",
          max: "3",
          value: v,
          placeholder: "1",
          onFocus: openMenu,
          onClick: openMenu,
          onBlur: closeMenu,
          onChange: (e) => onChange("speedFactor", e.target.value)
        }
      ),
      h(
        "span",
        { className: "vt-combo-caret" },
        h(
          "svg",
          { width: 10, height: 10, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.2, "aria-hidden": "true" },
          h("path", { d: "M6 9l6 6 6-6" })
        )
      ),
      open
        ? h(
            "div",
            { className: "vt-combo-menu" },
            SPEED_PRESETS.map((o) =>
              h(
                "div",
                {
                  key: o,
                  className: "vt-combo-item",
                  onMouseDown: (e) => {
                    e.preventDefault();
                    pick(o);
                  }
                },
                o
              )
            )
          )
        : null
    );
  }

  function Field(props) {
    const { field, value, onChange } = props;
    let control;
    if (field.type === "speed") {
      control = h(SpeedControl, { value, onChange });
    } else if (field.type === "boolean") {
      control = h(
        "label",
        { className: "vt-switch" },
        h("input", {
          type: "checkbox",
          checked: !!value,
          onChange: (e) => onChange(field.key, e.target.checked)
        }),
        h("span", { className: "vt-track" }, h("span", { className: "vt-thumb" }))
      );
    } else if (field.type === "select") {
      control = h(
        "select",
        {
          className: "vt-select",
          value: value === undefined || value === null ? "" : String(value),
          onChange: (e) => onChange(field.key, e.target.value)
        },
        field.options.map((o) => h("option", { key: o, value: o }, o))
      );
    } else {
      control = h("input", {
        className: "vt-input",
        type: field.type === "number" ? "number" : "text",
        "data-wide": field.wide ? "1" : undefined,
        "data-num": field.type === "number" ? "1" : undefined,
        value: value === undefined || value === null ? "" : String(value),
        onChange: (e) => onChange(field.key, e.target.value)
      });
    }
    return h(
      "div",
      { className: "vt-row" },
      h("div", { className: "vt-label" }, field.label),
      h("div", { className: "vt-ctl" }, control)
    );
  }

  const TASK_PHASE = { resolving: "解析地址…", downloading: "下载中", extracting: "解压中…", done: "安装完成" };

  function sizeText(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + " B";
    if (n < 1048576) return Math.round(n / 1024) + " KB";
    if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB";
    return (n / 1073741824).toFixed(2) + " GB";
  }

  /** 浏览器侧的音色库：浏览远端目录、下载安装、切换本地音色。 */
  function VoiceLibrary(props) {
    const [cats, setCats] = react.useState([]);
    const [cat, setCat] = react.useState("");
    const [subs, setSubs] = react.useState([]);
    const [sub, setSub] = react.useState("");
    const [models, setModels] = react.useState(null);
    const [filter, setFilter] = react.useState("");
    const [installed, setInstalled] = react.useState([]);
    const [active, setActive] = react.useState("");
    const [task, setTask] = react.useState(null);
    const [msg, setMsg] = react.useState(null);
    const [busy, setBusy] = react.useState(false);

    const getJson = async (url, init) => {
      const res = await fetch(url, init);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.ok === false) {
        throw new Error((data && data.error) || "HTTP " + res.status);
      }
      return data;
    };

    const refreshInstalled = async () => {
      const data = await getJson(VOICES_URL + "/installed");
      setInstalled(data.voices || []);
      setActive(data.active || "");
    };

    react.useEffect(() => {
      let alive = true;
      (async () => {
        try {
          const data = await getJson(VOICES_URL + "/categories");
          if (alive) setCats(data.categories || []);
        } catch (error) {
          if (alive) setMsg({ state: "bad", text: "音色库目录拉取失败：" + String((error && error.message) || error) });
        }
        try {
          await refreshInstalled();
        } catch (error) {
          if (alive) setMsg({ state: "bad", text: "本地音色读取失败：" + String((error && error.message) || error) });
        }
      })();
      return () => { alive = false; };
    }, []);

    react.useEffect(() => {
      if (!cat) return undefined;
      let alive = true;
      (async () => {
        try {
          const data = await getJson(VOICES_URL + "/subcategories?category=" + encodeURIComponent(cat));
          if (!alive) return;
          const list = data.subcategories || [];
          setSubs(list);
          setSub((cur) => (list.indexOf(cur) >= 0 ? cur : list[0] || ""));
        } catch (error) {
          if (alive) setMsg({ state: "bad", text: String((error && error.message) || error) });
        }
      })();
      return () => { alive = false; };
    }, [cat]);

    react.useEffect(() => {
      if (!cat || !sub) return undefined;
      let alive = true;
      setModels(null);
      (async () => {
        try {
          const data = await getJson(
            VOICES_URL + "/models?category=" + encodeURIComponent(cat) + "&subcategory=" + encodeURIComponent(sub)
          );
          if (alive) setModels(data.models || []);
        } catch (error) {
          if (!alive) return;
          setModels([]);
          setMsg({ state: "bad", text: String((error && error.message) || error) });
        }
      })();
      return () => { alive = false; };
    }, [cat, sub]);

    const running = !!(task && task.state === "running");

    react.useEffect(() => {
      if (!running) return undefined;
      const timer = setInterval(async () => {
        try {
          const data = await getJson(VOICES_URL + "/task");
          setTask(data.task);
          if (data.task && data.task.state !== "running") await refreshInstalled();
        } catch { /* 单次轮询失败就等下一轮 */ }
      }, 1000);
      return () => clearInterval(timer);
    }, [running]);

    const onDownload = async (name) => {
      setMsg(null);
      try {
        const data = await getJson(VOICES_URL + "/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category: cat, subcategory: sub, dataname: name })
        });
        setTask(data.task);
      } catch (error) {
        setMsg({ state: "bad", text: "开始下载失败：" + String((error && error.message) || error) });
      }
    };

    const onCancel = async () => {
      try {
        await getJson(VOICES_URL + "/cancel", { method: "POST" });
      } catch { /* 取消失败由下一次轮询体现 */ }
    };

    const onActivate = async (name) => {
      setBusy(true);
      setMsg({ state: "busy", text: "正在把音色交给后端，首次切换要等模型加载…" });
      try {
        const data = await getJson(VOICES_URL + "/activate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name })
        });
        setActive((data.value && data.value.activeVoice) || name);
        if (data.value && props.onApply) props.onApply(data.value);
        setMsg({ state: "ok", text: "已切换到 " + name });
      } catch (error) {
        setMsg({ state: "bad", text: "切换失败：" + String((error && error.message) || error) });
      } finally {
        setBusy(false);
      }
    };

    const onRemove = async (name) => {
      if (!window.confirm("删除音色「" + name + "」？磁盘上的权重文件会一并删除。")) return;
      setBusy(true);
      try {
        const data = await getJson(VOICES_URL + "/remove", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name })
        });
        setInstalled(data.voices || []);
        setActive((data.value && data.value.activeVoice) || "");
        if (data.value && props.onApply) props.onApply(data.value);
        setMsg({ state: "ok", text: "已删除 " + name });
      } catch (error) {
        setMsg({ state: "bad", text: "删除失败：" + String((error && error.message) || error) });
      } finally {
        setBusy(false);
      }
    };

    const keyword = filter.trim().toLowerCase();
    const shown = (models || []).filter((m) => !keyword || String(m.name).toLowerCase().indexOf(keyword) >= 0);
    const pct = task && task.total ? Math.min(100, Math.round((task.received / task.total) * 100)) : 0;

    let progress = null;
    if (running) {
      progress = h(
        "div",
        { className: "vt-row" },
        h("div", { className: "vt-label" }, (TASK_PHASE[task.phase] || task.phase) + " · " + task.name),
        h(
          "div",
          { className: "vt-ctl" },
          h("div", { className: "vt-lib-bar" }, h("i", { style: { width: pct + "%" } })),
          h(
            "span",
            { className: "vt-lib-meta" },
            task.phase === "downloading"
              ? pct + "%  " + sizeText(task.received) + " / " + sizeText(task.total)
              : TASK_PHASE[task.phase] || task.phase
          ),
          h("button", { type: "button", className: "vt-btn", onClick: onCancel }, "取消")
        )
      );
    } else if (task && task.state === "error") {
      progress = h(
        "div",
        { className: "vt-row" },
        h("div", { className: "vt-msg", "data-state": "bad" }, task.name + " 下载失败：" + (task.error || ""))
      );
    }

    return h(
      "div",
      { className: "vt-group" },
      h("div", { className: "vt-head" }, "音色库 · " + (props.voiceDir || "未设置目录")),
      h(
        "div",
        { className: "vt-row" },
        h("div", { className: "vt-label" }, "远端音色包"),
        h(
          "div",
          { className: "vt-ctl" },
          h(
            "select",
            { className: "vt-select", value: cat, onChange: (e) => setCat(e.target.value) },
            h("option", { value: "" }, "选择系列"),
            cats.map((c) => h("option", { key: c, value: c }, c))
          ),
          h(
            "select",
            {
              className: "vt-select",
              value: sub,
              disabled: !subs.length,
              onChange: (e) => setSub(e.target.value)
            },
            subs.map((s) => h("option", { key: s, value: s }, s))
          ),
          h("input", {
            className: "vt-input",
            style: { width: "140px" },
          placeholder: "搜索",
            value: filter,
            onChange: (e) => setFilter(e.target.value)
          })
        )
      ),
      models === null
        ? h("div", { className: "vt-lib-empty" }, cat && sub ? "加载中…" : "先选系列和语言")
        : shown.length
          ? h(
              "div",
              { className: "vt-lib-list" },
              shown.map((m) =>
                h(
                  "div",
                  { className: "vt-lib-item", key: m.name },
                  h("span", { className: "vt-lib-name" }, m.name),
                  h("span", { className: "vt-lib-meta" }, m.downloads ? m.downloads + " 次下载" : ""),
                  h(
                    "button",
                    {
                      type: "button",
                      className: "vt-btn",
                      disabled: running || busy,
                      onClick: () => onDownload(m.name)
                    },
                    "下载"
                  )
                )
              )
            )
          : h("div", { className: "vt-lib-empty" }, models.length ? "没有匹配的音色" : "这个分类下没有音色"),
      progress,
      h(
        "div",
        { className: "vt-row" },
        h("div", { className: "vt-label" }, "本地音色"),
        h("div", { className: "vt-ctl" }, h("span", { className: "vt-lib-meta" }, installed.length ? installed.length + " 个" : "暂无"))
      ),
      installed.length
        ? h(
            "div",
            { className: "vt-lib-list" },
            installed.map((v) =>
              h(
                "div",
                { className: "vt-lib-item", key: v.name },
                h("span", { className: "vt-lib-name" }, v.name),
                v.name === active ? h("span", { className: "vt-lib-meta" }, "使用中") : null,
                h(
                  "button",
                  {
                    type: "button",
                    className: "vt-btn",
                    "data-on": v.name === active ? "1" : undefined,
                    disabled: busy || v.name === active || !v.pth || !v.ckpt,
                    onClick: () => onActivate(v.name)
                  },
                  v.name === active ? "当前" : "使用"
                ),
                h(
                  "button",
                  { type: "button", className: "vt-btn", disabled: busy, onClick: () => onRemove(v.name) },
                  "删除"
                )
              )
            )
          )
        : h("div", { className: "vt-lib-empty" }, "还没有从音色库安装过音色"),
      msg ? h("div", { className: "vt-row" }, h("div", { className: "vt-msg", "data-state": msg.state }, msg.text)) : null
    );
  }

  function Section() {
    const [value, setValue] = react.useState(null);
    const [status, setStatus] = react.useState("loading");
    const [notice, setNotice] = react.useState(null);
    const [health, setHealth] = react.useState(null);
    const autoStartedAt = react.useRef(0);

    react.useEffect(() => {
      let alive = true;
      (async () => {
        try {
          const res = await fetch(CONFIG_URL, { headers: { accept: "application/json" } });
          const data = await res.json();
          if (!alive) return;
          valueRef.current = (data && data.value) || {};
          setValue(valueRef.current);
          setStatus("ready");
        } catch (error) {
          if (!alive) return;
          setStatus("error");
          setNotice(String((error && error.message) || error));
        }
      })();
      return () => { alive = false; };
    }, []);

    // 改完立刻保存（防抖 500ms），不再需要"保存"按钮
    const valueRef = react.useRef(null);
    const saveTimer = react.useRef(null);

    const persist = async (v) => {
      setStatus("saving");
      try {
        const patch = {};
        for (const f of FIELDS) {
          let x = v ? v[f.key] : undefined;
          if (f.type === "number") x = Number(x);
          patch[f.key] = x;
        }
        const saved = await saveConfig(patch);
        valueRef.current = saved || patch;
        setValue(saved || patch);
        Object.assign(cfg, valueRef.current || {});
        notifyMute();
        renderSpeaking();
        setStatus("ready");
        setNotice("已保存");
        setTimeout(() => setNotice(null), 1200);
      } catch (error) {
        setStatus("error");
        setNotice("保存失败：" + String((error && error.message) || error));
      }
    };

    const onChange = (key, next) => {
      const nv = { ...(valueRef.current || value || {}), [key]: next };
      valueRef.current = nv;
      setValue(nv);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => { void persist(nv); }, 500);
    };

    // 自动探测后端状态：连接正常 6s 一次，异常 3s 一次；autoStart 开启且掉线时
    // 自动发起拉起（20s 冷却，避免反复拉模型），不需要手动「测试 / 启动」。
    react.useEffect(() => {
      let alive = true;
      let timer = null;
      const tick = async () => {
        let data = null;
        try {
          const res = await fetch(HEALTH_URL, { headers: { accept: "application/json" }, cache: "no-store" });
          data = await res.json();
        } catch (error) {
          data = { ok: false, error: String((error && error.message) || error) };
        }
        if (!alive) return;
        setHealth(data || { ok: false });
        const down = !(data && data.ok);
        if (down && !(data && data.starting) && cfg.autoStart &&
            Date.now() - autoStartedAt.current > 20000) {
          autoStartedAt.current = Date.now();
          fetch("/dsh-voice-tts/start", { method: "POST" }).catch(() => {});
        }
        timer = setTimeout(tick, down ? 3000 : 6000);
      };
      tick();
      return () => { alive = false; if (timer) clearTimeout(timer); };
    }, []);

    if (status === "loading") {
      return h("div", { style: { padding: "16px", fontSize: "13px", opacity: 0.7 } }, "语音TTS · 加载中…");
    }

    return h(
      "div",
      { className: "vt-section" },
      h(
        "div",
        { className: "vt-statusbar" },
        h("span", {
          className: "vt-status-dot",
          "data-state": health == null ? "busy" : health.ok ? "ok" : health.starting ? "busy" : "bad"
        }),
        h(
          "span",
          { className: "vt-status-text" },
          health == null
            ? "正在检测后端连接…"
            : health.ok
              ? `后端已连接${health.apiUrl ? " · " + health.apiUrl : ""}`
              : health.starting
                ? "后端掉线，正在自动拉起…"
                : `后端未连接${health.error ? " · " + health.error : ""}，自动重试中`
        )
      ),
      GROUPS.map((g) =>
        h(
          "div",
          { className: "vt-group", key: g },
          h("div", { className: "vt-head" }, g),
          FIELDS.filter((f) => f.group === g).map((f) =>
            h(Field, { key: f.key, field: f, value: value ? value[f.key] : undefined, onChange })
          )
        )
      ),
      h(VoiceLibrary, {
        voiceDir: value ? value.voiceDir : "",
        onApply: (v) => {
          if (!v) return;
          valueRef.current = { ...(valueRef.current || {}), ...v };
          setValue(valueRef.current);
        }
      }),
      notice ? h("div", { className: "vt-foot" }, h("span", { className: "vt-msg" }, notice)) : null
    );
  }

  /* ══════════════════════════ 启动 ══════════════════════════ */

  function boot() {
    injectCss();
    document.addEventListener("pointerdown", unlockAudio, { once: true, capture: true });
    document.addEventListener("keydown", unlockAudio, { once: true, capture: true });
    // 提示浮层用 fixed 定位，滚动或缩放时先收起，避免停在旧坐标上。
    window.addEventListener("scroll", hideTip, { capture: true, passive: true });
    window.addEventListener("resize", hideTip, { passive: true });
    // 旧版本注册过一组监听器，HMR 重载时先卸掉。
    if (window.__voicettsMuteRepos) {
      try { window.__voicettsMuteRepos(); } catch (_) {}
      window.__voicettsMuteRepos = null;
    }
    if (!readDaemon) { readDaemon = true; readLoop().catch(() => { readDaemon = false; }); }
    loadConfig().then(() => {
      notifyMute();
      renderSpeaking();
      injectSpeakers();
      autoSpeakScan();
    });
    injectSpeakers();
    startObserver();
    ensureDomMute();
    window.addEventListener("resize", placeDomMute, { passive: true });
    setTimeout(() => beacon("probe"), 2500);
  }

  function apply(ctx) {
    ctx.slots.inject("settings.section", () =>
      ctx.slots.register(
        {
          name: "settings.section",
          id: "dsh-voice-tts",
          order: 55,
          label: () => "语音TTS",
          locale: NS,
          inject: () => ({})
        },
        () => react.createElement(Section)
      )
    );

    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
    else boot();
  }

  exports.name = "dsh-voice-tts";
  exports.inject = ["slots"];
  exports.apply = apply;
  return module.exports;
}});
