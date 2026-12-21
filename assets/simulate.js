// dzz Simulate (BlockX's Simulate, for pump.fun): plays the open draft's own buys on pump.fun's curve, in the order dzz would
// send them, and shows what comes out: a market cap chart over time with your buys marked, the opening market cap, how much
// of the curve you fill, the supply bought in the launch block and held at the end, the SOL it costs, and every wallet's line.
//   What it plays: the dev buy (launch block), the launch mode's wallets (First block: launch block / Blocks: one block after
//   another / Spread: one by one, the gap random in your range), the Buy task (amount random in its range, wait random in its
//   range, rounds, budget, stop at MC) and the Sell-the-dev-wallet task. Nothing else trades: no other bots, no priority fees,
//   no failed transactions, so Dump / Counter-sell / Stop buying (they wait for outside buyers) never fire here.
//   Re-roll draws the random parts again (gaps, Buy task amounts). Nothing is sent and nothing is read from Solana.
// The maths is pump.fun's (pump-sdk 4.1.0 getBuyTokenAmountFromSolAmount / getSellSolAmountFromTokenAmount), with the same
// margins the launcher uses (dev buy: 2 % + creator fee held back; other buys ask for 0.5 % fewer tokens than the quote).
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

  // ---------------------------------------------------------------- pump.fun's fresh curve (raw units: lamports, token base units)
  const SUPPLY = 1e15                 // 1,000,000,000 tokens × 1e6
  const VT0 = 1_073_000_000e6         // initialVirtualTokenReserves
  const VS0 = 30e9                    // initialVirtualSolReserves: 30 SOL
  const RT0 = 793_100_000e6           // initialRealTokenReserves: the curve is complete (graduates) when these are all sold, ~85 SOL real
  // pump.fun's fee on a fresh coin (the lowest market cap tier of its fee config): protocol 0.95 % + creator 0.30 % = 1.25 %,
  // charged on top of what goes into the curve, on buys and sells. A creator fee picked in the launch card (feeBps) replaces
  // the 0.30 %. These are not read live here: if pump.fun changes its tiers the figures move a little.
  const PROTOCOL_BPS = 95, CREATOR_BPS = 30
  const SLOT = 0.4                    // seconds a Solana block takes
  const WINDOWS = [[60, '1m'], [300, '5m'], [900, '15m'], [1800, '30m'], [3600, '1h']]
  const BUCKETS = [[1, '1s'], [5, '5s'], [15, '15s'], [30, '30s'], [60, '1m']]
  const MAX_BARS = 1200
  const ROLE = { dev: ['Dev', 'D', '#c9a7ff'], bundle: ['Bundle', 'B', '#6f9bff'], spread: ['Spread', 'S', '#f2c46d'], buyer: ['Buyer', 'T', '#4ed8be'] }

  const curve = (creatorBps) => ({ vT: VT0, vS: VS0, rT: RT0, rS: 0, f: (PROTOCOL_BPS + (creatorBps || CREATOR_BPS)) / 1e4, cb: creatorBps || 0, done: false })
  const mcOf = (c) => (c.vS / c.vT) * SUPPLY / 1e9                 // market cap in SOL
  function take(c, out) {                                           // move the curve by a buy of `out` tokens
    const net = (c.vS * out) / (c.vT - out)
    c.vT -= out; c.rT -= out; c.vS += net; c.rS += net
    if (c.rT <= 1) { c.rT = 0; c.done = true }
    return net
  }
  // a buy of `sol` SOL: tokens out, SOL that leaves the wallet (what goes in + the fee)
  function buy(c, sol, dev) {
    const lam = Math.floor(Math.max(0, sol) * 1e9); if (c.done || lam <= 0) return null
    let out
    if (dev) { const net = (lam * (10000 - 200 - c.cb)) / 10000; out = c.vT - (c.vT * c.vS) / (c.vS + net) }
    else { const inp = ((lam - 1) * 1e4) / (1e4 + c.f * 1e4); out = ((inp * c.vT) / (c.vS + inp)) * 0.995 }
    if (out >= c.rT) out = c.rT
    if (!(out > 0)) return null
    const net = take(c, out)
    return { tokens: out, spent: (net * (1 + c.f)) / 1e9, fee: (net * c.f) / 1e9 }
  }
  function sell(c, tokens) {
    if (!(tokens > 0)) return null
    const gross = (c.vS * tokens) / (c.vT + tokens)
    c.vT += tokens; c.rT += tokens; c.vS -= gross; c.rS -= gross
    return { tokens, got: (gross * (1 - c.f)) / 1e9, fee: (gross * c.f) / 1e9 }
  }
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

  // ---------------------------------------------------------------- the draft's settings, as the launch would use them
  const usd = () => window.dzzSolUsd || (typeof solUsd === 'number' && solUsd) || 0
  const wallets = () => { try { return ((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => w.publicKey && w.secretKey && !w.archived) } catch { return [] } }
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  function taskCfg() {
    let all = {}, id = '_'; try { all = JSON.parse(localStorage.getItem('dzz-tasks') || '{}'); id = localStorage.getItem('dzz-launch-active') || '_' } catch {}
    const a = all[id] || {}
    return { dev: { on: false, when: 'time', secs: 30, mcK: 20, pct: 100, ...a.dev }, buy: { on: false, group: '', each: 0.1, max: 0, gapMin: 2, gapMax: 5, rounds: 1, budget: 1, stopK: 0, ...a.buy },
      waits: !!(a.dump?.on || a.counter?.on || a.stopBuy?.on) }
  }
  function gather() {
    const v = typeof venue === 'string' ? venue : 'pump', pr = typeof pair === 'string' ? pair : 'SOL'
    const fbOn = !!window.DzzFB?.active?.(), mode = fbOn ? window.DzzFB.mode() : 'dev'
    const picked = fbOn ? (window.DzzFB.picked() || []).filter((x) => +x.sol > 0).map((x) => ({ addr: x.w.publicKey, name: x.w.name || '', sol: +x.sol })) : []
    const blocks = +($('fbBlocks')?.querySelector('button.on')?.dataset.v || 2)
    const lo = Math.max(0, +$('fbMin')?.value || 0), hi = Math.max(lo, +$('fbMax')?.value || lo)
    const t = taskCfg(), all = wallets()
    let buyers = []
    if (t.buy.on && t.buy.group) { const want = new Set(window.DzzWalletGroups?.inGroup(t.buy.group) || []); buyers = all.filter((w) => want.has(w.publicKey)).map((w) => ({ addr: w.publicKey, name: w.name || '' })) }
    return { venue: v, pair: pr, dev: Math.max(0, +$('buy')?.value || 0), mode, picked, blocks, lo, hi, tasks: t, buyers,
      creatorBps: v === 'pump' && typeof feeBps === 'number' && feeBps > 0 ? feeBps : 0, name: ($('name')?.value || '').trim(), sym: ($('sym')?.value || '').trim().replace(/^\$+/, '') }
  }

  // ---------------------------------------------------------------- the simulation
  function simulate(s, seed) {
    const R = rng(seed), c = curve(s.creatorBps), startMc = mcOf(c), trades = [], W = new Map()
    const who = (key, name, addr, role) => { let w = W.get(key); if (!w) W.set(key, (w = { key, name, addr, roles: new Set(), solIn: 0, solOut: 0, tokIn: 0, tokOut: 0, buys: 0, sells: 0 })); w.roles.add(role); return w }
    const doBuy = (t, key, name, addr, role, sol) => {
      const m0 = mcOf(c), r = buy(c, sol, role === 'dev'); if (!r) return null
      const w = who(key, name, addr, role); w.solIn += r.spent; w.tokIn += r.tokens; w.buys++
      trades.push({ t, key, role, side: 'buy', sol: r.spent, fee: r.fee, tokens: r.tokens, m0, m1: mcOf(c) }); return r
    }
    // the launch mode's buys at fixed times (fb.js: First block = the launch bundle; Blocks = one group per block; Spread = one by one)
    const ev = []
    if (s.dev > 0) ev.push({ t: 0, key: 'dev', name: 'Dev wallet', addr: '', role: 'dev', sol: s.dev })
    const l = s.picked
    if (s.mode === 'first') l.forEach((x) => ev.push({ t: 0, key: x.addr, name: x.name, addr: x.addr, role: 'bundle', sol: x.sol }))
    else if (s.mode === 'blocks') { const n = Math.min(s.blocks, l.length) || 1; l.forEach((x, i) => ev.push({ t: Math.floor((i * n) / l.length) * SLOT, key: x.addr, name: x.name, addr: x.addr, role: 'bundle', sol: x.sol })) }
    else if (s.mode === 'spread') { let t = SLOT; l.forEach((x, i) => { if (i) t += s.lo + R() * (s.hi - s.lo); ev.push({ t, key: x.addr, name: x.name, addr: x.addr, role: 'spread', sol: x.sol }) }) }
    ev.sort((a, b) => a.t - b.t)
    // the tasks: read every second from the moment the coin is live (tasks.js tick)
    const b = s.tasks.buy, B = b.on && s.buyers.length && +b.each > 0 && +b.budget > 0 ? { list: s.buyers, i: 0, n: 0, spent: 0, nextAt: SLOT, done: false, total: s.buyers.length * Math.max(1, b.rounds | 0), why: '' } : null
    const d = s.tasks.dev, D = d.on && s.dev > 0 ? { done: false } : null
    let k = 0, tick = 0
    const busy = () => k < ev.length || (B && !B.done)
    for (let guard = 0; guard < 20000; guard++) {
      const nE = k < ev.length ? ev[k].t : Infinity
      const nT = c.done ? Infinity : (B && !B.done) || (D && !D.done && (d.when === 'time' || busy())) ? tick : Infinity
      if (nE === Infinity && nT === Infinity) break
      if (nE <= nT) { const e = ev[k++]; if (!c.done) doBuy(e.t, e.key, e.name, e.addr, e.role, e.sol); continue }
      if (tick > 3600) break
      const mcK = usd() ? (mcOf(c) * usd()) / 1000 : null
      if (B && !B.done && tick >= B.nextAt) {
        const why = B.n >= B.total ? 'every round done' : B.spent >= b.budget - 1e-9 ? 'budget reached' : +b.stopK && mcK != null && mcK >= +b.stopK ? `market cap reached $${b.stopK}K` : ''
        if (why) { B.done = true; B.why = why }
        else {
          const lo = Math.max(0, +b.each || 0), hi = +b.max > lo ? +b.max : lo, sol = Math.round(Math.min(lo + R() * (hi - lo), b.budget - B.spent) * 1e4) / 1e4
          if (sol < 0.001) { B.done = true; B.why = 'budget reached' }
          else {
            const x = B.list[B.i % B.list.length]; B.i++; B.n++
            doBuy(tick, x.addr, x.name, x.addr, 'buyer', sol); B.spent += sol
            const g0 = Math.max(0, +b.gapMin || 0), g1 = Math.max(g0, +b.gapMax || g0); B.nextAt = tick + g0 + R() * (g1 - g0)
          }
        }
      }
      if (D && !D.done) {
        const due = d.when === 'time' ? tick >= +d.secs : mcK != null && mcK >= +d.mcK
        if (due) {
          D.done = true; const w = W.get('dev'), have = w ? w.tokIn - w.tokOut : 0, m0 = mcOf(c), r = sell(c, (have * Math.min(100, Math.max(0, +d.pct || 0))) / 100)
          if (r && w) { w.solOut += r.got; w.tokOut += r.tokens; w.sells++; trades.push({ t: tick, key: 'dev', role: 'dev', side: 'sell', sol: r.got, fee: r.fee, tokens: r.tokens, m0, m1: mcOf(c) }) }
        }
      }
      tick++
    }
    trades.sort((a, b) => a.t - b.t)
    const sum = (f) => trades.reduce((a, x) => a + f(x), 0)
    const open = trades.filter((x) => x.t === 0), held = [...W.values()].reduce((a, w) => a + (w.tokIn - w.tokOut), 0)
    return {
      startMc, trades, wallets: [...W.values()], buyTask: B, devSell: D, complete: c.done,
      openMc: open.length ? open[open.length - 1].m1 : startMc, endMc: mcOf(c), peakMc: Math.max(startMc, ...trades.map((x) => x.m1)),
      curvePct: ((RT0 - c.rT) / RT0) * 100, firstPct: (open.filter((x) => x.side === 'buy').reduce((a, x) => a + x.tokens, 0) / SUPPLY) * 100,
      heldPct: (held / SUPPLY) * 100, spent: sum((x) => (x.side === 'buy' ? x.sol : 0)), back: sum((x) => (x.side === 'sell' ? x.sol : 0)), fees: sum((x) => x.fee),
      lastT: trades.length ? trades[trades.length - 1].t : 0, realSol: c.rS / 1e9,
    }
  }

  // ---------------------------------------------------------------- formatting
  const money = (sol) => { const u = usd(); if (!u) return (sol >= 100 ? sol.toFixed(0) : sol.toFixed(1)) + ' SOL'; const v = sol * u; return '$' + (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(1) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v.toFixed(0)) }
  const solf = (n) => (n >= 100 ? n.toFixed(1) : n >= 10 ? n.toFixed(2) : n.toFixed(3))
  const tokf = (raw) => { const n = raw / 1e6; return n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(0) }
  const pct = (n) => (n >= 10 ? n.toFixed(1) : n.toFixed(2)) + '%'
  const clock = (t) => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') }
  const span = (t) => (t < 1 ? 'all in the launch block' : t < 90 ? `over ${t < 10 ? t.toFixed(1) : Math.round(t)} s` : `over ${clock(t)}`)
  const MODES = { dev: 'Dev only', first: 'First block', blocks: 'Blocks', spread: 'Spread' }

  // ---------------------------------------------------------------- styles
  const st = document.createElement('style')
  st.textContent = `
.sm-back { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 14px; background: rgba(0,0,0,.6); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); animation: smfade .18s ease-out; }
.sm-back[hidden] { display: none; } .sm-back.out { animation: smfade .14s ease-in reverse forwards; } .sm-back.out .sim-p { animation: smrise .14s ease-in reverse forwards; }
@keyframes smfade { from { opacity: 0 } } @keyframes smrise { from { opacity: 0; transform: translateY(6px) } }
.sim-p { width: min(1180px, 100%); max-height: calc(100vh - 28px); display: flex; flex-direction: column; border-radius: 12px; border: 1px solid #1f2024; background: #121212; box-shadow: 0 40px 100px -30px #000; animation: smrise .24s cubic-bezier(.2,.8,.2,1); color: #f0f5f5; font-family: var(--ui); }
.sm-h { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid #1f2024; }
.sm-h h3 { margin: 0; font: 600 16px/24px var(--head); color: #f0f5f5; } .sm-h .sub { font: 400 12.5px var(--ui); color: #676e70; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.sm-h .sub b { color: #c8ccce; font-weight: 500; } .sm-h .sp { flex: 1; }
.sm-h .btn { height: 32px; border-radius: 8px; } .sm-h .btn[disabled] { opacity: .35; pointer-events: none; } .sm-h .iconbtn { width: 30px; height: 30px; }
.sm-cav { display: flex; align-items: center; gap: 8px; padding: 8px 16px; border-bottom: 1px solid #1f2024; background: #0e0e0f; font: 400 12px/16px var(--ui); color: #676e70; }
.sm-cav svg { width: 14px; height: 14px; flex: none; stroke: #676e70; fill: none; stroke-width: 1.8; }
.sm-b { overflow: auto; padding: 14px 16px 16px; display: grid; gap: 12px; }
.sm-stats { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
.sm-st { padding: 10px 12px; border-radius: 8px; border: 1px solid #1f2024; background: #0e0e0f; min-width: 0; }
.sm-st span { display: block; font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; white-space: nowrap; }
.sm-st b { display: block; margin-top: 4px; font: 500 17px/22px var(--mono); color: #f0f5f5; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sm-st small { display: block; margin-top: 2px; font: 400 11.5px/15px var(--ui); color: #676e70; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sm-st .bar { height: 3px; border-radius: 3px; background: #1f2024; margin-top: 7px; overflow: hidden; } .sm-st .bar i { display: block; height: 100%; background: var(--acc); }
.sm-chart { border: 1px solid #1f2024; border-radius: 8px; background: #0a0a0a; overflow: hidden; }
.sm-tb { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 10px; border-bottom: 1px solid #1f2024; }
.sm-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 7px; border: 1px solid #1f2024; background: #0e0e0f; }
.sm-seg button { all: unset; cursor: pointer; padding: 3px 8px; border-radius: 5px; font: 500 12px/16px var(--mono); color: #676e70; transition: color .15s, background .15s; }
.sm-seg button:hover { color: #c8ccce; } .sm-seg button.on { background: #1f2024; color: #f0f5f5; } .sm-seg button[disabled] { opacity: .3; cursor: default; color: #676e70; background: none; }
.sm-tb .lbl { font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; }
.sm-key { display: flex; gap: 10px; align-items: center; font: 400 12px var(--ui); color: #676e70; }
.sm-key i { display: inline-grid; place-items: center; width: 14px; height: 14px; border-radius: 50%; font: 600 8.5px/1 var(--mono); color: #0a0a0a; font-style: normal; margin-right: 4px; vertical-align: -2px; }
.sm-tb .sp { flex: 1; } .sm-tb .mc { font: 500 12px var(--mono); color: #c8ccce; } .sm-tb .mc em { font-style: normal; color: #676e70; }
.sm-cv { position: relative; height: 296px; } .sm-cv canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.sm-tip { position: absolute; pointer-events: none; z-index: 2; min-width: 150px; padding: 8px 10px; border-radius: 8px; border: 1px solid #1f2024; background: rgba(18,18,18,.96); font: 400 11.5px/17px var(--mono); color: #c8ccce; box-shadow: 0 10px 30px -10px #000; }
.sm-tip[hidden] { display: none; } .sm-tip b { color: #f0f5f5; font-weight: 500; } .sm-tip .h { color: #676e70; font-family: var(--ui); margin-bottom: 3px; } .sm-tip .r { display: flex; justify-content: space-between; gap: 12px; }
.sm-tbl { border: 1px solid #1f2024; border-radius: 8px; background: #0e0e0f; overflow: auto; max-height: 238px; }
.sm-tbl table { width: 100%; border-collapse: collapse; font: 400 12.5px var(--ui); }
.sm-tbl th { position: sticky; top: 0; background: #0e0e0f; text-align: left; font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; padding: 9px 12px; border-bottom: 1px solid #1f2024; white-space: nowrap; z-index: 1; }
.sm-tbl td { padding: 8px 12px; border-bottom: 1px solid #17181b; color: #c8ccce; white-space: nowrap; background: #0a0a0a; }
.sm-tbl tbody tr:hover td { background: #101012; }
.sm-tbl .r { text-align: right; } .sm-tbl td.r { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.sm-tbl td b { color: #f0f5f5; font-weight: 500; } .sm-tbl td code { margin-left: 8px; font: 400 11.5px var(--mono); color: #676e70; }
.sm-tbl tfoot td { position: sticky; bottom: 0; background: #0e0e0f; border-bottom: 0; border-top: 1px solid #1f2024; color: #f0f5f5; }
.sm-tbl .neg { color: #676e70; }
.sm-role { display: inline-flex; align-items: center; gap: 5px; margin-right: 4px; font: 500 11.5px var(--ui); color: #c8ccce; } .sm-role i { width: 6px; height: 6px; border-radius: 50%; }
.sm-empty { display: grid; justify-items: center; gap: 8px; padding: 70px 20px 76px; text-align: center; }
.sm-empty .o { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: #0a0a0a; border: 1px solid #1f2024; }
.sm-empty .o svg { width: 18px; height: 18px; stroke: #676e70; fill: none; stroke-width: 1.8; }
.sm-empty b { font: 500 14px/20px var(--ui); color: #f0f5f5; max-width: 520px; } .sm-empty small { font: 400 12.5px/18px var(--ui); color: #676e70; max-width: 480px; }
.sm-foot { font: 400 11.5px/16px var(--ui); color: #676e70; }
@media (max-width: 980px) { .sm-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); } .sm-key { display: none; } }
@media (max-width: 560px) { .sm-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }`
  document.head.appendChild(st)

  // ---------------------------------------------------------------- the panel
  const INFO = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>'
  let back = null, S = null, seed = 1, res = null, win = 300, bk = 1, view = null, hov = -1
  function build() {
    if (back) return
    back = document.createElement('div'); back.className = 'sm-back'; back.id = 'smBack'; back.hidden = true
    back.innerHTML = `<div class="sim-p" role="dialog" aria-label="Simulate launch"><div class="sm-h"><h3>Simulate launch</h3><span class="sub" id="smSub"></span><span class="sp"></span>
        <button type="button" class="btn sm" id="smRoll" title="Draw the random parts again"><svg class="ic sm" viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:1.8"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>Re-roll</button>
        <button type="button" class="iconbtn" id="smX" aria-label="Close"><svg class="ic sm"><use href="/assets/icons.svg#close"/></svg></button></div>
      <div class="sm-cav">${INFO}<span id="smCav">A projection on pump.fun's curve: your trades land in order with no other bots, priority fees or failed transactions.</span></div>
      <div class="sm-b" id="smBody"></div></div>`
    document.body.appendChild(back)
    $('smX').onclick = close
    $('smRoll').onclick = () => { seed = (Math.random() * 2 ** 31) | 0; run(false) }
    back.addEventListener('mousedown', (e) => { if (e.target === back) close() })
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && back && !back.hidden) { e.stopPropagation(); close() } }, true)
    addEventListener('resize', () => { if (back && !back.hidden && res) draw() })
  }
  function open() {
    build(); seed = (Math.random() * 2 ** 31) | 0
    back.classList.remove('out'); back.hidden = false; run(true)
  }
  function close() {
    if (!back || back.hidden || back.classList.contains('out')) return
    back.classList.add('out'); setTimeout(() => { back.hidden = true; back.classList.remove('out') }, 140)
  }
  function empty(title, why) {
    res = null
    $('smBody').innerHTML = `<div class="sm-empty"><span class="o">${INFO}</span><b>${esc(title)}</b>${why ? `<small>${esc(why)}</small>` : ''}</div>`
    $('smRoll').disabled = true
  }
  function run(first) {
    S = gather()
    $('smSub').innerHTML = `<b>${esc(S.name || 'Untitled coin')}${S.sym ? ' $' + esc(S.sym) : ''}</b> · ${esc({ pump: 'pump.fun', meteora: 'Meteora', float: 'Float', elysium: 'Elysium', etchy: 'Etchy' }[S.venue] || S.venue)} · ${esc(MODES[S.mode] || 'Dev only')}${S.tasks.buy.on ? ' · Buy task' : ''}${S.tasks.dev.on ? ' · Dev sell' : ''}`
    $('smCav').textContent = "A projection on pump.fun's curve: your trades land in order with no other bots, priority fees or failed transactions." + (S.tasks.waits ? ' Dump, Counter-sell and Stop buying wait for outside buyers, so they never fire here.' : '')
    if (S.venue !== 'pump') return empty('Simulate covers pump.fun for now.', 'Pick pump.fun as the pad in the launch card to see this launch on its curve.')
    if (S.pair !== 'SOL') return empty('Simulate covers the SOL pair for now.', 'Switch Paired with to SOL in the launch card.')
    const bOk = S.tasks.buy.on && S.buyers.length && +S.tasks.buy.each > 0 && +S.tasks.buy.budget > 0
    if (!(S.dev > 0) && !S.picked.length && !bOk) {
      const why = S.tasks.buy.on && !S.buyers.length ? (S.tasks.buy.group ? `The Buy task's group ${S.tasks.buy.group} has no wallets with keys in this browser.` : 'The Buy task is on but has no group of wallets picked.') : S.mode !== 'dev' ? 'The launch mode has no wallets picked with an amount yet.' : ''
      return empty('No buys to simulate: set a dev buy, or a launch mode with wallets, or turn on the Buy task.', why)
    }
    $('smRoll').disabled = false
    res = simulate(S, seed)
    if (first || win < res.lastT) { win = (WINDOWS.find(([w]) => w >= res.lastT * 1.08 + 5) || WINDOWS[WINDOWS.length - 1])[0]; bk = { 60: 1, 300: 1, 900: 5, 1800: 15, 3600: 30 }[win] }
    paint()
  }
  function paint() {
    hov = -1
    const r = res, bt = r.buyTask, nIn = r.trades.length
    const stat = (k, v, s, bar) => `<div class="sm-st"><span>${k}</span><b>${v}</b>${bar != null ? `<div class="bar"><i style="width:${Math.min(100, bar).toFixed(1)}%"></i></div>` : `<small>${s}</small>`}</div>`
    const after = r.trades.filter((x) => x.t > win).length
    $('smBody').innerHTML = `<div class="sm-stats">
        ${stat('Opening MC', money(r.openMc), `from ${money(r.startMc)} before launch`)}
        ${stat('Curve filled', pct(r.curvePct), '', r.curvePct)}
        ${stat('First block', pct(r.firstPct), 'of supply, in the launch block')}
        ${stat('Held at end', pct(r.heldPct), `of supply, ${r.wallets.length} wallet${r.wallets.length === 1 ? '' : 's'}`)}
        ${stat('SOL spent', solf(r.spent), `${solf(r.fees)} fees${r.back ? ` · ${solf(r.back)} back` : ''}`)}
        ${stat('Trades', String(nIn), span(r.lastT))}
      </div>
      <div class="sm-chart"><div class="sm-tb">
          <div class="sm-seg" id="smWin">${WINDOWS.map(([w, l]) => `<button type="button" data-w="${w}"${w === win ? ' class="on"' : ''}>${l}</button>`).join('')}</div>
          <div class="sm-seg" id="smBk">${BUCKETS.map(([b, l]) => `<button type="button" data-b="${b}"${b === bk ? ' class="on"' : ''}${win / b > MAX_BARS || win / b < 10 ? ' disabled' : ''}>${l}</button>`).join('')}</div>
          <div class="sm-key">${[...new Set(r.trades.map((x) => x.role))].map((k) => `<span><i style="background:${ROLE[k][2]}">${ROLE[k][1]}</i>${ROLE[k][0]}</span>`).join('')}${r.trades.some((x) => x.side === 'sell') ? '<span><i style="background:#f26d7e">S</i>Sell</span>' : ''}</div>
          <span class="sp"></span>
          <span class="mc"><em>MC</em> ${money(r.startMc)} <em>→</em> ${money(r.endMc)}${r.peakMc > r.endMc * 1.001 ? ` <em>· peak</em> ${money(r.peakMc)}` : ''}${r.complete ? ' <em>· curve complete</em>' : ''}${after ? ` <em>· ${after} trade${after === 1 ? '' : 's'} after ${WINDOWS.find(([w]) => w === win)[1]}</em>` : ''}</span>
        </div><div class="sm-cv" id="smCv"><canvas id="smCanvas"></canvas><div class="sm-tip" id="smTip" hidden></div></div></div>
      <div class="sm-tbl"><table><thead><tr><th>Wallet</th><th>Role</th><th class="r">SOL in</th><th class="r">SOL out</th><th class="r">Tokens</th><th class="r">Supply</th><th class="r">Avg entry MC</th></tr></thead><tbody>${rows(r)}</tbody>
        <tfoot><tr><td><b>Total</b></td><td>${nIn} trade${nIn === 1 ? '' : 's'}</td><td class="r">${solf(r.spent)}</td><td class="r">${r.back ? solf(r.back) : '<span class="neg">–</span>'}</td><td class="r">${tokf(r.wallets.reduce((a, w) => a + w.tokIn - w.tokOut, 0))}</td><td class="r">${pct(r.heldPct)}</td><td class="r">${(() => { const t = r.wallets.reduce((a, w) => a + w.tokIn, 0); return t ? money((r.spent / (t / 1e6)) * 1e9) : '–' })()}</td></tr></tfoot></table></div>
      ${bt ? `<div class="sm-foot">Buy task: ${bt.n} of ${bt.total} buys, ${solf(bt.spent)} of ${S.tasks.buy.budget} SOL budget${bt.why ? ', stopped: ' + esc(bt.why) : bt.done ? '' : ', still going at 1 h'}.${!usd() && +S.tasks.buy.stopK ? ' The stop at market cap needs the SOL price, which is not loaded yet.' : ''}</div>` : ''}`
    $('smWin').onclick = (e) => { const b = e.target.closest('button[data-w]'); if (!b) return; win = +b.dataset.w; if (win / bk > MAX_BARS || win / bk < 10) bk = { 60: 1, 300: 1, 900: 5, 1800: 15, 3600: 30 }[win]; paint() }
    $('smBk').onclick = (e) => { const b = e.target.closest('button[data-b]'); if (!b || b.disabled) return; bk = +b.dataset.b; paint() }
    const cv = $('smCv'); cv.onmousemove = hover; cv.onmouseleave = () => { $('smTip').hidden = true; if (hov !== -1) { hov = -1; draw() } }
    draw()
  }
  function rows(r) {
    const order = { dev: 0, bundle: 1, spread: 2, buyer: 3 }
    const ws = [...r.wallets].sort((a, b) => (a.key === 'dev' ? -1 : b.key === 'dev' ? 1 : Math.min(...[...a.roles].map((x) => order[x])) - Math.min(...[...b.roles].map((x) => order[x])) || b.solIn - a.solIn))
    return ws.map((w) => {
      const held = w.tokIn - w.tokOut, avg = w.tokIn ? money((w.solIn / (w.tokIn / 1e6)) * 1e9) : '–'
      return `<tr><td><b>${esc(w.key === 'dev' ? 'Dev wallet' : w.name || short(w.addr))}</b>${w.addr ? `<code>${esc(short(w.addr))}</code>` : ''}</td>
        <td>${[...w.roles].map((k) => `<span class="sm-role"><i style="background:${ROLE[k][2]}"></i>${ROLE[k][0]}</span>`).join('')}</td>
        <td class="r">${solf(w.solIn)}</td><td class="r">${w.solOut ? solf(w.solOut) : '<span class="neg">–</span>'}</td><td class="r">${tokf(held)}</td><td class="r">${pct((held / SUPPLY) * 100)}</td><td class="r">${avg}</td></tr>`
    }).join('')
  }

  // ---------------------------------------------------------------- the chart: candles of market cap per bucket, your trades marked
  function bars() {
    const n = Math.ceil(win / bk), out = []; let last = res.startMc, j = 0
    const tr = res.trades
    for (let i = 0; i < n; i++) {
      const t1 = (i + 1) * bk, b = { i, o: last, h: last, l: last, c: last, tr: [] }
      while (j < tr.length && tr[j].t < t1) { const x = tr[j++]; b.tr.push(x); b.h = Math.max(b.h, x.m0, x.m1); b.l = Math.min(b.l, x.m0, x.m1); last = x.m1 }
      b.c = last; out.push(b)
    }
    return out
  }
  function draw() {
    const cv = $('smCanvas'); if (!cv || !res) return
    const box = cv.parentElement, W = box.clientWidth, H = box.clientHeight, dpr = Math.max(1, window.devicePixelRatio || 1)
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
    const css = getComputedStyle(document.documentElement), mono = css.getPropertyValue('--mono').trim() || 'ui-monospace, monospace'
    const UP = '#4ed8be', DN = '#f26d7e', ACC = css.getPropertyValue('--acc').trim() || '#4ed8be'
    const L = 10, Rr = 70, T = 16, B = 26, pw = W - L - Rr, ph = H - T - B
    const bs = bars(), n = bs.length, bw = pw / n
    let lo = Math.min(...bs.map((b) => b.l)), hi = Math.max(...bs.map((b) => b.h)); if (hi - lo < hi * 0.02) { hi *= 1.02; lo *= 0.98 }
    const pad = (hi - lo) * 0.14; hi += pad; lo = Math.max(0, lo - pad * 1.6)
    const y = (v) => T + ph - ((v - lo) / (hi - lo)) * ph, x = (i) => L + i * bw
    view = { bs, bw, L, T, ph, pw }
    // grid + price axis (market cap)
    const conv = usd() || 1, step = nice((hi - lo) * conv / 5) / conv
    g.font = `11px ${mono}`; g.textBaseline = 'middle'; g.textAlign = 'left'
    const tagY = y(bs[n - 1].c)
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) { const yy = Math.round(y(v)) + 0.5; g.strokeStyle = '#16171a'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, yy); g.lineTo(L + pw, yy); g.stroke(); if (Math.abs(yy - tagY) > 14) { g.fillStyle = '#676e70'; g.fillText(money(v), L + pw + 8, yy) } }
    // time axis
    const tStep = { 60: 10, 300: 60, 900: 180, 1800: 300, 3600: 600 }[win] || 60
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'
    for (let t = 0; t <= win; t += tStep) { const xx = Math.round(L + (t / win) * pw) + 0.5; g.strokeStyle = '#121316'; g.beginPath(); g.moveTo(xx, T); g.lineTo(xx, T + ph); g.stroke(); g.fillStyle = '#676e70'; g.fillText(clock(t), Math.min(Math.max(xx, L + 14), L + pw - 14), H - 8) }
    // hovered bucket
    if (hov >= 0 && hov < n) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(x(hov), T, Math.max(1, bw), ph) }
    // the price path through quiet buckets: a faint step line
    g.strokeStyle = '#2a2d33'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(L, y(bs[0].o))
    for (const b of bs) { g.lineTo(x(b.i), y(b.o)); g.lineTo(x(b.i + 1), y(b.c)) } g.stroke(); g.setLineDash([])
    // candles where something traded
    const cw = Math.max(1, Math.min(14, Math.floor(bw * 0.72)))
    for (const b of bs) {
      if (!b.tr.length) continue
      const up = b.c >= b.o, col = up ? UP : DN, cx = Math.round(x(b.i) + bw / 2)
      g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + 0.5, Math.round(y(b.h))); g.lineTo(cx + 0.5, Math.round(y(b.l))); g.stroke()
      const top = Math.round(y(Math.max(b.o, b.c))), bot = Math.round(y(Math.min(b.o, b.c)))
      g.fillStyle = col; g.fillRect(cx - Math.floor(cw / 2) + (cw > 1 ? 0 : 0.5), top, cw, Math.max(1, bot - top))
    }
    // markers: one bubble per role and side in each bucket, in lanes so they never sit on each other
    const lanesB = [], lanesS = [], R6 = 7
    for (const b of bs) {
      if (!b.tr.length) continue
      const groups = new Map(); for (const t of b.tr) { const k = t.side + ':' + t.role; groups.set(k, (groups.get(k) || 0) + 1) }
      for (const [k, cnt] of groups) {
        const [side, role] = k.split(':'), buy = side === 'buy', lanes = buy ? lanesB : lanesS, cx = x(b.i) + bw / 2
        let ln = lanes.findIndex((lx) => cx - lx >= R6 * 2 + 2); if (ln < 0) ln = lanes.length; if (ln > 3) continue
        lanes[ln] = cx
        const cy = buy ? Math.min(T + ph - R6, y(b.l) + 12 + ln * (R6 * 2 + 2)) : Math.max(T + R6, y(b.h) - 12 - ln * (R6 * 2 + 2))
        g.beginPath(); g.arc(cx, cy, R6, 0, Math.PI * 2); g.fillStyle = buy ? ROLE[role][2] : DN; g.fill()
        g.lineWidth = 1.5; g.strokeStyle = '#0a0a0a'; g.stroke()
        g.fillStyle = '#0a0a0a'; g.font = `600 ${cnt > 1 ? 8 : 9}px ${mono}`; g.textAlign = 'center'; g.textBaseline = 'middle'
        g.fillText(buy ? ROLE[role][1] + (cnt > 1 ? cnt : '') : 'S', cx, cy + 0.5)
      }
    }
    // last value tag on the axis
    const lc = bs[n - 1].c, ly = Math.round(y(lc))
    g.font = `500 11px ${mono}`; const lt = money(lc), tw = g.measureText(lt).width + 12
    g.strokeStyle = ACC; g.globalAlpha = 0.35; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(L, ly + 0.5); g.lineTo(L + pw, ly + 0.5); g.stroke(); g.setLineDash([]); g.globalAlpha = 1
    g.fillStyle = ACC; roundRect(g, L + pw + 3, ly - 9, tw, 18, 4); g.fill()
    g.fillStyle = css.getPropertyValue('--acc-ink').trim() || '#0a0a0a'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(lt, L + pw + 9, ly + 0.5)
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath() }
  function nice(v) { const p = 10 ** Math.floor(Math.log10(v || 1)), m = v / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p }
  function hover(e) {
    if (!view) return
    const r = $('smCv').getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, i = Math.floor((mx - view.L) / view.bw), tip = $('smTip')
    if (i < 0 || i >= view.bs.length || my < view.T || my > view.T + view.ph) { tip.hidden = true; if (hov !== -1) { hov = -1; draw() } return }
    if (i !== hov) { hov = i; draw() }
    const b = view.bs[i], byRole = new Map()
    for (const t of b.tr) { const k = (t.side === 'sell' ? 'Sell · ' : '') + ROLE[t.role][0], o = byRole.get(k) || { n: 0, sol: 0 }; o.n++; o.sol += t.sol; byRole.set(k, o) }
    tip.innerHTML = `<div class="h">${clock(i * bk)}${bk > 1 ? '–' + clock((i + 1) * bk) : ''}</div>
      <div class="r"><span>O</span><b>${money(b.o)}</b></div><div class="r"><span>H</span><b>${money(b.h)}</b></div><div class="r"><span>L</span><b>${money(b.l)}</b></div><div class="r"><span>C</span><b>${money(b.c)}</b></div>
      ${[...byRole].map(([k, o]) => `<div class="r" style="margin-top:3px"><span>${esc(k)} ×${o.n}</span><b>${solf(o.sol)} SOL</b></div>`).join('') || '<div class="h" style="margin:3px 0 0">no trades</div>'}`
    tip.hidden = false
    const tw = tip.offsetWidth, th = tip.offsetHeight
    tip.style.left = Math.min(r.width - tw - 6, mx + 14) + 'px'; tip.style.top = Math.max(6, Math.min(r.height - th - 6, my - th / 2)) + 'px'
    if (mx + 14 + tw > r.width - 6) tip.style.left = Math.max(6, mx - tw - 14) + 'px'
  }

  // ---------------------------------------------------------------- the button: in the launch workspace's bar, by Edit launch card
  function mount() {
    const edit = $('lxEdit'); if (!edit || $('lxSim')) return !!edit
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.id = 'lxSim'; b.title = 'See this launch played on the curve'
    b.innerHTML = '<svg class="ic sm"><use href="/assets/icons.svg#chart"/></svg>Simulate'
    b.onclick = open; edit.before(b)
    return true
  }
  addEventListener('DOMContentLoaded', () => { let n = 0; const t = setInterval(() => { if (mount() || ++n > 60) clearInterval(t) }, 100) })
  addEventListener('hashchange', () => { if (location.hash.startsWith('#launch')) mount() })
  window.DzzSimulate = { open, close, simulate: (s, sd) => simulate(s, sd ?? 1), gather }
})()
