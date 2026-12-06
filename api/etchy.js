// Etchy helper (read-only): forwards four of Etchy's public GET endpoints so the launch form can show live numbers.
// Etchy only accepts launches from etchy.fun, so dzz never posts to Etchy: the launch itself happens on etchy.fun.
//   /api/etchy?p=site                                  -> site config (fee splits per venue, minimum dev buy)
//   /api/etchy?p=pairs&venue=METEORA|PUMP|LAUNCHLAB    -> pairs for that venue
//   /api/etchy?p=dev-buy&lamports=N[&pair][&venue][&feeTier] -> tokens and % of supply for a dev buy
//   /api/etchy?p=rune-name&name=NAME[&wallet]          -> is that Rune name free
const BASE = 'https://api.etchy.fun'
const ROUTES = {
  site: () => '/api/site',
  pairs: (q) => `/api/launch/pairs?venue=${enc(q.venue, /^(METEORA|PUMP|LAUNCHLAB)$/)}`,
  'dev-buy': (q) => `/api/launch/dev-buy?lamports=${enc(q.lamports, /^\d{1,13}$/)}${opt('pair', q.pair, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/)}${opt('venue', q.venue, /^(PUMP|LAUNCHLAB)$/)}${opt('feeTier', q.feeTier, /^PCT3$/)}`,
  'rune-name': (q) => `/api/launch/rune-name?name=${enc(q.name, /^[A-Z•]{1,40}$/u)}${opt('wallet', q.wallet, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/)}`,
}
function enc(v, re) { v = String(v ?? ''); if (!re.test(v)) throw Object.assign(new Error('bad parameter'), { status: 400 }); return encodeURIComponent(v) }
function opt(k, v, re) { return v ? `&${k}=${enc(v, re)}` : '' }
let siteCache = null

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' })
  try {
    const q = req.query || {}, route = ROUTES[q.p]
    if (!route) return res.status(404).json({ error: 'unknown' })
    if (q.p === 'site' && siteCache && Date.now() - siteCache.at < 60_000) return res.status(200).json(siteCache.body)
    const r = await fetch(BASE + route(q), { headers: { accept: 'application/json' } })
    const body = await r.json().catch(() => ({ error: 'BAD_RESPONSE' }))
    if (q.p === 'site' && r.ok) siteCache = { at: Date.now(), body }
    res.setHeader('cache-control', 'no-store')
    return res.status(r.status).json(body)
  } catch (e) { return res.status(e.status || 502).json({ error: e.message || 'ETCHY_UNREACHABLE' }) }
}
