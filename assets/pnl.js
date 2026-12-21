// PnL card: a share sheet opened from the dashboard's PnL calendar. It draws the profile's own PnL (the calendar's data: every
// launch and fee claim from every wallet on the account, private launches too), for 1D / 7D / 30D / the calendar's month / all
// time: net (fees collected minus launch costs), ROI, collected, launch costs, launches, claims.
// Backgrounds: graded archive photos, ink, glow, your profile banner, or your own picture, GIF or video (kept in this browser,
// IndexedDB). PNG exports at 2400 x 1350; animated backgrounds export as a 1920 x 1080 video.
window.DzzPnl = (() => {
  const $ = (id) => document.getElementById(id), W = 1200, H = 675, PREVIEW_K = 1.6, PNG_K = 2
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const toast = (t) => (window.dzzToast ? window.dzzToast(t) : console.log(t))
  const KEY = 'dzz.pnl.v4'
  const DEF = { period: '30d', bg: 'pit', unit: 'SOL', text: '#f4f2ee', up: '#14f195', down: '#ff7a6b', bold: true, box: false, name: true, dim: 0.38, blur: 0 }
  let S = { ...DEF }; try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')) } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} }
  let period = S.period, dayKey = ''   // period on screen; a day clicked on the calendar is shown but never saved as the default
  const PHOTOS = [['pit', 'The pit'], ['floor', 'The floor'], ['wall', 'Wall St'], ['broad', 'Broad St'], ['tape', 'Ticker room'], ['night', '2 a.m.']]
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

  let me = null, avatar = null, banner = null, bg = null, raf = 0, recording = false, uploads = [], built = false, px = 0
  const imgCache = new Map()
  const loadImg = (src) => { if (!imgCache.has(src)) imgCache.set(src, new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })); return imgCache.get(src) }

  // ---------------------------------------------------------------- the figures, from the dashboard's own read
  function figures() {
    const d = window.DzzDash?.data(), ev = (d?.ev || []).filter((e) => e.t), now = Date.now(), p = period
    let from, to = now, label, range
    const day = (t) => { const x = new Date(t); return `${x.getDate()} ${MON[x.getMonth()]}` }, yr = (t) => new Date(t).getFullYear()
    if (p === 'day' && dayKey) {   // one day of the calendar, the same days it draws (local time)
      const [yy, mm, dd] = dayKey.split('-').map(Number), D0 = new Date(yy, mm - 1, dd)
      from = +D0; to = +new Date(yy, mm - 1, dd + 1) - 1; label = `${dd} ${MON[mm - 1]} ${yy}`.toUpperCase(); range = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][D0.getDay()]
    } else if (p === 'month') {
      const m = window.DzzDash?.month() || new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      from = +m; to = Math.min(now, +new Date(m.getFullYear(), m.getMonth() + 1, 1) - 1); label = MONTH[m.getMonth()].toUpperCase() + ' ' + m.getFullYear(); range = `${MONTH[m.getMonth()]} ${m.getFullYear()}`
    } else if (p === 'all') {
      from = ev.length ? Math.min(...ev.map((e) => e.t)) : now; label = 'ALL TIME'; range = ev.length ? `Since ${day(from)} ${yr(from)}` : ''
    } else {
      const n = { '1d': 1, '7d': 7, '30d': 30 }[p] || 30; from = now - n * 864e5; label = n === 1 ? '24 HOURS' : `${n} DAYS`
      range = n === 1 ? `${day(now)} ${yr(now)}` : `${day(from)} – ${day(now)} ${yr(now)}`
    }
    const inside = ev.filter((e) => e.t >= from && e.t <= to && e.n != null).sort((a, b) => a.t - b.t)
    let net = 0, inn = 0, out = 0, cum = 0; const pts = [[from, 0]]
    for (const e of inside) { net += e.n; if (e.n > 0) inn += e.n; else out -= e.n; cum += e.n; pts.push([e.t, cum]) }
    pts.push([to, cum]); px = d?.px || 0
    return { net, inn, out, launches: inside.filter((e) => e.kind === 'launch').length, claims: inside.filter((e) => e.kind !== 'launch').length, n: inside.length, pts, label, range }
  }
  // ---------------------------------------------------------------- drawing
  // Solana's logomark (viewBox 24 x 20) in its own purple-to-green gradient
  const SOLM = ['M3.9 14.6c.15-.15.35-.23.55-.23h18.9c.35 0 .52.42.28.67l-3.73 3.73c-.15.15-.35.23-.55.23H.45c-.35 0-.52-.42-.28-.67z', 'M3.9.73C4.06.58 4.26.5 4.45.5h18.9c.35 0 .52.42.28.67L19.9 4.9c-.15.15-.35.23-.55.23H.45c-.35 0-.52-.42-.28-.67z', 'M20.1 7.62c-.15-.15-.35-.23-.55-.23H.65c-.35 0-.52.42-.28.67l3.73 3.73c.15.15.35.23.55.23h18.9c.35 0 .52-.42.28-.67z'].map((d) => new Path2D(d))
  function solMark(g, x, base, h, ink) {   // drawn sitting on the text baseline, h tall; returns its width
    const k = h / 20; g.save(); g.translate(x, base - h); g.scale(k, k)
    if (ink) g.fillStyle = ink
    else { const gr = g.createLinearGradient(0, 20, 24, 0); gr.addColorStop(0, '#9945FF'); gr.addColorStop(.55, '#5497D5'); gr.addColorStop(1, '#14F195'); g.fillStyle = gr }
    for (const p of SOLM) g.fill(p); g.restore(); return 24 * k
  }
  const DZZ = new Path2D('M4 4h16v3.4H4z M13.6 8.6H20l-9.6 6.8H4z M4 16.6h16V20H4z')
  function cover(g, src, w, h, zoom = 1) {
    const sw = src?.videoWidth || src?.naturalWidth || src?.width, sh = src?.videoHeight || src?.naturalHeight || src?.height; if (!sw || !sh) return
    const k = Math.max(w / sw, h / sh) * zoom, dw = sw * k, dh = sh * k; g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh)
  }
  function contain(g, src, w, h) {
    const sw = src?.videoWidth || src?.naturalWidth || src?.width, sh = src?.videoHeight || src?.naturalHeight || src?.height; if (!sw || !sh) return
    const k = Math.min(w / sw, h / sh), dw = sw * k, dh = sh * k; g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh)
  }
  function frameOf(now) {
    if (!bg) return null
    if (bg.kind === 'frames') { const t = (now - bg.t0) % (bg.dur * 1000); let f = bg.frames[0]; for (const x of bg.frames) if (x.t <= t) f = x; return f.img }
    return bg.el || null
  }
  const hex = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})` }
  const font = (w, size, mono) => `${w} ${size}px ${mono ? '"Geist Mono", ui-monospace, monospace' : 'Geist, Inter, sans-serif'}`
  // the card, in its first design: big bold figure over the photo, ROI under it, a stat row, name and address at the foot
  function fig(l, { sign = false } = {}) {
    const usd = S.unit === 'USD', v = l / 1e9 * (usd ? px : 1), a = Math.abs(v)
    const sg = sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : ''
    if (usd) return sg + '$' + a.toLocaleString('en-US', { minimumFractionDigits: a >= 10000 ? 0 : 2, maximumFractionDigits: a >= 10000 ? 0 : 2 })
    const d = a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : a ? 5 : 3
    return sg + a.toLocaleString('en-US', { minimumFractionDigits: Math.min(d, 2), maximumFractionDigits: d })
  }
  function render(cv, k, now = performance.now()) {
    const f = figures()
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.globalAlpha = 1; g.filter = 'none'
    const tone = f.net > 0 ? S.up : f.net < 0 ? S.down : S.text, X = 72, wt = S.bold ? 700 : 500
    // background
    g.fillStyle = '#0a0b0e'; g.fillRect(0, 0, W, H)
    if (bg?.kind === 'drawn') {
      if (bg.id === 'glow') {   // Solana's purple and green, low and soft
        const a = g.createRadialGradient(W * .92, H * .05, 0, W * .92, H * .05, W * .62); a.addColorStop(0, 'rgba(153,69,255,.34)'); a.addColorStop(1, 'rgba(153,69,255,0)'); g.fillStyle = a; g.fillRect(0, 0, W, H)
        const b = g.createRadialGradient(W * .72, H * 1.05, 0, W * .72, H * 1.05, W * .6); b.addColorStop(0, 'rgba(20,241,149,.24)'); b.addColorStop(1, 'rgba(20,241,149,0)'); g.fillStyle = b; g.fillRect(0, 0, W, H) }
      else { g.strokeStyle = 'rgba(255,255,255,.04)'; g.lineWidth = 1; for (let x = 0; x <= W; x += 40) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, H); g.stroke() } for (let y = 0; y <= H; y += 40) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke() } }
    } else {
      const src = frameOf(now)
      if (src && bg.fit === 'contain') {   // your own picture: all of it, never cropped; a soft blurred copy fills the edges
        g.filter = 'blur(28px) brightness(.7)'; cover(g, src, W, H, 1.12); g.filter = 'none'
        if (S.blur > 0) g.filter = `blur(${S.blur}px)`; contain(g, src, W, H); g.filter = 'none'
      } else if (src) { if (S.blur > 0) g.filter = `blur(${S.blur}px)`; cover(g, src, W, H, S.blur > 0 ? 1.06 : 1); g.filter = 'none' }
      g.fillStyle = `rgba(4,5,8,${S.dim})`; g.fillRect(0, 0, W, H)
      const l = g.createLinearGradient(0, 0, W * .75, 0); l.addColorStop(0, 'rgba(4,5,8,.62)'); l.addColorStop(1, 'rgba(4,5,8,0)'); g.fillStyle = l; g.fillRect(0, 0, W, H)
      const b = g.createLinearGradient(0, H * .6, 0, H); b.addColorStop(0, 'rgba(4,5,8,0)'); b.addColorStop(1, 'rgba(4,5,8,.55)'); g.fillStyle = b; g.fillRect(0, 0, W, H)
    }
    g.fillStyle = S.text
    // mark, and the period top right
    g.save(); g.translate(X - 4, 50); g.scale(1.5, 1.5); g.fill(DZZ); g.restore()
    g.font = font(600, 30); g.fillText('dzz', X + 34, 79)
    g.font = font(500, 17, true); g.textAlign = 'right'; g.globalAlpha = .72; g.fillText(f.label, W - X, 76); g.globalAlpha = 1; g.textAlign = 'left'
    // title + the dates it covers
    let y = 186
    g.font = font(wt, 46); const title = 'Net PnL', tw = g.measureText(title).width; g.fillText(title, X, y)
    if (f.range) { g.font = font(400, 21); g.globalAlpha = .62; g.fillText(f.range, X + tw + 16, y - 2); g.globalAlpha = 1 }
    // the number
    y = 330
    const num = f.n ? fig(f.net, { sign: true }) : fig(0, { sign: true })
    const sol = S.unit !== 'USD'
    let fs = 118; g.font = font(wt, fs); let markW = sol ? fs * .62 + fs * .16 : 0, nw = markW + g.measureText(num).width
    if (nw > W - X * 2) { fs = Math.floor(118 * (W - X * 2) / nw); g.font = font(wt, fs); markW = sol ? fs * .62 + fs * .16 : 0; nw = markW + g.measureText(num).width }
    if (S.box) { g.fillStyle = tone; g.beginPath(); g.roundRect(X - 18, y - fs * .88, nw + 36, fs * 1.08, 16); g.fill() }
    if (sol) solMark(g, X, y - fs * .1, fs * .52, S.box ? '#0a0b0e' : null)   // centred on the digits' height
    g.fillStyle = S.box ? '#0a0b0e' : tone; g.font = font(wt, fs); g.fillText(num, X + markW, y)
    const roi = f.out > 0 ? f.net / f.out * 100 : null
    g.fillStyle = tone; g.font = font(wt, 40)
    if (roi != null) g.fillText((roi > 0 ? '+' : roi < 0 ? '−' : '') + Math.abs(roi).toLocaleString('en-US', { maximumFractionDigits: Math.abs(roi) >= 100 ? 0 : 2 }) + '%', X, y + 70)
    else if (!f.n) { g.fillStyle = S.text; g.globalAlpha = .6; g.font = font(400, 24); g.fillText('No launches or claims in this period', X, y + 62); g.globalAlpha = 1 }
    // stats
    g.fillStyle = S.text; y = 498
    ;[['Collected', fig(f.inn), true], ['Launch costs', fig(f.out), true], ['Launches', String(f.launches)], ['Claims', String(f.claims)]].forEach(([kk, v, amt], i) => {
      let x = X + i * 250
      g.font = font(500, 16, true); g.globalAlpha = .6; g.fillText(kk.toUpperCase(), x, y); g.globalAlpha = 1
      if (amt && S.unit !== 'USD') x += solMark(g, x, y + 37, 16) + 9
      g.font = font(S.bold ? 600 : 500, 30); g.fillText(v, x, y + 40)
    })
    // who
    y = 612
    if (S.name) {
      const name = me?.name || ''
      let x = X
      g.save(); g.beginPath(); g.arc(X + 20, y - 8, 20, 0, 7); g.clip()
      if (avatar) g.drawImage(avatar, X, y - 28, 40, 40)
      else { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(X, y - 28, 40, 40); g.fillStyle = S.text; g.font = font(600, 18); g.textAlign = 'center'; g.fillText((name[0] || 'd').toUpperCase(), X + 20, y - 1); g.textAlign = 'left' }
      g.restore(); x += 54
      if (name) { g.fillStyle = S.text; g.font = font(500, 22); g.fillText((name.startsWith('@') ? '' : '@') + name, x, y) }
    }
  }

  // ---------------------------------------------------------------- backgrounds
  const idb = (op, key, val) => new Promise((ok, no) => {
    const r = indexedDB.open('dzz-pnl', 1); r.onupgradeneeded = () => r.result.createObjectStore('bgs'); r.onerror = () => no(r.error)
    r.onsuccess = () => { const st = r.result.transaction('bgs', op === 'get' || op === 'all' ? 'readonly' : 'readwrite').objectStore('bgs')
      const q = op === 'get' ? st.get(key) : op === 'put' ? st.put(val, key) : op === 'del' ? st.delete(key) : st.getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) }
  })
  const loadUploads = async () => { try { uploads = (await idb('all')).sort((a, b) => b.at - a.at) } catch { uploads = [] } }
  async function fromBlob(blob) {
    const url = URL.createObjectURL(blob)
    if (blob.type.startsWith('video/')) {
      // kept in the page (hidden) and playing from the start: a video off the page often never loads its first frame
      const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.autoplay = true
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '')
      v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none'
      ;(document.getElementById('pqVids') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'pqVids' }))).appendChild(v)
      v.src = url
      const ok = await new Promise((done) => {
        const t = setTimeout(() => done(v.readyState >= 2), 8000)
        v.oncanplay = () => { clearTimeout(t); done(true) }; v.onloadeddata = () => { clearTimeout(t); done(true) }; v.onerror = () => { clearTimeout(t); done(false) }
        v.play().catch(() => {})
      })
      if (!ok || !v.videoWidth) { v.remove(); URL.revokeObjectURL(url); throw new Error('unplayable') }
      v.play().catch(() => {})
      return { kind: 'video', el: v, dur: isFinite(v.duration) && v.duration > 0 ? v.duration : 6 }
    }
    if (blob.type === 'image/gif' && 'ImageDecoder' in window) try {
      const dec = new ImageDecoder({ data: await blob.arrayBuffer(), type: 'image/gif' }); await dec.tracks.ready
      const n = dec.tracks.selectedTrack.frameCount, frames = []; let t = 0
      for (let i = 0; i < Math.min(n, 400); i++) { const { image } = await dec.decode({ frameIndex: i }); const d = Math.max(20, (image.duration || 100000) / 1000); frames.push({ img: await createImageBitmap(image), t, d }); t += d; image.close() }
      if (frames.length > 1) return { kind: 'frames', frames, dur: t / 1000, t0: performance.now() }
    } catch {}
    const im = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url })
    if (!im || !im.naturalWidth) { URL.revokeObjectURL(url); throw new Error('unreadable') }
    try { await im.decode() } catch {}
    return { kind: 'img', el: im }
  }
  async function setBg(id) {
    cancelAnimationFrame(raf); if (bg?.el?.pause) { bg.el.pause(); if (bg.kind === 'video') bg.el.remove() }
    if (id === 'ink' || id === 'glow') bg = { kind: 'drawn', id }
    else if (id === 'banner') bg = banner ? { kind: 'img', el: banner, fit: 'contain' } : { kind: 'drawn', id: 'ink' }
    else if (PHOTOS.some(([p]) => p === id)) bg = { kind: 'img', el: await loadImg('/assets/pnl/' + id + '.jpg') }
    else {
      const rec = await idb('get', id).catch(() => null); if (!rec) return setBg('pit')
      try { bg = await fromBlob(rec.blob); bg.fit = 'contain' } catch { toast('That file won’t open in this browser. Use a PNG, JPG, WebP or GIF, or an MP4 (H.264) or WebM.'); return setBg('pit') }
    }
    S.bg = id; save(); drawBgs(); loop()
  }
  async function upload(file) {
    if (!file) return
    toast('Loading your background…')
    // some files come with no type: go by the name
    const ext = (file.name.split('.').pop() || '').toLowerCase(), TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' }
    if (!file.type && TYPES[ext]) file = new File([file], file.name, { type: TYPES[ext] })
    if (/heic|heif/i.test(file.type + ext)) return toast('HEIC photos don’t open in this browser. Export it as JPG or PNG first.')
    if (!/^(image\/(png|jpe?g|webp|gif|avif)|video\/(mp4|webm|quicktime))$/.test(file.type)) return toast('Use a PNG, JPG, WebP, AVIF or GIF picture, or an MP4, WebM or MOV video.')
    if (file.size > 60e6) return toast('That file is over 60 MB.')
    const id = 'u' + Date.now().toString(36)
    let b; try { b = await fromBlob(file) } catch { return toast(file.type.startsWith('video/') ? 'That video won’t play in this browser (iPhone MOV is often HEVC). Use an MP4 (H.264) or WebM.' : 'That picture won’t open in this browser. Try a PNG or JPG.') }
    if (b.kind === 'video') await new Promise((r) => { b.el.pause(); b.el.onseeked = r; b.el.currentTime = Math.min(.5, (b.el.duration || 1) / 2); setTimeout(r, 1500) })
    const c = document.createElement('canvas'); c.width = 240; c.height = 135; const cg = c.getContext('2d'), th = b.kind === 'frames' ? b.frames[0].img : b.el
    cg.fillStyle = '#0a0b0e'; cg.fillRect(0, 0, 240, 135); cg.filter = 'blur(10px) brightness(.7)'; cover(cg, th, 240, 135, 1.12); cg.filter = 'none'; contain(cg, th, 240, 135)
    await idb('put', id, { id, at: Date.now(), blob: file, thumb: c.toDataURL('image/jpeg', .7), moving: b.kind !== 'img' })
    if (b.kind === 'video') b.el.remove()
    await loadUploads(); for (const u of uploads.slice(6)) await idb('del', u.id).catch(() => {})
    await loadUploads(); setBg(id)
  }
  function drawBgs() {
    const tile = (id, inner, label, extra = '') => `<button type="button" class="pq-bg${S.bg === id ? ' on' : ''}" data-bg="${id}" title="${esc(label)}" aria-label="${esc(label)}">${inner}${extra}</button>`
    $('pqBgs').innerHTML = PHOTOS.map(([id, l]) => tile(id, `<img src="/assets/pnl/${id}-t.jpg" alt="">`, l)).join('')
      + tile('ink', '<span class="pq-plain ink"></span>', 'Ink') + tile('glow', '<span class="pq-plain glow"></span>', 'Glow')
      + (banner ? tile('banner', `<img src="${esc(banner.src)}" alt="">`, 'Your banner') : '')
      + uploads.map((u) => tile(u.id, `<img src="${u.thumb}" alt="">`, 'Your upload', `${u.moving ? '<em></em>' : ''}<i data-del="${u.id}" title="Remove">×</i>`)).join('')
      + `<label class="pq-bg pq-up" title="Your own picture, GIF or video (up to 60 MB)"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime,.mov,.m4v" hidden><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></label>`
    $('pqVideo').hidden = !(bg && (bg.kind === 'video' || bg.kind === 'frames'))
  }
  function loop() {
    cancelAnimationFrame(raf)
    const tick = (t) => { if ($('pqBack').hidden || recording) return; render($('pqCv'), PREVIEW_K, t); if (bg && (bg.kind === 'video' || bg.kind === 'frames')) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
  }
  const redraw = () => { if (!recording) loop() }

  // ---------------------------------------------------------------- export
  const fileName = (ext) => `dzz-pnl-${S.period}-${new Date().toISOString().slice(0, 10)}.${ext}`
  const dl = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
  function pngBlob() { const c = document.createElement('canvas'); c.width = W * PNG_K; c.height = H * PNG_K; render(c, PNG_K); return new Promise((ok, no) => { try { c.toBlob(ok, 'image/png') } catch (e) { no(e) } }) }
  async function png() { try { dl(await pngBlob(), fileName('png')) } catch { toast('That background can\'t be exported. Pick another.') } }
  async function copy() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]); toast('Card copied. Paste it into your post.') }
    catch { toast('Copying is blocked here: use Download.') }
  }
  async function video() {
    if (recording || !bg || !(bg.kind === 'video' || bg.kind === 'frames')) return
    const type = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported(t))
    if (!type) return toast('This browser can\'t record video. Try Chrome.')
    const cv = $('pqCv'), secs = Math.min(15, Math.max(3, isFinite(bg.dur) ? bg.dur : 6)), stream = cv.captureStream(0), track = stream.getVideoTracks()[0]
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6 }), parts = [], btn = $('pqVideo')
    recording = true; cancelAnimationFrame(raf); btn.disabled = true
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
    const done = new Promise((ok) => (rec.onstop = ok))
    if (bg.kind === 'video') { bg.el.currentTime = 0; await bg.el.play().catch(() => {}) } else bg.t0 = performance.now()
    rec.start(250)
    // frames on a fixed 30 fps clock (requestFrame), not on animation frames, which browsers throttle
    const t0 = performance.now(), clock = setInterval(() => { render(cv, PREVIEW_K); track.requestFrame?.(); btn.textContent = `Recording ${Math.max(1, Math.ceil(secs - (performance.now() - t0) / 1000))}s` }, 1000 / 30)
    await new Promise((r) => setTimeout(r, secs * 1000)); clearInterval(clock); rec.stop(); await done
    recording = false; btn.disabled = false; btn.textContent = 'Download video'; loop()
    dl(new Blob(parts, { type: type.split(';')[0] }), fileName(type.startsWith('video/mp4') ? 'mp4' : 'webm'))
  }

  // ---------------------------------------------------------------- the sheet
  function build() {
    if (built) return; built = true
    const el = document.createElement('div'); el.className = 'pq-back'; el.id = 'pqBack'; el.hidden = true
    el.innerHTML = `<div class="pq-sheet" role="dialog" aria-label="Share your PnL">
      <div class="pq-head"><div><h3>Share your PnL</h3><p>Fees collected minus launch costs, every wallet on your account</p></div><button type="button" class="pq-x" id="pqClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="pq-body">
        <div class="pq-stage"><canvas id="pqCv" width="${W * PREVIEW_K}" height="${H * PREVIEW_K}"></canvas></div>
        <div class="pq-side">
          <div class="pq-f"><span>Period</span><div class="seg" id="pqPeriod"><span class="thumb"></span><button data-v="day" id="pqDay" hidden>Day</button><button data-v="1d">1D</button><button data-v="7d">7D</button><button data-v="30d">30D</button><button data-v="month" id="pqMonth">Month</button><button data-v="all">All</button></div></div>
          <div class="pq-f"><span>Show in</span><div class="seg" id="pqUnit"><span class="thumb"></span><button data-v="SOL">SOL</button><button data-v="USD">USD</button></div></div>
          <div class="pq-f"><span>Background</span><div class="pq-bgs" id="pqBgs"></div></div>
          <details class="pq-more"><summary>Customize</summary>
            <div class="pq-cols"><label>Text<input type="color" id="pq_text"></label><label>Profit<input type="color" id="pq_up"></label><label>Loss<input type="color" id="pq_down"></label></div>
            <label class="pq-tg">Bold figures<input type="checkbox" id="pq_bold"></label>
            <label class="pq-tg">Box behind the number<input type="checkbox" id="pq_box"></label>
            <label class="pq-tg">Your name and picture<input type="checkbox" id="pq_name"></label>
            <label class="pq-tg">Darken<input type="range" id="pq_dim" min="0" max=".85" step=".01"></label>
            <label class="pq-tg">Blur<input type="range" id="pq_blur" min="0" max="24" step="1"></label>
            <button type="button" class="pq-reset" id="pqReset">Reset</button>
          </details>
          <div class="pq-acts"><button type="button" class="btn" id="pqCopy">Copy</button><button type="button" class="btn" id="pqVideo" hidden>Download video</button><button type="button" class="btn primary" id="pqPng">Download</button></div>
        </div>
      </div></div>`
    document.body.appendChild(el)
    const seg = (id, cur, on) => {
      const s = $(id), th = s.querySelector('.thumb'), place = () => { const b = s.querySelector('button.on'); if (b && b.offsetWidth) { th.style.left = b.offsetLeft + 'px'; th.style.width = b.offsetWidth + 'px' } }
      s.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === cur))
      s.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.classList.contains('on')) return; s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); place(); on(b.dataset.v) }
      return place
    }
    const places = [seg('pqPeriod', period, (v) => { period = v; if (v !== 'day') { S.period = v; save() } redraw() }), seg('pqUnit', S.unit, (v) => { S.unit = v; save(); redraw() })]
    build.place = () => places.forEach((p) => p())
    for (const k of ['text', 'up', 'down']) { const i = $('pq_' + k); i.value = S[k]; i.oninput = () => { S[k] = i.value; save(); redraw() } }
    for (const k of ['bold', 'box', 'name']) { const i = $('pq_' + k); i.checked = !!S[k]; i.onchange = () => { S[k] = i.checked; save(); redraw() } }
    for (const k of ['dim', 'blur']) { const i = $('pq_' + k); i.value = S[k]; i.oninput = () => { S[k] = +i.value; save(); redraw() } }
    $('pqReset').onclick = () => { for (const k of ['text', 'up', 'down', 'bold', 'box', 'name', 'dim', 'blur']) S[k] = DEF[k]; save(); for (const k of ['text', 'up', 'down']) $('pq_' + k).value = S[k]; for (const k of ['bold', 'box', 'name']) $('pq_' + k).checked = S[k]; for (const k of ['dim', 'blur']) $('pq_' + k).value = S[k]; redraw() }
    $('pqBgs').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-del]'); if (del) { e.preventDefault(); e.stopPropagation(); await idb('del', del.dataset.del).catch(() => {}); await loadUploads(); if (S.bg === del.dataset.del) setBg('pit'); else drawBgs(); return }
      const b = e.target.closest('[data-bg]'); if (b) setBg(b.dataset.bg)
    })
    $('pqBgs').addEventListener('change', (e) => { if (e.target.type === 'file') upload(e.target.files[0]) })
    const stage = el.querySelector('.pq-stage')
    stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drop') }); stage.addEventListener('dragleave', () => stage.classList.remove('drop'))
    stage.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('drop'); upload(e.dataTransfer.files[0]) })
    $('pqPng').onclick = png; $('pqCopy').onclick = copy; $('pqVideo').onclick = video
    const close = () => { if (recording) return; el.hidden = true; document.body.classList.remove('pc-on'); cancelAnimationFrame(raf); if (bg?.el?.pause) bg.el.pause() }
    $('pqClose').onclick = close; el.addEventListener('mousedown', (e) => { if (e.target === el) close() })
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) close() })
    addEventListener('resize', () => !el.hidden && build.place())
  }
  async function open(o = {}) {
    build()
    // from a calendar day: that day's card; from the button: the period you last chose
    if (o.day) { dayKey = o.day; period = 'day' } else period = S.period
    const dk = $('pqDay'); dk.hidden = !dayKey; if (dayKey) { const [, mm, dd] = dayKey.split('-').map(Number); dk.textContent = `${dd} ${MON[mm - 1]}` }
    $('pqPeriod').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === period))
    const m = window.DzzDash?.month(); $('pqMonth').textContent = m ? MON[m.getMonth()] : 'Month'
    $('pqBack').hidden = false; document.body.classList.add('pc-on'); requestAnimationFrame(build.place)
    try { me = await window.DzzAuth?.me?.() } catch {}
    if (me?.avatar && !avatar) avatar = await loadImg(me.avatar)
    banner = me?.banner && /^https?:/.test(me.banner) ? await loadImg(me.banner) : null
    await Promise.all(['500 128px Geist', '600 25px Geist', '500 13px "Geist Mono"'].map((f) => document.fonts.load(f))).catch(() => {})
    await loadUploads()
    if (!bg || (S.bg === 'banner' && !banner)) await setBg(S.bg === 'banner' && !banner ? 'pit' : S.bg)
    else { drawBgs(); if (bg.kind === 'video') bg.el.play().catch(() => {}); loop() }
    build.place()
  }
  document.addEventListener('click', (e) => { if (e.target.closest?.('#pnlShare')) open() })   // the button on the PnL calendar
  return { open, redraw: () => { if (built && !$('pqBack').hidden) redraw() } }
})()
