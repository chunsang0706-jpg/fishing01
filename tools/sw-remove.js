// 비상용: 서비스 워커를 없애야 할 때(예: 서비스 워커가 없던 버전으로 되돌릴 때) 이 파일을 261216a/sw.js로 올립니다.
// sw.js를 그냥 지우면 이미 설치한 사용자는 옛 파일을 계속 쓰게 됩니다. 로그인 정보와 저장본은 건드리지 않습니다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('mulbit-')) await caches.delete(n);
  await self.registration.unregister();
})()));
