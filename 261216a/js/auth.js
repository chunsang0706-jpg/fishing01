// 이메일 + 비밀번호 로그인/회원가입 (Supabase Auth)
(function () {
  var cfg = window.MULBIT_CONFIG;
  var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { storageKey: cfg.storageKey, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  var $ = function (id) { return document.getElementById(id); };
  var mode = 'login';

  var ERR = {
    'Invalid login credentials': '이메일 또는 비밀번호가 맞지 않아요.',
    'Email not confirmed': '메일함에서 가입 확인 링크를 먼저 눌러 주세요.',
    'User already registered': '이미 가입된 이메일이에요. 로그인해 주세요.',
    'Password should be at least 6 characters.': '비밀번호는 6자 이상이어야 해요.',
    'Unable to validate email address: invalid format': '이메일 형식이 올바르지 않아요.'
  };
  function say(text, bad) { $('msg').textContent = text || ''; $('msg').className = bad ? 'err' : ''; }
  function korean(err) {
    if (!err) return '';
    if (ERR[err.message]) return ERR[err.message];
    if (/rate limit/i.test(err.message)) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
    return '문제가 생겼어요: ' + err.message;
  }

  function setMode(next) {
    mode = next;
    var signup = mode === 'signup';
    $('tabLogin').setAttribute('aria-selected', String(!signup));
    $('tabSignup').setAttribute('aria-selected', String(signup));
    $('confirmWrap').hidden = !signup;
    $('password').autocomplete = signup ? 'new-password' : 'current-password';
    $('submit').textContent = signup ? '계정 만들기' : '로그인';
    say('');
  }

  function showSigned(user) {
    $('forms').hidden = !!user;
    $('signed').hidden = !user;
    if (user) $('whoEmail').textContent = user.email;
  }

  $('tabLogin').onclick = function () { setMode('login'); };
  $('tabSignup').onclick = function () { setMode('signup'); };

  $('authForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var email = $('email').value.trim(), pw = $('password').value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say('이메일 형식이 올바르지 않아요.', true);
    if (pw.length < 6) return say('비밀번호는 6자 이상이어야 해요.', true);
    if (mode === 'signup' && pw !== $('password2').value) return say('비밀번호 확인이 일치하지 않아요.', true);
    $('submit').disabled = true; say('잠시만요…');
    try {
      if (mode === 'signup') {
        var r = await sb.auth.signUp({ email: email, password: pw, options: { emailRedirectTo: location.origin + location.pathname } });
        if (r.error) return say(korean(r.error), true);
        if (r.data.session) { location.href = 'game.html'; return; }
        // 이메일 확인이 켜져 있으면 세션 없이 돌아옵니다. 이미 있는 계정이면 identities가 비어 있습니다.
        if (r.data.user && r.data.user.identities && r.data.user.identities.length === 0) return say('이미 가입된 이메일이에요. 로그인해 주세요.', true);
        setMode('login');
        say('가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.');
      } else {
        var l = await sb.auth.signInWithPassword({ email: email, password: pw });
        if (l.error) return say(korean(l.error), true);
        location.href = 'game.html';
      }
    } catch (err) {
      say('네트워크 오류가 났어요. 다시 시도해 주세요.', true);
    } finally {
      $('submit').disabled = false;
    }
  });

  $('forgot').onclick = async function () {
    var email = $('email').value.trim();
    if (!email) return say('위에 이메일을 입력한 뒤 다시 눌러 주세요.', true);
    var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    say(r.error ? korean(r.error) : '비밀번호 재설정 메일을 보냈어요.', !!r.error);
  };

  $('logout').onclick = async function () { await sb.auth.signOut(); showSigned(null); say('로그아웃했어요.'); };

  sb.auth.onAuthStateChange(function (evt, session) {
    if (evt === 'PASSWORD_RECOVERY') {
      var pw = prompt('새 비밀번호를 입력하세요 (6자 이상)');
      if (pw && pw.length >= 6) sb.auth.updateUser({ password: pw }).then(function (r) { say(r.error ? korean(r.error) : '비밀번호를 바꿨어요.', !!r.error); });
    }
    showSigned(session && session.user);
  });
  sb.auth.getUser().then(function (r) { showSigned(r.data && r.data.user); });
})();
