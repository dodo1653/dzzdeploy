// dzz Trenches: Axiom's Pulse / BlockX's Trenches in dzz. Three live columns (New / Final stretch / Graduated) of every
// Solana launchpad coin, plus a Trending table. One click opens a coin in the Live screen (chart, activity, your wallets);
// the bolt button buys at once from the quick-buy dzz wallet(s) through DzzTrade (keys stay in this page).
//
// DATA (all public, CORS open to any origin, read from the browser; checked 2026-12-22 from http://127.0.0.1:8840)
//   Jupiter datapi (what jup.ag/pulse runs on; its app calls the same routes on api.jup.ag/_datapi):
//     POST https://datapi.jup.ag/v1/assets/gems   body {recent|aboutToGraduate|graduated: {timeframe, ...filters}}
//          -> {recent:{assets:[30]}, aboutToGraduate:{assets:[30]}, graduated:{assets:[30]}}  (30 per list, newest first /
//          bonding % first / graduated first). Filters (jup.ag's own schema): launchpads[], minMcap/maxMcap, min/maxVolume<tf>,
//          min/maxHolderCount, min/maxTokenAge (minutes), min/maxBondingCurve, min/maxTopHoldersPercentage, min/maxDevBalancePct,
//          searchInclude/searchExclude (<= 5 words), hasSocials, onlyDexPaid.
//          Polled: the New list every 2 s, all three lists every 6 s (gzip ~11 KB / ~29 KB), only while Trenches is on screen.
//     GET  https://datapi.jup.ag/v1/assets/search?query=<mint,mint,...>   full asset rows (stats5m/1h/6h/24h, audit, holders,
//          bondingCurve, graduatedPool) for up to 60 mints: the cards on screen are refreshed every 2.5 s (oldest first).
//     GET  https://datapi.jup.ag/v2/assets/{toptrending|toptraded|toporganicscore}/{5m|1h|6h|24h}?limit=100[&launchpads=]
//          the Trending table (every 12 s while it is shown): MC, priceChange, liquidity, volume, buys / sells, holders, fees,
//          ctLikes / smartCtLikes, audit, dexPaidAt.
//     GET  https://datapi.jup.ag/v2/charts/<mint>?interval=1_HOUR&candles=1000&type=mcap&quote=usd&to=<ms>   ATH market cap
//          (highest hourly high, ~41 days) for the Trending rows on screen, fetched once each, 3 at a time.
//     Asset fields used: id name symbol icon launchpad metaLaunchpad firstPool.createdAt graduatedPool graduatedAt bondingCurve
//          mcap usdPrice liquidity holderCount fees dev twitter website telegram dexPaidAt organicScore stats*.{buyVolume,
//          sellVolume,numBuys,numSells,numTraders,priceChange} audit.{topHoldersPercentage,devBalancePercentage,sniperPct,
//          insiderPct,bundlerStats.holdingPct,botHoldersPercentage,devMints,devMigrations,mintAuthorityDisabled,
//          freezeAuthorityDisabled,isSus}
//   dzz stream (assets/dzzstream.js, our Worker): DzzStream.onNew = every pump.fun create (+ Bonk via PumpPortal, Meteora
//     DBC when the Worker has a Helius key) ~0.3 s after the chain, before Jupiter lists it (Jupiter takes ~3-6 s); merged by
//     mint. DzzStream.watch(mint) only while the pointer rests on a pump.fun card: its trades move MC / bonding at once.
//   A new pump.fun coin's picture: its metadata JSON (the create's uri) until Jupiter has the icon.
// Everything stops while the section or the tab is hidden. No fee / tip / slippage settings here: quick buy uses the trade
// engine's own lowest landing tip and the Live screen's buy slippage (20 %).
// Settings: localStorage 'dzz-trenches'. API: window.DzzTrenches { stats(), tokens(), refresh() }.
;(() => {
  if (window.DzzTrenches) return
  const API = 'https://datapi.jup.ag', KEY = 'dzz-trenches', CAP = 60, SOL_MINT = 'So11111111111111111111111111111111111111112'
  const COLS = [['new', 'New'], ['final', 'Final stretch'], ['grad', 'Graduated']]
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const num = (v) => (v === '' || v == null || !isFinite(+v) ? null : +v)
  const now = () => Date.now()
  const solUsd = () => window.dzzSolUsd || 0

  // ---------------------------------------------------------------- launchpads (Jupiter's keys)
  const PADS = [
    ['pump.fun', 'pump.fun', '#58d68d'], ['met-dbc', 'Meteora DBC', '#f2753a'], ['letsbonk.fun', 'Bonk', '#f6a53c'],
    ['raydium-launchlab', 'LaunchLab', '#8a7dff'], ['bags.fun', 'Bags', '#35d07f'], ['Believe', 'Believe', '#e8e8e8'],
    ['jup-studio', 'Jup Studio', '#c7f284'], ['moonshot', 'Moonshot', '#dfff70'], ['boop', 'Boop', '#63b6ff'],
    ['pump.fun-mayhem', 'Mayhem', '#ff6b6b'], ['stonkfun', 'StonkFun', '#6fd3ff'], ['heaven', 'Heaven', '#f5e6a8'],
    ['dubdub', 'Anoncoin', '#b0b0b0'], ['time.fun', 'time.fun', '#ff9ad5'], ['cook.meme', 'cook.meme', '#ffb36b'],
  ]
  const PADMAP = new Map(PADS.map((p) => [p[0], p]))
  const LOGO_FILE = { 'raydium-launchlab': 'Raydium.svg', dubdub: 'dubdub.webp', ego: 'ego.webp', revshare: 'revshare.webp', herefun: 'herefun.webp', trench: 'trench.webp', soar: 'soar.webp', ember: 'ember.webp', 'cults.fun': 'cults.fun.png', indiefun: 'indiefun.png', sendshot: 'sendshot.png', tknz: 'tknz.png' }
  const padLogo = (k) => k === 'pump.fun' ? '/assets/venues/pump.png' : k === 'met-dbc' ? '/assets/venues/meteora.svg' : k ? 'https://jup.ag/logos/launchpads/' + (LOGO_FILE[k] || k + '.svg') : ''
  const padName = (k) => PADMAP.get(k)?.[1] || k || 'Unknown'
  const padColor = (k) => PADMAP.get(k)?.[2] || 'rgb(var(--acc-rgb))'
  const STREAM_PAD = { pump: 'pump.fun', 'meteora-dbc': 'met-dbc', bonk: 'letsbonk.fun', launchlab: 'raydium-launchlab', raydium: 'raydium-launchlab' }

  // ---------------------------------------------------------------- settings
  const DEF_F = () => ({ pads: [], kw: '', ex: '', mc: ['', ''], vol: ['', ''], hold: ['', ''], age: ['', ''], bc: ['', ''], top10: ['', ''], dev: ['', ''], snip: ['', ''], soc: { x: false, web: false, tg: false }, dexPaid: false, priced: false })
  const DEF_COL = { new: DEF_F, final: () => ({ ...DEF_F(), hold: ['10', ''], age: ['', '720'], priced: true }), grad: () => ({ ...DEF_F(), priced: true }) }
  const DEF = () => ({ amt: 0.5, wal: '', rows: 'normal', layout: 'cols', one: 'new', tab: 'pulse', finalAt: 70, sound: false, flash: false,
    show: { mc: true, vol: true, fees: true, hold: true, tx: true, audit: true, soc: true, dev: true },
    f: { new: DEF_COL.new(), final: DEF_COL.final(), grad: DEF_COL.grad() }, sort: { new: 'age', final: 'bc', grad: 'grad' },
    trend: { tf: '1h', cat: 'toptrending', pad: '', sort: {} } })
  const S = (() => { const d = DEF(); try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...d, ...s, show: { ...d.show, ...s.show }, f: { new: { ...d.f.new, ...s.f?.new }, final: { ...d.f.final, ...s.f?.final }, grad: { ...d.f.grad, ...s.f?.grad } }, sort: { ...d.sort, ...s.sort }, trend: { ...d.trend, ...s.trend } } } catch { return d } })()
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} }

  // ---------------------------------------------------------------- formatting
  const fN = (n) => {
    const a = Math.abs(n)
    if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e11 ? 0 : a >= 1e10 ? 1 : 2) + 'B'
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2) + 'M'
    if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e5 ? 0 : a >= 1e4 ? 1 : 2) + 'K'
    return a >= 100 ? Math.round(n) + '' : a >= 1 ? n.toFixed(a >= 10 ? 1 : 2).replace(/\.0+$/, '') : a > 0 ? n.toPrecision(2) : '0'
  }
  const fU = (n) => (n == null || !isFinite(n) ? '—' : '$' + fN(n))
  const fI = (n) => (n == null || !isFinite(n) ? '—' : n >= 1e4 ? fN(n) : Math.round(n).toLocaleString('en-US'))
  const fP = (n) => (n == null || !isFinite(n) ? '' : (n >= 10 || n === 0 ? Math.round(n) : n.toFixed(1)) + '%')
  const fS = (n) => (n == null || !isFinite(n) ? '—' : n >= 100 ? Math.round(n) + '' : n >= 1 ? n.toFixed(2) : n >= 0.01 ? n.toFixed(3) : n > 0 ? n.toPrecision(2) : '0')
  const fAge = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? s + 's' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : s < 86400 * 60 ? Math.floor(s / 86400) + 'd' : Math.floor(s / 86400 / 30) + 'mo' }
  const tier = (v, g, a) => (v == null ? '' : v < g ? 't-g' : v < a ? 't-a' : 't-r')
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')

  // ---------------------------------------------------------------- the token store
  const T = new Map()          // mint -> token
  const dirty = new Set()      // mints whose numbers changed since the last frame
  const stat = { streamNew: 0, jupNew: 0, delays: [], srvDelays: [], jupDelays: [], polls: 0, pollErr: 0, enrich: 0, updates: 0, start: now() }
  function blank(m) { return { m, name: '', sym: '', icon: '', lp: '', created: 0, seen: now(), touched: now(), bc: null, grad: false, gradAt: 0, mc: null, mcSol: null, liq: null, vol: null, buys: null, sells: null, traders: null, chg: null, hold: null, top10: null, dev: null, snip: null, ins: null, bund: null, bots: null, devMints: null, devMig: null, fees: null, x: '', web: '', tg: '', dexPaid: false, devAddr: '', organic: null, quote: '', uri: '', j: null, srcS: false, srcJ: false, enrAt: 0, devTok0: 0, sus: false, pulse: false } }
  const set = (t, k, v) => { if (v === undefined || v === null || (typeof v === 'number' && !isFinite(v))) return; if (t[k] !== v) { t[k] = v; return true } }
  function fromJ(a, cat) {
    if (!a?.id) return null
    let t = T.get(a.id), fresh = !t
    if (!t) { t = blank(a.id); T.set(a.id, t); if (cat === 'recent') { stat.jupNew++; const c = Date.parse(a.firstPool?.createdAt || a.createdAt); if (c && now() - c < 120000) stat.jupDelays.push(now() - c) } }
    const au = a.audit || {}, st = a.stats24h || a.stats6h || a.stats1h || a.stats5m || null
    let ch = fresh
    ch = set(t, 'name', a.name) || ch; ch = set(t, 'sym', a.symbol) || ch; ch = set(t, 'icon', a.icon) || ch
    ch = set(t, 'lp', a.launchpad || a.metaLaunchpad || t.lp) || ch
    const c = Date.parse(a.firstPool?.createdAt || a.createdAt); if (c) ch = set(t, 'created', c) || ch
    if (a.bondingCurve != null) ch = set(t, 'bc', Math.max(0, Math.min(100, a.bondingCurve))) || ch
    if (a.graduatedPool || cat === 'graduated') { ch = set(t, 'grad', true) || ch; ch = set(t, 'gradAt', Date.parse(a.graduatedAt) || t.gradAt || c) || ch; t.bc = 100 }
    const mc = a.mcap ?? (a.usdPrice && a.circSupply ? a.usdPrice * a.circSupply : null)
    ch = set(t, 'mc', mc) || ch; ch = set(t, 'liq', a.liquidity) || ch
    if (st) { ch = set(t, 'vol', (st.buyVolume || 0) + (st.sellVolume || 0)) || ch; ch = set(t, 'buys', Math.max(st.numBuys ?? 0, t.buys || 0)) || ch; ch = set(t, 'sells', Math.max(st.numSells ?? 0, t.sells || 0)) || ch; ch = set(t, 'traders', st.numTraders) || ch }
    ch = set(t, 'chg', a.stats24h?.priceChange) || ch
    ch = set(t, 'hold', a.holderCount) || ch; ch = set(t, 'top10', au.topHoldersPercentage) || ch; ch = set(t, 'dev', au.devBalancePercentage) || ch
    ch = set(t, 'snip', au.sniperPct) || ch; ch = set(t, 'ins', au.insiderPct) || ch; ch = set(t, 'bund', au.bundlerStats?.holdingPct) || ch; ch = set(t, 'bots', au.botHoldersPercentage) || ch
    ch = set(t, 'devMints', au.devMints) || ch; ch = set(t, 'devMig', au.devMigrations) || ch; ch = set(t, 'sus', !!au.isSus) || ch
    ch = set(t, 'fees', a.fees) || ch; ch = set(t, 'x', a.twitter || '') || ch; ch = set(t, 'web', a.website || '') || ch; ch = set(t, 'tg', a.telegram || '') || ch
    ch = set(t, 'dexPaid', !!a.dexPaidAt) || ch; ch = set(t, 'devAddr', a.dev || t.devAddr) || ch; ch = set(t, 'organic', a.organicScore) || ch
    t.j = a; t.srcJ = true; t.touched = now(); if (cat === 'recent' || cat === 'final' || cat === 'graduated') t.pulse = true
    if (ch) { dirty.add(t.m); stat.updates++ }
    return t
  }
  let backlog = false   // the stream sends its last creates first when it starts: not counted in the delay figures
  function fromS(x) {
    if (!x?.mint) return null
    let t = T.get(x.mint); const fresh = !t
    if (!t) { t = blank(x.mint); T.set(x.mint, t) }
    t.srcS = true; t.pulse = true; t.touched = now()
    if (fresh) { stat.streamNew++; if (x.t && !backlog) { stat.delays.push(Math.max(0, now() - x.t)); if (x.seen) stat.srvDelays.push(Math.max(0, x.seen - x.t)) } }
    t.name ||= x.name || ''; t.sym ||= x.symbol || ''; t.uri ||= x.uri || ''
    t.lp ||= STREAM_PAD[x.pool] || (/bonk/i.test(x.pool || '') ? 'letsbonk.fun' : /dbc|meteora/i.test(x.pool || '') ? 'met-dbc' : 'pump.fun')
    t.created ||= x.t || now()
    t.quote ||= x.quote || ''
    if (x.vTok && t.bc == null && /pump/.test(t.lp)) t.bc = Math.max(0, Math.min(100, (1 - (x.vTok - 279.9e12) / 793.1e12) * 100))
    if (x.mc && t.mc == null) { t.mcSol = x.mc; if (solUsd()) t.mc = x.mc * solUsd() }
    t.devAddr ||= x.creator || x.dev || ''
    if (x.devTok) { t.devTok0 = x.devTok; if (t.dev == null && x.supply) t.dev = (x.devTok / x.supply) * 100; if (t.hold == null) t.hold = 1; if (t.buys == null) t.buys = 1; if (t.sells == null) t.sells = 0; if (t.vol == null && x.devSol && solUsd()) t.vol = x.devSol * solUsd() }
    dirty.add(t.m)
    if (fresh && /\/ipfs\/|ipfs\.io|pinata|pump\.fun/.test(t.uri) && !t.icon) metaQ.push(t.m), metaPump()   // other hosts mostly refuse CORS: Jupiter brings the picture
    return t
  }
  // a pump.fun coin's metadata JSON (picture + socials) for the minutes before Jupiter lists it
  const ipfs = (u) => String(u || '').replace(/^https?:\/\/(?:ipfs\.io|cloudflare-ipfs\.com|gateway\.pinata\.cloud|dweb\.link)\/ipfs\//, 'https://pump.mypinata.cloud/ipfs/')
  const metaQ = []; let metaRun = 0
  function metaPump() {
    while (metaRun < 4 && metaQ.length) {
      const m = metaQ.shift(), t = T.get(m); if (!t || t.icon || !t.uri) continue
      if (now() - t.created > 120000) continue
      metaRun++
      fetch(ipfs(t.uri), { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (!j || typeof j !== 'object') return
        let ch = false
        if (!t.icon && typeof j.image === 'string' && /^https?:/.test(j.image)) { t.icon = ipfs(j.image); ch = true }
        if (!t.x && typeof j.twitter === 'string' && /^https?:\/\/(x|twitter)\.com\//.test(j.twitter)) { t.x = j.twitter; ch = true }
        if (!t.web && typeof j.website === 'string' && /^https?:/.test(j.website)) { t.web = j.website; ch = true }
        if (!t.tg && typeof j.telegram === 'string' && /^https?:\/\/t\.me\//.test(j.telegram)) { t.tg = j.telegram; ch = true }
        if (ch) { dirty.add(t.m); kick() }
      }).catch(() => {}).finally(() => { metaRun--; metaPump() })
    }
  }

  // ---------------------------------------------------------------- filters
  const kws = (s) => String(s || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean)
  const inR = (v, r, unknownOk) => { const lo = num(r?.[0]), hi = num(r?.[1]); if (lo == null && hi == null) return true; if (v == null) return lo == null && unknownOk; if (lo != null && v < lo) return false; if (hi != null && v > hi) return false; return true }
  const ageMin = (t) => (now() - (t.created || now())) / 60000
  function pass(t, F) {
    if (F.pads?.length && !F.pads.includes(t.lp)) return false
    const k = kws(F.kw), e = kws(F.ex), hay = (t.name + ' ' + t.sym).toLowerCase()
    if (k.length && !k.some((w) => hay.includes(w))) return false
    if (e.length && e.some((w) => hay.includes(w))) return false
    if (F.priced && t.mc == null) return false
    if (!inR(t.mc != null ? t.mc / 1000 : null, F.mc, false) || !inR(t.vol != null ? t.vol / 1000 : null, F.vol, false) || !inR(t.hold, F.hold, false) || !inR(ageMin(t), F.age, true) || !inR(t.bc, F.bc, false)) return false
    if (!inR(t.top10, F.top10, true) || !inR(t.dev, F.dev, true) || !inR(t.snip, F.snip, true)) return false
    if (F.soc?.x && !t.x) return false; if (F.soc?.web && !t.web) return false; if (F.soc?.tg && !t.tg) return false
    if (F.dexPaid && !t.dexPaid) return false
    return true
  }
  // filters changed from the column's defaults (the badge on the funnel)
  const nActive = (F, col) => { const d = (DEF_COL[col] || DEF_F)(); let n = 0; if (F.pads?.length) n++; if (F.kw) n++; if (F.ex) n++; for (const k of ['mc', 'vol', 'hold', 'age', 'bc', 'top10', 'dev', 'snip']) if ((F[k]?.[0] ?? '') !== d[k][0] || (F[k]?.[1] ?? '') !== d[k][1]) n++; if (F.soc?.x || F.soc?.web || F.soc?.tg) n++; if (F.dexPaid) n++; if (!!F.priced !== !!d.priced) n++; return n }
  // the same filter as Jupiter request fields, so the 30 coins it sends are already the ones that pass
  function serverF(F, tf) {
    const o = { timeframe: tf }
    const r = (k, lo, hi, mul = 1) => { const a = num(F[k]?.[0]), b = num(F[k]?.[1]); if (a != null) o[lo] = a * mul; if (b != null) o[hi] = b * mul }
    if (F.pads?.length) o.launchpads = F.pads
    r('mc', 'minMcap', 'maxMcap', 1000); r('vol', 'minVolume' + tf, 'maxVolume' + tf, 1000); r('hold', 'minHolderCount', 'maxHolderCount'); r('age', 'minTokenAge', 'maxTokenAge')
    r('bc', 'minBondingCurve', 'maxBondingCurve'); r('top10', 'minTopHoldersPercentage', 'maxTopHoldersPercentage'); r('dev', 'minDevBalancePct', 'maxDevBalancePct')
    const k = kws(F.kw).slice(0, 5), e = kws(F.ex).slice(0, 5); if (k.length) o.searchInclude = k; if (e.length) o.searchExclude = e
    if (F.soc?.x || F.soc?.web || F.soc?.tg) o.hasSocials = true
    if (F.dexPaid) o.onlyDexPaid = true
    if (F.priced && !(o.minMcap > 0)) o.minMcap = 1   // Jupiter leaves out the coins it has no price for
    return o
  }
  let query = ''
  const matchQ = (t) => { if (!query) return true; const q = query.toLowerCase(); return t.m === query || t.m.toLowerCase().includes(q) || t.sym.toLowerCase().includes(q) || t.name.toLowerCase().includes(q) }
  const colOf = (t) => (t.grad ? 'grad' : (t.bc ?? 0) >= (S.finalAt || 70) ? 'final' : 'new')
  const SORTS = { age: ['Newest', (a, b) => b.created - a.created], bc: ['Bonding %', (a, b) => (b.bc ?? 0) - (a.bc ?? 0) || b.created - a.created], grad: ['Just graduated', (a, b) => (b.gradAt || b.created) - (a.gradAt || a.created)], mc: ['Market cap', (a, b) => (b.mc ?? -1) - (a.mc ?? -1)], vol: ['Volume', (a, b) => (b.vol ?? -1) - (a.vol ?? -1)], hold: ['Holders', (a, b) => (b.hold ?? -1) - (a.hold ?? -1)] }

  // ---------------------------------------------------------------- icons (one inline sprite)
  const ICONS = {
    hold: '<path d="M8.5 11a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM2.75 19.5c.6-3.2 2.9-5 5.75-5s5.15 1.8 5.75 5M15.5 4.8a3.2 3.2 0 0 1 0 6.1M17.6 14.7c1.9.6 3.2 2.3 3.6 4.8"/>',
    top: '<path d="M4 19.5h16M6.5 16V11M10.5 16V7M14.5 16v-6M18.5 16V5"/>',
    dev: '<path d="M7 14.5h10v4.5a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-4.5ZM7 14.5c-2.4-.3-3.6-2-3.4-3.8.2-1.9 2-3.2 3.9-2.8.4-2.3 2.3-3.9 4.5-3.9s4.1 1.6 4.5 3.9c1.9-.4 3.7.9 3.9 2.8.2 1.8-1 3.5-3.4 3.8M10 17h4"/>',
    snip: '<circle cx="12" cy="12" r="7.25"/><circle cx="12" cy="12" r="2.25"/><path d="M12 2.5v3.25M12 18.25v3.25M2.5 12h3.25M18.25 12h3.25"/>',
    ins: '<path d="M5 20.5V10a7 7 0 0 1 14 0v10.5l-2.35-1.6-2.3 1.6-2.35-1.6-2.35 1.6-2.3-1.6L5 20.5Z"/><circle cx="9.5" cy="10.5" r=".9" fill="currentColor"/><circle cx="14.5" cy="10.5" r=".9" fill="currentColor"/>',
    bund: '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2L12 3Z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
    web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5Z"/>',
    tg: '<path d="M20.5 4.5 3.8 11.1c-.9.4-.9 1.6.1 1.9l4.3 1.3 1.6 5c.3.8 1.3 1 1.9.4l2.4-2.3 4.3 3.2c.7.5 1.7.1 1.8-.7L22 5.8c.2-.9-.7-1.6-1.5-1.3ZM8.2 14.3l9.3-6.6"/>',
    x: '<path fill="currentColor" stroke="none" d="M17.75 3.5h3.07l-6.7 7.66L22 20.5h-6.17l-4.83-6.32-5.53 6.32H2.4l7.17-8.2L2 3.5h6.33l4.37 5.78zm-1.08 15.18h1.7L7.4 5.24H5.58z"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
    bolt: '<path fill="currentColor" stroke="none" d="M13.4 2.6 4.9 13.2c-.4.5 0 1.3.6 1.3h5.6l-1 6.9c-.1.8.9 1.2 1.4.6l8.6-10.6c.4-.5 0-1.3-.6-1.3h-5.6l1-6.9c.1-.8-.9-1.2-1.5-.6Z"/>',
    filter: '<path d="M4 5.5h16l-6.2 7.3v5.4l-3.6 1.8v-7.2L4 5.5Z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    cols: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.2 4.5v15M14.8 4.5v15"/>',
    list: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17"/>',
    pause: '<path d="M9 6.5v11M15 6.5v11"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 9.5h18M16 14h2"/>',
    back: '<path d="M14.5 6 8.5 12l6 6"/>',
    shield: '<path d="M12 3.2 5 5.8v5.4c0 4.3 2.9 7.9 7 9.6 4.1-1.7 7-5.3 7-9.6V5.8l-7-2.6Z"/><path d="m9 12 2.2 2.2L15.3 10"/>',
    chev: '<path d="m7 10 5 5 5-5"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', close: '<path d="m6.5 6.5 11 11m0-11-11 11"/>',
    sound: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    flame: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-2.7 1.7-4.4 3.2-6 .8 1.3 1.6 2 2.6 2.3-.3-2.9.7-5.6 3-7.7.4 2.8 1.6 4.4 2.8 5.9 1 1.3 2.4 2.9 2.4 5.5 0 3.2-2.4 5.6-6 5.6Z"/>',
  }
  const ic = (n, cls = '') => `<svg class="trx-i ${cls}" viewBox="0 0 24 24"><use href="#trxi-${n}"/></svg>`
  const SOLM = '<img class="solm trx-sol" src="/assets/venues/sol.svg" alt="SOL">'

  // ---------------------------------------------------------------- CSS
  const CSS = `
.view[data-view="trenches"] { padding-top: 14px; }
html.trx-on .main { padding-bottom: 0 !important; }
.trx { --tr-bg: #0c0c0e; --tr-b: #1c1d21; --tr-b2: #26282d; --tr-h: rgba(255,255,255,.035); --tr-g: #5fd99a; --tr-a: #f0be5e; --tr-r: #f2686a;
  display: flex; flex-direction: column; gap: 10px; height: var(--trxh, calc(100vh - 120px)); min-height: 420px; font-variant-numeric: tabular-nums; }
svg.trx-i { width: 14px; height: 14px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.trx-sol { display: inline-block; width: 11px; height: 11px; vertical-align: -1px; margin-right: 3px; }
.trx-top { display: flex; align-items: center; gap: 8px; min-height: 40px; flex-wrap: wrap; row-gap: 8px; }
@media (min-width: 1100px) { .trx-top { flex-wrap: nowrap; } .trx-top > * { flex-shrink: 0; } .trx-top > .trx-q { flex-shrink: 1; } .trx-top > .trx-sp { flex: 1 1 0; } }
/* one column: the cards tile across the width */
.trx-cols.t-one .trx-body { display: grid; grid-template-columns: repeat(auto-fill, minmax(440px, 1fr)); }
.trx-cols.t-one .trx-row { border-right: 1px solid var(--tr-b); }
.trx-tabs { display: inline-flex; padding: 3px; gap: 2px; border: 1px solid var(--tr-b); border-radius: 9px; background: var(--tr-bg); }
.trx-tabs button { height: 28px; padding: 0 12px; border: 0; border-radius: 6px; background: none; color: var(--t3); font: 500 13px var(--ui); cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.trx-tabs button:hover { color: var(--ink); } .trx-tabs button.t-on { background: rgba(255,255,255,.08); color: var(--ink); }
.trx-q { position: relative; display: flex; align-items: center; flex: 0 1 270px; min-width: 150px; height: 36px; border: 1px solid var(--tr-b); border-radius: 9px; background: var(--tr-bg); color: var(--t3); }
.trx-q:focus-within { border-color: rgba(var(--acc-rgb), .5); }
.trx-q svg { margin: 0 8px 0 11px; } .trx-q input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: var(--ink); font: 400 13px var(--ui); }
.trx-q input::placeholder { color: var(--t3); } .trx-q kbd { margin-right: 8px; font: 500 11px var(--mono); color: var(--t3); border: 1px solid var(--tr-b2); border-radius: 5px; padding: 0 5px; line-height: 17px; }
.trx-sp { flex: 1; }
.trx-st { display: inline-flex; align-items: center; gap: 6px; font: 500 12px var(--ui); color: var(--t3); padding: 0 4px; white-space: nowrap; }
.trx-st i { width: 6px; height: 6px; border-radius: 50%; background: var(--t3); } .trx-st.t-ok i { background: var(--tr-g); box-shadow: 0 0 0 3px rgba(95,217,154,.14); } .trx-st.t-warn i { background: var(--tr-a); }
.trx-qbuy { display: inline-flex; align-items: center; height: 36px; border: 1px solid var(--tr-b); border-radius: 9px; background: var(--tr-bg); overflow: hidden; }
.trx-qbuy > label { display: inline-flex; align-items: center; gap: 5px; padding: 0 4px 0 10px; color: rgb(var(--acc-rgb)); font: 500 12px var(--ui); }
.trx-qbuy input { width: 58px; height: 100%; border: 0; outline: 0; background: none; color: var(--ink); font: 600 13px var(--ui); text-align: right; padding: 0 4px 0 0; }
.trx-qbuy .solm { width: 13px; height: 13px; margin: 0 10px 0 2px; }
.trx-qbuy > button { height: 100%; display: inline-flex; align-items: center; gap: 6px; padding: 0 10px; border: 0; border-left: 1px solid var(--tr-b); background: none; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; max-width: 190px; }
.trx-qbuy > button:hover { color: var(--ink); background: var(--tr-h); } .trx-qbuy > button span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.trx-qbuy > button.t-none span { color: var(--tr-a); }
.trx-ib { height: 36px; min-width: 36px; padding: 0 10px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--tr-b); border-radius: 9px; background: var(--tr-bg); color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; }
.trx-ib:hover { color: var(--ink); border-color: var(--tr-b2); } .trx-ib.t-on { color: var(--ink); }
.trx-seg { display: inline-flex; border: 1px solid var(--tr-b); border-radius: 9px; background: var(--tr-bg); padding: 3px; gap: 2px; }
.trx-seg button { height: 28px; min-width: 30px; padding: 0 8px; border: 0; border-radius: 6px; background: none; color: var(--t3); font: 500 12.5px var(--ui); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
.trx-seg button:hover { color: var(--ink); } .trx-seg button.t-on { background: rgba(255,255,255,.08); color: var(--ink); }
.trx-cols { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.trx-cols.t-one { grid-template-columns: minmax(0, 1fr); }
.trx-cols.t-one .trx-col:not(.t-sel) { display: none; }
.trx-col { min-width: 0; min-height: 0; display: flex; flex-direction: column; border: 1px solid var(--tr-b); border-radius: 11px; background: var(--tr-bg); overflow: hidden; }
.trx-ch { flex: none; display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 8px 0 14px; border-bottom: 1px solid var(--tr-b); }
.trx-ch h3 { margin: 0; font: 600 13.5px var(--ui); color: var(--ink); letter-spacing: 0; white-space: nowrap; }
.trx-ch .t-n { font: 500 11.5px var(--mono); color: var(--t3); }
.trx-ch .trx-pz { display: none; align-items: center; gap: 4px; height: 20px; padding: 0 7px; border-radius: 5px; background: rgba(240,190,94,.12); color: var(--tr-a); font: 500 11px var(--ui); }
.trx-col.t-paused .trx-ch .trx-pz { display: inline-flex; }
.trx-ch .trx-sp { flex: 1; }
.trx-ch select { height: 26px; border: 1px solid transparent; border-radius: 6px; background: none; color: var(--t3); font: 500 12px var(--ui); padding: 0 4px; cursor: pointer; outline: 0; }
.trx-ch select:hover { color: var(--ink); border-color: var(--tr-b2); } .trx-ch select option { background: #121316; color: var(--ink); }
.trx-fb { position: relative; width: 28px; height: 28px; display: inline-grid; place-items: center; border: 0; border-radius: 7px; background: none; color: var(--t3); cursor: pointer; }
.trx-fb:hover, .trx-fb.t-on { color: var(--ink); background: rgba(255,255,255,.06); }
.trx-fb b { position: absolute; top: 2px; right: 1px; min-width: 13px; height: 13px; padding: 0 3px; border-radius: 7px; background: rgb(var(--acc-rgb)); color: var(--acc-ink, #000); font: 600 9px/13px var(--ui); }
.trx-fb b:empty { display: none; }
.trx-list { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #2a2c31 transparent; }
.trx-empty { padding: 40px 20px; text-align: center; color: var(--t3); font: 400 12.5px var(--ui); }
.trx-row { --pc: rgb(var(--acc-rgb)); position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 12px; align-items: center; height: var(--rh, 86px); padding: 0 12px; border-bottom: 1px solid var(--tr-b); cursor: pointer; contain: layout paint; content-visibility: auto; contain-intrinsic-size: auto var(--rh, 86px); }
.trx-row:hover { background: var(--tr-h); }
.trx[data-rows="compact"] { --rh: 68px; --pic: 42px; } .trx[data-rows="normal"] { --rh: 86px; --pic: 54px; } .trx[data-rows="large"] { --rh: 104px; --pic: 66px; }
.trx-pic { position: relative; width: calc(var(--pic, 54px) + 8px); height: calc(var(--pic, 54px) + 8px); }
.trx-pic svg.t-ring { position: absolute; inset: 0; width: 100%; height: 100%; transform: rotate(-90deg); }
.trx-pic svg.t-ring circle { fill: none; stroke-width: 2.2; }
.trx-pic svg.t-ring .t-tk { stroke: rgba(255,255,255,.07); } .trx-pic svg.t-ring .t-pg { stroke: var(--pc); stroke-linecap: round; transition: stroke-dashoffset .5s ease; }
.trx-pic .t-av { position: absolute; inset: 4px; border-radius: 50%; overflow: hidden; background: #16171a; display: grid; place-items: center; font: 600 15px var(--ui); color: var(--t3); }
.trx-pic .t-av img { width: 100%; height: 100%; object-fit: cover; display: block; }
.trx-pic .t-pad { position: absolute; right: 0; bottom: 0; width: 17px; height: 17px; border-radius: 50%; background: #0c0c0e; border: 1.5px solid #0c0c0e; overflow: hidden; display: grid; place-items: center; font: 700 8px var(--ui); color: #000; }
.trx-pic .t-pad img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%; }
.trx-mid { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
.trx-mid .t-ln { display: flex; align-items: center; gap: 10px; min-width: 0; }
.trx-mid .t-lf { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 9px; overflow: hidden; }
.trx-mid .t-lf.t-wr { flex-wrap: wrap; row-gap: 20px; }
.trx-mid .t-rg { flex: none; display: flex; align-items: center; gap: 9px; white-space: nowrap; color: var(--t3); font: 500 12px/16px var(--ui); }
.trx-mid .t-rg b { color: var(--t2); font-weight: 600; }
.trx-mid .t-rg > span { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.trx-mid .t-rg .solm { width: 11px; height: 11px; margin: 0 -1px 0 0; display: inline-block; vertical-align: 0; }
.trx-mid .t-l1 { height: 20px; } .trx-mid .t-l2 { height: 16px; } .trx-mid .t-l2 .t-lf { height: 16px; } .trx-mid .t-l3 { height: 22px; } .trx-mid .t-l3 .t-lf { height: 20px; }
.trx-mid .t-l1 .t-lf { gap: 7px; }
.trx-mid .t-l1 .t-sym { font: 600 14px/20px var(--ui); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 62%; flex: none; }
.trx-mid .t-l1 .t-nm { font: 400 12.5px/20px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.trx-mid .t-l1 .t-cp { flex: none; width: 20px; height: 20px; display: none; place-items: center; border: 0; border-radius: 5px; background: none; color: var(--t3); cursor: pointer; padding: 0; }
.trx-row:hover .t-l1 .t-cp { display: inline-grid; } .trx-mid .t-l1 .t-cp:hover { color: var(--ink); background: rgba(255,255,255,.07); } .trx-mid .t-l1 .t-cp.t-ok { color: var(--tr-g); display: inline-grid; }
.trx-mid .t-rg.t-mc { font: 500 12px/20px var(--ui); gap: 5px; } .trx-mid .t-rg.t-mc b { font: 600 15px/20px var(--ui); color: var(--ink); transition: color .3s; }
.trx-mid .t-rg.t-mc b.trx-up { color: var(--tr-g); } .trx-mid .t-rg.t-mc b.trx-dn { color: var(--tr-r); }
.trx-mid .t-l2 .t-lf { color: var(--t3); font: 500 12px/16px var(--ui); white-space: nowrap; }
.trx-mid .t-l2 .t-age { color: var(--tr-g); font-weight: 600; } .trx-mid .t-l2 .t-age.t-old { color: var(--t2); font-weight: 500; }
.trx-mid .t-l2 .t-soc { display: inline-flex; gap: 7px; align-items: center; } .trx-mid .t-l2 .t-soc:empty { display: none; }
.trx-mid .t-l2 .t-soc a { color: var(--t3); display: inline-grid; place-items: center; } .trx-mid .t-l2 .t-soc a:hover { color: var(--ink); }
.trx-mid .t-l2 .t-soc svg.trx-i { width: 13px; height: 13px; }
.trx-mid .t-k { display: inline-flex; align-items: center; gap: 4px; } .trx-mid .t-k b { color: var(--t2); font-weight: 600; } .trx-mid .t-k svg.trx-i { width: 13px; height: 13px; }
.trx-mid .t-k.t-devm.t-mig, .trx-mid .t-k.t-devm.t-mig b { color: rgb(var(--acc-rgb)); }
.trx-mid .t-v b, .trx-mid .t-f b { color: var(--t2); }
.trx-mid .t-txb { display: inline-flex; align-items: center; gap: 5px; } .trx-mid .t-txb i { position: relative; width: 30px; height: 3px; border-radius: 2px; background: rgba(242,104,106,.8); overflow: hidden; } .trx-mid .t-txb i b { position: absolute; inset: 0 auto 0 0; background: var(--tr-g); }
.trx-mid .t-pills { gap: 4px; }
.trx-p { display: inline-flex; align-items: center; gap: 3px; height: 20px; padding: 0 6px 0 5px; border-radius: 5px; font: 600 11px/20px var(--ui); color: var(--t2); background: rgba(255,255,255,.045); white-space: nowrap; flex: none; }
.trx-p svg.trx-i { width: 12px; height: 12px; }
.trx-p.t-g { color: var(--tr-g); background: rgba(95,217,154,.09); } .trx-p.t-a { color: var(--tr-a); background: rgba(240,190,94,.1); } .trx-p.t-r { color: var(--tr-r); background: rgba(242,104,106,.1); }
.trx-p.t-dex { color: rgb(var(--acc-rgb)); background: rgba(var(--acc-rgb), .1); font-size: 10.5px; letter-spacing: .3px; padding: 0 6px; }
.trx-qb { display: inline-flex; align-items: center; justify-content: center; gap: 3px; height: 22px; min-width: 50px; padding: 0 9px 0 7px; border: 0; border-radius: 11px; background: rgb(var(--acc-rgb)); color: var(--acc-ink, #000); font: 600 12px/22px var(--ui); cursor: pointer; flex: none; }
.trx-qb svg.trx-i { width: 12px; height: 12px; } .trx-qb:hover { filter: brightness(1.12); } .trx-qb:disabled { opacity: .55; cursor: progress; }
.trx[data-rows="compact"] .trx-mid { gap: 4px; } .trx[data-rows="compact"] .t-pills { visibility: hidden; } .trx[data-rows="compact"] .trx-mid .t-l3 { height: 20px; } .trx[data-rows="compact"] .trx-qb { height: 20px; }
.trx[data-rows="large"] .trx-mid { gap: 9px; }
.trx-row.t-fl { animation: trxfl 1.4s ease-out; } @keyframes trxfl { from { background: rgba(var(--acc-rgb), .16); } to { background: transparent; } }
.trx.no-mc .trx-mid .t-mc, .trx.no-vol .trx-mid .t-v, .trx.no-fees .trx-mid .t-f, .trx.no-hold .trx-mid .t-hold, .trx.no-tx .trx-mid .t-txb, .trx.no-soc .trx-mid .t-soc, .trx.no-dev .trx-mid .t-devm { display: none !important; } .trx.no-audit .trx-mid .t-pills { visibility: hidden; }
/* popovers */
.trx-pop { position: fixed; z-index: 70; min-width: 240px; max-width: min(420px, calc(100vw - 24px)); max-height: calc(100vh - 80px); overflow: auto; padding: 12px; border: 1px solid #26282d; border-radius: 12px; background: #111214; box-shadow: 0 24px 60px -18px rgba(0,0,0,.85); color: var(--ink); font: 400 13px var(--ui); }
.trx-pop h4 { margin: 0 0 8px; font: 500 11.5px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: var(--t3); }
.trx-pop .t-sec + .t-sec { margin-top: 14px; padding-top: 12px; border-top: 1px solid #1d1f23; }
.trx-pop .t-pads { display: flex; flex-wrap: wrap; gap: 5px; }
.trx-pop .t-pads button, .trx-pop .t-chips button { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px 0 6px; border: 1px solid #24262b; border-radius: 7px; background: #0d0e10; color: var(--t2); font: 500 12px var(--ui); cursor: pointer; }
.trx-pop .t-chips button { padding: 0 10px; }
.trx-pop .t-pads button img { width: 16px; height: 16px; border-radius: 50%; } .trx-pop .t-pads button.t-on, .trx-pop .t-chips button.t-on { border-color: rgba(var(--acc-rgb), .55); color: var(--ink); background: rgba(var(--acc-rgb), .1); }
.trx-pop .t-kw { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.trx-pop input.t-t { width: 100%; height: 32px; box-sizing: border-box; padding: 0 9px; border: 1px solid #24262b; border-radius: 7px; background: #0b0c0e; color: var(--ink); font: 400 12.5px var(--ui); outline: 0; }
.trx-pop input.t-t:focus { border-color: rgba(var(--acc-rgb), .5); }
.trx-pop .t-rg { display: grid; grid-template-columns: 92px 1fr 1fr; gap: 6px 6px; align-items: center; }
.trx-pop .t-rg span { color: var(--t2); font: 500 12px var(--ui); }
.trx-pop .t-act { display: flex; gap: 8px; justify-content: space-between; margin-top: 14px; }
.trx-pop .t-act button { height: 32px; padding: 0 14px; border-radius: 8px; border: 1px solid #26282d; background: #16171a; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; }
.trx-pop .t-act button.t-pri { background: rgb(var(--acc-rgb)); border-color: transparent; color: var(--acc-ink, #000); font-weight: 600; }
.trx-pop .t-opt { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 30px; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; }
.trx-pop .t-opt input { accent-color: rgb(var(--acc-rgb)); width: 15px; height: 15px; }
.trx-pop .t-wl { display: grid; gap: 2px; max-height: 300px; overflow: auto; }
.trx-pop .t-wl button { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; align-items: center; gap: 9px; height: 36px; padding: 0 8px; border: 0; border-radius: 7px; background: none; color: var(--t2); font: 500 12.5px var(--ui); text-align: left; cursor: pointer; }
.trx-pop .t-wl button:hover { background: rgba(255,255,255,.05); color: var(--ink); } .trx-pop .t-wl button.t-on { color: var(--ink); background: rgba(var(--acc-rgb), .1); }
.trx-pop .t-wl button i { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid #3a3d44; } .trx-pop .t-wl button.t-on i { border: 4px solid rgb(var(--acc-rgb)); }
.trx-pop .t-wl button em { font-style: normal; color: var(--t3); font: 400 11.5px var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.trx-pop .t-wl button small { color: var(--t3); font: 500 11.5px var(--ui); }
.trx-pop .t-note { margin-top: 10px; color: var(--t3); font: 400 11.5px/16px var(--ui); }
.trx-pop .t-note a { color: var(--t2); }
/* trending */
.trx-trend { flex: 1; min-height: 0; display: flex; flex-direction: column; border: 1px solid var(--tr-b); border-radius: 11px; background: var(--tr-bg); overflow: hidden; }
.trx-trend[hidden], .trx-cols[hidden] { display: none; }
.trx-th { flex: none; display: flex; align-items: center; gap: 8px; height: 46px; padding: 0 10px 0 14px; border-bottom: 1px solid var(--tr-b); }
.trx-th h3 { margin: 0 6px 0 0; font: 600 13.5px var(--ui); color: var(--ink); }
.trx-th select { height: 30px; border: 1px solid var(--tr-b); border-radius: 8px; background: #0d0e10; color: var(--t2); font: 500 12.5px var(--ui); padding: 0 8px; outline: 0; }
.trx-tw { flex: 1; min-height: 0; overflow: auto; scrollbar-width: thin; scrollbar-color: #2a2c31 transparent; }
.trx-tbl { width: 100%; border-collapse: separate; border-spacing: 0; font: 500 12.5px var(--ui); color: var(--t2); }
.trx-tbl th { position: sticky; top: 0; z-index: 1; height: 34px; padding: 0 10px; background: #0f1012; border-bottom: 1px solid var(--tr-b); font: 500 11.5px var(--ui); letter-spacing: .5px; text-transform: uppercase; color: var(--t3); text-align: right; white-space: nowrap; cursor: pointer; user-select: none; }
.trx-tbl th:first-child, .trx-tbl th.t-l { text-align: left; } .trx-tbl th:hover { color: var(--ink); } .trx-tbl th.t-s { color: var(--ink); } .trx-tbl th.t-s::after { content: ' ↓'; color: rgb(var(--acc-rgb)); } .trx-tbl th.t-s.t-asc::after { content: ' ↑'; }
.trx-tbl th.t-ns { cursor: default; } .trx-tbl th.t-ns:hover { color: var(--t3); }
.trx-tbl td { height: 52px; padding: 0 10px; border-bottom: 1px solid var(--tr-b); text-align: right; white-space: nowrap; }
.trx-tbl tr:hover td { background: var(--tr-h); cursor: pointer; }
.trx-tbl td.t-rk { width: 28px; color: var(--t3); font: 500 11.5px var(--mono); text-align: left; }
.trx-tbl td.t-tk { text-align: left; } .trx-tk { display: flex; align-items: center; gap: 10px; min-width: 210px; }
.trx-tk .t-av { width: 34px; height: 34px; border-radius: 50%; overflow: hidden; background: #16171a; flex: none; position: relative; display: grid; place-items: center; color: var(--t3); font: 600 12px var(--ui); }
.trx-tk .t-av img { width: 100%; height: 100%; object-fit: cover; } .trx-tk .t-av .t-pad { position: absolute; right: -2px; bottom: -2px; width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid #0c0c0e; background: #0c0c0e; overflow: hidden; } .trx-tk .t-av .t-pad img { border-radius: 50%; }
.trx-tk div { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.trx-tk b { font: 600 13.5px var(--ui); color: var(--ink); } .trx-tk span { display: flex; align-items: center; gap: 7px; color: var(--t3); font: 400 12px var(--ui); max-width: 240px; overflow: hidden; text-overflow: ellipsis; }
.trx-tk span a { color: var(--t3); display: inline-grid; } .trx-tk span a:hover { color: var(--ink); }
.trx-tbl td b { color: var(--ink); font-weight: 600; } .trx-tbl .trx-up { color: var(--tr-g); } .trx-tbl .trx-dn { color: var(--tr-r); } .trx-tbl .t-sub { display: block; font: 500 11px var(--ui); margin-top: 1px; }
.trx-tbl .t-bs { color: var(--t3); } .trx-tbl .t-bs .trx-up, .trx-tbl .t-bs .trx-dn { font-weight: 500; }
.trx-tbl td .trx-p { margin-left: 3px; }
.trx-tbl td.t-qb { width: 70px; }
/* toasts */
.trx-toasts { position: fixed; right: 16px; bottom: 42px; z-index: 320; display: flex; flex-direction: column; gap: 8px; width: 340px; max-width: calc(100vw - 32px); pointer-events: none; }
.trx-toast { pointer-events: auto; padding: 11px 12px; border: 1px solid #26282d; border-radius: 11px; background: #111214; box-shadow: 0 18px 44px -16px rgba(0,0,0,.8); color: var(--ink); font: 500 12.5px var(--ui); transition: opacity .2s, transform .2s; }
.trx-toast .t-hd { display: flex; align-items: center; gap: 8px; } .trx-toast .t-hd i { width: 7px; height: 7px; border-radius: 50%; background: rgb(var(--acc-rgb)); flex: none; }
.trx-toast.t-ok .t-hd i { background: var(--tr-g); } .trx-toast.t-err .t-hd i { background: var(--tr-r); } .trx-toast.t-pend .t-hd i { animation: trxbl 1s ease-in-out infinite; }
@keyframes trxbl { 50% { opacity: .3; } }
.trx-toast .t-hd span { flex: 1; min-width: 0; } .trx-toast .t-hd button { border: 0; background: none; color: var(--t3); cursor: pointer; padding: 0; width: 18px; height: 18px; display: grid; place-items: center; }
.trx-toast .t-hd a { color: var(--t2); font: 500 11.5px var(--mono); text-decoration: none; } .trx-toast .t-hd a:hover { color: var(--ink); }
.trx-toast ul { list-style: none; margin: 8px 0 0; padding: 8px 0 0 15px; border-top: 1px solid #1d1f23; display: grid; gap: 4px; }
.trx-toast li svg.trx-i { width: 13px; height: 13px; flex: none; } .trx-toast .t-hd svg.trx-i { width: 13px; height: 13px; }
.trx-toast li { display: flex; gap: 8px; align-items: center; color: var(--t2); font: 400 12px var(--ui); } .trx-toast li b { font-weight: 500; color: var(--ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .trx-toast li .t-ok { color: var(--tr-g); } .trx-toast li .t-err { color: var(--tr-r); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.trx-toast.t-bye { opacity: 0; transform: translateY(6px); }
.trx-back { display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 11px 0 7px; margin-right: 2px; border: 1px solid var(--line); border-radius: 8px; background: rgba(255,255,255,.03); color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; }
.trx-back:hover { color: var(--ink); border-color: var(--line2, #333); } .trx-back svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.trx-back[hidden] { display: none; }
/* coin page opened from Trenches: no Launches list, no launch slots, the Live panel across the page */
html.trx-coin .view[data-view="launch"] .lx { grid-template-columns: minmax(0, 1fr) !important; }
html.trx-coin .view[data-view="launch"] .lx-side, html.trx-coin #qlBox { display: none !important; }
html.trx-coin .view[data-view="launch"] #lvPanel { width: auto !important; max-width: none !important; }
html.trx-coin .topbar .crumb { display: none !important; }
@media (max-width: 1100px) { .trx-q { width: 200px; } .trx-st span { display: none; } }
@media (max-width: 860px) { .trx-cols { grid-template-columns: minmax(0, 1fr); } .trx-cols .trx-col:not(.t-sel) { display: none; } .trx-q { width: 100%; max-width: none; order: 5; } }
`

  // ---------------------------------------------------------------- DOM
  let root = null, colsEl = null, trendEl = null, built = false
  const C = {}   // column key -> { el, list, body, rows: Map, vis: Set, paused, io, n, fb }
  function build() {
    if (built) return true
    const view = document.querySelector('.view[data-view="trenches"]'); if (!view) return false
    built = true
    const st = document.createElement('style'); st.id = 'trxCss'; st.textContent = CSS; document.head.append(st)
    const sp = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sp.setAttribute('width', '0'); sp.setAttribute('height', '0'); sp.style.position = 'absolute'
    sp.innerHTML = Object.entries(ICONS).map(([k, v]) => `<symbol id="trxi-${k}" viewBox="0 0 24 24">${v}</symbol>`).join(''); document.body.prepend(sp)
    view.innerHTML = `<div class="trx" id="trx">
      <div class="trx-top">
        <div class="trx-tabs" id="trxTabs"><button type="button" data-tab="pulse">${ic('cols')}Pulse</button><button type="button" data-tab="trending">${ic('flame')}Trending</button></div>
        <label class="trx-q">${ic('search')}<input id="trxQ" placeholder="Search name, ticker or paste a CA" spellcheck="false" autocomplete="off"><kbd>/</kbd></label>
        <div class="trx-seg" id="trxOne" hidden>${COLS.map(([k, l]) => `<button type="button" data-one="${k}">${l}</button>`).join('')}</div>
        <div class="trx-sp"></div>
        <span class="trx-st" id="trxSt" title="Live feed"><i></i><span>Connecting</span></span>
        <div class="trx-qbuy" title="Quick buy: the bolt on every coin buys this much at once"><label for="trxAmt" title="Quick buy amount (SOL)">${ic('bolt')}</label><input id="trxAmt" inputmode="decimal" autocomplete="off" spellcheck="false">${SOLM.replace('trx-sol', '')}<button type="button" id="trxWal">${ic('wallet')}<span>Pick wallet</span>${ic('chev')}</button></div>
        <button type="button" class="trx-ib" id="trxDisp" title="Display options">${ic('sliders')}Display</button>
        <div class="trx-seg" id="trxLay" title="Layout"><button type="button" data-lay="cols" title="Three columns">${ic('cols')}</button><button type="button" data-lay="one" title="One column">${ic('list')}</button></div>
      </div>
      <div class="trx-cols" id="trxCols">${COLS.map(([k, l]) => `<section class="trx-col" data-col="${k}"><header class="trx-ch"><h3>${l}</h3><span class="t-n" data-n>0</span><span class="trx-pz">${ic('pause')}Paused</span><span class="trx-sp"></span><select data-sort title="Sort">${Object.entries(SORTS).filter(([s]) => s !== 'grad' || k === 'grad').map(([s, [lab]]) => `<option value="${s}">${lab}</option>`).join('')}</select><button type="button" class="trx-fb" data-filter="${k}" title="Filters">${ic('filter')}<b></b></button></header><div class="trx-list"><div class="trx-body"></div><div class="trx-empty" hidden>Waiting for coins…</div></div></section>`).join('')}</div>
      <div class="trx-trend" id="trxTrend" hidden>
        <div class="trx-th"><h3>Trending</h3><div class="trx-seg" id="trxCat"><button type="button" data-cat="toptrending">Trending</button><button type="button" data-cat="toptraded">Top volume</button><button type="button" data-cat="toporganicscore">Organic</button></div>
          <div class="trx-seg" id="trxTf">${['5m', '1h', '6h', '24h'].map((x) => `<button type="button" data-tf="${x}">${x}</button>`).join('')}</div>
          <select id="trxTPad"><option value="">All launchpads</option>${PADS.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select><span class="trx-sp"></span><span class="trx-st" id="trxTSt"></span></div>
        <div class="trx-tw"><table class="trx-tbl"><thead><tr><th class="t-ns">#</th><th class="t-l t-ns">Token</th><th data-k="mc">MC</th><th data-k="ath">ATH MC</th><th data-k="liq">Liq</th><th data-k="vol">Vol</th><th data-k="tx">TXs</th><th data-k="hold">Holders</th><th data-k="fees">Fees</th><th data-k="kol" title="Likes on X from all / smart accounts">CT likes</th><th class="t-ns">Audit</th><th class="t-ns"></th></tr></thead><tbody id="trxTBody"></tbody></table><div class="trx-empty" id="trxTEmpty">Loading…</div></div>
      </div>
    </div>`
    root = $('trx'); colsEl = $('trxCols'); trendEl = $('trxTrend')
    for (const [k] of COLS) {
      const el = colsEl.querySelector(`[data-col="${k}"]`), list = el.querySelector('.trx-list')
      const c = C[k] = { k, el, list, body: el.querySelector('.trx-body'), empty: el.querySelector('.trx-empty'), rows: new Map(), vis: new Set(), paused: false, n: el.querySelector('[data-n]'), fb: el.querySelector('.trx-fb b'), total: 0 }
      c.io = new IntersectionObserver((es) => { for (const e of es) { const r = e.target._r; if (!r) continue; if (e.isIntersecting) { c.vis.add(r.m); if (r.stale) { r.stale = false; const t = T.get(r.m); if (t) patch(r, t) } } else c.vis.delete(r.m) } }, { root: list, rootMargin: '160px 0px' })
      el.querySelector('[data-sort]').value = S.sort[k]
      el.querySelector('[data-sort]').onchange = (e) => { S.sort[k] = e.target.value; save(); kick(true, true) }
      list.addEventListener('pointerenter', () => { c.paused = true; el.classList.add('t-paused') })
      list.addEventListener('pointerleave', () => { c.paused = false; el.classList.remove('t-paused'); kick(true) })
      // one listener per column for every card
      list.addEventListener('click', onRowClick)
      list.addEventListener('pointerover', onRowOver)
      list.addEventListener('pointerout', onRowOut)
    }
    wireTop()
    paintTop()
    return true
  }

  // ---------------------------------------------------------------- the toolbar
  function wireTop() {
    $('trxTabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; S.tab = b.dataset.tab; save(); paintTop(); if (active) { if (S.tab === 'trending') trendLoad(); kick(true) } }
    const q = $('trxQ')
    q.addEventListener('input', () => { query = q.value.trim(); kick(true, true); if (S.tab === 'trending') trendPaint() })
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { q.value = ''; query = ''; q.blur(); kick(true); trendPaint() }
      if (e.key === 'Enter') { const v = q.value.trim(); if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) { openCoin(T.get(v) || { m: v }); q.value = ''; query = ''; kick(true) } else { const first = [...T.values()].find((t) => matchQ(t)); if (first) openCoin(first) } }
    })
    const a = $('trxAmt'); a.value = S.amt
    a.addEventListener('change', () => { const v = +String(a.value).replace(',', '.'); if (v > 0 && v < 1000) { S.amt = +v.toFixed(4); save() } a.value = S.amt; paintQb() })
    a.addEventListener('keydown', (e) => { if (e.key === 'Enter') a.blur() })
    $('trxWal').onclick = (e) => walletPop(e.currentTarget)
    $('trxDisp').onclick = (e) => displayPop(e.currentTarget)
    $('trxLay').onclick = (e) => { const b = e.target.closest('[data-lay]'); if (!b) return; S.layout = b.dataset.lay; save(); paintTop() }
    $('trxOne').onclick = (e) => { const b = e.target.closest('[data-one]'); if (!b) return; S.one = b.dataset.one; save(); paintTop() }
    colsEl.addEventListener('click', (e) => { const f = e.target.closest('[data-filter]'); if (f) { e.stopPropagation(); filterPop(f, f.dataset.filter) } })
    $('trxCat').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; S.trend.cat = b.dataset.cat; save(); paintTop(); trendLoad(true) }
    $('trxTf').onclick = (e) => { const b = e.target.closest('[data-tf]'); if (!b) return; S.trend.tf = b.dataset.tf; save(); paintTop(); trendLoad(true) }
    $('trxTPad').value = S.trend.pad; $('trxTPad').onchange = (e) => { S.trend.pad = e.target.value; save(); trendLoad(true) }
    trendEl.querySelector('thead').onclick = (e) => {
      const th = e.target.closest('th[data-k]'); if (!th) return
      const k = th.dataset.k, cur = S.trend.sort[S.trend.tf] || null
      S.trend.sort[S.trend.tf] = !cur || cur.k !== k ? { k, d: -1 } : cur.d === -1 ? { k, d: 1 } : null   // high -> low -> feed order
      save(); trendPaint()
    }
    $('trxTBody').addEventListener('click', onTrendClick)
    $('trxTBody').addEventListener('pointerover', (e) => { const b = e.target.closest('.trx-qb'); if (b) prewarm(b.closest('tr')?.dataset.m) })
    document.addEventListener('keydown', (e) => {
      if (!active) return
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); $('trxQ').focus(); $('trxQ').select() }
      if (e.key === 'Escape') closePop()
    })
    document.addEventListener('pointerdown', (e) => { if (pop && !pop.contains(e.target) && !e.target.closest('[data-filter],#trxWal,#trxDisp')) closePop() }, true)
  }
  function paintTop() {
    root.dataset.rows = S.rows
    for (const k of Object.keys(S.show)) root.classList.toggle('no-' + k, !S.show[k])
    $('trxTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.tab === S.tab))
    const pulse = S.tab !== 'trending'
    colsEl.hidden = !pulse; trendEl.hidden = pulse
    $('trxLay').hidden = !pulse
    $('trxLay').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.lay === S.layout))
    const one = S.layout === 'one' || innerWidth <= 860
    colsEl.classList.toggle('t-one', S.layout === 'one'); $('trxOne').hidden = !pulse || !one
    $('trxOne').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.one === S.one))
    for (const [k] of COLS) { C[k].el.classList.toggle('t-sel', k === S.one); const n = nActive(S.f[k], k); C[k].fb.textContent = n ? n : '' }
    $('trxCat').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.cat === S.trend.cat))
    $('trxTf').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.tf === S.trend.tf))
    paintWal(); paintQb()
  }
  // the quick-buy wallets: one dzz wallet ('w:<address>') or a wallet group ('g:<name>')
  const solWallets = () => { try { return ((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => w?.publicKey && w.secretKey && !w.bridge && !w.archived) } catch { return [] } }
  const groups = () => { try { return window.DzzWalletGroups?.groups?.() || [] } catch { return [] } }
  function picked() {
    const ws = solWallets()
    if (S.wal.startsWith('w:')) return ws.filter((w) => w.publicKey === S.wal.slice(2))
    if (S.wal.startsWith('g:')) { const g = S.wal.slice(2); return ws.filter((w) => w.group === g) }
    return []
  }
  function paintWal() {
    const b = $('trxWal'); if (!b) return
    const ws = picked(), sp = b.querySelector('span')
    b.classList.toggle('t-none', !ws.length)
    sp.textContent = !ws.length ? (S.wal ? 'Wallet missing' : 'Pick wallet') : S.wal.startsWith('g:') ? `${S.wal.slice(2)} · ${ws.length}` : (ws[0].name || short(ws[0].publicKey))
  }
  let qbHtml = ''
  const fAmt = (n) => String(+(+n).toFixed(4))
  function paintQb() { qbHtml = ic('bolt') + fAmt(S.amt); for (const c of Object.values(C)) for (const r of c.rows.values()) if (r.qb._v !== qbHtml) { r.qb._v = qbHtml; r.qb.innerHTML = qbHtml } trendPaint() }

  // ---------------------------------------------------------------- popovers
  let pop = null, popFor = null
  function closePop() { pop?.remove(); pop = null; popFor?.classList.remove('t-on'); popFor = null }
  function openPop(anchor, html, w) {
    closePop()
    pop = document.createElement('div'); pop.className = 'trx-pop'; pop.innerHTML = html; if (w) pop.style.width = w + 'px'
    document.body.append(pop); popFor = anchor; anchor.classList.add('t-on')
    const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight
    let x = Math.min(innerWidth - pw - 12, Math.max(12, r.right - pw)), y = r.bottom + 6
    if (y + ph > innerHeight - 40) y = Math.max(12, innerHeight - 40 - ph)
    pop.style.left = x + 'px'; pop.style.top = y + 'px'
    return pop
  }
  function filterPop(anchor, k) {
    if (popFor === anchor) return closePop()
    const F = JSON.parse(JSON.stringify(S.f[k]))
    const rows = [['mc', 'Market cap', '$K'], ['vol', 'Volume 24h', '$K'], ['hold', 'Holders', ''], ['age', 'Age', 'min'], ['bc', 'Bonding', '%'], ['top10', 'Top 10', '%'], ['dev', 'Dev holds', '%'], ['snip', 'Snipers', '%']]
    const p = openPop(anchor, `
      <div class="t-sec"><h4>Launchpads</h4><div class="t-pads">${PADS.map(([pk, l]) => `<button type="button" data-pad="${esc(pk)}" class="${F.pads.includes(pk) ? 't-on' : ''}"><img src="${esc(padLogo(pk))}" alt="" onerror="this.style.visibility='hidden'">${esc(l)}</button>`).join('')}</div></div>
      <div class="t-sec"><h4>Keywords</h4><div class="t-kw"><input class="t-t" data-kw placeholder="Include: cat, ai" value="${esc(F.kw)}"><input class="t-t" data-ex placeholder="Exclude: rug, test" value="${esc(F.ex)}"></div></div>
      <div class="t-sec"><h4>Ranges</h4><div class="t-rg">${rows.map(([rk, l, u]) => `<span>${l}${u ? ` <small style="color:var(--t3)">${u}</small>` : ''}</span><input class="t-t" data-r="${rk}" data-i="0" placeholder="Min" inputmode="decimal" value="${esc(F[rk][0])}"><input class="t-t" data-r="${rk}" data-i="1" placeholder="Max" inputmode="decimal" value="${esc(F[rk][1])}">`).join('')}</div></div>
      <div class="t-sec"><h4>Must have</h4><div class="t-chips t-pads"><button type="button" data-soc="x" class="${F.soc.x ? 't-on' : ''}">${ic('x')}X</button><button type="button" data-soc="web" class="${F.soc.web ? 't-on' : ''}">${ic('web')}Website</button><button type="button" data-soc="tg" class="${F.soc.tg ? 't-on' : ''}">${ic('tg')}Telegram</button><button type="button" data-dex class="${F.dexPaid ? 't-on' : ''}">Dex paid</button><button type="button" data-priced class="${F.priced ? 't-on' : ''}" title="Hide coins Jupiter has no price for (mostly dead or spam graduations)">A price</button></div></div>
      ${k === 'final' ? `<div class="t-sec"><h4>Final stretch starts at</h4><div class="t-chips t-pads">${[50, 60, 70, 80, 90].map((v) => `<button type="button" data-fa="${v}" class="${S.finalAt === v ? 't-on' : ''}">${v}%</button>`).join('')}</div></div>` : ''}
      <div class="t-act"><button type="button" data-reset>Reset</button><button type="button" class="t-pri" data-apply>Apply</button></div>`, 400)
    p.querySelectorAll('.trx-i').forEach((s) => s.classList.add('sm'))
    let fa = S.finalAt
    p.onclick = (e) => {
      const pb = e.target.closest('[data-pad]'); if (pb) { const v = pb.dataset.pad; F.pads = F.pads.includes(v) ? F.pads.filter((x) => x !== v) : [...F.pads, v]; pb.classList.toggle('t-on'); return }
      const sb = e.target.closest('[data-soc]'); if (sb) { F.soc[sb.dataset.soc] = !F.soc[sb.dataset.soc]; sb.classList.toggle('t-on'); return }
      if (e.target.closest('[data-priced]')) { F.priced = !F.priced; e.target.closest('[data-priced]').classList.toggle('t-on'); return }
      if (e.target.closest('[data-dex]')) { F.dexPaid = !F.dexPaid; e.target.closest('[data-dex]').classList.toggle('t-on'); return }
      const fb = e.target.closest('[data-fa]'); if (fb) { fa = +fb.dataset.fa; p.querySelectorAll('[data-fa]').forEach((x) => x.classList.toggle('t-on', x === fb)); return }
      if (e.target.closest('[data-reset]')) { S.f[k] = DEF_COL[k](); if (k === 'final') S.finalAt = 70; save(); closePop(); paintTop(); kick(true, true); gemsNow(); return }
      if (e.target.closest('[data-apply]')) {
        F.kw = p.querySelector('[data-kw]').value.trim(); F.ex = p.querySelector('[data-ex]').value.trim()
        p.querySelectorAll('[data-r]').forEach((i) => { const v = i.value.trim().replace(',', '.'); F[i.dataset.r][+i.dataset.i] = v === '' || !isFinite(+v) ? '' : v })
        S.f[k] = F; if (k === 'final') S.finalAt = fa; save(); closePop(); paintTop(); kick(true, true); gemsNow()
      }
    }
    p.addEventListener('keydown', (e) => { if (e.key === 'Enter') p.querySelector('[data-apply]').click() })
  }
  function walletPop(anchor) {
    if (popFor === anchor) return closePop()
    const ws = solWallets(), gs = groups()
    const p = openPop(anchor, `<div class="t-sec"><h4>Quick buy from</h4>${ws.length ? `<div class="t-wl">${gs.map((g) => `<button type="button" data-w="g:${esc(g)}" class="${S.wal === 'g:' + g ? 't-on' : ''}"><i></i><span>${esc(g)} <em>group</em></span><small>${ws.filter((w) => w.group === g).length} wallets</small></button>`).join('')}${ws.map((w) => `<button type="button" data-w="w:${esc(w.publicKey)}" class="${S.wal === 'w:' + w.publicKey ? 't-on' : ''}"><i></i><span>${esc(w.name || short(w.publicKey))} <em>${esc(short(w.publicKey))}</em></span><small data-bal="${esc(w.publicKey)}"></small></button>`).join('')}</div>` : `<div class="t-note" style="margin-top:0">No dzz wallets in this browser yet. Make or import some on the <a href="#wallets">Wallets</a> page, then pick one here.</div>`}
      <div class="t-note">Quick buy signs with dzz wallets kept in this browser, so a click buys at once. Phantom asks for every transaction in a pop-up, so it can't quick buy.</div></div>`, 340)
    p.onclick = (e) => { const b = e.target.closest('[data-w]'); if (!b) return; S.wal = b.dataset.w; save(); paintWal(); closePop() }
    balances(ws.map((w) => w.publicKey)).then((m) => { if (pop !== p) return; for (const el of p.querySelectorAll('[data-bal]')) { const v = m[el.dataset.bal]; if (v != null) el.innerHTML = SOLM + fS(v) } })
  }
  async function balances(addrs) {
    const out = {}; if (!addrs.length) return out
    try {
      for (let i = 0; i < addrs.length; i += 100) {
        const r = await fetch('/api/h/rpc', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [addrs.slice(i, i + 100), { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }] }), signal: AbortSignal.timeout(6000) })
        const j = await r.json(); (j?.result?.value || []).forEach((a, k) => { out[addrs[i + k]] = a ? a.lamports / 1e9 : 0 })
      }
    } catch {}
    return out
  }
  function displayPop(anchor) {
    if (popFor === anchor) return closePop()
    const M = [['mc', 'Market cap'], ['vol', 'Volume'], ['fees', 'Fees paid'], ['hold', 'Holders'], ['tx', 'Transactions'], ['audit', 'Audit pills'], ['soc', 'Socials'], ['dev', 'Dev launches']]
    const p = openPop(anchor, `<div class="t-sec"><h4>Card size</h4><div class="t-chips t-pads">${[['compact', 'Compact'], ['normal', 'Comfortable'], ['large', 'Large']].map(([v, l]) => `<button type="button" data-rows="${v}" class="${S.rows === v ? 't-on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="t-sec"><h4>Show</h4>${M.map(([k, l]) => `<label class="t-opt">${l}<input type="checkbox" data-show="${k}" ${S.show[k] ? 'checked' : ''}></label>`).join('')}</div>
      <div class="t-sec"><h4>New coins</h4><label class="t-opt">Flash new rows<input type="checkbox" data-o="flash" ${S.flash ? 'checked' : ''}></label><label class="t-opt">Sound on a new coin<input type="checkbox" data-o="sound" ${S.sound ? 'checked' : ''}></label></div>`, 280)
    p.onclick = (e) => { const b = e.target.closest('[data-rows]'); if (b) { S.rows = b.dataset.rows; p.querySelectorAll('[data-rows]').forEach((x) => x.classList.toggle('t-on', x === b)); save(); paintTop() } }
    p.onchange = (e) => { const s = e.target.dataset.show, o = e.target.dataset.o; if (s) S.show[s] = e.target.checked; if (o) { S[o] = e.target.checked; if (o === 'sound' && S.sound) blip(true) } save(); paintTop() }
  }

  // ---------------------------------------------------------------- rows
  const RING = 2 * Math.PI * 29
  function makeRow(t) {
    const el = document.createElement('div'); el.className = 'trx-row'
    el.innerHTML = `<div class="trx-pic"><svg class="t-ring" viewBox="0 0 62 62"><circle class="t-tk" cx="31" cy="31" r="29"/><circle class="t-pg" cx="31" cy="31" r="29" stroke-dasharray="${RING.toFixed(2)}" stroke-dashoffset="${RING.toFixed(2)}"/></svg><div class="t-av"></div><i class="t-pad"></i></div>
      <div class="trx-mid">
        <div class="t-ln t-l1"><div class="t-lf"><span class="t-sym"></span><span class="t-nm"></span><button type="button" class="t-cp" title="Copy address">${ic('copy')}</button></div><div class="t-rg t-mc"><span>MC</span><b></b></div></div>
        <div class="t-ln t-l2"><div class="t-lf t-wr"><span class="t-age"></span><span class="t-k t-hold" title="Holders">${ic('hold')}<b></b></span><span class="t-soc"></span><span class="t-k t-devm" title="">${ic('dev')}<b></b></span></div><div class="t-rg"><span class="t-v">V <b></b></span><span class="t-f">F ${SOLM}<b></b></span></div></div>
        <div class="t-ln t-l3"><div class="t-lf t-wr t-pills"><span class="trx-p" data-p="top" title="Top 10 holders">${ic('top')}<b></b></span><span class="trx-p" data-p="dev" title="Dev holds">${ic('dev')}<b></b></span><span class="trx-p" data-p="snip" title="Snipers hold">${ic('snip')}<b></b></span><span class="trx-p" data-p="ins" title="Insiders hold">${ic('ins')}<b></b></span><span class="trx-p" data-p="bund" title="Bundlers hold">${ic('bund')}<b></b></span><span class="trx-p t-dex" data-p="dex" title="DexScreener profile paid">DEX</span></div><div class="t-rg"><span class="t-txb" title="Transactions (24 h): buys / sells">TX <b></b><i><b></b></i></span><button type="button" class="trx-qb" title="Quick buy"></button></div></div>
      </div>`
    const q = (s) => el.querySelector(s), pills = {}
    for (const p of el.querySelectorAll('[data-p]')) pills[p.dataset.p] = p
    const r = { m: t.m, el, stale: false, ring: q('.t-pg'), av: q('.t-av'), pad: q('.t-pad'), sym: q('.t-sym'), nm: q('.t-nm'), age: q('.t-age'), soc: q('.t-soc'), hold: q('.t-hold b'), tx: q('.t-txb > b'), txbar: q('.t-txb i b'), devm: q('.t-devm'), devmb: q('.t-devm b'), pills, mc: q('.t-mc b'), vol: q('.t-v b'), fee: q('.t-f b'), qb: q('.trx-qb'), last: {} }
    el._r = r; el.dataset.m = t.m
    r.qb._v = qbHtml; r.qb.innerHTML = qbHtml
    return r
  }
  const txt = (el, v) => { if (el._v !== v) { el._v = v; el.textContent = v } }
  const avatar = (t) => `<span>${esc((t.sym || t.name || '?').replace(/^\$/, '').slice(0, 2).toUpperCase())}</span>`
  function patch(r, t) {
    const L = r.last
    if (L.icon !== t.icon || L.sym0 !== (t.sym || t.name)) {
      L.icon = t.icon; L.sym0 = t.sym || t.name
      if (t.icon) { const im = new Image(); im.decoding = 'async'; im.loading = 'lazy'; im.alt = ''; im.referrerPolicy = 'no-referrer'; im.onerror = () => { r.av.innerHTML = avatar(t) }; im.src = t.icon; r.av.replaceChildren(im) } else r.av.innerHTML = avatar(t)
    }
    if (L.lp !== t.lp) {
      L.lp = t.lp; r.el.style.setProperty('--pc', padColor(t.lp)); r.pad.title = padName(t.lp)
      const u = padLogo(t.lp); r.pad.innerHTML = u ? `<img src="${esc(u)}" alt="" onerror="this.remove()">` : ''
      r.pad.style.background = padColor(t.lp)
    }
    const bc = t.grad ? 100 : t.bc ?? 0, off = (RING * (1 - bc / 100)).toFixed(1)
    if (L.off !== off) { L.off = off; r.ring.setAttribute('stroke-dashoffset', off); r.el.title = t.grad ? 'Graduated' : `Bonding ${bc.toFixed(1)}%` }
    txt(r.sym, t.sym || '—'); txt(r.nm, t.name || '')
    const sk = (t.x ? 'x' : '') + '|' + (t.web ? 'w' : '') + '|' + (t.tg ? 't' : '')
    if (L.sk !== sk) { L.sk = sk; r.soc.innerHTML = (t.x ? `<a href="${esc(t.x)}" target="_blank" rel="noopener" title="${/\/status\//.test(t.x) ? 'Post on X' : 'X'}">${ic('x')}</a>` : '') + (t.web ? `<a href="${esc(t.web)}" target="_blank" rel="noopener" title="Website">${ic('web')}</a>` : '') + (t.tg ? `<a href="${esc(t.tg)}" target="_blank" rel="noopener" title="Telegram">${ic('tg')}</a>` : '') }
    txt(r.hold, t.hold == null ? '—' : fI(t.hold))
    const b = t.buys || 0, s = t.sells || 0, n = b + s
    txt(r.tx, n ? fI(n) : '0'); const w = n ? Math.round((b / n) * 100) + '%' : '0%'; if (r.txbar._w !== w) { r.txbar._w = w; r.txbar.style.width = w }
    const dk = t.devMints != null ? `${fI(t.devMints)}${t.devMig ? ' · ' + fI(t.devMig) : ''}` : ''
    if (L.dk !== dk) { L.dk = dk; r.devm.hidden = !dk; r.devmb.textContent = dk; r.devm.classList.toggle('t-mig', !!t.devMig); r.devm.title = dk ? `Dev launched ${t.devMints} coin${t.devMints === 1 ? '' : 's'}${t.devMig ? `, ${t.devMig} migrated` : ''}` : '' }
    pill(r.pills.top, t.top10, 15, 30); pill(r.pills.snip, t.snip, 5, 15); pill(r.pills.ins, t.ins, 5, 15); pill(r.pills.bund, t.bund, 5, 15)
    if (t.dev === 0 && t.devTok0 > 0) { const p = r.pills.dev; if (p._v !== 'DS') { p._v = 'DS'; p.hidden = false; p.className = 'trx-p t-r'; p.querySelector('b').textContent = 'Sold'; p.title = 'Dev sold everything' } } else { pill(r.pills.dev, t.dev, 5, 15); r.pills.dev.title = 'Dev holds' }
    if (r.pills.dex._v !== t.dexPaid) { r.pills.dex._v = t.dexPaid; r.pills.dex.hidden = !t.dexPaid }
    if (t.mc == null && t.mcSol != null && solUsd()) t.mc = t.mcSol * solUsd()
    const mc = t.mc != null ? fU(t.mc) : t.mcSol != null ? fS(t.mcSol) + ' SOL' : '—'
    if (r.mc._v !== mc) {
      if (r.mc._v && L.mcN && t.mc != null && Math.abs(t.mc / L.mcN - 1) >= 0.02 && r.el.isConnected) { r.mc.className = t.mc > L.mcN ? 'trx-up' : 'trx-dn'; clearTimeout(r.mcT); r.mcT = setTimeout(() => (r.mc.className = ''), 900) }
      txt(r.mc, mc)
    }
    L.mcN = t.mc
    txt(r.vol, fU(t.vol)); txt(r.fee, t.fees == null ? '—' : fS(t.fees))
    r.age._t = t.created; tickAge(r)
  }
  function pill(p, v, g, a) {
    const k = v == null ? '' : fP(v) + tier(v, g, a)
    if (p._v === k) return; p._v = k
    if (v == null) { p.hidden = true; return }
    p.hidden = false; p.className = 'trx-p ' + tier(v, g, a); p.querySelector('b').textContent = fP(v)
  }
  function tickAge(r, n = now()) { const ms = n - (r.age._t || n); txt(r.age, fAge(ms)); const old = ms > 3600e3; if (r.age._o !== old) { r.age._o = old; r.age.classList.toggle('t-old', old) } }

  // ---------------------------------------------------------------- render: batched per frame, reorder at most every 200 ms
  let rafQ = false, orderDue = true, lastOrder = 0, firstFill = true, forceOrder = false
  // force: a filter / search / sort the user just set applies to a column even while it is paused under the pointer
  function kick(order, force) { if (order) orderDue = true; if (force) { forceOrder = true; lastOrder = 0 } if (!rafQ && active) { rafQ = true; requestAnimationFrame(frame) } }
  function frame(ts) {
    rafQ = false
    if (!active) return
    if (orderDue) { if (ts - lastOrder >= 200) { lastOrder = ts; orderDue = false; reorderAll() } else kick() }
    if (dirty.size) {
      for (const m of dirty) {
        const t = T.get(m); if (!t) continue
        for (const c of Object.values(C)) { const r = c.rows.get(m); if (!r) continue; if (c.vis.has(m) || !r.el.isConnected) patch(r, t); else r.stale = true }
        if (trendRows.has(m)) trendDirty = true
      }
      dirty.clear()
      if (S.tab === 'trending' && trendDirty) trendPaint()
    }
  }
  function reorderAll() {
    if (S.tab === 'trending') return
    const lists = { new: [], final: [], grad: [] }
    for (const t of T.values()) { if (!t.pulse) continue; const k = colOf(t); if (pass(t, S.f[k]) && matchQ(t)) lists[k].push(t) }
    for (const [k] of COLS) {
      const c = C[k], l = lists[k]
      c.total = l.length; txt(c.n, l.length > CAP ? CAP + '+' : String(l.length))
      if (c.paused && !forceOrder) continue
      l.sort((SORTS[S.sort[k]] || SORTS.age)[1]); if (l.length > CAP) l.length = CAP
      reconcile(c, l)
      c.empty.hidden = l.length > 0
      if (!l.length) c.empty.textContent = query ? 'No coin matches the search' : nActive(S.f[k], k) ? 'No coin passes these filters yet' : stat.polls ? 'No coins here right now' : 'Waiting for coins…'
    }
    forceOrder = false
    if (stat.polls || stat.streamNew) firstFill = false
  }
  function reconcile(c, list) {
    const want = new Set(list.map((t) => t.m))
    for (const [m, r] of c.rows) if (!want.has(m)) { c.io.unobserve(r.el); r.el.remove(); c.rows.delete(m); c.vis.delete(m); if (hoverM === m) unhover() }
    let ref = c.body.firstChild, added = 0
    for (const t of list) {
      let r = c.rows.get(t.m)
      if (!r) { r = makeRow(t); c.rows.set(t.m, r); patch(r, t); added++; if (!firstFill && c.k === 'new' && S.flash && now() - t.seen < 15000) r.el.classList.add('t-fl') }
      if (r.el === ref) ref = ref.nextSibling
      else c.body.insertBefore(r.el, ref)
      if (!r.obs) { r.obs = true; c.io.observe(r.el) }
    }
    if (added && c.k === 'new' && !firstFill && S.sound) blip()
  }
  // a quiet two-tone blip for a new coin, at most one every 0.4 s
  let actx = null, lastBlip = 0
  function blip(force) {
    if (!force && now() - lastBlip < 400) return; lastBlip = now()
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)()
      const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime
      o.type = 'sine'; o.frequency.setValueAtTime(880, t0); o.frequency.setValueAtTime(1320, t0 + 0.06)
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16)
      o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + 0.18)
    } catch {}
  }

  // ---------------------------------------------------------------- row events: open, copy, quick buy, hover = live trades
  function onRowClick(e) {
    const row = e.target.closest('.trx-row'); if (!row) return
    const t = T.get(row.dataset.m); if (!t) return
    if (e.target.closest('a')) return
    if (e.target.closest('.t-cp')) { e.stopPropagation(); copy(t.m, e.target.closest('.t-cp')); return }
    if (e.target.closest('.trx-qb')) { e.stopPropagation(); quickBuy(t, e.target.closest('.trx-qb')); return }
    if (e.target.closest('.t-pills')) { e.stopPropagation(); if (window.DzzTokenCheck?.open) return window.DzzTokenCheck.open(t.m) }
    openCoin(t)
  }
  let hoverM = null, hoverT = 0, unwatch = null, unhoverT = 0
  function onRowOver(e) {
    if (e.target.closest('.trx-qb')) prewarm(e.target.closest('.trx-row')?.dataset.m)
    const row = e.target.closest('.trx-row'); const m = row?.dataset.m
    if (!m || m === hoverM) { clearTimeout(unhoverT); return }
    clearTimeout(hoverT); hoverT = setTimeout(() => hover(m), 180)
  }
  function onRowOut(e) { const row = e.target.closest('.trx-row'); if (row && row.contains(e.relatedTarget)) return; clearTimeout(hoverT); clearTimeout(unhoverT); unhoverT = setTimeout(unhover, 1500) }
  function hover(m) {
    const t = T.get(m); if (!t || hoverM === m) return
    unhover(); hoverM = m
    if (!window.DzzStream || t.grad || !/^pump\.fun/.test(t.lp)) return
    unwatch = DzzStream.watch(m, (msg) => {
      if (msg.t !== 'trade' && msg.t !== 'snapshot') return
      const d = msg.d || []; if (!d.length) return
      const last = d.reduce((a, x) => (!a || (x.slot || 0) >= (a.slot || 0) ? x : a), null)
      if (msg.t === 'trade') { for (const x of d) { if (x.buy) t.buys = (t.buys || 0) + 1; else t.sells = (t.sells || 0) + 1 } }
      if (last?.mc) { t.mcSol = last.mc; if (solUsd()) t.mc = last.mc * solUsd() }
      if (last?.vTok) t.bc = Math.max(0, Math.min(100, (1 - (last.vTok - 279.9e12) / 793.1e12) * 100))
      dirty.add(m); stat.updates++; kick()
    })
  }
  function unhover() { clearTimeout(unhoverT); try { unwatch?.() } catch {} unwatch = null; hoverM = null }
  const warmed = new Map()
  function prewarm(m) { if (!m || !window.DzzTrade || now() - (warmed.get(m) || 0) < 15000) return; warmed.set(m, now()); DzzTrade.venueOf(m).catch(() => {}) }
  async function copy(m, btn) {
    try { await navigator.clipboard.writeText(m) } catch { const ta = document.createElement('textarea'); ta.value = m; document.body.append(ta); ta.select(); try { document.execCommand('copy') } catch {} ta.remove() }
    if (btn) { btn.classList.add('t-ok'); btn.innerHTML = ic('check'); setTimeout(() => { btn.classList.remove('t-ok'); btn.innerHTML = ic('copy') }, 1200) }
    window.dzzToast?.('Address copied')
  }

  // open: the Live screen on the Launch page (chart, activity, your wallets), with a way back
  let fromMint = ''
  function openCoin(t) {
    const m = t.m; if (!m) return
    if (!window.DzzLive) { window.dzzToast?.('The live screen is still loading', true); return }
    fromMint = m; try { sessionStorage.setItem('dzz-tr-from', m) } catch {}
    location.hash = '#launch'
    const lp = t.lp || '', jup = t.j || null
    setTimeout(() => {
      try {
        if (!t.grad && /^pump\.fun/.test(lp)) DzzLive.open(m, { venue: 'pump', jup })
        else if (!t.grad && (lp === 'met-dbc' || t.j?.metaLaunchpad === 'met-dbc')) DzzLive.open(m, { venue: 'met', jup })
        else DzzLive.view(m)
      } catch (e) { window.dzzToast?.('Could not open that coin: ' + (e?.message || e), true) }
      backBtn()
    }, 0)
  }
  function backBtn() {
    let b = $('trxBack')
    if (!b) {
      const h = $('viewTitle'); if (!h) return
      b = document.createElement('button'); b.type = 'button'; b.id = 'trxBack'; b.className = 'trx-back'; b.innerHTML = `<svg viewBox="0 0 24 24"><path d="M14.5 6 8.5 12l6 6"/></svg>Trenches`
      b.onclick = () => { const s = window.DzzLive?.state?.(); const fm = fromMint || (() => { try { return sessionStorage.getItem('dzz-tr-from') } catch { return '' } })(); if (s && s.mint === fm && !s.launch) { try { DzzLive.close() } catch {} } fromMint = ''; try { sessionStorage.removeItem('dzz-tr-from') } catch {} location.hash = '#trenches' }
      h.before(b)
    }
    const fm = fromMint || (() => { try { return sessionStorage.getItem('dzz-tr-from') || '' } catch { return '' } })()
    b.hidden = !(location.hash.startsWith('#launch') && fm && window.DzzLive?.state?.()?.mint === fm)
    const H = document.documentElement   // a coin opened from Trenches: the Live panel gets the whole page
    if (H.classList.contains('trx-coin') === b.hidden) { H.classList.toggle('trx-coin', !b.hidden); requestAnimationFrame(() => dispatchEvent(new Event('resize'))) }
  }

  // ---------------------------------------------------------------- quick buy (DzzTrade, dzz wallets, per-wallet results)
  async function quickBuy(t, btn) {
    const ws = picked(), amt = +S.amt, sym = t.sym ? '$' + t.sym : short(t.m)
    if (!ws.length) { walletPop($('trxWal')); return toastNew('Pick a dzz wallet for quick buy first', 'err') }
    if (!(amt > 0)) { $('trxAmt').focus(); return toastNew('Set a quick-buy amount first', 'err') }
    if (!window.DzzTrade?.buyBundle) return toastNew('The trade engine is still loading, try again in a moment', 'err')
    if (btn) btn.disabled = true
    const tt = toastNew(`Buying ${fAmt(amt)} SOL of ${sym} from ${ws.length === 1 ? ws[0].name || short(ws[0].publicKey) : ws.length + ' wallets'}…`, 'pend', 60000)
    try {
      const v = await DzzTrade.venueOf(t.m)
      const q = v?.state?.quoteSymbol
      if ((v?.venue === 'pump' && v.state && v.state.sol === false) || (DzzTrade.isMeteora(v?.venue) && q && q !== 'SOL')) throw new Error(`${sym} is paired with ${q && q !== 'quote' ? q : 'a token'}, not SOL: open the coin to trade it`)
      const r = await DzzTrade.buyBundle({ mint: t.m, wallets: ws.map((w) => ({ secret: w.secretKey, sol: amt })), slippage: 20 }, (k, sig) => { if (k === 'sent' && sig) tt.set(`Buy sent · ${sym}`, 'pend', { sig }) })
      const res = Array.isArray(r?.results) ? r.results : [], ok = res.filter((x) => x?.ok)
      const n = res.length || ws.length, landed = res.length ? ok.length : (r?.sigs?.length ? n : 0)
      tt.set(`${landed} of ${n} landed · ${sym}`, landed ? 'ok' : 'err', { sig: ok[0]?.sig || r?.sigs?.[0], res, ws, ttl: 12000 })
    } catch (e) {
      tt.set(`Buy failed · ${sym}: ${String(e?.message || e).replace(/\s+/g, ' ').slice(0, 120)}`, 'err', { res: Array.isArray(e?.results) ? e.results : null, ws, ttl: 14000, sig: e?.sig })
    } finally { if (btn) btn.disabled = false }
  }
  let toastBox = null
  function toastNew(text, kind = 'pend', ttl) {
    toastBox ||= Object.assign(document.createElement('div'), { className: 'trx-toasts' }); if (!toastBox.isConnected) document.body.append(toastBox)
    const el = document.createElement('div'); toastBox.append(el)
    while (toastBox.children.length > 4) toastBox.firstElementChild.remove()
    let tm = 0
    const bye = () => { clearTimeout(tm); el.classList.add('t-bye'); setTimeout(() => el.remove(), 220) }
    const set = (tx, k = kind, o = {}) => {
      el.className = 'trx-toast t-' + k
      const name = (a) => { const w = (o.ws || []).find((x) => x.publicKey === a); return w?.name || short(a) }
      const list = Array.isArray(o.res) && o.res.length > 1 || (Array.isArray(o.res) && o.res.some((x) => !x?.ok)) ? `<ul>${o.res.map((x) => `<li>${x?.ok ? `<svg class="trx-i t-ok" viewBox="0 0 24 24"><use href="#trxi-check"/></svg>` : `<svg class="trx-i t-err" viewBox="0 0 24 24"><use href="#trxi-close"/></svg>`}<b>${esc(name(x?.address))}</b>${x?.ok ? (x.sig ? `<a href="https://solscan.io/tx/${esc(x.sig)}" target="_blank" rel="noopener" style="margin-left:auto;color:var(--t3);font:500 11px var(--mono);text-decoration:none">${esc(x.sig.slice(0, 8))}…</a>` : '') : `<span class="t-err">${esc(String(x?.error || 'failed').slice(0, 60))}</span>`}</li>`).join('')}</ul>` : ''
      el.innerHTML = `<div class="t-hd"><i></i><span>${esc(tx)}</span>${o.sig ? `<a href="https://solscan.io/tx/${esc(o.sig)}" target="_blank" rel="noopener">${esc(o.sig.slice(0, 8))}…</a>` : ''}<button type="button" title="Close"><svg class="trx-i" viewBox="0 0 24 24"><use href="#trxi-close"/></svg></button></div>${list}`
      el.querySelector('.t-hd button').onclick = bye
      clearTimeout(tm); tm = setTimeout(bye, o.ttl || ttl || (k === 'pend' ? 60000 : 7000))
    }
    set(text, kind)
    return { set, bye }
  }

  // ---------------------------------------------------------------- Jupiter: the three lists and the cards on screen
  const post = (path, body, ms = 8000) => fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) }).then((r) => { if (!r.ok) throw new Error('jupiter ' + r.status); return r.json() })
  const get = (path, ms = 8000) => fetch(API + path, { signal: AbortSignal.timeout(ms) }).then((r) => { if (!r.ok) throw new Error('jupiter ' + r.status); return r.json() })
  let gemsBusy = false, gemsN = 0, lastGems = 0
  async function gems(all) {
    if (gemsBusy) return; gemsBusy = true
    const tf = '24h', body = { recent: serverF(S.f.new, tf) }
    if (all) { body.aboutToGraduate = serverF(S.f.final, tf); body.graduated = serverF(S.f.grad, tf) }
    try {
      const j = await post('/v1/assets/gems', body)
      for (const a of j?.recent?.assets || []) fromJ(a, 'recent')
      for (const a of j?.aboutToGraduate?.assets || []) fromJ(a, 'final')
      for (const a of j?.graduated?.assets || []) fromJ(a, 'graduated')
      stat.polls++; lastGems = now(); kick(true); paintStatus()
    } catch { stat.pollErr++; paintStatus() } finally { gemsBusy = false }
  }
  const gemsNow = () => { if (active) { gems(true) } }
  let enrBusy = false
  async function enrich() {
    if (enrBusy || S.tab === 'trending') return
    const want = []
    for (const c of Object.values(C)) for (const m of c.vis) { const t = T.get(m); if (t && now() - t.enrAt > 2000) want.push(t) }
    want.sort((a, b) => a.enrAt - b.enrAt)
    if (want.length < 60) { const have = new Set(want), more = []; for (const t of T.values()) if (t.pulse && t.mc == null && !have.has(t) && (t.srcJ || now() - t.created > 4000) && now() - t.enrAt > 20000) more.push(t); more.sort((a, b) => a.enrAt - b.enrAt); want.push(...more.slice(0, 60 - want.length)) }
    if (!want.length) return
    const ids = want.slice(0, 60)
    enrBusy = true
    try {
      for (const t of ids) t.enrAt = now()
      const j = await get('/v1/assets/search?query=' + ids.map((t) => t.m).join(','))
      for (const a of Array.isArray(j) ? j : []) fromJ(a, null)
      stat.enrich++; kick(true)
    } catch {} finally { enrBusy = false }
  }
  // prune what no column shows any more
  function prune() {
    const shown = new Set(); for (const c of Object.values(C)) for (const m of c.rows.keys()) shown.add(m)
    for (const m of trendRows.keys()) shown.add(m)
    const old = now() - 6 * 60e3
    for (const [m, t] of T) if (!shown.has(m) && t.touched < old && m !== hoverM) T.delete(m)
    if (T.size > 2500) { const l = [...T.values()].filter((t) => !shown.has(t.m)).sort((a, b) => a.touched - b.touched); for (const t of l.slice(0, T.size - 2000)) T.delete(t.m) }
    if (stat.delays.length > 500) stat.delays.splice(0, stat.delays.length - 500)
    if (stat.jupDelays.length > 500) stat.jupDelays.splice(0, stat.jupDelays.length - 500)
  }

  // ---------------------------------------------------------------- Trending
  let trendList = [], trendAt = 0, trendBusy = false, trendDirty = false
  const trendRows = new Map()   // mint -> { tr, refs }
  const ATH = new Map(); const athQ = []; let athRun = 0
  async function trendLoad(force) {
    if (trendBusy || (!force && now() - trendAt < 11000)) return
    trendBusy = true; $('trxTSt').textContent = 'Updating…'
    try {
      const { tf, cat, pad } = S.trend
      const j = await get(`/v2/assets/${cat}/${tf}?limit=100${pad ? '&launchpads=' + encodeURIComponent(pad) : ''}`)
      trendList = (j?.assets || []).map((a) => { const t = fromJ(a, 'trend'); if (t) t.tj = a; return t }).filter(Boolean)
      trendAt = now(); $('trxTSt').textContent = `${trendList.length} coins · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
      trendPaint()
    } catch (e) { $('trxTSt').textContent = 'Jupiter did not answer, retrying' } finally { trendBusy = false }
  }
  const tfStats = (t) => t.tj?.['stats' + S.trend.tf] || t.j?.['stats' + S.trend.tf] || {}
  const TVAL = { mc: (t) => t.mc, ath: (t) => Math.max(ATH.get(t.m) || 0, t.mc || 0) || null, liq: (t) => t.liq, vol: (t) => { const s = tfStats(t); return (s.buyVolume || 0) + (s.sellVolume || 0) }, tx: (t) => { const s = tfStats(t); return (s.numBuys || 0) + (s.numSells || 0) }, hold: (t) => t.hold, fees: (t) => t.fees, kol: (t) => t.tj?.ctLikes ?? null }
  function trendPaint() {
    trendDirty = false
    if (!trendEl || trendEl.hidden) return
    let list = trendList.filter(matchQ)
    const so = S.trend.sort[S.trend.tf]
    if (so && TVAL[so.k]) { const f = TVAL[so.k]; list = [...list].sort((a, b) => ((f(a) ?? -Infinity) - (f(b) ?? -Infinity)) * (so.d === 1 ? 1 : -1)) }
    trendEl.querySelectorAll('th[data-k]').forEach((th) => { th.classList.toggle('t-s', so?.k === th.dataset.k); th.classList.toggle('t-asc', so?.k === th.dataset.k && so.d === 1) })
    $('trxTEmpty').hidden = list.length > 0; if (!list.length) $('trxTEmpty').textContent = trendAt ? (query ? 'No coin matches the search' : 'Nothing trending for this filter') : 'Loading…'
    const body = $('trxTBody'), want = new Set(list.map((t) => t.m))
    for (const [m, r] of trendRows) if (!want.has(m)) { r.tr.remove(); trendRows.delete(m) }
    let ref = body.firstChild
    list.forEach((t, i) => {
      let r = trendRows.get(t.m)
      if (!r) { const tr = document.createElement('tr'); tr.dataset.m = t.m; r = { tr, k: '' }; trendRows.set(t.m, r); athObs?.observe(tr) }
      const s = tfStats(t), b = s.numBuys || 0, sl = s.numSells || 0, chg = s.priceChange, ath = TVAL.ath(t), au = t.tj?.audit || {}
      const key = [i, t.icon, t.mc, chg, ath, t.liq, b, sl, s.buyVolume, s.sellVolume, t.hold, t.fees, t.tj?.ctLikes, t.tj?.smartCtLikes, t.top10, t.dev, t.dexPaid, qbHtml, t.x, t.web, t.tg].join('|')
      if (r.k !== key) {
        r.k = key
        const pu = padLogo(t.lp)
        r.tr.innerHTML = `<td class="t-rk">${i + 1}</td><td class="t-tk"><div class="trx-tk"><span class="t-av">${t.icon ? `<img src="${esc(t.icon)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : esc((t.sym || '?').slice(0, 2))}${pu && t.lp ? `<i class="t-pad" title="${esc(padName(t.lp))}"><img src="${esc(pu)}" alt="" onerror="this.remove()"></i>` : ''}</span><div><b>${esc(t.sym || '—')}</b><span>${esc(fAge(now() - (t.created || now())))}${t.x ? `<a href="${esc(t.x)}" target="_blank" rel="noopener">${ic('x')}</a>` : ''}${t.web ? `<a href="${esc(t.web)}" target="_blank" rel="noopener">${ic('web')}</a>` : ''}${t.tg ? `<a href="${esc(t.tg)}" target="_blank" rel="noopener">${ic('tg')}</a>` : ''}<span style="overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</span></span></div></div></td>`
          + `<td><b>${fU(t.mc)}</b><span class="t-sub ${chg > 0 ? 'trx-up' : chg < 0 ? 'trx-dn' : ''}">${chg == null ? '' : (chg > 0 ? '+' : '') + (Math.abs(chg) >= 1000 ? fN(chg) : chg.toFixed(1)) + '%'}</span></td>`
          + `<td>${ath ? fU(ath) : '—'}${ath && t.mc ? `<span class="t-sub" style="color:var(--t3)">${t.mc >= ath * 0.98 ? 'at ATH' : '-' + Math.round((1 - t.mc / ath) * 100) + '%'}</span>` : ''}</td>`
          + `<td>${fU(t.liq)}</td><td><b>${fU(TVAL.vol(t))}</b></td>`
          + `<td><b>${fI(b + sl)}</b><span class="t-sub t-bs"><span class="trx-up">${fI(b)}</span> / <span class="trx-dn">${fI(sl)}</span></span></td>`
          + `<td>${fI(t.hold)}</td><td>${t.fees == null ? '—' : SOLM + fS(t.fees)}</td>`
          + `<td>${t.tj?.ctLikes != null ? fI(t.tj.ctLikes) : '—'}${t.tj?.smartCtLikes ? `<span class="t-sub" style="color:rgb(var(--acc-rgb))">${fI(t.tj.smartCtLikes)} smart</span>` : ''}</td>`
          + `<td>${t.top10 != null ? `<span class="trx-p ${tier(t.top10, 15, 30)}" title="Top 10 holders">${ic('top')}${fP(t.top10)}</span>` : ''}${t.dev != null ? `<span class="trx-p ${tier(t.dev, 5, 15)}" title="Dev holds">${ic('dev')}${fP(t.dev)}</span>` : ''}${t.tj?.mintAuthority && !au.mintAuthorityDisabled ? `<span class="trx-p t-a" title="Mint authority not revoked">Mint</span>` : ''}${t.tj?.freezeAuthority && !au.freezeAuthorityDisabled ? `<span class="trx-p t-a" title="Freeze authority not revoked">Freeze</span>` : ''}${t.dexPaid ? `<span class="trx-p t-dex" title="DexScreener profile paid">DEX</span>` : ''}</td>`
          + `<td class="t-qb"><button type="button" class="trx-qb">${qbHtml}</button></td>`
      }
      if (r.tr === ref) ref = ref.nextSibling; else body.insertBefore(r.tr, ref)
    })
  }
  let athObs = null
  function athInit() {
    athObs = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const m = e.target.dataset.m; if (m && !ATH.has(m) && !athQ.includes(m)) { athQ.push(m); athPump() } } }, { root: trendEl.querySelector('.trx-tw'), rootMargin: '100px 0px' })
  }
  function athPump() {
    while (athRun < 3 && athQ.length) {
      const m = athQ.shift(); if (ATH.has(m)) continue
      athRun++; ATH.set(m, 0)
      get(`/v2/charts/${m}?interval=1_HOUR&to=${now() + 60000}&candles=1000&type=mcap&quote=usd`, 10000).then((j) => {
        let hi = 0; for (const c of j?.candles || []) if (c.high > hi) hi = c.high
        ATH.set(m, hi); const t = T.get(m); if (t) { dirty.add(m); trendDirty = true; kick() }
      }).catch(() => ATH.delete(m)).finally(() => { athRun--; athPump() })
    }
  }
  function onTrendClick(e) {
    const tr = e.target.closest('tr[data-m]'); if (!tr || e.target.closest('a')) return
    const t = T.get(tr.dataset.m); if (!t) return
    if (e.target.closest('.trx-qb')) { e.stopPropagation(); return quickBuy(t, e.target.closest('.trx-qb')) }
    openCoin(t)
  }

  // ---------------------------------------------------------------- status + lifecycle
  function paintStatus() {
    const el = $('trxSt'); if (!el) return
    const ds = window.DzzStream, s = ds?.status?.() || 'idle', lat = ds?.latency?.()
    const jupOk = now() - lastGems < 10000
    const live = s === 'open'
    el.className = 'trx-st ' + (live && jupOk ? 't-ok' : live || jupOk ? 't-warn' : '')
    el.querySelector('span').textContent = live ? `Live${lat != null ? ' ' + lat + ' ms' : ''}` : jupOk ? 'Jupiter' : 'Connecting'
    el.title = `dzz stream: ${s}${lat != null ? ` (${lat} ms)` : ''} · Jupiter: ${jupOk ? 'updated ' + Math.round((now() - lastGems) / 1000) + ' s ago' : 'waiting'}`
  }
  let active = false, timers = [], offNew = null, offSt = null
  function setH() { if (!root || !active) return; const top = root.getBoundingClientRect().top, bar = document.querySelector('.sbar')?.offsetHeight || 30; root.style.setProperty('--trxh', Math.max(420, Math.floor(innerHeight - top - bar - 10)) + 'px') }
  function start() {
    if (active) return
    if (!build()) return
    active = true; document.documentElement.classList.add('trx-on')
    paintTop(); requestAnimationFrame(setH)
    gems(true)
    let n = 0
    timers.push(setInterval(() => { if (document.hidden) return; n++; if (S.tab !== 'trending') gems(n % 3 === 0) }, 2000))
    timers.push(setInterval(() => { if (!document.hidden) enrich() }, 2500))
    timers.push(setInterval(() => { if (document.hidden) return; const t = now(); for (const c of Object.values(C)) for (const m of c.vis) { const r = c.rows.get(m); if (r) tickAge(r, t) } paintStatus() }, 1000))
    timers.push(setInterval(() => { if (!document.hidden && S.tab === 'trending') trendLoad() }, 3000))
    timers.push(setInterval(prune, 30000))
    if (!athObs) athInit()
    if (window.DzzStream) { let firstB = true; offNew = DzzStream.onNew((list) => { backlog = firstB && (list || []).length > 3; firstB = false; for (const x of list || []) fromS(x); backlog = false; kick(true) }); offSt = DzzStream.onStatus(paintStatus) }
    if (S.tab === 'trending') trendLoad(true)
    kick(true)
  }
  function stop() {
    if (!active) return
    active = false; document.documentElement.classList.remove('trx-on')
    for (const t of timers) clearInterval(t); timers = []
    try { offNew?.() } catch {} try { offSt?.() } catch {} offNew = offSt = null
    unhover(); closePop()
  }
  const onTrenches = () => (location.hash.slice(1).split('&')[0] || '') === 'trenches'
  function route() { if (onTrenches()) start(); else stop(); backBtn() }
  addEventListener('hashchange', () => setTimeout(route, 0))
  addEventListener('resize', () => { setH(); if (active) paintTop() })
  document.addEventListener('visibilitychange', () => { if (!document.hidden && active) { gems(true); kick(true) } })
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', route) : route()
  setInterval(() => { if (location.hash.startsWith('#launch') || document.documentElement.classList.contains('trx-coin')) backBtn() }, 700)

  window.DzzTrenches = {
    stats: () => { const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]) }; return { tokens: T.size, streamNew: stat.streamNew, jupNew: stat.jupNew, streamDelayP50: q(stat.delays, 0.5), streamDelayP95: q(stat.delays, 0.95), serverDelayP50: q(stat.srvDelays, 0.5), jupDelayP50: q(stat.jupDelays, 0.5), jupDelayP95: q(stat.jupDelays, 0.95), polls: stat.polls, pollErr: stat.pollErr, enrich: stat.enrich, updates: stat.updates, rows: Object.fromEntries(Object.entries(C).map(([k, c]) => [k, c.rows.size])), totals: Object.fromEntries(Object.entries(C).map(([k, c]) => [k, c.total])), secs: Math.round((now() - stat.start) / 1000) } },
    tokens: () => T, refresh: () => { gems(true); trendLoad(true) }, open: (m) => openCoin(T.get(m) || { m }),
    // push Jupiter-shaped asset rows in (what the polls do); used by tools/look-tr.mjs to load-test the renderer
    ingest: (assets, cat = null) => { for (const x of assets || []) fromJ(x, cat); kick(true) },
  }
})()
