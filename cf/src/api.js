// dzz's API on Cloudflare Pages (2026-12-27: Vercel switched the account's deployments off). The handlers in /api are the same
// files Vercel ran; this gives them the request / response shape they expect. tools/cf-deploy.mjs bundles it to functions/api/[[path]].js
import { als, answer } from '../../api/_batch.js'
const load = { caimg: () => import('../../api/caimg.js'), etchy: () => import('../../api/etchy.js'), fees: () => import('../../api/fees.js'), h: () => import('../../api/h.js'), keys: () => import('../../api/keys.js'), launched: () => import('../../api/launched.js'), leaderboard: () => import('../../api/leaderboard.js'), mine: () => import('../../api/mine.js'), nfts: () => import('../../api/nfts.js'), r: () => import('../../api/r.js'), relay: () => import('../../api/relay.js') }
const HOME = 'https://dzzx.pages.dev', VARS = ['STORE_KEY', 'FACTORY_KEY', 'RELAYER_KEY', 'HELIUS_KEY', 'FEES_READS', 'FEES_BG']
const no = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

async function run(ctx, name, rest) {
  const { request, env } = ctx, u = new URL(request.url); for (const k of VARS) if (env[k]) process.env[k] = env[k]
  if (env.HELIUS_KEY) process.env.RPC_URL = env.RPC_URL || 'https://mainnet.helius-rpc.com/?api-key=' + env.HELIUS_KEY
  globalThis[Symbol.for('@vercel/request-context')] = { get: () => ({ waitUntil: (p) => ctx.waitUntil(p) }) }
  if (name === 'h') u.searchParams.set('p', rest || u.searchParams.get('p') || '')
  const buf = ['GET', 'HEAD'].includes(request.method) ? Buffer.alloc(0) : Buffer.from(await request.arrayBuffer()), headers = Object.fromEntries(request.headers), query = Object.fromEntries(u.searchParams), ip = request.headers.get('cf-connecting-ip')
  if (buf.length > 4.5e6) return no(413, 'too large'); if (ip) headers['x-forwarded-for'] = ip
  let body; if (buf.length) { const t = headers['content-type'] || ''; body = /json/.test(t) ? null : /octet|image/.test(t) ? buf : buf.toString(); if (body === null) try { body = JSON.parse(buf.toString()) } catch { if (name !== 'h') return no(400, 'bad json') } }
  const req = { method: request.method, url: '/api/' + name + u.search, headers, query, body, on(e, f) { if (e === 'data' && buf.length) queueMicrotask(() => f(buf)); if (e === 'end') setTimeout(f, 0); return req } }
  return new Promise((ok, bad) => {
    const h = new Headers(); let code = 200; const end = (b) => { ok(new Response([204, 304].includes(code) || request.method === 'HEAD' ? null : b ?? null, { status: code, headers: h })); return res }
    const res = { status(c) { code = c; return res }, setHeader(k, v) { h.set(k, String(v)); return res }, getHeader: (k) => h.get(k), json(o) { if (!h.has('content-type')) h.set('content-type', 'application/json; charset=utf-8'); return end(JSON.stringify(o)) }, send: (b) => (b && typeof b === 'object' && !(b instanceof Uint8Array) ? res.json(b) : end(b)), end }
    als.run({ q: [], t: null, url: HOME + '/api/b' }, () => load[name]().then((m) => m.default(req, res))).then(() => end(null), bad)
  })
}
// public answers are kept at the edge as long as they say (s-maxage), and refreshed behind the visitor's back (stale-while-revalidate)
async function edge(ctx, make) {
  const { request } = ctx, c = globalThis.caches?.default; if (!c || request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('x-dzz-gate') || new URL(request.url).searchParams.has('fresh')) return make()
  const key = new Request(request.url), keep = async (r) => { const cc = r.headers.get('cache-control') || '', s = +(cc.match(/s-maxage=(\d+)/)?.[1] || 0), w = +(cc.match(/stale-while-revalidate=(\d+)/)?.[1] || 0); if (r.status === 200 && s) { const k = new Response(r.clone().body, r); k.headers.set('cache-control', 'public, max-age=' + (s + w)); k.headers.set('x-dzz-until', String(Date.now() + s * 1000)); k.headers.set('x-dzz-cc', cc); await c.put(key, k) } }
  const hit = await c.match(key); if (hit) { if (Date.now() > +hit.headers.get('x-dzz-until')) ctx.waitUntil(make().then(keep).catch(() => {})); const o = new Response(hit.body, hit); o.headers.set('cache-control', hit.headers.get('x-dzz-cc') || 'no-store'); o.headers.delete('x-dzz-cc'); o.headers.delete('x-dzz-until'); return o }
  const r = await make(); ctx.waitUntil(keep(r.clone()).catch(() => {})); return r
}
export async function onRequest(ctx) {
  const { request, env } = ctx, u = new URL(request.url), [name, ...rest] = u.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '').split('/')
  if (!env.STORE_KEY) {   // the old address has no keys of its own: it asks the home address
    const h = new Headers(request.headers); h.delete('host'); return fetch(HOME + u.pathname + u.search, { method: request.method, headers: h, redirect: 'manual', body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer() })
  }
  if (name === 'b') { if (request.headers.get('authorization') !== 'Bearer ' + env.STORE_KEY) return no(404, 'unknown'); process.env.RPC_URL = 'https://mainnet.helius-rpc.com/?api-key=' + env.HELIUS_KEY; return new Response(JSON.stringify(await answer(await request.json(), await import('../../api/_store.js')))) }
  if (name === 'factory') return Response.redirect(HOME + '/download/dzz.zip', 302)
  if (!Object.hasOwn(load, name)) return no(404, 'unknown')
  try { return await edge(ctx, () => run(ctx, name, rest.join('/'))) } catch (e) { console.log(name, e?.stack || e); return no(500, String(e?.message || e).slice(0, 200)) }
}
