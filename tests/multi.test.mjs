// 수동 다대(2~3대), 자동 다대, 추가 구매, 진동 검수: node --test tests/multi.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { serve, launch, openGame } from './harness.mjs';

const root = fileURLToPath(new URL('../261216a', import.meta.url));
let site, browser;
before(async () => { site = await serve(root); browser = await launch(); });
after(async () => { await browser.close(); site.close(); });
async function game(opts, run) {
  const page = await openGame(browser, site.url, opts);
  try { await run(page); assert.deepEqual(page.problems, [], '브라우저 오류 없음'); } finally { await page.context().close(); }
}
// n대를 놓은 수동낚시. 저절로 도는 화면을 멈추고 게임 시계(step)를 직접 움직입니다. waits는 대마다의 입질 대기(초)
const rig = (p, n, waits = [], g = 'D') => p.evaluate(({ n, waits, g }) => {
  paused = true; stop(); S.genre = g; const id = S.sets[nowKey()].rod; S.qty = { [id]: n }; S.lay = { [g]: n }; S.mode = 'manual'; S.inv[rig('bait').id] = 100; updateControls(); paint();
  window.go = (sec, dt = .02) => { for (let i = 0, k = Math.round(sec / dt); i < k; i++) step(dt); };
  window.shape = () => lines.map(l => l.phase + (l.side < 0 ? '' : l.side));
  window.until = (i, ph, max = 60) => { for (let t = 0; t < max && lines[i].phase !== ph; t += .02) step(.02); return lines[i].phase; };
  go(.42); lines.forEach((l, i) => { l.c.wait = waits[i] ?? 999; l.c.fish = { ...l.c.fish, w: 1, big: false, semi: false }; });
}, { n, waits, g });
const press = (p, i) => p.evaluate(i => strikeLine(i), i);

test('서로 다른 대기와 동시에 온 입질: 대마다 따로 진행하고 한 대의 결과가 다른 대를 바꾸지 않음', () => game({}, async p => {
  await rig(p, 3, [2, 2, 5]);
  const r = await p.evaluate(() => { const ids = lines.map(l => l.c.id), used = 100 - stock(); go(1.22 + 2.04); const a = shape(); go(3); const b = shape(); const c3 = JSON.stringify(lines[2].c); strikeLine(0); go(.02); const c = shape(); go(.2); lines[0].f.ten = 99; lines[0].f.danger = 1.21; const at = [lines[1].at, lines[2].at]; go(.02); return { ids, used, a, b, c, d: shape(), kept: at[0] === lines[1].at && at[1] === lines[2].at && c3 === JSON.stringify(lines[2].c), miss: S.miss, fails: S.fails, live: S.live.length }; });
  assert.equal(new Set(r.ids).size, 3); assert.equal(r.used, 3); assert.deepEqual(r.a, ['bite', 'bite', 'wait']); assert.deepEqual(r.b, ['bite', 'bite', 'bite']); assert.deepEqual(r.c, ['fight0', 'bite', 'bite']);
  assert.deepEqual(r.d, ['lose', 'bite', 'bite']); assert.ok(r.kept); assert.deepEqual([r.miss, r.fails.snap, r.live], [1, 1, 2]);
}));

test('챔질 제한시간: 1대 4.2초, 2·3대 6.2초. 직전과 정각은 유효하고 직후는 놓침', () => game({}, async p => {
  for (const [n, limit] of [[2, 6.2], [3, 6.2]]) for (const [off, want] of [[-.01, 'fight0'], [0, 'fight0'], [.01, 'lose']]) {
    await rig(p, n, [1]); const got = await p.evaluate(([limit, off]) => { until(0, 'bite'); const l = lines[0]; clock = l.at + limit + off - .001; strikeLine(0); step(.001); return shape()[0]; }, [limit, off]);
    assert.equal(got, want, n + '대 ' + (limit + off) + '초');
  }
  for (const [off, want] of [[-.01, 'fight'], [0, 'fight'], [.01, 'lose']]) { const got = await p.evaluate(off => { S.lay = { D: 1 }; S.mode = 'manual'; hook({ w: 1 }); change('bite'); clock = enter + 4.2 + off - .001; step(.001); strike(); return phase; }, off); assert.equal(got, want, '1대 ' + (4.2 + off)); }
}));

test('3대 동시 입질: 1·3번이 겨루는 동안 2번은 6.2초 뒤 놓침, 다른 대는 그대로', () => game({}, async p => {
  await rig(p, 3, [1, 1, 1]); await p.evaluate(() => { until(0, 'bite'); strikeLine(0, 1); strikeLine(2, 2); go(.02); }); assert.deepEqual(await p.evaluate(() => shape()), ['fight0', 'bite', 'fight1']);
  assert.match(await p.locator('.mRod').nth(1).textContent(), /2번 양손 사용 중\d\.\d초/); assert.ok(await p.locator('.mRod').nth(1).isEnabled());
  const r = await p.evaluate(() => { const keep = l => { l.f.ten = 50; l.f.life = l.f.max; }; strikeLine(1); step(.02); const no = shape(); while (lineAge(lines[1]) < 6.18 && lines[1].phase === 'bite') { keep(lines[0]); keep(lines[2]); step(.02); } const before = shape(); for (let i = 0; i < 3; i++) { keep(lines[0]); keep(lines[2]); step(.02); } return { no, before, end: shape(), fails: S.fails, bag: S.bag.length }; });
  assert.deepEqual(r.no, ['fight0', 'bite', 'fight1']); assert.equal(r.before[1], 'bite'); assert.deepEqual(r.end, ['fight0', 'lose', 'fight1']); assert.deepEqual(r.fails, { late: 1 }); assert.equal(r.bag, 0);
}));

test('5초에 한 손이 비면 남은 1.2초 동안 2번을 챔질할 수 있음', () => game({}, async p => {
  await rig(p, 3, [1, 1, 1]); const r = await p.evaluate(() => {
    until(0, 'bite'); strikeLine(0, 1); strikeLine(2, 2); step(.02); const keep = l => { if (l.f) { l.f.ten = 50; l.f.life = l.f.max; } }; while (lineAge(lines[1]) < 5) { keep(lines[0]); keep(lines[2]); step(.02); }
    lines[0].f.life = 0; lines[0].f.ten = 50; step(.02); multiDraw(); const freed = shape(), text = document.querySelectorAll('.mRod')[1].textContent; while (lineAge(lines[1]) < 6.15) { keep(lines[2]); step(.02); } strikeLine(1); keep(lines[2]); step(.02); return { freed, text, end: shape() }; });
  assert.deepEqual(r.freed, ['haul', 'bite', 'fight1']); assert.match(r.text, /2번 챔질1\.[12]초/); assert.equal(r.end[1], 'fight0', '비어 있는 좌측을 씀'); assert.equal(r.end[2], 'fight1', '겨루는 대의 방향은 그대로');
}));

test('손 배정: 1+2, 1+3, 2+3, 2번 먼저, 같은 시각이면 낮은 번호, 2대는 고정', () => game({}, async p => {
  for (const [order, want] of [[[0, 1], ['fight0', 'fight1', 'bite']], [[0, 2], ['fight0', 'bite', 'fight1']], [[1, 2], ['bite', 'fight0', 'fight1']], [[2, 1], ['bite', 'fight0', 'fight1']], [[1, 0], ['fight1', 'fight0', 'bite']]]) {
    await rig(p, 3, [1, 1, 1]); assert.deepEqual(await p.evaluate(order => { until(0, 'bite'); order.forEach((i, n) => strikeLine(i, n)); step(.02); return shape(); }, order), want, order.join('+'));
  }
  await rig(p, 3, [1, 1, 1]); assert.deepEqual(await p.evaluate(() => { until(0, 'bite'); strikeLine(2, 5); strikeLine(1, 5); strikeLine(0, 5); step(.02); return shape(); }), ['fight0', 'fight1', 'bite'], '같은 시각');
  await rig(p, 2, [1, 1]); assert.deepEqual(await p.evaluate(() => { until(0, 'bite'); strikeLine(1, 1); step(.02); strikeLine(0, 2); step(.02); return shape(); }), ['fight0', 'fight1']);
}));

// 멀티터치 흉내: 손가락마다 다른 pointerId로 실제 좌표에 이벤트를 보냅니다.
const finger = (p, q, n, type, id) => p.evaluate(({ q, n, type, id }) => { const b = document.querySelectorAll(q)[n], r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent(type, { pointerId: id, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: id === 1, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); }, { q, n, type, id });
test('두 손가락: 한 손가락을 떼도 다른 손은 유지, 취소·화면 전환이면 풀림, 끝난 터치가 다음 대로 이어지지 않음', () => game({}, async p => {
  await rig(p, 2, [1, 1]); await p.evaluate(() => { paused = false; until(0, 'bite'); }); await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await finger(p, '.mRod', 0, 'pointerdown', 1); await finger(p, '.mRod', 1, 'pointerdown', 2); assert.deepEqual(await p.evaluate(() => { step(.02); return [shape(), lines.map(pressing)]; }), [['fight0', 'fight1'], [false, false]], '챔질한 손가락은 감기로 이어지지 않음');
  await finger(p, '.mRod', 0, 'pointerup', 1); await finger(p, '.mRod', 1, 'pointerup', 2); await finger(p, '.mRod', 0, 'pointerdown', 3); await finger(p, '.mRod', 1, 'pointerdown', 4); assert.deepEqual(await p.evaluate(() => lines.map(pressing)), [true, true]);
  const up = await p.evaluate(() => { const a = lines.map(l => l.f.ten); step(.1); return lines.map((l, i) => l.f.ten > a[i]); }); assert.deepEqual(up, [true, true]);
  await finger(p, '.mRod', 0, 'pointerup', 3); assert.deepEqual(await p.evaluate(() => lines.map(pressing)), [false, true]); await finger(p, '.mRod', 0, 'pointerup', 9); assert.deepEqual(await p.evaluate(() => lines.map(pressing)), [false, true], '모르는 손가락은 무시');
  await finger(p, '.mRod', 1, 'pointercancel', 4); assert.deepEqual(await p.evaluate(() => lines.map(pressing)), [false, false]);
  await finger(p, '.mRod', 0, 'pointerdown', 5); await finger(p, '.mRod', 1, 'pointerdown', 6); assert.deepEqual(await p.evaluate(() => { dispatchEvent(new Event('blur')); return lines.map(pressing); }), [false, false]);
  await finger(p, '.mRod', 0, 'pointerdown', 7); assert.deepEqual(await p.evaluate(() => { lines[0].f.life = 0; lines[0].f.ten = 50; step(.02); const l = lines[0]; lineTo(l, 'fight'); const r = [l.phase, pressing(l)]; lineTo(l, 'idle'); return r; }), ['fight', false], '이미 끝난 터치');
  assert.equal(await p.evaluate(() => S.live.length), 2);
}));

test('3대: 제압 버튼은 좌우 두 개, 빈 쪽은 비활성, 게이지에 대 번호와 체력', () => game({}, async p => {
  await rig(p, 3, [1, 1, 1]); await p.evaluate(() => { window.requestAnimationFrame = () => 0; paused = false; until(0, 'bite'); strikeLine(1, 1); step(.02); }); const hold = p.locator('.mHold');
  assert.deepEqual([await hold.nth(0).isEnabled(), await hold.nth(1).isEnabled()], [true, false]); assert.match(await hold.nth(0).textContent(), /2번 당기기/); assert.match(await hold.nth(1).textContent(), /우측 비어 있음/); assert.match(await p.locator('#mG0').textContent(), /2번 텐션체력 \d+%/); assert.ok(await p.locator('#mG1').isHidden());
  await finger(p, '.mHold', 0, 'pointerdown', 11); assert.deepEqual(await p.evaluate(() => lines.map(pressing)), [false, true, false]); await finger(p, '.mRod', 0, 'pointerdown', 12); await p.evaluate(() => step(.02)); assert.deepEqual(await p.evaluate(() => [shape(), lines.map(pressing)]), [['fight1', 'fight0', 'bite'], [false, true, false]], '1번은 왼쪽이 차서 오른쪽');
}));

test('자리와 미끼: 남은 만큼만 던지고 투척마다 한 칸을 비워 둠, 결과는 투척마다 한 번', () => game({}, async p => {
  await rig(p, 3); let r = await p.evaluate(() => { stop(); S.bag = Array.from({ length: cool().c - 2 }, (_, i) => ({ id: 0, w: 1, len: 30, price: 10, pt: 'river0', key: 900 + i })); go(.6); return [S.live.length, shape(), roomLeft(S)]; }); assert.deepEqual(r, [2, ['cast', 'cast', 'idle'], 0]);
  r = await p.evaluate(() => { stop(); S.bag = []; S.inv[rig('bait').id] = 1; go(.6); return [S.live.length, stock()]; }); assert.deepEqual(r, [1, 0]);
  r = await p.evaluate(() => { const l = lines[0], c = l.c, n = S.count; l.c.fish.w = 1; landCast(c); const again = landCast(c); return [S.count - n, again, settleFail(S, c, 'late'), S.live.length]; }); assert.deepEqual(r, [1, null, false, 0]);
}));

test('전환: 1대에서 수를 늘리거나 모드를 바꿔도 던져 둔 투척은 한 번만 정산', () => game({}, async p => {
  await rig(p, 3, [1, 3, 50]); const r = await p.evaluate(() => { until(0, 'bite'); strikeLine(0); go(.1); const ids = S.live.map(c => c.id), cast = S.cast; const lost = S.cast - S.count - S.miss - S.live.length; chooseMode(); const kept = S.live.map(c => c.id).join() === ids.join(); lines[2].c.wait = 4; go(40); return { kept, cast: S.cast - cast, done: S.count + S.miss, casts: S.cast - lost, live: S.live.length, phase, lines: lines.length }; });
  assert.ok(r.kept); assert.equal(r.lines, 0, '모두 끝나면 자동 한 묶음으로'); assert.equal(r.casts, r.done + r.live, '투척 = 결과 + 진행 중');
}));

test('자동 다대: 대가 여러 개여도 미끼 1개와 결과 하나, 대기는 1·0.9·0.8배', () => game({}, async p => {
  const r = await p.evaluate(() => { paused = true; S.genre = 'D'; const id = S.sets.D.rod, out = []; S.mode = 'auto'; for (const n of [1, 2, 3]) { S.qty = { [id]: n }; S.lay = { D: n }; stop(); S.inv[42] = 50; S.auto.seed = 'same'; S.auto.seq = 0; window.MULBIT_WEATHER = {}; cast(); out.push([S.live.length, 50 - S.inv[42], live.rods, live.wait, live.rod < n, live.fish.id]); } return out; });
  assert.deepEqual(r.map(x => x.slice(0, 3)), [[1, 1, 1], [1, 1, 2], [1, 1, 3]]); assert.ok(Math.abs(r[1][3] / r[0][3] - .9) < 1e-9); assert.ok(Math.abs(r[2][3] / r[0][3] - .8) < 1e-9); assert.ok(r.every(x => x[4])); assert.equal(new Set(r.map(x => x[5])).size, 1);
}));

const act = (p, name, val) => p.locator('[data-act="' + name + '"]' + (val == null ? '' : '[data-val="' + val + '"]') + ':visible').first().click();
test('추가 구매: 정가의 3배와 5배, 최대 수, 거치 수 선택, 잔액 부족과 바뀐 수량은 거절', () => game({}, async p => {
  await p.evaluate(() => { stop(); S.gold = 8500; S.genre = 'D'; show('shop', 'rod'); }); assert.match(await p.locator('.kItem[data-val="1010"]').textContent(), /보유 1\/3 · 2번째 3,000원/);
  await act(p, 'kPick', 1010); assert.ok(await p.locator('[data-act=kLay][data-val="D:2"]').isDisabled()); await act(p, 'kMoreRod'); await p.waitForFunction(() => rodQty(S, 1010) === 2); assert.equal(await p.evaluate(() => S.gold), 5500);
  await p.waitForTimeout(500); await act(p, 'kLay', 'D:2'); assert.equal(await p.evaluate(() => rodsNow()), 2); await act(p, 'kMoreRod'); await p.waitForFunction(() => rodQty(S, 1010) === 3); assert.equal(await p.evaluate(() => S.gold), 500); assert.equal(await p.locator('[data-act=kMoreRod]').count(), 0); assert.match(await p.locator('#kDrawer').textContent(), /보유 3\/3/);
  const why = await p.evaluate(() => { const s = structuredClone(S); s.gold = 1e6; return [buyRod(s, 1010, 4, 0), buyRod(s, 1030, 3, 5000), buyRod(s, 1030, 2, 1), buyRod(s, 1000, 2, 3000), buyRod({ ...s, gold: 2999 }, 1030, 2, 3000), buyRod(s, 1030, 2, 3000), s.gold]; });
  assert.match(why[0], /3대까지/); assert.match(why[1], /수량이 바뀌/); assert.match(why[2], /가격이 바뀌/); assert.match(why[3], /1대까지/); assert.match(why[4], /1원이 부족/); assert.equal(why[5], null); assert.equal(why[6], 997000);
  assert.deepEqual(await p.evaluate(() => { S.lay = { D: 3 }; S.sets.D.rod = S.sets.D.rod; return [laid(S, 'D'), laid(S, 'W'), laid(S, 'U')]; }), [3, 1, 1]);
}));

const VIBRATE = () => { window.__vib = []; window.__ok = true; navigator.vibrate = v => { window.__vib.push(v); return window.__ok; }; };
test('진동: 예전 켬·끔 이전, 단계별 입질 패턴, 0.15초 안은 한 번, 릴 진동이 입질을 끊지 않음, 자동에서는 없음', () => game({}, async p => {
  await p.evaluate(VIBRATE); assert.deepEqual(await p.evaluate(() => [true, false, undefined, 0, 1, 2, 3, 9].map(vib => { const s = { ...fresh(), vib }; tidySave(s); return s.vib; })), [2, 0, 2, 0, 1, 2, 3, 2]);
  const r = await p.evaluate(async () => { const out = {}, wait = ms => new Promise(f => setTimeout(f, ms)); paused = false; window.requestAnimationFrame = () => 0; for (const v of [0, 1, 2, 3]) { S.vib = v; biteAtMs = -1e9; __vib = []; buzzBite(); buzzBite(); out[v] = [...__vib]; } lastPulse = 0; S.mode = 'manual'; hook({ w: 1 }); change('bite'); strike(); setPressed(true); S.vib = 3; biteAtMs = -1e9; __vib = []; buzzBite(); reelPulse(); out.keep = __vib.length; await wait(240); __vib = []; reelPulse(); out.reel3 = __vib[0]; S.vib = 1; lastPulse = 0; __vib = []; reelPulse(); out.reel1 = __vib[0]; setPressed(false); __vib = []; reelPulse(); out.off = [...__vib]; return out; });
  assert.deepEqual([r[0], r[1], r[2], r[3]], [[], [35], [70], [[90, 45, 90]]]); assert.equal(r.keep, 1); assert.ok(r.reel3 > r.reel1 && r.reel1 > 0); assert.deepEqual(r.off, [0]);
  assert.deepEqual(await p.evaluate(() => { S.vib = 2; biteAtMs = -1e9; S.mode = 'auto'; hook({ w: 1 }); change('wait'); live.wait = biteAt = .01; __vib = []; step(.02); return [phase, __vib.filter(Boolean)]; }), ['bite', []]);
  await p.evaluate(() => { paused = false; show('settings'); }); assert.equal(await p.locator('[data-act=vib]').count(), 4); await act(p, 'vib', 3); assert.equal(await p.evaluate(() => JSON.stringify(__vib.at(-1))), '[90,45,90]'); await p.evaluate(() => { window.__ok = false; }); await act(p, 'vibTest'); assert.match(await p.locator('#notice').textContent(), /진동을 막고/); await act(p, 'vib', 0); assert.ok(await p.locator('[data-act=vibTest]').isDisabled());
}));
test('진동 미지원 기기: 설정과 테스트를 끄고 화면 안내', () => game({ mobile: false }, async p => {
  await p.evaluate(() => show('settings')); assert.ok(await p.locator('[data-act=vib]').first().isDisabled()); assert.ok(await p.locator('[data-act=vibTest]').isDisabled()); assert.match(await p.locator('.vibBox').textContent(), /이 기기에서는 화면으로 입질을 알려드려요/);
}));

test('화면: 네 가지 폭에서 2·3대 버튼과 게이지가 겹치거나 넘치지 않고 크기를 지킴', async () => {
  await Promise.all([[320, 568], [375, 667], [390, 844], [430, 932]].flatMap(([width, height]) => [[2, 'D'], [3, 'D'], [2, 'W']].map(([n, g]) => game({ width, height }, async p => {
    await rig(p, n, [1, 1, 1], g); const bad = await p.evaluate(n => { until(0, 'bite'); const out = [], check = name => { for (const b of document.querySelectorAll('#multi button:not([hidden]),.mGauge:not([hidden])')) { const r = b.getBoundingClientRect(); if (!r.width) continue; if (r.left < 0 || r.right > innerWidth || r.bottom > innerHeight + .5) out.push(name + ' 밖 ' + b.className); if (b.scrollWidth > b.clientWidth + 1) out.push(name + ' 넘침 ' + b.textContent); if (b.matches('.mHold,.mRod.fight') && r.height < 56 || b.matches('.mRod') && r.height < 44) out.push(name + ' 작음 ' + b.className + r.height); } }; multiDraw(); check('입질'); strikeLine(0, 1); strikeLine(n - 1, 2); step(.02); multiDraw(); check('파이팅'); const [a, b] = ['mG0', 'mG1'].map(i => $(i).getBoundingClientRect()); if (!(a.right < b.left)) out.push('게이지 겹침'); if ($('field').getBoundingClientRect().height < innerHeight * .4) out.push('풍경이 좁음'); return out; }, n);
    assert.deepEqual(bad, [], [width, n, g].join(' '));
  }))));
});
