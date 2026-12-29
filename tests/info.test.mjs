// 내 정보·가방·상점 동선 검수: node --test tests/info.test.mjs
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
const state = p => p.evaluate(() => { const { played, rev, ...s } = S, copy = JSON.parse(JSON.stringify(s)); delete copy.auto.t; return copy; });
const act = (p, name, val) => p.locator('#sheet [data-act="' + name + '"]' + (val == null ? '' : '[data-val="' + val + '"]') + ':visible').first().click();
const pick = async (p, key) => { const w = '[data-act=kZone][data-val=' + (/^(D|U|Wr)$/.test(key) ? 'fresh' : 'BTJ'.includes(key[0]) ? 'boat' : 'land') + ']'; if (await p.locator(w).getAttribute('aria-selected') !== 'true') await p.locator(w).click(); await p.locator('[data-act=kGenreTab][data-val="' + key + '"]').click(); };
const at = p => p.evaluate(() => page + ':' + gearTab);

test('진입: 프로필은 내 정보, 톱니는 설정, 장비·미끼 버튼은 가방의 해당 종류', () => game({}, async p => {
  assert.match(await p.locator('.profile').textContent(), /내 정보/);
  await p.click('.profile'); assert.equal(await at(p), 'profile:rod'); assert.equal(await p.locator('#title').textContent(), '내 정보');
  assert.doesNotMatch(await p.locator('#sheet').textContent(), /@/, '이메일은 프로필 요약에 없음');
  await act(p, 'settings'); assert.match(await p.locator('#sheetBody').textContent(), /소리.*진동.*계정.*tester@example\.com.*로그아웃/s);
  if (await p.evaluate(() => canVibrate())) { await act(p, 'vib', 0); assert.equal((await state(p)).vib, 0); assert.ok(await p.locator('[data-act=vibTest]').isDisabled()); await act(p, 'vib', 3); assert.equal((await state(p)).vib, 3); } else assert.match(await p.locator('.vibBox').textContent(), /이 기기에서는 화면으로 입질을 알려드려요/); await act(p, 'back'); assert.equal(await at(p), 'profile:rod'); await act(p, 'close');
  await p.click('#hud [data-act=settings]'); assert.equal(await p.locator('#title').textContent(), '설정'); await act(p, 'close');
  await p.click('#rodBtn'); assert.equal(await at(p), 'gear:rod'); await act(p, 'close');
  await p.click('#lineBtn'); assert.equal(await at(p), 'gear:line'); await act(p, 'close');
  await p.click('#baitBtn'); assert.equal(await at(p), 'gear:bait');
}));

test('장비 탭: 실제 세팅과 같은 값, 각 행은 가방의 해당 종류로', () => game({}, async p => {
  await p.evaluate(() => { stop(); S.genre = 'U'; S.own.rod.push(1002); S.sets.U.rod = 1002; paint(); show('profile'); });
  const text = await p.locator('#sheetBody').textContent(), want = await p.evaluate(() => { const r = ['rod', 'reel', 'line'].map(rig), x = kitStats(...r, 'U'); return [rig('rod').n, 'T3', '소형 · 제어 5', '9 kg · 대기 −10%', stock() + '개', S.bag.length + ' / ' + cool().c, x.lo.toFixed(1) + '~' + x.hi.toFixed(1) + '초', x.avg.toFixed(1) + '초', '30/100', '8 kg', '낚싯대가 한계']; });
  for (const x of want) assert.ok(text.includes(x), x);
  for (const k of ['rod', 'reel', 'line', 'bait', 'cool']) { await act(p, 'kKindGo', k); assert.equal(await at(p), 'gear:' + k); await act(p, 'kMode', 'profile'); }
}));

test('대낚시는 릴이 필요 없음으로 표시, 장르 변경은 선택창에서 이곳에서 가능한 것만', () => game({}, async p => {
  await p.evaluate(() => show('profile')); assert.match(await p.locator('.kOff').textContent(), /릴.*필요 없음/); assert.equal(await p.locator('[data-act=kKindGo][data-val=reel]').count(), 0);
  const was = await state(p); await act(p, 'genreSheet'); assert.deepEqual(await p.locator('.gCell:not(.far)').evaluateAll(l => l.map(x => x.dataset.val)), ['D', 'U', 'Wr']);
  await p.locator('.bBox header button').click(); assert.deepEqual(await state(p), was, '열고 닫기만 하면 그대로'); await p.waitForSelector('.bSheet', { state: 'detached' });
  await act(p, 'genreSheet'); await p.locator('.gCell[data-val=Wr]').click(); await p.locator('[data-act=gApply]').click();
  const s = await state(p); assert.equal(s.genre, 'W'); assert.equal(s.gold, was.gold); assert.match(await p.locator('.kGenre').textContent(), /민물 원투낚시/); assert.equal(await p.locator('.kOff').count(), 0);
}));

test('기록 탭: 저장된 횟수와 도감 진행률, 도감 바로가기', () => game({}, async p => {
  await p.evaluate(() => { stop(); Object.assign(S, { cast: 1234, count: 56, miss: 7, dex: { 0: { n: 2, best: 40, w: 1 }, 1: { n: 1, best: 20, w: .1 } } }); show('record'); });
  assert.match(await p.locator('#sheetBody').textContent(), /1,234회.*56마리.*7회.*도감 2 \/ 283종.*0\.7%/s);
  await act(p, 'dex'); assert.equal(await p.locator('#title').textContent(), '물고기 도감'); await act(p, 'back'); assert.equal(await p.locator('#title').textContent(), '기록');
}));

test('상단: 가방은 처음부터 한 줄, 다른 탭은 접고 펼 수 있고 작은 화면은 접힌 채 시작', async () => {
  await game({}, async p => {
    await p.evaluate(() => show('profile')); assert.equal(await p.locator('.kHero').count(), 1);
    await p.waitForFunction(() => heroKey); await act(p, 'kMode', 'gear'); assert.equal(await p.locator('.kHero').count(), 0); await act(p, 'kMode', 'record'); assert.equal(await p.locator('.kHero').count(), 1);
    await act(p, 'kFold'); assert.equal(await p.locator('.kHero').count(), 0); await p.reload(); await p.waitForFunction(() => document.getElementById('gold').textContent); await p.evaluate(() => show('profile')); assert.equal(await p.locator('.kHero').count(), 0, '접은 상태 기억');
    assert.equal(await p.evaluate(() => 'fold' in S), false, '화면 설정은 게임 저장본에 넣지 않음');
  });
  await game({ width: 375, height: 667 }, async p => { await p.evaluate(() => show('profile')); assert.equal(await p.locator('.kHero').count(), 0); await act(p, 'kFold'); assert.equal(await p.locator('.kHero').count(), 1); });
});

test('가방에서 보충: 구매하면 같은 미끼로 돌아와 수량 갱신, 취소하면 아무것도 안 바뀜', () => game({}, async p => {
  await p.evaluate(() => { S.inv[43] = 5; show('gear', 'bait'); }); const was = await state(p);
  await act(p, 'kPick', 43); await act(p, 'kStockUp'); assert.equal(await at(p), 'shop:bait'); assert.ok(await p.locator('#kN').isVisible());
  await p.click('#kDrawer [data-act=kClose]'); assert.equal(await at(p), 'gear:bait'); assert.equal(await p.evaluate(() => document.activeElement.dataset.val), '43'); assert.deepEqual(await state(p), was);
  await act(p, 'kPick', 43); await act(p, 'kStockUp'); await p.fill('#kN', '150'); await p.click('#kBuyBait');
  assert.equal(await at(p), 'gear:bait'); assert.match(await p.locator('#kDrawer').textContent(), /보유 155개/); const s = await state(p); assert.equal(s.gold, 5000 - 150 * (await p.evaluate(() => get('bait', 43).p))); assert.deepEqual(s.sets, was.sets, '구매만으로 미끼가 바뀌지 않음');
  assert.equal(await p.evaluate(() => stack.length), 0);
}));

test('내 정보의 보충: 재고가 있으면 구매창, 기본 미끼 0개면 무료 보충, 이전 버튼으로 복귀', () => game({}, async p => {
  await p.evaluate(() => show('profile')); await act(p, 'kRefill'); assert.ok(await p.locator('#kN').isVisible()); await p.keyboard.press('Escape'); assert.equal(await at(p), 'profile:bait');
  await p.evaluate(() => { withdraw(); S.inv[42] = 0; paint(); refresh(); }); assert.match(await p.locator('#sheetBody').textContent(), /소진/); await act(p, 'kRefill'); assert.equal(await p.locator('#kDrawer').count(), 0);
  await act(p, 'refill'); assert.equal((await state(p)).inv[42], 10); await act(p, 'back'); assert.match(await p.locator('#sheetBody').textContent(), /10개/);
  await act(p, 'close'); await p.waitForFunction(() => ['cast', 'wait', 'bite'].includes(phase)); assert.equal((await state(p)).inv[42], 9, '자동 낚시가 다시 이어짐');
}));

test('가방: 간단히 보기는 보조 설명만 숨기고, 목록과 상태는 그대로', () => game({}, async p => {
  await p.evaluate(() => { S.own.line = K.line.map(a => a.id); show('gear', 'line'); }); const was = await state(p), n = await p.locator('.kItem').count();
  assert.ok(await p.locator('.kDiff').first().isVisible()); await act(p, 'kSimple'); assert.equal(await p.locator('.kDiff:visible').count(), 0); assert.equal(await p.locator('.kItem').count(), n); assert.equal(await p.locator('.kTag.wear:visible').count(), 1); assert.deepEqual(await state(p), was);
}));

test('쿨러 카드: 보관량과 모자란 자리 표시', () => game({}, async p => {
  await p.evaluate(() => { stop(); S.own.cool = [0, 1]; S.cool = 1; S.bag = Array.from({ length: 45 }, (_, i) => ({ id: 0, w: 1, len: 30, price: 10, pt: 'river0', key: i + 1 })); show('gear', 'cool'); });
  const text = await p.locator('.kGrid').textContent(); assert.match(text, /보관 45 \/ 60마리/); assert.match(text, /5마리 넘쳐서 교체 불가/);
}));

test('상점 분류와 조건: 소재·크기·필터 개수·초기화가 실제 데이터와 일치', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'line')); const was = await state(p), names = () => p.locator('.kItem .kName b').allTextContents();
  for (const [m, n] of [['PE', 10], ['카본', 7], ['나일론', 7], ['', 24]]) { await act(p, 'kMat', m); assert.equal((await names()).length, n, m); }
  await act(p, 'kFilter'); await act(p, 'kToggle', 'afford'); await act(p, 'kToggle', 'unowned'); assert.match(await p.locator('.kFilter').textContent(), /필터 2/); await p.locator('#kDrawer .goldBtn').click();
  const l = await names(); assert.ok(l.length > 5 && l.length < 24); assert.ok(!l.includes('PE 1호')); assert.equal(await p.evaluate(() => document.activeElement.className.includes('kFilter')), true);
  await act(p, 'kFilter'); await act(p, 'kClear'); await p.keyboard.press('Escape'); assert.equal((await names()).length, 24); assert.equal(await p.locator('.kFilter').textContent(), '필터');
  await act(p, 'kKind', 'rod'); await pick(p, 'L'); await act(p, 'kKind', 'reel');
  const sizes = await p.locator('[data-k=size] option').evaluateAll(x => x.map(o => o.value)); assert.deepEqual(sizes, ['', 's', 'm', 'l']);
  await p.selectOption('[data-k=size]', 's'); assert.equal((await names()).length, 5); await pick(p, 'B'); assert.equal((await names()).length, 10, '없는 크기 조건은 남지 않음');
  await act(p, 'kKind', 'cool'); await act(p, 'kSort', 'power'); assert.equal((await names())[0], '고급 진공 쿨러'); await act(p, 'kSort', 'price'); assert.equal((await names())[0], '기본 아이스박스'); await act(p, 'kGroup'); assert.equal(await at(p), 'shop:reel', '장비로 돌아오면 보던 종류');
  assert.deepEqual(await state(p), was);
}));

test('줄 비교 기준 낚시법: 필터에서 바꾸면 비교창과 장착 대상에 적용', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'line')); await act(p, 'kFilter'); await act(p, 'kLineFor', 'Wo'); assert.ok(await p.locator('#kDrawer').isVisible()); await p.keyboard.press('Escape');
  await act(p, 'kPick', 6); assert.match(await p.locator('#kDrawer').textContent(), /적용할 낚시법 · 원투낚시 · 바다/); await act(p, 'kBuyWear');
  const s = await state(p); assert.equal(s.gold, 1000); assert.equal(s.sets.Wo.line, 6); assert.equal(s.sets.Wr.line, 6); assert.equal(s.sets.D.line, 0);
}));

test('상점 비교: 부족액과 쿨러 이동, 이전으로 복귀, 취소는 무변경', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'line')); const was = await state(p); await act(p, 'kPick', 9); assert.match(await p.locator('.kFoot').textContent(), /57,500원 부족/);
  await act(p, 'bag'); assert.equal(await p.locator('#title').textContent(), '내 쿨러'); await act(p, 'back'); assert.equal(await at(p), 'shop:line'); assert.deepEqual(await state(p), was);
  await act(p, 'kMode', 'gear'); await act(p, 'kMode', 'shop'); await act(p, 'kMode', 'gear'); assert.ok(await p.evaluate(() => stack.length) <= 1, '오가도 이전 기록이 쌓이지 않음'); await act(p, 'back'); assert.equal(await at(p), 'shop:line');
}));

test('준비 요약: 펼치고 접기, 낚시 상태 불변, 파이팅 중에는 숨김', () => game({}, async p => {
  await p.evaluate(() => { stop(); if (S.mode === 'auto') chooseMode(); }); assert.equal(await p.locator('#prep:visible').count(), 0); const was = await p.evaluate(() => JSON.stringify([S.gold, S.sets, S.genre]));
  await p.click('#prepBtn'); assert.match(await p.locator('#prep').textContent(), /낚싯대.*릴.*필요 없음.*줄.*쿨러 여유.*40마리.*낚시법.*민물 대낚시.*미끼.*남은 수량/s); assert.equal(await p.evaluate(() => JSON.stringify([S.gold, S.sets, S.genre])), was);
  await p.evaluate(() => { catchObj = { id: 0, w: 1, len: 30, price: 1, pt: S.pt, key: 1 }; phase = 'bite'; strike(); }); assert.equal(await p.locator('#prep:visible').count(), 0); assert.equal(await p.locator('#prepBtn:visible').count(), 0); assert.ok(await p.locator('#fight').isVisible());
  await p.evaluate(() => { fightData = null; stop(); }); await p.locator('#prep [data-val=line]').click(); assert.equal(await at(p), 'gear:line');
}));

test('입질 확률: 정렬·표시 %·막대 길이 기준, 어종 없음·1종·여러 종', () => game({}, async p => {
  const r = await p.evaluate(() => {
    const read = () => { const d = document.createElement('div'); d.innerHTML = oddsView(); return [...d.querySelectorAll('.odds')].map(x => [x.querySelector('button').textContent, parseFloat(x.querySelector('i').style.width), x.querySelector('b').textContent]); };
    const real = odds(), many = read(), want = real.map(({ f, p }) => [f.name, 100 * p / real[0].p, (p < .01 ? '<0.01' : p.toFixed(2)) + '%']);
    const keep = odds; let mock = []; odds = () => mock; const none = read(), say = oddsView(); mock = [{ f: real[0].f, p: 100 }]; const one = read(); mock = [{ f: real[0].f, p: 99.996 }, { f: real[1].f, p: .004 }]; const tiny = read(); odds = keep;
    return { many, want, none, say, one, tiny };
  });
  assert.ok(r.many.length > 2); r.many.forEach((x, i) => { assert.equal(x[0], r.want[i][0]); assert.ok(Math.abs(x[1] - r.want[i][1]) < .01); assert.equal(x[2], r.want[i][2]); });
  assert.equal(r.many[0][1], 100); assert.deepEqual(r.none, []); assert.match(r.say, /입질할 어종이 없어요/); assert.deepEqual([r.one[0][1], r.one[0][2]], [100, '100.00%']); assert.equal(r.tiny[1][2], '<0.01%');
}));

test('화면: 내 정보·기록·설정·필터에서 가로 넘침과 작은 터치 영역 없음, 글자 200% 포함', async () => {
  for (const [width, height] of [[375, 667], [390, 844], [430, 932], [320, 640]]) await game({ width, height }, async p => {
    for (const big of [false, true]) for (const [pg, kind, more] of [['profile', ''], ['record', ''], ['settings', ''], ['gear', 'rod'], ['gear', 'line'], ['gear', 'cool'], ['shop', 'reel'], ['shop', 'bait'], ['shop', 'cool'], ['shop', 'line', 'kFilter'], ['gear', 'bait']]) {
      const r = await p.evaluate(([pg, kind, more, big]) => {
        closeSheet(); document.documentElement.style.fontSize = big ? '30px' : ''; S.genre = 'U'; S.own.line = K.line.map(a => a.id); S.own.cool = [0, 1]; show(pg, kind); if (more) gearAct(more);
        const seen = [...document.querySelectorAll('#sheet *')].filter(x => !x.closest('.sr') && x.id !== 'title' && x.getBoundingClientRect().width);
        return { wide: seen.filter(x => x.getBoundingClientRect().right > innerWidth + 1).map(x => x.outerHTML.slice(0, 90)), small: seen.filter(x => x.matches('button,select') && !x.closest('.setRow') && pg !== 'settings' && (x.offsetHeight < 43.5 || x.offsetWidth < 43.5)).map(x => x.outerHTML.slice(0, 90)) };
      }, [pg, kind, more, big]);
      assert.deepEqual(r, { wide: [], small: [] }, [width, pg, kind, more, big].join(' '));
    }
  });
});
