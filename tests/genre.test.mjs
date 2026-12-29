// 낚시 장르 선택(수역 탭, 바텀시트, 메인 화면 장르 줄, 지도) 검수: node --test tests/genre.test.mjs
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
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
const state = p => p.evaluate(() => { const { played, rev, ...s } = S, copy = JSON.parse(JSON.stringify(s)); delete copy.auto.t; return copy; });
const act = (p, name, val) => p.locator('[data-act="' + name + '"]' + (val == null ? '' : '[data-val="' + val + '"]') + ':visible').first().click();
const vals = (p, q) => p.locator(q).evaluateAll(l => l.map(x => x.dataset.val));
const go = (p, ty, g) => p.evaluate(([ty, g]) => { stop(); S.pt = DB.points.find(q => q.ty === ty).id; S.genre = g; paint(); }, [ty, g]);
const calm = p => p.evaluate(() => { stop(); phase = 'caught'; enter = clock + 1e6; }); // 자동 캐스팅을 멈춰 저장 상태를 비교
const gone = p => p.waitForSelector('.bSheet', { state: 'detached' });
const TABS = { fresh: ['*fresh', 'D', 'U', 'Wr'], land: ['*land', 'F', 'Wo', 'L', 'G'], boat: ['*boat', 'B', 'T', 'J', 'L', 'F'] };

test('상점 민물·바다·선상 탭: 현재 장르로 시작, 권역마다 장르 목록이 바뀌고 마지막 선택을 기억, 상태는 그대로', () => game({}, async p => {
  await go(p, '강', 'U'); await calm(p); const was = await state(p); await p.evaluate(() => show('shop', 'rod'));
  assert.equal(await p.locator('#sheet [data-k=genre]').count(), 0, '장르 드롭다운 없음'); assert.equal(await p.locator('[data-k=sort]').count(), 1, '정렬 드롭다운은 유지');
  assert.deepEqual(await vals(p, '.gWater .on, .gTabs .on'), ['fresh', 'U']); assert.deepEqual(await vals(p, '.gWater button'), ['fresh', 'land', 'boat']); assert.deepEqual(await vals(p, '.gTabs button'), TABS.fresh); assert.deepEqual(await vals(p, '.gTabs .now'), ['U']);
  await act(p, 'kZone', 'boat'); assert.deepEqual(await vals(p, '.gTabs button'), TABS.boat); await act(p, 'kGenreTab', 'L'); assert.deepEqual(await vals(p, '.gWater .on, .gTabs .on'), ['boat', 'L']); await act(p, 'kZone', 'land'); assert.deepEqual(await vals(p, '.gTabs button'), TABS.land); assert.deepEqual(await vals(p, '.gTabs .on'), ['*land']); await act(p, 'kGenreTab', 'G'); assert.match(await p.locator('.kNow').textContent(), /에깅 낚싯대/);
  await act(p, 'kZone', 'fresh'); assert.deepEqual(await vals(p, '.gTabs .on'), ['U']); await act(p, 'kGenreTab', 'D'); await act(p, 'kZone', 'land'); assert.deepEqual(await vals(p, '.gTabs .on'), ['G']); await act(p, 'kZone', 'fresh'); assert.deepEqual(await vals(p, '.gTabs .on'), ['D']);
  await act(p, 'kKind', 'reel'); assert.match(await p.locator('.kNoReel').textContent(), /릴이 필요 없어요/); await act(p, 'kKind', 'line'); assert.equal(await p.locator('.gWater,.gTabs').count(), 0); assert.deepEqual(await vals(p, '[data-act=kMat]'), ['', 'PE', '카본', '나일론']);
  await act(p, 'kKind', 'cool'); assert.equal(await p.locator('.gWater,.gTabs').count(), 0); assert.deepEqual(await state(p), was);
}));

test('가방 수역별 장르 필터: 보유한 장비만, 장르에 맞게', () => game({}, async p => {
  await calm(p); await p.evaluate(() => { S.own.rod.push(1002, 1023); show('gear', 'rod'); }); const was = await state(p);
  const ids = () => p.locator('.kItem').evaluateAll(l => l.map(x => +x.dataset.val).sort((a, b) => a - b));
  for (const w of ['fresh', 'land', 'boat']) { await act(p, 'kZone', w); for (const key of TABS[w]) { await act(p, 'kGenreTab', key).catch(() => {}); const want = await p.evaluate(key => K.rod.filter(a => S.own.rod.includes(a.id) && (key[0] === '*' ? zoneKeys(key.slice(1)).some(x => a.fit.includes(x[0])) : a.fit.includes(key[0]))).map(a => a.id).sort((a, b) => a - b), key); assert.deepEqual(await ids(), want, key); assert.ok(want.length); } }
  await act(p, 'kKind', 'line'); await act(p, 'kMat', '카본'); assert.deepEqual(await ids(), []); await act(p, 'kMat', 'PE'); assert.deepEqual(await ids(), [0]); assert.deepEqual(await state(p), was);
}));

test('원투낚시: 민물과 바다 양쪽에 있고 낚싯대·릴은 공용, 미끼는 수역별', () => game({}, async p => {
  await calm(p); const list = async key => { await act(p, 'kZone', key[1] === 'r' ? 'fresh' : 'land'); await act(p, 'kGenreTab', key).catch(() => {}); return (await vals(p, '.kItem')).sort(); };
  for (const kind of ['rod', 'reel']) { await p.evaluate(k => show('shop', k), kind); assert.deepEqual(await list('Wr'), await list('Wo'), kind); await act(p, 'close'); }
  await p.evaluate(() => show('shop', 'bait')); assert.deepEqual([await list('Wr'), await list('Wo')], [['43', '44'], ['0', '1', '2', '3', '4', '5']]);
  await act(p, 'kKind', 'cool'); await act(p, 'kGroup'); await act(p, 'kKind', 'rod'); await list('Wo'); await p.evaluate(() => { S.gold = 1e6; refresh(); gearAct('kPick', '1031'); }); await act(p, 'kBuyWear'); const s = await state(p); assert.deepEqual([s.sets.Wr.rod, s.sets.Wo.rod, s.genre], [1031, 1031, 'D']);
}));

test('전체: 수역의 관련 상품이 빠짐없이 한 번씩만, 맞는 장르에 장착', () => game({}, async p => {
  await calm(p);
  for (const kind of ['rod', 'reel', 'bait']) for (const w of ['fresh', 'land', 'boat']) {
    const r = await p.evaluate(([kind, w]) => { closeSheet(); show('shop', kind); gearAct('kGenreTab', '*' + w); const got = [...document.querySelectorAll('.kItem')].map(x => +x.dataset.val), gs = zoneKeys(w).map(x => x[0]).filter(g => kind !== 'reel' || g !== 'D');
      return { got: got.slice().sort((a, b) => a - b), want: K[kind].filter(a => kind === 'bait' ? a.water === (w === 'fresh' ? 'r' : 'o') && gs.some(g => a.g.includes(g)) : gs.some(g => a.fit.includes(g))).map(a => a.id).sort((a, b) => a - b), dup: got.length - new Set(got).size }; }, [kind, w]);
    assert.equal(r.dup, 0); assert.deepEqual(r.got, r.want, kind + w);
  }
  const was = await state(p); await p.evaluate(() => { S.gold = 1e6; closeSheet(); show('shop', 'rod'); gearAct('kZone', 'boat'); gearAct('kPick', '1062'); }); assert.match(await p.locator('#kDrawer').textContent(), /적용할 낚시법 · 타이라바/); await act(p, 'kBuyWear');
  const s = await state(p); assert.equal(s.sets.T.rod, 1062); assert.equal(s.genre, was.genre); for (const k of Object.keys(s.sets)) if (k !== 'T') assert.deepEqual(s.sets[k], was.sets[k], k);
}));

test('내 정보 바텀시트: 닫기·바깥 터치·아래로 끌기·Esc로 닫히고 초점이 돌아옴', () => game({}, async p => {
  await calm(p); await p.evaluate(() => show('profile')); const was = await state(p), open = async () => { await p.click('.kGenre button'); await p.waitForTimeout(260); assert.equal(await p.locator('.bBox').getAttribute('aria-modal'), 'true'); assert.equal(await p.evaluate(() => $('veil').inert), true); };
  await open(); assert.deepEqual(await vals(p, '.gCell'), [...TABS.fresh.slice(1), ...TABS.land.slice(1), 'B', 'T', 'J']); assert.equal(await p.locator('.gCell img').count(), 10); await p.locator('.bBox header button').click(); await gone(p);
  await open(); await p.mouse.click(195, 12); await gone(p);
  await open(); await p.keyboard.press('Escape'); await gone(p); assert.equal(await p.evaluate(() => page), 'profile', 'Esc는 선택창만 닫음');
  await open(); const b = await p.locator('.bBox header').boundingBox(); await p.mouse.move(120, b.y + 20); await p.mouse.down(); await p.mouse.move(120, b.y + 40); await p.mouse.up(); assert.equal(await p.locator('.bSheet:not(.out)').count(), 1, '조금 끌면 그대로');
  await p.mouse.move(120, b.y + 20); await p.mouse.down(); await p.mouse.move(120, b.y + 160, { steps: 4 }); await p.mouse.up(); await gone(p);
  assert.equal(await p.evaluate(() => document.activeElement.dataset.act), 'genreSheet'); assert.equal(await p.evaluate(() => $('veil').inert), false); assert.deepEqual(await state(p), was);
}));

test('장르 미리보기와 취소는 무변경, 적용해야 바뀜, 이곳에서 안 되는 장르는 낚시터 안내', () => game({}, async p => {
  await calm(p); await p.evaluate(() => show('profile')); const was = await state(p); await p.click('.kGenre button');
  assert.ok(await p.locator('[data-act=gApply]').isDisabled()); for (const key of ['U', 'L', 'Wo', 'Wr']) { await act(p, 'gSelect', key); assert.deepEqual(await vals(p, '.gCell.on'), [key]); assert.equal(await p.locator('[data-act=gApply]').isDisabled(), ['L', 'Wo'].includes(key), key); } assert.deepEqual(await state(p), was);
  await p.keyboard.press('Escape'); await gone(p); assert.deepEqual(await state(p), was);
  await p.click('.kGenre button'); await act(p, 'gSelect', 'U'); await act(p, 'gApply'); await gone(p); const s = await state(p); assert.equal(s.genre, 'U'); assert.deepEqual(s.sets, was.sets); assert.match(await p.locator('.kGenre').textContent(), /민물 루어/);
  await p.click('.kGenre button'); await act(p, 'gSelect', 'G'); assert.match(await p.locator('.bFoot').textContent(), /할 수 없어요/); await act(p, 'gPlaces'); const r = await p.evaluate(() => [page, mapPoints().length, mapPoints().every(q => methods(q).includes('G'))]); assert.equal(r[0], 'places'); assert.ok(r[1] > 20 && r[2]);
}));

test('현재 위치 기반 장르: 170곳 모두 기존 목록과 같고, 개수에 맞춰 배치', () => game({}, async p => {
  const r = await p.evaluate(() => DB.points.map(q => { const all = q.sea === 'I' ? 'DUW' : q.ty === '선상' ? 'BTJLF' : 'WFLG', old = [...all].filter(g => DB.fish.some(f => eligible(q, f, g))).join(''); return [old === methods(q).join(''), old.length === genresAt(q).length]; })); assert.equal(r.length, 170); assert.ok(r.every(x => x[0] && x[1]));
  const rows = () => p.locator('#genreBar button').evaluateAll(l => new Set(l.map(x => Math.round(x.getBoundingClientRect().top))).size);
  for (const [ty, g, want, quick] of [['강', 'D', ['D', 'U', 'Wr'], 3], ['방파제', 'F', ['F', 'Wo', 'L', 'G'], 4], ['선상', 'B', ['B', 'T', 'J', 'L', 'F'], 0]]) {
    await go(p, ty, g); assert.equal(await p.locator('#genreBar .gBtns button').count(), quick, '좁으면 현재 장르만'); if (quick) { assert.deepEqual(await vals(p, '#genreBar .gBtns button'), want); assert.deepEqual(await vals(p, '#genreBar .now'), [g]); } else assert.match(await p.locator('.gOne').textContent(), /외수질/);
    assert.equal(await rows(), 1); await act(p, 'genreSheet'); assert.deepEqual(await vals(p, '.gCell'), want); await p.keyboard.press('Escape'); await gone(p);
  }
  await go(p, '강', 'D'); await calm(p); const inv = await p.evaluate(() => JSON.stringify(S.inv)); await act(p, 'genrePick', 'U'); assert.equal((await state(p)).genre, 'U', '한 번에 전환'); assert.equal(await p.locator('.bSheet').count(), 0); assert.equal(await p.evaluate(() => JSON.stringify(S.inv)), inv);
  await act(p, 'genreSheet'); await act(p, 'gFold'); assert.equal(await p.locator('#genreBar .gBtns').count(), 0); await p.keyboard.press('Escape'); await gone(p); assert.match(await p.locator('.gOne').textContent(), /민물 루어/); await p.click('.gOne'); assert.deepEqual(await vals(p, '.gCell'), ['D', 'U', 'Wr'], '접힌 버튼으로 열어도 이곳 장르만'); await act(p, 'gFold'); await p.keyboard.press('Escape'); await gone(p); assert.equal(await p.locator('#genreBar .gBtns').count(), 1);
  await p.evaluate(() => { const old = methods; methods = () => ['U']; renderGenreBar(); methods = old; }); assert.equal(await p.locator('#genreBar .gBtns').count(), 0, '한 가지뿐이면 현재 장르만'); assert.equal(await p.locator('.gOne').count(), 1);
}));

test('낚시터 이동 뒤 장르 줄 갱신', () => game({}, async p => {
  assert.deepEqual(await vals(p, '#genreBar .gBtns button'), ['D', 'U', 'Wr']); await p.evaluate(() => { show('places'); mapSelect('yh'); }); await act(p, 'pickG', 'L'); await p.click('#moveBtn');
  const s = await state(p); assert.deepEqual([s.pt, s.genre], ['yh', 'L']); assert.deepEqual(await vals(p, '#genreBar .gBtns button'), ['F', 'Wo', 'L', 'G']); assert.deepEqual(await vals(p, '#genreBar .now'), ['L']); await p.evaluate(() => show('shop', 'rod')); assert.deepEqual(await vals(p, '.gWater .on, .gTabs .on'), ['land', 'L']);
}));

test('장비·미끼 부족: 바로 바꾸지 않고 안내하며 상점의 해당 화면으로 연결', () => game({}, async p => {
  await calm(p); await p.evaluate(() => { S.inv[45] = 0; S.inv[44] = 4; paint(); }); const was = await state(p); assert.equal(await p.locator('#genreBar .warn').count(), 1 + (await p.evaluate(() => genreState('Wr').code !== 'ok' ? 1 : 0)));
  await act(p, 'genrePick', 'U'); assert.deepEqual(await state(p), was); assert.match(await p.locator('.bFoot').textContent(), /꼬리 웜.*떨어졌어요/s); await act(p, 'gShop', 'bait'); assert.deepEqual(await p.evaluate(() => [page, gearTab, kView().key, kPicked]), ['shop', 'bait', 'U', 45]); assert.ok(await p.locator('#kN').isVisible()); await p.evaluate(() => closeSheet());
  await p.evaluate(() => { S.own.rod = S.own.rod.filter(i => !get('rod', i).fit.includes('U')); paint(); }); await act(p, 'genrePick', 'U'); assert.match(await p.locator('.bFoot').textContent(), /낚싯대.*없어요/); assert.ok(await p.locator('[data-act=gApply]').isDisabled()); assert.equal(await p.locator('.gCell.gear').count(), 1); assert.deepEqual(await vals(p, '.gCell'), ['D', 'U', 'Wr']);
  await act(p, 'gShop', 'rod'); assert.deepEqual(await p.evaluate(() => [page, gearTab, kView().key, S.genre]), ['shop', 'rod', 'U', 'D']);
  await p.evaluate(() => { closeSheet(); show('places'); mapGenre = 'U'; mapInfo(); }); await act(p, 'mapShop'); assert.deepEqual(await p.evaluate(() => [page, gearTab, kView().key]), ['shop', 'rod', 'U']); await act(p, 'back'); assert.equal(await p.evaluate(() => page), 'places');
}));

test('캐스팅 중에 전환하면 쓴 미끼는 돌아오지 않고, 파이팅·랜딩 중에는 변경 불가, 자동 낚시는 이어짐', () => game({}, async p => {
  const bait = await p.evaluate(() => { stop(); const n = S.inv[42]; cast(); return n; }); await act(p, 'genrePick', 'U'); let s = await state(p); assert.equal(s.genre, 'U'); assert.equal(s.inv[42], bait - 1); assert.deepEqual([s.fails.cancel, s.miss], [1, 1], '걷은 투척은 한 번만 기록'); assert.equal(s.mode, 'auto');
  await p.waitForFunction(() => ['cast', 'wait'].includes(phase)); await p.evaluate(() => genreSheet()); const held = await p.evaluate(() => [paused, phase, clock]); await p.waitForTimeout(300); assert.deepEqual(await p.evaluate(() => [paused, phase, clock]), held, '선택창이 열린 동안 멈춤'); await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => paused), false);
  for (const ph of ['fight', 'haul']) {
    const r = await p.evaluate(ph => { stop(); paused = true; catchObj = roll(); change(ph); const snap = () => JSON.stringify([S.genre, S.sets, S.inv, phase]), a = snap(); genreAct('genrePick', 'D'); gearAct('kUse', 'D'); genreSheet('D'); const off = document.querySelector('[data-act=gApply]').disabled; genreAct('gApply'); return { same: a === snap(), off, say: $('notice').textContent }; }, ph);
    assert.ok(r.same && r.off, ph); assert.match(r.say, /마친 뒤/);
  }
}));

test('지도 미리보기: 장르를 눌러도 위치·장르·장비는 그대로, 이동해야 바뀜', () => game({}, async p => {
  await calm(p); const was = await state(p); await p.evaluate(() => { show('places'); mapSelect('yh'); });
  for (const key of ['F', 'Wo', 'L', 'G']) { await act(p, 'pickG', key); assert.deepEqual(await vals(p, '#pointInfo .gBtns .on'), [key]); } await p.evaluate(() => { mapMore = true; mapInfo(); }); assert.deepEqual(await state(p), was);
  await act(p, 'close'); assert.deepEqual([(await state(p)).pt, (await state(p)).genre], [was.pt, was.genre]);
  await act(p, 'places'); await act(p, 'pickG', 'U'); assert.equal((await state(p)).genre, 'D', '지금 있는 곳에서도 미리보기'); await act(p, 'move', 'U'); assert.equal((await state(p)).genre, 'U');
}));

test('어종별 확률: 지도 막대가 실제 확률과 같고, 막대그래프와 % 표시 유지, 추천 미끼', () => game({}, async p => {
  await calm(p); await p.evaluate(() => { S.sets.L.bait = 16; S.inv[16] = 3; show('places'); mapSelect('yh'); }); await act(p, 'pickG', 'L'); if (await p.locator('[data-act=mapOdds]').count()) await act(p, 'mapOdds');
  const r = await p.evaluate(() => { const o = odds(byPt.get('yh'), 'L', get('bait', 16)); return { want: o.map(({ f, p }) => [f.name, +(100 * p / o[0].p).toFixed(2), (p < .01 ? '<0.01' : p.toFixed(2)) + '%']), got: [...document.querySelectorAll('#mapOdds .odds')].map(x => [x.querySelector('button').textContent, +parseFloat(x.querySelector('i').style.width).toFixed(2), x.querySelector('b').textContent]), sum: o.reduce((n, x) => n + x.p, 0), best: bestBait(byPt.get('yh'), 'L'), all: K.bait.filter(a => a.g.includes('L')).map(a => odds(byPt.get('yh'), 'L', a).reduce((n, x) => n + (a.tb[x.f.name] ? x.p : 0), 0)) }; });
  assert.ok(r.got.length > 5); assert.deepEqual(r.got, r.want); assert.ok(Math.abs(r.sum - 100) < 1e-6); assert.ok(Math.abs(r.best.share - Math.max(...r.all)) < 1e-6); assert.match(await p.locator('.mapBaits').textContent(), /메탈바이브보유 3개/);
}));

test('화면: 네 가지 크기에서 가로 넘침·글자 잘림·작은 터치 영역 없음', async () => {
  await Promise.all([[320, 640], [375, 667], [390, 844], [430, 932]].map(([width, height]) => game({ width, height }, async p => {
    const bad = await p.evaluate(() => {
      const out = [], check = (name, root) => { for (const x of document.querySelectorAll(root + ' *')) { const r = x.getBoundingClientRect(); if (!r.width || x.closest('.sr,.face')) continue;
        if (r.right > innerWidth + .5 || r.left < -.5) out.push(name + ' 넘침 ' + x.outerHTML.slice(0, 80)); if (x.matches('button,select') && (r.height < 43.5 || r.width < 43.5)) out.push(name + ' 작음 ' + x.outerHTML.slice(0, 80));
        if (x.matches('.gTabs span,.gBtns span,.gWater span,.gCell b,.gCell small,.kNow b,.kNow>span,.gOne b')) { const g = document.createRange(); g.selectNodeContents(x); const b = x.closest('button,.kNow').getBoundingClientRect(), t = g.getBoundingClientRect(); if (t.width && (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow === 'hidden' || t.right > b.right + .5 || t.left < b.left - .5)) out.push(name + ' 잘림 ' + x.textContent); } } };
      for (const [ty, g] of [['강', 'U'], ['방파제', 'F'], ['선상', 'B']]) {
        closeSheet(); stop(); S.pt = DB.points.find(q => q.ty === ty).id; S.genre = g; paint(); check('메인 ' + ty, '#dock'); const f = $('field').getBoundingClientRect(); if (f.height < innerHeight * .5) out.push('풍경이 절반보다 작음 ' + ty + f.height);
        for (const pg of ['shop', 'gear']) for (const k of ['rod', 'reel', 'line', 'bait', 'cool']) { closeSheet(); show(pg, k); check(pg + k + g, '#sheet'); if (k !== 'line' && k !== 'cool') for (const w of ['fresh', 'land', 'boat']) { gearAct('kZone', w); check(pg + k + w, '#sheet'); } }
        closeSheet(); show('places'); check('지도 ' + ty, '#pointInfo'); closeSheet(); genreSheet(); document.querySelector('.bBox').getAnimations().forEach(a => a.finish()); check('선택창 ' + ty, '.bSheet'); if (document.querySelector('.bFoot').getBoundingClientRect().bottom > innerHeight + 1) out.push('적용 버튼이 화면 밖'); sheetClose();
      }
      return [...new Set(out)].slice(0, 12);
    });
    assert.deepEqual(bad, [], width + 'x' + height);
  })));
});

test('기존 저장 데이터: 이전 저장본을 열고 장르를 바꿔도 소유·돈·세팅이 유지되고 저장본에 새 항목이 없음', () => game({}, async p0 => {
  const save = await p0.evaluate(() => { const s = fresh(); Object.assign(s, { nick: '테스트', gold: 98765, lv: 9, snd2: 1, vib: true, fav: ['rod-1003'] }); s.own.rod.push(1003, 1031); s.sets.U.rod = 1003; s.sets.Wr.rod = s.sets.Wo.rod = 1031; s.inv[45] = 321; return s; });
  await game({ save }, async p => {
    await calm(p); const s = await state(p); for (const k of ['gold', 'lv', 'sets', 'fav', 'pt', 'genre']) assert.deepEqual(s[k], save[k], k); assert.equal(s.inv[45], 321);
    await p.evaluate(() => show('shop', 'rod')); await act(p, 'kZone', 'boat'); await act(p, 'kGenreTab', 'T'); await p.evaluate(() => { closeSheet(); stop(); genreApply('U'); });
    const saved = await p.evaluate(k => JSON.parse(localStorage.getItem(k)), SAVE_KEY); assert.equal(saved.genre, 'U'); assert.equal(saved.sets.U.rod, 1003); assert.deepEqual(Object.keys(saved).filter(k => !(k in save) && k !== 'rev'), []); assert.ok(await p.evaluate(() => valid(S)));
  });
}));

test('새 장르: 공통 자료에 등록하면 상점·선택창·메인·지도에 나오고 이전 저장본도 열림', () => game({}, async p0 => {
  const save = await state(p0), edit = html => html.replace('function spriteURL(', "for(const f of DB.fish)if(f.gen.includes('U'))f.gen+='Y';for(const a of DB.gear.rod)if(a.fit.includes('U'))a.fit+='Y';DB.gear.bait.find(a=>a.id===45).g+='Y';\nfunction spriteURL(").replace('const DB={', "GENRES.Y={name:'플라이낚시',short:'플라이',water:'r',reels:'sm',at:{fresh:4}};\nconst DB={");
  await game({ save, patch: { file: 'game.html', edit } }, async p => {
    assert.equal((await state(p)).gold, save.gold); assert.ok((await state(p)).sets.Y); assert.deepEqual(await vals(p, '#genreBar .gBtns button'), ['D', 'U', 'Wr', 'Y']); await act(p, 'genrePick', 'Y'); assert.equal((await state(p)).genre, 'Y');
    await p.evaluate(() => show('shop', 'rod')); assert.ok((await vals(p, '.gTabs button')).includes('Y')); assert.equal(await p.locator('.kItem').count(), 5); await act(p, 'close'); await act(p, 'places'); assert.ok((await vals(p, '#pointInfo .gBtns button')).includes('Y')); await p.evaluate(() => { closeSheet(); genreSheet(); }); assert.ok((await vals(p, '.gCell')).includes('Y'));
  });
}));
