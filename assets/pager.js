// Long lists show 25 rows at a time, with "Show more" / "Show all" under them, so a page never turns into an endless scroll.
// Works on the lists as they are rendered: it watches each list and hides rows past the limit (a class, so the renderers that
// set `hidden` themselves keep working). Day headers hide with their rows, wallet detail panes with their wallet.
// The limit a list was opened to is kept while you stay on the view, through every refresh, and resets when you leave it.
;(() => {
  const STEP = 25
  const LISTS = [
    { el: 'hList', row: '.hx', head: '.hday' },          // History
    { el: 'claimRows', row: '.crow' },                    // Creator fees
    { el: 'wRows', row: '.wl-r', tail: '.wd' },           // Wallets
    { el: 'hist', row: '.hrow' },                         // My coins
    { el: 'accRows', row: 'tr' },                         // Dashboard launches
  ]
  const css = document.createElement('style')
  css.textContent = `.pg-off { display: none !important; }
.pgbar { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); font: 400 12px var(--mono); color: var(--t3); }
.pgbar[hidden] { display: none; }
.pgbar span { margin-right: 6px; font-variant-numeric: tabular-nums; }
.pgbar button { font: 500 12.5px var(--ui); color: var(--t2); background: transparent; border: 1px solid var(--line); border-radius: 8px; padding: 6px 12px; cursor: pointer; transition: color .15s, border-color .15s, background .15s; }
.pgbar button:hover { color: var(--t1); border-color: var(--line2); background: var(--s1); }`
  document.head.appendChild(css)

  const state = new Map()   // id -> { limit, bar, busy }
  function apply(cfg) {
    const box = document.getElementById(cfg.el); if (!box) return
    const s = state.get(cfg.el); let n = 0, total = 0, lastOff = false, pendingHead = null
    const kids = [...box.children]
    for (const k of kids) if (k.matches(cfg.row)) total++
    for (const k of kids) {
      if (k.matches(cfg.row)) {
        n++; lastOff = n > s.limit; k.classList.toggle('pg-off', lastOff)
        if (pendingHead) { pendingHead.classList.toggle('pg-off', lastOff); pendingHead = null }
      } else if (cfg.head && k.matches(cfg.head)) pendingHead = k
      else if (cfg.tail && k.matches(cfg.tail)) k.classList.toggle('pg-off', lastOff)
    }
    if (pendingHead) pendingHead.classList.add('pg-off')
    const bar = s.bar, left = total - s.limit
    bar.hidden = left <= 0
    if (left > 0) bar.innerHTML = `<span>${Math.min(s.limit, total)} of ${total}</span><button type="button" data-more>Show ${Math.min(STEP, left)} more</button>${left > STEP ? '<button type="button" data-all>Show all</button>' : ''}`
  }
  function setup(cfg) {
    const box = document.getElementById(cfg.el); if (!box || state.has(cfg.el)) return
    const bar = document.createElement('div'); bar.className = 'pgbar'; bar.hidden = true
    const anchor = box.closest('table') || box
    ;(anchor.parentElement?.style.overflowX === 'auto' ? anchor.parentElement : anchor).after(bar)
    const s = { limit: STEP, bar }; state.set(cfg.el, s)
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return
      s.limit = b.hasAttribute('data-all') ? Infinity : s.limit + STEP; apply(cfg)
    })
    let q = false
    new MutationObserver(() => { if (q) return; q = true; queueMicrotask(() => { q = false; apply(cfg) }) }).observe(box, { childList: true })
    apply(cfg)
  }
  const all = () => LISTS.forEach(setup)
  // a new view starts from the top of its lists again
  addEventListener('hashchange', () => { for (const [id, s] of state) { s.limit = STEP; apply(LISTS.find((c) => c.el === id)) } })
  // searching / filtering a list starts it from the first page too
  document.addEventListener('input', (e) => { if (!e.target.closest?.('.view')) return; const v = e.target.closest('.view'); for (const c of LISTS) { const el = document.getElementById(c.el); if (el && v.contains(el) && !el.contains(e.target)) { state.get(c.el).limit = STEP; apply(c) } } })
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', all); else all()
})()
