// dzz launch tools (beside the Launches page):
//   · Clone: paste any coin's address in the launch card -> its name, ticker, description, picture, X / website / Telegram
//     (Jupiter's token data, then the coin's own metadata through /api/caimg, the same path "paste a CA to use its picture" uses)
//   · Relaunch: a launched coin (the Launches list, My coins, History) -> a new draft with the same details, venue and settings;
//     it launches at a new address
//   · Post on X: after a launch, X's compose window with a short text you can edit (name, $TICKER, CA, link); optionally opened by
//     itself after every launch. A web intent: no X keys, nothing posted for you.
//   · Token check: any coin's mint / freeze authority, metadata, supply, top 10 holders (curve, pools and locks left out), the dev
//     wallet's launch buy and what it holds now, the wallets that bought in the creation slot, LP state. Read only (kit walletops
//     check(): the RPC from Settings, the site's gateway, publicnode, Solana's own; Jupiter's token data).
//     window.DzzTokenCheck.open(mint) opens it from anywhere (the Live screen header can call it).
// Uses the app page's own globals where they exist: extFill-free (its own fill), useCaPicture, pick, pic64, venue, st, dzzToast.
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const toast = (t, e) => window.dzzToast?.(t, e)
  const isMint = (a) => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(a || '').trim())
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  const rpc = () => (typeof st !== 'undefined' && st?.settings?.rpc) || undefined
  const OPS_JS = '/assets/walletops.js?v=4'
  let opsP = null
  const ops = () => window.DzzOps ? Promise.resolve(window.DzzOps) : (opsP ||= new Promise((ok, no) => {
    const old = [...document.scripts].find((x) => x.src.includes('/assets/walletops.js'))
    if (old) { old.addEventListener('load', () => ok(window.DzzOps)); old.addEventListener('error', () => no(new Error('could not load the coin tools'))); setTimeout(() => window.DzzOps && ok(window.DzzOps), 50); return }
    const s = document.createElement('script'); s.src = OPS_JS; s.onload = () => ok(window.DzzOps); s.onerror = () => { opsP = null; no(new Error('could not load the coin tools')) }; document.head.appendChild(s)
  }))
  const jupToken = async (mint) => { try { const j = await (await fetch('https://lite-api.jup.ag/tokens/v2/search?query=' + mint)).json(); return (Array.isArray(j) ? j : []).find((x) => x.id === mint) || null } catch { return null } }

  // ---------------------------------------------------------------- styles (Settings look: var(--ui), quiet surfaces)
  const css = document.createElement('style')
  css.textContent = `
.lt-pop { position: absolute; right: 52px; top: 50px; z-index: 5; width: min(420px, calc(100% - 24px)); padding: 12px; border-radius: 10px; border: 1px solid #26272b; background: #141416; box-shadow: 0 18px 50px -18px #000; display: grid; gap: 8px; animation: ltIn .12s ease-out; }
.lt-pop[hidden] { display: none; } @keyframes ltIn { from { opacity: 0; transform: translateY(-4px); } }
.lt-pop b { font: 600 13px var(--ui); color: #f0f5f5; } .lt-pop small { font: 400 12px/16px var(--ui); color: #676e70; } .lt-pop small.err { color: var(--bad); }
.lt-pop .r { display: flex; gap: 6px; } .lt-pop .r .in { flex: 1; min-width: 0; height: 34px; background: #0a0a0a; border: 1px solid #1f2024; border-radius: 8px; padding: 0 10px; color: #f0f5f5; font: 400 13px var(--mono); }
.lt-pop .r .btn { height: 34px; border-radius: 8px; }
.lc { position: relative; }
.lc-f .lt-xauto { display: inline-flex; align-items: center; gap: 7px; font: 500 12px var(--ui); color: #c8ccce; cursor: pointer; user-select: none; margin-right: 4px; } .lc-f .lt-xauto input { accent-color: var(--acc); }
.lt-x { margin-top: 14px; padding: 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--s1); display: grid; gap: 8px; }
.lt-x .h { display: flex; align-items: center; gap: 8px; font: 600 12px var(--ui); letter-spacing: .5px; text-transform: uppercase; color: var(--t3); } .lt-x .h svg { width: 13px; height: 13px; }
.lt-x textarea { width: 100%; min-height: 116px; resize: vertical; border-radius: 8px; border: 1px solid var(--line); background: var(--s0, #0a0a0a); color: var(--ink); font: 400 13px/1.45 var(--ui); padding: 8px 10px; outline: 0; }
.lt-x textarea:focus { border-color: rgba(var(--acc-rgb), .6); }
.lt-x .f { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .lt-x .f .n { margin-right: auto; font: 400 11.5px var(--mono); color: var(--t3); } .lt-x .f .n.over { color: var(--bad); }
.lt-x .f label { display: inline-flex; align-items: center; gap: 6px; font: 500 12px var(--ui); color: var(--t2); cursor: pointer; } .lt-x .f label input { accent-color: var(--acc); }
.lt-x .f a.lk { font: 500 12px var(--ui); color: var(--t3); border: 0; margin: 0; } .lt-x .f a.lk:hover { color: var(--ink); }
.lt-x .f .btn { height: 32px; border-radius: 8px; margin: 0; border-bottom: 0; }
.lt-x .warn { font: 400 12px var(--ui); color: #f2c46d; }
.lt-hr { color: var(--t3) !important; } .lt-hr svg { vertical-align: -1px; margin-right: 4px; }
.lx-it .re { all: unset; opacity: 0; width: 22px; height: 22px; border-radius: 6px; display: grid; place-items: center; color: var(--t3); font-size: 13px; } .lx-it:hover .re { opacity: 1; } .lx-it .re:hover { background: var(--s3); color: var(--ink); }
.lx-chk { margin: 6px 12px 0; height: 32px; display: flex; align-items: center; gap: 8px; padding: 0 10px; border-radius: 8px; border: 1px solid var(--line); background: none; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; }
.lx-chk:hover { color: var(--ink); border-color: var(--line2); } .lx-chk svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
/* token check */
.tc-back { position: fixed; inset: 0; z-index: 94; display: grid; place-items: center; padding: 16px; background: rgba(4,5,8,.6); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
.tc-back[hidden] { display: none; }
.tc { width: min(880px, 100%); max-height: calc(100vh - 32px); overflow: auto; border-radius: 12px; border: 1px solid #1f2024; background: #121212; box-shadow: 0 40px 100px -30px #000; font: 400 13px var(--ui); color: #c8ccce; }
.tc-h { display: flex; align-items: center; gap: 12px; padding: 12px 16px; border-bottom: 1px solid #1f2024; position: sticky; top: 0; background: #121212; z-index: 1; }
.tc-h .pic { width: 40px; height: 40px; border-radius: 9px; background: #1a1b1e; overflow: hidden; display: grid; place-items: center; font: 600 15px var(--mono); color: #676e70; flex: none; } .tc-h .pic img { width: 100%; height: 100%; object-fit: cover; }
.tc-h .t { flex: 1; min-width: 0; } .tc-h .t b { display: block; font: 600 16px/22px var(--head, var(--ui)); color: #f0f5f5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tc-h .t b span { font: 500 12.5px var(--mono); color: #676e70; margin-left: 6px; }
.tc-h .t small { display: flex; gap: 10px; align-items: center; font: 400 12px var(--mono); color: #676e70; } .tc-h .t small a { color: #8a9093; text-decoration: none; } .tc-h .t small a:hover { color: #f0f5f5; }
.tc-x { all: unset; cursor: pointer; width: 30px; height: 30px; border-radius: 7px; display: grid; place-items: center; color: #676e70; } .tc-x:hover { background: #1f2024; color: #f0f5f5; }
.tc-q { display: flex; gap: 6px; padding: 12px 16px 0; } .tc-q .in { flex: 1; min-width: 0; height: 36px; background: #0a0a0a; border: 1px solid #1f2024; border-radius: 8px; padding: 0 10px; color: #f0f5f5; font: 400 13px var(--mono); outline: 0; } .tc-q .in:focus { border-color: rgba(var(--acc-rgb), .6); }
.tc-q .btn { height: 36px; border-radius: 8px; }
.tc-b { padding: 12px 16px 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.tc-s { border: 1px solid #1f2024; border-radius: 10px; background: #0e0e10; padding: 10px 12px; display: grid; gap: 6px; align-content: start; min-width: 0; }
.tc-s.w { grid-column: 1 / -1; }
.tc-s h4 { margin: 0 0 2px; font: 500 11px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; display: flex; justify-content: space-between; gap: 8px; } .tc-s h4 em { font-style: normal; text-transform: none; letter-spacing: 0; color: #575d60; }
.tc-r { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; font-size: 13px; } .tc-r span { color: #8a9093; } .tc-r b { font: 500 12.5px var(--mono); color: #f0f5f5; text-align: right; overflow-wrap: anywhere; } .tc-r b a { color: inherit; text-decoration: none; border-bottom: 1px dotted #3a3c42; }
.tc-ok { color: #6fdc9c !important; } .tc-bad { color: #ff8a7a !important; } .tc-warn { color: #f2c46d !important; }
.tc-big { display: flex; align-items: baseline; gap: 8px; } .tc-big b { font: 600 22px/1 var(--mono); color: #f0f5f5; } .tc-big span { font-size: 12px; color: #676e70; }
.tc-bar { height: 4px; border-radius: 4px; background: #1f2024; overflow: hidden; } .tc-bar i { display: block; height: 100%; background: var(--acc); border-radius: 4px; }
.tc-hl { display: grid; gap: 1px; } .tc-hl div { display: grid; grid-template-columns: 18px minmax(0, 1fr) 64px 70px; gap: 8px; align-items: center; padding: 3px 0; font: 400 12px var(--mono); color: #c8ccce; }
.tc-hl div i { font-style: normal; color: #575d60; } .tc-hl div a { color: inherit; text-decoration: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .tc-hl div a:hover { color: #f0f5f5; } .tc-hl div em { font-style: normal; text-align: right; }
.tc-hl div.p { color: #676e70; } .tc-hl div.p a { color: #676e70; }
.tc-chips { display: flex; flex-wrap: wrap; gap: 5px; } .tc-chips span { padding: 2px 7px; border-radius: 5px; background: #17181b; border: 1px solid #222327; font: 500 11px var(--ui); color: #9aa0a3; }
.tc-wait { grid-column: 1 / -1; padding: 30px 0; text-align: center; color: #676e70; font-size: 13px; } .tc-wait.err { color: var(--bad); }
.tc-n { grid-column: 1 / -1; font: 400 11.5px/1.5 var(--ui); color: #575d60; }
@media (max-width: 760px) { .tc-b { grid-template-columns: 1fr; } }`
  document.head.appendChild(css)

  // ---------------------------------------------------------------- Clone from CA
  // fill one field the way typing would (the draft autosaves on input)
  const set = (id, v) => { const el = $(id); if (!el || v == null) return; el.value = String(v).slice(0, el.maxLength > 0 ? el.maxLength : 1000); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }
  const stamp = (d) => (typeof ownStamp === 'function' ? ownStamp(d) : d)
  // everything a clone needs, started as early as possible (Trenches calls prefetch when the pointer reaches a coin's Launch
  // button) and kept for 2 minutes: Jupiter's token, the coin's own metadata, and its picture as a ready file
  const PRE = new Map()
  function prefetch(ca, hint = {}) {
    ca = String(ca || '').trim(); if (!isMint(ca)) return null
    const h = PRE.get(ca); if (h && Date.now() - h.at < 120000) return h
    const jup = jupToken(ca), meta = fetch('/api/caimg?meta=1&ca=' + encodeURIComponent(ca)).then((r) => (r.ok ? r.json() : null)).catch(() => null)
    const blobOf = (u) => fetch(u).then((r) => (r.ok ? r.blob() : null)).then((b) => (b && /^image\//.test(b.type) && b.size > 200 ? b : null)).catch(() => null)
    // the picture: the row's own icon straight away, else Jupiter's icon, else the site's CA picture path
    const img = (async () => (hint.icon && (await blobOf(hint.icon))) || (await jup.then((j) => (j?.icon ? blobOf(j.icon) : null))) || (await blobOf('/api/caimg?ca=' + encodeURIComponent(ca))))()
    const e = { at: Date.now(), jup, meta, img }; PRE.set(ca, e); if (PRE.size > 40) PRE.delete(PRE.keys().next().value)
    return e
  }
  // hint = what the caller already knows (a Trenches row: name, sym, icon): filled at once, the rest follows as it arrives
  async function cloneFrom(ca, say = () => {}, hint = {}) {
    ca = String(ca || '').trim(); if (!isMint(ca)) throw new Error('That is not a coin address.')
    const P = prefetch(ca, hint)
    if (hint.name) set('name', hint.name); if (hint.sym) set('sym', String(hint.sym).replace(/[^A-Za-z0-9=]/g, '').slice(0, window.dzzSymMax?.() || 13))
    say(hint.name ? 'Copying the picture…' : 'Reading the coin…')
    // the picture and the details in parallel; the picture usually wins (it is the row's own icon)
    const picP = P.img.then(async (b) => { if (!b || typeof pick !== 'function') return false; try { await pick(new File([b], 'coin', { type: b.type })); return true } catch { return false } })
    const [jup, meta] = await Promise.all([P.jup, P.meta])
    if (!jup && !meta && !hint.name) throw new Error('No coin found at that address.')
    const name = meta?.name || jup?.name || hint.name || '', sym = (meta?.symbol || jup?.symbol || hint.sym || '').replace(/[^A-Za-z0-9=]/g, '').slice(0, window.dzzSymMax?.() || 13)
    set('name', name); set('sym', sym); set('desc', stamp(meta?.description || ''))
    set('x', meta?.twitter || jup?.twitter || ''); set('web', meta?.website || jup?.website || ''); set('tg', meta?.telegram || jup?.telegram || '')
    let pic = await picP
    if (!pic) {   // last resort: the app's own CA picture path (server side, any host)
      try { if (typeof useCaPicture === 'function' && $('caImg')) { const before = typeof pic64 !== 'undefined' ? pic64 : null; $('caImg').value = ca; await useCaPicture(); pic = typeof pic64 !== 'undefined' && !!pic64 && pic64 !== before } } catch {}
    }
    return { name, sym, pic, socials: [meta?.twitter || jup?.twitter, meta?.website || jup?.website, meta?.telegram || jup?.telegram].filter(Boolean).length }
  }
  function cloneUi() {
    const h = document.querySelector('#lcBack .lc-h .acts'); if (!h || $('ltClone')) return
    h.insertAdjacentHTML('afterbegin', `<button type="button" class="btn sm ghost" id="ltClone" title="Fill this card from any coin's address">Clone</button>`)
    document.querySelector('#lcBack .lc').insertAdjacentHTML('beforeend', `<div class="lt-pop" id="ltCloneP" hidden><b>Clone a coin</b><small>Paste any coin's address (pump.fun, Meteora, any Solana token). Its name, ticker, description, picture and links fill this card.</small><div class="r"><input class="in" id="ltCa" placeholder="Coin address" spellcheck="false" autocomplete="off"><button type="button" class="btn acc" id="ltCloneGo">Clone</button></div><small id="ltCloneM"></small></div>`)
    const pop = $('ltCloneP'), m = $('ltCloneM'), say = (t, e) => { m.textContent = t || ''; m.className = e ? 'err' : '' }
    $('ltClone').onclick = (e) => { e.stopPropagation(); pop.hidden = !pop.hidden; if (!pop.hidden) { say(''); setTimeout(() => $('ltCa').focus(), 20) } }
    const go = async () => {
      const b = $('ltCloneGo'); b.disabled = true
      try { const r = await cloneFrom($('ltCa').value, say); say(`Copied ${r.sym ? '$' + r.sym : r.name}${r.pic ? ', its picture' : ''}${r.socials ? ` and ${r.socials} link${r.socials > 1 ? 's' : ''}` : ''}.`); $('ltCa').value = ''; setTimeout(() => (pop.hidden = true), 1400) }
      catch (e) { say(String(e.message || e), true) }
      b.disabled = false
    }
    $('ltCloneGo').onclick = go
    $('ltCa').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go() } if (e.key === 'Escape') { e.stopPropagation(); pop.hidden = true } }
    document.addEventListener('mousedown', (e) => { if (!pop.hidden && !e.target.closest('#ltCloneP, #ltClone')) pop.hidden = true })
  }

  // ---------------------------------------------------------------- Relaunch
  const hist = () => { try { return JSON.parse(localStorage.getItem('dzz-history') || '[]') } catch { return [] } }
  const venueOfMint = async (mint) => {
    const h = [...hist(), ...(window.dzzAccountCoins || [])].find((x) => x?.mint === mint); if (h?.venue) return h.venue
    const j = await jupToken(mint); return /pump/i.test(j?.launchpad || '') || /pump$/.test(mint) ? 'pump' : /dbc|meteora/i.test(j?.launchpad || '') ? 'meteora' : 'pump'
  }
  async function relaunch(mint) {
    const L = window.DzzLaunches; if (!L) return
    if (location.hash.split('&')[0] !== '#launch') location.hash = '#launch'
    // the draft it launched from keeps every setting: copy it
    if (L.relaunch?.(mint)) { toast('New draft with the same details and settings. It launches at a new address.'); return }
    // a coin with no draft here: a new draft from its metadata, on its venue
    const v = await venueOfMint(mint)
    L.new()
    const b = $('venue')?.querySelector(`button[data-v="${v}"]`); if (b && !b.classList.contains('on')) b.click()
    try { await cloneFrom(mint); toast('New draft from that coin. It launches at a new address.') } catch (e) { toast(String(e.message || e), true) }
  }
  // Relaunch links on My coins and History rows (their markup is the app's; this only adds a link)
  const RE_IC = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/></svg>'
  function decorateRows() {
    document.querySelectorAll('#hist .hrow').forEach((r) => {
      if (r.querySelector('.lt-hr')) return
      const mint = r.querySelector('code')?.textContent?.trim(), links = r.children[2]; if (!isMint(mint) || !links) return
      links.insertAdjacentHTML('afterbegin', `<a href="#" class="lt-hr" data-relaunch="${esc(mint)}" title="New draft with the same details">${RE_IC}Relaunch</a><a href="#" class="lt-hr" data-check="${esc(mint)}" title="Authorities, holders, dev, LP">Check</a>`)
    })
    document.querySelectorAll('#hList .hx').forEach((r) => {
      if (r.querySelector('.lt-hr') || !r.querySelector('.kind.launch')) return
      const mint = r.querySelector('button[data-ca]')?.dataset.ca, tx = r.querySelector('.tx'); if (!isMint(mint) || !tx) return
      tx.insertAdjacentHTML('afterbegin', `<a href="#" class="lt-hr" data-relaunch="${esc(mint)}" title="New draft with the same details" style="margin-right:10px">${RE_IC}Relaunch</a>`)
    })
  }
  document.addEventListener('click', (e) => {
    const r = e.target.closest?.('[data-relaunch]'); if (r) { e.preventDefault(); e.stopPropagation(); relaunch(r.dataset.relaunch); return }
    const c = e.target.closest?.('[data-check]'); if (c) { e.preventDefault(); e.stopPropagation(); TC.open(c.dataset.check) }
  }, true)

  // ---------------------------------------------------------------- Post on X after a launch
  const XK = 'dzz-xpost'
  const xs = () => { try { return { auto: false, tpl: '', ...JSON.parse(localStorage.getItem(XK) || '{}') } } catch { return { auto: false, tpl: '' } } }
  const xsave = (p) => { try { localStorage.setItem(XK, JSON.stringify({ ...xs(), ...p })) } catch {} }
  const TPL = '{name} (${ticker}) is live\n\nCA: {ca}\n\n{link}'
  const linkFor = (mint, v) => (/^0x/i.test(mint) ? 'https://dexscreener.com/elysium/' + mint : v === 'pump' ? 'https://pump.fun/coin/' + mint : 'https://jup.ag/tokens/' + mint)
  const fill = (tpl, c) => tpl.replace(/\{name\}/g, c.name || '').replace(/\{ticker\}/g, c.symbol || '').replace(/\{ca\}/g, c.mint).replace(/\{link\}/g, c.link)
  const unfill = (text, c) => { let t = text; for (const [k, v] of [['ca', c.mint], ['link', c.link], ['name', c.name], ['ticker', c.symbol]]) if (v) t = t.split(v).join('{' + k + '}'); return t }
  const intent = (text) => 'https://x.com/intent/post?text=' + encodeURIComponent(text)
  const X_IC = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.8 3h3.1l-6.8 7.7 8 10.3h-6.2l-4.9-6.3L5.4 21H2.3l7.2-8.3L1.8 3h6.4l4.4 5.8zm-1.1 16.2h1.7L7.4 4.7H5.6z"/></svg>'
  function onLaunched() {
    const done = $('done'), box = done?.querySelector('.done'); if (!box || done.querySelector('.lt-x')) return
    const code = box.querySelector('code')?.textContent?.trim() || '', mint = (code.match(/[1-9A-HJ-NP-Za-km-z]{32,44}|0x[0-9a-fA-F]{40}/) || [])[0]; if (!mint) return
    const h = hist().find((x) => x.mint === mint) || {}, symbol = h.symbol || (box.querySelector('.t')?.textContent.match(/\$(\S+)/) || [])[1]?.replace(/[^A-Za-z0-9=]/g, '') || ''
    const c = { mint, name: h.name || $('name')?.value || symbol, symbol, link: linkFor(mint, h.venue || (typeof venue === 'string' ? venue : 'pump')) }
    const p = xs(), text = fill(p.tpl || TPL, c)
    done.insertAdjacentHTML('beforeend', `<div class="lt-x"><div class="h">${X_IC}Post it on X</div><textarea id="ltXt" maxlength="2000">${esc(text)}</textarea>
      <div class="f"><span class="n" id="ltXn"></span><a href="#" class="lk" id="ltXsave" title="Next launches start from this text (name, ticker, CA and link fill in)">Use as my template</a><label><input type="checkbox" id="ltXa"${p.auto ? ' checked' : ''}> Open X after every launch</label><a class="btn sm acc" id="ltXgo" href="${esc(intent(text))}" target="_blank" rel="noopener">${X_IC.replace('<svg', '<svg width="12" height="12"')} Post on X</a></div><div class="warn" id="ltXw" hidden></div></div>`)
    const t = $('ltXt'), count = () => { const n = [...t.value].length; $('ltXn').textContent = `${n} / 280`; $('ltXn').classList.toggle('over', n > 280); $('ltXgo').href = intent(t.value) }
    t.oninput = count; count()
    $('ltXa').onchange = (e) => { xsave({ auto: e.target.checked }); syncAuto() }
    $('ltXsave').onclick = (e) => { e.preventDefault(); xsave({ tpl: unfill(t.value, c) }); toast('Template saved') }
    // opened by itself: browsers only allow a new window shortly after a click, so a long launch can be blocked: then press the button
    if (p.auto) { const w = window.open(intent(text), '_blank'); if (w) try { w.opener = null } catch {} if (!w) { const wn = $('ltXw'); wn.hidden = false; wn.textContent = 'Your browser blocked the X window. Press Post on X.' } }
  }
  // the same switch in the launch card's footer, so it can be set before launching
  function autoUi() {
    const f = document.querySelector('#lcBack .lc-f'); if (!f || $('ltXauto')) return
    f.querySelector('#lcDone')?.insertAdjacentHTML('beforebegin', `<label class="lt-xauto" title="After the launch, X's compose window opens with the CA and link (you post it)"><input type="checkbox" id="ltXauto"> Post on X after launch</label>`)
    $('ltXauto').checked = xs().auto; $('ltXauto').onchange = (e) => { xsave({ auto: e.target.checked }); syncAuto() }
  }
  const syncAuto = () => { const a = xs().auto; if ($('ltXauto')) $('ltXauto').checked = a; if ($('ltXa')) $('ltXa').checked = a }

  // ---------------------------------------------------------------- Token check
  let tcBack = null, tcRun = 0
  const pctS = (v) => (v == null ? '–' : (v >= 10 ? v.toFixed(1) : v >= 0.01 ? v.toFixed(2) : v > 0 ? '<0.01' : '0') + '%')
  const sol = (a) => `<a href="https://solscan.io/account/${esc(a)}" target="_blank" rel="noopener" title="${esc(a)}">${short(a)}</a>`
  const yes = (t) => `<b class="tc-ok">${t}</b>`, no = (t) => `<b class="tc-bad">${t}</b>`, warn = (t) => `<b class="tc-warn">${t}</b>`
  function tcShell() {
    if (tcBack) return tcBack
    tcBack = document.createElement('div'); tcBack.className = 'tc-back'; tcBack.hidden = true
    tcBack.innerHTML = `<div class="tc" role="dialog" aria-label="Token check"><div class="tc-h"><span class="pic" id="tcPic">?</span><div class="t"><b id="tcName">Token check</b><small id="tcSub">Authorities, holders, the dev wallet, the launch and the pool, read from Solana</small></div><button class="tc-x" type="button" id="tcX" aria-label="Close">×</button></div>
      <div class="tc-q"><input class="in" id="tcQ" placeholder="Paste a coin's address" spellcheck="false" autocomplete="off"><button class="btn acc" type="button" id="tcGo">Check</button></div>
      <div class="tc-b" id="tcB"><div class="tc-wait">Paste any Solana coin's address.</div></div></div>`
    document.body.appendChild(tcBack)
    tcBack.addEventListener('mousedown', (e) => { if (e.target === tcBack) TC.close() })
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && tcBack && !tcBack.hidden) TC.close() })
    $('tcX').onclick = () => TC.close()
    $('tcGo').onclick = () => TC.open($('tcQ').value)
    $('tcQ').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); TC.open($('tcQ').value) } }
    return tcBack
  }
  function tcPaint(r) {
    const j = r.jup || {}, H = r.holders, D = r.dev, L = r.launch, P = r.lp, M = r.meta
    $('tcPic').innerHTML = j.icon ? `<img src="${esc(j.icon)}" alt="">` : esc((j.symbol || '?')[0])
    $('tcName').innerHTML = `${esc(j.name || M?.name || 'Unknown coin')}${j.symbol || M?.symbol ? `<span>$${esc(j.symbol || M?.symbol)}</span>` : ''}`
    $('tcSub').innerHTML = `${short(r.mint)} · ${esc(r.program)}${j.launchpad ? ' · ' + esc(j.launchpad) : ''} · <a href="https://solscan.io/token/${esc(r.mint)}" target="_blank" rel="noopener">Solscan ↗</a> <a href="https://jup.ag/tokens/${esc(r.mint)}" target="_blank" rel="noopener">Jupiter ↗</a>`
    const sec = []
    sec.push(`<div class="tc-s"><h4>The token</h4>
      <div class="tc-r"><span>Mint authority</span>${r.mintAuthority ? no('can mint more · ' + sol(r.mintAuthority)) : yes('renounced')}</div>
      <div class="tc-r"><span>Freeze authority</span>${r.freezeAuthority ? no('can freeze · ' + sol(r.freezeAuthority)) : yes('renounced')}</div>
      <div class="tc-r"><span>Metadata</span>${!M ? warn('none found') : M.mutable ? warn('can be changed · ' + sol(M.updateAuthority)) : yes('locked')}</div>
      <div class="tc-r"><span>Supply</span><b>${(+r.supply).toLocaleString('en-US', { maximumFractionDigits: 0 })}</b></div>
      ${r.extensions?.length ? `<div class="tc-chips">${r.extensions.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}</div>`)
    sec.push(`<div class="tc-s"><h4>Pool <em>${esc(P?.kind || '')}</em></h4>
      <div class="tc-r"><span>State</span><b class="${P?.state === 'pool' && (P.burnedPct >= 99 || P.lockedPct >= 99) ? 'tc-ok' : P?.state === 'pool' && P.burnedPct == null && P.lockedPct == null ? '' : P?.state === 'pool' ? 'tc-warn' : ''}">${esc(P?.text || '–')}</b></div>
      ${P?.progress != null ? `<div class="tc-r"><span>Curve sold</span><b>${pctS(P.progress)}</b></div><div class="tc-bar"><i style="width:${Math.min(100, P.progress)}%"></i></div>` : ''}
      ${P?.pool ? `<div class="tc-r"><span>Pool</span><b>${sol(P.pool)}</b></div>` : ''}
      ${j.mcap ? `<div class="tc-r"><span>Market cap</span><b>$${Math.round(j.mcap).toLocaleString('en-US')}</b></div>` : ''}</div>`)
    if (H) {
      const wl = H.top.filter((x) => x.kind === 'wallet').slice(0, 10), pr = H.top.filter((x) => x.kind !== 'wallet')
      sec.push(`<div class="tc-s"><h4>Top 10 holders <em>${H.source === 'Jupiter' ? 'list from Jupiter, checked on chain' : 'from Solana'}</em></h4>
        <div class="tc-big"><b class="${H.top10Pct > 40 ? 'tc-bad' : H.top10Pct > 25 ? 'tc-warn' : ''}">${pctS(H.top10Pct)}</b><span>of the supply, curve, pools and locks left out${j.holderCount ? ` · ${j.holderCount.toLocaleString('en-US')} holders` : ''}</span></div>
        <div class="tc-hl">${wl.map((x, i) => `<div><i>${i + 1}</i>${sol(x.owner)}<em>${pctS(x.pct)}</em><span class="tc-bar"><i style="width:${Math.min(100, (x.pct / (wl[0]?.pct || 1)) * 100)}%"></i></span></div>`).join('')}
        ${pr.map((x) => `<div class="p"><i>·</i>${sol(x.owner)}<em>${pctS(x.pct)}</em><span>${esc(x.label || 'program')}</span></div>`).join('')}</div></div>`)
    } else sec.push(`<div class="tc-s"><h4>Top 10 holders</h4><div class="tc-r"><span>Not read</span><b>no holder list answered</b></div></div>`)
    sec.push(`<div class="tc-s"><h4>Dev wallet <em>${D ? esc(D.source) : ''}</em></h4>
      ${D ? `<div class="tc-r"><span>Address</span><b>${sol(D.address)}</b></div>
      <div class="tc-r"><span>Bought at launch</span><b>${L && !L.unknown ? pctS(D.boughtPct) : '–'}</b></div>
      <div class="tc-r"><span>Holds now</span><b>${pctS(D.holdsPct)}</b></div>
      <div class="tc-r"><span>Sold?</span>${D.sold === true ? no(D.soldPct >= 99.9 ? 'sold or moved all of it' : `sold or moved ${D.soldPct}%`) : D.sold === false ? yes('has not sold') : `<b>${L && !L.unknown ? 'no dev buy at launch' : 'unknown'}</b>`}</div>
      ${r.curve?.creator && r.curve.creator !== D.address ? `<div class="tc-r"><span>Creator fees to</span><b>${sol(r.curve.creator)}</b></div>` : ''}` : '<div class="tc-r"><span>Not found</span><b>–</b></div>'}</div>`)
    sec.push(`<div class="tc-s w"><h4>The launch <em>${L?.slot ? 'slot ' + L.slot.toLocaleString('en-US') : ''}</em></h4>
      ${!L ? '<div class="tc-r"><span>Not read</span><b>–</b></div>' : L.unknown ? `<div class="tc-r"><span>Not found</span><b>${esc(L.unknown)}</b></div>` : `
      <div class="tc-r"><span>Created</span><b>${L.at ? new Date(L.at).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '–'}${L.createSig ? ` · <a href="https://solscan.io/tx/${esc(L.createSig)}" target="_blank" rel="noopener">tx ↗</a>` : ''}</b></div>
      ${!L.bundle ? '<div class="tc-r"><span>Bought in the creation slot (not the dev)</span><b>not read: the RPCs here no longer keep that block</b></div>' : `<div class="tc-r"><span>Bought in the creation slot (not the dev)</span><b class="${L.bundle.pct > 20 ? 'tc-bad' : L.bundle.pct > 5 ? 'tc-warn' : ''}">${L.bundle.wallets.length} wallet${L.bundle.wallets.length === 1 ? '' : 's'} · ${pctS(L.bundle.pct)}${L.bundle.wallets.length ? ` · still hold ${pctS(L.bundle.holdsPct)}` : ''}</b></div>`}
      ${L.bundle?.wallets.length ? `<div class="tc-hl">${L.bundle.wallets.slice(0, 8).map((x, i) => `<div><i>${i + 1}</i>${sol(x.owner)}<em>${pctS(x.pct)}</em><span style="font:400 11px var(--ui);color:#676e70">holds ${pctS(x.holdsPct)}</span></div>`).join('')}</div>` : ''}`}</div>`)
    const jx = [j.topHoldersPct != null ? `top holders ${pctS(j.topHoldersPct)}` : '', j.devPct != null ? `dev ${pctS(j.devPct)}` : '', j.bundlers?.holdingPct != null ? `bundlers hold ${pctS(j.bundlers.holdingPct)}` : '', j.sniperPct != null ? `snipers ${pctS(j.sniperPct)}` : ''].filter(Boolean)
    sec.push(`<div class="tc-n">${jx.length ? `Jupiter's own figures: ${esc(jx.join(' · '))} (they count programs and pools their own way). ` : ''}Read ${new Date(r.at).toLocaleTimeString()}.${r.notes?.length ? ' ' + esc(r.notes.join(' · ')) + '.' : ''}</div>`)
    $('tcB').innerHTML = sec.join('')
  }
  const TC = {
    async open(mint) {
      tcShell(); tcBack.hidden = false
      mint = String(mint || '').trim()
      if (!mint) { setTimeout(() => $('tcQ').focus(), 30); return }
      $('tcQ').value = mint
      if (!isMint(mint)) { $('tcB').innerHTML = '<div class="tc-wait err">That is not a Solana address.</div>'; return }
      const run = ++tcRun; $('tcB').innerHTML = '<div class="tc-wait" id="tcW">Reading the coin…</div>'; $('tcGo').disabled = true
      try {
        const O = await ops(), r = await O.check(mint, rpc(), (t) => { if (run === tcRun && $('tcW')) $('tcW').textContent = t.replace(/^./, (c) => c.toUpperCase()) })
        if (run === tcRun) tcPaint(r)
      } catch (e) { if (run === tcRun) $('tcB').innerHTML = `<div class="tc-wait err">${esc(String(e.message || e))}</div>` }
      if (run === tcRun) $('tcGo').disabled = false
    },
    close() { if (tcBack) tcBack.hidden = true; tcRun++ },
  }
  window.DzzTokenCheck = TC

  // ---------------------------------------------------------------- wiring
  function sideUi() {
    const nw = $('lxNew'); if (!nw || $('ltChk')) return
    nw.insertAdjacentHTML('afterend', `<button type="button" class="lx-chk" id="ltChk"><svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 4.5 3.4 8.4 8 9 4.6-.6 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>Check a coin</button>`)
    $('ltChk').onclick = () => TC.open('')
  }
  function boot() {
    cloneUi(); autoUi(); sideUi(); decorateRows()
    const done = $('done'); if (done) new MutationObserver(onLaunched).observe(done, { childList: true, subtree: true })
    for (const id of ['hist', 'hList']) { const el = $(id); if (el) new MutationObserver(decorateRows).observe(el, { childList: true }) }
  }
  addEventListener('DOMContentLoaded', () => setTimeout(boot, 30))
  window.DzzLaunchTools = { clone: cloneFrom, prefetch, relaunch, check: (m) => TC.open(m) }
})()
