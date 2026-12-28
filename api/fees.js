// What every coin launched with dzz has generated in fees for its dev, and how much the dev has claimed. All read from Solana.
//   GET /api/fees → { coins: [{ mint, name, symbol, image, venue, dev, generated, claimed, waiting, note,
//                              born, spent, claims: [{ sig, at, n }] }], reading, histReading, at }   amounts in lamports, times in ms
// born is the launch transaction's own time and spent is what that transaction cost the dev wallet (fees, rent and the first buy).
// claims lists every claim with its time (see history and flows).
// Meteora keeps running totals on the coin's pool, so those are exact and need no history. Float coins are read from the coin's
// launch account and its fee vault (see floatRows). pump.fun keeps one fee vault per dev
// wallet, not per coin: its figures are the wallet's, read from every claim out of its vaults, a batch at a time, remembered
// in dzz's store. pump.fun now keeps new creator fees inside each coin's bonding curve and sweeps them into the vault in the same
// transaction as the claim, so a claim is read from pump.fun's own CollectCreatorFee event (the vault's net change misses the sweep),
// and fees not swept yet count as waiting.
import { put, getJson } from './_store.js'
import { PRIV_LIST, PRIV_SNAP, PRIV_HIST, profileOf } from './_private.js'
import { batching, batched, spent, calls } from './_batch.js'
import { waitUntil } from '@vercel/functions'
import { ed25519 } from '@noble/curves/ed25519'
import crypto from 'node:crypto'

const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', AMM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA', TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', ATA = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', WSOL = 'So11111111111111111111111111111111111111112'
// addresses by hand: @solana/web3.js crashes this function on start
const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const enc58 = (b) => { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const x of b) { if (x) break; s = '1' + s } return s }
const dec58 = (s) => { let n = 0n; for (const c of s) n = n * 58n + BigInt(A58.indexOf(c)); const o = Buffer.alloc(32); for (let i = 31; i >= 0; i--) { o[i] = Number(n & 255n); n >>= 8n } return o }
const onCurve = (b) => { try { ed25519.ExtendedPoint.fromHex(b); return true } catch { return false } }
export function pda(seeds, program) {
  for (let bump = 255; bump >= 0; bump--) {
    const h = crypto.createHash('sha256'); for (const s of seeds) h.update(s); h.update(Buffer.from([bump])).update(dec58(program)).update('ProgramDerivedAddress')
    const d = h.digest(); if (!onCurve(d)) return d
  }
  throw new Error('no address')
}
// publicnode only keeps recent history, so anything that reads the past has to ask a full node first or it undercounts
const RPCS = [process.env.RPC_URL, 'https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'].filter(Boolean), HISTORY = [process.env.RPC_URL, 'https://api.mainnet-beta.solana.com', 'https://solana-mainnet.gateway.tatum.io'].filter(Boolean), PER_RUN = +process.env.FEES_PER_RUN || 120
const sleep = (ms) => new Promise((f) => setTimeout(f, ms))
const BUDGET = +process.env.FEES_BUDGET || 28000; let stopAt = Date.now() + BUDGET   // stop reading in time to save progress and answer

// a null answer counts as a miss: public RPCs drop old transactions, so the next one may still have it
// force: read even past the run's time budget (account reads are quick, and without them every coin would read as missing)
async function rpc(method, params, rounds = 3, force = false) {
  if (batching()) { for (let i = 0; i < 2 && (force || Date.now() < stopAt); i++) { const r = await batched(method, params); if (r != null) return r } return null }
  for (let round = 0; round < rounds && (force || Date.now() < stopAt); round++) {
    for (const url of /^get(Signatures|Transaction)/.test(method) ? HISTORY : RPCS) {
      try { const r = await (await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(5000) })).json(); if (!r.error && r.result != null) return r.result } catch {}
    }
    await sleep(500 * (round + 1))
  }
  return null
}
const load = (name) => getJson(name)
const save = async (name, v) => { try { await put(name, JSON.stringify(v)) } catch {} }
const u64 = (d, o) => Number(d.readBigUInt64LE(o))
// pump.fun's CollectCreatorFeeEvent: 8-byte tag, timestamp, creator, creator_fee (lamports actually paid to the creator)
const CLAIM_EVT = '7a027f010ebf0caf'
function claimEvents(tx, dev) {
  let n = 0, seen = false; const tok = []
  for (const l of tx.meta.logMessages || []) {
    if (!l.startsWith('Program data: ')) continue
    const b = Buffer.from(l.slice(14), 'base64')
    if (b.length < 56 || b.subarray(0, 8).toString('hex') !== CLAIM_EVT || enc58(b.subarray(16, 48)) !== dev) continue
    seen = true
    // newer events name the token paid out (quote_mint, bytes 56-88): a coin paired with another token (XBOX/CONSOLE,
    // Bastion/GTA6) claims in that token's own units, kept apart and valued in SOL at today's price, never read as lamports
    const q = b.length >= 88 ? enc58(b.subarray(56, 88)) : WSOL
    if (q === WSOL || q === '11111111111111111111111111111111') n += u64(b, 48); else tok.push([q, u64(b, 48)])
  }
  return seen ? { sol: n, tok } : null
}

// a Meteora curve pool: total_trading_quote_fee is everything the dev side ever earned, the two fee fields are what's still unclaimed
export function poolFees(d) {
  const generated = u64(d, 336), waiting = u64(d, 272) + u64(d, 360)
  return { generated, waiting, claimed: generated - waiting, dev: enc58(d.subarray(104, 136)), config: enc58(d.subarray(72, 104)), vault: enc58(d.subarray(200, 232)), graduated: d[305] === 1 }
}

// an RPC reads at most 100 accounts a call: past that the whole call fails (113 private pools read as "could not read", 2026-12-14)
async function manyAccounts(keys) {
  const out = []
  for (let i = 0; i < keys.length; i += 100) { const r = (await rpc('getMultipleAccounts', [keys.slice(i, i + 100), { encoding: 'base64' }], 3, true))?.value; if (!r) out.failed = true; out.push(...(r || keys.slice(i, i + 100).map(() => null))) }
  return out
}
async function meteoraRows(coins) {
  const accs = await manyAccounts(coins.map((c) => c.pool))
  const rows = coins.map((c, i) => (accs[i] ? { c, ...poolFees(Buffer.from(accs[i].data[0], 'base64')) } : { c, missing: true }))
  const cfgKeys = [...new Set(rows.filter((r) => r.config).map((r) => r.config))]
  const cfgs = await manyAccounts(cfgKeys), quote = new Map(cfgKeys.map((k, i) => [k, cfgs[i] ? enc58(Buffer.from(cfgs[i].data[0], 'base64').subarray(8, 40)) : null]))
  // a coin paired with another token earns its fees in that token: shown in SOL at today's price, with the raw amounts kept
  const others = [...new Set([...quote.values()].filter((q) => q && q !== WSOL))], rate = await rates(others)
  return rows.map((r) => {
    if (r.missing) return { ...base(r.c), note: 'could not read this pool' }
    if (!quote.get(r.config)) return { ...base(r.c), note: 'could not read this pool’s pair' }   // unknown is not "another token": the row keeps its last good figures
    const q = quote.get(r.config), sol = q === WSOL, grad = r.graduated ? 'graduated: fees from the locked pool aren’t counted' : ''
    if (sol) return { ...base(r.c), dev: r.dev, pool: r.c.pool, vault: r.vault, generated: r.generated, claimed: r.claimed, waiting: r.waiting, note: grad }
    const k = rate[q], conv = (n) => (k ? Math.round(n * k.perUnit) : null)
    return { ...base(r.c), dev: r.dev, pool: r.c.pool, vault: r.vault, quote: q, raw: { generated: r.generated, claimed: r.claimed, waiting: r.waiting, decimals: k?.decimals ?? null }, generated: conv(r.generated), claimed: conv(r.claimed), waiting: conv(r.waiting), converted: !!k, note: k ? ['fees are in its paired token, shown in SOL at today’s price', grad].filter(Boolean).join('; ') : 'fees are in its paired token, not SOL' }
  })
}
// a Float coin (Raydium LaunchLab through Float's program): the coin's fees wait in LaunchLab's creator fee vault until anyone
// sweeps them into Float's split, then the creator's part waits on the launch account (dev_owed) until it is paid out. Float keeps
// no total of what it paid the creator, so generated is worked out from everything swept so far, and claimed is the rest.
const FLOAT = '3KguFi7YYzLgttG46fRism16CfcuNCkDh6U7td9JTqxX', LAUNCHLAB = 'LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj'
async function floatRows(all) {
  const out = []; for (let i = 0; i < all.length; i += 45) out.push(...(await floatChunk(all.slice(i, i + 45)))); return out   // an RPC reads 100 accounts a call
}
async function floatChunk(coins) {
  const cfgKey = enc58(pda([Buffer.from('config')], FLOAT)), keys = coins.map((c) => enc58(pda([Buffer.from('launch'), dec58(c.mint)], FLOAT)))
  const accs = (await rpc('getMultipleAccounts', [[cfgKey, ...keys], { encoding: 'base64' }]))?.value || []
  const cfg = accs[0] && Buffer.from(accs[0].data[0], 'base64'), holders = cfg ? cfg.readUInt16LE(72) : 1500, devBps = cfg ? cfg.readUInt16LE(74) : 500
  const share = (n) => Math.floor((n * devBps) / (holders + devBps))
  const rows = coins.map((c, i) => {
    const a = accs[i + 1]; if (!a) return { c, missing: true }
    const d = Buffer.from(a.data[0], 'base64'); if (d.length < 209) return { c, missing: true }
    const q = d.subarray(104, 136), vault = enc58(pda([pda([Buffer.from('coin'), dec58(c.mint)], FLOAT), q], LAUNCHLAB))
    return { c, dev: enc58(d.subarray(8, 40)), receiver: enc58(d.subarray(40, 72)), quote: enc58(q), pool: enc58(d.subarray(136, 168)), vault, swept: u64(d, 177), owed: u64(d, 201) }
  })
  const live = rows.filter((r) => !r.missing)
  const more = live.length ? (await rpc('getMultipleAccounts', [live.flatMap((r) => [r.pool, r.vault]), { encoding: 'base64' }]))?.value || [] : []
  live.forEach((r, i) => {
    const pool = more[2 * i] && Buffer.from(more[2 * i].data[0], 'base64'), v = more[2 * i + 1] && Buffer.from(more[2 * i + 1].data[0], 'base64')
    r.graduated = !!pool && pool[17] !== 0
    const pending = !r.graduated && v && v.length >= 72 ? share(u64(v, 64)) : 0
    r.waiting = r.owed + Math.max(0, pending - 1); r.generated = Math.max(share(r.swept) + pending, r.waiting); r.claimed = r.generated - r.waiting
  })
  const rate = await rates([...new Set(live.map((r) => r.quote).filter((q) => q !== WSOL))])
  return rows.map((r) => {
    if (r.missing) return { ...base(r.c), note: 'could not read this coin on Float' }
    const grad = r.graduated ? 'graduated: fees from the pool aren’t counted' : ''
    if (r.quote === WSOL) return { ...base(r.c), dev: r.dev, receiver: r.receiver, generated: r.generated, claimed: r.claimed, waiting: r.waiting, note: grad }
    const k = rate[r.quote], conv = (n) => (k ? Math.round(n * k.perUnit) : null)
    return { ...base(r.c), dev: r.dev, receiver: r.receiver, quote: r.quote, raw: { generated: r.generated, claimed: r.claimed, waiting: r.waiting, decimals: k?.decimals ?? null }, generated: conv(r.generated), claimed: conv(r.claimed), waiting: conv(r.waiting), converted: !!k, note: k ? ['fees are in its paired token, shown in SOL at today’s price', grad].filter(Boolean).join('; ') : 'fees are in its paired token, not SOL' }
  })
}
// a paired token's worth in lamports per base unit, at today's price
// the last good rate per paired token (fees/rates.json): a price call that fails or times out falls back to it, so a paired coin's
// fees and claims never drop out of the totals and the PnL calendar for one bad refresh
const RATES = 'fees/rates.json'; let rateCache = null
async function rates(others) {
  const rate = {}; if (!others.length) return rate
  rateCache ||= load(RATES).then((r) => r || {}).catch(() => ({}))
  const cache = await rateCache
  try {
    const mints = (await rpc('getMultipleAccounts', [others, { encoding: 'base64' }]))?.value || []
    const px = await prices([WSOL, ...others])
    others.forEach((q, i) => { const d = mints[i] && Buffer.from(mints[i].data[0], 'base64')[44], usd = px[q], solUsd = px[WSOL]; if (d != null && usd && solUsd) rate[q] = { decimals: d, perUnit: (usd / solUsd) * 1e9 / 10 ** d } })
  } catch {}
  let fresh = false
  for (const q of others) { if (rate[q]) { cache[q] = { ...rate[q], at: Date.now() }; fresh = true } else if (cache[q]) rate[q] = { decimals: cache[q].decimals, perUnit: cache[q].perUnit, cached: true } }
  if (fresh) save(RATES, cache)
  return rate
}
// USD prices: Jupiter first, DexScreener for anything it didn't answer (a slow or refused call must not value fees at 0)
async function prices(ids) {
  const out = {}
  try { const j = await (await fetch('https://lite-api.jup.ag/price/v3?ids=' + ids.join(','), { signal: AbortSignal.timeout(8000) })).json(); for (const id of ids) if (j[id]?.usdPrice) out[id] = j[id].usdPrice } catch {}
  const miss = ids.filter((id) => !out[id])
  if (miss.length) try {
    const pairs = await (await fetch('https://api.dexscreener.com/tokens/v1/solana/' + miss.join(','), { signal: AbortSignal.timeout(8000) })).json()
    for (const p of pairs || []) { const id = p.baseToken?.address, liq = p.liquidity?.usd || 0; if (miss.includes(id) && +p.priceUsd && liq > (out['_' + id] || 0)) { out[id] = +p.priceUsd; out['_' + id] = liq } }
    if (!out[WSOL] && miss.includes(WSOL)) out[WSOL] = 0
  } catch {}
  return out
}
const base = (c) => ({ mint: c.mint, name: c.name, symbol: c.symbol, image: c.image, venue: c.venue || 'pump', at: c.at })

// every movement through a fee vault, kept by signature: money in is fees, money out is a claim, whoever made it. A stale read can
// only repeat work, because a signature is never counted twice
async function flows(address, isToken, dev) {
  const file = `fees/c-${address}.json`, s = (await load(file)) || { moves: {}, v: 3 }, times = {}; let before, todo = [], full = true
  // v3: claims (and empty moves, where v2 parked token claims) are read again once, so paired-token claims land in s.tok
  if ((s.v || 1) < 3) { for (const [sig, n] of Object.entries(s.moves)) if (n <= 0) delete s.moves[sig]; s.v = 3 }
  s.tok ??= {}
  for (let page = 0; page < 10; page++) {
    const sigs = await rpc('getSignaturesForAddress', [address, { limit: 1000, ...(before ? { before } : {}) }])
    if (!sigs) { full = false; break }
    for (const x of sigs) if (x.blockTime) times[x.signature] = x.blockTime
    todo.push(...sigs.filter((x) => !x.err && !(x.signature in s.moves))); if (sigs.length < 1000) break; before = sigs.at(-1).signature
  }
  let left = PER_RUN, changed = false, did = 0
  for (const x of todo) {
    if (!left-- || Date.now() > stopAt || spent()) break
    const tx = await rpc('getTransaction', [x.signature, { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]); if (!tx) { full = false; continue }
    const keys = [...tx.transaction.message.accountKeys, ...(tx.meta.loadedAddresses?.writable || []), ...(tx.meta.loadedAddresses?.readonly || [])], i = keys.indexOf(address)
    const held = (list) => Number((list || []).find((t) => t.accountIndex === i)?.uiTokenAmount.amount || 0)
    const ev = isToken ? null : claimEvents(tx, dev), paid = ev ? ev.sol : null
    if (ev?.tok.length) s.tok[x.signature] = ev.tok
    s.moves[x.signature] = paid != null ? -paid : i < 0 ? 0 : isToken ? held(tx.meta.postTokenBalances) - held(tx.meta.preTokenBalances) : tx.meta.postBalances[i] - tx.meta.preBalances[i]; changed = true; did++
    if (tx.blockTime) times[x.signature] = tx.blockTime
  }
  // when each claim happened: the signature list carries the time, so claims read before this was kept get theirs here too
  s.when ??= {}
  for (const [sig, n] of Object.entries(s.moves)) if ((n < 0 || s.tok[sig]) && !s.when[sig] && times[sig]) { s.when[sig] = times[sig]; changed = true }
  if (changed) await save(file, s)
  const v = Object.values(s.moves)
  return { out: v.filter((n) => n < 0).reduce((a, n) => a - n, 0), read: v.length, done: full && did === todo.length, claims: Object.entries(s.moves).filter(([, n]) => n < 0).map(([sig, n]) => ({ sig, at: (s.when[sig] || 0) * 1000, n: -n })),
    tok: Object.entries(s.tok || {}).map(([sig, list]) => ({ sig, at: (s.when[sig] || 0) * 1000, list })) }
}

// fees still inside the dev's bonding curves: what a curve holds beyond its rent and its real SOL reserves
async function unswept(mints) {
  const keys = mints.map((m) => enc58(pda([Buffer.from('bonding-curve'), dec58(m)], PUMP)))
  const accs = await manyAccounts(keys), rents = {}
  let n = 0; if (accs.failed) return null
  for (const a of accs) {
    if (!a) continue
    const d = Buffer.from(a.data[0], 'base64'); if (d.length < 49) continue
    rents[d.length] ??= (await rpc('getMinimumBalanceForRentExemption', [d.length])) || a.lamports
    n += Math.max(0, a.lamports - rents[d.length] - u64(d, 32))
  }
  return n
}

async function vaults(dev, mints) {
  const key = dec58(dev), curve = enc58(pda([Buffer.from('creator-vault'), key], PUMP))
  const auth = pda([Buffer.from('creator_vault'), key], AMM), pool = enc58(pda([auth, dec58(TOKEN), dec58(WSOL)], ATA))
  const [bal, tok, rent, inCurves] = await Promise.all([rpc('getBalance', [curve]), rpc('getTokenAccountBalance', [pool]), rpc('getMinimumBalanceForRentExemption', [0]), unswept(mints)])
  const [a, b] = await Promise.all([flows(curve, false, dev), tok ? flows(pool, true, dev) : { out: 0, done: true, claims: [], tok: [] }])
  const bad = bal == null || inCurves == null   // a read that failed is never counted as 0: the row keeps its last good figures
  // claims paid in a paired token: valued in SOL at today's price (the same way Meteora and Float pairs are shown)
  const rate = await rates([...new Set(a.tok.flatMap((c) => c.list.map(([q]) => q)))])
  const tokClaims = a.tok.map((c) => ({ sig: c.sig, at: c.at, n: c.list.reduce((s, [q, n]) => s + (rate[q] ? Math.round(n * rate[q].perUnit) : 0), 0), paired: c.list.map(([q, n]) => ({ quote: q, raw: n, decimals: rate[q]?.decimals ?? null })) }))
  const waiting = Math.max(0, (bal?.value || 0) - (rent || 0)) + Number(tok?.value?.amount || 0) + inCurves, claimed = a.out + b.out + tokClaims.reduce((s, c) => s + c.n, 0)
  const by = {}; for (const c of [...a.claims, ...b.claims, ...tokClaims]) by[c.sig] = by[c.sig] ? { ...by[c.sig], n: by[c.sig].n + c.n, paired: by[c.sig].paired || c.paired } : c   // one transaction can empty both vaults
  return { bad, generated: claimed + waiting, claimed, waiting, done: a.done && b.done, claims: Object.values(by).sort((x, y) => y.at - x.at) }
}

async function pumpRows(coins) {
  const rows = []; let reading = false
  const devs = (await load('fees/devs.json')) || {}, seen = {}; let changed = false
  if (batching()) {   // side by side, so the reads travel together (api/_batch.js)
    await Promise.all(coins.map(async (c) => { if (devs[c.mint]) return; if (c.dev) devs[c.mint] = c.dev; else { const tx = await rpc('getTransaction', [c.sig, { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]); if (tx) devs[c.mint] = tx.transaction.message.accountKeys[0] }; changed ||= !!devs[c.mint] }))
    await Promise.all([...new Set(coins.map((c) => devs[c.mint]).filter(Boolean))].map(async (dev) => { seen[dev] = await vaults(dev, coins.filter((x) => (devs[x.mint] || x.dev) === dev).map((x) => x.mint)) }))
  }
  for (const c of coins) {
    if (!devs[c.mint] && c.dev) { devs[c.mint] = c.dev; changed = true }
    if (!devs[c.mint]) { const tx = await rpc('getTransaction', [c.sig, { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]); if (tx) { devs[c.mint] = tx.transaction.message.accountKeys[0]; changed = true } }
    const dev = devs[c.mint]; if (!dev) { rows.push({ ...base(c), note: 'could not read the launch' }); reading = true; continue }
    const v = (seen[dev] ??= await vaults(dev, coins.filter((x) => (devs[x.mint] || x.dev) === dev).map((x) => x.mint))); if (!v.done || v.bad) reading = true
    if (v.bad) { rows.push({ ...base(c), dev, note: 'could not read this wallet’s fees right now' }); continue }
    rows.push({ ...base(c), dev, generated: v.generated, claimed: v.claimed, waiting: v.waiting, claims: v.claims, reading: !v.done, note: 'pump.fun keeps fees per wallet, so this covers everything this dev wallet launched' })
  }
  if (changed) await save('fees/devs.json', devs)
  return { rows, reading }
}

// When things happened. Two facts per coin that the running totals don't hold, kept in one file so they are read from Solana once:
//   launch[mint] = [lamports the launch transaction cost the dev wallet, its block time]
//   pools[pool]  = { at: the pool's claimed figure when its claims last added up to it, next / n / want: when to look again if not,
//                    tx: { signature: [block time, amount in the pool's quote token] } }      (Meteora; pump.fun claims come from flows)
// A pool is read again only when its claimed figure moves. A claim is a dev-wallet transaction that runs Meteora's
// ClaimCreatorTradingFee on this pool; what it paid is how far the pool's quote vault dropped in it.
const HIST_PUBLIC = 'fees/claims.json', TXOPT = { encoding: 'json', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }
const keysOf = (tx) => [...tx.transaction.message.accountKeys, ...(tx.meta.loadedAddresses?.writable || []), ...(tx.meta.loadedAddresses?.readonly || [])]
// what a transaction paid out of a Meteora pool's quote vault in a creator fee claim (0 if it is not one)
function claimPaid(tx, pool, vault) {
  const keys = keysOf(tx), i = keys.indexOf(vault), held = (list) => Number((list || []).find((t) => t.accountIndex === i)?.uiTokenAmount.amount || 0)
  return i >= 0 && keys.includes(pool) && (tx.meta.logMessages || []).some((l) => l.includes('Instruction: ClaimCreatorTradingFee')) ? held(tx.meta.preTokenBalances) - held(tx.meta.postTokenBalances) : 0
}
// right after a claim the page sends its transaction ids: the Meteora claims in them are written into the claim history at once,
// instead of waiting for the next scan of each dev wallet's history. Read from the chain, so a made-up id adds nothing.
async function logClaims(sigs) {
  const [pub, prv] = await Promise.all([load('launched.json'), load(PRIV_LIST)]), where = new Map()
  for (const c of pub?.coins || []) if (c.pool) where.set(c.pool, HIST_PUBLIC)
  for (const c of prv?.coins || []) if (c.pool) where.set(c.pool, PRIV_HIST)
  // a claim sent a second ago may not be indexed yet: keep asking for up to ~8 s before calling it missing
  const txs = await Promise.all(sigs.map((s) => rpc('getTransaction', [s, TXOPT], 6))), hs = {}, vaults = {}; let n = 0
  const seen = { read: txs.filter(Boolean).length, claims: 0, pools: 0 }
  for (let k = 0; k < sigs.length; k++) {
    const tx = txs[k]; if (!tx || tx.meta.err || !(tx.meta.logMessages || []).some((l) => l.includes('Instruction: ClaimCreatorTradingFee'))) continue
    seen.claims++
    for (const pool of new Set(keysOf(tx))) {
      const H = where.get(pool); if (!H) continue
      seen.pools++
      if (!(pool in vaults)) { const a = await rpc('getAccountInfo', [pool, { encoding: 'base64' }]); vaults[pool] = a?.value ? poolFees(Buffer.from(a.value.data[0], 'base64')).vault : null }
      const paid = vaults[pool] ? claimPaid(tx, pool, vaults[pool]) : 0; if (!(paid > 0)) continue
      const h = (hs[H] ||= (await load(H)) || {}); h.pools ??= {}; const p = (h.pools[pool] ??= { at: 0, tx: {} })
      p.tx[sigs[k]] = [tx.blockTime || Math.floor(Date.now() / 1000), paid]; n++
    }
  }
  for (const [H, h] of Object.entries(hs)) await save(H, h)
  return { n, ...seen, known: where.size }
}
async function history(coins, rows, HIST = HIST_PUBLIC) {
  const h = (await load(HIST)) || {}; h.pools ??= {}; h.launch ??= {}; h.miss ??= {}; h.sold ??= {}
  const byMint = new Map(coins.map((c) => [c.mint, c])), late = () => Date.now() > stopAt - 1500 || spent()
  let changed = false, reading = false, left = +process.env.FEES_READS || (process.env.RPC_URL ? 240 : 60)
  // several coins at a time: each read is ~0.5 s, so one at a time ran out of time before reaching the dev trades
  const batches = async (list, fn, n = 8) => { for (let k = 0; k < list.length; k += n) { if (late()) { reading = true; return } await Promise.all(list.slice(k, k + n).map(fn)) } }
  // launch[mint] = [cost, time, the dev's token account]; older entries without the account are read once more
  const todo = rows.filter((r) => { const c = byMint.get(r.mint), have = h.launch[r.mint]; return c?.sig && !(have && (have.length >= 3 || (have[0] == null && Date.now() - (have[1] || 0) < 864e5))) })
  await batches(todo, async (r) => {
    if (!left || late()) { reading = true; return }
    left--
    const c = byMint.get(r.mint), tx = await rpc('getTransaction', [c.sig, TXOPT])
    if (!tx) { if (late()) { reading = true; return } changed = true; if ((h.miss[r.mint] = (h.miss[r.mint] || 0) + 1) < 6) reading = true; else { h.launch[r.mint] = [null, Date.now()]; delete h.miss[r.mint] } return }
    const keys = keysOf(tx), dev = r.dev || c.dev, i = Math.max(0, keys.indexOf(dev))
    // the dev's token account for the coin: from the launch's own dev buy, else the associated account it would get later
    const tb = (tx.meta.postTokenBalances || []).find((t) => t.mint === r.mint && t.owner === dev), prog = (tx.meta.postTokenBalances || []).find((t) => t.mint === r.mint)?.programId
    let acct = tb ? keys[tb.accountIndex] : ''; if (!acct && prog) try { acct = enc58(pda([dec58(dev), dec58(prog), dec58(r.mint)], ATA)) } catch {}
    h.launch[r.mint] = [tx.meta.preBalances[i] - tx.meta.postBalances[i], tx.blockTime || 0, acct]; delete h.miss[r.mint]; changed = true
  })
  // claims, newest coins first. A claim is signed by the dev and touches the pool, so it is in both histories: only the transactions
  // the two share are read. A pool is finished only when its claims add up to the pool's own claimed figure; until then it is
  // tried again, a little later each time (never given up: a claim that is on Solana has to show in the history).
  const paidIn = (p) => Object.values(p.tx).reduce((a, v) => a + (v ? v[1] : 0), 0)
  const open = rows.filter((r) => {
    if (!r.pool || !r.vault || !r.dev) return false
    const target = r.raw ? r.raw.claimed : r.claimed, p = (h.pools[r.pool] ??= { at: 0, tx: {} })
    if (target == null || paidIn(p) >= target) { if (p.at !== target || p.next) { p.at = target; delete p.n; delete p.next; changed = true } return false }
    if (p.v !== 2) { p.v = 2; p.n = 0; delete p.next; p.tx = Object.fromEntries(Object.entries(p.tx).filter(([, v]) => v)) }   // tried before the empty-history fix: start again
    return !(p.next > Date.now() && p.want === target)
  }).sort((x, y) => (y.at || 0) - (x.at || 0))
  await batches(open, async (r) => {
    if (left < 2 || late()) { reading = true; return }
    left -= 2
    const target = r.raw ? r.raw.claimed : r.claimed, p = h.pools[r.pool], since = Math.floor(r.at / 1000) - 600
    // an empty list is a node without the history, never the truth: this pool has been claimed from
    const [ps, ds] = (await Promise.all([r.pool, r.dev].map((a) => rpc('getSignaturesForAddress', [a, { limit: 1000 }])))).map((l) => (l?.length ? l : null))
    if (!ps && !ds) { reading = true; return }
    const whole = (l) => l && (l.length < 1000 || (l.at(-1).blockTime || 0) < since); let list
    if (whole(ps) && whole(ds)) { const d = new Set(ds.map((x) => x.signature)); list = ps.filter((x) => d.has(x.signature)); if (p.n) list = [...list, ...ps.filter((x) => !d.has(x.signature))] } else if (whole(ps)) list = ps; else if (whole(ds)) list = ds
    else {   // a busy pool and a busy wallet: further back in the wallet's history
      list = [...(ds || [])]
      for (let page = 0; ds && page < 4 && left > 0 && !late(); page++) { left--; const more = await rpc('getSignaturesForAddress', [r.dev, { limit: 1000, before: list.at(-1).signature }]); if (!more?.length) break; list.push(...more); if (more.length < 1000 || (more.at(-1).blockTime || 0) < since) break }
      if (ps) { const oldest = ps.at(-1).blockTime || 0, q = new Set(ps.map((x) => x.signature)); list = list.filter((x) => (x.blockTime || 0) <= oldest || q.has(x.signature)) }
    }
    const todo = list.filter((x) => !x.err && !(x.signature in p.tx) && (x.blockTime || Infinity) >= since); let full = true
    for (let k = 0; k < todo.length && paidIn(p) < target; k += 24) {
      const chunk = todo.slice(k, k + 24); if (left < chunk.length || late()) { full = false; break }
      left -= chunk.length
      const txs = await Promise.all(chunk.map((x) => rpc('getTransaction', [x.signature, TXOPT])))
      chunk.forEach((x, j) => { const tx = txs[j]; if (!tx) { full = false; return } const paid = claimPaid(tx, r.pool, r.vault); p.tx[x.signature] = paid > 0 ? [tx.blockTime || x.blockTime || 0, paid] : 0; changed = true })
    }
    if (paidIn(p) >= target) { p.at = target; delete p.n; delete p.next; delete p.want }
    else { if (p.want !== target) p.n = 0; p.want = target; p.n = (p.n || 0) + 1; if (full || p.n > 3) p.next = Date.now() + Math.min(6 * 36e5, 15000 * 2 ** p.n); if (p.n < 6) reading = true }
    if (full) for (const k of Object.keys(p.tx)) if (!p.tx[k]) delete p.tx[k]
    delete p.upTo; changed = true
  }, 4)
  // the dev's own trades: the launch cost above includes the dev buy, so what the dev got back selling counts against it (and a
  // dev buy made after the launch counts as a cost). Read from the dev's own token account for the coin: every later transaction
  // that changes its balance is a dev buy or sell, and the SOL the dev wallet gained or paid in it (plain SOL or wrapped SOL left
  // in the dev's account) is added to sold. Checked every 10 min.
  const due = rows.filter((r) => { const acct = h.launch[r.mint]?.[2], s = (h.sold[r.mint] ??= { n: 0, upTo: '', chk: 0 }); return acct && byMint.get(r.mint) && Date.now() - s.chk >= 600000 }).sort((x, y) => h.sold[x.mint].chk - h.sold[y.mint].chk)
  await batches(due, async (r) => {
    const acct = h.launch[r.mint][2], c = byMint.get(r.mint), s = h.sold[r.mint]
    if (!left || late()) { reading = true; return }
    left--
    const sigs = await rpc('getSignaturesForAddress', [acct, { limit: 100, ...(s.upTo ? { until: s.upTo } : {}) }]); if (!sigs) { reading = true; return }
    const txs = sigs.filter((x) => !x.err && x.signature !== c.sig).reverse()
    if (txs.length > left) { reading = true; return }
    left -= txs.length
    const got = await Promise.all(txs.map((x) => rpc('getTransaction', [x.signature, TXOPT])))
    if (got.some((t) => !t)) { reading = true; return }                              // all or nothing: never count a trade twice
    let n = 0; const dev = r.dev || c.dev
    for (const tx of got) {
      const keys = keysOf(tx), i = keys.indexOf(dev), a = keys.indexOf(acct)
      const amt = (list, idx) => BigInt((list || []).find((t) => t.accountIndex === idx)?.uiTokenAmount.amount || 0)
      const wsol = (list) => (list || []).filter((t) => t.mint === WSOL && t.owner === dev).reduce((v, t) => v + Number(t.uiTokenAmount.amount || 0), 0)
      if (i >= 0 && a >= 0 && amt(tx.meta.postTokenBalances, a) !== amt(tx.meta.preTokenBalances, a))
        n += tx.meta.postBalances[i] - tx.meta.preBalances[i] + wsol(tx.meta.postTokenBalances) - wsol(tx.meta.preTokenBalances)
    }
    s.n += n; if (sigs[0]) s.upTo = sigs[0].signature; s.chk = Date.now(); changed = true
  })
  if (changed) await save(HIST, h)
  let frozen = false
  for (const r of rows) {
    const l = h.launch[r.mint]; if (l && l[0] != null) { r.spent = l[0]; if (l[1]) r.born = l[1] * 1000 }
    if (h.sold[r.mint]?.n) r.sold = h.sold[r.mint].n
    const p = r.pool && h.pools[r.pool]
    if (p) {
      const per = r.raw ? (r.raw.claimed && r.claimed ? r.claimed / r.raw.claimed : null) : 1   // a paired token's claims in SOL, at the same price as the totals
      // a paired token's claim keeps the SOL value it was first given (v[2]): its price near the claim, not today's
      r.claims = Object.entries(p.tx).filter(([, v]) => v).map(([sig, v]) => {
        let n = v[2] != null ? v[2] : per == null ? null : Math.round(v[1] * per)
        if (r.raw && v[2] == null && n != null) { v[2] = n; frozen = true }
        return { sig, at: v[0] * 1000, n, ...(r.raw ? { raw: v[1] } : {}) }
      }).sort((x, y) => y.at - x.at)
    }
    delete r.vault
  }
  if (frozen) await save(HIST, h)
  return reading
}

// One read of everything, saved as a snapshot. Requests answer from the snapshot at once (reading the chain on public RPC takes
// 30 s or more), and a stale snapshot is refreshed in the background after the answer has gone out.
const SNAP = 'fees/snapshot.json'
// one set of coins read the same way: fees by venue, then launch costs, dev trades and claims from history
// on Cloudflare the pump.fun wallets are read in a request of their own, so they never use up the calls the claim history needs
async function pumpApart(pump) {
  try { const r = await (await fetch('https://dzzx.pages.dev/api/fees?part=pump&t=' + Date.now(), { headers: { authorization: 'Bearer ' + process.env.STORE_KEY }, signal: AbortSignal.timeout(Math.max(4000, stopAt - Date.now())) })).json(); if (Array.isArray(r.rows)) return r } catch {}
  return { rows: pump.map((c) => ({ ...base(c), note: 'could not read this wallet’s fees right now' })), reading: true }
}
async function rowsOf(coins, hist) {
  const met = coins.filter((c) => c.venue === 'meteora' && c.pool), flo = coins.filter((c) => c.venue === 'float'), pump = coins.filter((c) => c.venue !== 'meteora' && c.venue !== 'float')
  const [m, f, p] = await Promise.all([met.length ? meteoraRows(met) : [], flo.length ? floatRows(flo).catch(() => flo.map((c) => ({ ...base(c), note: 'could not read this coin on Float' }))) : [], pump.length ? (batching() && hist === HIST_PUBLIC ? pumpApart(pump) : pumpRows(pump)) : { rows: [], reading: false }])
  const rows = [...m, ...f, ...p.rows]
  let histError
  const histReading = await history(coins, rows, hist).catch((e) => { histError = String(e?.message || e).slice(0, 200); for (const r of rows) delete r.vault; return true })
  return { rows: rows.sort((a, b) => b.at - a.at), reading: p.reading, histReading, histError }
}
async function readAll(budget, part = '') {
  // on Cloudflare the private launches are read in a request of their own (its own allowance of outside calls)
  if (batching() && !part) { const other = fetch('https://dzzx.pages.dev/api/fees?part=priv&t=' + Date.now(), { headers: { authorization: 'Bearer ' + process.env.STORE_KEY }, signal: AbortSignal.timeout(budget + 4000) }).then((r) => r.text()).catch(() => ''); const s = await readAll(budget, 'pub'); await other; return s }
  const end = Date.now() + budget; stopAt = end - 10000   // the last 10 s are kept for history (launch costs, dev trades, claims)
  const coins =(await load('launched.json'))?.coins || (await (await fetch('https://dzzx.pages.dev/api/launched')).json()).coins || []
  const pcoins = part === 'pub' ? [] : (await load(PRIV_LIST))?.coins || []
  const [pub, prv, prevPub, prevPrv] = await Promise.all([part === 'priv' ? { rows: [] } : rowsOf(coins, HIST_PUBLIC), pcoins.length ? rowsOf(pcoins, PRIV_HIST) : null, load(SNAP), load(PRIV_SNAP)])
  const keep = (rows, prev) => { const old = new Map((prev?.coins || []).map((r) => [r.mint, r])); return rows.map((r) => { const o = old.get(r.mint); return /^could not read/.test(r.note || '') && o && !/^could not read/.test(o.note || '') ? { ...o, stale: true } : r }) }
  pub.rows = keep(pub.rows, prevPub); if (prv) prv.rows = keep(prv.rows, prevPrv)
  const snap = part === 'priv' ? null : { coins: pub.rows, reading: pub.reading, histReading: pub.histReading, ...(pub.histError ? { histError: pub.histError } : {}), at: Date.now(), ...(batching() ? { calls: calls() } : {}) }
  if (snap) await save(SNAP, snap)
  // private launches: their own snapshot; each row keeps the account it counts for (never served in public)
  if (prv) { const own = new Map(pcoins.map((c) => [c.mint, c])); await save(PRIV_SNAP, { coins: prv.rows.map((r) => ({ ...r, profile: own.get(r.mint)?.profile, boardKey: own.get(r.mint)?.boardKey, private: true })), reading: prv.reading, histReading: prv.histReading, at: Date.now() }) }
  return snap
}
// with a session: the public rows plus that account's own private launches
async function withMine(req, snap) {
  if (!req.headers?.authorization) return null
  const me = await profileOf(req); if (!me) return null
  const p = await load(PRIV_SNAP), mine = (p?.coins || []).filter((r) => r.profile === me.id).map(({ profile, boardKey, ...r }) => r)
  return { ...snap, coins: [...mine, ...snap.coins].sort((a, b) => (b.at || 0) - (a.at || 0)), reading: snap.reading || !!p?.reading, histReading: snap.histReading || !!p?.histReading }
}

export default async function handler(req, res) {
  res.setHeader('access-control-allow-origin', '*')
  try {
    if (req.query?.part) { if (!process.env.STORE_KEY || req.headers.authorization !== 'Bearer ' + process.env.STORE_KEY) return res.status(404).json({ error: 'unknown' })
      if (req.query.part === 'pump') { stopAt = Date.now() + 14000; const coins = ((await load('launched.json'))?.coins || []).filter((c) => c.venue !== 'meteora' && c.venue !== 'float'); return res.status(200).json(await pumpRows(coins)) }
      await readAll(22000, 'priv'); return res.status(200).json({ ok: true, calls: calls() }) }
    const snap = await load(SNAP), age = snap ? Date.now() - snap.at : Infinity
    // ?fresh=1 right after a claim: read again now (at most every 8 s), so the page shows the claim at once
    res.setHeader('access-control-allow-headers', 'authorization')
    if (req.method === 'OPTIONS') return res.status(204).end()
    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
      const sigs = [...new Set((Array.isArray(b.sigs) ? b.sigs : []).filter((x) => /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(x)))].slice(0, 20)
      if (!sigs.length) return res.status(400).json({ error: 'send { sigs: [transaction ids] }' })
      stopAt = Date.now() + 25000   // the rpc helper stops at stopAt, which an earlier run on this instance may have left in the past
      res.setHeader('cache-control', 'no-store'); const r = await logClaims(sigs); return res.status(200).json({ ok: true, logged: r.n, read: r.read, claims: r.claims, pools: r.pools, known: r.known })
    }
    if (req.query?.fresh && age > 8000) { const s2 = await readAll(20000); res.setHeader('cache-control', 'no-store'); return res.status(200).json((await withMine(req, s2)) || s2) }
    if (!snap) { const s = await readAll(BUDGET); const m0 = await withMine(req, s); res.setHeader('cache-control', m0 ? 'private, no-store' : 'public, s-maxage=10'); return res.status(200).json(m0 || s) }
    // stale: one refresh at a time (busy marks one in flight), up to ~50 s after the answer
    if (age > (snap.reading || snap.histReading ? 15000 : 90000) && !(snap.busy && Date.now() - snap.busy < 65000)) {
      await save(SNAP, { ...snap, busy: Date.now() })
      waitUntil(readAll(+process.env.FEES_BG || (batching() ? 26000 : 48000)).catch(() => save(SNAP, { ...snap, busy: 0 })))
    }
    const { busy, ...out } = snap
    const mine = await withMine(req, out)
    if (mine) { res.setHeader('cache-control', 'private, no-store'); return res.status(200).json(mine) }
    res.setHeader('cache-control', 'public, s-maxage=10, stale-while-revalidate=60')
    return res.status(200).json(out)
  } catch (e) { return res.status(500).json({ error: String(e.message || e).slice(0, 200) }) }
}
