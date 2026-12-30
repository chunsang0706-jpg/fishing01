// 서비스 워커(sw.js) 등록과 업데이트. 새 버전은 뒤에서 받아 두고, 화면이 섞이지 않도록 안전한 때에만 바꿉니다.
// - 로그인 페이지: 받아 둔 새 버전이 있으면 게임으로 들어가기 전에 바꿉니다(settle).
// - 게임 중: 안내를 띄우고, 누르면 진행을 저장한 뒤 새로 엽니다.
(function () {
  var sw = navigator.serviceWorker, reg = null, reloading = false, inGame = !!document.getElementById('app');
  window.mulbitPwa = { settle: function () { return Promise.resolve(); } };
  if (!sw) return;
  var first = sw.register('sw.js', { updateViaCache: 'none' }).then(function (r) { reg = r; return r; }).catch(function (e) { console.warn('service worker', e.message); });

  function activate() {
    return new Promise(function (ok) {
      if (!reg || !reg.waiting || !sw.controller) return ok(false);
      sw.addEventListener('controllerchange', function () { ok(true); }, { once: true });
      reg.waiting.postMessage('activate'); setTimeout(function () { ok(false); }, 3000);
    });
  }
  window.mulbitPwa.settle = function () {
    if (!sw.controller) return Promise.resolve();
    return Promise.race([first.then(activate), new Promise(function (ok) { setTimeout(ok, 1500); })]);
  };
  if (!inGame) return;

  async function renew() {
    if (reloading) return; reloading = true;
    if (!window.mulbitLock) { save(); waitCover('새 버전을 적용하고 있어요.'); try { await Promise.race([window.mulbitUpload(), new Promise(function (ok) { setTimeout(ok, 5000); })]); } catch (e) {} }
    if (await activate()) location.reload(); else { reloading = false; if (!window.mulbitLock) waitCover(''); }
  }
  function offer() {
    if (!sw.controller || !reg.waiting || document.getElementById('newVer')) return;
    if (window.mulbitLock) return void renew(); // 아직 시작하기 전이면 바로 바꿈
    var box = document.createElement('div'), go = document.createElement('button'), no = document.createElement('button');
    box.id = 'newVer'; box.setAttribute('role', 'status'); box.append('새 버전이 준비됐어요.', go, no);
    go.className = 'goldBtn'; go.textContent = '업데이트'; go.onclick = function () { box.remove(); renew(); };
    no.textContent = '나중에'; no.onclick = function () { box.hidden = true; }; // 다음에 접속할 때 적용됨
    document.getElementById('app').append(box);
  }
  first.then(function (r) {
    if (!r) return;
    function watch(w) { if (w) w.addEventListener('statechange', function () { if (w.state === 'installed') offer(); }); }
    offer(); watch(r.installing); r.addEventListener('updatefound', function () { watch(r.installing); });
    var last = Date.now();
    function check() { if (document.hidden || Date.now() - last < 30 * 60000) return; last = Date.now(); r.update().catch(function () {}); }
    document.addEventListener('visibilitychange', check); setInterval(check, 10 * 60000);
  });
  // 홈 화면에 설치해 쓰는 경우, 기기 용량이 부족해도 로그인 정보와 저장본이 지워지지 않게 요청합니다.
  if (matchMedia('(display-mode: standalone)').matches && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
})();
