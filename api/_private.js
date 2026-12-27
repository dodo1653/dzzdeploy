// Private launches: coins launched from a fresh wallet (a private launch, or a dzz wallet picked under Launch from). They count
// for the account that launched them (dashboard, PnL calendar, history, leaderboard totals) but are never listed in public:
// the wallet stays unlinked from the profile, and the coin is kept out of /api/launched and the public fees snapshot.
// The records live in dzz's store under names derived from STORE_KEY, so nobody can read them by guessing a path.
// A coin is registered to a profile only with a proof: the launch wallet signs "dzz private launch / profile / mint".
import crypto from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519'
import { STORE } from './_store.js'
import { batching, batched } from './_batch.js'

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
    const p = (await r.json()).profile; return p?.id ? { id: p.id, boardKey: p.boardKey || '', wallets: p.wallets || [] } : null
  } catch { return null }
}

// The other proof, for launches made on another device (whose keys this browser never had): the money trail on chain.
//   route 'vault':  wallet on the account --deposit--> private vault --Privacy Rings payout--> launch wallet
//   route 'direct': wallet on the account --transfer--> launch wallet (a dzz wallet funded in public)
// The deposit has to be the vault's very first transaction and the payout (or transfer) the launch wallet's very first one, so
// sending money to someone else's vault or wallet later can never claim their coins.
const SPP = 'ring1GaLCuJnkUMVkX2JeZLTTX17wKsV4fZmPVzXANW'
const RPCS = [process.env.RPC_URL, process.env.HELIUS_KEY ? `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}` : null, 'https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'].filter(Boolean)
async function rpc(method, params) {
  if (batching()) return batched(method, params)
  for (const u of RPCS) {
    try { const j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) })).json(); if (j.result != null) return j.result } catch {}
  }
  return null
}
const ptx = (sig) => rpc('getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }])
async function firstSig(addr) {
  let before, last = null
  for (let i = 0; i < 10; i++) {
    const got = await rpc('getSignaturesForAddress', [addr, { limit: 1000, ...(before ? { before } : {}) }]); if (!got) return null
    if (!got.length) break; last = got[got.length - 1].signature; if (got.length < 1000) break; before = last
  }
  return last
}
const transfers = (t) => [...t.transaction.message.instructions, ...(t.meta.innerInstructions || []).flatMap((x) => x.instructions)].filter((ix) => ix.program === 'system' && ix.parsed?.type === 'transfer').map((ix) => ix.parsed.info)
export async function trailOk(launchWallet, wallets, trail) {
  try {
    const mine = new Set(wallets), t = trail || {}
    if (t.route === 'direct') {
      const f = await ptx(t.fundSig); if (!f || f.meta.err) return false
      if (!transfers(f).some((x) => mine.has(x.source) && x.destination === launchWallet)) return false
      return (await firstSig(launchWallet)) === t.fundSig
    }
    if (t.route === 'vault') {
      const [d, p] = await Promise.all([ptx(t.depositSig), ptx(t.payoutSig)]); if (!d || !p || d.meta.err || p.meta.err) return false
      const keys = p.transaction.message.accountKeys, vault = t.vault
      if (!p.transaction.message.instructions.some((i) => i.programId === SPP)) return false                    // a Privacy Rings payout
      if (!keys.some((k) => k.pubkey === vault && k.signer)) return false                                       // signed by the vault
      const i = keys.findIndex((k) => k.pubkey === launchWallet); if (i < 0 || p.meta.postBalances[i] <= p.meta.preBalances[i]) return false   // paid to the launch wallet
      if (!transfers(d).some((x) => mine.has(x.source) && x.destination === vault)) return false               // the vault was funded from the account
      const [fv, fl] = await Promise.all([firstSig(vault), firstSig(launchWallet)])
      return fv === t.depositSig && fl === t.payoutSig
    }
  } catch {}
  return false
}
