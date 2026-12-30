// 이메일 + 비밀번호 로그인/회원가입 (Supabase Auth)과 자동 로그인.
// 저장된 로그인이 있으면 확인하는 동안 로그인 화면을 보여주지 않고, 확인되면 바로 게임으로 들어갑니다.
(function () {
  var auth = window.mulbitAuth, link = location.hash + location.search; // 메일 링크로 들어왔는지는 라이브러리가 주소를 지우기 전에 확인
  if (!window.supabase) return; // 파일을 받지 못함: js/session.js가 다시 시도 화면을 보여줌
  var sb = auth.client(true);
  var $ = function (id) { return document.getElementById(id); };
  var mode = 'login';

  var ERR = {
    'Invalid login credentials': '이메일 또는 비밀번호가 맞지 않아요.',
    'Email not confirmed': '메일함에서 가입 확인 링크를 먼저 눌러 주세요.',
    'User already registered': '이미 가입된 이메일이에요. 로그인해 주세요.',
    'Password should be at least 6 characters.': '비밀번호는 6자 이상이어야 해요.',
    'Unable to validate email address: invalid format': '이메일 형식이 올바르지 않아요.',
    'Database error saving new user': '이미 사용 중인 게임 아이디예요. 다른 아이디를 골라 주세요.'
  };
  var NICK = /^[가-힣ㄱ-ㅎa-zA-Z0-9_]{1,6}$/;
  function picked(name) { var el = document.querySelector('input[name=' + name + ']:checked'); return el ? el.value : 'f'; }
  async function nickFree(nick) {
    var r = await sb.rpc('nick_available', { p_nick: nick });
    if (r.error) throw r.error;
    return r.data === true;
  }
  var hasProfile = auth.hasProfile;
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
    $('signupExtra').hidden = !signup;
    $('password').autocomplete = signup ? 'new-password' : 'current-password';
    $('submit').textContent = signup ? '계정 만들기' : '로그인';
    say('');
  }

  function showSigned(user) {
    $('boot').hidden = true;
    var ready = !!user && hasProfile(user);
    $('forms').hidden = !!user;
    $('signed').hidden = !ready;
    $('setup').hidden = !user || ready;
    if (ready) { $('whoNick').textContent = user.user_metadata.nick + ' (' + (user.user_metadata.gender === 'm' ? '남자' : '여자') + ')'; $('whoEmail').textContent = user.email; }
  }

  $('tabLogin').onclick = function () { setMode('login'); };
  $('tabSignup').onclick = function () { setMode('signup'); };

  $('authForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var email = $('email').value.trim(), pw = $('password').value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say('이메일 형식이 올바르지 않아요.', true);
    if (pw.length < 6) return say('비밀번호는 6자 이상이어야 해요.', true);
    if (mode === 'signup' && pw !== $('password2').value) return say('비밀번호 확인이 일치하지 않아요.', true);
    var nick = $('nick').value.trim(), gender = picked('gender');
    if (mode === 'signup' && !NICK.test(nick)) return say('게임 아이디는 한글·영문·숫자·밑줄 1~6자로 정해 주세요.', true);
    $('submit').disabled = true; say('잠시만요…');
    try {
      if (mode === 'signup') {
        if (!(await nickFree(nick))) return say('이미 사용 중인 게임 아이디예요. 다른 아이디를 골라 주세요.', true);
        var r = await sb.auth.signUp({ email: email, password: pw, options: { emailRedirectTo: location.origin + location.pathname, data: { nick: nick, gender: gender } } });
        if (r.error) return say(korean(r.error), true);
        if (r.data.session) { auth.setOut(false); location.replace('game.html'); return; }
        // 이메일 확인이 켜져 있으면 세션 없이 돌아옵니다. 이미 있는 계정이면 identities가 비어 있습니다.
        if (r.data.user && r.data.user.identities && r.data.user.identities.length === 0) return say('이미 가입된 이메일이에요. 로그인해 주세요.', true);
        setMode('login');
        say('가입 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.');
      } else {
        var l = await sb.auth.signInWithPassword({ email: email, password: pw });
        if (l.error) return say(korean(l.error), true);
        auth.setOut(false);
        var known = await profiled(l.data.user);
        if (known) location.replace('game.html'); else { showSigned(l.data.user); say(''); }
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

  $('logout').onclick = $('logout2').onclick = async function () {
    auth.setOut(true); // 연결이 없어도 이 기기의 로그인은 끝냄
    try { await Promise.race([sb.auth.signOut({ scope: 'local' }), wait(4000)]); } catch (err) {}
    auth.clear(); showSigned(null); say('로그아웃했어요.');
  };

  // 예전에 가입해서 게임 아이디가 없는 계정: 아이디와 성별을 정한 뒤 시작
  $('setupForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var nick = $('setupNick').value.trim(), gender = picked('setupGender');
    if (!NICK.test(nick)) return say('게임 아이디는 한글·영문·숫자·밑줄 1~6자로 정해 주세요.', true);
    $('setupBtn').disabled = true; say('잠시만요…');
    try {
      if (!(await nickFree(nick))) return say('이미 사용 중인 게임 아이디예요. 다른 아이디를 골라 주세요.', true);
      var u = (await sb.auth.getUser()).data.user;
      var ins = await sb.from('profiles').insert({ user_id: u.id, nick: nick, gender: gender });
      if (ins.error) return say(ins.error.code === '23505' ? '이미 사용 중인 게임 아이디예요.' : '저장하지 못했어요: ' + ins.error.message, true);
      var up = await sb.auth.updateUser({ data: { nick: nick, gender: gender } });
      if (up.error) return say('저장하지 못했어요: ' + up.error.message, true);
      auth.setOut(false); location.replace('game.html');
    } catch (err) {
      say('네트워크 오류가 났어요. 다시 시도해 주세요.', true);
    } finally { $('setupBtn').disabled = false; }
  });

  // ---------- 자동 로그인 ----------
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  // 게임 아이디와 성별이 있는지. 다른 기기에서 정했거나 저장이 중간에 끊긴 계정이면 서버 것을 이 기기에 맞춥니다.
  async function profiled(user) {
    if (hasProfile(user)) return true;
    var row = await sb.from('profiles').select('nick, gender').eq('user_id', user.id).maybeSingle();
    if (row.error) throw row.error;
    if (!row.data) return false;
    var up = await sb.auth.updateUser({ data: { nick: row.data.nick, gender: row.data.gender } });
    if (up.error) throw up.error;
    return true;
  }
  var turn = 0, recovering = /type=recovery/.test(link), fromMail = /access_token=|[?&]code=/.test(link);
  function stuck(text) {
    $('boot').className = 'stuck'; $('bootText').textContent = text; $('bootRetry').hidden = $('bootLogin').hidden = false;
  }
  async function boot() {
    var me = ++turn;
    if (/error_description=/.test(link)) { showSigned(null); return say('메일 링크가 만료됐거나 이미 사용됐어요. 다시 요청해 주세요.', true); }
    if (!fromMail && !recovering && (auth.isOut() || !auth.stored())) return showSigned(null);
    $('boot').className = ''; $('boot').hidden = false; $('bootRetry').hidden = $('bootLogin').hidden = true;
    $('bootText').textContent = '로그인 정보를 확인하고 있어요.';
    var slow = setTimeout(function () { if (me === turn) stuck('인터넷 연결이 불안정해요. 로그인 정보는 그대로 있어요.'); }, 7000);
    try {
      sb.auth.lastRefreshFailure = null; // 라이브러리가 토큰 갱신 실패를 1분 동안 기억하는 것을 지움
      var got = await sb.auth.getSession(); if (me !== turn) return; // 만료된 토큰은 여기서 갱신됨
      if (got.error && !auth.invalid(got.error)) throw got.error;
      var user = got.data.session && got.data.session.user;
      if (!user) { auth.clear(); showSigned(null); return say(fromMail ? '' : '로그인한 지 오래돼 다시 로그인해야 해요.'); }
      if (recovering) return showSigned(user);
      var known = await profiled(user); if (me !== turn) return;
      auth.setOut(false);
      if (!known) return showSigned(user);
      if (!auth.mayHop()) { showSigned(user); return say('게임으로 자동으로 들어가지 못했어요. 게임 시작을 눌러 주세요.', true); }
      await window.mulbitPwa.settle(); if (me !== turn) return;
      location.replace('game.html');
    } catch (err) {
      if (me === turn) stuck('인터넷에 연결하지 못했어요. 로그인 정보는 그대로 있어요.');
    } finally { clearTimeout(slow); }
  }
  $('bootRetry').onclick = boot;
  $('bootLogin').onclick = function () { turn++; showSigned(null); };
  window.addEventListener('online', function () { if (!$('boot').hidden) boot(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });

  sb.auth.onAuthStateChange(function (evt) {
    if (evt !== 'PASSWORD_RECOVERY') return;
    recovering = true;
    setTimeout(function () { // 라이브러리의 잠금 안에서 다시 부르지 않도록 다음 차례에 실행
      var pw = prompt('새 비밀번호를 입력하세요 (6자 이상)');
      if (pw && pw.length >= 6) sb.auth.updateUser({ password: pw }).then(function (r) { say(r.error ? korean(r.error) : '비밀번호를 바꿨어요.', !!r.error); });
    }, 0);
  });
  boot();
})();
