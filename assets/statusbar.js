// dzz status bar: a slim strip fixed to the bottom of the page, laid out like BlockX's footer (user, 2026-12-21).
//   left    account status, My coins
//   centre  BTC · SOL · BNB · ETH in their own colours ($46.1K / $59.12 style), from CoinGecko every 60 s (Jupiter for SOL as a fallback)
//   right   this device's address speed (when a page reports it), the connection pill "Stable 89 MS · 144 FPS", Theme
// Pages can report speed with DzzStatus.speed(addressesPerSecond). window.dzzSolUsd holds the SOL price.
;(() => {
  const RPC = 'https://solana-rpc.publicnode.com'
  const TOKENS = [['bitcoin', 'BTC', '#f7931a'], ['solana', 'SOL', '#b98cff'], ['binancecoin', 'BNB', '#f3ba2f'], ['ethereum', 'ETH', '#8fa8ff']]
  const css = document.createElement('style')
  css.textContent = `
.sbar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 45; height: 30px; display: flex; align-items: center; justify-content: space-between; padding: 0 10px; gap: 12px;
  border-top: 1px solid var(--line, rgba(255,255,255,.08)); background: color-mix(in srgb, var(--bg, #0a0a0b) 96%, #fff 4%); font: 500 12px var(--ui, Geist, system-ui, sans-serif); color: var(--t3, #7c8387); }
.sbar .grp { display: flex; align-items: center; gap: 4px; min-width: 0; }
.sbar .mid { position: absolute; left: 50%; top: 0; bottom: 0; transform: translateX(-50%); display: flex; align-items: center; gap: 18px; }
.sbar .it { display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 7px; border-radius: 5px; border: 0; background: none; color: inherit; font: inherit; text-decoration: none; white-space: nowrap; cursor: default; position: relative; }
.sbar a.it, .sbar button.it { cursor: pointer; transition: background .15s, color .15s; } .sbar a.it:hover, .sbar button.it:hover { background: rgba(255,255,255,.06); color: var(--ink, #eef0f4); }
.sbar .it svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; flex: none; }
.sbar .tk { display: inline-flex; align-items: center; gap: 6px; height: 22px; white-space: nowrap; font-variant-numeric: tabular-nums; font-weight: 600; }
.sbar .tk img { width: 14px; height: 14px; border-radius: 50%; flex: none; }
.sbar .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--t4, #454a50); flex: none; }
.sbar .dot.ok { background: #34d399; } .sbar .dot.warn { background: #fbbf24; } .sbar .dot.bad { background: #fb7185; }
.sbar .q { display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 9px; border-radius: 5px; background: rgba(var(--acc-rgb, 47,109,255), .16); color: var(--acc, #6ea8ff); font: 600 11.5px var(--ui, Geist, system-ui); font-variant-numeric: tabular-nums; }
.sbar .q.warn { background: rgba(251,191,36,.14); color: #fbbf24; } .sbar .q.bad { background: rgba(251,113,133,.14); color: #fb7185; }
.sbar .q .sep { opacity: .5; }
.sbar .div { width: 1px; height: 14px; background: var(--line, rgba(255,255,255,.08)); margin: 0 4px; }
.sbar .num { font-variant-numeric: tabular-nums; color: var(--t2, #c3c8cb); }
.sbar .it[data-tip]:hover::after, .sbar .tk[data-tip]:hover::after, .sbar .q[data-tip]:hover::after { content: attr(data-tip); position: absolute; bottom: calc(100% + 8px); left: 50%; transform: translateX(-50%); padding: 5px 8px; border-radius: 6px; background: var(--pop, #16171c); border: 1px solid var(--line2, rgba(255,255,255,.14)); color: var(--ink, #eef0f4); font: 500 11.5px var(--ui, system-ui); white-space: nowrap; pointer-events: none; }
.sbar .tk[data-tip], .sbar .q[data-tip] { position: relative; }
body.has-sbar { padding-bottom: 30px; }
@media (max-width: 760px) { .sbar .hide-m { display: none; } .sbar .mid { position: static; transform: none; gap: 10px; } }`
  document.head.appendChild(css)
  const ic = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`
  const bar = document.createElement('div'); bar.className = 'sbar'; bar.setAttribute('role', 'contentinfo')
  const inApp = location.pathname.startsWith('/app')
  bar.innerHTML = `<div class="grp">
      <a class="it" id="sbAcct" href="${inApp ? '#account' : '/app'}"><span class="dot" id="sbDot"></span><span id="sbStatus" class="hide-m">Signed out</span></a>
      <a class="it hide-m" href="${inApp ? '#coins' : '/app#coins'}">${ic('<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v4h4"/><path d="M12 8v4l3 2"/>')}My coins</a>
    </div>
    <div class="mid">${TOKENS.map(([id, sym, col]) => `<span class="tk${sym === 'SOL' ? '' : ' hide-m'}" data-tip="${sym} / USD" style="color:${col}"><img id="sbI_${sym}" alt=""><span id="sbP_${sym}">…</span></span>`).join('')}</div>
    <div class="grp">
      <span class="it hide-m" id="sbSpeedW" hidden data-tip="Addresses a second on this device">${ic('<path d="M13 3.5 5.5 13.5H12l-1 7 7.5-10H12z"/>')}<span class="num" id="sbSpeed"></span></span>
      <span class="q" id="sbQ" data-tip="Connection to Solana · frames a second"><span class="dot" id="sbNet"></span><span id="sbQual">…</span><span id="sbPing"></span><span class="sep">|</span><span id="sbFps">–</span>&nbsp;FPS</span>
      <span class="div hide-m"></span>
      <a class="it hide-m" href="${inApp ? '#settings' : '/app#settings'}" data-settings data-tip="Settings">${ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>')}</a>
    </div>`
  const mount = () => { document.body.appendChild(bar); document.body.classList.add('has-sbar') }
  document.body ? mount() : addEventListener('DOMContentLoaded', mount)
  const $ = (id) => bar.querySelector('#' + id)
  // $46.1K · $59.12 · $448.20 · $1.52K
  const usd = (v) => (v >= 1e6 ? '$' + (v / 1e6).toPrecision(3) + 'M' : v >= 1000 ? '$' + (v / 1000).toPrecision(3) + 'K' : v >= 1 ? '$' + v.toFixed(2) : '$' + v.toFixed(4))

  async function prices() {
    try {
      const j = await (await fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=' + TOKENS.map((t) => t[0]).join(','))).json()
      for (const [id, sym] of TOKENS) {
        const t = j.find((x) => x.id === id); if (!t) continue
        $('sbP_' + sym).textContent = usd(t.current_price); if (!$('sbI_' + sym).src) $('sbI_' + sym).src = t.image
        if (sym === 'SOL') window.dzzSolUsd = t.current_price
      }
    } catch {
      try {   // SOL at least, from Jupiter
        const s = (await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=So11111111111111111111111111111111111111112')).json()).find((t) => t.id === 'So11111111111111111111111111111111111111112')
        if (s) { window.dzzSolUsd = s.usdPrice; $('sbP_SOL').textContent = usd(s.usdPrice); if (!$('sbI_SOL').src) $('sbI_SOL').src = s.icon }
      } catch {}
    }
  }
  async function ping() {
    const t = performance.now()
    try {
      await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"getHealth"}', cache: 'no-store' })
      const ms = Math.round(performance.now() - t), q = ms < 150 ? 'ok' : ms < 400 ? 'warn' : 'bad'
      $('sbPing').textContent = ms + ' MS'; $('sbNet').className = 'dot ' + q; $('sbQ').className = 'q' + (q === 'ok' ? '' : ' ' + q); $('sbQual').textContent = q === 'ok' ? 'Stable' : q === 'warn' ? 'Slow' : 'Poor'
    } catch { $('sbPing').textContent = ''; $('sbQual').textContent = 'Offline'; $('sbNet').className = 'dot bad'; $('sbQ').className = 'q bad' }
  }
  // frames a second, counted on animation frames, shown once a second
  let fr = 0, f0 = performance.now()
  const frame = (t) => { fr++; if (t - f0 >= 1000) { $('sbFps').textContent = Math.round(fr * 1000 / (t - f0)); fr = 0; f0 = t } requestAnimationFrame(frame) }
  requestAnimationFrame(frame)
  function account(p) {
    $('sbDot').className = 'dot' + (p ? ' ok' : ''); $('sbStatus').textContent = p ? p.name : 'Signed out'
    if (!p) $('sbAcct').href = '/login'
  }
  addEventListener('dzz-auth', (e) => account(e.detail))
  const boot = () => { prices(); ping(); window.DzzAuth?.me().then(account); setInterval(prices, 60000); setInterval(ping, 15000) }
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', boot) : boot()
  const big = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)))
  window.DzzStatus = { speed(n) { $('sbSpeedW').hidden = !n; $('sbSpeed').textContent = big(n) + '/s' } }
})()
