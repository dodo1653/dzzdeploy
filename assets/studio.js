// dzz Studio (#studio): one sentence in, art directions out, then a live 3D logo designer, a name check, the files and the
// briefs for the site, the film and the posts. It lives inside Launch (the switch at the top of both pages).
// The pictures are drawn in this browser (studio3d.js); nothing is uploaded.
;(() => {
  const $ = (id) => document.getElementById(id), K = 'dzz-studio', esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const read = () => { try { return JSON.parse(localStorage.getItem(K) || '{}') } catch { return {} } }
  // d: [title, why it fits, shape, material, second material, ground, colour 1, colour 2, ground 1, ground 2, turn y, turn x]
  const TH = [
    { id: 'Privacy', st: 'Umb Nox Velor Murm', re: /privat|hidden|hide|secret|anonym|shield|seal|conceal|encrypt|dark ?pool|untrace/i, n: ['Vesper', 'Umbra', 'Sotto', 'Hush', 'Cloister', 'Veyl', 'Lacuna', 'Undertone'], d: [
      ['Two linked rings', 'Only the two people inside the link can see the trade.', 'rings', 'glass', 'gloss', 'code', '#ffd9c8', '#ff5a1f', '#1b0a05', '#ff7a45', -.1, .05],
      ['Light behind closed arches', 'You can tell something is in there. You can’t tell what.', 'arches', 'chrome', 'neon', 'pleats', '#cfd6ff', '#7d8cff', '#10132b', '#4753c9', -.42, .06],
      ['A pearl in dark water', 'Kept below the surface, whole and untouched.', 'orbit', 'gloss', 'chrome', 'water', '#f4efe6', '#9fd8d2', '#0b2b30', '#1f6f74', .3, .1]] },
    { id: 'Launchpad', st: 'Asc Ign Vault Spring', re: /launch|pad\b|deploy|create (a )?(coin|token)|mint|issue/i, n: ['Slipway', 'Gantry', 'Kickoff', 'Firstlight', 'Upstart', 'Liftline', 'Runway', 'Ignis'], d: [
      ['Steps up to one bright bar', 'Every coin climbs, and one of them breaks out.', 'steps', 'gloss', 'metal', 'sun', '#f7f1e6', '#ff4d1a', '#ff8f3c', '#ffd35c', -.55, .22],
      ['Three rising chevrons', 'Reads as “up” in one glance, even at 20 pixels.', 'chevron', 'chrome', 'gloss', 'pleats', '#ffffff', '#ffe14a', '#1346ff', '#6f9bff', -.35, .12],
      ['A flower opening', 'A launch is the moment something closed opens up.', 'bloom', 'jelly', 'gloss', 'rods', '#ff7ab8', '#ffe9a8', '#7a1240', '#ff9cc6', -.25, .1]] },
    { id: 'AI', st: 'Nous Cogn Lumen Synth', re: /\bai\b|agent|model|gpt|claude|bot\b|neural|prompt|learn|intelligen/i, n: ['Cortexa', 'Parley', 'Savant', 'Inkling', 'Quorum', 'Mentor', 'Nous', 'Hunch'], d: [
      ['One spark and its echo', 'A small idea turning into something that acts on its own.', 'spark', 'metal', 'gloss', 'dunes', '#ffb067', '#fff3e0', '#5b2a86', '#e2734a', -.4, .08],
      ['A knot with no loose end', 'Thinking that keeps feeding back into itself.', 'knot', 'chrome', 'chrome', 'sun', '#e9ecff', '#7a5cff', '#d9d3ff', '#8b74ff', .3, .2],
      ['A mind made of blocks', 'Small known pieces that become smart together.', 'blocks', 'glass', 'gloss', 'flat', '#b9f5df', '#00a878', '#e4f8ef', '#00a878', -.6, .42]] },
    { id: 'Speed', st: 'Vel Celer Rush Volt', re: /fast|speed|instant|quick|latency|\bms\b|real.?time|perps?\b/i, n: ['Swift', 'Hasten', 'Quickstep', 'Presto', 'Redline', 'Allegro', 'Outrun', 'Snapline'], d: [
      ['Stacked chevrons, leaning in', 'Moves before you have finished reading it.', 'chevron', 'metal', 'neon', 'dunes', '#ffe6cf', '#ff3b30', '#2a0f12', '#a3322d', -.7, .1],
      ['A pill cut in two', 'Order in, fill out, nothing between them.', 'pill', 'gloss', 'glass', 'sun', '#111318', '#c7ff3d', '#c7ff3d', '#eaffb0', .3, .2],
      ['A ring that never stops', 'One body, one orbit, always moving.', 'orbit', 'gloss', 'neon', 'code', '#0c1220', '#35d6ff', '#04101a', '#2fb7e8', -.3, .1]] },
    { id: 'Rewards', st: 'Merit Boun Accr Divid', re: /fee|reward|earn|yield|divid|pay(s|out)?\b|cashback|airdrop|holder|stak/i, n: ['Tithe', 'Bounty', 'Windfall', 'Largesse', 'Gratis', 'Perquisite', 'Harvest', 'Kickback'], d: [
      ['Coins that keep stacking', 'What holders are owed, piling up where they can see it.', 'stack', 'metal', 'gloss', 'dunes', '#ffc94a', '#fff2cc', '#f6d7a1', '#c98a3a', -.5, .32],
      ['One drop, about to fall', 'Payment as something that arrives by itself.', 'drop', 'jelly', 'jelly', 'water', '#ffb400', '#ffe08a', '#ffcf5e', '#c97a00', 0, .05],
      ['A flower with coins for a heart', 'Growth people can pick.', 'bloom', 'gloss', 'metal', 'pleats', '#fff6e2', '#ffb71f', '#0e5a3a', '#49b887', -.3, .12]] },
    { id: 'Trading', st: 'Merc Barr Tand Quot', re: /trad|swap|exchange|dex\b|order|market|liquid|chart|terminal/i, n: ['Tally', 'Barter', 'Bourse', 'Parity', 'Ledgerline', 'Counterpart', 'Fairway', 'Crosswind'], d: [
      ['Two colours, one capsule', 'Buyer and seller fitted into a single object.', 'pill', 'gloss', 'gloss', 'water', '#1fd18a', '#f4fff9', '#062a1d', '#0d7a52', .35, .15],
      ['Bars in polished metal', 'The chart everybody already reads, made worth looking at.', 'steps', 'chrome', 'neon', 'code', '#dfe7f5', '#3dff9e', '#03120b', '#27c97a', -.55, .2],
      ['Rings passing through', 'Two sides that meet and part without a middleman.', 'rings', 'metal', 'gloss', 'sun', '#ffffff', '#1557ff', '#5f8dff', '#d5e2ff', -.1, .1]] },
    { id: 'Bitcoin', st: 'Ferr Delv Auric Quarr', re: /bitcoin|\bbtc\b|rune|ordinal|satoshi|mining|\bmine\b|proof.of.work|hash/i, n: ['Lodestone', 'Pickaxe', 'Orewell', 'Nonce', 'Deepcut', 'Halving', 'Motherlode', 'Genesis'], d: [
      ['A struck coin', 'Old money made with a new edge.', 'coin', 'metal', 'metal', 'dunes', '#ff9d2e', '#ffe0ad', '#331a08', '#9c4d13', -.45, .1],
      ['Ore cut from the block', 'Pieces missing where people already dug.', 'blocks', 'metal', 'neon', 'rods', '#ff8a1f', '#ffd08a', '#1a120c', '#8a4a16', -.62, .45],
      ['A drill of light', 'Work going down, value coming up.', 'chevron', 'neon', 'metal', 'code', '#ff8a1f', '#ffc278', '#120802', '#ff8a1f', -.4, .1]] },
    { id: 'Security', st: 'Bast Fort Aeg Cust', re: /secur|quantum|safe|protect|audit|lock|guard|key\b|wallet/i, n: ['Bastion', 'Keystone', 'Palisade', 'Warden', 'Bulwark', 'Latch', 'Sentinel', 'Holdfast'], d: [
      ['One key, two metals', 'Nothing opens without it, and there is only one.', 'key', 'chrome', 'metal', 'pleats', '#ffffff', '#ffb35c', '#3b0f1c', '#b0445f', -.5, .1],
      ['Gate inside a gate', 'Get past one and there is another.', 'arches', 'metal', 'gloss', 'dunes', '#e7c08a', '#fff1d6', '#7fb4d9', '#d9a066', -.45, .06],
      ['A lattice with nothing loose', 'Every piece held by the ones around it.', 'blocks', 'glass', 'chrome', 'code', '#bcd3ff', '#5f8bff', '#050a1c', '#4d78ff', -.6, .42]] },
    { id: 'Real assets', st: 'Tang Ster Asset Dom', re: /stock|equit|\brwa\b|real.?world|gold\b|estate|dollar|usd|bond|treasur/i, n: ['Tangible', 'Bullion', 'Holding', 'Preferred', 'Par Value', 'Escrow', 'Deed', 'Mainstay'], d: [
      ['Slabs of the real thing', 'Weight you can feel, stacked and countable.', 'stack', 'gloss', 'metal', 'pleats', '#f3efe7', '#d2a04a', '#123527', '#3f8d6b', -.5, .3],
      ['A coin on still water', 'Value sitting quietly in the open.', 'coin', 'metal', 'gloss', 'water', '#e8d2a0', '#7b5a21', '#dcd3c3', '#a89474', -.5, .08],
      ['A gate with a view', 'The way into markets that used to be closed.', 'arches', 'gloss', 'metal', 'sun', '#ffffff', '#ff6a3d', '#2f5dff', '#ffd2b8', -.4, .06]] },
    { id: 'Game', st: 'Lud Arc Romp Joust', re: /game|play|quest|arena|battle|world|level|pvp|bet\b|predict/i, n: ['Rumpus', 'Gauntlet', 'Overtime', 'Sidequest', 'Highscore', 'Melee', 'Playfield', 'Joust'], d: [
      ['A block you want to pick up', 'Toy-like, solid, and missing a piece.', 'blocks', 'gloss', 'metal', 'sun', '#ff4f4f', '#ffe14a', '#3fb6ff', '#ffffff', -.6, .42],
      ['Power-up star', 'The thing on screen everyone runs towards.', 'spark', 'jelly', 'gloss', 'rods', '#ffd23f', '#ff5fa2', '#40128a', '#a45cff', -.35, .1],
      ['Winner’s pill', 'One bite and the round starts.', 'pill', 'jelly', 'gloss', 'dunes', '#ff4fa3', '#ffffff', '#8fd8ff', '#ffc58a', .35, .2]] },
    { id: 'Social', st: 'Conv Kin Chor Aff', re: /social|friend|chat|communit|creator|fan|post|tweet|share|people|group/i, n: ['Hearsay', 'Townhall', 'Roundtable', 'Kinfolk', 'Chorus', 'Banter', 'Commons', 'Gather'], d: [
      ['Two people, one link', 'The whole product in two shapes.', 'rings', 'jelly', 'jelly', 'flat', '#ff6b4a', '#4a7bff', '#ffe9df', '#ffffff', -.1, .06],
      ['Petals around a centre', 'Separate people facing the same thing.', 'bloom', 'gloss', 'gloss', 'water', '#ffd84a', '#ff6fae', '#8a2c7a', '#e07ac8', -.25, .1],
      ['Everyone in one orbit', 'Small bodies held by one big one.', 'orbit', 'gloss', 'metal', 'pleats', '#ff7a45', '#fff1df', '#5a1a6b', '#c06ad6', -.3, .1]] },
    { id: 'Meme', st: 'Bonk Wub Gloop Zonk', re: /meme|dog|cat\b|frog|pepe|ape|funny|joke|moon/i, n: ['Doofus', 'Wobble', 'Bonkers', 'Goober', 'Noodle', 'Biscuit', 'Gremlin', 'Pogo'], d: [
      ['A letter you could squeeze', 'Shiny, soft and a bit stupid. People share stupid.', 'letter', 'jelly', 'gloss', 'sun', '#ff5fa2', '#ffe14a', '#ffe14a', '#ffffff', -.35, .1],
      ['A drop with an attitude', 'One simple shape that is easy to redraw and remix.', 'drop', 'gloss', 'gloss', 'dunes', '#38c172', '#ffffff', '#9be2ff', '#ffd59a', 0, .05],
      ['A badge that looks expensive', 'Treating a joke seriously is the joke.', 'coin', 'metal', 'gloss', 'pleats', '#ffcc33', '#b3261e', '#b3261e', '#ff7b6b', -.4, .08]] },
  ]
  const ANY = { id: 'Open', st: 'Vern Plinth Oriel Tamb', n: ['Mainspring', 'Tandem', 'Overture', 'Plumb', 'Waypoint', 'Kindling', 'Lattice', 'Verve'], d: [
    ['Your letter, cast in metal', 'When the idea has no object yet, the name carries it.', 'letter', 'chrome', 'chrome', 'dunes', '#ffe2bd', '#ff8b3d', '#8fc4e8', '#d99a5b', -.45, .08],
    ['A knot with no loose end', 'Everything connected, nothing hanging off.', 'knot', 'gloss', 'gloss', 'pleats', '#ff5a1f', '#ffffff', '#f4e6d6', '#ffffff', .3, .2],
    ['Stacked and lit from below', 'Layers people can count.', 'stack', 'glass', 'neon', 'rods', '#a8ffe0', '#28f0a5', '#04160f', '#0d5c40', -.5, .3]] }
  const SHAPE = { letter: 'Letter', coin: 'Coin', rings: 'Rings', orbit: 'Orbit', pill: 'Pill', stack: 'Stack', steps: 'Steps', chevron: 'Rise', bloom: 'Bloom', knot: 'Knot', blocks: 'Blocks', arches: 'Arches', spark: 'Spark', drop: 'Drop', key: 'Key', svg: 'Your SVG' }
  const MAT = { chrome: 'Chrome', metal: 'Metal', glass: 'Glass', jelly: 'Jelly', gloss: 'Gloss', clay: 'Clay', neon: 'Neon edge' }, GR = { flat: 'Plain', sun: 'Sun', dunes: 'Dunes', water: 'Water', pleats: 'Pleats', rods: 'Rods', code: 'Code' }
  const spec = (d, letter) => ({ title: d[0], why: d[1], shape: d[2], mat: d[3], mat2: d[4], ground: d[5], c1: d[6], c2: d[7], g1: d[8], g2: d[9], ry: d[10], rx: d[11], size: 1, light: 1, font: 'Unbounded', letter })
  const S = { idea: '', name: '', sym: '', theme: '', dirs: [], cur: 0, tab: 'site', ...read() }
  const save = () => { try { localStorage.setItem(K, JSON.stringify({ ...S, dirs: S.dirs.map((d) => ({ ...d, svg: undefined, shape: d.shape === 'svg' ? 'letter' : d.shape })) })) } catch {} }
  const now = () => S.dirs[S.cur], letter = () => (S.sym || S.name || S.idea.replace(/^(an?|the|my|our)\s+/i, '') || 'D').replace(/[^A-Za-z0-9]/g, '').slice(0, 1).toUpperCase() || 'D'
  let L3, chain = Promise.resolve()
  // three.js runs in a frame with no access to dzz: no wallets, no sign-in, no page. It gets a drawing order and sends a picture back
  const lib = () => (L3 ||= (async () => {
    const code = await (await fetch('/assets/studio3d.js?v=2')).text(), f = document.createElement('iframe'), wait = new Map(); let n = 0
    f.setAttribute('sandbox', 'allow-scripts'); f.title = 'Studio pictures'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;border:0;opacity:0;pointer-events:none'
    const ask = (id, m, ms) => new Promise((ok, no) => { const t = setTimeout(() => { wait.delete(id); no(new Error('no answer')) }, ms); wait.set(id, (d) => { clearTimeout(t); wait.delete(id); d.err ? no(new Error(d.err)) : ok(d) }); if (m) f.contentWindow.postMessage({ ...m, id }, '*') })
    addEventListener('message', (e) => { if (e.source === f.contentWindow) wait.get(e.data?.id)?.(e.data) })
    const ready = ask('ready', null, 25000); f.srcdoc = '<!doctype html><meta charset="utf-8"><script type="module">' + code + '</' + 'script>'; document.body.append(f)
    try { await ready } catch (e) { f.remove(); throw e }
    return {
      svg: async (text) => (await ask(++n, { op: 'svg', text }, 20000)).n,
      draw: async (cv, s, opt = {}) => { const { was, ...spec } = s, { bmp } = await ask(++n, { op: 'draw', w: cv.width, h: cv.height, s: spec, opt }, 30000); if (!(bmp instanceof ImageBitmap)) throw new Error('no picture'); const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); x.drawImage(bmp, 0, 0); bmp.close() },
    }
  })().catch((e) => { L3 = null; throw e }))
  const paint = (cv, s, o) => (chain = chain.then(async () => (await lib()).draw(cv, s, o)).catch((e) => { console.warn('studio', e); err('The picture did not draw. Reload and try again.') }))
  const err = (t) => { const e = $('stErr'); if (e) e.textContent = t || '' }

  function directions() {
    const hit = TH.filter((t) => t.re.test(S.idea)), l = letter(), main = hit[0] || ANY, more = hit.slice(1), out = main.d.map((d) => spec(d, l))
    for (const t of more) { if (out.length < 5) out.push(spec(t.d[0], l)); if (out.length < 5) out.push(spec(t.d[1], l)) }
    for (const d of ANY.d) if (out.length < 5 && !out.some((x) => x.title === d[0])) out.push(spec(d, l))
    const b = out[0], q = { ...spec(ANY.d[0], l), title: 'Just the letter', why: 'The fallback that always reads: your first letter in this idea’s colours.', c1: b.c1, c2: b.c2, g1: b.g1, g2: b.g2, mat: 'metal', ground: b.ground === 'code' ? 'pleats' : b.ground }
    S.dirs = [...out.filter((x) => x.shape !== 'letter').slice(0, 5), q]; S.cur = 0; S.theme = main.id; const sfx = ['ora', 'wick', 'mere', 'ium', 'ette', 'ova', 'ary', 'en'], st = main.st.split(' '), seed = [...S.idea].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); S.names = [...new Set([...st.flatMap((x, i) => [x + sfx[(seed + i * 3) % 8], x + sfx[(seed + i * 3 + 4) % 8]]), ...main.n.slice(0, 4), ...more.flatMap((t) => t.n.slice(0, 1))])].slice(0, 13); save()
  }

  const css = document.createElement('style'); css.textContent = `
.st { display: grid; gap: 14px; } .st .card { padding: 18px; } .st h3 { margin: 0; font: 600 15px var(--ui); letter-spacing: -.01em; } .st .mut { color: var(--t3); font-size: 12.5px; }
.st-ask { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px; } .st-ask input { height: 52px; font-size: 17px; padding: 0 16px; } .st-ask .btn { height: 52px; padding: 0 22px; }
.st-meta { display: flex; flex-wrap: wrap; gap: 8px 18px; align-items: center; margin-top: 12px; color: var(--t2); font-size: 13px; min-height: 26px; } .st-meta b { color: var(--ink); font-weight: 600; font-variant-numeric: tabular-nums; } .st-meta .pics { display: flex; } .st-meta .pics img { width: 26px; height: 26px; border-radius: 7px; margin-left: -6px; border: 2px solid var(--bg); object-fit: cover; }
.st-dirs { display: grid; align-items: start; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; } .st-dir { padding: 0; border: 0; background: none; text-align: left; cursor: pointer; color: var(--t2); font: 400 12.5px/1.35 var(--ui); } .st-dir canvas { width: 100%; aspect-ratio: 1; display: block; border-radius: 12px; background: var(--s2); outline: 2px solid transparent; outline-offset: 2px; transition: outline-color .15s; } .st-dir.on canvas { outline-color: var(--ink); } .st-dir b { display: block; margin-top: 9px; font: 500 13px/1.3 var(--ui); color: var(--ink); }
.st-main { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(360px, 1fr); gap: 14px; align-items: start; } .st-stage { position: relative; overflow: hidden; border-radius: 16px; background: var(--s2); line-height: 0; } .st-stage canvas { width: 100%; aspect-ratio: 1; cursor: grab; touch-action: none; } .st-stage canvas:active { cursor: grabbing; }
.st-why { margin: 12px 2px 0; color: var(--t2); } .st-why b { color: var(--ink); font-weight: 600; }
.st-ctl { display: grid; gap: 15px; } .st-ctl .l { display: flex; justify-content: space-between; font: 500 12.5px var(--ui); color: var(--t3); margin-bottom: 7px; } .st-ch { display: flex; flex-wrap: wrap; gap: 6px; } .st-ch button { height: 30px; padding: 0 11px; border-radius: 8px; border: 1px solid var(--line); background: var(--s1); color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; } .st-ch button:hover { color: var(--ink); } .st-ch button.on { background: var(--ink); color: var(--bg); border-color: var(--ink); }
.st-col { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; } .st-col label { font: 400 11.5px var(--ui); color: var(--t3); } .st-col input { display: block; width: 100%; height: 34px; margin-bottom: 5px; padding: 0; border: 1px solid var(--line2); border-radius: 8px; background: none; cursor: pointer; } .st-col input::-webkit-color-swatch-wrapper { padding: 3px; } .st-col input::-webkit-color-swatch { border: 0; border-radius: 5px; } .st input[type=range] { width: 100%; accent-color: var(--acc); }
.st-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .st-row { display: flex; align-items: center; gap: 11px; padding: 9px 12px; border-radius: 10px; background: #0d0f13; color: #f2f3f5; } .st-row.w { background: #f4f4f2; color: #15161a; } .st-row canvas { border-radius: 8px; flex: none; } .st-row b { display: block; font: 600 13.5px var(--ui); } .st-row small { font: 400 12px var(--ui); opacity: .6; } .st-row em { margin-left: auto; font: 500 12.5px var(--ui); font-style: normal; opacity: .7; }
.st-bot { display: grid; grid-template-columns: 372px minmax(0, 1fr); gap: 14px; align-items: start; } .st-names { display: grid; margin-top: 10px; } .st-names button { display: flex; justify-content: space-between; gap: 10px; padding: 9px 2px; border: 0; border-top: 1px solid var(--line); background: none; color: var(--ink); font: 500 14px var(--ui); cursor: pointer; text-align: left; } .st-names button span { color: var(--t3); font-weight: 400; font-size: 12.5px; } .st-names button .free { color: var(--ok); } .st-names button:hover { color: var(--acc); }
.st pre { margin: 12px 0 0; padding: 16px; max-height: 330px; overflow: auto; border-radius: 12px; background: var(--s1); border: 1px solid var(--line); white-space: pre-wrap; font: 400 13px/1.6 var(--ui); color: var(--t2); } .st-h { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; } .st-files { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; } #stBan { width: 100%; aspect-ratio: 3; border-radius: 12px; display: block; margin-top: 12px; background: var(--s2); }
#stErr { color: var(--bad); font-size: 13px; } #stErr:empty { display: none; }
@media (max-width: 1150px) { .st-main, .st-bot { grid-template-columns: 1fr; } .st-dirs { grid-template-columns: repeat(3, 1fr); } } @media (max-width: 560px) { .st-ask { grid-template-columns: 1fr; } .st-dirs { grid-template-columns: 1fr 1fr; } .st-two { grid-template-columns: 1fr; } }`
  document.head.appendChild(css)

  const chips = (id, map, key) => `<div class="st-ch" data-k="${key}" id="${id}">${Object.entries(map).map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join('')}</div>`
  function build() {
    const h = $('studioBox'); if (h.dataset.on) return; h.dataset.on = 1; h.className = 'st'
    h.innerHTML = `<div class="card"><form class="st-ask" id="stAsk"><input class="in" id="stIdea" maxlength="220" placeholder="What is the project, in one sentence?" autocomplete="off"><button class="btn acc" type="submit">Get directions</button></form><div class="st-meta" id="stMeta">Reading the coins that graduated today…</div></div>
<div id="stErr"></div><div class="st-dirs" id="stDirs"></div>
<div class="st-main"><div><div class="st-stage"><canvas id="stBig" width="1000" height="1000"></canvas></div><p class="st-why" id="stWhy"></p></div>
<div class="card st-ctl"><div><div class="l">Shape</div>${chips('stShape', SHAPE, 'shape')}<input type="file" id="stSvg" accept=".svg,image/svg+xml" hidden></div>
<div id="stLet"><div class="l">Letter</div><div class="st-two"><input class="in" id="stL" maxlength="2"><select class="in" id="stF"><option>Unbounded</option><option>Syne</option><option>Bricolage</option></select></div></div>
<div><div class="l">Made of</div>${chips('stMat', MAT, 'mat')}</div><div><div class="l">Second part</div>${chips('stMat2', MAT, 'mat2')}</div><div><div class="l">Behind it</div>${chips('stGr', GR, 'ground')}</div>
<div class="st-col">${[['c1', 'Main'], ['c2', 'Second'], ['g1', 'Back'], ['g2', 'Back 2']].map(([k, t]) => `<label><input type="color" data-c="${k}">${t}</label>`).join('')}</div>
<div class="st-two"><label><div class="l">Size</div><input type="range" data-r="size" min=".55" max="1.35" step=".01"></label><label><div class="l">Light</div><input type="range" data-r="light" min=".5" max="1.7" step=".01"></label></div>
<div><div class="l">How it looks in a list</div><div class="st-row"><canvas width="80" height="80" style="width:40px;height:40px" data-s></canvas><div><b class="stN"></b><small class="stT"></small></div><em>40 px</em></div><div class="st-row w" style="margin-top:6px"><canvas width="40" height="40" style="width:20px;height:20px;border-radius:5px" data-s></canvas><div><b class="stN"></b></div><em>20 px</em></div></div></div></div>
<div class="st-bot"><div class="card"><h3>Name and ticker</h3><div class="st-two" style="margin-top:12px"><input class="in" id="stName" maxlength="32" placeholder="Name"><input class="in" id="stSym" maxlength="13" placeholder="Ticker"></div><div class="st-names" id="stNames"></div><p class="mut" style="margin:10px 0 0">Checked against coins on Solana only. Look the name up on X and Google before you use it.</p></div>
<div style="display:grid;gap:14px"><div class="card"><div class="st-h"><h3>Your files</h3><label class="mut"><input type="checkbox" id="stBn" checked> Name on the banner</label></div><canvas id="stBan" width="1500" height="500"></canvas><div class="st-files"><button class="btn acc" id="stUse" type="button">Use in Launch</button><button class="btn" id="stPng" type="button">Coin picture</button><button class="btn" id="stBanD" type="button">X banner</button></div></div>
<div class="card"><div class="st-h"><h3>Briefs for your AI</h3><div style="display:flex;gap:8px;align-items:center"><div class="st-ch" id="stTab"><button data-v="site">Website</button><button data-v="film">Film</button><button data-v="posts">Posts</button><button data-v="brand">Brand rules</button></div><button class="btn sm" id="stCopy" type="button">Copy</button></div></div><pre id="stBrief"></pre></div></div></div>`
    $('stIdea').value = S.idea; $('stName').value = S.name; $('stSym').value = S.sym
    $('stAsk').onsubmit = (e) => { e.preventDefault(); S.idea = $('stIdea').value.trim(); directions(); all(); check() }
    $('stDirs').onclick = (e) => { const b = e.target.closest('.st-dir'); if (b) { S.cur = +b.dataset.i; save(); one() } }
    for (const id of ['stShape', 'stMat', 'stMat2', 'stGr']) $(id).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.v === 'svg') return $('stSvg').click(); set({ [$(id).dataset.k]: b.dataset.v }) }
    $('stSvg').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const t = await f.text(); if (!(await (await lib()).svg(t))) throw 0; set({ shape: 'svg', svg: t }) } catch { err('That SVG has no filled shapes dzz can use. Export it as outlines and try again.') } }
    $('stL').oninput = (e) => set({ letter: e.target.value || letter() }); $('stF').onchange = (e) => set({ font: e.target.value })
    h.querySelectorAll('[data-c]').forEach((i) => (i.oninput = () => set({ [i.dataset.c]: i.value }))); h.querySelectorAll('[data-r]').forEach((i) => (i.oninput = () => set({ [i.dataset.r]: +i.value })))
    const cv = $('stBig'); let at = null; cv.onpointerdown = (e) => { at = [e.clientX, e.clientY, now().ry, now().rx]; cv.setPointerCapture(e.pointerId) }; cv.onpointermove = (e) => { if (at) set({ ry: at[2] + (e.clientX - at[0]) * .007, rx: Math.max(-1.2, Math.min(1.2, at[3] + (e.clientY - at[1]) * .006)) }) }; cv.onpointerup = cv.onpointercancel = () => (at = null)
    $('stName').oninput = (e) => { S.name = e.target.value; names(); later() }; $('stSym').oninput = (e) => { S.sym = e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase(); names(); later() }
    $('stNames').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S.name = b.dataset.n; S.sym = b.dataset.n.replace(/[^A-Za-z]/g, '').slice(0, 10).toUpperCase(); $('stName').value = S.name; $('stSym').value = S.sym; if (now().shape === 'letter' || now().shape === 'coin') set({ letter: letter() }); names(); later() }
    $('stBn').onchange = later; $('stTab').onclick = (e) => { const b = e.target.closest('button'); if (b) { S.tab = b.dataset.v; save(); brief() } }
    $('stCopy').onclick = async () => { await navigator.clipboard.writeText($('stBrief').textContent); window.dzzToast?.('Copied') }
    const file = (cv, n) => cv.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4e3) }, 'image/png'), nm = () => (S.name || S.theme || 'dzz').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    $('stPng').onclick = () => file($('stBig'), nm() + '-coin.png'); $('stBanD').onclick = async () => { await banner(); file($('stBan'), nm() + '-banner.png') }
    $('stUse').onclick = async () => { await chain; $('stBig').toBlob(async (b) => { location.hash = '#launch'; if (window.DzzLaunches?.new) { window.DzzLaunches.new(); await new Promise((r) => setTimeout(r, 60)) }   // a fresh draft: the one being edited is saved first
      const f = new File([b], nm() + '.png', { type: 'image/png' }), dt = new DataTransfer(); dt.items.add(f); const i = $('file'); i.files = dt.files; i.dispatchEvent(new Event('change')); for (const [id, v] of [['name', S.name], ['sym', S.sym]]) if (v) { $(id).value = v; $(id).dispatchEvent(new Event('input', { bubbles: true })) } window.dzzToast?.('Picture and name are in a new launch') }, 'image/png') }
    if (!S.dirs?.length) directions(); all(); meta(); check()
  }
  let raf = 0, busy = false, again = false, lt = 0
  function set(o) { const d = now(); if (o.shape && o.shape !== d.shape) { d.was ||= [d.shape, d.title, d.why]; [d.title, d.why] = o.shape === d.was[0] ? d.was.slice(1) : [o.shape === 'svg' ? 'Your own mark' : SHAPE[o.shape], 'Your own pick. Decide what it says about the project in one line, and use that line everywhere.'] } Object.assign(d, o); marks(); if (!raf) raf = requestAnimationFrame(stage); later() }
  async function stage() { raf = 0; if (busy) return (again = true); busy = true; await paint($('stBig'), now()); minis(); busy = false; if (again) { again = false; stage() } }
  const later = () => { clearTimeout(lt); lt = setTimeout(async () => { save(); brief(); const c = $('stDirs').children[S.cur]?.querySelector('canvas'); if (c) await paint(c, now()); await banner() }, 450) }
  const minis = () => document.querySelectorAll('#studioBox [data-s]').forEach((c) => { const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage($('stBig'), 0, 0, c.width, c.height) })
  const banner = () => { const on = $('stBn').checked && S.name; return paint($('stBan'), { ...now(), size: now().size * 1.12 }, on ? { name: S.name, shift: 3.4 } : {}) }
  function marks() { const d = now(); for (const [id, k] of [['stShape', 'shape'], ['stMat', 'mat'], ['stMat2', 'mat2'], ['stGr', 'ground']]) $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === d[k])); document.querySelectorAll('#studioBox [data-c]').forEach((i) => (i.value = d[i.dataset.c])); document.querySelectorAll('#studioBox [data-r]').forEach((i) => (i.value = d[i.dataset.r])); $('stLet').hidden = !/letter|coin/.test(d.shape); if (document.activeElement !== $('stL')) $('stL').value = d.letter; $('stF').value = d.font; $('stWhy').innerHTML = `<b>${esc(d.title)}.</b> ${esc(d.why)} <span class="mut">Drag the picture to turn it.</span>` }
  function one() { [...$('stDirs').children].forEach((b, i) => b.classList.toggle('on', i === S.cur)); marks(); stage(); names(); later() }
  async function all() { $('stDirs').innerHTML = S.dirs.map((d, i) => `<button type="button" class="st-dir${i === S.cur ? ' on' : ''}" data-i="${i}"><canvas width="360" height="360"></canvas><b>${esc(d.title)}</b>${esc(d.why)}</button>`).join(''); one(); for (const [i, b] of [...$('stDirs').children].entries()) await paint(b.querySelector('canvas'), S.dirs[i]) }

  // -------------------------------------------------------------- names: how many coins already carry the ticker
  const used = {}
  async function check() { names(); for (const n of S.names || []) { if (used[n] == null) try { const q = n.replace(/[^A-Za-z]/g, ''), a = await (await fetch('https://datapi.jup.ag/v1/assets/search?query=' + q, { signal: AbortSignal.timeout(8000) })).json(); used[n] = a.filter((x) => [x.symbol, x.name].some((v) => String(v).replace(/[^A-Za-z]/g, '').toLowerCase() === q.toLowerCase())).length } catch { used[n] = -1 } names() } }
  function names() { document.querySelectorAll('.stN').forEach((e) => (e.textContent = S.sym || 'TICKER')); document.querySelectorAll('.stT').forEach((e) => (e.textContent = S.name || 'Coin name')); $('stNames').innerHTML = [...(S.names || [])].sort((x, y) => (used[x] === 0 ? 0 : 1) - (used[y] === 0 ? 0 : 1)).map((n) => `<button type="button" data-n="${esc(n)}">${esc(n)}<span class="${used[n] === 0 ? 'free' : ''}">${used[n] == null ? 'checking' : used[n] < 0 ? 'not checked' : used[n] === 0 ? 'no coin has it' : used[n] >= 20 ? '20+ coins' : used[n] + (used[n] === 1 ? ' coin has it' : ' coins have it')}</span></button>`).join('') }

  // -------------------------------------------------------------- the meta: the latest coins to graduate, counted
  async function meta() {
    try {
      const a = (await (await fetch('https://datapi.jup.ag/v1/assets/gems', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ graduated: { timeframe: '24h' } }), signal: AbortSignal.timeout(12000) })).json()).graduated.assets, n = a.length; if (!n) throw 0
      const own = a.filter((x) => x.website && x.twitter && !/^https?:\/\/(www\.)?(x|twitter|tiktok|instagram|youtube)\.com/i.test(x.website)).length, m = a.filter((x) => (x.mcap || 0) >= 1000).length, re = a.filter((x) => x.audit?.iconReused).length
      const top = [...a].sort((x, y) => (y.mcap || 0) - (x.mcap || 0)).slice(0, 7), th = Object.entries(a.reduce((o, x) => { const k = x.symbol.toUpperCase(); o[k] = (o[k] || 0) + 1; return o }, {})).filter((x) => x[1] > 2).sort((x, y) => y[1] - x[1])[0]
      $('stMeta').innerHTML = `<span class="pics">${top.filter((x) => /^https:/.test(x.icon || '')).map((x) => `<img src="${esc(x.icon)}" title="${esc(x.name)}" alt="" loading="lazy">`).join('')}</span><span>Last <b>${n}</b> to graduate</span><span><b>${m}</b> still worth over $1,000</span><span><b>${own}</b> have X and their own site</span><span><b>${re}</b> reuse another coin’s picture</span>${th ? `<span><b>${th[1]}</b> of them are called ${esc(th[0])}</span>` : ''}`
    } catch { $('stMeta').textContent = 'Today’s coins could not be read. The rest of the studio works without them.' }
  }

  // -------------------------------------------------------------- briefs
  function brief() {
    const d = now(), n = S.name || '[name]', t = S.sym || '[ticker]', i = S.idea || '[one sentence on what it does]', look = `${SHAPE[d.shape]} in ${MAT[d.mat].toLowerCase()}${d.mat2 !== d.mat ? ' and ' + MAT[d.mat2].toLowerCase() : ''}, ${d.ground === 'flat' ? 'on a plain ground' : 'in front of ' + GR[d.ground].toLowerCase()}`
    const pal = `main ${d.c1}, second ${d.c2}, background ${d.g1}, background accent ${d.g2}`
    const B = {
      brand: `${n} ($${t})\n${i}\n\nThe idea: ${d.title}. ${d.why}\nThe mark: ${look}.\nColours: ${pal}.\nUse: 60% background colours, 30% main, 10% second. Second is only for the one thing people should press.\nHeadlines: ${d.font}, heavy. Everything else: a plain sans like Geist.\n\nKeep\n- one mark, one light, one background across the coin, the banner, the site and the posts\n- the mark readable at 20 px\n\nNever\n- a second mascot or icon set\n- stock props, coin piles, robots or glowing brains\n- words that promise a price`,
      site: `Build the website for ${n} ($${t}).\n\nWhat it is: ${i}\nThe visual idea: ${d.title}. ${d.why}\nMark: ${look} (picture attached). Colours: ${pal}. Headline font: ${d.font}.\n\n1. The first screen is the product itself, working. A visitor can do the main thing within ten seconds, without signing in. If it needs a wallet, show real data first and ask for the wallet at the moment it is needed.\n2. Say what it does in one sentence of plain words under eight words long. No slogans.\n3. Build the hero from the mark's own shape and material so the page could not belong to another project. Make it react to the pointer and to live data. Pause it when it is off screen.\n4. Every number on the page is read live or not shown. No sample users, no made-up volume. Mark anything unfinished as "not live yet".\n5. Show the full contract address with a copy button, the X link, and a docs page that explains how it works, what it costs and what can go wrong.\n6. Avoid: rows of three identical cards, purple gradients, tiny capital labels over every heading, fake terminal windows, emoji as icons.\n7. Check at 390 px and 1440 px wide, with keyboard only, and with motion turned off.\n\nStart with the first screen only and show it to me before building the rest.`,
      film: `Make a 20 to 30 second launch film for ${n} ($${t}).\n\nWhat it is: ${i}\nVisual idea: ${d.title}. ${d.why}\nThe object: ${look}. Colours: ${pal}.\n\n- Open on the object already moving. No logo intro and no end card.\n- 8 to 12 shots. Each one is a different place, angle or action, never a crop of the last.\n- Every shot shows one step of what the product does, acted out by the object itself.\n- One or two giant words per shot in ${d.font}. Read in order they make one sentence that explains the product.\n- Real 3D with physics where things touch. Sound effects land on the exact frame of each hit. No voiceover.\n- Full 1080p, 30 fps. Keep the coin's picture recognisable in the first second.\n\nFirst give me the shot list with the words per shot. Render one frame of each before you render the film.`,
      posts: `Write the X posts for ${n} ($${t}).\n\nWhat it is: ${i}\nPicture idea: ${d.title}.\n\nWrite 10 posts:\n1-2. Coming soon. One picture, one line, no contract.\n3. What it does, in one sentence, with a clip of it being used.\n4. How it works, three short steps.\n5. One limit or risk, said openly.\n6. Launch post: what it is, the site and the full contract address.\n7-10. One real thing that happened today, each with its link or transaction as proof.\n\nRules: under 280 characters each, counting a link as 23. Plain words. One claim per post and something that proves it. No price talk, no "revolutionary", no hashtags, no made-up numbers. If you need a fact I have not given you, ask me.`,
    }
    $('stBrief').textContent = B[S.tab] || B.site; $('stTab').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.tab))
  }
  const show = () => { if (location.hash.slice(1).split(/[&/]/)[0] === 'studio' && $('studioBox')) build() }
  addEventListener('hashchange', show); show()
})()
