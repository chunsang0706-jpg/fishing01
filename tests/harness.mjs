// 테스트 공용 도구: 261216a 폴더를 로컬 서버로 띄우고, Supabase는 가짜 클라이언트로 바꿔 모의 계정으로 게임을 엽니다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export const SAVE_KEY = 'mulbit.ko.version1:test-user';
const USER = { id: 'test-user', email: 'tester@example.com', user_metadata: { nick: '테스트', gender: 'f' } };
const FAKE_SUPABASE = `window.supabase={createClient(){const cloud=window.__cloud||null;
 const ok=d=>Promise.resolve({data:d,error:null}),user=${JSON.stringify(USER)};
 return {auth:{getUser:()=>ok({user}),getSession:()=>ok({session:{access_token:'t',user}}),onAuthStateChange(f){f('INITIAL_SESSION',{access_token:'t',user});return {data:{subscription:{unsubscribe(){}}}}},signOut:()=>ok(null)},
 from(t){return {insert:()=>ok(null),upsert(v){window.__upserts=(window.__upserts||[]).concat(v);return ok(null)},select(){const q={eq:()=>q,maybeSingle:()=>ok(t==='game_saves'?cloud:null),then:(a,b)=>ok([]).then(a,b)};return q}}},rpc:(n,a)=>{(window.__calls=window.__calls||[]).push([n,a]);const v=(window.__rpc||{})[n];return v===undefined?Promise.resolve({data:null,error:{message:'no '+n}}):ok(JSON.parse(JSON.stringify(typeof v==='function'?v(a):v)))}}}};`;

export async function serve(dir) {
  const server = http.createServer(async (req, res) => {
    const path = normalize(new URL(req.url, 'http://x').pathname);
    try {
      const body = await readFile(join(dir, path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' }); res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { url: 'http://127.0.0.1:' + server.address().port, close: () => server.close() };
}

export const launch = () => chromium.launch();

// chance: true면 꽝 20%·랜딩 이탈 5%를 그대로 둡니다. 기본은 꺼서 다른 기능의 테스트가 운에 흔들리지 않게 합니다.
// auto: 서버 자동낚시(auto-fish)를 흉내 내는 함수 (요청 본문) → 응답. 없으면 서버 기능이 없는 상태(404)
// save: 시작 저장본(없으면 새 계정), cloud: 계정 저장본 행, scale: 캡처 배율, patch: { file, edit } 게임 파일 하나를 고쳐서 열기
export async function openGame(browser, url, { width = 390, height = 844, save, savedAt, cloud, rpc, patch, scale = 1, mobile = true, chance = false, auto } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile, locale: 'ko-KR', serviceWorkers: 'block' });
  const page = await context.newPage(); page.setDefaultTimeout(8000);
  page.problems = [];
  page.on('pageerror', e => page.problems.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/404|ERR_/.test(m.text())) page.problems.push(m.text()); });
  await page.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: FAKE_SUPABASE }));
  const edits = [!chance && { file: 'js/balance.js', edit: t => t.replace('blank: .2, slip: .05', 'blank: 0, slip: 0') }, patch].filter(Boolean);
  for (const file of new Set(edits.map(x => x.file))) await page.route('**/' + file, async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: edits.filter(x => x.file === file).reduce((t, x) => x.edit(t), await res.text()) }); });
  await page.route('**/functions/v1/auto-fish', async r => { const v = auto && r.request().method() === 'POST' ? await auto(r.request().postDataJSON()) : null; await r.fulfill({ status: r.request().method() === 'OPTIONS' ? 204 : v ? v.status || 200 : 404, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(v || {}) }); });
  await page.addInitScript(({ user, key, save, savedAt, cloud, rpc }) => {
    window.__rpc = rpc || {};
    if (cloud) window.__cloud = cloud;
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('sb-athwcovrfgtaayygdmni-auth-token', JSON.stringify({ access_token: 't', user }));
    if (save) { localStorage.setItem(key, JSON.stringify(save)); localStorage.setItem(key + ':at', String(savedAt || Date.now())); }
  }, { user: USER, key: SAVE_KEY, save, savedAt, cloud, rpc });
  await page.goto(url + '/game.html');
  await page.waitForFunction(() => { try { return !!S && !window.mulbitLock && document.getElementById('gold').textContent; } catch { return false; } });
  // hook(fish, luck): 지금 던져 둔 채비를 버리고 정해진 물고기가 걸린 투척 하나를 만듭니다.
  await page.evaluate(() => { window.hook = (fish = {}, luck = .5) => { stop(); S.bag.length = Math.min(S.bag.length, cool().c - 1); if (!stock()) S.inv[rig('bait').id] = 9; cast(); Object.assign(live, { blank: false, slip: false, luck, fish: Object.assign(live.fish || roll(), fish) }); catchObj = live.fish; return live; }; });
  return page;
}
