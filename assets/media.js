// dzz media: turn any picture or video someone picks into one the browser can show (user, 2026-12-21: "any image I want I
// should be able to upload it freely, and video").
//   DzzMedia.image(file)            -> a File the browser can draw: as is when it can already; iPhone HEIC / HEIF through
//                                      heic2any; TIFF through UTIF; anything else the browser decodes, re-saved as PNG
//   DzzMedia.video(file, say)        -> a File the browser can play: as is when it can already; otherwise (iPhone HEVC .mov,
//                                      MKV, AVI, WMV…) re-encoded to H.264 MP4 in this tab with ffmpeg (loaded only then)
//   DzzMedia.isVideo(file)
// Everything runs in the browser; nothing is uploaded anywhere.
;(() => {
  const loadScript = (src) => new Promise((ok, no) => { if ([...document.scripts].some((s) => s.src === src)) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('could not load ' + src.split('/').pop())); document.head.appendChild(s) })
  const VEXT = /\.(mp4|m4v|mov|qt|webm|mkv|avi|wmv|flv|3gp|3g2|mpe?g|ts|mts|m2ts|ogv)$/i
  const isVideo = (f) => /^video\//.test(f.type) || VEXT.test(f.name || '')
  const head = async (f, n = 16) => new Uint8Array(await f.slice(0, n).arrayBuffer())
  const named = (f, ext, type, blob) => new File([blob], (f.name || 'file').replace(/\.[^.]+$/, '') + '.' + ext, { type })

  // can the browser draw it as it is?
  const drawable = (blob) => new Promise((ok) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i.naturalWidth > 0) }; i.onerror = () => { URL.revokeObjectURL(u); ok(false) }; i.src = u })
  async function image(f) {
    const h = await head(f), tag = String.fromCharCode(...h.slice(4, 12))
    const heic = /heic|heif/i.test(f.type + f.name) || /ftyp(heic|heix|hevc|hevx|mif1|msf1|heim|heis)/.test(tag)
    const tiff = (h[0] === 0x49 && h[1] === 0x49 && h[2] === 0x2a) || (h[0] === 0x4d && h[1] === 0x4d && h[3] === 0x2a) || /tiff?/i.test(f.type + f.name)
    if (!heic && !tiff && (await drawable(f))) return f
    if (heic) {
      await loadScript('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js')
      let out = await window.heic2any({ blob: f, toType: 'image/jpeg', quality: 0.92 }); if (Array.isArray(out)) out = out[0]
      return named(f, 'jpg', 'image/jpeg', out)
    }
    if (tiff) {
      await loadScript('https://cdn.jsdelivr.net/npm/pako@1.0.11/dist/pako.min.js'); await loadScript('https://cdn.jsdelivr.net/npm/utif@3.1.0/UTIF.js')
      const buf = await f.arrayBuffer(), ifds = window.UTIF.decode(buf); window.UTIF.decodeImage(buf, ifds[0])
      const rgba = window.UTIF.toRGBA8(ifds[0]), c = document.createElement('canvas'); c.width = ifds[0].width; c.height = ifds[0].height
      c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer), c.width, c.height), 0, 0)
      return named(f, 'png', 'image/png', await new Promise((ok) => c.toBlob(ok, 'image/png')))
    }
    // a type the browser may still decode through createImageBitmap (BMP, ICO, AVIF…): re-save it as PNG
    try { const bm = await createImageBitmap(f), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0); return named(f, 'png', 'image/png', await new Promise((ok) => c.toBlob(ok, 'image/png'))) } catch {}
    throw new Error('that file is not a picture')
  }

  // can the browser play it as it is? (a frame decoded within a few seconds)
  const playable = (blob) => new Promise((ok) => {
    const u = URL.createObjectURL(blob), v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'
    v.style.cssText = 'position:fixed;left:-9999px;width:2px;height:2px;opacity:0'; document.body.appendChild(v)
    const done = (r) => { clearTimeout(t); v.remove(); URL.revokeObjectURL(u); ok(r) }
    const t = setTimeout(() => done(v.readyState >= 2 && v.videoWidth > 0), 7000)
    v.onloadeddata = () => done(v.videoWidth > 0); v.onerror = () => done(false)
    v.src = u; v.play().catch(() => {})
  })
  let ff = null
  async function ffmpeg(say) {
    if (ff) return ff
    say('Loading the video converter (first time only, about 30 MB)…')
    const B = 'https://unpkg.com/@ffmpeg/'
    await loadScript(B + 'ffmpeg@0.12.10/dist/umd/ffmpeg.js'); await loadScript(B + 'util@0.12.1/dist/umd/index.js')
    const { FFmpeg } = window.FFmpegWASM, { toBlobURL } = window.FFmpegUtil, f = new FFmpeg()
    await f.load({ coreURL: await toBlobURL(B + 'core@0.12.6/dist/esm/ffmpeg-core.js', 'text/javascript'), wasmURL: await toBlobURL(B + 'core@0.12.6/dist/esm/ffmpeg-core.wasm', 'application/wasm'), classWorkerURL: await toBlobURL(B + 'ffmpeg@0.12.10/dist/umd/814.ffmpeg.js', 'text/javascript') })
    return (ff = f)
  }
  async function video(f, say = () => {}) {
    if (await playable(f)) return f
    const F = await ffmpeg(say), ext = ((f.name || '').match(/\.([a-z0-9]+)$/i)?.[1] || 'mov').toLowerCase(), inName = 'in.' + ext
    const onP = ({ progress }) => say(`Converting your video so the browser can play it… ${Math.max(0, Math.min(99, Math.round((progress || 0) * 100)))}%`)
    F.on('progress', onP)
    try {
      say('Converting your video so the browser can play it…')
      await F.writeFile(inName, new Uint8Array(await f.arrayBuffer()))
      // the first 15 s (a PnL video is at most 15 s), at most 720 p, H.264 + AAC sound
      const code = await F.exec(['-i', inName, '-t', '15', '-vf', "scale=-2:'min(720,ih)'", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', 'out.mp4'])
      if (code !== 0) throw new Error('that video could not be converted')
      const data = await F.readFile('out.mp4')
      return named(f, 'mp4', 'video/mp4', new Blob([data.buffer], { type: 'video/mp4' }))
    } finally { F.off('progress', onP); try { await F.deleteFile(inName); await F.deleteFile('out.mp4') } catch {} }
  }
  window.DzzMedia = { image, video, isVideo }
})()
