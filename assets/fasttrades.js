// dzz fast trades: a coin's trades about a second after the chain, like Axiom, with no server of our own (the dzz-stream Worker
// is off). ONE WebSocket per page to a public Solana RPC; each watched coin is a logsSubscribe on its mint ("confirmed"), and each
// new, successful signature is handed to the watcher, which fetches and parses it (DzzFast.tx). Polling stays as the safety net.
//   DzzFast.watch(mint, cb(sig)) -> stop()     DzzFast.tx(sig) -> the parsed transaction (retries until the RPC has it), or null
//   DzzFast.status() 'idle' | 'connecting' | 'open' | 'retry'
;(() => {
  if (window.DzzFast) return
  const WSS = ['wss://solana-rpc.publicnode.com', 'wss://api.mainnet-beta.solana.com']
  const HTTP = ['https://solana-rpc.publicnode.com', location.origin + '/api/h/rpc']
  const watchers = new Map()   // mint -> { cbs: Set, sub: id | null, req: id | null }
  const bySub = new Map(), byReq = new Map(), seen = new Map()
  let ws = null, status = 'idle', tries = 0, nextId = 1, retryT = 0, idleT = 0, pingT = 0, wi = 0
  const send = (o) => { try { if (ws?.readyState === 1) ws.send(JSON.stringify(o)) } catch {} }
  function subscribe(mint, w) {
    if (ws?.readyState !== 1 || w.sub != null || w.req != null) return
    const id = nextId++; w.req = id; byReq.set(id, mint)
    send({ jsonrpc: '2.0', id, method: 'logsSubscribe', params: [{ mentions: [mint] }, { commitment: 'confirmed' }] })
  }
  function connect() {
    clearTimeout(retryT); clearTimeout(idleT)
    if (ws || !watchers.size) return
    status = 'connecting'
    const sock = new WebSocket(WSS[wi % WSS.length]); ws = sock
    sock.onopen = () => {
      status = 'open'; tries = 0
      for (const [m, w] of watchers) { w.sub = null; w.req = null; subscribe(m, w) }
      clearInterval(pingT); pingT = setInterval(() => send({ jsonrpc: '2.0', id: nextId++, method: 'getHealth' }), 25000)
    }
    sock.onmessage = (e) => {
      let j; try { j = JSON.parse(e.data) } catch { return }
      if (j.id != null && byReq.has(j.id)) { const m = byReq.get(j.id); byReq.delete(j.id); const w = watchers.get(m); if (w && typeof j.result === 'number') { w.req = null; w.sub = j.result; bySub.set(j.result, m) } return }
      if (j.method !== 'logsNotification') return
      const sub = j.params?.subscription, v = j.params?.result?.value, m = bySub.get(sub), w = m && watchers.get(m)
      if (!w || !v?.signature || v.err) return
      const key = m + v.signature; if (seen.has(key)) return
      seen.set(key, Date.now()); if (seen.size > 4000) for (const k of [...seen.keys()].slice(0, 2000)) seen.delete(k)
      for (const cb of w.cbs) { try { cb(v.signature) } catch {} }
    }
    sock.onclose = sock.onerror = () => {
      if (ws !== sock) return
      ws = null; clearInterval(pingT); bySub.clear(); byReq.clear()
      for (const w of watchers.values()) { w.sub = null; w.req = null }
      if (!watchers.size) { status = 'idle'; return }
      status = 'retry'; tries++; wi++
      retryT = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(tries, 4)))
    }
  }
  function watch(mint, cb) {
    let w = watchers.get(mint); if (!w) watchers.set(mint, (w = { cbs: new Set(), sub: null, req: null }))
    w.cbs.add(cb); clearTimeout(idleT)
    if (!ws) connect(); else subscribe(mint, w)
    return () => {
      w.cbs.delete(cb); if (w.cbs.size) return
      watchers.delete(mint); if (w.sub != null) { send({ jsonrpc: '2.0', id: nextId++, method: 'logsUnsubscribe', params: [w.sub] }); bySub.delete(w.sub) }
      if (!watchers.size) idleT = setTimeout(() => { if (!watchers.size && ws) { try { ws.close() } catch {} } }, 30000)
    }
  }
  // the transaction behind a notification: one read each (publicnode takes one getTransaction per request; Solana's own endpoint
  // refuses browsers), at most 8 in flight; on a very busy coin the oldest waiting ones are dropped (the poll fills those in).
  // A signature the RPC does not have yet is asked again a moment later (up to 6 times); the site's gateway is the fallback.
  const want = [], OPT = { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }, MAXQ = 80
  let busy = 0
  function tx(sig) { return new Promise((ok) => { want.push({ sig, ok, n: 0 }); if (want.length > MAXQ) want.splice(0, want.length - MAXQ).forEach((x) => x.ok(null)); pump() }) }
  function pump() { while (busy < 8 && want.length) one(want.pop()) }   // newest first: the live edge matters most
  async function one(x) {
    busy++
    let got = null, answered = false
    for (const u of HTTP) {
      try {
        const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [x.sig, OPT] }) })
        if (!r.ok) continue
        const j = await r.json(); if (j?.result) { got = j.result; break } if (j && 'result' in j) { answered = true; break }
      } catch {}
    }
    busy--
    if (got) x.ok(got)
    else if (++x.n < 6) setTimeout(() => { want.push(x); pump() }, answered ? 250 + x.n * 150 : 600)
    else x.ok(null)
    pump()
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !ws && watchers.size) connect() })
  window.DzzFast = { watch, tx, status: () => status }
})()
