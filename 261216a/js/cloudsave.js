// 게임 진행 상태를 계정(Supabase public.game_saves)에 저장해서 어느 브라우저에서도 이어서 할 수 있게 합니다.
// - 시작할 때: 계정 저장본과 이 브라우저 저장본 중 더 최근 것을 사용합니다.
// - 미리보기 주소(병합 전 확인용)에서는 불러오기만 하고 올리지 않습니다. 확인하다가 운영 계정의 저장본이 바뀌지 않게 합니다.
// - 플레이 중: 저장이 일어나면 10초 안에 계정에 올리고, 창을 닫거나 숨길 때도 올립니다.
(function () {
  var cfg = window.MULBIT_CONFIG, sb = window.mulbitSb;
  if (!sb || typeof window.currentSave !== 'function') return;
  var preview = /-fishing01\.[^.]+\.workers\.dev$/.test(location.hostname);
  var ready = false, timer = 0, token = null, lastSent = '', userId = null;

  function snapshot() { try { return JSON.stringify(window.currentSave()); } catch (e) { return ''; } }

  async function upload() {
    clearTimeout(timer); timer = 0;
    if (preview || !ready || !userId) return;
    var body = snapshot();
    if (!body || body === lastSent) return;
    var data = JSON.parse(body);
    var r = await sb.from('game_saves').upsert({ user_id: userId, data: data, played: +data.played || 0 }, { onConflict: 'user_id' });
    if (r.error) { console.warn('cloud save', r.error.message); timer = setTimeout(upload, 20000); return; }
    lastSent = body;
  }
  function uploadSoon() { if (ready && !timer) timer = setTimeout(upload, 10000); }
  function uploadOnExit() {
    if (preview || !ready || !token || !userId) return;
    var body = snapshot();
    if (!body || body === lastSent) return;
    var data = JSON.parse(body);
    lastSent = body;
    fetch(cfg.supabaseUrl + '/rest/v1/game_saves?on_conflict=user_id', {
      method: 'POST', keepalive: true,
      headers: { apikey: cfg.supabaseKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: userId, data: data, played: +data.played || 0 })
    }).catch(function () {});
  }

  window.addEventListener('mulbit:save', uploadSoon);
  document.addEventListener('visibilitychange', function () { if (document.hidden) uploadOnExit(); });
  window.addEventListener('pagehide', uploadOnExit);
  sb.auth.onAuthStateChange(function (evt, session) { token = session ? session.access_token : null; });

  async function start() {
    var u = await sb.auth.getUser();
    if (u.error || !u.data.user) return;
    userId = u.data.user.id;
    token = (await sb.auth.getSession()).data.session?.access_token || null;
    var r = await sb.from('game_saves').select('data, updated_at, played').eq('user_id', userId).maybeSingle();
    if (r.error) { console.warn('cloud load', r.error.message); return; } // 불러오기 실패 시 덮어쓰지 않도록 업로드도 하지 않음
    var cloud = r.data, hadLocal = window.MULBIT_LOCAL_PLAYED_LOAD >= 0, localAt = window.MULBIT_LOCAL_AT_LOAD || 0;
    var useCloud = false;
    if (cloud) {
      if (!hadLocal) useCloud = true;
      else if (localAt) useCloud = Date.parse(cloud.updated_at) > localAt;
      else useCloud = (+cloud.played || 0) >= window.MULBIT_LOCAL_PLAYED_LOAD; // 예전 저장본: 플레이 시간이 긴 쪽
    }
    if (useCloud) {
      if (window.applyCloudSave(cloud.data)) {
        lastSent = snapshot();
        window.dispatchEvent(new CustomEvent('mulbit:log', { detail: { type: 'save_loaded', data: { from: 'cloud', played: +cloud.played || 0 } } }));
      }
    }
    ready = true;
    window.mulbitUpload = upload;
    upload();
    window.dispatchEvent(new Event('mulbit:ready'));
    if (preview) setTimeout(function () { window.tell('미리보기예요. 여기서 한 플레이는 이 브라우저에만 저장돼요.', 6000); }, 8500);
  }
  start();
})();
