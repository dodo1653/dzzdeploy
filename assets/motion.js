// dzz motion, v2 (user 2026-12-21: the first pass was "too much": slow, nice, and no cost to performance):
//   - a page fades in when you open it; its main cards drift up a few pixels, slowly, one after another
//   - buttons and controls change colour smoothly; a click gives only a faint press
//   - menus and windows fade and float in gently
// Only opacity and transform are animated (the cheapest things for a browser to draw); long lists and rows are left alone.
// People who ask their system for less motion get none of it.
;(() => {
  const st = document.createElement('style')
  st.textContent = `
:root { --dz-ease: cubic-bezier(.22, 1, .36, 1); }
@media (prefers-reduced-motion: no-preference) {
  .view:not([hidden]) { animation: dzFade .5s ease-out both; }
  .view:not([hidden]) > .card, .view:not([hidden]) > .figs, .view:not([hidden]) > .phero, .view:not([hidden]) .lgrid > .lcol > .card, .view:not([hidden]) .lgrid > .rail > .card:first-child, .acc-secs > .acc-sec { animation: dzDrift .9s var(--dz-ease) both; }
  .view:not([hidden]) .lgrid > .lcol > .card:nth-child(2), .acc-secs > .acc-sec:nth-child(2) { animation-delay: .05s; }
  .view:not([hidden]) .lgrid > .lcol > .card:nth-child(3), .acc-secs > .acc-sec:nth-child(n+3) { animation-delay: .1s; }
  @keyframes dzFade { from { opacity: 0; } }
  @keyframes dzDrift { from { opacity: 0; transform: translateY(5px); } }
  .btn, .lb, .pill, .pe-btn, .pq-b, .ds-btn, .wp-float button, .wp-chips button, .wp-dd > button, .seg > button, .me {
    transition: background-color .3s ease, border-color .3s ease, color .3s ease, opacity .3s ease, transform .3s var(--dz-ease); }
  .btn:active, .lb:active, .pill:active, .pe-btn:active, .pq-b:active, .ds-btn:active, .wp-float button:active, .seg > button:active, .me:active { transform: scale(.985); }
  .seg .thumb { transition-duration: .4s !important; transition-timing-function: var(--dz-ease) !important; }
  #meMenu:not([hidden]), .wp-menu:not([hidden]), .tks-dd:not([hidden]), #privBox.open { animation: dzPop .3s var(--dz-ease) both; }
  @keyframes dzPop { from { opacity: 0; transform: translateY(-3px); } }
  .pe-back:not([hidden]), #pqBack:not([hidden]), #dzzSet:not([hidden]), .wp-back:not([hidden]), .lc-back:not([hidden]), .pcback:not([hidden]) { animation: dzFade .35s ease-out both !important; }
  .pe-back:not([hidden]) > .pe, #dzzSet:not([hidden]) > .ds, .wp-back:not([hidden]) > .wp, .lc-back:not([hidden]) > * { animation: dzDrift .6s var(--dz-ease) both !important; }
}
/* the launch card: sharper edges, a faint slow light along its top, a lit Hold to launch */
.view[data-view="launch"] .rail > .card:first-child { position: relative; overflow: hidden; border-color: #26272b; background: linear-gradient(180deg, rgba(255,255,255,.025), rgba(255,255,255,0) 38%), #0f0f10; box-shadow: inset 0 1px 0 rgba(255,255,255,.05); }
.view[data-view="launch"] .rail > .card:first-child::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: 1px; background: linear-gradient(90deg, transparent, rgba(var(--acc-rgb), .45), transparent); background-size: 40% 100%; background-repeat: no-repeat; animation: dzSweep 16s ease-in-out infinite; pointer-events: none; }
@keyframes dzSweep { 0%, 100% { background-position: -50% 0; } 50% { background-position: 150% 0; } }
.view[data-view="launch"] .sum .nm { font-size: 20px !important; letter-spacing: -.025em; font-weight: 700; }
.view[data-view="launch"] .hold { border-color: #34363b; background: linear-gradient(180deg, #1c1d20, #141416); box-shadow: inset 0 1px 0 rgba(255,255,255,.06); transition: border-color .4s ease, background-color .4s ease; }
.view[data-view="launch"] .hold:hover { border-color: rgba(var(--acc-rgb), .5); }
@media (prefers-reduced-motion: reduce) { .view[data-view="launch"] .rail > .card:first-child::before { animation: none; } }
`
  document.head.appendChild(st)
})()
