// dzz chart: candles drawn by TradingView Lightweight Charts v5 (open source, Apache-2.0; loaded on demand from unpkg, pinned to
// 5.0.9; its small TradingView logo stays on), in the app's look, fed by a TradingView-style datafeed (the same shape TradingView's
// Advanced Charts take: onReady / resolveSymbol / getBars / subscribeBars), so a licensed Advanced Charts build could use it as is.
// Shared: the Live screen uses it, Simulate can too.
//
// THE VIEW
//   DzzChart.load()                        -> Promise (the library is on the page)
//   const c = DzzChart.create(el, { format, legendFormat, title })
//     c.attach(datafeed, symbol, resolution, { keepView })   draw a datafeed's bars and follow it live (resolution '1S' '5S' '15S'
//                                          '1' '5' '15' '60' '240' '1D'); keepView = same time axis (MC <-> price, USD <-> SOL)
//     c.setBars(bars, { reset })           or give bars directly: [{ time (unix s), open, high, low, close, volume? }], ascending;
//     c.update(bar)                        only a changed tail is sent to the chart, so a live update never moves the view
//     c.setMarkers(list)                   [{ time (unix s), kind: 'buy'|'sell'|'devbuy'|'devsell', text?, color? }] (snapped to its bar;
//                                          devbuy / devsell are drawn as Axiom's round dev badges, the rest as arrows)
//     c.setBubbles(list)                   Axiom's trade bubbles on a canvas over the plot, each at its bar and its trade's price:
//                                          [{ time (unix s), value? (in the chart's unit; else the bar's close), kind: 'dev'|'mine'|'tracked',
//                                          side: 'buy'|'sell', letter?, img?, tip: { title, lines: [] } }]. Several on one spot fan out
//                                          sideways; hover shows the tooltip. Redrawn only when the view, the data or the list change.
//     c.setLines(list)                     [{ price, title, color, dashed }] horizontal lines with an axis tag
//     c.setFormat(fn, legendFn?)           how prices read on the axis / crosshair, and in the legend
//     c.setTitle(text, sub)                legend name ("$HALO · Market cap") and grey extra ("1m · USD")
//     c.setNote(text)                      a short grey note in the footer (where the data comes from)
//     c.status(text)                       a quiet line over the chart ('' hides it): "No chart yet", "Loading candles…"
//     c.reset()  c.fit()  c.latest()       default view / everything / back to the newest bar
//     c.screenshot(name)                   downloads the chart as a png;  c.destroy()
//   Interaction: wheel zooms, drag pans, drag the price scale to stretch it, double-click resets, "»" back to the latest bar,
//   bottom-right "%  log  auto" switch the price scale.
//
// THE DATA
//   const f = DzzChart.feed({ chain, token, pair?, pump?, poll?, supply?, usd })   one coin's market data and its datafeed
//     chain / token  DexScreener chain id + token address; pair  a DexScreener pair if already looked up (else it is found)
//     pump           a Solana pump.fun curve coin: the page adds its trades (f.addTicks) and a backfill from the chain
//                    (f.setCover): exact candles from every trade; GeckoTerminal only fills what is older than that
//     poll           view only: DexScreener price every 5 s, GeckoTerminal trades every 20 s
//     supply         tokens in the market cap (pump.fun: 1e9); else marketCap / price from DexScreener;  usd  () => SOL/USD
//     f.state        { pair, net, pool, supply, qsym, stable, born, pxAt, lastTrade, cover, trades (GeckoTerminal, newest first), gtTried }
//     f.addTicks([{ id, t ms, pn, p0n?, vn, sig, o }])   live trades in the quote coin (pn = price per token, p0n before it)
//     f.setCover({ from ms, complete })    the page holds every trade since `from` (complete: since the coin was created)
//     f.on(fn) -> off   fn(what): 'pair' | 'trades' | 'bars';   f.start()  f.stop()
//     f.bars(seconds, unit 'mc'|'price', cur 'usd'|'native')  the bars right now
//     TradingView datafeed: f.onReady  f.resolveSymbol('mc:usd' …)  f.getBars  f.subscribeBars  f.unsubscribeBars  f.searchSymbols
//   Bars are fixed buckets of the timeframe on a continuous time axis, quiet buckets left out (like Axiom / pump.fun), each bar
//   opening at the close before it. Price per trade = the pool's price after it; MC = price × supply.
//   Sources: GeckoTerminal candles (1m and up) and its last ~300 trades (24 h, for the seconds); DexScreener for the coin, its chain
//   and price. GeckoTerminal allows about 30 calls a minute: one queue (one call per 3 s at most, a 20 s pause after a refusal) and a cache.
//
//   DzzChart.fmt(v)  compact number: 12.3K, 1.24M, 0.0₅1234 (subscript zeros like Axiom);  DzzChart.RES  the timeframes
//   DzzChart.data    resolve(input), parse, pair, pools, ohlcv, trades, explorer(chain), netOf, chainName (below)
;(() => {
  const LIB = 'https://unpkg.com/lightweight-charts@5.0.9/dist/lightweight-charts.standalone.production.js'
  const UP = '#2ebd85', DN = '#f6465d', BG = '#121212', GRID = '#18191c', LINE = '#1f2024', TXT = '#7c8286'
  const RES = [['1S', 1, '1s'], ['5S', 5, '5s'], ['15S', 15, '15s'], ['1', 60, '1m'], ['5', 300, '5m'], ['15', 900, '15m'], ['60', 3600, '1h'], ['240', 14400, '4h'], ['1D', 86400, '1D']].map(([res, sec, label]) => ({ res, sec, label }))
  const secOf = (res) => RES.find((r) => r.res === String(res))?.sec || 60, resOf = (sec) => RES.find((r) => r.sec === +sec)?.res || '1'
  let loading = null
  function load() {
    if (window.LightweightCharts?.createSeriesMarkers) return Promise.resolve(window.LightweightCharts)
    return (loading ||= new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = LIB; s.async = true; s.crossOrigin = 'anonymous'
      s.onload = () => (window.LightweightCharts?.createSeriesMarkers ? ok(window.LightweightCharts) : no(new Error('chart library missing')))
      s.onerror = () => { loading = null; s.remove(); no(new Error('The chart library did not load')) }
      document.head.appendChild(s)
    }))
  }

  // ---------------------------------------------------------------- numbers
  const SUB = '₀₁₂₃₄₅₆₇₈₉', sub = (n) => String(n).split('').map((d) => SUB[+d]).join('')
  function fmt(v) {
    if (v == null || !isFinite(v)) return '–'
    const a = Math.abs(v), s = v < 0 ? '-' : ''
    const trim = (t) => (t.includes('.') ? t.replace(/\.?0+$/, '') : t), k = (x, u) => s + trim(x.toFixed(x >= 100 ? 1 : x >= 10 ? 2 : 3)) + u
    if (a >= 1e12) return k(a / 1e12, 'T'); if (a >= 1e9) return k(a / 1e9, 'B'); if (a >= 1e6) return k(a / 1e6, 'M'); if (a >= 1e3) return k(a / 1e3, 'K')
    if (a >= 1) return s + a.toFixed(a >= 100 ? 2 : a >= 10 ? 3 : 4)
    if (a === 0) return '0'
    let z = -Math.floor(Math.log10(a)) - 1, d = Math.round(a * 10 ** (z + 4))
    if (d >= 10000) { z -= 1; d = Math.round(d / 10) }
    const digits = String(d).replace(/0+$/, '') || '0'
    return z >= 4 ? s + '0.0' + sub(z) + digits : s + '0.' + '0'.repeat(z) + digits
  }
  const pad2 = (n) => String(n).padStart(2, '0'), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const hms = (d, sec) => pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + (sec ? ':' + pad2(d.getSeconds()) : '')
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

  // ---------------------------------------------------------------- styles
  const css = document.createElement('style')
  css.textContent = `
.dzc { position: relative; display: flex; flex-direction: column; min-height: 0; background: ${BG}; font: 400 12px var(--ui); color: ${TXT}; }
.dzc-plot { position: relative; flex: 1; min-height: 0; }
.dzc-leg { position: absolute; left: 10px; top: 6px; z-index: 3; pointer-events: none; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; max-width: calc(100% - 90px); font: 400 12px/18px var(--ui); color: ${TXT}; }
.dzc-leg strong { font: 600 12px/18px var(--ui); color: #e6eaeb; } .dzc-leg em { font-style: normal; color: #575d60; }
.dzc-leg span { white-space: nowrap; } .dzc-leg span b { font: 500 12px var(--ui); margin-left: 3px; color: #c8ccce; }
.dzc-leg .dzc-u b, .dzc-leg .dzc-u { color: ${UP}; } .dzc-leg .dzc-d b, .dzc-leg .dzc-d { color: ${DN}; }
.dzc-st { position: absolute; inset: 0; z-index: 4; display: grid; place-items: center; pointer-events: none; font: 400 12.5px var(--ui); color: #676e70; background: ${BG}; }
.dzc-st[hidden] { display: none; }
.dzc-foot { display: flex; align-items: center; justify-content: flex-end; gap: 2px; height: 24px; padding: 0 6px; border-top: 1px solid ${LINE}; }
.dzc-foot .dzc-sp { flex: 1; } .dzc-foot small { font: 400 11px var(--ui); color: #575d60; margin-right: 6px; }
.dzc-foot button { all: unset; cursor: pointer; padding: 1px 7px; border-radius: 5px; font: 500 11.5px var(--ui); color: #676e70; }
.dzc-foot button:hover { color: #e6eaeb; } .dzc-foot button.dzc-on { color: #e6eaeb; background: #1f2024; }
.dzc-late { all: unset; position: absolute; right: 72px; bottom: 32px; z-index: 3; cursor: pointer; width: 26px; height: 22px; border-radius: 6px; display: grid; place-items: center; background: #1b1c20; border: 1px solid #2a2c31; color: #c8ccce; font: 500 13px/1 var(--ui); }
.dzc-late:hover { color: #fff; border-color: #3a3d44; } .dzc-late[hidden] { display: none; }
.dzc-bub { position: absolute; left: 0; top: 0; z-index: 2; pointer-events: none; }
.dzc-btip { position: absolute; z-index: 5; pointer-events: none; display: flex; flex-direction: column; gap: 2px; min-width: 150px; padding: 7px 9px; border: 1px solid #2e2e33; border-radius: 3px; background: #161619; box-shadow: 0 10px 28px -10px rgba(0,0,0,.8); font: 500 11.5px/15px var(--ui); color: #c8ccce; white-space: nowrap; }
.dzc-btip[hidden] { display: none; } .dzc-btip b { font: 600 12px/16px var(--ui); color: #f0f5f5; } .dzc-btip b.dzc-b { color: #2fd189; } .dzc-btip b.dzc-s { color: #f2546a; }`
  document.head.appendChild(css)

  // ---------------------------------------------------------------- the chart
  let seq = 0
  function create(el, opt = {}) {
    const L = window.LightweightCharts; if (!L?.createSeriesMarkers) throw new Error('DzzChart.load() first')
    const font = getComputedStyle(document.documentElement).getPropertyValue('--ui').trim() || 'sans-serif'
    el.classList.add('dzc'); el.innerHTML = `<div class="dzc-plot"><div class="dzc-leg"></div><button type="button" class="dzc-late" title="Go to the latest bar" hidden>»</button><div class="dzc-st" hidden></div></div>
      <div class="dzc-foot"><small class="dzc-tz"></small><small class="dzc-note"></small><span class="dzc-sp"></span><button type="button" data-m="pct" title="Percent scale">%</button><button type="button" data-m="log" title="Log scale">log</button><button type="button" data-m="auto" class="dzc-on" title="Fit prices to the bars in view">auto</button></div>`
    const plot = el.querySelector('.dzc-plot'), leg = el.querySelector('.dzc-leg'), late = el.querySelector('.dzc-late'), stEl = el.querySelector('.dzc-st')
    let format = opt.format || fmt, legFmt = opt.legendFormat || format, title = opt.title || '', sub2 = '', bars = [], marks = [], lines = [], minMove = 1e-12
    el.querySelector('.dzc-tz').textContent = 'UTC' + (() => { const o = -new Date().getTimezoneOffset(); return o === 0 ? '' : (o > 0 ? '+' : '-') + Math.floor(Math.abs(o) / 60) + (Math.abs(o) % 60 ? ':' + pad2(Math.abs(o) % 60) : '') })()
    const cross = { color: '#3d4046', width: 1, style: L.LineStyle.Dashed, labelBackgroundColor: '#2a2c31' }
    const chart = L.createChart(plot, {
      autoSize: true,
      layout: { background: { type: 'solid', color: BG }, textColor: TXT, fontFamily: font, fontSize: 11, attributionLogo: true },
      grid: { vertLines: { color: GRID }, horzLines: { color: GRID } },
      crosshair: { mode: L.CrosshairMode.Normal, vertLine: cross, horzLine: cross },
      rightPriceScale: { borderColor: LINE, scaleMargins: { top: 0.14, bottom: 0.2 }, minimumWidth: 62 },
      timeScale: { borderColor: LINE, timeVisible: true, secondsVisible: true, rightOffset: 6, barSpacing: 8, minBarSpacing: 0.6,
        tickMarkFormatter: (t, type) => { const d = new Date(t * 1000); return type === 0 ? String(d.getFullYear()) : type === 1 ? MON[d.getMonth()] : type === 2 ? d.getDate() + ' ' + MON[d.getMonth()] : hms(d, type === 4) } },
      localization: { timeFormatter: (t) => { const d = new Date(t * 1000); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + String(d.getFullYear()).slice(2) + '  ' + hms(d, true) }, priceFormatter: (v) => format(v) },
      handleScale: { axisPressedMouseMove: { time: true, price: true }, axisDoubleClickReset: { time: true, price: true }, mouseWheel: true, pinch: true },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    })
    const pf = () => ({ type: 'custom', formatter: (v) => format(v), minMove })
    const candles = chart.addSeries(L.CandlestickSeries, { upColor: UP, downColor: DN, borderVisible: false, wickUpColor: UP, wickDownColor: DN, priceLineVisible: true, priceLineStyle: L.LineStyle.Dotted, priceLineWidth: 1, lastValueVisible: true, priceFormat: pf() })
    const vol = chart.addSeries(L.HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'custom', formatter: (v) => fmt(v), minMove: 1e-9 }, lastValueVisible: false, priceLineVisible: false })
    chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.86, bottom: 0 }, visible: false })
    const markers = L.createSeriesMarkers(candles, [])
    // ---- bubbles: Axiom's round trade markers (sampled off Axiom's chart: dev buy #13926f on a #0b4a3c halo, dev sell #de374b on
    // #8a1222, your trades a pink #fbb6c2 "M", tracked wallets an initial / avatar in a green or red ring)
    const bcv = document.createElement('canvas'); bcv.className = 'dzc-bub'; plot.appendChild(bcv)
    const btip = document.createElement('div'); btip.className = 'dzc-btip'; btip.hidden = true; plot.appendChild(btip)
    let bubs = [], devMarks = [], hits = [], bubQ = false, bubOn = true
    const imgs = new Map()
    const DEVP = new Path2D('M7 14.5h10v4.5a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-4.5ZM7 14.5c-2.4-.3-3.6-2-3.4-3.8.2-1.9 2-3.2 3.9-2.8.4-2.3 2.3-3.9 4.5-3.9s4.1 1.6 4.5 3.9c1.9-.4 3.7.9 3.9 2.8.2 1.8-1 3.5-3.4 3.8')
    const bubKick = () => { if (!bubQ) { bubQ = true; requestAnimationFrame(bubDraw) } }
    function bubImg(u) { let im = imgs.get(u); if (!im) { im = new Image(); im.crossOrigin = 'anonymous'; im.referrerPolicy = 'no-referrer'; im.onload = bubKick; im.onerror = () => { im.bad = true }; im.src = u; imgs.set(u, im) } return im.complete && !im.bad && im.naturalWidth ? im : null }
    function bubDraw() {
      bubQ = false
      const dpr = devicePixelRatio || 1, W = plot.clientWidth, H = plot.clientHeight
      if (bcv.width !== Math.round(W * dpr) || bcv.height !== Math.round(H * dpr)) { bcv.width = Math.round(W * dpr); bcv.height = Math.round(H * dpr); bcv.style.width = W + 'px'; bcv.style.height = H + 'px' }
      const g = bcv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); hits = []
      const all = bubOn ? [...devMarks, ...bubs] : []
      if (!all.length || !bars.length) return
      let pw = W, ph = H; try { pw = ts.width(); ph = H - ts.height() } catch {}
      g.save(); g.beginPath(); g.rect(0, 0, pw, ph); g.clip()
      const spot = new Map()
      for (const b of all) {
        const i = idxOf(b.time); if (i < 0) continue
        const x0 = ts.timeToCoordinate(bars[i].time); if (x0 == null) continue
        const y = candles.priceToCoordinate(b.value != null && isFinite(b.value) ? b.value : bars[i].close); if (y == null || y < -20 || y > ph + 20) continue
        const k = i + '|' + Math.round(y / 10), n = spot.get(k) || 0; spot.set(k, n + 1); if (n > 5) continue
        const x = x0 + n * 9, r = b.kind === 'dev' ? 10 : 9, buy = b.side !== 'sell'
        if (x < -r || x > pw + r) continue
        g.save()
        if (b.kind === 'dev') {
          g.beginPath(); g.arc(x, y, r + 2.5, 0, 7); g.fillStyle = buy ? 'rgba(11,74,60,.85)' : 'rgba(138,18,34,.85)'; g.fill()
          g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = buy ? '#13926f' : '#de374b'; g.fill()
          g.translate(x - 6.6, y - 7); g.scale(0.55, 0.55); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.lineJoin = 'round'; g.fill(DEVP); g.stroke(DEVP)
        } else if (b.kind === 'mine') {
          g.beginPath(); g.arc(x, y, r + 1.6, 0, 7); g.fillStyle = buy ? '#2fd189' : '#f2546a'; g.fill()
          g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#fbb6c2'; g.fill()
          g.fillStyle = '#1a0c12'; g.font = '700 10.5px ' + font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.letter || 'M', x, y + 0.5)
        } else {
          g.beginPath(); g.arc(x, y, r + 1.8, 0, 7); g.fillStyle = buy ? '#3fd8a8' : '#f2546a'; g.fill()
          g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#1b1d22'; g.fill()
          const im = b.img ? bubImg(b.img) : null
          if (im) { g.beginPath(); g.arc(x, y, r - 0.5, 0, 7); g.clip(); g.drawImage(im, x - r, y - r, r * 2, r * 2) }
          else { g.fillStyle = '#e6e7ea'; g.font = '700 10px ' + font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((b.letter || '?').slice(0, 1).toUpperCase(), x, y + 0.5) }
        }
        g.restore()
        hits.push({ x, y, r: r + 2, b })
      }
      g.restore()
    }
    function bubHover(e) {
      if (!hits.length) { if (!btip.hidden) btip.hidden = true; return }
      const rc = plot.getBoundingClientRect(), mx = e.clientX - rc.left, my = e.clientY - rc.top
      let hit = null; for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if ((mx - h.x) ** 2 + (my - h.y) ** 2 <= h.r * h.r) { hit = h; break } }
      if (!hit || !hit.b.tip) { if (!btip.hidden) btip.hidden = true; return }
      const t = hit.b.tip
      btip.innerHTML = `<b class="${hit.b.side === 'sell' ? 'dzc-s' : 'dzc-b'}">${esc(t.title || '')}</b>${(t.lines || []).map((l) => `<span>${esc(l)}</span>`).join('')}`
      btip.hidden = false
      const w = btip.offsetWidth, h = btip.offsetHeight
      btip.style.left = Math.max(4, Math.min(rc.width - w - 4, hit.x + 14)) + 'px'; btip.style.top = Math.max(4, Math.min(rc.height - h - 4, hit.y - h / 2)) + 'px'
    }
    plot.addEventListener('pointermove', (e) => { bubHover(e); if (e.buttons) bubKick() }, { passive: true })
    plot.addEventListener('pointerleave', () => { btip.hidden = true })
    plot.addEventListener('wheel', bubKick, { passive: true })
    try { new ResizeObserver(bubKick).observe(plot) } catch {}
    const volOf = (b) => ({ time: b.time, value: b.volume || 0, color: b.close >= b.open ? 'rgba(46,189,133,.28)' : 'rgba(246,70,93,.28)' })
    const same = (a, b) => a.time === b.time && a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && (a.volume || 0) === (b.volume || 0)

    // the legend: the hovered bar, else the last one
    function legend(b, i) {
      if (!b) { leg.innerHTML = title ? `<strong>${esc(title)}</strong>${sub2 ? `<em>${esc(sub2)}</em>` : ''}` : ''; return }
      const prev = i > 0 ? bars[i - 1] : null, base = prev ? prev.close : b.open, ch = base ? ((b.close - base) / base) * 100 : 0, c = b.close >= b.open ? 'dzc-u' : 'dzc-d'
      leg.innerHTML = `${title ? `<strong>${esc(title)}</strong>` : ''}${sub2 ? `<em>${esc(sub2)}</em>` : ''}<span>O<b class="${c}">${esc(legFmt(b.open))}</b></span><span>H<b class="${c}">${esc(legFmt(b.high))}</b></span><span>L<b class="${c}">${esc(legFmt(b.low))}</b></span><span>C<b class="${c}">${esc(legFmt(b.close))}</b></span><span class="${ch >= 0 ? 'dzc-u' : 'dzc-d'}">${ch >= 0 ? '+' : ''}${ch.toFixed(2)}%</span>${b.volume ? `<span>Vol<b>${esc(fmt(b.volume))}</b></span>` : ''}`
    }
    const relegend = () => legend(bars[bars.length - 1], bars.length - 1)
    const idxOf = (t) => { let lo = 0, hi = bars.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (bars[m].time <= t) { r = m; lo = m + 1 } else hi = m - 1 } return r }
    chart.subscribeCrosshairMove((p) => { if (p?.time != null) { const i = idxOf(p.time); if (i >= 0 && bars[i].time === p.time) return legend(bars[i], i) } relegend() })

    // "»": shown when the newest bar is out of view
    const ts = chart.timeScale()
    ts.subscribeVisibleLogicalRangeChange((r) => { late.hidden = !r || !bars.length || r.to >= bars.length - 1 + 0.5; bubKick() })
    late.onclick = () => ts.scrollToRealTime()
    // price scale switches
    const ps = chart.priceScale('right'), foot = el.querySelector('.dzc-foot')
    const syncFoot = () => { const o = ps.options(); foot.querySelector('[data-m=auto]').classList.toggle('dzc-on', !!o.autoScale); foot.querySelector('[data-m=log]').classList.toggle('dzc-on', o.mode === L.PriceScaleMode.Logarithmic); foot.querySelector('[data-m=pct]').classList.toggle('dzc-on', o.mode === L.PriceScaleMode.Percentage) }
    foot.addEventListener('click', (e) => {
      const m = e.target.closest('button')?.dataset.m; if (!m) return; const o = ps.options()
      if (m === 'auto') ps.applyOptions({ autoScale: !o.autoScale })
      else { const want = m === 'log' ? L.PriceScaleMode.Logarithmic : L.PriceScaleMode.Percentage; ps.applyOptions({ mode: o.mode === want ? L.PriceScaleMode.Normal : want, autoScale: true }) }
      syncFoot()
    })
    plot.addEventListener('pointerup', () => setTimeout(syncFoot, 0)); plot.addEventListener('wheel', () => setTimeout(syncFoot, 0), { passive: true })
    plot.addEventListener('dblclick', () => api.reset())

    // the first view: the newest bars, spaced like Axiom (a young coin's few bars sit on the right, not stretched)
    function defaultView() {
      const n = bars.length; if (!n) return
      const w = plot.clientWidth || 600, want = Math.max(40, Math.min(n + 6, Math.floor(w / 7)))
      ts.setVisibleLogicalRange({ from: n - 1 + 6 - want, to: n - 1 + 6 })
    }
    function precision() {
      let lo = Infinity; for (let i = Math.max(0, bars.length - 600); i < bars.length; i++) if (bars[i].low > 0) lo = Math.min(lo, bars[i].low)
      const mm = isFinite(lo) ? Math.max(1e-20, 10 ** (Math.floor(Math.log10(lo)) - 4)) : 1e-12
      if (mm !== minMove) { minMove = mm; candles.applyOptions({ priceFormat: pf() }) }
    }
    function snapMarks() {
      const K = { buy: ['belowBar', 'arrowUp', '#5b8cff', 'B'], sell: ['aboveBar', 'arrowDown', DN, 'S'], devbuy: ['belowBar', 'arrowUp', '#e5b647', 'DB'], devsell: ['aboveBar', 'arrowDown', '#e5b647', 'DS'] }
      const out = []
      devMarks = marks.filter((m) => m.kind === 'devbuy' || m.kind === 'devsell').map((m) => ({ time: m.time, value: m.value, kind: 'dev', side: m.kind === 'devsell' ? 'sell' : 'buy', tip: m.tip || { title: m.kind === 'devsell' ? 'Dev sold' : 'Dev bought', lines: [] } }))
      bubKick()
      for (const m of marks) { if (m.kind === 'devbuy' || m.kind === 'devsell') continue; const i = idxOf(m.time); if (i < 0) continue; const k = K[m.kind] || K.buy; out.push({ time: bars[i].time, position: k[0], shape: k[1], color: m.color || k[2], text: m.text ?? k[3], size: 1 }) }
      out.sort((a, b) => a.time - b.time); markers.setMarkers(out)
    }
    // following a datafeed: getBars for the history, subscribeBars for every change, a reset request = getBars again
    let att = null
    function detach() { if (att?.sub) { try { att.df.unsubscribeBars(att.guid) } catch {} } att = null }
    function pull(a, first, keep) {
      a.df.getBars(a.info, a.res, { from: 0, to: Math.floor(Date.now() / 1000) + 86400 * 2, countBack: 5000, firstDataRequest: true }, (list) => {
        if (att !== a) return
        api.setBars((list || []).map((b) => ({ ...b, time: Math.floor(b.time / 1000) })), { reset: first && !keep })
        api.status(bars.length ? '' : 'No chart yet')
        if (!a.sub) { a.sub = true; a.df.subscribeBars(a.info, a.res, (b) => { if (att === a && b) { api.update({ ...b, time: Math.floor(b.time / 1000) }); api.status('') } }, a.guid, () => { if (att === a) pull(a, false) }) }
      }, () => { if (att === a) api.status(bars.length ? '' : 'No chart yet') })
    }
    const api = {
      chart, candles, volume: vol,
      attach(df, symbol, res, o = {}) {
        detach(); const a = (att = { df, symbol, res: String(res), guid: 'dzc' + ++seq, info: null, sub: false })
        if (!o.keepView) api.status('Loading candles…')
        df.resolveSymbol(symbol, (info) => { if (att !== a) return; a.info = info; pull(a, true, o.keepView) }, () => { if (att === a) api.status('No chart yet') })
      },
      detach,
      setBars(next, o = {}) {
        next = (next || []).filter((b) => b && isFinite(b.time) && isFinite(b.close))
        const prev = bars, n0 = prev.length
        let tail = !o.reset && n0 > 0 && next.length >= n0 && next[n0 - 1].time === prev[n0 - 1].time
        if (tail) for (let i = 0; i < n0 - 1; i++) if (!same(prev[i], next[i])) { tail = false; break }
        bars = next.map((b) => ({ ...b }))
        precision()
        if (tail) { for (let i = n0 - 1; i < bars.length; i++) if (i >= n0 || !same(prev[i], bars[i])) { candles.update(bars[i]); vol.update(volOf(bars[i])) } }
        else { candles.setData(bars); vol.setData(bars.map(volOf)); if (o.reset || !n0) defaultView() }
        if (marks.length) snapMarks()
        relegend(); bubKick()
      },
      update(b) {
        if (!b || !isFinite(b.time)) return; const last = bars[bars.length - 1]; if (last && b.time < last.time) return
        if (last && b.time === last.time) bars[bars.length - 1] = { ...b }; else bars.push({ ...b })
        if (bars.length === 1) { candles.setData(bars); vol.setData(bars.map(volOf)); defaultView() } else { candles.update(b); vol.update(volOf(b)) }
        if (marks.length && (!last || b.time > last.time)) snapMarks()
        relegend(); bubKick()
      },
      setMarkers(list) { marks = (list || []).filter((m) => m && isFinite(m.time)); snapMarks() },
      setBubbles(list, o = {}) { bubs = (list || []).filter((b) => b && isFinite(b.time)); if (o.visible != null) bubOn = !!o.visible; bubKick() },
      redrawBubbles: bubKick, bubbleCount: () => hits.length, bubbleHits: () => hits.map((h) => ({ x: Math.round(h.x), y: Math.round(h.y), kind: h.b.kind, side: h.b.side })),
      setLines(list) {
        for (const l of lines) candles.removePriceLine(l); lines = []
        for (const x of list || []) if (x && isFinite(x.price) && x.price > 0) lines.push(candles.createPriceLine({ price: x.price, color: x.color || '#8a9093', lineWidth: 1, lineStyle: x.dashed === false ? L.LineStyle.Solid : L.LineStyle.Dashed, axisLabelVisible: true, title: x.title || '' }))
      },
      setFormat(fn, legendFn) { format = fn || fmt; legFmt = legendFn || format; chart.applyOptions({ localization: { priceFormatter: (v) => format(v) } }); candles.applyOptions({ priceFormat: pf() }); relegend() },
      setTitle(t, s) { title = t || ''; sub2 = s || ''; relegend() },
      setNote(text) { const n = el.querySelector('.dzc-note'); if (n.textContent !== (text || '')) n.textContent = text || '' },
      status(text) { stEl.textContent = text || ''; stEl.hidden = !text },
      fit() { ts.fitContent() }, latest() { ts.scrollToRealTime() },
      reset() { ps.applyOptions({ autoScale: true, mode: L.PriceScaleMode.Normal }); defaultView(); syncFoot() },
      screenshot(name = 'chart') {
        const cv = chart.takeScreenshot(); if (!cv) return
        const go = (url) => { const a = document.createElement('a'); a.href = url; a.download = String(name).replace(/[^\w.-]+/g, '-') + '.png'; document.body.appendChild(a); a.click(); a.remove() }
        if (cv.toBlob) cv.toBlob((b) => { if (!b) return; const u = URL.createObjectURL(b); go(u); setTimeout(() => URL.revokeObjectURL(u), 4000) }, 'image/png'); else go(cv.toDataURL('image/png'))
      },
      bars: () => bars,
      destroy() { detach(); bubs = []; devMarks = []; try { chart.remove() } catch {} el.innerHTML = ''; el.classList.remove('dzc') },
    }
    legend(null)
    return api
  }

  // ---------------------------------------------------------------- market data
  // DexScreener chain id -> GeckoTerminal network id (the same id when missing here)
  const NET = { ethereum: 'eth', polygon: 'polygon_pos', avalanche: 'avax', sui: 'sui-network', fantom: 'ftm', cronos: 'cro', gnosis: 'xdai', xdai: 'xdai', moonbeam: 'glmr', moonriver: 'movr', harmony: 'one', starknet: 'starknet-alpha', seiv2: 'sei-evm', sei: 'sei-evm', worldchain: 'world-chain', polygonzkevm: 'polygon-zkevm', zora: 'zora-network', manta: 'manta-pacific', hedera: 'hedera-hashgraph', mode: 'mode', plume: 'plume-network', ethereumclassic: 'ethereum_classic', arbitrumnova: 'arbitrum_nova', klaytn: 'kaia', kaia: 'kaia', bitlayer: 'bitlayer', bob: 'bob-network', chiliz: 'chiliz-chain', xlayer: 'x-layer', oasissapphire: 'oasis-sapphire', zetachain: 'zetachain', icp: 'icp', hyperevm: 'hyperevm', hyperliquid: 'hyperliquid' }
  const netOf = (chain) => NET[chain] || chain
  const NAMES = { solana: 'Solana', ethereum: 'Ethereum', bsc: 'BNB Chain', base: 'Base', arbitrum: 'Arbitrum', polygon: 'Polygon', avalanche: 'Avalanche', optimism: 'Optimism', sui: 'Sui', ton: 'TON', tron: 'Tron', blast: 'Blast', linea: 'Linea', sonic: 'Sonic', abstract: 'Abstract', berachain: 'Berachain', unichain: 'Unichain', hyperevm: 'HyperEVM', apechain: 'ApeChain', fantom: 'Fantom', cronos: 'Cronos', mantle: 'Mantle', scroll: 'Scroll', zksync: 'zkSync', pulsechain: 'PulseChain', monad: 'Monad', aptos: 'Aptos', near: 'Near', injective: 'Injective', xrpl: 'XRPL', cardano: 'Cardano', celo: 'Celo', metis: 'Metis', ink: 'Ink', soneium: 'Soneium', worldchain: 'World Chain', story: 'Story', plasma: 'Plasma', katana: 'Katana', megaeth: 'MegaETH' }
  const chainName = (c) => NAMES[c] || (c ? c[0].toUpperCase() + c.slice(1) : '')
  const EXP = {
    solana: ['Solscan', 'https://solscan.io/tx/', 'https://solscan.io/token/', 'https://solscan.io/account/'],
    ethereum: ['Etherscan', 'https://etherscan.io/tx/', 'https://etherscan.io/token/', 'https://etherscan.io/address/'],
    bsc: ['BscScan', 'https://bscscan.com/tx/', 'https://bscscan.com/token/', 'https://bscscan.com/address/'],
    base: ['BaseScan', 'https://basescan.org/tx/', 'https://basescan.org/token/', 'https://basescan.org/address/'],
    arbitrum: ['Arbiscan', 'https://arbiscan.io/tx/', 'https://arbiscan.io/token/', 'https://arbiscan.io/address/'],
    polygon: ['PolygonScan', 'https://polygonscan.com/tx/', 'https://polygonscan.com/token/', 'https://polygonscan.com/address/'],
    avalanche: ['Snowtrace', 'https://snowtrace.io/tx/', 'https://snowtrace.io/token/', 'https://snowtrace.io/address/'],
    optimism: ['Etherscan', 'https://optimistic.etherscan.io/tx/', 'https://optimistic.etherscan.io/token/', 'https://optimistic.etherscan.io/address/'],
    blast: ['Blastscan', 'https://blastscan.io/tx/', 'https://blastscan.io/token/', 'https://blastscan.io/address/'],
    linea: ['LineaScan', 'https://lineascan.build/tx/', 'https://lineascan.build/token/', 'https://lineascan.build/address/'],
    sonic: ['SonicScan', 'https://sonicscan.org/tx/', 'https://sonicscan.org/token/', 'https://sonicscan.org/address/'],
    abstract: ['Abscan', 'https://abscan.org/tx/', 'https://abscan.org/token/', 'https://abscan.org/address/'],
    berachain: ['Berascan', 'https://berascan.com/tx/', 'https://berascan.com/token/', 'https://berascan.com/address/'],
    unichain: ['Uniscan', 'https://uniscan.xyz/tx/', 'https://uniscan.xyz/token/', 'https://uniscan.xyz/address/'],
    mantle: ['Mantlescan', 'https://mantlescan.xyz/tx/', 'https://mantlescan.xyz/token/', 'https://mantlescan.xyz/address/'],
    scroll: ['Scrollscan', 'https://scrollscan.com/tx/', 'https://scrollscan.com/token/', 'https://scrollscan.com/address/'],
    sui: ['Suiscan', 'https://suiscan.xyz/mainnet/tx/', 'https://suiscan.xyz/mainnet/coin/', 'https://suiscan.xyz/mainnet/account/'],
    ton: ['Tonviewer', 'https://tonviewer.com/transaction/', 'https://tonviewer.com/', 'https://tonviewer.com/'],
    tron: ['Tronscan', 'https://tronscan.org/#/transaction/', 'https://tronscan.org/#/token20/', 'https://tronscan.org/#/address/'],
  }
  function explorer(chain) {
    const e = EXP[chain]
    if (e) return { name: e[0], tx: (h) => e[1] + h, token: (a) => e[2] + a, addr: (a) => e[3] + a }
    const ds = (a) => `https://dexscreener.com/${chain}/${a}`
    return { name: 'DexScreener', tx: null, token: ds, addr: null }
  }

  const SOL_ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/, EVM_ADDR = /^0x[0-9a-fA-F]{40}$/, EVM_ID = /^0x[0-9a-fA-F]{64}$/
  // the address (and a chain, when the link names one) from a pasted address or coin link
  function parse(input) {
    let s = String(input || '').trim(); if (!s) return null
    let chain = null, kind = 'any'
    if (/^https?:\/\//i.test(s) || /^[a-z0-9.-]+\.[a-z]{2,}\//i.test(s)) {
      let u; try { u = new URL(/^https?:/i.test(s) ? s : 'https://' + s) } catch { return null }
      const host = u.hostname.replace(/^www\./, ''), parts = u.pathname.split('/').filter(Boolean), qs = [...u.searchParams.values()]
      if (/dexscreener\.com$/.test(host) && parts[0]) { chain = parts[0]; kind = 'pair' }
      else if (/geckoterminal\.com$/.test(host) && parts[0]) { chain = Object.keys(NET).find((k) => NET[k] === parts[0]) || parts[0]; kind = parts[1] === 'pools' ? 'pair' : 'token' }
      else if (/pump\.fun$/.test(host)) { chain = 'solana'; kind = 'token' }
      else if (/axiom\.trade$/.test(host)) { chain = 'solana'; kind = 'pair' }
      const cand = [...parts, ...qs].reverse().map((x) => decodeURIComponent(x).split(/[?#&=]/)[0]).find((x) => SOL_ADDR.test(x) || EVM_ADDR.test(x) || EVM_ID.test(x))
      if (!cand) return null
      s = cand
    }
    if (EVM_ADDR.test(s) || EVM_ID.test(s)) return { address: s, chain, kind, family: 'evm' }
    if (SOL_ADDR.test(s)) return { address: s, chain: chain || null, kind, family: 'sol' }
    // other chains' addresses (Sui 0x…::m::T, TON EQ…, Tron T…): let DexScreener decide
    if (/^[0-9A-Za-z_:\-]{20,140}$/.test(s)) return { address: s, chain, kind, family: 'other' }
    return null
  }

  const cache = new Map()
  const now = () => Date.now()
  async function getJson(url, ttl) {
    const c = cache.get(url); if (c && (c.p || now() - c.at < ttl)) return c.p || c.v
    const p = (async () => { let r; try { r = await fetch(url, { headers: { accept: 'application/json' } }) } catch (e) { e.status = 0; throw e }   // GeckoTerminal's 429 has no CORS header: it lands here
      if (!r.ok) { const e = new Error('http ' + r.status); e.status = r.status; throw e } return r.json() })()
    cache.set(url, { p, at: c?.at || 0, v: c?.v })
    try { const v = await p; cache.set(url, { v, at: now() }); return v } catch (e) { if (c?.v) cache.set(url, c); else cache.delete(url); throw e }
  }
  // GeckoTerminal: one call at a time, 2.2 s apart, a 429 waits 20 s
  let gtNext = 0, gtChain = Promise.resolve()
  function gt(path, ttl = 30000) {
    const url = 'https://api.geckoterminal.com/api/v2/' + path
    const c = cache.get(url); if (c && !c.p && now() - c.at < ttl) return Promise.resolve(c.v)
    const run = gtChain.then(async () => {
      const c2 = cache.get(url); if (c2 && !c2.p && now() - c2.at < ttl) return c2.v
      const wait = gtNext - now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait))
      gtNext = now() + 3000
      try { return await getJson(url, ttl) }
      catch (e) { if (e.status === 429 || e.status === 0) gtNext = now() + 20000; throw e }
    })
    gtChain = run.catch(() => {})
    return run
  }
  const ds = (path, ttl = 4000) => getJson('https://api.dexscreener.com/' + path, ttl)
  const best = (pairs) => [...pairs].sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0) || (b.volume?.h24 || 0) - (a.volume?.h24 || 0))[0] || null

  async function resolve(input) {
    const p = typeof input === 'object' && input?.address ? input : parse(input); if (!p) return null
    const A = p.address, low = A.toLowerCase()
    let pairs = []
    if (p.kind === 'pair' && p.chain) { try { const pp = (await ds(`latest/dex/pairs/${p.chain}/${encodeURIComponent(A)}`, 15000))?.pairs || []; if (pp[0]?.baseToken?.address) return resolve({ address: pp[0].baseToken.address, chain: pp[0].chainId, kind: 'token', family: p.family }) } catch {} }
    try { pairs = (await ds('latest/dex/tokens/' + encodeURIComponent(A), 15000))?.pairs || [] } catch {}
    let mine = pairs.filter((x) => x.baseToken?.address?.toLowerCase() === low || x.quoteToken?.address?.toLowerCase() === low)
    if (p.chain) { const on = mine.filter((x) => x.chainId === p.chain); if (on.length) mine = on }
    let token = A
    if (!mine.length) {   // a pair / pool address (DexScreener, GeckoTerminal and Axiom links carry those)
      let pp = []
      if (p.chain) { try { pp = (await ds(`latest/dex/pairs/${p.chain}/${encodeURIComponent(A)}`, 15000))?.pairs || [] } catch {} }
      if (!pp.length) { try { pp = ((await ds('latest/dex/search?q=' + encodeURIComponent(A), 15000))?.pairs || []).filter((x) => x.pairAddress?.toLowerCase() === low) } catch {} }
      if (pp.length) { const pr = pp[0]; token = pr.baseToken.address; try { mine = ((await ds('latest/dex/tokens/' + encodeURIComponent(token), 15000))?.pairs || []).filter((x) => x.chainId === pr.chainId && x.baseToken?.address === token) } catch {} if (!mine.length) mine = [pr] }
    }
    const asBase = mine.filter((x) => x.baseToken?.address?.toLowerCase() === token.toLowerCase())
    const pair = best(asBase.length ? asBase : mine)
    // not on DexScreener (a brand-new pump.fun or Meteora DBC coin): Jupiter knows most Solana coins within seconds
    if (!pair) { if (!(p.family === 'sol' || p.chain === 'solana')) return null; let jt = null; try { jt = await jupToken(A) } catch {} return { chain: 'solana', net: 'solana', token: A, pair: null, pairs: [], jup: jt, unknown: !jt } }
    return { chain: pair.chainId, net: netOf(pair.chainId), token: pair.baseToken?.address?.toLowerCase() === token.toLowerCase() ? pair.baseToken.address : token, pair, pairs: mine }
  }
  async function pair(chain, addr) { const j = await ds(`latest/dex/pairs/${chain}/${encodeURIComponent(addr)}`, 3000); return j?.pairs?.[0] || j?.pair || null }
  async function pools(net, token) {
    const j = await gt(`networks/${net}/tokens/${encodeURIComponent(token)}/pools?page=1`, 120000)
    return (j?.data || []).map((d) => ({ id: d.id, address: d.attributes?.address, dex: d.relationships?.dex?.data?.id || '', reserve: +d.attributes?.reserve_in_usd || 0, vol: +d.attributes?.volume_usd?.h24 || 0, created: Date.parse(d.attributes?.pool_created_at || '') || null }))
      .sort((a, b) => b.reserve - a.reserve || b.vol - a.vol)
  }
  const TF = { 60: ['minute', 1], 300: ['minute', 5], 900: ['minute', 15], 3600: ['hour', 1], 14400: ['hour', 4], 86400: ['day', 1] }
  async function ohlcv(net, pool, tf, cur = 'usd', token = 'base') {
    const m = TF[tf]; if (!m) return []
    const j = await gt(`networks/${net}/pools/${encodeURIComponent(pool)}/ohlcv/${m[0]}?aggregate=${m[1]}&limit=1000&currency=${cur === 'usd' ? 'usd' : 'token'}&token=${encodeURIComponent(token)}`, tf >= 3600 ? 120000 : 40000)
    const list = j?.data?.attributes?.ohlcv_list || []
    return list.map((x) => ({ time: +x[0], open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] || 0 })).filter((b) => b.time && b.close > 0).sort((a, b) => a.time - b.time)
      .filter((b, i, a) => i === 0 || a[i - 1].time !== b.time)
  }
  async function trades(net, pool, token) {
    const j = await gt(`networks/${net}/pools/${encodeURIComponent(pool)}/trades`, 12000), low = String(token || '').toLowerCase()
    const out = []
    for (const d of j?.data || []) {
      const a = d.attributes || {}, from = String(a.from_token_address || '').toLowerCase() === low
      const pu = +(from ? a.price_from_in_usd : a.price_to_in_usd), po = +(from ? a.price_to_in_usd : a.price_from_in_usd), vu = +a.volume_in_usd || 0
      if (!(pu > 0)) continue
      out.push({ t: Date.parse(a.block_timestamp), id: d.id, sig: a.tx_hash, buy: !from, pu, pn: po > 0 ? pu / po : null, vu, vn: po > 0 ? vu / po : null, wallet: a.tx_from_address || '', amount: +(from ? a.from_token_amount : a.to_token_amount) || 0, blk: +a.block_number || 0 })
    }
    return out.sort((x, y) => x.t - y.t || x.blk - y.blk)
  }
  // Jupiter's public data (Solana, CORS open, no key): token facts (launchpad, icon, holders, 24 h stats), candles for every
  // timeframe from 1 s (no 5 s: built from 1 s), price in USD or SOL ("native"), and the latest trades
  const JIV = { 1: '1_SECOND', 15: '15_SECOND', 60: '1_MINUTE', 300: '5_MINUTE', 900: '15_MINUTE', 3600: '1_HOUR', 14400: '4_HOUR', 86400: '1_DAY' }
  async function jupToken(mint, ttl = 10000) {
    const j = await getJson('https://lite-api.jup.ag/tokens/v2/search?query=' + encodeURIComponent(mint), ttl)
    return (Array.isArray(j) ? j : []).find((t) => t?.id === mint) || null
  }
  async function jupCandles(mint, sec, cur = 'usd', { to = Date.now() + 60000, n = 1000 } = {}) {
    const iv = JIV[sec]; if (!iv) return []
    const j = await getJson(`https://datapi.jup.ag/v2/charts/${encodeURIComponent(mint)}?interval=${iv}&to=${Math.round(to)}&candles=${n}&type=price&quote=${cur === 'usd' ? 'usd' : 'native'}`, 1000)
    return (j?.candles || []).map((x) => ({ time: +x.time, open: +x.open, high: +x.high, low: +x.low, close: +x.close, volume: +x.volume || 0 })).filter((b) => b.time && b.close > 0).sort((a, b) => a.time - b.time)
      .filter((b, i, a) => i === 0 || a[i - 1].time !== b.time)
  }
  // What one token was worth at any moment since `from` (SOL in USD, a pair's token in SOL): (ms) => price, or null once the moment is
  // newer than the last candle (then the live price is the right one). Old trades are priced with this, not with today's rate.
  async function series(mint, cur, from) {
    const age = (Date.now() - from) / 1000, sec = [60, 900, 3600, 14400, 86400].find((x) => age < x * 990) || 86400
    const b = await jupCandles(mint, sec, cur, { n: Math.min(1000, Math.ceil(age / sec) + 3) }); if (!b.length) return null
    const at = (ms) => { const t = ms / 1000; if (t > b[b.length - 1].time + sec) return null; let lo = 0, hi = b.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m].time <= t) lo = m; else hi = m - 1 } const x = b[lo], f = Math.max(0, Math.min(1, (t - x.time) / sec)); return x.open + (x.close - x.open) * f }
    at.last = b[b.length - 1].close; return at
  }
  async function jupTrades(mint) {
    const j = await getJson(`https://datapi.jup.ag/v1/txs/${encodeURIComponent(mint)}?limit=100`, 1500)
    return (j?.txs || []).map((x) => { const amt = +x.amount || 0, vn = +x.nativeVolume || 0
      return { t: Date.parse(x.timestamp), id: x.txHash + ':' + (x.actionId || ''), sig: x.txHash, buy: x.type === 'buy', pu: +x.usdPrice || null, pn: amt > 0 && vn > 0 ? vn / amt : null, vu: +x.usdVolume || 0, vn, wallet: x.traderAddress || '', amount: amt, blk: +x.actionId || 0 } })
      .filter((t) => t.t && t.sig).sort((x, y) => x.t - y.t || x.blk - y.blk)
  }
  // 1 s candles -> 5 s (Jupiter has no 5 s)
  const regroup = (bars, sec) => { const out = []; for (const b of bars) { const k = Math.floor(b.time / sec) * sec, l = out[out.length - 1]; if (l && l.time === k) { l.high = Math.max(l.high, b.high); l.low = Math.min(l.low, b.low); l.close = b.close; l.volume += b.volume || 0 } else out.push({ ...b, time: k, volume: b.volume || 0 }) } return out }


  // ---------------------------------------------------------------- one coin's market data, as a TradingView-style datafeed
  const WSOL = 'So11111111111111111111111111111111111111112', STABLE = /^(USDC|USDT|USDC\.E|USDT0|DAI|USD1|USDE|PYUSD|FDUSD|TUSD|USDS|USDB|BUSD)$/i
  const sameBar = (a, b) => a.time === b.time && a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && (a.volume || 0) === (b.volume || 0)
  function feed(o = {}) {
    const chain0 = o.chain || 'solana'
    // jup: Solana coins take candles, figures and trades from Jupiter ('pending' until its token lookup answers, 'none' when it
    // does not know the coin: then GeckoTerminal, and the page's chain backfill for pump.fun coins)
    const st = { chain: chain0, token: o.token, net: netOf(chain0), pool: null, pair: null, supply: o.supply || 0, qsym: 'SOL', qIsSol: chain0 === 'solana', stable: false, quoteUsd: 0, born: null, pxAt: 0, lastTrade: 0, trades: [], cover: null, gtOnce: false, gtTried: false,
      jt: null, jup: chain0 === 'solana' ? 'pending' : 'off', tradesSrc: chain0 === 'solana' ? 'Jupiter' : 'GeckoTerminal' }
    const ticks = new Map(), hist = {}, histFail = {}, subs = new Map(), fns = new Set(), gtMap = new Map(), due = { res: 0, gtr: 0, px: 0, hist: {}, jt: 0, jtx: 0 }, busy = {}
    let jtTries = 0, timer = 0, noGt = 0, fellBack = false, resTries = 0, emitT = 0, poll = null, gCount = 0
    const fire = (w) => { for (const f of fns) { try { f(w) } catch {} } }
    function usePair(p) {
      if (!p) return
      st.pair = p; st.chain = p.chainId || st.chain; st.net = netOf(st.chain); st.pool ||= p.pairAddress; st.born ||= p.pairCreatedAt || null
      const q = p.quoteToken || {}, pu = +p.priceUsd, pn = +p.priceNative
      if (st.jup === 'ok') return   // Jupiter's figures and SOL quote win on Solana
      st.qIsSol = q.address === WSOL; st.stable = STABLE.test(q.symbol || '')
      st.qsym = st.qIsSol ? 'SOL' : String(q.symbol || '').replace(/^W(ETH|BNB|AVAX|MATIC|POL|S|TRX|HYPE|APE|BERA|SOL|FTM|CRO)$/i, (m, x) => x) || 'quote'
      if (pu > 0 && pn > 0) st.quoteUsd = pu / pn
      if (!o.supply && pu > 0) { const mc = +p.marketCap || +p.fdv; if (mc > 0) st.supply = mc / pu }
    }
    usePair(o.pair)
    function useJt(t) {
      if (!t) return
      // it answered late: what GeckoTerminal filled in meanwhile is priced in the pair's token, Jupiter's in SOL, so the two never mix
      if (st.jup === 'none') { for (const k in hist) hist[k].gt = true; for (const k in histFail) delete histFail[k]; due.hist = {}; poll = null; for (const [k, x] of ticks) if (x.src === 'g') ticks.delete(k); gCount = 0 }
      st.jt = t; st.jup = 'ok'; st.born ||= Date.parse(t.createdAt || '') || null
      st.qIsSol = true; st.qsym = 'SOL'; st.stable = false; st.quoteUsd = 0   // Jupiter's "native" quote is SOL
      if (!o.supply && t.usdPrice > 0 && t.mcap > 0) st.supply = t.mcap / t.usdPrice
      if (o.poll) st.pxAt = Date.now()
    }
    if (o.jup) useJt(o.jup)
    const jupOn = () => st.chain === 'solana' && st.jup === 'ok'
    const qUsd = () => (st.qIsSol && o.usd?.()) || st.quoteUsd || 0
    // the bars kept for a timeframe: 5 s comes from Jupiter's 1 s
    const derived = {}
    function histOf(sec, cur) {
      if (sec !== 5 || !jupOn()) return hist[sec + '|' + cur]
      const H1 = hist['1|' + cur]; if (!H1) return null
      const d = derived[cur]; if (d && d.at === H1.at) return d
      return (derived[cur] = { bars: regroup(H1.bars, 5), at: H1.at })
    }
    const realSec = (sec) => (sec === 5 && jupOn() ? 1 : sec)
    const viaUsd = () => o.inSol && !jupOn() && !(st.pair && st.qIsSol)
    // a trade's price per token in USD or in the quote coin (k 'p' the price, 'p0' the price before it, 'v' its size)
    //   o.inSol: the page shows SOL whatever the pair is. Its own trades come priced in SOL; GeckoTerminal's are in the pair's token
    const tpx = (t, cur, k = 'p') => { const u = t[k + 'u'], sol = viaUsd(), n = sol && t.src !== 'f' ? null : t[k + 'n'], qu = sol ? o.usd?.() || 0 : qUsd(); return cur === 'usd' ? (u ?? (n != null && qu ? n * qu : null)) : (n ?? (u != null && qu ? u / qu : null)) }
    function build(sec, unit, cur) {
      const cov = st.cover, H = (sec >= 60 || jupOn()) && !cov?.complete ? histOf(sec, cur) : null
      const kc = cov ? Math.floor(cov.from / 1000 / sec) * sec : Infinity
      const out = H ? H.bars.filter((b) => b.time < kc).map((b) => ({ ...b })) : []
      const hLast = out.length ? out[out.length - 1].time : -Infinity, hAt = H && !cov ? H.at / 1000 - 5 : 0
      const own = new Set(); for (const t of ticks.values()) if (t.src === 'f') own.add(t.sig)
      // GeckoTerminal's trades only where the page's own (from the chain) are missing
      const list = [...ticks.values()].filter((t) => t.src !== 'g' || !(own.has(t.sig) || (cov && t.t >= cov.from))).sort((a, b) => a.t - b.t || (a.o || 0) - (b.o || 0))
      // view only: DexScreener's price moves the last bar between GeckoTerminal reads (1m and up)
      if (poll && sec >= 60 && (!list.length || poll.t > list[list.length - 1].t)) list.push(poll)
      for (const t of list) {
        const p = tpx(t, cur); if (!(p > 0)) continue
        const s = t.t / 1000, k = Math.floor(s / sec) * sec; if (k < hLast) continue
        const v = t.poll || (k === hLast && s <= hAt) ? 0 : tpx(t, cur, 'v') || 0, last = out[out.length - 1]
        if (last && last.time === k) { last.high = Math.max(last.high, p); last.low = Math.min(last.low, p); last.close = p; last.volume = (last.volume || 0) + v }
        else if (!last || k > last.time) { if (t.poll && last && Math.abs(p - last.close) <= last.close * 1e-9) continue; const op = last ? last.close : tpx(t, cur, 'p0') || p; out.push({ time: k, open: op, high: Math.max(op, p), low: Math.min(op, p), close: p, volume: v }) }
      }
      for (let i = 1; i < out.length; i++) { const b = out[i], op = out[i - 1].close; b.open = op; if (op > b.high) b.high = op; if (op < b.low) b.low = op }
      const f = unit === 'mc' ? st.supply || 0 : 1
      if (!f) return []
      return out.slice(-5000).map((b) => ({ time: b.time, open: b.open * f, high: b.high * f, low: b.low * f, close: b.close * f, volume: b.volume || 0 }))
    }
    // tell every subscriber: changed / new last bars as ticks, anything else as "reset" (the chart asks getBars again)
    function emit() {
      if (emitT) return
      emitT = setTimeout(() => {
        emitT = 0
        for (const s of subs.values()) {
          const nb = build(s.sec, s.unit, s.cur), pb = s.last; s.last = nb
          let tail = pb.length > 0 && nb.length >= pb.length && nb[pb.length - 1].time === pb[pb.length - 1].time
          if (tail) for (let i = 0; i < pb.length - 1; i++) if (!sameBar(pb[i], nb[i])) { tail = false; break }
          if (tail) { for (let i = pb.length - 1; i < nb.length; i++) if (i >= pb.length || !sameBar(pb[i], nb[i])) s.onTick({ ...nb[i], time: nb[i].time * 1000 }) }
          else if (pb.length || nb.length) s.onReset?.()
        }
        fire('bars')
      }, 120)
    }
    async function locate() { try { const r = await resolve({ address: st.token, chain: st.chain, kind: 'token', family: st.chain === 'solana' ? 'sol' : 'evm' }); if (r?.pair) { usePair(r.pair); fire('pair'); emit() } } catch {} }
    async function lost() {   // the pair address is not a GeckoTerminal pool: the token's best pool there, else wait a minute
      if (!fellBack) { fellBack = true; try { const b = (await pools(st.net, st.token))[0]; if (b?.address && b.address !== st.pool) { st.pool = b.address; due.gtr = 0; due.hist = {}; return } } catch {} }
      noGt = Date.now()
    }
    // Jupiter candles: the whole history first (up to 1000 bars), then only the newest 60, merged over the end
    function loadJup(sec, cur) {
      sec = realSec(sec); const k = sec + '|' + cur; if (busy['h' + k]) return busy['h' + k]
      return (busy['h' + k] = (async () => {
        try {
          const H = hist[k]?.gt ? null : hist[k], fresh = await jupCandles(st.token, sec, cur, { n: H ? 60 : 1000 })
          if (H && fresh.length) { const t0 = fresh[0].time; hist[k] = { bars: [...H.bars.filter((b) => b.time < t0), ...fresh].slice(-3000), at: Date.now() } }
          else if (!H && (fresh.length || !hist[k])) hist[k] = { bars: fresh, at: Date.now() }   // GeckoTerminal's stay on screen until these are here
          else if (H) H.at = Date.now()
          delete histFail[k]
        } catch { if (!hist[k]) histFail[k] = true; due.hist[k] = Date.now() + 8000 }
        finally { busy['h' + k] = null; emit() }
      })())
    }
    function loadJt() {
      if (busy.jt) return busy.jt
      return (busy.jt = (async () => {
        try { const t = await jupToken(st.token, 5000); if (t) { const was = st.jup; useJt(t); fire('pair'); if (was !== 'ok') emit() } else if (st.jup === 'pending') { st.jup = 'none'; fire('pair'); emit() } }
        catch { if (st.jup === 'pending') { st.jup = 'none'; fire('pair') } if (st.jup === 'none' && jtTries++ < 6) due.jt = Date.now() + 3000 }   // busy, not unknown: asked again soon
        finally { busy.jt = null }
      })())
    }
    function loadJupTrades() {
      if (busy.jtx) return busy.jtx
      return (busy.jtx = (async () => {
        try {
          const list = await jupTrades(st.token)
          for (const t of list) gtMap.set(t.id, t)
          st.trades = [...gtMap.values()].sort((a, b) => b.t - a.t || b.blk - a.blk).slice(0, 400)
          if (gtMap.size > 1200) { gtMap.clear(); for (const t of st.trades) gtMap.set(t.id, t) }
          if (st.trades[0]) st.lastTrade = Math.max(st.lastTrade, st.trades[0].t)
          st.gtOnce = true; st.tradesSrc = 'Jupiter'; fire('trades')
        } catch {} finally { st.gtTried = true; busy.jtx = null }
      })())
    }
    function loadHist(sec, cur) {
      if (jupOn()) return loadJup(sec, cur)
      const k = sec + '|' + cur; if (busy['h' + k]) return busy['h' + k]
      due.hist[k] = Date.now() + 45000
      return (busy['h' + k] = (async () => {
        try {
          const sol = viaUsd() && cur === 'native', b = await ohlcv(st.net, st.pool, sec, sol ? 'usd' : cur, st.token)
          if (sol && b.length) { const at = await series(WSOL, 'usd', b[0].time * 1000).catch(() => null); for (const x of b) { const r = at?.(x.time * 1000) || o.usd?.(); if (!(r > 0)) throw new Error('no SOL price'); for (const f of ['open', 'high', 'low', 'close']) x[f] /= r } }
          if (jupOn()) return; hist[k] = { bars: b, at: Date.now() }; delete histFail[k] }
        catch (e) { if (e?.status === 404) await lost(); else { if (!hist[k]) histFail[k] = true; due.hist[k] = Date.now() + 20000 } }
        finally { busy['h' + k] = null; emit() }
      })())
    }
    function loadTrades() {
      if (busy.gtr) return busy.gtr
      due.gtr = Date.now() + 15000
      return (busy.gtr = (async () => {
        try {
          const list = await trades(st.net, st.pool, st.token); if (jupOn()) return
          for (const t of list) { if (!ticks.has('g:' + t.id)) gCount++; ticks.set('g:' + t.id, { t: t.t, pu: t.pu, pn: t.pn, vu: t.vu, vn: t.vn, sig: t.sig, o: t.blk, src: 'g' }) }
          if (gCount > 4000) { for (const [k, t] of ticks) { if (gCount <= 3000) break; if (t.src === 'g') { ticks.delete(k); gCount-- } } }
          for (const t of list) gtMap.set(t.id, t)
          st.trades = [...gtMap.values()].sort((a, b) => b.t - a.t || b.blk - a.blk).slice(0, 400)
          if (gtMap.size > 1200) { gtMap.clear(); for (const t of st.trades) gtMap.set(t.id, t) }
          if (o.poll && st.trades[0]) st.lastTrade = Math.max(st.lastTrade, st.trades[0].t)
          st.gtOnce = true; st.tradesSrc = 'GeckoTerminal'; fire('trades')
        } catch (e) { if (e?.status === 404) await lost(); else due.gtr = Date.now() + 20000 }
        finally { st.gtTried = true; busy.gtr = null; emit() }
      })())
    }
    async function pricePoll() {
      try {
        const p = await pair(st.chain, st.pair.pairAddress); if (!p || jupOn()) return
        usePair(p); st.pxAt = Date.now()
        const pu = +p.priceUsd, pn = +p.priceNative; if (pu > 0) poll = { t: Date.now(), pu, pn: pn > 0 ? pn : null, poll: true }
        fire('pair'); emit()
      } catch {}
    }
    function tick() {
      const now = Date.now(), slow = document.hidden ? 3 : 1
      // Solana: Jupiter first. Its token facts every 15 s; the open timeframe's newest candles every 3 s (view only) or 15 s
      // (the page streams this coin's trades), its trades every 5 s (view only); nothing while the tab is hidden
      if (st.chain === 'solana') {
        if (!busy.jt && now >= due.jt) { due.jt = now + (st.jup === 'none' ? 30000 : o.poll ? 5000 : 15000) * slow; loadJt() }
        if (st.jup === 'pending') return
        if (jupOn()) {
          if (!st.pair && !busy.res && now >= due.res && resTries < 6) { resTries++; due.res = now + 60000; busy.res = locate().finally(() => (busy.res = null)) }   // the DexScreener link, when listed
          if (document.hidden || st.cover?.complete) return
          const every = o.refresh?.() ?? (o.poll ? 3000 : 15000)
          for (const s of subs.values()) { const k = realSec(s.sec) + '|' + s.cur; if (!busy['h' + k] && now >= (due.hist[k] || 0)) { due.hist[k] = now + every; loadJup(s.sec, s.cur) } }
          if (o.poll && !busy.jtx && now >= due.jtx) { due.jtx = now + 5000; loadJupTrades() }
          return
        }
      }
      if (!st.pool && !busy.res && now >= due.res) { resTries++; due.res = now + (resTries < 20 ? 30000 : 120000); busy.res = locate().finally(() => (busy.res = null)) }
      if (o.poll && st.pair && !busy.px && now >= due.px) { due.px = now + 5000 * slow; busy.px = pricePoll().finally(() => (busy.px = null)) }
      if (!st.pool) return
      if (noGt) { if (now - noGt < 60000) return; noGt = 0; fellBack = false }
      if (st.cover?.complete) return   // every trade since creation is on the page: GeckoTerminal is not needed
      for (const s of subs.values()) if (s.sec >= 60) { const k = s.sec + '|' + s.cur; if (!busy['h' + k] && now >= (due.hist[k] || 0)) { loadHist(s.sec, s.cur); due.hist[k] = now + 45000 * slow } }
      if (!busy.gtr && now >= due.gtr && (o.poll || (!st.gtOnce && !st.cover))) { loadTrades(); due.gtr = now + 20000 * slow }
    }
    // before the first bars: the first lookup, then GeckoTerminal for this timeframe (12 s at most; later data resets the chart)
    async function ensure(sec, cur) {
      const tmo = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 12000))])
      if (st.chain === 'solana' && st.jup === 'pending') await tmo(loadJt())
      if (jupOn()) { if (st.cover?.complete) return; const k = realSec(sec) + '|' + cur; if (!hist[k] && !histFail[k]) await tmo(loadJup(sec, cur)); return }
      if (!st.pool && busy.res) await tmo(busy.res)
      if (!st.pool || noGt || st.cover?.complete) return
      if (sec >= 60) { const k = sec + '|' + cur; if (!hist[k] && !histFail[k]) await tmo(loadHist(sec, cur)) }
      else if (!st.gtOnce && !st.cover) await tmo(loadTrades())
    }
    const SUPPORTED = RES.map((r) => r.res)
    const api = {
      state: st, usd: qUsd, bars: build,
      addTicks(list) { for (const t of list || []) if (t && t.id && isFinite(t.t)) { ticks.set('f:' + t.id, { ...t, src: 'f' }); st.lastTrade = Math.max(st.lastTrade, t.t) } emit() },
      setCover(c) { st.cover = c && isFinite(c.from) ? { from: c.from, complete: !!c.complete } : null; emit() },
      on(fn) { fns.add(fn); return () => fns.delete(fn) },
      start() { if (!timer) { timer = setInterval(tick, 1000); tick() } return api },
      stop() { clearInterval(timer); timer = 0; clearTimeout(emitT); emitT = 0; subs.clear(); fns.clear() },
      // TradingView datafeed (JS API): symbols are '<mc|price>:<usd|native>'
      onReady(cb) { setTimeout(() => cb({ supported_resolutions: SUPPORTED, supports_marks: false, supports_timescale_marks: false, supports_time: true, exchanges: [], symbols_types: [{ name: 'crypto', value: 'crypto' }] }), 0) },
      searchSymbols(q, ex, type, cb) { cb([]) },
      resolveSymbol(name, ok, bad) {
        const [u, c] = String(name || 'mc:usd').split(':'), unit = u === 'price' ? 'price' : 'mc', cur = c === 'native' ? 'native' : 'usd', p = st.pair, sym = p?.baseToken?.symbol || st.jt?.symbol || ''
        const px = +p?.priceUsd || st.jt?.usdPrice || 0, scale = Math.min(1e18, 10 ** Math.max(2, (px > 0 && unit === 'price' ? Math.ceil(-Math.log10(px)) : 0) + 4))
        setTimeout(() => ok({ name: (sym ? sym + ' ' : '') + (unit === 'mc' ? 'MC' : 'Price'), ticker: String(name), full_name: String(name), description: (p?.baseToken?.name || sym || st.token) + (unit === 'mc' ? ' market cap' : ' price') + ' in ' + (cur === 'usd' ? 'USD' : st.qsym),
          type: 'crypto', session: '24x7', timezone: 'Etc/UTC', exchange: p?.dexId || '', listed_exchange: p?.dexId || '', format: 'price', minmov: 1, pricescale: scale,
          has_intraday: true, has_seconds: true, seconds_multipliers: ['1', '5', '15'], intraday_multipliers: ['1', '5', '15', '60', '240'], has_daily: true, daily_multipliers: ['1'], has_empty_bars: false,
          supported_resolutions: SUPPORTED, volume_precision: 2, data_status: 'streaming', _unit: unit, _cur: cur }), 0)
      },
      async getBars(info, res, per, ok, bad) {
        try {
          const sec = secOf(res); await ensure(sec, info._cur)
          const from = per?.from ?? 0, to = per?.to ?? Infinity, out = build(sec, info._unit, info._cur).filter((b) => b.time >= from && b.time < to).map((b) => ({ ...b, time: b.time * 1000 }))
          ok(out, { noData: !out.length })
        } catch (e) { bad?.(String(e?.message || e)) }
      },
      subscribeBars(info, res, onTick, guid, onReset) { const sec = secOf(res); subs.set(guid, { sec, unit: info._unit, cur: info._cur, onTick, onReset, last: build(sec, info._unit, info._cur) }); tick() },
      unsubscribeBars(guid) { subs.delete(guid) },
    }
    return api
  }

  window.DzzChart = { load, create, feed, fmt, RES, secOf, resOf, data: { resolve, parse, pair, pools, ohlcv, trades, jupToken, jupCandles, jupTrades, series, explorer, netOf, chainName, gt, ds }, UP, DN }
})()
