// Inbox: e-mail addresses for your coins, read inside dzz (store: dzz-store/src/mail.js). Receive only.
// A message is untrusted: text is escaped, HTML is shown in a sandboxed frame with no scripts, and its pictures stay off until asked for.
;(() => {
  const STORE = 'https://dzz-store.trenchcounty.workers.dev', V = document.querySelector('.view[data-view="inbox"]'); if (!V) return
  const $ = (id) => document.getElementById(id), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const LS = (k) => { try { return localStorage.getItem(k) || '' } catch { return '' } }
  const css = document.createElement('style'); css.textContent = `
.mbx { display: grid; grid-template-columns: 290px minmax(0, 1fr); gap: 12px; align-items: start; }
.mbx-wip { display: inline-block; margin-left: 10px; padding: 2px 8px; border: 1px solid var(--line2); border-radius: 6px; font: 500 11px/16px var(--ui); letter-spacing: 0; color: var(--acc); vertical-align: 3px; } .mbx-note { margin: 0 0 12px; padding: 10px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--s1); font: 400 13px/1.5 var(--ui); color: var(--t2); } .mbx-note b { color: var(--ink); font-weight: 500; }
.mbx .card { padding: 0; overflow: hidden; } .mbx-top { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--line); min-height: 57px; } .mbx-top h3 { margin: 0; font: 500 14px var(--head); } .mbx-top .end { margin-left: auto; display: flex; gap: 6px; align-items: center; }
.mbx-new { padding: 12px 14px 14px; border-bottom: 1px solid var(--line); display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; } .mbx-f { display: flex; align-items: center; border: 1px solid var(--line); border-radius: 8px; background: var(--s2); padding-right: 10px; } .mbx-f:focus-within { border-color: var(--line2); } .mbx-f input { all: unset; flex: 1 1 0; width: 0; min-width: 0; padding: 8px 10px; font: 400 13px var(--mono); color: var(--ink); } .mbx-f span { font: 400 12px var(--mono); color: var(--t3); }
.mbx-sug { display: flex; flex-wrap: wrap; gap: 5px; } .mbx-sug button { all: unset; cursor: pointer; font: 400 11.5px/20px var(--mono); color: var(--t2); border: 1px solid var(--line); border-radius: 6px; padding: 0 7px; } .mbx-sug button:hover { color: var(--ink); border-color: var(--line2); } .mbx-err { font-size: 12px; color: var(--bad); margin: 0; }
.mbx-boxes { max-height: 62vh; overflow: auto; } .mbx-box { display: flex; align-items: center; border-bottom: 1px solid var(--line); } .mbx-box:last-child { border-bottom: 0; } .mbx-box > button:first-child { all: unset; cursor: pointer; flex: 1; min-width: 0; padding: 11px 0 11px 14px; } .mbx-box b { display: block; font: 500 13px var(--ui); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .mbx-box small { font: 400 11.5px var(--mono); color: var(--t3); } .mbx-box:hover, .mbx-box.on { background: var(--s2); } .mbx-box .un { font: 500 11px var(--mono); color: var(--acc); padding: 0 4px; } .mbx-ic { all: unset; cursor: pointer; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; color: var(--t3); flex: none; } .mbx-ic:hover { color: var(--ink); background: var(--s2); } .mbx-ic:focus-visible, .mbx-m:focus-visible, .mbx-box button:focus-visible, .mbx-sug button:focus-visible { outline: 2px solid var(--acc); outline-offset: -2px; } .mbx-ic svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; } .mbx-box .mbx-ic:last-child { margin-right: 8px; }
.mbx-row { display: flex; align-items: center; border-bottom: 1px solid var(--line); } .mbx-row:last-child { border-bottom: 0; } .mbx-row:hover { background: var(--s2); } .mbx-m { all: unset; cursor: pointer; flex: 1; min-width: 0; display: grid; grid-template-columns: 150px minmax(0, 1fr) auto; gap: 14px; align-items: center; padding: 12px 14px; } .mbx-m .f { font: 400 13px var(--ui); color: var(--t2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .mbx-m .s { min-width: 0; } .mbx-m .s b, .mbx-m .s small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .mbx-m .s b { font: 400 13px var(--ui); color: var(--t2); } .mbx-m .s small { font: 400 12px var(--ui); color: var(--t3); margin-top: 1px; } .mbx-m time { font: 400 11.5px var(--mono); color: var(--t3); } .mbx-row.new .f, .mbx-row.new .s b { color: var(--ink); font-weight: 600; }
.mbx-code { all: unset; cursor: pointer; font: 500 13px var(--mono); letter-spacing: .04em; color: var(--ink); border: 1px solid var(--line2); border-radius: 8px; padding: 5px 10px; margin-right: 14px; white-space: nowrap; } .mbx-code:hover { border-color: var(--acc); } .mbx-code:focus-visible { outline: 2px solid var(--acc); }
.mbx-none { padding: 54px 24px; text-align: center; color: var(--t3); font-size: 13px; } .mbx-none b { display: block; color: var(--ink); font: 500 15px var(--head); margin-bottom: 6px; } .mbx-none .btn { margin-top: 14px; }
.mbx-hd { padding: 16px 18px; border-bottom: 1px solid var(--line); } .mbx-hd h2 { margin: 0 0 8px; font: 500 18px/1.3 var(--head); overflow-wrap: anywhere; } .mbx-hd p { margin: 0; font: 400 12.5px/1.6 var(--ui); color: var(--t3); overflow-wrap: anywhere; } .mbx-hd p b { color: var(--t2); font-weight: 500; } .mbx-big { display: flex; align-items: center; gap: 14px; padding: 14px 18px; border-bottom: 1px solid var(--line); } .mbx-big strong { font: 500 28px var(--mono); letter-spacing: .08em; } .mbx-big .btn { margin-left: auto; }
.mbx-body { padding: 18px; font: 400 14px/1.6 var(--ui); color: var(--t2); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 60vh; overflow: auto; } .mbx-body a { color: var(--acc); } .mbx-fr { display: block; width: 100%; height: 60vh; border: 0; background: #fff; } .mbx-ft { display: flex; gap: 12px; align-items: center; padding: 10px 14px; border-top: 1px solid var(--line); font-size: 12px; color: var(--t3); }
@media (max-width: 900px) { .mbx { grid-template-columns: minmax(0, 1fr); } .mbx-boxes { max-height: 240px; } .mbx-m { grid-template-columns: minmax(0, 1fr) auto; gap: 2px 10px; } .mbx-m .f { grid-column: 1; } .mbx-m time { grid-column: 2; grid-row: 1; } .mbx-m .s { grid-column: 1 / -1; } .mbx-code { margin-right: 10px; padding: 5px 8px; } }`
  document.head.appendChild(css)
  const I = { copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>', bin: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1.5 1.5 0 0 0 1.5 1.4h7A1.5 1.5 0 0 0 17 19l1-12M9 7V4.5h6V7"/>', back: '<path d="M15 5l-7 7 7 7"/>', dice: '<path d="M4 8h3.5c4.5 0 4.5 8 9 8H20M4 16h3.500c1.5 0 2.5-.9 3.3-2M13.2 10c.8-1.1 1.8-2 3.3-2H20M17.5 5.5 20 8l-2.5 2.500M17.5 13.5 20 16l-2.5 2.5"/>' }, svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`
  const toast = (t, bad) => { const el = $('toast'); if (!el) return; el.textContent = t; el.className = 'toast on' + (bad ? ' err' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => (el.className = 'toast'), 2600) }
  const copy = async (t, what) => { try { await navigator.clipboard.writeText(t); toast(what + ' copied') } catch { toast('Copying is blocked here', true) } }
  async function api(path, body) {
    const t = LS('dzz.profile'), r = await fetch(STORE + '/p/mail' + path, { method: body ? 'POST' : 'GET', headers: { ...(t ? { authorization: 'Bearer ' + t } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
    const j = await r.json().catch(() => ({ error: 'The inbox did not answer. Try again in a moment.' })); if (j.error) throw new Error(j.error); return j
  }
  const when = (t) => { const d = new Date(t), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) }
  let D = null, box = '', open = null, pics = false, err = '', making = false, busyUntil = 0, timer = 0, dropAsk = ''
  const on = () => !V.hidden && document.visibilityState === 'visible'
  const unread = (a) => D.mails.filter((m) => !m.seen && (!a || m.addr === a)).length

  function draw() {
    const nav = $('navInbox'); if (nav) nav.textContent = D && unread() ? unread() : ''
    if (V.hidden) return
    if (!LS('dzz.profile')) { V.innerHTML = head() + '<div class="card"><div class="mbx-none"><b>Sign in to use the inbox</b>Your addresses belong to your dzz account, so they follow you to any device.<br><a class="btn acc" href="#account">Sign in</a></div></div>'; return }
    if (!D) { V.innerHTML = head() + `<div class="card"><div class="mbx-none">${err ? `<b>Could not open the inbox</b>${esc(err)}<br><button class="btn" type="button" data-ib="again">Try again</button>` : 'reading…'}</div></div>`; return }
    const typed = $('ibName')?.value, focus = document.activeElement?.id === 'ibName', top = V.querySelector('.mbx-boxes')?.scrollTop || 0
    V.innerHTML = head() + `<div class="mbx"><div class="card"><div class="mbx-top"><h3>Addresses</h3><span class="end"><button class="btn sm" type="button" data-ib="make">${making ? 'Close' : 'New address'}</button></span></div>${making ? form() : ''}<div class="mbx-boxes">${boxes()}</div></div><div class="card" id="ibMain">${open ? reader() : list()}</div></div>`
    if (making && typed != null) $('ibName').value = typed; if (making && focus) $('ibName').focus()
    V.querySelector('.mbx-boxes').scrollTop = top; if (open?.html && !open.plain) frame()
  }
  const head = () => '<div class="vh"><div><h2>Inbox<span class="mbx-wip">In progress</span></h2><p>An e-mail address for each coin, for its X account, Telegram or domain. Mail arrives here and opens only from your account. It can receive, not send.</p></div></div><p class="mbx-note"><b>Still being built.</b> Some sites, X included, may not accept these addresses yet. Don’t use one for an account you can’t afford to lose.</p>'
  const form = () => {
    const have = new Set(D.boxes.map((b) => b.addr.split('@')[0])), sug = [...new Set((window.DzzDash?.data?.()?.list || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map((c) => String(c.symbol || '').toLowerCase().replace(/[^a-z0-9]/g, '')).filter((s) => s.length > 1 && s.length < 25 && !have.has(s)))].slice(0, 6)
    return `<form class="mbx-new" id="ibForm"><label class="mbx-f"><input id="ibName" placeholder="coin name" maxlength="30" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Address name"><span>@${esc(D.domain)}</span></label>${sug.length ? `<div class="mbx-sug">${sug.map((s) => `<button type="button" data-ibs="${s}">${s}</button>`).join('')}</div>` : ''}<div style="display:flex;gap:6px"><button class="btn acc" style="flex:1" type="submit">Create</button><button class="btn" type="button" data-ib="dice" title="Random name" aria-label="Random name"><svg class="ic sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${I.dice}</svg></button></div>${err ? `<p class="mbx-err">${esc(err)}</p>` : ''}</form>`
  }
  const boxes = () => !D.boxes.length ? '<div class="mbx-none" style="padding:28px 18px">No addresses yet.</div>' : `<div class="mbx-box${box ? '' : ' on'}"><button type="button" data-ibb=""><b>All mail</b></button>${unread() ? `<span class="un" style="margin-right:14px">${unread()}</span>` : ''}</div>` + D.boxes.map((b) => `<div class="mbx-box${box === b.addr ? ' on' : ''}"><button type="button" data-ibb="${esc(b.addr)}" title="${esc(b.addr)}"><b>${esc(b.addr.split('@')[0])}</b><small>${dropAsk === b.addr ? 'Stop receiving here?' : '@' + esc(D.domain)}</small></button>${dropAsk === b.addr ? `<button class="btn sm" type="button" data-ibd="${esc(b.addr)}">Remove</button><button class="btn sm" type="button" data-ib="keep" style="margin:0 8px 0 5px">Keep</button>` : `${unread(b.addr) ? `<span class="un">${unread(b.addr)}</span>` : ''}<button class="mbx-ic" type="button" data-ibc="${esc(b.addr)}" title="Copy address" aria-label="Copy ${esc(b.addr)}">${svg('copy')}</button><button class="mbx-ic" type="button" data-iba="${esc(b.addr)}" title="Remove address" aria-label="Remove ${esc(b.addr)}">${svg('bin')}</button>`}</div>`).join('')
  const codeBtn = (m) => m.code ? `<button class="mbx-code" type="button" data-ibk="${esc(m.code)}" title="Copy code">${esc(m.code)}</button>` : ''
  function list() {
    const l = D.mails.filter((m) => !box || m.addr === box)
    return `<div class="mbx-top"><h3>${box ? esc(box) : 'All mail'}</h3><span class="end">${box ? `<button class="btn sm" type="button" data-ibc="${esc(box)}">Copy address</button>` : ''}</span></div>` + (l.length ? l.map((m) => `<div class="mbx-row${m.seen ? '' : ' new'}"><button class="mbx-m" type="button" data-ibm="${esc(m.id)}"><span class="f">${esc(m.from_n || m.from_a)}</span><span class="s"><b>${esc(m.subject || '(no subject)')}</b><small>${box ? '' : esc(m.addr.split('@')[0]) + ' · '}${esc(m.snip)}</small></span><time>${when(m.t)}</time></button>${codeBtn(m)}</div>`).join('')
      : `<div class="mbx-none"><b>${D.boxes.length ? 'Waiting for mail' : 'Make your first address'}</b>${D.boxes.length ? 'New messages show up here by themselves, with the login code ready to copy.' : 'Use it to sign a coin up on X, Telegram or anywhere else.'}${D.boxes.length || making ? '' : '<br><button class="btn acc" type="button" data-ib="make">New address</button>'}</div>`)
  }
  function reader() {
    const m = open, links = esc(m.text || '').replace(/https?:\/\/[^\s<]+?(?=(?:&gt;|&quot;|&#39;|[).,;:!?\]])*(?:\s|$))/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`)
    return `<div class="mbx-top"><button class="mbx-ic" type="button" data-ib="back" title="Back" aria-label="Back to the list">${svg('back')}</button><h3>${box ? esc(box) : 'All mail'}</h3><span class="end"><button class="btn sm" type="button" data-ib="del">Delete</button></span></div>
      <div class="mbx-hd"><h2>${esc(m.subject || '(no subject)')}</h2><p><b>${esc(m.from_n || m.from_a)}</b> ${m.from_n ? '&lt;' + esc(m.from_a) + '&gt;' : ''}<br>to ${esc(m.addr)} · ${esc(new Date(m.t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</p></div>
      ${m.code ? `<div class="mbx-big"><strong>${esc(m.code)}</strong><button class="btn acc" type="button" data-ibk="${esc(m.code)}">Copy code</button></div>` : ''}
      ${m.html && !m.plain ? '<iframe class="mbx-fr" id="ibFr" title="Message" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer"></iframe>' : `<div class="mbx-body">${links || 'This message is empty.'}</div>`}
      ${m.html || m.files ? `<div class="mbx-ft">${m.html ? `<button class="btn sm" type="button" data-ib="plain">${m.plain ? 'Show design' : 'Show as text'}</button>${m.plain || pics ? '' : '<button class="btn sm" type="button" data-ib="pics" title="Pictures can tell the sender you opened this">Show pictures</button>'}` : ''}${m.files ? `<span>${m.files} attached file${m.files > 1 ? 's' : ''} not kept</span>` : ''}</div>` : ''}`
  }
  function frame() {
    const f = $('ibFr'); if (!f) return
    f.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:${pics ? ' https:' : ''}; font-src data:"><meta name="referrer" content="no-referrer"><base target="_blank"><style>body{margin:16px;font:14px/1.5 system-ui,sans-serif;color:#111;overflow-wrap:anywhere}img{max-width:100%}</style>${open.html}`
  }
  async function load(force) {
    if (!LS('dzz.profile')) { D = null; return draw() }
    try {
      const j = await api(D && !force ? '?since=' + D.at : ''); err = making ? err : ''
      if (j.same) return
      const had = new Set((D?.mails || []).map((m) => m.id)), fresh = D ? j.mails.filter((m) => !had.has(m.id) && !m.seen) : []
      D = j; if (box && !D.boxes.some((b) => b.addr === box)) box = ''
      if (fresh[0]) { toast(fresh[0].code ? `Code ${fresh[0].code} from ${fresh[0].from_n || fresh[0].from_a}` : `New mail from ${fresh[0].from_n || fresh[0].from_a}`); busyUntil = Date.now() + 300000 }
      if (open) { const nav = $('navInbox'); if (nav) nav.textContent = unread() || ''; V.querySelector('.mbx-boxes') && (V.querySelector('.mbx-boxes').innerHTML = boxes()) } else draw()
    } catch (e) { if (!D) { err = e.message; draw() } }
  }
  // asks every 5 s while you are waiting for something (5 minutes after you do anything here), then every 30 s; never in the background
  function tick() { clearTimeout(timer); if (!on()) return; timer = setTimeout(async () => { if (on()) await load(); tick() }, Date.now() < busyUntil ? 5000 : 30000) }
  const touch = () => { busyUntil = Date.now() + 300000; tick() }
  async function create(name) {
    err = ''; if (!name) { err = 'Type a name first.'; return draw() }
    try { const r = await api('/new', { name, pass: LS('dzz.gate') }); making = false; box = r.addr; open = null; await load(true); draw(); copy(r.addr, r.addr) } catch (e) { err = e.message; draw() }
  }
  V.addEventListener('submit', (e) => { if (e.target.id === 'ibForm') { e.preventDefault(); create($('ibName').value.trim().toLowerCase()) } })
  V.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b || !V.contains(b)) return; const d = b.dataset, a = d.ib; touch()
    if (d.ibk) return copy(d.ibk, 'Code')
    if (d.ibc) return copy(d.ibc, 'Address')
    if (d.ibs) { $('ibName').value = d.ibs; return $('ibName').focus() }
    if (d.ibb != null) { box = d.ibb; open = null; dropAsk = ''; return draw() }
    if (d.iba) { dropAsk = d.iba; return draw() }
    if (d.ibd) { try { await api('/drop', { addr: d.ibd }); dropAsk = ''; if (box === d.ibd) box = ''; await load(true); toast('Address removed. It stays yours: create it again to turn it back on.') } catch (x) { toast(x.message, true) } return draw() }
    if (d.ibm) { try { const m = (await api('/msg?id=' + encodeURIComponent(d.ibm))).mail; open = m; pics = false; const s = D.mails.find((x) => x.id === m.id); if (s) s.seen = 1; draw() } catch (x) { toast(x.message, true) } return }
    if (a === 'make') { making = !making; err = ''; draw(); return $('ibName')?.focus() }
    if (a === 'dice') { const L = 'bcdfghjklmnprstvz', O = 'aeiou', r = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]; $('ibName').value = r(L) + r(O) + r(L) + r(O) + r(L) + r('0123456789') + r('0123456789'); return }
    if (a === 'keep') { dropAsk = ''; return draw() }
    if (a === 'again') { err = ''; draw(); return load(true) }
    if (a === 'back') { open = null; return draw() }
    if (a === 'plain') { open.plain = !open.plain; return draw() }
    if (a === 'pics') { pics = true; return draw() }
    if (a === 'del') { try { await api('/del', { id: open.id }); D.mails = D.mails.filter((m) => m.id !== open.id); open = null; draw(); toast('Message deleted') } catch (x) { toast(x.message, true) } }
  })
  const enter = () => { if (!on()) return clearTimeout(timer); touch(); draw(); load() }
  new MutationObserver(enter).observe(V, { attributes: true, attributeFilter: ['hidden'] })
  document.addEventListener('visibilitychange', enter)
  addEventListener('dzz-auth', () => { if (!LS('dzz.profile')) { D = null; open = null; box = ''; draw() } else if (!D) load() })
  if (on()) enter(); else setTimeout(() => LS('dzz.profile') && !D && load(), 4000)   // the count beside Inbox in the menu
  window.DzzInbox = { load: () => load(true) }
})()
