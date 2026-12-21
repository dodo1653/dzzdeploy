// dzz coin page (#coin/<mint>): Axiom's token page. Opens at once from what Trenches already knows about the coin (no fades, no
// slides), then fills in as data arrives (grey placeholders until then).
//   Header   picture, ticker, name, age, CA, socials; market cap, ATH, price, liquidity, supply, holders, fees paid, bonding curve
//   Chart    DzzChart (TradingView Lightweight Charts) on Jupiter's candles: timeframes, USD / SOL, MarketCap / Price, hide marks,
//            first candle, reset, image, full screen; range buttons 1d 5d 1m 3m; your trades and the dev's as B / S marks
//   Trades   every trade (Jupiter, every 2 s): amount, MC, trader, age; All / Mine / Tracked (your dzz wallets) / Dev; 5m stats
//   Bottom   Positions (your dzz wallets), Holders, Top traders, Dev tokens; All / Mine / Dev
//   Side     Buy / Sell (instant presets, 0.02 0.05 0.07 0.1 SOL and 10 25 50 100 %, editable), the quick-buy wallet(s) from
//            Trenches, Bought / Sold / Holding / PnL; Token info (Top 10, Dev, Snipers, Insiders, Bundlers, LP burned, Holders,
//            Traders, Dex paid), CA, dev, Token check, hide coin / dev
// DATA (Jupiter datapi, public, CORS open): /v1/assets/search?query=<mint> (figures, every 5 s), /v1/txs/<mint>?limit=100 (trades,
//   every 2 s), /v1/holders/<mint> (holders + count, every 15 s while shown), /v1/top-pnl-per-asset?assetId=<mint> (top traders,
//   30 s while shown), /v1/dev/stats/<dev> (dev tokens, once), /v2/charts/<mint>?interval=1_HOUR&type=mcap (ATH, once);
//   candles through DzzChart.feed (Jupiter /v2/charts). Trades and holdings go through DzzTrade (keys stay in this page); no fee /
//   tip / slippage settings (buy 20 %, sell 30 %, the engine's lowest landing tip).
// API: window.DzzCoin { open(mint), current(), prefetch(mint), walletChanged() }
;(() => {
  if (window.DzzCoin) return
  const API = 'https://datapi.jup.ag', PKEY = 'dzz-coin-presets'
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const now = () => Date.now()
  const TR = () => window.DzzTrenches
  const F = () => TR()?.fmt || {}
  const ic = (n, c) => TR()?.ic?.(n, c) || ''
  const solUsd = () => window.dzzSolUsd || 0
  const SOLM = '<img class="solm trx-sol" src="/assets/venues/sol.svg" alt="SOL">'
  const get = (path, ms = 8000) => fetch(API + path, { signal: AbortSignal.timeout(ms) }).then((r) => { if (!r.ok) throw new Error('jupiter ' + r.status); return r.json() })
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d } catch { return d } }
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
  const TFS = [['1S', '1s'], ['5S', '5s'], ['15S', '15s'], ['1', '1m'], ['5', '5m'], ['15', '15m'], ['60', '1h'], ['240', '4h'], ['1D', '1D']]
  const RANGES = [['1d', 86400, '5'], ['5d', 5 * 86400, '15'], ['1m', 30 * 86400, '60'], ['3m', 90 * 86400, '240']]

  const CSS = `
.view[data-view="coin"] { padding-top: 8px; animation: none !important; }
html.cx-on .main { padding-bottom: 0 !important; }
.cx { --b: #26262b; --b2: #2c2c31; --bg: #101014; --strip: #18181c; --pk: #ec397a; --g: #2fd189; --r: #f2546a; --bl: #5aa9ff; --a: #f0be5e; display: flex; flex-direction: column; gap: 8px; height: var(--cxh, calc(100vh - 110px)); min-height: 520px; font-variant-numeric: tabular-nums; }
.cx *, .cx *::before, .cx *::after { transition: none !important; animation: none !important; }
.cx [hidden] { display: none !important; }
.cx button { font-family: var(--ui); }
.cx-hd { flex: none; display: flex; align-items: center; gap: 18px; min-height: 50px; padding: 0 14px 0 8px; border: 1px solid var(--b); border-radius: 8px; background: var(--bg); overflow: hidden; }
.cx-back { flex: none; width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--b2); border-radius: 7px; background: none; color: var(--t2); cursor: pointer; } .cx-back:hover { color: var(--ink); }
.cx-id { flex: none; display: flex; align-items: center; gap: 10px; min-width: 0; max-width: 360px; }
.cx-pic { position: relative; width: 42px; height: 42px; flex: none; }
.cx-pic .cx-av { width: 42px; height: 42px; border-radius: 6px; overflow: hidden; background: #16171a; display: grid; place-items: center; color: var(--t3); font: 600 13px var(--ui); border: 2px solid var(--pc, #333); box-sizing: border-box; }
.cx-pic .cx-av img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cx-pic i { position: absolute; right: -4px; bottom: -4px; width: 15px; height: 15px; border-radius: 50%; overflow: hidden; border: 1.5px solid var(--bg); background: var(--bg); } .cx-pic i img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cx-nm { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cx-nm .l1 { display: flex; align-items: baseline; gap: 7px; min-width: 0; } .cx-nm .l1 b { font: 600 16px/20px var(--ui); color: var(--ink); white-space: nowrap; } .cx-nm .l1 span { font: 400 13px/20px var(--ui); color: #6c7175; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cx-nm .l2 { display: flex; align-items: center; gap: 8px; font: 500 12px/16px var(--ui); color: #8a8f93; white-space: nowrap; } .cx-nm .l2 .ag { color: var(--g); font-weight: 600; }
.cx-nm .l2 a, .cx-nm .l2 button { color: #8a8f93; display: inline-grid; place-items: center; border: 0; background: none; padding: 0; cursor: pointer; text-decoration: none; } .cx-nm .l2 a:hover, .cx-nm .l2 button:hover { color: var(--ink); }
.cx-nm .l2 .cx-ca { font: 500 11.5px var(--mono); display: inline-flex; gap: 4px; align-items: center; color: #8a8f93; }
.cx-mc { flex: none; font: 600 24px/28px var(--ui); color: var(--ink); letter-spacing: -.01em; }
.cx-figs { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 16px; overflow: hidden; }
.cx-f { flex: none; display: flex; flex-direction: column; gap: 2px; } .cx-f span { font: 500 11.5px/14px var(--ui); color: #6c7175; white-space: nowrap; } .cx-f b { font: 600 13px/16px var(--ui); color: var(--ink); white-space: nowrap; } .cx-f b.g { color: var(--g); } .cx-f b.r { color: var(--r); }
.cx-hact { flex: none; display: flex; gap: 6px; }
.cx-ib { height: 30px; padding: 0 10px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--b2); border-radius: 7px; background: #101113; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; white-space: nowrap; } .cx-ib:hover { color: var(--ink); }
.cx-ib.cx-acc { color: var(--bl); border-color: rgba(90,169,255,.35); }
.cx-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 260px 300px; grid-template-rows: minmax(0, 1fr) 268px; gap: 8px; }
.cx-pane { min-width: 0; min-height: 0; display: flex; flex-direction: column; border: 1px solid var(--b); border-radius: 8px; background: var(--bg); overflow: hidden; }
.cx-chart { grid-column: 1; grid-row: 1; } .cx-trades { grid-column: 2; grid-row: 1; } .cx-tabs { grid-column: 1 / 3; grid-row: 2; } .cx-side { grid-column: 3; grid-row: 1 / 3; border: 0; background: none; gap: 8px; overflow: auto; scrollbar-width: thin; }
.cx-bar { flex: none; display: flex; align-items: center; gap: 2px; height: 30px; padding: 0 6px; border-bottom: 1px solid var(--b); overflow: hidden; white-space: nowrap; background: var(--strip); }
.cx-bar .sep { width: 1px; height: 16px; background: var(--b2); margin: 0 6px; flex: none; }
.cx-bar button { height: 26px; min-width: 26px; padding: 0 7px; border: 0; border-radius: 5px; background: none; color: #8a8f93; font: 500 12.5px var(--ui); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; flex: none; }
.cx-bar button:hover { color: var(--ink); background: rgba(255,255,255,.05); } .cx-bar button.on { color: var(--ink); } .cx-bar button.acc { color: var(--pk); }
.cx-bar .sp { flex: 1; }
.cx-tf { height: 26px; border: 0; border-radius: 5px; background: none; color: var(--ink); font: 600 12.5px var(--ui); padding: 0 4px; cursor: pointer; outline: 0; } .cx-tf:hover { background: rgba(255,255,255,.05); } .cx-tf option { background: #121316; }
.cx-cbox { position: relative; flex: 1; min-height: 0; }
.cx-cbox .dzc { position: absolute; inset: 0; }
.cx-rng { flex: none; display: flex; align-items: center; gap: 2px; height: 28px; padding: 0 6px; border-top: 1px solid var(--b); }
/* the chart in Axiom's look (this page's chart only): mono candles, faint grid, its legend colours */
.cx .dzc, .cx .dzc-st { background: #101014 !important; } .cx .dzc-foot { border-top-color: #26262b; }
.cx .dzc-leg strong { color: #d1d4dc; font-weight: 500; } .cx .dzc-leg em { color: #868993; }
.cx .dzc-leg span b, .cx .dzc-leg .dzc-u b, .cx .dzc-leg .dzc-d b, .cx .dzc-leg .dzc-u, .cx .dzc-leg .dzc-d { color: #d1d4dc; }
.cx .dzc-leg strong::after { content: ''; display: inline-block; width: 8px; height: 8px; margin: 0 2px 0 9px; border-radius: 50%; background: #2fd189; box-shadow: 0 0 0 3px rgba(47,209,137,.18); vertical-align: 0; }
.cx-rng button { height: 22px; padding: 0 7px; border: 0; border-radius: 4px; background: none; color: #8a8f93; font: 500 12px var(--ui); cursor: pointer; } .cx-rng button:hover { color: var(--ink); } .cx-rng button.on { color: var(--ink); background: rgba(255,255,255,.06); }
.cx-rng small { margin-left: auto; color: #5c6166; font: 500 11px var(--ui); }
.cx-sk { background: #141518; border-radius: 4px; }
.cx-skel { position: absolute; inset: 14px; display: grid; grid-template-rows: 18px 1fr; gap: 12px; } .cx-skel div:last-child { background: linear-gradient(180deg, transparent, #121316); border-radius: 6px; }
.cx-st { flex: none; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 8px 10px; border-bottom: 1px solid var(--b); }
.cx-st div { display: flex; flex-direction: column; gap: 1px; min-width: 0; } .cx-st span { font: 500 11px var(--ui); color: #6c7175; } .cx-st b { font: 600 12px var(--ui); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .cx-st b.g { color: var(--g); } .cx-st b.r { color: var(--r); }
.cx-tt { flex: none; display: flex; gap: 2px; height: 30px; align-items: center; padding: 0 6px; border-bottom: 1px solid var(--b); background: var(--strip); }
.cx-tt button { height: 24px; padding: 0 8px; border: 0; border-radius: 5px; background: none; color: #8a8f93; font: 500 12px var(--ui); cursor: pointer; } .cx-tt button:hover { color: var(--ink); } .cx-tt button.on { color: var(--ink); background: rgba(255,255,255,.06); }
.cx-tt .sp { flex: 1; } .cx-tt small { color: #5c6166; font: 500 11px var(--ui); padding-right: 4px; }
.cx-th, .cx-tr { display: grid; grid-template-columns: 70px 58px minmax(0, 1fr) 34px; gap: 6px; align-items: center; padding: 0 10px; }
.cx-th { flex: none; height: 26px; font: 500 11px var(--ui); color: #6c7175; border-bottom: 1px solid var(--b); } .cx-th span:last-child, .cx-tr span:last-child { text-align: right; }
.cx-tl { flex: 1; min-height: 0; overflow: auto; scrollbar-width: thin; scrollbar-color: #26282d transparent; }
.cx-tr { height: 22px; font: 500 12px var(--ui); color: #c8ccce; } .cx-tr:hover { background: #131417; }
.cx-tr .b, .cx-tr .s { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; } .cx-tr .b { color: var(--g); } .cx-tr .s { color: var(--r); } .cx-tr .w { color: #8a8f93; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 500 11.5px var(--mono); } .cx-tr .w a { color: inherit; text-decoration: none; } .cx-tr .w a:hover { color: var(--ink); }
.cx-tr .w em { font-style: normal; font: 600 9.5px var(--ui); padding: 1px 4px; border-radius: 3px; margin-left: 4px; background: rgba(90,169,255,.14); color: var(--bl); } .cx-tr .w em.dev { background: rgba(240,190,94,.14); color: var(--a); }
.cx-tr .ag { color: #6c7175; font-size: 11.5px; }
.cx-tr.mine { background: rgba(90,169,255,.06); }
.cx-empty { padding: 26px 12px; text-align: center; color: #6c7175; font: 400 12.5px var(--ui); }
.cx-skr { padding: 10px; display: grid; gap: 7px; } .cx-skr div { height: 14px; }
.cx-tabs .cx-tt { height: 34px; }
.cx-tabs .cx-tt button { height: 28px; font-size: 13px; padding: 0 10px; } .cx-tabs .cx-tt button b { font-weight: 500; color: #6c7175; margin-left: 3px; }
.cx-chips { display: inline-flex; gap: 2px; margin-left: 6px; } .cx-chips button { height: 24px !important; font-size: 12px !important; border: 1px solid transparent !important; } .cx-chips button.on { border-color: var(--b2) !important; }
.cx-tb { flex: 1; min-height: 0; overflow: auto; scrollbar-width: thin; scrollbar-color: #26282d transparent; }
.cx-tbl { width: 100%; border-collapse: separate; border-spacing: 0; font: 500 12.5px var(--ui); color: #c8ccce; }
.cx-tbl th { position: sticky; top: 0; height: 28px; padding: 0 10px; background: #0e0f11; border-bottom: 1px solid var(--b); font: 500 11px var(--ui); color: #6c7175; text-align: right; white-space: nowrap; z-index: 1; } .cx-tbl th:nth-child(-n+2) { text-align: left; }
.cx-tbl td { height: 32px; padding: 0 10px; border-bottom: 1px solid #141518; text-align: right; white-space: nowrap; } .cx-tbl td:nth-child(-n+2) { text-align: left; }
.cx-tbl tr:hover td { background: #121316; } .cx-tbl .n { color: #6c7175; width: 24px; } .cx-tbl .w { font: 500 12px var(--mono); color: #c8ccce; } .cx-tbl .w a { color: inherit; text-decoration: none; } .cx-tbl .w a:hover { color: var(--ink); }
.cx-tbl .w em { font-style: normal; font: 600 9.5px var(--ui); padding: 1px 4px; border-radius: 3px; margin-left: 5px; background: rgba(90,169,255,.14); color: var(--bl); } .cx-tbl .w em.dev { background: rgba(240,190,94,.14); color: var(--a); }
.cx-tbl .g { color: var(--g); } .cx-tbl .r { color: var(--r); } .cx-tbl .m { color: #6c7175; } .cx-tbl .sub { display: block; font: 500 10.5px var(--ui); color: #6c7175; }
.cx-tbl .bar { display: inline-block; width: 46px; height: 3px; border-radius: 2px; background: #1f2125; vertical-align: middle; margin-left: 6px; position: relative; overflow: hidden; } .cx-tbl .bar i { position: absolute; inset: 0 auto 0 0; background: var(--bl); }
.cx-tbl .tk { display: inline-flex; align-items: center; gap: 8px; } .cx-tbl .tk img { width: 22px; height: 22px; border-radius: 4px; object-fit: cover; } .cx-tbl .tk a { color: var(--ink); text-decoration: none; font-weight: 600; } .cx-tbl .tk a:hover { text-decoration: underline; }
.cx-tbl button { height: 24px; padding: 0 9px; border: 1px solid #3a1d24; border-radius: 6px; background: rgba(242,84,106,.08); color: var(--r); font: 600 11.5px var(--ui); cursor: pointer; }
.cx-card { flex: none; border: 1px solid var(--b); border-radius: 8px; background: var(--bg); }
.cx-trade { padding: 10px; display: flex; flex-direction: column; gap: 9px; }
.cx-bs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 3px; border-radius: 8px; background: #121316; }
.cx-bs button { height: 30px; border: 0; border-radius: 6px; background: none; color: #8a8f93; font: 600 13px var(--ui); cursor: pointer; } .cx-bs button.on.b { background: rgba(47,209,137,.16); color: var(--g); } .cx-bs button.on.s { background: rgba(242,84,106,.16); color: var(--r); }
.cx-lab { display: flex; align-items: center; justify-content: space-between; font: 500 12px var(--ui); color: #8a8f93; } .cx-lab button { border: 0; background: none; color: #6c7175; font: 500 11.5px var(--ui); cursor: pointer; padding: 0; } .cx-lab button:hover { color: var(--ink); }
.cx-pre { display: grid; grid-template-columns: repeat(4, 1fr); gap: 0; border: 1px solid var(--b2); border-radius: 7px; overflow: hidden; }
.cx-pre button, .cx-pre input { height: 34px; border: 0; border-left: 1px solid var(--b2); background: #0e0f11; color: var(--g); font: 600 13px var(--ui); cursor: pointer; text-align: center; min-width: 0; outline: 0; } .cx-pre > :first-child { border-left: 0; }
.cx-pre.s button, .cx-pre.s input { color: var(--r); } .cx-pre button:hover { background: #15161a; } .cx-pre button:disabled { opacity: .5; cursor: progress; }
.cx-pre input { color: var(--ink); cursor: text; }
.cx-amt { display: flex; align-items: center; height: 34px; border: 1px solid var(--b2); border-radius: 7px; background: #0e0f11; padding: 0 10px; gap: 6px; color: #8a8f93; font: 500 12px var(--ui); }
.cx-amt input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: var(--ink); font: 600 13px var(--ui); text-align: right; }
.cx-go { height: 38px; border: 0; border-radius: 8px; font: 600 13.5px var(--ui); cursor: pointer; color: #04140c; background: var(--g); } .cx-go.s { background: var(--r); color: #1a0508; } .cx-go:disabled { opacity: .55; cursor: progress; } .cx-go:hover { filter: brightness(1.08); }
.cx-wal { display: flex; align-items: center; gap: 6px; height: 30px; padding: 0 8px; border: 1px solid var(--b2); border-radius: 7px; background: #0e0f11; color: var(--t2); font: 500 12px var(--ui); cursor: pointer; } .cx-wal span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; } .cx-wal.none span { color: var(--a); } .cx-wal b { color: var(--ink); }
.cx-pnl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding-top: 8px; border-top: 1px solid var(--b); }
.cx-pnl div { display: flex; flex-direction: column; gap: 2px; min-width: 0; } .cx-pnl span { font: 500 11px var(--ui); color: #6c7175; } .cx-pnl b { font: 600 12.5px var(--ui); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .cx-pnl b.g { color: var(--g); } .cx-pnl b.r { color: var(--r); }
.cx-note { font: 400 11px/15px var(--ui); color: #5c6166; }
.cx-info { padding: 10px; display: flex; flex-direction: column; gap: 9px; }
.cx-info h4 { margin: 0; font: 600 13px var(--ui); color: var(--ink); display: flex; justify-content: space-between; align-items: center; }
.cx-ig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.cx-ig div { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 8px 4px; border: 1px solid var(--b); border-radius: 7px; background: #0e0f11; min-width: 0; }
.cx-ig b { font: 600 13px var(--ui); color: var(--ink); white-space: nowrap; } .cx-ig b.g { color: var(--g); } .cx-ig b.r { color: var(--r); } .cx-ig span { font: 500 10.5px var(--ui); color: #6c7175; white-space: nowrap; }
.cx-kv { display: flex; align-items: center; gap: 8px; height: 28px; padding: 0 8px; border: 1px solid var(--b); border-radius: 7px; background: #0e0f11; font: 500 11.5px var(--mono); color: #c8ccce; }
.cx-kv span { font: 500 11px var(--ui); color: #6c7175; min-width: 26px; } .cx-kv code { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: inherit; }
.cx-kv button { border: 0; background: none; color: #6c7175; cursor: pointer; padding: 0; display: grid; place-items: center; } .cx-kv button:hover { color: var(--ink); }
.cx-btns { display: flex; gap: 6px; flex-wrap: wrap; } .cx-btns .cx-ib { flex: 1; justify-content: center; }
@media (max-width: 1280px) { .cx-body { grid-template-columns: minmax(0, 1fr) 260px 290px; } .cx-figs { gap: 14px; } }
@media (max-width: 1100px) { .cx-body { grid-template-columns: minmax(0, 1fr) 280px; grid-template-rows: 460px 300px auto; } .cx-side { grid-column: 1 / 3; grid-row: 3; } .cx { height: auto; } }
`

  // ---------------------------------------------------------------- state
  let P = null, S = null, built = false, timers = [], chartApi = null, feedObj = null
  const presets = () => { const p = lsGet(PKEY, null) || {}; return { buy: Array.isArray(p.buy) && p.buy.length === 4 ? p.buy : [0.02, 0.05, 0.07, 0.1], sell: Array.isArray(p.sell) && p.sell.length === 4 ? p.sell : [10, 25, 50, 100], amt: p.amt || '', pct: p.pct || '' } }
  const chartPref = () => ({ tf: '1S', unit: 'mc', cur: 'usd', marks: true, ...lsGet('dzz-coin-chart', {}) })

  function build() {
    if (built) return true
    const view = document.querySelector('.view[data-view="coin"]'); if (!view) return false
    built = true
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st)
    TR()?.sprite?.()
    return true
  }
  const ownWallets = () => TR()?.solWallets?.() || []
  const mineSet = () => { const s = new Set((TR()?.picked?.() || []).map((w) => w.publicKey)); if (typeof sol === 'string' && sol) s.add(sol); return s }   // eslint-disable-line no-undef
  const trackedSet = () => new Set(ownWallets().map((w) => w.publicKey))
  const walletName = (a) => ownWallets().find((w) => w.publicKey === a)?.name || ''

  // ---------------------------------------------------------------- open
  function open(mint) {
    if (!build()) return
    if (S?.mint === mint) { place(); return }
    close()
    const t = TR()?.token?.(mint) || null
    S = { mint, t, a: t?.j || null, trades: new Map(), list: [], tab: 'all', btab: 'hold', chip: 'all', side: 'buy', holders: null, hcount: null, top: null, devTokens: null, devStats: null, hold: {}, ath: null, edit: false, at: now(), dueH: 0, dueT: 0 }
    document.documentElement.classList.add('cx-on')
    render()
    place()
    // fill in
    refresh(); trades(); athLoad()
    timers.push(setInterval(() => { if (!document.hidden) trades() }, 2000))
    timers.push(setInterval(() => { if (!document.hidden) refresh() }, 5000))
    timers.push(setInterval(() => { if (!document.hidden) { paintTrades(); paintHead() } }, 1000))
    timers.push(setInterval(() => { if (!document.hidden) { bottom(); holdings() } }, 4000))
    bottom(); holdings()
    mountChart()
  }
  function close() {
    for (const t of timers) clearInterval(t); timers = []
    try { feedObj?.stop() } catch {} try { chartApi?.destroy() } catch {} feedObj = chartApi = null
    S = null; document.documentElement.classList.remove('cx-on')
  }
  function place() {
    const view = document.querySelector('.view[data-view="coin"]'); if (!view || !P) return
    if (P.parentElement !== view) view.replaceChildren(P)
    requestAnimationFrame(setH)
    const vt = $('viewTitle'); if (vt) vt.textContent = S?.t?.sym ? '$' + S.t.sym : 'Coin'
    document.title = 'dzz · ' + (S?.t?.sym ? '$' + S.t.sym : 'coin')
  }
  function setH() { if (!P?.isConnected) return; const top = P.getBoundingClientRect().top, bar = document.querySelector('.sbar')?.offsetHeight || 30; P.style.setProperty('--cxh', Math.max(560, Math.floor(innerHeight - top - bar - 8)) + 'px') }

  // ---------------------------------------------------------------- the shell (drawn at once from what Trenches knows)
  function render() {
    const f = F(), t = S.t || {}, pr = presets(), cp = chartPref()
    P = document.createElement('div'); P.className = 'cx'; P.id = 'cx'
    P.innerHTML = `
      <div class="cx-hd">
        <button type="button" class="cx-back" data-a="back" title="Back to Pulse">${ic('back')}</button>
        <div class="cx-id"><div class="cx-pic" id="cxPic"></div><div class="cx-nm"><div class="l1"><b id="cxSym"></b><span id="cxName"></span></div><div class="l2" id="cxL2"></div></div></div>
        <div class="cx-mc" id="cxMc"></div>
        <div class="cx-figs" id="cxFigs"></div>
        <div class="cx-hact"><button type="button" class="cx-ib" data-a="check">${ic('shield')}Check</button><button type="button" class="cx-ib cx-acc" data-a="share">${ic('share')}Share</button></div>
      </div>
      <div class="cx-body">
        <section class="cx-pane cx-chart">
          <div class="cx-bar" id="cxTools"><select class="cx-tf" id="cxTf" title="Timeframe">${TFS.map(([r, l]) => `<option value="${r}"${cp.tf === r ? ' selected' : ''}>${l}</option>`).join('')}</select><span class="sep"></span>
            <button type="button" data-a="marks" class="${cp.marks ? '' : 'on'}" title="Hide or show your and the dev's trade marks">${ic(cp.marks ? 'eye' : 'eyeoff')}Hide all</button><button type="button" data-a="first" title="Show from the first candle">First candle</button><span class="sep"></span>
            <button type="button" data-cur="usd" class="${cp.cur === 'usd' ? 'acc' : ''}">USD</button>/<button type="button" data-cur="native" class="${cp.cur === 'native' ? 'acc' : ''}">SOL</button><span class="sep"></span>
            <button type="button" data-unit="mc" class="${cp.unit === 'mc' ? 'acc' : ''}">MarketCap</button>/<button type="button" data-unit="price" class="${cp.unit === 'price' ? 'acc' : ''}">Price</button>
            <span class="sp"></span><button type="button" data-a="reset" title="Reset the view">${ic('back')}</button><button type="button" data-a="shot" title="Save the chart as an image">${ic('share')}</button><button type="button" data-a="full" title="Full screen">${ic('cols')}</button></div>
          <div class="cx-cbox" id="cxCbox"><div class="cx-skel"><div class="cx-sk" style="width:40%"></div><div></div></div></div>
          <div class="cx-rng" id="cxRng">${RANGES.map(([l]) => `<button type="button" data-rng="${l}">${l}</button>`).join('')}<small id="cxSrc">Jupiter</small></div>
        </section>
        <section class="cx-pane cx-trades">
          <div class="cx-st" id="cxSt"></div>
          <div class="cx-tt" id="cxTT"><button type="button" data-tt="all" class="on">All</button><button type="button" data-tt="mine">Mine</button><button type="button" data-tt="tracked" title="Your dzz wallets">Tracked</button><button type="button" data-tt="dev">Dev</button><span class="sp"></span><small id="cxTN"></small></div>
          <div class="cx-th"><span>Amount</span><span>MC</span><span>Trader</span><span>Age</span></div>
          <div class="cx-tl" id="cxTL"><div class="cx-skr">${'<div class="cx-sk"></div>'.repeat(12)}</div></div>
        </section>
        <section class="cx-pane cx-tabs">
          <div class="cx-tt" id="cxBT"><button type="button" data-bt="pos">Positions</button><button type="button" data-bt="hold" class="on">Holders<b id="cxHC"></b></button><button type="button" data-bt="top">Top traders</button><button type="button" data-bt="devt">Dev tokens<b id="cxDC"></b></button>
            <span class="cx-chips" id="cxChips"><button type="button" data-chip="all" class="on">All</button><button type="button" data-chip="mine">Mine</button><button type="button" data-chip="dev">Dev</button></span><span class="sp"></span><small id="cxBN"></small></div>
          <div class="cx-tb" id="cxTB"></div>
        </section>
        <aside class="cx-pane cx-side">
          <div class="cx-card cx-trade">
            <div class="cx-bs" id="cxBS"><button type="button" data-side="buy" class="b on">Buy</button><button type="button" data-side="sell" class="s">Sell</button></div>
            <div data-pane="buy"><div class="cx-lab"><span>Buy · SOL · one click buys</span><button type="button" data-a="edit">Edit</button></div>
              <div class="cx-pre" id="cxPB" style="margin-top:6px">${pr.buy.map((v, i) => `<button type="button" data-buy="${i}">${v}</button>`).join('')}</div>
              <div class="cx-amt" style="margin-top:8px">Amount<input id="cxAmt" inputmode="decimal" placeholder="0.0" value="${esc(pr.amt)}">${SOLM}</div>
              <button type="button" class="cx-go" id="cxGoB" style="width:100%;margin-top:8px"></button></div>
            <div data-pane="sell" hidden><div class="cx-lab"><span>Sell · % of what each wallet holds</span><button type="button" data-a="edit">Edit</button></div>
              <div class="cx-pre s" id="cxPS" style="margin-top:6px">${pr.sell.map((v, i) => `<button type="button" data-sell="${i}">${v}%</button>`).join('')}</div>
              <div class="cx-amt" style="margin-top:8px">Percent<input id="cxPct" inputmode="decimal" placeholder="0" value="${esc(pr.pct)}">%</div>
              <button type="button" class="cx-go s" id="cxGoS" style="width:100%;margin-top:8px"></button></div>
            <button type="button" class="cx-wal" id="cxWal">${ic('wallet')}<span></span><b id="cxWB"></b>${ic('chev')}</button>
            <div class="cx-pnl" id="cxPnl"></div>
            <div class="cx-note">Trades sign with dzz wallets in this browser (the quick-buy wallets from Pulse). Phantom can't one-click trade.</div>
          </div>
          <div class="cx-card cx-info"><h4>Token info<button type="button" class="cx-ib" data-a="check" style="height:24px;font-size:11.5px">${ic('shield')}Token check</button></h4><div class="cx-ig" id="cxIG"></div>
            <div class="cx-kv"><span>CA</span><code id="cxCA"></code><button type="button" data-a="copy" title="Copy">${ic('copy')}</button></div>
            <div class="cx-kv"><span>Dev</span><code id="cxDev"></code><button type="button" data-a="copydev" title="Copy">${ic('copy')}</button></div>
            <div class="cx-btns"><button type="button" class="cx-ib" data-a="hide">${ic('eyeoff')}<span>Hide coin</span></button><button type="button" class="cx-ib" data-a="hidedev">${ic('devoff')}Hide dev</button></div></div>
        </aside>
      </div>`
    P.addEventListener('click', onClick)
    P.querySelector('#cxTf').addEventListener('change', (e) => { chartSet({ tf: e.target.value }); attach(); P.querySelectorAll('#cxRng [data-rng]').forEach((x) => x.classList.remove('on')) })
    P.querySelector('#cxAmt').addEventListener('change', (e) => { const p = presets(); p.amt = e.target.value.trim(); lsSet(PKEY, p); paintGo() })
    P.querySelector('#cxPct').addEventListener('change', (e) => { const p = presets(); p.pct = e.target.value.trim(); lsSet(PKEY, p); paintGo() })
    P.querySelector('#cxAmt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.target.blur(); P.querySelector('#cxGoB').click() } })
    P.querySelector('#cxPct').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.target.blur(); P.querySelector('#cxGoS').click() } })
    paintHead(); paintInfo(); paintGo(); paintWal(); paintPnl(); paintBottom()
  }

  // ---------------------------------------------------------------- header + info
  const supply = () => S.a?.circSupply || S.a?.totalSupply || (S.t?.lp?.startsWith('pump') ? 1e9 : null)
  const price = () => S.a?.usdPrice || (S.t?.mc && supply() ? S.t.mc / supply() : null)
  function paintHead() {
    if (!S || !P) return
    const f = F(), t = S.t || {}, a = S.a || {}, au = a.audit || {}
    const sym = t.sym || a.symbol || '', name = t.name || a.name || '', icon = t.icon || a.icon || '', lp = t.lp || a.launchpad || ''
    const pic = P.querySelector('#cxPic')
    if (pic._k !== icon + lp) { pic._k = icon + lp; const pu = TR()?.pad?.logo(lp); pic.style.setProperty('--pc', TR()?.pad?.color(lp) || '#333'); pic.innerHTML = `<div class="cx-av">${icon ? `<img src="${esc(icon)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(sym.slice(0, 2).toUpperCase() || '?')}</div>${pu ? `<i title="${esc(TR()?.pad?.name(lp) || '')}"><img src="${esc(pu)}" alt="" onerror="this.remove()"></i>` : ''}` }
    setT('#cxSym', sym ? sym : (f.short?.(S.mint) || '')); setT('#cxName', name)
    const created = t.created || Date.parse(a.firstPool?.createdAt || a.createdAt || '') || 0
    const x = t.x || a.twitter || '', web = t.web || a.website || '', tg = t.tg || a.telegram || ''
    const l2 = `<span class="ag">${created ? esc(f.fAge(now() - created)) : '—'}</span><span class="cx-ca">${esc(f.short?.(S.mint))}<button type="button" data-a="copy" title="Copy the address">${ic('copy')}</button></span>${x ? `<a href="${esc(x)}" target="_blank" rel="noopener" title="X">${ic('x')}</a>` : ''}${web ? `<a href="${esc(web)}" target="_blank" rel="noopener" title="Website">${ic('web')}</a>` : ''}${tg ? `<a href="${esc(tg)}" target="_blank" rel="noopener" title="Telegram">${ic('tg')}</a>` : ''}<a href="https://x.com/search?q=${encodeURIComponent(S.mint)}&f=live" target="_blank" rel="noopener" title="Search the CA on X">${ic('search')}</a><a href="https://solscan.io/token/${esc(S.mint)}" target="_blank" rel="noopener" title="Solscan">${ic('share')}</a>`
    setH2('#cxL2', l2)
    const mc = a.mcap ?? t.mc ?? null
    setT('#cxMc', mc != null ? f.fU(mc) : '—')
    const st = a.stats24h || {}, ath = Math.max(S.ath || 0, mc || 0) || null, px = price()
    const bc = t.grad || a.graduatedPool ? null : (a.bondingCurve ?? t.bc)
    const figs = [
      ['ATH', ath ? f.fU(ath) : '—'], ['Price', px ? '$' + (px >= 1 ? px.toFixed(4) : px.toPrecision(3)) : '—'],
      ['24h', st.priceChange != null ? (st.priceChange > 0 ? '+' : '') + (Math.abs(st.priceChange) >= 1000 ? f.fN(st.priceChange) : st.priceChange.toFixed(1)) + '%' : '—', st.priceChange > 0 ? 'g' : st.priceChange < 0 ? 'r' : ''],
      ['Liquidity', a.liquidity != null ? f.fU(a.liquidity) : t.liq != null ? f.fU(t.liq) : '—'], ['Supply', supply() ? f.fN(supply()) : '—'],
      ['Holders', a.holderCount != null ? f.fI(a.holderCount) : t.hold != null ? f.fI(t.hold) : '—'],
      ['Global fees paid', (a.fees ?? t.fees) != null ? SOLM + f.fS(a.fees ?? t.fees) : '—'],
      [bc != null ? 'B.Curve' : 'Pool', bc != null ? bc.toFixed(1) + '%' : 'Migrated', bc != null && bc >= 70 ? 'g' : ''],
    ]
    setH2('#cxFigs', figs.map(([k, v, c]) => `<div class="cx-f"><span>${k}</span><b class="${c || ''}">${v}</b></div>`).join(''))
    // the trades column's stats (5 minutes)
    const s5 = a.stats5m || {}, bv = s5.buyVolume || 0, sv = s5.sellVolume || 0
    setH2('#cxSt', `<div><span>5m Vol</span><b>${f.fU(bv + sv)}</b></div><div><span>Buys ${f.fI(s5.numBuys || 0)}</span><b class="g">${f.fU(bv)}</b></div><div><span>Sells ${f.fI(s5.numSells || 0)}</span><b class="r">${f.fU(sv)}</b></div><div><span>Net vol.</span><b class="${bv - sv >= 0 ? 'g' : 'r'}">${bv - sv >= 0 ? '+' : '-'}${f.fU(Math.abs(bv - sv))}</b></div>`)
    const vt = $('viewTitle'); if (vt && sym && location.hash.startsWith('#coin/')) vt.textContent = '$' + sym
  }
  function paintInfo() {
    if (!S || !P) return
    const f = F(), t = S.t || {}, a = S.a || {}, au = a.audit || {}
    const pc = (v, lim) => (v == null ? ['—', ''] : [f.fP(v), v >= lim ? 'r' : 'g'])
    const dev = au.devBalancePercentage ?? t.dev, s24 = a.stats24h || {}
    const items = [['Top 10 H.', ...pc(au.topHoldersPercentage ?? t.top10, 15)], ['Dev H.', ...pc(dev, 15)], ['Snipers H.', ...pc(au.sniperPct ?? t.snip, 10)], ['Insiders', ...pc(au.insiderPct ?? t.ins, 10)], ['Bundlers', ...pc(au.bundlerStats?.holdingPct ?? t.bund, 10)], ['LP burned', ...(a.graduatedPool || t.grad ? (au.lpBurnedPercentage != null ? [f.fP(au.lpBurnedPercentage), au.lpBurnedPercentage >= 90 ? 'g' : 'r'] : ['—', '']) : ['Curve', ''])],
      ['Holders', f.fI(a.holderCount ?? t.hold), ''], ['Traders 24h', s24.numTraders != null ? f.fI(s24.numTraders) : t.traders != null ? f.fI(t.traders) : '—', ''], ['Dex paid', a.dexPaidAt || t.dexPaid ? 'Paid' : 'Unpaid', a.dexPaidAt || t.dexPaid ? 'g' : 'r']]
    setH2('#cxIG', items.map(([k, v, c]) => `<div><b class="${c}">${v}</b><span>${k}</span></div>`).join(''))
    setT('#cxCA', S.mint); setT('#cxDev', a.dev || t.devAddr || '—')
    const hid = TR()?.isHidden?.(S.t || { m: S.mint, name: '', sym: '' }); const hb = P.querySelector('[data-a="hide"] span'); if (hb) hb.textContent = hid ? 'Unhide coin' : 'Hide coin'
  }
  const setT = (sel, v) => { const el = P?.querySelector(sel); if (el && el._v !== v) { el._v = v; el.textContent = v } }
  const setH2 = (sel, v) => { const el = P?.querySelector(sel); if (el && el._h !== v) { el._h = v; el.innerHTML = v } }

  // ---------------------------------------------------------------- data
  async function refresh() {
    const s = S; if (!s) return
    try {
      const j = await get('/v1/assets/search?query=' + s.mint)
      const a = (Array.isArray(j) ? j : []).find((x) => x?.id === s.mint); if (!a || S !== s) return
      s.a = { ...(s.a || {}), ...a }
      s.t = TR()?.fromAsset?.(a) || s.t
      paintHead(); paintInfo(); paintPnl()
      if (!feedObj && chartApi === null && !s.chartTried) mountChart()
    } catch {}
  }
  async function athLoad() {
    const s = S; if (!s) return
    try { const j = await get(`/v2/charts/${s.mint}?interval=1_HOUR&to=${now() + 60000}&candles=1000&type=mcap&quote=usd`, 10000); let hi = 0; for (const c of j?.candles || []) if (c.high > hi) hi = c.high; if (S === s) { s.ath = hi; paintHead() } } catch {}
  }
  let trBusy = false
  async function trades() {
    const s = S; if (!s || trBusy) return; trBusy = true
    try {
      const j = await get(`/v1/txs/${s.mint}?limit=100`)
      if (S !== s) return
      for (const x of j?.txs || []) { const id = x.txHash + ':' + (x.actionId || ''); if (!s.trades.has(id)) s.trades.set(id, { id, sig: x.txHash, t: Date.parse(x.timestamp), buy: x.type === 'buy', sol: +x.nativeVolume || 0, usd: +x.usdVolume || 0, pu: +x.usdPrice || 0, w: x.traderAddress || '', amt: +x.amount || 0, blk: x.actionId || '' }) }
      s.list = [...s.trades.values()].sort((a, b) => b.t - a.t || (b.blk > a.blk ? 1 : -1)).slice(0, 300)
      if (s.trades.size > 600) { s.trades = new Map(s.list.map((x) => [x.id, x])) }
      s.tradesOk = true
      paintTrades(); marks()
    } catch { if (S === s && !s.tradesOk) { const tl = P.querySelector('#cxTL'); if (tl && !s.list.length) tl.innerHTML = '<div class="cx-empty">Jupiter has no trades for this coin yet</div>' } } finally { trBusy = false }
  }
  function paintTrades() {
    const s = S; if (!s || !P || !s.tradesOk) return
    const f = F(), mine = mineSet(), tr = trackedSet(), dev = s.a?.dev || s.t?.devAddr, sup = supply()
    const list = s.list.filter((x) => s.tab === 'all' || (s.tab === 'mine' ? mine.has(x.w) : s.tab === 'tracked' ? tr.has(x.w) : x.w === dev)).slice(0, 80)
    const n = now()
    const html = list.length ? list.map((x) => `<div class="cx-tr${tr.has(x.w) ? ' mine' : ''}"><span class="${x.buy ? 'b' : 's'}">${SOLM}${f.fS(x.sol)}</span><span>${sup && x.pu ? f.fU(x.pu * sup) : '—'}</span><span class="w"><a href="https://solscan.io/tx/${esc(x.sig)}" target="_blank" rel="noopener">${esc(walletName(x.w) || x.w.slice(0, 4))}</a>${x.w === dev ? '<em class="dev">DEV</em>' : tr.has(x.w) ? '<em>YOU</em>' : ''}</span><span class="ag">${esc(f.fAge(n - x.t))}</span></div>`).join('')
      : `<div class="cx-empty">${s.tab === 'all' ? 'No trades yet' : s.tab === 'dev' ? 'No dev trades in the last ' + s.list.length + ' trades' : 'None of your wallets traded this coin in the last ' + s.list.length + ' trades'}</div>`
    setH2('#cxTL', html); setT('#cxTN', s.list.length ? s.list.length + ' trades' : '')
  }
  function marks() {
    const s = S; if (!chartApi || !s) return
    const on = chartPref().marks, tr = trackedSet(), dev = s.a?.dev || s.t?.devAddr
    chartApi.setMarkers(on ? s.list.filter((x) => tr.has(x.w) || x.w === dev).slice(0, 200).map((x) => ({ time: Math.floor(x.t / 1000), kind: x.w === dev ? (x.buy ? 'devbuy' : 'devsell') : x.buy ? 'buy' : 'sell' })) : [])
  }

  // ---------------------------------------------------------------- chart
  function mountChart() {
    const s = S; if (!s || !window.DzzChart || s.chartTried) return
    s.chartTried = true
    const box = P.querySelector('#cxCbox')
    DzzChart.load().then(() => {
      if (S !== s) return
      const el = document.createElement('div'); el.style.cssText = 'position:absolute;inset:0'
      box.replaceChildren(el)
      chartApi = DzzChart.create(el, {})
      axiomLook()
      feedObj = DzzChart.feed({ chain: 'solana', token: s.mint, jup: s.a || undefined, poll: true, usd: solUsd, refresh: () => 2000 })
      feedObj.start()
      attach()
      marks()
    }).catch(() => { if (S === s) box.innerHTML = '<div class="cx-empty">The chart did not load. Check the connection, then open the coin again.</div>' })
  }
  function attach(keepView) {
    if (!chartApi || !feedObj) return
    const p = chartPref(), D = DzzChart.fmt
    chartApi.setFormat(D, (v) => (p.cur === 'usd' ? '$' : '') + D(v))
    chartApi.attach(feedObj, p.unit + ':' + p.cur, p.tf, { keepView })
    legendTitle()
    if (!keepView) spacing()
  }
  // the coin page's chart reads like Axiom's TradingView chart (the owner's settings): white up / grey down candles with 1 px
  // wicks of the same colour, no volume, grid both ways rgba(200,201,209,.1), dashed #C8C9D1 crosshair, margins 10 % / 8 %
  function axiomLook() {
    const L = window.LightweightCharts, c = chartApi; if (!c?.chart || !L) return
    const cross = { color: '#C8C9D1', width: 1, style: L.LineStyle.Dashed, labelBackgroundColor: '#2a2b31' }
    c.chart.applyOptions({ layout: { background: { type: 'solid', color: '#101014' }, textColor: '#b2b5be', fontSize: 11 }, grid: { vertLines: { color: 'rgba(200,201,209,0.1)' }, horzLines: { color: 'rgba(200,201,209,0.1)' } },
      crosshair: { vertLine: cross, horzLine: cross }, rightPriceScale: { borderColor: '#26262b', scaleMargins: { top: 0.1, bottom: 0.08 } }, timeScale: { borderColor: '#26262b', barSpacing: 10.5, rightOffset: 6 } })
    c.candles.applyOptions({ upColor: '#ffffff', downColor: '#5a5a5f', wickUpColor: '#ffffff', wickDownColor: '#5a5a5f', borderVisible: false, priceLineColor: '#c8c9d1' })
    try { c.volume.applyOptions({ visible: false }) } catch {}
  }
  function legendTitle() {
    if (!chartApi || !S) return
    const p = chartPref(), sym = S.t?.sym || S.a?.symbol || F().short?.(S.mint), lp = S.t?.lp || S.a?.launchpad || ''
    const venue = S.t?.grad || S.a?.graduatedPool ? (/met/.test(lp) ? 'Meteora DAMM' : /pump/.test(lp) ? 'PumpSwap' : 'DEX') : (TR()?.pad?.name(lp) || 'curve')
    const tf = (TFS.find((x) => x[0] === p.tf) || [, p.tf])[1]
    chartApi.setTitle(`${sym}/${p.cur === 'usd' ? 'USD' : 'SOL'} on ${venue} · ${tf} · ${p.unit === 'mc' ? 'MarketCap' : 'Price'}`, '')
  }
  // Axiom's default zoom: about 10.5 px a bar, the newest on the right
  function spacing() {
    const c = chartApi, s = S; let tries = 0
    const go = () => {
      if (chartApi !== c || S !== s) return
      const n = (() => { try { return c.candles.data().length } catch { return 0 } })()
      if (!n) { if (++tries < 15) setTimeout(go, 350); return }
      const w = P.querySelector('#cxCbox')?.clientWidth || 600, want = Math.max(30, Math.floor((w - 70) / 10.5))
      try { c.chart.timeScale().setVisibleLogicalRange({ from: n - 1 + 6 - want, to: n - 1 + 6 }) } catch {}
    }
    setTimeout(go, 250)
  }
  function chartSet(o) { const p = { ...chartPref(), ...o }; lsSet('dzz-coin-chart', p); const tb = P.querySelector('#cxTools'); const sel = tb.querySelector('#cxTf'); if (sel && sel.value !== p.tf) sel.value = p.tf; tb.querySelectorAll('[data-cur]').forEach((b) => b.classList.toggle('acc', b.dataset.cur === p.cur)); tb.querySelectorAll('[data-unit]').forEach((b) => b.classList.toggle('acc', b.dataset.unit === p.unit)); const m = tb.querySelector('[data-a="marks"]'); m.classList.toggle('on', !p.marks); m.innerHTML = ic(p.marks ? 'eye' : 'eyeoff') + 'Hide all' }
  function range(lab) {
    const r = RANGES.find((x) => x[0] === lab); if (!r || !chartApi) return
    P.querySelectorAll('#cxRng [data-rng]').forEach((b) => b.classList.toggle('on', b.dataset.rng === lab))
    chartSet({ tf: r[2] }); attach()
    const to = Math.floor(now() / 1000), from = to - r[1]
    const go = () => { try { chartApi.chart.timeScale().setVisibleRange({ from, to }) } catch {} }
    setTimeout(go, 700); setTimeout(go, 2000)
  }

  // ---------------------------------------------------------------- bottom tabs
  async function bottom(force) {
    const s = S; if (!s) return
    const dev = s.a?.dev || s.t?.devAddr
    if ((s.btab === 'hold' || s.hcount == null) && (force || now() > s.dueH)) { s.dueH = now() + 15000; get('/v1/holders/' + s.mint).then((j) => { if (S !== s) return; s.holders = j?.holders || []; s.hcount = j?.count ?? null; paintBottom() }).catch(() => { if (S === s && !s.holders) { s.holders = []; paintBottom() } }) }
    if (s.btab === 'top' && (force || now() > s.dueT)) { s.dueT = now() + 30000; get('/v1/top-pnl-per-asset?assetId=' + s.mint).then((j) => { if (S !== s) return; s.top = Object.entries(j?.holderPnl || {}).map(([w, v]) => ({ w, ...v })).sort((a, b) => (b.totalPnl || 0) - (a.totalPnl || 0)); paintBottom() }).catch(() => { if (S === s && !s.top) { s.top = []; paintBottom() } }) }
    if (dev && !s.devStats) { s.devStats = 'loading'; get('/v1/dev/stats/' + dev).then((j) => { if (S !== s) return; s.devStats = j || {}; paintBottom() }).catch(() => { if (S === s) s.devStats = {} }) }
  }
  async function holdings() {
    const s = S; if (!s || !window.DzzTrade?.holdings) return
    const ws = ownWallets(); if (!ws.length) { s.hold = {}; paintPnl(); paintBottom(); return }
    try { const h = await DzzTrade.holdings(s.mint, ws.map((w) => w.publicKey)); if (S !== s) return; s.hold = h || {}; paintPnl(); if (s.btab === 'pos') paintBottom() } catch {}
  }
  const dec = () => S?.a?.decimals ?? 6
  const tokensOf = (raw) => Number(raw || 0n) / 10 ** dec()
  function paintBottom() {
    const s = S; if (!s || !P) return
    const f = F(), dev = s.a?.dev || s.t?.devAddr, mine = trackedSet(), sup = supply(), px = price(), su = solUsd()
    setT('#cxHC', s.hcount != null ? ' ' + f.fI(s.hcount) : ''); setT('#cxDC', s.devStats?.numCreated != null ? ' ' + f.fI(s.devStats.numCreated) : '')
    P.querySelectorAll('#cxBT [data-bt]').forEach((b) => b.classList.toggle('on', b.dataset.bt === s.btab))
    P.querySelectorAll('#cxChips [data-chip]').forEach((b) => b.classList.toggle('on', b.dataset.chip === s.chip))
    P.querySelector('#cxChips').hidden = s.btab === 'pos' || s.btab === 'devt'
    const keep = (w) => s.chip === 'all' || (s.chip === 'mine' ? mine.has(w) : w === dev)
    const tag = (w) => (w === dev ? '<em class="dev">DEV</em>' : mine.has(w) ? '<em>YOU</em>' : '')
    const wl = (w) => `<a href="https://solscan.io/account/${esc(w)}" target="_blank" rel="noopener">${esc(walletName(w) || f.short(w))}</a>${tag(w)}`
    const skel = `<div class="cx-skr">${'<div class="cx-sk"></div>'.repeat(6)}</div>`
    let html = '', note = ''
    if (s.btab === 'pos') {
      const ws = ownWallets(), rows = ws.map((w) => ({ w, tok: tokensOf(s.hold[w.publicKey]) })).filter((x) => x.tok > 0)
      note = ws.length ? `${rows.length} of ${ws.length} dzz wallets hold it` : ''
      html = !ws.length ? '<div class="cx-empty">No dzz wallets in this browser. Make some on the <a href="#wallets" style="color:var(--t2)">Wallets</a> page.</div>'
        : !rows.length ? '<div class="cx-empty">None of your dzz wallets hold this coin.</div>'
          : `<table class="cx-tbl"><thead><tr><th>#</th><th>Wallet</th><th>Holding</th><th>% supply</th><th>Value</th><th></th></tr></thead><tbody>${rows.map((x, i) => { const v = px ? x.tok * px : null; return `<tr><td class="n">${i + 1}</td><td class="w">${wl(x.w.publicKey)}</td><td>${f.fN(x.tok)}</td><td>${sup ? f.fP((x.tok / sup) * 100) : '—'}</td><td>${v != null ? f.fU(v) + (su ? `<span class="sub">${f.fS(v / su)} SOL</span>` : '') : '—'}</td><td><button type="button" data-sellw="${esc(x.w.publicKey)}">Sell 100%</button></td></tr>` }).join('')}</tbody></table>`
    } else if (s.btab === 'hold') {
      if (!s.holders) html = skel
      else { const rows = s.holders.filter((h) => keep(h.address)); note = s.hcount != null ? f.fI(s.hcount) + ' holders · top ' + s.holders.length : ''
        html = rows.length ? `<table class="cx-tbl"><thead><tr><th>#</th><th>Wallet</th><th>SOL balance</th><th>Holding</th><th>% supply</th><th>Funded</th></tr></thead><tbody>${rows.slice(0, 100).map((h, i) => { const pct = sup ? (h.amount / sup) * 100 : null, fa = h.addressInfo?.fundingBlockTime ? Date.parse(h.addressInfo.fundingBlockTime) : 0; return `<tr><td class="n">${i + 1}</td><td class="w">${wl(h.address)}</td><td>${SOLM}${f.fS(h.solBalanceDisplay)}</td><td>${f.fN(h.amount)}</td><td>${pct != null ? f.fP(pct) + `<span class="bar"><i style="width:${Math.min(100, pct * 5).toFixed(0)}%"></i></span>` : '—'}</td><td class="m">${h.addressInfo?.fundingAmount != null ? f.fS(h.addressInfo.fundingAmount) + ' SOL · ' + (fa ? f.fAge(now() - fa) : '') : '—'}</td></tr>` }).join('')}</tbody></table>` : '<div class="cx-empty">No holder matches this filter</div>' }
    } else if (s.btab === 'top') {
      if (!s.top) html = skel
      else { const rows = s.top.filter((x) => keep(x.w)); note = s.top.length ? s.top.length + ' traders' : ''
        html = rows.length ? `<table class="cx-tbl"><thead><tr><th>#</th><th>Wallet</th><th>Bought</th><th>Sold</th><th>Remaining</th><th>PnL</th></tr></thead><tbody>${rows.slice(0, 100).map((x, i) => `<tr><td class="n">${i + 1}</td><td class="w">${wl(x.w)}</td><td class="g">${f.fU(x.boughtValue)}<span class="sub">${f.fI(x.totalBuys)} buys</span></td><td class="r">${f.fU(x.soldValue)}<span class="sub">${f.fI(x.totalSells)} sells</span></td><td>${f.fN(Math.max(0, (x.boughtAmount || 0) - (x.soldAmount || 0)))}</td><td class="${(x.totalPnl || 0) >= 0 ? 'g' : 'r'}">${(x.totalPnl || 0) >= 0 ? '+' : '-'}${f.fU(Math.abs(x.totalPnl || 0))}<span class="sub">${x.totalPnlNative != null ? f.fS(Math.abs(x.totalPnlNative)) + ' SOL' : ''}</span></td></tr>`).join('')}</tbody></table>` : '<div class="cx-empty">No trader matches this filter</div>' }
    } else {
      const d = s.devStats
      if (!dev) html = '<div class="cx-empty">No dev wallet known for this coin</div>'
      else if (!d || d === 'loading') html = skel
      else { note = `${f.fI(d.numCreated || 0)} created · ${f.fI(d.numMigrated || 0)} migrated · ${f.fI(d.numCreatedInPast7Days || 0)} this week`
        const rows = d.topTokens || []
        html = rows.length ? `<table class="cx-tbl"><thead><tr><th>#</th><th>Token</th><th>Market cap</th><th>Holders</th><th>Age</th><th>Migrated</th></tr></thead><tbody>${rows.map((x, i) => { const c = Date.parse(x.firstPool?.createdAt || x.createdAt || ''); return `<tr><td class="n">${i + 1}</td><td><span class="tk">${x.icon ? `<img src="${esc(x.icon)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<a href="#coin/${esc(x.id)}">${esc(x.symbol || f.short(x.id))}</a><span class="m">${esc(x.name || '')}</span></span></td><td>${f.fU(x.mcap)}</td><td>${f.fI(x.holderCount)}</td><td>${c ? f.fAge(now() - c) : '—'}</td><td class="${x.graduatedPool ? 'g' : 'm'}">${x.graduatedPool ? 'Yes' : 'No'}</td></tr>` }).join('')}</tbody></table>` : '<div class="cx-empty">Jupiter lists no other coins of this dev</div>' }
    }
    setH2('#cxTB', html); setT('#cxBN', note)
  }

  // ---------------------------------------------------------------- trading (DzzTrade, the quick-buy wallets from Pulse)
  function paintWal() {
    const b = P?.querySelector('#cxWal'); if (!b) return
    const ws = TR()?.picked?.() || [], sp = b.querySelector('span'), sw = S?.side === 'sell'
    b.classList.toggle('none', !ws.length)
    sp.textContent = !ws.length ? 'Pick the wallet(s) to trade from' : (sw ? 'Sell from ' : 'Buy from ') + (ws.length === 1 ? ws[0].name || F().short(ws[0].publicKey) : ws.length + ' wallets')
    if (ws.length) TR()?.balances?.(ws.map((w) => w.publicKey)).then((m) => { const v = Object.values(m); const el = P?.querySelector('#cxWB'); if (el && v.length) el.innerHTML = SOLM + F().fS(v.reduce((a, x) => a + x, 0)) })
    else P.querySelector('#cxWB').innerHTML = ''
  }
  function paintGo() {
    if (!P) return
    const sym = S?.t?.sym || S?.a?.symbol || '', p = presets()
    const a = +String(P.querySelector('#cxAmt').value || p.amt || '').replace(',', '.'), pct = +String(P.querySelector('#cxPct').value || p.pct || '').replace(',', '.')
    P.querySelector('#cxGoB').textContent = `Buy ${a > 0 ? F().fAmt(a) + ' SOL of ' : ''}${sym ? '$' + sym : 'this coin'}`
    P.querySelector('#cxGoS').textContent = `Sell ${pct > 0 ? Math.min(100, pct) + '% of ' : ''}${sym ? '$' + sym : 'this coin'}`
  }
  function ledger() { try { return JSON.parse(localStorage.getItem('dzz-trenches-ledger') || '{}')[S.mint] || { b: 0, s: 0 } } catch { return { b: 0, s: 0 } } }
  function paintPnl() {
    if (!S || !P) return
    const f = F(), L = ledger(), px = price(), su = solUsd()
    let tok = 0; for (const v of Object.values(S.hold || {})) tok += tokensOf(v)
    const holdSol = px && su ? (tok * px) / su : null, pnl = holdSol != null ? L.s + holdSol - L.b : null
    setH2('#cxPnl', `<div><span>Bought</span><b class="g">${SOLM}${f.fS(L.b)}</b></div><div><span>Sold</span><b class="r">${SOLM}${f.fS(L.s)}</b></div><div><span>Holding</span><b>${SOLM}${holdSol != null ? f.fS(holdSol) : '—'}</b></div><div><span>PnL</span><b class="${pnl == null ? '' : pnl >= 0 ? 'g' : 'r'}">${pnl == null ? '—' : (pnl >= 0 ? '+' : '-') + f.fS(Math.abs(pnl)) + (L.b > 0 ? ` (${pnl >= 0 ? '+' : '-'}${Math.round(Math.abs(pnl / L.b) * 100)}%)` : '')}</b></div>`)
  }
  async function buy(amt, btn) {
    const T = TR(), ws = T?.picked?.() || [], sym = S?.t?.sym ? '$' + S.t.sym : F().short(S.mint), s = S
    if (!ws.length) { T?.walletPop?.(P.querySelector('#cxWal')); return T?.toast?.('Pick a dzz wallet to trade from first', 't-err') }
    if (!(amt > 0)) return T?.toast?.('Set an amount first', 't-err')
    if (!window.DzzTrade?.buyBundle) return T?.toast?.('The trade engine is still loading, try again in a moment', 't-err')
    if (btn) btn.disabled = true
    const tt = T.toast(`Buying ${F().fAmt(amt)} SOL of ${sym} from ${ws.length === 1 ? ws[0].name || F().short(ws[0].publicKey) : ws.length + ' wallets'}…`, 't-pend', 60000)
    try {
      const r = await T.buyWith(s.mint, ws, amt, (k, sig) => { if (k === 'sent' && sig) tt.set(`Buy sent · ${sym}`, 't-pend', { sig }) })
      const res = Array.isArray(r?.results) ? r.results : [], ok = res.filter((x) => x?.ok), n = res.length || ws.length, landed = res.length ? ok.length : (r?.sigs?.length ? n : 0)
      tt.set(`${landed} of ${n} landed · ${sym}`, landed ? 't-ok' : 't-err', { sig: ok[0]?.sig || r?.sigs?.[0], res, ws, ttl: 12000 })
    } catch (e) { tt.set(`Buy failed · ${sym}: ${String(e?.message || e).replace(/\s+/g, ' ').slice(0, 120)}`, 't-err', { res: Array.isArray(e?.results) ? e.results : null, ws, ttl: 14000 }) }
    finally { if (btn) btn.disabled = false; if (S === s) { paintPnl(); setTimeout(holdings, 1500) } }
  }
  async function sell(pct, btn, only) {
    const T = TR(), s = S, sym = s?.t?.sym ? '$' + s.t.sym : F().short(s.mint)
    let ws = only ? ownWallets().filter((w) => w.publicKey === only) : T?.picked?.() || []
    if (!ws.length) { T?.walletPop?.(P.querySelector('#cxWal')); return T?.toast?.('Pick a dzz wallet to trade from first', 't-err') }
    if (!(pct > 0)) return T?.toast?.('Set a percent first', 't-err')
    if (!window.DzzTrade?.sellBundle) return T?.toast?.('The trade engine is still loading, try again in a moment', 't-err')
    const holding = ws.filter((w) => tokensOf(s.hold?.[w.publicKey]) > 0); if (Object.keys(s.hold || {}).length && !holding.length) return T.toast(`None of those wallets holds ${sym}`, 't-err'); if (holding.length) ws = holding
    if (btn) btn.disabled = true
    const tt = T.toast(`Selling ${Math.min(100, pct)}% of ${sym} from ${ws.length === 1 ? ws[0].name || F().short(ws[0].publicKey) : ws.length + ' wallets'}…`, 't-pend', 60000)
    try {
      const r = await DzzTrade.sellBundle({ mint: s.mint, wallets: ws.map((w) => ({ secret: w.secretKey, pct: Math.min(100, pct) })), slippage: 30 }, (k, sig) => { if (k === 'sent' && sig) tt.set(`Sell sent · ${sym}`, 't-pend', { sig }) })
      const res = Array.isArray(r?.results) ? r.results : [], ok = res.filter((x) => x?.ok), got = (r?.sold || []).reduce((a, x) => a + (+x.sol || 0), 0) || ok.reduce((a, x) => a + (+x.sol || 0), 0)
      T.ledger(s.mint, 's', got)
      tt.set(`${ok.length} of ${res.length || ws.length} landed · ${sym}${got ? ' · ' + F().fS(got) + ' SOL' : ''}`, ok.length ? 't-ok' : 't-err', { sig: ok[0]?.sig || r?.sigs?.[0], res, ws, ttl: 12000 })
    } catch (e) { tt.set(`Sell failed · ${sym}: ${String(e?.message || e).replace(/\s+/g, ' ').slice(0, 120)}`, 't-err', { res: Array.isArray(e?.results) ? e.results : null, ws, ttl: 14000 }) }
    finally { if (btn) btn.disabled = false; if (S === s) { paintPnl(); setTimeout(holdings, 1500) } }
  }
  function editPresets() {
    const s = S; s.edit = !s.edit
    const pr = presets(), pb = P.querySelector('#cxPB'), ps = P.querySelector('#cxPS')
    if (s.edit) { pb.innerHTML = pr.buy.map((v, i) => `<input data-eb="${i}" value="${v}" inputmode="decimal">`).join(''); ps.innerHTML = pr.sell.map((v, i) => `<input data-es="${i}" value="${v}" inputmode="decimal">`).join('') }
    else {
      const nb = [...pb.querySelectorAll('input')].map((i, k) => (+i.value > 0 ? +(+i.value).toFixed(4) : pr.buy[k])), ns = [...ps.querySelectorAll('input')].map((i, k) => (+i.value > 0 && +i.value <= 100 ? +(+i.value).toFixed(2) : pr.sell[k]))
      lsSet(PKEY, { ...pr, buy: nb, sell: ns })
      pb.innerHTML = nb.map((v, i) => `<button type="button" data-buy="${i}">${v}</button>`).join(''); ps.innerHTML = ns.map((v, i) => `<button type="button" data-sell="${i}">${v}%</button>`).join('')
    }
    P.querySelectorAll('[data-a="edit"]').forEach((b) => (b.textContent = s.edit ? 'Save' : 'Edit'))
  }

  // ---------------------------------------------------------------- clicks
  function onClick(e) {
    const s = S; if (!s) return
    const b = e.target.closest('button, [data-tf]'); if (!b) return
    const a = b.dataset.a
    if (a === 'back') { if (window.__cxFromPulse) history.back(); else location.hash = '#trenches'; return }
    if (a === 'copy' || a === 'copydev') { const v = a === 'copy' ? s.mint : s.a?.dev || s.t?.devAddr; if (!v) return; navigator.clipboard?.writeText(v).catch(() => {}); window.dzzToast?.(a === 'copy' ? 'Address copied' : 'Dev address copied'); return }
    if (a === 'check') { window.DzzTokenCheck?.open?.(s.mint); return }
    if (a === 'share') { const t = `$${s.t?.sym || s.a?.symbol || ''} ${s.mint}`; window.open('https://x.com/intent/post?text=' + encodeURIComponent(t), '_blank', 'noopener'); return }
    if (a === 'hide') { const T = TR(); if (T.isHidden(s.t || s.mint)) T.unhide('ca', s.mint); else T.hideCoin(s.mint); paintInfo(); return }
    if (a === 'hidedev') { const d = s.a?.dev || s.t?.devAddr; if (!d) return window.dzzToast?.('No dev wallet known', true); TR().hideDev(d); window.dzzToast?.('Every coin of this dev is hidden in Pulse'); paintInfo(); return }
    if (a === 'edit') return editPresets()
    if (a === 'marks') { const p = chartPref(); chartSet({ marks: !p.marks }); marks(); return }
    if (a === 'first') { chartApi?.fit(); return }
    if (a === 'reset') { chartApi?.reset(); P.querySelectorAll('#cxRng [data-rng]').forEach((x) => x.classList.remove('on')); return }
    if (a === 'shot') { chartApi?.screenshot(`${s.t?.sym || s.mint.slice(0, 6)}`); return }
    if (a === 'full') { const box = P.querySelector('.cx-chart'); if (document.fullscreenElement) document.exitFullscreen?.(); else box?.requestFullscreen?.().catch(() => {}); return }
    if (b.dataset.tf) { chartSet({ tf: b.dataset.tf }); attach(); P.querySelectorAll('#cxRng [data-rng]').forEach((x) => x.classList.remove('on')); return }
    if (b.dataset.cur) { chartSet({ cur: b.dataset.cur }); attach(true); return }
    if (b.dataset.unit) { chartSet({ unit: b.dataset.unit }); attach(true); return }
    if (b.dataset.rng) return range(b.dataset.rng)
    if (b.dataset.tt) { s.tab = b.dataset.tt; P.querySelectorAll('#cxTT [data-tt]').forEach((x) => x.classList.toggle('on', x === b)); paintTrades(); return }
    if (b.dataset.bt) { s.btab = b.dataset.bt; paintBottom(); bottom(true); return }
    if (b.dataset.chip) { s.chip = b.dataset.chip; paintBottom(); return }
    if (b.dataset.side) { s.side = b.dataset.side; P.querySelectorAll('#cxBS [data-side]').forEach((x) => x.classList.toggle('on', x === b)); P.querySelector('[data-pane="buy"]').hidden = s.side !== 'buy'; P.querySelector('[data-pane="sell"]').hidden = s.side !== 'sell'; paintWal(); return }
    if (b.dataset.buy != null && !s.edit) return buy(presets().buy[+b.dataset.buy], b)
    if (b.dataset.sell != null && !s.edit) return sell(presets().sell[+b.dataset.sell], b)
    if (b.id === 'cxGoB') return buy(+String(P.querySelector('#cxAmt').value).replace(',', '.'), b)
    if (b.id === 'cxGoS') return sell(+String(P.querySelector('#cxPct').value).replace(',', '.'), b)
    if (b.id === 'cxWal') { TR()?.walletPop?.(b); return }
    if (b.dataset.sellw) return sell(100, b, b.dataset.sellw)
  }

  // ---------------------------------------------------------------- route: #coin/<mint>
  const mintOf = () => { const m = /^#coin\/([1-9A-HJ-NP-Za-km-z]{32,44})/.exec(location.hash); return m ? m[1] : '' }
  let lastHash = location.hash
  function route() {
    const m = mintOf()
    window.__cxFromPulse = m && /^#trenches/.test(lastHash) ? true : m ? window.__cxFromPulse : false
    lastHash = location.hash
    if (m) { open(m); document.querySelector('.nv[data-view="trenches"]')?.classList.add('on') } else close()
  }
  addEventListener('hashchange', route)
  addEventListener('resize', () => setH())
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', route) : route()

  window.DzzCoin = {
    open: (m) => { location.hash = '#coin/' + m },
    current: () => S?.mint || null,
    prefetch: () => {},
    walletChanged: () => { if (S) { paintWal(); paintPnl() } },
    state: () => S,
  }
})()
