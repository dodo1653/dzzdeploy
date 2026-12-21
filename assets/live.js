// dzz Live: the screen after a launch (BlockX's post-launch workspace, on your own wallets). It opens by itself when one of
// your pump.fun launches goes live, when the Tasks runner starts on a coin, or for any coin you paste (DzzLive.open(mint)).
//   Top       the coin, its market cap, how full the curve is, "Others": the SOL outside wallets put in (buys minus sells),
//             and what your wallets did: Bought / Sold / Holding / PnL, in SOL and $
//   Chart     market cap over time from the coin's trades, B / S marks on your own trades, your average buy and sell lines
//   Activity  every trade, newest first: your wallets as named chips, everyone else by a short address, outside buys in the
//             first blocks flagged
//   Wallets   each of your wallets on this coin: SOL, tokens, share, value, one-click Buy (0.5 / 1 / 2 / 5 SOL, editable) and
//             Sell (25 / 50 / 75 / 100 %), signed in this page and sent as Jito bundles (PumpLaunch.buyBundle / sellBundle)
//   Snipers   right after your launch, outside buys in its first two blocks raise a banner: Dump all or Counter-sell now
// Where the data comes from: the coin's signatures (getSignaturesForAddress on the mint, every 2 s, 6 s when the tab is in the
// background), then only the new transactions (getTransaction, up to 20 in one request); pump.fun's TradeEvent in each one gives
// the side, SOL, tokens, trader and the market cap right after it. Through /api/h/rpc (the site's RPC gateway), or the RPC
// in Settings when that is not reachable. Curve read every 6 s, holdings every 12 s, SOL balances every 15 s.
;(() => {
  const $ = (id) => document.getElementById(id)
  const q = (id) => P?.querySelector('#' + id) || null   // inside the panel (it is built before it is placed)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const PUMP = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
  const SUPPLY = 1e15, CURVE_TOKENS = 793_100_000_000_000, V_OFFSET = 279_900_000_000_000   // pump.fun: raw units, 6 decimals
  const SAVE = 'dzz-live', CFGK = 'dzz-live-cfg'
  const usd = () => window.dzzSolUsd || (typeof solUsd === 'number' && solUsd) || 0
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  const isMint = (s) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(s || '').trim())
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d } catch { return d } }
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} }
  const cfg = () => ({ buys: [0.5, 1, 2, 5], sells: [25, 50, 75, 100], devPct: 50, ...lsGet(CFGK, {}) })
  // the speed preset picked in Tasks (slippage %, Jito tip; tip undefined = the live tip floor); sells take at least 30 %
  const speed = (kind) => { const v = window.DzzTasks?.speed?.() || { slippage: 20 }; return { slippage: kind === 'sell' ? Math.max(30, +v.slippage || 20) : +v.slippage || 20, ...(v.tip != null ? { tip: v.tip } : {}) } }
  // the Sniper and Buy task groups of a draft (dzz-tasks), to tag their wallets
  const taskGroups = (id) => { const a = lsGet('dzz-tasks', {}); let d = id && a[id]; if (!d) { try { d = a[localStorage.getItem('dzz-launch-active') || '_'] } catch {} } d ||= a._ || {}; return { snipe: d.snipe?.group || '', buy: d.buy?.group || '' } }

  // ---------------------------------------------------------------- numbers
  const fSol = (v, d = 3) => (v == null || !isFinite(v) ? '–' : (Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) >= 100 ? v.toFixed(1) : v.toFixed(Math.abs(v) < 0.01 && v !== 0 ? 4 : d)))
  const fUsd = (v) => (v == null || !isFinite(v) ? '–' : (v < 0 ? '-' : '') + '$' + (Math.abs(v) >= 1e6 ? (Math.abs(v) / 1e6).toFixed(2) + 'M' : Math.abs(v) >= 1e3 ? (Math.abs(v) / 1e3).toFixed(Math.abs(v) >= 1e5 ? 0 : 2) + 'K' : Math.abs(v).toFixed(Math.abs(v) >= 10 ? 0 : 2)))
  const fMc = (sol) => (sol == null ? '–' : usd() ? fUsd(sol * usd()) : fSol(sol, 1) + ' SOL')
  const fTok = (raw) => { const v = Number(raw) / 1e6; return v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v ? v.toFixed(0) : '0' }
  const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '')
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

  // ---------------------------------------------------------------- base58
  const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const e58 = (b) => { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n > 0n) { s = A58[Number(n % 58n)] + s; n /= 58n } for (const x of b) { if (x) break; s = '1' + s } return s }
  const d58 = (s) => { let n = 0n; for (const c of s) { const i = A58.indexOf(c); if (i < 0) return new Uint8Array(0); n = n * 58n + BigInt(i) } const o = []; while (n > 0n) { o.unshift(Number(n & 255n)); n >>= 8n } for (const c of s) { if (c !== '1') break; o.unshift(0) } return Uint8Array.from(o) }
  const b64 = (s) => { try { const t = atob(s), o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o } catch { return new Uint8Array(0) } }
  // the address of a 64-byte secret (its last 32 bytes are the public key)
  const kpAddr = (secret) => { try { return e58(Array.from(secret).slice(32, 64)) } catch { return '' } }

  // ---------------------------------------------------------------- RPC: the site's gateway first, then the RPC from Settings
  let rpcUrl = null
  const rpcUrls = () => [/^https?:/.test(location.protocol) ? '/api/h/rpc' : null, (typeof st !== 'undefined' && st?.settings?.rpc) || window.PumpLaunch?.config?.rpc || 'https://solana-rpc.publicnode.com'].filter(Boolean)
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
    return { mint: e58(b.subarray(8, 40)), sol: u(40) / 1e9, tok: u(48), buy: b[56] === 1, user: e58(b.subarray(57, 89)), vS, vT, mc: vT > 0 ? (vS * SUPPLY) / vT : null, realSol: u(113) / 1e9, realTok: u(121) }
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
  // the default trade source: new signatures on the mint, then their transactions. Tests replace DzzLive.source.poll.
  const source = {
    async poll(c) {
      const opts = { limit: c.first ? 100 : 60, commitment: 'confirmed' }; if (c.until) opts.until = c.until
      const sigs = (await rpc('getSignaturesForAddress', [c.mint, opts])) || []
      let launchSlot
      if (c.createSig) { const f = sigs.find((x) => x.signature === c.createSig); if (f) launchSlot = f.slot }
      if (c.first && sigs.length && sigs.length < opts.limit) launchSlot ??= sigs[sigs.length - 1].slot   // the whole history: the oldest is the create
      if (sigs.length) c.until = sigs[0].signature
      c.first = false
      const want = [...(c.retry || []), ...sigs.filter((x) => !x.err).slice(0, 60)]; c.retry = []
      if (!want.length) return { trades: [], launchSlot }
      const txs = await rpcMany(want.map((x) => ['getTransaction', [x.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]]))
      const trades = []
      want.forEach((x, i) => { if (txs[i]) trades.push(...parseTx(txs[i], x, c.mint)); else if ((x._try = (x._try || 0) + 1) < 4) c.retry.push(x) })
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
.lv-g { display: grid; grid-template-columns: minmax(0, 1fr) minmax(360px, 420px); }
.lv-l { min-width: 0; border-right: 1px solid #1f2024; }
.lv-h { display: flex; align-items: center; gap: 10px; padding: 10px 14px 8px; min-height: 30px; }
.lv-h .lvc-sp { flex: 1; } .lv-h .lvc-mut { font: 400 12px var(--mono); color: #676e70; }
.lv-cv { position: relative; height: 236px; margin: 0 6px 0 14px; } .lv-cv canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.lv-cv .lvc-em { position: absolute; inset: 0; display: grid; place-items: center; font: 400 12.5px var(--ui); color: #676e70; pointer-events: none; }
.lv-leg { font: 400 11.5px var(--mono); color: #676e70; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .lv-leg b { font-size: 11.5px; color: #c8ccce; font-weight: 500; margin-right: 6px; }
.lv-w { border-top: 1px solid #1f2024; }
.lv-tb { width: 100%; border-collapse: collapse; font: 400 12.5px var(--mono); }
.lv-tb th { text-align: left; padding: 6px 6px; font: 500 11px var(--ui); letter-spacing: .5px; text-transform: uppercase; color: #676e70; border-bottom: 1px solid #1f2024; white-space: nowrap; }
.lv-tw { overflow-x: auto; scrollbar-width: thin; }
.lv-l { container-type: inline-size; }
@container (max-width: 700px) { .lv-tb .lvc-hide-s { display: none; } }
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
.lv-ah { display: grid; grid-template-columns: 62px 40px minmax(76px, 1fr) 62px minmax(96px, 1.3fr) 22px; gap: 6px; padding: 6px 14px; border-bottom: 1px solid #1f2024; font: 500 11px var(--ui); letter-spacing: .5px; text-transform: uppercase; color: #676e70; }
.lv-rows { flex: 1; max-height: 470px; min-height: 200px; overflow: auto; scrollbar-width: thin; }
.lv-r { display: grid; grid-template-columns: 62px 40px minmax(76px, 1fr) 62px minmax(96px, 1.3fr) 22px; gap: 6px; align-items: center; padding: 4px 14px; border-bottom: 1px solid #141518; font: 400 12px var(--mono); color: #8a9093; }
.lv-r.lvc-nw { animation: lvfade .5s ease-out; }
.lv-r .lvc-sd { font: 600 10.5px var(--ui); letter-spacing: .4px; }
.lv-r .lvc-am { position: relative; padding: 2px 6px; border-radius: 4px; color: #f0f5f5; overflow: hidden; } .lv-r .lvc-am i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; opacity: .16; }
.lv-r .lvc-am span { position: relative; }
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
@media (max-width: 1180px) { .lv-g { grid-template-columns: 1fr; } .lv-l { border-right: 0; border-bottom: 1px solid #1f2024; } .lv-sep { display: none; } }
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

  function fresh({ mint, sym = '', name = '', image = '', launch = false, createSig = '', launchSlot = null, dev = null, launchAddrs = [], extra = [], at = Date.now(), alertDone = false, groups = null }) {
    return { mint, sym, name, image, launch, createSig, launchSlot, dev, launchAddrs: new Set(launchAddrs), extra, at, alertDone, groups: groups || taskGroups(),
      own: new Map(), trades: new Map(), order: [], pts: [], curve: null, hold: {}, bal: {}, busy: new Set(), track: new Set(launchAddrs),
      showAll: false, filter: 'all', src: { mint, first: true, createSig, until: null, retry: [] }, due: { feed: 0, curve: 0, hold: 0, bal: 0, own: 0 },
      inflight: {}, dirty: { head: true, chart: true, wal: true, act: true }, feedErr: 0, polls: 0, lastTrade: 0, alertShown: false, holdScanned: false }
  }
  function persist() {
    if (!S) return lsSet(SAVE, null)
    lsSet(SAVE, { mint: S.mint, sym: S.sym, name: S.name, image: S.image && S.image.length < 2000 ? S.image : '', launch: S.launch, createSig: S.createSig, launchSlot: S.launchSlot, dev: S.dev ? { addr: S.dev.addr } : null, launchAddrs: [...S.launchAddrs], at: S.at, alertDone: S.alertDone, groups: S.groups })
  }

  // ---------------------------------------------------------------- open / close
  function open(mint, o = {}) {
    mint = String(mint || '').trim(); if (!isMint(mint)) return false
    if (S?.mint === mint) { if (o.launch) Object.assign(S, { launch: true, createSig: o.createSig || S.createSig }); place(); return true }
    stopLoop(); dismissed.delete(mint)
    S = fresh({ mint, ...o }); if (o.createSig) S.src.createSig = o.createSig
    S.own = ownMap()
    // a launch's wallets: the dev and the picked first-block wallets are followed from the start
    if (S.dev?.addr) { S.launchAddrs.add(S.dev.addr); S.track.add(S.dev.addr) }
    for (const a of S.launchAddrs) S.track.add(a)
    for (const a of roleAddrs()) S.track.add(a)
    build(); place(); persist(); meta()
    loopT = setInterval(loop, 1000); loop()
    return true
  }
  function close() {
    if (!S) return
    dismissed.add(S.mint); stopLoop(); S = null; persist()
    if (P) { P.remove(); P = null }
    document.querySelector('.lx-main')?.classList.remove('lv-solo'); entries()
  }
  const stopLoop = () => { clearInterval(loopT); loopT = 0 }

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
    P = document.createElement('section'); P.className = 'lv'; P.id = 'lvPanel'
    P.innerHTML = `<div class="lv-top" id="lvTop"></div>
      <div class="lv-bar2"><span id="lvStat"></span><span class="lv-sep2"></span><span class="lvc-lb">Dev</span><button type="button" class="lv-btn lvc-red" data-act="dev100">Dev sell 100%</button><span class="lv-dp"><button type="button" class="lv-btn" data-act="devpct">Dev sell</button><input id="lvDevPct" type="number" min="1" max="100" step="1" value="${cfg().devPct}"><i>%</i></span>
        <span class="lvc-sp"></span><span class="lvc-mut" id="lvSpeed"></span><button type="button" class="lv-btn lvc-red" data-act="dump">Dump all</button></div><div id="lvAlert"></div>
      <div class="lv-g"><div class="lv-l">
          <div class="lv-h"><span class="lvc-lb">Chart</span><span class="lv-leg" id="lvLeg"></span><span class="lvc-sp"></span><span class="lvc-mut" id="lvStep"></span></div>
          <div class="lv-cv" id="lvCv"><canvas id="lvCanvas"></canvas><div class="lvc-em" id="lvEm">Waiting for the first trades…</div></div>
          <div class="lv-w"><div class="lv-h"><span class="lvc-lb">Wallets</span><span class="lvc-mut" id="lvWsum"></span><span class="lvc-sp"></span>
              <button type="button" class="lv-btn lvc-ghost" id="lvCfgB">Amounts</button><button type="button" class="lv-btn lvc-red" id="lvSellAll">Sell all</button></div>
            <div class="lv-cfg" id="lvCfg" hidden>Buy <input id="lvCfgBuy" spellcheck="false"> SOL · Sell <input id="lvCfgSell" spellcheck="false"> % · slippage and tip follow the speed preset in Tasks</div>
            <div class="lv-tw"><table class="lv-tb"><thead><tr><th>Wallet</th><th class="lvc-r">SOL</th><th class="lvc-r">Tokens</th><th class="lvc-r lvc-hide-s">%</th><th class="lvc-r">Value</th><th>Buy ◎</th><th>Sell %</th></tr></thead><tbody id="lvWb"></tbody></table></div>
            <div class="lv-more" id="lvMore"></div></div>
        </div>
        <div class="lv-a"><div class="lv-h"><span class="lvc-lb">Activity</span><span class="lv-seg" id="lvFilt"><button type="button" data-f="all" class="lvc-on">All</button><button type="button" data-f="own">Yours</button><button type="button" data-f="out">Outside</button></span><span class="lvc-sp"></span><span class="lvc-mut" id="lvAct"></span></div>
          <div class="lv-ah"><span>Time</span><span>Side</span><span>Total ◎</span><span>MC</span><span>Trader</span><span></span></div>
          <div class="lv-rows" id="lvRows"></div></div>
      </div>`
    P.addEventListener('click', onClick)
    P.addEventListener('change', onCfg)
    new ResizeObserver(() => { if (S) { S.dirty.chart = true; draw() } }).observe(P.querySelector('#lvCv'))
    paintHead(true); paintRows(true); paintWallets(true)
  }
  // in the launch workspace above the Tasks card; on its own at the top of the page when no draft is open (after a launch)
  function place() {
    const main = document.querySelector('.view[data-view="launch"] .lx-main'), work = $('lxWork')
    if (P && main) {
      if (work && !work.hidden) { const head = work.querySelector('.lx-head'); if (P.previousElementSibling !== head) head ? head.after(P) : work.prepend(P); main.classList.remove('lv-solo') }
      else { if (P.parentElement !== main || main.firstElementChild !== P) main.prepend(P); main.classList.add('lv-solo') }
    }
    entries()
  }
  // "watch a live coin" boxes: in the workspace and on the empty page, hidden while a coin is on screen
  function entries() {
    const mk = (id) => { const d = document.createElement('div'); d.className = 'lv-entry'; d.id = id; d.innerHTML = `<span class="lvc-lb">Live view</span><input placeholder="Paste any pump.fun coin address to watch its trades and trade it from your wallets" spellcheck="false" autocomplete="off"><button type="button" class="lv-btn">Open</button>`
      const go = () => { const v = d.querySelector('input').value.trim(); if (!isMint(v)) { window.dzzToast?.('Paste a coin address first', true); return } d.querySelector('input').value = ''; open(v) }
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
      if (tr.own) { if (tr.buy) { bought += tr.sol; bTok += tr.tok } else { sold += tr.sol; sTok += tr.tok } }
      else { if (tr.buy) oIn += tr.sol; else oOut += tr.sol; nOut.add(tr.user) }
    }
    let held = 0; for (const a of Object.keys(S.hold)) if (S.own.has(a)) held += Number(S.hold[a] || 0n)
    const value = sellValue(held), pnl = held > 0 && !bTok ? null : sold + value - bought   // tokens with no buy seen here: the cost is unknown
    return { bought, sold, held, value, pnl, pct: bought && pnl != null ? (pnl / bought) * 100 : 0, others: oIn - oOut, avgBuy: bTok ? (bought / bTok) * SUPPLY : null, avgSell: sTok ? (sold / sTok) * SUPPLY : null, traders: nOut.size }
  }
  // what tokens would sell for now on the curve (pump.fun constant product, about 1.25 % in fees)
  function sellValue(tok) {
    const c = S.curve; if (!tok || !c?.mcSol) return 0
    const vT = c.vT || (c.tokensLeft != null ? c.tokensLeft + V_OFFSET : SUPPLY), vS = c.vS || (c.mcSol * vT) / SUPPLY
    return ((vS * tok) / (vT + tok)) * 0.9875
  }
  function paintHead(force) {
    if (!S || !P || (!force && !S.dirty.head)) return; S.dirty.head = false
    const t = totals(), c = S.curve, u = usd(), prog = c?.tokensLeft != null ? Math.max(0, Math.min(100, (1 - c.tokensLeft / CURVE_TOKENS) * 100)) : null
    const usdl = (v) => (u ? `<small>${fUsd(v * u)}</small>` : '<small>&nbsp;</small>')
    const pc = t.pnl == null ? '' : t.pnl > 1e-9 ? 'lvc-up' : t.pnl < -1e-9 ? 'lvc-dn' : ''
    const ago = S.lastTrade ? Math.max(0, Math.round((Date.now() - S.lastTrade) / 1000)) : null
    const sym = S.sym ? '$' + S.sym : short(S.mint)
    const top = q('lvTop'), html = `<div class="lv-id"><span class="lv-pic">${S.image ? `<img src="${esc(S.image)}" alt="">` : esc((S.sym || S.name || '?')[0]?.toUpperCase() || '?')}</span>
        <div class="lv-nm"><div class="lvc-t"><strong>${esc(S.name || sym)}</strong>${S.sym ? "<span>" + esc(sym) + "</span>" : ""}</div>
          <div class="lv-ca">${esc(short(S.mint))}<button type="button" data-act="copy">Copy</button><a href="https://pump.fun/coin/${esc(S.mint)}" target="_blank" rel="noopener">pump.fun ↗</a><a href="https://solscan.io/token/${esc(S.mint)}" target="_blank" rel="noopener">Solscan ↗</a></div></div></div>
      <div class="lv-st">
        <div><span class="lvc-lb">Market cap</span><b>${fMc(c?.mcSol)}</b>${u && c?.mcSol ? `<small>${fSol(c.mcSol, 1)} SOL</small>` : '<small>&nbsp;</small>'}</div>
        <div><span class="lvc-lb">Curve</span><b>${prog == null ? '–' : prog.toFixed(1) + '%'}</b><span class="lv-bar"><i style="width:${prog || 0}%"></i></span></div>
        <div class="lv-oth ${t.others > 1e-9 ? 'lvc-pos' : t.others < -1e-9 ? 'lvc-neg' : ''}" title="SOL outside wallets put in: their buys minus their sells"><span class="lvc-lb">Others ◎</span><b class="${t.others > 1e-9 ? 'lvc-up' : t.others < -1e-9 ? 'lvc-dn' : ''}">${sign(t.others)}${fSol(Math.abs(t.others))}</b></div>
        <span class="lv-sep"></span>
        <div><span class="lvc-lb">Bought</span><b>◎${fSol(t.bought)}</b>${usdl(t.bought)}</div>
        <div><span class="lvc-lb">Sold</span><b>◎${fSol(t.sold)}</b>${usdl(t.sold)}</div>
        <div><span class="lvc-lb">Holding</span><b>◎${fSol(t.value)}</b><small>${((t.held / SUPPLY) * 100).toFixed(2)}% of supply</small></div>
        ${t.pnl == null ? `<div title="Your wallets hold tokens bought before this view: their cost is not known here"><span class="lvc-lb">PnL</span><b>–</b><small>bought earlier</small></div>` : `<div><span class="lvc-lb">PnL</span><b class="${pc}">${sign(t.pnl)}◎${fSol(Math.abs(t.pnl))}</b><small class="${pc}">${t.bought ? sign(t.pct) + Math.abs(t.pct).toFixed(2) + '%' : ''}${u ? (t.bought ? ' · ' : '') + sign(t.pnl) + fUsd(Math.abs(t.pnl * u)) : ''}</small></div>`}
      </div>
      <button type="button" class="lv-x" data-act="close" title="Close the live view">×</button>`
    if (top._h !== html) { top.innerHTML = html; top._h = html }   // only when a figure changed: a click on Copy is never lost to a redraw
    q('lvStat').innerHTML = `<span class="lv-live${c?.complete ? ' lvc-off' : ''}"><i></i>${c?.complete ? 'Left its curve' : S.feedErr > 2 ? 'Reconnecting…' : ago == null ? 'Live' : 'Live · last trade ' + (ago < 60 ? ago + 's' : Math.round(ago / 60) + 'm') + ' ago'}</span>`
    const sp = speed('buy'), d = S.dev?.addr && S.own.get(S.dev.addr), dh = d ? S.hold[d.addr] : null
    P.querySelector('#lvSpeed').textContent = `${d ? `dev holds ${dh != null ? fTok(dh) : '–'} · ` : ''}slippage ${sp.slippage}% (sells ${speed('sell').slippage}%) · tip ${sp.tip ? sp.tip + ' SOL' : 'auto'}`
    P.querySelectorAll('[data-act="dev100"], [data-act="devpct"]').forEach((b) => (b.disabled = !d || (!d.secret && !tasksOn())))
  }

  // ---------------------------------------------------------------- activity
  function rowHtml(tr, nw) {
    const o = tr.own, side = tr.buy ? 'lvc-buy' : 'lvc-sell', w = Math.max(6, Math.min(100, (Math.log10(1 + tr.sol * 10) / Math.log10(1 + (S.maxSol || 1) * 10)) * 100))
    const blk = S.launchSlot != null && tr.slot - S.launchSlot <= 1 && tr.slot >= S.launchSlot ? tr.slot - S.launchSlot : null
    const snipe = !o && tr.buy && blk != null
    const who = o ? `<span class="lvc-chip" title="${esc(o.addr)}">${esc(o.name)}</span>` : `<span title="${esc(tr.user)}">${esc(tr.user.slice(0, 4))}</span>${snipe ? `<span class="lvc-fl">B${blk}</span>` : ''}`
    return `<div class="lv-r ${side}${o ? ' lvc-own' : ' lvc-out'}${snipe ? ' lvc-snipe' : ''}${nw ? ' lvc-nw' : ''}" data-id="${esc(tr.id)}"><span>${clock(tr.t)}</span><span class="lvc-sd ${tr.buy ? 'lvc-up' : 'lvc-dn'}">${tr.buy ? 'BUY' : 'SELL'}</span><span class="lvc-am"><i style="width:${w}%"></i><span>${fSol(tr.sol)}</span></span><span class="lvc-mc">${tr.mc ? fMc(tr.mc) : '–'}</span><span class="lvc-who">${who}</span><a href="https://solscan.io/tx/${esc(tr.sig)}" target="_blank" rel="noopener" title="Open the transaction">↗</a></div>`
  }
  const passes = (tr) => S.filter === 'all' || (S.filter === 'own' ? !!tr.own : !tr.own)
  function paintRows(full, added) {
    const box = P?.querySelector('#lvRows'); if (!box || !S) return
    const n = S.trades.size; P.querySelector('#lvAct').textContent = n ? `${n} trade${n === 1 ? '' : 's'}${S.feedErr > 2 ? ' · retrying' : ''}` : S.feedErr > 2 ? 'retrying' : ''
    if (full || !added) { const list = S.order.filter(passes).slice(0, 200); box.innerHTML = list.map((t) => rowHtml(t)).join('') + (list.length ? `<div class="lv-end">${S.src.first ? '' : S.launchSlot != null ? 'Start of the coin' : 'Older trades are not loaded'}</div>` : `<div class="lv-end">${S.polls ? 'No trades yet' : 'Loading trades…'}</div>`); return }
    // new trades only: added newest last, so each goes on top
    if (box.querySelector('.lv-end') && !box.querySelector('.lv-r')) box.innerHTML = '<div class="lv-end">Start of the coin</div>'
    for (const tr of added) if (passes(tr)) box.insertAdjacentHTML('afterbegin', rowHtml(tr, true))
    const rows = box.querySelectorAll('.lv-r'); for (let i = 200; i < rows.length; i++) rows[i].remove()
  }
  function addTrades(list) {
    const added = []
    for (const tr of list) {
      if (S.trades.has(tr.id)) continue
      const o = ownOf(tr); tr.own = o ? { addr: o.addr, name: o.name } : null
      S.trades.set(tr.id, tr); added.push(tr)
      if (o) { S.track.add(o.addr); if (S.hold[o.addr] != null) S.hold[o.addr] = BigInt(Math.max(0, Number(S.hold[o.addr]) + (tr.buy ? tr.tok : -tr.tok))); S.due.hold = Math.min(S.due.hold, Date.now() + 2500) }
      if (tr.mc0 == null && tr.vS && tr.vT) { const s0 = tr.buy ? tr.vS - tr.sol : tr.vS + tr.sol, t0 = tr.buy ? tr.vT + tr.tok : tr.vT - tr.tok; tr.mc0 = t0 > 0 && s0 > 0 ? (s0 * SUPPLY) / t0 : null }
      if (tr.mc) S.pts.push({ t: tr.t, mc: tr.mc, mc0: tr.mc0, slot: tr.slot })
      S.maxSol = Math.max(S.maxSol || 0, tr.sol)
    }
    if (!added.length) return
    added.sort((a, b) => a.slot - b.slot || a.t - b.t)
    const newest = added[added.length - 1]
    // the newest trade carries the curve right after it
    if (newest.mc && (!S.curveAt || newest.slot >= (S.curveSlot || 0))) { S.curve = { ...(S.curve || {}), mcSol: newest.mc, vS: newest.vS, vT: newest.vT, tokensLeft: newest.realTok ?? S.curve?.tokensLeft, realSol: newest.realSol ?? S.curve?.realSol }; S.curveSlot = newest.slot; S.curveAt = Date.now() }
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
    if (!S || !P || (!force && !S.dirty.wal)) return; S.dirty.wal = false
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
      set('sol', S.bal[a] != null ? fSol(S.bal[a]) : '–'); set('tok', h != null ? fTok(h) : '–'); set('pct', h != null ? ((Number(h) / SUPPLY) * 100).toFixed(2) + '%' : '–'); set('val', v != null ? (v ? '◎' + fSol(v) : '0') : '–')
      tr.classList.toggle('lvc-busy', S.busy.has(a)); tr.title = o?.secret ? '' : o?.phantom ? 'Your Phantom wallet: trade it in Phantom' : 'No key for this wallet in this browser'
    }
    P.querySelector('#lvWsum').textContent = rows.length ? `${rows.length} wallet${rows.length === 1 ? '' : 's'} · ◎${fSol(tot)}` : ''
    P.querySelector('#lvMore').innerHTML = S.showAll ? `<button type="button" data-act="less">Show only wallets on this coin</button>` : rest ? `<button type="button" data-act="more">+ Show ${rest} more of your wallets to buy from</button>` : ''
  }

  // ---------------------------------------------------------------- chart: market cap candles, your trades, your average lines
  const STEPS = [1, 5, 15, 30, 60, 300, 900, 3600, 14400]
  function draw() {
    if (!S || !P || !S.dirty.chart) return; S.dirty.chart = false
    const cv = P.querySelector('#lvCanvas'), box = P.querySelector('#lvCv'), W = box.clientWidth, H = box.clientHeight; if (!W || !H) return
    const dpr = Math.min(2, devicePixelRatio || 1); if (cv.width !== W * dpr || cv.height !== H * dpr) { cv.width = W * dpr; cv.height = H * dpr }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H)
    const pts = S.pts; P.querySelector('#lvEm').hidden = pts.length > 0
    if (!pts.length) { P.querySelector('#lvLeg').textContent = ''; P.querySelector('#lvStep').textContent = ''; return }
    const U = usd() || 1, unitUsd = !!usd(), t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, Math.min(Date.now(), pts[pts.length - 1].t + 3600e3)), span = (t1 - t0) / 1000
    const step = STEPS.find((s) => span / s <= 90) || 14400, k0 = Math.floor(t0 / 1000 / step)
    // candles: each opens where the one before closed
    const cs = []; let prev = null
    for (const p of pts) { const k = Math.floor(p.t / 1000 / step); let c = cs[cs.length - 1]; if (!c || c.k !== k) { const o = prev ?? p.mc0 ?? p.mc; c = { k, o, h: Math.max(o, p.mc), l: Math.min(o, p.mc), c: p.mc }; cs.push(c) } else { c.h = Math.max(c.h, p.mc); c.l = Math.min(c.l, p.mc); c.c = p.mc } prev = p.mc }
    const T = totals(), axisW = 74, padT = 12, padB = 20, plotW = W - axisW - 4, plotH = H - padT - padB
    const nSlots = cs[cs.length - 1].k - k0 + 1, slotW = Math.max(3, Math.min(14, plotW / Math.max(nSlots + 4, 36)))
    const xOff = nSlots * slotW > plotW - 10 ? plotW - 10 - nSlots * slotW : 8, X = (k) => xOff + (k - k0 + 0.5) * slotW
    let lo = Infinity, hi = -Infinity
    for (const c of cs) if (X(c.k) > -slotW) { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h) }
    for (const v of [T.avgBuy, T.avgSell]) if (v && v > lo * 0.6 && v < hi * 1.6) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    if (hi - lo < hi * 0.02) { const m = (hi + lo) / 2 || 1; lo = m * 0.97; hi = m * 1.03 }
    const pad = (hi - lo) * 0.1; lo -= pad; hi += pad
    const Y = (v) => padT + (1 - (v - lo) / (hi - lo)) * plotH
    const css = getComputedStyle(P), acc = (css.getPropertyValue('--acc') || '').trim() || '#5b6cf9', UP = '#6fdc9c', DN = '#ff7a6b'
    const lab = (v) => (unitUsd ? fUsd(v * U) : fSol(v, 1))
    // grid + price axis
    const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), stepV = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw
    g.font = '11px ' + (css.getPropertyValue('--mono').trim() || 'monospace'); g.textBaseline = 'middle'
    const tagYs = [T.avgSell, T.avgBuy, cs[cs.length - 1].c].filter(Boolean).map(Y)
    for (let v = Math.ceil(lo / stepV) * stepV; v <= hi; v += stepV) { const y = Math.round(Y(v)) + 0.5; g.strokeStyle = '#18191c'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(plotW, y); g.stroke(); if (tagYs.some((t) => Math.abs(t - y) < 13)) continue; g.fillStyle = '#575d60'; g.fillText(lab(v), plotW + 8, y) }
    // time labels
    g.fillStyle = '#575d60'; g.textBaseline = 'alphabetic'
    const every = Math.max(1, Math.ceil(70 / slotW))
    for (let k = k0; k <= cs[cs.length - 1].k; k += every) { const x = X(k); if (x < 20 || x > plotW - 30) continue; const d = new Date(k * step * 1000); g.fillText(step < 60 ? clock(d).slice(3) : clock(d).slice(0, 5), x - 16, H - 5) }
    // candles
    for (const c of cs) {
      const x = X(c.k); if (x < -slotW || x > plotW) continue
      const col = c.c >= c.o ? UP : DN, bw = Math.max(1, slotW * 0.68)
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 1
      g.beginPath(); g.moveTo(Math.round(x) + 0.5, Y(c.h)); g.lineTo(Math.round(x) + 0.5, Y(c.l)); g.stroke()
      const y1 = Y(Math.max(c.o, c.c)), y2 = Y(Math.min(c.o, c.c)); g.fillRect(Math.round(x - bw / 2), y1, Math.round(bw), Math.max(1, y2 - y1))
    }
    // average lines + tags on the axis
    const tag = (v, text, col, dash) => {
      if (!v) return; const y = Math.round(Y(v)) + 0.5; if (y < padT - 2 || y > padT + plotH + 2) return
      if (dash) { g.save(); g.setLineDash([4, 4]); g.strokeStyle = col; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(0, y); g.lineTo(plotW, y); g.stroke(); g.restore() }
      g.font = '600 10.5px ' + (css.getPropertyValue('--ui').trim() || 'sans-serif'); const t = text ? text + ' ' + lab(v) : lab(v), tw = g.measureText(t).width + 10
      g.fillStyle = col; g.fillRect(W - tw - 2, y - 8, tw, 16); g.fillStyle = '#0a0a0a'; g.textBaseline = 'middle'; g.fillText(t, W - tw + 3, y + 0.5)
      if (text) { g.fillStyle = col; g.globalAlpha = 0.9; g.fillRect(W - tw - 2 - 3, y - 0.5, 3, 1); g.globalAlpha = 1 }
    }
    tag(T.avgSell, 'Avg sell', DN, true); tag(T.avgBuy, 'Avg buy', acc, true)
    const last = cs[cs.length - 1].c; tag(last, '', '#c8ccce', false)
    // B / S marks on your own trades
    const stack = {}
    for (const tr of S.trades.values()) {
      if (!tr.own || !tr.mc) continue
      const k = Math.floor(tr.t / 1000 / step), x = X(k); if (x < 0 || x > plotW) continue
      const n = (stack[k + (tr.buy ? 'b' : 's')] = (stack[k + (tr.buy ? 'b' : 's')] || 0) + 1) - 1
      const off = 12 + n * 13; let y = Y(tr.mc) + (tr.buy ? off : -off)
      if (y > padT + plotH - 7) y = Y(tr.mc) - off; if (y < padT + 7) y = Y(tr.mc) + off
      y = Math.min(padT + plotH - 7, Math.max(padT + 7, y))
      g.beginPath(); g.arc(x, y, 6.5, 0, Math.PI * 2); g.fillStyle = tr.buy ? acc : DN; g.fill()
      g.fillStyle = '#fff'; g.font = '700 9px ' + (css.getPropertyValue('--ui').trim() || 'sans-serif'); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(tr.buy ? 'B' : 'S', x, y + 0.5); g.textAlign = 'left'
    }
    const lc = cs[cs.length - 1], chg = cs[0].o ? ((lc.c - cs[0].o) / cs[0].o) * 100 : 0
    P.querySelector('#lvLeg').innerHTML = `<b>${esc(S.sym ? '$' + S.sym : 'MC')}</b>O ${lab(lc.o)} H ${lab(lc.h)} L ${lab(lc.l)} C ${lab(lc.c)} <span class="${chg >= 0 ? 'lvc-up' : 'lvc-dn'}">${chg >= 0 ? '+' : ''}${chg.toFixed(1)}%</span>`
    P.querySelector('#lvStep').textContent = (step < 60 ? step + 's' : step < 3600 ? step / 60 + 'm' : step / 3600 + 'h') + ' · market cap' + (unitUsd ? ' $' : ' SOL')
  }

  // ---------------------------------------------------------------- the loop: one timer, everything on its own rate
  async function loop() {
    const s = S; if (!s) return
    const now = Date.now(), slow = document.hidden ? 3 : 1
    if (now >= s.due.own) { s.due.own = now + 10000; const m = ownMap(); if (m.size !== s.own.size) { s.own = m; for (const tr of s.trades.values()) { const o = ownOf(tr); tr.own = o ? { addr: o.addr, name: o.name } : null } s.dirty.wal = s.dirty.head = s.dirty.chart = true; paintRows(true) } else s.own = m }
    if (now >= s.due.feed && !s.inflight.feed) { s.due.feed = now + 2000 * slow; feed(s) }
    if (now >= s.due.curve && !s.inflight.curve) { s.due.curve = now + 6000 * slow; curve(s) }
    if (now >= s.due.hold && !s.inflight.hold) { s.due.hold = now + 12000 * slow; holdings(s) }
    if (now >= s.due.bal && !s.inflight.bal) { s.due.bal = now + 15000 * slow; balances(s) }
    sniper()
    if (!document.hidden) requestAnimationFrame(() => { if (S !== s) return; s.dirty.head = true; paintHead(); paintWallets(); draw() })
  }
  async function feed(s) {
    s.inflight.feed = true
    try { const r = await (window.DzzLive?.source || source).poll(s.src); if (S !== s) return; s.polls++; s.feedErr = 0; if (r?.launchSlot != null && s.launchSlot == null) { s.launchSlot = r.launchSlot; persist() } if (r?.trades?.length) addTrades(r.trades); else if (s.polls === 1) paintRows(true) }
    catch { if (S === s) { s.feedErr++; s.due.feed = Date.now() + Math.min(15000, 2000 * 2 ** s.feedErr); if (s.feedErr === 3) paintRows(true) } }
    finally { s.inflight.feed = false }
  }
  async function curve(s) {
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
    q('lvAlert').innerHTML = `<div class="lv-al"><span class="lvc-ic">!</span><div class="lvc-tx"><strong>Outside wallets in your first block${only0 ? '' : 's'}: <b>${users.length} · ${fSol(solIn)} SOL</b></strong><small>${users.slice(0, 4).map((u) => esc(u.slice(0, 4) + '…' + u.slice(-4))).join(', ')}${users.length > 4 ? ` and ${users.length - 4} more` : ''} bought ${only0 ? 'in block 0' : 'in the first two blocks'}, right behind your launch.</small></div>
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
    if (!window.PumpLaunch?.[kind + 'Bundle']) return window.dzzToast?.('The launcher is still loading', true)
    addrs.forEach((a) => s.busy.add(a)); s.dirty.wal = true; paintWallets()
    const t = toast(`${label}: sending…`)
    try {
      const note = (k, sig) => { if (k === 'sent' && sig) t.set(`${Kind} sent`, { sig }) }
      const r = await PumpLaunch[kind + 'Bundle']({ mint: s.mint, wallets: list, ...speed(kind) }, note)
      const sig = r?.sigs?.[0]
      if (kind === 'sell' && !r?.sigs?.length) t.set('Nothing to sell in ' + (addrs.length === 1 ? s.own.get(addrs[0])?.name || 'that wallet' : 'those wallets'), { kind: 'err' })
      else t.set(`${Kind} confirmed${kind === 'sell' && r?.sold?.length ? ` · ${r.sold.length} wallet${r.sold.length === 1 ? '' : 's'}${r.sold[0]?.sol != null ? ', ≈◎' + fSol(r.sold.reduce((a, x) => a + (x.sol || 0), 0)) : ''}` : ''}`, { sig, kind: 'ok' })
      for (const a of addrs) s.track.add(a)
      if (S === s) { s.due.hold = Date.now() + 1200; s.due.bal = Date.now() + 1500; s.due.feed = 0 }
    } catch (e) { t.set(`${Kind} failed: ${errText(e)}`, { kind: 'err', sig: e?.sig }) }
    finally { addrs.forEach((a) => s.busy.delete(a)); s.dirty.wal = true; if (S === s) paintWallets() }
  }
  function buy(addr, solAmt) {
    const o = S.own.get(addr); if (!o?.secret) return
    const have = S.bal[addr]
    if (have != null && have < solAmt + 0.005) return toast(`Not enough SOL in ${o.name}: ◎${fSol(have)} (a buy of ${solAmt} needs about ${fSol(solAmt + 0.005)})`, { kind: 'err' })
    run('buy', [{ secret: o.secret, sol: solAmt }], `Buy ${solAmt} SOL from ${o.name}`, [addr])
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
    const valueSol = (s.snipers.sol * pct) / 100, perRaw = c.mcSol / SUPPLY
    const pool = [...new Set([...s.launchAddrs, ...s.track])].map((a) => s.own.get(a)).filter((o) => o?.secret && (s.hold[o.addr] || 0n) > 0n).sort((a, b) => (s.hold[b.addr] > s.hold[a.addr] ? 1 : -1))
    let left = BigInt(Math.floor(valueSol / perRaw)); const list = [], addrs = []
    for (const o of pool) { if (left <= 0n) break; const h = s.hold[o.addr], t = h < left ? h : left; list.push({ secret: o.secret, tokens: t.toString() }); addrs.push(o.addr); left -= t }
    if (!list.length) return toast('Nothing to sell: your launch wallets hold none of it', { kind: 'err' })
    run('sell', list, `Counter-sell ≈◎${fSol(valueSol)} (${pct}% of the snipers' ${fSol(s.snipers.sol)})`, addrs)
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
    if (e.target.id === 'lvSellAll') return sellAll()
    if (e.target.id === 'lvCfgB') { const c = cfg(), box = q('lvCfg'); box.hidden = !box.hidden; q('lvCfgBuy').value = c.buys.join(' '); q('lvCfgSell').value = c.sells.join(' '); return }
    if (!b) return
    const a = b.closest('tr[data-a]')?.dataset.a, act = b.dataset.act
    if (act === 'buy' && a) buy(a, +b.dataset.v)
    else if (act === 'sell' && a) sell([a], +b.dataset.v)
    else if (act === 'sellsec') { const sec = b.dataset.sec; sellAll(walletRows().rows.filter((r) => r.sec === sec).map((r) => r.o.addr)) }
    else if (act === 'more' || act === 'less') { s.showAll = act === 'more'; s.dirty.wal = true; paintWallets() }
    else if (act === 'copy') { const done = () => window.dzzToast?.('Address copied'); navigator.clipboard?.writeText(s.mint).then(done, () => (typeof copyText === 'function' ? copyText(s.mint).then(done) : null)) }
    else if (act === 'close') close()
    else if (act === 'dump') dump()
    else if (act === 'dev100') devSell(100)
    else if (act === 'devpct') devSell(q('lvDevPct').value)
    else if (act === 'counter') counterSell()
    else if (act === 'dismiss') { s.alertDone = true; persist(); q('lvAlert').innerHTML = '' }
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
  function hook() {
    const P_ = window.PumpLaunch; if (!P_ || P_._liveHooked) return; P_._liveHooked = true
    const symNow = () => ($('sym')?.value || '').trim().replace(/^\$+/, ''), nameNow = () => ($('name')?.value || '').trim()
    const wrap = (name) => { const f = P_[name]; if (!f) return; P_[name] = async (o, note) => {
      const grp = taskGroups()   // read before the launch: the draft goes to Launched once it is live
      const r = await f(o, note)
      try {
        if (r?.mint) {
          const devAddr = o?.signerSecret ? kpAddr(o.signerSecret) : (o?.owner || (typeof sol === 'string' ? sol : '')) + ''
          const picked = (window.DzzFB?.picked?.() || []).map((x) => x.w).filter((w) => w?.publicKey)
          const img = typeof r.image === 'string' && r.image.length < 2000 ? r.image : ''
          open(r.mint, { groups: grp, sym: symNow(), name: nameNow(), image: img, launch: true, createSig: r.signature || '', dev: devAddr ? { addr: devAddr, secret: o?.signerSecret || null } : null, launchAddrs: picked.map((w) => w.publicKey), extra: picked.map((w) => ({ addr: w.publicKey, name: w.name || short(w.publicKey), secret: w.secretKey || null })) })
          setTimeout(() => P?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300)
        }
      } catch {}
      return r
    } }
    wrap('launch'); wrap('launchFirstBlock')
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
    if (saved?.mint && Date.now() - (saved.at || 0) < 864e5) { const own = ownMapLite(); open(saved.mint, { ...saved, dev: saved.dev ? { addr: saved.dev.addr, secret: own.get(saved.dev.addr) || null } : null }) }
    else entries()
    setInterval(watch, 2000)
    const w = $('lxWork'); if (w) new MutationObserver(() => { if (S) place(); else entries() }).observe(w, { attributes: true, attributeFilter: ['hidden'] })
  }
  const ownMapLite = () => new Map(((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => w?.publicKey && w.secretKey).map((w) => [w.publicKey, w.secretKey]))
  addEventListener('DOMContentLoaded', () => setTimeout(init, 80))
  addEventListener('hashchange', () => { if (location.hash.startsWith('#launch')) setTimeout(() => { place(); if (S) { S.dirty.chart = S.dirty.wal = S.dirty.head = true; draw() } }, 60) })
  addEventListener('resize', () => { if (S) { S.dirty.chart = true } })

  window.DzzLive = { open: (mint, o) => open(mint, o || {}), close, source, state: () => S, _parseTx: parseTx }
})()
