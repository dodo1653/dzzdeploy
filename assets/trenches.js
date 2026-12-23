// dzz Trenches: Axiom's Pulse in dzz. Three live columns (New Pairs / Final Stretch / Migrated) of every Solana launchpad coin and a
// Trending table; a click opens the coin's own page (assets/coinpage.js, #coin/<mint>, where buying and selling happen); Launch on
// every card makes a dzz launch of that coin in one step (below). No quick buy on Pulse (user 2026-12-22). Laid out like Axiom (user 2026-12-22: "exactly like Axiom"), with the
// owner's own Axiom filters, display flags and hidden coins / devs as the defaults.
//
// DATA (public, CORS open to any origin, read from the browser; checked 2026-12-22 from http://127.0.0.1:8840)
//   Jupiter datapi (what jup.ag/pulse runs on; its app calls the same routes on api.jup.ag/_datapi):
//     POST https://datapi.jup.ag/v1/assets/gems   body {recent|aboutToGraduate|graduated: {timeframe, ...filters}}
//          -> {recent:{assets:[30]}, aboutToGraduate:{assets:[30]}, graduated:{assets:[30]}}. Filters (jup.ag's schema, sent
//          server-side so the 30 coins already pass): launchpads[], min/maxMcap, min/maxVolume<tf>, min/maxHolderCount,
//          min/maxTokenAge (minutes), min/maxBondingCurve, min/maxTopHoldersPercentage, min/maxDevBalancePct, min/maxFees (SOL),
//          searchInclude/searchExclude (<= 5 words), hasSocials, onlyDexPaid. Everything else is filtered here.
//          Polled: New every 1.5 s, all three every 4.5 s (gzip ~11 KB / ~29 KB), only while Trenches is on screen.
//     GET  https://datapi.jup.ag/v1/assets/search?query=<mint,...>   full rows (stats5m/1h/6h/24h, audit, holders, bonding,
//          graduatedPool) for up to 60 mints: the cards on screen every 2.5 s, then coins not yet seen in full.
//     GET  https://datapi.jup.ag/v2/assets/{toptrending|toptraded|toporganicscore}/{5m|1h|6h|24h}?limit=100[&launchpads=]   Trending
//     GET  https://datapi.jup.ag/v2/charts/<mint>?interval=1_HOUR&candles=1000&type=mcap&quote=usd   ATH market cap (Trending rows)
//   dzz stream (assets/dzzstream.js): new pump.fun coins before Jupiter lists them, when the stream is on (paused 2026-12-22:
//     Trenches runs on Jupiter alone then, and the status reads "Jupiter").
// No fee / tip / slippage settings anywhere.
// Settings: localStorage 'dzz-trenches' (v2), hidden coins / devs / keywords: 'dzz-trenches-hidden'.
// API: window.DzzTrenches { stats(), tokens(), refresh(), open(mint), ingest(assets), hidden(), isHidden(t) }
;(() => {
  if (window.DzzTrenches) return
  const API = 'https://datapi.jup.ag', KEY = 'dzz-trenches', HKEY = 'dzz-trenches-hidden', CAP = 60
  const COLS = [['new', 'New Pairs'], ['final', 'Final Stretch'], ['grad', 'Migrated']]
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  const num = (v) => (v === '' || v == null || !isFinite(+v) ? null : +v)
  const now = () => Date.now()
  const solUsd = () => window.dzzSolUsd || 0

  // ---------------------------------------------------------------- the owner's Axiom settings (solV2Settings.pulseFilters, read 2026-12-22)
  const AXIOM = {
    newPairs: { excludeKeywords: ['narra', 'WRONG', 'INSANELY', 'genny', '?', '???', 'horny', 'claimed', 'CONFIRMED', 'READ', 'THIS IS', 'locked', 'correct', 'literally', 'kenzo', 'FOLLOWED', 'BUTT', 'porn'], protocolsOff: ['APad', 'Mayhem', 'Meteora DLMM Pro'] },
    finalStretch: { ageMaxMinutes: 120, feesMinSol: 0.5, volumeMinUsd: 10000, botUsersMin: 15, marketCapMinUsd: 5000 },
    migrated: { ageMaxMinutes: 480, feesMinSol: 1, volumeMinUsd: 50000, botUsersMin: 25, marketCapMinUsd: 20000, protocolsOff: ['Mayhem'] },
    display: { useCompactLayout: true, useCirclePFP: false, showHiddenPulseTokens: false },
    // the owner's 228 hidden coins and 4 hidden devs on Axiom
    hiddenCa: [
      '4Dj8m9vWqu779F1KDBUttvXM8YFm7U92SDpvjBNKtEiB 2anhKq7srLuvKDi63EyAPYyK71vSGeyTrVxTJRN4fc8N 4B8CdHPZ8ng1CtMP2Jk2W8wGAwJ5nJnap1deVsz2pump 8cWGfiHyKqxgLrLtkPt2NnLkSUV2JbcLBf4RN6Fapump 8WvWwttzaLfW1nbjx6wmYL5jozWpvy95WktAg5cipump 9HFUEab7sompLDPTAaTGkryMNGbtBaFMhHMVpJEBpump',
      'FS1pBmZKp2Qw1atC64GoLamHstECAos9ot8bGPgDpump CXiFtcydRwRXhDp6YgUkzvjUvASFdbxHNRQfMCBfpump BFpPJXpAJuGWW1Uu1DtXzeL5j9hNU4uzkt3JGWjApump CqPkGMT8hM9RqyXLT3A26Ht7C82KpX1wfGQLNe9jpump 8cF5TrfQTQb1wtQosNPkRRPhfie2xKu8fGNMJuLdpump ERNtb8Y4AQ4wLEtQEwDn1PHhBDgTPQd7dfk4LqxQpump',
      'HwST1cGy2TjUzNvgz6dma3imLVAvPHezrFmfhTZkpump Gn2zPsgHmsUJxBxXHPvhVtBpf3jv6G674qbM4kbVpump 4Qr4AzRRscfRX2saJHUiZDhPywQgobiiss1iBSNPpump BfmzcWW4AkQBDGYX4b75iZCUDdgwCr7RshsiqcX5pump 2pkr6bQnMP8jAAqFKW7orZHA783YhWaky3hZK8EUpump 832qVw3xrf8Hei76983JCQQGRkptdczPrvnYsn6Epump',
      '2ZpnMkbDy1TzFDPn9VjgJ6YRrAFenWw15k3QYfRJpump EjxqTb8SdHrTkLVnCwKafLAiu93LBvTwrnFpcMfqpump CAxFHhj7Hn2HsGQMHWGkgm2aJp6oFh286wMAGJf1pump 7HRm6pJuHGU9rS2WqZM2ADowX912MVZCv5EnxURCpump AoRTCdbYnA8mL5Yg39HprGihp5cRR3Vbd1MYoAB9pump 23UxWL3roRxY7Z4gh8jwcUgbGY95NvxMMZ23SXnWpump',
      'DmNiVcg3mgQGRccEAEEmuBdhRuCiF4i9dciUWdRfLoat 9Ds8Tq9ZTU7tUV23AQ1NXTWFndvo9wKduEdq9Knqpump 4yyJuDMSaGiaXJ5vh6qY9S1DqRkteAfWgbtppy2S1YhB DqYRxLot453B12UUnGLm2zeSWsTzj2p2rFZdS482pump 62sweM3Bfv8wVNvMH2DtDL21UcrUQzK4rj72b4cwpump EWyJ5Fe9HEPfHrHCqqvWiMB3FqWRfNMBjjQKTeGwpump',
      'EaJ5kpqzUxX89nALppUGSTPXtnCCJRx5zvdDrHAYpump BLF1etBAaQk2krvN21WthobiMX4D6eeQn8t8yJorpump DvxDmSMm8T4EC6o1XifhxEqaL2bictbKJtC9Pn7Dpump HzkgYJrvT4odHT3TvTuxgU2nsx4Tzf2wPp568wwSpump 9yzP2yMRr6CPv44fxeZjiqDDRTPv23tgjUHbUdkApump E7VTj9cFnFvtxRAkh8hjy8dnJ7DdjifmSwdc9s5zpump',
      'CeNtkpRC9mSc3QprF2BkbGESoYQSss4GS5YrafTBpump GQMcwB6j38mqs951Ajw7wAW3hfqgYkoE6ZDHWq4tpump A5xsAQhwGeKsNTKPiyB3jYydffWxPyzyWVodSA4hpump 4htgg1WaAis8nui7d5PrHiou6YyNykzzA35yA53Vpump GvqcmShTxuUAc3PcjPUQHHuECyyN5QwkKZeVH4bnpump 6GcoiRmCwT1rRmRbwXFSrtLJhnbZaCSLn82jJZxSpump',
      'BCwsmaeid3PaPCEEF1wx2BHjfW2rJhLpU1TwqA6npump 7smnsneWsBMPZ4PDftadFBLf62SsH921BstHiM9wpump 7gM58APybg2K1rwXAjNcgALMizTMwFVShZBDvejqpump 4hEzYbCgqxwV9LwK9KTMESzkPyHEjgruRxP5ZFxPpump 7nB6UdqaY9HihqupRc88nLjpUFos2ivATbe96pjYLAP 9Bc5ddyjexVSz3X3UoiXMU5nmWXzn6bp6vwrYqXzpump',
      '2UrabLWFd3dwSVVt6Q8SpRqi9NSkZJxKYxNqsP15pump ASMmCFjh5aWsF5WUTUw86dU3BKxmormM69kq48scpump HpKwoqZhkj6d9rsAA7z4YLwg6cyigEnR4Vk8NxDyQrjV 9uziz9LbnwZEwtChAC614hp3LXNUk2fcGAkYjCwqpump B6WrSLSVbF5iG5CTaRLp6U8yy8b9cspUXithjda3REAL 5p67byyQ9kQWmaWLd1GZwE3sAyhTW8UdCGqkvgh6zrKZ',
      'EamKUccsfTiDM9448CxPxVdBgSDyBKNoK6R4jBWfpump Bu285zDv4vbt7zMVvQkGiecLu1m7nog9bpZXjeyJpump EKjdkz5igA2ByqoX5HNLn8B8MThJ8SURvvgRAqzcpump 7m45zGzRCEbsq5PURCvLbq9oVCbKpLe3RVaUfXjcpump EaVgE4Rrqh15vFX4jYgGJzbs48jWNqZ3vRnhAe7jpump 8raQ5kYTCxNq9a6T4x92WQMKE6mAHnuuXpUJ5FuYpump',
      '3r9GPXC3pMv7Aokryh28VUKD7thocWhEZjxT7eUZAxvr 3umn1nKMJHoGpK3GydHodpEb3vcma6G7vdErE8B8pump 6gFZBiQyeDTLc34dS3y3NRHxu7bkxnZ3f7R82stvpump A4jXnWk1rDRDth6HmDASi45c89n1AguTHivAQPTVpump FbUXRcAWbnyfNYT11nc4BaZxHEJ8VABiPwyfwanbpump GC1tp5YNB8nkhwCWfVLAn1i4H5Kj525hifDbd9fapump',
      '9Dzopvz8Y9pSByD5o77MDZkPqiNwyUqsRGHSSy2Jpump 6v1kBSPzK2LCA3hzLv7WNMsgEF735nTSLBwgQ15bpump 41CecU4A4P6GDSndyzFLqAZNMxgYXFommBbSDWaipump HDpzFc2YGdLihoyhTwdV65rLBDJ1ChQF1ijLyy9Rpump 82mseLFauphc2yutbaDGgViahquJ1jGVLpyof99xpump iBJQjPGUxwPoiumBMPKRoXsoeh36L8P498z4PwFpump',
      'GMAp6RvRSPjcDH6ztoYizS8eqzGmc7cfn1EbrVd3pump Bnxt5x6cdhm53gUizGDVtzfY8TscKBhsS6E1NXUJpump v4GK8f24ZJJa5qLoTJ4mJ5d6jsNUXHScwGaRHdfpump HrkugCbWtaZ5Kf6eb7ejRSPtfrJxBqJEwTQSHQQgpump FryQiSLqU7NfPvpQJRiYrVuvRRW66uB4FLorrKmjpump 3pGmCpDCr2B6cZFhFJFtLrcMCadMvjV4dB9UGJyNpump',
      'UqykpkcS7GHaJzw1pXfGy5t65KjS68tZtLeWpSHpump 95NAbTyZopHGJK9TuisJZUHKAZSqRoSB3JPfqAqHpump baQxEuzMJ69RExbkCGLSrdSueWXCfp4tbi4nKZQpvoy QaHANxvNq5Tfkq1EHAQ6cUd15xw7kukBQgkJHjMpump 3K6EUFoAE8zngTFMfPavqcMFhDqYTRemoaXYAjNPpump BkHP1Y3zYjcVfMeDNNZL9Av1Lo65nwAtmVdCCY27pump',
      '77gLMe1DMax8pgjGwQYrm5DBGYzLWtiBTMQxM9Jcpump 5fttpHy4oaTsU42px1FgYXrHdcGsxdbRCAP1DCHspump CPH8CiCAx3fBe4qDiBAX3Jkd7kYoj6jXzZ6Dxwcnpump FScg2SAUTF645h6RhtBS5icytr7jKcfq3UDhXAfspump F7XVrC1i2zhS8i2V7VP9g3q4dPDELGwN7vWpK2vpvKco 8M9fWjuU6ZzG5YPcP1pfrcy9Bu6iLq87dNZ3uAqhZzPt',
      '94ygGubtS2jZewsuPd13Gqfj4Wi3mh8iGGDpDSYzero EDi5uZ7tYqUHJBHHTc8wvGYCAhT8oiaYLFBsjmaKdV6N 9kYthcejuf6bnhEbDczPGQrDn6SC9LvgyYR2NnouDwr5 6cSsaPiTooJhLB1vWnFeXTYtJW2xuvY743Fm4LNXuEoJ FQf6tBeSWbiUYt5nQq3mVywGRFs2a8vNR5jqmNPfLoat J5KaoFZDRNa2Z1jj2Un9WgUcpmJifhhRAZqAPJVzpump',
      'FUFu74Q3MM1Jwo1sR2SWyv8Fycn7zUXFxirtuXPaHqKo FXbv8ApLq3d5rfpxorjhuvJZMpXT7DjbTpiPCP31Zray AMpUd9GTQa3MdGK98iBkihW6k4iZviAtmgMgzJYdeipT 7jpc4ZZpDQLiWMYFZwKupUBRp8RXcedco5yry2F2FH18 EzZGEoewT3Wm2haLKD2gqAxnKMSdzd5kbCLjxzkDmMDX GtFVAV3oeaq6vMz815e63Mi8YX79ZBkspBcwG8jDnrdm',
      'HDC6QWphg9exEU37UxaggQkCAKeRCs1zABpNNDatbeta DQerAJZdVxBWVkL8Ec6Jg1RLe8PwaGHqq47doFkcXRj 7GafYFE6EPKACMAajtfAt4PsezneFTkcTDe1rfc3aLbS GmEJGqyEjiYaafWsNaP2ZxZbzoKtbaTKHmTgNmapFbkU 5qJ7BGJWjoYm9xrrGjEETaVrYxWpaPq1VprmMYnK65Hy 7vYynd1NmHsuLW815giLfy6t2NjAo6J8916jJzkDEujg',
      '7N7fK9wpN4AxRkHsJoBz58koR8KvibhU7SBBN998qq42 FGCBBYjSWufk5JFTShqT1shi5eFjAWwBBgvuMZErFZza 7m9DSrycLWzR8r2DDdwUaT14ehYToeZ1kuRfdt6MPteH 7hK74mohrBRGpnMF3AYDZnHi3956HKbP2h91TZ9xYoU4 B5aqaiWPaFyQWMg3p3mB6aAfakEW2RMD42VyXFi1ppXp 3KsnkPNfXzn4gRaxnnEqtx7CferLThRNnuhRrG4Gpump',
      '1Sye55UsBM8r8XphB1xfT4wwHRBxkRJpXv14oD7pump GcQCyvEJBVjjVsLHtkudhMksXWfX6ZD5bJxp214opump 2pcwUDVNcL3P1WHRPxj9P7RkW9WYyr2ooBNCKgJ2pump 6ejcswpnVFPGVnupLFxLLCSWYgKRHBr8xAZSAAW6pump 91P1bLfpAhLVtZF4kuwGgKM3qiUZNMCNkZpVPKMcpump 5C4KKKoqkaaxwsWcBTW3G2zrStqzrVwoztgySTmLpump',
      '4NgxkTkpWMa6rztKpdRLGNsRBbNyxx12kn97MvPwpump G4wWqsmXAaadNr1WaQrbjCxhnfmix8ngFTTHg6NEak7E GT8rZKrYFvF5W4uYqRbP8uHPT9FYvHUQ7rRPqKNzpump CaBd78sLYRrWTi2roPburWBkWJwdVRimqvMERYX9pump 5pYhdpmkHPFZh8NqMS18zavQVM88A5jiPvY2Yjeapump AYqrdNmsp2o3EDp37ut9aRdkTx9K8ikvEq4BxDqTpump',
      '7mKix4jHkpq4UN1m7bgJKTS2mdnt9pgTCdkQYGVCY1qQ HMo5Fi1bxtGRo2G1wq5ZP1ZJyBTLxBPnv8GdoEqEpump 5mVaTUuH8JbeHJgtYWV4Cx4iUzzhMW58cQoomthrpump FyGDTJSS1U6F3kgiAxZZAppF1XyzoByg4gTPMcADpump HtQ9pqXYDArs83BP4pkTuPp9q6oaUzn2dPvhVzXQpump 2kv8MjwgrjgCYYnY8XRYqvCwog1odwvY1qcya943pump',
      '2kAjj49K2bWnzDfZ8LQ7XrmFRWdovJyi8nC6NVV1pump 8svfExWi5beeCMEw7qJcyESWjGnstBtacJ4NjECzpump huHhXbnaDe8fq5YCoGjbr6DMnimx8KFpmKy2Q1RA8QJ 8iu7yisu8jM2DHbnqWBgGvC3MP8XvWNgChTkaUCTpump Br4QcT2XfmacEEvdxVE1CupJyU868HjPE7qfw7fDpump E34jN7HCA9HMxicogDF2pp46TxKJHRZqPDtZYJfyuzV1',
      '12QViARZuCwnvpKxMf7LnWrHVrnwHoKNV8KJhH6wpump DkFDnFWQotBeCi5nGqg4S8D2xpYYCEY1hAJTXN4kpump 2U43DjrKviNnAthu3KtqMwqSPbi3w37usk6YSMPUhhYr AYRZEmGgDH9xzu9uHyVX8qi5zSzTYmpaBkQnZ97spump EyLykxEJvnBZBgHHDLF4Mqx9AaZcEwWSSBdGvuVspump 9f8hKnnu4aJ3bfaX9ecaga1ozS23xRqbCxVmY18dpump',
      'Dkbos6U52J1Qoy2qi6hH5eaZ7HRMmmxuyMupNufApump EFUXB51cysVms5T4Qc8h8xGJL8CVGLKv3UHgDSLsguYU CN8tC8gLJeDR7npEh9RUx5oKZBw49rRVn51Sq2qApump 5DWneVX4nvMG1fLEfaXrdkbBZi4iRW8zi4onTpM9pump 7xJyitSgMkx9uM9Wxsc5bukhXaeRah7W4LwkL3nWkbH5 A6E6mZsjUaSMRfcwrvRAwVoyMB8oqo9qm2BUDmEA5P4W',
      'PuT46cMoJyZVhmHE1R3bgrb5qNsN6X4Evg4AmQvzero CEEB4eAQod7Vj8V5WZczJX93r1DtgpYCahb651e4pump 5mvmiqDTDRu6UEyo3ux8MMsYZyd4SD77UiEJ4BHApump B66mwvBbt3SSvPGN5GZE8vYX4RxB6LHdW1znJUDfBGj9 39ERPhg3bdBDuAR8xAFv8Xed6KhksqXedXjjHaquzxnW 8mmg5nj8ertrGmTWLFiWZxS5aLUJFTrE4jYTaZoafart',
      '8c62WBM3tiPLAHA5opCoFwFiFMvrEvoEDwAzqqhLTHiC B43vdHnvtyB4b1jhBwFTAwCvG9apTM8QZtcwEufpump 5baTSAMVEeoLYGtXwJdTDTR9UFQSptUwQU6mzhXcpump 6tVpgXm3HdkSEKeSV5WbZMody75DtUfUqefoF77Npump 6Kv1B8RoZ68dfRcJAeCFfx5EaEqnzVLGQJ2VpjJwpump 6Bz1K67hhZopPghj7oZTxMkWFR3ELzS3uouh73z6pump',
      'AUf3HkHfE4wvu5j3HxTbXEAp1ys9o4oD3N9szZmYpump BpAtibYRbP89qSKj1ChzXruWeMqwMoo7AwqHMqeRFUQy 6MYNQANFzhWaBkTtLQiueWNmjwL4idZoEhMbiWwFpump 7hGMcQBks4GxayfNbQq3YTV7s13bsmAq9qbU5sDapump 4vT3e1wB8QVfs3epV79AfKhBvLok21yaT9rLVK3Qpump AtRy3tjEW5AQdu1nAShFKJMmMZsQb81ZwW9eutVSpump',
      'GuaF9zGJxDPC9GeyJVg13E2ACuRuyoyZnQHKnzv8uUnd 21CGyqhaXbMdkjMcneHsmQt6ys8pP37ZzKub1qMtpump H232cTCSg3LyuD2Ghs8GTyXBEcMoJ2mYScQGZW8rKoxn 28VoCrUHLS21ELWhLKqrD6Mc8KvCEFGutUDcXN3xpump 43hzEaxAyfaYg6TrhEphYiRGxtqtAC6i9vvWfiFypump EbWijc1Z1voTc3hXSMNK3kk7o2csSwWdqw9zSxNYpump',
      '3MUg38AY8Fc3piwH1u8zUy6C2J4F6J8CfoGbRryfpump c2ckeQsrPBJzuHaWg4snmEm8C773pTzvc6UQ4Dvpump HQb4xp2KnLaZLgtm6Lr4jt8FJ4kQwAtYrptb2X2ipump 2jez1bht7PAnzmoMdX36hY5VsYs2NtCdayo7Gugbpump 5JM8Dcp7Z8dqhv5aHdrghJmZETyASzWioNRSefhkZTFS FN2CShsSWF6UHiHtru8DKoA4aeNWK3GGYSaZCvSWvwDi',
      '28U2zj9fCtF1k61iRJrKPPPpyjikrBibJ83APNqepump 5TdcFD99EEKUg2j9XyqxUZpn4bwznteRWVaTraA5pump FfAC7sJaBMpQmGxQa6ziuCDGPdVbie9biqGi1phcrSAq 9aLC1p2fLXjRP9ss5qEuAa5Mcx85LGSiNHTNy4pPXUKy 4PaBpgiDEyfU9BnMVfuk9HNSd9bCdGnm4LdF22cTpump 2aBtjzYf7kbyjSgbaK6XZwQwJhsUDRaVWKNZLM1WakH5',
      'H6MAPZvqZeAAa8prjsJyfvuL8ncqowocYdCe5UYpnERb B7zZWaYGKRvkvFrEZR4tawfKQo5FHpbgLtzFei13KhZP DDMNY6WYDQGH5BM5yKb3p6vHx1cKwaVigAS6BXYCS6Z3 65uM2TRhJCJmFfKwY7mUPGGgpohRoPbvxZK3ZZBbrPi5 4JkrvS6heDQvXMQE43NSEoquVimHaf2QQdfrUHPtFMNp Ewv6bxyUveR2UaaM2ZxuL3iZC6atqX457Uv1HuCYpump',
      'ApX3iYSW6LvNRfmjii9EWQehMHUK7DdHZJNdUYKypump 6eqwP75VSQBphDD61H6gPu9afTcaUSQywTWq9Pgppump 2ZTZkvMdBD6mLNRcbGXsJ97egLmX9tPWRLYsWxYzpump 4MW94JGCYauUXX7PmrQUTBsAKK8L3gWEHsrPmsUfpump Hpphh88aDbcXPcwM54heKcEhYqomJjse2AAh8S1npump EiM3h4mnZR9xuWysArnUSJoR577gWNxDfY2QLFTYpump',
      '59ZDQGCSnABkmSHx5WZNQ2hR1NfK5q8nFYxxMwgcpump 8Tb6GxQByqYfq9R4rh2F5hYPVkNtrsDERMmWXBtFpump 4Af7NdNnJpb5zV872gJUiEx1wMYZk93fh5nFCymFpump 7W1deGGVW6H6sPYXdCDwUYHsFs5c1qnLMs49Z1B3kEbS C1CATjnXhzrbL3iJ9AmBhBcMogSdEFfoSTcb8a2Mpump BRQwnidVGUhwxVcd8iyWe45hRfF95iKBumsLk1hLpump',
      'AVkKB8uX67k1UMHjx9MbmfcY65dGKWLYPxkUb6AXPDRx hW4D49PnPukMcpU26pKAU9Xm4SZshneC7WvN3fRpump Di9nv6edxX1hPfE9vuaHBVRvhJWyhn1d4ao6vNXHrU31 2zarg9Btxf2fzYkvZwnLCs6zm5tatmrYbQrijnEbpump HYgV18ZKQVCwkgPUWtX3qmikq8uSZvVgzciXcADKpump yGBgxLUUDyaLB2yHmLQZV2H72bRtNK7b6SQjc7zpump',
      'EPLiVMvMQ47dwEZBxoMVqfSVEdf5HrzzcFACSJBJBBBB AevQraDZtzR9LWxZcmJMiKGqHHWW9JMbfy4ihqpNpump HScgBMFKFLQnN3LkU4mBmDTfrSiwzRzGT3ZM5a3apump BBMpZ9mse6hiG2SyWVBSgZFwNqRQSoZ8PaarMzvZpump GdYt524L1XmzqKo8eMgZrFvCxNeSBpengCRRcVGrwM5o HHrZEXcGnhepEtSE43RQXNK6u1W4rAWHy6RMqcwuyAvi',
      '8iw7ZB8ykVfQKbbBzWS18TGdNFbu9JCL14yQgMvSBAGS 3o5hWZeZ9qgZyHPvD8mxCknTnakbaFYukMTcoD5H3Kbk nHx2gkYXwGW7gkKQyRqButjdJk3gWd41BovR9rWpump 6WLvAcdtSW2yixsJ96tWB3DGHbgQXL2zHrVMFZsmpump 9X3DR7dsDtXPLNKbEe7w5iebYQsyYsGGJaFNUWnhpump 6dULNa8LGuqRSbK4A3Vjn97ei47hTrM67nKb5UrMhkHS',
      '2TsLpVnFWAWnPt9XkoqqFomS6CSFPrsj3oXeeRdfpump HeSRqgFdkU7fejEDQZWkPnT1unyvKqy2iDuQa6gBpump GyNu9snmc8t91iUSxXqgstnUXHpd6vjkAwNZnfu9onhG RC4Ji9VCWrPASFwFv9kHZcKPZENKrj4hg6JVEGwpump 9kNq1ruHeor6pY92AjcoC5RJxozSMvnuBfMX59GQpump HxTGBE2kV2K59GCCFuma9n7geFRYG2YyL4jvu941pump',
    ].join(' '),
    hiddenDev: '6wGEJf7nGPRgUqKoxgfKx6q443MoGmGKSu5Kw4F3UD9x E1hu6KhT4CERj2b5tpWcF5jZxFhWHR5FUdKqYjDLaxjW 6UwXahSnShqtvaug1reDc7AoW8d2ck276cgV5qNUfYYY E82PSUDW1PBJk4kRjUX4H2jStoGoivY8Jpa4ht4rKBBj',
  }
  // Axiom protocol names -> Jupiter launchpad keys (the rest are DEX pools Jupiter's launchpad lists never hold, or pads Jupiter doesn't list)
  const AX_PAD = { Mayhem: 'pump.fun-mayhem', 'Pump V1': 'pump.fun', Bonk: 'letsbonk.fun', 'Meteora DBC': 'met-dbc', Bags: 'bags.fun', Believe: 'Believe', 'Jupiter Studio': 'jup-studio', Moonshot: 'moonshot', Boop: 'boop', LaunchLab: 'raydium-launchlab' }

  // ---------------------------------------------------------------- launchpads (Jupiter's keys)
  const PADS = [
    ['pump.fun', 'Pump', '#58d68d'], ['pump.fun-mayhem', 'Mayhem', '#ff6b6b'], ['met-dbc', 'Meteora DBC', '#f2753a'], ['letsbonk.fun', 'Bonk', '#f6a53c'],
    ['raydium-launchlab', 'LaunchLab', '#8a7dff'], ['bags.fun', 'Bags', '#35d07f'], ['Believe', 'Believe', '#e8e8e8'], ['jup-studio', 'Jup Studio', '#c7f284'],
    ['moonshot', 'Moonshot', '#dfff70'], ['boop', 'Boop', '#63b6ff'], ['stonkfun', 'StonkFun', '#6fd3ff'], ['heaven', 'Heaven', '#f5e6a8'],
    ['dubdub', 'Anoncoin', '#b0b0b0'], ['time.fun', 'time.fun', '#ff9ad5'], ['cook.meme', 'cook.meme', '#ffb36b'],
  ]
  const PADMAP = new Map(PADS.map((p) => [p[0], p]))
  const LOGO_FILE = { 'raydium-launchlab': 'Raydium.svg', dubdub: 'dubdub.webp', ego: 'ego.webp', revshare: 'revshare.webp', herefun: 'herefun.webp', trench: 'trench.webp', soar: 'soar.webp', ember: 'ember.webp', 'cults.fun': 'cults.fun.png', indiefun: 'indiefun.png', sendshot: 'sendshot.png', tknz: 'tknz.png' }
  const padLogo = (k) => k === 'pump.fun' ? '/assets/venues/pump.png' : k === 'met-dbc' ? '/assets/venues/meteora.svg' : k ? 'https://jup.ag/logos/launchpads/' + (LOGO_FILE[k] || k + '.svg') : ''
  const padName = (k) => PADMAP.get(k)?.[1] || k || 'Unknown'
  const padColor = (k) => PADMAP.get(k)?.[2] || 'rgb(var(--acc-rgb))'
  const STREAM_PAD = { pump: 'pump.fun', 'meteora-dbc': 'met-dbc', bonk: 'letsbonk.fun', launchlab: 'raydium-launchlab', raydium: 'raydium-launchlab' }

  // ---------------------------------------------------------------- settings
  const RANGES = ['mc', 'vol', 'hold', 'age', 'bc', 'top10', 'dev', 'snip', 'fees', 'traders']
  const DEF_F = () => ({ pads: [], padsOff: [], kw: '', ex: '', ...Object.fromEntries(RANGES.map((k) => [k, ['', '']])), soc: { x: false, web: false, tg: false }, dexPaid: false, priced: false })
  const padsOffOf = (l) => [...new Set((l || []).map((p) => AX_PAD[p]).filter(Boolean))]
  const AXF = {
    new: () => ({ ...DEF_F(), ex: AXIOM.newPairs.excludeKeywords.join(', '), padsOff: padsOffOf(AXIOM.newPairs.protocolsOff) }),
    final: () => { const a = AXIOM.finalStretch; return { ...DEF_F(), age: ['', String(a.ageMaxMinutes)], fees: [String(a.feesMinSol), ''], vol: [String(a.volumeMinUsd / 1000), ''], traders: [String(a.botUsersMin), ''], mc: [String(a.marketCapMinUsd / 1000), ''], priced: true } },
    grad: () => { const a = AXIOM.migrated; return { ...DEF_F(), age: ['', String(a.ageMaxMinutes)], fees: [String(a.feesMinSol), ''], vol: [String(a.volumeMinUsd / 1000), ''], traders: [String(a.botUsersMin), ''], mc: [String(a.marketCapMinUsd / 1000), ''], padsOff: padsOffOf(a.protocolsOff), priced: true } },
  }
  const SHOWS = [['mc', 'Market cap'], ['vol', 'Volume'], ['fees', 'Fees paid'], ['tx', 'Transactions'], ['hold', 'Holders'], ['traders', 'Traders'], ['soc', 'Socials'], ['devc', 'Dev creations'], ['devm', 'Dev migrations'], ['top10', 'Top 10 holders'], ['dev', 'Dev holding'], ['snip', 'Snipers'], ['ins', 'Insiders'], ['bund', 'Bundlers'], ['dex', 'Dex paid']]
  const DEF_COLS = () => ({ new: { q: '', hid: false }, final: { q: '', hid: false }, grad: { q: '', hid: false } })
  const DEF = () => ({ v: 2, wal: '', layout: 'cols', one: 'new', tab: 'pulse', compact: AXIOM.display.useCompactLayout, circle: AXIOM.display.useCirclePFP, showHidden: AXIOM.display.showHiddenPulseTokens, sound: false, flash: false,
    show: Object.fromEntries(SHOWS.map(([k]) => [k, true])), col: DEF_COLS(), finalAt: 70,
    f: { new: AXF.new(), final: AXF.final(), grad: AXF.grad() }, sort: { new: 'age', final: 'bc', grad: 'grad' },
    trend: { tf: '1h', cat: 'toptrending', pad: '', sort: {} } })
  const S = (() => {
    const d = DEF()
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || '{}')
      if (s.v !== 2) return { ...d, wal: s.wal || '' }   // v1 settings: keep the wallet, the rest starts from the Axiom preset
      const col = DEF_COLS(); for (const k of Object.keys(col)) { col[k].q = s.col?.[k]?.q || ''; col[k].hid = !!s.col?.[k]?.hid }
      const f = {}; for (const [k] of COLS) f[k] = { ...DEF_F(), ...(s.f?.[k] || d.f[k]) }
      const { amt, ...rest } = s; void amt   // quick buy left Trenches (user 2026-12-22): its amount is dropped
      return { ...d, ...rest, show: { ...d.show, ...s.show }, col, f, sort: { ...d.sort, ...s.sort }, trend: { ...d.trend, ...s.trend } }
    } catch { return d }
  })()
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} }
  if (S.v === 2) save()   // a v1 / first visit starts from the Axiom preset: keep it

  // hidden coins / devs / keywords (like Axiom's hide, plus devs and words); the owner's Axiom lists come in on first use
  const H = (() => {
    let h = null; try { h = JSON.parse(localStorage.getItem(HKEY) || 'null') } catch {}
    if (!h || !h.v) h = { v: 1, ca: AXIOM.hiddenCa.split(/\s+/).filter(Boolean), dev: AXIOM.hiddenDev.split(/\s+/).filter(Boolean), kw: [], from: 'axiom' }
    return { ca: new Set(h.ca || []), dev: new Set(h.dev || []), kw: (h.kw || []).map(String) }
  })()
  const hsave = () => { try { localStorage.setItem(HKEY, JSON.stringify({ v: 1, ca: [...H.ca], dev: [...H.dev], kw: H.kw })) } catch {} }
  try { if (!localStorage.getItem(HKEY)) hsave() } catch {}   // the owner's Axiom lists, kept from the first visit
  const hiddenWhy = (t) => (H.ca.has(t.m) ? 'coin' : t.devAddr && H.dev.has(t.devAddr) ? 'dev' : H.kw.length && H.kw.some((w) => (t.name + ' ' + t.sym).toLowerCase().includes(w)) ? 'keyword' : '')

  // ---------------------------------------------------------------- formatting
  const fN = (n) => {
    const a = Math.abs(n)
    if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e11 ? 0 : a >= 1e10 ? 1 : 2) + 'B'
    if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2) + 'M'
    if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e5 ? 0 : a >= 1e4 ? 1 : 2).replace(/\.0+$/, '') + 'K'
    return a >= 100 ? Math.round(n) + '' : a >= 1 ? n.toFixed(a >= 10 ? 1 : 2).replace(/\.0+$/, '') : a > 0 ? n.toPrecision(2) : '0'
  }
  const fU = (n) => (n == null || !isFinite(n) ? '—' : '$' + fN(n))
  const fI = (n) => (n == null || !isFinite(n) ? '—' : n >= 1e4 ? fN(n) : Math.round(n).toLocaleString('en-US'))
  const fP = (n) => (n == null || !isFinite(n) ? '' : (n >= 10 || n === 0 ? Math.round(n) : n.toFixed(1)) + '%')
  const fS = (n) => (n == null || !isFinite(n) ? '—' : n >= 100 ? Math.round(n) + '' : n >= 1 ? n.toFixed(2).replace(/\.?0+$/, '') : n >= 0.01 ? n.toFixed(3).replace(/0+$/, '') : n > 0 ? n.toPrecision(2) : '0')
  const fAmt = (n) => String(+(+n).toFixed(4))
  const fAge = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? s + 's' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : s < 86400 * 60 ? Math.floor(s / 86400) + 'd' : Math.floor(s / 86400 / 30) + 'mo' }
  const red = (v, lim) => (v == null ? '' : v >= lim ? 't-r' : 't-g')   // Axiom's two-tone pills
  const short = (a) => (a ? a.slice(0, 4) + '…' + a.slice(-4) : '')
  const xHandle = (u) => { const m = /^https?:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/?(?:\?.*)?$/.exec(u || ''); return m && !/^(i|home|search|intent)$/i.test(m[1]) ? m[1] : '' }

  // ---------------------------------------------------------------- the token store
  const T = new Map(), dirty = new Set()
  const stat = { streamNew: 0, jupNew: 0, delays: [], srvDelays: [], jupDelays: [], polls: 0, pollErr: 0, enrich: 0, updates: 0, start: now(), opens: 0 }
  function blank(m) { return { m, name: '', sym: '', icon: '', lp: '', created: 0, seen: now(), touched: now(), bc: null, grad: false, gradAt: 0, mc: null, mcSol: null, liq: null, vol: null, buys: null, sells: null, traders: null, chg: null, hold: null, top10: null, dev: null, snip: null, ins: null, bund: null, bots: null, devMints: null, devMig: null, fees: null, x: '', web: '', tg: '', dexPaid: false, devAddr: '', organic: null, quote: '', uri: '', j: null, srcS: false, srcJ: false, full: false, enrAt: 0, devTok0: 0, sus: false, pulse: false } }
  const set = (t, k, v) => { if (v === undefined || v === null || (typeof v === 'number' && !isFinite(v))) return; if (t[k] !== v) { t[k] = v; return true } }
  function fromJ(a, cat) {
    if (!a?.id) return null
    let t = T.get(a.id); const fresh = !t
    if (!t) { t = blank(a.id); T.set(a.id, t); if (cat === 'recent') { stat.jupNew++; const c = Date.parse(a.firstPool?.createdAt || a.createdAt); if (c && now() - c < 120000) stat.jupDelays.push(now() - c) } }
    const au = a.audit || {}, st = a.stats24h || a.stats6h || a.stats1h || a.stats5m || null
    let ch = fresh
    ch = set(t, 'name', a.name) || ch; ch = set(t, 'sym', a.symbol) || ch; ch = set(t, 'icon', a.icon) || ch
    ch = set(t, 'lp', a.launchpad || a.metaLaunchpad || t.lp) || ch
    const c = Date.parse(a.firstPool?.createdAt || a.createdAt); if (c) ch = set(t, 'created', c) || ch
    if (a.bondingCurve != null) ch = set(t, 'bc', Math.max(0, Math.min(100, a.bondingCurve))) || ch
    if (a.graduatedPool || cat === 'graduated') { ch = set(t, 'grad', true) || ch; ch = set(t, 'gradAt', Date.parse(a.graduatedAt) || t.gradAt || c) || ch; t.bc = 100 }
    const mc = a.mcap ?? (a.usdPrice && a.circSupply ? a.usdPrice * a.circSupply : null)
    ch = set(t, 'mc', mc) || ch; ch = set(t, 'liq', a.liquidity) || ch
    if (st) { ch = set(t, 'vol', (st.buyVolume || 0) + (st.sellVolume || 0)) || ch; ch = set(t, 'buys', Math.max(st.numBuys ?? 0, t.buys || 0)) || ch; ch = set(t, 'sells', Math.max(st.numSells ?? 0, t.sells || 0)) || ch; ch = set(t, 'traders', st.numTraders) || ch }
    ch = set(t, 'chg', a.stats24h?.priceChange) || ch
    ch = set(t, 'hold', a.holderCount) || ch; ch = set(t, 'top10', au.topHoldersPercentage) || ch; ch = set(t, 'dev', au.devBalancePercentage) || ch
    ch = set(t, 'snip', au.sniperPct) || ch; ch = set(t, 'ins', au.insiderPct) || ch; ch = set(t, 'bund', au.bundlerStats?.holdingPct) || ch; ch = set(t, 'bots', au.botHoldersPercentage) || ch
    ch = set(t, 'devMints', au.devMints) || ch; ch = set(t, 'devMig', au.devMigrations) || ch; ch = set(t, 'sus', !!au.isSus) || ch
    ch = set(t, 'fees', a.fees) || ch; ch = set(t, 'x', a.twitter || '') || ch; ch = set(t, 'web', a.website || '') || ch; ch = set(t, 'tg', a.telegram || '') || ch
    ch = set(t, 'dexPaid', !!a.dexPaidAt) || ch; ch = set(t, 'devAddr', a.dev || t.devAddr) || ch; ch = set(t, 'organic', a.organicScore) || ch
    t.j = { ...(t.j || {}), ...a }; t.srcJ = true; t.touched = now(); if (cat === null) t.full = true
    if (cat === 'recent' || cat === 'final' || cat === 'graduated') t.pulse = true
    if (ch) { dirty.add(t.m); stat.updates++ }
    return t
  }
  let backlog = false   // the stream sends its last creates first when it starts: not counted in the delay figures
  function fromS(x) {
    if (!x?.mint) return null
    let t = T.get(x.mint); const fresh = !t
    if (!t) { t = blank(x.mint); T.set(x.mint, t) }
    t.srcS = true; t.pulse = true; t.touched = now()
    if (fresh) { stat.streamNew++; if (x.t && !backlog) { stat.delays.push(Math.max(0, now() - x.t)); if (x.seen) stat.srvDelays.push(Math.max(0, x.seen - x.t)) } }
    t.name ||= x.name || ''; t.sym ||= x.symbol || ''; t.uri ||= x.uri || ''
    t.lp ||= STREAM_PAD[x.pool] || (/bonk/i.test(x.pool || '') ? 'letsbonk.fun' : /dbc|meteora/i.test(x.pool || '') ? 'met-dbc' : 'pump.fun')
    t.created ||= x.t || now(); t.quote ||= x.quote || ''
    if (x.vTok && t.bc == null && /pump/.test(t.lp)) t.bc = Math.max(0, Math.min(100, (1 - (x.vTok - 279.9e12) / 793.1e12) * 100))
    if (x.mc && t.mc == null) { t.mcSol = x.mc; if (solUsd()) t.mc = x.mc * solUsd() }
    t.devAddr ||= x.creator || x.dev || ''
    if (x.devTok) { t.devTok0 = x.devTok; if (t.dev == null && x.supply) t.dev = (x.devTok / x.supply) * 100; if (t.hold == null) t.hold = 1; if (t.buys == null) t.buys = 1; if (t.sells == null) t.sells = 0; if (t.vol == null && x.devSol && solUsd()) t.vol = x.devSol * solUsd() }
    dirty.add(t.m)
    if (fresh && /\/ipfs\/|ipfs\.io|pinata|pump\.fun/.test(t.uri) && !t.icon) metaQ.push(t.m), metaPump()
    return t
  }
  // a pump.fun coin's metadata JSON (picture + socials) for the seconds before Jupiter lists it
  const ipfs = (u) => String(u || '').replace(/^https?:\/\/(?:ipfs\.io|cloudflare-ipfs\.com|gateway\.pinata\.cloud|dweb\.link)\/ipfs\//, 'https://pump.mypinata.cloud/ipfs/')
  const metaQ = []; let metaRun = 0
  function metaPump() {
    while (metaRun < 4 && metaQ.length) {
      const m = metaQ.shift(), t = T.get(m); if (!t || t.icon || !t.uri || now() - t.created > 120000) continue
      metaRun++
      fetch(ipfs(t.uri), { signal: AbortSignal.timeout(5000) }).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (!j || typeof j !== 'object') return
        let ch = false
        if (!t.icon && typeof j.image === 'string' && /^https?:/.test(j.image)) { t.icon = ipfs(j.image); ch = true }
        if (!t.x && typeof j.twitter === 'string' && /^https?:\/\/(x|twitter)\.com\//.test(j.twitter)) { t.x = j.twitter; ch = true }
        if (!t.web && typeof j.website === 'string' && /^https?:/.test(j.website)) { t.web = j.website; ch = true }
        if (!t.tg && typeof j.telegram === 'string' && /^https?:\/\/t\.me\//.test(j.telegram)) { t.tg = j.telegram; ch = true }
        if (ch) { dirty.add(t.m); kick() }
      }).catch(() => {}).finally(() => { metaRun--; metaPump() })
    }
  }

  // ---------------------------------------------------------------- filters
  const kws = (s) => String(s || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean)
  const inR = (v, r, unknownOk) => { const lo = num(r?.[0]), hi = num(r?.[1]); if (lo == null && hi == null) return true; if (v == null) return lo == null && unknownOk; if (lo != null && v < lo) return false; if (hi != null && v > hi) return false; return true }
  const ageMin = (t) => (now() - (t.created || now())) / 60000
  const K = (v) => (v != null ? v / 1000 : null)
  function pass(t, F) {
    if (F.pads?.length && !F.pads.includes(t.lp)) return false
    if (F.padsOff?.length && F.padsOff.includes(t.lp)) return false
    const k = kws(F.kw), e = kws(F.ex), hay = (t.name + ' ' + t.sym).toLowerCase()
    if (k.length && !k.some((w) => hay.includes(w))) return false
    if (e.length && e.some((w) => hay.includes(w))) return false
    if (F.priced && t.mc == null) return false
    // a coin seen only in a list row (not yet in full) passes the ranges it can't answer, until its full row arrives
    const ok = !t.full
    if (!inR(K(t.mc), F.mc, false) || !inR(K(t.vol), F.vol, ok) || !inR(t.hold, F.hold, ok) || !inR(ageMin(t), F.age, true) || !inR(t.bc, F.bc, false)) return false
    if (!inR(t.top10, F.top10, true) || !inR(t.dev, F.dev, true) || !inR(t.snip, F.snip, true) || !inR(t.fees, F.fees, ok) || !inR(t.traders, F.traders, ok)) return false
    if (F.soc?.x && !t.x) return false; if (F.soc?.web && !t.web) return false; if (F.soc?.tg && !t.tg) return false
    if (F.dexPaid && !t.dexPaid) return false
    return true
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const nActive = (F) => { let n = 0; if (F.pads?.length) n++; if (F.padsOff?.length) n++; if (F.kw) n++; if (F.ex) n++; for (const k of RANGES) if ((F[k]?.[0] ?? '') !== '' || (F[k]?.[1] ?? '') !== '') n++; if (F.soc?.x || F.soc?.web || F.soc?.tg) n++; if (F.dexPaid) n++; if (F.priced) n++; return n }
  // the same filter as Jupiter request fields
  function serverF(F, tf) {
    const o = { timeframe: tf }
    const r = (k, lo, hi, mul = 1) => { const a = num(F[k]?.[0]), b = num(F[k]?.[1]); if (a != null) o[lo] = a * mul; if (b != null) o[hi] = b * mul }
    if (F.pads?.length) o.launchpads = F.pads
    r('mc', 'minMcap', 'maxMcap', 1000); r('vol', 'minVolume' + tf, 'maxVolume' + tf, 1000); r('hold', 'minHolderCount', 'maxHolderCount'); r('age', 'minTokenAge', 'maxTokenAge')
    r('bc', 'minBondingCurve', 'maxBondingCurve'); r('top10', 'minTopHoldersPercentage', 'maxTopHoldersPercentage'); r('dev', 'minDevBalancePct', 'maxDevBalancePct'); r('fees', 'minFees', 'maxFees')
    const k = kws(F.kw).slice(0, 5), e = kws(F.ex).slice(0, 5); if (k.length) o.searchInclude = k; if (e.length) o.searchExclude = e
    if (F.soc?.x || F.soc?.web || F.soc?.tg) o.hasSocials = true
    if (F.dexPaid) o.onlyDexPaid = true
    if (F.priced && !(o.minMcap > 0)) o.minMcap = 1   // Jupiter leaves out the coins it has no price for
    return o
  }
  let query = ''
  const matchQ = (t, q = query) => { if (!q) return true; const s = q.toLowerCase(); return t.m === q || t.m.toLowerCase().includes(s) || t.sym.toLowerCase().includes(s) || t.name.toLowerCase().includes(s) }
  const colOf = (t) => (t.grad ? 'grad' : (t.bc ?? 0) >= (S.finalAt || 70) ? 'final' : 'new')
  const SORTS = { age: ['Newest', (a, b) => b.created - a.created], bc: ['Bonding %', (a, b) => (b.bc ?? 0) - (a.bc ?? 0) || b.created - a.created], grad: ['Just migrated', (a, b) => (b.gradAt || b.created) - (a.gradAt || a.created)], mc: ['Market cap', (a, b) => (b.mc ?? -1) - (a.mc ?? -1)], vol: ['Volume', (a, b) => (b.vol ?? -1) - (a.vol ?? -1)], hold: ['Holders', (a, b) => (b.hold ?? -1) - (a.hold ?? -1)] }

  // ---------------------------------------------------------------- icons (one inline sprite, shared with coinpage.js as #trxi-<name>)
  const ICONS = {
    hold: '<path d="M8.5 11a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5ZM2.75 19.5c.6-3.2 2.9-5 5.75-5s5.15 1.8 5.75 5M15.5 4.8a3.2 3.2 0 0 1 0 6.1M17.6 14.7c1.9.6 3.2 2.3 3.6 4.8"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.8 20c.7-3.7 3.5-5.8 7.2-5.8s6.5 2.1 7.2 5.8"/>',
    top: '<path d="M4 19.5h16M6.5 16V11M10.5 16V7M14.5 16v-6M18.5 16V5"/>',
    dev: '<path d="M7 14.5h10v4.5a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-4.5ZM7 14.5c-2.4-.3-3.6-2-3.4-3.8.2-1.9 2-3.2 3.9-2.8.4-2.3 2.3-3.9 4.5-3.9s4.1 1.6 4.5 3.9c1.9-.4 3.7.9 3.9 2.8.2 1.8-1 3.5-3.4 3.8M10 17h4"/>',
    crown: '<path d="m3.5 8 4.3 3.6L12 5l4.2 6.6L20.5 8l-1.8 10H5.3L3.5 8Z"/>',
    snip: '<circle cx="12" cy="12" r="7.25"/><circle cx="12" cy="12" r="2.25"/><path d="M12 2.5v3.25M12 18.25v3.25M2.5 12h3.25M18.25 12h3.25"/>',
    ins: '<path d="M5 20.5V10a7 7 0 0 1 14 0v10.5l-2.35-1.6-2.3 1.6-2.35-1.6-2.35 1.6-2.3-1.6L5 20.5Z"/><circle cx="9.5" cy="10.5" r=".9" fill="currentColor"/><circle cx="14.5" cy="10.5" r=".9" fill="currentColor"/>',
    bund: '<path d="m12 3 8 4.2v9.6L12 21l-8-4.2V7.2L12 3Z"/><path d="m4 7.2 8 4.3 8-4.3M12 11.5V21"/>',
    web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5Z"/>',
    tg: '<path d="M20.5 4.5 3.8 11.1c-.9.4-.9 1.6.1 1.9l4.3 1.3 1.6 5c.3.8 1.3 1 1.9.4l2.4-2.3 4.3 3.2c.7.5 1.7.1 1.8-.7L22 5.8c.2-.9-.7-1.6-1.5-1.3ZM8.2 14.3l9.3-6.6"/>',
    x: '<path fill="currentColor" stroke="none" d="M17.75 3.5h3.07l-6.7 7.66L22 20.5h-6.17l-4.83-6.32-5.53 6.32H2.4l7.17-8.2L2 3.5h6.33l4.37 5.78zm-1.08 15.18h1.7L7.4 5.24H5.58z"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>',
    bolt: '<path fill="currentColor" stroke="none" d="M13.4 2.6 4.9 13.2c-.4.5 0 1.3.6 1.3h5.6l-1 6.9c-.1.8.9 1.2 1.4.6l8.6-10.6c.4-.5 0-1.3-.6-1.3h-5.6l1-6.9c.1-.8-.9-1.2-1.5-.6Z"/>',
    filter: '<path d="M4 5.5h16l-6.2 7.3v5.4l-3.6 1.8v-7.2L4 5.5Z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    cols: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9.2 4.5v15M14.8 4.5v15"/>',
    list: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17"/>',
    pause: '<path d="M9 6.5v11M15 6.5v11"/>',
    wallet: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 9.5h18M16 14h2"/>',
    back: '<path d="M14.5 6 8.5 12l6 6"/>',
    shield: '<path d="M12 3.2 5 5.8v5.4c0 4.3 2.9 7.9 7 9.6 4.1-1.7 7-5.3 7-9.6V5.8l-7-2.6Z"/><path d="m9 12 2.2 2.2L15.3 10"/>',
    chev: '<path d="m7 10 5 5 5-5"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', close: '<path d="m6.5 6.5 11 11m0-11-11 11"/>',
    flame: '<path d="M12 21c-3.6 0-6-2.4-6-5.6 0-2.7 1.7-4.4 3.2-6 .8 1.3 1.6 2 2.6 2.3-.3-2.9.7-5.6 3-7.7.4 2.8 1.6 4.4 2.8 5.9 1 1.3 2.4 2.9 2.4 5.5 0 3.2-2.4 5.6-6 5.6Z"/>',
    eyeoff: '<path d="M3.5 12s3-6 8.5-6c1.6 0 3 .5 4.2 1.2M20.5 12s-3 6-8.5 6c-1.6 0-3-.5-4.2-1.2"/><path d="M10 10a2.8 2.8 0 0 0 4 4M4 4l16 16"/>',
    eye: '<path d="M3 12s3.2-6 9-6 9 6 9 6-3.2 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.8"/>',
    devoff: '<circle cx="10" cy="8" r="3.4"/><path d="M3.8 19.5c.6-3.4 3.2-5.4 6.2-5.4 1.2 0 2.3.3 3.2.9M15.5 15.5l5 5M20.5 15.5l-5 5"/>',
    tag: '<path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1l8 8a1.4 1.4 0 0 1 0 2l-7.1 7.1a1.4 1.4 0 0 1-2 0l-8-8Z"/><circle cx="8" cy="8" r="1.4"/>',
    tx: '<path d="M5 8h13l-3.5-3.5M19 16H6l3.5 3.5"/>',
    traders: '<path d="M7 20v-5M12 20V9M17 20v-8M4.5 10 9 6l3.5 3L19 4"/>',
    share: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13"/>',
    star: '<path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.3 7.2 18.9l.9-5.4-3.9-3.8 5.4-.8L12 4Z"/>',
    rocket: '<path d="M13.5 18.5 10 15l-3.5-1 1-3.5c2.5-4.6 6.3-7 11-7 0 4.7-2.4 8.5-7 11l-1 3.5-3.5-1"/><circle cx="14.6" cy="9.4" r="1.6"/><path d="M6.5 17.5c-1 .4-2 1.6-2 3 1.4 0 2.6-1 3-2"/>',
  }
  const ic = (n, cls = '') => `<svg class="trx-i ${cls}" viewBox="0 0 24 24"><use href="#trxi-${n}"/></svg>`
  const SOLM = '<img class="solm trx-sol" src="/assets/venues/sol.svg" alt="SOL">'
  function sprite() {
    if ($('trxSprite')) return
    const sp = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); sp.id = 'trxSprite'; sp.setAttribute('width', '0'); sp.setAttribute('height', '0'); sp.style.position = 'absolute'
    sp.innerHTML = Object.entries(ICONS).map(([k, v]) => `<symbol id="trxi-${k}" viewBox="0 0 24 24">${v}</symbol>`).join(''); document.body.prepend(sp)
  }

  // ---------------------------------------------------------------- CSS (no entrance animations, no transitions: instant like Axiom)
  const CSS = `
.view[data-view="trenches"] { padding-top: 10px; animation: none !important; }
html.trx-on .main { padding-bottom: 0 !important; }
svg.trx-i { width: 14px; height: 14px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.trx-sol { display: inline-block; width: 11px; height: 11px; vertical-align: -1px; margin-right: 3px; }
.trx { --tr-bg: #141418; --tr-hd: #18181c; --tr-b: #26262b; --tr-b2: #2c2c31; --tr-sep: #1c1c20; --tr-h: #19191e; --tr-pk: #ec397a; --tr-g: #2fd189; --tr-r: #f2546a; --tr-a: #f0be5e; --tr-bl: #5aa9ff;
  display: flex; flex-direction: column; gap: 8px; height: var(--trxh, calc(100vh - 110px)); min-height: 420px; font-variant-numeric: tabular-nums; }
.trx *, .trx-pop *, .trx-toast * { transition: none !important; animation: none; }
.trx-top { display: flex; align-items: center; gap: 8px; min-height: 36px; flex-wrap: wrap; row-gap: 8px; }
@media (min-width: 1100px) { .trx-top { flex-wrap: nowrap; } .trx-top > * { flex-shrink: 0; } .trx-top > .trx-q { flex-shrink: 1; } .trx-top > .trx-sp { flex: 1 1 0; } }
.trx-top h2 { margin: 0 6px 0 2px; font: 600 18px/24px var(--ui); color: var(--ink); letter-spacing: -.01em; }
.trx-tabs { display: inline-flex; padding: 2px; gap: 2px; border: 1px solid var(--tr-b); border-radius: 8px; background: var(--tr-bg); }
.trx-tabs button { height: 28px; padding: 0 11px; border: 0; border-radius: 6px; background: none; color: var(--t3); font: 500 13px var(--ui); cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.trx-tabs button:hover { color: var(--ink); } .trx-tabs button.t-on { background: #1c1d21; color: var(--ink); }
.trx-q { position: relative; display: flex; align-items: center; flex: 0 1 260px; min-width: 140px; height: 32px; border: 1px solid var(--tr-b); border-radius: 8px; background: var(--tr-bg); color: var(--t3); }
.trx-q:focus-within { border-color: rgba(var(--acc-rgb), .5); }
.trx-q svg { margin: 0 7px 0 10px; } .trx-q input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: var(--ink); font: 400 13px var(--ui); }
.trx-q input::placeholder { color: var(--t3); } .trx-q kbd { margin-right: 7px; font: 500 11px var(--mono); color: var(--t3); border: 1px solid var(--tr-b2); border-radius: 5px; padding: 0 5px; line-height: 17px; }
.trx-sp { flex: 1; }
.trx-st { display: inline-flex; align-items: center; gap: 6px; font: 500 12px var(--ui); color: var(--t3); padding: 0 4px; white-space: nowrap; }
.trx-st i { width: 6px; height: 6px; border-radius: 50%; background: var(--t3); } .trx-st.t-ok i { background: var(--tr-g); } .trx-st.t-warn i { background: var(--tr-a); }
.trx-ib { height: 32px; min-width: 32px; padding: 0 10px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--tr-b); border-radius: 8px; background: var(--tr-bg); color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; }
.trx-ib:hover { color: var(--ink); border-color: var(--tr-b2); } .trx-ib.t-on { color: var(--ink); border-color: var(--tr-b2); background: #141518; }
.trx-ib .t-wn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 150px; } .trx-ib.t-none .t-wn { color: var(--tr-a); }
.trx-ib .t-wb { color: var(--ink); font-weight: 600; }
.trx-seg { display: inline-flex; border: 1px solid var(--tr-b); border-radius: 8px; background: var(--tr-bg); padding: 2px; gap: 2px; }
.trx-seg button { height: 26px; min-width: 28px; padding: 0 8px; border: 0; border-radius: 6px; background: none; color: var(--t3); font: 500 12.5px var(--ui); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; }
.trx-seg button:hover { color: var(--ink); } .trx-seg button.t-on { background: #1c1d21; color: var(--ink); }
.trx-cols { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border: 1px solid var(--tr-b); border-radius: 8px; background: var(--tr-bg); overflow: hidden; }
.trx-cols.t-one { grid-template-columns: minmax(0, 1fr); } .trx-cols.t-one .trx-col:not(.t-sel) { display: none; }
.trx-col { min-width: 0; min-height: 0; display: flex; flex-direction: column; border-left: 1px solid var(--tr-b); }
.trx-col:first-child, .trx-cols.t-one .trx-col { border-left: 0; }
.trx-ch { flex: none; display: flex; align-items: center; gap: 6px; height: 36px; padding: 0 8px 0 10px; border-bottom: 1px solid var(--tr-b); min-width: 0; background: var(--tr-hd); }
.trx-ch h3 { margin: 0 4px 0 0; font: 600 14.5px var(--ui); color: var(--ink); letter-spacing: 0; white-space: nowrap; flex: none; }
.trx-ch .t-cs { flex: 1 1 120px; min-width: 50px; height: 26px; border: 1px solid var(--tr-b2); border-radius: 13px; background: #101014; color: var(--ink); font: 400 12px var(--ui); padding: 0 8px; outline: 0; }
.trx-ch .t-cs::placeholder { color: #5b6064; } .trx-ch .t-cs:focus { border-color: rgba(var(--acc-rgb), .5); }
.trx-ch .t-pz { display: none; align-items: center; height: 18px; padding: 0 4px; border-radius: 4px; background: rgba(240,190,94,.12); color: var(--tr-a); } .trx-col.t-paused .trx-ch .t-pz { display: inline-flex; }
.trx-ch .t-pz svg.trx-i { width: 12px; height: 12px; }
.trx-fb { position: relative; flex: none; width: 26px; height: 26px; display: inline-grid; place-items: center; border: 0; border-radius: 6px; background: none; color: var(--t3); cursor: pointer; padding: 0; }
.trx-fb:hover, .trx-fb.t-on { color: var(--ink); background: rgba(255,255,255,.06); }
.trx-fb b { position: absolute; top: 3px; right: 3px; width: 5px; height: 5px; border-radius: 50%; background: var(--tr-r); } .trx-fb b[hidden] { display: none; }
.trx-list { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #26282d transparent; }
.trx-empty { padding: 40px 20px; text-align: center; color: var(--t3); font: 400 12.5px var(--ui); }
.trx [hidden] { display: none !important; }
/* the card (Axiom compact) */
.trx-row { --pc: rgb(var(--acc-rgb)); --pic: 56px; position: relative; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 10px; align-items: start; height: var(--rh, 96px); padding: 9px 10px 0 10px; border-bottom: 1px solid var(--tr-sep); cursor: pointer; contain: layout paint; content-visibility: auto; contain-intrinsic-size: auto var(--rh, 96px); user-select: none; }
.trx-row:hover { background: var(--tr-h); } .trx-list, .trx-cols, .trx-trend { background: var(--tr-bg); }
.trx[data-compact="1"] .trx-row { --rh: 96px; --pic: 56px; } .trx[data-compact="0"] .trx-row { --rh: 116px; --pic: 70px; } .trx[data-compact="0"] .t-mid { gap: 8px; }
.trx-row.t-hidden { opacity: .45; }
.t-picw { display: flex; flex-direction: column; align-items: center; gap: 3px; width: calc(var(--pic) + 4px); }
.t-pic { position: relative; width: calc(var(--pic) + 4px); height: calc(var(--pic) + 4px); }
.t-pic svg.t-ring { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.t-pic svg.t-ring rect, .t-pic svg.t-ring circle { fill: none; stroke-width: 2; } .t-pic svg.t-ring .t-tk { stroke: rgba(255,255,255,.08); } .t-pic svg.t-ring .t-pg { stroke: var(--pc); }
.t-pic .t-av { position: absolute; inset: 3px; border-radius: 4px; overflow: hidden; background: #16171a; display: grid; place-items: center; font: 600 15px var(--ui); color: var(--t3); }
.trx[data-circle="1"] .t-pic .t-av { border-radius: 50%; }
.t-pic .t-av img { width: 100%; height: 100%; object-fit: cover; display: block; }
.t-pic .t-pad { position: absolute; right: -3px; bottom: -3px; width: 16px; height: 16px; border-radius: 50%; background: #141418; border: 1.5px solid #141418; overflow: hidden; display: grid; place-items: center; }
.t-pic .t-pad img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%; }
.t-picw .t-cas { font: 500 10.5px/12px var(--ui); color: #55585e; white-space: nowrap; max-width: calc(var(--pic) + 14px); overflow: hidden; text-overflow: ellipsis; }
.t-mid { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.t-ln { display: flex; align-items: center; gap: 8px; min-width: 0; }
.t-lf { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 8px; overflow: hidden; }
.t-lf.t-wr { flex-wrap: wrap; row-gap: 20px; }
.t-rg { flex: none; display: flex; align-items: center; gap: 8px; white-space: nowrap; color: #6c7175; font: 500 12px/16px var(--ui); }
.t-l1 { height: 20px; } .t-l2 { height: 18px; } .t-l2 .t-lf { height: 18px; } .t-l3 { height: 14px; } .t-l4 { height: 22px; } .t-l4 .t-lf { height: 22px; }
.t-l1 .t-lf { gap: 6px; }
.t-sym { font: 600 15px/20px var(--ui); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 58%; flex: none; }
.t-nm { font: 400 12.5px/20px var(--ui); color: #6c7175; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 0 1 auto; }
.t-hb { flex: none; width: 20px; height: 20px; display: none; place-items: center; border: 0; border-radius: 4px; background: none; color: #6c7175; cursor: pointer; padding: 0; }
.trx-row:hover .t-hb { display: inline-grid; } .t-hb:hover { color: var(--ink); background: rgba(255,255,255,.08); } .t-hb.t-ok { color: var(--tr-g); display: inline-grid; }
.t-hb svg.trx-i { width: 13px; height: 13px; }
.t-vm { font: 500 12px/20px var(--ui); color: #6c7175; } .t-vm b { font: 600 13.5px/20px var(--ui); color: var(--ink); } .t-vm .t-mcb { color: #4ea2ff; font-size: 14.5px; } .t-vm span + span { margin-left: 6px; }
.t-l2 .t-lf { color: #8a8f93; font: 500 12.5px/18px var(--ui); white-space: nowrap; gap: 9px; }
.t-age { color: var(--tr-g); font-weight: 600; } .t-age.t-old { color: #8a8f93; font-weight: 500; }
.t-soc { display: inline-flex; gap: 7px; align-items: center; } .t-soc:empty { display: none; }
.t-soc a { color: #8a8f93; display: inline-grid; place-items: center; } .t-soc a:hover { color: var(--ink); }
.t-soc svg.trx-i { width: 14px; height: 14px; }
.t-k { display: inline-flex; align-items: center; gap: 3px; } .t-k b { color: #d4d7d9; font-weight: 600; } .t-k svg.trx-i { width: 13px; height: 13px; }
.t-k.t-devm b, .t-k.t-devm { color: var(--tr-a); } .t-k.t-devm.t-mig b, .t-k.t-devm.t-mig { color: #f6c453; }
.t-l3 { font: 500 11.5px/15px var(--ui); color: var(--tr-bl); white-space: nowrap; overflow: hidden; } .t-l3 a { color: var(--tr-bl); text-decoration: none; } .t-l3 a:hover { text-decoration: underline; }
.t-pills { gap: 5px; }
.trx-p { display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px 0 7px; border-radius: 11px; font: 600 12.5px/22px var(--ui); color: #8a8f93; background: #1b1b20; white-space: nowrap; flex: none; }
.trx-p svg.trx-i { width: 13px; height: 13px; }
.trx-p.t-g { color: var(--tr-g); } .trx-p.t-r { color: var(--tr-r); } .trx-p.t-a { color: var(--tr-a); }
.trx-p.t-dex { color: var(--tr-g); background: rgba(47,209,137,.1); }
.trx-lb { display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 22px; padding: 0 9px 0 7px; border: 1px solid rgba(var(--acc-rgb), .45); border-radius: 11px; background: rgba(var(--acc-rgb), .12); color: rgb(var(--acc-rgb)); font: 600 11.5px/20px var(--ui); cursor: pointer; flex: none; }
.trx-lb svg.trx-i { width: 13px; height: 13px; } .trx-lb:hover { background: rgb(var(--acc-rgb)); color: var(--acc-ink, #000); }
.trx-row .t-tx { color: #8a8f93; } .trx-row .t-tx b { color: #d4d7d9; }
.trx.t-no-mc .t-mcs, .trx.t-no-vol .t-vs, .trx.t-no-fees .t-fs, .trx.t-no-tx .t-tx, .trx.t-no-hold .t-hold, .trx.t-no-traders .t-trd, .trx.t-no-soc .t-soc, .trx.t-no-devc .t-devm, .trx.t-no-top10 [data-p="top"], .trx.t-no-dev [data-p="dev"], .trx.t-no-snip [data-p="snip"], .trx.t-no-ins [data-p="ins"], .trx.t-no-bund [data-p="bund"], .trx.t-no-dex [data-p="dex"] { display: none !important; }
.trx-row.t-fl { background: rgba(var(--acc-rgb), .1); }
/* popovers */
.trx-gs { position: fixed; z-index: 80; max-height: 380px; overflow: auto; padding: 4px; border: 1px solid #28282c; border-radius: 4px; background: #18181b; box-shadow: 0 20px 50px -20px #000; }
.trx-gs[hidden] { display: none; } .trx-ge { padding: 10px; font: 400 12.5px var(--ui); color: var(--t3); }
.trx-gr { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 6px 8px; border-radius: 3px; cursor: pointer; } .trx-gr:hover { background: #222226; }
.trx-gr img, .trx-gr > i { width: 30px; height: 30px; border-radius: 3px; object-fit: cover; background: #222; display: grid; place-items: center; font: 600 13px var(--ui); font-style: normal; color: var(--t2); }
.trx-gr .n { min-width: 0; } .trx-gr .n b { display: block; font: 600 13px var(--ui); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .trx-gr .n small { display: block; font: 400 11.5px var(--ui); color: var(--t3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.trx-gr .m { text-align: right; font: 600 12.5px var(--ui); color: var(--ink); } .trx-gr .m small { display: block; font: 400 11px var(--ui); color: var(--t3); }
.trx-pop { position: fixed; z-index: 70; min-width: 240px; max-width: min(440px, calc(100vw - 24px)); max-height: calc(100vh - 80px); overflow: auto; padding: 12px; border: 1px solid #26282d; border-radius: 10px; background: #101113; box-shadow: 0 24px 60px -18px rgba(0,0,0,.85); color: var(--ink); font: 400 13px var(--ui); }
.trx-pop h4 { margin: 0 0 8px; font: 500 11.5px var(--ui); letter-spacing: .6px; text-transform: uppercase; color: var(--t3); display: flex; justify-content: space-between; align-items: center; }
.trx-pop h4 small { text-transform: none; letter-spacing: 0; font: 400 11.5px var(--ui); color: var(--t3); }
.trx-pop .t-sec + .t-sec { margin-top: 13px; padding-top: 11px; border-top: 1px solid #1d1f23; }
.trx-pop .t-pads { display: flex; flex-wrap: wrap; gap: 5px; }
.trx-pop .t-pads button { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 9px 0 6px; border: 1px solid #24262b; border-radius: 7px; background: #0d0e10; color: var(--t2); font: 500 12px var(--ui); cursor: pointer; }
.trx-pop .t-pads button.t-plain { padding: 0 10px; }
.trx-pop .t-pads button img { width: 16px; height: 16px; border-radius: 50%; }
.trx-pop .t-pads button.t-on { border-color: rgba(47,209,137,.5); color: var(--ink); background: rgba(47,209,137,.08); }
.trx-pop .t-pads button.t-off { border-color: rgba(242,84,106,.45); color: #9a9ea2; background: rgba(242,84,106,.06); text-decoration: line-through; }
.trx-pop .t-kw { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.trx-pop input.t-t, .trx-pop textarea.t-t { width: 100%; height: 32px; box-sizing: border-box; padding: 0 9px; border: 1px solid #24262b; border-radius: 7px; background: #0b0c0e; color: var(--ink); font: 400 12.5px var(--ui); outline: 0; }
.trx-pop textarea.t-t { height: 64px; padding: 6px 9px; resize: vertical; }
.trx-pop input.t-t:focus, .trx-pop textarea.t-t:focus { border-color: rgba(var(--acc-rgb), .5); }
.trx-pop .t-rg { display: grid; grid-template-columns: 118px 1fr 1fr; gap: 6px; align-items: center; }
.trx-pop .t-rg span { color: var(--t2); font: 500 12px/14px var(--ui); } .trx-pop .t-rg span small { display: block; color: var(--t3); font: 400 10.5px var(--ui); }
.trx-pop .t-act { display: flex; gap: 8px; justify-content: space-between; margin-top: 14px; }
.trx-pop .t-act button { height: 32px; padding: 0 14px; border-radius: 8px; border: 1px solid #26282d; background: #16171a; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; }
.trx-pop .t-act button.t-pri { background: rgb(var(--acc-rgb)); border-color: transparent; color: var(--acc-ink, #000); font-weight: 600; }
.trx-pop .t-opt { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 28px; color: var(--t2); font: 500 12.5px var(--ui); cursor: pointer; }
.trx-pop .t-opt input { accent-color: rgb(var(--acc-rgb)); width: 15px; height: 15px; }
.trx-pop .t-grid2 { display: grid; grid-template-columns: 1fr 1fr; column-gap: 16px; }
.trx-pop .t-wl { display: grid; gap: 2px; max-height: 300px; overflow: auto; }
.trx-pop .t-wl button { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; align-items: center; gap: 9px; height: 36px; padding: 0 8px; border: 0; border-radius: 7px; background: none; color: var(--t2); font: 500 12.5px var(--ui); text-align: left; cursor: pointer; }
.trx-pop .t-wl button:hover { background: rgba(255,255,255,.05); color: var(--ink); } .trx-pop .t-wl button.t-on { color: var(--ink); background: rgba(var(--acc-rgb), .1); }
.trx-pop .t-wl button i { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid #3a3d44; } .trx-pop .t-wl button.t-on i { border: 4px solid rgb(var(--acc-rgb)); }
.trx-pop .t-wl button em { font-style: normal; color: var(--t3); font: 400 11.5px var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.trx-pop .t-wl button small { color: var(--t3); font: 500 11.5px var(--ui); }
.trx-pop .t-note { margin-top: 8px; color: var(--t3); font: 400 11.5px/16px var(--ui); } .trx-pop .t-note a { color: var(--t2); }
.trx-pop .t-hl { display: grid; gap: 2px; max-height: 190px; overflow: auto; margin-top: 6px; }
.trx-pop .t-hl div { display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 4px 0 8px; border-radius: 6px; font: 400 12px var(--mono); color: var(--t2); } .trx-pop .t-hl div:hover { background: rgba(255,255,255,.04); }
.trx-pop .t-hl div span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .trx-pop .t-hl div em { font: 500 10.5px var(--ui); font-style: normal; color: var(--t3); text-transform: uppercase; }
.trx-pop .t-hl button, .trx-pop .t-mini { border: 1px solid #26282d; background: #16171a; color: var(--t2); border-radius: 6px; height: 24px; padding: 0 8px; font: 500 11.5px var(--ui); cursor: pointer; }
.trx-pop .t-row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 8px; }
/* trending */
.trx-trend { flex: 1; min-height: 0; display: flex; flex-direction: column; border: 1px solid var(--tr-b); border-radius: 8px; background: var(--tr-bg); overflow: hidden; }
.trx-trend[hidden], .trx-cols[hidden] { display: none; }
.trx-th { flex: none; display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 10px 0 14px; border-bottom: 1px solid var(--tr-b); }
.trx-th h3 { margin: 0 6px 0 0; font: 600 14px var(--ui); color: var(--ink); }
.trx-th select { height: 30px; border: 1px solid var(--tr-b); border-radius: 8px; background: #0d0e10; color: var(--t2); font: 500 12.5px var(--ui); padding: 0 8px; outline: 0; }
.trx-tw { flex: 1; min-height: 0; overflow: auto; scrollbar-width: thin; scrollbar-color: #26282d transparent; }
.trx-tbl { width: 100%; border-collapse: separate; border-spacing: 0; font: 500 12.5px var(--ui); color: var(--t2); }
.trx-tbl th { position: sticky; top: 0; z-index: 1; height: 34px; padding: 0 10px; background: #0e0f11; border-bottom: 1px solid var(--tr-b); font: 500 11.5px var(--ui); letter-spacing: .5px; text-transform: uppercase; color: var(--t3); text-align: right; white-space: nowrap; cursor: pointer; user-select: none; }
.trx-tbl th:first-child, .trx-tbl th.t-l { text-align: left; } .trx-tbl th:hover { color: var(--ink); } .trx-tbl th.t-s { color: var(--ink); } .trx-tbl th.t-s::after { content: ' \\2193'; color: rgb(var(--acc-rgb)); } .trx-tbl th.t-s.t-asc::after { content: ' \\2191'; }
.trx-tbl th.t-ns { cursor: default; } .trx-tbl th.t-ns:hover { color: var(--t3); }
.trx-tbl td { height: 52px; padding: 0 10px; border-bottom: 1px solid var(--tr-b); text-align: right; white-space: nowrap; }
.trx-tbl tr:hover td { background: var(--tr-h); cursor: pointer; }
.trx-tbl td.t-rk { width: 28px; color: var(--t3); font: 500 11.5px var(--mono); text-align: left; }
.trx-tbl td.t-tk { text-align: left; } .trx-tk { display: flex; align-items: center; gap: 10px; min-width: 210px; }
.trx-tk .t-av { width: 34px; height: 34px; border-radius: 5px; overflow: hidden; background: #16171a; flex: none; position: relative; display: grid; place-items: center; color: var(--t3); font: 600 12px var(--ui); }
.trx-tk .t-av img { width: 100%; height: 100%; object-fit: cover; }
.trx-tk div { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.trx-tk b { font: 600 13.5px var(--ui); color: var(--ink); } .trx-tk span { display: flex; align-items: center; gap: 7px; color: var(--t3); font: 400 12px var(--ui); max-width: 240px; overflow: hidden; text-overflow: ellipsis; }
.trx-tk span a { color: var(--t3); display: inline-grid; } .trx-tk span a:hover { color: var(--ink); }
.trx-tbl td b { color: var(--ink); font-weight: 600; } .trx-tbl .trx-up { color: var(--tr-g); } .trx-tbl .trx-dn { color: var(--tr-r); } .trx-tbl .t-sub { display: block; font: 500 11px var(--ui); margin-top: 1px; }
.trx-tbl .t-bs { color: var(--t3); }
.trx-tbl td .trx-p { margin-left: 3px; height: 20px; }
.trx-tbl td.t-qb { width: 70px; }
/* toasts */
.trx-toasts { position: fixed; right: 16px; bottom: 42px; z-index: 320; display: flex; flex-direction: column; gap: 8px; width: 340px; max-width: calc(100vw - 32px); pointer-events: none; }
.trx-toast { pointer-events: auto; padding: 11px 12px; border: 1px solid #26282d; border-radius: 10px; background: #111214; box-shadow: 0 18px 44px -16px rgba(0,0,0,.8); color: var(--ink); font: 500 12.5px var(--ui); }
.trx-toast .t-hd { display: flex; align-items: center; gap: 8px; } .trx-toast .t-hd i { width: 7px; height: 7px; border-radius: 50%; background: rgb(var(--acc-rgb)); flex: none; }
.trx-toast.t-ok .t-hd i { background: #2fd189; } .trx-toast.t-err .t-hd i { background: #f2546a; }
.trx-toast .t-hd span { flex: 1; min-width: 0; } .trx-toast .t-hd button { border: 0; background: none; color: var(--t3); cursor: pointer; padding: 0; width: 18px; height: 18px; display: grid; place-items: center; }
.trx-toast .t-hd a { color: var(--t2); font: 500 11.5px var(--mono); text-decoration: none; }
.trx-toast li svg.trx-i, .trx-toast .t-hd svg.trx-i { width: 13px; height: 13px; flex: none; }
.trx-toast ul { list-style: none; margin: 8px 0 0; padding: 8px 0 0 15px; border-top: 1px solid #1d1f23; display: grid; gap: 4px; }
.trx-toast li { display: flex; gap: 8px; align-items: center; color: var(--t2); font: 400 12px var(--ui); } .trx-toast li b { font-weight: 500; color: var(--ink); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .trx-toast li .t-ok { color: #2fd189; } .trx-toast li .t-err { color: #f2546a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 860px) { .trx-cols { grid-template-columns: minmax(0, 1fr); } .trx-cols .trx-col:not(.t-sel) { display: none; } .trx-q { flex-basis: 100%; order: 5; } }
`

  // ---------------------------------------------------------------- DOM
  let root = null, colsEl = null, trendEl = null, built = false
  const C = {}   // column key -> { el, list, body, rows: Map, vis: Set, paused, io, fb, cs, amt }
  function build() {
    if (built) return true
    const view = document.querySelector('.view[data-view="trenches"]'); if (!view) return false
    built = true
    const st = document.createElement('style'); st.id = 'trxCss'; st.textContent = CSS; document.head.append(st)
    sprite()
    view.innerHTML = `<div class="trx" id="trx">
      <div class="trx-top">
        <h2>Pulse</h2>
        <div class="trx-tabs" id="trxTabs"><button type="button" data-tab="pulse">${ic('cols')}Pulse</button><button type="button" data-tab="trending">${ic('flame')}Trending</button><button type="button" data-tab="port">${ic('wallet')}Portfolio</button></div>
        <label class="trx-q">${ic('search')}<input id="trxQ" placeholder="Search by name, ticker or CA" spellcheck="false" autocomplete="off"><kbd>/</kbd></label>
        <div class="trx-seg" id="trxOne" hidden>${COLS.map(([k, l]) => `<button type="button" data-one="${k}">${l}</button>`).join('')}</div>
        <div class="trx-sp"></div>
        <span class="trx-st" id="trxSt" title="Live feed"><i></i><span>Connecting</span></span>
        <button type="button" class="trx-ib" id="trxDisp" title="Display">${ic('list')}Display</button>
        <button type="button" class="trx-ib" id="trxHid" title="Show hidden coins">${ic('eyeoff')}</button>
        <div class="trx-seg" id="trxLay" title="Layout"><button type="button" data-lay="cols" title="Three columns">${ic('cols')}</button><button type="button" data-lay="one" title="One column">${ic('list')}</button></div>
      </div>
      <div class="trx-cols" id="trxCols">${COLS.map(([k, l]) => `<section class="trx-col" data-col="${k}"><header class="trx-ch"><h3>${l}</h3><span class="t-pz" title="Paused while the pointer is on the list">${ic('pause')}</span><input class="t-cs" placeholder="Search by ticker or name" spellcheck="false" autocomplete="off"><button type="button" class="trx-fb" data-hid="${k}" title="Show hidden coins in this column">${ic('eyeoff')}</button><button type="button" class="trx-fb" data-filter="${k}" title="Filters">${ic('filter')}<b hidden></b></button></header><div class="trx-list"><div class="trx-body"></div><div class="trx-empty" hidden>Waiting for coins…</div></div></section>`).join('')}</div>
      <div class="trx-port" id="trxPort" hidden></div>
      <div class="trx-trend" id="trxTrend" hidden>
        <div class="trx-th"><h3>Trending</h3><div class="trx-seg" id="trxCat"><button type="button" data-cat="toptrending">Trending</button><button type="button" data-cat="toptraded">Top volume</button><button type="button" data-cat="toporganicscore">Organic</button></div>
          <div class="trx-seg" id="trxTf">${['5m', '1h', '6h', '24h'].map((x) => `<button type="button" data-tf="${x}">${x}</button>`).join('')}</div>
          <select id="trxTPad"><option value="">All launchpads</option>${PADS.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select><span class="trx-sp"></span><span class="trx-st" id="trxTSt"></span></div>
        <div class="trx-tw"><table class="trx-tbl"><thead><tr><th class="t-ns">#</th><th class="t-l t-ns">Token</th><th data-k="mc">MC</th><th data-k="ath">ATH MC</th><th data-k="liq">Liq</th><th data-k="vol">Vol</th><th data-k="tx">TXs</th><th data-k="hold">Holders</th><th data-k="fees">Fees</th><th data-k="kol" title="Likes on X from all / smart accounts">CT likes</th><th class="t-ns">Audit</th><th class="t-ns"></th></tr></thead><tbody id="trxTBody"></tbody></table><div class="trx-empty" id="trxTEmpty">Loading…</div></div>
      </div>
    </div>`
    root = $('trx'); colsEl = $('trxCols'); trendEl = $('trxTrend')
    for (const [k] of COLS) {
      const el = colsEl.querySelector(`[data-col="${k}"]`), list = el.querySelector('.trx-list')
      const c = C[k] = { k, el, list, body: el.querySelector('.trx-body'), empty: el.querySelector('.trx-empty'), rows: new Map(), vis: new Set(), paused: false, fb: el.querySelector('[data-filter] b'), cs: el.querySelector('.t-cs'), total: 0, scroll: 0 }
      c.io = new IntersectionObserver((es) => { for (const e of es) { const r = e.target._r; if (!r) continue; if (e.isIntersecting) { c.vis.add(r.m); if (r.stale) { r.stale = false; const t = T.get(r.m); if (t) patch(r, t) } } else c.vis.delete(r.m) } }, { root: list, rootMargin: '160px 0px' })
      list.addEventListener('pointerenter', () => { c.paused = true; el.classList.add('t-paused') })
      list.addEventListener('pointerleave', () => { c.paused = false; el.classList.remove('t-paused'); kick(true) })
      // a pointer already resting on the list (back from a coin, a list that grew under it) pauses it too
      list.addEventListener('pointermove', () => { if (!c.paused) { c.paused = true; el.classList.add('t-paused') } }, { passive: true })
      list.addEventListener('pointerdown', onDown)
      list.addEventListener('pointerover', onRowOver)
      c.cs.value = S.col[k].q || ''
      c.cs.addEventListener('input', () => { S.col[k].q = c.cs.value.trim(); save(); kick(true, true) })
      c.cs.addEventListener('keydown', (e) => { if (e.key === 'Escape') { c.cs.value = ''; S.col[k].q = ''; save(); kick(true, true); c.cs.blur() } })
      el.querySelector('[data-hid]').onclick = () => { S.col[k].hid = !S.col[k].hid; save(); paintColHead(k); kick(true, true) }
    }
    // a click anywhere on a card opens the coin: handled on pointerup with the card remembered from pointerdown, so a card
    // re-drawn between press and release (live numbers, a new picture) still opens (v1 sometimes lost those clicks)
    document.addEventListener('pointerup', onUp, true)
    document.addEventListener('click', (e) => { if (e.target.closest?.('.trx-row') && !e.target.closest('a')) e.preventDefault() }, true)
    wireTop()
    paintTop()
    return true
  }
  function paintColHead(k) {
    const c = C[k], cc = S.col[k]
    const hb = c.el.querySelector('[data-hid]'); hb.classList.toggle('t-on', !!cc.hid); hb.innerHTML = ic(cc.hid ? 'eye' : 'eyeoff'); hb.title = cc.hid ? 'Showing hidden coins here (click to hide them again)' : 'Show hidden coins in this column'
    c.fb.hidden = !nActive(S.f[k])
  }

  // ---------------------------------------------------------------- the toolbar
  function wireTop() {
    $('trxTabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; S.tab = b.dataset.tab; save(); paintTop(); if (active) { if (S.tab === 'trending') trendLoad(true); kick(true, true) } }
    const q = $('trxQ')
    q.addEventListener('input', () => { query = q.value.trim(); kick(true, true); if (S.tab === 'trending') trendPaint(); gsearch(query) })
    q.addEventListener('blur', () => setTimeout(() => { if (gs) gs.hidden = true }, 150))
    q.addEventListener('focus', () => { if (gs && gs.childElementCount && q.value.trim()) gs.hidden = false })
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { q.value = ''; query = ''; q.blur(); kick(true, true); trendPaint(); if (gs) gs.hidden = true }
      if (e.key === 'Enter' && gs && !gs.hidden && gs.querySelector('[data-gm]')) { openCoin(gs.querySelector('[data-gm]').dataset.gm); q.value = ''; query = ''; gs.hidden = true; return }
      if (e.key === 'Enter') { const v = q.value.trim(); if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) { openCoin(v); q.value = ''; query = '' } else { const first = [...T.values()].find((t) => t.pulse && matchQ(t) && (!hiddenWhy(t) || S.showHidden)); if (first) openCoin(first.m) } }
    })
    $('trxDisp').onclick = (e) => displayPop(e.currentTarget)
    $('trxHid').onclick = () => { S.showHidden = !S.showHidden; save(); paintTop(); kick(true, true); trendPaint() }
    $('trxLay').onclick = (e) => { const b = e.target.closest('[data-lay]'); if (!b) return; S.layout = b.dataset.lay; save(); paintTop() }
    $('trxOne').onclick = (e) => { const b = e.target.closest('[data-one]'); if (!b) return; S.one = b.dataset.one; save(); paintTop() }
    colsEl.addEventListener('click', (e) => { const f = e.target.closest('[data-filter]'); if (f) { e.stopPropagation(); filterPop(f, f.dataset.filter) } })
    $('trxCat').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; S.trend.cat = b.dataset.cat; save(); paintTop(); trendLoad(true) }
    $('trxTf').onclick = (e) => { const b = e.target.closest('[data-tf]'); if (!b) return; S.trend.tf = b.dataset.tf; save(); paintTop(); trendLoad(true) }
    $('trxTPad').value = S.trend.pad; $('trxTPad').onchange = (e) => { S.trend.pad = e.target.value; save(); trendLoad(true) }
    trendEl.querySelector('thead').onclick = (e) => {
      const th = e.target.closest('th[data-k]'); if (!th) return
      const k = th.dataset.k, cur = S.trend.sort[S.trend.tf] || null
      S.trend.sort[S.trend.tf] = !cur || cur.k !== k ? { k, d: -1 } : cur.d === -1 ? { k, d: 1 } : null   // high -> low -> feed order
      save(); trendPaint()
    }
    $('trxTBody').addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', (e) => {
      if (!active) return
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); $('trxQ').focus(); $('trxQ').select() }
      if (e.key === 'Escape') closePop()
    })
    document.addEventListener('pointerdown', (e) => { if (pop && !pop.contains(e.target) && !e.target.closest('[data-filter],#trxDisp,#cxWal,#cxItW,.trx-lb')) closePop() }, true)
  }
  function paintTop() {
    root.dataset.compact = S.compact ? '1' : '0'; root.dataset.circle = S.circle ? '1' : '0'
    for (const [k] of SHOWS) root.classList.toggle('t-no-' + k, !S.show[k])
    $('trxTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.tab === S.tab))
    const pulse = S.tab !== 'trending' && S.tab !== 'port'
    const h2 = root.querySelector('.trx-top h2'); if (h2) h2.textContent = S.tab === 'port' ? 'Portfolio' : S.tab === 'trending' ? 'Trending' : 'Pulse'
    colsEl.hidden = !pulse; trendEl.hidden = S.tab !== 'trending'; $('trxPort').hidden = S.tab !== 'port'; window.DzzTrPort?.show(S.tab === 'port')
    $('trxLay').hidden = !pulse
    $('trxLay').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.lay === S.layout))
    const one = S.layout === 'one' || innerWidth <= 860
    colsEl.classList.toggle('t-one', S.layout === 'one'); $('trxOne').hidden = !pulse || !one
    $('trxOne').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.one === S.one))
    for (const [k] of COLS) { C[k].el.classList.toggle('t-sel', k === S.one); paintColHead(k) }
    $('trxCat').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.cat === S.trend.cat))
    $('trxTf').querySelectorAll('button').forEach((b) => b.classList.toggle('t-on', b.dataset.tf === S.trend.tf))
    const hb = $('trxHid'); hb.classList.toggle('t-on', S.showHidden); hb.innerHTML = ic(S.showHidden ? 'eye' : 'eyeoff') + (H.ca.size + H.dev.size + H.kw.length ? `<span>${H.ca.size + H.dev.size + H.kw.length}</span>` : ''); hb.title = S.showHidden ? 'Hidden coins are shown (dimmed). Click to hide them' : 'Show hidden coins'
  }
  // the coin page's trading wallets: one dzz wallet ('w:<address>') or a wallet group ('g:<name>')
  const solWallets = () => { try { return ((typeof privGet === 'function' && privGet()?.wallets) || []).filter((w) => w?.publicKey && w.secretKey && !w.bridge && !w.archived) } catch { return [] } }
  const groups = () => { try { return window.DzzWalletGroups?.groups?.() || [] } catch { return [] } }
  function picked() {
    const ws = solWallets()
    if (S.wal.startsWith('w:')) return ws.filter((w) => w.publicKey === S.wal.slice(2))
    if (S.wal.startsWith('g:')) { const g = S.wal.slice(2); return ws.filter((w) => w.group === g) }
    return []
  }
  // ---------------------------------------------------------------- popovers
  let pop = null, popFor = null
  function closePop() { pop?.remove(); pop = null; popFor?.classList.remove('t-on'); popFor = null }
  function openPop(anchor, html, w) {
    closePop()
    pop = document.createElement('div'); pop.className = 'trx-pop'; pop.innerHTML = html; if (w) pop.style.width = w + 'px'
    document.body.append(pop); popFor = anchor; anchor.classList.add('t-on')
    const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight
    const x = Math.min(innerWidth - pw - 12, Math.max(12, r.right - pw)); let y = r.bottom + 6
    if (y + ph > innerHeight - 40) y = Math.max(12, innerHeight - 40 - ph)
    pop.style.left = x + 'px'; pop.style.top = y + 'px'
    return pop
  }
  const RLAB = { mc: ['Market cap', '$K'], vol: ['Volume 24h', '$K'], fees: ['Fees paid', 'SOL, by traders'], traders: ['Traders 24h', 'Axiom: bot users'], hold: ['Holders', ''], age: ['Age', 'minutes'], bc: ['Bonding curve', '%'], top10: ['Top 10 holders', '%'], dev: ['Dev holding', '%'], snip: ['Snipers', '%'] }
  function filterPop(anchor, k) {
    if (popFor === anchor) return closePop()
    const F = JSON.parse(JSON.stringify(S.f[k])), ax = same(S.f[k], AXF[k]())
    const padState = (pk) => (F.pads.includes(pk) ? 't-on' : F.padsOff.includes(pk) ? 't-off' : '')
    const p = openPop(anchor, `
      <div class="t-sec"><h4>Launchpads <small>click: only · again: off · again: any</small></h4><div class="t-pads">${PADS.map(([pk, l]) => `<button type="button" data-pad="${esc(pk)}" class="${padState(pk)}"><img src="${esc(padLogo(pk))}" alt="" onerror="this.style.visibility='hidden'">${esc(l)}</button>`).join('')}</div>
        <div class="t-note">From your Axiom: DEX pools off (Pump AMM, Raydium, Orca, Meteora DLMM / AMM, PancakeSwap): Jupiter's lists here hold launchpad coins only. APad, Hostile, Send.fun, Wavebreak and the quote "other" filter have no Jupiter field.</div></div>
      <div class="t-sec"><h4>Keywords</h4><div class="t-kw"><input class="t-t" data-kw placeholder="Include: cat, ai" value="${esc(F.kw)}"><input class="t-t" data-ex placeholder="Exclude: rug, test" value="${esc(F.ex)}"></div></div>
      <div class="t-sec"><h4>Ranges</h4><div class="t-rg">${Object.entries(RLAB).map(([rk, [l, u]]) => `<span>${l}${u ? `<small>${u}</small>` : ''}</span><input class="t-t" data-r="${rk}" data-i="0" placeholder="Min" inputmode="decimal" value="${esc(F[rk][0])}"><input class="t-t" data-r="${rk}" data-i="1" placeholder="Max" inputmode="decimal" value="${esc(F[rk][1])}">`).join('')}</div></div>
      <div class="t-sec"><h4>Must have</h4><div class="t-pads"><button type="button" class="t-plain ${F.soc.x ? 't-on' : ''}" data-soc="x">${ic('x')}X</button><button type="button" class="t-plain ${F.soc.web ? 't-on' : ''}" data-soc="web">${ic('web')}Website</button><button type="button" class="t-plain ${F.soc.tg ? 't-on' : ''}" data-soc="tg">${ic('tg')}Telegram</button><button type="button" class="t-plain ${F.dexPaid ? 't-on' : ''}" data-dex>Dex paid</button><button type="button" class="t-plain ${F.priced ? 't-on' : ''}" data-priced title="Hide coins Jupiter has no price for (mostly dead or spam graduations)">A price</button></div></div>
      ${k === 'final' ? `<div class="t-sec"><h4>Final Stretch starts at</h4><div class="t-pads">${[50, 60, 70, 80, 90].map((v) => `<button type="button" class="t-plain ${S.finalAt === v ? 't-on' : ''}" data-fa="${v}">${v}%</button>`).join('')}</div></div>` : ''}
      <div class="t-act"><span style="display:flex;gap:6px"><button type="button" data-axiom title="The filters from your Axiom account">${ax ? 'My Axiom filters' : 'Use my Axiom filters'}</button><button type="button" data-clear>Clear all</button></span><button type="button" class="t-pri" data-apply>Apply</button></div>`, 440)
    let fa = S.finalAt
    p.onclick = (e) => {
      const pb = e.target.closest('[data-pad]'); if (pb) { const v = pb.dataset.pad; if (F.pads.includes(v)) { F.pads = F.pads.filter((x) => x !== v); F.padsOff.push(v) } else if (F.padsOff.includes(v)) F.padsOff = F.padsOff.filter((x) => x !== v); else F.pads.push(v); pb.className = padState(v); return }
      const sb = e.target.closest('[data-soc]'); if (sb) { F.soc[sb.dataset.soc] = !F.soc[sb.dataset.soc]; sb.classList.toggle('t-on'); return }
      if (e.target.closest('[data-dex]')) { F.dexPaid = !F.dexPaid; e.target.closest('[data-dex]').classList.toggle('t-on'); return }
      if (e.target.closest('[data-priced]')) { F.priced = !F.priced; e.target.closest('[data-priced]').classList.toggle('t-on'); return }
      const fb = e.target.closest('[data-fa]'); if (fb) { fa = +fb.dataset.fa; p.querySelectorAll('[data-fa]').forEach((x) => x.classList.toggle('t-on', x === fb)); return }
      const done = () => { save(); closePop(); paintTop(); kick(true, true); gemsNow() }
      if (e.target.closest('[data-axiom]')) { S.f[k] = AXF[k](); if (k === 'final') S.finalAt = 70; return done() }
      if (e.target.closest('[data-clear]')) { S.f[k] = DEF_F(); return done() }
      if (e.target.closest('[data-apply]')) {
        F.kw = p.querySelector('[data-kw]').value.trim(); F.ex = p.querySelector('[data-ex]').value.trim()
        p.querySelectorAll('[data-r]').forEach((i) => { const v = i.value.trim().replace(',', '.'); F[i.dataset.r][+i.dataset.i] = v === '' || !isFinite(+v) ? '' : v })
        S.f[k] = F; if (k === 'final') S.finalAt = fa; done()
      }
    }
    p.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') p.querySelector('[data-apply]').click() })
  }
  function walletPop(anchor) {
    if (popFor === anchor) return closePop()
    const ws = solWallets(), gs = groups()
    const p = openPop(anchor, `<div class="t-sec"><h4>Trade from</h4>${ws.length ? `<div class="t-wl">${gs.map((g) => `<button type="button" data-w="g:${esc(g)}" class="${S.wal === 'g:' + g ? 't-on' : ''}"><i></i><span>${esc(g)} <em>group</em></span><small>${ws.filter((w) => w.group === g).length} wallets</small></button>`).join('')}${ws.map((w) => `<button type="button" data-w="w:${esc(w.publicKey)}" class="${S.wal === 'w:' + w.publicKey ? 't-on' : ''}"><i></i><span>${esc(w.name || short(w.publicKey))} <em>${esc(short(w.publicKey))}</em></span><small data-bal="${esc(w.publicKey)}"></small></button>`).join('')}</div>` : `<div class="t-note" style="margin-top:0">No dzz wallets in this browser yet. Make or import some on the <a href="#wallets">Wallets</a> page, then pick one here.</div>`}
      <div class="t-note">The coin page trades with dzz wallets kept in this browser, so a click buys at once. Phantom asks for every transaction in a pop-up, so it can't one-click trade.</div></div>`, 340)
    p.onclick = (e) => { const b = e.target.closest('[data-w]'); if (!b) return; S.wal = b.dataset.w; save(); closePop(); window.DzzCoin?.walletChanged?.() }
    balances(ws.map((w) => w.publicKey)).then((m) => { if (pop !== p) return; for (const el of p.querySelectorAll('[data-bal]')) { const v = m[el.dataset.bal]; if (v != null) el.innerHTML = SOLM + fS(v) } })
  }
  async function balances(addrs) {
    const out = {}; if (!addrs.length) return out
    try {
      for (let i = 0; i < addrs.length; i += 100) {
        // the public RPC (or the one in Settings) first; the site's gateway only when they refuse (its Cloudflare allowance is shared)
        const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts', params: [addrs.slice(i, i + 100), { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }] })
        const urls = [(typeof st !== 'undefined' && st?.settings?.rpc) || null, 'https://solana-rpc.publicnode.com', '/api/h/rpc'].filter(Boolean)
        let j = null; for (const u of urls) { try { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(6000) }); j = await r.json(); if (j?.result) break } catch {} }
        ;(j?.result?.value || []).forEach((a, k) => { out[addrs[i + k]] = a ? a.lamports / 1e9 : 0 })
      }
    } catch {}
    return out
  }
  function displayPop(anchor) {
    if (popFor === anchor) return closePop()
    const p = openPop(anchor, `<div class="t-sec"><h4>Layout</h4>
        <label class="t-opt">Compact layout<input type="checkbox" data-o="compact" ${S.compact ? 'checked' : ''}></label>
        <label class="t-opt">Round pictures<input type="checkbox" data-o="circle" ${S.circle ? 'checked' : ''}></label>
        <label class="t-opt">Show hidden coins<input type="checkbox" data-o="showHidden" ${S.showHidden ? 'checked' : ''}></label></div>
      <div class="t-sec"><h4>Metrics</h4><div class="t-grid2">${SHOWS.map(([k, l]) => `<label class="t-opt">${l}<input type="checkbox" data-show="${k}" ${S.show[k] ? 'checked' : ''}></label>`).join('')}</div></div>
      <div class="t-sec"><h4>New coins</h4><label class="t-opt">Highlight new rows<input type="checkbox" data-o="flash" ${S.flash ? 'checked' : ''}></label><label class="t-opt">Sound on a new coin<input type="checkbox" data-o="sound" ${S.sound ? 'checked' : ''}></label></div>
      <div class="t-sec"><h4>Hidden <small>${H.ca.size} coins · ${H.dev.size} devs · ${H.kw.length} words</small></h4>
        <div class="t-row" style="margin-top:0"><input class="t-t" data-hkw placeholder="Hide every coin named like…" style="flex:1;min-width:0"><button type="button" class="t-mini" data-addkw>Hide word</button></div>
        <div class="t-hl" data-hlist></div>
        <div class="t-row"><button type="button" class="t-mini" data-hexp>Export</button><button type="button" class="t-mini" data-himp>Import</button><button type="button" class="t-mini" data-hclr>Clear all</button></div>
        <textarea class="t-t" data-hio hidden placeholder='Paste {"ca":[…],"dev":[…],"kw":[…]} or one address per line, then Import again' style="margin-top:6px"></textarea></div>`, 400)
    const list = () => {
      const rows = [...[...H.kw].map((w) => ['kw', w]), ...[...H.dev].map((d) => ['dev', d]), ...[...H.ca].reverse().map((c) => ['ca', c])]
      p.querySelector('[data-hlist]').innerHTML = rows.slice(0, 400).map(([kind, v]) => { const t = kind === 'ca' ? T.get(v) : null; return `<div><em>${kind === 'ca' ? 'coin' : kind === 'dev' ? 'dev' : 'word'}</em><span>${esc(t?.sym ? '$' + t.sym + ' · ' + short(v) : kind === 'kw' ? v : short(v))}</span><button type="button" data-unhide="${esc(kind + ':' + v)}">Unhide</button></div>` }).join('') || '<div><span>Nothing hidden</span></div>'
    }
    list()
    p.onchange = (e) => { const s = e.target.dataset.show, o = e.target.dataset.o; if (s) S.show[s] = e.target.checked; if (o) { S[o] = e.target.checked; if (o === 'sound' && S.sound) blip(true) } save(); paintTop(); if (o === 'showHidden') { kick(true, true); trendPaint() } }
    p.onclick = async (e) => {
      const u = e.target.closest('[data-unhide]'); if (u) { const [kind, ...v] = u.dataset.unhide.split(':'); unhide(kind, v.join(':')); list(); return }
      if (e.target.closest('[data-addkw]')) { const v = p.querySelector('[data-hkw]').value.trim().toLowerCase(); if (v) { hideKw(v); p.querySelector('[data-hkw]').value = ''; list() } return }
      const io = p.querySelector('[data-hio]')
      if (e.target.closest('[data-hexp]')) { io.hidden = false; io.value = JSON.stringify({ ca: [...H.ca], dev: [...H.dev], kw: H.kw }); io.select(); try { navigator.clipboard.writeText(io.value) } catch {} window.dzzToast?.('Hidden list copied'); return }
      if (e.target.closest('[data-himp]')) {
        if (io.hidden || !io.value.trim()) { io.hidden = false; io.focus(); return }
        let n = 0; try { const j = JSON.parse(io.value); for (const c of j.ca || j.hidden?.ca || []) { if (!H.ca.has(c)) n++; H.ca.add(c) } for (const d of j.dev || j.hidden?.dev || []) { if (!H.dev.has(d)) n++; H.dev.add(d) } for (const w of j.kw || []) if (!H.kw.includes(w)) { H.kw.push(String(w).toLowerCase()); n++ } }
        catch { for (const a of io.value.split(/[\s,]+/)) if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) && !H.ca.has(a)) { H.ca.add(a); n++ } }
        hsave(); io.value = ''; io.hidden = true; list(); paintTop(); kick(true, true); trendPaint(); window.dzzToast?.(`${n} added to the hidden list`); return
      }
      if (e.target.closest('[data-hclr]')) { if (!(await (window.dzzAsk ? window.dzzAsk('Unhide everything?', 'Every hidden coin, dev and word shows in Trenches again.', 'Unhide all') : Promise.resolve(confirm('Unhide every coin, dev and word?'))))) return; H.ca.clear(); H.dev.clear(); H.kw.length = 0; hsave(); list(); paintTop(); kick(true, true); trendPaint() }
    }
  }
  function hideCoin(m) { H.ca.add(m); hsave(); afterHide() }
  function hideDev(d) { if (!d) return; H.dev.add(d); hsave(); afterHide() }
  function hideKw(w) { w = String(w || '').trim().toLowerCase(); if (!w || H.kw.includes(w)) return; H.kw.push(w); hsave(); afterHide() }
  function unhide(kind, v) { if (kind === 'ca') H.ca.delete(v); else if (kind === 'dev') H.dev.delete(v); else { const i = H.kw.indexOf(v); if (i >= 0) H.kw.splice(i, 1) } hsave(); afterHide() }
  function afterHide() { for (const c of Object.values(C)) { c.paused = false; c.el.classList.remove('t-paused') } paintTop(); kick(true, true); trendPaint() }

  // ---------------------------------------------------------------- rows
  function makeRow(t, c) {
    const el = document.createElement('div'); el.className = 'trx-row'
    el.innerHTML = `<div class="t-picw"><div class="t-pic"><svg class="t-ring" viewBox="0 0 70 70"></svg><div class="t-av"></div><i class="t-pad"></i></div><span class="t-cas"></span></div>
      <div class="t-mid">
        <div class="t-ln t-l1"><div class="t-lf"><span class="t-sym"></span><span class="t-nm"></span><button type="button" class="t-hb" data-act="copy" title="Copy address">${ic('copy')}</button><button type="button" class="t-hb" data-act="hide" title="Hide this coin">${ic('eyeoff')}</button><button type="button" class="t-hb" data-act="hidedev" title="Hide every coin of this dev">${ic('devoff')}</button><button type="button" class="t-hb" data-act="hidekw" title="Hide coins named like this">${ic('tag')}</button></div><div class="t-rg t-vm"><span class="t-vs">V <b></b></span><span class="t-mcs">MC <b class="t-mcb"></b></span></div></div>
        <div class="t-ln t-l2"><div class="t-lf t-wr"><span class="t-age"></span><span class="t-soc"></span><span class="t-k t-hold" title="Holders">${ic('hold')}<b></b></span><span class="t-k t-trd" title="Traders (24 h)">${ic('traders')}<b></b></span><span class="t-k t-tx" title="Transactions (24 h): buys / sells">${ic('tx')}<b></b></span><span class="t-k t-devm" title="">${ic('crown')}<b></b></span></div><div class="t-rg"><span class="t-fs" title="Fees paid by traders">F ${SOLM}<b></b></span></div></div>
        <div class="t-ln t-l3"></div>
        <div class="t-ln t-l4"><div class="t-lf t-wr t-pills"><span class="trx-p" data-p="top" title="Top 10 holders">${ic('user')}<b></b></span><span class="trx-p" data-p="dev" title="Dev holds">${ic('dev')}<b></b></span><span class="trx-p" data-p="snip" title="Snipers hold">${ic('snip')}<b></b></span><span class="trx-p" data-p="ins" title="Insiders hold">${ic('ins')}<b></b></span><span class="trx-p" data-p="bund" title="Bundlers hold">${ic('bund')}<b></b></span><span class="trx-p t-dex" data-p="dex" title="DexScreener profile paid">Paid</span></div><div class="t-rg"><button type="button" class="trx-lb" data-act="launch" title="Launch a copy on dzz: a new draft with this coin's name, ticker, picture and links on your last setup. Shift+click: launch now. Right-click: more">${ic('rocket')}Launch</button></div></div>
      </div>`
    const q = (s) => el.querySelector(s), pills = {}
    for (const p of el.querySelectorAll('[data-p]')) pills[p.dataset.p] = p
    const r = { m: t.m, el, stale: false, ring: q('.t-ring'), av: q('.t-av'), pad: q('.t-pad'), cas: q('.t-cas'), sym: q('.t-sym'), nm: q('.t-nm'), age: q('.t-age'), soc: q('.t-soc'), hold: q('.t-hold b'), trd: q('.t-trd b'), tx: q('.t-tx b'), devm: q('.t-devm'), devmb: q('.t-devm b'), l3: q('.t-l3'), pills, mc: q('.t-mcb'), vol: q('.t-vs b'), fee: q('.t-fs b'), last: {} }
    el._r = r; el.dataset.m = t.m
    return r
  }
  const txt = (el, v) => { if (el._v !== v) { el._v = v; el.textContent = v } }
  const avatar = (t) => `<span>${esc((t.sym || t.name || '?').replace(/^\$/, '').slice(0, 2).toUpperCase())}</span>`
  function patch(r, t) {
    const L = r.last
    if (L.icon !== t.icon || L.sym0 !== (t.sym || t.name)) {
      L.icon = t.icon; L.sym0 = t.sym || t.name
      if (t.icon) { const im = new Image(); im.decoding = 'async'; im.alt = ''; im.referrerPolicy = 'no-referrer'; im.draggable = false; im.onerror = () => { r.av.innerHTML = avatar(t) }; im.src = t.icon; r.av.replaceChildren(im) } else r.av.innerHTML = avatar(t)
    }
    if (L.lp !== t.lp) {
      L.lp = t.lp; r.el.style.setProperty('--pc', padColor(t.lp)); r.pad.title = padName(t.lp)
      const u = padLogo(t.lp); r.pad.innerHTML = u ? `<img src="${esc(u)}" alt="" draggable="false" onerror="this.remove()">` : ''
      r.pad.style.background = padColor(t.lp)
    }
    const bc = t.grad ? 100 : t.bc ?? 0, off = (100 - bc).toFixed(1), circ = S.circle ? 1 : 0
    if (L.off !== off || L.circ !== circ) {
      L.off = off; L.circ = circ
      r.ring.innerHTML = circ ? `<circle class="t-tk" cx="35" cy="35" r="34"/><circle class="t-pg" cx="35" cy="35" r="34" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${off}" transform="rotate(-90 35 35)"/>`
        : `<rect class="t-tk" x="1" y="1" width="68" height="68" rx="6"/><rect class="t-pg" x="1" y="1" width="68" height="68" rx="6" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${off}"/>`
      r.el.title = t.grad ? 'Migrated' : `Bonding curve ${bc.toFixed(1)}%`
    }
    txt(r.cas, t.m.slice(0, 4) + '…' + t.m.slice(-4)); txt(r.sym, t.sym || '—'); txt(r.nm, t.name || '')
    const sk = t.x + '|' + t.web + '|' + t.tg
    if (L.sk !== sk) {
      L.sk = sk
      r.soc.innerHTML = (t.x ? `<a href="${esc(t.x)}" target="_blank" rel="noopener" data-xprev="${esc(t.x)}">${ic('x')}</a>` : '') + (t.web ? `<a href="${esc(t.web)}" target="_blank" rel="noopener" title="Website">${ic('web')}</a>` : '') + (t.tg ? `<a href="${esc(t.tg)}" target="_blank" rel="noopener" title="Telegram">${ic('tg')}</a>` : '') + `<a href="https://x.com/search?q=${encodeURIComponent(t.m)}&f=live" target="_blank" rel="noopener" title="Search the CA on X">${ic('search')}</a>`
      const h = xHandle(t.x); r.l3.innerHTML = h ? `<a href="${esc(t.x)}" target="_blank" rel="noopener" data-xprev="${esc(t.x)}">@${esc(h)}</a>` : ''
    }
    txt(r.hold, t.hold == null ? '—' : fI(t.hold)); txt(r.trd, t.traders == null ? '—' : fI(t.traders))
    const n = (t.buys || 0) + (t.sells || 0); txt(r.tx, n ? fI(n) : '0')
    const dk = t.devMints != null ? `${fI(t.devMig || 0)}/${fI(t.devMints)}` : ''
    if (L.dk !== dk) { L.dk = dk; r.devm.hidden = !dk; r.devmb.textContent = dk; r.devm.classList.toggle('t-mig', !!t.devMig); r.devm.title = dk ? `Dev: ${t.devMig || 0} migrated of ${t.devMints} created` : '' }
    pill(r.pills.top, t.top10, 15); pill(r.pills.snip, t.snip, 10); pill(r.pills.ins, t.ins, 10); pill(r.pills.bund, t.bund, 10)
    if (t.dev === 0 && t.devTok0 > 0) { const p = r.pills.dev; if (p._v !== 'DS') { p._v = 'DS'; p.hidden = false; p.className = 'trx-p t-r'; p.querySelector('b').textContent = 'DS'; p.title = 'Dev sold everything' } } else { pill(r.pills.dev, t.dev, 15); r.pills.dev.title = 'Dev holds' }
    if (r.pills.dex._v !== t.dexPaid) { r.pills.dex._v = t.dexPaid; r.pills.dex.hidden = !t.dexPaid }
    if (t.mc == null && t.mcSol != null && solUsd()) t.mc = t.mcSol * solUsd()
    txt(r.mc, t.mc != null ? fU(t.mc) : t.mcSol != null ? fS(t.mcSol) + ' SOL' : '—')
    txt(r.vol, fU(t.vol)); txt(r.fee, t.fees == null ? '—' : fS(t.fees))
    const hid = !!hiddenWhy(t); if (L.hid !== hid) { L.hid = hid; r.el.classList.toggle('t-hidden', hid); const b = r.el.querySelector('[data-act="hide"]'); b.innerHTML = ic(hid ? 'eye' : 'eyeoff'); b.title = hid ? 'Unhide' : 'Hide this coin' }
    r.age._t = t.created; tickAge(r)
  }
  function pill(p, v, lim) {
    const k = v == null ? '' : fP(v) + red(v, lim)
    if (p._v === k) return; p._v = k
    if (v == null) { p.hidden = true; return }
    p.hidden = false; p.className = 'trx-p ' + red(v, lim); p.querySelector('b').textContent = fP(v)
  }
  function tickAge(r, n = now()) { const ms = n - (r.age._t || n); txt(r.age, fAge(ms)); const old = ms > 3600e3; if (r.age._o !== old) { r.age._o = old; r.age.classList.toggle('t-old', old) } }

  // ---------------------------------------------------------------- render: batched per frame, reorder at most every 200 ms
  let rafQ = false, orderDue = true, lastOrder = 0, firstFill = true, forceOrder = false
  // force: a filter / search / sort / hide the user just did applies to a column even while it is paused under the pointer
  function kick(order, force) { if (order) orderDue = true; if (force) { forceOrder = true; lastOrder = 0 } if (!rafQ && active) { rafQ = true; requestAnimationFrame(frame) } }
  function frame(ts) {
    rafQ = false
    if (!active) return
    if (orderDue) { if (ts - lastOrder >= 200) { lastOrder = ts; orderDue = false; reorderAll() } else kick() }
    if (dirty.size) {
      for (const m of dirty) {
        const t = T.get(m); if (!t) continue
        for (const c of Object.values(C)) { const r = c.rows.get(m); if (!r) continue; if (c.vis.has(m) || !r.el.isConnected) patch(r, t); else r.stale = true }
        if (trendRows.has(m)) trendDirty = true
      }
      dirty.clear()
      if (S.tab === 'trending' && trendDirty) trendPaint()
    }
  }
  function reorderAll() {
    if (S.tab === 'trending') return
    const lists = { new: [], final: [], grad: [] }
    for (const t of T.values()) {
      if (!t.pulse) continue
      const k = colOf(t), cq = S.col[k].q
      if (!pass(t, S.f[k]) || !matchQ(t) || (cq && !matchQ(t, cq))) continue
      if (!S.showHidden && !S.col[k].hid && hiddenWhy(t)) continue
      lists[k].push(t)
    }
    for (const [k] of COLS) {
      const c = C[k], l = lists[k]
      c.total = l.length
      if (c.paused && !forceOrder) continue
      l.sort((SORTS[S.sort[k]] || SORTS.age)[1]); if (l.length > CAP) l.length = CAP
      reconcile(c, l)
      c.empty.hidden = l.length > 0
      if (!l.length) c.empty.textContent = query || S.col[k].q ? 'No coin matches the search' : nActive(S.f[k]) ? 'No coin passes these filters right now' : stat.polls ? 'No coins here right now' : 'Waiting for coins…'
    }
    forceOrder = false
    if (stat.polls || stat.streamNew) firstFill = false
  }
  function reconcile(c, list) {
    const want = new Set(list.map((t) => t.m))
    for (const [m, r] of c.rows) if (!want.has(m)) { c.io.unobserve(r.el); r.el.remove(); c.rows.delete(m); c.vis.delete(m); if (hoverM === m) unhover() }
    let ref = c.body.firstChild, added = 0
    for (const t of list) {
      let r = c.rows.get(t.m)
      if (!r) { r = makeRow(t, c); c.rows.set(t.m, r); patch(r, t); added++; if (!firstFill && c.k === 'new' && S.flash && now() - t.seen < 15000) { r.el.classList.add('t-fl'); setTimeout(() => r.el.classList.remove('t-fl'), 1500) } }
      if (r.el === ref) ref = ref.nextSibling
      else c.body.insertBefore(r.el, ref)
      if (!r.obs) { r.obs = true; c.io.observe(r.el) }
    }
    if (added && c.k === 'new' && !firstFill && S.sound) blip()
  }
  let actx = null, lastBlip = 0
  function blip(force) {
    if (!force && now() - lastBlip < 400) return; lastBlip = now()
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)()
      const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime
      o.type = 'sine'; o.frequency.setValueAtTime(880, t0); o.frequency.setValueAtTime(1320, t0 + 0.06)
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16)
      o.connect(g).connect(actx.destination); o.start(t0); o.stop(t0 + 0.18)
    } catch {}
  }

  // ---------------------------------------------------------------- press on a card / a Trending row
  let down = null
  function onDown(e) {
    if (e.button !== 0) return
    const row = e.target.closest('.trx-row, tr[data-m]'); if (!row) { down = { m: '', x: e.clientX, y: e.clientY, act: '', at: now(), col: e.target.closest('.trx-col')?.dataset.col || 'trend' }; return }   // between two cards mid-move: the card under the release decides
    if (e.target.closest('a')) { down = null; return }   // links open by themselves
    const btn = e.target.closest('[data-act]')
    down = { m: row.dataset.m, x: e.clientX, y: e.clientY, act: btn ? btn.dataset.act : '', btn, at: now(), col: row.closest('.trx-col')?.dataset.col || 'trend', shift: e.shiftKey }
  }
  function onUp(e) {
    const d = down; down = null
    if (!d || e.button !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || now() - d.at > 1500) return
    if (!d.m) { const row = (document.elementFromPoint(e.clientX, e.clientY) || e.target)?.closest?.('.trx-row, tr[data-m]'); if (!row || row.closest('a') || e.target.closest?.('a, [data-act]')) return; d.m = row.dataset.m }
    const t = T.get(d.m) || { m: d.m }
    if (!d.act) return openCoin(d.m)
    e.preventDefault()
    const btn = d.btn?.isConnected ? d.btn : null
    if (d.act === 'copy') return copy(d.m, btn)
    if (d.act === 'launch') return launchCopy(d.m, { now: d.shift || e.shiftKey, btn })
    if (d.act === 'hide') { if (hiddenWhy(t)) { unhide('ca', t.m); if (t.devAddr) H.dev.delete(t.devAddr) } else hideCoin(t.m); return }
    if (d.act === 'hidedev') { if (!t.devAddr) return window.dzzToast?.('No dev wallet known for this coin yet', true); hideDev(t.devAddr); window.dzzToast?.('Every coin of dev ' + short(t.devAddr) + ' is hidden'); return }
    if (d.act === 'hidekw') { const w = (t.sym || t.name || '').trim().toLowerCase(); if (!w) return; hideKw(w); window.dzzToast?.(`Every coin named like "${w}" is hidden (Display > Hidden to undo)`); return }
  }
  let hoverM = null, hoverT = 0, unwatch = null
  function onRowOver(e) {
    const m = e.target.closest('.trx-row')?.dataset.m
    if (!m || m === hoverM) return
    clearTimeout(hoverT); hoverT = setTimeout(() => hover(m), 180)
  }
  function hover(m) {
    const t = T.get(m); if (!t || hoverM === m) return
    unhover(); hoverM = m
    window.DzzCoin?.prefetch?.(m)
    if (t.x) window.DzzX?.fetch?.(t.x)   // its X post, so a hover on the X icon shows it at once
    if (!window.DzzStream || DzzStream.status?.() === 'off' || t.grad || !/^pump\.fun/.test(t.lp)) return
    unwatch = DzzStream.watch(m, (msg) => {
      if (msg.t !== 'trade' && msg.t !== 'snapshot') return
      const d = msg.d || []; if (!d.length) return
      const last = d.reduce((a, x) => (!a || (x.slot || 0) >= (a.slot || 0) ? x : a), null)
      if (msg.t === 'trade') { for (const x of d) { if (x.buy) t.buys = (t.buys || 0) + 1; else t.sells = (t.sells || 0) + 1 } }
      if (last?.mc) { t.mcSol = last.mc; if (solUsd()) t.mc = last.mc * solUsd() }
      if (last?.vTok) t.bc = Math.max(0, Math.min(100, (1 - (last.vTok - 279.9e12) / 793.1e12) * 100))
      dirty.add(m); stat.updates++; kick()
    })
  }
  function unhover() { try { unwatch?.() } catch {} unwatch = null; hoverM = null }
  async function copy(m, btn) {
    try { await navigator.clipboard.writeText(m) } catch { const ta = document.createElement('textarea'); ta.value = m; document.body.append(ta); ta.select(); try { document.execCommand('copy') } catch {} ta.remove() }
    if (btn) { btn.classList.add('t-ok'); btn.innerHTML = ic('check'); setTimeout(() => { btn.classList.remove('t-ok'); btn.innerHTML = ic('copy') }, 1200) }
    window.dzzToast?.('Address copied')
  }
  // the coin page (assets/coinpage.js): instant, from what this page already knows about the coin
  // search every coin (not just the ones in the columns): Jupiter's search by name, ticker or address, as you type (2026-12-22:
  // the owner's own fresh coin didn't show when searched by name or CA). Results drop under the box; click or Enter opens the coin.
  let gs = null, gsT = 0, gsN = 0
  function gsearch(v) {
    clearTimeout(gsT)
    const q = $('trxQ'); if (!q) return
    if (!gs) { gs = document.createElement('div'); gs.className = 'trx-gs'; gs.hidden = true; document.body.appendChild(gs); gs.addEventListener('mousedown', (e) => { const r = e.target.closest('[data-gm]'); if (r) { e.preventDefault(); openCoin(r.dataset.gm); q.value = ''; query = ''; gs.hidden = true; kick(true, true) } }) }
    if (!v || v.length < 2) { gs.hidden = true; return }
    gsT = setTimeout(async () => {
      const my = ++gsN
      let rows = []
      try { rows = await (await fetch('https://datapi.jup.ag/v1/assets/search?query=' + encodeURIComponent(v))).json() } catch {}
      if (my !== gsN || !Array.isArray(rows)) return
      rows = rows.filter((t) => t && t.id).slice(0, 8)
      const r = q.getBoundingClientRect(); gs.style.left = Math.round(r.left) + 'px'; gs.style.top = Math.round(r.bottom + 4) + 'px'; gs.style.width = Math.max(360, Math.round(r.width)) + 'px'
      const fu = (n) => (n == null ? '–' : '$' + (n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n)))
      const age = (t) => { if (!t) return ''; const s2 = (Date.now() - new Date(t).getTime()) / 1000; return s2 < 3600 ? Math.max(1, Math.round(s2 / 60)) + 'm' : s2 < 86400 ? Math.round(s2 / 3600) + 'h' : Math.round(s2 / 86400) + 'd' }
      const esc2 = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
      gs.innerHTML = rows.length ? rows.map((t) => `<div class="trx-gr" data-gm="${esc2(t.id)}">${t.icon ? `<img src="${esc2(t.icon)}" alt="" loading="lazy">` : `<i>${esc2((t.symbol || '?')[0])}</i>`}<span class="n"><b>${esc2(t.symbol || '')}</b><small>${esc2(t.name || '')}</small></span><span class="m">${fu(t.mcap ?? t.fdv)}<small>${esc2(t.launchpad || '')}${t.firstPool?.createdAt ? ' · ' + age(t.firstPool.createdAt) : ''}</small></span></div>`).join('') : '<div class="trx-ge">No coin found</div>'
      gs.hidden = document.activeElement !== q
    }, 220)
  }
  function openCoin(m) {
    if (!m) return
    stat.opens++
    location.hash = '#coin/' + m
  }

  // ---------------------------------------------------------------- Launch: a copy of any coin through dzz (Axiom's button, but straight
  // into a dzz launch). One click: a new draft on your setup (Launch slot 1 when it holds one, else the last draft you used: pad,
  // pair, fees, dev buy, launch from, launch mode, tasks), this coin's name, ticker, description, links and picture filled in
  // (DzzLaunchTools.clone: Jupiter + /api/caimg; the picture's bytes go into the draft, uploaded with the launch like any picture),
  // the launch card open for "Hold to launch". Shift+click (or "Launch now" on right-click): the same, then one confirm and it goes.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  let launching = false, lmenu = null
  async function launchCopy(mint, o = {}) {
    if (launching) return; launching = true
    const t = T.get(mint) || {}, sym = t.sym ? '$' + t.sym : short(mint), tt = toastNew(`Making a launch from ${sym}…`, 't-pend', 30000)
    try { window.DzzLaunchTools?.prefetch?.(mint, { name: t.name, sym: t.sym, icon: t.icon }) } catch {}
    try {
      const L = window.DzzLaunches, Q = window.DzzQuickLaunch, LT = window.DzzLaunchTools
      if (!L?.new || !LT?.clone) throw new Error('the Launch page is still loading, try again in a moment')
      if (location.hash.split('&')[0] !== '#launch') { location.hash = '#launch'; await sleep(160) }
      let from = 'a new draft'
      if (Q?.slots?.()?.[0] && Q.use) { await Q.use(1); from = 'Launch slot 1' }
      else {
        const last = [...(L.list?.() || [])].filter((d) => d && d.venue).sort((a, b) => (b.liveAt || b.at || 0) - (a.liveAt || a.at || 0))[0]
        if (last && Q?.snap && Q?.apply) { L.select(last.id); await sleep(80); const snap = Q.snap(); L.new(); await sleep(60); if (snap) await Q.apply(snap); from = 'your last setup' }
        else L.new()
      }
      await sleep(60)
      // only this coin's picture: whatever the setup carried goes first
      if (typeof pic64 !== 'undefined' && pic64) $('pvX')?.click()
      const r = await LT.clone(mint, (m) => tt.set(m, 't-pend', { ttl: 30000 }), { name: t.name, sym: t.sym, icon: t.icon })
      if ($('lcBack')?.hidden) L.open?.()
      const ready = !!($('name')?.value && $('sym')?.value && typeof pic64 !== 'undefined' && pic64)
      tt.set(`${r.sym ? '$' + r.sym : r.name} ready on ${from}${r.pic ? '' : ' (no picture found: add one)'}${ready && !o.now ? ': hold to launch' : ''}`, 't-ok', { ttl: 7000 })
      if (o.now) {
        if (!ready || typeof launch !== 'function') return toastNew('It needs a name, ticker and picture before it can launch: check the card', 't-err')
        const sum = Q?.summary?.() || ''
        if ($('lcBack') && !$('lcBack').hidden) $('lcDone')?.click()   // the card saves and closes first: the confirm shows over the page, not under the card
        const ok = await (window.dzzAsk?.(`Launch $${$('sym').value} now?`, `${$('name').value} · $${$('sym').value}${sum ? ' · ' + sum : ''}. It goes out as soon as you confirm.`, 'Launch now') ?? Promise.resolve(confirm(`Launch $${$('sym').value} now?`)))
        if (ok) launch()   // eslint-disable-line no-undef
        else L.open?.()
      }
    } catch (e) { tt.set(`Launch from ${sym}: ${String(e?.message || e).slice(0, 120)}`, 't-err', { ttl: 9000 }) }
    finally { launching = false }
  }
  function launchMenu(btn, m, x, y) {
    lmenu?.remove()
    lmenu = document.createElement('div'); lmenu.className = 'trx-pop'; lmenu.style.minWidth = '210px'
    lmenu.innerHTML = `<div class="t-wl"><button type="button" data-l="draft"><i style="border:0">${ic('rocket')}</i><span>Open as a draft</span><small>click</small></button><button type="button" data-l="now"><i style="border:0">${ic('bolt')}</i><span>Launch now</span><small>shift+click</small></button></div>`
    document.body.append(lmenu)
    lmenu.style.left = Math.min(innerWidth - lmenu.offsetWidth - 8, x) + 'px'; lmenu.style.top = Math.min(innerHeight - lmenu.offsetHeight - 8, y) + 'px'
    lmenu.onclick = (e) => { const b = e.target.closest('[data-l]'); if (!b) return; lmenu.remove(); lmenu = null; launchCopy(m, { now: b.dataset.l === 'now', btn }) }
  }
  // the copy starts reading the coin the moment the pointer reaches its Launch button, so the click finds it ready
  document.addEventListener('pointerover', (e) => { const b = e.target.closest?.('.trx-lb, [data-launch]'); if (!b || b._pre) return; b._pre = 1; const m = b.dataset.launch || b.closest('[data-m]')?.dataset.m, t = m && T.get(m); if (m) try { window.DzzLaunchTools?.prefetch?.(m, { name: t?.name, sym: t?.sym, icon: t?.icon }) } catch {} }, { passive: true })
  document.addEventListener('contextmenu', (e) => { const b = e.target.closest?.('.trx-lb, [data-launch]'); if (!b) return; e.preventDefault(); const m = b.dataset.launch || b.closest('[data-m]')?.dataset.m; if (m) launchMenu(b, m, e.clientX, e.clientY) })
  document.addEventListener('pointerdown', (e) => { if (lmenu && !lmenu.contains(e.target)) { lmenu.remove(); lmenu = null } }, true)
  // shared with the coin page: the venue check (SOL-paired only), the buy, and the ledger of what each buy cost
  async function buyWith(mint, ws, amt, note) {
    const v = await DzzTrade.venueOf(mint)
    const q = v?.state?.quoteSymbol
    if ((v?.venue === 'pump' && v.state && v.state.sol === false) || (DzzTrade.isMeteora(v?.venue) && q && q !== 'SOL')) throw new Error(`paired with ${q && q !== 'quote' ? q : 'a token'}, not SOL: trade it from the Launch page's Live screen`)
    const r = await DzzTrade.buyBundle({ mint, wallets: ws.map((w) => ({ secret: w.secretKey, sol: amt })), slippage: 20 }, note)
    ledger(mint, 'b', (r?.results || []).filter((x) => x?.ok).reduce((a, x) => a + (+x.sol || amt), 0) || (r?.sigs?.length && !r?.results ? amt * ws.length : 0))
    return r
  }
  function ledger(mint, side, sol) { if (!(sol > 0)) return; try { const L = JSON.parse(localStorage.getItem('dzz-trenches-ledger') || '{}'); const x = (L[mint] ||= { b: 0, s: 0, at: 0 }); x[side] += sol; x.at = now(); localStorage.setItem('dzz-trenches-ledger', JSON.stringify(L)) } catch {} }
  let toastBox = null
  function toastNew(text, kind = 't-pend', ttl) {
    toastBox ||= Object.assign(document.createElement('div'), { className: 'trx-toasts' }); if (!toastBox.isConnected) document.body.append(toastBox)
    const el = document.createElement('div'); toastBox.append(el)
    while (toastBox.children.length > 4) toastBox.firstElementChild.remove()
    let tm = 0
    const bye = () => { clearTimeout(tm); el.remove() }
    const set = (tx, k = kind, o = {}) => {
      el.className = 'trx-toast ' + k
      const name = (a) => { const w = (o.ws || []).find((x) => x.publicKey === a); return w?.name || short(a) }
      const list = Array.isArray(o.res) && (o.res.length > 1 || o.res.some((x) => !x?.ok)) ? `<ul>${o.res.map((x) => `<li>${x?.ok ? ic('check', 't-ok') : ic('close', 't-err')}<b>${esc(name(x?.address))}</b>${x?.ok ? (x.sig ? `<a href="https://solscan.io/tx/${esc(x.sig)}" target="_blank" rel="noopener" style="margin-left:auto;color:var(--t3);font:500 11px var(--mono);text-decoration:none">${esc(x.sig.slice(0, 8))}…</a>` : '') : `<span class="t-err">${esc(String(x?.error || 'failed').slice(0, 60))}</span>`}</li>`).join('')}</ul>` : ''
      el.innerHTML = `<div class="t-hd"><i></i><span>${esc(tx)}</span>${o.sig ? `<a href="https://solscan.io/tx/${esc(o.sig)}" target="_blank" rel="noopener">${esc(o.sig.slice(0, 8))}…</a>` : ''}<button type="button" title="Close">${ic('close')}</button></div>${list}`
      el.querySelector('.t-hd button').onclick = bye
      clearTimeout(tm); tm = setTimeout(bye, o.ttl || ttl || (k === 't-pend' ? 60000 : 7000))
    }
    set(text, kind)
    return { set, bye }
  }

  // ---------------------------------------------------------------- Jupiter: the three lists and the cards on screen
  const post = (path, body, ms = 8000) => fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) }).then((r) => { if (!r.ok) throw new Error('jupiter ' + r.status); return r.json() })
  const get = (path, ms = 8000) => fetch(API + path, { signal: AbortSignal.timeout(ms) }).then((r) => { if (!r.ok) throw new Error('jupiter ' + r.status); return r.json() })
  let gemsBusy = false, lastGems = 0
  async function gems(all) {
    if (gemsBusy) return; gemsBusy = true
    const tf = '24h', body = { recent: serverF(S.f.new, tf) }
    if (all) { body.aboutToGraduate = serverF(S.f.final, tf); body.graduated = serverF(S.f.grad, tf) }
    try {
      const j = await post('/v1/assets/gems', body)
      for (const a of j?.recent?.assets || []) fromJ(a, 'recent')
      for (const a of j?.aboutToGraduate?.assets || []) fromJ(a, 'final')
      for (const a of j?.graduated?.assets || []) fromJ(a, 'graduated')
      stat.polls++; lastGems = now(); kick(true); paintStatus()
    } catch { stat.pollErr++; paintStatus() } finally { gemsBusy = false }
  }
  const gemsNow = () => { if (active) gems(true) }
  let enrBusy = false
  async function enrich() {
    if (enrBusy || S.tab === 'trending') return
    const want = []
    for (const c of Object.values(C)) for (const m of c.vis) { const t = T.get(m); if (t && now() - t.enrAt > 2000) want.push(t) }
    want.sort((a, b) => a.enrAt - b.enrAt)
    if (want.length < 60) { const have = new Set(want), more = []; for (const t of T.values()) if (t.pulse && (!t.full || t.mc == null) && !have.has(t) && (t.srcJ || now() - t.created > 4000) && now() - t.enrAt > 15000) more.push(t); more.sort((a, b) => a.enrAt - b.enrAt); want.push(...more.slice(0, 60 - want.length)) }
    if (!want.length) return
    const ids = want.slice(0, 60)
    enrBusy = true
    try {
      for (const t of ids) t.enrAt = now()
      const j = await get('/v1/assets/search?query=' + ids.map((t) => t.m).join(','))
      for (const a of Array.isArray(j) ? j : []) fromJ(a, null)
      stat.enrich++; kick(true)
    } catch {} finally { enrBusy = false }
  }
  function prune() {
    const shown = new Set(); for (const c of Object.values(C)) for (const m of c.rows.keys()) shown.add(m)
    for (const m of trendRows.keys()) shown.add(m)
    const keep = window.DzzCoin?.current?.(), old = now() - 6 * 60e3
    for (const [m, t] of T) if (!shown.has(m) && t.touched < old && m !== hoverM && m !== keep) T.delete(m)
    if (T.size > 2500) { const l = [...T.values()].filter((t) => !shown.has(t.m)).sort((a, b) => a.touched - b.touched); for (const t of l.slice(0, T.size - 2000)) T.delete(t.m) }
    for (const k of ['delays', 'srvDelays', 'jupDelays']) if (stat[k].length > 500) stat[k].splice(0, stat[k].length - 500)
  }

  // ---------------------------------------------------------------- Trending
  let trendList = [], trendAt = 0, trendBusy = false, trendDirty = false
  const trendRows = new Map()
  const ATH = new Map(); const athQ = []; let athRun = 0
  async function trendLoad(force) {
    if (trendBusy || (!force && now() - trendAt < 11000)) return
    trendBusy = true; $('trxTSt').textContent = 'Updating…'
    try {
      const { tf, cat, pad } = S.trend
      const j = await get(`/v2/assets/${cat}/${tf}?limit=100${pad ? '&launchpads=' + encodeURIComponent(pad) : ''}`)
      trendList = (j?.assets || []).map((a) => { const t = fromJ(a, 'trend'); if (t) { t.tj = a; t.full = true } return t }).filter(Boolean)
      trendAt = now(); $('trxTSt').textContent = `${trendList.length} coins · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
      trendPaint()
    } catch { $('trxTSt').textContent = 'Jupiter did not answer, retrying' } finally { trendBusy = false }
  }
  const tfStats = (t) => t.tj?.['stats' + S.trend.tf] || t.j?.['stats' + S.trend.tf] || {}
  const TVAL = { mc: (t) => t.mc, ath: (t) => Math.max(ATH.get(t.m) || 0, t.mc || 0) || null, liq: (t) => t.liq, vol: (t) => { const s = tfStats(t); return (s.buyVolume || 0) + (s.sellVolume || 0) }, tx: (t) => { const s = tfStats(t); return (s.numBuys || 0) + (s.numSells || 0) }, hold: (t) => t.hold, fees: (t) => t.fees, kol: (t) => t.tj?.ctLikes ?? null }
  function trendPaint() {
    trendDirty = false
    if (!trendEl || trendEl.hidden) return
    let list = trendList.filter((t) => matchQ(t) && (S.showHidden || !hiddenWhy(t)))
    const so = S.trend.sort[S.trend.tf]
    if (so && TVAL[so.k]) { const f = TVAL[so.k]; list = [...list].sort((a, b) => ((f(a) ?? -Infinity) - (f(b) ?? -Infinity)) * (so.d === 1 ? 1 : -1)) }
    trendEl.querySelectorAll('th[data-k]').forEach((th) => { th.classList.toggle('t-s', so?.k === th.dataset.k); th.classList.toggle('t-asc', so?.k === th.dataset.k && so.d === 1) })
    $('trxTEmpty').hidden = list.length > 0; if (!list.length) $('trxTEmpty').textContent = trendAt ? (query ? 'No coin matches the search' : 'Nothing trending for this filter') : 'Loading…'
    const body = $('trxTBody'), want = new Set(list.map((t) => t.m)), qb = ic('rocket') + 'Launch'
    for (const [m, r] of trendRows) if (!want.has(m)) { r.tr.remove(); trendRows.delete(m) }
    let ref = body.firstChild
    list.forEach((t, i) => {
      let r = trendRows.get(t.m)
      if (!r) { const tr = document.createElement('tr'); tr.dataset.m = t.m; r = { tr, k: '' }; trendRows.set(t.m, r); athObs?.observe(tr) }
      const s = tfStats(t), b = s.numBuys || 0, sl = s.numSells || 0, chg = s.priceChange, ath = TVAL.ath(t), au = t.tj?.audit || {}
      const key = [i, t.icon, t.mc, chg, ath, t.liq, b, sl, s.buyVolume, s.sellVolume, t.hold, t.fees, t.tj?.ctLikes, t.tj?.smartCtLikes, t.top10, t.dev, t.dexPaid, qb, t.x, t.web, t.tg].join('|')
      if (r.k !== key) {
        r.k = key
        r.tr.innerHTML = `<td class="t-rk">${i + 1}</td><td class="t-tk"><div class="trx-tk"><span class="t-av">${t.icon ? `<img src="${esc(t.icon)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false" onerror="this.remove()">` : esc((t.sym || '?').slice(0, 2))}</span><div><b>${esc(t.sym || '—')}</b><span>${esc(fAge(now() - (t.created || now())))}${t.x ? `<a href="${esc(t.x)}" target="_blank" rel="noopener" data-xprev="${esc(t.x)}">${ic('x')}</a>` : ''}${t.web ? `<a href="${esc(t.web)}" target="_blank" rel="noopener">${ic('web')}</a>` : ''}${t.tg ? `<a href="${esc(t.tg)}" target="_blank" rel="noopener">${ic('tg')}</a>` : ''}<span style="overflow:hidden;text-overflow:ellipsis">${esc(t.name)}</span></span></div></div></td>`
          + `<td><b>${fU(t.mc)}</b><span class="t-sub ${chg > 0 ? 'trx-up' : chg < 0 ? 'trx-dn' : ''}">${chg == null ? '' : (chg > 0 ? '+' : '') + (Math.abs(chg) >= 1000 ? fN(chg) : chg.toFixed(1)) + '%'}</span></td>`
          + `<td>${ath ? fU(ath) : '—'}${ath && t.mc ? `<span class="t-sub" style="color:var(--t3)">${t.mc >= ath * 0.98 ? 'at ATH' : '-' + Math.round((1 - t.mc / ath) * 100) + '%'}</span>` : ''}</td>`
          + `<td>${fU(t.liq)}</td><td><b>${fU(TVAL.vol(t))}</b></td>`
          + `<td><b>${fI(b + sl)}</b><span class="t-sub t-bs"><span class="trx-up">${fI(b)}</span> / <span class="trx-dn">${fI(sl)}</span></span></td>`
          + `<td>${fI(t.hold)}</td><td>${t.fees == null ? '—' : SOLM + fS(t.fees)}</td>`
          + `<td>${t.tj?.ctLikes != null ? fI(t.tj.ctLikes) : '—'}${t.tj?.smartCtLikes ? `<span class="t-sub" style="color:rgb(var(--acc-rgb))">${fI(t.tj.smartCtLikes)} smart</span>` : ''}</td>`
          + `<td>${t.top10 != null ? `<span class="trx-p ${red(t.top10, 15)}" title="Top 10 holders">${ic('user')}${fP(t.top10)}</span>` : ''}${t.dev != null ? `<span class="trx-p ${red(t.dev, 15)}" title="Dev holds">${ic('dev')}${fP(t.dev)}</span>` : ''}${t.tj?.mintAuthority && !au.mintAuthorityDisabled ? `<span class="trx-p t-a" title="Mint authority not revoked">Mint</span>` : ''}${t.tj?.freezeAuthority && !au.freezeAuthorityDisabled ? `<span class="trx-p t-a" title="Freeze authority not revoked">Freeze</span>` : ''}${t.dexPaid ? `<span class="trx-p t-dex" title="DexScreener profile paid">Paid</span>` : ''}</td>`
          + `<td class="t-qb"><button type="button" class="trx-lb" data-act="launch" title="Launch a copy on dzz. Shift+click: launch now">${qb}</button></td>`
      }
      if (r.tr === ref) ref = ref.nextSibling; else body.insertBefore(r.tr, ref)
    })
  }
  let athObs = null
  function athInit() { athObs = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const m = e.target.dataset.m; if (m && !ATH.has(m) && !athQ.includes(m)) { athQ.push(m); athPump() } } }, { root: trendEl.querySelector('.trx-tw'), rootMargin: '100px 0px' }) }
  function athPump() {
    while (athRun < 3 && athQ.length) {
      const m = athQ.shift(); if (ATH.has(m)) continue
      athRun++; ATH.set(m, 0)
      get(`/v2/charts/${m}?interval=1_HOUR&to=${now() + 60000}&candles=1000&type=mcap&quote=usd`, 10000).then((j) => {
        let hi = 0; for (const c of j?.candles || []) if (c.high > hi) hi = c.high
        ATH.set(m, hi); if (T.get(m)) { dirty.add(m); trendDirty = true; kick() }
      }).catch(() => ATH.delete(m)).finally(() => { athRun--; athPump() })
    }
  }

  // ---------------------------------------------------------------- status + lifecycle
  function paintStatus() {
    const el = $('trxSt'); if (!el) return
    const ds = window.DzzStream, s = ds?.status?.() || 'off', lat = ds?.latency?.()
    const jupOk = now() - lastGems < 10000, live = s === 'open'
    el.className = 'trx-st ' + (jupOk ? 't-ok' : live ? 't-warn' : '')
    el.querySelector('span').textContent = live ? `Live${lat != null ? ' ' + lat + ' ms' : ''}` : jupOk ? 'Jupiter' : 'Connecting'
    el.title = `Jupiter: ${jupOk ? 'updated ' + Math.round((now() - lastGems) / 1000) + ' s ago' : 'waiting'} · dzz stream: ${s}${lat != null ? ` (${lat} ms)` : ''}`
  }
  let active = false, timers = [], offNew = null, offSt = null
  function setH() { if (!root || !active) return; const top = root.getBoundingClientRect().top + scrollY, bar = document.querySelector('.sbar')?.offsetHeight || 30; root.style.setProperty('--trxh', Math.max(420, Math.floor(innerHeight - top - bar - 8)) + 'px') }
  function start() {
    if (active) return
    if (!build()) return
    active = true; document.documentElement.classList.add('trx-on')
    paintTop(); setH()
    // back from a coin: the same scroll, nothing paused under a pointer that is no longer there
    for (const c of Object.values(C)) { c.paused = false; c.el.classList.remove('t-paused'); if (c.scroll) c.list.scrollTop = c.scroll }
    requestAnimationFrame(() => { setH(); for (const c of Object.values(C)) if (c.scroll && c.list.scrollTop !== c.scroll) c.list.scrollTop = c.scroll })
    gems(true)
    let n = 0
    timers.push(setInterval(() => { if (document.hidden) return; n++; if (S.tab !== 'trending') gems(n % 3 === 0) }, 1500))
    timers.push(setInterval(() => { if (!document.hidden) enrich() }, 2500))
    timers.push(setInterval(() => { if (document.hidden) return; const t = now(); for (const c of Object.values(C)) for (const m of c.vis) { const r = c.rows.get(m); if (r) tickAge(r, t) } paintStatus() }, 1000))
    timers.push(setInterval(() => { if (!document.hidden && S.tab === 'trending') trendLoad() }, 3000))
    timers.push(setInterval(prune, 30000))
    if (!athObs) athInit()
    if (window.DzzStream) { let firstB = true; offNew = DzzStream.onNew((list) => { backlog = firstB && (list || []).length > 3; firstB = false; for (const x of list || []) fromS(x); backlog = false; kick(true) }); offSt = DzzStream.onStatus(paintStatus) }
    if (S.tab === 'trending') trendLoad(true)
    window.DzzChart?.load?.().catch(() => {})   // the coin page's chart library, ready before the first click
    kick(true, true)
  }
  function stop() {
    if (!active) return
    for (const c of Object.values(C)) c.scroll = c.list.scrollTop
    active = false; document.documentElement.classList.remove('trx-on')
    for (const t of timers) clearInterval(t); timers = []
    try { offNew?.() } catch {} try { offSt?.() } catch {} offNew = offSt = null
    unhover(); closePop()
  }
  const onTrenches = () => (location.hash.slice(1).split('&')[0] || '') === 'trenches'
  // the Launch page's card is a full-window overlay on <body>: coming back here (browser Back after a Launch) saves and closes it
  const closeLaunchCard = () => { const lb = document.getElementById('lcBack'); if (lb && !lb.hidden) document.getElementById('lcDone')?.click() }
  function route() { if (onTrenches()) { closeLaunchCard(); start() } else stop() }
  addEventListener('hashchange', route)
  addEventListener('resize', () => { setH(); if (active) paintTop() })
  document.addEventListener('visibilitychange', () => { if (!document.hidden && active) { gems(true); kick(true) } })
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', route) : route()

  window.DzzTrenches = {
    stats: () => { const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]) }; return { tokens: T.size, streamNew: stat.streamNew, jupNew: stat.jupNew, streamDelayP50: q(stat.delays, 0.5), streamDelayP95: q(stat.delays, 0.95), jupDelayP50: q(stat.jupDelays, 0.5), jupDelayP95: q(stat.jupDelays, 0.95), polls: stat.polls, pollErr: stat.pollErr, enrich: stat.enrich, updates: stat.updates, opens: stat.opens, hidden: { ca: H.ca.size, dev: H.dev.size, kw: H.kw.length }, rows: Object.fromEntries(Object.entries(C).map(([k, c]) => [k, c.rows.size])), totals: Object.fromEntries(Object.entries(C).map(([k, c]) => [k, c.total])), secs: Math.round((now() - stat.start) / 1000) } },
    tokens: () => T, token: (m) => T.get(m), refresh: () => { gems(true); trendLoad(true) }, open: openCoin,
    ingest: (assets, cat = null) => { for (const x of assets || []) fromJ(x, cat); kick(true) },
    fromAsset: (a) => fromJ(a, null),
    // shared with the coin page
    launch: (m, o) => launchCopy(m, o || {}), picked, solWallets, walletPop: (a) => walletPop(a), balances, buyWith, ledger, toast: toastNew, ic, sprite, fmt: { fU, fI, fP, fS, fN, fAge, fAmt, short, red, xHandle }, pad: { logo: padLogo, name: padName, color: padColor },
    hidden: () => ({ ca: [...H.ca], dev: [...H.dev], kw: [...H.kw] }), isHidden: (t) => !!hiddenWhy(typeof t === 'string' ? T.get(t) || { m: t, name: '', sym: '' } : t), hideCoin, hideDev, unhide,
  }
})()
