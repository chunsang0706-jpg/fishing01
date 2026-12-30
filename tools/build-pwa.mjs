// 배포 폴더(261216a)의 파일을 고친 뒤 실행합니다: node tools/build-pwa.mjs   (--check: 고치지 않고 최신인지만 확인)
// 1. img/scene, img/fish의 그림 이름에 내용 지문을 붙이고(12.webp → 12-1a2b3c4d.webp) js/art.js의 이름표를 다시 씁니다.
//    그림을 더하거나 바꾸려면 `번호.webp`로 넣고 실행하면 됩니다. 같은 번호의 옛 그림은 지웁니다.
// 2. sw.js의 BUILD에 게임 파일의 지문과 버전을 씁니다. 하지 않으면 설치해 둔 사용자가 새 버전을 받지 못합니다.
import { readFileSync, writeFileSync, readdirSync, renameSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = process.env.PWA_ROOT || fileURLToPath(new URL('../261216a/', import.meta.url)), check = process.argv.includes('--check'), stale = [];
const sha = (b, n) => createHash('sha256').update(b).digest('hex').slice(0, n), read = f => readFileSync(root + f);
function put(f, text) { if (read(f).toString() === text) return; stale.push(f); if (!check) writeFileSync(root + f, text); }

const table = {}, names = [];
for (const dir of ['scene', 'fish']) {
  const all = readdirSync(root + 'img/' + dir).filter(f => f.endsWith('.webp')), t = table[dir] = {};
  const rows = all.map(f => { const m = f.match(/^(.+?)(?:-([0-9a-f]{8}))?\.webp$/), hash = sha(read('img/' + dir + '/' + f), 8); return { f, id: m[1], fresh: !m[2], hash }; });
  for (const r of rows.sort((a, b) => a.fresh - b.fresh)) { // 지문이 없는 새 파일이 이김
    const old = t[r.id]; if (old && !check) unlinkSync(root + 'img/' + dir + '/' + r.id + '-' + old + '.webp');
    const name = r.id + '-' + r.hash + '.webp'; if (name !== r.f) { stale.push(r.f); if (!check) renameSync(root + 'img/' + dir + '/' + r.f, root + 'img/' + dir + '/' + name); }
    t[r.id] = r.hash;
  }
  t.ids = Object.keys(t).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  names.push(...t.ids.map(id => id + '-' + t[id] + '.webp'));
}
const pairs = t => t.ids.map(id => id + '-' + t[id]).join(' ');
put('js/art.js', read('js/art.js').toString().replace(/const SCENE = .*;/, () => "const SCENE = '" + pairs(table.scene) + "';").replace(/const FISH = .*;/, () => "const FISH = '" + pairs(table.fish) + "';"));

const files = {}, list = ['index.html', 'game.html', 'css/auth.css', ...readdirSync(root + 'js').filter(f => f !== 'admin.js').sort().map(f => 'js/' + f), 'vendor/supabase.js'];
for (const f of list) files[f] = sha(read(f), 16);
const art = names.join(' '), sw = read('sw.js').toString(), rest = sw.replace(/^const BUILD = .*$/m, '');
const build = { v: sha(JSON.stringify([files, art, rest]), 12), files, art };
put('sw.js', sw.replace(/^const BUILD = .*$/m, () => 'const BUILD = ' + JSON.stringify(build) + ';'));
if (check && stale.length) { console.error('node tools/build-pwa.mjs 를 실행해야 합니다: ' + stale.join(', ')); process.exit(1); }
console.log((stale.length ? '고침: ' + stale.length + '개, ' : '최신, ') + '버전 ' + build.v);
