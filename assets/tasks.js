// dzz Tasks (BlockX's launch tasks, on your own wallets): set them on a launch before it goes, they run from the moment the coin
// is live while this tab stays open. pump.fun coins on their curve.
//   Sell dev wallet     after N seconds, or once the market cap reaches $X: sells P % of the dev wallet (a dzz wallet only:
//                        Phantom asks for every signature, so it can't sell by itself)
//   Dump at             once outside buyers have put X SOL in: every launch wallet sells all, tasks stop
//   Counter-sell        each outside buy sells P % of its value back from your wallets, largest holder first (from $X market
//                        cap, buys from Y SOL up)
//   Stop buying at      once outside buyers have put X SOL in, Blocks / Spread buys still to come are dropped
//   Buy task            the wallets of a group buy one after another: an amount each (or a random one in a range), a wait
//                        between buys (random in a range), N rounds through the list, a budget cap, stop at a market cap or
//                        at X SOL outside; Pause / Resume / Stop while it runs
//   Sniper              the wallets of a group buy together the moment the coin is live (one Jito bundle), retried if it fails
//   Speed P1 / P2 / P3  slippage and Jito tip for every task buy and sell (tip 0 = the live tip floor)
// CTO                   watch someone else's dev wallet for an hour (extendable): the moment it creates a pump.fun coin, the
//                        tasks above start on that coin (a Sniper fires straight away)
// Keybinds (Settings > Keybinds) call DzzTasks: dump all, dev sell 100 % / a share, buy task start-pause / stop.
// Tasks start by themselves when a launch from this page goes live, or on any live pump.fun coin: paste its address, Start.
// The coin is read every second (PumpLaunch.curveState); "outside" = SOL in the curve that your own wallets did not put there.
// Sells go out as Jito bundles signed in this page (PumpLaunch.sellBundle). Settings live with the draft (localStorage dzz-tasks).
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const KEY = 'dzz-tasks', DEF = { dev: { on: false, when: 'time', secs: 30, mcK: 20, pct: 100 }, dump: { on: false, sol: 5 }, counter: { on: false, pct: 50, fromK: 0, min: 0.1 }, stopBuy: { on: false, sol: 3 }, buy: { on: false, group: '', each: 0.1, max: 0, gapMin: 2, gapMax: 5, rounds: 1, budget: 1, stopK: 0, stopOut: 0 }, snipe: { on: false, group: '', each: 0.2, max: 0, delayMs: 0, retries: 2 } }
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') } catch { return {} } }
  const draftId = () => { try { return localStorage.getItem('dzz-launch-active') || '_' } catch { return '_' } }
  const cfg = () => { const a = all()[draftId()] || {}; return JSON.parse(JSON.stringify({ ...DEF, ...a, dev: { ...DEF.dev, ...a.dev }, dump: { ...DEF.dump, ...a.dump }, counter: { ...DEF.counter, ...a.counter }, buy: { ...DEF.buy, ...a.buy }, snipe: { ...DEF.snipe, ...a.snipe }, stopBuy: { ...DEF.stopBuy, ...a.stopBuy } })) }
  const setCfg = (c) => { const a = all(); a[draftId()] = c; try { localStorage.setItem(KEY, JSON.stringify(a)) } catch {} }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  // speed presets: slippage % and Jito tip in SOL (0 = the live tip floor), one picked at a time
  const SK = 'dzz-task-speed', SDEF = { cur: 1, p: { 1: { slip: 20, tip: 0 }, 2: { slip: 30, tip: 0.001 }, 3: { slip: 50, tip: 0.003 } } }
  const speed = () => { try { const v = JSON.parse(localStorage.getItem(SK) || 'null'); return v && v.p ? v : JSON.parse(JSON.stringify(SDEF)) } catch { return JSON.parse(JSON.stringify(SDEF)) } }
  const setSpeed = (v) => { try { localStorage.setItem(SK, JSON.stringify(v)) } catch {} }
  const sp = () => { const v = speed(), x = v.p[v.cur] || SDEF.p[1]; return { slippage: +x.slip || 20, tip: +x.tip > 0 ? +x.tip : undefined } }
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
.tk-note { font: 400 12px/16px var(--ui); color: var(--t3); }
.tk-r.tall { grid-template-columns: 22px minmax(0, 1fr); align-items: start; } .tk-r.tall > .tk-sw { margin-top: 1px; }
.tk-grid { grid-column: 2; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px 10px; margin-top: 6px; }
.tk-grid label { display: grid; gap: 4px; font: 500 11.5px var(--ui); color: var(--t3); }
.tk-grid select, .tk-grid input { width: 100%; height: 30px; padding: 0 8px; border-radius: 7px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); color: var(--ink); font: 500 12.5px var(--mono); box-sizing: border-box; }
.tk-grid select { font-family: var(--ui); }
.tk-grid .pair { display: flex; align-items: center; gap: 6px; } .tk-grid .pair i { font-style: normal; color: var(--t4, #575d60); font-size: 11px; }
.tk-buy .btn[hidden] { display: none !important; }
.tk-speed { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font: 500 12px var(--ui); color: var(--t3); }
.tk-speed .k { font: 500 11px var(--ui); letter-spacing: .6px; text-transform: uppercase; }
.tk-speed .seg-s { display: inline-flex; padding: 2px; border-radius: 7px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); }
.tk-speed .seg-s button { all: unset; cursor: pointer; padding: 3px 10px; border-radius: 5px; font: 600 12px var(--mono); color: var(--t3); } .tk-speed .seg-s button.on { background: #1f2024; color: var(--ink); }
.tk-speed label { display: inline-flex; align-items: center; gap: 6px; } .tk-speed input { width: 64px; height: 26px; padding: 0 7px; border-radius: 6px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); color: var(--ink); font: 500 12px var(--mono); text-align: right; }
.view[data-view="launch"] .lx-main { padding-bottom: 48px !important; }
.tk-r .opts .u { color: var(--t4, #575d60); }
.tk-buy { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 9px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--s1); font: 500 12.5px var(--ui); color: var(--t2); }
.tk-buy b { font-family: var(--mono); font-weight: 500; color: var(--ink); } .tk-buy .sp { flex: 1; }
.tk-buy .bar { flex-basis: 100%; height: 3px; border-radius: 3px; background: #1f2024; overflow: hidden; } .tk-buy .bar i { display: block; height: 100%; background: var(--acc); transition: width .6s ease; }
.tk-run { display: flex; gap: 6px; align-items: center; } .tk-run input { flex: 1; min-width: 0; height: 30px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); color: var(--ink); font: 500 12px var(--mono); }`
  document.head.appendChild(st)
  function cardHtml() {
    const c = cfg()
    const ck = (k) => `<label class="tk-sw"><input type="checkbox" data-t="${k}.on"${c[k].on ? ' checked' : ''}></label>`
    const num = (k, f, v, w = 64) => `<input type="number" step="any" min="0" data-t="${k}.${f}" value="${v}"${w ? ` style="width:${w}px"` : ''}>`
    return `<div class="card-h"><h3>Tasks</h3><span class="sub">run from the moment the coin is live, while this tab is open</span><span class="end"><button class="btn sm" id="tkDump" type="button" hidden>Dump all</button></span></div>
      <div class="tk-card">
        <div class="tk-live" id="tkLive" hidden><i></i><span id="tkTxt"></span><span class="sp"></span><button class="btn sm ghost" id="tkStop" type="button">Stop tasks</button></div>
        <div class="tk-buy" id="tkBuy" hidden></div>
        <div class="tk-speed" id="tkSpeed">${speedHtml()}</div>
        <div class="tk-run" id="tkRun"><input id="tkCa" placeholder="Run these tasks on a coin that is already live: paste its address" spellcheck="false" autocomplete="off"><button class="btn sm" id="tkGo" type="button">Start</button></div>
        <div class="tk-run" id="tkCtoRow"><input id="tkCto" placeholder="CTO: paste a dev wallet, the tasks start on the next coin it creates" spellcheck="false" autocomplete="off"><button class="btn sm" id="tkWatch" type="button">Watch</button></div>
        <div class="tk-buy" id="tkCtoLive" hidden></div>
        <div class="tk-r${c.dev.on ? ' on' : ''}">${ck('dev')}<div><b>Sell the dev wallet</b><small>a dzz wallet only: Phantom can't sign by itself</small></div><div class="opts"><select data-t="dev.when"><option value="time"${c.dev.when === 'time' ? ' selected' : ''}>after</option><option value="mc"${c.dev.when === 'mc' ? ' selected' : ''}>at MC</option></select>${c.dev.when === 'time' ? num('dev', 'secs', c.dev.secs, 56) + 's' : '$' + num('dev', 'mcK', c.dev.mcK, 56) + 'K'} · sell ${num('dev', 'pct', c.dev.pct, 60)}%</div></div>
        <div class="tk-r${c.dump.on ? ' on' : ''}">${ck('dump')}<div><b>Dump everything</b><small>once outside buyers put this much in, every launch wallet sells all</small></div><div class="opts">at ${num('dump', 'sol', c.dump.sol)} SOL</div></div>
        <div class="tk-r${c.counter.on ? ' on' : ''}">${ck('counter')}<div><b>Counter-sell</b><small>each outside buy sells this share of its value back, largest holder first</small></div><div class="opts">${num('counter', 'pct', c.counter.pct, 58)}% · from $${num('counter', 'fromK', c.counter.fromK, 52)}K · buys ≥ ${num('counter', 'min', c.counter.min, 56)} SOL</div></div>
        <div class="tk-r${c.stopBuy.on ? ' on' : ''}">${ck('stopBuy')}<div><b>Stop buying</b><small>Blocks / Spread buys still to come are dropped</small></div><div class="opts">at ${num('stopBuy', 'sol', c.stopBuy.sol)} SOL outside</div></div>
        <div class="tk-r tall${c.snipe.on ? ' on' : ''}">${ck('snipe')}<div><b>Sniper</b><small>the wallets of a group buy together the moment the coin is live, in one Jito bundle</small></div>
          <div class="tk-grid">
            <label>Wallets<select data-t="snipe.group">${groupOpts(c.snipe.group)}</select></label>
            <label>SOL each<span class="pair">${num('snipe', 'each', c.snipe.each, 0)}<i>to</i>${num('snipe', 'max', c.snipe.max || '', 0)}</span></label>
            <label>Delay after live, ms<span class="pair">${num('snipe', 'delayMs', c.snipe.delayMs, 0)}</span></label>
            <label>Retries<span class="pair">${num('snipe', 'retries', c.snipe.retries, 0)}</span></label>
          </div></div>
        <div class="tk-r tall${c.buy.on ? ' on' : ''}">${ck('buy')}<div><b>Buy task</b><small>the wallets of a group buy one after another, from the moment the coin is live</small></div>
          <div class="tk-grid">
            <label>Wallets<select data-t="buy.group">${groupOpts(c.buy.group)}</select></label>
            <label>SOL a buy<span class="pair">${num('buy', 'each', c.buy.each, 0)}<i>to</i>${num('buy', 'max', c.buy.max || '', 0)}</span></label>
            <label>Wait between, s<span class="pair">${num('buy', 'gapMin', c.buy.gapMin, 0)}<i>to</i>${num('buy', 'gapMax', c.buy.gapMax, 0)}</span></label>
            <label>Rounds<span class="pair">${num('buy', 'rounds', c.buy.rounds, 0)}</span></label>
            <label>Budget, SOL<span class="pair">${num('buy', 'budget', c.buy.budget, 0)}</span></label>
            <label>Stop at MC, $K<span class="pair">${num('buy', 'stopK', c.buy.stopK || '', 0)}</span></label>
            <label>Stop at outside, SOL<span class="pair">${num('buy', 'stopOut', c.buy.stopOut || '', 0)}</span></label>
          </div></div>
        <div class="tk-log" id="tkLog"></div>
      </div>`
  }
  // the wallet groups (Wallets page) for the Buy task, and their keys
  const groupOpts = (cur) => { const g = window.DzzWalletGroups?.groups() || []; return `<option value="">pick a group</option>` + g.map((x) => `<option value="${esc(x)}"${x === cur ? ' selected' : ''}>${esc(x)} · ${window.DzzWalletGroups.inGroup(x).length}</option>`).join('') }
  const groupSecrets = (g) => { if (!g) return []; const want = new Set(window.DzzWalletGroups?.inGroup(g) || []); return ((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => want.has(w.publicKey) && w.secretKey && !w.archived).map((w) => w.secretKey) }
  function speedHtml() {
    const v = speed(), x = v.p[v.cur]
    return `<span class="k">Speed</span><span class="seg-s">${[1, 2, 3].map((n) => `<button type="button" data-sp="${n}" class="${v.cur === n ? 'on' : ''}" title="slippage ${v.p[n].slip}% · tip ${v.p[n].tip > 0 ? v.p[n].tip + ' SOL' : 'auto'}">P${n}</button>`).join('')}</span>
      <label>Slippage <input type="number" min="1" max="99" step="1" data-sp-k="slip" value="${x.slip}"> %</label><label>Tip <input type="number" min="0" step="0.0001" data-sp-k="tip" value="${x.tip || ''}" placeholder="auto"> SOL</label>`
  }
  let card = null
  function mount() {
    const work = $('lxWork'); if (!work || $('tkCard')) return
    const addr = work.querySelector('.addrc'); if (!addr) return
    card = document.createElement('div'); card.className = 'card'; card.id = 'tkCard'; addr.after(card); paint()
    card.addEventListener('change', (e) => {
      const k = e.target.dataset.t; if (!k) return; const [a, b] = k.split('.'), c = cfg()
      if (!c[a]) return
      c[a][b] = e.target.type === 'checkbox' ? e.target.checked : e.target.tagName === 'SELECT' ? e.target.value : Math.max(0, +e.target.value || 0)
      if (a === 'buy' && b === 'gapMax' && c.buy.gapMax < c.buy.gapMin) c.buy.gapMax = c.buy.gapMin
      setCfg(c); if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') paint()
    })
    card.addEventListener('input', (e) => { const k = e.target.dataset.spK; if (!k) return; const v = speed(); v.p[v.cur][k] = Math.max(0, +e.target.value || 0); setSpeed(v) })
    card.addEventListener('click', (e) => {
      const spb = e.target.closest('[data-sp]'); if (spb) { const v = speed(); v.cur = +spb.dataset.sp; setSpeed(v); $('tkSpeed').innerHTML = speedHtml(); return }
      if (e.target.id === 'tkStop') stop('stopped by you'); if (e.target.id === 'tkDump') dumpAll()
      if (e.target.id === 'tkPause' && R?.buy) { R.buy.paused = !R.buy.paused; log(R.buy.paused ? 'Buy task paused' : 'Buy task resumed'); buyLive() }
      if (e.target.id === 'tkBuyStop' && R?.buy) { R.buy.done = true; log('Buy task stopped by you'); buyLive() }
      if (e.target.id === 'tkWatch') { const a = ($('tkCto').value || '').trim(); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return log('Paste a wallet address first'); watch(a) }
      if (e.target.id === 'tkCtoStop') unwatch('stopped by you')
      if (e.target.id === 'tkCtoMore') { if (W) { W.until += 3600e3; log('CTO watch extended by an hour'); ctoLive() } }
      if (e.target.id === 'tkGo') { const ca = ($('tkCa').value || '').trim(); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(ca)) return log('Paste a coin address first'); start({ mint: ca, sym: '', devSecret: null, wallets: [], ownIn: 0, manual: true }) }
    })
  }
  function paint() { if (!card) return; const keepLog = $('tkLog')?.innerHTML || ''; card.innerHTML = cardHtml(); $('tkLog').innerHTML = keepLog; live(); buyLive(); ctoLive() }

  // ---------------------------------------------------------------- the runner
  let R = null   // { mint, c, dev, wallets, ownIn, ownOut, lastOutside, t0, timer, done: {}, busy }
  const log = (t, sigs) => { const el = $('tkLog'); if (!el) return; el.insertAdjacentHTML('afterbegin', `<div><b>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</b> ${esc(t)}${(sigs || []).slice(0, 2).map((s) => ` <a href="https://solscan.io/tx/${esc(s)}" target="_blank" rel="noopener">tx ↗</a>`).join('')}</div>`) }
  function live(state) {
    const on = !!R; if (!$('tkLive')) return
    $('tkLive').hidden = !on; $('tkDump').hidden = !on
    if (on && state) $('tkTxt').innerHTML = `Watching <b>$${esc(R.sym || '')}</b> · MC <b>${state.mcSol != null ? (usd() ? '$' + ((state.mcSol * usd()) / 1000).toFixed(1) + 'K' : state.mcSol.toFixed(1) + ' SOL') : '–'}</b> · outside buys <b>${Math.max(0, R.outside).toFixed(3)} SOL</b>`
  }
  const any = (c) => c.dev.on || c.dump.on || c.counter.on || c.stopBuy.on || c.buy.on || c.snipe.on
  function start({ mint, sym, devSecret, wallets, ownIn, manual }) {
    const c = cfg(); if (!any(c)) { if (manual) log('Turn on at least one task first'); return }
    stop()
    const buyers = c.buy.on ? groupSecrets(c.buy.group) : [], snipers = c.snipe.on ? groupSecrets(c.snipe.group) : []
    if (c.snipe.on && !snipers.length) log(c.snipe.group ? `The group ${c.snipe.group} has no wallets with keys in this browser` : 'Sniper: pick a group of wallets')
    if (c.buy.on && !buyers.length) log(c.buy.group ? `The group ${c.buy.group} has no wallets with keys in this browser` : 'Buy task: pick a group of wallets')
    // every wallet the tasks may sell from: the launch wallets plus the Buy task's (once each)
    const all = [...(wallets || [])]; for (const k of [...snipers, ...buyers]) if (!all.some((x) => kpAddr(x) === kpAddr(k))) all.push(k)
    R = { mint, sym, c, dev: devSecret || null, wallets: all, ownIn: ownIn || 0, ownOut: 0, outside: 0, lastOutside: 0, t0: Date.now(), done: {}, busy: false,
      buy: c.buy.on && buyers.length ? { list: buyers, i: 0, n: 0, spent: 0, nextAt: Date.now() + 400, paused: false, done: false } : null,
      snipe: c.snipe.on && snipers.length ? { list: snipers, at: Date.now() + Math.max(0, +c.snipe.delayMs || 0), tries: 0, done: false } : null }
    log(`Tasks running on $${sym || mint.slice(0, 4)}${c.dev.on && !devSecret ? ' · the dev wallet is Phantom, so it will not be sold by itself' : ''}`)
    R.timer = setInterval(tick, 1000); tick(); live(); buyLive()
  }
  function stop(why) { if (!R) return; clearInterval(R.timer); log('Tasks stopped' + (why ? ': ' + why : '')); R = null; live(); buyLive() }
  // the Buy task's line while it runs: progress, spent, Pause / Resume / Stop
  function buyLive() {
    const el = $('tkBuy'); if (!el) return; const B = R?.buy; el.hidden = !B; if (!B) return
    // built once, then only the text and the bar change, so a click on Pause is never lost to a redraw
    if (!el.querySelector('#tkBuyTxt')) el.innerHTML = `<span id="tkBuyTxt"></span><span class="sp"></span><button class="btn sm ghost" id="tkPause" type="button">Pause</button><button class="btn sm ghost" id="tkBuyStop" type="button">Stop buying</button><span class="bar"><i id="tkBuyBar"></i></span>`
    const c = R.c.buy, total = B.list.length * Math.max(1, c.rounds | 0), st = B.done ? 'finished' : B.paused ? 'paused' : 'buying'
    $('tkBuyTxt').innerHTML = `Buy task ${st}: <b>${B.n}</b> of <b>${total}</b> buys · <b>${B.spent.toFixed(3)}</b> / ${c.budget} SOL`
    $('tkBuyBar').style.width = Math.min(100, (B.n / total) * 100) + '%'
    $('tkPause').textContent = B.paused ? 'Resume' : 'Pause'; $('tkPause').hidden = $('tkBuyStop').hidden = !!B.done
  }
  // ---------------------------------------------------------------- CTO: watch a dev wallet for its next pump.fun coin
  const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
  const rpcCall = async (method, params) => {
    for (const u of ['/api/h/rpc', (typeof st !== 'undefined' && st?.settings?.rpc) || '', 'https://solana-rpc.publicnode.com'].filter(Boolean)) {
      try { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }); const j = await r.json(); if (j.result !== undefined) return j.result } catch {}
    }
    throw new Error('could not read Solana')
  }
  let W = null   // { dev, until, seen: Set, timer, busy }
  function ctoLive() {
    const el = $('tkCtoLive'); if (!el) return; el.hidden = !W; if (!W) return
    const left = Math.max(0, Math.round((W.until - Date.now()) / 60000))
    el.innerHTML = `<span>CTO: watching <b>${W.dev.slice(0, 4)}…${W.dev.slice(-4)}</b> for its next coin · ${left} min left</span><span class="sp"></span><button class="btn sm ghost" id="tkCtoMore" type="button">+1 hour</button><button class="btn sm ghost" id="tkCtoStop" type="button">Stop</button>`
  }
  async function watch(dev) {
    unwatch(); const c = cfg(); if (!any(c)) return log('Turn on at least one task first (a Sniper fires the moment the coin is created)')
    let seen = new Set(); try { (await rpcCall('getSignaturesForAddress', [dev, { limit: 20 }])).forEach((x) => seen.add(x.signature)) } catch (e) { return log('CTO: ' + e.message) }
    W = { dev, until: Date.now() + 3600e3, seen, busy: false }
    log(`CTO: watching ${dev.slice(0, 4)}…${dev.slice(-4)} for an hour`); ctoLive()
    W.timer = setInterval(async () => {
      if (!W || W.busy) return; if (Date.now() > W.until) return unwatch('the hour is up')
      W.busy = true
      try {
        const sigs = (await rpcCall('getSignaturesForAddress', [W.dev, { limit: 10 }])).filter((x) => !W.seen.has(x.signature) && !x.err)
        for (const x of sigs.reverse()) {
          W.seen.add(x.signature)
          const tx = await rpcCall('getTransaction', [x.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]).catch(() => null)
          const logs = tx?.meta?.logMessages || []; if (!logs.some((l) => /Instruction: Create/.test(l))) continue
          const ix = (tx.transaction?.message?.instructions || []).find((i) => i.programId === PUMP && Array.isArray(i.accounts))
          const mint = ix?.accounts?.[0]; if (!mint) continue
          log(`CTO: ${W.dev.slice(0, 4)}…${W.dev.slice(-4)} created ${mint.slice(0, 4)}…${mint.slice(-4)}: tasks start`)
          unwatch(); start({ mint, sym: '', devSecret: null, wallets: [], ownIn: 0, manual: true }); return
        }
      } catch {}
      if (W) { W.busy = false; ctoLive() }
    }, 1500)
  }
  function unwatch(why) { if (!W) return; clearInterval(W.timer); if (why) log('CTO watch ended: ' + why); W = null; ctoLive() }
  // the sniper: every wallet of its group in one Jito bundle (packed into up to 5 transactions), retried if it fails
  async function snipeStep() {
    const S = R.snipe, c = R.c.snipe, lo = Math.max(0, +c.each || 0), hi = +c.max > lo ? +c.max : lo
    const wallets = S.list.map((secret) => ({ secret, sol: Math.round((lo + Math.random() * (hi - lo)) * 1e4) / 1e4 })).filter((w) => w.sol >= 0.001)
    R.busy = true; S.tries++
    try {
      const r = await PumpLaunch.buyBundle({ mint: R.mint, wallets, ...sp() }), sol = wallets.reduce((a, w) => a + w.sol, 0)
      if (R) { R.ownIn += sol; S.done = true }
      log(`Sniper: ${wallets.length} wallet${wallets.length === 1 ? '' : 's'} bought ${sol.toFixed(4)} SOL together`, r.sigs)
    } catch (e) {
      const more = S.tries <= (Math.max(0, +c.retries | 0))
      log(`Sniper try ${S.tries} failed: ${String(e.message || e).slice(0, 100)}${more ? ' · trying again' : ''}`)
      if (more) S.at = Date.now() + 600; else S.done = true
    }
    if (R) R.busy = false
  }
  // sell the dev wallet now (keybinds): pct of what it holds
  async function devSell(pct = 100) {
    if (!R) return window.dzzToast?.('No tasks are running on a coin')
    if (!R.dev) return window.dzzToast?.('The dev wallet is Phantom: sell it from Phantom')
    await sell([{ secret: R.dev, pct }], `Dev sell ${pct}%`)
  }
  // one buy from the next wallet in the list, then a random wait
  async function buyStep(s) {
    const B = R.buy, c = R.c.buy, total = B.list.length * Math.max(1, c.rounds | 0), mcK = s.mcSol != null && usd() ? (s.mcSol * usd()) / 1000 : null
    const why = B.n >= total ? 'every round done' : B.spent >= c.budget - 1e-9 ? 'budget reached' : c.stopK && mcK != null && mcK >= c.stopK ? `market cap reached $${c.stopK}K` : c.stopOut && R.outside >= c.stopOut ? `outside buys reached ${c.stopOut} SOL` : R.done.stopBuy ? 'Stop buying mark reached' : ''
    if (why) { B.done = true; log('Buy task finished: ' + why); return buyLive() }
    const lo = Math.max(0, +c.each || 0), hi = +c.max > lo ? +c.max : lo
    let sol = Math.round(Math.min(lo + Math.random() * (hi - lo), c.budget - B.spent) * 1e4) / 1e4; if (sol < 0.001) { B.done = true; log('Buy task finished: budget reached'); return buyLive() }
    const secret = B.list[B.i % B.list.length]; B.i++; B.n++
    R.busy = true
    try {
      const r = await PumpLaunch.buyBundle({ mint: R.mint, wallets: [{ secret, sol }], ...sp() })
      if (R) { R.ownIn += sol; B.spent += sol }
      log(`Buy ${B.n}: ${sol} SOL from ${kpAddr(secret).slice(0, 4)}…${kpAddr(secret).slice(-4)}`, r.sigs)
    } catch (e) { log(`Buy ${B.n} failed: ${String(e.message || e).slice(0, 110)}`) }
    if (R) { R.busy = false; const g0 = Math.max(0, +c.gapMin || 0), g1 = Math.max(g0, +c.gapMax || g0); B.nextAt = Date.now() + (g0 + Math.random() * (g1 - g0)) * 1000; buyLive() }
  }
  async function sell(list, what) {
    if (!list.length) return
    R.busy = true
    try {
      const r = await PumpLaunch.sellBundle({ mint: R.mint, wallets: list, ...sp(), slippage: Math.max(30, sp().slippage) })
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
    if (R.snipe && !R.snipe.done && Date.now() >= R.snipe.at) await snipeStep()
    if (!R) return
    if (R.buy && !R.buy.done && !R.buy.paused && Date.now() >= R.buy.nextAt) await buyStep(s)
    if (!R) return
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
  async function dumpAll(ask = true) {
    if (!R) return window.dzzToast?.('No tasks are running on a coin')
    if (ask && !(await (window.dzzAsk?.('Dump everything?', 'Every launch wallet sells all of this coin now.', 'Dump all') ?? Promise.resolve(confirm('Dump everything?'))))) return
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
  window.DzzTasks = { start, stop, running: () => (R ? { mint: R.mint, outside: R.outside, buy: R.buy && { n: R.buy.n, spent: R.buy.spent, paused: R.buy.paused, done: R.buy.done } } : null), pauseBuy: () => { if (R?.buy && !R.buy.done) { R.buy.paused = !R.buy.paused; log(R.buy.paused ? 'Buy task paused' : 'Buy task resumed'); buyLive() } }, devSell, speed: () => sp(), watch, unwatch, stopBuy: () => { if (R?.buy) { R.buy.done = true; buyLive() } }, dumpAll: (ask = true) => dumpAll(ask) }
})()
