// What one coin made you: creator fees + everything your wallets sold it for − everything they paid (launch, dev buy, first block,
// Buy tasks, Sniper, hand trades). Used by the PnL card (assets/pnl.js).
//   trades = the coin's own trade list (Jupiter datapi /v1/txs/<mint>, 30 a page, older pages with offset + offsetTs). It is read
//            whole and your wallets are picked out here, so the list of your wallets is never sent anywhere together. A coin with
//            more than PAGES pages is asked wallet by wallet instead.
//   amounts = each of your transactions read from Solana: the SOL that really left or reached your wallets, network fees and tips in
//            it, summed over every wallet of yours in that transaction (one paying another's fee cancels out). A coin paired with a
//            token has no SOL side in its trade: the trade's own SOL value at that moment is used.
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
    for (let n = 0; n < 2; n++) {
      for (const u of rpcs()) try {
        const j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: u.startsWith('/') ? 'old' : 1, method: 'getTransaction', params: [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }] }), signal: AbortSignal.timeout(12000) })).json()
        if (j?.result) return j.result
      } catch {}
      await wait(600)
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
    let spent = 0, got = 0, tasks = 0, dev = 0, approx = 0, k = 0, done = 0
    const worth = (l) => l.reduce((a, t) => a + (t.type === 'buy' ? -1 : 1) * (t.nativeVolume || 0), 0)
    // the SOL a group of wallets paid or got in one transaction
    const flow = (tx, who, l) => { const d = delta(tx, c.mint, who); return l.length && Object.values(d.other).some((v) => Math.abs(v) > 1e-9 && v > 0 !== d.tok > 0) ? worth(l) + Math.min(0, d.sol) : d.sol }   // paid in, or for, the pair token: the trade's own value
    const others = new Set([...own].filter((w) => !devs.has(w)))
    const lane = async () => {
      while (k < sigs.length) {
        const sig = sigs[k++], ts = mine.get(sig) || [], dl = ts.filter(isDev), tl = ts.filter((t) => !isDev(t)), tx = await getTx(sig); let fd = 0, ft = 0
        if (tx && !tx.meta?.err) { fd = flow(tx, devs, dl); ft = flow(tx, others, tl) }
        else { if (ts.length || sig === c.sig) approx++; ft = worth(tl); fd = dl.length ? worth(dl) : sig === c.sig ? -(x.spent || 0) / 1e9 : 0 }
        const f = fd + ft; dev += fd; tasks += ft
        if (f < 0) spent -= f; else got += f
        say(`Reading your transactions · ${++done} of ${sigs.length}`)
      }
    }
    await Promise.all([lane(), lane(), lane(), lane()])
    const priced = x.generated != null, counted = priced && shared < 2, fees = counted ? ((x.claimed || 0) + (x.waiting || 0)) / 1e9 : 0
    const taskTrades = [...mine.values()].flat().filter((t) => !isDev(t))
    return { fees, waiting: counted ? (x.waiting || 0) / 1e9 : 0, feesOff: !priced ? 'price' : shared > 1 ? 'shared' : '', spent, got, dev, tasks, taskWallets: new Set(taskTrades.map((t) => t.traderAddress)).size, net: fees + dev + tasks, wallets: traders.size, trades: [...mine.values()].reduce((a, l) => a + l.length, 0), approx }
  }
  return { read, delta }
})()
