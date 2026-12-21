// dzz Wallets, the bulk side (BlockX-style portfolio tools on dzz's own wallets, kept in this browser):
//   select wallets (one or all) · groups (name a set, filter by it, Launch mode picks a group) · create many at once with a name
//   prefix · import keys in bulk · Send SOL to many (from Phantom or a dzz wallet; even or varied) · Collect from many back to
//   one · export keys · archive · Tokens: what each wallet holds, sell leftovers through Jupiter, close empty accounts for the rent
//   · a history of every bulk move.
// Uses the app page's own store and helpers: privGet / privSet, walL (DzzWallets), sol + connect (Phantom), DzzWalletsPage.draw.
// Transactions go through DzzOps (assets/walletops.js), signed in this page.
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const toast = (t, e) => window.dzzToast?.(t, e)
  const OPS_JS = '/assets/walletops.js?v=1'
  let opsLib = null
  const ops = () => (opsLib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = OPS_JS; s.onload = () => ok(window.DzzOps); s.onerror = () => { opsLib = null; no(new Error('could not load the wallet tools')) }; document.head.appendChild(s) }))
  const rpc = () => (typeof st !== 'undefined' && st?.settings?.rpc) || undefined
  const me = () => (typeof sol === 'string' && sol) || null   // the connected Phantom (the app's own variable)
  const short = (a) => a.slice(0, 4) + '…' + a.slice(-4)
  const sel = new Set()
  let group = ''                                // the group filter ('' = every wallet)
  const store = () => { const p = privGet() || { vault: null, wallets: [] }; p.wallets ||= []; return p }
  const solWallets = () => store().wallets.filter((w) => w.publicKey && w.secretKey && !w.bridge)
  const live = () => solWallets().filter((w) => !w.archived)
  const groups = () => [...new Set(live().map((w) => w.group).filter(Boolean))].sort()
  const byAddr = (a) => solWallets().find((w) => w.publicKey === a)
  const named = (w) => { const all = solWallets().sort((x, y) => (x.at || 0) - (y.at || 0)); return w.name || 'Solana ' + (all.indexOf(w) + 1) }
  const redraw = () => { try { window.DzzWalletsPage?.draw() } catch {} decorate(); bar() }
  const OK = 'dzz-ops'
  const log = (e) => { let l = []; try { l = JSON.parse(localStorage.getItem(OK) || '[]') } catch {}; l.unshift({ at: Date.now(), ...e }); try { localStorage.setItem(OK, JSON.stringify(l.slice(0, 80))) } catch {}; drawLog() }

  // ---------------------------------------------------------------- styles
  const st = document.createElement('style')
  st.textContent = `
.wl-h, .wl-r { grid-template-columns: 16px 22px minmax(120px, 1.1fr) minmax(140px, 1fr) 118px 96px 248px !important; }
.wl-r .wsel, .wl-h .wsel { display: grid; place-items: center; } .wsel input { margin: 0; accent-color: var(--acc); width: 14px; height: 14px; cursor: pointer; }
.wl-h span:nth-child(4) { text-align: left !important; } .wl-h span:nth-child(5) { text-align: right; }
.wl-r.sel { background: rgba(var(--acc-rgb), .06) !important; }
.wl-r.gh { display: none !important; }
.wgt { margin-left: 6px; display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 4px; background: var(--s2); color: var(--t3); font: 500 10.5px var(--ui); vertical-align: 1px; }
.wp-bar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin: -2px 0 10px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px; background: var(--s1); }
.wp-bar .n { font: 500 12px var(--ui); color: var(--t2); margin-right: 4px; } .wp-bar .n b { color: var(--ink); }
.wp-bar .sp { flex: 1; }
.wp-bar .btn { height: 30px; padding: 0 10px; font-size: 12px; border-radius: 7px; }
.wp-bar .btn[disabled] { opacity: .4; }
.wp-g { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-bottom: 8px; }
.wp-g button { border: 1px solid var(--line); background: none; color: var(--t3); font: 500 11.5px var(--ui); height: 26px; padding: 0 10px; border-radius: 999px; cursor: pointer; }
.wp-g button.on { border-color: rgba(var(--acc-rgb), .55); color: var(--ink); background: rgba(var(--acc-rgb), .08); } .wp-g button:hover { color: var(--ink); }
.wp-g .k { font: 500 10.5px var(--ui); letter-spacing: .07em; text-transform: uppercase; color: var(--t4, var(--t3)); margin-right: 4px; }
.wp-back { position: fixed; inset: 0; z-index: 92; display: grid; place-items: center; padding: 16px; background: rgba(4,5,8,.55); backdrop-filter: blur(3px); }
.wp-back[hidden] { display: none; }
.wp { width: min(560px, 100%); max-height: calc(100vh - 32px); overflow: auto; border-radius: 12px; border: 1px solid var(--line2); background: var(--pop); box-shadow: 0 30px 80px -30px #000; }
.wp.wide { width: min(820px, 100%); }
.wp-h { display: flex; align-items: center; justify-content: space-between; padding: 14px 16px 4px; } .wp-h h3 { margin: 0; font: 600 15px var(--head); }
.wp-h p { margin: 2px 0 0; font-size: 12px; color: var(--t3); }
.wp-x { all: unset; cursor: pointer; width: 28px; height: 28px; border-radius: 7px; display: grid; place-items: center; color: var(--t3); } .wp-x:hover { background: var(--s2); color: var(--ink); }
.wp-b { padding: 10px 16px 14px; display: grid; gap: 12px; }
.wp-f { display: grid; gap: 6px; font: 500 12px var(--ui); color: var(--t2); }
.wp-f .in, .wp-f select, .wp-f textarea { width: 100%; }
.wp-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.wp-seg { display: inline-flex; padding: 2px; border: 1px solid var(--line); border-radius: 8px; background: var(--s1); }
.wp-seg button { border: 0; background: none; color: var(--t3); font: 500 12px var(--ui); padding: 5px 10px; border-radius: 6px; cursor: pointer; } .wp-seg button.on { background: var(--s3); color: var(--ink); }
.wp-list { max-height: 220px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; }
.wp-li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: center; padding: 6px 10px; border-top: 1px solid var(--line); font-size: 12.5px; } .wp-li:first-child { border-top: 0; }
.wp-li code { font: 400 11.5px var(--mono); color: var(--t3); } .wp-li b { font: 500 12px var(--mono); }
.wp-li.ok b { color: var(--up, #6fdc9c); } .wp-li.bad b { color: var(--bad); }
.wp-sum { display: flex; justify-content: space-between; font: 500 12.5px var(--ui); color: var(--t2); } .wp-sum b { color: var(--ink); font-family: var(--mono); }
.wp-f2 { display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--line); }
.wp-f2 .m { margin-right: auto; font-size: 12px; color: var(--t3); } .wp-f2 .m.err { color: var(--bad); }
.wp-warn { padding: 8px 10px; border-radius: 8px; background: rgba(242,196,109,.08); border: 1px solid rgba(242,196,109,.25); color: #f2c46d; font-size: 12px; line-height: 1.45; }
.wp-tok { display: grid; grid-template-columns: minmax(0, 1fr) 110px auto; gap: 10px; align-items: center; padding: 6px 10px; border-top: 1px solid var(--line); font-size: 12.5px; }
.wp-tok:first-child { border-top: 0; } .wp-tok .wn2 { font-weight: 600; } .wp-tok code { font: 400 11px var(--mono); color: var(--t3); } .wp-tok .amt { text-align: right; font: 500 12px var(--mono); }
.wp-tw { padding: 8px 10px; background: var(--s1); font: 600 12px var(--ui); display: flex; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid var(--line); }
.wp-log { margin-top: 12px; border-top: 1px solid var(--line); padding-top: 10px; }
.wp-log summary { cursor: pointer; font: 600 11px var(--ui); letter-spacing: .07em; text-transform: uppercase; color: var(--t3); list-style: none; }
.wp-log .li { display: grid; grid-template-columns: 120px minmax(0, 1fr) auto; gap: 10px; padding: 6px 0; border-top: 1px solid var(--line); font-size: 12px; color: var(--t2); } .wp-log .li:first-of-type { border-top: 0; }
.wp-log .li span:first-child { font: 400 11.5px var(--mono); color: var(--t3); } .wp-log a { color: var(--t3); }
@media (max-width: 860px) { .wl-r, .wl-h { grid-template-columns: 16px 22px 1fr auto !important; } }`
  document.head.appendChild(st)

  // ---------------------------------------------------------------- the rows: a tick box and the group tag on every Solana wallet
  function decorate() {
    const rows = $('wRows'); if (!rows) return
    const head = document.querySelector('#wList .wl-h'); if (head && !head.querySelector('.wsel')) head.insertAdjacentHTML('afterbegin', `<span class="wsel"><input type="checkbox" id="wpAll" title="Select all shown"></span>`)
    rows.querySelectorAll('.wl-r[data-a]').forEach((r) => {
      const w = byAddr(r.dataset.a)
      if (!r.querySelector('.wsel')) r.insertAdjacentHTML('afterbegin', w ? `<label class="wsel"><input type="checkbox" data-sel="${r.dataset.a}"></label>` : '<span></span>')
      const cb = r.querySelector('[data-sel]'); if (cb) cb.checked = sel.has(r.dataset.a)
      r.classList.toggle('sel', sel.has(r.dataset.a))
      r.classList.toggle('gh', !!group && (!w || w.group !== group))
      const nm = r.querySelector('.wn b'); if (nm && w?.group && !nm.querySelector('.wgt')) nm.insertAdjacentHTML('beforeend', `<span class="wgt">${esc(w.group)}</span>`)
    })
    const shown = [...rows.querySelectorAll('.wl-r[data-a]:not(.gh) [data-sel]')]
    const all = $('wpAll'); if (all) all.checked = shown.length > 0 && shown.every((c) => c.checked)
  }
  const shownAddrs = () => [...document.querySelectorAll('#wRows .wl-r[data-a]:not(.gh) [data-sel]')].map((c) => c.dataset.sel)
  function bar() {
    const card = $('wList')?.parentElement; if (!card) return
    let b = $('wpBar')
    if (!b) {
      card.querySelector('.wl-top').insertAdjacentHTML('afterend', `<div class="wp-g" id="wpGroups"></div><div class="wp-bar" id="wpBar">
        <span class="n" id="wpN"></span>
        <button class="btn" data-op="create" type="button">+ Create</button><button class="btn" data-op="import" type="button">Import keys</button>
        <span class="sp"></span>
        <button class="btn" data-op="send" type="button" data-need="1">Send SOL to them</button><button class="btn" data-op="collect" type="button" data-need="1">Collect</button>
        <button class="btn" data-op="tokens" type="button" data-need="1">Tokens &amp; rent</button><button class="btn" data-op="group" type="button" data-need="1">Group</button>
        <button class="btn" data-op="export" type="button" data-need="1">Export keys</button><button class="btn" data-op="archive" type="button" data-need="1">Archive</button>
      </div>`)
      card.insertAdjacentHTML('beforeend', `<details class="wp-log" id="wpLog"><summary>Bulk history</summary><div id="wpLogL"></div></details>`)
      b = $('wpBar'); drawLog()
    }
    const n = [...sel].filter((a) => byAddr(a)).length
    $('wpN').innerHTML = n ? `<b>${n}</b> selected · <a href="#" id="wpClear" class="link">clear</a>` : 'Tick wallets to act on them'
    b.querySelectorAll('[data-need]').forEach((x) => (x.disabled = !n))
    const gs = groups()
    $('wpGroups').innerHTML = gs.length ? `<span class="k">Groups</span><button type="button" data-g="" class="${group ? '' : 'on'}">All</button>` + gs.map((g) => `<button type="button" data-g="${esc(g)}" class="${group === g ? 'on' : ''}">${esc(g)} <span style="opacity:.6">${live().filter((w) => w.group === g).length}</span></button>`).join('') : ''
  }
  function drawLog() {
    const el = $('wpLogL'); if (!el) return
    let l = []; try { l = JSON.parse(localStorage.getItem(OK) || '[]') } catch {}
    el.innerHTML = l.length ? l.slice(0, 30).map((x) => `<div class="li"><span>${new Date(x.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><span>${esc(x.text)}</span><span>${(x.sigs || []).slice(0, 3).map((s) => `<a href="https://solscan.io/tx/${esc(s)}" target="_blank" rel="noopener">tx ↗</a>`).join(' ')}</span></div>`).join('') : '<p class="hint" style="margin:8px 0 0">Nothing yet.</p>'
  }

  // ---------------------------------------------------------------- the small window every action uses
  let back = null
  function sheet(title, sub, body, foot, wide) {
    if (!back) { back = document.createElement('div'); back.className = 'wp-back'; back.hidden = true; document.body.appendChild(back); back.addEventListener('mousedown', (e) => { if (e.target === back && !back.dataset.busy) back.hidden = true }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && !back.hidden && !back.dataset.busy) back.hidden = true }) }
    back.innerHTML = `<div class="wp${wide ? ' wide' : ''}" role="dialog"><div class="wp-h"><div><h3>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div><button class="wp-x" type="button" data-x>×</button></div><div class="wp-b">${body}</div><div class="wp-f2"><span class="m" id="wpM"></span>${foot}</div></div>`
    back.hidden = false; back.querySelector('[data-x]').onclick = () => { if (!back.dataset.busy) back.hidden = true }
    return back
  }
  const say = (t, err) => { const m = $('wpM'); if (m) { m.textContent = t || ''; m.className = 'm' + (err ? ' err' : '') } }
  const busy = (on) => { if (back) { if (on) back.dataset.busy = '1'; else delete back.dataset.busy } }
  const segs = (root) => root.querySelectorAll('.wp-seg').forEach((s) => s.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); s.dataset.v = b.dataset.v; s.dispatchEvent(new Event('change')) }))
  const selected = () => [...sel].map(byAddr).filter(Boolean)
  const download = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000) }
  const keysText = async (ws) => { const W = await walL(); return ws.map((w) => `${named(w)}\t${w.publicKey}\t${W.keyText(w.secretKey)}`).join('\n') + '\n' }

  // create many at once: numbered names, an optional group; their keys download as a file right away
  function create() {
    const s = sheet('Create wallets', 'Fresh Solana wallets, kept in this browser.', `
      <div class="wp-row"><label class="wp-f">How many<input class="in mono" id="wpCount" type="number" min="1" max="50" value="5"></label><label class="wp-f">Name prefix (optional)<input class="in" id="wpPre" placeholder="e.g. Sniper → Sniper 1, Sniper 2"></label></div>
      <label class="wp-f">Group (optional)<input class="in" id="wpGrp" list="wpGrpL" placeholder="e.g. First block"><datalist id="wpGrpL">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
      <div class="wp-warn">Their keys exist only in this browser. A file with every new key downloads as they are made: keep it somewhere safe.</div>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Create</button>`)
    s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    $('wpGo').onclick = async () => {
      const n = Math.min(50, Math.max(1, +$('wpCount').value || 1)), pre = $('wpPre').value.trim(), g = $('wpGrp').value.trim()
      try {
        const W = await walL(), p = store(), made = []
        const used = new Set(p.wallets.map((w) => w.name).filter(Boolean)); let k = 1
        for (let i = 0; i < n; i++) {
          let name; if (pre) { while (used.has(`${pre} ${k}`)) k++; name = `${pre} ${k++}`; used.add(name) }
          const w = { ...W.newSol(), at: Date.now() + i, ...(name ? { name } : {}), ...(g ? { group: g } : {}) }; p.wallets.unshift(w); made.push(w)
        }
        privSet(p); download(`dzz-wallets-${new Date().toISOString().slice(0, 10)}-${made.length}.txt`, await keysText(made))
        log({ text: `Created ${made.length} wallet${made.length > 1 ? 's' : ''}${g ? ' in ' + g : ''}` }); back.hidden = true; redraw(); toast(`${made.length} wallet${made.length > 1 ? 's' : ''} made · keys saved to a file`)
      } catch (e) { say(String(e.message || e), true) }
    }
  }
  // import keys: one per line (Phantom base58 or a 64-number array); an address alone is refused
  function importKeys() {
    const s = sheet('Import keys', 'Add wallets you already have. Keys stay in this browser.', `
      <label class="wp-f">Private keys<textarea class="in mono" id="wpKeys" rows="6" placeholder="one key per line, or separated by commas"></textarea></label>
      <div class="wp-row"><label class="wp-f">Name prefix (optional)<input class="in" id="wpPre" placeholder="e.g. Buyer"></label><label class="wp-f">Group (optional)<input class="in" id="wpGrp" list="wpGrpL"><datalist id="wpGrpL">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label></div>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Import</button>`)
    s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    $('wpGo').onclick = async () => {
      const raw = $('wpKeys').value.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean)
      if (!raw.length) return say('Paste at least one key.', true); if (raw.length > 100) return say('Up to 100 keys at a time.', true)
      try {
        const O = await ops(), p = store(), have = new Set(p.wallets.map((w) => w.publicKey)), pre = $('wpPre').value.trim(), g = $('wpGrp').value.trim()
        let added = 0, dup = 0, bad = 0, k = 1
        for (const t of raw) {
          let w; try { w = O.fromKeyText(t) } catch { bad++; continue }
          if (have.has(w.publicKey)) { const x = p.wallets.find((y) => y.publicKey === w.publicKey); if (x?.archived) delete x.archived; dup++; continue }
          have.add(w.publicKey); p.wallets.unshift({ ...w, at: Date.now() + added, imported: true, ...(pre ? { name: `${pre} ${k++}` } : {}), ...(g ? { group: g } : {}) }); added++
        }
        privSet(p); log({ text: `Imported ${added} wallet${added === 1 ? '' : 's'}${g ? ' into ' + g : ''}` }); back.hidden = true; redraw()
        toast(`${added} added${dup ? ` · ${dup} already here` : ''}${bad ? ` · ${bad} not keys` : ''}`, !added && bad)
      } catch (e) { say(String(e.message || e), true) }
    }
  }
  // send SOL to every selected wallet: from Phantom or one dzz wallet; the same amount each, or varied around it
  function sendTo() {
    const to = selected(); if (!to.length) return
    const froms = live().filter((w) => !sel.has(w.publicKey))
    const s = sheet('Send SOL to the selected wallets', `${to.length} wallet${to.length > 1 ? 's' : ''} · up to 18 transfers a transaction, one approval`, `
      <label class="wp-f">From<select class="in" id="wpFrom"><option value="phantom">Your connected wallet (Phantom)</option>${froms.map((w) => `<option value="${w.publicKey}">${esc(named(w))} · ${short(w.publicKey)}</option>`).join('')}</select></label>
      <div class="wp-row"><label class="wp-f">SOL each<input class="in mono" id="wpEach" type="number" min="0" step="0.001" value="0.05"></label><label class="wp-f">Split<span class="wp-seg" id="wpVary" data-v="0"><button data-v="0" class="on" type="button">Even</button><button data-v="10" type="button">±10%</button><button data-v="25" type="button">±25%</button></span></label></div>
      <div class="wp-list" id="wpPrev"></div><div class="wp-sum"><span>Total</span><b id="wpTot"></b></div>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Send</button>`)
    segs(s); s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    let amts = []
    const plan = () => {
      const each = Math.max(0, +$('wpEach').value || 0), v = +$('wpVary').dataset.v || 0
      const r = to.map(() => 1 + (v / 100) * (Math.random() * 2 - 1)), sum = r.reduce((a, b) => a + b, 0)
      amts = to.map((w, i) => Math.round(((each * to.length * r[i]) / sum) * 1e6) / 1e6)
      $('wpPrev').innerHTML = to.map((w, i) => `<div class="wp-li"><span>${esc(named(w))}</span><code>${short(w.publicKey)}</code><b>${amts[i].toFixed(4)}</b></div>`).join('')
      $('wpTot').textContent = amts.reduce((a, b) => a + b, 0).toFixed(4) + ' SOL'
    }
    plan(); $('wpEach').oninput = plan; $('wpVary').addEventListener('change', plan)
    $('wpGo').onclick = async () => {
      const f = $('wpFrom').value; busy(true); $('wpGo').disabled = true
      try {
        const O = await ops(); let from
        if (f === 'phantom') { if (!me()) await connect(); from = { phantom: window.phantom?.solana || window.solana, address: me() } }
        else from = { secret: byAddr(f).secretKey }
        const r = await O.disperse({ from, to: to.map((w, i) => ({ address: w.publicKey, sol: amts[i] })), rpc: rpc() }, say)
        const ok = r.filter((x) => x.ok), n = ok.reduce((a, x) => a + x.n, 0)
        log({ text: `Sent ${amts.reduce((a, b) => a + b, 0).toFixed(4)} SOL to ${n} wallet${n > 1 ? 's' : ''}${r.length > ok.length ? ` (${r.length - ok.length} batch failed)` : ''}`, sigs: ok.map((x) => x.sig) })
        if (ok.length === r.length) { back.hidden = true; toast(`Sent to ${n} wallets`) } else say(r.find((x) => !x.ok).error, true)
        setTimeout(redraw, 1500)
      } catch (e) { say(/User rejected/i.test(e.message) ? 'Cancelled in the wallet; nothing was sent.' : String(e.message || e), true) }
      busy(false); $('wpGo').disabled = false
    }
  }
  // collect: every selected wallet sends to one place (your Phantom, a dzz wallet or any address); all of it, a share, or an amount each
  function collectFrom() {
    const from = selected(); if (!from.length) return
    const tos = live().filter((w) => !sel.has(w.publicKey))
    const s = sheet('Collect from the selected wallets', `${from.length} wallet${from.length > 1 ? 's' : ''} · each pays its own small fee`, `
      <label class="wp-f">To<select class="in" id="wpTo"><option value="phantom">Your connected wallet (Phantom)</option>${tos.map((w) => `<option value="${w.publicKey}">${esc(named(w))} · ${short(w.publicKey)}</option>`).join('')}<option value="other">Another address…</option></select></label>
      <input class="in mono" id="wpAddr" placeholder="Solana address" hidden>
      <div class="wp-row"><label class="wp-f">How much<span class="wp-seg" id="wpMode" data-v="all"><button data-v="all" class="on" type="button">Everything</button><button data-v="pct" type="button">A share</button><button data-v="sol" type="button">SOL each</button></span></label><label class="wp-f" id="wpValW" hidden>Amount<input class="in mono" id="wpVal" type="number" min="0" step="0.01" value="50"></label></div>
      <div class="wp-list" id="wpPrev">${from.map((w) => `<div class="wp-li" data-r="${w.publicKey}"><span>${esc(named(w))}</span><code>${short(w.publicKey)}</code><b>…</b></div>`).join('')}</div>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Collect</button>`)
    segs(s); s.querySelector('[data-x2]').onclick = () => (back.hidden = true)
    $('wpTo').onchange = () => ($('wpAddr').hidden = $('wpTo').value !== 'other')
    $('wpMode').addEventListener('change', () => { const m = $('wpMode').dataset.v; $('wpValW').hidden = m === 'all'; $('wpVal').value = m === 'pct' ? 50 : 0.01 })
    ops().then((O) => O.balances(from.map((w) => w.publicKey), rpc())).then((b) => from.forEach((w) => { const el = back.querySelector(`[data-r="${w.publicKey}"] b`); if (el) el.textContent = (b[w.publicKey] || 0).toFixed(4) })).catch(() => {})
    $('wpGo').onclick = async () => {
      let to = $('wpTo').value
      try { if (to === 'phantom') { if (!me()) await connect(); to = me() } else if (to === 'other') { to = $('wpAddr').value.trim(); if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(to)) return say('That is not a Solana address.', true) } } catch (e) { return say(String(e.message || e), true) }
      busy(true); $('wpGo').disabled = true
      try {
        const O = await ops(), r = await O.collect({ from: from.map((w) => ({ secret: w.secretKey })), to, mode: $('wpMode').dataset.v, value: +$('wpVal').value || 0, rpc: rpc() }, say)
        r.forEach((x, i) => { const el = back.querySelector(`[data-r="${from[i].publicKey}"]`); if (el) { el.className = 'wp-li ' + (x.ok ? 'ok' : 'bad'); el.querySelector('b').textContent = x.ok ? '−' + x.sol.toFixed(4) : 'skipped' } })
        const ok = r.filter((x) => x.ok), tot = ok.reduce((a, x) => a + x.sol, 0)
        log({ text: `Collected ${tot.toFixed(4)} SOL from ${ok.length} wallet${ok.length === 1 ? '' : 's'} to ${short(to)}`, sigs: ok.map((x) => x.sig) })
        say(`Collected ${tot.toFixed(4)} SOL from ${ok.length} of ${r.length}.${r.length > ok.length ? ' The rest had nothing to send.' : ''}`); setTimeout(redraw, 1500)
      } catch (e) { say(String(e.message || e), true) }
      busy(false); $('wpGo').disabled = false; $('wpGo').textContent = 'Done'; $('wpGo').onclick = () => (back.hidden = true)
    }
  }
  // tokens: what each selected wallet holds; sell leftovers through Jupiter; close empty accounts for their rent
  async function tokensOf() {
    const ws = selected(); if (!ws.length) return
    const s = sheet('Tokens & rent', `${ws.length} wallet${ws.length > 1 ? 's' : ''} · sells go through Jupiter · closing an empty account returns its rent`, `<div class="wp-list" id="wpT" style="max-height:52vh"><div class="wp-li"><span>Reading…</span></div></div>`,
      `<button class="btn" id="wpClose" type="button">Close empty accounts</button><button class="btn acc" id="wpSellAll" type="button">Sell everything</button>`, true)
    const O = await ops(); let data = []
    const paint = () => {
      $('wpT').innerHTML = data.map((d) => {
        const held = d.list.filter((t) => !t.empty), empty = d.list.filter((t) => t.empty)
        return `<div class="wp-tw"><span>${esc(named(d.w))} <code style="font-weight:400">${short(d.w.publicKey)}</code></span><span style="font-weight:400;color:var(--t3)">${held.length} token${held.length === 1 ? '' : 's'} · ${empty.length} empty (${empty.reduce((a, t) => a + t.rent, 0).toFixed(4)} SOL rent)</span></div>`
          + held.map((t) => `<div class="wp-tok" data-w="${d.w.publicKey}" data-m="${t.mint}"><span><span class="wn2">${esc(t.sym || short(t.mint))}</span> <code>${short(t.mint)}</code></span><span class="amt">${t.ui.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span><button class="btn sm" data-sell type="button">Sell</button></div>`).join('')
      }).join('') || '<div class="wp-li"><span>Nothing in these wallets.</span></div>'
    }
    try {
      data = await Promise.all(ws.map(async (w) => ({ w, list: await O.tokens(w.publicKey, rpc()) })))
      const mints = [...new Set(data.flatMap((d) => d.list.filter((t) => !t.empty).map((t) => t.mint)))]
      if (mints.length) try { const j = await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + mints.slice(0, 100).join(','))).json(); const m = new Map(j.map((x) => [x.id, x.symbol])); data.forEach((d) => d.list.forEach((t) => (t.sym = m.get(t.mint) ? '$' + m.get(t.mint) : ''))) } catch {}
      paint()
    } catch (e) { say(String(e.message || e), true) }
    const sellOne = async (w, mint) => { const r = await O.sell({ secret: w.secretKey, mint, rpc: rpc() }); return r }
    $('wpT').onclick = async (e) => {
      const b = e.target.closest('[data-sell]'); if (!b) return; const row = b.closest('.wp-tok'), w = byAddr(row.dataset.w); b.disabled = true; b.textContent = 'Selling…'
      try { const r = await sellOne(w, row.dataset.m); b.textContent = '+' + r.sol.toFixed(4) + ' SOL'; log({ text: `Sold ${short(row.dataset.m)} from ${named(w)} for ${r.sol.toFixed(4)} SOL`, sigs: [r.sig] }) } catch (x) { b.disabled = false; b.textContent = 'Sell'; say(String(x.message || x), true) }
    }
    $('wpSellAll').onclick = async () => {
      const jobs = [...$('wpT').querySelectorAll('.wp-tok')].filter((r) => !r.querySelector('[data-sell]').disabled)
      if (!jobs.length) return say('Nothing to sell.')
      if (!(await (window.dzzAsk?.('Sell everything?', `${jobs.length} token position${jobs.length > 1 ? 's' : ''} across the selected wallets, all of each, through Jupiter.`, 'Sell everything') ?? Promise.resolve(confirm('Sell everything?'))))) return
      busy(true); let ok = 0, sol = 0
      for (const r of jobs) { const b = r.querySelector('[data-sell]'); b.disabled = true; b.textContent = 'Selling…'; try { const x = await sellOne(byAddr(r.dataset.w), r.dataset.m); ok++; sol += x.sol; b.textContent = '+' + x.sol.toFixed(4) } catch (e) { b.textContent = 'Failed'; b.title = e.message } }
      busy(false); log({ text: `Sold ${ok} position${ok === 1 ? '' : 's'} for ${sol.toFixed(4)} SOL` }); say(`Sold ${ok} of ${jobs.length} for ${sol.toFixed(4)} SOL.`)
    }
    $('wpClose').onclick = async () => {
      busy(true); $('wpClose').disabled = true; let n = 0, sol = 0
      for (const d of data) { if (!d.list.some((t) => t.empty)) continue; say(`Closing in ${named(d.w)}…`); try { const r = await O.closeEmpty({ secret: d.w.secretKey, rpc: rpc() }); n += r.closed; sol += r.sol } catch (e) { say(String(e.message || e), true) } }
      busy(false); log({ text: `Closed ${n} empty token account${n === 1 ? '' : 's'}: ${sol.toFixed(4)} SOL back` }); say(`Closed ${n} empty accounts: ${sol.toFixed(4)} SOL back in the wallets.`); setTimeout(redraw, 1500)
    }
  }
  function toGroup() {
    const ws = selected(); if (!ws.length) return
    const s = sheet('Group', `${ws.length} wallet${ws.length > 1 ? 's' : ''}`, `<label class="wp-f">Group name<input class="in" id="wpGrp" list="wpGrpL" placeholder="e.g. First block"><datalist id="wpGrpL">${groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label><p class="hint" style="margin:0">Leave it empty to take them out of any group. Launch mode can pick a whole group.</p>`,
      `<button class="btn ghost" data-x2 type="button">Cancel</button><button class="btn acc" id="wpGo" type="button">Save</button>`)
    s.querySelector('[data-x2]').onclick = () => (back.hidden = true); setTimeout(() => $('wpGrp').focus(), 30)
    $('wpGo').onclick = () => { const g = $('wpGrp').value.trim(), p = store(); for (const w of p.wallets) if (sel.has(w.publicKey)) { if (g) w.group = g; else delete w.group } privSet(p); back.hidden = true; redraw(); toast(g ? `${ws.length} in ${g}` : 'Taken out of their group') }
  }
  async function exportKeys() {
    const ws = selected(); if (!ws.length) return
    if (!(await (window.dzzAsk?.('Export keys?', `A text file with the private keys of ${ws.length} wallet${ws.length > 1 ? 's' : ''}. Anyone with it controls them.`, 'Download') ?? Promise.resolve(confirm('Export keys?'))))) return
    download(`dzz-keys-${new Date().toISOString().slice(0, 10)}.txt`, await keysText(ws)); log({ text: `Exported ${ws.length} key${ws.length > 1 ? 's' : ''}` })
  }
  function archive() { const p = store(); let n = 0; for (const w of p.wallets) if (sel.has(w.publicKey)) { w.archived = true; n++ } privSet(p); sel.clear(); redraw(); toast(`${n} archived: keys kept, find them under Archived`) }

  // ---------------------------------------------------------------- wiring
  addEventListener('DOMContentLoaded', () => {
    const rows = $('wRows'); if (!rows) return
    new MutationObserver(() => decorate()).observe(rows, { childList: true })
    document.addEventListener('change', (e) => {
      const c = e.target.closest?.('[data-sel]'); if (c) { c.checked ? sel.add(c.dataset.sel) : sel.delete(c.dataset.sel); decorate(); bar(); return }
      if (e.target.id === 'wpAll') { const on = e.target.checked; for (const a of shownAddrs()) on ? sel.add(a) : sel.delete(a); decorate(); bar() }
    })
    document.addEventListener('click', (e) => {
      if (e.target.id === 'wpClear') { e.preventDefault(); sel.clear(); decorate(); bar(); return }
      const g = e.target.closest('#wpGroups [data-g]'); if (g) { group = g.dataset.g; decorate(); bar(); return }
      const b = e.target.closest('#wpBar [data-op]'); if (!b || b.disabled) return
      ;({ create, import: importKeys, send: sendTo, collect: collectFrom, tokens: tokensOf, group: toGroup, export: exportKeys, archive })[b.dataset.op]?.()
    })
    addEventListener('hashchange', () => { if (location.hash.startsWith('#wallets')) setTimeout(() => { decorate(); bar() }, 60) })
    setTimeout(() => { decorate(); bar() }, 300)
  })
  window.DzzWalletGroups = { groups, inGroup: (g) => live().filter((w) => w.group === g).map((w) => w.publicKey) }
})()
