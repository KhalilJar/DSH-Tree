'use strict'

/**
 * WS4「画布优先的现代工作台」视觉系统。
 * 只消费宿主真实主题 alias（测试会静态守卫），状态色克制使用：6px 点 / 柔胶囊 / 2px 分段条。
 * 所有类名以 dt- 开头，限定在 data-dsh-terms-panel 内，不污染宿主其它界面。
 */
const DESIGN_CSS = `
.dt-shell,.dt-shell *,.dt-shell *::before,.dt-shell *::after{box-sizing:border-box}
.dt-shell{
  --dt-ink:var(--dsw-alias-label-primary,#e8eaed);
  --dt-ink2:var(--dsw-alias-label-secondary,#a9b0bd);
  --dt-ink3:var(--dsw-alias-label-tertiary,#7d8595);
  --dt-line:var(--dsw-alias-border-l2,rgba(127,127,127,.24));
  --dt-line2:var(--dsw-alias-border-l3,rgba(127,127,127,.4));
  --dt-base:var(--dsw-alias-bg-layer-2,#151922);
  --dt-surface:var(--dsw-alias-settings-card-fill,#1b202b);
  --dt-elevated:var(--dsw-alias-button-elevated-fill,#242a36);
  --dt-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));
  --dt-accent:var(--dsw-alias-state-business-primary,#5b9cff);
  --dt-amber:var(--dsw-alias-state-warn-primary,#e0a43c);
  --dt-green:var(--dsw-alias-state-success-primary,#34b88a);
  --dt-danger:var(--dsw-alias-state-error-primary,#e46a6a);
  --dt-oncolor:var(--dsw-alias-label-on-color,#ffffff);
  --dt-tip-bg:var(--dsw-alias-tooltip-bg,#12151b);
  --dt-tip-ink:var(--dsw-alias-tooltip-label,#e8eaed);
  --dt-ease:cubic-bezier(.22,.8,.28,1);
  position:relative;display:flex;flex-direction:column;flex:1 1 auto;width:100%;height:100%;min-height:0;min-width:0;overflow:hidden;isolation:isolate;container-type:inline-size;
  font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif;font-size:13px;line-height:1.5;color:var(--dt-ink);text-align:left;
  background:radial-gradient(900px 420px at 12% -12%,color-mix(in srgb,var(--dt-accent) 11%,transparent),transparent 70%),radial-gradient(700px 360px at 100% 108%,color-mix(in srgb,var(--dt-green) 7%,transparent),transparent 72%),linear-gradient(180deg,color-mix(in srgb,var(--dt-base) 88%,var(--dt-elevated) 12%),var(--dt-base));
}
.dt-shell button,.dt-shell input,.dt-shell textarea,.dt-shell select{font:inherit;color:inherit}
.dt-shell button{cursor:pointer}
.dt-shell button:disabled{cursor:not-allowed;opacity:.5}
.dt-shell :focus-visible{outline:2px solid color-mix(in srgb,var(--dt-accent) 72%,transparent);outline-offset:2px}
.dt-shell ::selection{background:color-mix(in srgb,var(--dt-accent) 32%,transparent)}

/* 顶部总览条 */
.dt-top{flex:0 0 auto;display:flex;align-items:center;gap:10px;min-height:48px;padding:7px 12px 7px 14px;border-bottom:1px solid var(--dt-line);background:color-mix(in srgb,var(--dt-base) 72%,transparent);backdrop-filter:blur(16px) saturate(1.25);z-index:20;position:relative}
.dt-brand{display:flex;align-items:center;gap:9px;min-width:0;flex:0 0 auto}
.dt-brand-mark{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;color:var(--dt-accent);background:linear-gradient(145deg,color-mix(in srgb,var(--dt-accent) 20%,var(--dt-elevated)),color-mix(in srgb,var(--dt-elevated) 82%,transparent));border:1px solid color-mix(in srgb,var(--dt-accent) 26%,var(--dt-line));box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
.dt-brand-text{display:flex;flex-direction:column;line-height:1.15;min-width:0}
.dt-brand-title{font-size:14px;font-weight:680;letter-spacing:.02em;white-space:nowrap}
.dt-brand-sub{font-size:10px;color:var(--dt-ink3);letter-spacing:.06em;white-space:nowrap;margin-top:2px}
.dt-top-spacer{flex:1 1 auto;min-width:2px}
.dt-stats{display:flex;align-items:center;gap:10px;flex:0 1 auto;min-width:0}
.dt-stat{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--dt-ink2);white-space:nowrap;font-variant-numeric:tabular-nums}
.dt-stat b{font-weight:650;color:var(--dt-ink)}
.dt-dot{width:7px;height:7px;border-radius:50%;flex:0 0 auto;background:var(--dt-amber);box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-amber) 13%,transparent)}
.dt-dot[data-status="learning"]{background:var(--dt-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-accent) 13%,transparent)}
.dt-dot[data-status="known"]{background:var(--dt-green);box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-green) 13%,transparent)}
.dt-mastery{display:flex;align-items:center;gap:7px;flex:0 0 auto;padding-left:10px;border-left:1px solid var(--dt-line);height:24px}
.dt-mastery-label{font-size:10.5px;color:var(--dt-ink3);white-space:nowrap}
.dt-mastery-track{width:64px;height:4px;border-radius:99px;background:color-mix(in srgb,var(--dt-ink3) 18%,transparent);overflow:hidden;display:flex}
.dt-mastery-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,color-mix(in srgb,var(--dt-green) 72%,transparent),var(--dt-green));transition:width .35s var(--dt-ease)}
.dt-mastery-pct{font-size:11px;font-weight:650;font-variant-numeric:tabular-nums;color:var(--dt-ink2);min-width:30px;text-align:right}
.dt-top-actions{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.dt-top-divider{width:1px;height:18px;background:var(--dt-line);margin:0 3px}
.dt-iconbtn{width:28px;height:28px;flex:0 0 auto;display:inline-grid;place-items:center;padding:0;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--dt-ink2);transition:background .16s var(--dt-ease),color .16s var(--dt-ease),border-color .16s var(--dt-ease),transform .16s var(--dt-ease)}
.dt-iconbtn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-iconbtn:active{transform:scale(.94)}
.dt-iconbtn[aria-pressed="true"],.dt-iconbtn.is-active{background:color-mix(in srgb,var(--dt-accent) 13%,transparent);border-color:color-mix(in srgb,var(--dt-accent) 26%,transparent);color:var(--dt-accent)}
.dt-iconbtn.is-danger:hover{background:color-mix(in srgb,var(--dt-danger) 12%,transparent);color:var(--dt-danger);border-color:color-mix(in srgb,var(--dt-danger) 24%,transparent)}
.dt-iconbtn.is-sm{width:24px;height:24px;border-radius:7px}
.dt-spin{animation:dtSpin 1s linear infinite}
@keyframes dtSpin{to{transform:rotate(360deg)}}
.dt-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:31px;padding:0 13px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--dt-ink2);font-size:12px!important;font-weight:560!important;letter-spacing:.02em;white-space:nowrap;transition:background .16s var(--dt-ease),border-color .16s var(--dt-ease),color .16s var(--dt-ease),box-shadow .16s var(--dt-ease),transform .16s var(--dt-ease)}
.dt-btn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-btn:active{transform:translateY(1px)}
.dt-btn.is-ghost{border-color:var(--dt-line);background:color-mix(in srgb,var(--dt-surface) 55%,transparent)}
.dt-btn.is-ghost:hover{border-color:var(--dt-line2);background:var(--dt-elevated)}
.dt-btn.is-accent{color:var(--dt-ink);border-color:color-mix(in srgb,var(--dt-accent) 42%,var(--dt-line));background:linear-gradient(180deg,color-mix(in srgb,var(--dt-accent) 24%,var(--dt-elevated)),color-mix(in srgb,var(--dt-accent) 13%,var(--dt-elevated)));box-shadow:0 4px 14px -6px color-mix(in srgb,var(--dt-accent) 55%,transparent),inset 0 1px 0 rgba(255,255,255,.10)}
.dt-btn.is-accent:hover{border-color:color-mix(in srgb,var(--dt-accent) 62%,var(--dt-line));background:linear-gradient(180deg,color-mix(in srgb,var(--dt-accent) 32%,var(--dt-elevated)),color-mix(in srgb,var(--dt-accent) 19%,var(--dt-elevated)))}
.dt-btn.is-soft{border-color:color-mix(in srgb,var(--dt-green) 32%,var(--dt-line));color:var(--dt-ink);background:color-mix(in srgb,var(--dt-green) 10%,transparent)}
.dt-btn.is-soft:hover{background:color-mix(in srgb,var(--dt-green) 17%,transparent);border-color:color-mix(in srgb,var(--dt-green) 48%,var(--dt-line))}
.dt-btn.is-danger{color:var(--dt-danger);border-color:color-mix(in srgb,var(--dt-danger) 30%,transparent);background:color-mix(in srgb,var(--dt-danger) 8%,transparent)}
.dt-btn.is-sm{height:27px;padding:0 10px;font-size:11.5px!important;border-radius:8px}
.dt-kbd{display:inline-flex;align-items:center;gap:3px;font-size:10px;color:var(--dt-ink3);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:0}

/* 主区与侧栏 */
.dt-main{flex:1 1 auto;min-height:0;min-width:0;display:flex;position:relative;overflow:hidden}
.dt-canvas{position:relative;flex:1 1 auto;min-width:0;min-height:0;display:flex;overflow:hidden}
.dt-resizer{flex:0 0 5px;width:5px;cursor:col-resize;position:relative;z-index:18;touch-action:none;background:transparent}
.dt-resizer::after{content:"";position:absolute;top:10px;bottom:10px;left:2px;width:1px;border-radius:1px;background:var(--dt-line);transition:background .16s,box-shadow .16s}
.dt-resizer:hover::after,.dt-resizer.is-dragging::after{background:var(--dt-accent);box-shadow:0 0 0 1px color-mix(in srgb,var(--dt-accent) 30%,transparent)}
.dt-side{display:flex;flex-direction:column;min-height:0;min-width:0;flex:0 0 auto;overflow:hidden;background:color-mix(in srgb,var(--dt-surface) 74%,var(--dt-base));backdrop-filter:blur(18px) saturate(1.18);border-left:1px solid var(--dt-line);z-index:16;animation:dtAsideIn .24s var(--dt-ease)}
@keyframes dtAsideIn{from{opacity:0;transform:translateX(10px)}to{opacity:1;transform:none}}
.dt-shell[data-mode="narrow"] .dt-side{position:absolute;top:10px;right:10px;bottom:10px;z-index:40;width:min(356px,calc(100% - 20px))!important;border:1px solid var(--dt-line2);border-radius:16px;overflow:hidden;animation:dtDrawerIn .24s var(--dt-ease);background:color-mix(in srgb,var(--dt-surface) 90%,var(--dt-base));box-shadow:-18px 24px 54px -12px rgba(0,0,0,.55),0 5px 18px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.05)}
@keyframes dtDrawerIn{from{opacity:0;transform:translateX(18px) scale(.985)}to{opacity:1;transform:none}}
.dt-side-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dt-ink3) 32%,transparent) transparent}
.dt-side-scroll::-webkit-scrollbar{width:8px}
.dt-side-scroll::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dt-ink3) 26%,transparent);border-radius:8px;border:2px solid transparent;background-clip:padding-box}

/* 画布 */
.dt-graph-shell{position:relative;flex:1 1 auto;min-width:0;min-height:0;display:flex;overflow:hidden}
.dt-graph{position:relative;flex:1 1 auto;min-width:0;min-height:0;overflow:auto;cursor:grab;touch-action:none;overscroll-behavior:contain;user-select:none;-webkit-user-select:none;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dt-ink3) 30%,transparent) transparent;background-image:radial-gradient(circle at 1px 1px,color-mix(in srgb,var(--dt-ink3) 24%,transparent) 1px,transparent 1.25px);background-size:22px 22px;background-position:2px 2px}
.dt-graph.is-dragging{cursor:grabbing}
.dt-graph::-webkit-scrollbar{width:9px;height:9px}
.dt-graph::-webkit-scrollbar-corner{background:transparent}
.dt-graph::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dt-ink3) 28%,transparent);border-radius:9px;border:2px solid transparent;background-clip:padding-box}
.dt-graph::-webkit-scrollbar-thumb:hover{background:color-mix(in srgb,var(--dt-ink3) 46%,transparent);background-clip:padding-box}
.dt-graph-svg{display:block;overflow:visible}
.dt-graph-svg text{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif;pointer-events:none}
.dt-node{cursor:pointer}
.dt-node .dt-node-add{opacity:0;transition:opacity .15s var(--dt-ease);pointer-events:none}
.dt-node:hover .dt-node-add,.dt-node:focus-visible .dt-node-add{opacity:1;pointer-events:auto}
.dt-node-add:hover circle{fill:var(--dt-accent)!important}
.dt-zoom{position:absolute;right:14px;bottom:14px;z-index:9;display:flex;align-items:center;gap:1px;padding:3px;border-radius:999px;background:color-mix(in srgb,var(--dt-elevated) 78%,transparent);backdrop-filter:blur(14px) saturate(1.2);border:1px solid var(--dt-line);box-shadow:0 8px 24px -8px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.05)}
.dt-zoom-pct{padding:0 8px 0 10px;font-size:11px;font-weight:620;color:var(--dt-ink2);font-variant-numeric:tabular-nums;min-width:42px;text-align:center;letter-spacing:.02em}
.dt-zoom-btn{height:24px;min-width:24px;padding:0 8px;border:0;border-radius:999px;background:transparent;color:var(--dt-ink2);font-size:11px!important;font-weight:560;display:inline-flex;align-items:center;justify-content:center;gap:4px;transition:background .15s,color .15s}
.dt-zoom-btn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-float-tag{position:absolute;left:14px;top:12px;z-index:8;display:inline-flex;align-items:center;gap:6px;max-width:calc(100% - 140px);padding:4px 10px 4px 8px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dt-accent) 24%,var(--dt-line));background:color-mix(in srgb,var(--dt-elevated) 72%,transparent);backdrop-filter:blur(12px);font-size:11px;color:var(--dt-ink2);box-shadow:0 4px 14px -8px rgba(0,0,0,.4)}
.dt-float-tag b{color:var(--dt-ink);font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:170px}
.dt-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:28px;text-align:center;animation:dtRise .32s var(--dt-ease)}
.dt-empty-art{width:92px;height:92px;border-radius:28px;display:grid;place-items:center;color:var(--dt-accent);background:radial-gradient(circle at 30% 25%,color-mix(in srgb,var(--dt-accent) 24%,transparent),transparent 64%),linear-gradient(160deg,color-mix(in srgb,var(--dt-surface) 90%,var(--dt-elevated)),var(--dt-base));border:1px solid color-mix(in srgb,var(--dt-accent) 24%,var(--dt-line));box-shadow:0 24px 50px -24px color-mix(in srgb,var(--dt-accent) 55%,transparent),inset 0 1px 0 rgba(255,255,255,.07);margin-bottom:4px}
.dt-empty-title{font-size:16px;font-weight:660;letter-spacing:.01em}
.dt-empty-hint{font-size:12px;color:var(--dt-ink2);max-width:300px;line-height:1.75;margin:0 0 4px}
@keyframes dtRise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}

/* 右栏：索引 */
.dt-index{display:flex;flex-direction:column;flex:0 0 auto;border-bottom:1px solid var(--dt-line);min-height:0;position:relative}
.dt-index-head{display:flex;align-items:center;gap:7px;padding:11px 12px 7px 14px}
.dt-index-title{font-size:11px;font-weight:670;letter-spacing:.085em;color:var(--dt-ink3);text-transform:uppercase;margin:0}
.dt-index-count{font-size:10.5px;color:var(--dt-ink3);font-variant-numeric:tabular-nums;padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--dt-ink3) 11%,transparent)}
.dt-search{position:relative;padding:0 12px 8px 14px}
.dt-search-icon{position:absolute;left:23px;top:9px;color:var(--dt-ink3);pointer-events:none}
.dt-search-input{width:100%;height:32px;padding:0 28px 0 31px;border-radius:9px;border:1px solid var(--dt-line);background:color-mix(in srgb,var(--dt-base) 55%,transparent);color:var(--dt-ink);font-size:12px!important;outline:none;transition:border-color .16s,box-shadow .16s,background .16s}
.dt-search-input::placeholder{color:var(--dt-ink3)}
.dt-search-input:focus{border-color:color-mix(in srgb,var(--dt-accent) 52%,var(--dt-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-accent) 13%,transparent);background:color-mix(in srgb,var(--dt-base) 82%,transparent);outline:none}
.dt-search-clear{position:absolute;right:17px;top:6px;width:20px;height:20px;border:0;background:transparent;color:var(--dt-ink3);display:grid;place-items:center;border-radius:6px;padding:0}
.dt-search-clear:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-filters{display:flex;gap:5px;flex-wrap:wrap;padding:0 12px 9px 14px}
.dt-filter{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--dt-ink2);font-size:11px!important;font-weight:540;white-space:nowrap;transition:background .15s,border-color .15s,color .15s}
.dt-filter:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-filter[aria-pressed="true"]{background:color-mix(in srgb,var(--dt-accent) 12%,transparent);border-color:color-mix(in srgb,var(--dt-accent) 26%,transparent);color:var(--dt-ink)}
.dt-filter b{font-weight:650;color:var(--dt-ink2);font-variant-numeric:tabular-nums;font-size:10.5px}
.dt-index-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:2px 12px 12px;overflow-y:auto;max-height:204px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dt-ink3) 28%,transparent) transparent;align-content:start}
.dt-index-list::-webkit-scrollbar{width:7px}
.dt-index-list::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dt-ink3) 26%,transparent);border-radius:7px}
.dt-index-empty{padding:14px 8px 16px;text-align:center;color:var(--dt-ink3);font-size:11.5px;grid-column:1/-1;line-height:1.7}
.dt-card{display:flex;flex-direction:column;gap:3px;min-width:0;text-align:left;padding:7px 9px 8px;border-radius:10px;border:1px solid var(--dt-line);background:color-mix(in srgb,var(--dt-base) 38%,transparent);color:var(--dt-ink);transition:border-color .15s var(--dt-ease),background .15s var(--dt-ease),transform .15s var(--dt-ease),box-shadow .15s var(--dt-ease)}
.dt-card:hover{border-color:var(--dt-line2);background:var(--dt-elevated);transform:translateY(-1px)}
.dt-card[aria-pressed="true"]{border-color:color-mix(in srgb,var(--dt-accent) 52%,var(--dt-line));background:color-mix(in srgb,var(--dt-accent) 11%,var(--dt-elevated));box-shadow:0 6px 18px -10px color-mix(in srgb,var(--dt-accent) 58%,transparent)}
.dt-card-row{display:flex;align-items:center;gap:6px;min-width:0}
.dt-card-title{font-size:12px;font-weight:610;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0;letter-spacing:.005em}
.dt-card-meta{display:flex;align-items:center;gap:6px;font-size:10px;color:var(--dt-ink3);white-space:nowrap;overflow:hidden;line-height:1.3}
.dt-card-meta b{font-weight:650;color:var(--dt-ink2);margin-left:auto}
.dt-card-note{color:var(--dt-ink3);display:inline-flex;align-items:center;gap:2px}

/* 右栏：详情 */
.dt-detail{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;min-width:0;overflow:hidden;animation:dtFade .2s var(--dt-ease)}
@keyframes dtFade{from{opacity:0}to{opacity:1}}
.dt-detail-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:32px 24px;text-align:center;color:var(--dt-ink3);font-size:12px;line-height:1.7;flex:1 1 auto;min-height:120px}
.dt-detail-empty-art{width:40px;height:40px;border-radius:13px;display:grid;place-items:center;color:var(--dt-ink3);background:color-mix(in srgb,var(--dt-ink3) 10%,transparent);border:1px solid var(--dt-line);margin-bottom:2px}
.dt-detail-collapsed{display:flex;align-items:center;gap:8px;padding:10px 12px 10px 14px;border-bottom:1px solid var(--dt-line);flex:0 0 auto;min-width:0}
.dt-detail-collapsed-title{font-size:12.5px;font-weight:620;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1 1 auto;min-width:0}
.dt-detail-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px 14px 14px;display:flex;flex-direction:column;gap:11px;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--dt-ink3) 28%,transparent) transparent}
.dt-detail-scroll::-webkit-scrollbar{width:7px}
.dt-detail-scroll::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--dt-ink3) 26%,transparent);border-radius:7px}
.dt-detail-head{display:flex;align-items:flex-start;gap:8px;min-width:0}
.dt-detail-heading{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:3px}
.dt-detail-title-row{display:flex;align-items:center;gap:7px;min-width:0}
.dt-detail-title{font-size:15px;font-weight:680;letter-spacing:.01em;line-height:1.3;overflow-wrap:anywhere;color:var(--dt-ink);min-width:0}
.dt-detail-actions{display:flex;align-items:center;gap:1px;flex:0 0 auto;margin:-2px -3px 0 0}
.dt-breadcrumb{font-size:10.5px;color:var(--dt-ink3);line-height:1.45;overflow-wrap:anywhere;padding-left:14px;position:relative}
.dt-breadcrumb::before{content:"";position:absolute;left:1px;top:5px;width:7px;height:7px;border-left:1px solid var(--dt-line2);border-bottom:1px solid var(--dt-line2);border-bottom-left-radius:3px;opacity:.75}
.dt-statusbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dt-segment{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:color-mix(in srgb,var(--dt-base) 62%,transparent);border:1px solid var(--dt-line)}
.dt-seg{height:25px;padding:0 10px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dt-ink2);font-size:11.5px!important;font-weight:560;display:inline-flex;align-items:center;gap:5px;transition:background .16s var(--dt-ease),color .16s var(--dt-ease),border-color .16s var(--dt-ease),box-shadow .16s var(--dt-ease)}
.dt-seg:hover{color:var(--dt-ink);background:var(--dt-hover)}
.dt-seg[aria-pressed="true"]{color:var(--dt-ink);background:color-mix(in srgb,var(--dt-amber) 13%,var(--dt-elevated));border-color:color-mix(in srgb,var(--dt-amber) 36%,var(--dt-line));box-shadow:0 2px 8px -4px rgba(0,0,0,.35)}
.dt-seg[aria-pressed="true"][data-status="learning"]{background:color-mix(in srgb,var(--dt-accent) 15%,var(--dt-elevated));border-color:color-mix(in srgb,var(--dt-accent) 38%,var(--dt-line))}
.dt-seg[aria-pressed="true"][data-status="known"]{background:color-mix(in srgb,var(--dt-green) 14%,var(--dt-elevated));border-color:color-mix(in srgb,var(--dt-green) 38%,var(--dt-line))}
.dt-seg-dot{width:5px;height:5px;border-radius:50%;background:var(--dt-amber)}
.dt-seg[data-status="learning"] .dt-seg-dot{background:var(--dt-accent)}
.dt-seg[data-status="known"] .dt-seg-dot{background:var(--dt-green)}
.dt-focusbtn{display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 9px;border-radius:999px;border:1px solid transparent;background:transparent;color:var(--dt-ink3);font-size:11px!important;font-weight:550;white-space:nowrap;transition:background .15s,color .15s,border-color .15s}
.dt-focusbtn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-focusbtn[aria-pressed="true"]{color:var(--dt-accent);background:color-mix(in srgb,var(--dt-accent) 11%,transparent);border-color:color-mix(in srgb,var(--dt-accent) 24%,transparent)}
.dt-sources{display:flex;flex-direction:column;gap:7px}
.dt-sources-head{display:flex;align-items:center;gap:5px;font-size:10.5px;font-weight:620;letter-spacing:.07em;color:var(--dt-ink3);text-transform:uppercase}
.dt-source-group{display:flex;flex-direction:column;gap:5px;padding:8px 9px 8px 10px;border-radius:10px;background:color-mix(in srgb,var(--dt-base) 40%,transparent);border:1px solid var(--dt-line);border-left:2px solid color-mix(in srgb,var(--dt-accent) 56%,transparent)}
.dt-source-top{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0}
.dt-source-pill{display:inline-flex;align-items:center;gap:5px;max-width:100%;height:23px;padding:0 8px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dt-accent) 22%,var(--dt-line));background:color-mix(in srgb,var(--dt-accent) 9%,transparent);color:var(--dt-ink);font-size:10.5px!important;font-weight:560;white-space:nowrap;overflow:hidden}
.dt-source-pill span{overflow:hidden;text-overflow:ellipsis;max-width:170px}
.dt-source-pill.is-static{cursor:default;opacity:.86}
.dt-source-pill:hover{border-color:color-mix(in srgb,var(--dt-accent) 46%,var(--dt-line));background:color-mix(in srgb,var(--dt-accent) 14%,transparent)}
.dt-source-quote{font-size:11.5px;color:var(--dt-ink2);line-height:1.65;overflow-wrap:anywhere;white-space:pre-wrap}
.dt-source-quote b{font-weight:600;color:var(--dt-ink3);font-size:10.5px;margin-right:4px}
.dt-note-block{display:flex;flex-direction:column;gap:5px;min-height:0;flex:1 1 auto}
.dt-note-head{display:flex;align-items:center;gap:6px;min-width:0}
.dt-note-label{font-size:11px;font-weight:650;letter-spacing:.06em;color:var(--dt-ink2);display:inline-flex;align-items:center;gap:5px}
.dt-note-label svg{color:var(--dt-ink3)}
.dt-note-spacer{flex:1 1 auto}
.dt-note-flag{font-size:10.5px;color:var(--dt-amber);display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.dt-note-flag::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--dt-amber)}
.dt-textarea{display:block;width:100%;resize:vertical;border-radius:12px;border:1px solid var(--dt-line);background:linear-gradient(180deg,color-mix(in srgb,var(--dt-base) 72%,var(--dt-surface)),color-mix(in srgb,var(--dt-base) 82%,transparent));color:var(--dt-ink);font-size:13px!important;line-height:1.78!important;padding:11px 12px;letter-spacing:.012em;outline:none;transition:border-color .18s var(--dt-ease),box-shadow .18s var(--dt-ease),background .18s var(--dt-ease);box-shadow:inset 0 1px 2px rgba(0,0,0,.12);scrollbar-width:thin}
.dt-textarea::placeholder{color:var(--dt-ink3);opacity:.86}
.dt-textarea:hover{border-color:var(--dt-line2)}
.dt-textarea:focus{border-color:color-mix(in srgb,var(--dt-accent) 55%,var(--dt-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-accent) 13%,transparent),inset 0 1px 2px rgba(0,0,0,.08);background:color-mix(in srgb,var(--dt-base) 86%,var(--dt-surface))}
.dt-note-input{min-height:158px;max-height:420px;overflow-y:auto}
.dt-detail.is-focus{flex:1 1 auto;height:100%;background:radial-gradient(800px 360px at 16% -10%,color-mix(in srgb,var(--dt-accent) 9%,transparent),transparent 70%);animation:dtFade .2s var(--dt-ease)}
.dt-detail.is-focus .dt-detail-scroll{padding:20px clamp(16px,5vw,40px) 22px;gap:13px;max-width:980px;width:100%;align-self:center}
.dt-detail.is-focus .dt-detail-title{font-size:19px}
.dt-detail.is-focus .dt-textarea.dt-note-input{min-height:240px;flex:1 1 auto;font-size:14px!important;line-height:1.9!important;padding:15px 16px;resize:none}
.dt-focus-banner{display:flex;align-items:center;gap:8px;padding:7px 14px;border-bottom:1px solid var(--dt-line);font-size:11px;color:var(--dt-ink2);background:color-mix(in srgb,var(--dt-accent) 6%,transparent);flex:0 0 auto}
.dt-focus-banner b{color:var(--dt-ink);font-weight:620}
.dt-detail-footer{display:flex;flex-direction:column;gap:6px;margin-top:1px}
.dt-detail-buttons{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dt-detail-buttons .dt-btn.is-primary-save{min-width:68px}
.dt-shortcut-hint{font-size:10px;color:var(--dt-ink3);line-height:1.5;letter-spacing:.01em}
.dt-dirty-dot{display:inline-block;width:5px;height:5px;border-radius:50%;background:var(--dt-amber);margin-right:5px;vertical-align:1px}

/* 收词浮层 */
.dt-pop-layer{position:absolute;inset:0;z-index:50;display:flex;align-items:flex-start;justify-content:center;padding:54px 12px 16px;background:radial-gradient(ellipse at 50% 20%,rgba(0,0,0,.14),rgba(0,0,0,.34));backdrop-filter:blur(3px);animation:dtFade .15s ease-out;overflow-y:auto}
.dt-pop{width:min(430px,100%);display:flex;flex-direction:column;gap:10px;padding:14px 15px 13px;border-radius:16px;border:1px solid var(--dt-line2);background:linear-gradient(180deg,color-mix(in srgb,var(--dt-elevated) 62%,var(--dt-surface)),color-mix(in srgb,var(--dt-surface) 92%,var(--dt-base)));box-shadow:0 28px 70px -16px rgba(0,0,0,.62),0 8px 22px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.07);animation:dtPopIn .2s var(--dt-ease);position:relative}
@keyframes dtPopIn{from{opacity:0;transform:translateY(-8px) scale(.975)}to{opacity:1;transform:none}}
.dt-pop-head{display:flex;align-items:flex-start;gap:9px}
.dt-pop-icon{width:30px;height:30px;border-radius:10px;display:grid;place-items:center;color:var(--dt-accent);background:color-mix(in srgb,var(--dt-accent) 13%,transparent);border:1px solid color-mix(in srgb,var(--dt-accent) 24%,transparent);flex:0 0 auto}
.dt-pop-titles{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:1px}
.dt-pop-title{font-size:14px;font-weight:670;letter-spacing:.01em;line-height:1.35}
.dt-pop-sub{font-size:11px;color:var(--dt-ink3);line-height:1.5}
.dt-pop-close{flex:0 0 auto;margin:-2px -3px 0 0}
.dt-pop-pending{display:flex;align-items:flex-start;gap:7px;padding:8px 9px;border-radius:10px;background:color-mix(in srgb,var(--dt-accent) 9%,transparent);border:1px solid color-mix(in srgb,var(--dt-accent) 22%,var(--dt-line));font-size:11.5px;color:var(--dt-ink2);line-height:1.55}
.dt-pop-pending svg{flex:0 0 auto;color:var(--dt-accent);margin-top:1px}
.dt-pop-pending-text{flex:1 1 auto;min-width:0}
.dt-pop-pending-text b{display:block;color:var(--dt-ink);font-weight:600;font-size:11.5px}
.dt-pop-inline-btn{border:0;background:transparent;color:var(--dt-ink2);font-size:10.5px!important;padding:4px 5px;border-radius:6px;white-space:nowrap;text-decoration:underline;text-decoration-color:var(--dt-line2);text-underline-offset:3px}
.dt-pop-inline-btn:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-staged{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dt-staged-label{font-size:10.5px;color:var(--dt-ink3);white-space:nowrap}
.dt-chip{display:inline-flex;align-items:center;gap:4px;height:25px;padding:0 4px 0 9px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dt-green) 28%,var(--dt-line));background:color-mix(in srgb,var(--dt-green) 10%,transparent);color:var(--dt-ink);font-size:11.5px;font-weight:560;max-width:100%}
.dt-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px}
.dt-chip button{width:18px;height:18px;border:0;padding:0;border-radius:50%;background:transparent;color:var(--dt-ink3);display:grid;place-items:center}
.dt-chip button:hover{background:color-mix(in srgb,var(--dt-ink3) 18%,transparent);color:var(--dt-ink)}
.dt-pop-field{display:flex;flex-direction:column;gap:5px;min-width:0}
.dt-pop-label{font-size:11px;font-weight:600;color:var(--dt-ink2);letter-spacing:.03em;display:flex;align-items:center;gap:5px}
.dt-pop-label small{font-weight:400;color:var(--dt-ink3);letter-spacing:0}
.dt-pop-textarea{min-height:92px;max-height:210px;resize:vertical;line-height:1.68!important;font-size:12.5px!important;border-radius:11px}
.dt-pop-note{font-size:10.5px;color:var(--dt-ink3);line-height:1.5;display:flex;align-items:flex-start;gap:5px}
.dt-pop-note.is-warn{color:var(--dt-amber)}
.dt-pop-foot{display:flex;align-items:center;gap:7px;padding-top:2px}
.dt-pop-foot-spacer{flex:1 1 auto}
.dt-pop-foot .dt-kbd{padding-right:3px}
.dt-pop-enter{animation:dtRise .2s var(--dt-ease)}

/* 挂到：层级选择器 */
.dt-picker{position:relative;min-width:0}
.dt-picker-trigger{display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:0 9px 0 10px;border-radius:9px;border:1px solid var(--dt-line);background:color-mix(in srgb,var(--dt-base) 55%,transparent);color:var(--dt-ink);font-size:12px!important;text-align:left;transition:border-color .15s,background .15s,box-shadow .15s}
.dt-picker-trigger:hover{border-color:var(--dt-line2);background:color-mix(in srgb,var(--dt-base) 72%,transparent)}
.dt-picker-trigger[aria-expanded="true"]{border-color:color-mix(in srgb,var(--dt-accent) 52%,var(--dt-line));box-shadow:0 0 0 3px color-mix(in srgb,var(--dt-accent) 12%,transparent)}
.dt-picker-value{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:540}
.dt-picker-value.is-placeholder{color:var(--dt-ink3);font-weight:450}
.dt-picker-chev{flex:0 0 auto;color:var(--dt-ink3);transition:transform .16s var(--dt-ease)}
.dt-picker-trigger[aria-expanded="true"] .dt-picker-chev{transform:rotate(180deg)}
.dt-picker-popup{position:absolute;z-index:70;top:calc(100% + 5px);left:0;right:0;max-height:260px;overflow-y:auto;padding:5px;border-radius:12px;border:1px solid var(--dt-line2);background:var(--dt-elevated);box-shadow:0 24px 54px -14px rgba(0,0,0,.62),0 6px 16px rgba(0,0,0,.25),inset 0 1px 0 rgba(255,255,255,.06);scrollbar-width:thin}
.dt-picker-opt{display:flex;align-items:center;gap:6px;min-height:30px;padding:4px 8px 4px 6px;border-radius:8px;font-size:12px;color:var(--dt-ink);cursor:pointer;white-space:nowrap;outline:none}
.dt-picker-opt:hover,.dt-picker-opt.is-hover,.dt-picker-opt:focus-visible{background:color-mix(in srgb,var(--dt-accent) 12%,transparent);outline:none}
.dt-picker-opt[aria-selected="true"]{color:var(--dt-ink);font-weight:600;background:color-mix(in srgb,var(--dt-accent) 9%,transparent)}
.dt-picker-caret{width:18px;height:22px;flex:0 0 auto;display:inline-grid;place-items:center;border-radius:5px;color:var(--dt-ink3);border:0;background:transparent;padding:0;font-size:10px}
.dt-picker-caret:hover{background:var(--dt-hover);color:var(--dt-ink)}
.dt-picker-caret.is-leaf{visibility:hidden;pointer-events:none}
.dt-picker-opt-text{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.dt-picker-check{flex:0 0 auto;color:var(--dt-accent)}

/* 单行折叠条（索引折叠 / 窄屏底部） */
.dt-foldbar{display:flex;align-items:center;gap:6px;flex:0 0 auto;padding:7px 12px 7px 14px;border-bottom:1px solid var(--dt-line);font-size:11px;color:var(--dt-ink3)}
.dt-foldbar-btn{margin-left:auto;display:inline-flex;align-items:center;gap:4px;border:0;background:transparent;color:var(--dt-ink2);font-size:11px!important;font-weight:540;height:24px;padding:0 7px;border-radius:7px}
.dt-foldbar-btn:hover{background:var(--dt-hover);color:var(--dt-ink)}

/* 诊断错误 / 通知 */
.dt-error{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dt-danger) 34%,var(--dt-line));background:color-mix(in srgb,var(--dt-danger) 10%,transparent);color:var(--dt-ink);font-size:12px;line-height:1.6}
.dt-error svg{flex:0 0 auto;margin-top:2px;color:var(--dt-danger)}
.dt-error span{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.dt-banner{box-shadow:0 4px 14px -8px rgba(0,0,0,.45)}

/* 自绘气泡 */
.dt-tip{position:absolute;bottom:calc(100% + 7px);left:50%;transform:translateX(-50%);background:var(--dt-tip-bg);color:var(--dt-tip-ink);border:1px solid var(--dt-line);border-radius:8px;padding:4px 8px;font-size:11.5px;font-weight:500;line-height:1.5;white-space:nowrap;pointer-events:none;z-index:90;box-shadow:0 8px 22px -8px rgba(0,0,0,.5);animation:dtTipIn .13s var(--dt-ease);letter-spacing:.01em}
.dt-tip.is-below{bottom:auto;top:calc(100% + 7px)}
.dt-tip.is-end{left:auto;right:0;transform:none}
@keyframes dtTipIn{from{opacity:0;transform:translateX(-50%) translateY(3px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}

/* 收词 / 术语入口按钮：与聊天操作栏的图标按钮同一视觉语言 */
.dt-action{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:24px;height:24px;padding:0 5px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-tertiary,currentColor);font-size:11px!important;font-weight:500;line-height:1;letter-spacing:.01em;transition:background .15s var(--dt-ease),color .15s var(--dt-ease);cursor:pointer;vertical-align:middle}
.dt-action:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-secondary,currentColor)}
.dt-dock{display:inline-flex;align-items:center;gap:4px;height:28px;padding:0 8px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,currentColor);font-size:12px!important;font-weight:500;line-height:1;transition:background .15s var(--dt-ease),color .15s var(--dt-ease);cursor:pointer}
.dt-dock:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));color:var(--dsw-alias-label-primary,currentColor)}
.dt-toast{position:fixed;z-index:9999;pointer-events:none;display:inline-flex;align-items:center;gap:8px;padding:9px 15px 9px 11px;border-radius:12px;font-family:ui-sans-serif,system-ui,"Segoe UI","Microsoft YaHei UI",sans-serif;font-size:12.5px;font-weight:600;line-height:1.4;letter-spacing:.01em;color:var(--dt-oncolor);background:linear-gradient(180deg,color-mix(in srgb,var(--dt-green) 92%,white 8%),var(--dt-green));border:1px solid color-mix(in srgb,var(--dt-oncolor) 24%,transparent);box-shadow:0 14px 36px -8px rgba(0,0,0,.5),0 0 0 1px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.2);transition:opacity .28s ease,transform .28s ease;animation:dshTermsToastIn .22s var(--dt-ease) both}
.dt-toast.is-error{background:linear-gradient(180deg,color-mix(in srgb,var(--dt-danger) 92%,white 8%),var(--dt-danger))}
.dt-toast.is-leaving{opacity:0;transform:translate(-50%,-8px) scale(.97);animation:none}
.dt-toast-icon{display:inline-grid;place-items:center;width:19px;height:19px;border-radius:50%;background:color-mix(in srgb,var(--dt-oncolor) 22%,transparent);flex:0 0 auto}

/* 响应式：更窄时收敛顶部统计 */
@container (max-width:560px){.dt-brand-sub{display:none}.dt-mastery-label{display:none}.dt-mastery-track{width:44px}.dt-stats{gap:8px}.dt-top{gap:8px;padding-left:11px;padding-right:9px}}
@container (max-width:450px){.dt-stat-label{display:none}.dt-mastery{padding-left:7px}.dt-top-divider{display:none}}
@media (prefers-reduced-motion:reduce){.dt-shell *,.dt-shell *::before,.dt-shell *::after{animation-duration:.001ms!important;transition-duration:.001ms!important}}

/* ── 工作台胶水（WS4）：画布舞台、浮层通知、专注写作铺满 ── */
/* v9 工作台：左列改为「上方术语索引 + 下方无限画布」纵向排布，右侧详情仍是独立可收纳栏。 */
.dt-canvas{flex-direction:column}
.dt-canvas>.dt-index{width:100%;max-width:none;flex:0 0 auto}
.dt-canvas>.dt-stage{min-height:180px}
.dt-stage{position:relative;flex:1 1 auto;min-width:0;min-height:0;display:flex;overflow:hidden}
.dt-stage>.dt-graph-shell{flex:1 1 auto;min-width:0;min-height:0}
.dt-main-focus{width:100%;flex:1 1 auto;min-height:0;display:flex;overflow:hidden}
.dt-notices{position:absolute;top:10px;left:12px;right:12px;z-index:15;display:flex;flex-direction:column;gap:6px;pointer-events:none;align-items:center}
.dt-notices>*{pointer-events:auto;width:100%;max-width:620px}
.dt-notices.is-docked{position:relative;top:auto;left:auto;right:auto;flex:0 0 auto;padding:8px 14px 0;z-index:auto}
.dt-notice{display:flex;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dt-accent) 30%,var(--dt-line));background:color-mix(in srgb,var(--dt-surface) 92%,transparent);backdrop-filter:blur(12px);color:var(--dt-ink);font-size:12px;line-height:1.6;box-shadow:0 10px 26px -14px rgba(0,0,0,.55)}
.dt-notice svg{flex:0 0 auto;margin-top:2px;color:var(--dt-accent)}
.dt-notice span{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}
.dt-notices .dt-error{background:color-mix(in srgb,var(--dt-danger) 14%,var(--dt-surface));backdrop-filter:blur(12px);box-shadow:0 10px 26px -14px rgba(0,0,0,.55)}
.dt-note-input{min-height:190px;max-height:none!important;overflow-y:auto;transition:border-color .16s var(--dt-ease),box-shadow .16s var(--dt-ease),background .16s var(--dt-ease)}
.dt-detail.is-focus .dt-note-block{display:flex;flex-direction:column;flex:1 1 auto;min-height:240px}
.dt-detail.is-focus .dt-textarea.dt-note-input{max-height:none!important;height:auto!important;flex:1 1 auto;min-height:240px;overflow-y:auto;background:color-mix(in srgb,var(--dt-surface) 82%,var(--dt-base));box-shadow:inset 0 1px 0 rgba(255,255,255,.03),0 16px 42px -30px rgba(0,0,0,.7)}
.dt-side-scroll>.dt-detail{flex:1 1 auto}
/* 右栏实际宽度常在 420–760：顶部先收起副标题/掌握率文字，再隐藏进度条，最后只留三态数字；始终给「收词」和两个图标按钮留出位置。 */
@container (max-width:760px){.dt-brand-sub{display:none}.dt-mastery-label{display:none}.dt-mastery-track{width:44px}}
@container (max-width:660px){.dt-mastery{display:none}.dt-stats{gap:8px}.dt-top{gap:8px;padding-left:11px;padding-right:9px}}
@container (max-width:470px){.dt-stat-label{display:none}}
@container (max-width:400px){.dt-brand-text{display:none}}
`

module.exports = { DESIGN_CSS }
