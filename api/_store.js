// dzz's file store on Cloudflare (dzz-store Worker), in place of Vercel Blob (suspended on the Hobby plan, 2026-11-06).
// Reads are public; writes carry STORE_KEY. Pictures and metadata (i/, m/) are permanent and can't be overwritten.
import { batching, batched } from './_batch.js'
const FEES = /^(fees|priv)\//   // the many small files of the fee reader travel in batches; everything else goes straight
export const STORE = process.env.STORE_URL || 'https://dzz-store.trenchcounty.workers.dev'
export const urlOf = (name) => `${STORE}/s/${name}`
export async function put(name, body, contentType = 'application/json') {
  if (batching() && FEES.test(name) && typeof body === 'string') { if (!(await batched('store:put', [name, body]))?.ok) throw new Error('store refused ' + name); return { url: urlOf(name) } }
  const r = await fetch(urlOf(name), { method: 'PUT', headers: { authorization: 'Bearer ' + (process.env.STORE_KEY || ''), 'content-type': contentType }, body })
  if (!r.ok) throw new Error(`store refused ${name}: ${r.status} ${(await r.text()).slice(0, 80)}`)
  return { url: urlOf(name) }
}
// null only when the file really isn't there. A read that fails throws: callers add to what they read and save it back, so taking a
// failed read for an empty list would wipe the saved one (the launch list, the key backup)
export async function getJson(name) {
  if (batching() && FEES.test(name)) { const r = (await batched('store:get', [name])) || (await batched('store:get', [name])); if (r) return r.v; throw new Error("dzz's store is not answering. Try again in a minute.") }
  let why = ''
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((ok) => setTimeout(ok, 300 * i))
    try {
      const r = await fetch(urlOf(name) + '?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(8000) })
      if (r.ok) return await r.json()
      if (r.status === 404) return null
      why = r.status
    } catch (e) { why = e.message }
  }
  throw new Error(`dzz's store is not answering (${why}). Try again in a minute.`)
}
