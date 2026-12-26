/* Job matches: offline cache. Data files are encrypted; this only stores them. */
const VER = 'jt-v15';
const HOME = self.registration.scope;
const SHELL = ['', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'].map(p => new URL(p, HOME).href);
const LIVE = ['meta.json', 'data.enc', 'mech.enc'].map(p => new URL(p, HOME).href);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('jt-') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const networkFirst = async (req, key) => {
  const cache = await caches.open(VER);
  try {
    const res = await fetch(req, {cache: 'no-store'});
    if (res.ok) await cache.put(key || req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key || req);
    if (hit) return hit;
    throw err;
  }
};
const cacheFirst = async req => {
  const cache = await caches.open(VER);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, res.clone());
  return res;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const clean = url.origin + url.pathname;
  if (req.mode === 'navigate' && (clean === HOME || clean === HOME + 'index.html')) e.respondWith(networkFirst(req, HOME));
  else if (LIVE.includes(clean)) e.respondWith(networkFirst(req, clean));
  else if (clean.startsWith(HOME + 'f/')) e.respondWith(cacheFirst(req));   // resume files are content-addressed
  else if (SHELL.includes(clean)) e.respondWith(cacheFirst(req));
});

/* ---- new-match alerts: your PC sends an empty push after each run with new matches ---- */
self.addEventListener('push', e => {
  e.waitUntil(self.registration.showNotification('New job matches are ready', {
    body: 'Tap to see today\'s matches.', tag: 'new-matches', renotify: true,
    icon: new URL('icon-192.png', HOME).href, badge: new URL('icon-192.png', HOME).href, data: {url: HOME}
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    const open = list.find(c => c.url.startsWith(HOME));
    return open ? open.focus() : self.clients.openWindow(HOME);
  }));
});
