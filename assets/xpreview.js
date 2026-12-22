// dzz X preview: hover any element with data-xprev="<x.com link>" and the post (or the profile / community) shows at once next to
// it, like Axiom's. No click needed; leaving hides it. Used by Trenches (the X icon and @handle on every card) and the coin page.
// DATA (public, read from the browser, CORS open; checked 2026-12-22 from http://127.0.0.1:8840):
//   a post      GET https://api.fxtwitter.com/status/<id>   (FxTwitter's public embed API: author, avatar, followers, text, media,
//               replies / reposts / likes / views, time), else GET https://publish.x.com/oembed?url=<post>&omit_script=1 (X's own
//               oEmbed: author + text), else an "Open on X" card. X's syndication JSON (cdn.syndication.twimg.com) only allows
//               platform.twitter.com as an origin, so it can't be read from here.
//   a profile   the handle card: its picture from https://unavatar.io/x/<handle>, "Open on X"
//   a community the community card
// Results are kept for the session (one request per post). API: window.DzzX { attach(el, url), fetch(url), hide() }
;(() => {
  if (window.DzzX) return
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const fN = (n) => { n = +n || 0; const a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : a >= 1e3 ? (n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n) }
  const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? Math.floor(s) + 's' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : s < 86400 * 30 ? Math.floor(s / 86400) + 'd' : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) }
  const parse = (u) => {
    const m = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:i\/(communities)\/(\d+)|([A-Za-z0-9_]{1,15})(?:\/status(?:es)?\/(\d+))?)/.exec(String(u || '').trim())
    if (!m) return null
    if (m[1]) return { kind: 'community', id: m[2], url: u }
    if (m[4]) return { kind: 'post', id: m[4], handle: m[3], url: u }
    if (/^(i|home|search|intent|explore|hashtag|share)$/i.test(m[3])) return null
    return { kind: 'profile', handle: m[3], url: u }
  }
  const CSS = `
.dzx { position: fixed; z-index: 400; width: 360px; max-width: calc(100vw - 16px); padding: 12px 14px; border: 1px solid #2c2c31; border-radius: 4px; background: #121215; box-shadow: 0 18px 50px -12px rgba(0,0,0,.8); color: #e7e9ea; font: 400 13.5px/19px var(--ui, system-ui); pointer-events: auto; }
.dzx-h { display: flex; align-items: center; gap: 10px; } .dzx-h img { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; background: #222; flex: none; }
.dzx-h .dzx-av0 { width: 38px; height: 38px; border-radius: 50%; background: #222; display: grid; place-items: center; font: 600 14px var(--ui); color: #888; flex: none; }
.dzx-h div { min-width: 0; flex: 1; } .dzx-h b { display: block; font: 700 14px/18px var(--ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .dzx-h span { color: #71767b; font: 400 13px/17px var(--ui); }
.dzx-h svg { width: 18px; height: 18px; flex: none; fill: #e7e9ea; }
.dzx-t { margin-top: 9px; white-space: pre-wrap; word-wrap: break-word; max-height: 240px; overflow: hidden; } .dzx-t a { color: #1d9bf0; text-decoration: none; }
.dzx-m { margin-top: 9px; border-radius: 10px; overflow: hidden; border: 1px solid #2f3336; max-height: 210px; } .dzx-m img { display: block; width: 100%; max-height: 210px; object-fit: cover; }
.dzx-f { margin-top: 9px; display: flex; gap: 14px; color: #71767b; font: 400 12.5px var(--ui); flex-wrap: wrap; } .dzx-f b { color: #e7e9ea; font-weight: 600; }
.dzx-q { margin-top: 9px; padding: 8px 10px; border: 1px solid #2f3336; border-radius: 10px; font-size: 12.5px; color: #c4c7c9; }
.dzx-l { color: #71767b; font: 400 12.5px var(--ui); padding: 2px 0; } .dzx-l a { color: #1d9bf0; text-decoration: none; }`
  let box = null, cur = null, hideT = 0
  const cache = new Map()
  function ensure() {
    if (box) return box
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st)
    box = document.createElement('div'); box.className = 'dzx'; box.hidden = true; document.body.append(box)
    box.addEventListener('pointerenter', () => clearTimeout(hideT)); box.addEventListener('pointerleave', () => hideSoon())
    return box
  }
  const XLOGO = '<svg viewBox="0 0 24 24"><path d="M17.75 3.5h3.07l-6.7 7.66L22 20.5h-6.17l-4.83-6.32-5.53 6.32H2.4l7.17-8.2L2 3.5h6.33l4.37 5.78zm-1.08 15.18h1.7L7.4 5.24H5.58z"/></svg>'
  const linkify = (t) => esc(t).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/(^|\s)@([A-Za-z0-9_]{1,15})/g, '$1<a href="https://x.com/$2" target="_blank" rel="noopener">@$2</a>')
  async function getJ(u, ms = 6000) { const r = await fetch(u, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(String(r.status)); return r.json() }
  function load(url) {
    const p = parse(url); if (!p) return Promise.resolve(null)
    const k = p.kind + ':' + (p.id || p.handle).toLowerCase()
    if (cache.has(k)) return cache.get(k)
    const pr = (async () => {
      if (p.kind !== 'post') return { ...p }
      try {
        const j = await getJ(`https://api.fxtwitter.com/status/${p.id}`), t = j?.tweet
        if (t) { const ph = (t.media?.photos || [])[0]?.url || (t.media?.videos || [])[0]?.thumbnail_url || (t.media?.mosaic?.formats?.jpeg) || ''
          return { ...p, ok: true, name: t.author?.name, handle: t.author?.screen_name || p.handle, avatar: t.author?.avatar_url, followers: t.author?.followers, text: t.text || '', media: ph, replies: t.replies, reposts: t.retweets, likes: t.likes, views: t.views, at: (t.created_timestamp || 0) * 1000, quote: t.quote ? { name: t.quote.author?.name, handle: t.quote.author?.screen_name, text: t.quote.text } : null, src: 'fxtwitter' } }
        if (j?.code === 404) return { ...p, gone: true }
      } catch {}
      try {
        const j = await getJ(`https://publish.x.com/oembed?url=${encodeURIComponent(`https://x.com/${p.handle}/status/${p.id}`)}&omit_script=1`)
        const d = document.createElement('div'); d.innerHTML = j?.html || ''; const para = d.querySelector('p')
        return { ...p, ok: true, name: j?.author_name || p.handle, handle: (j?.author_url || '').split('/').pop() || p.handle, text: para ? para.textContent : '', src: 'oembed' }
      } catch {}
      return { ...p, failed: true }
    })()
    cache.set(k, pr); pr.catch(() => cache.delete(k))
    return pr
  }
  function render(d) {
    if (!d) return ''
    const av = (src, h) => (src ? `<img src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=&quot;dzx-av0&quot;>${esc((h || '?')[0].toUpperCase())}</span>'">` : `<span class="dzx-av0">${esc((h || '?')[0].toUpperCase())}</span>`)
    if (d.kind === 'profile') return `<div class="dzx-h">${av('https://unavatar.io/x/' + encodeURIComponent(d.handle), d.handle)}<div><b>@${esc(d.handle)}</b><span>X profile linked to this coin</span></div>${XLOGO}</div><div class="dzx-l" style="margin-top:8px"><a href="https://x.com/${esc(d.handle)}" target="_blank" rel="noopener">Open on X</a></div>`
    if (d.kind === 'community') return `<div class="dzx-h"><span class="dzx-av0">C</span><div><b>X Community</b><span>#${esc(d.id)}</span></div>${XLOGO}</div><div class="dzx-l" style="margin-top:8px"><a href="${esc(d.url)}" target="_blank" rel="noopener">Open the community on X</a></div>`
    if (d.gone) return `<div class="dzx-h"><span class="dzx-av0">X</span><div><b>@${esc(d.handle)}</b><span>This post is no longer available</span></div>${XLOGO}</div>`
    if (!d.ok) return `<div class="dzx-h"><span class="dzx-av0">X</span><div><b>@${esc(d.handle)}</b><span>Post preview unavailable</span></div>${XLOGO}</div><div class="dzx-l" style="margin-top:8px"><a href="${esc(d.url)}" target="_blank" rel="noopener">Open on X</a></div>`
    return `<div class="dzx-h">${av(d.avatar, d.handle)}<div><b>${esc(d.name || d.handle)}</b><span>@${esc(d.handle)}${d.followers != null ? ` · ${fN(d.followers)} followers` : ''}</span></div>${XLOGO}</div>
      <div class="dzx-t">${linkify(d.text)}</div>${d.quote ? `<div class="dzx-q"><b>${esc(d.quote.name || '')}</b> <span style="color:#71767b">@${esc(d.quote.handle || '')}</span><div>${linkify((d.quote.text || '').slice(0, 220))}</div></div>` : ''}
      ${d.media ? `<div class="dzx-m"><img src="${esc(d.media)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></div>` : ''}
      <div class="dzx-f">${d.at ? `<span>${esc(ago(d.at))}</span>` : ''}${d.replies != null ? `<span><b>${fN(d.replies)}</b> replies</span><span><b>${fN(d.reposts)}</b> reposts</span><span><b>${fN(d.likes)}</b> likes</span>` : ''}${d.views ? `<span><b>${fN(d.views)}</b> views</span>` : ''}</div>`
  }
  function place(el) {
    const r = el.getBoundingClientRect(), b = ensure(), w = b.offsetWidth || 360, h = b.offsetHeight || 200
    let x = r.left, y = r.bottom + 8
    if (x + w > innerWidth - 8) x = innerWidth - 8 - w
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - 8 - h)
    b.style.left = Math.max(8, x) + 'px'; b.style.top = y + 'px'
  }
  function show(el, url) {
    const p = parse(url); if (!p) return
    clearTimeout(hideT); const b = ensure(); cur = { el, url }
    const k = p.kind + ':' + (p.id || p.handle).toLowerCase()
    b.innerHTML = cache.has(k) && cache.get(k).done ? render(cache.get(k).done) : p.kind === 'post' ? `<div class="dzx-h"><span class="dzx-av0">X</span><div><b>@${esc(p.handle)}</b><span>Loading the post…</span></div>${XLOGO}</div>` : render(p)
    b.hidden = false; place(el)
    load(url).then((d) => { const pr = cache.get(k); if (pr) pr.done = d; if (cur?.url === url && !b.hidden) { b.innerHTML = render(d); place(el) } })
  }
  function hideSoon() { clearTimeout(hideT); hideT = setTimeout(hide, 120) }
  function hide() { clearTimeout(hideT); if (box) box.hidden = true; cur = null }
  // one listener for the whole page: anything with data-xprev
  document.addEventListener('pointerover', (e) => { const el = e.target.closest?.('[data-xprev]'); if (!el) return; if (cur?.el === el && !box.hidden) { clearTimeout(hideT); return } show(el, el.dataset.xprev) })
  document.addEventListener('pointerout', (e) => { const el = e.target.closest?.('[data-xprev]'); if (!el || el.contains(e.relatedTarget) || box?.contains(e.relatedTarget)) return; hideSoon() })
  addEventListener('scroll', () => { if (box && !box.hidden) hide() }, { capture: true, passive: true })
  addEventListener('hashchange', hide)
  window.DzzX = { attach: (el, url) => { el.dataset.xprev = url }, fetch: load, hide, parse }
})()
