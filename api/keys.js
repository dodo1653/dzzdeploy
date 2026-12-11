// Launch wallet keys on the account, so any device signed in to it can claim the fees of coins launched on another one.
//   GET  /api/keys (Bearer session)                      -> { wallets: [{ publicKey, secretKey, mint, name, at, used }] }
//   POST /api/keys (Bearer session) { wallets: [...] }   -> { ok, count }   adds keys (each checked: its secret makes its address)
// The list is stored in dzz's store encrypted (AES-256-GCM, key derived from STORE_KEY) under a name derived from STORE_KEY and
// the profile, and is only ever returned to a session of that profile.
import crypto from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519'
import { put, getJson } from './_store.js'
import { profileOf } from './_private.js'

const SECRET = process.env.STORE_KEY || ''
const KEY = crypto.createHash('sha256').update(SECRET + '|dzz-keys-v1').digest()
const tag = crypto.createHash('sha256').update((SECRET || 'dzz') + '|dzz-private-v1').digest('hex').slice(0, 32)
const nameOf = (id) => `priv/${tag}/keys/${crypto.createHmac('sha256', KEY).update(String(id)).digest('hex').slice(0, 40)}.json`
const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const enc58 = (b) => { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let r = ''; while (n > 0n) { r = A58[Number(n % 58n)] + r; n /= 58n } for (const x of b) { if (x === 0) r = '1' + r; else break } return r }

function seal(list) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', KEY, iv)
  const body = Buffer.concat([c.update(JSON.stringify(list), 'utf8'), c.final()])
  return { v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: body.toString('base64') }
}
function open(box) {
  if (!box?.data) return []
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(box.iv, 'base64')); d.setAuthTag(Buffer.from(box.tag, 'base64'))
  return JSON.parse(Buffer.concat([d.update(Buffer.from(box.data, 'base64')), d.final()]).toString('utf8'))
}
// a key is kept only if its secret really makes its address
function clean(w) {
  const sk = Array.isArray(w?.secretKey) ? w.secretKey : null
  if (!sk || sk.length !== 64 || sk.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return null
  const pub = ed25519.getPublicKey(Uint8Array.from(sk.slice(0, 32)))
  if (Buffer.compare(Buffer.from(pub), Buffer.from(sk.slice(32))) !== 0) return null
  const publicKey = enc58(pub)
  if (w.publicKey && w.publicKey !== publicKey) return null
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : undefined)
  return { publicKey, secretKey: sk, mint: str(w.mint, 50), name: str(w.name, 40), at: +w.at || Date.now(), used: !!w.used || undefined, bridge: !!w.bridge || undefined }
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'private, no-store')
  if (!SECRET) return res.status(503).json({ error: 'key storage is not set up' })
  const me = await profileOf(req); if (!me) return res.status(401).json({ error: 'sign in first' })
  const name = nameOf(me.id)
  try {
    const have = open(await getJson(name))
    if (req.method === 'GET') return res.status(200).json({ wallets: have })
    if (req.method !== 'POST') return res.status(405).json({ error: 'GET or POST' })
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
    const add = (Array.isArray(b.wallets) ? b.wallets : []).slice(0, 200).map(clean).filter(Boolean)
    const by = new Map(have.map((w) => [w.publicKey, w]))
    for (const w of add) { const o = by.get(w.publicKey); by.set(w.publicKey, o ? { ...o, mint: o.mint || w.mint, name: o.name || w.name, used: o.used || w.used } : w) }
    const list = [...by.values()].slice(-3000)
    if (add.length) await put(name, JSON.stringify(seal(list)))
    return res.status(200).json({ ok: true, count: list.length, added: add.length })
  } catch (e) { return res.status(500).json({ error: String(e.message || e).slice(0, 160) }) }
}
