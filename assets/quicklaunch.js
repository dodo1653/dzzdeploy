// dzz Launch slots + Task presets (BlockX's "Quick Launch" slots and "Global Task Presets", kept in this browser).
//   Launch slots 1 / 2 / 3   a slim dock across the top of the Launch workspace (it was "Quick launch" in the Launches sidebar
//                            until 2026-12-21). Each slot holds a draft: the pad, its pair and options, fees, fee split, dev buy,
//                            launch from, launch mode with its wallets and amounts, the links (X, website, Telegram), the tasks,
//                            and the coin it was saved from (name, ticker, picture; the chip shows them). Click a slot (or press
//                            1 / 2 / 3 on the Launch page while not typing): a new draft with all of it. An empty slot saves the
//                            open draft. Right-click or ⋯: Load / Launch now (asks first) / Replace with the current draft / Clear.
//   Task presets             a "Presets" button on the Tasks card. Save the tasks of this launch under a name, then Load
//                            them on another one. Load replaces only the tasks: pad, pair, dev buy, wallets and fees stay.
// Saved in localStorage: 'dzz-quick-launch' (the three slots) and 'dzz-task-presets' (the named task sets).
// For keybinds: window.DzzQuickLaunch = { slots(), use(n), save(n) } and window.DzzTaskPresets = { list(), load(name), save(name) }.
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const QK = 'dzz-quick-launch', PK = 'dzz-task-presets', TK = 'dzz-tasks', ACT = 'dzz-launch-active'
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d } catch { return d } }
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
  const toast = (t, err) => { try { window.dzzToast ? window.dzzToast(t, err) : null } catch {} }
  const clone = (o) => JSON.parse(JSON.stringify(o ?? null))
  const VENUES = { pump: 'pump.fun', meteora: 'Meteora', float: 'Float', elysium: 'Elysium', etchy: 'Etchy' }
  const PAIR_SEG = { pump: 'pair', meteora: 'mpair', float: 'fpair', elysium: 'epair', etchy: 'xvenue' }
  const MODES = { first: 'First block', blocks: 'Blocks', spread: 'Spread' }
  const TASKS = [['dev', 'Sell dev'], ['dump', 'Dump'], ['counter', 'Counter-sell'], ['stopBuy', 'Stop buying'], ['snipe', 'Sniper'], ['buy', 'Buy task']]
  // fields that belong to one coin, or are passing state: never part of a saved setup
  const SKIP = /^(name|sym|desc|caImg|file|xrune|tq|privAmt|eAmt|tkCa)$/
  const draftId = () => { try { return localStorage.getItem(ACT) || '_' } catch { return '_' } }
  const onLaunch = () => document.querySelector('.view[data-view="launch"]')?.hidden === false

  // ---------------------------------------------------------------- styles
  const st = document.createElement('style')
  st.textContent = `
/* Launch slots (was Quick launch in the sidebar; user 2026-12-21: remade, moved to the top of the Launch workspace): one slim
   dock, three chips (key, picture, $TICKER + pad, dev buy / mode / tasks), empty slots as a quiet "+ Save draft" */
.ls { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; padding: 6px 8px 6px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--card-bg, var(--s1)); min-width: 0; }
.ls-l { flex: none; font: 500 12.5px/16px var(--ui); color: var(--t2, #c8ccce); }
.ls-g { flex: 1; min-width: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.ls-k { flex: none; display: flex; align-items: center; gap: 3px; font: 400 11px var(--ui); color: var(--t3); }
.ls-k kbd, .ls-s kbd { min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box; display: inline-grid; place-items: center; border-radius: 5px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); font: 500 10.5px/1 var(--mono); color: var(--t3); }
.ls-s { position: relative; display: flex; align-items: center; gap: 8px; height: 40px; min-width: 0; padding: 0 4px 0 7px; border-radius: 8px; border: 1px solid var(--line); background: var(--bg, #0a0a0a); cursor: pointer; transition: border-color .15s, background .15s; }
.ls-s:hover { border-color: var(--line2, #2a2c31); background: var(--s2, #151619); } .ls-s:focus-visible { outline: 0; border-color: rgba(var(--acc-rgb), .6); }
.ls-s.hot { border-color: rgba(var(--acc-rgb), .45); } .ls-s.hot kbd { background: var(--acc); border-color: var(--acc); color: #0a0a0a; }
.ls-s.full kbd { color: var(--ink); }
.ls-s .pic { flex: none; width: 26px; height: 26px; border-radius: 7px; background: var(--s2, #151619); overflow: hidden; display: grid; place-items: center; }
.ls-s .pic img { width: 100%; height: 100%; object-fit: cover; } .ls-s .pic i { font: 600 12px var(--mono); font-style: normal; color: var(--t3); }
.ls-s .t { flex: 1; min-width: 0; display: grid; }
.ls-s .t b { display: flex; align-items: center; gap: 5px; min-width: 0; font: 600 12.5px/16px var(--ui); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ls-s .t b img.v { width: 12px; height: 12px; object-fit: contain; flex: none; opacity: .9; }
.ls-s .t small { font: 400 11px/14px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.ls-s:not(.full) { background: none; } .ls-add { flex: 1; min-width: 0; font: 500 12px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ls-s:not(.full):hover .ls-add { color: var(--ink); }
.ls-s .m { all: unset; flex: none; width: 24px; height: 24px; border-radius: 6px; display: grid; place-items: center; color: var(--t3); font: 600 13px/1 var(--ui); letter-spacing: 1px; opacity: .6; transition: opacity .15s, background .15s; }
.ls-s:hover .m, .ls-s .m[aria-expanded="true"] { opacity: 1; } .ls-s .m:hover, .ls-s .m[aria-expanded="true"] { background: var(--s3, #1f2024); color: var(--ink); }
@media (max-width: 1100px) { .ls-k { display: none; } }
@media (max-width: 760px) { .ls { flex-wrap: wrap; padding: 8px; } .ls-g { flex-basis: 100%; grid-template-columns: 1fr; } }
.ql-menu input { width: calc(100% - 16px); margin: 2px 8px 6px; height: 30px; padding: 0 9px; border-radius: 7px; border: 1px solid rgba(var(--acc-rgb), .6); background: #0a0a0a; color: #f0f5f5; font: 500 12.5px var(--ui); outline: 0; box-sizing: border-box; }
@keyframes qlin { from { opacity: 0; transform: translateY(6px) } }
.ql-menu { position: fixed; z-index: 95; min-width: 210px; padding: 4px; border-radius: 10px; border: 1px solid #1f2024; background: #121212; box-shadow: 0 18px 50px -12px #000; animation: qlin .14s ease-out; }
.ql-menu[hidden] { display: none; }
.ql-menu .ql-lb { padding: 6px 9px 4px; font: 500 11px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; }
.ql-menu .ql-lb span { text-transform: none; letter-spacing: 0; color: #c8ccce; }
.ql-menu button { display: flex; align-items: center; gap: 9px; width: 100%; height: 32px; padding: 0 9px; border: 0; border-radius: 6px; background: none; color: #c8ccce; font: 400 13px var(--ui); text-align: left; cursor: pointer; }
.ql-menu button:hover { background: #1a1b1e; color: #f0f5f5; } .ql-menu button.bad:hover { color: var(--bad, #f26d7e); }
.ql-menu button svg { width: 14px; height: 14px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; opacity: .8; }
.ql-menu hr { border: 0; border-top: 1px solid #1f2024; margin: 4px 2px; }
.ql-menu .ql-sub { padding: 2px 9px 6px; font: 400 11.5px/15px var(--ui); color: #676e70; }

.tp-back { position: fixed; inset: 0; z-index: 94; display: grid; place-items: center; padding: 16px; background: rgba(0,0,0,.55); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); animation: lcin .14s ease-out; }
.tp-back[hidden] { display: none; }
.tp { width: min(480px, 100%); border-radius: 12px; border: 1px solid #1f2024; background: #121212; box-shadow: 0 40px 100px -30px #000; animation: qlin .18s cubic-bezier(.2,.8,.2,1); color: #c8ccce; font: 400 13px var(--ui); }
.tp-h { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid #1f2024; }
.tp-h h3 { margin: 0; font: 600 15px/22px var(--head, var(--ui)); color: #f0f5f5; }
.tp-h button { width: 28px; height: 28px; border: 0; border-radius: 7px; background: none; color: #676e70; display: grid; place-items: center; cursor: pointer; }
.tp-h button:hover { background: #1a1b1e; color: #f0f5f5; }
.tp-b { padding: 14px 16px; display: grid; gap: 14px; }
.tp-b p { margin: 0; font: 400 12px/17px var(--ui); color: #676e70; }
.tp-lb { font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; margin-bottom: 5px; }
.tp-cur { padding: 9px 11px; border-radius: 8px; border: 1px solid #1f2024; background: #0a0a0a; }
.tp-cur b { font: 500 13.5px/20px var(--ui); color: #f0f5f5; } .tp-cur small { display: block; font: 400 12px/16px var(--ui); color: #676e70; margin-top: 1px; }
.tp-row { display: flex; gap: 6px; align-items: center; }
.tp-row select, .tp-row input { flex: 1; min-width: 0; height: 34px; padding: 0 10px; border-radius: 8px; border: 1px solid #1f2024; background: #0a0a0a; color: #f0f5f5; font: 400 13px var(--ui); outline: 0; color-scheme: dark; box-sizing: border-box; }
.tp-row select:focus, .tp-row input:focus { border-color: rgba(var(--acc-rgb), .6); }
.tp-row .btn { height: 34px; border-radius: 8px; white-space: nowrap; }
.tp-row .btn[disabled] { opacity: .4; pointer-events: none; }
.tp-row .del { width: 34px; padding: 0; display: grid; place-items: center; }
.tp-row .del.sure { color: var(--bad, #f26d7e); border-color: rgba(242,109,126,.5); width: auto; padding: 0 10px; }
.tp-row .del svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.tp-pv { font: 400 12px/16px var(--ui); color: #676e70; min-height: 16px; margin-top: 6px; } .tp-pv b { color: #c8ccce; font-weight: 500; }
.tp-f { display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 10px 16px; border-top: 1px solid #1f2024; }
.tp-f .m { margin-right: auto; font: 400 12px var(--ui); color: #676e70; }
.tp-f .btn { height: 34px; border-radius: 8px; } .tp-f .btn[disabled] { opacity: .4; pointer-events: none; }
#tkPresets { margin-right: 6px; }`
  document.head.appendChild(st)

  // ---------------------------------------------------------------- tasks of a draft
  const tasksOf = (id = draftId()) => clone(read(TK, {})[id] || {})
  const setTasks = (cfg, id = draftId()) => { const a = read(TK, {}); a[id] = clone(cfg); write(TK, a) }
  const repaintTasks = () => { try { dispatchEvent(new StorageEvent('storage', { key: ACT })) } catch {} }
  // every task that is on, named as on the Tasks card (a task added there later shows by its key until it gets a name here)
  // extra Buy tasks (buyX: Buy task 2, 3) count as their own tasks
  const taskNames = (cfg) => { const known = new Map(TASKS); return [...[...TASKS.map(([k]) => k), ...Object.keys(cfg || {}).filter((k) => !known.has(k) && k !== 'buyX')].filter((k) => cfg?.[k]?.on).map((k) => known.get(k) || k.replace(/^./, (c) => c.toUpperCase()).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/^./, (c) => c.toUpperCase())), ...(Array.isArray(cfg?.buyX) ? cfg.buyX : []).map((x, i) => (x?.on ? `Buy task ${i + 2}` : '')).filter(Boolean)] }
  const taskLine = (cfg) => { const n = taskNames(cfg); return n.length ? `${n.length} task${n.length === 1 ? '' : 's'} · ${n.join(', ')}` : 'No tasks on' }

  // ---------------------------------------------------------------- a whole setup: read it from the form, put it back
  function snapshot() {
    const f = $('lcBody'); if (!f) return null
    const segs = {}; f.querySelectorAll('.seg[id]').forEach((s) => { const b = s.querySelector('button.on'); if (b) segs[s.id] = b.dataset.v })
    const vals = {}; f.querySelectorAll('input[id], textarea[id], select[id]').forEach((i) => { if (i.type !== 'file' && i.type !== 'password' && !SKIP.test(i.id)) vals[i.id] = i.type === 'checkbox' ? i.checked : i.value })
    const splits = [...($('splits')?.children || [])].map((d) => [...d.querySelectorAll('input')].map((i) => i.value)).filter((r) => r.some(Boolean))
    let picked = []; try { picked = (window.DzzFB?.picked?.() || []).map((x) => [x.w.publicKey, x.sol]) } catch {}
    return {
      venue: segs.venue || (typeof venue === 'string' ? venue : 'pump'), segs, vals, splits,
      buy: $('buy')?.value || '0', from: $('fromSel')?.value || '',
      fb: { mode: segs.fbMode || 'dev', picked }, tasks: tasksOf(),
    }
  }
  function summary(s) {
    if (!s) return ''
    const v = s.venue || 'pump', pair = s.segs?.[PAIR_SEG[v]], parts = [VENUES[v] || v]
    if (pair && v !== 'etchy') parts.push(pair === 'TOKEN' || pair === 'ANY' ? 'token pair' : pair === 'COIN' ? 'coin pair' : pair)
    if (+s.buy > 0) parts.push(`${+s.buy} dev`)
    if (v === 'pump' && MODES[s.fb?.mode]) parts.push(`${MODES[s.fb.mode]}${s.fb.picked?.length ? ` ×${s.fb.picked.length}` : ''}`)
    const t = taskNames(s.tasks).length; if (t) parts.push(`${t} task${t === 1 ? '' : 's'}`)
    return parts.join(' · ')
  }
  const click = (segId, v) => { const b = $(segId)?.querySelector(`button[data-v="${CSS.escape(String(v))}"]`); if (b && !b.classList.contains('on')) { b.click(); return true } return false }
  async function applySnap(s) {
    let missing = 0
    if (s.venue && click('venue', s.venue)) await sleep(80)
    // pair first (it shows its own fields), then every other choice
    const order = Object.keys(s.segs || {}).filter((k) => k !== 'venue').sort((a, b) => (/pair$/.test(b) ? 1 : 0) - (/pair$/.test(a) ? 1 : 0))
    for (const id of order) if (click(id, s.segs[id])) await sleep(16)
    for (const [id, v] of Object.entries(s.vals || {})) {
      const i = $(id); if (!i || SKIP.test(id)) continue
      if (i.type === 'checkbox') { if (i.checked !== !!v) { i.checked = !!v; i.dispatchEvent(new Event('change', { bubbles: true })) } continue }
      if (i.value === String(v ?? '')) continue
      i.value = v ?? ''
      if (id === 'manyMint' && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(i.value)) continue
      i.dispatchEvent(new Event(i.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    }
    // fee split
    if ($('splits') && $('addSplit')) {
      $('splits').innerHTML = ''
      for (const [a, p] of s.splits || []) { $('addSplit').click(); const ins = $('splits').lastElementChild?.querySelectorAll('input'); if (ins?.length) { ins[0].value = a || ''; if (ins[1]) ins[1].value = p || ''; ins[0].dispatchEvent(new Event('input', { bubbles: true })) } }
    }
    // dev buy
    const buy = $('buy'); if (buy && buy.value !== String(s.buy ?? '0')) { buy.value = s.buy ?? '0'; buy.dispatchEvent(new Event('input', { bubbles: true })) }
    // launch from: its list fills after the pad is set, so give it a moment
    const sel = $('fromSel')
    if (sel && s.from) for (let k = 0; k < 12; k++) {
      if ([...sel.options].some((o) => o.value === s.from)) { if (sel.value !== s.from) { sel.value = s.from; sel.dispatchEvent(new Event('change', { bubbles: true })) } break }
      await sleep(120); if (k === 11) missing++
    }
    // launch mode wallets and their amounts (wallets deleted since are skipped)
    const picks = s.fb?.picked || []
    if (picks.length && $('fbList') && s.fb.mode !== 'dev') {
      $('fbNone')?.click()
      for (const [pk] of picks) { const c = $('fbList').querySelector(`input[data-k="${CSS.escape(pk)}"]`); if (!c) { missing++; continue } if (!c.checked) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })) } }
      for (const [pk, sol] of picks) { const a = $('fbList').querySelector(`input[data-s="${CSS.escape(pk)}"]`); if (a) { a.value = sol; a.dispatchEvent(new Event('change', { bubbles: true })) } }
    }
    // tasks, then let the Tasks card and the draft catch up
    setTasks(s.tasks || {}); repaintTasks()
    $('lcBody')?.dispatchEvent(new Event('change', { bubbles: true }))
    try { window.summary?.() } catch {}
    return { missing }
  }

  // ---------------------------------------------------------------- launch slots
  // A slot keeps the whole setup of a draft and, for its chip and "Launch now", the coin it was saved from (name, ticker, picture).
  const slotsRaw = () => { const a = read(QK, []); return [0, 1, 2].map((i) => (a[i] && a[i].snap ? a[i] : null)) }
  const setSlots = (a) => write(QK, a)
  let hot = 0, menuFor = 0
  const VIMG = { pump: '/assets/venues/pump.png', meteora: '/assets/venues/meteora.svg', float: '/assets/venues/float.png', elysium: '/assets/venues/elysium.svg', etchy: '/assets/venues/etchy.png' }
  // a chip's muted line: dev buy, launch mode, tasks
  const shortLine = (s) => { const v = s.venue || 'pump', m = v === 'pump' && MODES[s.fb?.mode], t = taskNames(s.tasks).length; return [+s.buy > 0 ? `dev ${+s.buy}` : 'no dev buy', m ? `${m}${s.fb.picked?.length ? ' ×' + s.fb.picked.length : ''}` : '', t ? `${t} task${t === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') }
  const coinOf = (s) => s.coin || {}
  function paintSlots() {
    const box = $('qlBox'); if (!box) return
    const a = slotsRaw()
    box.innerHTML = `<span class="ls-l">Launch slots</span><div class="ls-g">` + a.map((s, i) => {
      const n = i + 1, c = s ? coinOf(s) : {}, tk = c.sym ? '$' + c.sym : s?.name || ''
      if (!s) return `<div class="ls-s" role="button" tabindex="0" data-n="${n}" title="Slot ${n} is empty: click to save the open draft here (its setup, name, ticker and picture)"><kbd>${n}</kbd><span class="ls-add">+ Save draft</span><button type="button" class="m" data-menu="${n}" aria-label="Slot ${n} options" aria-expanded="${menuFor === n}">⋯</button></div>`
      return `<div class="ls-s full${hot === n ? ' hot' : ''}" role="button" tabindex="0" data-n="${n}" title="${esc(`Slot ${n} · ${tk}\n${summary(s.snap)}\nClick (or press ${n}): a new draft with all of it`)}">
        <kbd>${n}</kbd><span class="pic">${c.thumb ? `<img src="${esc(c.thumb)}" alt="">` : `<i>${esc((c.sym || s.name || '?')[0].toUpperCase())}</i>`}</span>
        <span class="t"><b>${esc(tk)}<img class="v" src="${VIMG[s.snap?.venue] || VIMG.pump}" alt="" title="${esc(VENUES[s.snap?.venue] || '')}"></b><small>${esc(shortLine(s.snap))}</small></span>
        <button type="button" class="m" data-menu="${n}" aria-label="Slot ${n} options" aria-expanded="${menuFor === n}">⋯</button></div>`
    }).join('') + `</div><span class="ls-k">keys <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd></span>`
  }
  // the open draft's coin, with a 64 px thumbnail for the chip
  async function coinNow() {
    const pic = typeof pic64 === 'string' ? pic64 : null, out = { name: ($('name')?.value || '').trim(), sym: ($('sym')?.value || '').trim().replace(/^\$+/, '').toUpperCase(), pic: pic && pic.length < 1_500_000 ? pic : null, thumb: null }
    if (pic) try { const im = new Image(); im.src = pic; await im.decode(); const cv = document.createElement('canvas'); cv.width = cv.height = 64; const s = Math.min(im.width, im.height); cv.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 64, 64); out.thumb = cv.toDataURL('image/jpeg', 0.8) } catch {}
    return out
  }
  async function save(n) {
    n = +n; if (!(n >= 1 && n <= 3)) return false
    const snap = snapshot(); if (!snap) { toast('Open a launch draft first, then save it into a slot', true); return false }
    const coin = await coinNow(), a = slotsRaw()
    a[n - 1] = { name: (coin.sym ? '$' + coin.sym : autoName(snap)).slice(0, 40), at: Date.now(), snap, coin }
    setSlots(a); paintSlots(); toast(`Slot ${n} saved: ${coin.sym ? '$' + coin.sym + ' · ' : ''}${summary(snap)}`); return true
  }
  const autoName = (s) => { const v = VENUES[s.venue] || s.venue, m = s.venue === 'pump' && MODES[s.fb?.mode]; return `${v}${m ? ' ' + m.toLowerCase() : ''}${+s.buy > 0 ? ' ' + +s.buy : ''}` }
  // the slot's coin into the new draft: name, ticker, picture
  function applyCoin(c) {
    const set = (id, v) => { const i = $(id); if (i && v && i.value !== v) { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })) } }
    set('name', c.name); set('sym', c.sym)
    if (c.pic) try { pic64 = c.pic; const pv = $('pv'); if (pv) pv.innerHTML = `<img src="${c.pic}" alt="">`; if ($('pvX')) $('pvX').hidden = false; if (typeof saveDraft === 'function') saveDraft(); window.summary?.() } catch {}
  }
  let busy = false
  async function use(n, go) {
    n = +n; const s = slotsRaw()[n - 1]
    if (!s) { toast(`Slot ${n} is empty: open a draft, then click the slot to save it there`); return false }
    if (busy || !window.DzzLaunches?.new) return false
    busy = true; closeMenu()
    try {
      if (!onLaunch()) { location.hash = 'launch'; await sleep(120) }
      window.DzzLaunches.new()
      await sleep(60)
      const r = await applySnap(clone(s.snap)), c = coinOf(s)
      applyCoin(c)
      hot = n; paintSlots()
      const ready = c.name && c.sym && c.pic
      const m = document.querySelector('#lcBack .lc-f .m'); if (m) { m.dataset.ql ||= m.textContent; m.textContent = `Slot ${n} loaded${ready ? '' : ' · add what is missing: name, ticker, picture'}` }
      if (go) {
        if (!ready || typeof launch !== 'function') { toast(`Slot ${n} loaded, but it needs a name, ticker and picture before it can launch`, true); return true }
        const ok = await (window.dzzAsk?.(`Launch $${c.sym} now?`, `A new launch from slot ${n}: ${summary(s.snap)}. It goes out as soon as you confirm.`, 'Launch now') ?? Promise.resolve(confirm(`Launch $${c.sym} now?`)))
        if (ok) { if ($('lcBack') && !$('lcBack').hidden) $('lcDone')?.click(); launch() }
        return true
      }
      setTimeout(() => $(ready ? 'name' : c.name ? 'sym' : 'name')?.focus(), 30)
      toast(r.missing ? `Slot ${n} loaded. ${r.missing} saved wallet${r.missing === 1 ? ' was' : 's were'} not found, check Launch mode.` : `Slot ${n} loaded${ready ? ': ready to launch' : ''}`, !!r.missing)
      return true
    } finally { busy = false }
  }
  function clear(n) { const a = slotsRaw(); a[n - 1] = null; setSlots(a); if (hot === n) hot = 0; paintSlots() }

  // the ⋯ menu
  let menu = null
  const ICON = {
    use: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    go: '<svg viewBox="0 0 24 24"><path d="M12 3c3 2 5 5.5 5 9.5L15 16H9l-2-3.5C7 8.5 9 5 12 3z"/><path d="M9 16l-2 4 3-1.5M15 16l2 4-3-1.5"/><circle cx="12" cy="10" r="1.6"/></svg>',
    save: '<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
    clr: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
  }
  function openMenu(n, x, y) {
    if (!menu) { menu = document.createElement('div'); menu.className = 'ql-menu'; menu.hidden = true; menu.setAttribute('role', 'menu'); document.body.appendChild(menu); menu.addEventListener('click', onMenu) }
    const s = slotsRaw()[n - 1], c = s ? coinOf(s) : {}; menuFor = n; paintSlots()
    menu.innerHTML = `<div class="ql-lb">Slot ${n}${s ? ` · <span>${esc(c.sym ? '$' + c.sym : s.name)}</span>` : ''}</div>${s ? `<div class="ql-sub">${esc(summary(s.snap))}</div>` : '<div class="ql-sub">Empty. Saves the open draft: pad, pair, fees, dev buy, launch mode, links, tasks, and its name, ticker and picture.</div>'}
      ${s ? `<button type="button" data-a="use">${ICON.use}Load</button><button type="button" data-a="go">${ICON.go}Launch now</button>` : ''}
      <button type="button" data-a="save">${ICON.save}${s ? 'Replace with the current draft' : 'Save the current draft here'}</button>
      ${s ? `<hr><button type="button" data-a="clr" class="bad">${ICON.clr}Clear</button>` : ''}`
    menu.hidden = false; menu.style.left = '0px'; menu.style.top = '0px'
    const r = menu.getBoundingClientRect()
    menu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px'
    menu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 38)) + 'px'
    menu.querySelector('button')?.focus({ preventScroll: true })
  }
  function closeMenu() { if (!menu || menu.hidden) return; menu.hidden = true; const n = menuFor; menuFor = 0; paintSlots(); if (n) document.querySelector(`.ls-s[data-n="${n}"] .m`)?.blur() }
  function onMenu(e) {
    const b = e.target.closest('button[data-a]'); if (!b) return; const n = menuFor, a = b.dataset.a
    closeMenu()
    if (a === 'use') use(n)
    if (a === 'go') use(n, true)
    if (a === 'save') save(n)
    if (a === 'clr') clear(n)
  }
  // the dock: across the top of the Launch workspace, above the draft (the sidebar block it replaces is gone)
  function mountSlots() {
    const main = document.querySelector('.lx-main'); if (!main || $('qlBox')) return
    const box = document.createElement('div'); box.className = 'ls'; box.id = 'qlBox'; main.prepend(box)
    box.addEventListener('click', (e) => {
      const m = e.target.closest('[data-menu]'); if (m) { e.stopPropagation(); const n = +m.dataset.menu; if (menuFor === n) return closeMenu(); const r = m.closest('.ls-s').getBoundingClientRect(); return openMenu(n, r.left, r.bottom + 6) }
      const row = e.target.closest('.ls-s'); if (!row) return
      // a full slot opens a new draft with it; an empty one takes the open draft
      const n = +row.dataset.n; slotsRaw()[n - 1] ? use(n) : save(n)
    })
    box.addEventListener('contextmenu', (e) => { const row = e.target.closest('.ls-s'); if (!row) return; e.preventDefault(); openMenu(+row.dataset.n, e.clientX, e.clientY) })
    box.addEventListener('keydown', (e) => { const row = e.target.closest('.ls-s'); if (row && e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); row.click() } })
    paintSlots()
  }

  // ---------------------------------------------------------------- task presets
  const presets = () => read(PK, []).filter((p) => p && p.name)
  const setPresets = (l) => write(PK, l.slice(0, 30))
  function savePreset(name, cfg = tasksOf()) {
    name = String(name || '').trim().slice(0, 64); if (!name) return false
    const l = presets().filter((p) => p.name !== name); l.unshift({ name, at: Date.now(), tasks: clone(cfg) }); setPresets(l); return true
  }
  function loadPreset(name) { const p = presets().find((x) => x.name === name); if (!p) return false; setTasks(p.tasks); repaintTasks(); return true }
  let dlg = null, pick = '', mode = 'pick', sureT = 0
  function openPresets() {
    if (!dlg) {
      dlg = document.createElement('div'); dlg.className = 'tp-back'; dlg.id = 'tpBack'; dlg.hidden = true
      dlg.innerHTML = `<div class="tp" role="dialog" aria-label="Task presets"><div class="tp-h"><h3>Task presets</h3><button type="button" data-a="x" aria-label="Close"><svg class="ic sm"><use href="/assets/icons.svg#close"/></svg></button></div>
        <div class="tp-b"><p>Load replaces only the tasks on this launch. The pad, pair, dev buy, wallets and fees stay as they are. Quick launch still applies its whole saved setup.</p>
          <div><div class="tp-lb">Current tasks</div><div class="tp-cur" id="tpCur"></div></div>
          <div><div class="tp-lb">Preset</div><div class="tp-row" id="tpRow"></div><div class="tp-pv" id="tpPv"></div></div></div>
        <div class="tp-f"><span class="m" id="tpMsg"></span><button type="button" class="btn ghost" data-a="x">Close</button><button type="button" class="btn acc" data-a="load" id="tpLoad">Load preset</button></div></div>`
      document.body.appendChild(dlg)
      dlg.addEventListener('mousedown', (e) => { if (e.target === dlg) closePresets() })
      dlg.addEventListener('click', onDlg)
      dlg.addEventListener('change', (e) => { if (e.target.id === 'tpSel') { pick = e.target.value; paintDlg() } })
      dlg.addEventListener('keydown', (e) => { if (e.target.id === 'tpName' && e.key === 'Enter') { e.preventDefault(); doSaveAs() } })
    }
    mode = 'pick'; if (!presets().some((p) => p.name === pick)) pick = ''
    $('tpMsg').textContent = ''; dlg.hidden = false; paintDlg(); setTimeout(() => $('tpSel')?.focus(), 30)
  }
  function closePresets() { if (dlg) dlg.hidden = true }
  function paintDlg() {
    const cur = tasksOf(), l = presets(), p = l.find((x) => x.name === pick)
    const n = taskNames(cur)
    $('tpCur').innerHTML = n.length ? `<b>${n.length} task${n.length === 1 ? '' : 's'}</b> <span style="color:#676e70">·</span> <b style="font-weight:400;color:#c8ccce">${esc(n.join(', '))}</b>` : `<b style="font-weight:400;color:#676e70">No tasks on for this launch</b>`
    if (mode === 'name') {
      $('tpRow').innerHTML = `<input id="tpName" maxlength="64" placeholder="Preset name" spellcheck="false" autocomplete="off" value="${esc(pick || '')}"><button type="button" class="btn acc sm" data-a="saveas2">Save</button><button type="button" class="btn ghost sm" data-a="cancel">Cancel</button>`
      $('tpPv').innerHTML = `Saves <b>${esc(taskLine(cur))}</b>${l.length >= 30 ? ' · the oldest preset goes (30 at most)' : ''}`
      setTimeout(() => { const i = $('tpName'); if (i) { i.focus(); i.select() } }, 10)
    } else {
      $('tpRow').innerHTML = `<select id="tpSel"><option value="">${l.length ? 'Select preset…' : 'No presets yet'}</option>${l.map((x) => `<option value="${esc(x.name)}"${x.name === pick ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
        <button type="button" class="btn sm" data-a="saveas"><svg class="ic sm"><use href="/assets/icons.svg#plus"/></svg>Save as</button>
        <button type="button" class="btn ghost sm" data-a="update"${p ? '' : ' disabled'} title="Save the current tasks into this preset">Update</button>
        <button type="button" class="btn ghost sm del" data-a="del"${p ? '' : ' disabled'} title="Delete this preset" aria-label="Delete preset"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg></button>`
      $('tpPv').innerHTML = p ? `Holds <b>${esc(taskLine(p.tasks))}</b>` : l.length ? '' : 'Turn tasks on for this launch, then Save as.'
    }
    $('tpLoad').disabled = !p || mode === 'name'
  }
  function doSaveAs() {
    const v = ($('tpName')?.value || '').trim(); if (!v) { $('tpName')?.focus(); return }
    const had = presets().some((p) => p.name === v)
    savePreset(v); pick = v; mode = 'pick'; paintDlg(); $('tpMsg').textContent = had ? `Replaced “${v}”` : `Saved “${v}”`
  }
  function onDlg(e) {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a
    if (a === 'x') return closePresets()
    if (a === 'saveas') { mode = 'name'; pick = ''; $('tpMsg').textContent = ''; return paintDlg() }
    if (a === 'saveas2') return doSaveAs()
    if (a === 'cancel') { mode = 'pick'; return paintDlg() }
    if (a === 'update' && pick) { savePreset(pick); paintDlg(); $('tpMsg').textContent = `Updated “${pick}”`; return }
    if (a === 'del' && pick) {
      if (!b.classList.contains('sure')) { b.classList.add('sure'); b.textContent = 'Delete?'; clearTimeout(sureT); sureT = setTimeout(() => b.isConnected && paintDlg(), 2600); return }
      clearTimeout(sureT); setPresets(presets().filter((p) => p.name !== pick)); $('tpMsg').textContent = `Deleted “${pick}”`; pick = ''; return paintDlg()
    }
    if (a === 'load' && pick) { const name = pick; loadPreset(name); closePresets(); toast(`Tasks from “${name}” loaded on this launch`) }
  }
  // the Presets button on the Tasks card (the card redraws itself, so put it back each time)
  let tkObs = null
  function mountPresetsBtn() {
    const card = $('tkCard'); if (!card) return
    if (!tkObs) { tkObs = new MutationObserver(() => mountPresetsBtn()); tkObs.observe(card, { childList: true }) }
    if ($('tkPresets')) return
    const end = card.querySelector('.card-h .end'); if (!end) return
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm ghost'; b.id = 'tkPresets'; b.title = 'Save these tasks or load a saved set'
    b.innerHTML = '<svg class="ic sm"><use href="/assets/icons.svg#sliders"/></svg>Presets'
    b.onclick = openPresets; end.prepend(b)
  }

  // ---------------------------------------------------------------- keys: 1 / 2 / 3 on the Launch page, Esc closes ours
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (dlg && !dlg.hidden) { e.stopImmediatePropagation(); e.preventDefault(); if (mode === 'name') { mode = 'pick'; paintDlg() } else closePresets(); return }
      if (menu && !menu.hidden) { e.stopImmediatePropagation(); e.preventDefault(); closeMenu(); return }
      return
    }
    return
    const a = document.activeElement
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(a?.tagName) || a?.isContentEditable) return
    if (!onLaunch() || $('lcBack')?.hidden === false || (dlg && !dlg.hidden) || $('ask')?.hidden === false) return
    if ([...document.querySelectorAll('.wp-back, .lc-back, [role="dialog"]')].some((d) => d.offsetParent && d.closest('[hidden]') == null && d !== dlg && !d.closest('#lcBack'))) return
    e.preventDefault(); use(+e.key)
  }, true)
  document.addEventListener('mousedown', (e) => { if (menu && !menu.hidden && !e.target.closest('.ql-menu, [data-menu]')) closeMenu() })
  // only a scroll that moves the slots closes the menu (the Live screen's feeds scroll all the time)
  addEventListener('resize', closeMenu); addEventListener('scroll', (e) => { const b = $('qlBox'); if (e.target === document || (b && e.target.contains?.(b))) closeMenu() }, true)
  // the footer note goes back to normal once the card closes
  function watchCard() {
    const back = $('lcBack'); if (!back) return; mountCardPresets(); if (back._ql) return; back._ql = 1
    new MutationObserver(() => { mountCardPresets(); if (back.hidden) { const m = back.querySelector('.lc-f .m'); if (m?.dataset.ql) { m.textContent = m.dataset.ql; delete m.dataset.ql } } }).observe(back, { attributes: true, attributeFilter: ['hidden'] })
  }
  // ---------------------------------------------------------------- launch presets (user 2026-12-22: the slots dock and the
  // Tasks-card presets are gone; one small Presets menu in the launch card's header saves the whole setup, tasks included, and
  // loading one fills the open card so every change shows). Stored in 'dzz-launch-presets'; the old slots + task presets move in once.
  const LK = 'dzz-launch-presets'
  const lps = () => read(LK, []).filter((x) => x && x.name && x.snap)
  const setLps = (l) => write(LK, l.slice(0, 40))
  ;(() => {
    if (localStorage.getItem(LK) != null) return
    const out = []
    slotsRaw().forEach((x, i) => { if (x) out.push({ name: x.name || x.coin?.sym || `Slot ${i + 1}`, at: x.at || Date.now(), snap: x.snap }) })
    presets().forEach((x) => out.push({ name: x.name, at: x.at || Date.now(), snap: { tasks: x.tasks }, tasksOnly: true }))
    setLps(out)
  })()
  let lpMenu = null
  function lpPaint() {
    const l = lps()
    lpMenu.innerHTML = `<div class="lp-h"><b>Presets</b><small>the whole setup: pad, pair, fees, dev buy, launch mode, tasks</small></div>
      <div class="lp-save"><input id="lpName" placeholder="Name this setup" maxlength="40" spellcheck="false"><button type="button" class="btn sm acc" id="lpSave">Save</button></div>
      <div class="lp-list">${l.length ? l.map((x, i) => `<div class="lp-row" data-i="${i}" title="Load it into this card"><span class="lp-n">${esc(x.name)}</span><span class="lp-s">${esc(x.tasksOnly ? taskLine(x.snap.tasks) : summary(x.snap))}</span><button type="button" class="lp-x" data-del="${i}" title="Delete">×</button></div>`).join('') : '<div class="lp-e">No presets yet. Set up this card and save it.</div>'}</div>`
    $('lpName').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('lpSave').click() } }
    $('lpSave').onclick = () => {
      const name = ($('lpName').value || '').trim(); if (!name) return $('lpName').focus()
      const snap = snapshot(); if (!snap) return toast('Open a launch first', true)
      const next = lps().filter((x) => x.name !== name); next.unshift({ name, at: Date.now(), snap: clone(snap) }); setLps(next); lpPaint(); toast(`Preset “${name}” saved`)
    }
  }
  function lpToggle(btn) {
    if (!lpMenu) { lpMenu = document.createElement('div'); lpMenu.className = 'lp-menu'; lpMenu.hidden = true; document.body.appendChild(lpMenu)
      lpMenu.addEventListener('click', async (e) => {
        const d = e.target.closest('[data-del]'); if (d) { e.stopPropagation(); const l = lps(); const [gone] = l.splice(+d.dataset.del, 1); setLps(l); lpPaint(); toast(`Deleted “${gone?.name}”`); return }
        const r = e.target.closest('.lp-row'); if (!r) return
        const x = lps()[+r.dataset.i]; if (!x) return
        lpMenu.hidden = true
        if (x.tasksOnly) { setTasks(x.snap.tasks); repaintTasks() } else await applySnap(clone(x.snap))
        toast(`Loaded “${x.name}”`)
      }) }
    if (!lpMenu.hidden) { lpMenu.hidden = true; return }
    lpPaint(); const r = btn.getBoundingClientRect()
    lpMenu.style.top = Math.round(r.bottom + 6) + 'px'; lpMenu.style.left = Math.round(Math.max(12, Math.min(innerWidth - 332, r.right - 320))) + 'px'; lpMenu.hidden = false
    setTimeout(() => $('lpName')?.focus(), 0)
  }
  document.addEventListener('mousedown', (e) => { if (lpMenu && !lpMenu.hidden && !e.target.closest('.lp-menu, #lcPresets')) lpMenu.hidden = true })
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && lpMenu && !lpMenu.hidden) { e.stopImmediatePropagation(); lpMenu.hidden = true } }, true)
  function mountCardPresets() {
    const acts = document.querySelector('#lcBack .lc-h .acts'); if (!acts || $('lcPresets')) return
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm ghost'; b.id = 'lcPresets'; b.title = 'Save this setup, or load a saved one'
    b.innerHTML = 'Presets <svg class="ic sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>'
    b.onclick = (e) => { e.stopPropagation(); lpToggle(b) }; acts.prepend(b)
  }
  const lpCss = document.createElement('style')
  lpCss.textContent = `#qlBox { display: none !important; } #tkPresets { display: none !important; }
.lp-menu { position: fixed; z-index: 120; width: 320px; padding: 10px; border-radius: 10px; border: 1px solid #26272b; background: #141416; box-shadow: 0 24px 60px -20px #000; font-family: var(--ui); }
.lp-menu[hidden] { display: none; }
.lp-h b { display: block; font: 600 13px var(--ui); color: var(--ink); } .lp-h small { display: block; margin-top: 2px; font: 400 11.5px var(--ui); color: var(--t3); }
.lp-save { display: flex; gap: 6px; margin: 10px 0 8px; } .lp-save input { flex: 1; min-width: 0; height: 30px; padding: 0 9px; border-radius: 7px; border: 1px solid var(--line); background: #0a0a0a; color: var(--ink); font: 400 13px var(--ui); outline: 0; } .lp-save input:focus { border-color: rgba(var(--acc-rgb), .6); } .lp-save .btn { height: 30px; }
.lp-list { display: grid; gap: 2px; max-height: 260px; overflow: auto; }
.lp-row { display: grid; grid-template-columns: minmax(0, 1fr) 20px; gap: 0 8px; align-items: center; padding: 7px 8px; border-radius: 7px; cursor: pointer; }
.lp-row:hover { background: #1c1d20; } .lp-n { font: 500 13px var(--ui); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lp-s { grid-column: 1; font: 400 11.5px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lp-x { grid-column: 2; grid-row: 1 / 3; all: unset; cursor: pointer; text-align: center; color: var(--t3); font: 400 16px var(--ui); } .lp-x:hover { color: var(--bad); }
.lp-e { padding: 8px; font: 400 12px var(--ui); color: var(--t3); }`
  document.head.appendChild(lpCss)
  function mountAll() { document.getElementById('qlBox')?.remove(); mountCardPresets(); watchCard() }
  addEventListener('DOMContentLoaded', () => { setTimeout(mountAll, 120); setTimeout(mountAll, 600); setTimeout(mountAll, 1500) })
  addEventListener('hashchange', () => setTimeout(mountAll, 80))
  addEventListener('storage', (e) => { if (e.key === QK) paintSlots() })

  window.DzzQuickLaunch = {
    slots: () => slotsRaw().map((s, i) => (s ? { n: i + 1, name: s.name, sym: s.coin?.sym || '', at: s.at, summary: summary(s.snap) } : null)),
    use: (n) => use(n), launch: (n) => use(n, true), save: (n) => save(n), clear: (n) => clear(+n),
    // the open draft's whole setup, and putting one on the open draft (Trenches' Launch uses them for "your last setup")
    snap: () => snapshot(), apply: (s) => applySnap(clone(s)), summary: (s) => summary(s || snapshot()),
  }
  window.DzzTaskPresets = { list: () => presets().map((p) => ({ name: p.name, at: p.at, tasks: taskLine(p.tasks) })), load: loadPreset, save: (name) => savePreset(name), open: openPresets }
})()
