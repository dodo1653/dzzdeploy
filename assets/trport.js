// dzz Trenches: the trading wallet and its portfolio (user 2026-12-22: "my port on the top right like Axiom", positions, trade
// history and PnL INSIDE the Trenches tab only, and instant trades without a Phantom popup).
//
// The trading wallet: Phantom (every trade asks Phantom to approve) or one of the dzz wallets on the Wallets page (its key is in
// this browser, so a trade is signed here and goes out instantly). Stored in localStorage 'dzz-tr-wallet' ('phantom' | address).
// This trading PnL is the Trenches' own: it never mixes with the launch PnL on the dashboard.
//
// Data:
//   open positions = Jupiter's PnL API (datapi /v1/pnl?addresses=): balance, value, cost basis, realized + unrealized per coin, over
//                    the wallet's whole history
//   trade history  = the wallet's own transactions read from Solana (getSignaturesForAddress + getTransaction): a transaction where
//                    the wallet's SOL went one way and exactly one coin the other is a trade. Parsed once, kept in localStorage.
//   daily PnL      = realized PnL of the sells in that history (average cost per coin, Jupiter's cost basis for coins bought before it)
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  const g = (name) => { try { return (0, eval)(name) } catch { return undefined } }   // the app page's script-level let / const
  const ls = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d } catch { return d } }
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
  const SOL_NATIVE = 'So11111111111111111111111111111111111111111', WSOL = 'So11111111111111111111111111111111111111112'
  const SOLM = '<img class="tp-sol" src="/assets/venues/sol.svg" alt="">'
  const fS = (v) => { v = +v || 0; const a = Math.abs(v); return a >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : a >= 100 ? v.toFixed(1) : a >= 1 ? v.toFixed(3) : a >= 0.001 ? v.toFixed(4) : a === 0 ? '0' : v.toPrecision(2) }
  const fU = (v) => { v = +v || 0; const a = Math.abs(v); return (v < 0 ? '-$' : '$') + (a >= 1e9 ? (a / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(1) + 'K' : a >= 1 ? a.toFixed(2) : a.toFixed(4)) }
  const fN = (v) => { v = +v || 0; const a = Math.abs(v); return a >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : a >= 1 ? v.toFixed(1) : v.toPrecision(3) }
  const sgn = (v, f = fS) => (v > 0 ? '+' : v < 0 ? '-' : '') + f(Math.abs(v))
  const ago = (t) => { const s = Math.max(0, Date.now() / 1000 - t); return s < 60 ? Math.round(s) + 's' : s < 3600 ? Math.round(s / 60) + 'm' : s < 86400 ? Math.round(s / 3600) + 'h' : Math.round(s / 86400) + 'd' }
  const dayKey = (t) => { const d = new Date(t * 1000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
  const solUsd = () => { const v = g('solUsd'); return typeof v === 'number' && v > 0 ? v : D.solUsd || 0 }

  // ---------------------------------------------------------------- the trading wallet
  const TW = 'dzz-tr-wallet'
  const dzzWallets = () => { try { return ((g('privGet')?.() || {}).wallets || []).filter((w) => w?.publicKey && Array.isArray(w.secretKey) && !w.bridge && !w.archived) } catch { return [] } }
  const phantomAddr = () => { const s = g('sol'); return (typeof s === 'string' && s) || window.dzzSolAddr?.() || '' }
  function tw() {
    const v = localStorage.getItem(TW) || ''
    if (v && v !== 'phantom') { const w = dzzWallets().find((x) => x.publicKey === v); if (w) return { addr: w.publicKey, secret: w.secretKey, name: w.name || 'dzz wallet', instant: true } }
    const ph = phantomAddr(), k = ph && dzzWallets().find((x) => x.publicKey === ph)
    if (k) return { addr: ph, secret: k.secretKey, name: 'Main wallet', instant: true }
    return { addr: ph, secret: null, name: 'Phantom', instant: false }
  }
  const OPS_JS = '/assets/walletops.js?v=lf1'
  let opsP = null
  const ops = () => window.DzzOps ? Promise.resolve(window.DzzOps) : (opsP ||= new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = OPS_JS; sc.onload = () => ok(window.DzzOps); sc.onerror = () => { opsP = null; no(new Error('could not load the wallet tools')) }; document.head.appendChild(sc) }))
  function phantomInstant() {
    closePop()
    let ph = phantomAddr()
    const back = document.createElement('div'); back.className = 'tp-sheetb'
    back.innerHTML = `<div class="tp-sheet" role="dialog" aria-modal="true">
      <div class="tp-sh"><b>Make your main wallet instant</b><button type="button" class="tp-x" data-x>×</button></div>
      <p>Phantom asks you to approve every transaction; no site can turn that off. To trade instantly from <b>${esc(ph ? short(ph) : 'your Phantom')}</b> itself, dzz needs its key in this browser, like your other dzz wallets.</p>
      <ol><li>In Phantom: Settings → your account → <b>Show Private Key</b>, then copy it.</li><li>Paste it below. dzz checks it belongs to ${esc(ph ? short(ph) : 'the connected wallet')} before keeping it.</li></ol>
      <label class="tp-key"><input type="password" id="tpKey" placeholder="Phantom private key" spellcheck="false" autocomplete="off"><button type="button" data-show>Show</button></label>
      <small class="tp-kerr" id="tpKerr"></small>
      <p class="tp-warn">The key stays in this browser only (never sent to dzz's servers), like every dzz wallet key. Anyone with this browser profile can trade from the wallet: only do this on your own computer.</p>
      <div class="tp-sf"><button type="button" class="tp-btn" data-x>Cancel</button><button type="button" class="tp-btn acc" data-go>Make instant</button></div></div>`
    document.body.append(back)
    const close = () => back.remove(), err = (t) => { $('tpKerr').textContent = t || '' }
    back.onclick = async (e) => {
      if (e.target === back || e.target.closest('[data-x]')) return close()
      if (e.target.closest('[data-show]')) { const i = $('tpKey'); i.type = i.type === 'password' ? 'text' : 'password'; return }
      if (!e.target.closest('[data-go]')) return
      if (!ph) { try { await g('connect')?.() } catch {} ph = phantomAddr(); if (!ph) return err('Connect Phantom first.') }
      let w; try { w = (await ops()).fromKeyText($('tpKey').value.trim()) } catch { return err('That is not a Solana private key.') }
      if (w.publicKey !== ph) return err(`That key is for ${short(w.publicKey)}, not your connected ${short(ph)}.`)
      const p = g('privGet')?.() || { vault: null, wallets: [] }, have = p.wallets.find((x) => x.publicKey === ph)
      if (have) { have.secretKey = w.secretKey; have.localOnly = true; delete have.archived } else p.wallets.unshift({ ...w, at: Date.now(), imported: true, localOnly: true, name: 'Main wallet' })
      g('privSet')?.(p); $('tpKey').value = ''; close(); setTw('phantom')
      window.dzzToast?.(`Main wallet ${short(ph)} is instant now: trades sign here, no Phantom popup.`)
    }
    setTimeout(() => $('tpKey')?.focus(), 30)
  }
  let autoTried = false
  async function autoPick() {
    if (autoTried || localStorage.getItem(TW)) return; autoTried = true
    const ws = dzzWallets(); if (!ws.length) return
    const named = ws.find((w) => /^trading$/i.test(w.name || '')); if (named) return setTw(named.publicKey, true)
    try {
      const m = await window.DzzTrenches?.balances?.(ws.map((w) => w.publicKey)); if (!m) return
      const best = ws.map((w) => [w, +m[w.publicKey] || 0]).sort((a, b) => b[1] - a[1])[0]
      if (best && best[1] >= 0.01 && !localStorage.getItem(TW)) { setTw(best[0].publicKey, true); window.dzzToast?.(`Instant trades on: ${best[0].name || 'dzz wallet'} ${short(best[0].publicKey)} (${fS(best[1])} SOL). Change it on the wallet chip.`) }
    } catch {}
  }
  function setTw(v) { try { localStorage.setItem(TW, v) } catch {} D.addr = null; dispatchEvent(new Event('dzz-trwallet')); paintChip(); if (shown) load(true) }
  async function newTrading() {
    const W = await g('walL')?.(); if (!W?.newSol) return window.dzzToast?.('The wallet tools are still loading, try again in a moment', true)
    const p = g('privGet')?.() || { vault: null, wallets: [] }, w = { ...W.newSol(), at: Date.now(), name: 'Trading' }
    p.wallets.unshift(w); g('privSet')?.(p); setTw(w.publicKey)
    window.dzzToast?.(`Trading wallet ${short(w.publicKey)} made. Fund it from Wallets (Fund, Private or Plain), then trades go out instantly.`)
  }
  async function actual(sig, addr) {
    for (let i = 0; i < 8; i++) {
      try { const tx = await rpc('getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]); if (tx) return parse(tx, addr, sig) || null } catch {}
      await new Promise((r) => setTimeout(r, 700))
    }
    return null
  }
  window.DzzTrWallet = { get: tw, set: setTw, addr: () => tw().addr, make: newTrading, pop: (a) => walletPop(a), actual, makeMainInstant: () => phantomInstant() }

  // ---------------------------------------------------------------- data
  const D = { addr: null, at: 0, sol: null, pos: [], hist: [], meta: {}, busy: false, err: '', solUsd: 0, histAt: 0 }
  const rpcUrls = () => { const u = g('st')?.settings?.rpc; return [...(u && !/\/api\/h\/rpc/.test(u) ? [u] : []), 'https://solana-rpc.publicnode.com', '/api/h/rpc'] }
  async function rpc(method, params) {
    let last
    for (const u of rpcUrls()) {
      try { const j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(12000) })).json(); if (j.error) throw new Error(j.error.message); return j.result } catch (e) { last = e }
    }
    throw last || new Error('Solana RPC is not answering')
  }
  async function meta(mints) {
    const need = [...new Set(mints)].filter((m) => m && !D.meta[m]); for (let i = 0; i < need.length; i += 50) {
      try { const l = await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + need.slice(i, i + 50).join(','))).json(); for (const t of l || []) D.meta[t.id] = { sym: t.symbol, name: t.name, icon: t.icon, usd: t.usdPrice, mc: t.mcap, sup: t.totalSupply || (t.mcap && t.usdPrice ? t.mcap / t.usdPrice : 0) } } catch {}
    }
  }
  async function positions(addr) {
    const j = await (await fetch('https://datapi.jup.ag/v1/pnl?addresses=' + addr, { signal: AbortSignal.timeout(15000) })).json(), d = j?.[addr] || {}
    D.sol = d[SOL_NATIVE]?.balance?.balance ?? null
    const wsolUsd = d[WSOL]?.price?.usdPrice; if (wsolUsd) D.solUsd = wsolUsd
    const out = []
    for (const [m, v] of Object.entries(d)) {
      if (m === SOL_NATIVE || m === WSOL || !v.balance || !(v.balance.balance > 0)) continue
      const p = v.pnl || {}, val = v.balance.balanceValueNative || 0
      if (val < 0.00005 && !(p.boughtValueNative > 0)) continue                       // dust and airdropped spam
      out.push({ m, amt: v.balance.balance, val, valUsd: v.balance.balanceValue || 0, avg: p.averageCost || 0, bought: p.boughtValueNative || 0, sold: p.soldValueNative || 0, real: p.realizedPnlNative || 0, unreal: p.unrealizedPnlNative ?? (p.boughtValueNative ? val - (p.size || 0) * (p.averageCostNative || 0) : 0), total: p.totalPnlNative ?? null, pct: p.totalPnlPercentageNative ?? p.totalPnlPercentage ?? null, first: p.firstActiveTime ? Date.parse(p.firstActiveTime) / 1000 : 0, avgNative: p.averageCostNative || 0 })
    }
    out.sort((a, b) => b.val - a.val); return out
  }
  // a transaction where the wallet's SOL moved one way and exactly one coin the other way = a trade
  function parse(tx, addr, sig) {
    if (!tx || tx.meta?.err) return 0
    const keys = tx.transaction.message.accountKeys.map((k) => k.pubkey || k), i = keys.indexOf(addr); if (i < 0) return 0
    let lam = tx.meta.postBalances[i] - tx.meta.preBalances[i]
    const dt = {}, add = (b, s) => { for (const x of b || []) if (x.owner === addr) { const v = +(x.uiTokenAmount?.uiAmountString ?? x.uiTokenAmount?.uiAmount ?? 0); dt[x.mint] = (dt[x.mint] || 0) + s * v } }
    add(tx.meta.preTokenBalances, -1); add(tx.meta.postTokenBalances, 1)
    if (dt[WSOL]) { lam += Math.round(dt[WSOL] * 1e9); delete dt[WSOL] }
    const ch = Object.entries(dt).filter(([, v]) => Math.abs(v) > 1e-12)
    if (ch.length !== 1 || !lam) return 0
    const [m, d] = ch[0]; if ((d > 0) === (lam > 0)) return 0
    return { s: sig, t: tx.blockTime || 0, m, side: d > 0 ? 'b' : 's', sol: Math.abs(lam) / 1e9, tok: Math.abs(d) }
  }
  async function history(addr) {
    const key = 'dzz-trh:' + addr, c = ls(key, { seen: {}, list: [] })
    const sigs = (await rpc('getSignaturesForAddress', [addr, { limit: 100 }])) || []
    const todo = sigs.filter((x) => !x.err && !(x.signature in c.seen)).slice(0, 60)
    for (let i = 0; i < todo.length; i += 4) {
      await Promise.all(todo.slice(i, i + 4).map(async (x) => {
        try { const tx = await rpc('getTransaction', [x.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 1, commitment: 'confirmed' }]); const r = parse(tx, addr, x.signature); c.seen[x.signature] = 1; if (r) c.list.push(r) } catch {}
      }))
    }
    for (const x of sigs) if (x.err) c.seen[x.signature] = 1
    c.list.sort((a, b) => b.t - a.t); c.list = c.list.slice(0, 400)
    const keep = new Set(sigs.map((x) => x.signature)); for (const r of c.list) keep.add(r.s); for (const k of Object.keys(c.seen)) if (!keep.has(k)) delete c.seen[k]
    lsSet(key, c); return c.list
  }
  // realized PnL of each sell (average cost per coin, oldest first; a coin bought before the history window takes Jupiter's cost)
  function realize(list) {
    const book = {}, out = new Map(), pos = new Map(D.pos.map((p) => [p.m, p]))
    for (const r of [...list].sort((a, b) => a.t - b.t)) {
      const b = book[r.m] ||= { q: 0, c: 0 }
      if (r.side === 'b') { b.q += r.tok; b.c += r.sol; continue }
      let cost
      if (b.q > 0) { const f = Math.min(1, r.tok / b.q); cost = b.c * f; b.c -= cost; b.q = Math.max(0, b.q - r.tok) } else if (pos.get(r.m)?.avgNative) cost = r.tok * pos.get(r.m).avgNative
      out.set(r.s, cost == null ? null : r.sol - cost)
    }
    return out
  }
  async function load(force) {
    const w = tw(); if (!w.addr) { D.addr = null; D.err = 'connect'; paintAll(); return }
    if (D.busy || (!force && D.addr === w.addr && Date.now() - D.at < 20000)) return
    D.busy = true; if (D.addr !== w.addr) { D.addr = w.addr; D.pos = []; D.hist = []; D.sol = null } D.err = ''; paintAll()
    try {
      D.pos = await positions(w.addr); D.at = Date.now()
      await meta(D.pos.map((p) => p.m)); paintAll()
      if (shown || force || Date.now() - D.histAt > 60000) { D.hist = await history(w.addr); D.histAt = Date.now(); await meta(D.hist.map((r) => r.m)) }
    } catch (e) { D.err = String(e.message || e).slice(0, 140) } finally { D.busy = false; paintAll() }
  }

  // ---------------------------------------------------------------- figures
  function figures(days) {
    const since = days ? Date.now() / 1000 - days * 86400 : 0, R = realize(D.hist)
    let real = 0, vol = 0, n = 0, wins = 0, sells = 0
    for (const r of D.hist) { if (r.t < since) continue; n++; vol += r.sol; if (r.side === 's') { const v = R.get(r.s); if (v != null) { real += v; sells++; if (v > 0) wins++ } } }
    const unreal = D.pos.reduce((a, p) => a + (p.unreal || 0), 0), held = D.pos.reduce((a, p) => a + p.val, 0)
    return { real, unreal, total: real + unreal, vol, n, wins, sells, held, R }
  }
  function today() { const f = figures(1); return f.real }

  // ---------------------------------------------------------------- the chip (top right of Trenches and of the coin page)
  function chipHtml() {
    const w = tw(), t = D.addr === w.addr ? today() : 0, bal = D.addr === w.addr && D.sol != null ? D.sol : null, held = D.addr === w.addr ? D.pos.reduce((a, p) => a + p.val, 0) : 0
    return `<span class="tp-dot ${w.instant ? 'i' : ''}" title="${w.instant ? 'Instant: trades are signed in this page' : 'Phantom approves every trade'}"></span><span class="tp-n">${esc(w.addr ? w.name : 'Connect')}</span>${w.addr ? `<b>${SOLM}${bal != null ? fS(bal) : '…'}</b>${held > 0.0005 ? `<span class="tp-h" title="Open positions">+${fS(held)}</span>` : ''}<span class="tp-d ${t > 0 ? 'g' : t < 0 ? 'r' : ''}" title="Realized PnL today">${t ? sgn(t) : '0'}</span>` : ''}<svg class="tp-cv" viewBox="0 0 16 16"><path d="M4 6l4 4 4-4"/></svg>`
  }
  function paintChip() { document.querySelectorAll('.tp-chip').forEach((b) => (b.innerHTML = chipHtml())) }
  function mountChip() {
    const top = document.querySelector('#trx .trx-top'), st = $('trxSt')
    if (top && !top.querySelector('.tp-chip')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'tp-chip'; b.onclick = (e) => walletPop(e.currentTarget); (st || top.lastChild).before(b) }
    const hd = document.querySelector('#cx .cx-hact')
    if (hd && !hd.querySelector('.tp-chip')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'tp-chip'; b.onclick = (e) => walletPop(e.currentTarget); hd.prepend(b) }
    // the coin page's own wallet line opens the same picker
    const cw = $('cxWal'); if (cw && !cw.dataset.tp) { cw.dataset.tp = '1'; cw.addEventListener('click', (e) => { e.stopImmediatePropagation(); walletPop(cw) }, true) }
    paintChip()
  }

  // ---------------------------------------------------------------- the wallet picker
  let pop = null
  function closePop() { pop?.remove(); pop = null }
  async function walletPop(anchor) {
    if (pop) return closePop()
    const w = tw(), ws = dzzWallets(), ph = phantomAddr()
    pop = document.createElement('div'); pop.className = 'tp-pop'
    const row = (v, name, addr, sub, on) => `<button type="button" class="tp-w${on ? ' on' : ''}" data-v="${esc(v)}"><span class="tp-dot ${sub === 'instant' ? 'i' : ''}"></span><span class="tp-wn"><b>${esc(name)}</b><small>${esc(addr ? short(addr) : 'not connected')} · ${sub}</small></span><span class="tp-wb" data-bal="${esc(addr)}"></span></button>`
    pop.innerHTML = `<div class="tp-ph"><span>Trading wallet</span><button type="button" class="tp-x" data-x>×</button></div>
      <div class="tp-ws">${row('phantom', tw().name === 'Main wallet' ? 'Main wallet' : 'Phantom', ph, ph && dzzWallets().some((x) => x.publicKey === ph) ? 'instant' : 'approve each trade', !!ph && w.addr === ph)}${ws.filter((x) => x.publicKey !== ph).map((x) => row(x.publicKey, x.name || 'dzz wallet', x.publicKey, 'instant', w.instant && w.addr === x.publicKey)).join('')}</div>
      ${ph && !dzzWallets().some((x) => x.publicKey === ph) ? '<button type="button" class="tp-mk" data-mk>Make my main wallet instant</button>' : ''}
      <div class="tp-pf"><button type="button" data-new>+ New wallet</button><button type="button" data-port>Portfolio</button><a href="#wallets">Fund</a></div>
      <p class="tp-note">A dzz wallet's key is in this browser, so its trades are signed here and go out with no popup. Phantom asks you to approve each one.</p>`
    document.body.append(pop)
    const r = anchor.getBoundingClientRect(); pop.style.top = Math.min(innerHeight - 20, r.bottom + 6) + 'px'; pop.style.left = Math.max(8, Math.min(innerWidth - 328, r.right - 320)) + 'px'
    pop.onclick = (e) => {
      if (e.target.closest('[data-x]')) return closePop()
      const b = e.target.closest('[data-v]'); if (b) { setTw(b.dataset.v); if (b.dataset.v === 'phantom' && !phantomAddr()) g('connect')?.().then(() => { paintChip(); load(true) }).catch(() => {}); closePop(); return }
      if (e.target.closest('[data-new]')) { closePop(); newTrading(); return }
      if (e.target.closest('[data-mk]')) return phantomInstant()
      if (e.target.closest('[data-port]')) { closePop(); openPort(); return }
      if (e.target.closest('a')) closePop()
    }
    const addrs = [ph, ...ws.map((x) => x.publicKey)].filter(Boolean)
    try { const m = await window.DzzTrenches?.balances?.(addrs); if (m && pop) pop.querySelectorAll('[data-bal]').forEach((el) => { const v = m[el.dataset.bal]; if (v != null) el.innerHTML = SOLM + fS(v) }) } catch {}
  }
  document.addEventListener('pointerdown', (e) => { if (pop && !pop.contains(e.target) && !e.target.closest('.tp-chip,#cxWal')) closePop() }, true)
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop() })

  // ---------------------------------------------------------------- the Portfolio tab
  let shown = false, ptab = ls('dzz-tp-tab', 'pos'), per = ls('dzz-tp-per', 7)
  function openPort() { if (!/^#trenches/.test(location.hash)) location.hash = '#trenches'; setTimeout(() => document.querySelector('#trxTabs [data-tab="port"]')?.click(), 60) }
  function show(on) { shown = !!on; if (on) { paint(); load(Date.now() - D.histAt > 30000) } }
  function coinCell(m) {
    const t = D.meta[m] || window.DzzTrenches?.token?.(m) || {}, sym = t.sym || t.symbol || short(m), icon = t.icon || ''
    return `<span class="tp-coin">${icon ? `<img src="${esc(icon)}" alt="" loading="lazy">` : `<i>${esc(String(sym).slice(0, 1))}</i>`}<span><b>${esc(sym)}</b><small>${esc(t.name || '')}</small></span></span>`
  }
  const pnlCls = (v) => (v > 0 ? 'g' : v < 0 ? 'r' : '')
  function paint() {
    const el = $('trxPort'); if (!el || !shown) return
    const w = tw(), f = figures(per || 0), su = solUsd() || D.solUsd || 0
    if (!w.addr) { el.innerHTML = `<div class="tp-empty"><b>No trading wallet</b><small>Connect Phantom, or make a dzz trading wallet for instant trades.</small><div><button type="button" class="tp-btn" data-conn>Connect Phantom</button><button type="button" class="tp-btn acc" data-new>New trading wallet</button></div></div>`; return }
    const stat = (k, v, cls = '', sub = '') => `<div class="tp-st"><span>${k}</span><b class="${cls}">${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`
    const usd = (v) => (su ? fU(v * su) : '')
    el.innerHTML = `<div class="tp-head">
        <div class="tp-who"><span class="tp-dot ${w.instant ? 'i' : ''}"></span><b>${esc(w.name)}</b><code>${esc(short(w.addr))}</code><span class="tp-tag">${w.instant ? 'Instant' : 'Approve each'}</span><button type="button" class="tp-lnk" data-pick>Change</button></div>
        <div class="tp-per">${[[1, '1D'], [7, '7D'], [30, '30D'], [0, 'All']].map(([d, l]) => `<button type="button" data-per="${d}"${per === d ? ' class="on"' : ''}>${l}</button>`).join('')}</div>
        <button type="button" class="tp-ib" data-re title="Refresh">${D.busy ? 'Reading…' : 'Refresh'}</button>
      </div>
      <div class="tp-stats">
        ${stat('Balance', D.sol != null ? SOLM + fS(D.sol) : '…', '', D.sol != null ? usd(D.sol) : '')}
        ${stat('Positions', SOLM + fS(f.held), '', usd(f.held) + ` · ${D.pos.length} open`)}
        ${stat('Unrealized PnL', SOLM + sgn(f.unreal), pnlCls(f.unreal), usd(f.unreal))}
        ${stat('Realized PnL', SOLM + sgn(f.real), pnlCls(f.real), per ? `last ${per === 1 ? '24 h' : per + ' days'}` : 'all history read')}
        ${stat('Trades', String(f.n), '', `${f.sells ? Math.round((f.wins / f.sells) * 100) + '% winning sells · ' : ''}${fS(f.vol)} SOL volume`)}
      </div>
      <div class="tp-tabs">${[['pos', 'Active positions', D.pos.length], ['hist', 'History', D.hist.length], ['pnl', 'PnL']].map(([k, l, n]) => `<button type="button" data-pt="${k}"${ptab === k ? ' class="on"' : ''}>${l}${n != null ? ` <small>${n}</small>` : ''}</button>`).join('')}<span class="tp-sp"></span>${D.err && D.err !== 'connect' ? `<span class="tp-err">${esc(D.err)}</span>` : ''}</div>
      <div class="tp-body">${ptab === 'pos' ? posTable(su) : ptab === 'hist' ? histTable(f.R, su) : pnlView()}</div>`
  }
  function posTable(su) {
    if (!D.pos.length) return `<div class="tp-empty"><b>${D.busy ? 'Reading positions…' : 'No open positions'}</b><small>${D.busy ? '' : 'Coins this wallet holds show here with their cost and PnL.'}</small></div>`
    return `<table class="tp-tbl"><thead><tr><th>Token</th><th>Holding</th><th>Bought</th><th>Sold</th><th>Avg entry</th><th>Unrealized</th><th>Total PnL</th><th></th></tr></thead><tbody>${D.pos.map((p) => {
      const t = D.meta[p.m] || {}, entry = p.avg && t.sup ? fU(p.avg * t.sup) : '—', tot = p.total ?? p.real + p.unreal, pct = p.bought ? (tot / p.bought) * 100 : null
      return `<tr data-m="${esc(p.m)}"><td>${coinCell(p.m)}</td><td><b>${SOLM}${fS(p.val)}</b><small>${fN(p.amt)}${su ? ' · ' + fU(p.val * su) : ''}</small></td><td class="g"><b>${SOLM}${fS(p.bought)}</b></td><td class="r"><b>${SOLM}${fS(p.sold)}</b></td><td>${entry}<small>MC</small></td>
        <td class="${pnlCls(p.unreal)}"><b>${SOLM}${sgn(p.unreal)}</b></td><td class="${pnlCls(tot)}"><b>${SOLM}${sgn(tot)}</b>${pct != null ? `<small>${sgn(pct, (v) => v.toFixed(1))}%</small>` : ''}</td>
        <td class="tp-act"><button type="button" data-sell="50" data-m="${esc(p.m)}">50%</button><button type="button" data-sell="100" data-m="${esc(p.m)}">Sell all</button></td></tr>`
    }).join('')}</tbody></table>`
  }
  function histTable(R, su) {
    if (!D.hist.length) return `<div class="tp-empty"><b>${D.busy ? 'Reading the wallet\'s trades from Solana…' : 'No trades yet'}</b><small>${D.busy ? 'The first read takes a few seconds; later ones only read what is new.' : 'Buys and sells from this wallet show here, read from the chain.'}</small></div>`
    return `<table class="tp-tbl"><thead><tr><th>Time</th><th>Type</th><th>Token</th><th>Amount</th><th>Tokens</th><th>Price (MC)</th><th>PnL</th><th></th></tr></thead><tbody>${D.hist.map((r) => {
      const t = D.meta[r.m] || {}, mc = su && t.sup && r.tok ? fU((r.sol / r.tok) * t.sup * su) : '—', pl = r.side === 's' ? R.get(r.s) : undefined
      return `<tr data-m="${esc(r.m)}"><td title="${esc(new Date(r.t * 1000).toLocaleString())}">${ago(r.t)}</td><td><span class="tp-sd ${r.side === 'b' ? 'g' : 'r'}">${r.side === 'b' ? 'Buy' : 'Sell'}</span></td><td>${coinCell(r.m)}</td><td><b>${SOLM}${fS(r.sol)}</b>${su ? `<small>${fU(r.sol * su)}</small>` : ''}</td><td>${fN(r.tok)}</td><td>${mc}</td>
        <td class="${pl == null ? '' : pnlCls(pl)}">${pl === undefined ? '' : pl == null ? '—' : '<b>' + SOLM + sgn(pl) + '</b>'}</td><td><a class="tp-tx" href="https://solscan.io/tx/${esc(r.s)}" target="_blank" rel="noopener" title="View on Solscan">↗</a></td></tr>`
    }).join('')}</tbody></table>`
  }
  function pnlView() {
    const R = realize(D.hist), days = []
    for (let i = 29; i >= 0; i--) { const t = Date.now() / 1000 - i * 86400; days.push({ k: dayKey(t), t, v: 0, n: 0 }) }
    const by = new Map(days.map((d) => [d.k, d]))
    for (const r of D.hist) { const d = by.get(dayKey(r.t)); if (!d) continue; d.n++; if (r.side === 's') { const v = R.get(r.s); if (v != null) d.v += v } }
    const max = Math.max(0.0001, ...days.map((d) => Math.abs(d.v)))
    const coins = new Map(); for (const r of D.hist) { if (r.side !== 's') continue; const v = R.get(r.s); if (v == null) continue; coins.set(r.m, (coins.get(r.m) || 0) + v) }
    const ranked = [...coins.entries()].sort((a, b) => b[1] - a[1]), best = ranked.filter((x) => x[1] > 0).slice(0, 5), worst = ranked.filter((x) => x[1] < 0).slice(-5).reverse()
    const list = (l) => l.length ? l.map(([m, v]) => `<div class="tp-rk" data-m="${esc(m)}">${coinCell(m)}<b class="${pnlCls(v)}">${SOLM}${sgn(v)}</b></div>`).join('') : '<small class="tp-none">None yet</small>'
    return `<div class="tp-pnl"><div class="tp-bars-w"><div class="tp-cap">Realized PnL per day · last 30 days</div><div class="tp-bars">${days.map((d) => `<div class="tp-bar" title="${esc(d.k)} · ${d.n} trade${d.n === 1 ? '' : 's'} · ${sgn(d.v)} SOL"><i class="${d.v >= 0 ? 'g' : 'r'}" style="height:${Math.max(d.v ? 2 : 0, (Math.abs(d.v) / max) * 48).toFixed(1)}%;${d.v >= 0 ? 'bottom:50%' : 'top:50%'}"></i></div>`).join('')}</div><div class="tp-ax"><span>${days[0].k.slice(5)}</span><span>today</span></div></div>
      <div class="tp-rks"><div><div class="tp-cap">Best coins</div>${list(best)}</div><div><div class="tp-cap">Worst coins</div>${list(worst)}</div></div></div>`
  }
  function paintAll() { paintChip(); if (shown) paint() }
  // clicks inside the Portfolio tab
  document.addEventListener('click', async (e) => {
    const el = e.target.closest?.('#trxPort'); if (!el) return
    if (e.target.closest('[data-pick]')) return walletPop(e.target.closest('[data-pick]'))
    if (e.target.closest('[data-new]')) return newTrading()
    if (e.target.closest('[data-conn]')) { try { await g('connect')?.() } catch {} return load(true) }
    if (e.target.closest('[data-re]')) return load(true)
    const pb = e.target.closest('[data-per]'); if (pb) { per = +pb.dataset.per; lsSet('dzz-tp-per', per); return paint() }
    const tb = e.target.closest('[data-pt]'); if (tb) { ptab = tb.dataset.pt; lsSet('dzz-tp-tab', ptab); return paint() }
    const sb = e.target.closest('[data-sell]'); if (sb) { e.stopPropagation(); return sellFrom(sb.dataset.m, +sb.dataset.sell, sb) }
    if (e.target.closest('a')) return
    const row = e.target.closest('[data-m]'); if (row) window.DzzTrenches?.open?.(row.dataset.m)
  })
  // Sell 50% / Sell all straight from a position, with the trading wallet
  async function sellFrom(mint, pct, btn) {
    const T = window.DzzTrenches, w = tw(), sym = D.meta[mint]?.sym ? '$' + D.meta[mint].sym : short(mint)
    if (!w.addr) return T?.toast?.('Pick a trading wallet first', 't-err')
    btn.disabled = true
    const tt = T?.toast?.(`Selling ${pct}% of ${sym}${w.instant ? '' : '… approve in Phantom'}`, 't-pend', 90000)
    try {
      let eng = window.PumpLaunch
      try { const v = await window.DzzTrade?.venueOf?.(mint); if (v?.venue === 'meteora-dbc') eng = await window.DzzTrade.loadMeteora() } catch {}
      const r = await eng.swapWallet({ owner: w.addr, mint, side: 'sell', pct, ...(w.secret ? { signerSecret: w.secret } : {}) }, (k, sig) => { if (k === 'sent' && sig) tt?.set?.(`Sell sent · ${sym}`, 't-pend', { sig }) })
      tt?.set?.(`Sold · ${sym} · ${fS(r.sol)} SOL`, 't-ok', { sig: r.sig, ttl: 10000 })
      const got = await actual(r.sig, w.addr).catch(() => null); T?.ledger?.(mint, 's', got?.sol || r.sol)
      if (got) tt?.set?.(`Sold · ${sym} · ${fS(got.sol)} SOL received`, 't-ok', { sig: r.sig, ttl: 10000 })
    } catch (e) { let m = String(e?.message || e); if (/User rejected|rejected the request/i.test(m)) m = 'cancelled in the wallet'; tt?.set?.(`Sell failed · ${sym}: ${m.slice(0, 120)}`, 't-err', { ttl: 12000 }) }
    finally { btn.disabled = false; setTimeout(() => load(true), 2500) }
  }
  // a trade anywhere in Trenches refreshes the figures shortly after
  addEventListener('dzz-trade', () => setTimeout(() => load(true), 2500))

  // ---------------------------------------------------------------- styles
  const css = document.createElement('style')
  css.textContent = `
.tp-sol { width: 12px; height: 12px; vertical-align: -1px; margin-right: 3px; }
.tp-chip { display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 10px 0 11px; border: 1px solid #26262b; border-radius: 8px; background: #141418; color: #e6e7ea; font: 500 12.5px var(--ui); cursor: pointer; white-space: nowrap; }
.tp-chip:hover { border-color: #34343a; background: #18181c; } .tp-chip .tp-n { color: #a1a3a8; max-width: 110px; overflow: hidden; text-overflow: ellipsis; }
.tp-chip b { display: inline-flex; align-items: center; font: 600 12.5px var(--mono); font-variant-numeric: tabular-nums; } .tp-chip .tp-h { font: 500 11.5px var(--mono); color: #a1a3a8; }
.tp-chip .tp-d { padding-left: 8px; border-left: 1px solid #26262b; font: 500 11.5px var(--mono); color: #6f727a; } .tp-chip .tp-d.g { color: #2fd189; } .tp-chip .tp-d.r { color: #f2546a; }
.tp-cv { width: 12px; height: 12px; fill: none; stroke: #6f727a; stroke-width: 1.6; }
.tp-dot { width: 7px; height: 7px; border-radius: 50%; background: #6f727a; flex: none; } .tp-dot.i { background: #2fd189; box-shadow: 0 0 0 3px rgba(47,209,137,.15); }
.cx-hact .tp-chip { height: 28px; margin-right: 6px; }
.tp-pop { position: fixed; z-index: 200; width: 320px; padding: 6px; border: 1px solid #2c2c31; border-radius: 10px; background: #141418; box-shadow: 0 24px 60px -20px #000; color: #e6e7ea; font: 400 12.5px var(--ui); }
.tp-ph { display: flex; align-items: center; justify-content: space-between; padding: 6px 8px 8px; color: #6f727a; font: 500 11px var(--ui); letter-spacing: .06em; text-transform: uppercase; }
.tp-x { border: 0; background: none; color: #6f727a; font-size: 16px; cursor: pointer; line-height: 1; } .tp-x:hover { color: #e6e7ea; }
.tp-ws { display: grid; gap: 2px; max-height: 300px; overflow: auto; }
.tp-w { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px; border: 1px solid transparent; border-radius: 7px; background: none; color: inherit; text-align: left; cursor: pointer; font: inherit; }
.tp-w:hover { background: #1b1b20; } .tp-w.on { border-color: #2c2c31; background: #1b1b20; }
.tp-wn { flex: 1; min-width: 0; display: grid; } .tp-wn b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tp-wn small { color: #6f727a; font: 400 11.5px var(--mono); }
.tp-wb { font: 500 12px var(--mono); color: #a1a3a8; display: inline-flex; align-items: center; }
.tp-pf { display: flex; gap: 6px; padding: 8px 4px 4px; border-top: 1px solid #222227; margin-top: 6px; }
.tp-pf button, .tp-pf a { flex: 1; height: 28px; border: 1px solid #26262b; border-radius: 6px; background: #18181c; color: #c8ccce; font: 500 12px var(--ui); cursor: pointer; display: grid; place-items: center; text-decoration: none; }
.tp-pf button:hover, .tp-pf a:hover { color: #fff; border-color: #34343a; }
.tp-mk { display: block; width: calc(100% - 8px); margin: 6px 4px 0; height: 32px; border: 1px solid rgba(47,209,137,.35); border-radius: 7px; background: rgba(47,209,137,.1); color: #2fd189; font: 600 12.5px var(--ui); cursor: pointer; } .tp-mk:hover { background: rgba(47,209,137,.18); }
.tp-sheetb { position: fixed; inset: 0; z-index: 300; display: grid; place-items: center; padding: 16px; background: rgba(4,4,6,.6); backdrop-filter: blur(6px); }
.tp-sheet { width: min(460px, 100%); padding: 20px; border: 1px solid rgba(255,255,255,.08); border-radius: 16px; background: #111113; box-shadow: 0 40px 100px -30px #000; color: #e6e7ea; font: 400 13.5px/1.55 var(--ui); }
.tp-sh { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; } .tp-sh b { font: 600 17px var(--head); }
.tp-sheet p { margin: 0 0 10px; color: #a1a3a8; } .tp-sheet p b { color: #e6e7ea; } .tp-sheet ol { margin: 0 0 12px; padding-left: 18px; color: #a1a3a8; } .tp-sheet ol b { color: #e6e7ea; }
.tp-key { display: flex; gap: 6px; height: 44px; padding: 4px 4px 4px 12px; border: 1px solid rgba(255,255,255,.1); border-radius: 10px; background: #0a0a0c; align-items: center; } .tp-key:focus-within { border-color: rgba(47,209,137,.5); }
.tp-key input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: #f0f5f5; font: 500 13px var(--mono); } .tp-key button { height: 34px; padding: 0 11px; border: 1px solid rgba(255,255,255,.08); border-radius: 7px; background: #18181b; color: #c8ccce; font: 500 12px var(--ui); cursor: pointer; }
.tp-kerr { display: block; min-height: 16px; margin: 6px 0 4px; color: #f2546a; font-size: 12px; } .tp-warn { font-size: 12px !important; color: #7d8085 !important; }
.tp-sf { display: flex; gap: 8px; margin-top: 14px; } .tp-sf .tp-btn { flex: 1; height: 40px; border-radius: 10px; }
.tp-note { margin: 6px 6px 4px; color: #6f727a; font-size: 11.5px; line-height: 1.45; }
.trx-port { display: flex; flex-direction: column; gap: 0; border: 1px solid #222227; border-radius: 4px; background: rgba(16,16,20,.82); min-height: 0; overflow: hidden; }
.tp-head { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-bottom: 1px solid #1f1f24; flex-wrap: wrap; }
.tp-who { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 0; } .tp-who b { font: 600 14px var(--ui); } .tp-who code { color: #6f727a; font: 400 12px var(--mono); }
.tp-tag { padding: 2px 7px; border-radius: 4px; background: #1c1c21; color: #a1a3a8; font: 500 11px var(--ui); }
.tp-lnk { border: 0; background: none; color: #8ab4ff; font: 500 12px var(--ui); cursor: pointer; padding: 0; }
.tp-per { display: inline-flex; border: 1px solid #26262b; border-radius: 6px; overflow: hidden; } .tp-per button { height: 26px; padding: 0 10px; border: 0; background: none; color: #6f727a; font: 500 12px var(--mono); cursor: pointer; } .tp-per button.on { background: #1f1f24; color: #e6e7ea; }
.tp-ib { height: 26px; padding: 0 10px; border: 1px solid #26262b; border-radius: 6px; background: none; color: #a1a3a8; font: 500 12px var(--ui); cursor: pointer; } .tp-ib:hover { color: #e6e7ea; }
.tp-stats { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border-bottom: 1px solid #1f1f24; }
.tp-st { padding: 12px 14px; border-left: 1px solid #1f1f24; min-width: 0; } .tp-st:first-child { border-left: 0; }
.tp-st span { display: block; color: #6f727a; font: 500 10.5px var(--ui); letter-spacing: .07em; text-transform: uppercase; }
.tp-st b { display: flex; align-items: center; margin-top: 5px; font: 600 16px var(--mono); font-variant-numeric: tabular-nums; white-space: nowrap; } .tp-st small { display: block; margin-top: 3px; color: #6f727a; font: 400 11px var(--ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tp-st .g, .tp-tbl .g, .tp-rk .g { color: #2fd189; } .tp-st .r, .tp-tbl .r, .tp-rk .r { color: #f2546a; }
.tp-tabs { display: flex; align-items: center; gap: 2px; padding: 0 10px; height: 38px; border-bottom: 1px solid #1f1f24; }
.tp-tabs button { height: 28px; padding: 0 10px; border: 0; border-radius: 5px; background: none; color: #6f727a; font: 500 12.5px var(--ui); cursor: pointer; } .tp-tabs button.on { color: #e6e7ea; background: #1c1c21; } .tp-tabs button small { color: #6f727a; font: 500 11px var(--mono); margin-left: 3px; }
.tp-sp { flex: 1; } .tp-err { color: #f0be5e; font-size: 11.5px; }
.tp-body { overflow: auto; min-height: 220px; max-height: calc(100vh - 330px); }
.tp-tbl { width: 100%; border-collapse: collapse; font: 400 12.5px var(--ui); }
.tp-tbl th { position: sticky; top: 0; z-index: 1; background: #121216; text-align: left; padding: 8px 14px; color: #6f727a; font: 500 10.5px var(--ui); letter-spacing: .07em; text-transform: uppercase; border-bottom: 1px solid #1f1f24; white-space: nowrap; }
.tp-tbl td { padding: 8px 14px; border-bottom: 1px solid #18181c; white-space: nowrap; font-variant-numeric: tabular-nums; vertical-align: middle; }
.tp-tbl td b { display: inline-flex; align-items: center; white-space: nowrap; font: 500 12.5px var(--mono); } .tp-tbl td small { display: block; color: #6f727a; font: 400 11px var(--mono); margin-top: 1px; }
.tp-tbl tbody tr { cursor: pointer; } .tp-tbl tbody tr:hover td { background: #16161a; }
.tp-coin { display: inline-flex; align-items: center; gap: 9px; } .tp-coin img, .tp-coin i { width: 26px; height: 26px; border-radius: 6px; object-fit: cover; flex: none; background: #1f1f24; display: grid; place-items: center; font-style: normal; color: #a1a3a8; font-weight: 600; }
.tp-coin span { display: grid; } .tp-coin b { font: 600 12.5px var(--ui) !important; } .tp-coin small { font: 400 11px var(--ui) !important; max-width: 140px; overflow: hidden; text-overflow: ellipsis; }
.tp-sd { padding: 2px 7px; border-radius: 4px; font: 600 11px var(--ui); } .tp-sd.g { background: rgba(47,209,137,.12); color: #2fd189; } .tp-sd.r { background: rgba(242,84,106,.12); color: #f2546a; }
.tp-act { text-align: right; } .tp-act button { height: 24px; padding: 0 9px; margin-left: 4px; border: 1px solid rgba(242,84,106,.28); border-radius: 5px; background: rgba(242,84,106,.08); color: #f2546a; font: 600 11.5px var(--ui); cursor: pointer; } .tp-act button:hover { background: rgba(242,84,106,.16); } .tp-act button:disabled { opacity: .5; }
.tp-tx { color: #6f727a; text-decoration: none; } .tp-tx:hover { color: #e6e7ea; }
.tp-empty { display: grid; justify-items: center; gap: 6px; padding: 54px 20px; text-align: center; } .tp-empty b { font: 500 13.5px var(--ui); } .tp-empty small { color: #6f727a; font-size: 12px; } .tp-empty div { display: flex; gap: 8px; margin-top: 8px; }
.tp-btn { height: 30px; padding: 0 12px; border: 1px solid #26262b; border-radius: 6px; background: #18181c; color: #e6e7ea; font: 500 12.5px var(--ui); cursor: pointer; } .tp-btn.acc { background: #e6e7ea; color: #0b0b0d; border-color: #e6e7ea; }
.tp-pnl { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 0; }
.tp-bars-w { padding: 14px; border-right: 1px solid #1f1f24; } .tp-cap { color: #6f727a; font: 500 10.5px var(--ui); letter-spacing: .07em; text-transform: uppercase; margin-bottom: 10px; }
.tp-bars { position: relative; display: grid; grid-template-columns: repeat(30, 1fr); gap: 3px; height: 180px; border-top: 1px solid #1a1a1f; border-bottom: 1px solid #1a1a1f; }
.tp-bars::after { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 1px dashed #26262b; }
.tp-bar { position: relative; } .tp-bar:hover { background: #17171b; } .tp-bar i { position: absolute; left: 15%; right: 15%; border-radius: 1px; } .tp-bar i.g { background: #2fd189; } .tp-bar i.r { background: #f2546a; }
.tp-ax { display: flex; justify-content: space-between; margin-top: 6px; color: #6f727a; font: 400 11px var(--mono); }
.tp-rks { display: grid; grid-template-rows: auto auto; } .tp-rks > div { padding: 14px; border-bottom: 1px solid #1f1f24; }
.tp-rk { display: flex; align-items: center; justify-content: space-between; padding: 6px 0; cursor: pointer; } .tp-rk b { display: inline-flex; align-items: center; font: 500 12.5px var(--mono); } .tp-none { color: #6f727a; }
@media (max-width: 980px) { .tp-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .tp-st:nth-child(odd) { border-left: 0; } .tp-st { border-top: 1px solid #1f1f24; } .tp-pnl { grid-template-columns: 1fr; } .tp-chip .tp-h, .tp-chip .tp-n { display: none; } }`
  document.head.appendChild(css)

  // keep the chip on the page (Trenches is built on first visit; the coin page on every open) and fresh while it is in view
  setInterval(() => { if (document.querySelector('#trx .trx-top, #cx .cx-hact')) { mountChip(); autoPick(); if (/^#(trenches|coin)/.test(location.hash) && !document.hidden) load(false) } }, 1500)
  addEventListener('dzz-trwallet', paintChip)
  window.DzzTrPort = { show, load, data: () => D, open: openPort }
})()
