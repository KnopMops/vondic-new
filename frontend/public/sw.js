const CACHE_NAME = 'vondic-pwa-v5';
const AUTH_META_CACHE = 'vondic-sw-meta';
const AUTH_META_KEY = '/__vondic_auth_state__';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(['/', '/web', '/manifest.webmanifest', '/icon-192.png', '/logo.png']).catch(() => {})
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_NAME && k !== AUTH_META_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function writeSwAuthUsers(users) {
  try {
    const cache = await caches.open(AUTH_META_CACHE);
    const list = Array.isArray(users) ? users.filter((u) => typeof u === 'string' && u.length > 0) : [];
    await cache.put(
      AUTH_META_KEY,
      new Response(JSON.stringify({ users: list, updatedAt: Date.now() }), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // ignore
  }
}

async function readSwAuthUsers() {
  try {
    const cache = await caches.open(AUTH_META_CACHE);
    const resp = await cache.match(AUTH_META_KEY);
    if (!resp) return null; // unknown (legacy SW before v5)
    const data = await resp.json();
    return Array.isArray(data.users) ? data.users : [];
  } catch {
    return null;
  }
}

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'VONDIC_AUTH_SYNC') {
    event.waitUntil(writeSwAuthUsers(msg.users || []));
  }
});

function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    fetch(request)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    url.origin !== self.location.origin ||
    event.request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/grpc/') ||
    url.pathname.startsWith('/public/') ||
    url.pathname.startsWith('/media/')
  ) {
    return;
  }

  // Immutable hashed assets & WebP stickers: Cache-First (zero bandwidth on weak mobile connections!)
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/stickers/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // App shell & pages: Network-First with 3.5s weak-network timeout -> falls back to cached shell instantly
  event.respondWith(
    fetchWithTimeout(event.request, 3500)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((m) => m || caches.match('/web')))
  );
});

// Real VAPID Web Push handler — strictly blocks notifications when no user is logged in!
self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let payload = {
        username: '',
        title: 'Vondic',
        body: 'Новое сообщение',
        url: '/web',
        tag: 'vondic-push',
        unread: 0,
      };
      try {
        if (event.data) {
          const parsed = event.data.json();
          payload = { ...payload, ...parsed };
        }
      } catch {
        if (event.data) payload.body = event.data.text();
      }

      const authUsers = await readSwAuthUsers();
      const hasLoggedInUser = Array.isArray(authUsers) && authUsers.length > 0;
      const targetUser = typeof payload.username === 'string' ? payload.username.trim() : '';

      // If user is NOT authorized in this PWA (or push is for a different logged-out account), suppress & unsubscribe!
      if (!hasLoggedInUser || (targetUser && !authUsers.includes(targetUser))) {
        if (typeof self.navigator !== 'undefined' && typeof self.navigator.clearAppBadge === 'function') {
          await self.navigator.clearAppBadge().catch(() => {});
        }
        if (!hasLoggedInUser) {
          try {
            const sub = await self.registration.pushManager.getSubscription();
            if (sub) {
              const endpoint = sub.endpoint || '';
              await sub.unsubscribe().catch(() => {});
              if (endpoint) {
                await fetch('/api/push/unsubscribe', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ endpoint }),
                }).catch(() => {});
              }
            }
          } catch {
            // ignore
          }
        }
        return;
      }

      const tasks = [
        self.registration.showNotification(payload.title || 'Vondic', {
          body: (payload.body || 'Новое сообщение').slice(0, 180),
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: payload.tag || 'vondic-push',
          renotify: true,
          data: { url: payload.url || '/web' },
        }),
      ];

      if (typeof self.navigator !== 'undefined' && typeof self.navigator.setAppBadge === 'function') {
        const count = Number(payload.unread || 1);
        tasks.push(self.navigator.setAppBadge(count > 0 ? count : 1).catch(() => {}));
      }

      await Promise.all(tasks);
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/web';

  const tasks = [];
  if (typeof self.navigator !== 'undefined' && typeof self.navigator.clearAppBadge === 'function') {
    tasks.push(self.navigator.clearAppBadge().catch(() => {}));
  }

  tasks.push(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );

  event.waitUntil(Promise.all(tasks));
});
