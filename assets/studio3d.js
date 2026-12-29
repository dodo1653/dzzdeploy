// dzz Studio, the 3D side: one renderer draws every picture (big stage, small directions, 1000 px ticker, X banner).
// It runs in a sealed frame (studio.js starts it): three.js comes from jsDelivr, and in there it can read nothing dzz keeps in
// this browser. Drawings leave the frame as plain pictures, nothing else does.
// Nothing loops: a frame is drawn only when something changes, so an open page costs no battery.
const V = 'https://cdn.jsdelivr.net/npm/three@0.170.0/'
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/+esm'
const FONT = { Unbounded: 'unbounded@5/files/unbounded-latin-800-normal.woff', Syne: 'syne@5/files/syne-latin-800-normal.woff', Bricolage: 'bricolage-grotesque@5/files/bricolage-grotesque-latin-800-normal.woff' }
const fonts = {}, C = (c) => new T.Color(c), mix = (a, b, t) => C(a).lerp(C(b), t)
let r, cam, pm, envs = {}, TTF, SVGL
async function font(name) {
  if (fonts[name]) return fonts[name]
  const url = 'https://cdn.jsdelivr.net/npm/@fontsource/' + FONT[name]
  TTF ||= (await import(V + 'examples/jsm/loaders/TTFLoader.js/+esm')).TTFLoader
  const [{ Font }, buf] = await Promise.all([import(V + 'examples/jsm/loaders/FontLoader.js/+esm'), fetch(url).then((x) => x.arrayBuffer())])
  const f = new FontFace('st' + name, buf.slice(0)); await f.load().then(() => document.fonts.add(f)).catch(() => {})
  return (fonts[name] = new Font(new TTF().parse(buf)))
}
async function svgShapes(text) { SVGL ||= (await import(V + 'examples/jsm/loaders/SVGLoader.js/+esm')).SVGLoader; return new SVGL().parse(text).paths.flatMap((p) => SVGL.createShapes(p)) }
function init() {
  if (r) return
  r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power' }); r.setPixelRatio(1)
  r.toneMapping = T.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap
  cam = new T.PerspectiveCamera(26, 1, .1, 100); pm = new T.PMREMGenerator(r)
}
// the room the object reflects: dark, with softboxes, tinted by the ground
function env(a, b) {
  const k = a + b; if (envs[k]) return envs[k]
  const s = new T.Scene(); s.background = mix(a, '#000000', .3)
  const box = (x, y, z, w, h, c, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: C(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m) }
  box(0, 7, 2, 7, 3, '#ffffff', 9); box(-7, 1, 3, 1.4, 7, '#ffffff', 7); box(7, 0, 2, 2.4, 6, b, 5); box(3, -6, 3, 8, 2, a, 2.4); box(-2, 3, -7, 9, 1, '#ffffff', 3); box(1.5, 2, 8, 1, 3, '#ffffff', 4); box(-4, -2, 7, 3, 5, b, 1.6); box(5, 4, -5, 5, 5, a, 3)
  return (envs[k] = pm.fromScene(s, .02).texture)
}
function material(kind, c) {
  const P = (o) => new T.MeshPhysicalMaterial(o)
  if (kind === 'chrome') return P({ color: mix(c, '#ffffff', .72), metalness: 1, roughness: .07, envMapIntensity: 1.25 })
  if (kind === 'metal') return P({ color: C(c), metalness: 1, roughness: .2, envMapIntensity: 1.5 })
  if (kind === 'glass') return P({ color: mix(c, '#ffffff', .6), transmission: .86, thickness: .5, ior: 1.32, roughness: .04, attenuationColor: C(c), attenuationDistance: 2.4, dispersion: 3, clearcoat: 1, envMapIntensity: 1.7, specularIntensity: 1, emissive: C(c), emissiveIntensity: .1, iridescence: .35, iridescenceIOR: 1.3 })
  if (kind === 'jelly') return P({ color: mix(c, '#ffffff', .15), transmission: .72, thickness: 1.6, ior: 1.34, roughness: .2, attenuationColor: C(c), attenuationDistance: .9, clearcoat: 1, clearcoatRoughness: .05 })
  if (kind === 'clay') return P({ color: C(c), roughness: .82, sheen: .6, sheenColor: mix(c, '#ffffff', .5) })
  if (kind === 'neon') {
    const m = P({ color: '#07070a', roughness: .22, metalness: .3, clearcoat: 1, envMapIntensity: .5 }); m.onBeforeCompile = (s) => {
      s.uniforms.rim = { value: C(c) }; s.fragmentShader = 'uniform vec3 rim;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'float fr = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.7); totalEmissiveRadiance += rim * fr * 5.;')
    }; return m
  }
  return P({ color: C(c), roughness: .2, clearcoat: 1, clearcoatRoughness: .04 })   // gloss
}
const EX = (d = .5, b = .1) => ({ depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b * .4, bevelSegments: 10, curveSegments: 28 })
const rrect = (w, h, q) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + q, y); s.lineTo(x + w - q, y); s.quadraticCurveTo(x + w, y, x + w, y + q); s.lineTo(x + w, y + h - q); s.quadraticCurveTo(x + w, y + h, x + w - q, y + h); s.lineTo(x + q, y + h); s.quadraticCurveTo(x, y + h, x, y + h - q); s.lineTo(x, y + q); s.quadraticCurveTo(x, y, x + q, y); return s }
// every shape gives [geometry, slot, position?, rotation?]; slot 1 takes the second colour
const SHAPES = {
  letter: (s) => { const f = fonts[s.font] || Object.values(fonts)[0], t = (s.letter || 'D').slice(0, 2); return f.generateShapes(t, 2.6).map((x) => [new T.ExtrudeGeometry(x, EX(.62, .13)), 0]) },
  rings: () => [[new T.TorusGeometry(1, .27, 48, 120), 0, [-.62, 0, 0], [.35, .5, 0]], [new T.TorusGeometry(1, .27, 48, 120), 1, [.62, 0, 0], [-.35, -.55, 0]]],
  orbit: () => [[new T.SphereGeometry(1, 96, 64), 0], [new T.TorusGeometry(1.62, .085, 32, 160), 1, [0, 0, 0], [1.25, .32, 0]], [new T.SphereGeometry(.2, 48, 32), 1, [1.5, .52, .32]]],
  pill: () => { const h = (a) => { const g = new T.LatheGeometry([...Array(33)].map((_, i) => { const t = i / 32 * Math.PI / 2; return new T.Vector2(Math.max(.0001, Math.sin(t) * .82), Math.cos(t) * .82 + .82) }).concat([new T.Vector2(.82, .02)]), 80); return [g, a, [0, 0, 0], [a ? Math.PI : 0, 0, 0]] }; return [h(0), h(1)].map((x) => (x[4] = [0, 0, -.7], x)) },
  stack: () => [0, 1, 2, 3].map((i) => [new T.ExtrudeGeometry(rrect(2 - i * .12, 2 - i * .12, .5), EX(.16, .09)), i % 2, [0, -.95 + i * .6, 0], [-Math.PI / 2, 0, i * .22]]),
  steps: () => [0, 1, 2, 3].map((i) => { const h = .7 + i * .62; return [new T.ExtrudeGeometry(rrect(.52, h, .2), EX(.42, .07)), i === 3 ? 1 : 0, [-1.05 + i * .7, h / 2 - 1.25, 0]] }),
  bloom: () => [...Array(8)].map((_, i) => { const a = i * Math.PI / 4; return [new T.CapsuleGeometry(.27, .72, 20, 40), i % 2, [Math.cos(a) * .92, Math.sin(a) * .92, 0], [0, 0, a - Math.PI / 2]] }).concat([[new T.SphereGeometry(.34, 48, 32), 1]]),
  knot: () => [[new T.TorusKnotGeometry(.92, .3, 260, 40, 2, 3), 0]],
  blocks: () => { const o = []; for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) if (!((x === 2 && y === 2) || (x === 2 && z === 2 && y === 1) || (y === 2 && z === 2 && x === 1))) o.push([new T.ExtrudeGeometry(rrect(.62, .62, .12), EX(.5, .06)), (x + y * 2 + z) % 5 === 0 ? 1 : 0, [(x - 1) * .76, (y - 1) * .76, (z - 1) * .76 - .25]]); return o },
  chevron: () => [0, 1, 2].map((i) => { const s = new T.Shape(); [[-1.1, -.5], [0, .5], [1.1, -.5], [1.1, 0], [0, 1], [-1.1, 0]].forEach((p, j) => (j ? s.lineTo(...p) : s.moveTo(...p))); return [new T.ExtrudeGeometry(s, EX(.4, .1)), i === 2 ? 1 : 0, [0, -1.1 + i * .78, i * .16]] }),
  arches: () => [1.5, 1.05, .6].map((q, i) => { const w = .26, s = new T.Shape(); s.moveTo(-q, -1.3); s.lineTo(-q, 0); s.absarc(0, 0, q, Math.PI, 0, true); s.lineTo(q, -1.3); s.lineTo(q - w, -1.3); s.lineTo(q - w, 0); s.absarc(0, 0, q - w, 0, Math.PI, false); s.lineTo(-q + w, -1.3); s.closePath(); return [new T.ExtrudeGeometry(s, EX(.5, .07)), i % 2, [0, 0, -i * .3]] }),
  spark: () => { const s = new T.Shape(), n = 1.6; s.moveTo(0, n); for (const [x, y] of [[n, 0], [0, -n], [-n, 0], [0, n]]) s.quadraticCurveTo(0, 0, x, y); const e = EX(.24, .2); return [[new T.ExtrudeGeometry(s, e), 0], [new T.SphereGeometry(.26, 48, 32), 1, [1.05, 1.05, .15]]] },
  drop: () => { const p = [...Array(60)].map((_, i) => { const t = i / 59 * Math.PI; return new T.Vector2(Math.max(.0001, 1.05 * Math.sin(t) * Math.pow(Math.sin(t / 2), 1.5)), 1.5 * Math.cos(t)) }); return [[new T.LatheGeometry(p, 96), 0]] },
  key: () => [[new T.TorusGeometry(.72, .24, 40, 100), 0, [0, .85, 0]], [new T.CapsuleGeometry(.19, 1.5, 16, 40), 1, [0, -.7, 0]], [new T.CapsuleGeometry(.16, .34, 16, 40), 1, [.34, -1.32, 0], [0, 0, Math.PI / 2]], [new T.CapsuleGeometry(.16, .22, 16, 40), 1, [.3, -.86, 0], [0, 0, Math.PI / 2]]],
  coin: (s) => { const f = fonts[s.font] || Object.values(fonts)[0], g = new T.TextureLoader && f.generateShapes((s.letter || 'D').slice(0, 1), 1.25), o = [[new T.CylinderGeometry(1.45, 1.45, .3, 128), 0, [0, 0, 0], [Math.PI / 2, 0, 0]], [new T.TorusGeometry(1.42, .13, 32, 160), 0, [0, 0, .12]]]; const b = new T.Box3(), geos = g.map((x) => { const q = new T.ExtrudeGeometry(x, EX(.12, .04)); q.computeBoundingBox(); b.union(q.boundingBox); return q }), m = b.getCenter(new T.Vector3()); geos.forEach((q) => o.push([q, 1, [-m.x, -m.y, .15]])); return o },
  svg: (s) => (s.svg || []).map((x) => { const g = new T.ExtrudeGeometry(x, { ...EX(1, 1), depth: s.svgSize * .16, bevelThickness: s.svgSize * .02, bevelSize: s.svgSize * .015, bevelOffset: 0 }); g.rotateX(Math.PI); return [g, 0] }),
}
const shapes = Object.keys(SHAPES)
function object(s) {
  const g = new T.Group(), mats = [material(s.mat, s.c1), material(s.mat2 || s.mat, s.c2)]
  for (const [geo, slot, p, q, q2] of (SHAPES[s.shape] || SHAPES.letter)(s)) { const m = new T.Mesh(geo, mats[slot]); if (s.shape === 'svg') m.material.side = T.DoubleSide; if (q) m.rotation.set(...q); if (p) m.position.set(...p); m.castShadow = m.receiveShadow = true; if (q2) { const w = new T.Group(); w.rotation.set(...q2); w.add(m); g.add(w) } else g.add(m) }
  const b = new T.Box3().setFromObject(g), c = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3()), k = 3 / Math.max(z.x, z.y, Math.hypot(z.x, z.z) * .92, .01), o = new T.Group(); g.position.copy(c).multiplyScalar(-1); const h = new T.Group(); h.add(g); h.scale.setScalar(k); o.add(h); return o
}
const rnd = (n) => { let a = n >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const wave = (geo, f) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, f(p.getX(i), p.getY(i))); geo.computeVertexNormals(); return geo }
const GROUNDS = {
  flat: () => {},
  sun: (sc, s) => { const m = new T.Mesh(new T.CircleGeometry(3.05, 160), new T.MeshBasicMaterial({ color: C(s.g2), toneMapped: false })); m.position.z = -5; sc.add(m) },
  dunes: (sc, s) => { for (let i = 0; i < 3; i++) { const m = new T.Mesh(wave(new T.PlaneGeometry(46, 12, 240, 80), (x, y) => { const v = Math.sin(x * .32 + i * 2.1 + y * .16) + .45 * Math.sin(x * .71 - y * .3 + i); return (v > 0 ? v * v * .75 : v * .5) + .018 * Math.sin((y * 2 + v) * 13) }), new T.MeshStandardMaterial({ color: mix(s.g2, s.g1, i * .2), roughness: .95, envMapIntensity: .35 })); m.rotation.x = -Math.PI / 2 + .1; m.position.set(0, -2.5 + i * .5, -4 - i * 6); m.receiveShadow = true; sc.add(m) } },
  water: (sc, s) => { const m = new T.Mesh(wave(new T.PlaneGeometry(60, 40, 300, 240), (x, y) => .05 * Math.sin(x * .35 + y * 2.6) + .03 * Math.sin(-x * .6 + y * 4.1) + .012 * Math.sin(x * 1.1 + y * 7.3)), new T.MeshPhysicalMaterial({ color: C(s.g2), metalness: .85, roughness: .12, envMapIntensity: 1.1 })); m.rotation.x = -Math.PI / 2; m.position.set(0, -1.75, -12); m.receiveShadow = true; sc.add(m) },
  pleats: (sc, s) => { const g = new T.CylinderGeometry(.5, .5, 16, 24, 1, true), m = new T.InstancedMesh(g, new T.MeshPhysicalMaterial({ color: C(s.g1), roughness: .55, sheen: 1, sheenColor: C(s.g2), envMapIntensity: .7 }), 44), M = new T.Matrix4(); for (let i = 0; i < 44; i++) { M.makeRotationZ(.16); M.setPosition((i - 22) * .82, 0, -4 + Math.sin(i * .7) * .5); m.setMatrixAt(i, M) } m.receiveShadow = true; sc.add(m) },
  rods: (sc, s) => { const n = 46, h = 22, q = rnd(7), m = new T.InstancedMesh(new T.CylinderGeometry(.17, .17, 3, 24), new T.MeshPhysicalMaterial({ roughness: .35, clearcoat: .6 }), n * h), M = new T.Matrix4(), R = new T.Matrix4().makeRotationX(Math.PI / 2); let i = 0; for (let x = 0; x < n; x++) for (let y = 0; y < h; y++) { const X = (x - n / 2) * .38 + (y % 2) * .19, Y = (y - h / 2) * .33, d = Math.hypot(X, Y * 1.1), z = -5.2 + Math.sin(d * 1.25) * .55 + q() * .12; M.copy(R); M.setPosition(X, Y, z); m.setMatrixAt(i, M); m.setColorAt(i++, mix(s.g1, s.g2, Math.max(0, Math.sin(d * 1.25)) * .8)) } m.receiveShadow = true; sc.add(m) },
  code: (sc, s, w) => { const c = document.createElement('canvas'), q = rnd(11); c.width = 2048; c.height = 2048 / (w > 1.5 ? 3 : 1); const x = c.getContext('2d'); x.fillStyle = s.g1; x.fillRect(0, 0, c.width, c.height); x.font = '500 30px monospace'; x.fillStyle = s.g2; for (let j = 0; j < c.height / 38; j++) for (let i = 0; i < 92; i++) { const e = Math.abs(j * 38 / c.height - .5) * 2; if (q() < .42 + e * .5) { x.globalAlpha = .12 + e * .6 * q(); x.fillText('01<>/=+*#:.'[q() * 11 | 0], i * 23, j * 38) } } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; sc.background = t },
}
const grounds = Object.keys(GROUNDS)
const kill = (sc) => sc.traverse((o) => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()) })
// draws one picture into a 2D canvas. opt.shift moves the object sideways (the banner leaves room for the name)
async function draw(cv, s, opt = {}) {
  init(); if (s.shape === 'letter' || s.shape === 'coin' || opt.name) await font(s.font || 'Unbounded')
  const w = cv.width, h = cv.height, ss = Math.min(2, 2048 / Math.max(w, h)), sc = new T.Scene(), asp = w / h
  sc.background = C(s.g1); sc.environment = env(s.g1, s.c2); GROUNDS[s.ground]?.(sc, s, asp)
  const o = object(s); o.scale.setScalar(s.size || 1); o.rotation.set(s.rx ?? .12, s.ry ?? -.35, s.rz ?? 0); o.position.x = opt.shift || 0; sc.add(o)
  const key = new T.DirectionalLight('#ffffff', 2.6); key.position.set(-4, 6, 6); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 30 }); key.shadow.radius = 8; key.shadow.bias = -.0006; sc.add(key)
  const side = new T.DirectionalLight(C(s.c2), 1.6); side.position.set(6, 1, 2); sc.add(side)
  cam.aspect = asp; cam.position.set(0, .15, 9.4); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix()
  r.toneMappingExposure = s.light ?? 1; r.setSize(Math.round(w * ss), Math.round(h * ss), false); r.render(sc, cam)
  const x = cv.getContext('2d'); x.save(); x.imageSmoothingQuality = 'high'; x.drawImage(r.domElement, 0, 0, w, h)
  if (s.mat === 'neon' || s.mat2 === 'neon') { const Y = (c) => { const q = C(c); return .3 * q.r + .59 * q.g + .11 * q.b }, dim = Math.max(0, 1 - 3 * Math.max(Y(s.g1), s.ground === 'code' ? 0 : Y(s.g2) * .8)); x.globalCompositeOperation = 'lighter'; for (const [b, a] of [[.012, .55 * dim], [.045, .5 * dim]]) { x.filter = `blur(${Math.round(Math.min(w, h) * b)}px) brightness(.8) contrast(1.6)`; x.globalAlpha = a; x.drawImage(r.domElement, 0, 0, w, h) } }
  x.restore()
  if (opt.name) { x.save(); const L = mix(s.g1, s.g1, 0).getHSL({}).l; x.fillStyle = L > .6 && s.ground !== 'code' ? '#0b0b0d' : '#ffffff'; let f = h * .3; const F = () => (x.font = `800 ${f}px st${s.font || 'Unbounded'}, sans-serif`); F(); while (x.measureText(opt.name).width > w * .5 && f > 20) { f -= 4; F() } x.textBaseline = 'middle'; x.fillText(opt.name, w * .07, h * .5); x.restore() }
  kill(sc)
}
const svgs = new Map()
async function svg(t) { if (!svgs.has(t)) { const sh = await svgShapes(t), p = sh.flatMap((x) => x.getPoints()), xs = p.map((q) => q.x), ys = p.map((q) => q.y); svgs.set(t, { n: sh.length, sh, size: sh.length ? Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : 0 }) } return svgs.get(t) }
let turn = Promise.resolve()
addEventListener('message', (e) => { if (e.source !== parent) return; const { id, op, text, w, h, s, opt } = e.data || {}; turn = turn.then(async () => {
  try {
    if (op === 'svg') { const v = await svg(text); return parent.postMessage({ id, n: v.n }, '*') }
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const v = s.shape === 'svg' && s.svg ? await svg(s.svg) : null
    await draw(cv, v ? { ...s, svg: v.sh, svgSize: v.size } : s, opt); const bmp = await createImageBitmap(cv); parent.postMessage({ id, bmp }, '*', [bmp])
  } catch (x) { parent.postMessage({ id, err: String(x?.message || x) }, '*') }
}) })
parent.postMessage({ id: 'ready' }, '*')
