// GET /api/factory (Bearer session) -> dzz.zip: dzz for your PC (the launch factory). The zip is kept encrypted in the repo
// (dl/dzz.bin: AES-256-GCM, iv 12 | tag 16 | data) because this repo is public; the key lives only in the FACTORY_KEY env, so only
// a signed-in dzz account can download it.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { profileOf } from './_private.js'

export default async function handler(req, res) {
  res.setHeader('cache-control', 'private, no-store')
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' })
  const me = await profileOf(req); if (!me) return res.status(401).json({ error: 'sign in to dzz to download it' })
  const key = Buffer.from(String(process.env.FACTORY_KEY || ''), 'hex'); if (key.length !== 32) return res.status(503).json({ error: 'the download is not set up yet' })
  try {
    const b = fs.readFileSync(path.join(process.cwd(), 'dl', 'dzz.bin'))
    const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28))
    const zip = Buffer.concat([d.update(b.subarray(28)), d.final()])
    res.setHeader('content-type', 'application/zip'); res.setHeader('content-disposition', 'attachment; filename="dzz.zip"')
    return res.status(200).send(zip)
  } catch { return res.status(500).json({ error: 'the download could not be read' }) }
}
