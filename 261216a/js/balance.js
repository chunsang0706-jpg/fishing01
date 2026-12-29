// 장비 성능과 파이팅 계산. 실제 낚시, 내 정보, 가방, 상점, 지도, 서버(supabase/functions/auto-fish), 테스트가 모두 이 함수만 씁니다.
//   낚싯대 { ctl 제어력, kg 권장 제압 중량 } · 줄 { kg, wait 입질 대기 증감 % } · 릴 { size, ctl, wait }
// kg는 게임 안의 대응 중량이고 실제 인장 강도(lb)와 별개입니다. 난수는 부르는 쪽에서 뽑아 넣으므로 미리보기는 난수를 쓰지 않습니다.
const REEL_SIZE = { s: '소형', m: '중형', l: '대형' };

// ---- 조절값 ----
const BALANCE = {
  chance: { blank: .2, slip: .05 },                       // 꽝(투척당), 랜딩 이탈(랜딩에 들어간 건마다). 장비로 바뀌지 않습니다.
  temp: [1, .7, .5, .3],                                  // 선호 수온을 0·1·2·3°C 이상 벗어났을 때 남는 등장 가중치. 사이는 직선으로 잇습니다.
  wait: { base: 6, from: .8, span: .4, min: 2, max: 10 }, // 입질 대기(초): base × 줄 × 릴 × (from + span × 난수), 2~10초로 자른 값이 B
  sky: { clear: .9, cloud: 1, rain: 2, snow: 2 },         // B에 곱하는 날씨 배율. 모르는 날씨는 1
  rods: [1, .9, .8],                                      // 자동낚시에서 1·2·3대를 거치했을 때 B에 곱하는 배율
  ease: { lin: .45, sq: .25, pole: .85 },                 // 제압 시간 배율: 1 − lin × 제어력 − sq × 제어력². pole은 릴이 없는 대낚시의 제어력에 곱함
  line: { surge: [1.2, .7], hold: .25 },                  // 같은 소재에서 가장 가는 줄과 굵은 줄의 돌진 세기 배율, 굵은 줄이 자동 실패를 줄이는 비율
  auto: {
    fail: true,                 // false면 권장 중량을 넘어도 자동낚시가 항상 성공합니다(개편 전과 같은 어획량).
    drop: [.5, .15],            // 초과 비율에 따른 성공률 감소. 제어력 0일 때와 100일 때
    floor: .2,                  // 아무리 무거워도 남는 성공률
    time: 5, ease: 1.25,        // 파이팅 기준 시간(초)과 제어력 0일 때의 배율
    heavy: .25, min: 2.5, max: 8
  },
  manual: {
    strike: 4.2, extra: 2,                                    // 챔질 제한시간(초)과 2대 이상 거치했을 때 더하는 시간
    margin: 15, grip: 16, load: 3, heavy: 8, min: 8, max: 30, // 텐션 안전 구간의 절반 폭: 기본 + 제어력 − 무게
    ease: 1.15, slow: .5, fast: 3, long: 60                   // 안전 구간을 지켜야 하는 시간(초)
  }
};

const between = (pair, ctl) => pair[0] + (pair[1] - pair[0]) * ctl / 100;
// 제어력이 높을수록 단계마다 더 많이 빨라집니다. 대낚시는 낚싯대 하나의 점수라 폭이 커서 pole로 맞춥니다.
const pullEase = kit => { const e = BALANCE.ease, c = kit.ctl * (kit.pole ? e.pole : 1) / 100; return 1 - e.lin * c - e.sq * c * c; };
// 줄 소재. 모노 줄은 나일론으로 묶습니다.
const lineMat = a => /PE/.test(a.n) ? 'PE' : /카본/.test(a.n) ? '카본' : '나일론';
// 같은 소재 안에서 가장 가는 줄 0, 가장 굵은 줄 1. 굵을수록 물고기가 돌진할 때 텐션이 덜 튑니다.
const lineRange = {};
function lineCalm(a) {
  if (!a.n) return .5;
  const m = lineMat(a), r = lineRange[m] ??= DB.gear.line.filter(x => lineMat(x) === m).map(x => Math.log(x.kg)).reduce((q, x) => [Math.min(q[0], x), Math.max(q[1], x)], [9, -9]);
  return (Math.log(a.kg) - r[0]) / (r[1] - r[0]);
}

// ---- 채비 종합 ----
// 종합 제어력은 낚싯대+릴(최대 100), 종합 권장 중량은 낚싯대와 줄 중 낮은 쪽. neck은 낮은 쪽의 종류이고 같으면 비어 있습니다.
// mult는 날씨와 자동 거치 배율(waitMult)
function kitStats(rod, reel, line, g, mult = 1) {
  const lo = biteWait(0, reel, line, g) * mult, hi = biteWait(1, reel, line, g) * mult;
  return {
    ctl: Math.min(100, rod.ctl + (noReel(g) ? 0 : reel.ctl)), kg: Math.min(rod.kg, line.kg),
    neck: rod.kg < line.kg ? 'rod' : line.kg < rod.kg ? 'line' : '', pole: noReel(g), calm: lineCalm(line), lo, hi, avg: waitMean(reel, line, g) * mult
  };
}
const waitBase = (reel, line, g) => BALANCE.wait.base * (1 + line.wait / 100) * (noReel(g) ? 1 : 1 + reel.wait / 100);
// 날씨와 거치 수. 자른 값 B에 한 번씩만 곱하고 다시 자르지 않습니다. rods는 자동낚시의 거치 수(수동은 1)
const waitMult = (sky, rods = 1) => (BALANCE.sky[sky] || 1) * (BALANCE.rods[rods - 1] || 1);
const finalWait = (b, sky, rods = 1) => b * waitMult(sky, rods);
// u는 캐스팅할 때 한 번 뽑는 0~1 난수
function biteWait(u, reel, line, g) {
  const w = BALANCE.wait; return Math.max(w.min, Math.min(w.max, waitBase(reel, line, g) * (w.from + w.span * u)));
}
// 최소·최대에 걸리는 구간까지 반영한 실제 평균
function waitMean(reel, line, g) {
  const w = BALANCE.wait, m = waitBase(reel, line, g), a = m * w.from, b = m * (w.from + w.span), lo = Math.max(a, Math.min(b, w.min)), hi = Math.max(a, Math.min(b, w.max));
  return ((lo - a) * w.min + (hi * hi - lo * lo) / 2 + (b - hi) * w.max) / (b - a);
}

// ---- 파이팅 ----
const overKg = (w, kit) => Math.max(0, w / kit.kg - 1); // 권장 중량을 넘은 비율
// 자동낚시 성공률. 권장 중량 이내는 항상 1
function autoChance(w, kit) {
  const a = BALANCE.auto, over = overKg(w, kit); return !a.fail || !over ? 1 : Math.max(a.floor, Math.exp(-between(a.drop, kit.ctl) * (1 - BALANCE.line.hold * (kit.calm ?? 0)) * over));
}
function autoTime(w, kit) {
  const a = BALANCE.auto; return Math.max(a.min, Math.min(a.max, a.time * a.ease * pullEase(kit) * (1 + a.heavy * overKg(w, kit))));
}
// 수동낚시: half 안전 구간의 절반 폭, sec 안전 구간 안에서 버텨야 하는 시간
function manualFight(w, kit) {
  const m = BALANCE.manual, r = w / kit.kg, over = overKg(w, kit);
  return {
    half: Math.max(m.min, Math.min(m.max, m.margin + m.grip * kit.ctl / 100 - m.load * Math.min(1, r) - m.heavy * over / (1 + over))),
    sec: Math.max(m.fast, Math.min(m.long, (4.2 + 3.2 * w ** .44) * m.ease * pullEase(kit) * (1 + m.slow * over)))
  };
}
// 수동 파이팅 상태. seed는 돌진 박자
function newFight(w, kit, seed) {
  const { half, sec } = manualFight(w, kit), s = BALANCE.line.surge;
  return { ten: 45, life: 1000 * w, max: 1000 * w, rate: 1000 * w / sec, danger: 0, lo: 52 - half, hi: 52 + half, seed, surge: s[0] + (s[1] - s[0]) * (kit.calm ?? .5), age: 0 };
}
// dt초 진행. press는 당기는 중인지. 'snap' 줄 끊김, 'win' 체력 소진, 아니면 ''
function fightStep(f, press, dt) {
  f.age += dt; const age = f.age, rush = Math.sin(age * 2.12 + f.seed) + .65 * Math.sin(age * 3.9);
  f.ten = Math.max(0, Math.min(100, f.ten + ((press ? 31 : -21) + (rush * 8 + Math.max(0, Math.sin(age * 2.6 + f.seed)) ** 9 * 16) * f.surge) * dt));
  if (f.ten >= f.lo && f.ten <= f.hi) f.life -= dt * f.rate;
  f.danger = f.ten >= 98 ? f.danger + dt : 0;
  return f.danger > 1.2 ? 'snap' : f.life <= 0 ? 'win' : '';
}
const waitWord = p => !p ? '대기 변화 없음' : p < 0 ? '입질 ' + -p + '% 단축' : '대기 ' + p + '% 증가';
