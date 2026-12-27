// Helius gateway for the browser (private launches): Solana RPC (allow-listed methods), the Privacy Rings indexer and the prover.
// Reached through the rewrite /api/h/<path> -> /api/h?p=<path>. The key stays here (env HELIUS_KEY); prover traffic is
// end-to-end encrypted by the SDK to Helius's enclave.
export const config = { api: { bodyParser: false } }
const HOST = 'https://mainnet.helius-rpc.com'
const PUBLIC = ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const RPC_OK = new Set(['getBlock', 'getTokenLargestAccounts', 'getLatestBlockhash', 'getAccountInfo', 'getMultipleAccounts', 'getBalance', 'getTokenAccountsByOwner', 'getTokenAccountBalance', 'sendTransaction', 'getSignatureStatuses', 'getTransaction', 'getSlot', 'getBlockHeight', 'getEpochInfo', 'getMinimumBalanceForRentExemption', 'simulateTransaction', 'getProgramAccounts', 'getFeeForMessage', 'getRecentPrioritizationFees', 'getGenesisHash', 'getVersion', 'getHealth', 'getSignaturesForAddress', 'getTokenSupply', 'getAsset'])
const raw = (req) => new Promise((ok, no) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c))); req.on('error', no) })
// sister sites on the same backend (Nullset, 2026-12-23): only these origins may call it from a browser
const SISTERS = /^https:\/\/([a-z0-9-]+\.)?(nullset|zeclipse)\.pages\.dev$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/
function cors(req, res) {
  const o = String(req.headers.origin || '')
  if (SISTERS.test(o)) { res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin'); res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS'); res.setHeader('access-control-allow-headers', 'content-type,x-dzz-gate'); res.setHeader('access-control-max-age', '86400') }
  if (req.method === 'OPTIONS') { res.status(204).end(); return true }
  return false
}
export default async function handler(req, res) {
  if (cors(req, res)) return
  // GET /api/h/tip: Jito's tip_floor for the browser (Jito sends no CORS header), cached 10 s at the edge; no key involved
  if (String(new URL(req.url, 'http://x').searchParams.get('p') || '').replace(/\/+$/, '') === 'tip') {
    try { const r = await fetch('https://bundles.jito.wtf/api/v1/bundles/tip_floor', { signal: AbortSignal.timeout(5000) }); const j = await r.json(); res.setHeader('cache-control', 'public, s-maxage=10, max-age=5'); return res.status(200).json(j) } catch { return res.status(502).json({ error: 'tip_floor unreachable' }) }
  }
  const keys = [process.env.HELIUS_KEY, process.env.HELIUS_KEY2].filter(Boolean), key = keys[Math.floor(Math.random() * keys.length)]
  if (!key) return res.status(503).json({ error: 'NO_HELIUS_KEY' })
  const u = new URL(req.url, 'http://x'), parts = String(u.searchParams.get('p') || '').split('/').filter(Boolean)
  u.searchParams.delete('p'); u.searchParams.set('api-key', key)
  const kind = parts[0], rest = parts.slice(1).map(encodeURIComponent).join('/')
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await raw(req)
  let target
  if (kind === 'rpc') {
    if (req.method !== 'POST') return res.status(405).end()
    let j; try { j = JSON.parse(body.toString()) } catch { return res.status(400).json({ error: 'bad json' }) }
    const calls = Array.isArray(j) ? j : [j]
    if (calls.length > 20 || calls.some((c) => !RPC_OK.has(c.method))) return res.status(403).json({ error: 'method not allowed' })
    target = `${HOST}/?api-key=${key}`
  } else if (kind === 'spr') { const q = new URLSearchParams(u.searchParams); q.delete('api-key'); const qs = q.toString(); target = `${HOST}/v1/spr${rest ? '/' + rest : ''}${qs ? '?' + qs : ''}` }
  else return res.status(404).end()
  const headers = {}
  for (const [k, v] of Object.entries(req.headers)) if (/^(content-type|accept|x-[a-z0-9-]+|spr-tee[a-z0-9-]*)$/i.test(k) && !/^x-(vercel|forwarded|real-ip|middleware|api-key)/i.test(k)) headers[k] = v
  if (kind === 'spr') headers['x-api-key'] = key   // in a header: the prover binds the exact path + query the browser used
  // proofs: ask the prover to queue the job (it answers with a job id at once, the SDK then polls) so no request outlives the function
  const once = kind === 'spr' && req.method === 'POST'
  // plain Solana calls go to public RPCs first (Helius credits are kept for Privacy Rings); every upstream gets 3 tries on 429 / 5xx
  const other = keys.find((k) => k !== key), alt = null
  // reads the public RPCs refuse or hang on (whole blocks, token accounts, many accounts at once) go straight to Helius
  const HEAVY = new Set(['getBlock', 'getTokenLargestAccounts', 'getTokenAccountsByOwner', 'getMultipleAccounts', 'getProgramAccounts'])
  // 'did my payment land?' and the blockhash it is signed with need a server that is up to date: Helius first, free ones as the spare
  const fresh = kind === 'rpc' && /"method"\s*:\s*"(getSignatureStatuses|getLatestBlockhash)"/.test(body.toString())
  const heavy = kind === 'rpc' && (() => { try { const j = JSON.parse(body.toString()); return (Array.isArray(j) ? j : [j]).some((c) => HEAVY.has(c.method)) } catch { return false } })()
  // a trade goes to Helius first: its staked connections reach the block leaders faster than a public node, at no extra fee
  const sending = kind === 'rpc' && /"method"\s*:\s*"sendTransaction"/.test(body.toString())
  const targets = kind === 'rpc' ? (heavy ? [target] : sending || fresh ? [target, ...PUBLIC] : [...PUBLIC, target]) : [target, alt].filter(Boolean)
  let last = null
  for (const t of targets) {
    const pub = kind === 'rpc' && t !== target, more = targets.indexOf(t) < targets.length - 1   // a public node gets one short try
    for (let i = 0; i < (pub && more ? 1 : 3); i++) {
      try {
        const r = await fetch(t, { method: req.method, headers, body, signal: AbortSignal.timeout(pub && more ? 1500 : 50000) })
        if (r.status === 429 || (r.status >= 500 && !once)) { last = r.status; await sleep(600 * (i + 1)); continue }
        // refused (403 'Request blocked', 401, 404 ...): another server may well answer, so that is never the browser's answer while one is left
        if (kind === 'rpc' && !r.ok && more) { last = r.status; break }
        const buf = Buffer.from(await r.arrayBuffer())
        if (kind === 'spr' && r.status >= 400) console.log('spr', req.method, rest, r.status, JSON.stringify(Object.fromEntries([...r.headers].filter(([k]) => !/cookie/i.test(k)))), 'reqHeaders', Object.keys(headers).join(','), 'body', buf.slice(0, 400).toString('utf8').replace(/[^ -~]/g, '.'))
        if (kind === 'rpc' && t !== target && /"error"/.test(buf.slice(0, 300).toString()) && /429|rate|limit|blocked|forbidden|not allowed|disabled|unavailable/i.test(buf.slice(0, 300).toString())) { last = 429; break }
        // an old transaction the public nodes no longer keep comes back as "result": null: ask the next one. The caller marks such a read with id "old"
        if (kind === 'rpc' && t !== target && r.ok && /"id"\s*:\s*"old"/.test(body.toString()) && /"result"\s*:\s*null/.test(buf.slice(0, 200).toString())) break
        res.status(r.status)
        for (const [k, v] of r.headers) if (/^(content-type|retry-after|x-[a-z0-9-]+|spr-tee[a-z0-9-]*)$/i.test(k)) res.setHeader(k, v)
        res.setHeader('cache-control', 'no-store')
        return res.end(buf)
      } catch (e) { last = String(e.message || e); await sleep(400) }
    }
  }
  return res.status(last === 429 ? 429 : 502).json({ error: last === 429 ? 'RATE_LIMITED' : 'gateway: ' + String(last).slice(0, 120) })
}
