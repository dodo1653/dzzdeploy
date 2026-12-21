// dzz Tasks (BlockX's launch tasks, on your own wallets): set them on a launch before it goes, they run from the moment the coin
// is live while this tab stays open. pump.fun coins on their curve.
//   Sell dev wallet     after N seconds, or once the market cap reaches $X: sells P % of the dev wallet (a dzz wallet only:
//                        Phantom asks for every signature, so it can't sell by itself)
//   Dump at             once outside buyers have put X SOL in: every launch wallet sells all, tasks stop
//   Counter-sell        each outside buy sells P % of its value back from your wallets, largest holder first (from $X market
//                        cap, buys from Y SOL up)
//   Stop buying at      once outside buyers have put X SOL in, Blocks / Spread buys still to come are dropped
// The coin is read every second (PumpLaunch.curveState); "outside" = SOL in the curve that your own wallets did not put there.
// Sells go out as Jito bundles signed in this page (PumpLaunch.sellBundle). Settings live with the draft (localStorage dzz-tasks).
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const KEY = 'dzz-tasks', DEF = { dev: { on: false, when: 'time', secs: 30, mcK: 20, pct: 100 }, dump: { on: false, sol: 5 }, counter: { on: false, pct: 50, fromK: 0, min: 0.1 }, stopBuy: { on: false, sol: 3 } }
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
  const draftId = () => { try { return localStorage.getItem('dzz-launch-active') || '_' } catch { return '_' } }
  const cfg = () => { const a = all()[draftId()] || {}; return JSON.parse(JSON.stringify({ ...DEF, ...a, dev: { ...DEF.dev, ...a.dev }, dump: { ...DEF.dump, ...a.dump }, counter: { ...DEF.counter, ...a.counter }, stopBuy: { ...DEF.stopBuy, ...a.stopBuy } })) }
  const setCfg = (c) => { const a = all(); a[draftId()] = c; try { localStorage.setItem(KEY, JSON.stringify(a)) } catch {} }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const usd = () => window.dzzSolUsd || (typeof solUsd === 'number' && solUsd) || 0

  // ---------------------------------------------------------------- the card
  const st = document.createElement('style')
  st.textContent = `
.tk-card { display: grid; gap: 8px; }
.tk-r { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 9px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--s1); }
.tk-r.on { border-color: rgba(var(--acc-rgb), .45); }
.tk-r b { display: block; font: 500 14px/20px var(--ui); color: var(--ink); } .tk-r small { display: block; font: 400 12px/16px var(--ui); color: var(--t3); }
.tk-r .opts { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; font: 400 12px var(--ui); color: var(--t3); }
.tk-r .opts input { width: 64px; height: 28px; padding: 0 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); color: var(--ink); font: 500 12.5px var(--mono); text-align: right; }
.tk-r .opts select { height: 28px; padding: 0 6px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); color: var(--ink); font: 500 12px var(--ui); }
.tk-sw { position: relative; width: 22px; height: 22px; display: grid; place-items: center; cursor: pointer; } .tk-sw input { accent-color: var(--acc); width: 15px; height: 15px; margin: 0; cursor: pointer; }
.tk-live { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 9px 10px; border-radius: 8px; background: rgba(var(--acc-rgb), .07); border: 1px solid rgba(var(--acc-rgb), .3); font: 500 12.5px var(--ui); color: var(--t2); }
.tk-live i { width: 7px; height: 7px; border-radius: 50%; background: var(--acc); animation: blink 1s infinite; } .tk-live b { color: var(--ink); font-family: var(--mono); font-weight: 500; }
.tk-live .sp { flex: 1; }
.tk-log { max-height: 130px; overflow: auto; font: 400 12px/18px var(--mono); color: var(--t3); }
.tk-log div b { color: var(--t2); font-weight: 500; } .tk-log a { color: var(--t3); }
.tk-note { font: 400 12px/16px var(--ui); color: var(--t3); }`
  document.head.appendChild(st)
  function cardHtml() {
    const c = cfg()
    const ck = (k) => `<label class="tk-sw"><input type="checkbox" data-t="${k}.on"${c[k].on ? ' checked' : ''}></label>`
    const num = (k, f, v, w = 64) => `<input type="number" step="any" min="0" data-t="${k}.${f}" value="${v}" style="width:${w}px">`
    return `<div class="card-h"><h3>Tasks</h3><span class="sub">run from the moment the coin is live, while this tab is open</span><span class="end"><button class="btn sm" id="tkDump" type="button" hidden>Dump all</button></span></div>
      <div class="tk-card">
        <div class="tk-live" id="tkLive" hidden><i></i><span id="tkTxt"></span><span class="sp"></span><button class="btn sm ghost" id="tkStop" type="button">Stop tasks</button></div>
        <div class="tk-r${c.dev.on ? ' on' : ''}">${ck('dev')}<div><b>Sell the dev wallet</b><small>a dzz wallet only: Phantom can't sign by itself</small></div><div class="opts"><select data-t="dev.when"><option value="time"${c.dev.when === 'time' ? ' selected' : ''}>after</option><option value="mc"${c.dev.when === 'mc' ? ' selected' : ''}>at MC</option></select>${c.dev.when === 'time' ? num('dev', 'secs', c.dev.secs, 56) + 's' : '$' + num('dev', 'mcK', c.dev.mcK, 56) + 'K'} · sell ${num('dev', 'pct', c.dev.pct, 60)}%</div></div>
        <div class="tk-r${c.dump.on ? ' on' : ''}">${ck('dump')}<div><b>Dump everything</b><small>once outside buyers put this much in, every launch wallet sells all</small></div><div class="opts">at ${num('dump', 'sol', c.dump.sol)} SOL</div></div>
        <div class="tk-r${c.counter.on ? ' on' : ''}">${ck('counter')}<div><b>Counter-sell</b><small>each outside buy sells this share of its value back, largest holder first</small></div><div class="opts">${num('counter', 'pct', c.counter.pct, 58)}% · from $${num('counter', 'fromK', c.counter.fromK, 52)}K · buys ≥ ${num('counter', 'min', c.counter.min, 56)} SOL</div></div>
        <div class="tk-r${c.stopBuy.on ? ' on' : ''}">${ck('stopBuy')}<div><b>Stop buying</b><small>Blocks / Spread buys still to come are dropped</small></div><div class="opts">at ${num('stopBuy', 'sol', c.stopBuy.sol)} SOL outside</div></div>
        <div class="tk-log" id="tkLog"></div>
      </div>`
  }
  let card = null
  function mount() {
    const work = $('lxWork'); if (!work || $('tkCard')) return
    const addr = work.querySelector('.addrc'); if (!addr) return
    card = document.createElement('div'); card.className = 'card'; card.id = 'tkCard'; addr.after(card); paint()
    card.addEventListener('change', (e) => {
      const k = e.target.dataset.t; if (!k) return; const [a, b] = k.split('.'), c = cfg()
      c[a][b] = e.target.type === 'checkbox' ? e.target.checked : e.target.tagName === 'SELECT' ? e.target.value : Math.max(0, +e.target.value || 0)
      setCfg(c); if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') paint()
    })
    card.addEventListener('click', (e) => { if (e.target.id === 'tkStop') stop('stopped by you'); if (e.target.id === 'tkDump') dumpAll() })
  }
  function paint() { if (!card) return; const keepLog = $('tkLog')?.innerHTML || ''; card.innerHTML = cardHtml(); $('tkLog').innerHTML = keepLog; live() }

  // ---------------------------------------------------------------- the runner
  let R = null   // { mint, c, dev, wallets, ownIn, ownOut, lastOutside, t0, timer, done: {}, busy }
  const log = (t, sigs) => { const el = $('tkLog'); if (!el) return; el.insertAdjacentHTML('afterbegin', `<div><b>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</b> ${esc(t)}${(sigs || []).slice(0, 2).map((s) => ` <a href="https://solscan.io/tx/${esc(s)}" target="_blank" rel="noopener">tx ↗</a>`).join('')}</div>`) }
  function live(state) {
    const on = !!R; if (!$('tkLive')) return
    $('tkLive').hidden = !on; $('tkDump').hidden = !on
    if (on && state) $('tkTxt').innerHTML = `Watching <b>$${esc(R.sym || '')}</b> · MC <b>${state.mcSol != null ? (usd() ? '$' + ((state.mcSol * usd()) / 1000).toFixed(1) + 'K' : state.mcSol.toFixed(1) + ' SOL') : '–'}</b> · outside buys <b>${Math.max(0, R.outside).toFixed(3)} SOL</b>`
  }
  const any = (c) => c.dev.on || c.dump.on || c.counter.on || c.stopBuy.on
  function start({ mint, sym, devSecret, wallets, ownIn }) {
    const c = cfg(); if (!any(c)) return
    stop(); R = { mint, sym, c, dev: devSecret || null, wallets: wallets || [], ownIn: ownIn || 0, ownOut: 0, outside: 0, lastOutside: 0, t0: Date.now(), done: {}, busy: false }
    log(`Tasks running on $${sym || mint.slice(0, 4)}${c.dev.on && !devSecret ? ' · the dev wallet is Phantom, so it will not be sold by itself' : ''}`)
    R.timer = setInterval(tick, 1000); tick(); live()
  }
  function stop(why) { if (!R) return; clearInterval(R.timer); log('Tasks stopped' + (why ? ': ' + why : '')); R = null; live() }
  async function sell(list, what) {
    if (!list.length) return
    R.busy = true
    try {
      const r = await PumpLaunch.sellBundle({ mint: R.mint, wallets: list, slippage: 30 })
      const sol = r.sold.reduce((a, x) => a + x.sol, 0); if (R) R.ownOut += sol
      log(`${what}: sold from ${r.sold.length} wallet${r.sold.length === 1 ? '' : 's'}, about ${sol.toFixed(4)} SOL`, r.sigs)
    } catch (e) { log(`${what} failed: ${String(e.message || e).slice(0, 120)}`) }
    if (R) R.busy = false
  }
  const launchWallets = () => [...(R.dev ? [R.dev] : []), ...R.wallets]
  async function tick() {
    if (!R || R.busy) return
    let s; try { s = await PumpLaunch.curveState(R.mint) } catch { return }
    if (!R || !s) return
    if (s.complete) return stop('the coin left its curve')
    // outside = SOL in the curve your wallets did not put there (fees taken off your buys, your sells added back)
    R.outside = s.realSol - R.ownIn * 0.988 + R.ownOut
    live(s)
    const c = R.c, mcK = s.mcSol != null && usd() ? (s.mcSol * usd()) / 1000 : null
    if (c.stopBuy.on && !R.done.stopBuy && R.outside >= c.stopBuy.sol) { R.done.stopBuy = true; log(`Outside buys reached ${c.stopBuy.sol} SOL: buys still to come are dropped`) }
    if (c.dump.on && !R.done.dump && R.outside >= c.dump.sol) { R.done.dump = true; await sell(launchWallets().map((secret) => ({ secret, pct: 100 })), 'Dump'); return stop('dumped') }
    if (c.dev.on && !R.done.dev && R.dev) {
      const due = c.dev.when === 'time' ? Date.now() - R.t0 >= c.dev.secs * 1000 : mcK != null && mcK >= c.dev.mcK
      if (due) { R.done.dev = true; await sell([{ secret: R.dev, pct: c.dev.pct }], 'Dev sell') }
    }
    if (c.counter.on) {
      const d = R.outside - R.lastOutside
      if (d > 0 && d >= c.counter.min && (mcK == null || mcK >= c.counter.fromK) && s.mcSol) {
        R.lastOutside = R.outside
        const valueSol = (d * c.counter.pct) / 100, perToken = s.mcSol / 1e15   // SOL per raw unit (1B supply, 6 decimals)
        const held = await PumpLaunch.holdings(R.mint, launchWallets().map((x) => kpAddr(x)))
        const order = launchWallets().map((secret) => ({ secret, have: held[kpAddr(secret)] || 0n })).filter((x) => x.have > 0n).sort((a, b) => (b.have > a.have ? 1 : -1))
        let left = BigInt(Math.floor(valueSol / perToken)); const list = []
        for (const x of order) { if (left <= 0n) break; const t = x.have < left ? x.have : left; list.push({ secret: x.secret, tokens: t.toString() }); left -= t }
        if (list.length) await sell(list, `Counter-sell of ${d.toFixed(3)} SOL bought`)
      } else if (d < 0) R.lastOutside = R.outside
    }
  }
  // the address of a 64-byte secret (its last 32 bytes are the public key)
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  function kpAddr(secret) { if (secret._a) return secret._a; const b = secret.slice(32, 64); let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const x of b) { if (x) break; s = '1' + s } try { Object.defineProperty(secret, '_a', { value: s }) } catch {} return s }
  async function dumpAll() {
    if (!R) return
    if (!(await (window.dzzAsk?.('Dump everything?', 'Every launch wallet sells all of this coin now.', 'Dump all') ?? Promise.resolve(confirm('Dump everything?'))))) return
    await sell(launchWallets().map((secret) => ({ secret, pct: 100 })), 'Dump all')
  }

  // ---------------------------------------------------------------- hooking the launch: start the tasks when the coin is live
  function hook() {
    const P = window.PumpLaunch; if (!P || P._tasksHooked) return; P._tasksHooked = true
    const sym = () => ($('sym')?.value || '').trim().replace(/^\$+/, '')
    const wrap = (name, ownOf) => { const f = P[name]; if (!f) return; P[name] = async (o, note) => { const r = await f(o, note); try { if (r?.mint) start({ mint: r.mint, sym: sym(), devSecret: o.signerSecret || null, wallets: (window.DzzFB?.picked?.() || []).map((x) => x.w.secretKey), ownIn: ownOf(o) }) } catch {} return r } }
    wrap('launch', (o) => +o.buy || 0)
    wrap('launchFirstBlock', (o) => (+o.buy || 0) + (o.wallets || []).reduce((a, w) => a + (+w.sol || 0), 0))
    const bb = P.buyBundle; if (bb) P.buyBundle = async (o, note) => { if (R && R.mint === o.mint && R.done.stopBuy) throw new Error('stopped: outside buys reached the Stop buying mark'); const r = await bb(o, note); if (R && R.mint === o.mint) R.ownIn += (o.wallets || []).reduce((a, w) => a + (+w.sol || 0), 0); return r }
  }
  addEventListener('DOMContentLoaded', () => { hook(); setTimeout(mount, 50) })
  addEventListener('hashchange', () => { if (location.hash.startsWith('#launch')) { mount(); paint() } })
  // a different draft picked: its own task settings
  addEventListener('storage', (e) => { if (e.key === 'dzz-launch-active') paint() })
  document.addEventListener('click', (e) => { if (e.target.closest('#lxList [data-id], #lxNew, #lxPlus')) setTimeout(paint, 50) })
  window.DzzTasks = { start, stop, running: () => (R ? { mint: R.mint, outside: R.outside } : null) }
})()
