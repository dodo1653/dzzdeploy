// dzz lives at dzzdeploy.pages.dev now. On the old address (dzzdeploy.vercel.app) a bar offers the move: it opens the new address
// and hands over everything this browser keeps for dzz (access pass, sign-in, saved launch wallets and keys, settings), through a
// postMessage channel locked to the two exact addresses. Nothing leaves the browser. On the new address, /move receives it.
;(() => {
  const OLD = 'https://dzzdeploy.vercel.app', NEW = 'https://dzzdeploy.pages.dev'
  if (location.origin !== OLD) return
  const items = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && /^dzz/.test(k)) o[k] = localStorage.getItem(k) } } catch {} return o }
  function move() {
    const path = location.pathname + location.search + location.hash
    const w = window.open(NEW + '/move?next=' + encodeURIComponent(path), '_blank')
    if (!w) { location.href = NEW + path; return }
    const send = (e) => {
      if (e.origin !== NEW || e.source !== w || e.data !== 'dzz-move-ready') return
      w.postMessage({ type: 'dzz-move', items: items() }, NEW)
    }
    addEventListener('message', send)
    setTimeout(() => removeEventListener('message', send), 60000)
  }
  function bar() {
    if (document.getElementById('dzzMoved')) return
    const b = document.createElement('div'); b.id = 'dzzMoved'
    b.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483000;display:flex;align-items:center;gap:12px;padding:10px 10px 10px 16px;border-radius:12px;background:#0d0e12;color:#eceef2;border:1px solid rgba(255,255,255,.14);font:500 13.5px/1.3 Inter,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35);max-width:calc(100vw - 24px)'
    b.innerHTML = '<span>dzz moved to <b style="font-weight:600">dzzdeploy.pages.dev</b>. Your wallets, sign-in and settings come with you.</span><button type="button" style="flex:none;border:0;border-radius:9px;padding:8px 12px;background:#eceef2;color:#0d0e12;font:600 13px Inter,system-ui,sans-serif;cursor:pointer">Move now</button>'
    b.querySelector('button').onclick = move
    document.body.appendChild(b)
  }
  if (document.body) bar(); else addEventListener('DOMContentLoaded', bar)
})()
