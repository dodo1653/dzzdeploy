// dzz coin page (#coin/<mint>): Axiom's token page, laid out like it (measured off the owner's 1568 x 782 Axiom window): one flat
// surface split by hairlines, no rounded cards. Opens at once from what Pulse already knows (no fades, no slides), then fills in.
//   Header (46 px)     picture, ticker, name, age, CA, X (hover = the post) / web / Telegram / search / Solscan; market cap, ATH, price,
//                      holders, global fees paid, liquidity, supply, bonding curve; token check, hide coin / dev, share
//   5m block           over the trades column: 5m volume, buys, sells, net volume
//   Chart              DzzChart (TradingView Lightweight Charts) in Axiom's mono candle look, from the left edge to the trades column
//                      and down to 81 % of the window: timeframe, candle colours, Display (marks, volume, grid), Hide all, First
//                      candle, USD / SOL, MarketCap / Price, reset, screenshot, full screen; ranges 3m 1m 5d 1d, clock, % log auto
//   Instant trade      a small floating panel over the chart (drag it by its top row, fold it, its place is kept): P1 P2 P3 amount
//                      sets, Buy (4 SOL presets + an amount), Sell (4 % presets + a percent), Bought / Sold / Holding / PnL
//   Trades column      every trade (Jupiter, every 2 s): amount, MC, trader, age; Mine / Tracked (your dzz wallets) / Dev, small-trade filter
//   Bottom             Positions, Holders (N), Top traders, Dev tokens (N), Token info; All / Mine / Tracked / Dev; SOL / USD;
//                      under the trades column: Bought / Sold / Holding / PnL and the trading wallet(s)
// DATA (Jupiter datapi, public, CORS open): /v1/assets/search?query=<mint> (figures, every 5 s), /v1/txs/<mint>?limit=100 (trades,
//   every 2 s), /v1/holders/<mint> (holders + count, every 15 s while shown), /v1/top-pnl-per-asset?assetId=<mint> (top traders,
//   30 s while shown), /v1/dev/stats/<dev> (dev tokens, once), /v2/charts/<mint>?interval=1_HOUR&type=mcap (ATH, once); candles
//   through DzzChart.feed (Jupiter /v2/charts). X previews: assets/xpreview.js. Trades and holdings through DzzTrade (keys stay in this
//   page); no fee / tip / slippage settings (buy 20 %, sell 30 %, the engine's lowest landing tip).
// API: window.DzzCoin { open(mint), current(), prefetch(mint), walletChanged(), state() }
;(() => {
  if (window.DzzCoin) return
  const API = 'https://datapi.jup.ag', PKEY = 'dzz-coin-presets2', ITKEY = 'dzz-coin-it', CKEY = 'dzz-coin-chart'
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const now = () => Date.now()
  const TR = () => window.DzzTrenches
  const F = () => TR()?.fmt || {}
  const ic = (n, c) => TR()?.ic?.(n, c) || ''
  const solUsd = () => window.dzzSolUsd || 0
  const SOLM = '<img class="solm cx-sol" src="/assets/venues/sol.svg" alt="SOL">'
  const get = (path, ms = 8000) => fetch(API + path, { signal: AbortSignal.timeout(ms) }).then((r) => { if (!r.ok) throw new Error('jupiter ' + r.status); return r.json() })
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d } catch { return d } }
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
  const TFS = [['1S', '1s'], ['5S', '5s'], ['15S', '15s'], ['1', '1m'], ['5', '5m'], ['15', '15m'], ['60', '1h'], ['240', '4h'], ['1D', '1D']]
  const RANGES = [['3m', 90 * 86400, '240'], ['1m', 30 * 86400, '60'], ['5d', 5 * 86400, '15'], ['1d', 86400, '5']]
  const DEF_SETS = [{ buy: [0.02, 0.05, 0.07, 0.1], sell: [10, 25, 50, 100] }, { buy: [0.1, 0.25, 0.5, 1], sell: [10, 25, 50, 100] }, { buy: [0.5, 1, 2, 5], sell: [25, 50, 75, 100] }]

  // ---------------------------------------------------------------- CSS: flat, hairlines, Axiom's colours (sampled from the reference)
  const CSS = `
.view[data-view="coin"] { padding: 0 !important; margin: 0 -28px; animation: none !important; }
html.cx-on .main { padding-bottom: 0 !important; }
.cx { --sf: #18181b; --pl: #101014; --ln: #28282c; --it: #1c1c20; --tx: #e6e7ea; --t2: #a1a3a8; --t3: #6f727a; --g: #2fd189; --r: #f2546a; --bl: #5aa9ff; --a: #f0be5e; --pk: #ec397a;
  display: grid; grid-template-columns: minmax(0, 1fr) var(--tw, 255px); grid-template-rows: 46px minmax(0, 1fr) var(--bh, 118px); height: var(--cxh, calc(100vh - 94px)); background: var(--sf); border-top: 1px solid var(--ln); color: var(--tx); font: 400 12px/16px var(--ui); font-variant-numeric: tabular-nums; overflow: hidden; }
.cx *, .cx *::before, .cx *::after { transition: none !important; animation: none !important; }
.cx [hidden] { display: none !important; }
.cx button { font-family: var(--ui); }
.cx svg.trx-i { flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.cx-sol { display: inline-block; width: 10px; height: 10px; vertical-align: -1px; margin-right: 2px; }
.cx-ib { width: 24px; height: 24px; display: inline-grid; place-items: center; border: 0; border-radius: 2px; background: none; color: var(--t3); cursor: pointer; padding: 0; flex: none; } .cx-ib:hover { color: var(--tx); background: #222226; }
.cx-ib svg.trx-i { width: 15px; height: 15px; }
/* header */
.cx-hd { grid-column: 1; grid-row: 1; display: flex; align-items: center; gap: 22px; padding: 0 12px 0 6px; border-bottom: 1px solid var(--ln); min-width: 0; overflow: hidden; }
.cx-id { flex: none; display: flex; align-items: center; gap: 8px; min-width: 0; max-width: 340px; }
.cx-pic { position: relative; width: 30px; height: 30px; flex: none; }
.cx-pic .cx-av { width: 30px; height: 30px; border-radius: 2px; overflow: hidden; background: #222; display: grid; place-items: center; color: var(--t3); font: 600 11px var(--ui); box-shadow: 0 0 0 1.5px var(--pc, #333); }
.cx-pic .cx-av img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cx-pic i { position: absolute; right: -4px; bottom: -4px; width: 13px; height: 13px; border-radius: 50%; overflow: hidden; border: 1.5px solid var(--sf); background: var(--sf); } .cx-pic i img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cx-nm { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.cx-nm .l1 { display: flex; align-items: baseline; gap: 6px; min-width: 0; } .cx-nm .l1 b { font: 600 14px/18px var(--ui); color: var(--tx); white-space: nowrap; } .cx-nm .l1 span { font: 400 12.5px/18px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cx-nm .l2 { display: flex; align-items: center; gap: 7px; font: 500 12px/16px var(--ui); color: var(--t3); white-space: nowrap; } .cx-nm .l2 .ag { color: var(--g); font-weight: 600; }
.cx-nm .l2 a, .cx-nm .l2 button { color: var(--t3); display: inline-grid; place-items: center; border: 0; background: none; padding: 0; cursor: pointer; text-decoration: none; } .cx-nm .l2 a:hover, .cx-nm .l2 button:hover { color: var(--tx); }
.cx-nm .l2 svg.trx-i { width: 13px; height: 13px; }
.cx-mc { flex: none; font: 600 18px/22px var(--ui); color: var(--tx); }
.cx-f { flex: none; display: flex; flex-direction: column; gap: 1px; } .cx-f span { font: 400 11.5px/14px var(--ui); color: var(--t3); white-space: nowrap; } .cx-f b { font: 500 12.5px/16px var(--ui); color: var(--tx); white-space: nowrap; } .cx-f b.g { color: var(--g); } .cx-f b.r { color: var(--r); }
.cx-f.ho { flex-direction: row; align-items: center; gap: 4px; } .cx-f.ho b { font-size: 13px; } .cx-f.ho svg.trx-i { width: 15px; height: 15px; color: var(--a); }
.cx-hsp { flex: 1; }
.cx-hact { flex: none; display: flex; gap: 2px; align-items: center; }
.cx-lb { display: inline-flex; align-items: center; gap: 5px; height: 24px; padding: 0 9px 0 7px; margin-right: 6px; border: 1px solid rgba(var(--acc-rgb), .45); border-radius: 2px; background: rgba(var(--acc-rgb), .12); color: rgb(var(--acc-rgb)); font: 600 12px var(--ui); cursor: pointer; } .cx-lb:hover { background: rgb(var(--acc-rgb)); color: var(--acc-ink, #000); } .cx-lb svg.trx-i { width: 13px; height: 13px; }
/* 5m block over the trades column */
.cx-vol { grid-column: 2; grid-row: 1; display: grid; grid-template-columns: .9fr 1.15fr 1.1fr 1fr; align-items: center; gap: 4px; padding: 0 8px 0 10px; border-left: 1px solid var(--ln); border-bottom: 1px solid var(--ln); }
.cx-vol div { min-width: 0; display: flex; flex-direction: column; gap: 1px; } .cx-vol span { font: 400 11px/13px var(--ui); color: var(--t3); white-space: nowrap; } .cx-vol b { font: 500 11.5px/15px var(--ui); color: var(--tx); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .cx-vol b.g { color: var(--g); } .cx-vol b.r { color: var(--r); }
/* chart */
.cx-chart { grid-column: 1; grid-row: 2; position: relative; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.cx-bar { flex: none; display: flex; align-items: center; gap: 1px; height: 28px; padding: 0 6px; border-bottom: 1px solid var(--ln); overflow: hidden; white-space: nowrap; }
.cx-bar .sep { width: 1px; height: 16px; background: var(--ln); margin: 0 7px; flex: none; }
.cx-bar button, .cx-bar select { height: 24px; min-width: 24px; padding: 0 6px; border: 0; border-radius: 2px; background: none; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; flex: none; outline: 0; }
.cx-bar button:hover, .cx-bar select:hover { color: var(--tx); background: #222226; } .cx-bar button.on { color: var(--tx); } .cx-bar .acc { color: var(--pk) !important; } .cx-bar .dim { color: var(--t3); }
.cx-bar select option { background: #161619; color: var(--tx); }
.cx-bar .sp { flex: 1; } .cx-bar small { color: var(--t3); font: 500 12px var(--ui); padding: 0 6px; }
.cx-bar svg.trx-i { width: 15px; height: 15px; }
.cx-cbox { position: relative; flex: 1; min-height: 0; background: var(--pl); }
.cx-cbox > div { position: absolute; inset: 0; }
.cx-skel { position: absolute; inset: 0; background: var(--pl); display: grid; place-items: center; color: var(--t3); font: 400 12px var(--ui); }
.cx .dzc, .cx .dzc-st { background: var(--pl) !important; } .cx .dzc-foot { height: 26px; border-top: 1px solid var(--ln) !important; background: var(--sf); padding: 0 6px; gap: 1px; }
.cx .dzc-foot .cx-rg { all: unset; cursor: pointer; padding: 1px 7px; border-radius: 2px; font: 500 12px var(--ui); color: var(--t2); } .cx .dzc-foot .cx-rg:hover, .cx .dzc-foot .cx-rg.on { color: var(--tx); background: #222226; }
.cx .dzc-foot .dzc-tz { color: var(--t2); font: 500 11.5px var(--ui); margin-right: 8px; } .cx .dzc-foot .dzc-note { display: none; }
.cx .dzc-foot button.dzc-on { color: #8ab4ff; background: none; }
.cx .dzc-leg strong { color: #d1d4dc; font-weight: 500; } .cx .dzc-leg em { color: #868993; }
.cx .dzc-leg span b, .cx .dzc-leg .dzc-u b, .cx .dzc-leg .dzc-d b, .cx .dzc-leg .dzc-u, .cx .dzc-leg .dzc-d { color: #d1d4dc; }
.cx .dzc-leg strong::after { content: ''; display: inline-block; width: 8px; height: 8px; margin: 0 2px 0 9px; border-radius: 50%; background: #2fd189; box-shadow: 0 0 0 3px rgba(47,209,137,.18); vertical-align: 0; }
.cx.mono-off .dzc-leg span b { color: inherit; }
/* instant trade: small, floating, draggable */
.cx-it { position: absolute; z-index: 6; width: 238px; background: var(--it); border: 1px solid #2e2e33; border-radius: 3px; box-shadow: 0 10px 30px -12px rgba(0,0,0,.7); user-select: none; }
.cx-it .ith { display: flex; align-items: center; gap: 1px; height: 28px; padding: 0 4px; cursor: move; border-bottom: 1px solid #2a2a2f; }
.cx-it .ith button { height: 22px; min-width: 22px; padding: 0 5px; border: 0; border-radius: 2px; background: none; color: var(--t2); font: 600 12px var(--ui); cursor: pointer; display: inline-grid; place-items: center; } .cx-it .ith button:hover { color: var(--tx); background: #27272c; }
.cx-it .ith button.on { color: var(--pk); } .cx-it .ith .sp { flex: 1; } .cx-it .ith svg.trx-i { width: 13px; height: 13px; }
.cx-it .ith .itw { display: inline-flex; gap: 4px; align-items: center; font: 500 12px var(--ui); color: var(--t2); padding: 0 4px; } .cx-it .ith .itw.none { color: var(--a); }
.cx-it .itb { padding: 5px 6px 6px; display: flex; flex-direction: column; gap: 4px; }
.cx-it .itl { display: flex; align-items: center; justify-content: space-between; font: 500 12px var(--ui); color: var(--tx); padding: 0 2px; } .cx-it .itl small { color: var(--t3); font: 400 11.5px var(--ui); }
.cx-it .itg { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid #2e2e33; border-radius: 2px; overflow: hidden; }
.cx-it .itg button, .cx-it .itg input { height: 26px; border: 0; border-left: 1px solid #2e2e33; background: #17171a; color: var(--g); font: 600 12.5px var(--ui); cursor: pointer; text-align: center; min-width: 0; outline: 0; padding: 0; } .cx-it .itg > :first-child { border-left: 0; }
.cx-it .itg.s button, .cx-it .itg.s input { color: var(--r); } .cx-it .itg button:hover { background: #202024; } .cx-it .itg button:disabled { opacity: .5; cursor: progress; } .cx-it .itg input { color: var(--tx); cursor: text; }
.cx-it .itc { display: flex; gap: 4px; } .cx-it .itc input { flex: 1; min-width: 0; height: 22px; border: 1px solid #2e2e33; border-radius: 2px; background: #141417; color: var(--tx); font: 500 12px var(--ui); padding: 0 6px; outline: 0; }
.cx-it .itc button { height: 22px; padding: 0 9px; border: 0; border-radius: 2px; font: 600 12px var(--ui); cursor: pointer; background: rgba(47,209,137,.16); color: var(--g); } .cx-it .itc button.s { background: rgba(242,84,106,.16); color: var(--r); } .cx-it .itc button:disabled { opacity: .5; }
.cx-it .itp { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; padding: 6px 8px; border-top: 1px solid #2a2a2f; font: 500 11.5px var(--ui); } .cx-it .itp b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .cx-it .itp .g { color: var(--g); } .cx-it .itp .r { color: var(--r); }
.cx-it.fold .itb, .cx-it.fold .itp, .cx-it.fold .itw { display: none !important; }
.cx .cx-it { width: 268px; border-radius: 8px; border-color: #2c2c31; background: rgba(20,20,23,.96); backdrop-filter: blur(6px); box-shadow: 0 18px 50px -18px rgba(0,0,0,.85); overflow: hidden; }
.cx .cx-it .ith { height: 32px; padding: 0 6px; gap: 2px; border-bottom: 1px solid #232327; background: #18181b; }
.cx .cx-it .ith button { height: 24px; min-width: 26px; border-radius: 5px; font: 600 11.5px var(--mono); color: var(--t3); } .cx .cx-it .ith button.on { color: var(--tx); background: #26262b; }
.cx .cx-it .itw { display: flex; align-items: center; gap: 8px; width: 100%; height: 34px; padding: 0 10px; border: 0; border-bottom: 1px solid #232327; background: none; color: var(--tx); font: 500 12px var(--ui); cursor: pointer; text-align: left; }
.cx .cx-it .itw:hover { background: #1b1b1f; } .cx .cx-it .itw .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--t2); }
.cx .cx-it .itw b { display: inline-flex; align-items: center; font: 600 12px var(--mono); } .cx .cx-it .itw em { font: 500 10.5px var(--ui); font-style: normal; color: var(--t3); padding: 2px 6px; border-radius: 4px; background: #222226; } .cx .cx-it .itw svg { width: 11px; height: 11px; color: var(--t3); }
.cx .cx-it .itw.none .nm { color: var(--a); } .cx .cx-it .itw.slow em { color: var(--a); background: rgba(240,190,94,.12); } .cx .cx-it .tp-dot { width: 7px; height: 7px; border-radius: 50%; background: #6f727a; flex: none; } .cx .cx-it .tp-dot.i { background: var(--g); box-shadow: 0 0 0 3px rgba(47,209,137,.15); }
.cx .cx-it .itb { padding: 10px 10px 10px; gap: 6px; }
.cx .cx-it .itl { padding: 0; font: 600 11px var(--ui); letter-spacing: .06em; text-transform: uppercase; color: var(--t3); } .cx .cx-it .itl small { text-transform: none; letter-spacing: 0; font: 500 11px var(--mono); }
.cx .cx-it .itl:nth-of-type(n+2) { margin-top: 6px; }
.cx .cx-it .itg { gap: 4px; border: 0; border-radius: 0; overflow: visible; }
.cx .cx-it .itg button, .cx .cx-it .itg input { height: 30px; border: 1px solid rgba(47,209,137,.22); border-radius: 6px; background: rgba(47,209,137,.07); color: var(--g); font: 600 12.5px var(--mono); }
.cx .cx-it .itg button:hover { background: rgba(47,209,137,.16); border-color: rgba(47,209,137,.4); }
.cx .cx-it .itg.s button, .cx .cx-it .itg.s input { border-color: rgba(242,84,106,.22); background: rgba(242,84,106,.07); color: var(--r); } .cx .cx-it .itg.s button:hover { background: rgba(242,84,106,.16); border-color: rgba(242,84,106,.4); }
.cx .cx-it .itg input { color: var(--tx); background: #141417; border-color: #2c2c31; }
.cx .cx-it .itc { gap: 6px; } .cx .cx-it .itc input { height: 28px; border-radius: 6px; border-color: #2c2c31; background: #121215; font: 500 12px var(--mono); padding: 0 9px; } .cx .cx-it .itc input:focus { border-color: #3a3a40; }
.cx .cx-it .itc button { height: 28px; min-width: 58px; border-radius: 6px; background: var(--g); color: #06140d; font: 700 12px var(--ui); } .cx .cx-it .itc button.s { background: var(--r); color: #1a0508; } .cx .cx-it .itc button:hover { filter: brightness(1.08); }
.cx .cx-it .itp { gap: 0; padding: 0; border-top: 1px solid #232327; }
.cx .cx-it .itp b { display: block; white-space: nowrap; padding: 8px 10px; border-left: 1px solid #232327; font: 600 12px var(--mono); } .cx .cx-it .itp b:first-child { border-left: 0; }
.cx .cx-it .itp b::before { content: attr(data-l); display: block; margin-bottom: 3px; font: 500 9.5px var(--ui); letter-spacing: .07em; text-transform: uppercase; color: var(--t3); }
/* trades column */
.cx-trades { grid-column: 2; grid-row: 2; display: flex; flex-direction: column; min-height: 0; border-left: 1px solid var(--ln); }
.cx-tt { flex: none; display: flex; align-items: center; gap: 1px; height: 28px; padding: 0 6px; border-bottom: 1px solid var(--ln); }
.cx-tt button { height: 22px; padding: 0 7px; border: 0; border-radius: 2px; background: none; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; } .cx-tt button:hover { color: var(--tx); } .cx-tt button.on { color: var(--tx); background: #26262b; }
.cx-tt .sp { flex: 1; } .cx-tt small { color: var(--t3); font: 500 11px var(--ui); padding: 0 4px; }
.cx-th, .cx-tr { display: grid; grid-template-columns: 70px 58px minmax(0, 1fr) 30px; gap: 4px; align-items: center; padding: 0 8px 0 10px; }
.cx-th { flex: none; height: 22px; font: 500 11.5px var(--ui); color: var(--t3); } .cx-th span:last-child, .cx-tr span:last-child { text-align: right; }
.cx-tl { flex: 1; min-height: 0; overflow: auto; scrollbar-width: thin; scrollbar-color: #2c2c31 transparent; }
.cx-tr { height: 19px; font: 500 12px/19px var(--ui); color: var(--tx); } .cx-tr:hover { background: #202024; }
.cx-tr .b, .cx-tr .s { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; } .cx-tr .b { color: var(--g); } .cx-tr .s { color: var(--r); } .cx-tr .w { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--t2); } .cx-tr .w a { color: inherit; text-decoration: none; } .cx-tr .w a:hover { color: var(--tx); }
.cx-tr .w em { font-style: normal; font: 600 9.5px var(--ui); padding: 0 3px; border-radius: 2px; margin-left: 4px; background: rgba(90,169,255,.16); color: var(--bl); } .cx-tr .w em.dev { background: rgba(240,190,94,.16); color: var(--a); }
.cx-tr .ag { color: var(--t3); }
.cx-tr.mine { background: rgba(90,169,255,.07); }
.cx-empty { padding: 22px 12px; text-align: center; color: var(--t3); font: 400 12px var(--ui); }
.cx-skr { padding: 6px 10px; display: grid; gap: 6px; } .cx-skr div { height: 12px; background: #202024; }
/* bottom */
.cx-bot { grid-column: 1; grid-row: 3; display: flex; flex-direction: column; min-height: 0; border-top: 1px solid var(--ln); }
.cx-bt { flex: none; display: flex; align-items: center; gap: 2px; height: 30px; padding: 0 6px; border-bottom: 1px solid var(--ln); white-space: nowrap; overflow: hidden; }
.cx-bt button { height: 24px; padding: 0 9px; border: 0; border-radius: 2px; background: none; color: var(--t2); font: 500 13px var(--ui); cursor: pointer; } .cx-bt button:hover { color: var(--tx); } .cx-bt button.on { color: var(--tx); background: #26262b; }
.cx-bt button b { font-weight: 500; } .cx-bt .sp { flex: 1; } .cx-bt .sep { width: 1px; height: 16px; background: var(--ln); margin: 0 6px; }
.cx-bt .cx-chs button { font-size: 12px; padding: 0 7px; } .cx-bt .cx-chs button.on { background: #26262b; }
.cx-bt > *, .cx-bt .cx-chs > * { flex-shrink: 0; } .cx-bt .cx-chs { display: inline-flex; gap: 1px; }
.cx-bt small { flex: 0 1 auto !important; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--t3); font: 500 11px var(--ui); padding: 0 6px; }
.cx-tb { flex: 1; min-height: 0; overflow: auto; scrollbar-width: thin; scrollbar-color: #2c2c31 transparent; }
.cx-tbl { width: 100%; border-collapse: collapse; font: 500 12.5px var(--ui); color: var(--tx); }
.cx-tbl th { position: sticky; top: 0; height: 24px; padding: 0 10px; background: var(--sf); border-bottom: 1px solid var(--ln); font: 400 11.5px var(--ui); color: var(--t3); text-align: right; white-space: nowrap; z-index: 1; } .cx-tbl th:nth-child(-n+2) { text-align: left; }
.cx-tbl td { height: 34px; padding: 0 10px; border-bottom: 1px solid #222226; text-align: right; white-space: nowrap; } .cx-tbl td:nth-child(-n+2) { text-align: left; }
.cx-tbl tr:hover td { background: #1e1e22; } .cx-tbl .n { color: var(--t3); width: 22px; } .cx-tbl .w { color: var(--tx); } .cx-tbl .w a { color: inherit; text-decoration: none; } .cx-tbl .w a:hover { text-decoration: underline; }
.cx-tbl .w em { font-style: normal; font: 600 9.5px var(--ui); padding: 1px 4px; border-radius: 2px; margin-left: 5px; background: rgba(90,169,255,.16); color: var(--bl); } .cx-tbl .w em.dev { background: rgba(240,190,94,.16); color: var(--a); }
.cx-tbl .g { color: var(--g); } .cx-tbl .r { color: var(--r); } .cx-tbl .m { color: var(--t3); } .cx-tbl .sub { display: block; font: 400 10.5px/12px var(--ui); color: var(--t3); }
.cx-tbl .bar { display: inline-block; width: 46px; height: 3px; background: #2a2a2f; vertical-align: middle; margin-left: 6px; position: relative; overflow: hidden; } .cx-tbl .bar i { position: absolute; inset: 0 auto 0 0; background: var(--pk); }
.cx-tbl .tk { display: inline-flex; align-items: center; gap: 8px; } .cx-tbl .tk img { width: 20px; height: 20px; border-radius: 2px; object-fit: cover; } .cx-tbl .tk a { color: var(--tx); text-decoration: none; font-weight: 600; } .cx-tbl .tk a:hover { text-decoration: underline; }
.cx-tbl button { height: 22px; padding: 0 8px; border: 0; border-radius: 2px; background: rgba(242,84,106,.14); color: var(--r); font: 600 11.5px var(--ui); cursor: pointer; }
.cx-info { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); border-bottom: 1px solid #222226; }
.cx-info div { display: flex; flex-direction: column; gap: 1px; padding: 6px 10px; border-right: 1px solid #222226; min-width: 0; } .cx-info span { font: 400 11px var(--ui); color: var(--t3); } .cx-info b { font: 600 12.5px var(--ui); color: var(--tx); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .cx-info b.g { color: var(--g); } .cx-info b.r { color: var(--r); }
.cx-kvs { display: flex; flex-wrap: wrap; gap: 6px 18px; padding: 8px 10px; font: 500 12px var(--ui); color: var(--t2); align-items: center; } .cx-kvs code { font: 500 11.5px var(--mono); color: var(--tx); } .cx-kvs button { height: 22px; padding: 0 8px; border: 1px solid var(--ln); border-radius: 2px; background: none; color: var(--t2); font: 500 11.5px var(--ui); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; } .cx-kvs button:hover { color: var(--tx); }
.cx-kvs svg.trx-i { width: 12px; height: 12px; }
/* bottom right: what your wallets did */
.cx-me { grid-column: 2; grid-row: 3; display: flex; flex-direction: column; justify-content: center; gap: 8px; padding: 6px 10px; border-left: 1px solid var(--ln); border-top: 1px solid var(--ln); min-height: 0; overflow: hidden; }
.cx-me .pn { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; } .cx-me .pn div { display: flex; flex-direction: column; gap: 1px; min-width: 0; } .cx-me .pn span { font: 400 11px var(--ui); color: var(--t3); } .cx-me .pn b { font: 500 12px var(--ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .cx-me .pn .g { color: var(--g); } .cx-me .pn .r { color: var(--r); }
.cx-wal { display: flex; align-items: center; gap: 6px; height: 24px; padding: 0 6px; border: 1px solid var(--ln); border-radius: 2px; background: none; color: var(--t2); font: 500 12px var(--ui); cursor: pointer; } .cx-wal span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; } .cx-wal.none span { color: var(--a); } .cx-wal b { color: var(--tx); font-weight: 500; } .cx-wal svg.trx-i { width: 13px; height: 13px; }
/* menus */
.cx-menu { position: fixed; z-index: 80; min-width: 190px; padding: 6px; background: #161619; border: 1px solid #2e2e33; border-radius: 3px; box-shadow: 0 14px 40px -12px rgba(0,0,0,.8); font: 500 12.5px var(--ui); color: #c8ccce; }
.cx-menu label { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 28px; padding: 0 6px; cursor: pointer; border-radius: 2px; } .cx-menu label:hover { background: #202024; } .cx-menu input { accent-color: #ec397a; }
@media (max-width: 1100px) { .cx { --tw: 230px; } .cx-hd { gap: 14px; } }
`

  // ---------------------------------------------------------------- state
  let P = null, S = null, built = false, timers = [], chartApi = null, feedObj = null, clockT = 0
  const sets = () => { const p = lsGet(PKEY, null); return p && Array.isArray(p.sets) && p.sets.length === 3 ? p : { p: 0, sets: DEF_SETS.map((x) => ({ buy: [...x.buy], sell: [...x.sell] })), amt: '', pct: '' } }
  const cur = () => { const s = sets(); return s.sets[s.p] || DEF_SETS[0] }
  const chartPref = () => ({ tf: '1S', unit: 'mc', cur: 'usd', marks: true, vol: false, grid: true, mono: true, ...lsGet(CKEY, {}) })

  let cssOn = false
  function css() { if (cssOn) return; cssOn = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st) }
  function build() {
    if (built) return true
    const view = document.querySelector('.view[data-view="coin"]'); if (!view) return false
    built = true
    css()
    TR()?.sprite?.()
    return true
  }
  const TW = () => window.DzzTrWallet?.get?.() || { addr: (typeof sol === 'string' && sol) || window.dzzSolAddr?.() || '', secret: null, name: 'Phantom', instant: false }
  const me = () => TW().addr
  const ownWallets = () => (me() ? [{ publicKey: me(), name: 'Your wallet' }] : [])
  const mineSet = () => { const s = new Set((TR()?.picked?.() || []).map((w) => w.publicKey)); if (typeof sol === 'string' && sol) s.add(sol); return s }   // eslint-disable-line no-undef
  const trackedSet = () => new Set(ownWallets().map((w) => w.publicKey))
  const walletName = (a) => ownWallets().find((w) => w.publicKey === a)?.name || ''

  // ---------------------------------------------------------------- open / close
  function open(mint) {
    if (!build()) return
    if (S?.mint === mint) { place(); return }
    close()
    const t = TR()?.token?.(mint) || null
    S = { mint, t, a: t?.j || null, trades: new Map(), side: new Map(), list: [], tabs: new Set(), small: false, btab: 'hold', chip: 'all', inSol: true, holders: null, hcount: null, top: null, devStats: null, hold: {}, ath: null, edit: false, at: now(), dueH: 0, dueT: 0 }
    document.documentElement.classList.add('cx-on')
    render(); place()
    refresh(); trades(); athLoad(); bottom(); holdings(); setTimeout(sideTrades, 1200)
    timers.push(setInterval(() => { if (!document.hidden) sideTrades() }, 15000))
    timers.push(setInterval(() => { if (!document.hidden) trades() }, 2000))
    timers.push(setInterval(() => { if (!document.hidden) refresh() }, 5000))
    timers.push(setInterval(() => { if (!document.hidden) { paintTrades(); paintHead() } }, 1000))
    timers.push(setInterval(() => { if (!document.hidden) { bottom(); holdings() } }, 4000))
    mountChart()
  }
  function close() {
    for (const t of timers) { if (t?.stop) { try { t.stop() } catch {} } else clearInterval(t) } timers = []; clearInterval(clockT)
    try { feedObj?.stop() } catch {} try { chartApi?.destroy() } catch {} feedObj = chartApi = null
    closeMenu(); S = null; document.documentElement.classList.remove('cx-on')
  }
  function place() {
    const view = document.querySelector('.view[data-view="coin"]'); if (!view || !P) return
    if (P.parentElement !== view) view.replaceChildren(P)
    if (scrollY) scrollTo(0, 0)
    setH(); requestAnimationFrame(setH)
    const vt = $('viewTitle'); if (vt) vt.textContent = S?.t?.sym ? '$' + S.t.sym : 'Coin'
    document.title = 'dzz · ' + (S?.t?.sym ? '$' + S.t.sym : 'coin')
  }
  // the page fills the window under the top bar; the chart ends at 81 % of the window height like Axiom's
  function setH() {
    if (!P?.isConnected) return
    const top = P.getBoundingClientRect().top + scrollY, bar = document.querySelector('.sbar')?.offsetHeight || 30   // page position, whatever the scroll
    const h = Math.max(520, Math.floor(innerHeight - top - bar)), bh = Math.max(96, Math.round(innerHeight * 0.19 - bar))
    P.style.setProperty('--cxh', h + 'px'); P.style.setProperty('--bh', bh + 'px')
    fitIt()
  }

  // ---------------------------------------------------------------- the shell (drawn at once from what Pulse knows)
  function render() {
    const cp = chartPref()
    P = document.createElement('div'); P.className = 'cx' + (cp.mono ? '' : ' mono-off'); P.id = 'cx'
    P.innerHTML = `
      <header class="cx-hd">
        <button type="button" class="cx-ib" data-a="back" title="Back to Pulse">${ic('back')}</button>
        <div class="cx-id"><div class="cx-pic" id="cxPic"></div><div class="cx-nm"><div class="l1"><b id="cxSym"></b><span id="cxName"></span></div><div class="l2" id="cxL2"></div></div></div>
        <div class="cx-mc" id="cxMc"></div>
        <div id="cxFigs" style="display:flex;align-items:center;gap:22px;min-width:0;overflow:hidden"></div>
        <span class="cx-hsp"></span>
        <div class="cx-hact"><button type="button" class="cx-lb" data-a="launch" data-launch="${esc(S.mint)}" title="Launch a copy on dzz: a new draft with this coin's name, ticker, picture and links on your last setup. Shift+click: launch now. Right-click: more">${ic('rocket')}Launch</button><button type="button" class="cx-ib" data-a="check" title="Token check">${ic('shield')}</button><button type="button" class="cx-ib" data-a="hide" title="Hide this coin in Pulse" id="cxHideB">${ic('eyeoff')}</button><button type="button" class="cx-ib" data-a="hidedev" title="Hide every coin of this dev">${ic('devoff')}</button><button type="button" class="cx-ib" data-a="share" title="Post the coin on X">${ic('share')}</button></div>
      </header>
      <div class="cx-vol" id="cxVol"></div>
      <section class="cx-chart" id="cxChart">
        <div class="cx-bar" id="cxTools">
          <select id="cxTf" title="Timeframe">${TFS.map(([r, l]) => `<option value="${r}"${cp.tf === r ? ' selected' : ''}>${l}</option>`).join('')}</select><span class="sep"></span>
          <button type="button" data-a="mono" title="Candle colours: Axiom mono or green / red">${ic('top')}</button><span class="sep"></span>
          <button type="button" data-a="display">Display ${ic('chev')}</button><span class="sep"></span>
          <button type="button" data-a="marks" title="Hide or show your and the dev's trade marks">${ic(cp.marks ? 'eye' : 'eyeoff')}Hide All</button><span class="sep"></span>
          <button type="button" data-a="first" title="Show the chart from its first candle">${ic('back')}First candle</button><span class="sep"></span>
          <button type="button" data-cur="usd">USD</button><span class="dim">/</span><button type="button" data-cur="native">SOL</button><span class="sep"></span>
          <button type="button" data-unit="mc">MarketCap</button><span class="dim">/</span><button type="button" data-unit="price">Price</button><span class="sep"></span>
          <button type="button" data-a="reset" title="Reset the view">${ic('back')}</button>
          <span class="sp"></span><small>dzz</small><button type="button" data-a="it" title="Instant trade panel">${ic('bolt')}</button><button type="button" data-a="full" title="Full screen">${ic('cols')}</button><button type="button" data-a="shot" title="Save the chart as an image">${ic('share')}</button>
        </div>
        <div class="cx-cbox" id="cxCbox"><div class="cx-skel">Loading candles…</div></div>
        <div class="cx-it" id="cxIt"></div>
      </section>
      <section class="cx-trades">
        <div class="cx-tt" id="cxTT"><button type="button" data-tt="mine" title="Your quick-buy wallets and the connected wallet">Mine</button><button type="button" data-tt="tracked" title="Every dzz wallet of yours">Tracked</button><button type="button" data-tt="dev">Dev</button><span class="sp"></span><small id="cxTN"></small><button type="button" class="cx-ib" data-a="small" title="Hide trades under 0.05 SOL">${ic('filter')}</button></div>
        <div class="cx-th"><span>Amnt</span><span>MC</span><span>Trader</span><span>Age</span></div>
        <div class="cx-tl" id="cxTL"><div class="cx-skr">${'<div></div>'.repeat(18)}</div></div>
      </section>
      <section class="cx-bot">
        <div class="cx-bt" id="cxBT"><button type="button" data-bt="pos">Positions</button><button type="button" data-bt="hold" class="on">Holders <b id="cxHC"></b></button><button type="button" data-bt="top">Top Traders</button><button type="button" data-bt="devt">Dev Tokens <b id="cxDC"></b></button><button type="button" data-bt="info">Token Info</button>
          <span class="sp"></span><span class="cx-chs" id="cxChips"><button type="button" data-chip="all" class="on">All</button><button type="button" data-chip="mine">Mine</button><button type="button" data-chip="tracked">Tracked</button><button type="button" data-chip="dev">Dev</button></span><span class="sep"></span><button type="button" data-a="insol" id="cxInSol" title="Values in SOL or USD">${SOLM}SOL</button><small id="cxBN"></small></div>
        <div class="cx-tb" id="cxTB"></div>
      </section>
      <aside class="cx-me"><div class="pn" id="cxPnl"></div><button type="button" class="cx-wal" id="cxWal">${ic('wallet')}<span></span><b id="cxWB"></b>${ic('chev')}</button></aside>`
    P.addEventListener('click', onClick)
    P.querySelector('#cxTf').addEventListener('change', (e) => { chartSet({ tf: e.target.value }); attach(); paintRange('') })
    buildIt()
    paintTools(); paintHead(); paintInfoBits(); paintWal(); paintPnl(); paintBottom()
  }

  // ---------------------------------------------------------------- header + 5m block
  const supply = () => S.a?.circSupply || S.a?.totalSupply || (S.t?.lp?.startsWith('pump') ? 1e9 : null)
  const price = () => S.a?.usdPrice || (S.t?.mc && supply() ? S.t.mc / supply() : null)
  const setT = (sel, v) => { const el = P?.querySelector(sel); if (el && el._v !== v) { el._v = v; el.textContent = v } }
  const setH2 = (sel, v) => { const el = P?.querySelector(sel); if (el && el._h !== v) { el._h = v; el.innerHTML = v } }
  function paintHead() {
    if (!S || !P) return
    const f = F(), t = S.t || {}, a = S.a || {}
    const sym = t.sym || a.symbol || '', name = t.name || a.name || '', icon = t.icon || a.icon || '', lp = t.lp || a.launchpad || ''
    const pic = P.querySelector('#cxPic')
    if (pic._k !== icon + lp) { pic._k = icon + lp; const pu = TR()?.pad?.logo(lp); pic.style.setProperty('--pc', TR()?.pad?.color(lp) || '#333'); pic.innerHTML = `<div class="cx-av">${icon ? `<img src="${esc(icon)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : esc(sym.slice(0, 2).toUpperCase() || '?')}</div>${pu ? `<i title="${esc(TR()?.pad?.name(lp) || '')}"><img src="${esc(pu)}" alt="" onerror="this.remove()"></i>` : ''}` }
    setT('#cxSym', sym || f.short?.(S.mint) || ''); setT('#cxName', name)
    const created = t.created || Date.parse(a.firstPool?.createdAt || a.createdAt || '') || 0
    const x = t.x || a.twitter || '', web = t.web || a.website || '', tg = t.tg || a.telegram || ''
    setH2('#cxL2', `<span class="ag">${created ? esc(f.fAge(now() - created)) : '—'}</span><button type="button" data-a="copy" title="Copy ${esc(S.mint)}">${ic('copy')}</button>${x ? `<a href="${esc(x)}" target="_blank" rel="noopener" data-xprev="${esc(x)}">${ic('x')}</a>` : ''}${web ? `<a href="${esc(web)}" target="_blank" rel="noopener" title="${esc(web)}">${ic('web')}</a>` : ''}${tg ? `<a href="${esc(tg)}" target="_blank" rel="noopener" title="Telegram">${ic('tg')}</a>` : ''}<a href="https://x.com/search?q=${encodeURIComponent(S.mint)}&f=live" target="_blank" rel="noopener" title="Search the CA on X">${ic('search')}</a><a href="https://solscan.io/token/${esc(S.mint)}" target="_blank" rel="noopener" title="Solscan">${ic('share')}</a>`)
    const mc = a.mcap ?? t.mc ?? null
    setT('#cxMc', mc != null ? f.fU(mc) : '—')
    if (x && !S.xWarm) { S.xWarm = true; window.DzzX?.fetch?.(x) }   // the post is ready before the pointer gets there
    const ath = Math.max(S.ath || 0, mc || 0) || null, px = price(), bc = t.grad || a.graduatedPool ? null : (a.bondingCurve ?? t.bc)
    const pxs = px ? (px >= 1 ? '$' + px.toFixed(4) : '$' + (window.DzzChart?.fmt ? DzzChart.fmt(px) : px.toPrecision(3))) : '—'
    const hold = a.holderCount ?? t.hold
    setH2('#cxFigs', [
      `<div class="cx-f"><span>ATH</span><b>${ath ? f.fU(ath) : '—'}</b></div>`, `<div class="cx-f"><span>Price</span><b>${esc(pxs)}</b></div>`,
      `<div class="cx-f ho" title="Holders">${ic('crown')}<b>${hold != null ? f.fI(hold) : '—'}</b></div>`,
      `<div class="cx-f"><span>Global Fees Paid</span><b>${(a.fees ?? t.fees) != null ? SOLM + f.fS(a.fees ?? t.fees) : '—'}</b></div>`,
      `<div class="cx-f"><span>Liquidity</span><b>${a.liquidity != null ? f.fU(a.liquidity) : t.liq != null ? f.fU(t.liq) : '—'}</b></div>`,
      `<div class="cx-f"><span>Supply</span><b>${supply() ? f.fN(supply()) : '—'}</b></div>`,
      `<div class="cx-f"><span>${bc != null ? 'B.Curve' : 'Pool'}</span><b class="${bc != null && bc >= 70 ? 'g' : ''}">${bc != null ? bc.toFixed(1) + '%' : 'Migrated'}</b></div>`,
    ].join(''))
    const s5 = a.stats5m || {}, bv = s5.buyVolume || 0, sv = s5.sellVolume || 0
    setH2('#cxVol', `<div><span>5m Vol</span><b>${f.fU(bv + sv)}</b></div><div><span>Buys</span><b class="g">${f.fI(s5.numBuys || 0)} / ${f.fU(bv)}</b></div><div><span>Sells</span><b class="r">${f.fI(s5.numSells || 0)} / ${f.fU(sv)}</b></div><div><span>Net Vol.</span><b class="${bv - sv >= 0 ? 'g' : 'r'}">${bv - sv >= 0 ? '+' : '-'}${f.fU(Math.abs(bv - sv))}</b></div>`)
    const vt = $('viewTitle'); if (vt && sym && location.hash.startsWith('#coin/')) vt.textContent = '$' + sym
    if (S.btab === 'info') paintBottom()
  }
  function paintInfoBits() { if (!S || !P) return; const hid = TR()?.isHidden?.(S.t || S.mint); const b = P.querySelector('#cxHideB'); if (b) { b.innerHTML = ic(hid ? 'eye' : 'eyeoff'); b.title = hid ? 'Unhide this coin in Pulse' : 'Hide this coin in Pulse' } }

  // ---------------------------------------------------------------- data
  async function refresh() {
    const s = S; if (!s) return
    try {
      const j = await get('/v1/assets/search?query=' + s.mint)
      const a = (Array.isArray(j) ? j : []).find((x) => x?.id === s.mint); if (!a || S !== s) return
      s.a = { ...(s.a || {}), ...a }; s.t = TR()?.fromAsset?.(a) || s.t
      paintHead(); paintPnl(); paintIt(); legendTitle()
    } catch {}
  }
  async function athLoad() {
    const s = S; if (!s) return
    try { const j = await get(`/v2/charts/${s.mint}?interval=1_HOUR&to=${now() + 60000}&candles=1000&type=mcap&quote=usd`, 10000); let hi = 0; for (const c of j?.candles || []) if (c.high > hi) hi = c.high; if (S === s) { s.ath = hi; paintHead() } } catch {}
  }
  const txRow = (x) => ({ id: x.txHash + ':' + (x.actionId || ''), sig: x.txHash, t: Date.parse(x.timestamp), buy: x.type === 'buy', sol: +x.nativeVolume || 0, usd: +x.usdVolume || 0, pu: +x.usdPrice || 0, w: x.traderAddress || '', amt: +x.amount || 0, blk: x.actionId || '' })
  // the dev's trades and your wallets' trades, however old (Jupiter's txs filtered by trader), for the chart's bubbles
  let sideBusy = false
  async function sideTrades() {
    const s = S; if (!s || sideBusy) return; sideBusy = true
    try {
      const dev = s.a?.dev || s.t?.devAddr, who = [...new Set([dev, ...mineSet(), ...[...trackedSet()].slice(0, 6)].filter(Boolean))]
      for (const w of who) {
        try { const j = await get(`/v1/txs/${s.mint}?limit=100&traderAddress=${w}`); if (S !== s) return; for (const x of j?.txs || []) { const r = txRow(x); if (r.w === w) s.side.set(r.id, r) } } catch {}
      }
      marks()
    } finally { sideBusy = false }
  }
  let trBusy = false
  async function trades() {
    const s = S; if (!s || trBusy) return; trBusy = true
    try {
      const j = await get(`/v1/txs/${s.mint}?limit=100`)
      if (S !== s) return
      for (const x of j?.txs || []) { const r = txRow(x); if (!s.trades.has(r.id)) s.trades.set(r.id, r) }
      s.list = [...s.trades.values()].sort((a, b) => b.t - a.t || (b.blk > a.blk ? 1 : -1)).slice(0, 300)
      if (s.trades.size > 600) s.trades = new Map(s.list.map((x) => [x.id, x]))
      s.tradesOk = true
      paintTrades(); marks()
    } catch { if (S === s && !s.tradesOk && !s.list.length) setH2('#cxTL', '<div class="cx-empty">Jupiter has no trades for this coin yet</div>') } finally { trBusy = false }
  }
  function paintTrades() {
    const s = S; if (!s || !P || !s.tradesOk) return
    const f = F(), mine = mineSet(), tr = trackedSet(), dev = s.a?.dev || s.t?.devAddr, sup = supply(), on = s.tabs
    const keep = (x) => (!on.size || (on.has('mine') && mine.has(x.w)) || (on.has('tracked') && tr.has(x.w)) || (on.has('dev') && x.w === dev)) && (!s.small || x.sol >= 0.05)
    const list = s.list.filter(keep).slice(0, 120), n = now()
    const html = list.length ? list.map((x) => `<div class="cx-tr${tr.has(x.w) ? ' mine' : ''}"><span class="${x.buy ? 'b' : 's'}">${SOLM}${f.fS(x.sol)}</span><span>${sup && x.pu ? f.fU(x.pu * sup) : '—'}</span><span class="w"><a href="https://solscan.io/tx/${esc(x.sig)}" target="_blank" rel="noopener" title="${esc(x.w)}">${esc(walletName(x.w) || x.w.slice(0, 4))}</a>${x.w === dev ? '<em class="dev">DEV</em>' : tr.has(x.w) ? '<em>YOU</em>' : ''}</span><span class="ag">${esc(f.fAge(n - x.t))}</span></div>`).join('')
      : `<div class="cx-empty">${!on.size ? 'No trades yet' : 'None of the last ' + s.list.length + ' trades match'}</div>`
    setH2('#cxTL', html); setT('#cxTN', s.list.length ? s.list.length + ' trades' : '')
  }
  // Axiom's trade bubbles (drawn by DzzChart.setBubbles): the dev's buys / sells as round dev badges, your trades as a pink "M",
  // your other dzz wallets and wallets Jupiter names (holders with an X / Padre identity) as initial / avatar bubbles, each at its
  // bar and at the trade's own price or market cap; hover = who, side, SOL and $, MC, time
  function idMap() {
    const m = new Map()
    for (const h of S?.holders || []) { const u = h.usernames || {}, id = u.twitter || u.padre || Object.values(u)[0]; if (id?.username) m.set(h.address, { name: (u.twitter ? '@' : '') + id.username, img: id.avatarUrl || '' }) }
    return m
  }
  function marks() {
    const s = S; if (!chartApi || !s) return
    const p = chartPref(), f = F(), tr = trackedSet(), mine = mineSet(), dev = s.a?.dev || s.t?.devAddr, sup = supply(), su = solUsd(), ids = idMap()
    const val = (x) => { const px = p.cur === 'usd' ? x.pu : x.amt > 0 ? x.sol / x.amt : null; if (!px) return null; return p.unit === 'mc' ? (sup ? px * sup : null) : px }
    const seen = new Set(), all = [...s.list, ...s.side.values()].filter((x) => (seen.has(x.id) ? false : seen.add(x.id))).sort((a, b) => a.t - b.t)
    const list = []
    for (const x of all) {
      const isDev = x.w === dev, isMine = mine.has(x.w), isTr = tr.has(x.w), id = ids.get(x.w)
      if (!isDev && !isMine && !isTr && !id) continue
      const kind = isDev ? 'dev' : isMine ? 'mine' : 'tracked', who = isDev ? 'Dev' : isMine ? 'You' + (walletName(x.w) ? ' (' + walletName(x.w) + ')' : '') : walletName(x.w) || id?.name || f.short(x.w)
      const mc = x.pu && sup ? x.pu * sup : null, d = new Date(x.t)
      list.push({ time: Math.floor(x.t / 1000), value: val(x), kind, side: x.buy ? 'buy' : 'sell', letter: isMine ? 'M' : (walletName(x.w) || id?.name?.replace(/^@/, '') || x.w)[0], img: kind === 'tracked' ? id?.img || '' : '',
        tip: { title: `${who} ${x.buy ? 'bought' : 'sold'}`, lines: [`${f.fS(x.sol)} SOL · ${f.fU(x.usd || (su ? x.sol * su : null))}`, mc ? 'MC ' + f.fU(mc) : '', `${d.toLocaleTimeString([], { hour12: false })} · ${f.fAge(now() - x.t)} ago`, f.short(x.w)].filter(Boolean) } })
    }
    chartApi.setMarkers([])
    chartApi.setBubbles(list.slice(-400), { visible: p.marks })
  }

  // ---------------------------------------------------------------- chart
  function mountChart() {
    const s = S; if (!s || !window.DzzChart) return
    const box = P.querySelector('#cxCbox')
    DzzChart.load().then(() => {
      if (S !== s) return
      const el = document.createElement('div'); box.replaceChildren(el)
      chartApi = DzzChart.create(el, {}); window.__cxChart = chartApi   // tests read the drawn bubbles from it
      feedObj = DzzChart.feed({ chain: 'solana', token: s.mint, jup: s.a || undefined, poll: true, usd: solUsd, refresh: () => 2000 })
      feedObj.start(); fastFeed(s, feedObj)
      look(); footer(el)
      attach(); marks()
    }).catch(() => { if (S === s) box.innerHTML = '<div class="cx-empty">The chart did not load. Check the connection, then open the coin again.</div>' })
  }
  // the chart's live edge from the chain (assets/fasttrades.js, 2026-12-23: "1s candles register so slow, they should be as quick as
  // axiom"): each trade's signature arrives over the page's one WebSocket about a second after the chain; the transaction is read and
  // parsed with the Live screen's parsers and drawn at once. Jupiter's own copy of the same trade (same signature) is dropped.
  function fastFeed(s, f) {
    const L = window.DzzLive; if (!L?._parseTx) return
    const load = () => window.DzzFast ? Promise.resolve(window.DzzFast) : new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = '/assets/fasttrades.js?v=1'; sc.onload = () => ok(window.DzzFast); sc.onerror = no; document.head.append(sc) })
    ;(async () => {
      const F = await load(); if (S !== s || feedObj !== f || !F) return
      let coin = null, supT = 1e9
      const v = await window.DzzTrade?.venueOf?.(s.mint).catch(() => null)
      if (/^meteora/.test(v?.venue || '')) {
        const c = await window.DzzTrade.curveState(s.mint).catch(() => null); if (!c || c.sol === false) return   // the coin page trades SOL pairs
        coin = { pool: c.migrated ? '' : c.pool, qmint: c.quoteMint, qdec: c.quoteDecimals, bdec: c.baseDecimals, supplyRaw: c.supply, qsol: true }; supT = c.supply / 10 ** c.baseDecimals
      }
      const seen = new Set()
      const stop = F.watch(s.mint, async (sig) => {
        if (S !== s || feedObj !== f || seen.has(sig)) return; seen.add(sig)
        const tx = await F.tx(sig); if (!tx || S !== s || feedObj !== f) return
        const meta = { signature: sig, slot: tx.slot, blockTime: tx.blockTime, err: null }
        const list = coin ? L._parseMetTx(tx, meta, s.mint, { coin }) : L._parseTx(tx, meta, s.mint)
        const ticks = list.filter((t) => t.mc > 0).map((t) => ({ id: t.id, t: t.t, pn: t.mc / supT, p0n: null, vn: t.sol || 0, sig, o: t.slot }))
        if (ticks.length) f.addTicks(ticks)
      })
      timers.push({ stop })
    })().catch(() => {})
  }
  // Axiom's chart (the owner's TradingView settings): white up / grey down candles, 1 px wicks of the same colour, grid both ways
  // rgba(200,201,209,.1), dashed #C8C9D1 crosshair, margins 10 % / 8 %, ~10.5 px a bar. "Candle colours" switches to green / red.
  function chartLook(c, p) {   // shared with Simulate (assets/simulate.js)
    const L = window.LightweightCharts; if (!c?.chart || !L) return
    const cross = { color: '#C8C9D1', width: 1, style: L.LineStyle.Dashed, labelBackgroundColor: '#2a2b31' }, grid = p.grid ? 'rgba(200,201,209,0.1)' : 'rgba(0,0,0,0)'
    c.chart.applyOptions({ layout: { background: { type: 'solid', color: '#101014' }, textColor: '#b2b5be', fontSize: 11 }, grid: { vertLines: { color: grid }, horzLines: { color: grid } },
      crosshair: { vertLine: cross, horzLine: cross }, rightPriceScale: { borderColor: '#28282c', scaleMargins: { top: 0.1, bottom: 0.08 } }, timeScale: { borderColor: '#28282c', barSpacing: 10.5, rightOffset: 6 } })
    const up = p.mono ? '#ffffff' : '#2fe3ac', dn = p.mono ? '#5a5a5f' : '#ec397a'
    c.candles.applyOptions({ upColor: up, downColor: dn, wickUpColor: up, wickDownColor: dn, borderVisible: false, priceLineColor: '#c8c9d1' })
    try { c.volume.applyOptions({ visible: !!p.vol }) } catch {}
  }
  function look() { const p = chartPref(); chartLook(chartApi, p); P.classList.toggle('mono-off', !p.mono) }
  // the first view: ~10.5 px a bar, the newest 6 bars from the right edge
  function chartSpan(c, w) { const n = (() => { try { return c.candles.data().length } catch { return 0 } })(); if (!n) return false; const want = Math.max(30, Math.floor((w - 70) / 10.5)); try { c.chart.timeScale().setVisibleLogicalRange({ from: n - 1 + 6 - want, to: n - 1 + 6 }) } catch {} return true }
  // the chart's footer like Axiom's: ranges 3m 1m 5d 1d on the left, the clock and % log auto on the right
  function footer(el) {
    const foot = el.querySelector('.dzc-foot'); if (!foot) return
    const wrap = document.createElement('span'); wrap.style.cssText = 'display:inline-flex;gap:1px;margin-right:auto'
    wrap.innerHTML = RANGES.map(([l]) => `<button type="button" class="cx-rg" data-rng="${l}">${l}</button>`).join('')
    foot.prepend(wrap)
    const tz = foot.querySelector('.dzc-tz'), base = tz?.textContent || ''
    const tick = () => { if (tz) { const d = new Date(); tz.textContent = d.toLocaleTimeString([], { hour12: false }) + ' ' + base } }
    tick(); clearInterval(clockT); clockT = setInterval(tick, 1000)
  }
  function attach(keepView) {
    if (!chartApi || !feedObj) return
    const p = chartPref(), D = DzzChart.fmt
    chartApi.setFormat(D, (v) => (p.cur === 'usd' ? '$' : '') + D(v))
    chartApi.attach(feedObj, p.unit + ':' + p.cur, p.tf, { keepView })
    legendTitle()
    if (!keepView) spacing()
  }
  function legendTitle() {
    if (!chartApi || !S) return
    const p = chartPref(), sym = S.t?.sym || S.a?.symbol || F().short?.(S.mint), lp = S.t?.lp || S.a?.launchpad || ''
    const venue = S.t?.grad || S.a?.graduatedPool ? (/met/.test(lp) ? 'Meteora DAMM' : /pump/.test(lp) ? 'Pump AMM' : 'DEX') : (TR()?.pad?.name(lp) || 'curve')
    const tf = (TFS.find((x) => x[0] === p.tf) || [, p.tf])[1]
    chartApi.setTitle(`${S.t?.name || S.a?.name || sym}/${p.cur === 'usd' ? 'USD' : 'SOL'} on ${venue} · ${tf} · dzz`, '')
  }
  function spacing() {
    const c = chartApi, s = S; let tries = 0
    const go = () => {
      if (chartApi !== c || S !== s) return
      if (!chartSpan(c, P.querySelector('#cxCbox')?.clientWidth || 600) && ++tries < 15) setTimeout(go, 350)
    }
    setTimeout(go, 250)
  }
  function chartSet(o) { lsSet(CKEY, { ...chartPref(), ...o }); paintTools() }
  function paintTools() {
    if (!P) return
    const p = chartPref(), tb = P.querySelector('#cxTools')
    const sel = tb.querySelector('#cxTf'); if (sel && sel.value !== p.tf) sel.value = p.tf
    tb.querySelectorAll('[data-cur]').forEach((b) => b.classList.toggle('acc', b.dataset.cur === p.cur)); tb.querySelectorAll('[data-unit]').forEach((b) => b.classList.toggle('acc', b.dataset.unit === p.unit))
    const m = tb.querySelector('[data-a="marks"]'); m.classList.toggle('acc', !p.marks); m.innerHTML = ic(p.marks ? 'eye' : 'eyeoff') + 'Hide All'
    tb.querySelector('[data-a="mono"]').title = p.mono ? 'Candles: Axiom mono (click for green / red)' : 'Candles: green / red (click for Axiom mono)'
    tb.querySelector('[data-a="it"]').classList.toggle('acc', !lsGet(ITKEY, {}).off)
  }
  function paintRange(lab) { P?.querySelectorAll('.cx-rg').forEach((b) => b.classList.toggle('on', b.dataset.rng === lab)) }
  function range(lab) {
    const r = RANGES.find((x) => x[0] === lab); if (!r || !chartApi) return
    paintRange(lab); chartSet({ tf: r[2] }); attach()
    const to = Math.floor(now() / 1000), from = to - r[1]
    const go = () => { try { chartApi.chart.timeScale().setVisibleRange({ from, to }) } catch {} }
    setTimeout(go, 700); setTimeout(go, 2000)
  }
  let menu = null
  function closeMenu() { menu?.remove(); menu = null }
  function displayMenu(anchor) {
    if (menu) return closeMenu()
    const p = chartPref(), r = anchor.getBoundingClientRect()
    menu = document.createElement('div'); menu.className = 'cx-menu'
    menu.innerHTML = [['marks', 'Your and the dev\'s trades'], ['vol', 'Volume bars'], ['grid', 'Grid lines'], ['mono', 'Axiom mono candles']].map(([k, l]) => `<label>${l}<input type="checkbox" data-k="${k}" ${p[k] ? 'checked' : ''}></label>`).join('')
    document.body.append(menu); menu.style.left = r.left + 'px'; menu.style.top = r.bottom + 4 + 'px'
    menu.onchange = (e) => { const k = e.target.dataset.k; chartSet({ [k]: e.target.checked }); look(); if (k === 'marks') marks() }
  }
  document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target) && !e.target.closest?.('[data-a="display"]')) closeMenu() }, true)

  // ---------------------------------------------------------------- instant trade (floating, draggable, foldable; place kept)
  function buildIt() {
    const it = P.querySelector('#cxIt'), st = lsGet(ITKEY, {})
    it.hidden = !!st.off; it.classList.toggle('fold', !!st.fold)
    it.innerHTML = `<div class="ith" data-drag="1"><span class="trx-i" style="width:16px;display:inline-grid;place-items:center;color:var(--t3)">${ic('cols')}</span>${[0, 1, 2].map((i) => `<button type="button" data-set="${i}">P${i + 1}</button>`).join('')}<button type="button" data-a="edit" title="Edit the presets">${ic('sliders')}</button><span class="sp"></span><button type="button" data-a="fold" title="Fold">${ic('chev')}</button><button type="button" data-a="itoff" title="Close (the bolt in the toolbar brings it back)">${ic('close')}</button></div>
      <button type="button" class="itw" id="cxItW" data-a="wal" title="Trading wallet: click to change"><span class="tp-dot"></span><span class="nm"></span><b id="cxItBal"></b><em></em>${ic('chev')}</button>
      <div class="itb"><div class="itl"><span>Buy</span><small>SOL</small></div><div class="itg" id="cxItB"></div><div class="itc"><input id="cxAmt" inputmode="decimal" placeholder="Custom amount"><button type="button" id="cxGoB">Buy</button></div>
        <div class="itl"><span>Sell</span><small id="cxItHold"></small></div><div class="itg s" id="cxItS"></div><div class="itc"><input id="cxPct" inputmode="decimal" placeholder="Custom %"><button type="button" class="s" id="cxGoS">Sell</button></div></div>
      <div class="itp" id="cxItP"></div>`
    const ss = sets(); it.querySelector('#cxAmt').value = ss.amt || ''; it.querySelector('#cxPct').value = ss.pct || ''
    it.querySelector('#cxAmt').addEventListener('change', (e) => { const x = sets(); x.amt = e.target.value.trim(); lsSet(PKEY, x) })
    it.querySelector('#cxPct').addEventListener('change', (e) => { const x = sets(); x.pct = e.target.value.trim(); lsSet(PKEY, x) })
    it.querySelector('#cxAmt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.target.blur(); it.querySelector('#cxGoB').click() } })
    it.querySelector('#cxPct').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.target.blur(); it.querySelector('#cxGoS').click() } })
    // drag by the top row
    it.querySelector('.ith').addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return
      const box = P.querySelector('#cxChart').getBoundingClientRect(), r = it.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top
      const mv = (ev) => { it.style.left = Math.max(0, Math.min(box.width - r.width, ev.clientX - box.left - dx)) + 'px'; it.style.top = Math.max(28, Math.min(box.height - 30, ev.clientY - box.top - dy)) + 'px' }
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); lsSet(ITKEY, { ...lsGet(ITKEY, {}), x: parseFloat(it.style.left), y: parseFloat(it.style.top) }) }
      addEventListener('pointermove', mv); addEventListener('pointerup', up); e.preventDefault()
    })
    paintIt(); fitIt()
  }
  // Axiom's spot: 32 px from the chart's left, 150 px under its toolbar top
  function fitIt() { const it = P?.querySelector('#cxIt'); if (!it) return; const st = lsGet(ITKEY, {}), box = P.querySelector('#cxChart'); const W = box?.clientWidth || 800, H = box?.clientHeight || 500; it.style.left = Math.max(0, Math.min(W - 272, st.x ?? 32)) + 'px'; it.style.top = Math.max(28, Math.min(H - 32, st.y ?? Math.round(H * 0.35))) + 'px' }   // Axiom's spot: 35 % down the chart
  function paintIt() {
    const it = P?.querySelector('#cxIt'); if (!it || !S) return
    const ss = sets(), c = ss.sets[ss.p], f = F(), ed = S.edit
    it.querySelectorAll('[data-set]').forEach((b) => b.classList.toggle('on', +b.dataset.set === ss.p))
    it.querySelector('[data-a="edit"]').classList.toggle('on', ed)
    setH2('#cxItB', ed ? c.buy.map((v, i) => `<input data-eb="${i}" value="${v}" inputmode="decimal">`).join('') : c.buy.map((v, i) => `<button type="button" data-buy="${i}">${v}</button>`).join(''))
    setH2('#cxItS', ed ? c.sell.map((v, i) => `<input data-es="${i}" value="${v}" inputmode="decimal">`).join('') : c.sell.map((v, i) => `<button type="button" data-sell="${i}">${v}%</button>`).join(''))
    const L = ledger(), px = price(), su = solUsd(); let tok = 0; for (const v of Object.values(S.hold || {})) tok += tokensOf(v)
    const holdSol = px && su ? (tok * px) / su : null, pnl = holdSol != null ? L.s + holdSol - L.b : null
    setH2('#cxItP', `<b class="g" data-l="Bought">${SOLM}${f.fS(L.b)}</b><b class="r" data-l="Sold">${SOLM}${f.fS(L.s)}</b><b data-l="Holding">${SOLM}${holdSol != null ? f.fS(holdSol) : '—'}</b><b data-l="PnL" class="${pnl == null ? '' : pnl >= 0 ? 'g' : 'r'}">${pnl == null ? '—' : (pnl >= 0 ? '+' : '-') + f.fS(Math.abs(pnl)) + (L.b > 0 ? ` (${pnl >= 0 ? '+' : '-'}${Math.round(Math.abs(pnl / L.b) * 100)}%)` : '')}</b>`)
    const sym = S.t?.sym || S.a?.symbol || ''; setT('#cxItHold', tok > 0 ? `${f.fN(tok)} ${sym}` : `0 ${sym}`)
  }
  function editToggle() {
    const s = S; if (s.edit) {
      const x = sets(), c = x.sets[x.p]
      P.querySelectorAll('#cxItB input').forEach((i, k) => { if (+i.value > 0) c.buy[k] = +(+i.value).toFixed(4) })
      P.querySelectorAll('#cxItS input').forEach((i, k) => { if (+i.value > 0 && +i.value <= 100) c.sell[k] = +(+i.value).toFixed(2) })
      lsSet(PKEY, x)
    }
    s.edit = !s.edit; paintIt()
  }

  // ---------------------------------------------------------------- bottom tabs
  async function bottom(force) {
    const s = S; if (!s) return
    const dev = s.a?.dev || s.t?.devAddr
    if ((s.btab === 'hold' || s.hcount == null) && (force || now() > s.dueH)) { s.dueH = now() + 15000; get('/v1/holders/' + s.mint).then((j) => { if (S !== s) return; s.holders = j?.holders || []; s.hcount = j?.count ?? null; paintBottom(); marks() }).catch(() => { if (S === s && !s.holders) { s.holders = []; paintBottom() } }) }
    if (s.btab === 'top' && (force || now() > s.dueT)) { s.dueT = now() + 30000; get('/v1/top-pnl-per-asset?assetId=' + s.mint).then((j) => { if (S !== s) return; s.top = Object.entries(j?.holderPnl || {}).map(([w, v]) => ({ w, ...v })).sort((a, b) => (b.totalPnl || 0) - (a.totalPnl || 0)); paintBottom() }).catch(() => { if (S === s && !s.top) { s.top = []; paintBottom() } }) }
    if (dev && !s.devStats) { s.devStats = 'loading'; get('/v1/dev/stats/' + dev).then((j) => { if (S !== s) return; s.devStats = j || {}; paintBottom() }).catch(() => { if (S === s) s.devStats = {} }) }
  }
  async function holdings() {
    const s = S; if (!s || !window.DzzTrade?.holdings) return
    const ws = ownWallets(); if (!ws.length) { s.hold = {}; paintPnl(); paintIt(); if (s.btab === 'pos') paintBottom(); return }
    try { const h = await DzzTrade.holdings(s.mint, ws.map((w) => w.publicKey)); if (S !== s) return; s.hold = h || {}; paintPnl(); paintIt(); if (s.btab === 'pos') paintBottom() } catch {}
  }
  const dec = () => S?.a?.decimals ?? 6
  const tokensOf = (raw) => Number(raw || 0n) / 10 ** dec()
  function paintBottom() {
    const s = S; if (!s || !P) return
    const f = F(), dev = s.a?.dev || s.t?.devAddr, tr = trackedSet(), mine = mineSet(), sup = supply(), px = price(), su = solUsd()
    const money = (usd, sol) => (s.inSol ? (sol != null ? SOLM + f.fS(sol) : usd != null && su ? SOLM + f.fS(usd / su) : '—') : usd != null ? f.fU(usd) : sol != null && su ? f.fU(sol * su) : '—')
    setT('#cxHC', s.hcount != null ? '(' + f.fI(s.hcount) + ')' : ''); setT('#cxDC', s.devStats?.numCreated != null ? '(' + f.fI(s.devStats.numCreated) + ')' : '')
    P.querySelectorAll('#cxBT [data-bt]').forEach((b) => b.classList.toggle('on', b.dataset.bt === s.btab))
    P.querySelectorAll('#cxChips [data-chip]').forEach((b) => b.classList.toggle('on', b.dataset.chip === s.chip))
    P.querySelector('#cxInSol').classList.toggle('on', s.inSol); P.querySelector('#cxInSol').innerHTML = s.inSol ? SOLM + 'SOL' : '$ USD'
    const keep = (w) => s.chip === 'all' || (s.chip === 'mine' ? mine.has(w) : s.chip === 'tracked' ? tr.has(w) : w === dev)
    const tag = (w) => (w === dev ? '<em class="dev">DEV</em>' : tr.has(w) ? '<em>YOU</em>' : '')
    const wl = (w) => `<a href="https://solscan.io/account/${esc(w)}" target="_blank" rel="noopener">${esc(walletName(w) || f.short(w))}</a>${tag(w)}`
    const skel = `<div class="cx-skr">${'<div></div>'.repeat(4)}</div>`
    let html = '', note = ''
    if (s.btab === 'pos') {
      const ws = ownWallets(), rows = ws.map((w) => ({ w, tok: tokensOf(s.hold[w.publicKey]) })).filter((x) => x.tok > 0 && keep(x.w.publicKey))
      note = ws.length ? `${rows.length} of ${ws.length} dzz wallets hold it` : ''
      html = !ws.length ? '<div class="cx-empty">No dzz wallets in this browser. Make some on the <a href="#wallets" style="color:var(--t2)">Wallets</a> page.</div>'
        : !rows.length ? '<div class="cx-empty">None of your dzz wallets hold this coin.</div>'
          : `<table class="cx-tbl"><thead><tr><th>#</th><th>Wallet</th><th>Holding</th><th>% supply</th><th>Value</th><th></th></tr></thead><tbody>${rows.map((x, i) => { const v = px ? x.tok * px : null; return `<tr><td class="n">${i + 1}</td><td class="w">${wl(x.w.publicKey)}</td><td>${f.fN(x.tok)}</td><td>${sup ? f.fP((x.tok / sup) * 100) : '—'}</td><td>${money(v, null)}</td><td><button type="button" data-sellw="${esc(x.w.publicKey)}">Sell 100%</button></td></tr>` }).join('')}</tbody></table>`
    } else if (s.btab === 'hold') {
      if (!s.holders) html = skel
      else { const rows = s.holders.filter((h) => keep(h.address)); note = s.hcount != null ? f.fI(s.hcount) + ' holders · top ' + s.holders.length : ''
        html = rows.length ? `<table class="cx-tbl"><thead><tr><th>#</th><th>Wallet</th><th>SOL Balance</th><th>Remaining</th><th>% supply</th><th>Funding</th></tr></thead><tbody>${rows.slice(0, 100).map((h, i) => { const pct = sup ? (h.amount / sup) * 100 : null, fa = h.addressInfo?.fundingBlockTime ? Date.parse(h.addressInfo.fundingBlockTime) : 0; return `<tr><td class="n">${i + 1}</td><td class="w">${wl(h.address)}</td><td>${SOLM}${f.fS(h.solBalanceDisplay)}</td><td>${f.fN(h.amount)}${px ? `<span class="sub">${money(h.amount * px, null)}</span>` : ''}</td><td>${pct != null ? f.fP(pct) + `<span class="bar"><i style="width:${Math.min(100, pct * 5).toFixed(0)}%"></i></span>` : '—'}</td><td class="m">${h.addressInfo?.fundingAmount != null ? f.fS(h.addressInfo.fundingAmount) + ' SOL · ' + (fa ? f.fAge(now() - fa) : '') : '—'}</td></tr>` }).join('')}</tbody></table>` : '<div class="cx-empty">No holder matches this filter</div>' }
    } else if (s.btab === 'top') {
      if (!s.top) html = skel
      else { const rows = s.top.filter((x) => keep(x.w)); note = s.top.length ? s.top.length + ' traders' : ''
        html = rows.length ? `<table class="cx-tbl"><thead><tr><th>#</th><th>Wallet</th><th>Bought</th><th>Sold</th><th>Remaining</th><th>PnL</th></tr></thead><tbody>${rows.slice(0, 100).map((x, i) => `<tr><td class="n">${i + 1}</td><td class="w">${wl(x.w)}</td><td class="g">${money(x.boughtValue, x.boughtValueNative)}<span class="sub">${f.fI(x.totalBuys)} buys</span></td><td class="r">${money(x.soldValue, x.soldValueNative)}<span class="sub">${f.fI(x.totalSells)} sells</span></td><td>${f.fN(Math.max(0, (x.boughtAmount || 0) - (x.soldAmount || 0)))}</td><td class="${(x.totalPnl || 0) >= 0 ? 'g' : 'r'}">${(x.totalPnl || 0) >= 0 ? '+' : '-'}${money(Math.abs(x.totalPnl || 0), x.totalPnlNative != null ? Math.abs(x.totalPnlNative) : null)}</td></tr>`).join('')}</tbody></table>` : '<div class="cx-empty">No trader matches this filter</div>' }
    } else if (s.btab === 'devt') {
      const d = s.devStats
      if (!dev) html = '<div class="cx-empty">No dev wallet known for this coin</div>'
      else if (!d || d === 'loading') html = skel
      else { note = `${f.fI(d.numCreated || 0)} created · ${f.fI(d.numMigrated || 0)} migrated · ${f.fI(d.numCreatedInPast7Days || 0)} this week`
        const rows = d.topTokens || []
        html = rows.length ? `<table class="cx-tbl"><thead><tr><th>#</th><th>Token</th><th>Market cap</th><th>Holders</th><th>Age</th><th>Migrated</th></tr></thead><tbody>${rows.map((x, i) => { const c = Date.parse(x.firstPool?.createdAt || x.createdAt || ''); return `<tr><td class="n">${i + 1}</td><td><span class="tk">${x.icon ? `<img src="${esc(x.icon)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<a href="#coin/${esc(x.id)}">${esc(x.symbol || f.short(x.id))}</a><span class="m">${esc(x.name || '')}</span></span></td><td>${f.fU(x.mcap)}</td><td>${f.fI(x.holderCount)}</td><td>${c ? f.fAge(now() - c) : '—'}</td><td class="${x.graduatedPool ? 'g' : 'm'}">${x.graduatedPool ? 'Yes' : 'No'}</td></tr>` }).join('')}</tbody></table>` : '<div class="cx-empty">Jupiter lists no other coins of this dev</div>' }
    } else {
      const t = S.t || {}, a = S.a || {}, au = a.audit || {}, s24 = a.stats24h || {}
      const pc = (v, lim) => (v == null ? '<b>—</b>' : `<b class="${v >= lim ? 'r' : 'g'}">${f.fP(v)}</b>`)
      html = `<div class="cx-info"><div><span>Top 10 H.</span>${pc(au.topHoldersPercentage ?? t.top10, 15)}</div><div><span>Dev H.</span>${pc(au.devBalancePercentage ?? t.dev, 15)}</div><div><span>Snipers H.</span>${pc(au.sniperPct ?? t.snip, 10)}</div><div><span>Insiders</span>${pc(au.insiderPct ?? t.ins, 10)}</div><div><span>Bundlers</span>${pc(au.bundlerStats?.holdingPct ?? t.bund, 10)}</div><div><span>LP burned</span><b>${a.graduatedPool || t.grad ? (au.lpBurnedPercentage != null ? f.fP(au.lpBurnedPercentage) : '—') : 'Curve'}</b></div>
        <div><span>Holders</span><b>${f.fI(a.holderCount ?? t.hold)}</b></div><div><span>Traders 24h</span><b>${s24.numTraders != null ? f.fI(s24.numTraders) : '—'}</b></div><div><span>Dex paid</span><b class="${a.dexPaidAt || t.dexPaid ? 'g' : 'r'}">${a.dexPaidAt || t.dexPaid ? 'Paid' : 'Unpaid'}</b></div><div><span>Mint authority</span><b class="${au.mintAuthorityDisabled ? 'g' : 'r'}">${au.mintAuthorityDisabled ? 'Revoked' : au.mintAuthorityDisabled === false ? 'Active' : '—'}</b></div><div><span>Freeze authority</span><b class="${au.freezeAuthorityDisabled ? 'g' : 'r'}">${au.freezeAuthorityDisabled ? 'Revoked' : au.freezeAuthorityDisabled === false ? 'Active' : '—'}</b></div><div><span>Organic score</span><b>${a.organicScore != null ? Math.round(a.organicScore) : '—'}</b></div></div>
        <div class="cx-kvs"><span>CA <code>${esc(S.mint)}</code></span><button type="button" data-a="copy">${ic('copy')}Copy</button><span>Dev <code>${esc(a.dev || t.devAddr || '—')}</code></span><button type="button" data-a="copydev">${ic('copy')}Copy</button><button type="button" data-a="check">${ic('shield')}Token check</button><button type="button" data-a="hide">${ic('eyeoff')}${TR()?.isHidden?.(S.t || S.mint) ? 'Unhide coin' : 'Hide coin'}</button><button type="button" data-a="hidedev">${ic('devoff')}Hide dev</button></div>`
    }
    setH2('#cxTB', html); setT('#cxBN', note)
    P.querySelector('#cxChips').style.visibility = s.btab === 'devt' || s.btab === 'info' ? 'hidden' : ''
  }

  // ---------------------------------------------------------------- your wallets: Bought / Sold / Holding / PnL, the wallet picker
  function paintWal() {
    if (!P) return
    const a = me(), f = F(), b = P.querySelector('#cxWal')
    const tw = TW()
    b.classList.toggle('none', !a); b.querySelector('span').textContent = a ? tw.name + ' ' + f.short(a) : 'Connect your wallet to trade'
    const w2 = P.querySelector('#cxItW'); if (w2) { w2.classList.toggle('none', !a); w2.querySelector('.nm').textContent = a ? tw.name : 'Connect a wallet'; w2.querySelector('em').textContent = a ? (tw.instant ? 'Instant' : 'Make instant') : ''; w2.querySelector('.tp-dot').classList.toggle('i', !!tw.instant); w2.classList.toggle('slow', !!a && !tw.instant) }
    if (a) TR()?.balances?.([a]).then((m) => { const v = m?.[a]; if (v == null || !P) return; P.querySelector('#cxWB').innerHTML = SOLM + f.fS(v); const ib = P.querySelector('#cxItBal'); if (ib) ib.innerHTML = SOLM + f.fS(v) })
    else { P.querySelector('#cxWB').innerHTML = ''; setH2('#cxItBal', '') }
  }
  function ledger() { try { return JSON.parse(localStorage.getItem('dzz-trenches-ledger') || '{}')[S.mint] || { b: 0, s: 0 } } catch { return { b: 0, s: 0 } } }
  function paintPnl() {
    if (!S || !P) return
    const f = F(), L = ledger(), px = price(), su = solUsd()
    let tok = 0; for (const v of Object.values(S.hold || {})) tok += tokensOf(v)
    const holdSol = px && su ? (tok * px) / su : null, pnl = holdSol != null ? L.s + holdSol - L.b : null
    setH2('#cxPnl', `<div><span>Bought</span><b class="g">${SOLM}${f.fS(L.b)}</b></div><div><span>Sold</span><b class="r">${SOLM}${f.fS(L.s)}</b></div><div><span>Holding</span><b>${SOLM}${holdSol != null ? f.fS(holdSol) : '—'}</b></div><div><span>PnL</span><b class="${pnl == null ? '' : pnl >= 0 ? 'g' : 'r'}">${pnl == null ? '—' : (pnl >= 0 ? '+' : '-') + f.fS(Math.abs(pnl)) + (L.b > 0 ? ` (${pnl >= 0 ? '+' : '-'}${Math.round(Math.abs(pnl / L.b) * 100)}%)` : '')}</b></div>`)
  }
  async function walletReady() {
    if (me()) return me()
    if (TW().instant) return TW().addr
    try { if (typeof connect === 'function') await connect(); else await window.PumpLaunch?.connect?.() } catch {}
    paintWal(); return me()
  }
  async function trade(side, v, btn) {
    const T = TR(), s = S, sym = s?.t?.sym ? '$' + s.t.sym : F().short(s.mint)
    if (!(v > 0)) return T?.toast?.(side === 'buy' ? 'Set an amount first' : 'Set a percent first', 't-err')
    const owner = await walletReady(); if (!owner) return T?.toast?.('Connect your wallet to trade', 't-err')
    const tw = TW(), inst = !!(tw.instant && tw.secret && tw.addr === owner)
    if (!window.PumpLaunch?.swapWallet) return T?.toast?.('The trade engine is still loading, try again in a moment', 't-err')
    if (btn) btn.disabled = true
    const tt = T.toast((side === 'buy' ? `Buying ${F().fAmt(v)} SOL of ${sym}` : `Selling ${Math.min(100, v)}% of ${sym}`) + (inst ? '…' : '… approve in Phantom'), 't-pend', 90000)
    try {
      // the right engine for the coin: a Meteora curve -> MeteoraLaunch; a pump.fun curve, or anything graduated / on a DEX -> PumpLaunch
      // (the curve directly, else Jupiter's router)
      let eng = window.PumpLaunch
      try { const v = s.venue ? { venue: s.venue } : await window.DzzTrade?.venueOf?.(s.mint); if (v?.venue === 'meteora-dbc') eng = await window.DzzTrade.loadMeteora() } catch {}
      const r = await eng.swapWallet({ owner, mint: s.mint, side, ...(side === 'buy' ? { sol: v } : { pct: v }), ...(inst ? { signerSecret: tw.secret } : {}) }, (k, sig) => { if (k === 'sent' && sig) { tt.set(`${side === 'buy' ? 'Buy' : 'Sell'} sent · ${sym}`, 't-pend', { sig }); if (btn) btn.disabled = false } })
      tt.set(`${side === 'buy' ? 'Bought' : 'Sold'} · ${sym} · ${F().fS(r.sol)} SOL`, 't-ok', { sig: r.sig, ttl: 10000 })
      // exact figures from the chain: what the wallet really spent or received, every fee included
      const got = await window.DzzTrWallet?.actual?.(r.sig, owner).catch(() => null), solReal = got?.sol || r.sol
      T.ledger?.(s.mint, side === 'buy' ? 'b' : 's', solReal); dispatchEvent(new Event('dzz-trade'))
      if (got) tt.set(`${side === 'buy' ? 'Bought' : 'Sold'} · ${sym} · ${F().fS(got.sol)} SOL${got.tok ? ' · ' + F().fN(got.tok) + ' ' + (s.t?.sym || '') : ''}`, 't-ok', { sig: r.sig, ttl: 10000 })
    } catch (e) { let m = String(e?.message || e).replace(/\s+/g, ' '); if (/User rejected|rejected the request/i.test(m)) m = 'cancelled in the wallet'; tt.set(`${side === 'buy' ? 'Buy' : 'Sell'} failed · ${sym}: ${m.slice(0, 120)}`, 't-err', { ttl: 12000 }) }
    finally { if (btn) btn.disabled = false; if (S === s) { paintPnl(); paintIt(); paintWal(); setTimeout(holdings, 1500) } }
  }
  // while a coin page is open and visible: its curve / pool state, a blockhash and the trading wallet's balance stay warm (every 2.5 s)
  setInterval(async () => {
    const s = S; if (!s || !P || document.hidden) return
    try {
      if (s.venue === undefined) { s.venue = null; const v = await window.DzzTrade?.venueOf?.(s.mint); s.venue = v?.venue || '' }
      const own = me()
      if (s.venue === 'meteora-dbc') (await window.DzzTrade.loadMeteora())?.prewarm?.(s.mint, own)
      else window.PumpLaunch?.prewarm?.(s.mint, own)
    } catch {}
  }, 2500)
  const buy = (amt, btn) => trade('buy', amt, btn)
  const sell = (pct, btn) => trade('sell', pct, btn)

  // ---------------------------------------------------------------- clicks
  function onClick(e) {
    const s = S; if (!s) return
    const b = e.target.closest('button'); if (!b) return
    const a = b.dataset.a
    if (a === 'back') { if (window.__cxFromPulse) history.back(); else location.hash = '#trenches'; return }
    if (a === 'copy' || a === 'copydev') { const v = a === 'copy' ? s.mint : s.a?.dev || s.t?.devAddr; if (!v) return; navigator.clipboard?.writeText(v).catch(() => {}); window.dzzToast?.(a === 'copy' ? 'Address copied' : 'Dev address copied'); return }
    if (a === 'check') { window.DzzTokenCheck?.open?.(s.mint); return }
    if (a === 'launch') { TR()?.launch?.(s.mint, { now: e.shiftKey, btn: b }); return }
    if (a === 'share') { const t = `$${s.t?.sym || s.a?.symbol || ''} ${s.mint}`; window.open('https://x.com/intent/post?text=' + encodeURIComponent(t), '_blank', 'noopener'); return }
    if (a === 'hide') { const T = TR(); if (T.isHidden(s.t || s.mint)) T.unhide('ca', s.mint); else T.hideCoin(s.mint); paintInfoBits(); if (s.btab === 'info') paintBottom(); return }
    if (a === 'hidedev') { const d = s.a?.dev || s.t?.devAddr; if (!d) return window.dzzToast?.('No dev wallet known', true); TR().hideDev(d); window.dzzToast?.('Every coin of this dev is hidden in Pulse'); return }
    if (a === 'mono') { chartSet({ mono: !chartPref().mono }); look(); return }
    if (a === 'display') return displayMenu(b)
    if (a === 'marks') { chartSet({ marks: !chartPref().marks }); marks(); return }
    if (a === 'first') { chartApi?.fit(); paintRange(''); return }
    if (a === 'reset') { chartApi?.reset(); paintRange(''); return }
    if (a === 'shot') { chartApi?.screenshot(`${s.t?.sym || s.mint.slice(0, 6)}`); return }
    if (a === 'full') { const box = P.querySelector('.cx-chart'); if (document.fullscreenElement) document.exitFullscreen?.(); else box?.requestFullscreen?.().catch(() => {}); return }
    if (a === 'it' || a === 'itoff') { const st = lsGet(ITKEY, {}); st.off = a === 'itoff' ? true : !st.off; lsSet(ITKEY, st); P.querySelector('#cxIt').hidden = !!st.off; fitIt(); paintTools(); return }
    if (a === 'fold') { const st = lsGet(ITKEY, {}); st.fold = !st.fold; lsSet(ITKEY, st); P.querySelector('#cxIt').classList.toggle('fold', st.fold); return }
    if (a === 'edit') return editToggle()
    if (a === 'wal' || b.id === 'cxWal') { if (window.DzzTrWallet) window.DzzTrWallet.pop(b); else walletReady(); return }
    if (a === 'small') { s.small = !s.small; b.classList.toggle('on', s.small); b.style.color = s.small ? 'var(--pk)' : ''; paintTrades(); return }
    if (a === 'insol') { s.inSol = !s.inSol; paintBottom(); return }
    if (b.dataset.set != null) { const x = sets(); x.p = +b.dataset.set; lsSet(PKEY, x); s.edit = false; paintIt(); return }
    if (b.dataset.cur) { chartSet({ cur: b.dataset.cur }); attach(true); marks(); return }
    if (b.dataset.unit) { chartSet({ unit: b.dataset.unit }); attach(true); marks(); return }
    if (b.dataset.rng) return range(b.dataset.rng)
    if (b.dataset.tt) { const k = b.dataset.tt; s.tabs.has(k) ? s.tabs.delete(k) : s.tabs.add(k); P.querySelectorAll('#cxTT [data-tt]').forEach((x) => x.classList.toggle('on', s.tabs.has(x.dataset.tt))); paintTrades(); return }
    if (b.dataset.bt) { s.btab = b.dataset.bt; paintBottom(); bottom(true); return }
    if (b.dataset.chip) { s.chip = b.dataset.chip; paintBottom(); return }
    if (b.dataset.buy != null && !s.edit) return buy(cur().buy[+b.dataset.buy], b)
    if (b.dataset.sell != null && !s.edit) return sell(cur().sell[+b.dataset.sell], b)
    if (b.id === 'cxGoB') return buy(+String(P.querySelector('#cxAmt').value).replace(',', '.'), b)
    if (b.id === 'cxGoS') return sell(+String(P.querySelector('#cxPct').value).replace(',', '.'), b)
    if (b.dataset.sellw) return sell(100, b, b.dataset.sellw)
  }
  // the chart footer's range buttons live inside DzzChart's own element
  document.addEventListener('click', (e) => { const b = e.target.closest?.('.cx .cx-rg'); if (b && S) { e.stopPropagation(); range(b.dataset.rng) } }, true)

  // ---------------------------------------------------------------- route: #coin/<mint>
  const mintOf = () => { const m = /^#coin\/([1-9A-HJ-NP-Za-km-z]{32,44})/.exec(location.hash); return m ? m[1] : '' }
  let lastHash = location.hash
  function route() {
    const m = mintOf()
    window.__cxFromPulse = m && /^#trenches/.test(lastHash) ? true : m ? window.__cxFromPulse : false
    lastHash = location.hash
    if (m) { const lb = document.getElementById('lcBack'); if (lb && !lb.hidden) document.getElementById('lcDone')?.click()   // the launch card overlay
      open(m); document.querySelector('.nv[data-view="trenches"]')?.classList.add('on') } else close()
  }
  addEventListener('hashchange', route)
  addEventListener('resize', () => setH())
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', route) : route()

  window.DzzCoin = {
    css, look: chartLook, span: chartSpan, chartPref,
    open: (m) => { location.hash = '#coin/' + m },
    current: () => S?.mint || null,
    prefetch: () => {},
    walletChanged: () => { if (S) { paintWal(); paintPnl(); paintIt() } },
    state: () => S,
  }
})()
