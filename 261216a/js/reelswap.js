// 릴 30종 → 15종 전환. 저장본마다 한 번만 바꾸고, 바꾼 내역(S.reel3)을 같은 저장본에 남깁니다.
// 예전 모델은 변환과 복원에만 씁니다. 상점과 가방에는 나오지 않습니다.
//   [ID, 모델명, 종류, 등급, 정가, 쓰던 낚시법, 새 ID]
const OLD_REELS = [
  [2000, '리버', '범용 스피닝릴', 0, 1000, 'ULFG', 2100], [2001, '포레스트', '범용 스피닝릴', 1, 3000, 'ULFG', 2101], [2002, '타이드', '범용 스피닝릴', 2, 8000, 'ULFG', 2102], [2003, '오로라', '범용 스피닝릴', 3, 20000, 'ULFG', 2103], [2004, '인피니티', '범용 스피닝릴', 4, 50000, 'ULFG', 2104],
  [2010, '쇼어', '원투 스피닝릴', 0, 1500, 'W', 2120], [2011, '디스턴스', '원투 스피닝릴', 1, 4500, 'W', 2121], [2012, '롱 캐스트', '원투 스피닝릴', 2, 12000, 'W', 2122], [2013, '허리케인', '원투 스피닝릴', 3, 30000, 'W', 2123], [2014, '제니스', '원투 스피닝릴', 4, 75000, 'W', 2124],
  [2020, '스파크', '캐스팅 베이트릴', 0, 1200, 'UL', 2100], [2021, '바이퍼', '캐스팅 베이트릴', 1, 3600, 'UL', 2101], [2022, '랩터', '캐스팅 베이트릴', 2, 9600, 'UL', 2102], [2023, '팔콘', '캐스팅 베이트릴', 3, 24000, 'UL', 2103], [2024, '발키리', '캐스팅 베이트릴', 4, 60000, 'UL', 2104],
  [2030, '앵커', '선상 베이트릴', 0, 1800, 'BT', 2110], [2031, '마리너', '선상 베이트릴', 1, 5400, 'BT', 2111], [2032, '넵튠', '선상 베이트릴', 2, 14400, 'BT', 2112], [2033, '트라이던트', '선상 베이트릴', 3, 36000, 'BT', 2113], [2034, '아틀란티스', '선상 베이트릴', 4, 90000, 'BT', 2114],
  [2040, '브루트', '빅게임 스피닝릴', 0, 5000, 'JL', 2120], [2041, '버서커', '빅게임 스피닝릴', 1, 15000, 'JL', 2121], [2042, '골리앗', '빅게임 스피닝릴', 2, 40000, 'JL', 2122], [2043, '베히모스', '빅게임 스피닝릴', 3, 100000, 'JL', 2123], [2044, '라그나로크', '빅게임 스피닝릴', 4, 250000, 'JL', 2124],
  [2050, '볼트', '전동릴', 0, 8000, 'BJ', 2120], [2051, '차지', '전동릴', 1, 24000, 'BJ', 2121], [2052, '다이나모', '전동릴', 2, 64000, 'BJ', 2122], [2053, '썬더볼트', '전동릴', 3, 160000, 'BJ', 2123], [2054, '제우스', '전동릴', 4, 400000, 'BJ', 2124]
].map(([id, n, kind, tier, p, fit, to]) => ({ id, n, kind, tier, p, fit, to }));
const oldReel = id => OLD_REELS.find(a => a.id === id), isNewReel = id => id >= 2100 && id < 2125;

// 겹치는 모델의 환급액. T1은 모두 무상 지급품이라 환급이 없고, T2 이상은 상점에서만 얻을 수 있어 모두 유상입니다.
// 같은 새 모델로 합쳐지면 정가가 가장 낮은 1개를 남기고 나머지를 예전 정가로 돌려줍니다. had는 이미 가진 새 모델입니다.
function reelRefund(ids, had = []) {
  const left = {}; let gold = 0; const back = [];
  for (const a of ids.map(oldReel).filter(a => a && a.tier > 0).sort((a, b) => a.p - b.p)) {
    if (left[a.to] || had.includes(a.to)) { gold += a.p; back.push(a.id); } else left[a.to] = true;
  }
  return { gold, back };
}

// 저장본 v를 바꿉니다. 예전 ID를 정리하는 단계(repairGear)보다 먼저 불러야 합니다. 새로 환급한 금액을 돌려줍니다.
// S.reel3 = { v 전환 버전, from 바꾼 예전 ID, back 환급한 ID, refund 환급 합계, was 전환 전 상태, own·sets 마지막으로 가진 새 릴과 장착 }
// 전환 뒤에 예전 버전 화면으로 저장하면 새 릴이 지워지므로, own·sets로 되살립니다.
function swapReels(v) {
  if (!v || !v.own || !Array.isArray(v.own.reel) || !v.sets) return 0;
  const led = v.reel3 && v.reel3.v === 1 ? v.reel3 : null, olds = [...new Set(v.own.reel.filter(oldReel))], worn = Object.entries(v.sets).filter(([, t]) => t && oldReel(t.reel));
  if (!olds.length && !worn.length && led) return 0;
  const had = [...new Set([...v.own.reel.filter(isNewReel), ...(led ? led.own : [])])], { gold, back } = reelRefund(olds, had);
  // 먼저 모두 계산하고 한꺼번에 반영합니다. 중간에 오류가 나면 저장본은 그대로입니다.
  const own = [...new Set([...had, ...olds.map(id => oldReel(id).to)])], reels = {};
  for (const [key, t] of worn) {
    const a = oldReel(t.reel), kept = led && led.sets[key];
    reels[key] = kept && a.tier === 0 && own.includes(kept) ? kept : a.to;
  }
  const fav = Array.isArray(v.fav) ? [...new Set(v.fav.map(f => { const a = /^reel-/.test(f) && oldReel(+f.slice(5)); return a ? 'reel-' + a.to : f; }))] : v.fav;
  const was = led ? led.was : { own: olds, sets: Object.fromEntries(worn.map(([k, t]) => [k, t.reel])), fav: (v.fav || []).filter(f => /^reel-/.test(f)) };
  const next = { v: 1, from: [...new Set([...(led ? led.from : []), ...olds])], back: [...(led ? led.back : []), ...back], refund: (led ? led.refund : 0) + gold, was, own, sets: {} };
  v.gold = (Number(v.gold) || 0) + gold; v.own.reel = own; v.fav = fav;
  for (const key in reels) v.sets[key].reel = reels[key];
  v.reel3 = next; reelNote(v);
  if (gold) v.refund = (v.refund || 0) + gold;
  if (olds.length && !led) v.reelNews = 1; // 한 번만 보여줄 안내
  return gold;
}
// 저장할 때마다 가진 릴과 장착을 전환 내역에 적어 둡니다.
function reelNote(v) {
  if (!v.reel3) return;
  v.reel3.own = v.own.reel.filter(isNewReel); v.reel3.sets = Object.fromEntries(Object.entries(v.sets).map(([k, t]) => [k, t.reel]));
}
// 복원: 전환 전의 릴·장착·즐겨찾기로 되돌리고 환급금을 뺍니다. 전환 뒤에 산 새 릴은 정가로 돌려줍니다.
// 예전 버전으로 되돌려야 할 때 저장본에 쓰는 함수이고, 게임 화면에서는 부르지 않습니다.
function undoReels(v) {
  if (!v.reel3) return v;
  const x = JSON.parse(JSON.stringify(v)), { refund, from } = x.reel3, was = x.reel3.was || { own: [], sets: {}, fav: [] }, given = from.map(id => oldReel(id).to);
  const bought = x.own.reel.filter(id => isNewReel(id) && !given.includes(id)).map(id => get('reel', id)).filter(a => a && a.tier > 0);
  x.gold = Math.max(0, x.gold - refund + bought.reduce((n, a) => n + a.p, 0));
  x.own.reel = [...from];
  for (const key in x.sets) x.sets[key].reel = was.sets[key] ?? was.own.map(oldReel).find(a => a.fit.includes(key[0]))?.id ?? 2000;
  x.fav = [...(x.fav || []).filter(f => !/^reel-/.test(f)), ...was.fav];
  delete x.reel3; delete x.reelNews; delete x.refund;
  return x;
}
