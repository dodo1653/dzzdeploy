// One thread of the wallet address search (dzz-wallet.wasm, source forge/wasm). Unlike the coin address search, every key here
// comes from a normal 32-byte seed, so the wallet found imports into Phantom or anywhere else.
let w = null, gen = 0
const io = () => new Uint8Array(w.memory.buffer, w.io_ptr(), 4096), enc = new TextEncoder()
onmessage = async ({ data: m }) => {
  if (m.type === 'stop') { gen++; return }
  try {
    const g = ++gen
    if (!w) { const r = await fetch(m.wasm); if (!r.ok) throw new Error('the search engine did not load'); w = (await WebAssembly.instantiate(await r.arrayBuffer(), {})).instance.exports }
    if (g !== gen) return
    const b = io(); b.set(crypto.getRandomValues(new Uint8Array(64)), 0); b[64] = m.suffix.length; b[65] = m.prefix.length; b[66] = m.ci ? 1 : 0
    b.fill(0, 80, 112); b.set(enc.encode(m.suffix), 80); b.set(enc.encode(m.prefix), 96); w.wallet_init(); loop(g)
  } catch (e) { postMessage({ err: String(e.message || e) }) }
}
function loop(g) {
  if (g !== gen) return
  const t = performance.now(); let n = 0, hit = null
  while (performance.now() - t < 120) { n += 256; if (w.wallet_step(1) === 1) { const b = io(); hit = { pub: b.slice(128, 160), seed: b.slice(160, 192) }; b.fill(0, 160, 192); break } }
  postMessage({ n, sample: io().slice(192, 224), hit }); setTimeout(() => loop(g), 0)
}
