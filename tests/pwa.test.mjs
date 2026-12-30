// 자동 로그인, 연결 오류, 저장본 잠금, 서비스 워커, 로딩 검수: node --test tests/pwa.test.mjs
// 진짜 supabase-js를 쓰고 Supabase 서버만 흉내 냅니다. 정적 서버는 Cloudflare처럼 /game.html을 /game으로 옮깁니다.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync, cpSync, mkdtempSync, rmSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as core from '../supabase/functions/auto-fish/core.js';
import { save as makeSave } from './save.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = fileURLToPath(new URL('../261216a', import.meta.url)), tool = fileURLToPath(new URL('../tools/build-pwa.mjs', import.meta.url));
const TOKEN = 'sb-athwcovrfgtaayygdmni-auth-token', KEY = 'mulbit.ko.version1:u1', PW = 'secret-pw-123';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const USER = { id: 'u1', aud: 'authenticated', email: 'tester@example.com', user_metadata: { nick: '테스트', gender: 'f' } };

function site(dir) {
  const hits = [];
  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname, to = { '/index.html': '/', '/game.html': '/game', '/admin.html': '/admin' }[path];
    if (to) { res.writeHead(307, { location: to }); return res.end(); }
    const file = path === '/' ? '/index.html' : extname(path) ? path : path + '.html';
    try { const body = await readFile(join(dir, file)); if (req.method === 'GET') hits.push([path, body.length]); res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'text/plain', 'cache-control': path.startsWith('/img/') ? 'max-age=31536000, immutable' : 'no-cache' }); res.end(body); } catch { res.writeHead(404); res.end(); }
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ url: 'http://localhost:' + server.address().port, hits, close: () => { server.closeAllConnections(); server.close(); } })));
}
const now = () => Math.floor(Date.now() / 1000);
const session = (over = {}, user = USER) => ({ access_token: 'a1', refresh_token: 'r1', token_type: 'bearer', expires_in: 3600, expires_at: now() + 3600, user, ...over });
const cloudSave = (over = {}) => makeSave({ nick: '테스트', rev: 7, tab: 'other', gold: 777777, mode: 'manual', reel3: undefined, gear2: 1, ...over });

// 흉내 낸 Supabase. 값(b.token, b.saves 등)을 바꿔 오류를 만듭니다: 'down'은 연결 끊김, { status, body }는 그 응답
async function backend(context, over = {}) {
  const b = { log: [], row: { data: cloudSave(), updated_at: new Date().toISOString(), played: 100 }, profile: null, user: USER, uploads: [], ...over };
  await context.route('https://athwcovrfgtaayygdmni.supabase.co/**', async r => {
    const q = r.request(), u = new URL(q.url()), path = u.pathname, m = q.method(), head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: head });
    b.log.push(m + ' ' + path + u.search);
    const send = (body, status = 200) => r.fulfill({ status, headers: head, contentType: 'application/json', body: JSON.stringify(body) });
    const rule = b.all || (path.endsWith('/token') ? b.token : path.endsWith('/user') && m === 'GET' ? b.me : path.endsWith('/game_saves') && m === 'GET' ? b.saves : path.endsWith('/auto-fish') ? b.auto : path.endsWith('/logout') ? b.logout : null);
    if (rule === 'down') return r.abort('internetdisconnected');
    if (typeof rule === 'function') return send(rule(q.postDataJSON()));
    if (rule) return r.fulfill({ status: rule.status, headers: head, contentType: rule.type || 'application/json', body: rule.body || '{}' });
    if (path.endsWith('/token')) return send(session({ access_token: 'a2', refresh_token: 'r2' }, b.user));
    if (path.endsWith('/user')) { if (m === 'PUT') b.user = { ...b.user, user_metadata: { ...b.user.user_metadata, ...q.postDataJSON().data } }; return send(b.user); }
    if (path.endsWith('/logout')) return r.fulfill({ status: 204, headers: head });
    if (path.endsWith('/game_saves')) { if (m === 'POST') { b.uploads.push(q.postDataJSON()); return send(null, 201); } return send(b.row ? [b.row] : []); }
    if (path.endsWith('/profiles')) { if (m === 'POST') { b.profile = q.postDataJSON(); return send(null, 201); } return send(b.profile ? [b.profile] : []); }
    if (path.endsWith('/nick_available')) return send(true);
    if (path.endsWith('/auto-fish')) return send({}, 404);
    return send([]);
  });
  return b;
}
let web, browser; before(async () => { web = await site(root); browser = await chromium.launch(); }); after(async () => { await browser.close(); web.close(); });
// 어느 페이지에 몇 번 갔는지, 로그인 입력 화면이 한 번이라도 그려졌는지 기록합니다.
async function watch(context) {
  const seen = { forms: 0, pages: [] };
  await context.exposeBinding('__form', () => { seen.forms++; });
  await context.addInitScript(() => { const look = () => { const f = document.getElementById('forms'); if (f && f.getClientRects().length) window.__form(); requestAnimationFrame(look); }; look(); });
  return seen;
}
async function open(opts = {}, run) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR', serviceWorkers: opts.sw ? 'allow' : 'block' });
  try {
    const seen = await watch(context), b = await backend(context, opts.back), page = await context.newPage(); page.setDefaultTimeout(12000);
    page.on('framenavigated', f => seen.pages.push(new URL(f.url()).pathname)); page.on('pageerror', e => assert.fail(String(e)));
    if (opts.store) await context.addInitScript(({ store }) => { if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1'); for (const k in store) localStorage.setItem(k, typeof store[k] === 'string' ? store[k] : JSON.stringify(store[k])); }, { store: opts.store });
    if (!opts.wait) await page.goto((opts.url || web.url) + (opts.path || '/'));
    await run({ page, b, seen, context });
  } finally { await context.close(); }
}
const playing = page => page.waitForFunction(() => { try { return location.pathname.startsWith('/game') && !window.mulbitLock && !document.getElementById('cloudWait') && !!S; } catch { return false; } });
const stored = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), TOKEN);
const IN = { [TOKEN]: session() };

test('자동 진입: 저장된 로그인이 있으면 로그인 화면을 한 번도 보이지 않고 게임으로 들어가며 뒤로 가기 기록을 남기지 않음', () => open({ store: IN }, async ({ page, seen }) => {
  await playing(page); assert.equal(seen.forms, 0); assert.equal(await page.evaluate(() => S.gold), 777777); assert.ok(await page.evaluate(() => history.length) <= 2);
}));

test('첫 로그인: 게임으로 들어가고, 비밀번호는 저장소 어디에도 없음', () => open({}, async ({ page }) => {
  await page.locator('#email').fill('tester@example.com'); await page.locator('#password').fill(PW); await page.locator('#submit').click(); await playing(page);
  const all = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])); assert.ok(!all.includes(PW)); assert.ok((await stored(page)).refresh_token);
}));

test('신규 가입자: 아이디·성별 설정을 거친 뒤 들어가고, 다른 기기에서 정한 계정은 바로 들어감', async () => {
  const bare = { ...USER, user_metadata: {} }, store = { [TOKEN]: session({}, bare) };
  await open({ store, back: { user: bare, row: null } }, async ({ page, b }) => {
    await page.locator('#setup').waitFor(); assert.equal(await page.locator('#forms').isVisible(), false);
    await page.locator('#setupNick').fill('새낚시'); await page.locator('#setupBtn').click(); await playing(page); assert.equal(b.profile.nick, '새낚시'); assert.equal(await page.evaluate(() => S.nick), '새낚시');
  });
  await open({ store, back: { user: bare, profile: { nick: '물결', gender: 'm' } } }, async ({ page }) => { await playing(page); assert.equal(await page.evaluate(() => S.nick), '물결'); });
});

test('만료된 토큰: 자동으로 갱신하고 새 토큰으로 들어감', () => open({ store: { [TOKEN]: session({ expires_at: now() - 86400 }) } }, async ({ page, b, seen }) => {
  await playing(page); assert.equal((await stored(page)).refresh_token, 'r2'); assert.equal(seen.forms, 0); assert.ok(b.log.some(x => x.includes('grant_type=refresh_token')));
}));

for (const [name, token] of [['연결 끊김', 'down'], ['서버 과부하(429)', { status: 429, body: '{"code":"over_request_rate_limit","message":"x"}' }], ['공용 와이파이 안내 페이지', { status: 200, type: 'text/html', body: '<html>login</html>' }]])
  test('갱신 실패 · ' + name + ': 로그인 정보를 지우지 않고 다시 시도 버튼으로 이어 감', () => open({ store: { [TOKEN]: session({ expires_at: now() - 60 }) }, back: { token } }, async ({ page, b, seen }) => {
    await page.locator('#bootRetry').waitFor(); assert.equal((await stored(page)).refresh_token, 'r1'); assert.equal(seen.forms, 0);
    b.token = null; await page.waitForTimeout(600); await page.locator('#bootRetry').click({ timeout: 30000 }).catch(() => {}); await page.waitForFunction(() => { try { return location.pathname.startsWith('/game') && !window.mulbitLock; } catch { return false; } }, null, { timeout: 45000 });
  }));

test('무효가 된 로그인: 로그인 화면으로 한 번만 돌아가고 되풀이하지 않음', async () => {
  await open({ store: { [TOKEN]: session({ expires_at: now() - 60 }) }, back: { token: { status: 400, body: '{"code":"refresh_token_not_found","message":"Invalid Refresh Token"}' } } }, async ({ page, seen }) => {
    await page.locator('#authForm').waitFor(); await page.waitForTimeout(800); assert.deepEqual(seen.pages.filter(x => x !== '/'), []); assert.equal(await stored(page), null);
  });
  // 토큰 시간은 남았지만 서버가 거절하는 경우: 게임에 들어갔다가 확인하고 나옴
  await open({ store: IN, back: { me: { status: 403, body: '{"code":"session_not_found","message":"Session not found"}' } } }, async ({ page, seen }) => {
    await page.locator('#authForm').waitFor(); await page.waitForTimeout(1200); assert.ok(seen.pages.filter(x => x.startsWith('/game')).length <= 1, String(seen.pages)); assert.equal(await stored(page), null);
  });
});

test('자동 진입 되풀이 방지: 짧은 시간에 세 번 넘게 튕기면 멈추고 버튼을 보여줌', () => open({ store: { ...IN } }, async ({ page, context }) => {
  await playing(page); await page.evaluate(() => sessionStorage.setItem('mulbit.hops', JSON.stringify([1, 2, 3].map(() => Date.now())))); await page.goto(web.url + '/');
  await page.locator('#signed').waitFor(); await page.waitForTimeout(500); assert.equal(new URL(page.url()).pathname, '/'); await page.getByText('게임 시작', { exact: true }).click(); await playing(page);
}));

test('로그아웃: 진행을 먼저 올리고 이 기기만 끝내며, 다시 열어도 자동으로 들어가지 않음 (연결이 없어도 같음)', async () => {
  for (const down of [false, true]) await open({ store: IN }, async ({ page, b }) => {
    await playing(page); const before = b.uploads.length; if (down) b.all = 'down';
    await page.evaluate(() => { S.gold += 5; show('settings'); }); await page.locator('[data-act=signOut]').click(); await page.locator('#authForm').waitFor({ timeout: 20000 });
    if (!down) { assert.ok(b.uploads.length > before); assert.equal(b.uploads.at(-1).data.gold, 777782); assert.ok(b.log.some(x => x.includes('/logout?scope=local'))); }
    b.all = null; assert.equal(await stored(page), null); await page.goto(web.url + '/'); await page.locator('#authForm').waitFor(); await page.goto(web.url + '/game'); await page.locator('#authForm').waitFor(); await page.waitForTimeout(400); assert.equal(new URL(page.url()).pathname, '/');
  });
});

test('저장본을 받기 전: 화면·키보드 조작, 저장, 올리기가 모두 막히고 다시 시도하면 계정 저장본으로 이어 감', async () => {
  const old = cloudSave({ rev: 3, gold: 1000, mode: 'auto' });
  await open({ store: { ...IN, [KEY]: old, [KEY + ':at']: String(Date.now()) }, back: { saves: 'down' } }, async ({ page, b }) => {
    const retry = page.locator('#cloudWait button'); await retry.waitFor({ timeout: 25000 }); const raw = await page.evaluate(k => localStorage.getItem(k), KEY);
    await page.evaluate(() => { document.querySelector('#mode').click(); document.querySelector('[data-act=shop]').click(); document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true })); save(); dispatchEvent(new Event('pagehide')); }); await page.waitForTimeout(700);
    assert.deepEqual(await page.evaluate(() => [S.mode, S.gold, S.live.length, page]), ['auto', 1000, 0, '']); assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), raw); assert.equal(b.uploads.length, 0); assert.ok(await stored(page));
    b.saves = null; await retry.click(); await playing(page); assert.equal(await page.evaluate(() => S.gold), 777777); await page.waitForTimeout(300); assert.ok(b.uploads.every(x => x.data.gold === 777777 && x.data.rev === 8));
  });
});

test('자동낚시 중 종료 후 재접속: 서버 정산이 끝난 결과로만 이어 가고, 정산이 실패하면 한 번은 기다렸다가 다시 받음', async () => {
  const row = { data: cloudSave({ mode: 'auto' }), updated_at: new Date().toISOString(), played: 100 }, done = { ...row.data, rev: 9, tab: 'server', gold: 888888, away: { from: Date.now() - 36e5, to: Date.now(), casts: 40, caught: 30, blank: 8, slip: 2, fail: 0, bait: 40, release: 0 } };
  await open({ store: IN, back: { row, auto: { status: 500 } } }, async ({ page, b }) => {
    const retry = page.locator('#cloudWait button'); await retry.waitFor(); assert.equal(b.uploads.length, 0); b.auto = () => ({ data: done }); await retry.click(); await playing(page);
    assert.equal(await page.evaluate(() => S.gold), 888888); assert.ok(await page.getByText('자리를 비운 동안').first().isVisible()); assert.ok(b.uploads.every(x => x.data.rev >= 10));
  });
});

test('첫 화면은 필요한 그림만 받음: 전송량 3MB 이하, 다른 계절 배경은 받지 않음', () => open({ store: IN }, async ({ page }) => {
  web.hits.length = 0; await page.goto(web.url + '/game'); await playing(page); await page.waitForFunction(() => artReady() && seaBase); await page.waitForTimeout(500);
  const art = web.hits.filter(([p]) => p.startsWith('/img/scene/')).map(([p]) => p.split('/').pop().split('-')[0]); assert.ok(new Set(art.filter(x => /winter|spring|summer|autumn/.test(x))).size <= 1, String(art)); assert.ok(!art.includes('wardrobe'));
  const sum = web.hits.reduce((n, [, l]) => n + l, 0); assert.ok(sum < 3e6, sum + ' bytes'); assert.ok(readFileSync(join(root, 'game.html')).length < 400000); assert.ok(!readFileSync(join(root, 'game.html'), 'utf8').includes('data:image/webp'));
  assert.deepEqual(await page.evaluate(async () => { const bad = []; for (const f of DB.fish) { const r = await fetch(artURL(f), { method: 'HEAD' }); if (!r.ok) bad.push(f.i); } return bad; }), []);
}));

test('매니페스트와 아이콘: standalone, 세로, 아이콘 크기, 애플 아이콘', () => {
  const m = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'))); assert.equal(m.display, 'standalone'); assert.equal(m.orientation, 'portrait');
  const size = f => { const b = readFileSync(join(root, f)); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); };
  for (const i of m.icons) assert.equal(size(i.src), i.sizes); assert.ok(m.icons.some(i => i.purpose === 'maskable'));
  for (const f of ['index.html', 'game.html']) { const h = readFileSync(join(root, f), 'utf8'); assert.match(h, /rel="manifest" href="manifest.webmanifest"/); assert.equal(size(h.match(/rel="apple-touch-icon" href="([^"]+)"/)[1]), '180x180'); }
  execFileSync(process.execPath, [tool, '--check']); // 파일을 고치고 build-pwa를 실행하지 않았으면 실패
});

const caught = page => page.evaluate(async () => { const out = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(r.url); return out; });
test('서비스 워커: 게임 파일만 보관하고 인증·저장본·Supabase 응답은 보관하지 않으며, 서버가 끊겨도 화면이 열림', () => open({ store: IN, sw: true }, async ({ page, b }) => {
  await playing(page); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForFunction(() => navigator.serviceWorker.controller); await page.reload(); await playing(page); await page.waitForTimeout(400);
  const list = await caught(page); assert.ok(list.some(x => x.includes('/game.html?h='))); assert.ok(list.some(x => x.includes('/img/scene/'))); assert.deepEqual(list.filter(x => !x.startsWith(web.url) || /supabase\.co|admin|manifest/.test(x)), []);
  const text = await page.evaluate(async () => { let t = ''; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).matchAll()) if (/text|script/.test(r.headers.get('content-type'))) t += await r.text(); return t; }); assert.ok(!text.includes('tester@example.com') && !text.includes('777777'));
  b.all = 'down'; await page.context().setOffline(true); await page.goto(web.url + '/').catch(() => {}); await page.locator('#cloudWait button').waitFor({ timeout: 25000 }); assert.ok(await stored(page));
  b.all = null; await page.context().setOffline(false); await playing(page);
}));

test('업데이트: 새 버전은 뒤에서 받아 두었다가 게임 안에서는 버튼으로, 다시 켜면 들어가기 전에 적용되고 옛 파일은 지워짐', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mulbit-')); cpSync(root, dir, { recursive: true }); const mine = await site(dir);
  const ship = n => { appendFileSync(join(dir, 'js/config.js'), '\nwindow.TEST_VER = ' + n + ';\n'); execFileSync(process.execPath, [tool], { env: { ...process.env, PWA_ROOT: dir + '/' } }); };
  try {
    ship(1);
    await open({ store: IN, sw: true, url: mine.url }, async ({ page, b }) => {
      await playing(page); await page.waitForFunction(() => navigator.serviceWorker.controller); const ver = () => page.evaluate(() => window.TEST_VER); assert.equal(await ver(), 1);
      ship(2); mine.hits.length = 0; await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update()); await page.locator('#newVer').waitFor(); assert.equal(await ver(), 1);
      assert.deepEqual(mine.hits.map(h => h[0]).filter(p => p !== '/sw.js'), ['/js/config.js']); // 바뀐 파일만 받음
      await page.evaluate(() => { S.gold += 1; }); await page.locator('#newVer .goldBtn').click(); await page.waitForFunction(() => window.TEST_VER === 2); await playing(page); assert.ok(b.uploads.some(x => x.data.gold === 777778));
      ship(3); await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update()); await page.locator('#newVer').waitFor(); await page.goto(mine.url + '/'); await page.waitForFunction(() => { try { return window.TEST_VER === 3 && location.pathname.startsWith('/game') && !window.mulbitLock; } catch { return false; } });
      assert.equal(await page.evaluate(async () => (await caches.keys()).filter(n => n.startsWith('mulbit-shell-')).length), 1);
    });
  } finally { mine.close(); rmSync(dir, { recursive: true }); }
});

test('브라우저 완전 종료 후 재실행: 로그인과 진행이 남아 바로 이어짐', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'mulbit-prof-')), start = () => chromium.launchPersistentContext(dir, { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' });
  try {
    let c = await start(); await backend(c); let p = await c.newPage(); await p.goto(web.url + '/'); await p.locator('#email').fill('tester@example.com'); await p.locator('#password').fill(PW); await p.locator('#submit').click(); await playing(p); await p.waitForTimeout(500); await c.close();
    c = await start(); const seen = await watch(c); await backend(c); p = await c.newPage(); await p.goto(web.url + '/'); await playing(p); assert.equal(seen.forms, 0); assert.equal(await p.evaluate(() => S.gold), 777777); await c.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
