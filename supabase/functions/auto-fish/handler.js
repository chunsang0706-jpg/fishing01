// 접속을 끊은 동안의 자동낚시 정산. 규칙은 core.js(화면과 같은 코드), 저장은 부르는 쪽이 준 store가 맡습니다.
//   store.load(user) → { data, played } 또는 null     store.weather(포인트들, 시작, 끝) → [{ point_id, observed_at, sky, sst }]
//   store.commit(user, rev, data, events, next) → 저장했으면 true, 그사이 다른 곳에서 저장했으면 false
//   store.claim(n) → 정산할 계정들     store.fail(user, 이유)
import { RULES, runAuto, buyRod, pointOf, shoreNear } from './core.js';

export const CHUNK = 1000;     // 한 번에 저장하는 투척 수. 길면 나눠서 저장하고 이어서 합니다.
const ROUNDS = 6, SWEEP = 25;  // 한 요청에서 이어서 저장하는 횟수, 한 번에 살피는 계정 수
const revOf = d => Number.isInteger(d?.rev) ? d.rev : 0;
const running = d => d?.mode === 'auto' && d.auto?.on === true && Number.isFinite(d.auto.t) && Array.isArray(d.live) && d.auto.v === RULES;

// 한 계정을 now까지 정산합니다. { data, more } more면 아직 남아 있어 다시 불러야 합니다.
export async function settle(store, user, now, sweep = false) {
  for (let round = 0, clash = 0; ;) {
    const row = await store.load(user); if (!row) return { data: null };
    const old = row.data; if (!running(old)) return { data: old };
    const s = structuredClone(old), casts = s.cast, from = Math.min(old.auto.t, ...old.live.map(c => c.t));
    const spots = [s.pt, s.voyage?.pt].filter(id => id && pointOf(id)); if (s.voyage && pointOf(s.voyage.pt)) spots.push(shoreNear(pointOf(s.voyage.pt))?.id);
    const log = {}; for (const w of await store.weather([...new Set(spots)], from - 6 * 3600e3, now)) (log[w.point_id] ??= []).push({ ...w, ms: Date.parse(w.observed_at) });
    for (const l of Object.values(log)) l.sort((a, b) => a.ms - b.ms);
    // 그 시각 직전의 관측. 없으면 규칙이 월평균 수온과 배율 1을 씁니다.
    const wx = (pt, ms) => { const l = log[pt] || []; let hit; for (const w of l) { if (w.ms > ms) break; hit = w; } return hit; };
    const r = runAuto(s, now, wx, CHUNK), moved = r.events.length > 0 || s.cast !== casts;
    if (!moved && !(sweep && r.stop)) { if (sweep) await store.later?.(user, Math.max(r.next, now)); return { data: old }; }
    s.rev = revOf(old) + 1; s.tab = 'server';
    if (!await store.commit(user, revOf(old), s, r.events.map(e => ({ cast_id: e.id, at: new Date(e.at).toISOString(), result: e.end, data: e.log || { pt: e.pt, genre: e.g, fish: e.fish ?? null } })), new Date(Math.max(r.next, now)).toISOString())) { if (++clash > 2) return { data: null }; continue; }
    if (!r.more) return { data: s }; if (++round >= ROUNDS) return { data: s, more: true };
  }
}

// 낚싯대 추가 구매. 저장본의 수량·잔액으로 다시 확인하고, 화면이 본 저장본(rev)과 다르면 결제하지 않습니다.
export async function buy(store, user, { id, nth, price, rev }) {
  if (![id, nth, price, rev].every(Number.isInteger)) return { why: '요청이 올바르지 않아요.' };
  const row = await store.load(user); if (!row) return { why: '저장본이 없어요.' };
  if (revOf(row.data) !== rev) return { why: '다른 곳에서 진행이 바뀌었어요. 다시 확인해 주세요.' };
  const s = structuredClone(row.data), why = buyRod(s, id, nth, price); if (why) return { why };
  s.rev = rev + 1; s.tab = 'server';
  return await store.commit(user, rev, s, [], new Date().toISOString()) ? { rev: s.rev, gold: s.gold } : { why: '다른 곳에서 진행이 바뀌었어요. 다시 확인해 주세요.' };
}

// 정해진 시각마다: 화면의 신호가 끊긴 계정을 차례로 정산합니다.
export async function sweep(store, now, until = now + 40e3) {
  let done = 0; const users = await store.claim(SWEEP);
  for (const user of users) {
    if (Date.now() > until) break; // 남은 계정은 다음 차례에
    try { await settle(store, user, now, true); done++; } catch (e) { await store.fail(user, String(e?.message || e).slice(0, 200)); }
  }
  return { claimed: users.length, done };
}
