// A recording straight out of the browser has no true length in it: Chrome and Edge write MP4 in live pieces (total 0, each track's
// length in the wrong unit), so players show hours. This lays the same pictures and sound out as an ordinary MP4, nothing re-encoded.
// WebM (Firefox) gets its missing length written in.   import { fix } from '/assets/videofix.js'; await fix(blob, seconds)
const txt = (d, o) => String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3])
const u32 = (d, o) => ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0, u64 = (d, o) => u32(d, o) * 2 ** 32 + u32(d, o + 4)
function kids(d, a, b) { const r = []; while (a + 8 <= b) { let s = u32(d, a), h = 8; if (s === 1) { s = u64(d, a + 8); h = 16 } if (!s) s = b - a; if (s < h || a + s > b) break; r.push({ t: txt(d, a + 4), a, b: a + s, i: a + h }); a += s } return r }
const join = (...p) => { p = p.flat(); const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length } return o }
const n32 = (...v) => { const o = new Uint8Array(v.length * 4), w = new DataView(o.buffer); v.forEach((x, i) => w.setUint32(i * 4, x >>> 0)); return o }
const box = (t, ...p) => { const b = join(...p); return join(n32(b.length + 8), new TextEncoder().encode(t), b) }
const runs = (l) => { const r = []; for (const v of l) { const e = r[r.length - 2]; if (r.length && r[r.length - 1] === v) r[r.length - 2] = e + 1; else r.push(1, v) } return r }

export function mp4(d) {
  const top = kids(d, 0, d.length), moov = top.find((x) => x.t === 'moov'), at = (p, ...path) => path.reduce((x, t) => x && kids(d, x.i, x.b).find((y) => y.t === t), p), trex = {}
  if (!moov || !top.some((x) => x.t === 'moof')) return null
  for (const x of kids(d, at(moov, 'mvex')?.i || 0, at(moov, 'mvex')?.b || 0)) if (x.t === 'trex') trex[u32(d, x.i + 4)] = { dur: u32(d, x.i + 12), size: u32(d, x.i + 16), fl: u32(d, x.i + 20) }
  const tracks = kids(d, moov.i, moov.b).filter((x) => x.t === 'trak').map((k) => {
    const th = at(k, 'tkhd'), mh = at(k, 'mdia', 'mdhd'), v1 = d[mh.i] === 1
    return { k, id: u32(d, th.i + (d[th.i] === 1 ? 20 : 12)), scale: u32(d, mh.i + (v1 ? 20 : 12)), lang: d.slice(mh.i + (v1 ? 32 : 20), mh.i + (v1 ? 36 : 24)), tail: d.slice(th.b - 60, th.b), video: txt(d, at(k, 'mdia', 'hdlr').i + 8) === 'vide', s: [], chunks: [] }
  })
  for (const mf of top.filter((x) => x.t === 'moof')) for (const tf of kids(d, mf.i, mf.b).filter((x) => x.t === 'traf')) {
    const h = at(tf, 'tfhd'), fl = u32(d, h.i) & 0xffffff, t = tracks.find((x) => x.id === u32(d, h.i + 4)), D = { ...(trex[t?.id] || { dur: 0, size: 0, fl: 0 }) }; if (!t) continue
    let p = h.i + 8, base = mf.a; if (fl & 1) { base = u64(d, p); p += 8 } if (fl & 2) p += 4; if (fl & 8) { D.dur = u32(d, p); p += 4 } if (fl & 16) { D.size = u32(d, p); p += 4 } if (fl & 32) D.fl = u32(d, p)
    const td = at(tf, 'tfdt'), T = td && (d[td.i] === 1 ? u64(d, td.i + 4) : u32(d, td.i + 4)); let dts = T ?? (t.s.length ? t.s.at(-1).at + t.s.at(-1).dur : 0), off = base
    if (t.s.length) { const l = t.s.at(-1); l.dur = Math.max(1, dts - l.at) }   // the last frame of a piece lasts until the next piece starts
    for (const r of kids(d, tf.i, tf.b).filter((x) => x.t === 'trun')) {
      const f = u32(d, r.i) & 0xffffff, n = u32(d, r.i + 4); let q = r.i + 8, first; if (f & 1) { off = base + (u32(d, q) | 0); q += 4 } if (f & 4) { first = u32(d, q); q += 4 }
      const c = { from: off, n: 0, dts, scale: t.scale }; t.chunks.push(c)
      for (let i = 0; i < n; i++) { const s = { at: dts, dur: D.dur, size: D.size, fl: i === 0 && first !== undefined ? first : D.fl, cto: 0 }; if (f & 0x100) { s.dur = u32(d, q); q += 4 } if (f & 0x200) { s.size = u32(d, q); q += 4 } if (f & 0x400) { s.fl = u32(d, q); q += 4 } if (f & 0x800) { s.cto = u32(d, q) | 0; q += 4 } t.s.push(s); dts += s.dur; off += s.size; c.n++ }
      c.to = off; if (c.to > d.length) return null
    }
  }
  const live = tracks.filter((t) => t.s.length); if (!live.length) return null
  const zero = Math.min(...live.map((t) => t.s[0].at / t.scale)), all = live.flatMap((t) => t.chunks).sort((a, b) => a.dts / a.scale - b.dts / b.scale), MS = 1000
  for (const t of live) { t.len = t.s.reduce((n, s) => n + s.dur, 0); t.wait = Math.round((t.s[0].at / t.scale - zero) * MS); t.ms = Math.round(t.len / t.scale * MS) }
  const total = Math.max(...live.map((t) => t.ms + t.wait))
  const trak = (t, start) => {
    const minf = at(t.k, 'mdia', 'minf'), raw = (x) => d.slice(x.a, x.b), key = t.s.map((s, i) => (s.fl & 0x10000 ? 0 : i + 1)).filter(Boolean), cto = t.s.some((s) => s.cto), stsc = []
    t.chunks.forEach((c, i) => { if (!stsc.length || stsc.at(-2) !== c.n) stsc.push(i + 1, c.n, 1) })
    const tt = runs(t.s.map((s) => s.dur)), ct = cto ? runs(t.s.map((s) => s.cto)) : []
    const stbl = box('stbl', raw(at(minf, 'stbl', 'stsd')), box('stts', n32(0, tt.length / 2, ...tt)), cto ? box('ctts', n32(0x1000000, ct.length / 2, ...ct)) : [], t.video ? box('stss', n32(0, key.length, ...key)) : [], box('stsc', n32(0, stsc.length / 3, ...stsc)), box('stsz', n32(0, 0, t.s.length, ...t.s.map((s) => s.size))), box('stco', n32(0, t.chunks.length, ...t.chunks.map((c) => start + c.out))))
    return box('trak', box('tkhd', n32(3, 0, 0, t.id, 0, t.ms + t.wait), t.tail), t.wait > 1 ? box('edts', box('elst', n32(0, 2, t.wait, 0xffffffff, 0x10000, t.ms, 0, 0x10000))) : [],
      box('mdia', box('mdhd', n32(0, 0, 0, t.scale, t.len), t.lang), raw(at(t.k, 'mdia', 'hdlr')), box('minf', kids(d, minf.i, minf.b).filter((x) => x.t !== 'stbl').map(raw), stbl)))
  }
  let o = 0; for (const c of all) { c.out = o; o += c.to - c.from }
  const head = (start) => box('moov', box('mvhd', n32(0, 0, 0, MS, total, 0x10000, 0x1000000, 0, 0, 0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000, 0, 0, 0, 0, 0, 0, Math.max(...live.map((t) => t.id)) + 1)), live.map((t) => trak(t, start)))
  const ftyp = box('ftyp', new TextEncoder().encode('isom'), n32(0x200), new TextEncoder().encode('isomiso2avc1mp41')), start = ftyp.length + head(0).length + 8
  return join(ftyp, head(start), n32(o + 8), new TextEncoder().encode('mdat'), all.map((c) => d.subarray(c.from, c.to)))
}

export function webm(d, secs) {
  let a = -1; for (let i = 0; i < Math.min(d.length, 4096); i++) if (u32(d, i) === 0x1549a966) { a = i; break } if (a < 0) return null
  const vint = (o) => { let n = 1, m = 128; while (n < 9 && !(d[o] & m)) { n++; m >>= 1 } let v = d[o] & (m - 1); for (let i = 1; i < n; i++) v = v * 256 + d[o + i]; return [v, n] }
  const [size, n] = vint(a + 4), from = a + 4 + n, keep = []; let scale = 1e6, o = from
  while (o < from + size) { const il = vint(o)[1], [sz, sn] = vint(o + il), id = d.slice(o, o + il), e = o + il + sn + sz; if (id.length === 3 && id[0] === 0x2a && id[1] === 0xd7 && id[2] === 0xb1) scale = d.slice(o + il + sn, e).reduce((x, y) => x * 256 + y, 0); if (!(id.length === 2 && id[0] === 0x44 && id[1] === 0x89)) keep.push(d.slice(o, e)); o = e }
  const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]); new DataView(dur.buffer).setFloat64(3, secs * 1e9 / scale)
  const body = join(keep, dur), len = new Uint8Array(8); new DataView(len.buffer).setUint32(4, body.length); len[0] = 1
  return join(d.slice(0, a + 4), len, body, d.subarray(from + size))
}

export async function fix(blob, secs) {
  try { const d = new Uint8Array(await blob.arrayBuffer()), out = blob.type.includes('mp4') ? mp4(d) : webm(d, secs); return out ? new Blob([out], { type: blob.type }) : blob } catch (e) { console.error('[dzz pnl] video length', e); return blob }
}

// A GIF needs no recording: every frame is drawn, encoded and laid out in order, at an exact pace. draw(i) paints frame i on the canvas.
export async function build(cv, { fps = 30, secs, draw, say }) {
  const cfg = { width: cv.width & ~1, height: cv.height & ~1, bitrate: 12e6, framerate: fps, avc: { format: 'avc' } }; let codec
  if (!window.VideoEncoder) return null
  for (const c of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) if ((await VideoEncoder.isConfigSupported({ ...cfg, codec: c }).catch(() => null))?.supported) { codec = c; break }
  if (!codec) return null
  const out = [], n = Math.round(secs * fps), F = 1000; let avcc, bad
  const enc = new VideoEncoder({ output: (c, m) => { if (m?.decoderConfig?.description) { const x = m.decoderConfig.description; avcc = new Uint8Array(x.buffer ? x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) : x.slice(0)) } const b = new Uint8Array(c.byteLength); c.copyTo(b); out.push({ b, key: c.type === 'key', t: Math.round(c.timestamp * fps / 1e6) }) }, error: (e) => (bad = e) })
  enc.configure({ ...cfg, codec })
  for (let i = 0; i < n && !bad; i++) {
    draw(i); const f = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(f, { keyFrame: i % (fps * 2) === 0 }); f.close()
    say?.(i / n); do await new Promise((r) => setTimeout(r)); while (enc.encodeQueueSize > 4 && !bad)
  }
  if (!bad) await enc.flush().catch((e) => (bad = e)); if (enc.state !== 'closed') enc.close()
  if (bad || !avcc || out.length !== n) throw bad || new Error('frames missing')
  const W = cfg.width, H = cfg.height, E = (s) => new TextEncoder().encode(s), n16 = (...v) => join(v.map((x) => new Uint8Array([x >> 8 & 255, x & 255]))), MS = 1000, ms = Math.round(n / fps * MS), M = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]
  const back = Math.max(0, ...out.map((s, i) => i - s.t)), cto = runs(out.map((s, i) => (s.t - i + back) * F)), key = out.map((s, i) => (s.key ? i + 1 : 0)).filter(Boolean)   // shown order differs from stored order only if the encoder reorders
  const head = (start) => box('moov', box('mvhd', n32(0, 0, 0, MS, ms, 0x10000, 0x1000000, 0, 0, ...M, 0, 0, 0, 0, 0, 0, 2)), box('trak', box('tkhd', n32(3, 0, 0, 1, 0, ms, 0, 0, 0, 0, ...M, W * 65536, H * 65536)), back ? box('edts', box('elst', n32(0, 1, ms, back * F, 0x10000))) : [],
    box('mdia', box('mdhd', n32(0, 0, 0, fps * F, n * F), n16(0x55c4, 0)), box('hdlr', n32(0, 0), E('vide'), n32(0, 0, 0), E('dzz\0')), box('minf', box('vmhd', n32(1, 0, 0)), box('dinf', box('dref', n32(0, 1), box('url ', n32(1)))),
      box('stbl', box('stsd', n32(0, 1), box('avc1', n32(0), n16(0, 1), n32(0, 0, 0, 0), n16(W, H), n32(0x480000, 0x480000, 0), n16(1), new Uint8Array(32), n16(24, 0xffff), box('avcC', avcc))), box('stts', n32(0, 1, n, F)), back ? box('ctts', n32(0, cto.length / 2, ...cto)) : [], box('stss', n32(0, key.length, ...key)), box('stsc', n32(0, 1, 1, n, 1)), box('stsz', n32(0, 0, n, ...out.map((s) => s.b.length))), box('stco', n32(0, 1, start)))))))
  const ftyp = box('ftyp', E('isom'), n32(0x200), E('isomiso2avc1mp41')), start = ftyp.length + head(0).length + 8
  return new Blob([ftyp, head(start), n32(out.reduce((q, s) => q + s.b.length, 8)), E('mdat'), ...out.map((s) => s.b)], { type: 'video/mp4' })
}
