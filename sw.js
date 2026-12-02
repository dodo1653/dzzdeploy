// dzz as an installed app. This worker exists so browsers offer "Install"; it caches nothing on purpose: launches, fees,
// wallets and sign-in always come live from the network, never from a stale copy.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
