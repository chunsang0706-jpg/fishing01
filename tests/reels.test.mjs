// 릴 30종 → 15종 전환 검수: node --test tests/reels.test.mjs   모의 저장본만 쓰고 실제 계정에는 접속하지 않습니다.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve, launch, openGame, SAVE_KEY } from './harness.mjs';

let site, browser;
before(async () => { site = await serve(fileURLToPath(new URL('../261216a', import.meta.url))); browser = await launch(); });
after(async () => { await browser.close(); site.close(); });
async function game(opts, run) {
  const page = await openGame(browser, site.url, opts);
  try { return await run(page); } finally { assert.deepEqual(page.problems, [], '브라우저 오류 없음'); await page.context().close(); }
}
const FREE = [2000, 2010, 2020, 2030, 2040, 2050];
// 전환 전 버전이 남긴 저장본: 무상 T1 6종 + more, 돈 100,000원
const oldSave = (more = [], sets = {}, fav = []) => game({}, p => p.evaluate(({ FREE, more, sets, fav }) => {
  const s = fresh(); delete s.reel3; Object.assign(s, { nick: '테스트', gold: 100000, snd2: 1, fav, pt: 'river0' }); s.own.reel = [...FREE, ...more];
  const first = { U: 2000, F: 2000, W: 2010, L: 2000, B: 2030, T: 2030, G: 2000, J: 2040, D: 2000 }; for (const k in s.sets) s.sets[k].reel = sets[k] ?? first[k[0]]; return s;
}, { FREE, more, sets, fav }));
const look = p => p.evaluate(() => ({ gold: S.gold, own: S.own.reel.slice().sort((a, b) => a - b), sets: Object.fromEntries(Object.entries(S.sets).map(([k, t]) => [k, t.reel])), fav: S.fav, led: S.reel3, notice: S.refund ?? S.reelNews ?? null }));
const ALL = [...Array(6)].flatMap((_, k) => [1, 2, 3, 4].map(t => 2000 + k * 10 + t));

test('변환표: 과거 CSV 30종과 정가·장르가 맞고, 새 ID와 겹치지 않으며 쓰던 낚시법이 사라지지 않음', () => game({}, async p => {
  const csv = readFileSync(new URL('./fixtures/mulbit-items.csv', import.meta.url), 'utf8').trim().split(/\r?\n/).slice(1).map(l => l.split(',')).filter(r => r[1] === '릴');
  const r = await p.evaluate(() => OLD_REELS.map(a => ({ ...a, now: get('reel', a.to), clash: !!get('reel', a.id) })));
  assert.equal(csv.length, 30); assert.deepEqual(r.map(a => [String(a.id), a.n, a.fit]), csv.map(c => [c[2], c[3], c[5]]));
  for (const a of r) { assert.ok(!a.clash, '새 목록에 예전 ID 없음'); assert.equal(a.now.tier, a.tier, a.n + ' 같은 등급'); for (const g of a.fit) assert.ok(a.now.fit.includes(g), a.n + ' ' + g); }
}));

test('30종 각각: 소유·장착·즐겨찾기가 새 모델로 바뀌고 하나만 샀으면 환급 없음', () => game({}, async p => {
  const base = await oldSave(), r = await p.evaluate(base => OLD_REELS.map(a => {
    const s = structuredClone(base); if (a.tier) s.own.reel.push(a.id); for (const k in s.sets) if (a.fit.includes(k[0])) s.sets[k].reel = a.id; s.fav = ['reel-' + a.id, 'rod-1000']; const v = fixSave(s);
    return { n: a.n, gold: v.gold, valid: valid(v), own: v.own.reel.includes(a.to), worn: Object.keys(v.sets).filter(k => a.fit.includes(k[0])).every(k => v.sets[k].reel === a.to), fav: v.fav.join() === 'reel-' + a.to + ',rod-1000', none: v.own.reel.every(id => get('reel', id)) };
  }), base);
  assert.equal(r.length, 30); for (const x of r) assert.deepEqual({ ...x, n: 0 }, { n: 0, gold: 100000, valid: true, own: true, worn: true, fav: true, none: true }, x.n);
}));

test('환급: 무상 T1은 제외하고, 겹친 유상 모델은 가장 싼 1개를 남긴 나머지 정가', () => game({}, async p => {
  const r = await p.evaluate(all => ({ free: reelRefund([2000, 2010, 2020, 2030, 2040, 2050]), one: reelRefund([2003]), two: reelRefund([2003, 2023]), three: reelRefund([2014, 2044, 2054]), all: reelRefund(all) }), ALL);
  assert.deepEqual(r.free, { gold: 0, back: [] }); assert.equal(r.one.gold, 0); assert.deepEqual(r.two, { gold: 24000, back: [2023] }); assert.deepEqual(r.three, { gold: 650000, back: [2044, 2054] });
  // 소형 3,600+9,600+24,000+60,000, 대형 (15,000+24,000)+(40,000+64,000)+(100,000+160,000)+(250,000+400,000)
  assert.equal(r.all.gold, 97200 + 1053000); assert.equal(r.all.back.length, 12);
}));

test('전체 보유: 15종이 모두 남고 새로고침해도 환급은 한 번뿐', async () => {
  const save = await oldSave(ALL, { Wr: 2014, Wo: 2014, J: 2054, L: 2044, U: 2023, B: 2033 }, ['reel-2003', 'reel-2023', 'line-0']);
  await game({ save }, async p => {
    const a = await look(p); assert.equal(a.gold, 1250200); assert.equal(a.own.length, 15); assert.deepEqual([a.sets.Wr, a.sets.Wo, a.sets.J, a.sets.L, a.sets.U, a.sets.B], [2124, 2124, 2124, 2124, 2103, 2113]); assert.deepEqual(a.fav, ['reel-2103', 'line-0']); assert.equal(a.led.refund, 1150200); assert.equal(a.notice, null);
    await p.waitForFunction(() => /같은 등급의 새 릴.*1,150,200원/.test(document.getElementById('notice').textContent));
    for (let i = 0; i < 2; i++) { await p.evaluate(() => { stop(); save(); }); await p.reload(); await p.waitForFunction(() => document.getElementById('gold').textContent); const b = await look(p); assert.equal(b.gold, a.gold); assert.deepEqual(b.own, a.own); assert.deepEqual(b.sets, a.sets); }
  });
});

test('클라우드 저장본: 불러오면 바뀐 상태로 올라가고, 바뀐 저장본을 다시 불러도 그대로', async () => {
  const save = await oldSave([2003, 2023], { U: 2003 });
  const sent = await game({ cloud: { data: save, updated_at: new Date().toISOString(), played: 1 } }, async p => { await p.waitForFunction(() => S.gold === 124000); await p.evaluate(() => mulbitUpload()); return p.evaluate(() => __upserts.at(-1).data); });
  assert.equal(sent.gold, 124000); assert.ok(sent.own.reel.includes(2103)); assert.equal(sent.reel3.refund, 24000);
  await game({ cloud: { data: sent, updated_at: new Date().toISOString(), played: 1 } }, async p => { await p.waitForFunction(() => S.gold === 124000); const a = await look(p); assert.equal(a.sets.U, 2103); assert.equal(a.led.refund, 24000); });
});

test('다른 기기의 예전 저장본: 어느 쪽이 이겨도 그 저장본 기준으로 한 번만 환급', async () => {
  const old = await oldSave([2003, 2023]), done = await game({}, p => p.evaluate(s => fixSave(s), old));
  const later = new Date(Date.now() + 5000).toISOString(), early = new Date(Date.now() - 9e6).toISOString();
  await game({ save: old, savedAt: Date.now() - 9e6, cloud: { data: done, updated_at: later, played: 1 } }, async p => { await p.waitForFunction(() => S.reel3?.refund === 24000); assert.equal((await look(p)).gold, 124000); });
  await game({ save: done, savedAt: Date.now() - 9e6, cloud: { data: old, updated_at: later, played: 1 } }, async p => { await p.waitForTimeout(300); assert.equal((await look(p)).gold, 124000); });
  await game({ save: old, savedAt: Date.now(), cloud: { data: done, updated_at: early, played: 1 } }, async p => { await p.waitForTimeout(300); assert.equal((await look(p)).gold, 124000); });
});

test('예전 화면이 바뀐 저장본을 덮어써도 새 릴을 되살리고, 그 사이 산 예전 릴도 값을 잃지 않음', () => game({}, async p => {
  const old = await oldSave([2003, 2023, 2054], { U: 2023, J: 2054 }), r = await p.evaluate(({ old, FREE }) => {
    const done = fixSave(old); // 전환 완료
    done.own.reel.push(2112); reelNote(done); // 전환 뒤 구매
    const back = structuredClone(done); back.own.reel = [...FREE]; for (const k in back.sets) back.sets[k].reel = k === 'J' ? 2040 : 2000; // 예전 버전이 모르는 ID를 지운 모습
    const heal = fixSave(structuredClone(back)); back.own.reel.push(2003, 2031); back.gold -= 25400; const more = fixSave(back);
    return { gold: done.gold, heal: { gold: heal.gold, own: heal.own.reel, U: heal.sets.U.reel, J: heal.sets.J.reel }, more: { gold: more.gold, own: more.own.reel, twice: fixSave(structuredClone(more)).gold } };
  }, { old, FREE });
  assert.equal(r.heal.gold, r.gold); for (const id of [2103, 2124, 2112]) assert.ok(r.heal.own.includes(id), id); assert.deepEqual([r.heal.U, r.heal.J], [2103, 2124]);
  assert.equal(r.more.gold, r.gold - 25400 + 20000, '이미 가진 모델은 환급'); assert.ok(r.more.own.includes(2111), '없던 모델은 새 모델로'); assert.equal(r.more.twice, r.more.gold);
}));

test('오류가 나도 저장본이 반쯤 바뀌지 않음', () => game({}, async p => {
  const old = await oldSave([2003, 2023]); const r = await p.evaluate(old => { const s = structuredClone(old); s.fav = [null]; const bad = structuredClone(old); Object.defineProperty(bad, 'fav', { get() { throw Error('x'); } }); let threw = 0; try { swapReels(bad); } catch { threw = 1; } return { threw, gold: bad.gold, own: bad.own.reel.join(), led: bad.reel3 ?? null, none: swapReels({}) }; }, old);
  assert.deepEqual(r, { threw: 1, gold: 100000, own: old.own.reel.join(), led: null, none: 0 });
}));

test('복원: 전환 전의 릴·장착·돈으로 되돌아가고 다시 바꿔도 결과가 같음', () => game({}, async p => {
  const old = await oldSave([2003, 2023, 2054], { U: 2023, J: 2054 }, ['reel-2023', 'line-0']), r = await p.evaluate(old => {
    const pick = v => ({ gold: v.gold, own: v.own.reel.slice().sort(), sets: Object.values(v.sets).map(t => t.reel), fav: v.fav.slice().sort(), led: v.reel3 ?? null }), before = pick(old), done = fixSave(structuredClone(old)), undo = undoReels(done), again = fixSave(structuredClone(undo));
    const plus = structuredClone(done); plus.own.reel.push(2114); return { before, undo: pick(undo), same: again.gold === done.gold && again.own.reel.length === done.own.reel.length, sold: undoReels(plus).gold - undo.gold };
  }, old);
  assert.deepEqual(r.undo, r.before); assert.ok(r.same); assert.equal(r.sold, 90000, '전환 뒤 산 릴은 정가로 돌려줌');
}));

test('백업 불러오기도 같은 변환을 거치고 새 계정에는 안내가 없음', () => game({}, async p => {
  const old = await oldSave([2003, 2023]); assert.equal(await p.evaluate(() => S.reel3.refund), 0); assert.equal(await p.evaluate(() => /릴/.test(document.getElementById('notice').textContent)), false);
  await p.evaluate(async old => { show('settings'); const f = new File([JSON.stringify({ format: 'mulbit-1', sum: hash(JSON.stringify(old)), player: old })], 'a.json'), d = new DataTransfer(); d.items.add(f); const i = document.getElementById('restore'); i.files = d.files; i.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 300)); document.querySelector('[data-act=replace]').click(); }, old);
  const a = await look(p); assert.equal(a.gold, 124000); assert.ok(a.own.includes(2103)); assert.match(await p.locator('#notice').textContent(), /24,000원/);
}));
