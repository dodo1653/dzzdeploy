// dzz Wallets, the bulk side (BlockX-style portfolio tools on dzz's own wallets, kept in this browser):
//   select wallets (one or all) · groups (name a set, filter by it, Launch mode picks a group) · create many at once with a name
//   prefix · import keys in bulk · Send SOL to many (from Phantom or a dzz wallet; even or varied) · Collect from many back to
//   one · export keys · archive · Tokens: what each wallet holds, sell leftovers through Jupiter, close empty accounts for the rent
//   · Transfer pairs (A -> B for many pairs, SOL and a coin) · Coin tools: gather a coin into one wallet, burn, lock on Jupiter Lock
//   · Max on every Fund / Collect row · a history of every bulk move.
// Uses the app page's own store and helpers: privGet / privSet, walL (DzzWallets), sol + connect (Phantom), DzzWalletsPage.draw.
// Transactions go through DzzOps (assets/walletops.js), signed in this page.
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const toast = (t, e) => window.dzzToast?.(t, e)
  const OPS_JS = '/assets/walletops.js?v=lf1'
  let opsLib = null
  const ops = () => (opsLib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = OPS_JS; s.onload = () => ok(window.DzzOps); s.onerror = () => { opsLib = null; no(new Error('could not load the wallet tools')) }; document.head.appendChild(s) }))
  const rpc = () => (typeof st !== 'undefined' && st?.settings?.rpc) || undefined
  const me = () => (typeof sol === 'string' && sol) || null   // the connected Phantom (the app's own variable)
  const short = (a) => a.slice(0, 4) + '…' + a.slice(-4)
  const sel = new Set()
  let group = ''                                // the group filter ('' = every wallet)
  const store = () => { const p = privGet() || { vault: null, wallets: [] }; p.wallets ||= []; return p }
  const solWallets = () => store().wallets.filter((w) => w.publicKey && w.secretKey && !w.bridge)
  const live = () => solWallets().filter((w) => !w.archived)
  const groups = () => [...new Set(live().map((w) => w.group).filter(Boolean))].sort()
  const byAddr = (a) => solWallets().find((w) => w.publicKey === a)
  const named = (w) => { const all = solWallets().sort((x, y) => (x.at || 0) - (y.at || 0)); return w.name || 'Solana ' + (all.indexOf(w) + 1) }
  const redraw = () => { try { window.DzzWalletsPage?.draw() } catch {} decorate(); bar() }
  const OK = 'dzz-ops'
  const log = (e) => { let l = []; try { l = JSON.parse(localStorage.getItem(OK) || '[]') } catch {}; l.unshift({ at: Date.now(), ...e }); try { localStorage.setItem(OK, JSON.stringify(l.slice(0, 80))) } catch {}; drawLog() }

  // ---------------------------------------------------------------- styles
  const sty = document.createElement('style')
  sty.textContent = `
/* the card around the list */
.view[data-view="wallets"] > .card { background: #0f0f10; border-color: #1f2024; }
.wl-top .wl-tabs { background: #0a0a0b; border: 1px solid #1f2024; }
.wl-tot { gap: 16px; } .wl-tot .usd { color: #676e70; margin-left: 4px; }
/* the list */
#wList.wl { border-color: #1f2024; border-radius: 10px; background: #0b0b0c; }
.wl-h, .wl-r { grid-template-columns: 18px 22px minmax(140px, 1.2fr) minmax(130px, 1fr) 120px 96px 252px !important; gap: 12px !important; padding: 0 14px !important; }
.wl-h { height: 36px !important; background: #0e0e10 !important; border-bottom-color: #1f2024 !important; font: 500 11px/1 var(--ui) !important; letter-spacing: .6px !important; color: #676e70 !important; }
.wl-h span:nth-child(4) { text-align: left !important; } .wl-h span:nth-child(5) { text-align: right; }
.wl-r { height: 52px !important; border-top-color: #18191c !important; position: relative; transition: background .12s; }
.wl-r[data-pick] { cursor: pointer; }
.wl-r:hover { background: #121214 !important; }
.wl-r.sel { background: rgba(240,245,245,.045) !important; }
.wl-r.sel::before { content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 2px; border-radius: 0 2px 2px 0; background: var(--acc); }
.wl-r.gh { display: none !important; }
.wl-r .wn b { font: 500 13.5px var(--ui); }
.wl-r .wb { font-variant-numeric: tabular-nums; line-height: 1.25; } .wl-r .wb .usd { display: block; font: 400 10.5px var(--mono); color: #676e70; }
.wl-r .wx .ib { opacity: .45; transition: opacity .12s, background .15s, color .15s; } .wl-r:hover .wx .ib, .wl-r.sel .wx .ib { opacity: 1; }
.wl-r .wx .lb { height: 28px; border-radius: 7px; font-size: 12px; } .wl-r .wx .lb:not(.acc) { background: transparent; border-color: #26272b; }
.wgt { margin-left: 7px; display: inline-flex; align-items: center; height: 18px; padding: 0 7px; border-radius: 5px; background: #17181b; border: 1px solid #222327; color: #9aa0a3; font: 500 10.5px var(--ui); vertical-align: 1px; }
/* tick boxes */
.wsel { display: grid; place-items: center; cursor: pointer; }
.wsel input { -webkit-appearance: none; appearance: none; margin: 0; width: 16px; height: 16px; border-radius: 4px; border: 1.5px solid #3a3c42; background: transparent center / 12px 12px no-repeat; cursor: pointer; transition: background-color .12s, border-color .12s, box-shadow .12s; }
.wsel input:hover { border-color: #74787e; }
.wsel input:focus-visible { outline: 0; box-shadow: 0 0 0 3px rgba(var(--acc-rgb), .35); }
.wsel input:checked, .wsel input:indeterminate { background-color: #f0f5f5; border-color: #f0f5f5; }
.wsel input:checked { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.6 8.4l2.9 2.9 5.9-6.6' fill='none' stroke='%230a0a0a' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"); animation: wtick .16s cubic-bezier(.2,.8,.2,1); }
.wsel input:indeterminate { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4.2 8h7.6' fill='none' stroke='%230a0a0a' stroke-width='2.2' stroke-linecap='round'/%3E%3C/svg%3E"); }
@keyframes wtick { from { transform: scale(.78); } }
/* the toolbar */
.wp-bar { position: relative; z-index: 30; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 2px 0 10px; }
.wp-bar .sp { flex: 1; }
.wp-q { display: flex; align-items: center; gap: 8px; height: 34px; width: min(300px, 100%); padding: 0 10px; border-radius: 8px; border: 1px solid #1f2024; background: #0a0a0b; color: #676e70; transition: border-color .15s; }
.wp-q:focus-within { border-color: #3a3c42; } .wp-q svg { width: 14px; height: 14px; flex: none; }
.wp-q input { flex: 1; min-width: 0; border: 0; background: none; outline: 0; color: #f0f5f5; font: 400 13px var(--ui); }
.wp-q input::placeholder { color: #575d60; }
.wp-q kbd { font: 500 10.5px var(--mono); color: #676e70; border: 1px solid #26272b; border-radius: 4px; padding: 1px 5px; }
.wp-chips { display: inline-flex; padding: 2px; border-radius: 8px; border: 1px solid #1f2024; background: #0a0a0b; }
.wp-chips button { border: 0; background: none; color: #8a9093; font: 500 12px var(--ui); height: 28px; padding: 0 10px; border-radius: 6px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: color .12s, background .12s; }
.wp-chips button:hover { color: #f0f5f5; } .wp-chips button.on { background: #1c1d20; color: #f0f5f5; }
.wp-chips button i { font: 400 10.5px var(--mono); font-style: normal; color: #676e70; }
.wp-dd { position: relative; }
.wp-dd > button, .wp-bar > .btn { height: 34px; padding: 0 12px; border-radius: 8px; font: 500 12.5px var(--ui); display: inline-flex; align-items: center; gap: 7px; }
.wp-dd > button { border: 1px solid #1f2024; background: #0a0a0b; color: #c8ccce; cursor: pointer; } .wp-dd > button:hover { color: #fff; border-color: #2c2d32; }
.wp-dd > button b { font-weight: 500; color: #f0f5f5; } .wp-dd > button svg, .wp-bar > .btn svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.wp-menu { position: absolute; top: calc(100% + 6px); right: 0; z-index: 40; min-width: 190px; padding: 5px; border-radius: 10px; border: 1px solid #26272b; background: #141416; box-shadow: 0 18px 50px -18px #000; animation: wpm .12s ease-out; }
.wp-menu[hidden] { display: none; } @keyframes wpm { from { opacity: 0; transform: translateY(-4px); } }
.wp-menu button { all: unset; box-sizing: border-box; width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 32px; padding: 0 10px; border-radius: 6px; font: 400 13px var(--ui); color: #c8ccce; cursor: pointer; }
.wp-menu button:hover { background: #1f2024; color: #fff; } .wp-menu button.on { color: #fff; } .wp-menu button.on::after { content: '✓'; font-size: 12px; color: #f0f5f5; }
.wp-menu button i { font: 400 11px var(--mono); font-style: normal; color: #676e70; }
.wp-menu .k { padding: 8px 10px 4px; font: 500 10.5px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #575d60; } .wp-menu hr { border: 0; border-top: 1px solid #1f2024; margin: 4px 0; }
.wp-bar > .btn.acc { background: var(--acc); border-color: var(--acc); color: var(--acc-ink); font-weight: 600; }
.wp-g { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: 0 0 10px; }
.wp-g:empty { display: none; }
.wp-g button { border: 1px solid #1f2024; background: #0a0a0b; color: #8a9093; font: 500 12px var(--ui); height: 28px; padding: 0 11px; border-radius: 999px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; transition: color .12s, border-color .12s; }
.wp-g button:hover { color: #f0f5f5; } .wp-g button.on { border-color: #f0f5f5; color: #f0f5f5; background: #151517; }
.wp-g button i { font: 400 10.5px var(--mono); font-style: normal; color: #676e70; }
.wp-g .k { font: 500 11px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #575d60; margin-right: 2px; }
#wpNone { padding: 26px 12px; text-align: center; color: #676e70; font-size: 13px; } #wpNone[hidden] { display: none; } #wpNone a { color: #c8ccce; }
/* the floating bar for the ticked wallets */
.wp-float { position: fixed; bottom: 46px; z-index: 60; display: flex; align-items: center; gap: 4px; padding: 6px; border-radius: 12px; border: 1px solid #2a2b30; background: rgba(20,20,22,.94); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); box-shadow: 0 24px 60px -20px #000, 0 0 0 1px rgba(0,0,0,.4); transform: translateX(-50%); animation: wpf .2s cubic-bezier(.2,.8,.2,1); max-width: calc(100vw - 24px); overflow-x: auto; }
.wp-float[hidden] { display: none; } @keyframes wpf { from { opacity: 0; transform: translate(-50%, 10px); } }
.wp-float .n { display: inline-flex; align-items: center; gap: 8px; padding: 0 10px 0 8px; font: 500 12.5px var(--ui); color: #c8ccce; white-space: nowrap; }
.wp-float .n b { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 6px; border-radius: 6px; background: #f0f5f5; color: #0a0a0a; font: 600 12px var(--ui); }
.wp-float .n small { font: 400 11.5px var(--mono); color: #676e70; }
.wp-float .dv { width: 1px; height: 20px; background: #2a2b30; margin: 0 4px; flex: none; }
.wp-float button { all: unset; box-sizing: border-box; height: 32px; padding: 0 11px; border-radius: 8px; display: inline-flex; align-items: center; gap: 7px; font: 500 12.5px var(--ui); color: #e6eaea; cursor: pointer; white-space: nowrap; transition: background .12s; }
.wp-float button:hover { background: #222326; } .wp-float button.dz { color: #e8908a; } .wp-float button.dz:hover { background: #2a1a1a; }
.wp-float button svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; opacity: .85; }
.wp-float .x { width: 32px; padding: 0; justify-content: center; color: #8a9093; }
body.wp-fl #toast { bottom: 100px !important; }
.wp-back { position: fixed; inset: 0; z-index: 92; display: grid; place-items: center; padding: 16px; background: rgba(4,5,8,.55); backdrop-filter: blur(3px); }
.wp-back[hidden] { display: none; }
.wp { width: min(560px, 100%); max-height: calc(100vh - 32px); overflow: auto; border-radius: 12px; border: 1px solid var(--line2); background: var(--pop); box-shadow: 0 30px 80px -30px #000; }
.wp.wide { width: min(820px, 100%); }
.wp-h { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px 4px; } .wp-h h3 { margin: 0; font: 600 15px var(--head); }
.wp-h p { margin: 2px 0 0; font-size: 12px; color: var(--t3); }
.wp-x { all: unset; cursor: pointer; width: 28px; height: 28px; border-radius: 7px; display: grid; place-items: center; color: var(--t3); } .wp-x:hover { background: var(--s2); color: var(--ink); }
.wp-b { padding: 10px 16px 14px; display: grid; gap: 12px; }
.wp-f { display: grid; gap: 6px; font: 500 12px var(--ui); color: var(--t2); }
.wp-f .in, .wp-f select, .wp-f textarea { width: 100%; }
.wp-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.wp-seg { display: inline-flex; padding: 2px; border: 1px solid var(--line); border-radius: 8px; background: var(--s1); }
.wp-seg button { white-space: nowrap; border: 0; background: none; color: var(--t3); font: 500 12px var(--ui); padding: 5px 10px; border-radius: 6px; cursor: pointer; } .wp-seg button.on { background: var(--s3); color: var(--ink); }
.wp-list { max-height: 220px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; }
.wp-li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 6px 10px; border-top: 1px solid var(--line); font-size: 12.5px; } .wp-li:first-child { border-top: 0; }
.wp-li code { font: 400 11.5px var(--mono); color: var(--t3); } .wp-li b { font: 500 12px var(--mono); }
.wp-li.ok b { color: var(--up, #6fdc9c); } .wp-li.bad b { color: var(--bad); }
.wv-addr { padding: 14px 12px; border: 1px solid var(--line2); border-radius: 10px; background: var(--s1); font: 500 14px/1.5 var(--mono); color: var(--t3); text-align: center; overflow-wrap: anywhere; min-height: 21px; transition: border-color .15s; } .wv-addr b { color: var(--acc); font-weight: 600; } .wv-addr i { font-style: normal; opacity: .45; } .wv-addr.run { border-color: var(--acc); }
.wv-line { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; } .wv-st { margin-left: auto; font: 400 11.5px var(--mono); color: var(--t3); } .wv-st.err { color: var(--bad); }
.wp-sum { display: flex; justify-content: space-between; font: 500 12.5px var(--ui); color: var(--t2); } .wp-sum b { color: var(--ink); font-family: var(--mono); }
.wp-f2 { display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--line); }
.wp-f2 .m { margin-right: auto; font-size: 12px; color: var(--t3); } .wp-f2 .m.err { color: var(--bad); }
.wp-warn { padding: 8px 10px; border-radius: 8px; background: rgba(242,196,109,.08); border: 1px solid rgba(242,196,109,.25); color: #f2c46d; font-size: 12px; line-height: 1.45; }
.ct-cl { grid-template-columns: minmax(0, 1fr) auto auto auto !important; } .ct-cl .ct-amt input { width: 96px; height: 28px; }
.wp-tok { display: grid; grid-template-columns: minmax(0, 1fr) 110px auto; gap: 10px; align-items: center; padding: 6px 10px; border-top: 1px solid var(--line); font-size: 12.5px; }
.wp-tok:first-child { border-top: 0; } .wp-tok .wn2 { font-weight: 600; } .wp-tok code { font: 400 11px var(--mono); color: var(--t3); } .wp-tok .amt { text-align: right; font: 500 12px var(--mono); }
.wp-tw { padding: 8px 10px; background: var(--s1); font: 600 12px var(--ui); display: flex; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid var(--line); }
.fw-top { display: grid; grid-template-columns: minmax(0, 1.3fr) auto minmax(0, 1fr); gap: 10px; align-items: end; } .fw-pv .wp-seg { display: inline-flex; width: auto; } @media (max-width: 720px) { .fw-top { grid-template-columns: 1fr; } } .fw-pre { display: flex; gap: 6px; } .fw-pre select { flex: 1; min-width: 0; }
.fw-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.fw-amt { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 200px; font: 500 12px var(--ui); color: var(--t3); } .fw-amt input { width: 130px; }
.fw-sl { display: grid; gap: 6px; flex: 1; min-width: 180px; font: 500 12px var(--ui); color: var(--t2); } .fw-sl b { color: var(--ink); font-weight: 600; margin-left: 4px; }
.fw-sl input[type=range] { -webkit-appearance: none; appearance: none; height: 3px; border-radius: 3px; background: #2a2b30; outline: 0; }
.fw-sl input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: #f0f5f5; cursor: pointer; }
.fw-list { max-height: 280px; }
.fw-li { grid-template-columns: minmax(0, 1fr) auto 104px 14px !important; }
.fw-li input { width: 100%; height: 28px; padding: 0 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--s1); color: var(--ink); font: 500 12px var(--mono); text-align: right; outline: 0; } .fw-li input[data-ed] { border-color: rgba(var(--acc-rgb), .5); }
.fw-li i { width: 8px; height: 8px; border-radius: 50%; background: #2a2b30; justify-self: center; transition: background .4s ease, box-shadow .4s ease; }
.fw-li.go i { background: #e8c07a; animation: fwPulse 1s ease-in-out infinite; } .fw-li.ok i { background: #6fdc9c; box-shadow: 0 0 0 3px rgba(111,220,156,.15); } .fw-li.bad i { background: #ff7a6b; }
@keyframes fwPulse { 50% { opacity: .35; } }
.fw-li.mx { grid-template-columns: minmax(0, 1fr) auto 104px 44px 14px !important; }
.ct-max { all: unset; box-sizing: border-box; height: 28px; padding: 0 8px; border-radius: 6px; border: 1px solid var(--line); font: 500 11.5px var(--ui); color: var(--t2); cursor: pointer; text-align: center; }
.ct-max:hover { color: var(--ink); border-color: var(--line2); } .ct-max.on { color: var(--acc-ink, #0a0a0a); background: var(--acc); border-color: var(--acc); }
.ct-list { max-height: 300px; }
.ct-row { display: grid; grid-template-columns: minmax(0, 1fr) 14px minmax(0, 1.1fr) 150px 14px 22px !important; gap: 8px; align-items: center; padding: 6px 10px; border-top: 1px solid var(--line); }
.ct-row:first-child { border-top: 0; } .ct-row select.in, .ct-row input.in { height: 30px; font-size: 12.5px; min-width: 0; padding: 0 8px; }
.ct-to { display: grid; gap: 4px; min-width: 0; } .ct-amt { display: flex; gap: 6px; } .ct-amt input { flex: 1; min-width: 0; text-align: right; font-family: var(--mono) !important; }
.ct-arr { color: var(--t3); text-align: center; font-size: 12px; }
.ct-x { all: unset; cursor: pointer; width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center; color: var(--t3); } .ct-x:hover { background: var(--s2); color: var(--bad); }
.ct-note { grid-column: 1 / -1; font: 400 11.5px var(--ui); color: var(--t3); min-height: 0; } .ct-note:empty { display: none; } .ct-note.bad { color: var(--bad); } .ct-note a { color: var(--t2); }
.ct-wl { grid-template-columns: minmax(0, 1fr) auto 104px 14px !important; } .ct-wl b { text-align: right; }
.ct-chk { display: inline-flex; align-items: center; gap: 7px; font: 500 12px var(--ui); color: var(--t2); cursor: pointer; user-select: none; } .ct-chk input { accent-color: var(--acc); }
.ct-sp { flex: 1; }
.ct-box { display: grid; gap: 10px; padding: 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--s1); }
.ct-coin { display: grid; gap: 4px; } .ct-coin small { font: 400 11.5px var(--ui); color: var(--t3); min-height: 14px; }
.ct-locks { border-top: 1px solid var(--line); padding-top: 8px; } .ct-locks summary { cursor: pointer; font: 600 11px var(--ui); letter-spacing: .07em; text-transform: uppercase; color: var(--t3); list-style: none; }
.ct-locks .li { display: grid; grid-template-columns: minmax(0, 1fr) 80px auto auto; gap: 10px; padding: 6px 0; border-top: 1px solid var(--line); font-size: 12px; color: var(--t2); } .ct-locks .li:first-of-type { border-top: 0; } .ct-locks a { color: var(--t3); }
.btn.acc.dz { background: #c2453b; border-color: #c2453b; color: #fff; }
@media (max-width: 860px) { .ct-row { grid-template-columns: 1fr 1fr !important; } .ct-arr { display: none; } }
.wp-log { margin-top: 12px; border-top: 1px solid var(--line); padding-top: 10px; }
.wp-log summary { cursor: pointer; font: 600 11px var(--ui); letter-spacing: .07em; text-transform: uppercase; color: var(--t3); list-style: none; }
.wp-log .li { display: grid; grid-template-columns: 120px minmax(0, 1fr) auto; gap: 10px; padding: 6px 0; border-top: 1px solid var(--line); font-size: 12px; color: var(--t2); } .wp-log .li:first-of-type { border-top: 0; }
.wp-log .li span:first-child { font: 400 11.5px var(--mono); color: var(--t3); } .wp-log a { color: var(--t3); }
@media (max-width: 860px) { .wl-r, .wl-h { grid-template-columns: 18px 22px 1fr auto !important; } .wp-q { width: 100%; } .wp-float { bottom: 40px; left: 50% !important; } }`
  document.head.appendChild(sty)

  // ---------------------------------------------------------------- the rows: tick boxes, group tags, search / filter / sort, $ values
  // The list itself is drawn by the app (DzzWalletsPage); this layer only decorates its rows, hides the ones a filter leaves out
  // (.gh) and reorders them for a sort, so every row button keeps working as before.
  const VK = 'dzz-wp-view'
  const view = (() => { let v = {}; try { v = JSON.parse(localStorage.getItem(VK) || '{}') } catch {}; return { q: '', f: v.f || 'all', s: v.s || 'new' } })()
  const saveView = () => { try { localStorage.setItem(VK, JSON.stringify({ f: view.f, s: view.s })) } catch {} }
  const SORTS = { new: 'Newest', old: 'Oldest', bal: 'Balance', name: 'Name' }
  const balOf = (r) => { const t = r.querySelector('.wb')?.firstChild?.textContent?.trim() || ''; return t === '…' ? NaN : t.startsWith('<') ? 0.00005 : parseFloat(t) || 0 }
  const nameIn = (r) => (r.querySelector('.wn b')?.firstChild?.textContent || '').trim()
  const isUsed = (r) => !!r.querySelector('.wst.used')
  const isSol = (r) => r.querySelector('img.ch')?.src.includes('/sol.')
  const usd = (n) => { const p = window.dzzSolUsd; if (!p || !(n > 0)) return ''; const v = n * p; return '$' + (v >= 1000 ? (v / 1000).toFixed(1) + 'K' : v.toFixed(2)) }
  const passes = (r) => {
    const b = balOf(r), q = view.q.trim().toLowerCase(), w = byAddr(r.dataset.a)
    if (group && (!w || w.group !== group)) return false
    if (q && !nameIn(r).toLowerCase().includes(q) && !r.dataset.a.toLowerCase().includes(q)) return false
    return view.f === 'all' || (view.f === 'funded' ? b > 0 : view.f === 'empty' ? b === 0 : view.f === 'fresh' ? !isUsed(r) : isUsed(r))
  }
  let skip = 0
  function sortRows(rows) {
    const items = [...rows.querySelectorAll(':scope > .wl-r[data-a]')]; if (items.length < 2) return
    const key = { new: (r) => +r.dataset.i, old: (r) => -r.dataset.i, bal: (r) => -(balOf(r) || 0), name: (r) => nameIn(r).toLowerCase() }[view.s] || ((r) => +r.dataset.i)
    const want = [...items].sort((x, y) => { const a = key(x), b = key(y); return a < b ? -1 : a > b ? 1 : +x.dataset.i - +y.dataset.i })
    if (want.every((r, i) => r === items[i])) return
    const nodes = []; for (const r of want) { nodes.push(r); const d = r.nextElementSibling; if (d?.classList.contains('wd')) nodes.push(d) }
    skip++; rows.append(...nodes)
  }
  function decorate() {
    const rows = $('wRows'); if (!rows) return
    const head = document.querySelector('#wList .wl-h'); if (head && !head.querySelector('.wsel')) head.insertAdjacentHTML('afterbegin', `<label class="wsel"><input type="checkbox" id="wpAll" title="Select all shown (Ctrl+A)"></label>`)
    const list = [...rows.querySelectorAll('.wl-r[data-a]')]
    list.forEach((r, i) => {
      if (r.dataset.i == null) r.dataset.i = i
      const w = byAddr(r.dataset.a)
      if (!r.querySelector('.wsel')) r.insertAdjacentHTML('afterbegin', w ? `<label class="wsel"><input type="checkbox" data-sel="${r.dataset.a}" aria-label="Select"></label>` : '<span></span>')
      if (w) r.dataset.pick = '1'
      const cb = r.querySelector('[data-sel]'); if (cb) cb.checked = sel.has(r.dataset.a)
      r.classList.toggle('sel', sel.has(r.dataset.a))
      r.classList.toggle('gh', !passes(r))
      const nm = r.querySelector('.wn b'); if (nm && w?.group && !nm.querySelector('.wgt')) nm.insertAdjacentHTML('beforeend', `<span class="wgt">${esc(w.group)}</span>`)
      const wb = r.querySelector('.wb'); if (wb && isSol(r)) { const u = usd(balOf(r)); let e = wb.querySelector('.usd'); if (u && !e) { e = document.createElement('span'); e.className = 'usd'; wb.appendChild(e) } if (e) e.textContent = u }
    })
    sortRows(rows)
    // nothing left after the filters
    let none = $('wpNone'); if (!none && $('wList')) { $('wList').insertAdjacentHTML('beforeend', `<div id="wpNone" hidden>No wallets match. <a href="#" id="wpReset">Clear the filters</a></div>`); none = $('wpNone') }
    if (none) none.hidden = !(list.length && list.every((r) => r.classList.contains('gh')))
    const shown = shownAddrs(), on = shown.filter((a) => sel.has(a)).length, all = $('wpAll')
    if (all) { all.checked = shown.length > 0 && on === shown.length; all.indeterminate = on > 0 && on < shown.length }
    // $ beside the SOL total
    const tot = $('wTot')?.querySelector('span'); if (tot) { const n = parseFloat(tot.querySelector('b')?.textContent) || 0; let e = tot.querySelector('.usd'); if (!e) { e = document.createElement('span'); e.className = 'usd'; tot.appendChild(e) } e.textContent = usd(n) ? '≈ ' + usd(n) : '' }
    // counts on the filter chips
    const sols = list.filter((r) => !(group && byAddr(r.dataset.a)?.group !== group))
    const cnt = { all: sols.length, funded: sols.filter((r) => balOf(r) > 0).length, empty: sols.filter((r) => balOf(r) === 0).length, fresh: sols.filter((r) => !isUsed(r)).length, used: sols.filter(isUsed).length }
    document.querySelectorAll('#wpF button').forEach((x) => { x.classList.toggle('on', x.dataset.f === view.f); const i = x.querySelector('i'); if (i) i.textContent = cnt[x.dataset.f] ?? '' })
  }
  const shownAddrs = () => [...document.querySelectorAll('#wRows .wl-r[data-a]:not(.gh) [data-sel]')].map((c) => c.dataset.sel)
  const rowOf = (a) => document.querySelector(`#wRows .wl-r[data-a="${a}"]`)
  const IC = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>', sort: '<svg viewBox="0 0 24 24"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg>',
    check: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12 3 3 5-6"/></svg>', plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    imp: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
    send: '<svg viewBox="0 0 24 24"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>', coll: '<svg viewBox="0 0 24 24"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>',
    tok: '<svg viewBox="0 0 24 24"><circle cx="9" cy="9" r="6"/><path d="M15.5 9.5a6 6 0 1 1-6 6"/></svg>', grp: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    key: '<svg viewBox="0 0 24 24"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2"/></svg>', arch: '<svg viewBox="0 0 24 24"><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    pairs: '<svg viewBox="0 0 24 24"><path d="M4 7h13M13 3l4 4-4 4M20 17H7M11 13l-4 4 4 4"/></svg>', coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9 12h6M12 9v6"/></svg>',
  }
  function bar() {
    const card = $('wList')?.parentElement; if (!card) return
    if (!$('wpBar')) {
      card.querySelector('.wl-top').insertAdjacentHTML('afterend', `<div class="wp-bar" id="wpBar">
        <label class="wp-q">${IC.search}<input id="wpQ" placeholder="Search name or address" spellcheck="false" autocomplete="off"><kbd>/</kbd></label>
        <div class="wp-chips" id="wpF"><button type="button" data-f="all">All<i></i></button><button type="button" data-f="funded">Funded<i></i></button><button type="button" data-f="empty">Empty<i></i></button><button type="button" data-f="fresh">Fresh<i></i></button><button type="button" data-f="used">Used<i></i></button></div>
        <span class="sp"></span>
        <div class="wp-dd"><button type="button" id="wpSortB">${IC.sort}<span>Sort</span> <b id="wpSortL"></b></button><div class="wp-menu" id="wpSortM" hidden></div></div>
        <div class="wp-dd"><button type="button" id="wpSelB">${IC.check}Select${IC.down}</button><div class="wp-menu" id="wpSelM" hidden></div></div>
        <button class="btn" data-op="import" type="button">${IC.imp}Import keys</button>
        <button class="btn acc" data-op="create" type="button">${IC.plus}Create</button>
        <button class="btn" data-op="custom" type="button" title="A wallet whose address starts or ends the way you want">Custom address</button>
      </div><div class="wp-g" id="wpGroups"></div>`)
      document.body.insertAdjacentHTML('beforeend', `<div class="wp-float" id="wpFloat" hidden role="toolbar" aria-label="Selected wallets">
        <span class="n"><b id="wpN">0</b>selected<small id="wpNs"></small></span><span class="dv"></span>
        <button type="button" data-op="send">${IC.send}Fund wallets</button><button type="button" data-op="collect">${IC.coll}Collect</button><button type="button" data-op="pairs">${IC.pairs}Transfer pairs</button>
        <button type="button" data-op="tokens">${IC.tok}Tokens &amp; rent</button><button type="button" data-op="coin">${IC.coin}Coin tools${IC.down}</button><button type="button" data-op="group">${IC.grp}Group</button>
        <button type="button" data-op="export">${IC.key}Export keys</button><button type="button" data-op="archive" class="dz">${IC.arch}Archive</button>
        <span class="dv"></span><button type="button" class="x" id="wpClear" title="Clear (Esc)">${IC.x}</button></div>`)
      card.insertAdjacentHTML('beforeend', `<details class="wp-log" id="wpLog"><summary>Bulk history</summary><div id="wpLogL"></div></details>`)
      drawLog()
    }
    const live2 = [...sel].filter((a) => byAddr(a)), n = live2.length
    $('wpSortL').textContent = SORTS[view.s]
    const fl = $('wpFloat'), onPage = document.querySelector('.view[data-view="wallets"]')?.hidden === false
    fl.hidden = !(n && onPage)
    document.body.classList.toggle('wp-fl', !fl.hidden)
    if (!fl.hidden) {
      $('wpN').textContent = n
      const ab = fl.querySelector('[data-op=archive]'); if (ab) { const back = archTab(); ab.lastChild.textContent = back ? 'Unarchive' : 'Archive'; ab.classList.toggle('dz', !back) }
      const tot = live2.reduce((v, a) => { const r = rowOf(a); return v + (r ? balOf(r) || 0 : 0) }, 0)
      $('wpNs').textContent = tot > 0 ? '· ' + tot.toFixed(4) + ' SOL' + (usd(tot) ? ' · ' + usd(tot) : '') : ''
      placeFloat()
    }
    const gs = groups()
    $('wpGroups').innerHTML = gs.length ? `<span class="k">Groups</span><button type="button" data-g="" class="${group ? '' : 'on'}">All</button>` + gs.map((g) => `<button type="button" data-g="${esc(g)}" class="${group === g ? 'on' : ''}">${esc(g)}<i>${live().filter((w) => w.group === g).length}</i></button>`).join('') : ''
  }
  const placeFloat = () => { const l = $('wList'), f = $('wpFloat'); if (!l || !f || innerWidth <= 860) return; const r = l.getBoundingClientRect(); f.style.left = (r.left + r.width / 2) + 'px' }
  // ---- menus
  function menu(id, html) { const m = $(id), open = m.hidden; document.querySelectorAll('.wp-menu').forEach((x) => (x.hidden = true)); if (open) { m.innerHTML = html; m.hidden = false } }
  const sortMenu = () => `<div class="k">Sort by</div>` + Object.entries(SORTS).map(([k, v]) => `<button type="button" data-sort="${k}" class="${view.s === k ? 'on' : ''}">${v}</button>`).join('')
  function selMenu() {
    const shown = [...document.querySelectorAll('#wRows .wl-r[data-a]:not(.gh)')].filter((r) => r.querySelector('[data-sel]'))
    const c = { all: shown.length, funded: shown.filter((r) => balOf(r) > 0).length, empty: shown.filter((r) => balOf(r) === 0).length, fresh: shown.filter((r) => !isUsed(r)).length, used: shown.filter(isUsed).length }
    const gs = groups()
    return `<div class="k">Tick</div>` + [['all', 'Every wallet shown'], ['funded', 'Funded'], ['empty', 'Empty'], ['fresh', 'Fresh'], ['used', 'Used']].map(([k, v]) => `<button type="button" data-pick="${k}">${v}<i>${c[k]}</i></button>`).join('')
      + `<hr><button type="button" data-pick="invert">Invert</button><button type="button" data-pick="none">Clear</button>`
      + (gs.length ? `<hr><div class="k">Group</div>` + gs.map((g) => `<button type="button" data-pickg="${esc(g)}">${esc(g)}<i>${live().filter((w) => w.group === g).length}</i></button>`).join('') : '')
  }
  function pickSet(kind, g) {
    const shown = [...document.querySelectorAll('#wRows .wl-r[data-a]:not(.gh)')].filter((r) => r.querySelector('[data-sel]'))
    if (g != null) { sel.clear(); for (const w of live()) if (w.group === g) sel.add(w.publicKey) }
    else if (kind === 'none') sel.clear()
    else if (kind === 'invert') for (const r of shown) sel.has(r.dataset.a) ? sel.delete(r.dataset.a) : sel.add(r.dataset.a)
    else { sel.clear(); for (const r of shown) if (kind === 'all' || (kind === 'funded' ? balOf(r) > 0 : kind === 'empty' ? balOf(r) === 0 : kind === 'fresh' ? !isUsed(r) : isUsed(r))) sel.add(r.dataset.a) }
    decorate(); bar()
  }
  // one tick, or a range with Shift
  let lastA = null
  function pick(a, on, shift) {
    const list = shownAddrs(), i = list.indexOf(lastA), j = list.indexOf(a)
    if (shift && lastA && i >= 0 && j >= 0) { const [x, y] = i < j ? [i, j] : [j, i]; for (const k of list.slice(x, y + 1)) on ? sel.add(k) : sel.delete(k) }
    else on ? sel.add(a) : sel.delete(a)
    lastA = a; decorate(); bar()
  }
  function drawLog() {
    const el = $('wpLogL'); if (!el) return
    let l = []; try { l = JSON.parse(localStorage.getItem(OK) || '[]') } catch {}
    el.innerHTML = l.length ? l.slice(0, 30).map((x) => `<div class="li"><span>${new Date(x.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><span>${esc(x.text)}</span><span>${(x.sigs || []).slice(0, 3).map((s) => `<a href="https://solscan.io/tx/${esc(s)}" target="_blank" rel="noopener">tx ↗</a>`).join(' ')}</span></div>`).join('') : '<p class="hint" style="margin:8px 0 0">Nothing yet.</p>'
  }

  // ---------------------------------------------------------------- the small window every action uses
  let back = null
  function sheet(title, sub, body, foot, wide) {
    if (!back) { back = document.createElement('div'); back.className = 'wp-back'; back.hidden = true; document.body.appendChild(back); back.addEventListener('mousedown', (e) => { if (e.target === back && !back.dataset.busy) back.hidden = true }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && !back.hidden && !back.dataset.busy) back.hidden = true }) }
    back.innerHTML = `<div class="wp${wide ? ' wide' : ''}" role="dialog"><div class="wp-h"><div><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div><button class="wp-x" type="button" data-x>×</button></div><div class="wp-b">${body}</div><div class="wp-f2"><span class="m" id="wpM"></span>${foot}</div></div>`
    back.hidden = false; back.querySelector('[data-x]').onclick = () => { if (!back.dataset.busy) back.hidden = true }
    return back
  }
  const say = (t, err) => { const m = $('wpM'); if (m) { m.textContent = t || ''; m.className = 'm' + (err ? ' err' : '') } }
  const busy = (on) => { if (back) { if (on) back.dataset.busy = '1'; else delete back.dataset.busy } }
  const segs = (root) => root.querySelectorAll('.wp-seg').forEach((s) => s.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); s.dataset.v = b.dataset.v; s.dispatchEvent(new Event('change')) }))
  const selected = () => [...sel].map(byAddr).filter(Boolean)
  const download = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000) }
  const keysText = async (ws) => { const W = await walL(); return ws.map((w) => `${named(w)}\t${w.publicKey}\t${W.keyText(w.secretKey)}`).join('\n') + '\n' }

  // create many at once: numbered names, an optional group. Signed in, their keys are saved to the account
  // (encrypted, keySync); nothing downloads by itself. If that save did not happen, a window offers the key file instead
  async function saveKeys(made) {
    const left = () => { const by = new Map(store().wallets.map((w) => [w.publicKey, w])); return made.filter((w) => !by.get(w.publicKey)?.synced) }
    if (window.DzzAuth?.token?.() && typeof keySync === 'function') for (let i = 0; i < 3 && left().length; i++) { if (i) await new Promise((r) => setTimeout(r, 1200)); await keySync() }
    return left()
  }
  function offerKeys(ws) {
    const n = ws.length, s = sheet('Save a copy of the keys', `${n} new wallet${n > 1 ? 's' : ''}`, `<div class="wp-warn">${window.DzzAuth?.token?.() ? 'dzz could not save them to your account just now.' : 'You are not signed in.'} Their keys are only in this browser: if its data is cleared, they are gone.</div>`,
      `<button class="btn ghost" data-x2 type="button">Not now</button><button class="btn acc" id="wpGo" type="button">Download keys</button>`)
    s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    $('wpGo').onclick = async () => { download(`dzz-wallets-${new Date().toISOString().slice(0, 10)}-${n}.txt`, await keysText(ws)); back.hidden = true }
  }
  function create() {
    const s = sheet('Create wallets', 'Fresh Solana wallets.', `
      <div class="wp-row"><label class="wp-f">How many<input class="in mono" id="wpCount" type="number" min="1" max="50" value="5"></label><label class="wp-f">Name prefix (optional)<input class="in" id="wpPre" placeholder="e.g. Sniper → Sniper 1, Sniper 2"></label></div>
      <label class="wp-f">Group (optional)<input class="in" id="wpGrp" list="wpGrpL" placeholder="e.g. First block"><datalist id="wpGrpL">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
      <div class="wp-warn">${window.DzzAuth?.token?.() ? 'Their keys are saved to your dzz account, encrypted. For your own copy, select the wallets and press Export keys.' : 'You are not signed in, so their keys stay in this browser only. You can download a copy once they are made.'}</div>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Create</button>`)
    s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    $('wpGo').onclick = async () => {
      const n = Math.min(50, Math.max(1, +$('wpCount').value || 1)), pre = $('wpPre').value.trim(), g = $('wpGrp').value.trim()
      try {
        const W = await walL(), p = store(), made = []
        const used = new Set(p.wallets.map((w) => w.name).filter(Boolean)); let k = 1
        for (let i = 0; i < n; i++) {
          let name; if (pre) { while (used.has(`${pre} ${k}`)) k++; name = `${pre} ${k++}`; used.add(name) }
          const w = { ...W.newSol(), at: Date.now() + i, ...(name ? { name } : {}), ...(g ? { group: g } : {}) }; p.wallets.unshift(w); made.push(w)
        }
        privSet(p)
        log({ text: `Created ${made.length} wallet${made.length > 1 ? 's' : ''}${g ? ' in ' + g : ''}` }); back.hidden = true; redraw(); toast(`${made.length} wallet${made.length > 1 ? 's' : ''} made`)
        const left = await saveKeys(made); if (left.length && back.hidden) offerKeys(left)
      } catch (e) { say(String(e.message || e), true) }
    }
  }
  // a wallet whose address starts or ends the way you want: searched in this page on every core, saved like any new wallet
  function custom() {
    const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', idx = (c) => BigInt(A58.indexOf(c))
    const enc58 = (b) => { let n = 0n, z = ''; for (const x of b) n = n * 256n + BigInt(x); while (n) { z = A58[Number(n % 58n)] + z; n /= 58n } for (const x of b) { if (x) break; z = '1' + z } return z }
    const MAX = 1n << 256n
    // the exact share of all addresses that fit: a start is a slice of the 43 and 44 letter addresses, an ending is even
    const chance = (pre, suf, ci) => {
      const kinds = (c) => (ci ? [...A58].filter((a) => a.toLowerCase() === c.toLowerCase()) : [c])
      let p = 1; for (const c of suf) p *= kinds(c).length / 58
      if (!pre) return p
      let all = ['']; for (const c of pre) all = all.flatMap((a) => kinds(c).map((k) => a + k))
      let share = 0; for (const q of all) { const v = [...q].reduce((n, c) => n * 58n + idx(c), 0n); for (const L of [43, 44]) { const u = 58n ** BigInt(L - q.length), lo = v * u; let hi = lo + u; const floor = 58n ** BigInt(L - 1); if (lo < floor || lo >= MAX) continue; if (hi > MAX) hi = MAX; share += Number(((hi - lo) << 80n) / MAX) / 2 ** 80 } }
      return p * share
    }
    const dur = (x) => (x < 1 ? 'about a second' : x < 90 ? Math.round(x) + ' s' : x < 5400 ? Math.round(x / 60) + ' min' : x < 172800 ? (x / 3600).toFixed(1) + ' h' : Math.round(x / 86400).toLocaleString('en-US') + ' days')
    const big = (n) => (n >= 1e12 ? Math.round(n / 1e12).toLocaleString('en-US') + 'T' : n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n)))
    const threads = Math.max(1, Math.min(32, (typeof st !== 'undefined' && +st?.settings?.threads) || (navigator.hardwareConcurrency || 4) - 2))
    let pool = [], on = false, tried = 0, t0 = 0, rate = +localStorage.getItem('dzz-wrate') || threads * 30000, made = [], want = 1
    const s = sheet('Custom address', 'Find a wallet whose address starts or ends the way you want.', `
      <div class="wp-row"><label class="wp-f">Starts with<input class="in mono" id="wvPre" maxlength="8" spellcheck="false" autocomplete="off" placeholder="e.g. dzz"></label><label class="wp-f">Ends with<input class="in mono" id="wvSuf" maxlength="8" spellcheck="false" autocomplete="off" placeholder="e.g. fun"></label></div>
      <div class="wv-addr" id="wvAddr"></div>
      <div class="wv-line"><span class="wp-seg" id="wvCase" data-v="0"><button data-v="0" class="on" type="button">Exact case</button><button data-v="1" type="button">Any case</button></span><span class="wp-seg" id="wvN" data-v="1"><button data-v="1" class="on" type="button">1</button><button data-v="3" type="button">3</button><button data-v="5" type="button">5</button></span><span class="wv-st" id="wvSt"></span></div>
      <div class="wp-row"><label class="wp-f">Name (optional)<input class="in" id="wpPre" placeholder="e.g. Main"></label><label class="wp-f">Group (optional)<input class="in" id="wpGrp" list="wpGrpL" placeholder="e.g. First block"><datalist id="wpGrpL">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label></div>
      <div class="wp-list" id="wvList" hidden></div>
      <div class="wp-warn">Found here in your browser and added to your wallets. ${window.DzzAuth?.token?.() ? 'The key is saved to your dzz account, encrypted.' : 'You are not signed in, so the key stays in this browser only.'}</div>`,
      `<button class="btn ghost" data-x2 type="button">Close</button><button class="btn acc" id="wpGo" type="button">Find address</button>`)
    segs(s)
    const pre = () => $('wvPre').value.trim(), suf = () => $('wvSuf').value.trim(), ci = () => $('wvCase').dataset.v === '1', go = $('wpGo'), box = $('wvAddr')
    const bad = () => { for (const c of pre() + suf()) if (!(ci() ? [...A58].some((a) => a.toLowerCase() === c.toLowerCase()) : A58.includes(c))) return `"${c}" can't be in a Solana address${/[0OIl]/.test(c) ? ' (no 0, O, I or l)' : ''}`; if (pre().length + suf().length > 8) return '8 letters at most in total' }
    const show = (a) => { const p = pre().length, q = suf().length; box.innerHTML = a ? `<b>${esc(a.slice(0, p))}</b>${esc(a.slice(p, a.length - q))}<b>${esc(q ? a.slice(-q) : '')}</b>` : `<b>${esc(pre())}</b><i>${'·'.repeat(Math.max(0, 43 - p - q))}</i><b>${esc(suf())}</b>` }
    const stats = () => { const e = bad(), el = $('wvSt'); if (!el) return; el.className = 'wv-st' + (e ? ' err' : ''); if (e) return void (el.textContent = e); if (!pre() && !suf()) return void (el.textContent = ''); const p = chance(pre(), suf(), ci()); if (!p) { el.className += ' err'; return void (el.textContent = 'no address can start like that') } el.textContent = `1 in ${big(1 / p)} · usually ${dur(1 / p / rate)}${on ? ` · ${big(rate)}/s · ${big(tried)} checked` : ''}` }
    const list = () => { const l = $('wvList'); if (!l) return; l.hidden = !made.length; l.innerHTML = made.map((w) => `<div class="wp-li ok"><code>${esc(w.publicKey)}</code><b>added</b><button class="btn sm ghost" data-c="${w.publicKey}" type="button">Copy</button></div>`).join('') }
    const lock = (v) => { on = v; for (const id of ['wvPre', 'wvSuf']) if ($(id)) $(id).disabled = v; s.querySelectorAll('#wvCase button, #wvN button').forEach((b) => (b.disabled = v)); go.textContent = v ? 'Stop' : made.length ? 'Find another' : 'Find address'; box.classList.toggle('run', v) }
    const stop = () => { pool.forEach((w) => w.terminate()); pool = []; if (tried) localStorage.setItem('dzz-wrate', Math.round(rate)); lock(false); stats() }
    async function found(h) {
      const O = await ops(), w = O.fromKeyText(JSON.stringify([...h.seed, ...h.pub])); h.seed.fill(0)
      if (w.publicKey !== enc58(h.pub)) throw new Error('the key did not match its address; nothing was saved')
      const p = store(); if (p.wallets.some((x) => x.publicKey === w.publicKey)) return
      const n = $('wpPre')?.value.trim(), g = $('wpGrp')?.value.trim(), used = new Set(p.wallets.map((x) => x.name).filter(Boolean)); let name = n; for (let k = 2; name && used.has(name); k++) name = `${n} ${k}`
      const nw = { ...w, at: Date.now(), ...(name ? { name } : {}), ...(g ? { group: g } : {}) }; p.wallets.unshift(nw); privSet(p); made.unshift(nw)
      log({ text: `Custom address ${short(nw.publicKey)}${g ? ' in ' + g : ''}` }); redraw(); toast(short(nw.publicKey) + ' added to your wallets'); return nw
    }
    go.onclick = async () => {
      if (on) return stop()
      const e = bad(); if (e) return stats(); if (!pre() && !suf()) return void $('wvPre').focus()
      if (!chance(pre(), suf(), ci())) return stats()
      say(''); want = +$('wvN').dataset.v || 1; tried = 0; t0 = Date.now(); let got = [], ending = false; lock(true)
      const m = { type: 'start', wasm: '/assets/dzz-wallet.wasm?v=1', prefix: pre(), suffix: suf(), ci: ci() }
      pool = Array.from({ length: threads }, () => { const w = new Worker('/assets/wallet-worker.js?v=1'); w.onerror = () => { stop(); say('The search could not start in this browser.', true) }
        w.onmessage = async ({ data: d }) => {
          if (!on || ending) return
          if (back.hidden || !document.body.contains(go)) return stop()
          if (d.err) { stop(); return say(d.err, true) }
          tried += d.n; rate = tried / Math.max(.3, (Date.now() - t0) / 1000)
          if (d.hit) { if (got.length >= want) return; got.push(1); const last = got.length === want; if (last) ending = true
            try { const nw = await found(d.hit); if (nw) { list(); show(nw.publicKey) } } catch (x) { stop(); return say(String(x.message || x), true) }
            if (last) { stop(); const left = await saveKeys(made); if (left.length && window.DzzAuth?.token?.()) say('Not saved to your account yet. Use Export keys for a copy.', true) }
            return }
          if (!got.length) show(enc58(d.sample)); stats()
        }; w.postMessage(m); return w })
    }
    s.querySelector('[data-x2]').onclick = () => { stop(); back.hidden = true }
    for (const id of ['wvPre', 'wvSuf']) { $(id).oninput = () => { show(); stats() }; $(id).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click() } } }
    $('wvCase').addEventListener('change', stats)
    $('wvList').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) navigator.clipboard.writeText(b.dataset.c).then(() => toast('Address copied')) }
    show(); stats(); $('wvPre').focus()
  }
  // import keys: one per line (Phantom base58 or a 64-number array); an address alone is refused
  function importKeys() {
    const s = sheet('Import keys', 'Add wallets you already have. Keys stay in this browser.', `
      <label class="wp-f">Private keys<textarea class="in mono" id="wpKeys" rows="6" placeholder="one key per line, or separated by commas"></textarea></label>
      <div class="wp-row"><label class="wp-f">Name prefix (optional)<input class="in" id="wpPre" placeholder="e.g. Buyer"></label><label class="wp-f">Group (optional)<input class="in" id="wpGrp" list="wpGrpL"><datalist id="wpGrpL">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label></div>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Import</button>`)
    s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    $('wpGo').onclick = async () => {
      const raw = $('wpKeys').value.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean)
      if (!raw.length) return say('Paste at least one key.', true); if (raw.length > 100) return say('Up to 100 keys at a time.', true)
      try {
        const O = await ops(), p = store(), have = new Set(p.wallets.map((w) => w.publicKey)), pre = $('wpPre').value.trim(), g = $('wpGrp').value.trim()
        let added = 0, dup = 0, bad = 0, k = 1
        for (const t of raw) {
          let w; try { w = O.fromKeyText(t) } catch { bad++; continue }
          if (have.has(w.publicKey)) { const x = p.wallets.find((y) => y.publicKey === w.publicKey); if (x?.archived) delete x.archived; dup++; continue }
          have.add(w.publicKey); p.wallets.unshift({ ...w, at: Date.now() + added, imported: true, ...(pre ? { name: `${pre} ${k++}` } : {}), ...(g ? { group: g } : {}) }); added++
        }
        privSet(p); log({ text: `Imported ${added} wallet${added === 1 ? '' : 's'}${g ? ' into ' + g : ''}` }); back.hidden = true; redraw()
        toast(`${added} added${dup ? ` · ${dup} already here` : ''}${bad ? ` · ${bad} not keys` : ''}`, !added && bad)
      } catch (e) { say(String(e.message || e), true) }
    }
  }
  // send SOL to every selected wallet: from Phantom or one dzz wallet; the same amount each, or varied around it
  // ---------------------------------------------------------------- Fund wallets (BlockX calls it Disperse): one wallet pays SOL to
  // many of yours before a launch. Split a total or give each the same; "variation" makes the amounts uneven (they still add up),
  // every amount can be edited, an optional delay sends them one by one, presets remember your usual setup, each wallet shows
  // whether its SOL arrived, and the failed ones can be retried. Everything is signed in this page: from Phantom (one approval
  // for the lot; with a delay, one approval per wallet) or from one of your dzz wallets (no approvals).
  const PK = 'dzz-fund-presets'
  const presets = () => { try { return JSON.parse(localStorage.getItem(PK) || '[]') } catch { return [] } }
  const savePresets = (l) => { try { localStorage.setItem(PK, JSON.stringify(l.slice(0, 20))) } catch {} }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  function sendTo() {
    const to = selected(); if (!to.length) return
    const froms = live().filter((w) => !sel.has(w.publicKey))
    const s = sheet('Fund wallets', `Send SOL from one wallet to the ${to.length} you ticked`, `
      <div class="fw-top"><label class="wp-f">From<select class="in" id="wpFrom"><option value="phantom">Your connected wallet (Phantom)</option>${froms.map((w) => `<option value="${w.publicKey}">${esc(named(w))} · ${short(w.publicKey)}</option>`).join('')}</select></label>
        <label class="wp-f fw-pv">Route<span class="wp-seg" id="fwPriv" data-v="1"><button data-v="1" class="on" type="button">Private</button><button data-v="0" type="button">Plain</button></span></label>
        <label class="wp-f">Preset<span class="fw-pre"><select class="in" id="fwPre"><option value="">None</option>${presets().map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('')}</select><button class="btn sm ghost" id="fwSave" type="button" title="Save these settings as a preset">Save</button></span></label></div>
      <div class="fw-row"><span class="wp-seg" id="fwMode" data-v="total"><button data-v="total" class="on" type="button">Split a total</button><button data-v="each" type="button">Same each</button></span>
        <label class="fw-amt"><input class="in mono" id="wpEach" type="number" min="0" step="0.001" value="0.5"><span id="fwUnit">SOL in total</span></label></div>
      <div class="fw-row"><label class="fw-sl"><span>Variation <b id="fwVv">0%</b></span><input type="range" id="fwVary" min="0" max="60" step="5" value="0"></label><button class="btn sm ghost" id="fwShuffle" type="button" title="New random amounts">Shuffle</button>
        <label class="fw-sl"><span>Delay between wallets <b id="fwDv">none</b></span><input type="range" id="fwDelay" min="0" max="120" step="5" value="0"></label></div>
      <div class="wp-list fw-list" id="wpPrev"></div><div class="wp-sum"><span id="fwInfo"></span><b id="wpTot"></b></div>`,
      `<button class="btn ghost" data-x2 type="button">Close</button><button class="btn ghost" id="fwRetry" type="button" hidden>Retry failed</button><button class="btn acc" id="wpGo" type="button">Fund wallets</button>`, true)
    segs(s); s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    let amts = [], rnd = [], edited = new Set(), maxed = new Set(), status = to.map(() => '')
    const roll = () => { rnd = to.map(() => Math.random() * 2 - 1); edited.clear(); maxed.clear() }
    const plan = () => {
      const mode = $('fwMode').dataset.v, v = +$('fwVary').value / 100, x = Math.max(0, +$('wpEach').value || 0), total = mode === 'total' ? x : x * to.length
      $('fwUnit').textContent = mode === 'total' ? 'SOL in total' : 'SOL each'; $('fwVv').textContent = v ? '±' + Math.round(v * 100) + '%' : 'even'
      const d = +$('fwDelay').value; $('fwDv').textContent = d ? d + ' s' : 'none, all at once'
      // the edited amounts stay; the rest share what is left, varied, so the whole still adds up
      const fixed = [...edited].reduce((a, i) => a + amts[i], 0), free = to.map((_, i) => i).filter((i) => !edited.has(i))
      const w = free.map((i) => 1 + v * rnd[i]), sum = w.reduce((a, b) => a + b, 0) || 1
      free.forEach((i, k) => (amts[i] = Math.max(0, Math.round((((total - fixed) * w[k]) / sum) * 1e6) / 1e6)))
      $('wpPrev').innerHTML = to.map((w, i) => `<div class="wp-li fw-li mx ${status[i]}"><span>${esc(named(w))}</span><code>${short(w.publicKey)}</code><input class="mono" data-i="${i}" type="number" min="0" step="0.001" value="${maxed.has(i) ? +amts[i].toFixed(9) : amts[i].toFixed(4)}"${edited.has(i) ? ' data-ed' : ''}><button type="button" class="ct-max${maxed.has(i) ? ' on' : ''}" data-mx="${i}" title="The rest of the sending wallet's SOL, after the other rows and the fee">Max</button><i title="${status[i] || 'waiting'}"></i></div>`).join('')
      const t = amts.reduce((a, b) => a + b, 0), txs = d ? to.length : Math.ceil(to.length / 18)
      $('wpTot').textContent = t.toFixed(4) + ' SOL'
      if ($('fwPriv').dataset.v === '1') { privQuote(); return }
      $('fwInfo').textContent = `${txs} transaction${txs > 1 ? 's' : ''} · network fee about ${(txs * 0.000015).toFixed(5)} SOL${d ? ` · takes about ${Math.round((to.length - 1) * d / 60 * 10) / 10} min` : ''}`
    }
    // Private: what leaves the sending wallet, worked out before anything is signed (the payouts' network fees go back to dzz's
    // relayer inside Privacy Rings, so it never needs topping up by hand)
    let qSeq = 0
    async function privQuote() {
      const seq = ++qSeq, n = to.length, amts2 = to.map((_, i) => amts[i]), from = $('wpFrom').value === 'phantom' ? 'your wallet' : 'that wallet'
      $('fwInfo').textContent = 'Working out the cost…'
      try {
        const D = await dark(), p = privGet() || { vault: null, wallets: [] }
        const q = await D.quote(p.vault, amts2.map((sol, i) => ({ to: to[i].publicKey, sol })), p); if (seq !== qSeq) return
        const f = (v) => (+v).toFixed(v >= 1 ? 4 : 6).replace(/0+$/, '').replace(/\.$/, '')
        $('fwInfo').innerHTML = q.send > 0
          ? `<b>${f(q.sendTotal)} SOL</b> leaves ${from} in one ${from === 'your wallet' ? 'approval' : 'transfer'}: ${f(q.toWallets)} to ${n} wallet${n > 1 ? 's' : ''} · ${f(q.fees)} network fees for ${q.payouts + 1} private payouts${q.reserve > 0 ? ` · ${f(q.reserve)} kept on your vault (once, stays yours)` : ''} · ${f(q.networkFee)} deposit fee${q.held > 0 ? ` · ${f(q.held)} already in Privacy Rings used first` : ''}`
          : `Nothing leaves ${from}: ${f(q.held)} SOL already in Privacy Rings covers ${f(q.toWallets)} to ${n} wallet${n > 1 ? 's' : ''} + ${f(q.fees)} network fees`
        // SOL left in Privacy Rings from an earlier funding: one click spends exactly that on the ticked wallets, nothing new is sent
        const room = Math.floor((q.held - q.fees) * 1e5) / 1e5 - 0.00001   // a hair under, so rounding the split never asks the wallet for more
        if (room > 0.0001) $('fwInfo').insertAdjacentHTML('beforeend', ` <button type="button" class="btn sm" id="fwUseHeld" style="margin-left:6px">Use the ${f(room)} SOL already in Privacy Rings</button>`)
        $('fwUseHeld')?.addEventListener('click', () => { $('fwMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === 'total')); $('fwMode').dataset.v = 'total'; $('wpEach').value = String(room); edited.clear(); maxed.clear(); plan() })
      } catch (e) { if (seq === qSeq) $('fwInfo').textContent = `one deposit, then ${n} private payout${n > 1 ? 's' : ''} (10-30 s each); the cost shows once Privacy Rings answers` }
    }
    roll(); plan()
    const pvLook = () => { $('fwDelay').closest('.fw-sl').style.opacity = $('fwPriv').dataset.v === '1' ? .35 : ''; plan() }
    $('fwPriv').addEventListener('change', pvLook); $('fwPriv').addEventListener('click', () => setTimeout(pvLook, 0)); $('wpFrom').addEventListener('change', plan); $('fwDelay').closest('.fw-sl').style.opacity = .35
    $('wpEach').oninput = () => { edited.clear(); maxed.clear(); plan() }; $('fwVary').oninput = plan; $('fwDelay').oninput = plan
    $('fwMode').addEventListener('change', () => { edited.clear(); maxed.clear(); plan() }); $('fwShuffle').onclick = () => { roll(); plan() }
    $('wpPrev').addEventListener('input', (e) => { const i = +e.target.dataset.i; if (isNaN(i)) return; amts[i] = Math.max(0, +e.target.value || 0); edited.add(i); maxed.delete(i); const t = amts.reduce((a, b) => a + b, 0); $('wpTot').textContent = t.toFixed(4) + ' SOL'; e.target.dataset.ed = '' })
    // Max on a row: what the sending wallet has, less the other rows and the network fee. From a dzz wallet that is exact (it ends
    // at 0); from Phantom it keeps Solana's rent minimum and a little for anything the wallet adds to the fee.
    $('wpPrev').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-mx]'); if (!b) return; const i = +b.dataset.mx
      try {
        const O = await ops(), f = $('wpFrom').value, d = +$('fwDelay').value
        const pv = $('fwPriv').dataset.v === '1'; let addr = f; if (f === 'phantom') { if (!me()) await connect(); addr = me() }
        const [bal, c] = await Promise.all([O.balances([addr], rpc()), O.costs(rpc())])
        const n = to.filter((_, k) => k === i || amts[k] > 0).length, fee = d ? n * c.disperseFee(1) : c.disperseFee(n)
        const others = to.reduce((a, _, k) => a + (k === i ? 0 : Math.round(amts[k] * 1e9)), 0)
        const keep = (f === 'phantom' ? c.rentMin + 500_000 : 0) + (pv ? 1_600_000 + 20_000 * to.length : 0), lam = Math.round(bal[addr] * 1e9) - fee - others - keep
        if (lam <= 0) return say(`Nothing left for this row: the sending wallet has ${bal[addr].toFixed(4)} SOL and the other rows take ${(others / 1e9).toFixed(4)}.`, true)
        amts[i] = lam / 1e9; edited.add(i); maxed.add(i); plan(); say(pv ? 'Max keeps a little back for the private deposit and its fees.' : f === 'phantom' ? 'Max keeps 0.0008 SOL in Phantom for its rent and fee changes.' : 'Max empties the sending wallet exactly.')
      } catch (x) { say(String(x.message || x), true) }
    })
    $('wpPrev').addEventListener('change', () => plan())
    $('fwPre').onchange = () => { const p = presets()[+$('fwPre').value]; if (!p) return; $('fwMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === p.mode)); $('fwMode').dataset.v = p.mode; $('wpEach').value = p.amount; $('fwVary').value = p.vary; $('fwDelay').value = p.delay; roll(); plan() }
    // Save: the preset picker turns into a name field (Enter saves, Esc cancels)
    $('fwSave').onclick = () => {
      const wrap = $('fwPre').parentElement; if ($('fwName')) return
      wrap.insertAdjacentHTML('afterbegin', '<input class="in" id="fwName" maxlength="40" placeholder="Name this preset">'); $('fwPre').hidden = true
      const n = $('fwName'); n.value = `${$('fwMode').dataset.v === 'total' ? 'Split' : 'Each'} ${$('wpEach').value} SOL${+$('fwVary').value ? ' ±' + $('fwVary').value + '%' : ''}`; n.focus(); n.select()
      let done = false
      const end = (keep) => {
        if (done) return; done = true; const name = n.value.trim(); n.remove(); $('fwPre').hidden = false; if (!keep || !name) return
        const l = presets(); l.unshift({ name, mode: $('fwMode').dataset.v, amount: +$('wpEach').value, vary: +$('fwVary').value, delay: +$('fwDelay').value }); savePresets(l)
        $('fwPre').innerHTML = `<option value="">None</option>` + presets().map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join(''); $('fwPre').value = '0'; toast('Preset saved')
      }
      n.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); end(true) } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false) } }; n.onblur = () => end(true)
    }
    const paintStatus = () => $('wpPrev').querySelectorAll('.fw-li').forEach((r, i) => { r.className = 'wp-li fw-li mx ' + status[i]; r.querySelector('i').title = status[i] || 'waiting' })
    async function run(idx) {
      const f = $('wpFrom').value, d = +$('fwDelay').value; busy(true); $('wpGo').disabled = true; $('fwRetry').hidden = true
      try {
        // privately: the connected wallet makes ONE deposit into Privacy Rings, then each wallet gets its own payout. The payouts are
        // signed by a fresh key and paid for by dzz's relayer, so no ticked wallet's funding points back to your wallet
        if ($('fwPriv').dataset.v === '1') {
          const fromSecret = f === 'phantom' ? null : byAddr(f)?.secretKey || null
          if (f !== 'phantom' && !fromSecret) throw new Error('That wallet has no key in this browser.')
          if (!fromSecret && !me()) await connect()
          const D = await dark(), p = privGet() || { vault: null, wallets: [] }; if (!p.vault) { p.vault = D.newSeed(); privSet(p) }
          idx.forEach((i) => (status[i] = 'go')); paintStatus(); const sigs = []
          const step = (k) => say(k === 'approve' ? 'Approve the one deposit in your wallet (it covers every wallet)…' : k === 'sending' ? 'Depositing from the sending wallet…' : 'Paying out of Privacy Rings, one wallet at a time (10-30 s each)…')
          const r = await D.fundMany(p.vault, idx.map((i) => ({ to: to[i].publicKey, sol: amts[i] })), step, p, () => privSet(p), null, (k, x) => {
            const i = idx[k]; if (typeof x === 'string') { status[i] = 'ok'; sigs.push(x); say(`Paid ${k + 1} of ${idx.length} privately…`) } else { status[i] = 'bad'; say(D.explain(x), true) } paintStatus()
          }, fromSecret)
          const ok = r.filter((x) => x.sig).length, bad = r.length - ok
          log({ text: `Funded ${ok} wallet${ok === 1 ? '' : 's'} privately with ${idx.filter((i) => status[i] === 'ok').reduce((a, i) => a + amts[i], 0).toFixed(4)} SOL${bad ? ` (${bad} failed)` : ''}`, sigs })
          if (bad) { $('fwRetry').hidden = false; $('fwRetry').textContent = `Retry ${bad} failed` } else { say(`All ${ok} wallets funded privately.`); toast(`Funded ${ok} wallets privately`) }
          setTimeout(redraw, 1500); busy(false); $('wpGo').disabled = false; return
        }
        const O = await ops(); let from
        if (f === 'phantom') { if (!me()) await connect(); from = { phantom: window.phantom?.solana || window.solana, address: me() } }
        else from = { secret: byAddr(f).secretKey }
        idx.forEach((i) => (status[i] = 'go')); paintStatus()
        const sigs = []
        if (!d) {   // all at once: up to 18 a transaction, one approval
          const r = await O.disperse({ from, to: idx.map((i) => ({ address: to[i].publicKey, sol: amts[i] })), rpc: rpc() }, say)
          r.forEach((x, k) => { idx.slice(k * 18, k * 18 + 18).forEach((i) => (status[i] = x.ok ? 'ok' : 'bad')); if (x.ok) sigs.push(x.sig) })
          const bad = r.find((x) => !x.ok); if (bad) say(bad.error, true)
        } else {    // one by one, with the wait between
          for (let k = 0; k < idx.length; k++) {
            const i = idx[k]; say(`Funding ${k + 1} of ${idx.length}…`)
            try { const r = await O.disperse({ from, to: [{ address: to[i].publicKey, sol: amts[i] }], rpc: rpc() }, () => {}); status[i] = r[0]?.ok ? 'ok' : 'bad'; if (r[0]?.ok) sigs.push(r[0].sig); else say(r[0]?.error || 'failed', true) }
            catch (e) { status[i] = 'bad'; if (/User rejected/i.test(e.message)) { idx.slice(k + 1).forEach((j) => (status[j] = '')); say('Stopped: cancelled in the wallet.', true); paintStatus(); break } say(String(e.message || e), true) }
            paintStatus(); if (k < idx.length - 1) for (let t = d; t > 0; t--) { say(`Next wallet in ${t} s…`); await sleep(1000) }
          }
        }
        paintStatus()
        const ok = status.filter((x) => x === 'ok').length, bad = status.filter((x) => x === 'bad').length
        log({ text: `Funded ${ok} wallet${ok === 1 ? '' : 's'} with ${idx.filter((i) => status[i] === 'ok').reduce((a, i) => a + amts[i], 0).toFixed(4)} SOL${bad ? ` (${bad} failed)` : ''}`, sigs })
        if (bad) { $('fwRetry').hidden = false; $('fwRetry').textContent = `Retry ${bad} failed` } else { say(`All ${ok} wallets funded.`); toast(`Funded ${ok} wallets`) }
        setTimeout(redraw, 1500)
      } catch (e) { idx.forEach((i) => status[i] === 'go' && (status[i] = '')); paintStatus(); say(/User rejected|reject|denied/i.test(e.message) ? 'Cancelled in the wallet; nothing was sent.' : $('fwPriv')?.dataset.v === '1' && window.DzzDark ? window.DzzDark.explain(e) : String(e.message || e), true) }
      busy(false); $('wpGo').disabled = false
    }
    $('wpGo').onclick = () => run(to.map((_, i) => i).filter((i) => status[i] !== 'ok' && amts[i] > 0))
    $('fwRetry').onclick = () => run(status.map((x, i) => (x === 'bad' ? i : -1)).filter((i) => i >= 0))
  }
  // collect: every selected wallet sends to one place (your Phantom, a dzz wallet or any address); all of it, a share, or an amount each
  function collectFrom() {
    const from = selected(); if (!from.length) return
    const tos = live().filter((w) => !sel.has(w.publicKey))
    const s = sheet('Collect from the selected wallets', `${from.length} wallet${from.length > 1 ? 's' : ''} · each pays its own small fee`, `
      <label class="wp-f">To<select class="in" id="wpTo"><option value="phantom">Your connected wallet (Phantom)</option>${tos.map((w) => `<option value="${w.publicKey}">${esc(named(w))} · ${short(w.publicKey)}</option>`).join('')}<option value="other">Another address…</option></select></label>
      <input class="in mono" id="wpAddr" placeholder="Solana address" hidden>
      <div class="wp-row"><label class="wp-f">How much<span class="wp-seg" id="wpMode" data-v="all"><button data-v="all" class="on" type="button">Everything</button><button data-v="reserve" type="button">Max with reserve</button><button data-v="pct" type="button">A share</button><button data-v="sol" type="button">SOL each</button><button data-v="each" type="button">Set each</button></span></label><label class="wp-f" id="wpValW" hidden>Amount<input class="in mono" id="wpVal" type="number" min="0" step="0.01" value="50"></label></div>
      <div class="wp-list" id="wpPrev">${from.map((w) => `<div class="wp-li ct-cl" data-r="${w.publicKey}"><span>${esc(named(w))}</span><code>${short(w.publicKey)}</code><b>…</b><span class="ct-amt" hidden><input class="in mono" data-ce="${w.publicKey}" type="number" min="0" step="any" placeholder="SOL"><button type="button" class="ct-max" data-cm="${w.publicKey}" title="Everything in this wallet after its fee">Max</button></span></div>`).join('')}</div>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Collect</button>`, true)
    segs(s); s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    $('wpTo').onchange = () => ($('wpAddr').hidden = $('wpTo').value !== 'other')
    // Set each: an amount (or Max = all of it after its fee) on every row
    const each = new Map(from.map((w) => [w.publicKey, '']))
    $('wpPrev').addEventListener('input', (e) => { const a = e.target.dataset.ce; if (a) { each.set(a, e.target.value); e.target.closest('.ct-amt').querySelector('.ct-max').classList.remove('on') } })
    $('wpPrev').addEventListener('click', (e) => { const b = e.target.closest('[data-cm]'); if (!b) return; const a = b.dataset.cm, on = each.get(a) !== 'max'; each.set(a, on ? 'max' : ''); b.classList.toggle('on', on); const inp = b.previousElementSibling; inp.value = ''; inp.placeholder = on ? 'all' : 'SOL'; inp.disabled = on })
    $('wpMode').addEventListener('change', () => { const m = $('wpMode').dataset.v; back.querySelectorAll('#wpPrev .ct-amt').forEach((x) => (x.hidden = m !== 'each')); $('wpValW').hidden = m === 'all' || m === 'each'; $('wpVal').value = m === 'pct' ? 50 : m === 'reserve' ? 0.002 : 0.01; const l = $('wpValW').querySelector('span, b, em'); if (l) l.textContent = m === 'reserve' ? 'SOL left in each' : m === 'pct' ? '% of each' : 'SOL from each' })
    ops().then((O) => O.balances(from.map((w) => w.publicKey), rpc())).then((b) => from.forEach((w) => { const el = back.querySelector(`[data-r="${w.publicKey}"] b`); if (el) el.textContent = (b[w.publicKey] || 0).toFixed(4) })).catch(() => {})
    $('wpGo').onclick = async () => {
      let to = $('wpTo').value
      try { if (to === 'phantom') { if (!me()) await connect(); to = me() } else if (to === 'other') { to = $('wpAddr').value.trim(); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(to)) return say('That is not a Solana address.', true) } } catch (e) { return say(String(e.message || e), true) }
      busy(true); $('wpGo').disabled = true
      try {
        const mode = $('wpMode').dataset.v
        if (mode === 'each' && from.every((w) => !(each.get(w.publicKey) === 'max' || +each.get(w.publicKey) > 0))) { busy(false); $('wpGo').disabled = false; return say('Set an amount or Max on at least one row.', true) }
        const O = await ops(), r = await O.collect({ from: from.map((w) => ({ secret: w.secretKey, sol: mode === 'each' ? (each.get(w.publicKey) === 'max' ? 'max' : +each.get(w.publicKey) || 0) : undefined })), to, mode, value: +$('wpVal').value || 0, rpc: rpc() }, say)
        r.forEach((x, i) => { const el = back.querySelector(`[data-r="${from[i].publicKey}"]`); if (el) { el.className = 'wp-li ct-cl ' + (x.ok ? 'ok' : 'bad'); el.querySelector('b').textContent = x.ok ? '−' + x.sol.toFixed(4) : 'skipped' } })
        const ok = r.filter((x) => x.ok), tot = ok.reduce((a, x) => a + x.sol, 0)
        log({ text: `Collected ${tot.toFixed(4)} SOL from ${ok.length} wallet${ok.length === 1 ? '' : 's'} to ${short(to)}`, sigs: ok.map((x) => x.sig) })
        say(`Collected ${tot.toFixed(4)} SOL from ${ok.length} of ${r.length}.${r.length > ok.length ? ' The rest had nothing to send.' : ''}`); setTimeout(redraw, 1500)
      } catch (e) { say(String(e.message || e), true) }
      busy(false); $('wpGo').disabled = false; $('wpGo').textContent = 'Done'; $('wpGo').onclick = () => (back.hidden = true)
    }
  }
  // tokens: what each selected wallet holds; sell leftovers through Jupiter; close empty accounts for their rent
  async function tokensOf() {
    const ws = selected(); if (!ws.length) return
    const s = sheet('Tokens & rent', `${ws.length} wallet${ws.length > 1 ? 's' : ''} · sells go through Jupiter · closing an empty account returns its rent`, `<div class="wp-list" id="wpT" style="max-height:52vh"><div class="wp-li"><span>Reading…</span></div></div>`,
      `<button class="btn" id="wpClose" type="button">Close empty accounts</button><button class="btn acc" id="wpSellAll" type="button">Sell everything</button>`, true)
    const O = await ops(); let data = []
    const paint = () => {
      $('wpT').innerHTML = data.map((d) => {
        const held = d.list.filter((t) => !t.empty), empty = d.list.filter((t) => t.empty)
        return `<div class="wp-tw"><span>${esc(named(d.w))} <code style="font-weight:400">${short(d.w.publicKey)}</code></span><span style="font-weight:400;color:var(--t3)">${held.length} token${held.length === 1 ? '' : 's'} · ${empty.length} empty (${empty.reduce((a, t) => a + t.rent, 0).toFixed(4)} SOL rent)</span></div>`
          + held.map((t) => `<div class="wp-tok" data-w="${d.w.publicKey}" data-m="${t.mint}"><span><span class="wn2">${esc(t.sym || short(t.mint))}</span> <code>${short(t.mint)}</code></span><span class="amt">${t.ui.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span><button class="btn sm" data-sell type="button">Sell</button></div>`).join('')
      }).join('') || '<div class="wp-li"><span>Nothing in these wallets.</span></div>'
    }
    try {
      data = await Promise.all(ws.map(async (w) => ({ w, list: await O.tokens(w.publicKey, rpc()) })))
      const mints = [...new Set(data.flatMap((d) => d.list.filter((t) => !t.empty).map((t) => t.mint)))]
      if (mints.length) try { const j = await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + mints.slice(0, 100).join(','))).json(); const m = new Map(j.map((x) => [x.id, x.symbol])); data.forEach((d) => d.list.forEach((t) => (t.sym = m.get(t.mint) ? '$' + m.get(t.mint) : ''))) } catch {}
      paint()
    } catch (e) { say(String(e.message || e), true) }
    const sellOne = async (w, mint) => { const r = await O.sell({ secret: w.secretKey, mint, rpc: rpc() }); return r }
    $('wpT').onclick = async (e) => {
      const b = e.target.closest('[data-sell]'); if (!b) return; const row = b.closest('.wp-tok'), w = byAddr(row.dataset.w); b.disabled = true; b.textContent = 'Selling…'
      try { const r = await sellOne(w, row.dataset.m); b.textContent = '+' + r.sol.toFixed(4) + ' SOL'; log({ text: `Sold ${short(row.dataset.m)} from ${named(w)} for ${r.sol.toFixed(4)} SOL`, sigs: [r.sig] }) } catch (x) { b.disabled = false; b.textContent = 'Sell'; say(String(x.message || x), true) }
    }
    $('wpSellAll').onclick = async () => {
      const jobs = [...$('wpT').querySelectorAll('.wp-tok')].filter((r) => !r.querySelector('[data-sell]').disabled)
      if (!jobs.length) return say('Nothing to sell.')
      if (!(await (window.dzzAsk?.('Sell everything?', `${jobs.length} token position${jobs.length > 1 ? 's' : ''} across the selected wallets, all of each, through Jupiter.`, 'Sell everything') ?? Promise.resolve(confirm('Sell everything?'))))) return
      busy(true); let ok = 0, sol = 0
      for (const r of jobs) { const b = r.querySelector('[data-sell]'); b.disabled = true; b.textContent = 'Selling…'; try { const x = await sellOne(byAddr(r.dataset.w), r.dataset.m); ok++; sol += x.sol; b.textContent = '+' + x.sol.toFixed(4) } catch (e) { b.textContent = 'Failed'; b.title = e.message } }
      busy(false); log({ text: `Sold ${ok} position${ok === 1 ? '' : 's'} for ${sol.toFixed(4)} SOL` }); say(`Sold ${ok} of ${jobs.length} for ${sol.toFixed(4)} SOL.`)
    }
    $('wpClose').onclick = async () => {
      busy(true); $('wpClose').disabled = true; let n = 0, sol = 0
      for (const d of data) { if (!d.list.some((t) => t.empty)) continue; say(`Closing in ${named(d.w)}…`); try { const r = await O.closeEmpty({ secret: d.w.secretKey, rpc: rpc() }); n += r.closed; sol += r.sol } catch (e) { say(String(e.message || e), true) } }
      busy(false); log({ text: `Closed ${n} empty token account${n === 1 ? '' : 's'}: ${sol.toFixed(4)} SOL back` }); say(`Closed ${n} empty accounts: ${sol.toFixed(4)} SOL back in the wallets.`); setTimeout(redraw, 1500)
    }
  }
  function toGroup() {
    const ws = selected(); if (!ws.length) return
    const s = sheet('Group', `${ws.length} wallet${ws.length > 1 ? 's' : ''}`, `<label class="wp-f">Group name<input class="in" id="wpGrp" list="wpGrpL" placeholder="e.g. First block"><datalist id="wpGrpL">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label><p class="hint" style="margin:0">Leave it empty to take them out of any group. Launch mode can pick a whole group.</p>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Save</button>`)
    s.querySelector('[data-x2]').onclick = () => (back.hidden = true); setTimeout(() => $('wpGrp').focus(), 30)
    $('wpGo').onclick = () => { const g = $('wpGrp').value.trim(), p = store(); for (const w of p.wallets) if (sel.has(w.publicKey)) { if (g) w.group = g; else delete w.group } privSet(p); back.hidden = true; redraw(); toast(g ? `${ws.length} in ${g}` : 'Taken out of their group') }
  }
  async function exportKeys() {
    const ws = selected(); if (!ws.length) return
    if (!(await (window.dzzAsk?.('Export keys?', `A text file with the private keys of ${ws.length} wallet${ws.length > 1 ? 's' : ''}. Anyone with it controls them.`, 'Download') ?? Promise.resolve(confirm('Export keys?'))))) return
    download(`dzz-keys-${new Date().toISOString().slice(0, 10)}.txt`, await keysText(ws)); log({ text: `Exported ${ws.length} key${ws.length > 1 ? 's' : ''}` })
  }
  const archTab = () => document.querySelector('#wTabs button.on')?.dataset.t === 'arch'
  // on the Archived tab the same button brings them back
  function archive() {
    const back = archTab(), p = store(); let n = 0
    for (const w of p.wallets) if (sel.has(w.publicKey)) { if (back) delete w.archived; else w.archived = true; n++ }
    privSet(p); sel.clear(); redraw(); toast(back ? `${n} back in your wallets` : `${n} archived: keys kept, find them under Archived`)
  }

  // ---------------------------------------------------------------- coin tools: transfer pairs, gather a coin, burn, lock
  // All signed here with the wallets' own keys (kit walletops). Wallets share transactions where they fit; the one with the most
  // SOL pays the fee, so a wallet with tokens and no SOL still moves them. Each row shows what is planned before you send
  // (a dry run of the same code), its own status after, and failed rows can be retried.
  const isAddr = (a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(a || '').trim())
  const fmtTok = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : (+n || 0).toLocaleString('en-US', { maximumFractionDigits: 4 }))
  const solS = (n) => (+n || 0).toFixed(n > 0 && n < 0.001 ? 6 : 4)
  const coinName = new Map()
  async function coinLabel(mint) {
    if (coinName.has(mint)) return coinName.get(mint)
    let t = ''; try { const j = await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + mint)).json(); const x = j.find((y) => y.id === mint); if (x) t = `$${x.symbol} · ${x.name}` } catch {}
    coinName.set(mint, t); return t
  }
  // a destination picker: Phantom, one of your wallets (not ticked), or any address
  const destSel = (id, skip) => `<select class="in" id="${id}"><option value="phantom">Your connected wallet (Phantom)</option>${live().filter((w) => !skip.has(w.publicKey)).map((w) => `<option value="${w.publicKey}">${esc(named(w))} · ${short(w.publicKey)}</option>`).join('')}<option value="other">Another address…</option></select>`
  async function destOf(sel, input) {
    const v = $(sel).value
    if (v === 'phantom') { if (!me()) await connect(); return me() }
    if (v === 'other') { const a = $(input).value.trim(); if (!isAddr(a)) throw new Error('That is not a Solana address.'); return a }
    return v
  }
  const coinField = (id) => `<label class="wp-f">Coin<span class="ct-coin"><input class="in mono" id="${id}" placeholder="the coin's address (CA)" spellcheck="false" autocomplete="off"><small id="${id}L"></small></span></label>`
  const statusDot = (st) => `<i title="${st || 'waiting'}"></i>`
  const dryTimer = {}
  const later = (k, fn, ms = 450) => { clearTimeout(dryTimer[k]); dryTimer[k] = setTimeout(fn, ms) }

  // ---- Transfer pairs: wallet A -> wallet B, several pairs at once
  function pairsSheet() {
    const picked = selected()
    const all = live(), opts = (v) => all.map((w) => `<option value="${w.publicKey}"${w.publicKey === v ? ' selected' : ''}>${esc(named(w))} · ${short(w.publicKey)}</option>`).join('')
    let rows = (picked.length ? picked : all.slice(0, 1)).map((w) => ({ from: w.publicKey, to: '', other: '', sol: '', max: false, st: '', note: '' }))
    sheet('Transfer pairs', 'Send from one wallet to another, for several pairs at once', `
      <div class="wp-list ct-list" id="tpList"></div>
      <div class="fw-row"><button class="btn sm ghost" id="tpAdd" type="button">+ Add pair</button><span class="ct-sp"></span><label class="ct-chk"><input type="checkbox" id="tpTok"> Also send a coin</label></div>
      <div id="tpTokBox" hidden class="ct-box">${coinField('tpMint')}<div class="fw-row"><span class="wp-seg" id="tpMode" data-v="all"><button data-v="all" class="on" type="button">All of it</button><button data-v="pct" type="button">A share</button><button data-v="amount" type="button">An amount</button></span><label class="fw-amt" id="tpValW" hidden><input class="in mono" id="tpVal" type="number" min="0" step="any" value="50"><span id="tpUnit">%</span></label></div></div>
      <div class="wp-sum"><span id="tpInfo">Pairs that fit share a transaction. Max sends everything after the fee.</span><b id="tpTot"></b></div>`,
      `<button class="btn ghost" data-x2 type="button">Close</button><button class="btn ghost" id="tpRetry" type="button" hidden>Retry failed</button><button class="btn acc" id="tpGo" type="button">Send</button>`, true)
    segs(back); back.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    const paint = () => {
      $('tpList').innerHTML = rows.map((r, i) => `<div class="ct-row fw-li ${r.st}" data-i="${i}">
        <select class="in" data-k="from">${opts(r.from)}</select><span class="ct-arr">→</span>
        <span class="ct-to"><select class="in" data-k="to"><option value="">To…</option>${all.filter((w) => w.publicKey !== r.from).map((w) => `<option value="${w.publicKey}"${w.publicKey === r.to ? ' selected' : ''}>${esc(named(w))} · ${short(w.publicKey)}</option>`).join('')}<option value="other"${r.to === 'other' ? ' selected' : ''}>Another address…</option></select>${r.to === 'other' ? `<input class="in mono" data-k="other" placeholder="Solana address" value="${esc(r.other)}" spellcheck="false">` : ''}</span>
        <span class="ct-amt"><input class="in mono" data-k="sol" type="number" min="0" step="any" placeholder="SOL" value="${r.max ? '' : esc(r.sol)}"${r.max ? ' disabled' : ''}><button type="button" class="ct-max${r.max ? ' on' : ''}" data-max title="Everything this wallet can send after the fee">Max</button></span>
        ${statusDot(r.st)}<button type="button" class="ct-x" data-del title="Remove">×</button>
        <small class="ct-note${r.bad ? ' bad' : ''}">${esc(r.note)}</small></div>`).join('') || '<div class="wp-li"><span>No pairs. Press Add pair.</span></div>'
    }
    const pairsNow = () => rows.map((r) => ({ from: { secret: byAddr(r.from)?.secretKey }, to: r.to === 'other' ? r.other.trim() : r.to, sol: r.max ? 'max' : +r.sol || 0 }))
    const tok = () => ($('tpTok').checked && isAddr($('tpMint').value) ? { mint: $('tpMint').value.trim(), mode: $('tpMode').dataset.v, value: $('tpVal').value } : {})
    async function preview() {
      const ready = rows.filter((r) => r.to && (r.to !== 'other' || isAddr(r.other)))
      if (!ready.length) { $('tpTot').textContent = ''; return }
      try {
        const O = await ops(), res = await O.transferPairs({ pairs: pairsNow(), ...tok(), rpc: rpc(), dryRun: true })
        let sol = 0, fee = 0
        res.forEach((x, i) => { const r = rows[i]; if (!r.to || r.st === 'ok') return; r.bad = !x.ok; r.note = x.ok ? `${x.sol ? solS(x.sol) + ' SOL' : ''}${x.tokens ? (x.sol ? ' + ' : '') + fmtTok(x.tokens) + ' tokens' : ''}${x.payer ? ' · pays the fee ' + solS(x.fee) : ''}` : x.error; if (x.ok) { sol += x.sol; fee += x.fee || 0 } })
        paint(); $('tpTot').textContent = solS(sol) + ' SOL'; $('tpInfo').textContent = `network fee about ${solS(fee)} SOL`; say('')
      } catch (e) { say(String(e.message || e), true) }
    }
    paint()
    const list = $('tpList')
    list.addEventListener('change', (e) => { const row = e.target.closest('[data-i]'); if (!row) return; const r = rows[+row.dataset.i], k = e.target.dataset.k; if (!k) return; r[k] = e.target.value; if (k === 'from' && r.to === r.from) r.to = ''; r.st = ''; paint(); later('tp', preview) })
    list.addEventListener('input', (e) => { const row = e.target.closest('[data-i]'); if (!row) return; const r = rows[+row.dataset.i], k = e.target.dataset.k; if (k === 'sol' || k === 'other') { r[k] = e.target.value; later('tp', preview) } })
    list.addEventListener('click', (e) => {
      const row = e.target.closest('[data-i]'); if (!row) return; const i = +row.dataset.i
      if (e.target.closest('[data-del]')) { rows.splice(i, 1); paint(); later('tp', preview, 50); return }
      if (e.target.closest('[data-max]')) { rows[i].max = !rows[i].max; rows[i].st = ''; paint(); later('tp', preview, 50) }
    })
    $('tpAdd').onclick = () => { const used = new Set(rows.map((r) => r.from)); const w = all.find((x) => !used.has(x.publicKey)) || all[0]; rows.push({ from: w.publicKey, to: '', other: '', sol: rows.at(-1)?.sol || '', max: false, st: '', note: '' }); paint() }
    $('tpTok').onchange = () => { $('tpTokBox').hidden = !$('tpTok').checked; later('tp', preview, 50) }
    $('tpMode').addEventListener('change', () => { const m = $('tpMode').dataset.v; $('tpValW').hidden = m === 'all'; $('tpUnit').textContent = m === 'pct' ? '%' : 'tokens'; $('tpVal').value = m === 'pct' ? 50 : ''; later('tp', preview) })
    $('tpVal').oninput = () => later('tp', preview)
    $('tpMint').oninput = () => { const v = $('tpMint').value.trim(); $('tpMintL').textContent = ''; if (isAddr(v)) { coinLabel(v).then((t) => { if ($('tpMint')?.value.trim() === v) $('tpMintL').textContent = t }); later('tp', preview) } }
    async function run(only) {
      const idx = rows.map((r, i) => i).filter((i) => only(rows[i]))
      if (!idx.length) return say('Nothing to send.')
      for (const i of idx) { const r = rows[i]; if (!r.to || (r.to === 'other' && !isAddr(r.other))) return say(`Pair ${i + 1}: pick where it goes.`, true); if (!r.max && !(+r.sol > 0) && !tok().mint) return say(`Pair ${i + 1}: set an amount, or Max.`, true) }
      busy(true); $('tpGo').disabled = true; $('tpRetry').hidden = true
      idx.forEach((i) => (rows[i].st = 'go')); paint()
      try {
        const O = await ops(), all2 = pairsNow(), res = await O.transferPairs({ pairs: idx.map((i) => all2[i]), ...tok(), rpc: rpc() }, say)
        const sigs = []
        res.forEach((x, k) => { const r = rows[idx[k]]; r.st = x.ok ? 'ok' : 'bad'; r.bad = !x.ok; r.note = x.ok ? `sent ${x.sol ? solS(x.sol) + ' SOL' : ''}${x.tokens ? ' ' + fmtTok(x.tokens) + ' tokens' : ''}` : x.error; if (x.sig && x.ok) sigs.push(x.sig) })
        paint()
        const ok = res.filter((x) => x.ok).length, bad = res.length - ok
        log({ text: `Transfer pairs: ${ok} sent${bad ? `, ${bad} failed` : ''}`, sigs: [...new Set(sigs)] })
        if (bad) { $('tpRetry').hidden = false; $('tpRetry').textContent = `Retry ${bad} failed`; say(`${ok} of ${res.length} sent.`, true) } else { say(`All ${ok} sent.`); toast(`${ok} transfer${ok === 1 ? '' : 's'} sent`) }
        setTimeout(redraw, 1500)
      } catch (e) { idx.forEach((i) => rows[i].st === 'go' && (rows[i].st = '')); paint(); say(String(e.message || e), true) }
      busy(false); $('tpGo').disabled = false
    }
    $('tpGo').onclick = () => run((r) => r.st !== 'ok')
    $('tpRetry').onclick = () => run((r) => r.st === 'bad')
  }

  // ---- Gather / Burn: one coin across the ticked wallets
  function coinSheet(kind) {
    const ws = selected(); if (!ws.length) return
    const G = kind === 'gather'
    sheet(G ? 'Gather a coin' : 'Burn', G ? `Move one coin from the ${ws.length} ticked wallet${ws.length > 1 ? 's' : ''} into one wallet` : `Destroy a coin in the ${ws.length} ticked wallet${ws.length > 1 ? 's' : ''}: the supply goes down for good`, `
      <div class="wp-row">${coinField('ctMint')}${G ? `<label class="wp-f">Into${destSel('ctTo', sel)}<input class="in mono" id="ctAddr" placeholder="Solana address" hidden></label>` : '<span></span>'}</div>
      <div class="fw-row"><span class="wp-seg" id="ctMode" data-v="all"><button data-v="all" class="on" type="button">All of it</button><button data-v="pct" type="button">A share</button>${G ? '' : '<button data-v="amount" type="button">An amount each</button>'}</span><label class="fw-amt" id="ctValW" hidden><input class="in mono" id="ctVal" type="number" min="0" step="any" value="50"><span id="ctUnit">% of each</span></label>
        <label class="ct-chk" title="An emptied token account holds about 0.0008 SOL of rent: closing it sends that back to its wallet"><input type="checkbox" id="ctClose" checked> Close emptied token accounts</label></div>
      ${G ? '' : '<div class="wp-warn">Burned tokens are gone for good. Nobody can bring them back.</div>'}
      <div class="wp-list fw-list" id="ctList">${ws.map((w, i) => `<div class="wp-li fw-li ct-wl" data-i="${i}"><span>${esc(named(w))}</span><code>${short(w.publicKey)}</code><b>–</b>${statusDot('')}<small class="ct-note"></small></div>`).join('')}</div>
      <div class="wp-sum"><span id="ctInfo">Paste the coin's address.</span><b id="ctTot"></b></div>`,
      `<button class="btn ghost" data-x2 type="button">Close</button><button class="btn ghost" id="ctRetry" type="button" hidden>Retry failed</button><button class="btn acc${G ? '' : ' dz'}" id="ctGo" type="button">${G ? 'Gather' : 'Burn'}</button>`, true)
    segs(back); back.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    const st = ws.map(() => '')
    if (G) $('ctTo').onchange = () => { $('ctAddr').hidden = $('ctTo').value !== 'other'; later('ct', preview) }
    const args = async (dry) => ({ from: ws.map((w) => ({ secret: w.secretKey })), mint: $('ctMint').value.trim(), mode: $('ctMode').dataset.v, value: $('ctVal').value, close: $('ctClose').checked, rpc: rpc(), dryRun: dry, ...(G ? { to: dry && $('ctTo').value === 'phantom' && !me() ? null : await destOf('ctTo', 'ctAddr'), ...(byAddr($('ctTo').value) ? { payer: { secret: byAddr($('ctTo').value).secretKey } } : {}) } : {}) })
    const paintRow = (i, x, done) => {
      const r = $('ctList').querySelector(`[data-i="${i}"]`); if (!r) return
      r.className = 'wp-li fw-li ct-wl ' + st[i]; r.querySelector('b').textContent = x?.ok ? fmtTok(x.tokens) : '–'
      const n = r.querySelector('.ct-note'); n.classList.toggle('bad', !!x && !x.ok); n.textContent = !x ? '' : x.ok ? `${done ? (G ? 'moved' : 'burned') : G ? 'moves' : 'burns'} ${fmtTok(x.tokens)}${x.closed ? ' · closes its account' : ''}${x.payer ? ' · pays the fee ' + solS(x.fee) : ''}` : x.error
    }
    async function preview() {
      const mint = $('ctMint').value.trim(); if (!isAddr(mint)) return
      if (G && $('ctTo').value === 'other' && !isAddr($('ctAddr').value)) return
      try {
        const a = await args(true); if (G && !a.to) { $('ctInfo').textContent = 'Connect Phantom, or pick another wallet to gather into.'; return }
        const O = await ops(), res = await (G ? O.gather : O.burn)(a)
        res.forEach((x, i) => st[i] !== 'ok' && paintRow(i, x))
        const ok = res.filter((x) => x.ok), tot = ok.reduce((s, x) => s + x.tokens, 0), fee = ok.reduce((s, x) => s + (x.fee || 0), 0)
        $('ctTot').textContent = fmtTok(tot) + ' tokens'; $('ctInfo').textContent = `${ok.length} of ${res.length} wallets · network fee about ${solS(fee)} SOL`; say('')
      } catch (e) { say(String(e.message || e), true) }
    }
    $('ctMint').oninput = () => { const v = $('ctMint').value.trim(); $('ctMintL').textContent = ''; if (isAddr(v)) { coinLabel(v).then((t) => { if ($('ctMint')?.value.trim() === v) $('ctMintL').textContent = t }); later('ct', preview) } }
    if (G) $('ctAddr').oninput = () => later('ct', preview)
    $('ctMode').addEventListener('change', () => { const m = $('ctMode').dataset.v; $('ctValW').hidden = m === 'all'; $('ctUnit').textContent = m === 'pct' ? '% of each' : 'tokens each'; $('ctVal').value = m === 'pct' ? 50 : ''; later('ct', preview) })
    $('ctVal').oninput = () => later('ct', preview); $('ctClose').onchange = () => later('ct', preview, 50)
    async function run(idx) {
      const mint = $('ctMint').value.trim(); if (!isAddr(mint)) return say('Paste the coin\'s address first.', true)
      if (!idx.length) return say('Nothing to do.')
      if (!G && !(await (window.dzzAsk?.('Burn these tokens?', `${$('ctMintL').textContent || short(mint)} in ${idx.length} wallet${idx.length > 1 ? 's' : ''}. They are destroyed for good.`, 'Burn') ?? Promise.resolve(confirm('Burn these tokens?'))))) return
      let a; try { a = await args(false) } catch (e) { return say(String(e.message || e), true) }
      busy(true); $('ctGo').disabled = true; $('ctRetry').hidden = true; idx.forEach((i) => { st[i] = 'go'; paintRow(i, null) })
      try {
        const O = await ops(), res = await (G ? O.gather : O.burn)({ ...a, from: idx.map((i) => ({ secret: ws[i].secretKey })) }, say)
        const sigs = []; res.forEach((x, k) => { const i = idx[k]; st[i] = x.ok ? 'ok' : 'bad'; paintRow(i, x, true); if (x.ok && x.sig) sigs.push(x.sig) })
        const ok = res.filter((x) => x.ok), bad = res.length - ok.length, tot = ok.reduce((s, x) => s + x.tokens, 0)
        log({ text: `${G ? 'Gathered' : 'Burned'} ${fmtTok(tot)} ${$('ctMintL').textContent.split(' · ')[0] || short(mint)} from ${ok.length} wallet${ok.length === 1 ? '' : 's'}${G ? ' into ' + short(a.to) : ''}${bad ? ` (${bad} failed)` : ''}`, sigs: [...new Set(sigs)] })
        if (bad) { $('ctRetry').hidden = false; $('ctRetry').textContent = `Retry ${bad} failed`; say(`${ok.length} of ${res.length} done.`, true) } else { say(`Done: ${fmtTok(tot)} tokens ${G ? 'moved' : 'burned'}.`); toast(G ? 'Gathered' : 'Burned') }
        setTimeout(redraw, 1500)
      } catch (e) { idx.forEach((i) => st[i] === 'go' && (st[i] = '')); idx.forEach((i) => paintRow(i, null)); say(String(e.message || e), true) }
      busy(false); $('ctGo').disabled = false
    }
    $('ctGo').onclick = () => run(ws.map((_, i) => i).filter((i) => st[i] !== 'ok'))
    $('ctRetry').onclick = () => run(st.map((x, i) => (x === 'bad' ? i : -1)).filter((i) => i >= 0))
  }

  // ---- Lock: tokens kept on Jupiter Lock until a date
  const LK = 'dzz-locks'
  const locks = () => { try { return JSON.parse(localStorage.getItem(LK) || '[]') } catch { return [] } }
  const saveLock = (x) => { const l = locks(); l.unshift(x); try { localStorage.setItem(LK, JSON.stringify(l.slice(0, 200))) } catch {} }
  const dateTxt = (t) => new Date(t * 1000).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  function lockSheet() {
    const ws = selected(); if (!ws.length) return
    const dl = (d) => { const t = new Date(Date.now() + d * 864e5); t.setSeconds(0, 0); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
    sheet('Lock tokens', 'On Jupiter Lock: the tokens cannot move before the unlock date', `
      <div class="wp-row">${coinField('lkMint')}<label class="wp-f">Unlocks on<input class="in mono" id="lkAt" type="datetime-local" value="${dl(30)}"></label></div>
      <div class="fw-row"><span class="wp-seg" id="lkPre"><button data-v="7" type="button">7 days</button><button data-v="30" class="on" type="button">30 days</button><button data-v="90" type="button">90 days</button><button data-v="180" type="button">180 days</button><button data-v="365" type="button">1 year</button></span></div>
      <div class="fw-row"><span class="wp-seg" id="lkMode" data-v="all"><button data-v="all" class="on" type="button">All of it</button><button data-v="pct" type="button">A share</button><button data-v="amount" type="button">An amount each</button></span><label class="fw-amt" id="lkValW" hidden><input class="in mono" id="lkVal" type="number" min="0" step="any" value="50"><span id="lkUnit">% of each</span></label></div>
      <label class="wp-f">Unlocks to<select class="in" id="lkTo"><option value="">The same wallet</option><option value="other">Another address…</option></select><input class="in mono" id="lkAddr" placeholder="Solana address that can claim them" hidden></label>
      <div class="wp-warn">Nobody can cancel a lock or take the tokens out early, you included. After the date, the recipient claims them on lock.jup.ag. Each lock keeps about <span id="lkCost">0.002</span> SOL of rent.</div>
      <div class="wp-list fw-list" id="lkList">${ws.map((w, i) => `<div class="wp-li fw-li ct-wl" data-i="${i}"><span>${esc(named(w))}</span><code>${short(w.publicKey)}</code><b>–</b>${statusDot('')}<small class="ct-note"></small></div>`).join('')}</div>
      ${locks().length ? `<details class="ct-locks"><summary>Your locks (${locks().length})</summary>${locks().slice(0, 30).map((x) => `<div class="li"><span>${esc(x.coin || short(x.mint))}</span><span>${fmtTok(x.tokens)}</span><span>${x.unlockAt * 1000 > Date.now() ? 'unlocks ' : 'unlocked '}${dateTxt(x.unlockAt)}</span><a href="${esc(x.view)}" target="_blank" rel="noopener">View ↗</a></div>`).join('')}</details>` : ''}`,
      `<button class="btn ghost" data-x2 type="button">Close</button><button class="btn acc" id="lkGo" type="button">Lock</button>`, true)
    segs(back); back.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    const st = ws.map(() => '')
    const atS = () => Math.floor(new Date($('lkAt').value).getTime() / 1000)
    $('lkPre').addEventListener('change', () => { $('lkAt').value = dl(+$('lkPre').dataset.v); later('lk', preview, 50) })
    $('lkAt').oninput = () => { $('lkPre').querySelectorAll('button').forEach((b) => b.classList.remove('on')); later('lk', preview) }
    $('lkTo').onchange = () => { $('lkAddr').hidden = $('lkTo').value !== 'other' }
    $('lkMode').addEventListener('change', () => { const m = $('lkMode').dataset.v; $('lkValW').hidden = m === 'all'; $('lkUnit').textContent = m === 'pct' ? '% of each' : 'tokens each'; $('lkVal').value = m === 'pct' ? 50 : ''; later('lk', preview) })
    $('lkVal').oninput = () => later('lk', preview)
    const paintRow = (i, t, bad) => { const r = $('lkList').querySelector(`[data-i="${i}"]`); if (!r) return; r.className = 'wp-li fw-li ct-wl ' + st[i]; if (t.b != null) r.querySelector('b').textContent = t.b; const n = r.querySelector('.ct-note'); n.classList.toggle('bad', !!bad); n.innerHTML = t.n || '' }
    const base = () => ({ mint: $('lkMint').value.trim(), mode: $('lkMode').dataset.v, value: $('lkVal').value, unlockAt: atS(), recipient: $('lkTo').value === 'other' ? $('lkAddr').value.trim() : undefined, rpc: rpc() })
    async function preview() {
      if (!isAddr($('lkMint').value)) return
      const O = await ops()
      await Promise.all(ws.map(async (w, i) => { if (st[i] === 'ok') return; try { const p = await O.lock({ ...base(), from: { secret: w.secretKey }, dryRun: true }); $('lkCost').textContent = solS(p.cost); paintRow(i, { b: fmtTok(p.tokens), n: `locks ${fmtTok(p.tokens)} until ${dateTxt(p.unlockAt)}` }) } catch (e) { paintRow(i, { b: '–', n: esc(e.message) }, true) } }))
    }
    $('lkMint').oninput = () => { const v = $('lkMint').value.trim(); $('lkMintL').textContent = ''; if (isAddr(v)) { coinLabel(v).then((t) => { if ($('lkMint')?.value.trim() === v) $('lkMintL').textContent = t }); later('lk', preview) } }
    $('lkGo').onclick = async () => {
      if (!isAddr($('lkMint').value)) return say('Paste the coin\'s address first.', true)
      if (!(atS() > Date.now() / 1000 + 60)) return say('Pick an unlock date in the future.', true)
      if ($('lkTo').value === 'other' && !isAddr($('lkAddr').value)) return say('That is not a Solana address.', true)
      const idx = ws.map((_, i) => i).filter((i) => st[i] !== 'ok'); if (!idx.length) return
      if (!(await (window.dzzAsk?.('Lock these tokens?', `${$('lkMintL').textContent || 'This coin'} from ${idx.length} wallet${idx.length > 1 ? 's' : ''} until ${dateTxt(atS())}. Nobody can unlock them earlier.`, 'Lock') ?? Promise.resolve(confirm('Lock these tokens?'))))) return
      busy(true); $('lkGo').disabled = true
      const O = await ops(), coin = $('lkMintL').textContent.split(' · ')[0]; let ok = 0
      for (const i of idx) {
        st[i] = 'go'; paintRow(i, { n: 'locking…' })
        try {
          const r = await O.lock({ ...base(), from: { secret: ws[i].secretKey } })
          st[i] = 'ok'; ok++; paintRow(i, { b: fmtTok(r.tokens), n: `locked until ${dateTxt(r.unlockAt)} · <a href="${esc(r.view)}" target="_blank" rel="noopener">View the lock ↗</a>` })
          saveLock({ at: Date.now(), coin, mint: r.mint, tokens: r.tokens, unlockAt: r.unlockAt, escrow: r.escrow, view: r.view, wallet: r.from, sig: r.sig })
          log({ text: `Locked ${fmtTok(r.tokens)} ${coin || short(r.mint)} from ${named(ws[i])} until ${dateTxt(r.unlockAt)}`, sigs: [r.sig] })
        } catch (e) { st[i] = 'bad'; paintRow(i, { n: esc(String(e.message || e)) }, true) }
      }
      busy(false); $('lkGo').disabled = false; $('lkGo').textContent = ok === idx.length ? 'Done' : 'Retry failed'
      say(ok === idx.length ? `Locked in ${ok} wallet${ok === 1 ? '' : 's'}.` : `${ok} of ${idx.length} locked.`, ok !== idx.length)
      if (ok === idx.length) $('lkGo').onclick = () => (back.hidden = true)
    }
  }
  // the small Coin tools menu on the floating bar (fixed, so the bar's scroll does not clip it)
  function coinMenu(btn) {
    let m = $('wpCoinM'); if (m && !m.hidden) { m.hidden = true; return }
    if (!m) { m = document.createElement('div'); m.className = 'wp-menu'; m.id = 'wpCoinM'; m.style.position = 'fixed'; document.body.appendChild(m) }
    m.innerHTML = `<div class="k">The ticked wallets</div><button type="button" data-ct="gather">Gather a coin into one<i>move</i></button><button type="button" data-ct="burn">Burn a coin<i>destroy</i></button><button type="button" data-ct="lock">Lock a coin<i>until a date</i></button>`
    const r = btn.getBoundingClientRect(); m.hidden = false; m.style.left = Math.max(8, Math.min(innerWidth - 220, r.left)) + 'px'; m.style.top = 'auto'; m.style.bottom = (innerHeight - r.top + 8) + 'px'; m.style.right = 'auto'
  }

  // ---------------------------------------------------------------- wiring
  addEventListener('DOMContentLoaded', () => {
    const rows = $('wRows'); if (!rows) return
    new MutationObserver(() => { if (skip) { skip--; return } decorate(); bar() }).observe(rows, { childList: true })
    document.addEventListener('input', (e) => { if (e.target.id === 'wpQ') { view.q = e.target.value; decorate(); bar() } })
    // Shift-click on a row picks a range: keep the browser from selecting text on the way
    document.addEventListener('mousedown', (e) => { if (e.shiftKey && e.target.closest?.('#wRows .wl-r[data-pick]')) e.preventDefault() })
    document.addEventListener('click', (e) => {
      const t = e.target
      if (!t.closest?.('.wp-dd')) document.querySelectorAll('.wp-menu').forEach((x) => (x.hidden = true))
      const c = t.closest?.('input[data-sel]'); if (c) { pick(c.dataset.sel, c.checked, e.shiftKey); return }
      if (t.id === 'wpAll') { const on = t.checked; for (const a of shownAddrs()) on ? sel.add(a) : sel.delete(a); decorate(); bar(); return }
      // a click anywhere on a row (not on its buttons) ticks it
      const r = t.closest?.('#wRows .wl-r[data-pick]')
      if (r && !t.closest('button, a, input, label, [data-w], .wd')) { pick(r.dataset.a, !sel.has(r.dataset.a), e.shiftKey); return }
      if (t.closest?.('#wpClear')) { sel.clear(); lastA = null; decorate(); bar(); return }
      if (t.id === 'wpReset') { e.preventDefault(); view.q = ''; view.f = 'all'; group = ''; const q = $('wpQ'); if (q) q.value = ''; saveView(); decorate(); bar(); return }
      const f = t.closest?.('#wpF [data-f]'); if (f) { view.f = f.dataset.f; saveView(); decorate(); bar(); return }
      if (t.closest?.('#wpSortB')) return menu('wpSortM', sortMenu())
      if (t.closest?.('#wpSelB')) return menu('wpSelM', selMenu())
      const so = t.closest?.('[data-sort]'); if (so) { view.s = so.dataset.sort; saveView(); $('wpSortM').hidden = true; decorate(); bar(); return }
      const pk = t.closest?.('#wpSelM [data-pick], #wpSelM [data-pickg]'); if (pk) { $('wpSelM').hidden = true; pickSet(pk.dataset.pick, pk.dataset.pickg); return }
      const g = t.closest?.('#wpGroups [data-g]'); if (g) { group = g.dataset.g; decorate(); bar(); return }
      const ct = t.closest?.('#wpCoinM [data-ct]'); if (ct) { $('wpCoinM').hidden = true; return ct.dataset.ct === 'lock' ? lockSheet() : coinSheet(ct.dataset.ct) }
      if (!t.closest?.('#wpFloat [data-op=coin]') && $('wpCoinM')) $('wpCoinM').hidden = true
      const b = t.closest?.('#wpBar [data-op], #wpFloat [data-op]'); if (!b || b.disabled) return
      if (b.dataset.op === 'coin') return coinMenu(b)
      ;({ create, custom, import: importKeys, send: sendTo, collect: collectFrom, pairs: pairsSheet, tokens: tokensOf, group: toGroup, export: exportKeys, archive })[b.dataset.op]?.()
    })
    // keys on the Wallets page: / search, Ctrl+A tick every shown wallet, Esc clear
    document.addEventListener('keydown', (e) => {
      if (document.querySelector('.view[data-view="wallets"]')?.hidden !== false || (back && !back.hidden)) return
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable
      if (e.key === '/' && !typing) { e.preventDefault(); $('wpQ')?.focus(); return }
      if (e.key === 'Escape' && document.activeElement?.id === 'wpQ') { $('wpQ').value = ''; view.q = ''; $('wpQ').blur(); decorate(); bar(); return }
      if (typing) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); for (const a of shownAddrs()) sel.add(a); decorate(); bar() }
      else if (e.key === 'Escape' && sel.size) { sel.clear(); lastA = null; decorate(); bar() }
    })
    addEventListener('resize', placeFloat)
    addEventListener('hashchange', () => setTimeout(() => { decorate(); bar() }, 60))
    setTimeout(() => { decorate(); bar() }, 300)
  })
  window.DzzWalletGroups = { groups, inGroup: (g) => live().filter((w) => w.group === g).map((w) => w.publicKey) }
  window.DzzWalletTools = { pairs: pairsSheet, gather: () => coinSheet('gather'), burn: () => coinSheet('burn'), lock: lockSheet, locks }
})()
