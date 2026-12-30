// 게임 진행 상태를 계정(Supabase public.game_saves)에 저장해서 어느 브라우저에서도 이어서 할 수 있게 합니다.
// - 저장본에는 순번(rev)이 있고, 올릴 때마다 1씩 늘어납니다. 서버의 순번 바로 다음이 아니면 DB가 거절하므로 오래된 창이 새 진행을 덮어쓰지 못합니다.
// - 시작할 때: 순번이 큰 쪽, 같으면 더 최근 것을 씁니다.
// - 플레이 중: 저장이 일어나면 10초 안에, 적어도 30초마다 올립니다. 이 신호가 끊기고 2분이 지나면 서버가 자동낚시를 이어받습니다.
// - 돌아왔을 때: 서버에 지금까지의 정산을 부탁하고(resume) 그 결과로 이어 갑니다.
// - 처음 접속할 때 계정 저장본과 맞추기 전에는 게임이 멈춰 있고(window.mulbitLock) 이 기기에도 저장하지 않습니다. 연결이 안 되면 다시 시도 버튼을 보여줍니다.
// - 미리보기 주소(병합 전 확인용)에서는 불러오기만 하고 올리지 않습니다. 확인하다가 운영 계정의 저장본이 바뀌지 않게 합니다.
(function () {
  const cfg = window.MULBIT_CONFIG, auth = window.mulbitAuth, sb = window.mulbitSb;
  if (!sb || typeof window.currentSave !== 'function') return;
  const preview = /-fishing01\.[^.]+\.workers\.dev$/.test(location.hostname), tab = crypto.randomUUID(), BEAT = 30000;
  let ready = false, timer = 0, token = null, lastSent = '', lastAt = 0, userId = null, busy = null, passive = false, leftAt = 0;
  window.mulbitAway = preview ? false : null; // 서버 자동낚시를 쓸 수 있는지. null은 아직 모름

  const revOf = v => Number.isInteger(v?.rev) ? v.rev : 0;
  function snapshot() { try { stampAuto(); return JSON.stringify(window.currentSave()); } catch (e) { return ''; } }
  const rowOf = body => { const data = JSON.parse(body); data.rev = revOf(data) + 1; data.tab = tab; return { user_id: userId, data, played: +data.played || 0 }; };
  const fetchRow = () => sb.from('game_saves').select('data, updated_at, played').eq('user_id', userId).maybeSingle();

  // 올리기는 한 번에 하나씩. 부른 쪽은 끝날 때까지 기다릴 수 있습니다.
  function upload() { return busy ??= send().finally(() => { busy = null; }); }
  async function send(again = true) {
    clearTimeout(timer); timer = 0;
    if (preview || !ready || !userId || passive) return false;
    const body = snapshot(); if (!body) return false; if (body === lastSent) return true;
    const row = rowOf(body), r = await sb.from('game_saves').upsert(row, { onConflict: 'user_id' });
    if (r.error) {
      if (/stale_save/.test(r.error.message || '')) return conflict(again);
      console.warn('cloud save', r.error.message); timer = setTimeout(upload, 20000); return false;
    }
    window.currentSave().rev = row.data.rev; window.keepLocal(); lastSent = body; lastAt = performance.now(); return true;
  }
  // 서버에 더 새로운 저장본이 있을 때
  async function conflict(again) {
    const r = await fetchRow(), cloud = r.data?.data;
    if (r.error || !cloud) { timer = setTimeout(upload, 20000); return false; }
    if (cloud.tab === tab) { window.currentSave().rev = revOf(cloud); return again ? send(false) : false; } // 창을 숨기며 보낸 내 저장본
    if (cloud.tab === 'server') { adopt(cloud); return true; } // 서버가 그사이 이어서 낚시함
    yieldTo(); return false;
  }
  function adopt(data) {
    if (!window.applyCloudSave(data)) return false;
    lastSent = ''; lastAt = performance.now(); awayShow(); return true;
  }
  // 다른 창이나 기기가 이어 가고 있으면 이 창은 멈춥니다. 두 곳에서 동시에 진행하지 않습니다.
  function yieldTo() {
    passive = true; hold(1e9);
    waitCover('다른 창이나 기기에서 낚시하고 있어요. 이 창은 멈췄어요.', { text: '여기서 이어하기', go: async () => { waitCover('저장된 진행을 불러오고 있어요.'); passive = false; if (await resume(true)) upload(); else yieldTo(); } });
  }
  function hold(ms) { window.mulbitLoading = ms ? performance.now() + ms : 0; }

  // 지금까지의 자동낚시를 서버가 정산하고, 이어 갈 저장본을 돌려줍니다. 서버 기능이 없으면 저장본만 읽습니다.
  async function call(body) {
    if (preview || window.mulbitAway === false) return { missing: true };
    try {
      const s = (await within(sb.auth.getSession())).data.session; if (s) token = s.access_token; // 오래 꺼 둔 뒤에는 토큰이 만료돼 있으므로 새것을 받음
      const r = await fetch(cfg.supabaseUrl + '/functions/v1/auto-fish', { method: 'POST', headers: { apikey: cfg.supabaseKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
      if (r.status === 404) { window.mulbitAway = false; return { missing: true }; }
      const j = await r.json(); if (r.ok) window.mulbitAway = true; return r.ok ? j : { error: j.error || String(r.status) };
    } catch (e) { return { error: String(e) }; }
  }
  // force면 순번이 같아도 서버 것을 씁니다.
  async function resume(force = false) {
    hold(20000); let ok = false;
    try {
      let res = await call({ action: 'resume' }), data = res.data;
      while (data && res.more) { res = await call({ action: 'resume' }); if (res.data) data = res.data; }
      if (!data) { const r = await fetchRow(); if (r.error) return false; data = r.data?.data; }
      if (data) {
        const mine = window.currentSave();
        if (data.tab === tab && !force) mine.rev = Math.max(revOf(mine), revOf(data)); // 이 창이 마지막으로 올린 그대로
        else if (force || revOf(data) > revOf(mine)) { if (data.tab !== 'server' && data.tab !== tab && !force) { yieldTo(); return true; } adopt(data); }
      }
      ok = true; return true;
    } finally { if (!passive) { hold(0); if (ok) waitCover(''); } }
  }

  function uploadSoon() { if (ready && !timer && !passive) timer = setTimeout(upload, 10000); }
  function uploadOnExit() {
    if (preview || !ready || !token || !userId || passive) return;
    const body = snapshot(); if (!body || body === lastSent) return;
    const text = JSON.stringify(rowOf(body)); leftAt = performance.now(); lastSent = '';
    fetch(cfg.supabaseUrl + '/rest/v1/game_saves?on_conflict=user_id', {
      method: 'POST', keepalive: text.length < 60000, // 브라우저가 창을 닫은 뒤에도 보내 주는 크기의 한도
      headers: { apikey: cfg.supabaseKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, body: text
    }).catch(() => {});
  }

  window.addEventListener('mulbit:save', uploadSoon);
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return uploadOnExit();
    if (!ready || preview || passive || !leftAt) return;
    const s = window.currentSave(), gone = performance.now() - leftAt; leftAt = 0;
    if (s.mode !== 'auto' || !s.auto.on) return uploadSoon();
    comeBack(gone);
  });
  // 서버가 이어받을 만큼(2분) 비웠는데 연결이 안 되면, 정산을 받을 때까지 기다립니다.
  async function comeBack(gone) {
    waitCover('자리를 비운 동안의 낚시를 정리하고 있어요.');
    let ok = false; try { ok = await resume(); } catch {}
    if (passive) return;
    if (ok || gone < 100000) return waitCover('');
    hold(1e9); retryCover(() => comeBack(gone));
  }
  window.addEventListener('pagehide', uploadOnExit);
  setInterval(() => { if (ready && !document.hidden && !passive && performance.now() - lastAt > BEAT - 1000) upload(); }, BEAT);
  sb.auth.onAuthStateChange((evt, session) => { token = session ? session.access_token : null; });

  // 낚싯대 추가 구매: 먼저 지금 저장본을 올리고, 서버가 수량·가격·잔액·한도를 다시 확인한 다음에만 결제합니다.
  // 돌려주는 값: { ok } 서버가 결제함, { local } 서버 기능이 없어 화면에서 확인함, { why } 사지 못한 이유
  window.mulbitBuyRod = async (id, nth, price) => {
    if (preview || window.mulbitAway === false) return { local: true };
    if (!ready) return { why: '저장본을 불러오는 중이에요. 잠시 뒤 다시 눌러 주세요.' };
    if (busy) await busy; if (!await upload()) return { why: '계정에 연결하지 못해 사지 않았어요. 잠시 뒤 다시 시도해 주세요.' };
    const r = await call({ action: 'buy', id, nth, price, rev: revOf(window.currentSave()) });
    if (r.missing) return { local: true }; if (r.why) return { why: r.why };
    if (!r.rev) return { why: '서버에서 확인하지 못했어요. 결제됐다면 곧 반영되니 잠시 뒤 확인해 주세요.' };
    return { ok: true, rev: r.rev };
  };

  // 연결이 안 될 때: 버튼을 누르거나, 다시 온라인이 되거나, 20초가 지나면 다시 시도합니다.
  function retryCover(go) {
    let done = false;
    const again = () => { if (done) return; done = true; clearTimeout(tick); window.removeEventListener('online', again); sb.auth.lastRefreshFailure = null; go(); }; // 라이브러리가 토큰 갱신 실패를 1분 동안 기억하는 것을 지움
    const tick = setTimeout(again, 20000); window.addEventListener('online', again);
    waitCover('인터넷 연결이 불안정해요. 로그인 정보와 진행은 그대로 있어요.', { text: '다시 시도', go: again });
  }
  const within = (p, ms = 12000) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
  function leave() { auth.clear(); location.replace('index.html'); }

  // 접속해서 계정 저장본과 맞춥니다. 끝까지 성공해야 잠금을 풉니다.
  let settleTry = 0;
  async function start() {
    const got = await within(sb.auth.getSession()), session = got.data.session;
    if (!session) { if (got.error && !auth.invalid(got.error)) throw got.error; return leave(); }
    if (window.MULBIT_USER && session.user.id !== window.MULBIT_USER.id) return location.reload(); // 다른 창에서 계정을 바꿈
    userId = session.user.id; token = session.access_token;
    let r = await within(fetchRow());
    if (r.error && (r.status === 401 || /^PGRST30/.test(r.error.code || ''))) { // 기기 시계가 틀려 만료를 몰랐을 때
      const f = await within(sb.auth.refreshSession()); if (f.error) { if (auth.invalid(f.error)) return leave(); throw f.error; }
      token = f.data.session.access_token; r = await within(fetchRow());
    }
    if (r.error) throw r.error;
    const cloud = r.data, mine = window.currentSave(), hadLocal = window.MULBIT_LOCAL_PLAYED_LOAD >= 0, localAt = window.MULBIT_LOCAL_AT_LOAD || 0;
    let useCloud = false, data = cloud?.data;
    if (cloud) {
      if (!hadLocal || revOf(cloud.data) !== revOf(mine)) useCloud = !hadLocal || revOf(cloud.data) > revOf(mine);
      else if (localAt) useCloud = Date.parse(cloud.updated_at) > localAt;
      else useCloud = (+cloud.played || 0) >= window.MULBIT_LOCAL_PLAYED_LOAD; // 예전 저장본: 플레이 시간이 긴 쪽
    }
    // 서버가 이어서 낚시했거나 이어서 할 저장본이면 지금까지를 정산해서 받습니다.
    if (useCloud && data.mode === 'auto' && data.auto?.on && !preview) {
      let j = await call({ action: 'resume' });
      if (j.error) j = await call({ action: 'resume' });
      if (j.error && settleTry++ < 1) throw new Error(j.error); // 정산 기능만 고장 났을 때 게임을 막지 않도록, 다시 시도해도 안 되면 저장본으로 시작
      while (j.data) { if (revOf(j.data) >= revOf(data)) data = j.data; if (!j.more) break; j = await call({ action: 'resume' }); }
    }
    window.mulbitLock = false; // 여기부터 게임이 움직이고 저장됩니다
    if (cloud && !useCloud && revOf(mine) > revOf(cloud.data)) mine.rev = revOf(cloud.data); // 계정에 올리지 못한 채 앞서간 순번은 다시 맞춤
    if (useCloud && window.applyCloudSave(data)) window.dispatchEvent(new CustomEvent('mulbit:log', { detail: { type: 'save_loaded', data: { from: 'cloud', played: +cloud.played || 0 } } }));
    ready = true; window.mulbitUpload = upload; auth.arrived();
    hold(0); waitCover(''); awayShow(); upload();
    window.dispatchEvent(new Event('mulbit:ready'));
    if (preview) setTimeout(() => window.tell('미리보기예요. 여기서 한 플레이는 이 브라우저에만 저장되고, 접속을 끊은 동안의 자동낚시는 쉬어요.', 6000), 8500);
  }
  function begin() {
    waitCover('저장된 진행을 불러오고 있어요.'); document.getElementById('cloudWait').classList.add('first');
    start().catch(e => { console.warn('cloud start', e?.message || e); retryCover(begin); document.getElementById('cloudWait').classList.add('first'); });
  }
  begin();
})();
