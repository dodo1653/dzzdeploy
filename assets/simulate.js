// dzz Simulate (BlockX's Simulate, for every pad dzz launches on): plays the open draft's own buys on the venue's own curve, in
// the order dzz would send them, and shows what comes out: a market cap chart (over time, or along the curve), the opening
// market cap, how much of the curve you fill, the supply bought in the launch block and held at the end, what it costs in the
// pair's own token (and in dollars where the price is known), and every wallet's line.
//   What it plays: the dev buy (launch block), and on pump.fun's SOL pair also the launch mode's wallets (First block: launch
//   block / Blocks: one block after another / Spread: one by one, the gap random in your range), the Buy task (amount random
//   in its range, wait random in its range, rounds, budget, stop at MC) and the Sell-the-dev-wallet task. Launch modes and
//   tasks are pump.fun features (fb.js, tasks.js): on other pads only the dev buy is yours. Nothing else trades: no other
//   bots, no priority fees, no failed transactions, so Dump / Counter-sell / Stop buying (they wait for outside buyers)
//   never fire here. Re-roll draws the random parts again (gaps, Buy task amounts). Nothing is ever sent.
// The maths is in assets/simcurves.js (window.DzzCurves), checked buy by buy against the venues' SDKs (tools/simcheck.mjs):
//   pump.fun   pump-sdk 4.1.0, on the curve and fees pump.fun has on Solana now (Global, FeeConfig, QuoteControl: public reads)
//   Meteora    Dynamic Bonding Curve SDK 2.0.0, on the exact config dzz builds (MeteoraLaunch.rules) with the anti-snipe fee
//   Etchy      Etchy's own dev-buy quote (its curve lives on its server): the dev buy only, no chart
//   Float, Elysium   their curves are set inside their own programs, not in dzz's code: the panel says so, no figures
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const CURVES_JS = '/assets/simcurves.js?v=1'
  const HYPE = { mint: '98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g', decimals: 9, symbol: 'HYPE' }
  const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  // pump.fun's fresh curve when Solana can't be read (its Global account on 2026-12-21; the first fee tier: 0.95 % + 0.30 %)
  const PUMP_FALLBACK = { vT0: 1073000000000000n, vS0: 30000000000n, rT0: 793100000000000n, supply: 1000000000000000n, feeBps: 95n, creatorBps: 30n, vQ0: 0n, white: [], creatorConfigurable: true, maxCreatorBps: 100n, mayhem: false }
  const SLOT = 0.4                    // seconds a Solana block takes
  const WINDOWS = [[60, '1m'], [300, '5m'], [900, '15m'], [1800, '30m'], [3600, '1h']]
  const BUCKETS = [[1, '1s'], [5, '5s'], [15, '15s'], [30, '30s'], [60, '1m']]
  const MAX_BARS = 1200
  const ROLE = { dev: ['Dev', 'D', '#c9a7ff'], bundle: ['Bundle', 'B', '#6f9bff'], spread: ['Spread', 'S', '#f2c46d'], buyer: ['Buyer', 'T', '#4ed8be'] }
  const VNAME = { pump: 'pump.fun', meteora: 'Meteora', float: 'Float', elysium: 'Elysium', etchy: 'Etchy' }
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  // the app page's own settings: script-level let / const of app/index.html, read by name (undefined when the page lacks one)
  /* global venue, pair, feeBps, tokenPick, solUsd, mQuote, anyQ, mRate, mFee, mSnipe, mGrad, mStartSol, mStart, mPair, fPair, ePair, eFee, xVenue, xSplit, meteora */
  const APP = { venue: () => venue, pair: () => pair, feeBps: () => feeBps, tokenPick: () => tokenPick, solUsd: () => solUsd, mQuote: () => mQuote, anyQ: () => anyQ, mRate: () => mRate, mFee: () => mFee, mSnipe: () => mSnipe,
    mGrad: () => mGrad, mStartSol: () => mStartSol, mStart: () => mStart, mPair: () => mPair, fPair: () => fPair, ePair: () => ePair, eFee: () => eFee, xVenue: () => xVenue, xSplit: () => xSplit, meteora: () => meteora }
  const app = (name) => { try { return APP[name]() } catch { return undefined } }

  // ---------------------------------------------------------------- loading: the maths, the pads' public numbers, prices
  let curvesP = null
  const curves = () => (curvesP ||= window.DzzCurves ? Promise.resolve(window.DzzCurves) : new Promise((ok, no) => { const t = document.createElement('script'); t.src = CURVES_JS; t.onload = () => ok(window.DzzCurves); t.onerror = () => { curvesP = null; no(new Error('the curve maths did not load')) }; document.head.append(t) }))
  const RPCS = () => [...new Set([window.PumpLaunch?.config?.rpc, location.origin + '/api/h/rpc', 'https://solana-rpc.publicnode.com'].filter(Boolean))]
  async function accounts(keys) {                    // getMultipleAccounts on the first RPC that answers (read-only)
    for (const u of RPCS()) {
      try {
        const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [keys, { encoding: 'base64' }] }) })
        const j = await r.json(); if (j?.result?.value) return j.result.value
      } catch {}
    }
    throw new Error('Solana could not be read')
  }
  let pumpCache = null
  async function pumpState(C) {
    if (pumpCache && Date.now() - pumpCache.at < 60_000) return pumpCache
    const v = await accounts([C.PUMP.GLOBAL, C.PUMP.FEE_CONFIG, C.PUMP.QUOTE_CONTROL]), d = v.map((a) => (a ? C.unb64(a.data[0]) : null))
    if (!d[0]) throw new Error('pump.fun Global not found')
    return (pumpCache = { at: Date.now(), global: C.pumpGlobal(d[0]), feeConfig: d[1] ? C.pumpFeeConfig(d[1]) : null, quoteControl: d[2] ? C.pumpQuoteControl(d[2]) : null })
  }
  const prices = {}
  async function usdOf(mint) {                       // a token's dollar price from Jupiter's public token list
    if (mint === USDC) return 1
    if (prices[mint] && Date.now() - prices[mint].at < 120_000) return prices[mint].v
    try { const j = await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + mint)).json(); const t = (Array.isArray(j) ? j : []).find((x) => x.id === mint); if (t?.usdPrice) { prices[mint] = { at: Date.now(), v: +t.usdPrice }; return +t.usdPrice } } catch {}
    return 0
  }

  // ---------------------------------------------------------------- the draft's settings, as the launch would use them
  const usd = () => window.dzzSolUsd || app('solUsd') || 0
  const wallets = () => { try { return ((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => w.publicKey && w.secretKey && !w.archived) } catch { return [] } }
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  function taskCfg() {
    let all = {}, id = '_'; try { all = JSON.parse(localStorage.getItem('dzz-tasks') || '{}'); id = localStorage.getItem('dzz-launch-active') || '_' } catch {}
    const a = all[id] || {}
    const BUY = { on: false, group: '', mode: 'range', each: 0.1, max: 0, amts: {}, order: 'list', start: 'auto', delay: 0, gapMin: 2, gapMax: 5, rounds: 1, budget: 1, stopK: 0 }
    return { dev: { on: false, when: 'time', secs: 30, mcK: 20, pct: 100, ...a.dev }, buy: { ...BUY, ...a.buy }, buyX: (Array.isArray(a.buyX) ? a.buyX : []).map((x) => ({ ...BUY, ...x })),
      waits: !!(a.dump?.on || a.counter?.on || a.stopBuy?.on) }
  }
  function gather() {
    const v = app('venue') || 'pump', pr = app('pair') || 'SOL'
    const fbOn = !!window.DzzFB?.active?.(), mode = fbOn ? window.DzzFB.mode() : 'dev'
    const picked = fbOn ? (window.DzzFB.picked() || []).filter((x) => +x.sol > 0).map((x) => ({ addr: x.w.publicKey, name: x.w.name || '', sol: +x.sol })) : []
    const blocks = +($('fbBlocks')?.querySelector('button.on')?.dataset.v || 2)
    const lo = Math.max(0, +$('fbMin')?.value || 0), hi = Math.max(lo, +$('fbMax')?.value || lo)
    const t = taskCfg(), all = wallets()
    // every Buy task that is on, with its wallets (the group's wallets with keys here) and what each buys
    const inG = (g) => { const want = new Set(window.DzzWalletGroups?.inGroup(g) || []); return all.filter((w) => want.has(w.publicKey)).map((w) => ({ addr: w.publicKey, name: w.name || '' })) }
    const buys = [t.buy, ...t.buyX].filter((b) => b.on).map((b, i) => {
      let list = b.group ? inG(b.group) : []
      if (b.mode === 'per') list = list.map((x) => ({ ...x, amt: +b.amts?.[x.addr] || 0 })).filter((x) => x.amt > 0)
      return { cfg: b, n: i + 1, list, ok: list.length > 0 && +b.budget > 0 && (b.mode === 'per' || +b.each > 0) && b.start !== 'key' }
    })
    const buyers = buys[0]?.list || []
    const S = { venue: v, pair: pr, dev: Math.max(0, +$('buy')?.value || 0), mode, picked, blocks, lo, hi, tasks: t, buyers, buys,
      feeBps: typeof app('feeBps') === 'number' ? app('feeBps') : 0, name: ($('name')?.value || '').trim(), sym: ($('sym')?.value || '').trim().replace(/^\$+/, '') }
    if (v === 'pump') S.token = pr === 'TOKEN' ? app('tokenPick') || null : pr === 'HYPE' ? HYPE : null
    if (v === 'meteora') {
      let q = null; try { q = app('mQuote')?.() || null } catch {}
      const any = app('anyQ')
      S.m = { quote: q, rate: q ? +(app('mRate') || any?.rate || 0) : 1, fee: +app('mFee') || 100, snipe: app('mSnipe') !== false, grad: +app('mGrad') || 400, start: (() => { try { return app('mStartSol')?.() } catch { return 30 } })(), startUsd: +app('mStart') || 0,
        adv: (() => { try { return window.dzzCurveAdv?.() || null } catch { return null } })(), any: app('mPair') === 'ANY', noRoute: !!(q && q.noRoute) }
    }
    if (v === 'float') S.f = { pair: app('fPair') || 'SOL' }
    if (v === 'elysium') S.e = { pair: app('ePair') || 'HYPE', fee: +app('eFee') || 1 }
    if (v === 'etchy') S.x = { venue: app('xVenue') || 'METEORA', pair: $('xpair')?.value || '', pairText: ($('xpair')?.selectedOptions?.[0]?.textContent?.split(' ·')[0] || 'WBTC').replace(/\s*\(default\)$/, ''), tier: (() => { try { return app('xSplit')?.().tier || '' } catch { return '' } })() }
    return S
  }

  // ---------------------------------------------------------------- the venue: its curve engine, the pair's unit and price
  // -> { eng, unit, dec, qUsd, label, note, plays: { modes, buyTask, devSell }, cut } or { stop: [title, why], label }
  const bl = (label, title, why) => ({ stop: [title, why], label })
  async function venueOf(S) {
    const C = await curves()
    if (S.venue === 'pump') {
      if (S.pair === 'COIN') return bl('pump.fun · a pump.fun coin', 'Nothing of yours trades on a coin paired with another pump.fun coin.', 'dzz launches these with no dev buy and no launch mode. Their curve starts from the quote coin\'s own curve.')
      if (S.pair === 'TOKEN' && !S.token) return bl('pump.fun · any token', 'Pick the token to pair with first.', 'Choose it under Paired with in the launch card.')
      const tok = S.token, unit = tok ? tok.symbol : 'SOL', label = `pump.fun · ${unit}`
      let dec = tok ? +tok.decimals : 9
      if (!Number.isInteger(dec)) { try { const [a] = await accounts([tok.mint]); dec = C.unb64(a.data[0])[44] } catch { return bl(label, `Could not read ${unit} from Solana right now.`, 'Try again in a moment.') } }
      let st = null, note = ''
      try { st = await pumpState(C) } catch { if (tok) return bl(label, 'Could not read pump.fun from Solana right now.', 'Its pair list sets where a token-paired curve starts. Try again in a moment.') }
      let eng
      try { eng = C.pump({ global: st ? st.global : PUMP_FALLBACK, feeConfig: st?.feeConfig || null, quoteControl: st?.quoteControl || null, quoteMint: tok ? tok.mint : null, quoteDecimals: dec, feeBps: S.feeBps }) }
      catch (e) { return bl(label, String(e.message || e), 'pump.fun\'s pair list changes; pick another token.') }
      const f = eng.fees(), gl = st ? st.global : PUMP_FALLBACK
      note = `${big(Number(gl.vT0) / 1e6)} virtual tokens over ${unitf(Number(eng.startQ) / 10 ** dec)} ${unit}, ${big(Number(gl.rT0) / 1e6)} to sell. Fees now ${f.protocol / 100}% pump.fun + ${f.creator / 100}% creator${st ? ', read from pump.fun' : ' (pump.fun\'s last known numbers: Solana could not be read)'}.`
      const qUsd = tok ? (tok.mint === USDC ? 1 : +tok.price || (await usdOf(tok.mint))) : usd()
      const cut = []
      if (tok && S.mode !== 'dev') cut.push('Launch modes work on the SOL pair only, so only the dev buy plays.')
      if (tok && S.buys.length) cut.push(`On the ${unit} pair the Buy task's amounts are in ${unit}, as the real task spends them: each wallet needs that much ${unit}.`)
      if (S.buys.some((b) => b.cfg.start === 'key')) cut.push('A Buy task that starts on its key is not played (it waits for you).')
      return { eng, unit, dec, qUsd, label, note, plays: { modes: !tok, buyTask: true, devSell: true }, cut }
    }
    if (S.venue === 'meteora') {
      const m = S.m, q = m.quote, unit = q ? q.symbol || 'the token' : 'SOL', dec = q ? +q.decimals : 9
      const label = `Meteora · ${unit}${m.adv ? ' · custom curve' : ''}`
      if (m.any && !q) return bl('Meteora · any token', 'Pick the token to pair with first.', 'Search or paste it under Paired with in the launch card.')
      if (m.start == null) return bl(label, 'Reading the SOL price for the starting market cap…', 'Open Simulate again in a moment.')
      if (m.noRoute && S.dev > 0) return bl(label, `Nothing can swap SOL into ${unit}, so the launch refuses a dev buy.`, 'Set the dev buy to 0 to launch on this pair.')
      if (q && !(m.rate > 0)) return bl(label, `Reading the SOL to ${unit} rate…`, 'The curve is set in ' + unit + ' from today\'s rate. Open Simulate again in a moment.')
      let M = window.MeteoraLaunch
      if (!M?.rules) { try { M = await app('meteora')?.() } catch {} }
      if (!M?.rules) return bl(label, 'The Meteora launcher did not load.', 'Check the connection and open Simulate again.')
      let eng
      try { eng = C.dbc({ config: M.rules({ feeBps: m.fee, antiSnipe: m.snipe, graduateAt: m.grad, startAt: m.start, quoteDecimals: dec, perSol: q ? m.rate : 1, adv: m.adv }), quoteDecimals: dec }) }
      catch (e) { return bl(label, 'These Meteora settings do not make a valid curve.', String(e.message || e).slice(0, 160)) }
      const fee0 = eng.feeBpsAt(0) / 100, feeEnd = m.fee / 100, secs = Math.max(10, Math.round(+m.adv?.snipeSecs || 120))
      const sv = (n) => (q && m.rate > 0 ? unitf(n / m.rate) + ' SOL' : unitf(n) + ' ' + unit)   // a token pair reads in SOL at today's rate
      const note = `Dynamic Bonding Curve${q ? ` priced in ${unit}` : ''}: starts at a ${sv(eng.mc())} market cap; the curve fills after ${sv(eng.target())} of buying, at ${sv(m.grad * (q ? m.rate : 1))}. ` +
        (m.snipe ? `Anti-snipe fee ${fee0}% at launch, ${feeEnd}% from ${clock(secs)}; your dev buy pays ${feeEnd}%.` : `Every trade pays ${feeEnd}%.`) + (m.adv?.dynamicFee ? ' Dynamic fee on (it starts at 0).' : '')
      const qUsd = q ? (q.mint === USDC ? 1 : usd() && m.rate ? usd() / m.rate : await usdOf(q.mint)) : usd()
      const cut = []
      if (q && S.mode !== 'dev') cut.push('Launch modes play on the SOL pair only.')
      if (q && S.buys.length) cut.push(`On the ${unit} pair each Buy task buy spends SOL, swapped into ${unit} through Jupiter first at today's rate (1 SOL = ${unitf(m.rate)} ${unit}); the swap lands a moment before the buy.`)
      if (S.tasks.dev.on) cut.push('The dev sell is not played on Meteora yet.')
      if (S.buys.some((b) => b.cfg.start === 'key')) cut.push('A Buy task that starts on its key is not played (it waits for you).')
      if (q && S.dev > 0) cut.push(`Your SOL goes into ${unit} through Jupiter first; this uses today's rate (1 SOL = ${unitf(m.rate)} ${unit}).`)
      return { eng, unit, dec, qUsd, label, note, plays: { modes: !q, buyTask: true, devSell: false }, cut, devIn: q ? S.dev * m.rate : S.dev, buyRate: q ? m.rate : 1 }
    }
    if (S.venue === 'etchy') return { etchy: true, label: `Etchy · ${({ METEORA: 'Meteora', PUMP: 'pump.fun', LAUNCHLAB: 'Raydium' })[S.x.venue]} · ${S.x.pairText}` }
    if (S.venue === 'float') return bl(`Float · ${S.f.pair}`, 'Float sets this curve inside its own program, so Simulate cannot play it exactly.', 'Float picks the curve when the coin launches, from its own settings and live prices, and it changes from coin to coin. dzz\'s code does not hold it. Every trade pays 2.5%.')
    if (S.venue === 'elysium') return bl(`Elysium · ${S.e.pair}`, 'Montra sets this curve in its own launch contract, so Simulate cannot play it exactly.', `All 1B tokens go into a Uniswap v4 pool against ${S.e.pair}, at a price range Montra keeps on chain; dzz's code does not hold it. Every trade pays ${S.e.fee}%, of which Montra keeps 0.4%.`)
    return bl(VNAME[S.venue] || S.venue, 'Simulate does not know this pad yet.', '')
  }

  // ---------------------------------------------------------------- the simulation
  function simulate(S, V, seed) {
    const R = rng(seed), E = V.eng, dec = V.dec, U = 10 ** dec, startMc = E.mc(), trades = [], W = new Map(), qUsd = V.qUsd || 0
    const raw = (x) => BigInt(Math.floor(Math.max(0, x) * U + 1e-6))
    const who = (key, name, addr, role) => { let w = W.get(key); if (!w) W.set(key, (w = { key, name, addr, roles: new Set(), in: 0, out: 0, tokIn: 0n, tokOut: 0n, buys: 0, sells: 0 })); w.roles.add(role); return w }
    let over = null
    const doBuy = (t, key, name, addr, role, amt, how) => {
      const m0 = E.mc(), q0 = E.raised(), r = E.buy(raw(amt), { ...how, t }); if (!r) return null
      if (r.over) { over = { amt, fits: r.fits }; return null }
      const w = who(key, name, addr, role); w.in += Number(r.spent) / U; w.tokIn += r.tokens; w.buys++
      trades.push({ t, key, role, side: 'buy', amt: Number(r.spent) / U, fee: Number(r.fee) / U, tokens: r.tokens, m0, m1: E.mc(), q0, q1: E.raised() }); return r
    }
    // the launch mode's buys at fixed times (fb.js: First block = the launch bundle, sized on the fresh curve; Blocks = one
    // group per block, the first in the launch bundle, the rest bought on the live curve; Spread = one by one on the live curve)
    const ev = []
    const devAmt = V.devIn != null ? V.devIn : S.dev
    if (devAmt > 0) ev.push({ t: 0, key: 'dev', name: 'Dev wallet', addr: '', role: 'dev', amt: devAmt, how: S.venue === 'meteora' ? { first: true } : { dev: true } })
    const l = V.plays.modes ? S.picked : []
    if (S.mode === 'first') l.forEach((x) => ev.push({ t: 0, key: x.addr, name: x.name, addr: x.addr, role: 'bundle', amt: x.sol, how: { plan: true } }))
    else if (S.mode === 'blocks') { const n = Math.min(S.blocks, l.length) || 1; l.forEach((x, i) => { const b = Math.floor((i * n) / l.length); ev.push({ t: b * SLOT, key: x.addr, name: x.name, addr: x.addr, role: 'bundle', amt: x.sol, how: { plan: b === 0 } }) }) }
    else if (S.mode === 'spread') { let t = SLOT; l.forEach((x, i) => { if (i) t += S.lo + R() * (S.hi - S.lo); ev.push({ t, key: x.addr, name: x.name, addr: x.addr, role: 'spread', amt: x.sol, how: {} }) }) }
    ev.sort((a, b) => a.t - b.t)
    // the tasks: read every second from the moment the coin is live (tasks.js tick)
    const Bs = V.plays.buyTask ? S.buys.filter((x) => x.ok).map((x) => {
      const b = x.cfg, order = b.order === 'random' ? [...x.list].sort(() => R() - 0.5) : b.order === 'largest' && b.mode === 'per' ? [...x.list].sort((p, q) => q.amt - p.amt) : x.list
      return { b, n0: x.n, list: order, i: 0, n: 0, spent: 0, nextAt: SLOT + Math.max(0, +b.delay || 0), done: false, total: order.length * Math.max(1, b.rounds | 0), why: '' }
    }) : []
    const B = Bs[0] || null
    const d = S.tasks.dev, D = V.plays.devSell && d.on && devAmt > 0 ? { done: false } : null
    let k = 0, tick = 0
    const busy = () => k < ev.length || Bs.some((x) => !x.done)
    for (let guard = 0; guard < 20000; guard++) {
      const nE = k < ev.length ? ev[k].t : Infinity
      const nT = E.done ? Infinity : Bs.some((x) => !x.done) || (D && !D.done && (d.when === 'time' || busy())) ? tick : Infinity
      if (nE === Infinity && nT === Infinity) break
      if (nE <= nT) { const e = ev[k++]; if (!E.done) doBuy(e.t, e.key, e.name, e.addr, e.role, e.amt, e.how); continue }
      if (tick > 3600) break
      const mcK = qUsd ? (E.mc() * qUsd) / 1000 : null
      for (const B of Bs) {
        const b = B.b; if (B.done || tick < B.nextAt) continue
        const why = B.n >= B.total ? 'every round done' : B.spent >= b.budget - 1e-9 ? 'budget reached' : +b.stopK && mcK != null && mcK >= +b.stopK ? `market cap reached $${b.stopK}K` : ''
        if (why) { B.done = true; B.why = why; continue }
        const x = B.list[B.i % B.list.length]
        const lo = Math.max(0, +b.each || 0), hi = +b.max > lo ? +b.max : lo, want = b.mode === 'per' ? x.amt : lo + R() * (hi - lo)
        const amt = Math.round(Math.min(want, b.budget - B.spent) * 1e4) / 1e4
        if (amt < 0.001) { B.done = true; B.why = 'budget reached'; continue }
        B.i++; B.n++
        doBuy(tick, x.addr, x.name, x.addr, 'buyer', amt * (V.buyRate || 1), {}); B.spent += amt
        const g0 = Math.max(0, +b.gapMin || 0), g1 = Math.max(g0, +b.gapMax || g0); B.nextAt = tick + g0 + R() * (g1 - g0)
      }
      if (D && !D.done) {
        const due = d.when === 'time' ? tick >= +d.secs : mcK != null && mcK >= +d.mcK
        if (due) {
          D.done = true; const w = W.get('dev'), have = w ? w.tokIn - w.tokOut : 0n, m0 = E.mc(), q0 = E.raised()
          const r = E.sell((have * BigInt(Math.round(Math.min(100, Math.max(0, +d.pct || 0)) * 100))) / 10000n)   // sellBundle: pct of what the wallet holds
          if (r && w) { w.out += Number(r.got) / U; w.tokOut += r.tokens; w.sells++; trades.push({ t: tick, key: 'dev', role: 'dev', side: 'sell', amt: Number(r.got) / U, fee: Number(r.fee) / U, tokens: r.tokens, m0, m1: E.mc(), q0, q1: E.raised() }) }
        }
      }
      tick++
    }
    trades.sort((a, b) => a.t - b.t)
    const sum = (f) => trades.reduce((a, x) => a + f(x), 0), sup = Number(E.supply)
    const open = trades.filter((x) => x.t === 0), held = [...W.values()].reduce((a, w) => a + (w.tokIn - w.tokOut), 0n)
    return {
      startMc, trades, wallets: [...W.values()], buyTask: B, buyTasks: Bs, devSell: D, complete: E.done, over,
      openMc: open.length ? open[open.length - 1].m1 : startMc, endMc: E.mc(), peakMc: Math.max(startMc, ...trades.map((x) => x.m1)),
      curvePct: E.filled(), firstPct: (Number(open.filter((x) => x.side === 'buy').reduce((a, x) => a + x.tokens, 0n)) / sup) * 100,
      heldPct: (Number(held) / sup) * 100, spent: sum((x) => (x.side === 'buy' ? x.amt : 0)), back: sum((x) => (x.side === 'sell' ? x.amt : 0)), fees: sum((x) => x.fee),
      lastT: trades.length ? trades[trades.length - 1].t : 0, raised: E.raised(), target: E.target(), path: E.path(120), supply: sup,
    }
  }

  // ---------------------------------------------------------------- formatting (V: the venue of the run on screen)
  let V = null
  const unitf = (n) => { const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : a >= 1e4 ? Math.round(n).toLocaleString('en-US') : a >= 100 ? n.toFixed(1) : a >= 10 ? n.toFixed(2) : a >= 1 ? n.toFixed(3) : a === 0 ? '0' : a >= 0.001 ? n.toFixed(4) : n.toPrecision(2) }
  // a Meteora coin paired with a token: the play runs in the pair's units, the page SHOWS SOL at today's rate ($ stays beside)
  const toS = (n) => (V?.buyRate > 0 && V.buyRate !== 1 && n != null ? n / V.buyRate : n), DU = () => (V?.buyRate > 0 && V.buyRate !== 1 ? 'SOL' : V?.unit || 'SOL'), unitfS = (n) => unitf(toS(n))
  const big = (n) => (n >= 1e9 ? +(n / 1e9).toFixed(3) + 'B' : n >= 1e6 ? +(n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? +(n / 1e3).toFixed(1) + 'K' : String(Math.round(n)))
  const dollars = (v) => '$' + (v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(1) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v >= 10 ? v.toFixed(0) : v.toFixed(2))
  const nat = (n) => unitfS(n) + ' ' + DU()
  const money = (n) => (V?.qUsd ? dollars(n * V.qUsd) : nat(n))     // a market cap (in the pair's unit) in dollars when its price is known
  const tokf = (raw) => { const n = Number(raw) / 1e6; return n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(0) }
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
.sm-ven { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; padding: 0 2px; }
.sm-ven b { font: 500 13.5px/20px var(--ui); color: #f0f5f5; white-space: nowrap; } .sm-ven span { font: 400 12.5px/18px var(--ui); color: #8a9092; min-width: 0; }
.sm-cut { padding: 8px 12px; border-radius: 8px; border: 1px solid #1f2024; background: #0e0e0f; font: 400 12.5px/18px var(--ui); color: #8a9092; }
.sm-stats { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
.sm-st { padding: 10px 12px; border-radius: 8px; border: 1px solid #1f2024; background: #0e0e0f; min-width: 0; }
.sm-st span { display: block; font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sm-st b { display: block; margin-top: 4px; font: 500 17px/22px var(--mono); color: #f0f5f5; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sm-st small { display: block; margin-top: 2px; font: 400 11.5px/15px var(--ui); color: #676e70; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sm-st .bar { height: 3px; border-radius: 3px; background: #1f2024; margin-top: 7px; overflow: hidden; } .sm-st .bar i { display: block; height: 100%; background: var(--acc); }
.sm-chart { border: 1px solid #28282c; border-radius: 2px; background: #101014; overflow: hidden; }
.sm-tb { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 0 10px; min-height: 30px; background: #18181b; border-bottom: 1px solid #28282c; }
.sm-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 7px; border: 1px solid #1f2024; background: #0e0e0f; }
.sm-seg button { all: unset; cursor: pointer; padding: 3px 8px; border-radius: 5px; font: 500 12px/16px var(--mono); color: #676e70; transition: color .15s, background .15s; }
.sm-seg.ui button { font-family: var(--ui); }
.sm-seg button:hover { color: #c8ccce; } .sm-seg button.on { background: #1f2024; color: #f0f5f5; } .sm-seg button[disabled] { opacity: .3; cursor: default; color: #676e70; background: none; }
.sm-tb .lbl { font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; }
.sm-key { display: flex; gap: 10px; align-items: center; font: 400 12px var(--ui); color: #676e70; }
.sm-key i { display: inline-grid; place-items: center; width: 14px; height: 14px; border-radius: 50%; font: 600 8.5px/1 var(--mono); color: #0a0a0a; font-style: normal; margin-right: 4px; vertical-align: -2px; }
.sm-tb .sp { flex: 1; } .sm-tb .mc { font: 500 12px var(--mono); color: #c8ccce; } .sm-tb .mc em { font-style: normal; color: #676e70; }
.sm-cv { position: relative; height: 340px; background: #101014; } .sm-cv canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; } .sm-cv .sm-dzc { position: absolute; inset: 0; }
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
.sm-empty.in { padding: 44px 20px 48px; border: 1px solid #1f2024; border-radius: 8px; background: #0a0a0a; }
.sm-empty .o { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: #0a0a0a; border: 1px solid #1f2024; }
.sm-empty .o svg { width: 18px; height: 18px; stroke: #676e70; fill: none; stroke-width: 1.8; }
.sm-empty b { font: 500 14px/20px var(--ui); color: #f0f5f5; max-width: 560px; } .sm-empty small { font: 400 12.5px/18px var(--ui); color: #676e70; max-width: 540px; }
.sm-foot { font: 400 11.5px/16px var(--ui); color: #676e70; }
@media (max-width: 980px) { .sm-stats { grid-template-columns: repeat(3, minmax(0, 1fr)); } .sm-key { display: none; } }
@media (max-width: 560px) { .sm-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }`
  document.head.appendChild(st)
  // the look (user 2026-12-22: "like axiom, aesthetic, sharp, minimal"): one flat dark surface, square corners, hairlines instead of
  // boxes, quiet uppercase captions, mono figures, the chart as the hero, timeframes as plain text buttons
  const st2 = document.createElement('style')
  st2.textContent = `
.sim-p { width: min(1240px, 100%); border-radius: 6px; border-color: #1c1c20; background: #0b0b0d; box-shadow: 0 50px 120px -30px #000, 0 0 0 1px rgba(255,255,255,.02); }
.sm-h { padding: 0 8px 0 16px; height: 48px; border-color: #1c1c20; }
.sm-h h3 { font: 600 14px/1 var(--ui); letter-spacing: -.01em; } .sm-h .sub { font-size: 12px; }
.sm-h .btn { height: 28px; border-radius: 4px; font-size: 12px; } .sm-h .iconbtn { width: 28px; height: 28px; border-radius: 4px; }
.sm-cav { padding: 7px 16px; background: transparent; border-color: #1c1c20; font-size: 11.5px; color: #5d6366; }
.sm-b { padding: 0; gap: 0; }
.sm-ven { padding: 12px 16px 10px; gap: 8px; } .sm-ven b { font-size: 12.5px; } .sm-ven span { font-size: 12px; color: #6f7579; }
.sm-cut { margin: 0 16px 10px; border-radius: 3px; border-color: #1c1c20; background: transparent; font-size: 12px; }
.sm-stats { gap: 0; border-top: 1px solid #1c1c20; border-bottom: 1px solid #1c1c20; }
.sm-st { padding: 11px 16px 12px; border: 0; border-radius: 0; background: transparent; border-left: 1px solid #1c1c20; } .sm-st:first-child { border-left: 0; }
.sm-st span { font: 500 10.5px/14px var(--ui); letter-spacing: .07em; color: #5d6366; }
.sm-st b { margin-top: 5px; font: 500 15px/20px var(--mono); letter-spacing: -.01em; }
.sm-st small { font-size: 11px; color: #5d6366; }
.sm-st .bar { height: 2px; border-radius: 0; background: #1c1c20; margin-top: 9px; } .sm-st .bar i { background: #f0f5f5; }
.sm-chart { border: 0; border-bottom: 1px solid #1c1c20; border-radius: 0; background: #0b0b0d; }
.sm-tb { min-height: 36px; padding: 0 12px; gap: 14px; background: #0b0b0d; border-color: #1c1c20; }
.sm-seg { padding: 0; gap: 0; border: 0; background: none; border-radius: 0; }
.sm-seg + .sm-seg { padding-left: 14px; border-left: 1px solid #1c1c20; }
.sm-seg button { padding: 4px 7px; border-radius: 3px; font: 500 11.5px/16px var(--mono); color: #5d6366; }
.sm-seg button.on { background: transparent; color: #f0f5f5; } .sm-seg button:hover { color: #c8ccce; background: #141417; }
.sm-tb .mc { font-size: 11.5px; }
.sm-cv { height: 430px; background: #101014; }
.sm-chart { background: #101014 !important; } .sm-tb { background: #101014 !important; }
.sm-clk { font: 500 11.5px/16px var(--mono); color: #c8ccce; font-variant-numeric: tabular-nums; } .sm-clk em { font-style: normal; color: #5d6366; }
.sm-chart .sm-tb { min-height: 42px; gap: 12px; padding: 0 14px; border-bottom: 1px solid #1a1a1e; }
.sm-pbtn { all: unset; cursor: pointer; display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: #f0f5f5; color: #101014; transition: transform .15s, background .15s; } .sm-pbtn:hover { transform: scale(1.06); } .sm-pbtn svg { display: block; }
.sm-prog { flex: 1; height: 2px; border-radius: 2px; background: #1f2024; overflow: hidden; min-width: 60px; } .sm-prog i { display: block; height: 100%; background: #c8ccce; transition: width .12s linear; }
.sm-chart .sm-seg + .sm-seg { padding-left: 10px; border-left: 1px solid #1f2024; }
.sm-cv .dzc-leg, .sm-cv .dzc-foot, .sm-cv .dzc-note { display: none !important; }
.zs { display: grid; gap: 0; }
.zs-top { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; padding: 22px 24px 6px; }
.zs-mc span, .zs-figs span { display: block; font: 500 10.5px/14px var(--ui); letter-spacing: .08em; text-transform: uppercase; color: #5d6366; }
.zs-mc b { display: block; margin-top: 6px; font: 500 38px/1 var(--mono); letter-spacing: -.02em; color: #f0e9d6; font-variant-numeric: tabular-nums; }
.zs-mc small { display: block; margin-top: 8px; font: 400 12px var(--mono); color: #7b8285; font-variant-numeric: tabular-nums; }
.zs-ctl { display: flex; align-items: center; gap: 14px; }
.zs-spd { display: flex; gap: 2px; } .zs-spd button { all: unset; cursor: pointer; padding: 4px 7px; border-radius: 6px; font: 500 11.5px var(--mono); color: #5d6366; } .zs-spd button:hover { color: #c8ccce; } .zs-spd button.on { color: #f0e9d6; background: rgba(240,233,214,.06); }
.zs-pp { all: unset; cursor: pointer; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: #f0e9d6; color: #0b0b0d; transition: transform .15s; } .zs-pp:hover { transform: scale(1.06); } .zs-pp svg { width: 14px; height: 14px; }
.zs-cv { position: relative; height: 300px; margin: 6px 0 0; } .zs-cv canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.zs-tl { display: flex; align-items: center; gap: 12px; padding: 2px 24px 20px; font: 500 11px var(--mono); color: #5d6366; font-variant-numeric: tabular-nums; }
.zs-tr { flex: 1; height: 2px; border-radius: 2px; background: rgba(240,245,245,.07); overflow: hidden; } .zs-tr i { display: block; height: 100%; background: rgba(240,233,214,.7); }
.zs-figs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; padding: 18px 24px; border-top: 1px solid #17181b; border-bottom: 1px solid #17181b; }
.zs-figs b { display: block; margin-top: 6px; font: 500 16px var(--mono); color: #f0f5f5; font-variant-numeric: tabular-nums; } .zs-figs small { display: block; margin-top: 3px; font-size: 11px; color: #5d6366; }
.zs-tbl table { width: 100%; border-collapse: collapse; font: 400 12.5px var(--ui); }
.zs-tbl th { text-align: left; font: 500 10.5px var(--ui); letter-spacing: .08em; text-transform: uppercase; color: #4a4f52; padding: 14px 24px 8px; } .zs-tbl th.r, .zs-tbl td.r { text-align: right; }
.zs-tbl td { padding: 9px 24px; color: #c8ccce; border-top: 1px solid #141417; } .zs-tbl td.r { font-family: var(--mono); font-variant-numeric: tabular-nums; } .zs-tbl td code { margin-left: 8px; font: 400 11px var(--mono); color: #5d6366; } .zs-tbl td b { font-weight: 500; color: #f0f5f5; }
.zs-tbl td:nth-child(4), .zs-tbl th:nth-child(4), .zs-tbl td:nth-child(7), .zs-tbl th:nth-child(7) { display: none; }
.zs-note { padding: 14px 24px 20px; font-size: 11.5px; color: #4a4f52; }
@media (max-width: 700px) { .zs-figs { grid-template-columns: repeat(2, 1fr); row-gap: 14px; } .zs-mc b { font-size: 30px; } }
.sm-cv { height: 400px; }
.sm-tbl { border: 0; border-radius: 0; background: transparent; max-height: 220px; }
.sm-tbl th { background: #0b0b0d; font: 500 10.5px/14px var(--ui); letter-spacing: .07em; color: #5d6366; padding: 9px 16px; border-color: #1c1c20; }
.sm-tbl td { background: transparent; padding: 7px 16px; border-color: #151518; font-size: 12px; }
.sm-tbl tbody tr:hover td { background: #111114; }
.sm-tbl tfoot td { background: #0b0b0d; border-color: #1c1c20; }
.sm-foot { padding: 9px 16px 12px; border-top: 1px solid #1c1c20; font-size: 11px; color: #5d6366; }
.sm-empty.in { border-radius: 3px; border-color: #1c1c20; background: transparent; margin: 12px 16px; }
@media (max-width: 980px) { .sm-st:nth-child(4) { border-left: 0; } .sm-st:nth-child(n+4) { border-top: 1px solid #1c1c20; } }`
  document.head.appendChild(st2)

  // ---------------------------------------------------------------- the panel
  const INFO = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>'
  let back = null, S = null, seed = 1, res = null, win = 300, bk = 1, view = null, hov = -1, mode = 'time', runId = 0, dzc = null
  // live playback (2026-12-23, owner: "i should be able to see the chart move ... as the buy tasks proceed live"): the launch plays
  // on its own clock, trade by trade, at 1x / 4x / 16x; playT = the second shown (null = everything)
  let playT = null, playSpeed = 4, playRaf = 0, playLast = 0, playDrawn = 0, playFresh = false
  const playEnd = () => Math.min(win, (res?.lastT || 0) + 2)
  function build() {
    if (back) return
    back = document.createElement('div'); back.className = 'sm-back'; back.id = 'smBack'; back.hidden = true
    back.innerHTML = `<div class="sim-p" role="dialog" aria-label="Simulate launch"><div class="sm-h"><h3>Simulate launch</h3><span class="sub" id="smSub"></span><span class="sp"></span>
        <button type="button" class="btn sm" id="smRoll" title="Draw the random parts again"><svg class="ic sm" viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:1.8"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>Re-roll</button>
        <button type="button" class="iconbtn" id="smX" aria-label="Close"><svg class="ic sm"><use href="/assets/icons.svg#close"/></svg></button></div>
      <div class="sm-cav">${INFO}<span id="smCav"></span></div>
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
    back.classList.add('out'); setTimeout(() => { back.hidden = true; back.classList.remove('out'); dropChart() }, 140)
  }
  const venLine = (label, note) => `<div class="sm-ven"><b>${esc(label)}</b>${note ? `<span>${esc(note)}</span>` : ''}</div>`
  function empty(title, why, label) {
    res = null; dropChart()
    $('smBody').innerHTML = (label ? venLine(label, '') : '') + `<div class="sm-empty${label ? ' in' : ''}"><span class="o">${INFO}</span><b>${esc(title)}</b>${why ? `<small>${esc(why)}</small>` : ''}</div>`
    $('smRoll').disabled = true
  }
  async function run(first) {
    const my = ++runId
    S = gather()
    const vn = VNAME[S.venue] || S.venue
    $('smSub').innerHTML = `<b>${esc(S.name || 'Untitled coin')}${S.sym ? ' $' + esc(S.sym) : ''}</b> · ${esc(vn)}${S.venue === 'pump' ? ` · ${esc(MODES[S.mode] || 'Dev only')}${S.tasks.buy.on ? ' · Buy task' : ''}${S.tasks.dev.on ? ' · Dev sell' : ''}` : ''}`
    $('smCav').textContent = `A projection on ${vn}'s curve: your trades land in order with no other bots, priority fees or failed transactions.` + (S.venue === 'pump' && S.tasks.waits ? ' Dump, Counter-sell and Stop buying wait for outside buyers, so they never fire here.' : '')
    $('smCav').parentElement.hidden = false
    if (first) { $('smBody').innerHTML = `<div class="sm-empty"><span class="o">${INFO}</span><b>Reading ${esc(vn)}'s curve…</b></div>`; $('smRoll').disabled = true }
    let v
    try { v = await venueOf(S) } catch (e) { v = bl(vn, 'Simulate could not start.', String(e.message || e).slice(0, 160)) }
    if (my !== runId) return
    $('smCav').parentElement.hidden = !!v.stop
    if (v.stop) return empty(v.stop[0], v.stop[1], v.label)
    if (v.etchy) { $('smCav').textContent = "Etchy's own quote for your dev buy. Nothing is sent."; return etchy(S, v, my) }
    V = v
    const bOk = v.plays.buyTask && S.buys.some((x) => x.ok), picked = v.plays.modes && S.picked.length
    if (!(S.dev > 0) && !picked && !bOk) {
      const why = v.plays.buyTask && S.tasks.buy.on && !S.buyers.length ? (S.tasks.buy.group ? `The Buy task's group ${S.tasks.buy.group} has no wallets with keys in this browser.` : 'The Buy task is on but has no group of wallets picked.') : v.plays.modes && S.mode !== 'dev' ? 'The launch mode has no wallets picked with an amount yet.' : v.plays.modes ? '' : `On ${vn} the dev buy is your only buy at launch.`
      return empty(v.plays.modes ? 'No buys to simulate: set a dev buy, a launch mode with wallets, or a Buy task with a group of wallets.' : 'No buys to simulate: set a dev buy or a Buy task with a group of wallets.', why, v.label)
    }
    $('smRoll').disabled = !(S.mode === 'spread' && picked) && !bOk
    res = simulate(S, v, seed)
    if (res.over && !res.trades.length) return empty(`This dev buy is more than the whole curve takes: ${vn} would refuse it.`, `About ${unitfS(res.over.fits)} ${v.unit} fills the curve. Lower the dev buy.`, v.label)
    mode = 'time'   // the time chart only (the curve view is gone)
    if (first || win < res.lastT) { win = (WINDOWS.find(([w]) => w >= res.lastT * 1.08 + 5) || WINDOWS[WINDOWS.length - 1])[0]; bk = { 60: 1, 300: 1, 900: 5, 1800: 15, 3600: 30 }[win] }
    playStop(); playT = res.trades.length > 1 ? 0 : null; playFresh = true
    paint()
    if (playT != null) playStart()
  }
  // the result, redesigned minimal (2026-12-23, owner: "the stimulate chart still looks ASS, it needs a whole rebrand and revamp that
  // is minimal aesthetic"): one large market-cap figure that runs with the playback, one smooth line with a soft fill and a dot
  // where each of your trades lands, a thin timeline, four quiet figures, the wallets. No candles, no boxes, no toolbar.
  function paint() {
    hov = -1
    const r = res, bt = r.buyTask, nIn = r.trades.length, u = DU()
    const cut = [...V.cut, r.over ? `A later buy of ${unitfS(r.over.amt)} ${u} would be more than the curve has left, so it is not played.` : ''].filter(Boolean)
    const fig = (k, v, s) => `<div><span>${k}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`
    dropChart()
    $('smBody').innerHTML = `<div class="zs">
      <div class="zs-top">
        <div class="zs-mc"><span>Market cap</span><b id="zsMc">${usdFine(mcAt(playT == null ? 1e9 : playT))}</b><small id="zsMcS"></small></div>
        <div class="zs-ctl"><div class="zs-spd" id="smPlay">${[1, 4, 16].map((x) => `<button type="button" data-s="${x}"${x === playSpeed ? ' class="on"' : ''}>${x}×</button>`).join('')}</div>
          <button type="button" class="zs-pp" id="smPP" aria-label="Play">${playT == null ? RE_I : playRaf ? PA_I : PL_I}</button></div>
      </div>
      <div class="zs-cv" id="smCv"><canvas id="smCanvas"></canvas><div class="sm-tip" id="smTip" hidden></div></div>
      <div class="zs-tl"><span id="smClk">${clk(playT == null ? playEnd() : playT)}</span><div class="zs-tr"><i id="smProg"></i></div><span>${clk(playEnd())}</span></div>
      <div class="zs-figs">
        ${fig('Opening', money(r.openMc), V.qUsd ? nat(r.openMc) : '')}
        ${fig('Curve filled', pct(r.curvePct), '')}
        ${fig('Held at end', pct(r.heldPct), `${r.wallets.length} wallet${r.wallets.length === 1 ? '' : 's'}`)}
        ${fig(esc(u) + ' spent', unitfS(r.spent), `${V.qUsd ? dollars(r.spent * V.qUsd) + ' · ' : ''}${unitfS(r.fees)} fees`)}
      </div>
      <div class="zs-tbl"><table><thead><tr><th>Wallet</th><th>Role</th><th class="r">${esc(u)} in</th><th class="r">out</th><th class="r">Tokens</th><th class="r">Supply</th><th class="r">Avg entry</th></tr></thead><tbody>${rows(r)}</tbody></table></div>
      <p class="zs-note">${esc(V.label)} · ${nIn} trade${nIn === 1 ? '' : 's'} ${span(r.lastT)}${bt ? ` · Buy task ${bt.n} of ${bt.total} buys${bt.why ? ', stopped: ' + esc(bt.why) : ''}` : ''}${cut.length ? ' · ' + cut.map(esc).join(' ') : ''}</p>
    </div>`
    $('smPlay').onclick = (e) => { const b = e.target.closest('button[data-s]'); if (!b) return; playSpeed = +b.dataset.s; $('smPlay').querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)) }
    $('smPP').onclick = () => playToggle()
    const cv = $('smCv'); cv.onmousemove = hoverLine; cv.onmouseleave = () => { $('smTip').hidden = true; if (hov !== -1) { hov = -1; draw() } }
    draw(); playUi()
  }
  // the market cap at a second of the play (the last trade at or before it)
  // a market cap to the dollar or the cent, for the big figure and the axis (small moves have to show)
  const usdFine = (m) => { const v = V?.qUsd ? m * V.qUsd : null; if (v == null) return money(m); return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v < 1e5 ? 2 : 0, maximumFractionDigits: v < 1e5 ? 2 : 0 }) }
  function mcAt(t) { let m = res.startMc; for (const x of res.trades) { if (x.t > t) break; m = x.m1 } return m }
  // the line: the start, then every trade's market cap; the scale is the whole run's, so the line grows into a fixed frame
  let lineGeo = null
  function drawLine(cv) {
    const box = cv.parentElement.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = Math.max(200, box.width), H = Math.max(160, box.height)
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr) }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
    const L = 6, R = 74, T = 18, B = 14, pw = W - L - R, ph = H - T - B, end = Math.max(1, playEnd()), now = playT == null ? end : playT
    const all = [res.startMc, ...res.trades.map((x) => x.m1)]; let lo = Math.min(...all), hi = Math.max(...all); if (hi - lo < hi * 0.002) { hi *= 1.001; lo *= 0.999 } const pad = (hi - lo) * 0.18; lo -= pad; hi += pad
    const X = (t) => L + (Math.min(t, end) / end) * pw, Y = (m) => T + (1 - (m - lo) / (hi - lo)) * ph
    // three quiet guides with their values
    g.font = '500 10.5px ' + (getComputedStyle(document.body).getPropertyValue('--mono') || 'monospace'); g.textBaseline = 'middle'
    for (let k = 0; k <= 2; k++) { const m = lo + ((hi - lo) * (k + 0.5)) / 3, y = Y(m); g.strokeStyle = 'rgba(240,245,245,.05)'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, Math.round(y) + 0.5); g.lineTo(L + pw, Math.round(y) + 0.5); g.stroke(); g.fillStyle = 'rgba(240,245,245,.32)'; g.fillText(usdFine(m).replace(/\.\d+$/, ''), L + pw + 10, y) }
    // the path up to now: a step at each trade (the price moves when a trade lands), drawn with a soft fill under it
    const pts = [[0, res.startMc]]; for (const x of res.trades) { if (x.t > now) break; pts.push([x.t, pts[pts.length - 1][1]], [x.t, x.m1]) }
    pts.push([now, pts[pts.length - 1][1]])
    const grd = g.createLinearGradient(0, T, 0, T + ph); grd.addColorStop(0, 'rgba(240,233,214,.13)'); grd.addColorStop(1, 'rgba(240,233,214,0)')
    g.beginPath(); pts.forEach(([t, m], k) => (k ? g.lineTo(X(t), Y(m)) : g.moveTo(X(t), Y(m)))); g.lineTo(X(now), T + ph); g.lineTo(X(0), T + ph); g.closePath(); g.fillStyle = grd; g.fill()
    g.beginPath(); pts.forEach(([t, m], k) => (k ? g.lineTo(X(t), Y(m)) : g.moveTo(X(t), Y(m)))); g.strokeStyle = 'rgba(240,233,214,.92)'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.stroke()
    // your trades: a small dot where each landed (the dev's in its own colour), the hovered one larger
    const dots = []
    res.trades.forEach((x, k) => { if (x.t > now) return; const cx = X(x.t), cy = Y(x.m1), col = x.side === 'sell' ? '#f19a8e' : ROLE[x.role]?.[2] || '#f0f5f5'; dots.push({ cx, cy, k }); g.beginPath(); g.arc(cx, cy, hov === k ? 4.5 : 2.6, 0, Math.PI * 2); g.fillStyle = col; g.fill(); if (hov === k) { g.strokeStyle = 'rgba(11,11,13,1)'; g.lineWidth = 2; g.stroke() } })
    // the playhead: the newest point, breathing while it plays
    if (playT != null) { const hx = X(now), hy = Y(pts[pts.length - 1][1]); g.strokeStyle = 'rgba(240,245,245,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.round(hx) + 0.5, T); g.lineTo(Math.round(hx) + 0.5, T + ph); g.stroke(); g.beginPath(); g.arc(hx, hy, 3.2, 0, Math.PI * 2); g.fillStyle = '#f0e9d6'; g.fill(); g.beginPath(); g.arc(hx, hy, 7 + 2 * Math.sin(performance.now() / 260), 0, Math.PI * 2); g.fillStyle = 'rgba(240,233,214,.12)'; g.fill() }
    lineGeo = { dots }
  }
  function hoverLine(e) {
    if (!lineGeo) return
    const r = $('smCv').getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top
    let best = -1, bd = 14 * 14; for (const d of lineGeo.dots) { const q = (d.cx - mx) ** 2 + (d.cy - my) ** 2; if (q < bd) { bd = q; best = d.k } }
    const tip = $('smTip')
    if (best !== hov) { hov = best; draw() }
    if (best < 0) { tip.hidden = true; return }
    const x = res.trades[best], names = new Map(res.wallets.map((w) => [w.key, w.key === 'dev' ? 'Dev wallet' : w.name || short(w.addr)])), u = DU()
    tip.innerHTML = `<div class="h">${esc(names.get(x.key) || 'Your wallet')} ${x.side === 'sell' ? 'sold' : 'bought'}</div><div class="r"><span>${esc(u)}</span><b>${unitfS(x.amt)}</b></div><div class="r"><span>MC</span><b>${money(x.m1)}</b></div><div class="r"><span>at</span><b>${x.t === 0 ? 'launch block' : clk(x.t)}</b></div>`
    tip.hidden = false; place(tip, r, mx, my)
  }
  const clk = (t) => { t = Math.max(0, Math.floor(t || 0)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') }
  const PL_I = '<svg viewBox="0 0 16 16" width="13" height="13"><path d="M4.5 3.2v9.6L12.6 8z" fill="currentColor"/></svg>', PA_I = '<svg viewBox="0 0 16 16" width="13" height="13"><path d="M4.5 3.5h2.4v9H4.5zM9.1 3.5h2.4v9H9.1z" fill="currentColor"/></svg>', RE_I = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a5 5 0 1 0 1.6-3.7"/><path d="M3 3v2.6h2.6"/></svg>'
  function playUi() {
    const b = $('smPP'); if (b) b.innerHTML = playT == null ? RE_I : playRaf ? PA_I : PL_I
    const t = playT == null ? playEnd() : playT, c = $('smClk'); if (c) c.innerHTML = `${clk(t)} <em>/ ${clk(playEnd())}</em>`
    const g = $('smProg'); if (g) g.style.width = ((t / (playEnd() || 1)) * 100).toFixed(1) + '%'
    const mc = $('zsMc'); if (mc && res) { const m = mcAt(t), ch = res.startMc ? (m / res.startMc - 1) * 100 : 0; mc.textContent = usdFine(m); $('zsMcS').textContent = `${ch >= 0 ? '+' : ''}${ch.toFixed(2)}% from launch` }
  }
  function playStop() { cancelAnimationFrame(playRaf); playRaf = 0 }
  function playStart(from) {
    playStop(); if (!res || mode !== 'time') return
    if (from != null) { playT = from; playFresh = true }
    playLast = performance.now(); playDrawn = 0
    const step = (now) => {
      if (!res || !back || back.hidden) return playStop()
      playT += ((now - playLast) / 1000) * playSpeed; playLast = now
      if (playT >= playEnd()) { playT = null; playStop(); draw(); playUi(); return }
      if (now - playDrawn > 33) { playDrawn = now; draw(); playUi() }   // ~30 frames a second (a canvas line is cheap)
      playRaf = requestAnimationFrame(step)
    }
    playRaf = requestAnimationFrame(step); playUi()
  }
  function playToggle() { if (playT == null) return playStart(0); if (playRaf) { playStop(); playUi() } else playStart() }
  const avgMc = (spent, tokIn) => (spent / (Number(tokIn) / 1e6)) * (res.supply / 1e6)   // average price paid per token, as a market cap
  function rows(r) {
    const order = { dev: 0, bundle: 1, spread: 2, buyer: 3 }
    const ws = [...r.wallets].sort((a, b) => (a.key === 'dev' ? -1 : b.key === 'dev' ? 1 : Math.min(...[...a.roles].map((x) => order[x])) - Math.min(...[...b.roles].map((x) => order[x])) || b.in - a.in))
    return ws.map((w) => {
      const held = w.tokIn - w.tokOut, avg = w.tokIn ? money(avgMc(w.in, w.tokIn)) : '–'
      return `<tr><td><b>${esc(w.key === 'dev' ? 'Dev wallet' : w.name || short(w.addr))}</b>${w.addr ? `<code>${esc(short(w.addr))}</code>` : ''}</td>
        <td>${[...w.roles].map((k) => `<span class="sm-role"><i style="background:${ROLE[k][2]}"></i>${ROLE[k][0]}</span>`).join('')}</td>
        <td class="r">${unitfS(w.in)}</td><td class="r">${w.out ? unitfS(w.out) : '<span class="neg">–</span>'}</td><td class="r">${tokf(held)}</td><td class="r">${pct((Number(held) / r.supply) * 100)}</td><td class="r">${avg}</td></tr>`
    }).join('')
  }
  // Etchy: its curve lives on Etchy's server; its public dev-buy quote is the one exact figure dzz can show
  async function etchy(S, v, my) {
    V = null; res = null; dropChart()
    const x = S.x, lam = Math.round(S.dev * 1e9), min = 1e7
    const box = (inner) => { $('smBody').innerHTML = venLine(v.label, 'Etchy works out the curve on its own server; dzz shows Etchy\'s own quote for your dev buy.') + inner; $('smRoll').disabled = true }
    if (lam < min) return box(`<div class="sm-empty in"><span class="o">${INFO}</span><b>Etchy needs a dev buy of at least 0.01 SOL.</b><small>Set it in the launch card.</small></div>`)
    box(`<div class="sm-empty in"><span class="o">${INFO}</span><b>Asking Etchy…</b></div>`)
    let d
    try { const q = new URLSearchParams({ p: 'dev-buy', lamports: String(lam) }); if (x.pair) q.set('pair', x.pair); if (x.venue !== 'METEORA') q.set('venue', x.venue); if (x.tier) q.set('feeTier', x.tier); const r = await fetch('/api/etchy?' + q); d = await r.json(); if (!r.ok || d.error) throw new Error(d.error || 'Etchy did not answer') }
    catch (e) { if (my === runId) box(`<div class="sm-empty in"><span class="o">${INFO}</span><b>Etchy did not answer.</b><small>${esc(String(e.message || e).slice(0, 140))}</small></div>`); return }
    if (my !== runId) return
    const stat = (k, val, s) => `<div class="sm-st"><span>${k}</span><b>${val}</b><small>${s}</small></div>`, u = usd()
    box(`<div class="sm-stats" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        ${stat('Dev buy', unitf(S.dev) + ' SOL', u ? dollars(S.dev * u) : 'paid in SOL')}
        ${stat('Supply bought', pct(+d.supplyPct || 0), tokf(d.tokenUnits || 0) + ' tokens')}
        ${!x.pair && d.wbtcUnits ? stat('In WBTC', (Number(d.wbtcUnits) / 1e8).toFixed(6), 'your SOL swapped into the pair') : stat('Pair', esc(x.pairText), 'your SOL is swapped into it')}
      </div>
      <div class="sm-empty in"><span class="o">${INFO}</span><b>No chart for Etchy.</b><small>Etchy does not publish its curve, so dzz cannot draw the market cap without guessing. The figures above are Etchy's own quote.</small></div>`)
  }

  // ---------------------------------------------------------------- the chart. Time: candles of market cap per bucket, your trades marked.
  // Curve: the market cap against what has been raised, from empty to graduation, with your buys on it.
  function bars() {
    const upTo = playT == null ? win : playT, n = Math.max(1, Math.ceil((upTo + 1e-6) / bk)), out = []; let last = res.startMc, j = 0
    const tr = playT == null ? res.trades : res.trades.filter((x) => x.t <= playT)
    for (let i = 0; i < n; i++) {
      const t1 = (i + 1) * bk, b = { i, o: last, h: last, l: last, c: last, tr: [] }
      while (j < tr.length && tr[j].t < t1) { const x = tr[j++]; b.tr.push(x); b.h = Math.max(b.h, x.m0, x.m1); b.l = Math.min(b.l, x.m0, x.m1); last = x.m1 }
      b.c = last; out.push(b)
    }
    return out
  }
  function dropChart() { if (dzc) { try { dzc.destroy() } catch {} dzc = null } document.querySelector('#smCv .sm-dzc')?.remove(); const cv = $('smCanvas'); if (cv) cv.style.display = '' }
  function draw() {
    const cv = $('smCanvas'); if (!cv || !res) return
    if (mode === 'curve') return drawCurve(cv)
    return drawLine(cv)
    const bs = bars(), marks = []
    for (const b of bs) for (const t of b.tr) marks.push({ time: b.i * bk, kind: t.side === 'sell' ? (t.role === 'dev' ? 'devsell' : 'sell') : t.role === 'dev' ? 'devbuy' : 'buy', text: t.side === 'sell' ? 'S' : ROLE[t.role][1] })
    drawChart($('smCv'), bs, marks)
  }
  // the time chart on one surface: the shared DzzChart (TradingView Lightweight Charts) when the page has it, else the canvas
  function drawChart(el, bs, marks) {
    const cv = el.querySelector('canvas'), D = window.DzzChart
    if (D?.create && D.load && !drawChart.off) {
      if (!drawChart.ready) { drawChart.loading ||= D.load().then(() => { drawChart.ready = true; if (back && !back.hidden && res && mode === 'time') draw() }).catch(() => { drawChart.off = true }) }
      else try {
        if (!dzc) { cv.style.display = 'none'; const host = document.createElement('div'); host.className = 'sm-dzc'; el.prepend(host); dzc = D.create(host, { format: (v) => pxf(v), title: (S?.sym ? '$' + S.sym : 'Simulated') + ' · Market cap' }) }
        const T0 = (drawChart.T0 ||= Math.floor(Date.now() / 60000) * 60)               // as if the coin went live this minute
        const live = playT != null && !playFresh
        dzc.setBars(bs.filter((b, i) => b.tr.length || i === 0 || i === bs.length - 1).map((b) => ({ time: T0 + b.i * bk, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.tr.reduce((a, t) => a + (t.amt || 0), 0) })), { reset: !live })
        playFresh = false
        dzc.setMarkers([])
        const L = window.LightweightCharts
        if (L && dzc.chart) {
          // exactly the Trenches coin page's chart, with your own chart settings there (candle colours, grid, volume)
          let pf = { vol: false, grid: true, mono: true }; try { pf = { ...pf, ...JSON.parse(localStorage.getItem('dzz-coin-chart') || '{}') } } catch {}
          const cross = { color: '#C8C9D1', width: 1, style: L.LineStyle.Dashed, labelBackgroundColor: '#2a2b31' }, grid = pf.grid ? 'rgba(200,201,209,0.1)' : 'rgba(0,0,0,0)'
          dzc.chart.applyOptions({ layout: { background: { type: 'solid', color: '#101014' }, textColor: '#b2b5be', fontSize: 11 }, grid: { vertLines: { color: grid }, horzLines: { color: grid } },
            crosshair: { vertLine: cross, horzLine: cross }, rightPriceScale: { borderColor: '#28282c', scaleMargins: { top: 0.1, bottom: 0.08 } }, timeScale: { borderColor: '#28282c', barSpacing: 14, rightOffset: 8 } })
          try { dzc.candles.applyOptions({ priceLineVisible: false, lastValueVisible: true }) } catch {}
          const up = pf.mono ? '#ffffff' : '#2fe3ac', dn = pf.mono ? '#5a5a5f' : '#ec397a'
          try { dzc.candles.applyOptions({ upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false, priceLineColor: '#c8c9d1' }) } catch {}
          try { dzc.volume.applyOptions({ visible: !!pf.vol }) } catch {}
        }
        if (false && dzc.setBubbles && res) {   // (2026-12-23: the trade bubbles on every candle read as noise; the table lists the trades)
          const names = new Map(res.wallets.map((w) => [w.key, w.key === 'dev' ? 'Dev wallet' : w.name || short(w.addr)])), u = DU()
          dzc.setBubbles(res.trades.filter((t) => playT == null || t.t <= playT).map((t) => ({ time: T0 + Math.floor(t.t / bk) * bk, value: t.m1, kind: t.role === 'dev' ? 'dev' : 'mine', side: t.side, letter: t.role === 'dev' ? 'D' : (ROLE[t.role]?.[1] || 'M'),
            tip: { title: `${names.get(t.key) || 'Your wallet'} ${t.side === 'sell' ? 'sold' : 'bought'}`, lines: [`${unitfS(t.amt)} ${u}${V?.qUsd ? ' · ' + dollars(t.amt * V.qUsd) : ''}`, 'MC ' + money(t.m1), t.t === 0 ? 'in the launch block' : `${t.t < 60 ? t.t.toFixed(1) + ' s' : Math.round(t.t / 60) + ' min'} after launch`] } })), { visible: true })
        }
        const c = dzc, n = c.bars().length, fit = () => { if (dzc !== c) return; try { const ts = c.chart?.timeScale?.(); if (ts) ts.setVisibleLogicalRange(n < 60 ? { from: n - 60, to: n + 4 } : { from: -1, to: n }); else c.fit() } catch {} }   // every bar in view (fitContent kept the first one out)
        if (playT != null && n > 2) { try { const ts = c.chart?.timeScale?.(); if (ts) ts.setVisibleLogicalRange(n < 30 ? { from: -3, to: Math.max(30, n + 10) } : { from: n - 34, to: n + 10 }) } catch {} }
        else { fit(); requestAnimationFrame(fit); setTimeout(fit, 250) }
        view = null; $('smTip').hidden = true; return
      } catch { drawChart.off = true; dropChart(); el.querySelector('.sm-dzc')?.remove(); cv.style.display = '' }
    }
    canvasCandles(cv, bs)
  }
  function surface(cv) {
    const box = cv.parentElement, W = box.clientWidth, H = box.clientHeight, dpr = Math.max(1, window.devicePixelRatio || 1)
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
    const css = getComputedStyle(document.documentElement)
    return { g, W, H, mono: css.getPropertyValue('--mono').trim() || 'ui-monospace, monospace', ACC: css.getPropertyValue('--acc').trim() || '#4ed8be', INK: css.getPropertyValue('--acc-ink').trim() || '#0a0a0a' }
  }
  const UP = '#4ed8be', DN = '#f26d7e'
  // chart prices at full precision (USD market cap when the SOL price is known, else the pair unit)
  function pxf(v) {
    if (!V?.qUsd) return unitfS(v) + ' ' + DU()
    v *= V.qUsd
    const a = Math.abs(v), sig = (n, d) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
    return '$' + (a >= 1e9 ? sig(v / 1e9, 2) + 'B' : a >= 1e6 ? sig(v / 1e6, 2) + 'M' : a >= 1e4 ? sig(v / 1e3, 1) + 'K' : a >= 1e3 ? sig(v / 1e3, 3) + 'K' : a >= 1 ? sig(v, 2) : v.toPrecision(3))
  }
  function priceAxis(g, lo, hi, y, L, pw, mono, avoidY) {
    const conv = V.qUsd || 1, step = nice(((hi - lo) * conv) / 5) / conv
    g.font = `11px ${mono}`; g.textBaseline = 'middle'; g.textAlign = 'left'
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) { const yy = Math.round(y(v)) + 0.5; g.strokeStyle = '#16171a'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, yy); g.lineTo(L + pw, yy); g.stroke(); if (Math.abs(yy - avoidY) > 14) { g.fillStyle = '#676e70'; g.fillText(money(v), L + pw + 8, yy) } }
  }
  function tag(s, value, yy, L, pw) {
    const { g, mono, ACC, INK } = s, ly = Math.round(yy)
    g.font = `500 11px ${mono}`; const lt = money(value), tw = g.measureText(lt).width + 12
    g.strokeStyle = ACC; g.globalAlpha = 0.35; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(L, ly + 0.5); g.lineTo(L + pw, ly + 0.5); g.stroke(); g.setLineDash([]); g.globalAlpha = 1
    g.fillStyle = ACC; roundRect(g, L + pw + 3, ly - 9, tw, 18, 4); g.fill()
    g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(lt, L + pw + 9, ly + 0.5)
  }
  function bubble(g, mono, cx, cy, fill, text, small) {
    g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#0a0a0a'; g.stroke()
    g.fillStyle = '#0a0a0a'; g.font = `600 ${small ? 8 : 9}px ${mono}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cx, cy + 0.5)
  }
  function canvasCandles(cv, bs) {
    const s = surface(cv), { g, W, H, mono } = s
    const L = 10, Rr = 70, T = 16, B = 26, pw = W - L - Rr, ph = H - T - B
    const n = bs.length, bw = pw / n
    let lo = Math.min(...bs.map((b) => b.l)), hi = Math.max(...bs.map((b) => b.h)); if (hi - lo < hi * 0.02) { hi *= 1.02; lo *= 0.98 }
    const pad = (hi - lo) * 0.14; hi += pad; lo = Math.max(0, lo - pad * 1.6)
    const y = (v) => T + ph - ((v - lo) / (hi - lo)) * ph, x = (i) => L + i * bw
    view = { kind: 'time', bs, bw, L, T, ph, pw }
    priceAxis(g, lo, hi, y, L, pw, mono, y(bs[n - 1].c))
    const tStep = { 60: 10, 300: 60, 900: 180, 1800: 300, 3600: 600 }[win] || 60
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'
    for (let t = 0; t <= win; t += tStep) { const xx = Math.round(L + (t / win) * pw) + 0.5; g.strokeStyle = '#121316'; g.beginPath(); g.moveTo(xx, T); g.lineTo(xx, T + ph); g.stroke(); g.fillStyle = '#676e70'; g.fillText(clock(t), Math.min(Math.max(xx, L + 14), L + pw - 14), H - 8) }
    if (hov >= 0 && hov < n) { g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(x(hov), T, Math.max(1, bw), ph) }
    g.strokeStyle = '#2a2d33'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(L, y(bs[0].o))
    for (const b of bs) { g.lineTo(x(b.i), y(b.o)); g.lineTo(x(b.i + 1), y(b.c)) } g.stroke(); g.setLineDash([])
    const cw = Math.max(1, Math.min(14, Math.floor(bw * 0.72)))
    for (const b of bs) {
      if (!b.tr.length) continue
      const up = b.c >= b.o, col = up ? UP : DN, cx = Math.round(x(b.i) + bw / 2)
      g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + 0.5, Math.round(y(b.h))); g.lineTo(cx + 0.5, Math.round(y(b.l))); g.stroke()
      const top = Math.round(y(Math.max(b.o, b.c))), bot = Math.round(y(Math.min(b.o, b.c)))
      g.fillStyle = col; g.fillRect(cx - Math.floor(cw / 2), top, cw, Math.max(1, bot - top))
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
        bubble(g, mono, cx, cy, buy ? ROLE[role][2] : DN, buy ? ROLE[role][1] + (cnt > 1 ? cnt : '') : 'S', cnt > 1)
      }
    }
    tag(s, bs[n - 1].c, y(bs[n - 1].c), L, pw)
  }
  function drawCurve(cv) {
    dropChart(); cv.style.display = ''
    const s = surface(cv), { g, W, H, mono, ACC } = s, r = res, P = r.path
    const L = 10, Rr = 70, T = 16, B = 26, pw = W - L - Rr, ph = H - T - B
    const qmax = P[P.length - 1][0] || 1, hi0 = P[P.length - 1][1], lo0 = P[0][1], pad = (hi0 - lo0) * 0.08, hi = hi0 + pad, lo = Math.max(0, lo0 - pad)
    const x = (q) => L + (q / qmax) * pw, y = (v) => T + ph - ((v - lo) / (hi - lo)) * ph
    view = { kind: 'curve', L, T, ph, pw, x, y, qmax }
    priceAxis(g, lo, hi, y, L, pw, mono, y(r.endMc))
    // x axis: what has been raised, in the pair's unit
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `11px ${mono}`
    const qs = nice(qmax / 6)
    for (let q = 0; q <= qmax * 1.0001; q += qs) { const xx = Math.round(x(q)) + 0.5; g.strokeStyle = '#121316'; g.lineWidth = 1; g.beginPath(); g.moveTo(xx, T); g.lineTo(xx, T + ph); g.stroke(); g.fillStyle = '#676e70'; g.fillText((+q.toFixed(6)).toLocaleString('en-US', { maximumFractionDigits: 4 }), Math.min(Math.max(xx, L + 14), L + pw - 14), H - 8) }
    // the whole curve, faint, then the part your trades cover
    g.strokeStyle = '#2a2d33'; g.lineWidth = 1.5; g.beginPath(); P.forEach(([q, m], i) => (i ? g.lineTo(x(q), y(m)) : g.moveTo(x(q), y(m)))); g.stroke()
    const reach = Math.max(r.raised, ...r.trades.map((t) => t.q1))
    g.strokeStyle = ACC; g.lineWidth = 2; g.beginPath(); let started = false
    for (const [q, m] of P) { if (q > reach) break; if (!started) { g.moveTo(x(q), y(m)); started = true } else g.lineTo(x(q), y(m)) }
    if (started) { g.lineTo(x(r.raised), y(r.endMc)); g.stroke() }
    if (hov >= 0) { const xx = Math.round(L + hov) + 0.5; g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(xx, T); g.lineTo(xx, T + ph); g.stroke() }
    // graduation at the top end
    g.fillStyle = '#676e70'; g.font = `11px var(--ui)`; g.textAlign = 'right'; g.textBaseline = 'top'; g.fillText('graduates', L + pw - 4, T + 2)
    // your trades on the curve: a dot where each one ends, and one bubble per role (sells apart) at its last trade
    const last = new Map()
    for (const t of r.trades) { g.beginPath(); g.arc(x(t.q1), y(t.m1), 2.5, 0, Math.PI * 2); g.fillStyle = t.side === 'buy' ? ROLE[t.role][2] : DN; g.fill(); last.set(t.side + ':' + t.role, t) }
    const used = []
    for (const [k, t] of last) {
      const buy = k.startsWith('buy'), cnt = r.trades.filter((z) => z.side + ':' + z.role === k).length, cx = x(t.q1)
      let cy = buy ? y(t.m1) + 16 : y(t.m1) - 16
      while (used.some(([ux, uy]) => Math.abs(ux - cx) < 16 && Math.abs(uy - cy) < 16)) cy += buy ? 16 : -16
      cy = Math.min(T + ph - 7, Math.max(T + 7, cy)); used.push([cx, cy])
      bubble(g, mono, cx, cy, buy ? ROLE[t.role][2] : DN, buy ? ROLE[t.role][1] + (cnt > 1 ? cnt : '') : 'S', cnt > 1)
    }
    g.beginPath(); g.arc(x(r.raised), y(r.endMc), 3.5, 0, Math.PI * 2); g.fillStyle = ACC; g.fill()
    tag(s, r.endMc, y(r.endMc), L, pw)
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath() }
  function nice(v) { const p = 10 ** Math.floor(Math.log10(v || 1)), m = v / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p }
  function place(tip, r, mx, my) {
    tip.hidden = false
    const tw = tip.offsetWidth, th = tip.offsetHeight
    tip.style.left = Math.min(r.width - tw - 6, mx + 14) + 'px'; tip.style.top = Math.max(6, Math.min(r.height - th - 6, my - th / 2)) + 'px'
    if (mx + 14 + tw > r.width - 6) tip.style.left = Math.max(6, mx - tw - 14) + 'px'
  }
  function hover(e) {
    if (!view) return
    const r = $('smCv').getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, tip = $('smTip'), u = esc(DU())
    if (mx < view.L || mx > view.L + view.pw || my < view.T || my > view.T + view.ph) { tip.hidden = true; if (hov !== -1) { hov = -1; draw() } return }
    if (view.kind === 'curve') {
      const px = Math.round(mx - view.L); if (px !== hov) { hov = px; draw() }
      const q = (px / view.pw) * view.qmax, P = res.path, i = Math.min(P.length - 1, Math.max(0, Math.round((q / view.qmax) * (P.length - 1)))), near = res.trades.filter((t) => Math.abs(view.x(t.q1) - mx) < 9)
      tip.innerHTML = `<div class="h">${unitfS(P[i][0])} ${u} raised</div><div class="r"><span>MC</span><b>${money(P[i][1])}</b></div>${V.qUsd ? `<div class="r"><span></span><b>${nat(P[i][1])}</b></div>` : ''}
        ${near.map((t) => `<div class="r" style="margin-top:3px"><span>${t.side === 'sell' ? 'Sell · ' : ''}${ROLE[t.role][0]}</span><b>${unitfS(t.amt)} ${u}</b></div>`).join('')}`
      return place(tip, r, mx, my)
    }
    const i = Math.floor((mx - view.L) / view.bw)
    if (i < 0 || i >= view.bs.length) { tip.hidden = true; return }
    if (i !== hov) { hov = i; draw() }
    const b = view.bs[i], byRole = new Map()
    for (const t of b.tr) { const k = (t.side === 'sell' ? 'Sell · ' : '') + ROLE[t.role][0], o = byRole.get(k) || { n: 0, amt: 0 }; o.n++; o.amt += t.amt; byRole.set(k, o) }
    tip.innerHTML = `<div class="h">${clock(i * bk)}${bk > 1 ? '–' + clock((i + 1) * bk) : ''}</div>
      <div class="r"><span>O</span><b>${money(b.o)}</b></div><div class="r"><span>H</span><b>${money(b.h)}</b></div><div class="r"><span>L</span><b>${money(b.l)}</b></div><div class="r"><span>C</span><b>${money(b.c)}</b></div>
      ${[...byRole].map(([k, o]) => `<div class="r" style="margin-top:3px"><span>${esc(k)} ×${o.n}</span><b>${unitfS(o.amt)} ${u}</b></div>`).join('') || '<div class="h" style="margin:3px 0 0">no trades</div>'}`
    place(tip, r, mx, my)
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
  window.DzzSimulate = { open, close, gather, venue: (s) => venueOf(s || gather()), simulate: async (s, sd) => { s ||= gather(); const v = await venueOf(s); return v.eng ? simulate(s, v, sd ?? 1) : v } }
})()
