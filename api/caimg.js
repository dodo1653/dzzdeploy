// A coin's picture from its contract address, so a launch can reuse it.
//   GET /api/caimg?ca=<address>            -> the image itself (png / jpeg / webp / gif), x-coin-name / x-coin-symbol headers
//   GET /api/caimg?ca=<address>&info=1     -> { image, name, symbol, source }
//   GET /api/caimg?ca=<address>&meta=1     -> { name, symbol, description, twitter, website, telegram, image } (the dzz extension's vamp)
// Looks the picture up on DexScreener first (any chain), then in the coin's on-chain metadata (Solana: Helius DAS, then the
// metadata JSON). The image is fetched here because most hosts don't send CORS headers, so the browser couldn't read it.
const RPCS = [process.env.HELIUS_KEY ? `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}` : null, process.env.RPC_URL].filter(Boolean)
const MAX = 6_000_000
const okUrl = (u) => { try { const x = new URL(u); return (x.protocol === 'https:' || x.protocol === 'http:') && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[)/.test(x.hostname) && !/^\d+\.\d+\.\d+\.\d+$/.test(x.hostname) } catch { return false } }
const ipfs = (u) => String(u || '').replace(/^ipfs:\/\//, 'https://ipfs.io/ipfs/').replace(/^ar:\/\//, 'https://arweave.net/')
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))])
// IPFS links: public gateways rate-limit (ipfs.io answers 429 a lot), so try several, pump.fun's own first
const GATES = ['https://pump.mypinata.cloud/ipfs/', 'https://dweb.link/ipfs/', 'https://ipfs.io/ipfs/', 'https://gateway.pinata.cloud/ipfs/']
const candidates = (u) => { const m = String(u).match(/\/ipfs\/([A-Za-z0-9]{40,}[^?#]*)/); return m ? GATES.map((g) => g + m[1]) : [u] }
async function getFirst(u, ms) {
  for (const c of candidates(u)) { const r = await withTimeout(fetch(c, { redirect: 'follow' }), ms).catch(() => null); if (r && r.ok) return r }
  return null
}

async function fromDex(ca) {
  const j = await withTimeout(fetch(`https://api.dexscreener.com/latest/dex/tokens/${ca}`).then((r) => r.json()), 6000).catch(() => null)
  const p = (j?.pairs || []).filter((x) => x.baseToken?.address?.toLowerCase() === ca.toLowerCase()).sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))
  const hit = p.find((x) => x.info?.imageUrl)
  return hit ? { image: hit.info.imageUrl, name: hit.baseToken.name, symbol: hit.baseToken.symbol, source: 'dexscreener' } : p[0] ? { image: null, name: p[0].baseToken.name, symbol: p[0].baseToken.symbol } : null
}
async function fromChain(ca) {
  for (const url of RPCS) {
    const j = await withTimeout(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAsset', params: { id: ca } }) }).then((r) => r.json()), 7000).catch(() => null)
    const a = j?.result; if (!a) continue
    const name = a.content?.metadata?.name, symbol = a.content?.metadata?.symbol
    let image = a.content?.links?.image || a.content?.files?.find((f) => /^image\//.test(f.mime || ''))?.uri
    if (!image && a.content?.json_uri && okUrl(ipfs(a.content.json_uri))) {
      const m = await (await getFirst(ipfs(a.content.json_uri), 6000))?.json().catch(() => null); image = m?.image
    }
    if (image) return { image: ipfs(image), name, symbol, source: 'metadata' }
  }
  // Token-2022 coins (newer pump.fun coins) carry their metadata link on the mint itself: no key needed
  for (const url of [...RPCS, 'https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com']) {
    const j = await withTimeout(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [ca, { encoding: 'jsonParsed' }] }) }).then((r) => r.json()), 7000).catch(() => null)
    const v = j?.result?.value; if (!v) continue
    const md = (v.data?.parsed?.info?.extensions || []).find((e) => e.extension === 'tokenMetadata')?.state
    if (!md?.uri || !okUrl(ipfs(md.uri))) return null
    const m = await (await getFirst(ipfs(md.uri), 6000))?.json().catch(() => null)
    return m?.image ? { image: ipfs(m.image), name: md.name, symbol: md.symbol, source: 'metadata' } : null
  }
  return null
}

// everything a launch copies from a coin: its metadata JSON (Solana: DAS json_uri, or Token-2022's uri), DexScreener socials as a fallback
async function metaOf(ca) {
  const out = { name: '', symbol: '', description: '', twitter: '', website: '', telegram: '', image: '' }
  let uri = ''
  for (const url of [...RPCS, 'https://api.mainnet-beta.solana.com']) {
    const j = await withTimeout(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAsset', params: { id: ca } }) }).then((r) => r.json()), 7000).catch(() => null)
    const a = j?.result; if (!a) continue
    out.name = a.content?.metadata?.name || ''; out.symbol = a.content?.metadata?.symbol || ''; out.description = a.content?.metadata?.description || ''; out.image = ipfs(a.content?.links?.image || ''); uri = a.content?.json_uri || ''; break
  }
  if (!uri) for (const url of [...RPCS, 'https://solana-rpc.publicnode.com']) {
    const j = await withTimeout(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [ca, { encoding: 'jsonParsed' }] }) }).then((r) => r.json()), 7000).catch(() => null)
    const md = (j?.result?.value?.data?.parsed?.info?.extensions || []).find((e) => e.extension === 'tokenMetadata')?.state; if (!md) continue
    out.name ||= md.name || ''; out.symbol ||= md.symbol || ''; uri = md.uri || ''; break
  }
  if (uri && okUrl(ipfs(uri))) {
    const m = await (await getFirst(ipfs(uri), 6000))?.json().catch(() => null)
    if (m) { out.name ||= m.name || ''; out.symbol ||= m.symbol || ''; out.description = m.description || out.description; out.image = ipfs(m.image || '') || out.image; out.twitter = m.twitter || m.extensions?.twitter || ''; out.website = m.website || m.extensions?.website || ''; out.telegram = m.telegram || m.extensions?.telegram || '' }
  }
  if (!out.name || !out.twitter || !out.website) {
    const j = await withTimeout(fetch('https://api.dexscreener.com/tokens/v1/solana/' + ca).then((r) => r.json()), 6000).catch(() => null)
    const p = Array.isArray(j) ? j[0] : null
    if (p) { out.name ||= p.baseToken?.name || ''; out.symbol ||= p.baseToken?.symbol || ''; out.image ||= p.info?.imageUrl || ''
      out.twitter ||= (p.info?.socials || []).find((x) => x.type === 'twitter')?.url || ''; out.telegram ||= (p.info?.socials || []).find((x) => x.type === 'telegram')?.url || ''; out.website ||= p.info?.websites?.[0]?.url || '' }
  }
  for (const k of ['twitter', 'website', 'telegram']) if (out[k] && !/^https?:\/\//.test(out[k])) out[k] = /^@?\w{1,15}$/.test(out[k]) && k === 'twitter' ? 'https://x.com/' + out[k].replace('@', '') : ''
  out.name = String(out.name).slice(0, 32); out.symbol = String(out.symbol).slice(0, 13); out.description = String(out.description).slice(0, 1000)
  return out.name || out.symbol ? out : null
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store')
  const ca = String(req.query.ca || '').trim()
  if (!/^([1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40})$/.test(ca)) return res.status(400).json({ error: 'paste a contract address' })
  try {
    if (req.query.meta) { const m = await metaOf(ca); return m ? res.status(200).json(m) : res.status(404).json({ error: 'no coin found for that address' }) }
    const d = await fromDex(ca)
    const hit = d?.image ? d : (await fromChain(ca)) || null
    if (!hit?.image) return res.status(404).json({ error: d ? `${d.symbol || 'that coin'} has no picture to copy` : 'no picture found for that address' })
    if (req.query.info) return res.status(200).json(hit)
    if (!okUrl(hit.image)) return res.status(400).json({ error: 'that picture is not on a public https link' })
    const r = await getFirst(hit.image, 10000)
    if (!r) return res.status(502).json({ error: 'the picture could not be downloaded right now, try again' })
    const type = (r.headers.get('content-type') || '').split(';')[0].trim()
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/.test(type)) return res.status(415).json({ error: `the picture could not be read (${r.status} ${type || 'unknown type'})` })
    const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > MAX) return res.status(413).json({ error: 'the picture is larger than 6 MB' })
    res.setHeader('content-type', type === 'image/jpg' ? 'image/jpeg' : type)
    res.setHeader('x-coin-name', encodeURIComponent(hit.name || '')); res.setHeader('x-coin-symbol', encodeURIComponent(hit.symbol || ''))
    return res.status(200).send(buf)
  } catch (e) { return res.status(502).json({ error: String(e.message || e).slice(0, 160) }) }
}
