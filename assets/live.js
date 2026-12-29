// dzz Live: the screen after a launch (BlockX's post-launch workspace, on your own wallets). It opens by itself when one of
// your pump.fun launches goes live, when the Tasks runner starts on a coin, or for any coin you paste (DzzLive.open(mint)).
//   Top       the coin, its market cap, how full the curve is, "Others": the SOL outside wallets put in (buys minus sells),
//             and what your wallets did: Bought / Sold / Holding / PnL, in SOL and $
//   Chart     TradingView Lightweight Charts through DzzChart (assets/dzzchart.js): fixed-time candles (1s … 1d), market cap or
//             price, in USD or the quote coin. A pump.fun coin's candles come from its own trades on the chain: the live feed plus
//             a backfill to its creation (up to 1500 transactions), GeckoTerminal only for what is older; other coins from
//             GeckoTerminal (candles for 1m and up, its last ~300 trades for the seconds). B / S marks on your own trades, your
//             average buy / sell lines. Toolbar: timeframe, MCap / Price, USD / SOL (kept in dzz-chart), reset, image, full screen
//   Any coin  any address or DexScreener / GeckoTerminal / pump.fun / Axiom / BlockX link opens here (DexScreener finds the
//             chain): Solana pump.fun coins get the full screen; every other coin (EVM chains, Solana DEX coins) opens view only
//   Activity  every trade, newest first: your wallets as named chips, everyone else by a short address, outside buys in the
//             first blocks flagged
//   Wallets   each of your wallets on this coin: SOL, tokens, share, value, one-click Buy (0.5 / 1 / 2 / 5 SOL, editable) and
//             Sell (25 / 50 / 75 / 100 %), signed in this page and sent as Jito bundles (PumpLaunch.buyBundle / sellBundle)
//   Snipers   right after your launch, outside buys in its first two blocks raise a banner: Dump all or Counter-sell now
// Where the data comes from: the coin's signatures (getSignaturesForAddress on the mint, every 2 s, 6 s when the tab is in the
// background), then only the new transactions (getTransaction, up to 20 in one request); pump.fun's TradeEvent in each one gives
// the side, SOL, tokens, trader and the market cap right after it. Through /api/h/rpc (the site's RPC gateway), or the RPC
// in Settings when that is not reachable. Curve read every 6 s, holdings every 12 s, SOL balances every 15 s.
// Meteora (Dynamic Bonding Curve, and after graduation its DAMM pool): the same full screen. Trades come from the POOL's signatures,
// decoded from the DBC program's swap events (EvtSwap / EvtSwap2 / EvtSwap3, layouts from the SDK IDL; the trader is the swap
// instruction's payer), Jupiter's datapi.jup.ag/v1/txs as the fallback; amounts are in the pair's own unit (SOL, USDC, WBTC ...);
// buys / sells go through MeteoraLaunch (assets/meteora.js) as Jito bundles, Jupiter once the coin has graduated.
// Live layout (BlockX's workspace): while a coin is on screen the Launch page shows only the live panel, sized to the window
// (header + actions, chart | activity, wallets | tasks; inner panels scroll); "Back to setup" shows the launch workspace again.
;(() => {
  const $ = (id) => document.getElementById(id)
  const q = (id) => P?.querySelector('#' + id) || null   // inside the panel (it is built before it is placed)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
  const SUPPLY = 1e15, CURVE_TOKENS = 793_100_000_000_000, V_OFFSET = 279_900_000_000_000   // pump.fun: raw units, 6 decimals
  const SAVE = 'dzz-live', CFGK = 'dzz-live-cfg', CHK = 'dzz-chart'
  const TFS = [1, 5, 15, 60, 300, 900, 3600, 14400, 86400], tfLabel = (s) => (s < 60 ? s + 's' : s < 3600 ? s / 60 + 'm' : s < 86400 ? s / 3600 + 'h' : '1D')
  const DEXN = { pumpfun: 'pump.fun', pumpswap: 'PumpSwap', raydium: 'Raydium', orca: 'Orca', meteora: 'Meteora', uniswap: 'Uniswap', pancakeswap: 'PancakeSwap', aerodrome: 'Aerodrome', sushiswap: 'SushiSwap', traderjoe: 'Trader Joe', camelot: 'Camelot', velodrome: 'Velodrome', baseswap: 'BaseSwap', launchlab: 'LaunchLab', moonshot: 'Moonshot', fourmeme: 'Four.meme', fluxbeam: 'FluxBeam', cetus: 'Cetus', stonfi: 'STON.fi', dedust: 'DeDust', sunpump: 'SunPump', sunswap: 'SunSwap' }
  const dexName = (p) => (DEXN[p.dexId] || (p.dexId ? p.dexId[0].toUpperCase() + p.dexId.slice(1) : '')) + (p.labels?.length && /^v\d/.test(p.labels[0]) ? ' ' + p.labels[0] : '')
  const usd = () => window.dzzSolUsd || (typeof solUsd === 'number' && solUsd) || 0
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  const isMint = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(s || '').trim())
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d } catch { return d } }
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} }
  const cfg = () => ({ buys: [0.5, 1, 2, 5], sells: [25, 50, 75, 100], devPct: 50, ...lsGet(CFGK, {}) })
  // the lowest Jito tip that lands (the kit reads the live tip floor); slippage 20 % on buys, 30 % on sells
  const speed = (kind) => ({ slippage: kind === 'sell' ? 30 : 20 })
  // the Sniper and Buy task groups of a draft (dzz-tasks), to tag their wallets
  const taskGroups = (id) => { const a = lsGet('dzz-tasks', {}); let d = id && a[id]; if (!d) { try { d = a[localStorage.getItem('dzz-launch-active') || '_'] } catch {} } d ||= a._ || {}; return { snipe: d.snipe?.group || '', buy: d.buy?.group || '' } }

  // ---------------------------------------------------------------- numbers
  const fSol = (v, d = 3) => (v == null || !isFinite(v) ? '–' : (Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(Math.abs(v) < 0.01 && v !== 0 ? 4 : d)))
  const fUsd = (v) => (v == null || !isFinite(v) ? '–' : (v < 0 ? '-' : '') + '$' + (Math.abs(v) >= 1e6 ? (Math.abs(v) / 1e6).toFixed(2) + 'M' : Math.abs(v) >= 1e3 ? (Math.abs(v) / 1e3).toFixed(Math.abs(v) >= 1e5 ? 0 : 2) + 'K' : Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : 2)))
  const fMc = (sol) => (sol == null ? '–' : qUsd() ? fUsd(sol * qUsd()) : (QSYM() === 'SOL' ? fSol(sol, 1) : fA(sol)) + ' ' + QSYM())
  const fTok = (raw) => { const v = Number(raw) / 10 ** bdec(); return v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v ? v.toFixed(0) : '0' }
  const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '')
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
  // a trade's age, as Axiom shows it: 0s, 59s, 1m, 1h, 1d. The clock time is in the tooltip; every row is brought up to date once a second
  const age = (t) => { const s = Math.max(0, Math.floor((Date.now() - t) / 1000)); return s < 60 ? s + 's' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : Math.floor(s / 86400) + 'd' }
  const ageCell = (t) => `<span class="lvc-t"${t ? ` data-t="${+t}" title="${clock(t)}"` : ''}></span>`
  const ages = () => { for (const e of document.querySelectorAll('#lvRows .lvc-t[data-t]')) { const a = age(+e.dataset.t); if (e.textContent !== a) e.textContent = a } }
  setInterval(() => { if (!document.hidden) ages() }, 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) ages() })
  // the coin's venue: pump.fun (SOL, 6 decimals, 1e15 raw supply) or Meteora (any pair; supply, decimals and quote from its pool)
  const met = () => S?.venue === 'met'
  const sup = () => (met() && S.supplyRaw) || SUPPLY
  const bdec = () => (met() && S.bdec != null ? S.bdec : 6)
  const QSYM = () => (met() && S.qsym) || 'SOL'
  const qUsd = () => (met() ? (S.qsol !== false ? usd() : S.qUsd || (S.perSol && usd() ? usd() / S.perSol : 0)) : usd())   // a token pair: Jupiter's price, else SOL/USD over the pool's own rate
  // the pair's mark next to a figure: the Solana logo (as figures.js draws it), a token pair's own Jupiter icon, else its ticker after the number
  const SOLM = '<img class="solm" src="/assets/venues/sol.svg" alt="" aria-hidden="true">'
  // a Meteora coin paired with a token (ZEC, HYPE ...): every figure is SHOWN in SOL at the pool's own rate, with $ beside it
  // (2026-12-23, owner: "everything priced in zcash is hard to comprehend, everything should be dealt with in sol"). The pair's
  // units stay underneath (trades, totals); only the display converts. USDC / USDT pairs keep their own units.
  const PX = () => met() && S.qsol === false && S.perSol > 0 && !/^(USDC|USDT)$/i.test(S.qsym || '')
  const inS = (v) => (PX() && v != null && isFinite(v) ? v / S.perSol : v)
  const DSYM = () => (PX() ? 'SOL' : QSYM())
  const MK = () => (DSYM() === 'SOL' ? SOLM : S?.qicon ? `<img class="solm lvc-qi" src="${esc(S.qicon)}" alt="" aria-hidden="true">` : '')
  const fA = (v, d) => { v = inS(v); return DSYM() !== 'SOL' && v != null && isFinite(v) && v !== 0 && Math.abs(v) < 1 ? String(+Math.abs(v).toPrecision(3) * Math.sign(v)) : fSol(v, d) }   // WBTC-size figures keep 3 significant digits
  const amt = (v, d) => (MK() ? MK() + fA(v, d) : fA(v, d) + ' ' + esc(DSYM()))   // HTML
  const amtT = (v, d) => fA(v, d) + ' ' + DSYM() + (qUsd() && v ? ' (' + fUsd(Math.abs(v) * qUsd()) + ')' : '')   // plain text (toasts, titles), $ beside
  const fA0 = (v) => (v == null || !isFinite(v) ? '–' : v !== 0 && Math.abs(v) < 1 ? String(+Math.abs(v).toPrecision(3) * Math.sign(v)) : fSol(v))   // the pair's units, no ticker (the column header names it)
  const fQ = (v) => (v == null || !isFinite(v) ? '–' : (v !== 0 && Math.abs(v) < 1 ? String(+Math.abs(v).toPrecision(3) * Math.sign(v)) : fSol(v)) + ' ' + QSYM())   // in the pair's own units
  const alt = (v, u) => [u ? fUsd(v * u) : '', PX() ? fQ(v) : ''].filter(Boolean).join(' · ')          // the alternatives under a SOL figure: $ and the pair token
  const altH = (v, u, sg = '') => (u ? `<small>${sg}${fUsd(v * u)}</small>` : '') + (PX() ? `<small class="lvc-q">${sg}${esc(fQ(v))}</small>` : '')   // the same, stacked (one short line each)
  const TOTK = 'dzz-live-totu', totU = () => { let x = 'sol'; try { x = localStorage.getItem(TOTK) || 'sol' } catch {} return x === 'pair' && !PX() ? 'sol' : x }
  const toSolQ = (v) => (v == null ? null : met() && S.qsol === false ? (S.perSol ? v / S.perSol : null) : v)

  // ---------------------------------------------------------------- base58
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const e58 = (b) => { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const x of b) { if (x) break; s = '1' + s } return s }
  const d58 = (s) => { let n = 0n; for (const c of s) { const i = A58.indexOf(c); if (i < 0) return new Uint8Array(0); n = n * 58n + BigInt(i) } const o = []; while (n > 0n) { o.unshift(Number(n & 255n)); n >>= 8n } for (const c of s) { if (c !== '1') break; o.unshift(0) } return Uint8Array.from(o) }
  const b64 = (s) => { try { const t = atob(s), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o } catch { return new Uint8Array(0) } }
  // the address of a 64-byte secret (its last 32 bytes are the public key)
  const kpAddr = (secret) => { try { return e58(Array.from(secret).slice(32, 64)) } catch { return '' } }

  // ---------------------------------------------------------------- RPC: the site's gateway first, then the RPC from Settings
  let rpcUrl = null
  // the public RPC (or your own from Settings) first: the site's gateway is a Cloudflare request against its free daily allowance
  const rpcUrls = () => [...new Set([(typeof st !== 'undefined' && st?.settings?.rpc) || '', 'https://solana-rpc.publicnode.com', /^https?:/.test(location.protocol) ? '/api/h/rpc' : null].filter(Boolean))]
  async function post(body) {
    const urls = rpcUrl ? [rpcUrl, ...rpcUrls().filter((u) => u !== rpcUrl)] : rpcUrls(); let last
    for (const u of urls) {
      try { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) { last = new Error('rpc ' + r.status); continue } const j = await r.json(); rpcUrl = u; return j }
      catch (e) { last = e }
    }
    throw last || new Error('no rpc')
  }
  const rpc = async (m, p) => { const j = await post({ jsonrpc: '2.0', id: 1, method: m, params: p }); if (j?.error) throw new Error(j.error.message || 'rpc error'); return j?.result }
  // several calls: 20 to a request (the gateway's limit) where the RPC takes batches, else one by one, 4 at a time
  // (public nodes take one getTransaction per batch; after the first refusal batches are not tried again)
  let batchOk = true
  async function rpcMany(calls) {
    const out = new Array(calls.length).fill(null)
    for (let i = 0; batchOk && i < calls.length; i += 20) {
      const part = calls.slice(i, i + 20)
      let j = null; try { j = await post(part.map(([m, p], k) => ({ jsonrpc: '2.0', id: k, method: m, params: p }))) } catch {}
      if (Array.isArray(j)) { for (const x of j) if (x && typeof x.id === 'number') out[i + x.id] = x.result ?? null }
      else batchOk = false
    }
    if (!batchOk) {
      let next = 0
      const lane = async () => { while (next < calls.length) { const k = next++; if (out[k]) continue; try { out[k] = await rpc(calls[k][0], calls[k][1]) } catch {} } }
      await Promise.all([lane(), lane(), lane(), lane()])
    }
    return out
  }

  // ---------------------------------------------------------------- reading trades from a transaction
  const TRADE = [0xbd, 0xdb, 0x7f, 0xd3, 0x4e, 0xe6, 0x61, 0xee], CPI = [0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d]
  const starts = (b, sig, at = 0) => sig.every((x, i) => b[at + i] === x)
  function decodeTrade(b) {   // pump.fun TradeEvent (after its 8-byte tag)
    if (b.length < 129) return null
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), u = (o) => Number(dv.getBigUint64(o, true))
    const vS = u(97) / 1e9, vT = u(105)
    // the venue's fees (protocol fee at 169, creator fee at 217; pump-sdk 4.1 layout): a buy costs sol + fee, a sell pays sol − fee
    const fee = b.length >= 225 ? (u(169) + u(217)) / 1e9 : 0
    return { mint: e58(b.subarray(8, 40)), sol: u(40) / 1e9, fee, tok: u(48), buy: b[56] === 1, user: e58(b.subarray(57, 89)), vS, vT, mc: vT > 0 ? (vS * SUPPLY) / vT : null, realSol: u(113) / 1e9, realTok: u(121) }
  }
  function parseTx(tx, s, mint) {
    const out = [], meta = tx?.meta; if (!meta) return out
    const keys = (tx.transaction?.message?.accountKeys || []).map((k) => (typeof k === 'string' ? k : k.pubkey))
    const signer = keys[0] || '', t = (tx.blockTime || s.blockTime || Date.now() / 1000) * 1000
    let evs = []
    for (const l of meta.logMessages || []) if (l.startsWith('Program data: ')) { const b = b64(l.slice(14)); if (starts(b, TRADE)) evs.push(b) }
    if (!evs.length) for (const ii of meta.innerInstructions || []) for (const ins of ii.instructions || []) if (ins.programId === PUMP && ins.data) { const b = d58(ins.data); if (starts(b, CPI) && starts(b, TRADE, 8)) evs.push(b.subarray(8)) }
    evs.forEach((b, i) => { const e = decodeTrade(b); if (e && e.mint === mint) out.push({ id: s.signature + ':' + i, sig: s.signature, slot: s.slot, t, signer, ...e }) })
    if (!out.length) {   // no event (a router, a pool after the curve): the signer's own token and SOL change
      const sum = (arr) => (arr || []).filter((z) => z.mint === mint && z.owner === signer).reduce((a, z) => a + Number(z.uiTokenAmount?.amount || 0), 0)
      const dTok = sum(meta.postTokenBalances) - sum(meta.preTokenBalances), dSol = ((meta.postBalances?.[0] ?? 0) - (meta.preBalances?.[0] ?? 0)) / 1e9
      if (dTok) out.push({ id: s.signature + ':x', sig: s.signature, slot: s.slot, t, signer, user: signer, buy: dTok > 0, tok: Math.abs(dTok), sol: Math.abs(dSol), mc: null })
    }
    return out
  }
  // ---------------------------------------------------------------- Meteora DBC: swaps from the program's events
  // The swap instruction (swap / swap2 / swap2WithTransferHook; accounts[9] = the payer = the trader) is followed by the program's
  // event, emitted as a self-CPI (Anchor event tag, then the event's own 8-byte name). Layouts (SDK IDL, after the 8-byte name):
  //   EvtSwap   pool 0, config 32, tradeDirection 64 (1 = buy), hasReferral 65, params 66, result { actualIn 82, out 90, nextSqrtPrice 98 }, amountIn 138, ts 146
  //   EvtSwap2  ... swapMode 82, result2 { includedFeeIn 83, excludedFeeIn 91, left 99, out 107, nextSqrtPrice 115 }, quoteReserve 155, threshold 163, ts 171
  //   EvtSwap3  ... swapMode 65, ref 66, feeOnBase 67, inclTfIn 68, exclTfIn 76, inclTfOut 84, exclTfOut 92, fees 100-124, nextSqrtPrice 124, quoteReserve 140, ts 148
  // "in" is what left the trader's account (fees included), "out" what arrived: Bought / Sold are what the wallets really paid / got.
  const DBC = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN'
  const SWAP_IX = new Set(['f8c69e91e17587c8', '414b3f4ceb5b5b88', 'b75d992818e6c297']), EVT_TAG = 'e445a52e51cb9a1d'
  const EVT = { '1b3c15d58aaabb93': 1, bd4233a826507599: 2, '863ba8785e3372e7': 2, bb77f80dafff403f: 3, '9c58bc31e392a55d': 3 }
  const hex8 = (b, at = 0) => Array.from(b.subarray(at, at + 8), (x) => x.toString(16).padStart(2, '0')).join('')
  function decodeDbc(b, v) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), u = (o) => Number(dv.getBigUint64(o, true)), u128 = (o) => Number(dv.getBigUint64(o, true)) + Number(dv.getBigUint64(o + 8, true)) * 2 ** 64
    if (b.length < 66) return null
    const pool = e58(b.subarray(0, 32)), buy = b[64] === 1
    if (v === 1 && b.length >= 154) return { pool, buy, inn: u(138), out: u(90), sqrt: u128(98), qr: null }
    if (v === 2 && b.length >= 179) return { pool, buy, inn: u(83), out: u(107), sqrt: u128(115), qr: u(155) }
    if (v === 3 && b.length >= 156) return { pool, buy, inn: u(68), out: u(92), sqrt: u128(124), qr: u(140) }
    return null
  }
  // c.coin = { pool, qmint, qdec, bdec, supplyRaw, qsol }
  function parseMetTx(tx, s, mint, c) {
    const out = [], meta = tx?.meta, k0 = c?.coin; if (!meta || !k0) return out
    const msg = tx.transaction?.message || {}, keys = (msg.accountKeys || []).map((k) => (typeof k === 'string' ? k : k.pubkey))
    const signer = keys[0] || '', t = (tx.blockTime || s.blockTime || Date.now() / 1000) * 1000, qd = 10 ** k0.qdec
    const push = (e, user) => {
      if (k0.pool && e.pool !== k0.pool) return
      const p = (e.sqrt / 2 ** 64) ** 2, mc = p > 0 ? (p * k0.supplyRaw) / qd : null
      out.push({ id: s.signature + ':' + out.length, sig: s.signature, slot: s.slot, t, signer, user: user || signer, buy: e.buy, sol: (e.buy ? e.inn : e.out) / qd, fee: 0, tok: e.buy ? e.out : e.inn, mc, realSol: e.qr != null ? e.qr / qd : null })
    }
    const inner = new Map((meta.innerInstructions || []).map((x) => [x.index, x.instructions || []])), seq = []
    ;(msg.instructions || []).forEach((ix, i) => { seq.push(ix); for (const x of inner.get(i) || []) seq.push(x) })
    // one swap emits the same trade in several layouts (EvtSwap, EvtSwap2, EvtSwap3): one trade per swap, the newest layout
    let cur = null
    const flush = () => { if (cur?.e) push(cur.e, cur.payer); cur = null }
    for (const ix of seq) {
      if (ix.programId !== DBC || !ix.data) continue
      const b = d58(ix.data); if (b.length < 8) continue
      const h = hex8(b)
      if (SWAP_IX.has(h)) { flush(); cur = { payer: ix.accounts?.[9] || signer, e: null, v: 0 }; continue }
      if (h === EVT_TAG && b.length > 16) { const v = EVT[hex8(b, 8)], e = v && decodeDbc(b.subarray(16), v); if (!e) continue; cur ||= { payer: null, e: null, v: 0 }; if (v > cur.v) { cur.e = e; cur.v = v } }
    }
    flush()
    if (!out.length) { let best = null; for (const l of meta.logMessages || []) if (l.startsWith('Program data: ')) { const b = b64(l.slice(14)), v = b.length > 8 && EVT[hex8(b)], e = v && decodeDbc(b.subarray(8), v); if (e && (!best || v > best.v)) best = { e, v } } if (best) push(best.e, null) }
    if (!out.length) {   // no DBC event (the graduated pool, a router): the signer's own token and quote change
      const sum = (arr, m) => (arr || []).filter((z) => z.mint === m && z.owner === signer).reduce((a, z) => a + Number(z.uiTokenAmount?.amount || 0), 0)
      const dTok = sum(meta.postTokenBalances, mint) - sum(meta.preTokenBalances, mint)
      const dQ = k0.qsol ? ((meta.postBalances?.[0] ?? 0) - (meta.preBalances?.[0] ?? 0)) / 1e9 : (sum(meta.postTokenBalances, k0.qmint) - sum(meta.preTokenBalances, k0.qmint)) / qd
      if (dTok) out.push({ id: s.signature + ':x', sig: s.signature, slot: s.slot, t, signer, user: signer, buy: dTok > 0, tok: Math.abs(dTok), sol: Math.abs(dQ), fee: 0, mc: null })
    }
    return out
  }
  // the default trade source: new signatures on the mint (a Meteora coin: on its pool), then their transactions. Tests replace DzzLive.source.poll.
  const source = {
    async poll(c) {
      if (c.venue === 'met' && !c.addr) return { trades: [] }   // the pool is not known yet
      const opts = { limit: c.first ? 100 : 60, commitment: 'confirmed' }; if (c.until) opts.until = c.until
      const sigs = (await rpc('getSignaturesForAddress', [c.addr || c.mint, opts])) || []
      let launchSlot
      if (c.createSig) { const f = sigs.find((x) => x.signature === c.createSig); if (f) launchSlot = f.slot }
      if (c.first && sigs.length && sigs.length < opts.limit) launchSlot ??= sigs[sigs.length - 1].slot   // the whole history: the oldest is the create
      if (sigs.length) c.until = sigs[0].signature
      c.first = false
      const want = [...(c.retry || []), ...sigs.filter((x) => !x.err).slice(0, 60)]; c.retry = []
      if (!want.length) return { trades: [], launchSlot }
      const txs = await rpcMany(want.map((x) => ['getTransaction', [x.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]]))
      const trades = []
      const parse = c.venue === 'met' ? parseMetTx : parseTx
      want.forEach((x, i) => { if (txs[i]) trades.push(...parse(txs[i], x, c.mint, c)); else if ((x._try = (x._try || 0) + 1) < 4) c.retry.push(x) })
      return { trades, launchSlot }
    },
  }

  // ---------------------------------------------------------------- styles
  const css = document.createElement('style')
  css.textContent = `
.lv { --u: #6fdc9c; --d: #ff7a6b; --a: var(--acc, #5b6cf9); --ar: var(--acc-rgb, 91,108,249); margin-bottom: 12px; border: 1px solid #1f2024; border-radius: 12px; background: #121212; color: #c8ccce; font: 400 13px var(--ui); animation: lvrise .28s cubic-bezier(.2,.8,.2,1); }
@keyframes lvrise { from { opacity: 0; transform: translateY(6px) } } @keyframes lvfade { from { opacity: 0 } }
.lv b, .lv .lvc-n { font-family: var(--mono); font-weight: 500; color: #f0f5f5; }
.lv .lvc-lb { font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; }
.lv .lvc-up { color: var(--u) !important; } .lv .lvc-dn { color: var(--d) !important; }
.lv button { font: inherit; }
.lv-fees { display: grid; grid-template-columns: auto auto; column-gap: 8px; align-items: center; } .lv-fees .lvc-lb { grid-column: 1 / -1; } .lv-fees b { font-variant-numeric: tabular-nums; }
.lv-claim { all: unset; cursor: pointer; height: 22px; padding: 0 9px; border-radius: 6px; background: rgba(var(--acc-rgb), .16); color: var(--acc); font: 600 11.5px var(--ui); } .lv-claim:hover:not([disabled]) { background: rgba(var(--acc-rgb), .26); } .lv-claim[disabled] { opacity: .45; cursor: default; }
.lv-top { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 12px 14px; border-bottom: 1px solid #1f2024; }
.lv-id { display: flex; align-items: center; gap: 11px; min-width: 0; flex: 0 1 auto; margin-right: auto; }
.lv-sep2 { width: 1px; height: 18px; background: #1f2024; margin: 0 4px; }
.lv-pic { width: 44px; height: 44px; border-radius: 10px; background: #0a0a0a; border: 1px solid #1f2024; overflow: hidden; display: grid; place-items: center; font: 600 16px var(--mono); color: #676e70; flex: none; }
.lv-pic img { width: 100%; height: 100%; object-fit: cover; }
.lv-nm { min-width: 0; } .lv-nm .lvc-t { display: flex; align-items: baseline; gap: 8px; } .lv-nm .lvc-t strong { font: 600 16px/22px var(--head, var(--ui)); color: #f0f5f5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 190px; }
.lv-nm .lvc-t span { font: 500 12.5px var(--mono); color: #676e70; }
.lv-ca { display: flex; align-items: center; gap: 6px; margin-top: 3px; font: 400 12px var(--mono); color: #676e70; }
.lv-ca button, .lv-ca a { all: unset; cursor: pointer; white-space: nowrap; padding: 1px 6px; border-radius: 5px; border: 1px solid #1f2024; color: #c8ccce; font: 500 11px var(--ui); }
.lv-ca button:hover, .lv-ca a:hover { border-color: #34363c; color: #f0f5f5; }
.lv-live { display: inline-flex; align-items: center; gap: 6px; font: 500 11px var(--ui); color: #676e70; } .lv-live i { width: 6px; height: 6px; border-radius: 50%; background: var(--u); animation: blink 1.4s infinite; }
.lv-live.lvc-off i { background: #676e70; animation: none; }
.lv-st { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; }
.lv-st > div { display: grid; gap: 3px; min-width: 64px; } .lv-st > div b { font-size: 14px; } .lv-st small { font: 400 11px var(--mono); color: #676e70; }
.lv-bar { width: 84px; height: 4px; border-radius: 4px; background: #1f2024; overflow: hidden; } .lv-bar i { display: block; height: 100%; background: var(--a); transition: width .6s ease; }
.lv-oth { display: grid; gap: 2px; padding: 7px 12px; border-radius: 9px; border: 1px solid #1f2024; background: #0a0a0a; min-width: 108px; }
.lv-oth b { font-size: 18px !important; line-height: 22px; }
.lv-oth.lvc-pos { border-color: rgba(111,220,156,.35); background: rgba(111,220,156,.06); } .lv-oth.lvc-neg { border-color: rgba(255,122,107,.35); background: rgba(255,122,107,.05); }
.lv-sep { width: 1px; align-self: stretch; background: #1f2024; }
.lv-x { all: unset; cursor: pointer; width: 28px; height: 28px; border-radius: 7px; display: grid; place-items: center; color: #676e70; font: 400 18px/1 var(--ui); }
.lv-x:hover { background: #1f2024; color: #f0f5f5; }
.lv { position: relative; } .lv-top { padding-right: 44px; } .lv-top > .lv-x { position: absolute; top: 10px; right: 10px; }
.lv-bar2 { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 14px; border-bottom: 1px solid #1f2024; background: #0e0e0f; }
.lv-bar2 .lvc-sp { flex: 1; } .lv-bar2 .lvc-mut { font: 400 12px var(--mono); color: #676e70; } .lv-bar2 .lvc-lb { margin-right: 2px; }
.lv .solm { display: inline-block; width: .74em; height: .62em; vertical-align: baseline; margin-right: .3em; object-fit: contain; flex: none; } .lv .solm.lvc-qi { width: .8em; height: .8em; vertical-align: -.1em; border-radius: 50%; }
.lv-dp { display: inline-flex; align-items: center; border: 1px solid #2a2c31; border-radius: 8px; overflow: hidden; } .lv-dp .lv-btn { border: 0; border-radius: 0; border-right: 1px solid #2a2c31; }
.lv-dp input { width: 40px; height: 28px; border: 0; background: #0a0a0a; color: #f0f5f5; font: 500 12.5px var(--mono); text-align: right; padding: 0 2px; -moz-appearance: textfield; } .lv-dp input::-webkit-inner-spin-button { display: none; }
.lv-dp i { font-style: normal; font: 500 12px var(--mono); color: #676e70; padding: 0 8px 0 3px; background: #0a0a0a; line-height: 28px; }
.lv-tb .lvc-wn em.lvc-sn { background: rgba(255,122,107,.16); color: #ff9a8e; } .lv-tb .lvc-wn em.lvc-by { background: rgba(111,220,156,.14); color: #8fe6b3; } .lv-tb .lvc-wn em.lvc-bd { background: rgba(255,201,51,.14); color: #ffd56b; }
.lv-al { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin: 12px 14px 0; padding: 11px 13px; border-radius: 10px; border: 1px solid rgba(255,122,107,.5); background: linear-gradient(90deg, rgba(255,122,107,.12), rgba(255,122,107,.03)); animation: lvrise .3s cubic-bezier(.2,.8,.2,1); }
.lv-al .lvc-ic { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; background: rgba(255,122,107,.16); color: var(--d); font: 700 15px var(--mono); flex: none; }
.lv-al .lvc-tx { flex: 1 1 260px; min-width: 0; } .lv-al .lvc-tx strong { display: block; font: 600 14px/20px var(--ui); color: #f0f5f5; } .lv-al .lvc-tx strong b { color: var(--d); }
.lv-al .lvc-tx small { display: block; font: 400 12px/16px var(--ui); color: #8a9093; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.lv-al .lvc-acts { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.lv-btn { height: 30px; padding: 0 12px; border-radius: 8px; border: 1px solid #2a2c31; background: #17181b; color: #f0f5f5; font: 500 12.5px var(--ui) !important; cursor: pointer; white-space: nowrap; }
.lv-btn:hover { border-color: #3a3d44; background: #1c1d21; } .lv-btn:disabled { opacity: .45; cursor: default; }
.lv-btn.lvc-red { border-color: rgba(255,122,107,.55); background: rgba(255,122,107,.14); color: #ffd9d3; } .lv-btn.lvc-red:hover { background: rgba(255,122,107,.22); }
.lv-btn.lvc-ghost { background: none; border-color: #1f2024; color: #c8ccce; }
.lv-pct { display: inline-flex; border: 1px solid #1f2024; border-radius: 8px; overflow: hidden; } .lv-pct button { all: unset; cursor: pointer; padding: 0 8px; height: 28px; line-height: 28px; font: 500 12px var(--mono); color: #676e70; } .lv-pct button.lvc-on { background: #1f2024; color: #f0f5f5; }
.lv-g { display: grid; grid-template-columns: minmax(0, 1fr) minmax(360px, 420px); grid-template-areas: "c a" "w a"; grid-template-rows: auto 1fr; }
.lv-g > .lv-cbox { grid-area: c; min-width: 0; border-right: 1px solid #1f2024; } .lv-g > .lv-w { grid-area: w; min-width: 0; border-right: 1px solid #1f2024; container-type: inline-size; }
.lv-g > .lv-a { grid-area: a; } .lv-g > .lv-tk { grid-area: t; display: none; }
.lv-tkb { padding: 0 14px 10px; font: 400 12.5px var(--ui); } .lv-tkb .lvc-none { color: #676e70; padding: 6px 0; }
.lv.lvc-view .lv-g { grid-template-areas: "c a" "c a"; }
/* the live layout: the whole window, no page scroll; inner panels scroll */
.lx-main.lv-live, .view[data-view="launch"] .lx-main.lv-live { padding-bottom: 8px !important; }
.lx-main.lv-live #lxWork > .lx-head, .lx-main.lv-live #lxWork > .lgrid, .lx-main.lv-live #lvEntryW, .lx-main.lv-live > #lxEmpty { display: none !important; }
.main:has(.lx-main.lv-live) { padding-bottom: 0 !important; } .view[data-view="launch"]:has(.lx-main.lv-live) { padding-top: 0 !important; }
.view[data-view="launch"]:has(.lx-main.lv-live) .lx { min-height: 0 !important; }
.lv.lvc-live { display: flex; flex-direction: column; height: var(--lvh, calc(100vh - 118px)); margin-bottom: 0; overflow: hidden; }
.lv.lvc-live .lv-top { padding: 8px 12px; padding-right: 44px; gap: 14px; } .lv.lvc-live .lv-top > .lv-x { top: 8px; }
.lv.lvc-live .lv-pic { width: 36px; height: 36px; } .lv.lvc-live .lv-st { gap: 14px; } .lv.lvc-live .lv-oth { padding: 4px 10px; } .lv.lvc-live .lv-oth b { font-size: 16px !important; line-height: 20px; }
.lv.lvc-live .lv-bar2 { padding: 6px 12px; } .lv.lvc-live .lv-al { margin: 8px 12px 0; padding: 8px 11px; }
.lv.lvc-live .lv-g { flex: 1; min-height: 0; grid-template-columns: minmax(0, 1fr) minmax(320px, 360px); grid-template-rows: minmax(0, 1.3fr) minmax(0, 1fr); grid-template-areas: "c a" "w t"; }
.lv.lvc-live.lvc-view .lv-g { grid-template-areas: "c a" "c a"; }
.lv.lvc-live .lv-g > * { min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.lv.lvc-live .lv-g > .lv-tk { display: flex; border-top: 1px solid #1f2024; } .lv.lvc-live.lvc-view .lv-g > .lv-tk, .lv.lvc-live.lvc-view .lv-g > .lv-w { display: none; }
.lv.lvc-live .lv-cv { flex: 1; height: auto; min-height: 140px; } .lv.lvc-live .lv-h { padding: 6px 12px 5px; min-height: 26px; }
.lv.lvc-live .lv-rows { max-height: none; min-height: 0; flex: 1; } .lv.lvc-live .lv-w .lv-tw { flex: 1; min-height: 0; overflow: auto; }
.lv.lvc-live .lv-tkb { flex: 1; min-height: 0; overflow: auto; } .lv.lvc-live .lv-more { padding: 6px 12px 8px; }
.lv.lvc-live .lv-chh { flex-wrap: nowrap; gap: 4px; overflow: hidden; } .lv.lvc-live .lv-chh .lv-seg button { padding: 2px 5px; } .lv.lvc-live .lv-chh .lv-ib { width: 24px; }
.lv-tkb.lvc-none { color: #676e70; padding-top: 2px; line-height: 18px; }
.lv.lvc-live .lv-tb td { padding: 3px 6px; } .lv.lvc-live .lv-q { height: 22px; line-height: 22px; }
.lv-h { display: flex; align-items: center; gap: 10px; padding: 10px 14px 8px; min-height: 30px; }
.lv-h .lvc-sp { flex: 1; } .lv-h .lvc-mut { font: 400 12px var(--mono); color: #676e70; }
.lv-cbox { display: flex; flex-direction: column; background: #121212; }
.lv-cv { position: relative; height: 400px; border-top: 1px solid #1f2024; } .lv-cv > .lv-chart { position: absolute; inset: 0; }
.lv-cv .lvc-em { position: absolute; inset: 0 0 24px; z-index: 5; display: grid; place-items: center; background: #121212; font: 400 12.5px var(--ui); color: #676e70; pointer-events: none; }
.lv-cbox:fullscreen { height: 100vh; } .lv-cbox:fullscreen .lv-cv { flex: 1; height: auto; }
.lv-chh { gap: 6px; flex-wrap: wrap; padding: 8px 14px; } .lv-chh .lv-seg button { padding: 2px 7px; } .lv-chh .lvc-mut { font: 400 11.5px var(--ui); }
.lv-ib { all: unset; cursor: pointer; width: 26px; height: 24px; border-radius: 6px; display: grid; place-items: center; color: #676e70; border: 1px solid #1f2024; background: #0a0a0a; }
.lv-ib:hover { color: #f0f5f5; border-color: #34363c; } .lv-ib svg { width: 14px; height: 14px; }
.lv-badge { display: inline-flex; align-items: center; padding: 0 7px; height: 18px; border-radius: 5px; border: 1px solid #1f2024; background: #0a0a0a; font: 500 11px/18px var(--ui) !important; color: #8a9093 !important; white-space: nowrap; align-self: center; }
.lv-note { font: 400 12px var(--ui); color: #676e70; }
.lv.lvc-view .lv-w, .lv.lvc-view #lvFilt { display: none; }
.lv-r a.lvc-who { color: #c8ccce; } .lv-r a.lvc-who:hover { color: #f0f5f5; }
.lv-w { border-top: 1px solid #1f2024; }
.lv-tb { width: 100%; border-collapse: collapse; font: 400 12.5px var(--mono); }
.lv-tb th { text-align: left; padding: 6px 6px; font: 500 11px var(--ui); letter-spacing: .5px; text-transform: uppercase; color: #676e70; border-bottom: 1px solid #1f2024; white-space: nowrap; }
.lv-tw { overflow-x: auto; scrollbar-width: thin; }
@container (max-width: 700px) { .lv-tb .lvc-hide-s { display: none; } }
@container (max-width: 560px) { .lv-tb .lvc-hide-m { display: none; } }
.lv-tb td { padding: 5px 6px; border-bottom: 1px solid #16171a; white-space: nowrap; color: #c8ccce; }
.lv-tb tr.lvc-sec td { padding: 9px 8px 5px 14px; border-bottom: 0; font: 600 12px var(--ui); color: #f0f5f5; }
.lv-tb tr.lvc-sec td .lv-btn { height: 24px; padding: 0 9px; font-size: 11.5px !important; margin-left: 8px; }
.lv-tb td:first-child, .lv-tb th:first-child { padding-left: 14px; } .lv-tb td:last-child, .lv-tb th:last-child { padding-right: 14px; }
.lv-tb .lvc-wn { display: flex; align-items: center; gap: 6px; max-width: 150px; } .lv-tb .lvc-wn span { font: 500 12.5px var(--ui); color: #f0f5f5; overflow: hidden; text-overflow: ellipsis; }
.lv-tb .lvc-wn em { font-style: normal; font: 600 9.5px var(--ui); letter-spacing: .4px; padding: 1px 5px; border-radius: 4px; background: rgba(var(--ar), .18); color: var(--a); }
.lv-tb .lvc-wn small { font: 400 11px var(--mono); color: #575d60; }
.lv-tb .lvc-r { text-align: right; } .lv-tb .lvc-q { display: inline-flex; gap: 3px; }
.lv-q { all: unset; cursor: pointer; min-width: 25px; height: 24px; padding: 0 3px; box-sizing: border-box; text-align: center; line-height: 24px; border-radius: 6px; font: 500 11.5px var(--mono); }
.lv-q.lvc-b { color: var(--u); background: rgba(111,220,156,.07); } .lv-q.lvc-b:hover { background: rgba(111,220,156,.18); }
.lv-q.lvc-s { color: var(--d); background: rgba(255,122,107,.07); } .lv-q.lvc-s:hover { background: rgba(255,122,107,.18); }
.lv-tb tr.lvc-busy .lv-q { opacity: .35; pointer-events: none; } .lv-tb tr.lvc-ro .lv-q { opacity: .25; pointer-events: none; }
.lv-tb tr.lvc-busy td:first-child { box-shadow: inset 2px 0 0 var(--a); }
.lv-more { padding: 8px 14px 12px; display: flex; gap: 10px; align-items: center; font: 400 12px var(--ui); color: #676e70; }
.lv-more button { all: unset; cursor: pointer; color: #c8ccce; } .lv-more button:hover { color: #f0f5f5; }
.lv-cfg { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 0 14px 8px; font: 400 12px var(--ui); color: #676e70; }
.lv-cfg input { width: 120px; height: 26px; padding: 0 8px; border-radius: 6px; border: 1px solid #1f2024; background: #0a0a0a; color: #f0f5f5; font: 500 12px var(--mono); }
.lv-cfg input.lvc-s { width: 52px; }
.lv-a { min-width: 0; display: flex; flex-direction: column; }
.lv-seg { display: inline-flex; padding: 2px; border-radius: 7px; background: #0a0a0a; border: 1px solid #1f2024; }
.lv-seg button { all: unset; cursor: pointer; padding: 2px 8px; border-radius: 5px; font: 500 11.5px var(--ui); color: #676e70; } .lv-seg button.lvc-on { background: #1f2024; color: #f0f5f5; }
.lv-ah { display: grid; grid-template-columns: 38px 40px minmax(112px, 1.5fr) 58px minmax(56px, 1fr) 22px; gap: 6px; padding: 6px 14px; border-bottom: 1px solid #1f2024; font: 500 11px var(--ui); letter-spacing: .5px; text-transform: uppercase; color: #676e70; }
.lv-rows { flex: 1; max-height: 470px; min-height: 200px; overflow: auto; scrollbar-width: thin; }
.lv-r { display: grid; grid-template-columns: 38px 40px minmax(112px, 1.5fr) 58px minmax(56px, 1fr) 22px; gap: 6px; align-items: center; padding: 4px 14px; border-bottom: 1px solid #141518; font: 400 12px var(--mono); color: #8a9093; }
.lv-r.lvc-nw { animation: lvfade .5s ease-out; }
.lv-r .lvc-sd { font: 600 10.5px var(--ui); letter-spacing: .4px; }
.lv-r .lvc-am { position: relative; padding: 2px 6px; border-radius: 4px; color: #f0f5f5; overflow: hidden; } .lv-r .lvc-am i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; opacity: .16; }
.lv-r .lvc-am span { position: relative; } .lv-r .lvc-am .lvc-usd { font-style: normal; margin-left: 5px; color: #7b8285; font-size: .9em; } #lvTotH { cursor: pointer; user-select: none; } #lvTotH:hover { color: #f0f5f5; } #lvTotH .lvc-sw { margin-left: 4px; opacity: .55; vertical-align: -1px; } .lv-st small.lvc-q { display: block; margin-top: 1px; opacity: .8; }
.lv-r.lvc-buy .lvc-am i { background: var(--u); } .lv-r.lvc-sell .lvc-am i { background: var(--d); }
.lv-r .lvc-mc { color: #8a9093; }
.lv-r .lvc-who { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lv-r .lvc-chip { display: inline-block; max-width: 100%; padding: 1px 7px; border-radius: 5px; border: 1px solid rgba(var(--ar), .55); background: rgba(var(--ar), .14); color: #dfe3ff; font: 500 11.5px var(--ui); overflow: hidden; text-overflow: ellipsis; vertical-align: middle; }
.lv-r.lvc-out { background: rgba(255,255,255,.018); color: #c8ccce; } .lv-r.lvc-out .lvc-who { color: #f0f5f5; }
.lv-r.lvc-snipe { background: rgba(255,122,107,.07); box-shadow: inset 2px 0 0 var(--d); }
.lv-r .lvc-fl { font: 600 9.5px var(--ui); padding: 0 4px; border-radius: 3px; margin-left: 5px; background: rgba(255,122,107,.2); color: var(--d); }
.lv-r a { color: #575d60; text-decoration: none; } .lv-r a:hover { color: #f0f5f5; }
.lv-end { padding: 14px; text-align: center; font: 400 11.5px var(--ui); color: #575d60; }
.lv-entry { display: flex; align-items: center; gap: 8px; padding: 8px 10px 8px 14px; margin-bottom: 12px; border: 1px solid #1f2024; border-radius: 10px; background: #0e0e0f; }
.lv-entry .lvc-lb { flex: none; } .lv-entry input { flex: 1; min-width: 0; height: 30px; padding: 0 10px; border-radius: 7px; border: 1px solid #1f2024; background: #0a0a0a; color: #f0f5f5; font: 500 12px var(--mono); }
.lv-entry input::placeholder { color: #4a4f52; }
.lx-empty .lv-entry { margin: 16px auto 0; width: min(520px, 100%); }
.lx-main.lv-solo > #lxEmpty { display: none !important; }
.lv-ts { position: fixed; right: 16px; bottom: 42px; z-index: 95; display: grid; gap: 8px; justify-items: end; pointer-events: none; }
.lv-t { pointer-events: auto; display: flex; align-items: center; gap: 10px; min-width: 260px; max-width: 380px; padding: 9px 10px 9px 12px; border-radius: 9px; border: 1px solid #26282d; background: #141416; box-shadow: 0 18px 40px -12px rgba(0,0,0,.7); font: 500 12.5px var(--ui); color: #f0f5f5; animation: lvrise .24s cubic-bezier(.2,.8,.2,1); }
.lv-t i { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--acc, #5b6cf9); } .lv-t.lvc-ok i { background: #6fdc9c; } .lv-t.lvc-err i { background: #ff7a6b; } .lv-t.lvc-pend i { animation: blink 1s infinite; }
.lv-t.lvc-err { border-color: rgba(255,122,107,.45); }
.lv-t span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .lv-t a { color: #8a9093; font: 400 12px var(--mono); text-decoration: none; } .lv-t a:hover { color: #f0f5f5; }
.lv-t button { all: unset; cursor: pointer; color: #676e70; font: 400 16px/1 var(--ui); padding: 0 2px; } .lv-t button:hover { color: #f0f5f5; }
.lv-t.lvc-bye { opacity: 0; transform: translateY(4px); transition: opacity .2s, transform .2s; }
@media (max-width: 1180px) { .lv-g, .lv.lvc-live .lv-g { grid-template-columns: 1fr; grid-template-areas: "c" "a" "w" "t"; grid-template-rows: none; } .lv.lvc-live { height: auto; } .lv-g > .lv-cbox, .lv-g > .lv-w { border-right: 0; border-bottom: 1px solid #1f2024; } .lv-sep { display: none; } }
@media (max-width: 700px) { .lv-tb .lvc-hide-s { display: none; } .lv-st { gap: 12px; } }`
  document.head.appendChild(css)

  // ---------------------------------------------------------------- state
  let S = null          // the coin on screen
  let P = null          // the panel element
  let loopT = 0
  const dismissed = new Set()

  // your wallets: every wallet in this browser (with its key), the dev wallet and the connected one
  function ownMap() {
    const m = new Map(), ws = (typeof privGet === 'function' && privGet()?.wallets) || []
    ws.forEach((w, i) => { if (w?.publicKey && !w.archived) m.set(w.publicKey, { addr: w.publicKey, name: w.name || `Wallet ${i + 1}`, secret: w.secretKey || null, group: w.group || '' }) })
    if (S?.dev) { const d = m.get(S.dev.addr) || { addr: S.dev.addr, name: 'Dev', secret: S.dev.secret || null }; d.dev = true; if (!d.secret && S.dev.secret) d.secret = S.dev.secret; m.set(S.dev.addr, d) }
    const me = typeof sol === 'string' && isMint(sol) ? sol : null
    if (me && !m.has(me)) m.set(me, { addr: me, name: 'You', secret: null, phantom: true })
    for (const x of S?.extra || []) if (x.addr && !m.has(x.addr)) m.set(x.addr, x)
    return m
  }
  const ownOf = (tr) => S.own.get(tr.user) || S.own.get(tr.signer) || null

  const chSaved = () => { const c = lsGet(CHK, {}); return { unit: c.unit === 'price' ? 'price' : 'mc', cur: c.cur === 'native' ? 'native' : 'usd' } }
  function fresh({ mint, sym = '', name = '', image = '', launch = false, createSig = '', launchSlot = null, dev = null, launchAddrs = [], extra = [], at = Date.now(), alertDone = false, groups = null, view = false, chain = 'solana', venue = 'pump', pool = '' }) {
    return { mint, sym, name, image, launch, createSig, launchSlot, dev, launchAddrs: new Set(launchAddrs), extra, at, alertDone, groups: groups || taskGroups(), view, chain, bf: null, venue, pool, layout: 'live', sigSrc: new Map(),
      // the chart: timeframe (s), MC or price, USD or the quote coin; the coin's market data (DzzChart.feed) and the drawn chart
      ch: { tf: 60, tfAuto: true, ...chSaved(), feed: null, api: null, keyM: '', keyL: '', keyT: '' },
      own: new Map(), trades: new Map(), order: [], pts: [], curve: null, hold: {}, bal: {}, busy: new Set(), track: new Set(launchAddrs),
      showAll: false, filter: 'all', src: { mint, first: true, createSig, until: null, retry: [], venue, addr: null, coin: null }, due: { feed: 0, curve: 0, hold: 0, bal: 0, own: 0, fees: 0 }, fees: null,
      inflight: {}, dirty: { head: true, chart: true, wal: true, act: true }, feedErr: 0, polls: 0, lastTrade: 0, alertShown: false, holdScanned: false }
  }
  function persist() {
    if (!S) return lsSet(SAVE, null)
    if (S.view) return lsSet(SAVE, { mint: S.mint, view: true, chain: S.chain, at: S.at })
    lsSet(SAVE, { mint: S.mint, venue: S.venue, pool: S.pool || '', sym: S.sym, name: S.name, image: S.image && S.image.length < 2000 ? S.image : '', launch: S.launch, createSig: S.createSig, launchSlot: S.launchSlot, dev: S.dev ? { addr: S.dev.addr } : null, launchAddrs: [...S.launchAddrs], at: S.at, alertDone: S.alertDone, groups: S.groups })
  }

  // ---------------------------------------------------------------- open / close
  const opening = new Set()
  function open(mint, o = {}) {
    mint = String(mint || '').trim(); if (!isMint(mint)) return false
    if (S?.mint === mint && !S.view) { if (o.launch) Object.assign(S, { launch: true, createSig: o.createSig || S.createSig }); place(); return true }
    // which venue: given by the caller, known to the trade router, else asked (a coin dzz did not launch here)
    if (!o.venue) {
      const k = window.DzzTrade?.known?.(mint)
      if (k?.venue) o = { ...o, venue: /^meteora/.test(k.venue) ? 'met' : 'pump' }
      else if (window.DzzTrade && !/pump$/.test(mint)) {
        if (opening.has(mint)) return true
        opening.add(mint)
        DzzTrade.venueOf(mint).then((v) => /^meteora/.test(v?.venue || '') ? 'met' : 'pump', () => 'pump').then((venue) => { opening.delete(mint); if (S?.mint === mint && !S.view) return; if (!dismissed.has(mint) || o.launch || o.force) open(mint, { ...o, venue }) })
        return true
      } else o = { ...o, venue: 'pump' }
    }
    stopLoop(); dismissed.delete(mint)
    S = fresh({ mint, ...o, view: false, chain: 'solana' }); if (o.createSig) S.src.createSig = o.createSig
    if (S.venue === 'met') startFeed(S, { chain: 'solana', token: mint, pair: o.res?.pair || null, jup: o.jup || o.res?.jup || null, supply: o.jup?.totalSupply || o.res?.jup?.totalSupply || undefined, refresh: () => 3000 })
    else { startFeed(S, { chain: 'solana', token: mint, pair: o.res?.pair || null, jup: o.jup || o.res?.jup || null, pump: true, supply: 1e9, refresh: () => (streamUp() ? 15000 : 2000) }); streamOn(S) }
    fastOn(S); keysOn()
    S.own = ownMap()
    // a launch's wallets: the dev and the picked first-block wallets are followed from the start
    if (S.dev?.addr) { S.launchAddrs.add(S.dev.addr); S.track.add(S.dev.addr) }
    for (const a of S.launchAddrs) S.track.add(a)
    for (const a of roleAddrs()) S.track.add(a)
    build(); place(); persist(); meta()
    ownRestore(S); setTimeout(() => S && ownHistory(S), 600)
    loopT = setInterval(loop, 1000); loop()
    if (S.venue === 'met') curve(S)
    return true
  }
  // any other coin (another chain, or a Solana coin off pump.fun): view only, from public market data
  function openView(r) {
    const mint = r.token
    if (S?.view && S.mint === mint) { place(); return true }
    stopLoop(); dismissed.delete(mint)
    S = fresh({ mint, view: true, chain: r.chain })
    startFeed(S, { chain: r.chain, token: mint, pair: r.pair, jup: r.jup || null, poll: true })
    build(); place(); persist()
    loopT = setInterval(loop, 1000); loop()
    return true
  }
  // the entry box: an address or a link, on any chain
  async function openAny(input) {
    const D = window.DzzChart?.data, p = D?.parse(input)
    if (!p) { window.dzzToast?.('Paste a coin address or link first', true); return false }
    let r = null; try { r = await D.resolve(p) } catch {}
    if (!r) { if (p.family === 'sol' && isMint(p.address)) return open(p.address, { force: true }); window.dzzToast?.('No coin found at that address', true); return false }
    if (r.chain === 'solana' && isMint(r.token)) {
      // dzz trades pump.fun curve coins from your wallets: those get the full screen. Jupiter names the launchpad of a coin
      // DexScreener does not list yet: pump.fun -> full screen, Meteora DBC and the rest -> view only
      const lp = r.jup?.launchpad || '', force = true
      if (lp === 'met-dbc') return open(r.token, { venue: 'met', res: r.pair ? r : null, jup: r.jup, force })
      if (r.pair?.dexId === 'pumpfun' || (!r.pair && lp === 'pump.fun' && !r.jup?.graduatedPool)) return open(r.token, { venue: 'pump', res: r.pair ? r : null, jup: r.jup, force })
      if (!r.pair && lp && lp !== 'pump.fun') return openView(r)
      const metOf = async () => { try { const v = window.DzzTrade ? await Promise.race([DzzTrade.venueOf(r.token), new Promise((ok) => setTimeout(() => ok(null), 15000))]) : null; return /^meteora/.test(v?.venue || '') } catch { return false } }
      if (r.pair && /meteora/.test(r.pair.dexId || '') && (await metOf())) return open(r.token, { venue: 'met', res: r, jup: r.jup, force })
      let c = null; try { c = window.PumpLaunch?.curveState ? await Promise.race([PumpLaunch.curveState(r.token), new Promise((ok) => setTimeout(() => ok(null), 5000))]) : null } catch {}
      if (c) return open(r.token, { venue: 'pump', res: r.pair ? r : null, jup: r.jup, force })
      // a Meteora DBC coin nobody lists yet (minutes old): its pool, through the trade router
      if (!r.pair && (await metOf())) return open(r.token, { venue: 'met', jup: r.jup, force })
      // nobody lists it and it has no pump.fun curve: show what there is (Jupiter / the chain), view only
    }
    return openView(r)
  }
  // the coin's market data: candles, and (view only) its price, figures and trades
  function startFeed(s, o) {
    if (!window.DzzChart) return
    const f = (s.ch.feed = DzzChart.feed({ ...o, usd, inSol: s.venue === 'met' && !s.view }))
    f.on((what) => {
      if (S !== s) return
      if (what === 'pair') { names(s, f.state)
        if (s.ch.tfAuto && !s.view) { const t = pickTf(s); if (t !== s.ch.tf) { s.ch.tf = t; attach() } }
        if (f.state.stable && s.ch.cur === 'native') { s.ch.cur = 'usd'; attach(true) }
        paintTools(); s.dirty.head = s.dirty.chart = true; if (!s.view) persist() }
      else if (what === 'trades' && s.view) paintRows(true)
      else if (what === 'bars') s.dirty.chart = true
    })
    names(s, f.state)
    if (f.state.stable) s.ch.cur = 'usd'
    s.ch.tf = pickTf(s)
    f.start()
  }
  // name, ticker and picture: Jupiter's (Solana), else DexScreener's
  function names(s, st) {
    const p = st.pair, j = st.jt
    s.name ||= (j?.name || p?.baseToken?.name || '').trim(); s.sym ||= (j?.symbol || p?.baseToken?.symbol || '').trim()
    // Jupiter's icon first (it has fresh coins), DexScreener's next; a launch's own picture stays
    if (j?.icon && (!s.image || s.imgFrom === 'ds')) { s.image = j.icon; s.imgFrom = 'jup' } else if (!s.image && p?.info?.imageUrl) { s.image = p.info.imageUrl; s.imgFrom = 'ds' }
    if (p) s.dex = p
  }
  // the coin's picture, never a broken one: its image, then the site's /api/caimg, then its initial
  function picHtml(s) {
    const ini = esc((s.sym || s.name || '?')[0]?.toUpperCase() || '?'), alt = s.chain === 'solana' && /^https?:/.test(location.protocol) ? '/api/caimg?ca=' + encodeURIComponent(s.mint) : ''
    const first = s.image || alt; if (!first) return ini
    return `<img src="${esc(first)}" alt="" data-alt="${esc(first === alt ? '' : alt)}" data-ini="${ini}" onerror="if(this.dataset.alt){this.src=this.dataset.alt;this.dataset.alt=''}else{this.replaceWith(this.dataset.ini)}">`
  }
  // a coin younger than 10 minutes opens on 1s, others on the timeframe picked last (1m at first)
  function pickTf(s) { const st = s.ch.feed?.state, saved = +lsGet(CHK, {}).tf, born = st?.born || (s.launch ? s.at : null), young = born ? Date.now() - born < 600e3 : !st?.pair; return young ? 1 : TFS.includes(saved) ? saved : 60 }
  // ---------------------------------------------------------------- dzz stream: this coin's trades a few hundred ms after the chain
  // (DzzStream, one shared socket; assets/dzzstream.js is loaded on first use). While it is open the 2 s RPC poll slows to 15 s
  // (a safety net); trades from both are the same ids (signature:event index), so each is counted once.
  let streamLoad = null
  const streamLib = () => window.DzzStream ? Promise.resolve(window.DzzStream) : (streamLoad ||= new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = '/assets/dzzstream.js?v=2'; sc.onload = () => (window.DzzStream ? ok(window.DzzStream) : no(new Error('stream'))); sc.onerror = () => { streamLoad = null; no(new Error('stream')) }; document.head.appendChild(sc) }))
  const streamUp = () => window.DzzStream?.status() === 'open'
  function streamOn(s) {
    streamLib().then((D) => {
      if (S !== s || s.unstream) return
      s.unstream = D.watch(s.mint, (m) => {
        if (S !== s) return
        if (m.t === 'migrated') { s.curve = { ...(s.curve || {}), complete: true }; s.dirty.head = true; return }
        const list = (m.d || []).map((x) => ({ id: x.id, sig: x.sig, slot: x.slot, t: x.t, signer: x.trader, user: x.trader, buy: !!x.buy, sol: x.sol, fee: x.fee || 0, tok: x.tok, vS: x.vSol, vT: x.vTok, mc: x.mc, realSol: x.rSol, realTok: x.rTok, src: 'stream' }))
        if (list.length) addTrades(list, m.t === 'snapshot')
        s.streamAt = Date.now()
      })
    }).catch(() => {})
  }
  // fast trades (assets/fasttrades.js, 2026-12-23: "1s candles register so slow, they should be as quick as axiom"): the coin's own
  // WebSocket subscription hands over each new signature about a second after the chain; it is fetched and parsed with the same
  // parsers as the poll (ids are signature:index, so a trade the poll also finds is counted once). While it is open the poll slows.
  let fastLoad = null
  const fastLib = () => window.DzzFast ? Promise.resolve(window.DzzFast) : (fastLoad ||= new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = '/assets/fasttrades.js?v=1'; sc.onload = () => (window.DzzFast ? ok(window.DzzFast) : no(new Error('fast trades did not load'))); sc.onerror = () => { fastLoad = null; no(new Error('fast trades did not load')) }; document.head.append(sc) }))
  const fastUp = () => window.DzzFast?.status() === 'open'
  function fastOn(s) {
    fastLib().then((F) => {
      if (S !== s || s.unfast || s.view) return
      s.unfast = F.watch(s.mint, async (sig) => {
        if (S !== s || (s.venue === 'met' && !s.src.coin)) return   // a Meteora coin's pool details come with the first poll
        if (s.sigSeen?.has(sig)) return; (s.sigSeen ||= new Set()).add(sig)
        const tx = await F.tx(sig); if (!tx || S !== s) return
        const list = (s.venue === 'met' ? parseMetTx : parseTx)(tx, { signature: sig, slot: tx.slot, blockTime: tx.blockTime, err: null }, s.mint, s.src)
        if (list.length) addTrades(list)
      })
    }).catch(() => {})
  }
  // the Tasks keybinds (Dump, Dev sell) act on this coin when no task runner is on (tasks.js calls this; false = not handled)
  function keysOn() {
    const T = window.DzzTasks; if (!T) return
    const fn = (action, pct) => { if (!S || S.view || tasksOn()) return false; if (action === 'dump') { dump(); return true } if (action === 'dev') { devSell(pct ?? 100); return true } return false }
    fn._live = true; T.onKeyFallback = fn
  }
  function keysOff() { const T = window.DzzTasks; if (T?.onKeyFallback?._live) T.onKeyFallback = null }
  function close() {
    if (!S) return
    keysOff()
    dismissed.add(S.mint); stopLoop(); S = null; persist()
    if (P) { P.remove(); P = null }
    document.querySelector('.lx-main')?.classList.remove('lv-solo', 'lv-live'); entries()
  }
  const stopLoop = () => { clearInterval(loopT); loopT = 0; try { S?.unstream?.() } catch {} try { S?.unfast?.() } catch {} if (S) { S.unstream = null; S.unfast = null } if (S?.ch) { try { S.ch.api?.destroy() } catch {} try { S.ch.feed?.stop() } catch {} S.ch.api = null } }

  // the coin's name, ticker and picture when it was opened from an address: the site's /api/caimg, else DAS getAsset
  async function meta() {
    const s = S; if (s.name && s.sym && s.image) return
    try {
      const r = /^https?:/.test(location.protocol) ? await fetch('/api/caimg?info=1&ca=' + encodeURIComponent(s.mint)) : null
      const j = r?.ok && /json/.test(r.headers.get('content-type') || '') ? await r.json() : null
      if (S !== s) return
      if (j && (j.name || j.symbol)) { s.name ||= j.name || ''; s.sym ||= j.symbol || ''; s.image ||= j.image ? '/api/caimg?ca=' + encodeURIComponent(s.mint) : ''; s.dirty.head = true; persist(); paintHead(true); s.dirty.chart = true; return }
    } catch {}
    try {
      const a = await rpc('getAsset', { id: s.mint }); if (S !== s || !a) return
      s.name ||= a.content?.metadata?.name || ''; s.sym ||= a.content?.metadata?.symbol || ''; s.image ||= a.content?.links?.image || a.content?.files?.[0]?.uri || ''
      s.dirty.head = true; persist(); paintHead(true)
    } catch {}
  }

  // ---------------------------------------------------------------- the panel
  function build() {
    if (P) P.remove()
    P = document.createElement('section'); P.className = 'lv' + (S.view ? ' lvc-view' : ''); P.id = 'lvPanel'
    const lay = `<button type="button" class="lv-btn lvc-ghost" data-act="layout" id="lvLay">Back to setup</button>`
    const bar2 = S.view ? `<div class="lv-bar2"><span id="lvStat"></span><span class="lvc-sp"></span><span class="lv-note">View only: dzz trades Solana coins</span>${lay}</div><div id="lvAlert"></div>` : null
    P.innerHTML = `<div class="lv-top" id="lvTop"></div>
      ${bar2 || `<div class="lv-bar2"><span id="lvStat"></span><span class="lv-sep2"></span><span class="lvc-lb">Dev</span><button type="button" class="lv-btn lvc-red" data-act="dev100">Dev sell 100%</button><span class="lv-dp"><button type="button" class="lv-btn" data-act="devpct">Dev sell</button><input id="lvDevPct" type="number" min="1" max="100" step="1" value="${cfg().devPct}"><i>%</i></span>
        <span class="lvc-sp"></span><span class="lvc-mut" id="lvSpeed"></span><button type="button" class="lv-btn lvc-red" data-act="dump">Dump all</button><button type="button" class="lv-btn lvc-red" data-act="sellall">Sell all</button><button type="button" class="lv-btn lvc-ghost" data-act="tosol" id="lvToSol" hidden title="Swap the pair token your wallets hold back to SOL and close the emptied accounts (their rent comes back)">Back to SOL</button>${lay}</div><div id="lvAlert"></div>`}
      <div class="lv-g">
          <div class="lv-cbox" id="lvCbox"><div class="lv-h lv-chh"><span class="lv-seg" id="lvTf">${TFS.map((t) => `<button type="button" data-tf="${t}">${tfLabel(t)}</button>`).join('')}</span>
            <span class="lv-seg" id="lvUnit"><button type="button" data-unit="mc">MCap</button><button type="button" data-unit="price">Price</button></span>
            <span class="lv-seg" id="lvCur"><button type="button" data-cur="usd">USD</button><button type="button" data-cur="native">SOL</button></span>
            <span class="lvc-sp"></span>
            <button type="button" class="lv-ib" data-chart="reset" title="Reset the view"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a5 5 0 1 0 1.6-3.7"/><path d="M3 2.5v2.8h2.8"/></svg></button>
            <button type="button" class="lv-ib" data-chart="shot" title="Save the chart as an image"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2 5.2h2.6L6 3.5h4l1.4 1.7H14v7.3H2z"/><circle cx="8" cy="8.6" r="2.2"/></svg></button>
            <button type="button" class="lv-ib" data-chart="full" title="Full screen"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg></button></div>
          <div class="lv-cv" id="lvCv"><div class="lv-chart" id="lvChart"></div><div class="lvc-em" id="lvEm">Loading candles…</div></div></div>
          <div class="lv-w"><div class="lv-h"><span class="lvc-lb">Wallets</span><span class="lvc-mut" id="lvWsum"></span><span class="lvc-sp"></span>
              <button type="button" class="lv-btn lvc-ghost" id="lvCfgB">Amounts</button><button type="button" class="lv-btn lvc-red" id="lvSellAll">Sell all</button></div>
            <div class="lv-cfg" id="lvCfg" hidden>Buy <input id="lvCfgBuy" spellcheck="false"> SOL · Sell <input id="lvCfgSell" spellcheck="false"> %</div>
            <div class="lv-tw"><table class="lv-tb"><thead><tr><th>Wallet</th><th class="lvc-r">SOL</th><th class="lvc-r">Tokens</th><th class="lvc-r lvc-hide-s">%</th><th class="lvc-r">Value</th><th id="lvBuyH">Buy ${SOLM}</th><th>Sell %</th></tr></thead><tbody id="lvWb"></tbody></table></div>
            <div class="lv-more" id="lvMore"></div></div>
          <div class="lv-tk"><div class="lv-h"><span class="lvc-lb">Tasks</span><span class="lvc-mut" id="lvTkN"></span><span class="lvc-sp"></span><button type="button" class="lv-btn lvc-ghost" data-act="setup">Set up tasks</button></div><div class="lv-tkb" id="lvTasks"></div><div class="lv-tkb lvc-none" id="lvTkNone" hidden>No task is running on this coin. Set up tasks opens the Tasks card; running tasks show here with Pause / Stop / Edit.</div></div>
        <div class="lv-a"><div class="lv-h"><span class="lvc-lb">Activity</span><span class="lv-seg" id="lvFilt"><button type="button" data-f="all" class="lvc-on">All</button><button type="button" data-f="own">Yours</button><button type="button" data-f="out">Outside</button></span><span class="lvc-sp"></span><span class="lvc-mut" id="lvAct"></span></div>
          <div class="lv-ah"><span>Age</span><span>Side</span><span id="lvTotH" data-act="totu" title="Show amounts in SOL, $ or the pair token">${S.view ? 'Total $' : 'Total ' + SOLM}</span><span>MC</span><span>Trader</span><span></span></div>
          <div class="lv-rows" id="lvRows"></div></div>
      </div>`
    P.addEventListener('click', onClick)
    P.addEventListener('change', onCfg)
    mountTasks()
    paintTools(); mountChart()
    paintHead(true); paintRows(true); paintWallets(true)
  }
  // the running tasks (DzzTasks.mountStatus: one line per task with Pause / Stop / Edit), else a note
  function mountTasks() {
    const el = P?.querySelector('#lvTasks'); if (!el || S?.view) return
    if (window.DzzTasks?.mountStatus) { try { DzzTasks.mountStatus(el); return } catch {} }
    el.innerHTML = '<div class="lvc-none">No task is running on this coin. Set up tasks shows the Tasks card.</div>'
  }
  // in the launch workspace above the Tasks card; on its own at the top of the page when no draft is open (after a launch)
  function place() {
    const main = document.querySelector('.view[data-view="launch"] .lx-main'), work = $('lxWork')
    if (P && main) {
      if (work && !work.hidden) { const head = work.querySelector('.lx-head'); if (P.previousElementSibling !== head) head ? head.after(P) : work.prepend(P); main.classList.remove('lv-solo') }
      else { if (P.parentElement !== main || main.firstElementChild !== P) main.prepend(P); main.classList.add('lv-solo') }
    }
    layout()
    entries()
  }
  // the live layout: the panel fills the window under the top bar, above the status bar (no page scroll)
  function layout() {
    const main = document.querySelector('.view[data-view="launch"] .lx-main'), on = !!(S && P && P.isConnected && S.layout !== 'setup')
    main?.classList.toggle('lv-live', on); P?.classList.toggle('lvc-live', on)
    const lb = P?.querySelector('#lvLay'); if (lb) { const work = $('lxWork'); lb.textContent = on ? (work && !work.hidden ? 'Back to setup' : 'Normal view') : 'Live layout' }
    if (!on || !P) { P?.style.removeProperty('--lvh'); return }
    requestAnimationFrame(() => {
      if (!P || !P.isConnected) return
      const top = P.getBoundingClientRect().top + scrollY, bar = document.querySelector('.sbar')?.offsetHeight || 30
      P.style.setProperty('--lvh', Math.max(560, Math.floor(innerHeight - top - bar - 8)) + 'px')
      if (scrollY > 0 && top < innerHeight) scrollTo({ top: 0 })
    })
  }
  // "watch a live coin" boxes: in the workspace and on the empty page, hidden while a coin is on screen
  function entries() {
    const mk = (id) => { const d = document.createElement('div'); d.className = 'lv-entry'; d.id = id; d.innerHTML = `<span class="lvc-lb">Live view</span><input placeholder="Paste any coin address or link: pump.fun coins trade from your wallets, other chains open view only" spellcheck="false" autocomplete="off"><button type="button" class="lv-btn">Open</button>`
      const go = async () => { const inp = d.querySelector('input'), btn = d.querySelector('button'), v = inp.value.trim(); if (!v) { window.dzzToast?.('Paste a coin address or link first', true); return } if (btn.disabled) return
        btn.disabled = true; btn.textContent = 'Looking…'; try { if (await openAny(v)) inp.value = '' } finally { btn.disabled = false; btn.textContent = 'Open' } }
      d.querySelector('button').onclick = go; d.querySelector('input').addEventListener('keydown', (e) => { if (e.key === 'Enter') go() }); return d }
    const work = $('lxWork'), empty = $('lxEmpty')
    if (work && !$('lvEntryW')) { const g = work.querySelector('.lgrid'); if (g) work.insertBefore(mk('lvEntryW'), g) }
    if (empty && !$('lvEntryE')) { const plus = empty.querySelector('.lx-plus'); if (plus) { const wrap = document.createElement('div'); wrap.style.cssText = 'display:grid;justify-items:center;width:100%'; plus.replaceWith(wrap); wrap.append(plus, mk('lvEntryE')) } }
    for (const id of ['lvEntryW', 'lvEntryE']) { const e = $(id); if (e) e.hidden = !!S }
  }

  // ---------------------------------------------------------------- numbers for the top
  function totals() {
    let bought = 0, sold = 0, bTok = 0, sTok = 0, oIn = 0, oOut = 0, nOut = new Set()
    for (const tr of S.trades.values()) {
      if (tr.own) { if (tr.buy) { bought += tr.sol + (tr.fee || 0); bTok += tr.tok } else { sold += tr.sol - (tr.fee || 0); sTok += tr.tok } }   // what the wallet paid / got, fees included
      else { if (tr.buy) oIn += tr.sol; else oOut += tr.sol; nOut.add(tr.user) }
    }
    let held = 0; for (const a of Object.keys(S.hold)) if (S.own.has(a)) held += Number(S.hold[a] || 0n)
    const value = sellValue(held), pnl = held > 0 && !bTok ? null : sold + value - bought   // tokens with no buy seen here: the cost is unknown
    return { bought, sold, held, value, pnl, pct: bought && pnl != null ? (pnl / bought) * 100 : 0, others: oIn - oOut, avgBuy: bTok ? (bought / bTok) * sup() : null, avgSell: sTok ? (sold / sTok) * sup() : null, traders: nOut.size }
  }
  // what tokens would sell for now on the curve (pump.fun constant product, about 1.25 % in fees)
  function sellValue(tok) {
    const c = S.curve; if (!tok || !c?.mcSol) return 0
    if (met()) { const v = window.MeteoraLaunch?.sellValue?.(S.mint, tok); return v != null ? v : (c.mcSol * tok) / sup() * 0.98 }
    const vT = c.vT || (c.tokensLeft != null ? c.tokensLeft + V_OFFSET : SUPPLY), vS = c.vS || (c.mcSol * vT) / SUPPLY
    return ((vS * tok) / (vT + tok)) * 0.9875
  }
  // ---------------------------------------------------------------- creator fees: what the coin's creator can claim, and one-click Claim
  // The creator is the launch's dev wallet (or the coin's creator on chain). When that wallet is one of yours here (a dzz wallet, the
  // private launch wallet, or the connected Phantom), its fees show next to Others and Claim signs with the key already in this
  // browser: nothing to export. pump.fun: the creator vault (PumpLaunch.solFeesOf / claimSolFees); Meteora: the pool's creator fee,
  // surplus and locked-position fees (MeteoraLaunch.feesOf / claim).
  function feeOwner(s) {
    const m = ownMap(), dev = s.dev?.addr || s.curve?.creator || s.devAddr || ''
    const w = dev && (m.get(dev) || privGetSafe().find((x) => x.publicKey === dev && x.secretKey)); if (w && !w.secret && w.secretKey) w.secret = w.secretKey   // an archived launch wallet still claims
    // launched from Phantom, and the page was refreshed (or Phantom is on another account): the coin is still yours, so its fees
    // stay on screen and Claim asks for that wallet
    if (dev && !w?.secret && !(s.dev?.addr === dev && s.dev.secret) && !(typeof sol === 'string' && sol === dev)) return mineHere(s) ? { addr: dev, secret: null, phantom: true, ask: true, name: 'Your launch wallet' } : null
    if (!w) return null
    return { addr: dev, secret: w.secret || (s.dev?.addr === dev ? s.dev.secret : null) || null, phantom: !w.secret && typeof sol === 'string' && sol === dev, name: w.name || 'Dev' }
  }
  const mineHere = (s) => { if (s.launch) return true; try { if (JSON.parse(localStorage.getItem('dzz-history') || '[]').some((h) => h?.mint === s.mint)) return true } catch {} return (window.dzzAccountCoins || []).some((c) => c.mint === s.mint) || !!window.DzzLaunches?.list?.().some((d) => d.mint === s.mint) }
  // who launched it, for a coin reopened later: the launch itself, your account's list, else the chain (a pump.fun curve or Meteora pool names its creator)
  async function findDev(s) {
    if (s.dev?.addr || s.curve?.creator || s.devAddr || !mineHere(s)) return
    let a = (window.dzzAccountCoins || []).find((c) => c.mint === s.mint)?.dev || ''
    if (!a && met()) { const pool = s.pool || s.curve?.pool, v = pool && (await rpc('getAccountInfo', [pool, { encoding: 'base64', dataSlice: { offset: 104, length: 32 } }]))?.value; if (v?.owner === 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN') a = b58(Uint8Array.from(atob(v.data[0]), (c) => c.charCodeAt(0))) }
    if (!a && !met()) a = (await window.PumpLaunch?.quoteFeesOf?.(s.mint))?.creator || ''
    if (a) { s.devAddr = a; s.track?.add(a); s.launchAddrs?.add(a) }
  }
  const FEEK = 'dzz-fee-last', feeLast = lsGet(FEEK, {})   // the last amount read for each of your coins: shown at once when it opens
  async function loadFees(s) {
    const known = feeLast[s.mint]; if (!s.fees && known && mineHere(s)) { s.fees = { ...known }; s.dirty.head = true }
    try {
      await findDev(s).catch(() => {}); if (S !== s) return
      const o = feeOwner(s); if (!o || (!o.secret && !o.phantom)) { if (s.fees) { s.fees = null; s.dirty.head = true } return }
      let amt = 0, unit = 'SOL'
      if (met()) { const M = await metLib(), pool = s.pool || s.curve?.pool; if (!pool || !M.feesOf) return; const f = await M.feesOf(pool, o.addr); amt = +f.sol || 0; unit = f.unit || QSYM() }
      else { const v = await window.PumpLaunch?.solFeesOf?.(o.addr, s.mint); if (!v) return; amt = Math.max(0, +v.waiting || +v.vault || 0); if (v.yours === false) { s.fees = null; return } }
      if (S !== s) return
      const busy = s.fees?.busy
      s.fees = { amt, unit, who: o.name + ' ' + short(o.addr), busy }; s.dirty.head = true; s.feesRead = true
      feeLast[s.mint] = { amt, unit, who: s.fees.who }; const k = Object.keys(feeLast); if (k.length > 80) delete feeLast[k[0]]; lsSet(FEEK, feeLast)
    } catch {} finally { if (!s.feesRead && mineHere(s) && (s.feeTry = (s.feeTry || 0) + 1) < 12) s.due.fees = Math.min(s.due.fees || Infinity, Date.now() + 1500) }   // not read yet: again soon
  }
  async function claimFees(s) {
    let o = feeOwner(s); if (!o || !s.fees || s.fees.busy) return
    if (o.ask) {
      try { if (typeof connect === 'function') await connect() } catch (e) { window.dzzToast?.('Claim: ' + (/reject|cancel/i.test(String(e?.message || e)) ? 'cancelled in the wallet' : String(e?.message || e).slice(0, 160)), true); return }
      s.own = ownMap(); o = feeOwner(s); if (!o || o.ask) { window.dzzToast?.(`This coin was launched from ${short(o?.addr || s.dev?.addr || '')}. Switch to that account in your wallet, then press Claim again.`, true); return }
    }
    s.fees.busy = true; s.dirty.head = true; paintHead(true)
    try {
      let sig = null
      if (met()) { const M = await metLib(); const r = await M.claim({ owner: o.addr, pool: s.pool || s.curve?.pool, ...(o.secret ? { signerSecret: o.secret } : {}), note: () => {} }); sig = typeof r === 'string' ? r : r?.sig || r?.signature || r?.sigs?.slice(-1)[0] || null }
      else { const r = await window.PumpLaunch.claimSolFees({ owner: o.addr, mint: s.mint, ...(o.secret ? { signerSecret: o.secret } : {}) }, () => {}); sig = r?.sig || null }
      // the claim goes into the fee history at once: the dashboard's PnL, the calendar and History count it (same as Creator fees)
      if (sig && typeof logClaims === 'function') logClaims([sig])
      window.dzzToast?.(`Claimed ${s.fees.unit === 'SOL' ? fSol(s.fees.amt, 4) + ' SOL' : fA(s.fees.amt) + ' ' + s.fees.unit} into ${o.name} ${short(o.addr)}`)
    } catch (e) { let m = String(e?.message || e); if (/User rejected|rejected the request/i.test(m)) m = 'cancelled in the wallet'; window.dzzToast?.('Claim: ' + m.slice(0, 160), true) }
    if (s.fees) s.fees.busy = false; s.due.fees = 0; s.dirty.head = true
  }
  function paintHead(force) {
    if (!S || !P || (!force && !S.dirty.head)) return; S.dirty.head = false
    if (S.view) return headView()
    const t = totals(), c = S.curve, u = qUsd(), prog = met() ? (c?.progress ?? null) : c?.tokensLeft != null ? Math.max(0, Math.min(100, (1 - c.tokensLeft / CURVE_TOKENS) * 100)) : null
    const usdl = (v) => altH(v, u) || '<small>&nbsp;</small>'
    const pc = t.pnl == null ? '' : t.pnl > 1e-9 ? 'lvc-up' : t.pnl < -1e-9 ? 'lvc-dn' : ''
    const ago = S.lastTrade ? Math.max(0, Math.round((Date.now() - S.lastTrade) / 1000)) : null
    const sym = S.sym ? '$' + S.sym : short(S.mint)
    const top = q('lvTop'), html = `<div class="lv-id"><span class="lv-pic">${picHtml(S)}</span>
        <div class="lv-nm"><div class="lvc-t"><strong>${esc(S.name || sym)}</strong>${S.sym ? "<span>" + esc(sym) + "</span>" : ""}</div>
          <div class="lv-ca">${esc(short(S.mint))}<button type="button" data-act="copy">Copy</button><button type="button" data-act="check" title="Mint / freeze authority, top holders, dev, bundled at launch">Check</button>${met() ? `<span class="lv-badge">Meteora${c?.migrated ? '' : ' DBC'}${QSYM() !== 'SOL' ? ' · ' + esc(QSYM()) : ''}</span><a href="https://jup.ag/tokens/${esc(S.mint)}" target="_blank" rel="noopener">Jupiter ↗</a>` : `<a href="https://pump.fun/coin/${esc(S.mint)}" target="_blank" rel="noopener">pump.fun ↗</a>`}<a href="https://solscan.io/token/${esc(S.mint)}" target="_blank" rel="noopener">Solscan ↗</a></div></div></div>
      <div class="lv-st">
        <div><span class="lvc-lb">Market cap</span><b>${fMc(c?.mcSol)}</b>${u && c?.mcSol ? `<small>${DSYM() === 'SOL' ? fSol(inS(c.mcSol), 1) : fA(c.mcSol)} ${esc(DSYM())}</small>${PX() ? `<small class="lvc-q">${esc(fQ(c.mcSol))}</small>` : ''}` : '<small>&nbsp;</small>'}</div>
        <div><span class="lvc-lb">${met() && c?.migrated ? 'Graduated' : 'Curve'}</span><b>${prog == null ? '–' : prog.toFixed(1) + '%'}</b><span class="lv-bar"><i style="width:${prog || 0}%"></i></span></div>
        <div class="lv-oth ${t.others > 1e-9 ? 'lvc-pos' : t.others < -1e-9 ? 'lvc-neg' : ''}" title="${esc(DSYM())} outside wallets put in: their buys minus their sells${u ? ' (' + fUsd(Math.abs(t.others) * u) + ')' : ''}"><span class="lvc-lb">Others ${MK() || esc(DSYM())}</span><b class="${t.others > 1e-9 ? 'lvc-up' : t.others < -1e-9 ? 'lvc-dn' : ''}">${sign(t.others)}${fA(Math.abs(t.others))}</b>${altH(Math.abs(t.others), u, sign(t.others))}</div>
        ${S.fees ? `<div class="lv-fees" title="${esc(S.fees.who)} can claim these now, with the key already in this browser"><span class="lvc-lb">Creator fees</span><b>${S.fees.amt > 0 ? (S.fees.unit === 'SOL' ? SOLM + fSol(S.fees.amt, 4) : fA(S.fees.amt) + ' ' + esc(S.fees.unit)) : '0'}</b>${(() => { const px = S.fees.unit === 'SOL' ? usd() : qUsd(); return S.fees.amt > 0 && px ? `<small>${fUsd(S.fees.amt * px)}</small>` : '' })()}<button type="button" class="lv-claim" data-act="claim"${S.fees.amt > 0 && !S.fees.busy ? '' : ' disabled'}>${S.fees.busy ? 'Claiming…' : 'Claim'}</button></div>` : ''}
        <span class="lv-sep"></span>
        <div><span class="lvc-lb">Bought</span><b>${amt(t.bought)}</b>${usdl(t.bought)}</div>
        <div><span class="lvc-lb">Sold</span><b>${amt(t.sold)}</b>${usdl(t.sold)}</div>
        <div><span class="lvc-lb">Holding</span><b>${amt(t.value)}</b><small>${u ? fUsd(t.value * u) + ' · ' : ''}${((t.held / sup()) * 100).toFixed(2)}%</small>${PX() ? `<small class="lvc-q">${esc(fQ(t.value))}</small>` : ''}</div>
        ${t.pnl == null ? `<div title="Your wallets hold tokens bought before this view: their cost is not known here"><span class="lvc-lb">PnL</span><b>–</b><small>bought earlier</small></div>` : `<div><span class="lvc-lb">PnL</span><b class="${pc}">${sign(t.pnl)}${amt(Math.abs(t.pnl))}</b><small class="${pc}">${t.bought ? sign(t.pct) + Math.abs(t.pct).toFixed(2) + '%' : ''}${u ? (t.bought ? ' · ' : '') + sign(t.pnl) + fUsd(Math.abs(t.pnl * u)) : ''}</small>${PX() ? `<small class="lvc-q ${pc}">${sign(t.pnl)}${esc(fQ(Math.abs(t.pnl)))}</small>` : ''}</div>`}
      </div>
      <button type="button" class="lv-x" data-act="close" title="Close the live view">×</button>`
    if (top._h !== html) { top.innerHTML = html; top._h = html }   // only when a figure changed: a click on Copy is never lost to a redraw
    const lat = streamUp() ? window.DzzStream.latency() : null
    const off = c?.complete && !(met() && c.migrated), gone = met() ? (c?.migrated ? 'Graduated · trading on its Meteora pool' : 'Curve full · moving to its pool') : 'Left its curve'
    const stat = `<span class="lv-live${off ? ' lvc-off' : ''}" title="${streamUp() ? 'Trades stream in from dzz stream' + (lat != null ? ' (' + lat + ' ms)' : '') : 'Trades read from the chain every 2 s'}"><i></i>${c?.complete && !(met() && c.migrated) ? gone : met() && c?.migrated && !S.lastTrade ? gone : S.feedErr > 2 && !streamUp() ? 'Reconnecting…' : ago == null ? 'Live' : 'Live · last trade ' + (ago < 60 ? ago + 's' : Math.round(ago / 60) + 'm') + ' ago'}${lat != null && !c?.complete ? ' · ' + lat + ' ms' : ''}</span>`
    const se = q('lvStat'); if (se._h !== stat) { se.innerHTML = stat; se._h = stat }
    const sp = speed('buy'), d = S.dev?.addr && S.own.get(S.dev.addr), dh = d ? S.hold[d.addr] : null
    const fee = met() && c?.feeBps != null && !c.complete ? `fee ${(c.feeBps / 100).toFixed(c.feeBps % 100 ? 2 : 0)}%${c.feeBps >= 1000 ? ' (anti-snipe)' : ''}` : ''
    P.querySelector('#lvSpeed').textContent = [d ? `dev holds ${dh != null ? fTok(dh) : '–'}` : '', fee].filter(Boolean).join(' · ')
    const setH = (el, h) => { if (el && el._h !== h) { el.innerHTML = h; el._h = h } }
    { const tu = totU(); setH(P.querySelector('#lvTotH'), 'Total ' + (tu === 'usd' ? '$' : tu === 'pair' ? esc(QSYM()) : MK() || esc(DSYM())) + '<svg class="lvc-sw" viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4h8M7.5 1.5 10 4 7.5 6.5M10 8H2M4.5 5.5 2 8l2.5 2.5"/></svg>') }
    setH(P.querySelector('#lvBuyH'), 'Buy ' + SOLM); { const tb = P.querySelector('#lvToSol'); if (tb) tb.hidden = !(met() && S.qsol === false) }
    const tk = P.querySelector('#lvTasks'), tkn = P.querySelector('#lvTkNone'); if (tk && tkn) { const none = !tk.textContent.trim(); if (tkn.hidden !== !none) { tkn.hidden = !none; tk.hidden = none } }
    const tn = P.querySelector('#lvTkN'); if (tn) tn.textContent = window.DzzTasks?.running?.()?.mint === S.mint ? 'running' : ''
    P.querySelectorAll('[data-act="dev100"], [data-act="devpct"]').forEach((b) => (b.disabled = !d || (!d.secret && !tasksOn())))
  }

  // ---------------------------------------------------------------- activity
  function rowHtml(tr, nw) {
    const o = tr.own, side = tr.buy ? 'lvc-buy' : 'lvc-sell', w = Math.max(6, Math.min(100, (Math.log10(1 + tr.sol * 10) / Math.log10(1 + (S.maxSol || 1) * 10)) * 100))
    const blk = S.launchSlot != null && tr.slot - S.launchSlot <= 1 && tr.slot >= S.launchSlot ? tr.slot - S.launchSlot : null
    const snipe = !o && tr.buy && blk != null
    const who = o ? `<span class="lvc-chip" title="${esc(o.addr)}">${esc(o.name)}</span>` : `<span title="${esc(tr.user)}">${esc(tr.user.slice(0, 4))}</span>${snipe ? `<span class="lvc-fl">B${blk}</span>` : ''}`
    return `<div class="lv-r ${side}${o ? ' lvc-own' : ' lvc-out'}${snipe ? ' lvc-snipe' : ''}${nw ? ' lvc-nw' : ''}" data-id="${esc(tr.id)}">${ageCell(tr.t)}<span class="lvc-sd ${tr.buy ? 'lvc-up' : 'lvc-dn'}">${tr.buy ? 'BUY' : 'SELL'}</span><span class="lvc-am"><i style="width:${w}%"></i><span>${(() => { const tu = totU(), qu = qUsd(); return tu === 'usd' && qu ? fUsd(tr.sol * qu) + `<em class="lvc-usd">${fA(tr.sol)} ${esc(DSYM())}</em>` : tu === 'pair' ? fA0(tr.sol) + (qu ? `<em class="lvc-usd">${fUsd(tr.sol * qu)}</em>` : '') : fA(tr.sol) + (qu ? `<em class="lvc-usd">${fUsd(tr.sol * qu)}</em>` : '') })()}</span></span><span class="lvc-mc">${tr.mc ? mcThen(tr) : '–'}</span><span class="lvc-who">${who}</span><a href="https://solscan.io/tx/${esc(tr.sig)}" target="_blank" rel="noopener" title="Open the transaction">↗</a></div>`
  }
  const passes = (tr) => S.filter === 'all' || (S.filter === 'own' ? !!tr.own : !tr.own)
  function paintRows(full, added) {
    const box = P?.querySelector('#lvRows'); if (!box || !S) return
    if (S.view) return rowsView(box)
    const n = S.trades.size; P.querySelector('#lvAct').textContent = n ? `${n} trade${n === 1 ? '' : 's'}${S.feedErr > 2 ? ' · retrying' : ''}` : S.feedErr > 2 ? 'retrying' : ''
    if (full || !added) { const list = S.order.filter(passes).slice(0, 200); box.innerHTML = list.map((t) => rowHtml(t)).join('') + (list.length ? `<div class="lv-end">${S.src.first ? '' : S.launchSlot != null ? 'Start of the coin' : 'Older trades are not loaded'}</div>` : `<div class="lv-end">${S.polls ? 'No trades yet' : 'Loading trades…'}</div>`); ages(); return }
    // new trades only: added newest last, so each goes on top
    if (box.querySelector('.lv-end') && !box.querySelector('.lv-r')) box.innerHTML = '<div class="lv-end">Start of the coin</div>'
    for (const tr of added) if (passes(tr)) box.insertAdjacentHTML('afterbegin', rowHtml(tr, true))
    const rows = box.querySelectorAll('.lv-r'); for (let i = 200; i < rows.length; i++) rows[i].remove()
    ages()
  }
  // How a trade becomes a point on the chart. A Meteora trade is kept in the pair's own token and the chart is drawn in SOL or USD, so it
  // needs the pair's rate and SOL's price AT THAT MOMENT: today's would move an old coin's candles away from Jupiter's. The rates are read
  // once per coin (rates()); a trade newer than them takes the live ones. Nothing is drawn before a rate is known (2026-12-29: after a
  // refresh, saved trades of a RUSH pair were drawn as if RUSH were SOL, next to the chain's at the right price).
  const WS = 'So11111111111111111111111111111111111111112'
  const qRate = (s, t) => (s.venue !== 'met' || s.qsol ? 1 : s.rt?.q?.(t) || (s.tickRate > 0 ? 1 / s.tickRate : 0))   // the pair's token in SOL
  const toTick = (s, tr) => {
    if (!tr.mc) return null; const m = s.venue === 'met', r = qRate(s, tr.t); if (!(r > 0) || (m && !s.supplyRaw)) return null
    const n = m ? sup() / 10 ** bdec() : 1e9, k = { id: tr.id, t: tr.t, pn: (tr.mc * r) / n, p0n: !m && tr.mc0 != null ? tr.mc0 / n : null, vn: tr.sol * r, sig: tr.sig, o: tr.slot }, u = s.rt?.sol?.(tr.t)
    if (u > 0) { k.pu = k.pn * u; k.vu = k.vn * u; if (k.p0n != null) k.p0u = k.p0n * u }
    return k
  }
  const mcThen = (tr) => { const u = S.rt?.sol?.(tr.t), k = u > 0 ? qRate(S, tr.t) * u : 0; return k > 0 ? fUsd(tr.mc * k) : fMc(tr.mc) }   // the trade list says what the chart says
  function retick(s) { if (S !== s) return; const all = [...s.trades.values()].map((x) => toTick(s, x)).filter(Boolean); if (all.length) s.ch.feed?.addTicks(all); s.ch.keyM = s.ch.keyL = ''; s.dirty.chart = true }
  function metRate(s) {
    const v = s.qsol ? 1 : s.perSol; if (!(v > 0) || !s.supplyRaw || (s.tickRate && Math.abs(v / s.tickRate - 1) < 0.005)) return
    s.tickRate = v; retick(s)
  }
  async function rates(s) {
    if (S !== s || s.view || s.rtBusy || Date.now() < (s.rtNext || 0) || !window.DzzChart?.data.series) return; s.rtNext = Date.now() + 1500
    const q = s.venue === 'met' && s.qsol === false ? s.src?.coin?.qmint : null; if (s.venue === 'met' && s.qsol == null) return
    let from = s.ch.feed?.state.born || Infinity; for (const x of s.trades.values()) if (x.t < from) from = x.t
    if (!(Date.now() - from > 20 * 60000) || (s.rt && from >= s.rt.from)) return   // a coin minutes old: the live rates are its rates
    s.rtBusy = true
    try {
      const [sol, qs] = await Promise.all([DzzChart.data.series(WS, 'usd', from), q ? DzzChart.data.series(q, 'native', from) : null])
      if (S !== s || !sol || (q && !qs)) throw new Error('no rates'); s.rt = { from, sol, q: qs }
      if (q && !(s.perSol > 0) && qs.last > 0) { s.perSol = 1 / qs.last; s.tickRate ||= s.perSol }
      retick(s); paintRows(true)
    } catch { s.rtNext = Date.now() + 5000 } finally { s.rtBusy = false }
  }
  function addTrades(list, old) {   // old: from the backfill (holdings already count them)
    const added = [], ticks = []
    for (const tr of list) {
      if (S.trades.has(tr.id)) continue
      if (met()) { const src = tr.src || 'rpc', had = S.sigSrc.get(tr.sig); if (had && had !== src) continue; S.sigSrc.set(tr.sig, src) }   // the chain and Jupiter: each trade once
      const o = ownOf(tr); tr.own = o ? { addr: o.addr, name: o.name } : null
      S.trades.set(tr.id, tr); added.push(tr)
      if (o) { S.track.add(o.addr); if (!old && S.hold[o.addr] != null) S.hold[o.addr] = BigInt(Math.max(0, Number(S.hold[o.addr]) + (tr.buy ? tr.tok : -tr.tok))); S.due.hold = Math.min(S.due.hold, Date.now() + 2500) }
      if (tr.mc0 == null && tr.vS && tr.vT) { const s0 = tr.buy ? tr.vS - tr.sol : tr.vS + tr.sol, t0 = tr.buy ? tr.vT + tr.tok : tr.vT - tr.tok; tr.mc0 = t0 > 0 && s0 > 0 ? (s0 * SUPPLY) / t0 : null }
      if (tr.mc) { S.pts.push({ t: tr.t, mc: tr.mc, mc0: tr.mc0, slot: tr.slot })
        const k = toTick(S, tr); if (k) ticks.push(k) }
      S.maxSol = Math.max(S.maxSol || 0, tr.sol)
    }
    if (ticks.length) S.ch.feed?.addTicks(ticks)
    if (!added.length) return
    added.sort((a, b) => a.slot - b.slot || a.t - b.t)
    const newest = added[added.length - 1]
    // the newest trade carries the curve right after it
    if (!old && newest.mc && (!S.curveAt || newest.slot >= (S.curveSlot || 0))) { S.curve = { ...(S.curve || {}), mcSol: newest.mc, vS: newest.vS, vT: newest.vT, tokensLeft: newest.realTok ?? S.curve?.tokensLeft, realSol: newest.realSol ?? S.curve?.realSol }; if (met() && newest.realSol != null && S.threshold && !S.curve.migrated) S.curve.progress = Math.min(100, (newest.realSol / S.threshold) * 100); S.curveSlot = newest.slot; S.curveAt = Date.now() }
    S.lastTrade = Math.max(S.lastTrade, newest.t)
    const top = S.order[0]
    S.order = [...S.trades.values()].sort((a, b) => b.slot - a.slot || b.t - a.t || (a.id < b.id ? 1 : -1))
    S.pts.sort((a, b) => a.t - b.t || a.slot - b.slot)
    const late = top && added[0].slot < top.slot
    paintRows(late, late ? null : added)
    S.dirty.head = S.dirty.chart = S.dirty.wal = true
  }

  // ---------------------------------------------------------------- wallets
  // which part each wallet plays: the dev, a first-block (bundle) wallet, the Sniper task's group, the Buy task's group
  function roleAddrs() { const G = window.DzzWalletGroups, g = S?.groups || {}; return [...(g.snipe && G ? G.inGroup(g.snipe) : []), ...(g.buy && G ? G.inGroup(g.buy) : [])] }
  function roleOf(a) {
    if (S.dev?.addr === a) return { sec: 'Dev', tag: 'DEV', c: '' }
    if (S.launchAddrs.has(a)) return { sec: 'Bundle', tag: 'BUNDLE', c: 'bd' }
    const G = window.DzzWalletGroups, g = S.groups || {}
    if (g.snipe && G?.inGroup(g.snipe).includes(a)) return { sec: 'Sniper · ' + g.snipe, tag: 'SNIPER', c: 'sn' }
    if (g.buy && G?.inGroup(g.buy).includes(a)) return { sec: 'Buyer · ' + g.buy, tag: 'BUYER', c: 'by' }
    return null
  }
  function walletRows() {
    const rows = [], seen = new Set(), add = (sec, a, role) => { if (seen.has(a)) return; const o = S.own.get(a); if (!o) return; seen.add(a); rows.push({ sec, o, role }) }
    const ranked = [...new Set([...(S.dev?.addr ? [S.dev.addr] : []), ...S.launchAddrs, ...roleAddrs()])].map((a) => [a, roleOf(a)]).filter(([, r]) => r)
    const rank = (r) => ({ DEV: 0, BUNDLE: 1, SNIPER: 2, BUYER: 3 })[r.tag]
    ranked.sort((x, y) => rank(x[1]) - rank(y[1]))
    for (const [a, r] of ranked) add(r.sec, a, r)
    const others = [...S.own.keys()].filter((a) => !seen.has(a))
    for (const a of others) if ((S.hold[a] || 0n) > 0n || [...S.trades.values()].some((t) => t.own?.addr === a)) add('Your other wallets', a)
    const rest = others.filter((a) => !seen.has(a) && S.own.get(a).secret)
    if (S.showAll) for (const a of rest.sort((x, y) => (S.bal[y] || 0) - (S.bal[x] || 0))) add('Your other wallets', a)
    return { rows, rest: rest.filter((a) => !seen.has(a)).length }
  }
  function paintWallets(force) {
    if (!S || !P || S.view || (!force && !S.dirty.wal)) return; S.dirty.wal = false
    const tb = P.querySelector('#lvWb'), { rows, rest } = walletRows(), C = cfg()
    const keyNow = rows.map((r) => r.sec + r.o.addr).join('|') + '#' + C.buys.join(',') + C.sells.join(',')
    if (tb.dataset.k !== keyNow) {
      tb.dataset.k = keyNow; let sec = ''
      tb.innerHTML = rows.map(({ sec: s, o, role }) => {
        const head = s !== sec ? ((sec = s), `<tr class="lvc-sec"><td colspan="7">${esc(s)}${s !== 'Dev' ? `<button type="button" class="lv-btn lvc-ghost" data-act="sellsec" data-sec="${esc(s)}">Sell all</button>` : `<button type="button" class="lv-btn lvc-ghost" data-act="dev100">Sell 100%</button>`}</td></tr>`) : ''
        return head + `<tr data-a="${esc(o.addr)}" class="${o.secret ? '' : 'lvc-ro'}"><td><span class="lvc-wn"><span title="${esc(o.addr)}">${esc(o.name)}</span>${role ? `<em class="lvc-${role.c}">${role.tag}</em>` : ''}</span></td><td class="lvc-r" data-c="sol"></td><td class="lvc-r" data-c="tok"></td><td class="lvc-r lvc-hide-s" data-c="pct"></td><td class="lvc-r" data-c="val"></td>
          <td><span class="lvc-q">${C.buys.map((v) => `<button type="button" class="lv-q lvc-b" data-act="buy" data-v="${v}">${v}</button>`).join('')}</span></td>
          <td><span class="lvc-q">${C.sells.map((v) => `<button type="button" class="lv-q lvc-s" data-act="sell" data-v="${v}" title="Sell ${v}%">${v}</button>`).join('')}</span></td></tr>`
      }).join('') || `<tr><td colspan="7" style="color:#676e70;font-family:var(--ui);padding:12px 14px">None of your wallets hold this coin yet. Show your wallets below to buy from one.</td></tr>`
    }
    let tot = 0
    for (const tr of tb.querySelectorAll('tr[data-a]')) {
      const a = tr.dataset.a, o = S.own.get(a), h = S.hold[a], v = h != null ? sellValue(Number(h)) : null; tot += v || 0
      const set = (c, t) => { const td = tr.querySelector(`[data-c="${c}"]`); if (td && td.textContent !== t) td.textContent = t }
      set('sol', S.bal[a] != null ? fSol(S.bal[a]) : '–'); set('tok', h != null ? fTok(h) : '–'); set('pct', h != null ? ((Number(h) / sup()) * 100).toFixed(2) + '%' : '–'); const vh = v != null ? (v ? amt(v) : '0') : '–', vt = tr.querySelector('[data-c="val"]'); if (vt && vt._h !== vh) { vt.innerHTML = vh; vt._h = vh }
      tr.classList.toggle('lvc-busy', S.busy.has(a)); tr.title = o?.secret ? '' : o?.phantom ? 'Your Phantom wallet: trade it in Phantom' : 'No key for this wallet in this browser'
    }
    const ws = rows.length ? `${rows.length} wallet${rows.length === 1 ? '' : 's'} · ${amt(tot)}` : '', we = P.querySelector('#lvWsum'); if (we._h !== ws) { we.innerHTML = ws; we._h = ws }
    P.querySelector('#lvMore').innerHTML = S.showAll ? `<button type="button" data-act="less">Show only wallets on this coin</button>` : rest ? `<button type="button" data-act="more">+ Show ${rest} more of your wallets to buy from</button>` : ''
  }

  // ---------------------------------------------------------------- chart: DzzChart (TradingView Lightweight Charts) on the coin's feed
  // The feed (assets/dzzchart.js) builds fixed-time candles from every trade it knows: this page's own trades from the chain (the
  // live feed plus a backfill to the coin's creation) and GeckoTerminal for older history and for coins on other chains.
  function mountChart() {
    const s = S, el = q('lvChart'), em = q('lvEm')
    if (!window.DzzChart) { em.textContent = 'The chart did not load'; return }
    DzzChart.load().then(() => {
      if (S !== s || !P || !P.contains(el)) return
      try { s.ch.api?.destroy() } catch {}
      s.ch.api = DzzChart.create(el, {}); em.hidden = true; s.ch.keyM = s.ch.keyL = s.ch.keyT = ''
      attach(); s.dirty.chart = true; draw()
    }).catch(() => { if (S === s) em.textContent = 'The chart did not load. Check the connection, then open the coin again.' })
  }
  // (re)connect the chart to the feed: a new timeframe resets the view, MC / price and USD / SOL keep it
  function attach(keepView) {
    const c = S?.ch; if (!c?.api || !c.feed) return
    const F = DzzChart.fmt; c.api.setFormat(F, (v) => (c.cur === 'usd' ? '$' : '') + F(v))
    c.api.attach(c.feed, c.unit + ':' + c.cur, DzzChart.resOf(c.tf), { keepView })
    c.keyT = c.keyL = c.keyM = ''; S.dirty.chart = true
  }
  function paintTools() {
    if (!P || !S) return; const c = S.ch, st = c.feed?.state
    P.querySelectorAll('#lvTf [data-tf]').forEach((b) => b.classList.toggle('lvc-on', +b.dataset.tf === c.tf))
    P.querySelectorAll('#lvUnit [data-unit]').forEach((b) => b.classList.toggle('lvc-on', b.dataset.unit === c.unit))
    const nb = P.querySelector('#lvCur [data-cur=native]'); if (nb) { nb.textContent = met() ? 'SOL' : st?.qsym || 'SOL'; nb.style.display = st?.stable ? 'none' : '' }
    P.querySelectorAll('#lvCur [data-cur]').forEach((b) => b.classList.toggle('lvc-on', b.dataset.cur === c.cur))
  }
  // a toolbar click: timeframe, MCap / Price, USD / quote coin (remembered in dzz-chart)
  function setChart(o) {
    const s = S, c = s.ch; let tfNew = false, other = false
    if (o.tf && o.tf !== c.tf) { c.tf = o.tf; c.tfAuto = false; tfNew = true }
    if (o.unit && o.unit !== c.unit) { c.unit = o.unit; other = true }
    if (o.cur && o.cur !== c.cur && !(c.feed?.state.stable && o.cur === 'native')) { c.cur = o.cur; other = true }
    lsSet(CHK, { ...lsGet(CHK, {}), unit: c.unit, cur: c.cur, ...(o.tf ? { tf: c.tf } : {}) })
    paintTools(); if (tfNew || other) attach(!tfNew); draw()
  }
  function chartAct(a) {
    const c = S?.ch; if (!c?.api) return
    if (a === 'reset') c.api.reset()
    else if (a === 'shot') c.api.screenshot(`${S.sym || short(S.mint)}-${tfLabel(c.tf)}-${c.unit}`)
    else if (a === 'full') { const box = q('lvCbox'); if (document.fullscreenElement) document.exitFullscreen?.(); else box?.requestFullscreen?.().catch(() => {}) }
  }
  function draw() {
    if (!S || !P || !S.dirty.chart) return; const c = S.ch; if (!c.api) return
    S.dirty.chart = false
    const st = c.feed?.state || {}
    const kt = [S.sym, c.unit, c.tf, c.cur, st.qsym].join('|')
    if (kt !== c.keyT) { c.keyT = kt; c.api.setTitle(`${S.sym ? '$' + S.sym : short(S.mint)} · ${c.unit === 'mc' ? 'Market cap' : 'Price'}`, `${tfLabel(c.tf)} · ${c.cur === 'usd' ? 'USD' : met() ? 'SOL' : st.qsym || 'SOL'}`) }
    c.api.setNote(st.cover ? (st.cover.complete ? 'Every trade from the chain' : 'Every trade from the chain since ' + clock(st.cover.from)) : st.jup === 'ok' ? 'Jupiter' + (!S.view && streamUp() ? ' + dzz stream' : '') : c.tf < 60 && st.gtOnce ? 'Seconds from the last 300 trades' + (S.view ? '' : ', then live') : '')
    if (S.view) return
    const T = totals(), acc = (getComputedStyle(P).getPropertyValue('--acc') || '').trim() || '#5b6cf9'
    const supT = met() ? sup() / 10 ** bdec() : 1e9
    // market cap in the pair's token at a moment -> what the chart shows, with that moment's rates, so marks sit on their candles
    const at = (t, usdNow = c.cur === 'usd') => qRate(S, t) * (usdNow ? S.rt?.sol?.(t) || usd() || 0 : 1), cv = (mc, k) => (mc && k > 0 ? (mc * k) / (c.unit === 'mc' ? 1 : supT) : null)
    const avgAt = (buy) => { let a = 0, n = 0; for (const x of S.trades.values()) if (x.own && !!x.buy === buy && x.sol > 0) { a += x.sol * at(x.t); n += x.sol } return n ? a / n : at(Date.now()) }
    // your trades as Axiom's bubbles (DzzChart.setBubbles): the dev's as the round dev badge, every other wallet of yours as the "M",
    // each at the market cap / price it filled at; hover = who, side, amount, MC, time
    const bubs = []
    for (const tr of S.trades.values()) if (tr.own) {
      const dev = !!S.dev?.addr && tr.own.addr === S.dev.addr, d = new Date(tr.t), F = DzzChart.fmt
      bubs.push({ time: Math.floor(tr.t / 1000), value: cv(tr.mc, at(tr.t)) ?? undefined, kind: dev ? 'dev' : 'mine', side: tr.buy ? 'buy' : 'sell', letter: 'M',
        tip: { title: `${dev ? 'Dev' : tr.own.name || 'You'} ${tr.buy ? 'bought' : 'sold'}`, lines: [`${amtT(tr.sol)}${tr.fee ? ' · fees ' + amtT(tr.fee) : ''}`, tr.mc && at(tr.t, false) > 0 ? 'MC ' + (at(tr.t, true) > 0 ? '$' + F(tr.mc * at(tr.t, true)) : F(tr.mc * at(tr.t, false)) + ' SOL') : '', `${d.toLocaleTimeString([], { hour12: false })} · ${short(tr.own.addr)}`].filter(Boolean) } })
    }
    const km = bubs.map((m) => m.time + m.kind + m.side + (m.value || 0).toPrecision(5)).join(',')
    if (km !== c.keyM) { c.keyM = km; c.api.setMarkers([]); if (c.api.setBubbles) c.api.setBubbles(bubs); else c.api.setMarkers(bubs.map((b) => ({ time: b.time, kind: (b.kind === 'dev' ? 'dev' : '') + b.side }))); ownSave(S) }
    const lines = [{ price: cv(T.avgBuy, avgAt(true)), title: 'Avg buy', color: acc }, { price: cv(T.avgSell, avgAt(false)), title: 'Avg sell', color: DzzChart.DN }].filter((l) => l.price > 0)
    const kl = lines.map((l) => l.title + l.price.toPrecision(6)).join(',')
    if (kl !== c.keyL) { c.keyL = kl; c.api.setLines(lines) }
  }

  // ---------------------------------------------------------------- your fills on this coin, however old
  // Every wallet of yours (the launch's dev, its first-block / bundle and task wallets, every dzz wallet, the connected one): Jupiter
  // lists each one's trades on this coin (datapi.jup.ag/v1/txs/<mint>?traderAddress=, 4 wallets at a time, a quiet wallet asked again
  // after 2 minutes); the transactions not yet on the page are read from the chain (public RPC first) and go through the same parser
  // as the live feed, so each fill comes with its exact SOL and fees. That is what the average buy / sell lines and PnL are made of:
  // avg buy = SOL spent incl. fees / tokens bought, avg sell = SOL received after fees / tokens sold. Kept per coin in localStorage
  // ('dzz-live-own:<mint>') so the lines are back at once after a reload, then recomputed.
  const OWNK = 'dzz-live-own:'
  function ownSave(s) { try { const own = [...s.trades.values()].filter((t) => t.own).slice(-600).map(({ own, ...t }) => t); if (own.length) localStorage.setItem(OWNK + s.mint, JSON.stringify(own)); else localStorage.removeItem(OWNK + s.mint) } catch {} }
  function ownRestore(s) { try { const l = JSON.parse(localStorage.getItem(OWNK + s.mint) || '[]'); if (Array.isArray(l) && l.length) { addTrades(l, true); s.dirty.chart = s.dirty.head = s.dirty.wal = true } } catch {} }
  async function ownHistory(s) {
    if (s.view || s.ownBusy || S !== s) return; s.ownBusy = true
    try {
      const wallets = [...new Set([...s.own.keys(), ...s.launchAddrs])], sigs = new Map(); let i = 0
      s.ownQuiet ||= new Map()
      const one = async () => { while (i < wallets.length && S === s) { const w = wallets[i++]; const q = s.ownQuiet.get(w); if (q && Date.now() - q < 120000) continue
        try { const r = await fetch(`https://datapi.jup.ag/v1/txs/${s.mint}?limit=100&traderAddress=${w}`, { signal: AbortSignal.timeout(8000) }); const j = await r.json(); const tx = (j?.txs || []).filter((x) => x.traderAddress === w)
          if (tx.length) { s.ownQuiet.delete(w); for (const x of tx) sigs.set(x.txHash, 1) } else s.ownQuiet.set(w, Date.now()) } catch {} } }
      await Promise.all([one(), one(), one(), one()])
      const have = new Set([...s.trades.values()].map((t) => t.sig)), want = [...sigs.keys()].filter((g) => !have.has(g))
      const opt = { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }, parse = s.venue === 'met' ? parseMetTx : parseTx
      for (let k = 0; k < want.length && S === s; k += 50) {
        const part = want.slice(k, k + 50); let txs = []; try { txs = await rpcMany(part.map((g) => ['getTransaction', [g, opt]])) } catch { break }
        const tr = []; part.forEach((g, n) => { const t = txs[n]; if (t) tr.push(...parse(t, { signature: g, slot: t.slot, blockTime: t.blockTime, err: null }, s.mint, s.src)) })
        if (tr.length && S === s) { addTrades(tr, true); s.dirty.chart = s.dirty.head = s.dirty.wal = true; paintRows(true) }
      }
      if (S === s) ownSave(s)
    } finally { s.ownBusy = false }
  }

  // ---------------------------------------------------------------- the coin's history from the chain (pump.fun coins)
  // Every signature on the mint, newest first, 1000 a page, back to the coin's creation or 1500 transactions (300 when the RPC
  // takes no batches); each transaction's pump.fun TradeEvent is a trade: the candles are exact from the first trade. Older than
  // that, GeckoTerminal's candles fill in. Tests replace DzzLive.source.history.
  source.history = async function (s, add) {
    const isMet = s.venue === 'met', at = (isMet && s.src.addr) || s.mint, parse = isMet ? parseMetTx : parseTx
    const cap = () => (isMet ? (batchOk ? 600 : 150) : batchOk ? 1500 : 300), opt = { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }
    let before, done = false, got = 0, oldest = null, gap = null   // gap: the newest transaction that could not be read
    while (got < cap() && S === s && !gap) {
      const opts = { limit: 1000, commitment: 'confirmed' }; if (before) opts.before = before
      const sigs = (await rpc('getSignaturesForAddress', [at, opts])) || []
      if (!sigs.length) { done = got > 0; break }
      before = sigs[sigs.length - 1].signature
      const have = new Set([...s.trades.values()].map((t) => t.sig))
      const take = sigs.slice(0, cap() - got), want = take.filter((x) => !x.err && !have.has(x.signature))
      for (let i = 0; i < want.length && S === s; i += 100) {
        const part = want.slice(i, i + 100), txs = await rpcMany(part.map((x) => ['getTransaction', [x.signature, opt]]))
        if (txs.filter((t) => !t).length <= 10) for (let k = 0; k < part.length; k++) if (!txs[k]) { await new Promise((r) => setTimeout(r, 300)); try { txs[k] = await rpc('getTransaction', [part[k].signature, opt]) } catch {} }   // one more try each
        const tr = []; part.forEach((x, k) => { if (txs[k]) tr.push(...parse(txs[k], x, s.mint, s.src)); else gap ||= x }); if (tr.length) add(tr)
        if (gap) break
      }
      got += take.length; oldest = take[take.length - 1]
      if (take.length < sigs.length) break
      if (sigs.length < 1000) { done = true; break }
    }
    // the candles are exact only where every transaction was read: from just after a gap, else from the oldest one read
    if (gap) return { from: gap.blockTime ? gap.blockTime * 1000 + 1000 : null, complete: false }
    return { from: oldest?.blockTime ? oldest.blockTime * 1000 : null, complete: done, firstSlot: done ? oldest?.slot : null }
  }
  async function backfill(s) {
    try {
      const r = await (window.DzzLive?.source || source).history(s, (tr) => { if (S === s) addTrades(tr, true) })
      if (S !== s || !r?.from) return
      // Meteora: once every trade since the coin was created is read from the chain (a fresh launch), the candles come from those
      // exact trades, live every poll, not from Jupiter's candles (late and coarse on a minutes-old coin: 2026-12-23 "the chart is so
      // delayed when i launch ... not accurate"). A long history still takes Jupiter's candles for what is older.
      if (s.venue !== 'met' || r.complete || s.ch.feed?.state.jup === 'none') s.ch.feed?.setCover({ from: r.from, complete: r.complete })
      if (r.firstSlot != null && s.launchSlot == null) { s.launchSlot = r.firstSlot; persist() }
      paintRows(true)
    } catch {} finally { if (S === s) s.bf = 'done' }
  }

  // ---------------------------------------------------------------- view only: the top and the trades
  const usdF = (v) => (v == null || !isFinite(v) || !window.DzzChart ? '–' : (v < 0 ? '-$' : '$') + (Math.abs(v) < 1000 ? Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : 2) : DzzChart.fmt(Math.abs(v))))
  function headView() {
    const s = S, c = s.ch, st = c.feed?.state || {}, p = st.pair || {}, j = st.jt, D = window.DzzChart?.data, ex = D?.explorer(s.chain) || {}, F = window.DzzChart?.fmt || String
    // Solana: Jupiter's figures (they cover coins DexScreener has not listed yet); other chains: DexScreener's
    const j24 = j?.stats24h, qu = c.feed?.usd() || 0
    const mc = j ? j.mcap ?? null : +p.marketCap || +p.fdv || null, fdv = j ? j.fdv : +p.fdv, pu = j ? j.usdPrice : +p.priceUsd, pn = j ? (qu && j.usdPrice ? j.usdPrice / qu : +p.priceNative) : +p.priceNative
    const chg = j ? j24?.priceChange : p.priceChange?.h24, liq = j ? j.liquidity : p.liquidity?.usd, vol = j ? (j24 ? (j24.buyVolume || 0) + (j24.sellVolume || 0) : null) : p.volume?.h24
    const ntx = j ? (j24 ? (j24.numBuys || 0) + (j24.numSells || 0) : 0) : p.txns?.h24 ? p.txns.h24.buys + p.txns.h24.sells : 0, holders = j?.holderCount
    const venue = j?.launchpad === 'met-dbc' ? (j.graduatedPool ? 'Meteora' : 'Meteora DBC') : j?.launchpad === 'pump.fun' ? (j.graduatedPool ? 'PumpSwap' : 'pump.fun') : p.dexId ? dexName(p) : j?.launchpad || ''
    const sym = s.sym ? '$' + s.sym : short(s.mint)
    const dsu = p.url || `https://dexscreener.com/${s.chain}/${s.mint}`
    const top = q('lvTop'), html = `<div class="lv-id"><span class="lv-pic">${picHtml(s)}</span>
        <div class="lv-nm"><div class="lvc-t"><strong>${esc(s.name || sym)}</strong>${s.sym ? '<span>' + esc(sym) + '</span>' : ''}<span class="lv-badge">${esc(D?.chainName(s.chain) || s.chain)}${venue ? ' · ' + esc(venue) : ''}</span></div>
          <div class="lv-ca">${esc(short(s.mint))}<button type="button" data-act="copy">Copy</button><button type="button" data-act="check" title="Mint / freeze authority, top holders, dev, bundled at launch">Check</button><a href="${esc(dsu)}" target="_blank" rel="noopener">DexScreener ↗</a>${ex.token && ex.name !== 'DexScreener' ? `<a href="${esc(ex.token(s.mint))}" target="_blank" rel="noopener">${esc(ex.name)} ↗</a>` : ''}</div></div></div>
      <div class="lv-st">
        <div><span class="lvc-lb">Market cap</span><b>${usdF(mc)}</b><small>${fdv && mc && Math.abs(fdv - mc) > fdv * 0.01 ? 'FDV ' + usdF(+fdv) : '&nbsp;'}</small></div>
        <div><span class="lvc-lb">Price</span><b>${pu > 0 ? '$' + esc(F(pu)) : '–'}</b><small>${pn > 0 && !st.stable ? esc(F(pn)) + ' ' + esc(st.qsym) : '&nbsp;'}</small></div>
        <div><span class="lvc-lb">Liquidity</span><b>${usdF(liq)}</b><small>&nbsp;</small></div>
        ${holders != null ? `<div><span class="lvc-lb">Holders</span><b>${Number(holders).toLocaleString()}</b><small>&nbsp;</small></div>` : ''}
        <div><span class="lvc-lb">24h volume</span><b>${usdF(vol)}</b><small>${ntx ? ntx.toLocaleString() + ' trades' : '&nbsp;'}</small></div>
        <div><span class="lvc-lb">24h change</span><b class="${chg > 0 ? 'lvc-up' : chg < 0 ? 'lvc-dn' : ''}">${chg == null ? '–' : (chg > 0 ? '+' : '') + (+chg).toFixed(2) + '%'}</b><small>&nbsp;</small></div>
      </div>
      <button type="button" class="lv-x" data-act="close" title="Close the live view">×</button>`
    if (top._h !== html) { top.innerHTML = html; top._h = html }
    const last = st.lastTrade, ago = last ? Math.max(0, Math.round((Date.now() - last) / 1000)) : null
    const stat = `<span class="lv-live${st.pxAt ? '' : ' lvc-off'}"><i></i>${st.pxAt ? (ago != null ? 'Live · last trade ' + (ago < 60 ? ago + 's' : ago < 3600 ? Math.round(ago / 60) + 'm' : Math.round(ago / 3600) + 'h') + ' ago' : 'Live') : 'Loading…'}</span>`
    const se = q('lvStat'); if (se._h !== stat) { se.innerHTML = stat; se._h = stat }
  }
  function rowsView(box) {
    const st = S.ch.feed?.state || {}, L = st.trades || [], ex = window.DzzChart?.data.explorer(S.chain) || {}, max = L.reduce((a, t) => Math.max(a, t.vu || 0), 0)
    P.querySelector('#lvAct').textContent = L.length ? `${L.length} trade${L.length === 1 ? '' : 's'}` : ''
    const row = (t) => {
      const w = Math.max(6, Math.min(100, (Math.log10(1 + (t.vu || 0)) / Math.log10(1 + (max || 1))) * 100))
      const who = t.wallet ? (ex.addr ? `<a class="lvc-who" href="${esc(ex.addr(t.wallet))}" target="_blank" rel="noopener" title="${esc(t.wallet)}">${esc(t.wallet.slice(0, 4) + '…' + t.wallet.slice(-4))}</a>` : `<span class="lvc-who" title="${esc(t.wallet)}">${esc(short(t.wallet))}</span>`) : '<span class="lvc-who">–</span>'
      return `<div class="lv-r ${t.buy ? 'lvc-buy' : 'lvc-sell'} lvc-out">${ageCell(t.t)}<span class="lvc-sd ${t.buy ? 'lvc-up' : 'lvc-dn'}">${t.buy ? 'BUY' : 'SELL'}</span><span class="lvc-am"><i style="width:${w}%"></i><span>${usdF(t.vu)}</span></span><span class="lvc-mc">${t.pu && st.supply ? usdF(t.pu * st.supply) : '–'}</span>${who}${ex.tx && t.sig ? `<a href="${esc(ex.tx(t.sig))}" target="_blank" rel="noopener" title="Open the transaction">↗</a>` : '<span></span>'}</div>`
    }
    const html = L.slice(0, 200).map(row).join('') + `<div class="lv-end">${st.gtTried ? (L.length ? 'Recent trades from ' + (st.tradesSrc || 'GeckoTerminal') : st.jup === 'ok' ? 'No trades yet' : 'No trades in the last 24 h') : 'Loading trades…'}</div>`
    if (box._h !== html) { box.innerHTML = html; box._h = html; ages() }
  }

  // ---------------------------------------------------------------- the loop: one timer, everything on its own rate
  async function loop() {
    const s = S; if (!s) return
    if (s.view) { if (!document.hidden) requestAnimationFrame(() => { if (S !== s) return; s.dirty.head = true; paintHead(); draw() }); return }
    const now = Date.now(), slow = document.hidden ? 3 : 1
    // the chain backfill only when Jupiter has nothing on this coin
    rates(s)
    if (!s.bf && s.polls && (s.venue === 'met' ? !!s.src.addr : s.ch.feed?.state.jup === 'none')) { s.bf = 'run'; backfill(s) }   // Meteora: always (your trades for PnL, everyone's for Others)
    if (now >= s.due.fees && !s.view) { s.due.fees = now + 20000; loadFees(s) }
    if (now >= s.due.own) { s.due.own = now + 10000; const m = ownMap(); if (m.size !== s.own.size) { s.own = m; for (const tr of s.trades.values()) { const o = ownOf(tr); tr.own = o ? { addr: o.addr, name: o.name } : null } s.dirty.wal = s.dirty.head = s.dirty.chart = true; paintRows(true) } else s.own = m }
    if (now >= (s.due.ownH || 0) && !s.ownBusy) { s.due.ownH = now + 20000 * slow; ownHistory(s) }
    if (now >= s.due.feed && !s.inflight.feed) { s.due.feed = now + (streamUp() && s.polls ? 15000 : fastUp() && s.polls ? 6000 : 2000 * slow); feed(s) }
    if (now >= s.due.curve && !s.inflight.curve) { s.due.curve = now + 6000 * slow; curve(s) }
    if (now >= s.due.hold && !s.inflight.hold) { s.due.hold = now + 12000 * slow; holdings(s) }
    if (now >= s.due.bal && !s.inflight.bal) { s.due.bal = now + 15000 * slow; balances(s) }
    sniper()
    if (!document.hidden) requestAnimationFrame(() => { if (S !== s) return; s.dirty.head = true; paintHead(); paintWallets(); draw() })
  }
  async function feed(s) {
    s.inflight.feed = true
    try { const r = await (window.DzzLive?.source || source).poll(s.src); if (S !== s) return; if (s.venue === 'met' && !s.src.addr) return; s.polls++; s.feedErr = 0; if (r?.launchSlot != null && s.launchSlot == null) { s.launchSlot = r.launchSlot; persist() } if (r?.trades?.length) addTrades(r.trades); else if (s.polls === 1) paintRows(true) }
    catch { if (S === s) { s.feedErr++; s.due.feed = Date.now() + Math.min(15000, 2000 * 2 ** s.feedErr); if (s.feedErr === 3) paintRows(true); if (s.venue === 'met' && s.feedErr >= 2) jupFeed(s) } }
    finally { s.inflight.feed = false }
  }
  // the Meteora engine: already loaded, through the trade router, else its script (one tag, the site's RPC gateway for reads)
  let metLoad = null
  function metLib() {
    if (window.MeteoraLaunch?.curveState) return Promise.resolve(window.MeteoraLaunch)
    if (window.DzzTrade?.loadMeteora) return DzzTrade.loadMeteora()
    return (metLoad ||= new Promise((ok, no) => {
      const fin = () => (window.MeteoraLaunch?.curveState ? ok(window.MeteoraLaunch) : (metLoad = null, no(new Error('the Meteora engine did not load'))))
      const have = [...document.scripts].find((x) => x.src && x.src.includes('/assets/meteora.js')); if (have) { if (window.MeteoraLaunch) return fin(); have.addEventListener('load', fin); return }
      globalThis.PUMP_LAUNCH_CONFIG = Object.assign(globalThis.PUMP_LAUNCH_CONFIG || {}, { rpc: location.origin + '/api/h/rpc' })
      const t = document.createElement('script'); t.src = (typeof METEORA_JS === 'string' && METEORA_JS) || '/assets/meteora.js'; t.onload = fin; t.onerror = () => { metLoad = null; no(new Error('the Meteora engine did not load')) }; document.head.append(t)
    }))
  }
  // Meteora's fallback trade feed: Jupiter's latest trades of the coin (amounts turned into the pair's unit)
  async function jupFeed(s) {
    if (s.jupBusy || !s.src.coin) return; s.jupBusy = true
    try {
      const j = await (await fetch('https://datapi.jup.ag/v1/txs/' + encodeURIComponent(s.mint) + '?limit=100')).json(); if (S !== s) return
      const k = s.src.coin, bd = 10 ** k.bdec, now = qUsd(), quAt = (x) => { const t = Date.parse(x.timestamp) || Date.now(), u = s.rt?.sol?.(t); return u > 0 ? qRate(s, t) * u || now : now }   // the pair's token in USD when the trade was made
      const list = (j?.txs || []).filter((x) => x.txHash && x.traderAddress).map((x) => ({ id: x.txHash + ':j', sig: x.txHash, slot: Math.floor(+x.actionId / 1e9) || 0, t: Date.parse(x.timestamp) || Date.now(), signer: x.traderAddress, user: x.traderAddress, buy: x.type === 'buy',
        sol: k.qsol ? +x.nativeVolume || 0 : quAt(x) ? (+x.usdVolume || 0) / quAt(x) : 0, fee: 0, tok: Math.round((+x.amount || 0) * bd), mc: x.usdPrice && quAt(x) ? (+x.usdPrice * (k.supplyRaw / bd)) / quAt(x) : null, src: 'jup' }))
      if (list.length) addTrades(list.reverse())
    } catch {} finally { s.jupBusy = false }
  }
  async function metCurve(s) {
    const M = await metLib().catch(() => null); if (!M?.curveState) return
    const c = await M.curveState(s.mint, s.pool ? { pool: s.pool } : {}); if (S !== s || !c) return
    Object.assign(s, { qsym: c.quoteSymbol, qsol: !!c.sol, qdec: c.quoteDecimals, bdec: c.baseDecimals, supplyRaw: c.supply, perSol: c.perSol || s.perSol, threshold: c.thresholdQuote, pool: c.pool, dammPool: c.dammPool })
    s.src.coin = { pool: c.migrated ? '' : c.pool, qmint: c.quoteMint, qdec: c.quoteDecimals, bdec: c.baseDecimals, supplyRaw: c.supply, qsol: !!c.sol }
    metRate(s)
    const addr = c.migrated && c.dammPool ? c.dammPool : c.pool; if (s.src.addr !== addr) { s.src.addr = addr; s.src.until = null; s.src.first = true; s.due.feed = 0 }
    if (!c.sol && (!s.qUsdAt || Date.now() - s.qUsdAt > 60000)) { s.qUsdAt = Date.now(); if (/^(USDC|USDT)$/i.test(c.quoteSymbol)) s.qUsd ||= 1; fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + c.quoteMint).then((r) => r.json()).then((j) => { const t = (j || []).find((x) => x.id === c.quoteMint); if (t?.usdPrice) s.qUsd = t.usdPrice; if (t?.icon) s.qicon = t.icon; s.dirty.head = s.dirty.chart = s.dirty.wal = true }).catch(() => {}) }
    const keep = s.curveAt && Date.now() - s.curveAt < 2500
    const nc = { mcSol: c.mcQuote, realSol: c.realQuote, complete: c.complete, migrated: c.migrated, progress: c.progress, feeBps: c.feeBps, tokensLeft: c.tokensLeft }
    s.curve = keep ? { ...nc, ...s.curve, complete: c.complete, migrated: c.migrated, feeBps: c.feeBps } : nc
    if (s.pool && !s.persisted) { s.persisted = true; persist() }
    s.dirty.head = s.dirty.chart = s.dirty.wal = true
  }
  async function curve(s) {
    if (s.venue === 'met') { if (s.inflight.curve) return; s.inflight.curve = true; try { await metCurve(s) } catch {} finally { s.inflight.curve = false } return }
    if (!window.PumpLaunch?.curveState) return; s.inflight.curve = true
    try {
      const c = await PumpLaunch.curveState(s.mint); if (S !== s || !c) return
      // a trade newer than this read already moved the curve: keep its figures
      const keep = s.curveAt && Date.now() - s.curveAt < 2500
      s.curve = keep ? { ...c, ...s.curve, complete: c.complete } : { ...c }
      if (!keep && c.mcSol && (!s.pts.length || Math.abs(c.mcSol - s.pts[s.pts.length - 1].mc) > 1e-9) && s.pts.length) s.pts.push({ t: Date.now(), mc: c.mcSol, slot: Infinity })
      s.dirty.head = s.dirty.chart = s.dirty.wal = true
    } catch {} finally { s.inflight.curve = false }
  }
  async function holdings(s) {
    if (!window.PumpLaunch?.holdings) return; s.inflight.hold = true
    try {
      // the first time on a coin, look at every wallet once: which of yours hold it
      const list = s.holdScanned ? [...s.track].filter((a) => s.own.has(a)) : [...s.own.keys()]
      const out = {}
      for (let i = 0; i < list.length; i += 8) Object.assign(out, await PumpLaunch.holdings(s.mint, list.slice(i, i + 8)))
      if (S !== s) return
      for (const [a, v] of Object.entries(out)) { s.hold[a] = BigInt(v || 0); if (s.hold[a] > 0n) s.track.add(a) }
      s.holdScanned = true; s.dirty.head = s.dirty.wal = true
    } catch {} finally { s.inflight.hold = false }
  }
  async function balances(s) {
    s.inflight.bal = true
    try {
      const addrs = [...s.own.keys()]
      for (let i = 0; i < addrs.length; i += 100) {
        const part = addrs.slice(i, i + 100), r = await rpc('getMultipleAccounts', [part, { encoding: 'base64', dataSlice: { offset: 0, length: 0 }, commitment: 'confirmed' }])
        if (S !== s) return; (r?.value || []).forEach((v, k) => (s.bal[part[k]] = v ? v.lamports / 1e9 : 0))
      }
      s.dirty.wal = true
    } catch {} finally { s.inflight.bal = false }
  }

  // ---------------------------------------------------------------- snipers in your first blocks
  function sniper() {
    const s = S; if (!s?.launch || s.alertDone || s.alertShown || s.launchSlot == null) return
    const end = s.launchSlot + 1, trades = [...s.trades.values()]
    // decide once the chain is past the first two blocks (a later trade seen), or 8 s after the launch was seen
    if (!trades.some((t) => t.slot > end) && Date.now() - s.at < 8000) return
    const hits = trades.filter((t) => !t.own && t.buy && t.slot >= s.launchSlot && t.slot <= end)
    if (!hits.length) { s.alertDone = true; persist(); return }
    s.alertShown = true
    const users = [...new Set(hits.map((t) => t.user))], solIn = hits.reduce((a, t) => a + t.sol, 0), only0 = hits.every((t) => t.slot === s.launchSlot)
    s.snipers = { users, sol: solIn }
    setTimeout(layout, 0)
    q('lvAlert').innerHTML = `<div class="lv-al"><span class="lvc-ic">!</span><div class="lvc-tx"><strong>Outside wallets in your first block${only0 ? '' : 's'}: <b>${users.length} · ${esc(amtT(solIn))}</b></strong><small>${users.slice(0, 4).map((u) => esc(u.slice(0, 4) + '…' + u.slice(-4))).join(', ')}${users.length > 4 ? ` and ${users.length - 4} more` : ''} bought ${only0 ? 'in block 0' : 'in the first two blocks'}, right behind your launch.</small></div>
      <div class="lvc-acts"><button type="button" class="lv-btn lvc-red" data-act="dump">Dump all</button><span class="lv-pct" id="lvCsPct"><button type="button" data-p="50">50%</button><button type="button" data-p="100" class="lvc-on">100%</button><button type="button" data-p="200">200%</button></span><button type="button" class="lv-btn" data-act="counter">Counter-sell</button><button type="button" class="lv-x" data-act="dismiss" title="Dismiss">×</button></div></div>`
  }

  // ---------------------------------------------------------------- trading from your wallets
  function toast(text, { sig, kind = 'pend', ttl } = {}) {
    let box = $('lvToasts'); if (!box) { box = document.createElement('div'); box.className = 'lv-ts'; box.id = 'lvToasts'; document.body.appendChild(box) }
    const el = document.createElement('div'); box.appendChild(el)
    while (box.children.length > 5) box.firstElementChild.remove()
    let t = 0
    const set = (tx, o = {}) => {
      el.className = 'lv-t lvc-' + (o.kind || kind); el.innerHTML = `<i></i><span>${esc(tx)}</span>${o.sig ? `<a href="https://solscan.io/tx/${esc(o.sig)}" target="_blank" rel="noopener">${esc(o.sig.slice(0, 10))}… ↗</a>` : ''}<button type="button" title="Close">×</button>`
      el.querySelector('button').onclick = bye; clearTimeout(t); t = setTimeout(bye, o.ttl || ((o.kind || kind) === 'pend' ? 60000 : 9000))
    }
    const bye = () => { clearTimeout(t); el.classList.add('lvc-bye'); setTimeout(() => el.remove(), 220) }
    set(text, { sig, kind, ttl }); return { set, bye }
  }
  const errText = (e) => String(e?.message || e || 'failed').replace(/\s+/g, ' ').slice(0, 110)
  // one buy or sell bundle; the toast goes Sending → sent (signature) → confirmed
  async function run(kind, list, label, addrs) {
    const s = S, Kind = kind === 'buy' ? 'Buy' : 'Sell'
    // pump.fun: PumpLaunch, exactly as before; Meteora: MeteoraLaunch (the DBC curve, Jupiter after graduation)
    const E = s.venue === 'met' ? await metLib().catch(() => null) : window.PumpLaunch
    if (!E?.[kind + 'Bundle']) return window.dzzToast?.('The launcher is still loading', true)
    addrs.forEach((a) => s.busy.add(a)); s.dirty.wal = true; paintWallets()
    const t = toast(`${label}: sending…`)
    try {
      const t0 = Date.now(); let seen = false
      const note = (k, sig) => { if (k === 'sent' && sig && !seen) t.set(`${Kind} sent`, { sig }); if (k === 'landed' && sig && !seen) { seen = true; t.set(`${Kind} landed in ${((Date.now() - t0) / 1000).toFixed(1)} s, confirming`, { sig }); if (S === s) s.due.feed = 0 } }
      const r = await E[kind + 'Bundle']({ mint: s.mint, wallets: list, ...speed(kind), ...(s.venue === 'met' && s.pool ? { pool: s.pool } : {}) }, note)
      const qs = QSYM(); r?.swapBack?.then?.((l) => { const n = (l || []).filter((x) => x.error).length; if (n) toast(`Sold, but swapping the ${qs} back to SOL failed for ${n} wallet(s): press Back to SOL`, { kind: 'err', ttl: 15000 }); if (S === s) s.due.bal = 0 })   // goes on behind the sale
      // per-wallet results: [{ ok, sig, error, sol }] (the kit throws only when nothing landed)
      const res = Array.isArray(r?.results) ? r.results : null, ok = res ? res.filter((x) => x?.ok) : null, bad = res ? res.filter((x) => x && !x.ok) : []
      const sig = ok?.[0]?.sig || r?.sigs?.[0]
      const soldSol = kind === 'sell' ? (r?.sold || []).reduce((a, x) => a + (x.sol || 0), 0) : 0
      if (kind === 'sell' && !r?.sigs?.length && !ok?.length) t.set('Nothing to sell in ' + (addrs.length === 1 ? s.own.get(addrs[0])?.name || 'that wallet' : 'those wallets'), { kind: 'err' })
      else if (bad.length) t.set(`${Kind}: ${ok.length} of ${res.length} wallets landed${bad[0]?.error ? ' · ' + errText(bad[0].error) : ''}`, { sig, kind: ok.length ? 'ok' : 'err', ttl: 15000 })
      else t.set(`${Kind} confirmed${res && res.length > 1 ? ` · ${res.length} wallets` : ''}${kind === 'sell' && soldSol ? ', ≈' + amtT(soldSol) : ''}`, { sig, kind: 'ok' })
      for (const a of addrs) s.track.add(a)
      if (S === s) { s.due.hold = Date.now() + 1200; s.due.bal = Date.now() + 1500; s.due.feed = 0 }
    } catch (e) {
      const n = Array.isArray(e?.results) ? e.results.length : 0
      t.set(`${Kind} failed${n > 1 ? ` (${n} wallets)` : ''}: ${errText(e?.results?.find((x) => x?.error)?.error || e)}`, { kind: 'err', sig: e?.sig })
    }
    finally { addrs.forEach((a) => s.busy.delete(a)); s.dirty.wal = true; if (S === s) paintWallets() }
  }
  function buy(addr, solAmt) {
    const o = S.own.get(addr); if (!o?.secret) return
    const have = S.bal[addr]
    // a Meteora coin paired with a token: the engine swaps the button's SOL into the pair token through Jupiter, then buys with
    // it, so the amount handed over is SOL (2026-12-23: handing over the ZEC figure made each wallet swap ~0.0008 SOL)
    if (met() && S.qsol === false) {
      if (have != null && have < solAmt + 0.004) return toast(`Not enough SOL in ${o.name}: ${fSol(have)} SOL (a buy of ${solAmt} needs about ${fSol(solAmt + 0.004)} with the swap, the token account and fees)`, { kind: 'err' })
      return run('buy', [{ secret: o.secret, sol: solAmt }], `Buy ${solAmt} SOL of ${QSYM()} from ${o.name}`, [addr])
    }
    if (have != null && have < solAmt + 0.005) return toast(`Not enough SOL in ${o.name}: ${fSol(have)} SOL (a buy of ${solAmt} needs about ${fSol(solAmt + 0.005)})`, { kind: 'err' })
    run('buy', [{ secret: o.secret, sol: solAmt }], `Buy ${solAmt} SOL from ${o.name}`, [addr])
  }
  // a token-paired coin: the pair token (WBTC, ZEC ...) left in your wallets goes back to SOL, and the emptied accounts are closed
  async function toSol() {
    const s = S, qm = s?.src?.coin?.qmint; if (!s || !qm || s.qsol !== false) return
    const list = [...s.own.values()].filter((o) => o.secret)
    if (!list.length) return toast('No wallets with keys in this browser on this coin', { kind: 'err' })
    if (!(await ask('Back to SOL?', `Every ${QSYM()} your ${list.length} wallet${list.length === 1 ? '' : 's'} hold goes back to SOL through Jupiter, and the emptied ${QSYM()} accounts are closed so their rent comes back.`, 'Back to SOL'))) return
    const t = toast(`Swapping ${QSYM()} back to SOL…`, { kind: 'pend' })
    try {
      const M = await metLib(), r = await M.quoteToSol({ quote: { mint: qm }, wallets: list.map((o) => ({ secret: o.secret })) }, (m) => t.set?.(m, { kind: 'pend' }))
      const sw = r.filter((x) => x.sig).length, cl = r.filter((x) => x.closed).length, bad = r.filter((x) => x.error)
      t.set(sw || cl ? `Back to SOL: ${sw} wallet${sw === 1 ? '' : 's'} swapped, ${cl} account${cl === 1 ? '' : 's'} closed${bad.length ? `, ${bad.length} failed (${bad[0].error})` : ''}` : bad.length ? `Back to SOL failed: ${bad[0].error}` : `None of your wallets hold ${QSYM()}`, { kind: bad.length && !sw ? 'err' : 'ok' })
      s.due.bal = 0; s.dirty.wal = true
    } catch (e) { t.set('Back to SOL failed: ' + String(e?.message || e).slice(0, 140), { kind: 'err' }) }
  }
  function sell(addrs, pct, label) {
    const list = addrs.map((a) => S.own.get(a)).filter((o) => o?.secret && (S.hold[o.addr] == null || S.hold[o.addr] > 0n))
    if (!list.length) return toast('Nothing to sell: no wallet here holds this coin', { kind: 'err' })
    run('sell', list.map((o) => ({ secret: o.secret, pct })), label || `Sell ${pct}% from ${list.length === 1 ? list[0].name : list.length + ' wallets'}`, list.map((o) => o.addr))
  }
  const ask = (t, b, ok) => window.dzzAsk?.(t, b, ok) ?? Promise.resolve(confirm(t))
  async function sellAll(which) {
    const addrs = [...S.own.values()].filter((o) => o.secret && (S.hold[o.addr] || 0n) > 0n && (!which || which.includes(o.addr))).map((o) => o.addr)
    if (!addrs.length) return toast('Nothing to sell: none of your wallets here hold this coin', { kind: 'err' })
    if (!(await ask('Sell all?', `${addrs.length} wallet${addrs.length === 1 ? '' : 's'} sell all of ${S.sym ? '$' + S.sym : 'this coin'} now.`, 'Sell all'))) return
    sell(addrs, 100, `Sell all from ${addrs.length} wallet${addrs.length === 1 ? '' : 's'}`)
  }
  // sell back a share of what the snipers put in, from your launch wallets, largest holder first
  async function counterSell() {
    const s = S, pct = +(P.querySelector('#lvCsPct .lvc-on')?.dataset.p || 100), c = s.curve; if (!s.snipers || !c?.mcSol) return
    const valueSol = (s.snipers.sol * pct) / 100, perRaw = c.mcSol / sup()
    const pool = [...new Set([...s.launchAddrs, ...s.track])].map((a) => s.own.get(a)).filter((o) => o?.secret && (s.hold[o.addr] || 0n) > 0n).sort((a, b) => (s.hold[b.addr] > s.hold[a.addr] ? 1 : -1))
    let left = BigInt(Math.floor(valueSol / perRaw)); const list = [], addrs = []
    for (const o of pool) { if (left <= 0n) break; const h = s.hold[o.addr], t = h < left ? h : left; list.push({ secret: o.secret, tokens: t.toString() }); addrs.push(o.addr); left -= t }
    if (!list.length) return toast('Nothing to sell: your launch wallets hold none of it', { kind: 'err' })
    run('sell', list, `Counter-sell ≈${amtT(valueSol)} (${pct}% of the snipers' ${amtT(s.snipers.sol)})`, addrs)
  }
  // Dump all: through the Tasks runner when it runs on this coin (it keeps its outside count right), else from here
  const tasksOn = () => !!S && window.DzzTasks?.running?.()?.mint === S.mint
  async function dump() {
    if (tasksOn()) { await window.DzzTasks.dumpAll(true); if (S) { S.due.hold = Date.now() + 1500; S.due.feed = 0 } return }
    sellAll([...new Set([...S.launchAddrs, ...roleAddrs(), ...S.track])])
  }
  // Dev sell: the Tasks runner's devSell when it runs on this coin, else the dev key in this browser
  async function devSell(pct) {
    const s = S; pct = Math.max(1, Math.min(100, Math.round(+pct || 100)))
    if (tasksOn()) {
      const t = toast(`Dev sell ${pct}%: sending…`); if (s.dev?.addr) s.busy.add(s.dev.addr); s.dirty.wal = true; paintWallets()
      try { await window.DzzTasks.devSell(pct); t.set(`Dev sell ${pct}% done (tx in the Tasks log)`, { kind: 'ok' }) } catch (e) { t.set('Dev sell failed: ' + errText(e), { kind: 'err' }) }
      finally { if (s.dev?.addr) s.busy.delete(s.dev.addr); if (S === s) { s.due.hold = Date.now() + 1200; s.due.feed = 0; s.dirty.wal = true; paintWallets() } }
      return
    }
    const d = s.dev?.addr && s.own.get(s.dev.addr)
    if (!d) return toast('No dev wallet known for this coin', { kind: 'err' })
    if (!d.secret) return toast('The dev wallet is Phantom: sell it from Phantom', { kind: 'err' })
    run('sell', [{ secret: d.secret, pct }], `Dev sell ${pct}%`, [d.addr])
  }

  function onClick(e) {
    const b = e.target.closest('[data-act]'), s = S; if (!s) return
    const f = e.target.closest('#lvFilt button'); if (f) { s.filter = f.dataset.f; P.querySelectorAll('#lvFilt button').forEach((x) => x.classList.toggle('lvc-on', x === f)); paintRows(true); return }
    const p = e.target.closest('#lvCsPct button'); if (p) { P.querySelectorAll('#lvCsPct button').forEach((x) => x.classList.toggle('lvc-on', x === p)); return }
    const ct = e.target.closest('#lvTf [data-tf], #lvUnit [data-unit], #lvCur [data-cur]'); if (ct) return setChart({ tf: +ct.dataset.tf || 0, unit: ct.dataset.unit, cur: ct.dataset.cur })
    const cb = e.target.closest('[data-chart]'); if (cb) return chartAct(cb.dataset.chart)
    if (e.target.id === 'lvSellAll' || b?.dataset.act === 'sellall') return sellAll()
    if (e.target.id === 'lvCfgB') { const c = cfg(), box = q('lvCfg'); box.hidden = !box.hidden; q('lvCfgBuy').value = c.buys.join(' '); q('lvCfgSell').value = c.sells.join(' '); return }
    if (!b) return
    const a = b.closest('tr[data-a]')?.dataset.a, act = b.dataset.act
    if (act === 'tosol') return toSol()
    if (act === 'totu') { const o = ['sol', 'usd', ...(PX() ? ['pair'] : [])], n = o[(o.indexOf(totU()) + 1) % o.length]; try { localStorage.setItem(TOTK, n) } catch {} s.dirty.head = true; paintHead(true); paintRows(true); return }
    if (act === 'buy' && a) buy(a, +b.dataset.v)
    else if (act === 'sell' && a) sell([a], +b.dataset.v)
    else if (act === 'sellsec') { const sec = b.dataset.sec; sellAll(walletRows().rows.filter((r) => r.sec === sec).map((r) => r.o.addr)) }
    else if (act === 'more' || act === 'less') { s.showAll = act === 'more'; s.dirty.wal = true; paintWallets() }
    else if (act === 'check') window.DzzTokenCheck?.open(s.mint)
    else if (act === 'claim') claimFees(s)
    else if (act === 'copy') { const done = () => window.dzzToast?.('Address copied'); navigator.clipboard?.writeText(s.mint).then(done, () => (typeof copyText === 'function' ? copyText(s.mint).then(done) : null)) }
    else if (act === 'close') close()
    else if (act === 'dump') dump()
    else if (act === 'dev100') devSell(100)
    else if (act === 'devpct') devSell(q('lvDevPct').value)
    else if (act === 'counter') counterSell()
    else if (act === 'dismiss') { s.alertDone = true; persist(); q('lvAlert').innerHTML = ''; layout() }
    else if (act === 'layout') { s.layout = s.layout === 'setup' ? 'live' : 'setup'; layout(); s.dirty.chart = true; setTimeout(() => dispatchEvent(new Event('resize')), 60) }
    else if (act === 'setup') { s.layout = 'setup'; layout(); setTimeout(() => $('tkCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80) }
  }
  function onCfg(e) {
    if (e.target.id === 'lvDevPct') { const v = Math.max(1, Math.min(100, Math.round(+e.target.value || 50))); e.target.value = v; lsSet(CFGK, { ...lsGet(CFGK, {}), devPct: v }); return }
    if (!/^lvCfg/.test(e.target.id)) return
    const nums = (v, lo, hi) => String(v).split(/[\s,]+/).map(Number).filter((x) => isFinite(x) && x > lo && x <= hi).slice(0, 5)
    const c = cfg(), b = nums(q('lvCfgBuy').value, 0, 1000), sl = nums(q('lvCfgSell').value, 0, 100)
    lsSet(CFGK, { ...lsGet(CFGK, {}), buys: b.length ? b : c.buys, sells: sl.length ? sl : c.sells })
    S.dirty.wal = true; paintWallets()
  }

  // ---------------------------------------------------------------- opening by itself
  const symNow = () => ($('sym')?.value || '').trim().replace(/^\$+/, ''), nameNow = () => ($('name')?.value || '').trim()
  // wrap an engine's launch functions: once the coin is live, open it here (venue 'pump' or 'met')
  function wrapLaunch(obj, name, venue) {
    const f = obj?.[name]; if (!f || f._live) return
    const g = async (o, note) => {
      const grp = taskGroups()   // read before the launch: the draft goes to Launched once it is live
      const r = await f(o, note)
      try {
        if (r?.mint) {
          const devAddr = o?.signerSecret ? kpAddr(o.signerSecret) : (o?.owner || (typeof sol === 'string' ? sol : '')) + ''
          let picked = (window.DzzFB?.picked?.() || []).map((x) => x.w).filter((w) => w?.publicKey)
          if (!picked.length && Array.isArray(o?.wallets)) picked = o.wallets.filter((w) => w?.secret).map((w, i) => { const a = kpAddr(w.secret); return { publicKey: a, name: (privGetSafe().find((x) => x.publicKey === a)?.name) || 'Bundle ' + (i + 1), secretKey: w.secret } })
          const img = typeof r.image === 'string' && r.image.length < 2000 ? r.image : ''
          open(r.mint, { venue, pool: r.pool || '', groups: grp, sym: symNow(), name: nameNow(), image: img, launch: true, createSig: r.signature || '', dev: devAddr ? { addr: devAddr, secret: o?.signerSecret || null } : null, launchAddrs: picked.map((w) => w.publicKey), extra: picked.map((w) => ({ addr: w.publicKey, name: w.name || short(w.publicKey), secret: w.secretKey || null })) })
          setTimeout(() => scrollTo({ top: 0, behavior: 'smooth' }), 300)
        }
      } catch {}
      return r
    }
    g._live = true; obj[name] = g
  }
  const privGetSafe = () => { try { return (typeof privGet === 'function' && privGet()?.wallets) || [] } catch { return [] } }
  function hook() {
    const P_ = window.PumpLaunch
    if (P_ && !P_._liveHooked) { P_._liveHooked = true; wrapLaunch(P_, 'launch', 'pump'); wrapLaunch(P_, 'launchFirstBlock', 'pump') }
    // MeteoraLaunch loads later (assets/meteora.js, on first use): hooked the moment the kit sets it
    const hookMet = (M) => { if (!M || M._liveHooked) return; M._liveHooked = true; wrapLaunch(M, 'launch', 'met'); wrapLaunch(M, 'launchFirstBlock', 'met') }
    let metObj = window.MeteoraLaunch
    const d = Object.getOwnPropertyDescriptor(window, 'MeteoraLaunch')
    if (!d || d.configurable) { try { Object.defineProperty(window, 'MeteoraLaunch', { configurable: true, enumerable: true, get: () => metObj, set: (v) => { metObj = v; try { hookMet(v) } catch {} } }) } catch {} }
    hookMet(metObj)
  }
  // the Tasks runner started on a coin, or the open draft is already live: show it
  function watch() {
    const r = window.DzzTasks?.running?.()
    if (r?.mint && r.mint !== S?.mint && !dismissed.has(r.mint)) open(r.mint)
    try { const id = localStorage.getItem('dzz-launch-active'), d = window.DzzLaunches?.list?.().find((x) => x.id === id); if (d?.mint && d.mint !== S?.mint && !dismissed.has(d.mint)) open(d.mint, { sym: d.sym || '', name: d.name || '' }) } catch {}
    if (P && P.isConnected) place(); else if (S) { place() } else entries()
  }
  function init() {
    hook()
    const saved = lsGet(SAVE, null)
    if (saved?.mint && saved.view && Date.now() - (saved.at || 0) < 864e5) {
      entries(); window.DzzChart?.data.resolve({ address: saved.mint, chain: saved.chain, kind: 'token', family: /^0x/.test(saved.mint) ? 'evm' : 'sol' }).then((r) => { if (r?.pair && !S) openView(r) }).catch(() => {})
    }
    else if (saved?.mint && Date.now() - (saved.at || 0) < 864e5) { const own = ownMapLite(); open(saved.mint, { ...saved, venue: saved.venue || 'pump', dev: saved.dev ? { addr: saved.dev.addr, secret: own.get(saved.dev.addr) || null } : null }) }
    else entries()
    setInterval(watch, 2000)
    const w = $('lxWork'); if (w) new MutationObserver(() => { if (S) place(); else entries() }).observe(w, { attributes: true, attributeFilter: ['hidden'] })
  }
  const ownMapLite = () => new Map(((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => w?.publicKey && w.secretKey).map((w) => [w.publicKey, w.secretKey]))
  addEventListener('DOMContentLoaded', () => setTimeout(init, 80))
  addEventListener('hashchange', () => { if (location.hash.startsWith('#launch')) setTimeout(() => { place(); if (S) { S.dirty.chart = S.dirty.wal = S.dirty.head = true; draw() } }, 60) })
  addEventListener('resize', () => { if (S) { S.dirty.chart = true; layout() } })

  // the pointer is over the live view: what the next click needs (blockhash, tip, fee tables, the coin) is read now, so the trade itself
  // starts at once. Reads only, at most every 8 s
  let warmAt = 0
  document.addEventListener('pointermove', (e) => {
    if (!S || S.view || !P?.contains(e.target) || Date.now() - warmAt < 8000) return; warmAt = Date.now()
    try { met() ? window.MeteoraLaunch?.prewarmWallets?.([...S.own.values()].filter((o) => o.secret).slice(0, 30).map((o) => o.secret))?.catch?.(() => {}) : window.PumpLaunch?.prewarm?.(S.mint)?.catch?.(() => {}) } catch {}
  }, { passive: true })
  window.DzzLive = { open: (mint, o) => open(mint, { force: true, ...(o || {}) }), view: openAny, close, source, state: () => S, _parseTx: parseTx, _parseMetTx: parseMetTx, layout: (on) => { if (S) { S.layout = on === false ? 'setup' : 'live'; layout() } } }
})()
