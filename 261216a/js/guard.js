// game.html 맨 앞에서 동기로 실행: 로그인 세션이 없으면 로그인 페이지로 보내고,
// 있으면 계정별 저장 키를 정한 뒤 게임 이벤트를 큐에 모읍니다.
(function () {
  var cfg = window.MULBIT_CONFIG, session = null;
  try { session = JSON.parse(localStorage.getItem(cfg.storageKey)); } catch (e) {}
  var user = session && session.user;
  if (!user || !user.id) {
    window.MULBIT_SAVE_KEY = 'mulbit.ko.signedout';
    location.replace('index.html');
    return;
  }
  window.MULBIT_USER = { id: user.id, email: user.email };
  window.MULBIT_SAVE_KEY = 'mulbit.ko.version1:' + user.id;
  var queue = window.__mulbitQueue = [];
  window.addEventListener('mulbit:log', function (e) {
    var d = e.detail || {};
    queue.push({ event: String(d.type || 'unknown'), data: d.data || {}, client_time: new Date().toISOString() });
    if (window.__mulbitFlushSoon) window.__mulbitFlushSoon();
  });
})();
