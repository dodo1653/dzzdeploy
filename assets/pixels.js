// dzz's ground: a quiet field of pixels drifting behind the dashboard, like hash output. Cells light from slow value noise,
// brighter near the pointer, a rare few in the theme's accent. Follows the theme (light cells on dark themes, ink on Paper).
// 30 fps, paused when the tab is hidden, still for reduced motion.
// Pixel cards (user 2026-12-21, "the background animation is the cards themselves"): the cards have no fill of their own;
// the field is denser and steadier where a card sits and thins out past its edges, so each card is a patch of the same
// moving pixels. Settings > Effects: card style Pixels (default) or Solid; off when the animation is off.
// Speed (user 2026-12-21, "sluggish as I scroll and navigate"): the field is drawn in a Web Worker on an OffscreenCanvas,
// so it takes no time from scrolling or page changes. Each frame writes one byte per cell into a tiny image, scales it up
// with no smoothing and cuts the gaps between cells with a cached pattern: three draw calls instead of thousands. The noise
// reads a lookup table (no sin per cell). The page side only reports card rectangles (when they move), the pointer, the
// scroll and the theme. Browsers without OffscreenCanvas run the same renderer on the page.
;(() => {
  // ---------------------------------------------------------------- the renderer (runs in the worker, or here as a fallback)
  const RENDERER = function makeRenderer(cv) {
    const C = 9, FEATHER = 22
    let ctx = cv.getContext('2d'), W = 0, H = 0, cols = 0, rows = 0, seed = null, phase = null, small = null, sctx = null, img = null, tile = null
    let ink = [238, 240, 244], acc = [169, 191, 255], dark = true, reduce = false, px = -1e4, py = -1e4, tx = -1e4, ty = -1e4, sy = 0, wgt = null, zones = []
    // value noise from a 256 x 256 table of random values (wraps), smooth-stepped: no trig per cell
    const N = 256, tab = new Float32Array(N * N); for (let i = 0; i < tab.length; i++) tab[i] = Math.random()
    const n2 = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
      const x0 = xi & 255, y0 = yi & 255, x1 = (x0 + 1) & 255, y1 = (y0 + 1) & 255
      const a = tab[y0 * N + x0], b = tab[y0 * N + x1], c = tab[y1 * N + x0], d = tab[y1 * N + x1]
      return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
    }
    const SIN = new Float32Array(1024); for (let i = 0; i < 1024; i++) SIN[i] = Math.sin((i / 1024) * Math.PI * 2)
    const sin = (x) => SIN[((Math.floor(x * 162.97) % 1024) + 1024) % 1024]
    const mk = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }))
    function build() {
      const g = new Float32Array(cols * rows)
      for (const [l, t, rr, b] of zones) {
        const c0 = Math.max(0, Math.floor((l - FEATHER) / C)), c1 = Math.min(cols - 1, Math.ceil((rr + FEATHER) / C))
        const r0 = Math.max(0, Math.floor((t - FEATHER) / C)), r1 = Math.min(rows - 1, Math.ceil((b + FEATHER) / C))
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const x = c * C + C / 2, y = r * C + C / 2
          const dx = Math.max(l - x, 0, x - rr), dy = Math.max(t - y, 0, y - b), d = Math.sqrt(dx * dx + dy * dy)
          const inset = Math.min(x - l, rr - x, y - t, b - y)
          const w = d > 0 ? Math.max(0, 1 - d / FEATHER) ** 2 * 0.55 : Math.min(1, 0.55 + inset / 40)
          const i = r * cols + c; if (w > g[i]) g[i] = w
        }
      }
      wgt = zones.length ? g : null
    }
    function size(w, h) {
      W = w; H = h; cv.width = W; cv.height = H; ctx = cv.getContext('2d'); cols = Math.ceil(W / C); rows = Math.ceil(H / C)
      seed = new Float32Array(cols * rows); phase = new Float32Array(cols * rows)
      for (let i = 0; i < seed.length; i++) { seed[i] = Math.random(); phase[i] = seed[i] * 40 }
      small = mk(cols, rows); sctx = small.getContext('2d'); img = sctx.createImageData(cols, rows)
      const tc = mk(C, C), t = tc.getContext('2d'); t.fillStyle = '#000'; t.fillRect(1, 1, C - 3, C - 3); tile = ctx.createPattern(tc, 'repeat')
      build()
    }
    function frame(now) {
      if (!W) return
      px += (tx - px) * 0.12; py += (ty - py) * 0.12
      const t = reduce ? 0 : now / 1000, k = dark ? 1 : 0.7, d = img.data, sr = sy / C
      const pc = px / C, pr = py / C, R = 170 / C
      for (let r = 0; r < rows; r++) {
        const ry = (r + sr) * 0.07 - t * 0.05, ry2 = r * 0.21 + t * 0.1, dr = r - pr
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c, o = i * 4
          const f = n2(c * 0.07 + t * 0.08, ry) * 0.7 + n2(c * 0.21 - t * 0.13, ry2) * 0.3
          const dc = c - pc; let near = 0
          if (dc < R && dc > -R && dr < R && dr > -R) near = Math.max(0, 1 - Math.sqrt(dc * dc + dr * dr) / R)
          const s = seed[i], w = wgt ? wgt[i] : 0, tw = 0.6 + 0.4 * sin(t * 2 + phase[i])
          let a = 0, accent = false
          if (w > 0.02) {
            if (f > 0.5 - w * 0.16 - near * 0.2 && s > 0.3 - w * 0.12) { a = Math.min(0.12, (f - 0.3) * 0.16 + near * 0.06) * w * tw * k; if (a > 0.006) accent = s > 0.993; if (accent) a *= 2.2 }
          } else if (f > 0.62 - near * 0.25 && s > 0.38) { a = Math.min(0.15, (f - 0.55) * 0.33 + near * 0.11) * tw * k; if (a > 0.01) { accent = s > 0.982; if (accent) a *= 2.4 } else a = 0 }
          if (a <= 0.006) { d[o + 3] = 0; continue }
          const col = accent ? acc : ink; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = Math.min(255, a * 255)
        }
      }
      sctx.putImageData(img, 0, 0)
      ctx.globalCompositeOperation = 'copy'; ctx.imageSmoothingEnabled = false
      ctx.drawImage(small, 0, 0, cols * C, rows * C)
      ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = tile; ctx.fillRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'source-over'
    }
    function set(m) {
      if (m.size) size(m.size[0], m.size[1])
      if (m.theme) { ink = m.theme.ink; acc = m.theme.acc; dark = m.theme.dark }
      if (m.reduce != null) reduce = m.reduce
      if (m.pointer) { tx = m.pointer[0]; ty = m.pointer[1] }
      if (m.scroll != null) sy = m.scroll
      if (m.zones) { zones = m.zones; if (W) build() }
    }
    return { set, frame }
  }

  // the worker: the renderer plus a 30 fps loop that sleeps while the tab is hidden
  const WORKER = `const makeRenderer = ${RENDERER.toString()}
let R = null, hidden = false, last = 0
const raf = self.requestAnimationFrame ? (f) => self.requestAnimationFrame(f) : (f) => setTimeout(() => f(performance.now()), 33)
function loop(now) { raf(loop); if (hidden || !R || now - last < 33) return; last = now; R.frame(now) }
onmessage = (e) => { const m = e.data; if (m.canvas) { R = makeRenderer(m.canvas); raf(loop) } if (m.hidden != null) hidden = m.hidden; if (R) R.set(m) }`

  // ---------------------------------------------------------------- the page side
  const cv = document.createElement('canvas'); cv.className = 'dzz-pixels'; cv.setAttribute('aria-hidden', 'true')
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;-webkit-mask-image:radial-gradient(120% 95% at 60% 25%,#000 30%,rgba(0,0,0,.35) 75%,transparent);mask-image:radial-gradient(120% 95% at 60% 25%,#000 30%,rgba(0,0,0,.35) 75%,transparent)'
  const MASK = cv.style.maskImage, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  let post = null
  function boot() {
    try {
      if (cv.transferControlToOffscreen && typeof Worker !== 'undefined') {
        const wk = new Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })))
        const off = cv.transferControlToOffscreen(); wk.postMessage({ canvas: off }, [off])
        post = (m) => wk.postMessage(m); return
      }
    } catch {}
    // fallback: the same renderer on the page
    const R = RENDERER(cv); let last = 0, hidden = false
    const loop = (now) => { requestAnimationFrame(loop); if (hidden || now - last < 33) return; last = now; R.frame(now) }
    requestAnimationFrame(loop)
    post = (m) => { if (m.hidden != null) hidden = m.hidden; R.set(m) }
  }
  const rgb = (h, d) => { const n = parseInt(String(h || '').trim().replace('#', '').slice(0, 6), 16); return isNaN(n) ? d : [n >> 16 & 255, n >> 8 & 255, n & 255] }
  function theme() {
    const s = getComputedStyle(document.documentElement), ink = rgb(s.getPropertyValue('--ink'), [238, 240, 244])
    const a = (s.getPropertyValue('--acc-rgb') || '').split(',').map((x) => +x.trim()), acc = a.length === 3 && a.every((x) => x >= 0) ? a : [169, 191, 255]
    post({ theme: { ink, acc, dark: ink[0] > 128 } })
  }
  // card rectangles: the list of card elements is cached (refreshed when the page changes), their rectangles are read at
  // most once per frame while scrolling and every 400 ms otherwise, and sent only when they moved
  const CARDS = '.card, .figs, .phero, .acc-sec, .lbtable, .lbcard, .lx-head, #feesTotal .ft, .stats4, .lv, .lv-entry, .wl, .calday, .lbstats, .lx-plus, .trx-col, .trx-trend'
  const pxOn = () => { try { const S = JSON.parse(localStorage.getItem('dzz-settings') || '{}'); return S.bgAnim !== false && S.cards !== 'solid' } catch { return true } }
  let on = false, els = [], elsDirty = true, zoneKey = '', rectQueued = false
  function mode() { on = pxOn() && !reduce; document.documentElement.classList.toggle('dzz-pxcards', on); cv.style.maskImage = cv.style.webkitMaskImage = on ? 'none' : MASK; zoneKey = ''; readRects() }
  function readRects() {
    rectQueued = false
    if (!on) { if (zoneKey !== 'off') { zoneKey = 'off'; post({ zones: [] }) } return }
    if (elsDirty) { elsDirty = false; els = [...document.querySelectorAll(CARDS)].filter((el) => !el.parentElement?.closest(CARDS)) }
    const W = innerWidth, H = innerHeight, rs = []
    for (const el of els) {
      if (!el.isConnected) { elsDirty = true; continue }
      const r = el.getBoundingClientRect(); if (r.width < 24 || r.height < 16 || r.bottom < -40 || r.top > H + 40 || r.right < 0 || r.left > W) continue
      rs.push([Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)])
    }
    const key = rs.join('|'); if (key === zoneKey) return; zoneKey = key; post({ zones: rs })
  }
  const queueRects = () => { if (!rectQueued) { rectQueued = true; requestAnimationFrame(readRects) } }
  let ptQueued = false, ptX = -1e4, ptY = -1e4
  const sendPt = () => { ptQueued = false; post({ pointer: [ptX, ptY], scroll: scrollY * 0.15 }) }
  function start() {
    document.body.prepend(cv); boot()
    post({ size: [innerWidth, innerHeight], reduce, hidden: document.hidden }); theme(); mode()
    addEventListener('resize', () => { post({ size: [innerWidth, innerHeight] }); zoneKey = ''; queueRects() })
    addEventListener('pointermove', (e) => { ptX = e.clientX; ptY = e.clientY; if (!ptQueued) { ptQueued = true; requestAnimationFrame(sendPt) } }, { passive: true })
    addEventListener('scroll', () => { queueRects(); if (!ptQueued) { ptQueued = true; requestAnimationFrame(sendPt) } }, { passive: true, capture: true })
    addEventListener('hashchange', () => { elsDirty = true; setTimeout(queueRects, 30); setTimeout(queueRects, 300) })
    document.addEventListener('visibilitychange', () => post({ hidden: document.hidden }))
    addEventListener('storage', (e) => { if (e.key === 'dzz-settings') mode() }); addEventListener('dzz-settings', mode)
    addEventListener('dzz-theme', () => setTimeout(theme, 0))
    let mt = 0; new MutationObserver(() => { elsDirty = true; clearTimeout(mt); mt = setTimeout(queueRects, 150) }).observe(document.body, { childList: true, subtree: true })
    setInterval(() => { if (!document.hidden) readRects() }, 400)
  }
  // the page's own background moves from <body> to a fixed layer under the field (a fixed background-attachment on <html>
  // repainted the whole page on every scroll), so the field can sit between it and the dashboard
  const ground = document.createElement('style')
  ground.textContent = 'html{background:var(--bg)}html::before{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(1200px 520px at 60% -180px,rgba(var(--acc-rgb),.09),transparent 70%)}body{background:transparent!important}'
  document.head.appendChild(ground)
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start()
})()
