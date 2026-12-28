// 가방·상점 개편 검수: node --test tests/gear.test.mjs
// Playwright(Chromium)가 필요합니다. 모의 계정만 쓰고 실제 Supabase에는 접속하지 않습니다.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { serve, launch, openGame, SAVE_KEY } from './harness.mjs';

const root = fileURLToPath(new URL('../261216a', import.meta.url));
let site, browser;
before(async () => { site = await serve(root); browser = await launch(); });
after(async () => { await browser.close(); site.close(); });
async function game(opts, run) {
  const page = await openGame(browser, site.url, opts);
  try { await run(page); assert.deepEqual(page.problems, [], '브라우저 오류 없음'); } finally { await page.context().close(); }
}
const state = p => p.evaluate(() => { const { played, ...s } = S; return JSON.parse(JSON.stringify(s)); });
const act = async (p, name, val) => { await p.locator('[data-act="' + name + '"]' + (val == null ? '' : '[data-val="' + val + '"]') + ':visible').first().click(); };
// 상점은 [장비]를 먼저 눌러야 낚싯대·릴·줄 탭이 보이고, 장르는 줄·쿨러가 아닌 탭에서 수역과 장르 탭으로 고릅니다.
const kindTab = async (p, kind) => { if (await p.locator('.kGroups').count() && kind !== 'bait' && kind !== 'cool' && !await p.locator('.kKinds').count()) await act(p, 'kGroup'); return p.locator('[data-act=kKind][data-val=' + kind + ']'); };
const pick = async (p, key) => { const w = '[data-act=kZone][data-val=' + (/^(D|U|Wr)$/.test(key) ? 'fresh' : 'BTJ'.includes(key[0]) ? 'boat' : 'land') + ']'; if (await p.locator(w).getAttribute('aria-selected') !== 'true') await p.locator(w).click(); await p.locator('[data-act=kGenreTab][data-val="' + key + '"]').click(); };
const genre = async (p, key) => { if (!await p.locator('.gTabs').count()) await (await kindTab(p, 'rod')).click(); await pick(p, key); };
const calm = p => p.waitForTimeout(470); // 연타 방지 시간
const TIER = ['T1 베이직', 'T2 스탠다드', 'T3 어드밴스', 'T4 프로', 'T5 엘리트'];

test('CSV 152종: ID·이름·등급·장르·수역이 데이터와 같고 그림이 모두 있음', () => game({}, async p => {
  const [head, ...rows] = readFileSync(new URL('./fixtures/mulbit-items.csv', import.meta.url), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/).map(l => l.split(','));
  const items = await p.evaluate(async () => {
    const out = [];
    for (const [k, l] of Object.entries(DB.gear)) for (const a of l) {
      const im = new Image(); im.src = gearArt(k, a.id); await im.decode();
      out.push({ key: k + '-' + a.id, name: a.n, tier: a.tier, fit: a.fit || a.g || '', water: a.water || '', src: im.src, w: im.naturalWidth });
      if (k === 'rod') { im.src = gearArt(k, a.id, 'full'); await im.decode(); }
    }
    return { out, missing: [...gearArtMissing] };
  });
  assert.equal(rows.length, 152); assert.equal(head[0], '이미지 키'); assert.deepEqual(items.missing, []);
  const by = new Map(items.out.map(a => [a.key, a]));
  assert.equal(by.size, 152);
  for (const [key, , id, name, tier, fit, water] of rows) {
    const a = by.get(key); assert.ok(a, key);
    assert.deepEqual([a.name, a.tier == null ? '' : TIER[a.tier], a.fit, a.water], [name, tier, fit, water], key); assert.ok(key.endsWith('-' + id)); assert.ok(a.w > 0);
  }
  assert.equal(new Set(items.out.map(a => a.src)).size, 152, '같은 그림을 나눠 쓰는 아이템 없음');
  assert.equal(items.out.filter(a => a.tier != null).length, 75);
}));

test('등급: T1~T5만 노출하고 T6·T7은 정의만 있음', () => game({}, async p => {
  const r = await p.evaluate(() => {
    S.own.rod = K.rod.map(a => a.id); S.genre = 'U'; show('gear', 'rod'); kMem().sort = 'tier'; refresh();
    const list = [...document.querySelectorAll('.kItem')].map(x => x.getAttribute('aria-label')).reverse(), text = B.innerHTML; closeSheet(); show('help');
    return { list, all: text + B.innerHTML, defs: TIERS.map(t => t.name), t6: tierBadge(5), t7: tierBadge(6) };
  });
  assert.deepEqual(r.list.map(x => x.split(', ').slice(0, 2).join(' ')), ['리버 스타트 T1 베이직', '그린 캐스트 T2 스탠다드', '블랙 핀 T3 어드밴스', '쉐도우 엣지 T4 프로', '팬텀 레거시 T5 엘리트']);
  assert.deepEqual(r.defs, ['베이직', '스탠다드', '어드밴스', '프로', '엘리트', '마스터', '시그니처']);
  assert.match(r.t6, /T6 마스터/); assert.match(r.t7, /T7 시그니처/); assert.doesNotMatch(r.all, /마스터(?!<\/b>|,)|시그니처|강화|최하|최상/);
}));

// 개편 전 버전이 남긴 모양 그대로의 저장본 (fav 없음)
const oldSave = p => p.evaluate(() => { const s = fresh(); Object.assign(s, { nick: '테스트', gold: 123456, lv: 7, cool: 1, count: 3, serial: 3, played: 999, snd2: 1, sound: false, vib: false });
  s.own.rod.push(1004, 1023); s.own.reel.push(2013); s.own.line.push(1, 101); s.own.cool.push(1); s.sets.U.rod = 1004; s.sets.Wo.reel = s.sets.Wr.reel = 2013; s.sets.D.line = 101; s.inv[43] = 0; s.inv[9] = 777;
  s.dex = { 0: { n: 2, best: 40.5, w: 1.2 } }; s.bag = [{ id: 0, w: 1.2, len: 40.5, big: false, semi: true, price: 200, pt: 'river0', key: 1, lock: true }]; s.tank = [{ id: 1, w: .2, len: 20, price: 50, pt: 'river0', key: 2 }]; return s; });
test('기존 저장본: 로컬·클라우드 복원 후 소유·돈·세팅·미끼·도감·쿨러 유지', () => game({}, async p0 => {
  const save = await oldSave(p0), keep = s => Object.fromEntries(['own', 'gold', 'lv', 'sets', 'inv', 'dex', 'cool', 'bag', 'tank', 'genre', 'pt', 'gear2'].map(k => [k, s[k]]));
  const want = keep(save); want.inv = { ...want.inv }; // 첫 캐스팅 전 비교
  const same = async p => { const s = keep(await p.evaluate(() => { const c = JSON.parse(JSON.stringify(S)); if (['cast', 'wait'].includes(phase)) c.inv[rig('bait').id]++; return c; })); s.own = Object.fromEntries(Object.entries(s.own).map(([k, v]) => [k, v.slice().sort((a, b) => a - b)])); const w = structuredClone(want); w.own = Object.fromEntries(Object.entries(w.own).map(([k, v]) => [k, v.slice().sort((a, b) => a - b)])); assert.deepEqual(s, w); };
  await game({ save }, async p => { await same(p); await p.reload(); await p.waitForFunction(() => document.getElementById('gold').textContent); assert.equal((await state(p)).gold, 123456); });
  await game({ cloud: { data: save, updated_at: new Date().toISOString(), played: 999 } }, async p => { await p.waitForFunction(() => S.gold === 123456); await same(p); });
}));

test('신규 계정: 기본 지급품과 목록이 정상이고 빈 카드가 없음', () => game({}, async p => {
  const s = await state(p); assert.equal(s.gold, 5000); assert.equal(s.own.rod.length, 9); assert.deepEqual(s.own.line, [0]);
  await p.evaluate(() => show('gear', 'line')); assert.equal(await p.locator('.kItem').count(), 1);
  await p.selectOption('[data-k=filter]', 'fav'); assert.equal(await p.locator('.kItem').count(), 0); await act(p, 'kClear'); assert.equal(await p.locator('.kItem').count(), 1);
}));

test('미리보기: 9개 장르(원투는 양 수역)와 모든 종류를 둘러봐도 저장 상태가 그대로', () => game({}, async p => {
  await p.evaluate(() => show('gear')); const was = await state(p);
  const keys = await p.evaluate(() => kKeys()); assert.equal(keys.length, 10);
  const counts = {};
  for (const page of ['gear', 'shop']) {
    await act(p, 'kMode', page);
    for (const key of keys) {
      await genre(p, key);
      assert.equal(await p.locator('.kPeek').count(), key === 'D' ? 0 : 1);
      for (const kind of ['rod', 'reel', 'line', 'bait', 'cool']) {
        const tab = await kindTab(p, kind);
        await tab.click(); if (key + kind === 'Dreel') { assert.match(await p.locator('.kNoReel').textContent(), /릴이 필요 없어요/); assert.equal(await p.locator('.kItem').count(), 0); continue; }
        if (page === 'shop') counts[key + kind] = await p.locator('.kItem').count();
        await p.locator('.kItem').last().click(); assert.ok(await p.locator('#kDrawer').isVisible()); await p.keyboard.press('Escape'); assert.equal(await p.locator('#kDrawer').count(), 0);
      }
    }
  }
  assert.deepEqual(await state(p), was);
  assert.deepEqual(['D', 'U', 'Wr', 'Wo', 'L', 'B', 'G', 'F', 'T', 'J'].map(k => counts[k + 'bait']), [3, 4, 2, 6, 11, 9, 5, 4, 4, 6]);
  assert.ok(keys.every(k => counts[k + 'rod'] === 5 && counts[k + 'line'] === 24 && counts[k + 'cool'] === 4));
  await act(p, 'close'); await p.evaluate(() => show('gear')); assert.equal(await p.locator('.kPeek').count(), 0, '다시 열면 현재 낚시법부터');
}));

test('낚시법 변경은 가능한 장소에서만, 포인트 보기는 가능한 곳만', () => game({}, async p => {
  await p.evaluate(() => show('gear')); await pick(p, 'U'); await act(p, 'kUse'); assert.equal((await state(p)).genre, 'U');
  await pick(p, 'Wo'); assert.equal(await p.locator('[data-act=kUse]').count(), 0);
  await act(p, 'places', '@Wo'); const r = await p.evaluate(() => ({ n: mapPoints().length, ok: mapPoints().every(q => q.sea !== 'I' && methods(q).includes('W')) })); assert.ok(r.n > 20 && r.ok);
  await act(p, 'mapAll'); assert.equal(await p.evaluate(() => mapPoints().length), 170); await act(p, 'back'); assert.ok(await p.locator('.kKinds').isVisible());
}));

test('추천순: 기준 계정 PE 1호에서 첫 상품들이 하락 표시가 아님', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'line'));
  const l = await p.locator('.kItem').evaluateAll(x => x.slice(0, 5).map(e => [e.querySelector('b').textContent.replace('추천 ', ''), !!e.querySelector('.kDown')]));
  assert.deepEqual(l.slice(0, 4), [['나일론 6호', false], ['PE 1.5호', false], ['나일론 8호', false], ['PE 2호', false]]);
  assert.equal(await p.locator('.kRec').count(), 1);
}));

test('구매만 하기: PE 1.5호를 사면 1,000원이 남고 착용은 그대로', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'line')); await act(p, 'kPick', 6); await act(p, 'kBuy');
  const s = await state(p); assert.equal(s.gold, 1000); assert.ok(s.own.line.includes(6)); assert.ok(Object.values(s.sets).every(t => t.line === 0));
  await calm(p); await act(p, 'kWear'); assert.equal((await state(p)).sets.D.line, 6); assert.equal((await state(p)).gold, 1000);
}));

test('구매 후 장착: PE 2호를 사면 0원이고 새 줄을 착용, 다른 낚시법은 그대로', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'line')); await act(p, 'kPick', 1); await act(p, 'kBuyWear');
  const s = await state(p); assert.equal(s.gold, 0); assert.equal(s.sets.D.line, 1); for (const [k, t] of Object.entries(s.sets)) if (k !== 'D') assert.equal(t.line, 0, k);
  const saved = await p.evaluate(k => JSON.parse(localStorage.getItem(k)), SAVE_KEY); assert.equal(saved.gold, 0); assert.equal(saved.sets.D.line, 1);
}));

test('다른 낚시법에 장착: 그 세팅만 바뀌고, 원투는 민물·바다가 함께 바뀜(미끼는 따로)', () => game({}, async p => {
  await p.evaluate(() => { S.gold = 1e6; show('shop', 'rod'); }); const was = await state(p);
  await pick(p, 'Wo'); await act(p, 'kPick', 1032); assert.match(await p.locator('[data-act=kBuyWear]').textContent(), /원투낚시/); await act(p, 'kBuyWear'); await calm(p);
  let s = await state(p); assert.equal(s.sets.Wr.rod, 1032); assert.equal(s.sets.Wo.rod, 1032); assert.equal(s.genre, was.genre);
  await p.evaluate(() => { S.inv[5] = 5; kGoto(() => gearTab = 'bait'); }); await act(p, 'kPick', 5); await act(p, 'kWear'); s = await state(p);
  assert.equal(s.sets.Wo.bait, 5); assert.equal(s.sets.Wr.bait, was.sets.Wr.bait); assert.equal(s.sets.B.bait, was.sets.B.bait); assert.ok(await p.evaluate(() => valid(S)));
}));

test('실패 처리: 연타·중복 소유·부족액·파이팅 잠금·부적합에서 일부만 바뀌지 않음', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'line')); await act(p, 'kPick', 16);
  await p.evaluate(() => { const b = document.querySelector('[data-act=kBuy]'); b.click(); b.click(); document.querySelector('[data-act=kWear]')?.click(); kTrade('line', 16, true, true); });
  let s = await state(p); assert.equal(s.gold, 3500); assert.equal(s.own.line.filter(x => x === 16).length, 1); assert.equal(s.sets.D.line, 0); await calm(p);
  const tries = await p.evaluate(() => {
    const snap = () => JSON.stringify([S.gold, S.own, S.sets, S.inv]), one = f => { kBusy = 0; const a = snap(), r = f(); return [r, a === snap()]; };
    const out = [one(() => kTrade('line', 16, true, false)), one(() => kTrade('line', 9, true, true)), one(() => kTrade('line', 9, false, true)), one(() => kTrade('rod', 1001, true, true)), one(() => kTrade('rod', 9999, true, true))];
    const old = phase; phase = 'fight'; out.push(one(() => kTrade('line', 18, true, true)), one(() => kTrade('line', 16, false, true))); kPicked = 18; kDraw(); const blocked = document.querySelector('.kFoot').textContent, none = !document.querySelector('[data-act=kBuyWear]'); phase = old;
    return { out, blocked, none };
  });
  assert.deepEqual(tries.out, Array(7).fill([false, true])); assert.match(tries.blocked, /파이팅이 끝난 뒤/); assert.ok(tries.none);
}));

test('쿨러: 사면 가장 큰 것을 쓰고, 물고기가 넘치면 작은 쿨러로 못 바꿈', () => game({}, async p => {
  await p.evaluate(() => { S.gold = 100000; S.bag = Array.from({ length: 45 }, (_, i) => ({ id: 0, w: 1, len: 30, price: 10, pt: 'river0', key: i + 1 })); S.serial = 45; show('shop', 'cool'); });
  await act(p, 'kPick', 2); await act(p, 'kBuy'); await calm(p); let s = await state(p); assert.equal(s.cool, 2); assert.equal(s.gold, 10000);
  await p.evaluate(() => { kClose(); }); await act(p, 'kPick', 0); assert.match(await p.locator('.kWarn').textContent(), /바꿀 수 없어요/); assert.equal(await p.evaluate(() => kTrade('cool', 0, false, true)), false);
  s = await state(p); assert.equal(s.cool, 2); assert.equal(s.bag.length, 45);
}));

test('미끼 묶음: 수량 검사, 구매해도 쓰는 미끼는 그대로', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'bait')); const was = await state(p); await act(p, 'kPick', 43);
  for (const bad of ['', '0', '-1', '1.5', 'abc', '9999999', '32']) { await p.fill('#kN', bad); assert.ok(await p.locator('#kBuyBait').isDisabled(), bad); assert.equal(await p.evaluate(() => { kBusy = 0; return kTrade('bait', 43, true, false); }), false, bad); }
  assert.deepEqual((await state(p)).inv, was.inv); assert.equal((await state(p)).gold, 5000);
  await act(p, 'kQty', 10); await act(p, 'kQty', '+'); await act(p, 'kQty', '-'); assert.match(await p.locator('#kSum').textContent(), /300개 1,600원.*재고 300개.*잔액 3,400원/);
  await p.evaluate(() => { kBusy = 0; const b = $('kBuyBait'); b.click(); $('kBuyBait').click(); }); let s = await state(p); assert.equal(s.gold, 3400); assert.equal(s.inv[43], 300); assert.equal(s.sets.D.bait, was.sets.D.bait);
  await calm(p); await act(p, 'kWear'); assert.equal((await state(p)).sets.D.bait, 43);
}));

test('미끼 소진: 메인에서 보충 화면으로, 무료 10개는 기본 미끼가 0개일 때만, 자동 낚시 복귀', () => game({}, async p => {
  await p.evaluate(() => show('shop', 'bait')); assert.equal(await p.locator('[data-act=refill]').count(), 0); await act(p, 'close');
  await p.evaluate(() => { withdraw(); S.inv[42] = 0; paint(); }); assert.match(await p.locator('#baitBtn').textContent(), /소진/);
  await p.waitForFunction(() => /미끼가 없어요/.test($('hint').textContent)); await p.click('#baitBtn');
  assert.equal(await p.evaluate(() => page + gearTab), 'shopbait'); await act(p, 'kPick', 42); assert.ok(await p.locator('#kBuyBait').isEnabled(), '0개인 현재 미끼도 살 수 있음'); await p.click('#kDrawer [data-act=kClose]');
  await act(p, 'refill'); assert.equal((await state(p)).inv[42], 10); assert.equal(await p.locator('[data-act=refill]').count(), 0); await act(p, 'close');
  await p.waitForFunction(() => ['cast', 'wait', 'bite'].includes(phase)); await p.click('#baitBtn'); assert.equal(await p.evaluate(() => page + gearTab), 'gearbait');
}));

test('입질 시간: 기존 식과 같고 2~8초로 제한, 미리보기는 난수·미끼를 쓰지 않음', () => game({}, async p => {
  const r = await p.evaluate(() => {
    let bad = 0, out = 0; const old = (u, rod, reel, line, g) => { const speed = g === 'D' ? 1 : (reel.ws || 1); return clamp((3.8 + u * 3.1) * (rod.sec / 50) ** .62 * speed / (line.bite || 1), 2, 8); };
    for (const rod of K.rod) for (const reel of K.reel) for (const line of K.line) for (const u of [0, .37, 1]) { const x = biteWait(u, rod, reel, line, rod.fit), y = old(u, rod, reel, line, rod.fit); if (x !== y) bad++; if (x < 2 || x > 8) out++; }
    let calls = 0; const rnd = Math.random; Math.random = () => (calls++, rnd()); const inv = JSON.stringify(S.inv);
    const v = kView(), same = kStats('line', get('line', 0), v).map((x, i) => kChange(kStats('line', get('line', 0), v)[i], x)), fast = kChange(...[0, 101].map(i => kStats('line', get('line', i), v).find(x => /대기/.test(x.n))));
    show('shop', 'line'); gearAct('kPick', '101'); gearAct('kClose'); gearAct('kKind', 'bait'); gearAct('kPick', '43'); Math.random = rnd;
    return { bad, out, calls, inv: inv === JSON.stringify(S.inv), same, fast };
  });
  assert.equal(r.bad, 0); assert.equal(r.out, 0); assert.equal(r.calls, 0); assert.ok(r.inv); assert.ok(r.same.every(x => /같음/.test(x))); assert.match(r.fast, /kUp.*▼.*빠름/);
}));

test('즐겨찾기·필터·목록 위치·초점 복귀', () => game({ height: 667, width: 375 }, async p => {
  await p.evaluate(() => { S.own.line = K.line.map(a => a.id); show('gear', 'line'); });
  await p.evaluate(() => B.scrollTop = 700); const y = await p.evaluate(() => B.scrollTop); await p.evaluate(() => { const r = [...document.querySelectorAll('.kItem')].find(x => x.getBoundingClientRect().top > 250); window.pickedId = r.dataset.val; r.click(); });
  assert.equal(await p.evaluate(() => B.inert), true); await act(p, 'kStar'); await p.click('#kDrawer [data-act=kClose]');
  assert.deepEqual(await p.evaluate(() => [B.scrollTop, document.activeElement.dataset.val === pickedId, S.fav.length]), [y, true, 1]);
  await act(p, 'kKind', 'rod'); await act(p, 'kKind', 'line'); assert.equal(await p.evaluate(() => B.scrollTop), y);
  await p.evaluate(() => B.scrollTop = 0); await p.selectOption('[data-k=filter]', 'fav'); assert.equal(await p.locator('.kItem').count(), 1); await act(p, 'kKind', 'cool'); await act(p, 'kKind', 'line'); assert.equal(await p.locator('.kItem').count(), 1);
  await p.reload(); await p.waitForFunction(() => document.getElementById('gold').textContent); assert.equal((await state(p)).fav.length, 1);
}));

test('화면: 첫 상품 위치(장르 탭이 없는 화면 300px, 민물 장르 탭이 있으면 상점 310px·가방 345px 이내), 보이는 행 수, 가로 넘침·작은 터치 영역 없음', async () => {
  for (const [width, height, rows] of [[375, 667, 4], [390, 844, 6], [430, 932, 7], [320, 640, 2]]) await game({ width, height }, async p => {
    for (const [pg, kind, genre] of [['shop', 'line', 'D'], ['shop', 'rod', 'U'], ['shop', 'reel', 'U'], ['shop', 'bait', 'U'], ['shop', 'cool', 'U'], ['gear', 'rod', 'U'], ['gear', 'bait', 'U']]) {
      const r = await p.evaluate(([pg, kind, genre]) => {
        closeSheet(); S.genre = genre; S.own.rod = K.rod.map(a => a.id); for (const a of K.bait) S.inv[a.id] ??= 1234; show(pg, kind); if (pg === 'shop') { S.own.rod = [1000, 1010]; refresh(); }
        const box = [...document.querySelectorAll('.kItem')].map(x => x.getBoundingClientRect()), wide = [...document.querySelectorAll('#sheet *')].filter(x => !x.closest('.sr') && x.id !== 'title' && x.getBoundingClientRect().width && x.getBoundingClientRect().right > innerWidth + .5).length;
        const small = [...document.querySelectorAll('#sheet button,#sheet select')].filter(x => x.offsetParent && (x.offsetHeight < 43.5 || x.offsetWidth < 43.5)).map(x => x.outerHTML.slice(0, 80));
        return { top: box[0].top, seen: box.filter(b => b.bottom <= innerHeight).length, wide, small };
      }, [pg, kind, genre]);
      const at = [width, pg, kind].join(' '); assert.ok(r.top <= (kind === 'line' || kind === 'cool' ? 300 : pg === 'shop' ? 310 : 345) || width === 320, at + ' ' + r.top); if (kind === 'line') assert.ok(r.seen >= rows, at + ' ' + r.seen); assert.equal(r.wide, 0, at); assert.deepEqual(r.small, [], at);
    }
    for (const [kind, id] of [['line', 1], ['rod', 1034], ['bait', 43]]) { const r = await p.evaluate(([kind, id]) => { closeSheet(); S.genre = 'D'; show('shop', kind); if (kind === 'rod') kGoto(() => kBrowse = 'Wr'); gearAct('kPick', id); $('kDrawer').getAnimations().forEach(a => a.finish()); const d = $('kDrawer').getBoundingClientRect(), f = document.querySelector('.kFoot').getBoundingClientRect(); return { ok: d.top >= 44 && Math.abs(f.bottom - $('sheet').getBoundingClientRect().bottom) < 4, wide: [...document.querySelectorAll('#kDrawer *')].filter(x => x.getBoundingClientRect().right > innerWidth + .5).length, cut: [...document.querySelectorAll('.kTable b,.kTable em')].filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent) }; }, [kind, id]); assert.deepEqual(r, { ok: true, wide: 0, cut: [] }, width + kind); }
  });
});

test('글자 200% 확대: 열을 줄여 재배치하고 가로로 넘치지 않음', () => game({ width: 390, height: 844 }, async p => {
  for (const [pg, kind] of [['shop', 'line'], ['shop', 'rod'], ['gear', 'bait']]) {
    const r = await p.evaluate(([pg, kind]) => { document.documentElement.style.fontSize = '30px'; closeSheet(); S.genre = 'U'; show(pg, kind); gearAct('kPick', document.querySelector('.kItem').dataset.val); return { huge: $('sheet').classList.contains('kHuge'), wide: [...document.querySelectorAll('#sheetBody *,#kDrawer *')].filter(x => !x.closest('.sr') && x.getBoundingClientRect().right > innerWidth + 1).map(x => x.outerHTML.slice(0, 90)) }; }, [pg, kind]);
    assert.ok(r.huge); assert.deepEqual(r.wide, [], pg + kind);
  }
}));

test('회귀: 자동·수동 낚시, 챔질, 텐션, 판매, 확률, 이동, 수조, 저장', () => game({}, async p => {
  const auto = await p.evaluate(() => { for (let i = 0; i < 4000 && S.count < 3; i++) step(.05); return { n: S.count, bag: S.bag.length, dex: Object.keys(S.dex).length }; }); assert.equal(auto.n, 3);
  const man = await p.evaluate(() => { stop(); if (S.mode === 'auto') chooseMode(); const n = S.count; let fought = 0; for (let i = 0; i < 40000 && S.count === n; i++) { step(.02); if (phase === 'bite') doAction(); if (phase === 'fight' && fightData) { fought++; setPressed(fightData.ten < 50); } } chooseMode(); return { got: S.count - n, fought }; }); assert.equal(man.got, 1); assert.ok(man.fought > 10);
  await p.evaluate(() => { stop(); show('bag'); }); const g = (await state(p)).gold; await act(p, 'moveFish'); assert.equal((await state(p)).tank.length, 1); await act(p, 'sell'); assert.ok((await state(p)).gold > g);
  await act(p, 'close'); await act(p, 'shop'); await act(p, 'odds'); assert.ok(await p.locator('.odds').count() > 2); await act(p, 'back'); assert.ok(await p.locator('.kKinds').isVisible()); await act(p, 'close');
  await p.evaluate(() => { show('places'); mapSelect('yh'); }); await p.click('#moveBtn'); const s = await state(p); assert.equal(s.pt, 'yh'); assert.ok(await p.evaluate(() => valid(S)));
  await p.reload(); await p.waitForFunction(() => document.getElementById('gold').textContent); assert.equal((await state(p)).pt, 'yh');
}));

test('플레이 화면: 맑음·흐림·비·눈, 발판 7종, 자동·수동에서 오류 없이 그려짐', () => game({}, async p => {
  await p.evaluate(() => { window.drawn = 0; const old = window.angler; window.angler = (...a) => { drawn++; return old(...a); }; });
  for (const sky of ['clear', 'cloud', 'rain', 'snow']) for (const mode of ['auto', 'manual']) {
    const missing = await p.evaluate(async ([sky, mode]) => {
      if (S.mode !== mode) chooseMode();
      const out = [], frame = () => new Promise(requestAnimationFrame);
      for (const ty of new Set(DB.points.map(q => q.ty))) {
        const q = DB.points.find(x => x.ty === ty); S.pt = q.id; S.genre = methods(q)[0];
        window.MULBIT_WEATHER = { [q.id]: { point_id: q.id, sky, wind: 3, wave: .5, observed_at: new Date().toISOString() } }; dispatchEvent(new Event('mulbit:weather'));
        await frame(); drawn = 0; await frame(); await frame(); if (!drawn || skyOf(point()) !== sky) out.push(ty);
      }
      return out;
    }, [sky, mode]);
    assert.deepEqual(missing, [], sky + ' ' + mode + ': 캐릭터가 그려져야 함'); assert.deepEqual(p.problems, [], sky + ' ' + mode);
  }
}));
