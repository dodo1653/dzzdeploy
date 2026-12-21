// dzz Simulate's curve maths: one engine per venue, in integers (BigInt) the way the venue's own program and SDK count, so a
// simulated buy gets the same tokens, pays the same fee and moves the price by the same step as the real one.
//   pump.fun   pump-sdk 4.1.0 (bondingCurve.ts / fees.ts): constant product on virtual reserves, fees from pump.fun's live
//              FeeConfig (market-cap tiers for SOL, stable tiers for USDC, flat fees for other tokens), creator fee rate as set
//              at launch. Fresh curve from pump.fun's Global account, and for a token pair the start depth pump.fun lists for
//              that token (QuoteControl). Dev buy sized like the launcher (2 % + the creator rate held back), other buys like
//              buyBundle (0.5 % fewer tokens than the quote), sells like sellBundle.
//   Meteora    Dynamic Bonding Curve SDK 2.0.0 (math/curve.ts, swapQuote.ts, poolFees/feeScheduler.ts): constant product on the
//              square-root price inside each curve segment (Q64.64), the exact config dzz builds (MeteoraLaunch.rules), the fee
//              scheduler (anti-snipe) by the second, 20 % of each fee to Meteora, the first swap (the dev buy, in the pool's
//              own transaction) at the minimum fee.
// Works in the page (window.DzzCurves) and in node (globalThis.DzzCurves) for tools/simcheck.mjs.
;(() => {
  const G = typeof window !== 'undefined' ? window : globalThis
  const ceilDiv = (a, b) => (a + b - 1n) / b
  const bmin = (a, b) => (a < b ? a : b)
  const big = (v) => (typeof v === 'bigint' ? v : BigInt(v == null ? 0 : v.toString()))

  // ---------------------------------------------------------------- bytes
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  function b58(u8) { let n = 0n; for (const b of u8) n = n * 256n + BigInt(b); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const b of u8) { if (b) break; s = '1' + s } return s }
  const unb64 = (s) => (typeof atob === 'function' ? Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) : Uint8Array.from(Buffer.from(s, 'base64')))
  function reader(d) {
    const v = new DataView(d.buffer, d.byteOffset, d.byteLength)
    return { len: d.length, u8: (o) => d[o], u32: (o) => v.getUint32(o, true), u64: (o) => v.getBigUint64(o, true), u128: (o) => v.getBigUint64(o, true) | (v.getBigUint64(o + 8, true) << 64n), pk: (o) => b58(d.subarray(o, o + 32)) }
  }

  // ---------------------------------------------------------------- pump.fun
  const PUMP = { GLOBAL: '4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5SKy2uB4Jjaxnjf', QUOTE_CONTROL: '6z6GDdfb2AjR9ZhJmAUQ5cipJCVxQvLJhB2H8mCwTFBP', FEE_CONFIG: '8Wf5TiAheLUqBrKXeYg2JtAFFMWtKdG2BSFgqUcPVwTt' }
  const WSOL = 'So11111111111111111111111111111111111111112', WSOL22 = '9pan9bMn5HatX4EJdBwg9VgCa7Uz5HL8N1m5D3NdXejP', NONE = '11111111111111111111111111111111'
  const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
  const solLike = (m) => !m || m === NONE || m === WSOL || m === WSOL22
  // pump.fun's Global account (the pump program IDL's field order; every field is fixed size)
  function pumpGlobal(d) {
    const r = reader(d), has = (o, n) => r.len >= o + n
    return {
      vT0: r.u64(73), vS0: r.u64(81), rT0: r.u64(89), supply: r.u64(97), feeBps: r.u64(105), creatorBps: r.u64(154), mayhem: has(515, 1) && !!r.u8(515),
      vQ0: has(1005, 8) ? r.u64(1005) : 0n, white: has(1013, 32) ? [r.pk(1013)].filter((m) => m !== NONE) : [],
      creatorConfigurable: has(1045, 1) && !!r.u8(1045), maxCreatorBps: has(1046, 8) ? r.u64(1046) : 0n,
    }
  }
  // QuoteControl: the tokens pump.fun lets a new coin pair with, each with the virtual depth its curves start at
  function pumpQuoteControl(d) { const r = reader(d), n = r.u32(104), mints = []; for (let i = 0; i < n && 108 + i * 40 + 40 <= r.len; i++) mints.push({ mint: r.pk(108 + i * 40), vQ: r.u64(108 + i * 40 + 32) }); return { mints } }
  // FeeConfig (pump fee program): flat fees, market-cap tiers, stable tiers (accounts of 4073+ bytes), exotic flat fees (4097+)
  function pumpFeeConfig(d) {
    const r = reader(d), fees = (o) => ({ lp: r.u64(o), protocol: r.u64(o + 8), creator: r.u64(o + 16) })
    const tiers = (o) => { const n = r.u32(o), out = []; for (let i = 0; i < n; i++) { const p = o + 4 + i * 40; out.push({ threshold: r.u128(p), fees: fees(p + 16) }) } return { list: out, end: o + 4 + n * 40 } }
    const flat = fees(41), t = tiers(65)
    let stable = { list: [], end: t.end }, exotic = { lp: 0n, protocol: 0n, creator: 0n }
    if (r.len >= 4073) { stable = tiers(t.end); if (r.len >= 4097) exotic = fees(stable.end) }
    return { flat, tiers: t.list, stable: stable.list, exotic }
  }
  const zero = (f) => !f.lp && !f.protocol && !f.creator
  function tierOf(list, mc) { if (!list.length) return null; if (mc < list[0].threshold) return list[0].fees; for (const t of [...list].reverse()) if (mc >= t.threshold) return t.fees; return list[0].fees }
  // computeFeesBps: the schedule for this market cap, the coin's own creator rate in place of the scheduled one when it set one
  function pumpFees(P, c) {
    let s
    if (P.fc) {
      const mc = (c.vQ * P.supply) / c.vT
      s = solLike(P.quoteMint) ? tierOf(P.fc.tiers, mc) : P.quoteMint === USDC ? tierOf(P.fc.stable.length ? P.fc.stable : P.fc.tiers, mc) : zero(P.fc.exotic) ? P.fc.flat : P.fc.exotic
    }
    const protocol = s ? s.protocol : P.g.feeBps, creator = s ? s.creator : P.g.creatorBps
    return { protocol, creator: P.g.creatorConfigurable && P.creatorBps > 0n ? P.creatorBps : creator }
  }
  // a fresh pump.fun curve for this pair. quoteMint: null for SOL, else the token's mint. feeBps: the launch card's creator fee.
  function pump({ global, feeConfig = null, quoteControl = null, quoteMint = null, quoteDecimals = 9, feeBps = 0 }) {
    const g = global, sol = solLike(quoteMint)
    let vQ0, vQsize
    if (sol) vQ0 = vQsize = g.vS0
    else {
      const listed = quoteControl?.mints.find((m) => m.mint === quoteMint), white = g.white.includes(quoteMint)
      if (!listed && !white) throw new Error('pump.fun does not list that token as a pair right now')
      vQ0 = white ? g.vQ0 : listed.vQ                                   // what the program starts the curve at (pump-sdk initialVirtualQuoteReservesFor)
      vQsize = listed ? listed.vQ : g.vQ0                               // what the launcher sizes the dev buy on (launcher.js build)
    }
    const bps = (() => { const m = g.maxCreatorBps > 0n ? g.maxCreatorBps : 300n, b = BigInt(Math.max(0, Math.round(+feeBps || 0))); return b > m ? m : b })()
    const P = { g, fc: feeConfig, quoteMint: sol ? null : quoteMint, supply: g.supply, creatorBps: bps }
    const c = { vT: g.vT0, vQ: vQ0, rT: g.rT0, rQ: 0n }
    const fee = (a, f) => ceilDiv(a * f.protocol, 10000n) + ceilDiv(a * f.creator, 10000n)
    const take = (out) => { const net = (c.vQ * out) / (c.vT - out) + 1n; c.vT -= out; c.vQ += net; c.rT -= out; c.rQ += net; return net }
    const k0 = g.vT0 * vQ0, dec = quoteDecimals, unit = 10 ** dec
    const E = {
      venue: 'pump', dec, baseDec: 6, supply: g.supply, startQ: vQ0, bps,
      get done() { return c.rT <= 0n }, state: () => ({ ...c }),
      mcRaw: () => (c.vQ * P.supply) / c.vT, mc: () => Number((c.vQ * P.supply) / c.vT) / unit,
      raised: () => Number(c.rQ) / unit, target: () => Number(k0 / (g.vT0 - g.rT0) - vQ0) / unit, filled: () => Number(((g.rT0 - c.rT) * 1000000n) / g.rT0) / 1e4,
      fees: () => { const f = pumpFees(P, c); return { protocol: Number(f.protocol), creator: Number(f.creator) } },
      // amountIn: raw quote units. dev: the launcher's dev buy (sized before the coin exists). plan: a first-block buy, sized by
      // the launcher's plan() on a fresh curve object whose creator is still empty, so its quote leaves the creator fee out
      // (pump-sdk getBuyTokenAmountFromSolAmount); the buy itself still pays it. Else a buyBundle buy on the live curve.
      buy(amountIn, { dev = false, plan = false } = {}) {
        amountIn = big(amountIn); if (amountIn <= 0n || c.rT <= 0n) return null
        const f = pumpFees(P, c)
        let out
        if (dev) { const net = (amountIn * (10000n - 200n - bps)) / 10000n; out = g.vT0 - (g.vT0 * vQsize) / (vQsize + net) }
        else { const tot = f.protocol + (plan ? 0n : f.creator), inp = ((amountIn - 1n) * 10000n) / (tot + 10000n); out = bmin((inp * c.vT) / (c.vQ + inp), c.rT); out = (out * 995n) / 1000n }
        out = bmin(out, c.rT); if (out <= 0n) return null
        const net = take(out), paid = fee(net, f)
        return { tokens: out, spent: net + paid, fee: paid, into: net }
      },
      sell(tokens) {
        tokens = big(tokens); if (tokens <= 0n) return null
        const f = pumpFees(P, c), gross = (tokens * c.vQ) / (c.vT + tokens), paid = fee(gross, f)
        c.vT += tokens; c.vQ -= gross; c.rT += tokens; c.rQ -= gross
        return { tokens, got: gross - paid, fee: paid, out: gross }
      },
      // the market cap as the curve fills: n points from empty to graduation (quote raised, market cap), both in whole units
      path(n = 96) { const vEnd = k0 / (g.vT0 - g.rT0), out = []; for (let i = 0; i <= n; i++) { const vQ = vQ0 + ((vEnd - vQ0) * BigInt(i)) / BigInt(n), vT = k0 / vQ; out.push([Number(vQ - vQ0) / unit, Number((vQ * P.supply) / vT) / unit]) } return out },
    }
    return E
  }

  // ---------------------------------------------------------------- Meteora Dynamic Bonding Curve
  const Q64 = 1n << 64n, U128_MAX = (1n << 128n) - 1n, FEE_DEN = 1000000000n, MAX_FEE = 990000000n
  const mulDiv = (x, y, d, up) => { const p = x * y; return up ? (p + d - 1n) / d : p / d }
  const dQuote = (lo, hi, L, up) => { const p = L * (hi - lo), den = 1n << 128n; return up ? (p + den - 1n) / den : p >> 128n }   // getDeltaAmountQuoteUnsigned256
  const dBase = (lo, hi, L, up) => mulDiv(L, hi - lo, lo * hi, up)                                                                   // getDeltaAmountBaseUnsigned256
  const nextFromQuoteIn = (s, L, a) => s + (a << 128n) / L                                                                            // rounding down
  const nextFromBaseIn = (s, L, a) => (a === 0n ? s : mulDiv(L, s, L + a * s, true))                                                  // rounding up
  function powQ64(base, exp) {                                                    // utilsMath pow (base < 1 in Q64, exp >= 0)
    if (exp === 0n) return Q64
    let sq = base, res = Q64, inv = false
    if (sq >= res) { sq = U128_MAX / sq; inv = true }
    for (let r = exp; r > 0n; r >>= 1n) { if (r & 1n) res = (res * sq) >> 64n; sq = (sq * sq) >> 64n }
    return inv ? U128_MAX / res : res
  }
  // the pool's config as MeteoraLaunch.rules() returns it (bn.js values) -> plain BigInts
  function dbcConfig(cfg) {
    const bf = cfg.poolFees.baseFee, dyn = cfg.poolFees.dynamicFee
    const curve = cfg.curve.map((p) => ({ s: big(p.sqrtPrice), l: big(p.liquidity) }))
    return {
      sqrtStart: big(cfg.sqrtStartPrice), curve, threshold: big(cfg.migrationQuoteThreshold), collectFeeMode: +cfg.collectFeeMode, firstMin: !!cfg.enableFirstSwapWithMinFee,
      base: { cliff: big(bf.cliffFeeNumerator), periods: BigInt(+bf.firstFactor || 0), freq: big(bf.secondFactor), rf: big(bf.thirdFactor), mode: +bf.baseFeeMode },
      dyn: dyn ? { binStep: BigInt(dyn.binStep), vfc: BigInt(dyn.variableFeeControl) } : null,
      supply: big(cfg.tokenSupply?.preMigrationTokenSupply ?? 0), baseDec: +cfg.tokenDecimal || 6,
    }
  }
  function liveCurve(curve) { const i = curve.findIndex((p) => p.s === 0n || p.l === 0n); return i < 0 ? curve : curve.slice(0, i) }
  function migrationSqrt(C) {                                                     // getMigrationThresholdPrice
    let left = C.threshold, s = C.sqrtStart
    for (const p of liveCurve(C.curve)) { const m = dQuote(s, p.s, p.l, true); if (m > left) return nextFromQuoteIn(s, p.l, left); left -= m; s = p.s }
    if (left !== 0n) throw new Error('the curve holds less than its graduation amount')
    return s
  }
  function quoteToBase(C, sqrt, amountIn, stop) {                                 // calculateQuoteToBaseFromAmountIn
    let out = 0n, s = sqrt, left = amountIn
    for (const p of C.curve) {
      if (p.s === 0n || p.l === 0n) break
      const ref = bmin(stop, p.s); if (!(ref > s)) continue
      const max = dQuote(s, ref, p.l, true)
      if (left < max) { const nx = nextFromQuoteIn(s, p.l, left); out += dBase(s, nx, p.l, false); s = nx; left = 0n; break }
      out += dBase(s, ref, p.l, false); s = ref; left -= max
      if (s === stop) break
    }
    return { out, next: s, left }
  }
  function baseFeeAt(B, period) {                                                 // FeeScheduler (linear / exponential), period capped at numberOfPeriod
    const p = period > B.periods ? B.periods : period
    if (B.mode === 0) return B.cliff - p * B.rf
    if (p === 0n) return B.cliff
    return (B.cliff * powQ64(Q64 - (B.rf << 64n) / 10000n, p)) / Q64
  }
  function dbc({ config, quoteDecimals = 9 }) {
    const C = dbcConfig(config), mig = migrationSqrt(C), unit = 10 ** quoteDecimals
    const st = { s: C.sqrtStart, q: 0n, swapped: false }
    const mcOf = (s) => Number((s * s * C.supply * 1000000n) >> 128n) / 1e6 / unit  // price = (sqrt / 2^64)^2 quote raw per base raw, times the supply
    const feeNum = (t, first) => {
      if (first && C.firstMin && !st.swapped) return baseFeeAt(C.base, C.base.periods)
      const base = C.base.freq === 0n ? C.base.cliff : baseFeeAt(C.base, BigInt(Math.max(0, Math.floor(t))) / C.base.freq)
      return base > MAX_FEE ? MAX_FEE : base                                       // no variable fee: the volatility tracker starts at 0 and dzz's only Meteora trade is the first swap
    }
    const E = {
      venue: 'meteora', dec: quoteDecimals, baseDec: C.baseDec, supply: C.supply, config: C, migrationSqrt: mig,
      get done() { return st.q >= C.threshold }, state: () => ({ ...st }),
      mc: () => mcOf(st.s), raised: () => Number(st.q) / unit, target: () => Number(C.threshold) / unit, filled: () => Number((st.q * 1000000n) / C.threshold) / 1e4,
      feeBpsAt: (t, first) => Number(feeNum(t, first)) / 1e5,                          // fee numerator (1e9) -> bps
      // a quote -> base swap, exact in (swapQuote): fee on the input, 20 % of it to Meteora. A buy bigger than what is left of
      // the curve is refused on chain (InsufficientLiquidity): it comes back with .over set and does not move the pool.
      buy(amountIn, { t = 0, first = false } = {}) {
        amountIn = big(amountIn); if (amountIn <= 0n || st.q >= C.threshold) return null
        const num = feeNum(t, first), fee = mulDiv(amountIn, num, FEE_DEN, true), protocol = (fee * 20n) / 100n, inp = amountIn - fee
        const r = quoteToBase(C, st.s, inp, mig)
        if (r.left > 0n) return { over: true, fits: Number(mulDiv(inp - r.left, FEE_DEN, FEE_DEN - num, true)) / unit }
        st.s = r.next; st.q += inp; st.swapped = true
        return { tokens: r.out, spent: amountIn, fee, protocol, into: inp, feeBps: Number(num) / 1e5 }
      },
      sell: () => null,
      path(n = 96) { const out = []; for (let i = 0; i <= n; i++) { const a = (C.threshold * BigInt(i)) / BigInt(n), r = quoteToBase(C, C.sqrtStart, a, mig); out.push([Number(a - r.left) / unit, mcOf(r.next)]) } return out },
    }
    return E
  }

  G.DzzCurves = { pump, pumpGlobal, pumpQuoteControl, pumpFeeConfig, pumpFees, PUMP, dbc, dbcConfig, migrationSqrt, quoteToBase, baseFeeAt, unb64, b58, WSOL, USDC }
})()
