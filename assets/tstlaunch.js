// dzz "Deploy TST first" (user 2026-12-22): before a real launch, put a bare test coin on pump.fun from the SAME wallet the
// launch will use (a dzz wallet picked in "Launch from", the private launch wallet, or the connected Phantom), so the dev
// wallet shows a TST test before the real coin. Name and ticker TST, no picture, no dev buy, a plain random address; the
// details are a fixed blank file (https://dzzx.pages.dev/tst.json), so nothing is uploaded. It does not count as the
// wallet's launch: the private launch wallet stays unused for the real coin, and nothing goes to the leaderboard.
// Costs only pump.fun's create rent + the network fee: 0.0029 SOL measured on 2026-12-24 (its own transaction, simulated), and Solana
// wants 0.0003 left in the wallet. NEED is the floor; the launcher checks the transaction itself before anything is sent.
;(() => {
  const $ = (id) => document.getElementById(id)
  const NEED = 0.0033
  const URI = 'https://dzzx.pages.dev/tst.json', LK = 'dzz-tst-last'
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  const g = (name) => { try { return (0, eval)(name) } catch { return undefined } }   // the app page's script-level let / const
  const read = () => { try { return JSON.parse(localStorage.getItem(LK) || '{}') } catch { return {} } }
  const write = (v) => { try { localStorage.setItem(LK, JSON.stringify(v)) } catch {} }
  const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + 'm ago' : s < 86400 ? Math.round(s / 3600) + 'h ago' : Math.round(s / 86400) + 'd ago' }

  // the wallet the real launch will use, exactly as launch() picks it
  function launchWallet() {
    const venue = g('venue'), privOn = venue === 'meteora' && g('mPriv'), pick = !privOn && typeof g('fromWallet') === 'function' ? g('fromWallet')() : null
    const priv = privOn ? (g('privLW')?.() || g('privGet')?.()?.wallets?.[0]) : pick
    if (priv) return { address: priv.publicKey, secret: priv.secretKey, kind: pick ? 'dzz wallet' : 'private launch wallet' }
    const sol = g('sol'); return typeof sol === 'string' && sol ? { address: sol, secret: null, kind: 'Phantom' } : null
  }
  async function balanceOf(addr) {
    for (const u of ['https://solana-rpc.publicnode.com', '/api/h/rpc']) {
      try { const j = await (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getBalance', params: [addr] }) })).json(); if (j?.result) return j.result.value / 1e9 } catch {}
    }
    return null
  }
  const ask = (t, b) => (window.dzzAsk ? window.dzzAsk(t, b) : Promise.resolve(confirm(t + '\n\n' + b)))

  let busy = false
  async function deploy() {
    if (busy) return
    const P = window.PumpLaunch; if (!P?.launch) return window.dzzToast?.('The launcher is still loading, try again in a second', true)
    let w = launchWallet()
    if (!w && typeof g('connect') === 'function') { try { await g('connect')() } catch {} w = launchWallet() }
    if (!w) return window.dzzToast?.('Pick the launch wallet first (Launch from), or connect Phantom', true)
    // instant: one click, no confirm; the wallet's SOL was checked when the button was drawn, and "sent" shows the moment the
    // transaction leaves (confirmation keeps running behind it)
    if (bal[w.address] != null && bal[w.address] < NEED) {   // looks short: read it again before saying so (it may have just been funded)
      const v = await balanceOf(w.address); if (v != null) bal[w.address] = v
      if (v != null && v < NEED) return window.dzzToast?.(`The ${w.kind} ${short(w.address)} has ${v.toFixed(4)} SOL. TST needs ${NEED} SOL`, true)
    }
    busy = true; paint('Sending TST…')
    try {
      const r = await P.launch({ owner: w.address, ...(w.secret ? { signerSecret: w.secret } : {}), name: 'TST', symbol: 'TST', description: 'test', uri: URI, freshMint: true, buy: 0, pair: 'SOL', feeBps: 0, priority: 0,
        onSent: (sig, mint) => { write({ mint, wallet: w.address, kind: w.kind, at: Date.now(), sig }); window.dzzToast?.(`TST sent from ${short(w.address)}. Launch your coin from the same wallet.`); busy = false; paint() } }, (t) => { if (busy) paint(t) })
      write({ mint: r.mint, wallet: w.address, kind: w.kind, at: Date.now(), sig: r.signature })
    } catch (e) {
      let m = String(e?.message || e); if (/User rejected|rejected the request/i.test(m)) m = 'cancelled in the wallet; nothing was sent'
      else if (/AccountNotFound|InsufficientFunds|insufficient (funds|lamports)|"Custom":1}/i.test(m)) m = `not enough SOL in ${short(w.address)}: it needs ${NEED} SOL. Nothing was sent`
      window.dzzToast?.('TST: ' + m.slice(0, 180), true)
    } finally { busy = false; paint() }
  }

  // the button sits under Hold to launch, with the last TST (if it came from the wallet this launch uses)
  const bal = {}
  function paint(status) {
    const box = $('tstBox'); if (!box) return
    const last = read(), w = launchWallet(), same = last.mint && w && last.wallet === w.address
    if (w && !(w.address in bal)) { bal[w.address] = null; balanceOf(w.address).then((v) => { bal[w.address] = v }) }
    box.innerHTML = `<button type="button" class="btn sm ghost tst-go" id="tstGo"${busy ? ' disabled' : ''}>${busy ? esc(status || 'Deploying TST…') : 'Deploy TST first'}</button>
      <span class="tst-n">${same ? `TST from ${esc(short(w.address))} · ${ago(last.at)} · <a href="https://pump.fun/coin/${esc(last.mint)}" target="_blank" rel="noopener">view</a>` : w ? `a bare test coin from ${esc(w.kind === 'Phantom' ? 'your Phantom' : 'the ' + w.kind)} ${esc(short(w.address))} · about 0.003 SOL` : 'a bare test coin from your launch wallet'}</span>`
    $('tstGo').onclick = deploy
  }
  function mount() {
    const hold = $('hold'); if (!hold || $('tstBox')) return
    const box = document.createElement('div'); box.className = 'tst'; box.id = 'tstBox'; hold.after(box); paint()
    ;['fromSel'].forEach((id) => $(id)?.addEventListener('change', () => paint()))
    document.addEventListener('click', (e) => { if (e.target.closest('#venue, #mpriv')) setTimeout(() => paint(), 60) })
    setInterval(() => { if (!busy && $('tstBox')?.offsetParent) { for (const k in bal) delete bal[k]; paint() } }, 15000)
  }
  const css = document.createElement('style')
  css.textContent = `.tst { display: flex; align-items: center; gap: 10px; margin-top: 8px; min-width: 0; }
.tst .tst-go { flex: none; height: 28px; padding: 0 11px; font-size: 12px; }
.tst .tst-n { min-width: 0; font: 400 11.5px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tst .tst-n a { color: var(--t2); }`
  document.head.appendChild(css)
  addEventListener('DOMContentLoaded', () => { mount(); setTimeout(mount, 800) }); addEventListener('hashchange', () => setTimeout(mount, 100))
  if (document.readyState !== 'loading') mount()
  window.DzzTst = { deploy, wallet: launchWallet, last: read }
})()
