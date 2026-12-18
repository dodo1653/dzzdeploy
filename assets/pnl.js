// PnL card: a share sheet opened from the dashboard's PnL calendar. It draws the profile's own PnL (the calendar's data: every
// launch and fee claim from every wallet on the account, private launches too), for 1D / 7D / 30D / the calendar's month / all
// time: net (fees collected minus launch costs), collected, launch costs, launches, claims, and the running net as a line.
// Backgrounds: graphite, graded archive photos, your profile banner, or your own picture, GIF or video (kept in this browser,
// IndexedDB). PNG exports at 2400 x 1350; animated backgrounds export as a 1920 x 1080 video.
window.DzzPnl = (() => {
  const $ = (id) => document.getElementById(id), W = 1200, H = 675, PREVIEW_K = 1.6, PNG_K = 2
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const toast = (t) => (window.dzzToast ? window.dzzToast(t) : console.log(t))
  const KEY = 'dzz.pnl.v2'
  const DEF = { period: '30d', bg: 'plain', unit: 'SOL', text: '#f3f1ec', up: '#7fd8a4', down: '#f08a7c', box: false, chart: true, name: true, dim: 0.5, blur: 0 }
  let S = { ...DEF }; try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')) } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} }
  const PHOTOS = [['pit', 'The pit'], ['floor', 'The floor'], ['wall', 'Wall St'], ['broad', 'Broad St'], ['tape', 'Ticker room'], ['night', '2 a.m.']]
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

  let me = null, avatar = null, banner = null, bg = null, raf = 0, recording = false, uploads = [], built = false, px = 0
  const imgCache = new Map()
  const loadImg = (src) => { if (!imgCache.has(src)) imgCache.set(src, new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })); return imgCache.get(src) }

  // ---------------------------------------------------------------- the figures, from the dashboard's own read
  function figures() {
    const d = window.DzzDash?.data(), ev = (d?.ev || []).filter((e) => e.t), now = Date.now(), p = S.period
    let from, to = now, label, range
    const day = (t) => { const x = new Date(t); return `${x.getDate()} ${MON[x.getMonth()]}` }, yr = (t) => new Date(t).getFullYear()
    if (p === 'month') {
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
  function money(l, { sign = false } = {}) {     // -> [sign, whole, fraction]
    const usd = S.unit === 'USD', v = l / 1e9 * (usd ? px : 1), a = Math.abs(v)
    const sg = v > 0 && sign ? '+' : v < 0 ? '−' : ''
    const d = usd ? (a >= 10000 ? 0 : 2) : a >= 1000 ? 1 : a >= 100 ? 2 : a >= .01 || !a ? 3 : 4
    const s = a.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), i = s.indexOf('.')
    return [sg, i < 0 ? s : s.slice(0, i), i < 0 ? '' : s.slice(i)]
  }
  const plain = (l) => { const [a, b, c] = money(l); return S.unit === 'USD' ? a + '$' + b + c : a + b + c + ' SOL' }

  // ---------------------------------------------------------------- drawing
  const SOLM = ['M3.9 14.6c.15-.15.35-.23.55-.23h18.9c.35 0 .52.42.28.67l-3.73 3.73c-.15.15-.35.23-.55.23H.45c-.35 0-.52-.42-.28-.67z', 'M3.9.73C4.06.58 4.26.5 4.45.5h18.9c.35 0 .52.42.28.67L19.9 4.9c-.15.15-.35.23-.55.23H.45c-.35 0-.52-.42-.28-.67z', 'M20.1 7.62c-.15-.15-.35-.23-.55-.23H.65c-.35 0-.52.42-.28.67l3.73 3.73c.15.15.35.23.55.23h18.9c.35 0 .52-.42.28-.67z'].map((d) => new Path2D(d))
  const DZZ = new Path2D('M4 4h16v3.4H4z M13.6 8.6H20l-9.6 6.8H4z M4 16.6h16V20H4z')
  let grain = null
  function grainTile() {
    if (grain) return grain
    const c = document.createElement('canvas'); c.width = c.height = 240; const g = c.getContext('2d'), im = g.createImageData(240, 240)
    for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (Math.random() - .5) * 90; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255 }
    g.putImageData(im, 0, 0); return (grain = c)
  }
  function cover(g, src, w, h, zoom = 1) {
    const sw = src?.videoWidth || src?.naturalWidth || src?.width, sh = src?.videoHeight || src?.naturalHeight || src?.height; if (!sw || !sh) return
    const k = Math.max(w / sw, h / sh) * zoom, dw = sw * k, dh = sh * k; g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh)
  }
  function frameOf(now) {
    if (!bg) return null
    if (bg.kind === 'frames') { const t = (now - bg.t0) % (bg.dur * 1000); let f = bg.frames[0]; for (const x of bg.frames) if (x.t <= t) f = x; return f.img }
    return bg.el || null
  }
  const hex = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})` }
  const font = (w, size, mono) => `${w} ${size}px ${mono ? '"Geist Mono", ui-monospace, monospace' : 'Geist, Inter, sans-serif'}`
  function spaced(g, text, x, y, track, align = 'left') {       // letter-spaced caps
    const w = [...text].reduce((v, ch) => v + g.measureText(ch).width + track, -track); let cx = align === 'right' ? x - w : x
    for (const ch of text) { g.fillText(ch, cx, y); cx += g.measureText(ch).width + track }
    return w
  }

  function render(cv, k, now = performance.now()) {
    const f = figures()
    const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.globalAlpha = 1
    const tone = f.net > 0 ? S.up : f.net < 0 ? S.down : S.text, M = 76
    // ground
    g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, W, H)
    const src = bg?.kind === 'plain' ? null : frameOf(now)
    if (src) {
      if (S.blur) g.filter = `blur(${S.blur}px)`
      cover(g, src, W, H, S.blur ? 1.05 : 1); g.filter = 'none'
      g.fillStyle = `rgba(8,9,11,${S.dim})`; g.fillRect(0, 0, W, H)
      const l = g.createLinearGradient(0, 0, W, 0); l.addColorStop(0, 'rgba(8,9,11,.78)'); l.addColorStop(.48, 'rgba(8,9,11,.4)'); l.addColorStop(1, 'rgba(8,9,11,.06)'); g.fillStyle = l; g.fillRect(0, 0, W, H)
      const b = g.createLinearGradient(0, H * .55, 0, H); b.addColorStop(0, 'rgba(8,9,11,0)'); b.addColorStop(1, 'rgba(8,9,11,.7)'); g.fillStyle = b; g.fillRect(0, 0, W, H)
    } else {
      // graphite: one soft light from the top left and a faint glow of the result low on the right, nothing else
      const r = g.createRadialGradient(W * .18, -H * .2, 0, W * .18, -H * .2, W * .95); r.addColorStop(0, 'rgba(255,255,255,.075)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H)
      const t = g.createRadialGradient(W * .86, H * 1.15, 0, W * .86, H * 1.15, W * .6); t.addColorStop(0, hex(tone, .1)); t.addColorStop(1, hex(tone, 0)); g.fillStyle = t; g.fillRect(0, 0, W, H)
    }
    // vignette + grain
    const v = g.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, W * .75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.42)'); g.fillStyle = v; g.fillRect(0, 0, W, H)
    g.save(); g.globalAlpha = .07; g.globalCompositeOperation = 'overlay'; g.fillStyle = g.createPattern(grainTile(), 'repeat'); g.fillRect(0, 0, W, H); g.restore()
    // corner ticks, dzz's survey look
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1
    for (const [x, y, sx, sy] of [[36, 36, 1, 1], [W - 36, 36, -1, 1], [36, H - 36, 1, -1], [W - 36, H - 36, -1, -1]]) { g.beginPath(); g.moveTo(x + sx * 14, y); g.lineTo(x, y); g.lineTo(x, y + sy * 14); g.stroke() }

    g.fillStyle = S.text
    // top: the mark, and what the card covers
    g.save(); g.translate(M - 3, 52); g.scale(1.25, 1.25); g.fill(DZZ); g.restore()
    g.font = font(600, 25); g.fillText('dzz', M + 28, 76)
    g.font = font(500, 13, true); g.globalAlpha = .62; spaced(g, 'NET PNL  ·  ' + f.label, W - M, 74, 1.6, 'right'); g.globalAlpha = 1

    const chart = S.chart && f.n > 0, figMax = chart ? 630 : W - 2 * M
    // range
    g.font = font(500, 13, true); g.globalAlpha = .5; spaced(g, (f.range || '').toUpperCase(), M, 192, 1.4); g.globalAlpha = 1
    // the number: sign + whole in full, the decimals set smaller on the same baseline (as cents are written)
    const [sg, whole, frac] = money(f.net, { sign: true }), usd = S.unit === 'USD', FR = .5
    let size = 132
    const head = sg + (usd ? '$' : '') + whole, markW = () => usd ? 0 : size * .46 + size * .18
    const measure = () => { g.font = font(500, size); const a = g.measureText(head).width; g.font = font(500, size * FR); return markW() + a + size * .02 + g.measureText(frac).width }
    while (measure() > figMax && size > 56) size -= 4
    const y = 318, total = measure()
    if (S.box) { g.fillStyle = tone; g.beginPath(); g.roundRect(M - 22, y - size * .84, total + 44, size * 1.04, 14); g.fill() }
    const ink = S.box ? '#0b0c0e' : tone
    let x = M
    if (!usd) {   // the Solana mark, sized to the figures' cap height
      g.save(); g.fillStyle = ink; g.globalAlpha = .9; const mw = size * .46, s = mw / 24; g.translate(x, y - size * .705 + (size * .705 - 20 * s) / 2); g.scale(s, s); for (const p of SOLM) g.fill(p); g.restore()
      x += markW()
    }
    g.font = font(500, size); g.fillStyle = ink; g.fillText(head, x, y); x += g.measureText(head).width + size * .02
    g.font = font(500, size * FR); g.globalAlpha = S.box ? .75 : .72; g.fillText(frac, x, y); g.globalAlpha = 1
    // the line under it: the other unit, and the return on what launching cost
    const roi = f.out > 0 ? f.net / f.out * 100 : null, sol = f.net / 1e9, dol = sol * px
    const other = usd ? `≈ ${sol < 0 ? '−' : sol > 0 ? '+' : ''}${Math.abs(sol).toLocaleString('en-US', { maximumFractionDigits: 3 })} SOL` : px ? `≈ ${dol < 0 ? '−' : dol > 0 ? '+' : ''}$${Math.abs(dol).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}` : ''
    const parts = (f.n ? [other, roi != null ? `ROI ${roi > 0 ? '+' : roi < 0 ? '−' : ''}${Math.abs(roi).toLocaleString('en-US', { maximumFractionDigits: Math.abs(roi) >= 100 ? 0 : 1 })}%` : ''] : ['No launches or claims in this period']).filter(Boolean)
    g.font = font(400, 23); g.fillStyle = S.text; g.globalAlpha = .6; g.fillText(parts.join('    ·    '), M + 2, y + 58); g.globalAlpha = 1

    // the running net
    if (chart) drawLine(g, f, tone, 760, 176, W - M - 760, 206)

    // stats
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(M, 456, W - 2 * M, 1)
    const cols = [['COLLECTED', plain(f.inn)], ['LAUNCH COSTS', plain(f.out)], ['LAUNCHES', String(f.launches)], ['CLAIMS', String(f.claims)]], cw = (W - 2 * M) / 4
    cols.forEach(([kk, val], i) => {
      const cx = M + i * cw
      g.fillStyle = S.text; g.font = font(500, 12, true); g.globalAlpha = .48; spaced(g, kk, cx, 498, 1.5); g.globalAlpha = 1
      g.font = font(500, 29); g.fillText(val, cx, 540)
    })
    // who
    const fy = 616
    if (S.name) {
      const nm = me?.name || ''
      g.save(); g.beginPath(); g.arc(M + 17, fy - 7, 17, 0, 7); g.clip()
      if (avatar) g.drawImage(avatar, M, fy - 24, 34, 34)
      else { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(M, fy - 24, 34, 34); g.fillStyle = S.text; g.font = font(600, 15); g.textAlign = 'center'; g.fillText((nm[0] || 'd').toUpperCase(), M + 17, fy - 1); g.textAlign = 'left' }
      g.restore()
      g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; g.beginPath(); g.arc(M + 17, fy - 7, 17, 0, 7); g.stroke()
      if (nm) { g.fillStyle = S.text; g.font = font(500, 19); g.fillText(nm, M + 48, fy) }
    }
    g.fillStyle = S.text; g.font = font(500, 13, true); g.globalAlpha = .5; spaced(g, 'DZZDEPLOY.PAGES.DEV', W - M, fy - 1, 1.4, 'right'); g.globalAlpha = 1
  }
  function drawLine(g, f, tone, x0, y0, w, h) {
    const pts = f.pts, t0 = pts[0][0], t1 = Math.max(pts.at(-1)[0], t0 + 1)
    let lo = 0, hi = 0; for (const [, v] of pts) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    if (hi === lo) hi = lo + 1
    const pad = (hi - lo) * .12; lo -= pad; hi += pad
    const X = (t) => x0 + (t - t0) / (t1 - t0) * w, Y = (v) => y0 + h - (v - lo) / (hi - lo) * h
    g.save(); g.setLineDash([2, 5]); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, Math.round(Y(0)) + .5); g.lineTo(x0 + w, Math.round(Y(0)) + .5); g.stroke(); g.restore()
    // a step for every launch or claim, as the ledger moves
    const path = new Path2D(); path.moveTo(X(t0), Y(0))
    for (let i = 1; i < pts.length; i++) { path.lineTo(X(pts[i][0]), Y(pts[i - 1][1])); path.lineTo(X(pts[i][0]), Y(pts[i][1])) }
    const area = new Path2D(path); area.lineTo(X(t1), Y(0)); area.lineTo(X(t0), Y(0)); area.closePath()
    const a = g.createLinearGradient(0, y0, 0, y0 + h); a.addColorStop(0, hex(tone, .16)); a.addColorStop(1, hex(tone, 0))
    g.fillStyle = a; g.fill(area)
    g.strokeStyle = tone; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(path)
    const ex = X(pts.at(-1)[0]), ey = Y(pts.at(-1)[1])
    g.fillStyle = hex(tone, .22); g.beginPath(); g.arc(ex, ey, 9, 0, 7); g.fill()
    g.fillStyle = tone; g.beginPath(); g.arc(ex, ey, 4, 0, 7); g.fill()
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
      const v = document.createElement('video'); v.src = url; v.muted = true; v.loop = true; v.playsInline = true
      await new Promise((ok) => { v.onloadeddata = ok; v.onerror = ok }); v.play().catch(() => {})
      return { kind: 'video', el: v, dur: v.duration || 6 }
    }
    if (blob.type === 'image/gif' && 'ImageDecoder' in window) try {
      const dec = new ImageDecoder({ data: await blob.arrayBuffer(), type: 'image/gif' }); await dec.tracks.ready
      const n = dec.tracks.selectedTrack.frameCount, frames = []; let t = 0
      for (let i = 0; i < Math.min(n, 400); i++) { const { image } = await dec.decode({ frameIndex: i }); const d = Math.max(20, (image.duration || 100000) / 1000); frames.push({ img: await createImageBitmap(image), t, d }); t += d; image.close() }
      if (frames.length > 1) return { kind: 'frames', frames, dur: t / 1000, t0: performance.now() }
    } catch {}
    return { kind: 'img', el: await loadImg(url) }
  }
  async function setBg(id) {
    cancelAnimationFrame(raf); if (bg?.el?.pause) bg.el.pause()
    if (id === 'plain') bg = { kind: 'plain' }
    else if (id === 'banner') bg = banner ? { kind: 'img', el: banner } : { kind: 'plain' }
    else if (PHOTOS.some(([p]) => p === id)) bg = { kind: 'img', el: await loadImg('/assets/pnl/' + id + '.jpg') }
    else { const rec = await idb('get', id).catch(() => null); if (!rec) return setBg('plain'); bg = await fromBlob(rec.blob) }
    S.bg = id; save(); drawBgs(); loop()
  }
  async function upload(file) {
    if (!file) return
    if (!/^(image\/(png|jpe?g|webp|gif)|video\/(mp4|webm|quicktime))$/.test(file.type)) return toast('Use a PNG, JPG, WebP or GIF picture, or an MP4, WebM or MOV video.')
    if (file.size > 60e6) return toast('That file is over 60 MB.')
    const id = 'u' + Date.now().toString(36), b = await fromBlob(file)
    if (b.kind === 'video') await new Promise((r) => { b.el.pause(); b.el.onseeked = r; b.el.currentTime = Math.min(.5, (b.el.duration || 1) / 2); setTimeout(r, 1500) })
    const c = document.createElement('canvas'); c.width = 240; c.height = 135; cover(c.getContext('2d'), b.kind === 'frames' ? b.frames[0].img : b.el, 240, 135)
    await idb('put', id, { id, at: Date.now(), blob: file, thumb: c.toDataURL('image/jpeg', .7), moving: b.kind !== 'img' })
    await loadUploads(); for (const u of uploads.slice(6)) await idb('del', u.id).catch(() => {})
    await loadUploads(); setBg(id)
  }
  function drawBgs() {
    const tile = (id, inner, label, extra = '') => `<button type="button" class="pq-bg${S.bg === id ? ' on' : ''}" data-bg="${id}" title="${esc(label)}" aria-label="${esc(label)}">${inner}${extra}</button>`
    $('pqBgs').innerHTML = tile('plain', '<span class="pq-plain"></span>', 'Graphite')
      + (banner ? tile('banner', `<img src="${esc(banner.src)}" alt="">`, 'Your banner') : '')
      + PHOTOS.map(([id, l]) => tile(id, `<img src="/assets/pnl/${id}-t.jpg" alt="">`, l)).join('')
      + uploads.map((u) => tile(u.id, `<img src="${u.thumb}" alt="">`, 'Your upload', `${u.moving ? '<em></em>' : ''}<i data-del="${u.id}" title="Remove">×</i>`)).join('')
      + `<label class="pq-bg pq-up" title="Your own picture, GIF or video (up to 60 MB)"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime" hidden><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></label>`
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
    const cv = $('pqCv'), secs = Math.min(15, Math.max(3, bg.dur || 6)), stream = cv.captureStream(0), track = stream.getVideoTracks()[0]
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
      <div class="pq-head"><div><h3>Share your PnL</h3><p>From your dzz profile: fees collected minus launch costs, across every wallet on the account.</p></div><button type="button" class="pq-x" id="pqClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="pq-body">
        <div class="pq-stage"><canvas id="pqCv" width="${W * PREVIEW_K}" height="${H * PREVIEW_K}"></canvas></div>
        <div class="pq-side">
          <div class="pq-f"><span>Period</span><div class="seg" id="pqPeriod"><span class="thumb"></span><button data-v="1d">1D</button><button data-v="7d">7D</button><button data-v="30d">30D</button><button data-v="month" id="pqMonth">Month</button><button data-v="all">All</button></div></div>
          <div class="pq-f"><span>Show in</span><div class="seg" id="pqUnit"><span class="thumb"></span><button data-v="SOL">SOL</button><button data-v="USD">USD</button></div></div>
          <div class="pq-f"><span>Background</span><div class="pq-bgs" id="pqBgs"></div></div>
          <details class="pq-more"><summary>Customize</summary>
            <div class="pq-cols"><label>Text<input type="color" id="pq_text"></label><label>Profit<input type="color" id="pq_up"></label><label>Loss<input type="color" id="pq_down"></label></div>
            <label class="pq-tg">Running line<input type="checkbox" id="pq_chart"></label>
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
    const places = [seg('pqPeriod', S.period, (v) => { S.period = v; save(); redraw() }), seg('pqUnit', S.unit, (v) => { S.unit = v; save(); redraw() })]
    build.place = () => places.forEach((p) => p())
    for (const k of ['text', 'up', 'down']) { const i = $('pq_' + k); i.value = S[k]; i.oninput = () => { S[k] = i.value; save(); redraw() } }
    for (const k of ['chart', 'box', 'name']) { const i = $('pq_' + k); i.checked = !!S[k]; i.onchange = () => { S[k] = i.checked; save(); redraw() } }
    for (const k of ['dim', 'blur']) { const i = $('pq_' + k); i.value = S[k]; i.oninput = () => { S[k] = +i.value; save(); redraw() } }
    $('pqReset').onclick = () => { for (const k of ['text', 'up', 'down', 'chart', 'box', 'name', 'dim', 'blur']) S[k] = DEF[k]; save(); for (const k of ['text', 'up', 'down']) $('pq_' + k).value = S[k]; for (const k of ['chart', 'box', 'name']) $('pq_' + k).checked = S[k]; for (const k of ['dim', 'blur']) $('pq_' + k).value = S[k]; redraw() }
    $('pqBgs').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-del]'); if (del) { e.preventDefault(); e.stopPropagation(); await idb('del', del.dataset.del).catch(() => {}); await loadUploads(); if (S.bg === del.dataset.del) setBg('plain'); else drawBgs(); return }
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
  async function open() {
    build()
    const m = window.DzzDash?.month(); $('pqMonth').textContent = m ? MON[m.getMonth()] : 'Month'
    $('pqBack').hidden = false; document.body.classList.add('pc-on'); requestAnimationFrame(build.place)
    try { me = await window.DzzAuth?.me?.() } catch {}
    if (me?.avatar && !avatar) avatar = await loadImg(me.avatar)
    banner = me?.banner && /^https?:/.test(me.banner) ? await loadImg(me.banner) : null
    await Promise.all(['500 128px Geist', '600 25px Geist', '500 13px "Geist Mono"'].map((f) => document.fonts.load(f))).catch(() => {})
    await loadUploads()
    if (!bg || (S.bg === 'banner' && !banner)) await setBg(S.bg === 'banner' && !banner ? 'plain' : S.bg)
    else { drawBgs(); if (bg.kind === 'video') bg.el.play().catch(() => {}); loop() }
    build.place()
  }
  document.addEventListener('click', (e) => { if (e.target.closest?.('#pnlShare')) open() })   // the button on the PnL calendar
  return { open, redraw: () => { if (built && !$('pqBack').hidden) redraw() } }
})()
