// Private launches: coins launched from a fresh wallet (a private launch, or a dzz wallet picked under Launch from). They count
// for the account that launched them (dashboard, PnL calendar, history, leaderboard totals) but are never listed in public:
// the wallet stays unlinked from the profile, and the coin is kept out of /api/launched and the public fees snapshot.
// The records live in dzz's store under names derived from STORE_KEY, so nobody can read them by guessing a path.
// A coin is registered to a profile only with a proof: the launch wallet signs "dzz private launch / profile / mint".
import crypto from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519'
import { STORE } from './_store.js'

const tag = crypto.createHash('sha256').update((process.env.STORE_KEY || 'dzz') + '|dzz-private-v1').digest('hex').slice(0, 32)
export const PRIV_LIST = `priv/${tag}/launched.json`, PRIV_SNAP = `priv/${tag}/snapshot.json`, PRIV_HIST = `priv/${tag}/claims.json`
export const proofText = (profile, mint) => `dzz private launch\nprofile: ${profile}\nmint: ${mint}`

const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const dec58 = (s) => { let n = 0n; for (const c of s) { const i = A58.indexOf(c); if (i < 0) throw new Error('bad base58'); n = n * 58n + BigInt(i) } const o = Buffer.alloc(32); for (let i = 31; i >= 0; i--) { o[i] = Number(n & 255n); n >>= 8n } return o }
export function proofOk(wallet, profile, mint, sigB64) {
  try { return ed25519.verify(Buffer.from(String(sigB64 || ''), 'base64'), Buffer.from(proofText(profile, mint)), dec58(wallet)) } catch { return false }
}
// the signed-in profile behind a request (Authorization: Bearer <dzz session token>), or null
export async function profileOf(req) {
  const h = String(req.headers?.authorization || ''); if (!/^Bearer \S+$/.test(h)) return null
  try {
    const r = await fetch(STORE + '/p/me', { headers: { authorization: h }, signal: AbortSignal.timeout(6000) })
    if (!r.ok) return null
    const p = (await r.json()).profile; return p?.id ? { id: p.id, boardKey: p.boardKey || '' } : null
  } catch { return null }
}
