// PnL cards, read from Solana (dzz keeps no trade log of its own).
//   GET /api/pnl?mint=<CA>&wallets=a,b      one coin: invested (SOL paid on buys), sold (SOL back on sells), what is still held and
//                                           what it is worth now, from every transaction on the wallets' token accounts for the coin
//   GET /api/pnl?days=1|7|30|0&wallets=a,b  realized PnL over a period, average cost per coin, from each wallet's own history
//                                           (cached per wallet in the store as pnl/w/<wallet>.json and read further back on each call;
//                                           `reading: true` means call again for more)
// A trade is a transaction that changes the wallet's balance of exactly one coin and moves SOL (plain or wrapped) the other way.
// Network fees, priority fees, tips and token-account rent are part of what a trade cost or paid, as they are in the wallet.
// A balance change with almost no SOL moving is a transfer: it moves tokens (and their cost) but is not a trade.
import { put, getJson } from './_store.js'
import { ed25519 } from '@noble/curves/ed25519'
import crypto from 'node:crypto'

const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb', ATA = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', WSOL = 'So11111111111111111111111111111111111111112'
const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const enc58 = (b) => { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const x of b) { if (x) break; s = '1' + s } return s }
const dec58 = (s) => { let n = 0n; for (const c of s) n = n * 58n + BigInt(A58.indexOf(c)); const o = Buffer.alloc(32); for (let i = 31; i >= 0; i--) { o[i] = Number(n & 255n); n >>= 8n } return o }
const onCurve = (b) => { try { ed25519.ExtendedPoint.fromHex(b); return true } catch { return false } }
function pda(seeds, program) {
  for (let bump = 255; bump >= 0; bump--) {
    const h = crypto.createHash('sha256'); for (const s of seeds) h.update(s); h.update(Buffer.from([bump])).update(dec58(program)).update('ProgramDerivedAddress')
    const d = h.digest(); if (!onCurve(d)) return d
  }
  throw new Error('no address')
}
const isAddr = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || '')
const sleep = (ms) => new Promise((f) => setTimeout(f, ms))
const TXOPT = { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }
const DUST = 1_000_000n            // under 0.001 SOL moving with the tokens: a transfer, not a trade
const BUDGET = 40000; let stopAt = 0
const late = () => Date.now() > stopAt

// full-history nodes, used in turn so no single one's rate limit sets the pace
const NODES = () => [process.env.HELIUS_KEY, process.env.HELIUS_KEY2].filter(Boolean).map((k) => `https://mainnet.helius-rpc.com/?api-key=${k}`).concat([process.env.RPC_URL, 'https://api.mainnet-beta.solana.com'].filter(Boolean))
let turn = 0
async function rpc(method, params, tries = 6) {
  const nodes = NODES()
  for (let i = 0; i < tries; i++) {
    const url = nodes[turn++ % nodes.length]
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) })
      if (r.status === 429 || r.status >= 500) { await sleep(250 * (i + 1)); continue }
      const j = await r.json()
      if (!j.error && j.result !== null && j.result !== undefined) return j.result
      if (j.error) { if (!/429|rate|limit|timeout|unavailable/i.test(JSON.stringify(j.error)) && method === 'getTokenAccountBalance') return null; await sleep(300 * (i + 1)) }
    } catch { await sleep(200) }
  }
  return null
}
// n at a time, stops starting new ones when the time is up
async function pool(list, n, fn) {
  const out = new Array(list.length); let k = 0
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (k < list.length && !late()) { const i = k++; out[i] = await fn(list[i], i) } }))
  return out
}
const keysOf = (tx) => [...tx.transaction.message.accountKeys, ...(tx.meta.loadedAddresses?.writable || []), ...(tx.meta.loadedAddresses?.readonly || [])]
// what one transaction did to these wallets: SOL (plain + wrapped, lamports) and each coin's raw balance
function deltas(tx, wallets) {
  const keys = keysOf(tx), sol = new Map(), tok = new Map()
  for (const w of wallets) { const i = keys.indexOf(w); if (i >= 0) sol.set(w, BigInt(tx.meta.postBalances[i]) - BigInt(tx.meta.preBalances[i])) }
  const add = (list, sign) => { for (const t of list || []) { if (!wallets.includes(t.owner)) continue; const v = BigInt(t.uiTokenAmount.amount || 0) * sign
    if (t.mint === WSOL) sol.set(t.owner, (sol.get(t.owner) || 0n) + v)
    else { const m = tok.get(t.mint) || new Map(); m.set(t.owner, (m.get(t.owner) || 0n) + v); tok.set(t.mint, m) } } }
  add(tx.meta.postTokenBalances, 1n); add(tx.meta.preTokenBalances, -1n)
  for (const [mint, m] of tok) { for (const [w, v] of m) if (!v) m.delete(w); if (!m.size) tok.delete(mint) }
  return { sol, tok }
}

// ---- coin facts and prices (Jupiter first, DexScreener second)
async function coinFacts(mint) {
  const out = { mint, name: '', symbol: '', image: '', decimals: null, usd: 0, program: '' }
  try {
    const j = await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + mint, { signal: AbortSignal.timeout(6000) })).json()
    const t = (Array.isArray(j) ? j : []).find((x) => x.id === mint)
    if (t) Object.assign(out, { name: t.name || '', symbol: t.symbol || '', image: t.icon || '', decimals: t.decimals ?? null, usd: +t.usdPrice || 0, program: t.tokenProgram || '' })
  } catch {}
  if (!out.usd) try {
    const j = await (await fetch('https://api.dexscreener.com/latest/dex/tokens/' + mint, { signal: AbortSignal.timeout(6000) })).json()
    const p = (j.pairs || []).filter((x) => x.chainId === 'solana' && x.baseToken?.address === mint).sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
    if (p) { out.usd = +p.priceUsd || 0; out.name ||= p.baseToken.name || ''; out.symbol ||= p.baseToken.symbol || ''; out.image ||= p.info?.imageUrl || '' }
  } catch {}
  if (!out.program || out.decimals == null) { const a = await rpc('getAccountInfo', [mint, { encoding: 'jsonParsed' }], 3); if (a?.value) { out.program = a.value.owner; out.decimals ??= a.value.data?.parsed?.info?.decimals ?? 0 } }
  return out
}
async function solUsd() {
  try { const j = await (await fetch('https://lite-api.jup.ag/price/v3?ids=' + WSOL, { signal: AbortSignal.timeout(6000) })).json(); return +j[WSOL]?.usdPrice || 0 } catch { return 0 }
}
async function pricesUsd(mints) {
  const out = {}
  for (let i = 0; i < mints.length; i += 50) try {
    const j = await (await fetch('https://lite-api.jup.ag/price/v3?ids=' + mints.slice(i, i + 50).join(','), { signal: AbortSignal.timeout(6000) })).json()
    for (const [k, v] of Object.entries(j || {})) out[k] = { usd: +v.usdPrice || 0, decimals: v.decimals }
  } catch {}
  return out
}


// ---- the book for one coin, trades applied in time order. Only tokens that were bought carry a cost; tokens that came in
// without a buy (a transfer from another wallet, an airdrop) are "free": selling them is left out of the figures, so a
// wallet that was sent a bag can't show its sale as profit. Selling uses the average cost of the bought tokens.
const newBook = (mint) => ({ mint, tok: 0n, cost: 0n, free: 0n, bought: 0n, sold: 0n, realized: 0n, buys: 0, sells: 0, n: 0, last: 0, first: 0, leftOut: false })
function apply(s, tok, sol, t, inside = true) {
  if (tok > 0n) {
    if (sol < -DUST) { s.tok += tok; s.cost += -sol; if (inside) { s.bought += -sol; s.buys++; s.n++; s.last = t; s.first ||= t } }
    else s.free += tok
    return
  }
  const out = -tok
  if (sol > DUST) {                                     // a sale: the bought tokens first, at their average cost
    const known = out < s.tok ? out : s.tok, part = known === s.tok ? s.cost : s.cost * known / s.tok, got = sol * known / out
    s.tok -= known; s.cost -= part; const rest = out - known
    if (rest > 0n) { s.free = s.free > rest ? s.free - rest : 0n; s.leftOut = true }
    if (inside && known > 0n) { s.sold += got; s.realized += got - part; s.sells++; s.n++; s.last = t; s.first ||= t }
  } else {                                              // sent away: free tokens first, then bought ones with their cost
    const fromFree = out < s.free ? out : s.free, rest = out - fromFree
    s.free -= fromFree
    if (rest > 0n && s.tok > 0n) { const k = rest < s.tok ? rest : s.tok, part = k === s.tok ? s.cost : s.cost * k / s.tok; s.tok -= k; s.cost -= part }
  }
}

// ---- one coin, from the wallets' token accounts for it
async function coinCard(mint, wallets) {
  const [facts, sUsd] = await Promise.all([coinFacts(mint), solUsd()])
  const programs = facts.program ? [facts.program] : [TOKEN, TOKEN22]
  const accts = wallets.flatMap((w) => programs.map((p) => ({ w, a: enc58(pda([dec58(w), dec58(p), dec58(mint)], ATA)) })))
  // every signature on those accounts, up to 3,000 per account
  const sigs = new Map()
  await pool(accts, 4, async ({ a }) => {
    let before
    for (let page = 0; page < 3 && !late(); page++) {
      const l = await rpc('getSignaturesForAddress', [a, { limit: 1000, ...(before ? { before } : {}) }]); if (!l?.length) break
      for (const s of l) if (!s.err) sigs.set(s.signature, s.slot || 0)
      if (l.length < 1000) break; before = l[l.length - 1].signature
    }
  })
  const list = [...sigs].sort((a, b) => a[1] - b[1]).map(([s]) => s).slice(-2500)       // oldest first
  const txs = await pool(list, 10, (s) => rpc('getTransaction', [s, TXOPT]))
  const s = newBook(mint); let missing = 0
  for (const tx of txs) {
    if (!tx) { missing++; continue }
    const d = deltas(tx, wallets), m = d.tok.get(mint); if (!m) continue
    let tok = 0n, sol = 0n; for (const [w, v] of m) { tok += v; sol += d.sol.get(w) || 0n }   // the wallets whose balance of the coin changed
    if (tok) apply(s, tok, sol, (tx.blockTime || 0) * 1000)
  }
  // held now: the accounts' balances; the position counts only bought tokens still held
  const bals = await pool(accts, 6, ({ a }) => rpc('getTokenAccountBalance', [a], 3))
  let held = 0n; for (const b of bals) if (b?.value?.amount) held += BigInt(b.value.amount)
  const counted = held < s.tok ? held : s.tok
  const dec = facts.decimals ?? bals.find((b) => b?.value)?.value.decimals ?? 6
  const priceSol = sUsd ? facts.usd / sUsd : 0                       // SOL per whole token
  const value = BigInt(Math.round(Number(counted) / 10 ** dec * priceSol * 1e9))
  return {
    kind: 'coin', mint, name: facts.name, symbol: facts.symbol, image: facts.image, decimals: dec,
    invested: String(s.bought), sold: String(s.sold), value: String(value), held: String(held), counted: String(counted), free: held > counted || s.leftOut,
    pnl: String(s.sold + value - s.bought), buys: s.buys, sells: s.sells, first: s.first, last: s.last, solUsd: sUsd, priceUsd: facts.usd,
    partial: late() || missing > 0 || list.length < sigs.size, at: Date.now(),
  }
}

// ---- a period: each wallet's own history, cached and read further back on every call
const MAX_TX = 20000                       // per wallet: older than this is not read
// Helius's parsed history: 100 transactions a request, each with every account's SOL and token balance changes
const HKEYS = () => [process.env.HELIUS_KEY, process.env.HELIUS_KEY2].filter(Boolean)
async function parsedPage(w, before) {
  const keys = HKEYS()
  for (let i = 0; i < 5 && !late(); i++) {
    try {
      const r = await fetch(`https://api.helius.xyz/v0/addresses/${w}/transactions?api-key=${keys[i % keys.length]}&limit=100${before ? '&before=' + before : ''}`, { signal: AbortSignal.timeout(15000) })
      if (r.status === 429 || r.status >= 500) { await sleep(400 * (i + 1)); continue }
      const j = await r.json(); if (Array.isArray(j)) return j
      await sleep(300)
    } catch { await sleep(300) }
  }
  return null
}
function fromParsed(tx, w) {
  if (tx.transactionError) return null
  let sol = 0n; const tok = new Map()
  for (const a of tx.accountData || []) {
    if (a.account === w) sol += BigInt(a.nativeBalanceChange || 0)
    for (const b of a.tokenBalanceChanges || []) {
      if (b.userAccount !== w) continue
      const v = BigInt(b.rawTokenAmount?.tokenAmount || 0)
      if (b.mint === WSOL) sol += v; else tok.set(b.mint, (tok.get(b.mint) || 0n) + v)
    }
  }
  for (const [m, v] of tok) if (!v) tok.delete(m)
  if (tok.size !== 1) return null                                           // no coin moved, or coin for coin
  const [mint, v] = [...tok][0]
  return [tx.timestamp || 0, tx.signature.slice(0, 16), mint, String(v), String(sol)]
}
async function walletTrades(w) {
  const name = `pnl/w/${w}.json`; let c = await getJson(name)
  if (!c || c.v !== 2) c = { v: 2, t: [], top: '', bot: '', end: false, n: 0 }
  let changed = false
  if (HKEYS().length) {
    // newer than the cache first (all of it, then added at once so `top` never skips anything)
    if (c.top) {
      const fresh = []; let before = '', hit = false
      while (!late() && !hit) {
        const l = await parsedPage(w, before); if (!l) break
        for (const tx of l) { if (tx.signature === c.top) { hit = true; break } fresh.push(tx) }
        if (l.length < 100) hit = true; before = l[l.length - 1]?.signature
        if (fresh.length > 3000) break
      }
      if (hit && fresh.length) { for (const tx of fresh) { const r = fromParsed(tx, w); if (r) c.t.push(r) } c.n += fresh.length; c.top = fresh[0].signature; changed = true }
    }
    // then further back
    while (!c.end && !late() && c.n < MAX_TX) {
      const l = await parsedPage(w, c.bot); if (!l) break
      if (!l.length) { c.end = true; changed = true; break }
      for (const tx of l) { const r = fromParsed(tx, w); if (r) c.t.push(r) }
      if (!c.top) c.top = l[0].signature
      c.bot = l[l.length - 1].signature; c.n += l.length; changed = true; if (l.length < 100) c.end = true
    }
  } else {
    // no Helius key: plain RPC, a transaction at a time
    const take = async (sigs) => {
      const ok = sigs.filter((s) => !s.err), txs = await pool(ok.map((s) => s.signature), 10, (s) => rpc('getTransaction', [s, TXOPT]))
      if (txs.length < ok.length || txs.some((t) => !t)) return false                     // all or nothing, never a gap
      for (const tx of txs) {
        const d = deltas(tx, [w]); if (d.tok.size !== 1) continue
        const [mint, m] = [...d.tok][0]
        c.t.push([(tx.blockTime || 0), tx.transaction.signatures[0].slice(0, 16), mint, String(m.get(w)), String(d.sol.get(w) || 0n)])
      }
      c.n += sigs.length; changed = true; return true
    }
    while (!c.end && !late() && c.n < MAX_TX) {
      const l = await rpc('getSignaturesForAddress', [w, { limit: 100, ...(c.bot ? { before: c.bot } : {}) }]); if (!l) break
      if (!l.length) { c.end = true; changed = true; break }
      if (!(await take(l))) break
      if (!c.top) c.top = l[0].signature
      c.bot = l[l.length - 1].signature; if (l.length < 100) c.end = true
    }
  }
  if (c.n >= MAX_TX) c.end = true
  if (changed) { c.t.sort((a, b) => a[0] - b[0]); try { await put(name, JSON.stringify(c)) } catch {} }
  return c
}

async function periodCard(days, wallets) {
  const caches = await Promise.all(wallets.map(walletTrades)), since = days ? Date.now() / 1000 - days * 86400 : 0
  // trades of all the wallets in time order; a coin moved between two of them in one transaction cancels out
  const bySig = new Map()
  for (const c of caches) for (const [t, sig, mint, tok, sol] of c.t) { const k = sig + mint, x = bySig.get(k) || { t, mint, tok: 0n, sol: 0n }; x.tok += BigInt(tok); x.sol += BigInt(sol); bySig.set(k, x) }
  const trades = [...bySig.values()].filter((x) => x.tok).sort((a, b) => a.t - b.t)
  const coins = new Map()
  for (const x of trades) { const s = coins.get(x.mint) || newBook(x.mint); coins.set(x.mint, s); apply(s, x.tok, x.sol, x.t * 1000, x.t >= since) }
  const top = [...coins.values()].filter((s) => s.n).sort((a, b) => (b.realized > a.realized ? 1 : b.realized < a.realized ? -1 : 0))
  const sum = (k) => top.reduce((v, s) => v + s[k], 0n)
  const reading = caches.some((c) => !c.end && (!c.t.length || c.t[0][0] > since))
  const oldest = Math.min(...caches.map((c) => c.t[0]?.[0] || Date.now() / 1000))
  return {
    kind: 'period', days, wallets: wallets.length, bought: String(sum('bought')), sold: String(sum('sold')), realized: String(sum('realized')),
    buys: top.reduce((v, s) => v + s.buys, 0), sells: top.reduce((v, s) => v + s.sells, 0),
    coins: top.slice(0, 40).map((s) => ({ mint: s.mint, bought: String(s.bought), sold: String(s.sold), realized: String(s.realized), trades: s.n, last: s.last, held: s.tok > 0n, leftOut: s.leftOut })),
    coinCount: top.length, wins: top.filter((s) => s.realized > 0n).length, losses: top.filter((s) => s.realized < 0n).length, leftOut: top.some((s) => s.leftOut),
    reading, from: oldest * 1000, read: caches.reduce((v, c) => v + c.n, 0), solUsd: await solUsd(), at: Date.now(),
  }
}

export default async function handler(req, res) {
  stopAt = Date.now() + BUDGET
  res.setHeader('cache-control', 'no-store')
  const wallets = [...new Set(String(req.query.wallets || '').split(',').map((s) => s.trim()).filter(isAddr))].slice(0, 8)
  if (!wallets.length) return res.status(400).json({ error: 'no wallets' })
  try {
    if (req.query.mint) {
      if (!isAddr(req.query.mint)) return res.status(400).json({ error: 'not a coin address' })
      return res.json(await coinCard(req.query.mint, wallets))
    }
    const days = [0, 1, 7, 30].includes(+req.query.days) ? +req.query.days : 7
    return res.json(await periodCard(days, wallets))
  } catch (e) { return res.status(500).json({ error: String(e.message || e).replace(/api-key=[^&\s"]+/g, 'api-key=…').slice(0, 160) }) }
}
