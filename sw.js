/* 멀티 큐 타이머 - 오프라인 PWA 서비스 워커 (문서는 네트워크 우선, 나머지는 캐시 우선) */
const CACHE = "multi-cue-timer-v16";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  // 페이지 문서는 네트워크 우선: 새 버전이 열자마자 반영되고, 오프라인일 때만 캐시를 쓴다
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(new Request(req.url, { credentials: "same-origin", cache: "no-cache" }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE)
              .then((cache) => cache.put(new Request(req.url), copy))
              .catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) {
        // 캐시 우선 응답, 뒤에서 조용히 최신본으로 갱신
        fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
        }).catch(() => {});
        return hit;
      }
      return fetch(req).then((res) => {
        if (res && res.ok && new URL(req.url).origin === self.location.origin) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => {
        // 오프라인 내비게이션은 앱 셸로
        if (req.mode === "navigate") return caches.match("./index.html");
        return caches.match("./index.html");
      });
    })
  );
});
