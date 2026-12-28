// 장비 성능과 파이팅 계산. 실제 낚시, 내 정보, 가방, 상점, 지도, 테스트가 모두 이 함수만 씁니다.
//   낚싯대 { ctl 제어력, kg 권장 제압 중량 } · 줄 { kg, wait 입질 대기 증감 % } · 릴 { size, ctl, wait }
// kg는 게임 안의 대응 중량이고 실제 인장 강도(lb)와 별개입니다. 난수는 부르는 쪽에서 뽑아 넣으므로 미리보기는 난수를 쓰지 않습니다.
const REEL_SIZE = { s: '소형', m: '중형', l: '대형' };

// ---- 조절값 ----
const BALANCE = {
  wait: { base: 6, from: .8, span: .4, min: 2, max: 10 }, // 입질 대기(초): base × 줄 × 릴 × (from + span × 난수)
  auto: {
    fail: true,                 // false면 권장 중량을 넘어도 자동낚시가 항상 성공합니다(개편 전과 같은 어획량).
    drop: [.5, .15],            // 초과 비율에 따른 성공률 감소. 제어력 0일 때와 100일 때
    floor: .2,                  // 아무리 무거워도 남는 성공률
    time: 5, ease: [1.25, .75], // 파이팅 기준 시간(초)과 제어력 0·100일 때의 배율
    heavy: .25, min: 3.5, max: 8
  },
  manual: {
    margin: 15, grip: 12, load: 3, heavy: 8, min: 8, max: 28, // 텐션 안전 구간의 절반 폭: 기본 + 제어력 − 무게
    ease: [1.15, .6], slow: .5, fast: 3.3, long: 60           // 안전 구간을 지켜야 하는 시간(초)
  }
};

const between = (pair, ctl) => pair[0] + (pair[1] - pair[0]) * ctl / 100;

// ---- 채비 종합 ----
// 종합 제어력은 낚싯대+릴(최대 100), 종합 권장 중량은 낚싯대와 줄 중 낮은 쪽. neck은 낮은 쪽의 종류이고 같으면 비어 있습니다.
function kitStats(rod, reel, line, g) {
  const lo = biteWait(0, reel, line, g), hi = biteWait(1, reel, line, g);
  return {
    ctl: Math.min(100, rod.ctl + (noReel(g) ? 0 : reel.ctl)), kg: Math.min(rod.kg, line.kg),
    neck: rod.kg < line.kg ? 'rod' : line.kg < rod.kg ? 'line' : '', lo, hi, avg: waitMean(reel, line, g)
  };
}
const waitBase = (reel, line, g) => BALANCE.wait.base * (1 + line.wait / 100) * (noReel(g) ? 1 : 1 + reel.wait / 100);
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
  const a = BALANCE.auto, over = overKg(w, kit); return !a.fail || !over ? 1 : Math.max(a.floor, Math.exp(-between(a.drop, kit.ctl) * over));
}
function autoTime(w, kit) {
  const a = BALANCE.auto; return Math.max(a.min, Math.min(a.max, a.time * between(a.ease, kit.ctl) * (1 + a.heavy * overKg(w, kit))));
}
// 수동낚시: half 안전 구간의 절반 폭, sec 안전 구간 안에서 버텨야 하는 시간
function manualFight(w, kit) {
  const m = BALANCE.manual, r = w / kit.kg, over = overKg(w, kit);
  return {
    half: Math.max(m.min, Math.min(m.max, m.margin + m.grip * kit.ctl / 100 - m.load * Math.min(1, r) - m.heavy * over / (1 + over))),
    sec: Math.max(m.fast, Math.min(m.long, (4.2 + 3.2 * w ** .44) * between(m.ease, kit.ctl) * (1 + m.slow * over)))
  };
}
const waitWord = p => !p ? '대기 변화 없음' : p < 0 ? '입질 ' + -p + '% 단축' : '대기 ' + p + '% 증가';
