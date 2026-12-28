// 챔피언쉽·랭킹·생생조과통 검수: node --test tests/live.test.mjs (서버 응답은 모의값)
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serve, launch, openGame } from './harness.mjs';

const root = fileURLToPath(new URL('../261216a', import.meta.url));
let site, browser;
before(async () => { site = await serve(root); browser = await launch(); });
after(async () => { await browser.close(); site.close(); });
const none = { prize: 0, top: [], last: null };
const RPC = {
  championship_board: { rate: .0001, ends_at: new Date(Date.now() + 2 * 864e5 + 5 * 36e5 - 1000).toISOString(), regions: {
    E: { prize: 2.3051, top: [{ nick: '바다왕', fish: 32, w: 12.41, len: 98.2, me: false }, { nick: '테스트', fish: 39, w: 6.2, len: 80, me: true }, { nick: '파도', fish: 8, w: 3.105, len: 61, me: false }], last: { nick: '산들', fish: 30, w: 21.3, amount: 5 } },
    W: { prize: 1234.4, top: [{ nick: '<b>x', fish: 0, w: .82, len: 36, me: false }], last: null }, S: none, J: none, I: none } },
  level_ranking: { me: { pos: 73, nick: '테스트', gender: 'f', lv: 3, xp: 20 }, top: [{ pos: 1, nick: '바다왕', gender: 'm', lv: 17, xp: 220, me: false }, { pos: 2, nick: '산들', gender: 'f', lv: 17, xp: 100, me: false }, { pos: 3, nick: '파도', gender: 'm', lv: 9, xp: 400, me: false }, { pos: 4, nick: '모아', gender: 'f', lv: 9, xp: 12, me: false }] },
  big_catch_feed: Array.from({ length: 10 }, (_, i) => ({ id: 20 - i, nick: '낚시' + i, pt: ['dd', 'yh', 'gn', 'river0'][i % 4], sea: ['J', 'W', 'E', 'I'][i % 4], fish: [32, 8, 39, 301][i % 4], w: 9.5 + i, len: 88.2 + i, at: new Date().toISOString() })),
  my_championship_prizes: [],
};
async function game(opts, run) {
  const page = await openGame(browser, site.url, { rpc: RPC, ...opts });
  try { await run(page); assert.deepEqual(page.problems, [], '브라우저 오류 없음'); } finally { await page.context().close(); }
}
const text = (p, q) => p.locator(q).innerText();
const setWeather = p => p.evaluate(() => {
  const at = new Date().toISOString(), sky = { E: 'clear', W: 'rain', S: 'cloud', J: 'cloud', I: 'snow' };
  window.MULBIT_WEATHER = Object.fromEntries(DB.points.map((q, i) => [q.id, { point_id: q.id, sky: q.sea === 'J' && i % 5 === 0 ? 'rain' : sky[q.sea], wind: 4, wave: q.sea === 'I' ? 0 : 1.2, sst: q.sea === 'I' ? null : 13.4, observed_at: at }]));
  window.dispatchEvent(new Event('mulbit:weather'));
});

test('버튼: 메인과 수동낚시 화면 오른쪽에 챔피언쉽, 랭킹, 생생조과통 순서, 수동 파이팅 중에는 숨김', () => game({}, async p => {
  const boxes = () => p.locator('#liveBtns button').evaluateAll(a => a.map(b => { const r = b.getBoundingClientRect(); return [b.dataset.act, r.top, r.right, innerWidth, r.width, r.height]; }));
  for (const manual of [false, true]) {
    if (manual) await p.click('#mode');
    const b = await boxes(); assert.deepEqual(b.map(x => x[0]), ['champ', 'rank', 'tv']); assert.ok(b[0][1] < b[1][1] && b[1][1] < b[2][1]);
    for (const x of b) assert.ok(x[2] > x[3] - 20 && x[4] >= 44 && x[5] >= 44);
  }
  await p.evaluate(() => { catchObj = roll(); phase = 'bite'; strike(); }); assert.equal(await p.locator('#liveBtns').isVisible(), false);
}));
test('챔피언쉽: 5개 지역의 상금과 상위 3명, 어종과 kg, 지난주 우승자, 자동 갱신', () => game({}, async p => {
  await p.click('#liveBtns [data-act=champ]'); await p.waitForSelector('.lvCard');
  assert.deepEqual(await p.locator('.lvCard').evaluateAll(a => a.map(x => x.dataset.sea)), ['E', 'W', 'S', 'J', 'I']);
  const e = await text(p, '.lvCard[data-sea=E]'); assert.match(e, /동해[\s\S]*2\.31원[\s\S]*바다왕\s*방어[\s\S]*12\.41 kg[\s\S]*테스트 \(나\)\s*대구[\s\S]*6\.2 kg[\s\S]*파도\s*광어[\s\S]*지난주 우승 산들 · 부시리 21\.3 kg · 5원/);
  assert.match(await text(p, '.lvCard[data-sea=W]'), /1,234원[\s\S]*<b>x\s*우럭[\s\S]*820 g/);
  assert.equal(await p.locator('.lvCard .none').count(), 2 + 3); assert.match(await text(p, '#sheetBody'), /2일 5시간[\s\S]*0\.01%/);
  await p.evaluate(() => { __rpc.championship_board.regions.S.top = [{ nick: '새사람', fish: 8, w: 5, len: 70, me: false }]; });
  await p.waitForFunction(() => /새사람/.test(document.querySelector('.lvCard[data-sea=S]').textContent), null, { timeout: 7000 });
  await p.click('#sheet [data-act=close]'); const n = await p.evaluate(() => __calls.length); await p.waitForTimeout(5600); assert.equal(await p.evaluate(() => __calls.length), n, '닫으면 조회를 멈춤');
}));
test('상금: 접속하면 한 번만 들어오고, 같은 번호는 다시 들어오지 않음', () => game({ rpc: { ...RPC, my_championship_prizes: [{ id: 4, week: '2026-12-21', sea: 'E', fish: 32, w: 9, amount: 7 }, { id: 9, week: '2026-12-21', sea: 'I', fish: 301, w: 9, amount: 5 }] } }, async p => {
  await p.waitForFunction(() => S.prizeId === 9); assert.equal(await p.evaluate(() => S.gold), 5012); assert.match(await text(p, '#notice'), /동해·민물 챔피언쉽 우승! 상금 \+12원/);
  await p.evaluate(() => claimPrizes()); assert.equal(await p.evaluate(() => S.gold), 5012);
  const saved = await p.evaluate(k => JSON.parse(localStorage.getItem(k)), 'mulbit.ko.version1:test-user'); assert.equal(saved.prizeId, 9); assert.equal(saved.gold, 5012);
  await p.reload(); await p.waitForFunction(() => prizeReady); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => S.gold), 5012);
}));
test('랭킹: 서버가 준 순서대로 레벨과 경험치, 50위 밖이어도 내 순위', () => game({}, async p => {
  await p.click('#liveBtns [data-act=rank]'); await p.waitForSelector('.lvList');
  assert.match(await text(p, '.lvList.mine'), /73\s*테스트 \(나\)\s*Lv\.3\s*20 XP/); assert.match(await text(p, '.lvList:not(.mine)'), /1\s*바다왕\s*Lv\.17\s*220 XP\s*2\s*산들\s*Lv\.17\s*100 XP\s*3\s*파도\s*Lv\.9\s*400 XP\s*4\s*모아/);
}));
test('생생조과통: 5개 지역 날씨와 대물 10개 자막, 새 대물이 오면 가장 오래된 것이 빠짐', () => game({}, async p => {
  await setWeather(p); await p.click('#liveBtns [data-act=tv]'); await p.waitForSelector('.tick[data-id]');
  assert.match(await text(p, '.tvW[data-sea=W]'), /서해[\s\S]*비[\s\S]*수온 13° · 바람 4m\/s[\s\S]*파고 1\.2m/); assert.match(await text(p, '.tvW[data-sea=J]'), /제주 일부 비\s*[\s\S]*흐림/); assert.doesNotMatch(await text(p, '.tvW[data-sea=I]'), /파고/);
  const ids = () => p.locator('#ticker .run>div:first-child .tick').evaluateAll(a => a.map(x => +x.dataset.id));
  assert.deepEqual(await ids(), [20, 19, 18, 17, 16, 15, 14, 13, 12, 11]); assert.match(await text(p, '.tick >> nth=0'), /제주 도두항.*방어 88\.2cm 9\.5 kg.*낚시0 님/);
  const x = () => p.evaluate(() => document.querySelector('.run').getBoundingClientRect().left), a = await x(); await p.waitForTimeout(300); assert.ok(await x() < a, '자막이 왼쪽으로 지나감');
  await p.evaluate(() => { const l = __rpc.big_catch_feed; l.unshift({ ...l[0], id: 21, nick: '신기록' }); l.pop(); }); await p.waitForFunction(() => tickerNext != null, null, { timeout: 7000 });
  await p.evaluate(() => document.querySelector('.run').dispatchEvent(new Event('animationiteration'))); assert.deepEqual(await ids(), [21, 20, 19, 18, 17, 16, 15, 14, 13, 12]);
}));
test('서버 응답이 없거나 날씨가 없어도 오류 없이 안내', () => game({ rpc: {} }, async p => {
  for (const [k, re] of [['champ', /불러오지 못했어요/], ['rank', /불러오지 못했어요/], ['tv', /정보 없음[\s\S]*불러오지 못했어요/]]) {
    await p.click('#liveBtns [data-act=' + k + ']'); await p.waitForFunction(r => new RegExp(r).test(document.getElementById('sheetBody').innerText), re.source); await p.click('#sheet [data-act=close]');
  }
}));
test('화면: 가로로 넘치지 않고 TV 날씨판이 서로 겹치지 않음', async () => {
  for (const [width, height] of [[320, 640], [375, 667], [390, 844], [430, 932]]) await game({ width, height }, async p => {
    await setWeather(p);
    for (const k of ['champ', 'rank', 'tv']) {
      await p.click('#liveBtns [data-act=' + k + ']'); await p.waitForSelector({ champ: '.lvCard', rank: '.lvList', tv: '.tick[data-id]' }[k]);
      assert.ok(await p.evaluate(() => B.scrollWidth <= B.clientWidth), k + ' ' + width);
      if (k === 'tv') assert.deepEqual(await p.evaluate(() => {
        const out = [], sc = document.querySelector('.tvScreen').getBoundingClientRect(), b = [...document.querySelectorAll('.tvW')].map(e => [e.dataset.sea, e.getBoundingClientRect(), e]);
        for (const [n, r, e] of b) { if (r.left < sc.left || r.right > sc.right || r.top < sc.top + 30 || r.bottom > sc.bottom - 34 || e.scrollWidth > e.clientWidth + 1) out.push(n + ' 벗어남'); for (const [m, q] of b) if (n < m && r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom) out.push(n + m); } return out;
      }), [], 'TV ' + width);
      await p.click('#sheet [data-act=close]');
    }
  });
});
test('서버의 어종 한계표가 게임 데이터와 같음', () => game({}, async p => {
  const sql = await readFile(new URL('../supabase/migrations/20261228085900_fish_limits.sql', import.meta.url), 'utf8');
  const rows = [...sql.matchAll(/\((\d+),'([^']+)','(\w+)',([\d.]+),([\d.]+),([\d.]+),([\d.]+)\)/g)].map(m => [+m[1], m[2], m[3], +m[4], +m[5], +m[6], +m[7]]);
  const want = await p.evaluate(() => DB.fish.map(f => [f.i, f.name, f.seas, f.max, Math.max(.001, f.weight * (f.max / f.avg) ** 2.86 * 1.12), f.kg, [1, 1.25, 1.8, 2, 3][grades.indexOf(f.rar)]]));
  assert.equal(rows.length, want.length);
  want.forEach((w, i) => { const r = rows[i]; assert.deepEqual([...r.slice(0, 4), ...r.slice(5)], [...w.slice(0, 4), ...w.slice(5)]); assert.ok(r[4] >= w[4] && r[4] < w[4] + .003, w[1]); });
}));
