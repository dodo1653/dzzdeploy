// dzz profile editor: one "Edit profile" window (name, picture, banner) with a live preview card, like Discord's and X's.
// Pictures go through a crop step (drag to place, zoom) before they leave the browser. Nothing is saved until Save changes:
// then the name and each changed picture are written through DzzAuth (the store), which repaints the page ('dzz-auth').
// Also dresses the profile header on Account and the dashboard: a taller banner, a round picture, your linked handles.
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const toast = (t, e) => (window.dzzToast ? window.dzzToast(t, e) : 0)
  const BANNERS = {
    night: 'linear-gradient(to top, rgba(59,130,246,.7), rgba(59,130,246,0) 78%), repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 1px, transparent 1px 46px), #060912',
    dusk: 'linear-gradient(120deg, #0b1020, #1e3a8a 60%, #3b82f6)',
    glacier: 'radial-gradient(120% 150% at 20% 120%, #22b8e6, transparent 55%), linear-gradient(120deg, #05121a, #0a2a3a)',
    jade: 'radial-gradient(120% 160% at 0% 110%, #10b981, transparent 55%), linear-gradient(120deg, #04110c, #06261b)',
    ember: 'radial-gradient(120% 140% at 100% 110%, #f97316, transparent 55%), linear-gradient(120deg, #140805, #3a1206)',
    orchid: 'radial-gradient(110% 140% at 80% 120%, #a855f7, transparent 60%), linear-gradient(120deg, #0d0717, #241040)',
    graphite: 'radial-gradient(120% 140% at 50% 130%, #6b7280, transparent 60%), linear-gradient(180deg, #0b0b0c, #18181b)',
    paper: 'linear-gradient(120deg, #eef1f7, #cfd8ea)',
  }
  const NO_BANNER = 'radial-gradient(120% 140% at 85% 0%, #24262b, transparent 60%), linear-gradient(180deg, #17181b, #111214)'
  const bannerCss = (v) => (!v ? NO_BANNER : v.startsWith('preset:') ? BANNERS[v.slice(7)] || NO_BANNER : v.startsWith('data:') || /^https?:/.test(v) ? `center / cover no-repeat url("${v.replace(/"/g, '')}")` : NO_BANNER)
  const ICONS = [['#1e3a8a', 'z'], ['#0f766e', 'circle'], ['#7c2d12', 'tri'], ['#4c1d95', 'diamond'], ['#111827', 'bars'], ['#0c4a6e', 'ring'], ['#365314', 'square'], ['#831843', 'plus']]
  function iconData([bg, g], size = 256) {
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), k = size / 24
    const gr = x.createRadialGradient(size * .5, size * 1.1, 0, size * .5, size * 1.1, size * 1.1); gr.addColorStop(0, '#ffffff22'); gr.addColorStop(1, '#00000000')
    x.fillStyle = bg; x.fillRect(0, 0, size, size); x.fillStyle = gr; x.fillRect(0, 0, size, size)
    x.fillStyle = '#f4f6fb'; x.strokeStyle = '#f4f6fb'; x.lineWidth = 2.6 * k; x.lineJoin = 'round'
    const P = (pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a * k, b * k) : x.moveTo(a * k, b * k))); x.closePath(); x.fill() }
    if (g === 'z') { P([[6.5, 6.5], [17.5, 6.5], [17.5, 8.8], [6.5, 8.8]]); P([[14.3, 9.9], [17.5, 9.9], [9.7, 14.1], [6.5, 14.1]]); P([[6.5, 15.2], [17.5, 15.2], [17.5, 17.5], [6.5, 17.5]]) }
    if (g === 'circle') { x.beginPath(); x.arc(12 * k, 12 * k, 5.4 * k, 0, 7); x.fill() }
    if (g === 'tri') P([[12, 6.2], [18, 17], [6, 17]])
    if (g === 'diamond') P([[12, 5.6], [18.4, 12], [12, 18.4], [5.6, 12]])
    if (g === 'bars') { P([[6.5, 7], [17.5, 7], [17.5, 9.2], [6.5, 9.2]]); P([[6.5, 10.9], [14, 10.9], [14, 13.1], [6.5, 13.1]]); P([[6.5, 14.8], [17.5, 14.8], [17.5, 17], [6.5, 17]]) }
    if (g === 'ring') { x.beginPath(); x.arc(12 * k, 12 * k, 4.6 * k, 0, 7); x.stroke() }
    if (g === 'square') P([[7.2, 7.2], [16.8, 7.2], [16.8, 16.8], [7.2, 16.8]])
    if (g === 'plus') { P([[10.8, 6.2], [13.2, 6.2], [13.2, 17.8], [10.8, 17.8]]); P([[6.2, 10.8], [17.8, 10.8], [17.8, 13.2], [6.2, 13.2]]) }
    return c.toDataURL('image/png')
  }
  const NAMES = { google: 'Google', discord: 'Discord', x: 'X' }
  const CAM = '<svg viewBox="0 0 24 24"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.4-2h6.2l1.4 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.4"/></svg>'
  const handles = (p) => (p?.identities || []).map((i) => ({ p: i.provider, h: i.handle ? (i.provider === 'x' ? '@' + String(i.handle).replace(/^@/, '') : String(i.handle)) : i.name || '' })).filter((x) => x.h)
  const ICON_SVG = { x: '<svg viewBox="0 0 24 24"><use href="/assets/icons.svg#x"/></svg>', discord: '<svg viewBox="0 0 24 24"><use href="/assets/icons.svg#discord"/></svg>', google: '<svg viewBox="0 0 24 24"><use href="/assets/icons.svg#google"/></svg>' }

  // ---------------------------------------------------------------- styles
  const st = document.createElement('style')
  st.textContent = `
.phero { overflow: hidden; }
.phero .pbanner { width: 100%; height: clamp(120px, 15vw, 230px) !important; position: relative; background-size: cover !important; background-position: center !important; }
.view[data-view="account"] .phero .pbanner { height: clamp(150px, 21vw, 320px) !important; }
.phero .pbanner::after { background: linear-gradient(to bottom, rgba(0,0,0,0) 55%, rgba(0,0,0,.28)) !important; }
.phero .pbody { padding: 0 24px 20px !important; align-items: flex-end; gap: 18px; }
.phero .pav { width: 112px !important; height: 112px !important; margin-top: -56px !important; border-radius: 50% !important; border: 5px solid var(--card-bg, var(--bg)) !important; background: var(--s3); position: relative; overflow: hidden; box-shadow: 0 6px 24px -10px rgba(0,0,0,.6); font-size: 36px; }
.phero .pav img { width: 100%; height: 100%; object-fit: cover; }
.phero .pname { padding-top: 14px; }
.phero .pname h2 { font: 700 26px/1.15 var(--head) !important; letter-spacing: -.03em !important; }
.pe-handles { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px; }
.pe-handles span { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 9px 0 7px; border-radius: 999px; background: var(--s2); border: 1px solid var(--line); font: 500 12px var(--ui); color: var(--t2); }
.pe-handles svg { width: 12px; height: 12px; fill: currentColor; stroke: none; }
.pe-cam { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(0,0,0,.45); opacity: 0; transition: opacity .15s; cursor: pointer; border: 0; color: #fff; }
.pe-cam svg { width: 26px; height: 26px; fill: none; stroke: currentColor; stroke-width: 1.6; }
.pe-cam span { position: absolute; bottom: 12px; font: 600 12px var(--ui); letter-spacing: .02em; }
.pbanner:hover > .pe-cam, .pav:hover > .pe-cam { opacity: 1; }
.pav > .pe-cam span { display: none; }
#editBanner { display: none !important; }
/* the window */
.pe-back { position: fixed; inset: 0; z-index: 95; display: grid; place-items: center; padding: 16px; background: rgba(0,0,0,.62); backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); animation: pein .16s ease-out; }
.pe-back[hidden] { display: none; }
@keyframes pein { from { opacity: 0 } } @keyframes peup { from { opacity: .5; transform: translateY(10px) scale(.985) } }
.pe { width: min(940px, 100%); max-height: calc(100vh - 32px); display: flex; flex-direction: column; border-radius: 14px; border: 1px solid #1f2024; background: #121212; box-shadow: 0 50px 120px -40px #000; overflow: hidden; animation: peup .24s cubic-bezier(.2,.8,.2,1); }
.pe-h { display: flex; align-items: flex-start; justify-content: space-between; padding: 18px 22px 14px; border-bottom: 1px solid #1f2024; }
.pe-h h3 { margin: 0; font: 600 18px/28px var(--head); color: #f0f5f5; } .pe-h p { margin: 0; font: 400 12px/16px var(--ui); color: #676e70; }
.pe-x { all: unset; cursor: pointer; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; color: #676e70; }
.pe-x:hover { background: #1c1c1e; color: #fff; } .pe-x svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
.pe-b { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 0; overflow: auto; }
.pe-form { padding: 18px 22px 20px; display: grid; gap: 18px; align-content: start; }
.pe-pv { padding: 18px 22px 22px; border-left: 1px solid #1f2024; background: #0e0e0e; }
.pe-l { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 8px; font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; }
.pe-l small { font: 400 12px/16px var(--ui); letter-spacing: 0; text-transform: none; color: #4f5558; }
.pe-in { width: 100%; height: 40px; padding: 0 12px; border-radius: 8px; border: 1px solid #1f2024; background: #0a0a0a; color: #f0f5f5; font: 500 14px/20px var(--ui); outline: 0; box-sizing: border-box; transition: border-color .15s; }
.pe-in:focus { border-color: rgba(var(--acc-rgb), .7); }
.pe-media { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 14px; align-items: center; padding: 12px; border-radius: 10px; border: 1px solid #1f2024; background: #0a0a0a; }
.pe-thumb { width: 64px; height: 64px; border-radius: 50%; overflow: hidden; background: #1a1b1e; display: grid; place-items: center; font: 600 22px var(--head); color: #676e70; box-shadow: 0 0 0 1px #26272b; }
.pe-thumb.wide { width: 144px; height: 48px; border-radius: 6px; background-size: cover; background-position: center; }
.pe-thumb img { width: 100%; height: 100%; object-fit: cover; }
.pe-acts { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.pe-btn { height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid #26272b; background: #161618; color: #e6eaea; font: 500 12.5px var(--ui); cursor: pointer; display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; transition: background .15s, border-color .15s; }
.pe-btn:hover { background: #1d1e21; border-color: #34363b; } .pe-btn:disabled { opacity: .45; cursor: default; }
.pe-btn.acc { background: var(--acc); border-color: var(--acc); color: var(--acc-ink); font-weight: 600; } .pe-btn.acc:hover { filter: brightness(1.08); }
.pe-btn.ghost { background: none; border-color: transparent; color: #9aa0a3; } .pe-btn.ghost:hover { color: #fff; background: #18191c; }
.pe-btn.danger { background: none; border-color: transparent; color: #c7716a; } .pe-btn.danger:hover { color: #ff8a7a; background: #1a1314; }
.pe-btn svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; } .pe-btn .brand { fill: currentColor; stroke: none; }
.pe-btn img { width: 16px; height: 16px; border-radius: 50%; }
.pe-pics { display: flex; gap: 14px; flex-wrap: wrap; padding: 12px; border-radius: 10px; border: 1px solid #1f2024; background: #0a0a0a; }
.pe-pic { all: unset; box-sizing: border-box; cursor: pointer; display: grid; justify-items: center; gap: 7px; width: 62px; }
.pe-pic .im { position: relative; width: 56px; height: 56px; border-radius: 50%; background: #18191c; display: grid; place-items: center; box-shadow: 0 0 0 1px #26272b; transition: box-shadow .15s, transform .15s; }
.pe-pic .im img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; }
.pe-pic .ini { font: 600 20px var(--head); color: #9aa0a3; }
.pe-pic:hover .im { box-shadow: 0 0 0 1px #4a4c52; transform: translateY(-1px); }
.pe-pic.on .im { box-shadow: 0 0 0 2px #0a0a0a, 0 0 0 4px #f0f5f5; }
.pe-pic .t { font: 500 11.5px var(--ui); color: #8a9093; } .pe-pic.on .t { color: #f0f5f5; }
.pe-pic.up .im { background: transparent; box-shadow: none; border: 1.5px dashed #3a3c42; color: #9aa0a3; } .pe-pic.up:hover .im { border-color: #74787e; color: #fff; }
.pe-pic.up svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.pe-pic .bd { position: absolute; right: -3px; bottom: -3px; width: 20px; height: 20px; border-radius: 50%; background: #0a0a0a; box-shadow: 0 0 0 2px #0a0a0a; display: grid; place-items: center; color: #fff; }
.pe-pic .bd svg { width: 10px; height: 10px; fill: currentColor; }
.pe-pic .ck { position: absolute; left: -3px; top: -3px; width: 18px; height: 18px; border-radius: 50%; background: #f0f5f5 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.4l2.6 2.6L12 5.4' fill='none' stroke='%230a0a0a' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 12px no-repeat; box-shadow: 0 0 0 2px #0a0a0a; }
.pe-tip { margin-top: 8px; font: 400 12px/16px var(--ui); color: #4f5558; }
/* the preview: the card as others see it */
.pe-card { border-radius: 12px; overflow: hidden; border: 1px solid #1f2024; background: #141416; box-shadow: 0 24px 60px -30px #000; }
.pe-cb { aspect-ratio: 3 / 1; background-size: cover; background-position: center; }
.pe-cbody { padding: 0 16px 16px; }
.pe-cav { width: 84px; height: 84px; margin-top: -42px; border-radius: 50%; border: 5px solid #141416; background: #1f2024; overflow: hidden; display: grid; place-items: center; font: 600 28px var(--head); color: #9aa0a3; }
.pe-cav img { width: 100%; height: 100%; object-fit: cover; }
.pe-cn { margin-top: 10px; font: 700 20px/1.2 var(--head); letter-spacing: -.02em; color: #f0f5f5; word-break: break-word; }
.pe-cs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; }
.pe-cs div { padding: 8px 10px; border-radius: 8px; background: #0e0e10; border: 1px solid #1f2024; } .pe-cs span { display: block; font: 500 10.5px/14px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; } .pe-cs b { display: block; margin-top: 2px; font: 600 14px/18px var(--head); color: #f0f5f5; }
.pe-fake { display: flex; gap: 6px; margin-top: 12px; } .pe-fake span { flex: 1; height: 30px; border-radius: 7px; border: 1px solid #26272b; display: grid; place-items: center; font: 500 12px var(--ui); color: #9aa0a3; } .pe-fake span:last-child { background: #f0f5f5; color: #0a0a0a; border-color: #f0f5f5; }
.pe-f { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 12px 22px; border-top: 1px solid #1f2024; background: #121212; }
.pe-f .pe-msg { margin-right: auto; font: 400 12.5px var(--ui); color: #676e70; } .pe-f .pe-msg.warn { color: #e8c07a; } .pe-f .pe-msg.err { color: #ff8a7a; }
.pe-f .pe-btn { height: 36px; padding: 0 16px; font-size: 13px; }
/* the crop step */
.pe-crop { padding: 20px 22px 18px; display: flex; flex-direction: column; align-items: center; gap: 16px; }
.pe-crop[hidden] { display: none; }
.pe-stage { position: relative; flex: none; width: min(820px, 100%); height: auto; aspect-ratio: 3 / 1; border-radius: 10px; overflow: hidden; background: #000; cursor: grab; touch-action: none; user-select: none; box-shadow: 0 0 0 1px #1f2024; }
.pe-stage.av { width: min(360px, 100%); aspect-ratio: 1 / 1; border-radius: 12px; background: #0a0a0a; }
.pe-stage:active { cursor: grabbing; }
.pe-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.pe-stage.av::after { content: ''; position: absolute; inset: 0; border-radius: 50%; box-shadow: 0 0 0 999px rgba(0,0,0,.62), inset 0 0 0 1.5px rgba(255,255,255,.55); pointer-events: none; }
.pe-stage:not(.av)::after { content: ''; position: absolute; inset: 0; border-radius: 10px; box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.35); pointer-events: none; }
.pe-zoom { display: flex; align-items: center; gap: 12px; justify-content: center; color: #676e70; }
.pe-zoom input { width: min(320px, 60vw); -webkit-appearance: none; appearance: none; height: 3px; border-radius: 3px; background: #2a2b30; outline: 0; }
.pe-zoom input::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%; background: #f0f5f5; cursor: pointer; }
.pe-zoom svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.7; }
@media (max-width: 760px) { .pe-b { grid-template-columns: 1fr; } .pe-pv { order: -1; border-left: 0; border-bottom: 1px solid #1f2024; } .phero .pav { width: 88px !important; height: 88px !important; margin-top: -44px !important; } }`
  document.head.appendChild(st)

  // ---------------------------------------------------------------- the header: banner + picture overlays, handles under the name
  function dress(p) {
    document.querySelectorAll('.phero').forEach((h) => {
      const b = h.querySelector('.pbanner'), a = h.querySelector('.pav')
      if (b && !b.querySelector('.pe-cam')) b.insertAdjacentHTML('beforeend', `<button type="button" class="pe-cam" data-pe="banner" aria-label="Change banner">${CAM}<span>Change banner</span></button>`)
      if (a && a.id === 'editAv' && !a.querySelector('.pe-cam')) a.insertAdjacentHTML('beforeend', `<span class="pe-cam" data-pe="avatar" aria-hidden="true">${CAM}</span>`)
      const nm = h.querySelector('.pname'); if (!nm) return
      let row = nm.querySelector('.pe-handles'); if (!row) { row = document.createElement('div'); row.className = 'pe-handles'; nm.appendChild(row) }
      row.innerHTML = handles(p).map((x) => `<span title="${esc(NAMES[x.p] || x.p)}">${ICON_SVG[x.p] || ''}${esc(x.h)}</span>`).join('')
    })
  }
  addEventListener('dzz-auth', (e) => e.detail && setTimeout(() => dress(e.detail), 30))
  document.addEventListener('click', (e) => { const c = e.target.closest('[data-pe]'); if (c) { e.preventDefault(); e.stopPropagation(); open(c.dataset.pe) } }, true)

  // ---------------------------------------------------------------- the window
  let me = null, draft = null, built = false, crop = null
  const changed = () => draft && (draft.name.trim() !== (me?.name || '') || draft.avatar !== undefined || draft.banner !== undefined)
  const avSrc = () => (draft.avatar === undefined ? me?.avatar || '' : draft.avatar?.clear ? '' : draft.avatar?.data || draft.avatar?.url || '')
  const bnVal = () => (draft.banner === undefined ? me?.banner || '' : draft.banner?.clear ? '' : draft.banner?.data || draft.banner?.preset || '')
  function build() {
    if (built) return; built = true
    const el = document.createElement('div'); el.className = 'pe-back'; el.id = 'peBack'; el.hidden = true
    el.innerHTML = `<div class="pe" role="dialog" aria-modal="true" aria-labelledby="peT">
      <div class="pe-h"><div><h3 id="peT">Edit profile</h3><p id="peSub">How you show on dzz: the dashboard, the leaderboard, your PnL card</p></div><button class="pe-x" id="peX" type="button" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="pe-b" id="peMain">
        <div class="pe-form">
          <div><div class="pe-l">Display name <small id="peCount"></small></div><input class="pe-in" id="peName" maxlength="32" autocomplete="off" spellcheck="false" placeholder="Your name"></div>
          <div><div class="pe-l">Profile picture <small>any picture · shown round</small></div>
            <div class="pe-pics" id="pePics"></div><input type="file" id="peAvFile" accept="image/*,.heic,.heif,.tif,.tiff" hidden></div>
          <div><div class="pe-l">Banner <small>any picture · 3 : 1</small></div>
            <div class="pe-media"><span class="pe-thumb wide" id="peBnT"></span><div class="pe-acts"><label class="pe-btn acc"><input type="file" id="peBnFile" accept="image/*,.heic,.heif,.tif,.tiff" hidden><svg viewBox="0 0 24 24"><path d="M12 16V5M7 10l5-5 5 5M5 19h14"/></svg>Upload</label><button class="pe-btn danger" id="peBnClear" type="button">Remove</button></div></div>
            <div class="pe-tip">You place and zoom a picture before it is saved. Drop a file on the window, or paste a copied picture.</div></div>
        </div>
        <div class="pe-pv"><div class="pe-l">Preview</div><div class="pe-card"><div class="pe-cb" id="peCb"></div><div class="pe-cbody"><div class="pe-cav" id="peCav"></div><div class="pe-cn" id="peCn"></div><div class="pe-handles" id="peCh"></div><div class="pe-cs"><div><span>Wallets</span><b id="peCw"></b></div><div><span>Sign-in</span><b id="peCi"></b></div></div><div class="pe-fake"><span>Edit profile</span><span>Launch a coin</span></div></div></div></div>
      </div>
      <div class="pe-crop" id="peCrop" hidden>
        <div class="pe-stage" id="peStage"><canvas id="peCv"></canvas></div>
        <div class="pe-zoom"><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg><input type="range" id="peZoom" min="1" max="4" step="0.01" value="1"><svg viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg></div>
      </div>
      <div class="pe-f"><span class="pe-msg" id="peMsg"></span><button class="pe-btn ghost" id="peCancel" type="button">Cancel</button><button class="pe-btn acc" id="peSave" type="button">Save changes</button></div>
    </div>`
    document.body.appendChild(el)
    $('peX').onclick = () => close(); $('peCancel').onclick = () => (crop ? endCrop() : close())
    el.addEventListener('mousedown', (e) => { if (e.target === el && !crop) close() })
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) { e.stopPropagation(); crop ? endCrop() : close() } }, true)
    $('peName').oninput = () => { draft.name = $('peName').value; draw() }
    $('peName').onkeydown = (e) => { if (e.key === 'Enter') save() }
    $('peBnClear').onclick = () => { draft.banner = { clear: true }; draw() }
    $('peAvFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) startCrop(f, 'avatar') }
    $('peBnFile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) startCrop(f, 'banner') }
    $('pePics').onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return
      if (b.dataset.up != null) return $('peAvFile').click()
      if (b.dataset.url) draft.avatar = b.dataset.url === me?.avatar ? undefined : { url: b.dataset.url }
      else if (b.dataset.own != null) { /* already the one in use */ }
      else if (b.dataset.none != null) draft.avatar = me?.avatar ? { clear: true } : undefined
      draw()
    }
    // a file dropped on the window: a square-ish picture becomes the profile picture, a wide one the banner
    el.addEventListener('dragover', (e) => { if (!crop) e.preventDefault() })
    const take = (f) => { if (!f || crop) return; const i = new Image(), u = URL.createObjectURL(f); i.onload = () => { URL.revokeObjectURL(u); startCrop(f, i.naturalWidth / i.naturalHeight > 1.6 ? 'banner' : 'avatar') }; i.onerror = () => { URL.revokeObjectURL(u); startCrop(f, 'avatar') }; i.src = u }
    el.addEventListener('drop', (e) => { e.preventDefault(); take(e.dataTransfer.files[0]) })
    document.addEventListener('paste', (e) => { if (el.hidden || crop) return; const f = [...(e.clipboardData?.files || [])].find((x) => /^image\//.test(x.type)); if (!f || (e.target.closest?.('input, textarea') && e.clipboardData.getData('text/plain').trim())) return; e.preventDefault(); take(f) })
    $('peSave').onclick = () => (crop ? applyCrop() : save())
  }
  function draw() {
    const n = draft.name, av = avSrc(), bn = bnVal(), init = esc((n.trim() || '?')[0].toUpperCase())
    $('peCount').textContent = `${n.trim().length} / 32`
    $('peCb').style.background = bannerCss(bn); $('peBnT').style.background = bannerCss(bn)
    $('peCav').innerHTML = av ? `<img src="${esc(av)}" alt="">` : init
    $('peCn').textContent = n.trim() || 'Your name'
    $('peCh').innerHTML = handles(me).map((x) => `<span>${ICON_SVG[x.p] || ''}${esc(x.h)}</span>`).join('')
    const w = me?.wallets?.length || 0; $('peCw').textContent = String(w); $('peCi').textContent = (me?.identities || []).map((i) => NAMES[i.provider] || i.provider).join(', ') || 'Wallet'
    // the picture tiles
    const ids = (me?.identities || []).filter((i) => i.avatar), idAv = new Set(ids.map((i) => i.avatar))
    const own = av && !idAv.has(av) ? av : '', tileImg = (src) => `<img src="${esc(src)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('b'),{className:'ini',textContent:'${init}'}))">`
    $('pePics').innerHTML = `<button type="button" class="pe-pic up" data-up title="Upload any picture"><span class="im"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><span class="t">Upload</span></button>`
      + (own ? `<button type="button" class="pe-pic on" data-own title="Your picture"><span class="im">${tileImg(own)}<i class="ck"></i></span><span class="t">Yours</span></button>` : '')
      + ids.map((i) => `<button type="button" class="pe-pic${av === i.avatar ? ' on' : ''}" data-url="${esc(i.avatar)}" title="Your ${esc(NAMES[i.provider] || i.provider)} picture"><span class="im">${tileImg(i.avatar)}<b class="bd">${ICON_SVG[i.provider] || ''}</b>${av === i.avatar ? '<i class="ck"></i>' : ''}</span><span class="t">${esc(NAMES[i.provider] || i.provider)}</span></button>`).join('')
      + `<button type="button" class="pe-pic none${av ? '' : ' on'}" data-none title="No picture: your first letter"><span class="im"><b class="ini">${init}</b>${av ? '' : '<i class="ck"></i>'}</span><span class="t">Letter</span></button>`
    $('peBnClear').hidden = !bn
    const dirty = changed(); msg(dirty ? 'Unsaved changes' : '', dirty ? 'warn' : ''); $('peSave').disabled = !dirty && !crop
  }
  const msg = (t, k = '') => { const m = $('peMsg'); m.textContent = t || ''; m.className = 'pe-msg' + (k ? ' ' + k : '') }
  async function open(focus) {
    me = await window.DzzAuth?.me?.().catch(() => null); if (!me) return
    build(); draft = { name: me.name || '' }; crop = null
    $('peMain').hidden = false; $('peCrop').hidden = true; $('peSave').textContent = 'Save changes'; $('peT').textContent = 'Edit profile'
    $('peName').value = draft.name; draw(); $('peBack').hidden = false
    if (focus === 'avatar') $('peAvFile').click(); else if (focus === 'banner') $('peBnFile').click(); else setTimeout(() => $('peName').focus(), 30)
  }
  async function close() {
    if (changed() && !(await (window.dzzAsk ? window.dzzAsk('Discard changes?', 'Your edits to the profile are not saved.', 'Discard') : Promise.resolve(confirm('Discard changes?'))))) return
    $('peBack').hidden = true; crop = null
  }
  async function save() {
    if (!changed()) return close()
    const n = draft.name.trim(); if (!n) return msg('A name, please.', 'err')
    $('peSave').disabled = true
    try {
      if (n !== (me.name || '')) { msg('Saving your name…'); await DzzAuth.rename(n) }
      if (draft.avatar !== undefined) { msg('Saving your picture…'); await DzzAuth.setImage('avatar', draft.avatar) }
      if (draft.banner !== undefined) { msg('Saving your banner…'); await DzzAuth.setImage('banner', draft.banner) }
      me = await DzzAuth.me(); draft = { name: me.name || '' }; $('peBack').hidden = true; toast('Profile saved')
    } catch (e) { msg(String(e.message || e), 'err') }
    $('peSave').disabled = false
  }

  // ---------------------------------------------------------------- crop: drag to place, zoom; the frame is what gets saved
  async function startCrop(file, kind) {
    try { msg('Opening your picture…'); file = await window.DzzMedia.image(file) } catch { return msg('That file is not a picture this browser can read.', 'err') }
    const url = URL.createObjectURL(file), img = new Image()
    img.onload = () => {
      const [W, H] = kind === 'avatar' ? [400, 400] : [1500, 500]
      crop = { kind, img, url, W, H, z: 1, x: 0, y: 0 }
      $('peMain').hidden = true; $('peCrop').hidden = false; $('peStage').className = 'pe-stage' + (kind === 'avatar' ? ' av' : '')
      $('peT').textContent = kind === 'avatar' ? 'Place your picture' : 'Place your banner'; $('peSub').textContent = 'Drag to move it, zoom with the slider or the mouse wheel. What is inside the frame is saved.'; $('peSave').textContent = 'Apply'; $('peSave').disabled = false
      $('peZoom').value = 1; msg('Drag to move · zoom to fit'); paintCrop()
    }
    img.onerror = () => { URL.revokeObjectURL(url); msg(/heic|heif/i.test(file.type + file.name) ? 'HEIC photos don’t open here: export it as JPG or PNG.' : 'That file is not a picture this browser can open.', 'err') }
    img.src = url
  }
  function geom() {   // the picture's size and offset in the frame, kept covering it
    const c = crop, base = Math.max(c.W / c.img.width, c.H / c.img.height), k = base * c.z, w = c.img.width * k, h = c.img.height * k
    c.x = Math.min(0, Math.max(c.W - w, c.x)); c.y = Math.min(0, Math.max(c.H - h, c.y)); return { k, w, h }
  }
  function paintCrop() {
    const c = crop, cv = $('peCv'); cv.width = c.W; cv.height = c.H; const g = cv.getContext('2d'), { w, h } = geom()
    g.imageSmoothingQuality = 'high'; g.drawImage(c.img, c.x, c.y, w, h)
  }
  ;(() => {
    let drag = null
    const k = () => crop.W / $('peStage').getBoundingClientRect().width
    addEventListener('pointerdown', (e) => { if (!crop || !e.target.closest('#peStage')) return; drag = { x: e.clientX, y: e.clientY, ox: crop.x, oy: crop.y }; e.target.setPointerCapture?.(e.pointerId) })
    addEventListener('pointermove', (e) => { if (!drag || !crop) return; crop.x = drag.ox + (e.clientX - drag.x) * k(); crop.y = drag.oy + (e.clientY - drag.y) * k(); paintCrop() })
    addEventListener('pointerup', () => (drag = null))
    addEventListener('input', (e) => {
      if (e.target.id !== 'peZoom' || !crop) return
      const { w, h } = geom(), cx = (crop.W / 2 - crop.x) / w, cy = (crop.H / 2 - crop.y) / h   // zoom about the middle of the frame
      crop.z = +e.target.value; const n = geom(); crop.x = crop.W / 2 - cx * n.w; crop.y = crop.H / 2 - cy * n.h; paintCrop()
    })
    addEventListener('wheel', (e) => { if (!crop || !e.target.closest('#peStage')) return; e.preventDefault(); const z = $('peZoom'); z.value = Math.min(4, Math.max(1, +z.value - e.deltaY * 0.002)); z.dispatchEvent(new Event('input', { bubbles: true })) }, { passive: false })
  })()
  function applyCrop() {
    const c = crop, cv = $('peCv')
    let q = 0.92, d = cv.toDataURL('image/webp', q); if (!d.startsWith('data:image/webp')) d = cv.toDataURL('image/jpeg', q)
    while (d.length > 1.9e6 && q > 0.4) { q -= 0.08; d = cv.toDataURL(d.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg', q) }
    draft[c.kind] = { data: d }; endCrop()
  }
  function endCrop() {
    if (crop) URL.revokeObjectURL(crop.url); crop = null
    $('peCrop').hidden = true; $('peMain').hidden = false; $('peT').textContent = 'Edit profile'; $('peSub').textContent = 'How you show on dzz: the dashboard, the leaderboard, your PnL card'; $('peSave').textContent = 'Save changes'; draw()
  }

  // the old buttons open this window
  addEventListener('DOMContentLoaded', () => {
    for (const id of ['accRename', 'editAv', 'editBanner', 'accName']) { const b = $(id); if (b) b.onclick = (e) => { e.preventDefault(); open(id === 'editAv' ? 'avatar' : id === 'editBanner' ? 'banner' : '') } }
    const r = $('accRename'); if (r) r.innerHTML = '<svg class="ic"><use href="/assets/icons.svg#user"/></svg>Edit profile'
    document.querySelectorAll('a.btn[href="#account"]').forEach((a) => { if (/Edit profile/.test(a.textContent)) a.onclick = (e) => { e.preventDefault(); open('') } })
    window.DzzAuth?.me?.().then((p) => p && dress(p))
  })
  window.DzzProfile = { open }
})()
