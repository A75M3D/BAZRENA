/* ═══════════════════════════════════════════════════════════
   BranZar Service Worker v9.16.12
   ✅ v9.16.11: recover abandoned email-verification sessions on signup
   ═══════════════════════════════════════════════════════════ */
const SW_VERSION = '9.16.32';
const CACHE_NAME = `branzar-${SW_VERSION}`;
const STATIC_CACHE = `${CACHE_NAME}-static`;
const RUNTIME_CACHE = `${CACHE_NAME}-runtime`;
const IMAGE_CACHE = `${CACHE_NAME}-images`;


/* 🆕 v9.15.0: Dexie مضاف، store-limits محذوف */
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/onboarding.html',
  '/manifest.json',
  '/offline.html',
  '/styles.css',
  '/ui-polish.css',
  '/b.webp',
  '/js/dexie.min.js',
  '/js/neon-client.js',
  '/js/core.js',
  '/js/data.js',
  '/js/ui.js',
  '/js/app.js',
  '/privacy.html',
  '/terms.html',
  '/about.html',
  '/dev.html',
];

function shouldBypass(url) {
  const h = url.hostname;

  return h.endsWith('.neon.tech') ||
         h.includes('google-analytics.com') ||
         h.includes('googletagmanager.com');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) =>
      Promise.all(
        STATIC_ASSETS.map((asset) =>
          cache.add(asset).catch((err) => {
            console.warn('[SW] Precach fail:', asset, err);
          })
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => ![STATIC_CACHE, RUNTIME_CACHE, IMAGE_CACHE].includes(key))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients.matchAll({ type: 'window' }).then((clients) => {
          clients.forEach((client) => {
            client.postMessage({
              type: 'SW_ACTIVATED',
              version: SW_VERSION
            });
          });
        })
      )
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;
  if (url.protocol === 'chrome-extension:' || url.protocol === 'view-source:') return;
  if (shouldBypass(url)) return;

  const accept = request.headers.get('accept') || '';

  // صفحات HTML: الشبكة أولاً
  if (request.mode === 'navigate' || accept.includes('text/html')) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, copy).catch(() => {});
            });
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then(
            (cached) =>
              cached ||
              caches.match('./offline.html').then(
                (offline) => offline || caches.match('./index.html')
              )
          )
        )
    );
    return;
  }

  // الصور والخطوط: الكاش أولاً
  if (
    request.destination === 'image' ||
    request.destination === 'font' ||
    /\.(png|jpg|jpeg|svg|webp|gif|ico|woff2?|ttf|otf|eot)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const networkFetch = fetch(request)
            .then((response) => {
              if (response && (response.status === 200 || response.type === 'opaque')) {
                cache.put(request, response.clone()).catch(() => {});
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
    return;
  }

  // JavaScript وCSS: الشبكة أولاً
  if (
    request.destination === 'script' ||
    request.destination === 'style' ||
    /\.(js|css)$/i.test(url.pathname)
  ) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && (response.status === 200 || response.type === 'opaque')) {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => {
              cache.put(request, copy).catch(() => {});
            });
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // باقي الملفات
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(RUNTIME_CACHE).then((cache) => {
            cache.put(request, copy).catch(() => {});
          });
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'GET_VERSION') {
    const payload = { type: 'SW_VERSION', version: SW_VERSION };

    if (event.ports && event.ports[0]) {
      try { event.ports[0].postMessage(payload); } catch (e) {}
    } else if (event.source && event.source.postMessage) {
      try { event.source.postMessage(payload); } catch (e) {}
    }
    return;
  }

  if (data.type === 'CHECK_UPDATE') {
    self.registration.update().catch(() => {});
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  let targetUrl = (event.notification.data && event.notification.data.url) || './';

  try {
    targetUrl = new URL(targetUrl, self.location.origin).href;
  } catch (e) {
    targetUrl = self.location.origin + '/';
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          try {
            const current = new URL(client.url);
            const target = new URL(targetUrl);
            if (current.origin === target.origin &&
                current.pathname === target.pathname &&
                'focus' in client) {
              return client.focus();
            }
          } catch (e) {}
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
