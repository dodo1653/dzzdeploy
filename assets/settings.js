// dzz Settings: one window for the whole app (BlockX's settings layout: a searchable list of sections on the left, rows on
// the right). Appearance (theme, font, background animation, see-through cards), Workspace (sidebar), Notifications (toasts,
// where they show, sounds), Network (Solana RPC, address-finder threads), Account. Saved in this browser ('dzz-settings').
// Opened from the footer's settings button, any [data-settings] element, or DzzSettings.open().
;(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const KEY = 'dzz-settings'
  const DEF = { font: 'geist', bgAnim: true, cards: 'pixels', glass: false, sideCompact: false, nav: 'side', toasts: true, toastPos: 'bc' }
  let S = { ...DEF }; try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')) } catch {} S.glass = false   // see-through cards are gone (Card style replaces them)
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} dispatchEvent(new Event('dzz-settings')) }
  const FONTS = { geist: ['Geist (Default)', 'Geist', ''], inter: ['Inter', 'Inter', 'Inter:wght@400;500;600'], plex: ['IBM Plex Sans', 'IBM Plex Sans', 'IBM+Plex+Sans:wght@400;500;600'], dm: ['DM Sans', 'DM Sans', 'DM+Sans:wght@400;500;600'], space: ['Space Grotesk', 'Space Grotesk', 'Space+Grotesk:wght@400;500;600'] }
  const POS = { tl: 'Top left', tc: 'Top center', tr: 'Top right', bl: 'Bottom left', bc: 'Bottom center', br: 'Bottom right' }

  // ---------------------------------------------------------------- applying
  const fst = document.createElement('style'); fst.id = 'dzzSetCss'; document.head.appendChild(fst)
  function apply() {
    try { document.documentElement.dataset.sidecompact = S.sideCompact && S.nav !== 'top' ? '1' : '' } catch {}   // the wallet card's compact form (pagefix.js)
    const f = FONTS[S.font] || FONTS.geist
    if (f[2] && !document.querySelector(`link[data-font="${S.font}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.font = S.font; l.href = `https://fonts.googleapis.com/css2?family=${f[2]}&display=swap`; document.head.appendChild(l) }
    const tp = { tl: 'top:16px;bottom:auto;left:16px;right:auto;transform:none', tc: 'top:16px;bottom:auto;left:50%;right:auto;transform:translateX(-50%)', tr: 'top:16px;bottom:auto;left:auto;right:16px;transform:none', bl: 'top:auto;bottom:44px;left:16px;right:auto;transform:none', bc: '', br: 'top:auto;bottom:44px;left:auto;right:16px;transform:none' }[S.toastPos] || ''
    fst.textContent = `:root{--font:'${f[1]}'}`
      + (S.bgAnim ? '' : 'canvas.dzz-pixels,canvas.dzz-bg,.dzz-bars{display:none!important}')
      + (S.toasts ? '' : '#toast{display:none!important}')
      + (tp ? `#toast,#toast.on{${tp.replace(/;/g, '!important;')}!important}` : '')
      + (S.nav === 'top' ? '@media(min-width:861px){.shell{grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto 1fr}.shell>.side{position:sticky!important;top:0;z-index:20;height:58px!important;min-height:0!important;flex-direction:row!important;align-items:center;gap:2px!important;padding:0 20px!important;border-right:0!important;border-bottom:1px solid var(--line);overflow:visible}.shell>.side .mark{padding:0 18px 0 2px!important;flex:none;justify-content:flex-start!important}.shell>.side .nv{height:34px!important;padding:0 12px!important;white-space:nowrap;flex:none;font-size:13.5px!important;gap:8px!important;justify-content:flex-start!important;width:auto!important}.shell>.side .nv .cnt{margin-left:2px}.shell>.side .nv .cnt:empty{display:none!important}.shell>.side .fill{flex:1 1 auto;display:block;min-width:12px}.shell>.side .grp,.shell>.side .tools{display:none!important}.shell>.side>.mewrap{flex:none;position:relative}.topbar{position:relative!important;top:auto!important;height:52px!important}.topbar .tmark{display:none!important}}@media(min-width:861px) and (max-width:1320px){.shell>.side .nv{padding:0 9px!important;gap:6px!important;font-size:13px!important}}@media(min-width:861px) and (max-width:1160px){.shell>.side .nv{font-size:0!important;gap:0!important;padding:0 10px!important}.shell>.side .nv .cnt{display:none!important}}' : '')
      + (S.sideCompact && S.nav !== 'top' ? '@media(min-width:861px){:root{--side:68px!important}.side .mark b,.side .nv,.side .me div{font-size:0!important}.side .nv{justify-content:center;padding:0!important;gap:0!important}.side .nv .cnt{display:none}.side .mark{padding:4px 0 18px!important;justify-content:center}}' : '')
    let g = document.querySelector('link[data-glass]')
    if (S.glass && !g) { g = document.createElement('link'); g.rel = 'stylesheet'; g.href = '/assets/glass.css?v=1'; g.dataset.glass = '1'; document.head.appendChild(g) }
    if (!S.glass && g) g.remove()
  }
  // the profile card (top right) sits in the navigation bar when the tabs run along the top
  function placeMe() {
    const mw = document.querySelector('.mewrap'), sd = document.querySelector('.shell > .side'), rt = document.querySelector('.topbar .right'); if (!mw || !sd || !rt) return
    const top = S.nav === 'top' && matchMedia('(min-width: 861px)').matches
    sd.querySelectorAll('.nv').forEach((n) => { if (!n.title) n.title = n.textContent.trim() })
    // on a desktop the wallet card lives in the navigation (the page has no title row: user 2026-12-22, "a wasted layer");
    // on a phone it stays in the top bar
    const desk = matchMedia('(min-width: 861px)').matches
    if (desk && mw.parentElement !== sd) sd.appendChild(mw); else if (!desk && mw.parentElement !== rt) rt.appendChild(mw)
  }
  apply(); placeMe()
  addEventListener('DOMContentLoaded', placeMe); matchMedia('(min-width: 861px)').addEventListener?.('change', placeMe)

  // ---------------------------------------------------------------- the window
  const st = document.createElement('style')
  st.textContent = `
#dzzSet { position: fixed; inset: 0; z-index: 94; display: grid; place-items: center; padding: 16px; background: rgba(0,0,0,.6); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); animation: dsf .16s ease-out; font-family: var(--ui); }
#dzzSet[hidden] { display: none; } @keyframes dsf { from { opacity: 0 } } @keyframes dsu { from { opacity: .5; transform: translateY(8px) } }
#dzzSet .ds { width: min(1000px, 100%); height: min(680px, calc(100vh - 32px)); display: grid; grid-template-columns: 220px minmax(0, 1fr); border-radius: 14px; overflow: hidden; border: 1px solid #1f2024; background: #121212; box-shadow: 0 40px 110px -30px #000; animation: dsu .22s cubic-bezier(.2,.8,.2,1); }
#dzzSet .ds-key { all: unset; cursor: pointer; min-width: 74px; height: 30px; padding: 0 12px; border-radius: 7px; border: 1px solid #34363b; background: #1a1b1e; box-shadow: inset 0 -2px 0 #0c0c0d; font: 600 12.5px var(--mono); color: #f0f5f5; text-align: center; transition: border-color .2s ease; }
#dzzSet .ds-key.none { color: #676e70; font-family: var(--ui); font-weight: 500; } #dzzSet .ds-key.wait { border-color: var(--acc); color: var(--acc); }
#dzzSet .ds-pct { display: inline-flex; align-items: center; gap: 6px; color: #676e70; } #dzzSet .ds-pct input { width: 70px; }
#dzzSet .ds-nvs { display: grid; grid-template-columns: repeat(2, minmax(0, 220px)); gap: 12px; }
#dzzSet .ds-nv { all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 10px; padding: 10px; border-radius: 10px; border: 1px solid #1f2024; background: #0e0e0e; transition: border-color .15s; }
#dzzSet .ds-nv:hover { border-color: #34363b; } #dzzSet .ds-nv.on { border-color: #f0f5f5; }
#dzzSet .ds-nv b { font: 500 13px var(--ui); color: #c8ccce; } #dzzSet .ds-nv.on b { color: #f0f5f5; }
#dzzSet .ds-nv .pv { position: relative; height: 92px; border-radius: 7px; background: #0a0a0a; border: 1px solid #1a1b1e; overflow: hidden; }
#dzzSet .ds-nv .pv i { position: absolute; background: #1f2024; border-radius: 3px; }
#dzzSet .ds-nv .pv .sb { left: 6px; top: 6px; bottom: 6px; width: 26%; } #dzzSet .ds-nv .pv .tb { left: 6px; right: 6px; top: 6px; height: 14px; }
#dzzSet .ds-nv .pv .pg { right: 6px; bottom: 6px; background: #17181b; } #dzzSet .ds-nv:has(.sb) .pv .pg { left: calc(26% + 12px); top: 6px; } #dzzSet .ds-nv:has(.tb) .pv .pg { left: 6px; top: 26px; }
#dzzSet .ds-nv.on .pv .sb, #dzzSet .ds-nv.on .pv .tb { background: var(--acc); opacity: .75; }
#dzzSet .ds-nav { background: #0e0e0e; border-right: 1px solid #1f2024; padding: 12px; display: flex; flex-direction: column; gap: 2px; }
#dzzSet .ds-q { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 10px; margin-bottom: 10px; border-radius: 8px; border: 1px solid #1f2024; background: #0a0a0a; color: #676e70; }
#dzzSet .ds-q input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; color: #f0f5f5; font: 400 14px/20px var(--ui); }
#dzzSet .ds-g { font: 500 10px/15px var(--ui); letter-spacing: .5px; text-transform: uppercase; color: #676e70; padding: 6px 8px 4px; }
#dzzSet .ds-n { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; height: 36px; padding: 0 10px; border-radius: 8px; font: 400 14px/20px var(--ui); color: #676e70; cursor: pointer; }
#dzzSet .ds-n:hover { color: #f0f5f5; } #dzzSet .ds-n.on { background: rgba(255,255,255,.1); color: #f0f5f5; font-weight: 500; }
#dzzSet .ds-n svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
#dzzSet .ds-main { overflow: auto; position: relative; }
#dzzSet .ds-h { position: sticky; top: 0; z-index: 2; display: flex; justify-content: space-between; align-items: flex-start; padding: 20px 24px 14px; background: #121212; border-bottom: 1px solid #1f2024; }
#dzzSet .ds-h h2 { margin: 0; font: 600 18px/28px var(--ui); color: #f0f5f5; } #dzzSet .ds-h p { margin: 0; font: 400 12px/16px var(--ui); color: #676e70; }
#dzzSet .ds-x { all: unset; cursor: pointer; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; color: #676e70; } #dzzSet .ds-x:hover { background: #1c1c1e; color: #fff; }
#dzzSet .ds-x svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
#dzzSet .ds-b { padding: 18px 24px 28px; display: grid; gap: 22px; max-width: 720px; }
#dzzSet .ds-sec > h3 { margin: 0 0 10px; font: 500 12px/16px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: #676e70; }
#dzzSet .ds-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px; border-radius: 8px; border: 1px solid #1f2024; background: #0a0a0a; }
#dzzSet .ds-row + .ds-row { margin-top: 6px; }
#dzzSet .ds-row b { display: block; font: 500 14px/20px var(--ui); color: #f0f5f5; } #dzzSet .ds-row small { display: block; font: 400 12px/16px var(--ui); color: #676e70; }
#dzzSet select, #dzzSet .ds-in { height: 36px; padding: 0 10px; border-radius: 8px; border: 1px solid #1f2024; background: #161618; color: #f0f5f5; font: 400 14px/20px var(--ui); outline: 0; min-width: 190px; }
#dzzSet .ds-in { background: #0a0a0a; } #dzzSet .ds-in:focus, #dzzSet select:focus { border-color: rgba(var(--acc-rgb), .6); }
#dzzSet .ds-sw { position: relative; width: 36px; height: 20px; flex: none; cursor: pointer; } #dzzSet .ds-sw input { display: none; }
#dzzSet .ds-sw i { position: absolute; inset: 0; border-radius: 999px; background: #2a2b30; transition: background .2s; }
#dzzSet .ds-sw i::after { content: ''; position: absolute; left: 2px; top: 2px; width: 16px; height: 16px; border-radius: 50%; background: #9aa0a3; transition: transform .2s cubic-bezier(.2,.8,.2,1), background .2s; }
#dzzSet .ds-sw input:checked + i { background: var(--acc); } #dzzSet .ds-sw input:checked + i::after { transform: translateX(16px); background: #fff; }
#dzzSet .ds-themes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 10px; }
#dzzSet .ds-th { all: unset; cursor: pointer; display: grid; gap: 6px; justify-items: center; }
#dzzSet .ds-th .pv { width: 100%; height: 42px; box-sizing: border-box; border-radius: 6px; border: 1px solid #1f2024; display: flex; align-items: center; gap: 10px; padding: 0 12px; transition: border-color .15s; }
#dzzSet .ds-th:hover .pv { border-color: #3a3b40; } #dzzSet .ds-th.on .pv { border-color: var(--c); box-shadow: inset 0 0 0 1px var(--c); }
#dzzSet .ds-th .dot { width: 16px; height: 16px; border-radius: 50%; background: var(--c); flex: none; }
#dzzSet .ds-th .ln { flex: 1; display: grid; gap: 4px; } #dzzSet .ds-th .ln i { display: block; height: 3px; border-radius: 2px; } #dzzSet .ds-th .ln i:first-child { width: 70%; } #dzzSet .ds-th .ln i:last-child { width: 50%; }
#dzzSet .ds-th span { font: 400 14px/20px var(--ui); color: #676e70; } #dzzSet .ds-th.on span { color: #f0f5f5; }
#dzzSet .ds-pos { display: grid; grid-template-columns: repeat(3, auto); gap: 4px; }
#dzzSet .ds-pos button, #dzzSet .ds-btn { all: unset; cursor: pointer; height: 32px; padding: 0 12px; border-radius: 8px; border: 1px solid #1f2024; background: #161618; color: #c8ccce; font: 500 12px/32px var(--ui); text-align: center; }
#dzzSet .ds-pos button.on { border-color: var(--acc); color: #f0f5f5; } #dzzSet .ds-btn:hover, #dzzSet .ds-pos button:hover { color: #fff; border-color: #3a3b40; }
#dzzSet .ds-btn.acc { background: var(--acc); border-color: var(--acc); color: var(--acc-ink); } #dzzSet .ds-btn.bad { color: #ff7a6b; }
#dzzSet .ds-note { font: 400 12px/16px var(--ui); color: #676e70; margin-top: 8px; }
#dzzSet .ds-hide { display: none !important; }
@media (max-width: 760px) { #dzzSet .ds { grid-template-columns: 1fr; height: calc(100vh - 32px); } #dzzSet .ds-nav { flex-direction: row; overflow-x: auto; border-right: 0; border-bottom: 1px solid #1f2024; } #dzzSet .ds-q, #dzzSet .ds-g { display: none; } #dzzSet .ds-themes { grid-template-columns: 1fr 1fr; } }`
  document.head.appendChild(st)

  const IC = {
    look: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor" stroke="none"/>',
    work: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.5 4.5v15"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    keys: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    net: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>',
    user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c1.2-3.6 4-5.3 7-5.3s5.8 1.7 7 5.3"/>',
  }
  // ---------------------------------------------------------------- keybinds (BlockX-style): stored in dzz-keys, fired anywhere in the app
  const KEY_ACTIONS = [['dump', 'Dump all', 'Every launch wallet sells all, now'], ['dev100', 'Dev sell 100%', 'The dev wallet sells everything'], ['devPct', 'Dev sell %', 'The dev wallet sells the share set below'], ['buyToggle', 'Buy task 1: start / pause', 'Starts, pauses or resumes the first Buy task'], ['buyStop', 'Buy task 1: stop', 'Stops the first Buy task for good'], ['buyToggle2', 'Buy task 2: start / pause', 'The same for the second Buy task'], ['buyStop2', 'Buy task 2: stop', 'Stops the second Buy task'], ['buyToggle3', 'Buy task 3: start / pause', 'The same for the third Buy task'], ['buyStop3', 'Buy task 3: stop', 'Stops the third Buy task']]
  const KK = 'dzz-keys'
  const keys = () => { try { return JSON.parse(localStorage.getItem(KK) || '{}') } catch { return {} } }
  const setKeys = (k) => { try { localStorage.setItem(KK, JSON.stringify(k)) } catch {} }
  const keyName = (k) => k.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '↑ ').replace('Backquote', '`').replace('Space', 'Space')
  let capturing = null
  addEventListener('keydown', (e) => {
    if (capturing) {
      e.preventDefault(); e.stopPropagation(); const K = keys(), b = capturing; capturing = null
      if (e.key === 'Escape') { b.classList.remove('wait'); b.textContent = K[b.dataset.key] ? keyName(K[b.dataset.key]) : 'Set key'; return }
      if (/^(Digit|Numpad)[123]$/.test(e.code)) { b.classList.remove('wait'); b.textContent = K[b.dataset.key] ? keyName(K[b.dataset.key]) : 'Set key'; window.dzzToast?.('Keys 1, 2 and 3 open the Quick launch slots: pick another key', true); return }
      if (e.key === 'Backspace') delete K[b.dataset.key]
      else { for (const a of Object.keys(K)) if (K[a] === e.code && a !== 'pct') delete K[a]; K[b.dataset.key] = e.code }
      setKeys(K); if (typeof paint === 'function') paint(); return
    }
    const t = document.activeElement, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return
    if (document.getElementById('dzzSet') && !document.getElementById('dzzSet').hidden) return
    const K = keys(), a = Object.keys(K).find((x) => x !== 'pct' && K[x] === e.code); if (!a) return
    if (/^(Digit|Numpad)[123]$/.test(K[a])) return   // an old binding on a Quick launch key: Quick launch wins
    const T = window.DzzTasks; if (!T) return; e.preventDefault()
    const label = KEY_ACTIONS.find((x) => x[0] === a)[1], pct = a === 'dev100' ? 100 : +K.pct || 50
    // no Tasks runner on a coin: Dump / Dev sell go to the coin open on the Live screen (DzzTasks.onKeyFallback, set by live.js)
    if (!T.running() && (a === 'dump' || a === 'dev100' || a === 'devPct')) {
      if (typeof T.onKeyFallback === 'function' && T.onKeyFallback(a === 'dump' ? 'dump' : 'dev', pct) !== false) return void window.dzzToast?.(label + '…')
      return void window.dzzToast?.('No coin is running tasks or open on the Live screen', true)
    }
    if (a === 'dump') T.dumpAll(false); else if (a === 'dev100' || a === 'devPct') T.devSell(pct); else if (/^buyToggle[23]?$/.test(a)) T.pauseBuy((+a.slice(9) || 1) - 1); else if (/^buyStop[23]?$/.test(a)) T.stopBuy((+a.slice(7) || 1) - 1)
    window.dzzToast?.(label + '…')
  }, true)
  const SECTIONS = [['look', 'Appearance', 'Theme, font, and how the app looks'], ['work', 'Workspace', 'How the app is laid out'], ['bell', 'Notifications', 'Toasts and sounds'], ['keys', 'Keybinds', 'Keys for fast actions while a coin is live'], ['net', 'Network', 'How dzz talks to Solana'], ['user', 'Account', 'Your profile and sign-in']]
  let cur = 'look', built = false
  const row = (title, sub, ctrl, words = '') => `<div class="ds-row" data-words="${esc((title + ' ' + sub + ' ' + words).toLowerCase())}"><div><b>${title}</b><small>${sub}</small></div>${ctrl}</div>`
  const sw = (k) => `<label class="ds-sw"><input type="checkbox" data-k="${k}"${S[k] ? ' checked' : ''}><i></i></label>`
  function body(id) {
    if (id === 'look') {
      const T = window.DZZTheme?.themes || {}, curT = window.DZZTheme?.get?.().id
      return `<div class="ds-sec" data-words="theme colours colors"><h3>Theme</h3><div class="ds-themes">${Object.entries(T).map(([k, t]) => `<button type="button" class="ds-th${k === curT ? ' on' : ''}" data-theme="${k}" style="--c:${t.acc}"><span class="pv" style="background:${t.bg}"><i class="dot"></i><span class="ln"><i style="background:${t.dark ? '#e8e8e8' : '#222'}"></i><i style="background:${t.dark ? '#555' : '#aaa'}"></i></span><span class="ln" style="flex:0 0 22px"><i style="background:#4ed8be;width:100%"></i><i style="background:#f26d7e;width:100%"></i></span></span><span>${esc(t.name)}</span></button>`).join('')}</div></div>
        <div class="ds-sec"><h3>Typography</h3>${row('Font', 'The typeface across the app', `<select data-k="font">${Object.entries(FONTS).map(([k, f]) => `<option value="${k}"${S.font === k ? ' selected' : ''}>${f[0]}</option>`).join('')}</select>`, 'typeface geist inter')}</div>
        <div class="ds-sec"><h3>Effects</h3>${row('Background animation', 'The moving pixels behind the pages', sw('bgAnim'))}${row('Card style', 'Pixels: each card is a patch of the moving background. Solid: dark panels', `<select data-k="cards"><option value="pixels"${S.cards !== 'solid' ? ' selected' : ''}>Pixels</option><option value="solid"${S.cards === 'solid' ? ' selected' : ''}>Solid</option></select>`, 'cards glass solid pixels panels')}</div>`
    }
    if (id === 'work') {
      const card = (k, l, pv) => `<button type="button" class="ds-nv${S.nav === k ? ' on' : ''}" data-nav="${k}"><span class="pv">${pv}</span><b>${l}</b></button>`
      return `<div class="ds-sec" data-words="navigation tabs sidebar top bar menu layout"><h3>Navigation</h3><p class="ds-note" style="margin:-4px 0 12px">Where the app's tabs sit.</p><div class="ds-nvs">`
        + card('side', 'Sidebar', '<i class="sb"></i><i class="pg"></i>') + card('top', 'Top bar', '<i class="tb"></i><i class="pg"></i>') + `</div></div>`
        + `<div class="ds-sec"><h3>Layout</h3>${row('Compact sidebar', S.nav === 'top' ? 'Only with the sidebar' : 'Icons only, more room for the page', sw('sideCompact'), 'sidebar collapse')}</div>`
    }
    if (id === 'bell') return `<div class="ds-sec"><h3>Toasts</h3>${row('Show notifications', 'Launch, claim and copy messages', sw('toasts'), 'toast alerts')}${row('Position', 'Where they appear', `<div class="ds-pos">${Object.entries(POS).map(([k, l]) => `<button type="button" data-pos="${k}" class="${S.toastPos === k ? 'on' : ''}">${l}</button>`).join('')}</div>`, 'toast position')}</div>
        <div class="ds-sec"><h3>Sound</h3>${row('Sounds', 'Soft clicks and the launch chime', `<label class="ds-sw"><input type="checkbox" id="dsSnd"${document.getElementById('snd')?.classList.contains('off') ? '' : ' checked'}><i></i></label>`, 'sound audio')}</div>`
    if (id === 'net') {
      const rpc = (typeof st !== 'undefined' && st?.settings?.rpc) || $('sRpc')?.value || '', th = (typeof st !== 'undefined' && st?.settings?.threads) || $('sThreads')?.value || ''
      return `<div class="ds-sec"><h3>Solana</h3>${row('RPC', 'Where reads and simulations go', `<input class="ds-in" id="dsRpc" value="${esc(rpc)}" style="min-width:300px" spellcheck="false">`, 'rpc endpoint helius')}</div>
        <div class="ds-sec"><h3>Address finder</h3>${row('Threads', 'How many cores look for your address', `<input class="ds-in" id="dsThreads" type="number" min="1" value="${esc(th)}" style="min-width:90px;width:90px">`, 'threads cores grind')}</div>
        <div><button type="button" class="ds-btn acc" id="dsNetSave">Save</button><p class="ds-note" id="dsNetNote"></p></div>`
    }
    if (id === 'keys') {
      const K = keys(), cap = (a) => `<button type="button" class="ds-key${K[a] ? '' : ' none'}" data-key="${a}">${K[a] ? esc(keyName(K[a])) : 'Set key'}</button>`
      return `<div class="ds-sec" data-words="keybinds hotkeys shortcuts"><h3>Launch</h3>${KEY_ACTIONS.map(([a, t, sub]) => row(t, sub, cap(a), 'key hotkey ' + t.toLowerCase())).join('')}
        ${row('Dev sell share', 'What "Dev sell %" sells', `<span class="ds-pct"><input class="ds-in" id="dsKeyPct" type="number" min="1" max="100" value="${K.pct || 50}"> %</span>`, 'percent')}</div>
        <p class="ds-note">Click a key button, then press the key. Backspace clears it, Esc cancels. Keys do nothing while you type in a field. 1, 2 and 3 are the Quick launch slots and can't be bound here.</p>`
    }
    if (id === 'user') return `<div class="ds-sec"><h3>Profile</h3>${row('Edit profile', 'Name, picture and banner', '<button type="button" class="ds-btn" id="dsProf">Edit</button>', 'name picture banner avatar')}${row('Account page', 'Sign-in accounts, wallets, leaderboard', '<a class="ds-btn" href="#account" id="dsAcct">Open</a>', 'wallets discord')}</div>
        <div class="ds-sec"><h3>Session</h3>${row('Sign out', 'Signs this browser out of dzz', '<button type="button" class="ds-btn bad" id="dsOut">Sign out</button>', 'logout')}</div>`
    return ''
  }
  function paint() {
    $('dsNav').querySelectorAll('.ds-n').forEach((b) => b.classList.toggle('on', b.dataset.s === cur))
    const [, t, sub] = SECTIONS.find((x) => x[0] === cur)
    $('dsT').textContent = t; $('dsSub').textContent = sub; $('dsB').innerHTML = body(cur); $('dsQ').value = ''
  }
  function build() {
    if (built) return; built = true
    const el = document.createElement('div'); el.id = 'dzzSet'; el.hidden = true
    el.innerHTML = `<div class="ds" role="dialog" aria-label="Settings"><nav class="ds-nav" id="dsNav"><label class="ds-q"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg><input id="dsQ" placeholder="Search settings…" autocomplete="off"></label><div class="ds-g">App</div>${SECTIONS.map(([k, t]) => `<button type="button" class="ds-n" data-s="${k}"><svg viewBox="0 0 24 24">${IC[k]}</svg>${t}</button>`).join('')}</nav>
      <div class="ds-main"><div class="ds-h"><div><h2 id="dsT"></h2><p id="dsSub"></p></div><button type="button" class="ds-x" id="dsX" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div><div class="ds-b" id="dsB"></div></div></div>`
    document.body.appendChild(el)
    el.addEventListener('mousedown', (e) => { if (e.target === el) close() })
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) close() })
    $('dsX').onclick = close
    $('dsNav').addEventListener('click', (e) => { const b = e.target.closest('.ds-n'); if (b) { cur = b.dataset.s; paint() } })
    // search: shows the rows that match across every section
    $('dsQ').addEventListener('input', () => {
      const q = $('dsQ').value.trim().toLowerCase()
      if (!q) return paint()
      $('dsT').textContent = 'Search'; $('dsSub').textContent = `Settings matching “${$('dsQ').value.trim()}”`
      $('dsB').innerHTML = SECTIONS.map(([k]) => body(k)).join(''); $('dsNav').querySelectorAll('.ds-n').forEach((b) => b.classList.remove('on'))
      $('dsB').querySelectorAll('.ds-row, .ds-sec[data-words]').forEach((r) => r.classList.toggle('ds-hide', !(r.dataset.words || '').includes(q)))
      $('dsB').querySelectorAll('.ds-sec').forEach((s) => s.classList.toggle('ds-hide', !s.querySelector('.ds-row:not(.ds-hide)') && !(s.dataset.words || '').includes(q)))
    })
    $('dsB').addEventListener('change', (e) => {
      const k = e.target.dataset.k; if (k) { S[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; save(); apply(); window.dzzToast?.('Saved') }
      if (e.target.id === 'dsSnd') document.getElementById('snd')?.click()
      if (e.target.id === 'dsKeyPct') { const K = keys(); K.pct = Math.min(100, Math.max(1, +e.target.value || 50)); setKeys(K) }
    })
    $('dsB').addEventListener('click', async (e) => {
      const kb = e.target.closest('[data-key]'); if (kb) { capturing = kb; kb.classList.add('wait'); kb.textContent = 'Press a key…'; return }
      const th = e.target.closest('.ds-th[data-theme]'); if (th) { window.DZZTheme?.apply(th.dataset.theme); $('dsB').querySelectorAll('.ds-th').forEach((b) => b.classList.toggle('on', b === th)); return }
      const nv = e.target.closest('.ds-nv[data-nav]'); if (nv) { S.nav = nv.dataset.nav; save(); apply(); placeMe(); paint(); window.dzzToast?.(S.nav === 'top' ? 'Tabs along the top' : 'Tabs in the sidebar'); return }
      const p = e.target.closest('[data-pos]'); if (p) { S.toastPos = p.dataset.pos; save(); apply(); $('dsB').querySelectorAll('[data-pos]').forEach((b) => b.classList.toggle('on', b === p)); window.dzzToast?.('Notifications show here'); return }
      if (e.target.id === 'dsProf') { close(); window.DzzProfile?.open('') }
      if (e.target.id === 'dsAcct') close()
      if (e.target.id === 'dsOut') { window.DzzAuth?.signOut(); location.replace('/login') }
      if (e.target.id === 'dsNetSave') {
        if ($('sRpc')) $('sRpc').value = $('dsRpc').value.trim(); if ($('sThreads')) $('sThreads').value = $('dsThreads').value
        try { $('sSave')?.click(); $('dsNetNote').textContent = 'Saved.' } catch (x) { $('dsNetNote').textContent = String(x.message || x) }
      }
    })
  }
  function open(section) { build(); if (section) cur = section; paint(); $('dzzSet').hidden = false; setTimeout(() => $('dsQ').focus(), 40) }
  function close() { $('dzzSet').hidden = true }
  document.addEventListener('click', (e) => { const t = e.target.closest('[data-settings]'); if (t) { e.preventDefault(); e.stopPropagation(); open(t.dataset.settings || '') } }, true)
  // /app#settings (the footer button on the other pages) opens it here
  if (location.hash === '#settings') { history.replaceState(null, '', '#dashboard'); addEventListener('load', () => setTimeout(() => open(''), 200)) }
  window.DzzSettings = { open, close, get: () => ({ ...S }) }
})()
