// Find the signed-in account's launches made from fresh wallets (private launches, dzz wallets), on any device, from the chain:
//   POST /api/mine (Bearer session) { since? (unix s) } -> { funded: [[address, funding]], scanned }        step 1: where the account's SOL went
//   POST /api/mine (Bearer session) { funded: [...] (up to 10) } -> { wallets: [{ wallet, trail }] }       step 2: launch wallets among them
//   POST /api/mine (Bearer session) { wallets: [{ wallet, trail }] (up to 8) } -> { found: [{ mint, signature, launchWallet, trail }] }   step 2
// It follows the money out of every wallet on the account: SOL sent to a wallet that is not on the account is either a private
// vault (it talks to Privacy Rings; its payouts are followed to the launch wallets) or a launch wallet funded directly. Every
// launch found is returned with its trail; the page registers it with POST /api/launched { private: true, trail }, which checks
// the trail again before counting it. Read-only: this route signs nothing and stores nothing.
import { profileOf } from './_private.js'
import { batching, batched } from './_batch.js'

const SPP = 'ring1GaLCuJnkUMVkX2JeZLTTX17wKsV4fZmPVzXANW', DBC = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN'
const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', FLOAT = '3KguFi7YYzLgttG46fRism16CfcuNCkDh6U7td9JTqxX'
const RPCS = [process.env.RPC_URL, process.env.HELIUS_KEY ? `https://mainnet.helius-rpc.com/?api-key=${process.env.HELIUS_KEY}` : null, 'https://api.mainnet-beta.solana.com'].filter(Boolean)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function rpc(method, params) {
  if (batching()) return (await batched(method, params)) ?? batched(method, params)
  for (let round = 0; round < 3; round++) {
    for (const u of RPCS) {
      try { const j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) })).json(); if (j.result !== undefined && !j.error) return j.result } catch {}
    }
    await sleep(300 * (round + 1))
  }
  return null
}
const ptx = (s) => rpc('getTransaction', [s, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }])
// run fn over items, n at a time
async function pool(items, n, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]) } })); return out }
const sigsOf = async (a, limit = 300) => ((await rpc('getSignaturesForAddress', [a, { limit }])) || []).filter((s) => !s.err)
const allIx = (t) => [...t.transaction.message.instructions, ...(t.meta.innerInstructions || []).flatMap((x) => x.instructions)]

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST' })
  const me = await profileOf(req); if (!me) return res.status(401).json({ error: 'sign in first' })
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const since = +b.since || Date.UTC(2026, 10, 21) / 1000, W = new Set(me.wallets), stopAt = Date.now() + 50000
  const launchesOf = async (L) => {
    const out = []
    for (const s of (await sigsOf(L, 200)).slice(0, 60)) {
      if (Date.now() > stopAt) break
      const t = await ptx(s.signature); if (!t || t.transaction.message.accountKeys[0].pubkey !== L) continue
      const logs = (t.meta.logMessages || []).join('\n')
      for (const ix of t.transaction.message.instructions) {
        let mint = null
        if (ix.programId === DBC && /InitializeVirtualPoolWith/.test(logs)) mint = ix.accounts?.[3]
        if (ix.programId === PUMP && /Instruction: Create/.test(logs)) mint = ix.accounts?.[0]
        if (ix.programId === FLOAT && ix.accounts?.length > 12) mint = ix.accounts?.[6]
        if (mint) out.push({ mint, signature: s.signature })
      }
    }
    return out
  }
  async function classify(entries, launchWallets) {
    // 2. each such wallet: a launch wallet (it created a coin) or a vault (Privacy Rings payouts to launch wallets)
    await pool(entries, 5, async ([d, fund]) => {
      if (Date.now() > stopAt) return
      const sigs = await sigsOf(d, 200)
      // the very first transaction of a fresh wallet funded from the account: if it is that funding, the wallet is the account's
      if (!sigs.length || sigs[sigs.length - 1].signature !== fund.sig) return
      let vault = false
      for (const s of sigs.slice(0, 50)) {
        if (Date.now() > stopAt) break
        const t = await ptx(s.signature); if (!t) continue
        if (!t.transaction.message.instructions.some((i) => i.programId === SPP)) continue
        vault = true
        const keys = t.transaction.message.accountKeys
        if (!keys.some((k) => k.pubkey === d && k.signer)) continue
        keys.forEach((k, i) => { if (k.pubkey !== d && k.pubkey !== SPP && !W.has(k.pubkey) && !k.signer && k.writable && t.meta.postBalances[i] > t.meta.preBalances[i] && !launchWallets.has(k.pubkey)) launchWallets.set(k.pubkey, { route: 'vault', vault: d, depositSig: fund.sig, payoutSig: s.signature }) })
      }
      if (!vault) launchWallets.set(d, { route: 'direct', fundSig: fund.sig })
    })
  }
  if (Array.isArray(b.wallets)) {
    const found = []
    await pool(b.wallets.slice(0, 8), 4, async ({ wallet: L, trail }) => {
      if (!L || !trail) return
      if (trail.route === 'vault') { const s = await sigsOf(L, 200); if (!s.length || s[s.length - 1].signature !== trail.payoutSig) return }
      for (const c of await launchesOf(L)) found.push({ ...c, launchWallet: L, trail })
    })
    return res.status(200).json({ found })
  }
  // step 2: which of the funded addresses are vaults or launch wallets
  if (Array.isArray(b.funded)) {
    const launchWallets = new Map()
    await classify(b.funded.slice(0, 10), launchWallets)
    return res.status(200).json({ wallets: [...launchWallets.entries()].map(([wallet, trail]) => ({ wallet, trail })) })
  }
  // 1. SOL sent from the account's wallets to wallets that are not on the account
  const sent = new Map(); let txRead = 0
  const recent = (await pool([...W], 8, async (w) => (await sigsOf(w)).filter((s) => (s.blockTime || 0) >= since).map((s) => s.signature))).flat()
  await pool([...new Set(recent)], 16, async (sig) => {
    if (Date.now() > stopAt) return; const t = await ptx(sig); txRead++; if (!t) return
    for (const ix of allIx(t)) if (ix.program === 'system' && ix.parsed?.type === 'transfer' && W.has(ix.parsed.info.source) && !W.has(ix.parsed.info.destination)) {
      const d = ix.parsed.info.destination; const cur = sent.get(d); if (!cur || (t.blockTime || 0) < cur.at) sent.set(d, { from: ix.parsed.info.source, sig, at: t.blockTime || 0 })
    }
  })
  return res.status(200).json({ funded: [...sent.entries()], scanned: { wallets: W.size, txRead, funded: sent.size, complete: Date.now() <= stopAt } })
}
