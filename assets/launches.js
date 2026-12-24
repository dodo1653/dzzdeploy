// dzz Launches (BlockX-style launch page): a list of launches on the left (drafts and launched), a workspace for the one you
// pick, and the launch card itself as a pop-up you open with "+". Every draft keeps its whole form (name, ticker, picture,
// links, the pad and its options, pair, fees, dev buy, launch mode), so several coins can sit ready to launch.
// It rearranges the existing Launch view at load (the same elements, ids and scripts) and saves drafts in this browser.
// A launched coin can be relaunched: a new draft with the same details, venue and settings, at a new address (assets/launchtools.js
// adds Clone, Post on X and the Token check).
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const KEY = 'dzz-launches', ACT = 'dzz-launch-active'
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }
  const store = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)) } catch { try { localStorage.setItem(KEY, JSON.stringify(l.map((d) => ({ ...d, pic: d.pic && d.pic.length > 400000 ? null : d.pic })))) } catch {} } }
  let list = load(), active = null, tab = 'draft', q = '', applying = false
  try { active = localStorage.getItem(ACT) || null } catch {}
  if (active && !list.some((d) => d.id === active)) active = null
  const cur = () => list.find((d) => d.id === active)
  const VENUES = { pump: 'pump.fun', meteora: 'Meteora', float: 'Float', elysium: 'Elysium', etchy: 'Etchy' }

  // ---------------------------------------------------------------- styles
  const st = document.createElement('style')
  st.textContent = `
.view[data-view="launch"] { padding-top: 0 !important; }
.lx { display: grid; grid-template-columns: 248px minmax(0, 1fr); min-height: calc(100vh - 64px - 30px); margin: 0 -28px; border-top: 0; }
.lx-side { border-right: 1px solid var(--line); display: flex; flex-direction: column; min-width: 0; position: sticky; top: 64px; height: calc(100vh - 64px - 30px); }
.lx-sh { display: flex; align-items: center; justify-content: space-between; padding: 14px 14px 10px; font: 600 14px var(--head); }
.lx-sh small { font: 500 11px var(--mono); color: var(--t3); }
.lx-q { margin: 0 12px 8px; height: 32px; display: flex; align-items: center; gap: 8px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--line); background: var(--s1); color: var(--t3); }
.lx-q input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--ink); font: 400 12.5px var(--ui); }
.lx-new { margin: 0 12px; height: 34px; display: flex; align-items: center; gap: 8px; padding: 0 10px; border-radius: 8px; border: 1px dashed var(--line2); background: none; color: var(--acc); font: 600 12.5px var(--ui); cursor: pointer; }
.lx-new:hover { border-style: solid; background: rgba(var(--acc-rgb), .06); }
.lx-tabs { display: grid; grid-template-columns: 1fr 1fr; margin: 12px 12px 6px; border-bottom: 1px solid var(--line); }
.lx-tabs button { border: 0; background: none; color: var(--t3); font: 500 12.5px var(--ui); padding: 8px 0; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; }
.lx-tabs button.on { color: var(--ink); border-bottom-color: var(--acc); } .lx-tabs button i { font-style: normal; color: var(--t3); font: 400 11px var(--mono); margin-left: 4px; }
.lx-list { flex: 1; overflow: auto; padding: 4px 8px 12px; display: grid; align-content: start; gap: 2px; }
.lx-it { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 7px 8px; border-radius: 8px; border: 1px solid transparent; cursor: pointer; text-align: left; background: none; color: inherit; font: inherit; width: 100%; }
.lx-it:hover { background: var(--s1); } .lx-it.on { background: rgba(var(--acc-rgb), .08); border-color: rgba(var(--acc-rgb), .35); }
.lx-it .pic { width: 34px; height: 34px; border-radius: 8px; background: var(--s2); overflow: hidden; display: grid; place-items: center; font: 600 13px var(--mono); color: var(--t3); }
.lx-it .pic img { width: 100%; height: 100%; object-fit: cover; }
.lx-it b { display: block; font: 600 12.5px var(--ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--ink); }
.lx-it small { display: block; font: 400 11px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lx-it .x { all: unset; opacity: 0; width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center; color: var(--t3); }
.lx-it:hover .x { opacity: 1; } .lx-it .x:hover { background: var(--s3); color: var(--bad); }
.lx-live { font-style: normal; display: inline-block; padding: 0 5px; border-radius: 4px; background: rgba(111,220,156,.12); color: #6fdc9c; font: 600 10px/16px var(--ui); letter-spacing: .3px; text-transform: uppercase; }
.lx-e { padding: 26px 10px; text-align: center; font-size: 12px; color: var(--t3); }
.lx-main { min-width: 0; padding: 16px 20px 40px; }
.lx-empty { min-height: calc(100vh - 64px - 30px - 80px); display: grid; place-items: center; }
.lx-plus { display: grid; justify-items: center; gap: 10px; padding: 34px 44px; border-radius: 14px; border: 1px dashed var(--line2); background: var(--card-bg, var(--s1)); cursor: pointer; transition: border-color .2s, transform .2s; color: inherit; font: inherit; }
.lx-plus:hover { border-color: rgba(var(--acc-rgb), .6); transform: translateY(-2px); }
.lx-plus .o { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; background: rgba(var(--acc-rgb), .12); color: var(--acc); font: 300 30px/1 var(--ui); }
.lx-plus b { font: 600 16px var(--head); } .lx-plus small { font-size: 12.5px; color: var(--t3); }
.lx-head { display: flex; align-items: center; gap: 14px; padding: 12px 14px; margin-bottom: 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--card-bg, var(--s1)); }
.lx-head .pic { width: 52px; height: 52px; border-radius: 10px; background: var(--s2); overflow: hidden; display: grid; place-items: center; font: 600 18px var(--mono); color: var(--t3); flex: none; }
.lx-head .pic img { width: 100%; height: 100%; object-fit: cover; }
.lx-head .t { min-width: 0; flex: 1; } .lx-head .t b { font: 700 18px var(--head); letter-spacing: -.02em; } .lx-head .t b span { font: 500 13px var(--mono); color: var(--t3); margin-left: 8px; }
.lx-head .t small { display: flex; gap: 8px; align-items: center; margin-top: 3px; font: 500 12px var(--ui); color: var(--t3); }
.lx-head .t small i { width: 6px; height: 6px; border-radius: 50%; background: var(--t4, #555); display: inline-block; }
.lx-head .t small .tg { padding: 1px 7px; border-radius: 999px; background: var(--s2); color: var(--t2); }
.lx-stats { display: flex; gap: 22px; padding-right: 6px; } .lx-stats div { display: grid; gap: 2px; } .lx-stats span { font: 500 10.5px var(--ui); letter-spacing: .06em; text-transform: uppercase; color: var(--t3); } .lx-stats b { font: 600 13px var(--mono); color: var(--ink); }
.lx-main .lgrid { grid-template-columns: minmax(0, 1fr) 320px !important; gap: 12px; }
.lx-main .lgrid > .lcol { display: grid !important; gap: 12px; } .lx-main .lgrid > .lcol > .addrc { grid-column: auto !important; grid-row: auto !important; }
.lx-main .lgrid > .rail { grid-column: auto !important; grid-row: auto !important; top: 76px; }
.lx-card { display: grid; gap: 12px; }
/* the launch card: two columns (the coin | the market), BlockX surfaces, no scrolling */
.lc-back { position: fixed; inset: 0; z-index: 88; display: grid; place-items: center; padding: 14px; background: rgba(0,0,0,.6); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); animation: lcin .16s ease-out; }
.lc-back[hidden] { display: none; }
@keyframes lcin { from { opacity: 0 } } @keyframes lcup { from { transform: translateY(8px) scale(.985); opacity: .6 } }
.lc { width: min(1040px, 100%); max-height: calc(100vh - 28px); display: flex; flex-direction: column; border-radius: 12px; border: 1px solid #1f2024; background: #121212; box-shadow: 0 40px 100px -30px #000; animation: lcup .22s cubic-bezier(.2,.8,.2,1); }
.lc-h { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid #1f2024; }
.lc-h h3 { margin: 0; font: 600 16px/24px var(--head); color: #f0f5f5; } .lc-h .acts { display: flex; gap: 6px; align-items: center; }
.lc-b { overflow: auto; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr); }
.lc-b > .card { padding: 14px 16px !important; border: 0 !important; background: none !important; box-shadow: none !important; border-radius: 0 !important; }
.lc-b > .card::after { display: none !important; }
.lc-b > .card + .card { border-left: 1px solid #1f2024 !important; }
.lc-b > .card > .card-h { margin-bottom: 10px !important; }
.lc-b .card-h h3 { font: 500 12px/16px var(--ui) !important; letter-spacing: .6px !important; text-transform: uppercase; color: #676e70 !important; }
.lc-b .in, .lc-b select.in { background: #0a0a0a !important; border: 1px solid #1f2024 !important; border-radius: 8px !important; height: 36px; padding: 0 10px !important; font: 400 14px/20px var(--ui) !important; color: #f0f5f5; }
.lc-b textarea.in { height: auto; min-height: 56px !important; padding: 8px 10px !important; }
.lc-b .in:focus { border-color: rgba(var(--acc-rgb), .6) !important; box-shadow: none !important; }
.lc-b .in::placeholder { color: #4a4f52; }
.lc-b .fl { font: 500 14px/20px var(--ui) !important; color: #f0f5f5 !important; gap: 6px !important; }
.lc-b .hint { font: 400 12px/16px var(--ui) !important; color: #676e70 !important; }
.lc-b .grid { gap: 10px !important; }
.lc-b .cointop { grid-template-columns: 104px minmax(0, 1fr) !important; gap: 12px !important; }
.lc-b .cointop .drop { border-radius: 8px !important; border-color: #1f2024 !important; background: #0a0a0a !important; padding: 8px !important; }
.lc-b .cointop .drop .pv { max-width: 78px !important; border-radius: 8px !important; }
.lc-b .seg { background: #0a0a0a !important; border: 1px solid #1f2024 !important; border-radius: 8px !important; padding: 2px !important; }
.lc-b .seg button { font: 500 12.5px/18px var(--ui) !important; padding: 5px 10px !important; border-radius: 6px !important; color: #676e70; }
.lc-b .seg button.on { color: #f0f5f5 !important; }
.lc-b .seg .thumb { top: 2px !important; bottom: 2px !important; border-radius: 6px !important; background: #1f2024 !important; box-shadow: none !important; }
.lc-b #venue { display: grid !important; grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 6px !important; padding: 0 !important; border: 0 !important; background: none !important; }
.lc-b #venue button.vbtn { height: 34px !important; border: 1px solid #1f2024 !important; background: #0a0a0a !important; border-radius: 8px !important; color: #c8ccce !important; justify-content: flex-start !important; padding: 0 10px !important; }
.lc-b #venue button.vbtn.on { border-color: var(--acc) !important; background: rgba(var(--acc-rgb), .1) !important; color: #f0f5f5 !important; }
.lc-b .mflow { gap: 10px 14px !important; }
.lc-b .mflow > * { flex: 1 1 calc(50% - 7px) !important; min-width: 0; }
.lc-b .mflow > .wide, .lc-b .mflow > .fl:has(#venue, #pair, #mpair, #fpair, #epair, #xvenue, #xpair, #fbMode, #mstart, #mgrad, #xtier, #privBox:not([hidden]), .tp:not([hidden])) { flex-basis: 100% !important; }
.lc-b .mflow > .fl > p.hint { -webkit-line-clamp: 1; }
.lc-b .mflow .seg { flex-wrap: nowrap; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
.lc-f { display: flex; align-items: center; gap: 8px; padding: 10px 16px; border-top: 1px solid #1f2024; }
.lc-f .m { margin-right: auto; font: 400 12px/16px var(--ui); color: #676e70; }
.lc-f .btn, .lc-h .btn { height: 34px; border-radius: 8px; }
@media (max-width: 980px) { .lc-b { grid-template-columns: 1fr; } .lc-b > .card + .card { border-left: 0 !important; border-top: 1px solid #1f2024 !important; } .lx { grid-template-columns: 1fr; margin: 0 -16px; } .lx-side { position: static; height: auto; border-right: 0; border-bottom: 1px solid var(--line); } .lx-list { max-height: 220px; } .lx-main .lgrid { grid-template-columns: 1fr !important; } .lx-stats { display: none; } }`
  document.head.appendChild(st)

  // ---------------------------------------------------------------- the form <-> a draft
  const form = () => $('lcBody')
  function capture() {
    const f = form(); if (!f) return null
    const segs = {}; f.querySelectorAll('.seg[id]').forEach((s) => { const b = s.querySelector('button.on'); if (b) segs[s.id] = b.dataset.v })
    const vals = {}; f.querySelectorAll('input[id], textarea[id], select[id]').forEach((i) => { if (i.type !== 'file' && i.type !== 'password' && !/^(caImg|fbEach)$/.test(i.id)) vals[i.id] = i.type === 'checkbox' ? i.checked : i.value })
    // the dev buy and "launch from" sit in the rail, outside the card: kept with the draft too
    for (const id of ['buy', 'fromSel']) { const i = $(id); if (i) vals[id] = i.value }
    const sp = [...($('splits')?.children || [])].map((d) => [...d.querySelectorAll('input')].map((i) => i.value))
    return { name: $('name').value, sym: $('sym').value, venue: typeof venue === 'string' ? venue : 'pump', segs, vals, splits: sp, pic: typeof pic64 === 'string' ? pic64 : null }
  }
  function apply(d) {
    applying = true
    try {
      const click = (id, v) => { const b = $(id)?.querySelector(`button[data-v="${v}"]`); if (b && !b.classList.contains('on')) b.click() }
      if (d.venue) click('venue', d.venue)
      for (const [id, v] of Object.entries(d.segs || {})) if (id !== 'venue') click(id, v)
      for (const [id, v] of Object.entries(d.vals || {})) { const i = $(id); if (!i) continue; if (i.type === 'checkbox') i.checked = !!v; else i.value = v ?? ''; if (id === 'fromSel') i.dispatchEvent(new Event('change', { bubbles: true })) }
      for (const id of ['name', 'sym', 'desc', 'x', 'web', 'tg', 'buy', 'qc']) $(id)?.dispatchEvent(new Event('input', { bubbles: true }))
      $('splits').innerHTML = ''
      for (const [a, p] of d.splits || []) { $('addSplit').click(); const ins = $('splits').lastElementChild?.querySelectorAll('input'); if (ins) { ins[0].value = a || ''; ins[1].value = p || '' } }
      pic64 = d.pic || null
      if (pic64) { $('pv').innerHTML = `<img src="${pic64}" alt="">`; $('pvX').hidden = false } else { $('pvX')?.click?.() }
      try { summary() } catch {}
    } finally { applying = false }
  }
  function blank() {
    applying = true
    try {
      for (const id of ['name', 'sym', 'desc', 'x', 'web', 'tg', 'qc']) { const i = $(id); if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })) } }
      $('buy').value = '0'; $('buy').dispatchEvent(new Event('input', { bubbles: true })); $('splits').innerHTML = ''
      if (typeof pic64 === 'string' && pic64) $('pvX')?.click?.(); pic64 = null
      try { summary() } catch {}
    } finally { applying = false }
  }
  let saveT = 0
  function autosave() {
    if (applying || !active) return
    clearTimeout(saveT); saveT = setTimeout(() => {
      const d = cur(); if (!d || d.mint) return
      Object.assign(d, capture(), { at: Date.now() }); store(list); paintList(); paintHead()
    }, 300)
  }

  // ---------------------------------------------------------------- list, head, empty state
  const pic = (d) => (d.pic || d.image ? `<img src="${esc(d.pic || d.image)}" alt="">` : esc(((d.sym || d.symbol || d.name || '?') + '')[0]?.toUpperCase() || '?'))
  const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago' }
  function launched() {
    let h = []; try { h = JSON.parse(localStorage.getItem('dzz-history') || '[]') } catch {}
    return h.filter((x) => x?.mint).map((x) => ({ id: 'h:' + x.mint, mint: x.mint, name: x.name, sym: x.symbol, image: typeof x.image === 'string' && x.image.length < 2000 ? x.image : '', at: x.at, venue: x.venue || 'pump' }))
  }
  function paintList() {
    // one list: drafts, and launches that went live from here (tagged live); launched coins also live in My coins and History
    const drafts = [...list].sort((a, b) => (b.liveAt || b.at) - (a.liveAt || a.at))
    $('lxNd').textContent = drafts.length || ''
    const rows = drafts.filter((d) => !q || `${d.name} ${d.sym} ${d.mint || ''}`.toLowerCase().includes(q))
    $('lxList').innerHTML = rows.length ? rows.map((d) => `<button type="button" class="lx-it${d.id === active ? ' on' : ''}" data-id="${esc(d.id)}"><span class="pic">${pic(d)}</span><span style="min-width:0"><b>${esc(d.name || 'Untitled coin')}${d.sym ? ` <span style="color:var(--t3);font-weight:500">$${esc(d.sym)}</span>` : ''}</b><small>${esc(VENUES[d.venue] || d.venue || '')} · ${d.mint ? '<em class="lx-live">live</em> ' + esc(d.mint.slice(0, 4) + '…' + d.mint.slice(-4)) : 'draft'} · ${ago(d.liveAt || d.at || Date.now())}</small></span><span style="display:flex;gap:2px">${d.mint ? `<span class="re ch" data-chart="${esc(d.mint)}" title="Open its chart"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M4 19V5M4 19h16M8 15l4-5 3 3 5-7"/></svg></span><span class="re" data-re="${esc(d.id)}" title="Relaunch: a new draft with the same details and settings">↻</span>` : ''}<span class="x" data-del="${esc(d.id)}" title="${d.mint ? 'Remove from this list (the coin stays in My coins and History)' : 'Delete draft'}">×</span></span></button>`).join('')
      : `<div class="lx-e">No launches yet.<br>Press New launch.</div>`
  }
  function paintHead() {
    const d = cur(), on = !!d
    $('lxEmpty').hidden = on; $('lxWork').hidden = !on
    if (!d) return
    $('lxPic').innerHTML = pic(d)
    $('lxName').innerHTML = `${esc(d.name || 'Untitled coin')}${d.sym ? `<span>$${esc(d.sym)}</span>` : ''}`
    $('lxSub').innerHTML = `${d.mint ? '<i style="background:#6fdc9c"></i>Live' : '<i></i>Not deployed'}<span class="tg">${esc(VENUES[d.venue] || 'pump.fun')}</span>${d.segs?.pair ? `<span class="tg">${esc(d.segs.pair)} pair</span>` : ''}`
    const buy = +(d.vals?.buy || 0), mode = d.segs?.fbMode && d.segs.fbMode !== 'dev' ? { first: 'First block', blocks: 'Blocks', spread: 'Spread' }[d.segs.fbMode] : 'Dev only'
    $('lxRe').hidden = $('lxChk2').hidden = $('lxCh').hidden = !d.mint
    $('lxStats').style.display = d.mint ? 'none' : ''   // setup numbers: only while it is a draft
    $('lxStats').innerHTML = `<div><span>Dev buy</span><b>${buy ? buy + ' SOL' : '–'}</b></div><div><span>Mode</span><b>${esc(mode)}</b></div><div><span>Saved</span><b>${ago(d.at)}</b></div>`
  }
  function select(id, { open = false } = {}) {
    if (id && id.startsWith('h:')) { window.DzzRx?.openCoin?.(id.slice(2)) || (location.hash = 'history'); return }
    if (active && !cur()?.mint) { const d = cur(); if (d) { Object.assign(d, capture()); store(list) } }
    active = id; try { id ? localStorage.setItem(ACT, id) : localStorage.removeItem(ACT) } catch {}
    const d = cur(); if (d) apply(d); else blank()
    paintList(); paintHead(); if (open) openCard()
  }
  // the live chart of a launched coin, any time: closing it is never final
  function chart(d) {
    const L = window.DzzLive; if (!L || !d?.mint) return
    if (d.venue && !/^(pump|meteora)$/.test(d.venue)) return L.view(d.mint)
    L.open(d.mint, { ...(d.venue ? { venue: d.venue === 'meteora' ? 'met' : 'pump' } : {}), sym: d.sym || '', name: d.name || '', image: typeof d.image === 'string' && d.image.length < 2000 ? d.image : '' }); scrollTo({ top: 0, behavior: 'smooth' })
  }
  function newLaunch() {
    if (active && cur()) { Object.assign(cur(), capture()); store(list) }
    const d = { id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), name: '', sym: '' }
    list.unshift(d); store(list); tab = 'draft'; setTab()
    active = d.id; try { localStorage.setItem(ACT, d.id) } catch {}
    blank(); Object.assign(d, capture()); store(list); paintList(); paintHead(); openCard()
  }
  // relaunch: the launched draft's copy, same name, same pad, pair, fees, dev buy and launch mode; no mint, so it gets a new address
  function relaunch(idOrMint) {
    const d = list.find((x) => x.id === idOrMint || (x.mint && x.mint === idOrMint)); if (!d) return false
    if (active && cur() && !cur().mint) { Object.assign(cur(), capture()); store(list) }
    const c = { ...JSON.parse(JSON.stringify(d)), id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), from: d.mint || d.from || null }
    delete c.mint; delete c.liveAt
    list.unshift(c); store(list); select(c.id, { open: true }); return true
  }
  function openCard() { $('lcBack').hidden = false; setTimeout(() => { dispatchEvent(new Event('resize')); $('name')?.focus() }, 40) }
  function closeCard() { if (active) { const d = cur(); if (d && !d.mint) { Object.assign(d, capture(), { at: Date.now() }); store(list) } } $('lcBack').hidden = true; paintList(); paintHead() }
  const setTab = () => $('lxTabs')?.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === 'draft'))

  // ---------------------------------------------------------------- build: rearrange the Launch view
  function build() {
    const view = document.querySelector('.view[data-view="launch"]'), grid = view?.querySelector('.lgrid'); if (!grid || $('lxRoot')) return
    const lcol = grid.querySelector('.lcol'), coin = lcol.children[1], market = lcol.children[2]
    const root = document.createElement('div'); root.className = 'lx'; root.id = 'lxRoot'
    root.innerHTML = `<aside class="lx-side"><div class="lx-sh">Launches <small id="lxCount"></small></div>
        <label class="lx-q"><svg class="ic sm" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input id="lxQ" placeholder="Search…" autocomplete="off" spellcheck="false"></label>
        <button type="button" class="lx-new" id="lxNew"><span style="font:300 18px/1 var(--ui)">+</span>New launch</button>
        <div class="lx-tabs" id="lxTabs"><button type="button" data-t="draft" class="on">Launches<i id="lxNd"></i></button></div>
        <div class="lx-list" id="lxList"></div></aside>
      <div class="lx-main"><div class="lx-empty" id="lxEmpty"><button type="button" class="lx-plus" id="lxPlus"><span class="o">+</span><b>Create a new launch</b><small>Or pick one from your list on the left</small></button></div>
        <div id="lxWork" hidden><div class="lx-head"><span class="pic" id="lxPic"></span><div class="t"><b id="lxName"></b><small id="lxSub"></small></div><div class="lx-stats" id="lxStats"></div><button type="button" class="btn sm acc" id="lxCh" hidden title="The live chart, your wallets and the creator fees">Open chart</button><button type="button" class="btn sm ghost" id="lxChk2" hidden title="Authorities, holders, the dev wallet, the pool">Check</button><button type="button" class="btn sm ghost" id="lxRe" hidden title="A new draft with the same details and settings, at a new address">Relaunch</button><button type="button" class="btn sm" id="lxEdit"><svg class="ic sm"><use href="/assets/icons.svg#sliders"/></svg>Edit launch card</button></div></div></div>`
    const back = document.createElement('div'); back.className = 'lc-back'; back.id = 'lcBack'; back.hidden = true
    back.innerHTML = `<div class="lc" role="dialog" aria-label="Launch card"><div class="lc-h"><h3>Launch token</h3><div class="acts"><button type="button" class="btn sm ghost" id="lcDup">Duplicate</button><button type="button" class="iconbtn" id="lcX" aria-label="Close" style="width:30px;height:30px"><svg class="ic sm"><use href="/assets/icons.svg#close"/></svg></button></div></div>
      <div class="lc-b" id="lcBody"></div><div class="lc-f"><span class="m">Saved as you type · Esc closes</span><button type="button" class="btn acc" id="lcDone">Save</button></div></div>`
    view.insertBefore(root, grid); document.body.appendChild(back)
    $('lxWork').appendChild(grid)          // address finder + rail: the workspace
    $('lcBody').append(coin, market)       // the coin + the market: the launch card
    // wiring
    $('lxNew').onclick = newLaunch; $('lxPlus').onclick = newLaunch; $('lxEdit').onclick = openCard
    $('lxRe').onclick = () => { const d = cur(); if (d?.mint) relaunch(d.id) }
    $('lxCh').onclick = () => { const d = cur(); if (d?.mint) chart(d) }
    $('lxChk2').onclick = () => { const d = cur(); if (d?.mint) window.DzzTokenCheck?.open(d.mint) }
    $('lcX').onclick = closeCard; $('lcDone').onclick = closeCard
    back.addEventListener('mousedown', (e) => { if (e.target === back) closeCard() })
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !back.hidden) closeCard() })
    $('lcDup').onclick = () => { const d = cur(); if (!d) return; Object.assign(d, capture()); const c = { ...JSON.parse(JSON.stringify(d)), id: 'd' + Date.now().toString(36), at: Date.now(), name: (d.name || 'Untitled') + ' copy' }; delete c.mint; list.unshift(c); store(list); select(c.id, { open: true }) }
    $('lxTabs').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; setTab(); paintList() }
    $('lxQ').oninput = (e) => { q = e.target.value.trim().toLowerCase(); paintList() }
    $('lxList').onclick = async (e) => {
      const re = e.target.closest('[data-re]'); if (re) { e.stopPropagation(); relaunch(re.dataset.re); return }
      const x = e.target.closest('[data-del]')
      if (x) { e.stopPropagation(); const d = list.find((y) => y.id === x.dataset.del); if (d && (d.name || d.sym || d.pic) && !(await (window.dzzAsk?.(d.mint ? 'Remove from this list?' : 'Delete this draft?', d.mint ? `${d.name || 'This coin'} stays in My coins and History.` : `${d.name || 'Untitled coin'} goes from your list.`, d.mint ? 'Remove' : 'Delete') ?? Promise.resolve(confirm('Delete this draft?'))))) return; list = list.filter((y) => y.id !== x.dataset.del); store(list); if (active === x.dataset.del) select(null); else paintList(); return }
      const b = e.target.closest('[data-id]'); if (b) { select(b.dataset.id); const d = cur(); if (d?.mint) chart(d) }   // a live coin opens on its chart, also after it was closed
    }
    // every edit in the card saves into the draft
    $('lcBody').addEventListener('input', autosave); $('lcBody').addEventListener('click', () => setTimeout(autosave, 0)); $('lcBody').addEventListener('change', autosave)
    $('buy')?.addEventListener('input', autosave); $('fromSel')?.addEventListener('change', autosave)
    new MutationObserver(autosave).observe($('pv'), { childList: true })
    // a launch that goes live stays here, tagged live, with its workspace (tasks, live view) still open
    new MutationObserver(() => {
      if (!$('done')?.querySelector('.done')) return
      const d = cur(); let h = []; try { h = JSON.parse(localStorage.getItem('dzz-history') || '[]') } catch {}
      if (d && h[0]?.mint && Date.now() - (h[0].at || 0) < 120000 && !d.mint) { d.mint = h[0].mint; d.liveAt = Date.now(); store(list); paintList(); paintHead() }
    }).observe($('done'), { childList: true, subtree: true })
    // the old Address / Coin / Market numbering reads oddly once split up
    document.querySelectorAll('.view[data-view="launch"] .card-h .step, #lcBody .card-h .step').forEach((s) => (s.hidden = true))
    // start where you left off
    if (active && cur()) { apply(cur()) }
    paintList(); paintHead()
    // a vamp or a deploy from the extension fills the form: give it a draft of its own and show the card
    addEventListener('message', (e) => { if (e.data?.dzzExtIn && /vamp|deploy/.test(e.data.type) && !active) setTimeout(() => { newLaunch() }, 0) })
  }
  addEventListener('DOMContentLoaded', () => setTimeout(build, 0))
  addEventListener('hashchange', () => { if (location.hash.startsWith('#launch')) { paintList(); paintHead() } })
  window.DzzLaunches = { list: () => list, open: openCard, new: newLaunch, select, relaunch, chart }
})()
