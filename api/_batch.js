// Cloudflare's free plan allows 50 outside calls per request, and the fee / trail readers make hundreds of Solana reads.
// There, reads made within a few ms are sent together to /api/b, which has its own 50. Anywhere else (local dzz) batching() is false.
// The queue belongs to one request (AsyncLocalStorage): Workers can't resolve one request's promise from another.
import { AsyncLocalStorage } from 'node:async_hooks'
export const calls = () => als.getStore()?.n || 0
export const als = new AsyncLocalStorage()
export const batching = () => !!als.getStore()
export const spent = () => (als.getStore()?.n || 0) >= 26   // the rest of the 50 is kept for saving; the next run goes on from there
const SIZE = 12
async function flush(s) {
  clearTimeout(s.t); s.t = null; const l = s.q.splice(0, SIZE); if (!l.length) return; s.n = (s.n || 0) + 1; if (s.q.length) s.t = setTimeout(() => flush(s), 0)
  let r = []; for (let i = 0; i < 2 && !r.length; i++) try { const x = await fetch(s.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.STORE_KEY }, body: JSON.stringify(l.map((c) => [c.method, c.params])), signal: AbortSignal.timeout(12000) }); if (x.ok) r = await x.json() } catch {}
  l.forEach((c, i) => c.ok(r[i] ?? null))
}
export const batched = (method, params) => { const s = als.getStore(); return new Promise((ok) => { s.q.push({ method, params, ok }); if (s.q.length >= SIZE) flush(s); else s.t ??= setTimeout(() => flush(s), 12) }) }
// the other end: each read asks up to three nodes, and Helius once more after a pause. store:get / store:put are dzz's own files
export async function answer(calls, { getJson, put }) {
  const H = process.env.RPC_URL, NOW = [H, 'https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'], PAST = [H, 'https://api.mainnet-beta.solana.com', 'https://solana-mainnet.gateway.tatum.io'], sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  return Promise.all(calls.slice(0, SIZE).map(async ([method, params], i) => {
    if (method === 'store:get') try { return { v: await getJson(params[0]) } } catch { return null }
    if (method === 'store:put') try { await put(params[0], params[1]); return { ok: true } } catch { return null }
    await sleep(i * 25)
    for (const u of [...(/^get(Signatures|Transaction)/.test(method) ? PAST : NOW), 'again']) try { if (u === 'again') await sleep(700); const j = await (await fetch(u === 'again' ? H : u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(5000) })).json(); if (!j.error && j.result != null) return j.result; if (j.error?.code === -32602) return null } catch {}
    return null
  }))
}
