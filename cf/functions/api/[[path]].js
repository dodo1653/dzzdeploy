// dzzx.pages.dev (and the old dzzdeploy.pages.dev): every /api/* call is answered by the same dzz API as dzzdeploy.vercel.app (one backend, one set of data).
// The request goes through unchanged (method, headers, body, query); the answer comes back unchanged.
const API = 'https://dzzdeploy.vercel.app'

export async function onRequest({ request }) {
  const u = new URL(request.url), target = API + u.pathname + u.search
  const headers = new Headers(request.headers)
  for (const h of ['host', 'cf-connecting-ip', 'cf-ipcountry', 'cf-ray', 'cf-visitor', 'x-forwarded-proto', 'x-real-ip']) headers.delete(h)
  const ip = request.headers.get('cf-connecting-ip'); if (ip) headers.set('x-forwarded-for', ip)
  const init = { method: request.method, headers, redirect: 'manual' }
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.arrayBuffer()
  const r = await fetch(target, init)
  const out = new Headers(r.headers)
  out.delete('content-encoding'); out.delete('content-length'); out.delete('transfer-encoding')
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: out })
}
