// dzz stream client: ONE WebSocket for the whole app to the dzz-stream Worker (D:/cooks/dzz-stream), like BlockX's trenches
// socket: new pump.fun / Meteora DBC coins as they are created, and every trade of the coins on screen, a few hundred ms after
// the chain. It opens when the first listener arrives and closes 30 s after the last one leaves; reconnects 1 s, 2 s, 4 s … 15 s;
// pings every 15 s (latency = the pong's round trip); a tab hidden for 5 minutes lets go of the socket until it is shown again.
//   DzzStream.watch(mint, cb) -> stop()   cb({ t: 'snapshot' | 'trade' | 'migrated', mint, d }) : snapshot = the trades the
//                                          server kept for that coin (sent on every (re)connect: dedupe by id), then each batch
//   DzzStream.onNew(cb) -> stop()          cb([token]) for each batch of new coins (and the last 50 when it starts)
//   DzzStream.onStatus(cb) -> stop()       cb(status): 'idle' | 'connecting' | 'open' | 'retry' | 'paused'
//   DzzStream.status()  .latency()  .url()  .setUrl(u)  .recent(mint) (HTTP: the server's kept trades)  .newest() (HTTP)
// Endpoint: localStorage 'dzz-stream-url', else window.DZZ_STREAM_URL, else the deployed Worker.
// Message formats: see the head of D:/cooks/dzz-stream/src/index.js.
;(() => {
  if (window.DzzStream) return
  const DEF = 'wss://dzz-stream.trenchcounty.workers.dev/ws'
  const OFF = true
  const url = () => { try { return localStorage.getItem('dzz-stream-url') || window.DZZ_STREAM_URL || DEF } catch { return window.DZZ_STREAM_URL || DEF } }
  const http = (path) => url().replace(/^ws/, 'http').replace(/\/ws\/?$/, '') + path
  const watchers = new Map(), newCbs = new Set(), statusCbs = new Set()
  let ws = null, status = 'idle', tries = 0, latency = null, pingT = 0, retryT = 0, idleT = 0, hideT = 0, lastIn = 0
  const set = (s) => { if (s === status) return; status = s; for (const f of statusCbs) { try { f(s) } catch {} } }
  const need = () => watchers.size > 0 || newCbs.size > 0
  const tx = (o) => { try { if (ws?.readyState === 1) ws.send(JSON.stringify(o)) } catch {} }
  function connect() {
    clearTimeout(retryT); clearTimeout(idleT)
    // paused (2026-12-22): the Worker used up the Cloudflare account's free Durable Object allowance that dzz-store shares;
    // pages fall back to RPC polling + Jupiter. A 'dzz-stream-url' set in localStorage (local testing) still connects.
    let own = ''; try { own = localStorage.getItem('dzz-stream-url') || '' } catch {}
    if (OFF && !own) { set('off'); return }
    if (ws || !need() || document.hidden && status === 'paused') return
    set('connecting')
    let s; try { s = new WebSocket(url()) } catch { return retry() }
    ws = s; lastIn = Date.now()
    s.onopen = () => {
      if (ws !== s) return
      tries = 0; set('open')
      if (newCbs.size) tx({ t: 'feed', new: true })
      for (const m of watchers.keys()) tx({ t: 'watch', mint: m })
      ping(); clearInterval(pingT); pingT = setInterval(ping, 15000)
    }
    s.onmessage = (e) => {
      lastIn = Date.now()
      let m; try { m = JSON.parse(e.data) } catch { return }
      if (m.t === 'pong') { if (typeof m.c === 'number') latency = Math.max(0, Date.now() - m.c); return }
      if (m.t === 'new') { for (const f of newCbs) { try { f(m.d || [], m) } catch {} } return }
      if (m.t === 'snapshot' || m.t === 'trade') { const set = watchers.get(m.mint); if (set) for (const f of set) { try { f(m) } catch {} } return }
      if (m.t === 'migrated') { for (const x of m.d || []) { const set = watchers.get(x.mint); if (set) for (const f of set) { try { f({ t: 'migrated', mint: x.mint, d: [x] }) } catch {} } } }
    }
    s.onclose = s.onerror = () => { if (ws !== s) return; ws = null; clearInterval(pingT); if (status !== 'paused' && status !== 'idle') retry() }
  }
  function retry() { ws = null; if (!need()) return set('idle'); set('retry'); tries++; retryT = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(4, tries - 1))) }
  function ping() {
    if (ws?.readyState !== 1) return
    if (Date.now() - lastIn > 45000) { try { ws.close() } catch {} return }   // nothing back for 45 s: a dead socket
    tx({ t: 'ping', c: Date.now() })
  }
  function close(next) { clearInterval(pingT); const s = ws; ws = null; set(next); try { s?.close(1000) } catch {} }
  function release() { clearTimeout(idleT); if (!need()) idleT = setTimeout(() => { if (!need()) close('idle') }, 30000) }
  document.addEventListener('visibilitychange', () => {
    clearTimeout(hideT)
    if (document.hidden) hideT = setTimeout(() => { if (document.hidden && ws) close('paused') }, 5 * 60e3)
    else if (status === 'paused' || (!ws && need())) { set('idle'); connect() }
  })
  window.DzzStream = {
    watch(mint, cb) {
      let set = watchers.get(mint); const first = !set
      if (!set) watchers.set(mint, (set = new Set()))
      set.add(cb)
      if (ws?.readyState === 1 && first) tx({ t: 'watch', mint }); else if (!ws) connect()
      return () => { const s = watchers.get(mint); if (!s) return; s.delete(cb); if (!s.size) { watchers.delete(mint); tx({ t: 'unwatch', mint }) } release() }
    },
    onNew(cb) {
      const first = !newCbs.size; newCbs.add(cb)
      if (ws?.readyState === 1 && first) tx({ t: 'feed', new: true }); else if (!ws) connect()
      return () => { newCbs.delete(cb); if (!newCbs.size) tx({ t: 'feed', new: false }); release() }
    },
    onStatus(cb) { statusCbs.add(cb); return () => statusCbs.delete(cb) },
    status: () => status, latency: () => latency, url,
    setUrl(u) { try { u ? localStorage.setItem('dzz-stream-url', u) : localStorage.removeItem('dzz-stream-url') } catch {} if (ws) { close('idle'); connect() } },
    async recent(mint) { const r = await fetch(http('/recent?mint=' + encodeURIComponent(mint))); if (!r.ok) throw new Error('stream ' + r.status); return r.json() },
    async newest() { const r = await fetch(http('/new')); if (!r.ok) throw new Error('stream ' + r.status); return r.json() },
  }
})()
