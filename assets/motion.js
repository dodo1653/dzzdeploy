// dzz motion (user 2026-12-21: "nice, smooth, slow, aesthetic animations throughout the whole website on every click and action"):
//   - pages ease in when you open them, their cards rise in one after another
//   - every button answers a click: a soft light spreads from where you pressed, and it dips a little
//   - switches, tabs, inputs, cards and menus change with slow, smooth easing instead of snapping
//   - windows (settings, edit profile, PnL card, wallet tools) fade their backdrop and float their panel up
// People who ask their system for less motion get none of it (prefers-reduced-motion).
;(() => {
  const st = document.createElement('style')
  st.textContent = `
:root { --dz-ease: cubic-bezier(.16, 1, .3, 1); --dz-soft: cubic-bezier(.4, 0, .2, 1); }
@media (prefers-reduced-motion: no-preference) {
  /* pages and their cards */
  .view:not([hidden]) { animation: dzView .6s var(--dz-ease) both; }
  .view:not([hidden]) > .vh, .view:not([hidden]) > .card, .view:not([hidden]) > .figs, .view:not([hidden]) > .phero, .view:not([hidden]) > div:not(.lgrid) > .card,
  .view:not([hidden]) .lgrid > .lcol > .card, .view:not([hidden]) .lgrid > .rail > *, #accIn > *, .acc-secs > .acc-sec { animation: dzRise .75s var(--dz-ease) both; }
  .view:not([hidden]) > :nth-child(2), .view:not([hidden]) .lgrid > .lcol > .card:nth-child(2), .acc-secs > .acc-sec:nth-child(2), .view:not([hidden]) .lgrid > .rail > :nth-child(2) { animation-delay: .06s; }
  .view:not([hidden]) > :nth-child(3), .view:not([hidden]) .lgrid > .lcol > .card:nth-child(3), .acc-secs > .acc-sec:nth-child(3) { animation-delay: .12s; }
  .view:not([hidden]) > :nth-child(4), .acc-secs > .acc-sec:nth-child(4) { animation-delay: .18s; }
  .view:not([hidden]) > :nth-child(n+5) { animation-delay: .22s; }
  .view:not([hidden]) .lgrid > .rail > :first-child { animation-delay: .1s; }
  @keyframes dzView { from { opacity: 0; } }
  @keyframes dzRise { from { opacity: 0; transform: translateY(12px); } }
  /* controls: slow, smooth changes */
  .btn, .lb, .pill, .nv, .pe-btn, .pq-b, .ds-btn, .wp-float button, .wp-chips button, .wp-g button, .wp-dd > button, .seg > button, .tks-i, .pe-pic .im, .acc-sw, .ib {
    transition: transform .35s var(--dz-ease), background-color .4s var(--dz-soft), border-color .4s var(--dz-soft), color .4s var(--dz-soft), box-shadow .45s var(--dz-soft), opacity .4s var(--dz-soft) !important; }
  .btn:active, .lb:active, .pill:active, .pe-btn:active, .pq-b:active, .ds-btn:active, .wp-float button:active, .wp-chips button:active, .seg > button:active, .ib:active, .me:active { transform: scale(.965); transition-duration: .12s !important; }
  .seg .thumb { transition: transform .5s var(--dz-ease), width .5s var(--dz-ease), left .5s var(--dz-ease), opacity .3s ease !important; }
  .card, .acc-sec, .wl-r, .crow, .idrow, .wrow { transition: border-color .45s var(--dz-soft), background-color .45s var(--dz-soft), box-shadow .5s var(--dz-soft); }
  input, textarea, select, .in { transition: border-color .4s var(--dz-soft), box-shadow .45s var(--dz-soft), background-color .4s var(--dz-soft) !important; }
  .in:focus, input.in:focus, textarea.in:focus { box-shadow: 0 0 0 3px rgba(var(--acc-rgb), .14); }
  .nv .ic { transition: transform .45s var(--dz-ease); } .nv:hover .ic { transform: translateX(2px); }
  .nv.on, .nv[aria-current] { transition: background-color .5s var(--dz-soft), color .5s var(--dz-soft); }
  /* menus and floating panels */
  #meMenu:not([hidden]), .wp-menu:not([hidden]), .tks-dd:not([hidden]), #privBox.open { animation: dzPop .38s var(--dz-ease) both; }
  @keyframes dzPop { from { opacity: 0; transform: translateY(-6px) scale(.98); } }
  /* windows: the backdrop fades, the panel floats up */
  .pe-back:not([hidden]), #pqBack:not([hidden]), #dzzSet:not([hidden]), .wp-back:not([hidden]), .lc-back:not([hidden]), .pcback:not([hidden]) { animation: dzView .45s var(--dz-soft) both !important; }
  .pe-back:not([hidden]) > .pe, #pqBack:not([hidden]) > *, #dzzSet:not([hidden]) > .ds, .wp-back:not([hidden]) > .wp, .lc-back:not([hidden]) > *, .pcback:not([hidden]) > * { animation: dzWin .6s var(--dz-ease) both !important; }
  @keyframes dzWin { from { opacity: 0; transform: translateY(16px) scale(.985); } }
  #toast { transition: opacity .5s var(--dz-soft), transform .6s var(--dz-ease) !important; }
  /* the light that spreads from a click */
  .dz-rpl { position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: rgba(255, 255, 255, .13); clip-path: circle(0 at var(--x) var(--y)); animation: dzRpl .9s var(--dz-ease) forwards; z-index: 0; }
  @keyframes dzRpl { 60% { opacity: 1; } to { clip-path: circle(140% at var(--x) var(--y)); opacity: 0; } }
}
/* the launch card: sharper edges, a slow light along its top, a lit Hold to launch */
.view[data-view="launch"] .rail > .card:first-child { position: relative; overflow: hidden; border-color: #26272b; background: linear-gradient(180deg, rgba(255,255,255,.028), rgba(255,255,255,0) 38%), #0f0f10; box-shadow: inset 0 1px 0 rgba(255,255,255,.05), 0 40px 80px -50px #000; }
.view[data-view="launch"] .rail > .card:first-child::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 1px; background: linear-gradient(90deg, transparent, rgba(var(--acc-rgb), .75), transparent); background-size: 50% 100%; background-repeat: no-repeat; animation: dzSweep 7s ease-in-out infinite; pointer-events: none; }
@keyframes dzSweep { 0% { background-position: -60% 0; } 50% { background-position: 160% 0; } 100% { background-position: -60% 0; } }
.view[data-view="launch"] .sum .nm { font-size: 20px !important; letter-spacing: -.025em; font-weight: 700; }
.view[data-view="launch"] .hold { position: relative; overflow: hidden; border-color: #34363b; background: linear-gradient(180deg, #1c1d20, #141416); box-shadow: inset 0 1px 0 rgba(255,255,255,.06), 0 12px 30px -18px #000; transition: transform .4s var(--dz-ease), box-shadow .5s var(--dz-soft), border-color .5s var(--dz-soft) !important; }
.view[data-view="launch"] .hold:hover { transform: translateY(-1px); border-color: rgba(var(--acc-rgb), .55); box-shadow: inset 0 1px 0 rgba(255,255,255,.08), 0 18px 40px -18px rgba(var(--acc-rgb), .45); }
.view[data-view="launch"] .timeline div { transition: color .5s var(--dz-soft); }
@media (prefers-reduced-motion: reduce) { .view[data-view="launch"] .rail > .card:first-child::before { animation: none; } }
`
  document.head.appendChild(st)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const SEL = '.btn, .lb, .pill, .pe-btn, .pq-b, .ds-btn, .wp-float button, .wp-chips button, .wp-dd > button, .seg > button, .hold, .me, .nv, .acc-sw'
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.(SEL); if (!b || b.disabled) return
    const r = b.getBoundingClientRect(), s = document.createElement('span'); s.className = 'dz-rpl'
    s.style.setProperty('--x', e.clientX - r.left + 'px'); s.style.setProperty('--y', e.clientY - r.top + 'px')
    if (getComputedStyle(b).position === 'static') b.style.position = 'relative'
    b.appendChild(s); setTimeout(() => s.remove(), 950)
  }, { passive: true })
})()
