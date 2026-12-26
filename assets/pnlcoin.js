// What one coin made you: creator fees + everything your wallets sold it for − everything they paid (launch, dev buy, first block,
// Buy tasks, Sniper, hand trades). Used by the PnL card (assets/pnl.js).
//   trades = the coin's own trade list (Jupiter datapi /v1/txs/<mint>, 30 a page, older pages with offset + offsetTs). It is read
//            whole and your wallets are picked out here, so the list of your wallets is never sent anywhere together. A coin with
//            more than PAGES pages is asked wallet by wallet instead.
//   amounts = each of your transactions read from Solana: the SOL that really left or reached your wallets, network fees and tips in
//            it, summed over every wallet of yours in that transaction (one paying another's fee cancels out).
//   a coin paired with a token (hSOL, ZEC ...) (2026-12-26): its trades move that token, not SOL. The SOL comes from the wallet's own
//            swaps: what it paid for the pair token it bought with, and what it got for the pair token it was paid. Both are read
//            from the wallet's pair-token account, so swap costs count too. (Jupiter's own SOL value of such a trade was up to 60 %
//            off on $CIRE and hid most of a loss.) Pair token still held is valued at today's rate.
window.DzzCoinPnl = (() => {
  const API = 'https://datapi.jup.ag/v1/txs/', WSOL = 'So11111111111111111111111111111111111111112', PAGES = 40, wait = (ms) => new Promise((r) => setTimeout(r, ms))
  async function page(mint, q) {
    for (let i = 0; ; i++) {
      try { const r = await fetch(`${API}${mint}?limit=100${q}`, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('trades ' + r.status); return await r.json() } catch (e) { if (i >= 3) throw e; await wait(500 * 2 ** i) }
    }
  }
  async function pages(mint, who, max, each) {   // true once the oldest trade was reached
    let q = ''
    for (let i = 0; i < max; i++) {
      const j = await page(mint, (who ? '&traderAddress=' + who : '') + q), l = j?.txs || []; each(l)
      if (!j?.next || !l.length) return true
      q = `&offset=${j.next}&offsetTs=${encodeURIComponent(l[l.length - 1].timestamp)}`
    }
    return false
  }
  const rpcs = () => { let u = ''; try { u = st?.settings?.rpc || '' } catch {} return [...new Set([u && !/\/api\/h\/rpc/.test(u) ? u : '', 'https://solana-rpc.publicnode.com', '/api/h/rpc'].filter(Boolean))] }
  async function getTx(sig) {   // null from one RPC may only mean it does not keep old transactions: ask the next
    for (let n = 0; n < 4; n++) {
      for (const u of rpcs()) try {
        const j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: u.startsWith('/') ? 'old' : 1, method: 'getTransaction', params: [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }] }), signal: AbortSignal.timeout(12000) })).json()
        if (j?.result) return j.result
      } catch {}
      await wait(600 * (n + 1))
    }
    return null
  }
  // what one transaction did to your wallets: SOL (wrapped SOL included), this coin, and any other token
  function delta(tx, mint, own) {
    const m = tx.meta, keys = tx.transaction.message.accountKeys.map((k) => k.pubkey || k); let sol = 0, tok = 0; const other = {}
    keys.forEach((k, i) => { if (own.has(k)) sol += (m.postBalances[i] - m.preBalances[i]) / 1e9 })
    const add = (l, s) => { for (const b of l || []) if (own.has(b.owner)) { const v = s * +(b.uiTokenAmount?.uiAmountString || 0); if (b.mint === WSOL) sol += v; else if (b.mint === mint) tok += v; else other[b.mint] = (other[b.mint] || 0) + v } }
    add(m.preTokenBalances, -1); add(m.postTokenBalances, 1)
    return { sol, tok, other }
  }
  // ---- a paired coin: one wallet's pair-token account, oldest first -> the SOL behind its trades of this coin
  //   bought  pair token swapped in, with the SOL it cost       sale  paid by selling this coin       fee  claimed creator fees
  //   rest    everything else (another coin's sale, a transfer): never counted here
  function pairFlow(list, rate) {   // list: [{ sol, tok, pair, rest }]; -> { sol, fees, feePair }
    const q = { bought: 0, sale: 0, fee: 0, rest: 0 }; let cost = 0, sol = 0, fees = 0, feePair = 0, mine = false
    const near = (a, b) => b > 0 && a / (b * rate) > 0.4 && a / (b * rate) < 2.5
    for (const x of list) {
      if (Math.abs(x.tok) > 0) {   // this coin's own trade: its network fee, tip and account rent are in x.sol
        mine = true; sol += x.sol
        if (x.pair > 0) q.sale += x.pair
        else if (x.pair < 0) { let need = -x.pair; for (const k of ['bought', 'sale', 'fee', 'rest']) { const u = Math.min(need, q[k]); if (!(u > 0)) continue; if (k === 'bought') { const c = cost * u / q[k]; cost -= c; sol -= c } else sol -= u * rate; if (k === 'sale' || k === 'fee') { /* spent on this coin again at the going rate */ if (k === 'sale') sol += u * rate; else { fees += u * rate } } q[k] -= u; need -= u } if (need > 1e-9) sol -= need * rate }
        continue
      }
      if (x.pair > 0) { if (near(-x.sol, x.pair)) { q.bought += x.pair; cost -= x.sol } else if (x.rest) q.rest += x.pair; else { q.fee += x.pair; feePair += x.pair; if (mine || x.sol < 0) fees += x.sol } }
      else if (x.pair < 0) {
        const all = q.bought + q.sale + q.fee + q.rest, out = -x.pair, k = all > 0 ? Math.min(1, out / all) : 0, swap = near(x.sol, out)
        const per = swap && all > 0 ? x.sol / Math.max(out, 1e-12) : 0, c = cost * k
        if (swap) { sol += q.sale * k * per; fees += q.fee * k * per; if (mine) sol += q.bought * k * per - c }   // bought, not used, swapped back: only its cost stays
        else if (x.rest) { /* spent on another coin */ }
        cost -= c; for (const n in q) q[n] -= q[n] * k
      } else if (mine) sol += x.sol   // the emptied account closed: its rent comes back
    }
    return { sol: sol + q.sale * rate + (mine ? q.bought * rate - cost : 0), fees: fees + q.fee * rate, feePair }
  }
  async function pairRate(mint) { try { const j = await (await fetch(`https://lite-api.jup.ag/price/v3?ids=${mint},${WSOL}`, { signal: AbortSignal.timeout(8000) })).json(); return j[mint].usdPrice / j[WSOL].usdPrice } catch { return 0 } }
  async function sigsOf(acct, since) {
    for (let n = 0; n < 3; n++, await wait(500)) for (const u of rpcs()) try { const j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getSignaturesForAddress', params: [acct, { limit: 1000 }] }), signal: AbortSignal.timeout(12000) })).json(); if (Array.isArray(j?.result)) return j.result.filter((x) => !x.err && (!x.blockTime || x.blockTime >= since)).map((x) => x.signature) } catch {}
    return null
  }
  // -> { dev, tasks, spent, got, fees, feePair } from every wallet that traded, or null when something could not be read
  async function paired(c, x, txs, traders, devs, say) {
    const quote = c.quote || x.quote; if (!quote || quote === WSOL) return null
    const rate = await pairRate(quote); if (!(rate > 0)) return null
    const seen = new Map(txs), out = { dev: 0, tasks: 0, spent: 0, got: 0, fees: 0, feePair: 0 }
    let born = Infinity; for (const t of seen.values()) if (t.blockTime) born = Math.min(born, t.blockTime)
    const ws = [...traders]; let i = 0, n = 0, bad = false
    const lane = async () => {
      while (i < ws.length && !bad) {
        const w = ws[i++], who = new Set([w]), acc = new Set()
        const scan = (t) => { const keys = t.transaction.message.accountKeys.map((k) => k.pubkey || k); for (const b of [...(t.meta.preTokenBalances || []), ...(t.meta.postTokenBalances || [])]) if (b.owner === w && (b.mint === quote || b.mint === c.mint)) acc.add(keys[b.accountIndex]) }
        for (const t of seen.values()) scan(t)
        if (devs.has(w)) for (const k of (x.claims || []).slice(0, 5)) if (k.sig && !acc.size) { const t = await getTx(k.sig); if (t && !t.meta?.err) { seen.set(k.sig, t); scan(t) } }   // a closed account is found through a claim
        if (!acc.size) { const a = await ownAcct(w, quote); if (a) acc.add(a) }
        const ids = new Set(); for (const a of acc) { const l = await sigsOf(a, born - 1800); if (!l) { bad = true; return } l.forEach((s) => ids.add(s)) }
        if (devs.has(w) && c.sig) ids.add(c.sig)
        const list = []
        for (const s of ids) { let t = seen.get(s); if (!t) { t = await getTx(s); if (!t) { bad = true; return } seen.set(s, t) } if (t.meta?.err) continue
          const d = delta(t, c.mint, who); list.push({ slot: t.slot, sol: d.sol, tok: d.tok || (s === c.sig ? 1e-12 : 0), pair: d.other[quote] || 0, rest: Object.entries(d.other).some(([m, v]) => m !== quote && Math.abs(v) > 1e-9) }) }
        list.sort((a, b) => a.slot - b.slot || b.pair - a.pair)
        const f = pairFlow(list, rate); if (devs.has(w)) { out.dev += f.sol; out.fees += f.fees; out.feePair += f.feePair } else out.tasks += f.sol
        for (const t of list) if (t.tok && Math.abs(t.tok) > 1e-9) { if (t.pair < 0) out.spent -= t.pair * rate; else out.got += t.pair * rate }
        say(`Reading your swaps · ${++n} of ${ws.length}`)
      }
    }
    await Promise.all([lane(), lane(), lane()])
    return bad ? null : out
  }
  async function ownAcct(owner, mint) {
    for (const u of rpcs()) try { const j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTokenAccountsByOwner', params: [owner, { mint }, { encoding: 'jsonParsed' }] }), signal: AbortSignal.timeout(12000) })).json(); if (j?.result) return j.result.value?.[0]?.pubkey || null } catch {}
    return null
  }
  // c = the coin (/api/launched), x = its fees row (/api/fees, lamports), own = every wallet of yours, shared = pump.fun coins on that dev wallet
  async function read(c, x, own, { shared = 1, say = () => {} } = {}) {
    own = new Set([...own, c.dev, x.dev].filter(Boolean))
    const devs = new Set([c.dev, x.dev].filter(Boolean)), isDev = (t) => devs.has(t.traderAddress)   // the launch wallet; every other wallet of yours bought through a task
    let mine = new Map(), total = 0
    const take = (l) => { for (const t of l) { total++; if (own.has(t.traderAddress)) mine.set(t.txHash, [...(mine.get(t.txHash) || []), t]) } say(`Reading trades · ${total.toLocaleString('en-US')}`) }
    if (!(await pages(c.mint, '', PAGES, take))) {
      mine = new Map(); const ws = [...own]; let i = 0, n = 0
      const lane = async () => { while (i < ws.length) { const w = ws[i++]; await pages(c.mint, w, 100, (l) => { for (const t of l) if (own.has(t.traderAddress)) mine.set(t.txHash, [...(mine.get(t.txHash) || []), t]) }); say(`Reading your wallets · ${++n} of ${ws.length}`) } }
      await Promise.all([lane(), lane(), lane()])
    }
    const sigs = [...new Set([c.sig, ...mine.keys()].filter(Boolean))], traders = new Set([c.dev].filter(Boolean)); for (const l of mine.values()) for (const t of l) traders.add(t.traderAddress)
    let spent = 0, got = 0, tasks = 0, dev = 0, approx = 0, k = 0, done = 0; const read1 = new Map()
    const worth = (l) => l.reduce((a, t) => a + (t.type === 'buy' ? -1 : 1) * (t.nativeVolume || 0), 0)
    // the SOL a group of wallets paid or got in one transaction
    const flow = (tx, who, l) => { const d = delta(tx, c.mint, who); return l.length && Object.values(d.other).some((v) => Math.abs(v) > 1e-9 && v > 0 !== d.tok > 0) ? (rate ? (d.other[quote] || 0) * rate + d.sol : worth(l) + Math.min(0, d.sol)) : d.sol }   // paid in, or for, the pair token: the trade's own value
    const quote = c.quote || x.quote, rate = quote && quote !== WSOL ? await pairRate(quote) : 0   // today's rate, until the wallet's own swaps are read below
    const others = new Set([...own].filter((w) => !devs.has(w)))
    const lane = async () => {
      while (k < sigs.length) {
        const sig = sigs[k++], ts = mine.get(sig) || [], dl = ts.filter(isDev), tl = ts.filter((t) => !isDev(t)), tx = await getTx(sig); if (tx && !tx.meta?.err) read1.set(sig, tx); let fd = 0, ft = 0
        if (tx && !tx.meta?.err) { fd = flow(tx, devs, dl); ft = flow(tx, others, tl) }
        else { if (ts.length || sig === c.sig) approx++; ft = worth(tl); fd = dl.length ? worth(dl) : sig === c.sig ? -(x.spent || 0) / 1e9 : 0 }
        const f = fd + ft; dev += fd; tasks += ft
        if (f < 0) spent -= f; else got += f
        say(`Reading your transactions · ${++done} of ${sigs.length}`)
      }
    }
    await Promise.all([lane(), lane(), lane(), lane()])
    const pr = await paired(c, x, read1, traders, devs, say).catch((e) => { console.warn('[dzz pnl] pair', e); return null })
    if (pr) { dev = pr.dev; tasks = pr.tasks; spent = pr.spent; got = pr.got }
    const priced = x.generated != null, counted = priced && shared < 2, all = counted ? ((x.claimed || 0) + (x.waiting || 0)) / 1e9 : 0, rawC = x.raw ? x.raw.claimed / 10 ** x.raw.decimals : 0
    // fees claimed in the pair token: what their swap to SOL really paid, once this read found all of them
    const fees = counted && pr && rawC > 0 && Math.abs(pr.feePair / rawC - 1) < 0.02 ? pr.fees + (x.waiting || 0) / 1e9 : all
    const taskTrades = [...mine.values()].flat().filter((t) => !isDev(t))
    return { fees, waiting: counted ? (x.waiting || 0) / 1e9 : 0, feesOff: !priced ? 'price' : shared > 1 ? 'shared' : '', spent, got, dev, tasks, taskWallets: new Set(taskTrades.map((t) => t.traderAddress)).size, net: fees + dev + tasks, wallets: traders.size, trades: [...mine.values()].reduce((a, l) => a + l.length, 0), approx }
  }
  return { read, delta, pairFlow }
})()
