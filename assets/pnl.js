// PnL card studio (#pnl): one coin's result (invested, sold, position, PnL) or a period's realized PnL, read from Solana by
// /api/pnl for the wallets on your account and in this browser, drawn on a 1200 x 675 card. Backgrounds: archive presets,
// two drawn ones, or your own picture, GIF or video (kept in this browser, IndexedDB). Animated backgrounds export as video.
window.DzzPnl = (() => {
  const $ = (id) => document.getElementById(id), W = 1200, H = 675
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const isAddr = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s || '')
  const short = (a) => a ? a.slice(0, 4) + '…' + a.slice(-4) : ''
  const toast = (t) => (window.dzzToast ? window.dzzToast(t) : console.log(t))
  const KEY = 'dzz.pnl.v1'
  const DEF = { bg: 'pit', text: '#f4f2ee', up: '#6fdc9c', down: '#ff7a6b', bold: true, box: false, sold: true, handle: true, unit: 'SOL', dim: 0.38, blur: 0, name: '' }
  let S = { ...DEF }; try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')) } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} }
  const PRESETS = [
    { id: 'pit', label: 'The pit' }, { id: 'floor', label: 'The floor' }, { id: 'wall', label: 'Wall St' },
    { id: 'broad', label: 'Broad St' }, { id: 'tape', label: 'Ticker room' }, { id: 'night', label: '2 a.m.' },
    { id: 'ink', label: 'Ink', drawn: true }, { id: 'glow', label: 'Glow', drawn: true },
  ]

  // ---------------------------------------------------------------- state
  let mode = 'coin', mint = '', data = null, busy = false, reqId = 0, wallets = [], picked = null, me = null, avatar = null, coinImg = null
  let bg = null            // { kind: 'img' | 'video' | 'frames' | 'drawn', el, frames, dur }
  let raf = 0, recording = false
  const imgCache = new Map()
  const loadImg = (src) => imgCache.get(src) || (imgCache.set(src, new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })), imgCache.get(src))
  // the coin's picture comes through dzz's own proxy (most image hosts send no CORS headers, which would block exporting the card)
  const coinPic = (m) => '/api/caimg?ca=' + m

  // ---------------------------------------------------------------- wallets: the account's, this browser's dzz wallets, a connected Phantom
  async function gatherWallets() {
    const out = new Map()
    try { me = await window.DzzAuth?.me?.(); for (const a of me?.wallets || []) out.set(a, 'account') } catch {}
    try { for (const w of JSON.parse(localStorage.getItem('dzz-private') || 'null')?.wallets || []) if (w.publicKey) out.set(w.publicKey, out.get(w.publicKey) || (w.name || 'dzz wallet')) } catch {}
    try { const p = (window.phantom?.solana || window.solana)?.publicKey?.toString(); if (p) out.set(p, out.get(p) || 'Phantom') } catch {}
    wallets = [...out].filter(([a]) => isAddr(a)).map(([a, l]) => ({ a, l }))
    if (!picked) { try { picked = new Set(JSON.parse(localStorage.getItem(KEY + '.w') || 'null') || []) } catch { picked = new Set() } }
    for (const a of [...picked]) if (!wallets.some((w) => w.a === a)) picked.delete(a)
    if (!picked.size) wallets.slice(0, 8).forEach((w) => picked.add(w.a))
    if (me?.avatar) avatar = await loadImg(me.avatar)   // only if its host allows it (CORS); otherwise the card goes without
    drawWallets()
  }
  const chosen = () => wallets.filter((w) => picked.has(w.a)).map((w) => w.a).slice(0, 8)
  function drawWallets() {
    const el = $('pnlWallets')
    el.innerHTML = wallets.length ? wallets.map((w) => `<label class="pnl-w"><input type="checkbox" value="${w.a}" ${picked.has(w.a) ? 'checked' : ''}><code>${short(w.a)}</code><span>${esc(w.l)}</span></label>`).join('')
      : '<p class="hint">No wallets yet. Sign in with a wallet (Account) or make a dzz wallet, and its trades show here.</p>'
  }

  // ---------------------------------------------------------------- coins to pick: launched + traded
  function coinChoices() {
    const seen = new Map()
    for (const c of window.dzzAccountCoins || []) seen.set(c.mint, { mint: c.mint, symbol: c.symbol, name: c.name, image: c.image })
    for (const c of window.dzzLocalHist || []) if (!seen.has(c.mint)) seen.set(c.mint, { mint: c.mint, symbol: c.symbol, name: c.name, image: c.image })
    for (const c of traded) if (!seen.has(c.mint)) seen.set(c.mint, c)
    return [...seen.values()].filter((c) => isAddr(c.mint)).slice(0, 30)
  }
  let traded = []
  function drawCoins() {
    const list = coinChoices()
    $('pnlCoins').innerHTML = list.length ? list.map((c) => `<button type="button" class="pnl-c${c.mint === mint ? ' on' : ''}" data-m="${c.mint}">${c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy">` : '<i></i>'}<b>$${esc(c.symbol || short(c.mint))}</b></button>`).join('')
      : '<p class="hint">Your launches and the coins you traded show here. Or paste any CA above.</p>'
  }

  // ---------------------------------------------------------------- reading
  async function read() {
    const ws = chosen(), my = ++reqId
    if (!ws.length) { data = null; note('Pick a wallet.'); draw(); return }
    if (mode === 'coin' && !isAddr(mint)) { data = null; note('Paste a coin\'s CA or pick one of yours.'); draw(); return }
    busy = true; $('pnlLoad').hidden = false; note(mode === 'coin' ? 'Reading your trades of this coin from Solana…' : 'Reading your wallets\' history from Solana…')
    const url = '/api/pnl?wallets=' + ws.join(',') + (mode === 'coin' ? '&mint=' + mint : '&days=' + { '1d': 1, '7d': 7, '30d': 30, max: 0 }[mode])
    for (let round = 0; round < 12; round++) {
      let j; try { j = await (await fetch(url)).json() } catch (e) { j = { error: 'network' } }
      if (my !== reqId) return
      if (j.error) { busy = false; $('pnlLoad').hidden = true; note('Could not read it: ' + j.error); return }
      data = j
      if (j.kind === 'coin') coinImg = await loadImg(coinPic(j.mint))
      if (j.kind === 'period') { traded = j.coins.map((c) => ({ mint: c.mint })); fillTraded(j) }
      draw(); explain()
      if (!(j.kind === 'period' && j.reading)) break
      note(`Reading further back… ${j.read.toLocaleString()} transactions so far.`)
    }
    busy = false; $('pnlLoad').hidden = true; explain()
  }
  // names and pictures of the period's coins (for the picker), from Jupiter
  async function fillTraded(j) {
    const ids = j.coins.map((c) => c.mint).filter((m) => !coinChoices().some((x) => x.mint === m && x.symbol)).slice(0, 30)
    if (ids.length) try {
      const r = await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + ids.join(','))).json()
      for (const t of r || []) { const c = traded.find((x) => x.mint === t.id); if (c) Object.assign(c, { symbol: t.symbol, name: t.name, image: t.icon }) }
    } catch {}
    drawCoins()
  }
  function explain() {
    if (!data) return
    if (data.kind === 'coin') {
      const n = data.buys + data.sells
      note(n ? `${n} trade${n === 1 ? '' : 's'} from ${chosen().length} wallet${chosen().length === 1 ? '' : 's'}: ${data.buys} buy${data.buys === 1 ? '' : 's'}, ${data.sells} sell${data.sells === 1 ? '' : 's'}. Position is what you still hold of what you bought, at today's price. Fees and tips are counted.${data.free ? ' Tokens that came in without a buy (sent from another wallet) are left out.' : ''}${data.partial ? ' Some transactions could not be read: try again for the full figure.' : ''}`
        : 'No buys or sells of this coin from these wallets.')
    } else {
      const from = new Date(data.from).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
      note(`${data.coinCount} coin${data.coinCount === 1 ? '' : 's'} traded, ${data.buys + data.sells} trades. Realized: what selling paid back minus what those tokens cost (average cost). History read back to ${from}${data.reading ? ' so far' : ''}.${data.leftOut ? ' Sales of tokens that came in without a buy are left out.' : ''}`)
    }
  }
  const note = (t) => { $('pnlNote').textContent = t }

  // ---------------------------------------------------------------- figures
  const big = (s) => BigInt(s || 0)
  function fig(lamports, { sign = false } = {}) {
    const sol = Number(lamports) / 1e9, usd = S.unit === 'USD' ? sol * (data?.solUsd || 0) : null, v = usd ?? sol, a = Math.abs(v)
    const sg = sign ? (v > 0 ? '+' : v < 0 ? '−' : '') : v < 0 ? '−' : ''
    if (usd != null) return sg + '$' + a.toLocaleString('en-US', { minimumFractionDigits: a >= 10000 ? 0 : 2, maximumFractionDigits: a >= 10000 ? 0 : 2 })
    const d = a >= 1000 ? 1 : a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 4 : 5
    return sg + a.toLocaleString('en-US', { minimumFractionDigits: Math.min(d, 2), maximumFractionDigits: d }) + ' SOL'
  }
  const pct = (num, den) => den > 0n ? (Number(num) / Number(den)) * 100 : null
  const pctText = (p) => p == null ? '' : (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toLocaleString('en-US', { maximumFractionDigits: Math.abs(p) >= 1000 ? 0 : Math.abs(p) >= 100 ? 1 : 2 }) + '%'

  // ---------------------------------------------------------------- backgrounds
  async function setBg(id) {
    cancelAnimationFrame(raf); if (bg?.el?.pause) bg.el.pause()
    const p = PRESETS.find((x) => x.id === id)
    if (p?.drawn) bg = { kind: 'drawn', id }
    else if (p) bg = { kind: 'img', el: await loadImg('/assets/pnl/' + id + '.jpg') }
    else {
      const rec = await idb('get', id).catch(() => null)
      if (!rec) { return setBg('pit') }
      bg = await fromBlob(rec.blob)
    }
    S.bg = id; save(); drawBgs(); loop()
  }
  async function fromBlob(blob) {
    const url = URL.createObjectURL(blob)
    if (blob.type.startsWith('video/')) {
      const v = document.createElement('video'); v.src = url; v.muted = true; v.loop = true; v.playsInline = true
      await new Promise((ok) => { v.onloadeddata = ok; v.onerror = ok }); v.play().catch(() => {})
      return { kind: 'video', el: v, dur: v.duration || 6 }
    }
    if (blob.type === 'image/gif' && 'ImageDecoder' in window) {
      try {
        const dec = new ImageDecoder({ data: await blob.arrayBuffer(), type: 'image/gif' }); await dec.tracks.ready
        const n = dec.tracks.selectedTrack.frameCount, frames = []; let t = 0
        for (let i = 0; i < Math.min(n, 400); i++) { const { image } = await dec.decode({ frameIndex: i }); const d = Math.max(20, (image.duration || 100000) / 1000); frames.push({ img: await createImageBitmap(image), t, d }); t += d; image.close() }
        if (frames.length > 1) return { kind: 'frames', frames, dur: t / 1000, t0: performance.now() }
      } catch {}
    }
    return { kind: 'img', el: await loadImg(url) }
  }
  // uploads stay in this browser (IndexedDB), the last 8
  const idb = (op, key, val) => new Promise((ok, no) => {
    const r = indexedDB.open('dzz-pnl', 1); r.onupgradeneeded = () => r.result.createObjectStore('bgs')
    r.onerror = () => no(r.error)
    r.onsuccess = () => { const tx = r.result.transaction('bgs', op === 'get' || op === 'all' ? 'readonly' : 'readwrite'), st = tx.objectStore('bgs')
      const q = op === 'get' ? st.get(key) : op === 'put' ? st.put(val, key) : op === 'del' ? st.delete(key) : st.getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) }
  })
  let uploads = []
  async function loadUploads() { try { uploads = (await idb('all')).sort((a, b) => b.at - a.at) } catch { uploads = [] } }
  async function upload(file) {
    if (!file) return
    const okType = /^(image\/(png|jpe?g|webp|gif)|video\/(mp4|webm|quicktime))$/.test(file.type)
    if (!okType) return toast('Use a PNG, JPG, WebP or GIF picture, or an MP4, WebM or MOV video.')
    if (file.size > 60e6) return toast('That file is over 60 MB.')
    const id = 'u' + Date.now().toString(36), thumb = await thumbOf(file)
    await idb('put', id, { id, at: Date.now(), blob: file, thumb, video: file.type.startsWith('video/') || file.type === 'image/gif' })
    await loadUploads(); for (const u of uploads.slice(8)) await idb('del', u.id).catch(() => {})
    await loadUploads(); setBg(id)
  }
  async function thumbOf(file) {
    const c = document.createElement('canvas'); c.width = 240; c.height = 135; const g = c.getContext('2d')
    const b = await fromBlob(file)
    if (b.kind === 'video') await new Promise((r) => { b.el.pause(); b.el.onseeked = r; b.el.currentTime = Math.min(0.5, (b.el.duration || 1) / 2); setTimeout(r, 1500) })
    cover(g, b.kind === 'frames' ? b.frames[0].img : b.el, 240, 135); if (b.el?.pause) b.el.pause()
    return c.toDataURL('image/jpeg', .7)
  }
  function drawBgs() {
    $('pnlBgs').innerHTML = PRESETS.map((p) => `<button type="button" class="pnl-bg${S.bg === p.id ? ' on' : ''}" data-bg="${p.id}" title="${p.label}">${p.drawn ? `<span class="drawn ${p.id}"></span>` : `<img src="/assets/pnl/${p.id}-t.jpg" alt="">`}<small>${p.label}</small></button>`).join('')
      + uploads.map((u) => `<button type="button" class="pnl-bg${S.bg === u.id ? ' on' : ''}" data-bg="${u.id}" title="Your upload"><img src="${u.thumb}" alt="">${u.video ? '<em>▶</em>' : ''}<small>Yours</small><i data-del="${u.id}" title="Remove">×</i></button>`).join('')
      + `<label class="pnl-bg up" title="Upload a picture, GIF or video"><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime" hidden><span>+</span><small>Upload</small><small class="lim">picture, GIF, video</small></label>`
    $('pnlVideo').hidden = !(bg && (bg.kind === 'video' || bg.kind === 'frames'))
  }

  // ---------------------------------------------------------------- drawing
  function cover(g, src, w, h) {
    if (!src) return
    const sw = src.videoWidth || src.naturalWidth || src.width, sh = src.videoHeight || src.naturalHeight || src.height; if (!sw || !sh) return
    const k = Math.max(w / sw, h / sh), dw = sw * k, dh = sh * k
    g.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh)
  }
  function frameOf(now) {
    if (!bg) return null
    if (bg.kind === 'img' || bg.kind === 'video') return bg.el
    if (bg.kind === 'frames') { const t = ((now - bg.t0) % (bg.dur * 1000)); let f = bg.frames[0]; for (const x of bg.frames) if (x.t <= t) f = x; return f.img }
    return null
  }
  const DZZ = new Path2D('M4 4h16v3.4H4z M13.6 8.6H20l-9.6 6.8H4z M4 16.6h16V20H4z')
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r) }
  function draw(now = performance.now()) {
    const cv = $('pnlCv'); if (!cv) return
    const g = cv.getContext('2d'), val = result(), tone = val.n > 0n ? S.up : val.n < 0n ? S.down : S.text
    g.save(); g.clearRect(0, 0, W, H)
    // background
    if (bg?.kind === 'drawn') {
      g.fillStyle = '#0a0b0e'; g.fillRect(0, 0, W, H)
      if (bg.id === 'glow') { const r = g.createRadialGradient(W * .82, H * .18, 0, W * .82, H * .18, W * .8); r.addColorStop(0, tone + '55'); r.addColorStop(.45, tone + '14'); r.addColorStop(1, '#0000'); g.fillStyle = r; g.fillRect(0, 0, W, H) }
      else { g.strokeStyle = '#ffffff0a'; g.lineWidth = 1; for (let x = 0; x <= W; x += 40) { g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, H); g.stroke() } for (let y = 0; y <= H; y += 40) { g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke() } }
    } else {
      g.fillStyle = '#0a0b0e'; g.fillRect(0, 0, W, H)
      if (S.blur > 0) g.filter = `blur(${S.blur}px)`
      const f = frameOf(now); if (f) { if (S.blur > 0) { g.save(); g.translate(W / 2, H / 2); g.scale(1.06, 1.06); g.translate(-W / 2, -H / 2) } cover(g, f, W, H); if (S.blur > 0) g.restore() }
      g.filter = 'none'
      g.fillStyle = `rgba(4,5,8,${S.dim})`; g.fillRect(0, 0, W, H)
      const l = g.createLinearGradient(0, 0, W * .75, 0); l.addColorStop(0, 'rgba(4,5,8,.62)'); l.addColorStop(1, 'rgba(4,5,8,0)'); g.fillStyle = l; g.fillRect(0, 0, W, H)
      const b = g.createLinearGradient(0, H * .6, 0, H); b.addColorStop(0, 'rgba(4,5,8,0)'); b.addColorStop(1, 'rgba(4,5,8,.55)'); g.fillStyle = b; g.fillRect(0, 0, W, H)
    }
    const wt = S.bold ? 700 : 500, X = 72
    g.textBaseline = 'alphabetic'; g.fillStyle = S.text
    // mark
    g.save(); g.translate(X - 4, 50); g.scale(1.5, 1.5); g.fill(DZZ); g.restore()
    g.font = `600 30px Geist, Inter, sans-serif`; g.fillText('dzz', X + 34, 79)
    g.font = '500 17px "Geist Mono", monospace'; g.textAlign = 'right'; g.globalAlpha = .72
    g.fillText(val.tag, W - X, 76); g.globalAlpha = 1; g.textAlign = 'left'
    // what it is
    let y = 186
    if (val.kind === 'coin') {
      if (coinImg) { g.save(); rr(g, X, y - 46, 56, 56, 14); g.clip(); g.drawImage(coinImg, X, y - 46, 56, 56); g.restore() }
      const tx = X + (coinImg ? 76 : 0)
      g.font = `${wt} 46px Geist, Inter, sans-serif`; g.fillText(val.title, tx, y)
      if (val.sub) { const w = g.measureText(val.title).width; g.font = '400 21px Geist, Inter, sans-serif'; g.globalAlpha = .62; g.fillText(val.sub, tx + w + 16, y - 2); g.globalAlpha = 1 }
    } else {
      g.font = `${wt} 46px Geist, Inter, sans-serif`; g.fillText(val.title, X, y)
      if (val.sub) { const w = g.measureText(val.title).width; g.font = '400 21px Geist, Inter, sans-serif'; g.globalAlpha = .62; g.fillText(val.sub, X + w + 16, y - 2); g.globalAlpha = 1 }
    }
    // the number
    y = 330
    g.font = `${wt} 118px Geist, Inter, sans-serif`; let num = val.big, nw = g.measureText(num).width
    if (nw > W - X * 2) { const k = (W - X * 2) / nw; g.font = `${wt} ${Math.floor(118 * k)}px Geist, Inter, sans-serif`; nw = g.measureText(num).width }
    if (S.box) { g.fillStyle = tone; rr(g, X - 18, y - 104, nw + 36, 128, 16); g.fill(); g.fillStyle = '#0a0b0e' } else g.fillStyle = tone
    g.fillText(num, X, y)
    if (val.pct) { g.fillStyle = tone; g.font = `${wt} 40px Geist, Inter, sans-serif`; g.fillText(val.pct, X, y + 70) }
    // stats
    g.fillStyle = S.text; y = 498
    val.stats.forEach(([k, v], i) => {
      const x = X + i * 250
      g.font = '500 16px "Geist Mono", monospace'; g.globalAlpha = .6; g.fillText(k.toUpperCase(), x, y); g.globalAlpha = 1
      g.font = `${S.bold ? 600 : 500} 30px Geist, Inter, sans-serif`; g.fillText(v, x, y + 40)
    })
    // who
    y = 612
    if (S.handle) {
      const name = S.name || me?.name || ''
      let x = X; if (avatar) { g.save(); g.beginPath(); g.arc(X + 20, y - 8, 20, 0, 7); g.clip(); g.drawImage(avatar, X, y - 28, 40, 40); g.restore(); x += 54 }
      if (name) { g.font = '500 22px Geist, Inter, sans-serif'; g.fillText((name.startsWith('@') ? '' : '@') + name, x, y) }
    }
    g.font = '500 18px "Geist Mono", monospace'; g.textAlign = 'right'; g.globalAlpha = .72; g.fillText('dzzdeploy.pages.dev', W - X, y); g.globalAlpha = 1; g.textAlign = 'left'
    if (!data) { g.fillStyle = 'rgba(4,5,8,.35)'; g.fillRect(0, 0, W, H) }
    g.restore()
  }
  function result() {
    const d = data
    if (!d) return { kind: mode === 'coin' ? 'coin' : 'period', n: 0n, title: mode === 'coin' ? '$COIN' : 'Realized PnL', sub: '', tag: '', big: S.unit === 'USD' ? '+$0.00' : '+0.000 SOL', pct: '', stats: mode === 'coin' ? [['Invested', '—'], ['Position', '—']] : [['Bought', '—'], ['Sold', '—']] }
    if (d.kind === 'coin') {
      const n = big(d.pnl), inv = big(d.invested), stats = [['Invested', fig(inv)]]
      if (S.sold) stats.push(['Sold', fig(big(d.sold))])
      stats.push(['Position', fig(big(d.value))])
      return { kind: 'coin', n, title: '$' + (d.symbol || short(d.mint)), sub: d.name && d.name.toLowerCase() !== (d.symbol || '').toLowerCase() ? d.name : '', tag: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase(), big: fig(n, { sign: true }), pct: pctText(pct(n, inv)), stats }
    }
    const n = big(d.realized), cost = big(d.sold) - n, label = { 1: '1 DAY', 7: '7 DAYS', 30: '30 DAYS', 0: 'ALL TIME' }[d.days]
    return { kind: 'period', n, title: 'Realized PnL', sub: '', tag: label + (d.wallets > 1 ? ` · ${d.wallets} WALLETS` : ''), big: fig(n, { sign: true }), pct: pctText(pct(n, cost)),
      stats: [['Bought', fig(big(d.bought))], ['Sold', fig(big(d.sold))], ['Coins', `${d.coinCount}  ·  ${d.wins}W ${d.losses}L`]] }
  }
  function loop() { cancelAnimationFrame(raf); const tick = (t) => { draw(t); if (bg && (bg.kind === 'video' || bg.kind === 'frames') && !$('pnlCv').closest('.view').hidden) raf = requestAnimationFrame(tick) }; raf = requestAnimationFrame(tick) }

  // ---------------------------------------------------------------- export
  const fileName = (ext) => `dzz-pnl-${data?.kind === 'coin' ? (data.symbol || 'coin').toLowerCase() : mode}-${new Date().toISOString().slice(0, 10)}.${ext}`
  const blobOf = () => new Promise((ok) => { draw(); $('pnlCv').toBlob(ok, 'image/png') })
  const dl = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
  async function png() { try { dl(await blobOf(), fileName('png')) } catch { toast('This background blocks export. Pick another or upload your own.') } }
  async function copy() {
    try { const b = await blobOf(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toast('Card copied. Paste it into your post.') }
    catch { toast('Copying is blocked here: use Download.') }
  }
  async function video() {
    if (recording || !bg || !(bg.kind === 'video' || bg.kind === 'frames')) return
    const types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'], type = types.find((t) => window.MediaRecorder?.isTypeSupported(t))
    if (!type) return toast('This browser cannot record video. Try Chrome.')
    const secs = Math.min(15, Math.max(3, bg.dur || 6)), stream = $('pnlCv').captureStream(0), track = stream.getVideoTracks()[0], rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 }), parts = []
    recording = true; const btn = $('pnlVideo'); btn.disabled = true
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
    const done = new Promise((ok) => (rec.onstop = ok))
    if (bg.kind === 'video') { bg.el.currentTime = 0; await bg.el.play().catch(() => {}) } else bg.t0 = performance.now()
    cancelAnimationFrame(raf); rec.start(250)
    const clock = setInterval(() => { draw(); track.requestFrame?.() }, 1000 / 30)
    const t0 = performance.now(), tick = setInterval(() => { btn.textContent = `Recording ${Math.ceil(secs - (performance.now() - t0) / 1000)}s…` }, 200)
    await new Promise((r) => setTimeout(r, secs * 1000)); clearInterval(clock); rec.stop(); await done; clearInterval(tick); loop()
    recording = false; btn.disabled = false; btn.textContent = 'Download video'
    dl(new Blob(parts, { type: type.split(';')[0] }), fileName(type.startsWith('video/mp4') ? 'mp4' : 'webm'))
  }

  // ---------------------------------------------------------------- controls
  function segInit(id, cur, onPick) {
    const el = $(id), th = el.querySelector('.thumb')
    const place = () => { const b = el.querySelector('button.on'); if (!b || !b.offsetWidth) return; th.style.left = b.offsetLeft + 'px'; th.style.width = b.offsetWidth + 'px' }
    el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === cur))
    el.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.classList.contains('on')) return; el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); place(); onPick(b.dataset.v) }
    requestAnimationFrame(place); addEventListener('resize', place); document.fonts?.ready.then(place)
    return place
  }
  let inited = false, places = []
  function init() {
    if (inited) return; inited = true
    places.push(segInit('pnlMode', mode, (v) => { mode = v; $('pnlCoinBox').hidden = v !== 'coin'; data = null; draw(); read() }))
    places.push(segInit('pnlUnit', S.unit, (v) => { S.unit = v; save(); draw() }))
    $('pnlCa').addEventListener('input', () => { const v = $('pnlCa').value.trim(); if (isAddr(v) && v !== mint) { mint = v; drawCoins(); read() } })
    $('pnlCoins').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; mint = b.dataset.m; $('pnlCa').value = mint; drawCoins(); read() })
    $('pnlWallets').addEventListener('change', (e) => { const i = e.target; if (i.checked) picked.add(i.value); else picked.delete(i.value); try { localStorage.setItem(KEY + '.w', JSON.stringify([...picked])) } catch {} ; read() })
    $('pnlBgs').addEventListener('click', async (e) => {
      const del = e.target.closest('[data-del]'); if (del) { e.preventDefault(); e.stopPropagation(); await idb('del', del.dataset.del).catch(() => {}); await loadUploads(); if (S.bg === del.dataset.del) setBg('pit'); else drawBgs(); return }
      const b = e.target.closest('[data-bg]'); if (b) setBg(b.dataset.bg)
    })
    $('pnlBgs').addEventListener('change', (e) => { if (e.target.type === 'file') upload(e.target.files[0]) })
    const stage = $('pnlStage')
    stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drop') }); stage.addEventListener('dragleave', () => stage.classList.remove('drop'))
    stage.addEventListener('drop', (e) => { e.preventDefault(); stage.classList.remove('drop'); upload(e.dataTransfer.files[0]) })
    // customize
    for (const k of ['text', 'up', 'down']) { const i = $('pnlC_' + k); i.value = S[k]; i.oninput = () => { S[k] = i.value; save(); draw() } }
    for (const k of ['bold', 'box', 'sold', 'handle']) { const i = $('pnlT_' + k); i.checked = !!S[k]; i.onchange = () => { S[k] = i.checked; save(); draw() } }
    for (const k of ['dim', 'blur']) { const i = $('pnlR_' + k); i.value = S[k]; i.oninput = () => { S[k] = +i.value; save(); draw() } }
    $('pnlName').value = S.name; $('pnlName').oninput = () => { S.name = $('pnlName').value.trim().slice(0, 24); save(); draw() }
    $('pnlReset').onclick = () => { Object.assign(S, { text: DEF.text, up: DEF.up, down: DEF.down, bold: DEF.bold, box: DEF.box, dim: DEF.dim, blur: DEF.blur }); save(); for (const k of ['text', 'up', 'down']) $('pnlC_' + k).value = S[k]; for (const k of ['bold', 'box']) $('pnlT_' + k).checked = S[k]; for (const k of ['dim', 'blur']) $('pnlR_' + k).value = S[k]; draw() }
    $('pnlPng').onclick = png; $('pnlCopy').onclick = copy; $('pnlVideo').onclick = video
    $('pnlRefresh').onclick = read
    addEventListener('dzz-auth', () => gatherWallets().then(read))
    addEventListener('dzz-coins', drawCoins)
  }
  async function show() {
    init()
    const q = new URLSearchParams(location.hash.slice(1).split('&').slice(1).join('&')), m = q.get('mint')
    if (m && isAddr(m)) { mint = m; mode = 'coin'; $('pnlCa').value = m; $('pnlMode').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === 'coin')) }
    $('pnlCoinBox').hidden = mode !== 'coin'
    places.forEach((p) => p())
    await Promise.all([document.fonts.load('600 40px Geist'), document.fonts.load('700 40px Geist'), document.fonts.load('500 16px "Geist Mono"')]).catch(() => {})
    await loadUploads(); if (!bg) await setBg(S.bg); else { drawBgs(); loop() }
    await gatherWallets(); drawCoins(); draw()
    if (!data || (m && data.mint !== m)) read()
  }
  return { show }
})()
