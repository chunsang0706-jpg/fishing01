// 로그인 페이지와 게임이 함께 쓰는 로그인 상태 도구. 토큰은 supabase-js가 보관하고 갱신하며, 비밀번호는 어디에도 저장하지 않습니다.
(function () {
  var cfg = window.MULBIT_CONFIG, OUT = 'mulbit.signedOut', HOPS = 'mulbit.hops';
  function get(store, key) { try { return store.getItem(key); } catch (e) { return null; } }
  function set(store, key, value) { try { if (value === null) store.removeItem(key); else store.setItem(key, value); } catch (e) {} }
  function parse(text) { try { return JSON.parse(text); } catch (e) { return null; } }

  // 토큰 갱신이 서버 과부하(429)나 공용 와이파이 안내 페이지 때문에 실패하면, 라이브러리가 로그인 정보를 지우지 않도록 연결 실패로 바꿔 알립니다.
  function safeFetch(input, init) {
    return fetch(input, init).then(function (r) {
      var url = typeof input === 'string' ? input : input.url || String(input);
      if (/\/auth\/v1\/token\?.*grant_type=refresh_token/.test(url) && (r.status === 429 || r.status >= 500 || !/json/.test(r.headers.get('content-type') || ''))) throw new TypeError('auth server unreachable');
      return r;
    });
  }

  window.mulbitAuth = {
    client: function (fromUrl) {
      return window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
        auth: { storageKey: cfg.storageKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: fromUrl }, global: { fetch: safeFetch }
      });
    },
    // 이 기기에 저장된 로그인. 토큰이 만료됐어도 갱신할 수 있으므로 있는 것으로 봅니다.
    stored: function () { var s = parse(get(localStorage, cfg.storageKey)); return s && s.user && s.user.id ? s : null; },
    clear: function () { set(localStorage, cfg.storageKey, null); },
    hasProfile: function (user) { var m = user && user.user_metadata || {}; return !!m.nick && (m.gender === 'm' || m.gender === 'f'); },
    // 직접 로그아웃했는지. 다시 로그인할 때까지 자동으로 들어가지 않습니다.
    isOut: function () { return get(localStorage, OUT) === '1'; },
    setOut: function (on) { set(localStorage, OUT, on ? '1' : null); },
    // 로그인이 정말 끝난 오류인지. 연결 끊김, 시간 초과, 서버 오류는 아닙니다.
    invalid: function (err) { return !!err && (err.name === 'AuthSessionMissingError' || [400, 401, 403, 404].indexOf(err.status) >= 0); },
    // 자동 진입이 짧은 시간에 되풀이되면 false. 게임이 정상으로 열리면 arrived()가 지웁니다.
    mayHop: function () {
      var now = Date.now(), list = (parse(get(sessionStorage, HOPS)) || []).filter(function (t) { return now - t < 20000; });
      if (list.length >= 3) return false;
      list.push(now); set(sessionStorage, HOPS, JSON.stringify(list)); return true;
    },
    arrived: function () { set(sessionStorage, HOPS, null); }
  };

  // 스크립트를 받지 못하면 화면이 멈춘 채로 남지 않게 다시 시도할 수 있게 합니다.
  window.addEventListener('error', function (e) {
    if (!e.target || e.target.tagName !== 'SCRIPT') return;
    function show() {
      if (document.getElementById('loadFail')) return;
      var box = document.createElement('div'), p = document.createElement('p'), b = document.createElement('button');
      box.id = 'loadFail'; box.setAttribute('role', 'alert'); p.textContent = '게임 파일을 받지 못했어요. 인터넷 연결을 확인해 주세요.'; b.textContent = '다시 시도';
      box.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#0c1c33;color:#fff8e2;text-align:center';
      b.style.cssText = 'min-height:52px;padding:0 32px;border:0;border-radius:12px;background:#ffd36b;color:#2c1c27;font:inherit;font-weight:700';
      b.onclick = function () { location.reload(); }; box.append(p, b); document.body.append(box);
    }
    if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
  }, true);
})();
