// dzz Simulate (BlockX's Simulate, for every pad dzz launches on): plays the open draft's own buys on the venue's own curve, in
// the order dzz would send them, live, on the Trenches coin page's own layout and chart: candles, trades, holders, the opening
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
  const ROLE = { dev: ['Dev', 'D', '#c9a7ff'], bundle: ['Bundle', 'B', '#6f9bff'], spread: ['Spread', 'S', '#f2c46d'], buyer: ['Buyer', 'T', '#4ed8be'] }
  const VNAME = { pump: 'pump.fun', meteora: 'Meteora', float: 'Float', elysium: 'Elysium', etchy: 'Etchy' }
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  // the app page's own settings: script-level let / const of app/index.html, read by name (undefined when the page lacks one)
  /* global venue, pair, feeBps, tokenPick, solUsd, mQuote, anyQ, mRate, mFee, mSnipe, mGrad, mStartSol, mStart, mPair, fPair, ePair, eFee, xVenue, xSplit, meteora */
  const APP = { venue: () => venue, pair: () => pair, feeBps: () => feeBps, tokenPick: () => tokenPick, solUsd: () => solUsd, mQuote: () => mQuote, anyQ: () => anyQ, mRate: () => mRate, mFee: () => mFee, mSnipe: () => mSnipe,
    mGrad: () => mGrad, mStartSol: () => mStartSol, mStart: () => mStart, mPair: () => mPair, fPair: () => fPair, ePair: () => ePair, eFee: () => eFee, xVenue: () => xVenue, xSplit: () => xSplit, meteora: () => meteora, pic64: () => pic64 }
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
.zs-cx { --cxh: min(720px, calc(100vh - 150px)); --bh: 176px; --tw: 290px; border-top: 0; }
.zs-cx .cx-me .pn { grid-template-columns: .8fr .65fr .8fr 1.35fr; }
.zs-st { display: inline-flex; align-items: center; gap: 8px; padding: 0 4px; } .zs-st b { font: 500 12px var(--ui); color: var(--tx); font-variant-numeric: tabular-nums; } .zs-st small { padding: 0; min-width: 76px; font-variant-numeric: tabular-nums; }
.zs-st b::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 7px; border-radius: 50%; background: var(--g); vertical-align: 1px; }
.cx-bar .zs-st button { border: 1px solid var(--ln); height: 20px; font-size: 11.5px; padding: 0 7px; }
@media (max-width: 760px) { .zs-cx { --cxh: auto; grid-template-columns: minmax(0, 1fr); grid-template-rows: 46px auto 360px 220px auto auto; } .zs-cx > * { grid-column: 1 !important; grid-row: auto !important; border-left: 0 !important; } .zs-cx .cx-vol { padding: 6px 10px; } .zs-cx .cx-bar { overflow-x: auto; } }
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
  let back = null, S = null, seed = 1, res = null, runId = 0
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
    paint()
  }
  // the launch as it would look on the coin page (2026-12-24, owner: "the candles are meant to be exact as they look on the trenches
  // tab like axiom and the buy animation shouldnt be a vid, it should be as if someones actually buying but its my buy tasks"): the
  // Trenches coin page's own layout, styles and chart settings (DzzCoin.css / look / span, so the two can't drift apart), on the
  // clock on the wall: each trade lands at its own moment, moves its candle, enters the trades column and the holders. No player.
  let TT = null, run1 = null, cp = null
  const TFS = [['1S', '1s', 1], ['5S', '5s', 5], ['15S', '15s', 15], ['1', '1m', 60], ['5', '5m', 300]]
  const F = () => window.DzzTrenches?.fmt || {}, ic = (n) => window.DzzTrenches?.ic?.(n) || ''
  const SOLI = () => (DU() === 'SOL' ? '<img class="solm cx-sol" src="/assets/venues/sol.svg" alt="SOL">' : '')
  const fs = (n) => { const f = F().fS; return SOLI() + (f ? f(toS(n)) : unitfS(n)) }
  const nameOf = (key) => { const w = res.wallets.find((x) => x.key === key); return key === 'dev' ? 'Dev' : w?.name || short(w?.addr || key) }
  const setH = (id, v) => { const el = $(id); if (el && el._h !== v) { el._h = v; el.innerHTML = v } }
  const mcU = (m) => (V?.qUsd ? (F().fU ? F().fU(m * V.qUsd) : money(m)) : nat(m))
  // what the chart plots: market cap or price, in dollars or in SOL (the coin page's own switches)
  const plot = (m) => { const v = cp.cur === 'usd' && V.qUsd ? m * V.qUsd : toS(m); return cp.unit === 'mc' ? v : v / (res.supply / 1e6) }
  function stopLive() { if (run1) { clearInterval(run1.timer); run1 = null } }
  function startLive() {
    stopLive()
    run1 = { i: 0, t0: Date.now() + 900, got: [], timer: 0, mc: res.startMc }   // a breath, then the launch block
    run1.timer = setInterval(tick, 60); TT?.setBars([], { reset: true }); TT?.setBubbles([]); paintLive(true); tick()
  }
  function tick() {
    const r = run1; if (!r || !res) return
    if (!back || back.hidden) return stopLive()
    const el = (Date.now() - r.t0) / 1000; let hit = false
    while (r.i < res.trades.length && res.trades[r.i].t <= el) { const x = res.trades[r.i++]; r.got.push({ x, at: r.t0 + x.t * 1000 }); r.mc = x.m1; hit = true }
    if (hit) { bars1(); paintLive(true) } else if (Date.now() - (r.p || 0) > 250) paintLive(false)
    if (r.i >= res.trades.length && !r.done && el > res.lastT + 0.4) { r.done = true; paintLive(true) }
  }
  // someone waiting on a long gap can go straight to the next buy, or have the rest land now
  function skip() { const r = run1; if (!r || r.i >= res.trades.length) return; r.t0 -= Math.max(0, res.trades[r.i].t * 1000 - (Date.now() - r.t0) - 250); tick() }
  function finish() {
    const r = run1; if (!r) return
    r.t0 = Date.now() - (res.lastT + 0.5) * 1000; r.got = res.trades.map((x) => ({ x, at: r.t0 + x.t * 1000 })); r.i = res.trades.length; r.mc = res.endMc; r.done = true
    bars1(true); paintLive(true)
  }
  // candles exactly as the coin page's feed builds them: one per bucket that traded, each opening where the last one closed
  function bars1(reset) {
    const r = run1; if (!TT || !r) return
    const sec = (TFS.find((x) => x[0] === cp.tf) || TFS[0])[2], out = []; let last = plot(res.startMc)
    for (const { x, at } of r.got) {
      const k = Math.floor(at / 1000 / sec) * sec, p = plot(x.m1), v = toS(x.amt), b = out[out.length - 1]
      if (b && b.time === k) { b.high = Math.max(b.high, p); b.low = Math.min(b.low, p); b.close = p; b.volume += v }
      else out.push({ time: k, open: last, high: Math.max(last, p), low: Math.min(last, p), close: p, volume: v })
      last = p
    }
    const n0 = TT.bars().length
    TT.setBars(out, { reset: !!reset || !n0 }); TT.status('')
    if ((reset || !n0) && out.length) { const w = $('zsBox')?.clientWidth || 600; window.DzzCoin.span(TT, w); requestAnimationFrame(() => TT && window.DzzCoin.span(TT, w)) }
    marks1()
  }
  function marks1() {
    if (!TT || !run1) return
    const f = F(), u = DU()
    TT.setBubbles(run1.got.map(({ x, at }) => { const nm = nameOf(x.key), dev = x.key === 'dev'; return { time: Math.floor(at / 1000), value: plot(x.m1), kind: dev ? 'dev' : 'tracked', side: x.side, letter: nm[0],
      tip: { title: `${dev ? 'Dev' : nm} ${x.side === 'sell' ? 'sold' : 'bought'}`, lines: [`${unitfS(x.amt)} ${u}${V.qUsd ? ' · ' + (f.fU ? f.fU(x.amt * V.qUsd) : dollars(x.amt * V.qUsd)) : ''}`, 'MC ' + mcU(x.m1), new Date(at).toLocaleTimeString([], { hour12: false }), ROLE[x.role]?.[0] || ''].filter(Boolean) } } }), { visible: cp.marks })
  }
  // each wallet as it stands now, from the trades that have landed
  function held() {
    const m = new Map()
    for (const { x } of run1.got) { let w = m.get(x.key); if (!w) m.set(x.key, (w = { key: x.key, in: 0, out: 0, tok: 0n, got: 0n, buys: 0, sells: 0, roles: new Set() })); w.roles.add(x.role); if (x.side === 'sell') { w.out += x.amt; w.tok -= x.tokens; w.sells++ } else { w.in += x.amt; w.tok += x.tokens; w.got += x.tokens; w.buys++ } }
    return [...m.values()].sort((a, b) => (b.tok > a.tok ? 1 : b.tok < a.tok ? -1 : 0))
  }
  const avgMc = (spent, tokIn) => (spent / (Number(tokIn) / 1e6)) * (res.supply / 1e6)   // average price paid per token, as a market cap
  function status() {
    const r = run1, left = res.trades.length - r.i, el = (Date.now() - r.t0) / 1000
    const T = res.trades.filter((x) => x.role === 'buyer').length, n = r.got.filter((g) => g.x.role === 'buyer').length
    if (r.done || !left) return `<b>${T ? 'Buy task finished' : 'Every buy is in'}</b><button type="button" data-z="again">Run again</button>`
    if (!r.got.length) return '<b>Launching…</b>'
    const nx = res.trades[r.i], s = Math.ceil(nx.t - el), who = nx.side === 'sell' ? 'dev sell' : nx.role === 'buyer' ? 'next buy' : 'next wallet'
    return `<b>${n || nx.role === 'buyer' ? `Buy task ${n} / ${T}` : `${r.got.length} / ${res.trades.length} buys in`}</b><small>${who} ${s > 0 ? 'in ' + (s >= 60 ? clock(s) : s + 's') : 'now'}</small>${s > 3 ? '<button type="button" data-z="skip">Skip the wait</button>' : ''}<button type="button" data-z="finish">Land the rest</button>`
  }
  function paintLive(full) {
    const r = run1; if (!r || !$('zsCx')) return
    const f = F(), now = Date.now(); r.p = now
    setH('zsSt', status()); setH('zsAge', r.got.length ? (f.fAge ? f.fAge(now - r.t0) : clock((now - r.t0) / 1000)) : '0s')
    setH('zsTL', r.got.length ? r.got.slice(-200).reverse().map(({ x, at }) => `<div class="cx-tr${x.key === 'dev' ? '' : ' mine'}"><span class="${x.side === 'sell' ? 's' : 'b'}">${fs(x.amt)}</span><span>${mcU(x.m1)}</span><span class="w">${esc(nameOf(x.key))}${x.key === 'dev' ? '<em class="dev">DEV</em>' : '<em>YOU</em>'}</span><span class="ag">${f.fAge ? f.fAge(now - at) : ''}</span></div>`).join('') : '<div class="cx-empty">No trades yet</div>')
    if (!full) return
    const last = r.got[r.got.length - 1]?.x, ws = held(), B = r.got.filter((g) => g.x.side !== 'sell'), Q = r.got.filter((g) => g.x.side === 'sell'), sum = (a) => a.reduce((n, g) => n + g.x.amt, 0), usdv = (n) => (V.qUsd ? (f.fU ? f.fU(n * V.qUsd) : dollars(n * V.qUsd)) : nat(n))
    const ath = Math.max(res.startMc, ...r.got.map((g) => g.x.m1)), raised = last ? last.q1 : 0, bv = sum(B), sv = sum(Q), sup = res.supply
    setH('zsMc', mcU(r.mc))
    const px = V.qUsd ? (r.mc * V.qUsd) / (sup / 1e6) : null
    const bc = res.target > 0 ? Math.min(100, (raised / res.target) * 100) : null
    setH('zsFigs', [['ATH', mcU(ath)], ['Price', px != null ? '$' + (window.DzzChart?.fmt ? DzzChart.fmt(px) : px.toPrecision(3)) : '—'], ['Holders', ws.filter((w) => w.tok > 0n).length], ['Yours', pct((ws.reduce((n, w) => n + Number(w.tok), 0) / sup) * 100)], ['B.Curve', bc != null ? bc.toFixed(1) + '%' : '—']].map(([k, v]) => `<div class="cx-f"><span>${k}</span><b>${v}</b></div>`).join(''))
    setH('zsVol', `<div><span>5m Vol</span><b>${usdv(bv + sv)}</b></div><div><span>Buys</span><b class="g">${B.length} / ${usdv(bv)}</b></div><div><span>Sells</span><b class="r">${Q.length} / ${usdv(sv)}</b></div><div><span>Net Vol.</span><b class="${bv >= sv ? 'g' : 'r'}">${bv >= sv ? '+' : '-'}${usdv(Math.abs(bv - sv))}</b></div>`)
    setH('zsTN', r.got.length ? r.got.length + ' trades' : '')
    const val = (w) => (Number(w.tok) / sup) * r.mc, hold = ws.reduce((n, w) => n + val(w), 0), pnl = sv + hold - bv
    setH('zsPnl', `<div><span>Bought</span><b class="g">${fs(bv)}</b></div><div><span>Sold</span><b class="r">${fs(sv)}</b></div><div><span>Holding</span><b>${fs(hold)}</b></div><div><span>PnL</span><b class="${pnl >= 0 ? 'g' : 'r'}">${pnl >= 0 ? '+' : '-'}${f.fS ? f.fS(Math.abs(toS(pnl))) : unitfS(Math.abs(pnl))}${bv > 0 ? ` (${pnl >= 0 ? '+' : '-'}${Math.round(Math.abs(pnl / bv) * 100)}%)` : ''}</b></div>`)
    setH('zsHC', ws.length || '')
    setH('zsTB', ws.length ? `<table class="cx-tbl"><thead><tr><th>#</th><th>Wallet</th><th>Bought</th><th>Sold</th><th>Remaining</th><th>% supply</th><th>Avg entry</th></tr></thead><tbody>${ws.map((w, i) => { const p = (Number(w.tok) / sup) * 100; return `<tr><td class="n">${i + 1}</td><td class="w">${esc(nameOf(w.key))}${w.key === 'dev' ? '<em class="dev">DEV</em>' : [...w.roles].map((k) => `<em>${ROLE[k][0]}</em>`).join('')}</td><td class="g">${fs(w.in)}<span class="sub">${w.buys} buy${w.buys === 1 ? '' : 's'}</span></td><td class="${w.out ? 'r' : 'm'}">${w.out ? fs(w.out) : '—'}</td><td>${tokf(w.tok)}<span class="sub">${usdv(val(w))}</span></td><td>${pct(p)}<span class="bar"><i style="width:${Math.min(100, p * 5).toFixed(0)}%"></i></span></td><td>${w.got ? mcU(avgMc(w.in, w.got)) : '—'}</td></tr>` }).join('')}</tbody></table>` : '<div class="cx-empty">Waiting for the launch block</div>')
  }
  function tools1() {
    const b = $('zsTools'); if (!b) return
    b.querySelector('select').value = cp.tf
    b.querySelectorAll('[data-cur]').forEach((x) => x.classList.toggle('acc', x.dataset.cur === cp.cur)); b.querySelectorAll('[data-unit]').forEach((x) => x.classList.toggle('acc', x.dataset.unit === cp.unit))
    const m = b.querySelector('[data-z="marks"]'); m.classList.toggle('acc', !cp.marks); m.innerHTML = ic(cp.marks ? 'eye' : 'eyeoff') + 'Hide All'
    $('zsCx').classList.toggle('mono-off', !cp.mono)
    if (!TT) return
    const D = window.DzzChart.fmt, tf = (TFS.find((x) => x[0] === cp.tf) || TFS[0])[1], usd = cp.cur === 'usd' && V.qUsd
    TT.setFormat(D, (v) => (usd ? '$' : '') + D(v)); TT.setTitle(`${S.name || S.sym || 'Untitled coin'}/${usd ? 'USD' : DU()} on ${VNAME[S.venue] || S.venue} · ${tf} · dzz`, '')
    window.DzzCoin.look(TT, cp)
  }
  function paint() {
    const r = res, cut = [...V.cut, r.over ? `A later buy of ${unitfS(r.over.amt)} ${DU()} would be more than the curve has left, so it is not played.` : ''].filter(Boolean), sym = S.sym || 'COIN'
    dropChart(); window.DzzCoin.css(); window.DzzTrenches?.sprite?.()
    cp = { ...window.DzzCoin.chartPref() }; if (!TFS.some((x) => x[0] === cp.tf)) cp.tf = '1S'; if (!V.qUsd) cp.cur = 'native'
    const im = app('pic64') || ''
    $('smBody').innerHTML = `<div class="cx zs-cx" id="zsCx">
      <header class="cx-hd"><div class="cx-id" style="padding-left:6px"><div class="cx-pic"><div class="cx-av">${im ? `<img src="${esc(im)}" alt="">` : esc(sym.slice(0, 2).toUpperCase())}</div></div><div class="cx-nm"><div class="l1"><b>${esc(sym)}</b><span>${esc(S.name || 'Untitled coin')}</span></div><div class="l2"><span class="ag" id="zsAge">0s</span></div></div></div>
        <div class="cx-mc" id="zsMc"></div><div id="zsFigs" style="display:flex;align-items:center;gap:22px;min-width:0;overflow:hidden"></div></header>
      <div class="cx-vol" id="zsVol"></div>
      <section class="cx-chart"><div class="cx-bar" id="zsTools"><select title="Timeframe">${TFS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><span class="sep"></span>
          <button type="button" data-z="mono" title="Candle colours: Axiom mono or green / red">${ic('top')}</button><span class="sep"></span><button type="button" data-z="marks" title="Hide or show the trade marks"></button><span class="sep"></span>
          ${V.qUsd ? `<button type="button" data-cur="usd">USD</button><span class="dim">/</span>` : ''}<button type="button" data-cur="native">${esc(DU())}</button><span class="sep"></span>
          <button type="button" data-unit="mc">MarketCap</button><span class="dim">/</span><button type="button" data-unit="price">Price</button><span class="sp"></span><span class="zs-st" id="zsSt"></span></div>
        <div class="cx-cbox" id="zsBox"><div class="cx-skel">Loading candles…</div></div></section>
      <section class="cx-trades"><div class="cx-tt"><button type="button" class="on">Trades</button><span class="sp"></span><small id="zsTN"></small></div><div class="cx-th"><span>Amnt</span><span>MC</span><span>Trader</span><span>Age</span></div><div class="cx-tl" id="zsTL"></div></section>
      <section class="cx-bot"><div class="cx-bt"><button type="button" class="on">Holders <b id="zsHC"></b></button><span class="sp"></span><small>${esc([V.label, ...cut].join(' · '))}</small></div><div class="cx-tb" id="zsTB"></div></section>
      <aside class="cx-me"><div class="pn" id="zsPnl"></div></aside></div>`
    $('zsTools').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return; const z = b.dataset.z
      if (z === 'skip') return skip(); if (z === 'finish') return finish(); if (z === 'again') return startLive()
      if (z === 'mono') { cp.mono = !cp.mono; return tools1() }
      if (z === 'marks') { cp.marks = !cp.marks; tools1(); return marks1() }
      if (b.dataset.cur) cp.cur = b.dataset.cur; else if (b.dataset.unit) cp.unit = b.dataset.unit; else return
      tools1(); bars1(true)
    }
    $('zsTools').querySelector('select').onchange = (e) => { cp.tf = e.target.value; tools1(); bars1(true) }
    tools1(); startLive()
    const my = runId
    window.DzzChart.load().then(() => {
      const box = $('zsBox'); if (my !== runId || !box || back.hidden) return
      const el = document.createElement('div'); box.replaceChildren(el); TT = window.DzzChart.create(el, {}); window.__zsChart = TT   // tests read it
      const tz = el.querySelector('.dzc-tz'), base = tz?.textContent || ''; if (tz) { const c = () => { if (!tz.isConnected) return clearInterval(iv); tz.textContent = new Date().toLocaleTimeString([], { hour12: false }) + ' ' + base }, iv = setInterval(c, 1000); c() }
      tools1(); if (run1?.got.length) bars1(true)
    }).catch(() => { const box = $('zsBox'); if (box) box.innerHTML = '<div class="cx-empty">The chart did not load. Check the connection, then open Simulate again.</div>' })
  }
  function dropChart() { stopLive(); if (TT) { try { TT.destroy() } catch {} TT = null } }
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
