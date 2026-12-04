/* 미니피망 — 설치형 앱(PWA)용 최소 서비스워커.
   캐시로 옛 화면을 붙잡지 않는다: 모든 요청은 그대로 네트워크로 보낸다. */
self.addEventListener("install", function(){ self.skipWaiting(); });
self.addEventListener("activate", function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener("fetch", function(){ /* 기본(네트워크) 처리 */ });
