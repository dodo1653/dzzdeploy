// Guise × Solana Privacy Rings, in the browser.
// Keys come from one wallet signature (the SDK's derivation message); every transaction is signed by the user's wallet
// through Wallet Standard. RPC, indexer and prover calls go to /api/h, which adds the Helius key server-side.
import { getWallets } from '@wallet-standard/app'
import { getTransactionEncoder, getBase64EncodedWireTransaction, address as toAddress } from '@solana/kit'
import {
  LocalKeys, ShieldedKeypair, SigningKey, Wallet, SOL_MINT, SPL_TOKEN_2022_PROGRAM_ID,
  buildDepositTransaction, buildTransferTransaction, buildMultiTransferTransaction, buildWithdrawalTransaction, buildRegistrationTransaction,
  syncWallet, getPrivateTokenBalances, getPrivateTransactions, initializePoseidon,
} from '@heliuslabs/spr'
import { SprClient, SignedTeePolicy } from '@heliuslabs/spr/client'
import { ed25519DerivationMessage } from '@heliuslabs/spr/keypair'
import bs58 from 'bs58'

const ORIGIN = location.origin
const TOKEN22 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
let client = null, ws = null, acct = null, keys = null, wallet = null

async function getClient() {
  if (client) return client
  await initializePoseidon()
  // the prover binds the exact URL the browser calls, so Privacy Rings traffic goes straight to Helius with the site's key (given only to
  // browsers holding the site's access pass); without it, the site's own gateway
  let hk = null; try { let pass = ''; try { pass = localStorage.getItem('dzz.gate') || '' } catch {} hk = (await (await fetch(ORIGIN + '/api/relay', { headers: pass ? { 'x-dzz-gate': pass } : {} })).json()).hk || null } catch {}
  client = hk
    ? new SprClient({ solanaRpcUrl: ORIGIN + '/api/h/rpc', indexerUrl: 'https://mainnet.helius-rpc.com/v1/spr', proverUrl: 'https://mainnet.helius-rpc.com/v1/spr', apiKey: hk, proverTee: SignedTeePolicy.forNetwork('mainnet'),
        // the SDK's attestation call carries no key: Helius wants one, so every Helius request also gets it as a header (URLs untouched)
        fetch: (u, o = {}) => { const h = new Headers(o.headers || {}); if (/helius-rpc.com/.test(String(u))) h.set('x-api-key', hk); return fetch(u, { ...o, headers: h }) } })
    : new SprClient({ solanaRpcUrl: ORIGIN + '/api/h/rpc', indexerUrl: ORIGIN + '/api/h/spr', proverUrl: ORIGIN + '/api/h/spr', proverTee: SignedTeePolicy.forNetwork('mainnet') })
  return client
}

function standardWallets() {
  return getWallets().get().filter((w) => w.features['solana:signTransaction'] && w.features['solana:signMessage'] && w.chains.some((c) => c.startsWith('solana:')))
}
async function connect(name) {
  const list = standardWallets()
  ws = (name && list.find((w) => w.name === name)) || list.find((w) => /phantom/i.test(w.name)) || list[0]
  if (!ws) throw new Error('No Solana wallet found. Install Phantom, Solflare or Backpack.')
  const r = await ws.features['standard:connect'].connect()
  acct = (r.accounts || ws.accounts)[0]
  if (!acct) throw new Error('The wallet did not share an account.')
  return acct.address
}

// one signature → the shielded identity of this wallet (never stored; asked again on every visit)
async function unlock() {
  if (!acct) await connect()
  const c = await getClient()
  const msg = ed25519DerivationMessage(acct.publicKey)
  const [out] = await ws.features['solana:signMessage'].signMessage({ account: acct, message: msg })
  keys = LocalKeys.fromDerivationSeed({ solanaPublicKey: toAddress(acct.address), derivationSeed: out.signature }, c.proofService)
  wallet = new Wallet({ identity: keys.address() })
  await syncWallet({ client: c, wallet, keys })
  return { address: acct.address }
}

async function signSend(tx) {
  const c = await getClient()
  const bytes = new Uint8Array(getTransactionEncoder().encode(tx))
  const [out] = await ws.features['solana:signTransaction'].signTransaction({ account: acct, transaction: bytes, chain: 'solana:mainnet' })
  const signed = out.signedTransaction
  const b64 = btoa(String.fromCharCode(...signed))
  const sig = await c.solanaRpc.sendTransaction(b64, { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' }).send()
  const slot = await waitFor(sig, b64)
  return { signature: sig, slot }
}
// confirmation we control: poll the status (and re-send the same bytes) until it lands, instead of trusting a single status read
async function waitFor(sig, b64, ms = 90000) {
  const c = await getClient(), t0 = Date.now(); let n = 0
  while (Date.now() - t0 < ms) {
    try {
      const r = await c.solanaRpc.getSignatureStatuses([sig], { searchTransactionHistory: true }).send(), st = r?.value?.[0]
      if (st?.err) throw Object.assign(new Error('the transaction failed on chain: ' + JSON.stringify(st.err, (k, v) => (typeof v === 'bigint' ? v.toString() : v))), { onchain: true })
      if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) return BigInt(st.slot)
    } catch (e) { if (e.onchain) throw e }
    if (b64 && ++n % 4 === 0) { try { await c.solanaRpc.sendTransaction(b64, { encoding: 'base64', skipPreflight: true }).send() } catch {} }
    await new Promise((r) => setTimeout(r, 1500))
  }
  throw new Error('Solana has not confirmed it yet. Check the wallet in a minute before trying again.')
}
async function resync(slot) { const c = await getClient(); await syncWallet({ client: c, wallet, keys, config: slot ? { requireSlot: slot } : undefined }) }

async function mintInfo(mint) {
  if (!mint || mint === 'SOL' || mint === SOL_MINT) return { mint: SOL_MINT, decimals: 9, program: null, sol: true }
  const c = await getClient()
  const r = await c.solanaRpc.getAccountInfo(toAddress(mint), { encoding: 'jsonParsed' }).send()
  const v = r.value; if (!v) throw new Error('That mint was not found on Solana.')
  return { mint, decimals: v.data.parsed.info.decimals, program: v.owner === TOKEN22 ? SPL_TOKEN_2022_PROGRAM_ID : null, sol: false }
}
const toUnits = (amount, d) => { const [a, b = ''] = String(amount).trim().split('.'); return BigInt(a || '0') * 10n ** BigInt(d) + BigInt((b + '0'.repeat(d)).slice(0, d) || '0') }
const fromUnits = (u, d) => { const s = u.toString().padStart(d + 1, '0'); const w = s.slice(0, -d) || '0', f = s.slice(-d).replace(/0+$/, ''); return d ? (f ? w + '.' + f : w) : s }

async function ensureRegistered() {
  const c = await getClient()
  const tx = await buildRegistrationTransaction({ client: c, owner: toAddress(acct.address), address: keys.address() })
  if (tx) return signSend(tx)
  return null
}

async function ataOf(owner, mint, program) {
  const c = await getClient()
  const r = await c.solanaRpc.getTokenAccountsByOwner(toAddress(owner), { mint: toAddress(mint) }, { encoding: 'jsonParsed' }).send()
  const best = r.value.sort((a, b) => Number(BigInt(b.account.data.parsed.info.tokenAmount.amount) - BigInt(a.account.data.parsed.info.tokenAmount.amount)))[0]
  if (!best) throw new Error('This wallet holds none of that coin.')
  return best.pubkey
}

// public → private
async function shield(mint, amount) {
  const c = await getClient(), m = await mintInfo(mint), units = toUnits(amount, m.decimals)
  const p = { client: c, feePayer: toAddress(acct.address), recipient: keys.address(), amount: units }
  if (!m.sol) Object.assign(p, { asset: toAddress(m.mint), splTokenAccount: await ataOf(acct.address, m.mint), splTokenProgram: m.program || undefined })
  const r = await signSend(await buildDepositTransaction(p)); await resync(r.slot); return r
}
// private → private, to a registered Solana wallet
async function send(to, mint, amount) {
  const c = await getClient(), m = await mintInfo(mint), units = toUnits(amount, m.decimals)
  const p = { client: c, wallet, keys, feePayer: toAddress(acct.address), recipient: toAddress(to), amount: units }
  if (!m.sol) p.asset = toAddress(m.mint)
  const r = await signSend(await buildTransferTransaction(p)); await resync(r.slot); return r
}
// private → a link: the amount sits on a fresh shielded key whose seed lives only in the link's #fragment
async function makeLink(mint, amount) {
  const c = await getClient(), m = await mintInfo(mint), units = toUnits(amount, m.decimals)
  const seed = crypto.getRandomValues(new Uint8Array(32))
  const kp = ShieldedKeypair.fromKeypair(SigningKey.fromEd25519Bytes(seed))
  const p = { client: c, wallet, keys, feePayer: toAddress(acct.address), recipient: kp.shieldedAddress(), amount: units }
  if (!m.sol) p.asset = toAddress(m.mint)
  const r = await signSend(await buildTransferTransaction(p)); await resync(r.slot)
  return { ...r, link: `${ORIGIN}/c#${bs58.encode(seed)}.${r.slot}` }
}
// claim a link into this wallet's private balance (or straight out to the public wallet)
async function claim(fragment, toPublic) {
  const c = await getClient()
  const [s58, slot] = fragment.replace(/^#/, '').split('.')
  const seed = bs58.decode(s58), kp = ShieldedKeypair.fromKeypair(SigningKey.fromEd25519Bytes(seed))
  const lk = LocalKeys.fromKeypair(kp, c.proofService), lw = new Wallet({ identity: kp.shieldedAddress() })
  await syncWallet({ client: c, wallet: lw, keys: lk, config: slot ? { requireSlot: BigInt(slot) } : undefined })
  const bal = getPrivateTokenBalances(lw).filter((b) => b.amount > 0n)
  if (!bal.length) throw new Error('This link is empty. Someone claimed it already.')
  const b = bal[0], m = await mintInfo(b.mint === SOL_MINT ? 'SOL' : b.mint)
  const base = { client: c, wallet: lw, keys: lk, owner: kp, feePayer: toAddress(acct.address), amount: b.amount }
  if (!m.sol) base.asset = toAddress(m.mint)
  const tx = toPublic
    ? await buildWithdrawalTransaction({ ...base, recipient: toAddress(acct.address), splTokenProgram: m.program || undefined })
    : await buildTransferTransaction({ ...base, recipient: keys.address() })
  const r = await signSend(tx); if (!toPublic) await resync(r.slot)
  return { ...r, mint: m.mint, amount: fromUnits(b.amount, m.decimals) }
}
// peek at a link without claiming (needs no wallet)
async function peek(fragment) {
  const c = await getClient()
  const [s58, slot] = fragment.replace(/^#/, '').split('.')
  const kp = ShieldedKeypair.fromKeypair(SigningKey.fromEd25519Bytes(bs58.decode(s58)))
  const lk = LocalKeys.fromKeypair(kp, c.proofService), lw = new Wallet({ identity: kp.shieldedAddress() })
  await syncWallet({ client: c, wallet: lw, keys: lk, config: slot ? { requireSlot: BigInt(slot) } : undefined })
  const out = []
  for (const b of getPrivateTokenBalances(lw)) if (b.amount > 0n) { const m = await mintInfo(b.mint === SOL_MINT ? 'SOL' : b.mint); out.push({ mint: m.mint, sol: m.sol, amount: fromUnits(b.amount, m.decimals) }) }
  return out
}
// private → public
async function unshield(mint, amount, to) {
  const c = await getClient(), m = await mintInfo(mint), units = toUnits(amount, m.decimals)
  const p = { client: c, wallet, keys, feePayer: toAddress(acct.address), recipient: toAddress(to || acct.address), amount: units }
  if (!m.sol) Object.assign(p, { asset: toAddress(m.mint), splTokenProgram: m.program || undefined })
  const r = await signSend(await buildWithdrawalTransaction(p)); await resync(r.slot); return r
}
// private → up to 15 registered wallets in one transaction
async function batch(mint, list) {
  const c = await getClient(), m = await mintInfo(mint)
  const payments = list.slice(0, 15).map((x) => ({ recipient: toAddress(x.to), amount: toUnits(x.amount, m.decimals) }))
  const p = { client: c, wallet, keys, feePayer: toAddress(acct.address), payments }
  if (!m.sol) p.asset = toAddress(m.mint)
  const r = await signSend(await buildMultiTransferTransaction(p)); await resync(r.slot); return r
}
async function balances() {
  const out = []
  for (const b of getPrivateTokenBalances(wallet)) { const m = await mintInfo(b.mint === SOL_MINT ? 'SOL' : b.mint); out.push({ mint: m.mint, sol: m.sol, units: b.amount.toString(), amount: fromUnits(b.amount, m.decimals) }) }
  return out
}
async function history() {
  const out = []
  for (const t of getPrivateTransactions(wallet)) { const m = await mintInfo(t.asset === SOL_MINT ? 'SOL' : t.asset); out.push({ id: String(t.id), kind: t.kind, direction: t.direction, status: t.status, mint: m.mint, sol: m.sol, amount: fromUnits(t.amount, m.decimals) }) }
  return out
}

window.GuiseRing = { _waitFor: waitFor, _client: getClient, _mintInfo: mintInfo, _toUnits: toUnits, _fromUnits: fromUnits, _signSend: signSend, _wallet: () => wallet, _keys: () => keys, connect, unlock, ensureRegistered, shield, send, makeLink, claim, peek, unshield, batch, balances, history, resync, wallets: () => standardWallets().map((w) => ({ name: w.name, icon: w.icon })), get address() { return acct?.address || null }, get unlocked() { return !!keys } }
