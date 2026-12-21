// The Launch page fits one screen (user 2026-12-21: "when I click Meteora and turn private launch on I still have to scroll"):
//   - the Address card is one compact strip (address left, the finder's controls under it, found addresses on the right)
//   - the market options sit tighter: the venues on one line, Anti-snipe and Private launch side by side, hints on one line
//     (hover a hint to read all of it)
//   - Private launch's wallet details (launch wallet, vault, fund box, steps) fold into one summary line; "Details" opens them
//     in a small floating panel, so turning it on adds one line, not a screen.
// Only layout: every field, id and handler stays as it was.
;(() => {
  const $ = (id) => document.getElementById(id)
  const st = document.createElement('style')
  st.textContent = `
@media (min-width: 1200px) {
  .view[data-view="launch"] .addrc { display: grid; grid-template-columns: minmax(0, auto) minmax(220px, 1fr); grid-template-areas: "h h" "a f" "m m"; column-gap: 18px; row-gap: 10px; align-items: center; text-align: left; padding: 12px 18px 12px !important; }
  .view[data-view="launch"] .addrc > .card-h { grid-area: h; margin: 0 !important; }
  .view[data-view="launch"] .addrc > .addr { grid-area: a; padding: 12px 16px; justify-self: start; }
  .view[data-view="launch"] .addrc > .addr .help { display: none; }
  .view[data-view="launch"] .addrc > .found { grid-area: f; justify-self: end; margin: 0 !important; display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; max-height: 74px; overflow: auto; }
  .view[data-view="launch"] .addrc > .meter { grid-area: m; display: flex; align-items: center; gap: 14px; margin: 0 !important; padding-top: 10px; border-top: 1px solid var(--line); position: relative; }
  .view[data-view="launch"] .addrc > .meter .track { position: absolute; left: 0; right: 0; top: -1px; height: 1px; margin: 0; }
  .view[data-view="launch"] .addrc > .meter #stats { flex: 1; min-width: 0; margin: 0 !important; text-align: left !important; direction: ltr; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .view[data-view="launch"] .addrc > .meter .controls { margin: 0 !important; flex: none; }
  .view[data-view="launch"] .addrc > .keynote { display: none; }
  .view[data-view="launch"] .mflow { row-gap: 12px !important; }
  .view[data-view="launch"] .mflow > .fl { gap: 6px !important; }
  .view[data-view="launch"] .mflow .seg > button { height: 30px; padding: 0 10px; font-size: 12.5px; }
  /* the market gets more room than the coin */
  .view[data-view="launch"] .lgrid { grid-template-columns: minmax(0, .82fr) minmax(0, 1.18fr) 320px !important; }
  /* venues on one line: logos, the chosen one with its name (hover any for its name) */
  .view[data-view="launch"] #venue { display: inline-flex !important; grid-template-columns: none !important; flex-wrap: nowrap !important; max-width: 100%; gap: 2px; }
  .view[data-view="launch"] #venue > button { padding: 0 10px; min-width: 0; flex: none; }
  .view[data-view="launch"] #venue > button:not(.on) { font-size: 0 !important; gap: 0 !important; width: 38px !important; min-width: 0 !important; max-width: 38px; padding: 0 !important; justify-content: center; overflow: hidden; }
  .view[data-view="launch"] #venue > button:not(.on) > :not(img) { display: none !important; }
  .view[data-view="launch"] #venue > button:not(.on)::after { display: none !important; }
  /* pairs: trading fee | anti-snipe, private launch | fee split */
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > #venueRow { order: -2; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl:has(#mfee) { order: 1; flex: 1 1 calc(58% - 10px) !important; min-width: 0; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl:has(#msnipe) { order: 2; flex: 1 1 calc(42% - 10px) !important; min-width: 0; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl:has(#mstart) { order: 3; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl:has(#mgrad) { order: 4; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl:has(#mpriv) { order: 5; flex: 1 1 calc(50% - 10px) !important; min-width: 0; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl.wide:has(#splitNote) { order: 6; flex: 1 1 calc(50% - 10px) !important; min-width: 0; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > * { order: 0; }
  .view[data-view="launch"] .mflow > .fl > p.hint { font-size: 11.5px; }
  /* the explanation under each option floats in on hover (the pair note stays: it reports problems with the token) */
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl { position: relative; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl > p.hint:not(#mpairNote):not(#feeNote) { position: absolute; z-index: 20; left: -8px; right: -8px; bottom: calc(100% + 4px); margin: 0; padding: 9px 11px; border-radius: 9px; border: 1px solid #26272b; background: #141416; box-shadow: 0 18px 40px -18px #000; color: #c8ccce; font-size: 12px; line-height: 1.5; -webkit-line-clamp: unset; display: block; opacity: 0; transform: translateY(4px); pointer-events: none; transition: opacity .32s ease, transform .32s cubic-bezier(.2,.8,.2,1); }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl:hover > p.hint:not(#mpairNote):not(#feeNote) { opacity: 1; transform: none; transition-delay: .25s; }
  .view[data-view="launch"] .lgrid > .lcol > .card:nth-child(3) .mflow > .fl > p.hint:empty { display: none; }
  .view[data-view="launch"] .mflow { row-gap: 12px !important; }
  /* no empty rows under the cards (the rail spanned four rows), and no tall padding under the page */
  .view[data-view="launch"] .lgrid > .rail { grid-row: 1 / span 2 !important; }
  .main:has(> .view[data-view="launch"]:not([hidden])) { padding-bottom: 16px !important; }
}
/* every page: the old theme popover (replaced by Settings) no longer sits under the page while closed, and the shell leaves
   room for the 30 px footer instead of adding it below (both made every page scroll a little) */
.dzz-themes:not(.on) { display: none !important; }
body:has(.sbar) .shell { min-height: calc(100vh - 30px) !important; }
/* Private launch: one summary line, the details in a floating panel */
.view[data-view="launch"] .fl:has(#mpriv) { position: relative; }
.pv-bar { display: flex; align-items: center; gap: 8px; min-width: 0; margin-top: 2px; font: 400 12px var(--ui); color: var(--t3); }
.pv-bar[hidden] { display: none; } .pv-bar .s { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pv-bar code { font: 500 11.5px var(--mono); color: var(--ink); }
.pv-bar .btn { height: 26px; padding: 0 10px; font-size: 12px; flex: none; }
#privBox:not(.open) { display: none !important; }
#privBox.open { position: absolute; z-index: 40; right: 0; top: calc(100% + 6px); width: min(440px, 86vw); margin: 0 !important; padding: 14px 16px; border-radius: 12px; border: 1px solid #26272b; background: #141416; box-shadow: 0 30px 70px -24px #000; animation: pvin .28s cubic-bezier(.2,.8,.2,1); }
#privBox.open::before { content: 'Private launch wallet'; display: block; margin-bottom: 4px; font: 600 13px var(--head); color: var(--ink); }
@keyframes pvin { from { opacity: 0; transform: translateY(-6px) scale(.985); } }
`
  document.head.appendChild(st)

  addEventListener('DOMContentLoaded', () => {
    const box = $('privBox'); if (!box) return
    const bar = document.createElement('div'); bar.className = 'pv-bar'; bar.hidden = true
    bar.innerHTML = '<span class="s" id="pvS"></span><button type="button" class="btn sm" id="pvOpen">Details</button>'
    box.before(bar)
    const sync = () => {
      bar.hidden = box.hidden
      const a = $('privAddr')?.textContent || '–', b = $('privBal')?.textContent || '–', ready = $('privReady')?.textContent || ''
      $('pvS').innerHTML = a && a !== '–' ? `Launch wallet <code>${a}</code> · ${b} SOL` : ready
      $('pvOpen').textContent = box.classList.contains('open') ? 'Close' : 'Details'
    }
    new MutationObserver(sync).observe(box, { attributes: true, attributeFilter: ['hidden', 'class'], subtree: true, childList: true, characterData: true })
    $('pvOpen').onclick = (e) => { e.stopPropagation(); box.classList.toggle('open'); sync() }
    document.addEventListener('mousedown', (e) => { if (box.classList.contains('open') && !e.target.closest('#privBox, #pvOpen')) { box.classList.remove('open'); sync() } })
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('open')) { box.classList.remove('open'); sync() } })
    // a funding that is running keeps its panel open so its steps show
    $('privFund')?.addEventListener('click', () => { box.classList.add('open'); sync() })
    sync()
  })
})()
