/*
 * The game's service worker. It never keeps a copy of the game: every page
 * comes from the internet, so players always get the newest version. All it
 * adds is a page that says "You're offline", shown when there's no connection.
 * Scripts, Google Maps, Street View and Firebase never pass through it.
 */
const CACHE = 'offline-1' // after changing offline.html, change the number
const OFFLINE = '/offline.html'

self.addEventListener('install', (event) => {
  self.skipWaiting()
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request(OFFLINE, { cache: 'reload' }))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name)
    // Lets the browser ask for the page while this worker is still waking up.
    await self.registration.navigationPreload?.enable()
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  // "/__/" is where Firebase keeps the Google sign-in pages.
  if (request.mode !== 'navigate' || new URL(request.url).pathname.startsWith('/__/')) return
  event.respondWith((async () => {
    try {
      return (await event.preloadResponse) ?? (await fetch(request))
    } catch {
      return (await caches.match(OFFLINE)) ?? Response.error()
    }
  })())
})
