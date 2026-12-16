// 플레이 로그를 Supabase public.play_logs 테이블에 모아서 보냅니다.
(function () {
  var cfg = window.MULBIT_CONFIG;
  var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { storageKey: cfg.storageKey, persistSession: true, autoRefreshToken: true }
  });
  window.mulbitSb = sb;
  var queue = window.__mulbitQueue;
  var sessionId = crypto.randomUUID();
  var token = null, timer = 0, started = Date.now(), sending = false;

  function push(event, data) {
    queue.push({ event: event, data: data || {}, client_time: new Date().toISOString() });
  }
  function rows(list) {
    return list.map(function (r) {
      return { session_id: sessionId, event: r.event.slice(0, 40), data: r.data, client_time: r.client_time };
    });
  }
  async function flush() {
    clearTimeout(timer); timer = 0;
    if (sending || !queue.length || !token) return;
    sending = true;
    var batch = queue.splice(0, 50);
    var res = await sb.from('play_logs').insert(rows(batch));
    sending = false;
    if (res.error) { console.warn('play log', res.error.message); queue.unshift.apply(queue, batch); timer = setTimeout(flush, 15000); return; }
    if (queue.length) flushSoon();
  }
  function flushSoon() { if (!timer) timer = setTimeout(flush, 5000); }
  window.__mulbitFlushSoon = flushSoon;

  // 창을 닫을 때는 keepalive 요청으로 남은 로그를 보냅니다.
  function flushOnExit() {
    if (!token || !queue.length) return;
    var batch = queue.splice(0, queue.length);
    fetch(cfg.supabaseUrl + '/rest/v1/play_logs', {
      method: 'POST', keepalive: true,
      headers: { apikey: cfg.supabaseKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(rows(batch))
    }).catch(function () {});
  }

  sb.auth.onAuthStateChange(function (evt, session) {
    token = session ? session.access_token : null;
    if (evt === 'SIGNED_OUT') location.replace('index.html');
  });

  sb.auth.getUser().then(function (r) {
    if (r.error || !r.data.user) { location.replace('index.html'); return; }
    return sb.auth.getSession().then(function (s) {
      token = s.data.session && s.data.session.access_token;
      push('session_start', { ua: navigator.userAgent.slice(0, 160), w: innerWidth, h: innerHeight });
      flush();
    });
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      push('session_pause', { seconds: Math.round((Date.now() - started) / 1000) });
      flushOnExit();
    } else {
      push('session_resume', {});
      flushSoon();
    }
  });
  window.addEventListener('pagehide', function () {
    push('session_end', { seconds: Math.round((Date.now() - started) / 1000) });
    flushOnExit();
  });

  window.mulbitSignOut = function () { flushOnExit(); return sb.auth.signOut(); };
})();
