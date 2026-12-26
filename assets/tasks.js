// dzz Tasks (BlockX's launch tasks, on your own wallets): set them on a launch before it goes, they run from the moment the coin
// is live while this tab stays open. pump.fun coins on their curve, SOL-paired or paired with a token (USDC, HYPE, ...): every
// amount is then in that token. Trades go through window.DzzTrade when it is there (the venue router), else PumpLaunch.
//   Sniper           the wallets of a group buy together, aimed at a block: Block 0 = inside the launch bundle itself (Meteora too), Block 1 / 2 /
//                    3 = that many slots after the launch's slot (built and signed before the launch, sent as the slot comes up).
//                    A delay (ms, random in a range) between tries, retries, stop if outside buyers get in first.
//   Buy task         (up to 3, each with its own settings and keys) the wallets of a group buy one after another: a range for all
//                    or an amount per wallet, in list order / random / largest first, from N seconds after live (or on its key),
//                    a wait between buys, rounds, a budget, stop (or pause) at a market cap or at X SOL from outside buyers.
//   Stop buying      once outside buyers have put X SOL in, Blocks / Spread buys still to come and the Buy tasks stop
//   Sell dev wallet  N ms after live (default 1000) or once the market cap reaches $X: sells P % of the dev wallet (a dzz wallet)
//   Dump at          once outside buyers have put X SOL in: every launch wallet sells all, tasks stop
//   Counter-sell     each outside buy sells P % of its value back, largest holder first: from $X market cap, paused below $Y,
//                    buys from Z SOL up, starting right away, after X SOL from outside, or after N seconds
// CTO: watch someone else's dev wallet for an hour: the moment it creates a pump.fun coin, the tasks start on that coin.
// The card lists every task on one line (name, its settings in a few words, on / off, Edit); Edit opens a small sheet with the
// fields. DzzTasks.mountStatus(el) draws the running tasks (one line each, Pause / Stop / Edit, Dump all / Dev sell) anywhere.
// "Outside" = SOL in the curve that your own wallets did not put there, since the tasks started (every buy / sell through the kit
// is counted once). Settings live with the draft (localStorage dzz-tasks).
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const KEY = 'dzz-tasks', MAXBUY = 3
  const BUYDEF = { on: false, group: '', mode: 'range', each: 0.1, max: 0, amts: {}, order: 'list', start: 'auto', delay: 0, gapMin: 2, gapMax: 5, rounds: 1, budget: 1, stopK: 0, stopOut: 0, onStop: 'cancel' }
  const DEF = {
    dev: { on: false, when: 'time', ms: 1000, mcK: 20, pct: 100 }, dump: { on: false, sol: 5 },
    counter: { on: false, pct: 50, fromK: 0, pauseK: 0, min: 0.1, auto: 'now', autoSol: 1, autoSecs: 30 }, stopBuy: { on: false, sol: 3 },
    buy: BUYDEF, buyX: [], snipe: { on: false, group: '', mode: 'range', each: 0.2, max: 0, amts: {}, block: 1, gapMin: 300, gapMax: 600, retries: 2, stopOut: 0 },
  }
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
  const draftId = () => { try { return localStorage.getItem('dzz-launch-active') || '_' } catch { return '_' } }
  const clone = (o) => JSON.parse(JSON.stringify(o))
  const cfg = () => {
    const a = all()[draftId()] || {}, m = (k) => ({ ...DEF[k], ...a[k] })
    const dev = m('dev'); if (a.dev && a.dev.ms == null && a.dev.secs != null) dev.ms = Math.round(+a.dev.secs * 1000)   // older drafts: seconds
    return clone({ dev, dump: m('dump'), counter: m('counter'), stopBuy: m('stopBuy'), buy: m('buy'), snipe: m('snipe'), buyX: (Array.isArray(a.buyX) ? a.buyX : []).slice(0, MAXBUY - 1).map((x) => ({ ...BUYDEF, ...x })) })
  }
  const setCfg = (c) => { const a = all(); a[draftId()] = c; try { localStorage.setItem(KEY, JSON.stringify(a)) } catch {} }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const rnd = (lo, hi) => { lo = Math.max(0, +lo || 0); hi = +hi > lo ? +hi : lo; return lo + Math.random() * (hi - lo) }
  const r4 = (x) => Math.round(x * 1e4) / 1e4
  // every task trade: the lowest Jito tip that lands (the kit reads the live tip floor), 20 % slippage on buys, 30 % on sells
  const sp = () => ({ slippage: 20 })
  try { localStorage.removeItem('dzz-task-speed') } catch {}
  const usd = () => window.dzzSolUsd || (typeof solUsd === 'number' && solUsd) || 0
  // the router for trades and reads: DzzTrade (pump.fun + Meteora, same interface) when it is loaded, else the pump.fun kit
  const TR = () => { hookAll(); return window.DzzTrade || window.PumpLaunch }
  // the unit amounts are in: the running coin's pair, else the draft's pair
  const unit = () => {
    if (R?.unit) return R.unit
    const p = typeof pair !== 'undefined' ? pair : 'SOL'
    return p === 'HYPE' ? 'HYPE' : p === 'TOKEN' ? ((typeof tokenPick !== 'undefined' && tokenPick?.symbol) || 'token') : p === 'COIN' ? 'quote' : 'SOL'
  }
  // a pair token's USD price (stablecoins are 1), for market caps in $ on token-paired coins
  const STABLE = new Set(['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']), QP = {}
  function quoteUsd(mint) {
    if (STABLE.has(mint)) return 1
    const q = QP[mint] || (QP[mint] = { p: 0, at: 0 })
    if (Date.now() - q.at > 60e3) { q.at = Date.now(); fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${mint}`).then((r) => r.json()).then((j) => { q.p = +j?.[0]?.usdPrice || q.p }).catch(() => {}) }
    return q.p
  }
  // Meteora's curveState gives mcSol already in SOL (converted at Jupiter's rate) on every pair; pump.fun token pairs give it in the
  // pair's units. Pricing Meteora's SOL figure at ZEC's dollar price read market caps ~12x high and tripped $K marks at launch (2026-12-23)
  const mcK = (s) => { if (s?.mcSol == null) return null; const p = s.sol === false && !/^meteora/.test(s.venue || '') ? quoteUsd(s.quoteMint) : usd(); return p ? (s.mcSol * p) / 1000 : null }

  // ---------------------------------------------------------------- styles
  const stEl = document.createElement('style')
  stEl.textContent = `
/* Tasks card (user 2026-12-21: no scrolling like crazy): one line per task, like BlockX's Tasks panel; the fields open in a sheet */
#tkCard { font-family: var(--ui); container-type: inline-size; }
.view[data-view="launch"] #tkCard { padding: 12px 14px; } .view[data-view="launch"] #tkCard .card-h { margin-bottom: 8px; gap: 8px; }
#tkCard .card-h .sub { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } #tkCard .card-h .end { flex: none; display: flex; gap: 6px; }
#tkCard .card-h .btn.on { border-color: rgba(var(--acc-rgb), .45); color: var(--ink); }
.tk-card { display: grid; gap: 6px; }
.tk-list { display: grid; gap: 3px; }
@container (min-width: 720px) { .tk-list { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-flow: column; grid-template-rows: repeat(var(--tk-rows, 3), auto); column-gap: 8px; } }
.tk-l { display: flex; align-items: center; gap: 9px; height: 30px; padding: 0 8px 0 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--s1); cursor: pointer; transition: border-color .18s, background .18s; min-width: 0; }
.tk-l:hover { border-color: var(--line2, #2a2c31); background: var(--s2, #151619); }
.tk-l .tk-ic { width: 15px; height: 15px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; color: var(--t3); transition: color .18s; }
.tk-l.on .tk-ic { color: var(--acc); }
.tk-l b { flex: none; font: 500 13px/18px var(--ui); color: var(--t2, #c8ccce); white-space: nowrap; } .tk-l.on b { color: var(--ink); }
.tk-l small { flex: 1; min-width: 0; font: 400 12px/18px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-l small .n, .tk-sh small .n { font-variant-numeric: tabular-nums; color: var(--t2, #c8ccce); }
.tk-l:not(.on) small { opacity: .62; }
.tk-e { all: unset; flex: none; width: 24px; height: 24px; border-radius: 6px; display: grid; place-items: center; color: var(--t3); cursor: pointer; opacity: .45; transition: opacity .15s, background .15s, color .15s; }
.tk-e svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linejoin: round; }
.tk-l:hover .tk-e { opacity: 1; } .tk-e:hover, .tk-e:focus-visible { opacity: 1; background: var(--s3, #1f2024); color: var(--ink); }
.tk-sw { position: relative; width: 28px; height: 16px; flex: none; cursor: pointer; }
.tk-sw input { position: absolute; inset: -4px; width: calc(100% + 8px); height: calc(100% + 8px); margin: 0; opacity: 0; cursor: pointer; z-index: 1; }
.tk-sw i { position: absolute; inset: 0; border-radius: 999px; background: #26272b; box-shadow: inset 0 0 0 1px rgba(255,255,255,.06); transition: background .2s; }
.tk-sw i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 12px; height: 12px; border-radius: 50%; background: #8d9396; box-shadow: 0 1px 2px rgba(0,0,0,.4); transition: transform .2s cubic-bezier(.2,.8,.2,1), background .2s; }
.tk-sw input:checked + i { background: var(--acc); box-shadow: none; } .tk-sw input:checked + i::after { transform: translateX(12px); background: #fff; }
.tk-sw input:focus-visible + i { box-shadow: 0 0 0 2px rgba(var(--acc-rgb), .5); }
.tk-wl { display: flex; align-items: center; gap: 8px; min-height: 32px; padding: 0 6px 0 9px; border-radius: 8px; border: 1px solid var(--line); background: var(--s1); flex-wrap: wrap; }
.tk-wl > b { font: 500 13px/18px var(--ui); color: var(--ink); } .tk-wl > small { flex: 1; min-width: 0; font: 400 12px/18px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-runs { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 6px; } .tk-runs[hidden] { display: none; }
.tk-run { display: flex; gap: 6px; align-items: center; }
.tk-run input { flex: 1; min-width: 0; height: 30px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); color: var(--ink); font: 400 12.5px/18px var(--ui); outline: 0; box-sizing: border-box; }
.tk-run input:focus { border-color: rgba(var(--acc-rgb), .6); } .tk-run input::placeholder { color: var(--t3); opacity: .7; }
.tk-run .btn { height: 30px; min-width: 60px; justify-content: center; }
/* the running view: one line each */
.tk-stat { display: grid; gap: 4px; } .tk-stat:empty { display: none; }
.tk-sl { display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 6px 0 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--s1); font: 400 12.5px/18px var(--ui); color: var(--t2); min-width: 0; }
.tk-sl.live { background: rgba(var(--acc-rgb), .07); border-color: rgba(var(--acc-rgb), .3); }
.tk-sl > i { width: 7px; height: 7px; flex: none; border-radius: 50%; background: var(--t3); } .tk-sl.live > i, .tk-sl.go > i { background: var(--acc); animation: blink 1s infinite; }
.tk-sl .tx { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-sl b { font-weight: 500; font-variant-numeric: tabular-nums; color: var(--ink); }
.tk-sl .btn { height: 24px; padding: 0 9px; font-size: 12px; flex: none; } .tk-sl .btn[hidden] { display: none !important; }
.tk-log { max-height: 72px; overflow: auto; font: 400 12px/18px var(--ui); font-variant-numeric: tabular-nums; color: var(--t3); } .tk-log:empty { display: none; }
.tk-log div b { color: var(--t2); font-weight: 500; margin-right: 4px; } .tk-log a { color: var(--t3); }
/* the sheet: a task's fields */
.tk-sheet { position: fixed; z-index: 96; width: min(480px, calc(100vw - 16px)); max-height: calc(100vh - 16px); overflow: auto; border-radius: 12px; border: 1px solid #222327; background: #111113; box-shadow: 0 28px 80px -20px #000, 0 0 0 1px rgba(0,0,0,.4); font-family: var(--ui); opacity: 0; transform: translateY(6px) scale(.985); transform-origin: top left; transition: opacity .14s ease, transform .18s cubic-bezier(.2,.8,.2,1); }
.tk-sheet.in { opacity: 1; transform: none; } .tk-sheet[hidden] { display: none; }
.tk-sh { display: flex; align-items: center; gap: 11px; padding: 12px 14px; border-bottom: 1px solid #1f2024; }
.tk-sh .tk-ic { width: 18px; height: 18px; flex: none; fill: none; stroke: var(--acc); stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.tk-st { flex: 1; min-width: 0; } .tk-st b { display: block; font: 600 14px/19px var(--ui); color: #f0f5f5; }
.tk-st small { display: block; font: 400 12px/16px var(--ui); color: #7d8487; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-grp { padding: 11px 14px 12px; } .tk-grp + .tk-grp { border-top: 1px solid #1c1d20; }
.tk-grp h5 { margin: 0 0 8px; font: 500 10.5px/14px var(--ui); letter-spacing: .7px; text-transform: uppercase; color: #6b7275; }
.tk-sb { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px 8px; }
.tk-f { display: grid; gap: 4px; min-width: 0; align-content: start; } .tk-f.wide { grid-column: span 2; } .tk-f.full { grid-column: 1 / -1; }
.tk-f .l { font: 400 11.5px/14px var(--ui); color: #8a9093; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-in { display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border-radius: 8px; border: 1px solid #222327; background: #0a0a0b; box-sizing: border-box; min-width: 0; transition: border-color .15s; }
.tk-in:hover { border-color: #2c2e33; } .tk-in:focus-within, .tk-f select:focus { border-color: rgba(var(--acc-rgb), .6); }
.tk-in input { flex: 1; min-width: 0; width: 100%; height: 100%; padding: 0; border: 0; outline: 0; background: none; color: #f0f5f5; font: 400 13px/18px var(--ui); font-variant-numeric: tabular-nums; -moz-appearance: textfield; }
.tk-in input::-webkit-inner-spin-button, .tk-in input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.tk-in input::placeholder { color: #5d6467; }
.tk-in em { flex: none; min-width: 22px; text-align: right; font: 400 11.5px/14px var(--ui); font-style: normal; color: #6b7275; }
.tk-pair { display: flex; align-items: center; gap: 6px; } .tk-pair .tk-in { flex: 1; } .tk-pair > i { font: 400 11.5px/14px var(--ui); font-style: normal; color: #6b7275; }
.tk-f select { width: 100%; height: 32px; padding: 0 9px; border-radius: 8px; border: 1px solid #222327; background: #151517; color: #f0f5f5; font: 400 13px/18px var(--ui); outline: 0; box-sizing: border-box; color-scheme: dark; cursor: pointer; }
.tk-wa { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px 18px; max-height: 140px; overflow: auto; padding: 1px 0; }
.tk-wa label { display: flex; align-items: center; gap: 8px; min-width: 0; } .tk-wa label span:first-child { flex: 1; min-width: 0; font: 400 12.5px/16px var(--ui); color: #c8ccce; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-wa .tk-in { width: 82px; height: 28px; flex: none; padding: 0 8px; }
.tk-note { margin: 8px 0 0; font: 400 11.5px/16px var(--ui); color: #6b7275; }
.tk-sf { position: sticky; bottom: 0; display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-top: 1px solid #1f2024; background: #111113; }
.tk-sf .sp { flex: 1; } .tk-sf .btn { height: 32px; padding: 0 16px; border-radius: 8px; } .tk-sf .btn.acc { min-width: 76px; justify-content: center; font-weight: 600; }
.tk-sf .bad:hover { color: var(--bad, #f26d7e); } .tk-saved { font: 400 11.5px var(--ui); color: #5d6467; }
.view[data-view="launch"] .lx-main { padding-bottom: 48px !important; }
`
  document.head.appendChild(stEl)

  // ---------------------------------------------------------------- wallets of a group
  const groupOpts = (cur) => { const g = window.DzzWalletGroups?.groups() || []; return `<option value="">pick a group</option>` + g.map((x) => `<option value="${esc(x)}"${x === cur ? ' selected' : ''}>${esc(x)} · ${window.DzzWalletGroups.inGroup(x).length}</option>`).join('') }
  // the wallet that launches never buys through a task: a buy from it shows as a dev buy nobody asked for (2026-12-24, the owner's
  // $REVIVED: the Buy task's group held the launch wallet). The only dev buy is the one typed in the launch card.
  const launchPk = () => { try { return window.DzzTst?.wallet?.()?.address || '' } catch { return '' } }
  // [{ pk, name, secret }] in the Wallets page's order, wallets with a key in this browser only, without the launch wallet (skip)
  const groupWallets = (g, skip = launchPk()) => { if (!g) return []; const want = new Set(window.DzzWalletGroups?.inGroup(g) || []); return ((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => want.has(w.publicKey) && w.secretKey && !w.archived && w.publicKey !== skip).map((w) => ({ pk: w.publicKey, name: w.name || w.publicKey.slice(0, 4) + '…' + w.publicKey.slice(-4), secret: w.secretKey })) }
  const amountOf = (t, pk) => (t.mode === 'wallet' ? Math.max(0, +t.amts?.[pk] || 0) : rnd(t.each, t.max))

  // ---------------------------------------------------------------- one line per task, in plain words
  const taskAt = (c, key) => (key.startsWith('buyX.') ? c.buyX[+key.split('.')[1]] : c[key])
  const buyKeys = (c) => ['buy', ...c.buyX.map((_, i) => 'buyX.' + i)]
  const buyName = (key) => (key === 'buy' ? 'Buy task' : 'Buy task ' + (+key.split('.')[1] + 2))
  const NAMES = { snipe: 'Sniper', stopBuy: 'Stop buying', dev: 'Sell dev', dump: 'Dump', counter: 'Counter-sell' }
  const nameOf = (key) => NAMES[key] || buyName(key)
  // a small mark per task (16 px line icons, the app's stroke style)
  const ICO = {
    snipe: '<circle cx="12" cy="12" r="7"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
    buy: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8M8 12h8"/>',
    stopBuy: '<path d="M8.6 3.5h6.8l5.1 5.1v6.8l-5.1 5.1H8.6l-5.1-5.1V8.6z"/><path d="M8.5 12h7"/>',
    dev: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1.2-3.6 4-5.3 7-5.3s5.8 1.7 7 5.3"/>',
    dump: '<path d="M7 5l5 5 5-5M7 12l5 5 5-5"/>',
    counter: '<path d="M5 8h13l-3.5-3.5M19 16H6l3.5 3.5"/>',
  }
  const icon = (key) => `<svg class="tk-ic" viewBox="0 0 24 24" aria-hidden="true">${ICO[key] || ICO.buy}</svg>`
  // the summary with its figures set apart (tabular, a step brighter)
  const hl = (t) => esc(t).replace(/(\$?\d[\d.,]*K?(?:[–-]\d[\d.,]*K?)?(?: ?(?:ms|s|%)(?![a-z]))?)/g, '<span class="n">$1</span>')
  const amtWords = (t, u) => {
    if (t.mode === 'wallet') { const ws = groupWallets(t.group), tot = ws.reduce((a, w) => a + Math.max(0, +t.amts?.[w.pk] || 0), 0); return `own amount per wallet, ${r4(tot)} ${u}` }
    return +t.max > +t.each ? `${+t.each}–${+t.max} ${u}` : `${+t.each} ${u} each`
  }
  const grp = (t) => (t.group ? `${t.group} · ${groupWallets(t.group).length}` : 'no group yet')
  function summary(key, c) {
    const t = taskAt(c, key), u = unit()
    if (key === 'snipe') return `${grp(t)} · ${amtWords(t, u)} · ${+t.block === 0 ? 'in the launch bundle' : 'block ' + t.block} · ${t.retries} retr${t.retries == 1 ? 'y' : 'ies'}${t.stopOut ? ` · stops at ${t.stopOut} ${u} outside` : ''}`
    if (key === 'stopBuy') return `when outside buyers put in ${t.sol} ${u}`
    if (key === 'dev') return `${t.pct}% ${t.when === 'time' ? `${t.ms} ms after live` : `at $${t.mcK}K market cap`}`
    if (key === 'dump') return `everything once outside buyers put in ${t.sol} ${u}`
    if (key === 'counter') return `${t.pct}% back of buys from ${t.min} ${u}${t.fromK ? ` · from $${t.fromK}K` : ''}${t.pauseK ? ` · paused under $${t.pauseK}K` : ''}${t.auto === 'sol' ? ` · after ${t.autoSol} ${u} outside` : t.auto === 'secs' ? ` · after ${t.autoSecs}s` : ''}`
    const ord = { random: ' · random order', largest: ' · largest first' }[t.order] || ''
    const st = t.start === 'key' ? 'on its key' : +t.delay ? `${t.delay}s after live` : 'at live'
    const stop = [t.stopK ? `$${t.stopK}K` : '', t.stopOut ? `${t.stopOut} ${u} outside` : ''].filter(Boolean).join(' / ')
    return `${grp(t)} · ${amtWords(t, u)} · ${t.gapMin}–${t.gapMax}s apart${+t.rounds > 1 ? ` · ${t.rounds} rounds` : ''}${ord} · starts ${st}${stop ? ` · ${t.onStop === 'pause' ? 'pauses' : 'stops'} at ${stop}` : ''}`
  }

  // ---------------------------------------------------------------- the card
  let card = null, wlOpen = false
  function cardHtml() {
    const c = cfg(), sw = (k, on) => `<label class="tk-sw" title="On / off"><input type="checkbox" data-t="${k}.on"${on ? ' checked' : ''}><i></i></label>`
    const line = (k) => { const t = taskAt(c, k), s = summary(k, c); return `<div class="tk-l${t.on ? ' on' : ''}" data-edit="${k}" title="${esc(s)}">${icon(k.startsWith('buyX') ? 'buy' : k)}<b>${nameOf(k)}</b><small>${hl(s)}</small><button type="button" class="tk-e" data-edit="${k}" aria-label="Edit ${nameOf(k)}"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>${sw(k, t.on)}</div>` }
    const buys = buyKeys(c), left = ['snipe', ...buys, 'stopBuy'], right = ['dev', 'dump', 'counter']
    // "+ Buy task" and "Without launching" sit in the header: the list is all the card holds
    return `<div class="card-h"><h3>Tasks</h3><span class="sub">from the moment the coin is live, while this tab is open</span><span class="end">${buys.length < MAXBUY ? `<button type="button" class="btn sm ghost" id="tkAddBuy" title="Another Buy task, with its own wallets, settings and keys">+ Buy task</button>` : ''}<button type="button" class="btn sm ghost${wlOpen ? ' on' : ''}" id="tkWlT" title="Run the tasks on a coin that is already live, or on the next coin a dev wallet makes (CTO)">Without launching</button><button class="btn sm" id="tkDump" type="button" hidden>Dump all</button></span></div>
      <div class="tk-card">
        <div class="tk-stat" id="tkStat"></div>
        <div class="tk-list" style="--tk-rows:${Math.max(left.length, right.length)}">${left.map(line).join('')}${right.map(line).join('')}</div>
        <div class="tk-runs" id="tkWl"${wlOpen ? '' : ' hidden'}><div class="tk-run"><input id="tkCa" placeholder="Live coin address: run the tasks on it now" spellcheck="false" autocomplete="off"><button class="btn sm" id="tkGo" type="button">Start</button></div>
          <div class="tk-run"><input id="tkCto" placeholder="Dev wallet: its next coin (CTO, watched 1 hour)" spellcheck="false" autocomplete="off"><button class="btn sm" id="tkWatch" type="button">Watch</button></div></div>
        <div class="tk-log" id="tkLog"></div>
      </div>`
  }
  // the fields of one task, in the sheet
  function fieldsHtml(key, c) {
    const t = taskAt(c, key), u = unit(), p = (f) => `${key}.${f}`
    const inp = (f, v, un = '', ph = '') => `<span class="tk-in"><input type="number" step="any" min="0" data-t="${p(f)}" value="${v ?? ''}"${ph ? ` placeholder="${ph}"` : ''}>${un ? `<em>${un}</em>` : ''}</span>`
    const fld = (label, inner, cls = '') => `<label class="tk-f${cls ? ' ' + cls : ''}"><span class="l">${label}</span>${inner}</label>`
    const pairF = (a, b, un) => `<span class="tk-pair">${inp(a, t[a], un)}<i>to</i>${inp(b, t[b] || '', un, 'same')}</span>`
    const sel = (f, opts) => `<select data-t="${p(f)}">${opts.map(([v, x]) => `<option value="${v}"${String(t[f]) === String(v) ? ' selected' : ''}>${x}</option>`).join('')}</select>`
    const amounts = (each) => {
      const out = [fld('Wallets', `<select data-t="${p('group')}">${groupOpts(t.group)}</select>`), fld('Amounts', sel('mode', [['range', 'One range'], ['wallet', 'Per wallet']]))]
      if (t.mode === 'wallet') {
        const ws = groupWallets(t.group), tot = ws.reduce((a, w) => a + Math.max(0, +t.amts?.[w.pk] || 0), 0)
        out.push(`<div class="tk-f full"><span class="l">${ws.length ? `${u} per wallet · ${ws.length} wallets · total ${r4(tot)} ${u} · empty = skipped` : 'Pick a group first'}</span>${ws.length ? `<div class="tk-wa">${ws.map((w) => `<label title="${esc(w.pk)}"><span>${esc(w.name)}</span><span class="tk-in"><input type="number" step="any" min="0" data-t="${p('amts.' + w.pk)}" value="${t.amts?.[w.pk] ?? ''}" placeholder="0"></span></label>`).join('')}</div>` : ''}</div>`)
      } else out.push(fld(each, pairF('each', 'max', ''), 'wide'))
      return out.join('')
    }
    const grp = (title, inner, note) => `<section class="tk-grp"><h5>${title}</h5><div class="tk-sb">${inner}</div>${note ? `<p class="tk-note">${note}</p>` : ''}</section>`
    if (key === 'snipe') return grp('Wallets', amounts(`${u} each`))
      + grp('Aim', fld('Target block', sel('block', [[0, 'Block 0 · in the launch bundle'], [1, 'Block 1 · the slot after'], [2, 'Block 2'], [3, 'Block 3']]), 'wide') + fld('Retries', inp('retries', t.retries))
        + fld('Delay between tries', pairF('gapMin', 'gapMax', 'ms'), 'wide') + fld('Stop if outside buys reach', inp('stopOut', t.stopOut || '', u, 'off')),
        'Block 0 puts these wallets in the launch bundle itself, so nobody can buy before them (a launch from this page; up to 24 wallets on pump.fun, 4 to 8 on Meteora, any pair). Block 1–3 aims at that many slots after the launch. On a coin that is already live it buys right away.')
    if (key === 'stopBuy') return grp('When', fld('Outside buyers put in', inp('sol', t.sol, u), 'wide'), 'Launch buys still to come (Blocks / Spread) and the Buy tasks stop there.')
    if (key === 'dev') return grp('When', fld('Trigger', sel('when', [['time', 'After a time'], ['mc', 'At a market cap']]))
      + (t.when === 'time' ? fld('After', inp('ms', t.ms, 'ms')) : fld('At market cap', inp('mcK', t.mcK, '$K'))) + fld('Sell', inp('pct', t.pct, '%')),
      "A dzz wallet only: Phantom can't sign by itself. Counted from the moment the coin is in a block.")
    if (key === 'dump') return grp('When', fld('Outside buyers put in', inp('sol', t.sol, u), 'wide'), 'Every launch wallet sells all, then the tasks stop.')
    if (key === 'counter') return grp('Sell back', fld('Share of each buy', inp('pct', t.pct, '%')) + fld('Buys of at least', inp('min', t.min, u)))
      + grp('When', fld('Starts', sel('auto', [['now', 'Right away'], ['sol', 'After outside buys'], ['secs', 'After a time']]))
        + (t.auto === 'sol' ? fld('Outside buys', inp('autoSol', t.autoSol, u)) : t.auto === 'secs' ? fld('After', inp('autoSecs', t.autoSecs, 's')) : '')
        + fld('From market cap', inp('fromK', t.fromK || '', '$K', 'any')) + fld('Pause below', inp('pauseK', t.pauseK || '', '$K', 'off')),
        'Largest holder sells first. Buys while it is paused or not started are not sold back later.')
    return grp('Wallets', amounts(`${u} a buy`))
      + grp('Order and timing', fld('Order', sel('order', [['list', 'List order'], ['random', 'Random'], ['largest', 'Largest first']]))
        + fld('Starts', sel('start', [['auto', 'By itself'], ['key', 'On its key']])) + fld('Start delay', inp('delay', t.delay || '', 's', '0'))
        + fld('Wait between buys', pairF('gapMin', 'gapMax', 's'), 'wide') + fld('Rounds', inp('rounds', t.rounds)))
      + grp('Limits', fld('Budget', inp('budget', t.budget || '', u, 'no cap')) + fld('Stop at market cap', inp('stopK', t.stopK || '', '$K', 'off')) + fld('Stop at outside buys', inp('stopOut', t.stopOut || '', u, 'off'))
        + fld('On a stop', sel('onStop', [['cancel', 'Cancel the task'], ['pause', 'Pause it']])))
  }
  let sheet = null, sheetKey = null, sheetAnchor = null
  function openSheet(key, anchor) {
    if (!sheet) {
      sheet = document.createElement('div'); sheet.className = 'tk-sheet'; sheet.hidden = true; sheet.setAttribute('role', 'dialog'); document.body.appendChild(sheet)
      sheet.addEventListener('change', onChange); sheet.addEventListener('input', (e) => { if (e.target.dataset.t?.includes('.amts.')) onChange(e, true) })
      sheet.addEventListener('click', (e) => { const a = e.target.closest('[data-sa]')?.dataset.sa; if (a === 'done') closeSheet(); if (a === 'rm') removeBuy(sheetKey) })
    }
    sheetKey = key; sheetAnchor = anchor || null; paintSheet(); clearTimeout(sheet._t); sheet.hidden = false; placeSheet(); requestAnimationFrame(() => sheet.classList.add('in'))
    setTimeout(() => sheet.querySelector('select, input:not([type=checkbox])')?.focus({ preventScroll: true }), 20)
  }
  function paintSheet() {
    if (!sheet || !sheetKey) return
    const c = cfg(), t = taskAt(c, sheetKey); if (!t) return closeSheet()
    sheet.innerHTML = `<div class="tk-sh">${icon(sheetKey.startsWith('buyX') ? 'buy' : sheetKey)}<div class="tk-st"><b>${nameOf(sheetKey)}</b><small>${hl(summary(sheetKey, c))}</small></div><label class="tk-sw" title="On / off"><input type="checkbox" data-t="${sheetKey}.on"${t.on ? ' checked' : ''}><i></i></label></div>
      <div class="tk-body">${fieldsHtml(sheetKey, c)}</div>
      <div class="tk-sf">${sheetKey.startsWith('buyX.') ? '<button type="button" class="btn sm ghost bad" data-sa="rm">Remove</button>' : ''}<span class="sp"></span><span class="tk-saved">Saved as you type</span><button type="button" class="btn sm acc" data-sa="done">Done</button></div>`
  }
  function placeSheet() {
    if (!sheet || sheet.hidden) return
    const a = sheetAnchor?.isConnected ? sheetAnchor.getBoundingClientRect() : card?.getBoundingClientRect() || { left: 16, bottom: 80, top: 80 }, r = sheet.getBoundingClientRect()
    let top = a.bottom + 6; if (top + r.height > innerHeight - 8) top = Math.max(8, a.top - r.height - 6)
    sheet.style.left = Math.max(8, Math.min(a.left, innerWidth - r.width - 8)) + 'px'; sheet.style.top = Math.max(8, Math.min(top, innerHeight - r.height - 8)) + 'px'
  }
  function closeSheet() { if (!sheet || sheet.hidden) return; sheetKey = null; sheet.classList.remove('in'); clearTimeout(sheet._t); sheet._t = setTimeout(() => { if (!sheet.classList.contains('in')) sheet.hidden = true }, 170) }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet && !sheet.hidden) { e.preventDefault(); e.stopImmediatePropagation(); closeSheet() } }, true)
  document.addEventListener('mousedown', (e) => { if (sheet && !sheet.hidden && !e.target.closest('.tk-sheet, [data-edit], [data-act="bedit"], #tkAddBuy')) closeSheet() })
  addEventListener('resize', placeSheet)
  function addBuy() { const c = cfg(); if (c.buyX.length >= MAXBUY - 1) return; c.buyX.push({ ...BUYDEF, group: c.buy.group }); setCfg(c); paint(); openSheet('buyX.' + (c.buyX.length - 1), card?.querySelector(`[data-edit="buyX.${c.buyX.length - 1}"]`)) }
  function removeBuy(key) { if (!key?.startsWith('buyX.')) return; const c = cfg(); c.buyX.splice(+key.split('.')[1], 1); setCfg(c); closeSheet(); paint() }
  // a field changed (card switch or sheet field): save it, redraw what shows it
  const NUM = /^(each|max|gapMin|gapMax|rounds|budget|stopK|stopOut|delay|retries|block|ms|mcK|pct|sol|fromK|pauseK|min|autoSol|autoSecs)$/
  function onChange(e, quiet) {
    const path = e.target.dataset.t; if (!path) return
    const c = cfg(), parts = path.split('.'), f = parts.pop(); let o = c
    for (const k of parts) { if (o[k] == null) o[k] = {}; o = o[k] }
    const v = e.target.value
    if (e.target.type === 'checkbox') o[f] = e.target.checked
    else if (parts[parts.length - 1] === 'amts') { if (v === '') delete o[f]; else o[f] = Math.max(0, +v || 0) }
    else o[f] = NUM.test(f) ? Math.max(0, +v || 0) : v
    const t = taskAt(c, parts.slice(0, parts[0] === 'buyX' ? 2 : 1).join('.'))
    if (t && f === 'gapMax' && t.gapMax < t.gapMin) t.gapMax = t.gapMin
    // per wallet: start every wallet of the group on the range's amount
    if (t && (f === 'mode' || f === 'group') && t.mode === 'wallet') for (const w of groupWallets(t.group)) if (t.amts[w.pk] == null) t.amts[w.pk] = +t.each || 0
    setCfg(c); syncRunning(c)
    const big = e.target.tagName === 'SELECT' || e.target.type === 'checkbox'
    if (big && !quiet) { paint(); paintSheet(); placeSheet() }
    else { paintList(); const s = sheet?.querySelector('.tk-sh small'); if (s && sheetKey) s.innerHTML = hl(summary(sheetKey, cfg())); if (quiet && sheet) { const l = sheet.querySelector('.tk-f.full > .l'); if (l && sheetKey) { const tt = taskAt(cfg(), sheetKey), ws = groupWallets(tt.group); l.textContent = `${unit()} per wallet · ${ws.length} wallets · total ${r4(ws.reduce((a, w) => a + Math.max(0, +tt.amts?.[w.pk] || 0), 0))} ${unit()} · empty = skipped` } } }
  }
  // the lines' words only (keeps focus in the sheet while typing)
  function paintList() { if (!card) return; const c = cfg(); card.querySelectorAll('.tk-l[data-edit]').forEach((l) => { const k = l.dataset.edit, t = taskAt(c, k); if (!t) return; const s = summary(k, c); l.querySelector('small').innerHTML = hl(s); l.title = s; l.classList.toggle('on', !!t.on); const i = l.querySelector('input'); if (i) i.checked = !!t.on }) }
  function mount() {
    const work = $('lxWork'); if (!work || $('tkCard')) return
    const addr = work.querySelector('.addrc'); if (!addr) return
    card = document.createElement('div'); card.className = 'card'; card.id = 'tkCard'; addr.after(card); paint()
    card.addEventListener('change', onChange)
    card.addEventListener('click', (e) => {
      if (e.target.closest('.tk-sw')) return
      const ed = e.target.closest('[data-edit]'); if (ed) { const k = ed.dataset.edit; if (sheetKey === k && !sheet.hidden) return closeSheet(); return openSheet(k, card.querySelector(`.tk-l[data-edit="${k}"]`)) }
      if (e.target.closest('#tkAddBuy')) return addBuy()
      if (e.target.closest('#tkWlT')) { wlOpen = !wlOpen; $('tkWl').hidden = !wlOpen; $('tkWlT').classList.toggle('on', wlOpen); if (wlOpen) $('tkCa').focus(); return }
      if (e.target.id === 'tkDump') dumpAll()
      if (e.target.id === 'tkWatch') { const a = ($('tkCto').value || '').trim(); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return log('Paste a wallet address first'); watch(a) }
      if (e.target.id === 'tkGo') { const ca = ($('tkCa').value || '').trim(); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(ca)) return log('Paste a coin address first'); start({ mint: ca, sym: '', devSecret: null, wallets: [], ownIn: 0, manual: true }) }
    })
    statusMount($('tkStat'), true)
  }
  function paint() { if (!card) return; const keepLog = $('tkLog')?.innerHTML || '', ca = $('tkCa')?.value || '', cto = $('tkCto')?.value || ''; card.innerHTML = cardHtml(); $('tkLog').innerHTML = keepLog; $('tkCa').value = ca; $('tkCto').value = cto; statusMount($('tkStat'), true); refresh() }

  // ---------------------------------------------------------------- the running view (card + DzzTasks.mountStatus)
  const views = new Set()
  function statusMount(el, inCard) { if (!el) return; el._tkCard = !!inCard; el.classList.add('tk-stat'); el.innerHTML = ''; el._sig = ''; views.add(el); if (!el._tkBound) { el._tkBound = 1; el.addEventListener('click', onStatusClick) } refresh() }
  function statusLines(inCard) {
    const L = [], u = unit()
    if (R) {
      const s = R.state, mc = s ? mcK(s) : null
      L.push({ k: 'run', cls: 'live', tx: `<b>$${esc(R.sym || R.mint.slice(0, 4))}</b> · MC <b>${mc != null ? '$' + mc.toFixed(1) + 'K' : s?.mcSol != null ? s.mcSol.toFixed(1) + ' ' + u : '–'}</b> · outside <b>${Math.max(0, R.outside).toFixed(3)} ${u}</b>${R.c.dev.on ? ` · dev sell ${R.done.dev === true ? 'done' : R.done.dev === 'failed' ? 'failed' : R.done.dev === 'selling' ? 'selling' : !R.dev ? 'off (Phantom)' : 'waiting'}` : ''}${R.c.counter.on ? ` · counter-sell ${ctrState()}` : ''}`,
        btns: [...(inCard ? [] : [['dump', 'Dump all'], ...(R.dev ? [['dev', 'Dev sell']] : [])]), ['stop', 'Stop tasks']] })
      if (R.snipe) { const S = R.snipe; L.push({ k: 'snipe', cls: S.done ? '' : 'go', tx: `Sniper · ${esc(S.state || 'waiting')}`, btns: S.done ? [] : [['sstop', 'Stop']] }) }
      for (const B of R.buys) {
        const st = B.done ? (B.why || 'finished') : B.waiting ? 'waiting for Start' : B.paused ? 'paused' : 'buying'
        L.push({ k: 'b' + B.idx, cls: B.done || B.paused || B.waiting ? '' : 'go', tx: `${B.name} · ${st} · <b>${B.n}</b>/${B.queue.length} buys · <b>${B.spent.toFixed(3)}</b>${+B.c.budget ? ' / ' + B.c.budget : ''} ${u}`, bar: B.queue.length ? B.n / B.queue.length : 0,
          btns: B.done ? [] : [['bpause', B.waiting ? 'Start' : B.paused ? 'Resume' : 'Pause', B.idx], ['bstop', 'Stop', B.idx], ['bedit', 'Edit', B.idx]] })
      }
    }
    if (W) L.push({ k: 'cto', cls: 'go', tx: `CTO · watching <b>${W.dev.slice(0, 4)}…${W.dev.slice(-4)}</b> for its next coin · ${Math.max(0, Math.round((W.until - Date.now()) / 60000))} min left`, btns: [['ctoMore', '+1 hour'], ['ctoStop', 'Stop']] })
    return L
  }
  function renderStatus(el) {
    const L = statusLines(el._tkCard), sig = L.map((l) => l.k + ':' + l.btns.map((b) => b[0]).join(',')).join('|')
    if (sig !== el._sig) {
      el._sig = sig
      el.innerHTML = L.map((l) => `<div class="tk-sl ${l.cls}" data-k="${l.k}"><i></i><span class="tx"></span>${l.btns.map(([a, t, i]) => `<button type="button" class="btn sm ghost" data-act="${a}"${i != null ? ` data-b="${i}"` : ''}>${t}</button>`).join('')}</div>`).join('')
    }
    L.forEach((l, i) => { const row = el.children[i]; if (!row) return; row.className = 'tk-sl ' + l.cls; row.querySelector('.tx').innerHTML = l.tx; l.btns.forEach(([a, t], j) => { const b = row.querySelectorAll('button')[j]; if (b && b.textContent !== t) b.textContent = t })
      row.style.background = l.bar != null ? `linear-gradient(90deg, rgba(var(--acc-rgb), .10) ${Math.round(l.bar * 100)}%, var(--s1) ${Math.round(l.bar * 100)}%)` : '' })
  }
  function refresh() {
    for (const el of views) { if (!el.isConnected) { views.delete(el); continue } try { renderStatus(el) } catch {} }
    const d = $('tkDump'); if (d) d.hidden = !R
  }
  function onStatusClick(e) {
    const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act, i = +b.dataset.b
    if (a === 'stop') stop('stopped by you')
    if (a === 'dump') dumpAll()
    if (a === 'dev') devSell(100)
    if (a === 'bpause') toggleBuy(i)
    if (a === 'bstop') stopBuy(i)
    if (a === 'bedit') openSheet(i ? 'buyX.' + (i - 1) : 'buy', b)
    if (a === 'sstop' && R?.snipe) { R.snipe.cancel = true; R.snipe.state = 'stopped by you'; refresh() }
    if (a === 'ctoStop') unwatch('stopped by you')
    if (a === 'ctoMore' && W) { W.until += 3600e3; log('CTO watch extended by an hour'); refresh() }
  }

  // ---------------------------------------------------------------- timers that keep their pace in a background tab
  // a tiny worker posts the ticks (Chrome slows page timers to 1/s when the tab is hidden, and to about once a minute after
  // 5 minutes). The page's own timer runs too, as a fallback; fn dedupes close calls.
  function every(ms, fn) {
    let last = 0, w = null
    const run = () => { const now = Date.now(); if (now - last < ms * 0.6) return; last = now; try { fn() } catch {} }
    try { w = new Worker(URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' }))); w.onmessage = run; w.onerror = () => { try { w.terminate() } catch {} w = null } } catch { w = null }
    const t = setInterval(run, ms)
    return { stop() { clearInterval(t); try { w?.terminate() } catch {} } }
  }
  function later(ms, fn) {
    let done = false, w = null; const run = () => { if (done) return; done = true; try { w?.terminate() } catch {} try { fn() } catch {} }
    try { w = new Worker(URL.createObjectURL(new Blob([`setTimeout(()=>postMessage(0),${Math.max(0, ms)})`], { type: 'text/javascript' }))); w.onmessage = run } catch { w = null }
    const t = setTimeout(run, ms + (w ? 40 : 0))
    return { stop() { done = true; clearTimeout(t); try { w?.terminate() } catch {} } }
  }

  // ---------------------------------------------------------------- the runner
  let R = null
  const log = (t, sigs) => { const el = $('tkLog'); if (!el) return; el.insertAdjacentHTML('afterbegin', `<div><b>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</b> ${esc(t)}${(sigs || []).slice(0, 2).map((s) => ` <a href="https://solscan.io/tx/${esc(s)}" target="_blank" rel="noopener">tx ↗</a>`).join('')}</div>`) }
  const tipNote = (r) => (r?.tip ? ` · tip ${(r.tip / 1e9).toFixed(6)} SOL${r.tipSource ? ' (' + r.tipSource + ')' : ''}` : '')
  const any = (c) => c.dev.on || c.dump.on || c.counter.on || c.stopBuy.on || c.buy.on || c.snipe.on || c.buyX.some((x) => x.on)
  const short = (a) => a.slice(0, 4) + '…' + a.slice(-4)
  // own SOL in / out, counted once; buys that land before the runner exists (a sniper on the launch) wait for it
  const pendingIn = {}, armed = new Set()
  const countIn = (mint, x) => { if (!(x > 0)) return; if (R && R.mint === mint) R.ownIn += x; else if (armed.has(mint)) pendingIn[mint] = (pendingIn[mint] || 0) + x }
  const countOut = (mint, x) => { if (R && R.mint === mint) R.ownOut += x / 0.9875 }
  // the queue of one Buy task: every wallet of its group with its amount, in its order, round after round
  function buyQueue(t, ws) {
    const out = []
    for (let r = 0; r < Math.max(1, t.rounds | 0); r++) {
      const l = ws.map((w) => ({ w, sol: r4(amountOf(t, w.pk)) })).filter((x) => x.sol >= 0.001)
      if (t.order === 'random') for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] }
      else if (t.order === 'largest') l.sort((a, b) => b.sol - a.sol)
      out.push(...l)
    }
    return out
  }
  const snipeQ = { am: new Map() }   // amounts already drawn (and swapped into the pair token) for this launch: used once
  const snipeAmounts = (t, ws) => ws.map((w) => { const had = snipeQ.am.get(w.pk); snipeQ.am.delete(w.pk); return { secret: w.secret, pk: w.pk, sol: had ?? r4(amountOf(t, w.pk)) } }).filter((x) => x.sol >= 0.001)
  function mkSnipe(t, wallets, block) { return { wallets, block, retries: Math.max(0, t.retries | 0), gap: [+t.gapMin || 0, Math.max(+t.gapMin || 0, +t.gapMax || 0)], stopOut: +t.stopOut || 0, tries: 0, done: false, started: false, cancel: false, state: block === 0 ? 'in the launch bundle' : `waiting for the launch (block ${block})`, plannedIn: 0, outside: 0 } }
  // manual: a coin that is already live (or a CTO coin): what is already in its curve is not "outside", only what comes after
  const begun = new Set()   // coins the tasks were started on by their launch: once each, even after a Stop or a Dump
  function start({ mint, sym, devSecret, wallets, ownIn, manual, launchSlot, snipe, block0, state }) {
    begun.add(mint)
    hookAll()
    const c = cfg(); if (!any(c)) { if (manual) log('Turn on at least one task first'); return }
    stop()
    const skip = devSecret ? kpAddr(devSecret) : manual ? '' : launchPk()
    const snW = c.snipe.on ? groupWallets(c.snipe.group, skip) : []
    if (c.snipe.on && !snW.length) log(c.snipe.group ? `The group ${c.snipe.group} has no wallets with keys in this browser` : 'Sniper: pick a group of wallets')
    const buyTs = buyKeys(c).map((k, idx) => ({ k, idx, t: taskAt(c, k) })).filter((x) => x.t.on)
    const buyWs = buyTs.map((x) => groupWallets(x.t.group, skip))
    buyTs.forEach((x, i) => { if (!buyWs[i].length) log(`${buyName(x.k)}: ${x.t.group ? `the group ${x.t.group} has no wallets with keys in this browser` : 'pick a group of wallets'}`) })
    // every wallet the tasks may sell from: the launch wallets plus the Sniper's and the Buy tasks' (once each)
    const allW = [...(wallets || [])]; for (const w of [...snW, ...buyWs.flat()]) if (!allW.some((x) => kpAddr(x) === w.pk)) allW.push(w.secret)
    const now = Date.now()
    R = { mint, sym, c, dev: devSecret || null, wallets: allW, base: manual ? null : 0, ownIn: (ownIn || 0) + (pendingIn[mint] || 0), ownOut: 0, outside: 0, lastOutside: 0, t0: now, done: {}, lock: {}, unit: '', state: state || null, ctrOn: false, launchSlot: launchSlot || null,
      buys: buyTs.map((x, i) => buyWs[i].length ? { idx: x.idx, key: x.k, name: buyName(x.k), c: x.t, queue: takePreQ(x.k) || buyQueue(x.t, buyWs[i]), i: 0, n: 0, spent: 0, nextAt: now + (+x.t.delay || 0) * 1000, waiting: x.t.start === 'key', paused: false, done: false, actBase: 0, mcOff: false } : null).filter(Boolean),
      snipe: null }
    delete pendingIn[mint]
    if (snipe) { R.snipe = snipe; if (!snipe.slot && !snipe.sig && launchSlot) snipe.slot = launchSlot }
    else if (block0) R.snipe = Object.assign(mkSnipe(c.snipe, block0, 0), { done: true, state: `${block0.length} wallet${block0.length === 1 ? '' : 's'} bought in the launch bundle (block 0)` })
    else if (snW.length) { const S = mkSnipe(c.snipe, snipeAmounts(c.snipe, snW), +c.snipe.block); S.mint = mint; S.slot = launchSlot || null; if (!S.slot) S.block = 0; S.state = S.slot ? `aiming at block ${S.block} after the create` : 'buying now'; R.snipe = S }
    if (R.snipe && !R.snipe.wallets.length) { R.snipe.done = true; R.snipe.state = 'no amounts set' }
    if (block0) log(`Sniper: ${block0.length} wallet${block0.length === 1 ? '' : 's'} bought in the launch bundle (block 0)`)
    // the dev sell on its own timer, to the millisecond (not on the next 1 s tick)
    if (c.dev.on && c.dev.when === 'time' && devSecret) { const mine = R; R.devT = later(Math.max(0, +c.dev.ms || 0), function fire() { if (R !== mine || R.done.dev) return; if (R.lock.sell) return void setTimeout(fire, 50); devDue() }) }
    log(`Tasks running on $${sym || mint.slice(0, 4)}${c.dev.on && !devSecret ? ' · the dev wallet is Phantom, so it will not be sold by itself' : ''}${manual ? ' · outside buys count from now' : ''}`)
    R.timer = every(700, tick); tick(); for (const B of R.buys) if (!B.waiting) armBuy(B); refresh()
  }
  function stop(why) { if (!R) return; R.timer?.stop(); R.devT?.stop(); for (const B of R.buys) B.kick?.stop(); if (R.snipe) R.snipe.cancel = true; log('Tasks stopped' + (why ? ': ' + why : '')); R = null; refresh() }
  // settings edited while the tasks run: the stops, gaps, budget and sells follow the new values (queues stay as built)
  function syncRunning(c) { if (!R) return; R.c = { ...R.c, dev: c.dev, dump: c.dump, counter: c.counter, stopBuy: c.stopBuy }; for (const B of R.buys) { const t = taskAt(c, B.key); if (t) B.c = t } refresh() }
  const buyAt = (i) => R?.buys.find((B) => B.idx === (i | 0))
  function toggleBuy(i = 0) {
    const B = buyAt(i); if (!B) return window.dzzToast?.(`${i ? 'Buy task ' + (i + 1) : 'The Buy task'} is not running`, true)
    if (B.done) return
    if (B.waiting) { B.waiting = false; B.nextAt = Date.now() + (+B.c.delay || 0) * 1000; armBuy(B); log(`${B.name} started`) }
    else { B.paused = !B.paused; if (!B.paused) { if (B.pausedBy === 'act') B.actBase = R.outside; if (B.pausedBy === 'mc') B.mcOff = true; B.pausedBy = null; B.nextAt = Math.max(B.nextAt, Date.now()); armBuy(B) } log(`${B.name} ${B.paused ? 'paused' : 'resumed'}`) }
    refresh()
  }
  function stopBuy(i = 0) { const B = buyAt(i); if (!B || B.done) return; B.done = true; B.why = 'stopped by you'; log(`${B.name} stopped by you`); refresh() }

  // ---------------------------------------------------------------- the Sniper
  const rpcCall = async (method, params) => {
    for (const u of [...new Set([(typeof st !== 'undefined' && st?.settings?.rpc) || '', 'https://solana-rpc.publicnode.com', '/api/h/rpc'].filter(Boolean))]) {
      try { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); const j = await r.json(); if (j.result !== undefined) return j.result } catch {}
    }
    throw new Error('could not read Solana')
  }
  // the slot a transaction landed in (processed is enough): polled fast, null after 90 s
  async function slotOf(sig, S) {
    for (let t0 = Date.now(); Date.now() - t0 < 90e3 && !S.cancel;) { try { const v = (await rpcCall('getSignatureStatuses', [[sig]]))?.value?.[0]; if (v?.err) return null; if (v?.slot) return v.slot } catch {} await sleep(100) }
    return null
  }
  const slotNow = () => rpcCall('getSlot', [{ commitment: 'processed' }]).catch(() => null)
  const outsideFor = (S) => (R && R.mint === S.mint ? R.outside : S.outside)
  const stopNow = (S) => S.cancel || (S.stopOut > 0 && outsideFor(S) >= S.stopOut)
  // before the runner exists (the launch is still confirming), the Sniper reads the curve itself for its stop-on-activity
  async function watchOutside(S) { while (!S.done && !S.cancel && !(R && R.mint === S.mint)) { try { const s = await TR().curveState(S.mint); if (s) S.outside = s.realSol - (S.plannedIn + (S.landed || 0)) * 0.988 } catch {} await sleep(700) } }
  async function runSnipe(S) {
    if (S.started || S.done) return; S.started = true
    const u = () => unit(), say = (t) => { S.state = t; refresh() }
    try {
      if (S.stopOut && S.mint) watchOutside(S)
      if (S.block > 0 && S.sig && !S.slot) { say('waiting for the launch to land'); S.slot = await slotOf(S.sig, S); if (!S.slot) { S.done = true; return say(S.cancel ? 'stopped' : 'the launch did not land, nothing sent') } }
      if (S.block > 0 && S.slot) {
        S.target = S.slot + S.block; say(`aiming at block ${S.block} (slot ${S.target})`)
        // sent one slot early: a bundle sent during slot N lands in N or N+1
        for (let t0 = Date.now(); Date.now() - t0 < 30e3 && !stopNow(S);) { const n = await slotNow(); if (n == null || n >= S.target - 1) break; await sleep(40) }
      }
      while (!S.done) {
        if (stopNow(S)) { S.done = true; say(S.cancel ? 'stopped' : `stopped: outside buys reached ${S.stopOut} ${u()} first`); log(`Sniper ${S.state}`); break }
        S.tries++; say(`sending${S.tries > 1 ? ` (try ${S.tries})` : ''}${S.target ? `, aiming at block ${S.block}` : ''}`)
        const prep = S.tries === 1 && S.prep ? await S.prep : null, opts = { every: 1000, stop: () => stopNow(S) }
        try {
          const r = prep ? await window.PumpLaunch.sendPrepared(prep, () => {}, opts) : await TR().buyBundle({ mint: S.mint, wallets: S.wallets.map(({ secret, sol }) => ({ secret, sol })), slippage: 25, task: true, ...opts })
          const ok = (r.results || []).filter((x) => x.ok), sol = ok.reduce((a, x) => a + (x.sol || 0), 0)
          if (prep) { S.landed = sol; countIn(S.mint, sol) }   // prepared buys don't pass the buyBundle hook
          S.done = true
          const at = r.slot && S.slot ? ` · landed in block ${r.slot - S.slot}${S.target ? (r.slot - S.slot === S.block ? ' (on target)' : ` (aimed at ${S.block})`) : ''}` : ''
          say(`${ok.length} of ${S.wallets.length} bought ${r4(sol)} ${u()}${at}`); log(`Sniper: ${S.state}${tipNote(r)}`, r.sigs)
        } catch (e) {
          if (prep && e.results) { const x = e.results.filter((y) => y.ok).reduce((a, y) => a + (y.sol || 0), 0); S.landed = x; countIn(S.mint, x) }
          if (e.stopped) { S.done = true; say(S.cancel ? 'stopped' : `stopped: outside buys reached ${S.stopOut} ${u()} first`); log(`Sniper ${S.state}`); break }
          const more = S.tries <= S.retries
          log(`Sniper try ${S.tries} failed: ${String(e.message || e).slice(0, 100)}${more ? ' · trying again' : ''}`)
          if (!more) { S.done = true; say(`failed after ${S.tries} tr${S.tries === 1 ? 'y' : 'ies'}`); break }
          await sleep(rnd(S.gap[0], S.gap[1]))
        }
      }
    } catch (e) { S.done = true; say('failed: ' + String(e.message || e).slice(0, 80)) }
  }
  // sell the dev wallet now (keybinds): pct of what it holds
  async function devSell(pct = 100) {
    if (!R) return window.dzzToast?.('No tasks are running on a coin')
    if (!R.dev) return window.dzzToast?.('The dev wallet is Phantom: sell it from Phantom')
    await sell([{ secret: R.dev, pct }], `Dev sell ${pct}%`)
  }
  // one buy of a Buy task: the next wallet in its queue, then a random wait
  async function buyStep(B, s) {
    const t = B.c, u = unit(), k = mcK(s)
    const why = B.i >= B.queue.length ? 'every buy done' : +t.budget && B.spent >= +t.budget - 1e-9 ? 'budget reached' : R.done.stopBuy ? 'Stop buying mark reached' : ''
    if (why) { B.done = true; B.why = why; log(`${B.name} finished: ${why}`); return refresh() }
    const hit = !B.mcOff && +t.stopK && k != null && k >= +t.stopK ? ['mc', `market cap reached $${t.stopK}K`] : +t.stopOut && R.outside - B.actBase >= +t.stopOut ? ['act', `outside buys reached ${t.stopOut} ${u}`] : null
    if (hit) {
      if (t.onStop === 'pause') { B.paused = true; B.pausedBy = hit[0]; log(`${B.name} paused: ${hit[1]}. Resume it when you want it to go on`) }
      else { B.done = true; B.why = 'cancelled: ' + hit[1]; log(`${B.name} cancelled: ${hit[1]}`) }
      return refresh()
    }
    // a coin's creator never buys it through a task, however the queue was made
    if (s?.creator && B.queue[B.i].w.pk === s.creator) { B.i++; B.nextAt = Date.now(); log(`${B.name}: skipped ${B.queue[B.i - 1].w.name}, it launched this coin (its buy would show as a dev buy)`); armBuy(B); return refresh() }
    const q = B.queue[B.i], sol = r4(+t.budget ? Math.min(q.sol, +t.budget - B.spent) : q.sol)
    if (sol < 0.001) { B.done = true; B.why = 'budget reached'; log(`${B.name} finished: budget reached`); return refresh() }
    // starts are staggered by the wait (like BlockX): the next wallet goes after the gap, not after this one confirms
    B.i++; B.n++; B.spent += sol; const n = B.n, mine = R
    const g0 = Math.max(0, +t.gapMin || 0), g1 = Math.max(g0, +t.gapMax || g0); B.nextAt = Date.now() + (g0 + Math.random() * (g1 - g0)) * 1000; armBuy(B)
    refresh()
    try {
      const go = () => TR().buyBundle({ mint: mine.mint, wallets: [{ secret: q.w.secret, sol }], ...sp(), task: true })
      const r = await go().catch((e) => { if (R !== mine || B.done || B.paused || !/slippage|did not land|expired|not been created|no Meteora pool|no pump.fun curve|has not arrived/i.test(String(e?.message || e))) throw e; log(`${B.name} · buy ${n}: ${String(e.message || e).slice(0, 80)} · trying again`); return go() })
      log(`${B.name} · buy ${n}: ${sol} ${u} from ${q.w.name}${r.slot && mine.launchSlot ? ` · block +${r.slot - mine.launchSlot}` : ''}${tipNote(r)}`, r.sigs)
    } catch (e) { B.spent -= sol; log(`${B.name} · buy ${n} failed: ${String(e.message || e).slice(0, 110)}`) }
    if (R === mine) refresh()
  }
  // a Buy task's next start on its own timer (to the ms, in a background tab too); the 1 s tick is the fallback
  function armBuy(B) {
    B.kick?.stop(); const mine = R
    B.kick = later(Math.max(0, B.nextAt - Date.now()), () => { if (R === mine && R.buys.includes(B)) dueBuy(B) })
  }
  function dueBuy(B) {
    if (!R || B.done || B.paused || B.waiting || B.busy || !R.state) return
    if (Date.now() < B.nextAt - 5) return armBuy(B)
    B.busy = true; try { buyStep(B, R.state).catch(() => {}) } finally { B.busy = false }
  }
  // a sell from your wallets, tried up to `tries` times: each try re-reads what they hold and re-quotes the curve, and only the
  // wallets that still hold some go again. -> true when every wallet that held some has sold (or none held any)
  async function sell(list, what, tries = 5) {
    if (!list.length || !R) return !list.length
    const mint = R.mint, young = Date.now() - R.t0 < 10000   // a coin seconds old: an RPC may not show its first buys yet
    let left = list, last = ''
    for (let t = 1; t <= tries && left.length; t++) {
      try {
        const r = await TR().sellBundle({ mint, wallets: left, ...sp(), slippage: Math.max(30, sp().slippage) })
        if (!r.results?.length && young && t < tries) { await sleep(300); continue }
        r.swapBack?.then?.((x) => { const bad = (x || []).filter((y) => y.error); if (bad.length) log(`${what}: ${bad.length} wallet${bad.length === 1 ? '' : 's'} still hold the pair token (${bad[0].error}). Press Back to SOL`) })
        const sold = r.sold || [], sol = sold.reduce((a, x) => a + (x.sol || 0), 0) / (r.perSol || 1), bad = (r.results || []).filter((x) => !x.ok)
        if (sold.length || !r.results?.length) log(`${what}: ${r.results?.length ? `sold from ${sold.length} wallet${sold.length === 1 ? '' : 's'}, about ${sol.toFixed(4)} ${r.unit || unit()}` : 'nothing left to sell'}${tipNote(r)}`, r.sigs)
        if (!bad.length) return true
        const badSet = new Set(bad.map((x) => x.address)); left = left.filter((x) => badSet.has(kpAddr(x.secret))); last = bad[0].error
      } catch (e) { last = String(e.message || e) }
      if (!R || R.mint !== mint) return false
      if (t < tries) { log(`${what}: try ${t} did not land (${last.slice(0, 90)}) · trying again`); await sleep(250) }
    }
    log(`${what} FAILED after ${tries} tries: ${last.slice(0, 120)}. Tasks keep running; press Dump all to try again`)
    window.dzzToast?.(`${what} failed after ${tries} tries`, true)
    return false
  }
  const launchWallets = () => [...(R.dev ? [R.dev] : []), ...R.wallets]
  function devDue() {
    if (!R || R.done.dev || R.lock.sell || !R.dev) return
    const mine = R; R.lock.sell = true; R.done.dev = 'selling'; R.devAt = Date.now()
    log(`Dev sell: ${R.c.dev.pct}% ${R.c.dev.when === 'time' ? `at ${R.devAt - R.t0} ms` : 'at the market cap'}`)
    sell([{ secret: R.dev, pct: R.c.dev.pct }], 'Dev sell').then((ok) => { if (R === mine) R.done.dev = ok ? true : 'failed' }).catch(() => { if (R === mine) R.done.dev = 'failed' }).finally(() => { if (R === mine) R.lock.sell = false })
  }
  const ctrState = () => (!R ? '' : R.ctrOn === 'paused' ? 'paused (low MC)' : R.ctrOn ? 'on' : 'not started yet')
  // the tick reads the coin, then starts what is due. Sells, the Sniper and each Buy task have their own lock, so a buy that is still
  // landing never holds back a Dump or a Dev sell.
  let ticking = false
  async function tick() {
    if (!R || ticking) return
    ticking = true
    const at0 = R; let s; try { s = await TR().curveState(R.mint) } catch {}
    ticking = false
    // a coin this fresh may not be readable for a moment: ask again at once, not on the next beat
    if (R === at0 && !s && !R.state && Date.now() - R.t0 < 15000) return void setTimeout(tick, 150)
    if (R !== at0) return
    if (!R || !s) return
    if (s.complete) return stop('the coin left its curve')
    R.state = s; R.unit = s.unit || (s.sol === false ? (/^meteora/.test(s.venue || '') ? 'SOL' : s.quoteSymbol || 'token') : 'SOL')   // Meteora buys spend SOL on every pair
    if (R.base == null) R.base = s.realSol   // a coin already live: its curve so far is the starting line
    // outside = SOL in the curve your wallets did not put there, since the tasks started (fees taken off your buys, sells added back)
    R.outside = s.realSol - R.base - R.ownIn * 0.988 + R.ownOut
    const c = R.c, k = mcK(s), L = R.lock, u = R.unit, run = (key, f) => { L[key] = true; Promise.resolve().then(f).catch(() => {}).finally(() => { if (R) R.lock[key] = false }) }
    if (c.stopBuy.on && !R.done.stopBuy && R.outside >= c.stopBuy.sol) { R.done.stopBuy = true; log(`Outside buys reached ${c.stopBuy.sol} ${u}: buys still to come are dropped`) }
    // counter-sell: started (right away / after X outside / after N s), armed once from its market cap, paused below its floor;
    // outside buys while it is not selling are not sold back later
    const ct = c.counter
    let ctrGo = false
    if (ct.on) {
      const auto = ct.auto === 'sol' ? R.outside >= +ct.autoSol : ct.auto === 'secs' ? Date.now() - R.t0 >= +ct.autoSecs * 1000 : true
      // once it starts, it counts from here: the buys that started it are not sold back
      if (auto && !R.ctrArmed && (k == null || k >= +ct.fromK)) { R.ctrArmed = true; if (ct.auto !== 'now' || +ct.fromK) { log('Counter-sell started'); R.lastOutside = R.outside } }
      const low = +ct.pauseK && k != null && k < +ct.pauseK
      R.ctrOn = R.ctrArmed ? (low ? 'paused' : true) : false
      ctrGo = R.ctrOn === true
      if (!ctrGo && R.outside > R.lastOutside) R.lastOutside = R.outside
    }
    const d = R.outside - R.lastOutside
    refresh()
    // sells first: Dump, then the dev wallet, then counter-sells (one sell at a time)
    if (!L.sell) {
      if (c.dump.on && !R.done.dump && R.outside >= c.dump.sol) {
        const mine = R
        run('sell', async () => { const ok = await sell(launchWallets().map((secret) => ({ secret, pct: 100 })), 'Dump'); if (R !== mine) return; if (ok) { R.done.dump = true; stop('dumped') } else R.done.dump = 'failed' })
      } else if (c.dev.on && !R.done.dev && R.dev && (c.dev.when === 'time' ? Date.now() - R.t0 >= (+c.dev.ms || 0) : k != null && k >= c.dev.mcK)) {
        devDue()
      } else if (ctrGo) {
        if (d > 0 && d >= ct.min && s.mcSol) {
          R.lastOutside = R.outside
          const valueSol = (d * ct.pct) / 100, perToken = s.mcSol / 1e15   // pair units per raw token (1B supply, 6 decimals)
          run('sell', async () => {
            if (!R) return
            const ws = launchWallets(), held = await TR().holdings(R.mint, ws.map((x) => kpAddr(x)))
            const order = ws.map((secret) => ({ secret, have: BigInt(held[kpAddr(secret)] || 0n) })).filter((x) => x.have > 0n).sort((a, b) => (b.have > a.have ? 1 : -1))
            let left = BigInt(Math.floor(valueSol / perToken)); const list = []
            for (const x of order) { if (left <= 0n) break; const t = x.have < left ? x.have : left; list.push({ secret: x.secret, tokens: t.toString() }); left -= t }
            if (list.length) await sell(list, `Counter-sell of ${d.toFixed(3)} ${u} bought`, 2)
          })
        } else if (d < 0) R.lastOutside = R.outside
      }
    }
    if (R.snipe && !R.snipe.started && !R.snipe.done) runSnipe(R.snipe)
    for (const B of R.buys) if (!B.done && !B.paused && !B.waiting && Date.now() >= B.nextAt) dueBuy(B)
  }
  // the address of a 64-byte secret (its last 32 bytes are the public key)
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  function kpAddr(secret) { if (secret._a) return secret._a; const b = Array.from(secret).slice(32, 64); let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const x of b) { if (x) break; s = '1' + s } try { Object.defineProperty(secret, '_a', { value: s }) } catch {} return s }
  async function dumpAll(ask = true) {
    if (!R) return window.dzzToast?.('No tasks are running on a coin')
    if (ask && !(await (window.dzzAsk?.('Dump everything?', 'Every launch wallet sells all of this coin now.', 'Dump all') ?? Promise.resolve(confirm('Dump everything?'))))) return
    await sell(launchWallets().map((secret) => ({ secret, pct: 100 })), 'Dump all')
  }

  // ---------------------------------------------------------------- CTO: watch a dev wallet for its next pump.fun coin
  const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
  // pump.fun's create and create_v2 instruction tags (pump-sdk 4.1.0 IDL); the mint is the first account of both
  const CREATE_TAGS = ['181ec828051c0777', 'd6904cec5f8b31b4']
  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const hex8 = (s) => { let n = 0n; for (const ch of String(s || '')) { const i = B58.indexOf(ch); if (i < 0) return ''; n = n * 58n + BigInt(i) } let h = n.toString(16); if (h.length % 2) h = '0' + h; let z = ''; for (const ch of String(s)) { if (ch !== '1') break; z += '00' } return (z + h).slice(0, 16) }
  // a pump.fun create in this transaction (top level or inside another program), and the mint it made
  function createdMint(tx) {
    const ixs = [...(tx?.transaction?.message?.instructions || []), ...(tx?.meta?.innerInstructions || []).flatMap((x) => x.instructions || [])]
    for (const i of ixs) if (i.programId === PUMP && Array.isArray(i.accounts) && i.accounts.length && CREATE_TAGS.includes(hex8(i.data))) return i.accounts[0]
    return null
  }
  let W = null   // { dev, until, seen: Set, timer, busy }
  async function watch(dev) {
    unwatch(); const c = cfg(); if (!any(c)) return log('Turn on at least one task first (a Sniper fires the moment the coin is created)')
    let seen = new Set(); try { (await rpcCall('getSignaturesForAddress', [dev, { limit: 20 }])).forEach((x) => seen.add(x.signature)) } catch (e) { return log('CTO: ' + e.message) }
    W = { dev, until: Date.now() + 3600e3, seen, busy: false, tries: {} }
    log(`CTO: watching ${short(dev)} for an hour`); refresh()
    W.timer = every(1500, async () => {
      if (!W || W.busy) return; if (Date.now() > W.until) return unwatch('the hour is up')
      W.busy = true
      try {
        const sigs = (await rpcCall('getSignaturesForAddress', [W.dev, { limit: 10 }])).filter((x) => !W.seen.has(x.signature) && !x.err)
        for (const x of sigs.reverse()) {
          // version 1: pump.fun sends its creates as v1 transactions now; an unreadable one is tried again (up to 5 times), not skipped
          const tx = await rpcCall('getTransaction', [x.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]).catch(() => null)
          if (!tx) { W.tries[x.signature] = (W.tries[x.signature] || 0) + 1; if (W.tries[x.signature] >= 5) W.seen.add(x.signature); continue }
          W.seen.add(x.signature)
          const mint = createdMint(tx); if (!mint) continue
          log(`CTO: ${short(W.dev)} created ${short(mint)}: tasks start`)
          unwatch(); start({ mint, sym: '', devSecret: null, wallets: [], ownIn: 0, manual: true, launchSlot: x.slot || tx.slot || null }); return
        }
      } catch {}
      if (W) { W.busy = false; refresh() }
    })
  }
  function unwatch(why) { if (!W) return; W.timer?.stop(); if (why) log('CTO watch ended: ' + why); W = null; refresh() }

  // ---------------------------------------------------------------- hooking the launch and the trades
  // Every buy / sell on the running coin that goes through the kit or the router (the tasks, the launch modes, the Live screen) is
  // counted here, once, from what actually landed: that is what keeps "outside" right. The router (DzzTrade) is wrapped too; a call
  // it passes on to PumpLaunch carries _tkc, so only the outer one counts (and a result object is never counted twice).
  const counted = new WeakSet()
  function wrapTrade(T) {
    if (!T || T._tasksHooked) return; T._tasksHooked = true
    const bb = T.buyBundle, sb = T.sellBundle
    if (bb) T.buyBundle = async (o, note) => {
      // buys planned at launch (Blocks / Spread) and the tasks' own buys stop at the Stop buying mark; a click on the Live screen doesn't
      if (R && R.mint === o.mint && R.done.stopBuy && (o.planned || o.task)) throw new Error('stopped: outside buys reached the Stop buying mark')
      const inner = !!o._tkc, add = (x) => { if (inner || !x || counted.has(x)) return; counted.add(x); countIn(o.mint, (x.results || []).filter((y) => y.ok).reduce((a, y) => a + (+y.sol || 0) * (y.feeBps != null ? (1 - y.feeBps / 1e4) / 0.988 : 1), 0)) }   // what really went into the curve, at the fee that was charged
      try { const r = await bb.call(T, inner ? o : { ...o, _tkc: 1 }, note); add(r); return r } catch (e) { if (e?.results) add(e); throw e }
    }
    // sells: the curve gives up the gross amount (what the wallet gets back plus pump.fun's ~1.25 %)
    if (sb) T.sellBundle = async (o, note) => {
      const inner = !!o._tkc, r = await sb.call(T, inner ? o : { ...o, _tkc: 1 }, note)
      if (!inner && r && !counted.has(r)) { counted.add(r); countOut(o.mint, (r.results?.length ? r.results.filter((x) => x.ok) : r.sold || []).reduce((a, x) => a + ((+x.sol || 0) / (r.perSol || 1)) * (x.feeBps != null ? 0.9875 / (1 - x.feeBps / 1e4) : 1), 0)) }   // a token pair pays in its token: counted in SOL (perSol)
      return r
    }
  }
  function hookAll() { wrapTrade(window.PumpLaunch); wrapTrade(window.DzzTrade); wrapTrade(window.MeteoraLaunch); hookLaunch(); hookMeteora() }
  // a Meteora launch starts the tasks too (2026-12-22: the owner's first Meteora launch ran none: only pump.fun launches were hooked).
  // MeteoraLaunch loads when the Meteora pad is first used, so this hooks it as soon as it appears. The tasks start the
  // moment the coin is in a block (onLive, processed), not when it is confirmed and read back (2026-12-26: that cost about 3 s)
  function hookMeteora() {
    const M = window.MeteoraLaunch; if (!M || M._tasksLaunchHooked) return; M._tasksLaunchHooked = true
    const sym = () => ($('sym')?.value || '').trim().replace(/^\$+/, ''), raw = { launch: M.launch, launchFirstBlock: M.launchFirstBlock }; let inside = false
    for (const name of ['launch', 'launchFirstBlock']) {
      const f = raw[name]; if (typeof f !== 'function') continue
      M[name] = async (o, note) => {
        if (inside) return f.call(M, o, note)
        inside = true
        const c = cfg(), fb = name === 'launchFirstBlock' ? (o.wallets || []) : [], skip = String(o.owner || '') || launchPk()
        const sw = c.snipe.on ? groupWallets(c.snipe.group, skip) : [], am = (sw.length ? snipeAmounts(c.snipe, sw) : []).filter((a) => !fb.some((x) => kpAddr(x.secret) === a.pk))
        // Block 0: the Sniper's wallets buy inside the launch bundle, right after the dev buy, so no one can be in front of them.
        // What does not fit (or could not be ready in time) buys in the next block instead
        const zero = am.length && +c.snipe.block === 0 && !fb.length && raw.launchFirstBlock, first = zero ? am.slice(0, 8) : [], rest = zero ? am.slice(8) : am
        let S = null, live = null
        // everything the tasks read gets warm while the wallet is signing
        try { M.prewarmWallets?.([...sw, ...buyKeys(c).flatMap((k) => { const t = taskAt(c, k); return t?.on ? groupWallets(t.group, skip) : [] })].map((w) => w.secret)) } catch {}
        const begin = (x) => {
          if (!x?.mint || live) return; live = x.mint; if (begun.has(x.mint)) return
          try {
            window.DzzTrade?.seed?.(x.mint, 'meteora-dbc', x.state)
            const late = (x.dropped || []).map((d) => am.find((a) => a.pk === kpAddr(d.secret))).filter(Boolean), aim = [...rest, ...late], inn = first.filter((a) => !late.includes(a))
            if (late.length) log(`Sniper: ${late.length} wallet${late.length === 1 ? '' : 's'} could not join the launch block (${x.dropped[0].why}); buying in the next one`)
            S = aim.length ? mkSnipe(c.snipe, aim, Math.max(1, +c.snipe.block || 1)) : null
            if (S) { S.mint = x.mint; S.sig = x.signature || null; S.slot = x.slot || null; armed.add(S.mint) }
            start({ mint: x.mint, sym: sym(), devSecret: o.signerSecret || null, wallets: fb.map((w) => w.secret).filter(Boolean), launchSlot: x.slot || null, state: x.state || null, block0: !S && inn.length ? inn : null, ownIn: (+o.buySol || +o.buy || 0) + [...fb, ...inn].reduce((a, w) => a + (+w.sol || +w.buySol || 0), 0), snipe: S })
            if (S && inn.length) log(`Sniper: ${inn.length} wallet${inn.length === 1 ? '' : 's'} bought in the launch bundle (block 0)`)
            if (S) runSnipe(S)
          } catch (e) { log('Tasks could not start on the Meteora launch: ' + String(e.message || e).slice(0, 120)) }
        }
        try {
          const o2 = { ...o, onLive: (x) => { try { o.onLive?.(x) } catch {} begin(x) } }
          const r = zero ? await raw.launchFirstBlock.call(M, { ...o2, wallets: first.map(({ secret, sol }) => ({ secret, sol })), soft: true }, note) : await f.call(M, o2, note)
          begin(r?.mint ? { ...r, slot: r.slot || null } : null)
          // a Block 0 buy that was refused on its own: it is not counted as yours, and it tries again now
          const miss = (r?.results || []).filter((x) => !x.ok).map((x) => first.find((a) => a.pk === x.address)).filter(Boolean)
          if (miss.length && R && R.mint === r.mint) {
            R.ownIn = Math.max(0, R.ownIn - miss.reduce((a, w) => a + w.sol, 0)); log(`Sniper: ${miss.length} wallet${miss.length === 1 ? '' : 's'} did not get in with the launch (${String(r.results.find((x) => !x.ok).error || '').slice(0, 80)}); buying now`)
            const S2 = mkSnipe(c.snipe, miss, 1); S2.mint = r.mint; S2.slot = r.slot || null; if (!R.snipe || R.snipe.done) R.snipe = S2; runSnipe(S2)
          }
          return r
        } finally { inside = false }
      }
    }
  }
  setInterval(() => { if (!window.MeteoraLaunch?._tasksLaunchHooked) hookAll() }, 1000)
  const solPair = (o) => !o.quoteCoin && (!o.pair || o.pair === 'SOL')
  let inLaunch = false
  function hookLaunch() {
    const P = window.PumpLaunch; if (!P || P._tasksLaunchHooked) return; P._tasksLaunchHooked = true
    const sym = () => ($('sym')?.value || '').trim().replace(/^\$+/, '')
    const wrap = (name) => { const f = P[name]; if (!f) return; P[name] = async (o, note) => {
      if (inLaunch) return f(o, note)   // our own re-route below, already handled
      inLaunch = true
      let S = null
      try {
        const c = cfg(), sw = c.snipe.on ? groupWallets(c.snipe.group, String(o.owner || '') || launchPk()) : [], am = sw.length ? snipeAmounts(c.snipe, sw) : []
        let o2 = { ...o }, block0 = null
        if (am.length) {
          if (+c.snipe.block === 0) {
            // Block 0: the Sniper's wallets go into the launch bundle itself, after the dev buy and the launch mode's wallets
            const fbW = name === 'launchFirstBlock' ? (o.wallets || []) : [], add = am.filter((a) => !fbW.some((x) => kpAddr(x.secret) === a.pk))
            if (!solPair(o) || !o.signMint || !o.mint || o.split?.length) log("Sniper: block 0 needs a SOL-paired launch without a fee split: it aims at block 1 instead")
            else if (fbW.length + add.length > 24) log('Sniper: the launch block holds at most 24 wallets: it aims at block 1 instead')
            else { o2.wallets = [...fbW, ...add.map(({ secret, sol }) => ({ secret, sol }))]; block0 = add }
            if (!block0) S = mkSnipe(c.snipe, am, 1)
          } else S = mkSnipe(c.snipe, am, +c.snipe.block)
        }
        if (S) {
          S.mint = o.mint || null; if (S.mint) armed.add(S.mint)
          const before = name === 'launchFirstBlock' ? (o.wallets || []).filter((w) => +w.sol > 0).map((w) => +w.sol) : []
          S.plannedIn = (+o.buy || 0) + before.reduce((a, x) => a + x, 0)
          // built and signed now, on the curve the launch will leave: nothing waits once the launch lands (SOL pair, address known)
          if (solPair(o) && o.mint && P.prepareBuys) S.prep = P.prepareBuys({ mint: o.mint, creator: o.owner, wallets: am.map(({ secret, sol }) => ({ secret, sol })), devBuy: +o.buy || 0, before, feeBps: o.feeBps, slippage: 25 }).catch((e) => { log('Sniper: could not build ahead (' + String(e.message || e).slice(0, 80) + '), it builds when it fires'); return null })
          o2.onSent = (sig, mint) => { try { o.onSent?.(sig, mint) } catch {} if (S.sig) return; S.sig = sig; S.mint ||= mint; armed.add(S.mint); runSnipe(S) }
        }
        let live = false
        const begin = (r) => { try {
          if (!r?.mint || live) return; live = true; if (begun.has(r.mint)) return
          window.DzzTrade?.seed?.(r.mint, 'pump')
          start({ mint: r.mint, sym: sym(), devSecret: o.signerSecret || null, wallets: (window.DzzFB?.picked?.() || []).map((x) => x.w.secretKey), ownIn: (+o2.buy || 0) + (o2.wallets || []).reduce((a, w) => a + (+w.sol || 0), 0), snipe: S, block0, launchSlot: r.slot || null })
        } catch {} }
        o2.onLive = (x) => { try { o.onLive?.(x) } catch {} begin(x) }
        const r = block0 && name === 'launch' ? await P.launchFirstBlock(o2, note) : await f(o2, note)
        begin(r)
        return r
      } catch (e) { if (S) { S.cancel = true; S.state = 'the launch failed, nothing sent' } throw e }
      finally { inLaunch = false }
    } }
    wrap('launch'); wrap('launchFirstBlock')
  }
  addEventListener('DOMContentLoaded', () => { hookAll(); setTimeout(mount, 50) })
  addEventListener('hashchange', () => { if (location.hash.startsWith('#launch')) { mount(); paint() } })
  // a different draft picked: its own task settings
  addEventListener('storage', (e) => { if (e.key === 'dzz-launch-active') { closeSheet(); paint() } })
  document.addEventListener('click', (e) => { if (e.target.closest('#lxList [data-id], #lxNew, #lxPlus')) setTimeout(() => { closeSheet(); paint() }, 50); if (e.target.closest('#pair, #tlist')) setTimeout(paint, 60) })
  // the launch page calls this right after every Meteora launch (2026-12-23: a launch that ran unwrapped, because the engine loaded
  // between two checks of the 1 s hook, started no tasks and the Buy task never bought). Starts once per coin: a no-op when the
  // wrapped launch already started them.
  // pre-swap at Launch (token-paired Meteora launches): each Buy task's queue is drawn now, every wallet's first buy is swapped into the
  // pair token while the coin is being created (MeteoraLaunch.preswap), and the runner uses these same queues, so each buy goes in at
  // once with the pair token already in the wallet. Started tasks only (a task waiting for its key draws its queue when it starts).
  const preQ = {}
  const takePreQ = (k) => { const e = preQ[k]; delete preQ[k]; return e && e.draft === draftId() && Date.now() - e.at < 15 * 60e3 ? e.q : null }
  function preswap(quote) {
    const M = window.MeteoraLaunch; if (!M?.preswap || !quote?.mint) return
    const c = cfg(), first = []
    for (const k of buyKeys(c)) {
      const t = taskAt(c, k); if (!t?.on || t.start === 'key') continue
      const ws = groupWallets(t.group); if (!ws.length) continue
      const q = buyQueue(t, ws); preQ[k] = { draft: draftId(), q, at: Date.now() }
      for (const x of q) if (!first.some((f) => f.pk === x.w.pk)) first.push({ pk: x.w.pk, secret: x.w.secret, sol: x.sol })
    }
    if (c.snipe.on && c.snipe.group) for (const a of snipeAmounts(c.snipe, groupWallets(c.snipe.group))) { if (!first.some((f) => f.pk === a.pk)) { first.push({ pk: a.pk, secret: a.secret, sol: a.sol }); snipeQ.am.set(a.pk, a.sol) } }
    if (!first.length) return
    log(`Buy tasks: swapping ${first.length} wallet${first.length === 1 ? '' : 's'} into ${quote.symbol || 'the pair token'} while the coin is created`)
    M.preswap({ quote, wallets: first.map(({ secret, sol }) => ({ secret, sol })) }).then((r) => {
      const bad = r.filter((x) => x.error); if (bad.length) log(`Pre-swap: ${bad.length} wallet${bad.length === 1 ? '' : 's'} not swapped (${bad[0].error}); those buy with a swap when their turn comes`)
    }).catch((e) => log('Pre-swap failed: ' + String(e?.message || e).slice(0, 110) + '; the buys swap when their turn comes'))
  }
  function launched({ mint, sym, devSecret, ownIn }) {
    if (!mint || begun.has(mint) || (R && R.mint === mint)) return
    const c = cfg(); if (!any(c)) return
    const sw = c.snipe.on ? groupWallets(c.snipe.group, devSecret ? kpAddr(devSecret) : launchPk()) : [], am = sw.length ? snipeAmounts(c.snipe, sw) : []
    const S = am.length ? mkSnipe(c.snipe, am, Math.max(1, +c.snipe.block || 1)) : null
    if (S) { S.mint = mint; armed.add(mint) }
    start({ mint, sym: sym || '', devSecret: devSecret || null, wallets: [], ownIn: +ownIn || 0, snipe: S })
    if (S) runSnipe(S)
  }
  window.DzzTasks = {
    start, stop, launched, preswap,
    running: () => (R ? { mint: R.mint, outside: R.outside, unit: R.unit || 'SOL', buy: R.buys[0] && { n: R.buys[0].n, spent: R.buys[0].spent, paused: R.buys[0].paused, done: R.buys[0].done }, buys: R.buys.map((B) => ({ name: B.name, n: B.n, of: B.queue.length, spent: B.spent, paused: B.paused, waiting: B.waiting, done: B.done })), snipe: R.snipe && { state: R.snipe.state, done: R.snipe.done } } : null),
    // keys: start / pause / resume and stop for Buy task i (0 = the first)
    pauseBuy: (i = 0) => toggleBuy(i), stopBuy: (i = 0) => stopBuy(i), startBuy: (i = 0) => { const B = buyAt(i); if (B?.waiting) toggleBuy(i) },
    devSell, speed: () => sp(), watch, unwatch, dumpAll: (ask = true) => dumpAll(ask),
    // the running view, one line per task, into any element (the Live screen mounts it under its chart)
    mountStatus: (el) => statusMount(el, false), edit: (key, anchor) => openSheet(key, anchor),
    // trades on the running coin that did NOT go through PumpLaunch / DzzTrade buyBundle / sellBundle (those are counted already)
    noteOwn: ({ buySol = 0, sellSol = 0, mint } = {}) => { if (!R || (mint && mint !== R.mint)) return false; R.ownIn += Math.max(0, +buySol || 0); R.ownOut += Math.max(0, +sellSol || 0) / 0.9875; return true },
    // keybinds when no runner is on a coin: (action: 'dump' | 'dev', pct) => handled? The Live screen sets it.
    onKeyFallback: null,
  }
})()
