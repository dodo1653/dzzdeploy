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
  // every task trade: the lowest Jito tip that lands (the kit reads the live tip floor), 20 % slippage on buys, 30 % on sells
  const sp = () => ({ slippage: 20 })
  try { localStorage.removeItem('dzz-task-speed') } catch {}
  const usd = () => window.dzzSolUsd || (typeof solUsd === 'number' && solUsd) || 0

  // ---------------------------------------------------------------- the card
  const stEl = document.createElement('style')
  stEl.textContent = `
/* Tasks card: the same type, rows, switches and fields as Settings, packed tight (user 2026-12-21: too much scrolling):
   one-line rows (the description is cut, full text on hover), Buy and Sell side by side when the card is wide */
#tkCard { font-family: var(--ui); container-type: inline-size; }
.tk-card { display: grid; gap: 12px; }
.tk-cols { display: grid; gap: 12px; }
@container (min-width: 720px) { .tk-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; } .tk-runs { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.tk-sec { display: grid; gap: 4px; }
.tk-sec > h4 { margin: 0 0 2px; font: 500 11px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-sec > h4 span { margin-left: 6px; text-transform: none; letter-spacing: 0; font-weight: 400; opacity: .8; }
.tk-r { padding: 8px 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--s1); transition: border-color .25s ease; }
.tk-r.on { border-color: rgba(var(--acc-rgb), .35); }
.tk-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.tk-t { min-width: 0; } .tk-t b { display: block; font: 500 13.5px/18px var(--ui); color: var(--ink); }
.tk-t small { display: block; font: 400 11.5px/16px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-sw { position: relative; width: 32px; height: 18px; flex: none; cursor: pointer; }
.tk-sw input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; z-index: 1; }
.tk-sw i { position: absolute; inset: 0; border-radius: 999px; background: #2a2b30; transition: background .2s; }
.tk-sw i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #9aa0a3; transition: transform .2s cubic-bezier(.2,.8,.2,1), background .2s; }
.tk-sw input:checked + i { background: var(--acc); } .tk-sw input:checked + i::after { transform: translateX(14px); background: #fff; }
.tk-sw input:focus-visible + i { box-shadow: 0 0 0 2px rgba(var(--acc-rgb), .5); }
.tk-grid { display: none; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
@container (min-width: 520px) and (max-width: 719px) { .tk-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.tk-r.on .tk-grid, .tk-r.open .tk-grid { display: grid; }
.tk-f { display: grid; gap: 3px; min-width: 0; align-content: start; } .tk-f.wide { grid-column: span 2; }
.tk-f .l { font: 400 11.5px/14px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-in { display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 9px; border-radius: 7px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); box-sizing: border-box; min-width: 0; transition: border-color .2s; }
.tk-in:focus-within, .tk-f select:focus, .tk-run input:focus { border-color: rgba(var(--acc-rgb), .6); }
.tk-in input { flex: 1; min-width: 0; width: 100%; height: 100%; padding: 0; border: 0; outline: 0; background: none; color: var(--ink); font: 400 13px/18px var(--ui); font-variant-numeric: tabular-nums; -moz-appearance: textfield; }
.tk-in input::-webkit-inner-spin-button, .tk-in input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
.tk-in input::placeholder, .tk-run input::placeholder { color: var(--t3); opacity: .7; }
.tk-in em { flex: none; font: 400 11.5px/14px var(--ui); font-style: normal; color: var(--t3); }
.tk-pair { display: flex; align-items: center; gap: 6px; } .tk-pair .tk-in { flex: 1; } .tk-pair > i { font: 400 11.5px/14px var(--ui); font-style: normal; color: var(--t3); }
.tk-f select { width: 100%; height: 32px; padding: 0 8px; border-radius: 7px; border: 1px solid var(--line); background: #161618; color: var(--ink); font: 400 13px/18px var(--ui); outline: 0; box-sizing: border-box; }
.tk-runs { display: grid; gap: 6px; }
.tk-run { display: flex; gap: 6px; align-items: center; }
.tk-run input { flex: 1; min-width: 0; height: 32px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); color: var(--ink); font: 400 13px/18px var(--ui); outline: 0; box-sizing: border-box; }
.tk-run .btn { height: 32px; min-width: 64px; justify-content: center; }
.tk-live, .tk-buy { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 10px; border-radius: 8px; font: 400 13px/18px var(--ui); color: var(--t2); }
.tk-live { background: rgba(var(--acc-rgb), .07); border: 1px solid rgba(var(--acc-rgb), .3); }
.tk-buy { border: 1px solid var(--line); background: var(--s1); }
.tk-live b, .tk-buy b { font: 500 13px/18px var(--ui); font-variant-numeric: tabular-nums; color: var(--ink); }
.tk-live i { width: 7px; height: 7px; border-radius: 50%; background: var(--acc); animation: blink 1s infinite; }
.tk-live .sp, .tk-buy .sp { flex: 1; } .tk-buy .btn[hidden] { display: none !important; }
.tk-buy .bar { flex-basis: 100%; height: 3px; border-radius: 3px; background: #1f2024; overflow: hidden; } .tk-buy .bar i { display: block; height: 100%; background: var(--acc); transition: width .6s ease; }
.tk-stat { display: grid; gap: 6px; } .tk-stat:not(:has(> :not([hidden]))) { display: none; }
.tk-log { max-height: 96px; overflow: auto; font: 400 12px/18px var(--ui); font-variant-numeric: tabular-nums; color: var(--t3); } .tk-log:empty { display: none; }
.tk-log div b { color: var(--t2); font-weight: 500; margin-right: 4px; } .tk-log a { color: var(--t3); }
.tk-note { font: 400 12px/16px var(--ui); color: var(--t3); }
.view[data-view="launch"] .lx-main { padding-bottom: 48px !important; }
`
  document.head.appendChild(stEl)
  function cardHtml() {
    const c = cfg()
    const sw = (k) => `<label class="tk-sw" title="On / off"><input type="checkbox" data-t="${k}.on"${c[k].on ? ' checked' : ''}><i></i></label>`
    const inp = (k, f, v, unit = '', ph = '') => `<span class="tk-in"><input type="number" step="any" min="0" data-t="${k}.${f}" value="${v}"${ph ? ` placeholder="${ph}"` : ''}>${unit ? `<em>${unit}</em>` : ''}</span>`
    const fld = (label, inner, wide) => `<label class="tk-f${wide ? ' wide' : ''}"><span class="l">${label}</span>${inner}</label>`
    const pair = (k, a, b, va, vb, unit) => `<span class="tk-pair">${inp(k, a, va, unit)}<i>to</i>${inp(k, b, vb, unit, 'same')}</span>`
    const task = (k, title, sub, fields) => `<div class="tk-r${c[k].on ? ' on' : ''}"><div class="tk-top"><div class="tk-t" title="${sub.replace(/"/g, '&quot;')}"><b>${title}</b><small>${sub}</small></div>${sw(k)}</div><div class="tk-grid">${fields}</div></div>`
    const sel = (k, f, opts) => `<select data-t="${k}.${f}">${opts.map(([v, t]) => `<option value="${v}"${c[k][f] === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`
    return `<div class="card-h"><h3>Tasks</h3><span class="sub">run from the moment the coin is live, while this tab is open</span><span class="end"><button class="btn sm" id="tkDump" type="button" hidden>Dump all</button></span></div>
      <div class="tk-card">
        <div class="tk-stat"><div class="tk-live" id="tkLive" hidden><i></i><span id="tkTxt"></span><span class="sp"></span><button class="btn sm ghost" id="tkStop" type="button">Stop tasks</button></div>
        <div class="tk-buy" id="tkBuy" hidden></div><div class="tk-buy" id="tkCtoLive" hidden></div></div>
        <div class="tk-cols"><div class="tk-sec"><h4>Buy</h4>
          ${task('snipe', 'Sniper', 'The wallets of a group buy together the moment the coin is live, in one Jito bundle', `
            ${fld('Wallets', `<select data-t="snipe.group">${groupOpts(c.snipe.group)}</select>`)}
            ${fld('SOL each', pair('snipe', 'each', 'max', c.snipe.each, c.snipe.max || '', ''), true)}
            ${fld('Delay after live', inp('snipe', 'delayMs', c.snipe.delayMs, 'ms'))}
            ${fld('Retries if it fails', inp('snipe', 'retries', c.snipe.retries))}`)}
          ${task('buy', 'Buy task', 'The wallets of a group buy one after another, from the moment the coin is live', `
            ${fld('Wallets', `<select data-t="buy.group">${groupOpts(c.buy.group)}</select>`)}
            ${fld('SOL a buy', pair('buy', 'each', 'max', c.buy.each, c.buy.max || '', ''), true)}
            ${fld('Wait between buys', pair('buy', 'gapMin', 'gapMax', c.buy.gapMin, c.buy.gapMax, 's'), true)}
            ${fld('Rounds', inp('buy', 'rounds', c.buy.rounds))}
            ${fld('Budget', inp('buy', 'budget', c.buy.budget, 'SOL'))}
            ${fld('Stop at market cap', inp('buy', 'stopK', c.buy.stopK || '', '$K', 'off'))}
            ${fld('Stop at outside buys', inp('buy', 'stopOut', c.buy.stopOut || '', 'SOL', 'off'))}`)}
          ${task('stopBuy', 'Stop buying', 'Launch buys still to come (Blocks / Spread) are dropped once outside buyers come in', `
            ${fld('When outside buyers put in', inp('stopBuy', 'sol', c.stopBuy.sol, 'SOL'))}`)}
        </div>
        <div class="tk-sec"><h4>Sell</h4>
          ${task('dev', 'Sell the dev wallet', "A dzz wallet only: Phantom can't sign by itself", `
            ${fld('When', sel('dev', 'when', [['time', 'After a time'], ['mc', 'At a market cap']]))}
            ${c.dev.when === 'time' ? fld('After', inp('dev', 'secs', c.dev.secs, 's')) : fld('At market cap', inp('dev', 'mcK', c.dev.mcK, '$K'))}
            ${fld('Sell', inp('dev', 'pct', c.dev.pct, '%'))}`)}
          ${task('dump', 'Dump everything', 'Once outside buyers put this much in, every launch wallet sells all', `
            ${fld('When outside buyers put in', inp('dump', 'sol', c.dump.sol, 'SOL'))}`)}
          ${task('counter', 'Counter-sell', 'Each outside buy sells this share of its value back, largest holder first', `
            ${fld('Sell back', inp('counter', 'pct', c.counter.pct, '%'))}
            ${fld('From market cap', inp('counter', 'fromK', c.counter.fromK, '$K'))}
            ${fld('Buys of at least', inp('counter', 'min', c.counter.min, 'SOL'))}`)}
        </div></div>
        <div class="tk-sec"><h4>Without launching <span>tasks on a live coin, or on the next coin a dev wallet makes (CTO)</span></h4>
          <div class="tk-r tk-wl"><div class="tk-runs">
            <div class="tk-run" id="tkRun"><input id="tkCa" placeholder="Live coin address" spellcheck="false" autocomplete="off"><button class="btn sm" id="tkGo" type="button">Start</button></div>
            <div class="tk-run" id="tkCtoRow"><input id="tkCto" placeholder="Dev wallet to watch (CTO, 1 hour)" spellcheck="false" autocomplete="off"><button class="btn sm" id="tkWatch" type="button">Watch</button></div></div></div>
        </div>
        <div class="tk-log" id="tkLog"></div>
      </div>`
  }
  // the wallet groups (Wallets page) for the Buy task, and their keys
  const groupOpts = (cur) => { const g = window.DzzWalletGroups?.groups() || []; return `<option value="">pick a group</option>` + g.map((x) => `<option value="${esc(x)}"${x === cur ? ' selected' : ''}>${esc(x)} · ${window.DzzWalletGroups.inGroup(x).length}</option>`).join('') }
  const groupSecrets = (g) => { if (!g) return []; const want = new Set(window.DzzWalletGroups?.inGroup(g) || []); return ((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => want.has(w.publicKey) && w.secretKey && !w.archived).map((w) => w.secretKey) }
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
    card.addEventListener('click', (e) => {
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
  // a timer that keeps its pace in a background tab: a tiny worker posts the ticks (Chrome slows page timers to 1/s when the tab is
  // hidden, and to about once a minute after 5 minutes). The page's own interval runs too, as a fallback; fn dedupes close calls.
  function every(ms, fn) {
    let last = 0, w = null
    const run = () => { const now = Date.now(); if (now - last < ms * 0.6) return; last = now; try { fn() } catch {} }
    try { w = new Worker(URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' }))); w.onmessage = run; w.onerror = () => { try { w.terminate() } catch {} w = null } } catch { w = null }
    const t = setInterval(run, ms)
    return { stop() { clearInterval(t); try { w?.terminate() } catch {} } }
  }
  let R = null   // { mint, sym, c, dev, wallets, base, ownIn, ownOut, outside, lastOutside, t0, done: {}, lock: { buy, sell }, buy, snipe }
  const log = (t, sigs) => { const el = $('tkLog'); if (!el) return; el.insertAdjacentHTML('afterbegin', `<div><b>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</b> ${esc(t)}${(sigs || []).slice(0, 2).map((s) => ` <a href="https://solscan.io/tx/${esc(s)}" target="_blank" rel="noopener">tx ↗</a>`).join('')}</div>`) }
  const tipNote = (r) => (r?.tip ? ` · tip ${(r.tip / 1e9).toFixed(6)} SOL${r.tipSource ? ' (' + r.tipSource + ')' : ''}` : '')
  function live(state) {
    const on = !!R; if (!$('tkLive')) return
    $('tkLive').hidden = !on; $('tkDump').hidden = !on
    if (on && state) $('tkTxt').innerHTML = `Watching <b>$${esc(R.sym || '')}</b> · MC <b>${state.mcSol != null ? (usd() ? '$' + ((state.mcSol * usd()) / 1000).toFixed(1) + 'K' : state.mcSol.toFixed(1) + ' SOL') : '–'}</b> · outside buys <b>${Math.max(0, R.outside).toFixed(3)} SOL</b>`
  }
  const any = (c) => c.dev.on || c.dump.on || c.counter.on || c.stopBuy.on || c.buy.on || c.snipe.on
  // manual: a coin that is already live (or a CTO coin): what is already in its curve is not "outside", only what comes after
  function start({ mint, sym, devSecret, wallets, ownIn, manual }) {
    const c = cfg(); if (!any(c)) { if (manual) log('Turn on at least one task first'); return }
    stop()
    const buyers = c.buy.on ? groupSecrets(c.buy.group) : [], snipers = c.snipe.on ? groupSecrets(c.snipe.group) : []
    if (c.snipe.on && !snipers.length) log(c.snipe.group ? `The group ${c.snipe.group} has no wallets with keys in this browser` : 'Sniper: pick a group of wallets')
    if (c.buy.on && !buyers.length) log(c.buy.group ? `The group ${c.buy.group} has no wallets with keys in this browser` : 'Buy task: pick a group of wallets')
    // every wallet the tasks may sell from: the launch wallets plus the Sniper's and the Buy task's (once each)
    const all = [...(wallets || [])]; for (const k of [...snipers, ...buyers]) if (!all.some((x) => kpAddr(x) === kpAddr(k))) all.push(k)
    R = { mint, sym, c, dev: devSecret || null, wallets: all, base: manual ? null : 0, ownIn: ownIn || 0, ownOut: 0, outside: 0, lastOutside: 0, t0: Date.now(), done: {}, lock: { buy: false, sell: false }, fails: {},
      buy: c.buy.on && buyers.length ? { list: buyers, i: 0, n: 0, spent: 0, nextAt: Date.now() + 400, paused: false, done: false } : null,
      snipe: c.snipe.on && snipers.length ? { list: snipers, at: Date.now() + Math.max(0, +c.snipe.delayMs || 0), tries: 0, done: false } : null }
    log(`Tasks running on $${sym || mint.slice(0, 4)}${c.dev.on && !devSecret ? ' · the dev wallet is Phantom, so it will not be sold by itself' : ''}${manual ? ' · outside buys count from now' : ''}`)
    R.timer = every(1000, tick); tick(); live(); buyLive()
  }
  function stop(why) { if (!R) return; R.timer?.stop(); log('Tasks stopped' + (why ? ': ' + why : '')); R = null; live(); buyLive() }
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
  // pump.fun's create and create_v2 instruction tags (pump-sdk 4.1.0 IDL); the mint is the first account of both
  const CREATE_TAGS = ['181ec828051c0777', 'd6904cec5f8b31b4']
  const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const hex8 = (s) => { let n = 0n; for (const ch of String(s || '')) { const i = B58.indexOf(ch); if (i < 0) return ''; n = n * 58n + BigInt(i) } let h = n.toString(16); if (h.length % 2) h = '0' + h; let z = ''; for (const ch of String(s)) { if (ch !== '1') break; z += '00' } return (z + h).slice(0, 16) }
  // a pump.fun create in this transaction (top level or inside another program), and the mint it made
  function createdMint(tx) {
    const ixs = [...(tx?.transaction?.message?.instructions || []), ...(tx?.meta?.innerInstructions || []).flatMap((x) => x.instructions || [])]
    for (const i of ixs) if (i.programId === PUMP && Array.isArray(i.accounts) && i.accounts.length && CREATE_TAGS.includes(hex8(i.data))) return i.accounts[0]
    return null
  }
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
    W = { dev, until: Date.now() + 3600e3, seen, busy: false, tries: {} }
    log(`CTO: watching ${dev.slice(0, 4)}…${dev.slice(-4)} for an hour`); ctoLive()
    W.timer = every(1500, async () => {
      if (!W || W.busy) return; if (Date.now() > W.until) return unwatch('the hour is up')
      W.busy = true
      try {
        const sigs = (await rpcCall('getSignaturesForAddress', [W.dev, { limit: 10 }])).filter((x) => !W.seen.has(x.signature) && !x.err)
        for (const x of sigs.reverse()) {
          // version 1: pump.fun sends its creates as v1 transactions now; an unreadable one is tried again (up to 5 times), not skipped
          const tx = await rpcCall('getTransaction', [x.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]).catch(() => null)
          if (!tx) { W.tries[x.signature] = (W.tries[x.signature] || 0) + 1; if (W.tries[x.signature] >= 5) W.seen.add(x.signature); continue }
          W.seen.add(x.signature)
          const mint = createdMint(tx); if (!mint) continue
          log(`CTO: ${W.dev.slice(0, 4)}…${W.dev.slice(-4)} created ${mint.slice(0, 4)}…${mint.slice(-4)}: tasks start`)
          unwatch(); start({ mint, sym: '', devSecret: null, wallets: [], ownIn: 0, manual: true }); return
        }
      } catch {}
      if (W) { W.busy = false; ctoLive() }
    })
  }
  function unwatch(why) { if (!W) return; W.timer?.stop(); if (why) log('CTO watch ended: ' + why); W = null; ctoLive() }
  // the sniper: every wallet of its group at once (Jito bundles of up to 5 transactions), retried if nothing landed
  async function snipeStep() {
    const S = R.snipe, c = R.c.snipe, lo = Math.max(0, +c.each || 0), hi = +c.max > lo ? +c.max : lo
    const wallets = S.list.map((secret) => ({ secret, sol: Math.round((lo + Math.random() * (hi - lo)) * 1e4) / 1e4 })).filter((w) => w.sol >= 0.001)
    S.tries++
    try {
      const r = await PumpLaunch.buyBundle({ mint: R.mint, wallets, ...sp(), task: true })
      const ok = (r.results || []).filter((x) => x.ok), sol = ok.reduce((a, x) => a + (x.sol || 0), 0)
      if (R) S.done = true
      log(`Sniper: ${ok.length} of ${wallets.length} wallet${wallets.length === 1 ? '' : 's'} bought ${sol.toFixed(4)} SOL${tipNote(r)}`, r.sigs)
    } catch (e) {
      const more = S.tries <= (Math.max(0, +c.retries | 0))
      log(`Sniper try ${S.tries} failed: ${String(e.message || e).slice(0, 100)}${more ? ' · trying again' : ''}`)
      if (more) S.at = Date.now() + 600; else S.done = true
    }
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
    try {
      const r = await PumpLaunch.buyBundle({ mint: R.mint, wallets: [{ secret, sol }], ...sp(), task: true })
      if (R) B.spent += sol
      log(`Buy ${B.n}: ${sol} SOL from ${kpAddr(secret).slice(0, 4)}…${kpAddr(secret).slice(-4)}${tipNote(r)}`, r.sigs)
    } catch (e) { log(`Buy ${B.n} failed: ${String(e.message || e).slice(0, 110)}`) }
    if (R && R.buy === B) { const g0 = Math.max(0, +c.gapMin || 0), g1 = Math.max(g0, +c.gapMax || g0); B.nextAt = Date.now() + (g0 + Math.random() * (g1 - g0)) * 1000; buyLive() }
  }
  // a sell from your wallets, tried up to `tries` times: each try re-reads what they hold and re-quotes the curve, and only the
  // wallets that still hold some go again. -> true when every wallet that held some has sold (or none held any)
  async function sell(list, what, tries = 3) {
    if (!list.length || !R) return !list.length
    const mint = R.mint
    let left = list, last = ''
    for (let t = 1; t <= tries && left.length; t++) {
      try {
        const r = await PumpLaunch.sellBundle({ mint, wallets: left, ...sp(), slippage: Math.max(30, sp().slippage) })
        const sold = r.sold || [], sol = sold.reduce((a, x) => a + (x.sol || 0), 0), bad = (r.results || []).filter((x) => !x.ok)
        if (sold.length || !r.results?.length) log(`${what}: ${r.results?.length ? `sold from ${sold.length} wallet${sold.length === 1 ? '' : 's'}, about ${sol.toFixed(4)} SOL` : 'nothing left to sell'}${tipNote(r)}`, r.sigs)
        if (!bad.length) return true
        const badSet = new Set(bad.map((x) => x.address)); left = left.filter((x) => badSet.has(kpAddr(x.secret))); last = bad[0].error
      } catch (e) { last = String(e.message || e) }
      if (!R || R.mint !== mint) return false
      if (t < tries) { log(`${what}: try ${t} did not land (${last.slice(0, 90)}) · trying again`); await sleep(1200) }
    }
    log(`${what} FAILED after ${tries} tries: ${last.slice(0, 120)}. Tasks keep running; press Dump all to try again`)
    window.dzzToast?.(`${what} failed after ${tries} tries`, true)
    return false
  }
  const launchWallets = () => [...(R.dev ? [R.dev] : []), ...R.wallets]
  // the tick reads the coin, then starts what is due. Buys and sells each have their own lock, so a buy that is still landing never
  // holds back a Dump or a Dev sell.
  let ticking = false
  async function tick() {
    if (!R || ticking) return
    ticking = true
    let s; try { s = await PumpLaunch.curveState(R.mint) } catch { ticking = false; return }
    ticking = false
    if (!R || !s) return
    if (s.complete) return stop('the coin left its curve')
    if (s.sol === false) return stop('this coin is paired with a token, not SOL: tasks work on SOL-paired pump.fun coins only')
    if (R.base == null) R.base = s.realSol   // a coin already live: its curve so far is the starting line
    // outside = SOL in the curve your wallets did not put there, since the tasks started (fees taken off your buys, sells added back)
    R.outside = s.realSol - R.base - R.ownIn * 0.988 + R.ownOut
    live(s)
    const c = R.c, mcK = s.mcSol != null && usd() ? (s.mcSol * usd()) / 1000 : null, L = R.lock, run = (k, f) => { L[k] = true; Promise.resolve().then(f).catch(() => {}).finally(() => { if (R) R.lock[k] = false }) }
    if (c.stopBuy.on && !R.done.stopBuy && R.outside >= c.stopBuy.sol) { R.done.stopBuy = true; log(`Outside buys reached ${c.stopBuy.sol} SOL: buys still to come are dropped`) }
    // sells first: Dump, then the dev wallet, then counter-sells (one sell at a time)
    if (!L.sell) {
      if (c.dump.on && !R.done.dump && R.outside >= c.dump.sol) {
        const mine = R
        run('sell', async () => { const ok = await sell(launchWallets().map((secret) => ({ secret, pct: 100 })), 'Dump'); if (R !== mine) return; if (ok) { R.done.dump = true; stop('dumped') } else R.done.dump = 'failed' })
      } else if (c.dev.on && !R.done.dev && R.dev && (c.dev.when === 'time' ? Date.now() - R.t0 >= c.dev.secs * 1000 : mcK != null && mcK >= c.dev.mcK)) {
        run('sell', async () => { const ok = await sell([{ secret: R.dev, pct: c.dev.pct }], 'Dev sell'); if (R) R.done.dev = ok ? true : 'failed' })
      } else if (c.counter.on) {
        const d = R.outside - R.lastOutside
        if (d > 0 && d >= c.counter.min && (mcK == null || mcK >= c.counter.fromK) && s.mcSol) {
          R.lastOutside = R.outside
          const valueSol = (d * c.counter.pct) / 100, perToken = s.mcSol / 1e15   // SOL per raw unit (1B supply, 6 decimals)
          run('sell', async () => {
            if (!R) return
            const ws = launchWallets(), held = await PumpLaunch.holdings(R.mint, ws.map((x) => kpAddr(x)))
            const order = ws.map((secret) => ({ secret, have: held[kpAddr(secret)] || 0n })).filter((x) => x.have > 0n).sort((a, b) => (b.have > a.have ? 1 : -1))
            let left = BigInt(Math.floor(valueSol / perToken)); const list = []
            for (const x of order) { if (left <= 0n) break; const t = x.have < left ? x.have : left; list.push({ secret: x.secret, tokens: t.toString() }); left -= t }
            if (list.length) await sell(list, `Counter-sell of ${d.toFixed(3)} SOL bought`, 2)
          })
        } else if (d < 0) R.lastOutside = R.outside
      }
    }
    if (!L.buy) {
      if (R.snipe && !R.snipe.done && Date.now() >= R.snipe.at) run('buy', snipeStep)
      else if (R.buy && !R.buy.done && !R.buy.paused && Date.now() >= R.buy.nextAt) run('buy', () => buyStep(s))
    }
  }
  // the address of a 64-byte secret (its last 32 bytes are the public key)
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  function kpAddr(secret) { if (secret._a) return secret._a; const b = Array.from(secret).slice(32, 64); let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const x of b) { if (x) break; s = '1' + s } try { Object.defineProperty(secret, '_a', { value: s }) } catch {} return s }
  async function dumpAll(ask = true) {
    if (!R) return window.dzzToast?.('No tasks are running on a coin')
    if (ask && !(await (window.dzzAsk?.('Dump everything?', 'Every launch wallet sells all of this coin now.', 'Dump all') ?? Promise.resolve(confirm('Dump everything?'))))) return
    await sell(launchWallets().map((secret) => ({ secret, pct: 100 })), 'Dump all')
  }

  // ---------------------------------------------------------------- hooking the launch and the kit's trades
  // Every buy / sell on the running coin that goes through the kit (the tasks, the launch modes, the Live screen) is counted here,
  // once, from what actually landed: that is what keeps "outside" right.
  function hook() {
    const P = window.PumpLaunch; if (!P || P._tasksHooked) return; P._tasksHooked = true
    const sym = () => ($('sym')?.value || '').trim().replace(/^\$+/, '')
    const solPair = (o) => !o.quoteCoin && (!o.pair || o.pair === 'SOL')
    const wrap = (name, ownOf) => { const f = P[name]; if (!f) return; P[name] = async (o, note) => { const r = await f(o, note); try { if (r?.mint) { if (!solPair(o)) { if (any(cfg())) log('Tasks did not start: this launch is paired with a token, and tasks work on SOL-paired pump.fun coins only') } else start({ mint: r.mint, sym: sym(), devSecret: o.signerSecret || null, wallets: (window.DzzFB?.picked?.() || []).map((x) => x.w.secretKey), ownIn: ownOf(o) }) } } catch {} return r } }
    wrap('launch', (o) => +o.buy || 0)
    wrap('launchFirstBlock', (o) => (+o.buy || 0) + (o.wallets || []).reduce((a, w) => a + (+w.sol || 0), 0))
    const bb = P.buyBundle
    if (bb) P.buyBundle = async (o, note) => {
      // buys planned at launch (Blocks / Spread) and the tasks' own buys stop at the Stop buying mark; a click on the Live screen doesn't
      if (R && R.mint === o.mint && R.done.stopBuy && (o.planned || o.task)) throw new Error('stopped: outside buys reached the Stop buying mark')
      try { const r = await bb(o, note); if (R && R.mint === o.mint) R.ownIn += (r.results || []).filter((x) => x.ok).reduce((a, x) => a + (+x.sol || 0), 0); return r }
      catch (e) { if (R && R.mint === o.mint && e.results) R.ownIn += e.results.filter((x) => x.ok).reduce((a, x) => a + (+x.sol || 0), 0); throw e }
    }
    const sb = P.sellBundle
    // sells: the curve gives up the gross amount (what the wallet gets back plus pump.fun's ~1.25 %)
    if (sb) P.sellBundle = async (o, note) => { const r = await sb(o, note); if (R && R.mint === o.mint) R.ownOut += (r.sold || []).reduce((a, x) => a + (+x.sol || 0), 0) / 0.9875; return r }
  }
  addEventListener('DOMContentLoaded', () => { hook(); setTimeout(mount, 50) })
  addEventListener('hashchange', () => { if (location.hash.startsWith('#launch')) { mount(); paint() } })
  // a different draft picked: its own task settings
  addEventListener('storage', (e) => { if (e.key === 'dzz-launch-active') paint() })
  document.addEventListener('click', (e) => { if (e.target.closest('#lxList [data-id], #lxNew, #lxPlus')) setTimeout(paint, 50) })
  window.DzzTasks = {
    start, stop, running: () => (R ? { mint: R.mint, outside: R.outside, buy: R.buy && { n: R.buy.n, spent: R.buy.spent, paused: R.buy.paused, done: R.buy.done } } : null),
    pauseBuy: () => { if (R?.buy && !R.buy.done) { R.buy.paused = !R.buy.paused; log(R.buy.paused ? 'Buy task paused' : 'Buy task resumed'); buyLive() } },
    devSell, speed: () => sp(), watch, unwatch, stopBuy: () => { if (R?.buy) { R.buy.done = true; buyLive() } }, dumpAll: (ask = true) => dumpAll(ask),
    // trades on the running coin that did NOT go through PumpLaunch.buyBundle / sellBundle (those are counted already): SOL in / out
    noteOwn: ({ buySol = 0, sellSol = 0, mint } = {}) => { if (!R || (mint && mint !== R.mint)) return false; R.ownIn += Math.max(0, +buySol || 0); R.ownOut += Math.max(0, +sellSol || 0) / 0.9875; return true },
    // keybinds when no runner is on a coin: (action: 'dump' | 'dev', pct) => handled? The Live screen sets it.
    onKeyFallback: null,
  }
})()
