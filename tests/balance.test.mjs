// 장비 능력치와 파이팅 밸런스 검수: node --test tests/balance.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { serve, launch, openGame } from './harness.mjs';

let site, browser;
before(async () => { site = await serve(fileURLToPath(new URL('../261216a', import.meta.url))); browser = await launch(); });
after(async () => { await browser.close(); site.close(); });
async function game(opts, run) {
  const page = await openGame(browser, site.url, opts);
  try { await run(page); assert.deepEqual(page.problems, [], '브라우저 오류 없음'); } finally { await page.context().close(); }
}
const near = (a, b, d = .005) => assert.ok(Math.abs(a - b) <= d, a + ' ≠ ' + b);

test('표준 예제: 67/100, 14 kg, 평균 5.28초, 줄만 27 kg로 바꾸면 18 kg', () => game({}, async p => {
  const r = await p.evaluate(() => { const rod = { ctl: 42, kg: 18 }, reel = { ctl: 25, wait: -12 }, line = { kg: 14, wait: 0 }; return [kitStats(rod, reel, line, 'U'), kitStats(rod, reel, { kg: 27, wait: 15 }, 'U'), kitStats({ ctl: 68, kg: 36 }, reel, line, 'D'), kitStats({ ctl: 90, kg: 18 }, reel, line, 'U')]; });
  assert.deepEqual([r[0].ctl, r[0].kg, r[0].neck], [67, 14, 'line']); near(r[0].avg, 5.28); near(r[0].lo, 4.224); near(r[0].hi, 6.336);
  assert.deepEqual([r[1].kg, r[1].neck], [18, 'rod']); assert.equal(r[2].ctl, 68, '대낚시는 릴 0점'); near(r[2].avg, 6); assert.equal(r[3].ctl, 100, '최대 100');
}));

test('입질 대기: 모든 채비에서 2~10초이고 평균은 잘린 구간까지 반영', () => game({}, async p => {
  const r = await p.evaluate(() => {
    let out = 0, off = 0; const mean = (a, b) => { let n = 0; for (let i = 0; i < 4000; i++) n += biteWait((i + .5) / 4000, a, b, 'U'); return n / 4000; };
    for (const reel of K.reel) for (const line of K.line) { const x = kitStats(K.rod[0], reel, line, 'U'); if (x.lo < 2 || x.hi > 10 || x.lo > x.avg || x.avg > x.hi) out++; if (Math.abs(x.avg - mean(reel, line)) > .002) off++; }
    for (const w of [-75, -60, 40, 60, 95]) { const a = { ctl: 0, wait: w }, b = { kg: 1, wait: 0 }; if (Math.abs(waitMean(a, b, 'U') - mean(a, b)) > .002) off++; }
    return { out, off };
  });
  assert.deepEqual(r, { out: 0, off: 0 });
}));

test('장비 표: 모든 낚싯대·줄·릴에 새 능력치가 있고 등급이 오르면 좋아지며 예전 수치는 남지 않음', () => game({}, async p => {
  const r = await p.evaluate(() => {
    const bad = []; for (const k of ['rod', 'reel', 'line']) for (const a of K[k]) { for (const f of ['cap', 'sec', 'pw', 'm', 'bite', 'ws', 'sizes']) if (f in a) bad.push(k + a.id + f); if (k !== 'line' && !(a.ctl > 0) || k !== 'reel' && !(a.kg > 0) || k !== 'rod' && !Number.isFinite(a.wait)) bad.push(k + a.id); }
    const up = l => l.every((a, i) => !i || a.ctl > l[i - 1].ctl && (a.kg == null || a.kg > l[i - 1].kg) && (a.wait == null || a.wait < l[i - 1].wait));
    for (const g in GENRES) if (!up(K.rod.filter(a => a.fit === g))) bad.push(g); for (const z in REEL_SIZE) if (!up(K.reel.filter(a => a.size === z))) bad.push(z);
    const line = n => { const a = K.line.find(a => a.n === n); return [a.kg, a.wait]; };
    return { bad, rods: new Set(Object.keys(GENRES).map(g => K.rod.filter(a => a.fit === g).map(a => [a.ctl, a.kg]).join())).size, U: K.rod.filter(a => a.fit === 'U').map(a => [a.ctl, a.kg].join('/')).join(' '), m: K.reel.filter(a => a.size === 'm').map(a => [a.ctl, a.wait].join('/')).join(' '), lines: ['PE 0.6호', 'PE 2호', 'PE 5호', '카본 2호', '나일론 2호'].map(line),
      top: Object.keys(GENRES).filter(g => !noReel(g)).map(g => K.rod.filter(a => a.fit === g)[2].ctl + Math.min(...K.reel.filter(a => a.tier === 2 && reelFits(a, g)).map(a => a.ctl))), pole: K.rod.filter(a => a.fit === 'D')[2].ctl };
  });
  assert.deepEqual(r.bad, []); assert.equal(r.rods, 9, '장르마다 다른 값'); assert.equal(r.U, '10/3 17/5 25/8 34/12 42/18'); assert.equal(r.m, '10/0 15/-3 20/-7 25/-12 30/-19');
  assert.deepEqual(r.lines, [[5, -20], [14, 0], [27, 15], [4, -26], [3, -18]]); assert.ok(r.pole >= Math.min(...r.top) && r.pole <= Math.max(...r.top) + 10, '대낚시 제어력은 릴을 더한 일반 채비와 비슷');
}));

test('호환표: 구매·장착·기본 지급이 같은 표를 쓰고 새 계정은 모든 장르로 시작', () => game({}, async p => {
  const r = await p.evaluate(() => { const s = fresh(); return { fit: Object.fromEntries(Object.keys(GENRES).map(g => [g, [...new Set(K.reel.filter(a => reelFits(a, g)).map(a => a.size))].join('')])), start: Object.keys(s.sets).filter(k => { const keep = S; S = s; const ok = !genreLack(k).length; S = keep; return ok; }).length, keys: genreKeys().length, own: s.own.reel }; });
  assert.deepEqual(r.fit, { D: '', U: 'sm', F: 'sm', W: 'ml', L: 'sml', B: 'ml', T: 'ml', G: 'sm', J: 'l' }); assert.equal(r.start, r.keys); assert.deepEqual(r.own, [2100, 2110, 2120]);
}));

test('자동 성공률: 권장 이내는 항상 성공, 무거울수록 낮고 제어력이 높을수록 높음(0.5~2배 역전 없음)', () => game({}, async p => {
  const r = await p.evaluate(() => {
    const at = [.5, 1, 1.2, 1.5, 2], ctl = [0, 20, 40, 60, 80, 100], bad = [], t = ctl.map(c => at.map(x => autoChance(14 * x, { kg: 14, ctl: c }))), time = ctl.map(c => at.map(x => autoTime(14 * x, { kg: 14, ctl: c }))), man = ctl.map(c => at.map(x => manualFight(14 * x, { kg: 14, ctl: c })));
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
      if (j < 2 && t[i][j] !== 1) bad.push('이내 실패'); if (j > 1 && !(t[i][j] < t[i][j - 1])) bad.push('무게 역전'); if (i && j > 1 && !(t[i][j] > t[i - 1][j])) bad.push('제어 역전');
      if (i && time[i][j] > time[i - 1][j] || j && time[i][j] < time[i][j - 1]) bad.push('시간 역전');
      if (i && !(man[i][j].half > man[i - 1][j].half && man[i][j].sec < man[i - 1][j].sec) || j && !(man[i][j].half < man[i][j - 1].half && man[i][j].sec > man[i][j - 1].sec)) bad.push('수동 역전 ' + i + j);
    }
    BALANCE.auto.fail = false; const off = autoChance(999, { kg: 1, ctl: 0 }); BALANCE.auto.fail = true;
    return { bad, off, mid: [0, 25, 50, 75, 100].map(ctl => autoTime(1, { kg: 5, ctl })), floor: autoChance(9999, { kg: 1, ctl: 0 }) };
  });
  assert.deepEqual(r.bad, []); assert.equal(r.off, 1, '설정으로 끌 수 있음'); assert.equal(r.mid[0], 6.25); r.mid.slice(1, 4).reduce((was, x, i) => { const cut = r.mid[i] - x; assert.ok(cut > was, '높은 제어력일수록 더 많이 빨라짐'); return cut; }, 0); assert.equal(r.mid[4], 2.5, '최소 시간'); assert.equal(r.floor, .2);
}));

// 정해진 무게의 물고기로 자동 파이팅 한 번. rnd는 성공 판정에 들어갈 난수
const autoRun = (p, w, rnd, big = false) => p.evaluate(({ w, rnd, big }) => {
  paused = true; S.mode = 'auto'; S.genre = 'U'; stop(); step(.5); hook({ w, big, semi: false }, rnd); let calls = 0; const keep = Math.random, was = [S.count, S.miss, S.bag.length, S.inv[rig('bait').id], S.log.length];
  change('bite'); Math.random = () => (calls++, rnd); const seen = [], life = []; for (let i = 0; i < 900 && phase !== 'caught' && phase !== 'lose'; i++) { step(1 / 42); if (seen.at(-1) !== phase) seen.push(phase); if (autoFight) life.push([autoFight.life, autoFight.dur, clock - enter]); }
  const text = [catchResult, $('hint').textContent]; Math.random = keep; const end = [S.count, S.miss, S.bag.length, S.inv[rig('bait').id], S.log.length]; for (let i = 0; i < 40; i++) step(1 / 42);
  return { seen, calls, life, text, diff: end.map((x, i) => x - was[i]), after: [S.count, S.miss].map((x, i) => x - end[i]) };
}, { w, rnd, big });
test('자동 파이팅: 보통 물고기도 무게를 넘으면 겨루고, 결과·보상·미끼는 한 번만 처리', () => game({}, async p => {
  const light = await autoRun(p, 1, .99); assert.deepEqual(light.seen, ['bite', 'haul', 'caught']); assert.equal(light.calls, 0, '이내에서는 난수를 쓰지 않음'); assert.deepEqual(light.diff, [1, 0, 1, 0, 1]);
  const big = await autoRun(p, 2.5, .99, true); assert.deepEqual(big.seen, ['bite', 'fight', 'haul', 'caught']); assert.equal(big.calls, 0); assert.deepEqual(big.diff, [1, 0, 1, 0, 1]);
  const lose = await autoRun(p, 9, .999); assert.deepEqual(lose.seen, ['bite', 'fight', 'lose']); assert.equal(lose.calls, 0, '던질 때 정한 난수만 씀'); assert.deepEqual(lose.diff, [0, 1, 0, 0, 0]); assert.deepEqual(lose.after, [0, 0]); assert.match(lose.text[0], /권장 3 kg보다 무거운 9 kg/); assert.ok(lose.life.at(-1)[0] > .25, '놓칠 때 체력이 남아 있음');
  const win = await autoRun(p, 9, .001); assert.deepEqual(win.seen, ['bite', 'fight', 'haul', 'caught']); assert.equal(win.calls, 0); assert.deepEqual(win.diff, [1, 0, 1, 0, 1]); assert.ok(win.life.at(-1)[0] < .02);
  const { dur } = await p.evaluate(() => ({ dur: autoTime(9, kitNow()) })); assert.equal(win.life[0][1], dur); assert.ok(Math.abs(win.life.at(-1)[2] - dur) < .05, '게이지가 실제 지속시간으로 끝남');
}));

test('수동에서 자동으로 바꾸면 무거운 물고기는 남은 체력으로 이어서 겨룸', () => game({}, async p => {
  const r = await p.evaluate(() => { const run = (w, left) => { paused = true; S.genre = 'U'; S.mode = 'manual'; stop(); step(.5); hook({ w, big: false, semi: false }, .9); change('bite'); strike(); fightData.life = fightData.max * left; chooseMode(); return [phase, S.mode, autoFight && { win: autoFight.win, left: autoFight.life }]; }; return [run(1, .9), run(9, 1), run(9, .05)]; });
  assert.deepEqual(r[0], ['haul', 'auto', null]); assert.equal(r[1][0], 'fight'); assert.equal(r[1][2].win, false); assert.ok(Math.abs(r[2][2].left - .05) < 1e-9); assert.equal(r[2][2].win, true, '거의 다 뺐으면 성공에 가까움');
}));

test('수동: 권장 중량의 2배도 조작으로 잡을 수 있고 제어력이 높으면 더 빠름', () => game({}, async p => {
  const r = await p.evaluate(() => {
    paused = true; S.genre = 'U'; S.mode = 'manual'; S.inv[rig('bait').id] = 500;
    const play = (rod, reel, line, x, seed) => { S.own.rod.push(rod); S.own.reel.push(reel); S.own.line.push(line); Object.assign(S.sets.U, { rod, reel, line }); stop(); step(.5); hook({ w: kitNow().kg * x }); change('bite'); strike(); fightData.seed = seed; let t = 0; while (phase === 'fight' && t < 200) { reeling = fightData.ten < 50; step(1 / 42); t += 1 / 42; } const ok = phase === 'haul'; stop(); return ok ? t : 999; };
    const mean = (...a) => [0, 1, 2, 3, 4, 5].reduce((n, s) => n + play(...a, s), 0) / 6; return [.5, 1, 1.5, 2].map(x => [mean(1000, 2100, 0, x), mean(1004, 2114, 7, x) / (kitNow().kg / 3) ** .44]);
  });
  assert.ok(r.flat().every(t => t < 120), JSON.stringify(r)); for (let i = 1; i < 4; i++) assert.ok(r[i][0] > r[i - 1][0], '무거울수록 오래 걸림 ' + JSON.stringify(r)); assert.ok(r.every(([low, high]) => high < low), JSON.stringify(r));
}));

test('비교창: 줄을 바꿔도 낚싯대가 한계면 동일로 설명하고 추천하지 않음', () => game({}, async p => {
  const r = await p.evaluate(() => { S.genre = 'U'; S.gold = 1e6; const v = kAt('U'), a = get('line', 9), w = get('line', 0), x = kStats('line', a, v), y = kStats('line', w, v); return { note: kChange(y[2], x[2]), rank: kRank('line', a, v, w), hint: kHint('line', a, v, w), words: [waitWord(-12), waitWord(5), waitWord(0)], fact: kFacts('line', a, v) }; });
  assert.match(r.note, /낚싯대 한계로 동일/); assert.ok(r.rank >= 3); assert.match(r.hint, /느림.*중량 동일/); assert.deepEqual(r.words, ['입질 12% 단축', '대기 5% 증가', '대기 변화 없음']); assert.match(r.fact, /낚싯대가 한계.*도전할 수 있어요.*100 lb/); assert.doesNotMatch(r.fact, /최대 포획/);
}));
