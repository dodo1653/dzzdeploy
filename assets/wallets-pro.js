// dzz Wallets, the bulk side (BlockX-style portfolio tools on dzz's own wallets, kept in this browser):
//   select wallets (one or all) · groups (name a set, filter by it, Launch mode picks a group) · create many at once with a name
//   prefix · import keys in bulk · Send SOL to many (from Phantom or a dzz wallet; even or varied) · Collect from many back to
//   one · export keys · archive · Tokens: what each wallet holds, sell leftovers through Jupiter, close empty accounts for the rent
//   · a history of every bulk move.
// Uses the app page's own store and helpers: privGet / privSet, walL (DzzWallets), sol + connect (Phantom), DzzWalletsPage.draw.
// Transactions go through DzzOps (assets/walletops.js), signed in this page.
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const toast = (t, e) => window.dzzToast?.(t, e)
  const OPS_JS = '/assets/walletops.js?v=3'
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
.wp-seg button { border: 0; background: none; color: var(--t3); font: 500 12px var(--ui); padding: 5px 10px; border-radius: 6px; cursor: pointer; } .wp-seg button.on { background: var(--s3); color: var(--ink); }
.wp-list { max-height: 220px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; }
.wp-li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 6px 10px; border-top: 1px solid var(--line); font-size: 12.5px; } .wp-li:first-child { border-top: 0; }
.wp-li code { font: 400 11.5px var(--mono); color: var(--t3); } .wp-li b { font: 500 12px var(--mono); }
.wp-li.ok b { color: var(--up, #6fdc9c); } .wp-li.bad b { color: var(--bad); }
.wp-sum { display: flex; justify-content: space-between; font: 500 12.5px var(--ui); color: var(--t2); } .wp-sum b { color: var(--ink); font-family: var(--mono); }
.wp-f2 { display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--line); }
.wp-f2 .m { margin-right: auto; font-size: 12px; color: var(--t3); } .wp-f2 .m.err { color: var(--bad); }
.wp-warn { padding: 8px 10px; border-radius: 8px; background: rgba(242,196,109,.08); border: 1px solid rgba(242,196,109,.25); color: #f2c46d; font-size: 12px; line-height: 1.45; }
.wp-tok { display: grid; grid-template-columns: minmax(0, 1fr) 110px auto; gap: 10px; align-items: center; padding: 6px 10px; border-top: 1px solid var(--line); font-size: 12.5px; }
.wp-tok:first-child { border-top: 0; } .wp-tok .wn2 { font-weight: 600; } .wp-tok code { font: 400 11px var(--mono); color: var(--t3); } .wp-tok .amt { text-align: right; font: 500 12px var(--mono); }
.wp-tw { padding: 8px 10px; background: var(--s1); font: 600 12px var(--ui); display: flex; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid var(--line); }
.fw-top { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; } .fw-pre { display: flex; gap: 6px; } .fw-pre select { flex: 1; min-width: 0; }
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
      </div><div class="wp-g" id="wpGroups"></div>`)
      document.body.insertAdjacentHTML('beforeend', `<div class="wp-float" id="wpFloat" hidden role="toolbar" aria-label="Selected wallets">
        <span class="n"><b id="wpN">0</b>selected<small id="wpNs"></small></span><span class="dv"></span>
        <button type="button" data-op="send">${IC.send}Fund wallets</button><button type="button" data-op="collect">${IC.coll}Collect</button>
        <button type="button" data-op="tokens">${IC.tok}Tokens &amp; rent</button><button type="button" data-op="group">${IC.grp}Group</button>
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

  // create many at once: numbered names, an optional group; their keys download as a file right away
  function create() {
    const s = sheet('Create wallets', 'Fresh Solana wallets, kept in this browser.', `
      <div class="wp-row"><label class="wp-f">How many<input class="in mono" id="wpCount" type="number" min="1" max="50" value="5"></label><label class="wp-f">Name prefix (optional)<input class="in" id="wpPre" placeholder="e.g. Sniper → Sniper 1, Sniper 2"></label></div>
      <label class="wp-f">Group (optional)<input class="in" id="wpGrp" list="wpGrpL" placeholder="e.g. First block"><datalist id="wpGrpL">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
      <div class="wp-warn">Their keys exist only in this browser. A file with every new key downloads as they are made: keep it somewhere safe.</div>`,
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
        privSet(p); download(`dzz-wallets-${new Date().toISOString().slice(0, 10)}-${made.length}.txt`, await keysText(made))
        log({ text: `Created ${made.length} wallet${made.length > 1 ? 's' : ''}${g ? ' in ' + g : ''}` }); back.hidden = true; redraw(); toast(`${made.length} wallet${made.length > 1 ? 's' : ''} made · keys saved to a file`)
      } catch (e) { say(String(e.message || e), true) }
    }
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
        <label class="wp-f">Preset<span class="fw-pre"><select class="in" id="fwPre"><option value="">None</option>${presets().map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('')}</select><button class="btn sm ghost" id="fwSave" type="button" title="Save these settings as a preset">Save</button></span></label></div>
      <div class="fw-row"><span class="wp-seg" id="fwMode" data-v="total"><button data-v="total" class="on" type="button">Split a total</button><button data-v="each" type="button">Same each</button></span>
        <label class="fw-amt"><input class="in mono" id="wpEach" type="number" min="0" step="0.001" value="0.5"><span id="fwUnit">SOL in total</span></label></div>
      <div class="fw-row"><label class="fw-sl"><span>Variation <b id="fwVv">0%</b></span><input type="range" id="fwVary" min="0" max="60" step="5" value="0"></label><button class="btn sm ghost" id="fwShuffle" type="button" title="New random amounts">Shuffle</button>
        <label class="fw-sl"><span>Delay between wallets <b id="fwDv">none</b></span><input type="range" id="fwDelay" min="0" max="120" step="5" value="0"></label></div>
      <div class="wp-list fw-list" id="wpPrev"></div><div class="wp-sum"><span id="fwInfo"></span><b id="wpTot"></b></div>`,
      `<button class="btn ghost" data-x2 type="button">Close</button><button class="btn ghost" id="fwRetry" type="button" hidden>Retry failed</button><button class="btn acc" id="wpGo" type="button">Fund wallets</button>`, true)
    segs(s); s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    let amts = [], rnd = [], edited = new Set(), status = to.map(() => '')
    const roll = () => { rnd = to.map(() => Math.random() * 2 - 1); edited.clear() }
    const plan = () => {
      const mode = $('fwMode').dataset.v, v = +$('fwVary').value / 100, x = Math.max(0, +$('wpEach').value || 0), total = mode === 'total' ? x : x * to.length
      $('fwUnit').textContent = mode === 'total' ? 'SOL in total' : 'SOL each'; $('fwVv').textContent = v ? '±' + Math.round(v * 100) + '%' : 'even'
      const d = +$('fwDelay').value; $('fwDv').textContent = d ? d + ' s' : 'none, all at once'
      // the edited amounts stay; the rest share what is left, varied, so the whole still adds up
      const fixed = [...edited].reduce((a, i) => a + amts[i], 0), free = to.map((_, i) => i).filter((i) => !edited.has(i))
      const w = free.map((i) => 1 + v * rnd[i]), sum = w.reduce((a, b) => a + b, 0) || 1
      free.forEach((i, k) => (amts[i] = Math.max(0, Math.round((((total - fixed) * w[k]) / sum) * 1e6) / 1e6)))
      $('wpPrev').innerHTML = to.map((w, i) => `<div class="wp-li fw-li ${status[i]}"><span>${esc(named(w))}</span><code>${short(w.publicKey)}</code><input class="mono" data-i="${i}" type="number" min="0" step="0.001" value="${amts[i].toFixed(4)}"${edited.has(i) ? ' data-ed' : ''}><i title="${status[i] || 'waiting'}"></i></div>`).join('')
      const t = amts.reduce((a, b) => a + b, 0), txs = d ? to.length : Math.ceil(to.length / 18)
      $('wpTot').textContent = t.toFixed(4) + ' SOL'
      $('fwInfo').textContent = `${txs} transaction${txs > 1 ? 's' : ''} · network fee about ${(txs * 0.000015).toFixed(5)} SOL${d ? ` · takes about ${Math.round((to.length - 1) * d / 60 * 10) / 10} min` : ''}`
    }
    roll(); plan()
    $('wpEach').oninput = () => { edited.clear(); plan() }; $('fwVary').oninput = plan; $('fwDelay').oninput = plan
    $('fwMode').addEventListener('change', () => { edited.clear(); plan() }); $('fwShuffle').onclick = () => { roll(); plan() }
    $('wpPrev').addEventListener('input', (e) => { const i = +e.target.dataset.i; if (isNaN(i)) return; amts[i] = Math.max(0, +e.target.value || 0); edited.add(i); const t = amts.reduce((a, b) => a + b, 0); $('wpTot').textContent = t.toFixed(4) + ' SOL'; e.target.dataset.ed = '' })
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
    const paintStatus = () => $('wpPrev').querySelectorAll('.fw-li').forEach((r, i) => { r.className = 'wp-li fw-li ' + status[i]; r.querySelector('i').title = status[i] || 'waiting' })
    async function run(idx) {
      const f = $('wpFrom').value, d = +$('fwDelay').value; busy(true); $('wpGo').disabled = true; $('fwRetry').hidden = true
      try {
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
      } catch (e) { idx.forEach((i) => status[i] === 'go' && (status[i] = '')); paintStatus(); say(/User rejected/i.test(e.message) ? 'Cancelled in the wallet; nothing was sent.' : String(e.message || e), true) }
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
      <div class="wp-row"><label class="wp-f">How much<span class="wp-seg" id="wpMode" data-v="all"><button data-v="all" class="on" type="button">Everything</button><button data-v="reserve" type="button">Max with reserve</button><button data-v="pct" type="button">A share</button><button data-v="sol" type="button">SOL each</button></span></label><label class="wp-f" id="wpValW" hidden>Amount<input class="in mono" id="wpVal" type="number" min="0" step="0.01" value="50"></label></div>
      <div class="wp-list" id="wpPrev">${from.map((w) => `<div class="wp-li" data-r="${w.publicKey}"><span>${esc(named(w))}</span><code>${short(w.publicKey)}</code><b>…</b></div>`).join('')}</div>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Collect</button>`)
    segs(s); s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    $('wpTo').onchange = () => ($('wpAddr').hidden = $('wpTo').value !== 'other')
    $('wpMode').addEventListener('change', () => { const m = $('wpMode').dataset.v; $('wpValW').hidden = m === 'all'; $('wpVal').value = m === 'pct' ? 50 : m === 'reserve' ? 0.002 : 0.01; const l = $('wpValW').querySelector('span, b, em'); if (l) l.textContent = m === 'reserve' ? 'SOL left in each' : m === 'pct' ? '% of each' : 'SOL from each' })
    ops().then((O) => O.balances(from.map((w) => w.publicKey), rpc())).then((b) => from.forEach((w) => { const el = back.querySelector(`[data-r="${w.publicKey}"] b`); if (el) el.textContent = (b[w.publicKey] || 0).toFixed(4) })).catch(() => {})
    $('wpGo').onclick = async () => {
      let to = $('wpTo').value
      try { if (to === 'phantom') { if (!me()) await connect(); to = me() } else if (to === 'other') { to = $('wpAddr').value.trim(); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(to)) return say('That is not a Solana address.', true) } } catch (e) { return say(String(e.message || e), true) }
      busy(true); $('wpGo').disabled = true
      try {
        const O = await ops(), r = await O.collect({ from: from.map((w) => ({ secret: w.secretKey })), to, mode: $('wpMode').dataset.v, value: +$('wpVal').value || 0, rpc: rpc() }, say)
        r.forEach((x, i) => { const el = back.querySelector(`[data-r="${from[i].publicKey}"]`); if (el) { el.className = 'wp-li ' + (x.ok ? 'ok' : 'bad'); el.querySelector('b').textContent = x.ok ? '−' + x.sol.toFixed(4) : 'skipped' } })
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
      const b = t.closest?.('#wpBar [data-op], #wpFloat [data-op]'); if (!b || b.disabled) return
      ;({ create, import: importKeys, send: sendTo, collect: collectFrom, tokens: tokensOf, group: toGroup, export: exportKeys, archive })[b.dataset.op]?.()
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
})()
