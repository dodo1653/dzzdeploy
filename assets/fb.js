// dzz Launch mode (pump.fun, SOL pair): how your own wallets buy at launch.
//   Dev only     just the dev buy with the launch (what dzz always did)
//   First block  your wallets' buys land in the same block as the launch, in one Jito bundle: nobody gets in before them
//   Blocks       the first group in the launch block, the next groups one block after another
//   Spread       the launch first, then your wallets buy one by one with a gap you set
// Wallets are your dzz wallets (Wallets page); each signs here, in this page. The maths is pump.fun's own (PumpLaunch.plan).
// Runs inside the app page: uses its seg(), privGet(), summary(), venue, pair, feeBps and the launcher (window.PumpLaunch).
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const RPC = 'https://solana-rpc.publicnode.com'
  const WHY = {
    dev: 'Only your dev buy goes in with the launch.',
    first: 'Your wallets buy in the same block as the launch, all or nothing, before anyone else can. Up to 4 wallets each buy in their own transaction (they show as different buyers), up to 8 two to a transaction, up to 24 with a launch table (its rent comes back).',
    blocks: 'The first group buys in the launch block, then each next group one block after another.',
    spread: 'The coin launches first, then your wallets buy one by one, a few seconds apart.',
  }
  let mode = 'dev', vary = 0, blocks = 2, bals = {}, plan = null, planT = 0
  const picked = new Map()                 // publicKey -> SOL (number)

  // without the wallet that launches: its buy would show as a dev buy (the Dev buy field is the only one)
  const wallets = () => { try { const dev = window.DzzTst?.wallet?.()?.address || ''; return (privGet()?.wallets || []).filter((w) => w.publicKey !== dev && w.publicKey && w.secretKey && !w.archived && !w.bridge) } catch { return [] } }
  const gtag = (w) => (w.group ? ` <span class="wgt">${esc(w.group)}</span>` : '')
  const on = () => mode !== 'dev' && typeof venue !== 'undefined' && venue === 'pump'
  const list = () => wallets().filter((w) => picked.has(w.publicKey)).map((w) => ({ w, sol: picked.get(w.publicKey) }))
  // the picked wallets split into the groups the mode sends them in
  function groups() {
    const l = list(); if (mode === 'first') return [l]
    if (mode === 'spread') return l.map((x) => [x])
    const n = Math.min(blocks, l.length) || 1, g = Array.from({ length: n }, () => [])
    l.forEach((x, i) => g[Math.floor((i * n) / l.length)].push(x)); return g
  }
  // amounts: "each" for every picked wallet, varied around it so the total stays the same
  function spread() {
    const each = Math.max(0, +$('fbEach').value || 0), keys = [...picked.keys()]; if (!keys.length) return
    const r = keys.map(() => 1 + (vary / 100) * (Math.random() * 2 - 1)), sum = r.reduce((a, b) => a + b, 0)
    keys.forEach((k, i) => picked.set(k, Math.round(((each * keys.length * r[i]) / sum) * 1e4) / 1e4))
  }

  async function balances() {
    const ws = wallets(); if (!ws.length) return
    // the site's gateway first (100 accounts a call), else the RPC from Settings / publicnode (10 a call there)
    const urls = window.PumpLaunch?.readUrls?.() || [/^https?:$/.test(location.protocol) ? location.origin + '/api/h/rpc' : null, RPC].filter(Boolean)
    for (const u of urls) {
      try {
        const n = /publicnode/.test(u) ? 10 : 100, got = {}
        for (let i = 0; i < ws.length; i += n) {
          const part = ws.slice(i, i + n), j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [part.map((w) => w.publicKey), { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }] }) })).json()
          if (!j.result?.value) throw new Error(j.error?.message || 'no result')
          part.forEach((w, k) => (got[w.publicKey] = (j.result.value[k]?.lamports || 0) / 1e9))
        }
        Object.assign(bals, got); draw(); return
      } catch {}
    }
  }
  function draw() {
    const ws = wallets(), need = (window.PumpLaunch?.WALLET_COST || 4.2e6) / 1e9
    if (!ws.length) { $('fbList').innerHTML = '<div class="lempty">No dzz wallets yet. Make and fund some under <a class="link" href="#wallets">Wallets</a>, then pick them here.</div>'; calc(); return }
    $('fbList').innerHTML = ws.map((w, i) => {
      const p = picked.has(w.publicKey), b = bals[w.publicKey], sol = picked.get(w.publicKey) || 0, low = p && b != null && b < sol + need
      return `<label class="fbw${p ? ' on' : ''}${low ? ' low' : ''}"><input type="checkbox" data-k="${esc(w.publicKey)}"${p ? ' checked' : ''}>
        <span class="fbn">${esc(w.name || 'Solana ' + (ws.length - i))}${gtag(w)}</span><code>${esc(w.publicKey.slice(0, 4))}…${esc(w.publicKey.slice(-4))}</code>
        <span class="fbb">${b == null ? '…' : b.toFixed(3)} SOL</span>
        <input class="in mono fbs" data-s="${esc(w.publicKey)}" type="number" min="0" step="0.01" value="${p ? sol : ''}" placeholder="–"${p ? '' : ' disabled'}></label>`
    }).join('')
    calc()
  }
  // the calculator: pump.fun's curve after the dev buy and each of yours, in the order they land
  function calc() {
    clearTimeout(planT)
    planT = setTimeout(async () => {
      const g = groups(), flat = g.flat()
      if (!on() || !flat.length) { $('fbCalc').innerHTML = ''; try { summary() } catch {} return }
      try { plan = await PumpLaunch.plan({ devBuy: +$('buy').value || 0, buys: flat.map((x) => x.sol), feeBps: typeof feeBps === 'number' ? feeBps : 0 }) } catch (e) { $('fbCalc').innerHTML = `<p class="hint low">${esc(e.message || e)}</p>`; return }
      const usd = (typeof solUsd === 'number' && solUsd) || window.dzzSolUsd || 0, mcs = (s) => (usd ? '$' + ((s * usd) / 1000).toFixed(1) + 'K' : s.toFixed(1) + ' SOL')
      let i = 0
      // transactions per group, as the kit sends them: each wallet its own while the bundle has room, packed only beyond that
      const txs = (n, gi) => { const f = window.PumpLaunch?.bundleTxs; if (!f) return null; return gi === 0 && mode !== 'spread' ? f(n, n > 8 ? 6 : 2, 4) : f(n, 2, Math.ceil(Math.ceil(n / 2) / 5) * 5) }
      const txWords = (n, gi) => { const t = txs(n, gi); if (!t) return ''; return ` · ${t.length} tx${t.length > 1 ? 's' : ''}${t.every((x) => x === 1) ? (n > 1 ? ', one each' : '') : ''}` }
      const rows = g.map((grp, gi) => {
        const rs = grp.map(() => plan.rows[i++]), sol = rs.reduce((a, r) => a + r.sol, 0), pct = rs.reduce((a, r) => a + r.pct, 0)
        const lbl = mode === 'spread' ? `Buy ${gi + 1}` : mode === 'first' ? `First block · ${grp.length} wallet${grp.length > 1 ? 's' : ''}${txWords(grp.length, 0)}` : `Block ${gi + 1} · ${grp.length} wallet${grp.length > 1 ? 's' : ''}${txWords(grp.length, gi)}`
        return `<tr><td>${lbl}</td><td class="r">${sol.toFixed(3)}</td><td class="r">${pct.toFixed(2)}%</td><td class="r">${mcs(rs[rs.length - 1]?.mcSol || 0)}</td></tr>`
      })
      const extra = flat.length * ((window.PumpLaunch?.WALLET_COST || 4.2e6) / 1e9), buys = flat.reduce((a, x) => a + x.sol, 0)
      const fees = (plan.total.sol) * 0.025                     // ~1.25 % in, ~1.25 % out on pump.fun
      const firstN = mode === 'spread' ? 0 : g[0].length, table = firstN > 8
      const pts = [plan.startMcSol, plan.dev.tokens > 0n ? null : null, ...plan.rows.map((r) => r.mcSol)].filter((x) => x != null)
      const max = Math.max(...pts), min = plan.startMcSol, W = 220, H = 46
      const path = pts.map((v, k) => `${k ? 'L' : 'M'}${((k / Math.max(1, pts.length - 1)) * W).toFixed(1)},${(H - ((v - min) / Math.max(1e-9, max - min)) * (H - 4) - 2).toFixed(1)}`).join('')
      $('fbCalc').innerHTML = `<table class="tbl fbt"><thead><tr><th>Who</th><th class="r">SOL</th><th class="r">Supply</th><th class="r">MC after</th></tr></thead><tbody>
        <tr><td>Dev</td><td class="r">${plan.dev.sol.toFixed(3)}</td><td class="r">${plan.dev.pct.toFixed(2)}%</td><td class="r">–</td></tr>${rows.join('')}</tbody>
        <tfoot><tr><td>Total</td><td class="r">${plan.total.sol.toFixed(3)}</td><td class="r">${plan.total.pct.toFixed(2)}%</td><td class="r">${mcs(plan.mcSol)}</td></tr></tfoot></table>
        <div class="fbfig"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${path}" fill="none" stroke="var(--acc)" stroke-width="1.6"/></svg>
        <div><span>Your wallets need</span><b>${(buys + extra).toFixed(3)} SOL</b><small>${buys.toFixed(3)} to buy + ${extra.toFixed(3)} for their accounts and fees</small></div>
        <div><span>Sold right away, you'd lose about</span><b>${fees.toFixed(3)} SOL</b><small>pump.fun's fee in and out${table ? ' · a launch table holds ~0.015 SOL until it closes' : ''}</small></div>
        <div><span>Curve filled</span><b>${plan.bondedPct.toFixed(1)}%</b><small>${firstN ? `${firstN} wallet${firstN > 1 ? 's' : ''} in the first block${firstN > 24 ? ' · too many: at most 24' : table ? ' · uses a launch table' : ''}` : 'no wallets in the first block'}</small></div>
        ${firstN && firstN <= 24 && txs(firstN, 0) ? (() => { const t = txs(firstN, 0); return `<div><span>Launch bundle</span><b>${1 + t.length} transactions</b><small>the launch, then ${t.every((x) => x === 1) ? `each wallet in its own` : t.join(' + ') + ' wallets'}</small></div>` })() : ''}</div>`
      try { summary() } catch {}
    }, 220)
  }
  function setMode(v) {
    mode = v; $('fbWhy').textContent = WHY[v]; $('fbBox').hidden = v === 'dev'
    $('fbBlocksOpt').hidden = v !== 'blocks'; $('fbSpreadOpt').hidden = v !== 'spread'
    if (v !== 'dev') { balances(); draw() }
    calc()
  }

  addEventListener('DOMContentLoaded', () => {
    if (!$('fbMode')) return
    seg('fbMode', setMode); seg('fbVary', (v) => { vary = +v; spread(); draw() }); seg('fbBlocks', (v) => { blocks = +v; calc() })
    $('fbEach').addEventListener('input', () => { spread(); draw() })
    $('buy').addEventListener('input', calc)
    $('fbList').addEventListener('change', (e) => {
      const k = e.target.dataset.k; if (k) { e.target.checked ? picked.set(k, 0) : picked.delete(k); spread(); draw() }
      const s = e.target.dataset.s; if (s) { picked.set(s, Math.max(0, +e.target.value || 0)); calc() }
    })
    $('fbAll').onclick = () => { for (const w of wallets()) picked.set(w.publicKey, 0); spread(); draw() }
    // a whole group from Wallets in one pick
    const gs = document.createElement('select'); gs.className = 'in'; gs.id = 'fbGroup'; gs.style.cssText = 'width:auto;height:30px;padding:3px 8px;font-size:12px'
    const fillGroups = () => { const g = window.DzzWalletGroups?.groups() || []; gs.hidden = !g.length; gs.innerHTML = '<option value="">Pick a group…</option>' + g.map((x) => `<option>${esc(x)}</option>`).join('') }
    gs.onchange = () => { if (!gs.value) return; picked.clear(); for (const a of window.DzzWalletGroups.inGroup(gs.value)) picked.set(a, 0); spread(); draw(); gs.value = '' }
    $('fbAll').before(gs); fillGroups(); addEventListener('hashchange', fillGroups)
    $('fbNone').onclick = () => { picked.clear(); draw() }
    addEventListener('hashchange', () => { if (location.hash.startsWith('#launch') && on()) balances() })
  })

  // ---------------------------------------------------------------- launching
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const secret = (w) => (Array.isArray(w.secretKey) ? w.secretKey : Array.from(w.secretKey))
  const TK = 'dzz-tables'
  // launch tables give their rent back: deactivate now, close a few minutes later (also retried whenever the app opens)
  async function tidyTables() {
    let t = []; try { t = JSON.parse(localStorage.getItem(TK) || '[]') } catch {}
    if (!t.length || !window.PumpLaunch?.closeTable) return
    const keep = []
    for (const x of t) {
      const w = wallets().find((y) => y.publicKey === x.wallet); if (!w) { keep.push(x); continue }
      try { const r = await PumpLaunch.closeTable({ table: x.table, secret: secret(w) }); if (r !== 'closed' && r !== 'gone') keep.push(x) } catch { keep.push(x) }
    }
    try { localStorage.setItem(TK, JSON.stringify(keep)) } catch {}
    if (keep.length) setTimeout(tidyTables, 5 * 60_000)
  }
  setTimeout(tidyTables, 8000)

  async function launch(o, prog) {
    if (pair !== 'SOL') throw new Error('Launch modes work on the SOL pair. Switch Paired with to SOL, or use Dev only.')
    const g = groups().map((grp) => grp.map((x) => ({ secret: secret(x.w), sol: x.sol, pk: x.w.publicKey }))), flat = g.flat()
    if (!flat.length) throw new Error('Pick the wallets that buy (or switch Launch mode to Dev only).')
    if (flat.some((x) => !(x.sol > 0))) throw new Error('Every picked wallet needs a buy amount.')
    let r
    if (mode === 'spread') r = await PumpLaunch.launch(o, prog)
    else {
      r = await PumpLaunch.launchFirstBlock({ ...o, wallets: g[0] }, prog)
      if (r.table) { let t = []; try { t = JSON.parse(localStorage.getItem(TK) || '[]') } catch {}; t.push({ ...r.table, at: Date.now() }); try { localStorage.setItem(TK, JSON.stringify(t)) } catch {}; setTimeout(tidyTables, 4000) }
    }
    // the rest buy after the launch, in the background: next blocks straight away, spread buys with the gap
    const rest = mode === 'first' ? [] : mode === 'spread' ? g : g.slice(1)
    if (rest.length) after(r.mint, rest)
    return r
  }
  async function after(mint, rest) {
    const lo = Math.max(0, +$('fbMin').value || 0), hi = Math.max(lo, +$('fbMax').value || lo), say = (t) => { const el = $('fbAfter') || Object.assign(document.createElement('p'), { id: 'fbAfter', className: 'hint' }); if (!el.isConnected) $('done')?.append(el); el.textContent = t }
    let ok = 0, bad = 0
    for (let i = 0; i < rest.length; i++) {
      if (mode === 'spread' && i) await sleep((lo + Math.random() * (hi - lo)) * 1000)
      say(`${mode === 'spread' ? 'Spread buy' : 'Block'} ${i + 1 + (mode === 'blocks' ? 1 : 0)} of ${rest.length + (mode === 'blocks' ? 1 : 0)}: sending…`)
      try { const r = await (window.DzzTrade || PumpLaunch).buyBundle({ mint, wallets: rest[i], slippage: 15, planned: true }); const bad = (r.results || []).filter((x) => !x.ok).length; ok++; if (bad) say(`${mode === 'spread' ? 'Spread buy' : 'Block'} ${i + 1}: ${bad} wallet${bad > 1 ? 's' : ''} of ${rest[i].length} did not land`) } catch (e) { bad++; say(`${mode === 'spread' ? 'Spread buy' : 'Block'} ${i + 1}: ${String(e.message || e).slice(0, 140)}`); await sleep(1500) }
    }
    say(`Your wallets' buys after the launch: ${ok} landed${bad ? `, ${bad} did not` : ''}. Keep this tab open while they run.`)
    balances()
  }
  window.DzzFB = { active: on, launch, mode: () => mode, picked: () => list(), tidyTables }
})()
