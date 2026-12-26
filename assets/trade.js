// dzz trade router: window.DzzTrade. One trading interface for every coin dzz trades, so Tasks and the Live screen work on any
// venue. It finds where a coin trades, then calls that venue's engine with the SAME arguments and gets the SAME result shapes.
//
//   venueOf(mint, { fresh? })      -> { venue, engine, launchpad, state }   (cached 20 s; a graduated venue is kept)
//        venue   'pump'               pump.fun bonding curve            engine PumpLaunch (assets/launcher.js)
//                'pump-graduated'     left the pump.fun curve           engine Jupiter (through MeteoraLaunch.jupBuyBundle / jupSellBundle, SOL pair)
//                'meteora-dbc'        Meteora Dynamic Bonding Curve     engine MeteoraLaunch (assets/meteora.js, loaded on first use)
//                'meteora-graduated'  migrated to its DAMM v2 / v1 pool engine MeteoraLaunch (routes through Jupiter by itself)
//                'other'              anything else                     engine Jupiter (SOL pair), as far as Jupiter routes it
//        state   the venue's curveState (below), when there is one
//   curveState(mint)  -> null, or PumpLaunch.curveState's fields { mcSol, realSol, tokensLeft, complete, creator, quoteMint, sol } PLUS, for
//                     every venue: { venue, quoteSymbol, quoteDecimals, baseDecimals, supply (raw), mcQuote, realQuote, progress (0-100), feeBps? }
//                     On Meteora: realQuote / mcQuote are in the pair's units (SOL, USDC, WBTC ...); realSol / mcSol are converted at
//                     Jupiter's rate (equal on a SOL pair, null without a rate). Tasks should count "outside" money in realQuote.
//   buyBundle({ mint, wallets: [{ secret, sol }], slippage %, tip? }, note)          amounts in the PAIR's units (`sol` = SOL / USDC / WBTC)
//        -> { sigs, tip, tipSource, bundles, results: [{ address, sol, ok, sig, error, tokens?, feeBps? }] }
//   sellBundle({ mint, wallets: [{ secret, pct? | tokens? }], slippage %, tip? }, note)
//        -> { sigs, sold: [{ address, tokens, sol }], results: [{ address, tokens, sol, ok, sig, error }], tip, tipSource, bundles }
//        Both throw only when NOTHING landed (the error carries .results); a wallet that would fail is reported, not sent (Meteora).
//   holdings(mint, owners) -> { [owner]: BigInt raw }   token accounts under both token programs; a failed read throws
//   engine(venue) -> the engine object (PumpLaunch / MeteoraLaunch), loading meteora.js when needed
//   isMeteora(venue), forget(mint)
// The tip is always the kit's tipFloor (Jito's landed median via /api/h/tip); there is no fee / tip / slippage setting here.
// Keys never leave the page: engines sign locally and send only signed transactions (Solana RPCs, Jito block engines).
;(() => {
  const CACHE = new Map(), TTL = 20000
  let metLoad = null
  // the Meteora engine, loaded the way the app loads it (one script tag, the site's RPC gateway for reads)
  function meteora() {
    if (window.MeteoraLaunch?.curveState) return Promise.resolve(window.MeteoraLaunch)
    return (metLoad ||= new Promise((ok, no) => {
      globalThis.PUMP_LAUNCH_CONFIG = Object.assign(globalThis.PUMP_LAUNCH_CONFIG || {}, { rpc: location.origin + '/api/h/rpc' })
      const src = (typeof METEORA_JS === 'string' && METEORA_JS) || '/assets/meteora.js'
      const have = [...document.scripts].find((s) => s.src && s.src.includes('/assets/meteora.js'))
      const done = () => (window.MeteoraLaunch?.curveState ? ok(window.MeteoraLaunch) : no(new Error('the Meteora engine did not load')))
      if (have) { if (window.MeteoraLaunch) return done(); have.addEventListener('load', done); have.addEventListener('error', () => { metLoad = null; no(new Error('the Meteora engine did not load')) }); return }
      const t = document.createElement('script'); t.src = src; t.onload = done; t.onerror = () => { metLoad = null; no(new Error('the Meteora engine did not load, try again')) }; document.head.append(t)
    }))
  }
  const pump = () => { if (!window.PumpLaunch?.curveState) throw new Error('the pump.fun engine is still loading'); return window.PumpLaunch }
  const isMeteora = (v) => /^meteora/.test(String(v?.venue || v || ''))
  const withTimeout = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(() => ok(null), ms))])
  async function jupToken(mint) {
    try { const r = await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + encodeURIComponent(mint), { signal: AbortSignal.timeout(6000) }); const j = await r.json(); return (Array.isArray(j) ? j : []).find((t) => t?.id === mint) || null } catch { return null }
  }
  // pump.fun's curve in the common shape
  function pumpShape(c) {
    if (!c) return null
    const CURVE = 793_100_000_000_000
    return { ...c, venue: c.complete ? 'pump-graduated' : 'pump', quoteSymbol: c.sol ? 'SOL' : 'quote', quoteDecimals: 9, baseDecimals: 6, supply: 1e15, mcQuote: c.mcSol, realQuote: c.realSol, progress: c.complete ? 100 : Math.max(0, Math.min(100, (1 - c.tokensLeft / CURVE) * 100)) }
  }
  async function detect(mint) {
    // a Meteora coin this page already knows (its pool is remembered): no question to Jupiter first
    const known = window.MeteoraLaunch?.peek?.(mint); if (known) return { venue: known.venue, launchpad: 'met-dbc', state: known, jt: null }
    // asked side by side: pump.fun's own curve answers in one read, Jupiter only has to settle the rest
    const jp = jupToken(mint), quick = await Promise.race([(async () => { try { return pumpShape(await withTimeout(pump().curveState(mint), 6000)) } catch { return null } })(), jp.then(() => null)])
    if (quick && !quick.complete) return { venue: quick.venue, launchpad: 'pump.fun', state: quick, jt: null }
    const jt = await jp, lp = jt?.launchpad || ''
    const tryPump = async () => { try { return pumpShape(await withTimeout(pump().curveState(mint), 6000)) } catch { return null } }
    const tryMet = async (force) => { try { const M = await meteora(); return await withTimeout(M.curveState(mint, force ? { force: true } : {}), 12000) } catch { return null } }
    if (lp === 'pump.fun') { const st = await tryPump(); if (st) return { venue: st.venue, launchpad: lp, state: st, jt } }
    if (lp === 'met-dbc') { const st = await tryMet(true); if (st) return { venue: st.venue, launchpad: lp, state: st, jt } }
    if (!lp) {   // Jupiter doesn't know it yet (a coin minutes old): ask both engines
      const st = await tryPump(); if (st) return { venue: st.venue, launchpad: 'pump.fun', state: st, jt }
      const sm = await tryMet(true); if (sm) return { venue: sm.venue, launchpad: 'met-dbc', state: sm, jt }
    }
    if (lp === 'pump.fun' && jt?.graduatedPool) return { venue: 'pump-graduated', launchpad: lp, state: null, jt }
    return { venue: 'other', launchpad: lp, state: null, jt }
  }
  async function venueOf(mint, o = {}) {
    mint = String(mint || '').trim()
    const h = CACHE.get(mint)
    if (h?.v && !o.fresh && (Date.now() - h.at < TTL || /graduated$/.test(h.v.venue))) return h.v
    if (h?.pending) return h.pending
    const pending = detect(mint).then((v) => { const out = { ...v, engine: engineName(v.venue) }; CACHE.set(mint, { v: out, at: Date.now() }); return out }).catch((e) => { CACHE.delete(mint); throw e })
    CACHE.set(mint, { ...(h || {}), pending, at: h?.at || 0, v: h?.v })
    return pending
  }
  const engineName = (v) => (v === 'pump' ? 'PumpLaunch' : isMeteora(v) ? 'MeteoraLaunch' : 'Jupiter')
  async function engine(v) { return v === 'pump' ? pump() : meteora() }
  async function curveState(mint) {
    // the venue is only looked up again when it can have changed: an unknown coin, or a curve that just completed
    const h = CACHE.get(String(mint))?.v, v = await venueOf(mint, { fresh: !h || h.venue === 'other' }).catch(() => null); if (!v) return null
    if (v.venue === 'pump' || v.venue === 'pump-graduated') { try { const s = pumpShape(await pump().curveState(mint)); if (s?.complete && v.venue === 'pump') CACHE.delete(String(mint)); return s } catch { return v.state } }
    if (isMeteora(v.venue)) { const s = await (await meteora()).curveState(mint); if (s && s.venue !== v.venue) CACHE.set(String(mint), { v: { ...v, venue: s.venue, state: s }, at: Date.now() }); return s }
    return null
  }
  // the same call on the right engine; pump.fun goes to PumpLaunch with exactly what it was given
  async function trade(kind, args, note) {
    const v = await venueOf(args.mint)
    if (v.venue === 'pump') return pump()[kind + 'Bundle'](args, note)
    const M = await meteora()
    if (isMeteora(v.venue)) return M[kind + 'Bundle'](args, note)
    // left the pump.fun curve, or any other coin: Jupiter, paid / paid out in SOL (or the pump.fun curve's own quote)
    const quoteMint = v.state?.quoteMint || 'So11111111111111111111111111111111111111112'
    return M[kind === 'buy' ? 'jupBuyBundle' : 'jupSellBundle']({ ...args, quoteMint }, note)
  }
  async function holdings(mint, owners) {
    if (window.PumpLaunch?.holdings) return window.PumpLaunch.holdings(mint, owners)   // ATA reads, the same for every venue
    return (await meteora()).holdings(mint, owners)
  }
  // a coin this page just launched: known at once, before any indexer has it
  const seed = (mint, venue, state) => CACHE.set(String(mint), { v: { venue, launchpad: venue === 'pump' ? 'pump.fun' : 'met-dbc', state: state || null, jt: null, engine: engineName(venue) }, at: Date.now() + 60000 })
  window.DzzTrade = {
    seed, venueOf, curveState, holdings, engine, isMeteora,
    buyBundle: (args, note) => trade('buy', args, note),
    sellBundle: (args, note) => trade('sell', args, note),
    forget: (mint) => CACHE.delete(String(mint)),
    // what the router has decided so far (no network): the Live screen reads it to pick its layout quickly
    known: (mint) => CACHE.get(String(mint))?.v || null,
    loadMeteora: meteora,
  }
})()
