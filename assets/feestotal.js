// "Your creator fees": one total across every wallet you launch from, for the website app and the desktop app.
// Wallets come from your dzz profile (sign in with a wallet, on this page or on /me) plus, in the desktop app, the dev wallets of
// the coins in its local history (window.DZZ_MY_MINTS). Figures come from dzzdeploy's /api/fees, read from Solana.
// Usage: <div id="feesTotal"></div> then load this script. pump.fun keeps fees per wallet, so each wallet's pump.fun total counts once.
;(() => {
  const SITE = 'https://dzzdeploy.vercel.app', STORE = 'https://dzz-store.trenchcounty.workers.dev', WSOL = 'So11111111111111111111111111111111111111112'
  const root = document.getElementById('feesTotal'); if (!root) return
  const local = location.origin !== SITE && !/dzzdeploy/.test(location.hostname)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  // a SOL figure: the Solana mark, the whole part in full, the decimals a step quieter (same look as assets/figures.js, kept here so the desktop app needs nothing else)
  const MARK = `<img class="m" src="${local ? SITE : ''}/assets/venues/sol.svg" alt="" aria-hidden="true">`
  const sol = (l) => { if (!l) return `<span class="v">${MARK}<b>0</b></span>`; const [w, d] = (l / 1e9).toFixed(l >= 1e9 ? 3 : l >= 1e5 ? 4 : 6).split('.'); return `<span class="v">${MARK}<b>${Number(w).toLocaleString('en-US')}</b><em>.${d}</em></span>` }
  const usd = (l, p) => (p ? '$' + ((l / 1e9) * p).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) : '')
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const enc58 = (b) => { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const x of b) { if (x) break; s = '1' + s } return s }
  const token = { get: () => { try { return localStorage.getItem('dzz.profile') } catch { return null } }, set: (t) => { try { t ? localStorage.setItem('dzz.profile', t) : localStorage.removeItem('dzz.profile') } catch {} } }
  async function api(path, body, t = token.get()) {
    const r = await (await fetch(STORE + '/p/' + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })).json()
    if (r.error) throw new Error(r.error); return r
  }
  const provider = () => window.phantom?.solana || window.solflare || window.backpack?.solana || window.backpack || window.solana || null

  const css = document.createElement('style')
  css.textContent = `#feesTotal .ft { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1px; background: var(--line, rgba(255,255,255,.08)); border: 1px solid var(--line, rgba(255,255,255,.08)); border-radius: 10px; overflow: hidden; }
#feesTotal .ft > div { background: var(--bg2, var(--bg, #0b0d14)); padding: 18px 20px 16px; min-width: 0; display: flex; flex-direction: column; gap: 10px; }
#feesTotal .ft .k { font: 500 11.5px var(--mono, ui-monospace, monospace); color: var(--t3, #6c707b); letter-spacing: .05em; text-transform: uppercase; }
#feesTotal .ft .v { display: inline-flex; align-items: baseline; gap: 0; font: 500 clamp(24px, 2.6vw, 32px)/1 var(--head, var(--ui, system-ui)); letter-spacing: -.03em; font-variant-numeric: tabular-nums; color: var(--ink, #eef0f4); white-space: nowrap; }
#feesTotal .ft .v .m { width: .74em; height: .62em; align-self: center; flex: none; display: inline-block; margin-right: .34em; } #feesTotal .ft .v b { font-weight: 500; } #feesTotal .ft .v em { font-style: normal; font-weight: 400; color: var(--t3, #6c707b); }
#feesTotal .ft .wait .v b { color: var(--acc, #6ea8ff); }
#feesTotal .ft span.s { display: flex; gap: 10px; flex-wrap: wrap; font: 400 12.5px var(--mono, ui-monospace, monospace); color: var(--t3, #6c707b); } #feesTotal .ft span.s i { font-style: normal; color: var(--t2, #a7abb5); font-weight: 500; }
#feesTotal .fx { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-top: 10px; font-size: 12.5px; color: var(--t3, #6c707b); }
#feesTotal .fx a, #feesTotal .fx button { all: unset; cursor: pointer; color: var(--acc, #6ea8ff); } #feesTotal .fx a:hover, #feesTotal .fx button:hover { text-decoration: underline; }
@media (max-width: 640px) { #feesTotal .ft { grid-template-columns: 1fr; } }`
  document.head.appendChild(css)

  let busy = false, again = false
  async function signIn() {
    const p = provider(); if (!p) return foot('No Solana wallet found in this browser.')
    try {
      const r0 = await p.connect(), w = (r0?.publicKey || p.publicKey).toString(), { nonce } = await api('nonce', {}); foot('Sign the message in your wallet…')
      const s = await p.signMessage(new TextEncoder().encode(`dzz sign-in\nwallet: ${w}\nnonce: ${nonce}`), 'utf8')
      token.set((await api('signin', { wallet: w, nonce, signature: enc58(s.signature || s) }, null)).token); draw()
    } catch (e) { foot(String(e.message || e).slice(0, 140)) }
  }
  const foot = (t) => { const f = root.querySelector('.fx span'); if (f) f.textContent = t }

  async function draw() {
    if (busy) { again = true; return } busy = true
    try {
      let wallets = [], name = ''
      if (token.get()) { try { const p = (await api('me')).profile; wallets = p.wallets; name = p.name } catch { token.set(null) } }
      const [f, px] = await Promise.all([
        fetch(SITE + '/api/fees', token.get() ? { headers: { authorization: 'Bearer ' + token.get() } } : {}).then((r) => r.json()),
        fetch('https://lite-api.jup.ag/price/v3?ids=' + WSOL).then((r) => r.json()).then((j) => j[WSOL]?.usdPrice).catch(() => 0),
      ])
      if (!f.coins) throw new Error('no fees')
      last.set({ f, px, wallets, name }); render(f, px, wallets, name)
      if (f.reading) setTimeout(draw, 20000)
    } catch { if (!root.querySelector('.ft')) root.innerHTML = '<div class="fx"><span>Could not read your fees just now.</span></div>' }
    finally { busy = false; if (again) { again = false; draw() } }
  }
  // the last figures this browser saw, shown at once while fresh ones load
  const last = { get: () => { try { return JSON.parse(localStorage.getItem('dzz.fees.last')) } catch { return null } }, set: (v) => { try { localStorage.setItem('dzz.fees.last', JSON.stringify(v)) } catch {} } }
  function render(f, px, wallets, name) {
      const rows = f.coins || [], mints = new Set(window.DZZ_MY_MINTS || [])
      const mine = new Set(wallets); for (const r of rows) if ((mints.has(r.mint) || r.private) && r.dev) mine.add(r.dev)   // private launches: their own fresh wallets, counted for this account
      let claimed = 0, waiting = 0, coins = 0, other = 0; const pumpSeen = new Set()
      for (const r of rows) {
        if (!mine.has(r.dev)) continue; coins++
        if (r.generated == null) { other++; continue }
        if (r.venue !== 'meteora') { if (pumpSeen.has(r.dev)) continue; pumpSeen.add(r.dev) }
        claimed += r.claimed || 0; waiting += r.waiting || 0
      }
      const who = name ? `profile ${esc(name)} · ${mine.size} wallet${mine.size === 1 ? '' : 's'}` : mine.size ? `${mine.size} wallet${mine.size === 1 ? '' : 's'} from this app's launches` : 'no wallets yet'
      const act = token.get() ? `<a href="${local ? SITE + '/app' : ''}#account"${local ? ' target="_blank" rel="noopener"' : ''}>Account ↗</a>` : local ? '<button type="button" data-signin>Sign in to add all your wallets</button>' : '<a href="/app#account">Sign in to add all your wallets</a>'
      root.innerHTML = `<div class="ft">
  <div><span class="k">Collected</span>${sol(claimed)}<span class="s"><i>${usd(claimed, px)}</i></span></div>
  <div class="${waiting ? 'wait' : ''}"><span class="k">Waiting to collect</span>${sol(waiting)}<span class="s"><i>${usd(waiting, px)}</i></span></div>
  <div><span class="k">Earned in total</span>${sol(claimed + waiting)}<span class="s"><i>${usd(claimed + waiting, px)}</i>${coins} coin${coins === 1 ? '' : 's'}</span></div>
</div><div class="fx"><span>${who}${other ? ` · ${other} coin${other > 1 ? 's' : ''} not priced` : ''}${f.reading ? ' · still reading some wallets, updates by itself' : ''}</span>${act}</div>`
      root.querySelector('[data-signin]')?.addEventListener('click', signIn)
  }
  window.DzzFeesTotal = { refresh: draw }
  { const c = last.get(); if (c?.f?.coins && (c.name ? token.get() : true)) render(c.f, c.px, c.wallets || [], c.name || '') }
  draw()
})()
