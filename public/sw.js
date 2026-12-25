const CACHE_PREFIX = 'highlight-recall-'
const CACHE_NAME = `${CACHE_PREFIX}v0.5.1`
const APP_SCOPE = '/highlight-recall/'
const CORE_ASSETS = [APP_SCOPE, `${APP_SCOPE}manifest.webmanifest`, `${APP_SCOPE}favicon.svg`]

self.addEventListener('install', (event) => {
  // 'reload' skips the browser's own cache, which may still hold the previous page
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(CORE_ASSETS.map((url) => new Request(url, { cache: 'reload' }))),
      ),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        // other apps on this address keep their caches
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      ),
  )
  self.clients.claim()
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  // The page itself comes from the network, so a new version is seen at once;
  // the saved copy is for when there is no connection.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          if (response.ok) caches.open(CACHE_NAME).then((cache) => cache.put(APP_SCOPE, copy))
          return response
        })
        .catch(() => caches.match(APP_SCOPE)),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached

      return fetch(request)
        .then((response) => {
          const copy = response.clone()
          if (response.ok && new URL(request.url).pathname.startsWith(APP_SCOPE)) {
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => caches.match(APP_SCOPE))
    }),
  )
})
