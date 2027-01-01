// PnL card: a share sheet opened from the dashboard's PnL calendar. It draws the profile's own PnL (the calendar's data: every
// launch and fee claim from every wallet on the account, private launches too), for 1D / 7D / 30D / the calendar's month / all
// time: net (fees collected minus launch costs), ROI, collected, launch costs, launches, claims.
// Or for ONE COIN (2026-12-25): its creator fees + what every wallet of yours sold it for - what they paid (assets/pnlcoin.js).
// Backgrounds: graded archive photos, ink, glow, your profile banner, or your own picture, GIF or video (kept in this browser,
// IndexedDB). PNG exports at 2400 x 1350; animated backgrounds export as a 1920 x 1080 video.
window.DzzPnl = (() => {
  const $ = (id) => document.getElementById(id), W = 1200, H = 675, PREVIEW_K = 1.6, PNG_K = 2
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  // messages show inside the editor while it is open (the page's toast sits under it), and as a toast too
  const toast = (t) => {
    const h = document.getElementById('pqHint'); if (h && !document.getElementById('pqBack')?.hidden) { h.textContent = t; h.classList.add('say'); clearTimeout(h._t); h._t = setTimeout(() => { h.classList.remove('say'); h.textContent = 'Drop or paste a picture anywhere here' }, 6000) }
    window.dzzToast ? window.dzzToast(t) : console.log(t)
  }
  const KEY = 'dzz.pnl.v4'
  const DEF = { period: '30d', bg: 'pit', unit: 'SOL', text: '#f4f2ee', up: '#14f195', down: '#ff7a6b', bold: true, box: false, name: true, dim: 0.38, blur: 0, fit: 'fill', sound: true, title: true, font: 'geist', num: 'full' }
  let S = { ...DEF }; try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')) } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} }
  let period = S.period, dayKey = ''   // period on screen; a day clicked on the calendar is shown but never saved as the default
  // ---------------------------------------------------------------- one coin
  let mode = 'time', coin = null            // the coin on the card (its /api/launched row)
  const CO = new Map()                       // mint -> { state: 'read' | 'ok' | 'err', say, r, at }
  const coins = () => (window.DzzDash?.data()?.list || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0))
  function myWallets(mint) {                 // every wallet of yours this browser knows, archived ones and this coin's own past fills too
    const w = new Set(me?.wallets || [])
    try { for (const x of privGet()?.wallets || []) if (x?.publicKey) w.add(x.publicKey) } catch {}
    try { if (typeof sol === 'string' && sol) w.add(sol) } catch {}
    try { for (const t of JSON.parse(localStorage.getItem('dzz-live-own:' + mint) || '[]')) if (t.user) w.add(t.user) } catch {}
    return w
  }
  async function readCoin(c) {
    const had = CO.get(c.mint); if (had && (had.state === 'read' || (had.state === 'ok' && Date.now() - had.at < 60000))) return
    const d = window.DzzDash?.data(), e = { state: 'read', say: 'Reading trades', at: Date.now() }; CO.set(c.mint, e); paintCoin()
    try {
      try { me ||= await window.DzzAuth?.me?.() } catch {}
      const pump = (c.venue || 'pump') === 'pump', shared = pump ? (d?.list || []).filter((x) => (x.venue || 'pump') === 'pump' && x.dev === c.dev).length : 1
      e.r = await window.DzzCoinPnl.read(c, d?.fees.get(c.mint) || {}, myWallets(c.mint), { shared, say: (t) => { if (e.say !== t) { e.say = t; if (coin === c) redraw() } } })
      e.state = 'ok'; e.at = Date.now()
    } catch (x) { console.error('[dzz pnl] coin', x); e.state = 'err' }
    if (coin === c) paintCoin()
  }
  function coinFigures() {
    px = window.DzzDash?.data()?.px || px
    const e = CO.get(coin?.mint) || { state: 'read', say: 'Reading trades' }, r = e.state === 'ok' ? e.r : null, L = 1e9, t = window.DzzDash?.data()?.fees.get(coin?.mint)?.born || coin?.at, x = t ? new Date(t) : null
    return { coin, r, label: x ? `${x.getDate()} ${MON[x.getMonth()]} ${x.getFullYear()}`.toUpperCase() : '', net: r ? r.net * L : 0, out: r ? r.spent * L : 0, n: r ? 1 : 0, note: e.state === 'err' ? 'Could not read its trades just now' : r ? '' : e.say,
      from: r ? [r.taskWallets ? ['From buy tasks', r.tasks * L] : null, r.feesOff ? null : ['From creator fees', r.fees * L], Math.abs(r.dev) >= 0.05 ? ['From the dev wallet', r.dev * L] : null].filter(Boolean) : [] }
  }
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
  // the card's typeface: plain modern sans only, each fetched from Google Fonts when the sheet opens
  const FONTS = { geist: ['Geist'], inter: ['Inter', '400..700'], manrope: ['Manrope', '400..700'], dm: ['DM Sans', '400..700'], sora: ['Sora', '400..700'], space: ['Space Grotesk', '400..700'] }
  const fam = (id) => `"${(FONTS[id] || FONTS.geist)[0]}"`
  const font = (w, size, mono) => `${w} ${size}px ${mono ? '"Geist Mono", ui-monospace, monospace' : fam(S.font) + ', Geist, Inter, sans-serif'}`
  let fontCss = null
  async function loadFont(id) {
    fontCss ||= new Promise((ok) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = l.onerror = ok; l.href = 'https://fonts.googleapis.com/css2?' + Object.values(FONTS).filter((f) => f[1]).map((f) => `family=${f[0].replace(/ /g, '+')}:wght@${f[1]}`).join('&') + '&display=swap'; document.head.appendChild(l) })
    await fontCss; await Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 40px ${fam(id)}`, '+−$0aA'))).catch(() => {})
  }
  // the card, in its first design: big bold figure over the photo, ROI under it, a stat row, name and address at the foot
  // Rounded: 12.3 SOL, $1,846. Short: 12 SOL, $1.8K. A small amount keeps its first digit, so it never reads as zero.
  function tidy(a, usd) {
    if (!a) return '0'
    const f = (o) => a.toLocaleString('en-US', o)
    if (a < (usd ? 0.01 : 0.1)) return f({ maximumSignificantDigits: 1, maximumFractionDigits: 9 })
    if (S.num === 'short' && a >= 999.5) return f({ notation: 'compact', maximumFractionDigits: 1 })
    return f({ minimumFractionDigits: usd && a < 1 ? 2 : 0, maximumFractionDigits: a < 1 ? 2 : usd || (S.num === 'short' && a >= 10) ? 0 : 1 })
  }
  function fig(l, { sign = false } = {}) {
    const usd = S.unit === 'USD', v = l / 1e9 * (usd ? px : 1), a = Math.abs(v)
    const sg = sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : ''
    if (usd && S.num !== 'full') return sg + '$' + tidy(a, true)
    if (usd) return sg + '$' + a.toLocaleString('en-US', { minimumFractionDigits: a >= 10000 ? 0 : 2, maximumFractionDigits: a >= 10000 ? 0 : 2 })
    if (S.num !== 'full') return sg + tidy(a)
    const d = a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : a ? 5 : 3
    return sg + a.toLocaleString('en-US', { minimumFractionDigits: Math.min(d, 2), maximumFractionDigits: d })
  }
  function render(cv, k, now = performance.now()) {
    const f = mode === 'coin' && coin ? coinFigures() : figures()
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
      if (src && bg.own && S.fit === 'stretch') { if (S.blur > 0) g.filter = `blur(${S.blur}px)`; g.drawImage(src, 0, 0, W, H); g.filter = 'none' }
      else if (src && bg.own && S.fit === 'fit') {   // all of it, never cropped; a soft blurred copy fills the edges
        g.filter = 'blur(28px) brightness(.7)'; cover(g, src, W, H, 1.12); g.filter = 'none'
        if (S.blur > 0) g.filter = `blur(${S.blur}px)`; contain(g, src, W, H); g.filter = 'none'
      } else if (src) { if (S.blur > 0) g.filter = `blur(${S.blur}px)`; cover(g, src, W, H, S.blur > 0 ? 1.06 : 1); g.filter = 'none' }
      g.fillStyle = `rgba(4,5,8,${bg?.own ? S.dim * .6 : S.dim})`; g.fillRect(0, 0, W, H)
      const l = g.createLinearGradient(0, 0, W * .75, 0); l.addColorStop(0, 'rgba(4,5,8,.62)'); l.addColorStop(1, 'rgba(4,5,8,0)'); g.fillStyle = l; g.fillRect(0, 0, W, H)
      const b = g.createLinearGradient(0, H * .6, 0, H); b.addColorStop(0, 'rgba(4,5,8,0)'); b.addColorStop(1, 'rgba(4,5,8,.55)'); g.fillStyle = b; g.fillRect(0, 0, W, H)
    }
    g.fillStyle = S.text
    // mark, and the period top right
    g.save(); g.translate(X - 4, 50); g.scale(1.5, 1.5); g.fill(DZZ); g.restore()
    g.font = '600 30px Geist, Inter, sans-serif'; g.fillText('dzz', X + 34, 79)
    g.font = font(500, 17, true); g.textAlign = 'right'; g.globalAlpha = .72; g.fillText(f.label, W - X, 76); g.globalAlpha = 1; g.textAlign = 'left'
    // title + the dates it covers
    let y = 186
    let tx = X
    if (f.coin) {   // the coin's own picture before its ticker
      const im = coinPic?.mint === f.coin.mint ? coinPic.img : null, q = 64
      g.save(); g.beginPath(); g.roundRect(X, y - 49, q, q, 14); g.clip()
      if (im) { g.translate(X, y - 49); cover(g, im, q, q) } else { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(X, y - 49, q, q); g.fillStyle = S.text; g.font = font(700, 30); g.textAlign = 'center'; g.fillText((f.coin.symbol || '?')[0].toUpperCase(), X + q / 2, y - 6) }
      g.restore(); g.textAlign = 'left'; g.fillStyle = S.text; tx = X + q + 18
    }
    const fit = (t, max) => { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…' }
    const bare = !f.coin && !S.title   // no "Net PnL" line: the period at the top right says what it covers
    if (!bare) {
    g.font = font(wt, 46); const title = f.coin ? fit('$' + f.coin.symbol, 620) : 'Net PnL', tw = g.measureText(title).width + (tx - X); g.fillText(title, tx, y)
    if (f.coin) { g.font = font(400, 21); f.range = f.coin.name && f.coin.name.toLowerCase() !== String(f.coin.symbol).toLowerCase() ? fit(f.coin.name, W - X * 2 - tw - 20) : '' }
    if (f.range) { g.font = font(400, 21); g.globalAlpha = .62; g.fillText(f.range, X + tw + 16, y - 2); g.globalAlpha = 1 }
    }
    // the number
    y = bare ? 300 : 330
    const num = f.coin && !f.r ? '···' : f.n ? fig(f.net, { sign: true }) : fig(0, { sign: true })
    const sol = S.unit !== 'USD' && !(f.coin && !f.r)
    let fs = 118; g.font = font(wt, fs); let markW = sol ? fs * .62 + fs * .16 : 0, nw = markW + g.measureText(num).width
    if (nw > W - X * 2) { fs = Math.floor(118 * (W - X * 2) / nw); g.font = font(wt, fs); markW = sol ? fs * .62 + fs * .16 : 0; nw = markW + g.measureText(num).width }
    if (S.box) { g.fillStyle = tone; g.beginPath(); g.roundRect(X - 18, y - fs * .88, nw + 36, fs * 1.08, 16); g.fill() }
    if (sol) solMark(g, X, y - fs * .1, fs * .52, S.box ? '#0a0b0e' : null)   // centred on the digits' height
    g.fillStyle = S.box ? '#0a0b0e' : tone; g.font = font(wt, fs); g.fillText(num, X + markW, y)
    const roi = f.out > 0 ? f.net / f.out * 100 : null
    g.fillStyle = tone; g.font = font(wt, 40)
    if (roi != null) g.fillText((roi > 0 ? '+' : roi < 0 ? '−' : '') + Math.abs(roi).toLocaleString('en-US', { maximumFractionDigits: Math.abs(roi) >= 100 ? 0 : S.num === 'full' ? 2 : Math.abs(roi) < 1 ? 1 : 0 }) + '%', X, y + 70)
    else if (!f.n) { g.fillStyle = S.text; g.globalAlpha = .6; g.font = font(400, 24); g.fillText(f.coin ? f.note : 'No launches or claims in this period', X, y + 62); g.globalAlpha = 1 }
    // stats
    g.fillStyle = S.text; y = 498
    // a coin: where the money came from, the figure with its source under it
    if (f.from) {
      let x = X
      f.from.forEach(([src, l], i) => {
        if (i) { g.globalAlpha = .22; g.fillRect(x, y - 16, 1.5, 62); g.globalAlpha = 1; x += 38 }
        const v = fig(l, { sign: true }); let w = 0
        g.fillStyle = l > 0 ? S.up : l < 0 ? S.down : S.text; if (S.unit !== 'USD') w = solMark(g, x, y + 13, 22) + 11
        g.font = font(S.bold ? 700 : 500, 40); g.fillText(v, x + w, y + 18); w += g.measureText(v).width
        g.fillStyle = S.text; g.font = font(500, 14, true); g.globalAlpha = .68; g.letterSpacing = '2.6px'; g.fillText(src.toUpperCase(), x + 1, y + 46); w = Math.max(w, g.measureText(src.toUpperCase()).width); g.letterSpacing = '0px'; g.globalAlpha = 1
        x += w + 38
      })
    } else
    [['Collected', fig(f.inn), true], ['Launch costs', fig(f.out), true], ['Launches', String(f.launches)], ['Claims', String(f.claims)]].forEach(([kk, v, amt], i) => {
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
    else if (id === 'banner') bg = banner ? { kind: 'img', el: banner, own: true } : { kind: 'drawn', id: 'ink' }
    else if (PHOTOS.some(([p]) => p === id)) bg = { kind: 'img', el: await loadImg('/assets/pnl/' + id + '.jpg') }
    else {
      const rec = session.find((x) => x.id === id) || await idb('get', id).catch(() => null); if (!rec) return setBg('pit')
      try { bg = await fromBlob(rec.blob); bg.own = true } catch { toast('That file won’t open in this browser. Use a PNG, JPG, WebP or GIF, or an MP4 (H.264) or WebM.'); return setBg('pit') }
    }
    S.bg = id; save(); drawBgs(); loop()
    if (bg?.kind === 'video') withSound(bg.el); else paintSnd()
  }
  let actx = null, gain = null, recDest = null
  function wire(v) {
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)()
      if (!gain) { gain = actx.createGain(); gain.connect(actx.destination); recDest = actx.createMediaStreamDestination(); gain.connect(recDest) }
      if (!v._src) { v._src = actx.createMediaElementSource(v); v._src.connect(gain) }
      gain.gain.value = S.sound ? 1 : 0
      return true
    } catch { return false }
  }
  // start the video with its sound; a browser that refuses sound without a click plays it silent until the sound button is pressed
  async function withSound(v) {
    if (!v || !wire(v)) return
    v.muted = false; v.removeAttribute('muted')
    try { await actx.resume(); await v.play() } catch { v.muted = true; v.play().catch(() => {}) }
    paintSnd()
  }
  function paintSnd() {
    const b = $('pqSnd'); if (!b) return
    const vid = bg?.kind === 'video'; b.hidden = !vid; if (!vid) return
    const on = S.sound && !bg.el.muted
    b.classList.toggle('off', !on); b.title = on ? 'Sound on (also in the video download)' : 'Sound off'
    b.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 6 6M22 9l-6 6"/></svg>'
  }
  let session = []   // uploads the browser would not store: still usable until the page closes
  async function upload(file) {
    if (!file) return
    try {
      // any picture or video: the ones the browser can't show as they are (iPhone HEIC, HEVC .mov, TIFF, MKV…) are converted here
      const vid = window.DzzMedia?.isVideo(file)
      if (file.size > (vid ? 400e6 : 80e6)) return toast(vid ? 'That video is over 400 MB.' : 'That picture is over 80 MB.')
      busyUp(true)
      try { file = vid ? await window.DzzMedia.video(file, toast) : await window.DzzMedia.image(file) }
      catch (e) { busyUp(false); return toast(vid ? 'That video could not be read: ' + String(e?.message || e).slice(0, 80) : 'That file is not a picture this browser can read.') }
      let b; try { b = await fromBlob(file) } catch { busyUp(false); return toast('That file could not be shown. Try another one.') }
      if (b.kind === 'video') await new Promise((r) => { b.el.pause(); b.el.onseeked = r; b.el.currentTime = Math.min(.5, (b.el.duration || 1) / 2); setTimeout(r, 1500) })
      const c = document.createElement('canvas'); c.width = 240; c.height = 135; const cg = c.getContext('2d'), th = b.kind === 'frames' ? b.frames[0].img : b.el
      cg.fillStyle = '#0a0a0a'; cg.fillRect(0, 0, 240, 135); cg.filter = 'blur(10px) brightness(.7)'; cover(cg, th, 240, 135, 1.12); cg.filter = 'none'; contain(cg, th, 240, 135)
      const id = 'u' + Date.now().toString(36), rec = { id, at: Date.now(), blob: file, thumb: c.toDataURL('image/jpeg', .7), moving: b.kind !== 'img' }
      // show it now, from what is already decoded
      cancelAnimationFrame(raf); if (bg?.el?.pause && bg.el !== b.el) { bg.el.pause(); if (bg.kind === 'video') bg.el.remove() }
      if (b.kind === 'video') { b.el.currentTime = 0; withSound(b.el) } else if (b.kind === 'frames') b.t0 = performance.now()
      bg = { ...b, own: true }; S.bg = id; save()
      let kept = true
      try { await idb('put', id, rec); await loadUploads(); for (const u of uploads.slice(8)) await idb('del', u.id).catch(() => {}); await loadUploads() }
      catch (e) { kept = false; session.unshift(rec) }
      drawBgs(); loop(); busyUp(false); paintSnd()
      toast(kept ? 'Background set' : 'Background set for now: this browser would not keep a file that big')
    } catch (e) { busyUp(false); console.error('[dzz pnl] upload', e); toast('That upload failed: ' + String(e?.message || e).slice(0, 80)) }
  }
  const busyUp = (on) => { busyNow = on; const t = document.querySelector('#pqBgs .pq-up'); if (t) t.classList.toggle('busy', on) }
  let busyNow = false
  function drawBgs() {
    const tile = (id, inner, label, extra = '') => `<button type="button" class="pq-bg${S.bg === id ? ' on' : ''}" data-bg="${id}" title="${esc(label)}" aria-label="${esc(label)}">${inner}${extra}</button>`
    const mine = [...session, ...uploads]
    $('pqBgs').innerHTML = `<button type="button" class="pq-bg pq-up" data-up title="Any picture, GIF or video"><svg viewBox="0 0 24 24"><path d="M12 16V5M7 10l5-5 5 5M5 19h14"/></svg><span>Upload</span></button>`
      + mine.map((u) => tile(u.id, `<img src="${u.thumb}" alt="">`, 'Your upload', `${u.moving ? '<em></em>' : ''}<i data-del="${u.id}" title="Remove">×</i>`)).join('')
      + PHOTOS.map(([id, l]) => tile(id, `<img src="/assets/pnl/${id}-t.jpg" alt="">`, l)).join('')
      + tile('ink', '<span class="pq-plain ink"></span>', 'Ink') + tile('glow', '<span class="pq-plain glow"></span>', 'Glow')
      + (banner ? tile('banner', `<img src="${esc(banner.src)}" alt="">`, 'Your banner') : '')
    $('pqVideo').hidden = !(bg && (bg.kind === 'video' || bg.kind === 'frames'))
    if (busyNow) document.querySelector('#pqBgs .pq-up')?.classList.add('busy')
  }
  function loop() {
    cancelAnimationFrame(raf)
    const tick = (t) => { if ($('pqBack').hidden || recording) return; render($('pqCv'), PREVIEW_K, t); if (bg && (bg.kind === 'video' || bg.kind === 'frames')) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
  }
  const redraw = () => { if (!recording) loop() }

  // ---------------------------------------------------------------- export
  const fileName = (ext) => `dzz-pnl-${mode === 'coin' && coin ? String(coin.symbol).replace(/[^\w-]+/g, '') || 'coin' : period}-${new Date().toISOString().slice(0, 10)}.${ext}`
  const dl = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
  function pngBlob() { const c = document.createElement('canvas'); c.width = W * PNG_K; c.height = H * PNG_K; render(c, PNG_K); return new Promise((ok, no) => { try { c.toBlob(ok, 'image/png') } catch (e) { no(e) } }) }
  async function png() { try { dl(await pngBlob(), fileName('png')) } catch { toast('That background can\'t be exported. Pick another.') } }
  async function copy() {
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]); toast('Card copied. Paste it into your post.') }
    catch { toast('Copying is blocked here: use Download.') }
  }
  async function video() {
    if (recording || !bg || !(bg.kind === 'video' || bg.kind === 'frames')) return
    if (bg.kind === 'frames') {   // a GIF is built frame by frame, not recorded: on a still page the recorder gets few frames or none
      const btn = $('pqVideo'), t0 = bg.t0; recording = true; cancelAnimationFrame(raf); btn.disabled = true; btn.textContent = 'Making video'; let out = null
      try { await loadFont(S.font); out = await (await import('/assets/videofix.js?v=1')).build($('pqCv'), { fps: 30, secs: Math.min(15, Math.max(3, bg.dur)), draw: (i) => render($('pqCv'), PREVIEW_K, t0 + i * 1000 / 30), say: (k) => { btn.textContent = `Making video ${Math.round(k * 100)}%` } }) } catch (e) { console.error('[dzz pnl] gif video', e) }
      recording = false; btn.disabled = false; btn.textContent = 'Download video'; loop()
      if (out) return dl(out, fileName('mp4'))
    }
    const audio = bg.kind === 'video' && S.sound && !bg.el.muted && wire(bg.el) ? recDest.stream.getAudioTracks()[0] : null
    const type = (audio ? ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'] : ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']).find((t) => window.MediaRecorder?.isTypeSupported(t))
    if (!type) return toast('This browser can\'t record video. Try Chrome.')
    const cv = $('pqCv'), secs = Math.min(15, Math.max(3, isFinite(bg.dur) ? bg.dur : 6)), stream = cv.captureStream(0), track = stream.getVideoTracks()[0]
    if (audio) stream.addTrack(audio)
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6, audioBitsPerSecond: 192e3 }), parts = [], btn = $('pqVideo')
    const fixer = import('/assets/videofix.js?v=1'); fixer.catch(() => {})
    recording = true; cancelAnimationFrame(raf); btn.disabled = true
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
    const done = new Promise((ok) => (rec.onstop = ok))
    if (bg.kind === 'video') { bg.el.currentTime = 0; await bg.el.play().catch(() => {}) } else bg.t0 = performance.now()
    rec.start(250)
    // frames on a fixed 30 fps clock (requestFrame), not on animation frames, which browsers throttle
    const t0 = performance.now(), clock = setInterval(() => { render(cv, PREVIEW_K); track.requestFrame?.(); btn.textContent = `Making video ${Math.max(1, Math.ceil(secs - (performance.now() - t0) / 1000))}s` }, 1000 / 30)
    await new Promise((r) => setTimeout(r, secs * 1000)); clearInterval(clock); rec.stop(); await done
    recording = false; btn.disabled = false; btn.textContent = 'Download video'; loop()
    let out = new Blob(parts, { type: type.split(';')[0] })   // the browser writes no true length into a recording: put it in
    try { out = await (await fixer).fix(out, secs) } catch (e) { console.error('[dzz pnl] video length', e) }
    if (!out.size) return toast('The video came out empty. Try again, or use Download for a picture.')
    dl(out, fileName(type.startsWith('video/mp4') ? 'mp4' : 'webm'))
  }

  // ---------------------------------------------------------------- the sheet
  const CSS = `
#pqBack { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 16px; background: rgba(0,0,0,.66); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); animation: pqf .18s ease-out; }
#pqBack[hidden] { display: none; } @keyframes pqf { from { opacity: 0 } } @keyframes pqu { from { opacity: .4; transform: translateY(10px) scale(.985) } }
#pqBack .pq-sheet { width: min(980px, 100%); max-height: calc(100vh - 32px); overflow: auto; background: #0a0a0a; border: 1px solid rgba(255,255,255,.08); border-radius: 16px; box-shadow: 0 50px 120px -40px #000, inset 0 1px 0 rgba(255,255,255,.04); animation: pqu .26s cubic-bezier(.2,.8,.2,1); color: #ededed; font-family: Geist, Inter, system-ui, sans-serif; }
#pqBack .pq-head { display: flex; align-items: flex-start; justify-content: space-between; padding: 18px 20px 4px; }
#pqBack .pq-head h3 { margin: 0; font: 600 15px Geist, system-ui; letter-spacing: -.01em; color: #fafafa; }
#pqBack .pq-head p { margin: 3px 0 0; font: 400 12px Geist, system-ui; color: #7a7a7a; }
#pqBack .pq-x { all: unset; cursor: pointer; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; color: #8a8a8a; transition: background .15s, color .15s; }
#pqBack .pq-x:hover { background: #1a1a1a; color: #fff; } #pqBack .pq-x svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
#pqBack .pq-body { display: grid; grid-template-columns: minmax(0, 1fr) 268px; gap: 18px; padding: 14px 20px 16px; align-items: start; }
#pqBack .pq-stage { position: relative; border-radius: 10px; overflow: hidden; aspect-ratio: 16 / 9; background: #000; box-shadow: 0 0 0 1px rgba(255,255,255,.07), 0 30px 60px -30px #000; }
#pqBack .pq-stage canvas { display: block; width: 100%; height: 100%; }
#pqBack .pq-snd { all: unset; position: absolute; right: 12px; bottom: 12px; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: rgba(0,0,0,.55); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); color: #fff; cursor: pointer; box-shadow: 0 0 0 1px rgba(255,255,255,.16); transition: background .15s; }
#pqBack .pq-snd[hidden] { display: none; } #pqBack .pq-snd:hover { background: rgba(0,0,0,.75); } #pqBack .pq-snd.off { color: #b8b8b8; }
#pqBack .pq-snd svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
#pqBack .pq-stage.drop::after { content: 'Drop to use it as the background'; position: absolute; inset: 10px; display: grid; place-items: center; border: 1.5px dashed rgba(255,255,255,.45); border-radius: 8px; background: rgba(0,0,0,.6); color: #fff; font: 500 13px Geist, system-ui; }
#pqBack .pq-strip { display: flex; justify-content: space-between; gap: 10px; margin-top: 12px; flex-wrap: wrap; }
#pqBack .pq-chips { position: relative; display: inline-flex; padding: 3px; border-radius: 9px; background: #121212; border: 1px solid rgba(255,255,255,.07); }
#pqBack .pq-chips button { position: relative; z-index: 1; border: 0; background: none; color: #8a8a8a; font: 500 12px Geist, system-ui; padding: 6px 12px; border-radius: 6px; cursor: pointer; transition: color .15s; }
#pqBack .pq-chips button:hover { color: #d6d6d6; } #pqBack .pq-chips button.on { color: #0a0a0a; }
#pqBack .pq-chips .thumb { position: absolute; z-index: 0; top: 3px; bottom: 3px; left: 3px; width: 0; border-radius: 6px; background: #f2f2f2; transition: left .25s cubic-bezier(.2,.8,.2,1), width .25s cubic-bezier(.2,.8,.2,1); }
#pqBack [hidden] { display: none !important; }
#pqBack .pq-l { display: flex; gap: 8px; flex-wrap: wrap; position: relative; }
#pqBack .pq-cb { display: inline-flex; align-items: center; gap: 8px; height: 36px; box-sizing: border-box; padding: 0 12px 0 6px; border-radius: 9px; background: #121212; border: 1px solid rgba(255,255,255,.07); color: #ededed; font: 500 12.5px Geist, system-ui; cursor: pointer; max-width: 230px; } #pqBack .pq-cb:hover { border-color: rgba(255,255,255,.18); }
#pqBack .pq-cb span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } #pqBack .pq-cb > svg { width: 12px; height: 12px; flex: none; fill: none; stroke: #8a8a8a; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
#pqBack .pq-pic { width: 24px; height: 24px; border-radius: 6px; object-fit: cover; flex: none; background: #232323; display: inline-grid; place-items: center; font: 600 11px Geist, system-ui; color: #bdbdbd; }
#pqBack .pq-pop { position: absolute; z-index: 5; left: 0; bottom: calc(100% + 8px); width: min(320px, 82vw); background: #111; border: 1px solid rgba(255,255,255,.1); border-radius: 12px; box-shadow: 0 30px 70px -20px #000; padding: 8px; }
#pqBack .pq-pop input { width: 100%; box-sizing: border-box; height: 34px; padding: 0 11px; border-radius: 8px; border: 1px solid rgba(255,255,255,.08); background: #0a0a0a; color: #ededed; font: 400 13px Geist, system-ui; outline: 0; } #pqBack .pq-pop input:focus { border-color: rgba(255,255,255,.28); }
#pqBack .pq-cl { max-height: 250px; overflow: auto; margin-top: 6px; display: grid; gap: 1px; }
#pqBack .pq-cl button { all: unset; box-sizing: border-box; width: 100%; display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 7px 8px; border-radius: 8px; cursor: pointer; font: 500 13px Geist, system-ui; color: #ededed; } #pqBack .pq-cl button:hover, #pqBack .pq-cl button:focus-visible, #pqBack .pq-cl button.on { background: #1c1c1c; }
#pqBack .pq-cl b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } #pqBack .pq-cl small { font: 400 11.5px Geist, system-ui; color: #7a7a7a; } #pqBack .pq-cl p { margin: 0; padding: 14px 8px; font: 400 12.5px Geist, system-ui; color: #7a7a7a; }
#pqBack .pq-note { margin: 12px 0 0; font: 400 12px/1.5 Geist, system-ui; color: #8a8a8a; max-width: 64ch; }
#pqBack .pq-side { display: grid; gap: 18px; }
#pqBack .pq-fitrow { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 10px; } #pqBack .pq-fitrow em { font: 400 12px Geist, system-ui; font-style: normal; color: #8a8a8a; }
#pqBack .pq-f > span { display: block; margin-bottom: 8px; font: 500 10.5px Geist, system-ui; letter-spacing: .09em; text-transform: uppercase; color: #6a6a6a; }
#pqBack .pq-bgs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
#pqBack .pq-bg { position: relative; padding: 0; border: 0; border-radius: 7px; overflow: hidden; aspect-ratio: 16 / 10; background: #151515; cursor: pointer; box-shadow: 0 0 0 1px rgba(255,255,255,.06); transition: box-shadow .15s, transform .15s; }
#pqBack .pq-bg:hover { box-shadow: 0 0 0 1px rgba(255,255,255,.28); transform: translateY(-1px); }
#pqBack .pq-bg.on { box-shadow: 0 0 0 2px #f2f2f2; }
#pqBack .pq-bg img, #pqBack .pq-plain { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
#pqBack .pq-plain.ink { background: #0a0a0a linear-gradient(90deg, rgba(255,255,255,.06) 1px, transparent 1px) 0 0 / 8px 8px; }
#pqBack .pq-plain.glow { background: radial-gradient(circle at 92% 5%, rgba(153,69,255,.55), transparent 60%), radial-gradient(circle at 72% 105%, rgba(20,241,149,.4), transparent 60%), #0a0a0a; }
#pqBack .pq-bg em { position: absolute; left: 5px; bottom: 5px; width: 0; height: 0; border-left: 6px solid #fff; border-top: 4px solid transparent; border-bottom: 4px solid transparent; filter: drop-shadow(0 1px 2px #000); }
#pqBack .pq-bg i { position: absolute; right: 3px; top: 3px; width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; font: 500 12px/1 Geist, system-ui; font-style: normal; color: #fff; background: rgba(0,0,0,.7); opacity: 0; transition: opacity .15s; }
#pqBack .pq-bg:hover i { opacity: 1; }
#pqBack .pq-up { display: grid; place-items: center; align-content: center; gap: 3px; background: transparent; box-shadow: inset 0 0 0 1px rgba(255,255,255,.16); color: #bdbdbd; }
#pqBack .pq-up { outline: 1px dashed rgba(255,255,255,.2); outline-offset: -4px; box-shadow: none; }
#pqBack .pq-up:hover { color: #fff; background: #141414; } #pqBack .pq-up svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
#pqBack .pq-up span { font: 500 10.5px Geist, system-ui; }
#pqBack .pq-up.busy { pointer-events: none; } #pqBack .pq-up.busy svg { animation: pqspin .9s linear infinite; } @keyframes pqspin { to { transform: rotate(360deg) } }
#pqBack .pq-dots { display: flex; gap: 14px; margin-bottom: 8px; }
#pqBack .pq-dots label { display: inline-flex; align-items: center; gap: 7px; font: 500 12px Geist, system-ui; color: #a8a8a8; cursor: pointer; position: relative; }
#pqBack .pq-dots input { position: absolute; opacity: 0; width: 18px; height: 18px; cursor: pointer; }
#pqBack .pq-dots i { width: 18px; height: 18px; border-radius: 50%; box-shadow: 0 0 0 1px rgba(255,255,255,.2), inset 0 0 0 2px #0a0a0a; pointer-events: none; }
#pqBack .pq-fonts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; margin: 2px 0 10px; }
#pqBack .pq-fonts button { height: 30px; padding: 0 2px; border-radius: 7px; border: 1px solid rgba(255,255,255,.07); background: #121212; color: #9a9a9a; font-size: 11.5px; font-weight: 500; white-space: nowrap; cursor: pointer; transition: color .15s, border-color .15s; }
#pqBack .pq-fonts button:hover { color: #ededed; border-color: rgba(255,255,255,.18); } #pqBack .pq-fonts button.on { color: #fff; border-color: #f2f2f2; }
#pqBack .pq-num { margin: 0 0 9px; }
#pqBack .pq-sw { display: flex; align-items: center; justify-content: space-between; padding: 7px 0; font: 500 12.5px Geist, system-ui; color: #c4c4c4; cursor: pointer; border-top: 1px solid rgba(255,255,255,.05); }
#pqBack .pq-sw input { display: none; }
#pqBack .pq-sw i { width: 30px; height: 18px; border-radius: 999px; background: #262626; position: relative; transition: background .2s; flex: none; }
#pqBack .pq-sw i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #8a8a8a; transition: transform .2s cubic-bezier(.2,.8,.2,1), background .2s; }
#pqBack .pq-sw input:checked + i { background: #f2f2f2; } #pqBack .pq-sw input:checked + i::after { transform: translateX(12px); background: #0a0a0a; }
#pqBack .pq-sl { display: grid; grid-template-columns: 56px 1fr; align-items: center; gap: 10px; padding: 7px 0; font: 500 12.5px Geist, system-ui; color: #c4c4c4; border-top: 1px solid rgba(255,255,255,.05); }
#pqBack .pq-sl input { -webkit-appearance: none; appearance: none; width: 100%; height: 3px; border-radius: 3px; background: #2a2a2a; outline: 0; }
#pqBack .pq-sl input::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: #f2f2f2; cursor: pointer; box-shadow: 0 0 0 4px rgba(255,255,255,.06); }
#pqBack .pq-sl input::-moz-range-thumb { width: 14px; height: 14px; border: 0; border-radius: 50%; background: #f2f2f2; cursor: pointer; }
#pqBack .pq-reset { all: unset; cursor: pointer; margin-top: 4px; font: 500 11.5px Geist, system-ui; color: #6a6a6a; } #pqBack .pq-reset:hover { color: #fff; }
#pqBack .pq-foot { display: flex; align-items: center; gap: 8px; padding: 14px 20px; border-top: 1px solid rgba(255,255,255,.06); }
#pqBack .pq-hint { margin-right: auto; font: 400 12px Geist, system-ui; color: #5f5f5f; } #pqBack .pq-hint.say { color: #f0f5f5; font-weight: 500; }
#pqBack .pq-b { height: 34px; padding: 0 16px; border-radius: 9px; border: 1px solid rgba(255,255,255,.1); background: #141414; color: #ededed; font: 500 13px Geist, system-ui; cursor: pointer; transition: background .15s, border-color .15s, transform .1s; }
#pqBack .pq-b:hover { background: #1c1c1c; border-color: rgba(255,255,255,.18); } #pqBack .pq-b:active { transform: translateY(1px); } #pqBack .pq-b:disabled { opacity: .5; cursor: default; }
#pqBack .pq-b.pri { background: #f2f2f2; border-color: #f2f2f2; color: #0a0a0a; font-weight: 600; } #pqBack .pq-b.pri:hover { background: #fff; }
@media (max-width: 820px) { #pqBack .pq-body { grid-template-columns: 1fr; } #pqBack { place-items: start center; } }`
  function build() {
    if (built) return; built = true
    if (!document.getElementById('pqCss')) { const st = document.createElement('style'); st.id = 'pqCss'; st.textContent = CSS; document.head.appendChild(st) }
    const el = document.createElement('div'); el.className = 'pq-back'; el.id = 'pqBack'; el.hidden = true
    el.innerHTML = `<div class="pq-sheet" role="dialog" aria-label="Share your PnL">
      <div class="pq-head"><div><h3>Share your PnL</h3><p id="pqSub">Fees collected minus launch costs · every wallet on your account</p></div><button type="button" class="pq-x" id="pqClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="pq-body">
        <div class="pq-left">
          <div class="pq-stage"><canvas id="pqCv" width="${W * PREVIEW_K}" height="${H * PREVIEW_K}"></canvas><button type="button" class="pq-snd" id="pqSnd" hidden aria-label="Sound"></button></div>
          <div class="pq-strip">
            <div class="pq-l"><div class="seg pq-chips" id="pqMode"><span class="thumb"></span><button data-v="time">Period</button><button data-v="coin">Coin</button></div>
            <button type="button" class="pq-cb" id="pqCoin" aria-haspopup="listbox" aria-expanded="false" hidden></button>
            <div class="pq-pop" id="pqPop" hidden><input id="pqFind" placeholder="Search your coins" aria-label="Search your coins" spellcheck="false" autocomplete="off"><div class="pq-cl" id="pqList"></div></div>
            <div class="seg pq-chips" id="pqPeriod"><span class="thumb"></span><button data-v="day" id="pqDay" hidden>Day</button><button data-v="1d">1D</button><button data-v="7d">7D</button><button data-v="30d">30D</button><button data-v="month" id="pqMonth">Month</button><button data-v="all">All</button></div></div>
            <div class="seg pq-chips" id="pqUnit"><span class="thumb"></span><button data-v="SOL">SOL</button><button data-v="USD">USD</button></div>
          </div>
          <p class="pq-note" id="pqNote" hidden></p>
        </div>
        <div class="pq-side">
          <div class="pq-f"><span>Background</span><div class="pq-bgs" id="pqBgs"></div>
            <div class="pq-fitrow"><em>Your picture</em><div class="seg pq-chips" id="pqFit"><span class="thumb"></span><button data-v="fill">Fill</button><button data-v="fit">Fit</button><button data-v="stretch">Stretch</button></div></div>
            <input type="file" id="pqFile" accept="image/*,video/*,.heic,.heif,.tif,.tiff,.mov,.mkv,.avi,.wmv,.m4v" hidden></div>
          <div class="pq-f"><span>Style</span>
            <div class="pq-dots"><label title="Text"><input type="color" id="pq_text"><i></i>Text</label><label title="Profit"><input type="color" id="pq_up"><i></i>Profit</label><label title="Loss"><input type="color" id="pq_down"><i></i>Loss</label></div>
            <div class="pq-fonts" id="pqFont" role="group" aria-label="Font">${Object.entries(FONTS).map(([id, f]) => `<button type="button" data-v="${id}" style="font-family:'${f[0]}',Geist,sans-serif">${f[0]}</button>`).join('')}</div>
            <div class="pq-fitrow pq-num"><em>Numbers</em><div class="seg pq-chips" id="pqNum"><span class="thumb"></span><button data-v="full">Full</button><button data-v="round">Rounded</button><button data-v="short">Short</button></div></div>
            <label class="pq-sw" id="pqTitleRow">“Net PnL” text<input type="checkbox" id="pq_title"><i></i></label>
            <label class="pq-sw">Bold figures<input type="checkbox" id="pq_bold"><i></i></label>
            <label class="pq-sw">Number in a box<input type="checkbox" id="pq_box"><i></i></label>
            <label class="pq-sw">Your name and picture<input type="checkbox" id="pq_name"><i></i></label>
            <label class="pq-sl"><span>Darken</span><input type="range" id="pq_dim" min="0" max=".85" step=".01"></label>
            <label class="pq-sl"><span>Blur</span><input type="range" id="pq_blur" min="0" max="24" step="1"></label>
            <button type="button" class="pq-reset" id="pqReset">Reset style</button>
          </div>
        </div>
      </div>
      <div class="pq-foot"><span class="pq-hint" id="pqHint">Drop or paste a picture anywhere here</span><button type="button" class="pq-b" id="pqCopy">Copy</button><button type="button" class="pq-b" id="pqVideo" hidden>Download video</button><button type="button" class="pq-b pri" id="pqPng">Download</button></div>
    </div>`
    document.body.appendChild(el)
    const seg = (id, cur, on) => {
      const s = $(id), th = s.querySelector('.thumb'), place = () => { const b = s.querySelector('button.on'); if (b && b.offsetWidth) { th.style.left = b.offsetLeft + 'px'; th.style.width = b.offsetWidth + 'px' } }
      s.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === cur))
      s.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.classList.contains('on')) return; s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); place(); on(b.dataset.v) }
      return place
    }
    const places = [seg('pqMode', mode, (v) => setMode(v)), seg('pqPeriod', period, (v) => { period = v; if (v !== 'day') { S.period = v; save() } redraw() }), seg('pqUnit', S.unit, (v) => { S.unit = v; save(); redraw() }), seg('pqFit', S.fit, (v) => { S.fit = v; save(); redraw() }), seg('pqNum', S.num, (v) => { S.num = v; save(); redraw() })]
    const paintFont = () => $('pqFont').querySelectorAll('button').forEach((b) => { b.classList.toggle('on', b.dataset.v === S.font); b.setAttribute('aria-pressed', b.dataset.v === S.font) }); paintFont()
    $('pqFont').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; S.font = b.dataset.v; save(); paintFont(); await loadFont(S.font); redraw() }
    build.place = () => places.forEach((p) => p())
    const dot = (k) => { const i = $('pq_' + k); if (i?.nextElementSibling) i.nextElementSibling.style.background = i.value }
    for (const k of ['text', 'up', 'down']) { const i = $('pq_' + k); i.value = S[k]; dot(k); i.oninput = () => { S[k] = i.value; dot(k); save(); redraw() } }
    for (const k of ['title', 'bold', 'box', 'name']) { const i = $('pq_' + k); i.checked = !!S[k]; i.onchange = () => { S[k] = i.checked; save(); redraw() } }
    for (const k of ['dim', 'blur']) { const i = $('pq_' + k); i.value = S[k]; i.oninput = () => { S[k] = +i.value; save(); redraw() } }
    const pop = (on) => { $('pqPop').hidden = !on; $('pqCoin').setAttribute('aria-expanded', !!on); if (on) { $('pqFind').value = ''; listCoins(); $('pqFind').focus() } }
    $('pqCoin').onclick = () => pop($('pqPop').hidden); $('pqFind').oninput = listCoins
    $('pqFind').onkeydown = (e) => { if (e.key === 'Enter') $('pqList').querySelector('button')?.click(); else if (e.key === 'Escape') { e.stopPropagation(); pop(false); $('pqCoin').focus() } }
    $('pqList').onclick = (e) => { const b = e.target.closest('[data-m]'); if (!b) return; pop(false); setCoin(coins().find((c) => c.mint === b.dataset.m)) }
    el.addEventListener('mousedown', (e) => { if (!$('pqPop').hidden && !e.target.closest('#pqPop, #pqCoin')) pop(false) })
    $('pqReset').onclick = () => { for (const k of ['text', 'up', 'down', 'title', 'font', 'num', 'bold', 'box', 'name', 'dim', 'blur']) S[k] = DEF[k]; save(); paintFont(); $('pqNum').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.num)); build.place(); for (const k of ['text', 'up', 'down']) { $('pq_' + k).value = S[k]; $('pq_' + k).nextElementSibling.style.background = S[k] } for (const k of ['title', 'bold', 'box', 'name']) $('pq_' + k).checked = S[k]; for (const k of ['dim', 'blur']) $('pq_' + k).value = S[k]; redraw() }
    $('pqBgs').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-del]'); if (del) { e.preventDefault(); e.stopPropagation(); session = session.filter((x) => x.id !== del.dataset.del); await idb('del', del.dataset.del).catch(() => {}); await loadUploads(); if (S.bg === del.dataset.del) setBg('pit'); else drawBgs(); return }
      if (e.target.closest('[data-up]')) return $('pqFile').click()
      const b = e.target.closest('[data-bg]'); if (b) setBg(b.dataset.bg)
    })
    $('pqFile').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; upload(f) })
    const stage = el.querySelector('.pq-stage'), sheet = el.querySelector('.pq-sheet')
    sheet.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drop') }); sheet.addEventListener('dragleave', (e) => { if (!sheet.contains(e.relatedTarget)) stage.classList.remove('drop') })
    sheet.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('drop'); upload(e.dataTransfer.files[0]) })
    document.addEventListener('paste', (e) => { if (el.hidden) return; const f = [...(e.clipboardData?.files || [])].find((x) => /^(image|video)\//.test(x.type)); if (!f || (e.target.closest?.('input, textarea') && e.clipboardData.getData('text/plain').trim())) return; e.preventDefault(); upload(f) })
    $('pqSnd').onclick = async () => {
      const v = bg?.kind === 'video' ? bg.el : null; if (!v) return
      if (v.muted || !S.sound) { S.sound = true; save(); await withSound(v) } else { S.sound = false; save(); if (gain) gain.gain.value = 0 }
      paintSnd()
    }
    $('pqPng').onclick = png; $('pqCopy').onclick = copy; $('pqVideo').onclick = video
    const close = () => { if (recording) return; el.hidden = true; document.body.classList.remove('pc-on'); cancelAnimationFrame(raf); if (bg?.el?.pause) bg.el.pause() }
    $('pqClose').onclick = close; el.addEventListener('mousedown', (e) => { if (e.target === el) close() })
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) close() })
    addEventListener('resize', () => !el.hidden && build.place())
  }
  let coinPic = null
  const picOf = (c) => (c.image ? `<img class="pq-pic" src="${esc(c.image)}" alt="" loading="lazy">` : `<span class="pq-pic">${esc((c.symbol || '?')[0])}</span>`)
  function listCoins() {
    const w = $('pqFind').value.trim().toLowerCase(), l = coins().filter((c) => !w || (c.symbol + ' ' + c.name + ' ' + c.mint).toLowerCase().includes(w))
    $('pqList').innerHTML = l.length ? l.map((c) => { const t = c.at && new Date(c.at); return `<button type="button" data-m="${esc(c.mint)}" class="${coin?.mint === c.mint ? 'on' : ''}">${picOf(c)}<b>$${esc(c.symbol)}</b><small>${t ? `${t.getDate()} ${MON[t.getMonth()]}` : ''}</small></button>` }).join('') : `<p>${coins().length ? 'No coin of yours matches that.' : 'Your launched coins show here.'}</p>`
  }
  function setCoin(c) {
    if (!c) return; coin = c
    if (c.image && coinPic?.mint !== c.mint) loadImg(c.image).then((img) => { if (coin === c) { coinPic = { mint: c.mint, img }; redraw() } })
    readCoin(c); paintCoin()
  }
  function setMode(v) { mode = v; if (v === 'coin' && !coin) setCoin(coins()[0]); paintCoin(); if (v === 'coin' && coin) readCoin(coin) }
  function paintCoin() {
    if (!built) return
    const on = mode === 'coin', e = coin && CO.get(coin.mint), r = e?.state === 'ok' ? e.r : null
    $('pqMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === mode))
    $('pqTitleRow').hidden = on; $('pqPeriod').hidden = on; $('pqCoin').hidden = !on; if (!on) $('pqPop').hidden = true
    $('pqCoin').innerHTML = (coin ? picOf(coin) + `<span>$${esc(coin.symbol)}</span>` : '<span>Pick a coin</span>') + '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>'
    $('pqSub').textContent = on ? 'What you made on one coin: buy tasks plus creator fees, after costs' : 'Fees collected minus launch costs · every wallet on your account'
    const n = []
    if (on && !coin) n.push('Launch a coin first, then its card shows here.')
    if (on && e?.state === 'err') n.push('Its trades could not be read just now. Pick the coin again to retry.')
    if (on && r) {
      n.push(`${r.taskWallets ? `Buy tasks: ${r.taskWallets} wallet${r.taskWallets === 1 ? '' : 's'}, what they sold for minus what they paid. ` : 'No buy task wallet of yours traded this coin. '}The total also takes off the launch cost. A wallet you removed from dzz is not counted.`)
      if (r.feesOff === 'shared') n.push('pump.fun pays the fees of every coin on that dev wallet into one pot, so this coin’s fees are not counted.')
      if (r.feesOff === 'price') n.push('This coin’s fees have no SOL price yet, so they are not counted.')
      if (r.approx) n.push(`${r.approx} older transaction${r.approx === 1 ? ' uses' : 's use'} the trade’s value without network fees.`)
      if (coin.private) n.push('This was a private launch: posting the card links the coin to you.')
    }
    $('pqNote').textContent = n.join(' '); $('pqNote').hidden = !n.length
    const wait = on && !r; for (const id of ['pqPng', 'pqCopy', 'pqVideo']) $(id).disabled = wait
    requestAnimationFrame(build.place); redraw()
  }
  async function open(o = {}) {
    build()
    if (o.coin) { mode = 'coin'; const c = coins().find((x) => x.mint === o.coin); if (c) setCoin(c) } else mode = 'time'
    // from a calendar day: that day's card; from the button: the period you last chose
    if (o.day) { dayKey = o.day; period = 'day' } else period = S.period
    const dk = $('pqDay'); dk.hidden = !dayKey; if (dayKey) { const [, mm, dd] = dayKey.split('-').map(Number); dk.textContent = `${dd} ${MON[mm - 1]}` }
    $('pqPeriod').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === period))
    const m = window.DzzDash?.month(); $('pqMonth').textContent = m ? MON[m.getMonth()] : 'Month'
    $('pqBack').hidden = false; document.body.classList.add('pc-on'); requestAnimationFrame(build.place); paintCoin()
    try { me = await window.DzzAuth?.me?.() } catch {}
    if (me?.avatar && !avatar) avatar = await loadImg(me.avatar)
    banner = me?.banner && /^https?:/.test(me.banner) ? await loadImg(me.banner) : null
    await Promise.all(['500 128px Geist', '600 25px Geist', '500 13px "Geist Mono"'].map((f) => document.fonts.load(f))).catch(() => {})
    loadFont(S.font).then(redraw)
    await loadUploads()
    if (!bg || (S.bg === 'banner' && !banner)) await setBg(S.bg === 'banner' && !banner ? 'pit' : S.bg)
    else { drawBgs(); if (bg.kind === 'video') withSound(bg.el); loop() }
    build.place()
  }
  document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-pnlcoin]'); if (b) return open({ coin: b.dataset.pnlcoin }); if (e.target.closest?.('#pnlShare')) open() })   // the button on the PnL calendar
  return { open, redraw: () => { if (built && !$('pqBack').hidden) redraw() } }
})()
