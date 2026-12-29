// 게임 진행 상태를 계정(Supabase public.game_saves)에 저장해서 어느 브라우저에서도 이어서 할 수 있게 합니다.
// - 저장본에는 순번(rev)이 있고, 올릴 때마다 1씩 늘어납니다. 서버의 순번 바로 다음이 아니면 DB가 거절하므로 오래된 창이 새 진행을 덮어쓰지 못합니다.
// - 시작할 때: 순번이 큰 쪽, 같으면 더 최근 것을 씁니다.
// - 플레이 중: 저장이 일어나면 10초 안에, 적어도 30초마다 올립니다. 이 신호가 끊기고 2분이 지나면 서버가 자동낚시를 이어받습니다.
// - 돌아왔을 때: 서버에 지금까지의 정산을 부탁하고(resume) 그 결과로 이어 갑니다.
// - 미리보기 주소(병합 전 확인용)에서는 불러오기만 하고 올리지 않습니다. 확인하다가 운영 계정의 저장본이 바뀌지 않게 합니다.
(function () {
  const cfg = window.MULBIT_CONFIG, sb = window.mulbitSb;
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
    const s = window.currentSave(); leftAt = 0;
    if (s.mode !== 'auto' || !s.auto.on) return uploadSoon();
    waitCover('자리를 비운 동안의 낚시를 정리하고 있어요.'); await resume(); if (!passive) waitCover('');
  });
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

  async function start() {
    const u = await sb.auth.getUser(); if (u.error || !u.data.user) return hold(0);
    userId = u.data.user.id; token = (await sb.auth.getSession()).data.session?.access_token || null;
    const r = await fetchRow();
    if (r.error) { console.warn('cloud load', r.error.message); return hold(0); } // 불러오기 실패 시 덮어쓰지 않도록 업로드도 하지 않음
    const cloud = r.data, mine = window.currentSave(), hadLocal = window.MULBIT_LOCAL_PLAYED_LOAD >= 0, localAt = window.MULBIT_LOCAL_AT_LOAD || 0;
    let useCloud = false;
    if (cloud) {
      if (!hadLocal || revOf(cloud.data) !== revOf(mine)) useCloud = !hadLocal || revOf(cloud.data) > revOf(mine);
      else if (localAt) useCloud = Date.parse(cloud.updated_at) > localAt;
      else useCloud = (+cloud.played || 0) >= window.MULBIT_LOCAL_PLAYED_LOAD; // 예전 저장본: 플레이 시간이 긴 쪽
      if (!useCloud && revOf(mine) > revOf(cloud.data)) mine.rev = revOf(cloud.data); // 계정에 올리지 못한 채 앞서간 순번은 다시 맞춤
    }
    if (useCloud && window.applyCloudSave(cloud.data)) window.dispatchEvent(new CustomEvent('mulbit:log', { detail: { type: 'save_loaded', data: { from: 'cloud', played: +cloud.played || 0 } } }));
    ready = true; window.mulbitUpload = upload;
    // 서버가 이어서 낚시했거나 이어서 할 저장본이면 지금까지를 정산해서 받습니다.
    const s = window.currentSave(), auto = s.mode === 'auto' && s.auto.on;
    if (useCloud && auto && !preview) { const j = await call({ action: 'resume' }); let d = j.data, m = j.more; while (m) { const n = await call({ action: 'resume' }); if (!n.data) break; d = n.data; m = n.more; } if (d && revOf(d) >= revOf(window.currentSave())) window.applyCloudSave(d); }
    hold(0); awayShow(); upload();
    window.dispatchEvent(new Event('mulbit:ready'));
    if (preview) setTimeout(() => window.tell('미리보기예요. 여기서 한 플레이는 이 브라우저에만 저장되고, 접속을 끊은 동안의 자동낚시는 쉬어요.', 6000), 8500);
  }
  hold(8000); start().catch(e => { console.warn('cloud start', e); hold(0); });
})();
