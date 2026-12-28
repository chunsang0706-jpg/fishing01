// 메인 채비 4칸, 자동 파이팅 게이지, 상점의 노란 경로와 3개 권역 검수: node --test tests/main.test.mjs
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
const act = (p, name, val) => p.locator('[data-act="' + name + '"]' + (val == null ? '' : '[data-val="' + val + '"]') + ':visible').first().click();
const vals = (p, q) => p.locator(q).evaluateAll(l => l.map(x => x.dataset.val));
const calm = p => p.evaluate(() => { stop(); phase = 'caught'; enter = clock + 1e6; });
const go = (p, ty, g) => p.evaluate(([ty, g]) => { stop(); S.pt = DB.points.find(q => q.ty === ty).id; S.genre = g; paint(); }, [ty, g]);
const rigText = p => p.evaluate(() => ['rod', 'reel', 'line', 'bait'].map(k => $(k + 'Btn').textContent));

test('채비 4칸: 실제 세팅만 보여주고 장르·장비·캐스팅·소진·이동·복원에 바로 갱신', () => game({}, async p => {
  await calm(p); let t = await rigText(p); assert.match(t[0], /낚싯대청류/); assert.match(t[1], /릴필요 없음/); assert.match(t[2], /줄PE 1호/); assert.match(t[3], /미끼×\d+콩떡밥/); assert.ok(await p.locator('#reelBtn').isDisabled());
  await p.evaluate(() => { show('shop', 'rod'); gearAct('kZone', 'boat'); gearAct('kGenreTab', 'T'); gearAct('kPick', '1062'); }); assert.deepEqual(await rigText(p), t, '상점 미리보기는 섞이지 않음'); await p.evaluate(() => closeSheet());
  await calm(p); await act(p, 'genrePick', 'U'); t = await rigText(p); assert.match(t[0], /리버 스타트/); assert.match(t[1], /릴리버/); assert.match(t[3], /꼬리 웜/);
  await p.evaluate(() => { S.gold = 1e6; show('shop', 'line'); kTrade('line', 6, true, true); closeSheet(); }); assert.match((await rigText(p))[2], /PE 1\.5호/);
  const n = await p.evaluate(() => { stop(); const n = stock(); cast(); return n; }); assert.ok((await rigText(p))[3].includes('×' + (n - 1)));
  await p.evaluate(() => { withdraw(); S.inv[rig('bait').id] = 0; paint(); }); assert.match((await rigText(p))[3], /소진/); await p.click('#baitBtn'); assert.equal(await p.evaluate(() => page + gearTab), 'shopbait'); await act(p, 'refill'); await p.evaluate(() => closeSheet()); assert.match((await rigText(p))[3], /×(10|9)/);
  await calm(p); for (const k of ['rod', 'reel', 'line', 'bait']) { await p.click('#' + k + 'Btn'); assert.equal(await p.evaluate(() => page + gearTab), 'gear' + k); await p.evaluate(() => closeSheet()); }
  await go(p, '방파제', 'F'); assert.match((await rigText(p))[0], /블루 파도/);
  await p.evaluate(() => { const s = fresh(); s.nick = '테스트'; s.genre = 'W'; s.inv[43] = 7; s.inv[s.sets.Wr.bait] = 12345; applyCloudSave(s); }); t = await rigText(p); assert.match(t[0], /샌드 캐스터/); assert.match(t[3], /×1\.2만/); assert.match(await p.locator('#baitBtn').getAttribute('aria-label'), /12,34[45]개/);
}));

test('배치: 자동·수동, 대낚시·릴 장르·긴 이름·소진·선상에서 4칸과 모드가 겹치거나 잘리지 않음, 글자 200%·낮은 화면 포함', async () => {
  await Promise.all([[320, 640], [375, 667], [390, 844], [430, 932], [844, 390]].map(([width, height]) => game({ width, height }, async p => {
    const bad = await p.evaluate(() => {
      const out = [], app = $('app').getBoundingClientRect();
      for (const big of ['', '30px']) for (const mode of ['auto', 'manual']) for (const [ty, g, set] of [['강', 'D'], ['강', 'U'], ['방파제', 'W', 'long'], ['방파제', 'L', 'none'], ['선상', 'B']]) {
        document.documentElement.style.fontSize = big; stop(); if (S.mode !== mode) chooseMode(); S.pt = DB.points.find(q => q.ty === ty).id; S.genre = g;
        if (set === 'long') { S.own.rod.push(1034); S.own.line.push(101); Object.assign(S.sets.Wo, { rod: 1034, line: 101, bait: 7 }); S.inv[7] = 12345; } if (set === 'none') S.inv[rig('bait').id] = 0;
        paint(); const at = [big, mode, ty, g].join(' '), l = [...document.querySelectorAll('#dock button')].filter(x => x.offsetParent);
        const box = l.map(x => x.getBoundingClientRect()); if (['rodBtn', 'reelBtn', 'lineBtn', 'baitBtn', 'mode'].some(id => !$(id).offsetParent)) out.push(at + ' 안 보임'); if (mode === 'manual' && !$('action').offsetParent) out.push(at + ' 챔질 없음');
        l.forEach((x, i) => { const r = box[i]; if (r.width < 43.5 || r.height < 43.5) out.push(at + ' 작음 ' + x.outerHTML.slice(0, 60)); if (r.right > app.right + .5 || r.left < app.left - .5 || r.bottom > app.bottom + .5) out.push(at + ' 밖 ' + x.id);
          box.forEach((q, j) => { if (j > i && r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) out.push(at + ' 겹침 ' + x.id + l[j].id); });
          for (const y of x.querySelectorAll('.rgK,.rgK em,b i,b,span')) { const b = y.getBoundingClientRect(); if (b.right > r.right + .5 || b.bottom > r.bottom + 1 || y.matches('.rgK') && y.scrollWidth > y.clientWidth + 1 || y.matches('#rig b') && y.scrollHeight > y.clientHeight + 2) out.push(at + ' 잘림 ' + y.textContent); } });
      }
      return [...new Set(out)].slice(0, 15);
    });
    assert.deepEqual(bad, [], width + 'x' + height);
  })));
});

test('모드 버튼: 장르가 바뀌어도 같은 자리, 누르면 할 동작을 표시하고 상태는 문구로', () => game({}, async p => {
  const at = () => p.locator('#mode').evaluate(x => { const r = x.getBoundingClientRect(); return [r.left, r.width]; }); const was = await at();
  for (const [ty, g] of [['강', 'U'], ['방파제', 'G'], ['선상', 'T']]) { await go(p, ty, g); assert.deepEqual(await at(), was); }
  assert.equal(await p.locator('#modeLabel').textContent(), '수동낚시'); assert.match(await p.locator('#hint').textContent(), /^자동낚시/); await p.click('#mode'); assert.equal(await p.locator('#modeLabel').textContent(), '자동낚시'); assert.match(await p.locator('#hint').textContent(), /^수동/);
  assert.ok(await p.locator('#action').isVisible()); assert.ok(await p.locator('#rig').isVisible());
}));

test('전체 장르: 170곳 모두 genresAt과 정확히 같고, 빠른 줄은 그 부분집합', () => game({ width: 430, height: 932 }, async p => {
  const bad = await p.evaluate(() => { const out = [], keys = q => [...document.querySelectorAll(q)].map(x => x.dataset.val).join(); for (const q of DB.points) { stop(); S.pt = q.id; S.genre = methods(q)[0]; paint(); const want = genresAt(q); genreAct('genreSheet'); if (keys('.gCell') !== want.join()) out.push(q.n); sheetClose(); if (!keys('#genreBar .gBtns button').split(',').every(k => !k || want.includes(k))) out.push(q.n + ' 빠른 줄'); } return out; });
  assert.deepEqual(bad, []);
  const none = await p.evaluate(() => { const old = methods; methods = () => []; genreSheet(); const r = [document.querySelectorAll('.gCell').length, document.querySelector('.bFoot').textContent]; sheetClose(); methods = old; return r; }); assert.equal(none[0], 0); assert.match(none[1], /지도에서 낚시터 고르기/);
  // 선택창을 연 뒤 장소가 바뀌면 적용 직전에 다시 확인
  assert.equal(await p.evaluate(() => { stop(); S.pt = 'river0'; S.genre = 'D'; paint(); genreSheet(); gPick = 'U'; S.pt = 'yh'; S.genre = 'F'; genreAct('gApply'); return S.genre; }), 'F');
}));

test('노란 경로: 장비·낚싯대·바다·에깅 네 버튼이 같은 노란 배경, 루어로 바꾸면 에깅만 돌아감, 가방도 같음', () => game({}, async p => {
  await calm(p); await act(p, 'shop'); await act(p, 'kKind', 'bait'); await act(p, 'kGroup'); await act(p, 'kKind', 'rod'); await act(p, 'kZone', 'land'); await act(p, 'kGenreTab', 'G'); await p.mouse.move(2, 2); await p.waitForTimeout(250);
  const look = q => p.locator(q).evaluate(x => { const c = getComputedStyle(x); return [c.backgroundColor, c.color, x.textContent]; }), rgb = s => s.match(/\d+/g).slice(0, 3).map(Number), lum = s => { const [r, g, b] = rgb(s).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const path = ['.kGroups .on', '.kKinds .on', '.gWater .on', '.gTabs .on'], seen = []; for (const q of path) { assert.equal(await p.locator(q).count(), 1); seen.push(await look(q)); }
  assert.deepEqual(seen.map(x => x[2]), ['장비', '낚싯대', '바다', '에깅']); assert.equal(new Set(seen.map(x => x[0] + x[1])).size, 1); assert.equal(seen[0][0], 'rgb(255, 207, 90)'); assert.ok((lum(seen[0][0]) + .05) / (lum(seen[0][1]) + .05) > 7, '글자 대비');
  await act(p, 'kGenreTab', 'L'); await p.mouse.move(2, 2); await p.waitForTimeout(250); assert.notEqual((await look('.gTabs [data-val=G]'))[0], seen[0][0]); for (const q of path) assert.equal((await look(q))[0], seen[0][0], q);
  await act(p, 'kFilter'); await p.keyboard.press('Escape'); assert.deepEqual(await vals(p, '.gWater .on, .gTabs .on'), ['land', 'L']);
  await act(p, 'kMode', 'gear'); assert.equal((await look('.kKinds .on'))[0], seen[0][0]); assert.equal((await look('.gWater .on'))[0], seen[0][0]); await act(p, 'kZone', 'fresh'); await act(p, 'kGenreTab', 'U'); assert.deepEqual(await vals(p, '.gTabs .now'), ['D']); assert.match(await p.locator('.gTabs .now').textContent(), /현재/); assert.equal((await look('.gTabs [data-val=U]'))[0], seen[0][0]); assert.notEqual((await look('.gTabs .now'))[0], seen[0][0], '현재 장르는 표식만');
}));

// 자동 파이팅: 저절로 도는 화면을 멈추고 게임 시계를 직접 움직입니다.
const fight = (p, big = true) => p.evaluate(big => { paused = true; stop(); if (S.mode !== 'auto') chooseMode(); catchObj = { ...roll(), id: 0, w: .8, big, semi: false }; change('bite'); while (phase === 'bite') step(.02); return phase; }, big);
const gauge = () => ({ life: parseFloat($('hp').style.width), text: $('hpText').textContent, ten: parseFloat($('pointer').style.left), say: $('advice').textContent });

test('자동 파이팅 게이지: 체력은 100%에서 0%까지 줄기만 하고 텐션은 부드럽게 오르내림, 결과는 한 번', () => game({}, async p => {
  assert.equal(await fight(p, false), 'haul', '일반 어종은 바로 회수'); assert.equal(await fight(p), 'fight');
  const r = await p.evaluate(read => { const gauge = eval('(' + read + ')'), n = S.count, rnd = Math.random; let calls = 0, hauls = 0; Math.random = () => (calls++, rnd()); const old = haul; haul = x => { hauls++; old(x); };
    const f = autoFight, l = [gauge()]; let t = 0; while (phase === 'fight') { step(1 / 42); t += 1 / 42; l.push(gauge()); } const inFight = calls, time = t; while (phase === 'haul') step(.05); for (let i = 0; i < 20; i++) step(.05); Math.random = rnd; haul = old;
    return { l, time, dur: f.dur, inFight, hauls, got: S.count - n, left: autoFight }; }, gauge.toString());
  const { l } = r, at = q => l[Math.round((l.length - 1) * q)]; assert.ok(Math.abs(r.time - r.dur) < .05); assert.equal(l[0].life, 100); assert.equal(l.at(-1).life, 0); assert.ok(Math.abs(at(.5).life - 51) < 2);
  l.forEach((x, i) => { assert.equal(x.text, '체력 ' + Math.round(x.life) + '%'); assert.ok(x.ten >= 0 && x.ten <= 100); if (i) { assert.ok(x.life <= l[i - 1].life); assert.ok(Math.abs(x.ten - l[i - 1].ten) < 6, '갑자기 튀지 않음'); } });
  const d = l.slice(1).map((x, i) => x.ten - l[i].ten); assert.ok(d.some(x => x > .5) && d.some(x => x < -.5)); assert.ok(Math.max(...l.map(x => x.ten)) > 74, '돌진 때 안전 구간 밖'); assert.deepEqual([...new Set(l.map(x => x.say))].sort(), ['물고기 돌진', '자동 제압 중', '텐션 회복'].sort());
  assert.deepEqual([r.inFight, r.hauls, r.got, r.left], [0, 1, 1, null]);
}));

test('자동 파이팅: 멈춤·모드 전환·중단·다음 전투 초기화, 수동 조작 안내 없음', () => game({}, async p => {
  await fight(p); const r = await p.evaluate(async read => { const gauge = eval('(' + read + ')'), out = {}; for (let i = 0; i < 60; i++) step(1 / 42); out.a = gauge(); await new Promise(f => setTimeout(f, 200)); out.b = gauge(); const n = S.count; chooseMode(); out.manual = [phase, !!autoFight, $('action').disabled, $('hint').textContent]; chooseMode(); out.back = [phase, !!autoFight]; step(1 / 42); out.c = gauge();
    while (phase !== 'caught') step(.05); out.got = S.count - n; stop(); out.clear = autoFight; return out; }, gauge.toString());
  assert.deepEqual(r.a, r.b, '멈춘 동안 그대로'); assert.deepEqual(r.manual.slice(0, 3), ['fight', true, true]); assert.doesNotMatch(r.manual[3], /눌러서/); assert.deepEqual(r.back, ['fight', true]); assert.ok(r.c.life < r.a.life); assert.equal(r.got, 1); assert.equal(r.clear, null);
  await fight(p); assert.equal((await p.evaluate(gauge)).life, 100); await p.emulateMedia({ reducedMotion: 'reduce' }); await p.evaluate(() => { paused = false; }); await p.waitForTimeout(900); assert.ok((await p.evaluate(gauge)).life < 95, '동작 줄이기에서도 갱신');
}));

test('수동낚시: 챔질과 텐션 조작이 그대로이고 자동 연출이 섞이지 않음', () => game({}, async p => {
  const r = await p.evaluate(() => { paused = true; stop(); if (S.mode === 'auto') chooseMode(); catchObj = { ...roll(), id: 0, w: .8, big: true }; change('bite'); paused = false; doAction(); const open = !$('action').disabled, auto = autoFight, a = fightData.ten; setPressed(true); for (let i = 0; i < 12; i++) battle(.02); const up = fightData.ten > a; setPressed(false); const b = fightData.ten; for (let i = 0; i < 12; i++) battle(.02); const down = fightData.ten < b; fightData.ten = 99; setPressed(true); for (let i = 0; i < 90 && phase === 'fight'; i++) battle(.05); return { open, auto, up, down, end: phase, say: catchResult }; });
  assert.deepEqual([r.open, r.auto, r.up, r.down, r.end], [true, null, true, true, 'lose']); assert.match(r.say, /줄이 끊어졌어요/);
}));
