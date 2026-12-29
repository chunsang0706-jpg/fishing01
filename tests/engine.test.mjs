// 낚시 규칙(js/engine.js, js/balance.js) 검수. 화면 없이 서버용 묶음(core.js)으로 확인합니다: node --test tests/engine.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build, OUT, gameData } from '../tools/build-auto.mjs';
import * as m from '../supabase/functions/auto-fish/core.js';
import { save, T0 } from './save.mjs';

const near = (a, b, e, t) => assert.ok(Math.abs(a - b) <= e, (t || '') + ' ' + a + ' ≈ ' + b);
test('서버용 규칙 파일이 지금 화면의 규칙과 같음', () => assert.equal(readFileSync(OUT, 'utf8'), build(), 'node tools/build-auto.mjs로 다시 만드세요'));

test('꽝 20%·랜딩 이탈 5%: 10만 번 통계와 경계', () => {
  const s = save({ pt: 'yh', genre: 'F' }); const room = m.gearOf('cool', 0).c; m.gearOf('cool', 0).c = 1e9; let blank = 0, slip = 0, lead = 0;
  for (let i = 0; i < 1e5; i++) { const c = m.newCast(s, T0, null); if (c.blank) { blank++; assert.equal(c.fish, null); assert.equal(c.slip, false); } else if (c.slip) slip++; s.live.length = 0; lead += c.wait; }
  m.gearOf('cool', 0).c = room; near(blank / 1e5, .2, .004, '꽝'); near(slip / 1e5, .04, .002, '이탈'); near((1e5 - blank - slip) / 1e5, .76, .0045, '성공'); assert.equal(s.cast, 1e5);
});

test('수온 가중치: 0·1·2·3°C와 소수, 양쪽 경계', () => {
  const f = { t0: 10, t1: 20 }, at = c => m.tempKeep(m.tempGap(f, c)); for (const [c, w] of [[10, 1], [20, 1], [15, 1], [9, .7], [21, .7], [8, .5], [22, .5], [7, .3], [23, .3], [-5, .3], [40, .3], [9.5, .85], [20.5, .85], [8.4, .58], [21.6, .58], [7.5, .4], [22.25, .45]]) near(at(c), w, 1e-9, c + '°C');
  const p = m.pointOf('yh'), b = m.gearOf('bait', save().sets.F.bait); for (const c of [-1, 4, 9.7, 13, 27.3]) { const o = m.oddsAt(p, 'F', b, T0, c); near(o.reduce((n, x) => n + x.p, 0), 100, 1e-6); assert.ok(o.every(x => x.p > 0)); }
  // 같은 등급 안의 비율은 가중치 비율 그대로
  const w = c => { const o = m.oddsAt(p, 'F', b, T0, c), g = o.filter(x => x.f.rar === 'n'); return [g[0].p / g[1].p, m.tempKeep(m.tempGap(g[0].f, c)) / m.tempKeep(m.tempGap(g[1].f, c)), g.slice(0, 2).map(x => x.f.i).join()]; }; const [a, k] = [w(15), w(15)]; assert.deepEqual(a, k);
});

test('입질 대기: 자른 값 B에 날씨와 거치 수를 한 번씩 곱함 (날씨 5종 × 1·2·3대, 자동·수동)', () => {
  const sky = { clear: .9, cloud: 1, rain: 2, snow: 2, none: 1 }, rods = [1, .9, .8];
  for (const w in sky) for (const n of [1, 2, 3]) for (const auto of [true, false]) {
    const s = save({ lay: { D: n }, qty: { 1010: n } }), wx = w === 'none' ? null : { sky: w, observed_at: new Date(T0).toISOString() }, c = m.newCast(s, T0, wx, { auto });
    const base = c.wait / (sky[w] * (auto ? rods[n - 1] : 1)); assert.ok(base >= 2 - 1e-9 && base <= 10 + 1e-9); assert.equal(c.rods, n);
    const plain = m.newCast(save({ lay: { D: 1 } }), T0, null, { auto }); near(base, plain.wait, 1e-9, w + n + auto);
  }
  assert.equal(m.skyAt({ sky: 'rain', observed_at: new Date(T0 - 7 * 3600e3).toISOString() }, T0), null, '6시간이 지난 관측은 모름');
});

test('장비: 낚싯대 T1→T5 제압 시간 20~30%, 같은 크기 릴 평균 대기 15~25% 단축, 높은 등급일수록 더', () => {
  const K = m.DB.gear, line = K.line.find(a => a.n === 'PE 2호');
  for (const g in m.GENRES) { const l = K.rod.filter(a => a.fit === g).sort((a, b) => a.tier - b.tier), reel = K.reel.find(a => a.size === (m.GENRES[g].reels || 's')[0]), t = l.map(a => m.pullEase(m.kitStats(a, reel, line, g))); const cut = 1 - t[4] / t[0]; assert.ok(cut >= .195 && cut <= .305, g + ' ' + cut); for (let i = 1; i < 5; i++) assert.ok(t[i] < t[i - 1]); assert.ok(t[3] - t[4] > t[0] - t[1], g); }
  for (const z of ['s', 'm', 'l']) { const w = K.reel.filter(a => a.size === z).sort((a, b) => a.tier - b.tier).map(a => m.waitMean(a, line, 'L')), cut = 1 - w[4] / w[0]; assert.ok(cut >= .145 && cut <= .255, z + cut); assert.ok(w[3] - w[4] > w[0] - w[1], z); }
});

test('미끼: 49종 모두 1개 가격이고 묶음 값이 남지 않음, 표의 가격과 같음', () => {
  const DB = gameData(), rows = readFileSync(new URL('./fixtures/bait-unit.csv', import.meta.url), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1).map(x => x.split(',')); assert.equal(DB.gear.bait.length, 49); assert.equal(rows.length, 49);
  for (const a of DB.gear.bait) { assert.ok(Number.isInteger(a.p) && a.p >= 1 && !('q' in a), a.n); assert.ok(rows.some(r => +r[0] === a.id && +r[1] === a.p), a.n); }
});

test('같은 씨앗이면 어디서 끊어도 결과가 같고, 투척마다 결과 하나와 미끼 하나', () => {
  for (const [pt, genre] of [['river0', 'D'], ['river0', 'W'], ['yh', 'W'], ['river0', 'U'], ['yh', 'F'], ['yh', 'L'], ['yh', 'G'], ['ow_gd', 'B'], ['ow_gd', 'T'], ['ow_gd', 'J']]) {
    const a = save({ pt, genre }), b = structuredClone(a), end = T0 + 40 * 6e4, wx = () => null, ea = m.runAuto(a, end, wx).events, eb = []; for (let t = T0; t < end;) { t = Math.min(end, t + 37e3); eb.push(...m.runAuto(b, t, wx, 7).events); for (let r; (r = m.runAuto(b, t, wx, 7)).events.length;) eb.push(...r.events); }
    assert.deepEqual(eb.map(e => [e.id, e.end, Math.round(e.at)]), ea.map(e => [e.id, e.end, Math.round(e.at)]), genre); assert.deepEqual([b.gold, b.bag, b.count, b.miss, b.inv, b.xp], [a.gold, a.bag, a.count, a.miss, a.inv, a.xp]);
    assert.equal(a.cast, ea.length + a.live.length); assert.equal(new Set(ea.map(e => e.id)).size, ea.length); assert.equal(1e6 - a.inv[a.sets[m.setKey(genre, m.waterOf(m.pointOf(pt)))].bait], a.cast); assert.equal(a.count + a.miss, ea.length); assert.equal(a.count, a.bag.length + a.away.release);
  }
});

test('멈춤: 쿨러 한 칸, 미끼 한 개, 마지막 투척은 끝까지 처리', () => {
  const c = m.gearOf('cool', 0).c, full = save({ bag: Array.from({ length: c - 1 }, (_, i) => ({ id: 0, w: 1, len: 30, price: 1, pt: 'river0', key: i })) }); m.runAuto(full, T0 + 864e5, () => null); assert.equal(full.bag.length, c); assert.equal(full.away.stop, 'cooler'); assert.equal(full.live.length, 0);
  const one = save(); one.inv[one.sets.D.bait] = 1; m.runAuto(one, T0 + 864e5, () => null); assert.equal(one.away.stop, 'bait'); assert.deepEqual([one.cast, one.away.bait, one.count + one.miss, one.live.length], [1, 1, 1, 0]); assert.equal(one.auto.t, T0 + 864e5, '멈춘 시간은 나중에 쓰지 못함');
  const later = structuredClone(one); later.inv[later.sets.D.bait] = 5; m.runAuto(later, T0 + 864e5 + 1000, () => null); assert.equal(later.cast, 2);
});

test('어름치처럼 방류하는 어종은 랜딩 뒤 방류하고 판매금이 없음', () => {
  const f = m.DB.fish.find(x => x.release), s = save(), c = m.newCast(s, T0, null); Object.assign(c, { blank: false, slip: false, fish: { id: f.i, w: 1, len: 30, price: 99, key: 1, pt: 'river0' } }); const r = m.settleCatch(s, c); assert.ok(r.release); assert.equal(s.bag.length, 0); assert.equal(s.dex[f.i].n, 1); assert.equal(m.settleCatch(s, c), null, '두 번 정산하지 않음');
});
