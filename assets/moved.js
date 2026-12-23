// dzz lives at dzzx.pages.dev now (2026-12-23; before that dzzdeploy.pages.dev, and dzzdeploy.vercel.app first). On an old address:
//  - a browser holding nothing for dzz goes straight to the same page on the new address;
//  - a browser holding dzz data (access pass, sign-in, saved wallets and their keys, settings) gets one full-screen card: its button
//    opens the new address's /move page and hands everything over through a postMessage channel locked to the two exact addresses
//    (nothing leaves the browser, nothing goes in a URL), then this tab goes to the new address too.
// A server-side redirect would strand those keys: they live in this browser under the old address, only its own page can read them.
;(() => {
  const OLD = ['https://dzzdeploy.pages.dev', 'https://dzzdeploy.vercel.app'], NEW = 'https://dzzx.pages.dev'
  if (!OLD.includes(location.origin)) return
  const path = location.pathname + location.search + location.hash
  const items = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && /^dzz/.test(k)) o[k] = localStorage.getItem(k) } } catch {} return o }
  let moved = false; try { moved = localStorage.getItem('dzz-moved-to') === NEW } catch {}
  const have = Object.keys(items()).filter((k) => k !== 'dzz-moved-to').length
  if (!have || moved) { location.replace(NEW + path); return }
  function move(btn) {
    const w = window.open(NEW + '/move?next=' + encodeURIComponent(path), '_blank')
    if (!w) { btn.textContent = 'Allow pop-ups for this site, then press again'; return }
    btn.disabled = true; btn.textContent = 'Moving…'
    const on = (e) => {
      if (e.origin !== NEW || e.source !== w) return
      if (e.data === 'dzz-move-ready') w.postMessage({ type: 'dzz-move', items: items() }, NEW)
      else if (e.data === 'dzz-move-done') { try { localStorage.setItem('dzz-moved-to', NEW) } catch {} removeEventListener('message', on); location.replace(NEW + path) }
    }
    addEventListener('message', on)
  }
  function card() {
    if (document.getElementById('dzzMoved')) return
    const b = document.createElement('div'); b.id = 'dzzMoved'
    b.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;background:rgba(6,7,9,.86);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);font:400 14px/1.5 Inter,system-ui,sans-serif;color:#eceef2'
    b.innerHTML = '<div style="width:min(420px,100%);padding:28px 26px 24px;border-radius:14px;background:#0d0e12;border:1px solid rgba(255,255,255,.12);box-shadow:0 20px 60px rgba(0,0,0,.5)">'
      + '<div style="font:600 19px/1.25 Inter,system-ui,sans-serif;margin-bottom:8px">dzz moved to dzzx.pages.dev</div>'
      + '<p style="margin:0 0 18px;color:#a9adb5">Your wallets, keys, sign-in and settings are saved in this browser under the old address. One click brings them over; nothing leaves your browser.</p>'
      + '<button type="button" style="width:100%;border:0;border-radius:10px;padding:12px 14px;background:#eceef2;color:#0d0e12;font:600 14px Inter,system-ui,sans-serif;cursor:pointer">Move to dzzx.pages.dev</button></div>'
    const btn = b.querySelector('button'); btn.onclick = () => move(btn)
    document.body.appendChild(b)
  }
  if (document.body) card(); else addEventListener('DOMContentLoaded', card)
})()
