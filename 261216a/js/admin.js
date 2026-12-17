// 관리자 페이지: Supabase RPC(admin_players, admin_logs)로 플레이어, 로그, 탭 위치를 봅니다.
// 권한은 DB의 public.admins 테이블로 검사하므로, 관리자가 아닌 계정은 데이터를 받을 수 없습니다.
(function () {
  var cfg = window.MULBIT_CONFIG;
  var ADMIN_EMAIL = 'chunsang0706@naver.com'; // 아이디 "admin"이 가리키는 Supabase 계정
  var sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, {
    auth: { storageKey: cfg.storageKey + '-admin', persistSession: true, autoRefreshToken: true }
  });
  var $ = function (id) { return document.getElementById(id); };
  var players = [], logs = [], tab = 'players', selected = '';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function when(t) { return t ? new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '-'; }
  function dur(sec) { sec = +sec || 0; var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h ? h + '시간 ' + m + '분' : m + '분'; }
  function emailOf(id) { var p = players.find(function (x) { return x.user_id === id; }); return p ? p.email : id.slice(0, 8); }

  // ---------- 로그인 ----------
  async function enter() {
    var r = await sb.rpc('is_admin');
    if (r.error || r.data !== true) {
      await sb.auth.signOut();
      $('dash').hidden = true; $('login').hidden = false;
      $('loginMsg').textContent = r.error ? '확인 중 오류: ' + r.error.message : '관리자 권한이 없는 계정이에요.';
      return;
    }
    var u = (await sb.auth.getUser()).data.user;
    $('who').textContent = u ? u.email : '';
    $('login').hidden = true; $('dash').hidden = false;
    await loadPlayers(); await load();
  }
  $('loginForm').addEventListener('submit', async function (e) {
    e.preventDefault();
    var id = $('loginId').value.trim(), pw = $('loginPw').value;
    var email = id.toLowerCase() === 'admin' ? ADMIN_EMAIL : id;
    $('loginBtn').disabled = true; $('loginMsg').textContent = '';
    var r = await sb.auth.signInWithPassword({ email: email, password: pw });
    $('loginBtn').disabled = false;
    if (r.error) { $('loginMsg').textContent = r.error.message === 'Invalid login credentials' ? '아이디 또는 비밀번호가 맞지 않아요.' : r.error.message; return; }
    $('loginPw').value = '';
    enter();
  });
  $('logout').onclick = async function () { await sb.auth.signOut(); location.reload(); };

  // ---------- 데이터 ----------
  function since() { var d = $('fSince').value; if (!d) return null; var t = new Date(); if (d === '1') { t = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }) + 'T00:00:00+09:00'); } else t.setDate(t.getDate() - +d); return t.toISOString(); }
  async function loadPlayers() {
    var r = await sb.rpc('admin_players');
    if (r.error) { $('status').textContent = r.error.message; return; }
    players = r.data || [];
    var keep = $('fUser').value;
    $('fUser').innerHTML = '<option value="">전체</option>' + players.map(function (p) { return '<option value="' + p.user_id + '">' + esc((p.nick ? p.nick + ' · ' : '') + p.email) + '</option>'; }).join('');
    $('fUser').value = keep;
    renderPlayers();
  }
  async function load() {
    $('status').textContent = '불러오는 중…';
    var ev = tab === 'taps' ? 'tap' : ($('fEvent').value || null);
    var r = await sb.rpc('admin_logs', { p_user: $('fUser').value || null, p_event: ev, p_since: since(), p_limit: tab === 'taps' ? 2000 : 500 });
    if (r.error) { $('status').textContent = r.error.message; return; }
    logs = r.data || [];
    $('status').textContent = logs.length + '건' + (logs.length >= (tab === 'taps' ? 2000 : 500) ? ' (최근 것만 표시)' : '');
    if (tab === 'logs') renderLogs(); else if (tab === 'taps') renderTaps();
  }

  // ---------- 플레이어 ----------
  function renderPlayers() {
    var total = players.length, active = players.filter(function (p) { return p.last_play && Date.now() - new Date(p.last_play) < 864e5; }).length;
    var sum = function (k) { return players.reduce(function (a, p) { return a + (+p[k] || 0); }, 0); };
    $('stats').innerHTML = [['가입 플레이어', total], ['24시간 안에 플레이', active], ['전체 낚은 수', sum('catches')], ['전체 탭', sum('taps')]]
      .map(function (s) { return '<div class="stat"><b>' + s[1].toLocaleString('ko-KR') + '</b><span>' + s[0] + '</span></div>'; }).join('');
    $('players').innerHTML = players.map(function (p) {
      return '<tr data-id="' + p.user_id + '"' + (p.user_id === selected ? ' class="on"' : '') + '><td>' + esc(p.nick || '-') + (p.gender ? ' <span class="mute">' + (p.gender === 'm' ? '남' : '여') + '</span>' : '') + '</td><td>' + esc(p.email) + '</td><td>' + when(p.signed_up) + '</td><td>' + when(p.last_play) + '</td><td class="n">' + p.sessions + '</td><td class="n">' + p.catches + '</td><td class="n">' + p.taps + '</td><td class="n">' + dur(p.play_seconds) + '</td></tr>';
    }).join('') || '<tr><td colspan="8" class="mute">아직 가입한 플레이어가 없어요.</td></tr>';
  }
  $('players').addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-id]'); if (!tr) return;
    selected = tr.dataset.id; $('fUser').value = selected; renderPlayers(); show('logs');
  });

  // ---------- 로그 ----------
  function summary(l) {
    var d = l.data || {};
    if (l.event === 'catch') return esc(d.name) + ' ' + d.len + 'cm ' + d.w + 'kg · ' + esc(d.pt) + ' · ' + (d.mode === 'manual' ? '수동' : '자동') + (d.first ? ' · 첫 등록' : '') + (d.record ? ' · 신기록' : '') + ' · Lv.' + d.lv;
    if (l.event === 'miss') return esc(d.reason) + ' · ' + esc(d.pt);
    if (l.event === 'tap') return '<b>' + esc(d.el) + '</b> ' + esc(d.text) + ' · (' + d.x + ', ' + d.y + ') / ' + d.w + '×' + d.h + (d.menu ? ' · 메뉴: ' + esc(d.menu) : '') + ' · ' + esc(d.input);
    if (d.seconds != null) return dur(d.seconds) + ' 플레이';
    return '<code>' + esc(JSON.stringify(d)) + '</code>';
  }
  function renderLogs() {
    $('logs').innerHTML = logs.map(function (l) {
      return '<tr><td>' + when(l.client_time || l.created_at) + '</td><td>' + esc(l.email || emailOf(l.user_id)) + '</td><td><span class="ev ' + esc(l.event) + '">' + esc(l.event) + '</span></td><td>' + summary(l) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" class="mute">조건에 맞는 로그가 없어요.</td></tr>';
  }

  // ---------- 탭 히트맵 ----------
  var cv = $('heat'), ctx = cv.getContext('2d'), points = [];
  function renderTaps() {
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1d4b73'); g.addColorStop(1, '#0d2440');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffffff14'; ctx.lineWidth = 1;
    for (var i = 1; i < 10; i++) { ctx.beginPath(); ctx.moveTo(0, H * i / 10); ctx.lineTo(W, H * i / 10); ctx.stroke(); ctx.beginPath(); ctx.moveTo(W * i / 10, 0); ctx.lineTo(W * i / 10, H); ctx.stroke(); }
    points = logs.map(function (l) {
      var d = l.data || {}, aw = d.aw || d.w, ah = d.ah || d.h, ax = d.ax != null ? d.ax : d.x, ay = d.ay != null ? d.ay : d.y;
      return { x: ax / aw * W, y: ay / ah * H, l: l };
    }).filter(function (p) { return isFinite(p.x) && isFinite(p.y); });
    ctx.globalCompositeOperation = 'lighter';
    points.forEach(function (p) {
      var r = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 22);
      r.addColorStop(0, 'rgba(255,120,60,.55)'); r.addColorStop(.5, 'rgba(255,200,60,.18)'); r.addColorStop(1, 'rgba(255,200,60,0)');
      ctx.fillStyle = r; ctx.fillRect(p.x - 22, p.y - 22, 44, 44);
    });
    ctx.globalCompositeOperation = 'source-over';
    points.forEach(function (p) { ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 1, p.y - 1, 2, 2); });

    var count = {};
    logs.forEach(function (l) { var d = l.data || {}, k = (d.el || '?') + '\u0000' + (d.text || ''); count[k] = (count[k] || 0) + 1; });
    $('tapTop').innerHTML = Object.keys(count).sort(function (a, b) { return count[b] - count[a]; }).slice(0, 25).map(function (k) {
      var p = k.split('\u0000'); return '<tr><td><code>' + esc(p[0]) + '</code></td><td>' + esc(p[1]) + '</td><td class="n">' + count[k] + '</td></tr>';
    }).join('') || '<tr><td colspan="3" class="mute">탭 기록이 없어요.</td></tr>';
    $('tapRecent').innerHTML = logs.slice(0, 60).map(function (l) {
      var d = l.data || {};
      return '<tr><td>' + when(l.client_time || l.created_at) + '</td><td>' + esc(l.email || emailOf(l.user_id)) + '</td><td><code>' + esc(d.el) + '</code> ' + esc(d.text) + '</td><td class="n">' + d.x + ', ' + d.y + '</td><td class="n">' + d.w + '×' + d.h + '</td></tr>';
    }).join('');
    $('tapPick').textContent = '';
  }
  cv.addEventListener('click', function (e) {
    var b = cv.getBoundingClientRect(), x = (e.clientX - b.left) * cv.width / b.width, y = (e.clientY - b.top) * cv.height / b.height;
    var best = null, bd = 1e9;
    points.forEach(function (p) { var dd = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (dd < bd) { bd = dd; best = p; } });
    if (!best || bd > 900) { $('tapPick').textContent = '가까운 탭이 없어요.'; return; }
    var d = best.l.data;
    $('tapPick').innerHTML = '<b>' + esc(d.el) + '</b> ' + esc(d.text) + ' · 화면 (' + d.x + ', ' + d.y + ') / ' + d.w + '×' + d.h + ' · ' + when(best.l.client_time) + ' · ' + esc(best.l.email);
  });

  // ---------- 탭 전환, 필터 ----------
  function show(name) {
    tab = name;
    document.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === name)); });
    ['players', 'logs', 'taps'].forEach(function (k) { $('tab-' + k).hidden = k !== name; });
    $('fEventWrap').hidden = name !== 'logs';
    if (name === 'players') loadPlayers(); else load();
  }
  document.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { show(b.dataset.tab); }; });
  ['fUser', 'fSince', 'fEvent'].forEach(function (id) { $(id).onchange = function () { selected = $('fUser').value; if (tab === 'players') renderPlayers(); else load(); }; });
  $('reload').onclick = function () { loadPlayers().then(function () { if (tab !== 'players') load(); }); };

  sb.auth.getSession().then(function (r) { if (r.data.session) enter(); else $('login').hidden = false; });
})();
