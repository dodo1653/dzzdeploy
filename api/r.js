// The launcher's one server call on the hosted dzz: upload (the coin's picture + metadata JSON), kept for good in dzz's store
// (api/_store.js: a Cloudflare Worker; files there are permanent and can't be overwritten). Needs STORE_KEY.
import { put } from './_store.js'
import crypto from 'node:crypto'

export const config = { api: { bodyParser: { sizeLimit: '3mb' } } }
// the store's key: the default env name, or whatever prefix the store was connected with (…_READ_WRITE_TOKEN)
const link = (x) => { let s = String(x || '').trim(); if (/^http:\/\//i.test(s)) s = 'https://' + s.slice(7); else if (s && !/^https:\/\//i.test(s) && /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s)) s = 'https://' + s; return /^https:\/\/\S{3,200}$/.test(s) ? s : '' } // http:// and bare domains are upgraded to https, never dropped

// a wallet's private key pasted into a coin field would be public for good (2026-12-27: it happened): refuse it before anything is saved
const hasKey = (...v) => v.some((x) => /[1-9A-HJ-NP-Za-km-z]{80,90}/.test(String(x || '')) || /\[\s*\d{1,3}(\s*,\s*\d{1,3}){31,}/.test(String(x || '')))

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store')
  // which storage variables this deployment can see (names only, never values)
  if (req.query.path === 'storage') return res.status(200).json({ store: !!process.env.STORE_KEY, env: process.env.VERCEL_ENV || null })
  if (req.query.path === 'holders' && req.method === 'GET') return holders(req, res)
  if (req.query.path !== 'upload' || req.method !== 'POST') return res.status(404).json({ error: 'unknown' })
  if (!process.env.STORE_KEY) return res.status(503).json({ error: 'storage is not connected yet (STORE_KEY)' })
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    if (hasKey(b.name, b.symbol, b.description, b.twitter, b.telegram, b.website)) return res.status(400).json({ error: 'That looks like a private key in one of the coin fields. Take it out: everything on a coin is public.' })
    const name = String(b.name || '').trim().slice(0, 32), symbol = String(b.symbol || '').trim().replace(/^\$+/, '').slice(0, 16)
    if (!name || !symbol) return res.status(400).json({ error: 'name and ticker are required' })
    if (!/^[A-Za-z0-9=]{1,16}$/.test(symbol)) return res.status(400).json({ error: 'tickers are 1 to 16 letters, digits or =' })
    // the picture is optional: without one the coin launches with no image at all
    const id = crypto.randomBytes(10).toString('hex')
    let pic = null
    if (b.image) {
      const m = String(b.image).match(/^data:image\/(png|jpeg|webp|gif);base64,(.+)$/)
      if (!m) return res.status(400).json({ error: 'the picture must be png, jpg, webp or gif' })
      const bytes = Buffer.from(m[2], 'base64'); if (bytes.length > 1_900_000) return res.status(400).json({ error: 'the picture is too large (max 1.9 MB)' })
      pic = await put(`i/${id}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`, bytes, `image/${m[1]}`)
    }
    const json = { name, symbol, description: String(b.description || '').slice(0, 600), ...(pic ? { image: pic.url } : {}), showName: true, twitter: link(b.twitter), telegram: link(b.telegram), website: link(b.website) }
    if (json.website) json.createdOn = json.website
    const meta = await put(`m/${id}.json`, JSON.stringify(json))
    return res.status(200).json({ uri: meta.url, image: pic ? pic.url : '', id })
  } catch (e) { return res.status(500).json({ error: String(e.message || e).slice(0, 200) }) }
}

// GET ?path=holders&mint= : how many wallets hold a coin and the 160 biggest (read-only, for Revived). The public Solana RPC first,
// our Helius key if that one is busy. Cached 5 minutes at the edge.
const PROGRAMS = ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb']
const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const b58 = (b) => { const d = [0]; for (const x of b) { let c = x; for (let j = 0; j < d.length; j++) { c += d[j] << 8; d[j] = c % 58; c = (c / 58) | 0 } while (c) { d.push(c % 58); c = (c / 58) | 0 } } let s = ''; for (const x of b) { if (x) break; s += '1' } for (let k = d.length - 1; k >= 0; k--) s += A58[d[k]]; return s }
async function holders(req, res) {
  const mint = String(req.query.mint || ''); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return res.status(400).json({ error: 'That is not a coin address.' })
  const key = process.env.HELIUS_KEY, urls = ['https://api.mainnet-beta.solana.com', ...(key ? [`https://mainnet.helius-rpc.com/?api-key=${key}`] : [])]
  for (const url of urls) {
    try {
      const read = async (program) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(12000), body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getProgramAccounts', params: [program, { encoding: 'base64', dataSlice: { offset: 32, length: 40 }, filters: [{ memcmp: { offset: 0, bytes: mint } }] }] }) }); const j = await r.json(); if (!r.ok || j.error) throw new Error('rpc'); return j.result }
      let rows = await read(PROGRAMS[0]); if (!rows.length) rows = await read(PROGRAMS[1])
      const m = new Map()
      for (const { account } of rows) { const b = Buffer.from(account.data[0], 'base64'), v = b.readBigUInt64LE(32); if (v > 0n) { const o = b.subarray(0, 32).toString('hex'); m.set(o, (m.get(o) || 0n) + v) } }
      const top = [...m].sort((a, b) => (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0)).slice(0, 160).map(([o, v]) => ({ owner: b58(Buffer.from(o, 'hex')), amount: String(v) }))
      res.setHeader('cache-control', 'public, s-maxage=300'); return res.status(200).json({ mint, holders: m.size, top })
    } catch {}
  }
  return res.status(503).json({ error: 'Solana is busy right now. Try again in a few seconds.' })
}
