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
  var meta = user.user_metadata || {};
  if (!meta.nick || (meta.gender !== 'm' && meta.gender !== 'f')) {
    // 게임 아이디와 성별을 아직 정하지 않은 계정은 로그인 페이지에서 먼저 정합니다.
    window.MULBIT_SAVE_KEY = 'mulbit.ko.signedout';
    location.replace('index.html');
    return;
  }
  window.MULBIT_USER = { id: user.id, email: user.email, nick: meta.nick, gender: meta.gender };
  window.MULBIT_SAVE_KEY = 'mulbit.ko.version1:' + user.id;
  // 이 브라우저에 있던 진행 상태를 게임이 시작되기 전에 기억해 둡니다 (계정 저장본과 비교용).
  try {
    var had = localStorage.getItem(window.MULBIT_SAVE_KEY);
    window.MULBIT_LOCAL_AT_LOAD = +localStorage.getItem(window.MULBIT_SAVE_KEY + ':at') || 0;
    window.MULBIT_LOCAL_PLAYED_LOAD = had ? (+JSON.parse(had).played || 0) : -1;
  } catch (e) { window.MULBIT_LOCAL_PLAYED_LOAD = -1; }
  var queue = window.__mulbitQueue = [];
  window.addEventListener('mulbit:log', function (e) {
    var d = e.detail || {};
    queue.push({ event: String(d.type || 'unknown'), data: d.data || {}, client_time: new Date().toISOString() });
    if (window.__mulbitFlushSoon) window.__mulbitFlushSoon();
  });

  // 탭 기록: 누른 요소와 화면 좌표(CSS 픽셀), 화면 크기, 열려 있던 메뉴
  function describe(t) {
    var el = t && t.closest ? t.closest('[data-act],button,a,input,select,canvas,[id]') : null;
    if (!el) return { el: t && t.tagName ? t.tagName.toLowerCase() : 'none', text: '' };
    var name = el.dataset && el.dataset.act ? 'act:' + el.dataset.act + (el.dataset.val ? '=' + el.dataset.val : '')
      : el.id ? '#' + el.id : el.tagName.toLowerCase();
    var clickable = el.matches('[data-act],button,a,input,select');
    var text = (el.getAttribute('aria-label') || (clickable ? el.textContent : '') || '').replace(/\s+/g, ' ').trim().slice(0, 30);
    return { el: name.slice(0, 60), text: text };
  }
  document.addEventListener('pointerdown', function (e) {
    var d = describe(e.target), veil = document.getElementById('veil'), title = document.getElementById('title');
    var open = veil && !veil.hidden && title ? title.textContent : '';
    var app = document.getElementById('app'), r = app ? app.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
    queue.push({ event: 'tap', client_time: new Date().toISOString(), data: {
      x: Math.round(e.clientX), y: Math.round(e.clientY), w: innerWidth, h: innerHeight,
      ax: Math.round(e.clientX - r.left), ay: Math.round(e.clientY - r.top), aw: Math.round(r.width), ah: Math.round(r.height),
      el: d.el, text: d.text, menu: (open || '').slice(0, 20),
      mode: app && app.classList.contains('manual') ? 'manual' : 'auto', input: e.pointerType || ''
    } });
    if (window.__mulbitFlushSoon) window.__mulbitFlushSoon();
  }, { capture: true, passive: true });
})();
