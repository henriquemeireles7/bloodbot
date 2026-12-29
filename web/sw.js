const CACHE_NAME = 'bloodbot-shell-v092';
const SHELL_ASSETS = ['/', '/tokens.css', '/layout.css', '/views.css', '/chat_extras.css', '/providers_ui.css', '/rakazo_ux.css', '/cutover_ui.css', '/mission_tabs.css', '/chrome.js', '/inspector.js', '/ux.js', '/history.js', '/auth.js', '/app.js', '/chat_extras.js', '/blocks.js', '/library.js', '/agents.js', '/settings.js', '/skills.js', '/outputs.js', '/providers_ui.js', '/rakazo_ux.js', '/cutover_ui.js', '/mission_board.js', '/mission_team.js', '/onboard.js', '/notify.js', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(() =>
        new Response(JSON.stringify({ ok: false, error: 'offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );
    return;
  }

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok && SHELL_ASSETS.includes(url.pathname)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/')))
  );
});
