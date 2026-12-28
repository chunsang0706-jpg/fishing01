// 테스트 공용 도구: 261216a 폴더를 로컬 서버로 띄우고, Supabase는 가짜 클라이언트로 바꿔 모의 계정으로 게임을 엽니다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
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

// save: 시작 저장본(없으면 새 계정), cloud: 계정 저장본 행, scale: 캡처 배율, patch: { file, edit } 게임 파일 하나를 고쳐서 열기
export async function openGame(browser, url, { width = 390, height = 844, save, savedAt, cloud, rpc, patch, scale = 1, mobile = true } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile, locale: 'ko-KR' });
  const page = await context.newPage(); page.setDefaultTimeout(8000);
  page.problems = [];
  page.on('pageerror', e => page.problems.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/404|ERR_/.test(m.text())) page.problems.push(m.text()); });
  await page.route('**/vendor/supabase.js', r => r.fulfill({ contentType: 'text/javascript', body: FAKE_SUPABASE }));
  if (patch) await page.route('**/' + patch.file, async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: patch.edit(await res.text()) }); });
  await page.addInitScript(({ user, key, save, savedAt, cloud, rpc }) => {
    window.__rpc = rpc || {};
    if (cloud) window.__cloud = cloud;
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('sb-athwcovrfgtaayygdmni-auth-token', JSON.stringify({ access_token: 't', user }));
    if (save) { localStorage.setItem(key, JSON.stringify(save)); localStorage.setItem(key + ':at', String(savedAt || Date.now())); }
  }, { user: USER, key: SAVE_KEY, save, savedAt, cloud, rpc });
  await page.goto(url + '/game.html');
  await page.waitForFunction(() => { try { return !!S && document.getElementById('gold').textContent; } catch { return false; } });
  return page;
}
