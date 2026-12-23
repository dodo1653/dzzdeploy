// Fixes shared by every page of the app (split out of launchfit.js, whose Launch layout is only for the classic Launch page):
//   - no stray scroll: the old theme popover no longer sits under the page while closed, and the shell leaves room for the
//     30 px footer instead of adding it below
//   - Private launch folds its wallet details into one summary line; "Details" opens them in a small floating panel
;(() => {
  const $ = (id) => document.getElementById(id)
  const st = document.createElement('style')
  st.textContent = `
/* every page: the old theme popover (replaced by Settings) no longer sits under the page while closed, and the shell leaves
   room for the 30 px footer instead of adding it below (both made every page scroll a little) */
.dzz-themes:not(.on) { display: none !important; }
body:has(.sbar) .shell { min-height: calc(100vh - 30px) !important; }
/* every card: solid and rich, not thin glass (user 2026-12-21): a dark fill, a crisp hairline edge, a faint light along the
   top and a soft shadow, so the moving background reads as the backdrop around them */
.card, .figs, .phero, .acc-sec, .lbtable, .lbcard, .lx-head, #feesTotal .ft, .stats4 {
  background: linear-gradient(180deg, rgba(255,255,255,.022), rgba(255,255,255,0) 120px), #0e0e0f !important;
  border: 1px solid #1d1e22 !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.04), 0 24px 50px -36px rgba(0,0,0,.9) !important; }
#feesTotal .ft > div { background: #0e0e0f !important; }
/* the dzz mark like BlockX's (user 2026-12-21): the Z mark in the accent, a wide-tracked squared uppercase wordmark,
   the last letter in the accent; sized to sit level with the nav */
.side .mark, .topbar .tmark { text-decoration: none; }
.side .mark { padding: 6px 10px 20px !important; }
.mark .logo, .tmark .logo { gap: 10px; }
.mark .logo svg, .tmark .logo svg { width: 20px; height: 20px; fill: var(--acc); filter: drop-shadow(0 0 10px rgba(var(--acc-rgb), .28)); }
.mark .logo b, .tmark .logo b { font: 700 15px/1 'Orbitron', var(--ui); letter-spacing: .3em; text-transform: uppercase; color: var(--ink); margin-right: -.3em; }
.mark .logo b i, .tmark .logo b i { font-style: normal; color: var(--acc); }
#meSub .mu { display: none; } .me-top #meSub .mb { flex: none; } .me-top #meSub .ma { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* the Launch slots dock sits above the empty state: the empty state gives up its height so the page doesn't scroll */
#qlBox ~ #lxEmpty { min-height: calc(100vh - 64px - 30px - 80px - 66px) !important; }
/* no title row above the pages on a desktop (user 2026-12-22: the small page name over the page's own heading wasted a row);
   the wallet card moves to the bottom of the sidebar (settings.js placeMe) and its menu opens upward there */
@media (min-width: 861px) {
  .main > .topbar { display: none !important; }
  .shell > .side > .mewrap { margin-top: auto; padding-top: 8px; }
  .shell > .side > .mewrap .me-top { width: 100%; max-width: none !important; box-sizing: border-box; }
  html:not([data-navmode="top"]) .shell > .side > .mewrap .memenu { top: auto; bottom: calc(100% + 6px); left: 0; right: 0; width: auto !important; }
  /* the sidebar wallet card (user 2026-12-22: a divider cut through the balance, revamp it): two quiet lines, address over balance,
     the $ value beside it, the avatar on the left, a chevron pointing up at the menu. Hairline edge, no dividers */
  .shell > .side > .mewrap .me-top { flex-direction: row !important; height: auto !important; min-height: 52px; padding: 9px 30px 9px 9px !important; gap: 10px !important; border-radius: 12px !important; border: 1px solid rgba(255,255,255,.07) !important; background: rgba(12,12,14,.66) !important; position: relative; }
  .shell > .side > .mewrap .me-top:hover { border-color: rgba(255,255,255,.13) !important; background: rgba(18,18,21,.8) !important; }
  .shell > .side > .mewrap .me-top .av { width: 32px !important; height: 32px !important; flex: none; }
  .shell > .side > .mewrap .me-top > div { display: grid !important; gap: 2px; flex: 1; min-width: 0; }
  .shell > .side > .mewrap .me-top > div::after { display: none !important; }
  .shell > .side > .mewrap .me-top::after { content: ''; position: absolute; right: 13px; top: 50%; width: 5px; height: 5px; margin-top: -1px; border-left: 1.5px solid #6f7479; border-top: 1.5px solid #6f7479; transform: rotate(45deg); }
  .shell > .side > .mewrap .me-top #meSub:not(.mm-con) { display: grid !important; grid-template-columns: auto minmax(0, 1fr); grid-template-areas: "a a" "b u"; align-items: baseline; row-gap: 5px; column-gap: 7px; }
  .shell > .side > .mewrap .me-top #meSub .ma { grid-area: a; display: flex; align-items: center; gap: 6px; padding: 0 !important; border: 0 !important; font: 500 10.5px/1 var(--mono) !important; color: #6f7479 !important; letter-spacing: .02em; }
  .shell > .side > .mewrap .me-top #meSub .ma::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: var(--acc); box-shadow: 0 0 0 2px rgba(var(--acc-rgb), .14); flex: none; }
  .shell > .side > .mewrap .me-top #meSub .mb { grid-area: b; gap: 6px !important; font: 600 15px/1 var(--mono) !important; color: #f4f6f6; font-variant-numeric: tabular-nums; letter-spacing: -.01em; }
  .shell > .side > .mewrap .me-top #meSub .mb img { width: 13px !important; height: 13px !important; align-self: center; }
  .shell > .side > .mewrap .me-top #meSub .mu { display: block; grid-area: u; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 11px/1 var(--mono); color: #6f7479; font-variant-numeric: tabular-nums; }
  .shell > .side > .mewrap .me-top.low #meSub .mb { color: var(--bad) !important; }
  /* compact sidebar (icons only, 68 px; owner 2026-12-23: the card "looks odd, improper and uncanny"): the wallet card becomes one
     40 px avatar button centred like the nav icons, no text and no empty frame; a small dot says whether a wallet is connected
     (green) or not (dim); the name and balance show on hover; its menu opens upward at full width, not squeezed to the button */
  html[data-sidecompact="1"] .shell > .side > .mewrap { display: flex; justify-content: center; padding-top: 10px; }
  html[data-sidecompact="1"] .shell > .side > .mewrap .me-top { position: relative; width: 40px !important; height: 40px !important; min-height: 0 !important; padding: 0 !important; justify-content: center !important; gap: 0 !important; border-radius: 12px !important; border: 1px solid rgba(255,255,255,.08) !important; background: rgba(255,255,255,.025) !important; }
  html[data-sidecompact="1"] .shell > .side > .mewrap .me-top:hover { border-color: rgba(255,255,255,.16) !important; background: rgba(255,255,255,.05) !important; }
  html[data-sidecompact="1"] .shell > .side > .mewrap .me-top > div { display: none !important; }
  html[data-sidecompact="1"] .shell > .side > .mewrap .me-top .av { width: 28px !important; height: 28px !important; margin: 0 !important; border-radius: 9px !important; font-size: 12px !important; }
  html[data-sidecompact="1"] .shell > .side > .mewrap .me-top::after { content: ''; position: absolute; right: 4px; bottom: 4px; top: auto; width: 7px; height: 7px; margin: 0; border: 2px solid #0c0c0e; border-radius: 50%; background: #3ecf8e; transform: none; }
  html[data-sidecompact="1"] .shell > .side > .mewrap .me-top:has(#meSub.mm-con)::after { background: #5b5f66; }
  html[data-sidecompact="1"] .shell > .side > .mewrap .me-top.low::after { background: var(--bad); }
  html[data-sidecompact="1"] .shell > .side:has(.memenu:not([hidden])) { z-index: 70; }   /* the menu runs over the page: lift the sidebar's layer while it is open */
  html:not([data-navmode="top"])[data-sidecompact="1"] .shell > .side > .mewrap .memenu { left: 0 !important; right: auto !important; width: 248px !important; bottom: calc(100% + 8px); z-index: 80; background: #111113 !important; border: 1px solid rgba(255,255,255,.1) !important; box-shadow: 0 18px 48px rgba(0,0,0,.55), 0 2px 8px rgba(0,0,0,.4) !important; backdrop-filter: none !important; }
  .lx-side { top: 0 !important; height: calc(100vh - 30px) !important; }
  .view[data-view="launch"] .lx { min-height: calc(100vh - 30px) !important; }
  .lx-empty { min-height: calc(100vh - 30px - 80px) !important; }
  #qlBox ~ #lxEmpty { min-height: calc(100vh - 30px - 80px - 66px) !important; }
  .main > .view:not([hidden]) { padding-top: 18px; }
}
/* no "Live view · paste a coin" box on the Launch page (user 2026-12-22): coins open from Trenches instead */
.lv-entry { display: none !important; }
/* no search bar in the Launches list (user 2026-12-21) */
.lx-side .lx-q { display: none !important; }
/* the sidebar lets the moving field show through (user 2026-12-21), and no backdrop blur anywhere over the field: a blur
   over a canvas that redraws 30 times a second is recomputed every frame (the sluggish scrolling) */
.side { background: color-mix(in srgb, var(--bg) 42%, transparent) !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
/* with the tabs along the top the nav bar stays nearly solid, so the page title scrolling under it doesn't show through */
@media (min-width: 861px) { html[data-navmode="top"] .shell > .side { background: color-mix(in srgb, var(--bg) 94%, transparent) !important; border-bottom: 1px solid var(--line); } }
.topbar { background: color-mix(in srgb, var(--bg) 90%, transparent) !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
.lx-side { background: color-mix(in srgb, var(--bg) 30%, transparent); }
/* pixel cards (pixels.js puts .dzz-pxcards on <html>): the card is the moving field itself, with only a faint see-through
   tint and a whisper of an edge (user 2026-12-21: cards there but barely noticeable, the background is the focus) */
html.dzz-pxcards :is(.card, .figs, .phero, .acc-sec, .lbtable, .lbcard, .lx-head, #feesTotal .ft, .stats4, .lv, .lv-entry, .wl, .calday, .lbstats, .lbstats > div, .lx-plus, .trx-col, .trx-trend),
html.dzz-pxcards .view[data-view="dashboard"] :is(.phero, .figs, .card),
html.dzz-pxcards #feesTotal .ft > div { background: rgba(14,14,16,.26) !important; border-color: rgba(255,255,255,.045) !important; box-shadow: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
/* nested panels inside a card stay clear, so only the outer card shows its faint tint */
html.dzz-pxcards :is(.card, .figs, .phero, .acc-sec, .lv, .wl) :is(.card, .figs, .stats4, .calday, .lbstats, .lbstats > div) { background: transparent !important; border-color: transparent !important; }
html.dzz-pxcards .card::before, html.dzz-pxcards .card::after { opacity: 0 !important; }
.card::before, .card::after { opacity: .35; }
/* the dashboard fits down to the end of the PnL calendar (user 2026-12-21), on solid cards so the moving background
   reads as the backdrop instead of showing through everything */
.view[data-view="dashboard"] .phero, .view[data-view="dashboard"] > .figs, .view[data-view="dashboard"] > .card { background: #0e0e0f !important; border-color: #1d1e22 !important; backdrop-filter: none !important; box-shadow: 0 24px 50px -36px #000 !important; }
@media (min-width: 1100px) {
  .view[data-view="dashboard"]:not([hidden]) { display: grid !important; grid-template-columns: 330px minmax(0, 1fr); gap: 14px; align-content: start; padding-top: 14px; }
  .view[data-view="dashboard"] > * { grid-column: 1 / -1; margin: 0 !important; }
  .view[data-view="dashboard"] > .phero { grid-column: 1 !important; grid-row: 1; }
  .view[data-view="dashboard"] > .figs { grid-column: 2 !important; grid-row: 1; }
  /* (the banner fills the whole dashboard card now: app/index.html, 2026-12-23; its old 78 px strip height is gone) */
  .view[data-view="dashboard"] .phero .pbody { padding: 0 16px 14px !important; gap: 8px !important; }
  .view[data-view="dashboard"] .phero .pav { width: 60px !important; height: 60px !important; margin-top: -30px !important; border-width: 4px !important; border-color: #0e0e0f !important; font-size: 22px !important; }
  .view[data-view="dashboard"] .phero .pname h2 { font-size: 18px !important; }
  .view[data-view="dashboard"] .phero .pname p { display: none; }
  .view[data-view="dashboard"] .phero .pe-handles { margin-top: 5px; }
  .view[data-view="dashboard"] .phero .pend { width: 100%; display: grid !important; grid-template-columns: 1fr 1fr; gap: 8px; }
  .view[data-view="dashboard"] .phero .pend .btn { height: 32px; font-size: 12.5px; justify-content: center; }
  .view[data-view="dashboard"] > .figs > div { padding: 12px 18px !important; gap: 4px !important; }
  .view[data-view="dashboard"] > .figs > div:nth-child(4) { padding: 16px 22px !important; }
  .view[data-view="dashboard"] > .figs > div:nth-child(4) .v { font-size: clamp(34px, 3.2vw, 46px) !important; margin: 4px 0 2px !important; }
  .view[data-view="dashboard"] > .figs > div:nth-child(-n+3) .v { font-size: 19px !important; }
  /* the PnL calendar: a little roomier than the first compact pass (user 2026-12-22: "undo the compact slightly") */
  .view[data-view="dashboard"] > .calc { padding: 16px 20px 14px !important; }
  .view[data-view="dashboard"] > .calc .card-h { margin-bottom: 10px !important; }
  .view[data-view="dashboard"] .calsum { margin-bottom: 12px !important; gap: 22px !important; }
  .view[data-view="dashboard"] .calsum .net { font-size: 28px !important; }
  .view[data-view="dashboard"] .calgrid { gap: 5px !important; }
  .view[data-view="dashboard"] .calgrid .h { padding-bottom: 5px !important; }
  .view[data-view="dashboard"] .cday { min-height: 54px !important; padding: 6px 8px !important; border-radius: 9px !important; }
  .view[data-view="dashboard"] .cwk { min-height: 54px !important; }
  .view[data-view="dashboard"] .calkey { margin-top: 10px !important; }
  .view[data-view="dashboard"] .calwrap { gap: 20px !important; }
  .view[data-view="dashboard"] .calday { padding: 16px !important; }
  /* the calendar a little narrower and taller than the first compact pass (user 2026-12-22: "too stretched", back slightly) */
}
/* the Launches page: no padding under the workspace (it made the page scroll) */
.main:has(> .view[data-view="launch"]:not([hidden])) { padding-bottom: 0 !important; }
.view[data-view="launch"] .lx-main { padding-bottom: 12px !important; }
.view[data-view="launch"] .lx { min-height: calc(100vh - 64px - 30px) !important; }
/* the launch card (Launches page): the market column stays on one screen with Meteora and private launch on */
#lcBody .mflow { row-gap: 12px !important; }
/* venues: five equal tiles, each with its logo and a short name (user: the logo-only mix looked off) */
#lcBody #venue { display: grid !important; grid-template-columns: repeat(5, minmax(0, 1fr)) !important; gap: 6px !important; width: 100%; padding: 0 !important; border: 0 !important; background: none !important; }
#lcBody #venue > .thumb { display: none !important; }
#lcBody #venue > button.vbtn { display: flex !important; align-items: center; justify-content: center; gap: 7px; height: 36px; min-width: 0; padding: 0 8px !important; border-radius: 8px; border: 1px solid #1f2024; background: #0a0a0b; color: #8a9093; font: 500 12.5px var(--ui) !important; white-space: nowrap; overflow: hidden; transition: border-color .3s ease, background-color .3s ease, color .3s ease; }
#lcBody #venue > button.vbtn::after { content: attr(data-short) !important; overflow: hidden; text-overflow: ellipsis; }
#lcBody #venue > button.vbtn .vlogo { width: 16px !important; height: 16px !important; flex: none; opacity: .8; filter: none; }
#lcBody #venue > button.vbtn:hover { border-color: #34363b; color: #f0f5f5; }
#lcBody #venue > button.vbtn.on { border-color: rgba(var(--acc-rgb), .6); background: rgba(var(--acc-rgb), .08); color: #f0f5f5; }
#lcBody #venue > button.vbtn.on .vlogo { opacity: 1; }
#lcBody .mflow > #venueRow { order: -2; }
#lcBody .mflow > .fl:has(#mfee) { order: 1; flex: 1 1 calc(58% - 10px) !important; min-width: 0; }
#lcBody .mflow > .fl:has(#msnipe) { order: 2; flex: 1 1 calc(42% - 10px) !important; min-width: 0; }
#lcBody .mflow > .fl:has(#mstart) { order: 3; flex-basis: 100% !important; }
#lcBody .mflow > .fl:has(#mgrad) { order: 4; flex-basis: 100% !important; }
#lcBody .mflow > .mc-row { order: 4; flex-basis: 100% !important; }
#lcBody .mflow > .fl:has(#mpriv) { order: 5; flex: 1 1 calc(50% - 10px) !important; min-width: 0; }
#lcBody .mflow > .fl.wide:has(#splitNote) { order: 6; flex: 1 1 calc(50% - 10px) !important; min-width: 0; }
#lcBody .mflow > .fl { position: relative; }
#lcBody .mflow > .fl > p.hint:not(#mpairNote):not(#feeNote) { position: absolute; z-index: 20; left: -8px; right: -8px; bottom: calc(100% + 4px); margin: 0; padding: 9px 11px; border-radius: 9px; border: 1px solid #26272b; background: #141416; box-shadow: 0 18px 40px -18px #000; color: #c8ccce; font-size: 12px; line-height: 1.5; -webkit-line-clamp: unset; display: block; opacity: 0; transform: translateY(4px); pointer-events: none; transition: opacity .3s ease, transform .3s ease; }
#lcBody .mflow > .fl:hover > p.hint:not(#mpairNote):not(#feeNote) { opacity: 1; transform: none; transition-delay: .25s; }
#lcBody .mflow > .fl > p.hint:empty { display: none; }
/* Private launch: one summary line, the details in a floating panel */
.view[data-view="launch"] .fl:has(#mpriv) { position: relative; }
.pv-bar { display: flex; align-items: center; gap: 8px; min-width: 0; margin-top: 2px; font: 400 12px var(--ui); color: var(--t3); }
.pv-bar[hidden] { display: none; } .pv-bar .s { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pv-bar code { font: 500 11.5px var(--mono); color: var(--ink); }
.pv-bar .btn { height: 26px; padding: 0 10px; font-size: 12px; flex: none; }
#privBox:not(.open) { display: none !important; }
/* Details opens in the empty space of THE COIN column, under the socials (user 2026-12-21: no scrolling for it) */
#privBox.open.in-coin { position: static !important; width: auto !important; margin: 14px 0 0 !important; box-shadow: none !important; max-height: none; animation: pvin .28s cubic-bezier(.22,1,.36,1); }
#privBox.open { position: absolute; z-index: 40; right: 0; top: calc(100% + 6px); width: min(440px, 86vw); margin: 0 !important; padding: 14px 16px; border-radius: 12px; border: 1px solid #26272b; background: #141416; box-shadow: 0 30px 70px -24px #000; animation: pvin .28s cubic-bezier(.2,.8,.2,1); }
#privBox.open::before { content: 'Private launch wallet'; display: block; margin-bottom: 4px; font: 600 13px var(--head); color: var(--ink); }
@keyframes pvin { from { opacity: 0; transform: translateY(-6px) scale(.985); } }
/* Launch page text in the app's face (Settings > Font), not the code face */
.lv-entry input { font: 400 14px/20px var(--ui) !important; height: 34px !important; border-radius: 8px !important; }
.sum { font: 400 13px/1.7 var(--ui) !important; } .sum b { font-variant-numeric: tabular-nums; }
.lx-stats b { font: 600 13px var(--ui) !important; font-variant-numeric: tabular-nums; }
.addr .help, #stats, .keynote { font-family: var(--ui) !important; }
#buy.in.mono { font-family: var(--ui) !important; font-variant-numeric: tabular-nums; }
`
  document.head.appendChild(st)

  addEventListener('DOMContentLoaded', () => {
    const navMode = () => { try { document.documentElement.dataset.navmode = JSON.parse(localStorage.getItem('dzz-settings') || '{}').nav === 'top' ? 'top' : 'side' } catch {} }
    navMode(); addEventListener('dzz-settings', navMode); addEventListener('storage', (e) => { if (e.key === 'dzz-settings') navMode() })
    if (!document.querySelector('link[data-michroma]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.michroma = '1'; l.href = 'https://fonts.googleapis.com/css2?family=Orbitron:wght@700&display=swap'; document.head.appendChild(l) }
    document.querySelectorAll('.logo b').forEach((b) => { if (/^dzz$/i.test(b.textContent.trim())) b.innerHTML = 'DZ<i>Z</i>' })
    const SHORT = { pump: 'pump.fun', meteora: 'Meteora', float: 'Float', elysium: 'Elysium', etchy: 'Etchy' }
    document.querySelectorAll('#venue > button.vbtn').forEach((b) => { b.dataset.short = SHORT[b.dataset.v] || b.title || '' })
    const box = $('privBox'); if (!box) return
    const bar = document.createElement('div'); bar.className = 'pv-bar'; bar.hidden = true
    bar.innerHTML = '<span class="s" id="pvS"></span><button type="button" class="btn sm" id="pvOpen">Details</button>'
    box.before(bar)
    const home = document.createComment('privBox home'); box.before(home)
    const coinSpot = () => { const x = $('x'); return x && x.closest('.grid') }
    const place = () => {
      const open = box.classList.contains('open'), spot = coinSpot()
      if (open && spot) { if (spot.nextElementSibling !== box) spot.after(box); box.classList.add('in-coin') }
      else { if (home.nextSibling !== box) home.after(box); box.classList.remove('in-coin') }
    }
    const sync = () => {
      place()
      bar.hidden = box.hidden
      const a = $('privAddr')?.textContent || '–', b = $('privBal')?.textContent || '–', ready = $('privReady')?.textContent || ''
      $('pvS').innerHTML = a && a !== '–' ? `Launch wallet <code>${a}</code> · ${b} SOL` : ready
      $('pvOpen').textContent = box.classList.contains('open') ? 'Close' : 'Details'
    }
    let syncing = false
    new MutationObserver(() => { if (syncing) return; syncing = true; try { sync() } finally { setTimeout(() => (syncing = false), 0) } }).observe(box, { attributes: true, attributeFilter: ['hidden', 'class'], subtree: true, childList: true, characterData: true })
    $('pvOpen').onclick = (e) => { e.stopPropagation(); box.classList.toggle('open'); sync() }
    document.addEventListener('mousedown', (e) => { if (box.classList.contains('open') && !e.target.closest('#privBox, #pvOpen')) { box.classList.remove('open'); sync() } })
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('open')) { box.classList.remove('open'); sync() } })
    // a funding that is running keeps its panel open so its steps show
    $('privFund')?.addEventListener('click', () => { box.classList.add('open'); sync() })
    sync()
  })
})()
