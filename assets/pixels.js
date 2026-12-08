// dzz's ground: a quiet field of pixels drifting behind the dashboard, like hash output. Cells light from slow value noise,
// brighter near the pointer, a rare few in the theme's accent. Follows the theme (light cells on dark themes, ink on Paper).
// 30 fps, paused when the tab is hidden, still for reduced motion.
;(() => {
  const cv = document.createElement('canvas'); cv.className = 'dzz-pixels'; cv.setAttribute('aria-hidden', 'true')
  cv.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;-webkit-mask-image:radial-gradient(120% 95% at 60% 25%,#000 30%,rgba(0,0,0,.35) 75%,transparent);mask-image:radial-gradient(120% 95% at 60% 25%,#000 30%,rgba(0,0,0,.35) 75%,transparent)'
  const ctx = cv.getContext('2d'), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, C = 9
  let W = 0, H = 0, cols = 0, rows = 0, px = -1e4, py = -1e4, tx = -1e4, ty = -1e4, seed = [], ink = '238,240,244', acc = '169,191,255', dark = true
  function theme() { const s = getComputedStyle(document.documentElement); acc = (s.getPropertyValue('--acc-rgb') || acc).trim().replace(/\s+/g, ''); const i = s.getPropertyValue('--ink').trim(); dark = !/^#0|^#1/.test(i) ? true : false; const n = parseInt((i || '#eef0f4').slice(1), 16); ink = isNaN(n) ? ink : `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`; dark = (n >> 16 & 255) > 128 }
  function size() { W = innerWidth; H = innerHeight; cv.width = W; cv.height = H; cols = Math.ceil(W / C); rows = Math.ceil(H / C); seed = Array.from({ length: cols * rows }, () => Math.random()) }
  const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
  const n2 = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v }
  let lastT = 0
  function frame(now) {
    requestAnimationFrame(frame)
    if (document.hidden || now - lastT < 33) return; lastT = now
    px += (tx - px) * 0.12; py += (ty - py) * 0.12
    const t = reduce ? 0 : now / 1000, sy = scrollY * 0.15, k = dark ? 1 : 0.7
    ctx.clearRect(0, 0, W, H)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * C, y = r * C
      const f = n2(c * 0.07 + t * 0.08, (r + sy / C) * 0.07 - t * 0.05) * 0.7 + n2(c * 0.21 - t * 0.13, r * 0.21 + t * 0.1) * 0.3
      const dx = x - px, dy = y - py, near = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 170), s = seed[r * cols + c]
      if (!(f > 0.62 - near * 0.25 && s > 0.38)) continue
      const a = Math.min(0.15, (f - 0.55) * 0.33 + near * 0.11) * (0.6 + 0.4 * Math.sin(t * 2 + s * 40)) * k
      if (a <= 0.01) continue
      ctx.fillStyle = s > 0.982 ? `rgba(${acc},${a * 2.4})` : `rgba(${ink},${a})`
      ctx.fillRect(x + 1, y + 1, C - 3, C - 3)
    }
  }
  // the page's own background moves from <body> to <html>, so the field can sit between it and the dashboard
  const ground = document.createElement('style')
  ground.textContent = 'html{background:radial-gradient(1200px 520px at 60% -180px,rgba(var(--acc-rgb),.09),transparent 70%) fixed,var(--bg)}body{background:transparent!important}'
  document.head.appendChild(ground)
  const start = () => { document.body.prepend(cv); theme(); size(); requestAnimationFrame(frame) }
  addEventListener('resize', size); addEventListener('pointermove', (e) => { tx = e.clientX; ty = e.clientY })
  addEventListener('dzz-theme', () => setTimeout(theme, 0))
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', start) : start()
})()
