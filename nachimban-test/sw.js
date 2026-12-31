/**
 * 2028 내 입시 나침반 — 서비스 워커 (sw.js)
 *
 * 핵심 규칙:
 * - 공용 데이터 캐시(dpa-data-v1)만 관리하며 학생 기록(localStorage / IndexedDB)과 완전히 분리
 * - script.google.com / script.googleusercontent.com 요청은 반드시 network-only (절대 캐시 금지!)
 */
const CACHE_NAME = 'dpa-data-v1';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './app/config.js',
  './app/core.js',
  './app/theme.css',
  './app/theme.js',
  './app/storage.js',
  './app/auth.js',
  './app/convert.js',
  './data/meta.json',
  './data/themes.json',
  './data/conversion.json',
  './data/settings.json',
  './assets/characters/stopi.svg',
  './assets/characters/nachimi.svg',
  './assets/characters/byeori.svg',
  './assets/characters/eongi.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('dpa-data-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Apps Script(비밀번호 확인) 요청은 절대 캐시하지 않음 (network-only)
  if (
    url.hostname === 'script.google.com' ||
    url.hostname.endsWith('.googleusercontent.com') ||
    url.hostname === 'script.googleusercontent.com'
  ) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  // 외부 도메인 요청은 캐시하지 않음
  if (url.origin !== self.location.origin) {
    event.respondWith(fetch(req));
    return;
  }

  // 동일 출처 정적/공용 데이터: stale-while-revalidate
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      const networkPromise = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            cache.put(req, res.clone());
          }
          return res;
        })
        .catch(() => null);

      if (cached) return cached;
      const fresh = await networkPromise;
      return fresh || new Response('오프라인 상태예요.', { status: 503, statusText: 'Offline' });
    })
  );
});
