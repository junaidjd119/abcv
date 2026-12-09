// Service Worker for GymTranning - Offline Caching
const CACHE_NAME = 'gymtranning-v12';  // bumped: AAA arcade redesign round (versioned arcade assets ?v=12 — a new deploy can never serve mixed old/new code); old v11 cache is evicted on activate
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/caloriecalculator.html',
  '/health-calculators.html',
  '/workoutplanner.html',
  '/dietplanner.html',
  '/blog.html',
  '/about.html',
  '/faq.html',
  '/contact.html',
  '/css/tailwind.min.css',
  '/layout.js',
  // NOTE: the ads script was removed from precache (R122 — its <script>
  // include has been removed from all templates). The fetch handler below
  // still caches it on demand if any page ever loads it again.
  '/js/lite-yt-embed.min.js',  // KEPT (R123 correction): loaded by 3 live root
  // pages (top-5-bicep/chest, top-7-back); a /blog/js/ copy serves 7 blog pages.
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/og-image.jpg',
  '/favicon.svg',
  '/sitemap.html',
  '/logo.png',
  '/logo_cropped.png',
  // Arcade Game 1 (precached so a fixed shell/game/CSS is never stale;
  // the ~2 MB Three.js vendor is NOT precached — it caches on demand).
  // All arcade assets are versioned (?v=12, matching the import map in
  // gym-empire-arcade.html): the worker is cache-first, so only immutable
  // versioned URLs are safe to precache — unversioned URLs let a new HTML
  // page run stale JS indefinitely after a deploy (seen live after PR #98).
  '/gym-empire-arcade.html',
  '/arcade/js/arcade-shell.js?v=12',
  '/arcade/js/gym-simulator.js?v=12',
  '/arcade/js/character.js?v=12',
  '/arcade/js/economy.js?v=12',
  '/arcade/js/audio-synth.js?v=12',
  '/arcade/css/arcade.css?v=12',
  // Arcade Games 2-4 + GLB character (precached so all four games work
  // offline on first load; the ~2 MB Three.js vendor still caches on demand).
  '/arcade/js/bodybuilding.js?v=12',
  '/arcade/js/workout-challenge.js?v=12',
  '/arcade/js/fitness-adventure.js?v=12',
  '/arcade/js/glb-character.js?v=12',
  '/arcade/js/athlete2d.js?v=12',
  '/arcade/css/games.css?v=12',
  '/arcade/models/casual-character.glb?v=12',
  '/arcade/vendor/three/examples/jsm/loaders/GLTFLoader.js',
  '/arcade/vendor/three/examples/jsm/utils/SkeletonUtils.js',
  'https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&family=Montserrat:wght@600;700;800;900&display=swap',
  'https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;700;800;900&family=Inter:wght@300;400;500;600;700;800&display=swap',
  'https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&family=Montserrat:wght@600;700;800;900&display=swap',
  // NOTE (R123, verified 2026-12-07): the three font CSS URLs above are all
  // live-used by some template (600;700;800: index/search/medicines/calc.;
  // 700;800;900: blog/links/404; Outfit+Inter: workoutplanner) — only the
  // exact duplicate of the 600;700;800 URL was removed. Do NOT drop the
  // Outfit/Inter entry on "unused" grounds; it is used.
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css',
  'https://cdn.jsdelivr.net/npm/lite-youtube-embed@0.3.3/src/lite-yt-embed.min.css',
  'https://cdn.jsdelivr.net/npm/lite-youtube-embed@0.3.3/src/lite-yt-embed.js'
];

// Install event - cache static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Caching static assets');
        // Cache each asset individually (R123): cache.addAll() failed the
        // whole install when any single asset failed. Failures are logged
        // and skipped; the fetch handler caches on demand afterwards.
        return Promise.all(STATIC_ASSETS.map((url) => {
          const request = new Request(url, { credentials: 'same-origin' });
          return cache.add(request).catch((err) => {
            console.log('[SW] Skipped uncacheable asset:', url, err);
          });
        }));
      })
      .catch(err => console.log('[SW] Install failed:', err))
  );
  self.skipWaiting();
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Cache size eviction (R123): the old fetch handler cached every 200
// 'basic' response with no limit (unbounded growth). Cap the cache and
// delete the oldest entries first (cache.keys() is insertion-ordered).
const MAX_CACHE_ENTRIES = 150;
function trimCache(cache) {
  return cache.keys().then((keys) => {
    if (keys.length > MAX_CACHE_ENTRIES) {
      const excess = keys.slice(0, keys.length - MAX_CACHE_ENTRIES);
      return Promise.all(excess.map((key) => cache.delete(key)));
    }
  }).catch(() => {});
}

// Fetch event - serve from cache, fallback to network
self.addEventListener('fetch', (event) => {
  // Skip non-GET requests
  if (event.request.method !== 'GET') return;

  // Skip chrome-extension and other non-http(s) requests
  if (!event.request.url.startsWith('http')) return;

  // Navigation requests are NETWORK-FIRST with cache fallback: a pure
  // cache-first handler can serve stale HTML indefinitely (old games
  // survived hard refreshes). Other GETs stay cache-first below.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, copy).then(() => trimCache(cache));
            });
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then((cached) => {
            return cached || caches.match('/index.html');
          });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then((cachedResponse) => {
        // Return cached response if found
        if (cachedResponse) {
          return cachedResponse;
        }

        // Otherwise fetch from network
        return fetch(event.request)
          .then((networkResponse) => {
            // Don't cache non-successful responses
            if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
              return networkResponse;
            }

            // Clone response for caching
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME)
              .then((cache) => {
                return cache.put(event.request, responseToCache)
                  .then(() => trimCache(cache));
              });

            return networkResponse;
          })
          .catch(() => {
            // Offline fallback for HTML pages
            if (event.request.mode === 'navigate') {
              return caches.match('/index.html');
            }
            // For other resources, return a generic offline response
            return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
          });
      })
  );
});

// Background sync for offline actions (if needed)
self.addEventListener('sync', (event) => {
  if (event.tag === 'background-sync') {
    event.waitUntil(doBackgroundSync());
  }
});

async function doBackgroundSync() {
  // Placeholder for background sync logic
  console.log('[SW] Background sync triggered');
}

// Push notification handling (if needed in future)
self.addEventListener('push', (event) => {
  if (event.data) {
    const data = event.data.json();
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/og-image.jpg',
      badge: '/favicon.ico'
    });
  }
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow(event.notification.data?.url || '/')
  );
});