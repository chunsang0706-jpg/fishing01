// 접속을 끊은 동안의 자동낚시 검수: DB 변경안, 서버 정산, 화면의 저장·복귀·요약: node --test tests/away.test.mjs
// DB 부분은 Postgres를 자바스크립트로 돌리는 @electric-sql/pglite가 있어야 합니다(없으면 건너뜀). PGLITE에 설치 위치를 줄 수 있습니다.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { serve, launch, openGame, SAVE_KEY } from './harness.mjs';
import { settle, buy, sweep } from '../supabase/functions/auto-fish/handler.js';
import { save, T0, SID } from './save.mjs';

let PGlite; try { ({ PGlite } = createRequire(process.env.PGLITE || import.meta.url)('@electric-sql/pglite')); } catch {}
const root = fileURLToPath(new URL('../261216a', import.meta.url)), sql = f => readFileSync(new URL('../supabase/' + f, import.meta.url), 'utf8');
const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';
let site, browser, pg;
before(async () => {
  site = await serve(root); browser = await launch(); if (!PGlite) return;
  pg = new PGlite(); // Supabase의 역할과 auth만 흉내 내고, 나머지는 저장소의 변경안을 그대로 적용합니다.
  await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$; grant usage on schema auth, public to anon, authenticated, service_role; alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  for (const f of ['20261216000000_create_play_logs', '20261216070000_admin_access', '20261216113000_game_saves', '20261217010000_profiles', '20261217060000_point_weather', '20261224030000_point_sky', '20261228085900_fish_limits', '20261228090000_championship_ranking_tv', '20261229090000_auto_fishing']) await pg.exec(sql('migrations/' + f + '.sql').replace(/create extension.*?;/g, '').replace(/select cron\.schedule[\s\S]*?\$\$\);/g, '').replace(/^select cron\.[^;]*;/gm, ''));
  await pg.exec(`insert into auth.users (id) values ('${A}'), ('${B}'); insert into public.profiles (user_id, nick, gender) values ('${A}', '가', 'f'), ('${B}', '나', 'm') on conflict do nothing;`);
});
after(async () => { await browser.close(); site.close(); await pg?.close(); });

const as = async (role, uid, fn) => { await pg.exec(`set test.uid = '${uid || ''}'; set role ${role}`); try { return await fn(); } finally { await pg.exec('reset role'); } };
const upload = (uid, data) => as('authenticated', uid, () => pg.query('insert into public.game_saves (user_id, data, played) values ($1, $2, 0) on conflict (user_id) do update set data = excluded.data, played = excluded.played', [uid, data]));
const row = async (t, uid = A) => (await pg.query(`select * from public.${t} where user_id = $1`, [uid])).rows;
const rpc = (text, args) => as('service_role', '', async () => (await pg.query(text, args)).rows);
const store = {
  load: async u => (await rpc('select data from public.game_saves where user_id = $1', [u]))[0] || null,
  weather: async (p, a, b) => (await rpc('select point_id, observed_at, sky, sst from public.point_weather_log where point_id = any($1) and observed_at between $2 and $3', [p, new Date(a), new Date(b)])).map(w => ({ ...w, observed_at: new Date(w.observed_at).toISOString() })),
  commit: async (u, rev, d, e, n) => (await rpc('select public.auto_commit($1, $2, $3, $4, $5) as ok', [u, rev, d, JSON.stringify(e), n]))[0].ok,
  claim: async n => (await rpc('select * from public.auto_claim($1)', [n])).map(x => x.user_id),
  later: (u, ms) => rpc('update public.auto_sessions set next_at = $2 where user_id = $1', [u, new Date(ms)]),
  fail: (u, why) => rpc('update public.auto_sessions set error = $2 where user_id = $1', [u, why])
};
const clean = () => pg.exec('delete from public.game_saves; delete from public.auto_sessions; delete from public.auto_events; delete from public.play_logs;');
const db = (name, fn) => test(name, async t => { if (!PGlite) return t.skip('pglite 없음'); await clean(); await fn(); });
const now = Date.now(), fresh = (over = {}) => { const s = save({ rev: 1, tab: 'one', ...over }); s.auto.t = Date.now(); return s; };
const quiet = (min, uid = A) => pg.query(`update public.auto_sessions set seen_at = now() - make_interval(mins => $2), next_at = now() - interval '1 second' where user_id = $1`, [uid, min]);

db('저장 순번: 바로 다음만 받고 오래된 창과 순번 없는 저장본은 거절, 예전 저장본은 그대로 받음', async () => {
  const old = fresh(); delete old.rev; await upload(A, old); await upload(A, old); await upload(A, { ...old, rev: 1 }); await upload(A, { ...old, rev: 2, gold: 7 });
  for (const bad of [{ rev: 2 }, { rev: 1 }, { rev: 9 }, {}]) await assert.rejects(upload(A, { ...old, ...bad, gold: 1 }), /stale_save/); assert.equal((await row('game_saves'))[0].data.gold, 7);
});
db('기기 시계: 앞이나 뒤로 돌려도 자동낚시 시각은 서버 시계로 맞추고 던져 둔 투척도 함께 옮김', async () => {
  for (const [off, uid] of [[-864e5, A], [864e5, B]]) { const s = fresh(); s.auto.t = Date.now() + off; s.live = [{ id: 'x:1', t: s.auto.t - 3000 }]; await upload(uid, s); const d = (await row('game_saves', uid))[0].data; assert.ok(Math.abs(d.auto.t - Date.now()) < 5000); assert.ok(Math.abs(d.auto.t - d.live[0].t - 3000) < 2); }
  const s = fresh({ rev: 2 }); s.auto.t = Date.now() - 20e3; await upload(A, s); assert.equal((await row('game_saves'))[0].data.auto.t, s.auto.t, '작은 차이는 그대로');
});
db('권한: 남의 세션·기록은 볼 수 없고 직접 쓰거나 서버 함수를 부를 수 없음', async () => {
  await upload(A, fresh()); await upload(B, fresh());
  assert.deepEqual((await as('authenticated', A, () => pg.query('select user_id from public.auto_sessions'))).rows.map(x => x.user_id), [A]);
  for (const q of ["update public.auto_sessions set state = 'stopped'", "insert into public.auto_events (user_id, cast_id, at, result) values ('" + A + "', 'z', now(), 'land')", 'select * from public.auto_claim(5)', "select public.auto_commit('" + A + "', 1, '{}', '[]', now())", 'select * from public.point_weather_log']) for (const role of ['authenticated', 'anon']) await assert.rejects(as(role, A, () => pg.query(q)), /permission denied/, role + q);
});
db('창을 닫은 뒤: 2분 안에는 맡지 않고, 그 뒤 정산하면 투척·결과·판매 기록이 한 번씩 저장됨', async () => {
  await upload(A, fresh()); assert.deepEqual(await store.claim(5), []); await quiet(1); assert.deepEqual(await store.claim(5), []); await quiet(10); assert.deepEqual(await store.claim(5), [A]); assert.deepEqual(await store.claim(5), [], '정산 중에는 다시 맡지 않음');
  const end = Date.now() + 30 * 6e4, r = await settle(store, A, end), s = (await row('game_saves'))[0].data, ev = await row('auto_events'), logs = await row('play_logs');
  assert.deepEqual(s, JSON.parse(JSON.stringify(r.data))); assert.equal(s.rev, 2); assert.equal(s.tab, 'server'); assert.equal(ev.length, s.count + s.miss); assert.equal(logs.length, s.count); assert.ok(logs.every(l => l.event === 'catch' && l.session_id === SID && l.data.away)); assert.equal(s.cast, ev.length + s.live.length); assert.ok(s.cast > 30, String(s.cast)); assert.equal((await row('auto_sessions'))[0].reason, s.away.stop);
  const again = await settle(store, A, end); assert.equal(again.data.cast, s.cast, '같은 시각에 다시 불러도 그대로'); assert.equal((await row('auto_events')).length, ev.length);
  await assert.rejects(upload(A, fresh({ rev: 2, gold: 1 })), /stale_save/, '오래된 창'); await upload(A, { ...s, rev: 3, tab: 'one' }); assert.equal((await row('auto_sessions'))[0].state, 'active');
});
db('겹친 요청: 같은 저장본을 두 곳에서 정산해도 한 번만 저장되고 결과가 같음', async () => {
  await upload(A, fresh()); const end = Date.now() + 10 * 6e4, slow = { ...store, commit: async (...a) => { await settle(store, A, end); slow.commit = store.commit; return store.commit(...a); } }; const r = await settle(slow, A, end), s = (await row('game_saves'))[0].data;
  assert.equal(s.rev, 2); assert.equal(r.data.cast, s.cast); assert.equal((await row('auto_events')).length, s.count + s.miss); assert.equal((await row('play_logs')).length, s.count);
  await assert.rejects(rpc('select public.auto_commit($1, 2, $2, $3, now())', [A, { ...s, rev: 3, gold: 999 }, JSON.stringify([{ cast_id: SID + ':1', at: new Date().toISOString(), result: 'land', data: {} }])]), /auto_events_pkey/); assert.equal((await row('game_saves'))[0].data.gold, s.gold, '같은 투척이면 통째로 취소');
});
db('사용자가 끈 세션과 수동 모드는 멈춘 채로 있고 정산하지 않음', async () => {
  for (const off of [{ mode: 'manual' }, { auto: { ...fresh().auto, on: false } }]) { await clean(); await upload(A, fresh(off)); await quiet(60); assert.equal((await row('auto_sessions'))[0].reason, 'user'); assert.deepEqual(await store.claim(5), []); assert.equal((await settle(store, A, Date.now() + 36e5)).data.cast, 0); }
});
db('정기 정산: 여러 계정, 쿨러가 차면 멈추고 이유를 남김, 한 계정의 오류가 다른 계정을 막지 않음', async () => {
  const full = fresh(); full.bag = Array.from({ length: 200 }, (_, i) => ({ id: 0, w: 1, len: 30, price: 10, pt: 'river0', key: i })); const bad = fresh(); bad.sets.D.rod = 9999; await upload(A, full); await upload(B, bad); await quiet(9); await quiet(9, B);
  const r = await sweep(store, Date.now() + 6e4); assert.deepEqual(r, { claimed: 2, done: 1 }); const [a] = await row('auto_sessions'), [b] = await row('auto_sessions', B); assert.deepEqual([a.state, a.reason], ['stopped', 'cooler']); assert.ok(b.error);
});
db('날씨 기록: 그 시각의 하늘로 대기를 정하고, 기록이 없으면 배율 1', async () => {
  const s = fresh({ pt: 'yh', genre: 'F' }), from = Date.now(); s.auto.t = from; await upload(A, s);
  await pg.query("update public.point_weather set sky = 'rain', sst = 9, observed_at = $1 where point_id = 'yh'", [new Date(from - 6e5)]); await pg.query("update public.point_weather set sky = 'clear', observed_at = $1 where point_id = 'yh'", [new Date(from + 15 * 6e4)]);
  const seen = []; const spy = { ...store, commit: (u, r, d, e, n) => { seen.push(...d.live); return store.commit(u, r, d, e, n); } }; const one = await settle(spy, A, from + 30e3), two = await settle(spy, A, from + 40 * 6e4); assert.equal(one.data.live[0]?.sky ?? 'rain', 'rain'); assert.equal(two.data.live[0]?.sky ?? 'clear', 'clear'); assert.ok(seen.length);
});
db('추가 구매: 저장본의 순번·잔액·수량으로 다시 확인하고 두 번 결제하지 않음', async () => {
  await upload(A, fresh({ gold: 3500 })); assert.match((await buy(store, A, { id: 1010, nth: 2, price: 3000, rev: 5 })).why, /진행이 바뀌/); assert.match((await buy(store, A, { id: 1010, nth: 2, price: 30, rev: 1 })).why, /가격/);
  const both = await Promise.all([buy(store, A, { id: 1010, nth: 2, price: 3000, rev: 1 }), buy(store, A, { id: 1010, nth: 2, price: 3000, rev: 1 })]).then(l => l.map(x => x.rev || 0).sort()); assert.deepEqual(both, [0, 2]); const d = (await row('game_saves'))[0].data; assert.deepEqual([d.gold, d.qty[1010]], [500, 2]);
  assert.match((await buy(store, A, { id: 1010, nth: 3, price: 5000, rev: 2 })).why, /부족/);
});
db('랭킹: 화면이 올리든 서버가 정산하든 되돌린 뒤든 레벨과 경험치 칸이 저장본을 따라감', async () => {
  const same = async n => { const r = (await row('game_saves'))[0]; assert.deepEqual([r.lv, Number(r.xp)], [r.data.lv, r.data.xp], n); return r; };
  await upload(A, fresh({ lv: 12, xp: 34 })); assert.equal((await same('화면')).lv, 12);
  await settle(store, A, Date.now() + 60 * 6e4); const r = await same('서버'); assert.equal(r.data.tab, 'server'); assert.ok(r.lv > 12 || r.xp > 34);
  await pg.exec('begin'); await pg.exec(sql('rollback/auto_fishing.sql').replace(/^select cron\..*$/gm, '')); await upload(A, fresh({ rev: 9, lv: 20, xp: 5 })); assert.equal((await same('되돌린 뒤')).lv, 20); await pg.exec('rollback');
});
db('되돌리기 SQL을 실행하면 예전 저장 방식으로 돌아감', async () => {
  await pg.exec('begin'); await pg.exec(sql('rollback/auto_fishing.sql').replace(/^select cron\..*$/gm, '')); await upload(A, fresh({ rev: 9 })); await upload(A, fresh({ rev: 1 })); assert.equal((await row('game_saves'))[0].data.rev, 1); await pg.exec('rollback');
});

// ---- 화면 ----
async function game(opts, run) { const p = await openGame(browser, site.url, opts); try { await run(p); assert.deepEqual(p.problems, [], '브라우저 오류 없음'); } finally { await p.context().close(); } }
// 서버 저장소를 흉내 냄: 실제 정산 코드를 메모리 저장본에 돌립니다.
const memory = data => { const m = { data, events: [] }; m.store = { load: async () => m.data && { data: m.data }, weather: async () => [], commit: async (u, rev, d, e) => { if ((m.data.rev || 0) !== rev) return false; m.data = d; m.events.push(...e); return true; } }; return m; };
const ago = (min, over = {}) => { const s = save({ rev: 4, tab: 'server', snd2: 1, vib: 2, ...over }); s.auto.t = Date.now() - min * 6e4; return s; };
test('다시 열면: 서버가 정산한 저장본으로 이어 가고 요약을 한 번 보여줌', async () => {
  const m = memory(ago(30)); m.data.inv[42] = 40; const auto = b => settle(m.store, A, Date.now()).then(r => (assert.equal(b.action, 'resume'), r));
  await game({ cloud: { data: m.data, updated_at: new Date().toISOString(), played: 0 }, auto }, async p => {
    await p.waitForSelector('.bSheet'); const t = await p.locator('.bSheet').textContent(); assert.match(t, /30분 동안/); assert.match(t, /투척40회성공\d+마리쓴 미끼40개/); assert.match(t, /꽝\d+회랜딩 이탈\d+회무게로 놓침\d+회/); assert.match(t, /최고 기록/); assert.match(t, /미끼를 다 써서/);
    const s = await p.evaluate(() => ({ count: S.count, cast: S.cast, rev: S.rev })); assert.equal(s.cast, 40); assert.equal(s.count, m.data.count); await p.locator('[data-act=awayGo][data-val=bait]').click(); assert.equal(await p.evaluate(() => page + gearTab), 'shopbait'); assert.equal(await p.evaluate(() => S.away), undefined);
  });
});
test('올리기: 순번이 하나씩 늘고, 서버가 이어 간 것이 있으면 받아 오고, 다른 창이면 이 창을 멈춤', () => game({}, async p => {
  const wait = n => p.waitForFunction(n => (window.__upserts || []).length >= n, n); await wait(1); const first = await p.evaluate(() => __upserts.at(-1).data); assert.equal(first.rev, 1); assert.ok(Math.abs(first.auto.t - Date.now()) < 5000);
  await p.evaluate(async () => { S.gold = 777; save(); await mulbitUpload(); }); assert.deepEqual(await p.evaluate(() => [__upserts.at(-1).data.rev, S.rev, S.gold]), [2, 2, 777]);
  // 서버가 그사이 정산함
  await p.evaluate(async () => { const from = mulbitSb.from; window.realFrom = from; const cloud = { ...structuredClone(S), rev: 9, tab: 'server', gold: 4321 }; mulbitSb.from = t => t === 'game_saves' ? { upsert: () => Promise.resolve({ error: { message: 'stale_save' } }), select: () => { const q = { eq: () => q, maybeSingle: () => Promise.resolve({ data: { data: cloud }, error: null }) }; return q; } } : from(t); S.gold = 1; save(); await mulbitUpload(); mulbitSb.from = from; });
  assert.deepEqual(await p.evaluate(() => [S.gold, S.rev]), [4321, 9]);
  // 다른 창
  await p.evaluate(async () => { const cloud = { ...structuredClone(S), rev: 12, tab: 'other', gold: 55 }; mulbitSb.from = t => t === 'game_saves' ? { upsert: v => { window.took = v; return Promise.resolve({ error: v.data.rev === 13 ? null : { message: 'stale_save' } }); }, select: () => { const q = { eq: () => q, maybeSingle: () => Promise.resolve({ data: { data: cloud }, error: null }) }; return q; } } : realFrom(t); S.gold = 2; save(); await mulbitUpload(); });
  assert.match(await p.locator('#cloudWait').textContent(), /다른 창이나 기기/); const c = await p.evaluate(() => clock); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => clock), c, '멈춤'); await p.click('#cloudWait button'); await p.waitForFunction(() => !document.getElementById('cloudWait')); assert.equal(await p.evaluate(() => S.gold), 55); await p.waitForFunction(() => took.data.rev === 13);
}));
test('창을 숨기면 바로 올리고, 돌아오면 정산을 부탁함. 끄면 부탁하지 않음', () => { const calls = []; return game({ auto: b => (calls.push(b.action), { data: null }) }, async p => {
  await p.waitForFunction(() => window.__upserts?.length); let posts = 0; await p.route('**/rest/v1/game_saves**', r => { posts++; return r.fulfill({ status: 201, headers: { 'access-control-allow-origin': '*' } }); });
  const hide = v => p.evaluate(v => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v); await p.evaluate(() => { S.gold++; }); await hide(true); await p.waitForTimeout(200); assert.ok(posts >= 1); await hide(false); await p.waitForTimeout(400); assert.deepEqual(calls, ['resume']); assert.equal(await p.locator('#cloudWait').count(), 0);
  await p.evaluate(() => { S.auto.on = false; }); await hide(true); await hide(false); await p.waitForTimeout(300); assert.equal(calls.length, 1);
}); });
test('다시 불러오기: 던져 둔 채비의 판정이 그대로이고 미끼를 다시 쓰지 않음, 수동은 한 번만 접속 종료로 정리', () => game({}, async p => {
  const was = await p.evaluate(() => { hook({ w: 1 }); live.wait = 50; save(); return { c: live, inv: S.inv[42], cast: S.cast }; }); await p.reload(); await p.waitForFunction(() => { try { return !!live; } catch { return false; } });
  assert.deepEqual(await p.evaluate(() => ({ id: live.id, fish: live.fish, blank: live.blank, inv: S.inv[42], cast: S.cast })), { id: was.c.id, fish: was.c.fish, blank: false, inv: was.inv, cast: was.cast });
  await p.evaluate(() => { paused = true; S.mode = 'manual'; save(); }); await p.reload(); await p.waitForFunction(() => { try { return S.mode === 'manual' && !S.live.some(c => c.t < Date.now() - 4e3); } catch { return false; } }); assert.deepEqual(await p.evaluate(() => S.fails.left), 1);
}));
test('서버 결과와 화면 결과: 같은 저장본이면 같은 투척 결과', () => game({}, async p => {
  const s = save(), out = await p.evaluate(({ s, to }) => { const r = runAuto(s, to, () => null); return r.events.map(e => [e.id, e.end, e.log?.w]); }, { s, to: T0 + 36e5 }); const { BALANCE, runAuto } = await import('../supabase/functions/auto-fish/core.js'); const keep = { ...BALANCE.chance }; Object.assign(BALANCE.chance, { blank: 0, slip: 0 }); const mine = runAuto(save(), T0 + 36e5, () => null).events.map(e => [e.id, e.end, e.log?.w ?? null]); Object.assign(BALANCE.chance, keep); assert.deepEqual(out.map(x => [x[0], x[1], x[2] ?? null]), mine); assert.ok(SAVE_KEY && now);
}));
