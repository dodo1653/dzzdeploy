// sign-in pages live in dzz-store; the providers send people back to this address
export async function onRequest({ request }) {
  const u = new URL(request.url), h = new Headers(request.headers); h.delete('host')
  return fetch('https://dzz-store.trenchcounty.workers.dev' + u.pathname + u.search, { method: request.method, headers: h, redirect: 'manual', body: ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer() })
}
