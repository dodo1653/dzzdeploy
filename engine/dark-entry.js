// dzz private launches on Solana Privacy Rings.
// 1. The connected wallet sends a plain SOL transfer to the vault's own address (the only thing the wallet signs, and a kind it trusts).
// 2. The vault (a key whose seed stays in this browser) deposits that SOL into Privacy Rings, signed here.
// 3. A payout goes from Privacy Rings to each wallet being funded. Mainnet needs the shielded OWNER's key to sign a payout (the
//    in-proof owner signature is off), so the owner is a separate key (state.owner) that never holds or moves SOL: it has no history.
//    dzz's relayer is the fee payer (/api/relay signs only Privacy Rings payouts), so the payout transaction names the relayer, the
//    fresh owner key and the Privacy Rings program, never the vault or the connected wallet. (2026-12-22: the vault used to sign and
//    pay the payout itself; explorers then showed wallet -> vault -> launch wallet.)
import './ring-entry.js'
import bs58 from 'bs58'
import { address as toAddress, getTransactionEncoder, createKeyPairSignerFromPrivateKeyBytes, createTransactionMessage, pipe, setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash, appendTransactionMessageInstructions, compileTransaction, signTransaction, partiallySignTransaction, getBase64EncodedWireTransaction, lamports } from '@solana/kit'
import { getTransferSolInstruction } from '@solana-program/system'
import { LocalKeys, ShieldedKeypair, SigningKey, Wallet, SOL_MINT, buildDepositTransaction, buildWithdrawalTransaction, syncWallet, getPrivateTokenBalances } from '@heliuslabs/spr'
const R = window.GuiseRing
const RESERVE = 1_500_000n   // stays on the vault's address: rent minimum + the deposit's own fee
const seedBytes = (seed) => bs58.decode(seed)
const vaultKey = (seed) => ShieldedKeypair.fromKeypair(SigningKey.fromEd25519Bytes(seedBytes(seed)))
const vaultSigner = (seed) => createKeyPairSignerFromPrivateKeyBytes(seedBytes(seed))
const b64of = (tx) => { const b = new Uint8Array(getTransactionEncoder().encode(tx)); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function vault(seed, slot) {
  const c = await R._client(), kp = vaultKey(seed), keys = LocalKeys.fromKeypair(kp, c.proofService), w = new Wallet({ identity: kp.shieldedAddress() })
  await syncWallet({ client: c, wallet: w, keys, config: slot ? { requireSlot: BigInt(slot) } : undefined })
  const b = getPrivateTokenBalances(w).find((x) => x.mint === SOL_MINT)
  return { c, kp, keys, w, lamports: b ? b.amount : 0n }
}
const spendableOf = (v) => v.w.utxos().filter((e) => !e.spent && e.utxo.asset === SOL_MINT && e.utxo.amount > 0n && e.utxo.ringProgramId === undefined && e.ringDataHash === undefined && e.dataHash === undefined && e.utxo.data.isEmpty()).reduce((a, e) => a + e.utxo.amount, 0n)
const RENT_MIN = 890_880n   // Solana's minimum for a plain account: a payout must never leave a new wallet below it
async function solBalance(addr) { const c = await R._client(); return BigInt((await c.solanaRpc.getBalance(toAddress(addr)).send()).value) }
async function vaultAddress(seed) { return (await vaultSigner(seed)).address }

// step 1: a plain transfer to the vault's address, from a dzz wallet's key (fromSecret, 64 bytes) or else the connected wallet
async function topUp(seed, sol, fromSecret = null, reserveTop = RESERVE) {
  if (fromSecret) {
    const c = await R._client(), to = await vaultAddress(seed), amount = R._toUnits(sol, 9) + reserveTop
    const signer = await createKeyPairSignerFromPrivateKeyBytes(Uint8Array.from(fromSecret).slice(0, 32))
    const { value: bh } = await c.solanaRpc.getLatestBlockhash().send()
    const msg = pipe(createTransactionMessage({ version: 'legacy' }), (m) => setTransactionMessageFeePayer(signer.address, m), (m) => setTransactionMessageLifetimeUsingBlockhash(bh, m),
      (m) => appendTransactionMessageInstructions([getTransferSolInstruction({ source: { address: signer.address }, destination: to, amount: lamports(amount) })], m))
    const signed = await signTransaction([signer.keyPair], compileTransaction(msg)), b64 = getBase64EncodedWireTransaction(signed)
    const sig = await c.solanaRpc.sendTransaction(b64, { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' }).send()
    await R._waitFor(sig, b64); return sig
  }
  await R.connect(); const c = await R._client(), to = await vaultAddress(seed), amount = R._toUnits(sol, 9) + reserveTop
  const { value: bh } = await c.solanaRpc.getLatestBlockhash().send()
  const msg = pipe(createTransactionMessage({ version: 'legacy' }), (m) => setTransactionMessageFeePayer(toAddress(R.address), m), (m) => setTransactionMessageLifetimeUsingBlockhash(bh, m),
    (m) => appendTransactionMessageInstructions([getTransferSolInstruction({ source: { address: toAddress(R.address) }, destination: to, amount: lamports(amount) })], m))
  return R._signSend(compileTransaction(msg))
}
// step 2: the vault puts what it holds into Privacy Rings, signed in this page
async function depositFromVault(seed, ownerSeed = seed) {
  const c = await R._client(), signer = await vaultSigner(seed), have = await solBalance(signer.address)
  if (have <= RESERVE) return null
  const tx = await buildDepositTransaction({ client: c, feePayer: signer.address, recipient: vaultKey(ownerSeed).shieldedAddress(), amount: have - RESERVE })
  const signed = await signTransaction([signer.keyPair], tx), b64 = getBase64EncodedWireTransaction(signed)
  const sig = await c.solanaRpc.sendTransaction(b64, { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed' }).send()
  return { signature: sig, slot: await R._waitFor(sig, b64) }
}
// step 3: a payout from Privacy Rings to one wallet. The owner key signs here (partially); dzz's relayer adds its signature as the
// fee payer after checking the transaction only calls Privacy Rings and simulating it, then sends it.
let relayerAddr = null, lastPaySlot = 0   // the slot of the last payout: the next one waits for the indexer to see it
async function relayer() {
  if (relayerAddr) return relayerAddr
  const j = await (await fetch(location.origin + '/api/relay')).json().catch(() => ({}))
  if (!j.relayer) throw new Error('dzz relayer is not reachable right now. Your SOL is safe in Privacy Rings: press the button again in a minute.')
  if (j.lamports != null && j.lamports < 890_880 + 20_000) throw new Error('dzz relayer cannot pay network fees right now. Your SOL is safe in Privacy Rings.')
  return (relayerAddr = j.relayer)
}
async function payout(ownerSeed, to, slot, amount) {
  let v = null
  for (let i = 0; i < 8; i++) { v = await vault(ownerSeed, slot); if (v.lamports > 0n) break; await sleep(2500) }
  if (!v || v.lamports <= 0n) throw new Error('The vault has not seen the deposit yet. Press the button again in a minute: it picks up where it stopped.')
  // only coins the SDK will really spend (plain, unspent SOL notes); the balance can include notes it won't use yet, and asking for
  // more than the spendable part fails with WALLET_INSUFFICIENT_BALANCE (2026-12-23: "not enough SOL" at the launch-wallet payout)
  const spendable = v.w.utxos().filter((e) => !e.spent && e.utxo.asset === SOL_MINT && e.utxo.amount > 0n && e.utxo.ringProgramId === undefined && e.ringDataHash === undefined && e.dataHash === undefined && e.utxo.data.isEmpty()).reduce((a, e) => a + e.utxo.amount, 0n)
  if (spendable <= 0n) throw new Error('PR_SETTLING: Privacy Rings holds ' + (Number(v.lamports) / 1e9).toFixed(4) + ' SOL for you but none of it is spendable yet (it is still settling). Your SOL is safe: press the button again in a minute.')
  const want = amount != null && amount > 0n ? amount : v.lamports
  const amt = want < spendable ? want : spendable
  const have = await solBalance(String(to)).catch(() => 0n)
  if (have + amt < RENT_MIN) throw new Error('PR_SETTLING: only ' + (Number(amt) / 1e9).toFixed(6) + ' SOL is spendable in Privacy Rings right now, under the 0.00089 SOL a new wallet must hold. Nothing was sent. Press the button again in a minute, or add SOL.')
  const owner = await vaultSigner(ownerSeed), payer = toAddress(await relayer())
  const tx = await buildWithdrawalTransaction({ client: v.c, wallet: v.w, keys: v.keys, feePayer: payer, recipient: toAddress(to), amount: amt })
  const part = await partiallySignTransaction([owner.keyPair], tx), b64 = getBase64EncodedWireTransaction(part)
  let r = null
  for (let i = 0; i < 3 && !r?.signature; i++) {
    r = await (await fetch(location.origin + '/api/relay', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tx: b64 }) })).json().catch((e) => ({ error: String(e.message || e) }))
    if (!r?.signature && !/fetch|timeout|429|5\d\d/i.test(r?.error || '')) break
    if (!r?.signature) await sleep(1500)
  }
  if (!r?.signature) throw new Error('dzz relayer refused the payout: ' + (r?.error || 'no answer') + '. Your SOL is safe in Privacy Rings.')
  for (let i = 0; i < 40; i++) {
    const st = (await v.c.solanaRpc.getSignatureStatuses([r.signature]).send()).value[0]
    if (st?.err) throw new Error('the payout failed on chain. Your SOL is safe in Privacy Rings: press the button again.')
    if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) { lastPaySlot = Number(st.slot || 0); return r.signature }
    await sleep(1500)
  }
  throw new Error('the payout has not confirmed after 60 s. Press the button again in a minute: it picks up where it stopped.')
}
// the whole thing, resuming wherever an earlier try stopped (nothing is ever sent twice)
// the whole thing, resuming wherever an earlier try stopped. state.pending (kept by the page) says a deposit is already in:
// then it never asks the wallet again, it only waits for the vault to show it and pays it out. Any failure to READ the vault stops
// everything (it is never taken as an empty vault).
async function fund(seed, to, sol, step = () => {}, state = {}, save = () => {}) {
  const r = await fundMany(seed, [{ to, sol: sol != null && +sol > 0 ? +sol : null }], step, state, save)
  return { payout: r[0]?.sig }
}
// pay one or several wallets privately: one deposit from the connected wallet (one approval) covering every amount, then one
// payout per wallet, each through the relayer. targets = [{ to, sol }] (sol null = everything held). onEach(i, sig | Error).
// Resumes wherever an earlier try stopped: state.pending = a deposit is already in, so the wallet is never asked again.
// a second copy of the owner seed (the page's private state is written from many places; losing this key would strand the SOL)
const OWNER_KEY = 'dzz-priv-owner'
const storedOwner = () => { try { return localStorage.getItem(OWNER_KEY) || null } catch { return null } }
const FEE_PER_PAYOUT = 20_000n   // a payout's network fee (~15,000 lamports) with a margin; paid back to the relayer in the same round
const relayFee = (n) => FEE_PER_PAYOUT * BigInt(n + 1)    // n payouts + the refill payout itself
async function relayerBalance() { try { return await solBalance(await relayer()) } catch { return 0n } }
// what a private funding costs before anything is sent: from = the connected wallet (null) or a dzz wallet's key
async function quote(seed, targets, state = {}) {
  const owner = state.owner || storedOwner(), legacy = seed ? spendableOf(await vault(seed)) > 2_000_000n : false
  const held = legacy ? spendableOf(await vault(seed)) : owner ? spendableOf(await vault(owner)) : 0n
  const toWallets = targets.reduce((a, t) => a + (t.sol == null ? 0n : LAMP(t.sol)), 0n), fee = relayFee(targets.length), want = toWallets + fee
  const deficit = want > held ? want - held : 0n
  const onAddr = seed ? await solBalance(await vaultAddress(seed)) : 0n, reserveTop = deficit > 0n && onAddr < RESERVE ? RESERVE - onAddr : 0n
  const send = deficit > 0n ? deficit + reserveTop : 0n
  const L = (x) => Number(x) / 1e9
  return { send: L(send), sendTotal: L(send + (deficit > 0n ? 5000n : 0n)), toWallets: L(toWallets), fees: L(fee), payouts: targets.length, reserve: L(reserveTop), held: L(held), networkFee: deficit > 0n ? 0.000005 : 0 }
}
const LAMP = (x) => BigInt(Math.round(+x * 1e9))
async function fundMany(seed, targets, step = () => {}, state = {}, save = () => {}, topUpSol = null, onEach = () => {}, fromSecret = null) {
  if (!state.owner) { state.owner = storedOwner() || bs58.encode(crypto.getRandomValues(new Uint8Array(32))); save() }
  try { localStorage.setItem(OWNER_KEY, state.owner) } catch {}
  const owner = state.owner, out = [], fee = relayFee(targets.length), relayerAddr = await relayer()
  // SOL an older version deposited under the vault's own key is paid out first (through the relayer as well)
  const legacy = spendableOf(await vault(seed)) > 2_000_000n   // dust under an old vault key never replaces a deposit
  const idSeed = legacy ? seed : owner
  let held = spendableOf(await vault(idSeed))
  const want = targets.reduce((a, t) => a + (t.sol == null ? 0n : LAMP(t.sol)), 0n) + fee
  if (!legacy && (held <= 0n || held < want)) {
    const onAddr = await solBalance(await vaultAddress(seed))
    if (onAddr <= RESERVE || onAddr - RESERVE < want - held) {
      if (state.pending && onAddr <= RESERVE) throw new Error('Your deposit is in the vault but Privacy Rings does not show it yet. Press Fund privately again in a minute. Nothing new will be sent from your wallet.')
      const deficit = topUpSol != null ? LAMP(topUpSol) + fee : want - held - (onAddr > RESERVE ? onAddr - RESERVE : 0n)
      const reserveTop = onAddr < RESERVE ? RESERVE - onAddr : 0n
      step(fromSecret ? 'sending' : 'approve'); await topUp(seed, (Number(deficit) / 1e9).toFixed(9), fromSecret, reserveTop); state.pending = true; save()
    }
    step('proving'); state.pending = true; save()
    const d = await depositFromVault(seed, owner); if (d?.slot) { state.slot = String(d.slot); save() }
    held = spendableOf(await vault(owner, d?.slot))
  } else step('proving')
  let slot = state.slot ? BigInt(state.slot) : undefined
  // 1) the relayer's refill (its fees for this round), so it is never the reason a funding stops
  try { if (held > fee) { await payout(idSeed, relayerAddr, slot, fee); held -= fee; if (lastPaySlot) slot = BigInt(lastPaySlot) } } catch {}
  // 2) the wallets; a target with no amount takes everything left
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i]
    try {
      const sig = await payout(idSeed, t.to, slot, t.sol == null ? held : LAMP(t.sol))   // the exact amount left, never a stale indexer total
      held = t.sol == null ? 0n : held - LAMP(t.sol); if (lastPaySlot) slot = BigInt(lastPaySlot)
      out.push({ to: t.to, sig }); onEach(i, sig)
    } catch (e) { out.push({ to: t.to, error: e }); onEach(i, e); if (targets.length === 1) { state.pending = false; save(); throw e } }
  }
  state.pending = false; save(); return out
}
function explain(e) {
  const all = []; for (let x = e, i = 0; x && i < 6; x = x.cause, i++) all.push(String(x.code || '') + ' ' + String(x.message || x) + (x.details ? ' ' + JSON.stringify(x.details).slice(0, 160) : ''))
  const t = all.join(' | ')
  if (/RATE_LIMITED|429|max usage|API_HTTP|CLIENT_INDEXER|WALLET_SYNC/i.test(t)) return 'Privacy Rings (Helius) is refusing requests: the Helius API key is over its limit. Your SOL is safe in the vault. Nothing was sent. It works again once dzz has a Helius key with credits.'
  if (/NO_HELIUS_KEY|503/.test(t)) return 'Private launches need a Helius API key on dzz first.'
  if (/reject|denied|cancel/i.test(t)) return 'Cancelled in the wallet. Nothing was sent.'
  if (/PR_SETTLING/.test(t)) return t.replace(/^[\s|]*PR_SETTLING: /, '').slice(0, 260)
  if (/WALLET_INSUFFICIENT_BALANCE/.test(t)) return 'Privacy Rings can pay out less than asked right now (part of your balance is still settling). Your SOL is safe: press the button again in a minute.'
  if (/insufficient|InsufficientFunds/i.test(t)) return 'Not enough SOL in the connected wallet for that amount plus fees.'
  if (/No Solana wallet/i.test(t)) return 'No wallet found. Open dzz in a browser with Phantom, Solflare or Backpack.'
  if (/vault has not seen|not confirmed|relayer/i.test(t)) return t.replace(/^[\s|]+/, '').slice(0, 220)
  return 'Something failed: ' + t.replace(/\s+/g, ' ').slice(0, 220)
}
// the vault address as a wallet the user can import (64 bytes: seed + public key, the format Phantom takes)
async function vaultSecret(seed) { const a = await vaultAddress(seed); return [...seedBytes(seed), ...bs58.decode(a)] }
async function privateBalance(seed) { return Number((await vault(seed)).lamports) / 1e9 }
async function ownerBalance(state) { const o = state?.owner || storedOwner(); return o ? Number((await vault(o)).lamports) / 1e9 : 0 }
window.DzzDark = { quote, relayerBalance, vaultSecret, privateBalance, ownerBalance, newSeed: () => bs58.encode(crypto.getRandomValues(new Uint8Array(32))), fund, fundMany, explain, vaultAddress, solBalance, relayer }
