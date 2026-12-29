// 서버 자동낚시가 쓰는 규칙 파일을 만듭니다: node tools/build-auto.mjs
// game.html의 자료(DB)에서 규칙에 필요한 항목만 골라 js/balance.js, js/engine.js와 합쳐 supabase/functions/auto-fish/core.js로 씁니다.
// 어종·포인트·장비·조절값·규칙을 고친 뒤에는 다시 만들고 서버 함수도 다시 배포해야 화면과 서버의 결과가 같습니다.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = p => fileURLToPath(new URL('../' + p, import.meta.url)), read = p => readFileSync(at(p), 'utf8');
export function gameData() {
  const line = read('261216a/game.html').split('\n').find(x => x.startsWith('const DB='));
  return new Function('const genreNames=()=>({});' + line + ';return DB')();
}
export function build() {
  const DB = gameData(), pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const data = {
    fish: DB.fish.map(f => pick(f, ['i', 'name', 'seas', 'hab', 'gen', 'time', 'mon', 't0', 't1', 'avg', 'max', 'rar', 'kg', 'weight', 'release'])),
    points: DB.points.map(p => pick(p, ['id', 'n', 'sea', 'ty', 'lat', 'lon', 'reg', 'pool', 'boost'])),
    temps: DB.temps,
    gear: Object.fromEntries(Object.entries(DB.gear).map(([k, l]) => [k, l.map(a => pick(a, ['id', 'n', 'p', 'c', 'kg', 'wait', 'ctl', 'size', 'fit', 'tier', 'g', 'tb', 'water']))]))
  };
  return '// 자동으로 만든 파일입니다. 고치지 말고 `node tools/build-auto.mjs`로 다시 만드세요.\nconst DB = ' + JSON.stringify(data) + ';\n' + read('261216a/js/balance.js') + '\n' + read('261216a/js/engine.js') +
    '\nexport { DB, RULES, BALANCE, GENRES, TIMES, GRADES, runAuto, newCast, autoPlan, settleCatch, settleFail, buyRod, rodPrice, oddsAt, temperatureAt, tempKeep, tempGap, sizeAt, rollFish, kitOf, kitStats, methodsAt, pointOf, fishOf, gearOf, laid, skyAt, waitMult, finalWait, biteWait, waitMean, autoChance, autoTime, manualFight, newFight, fightStep, overKg, shoreNear, voyageStep, strikeLimit, mulberry, seasonal, slotOf, setKey, waterOf, noReel, rodCap, lineCalm, pullEase };\n';
}
export const OUT = at('supabase/functions/auto-fish/core.js');
if (process.argv[1] === fileURLToPath(import.meta.url)) { const t = build(); writeFileSync(OUT, t); console.log('core.js ' + Math.round(t.length / 1024) + ' KB'); }
