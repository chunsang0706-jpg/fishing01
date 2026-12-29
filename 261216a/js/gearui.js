// 가방과 상점: 장비 등급 표기, 목록, 비교창, 구매와 장착. 내 정보 화면은 js/myinfo.js에 있습니다.
// game.html의 상태(S, K, page, gearTab ...)와 계산 함수(odds ...), js/balance.js의 장비 계산을 함께 씁니다.

// ---- 장비 등급 (A안): 이름·표시 코드·색의 원본은 여기 한 곳입니다. 저장 데이터에는 숫자 tier만 있습니다. ----
// 마스터와 시그니처는 표시 정의만 준비해 둔 등급입니다. 판매하거나 화면에 미리 보여주지 않습니다.
const TIERS = [
  { code: 'T1', name: '베이직', color: '#B9C6D3' }, { code: 'T2', name: '스탠다드', color: '#58D493' }, { code: 'T3', name: '어드밴스', color: '#65B6FF' },
  { code: 'T4', name: '프로', color: '#C195FF' }, { code: 'T5', name: '엘리트', color: '#FFB759' }, { code: 'T6', name: '마스터', color: '#FF7984' }, { code: 'T7', name: '시그니처', color: '#4DE6D6' }
];
const tierBadge = (t, short) => TIERS[t] ? '<span class="tier" style="background:' + TIERS[t].color + '">' + TIERS[t].code + (short ? '' : ' ' + TIERS[t].name) + '</span>' : '';
const tierList = () => TIERS.filter((_, t) => K.rod.some(a => a.tier === t)).map(t => t.name).join(', ');

const KINDS = { rod: '낚싯대', reel: '릴', line: '줄', bait: '미끼', cool: '쿨러' }, KIND_NAME = { rod: '낚싯대', reel: '릴', line: '낚싯줄', bait: '미끼·채비', cool: '쿨러' };
let gearTab = 'rod';      // 보고 있는 장비 종류
let kBrowse = '';         // 둘러보는 세팅 키(U, D, Wr, Wo ...). 비어 있으면 지금 낚시 중인 세팅
let kPicked = null, kCount = '1', kBusy = 0;
let kReturn = null;       // 보충하러 상점에 왔을 때 돌아갈 곳 { page, id }
const FILTER = 'filter';  // kPicked가 이 값이면 하단 창에 비교 대신 필터를 보여줍니다.
// 이 기기의 화면 설정(접기, 간단히 보기). 게임 저장 데이터와 따로 둡니다.
const kUI = (() => { try { return { ...JSON.parse(localStorage.getItem('mulbit.ui')) }; } catch { return {}; } })();
function kSetUI(k, v) { kUI[k] = v; try { localStorage.setItem('mulbit.ui', JSON.stringify(kUI)); } catch {} }
const kMemo = {}, kSpots = {};  // 탭별 필터·정렬과 목록 위치 (게임을 켜 둔 동안 유지)

// 둘러보는 장르. 탐색만으로는 S를 바꾸지 않습니다. 장르 하나를 보는 화면(kAt)과 권역 전체를 보는 화면(all)이 있습니다.
const kAt = key => ({ key, g: key[0], w: keyWater(key), z: zoneNow(), cur: key === nowKey(), here: genreHere(key) });
function kView() {
  // 줄과 쿨러는 장르로 나누지 않으므로 전체 대신 지금 낚시 중인 세팅과 비교합니다.
  if (isBrowse(kBrowse)) { if (S.sets[kBrowse]) return kAt(kBrowse); if (gearTab !== 'line' && gearTab !== 'cool') { const z = kBrowse.slice(1); return { key: kBrowse, g: '', w: z === 'fresh' ? 'r' : 'o', z, all: true, cur: false, here: z === placeKind(point()) }; } }
  return kAt(nowKey());
}
const kGenreName = key => DB.gen[key[0]] + (key[1] ? ' · ' + WATERS[key[1]] : '');
const kKeys = () => genreKeys();
const kFits = (k, a, v) => v.all ? zoneKeys(v.z).some(x => kFits(k, a, kAt(x))) : k === 'rod' ? fits(a, v.g) : k === 'reel' ? !noReel(v.g) && reelFits(a, v.g) : k === 'bait' ? a.water === v.w && a.g.includes(v.g) : true;
// 전체 보기에서 상품 하나를 비교·장착할 장르: 지금 낚시 중인 장르, 그 상품을 쓰고 있는 장르, 맞는 첫 장르 순서
function kAim(k, a, v) {
  if (!v.all) return v;
  const l = zoneKeys(v.z).map(kAt).filter(x => kFits(k, a, x));
  return l.find(x => x.cur) || l.find(x => S.sets[x.key][k] === a.id) || l[0] || kAt(zoneKeys(v.z)[0]);
}
const kWorn = (k, v) => k === 'cool' ? cool() : get(k, S.sets[v.key][k]);
const kStock = a => S.inv[a.id] || 0;
const kOwned = (k, a) => k === 'bait' ? kStock(a) > 0 : S.own[k].includes(a.id);
const kFor = (k, a) => k === 'bait' ? sign(a.g).replace('원투낚시', '원투낚시(' + (a.water === 'r' ? '민물' : '바다') + ')') : a.fit ? sign(a.fit) : '모든 낚시법';
const kBase = () => get('bait', fresh().sets[nowKey()].bait);
const kMem = () => kMemo[page + gearTab] ??= { filter: 'fit', sort: page === 'shop' ? 'rec' : 'worn', afford: false, unowned: false, mat: '', size: '' };
const kTile = () => page + gearTab + kView().key;
const kMat = lineMat; // 줄 소재 (js/balance.js)
const kSizes = v => Object.keys(REEL_SIZE).filter(z => K.reel.some(a => a.size === z && kFits('reel', a, v)));
// 지금 걸려 있는 상점 조건. 목록 위에 보이는 소재·크기도 함께 셉니다.
function kFilters(v) {
  const k = gearTab, m = kMem();
  return { mat: k === 'line' ? m.mat : '', size: k === 'reel' && kSizes(v).includes(m.size) ? m.size : '', afford: m.afford, unowned: m.unowned };
}
const starred = (k, id) => (S.fav || []).includes(k + '-' + id);

// ---- 수치 ----
const sec1 = n => n.toFixed(1), kgText = n => +n.toFixed(1) + ' kg';
// 다른 장비는 그대로 두고 k만 a로 바꿨을 때의 채비
function kRig(k, a, v) { const r = { rod: kWorn('rod', v), reel: kWorn('reel', v), line: kWorn('line', v) }; if (r[k]) r[k] = a; return r; }
// 입질 대기에는 지금 날씨와 자동낚시의 거치 수도 반영합니다. 이곳에서 못 하는 장르는 날씨를 빼고 계산합니다.
const kKit = (k, a, v) => { const r = kRig(k, a, v); return kitStats(r.rod, r.reel, r.line, v.g, multFor(v.key, v.here ? point() : { id: '' }, r.rod.id)); };
// 제압 시간과 안전 폭을 비교하는 기준 무게: 지금 채비의 권장 중량(두 장비에 같은 무게를 씀)
const kAimKg = (k, v) => kKit(k, kWorn(k, v), v).kg;
// 추천순에 쓰는 수치. 실제 채비에 반영되는 값이라, 다른 장비가 한계인 중량 증가는 개선으로 치지 않습니다. dir 1은 클수록, -1은 작을수록 좋음
function kRaw(k, a, v) {
  if (k === 'cool') return [[a.c, 1]];
  if (k === 'bait') return [];
  const x = kKit(k, a, v); return [[x.ctl, 1], [x.kg, 1], [x.avg, -1]];
}
// 비교표 한 줄: n 이름, v 비교값, t 표시, dir 좋은 방향(0이면 우열 없음), d 차이 표시
function kStats(k, a, v) {
  const num = (n, val, unit = '', digits = 0, pre = '') => ({ n, v: val, t: pre + (digits ? val.toFixed(digits) : fmt(val)) + unit, dir: 1, d: x => (digits ? x.toFixed(digits) : fmt(x)) + unit });
  if (k === 'cool') return [num('최대 보관', a.c, '마리'), num('지금 바꾸면 남는 공간', a.c - S.bag.length, '마리')];
  if (k === 'bait') return [];
  const x = kKit(k, a, v), wear = kWorn(k, v), pct = { n: '입질 대기', v: a.wait, t: a.wait ? Math.abs(a.wait) + '% ' + (a.wait < 0 ? '단축' : '증가') : '변화 없음', dir: -1, d: n => n + '%p' };
  const ctl = num('종합 제어력', x.ctl, ' / 100'), wait = { n: '예상 입질 대기', v: x.avg, t: '평균 ' + sec1(x.avg) + '초', dir: -1, d: n => sec1(n) + '초' };
  const kg = { ...num('종합 권장 중량', x.kg), t: x.kg + ' kg', d: kgText, note: k !== 'reel' && a.kg !== wear.kg && x.kg === kKit(k, wear, v).kg && x.neck && x.neck !== k ? KINDS[x.neck] + ' 한계로 동일' : '' };
  ctl.d = n => fmt(n);
  const w = kAimKg(k, v), fight = { n: w + ' kg 자동 제압', v: autoTime(w, x), t: sec1(autoTime(w, x)) + '초', dir: -1, d: n => sec1(n) + '초' }, half = manualFight(w, x).half, safe = { n: w + ' kg 안전 구간', v: half * 2, t: sec1(half * 2) + '%', dir: 1, d: n => sec1(n) + '%p' };
  if (k === 'rod') return [num('제어력', a.ctl), { ...num('권장 제압 중량', a.kg), t: a.kg + ' kg', d: kgText }, ctl, fight, safe, kg, ...(rodLimit(v.g) > 1 ? [wait] : [])];
  if (k === 'reel') return [{ n: '크기', v: 0, t: reelSize(a), dir: 0 }, num('제어력', a.ctl), pct, ctl, wait, fight, safe];
  return [{ ...num('권장 제압 중량', a.kg), t: a.kg + ' kg', d: kgText }, pct, kg, wait, { n: '텐션 흔들림', v: newFight(w, x, 0).surge, t: Math.round(newFight(w, x, 0).surge * 100) + '%', dir: -1, d: n => Math.round(n * 100) + '%p', word: ['안정', '흔들림'] }];
}
function kChange(cur, next) {
  if (next.note) return '<span class="kSame">' + next.note + '</span>';
  const diff = next.v - cur.v, text = next.dir ? next.d(Math.abs(diff)) : '';
  if (!next.dir) return cur.t === next.t ? '' : '<span class="kSame">다름</span>';
  if (Math.abs(diff) < 1e-9 || !/[1-9]/.test(text)) return '<span class="kSame">같음</span>';
  const good = diff * next.dir > 0;
  return '<span class="' + (good ? 'kUp' : 'kDown') + '">' + (diff > 0 ? '▲ ' : '▼ ') + text + (next.dir < 0 ? ' ' + (next.word || ['빠름', '느림'])[diff < 0 ? 0 : 1] : '') + '</span>';
}
// 비교표 아래의 설명: 대기 범위와 한계가 되는 장비, 규격
function kFacts(k, a, v) {
  if (k === 'cool') return '';
  const x = kKit(k, a, v), t = [];
  if (k !== 'reel') t.push((x.neck ? '이 채비의 권장 중량은 ' + josa(KINDS[x.neck], '이', '가') + ' 한계예요.' : '낚싯대와 줄의 권장 중량이 같아요.') + ' 더 무거운 물고기도 도전할 수 있어요.');
  if (k !== 'rod') t.push('이 장비의 효과는 ' + waitWord(a.wait) + '. 입질 대기는 ' + sec1(x.lo) + '~' + sec1(x.hi) + '초 사이예요. 어종별 입질 비중은 바뀌지 않아요.');
  if (k !== 'line') { const wear = kKit(k, kWorn(k, v), v); if (x.ctl === 100 && wear.ctl === 100 && a.id !== kWorn(k, v).id) t.push('두 채비 모두 제어력이 최대 100이라 제압 성능은 같아요.'); }
  t.push('꽝과 랜딩 이탈 확률은 장비로 바뀌지 않아요.');
  if (k === 'line') t.push('규격 ' + a.n.split(' ').pop() + ' · ' + a.lb + ' lb (권장 중량은 게임 안의 기준이에요)');
  return '<p class="note">' + t.join('<br>') + '</p>';
}
// 목록에 짧게 보여줄 수치
const waitShort = p => '대기 ' + (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%';
const kMain = (k, a, v) => k === 'rod' ? '제어 ' + a.ctl + ' · ' + a.kg + ' kg' : k === 'reel' ? reelSize(a) + ' · 제어 ' + a.ctl + ' · ' + waitShort(a.wait) : k === 'line' ? a.kg + ' kg · ' + waitShort(a.wait) : k === 'cool' ? '최대 ' + a.c + '마리' : '×' + fmt(kStock(a));
// 폭이 좁은 곳에 쓰는 대표 수치
const kBrief = (k, a) => k === 'rod' ? a.kg + ' kg' : k === 'reel' ? reelSize(a) + ' · 제어 ' + a.ctl : kMain(k, a);
// 목록에 보여줄 현재 장비와의 차이. 실제 채비에 반영되는 값이라, 다른 장비가 한계면 중량은 동일로 나옵니다.
function kHint(k, a, v, w) {
  if (k === 'bait' || a.id === w.id || !kFits(k, a, v)) return '';
  const list = [], add = (n, x, text) => { if (Math.abs(x) > 1e-9 && /[1-9]/.test(text)) list.push({ up: x > 0, t: n + ' ' + text }); };
  const plus = (x, unit = '') => (x > 0 ? '+' : '−') + fmt(Math.abs(x)) + unit;
  if (k === 'cool') add('보관', a.c - w.c, plus(a.c - w.c, '마리'));
  else {
    const x = kKit(k, a, v), y = kKit(k, w, v), s = y.avg - x.avg, same = k !== 'reel' && a.kg !== w.kg && x.kg === y.kg;
    if (k !== 'line') add('제어', x.ctl - y.ctl, plus(x.ctl - y.ctl));
    if (k !== 'reel') add('권장', x.kg - y.kg, (x.kg > y.kg ? '+' : '−') + kgText(Math.abs(x.kg - y.kg)));
    if (k !== 'rod') add('대기', s, sec1(Math.abs(s)) + '초 ' + (s > 0 ? '빠름' : '느림'));
    if (same) { const t = '<span class="kSame">중량 동일</span>'; return list.map(i => '<span class="' + (i.up ? 'kUp' : 'kDown') + '">' + i.t + '</span>').concat(t).join(' · '); }
  }
  if (!list.length) return '<span class="kSame">현재와 수치 같음</span>';
  return (list.length === 1 ? '<i class="kPre">현재보다&nbsp;</i>' : '') + list.map(x => '<span class="' + (x.up ? 'kUp' : 'kDown') + '">' + x.t + '</span>').join(' · ');
}

// ---- 목록 고르기와 정렬 ----
// 추천순: 0 살 수 있고 나빠지는 수치가 없음, 1 살 수 있지만 장단점이 섞임, 2 돈이 모자란 개선 모델, 3 나머지, 4 보유
function kRank(k, a, v, w) {
  if (k === 'bait') return a.id === w.id ? 0 : S.inv[a.id] === 0 ? 1 : a.p <= S.gold ? 2 : 3;
  if (kOwned(k, a)) return 4;
  const old = kRaw(k, w, v), diff = kRaw(k, a, v).map(([x, dir], i) => (x - old[i][0]) * dir), up = diff.some(x => x > 1e-9), down = diff.some(x => x < -1e-9);
  return a.p <= S.gold ? up ? down ? 1 : 0 : 3 : up && !down ? 2 : 3;
}
const kPower = (k, a) => k === 'rod' || k === 'line' ? a.kg : k === 'reel' ? a.ctl : k === 'cool' ? a.c : kStock(a);
function kList(v) {
  const k = gearTab, m = kMem(), c = kFilters(v), had = a => k === 'bait' ? S.inv[a.id] != null : kOwned(k, a), worn = a => kWorn(k, kAim(k, a, v)), fit = a => kFits(k, a, v), mat = a => !c.mat || kMat(a) === c.mat;
  let l = page === 'shop' ? K[k].filter(a => fit(a) && mat(a) && (!m.afford || a.p <= S.gold && (k === 'bait' || !kOwned(k, a))) && (!m.unowned || !kOwned(k, a)) && (!c.size || a.size === c.size))
    : K[k].filter(a => (had(a) || a.id === worn(a).id) && mat(a)).filter(a => m.filter === 'all' ? true : m.filter === 'fav' ? starred(k, a.id) : m.filter === 'own' ? kStock(a) > 0 : m.filter === 'out' ? !kStock(a) : fit(a));
  const by = { rec: a => kRank(k, a, kAim(k, a, v), worn(a)), worn: a => a.id === worn(a).id ? 0 : 1, price: a => a.p, tier: a => -a.tier, power: a => -kPower(k, a), name: () => 0 }[m.sort] || (() => 0);
  return l.sort((a, b) => by(a) - by(b) || (m.sort === 'name' ? a.n.localeCompare(b.n, 'ko') : m.sort === 'worn' ? (b.tier ?? 0) - (a.tier ?? 0) || a.id - b.id : a.p - b.p || a.id - b.id));
}

// ---- 화면 ----
const kSelect = (name, label, options, value) => '<label class="kSel"><span class="sr">' + label + '</span><select data-k="' + name + '" aria-label="' + label + '">' + options.map(([v, t]) => '<option value="' + v + '"' + (v === value ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>';
const kImg = (k, a, view = '') => '<img src="' + gearArt(k, a.id, view) + '" data-art="' + k + '-' + a.id + '" alt="" width="' + (view ? 320 : 128) + '" height="' + (view ? 64 : 128) + '" decoding="async">';
// 낚싯줄은 그림 위에 호수를 글자로 겹쳐 보여줍니다.
const kPic = (k, a) => '<span class="kPic">' + kImg(k, a) + (k === 'line' ? '<i class="kSize">' + a.n.split(' ').pop() + '</i>' : '') + (a.tier != null ? tierBadge(a.tier, true) : '') + (starred(k, a.id) ? '<i class="kFav">★</i>' : '') + '</span>';
function kPrice(k, a, w) {
  const more = '<small>비교 ›</small>';
  if (k !== 'bait' && a.id === w.id) return '<span class="kTag wear">✓ ' + (k === 'cool' ? '사용 중' : '착용 중') + '</span>';
  if (k !== 'bait' && kOwned(k, a)) return '<span class="kTag own">보유' + more + '</span>';
  const one = k === 'bait' ? '1개 ' : '';
  return a.p <= S.gold ? '<span class="kTag buy">' + one + fmt(a.p) + '원' + more + '</span>' : '<span class="kTag poor">' + one + fmt(a.p) + '원<small>' + fmt(a.p - S.gold) + '원 부족</small></span>';
}
const kOn = k => k === 'bait' || k === 'cool' ? '사용 중' : '착용 중';
function kSay(k, a, v, w) {
  // 화면 낭독기가 읽는 상품 한 줄
  const n = kStock(a), shop = page === 'shop';
  return [a.n, TIERS[a.tier] && TIERS[a.tier].code + ' ' + TIERS[a.tier].name, k === 'bait' ? '보유 ' + n + '개' : kMain(k, a, v), a.id === w.id && kOn(k), !kFits(k, a, v) && kFor(k, a) + ' 전용', starred(k, a.id) && '즐겨찾기', shop && (k === 'bait' || !kOwned(k, a)) && (k === 'bait' ? '1개 ' : '') + fmt(a.p) + '원' + (a.p > S.gold ? ', ' + fmt(a.p - S.gold) + '원 부족' : '')].filter(Boolean).join(', ');
}
// 가방의 미끼 격자 한 칸
function kCell(a, view) {
  const k = gearTab, v = kAim(k, a, view), w = kWorn(k, v), on = a.id === w.id, fit = kFits(k, a, v), n = kStock(a), state = !fit ? kFor(k, a) + ' 전용' : !n ? '소진' : on ? '✓ 사용 중' : '';
  return '<button class="kItem' + (on ? ' cur' : '') + (fit ? '' : ' off') + (n ? '' : ' out') + '" data-act="kPick" data-val="' + a.id + '" aria-label="' + kSay(k, a, v, w) + '">' + kPic(k, a) + '<span class="kText"><b>' + a.n + '</b><span class="kNum">' + kMain(k, a, v) + '</span>' + (state ? '<span class="kState">' + state + '</span>' : '') + '</span></button>';
}
// 목록 한 줄: 그림, 모델명과 차이, 오른쪽 고정 폭 가격(상점) 또는 착용 표시(가방)
function kRow(a, view, rec) {
  const k = gearTab, v = kAim(k, a, view), w = kWorn(k, v), shop = page === 'shop', on = a.id === w.id, fit = kFits(k, a, v), n = kStock(a), aim = Object.keys(a.tb || {}).slice(0, 3).join(', ');
  const spec = k === 'rod' || k === 'reel' || k === 'line' ? kMain(k, a, v) : k === 'bait' ? '보유 ' + fmt(n) + '개' : k === 'cool' ? (on ? '보관 ' + S.bag.length + ' / ' + a.c + '마리' : '최대 ' + a.c + '마리') : '', uses = view.all ? ' · ' + zoneKeys(view.z).filter(x => kFits(k, a, kAt(x))).map(genreShort).join('·') : '';
  const why = !fit ? kFor(k, a) + ' 전용' : k === 'rod' && kOwned(k, a) && rodCap(a) > 1 ? rodMore(a, shop) : k === 'cool' && kOwned(k, a) && !on ? kBlock(k, a, v) ? S.bag.length + S.live.length - a.c + '마리 넘쳐서 교체 불가' : '교체 가능' : '';
  const hint = k === 'bait' ? '대상어 ' + (aim || '특정 어종 없음') : kHint(k, a, v, w);
  return '<button class="kItem' + (on ? ' cur' : '') + (fit ? '' : ' off') + '" data-act="kPick" data-val="' + a.id + '" aria-label="' + kSay(k, a, v, w) + '">' + kPic(k, a) +
    '<span class="kText"><span class="kName">' + (rec ? '<b><i class="kRec">추천</i> ' : '<b>') + a.n + '</b>' + '</span>' + (spec ? '<span class="kNum">' + spec + uses + '</span>' : '') +
    (k === 'cool' && on ? '<span class="meter"><span style="width:' + Math.min(100, 100 * S.bag.length / a.c) + '%"></span></span>' : '') + (hint ? '<span class="kDiff">' + hint + '</span>' : '') + (why ? '<span class="kState">' + why + '</span>' : '') + '</span>' +
    (shop ? kPrice(k, a, w) : on ? '<span class="kTag wear">✓ ' + kOn(k) + '</span>' : '<span class="kMore">비교 ›</span>') + '</button>';
}
// 기본 미끼가 떨어졌을 때만 무료 보충을 위에 보여줍니다.
const kFreeBait = v => gearTab === 'bait' && v.w === type() && !kStock(kBase()) && (v.cur || v.all && v.here) ? '<div class="kPeek"><p><b>' + kBase().n + ' 소진</b><small>기본 미끼는 다 쓰면 10개를 무료로 받아요.</small></p>' + btn('무료 10개 받기', 'refill', '', 'goldBtn') + '</div>' : '';
// 목록 아래의 안내: 둘러보기만으로는 낚시 장르가 바뀌지 않습니다.
function kPeekView(v) {
  if (v.cur) return '';
  return '<div class="kPeek"><p><b>지금은 ' + genreFull(nowKey()) + ' 중</b><small>' + (v.all ? ZONES[v.z] + ' 전체' : genreFull(v.key)) + ' 둘러보기는 낚시에 영향이 없어요.' + (v.here ? '' : ' ' + point().n + '에서는 할 수 없어요.') + '</small></p>' + (v.all ? '' : v.here ? btn('이 낚시법으로 변경', 'kUse', v.key, 'btn') : btn('가능한 포인트 보기', 'places', '@' + v.key, 'btn')) + '</div>';
}
// 릴이 필요 없는 장르에서 릴 탭을 열었을 때
const kReelOff = v => gearTab === 'reel' && !v.all && noReel(v.g);
const kNoReelView = v => '<div class="empty kNoReel">' + genreIcon(v.key) + '<b>' + genreFull(v.key) + '는 릴이 필요 없어요.</b>줄을 낚싯대 끝에 바로 묶어 쓰는 낚시예요.</div>' + btn('릴을 쓰는 ' + ZONES[v.z] + ' 장비 보기', 'kGenreTab', '*' + v.z, 'btn wide');
const kChips = (name, act, list, now) => '<div class="kChips" role="group" aria-label="' + name + '">' + list.map(([x, t]) => '<button aria-pressed="' + (x === now) + '" class="' + (x === now ? 'on' : '') + '" data-act="' + act + '" data-val="' + x + '">' + t + '</button>').join('') + '</div>';
const kMats = now => kChips('소재', 'kMat', [['', '전체'], ['PE', 'PE'], ['카본', '카본'], ['나일론', '나일론']], now);
const kSortNames = { rod: '중량순', reel: '제어순', line: '중량순', bait: '보유순', cool: '보관량순' };
function kSorts() {
  const k = gearTab, tier = k === 'rod' || k === 'reel' ? [['tier', '등급순']] : [];
  return [...(page === 'shop' ? [['rec', '추천순'], ['price', '가격순']] : [['worn', '착용 우선']]), ...tier, ['power', kSortNames[k]], ['name', '이름순']];
}

// ---- 가방 ----
function kitView() {
  if (!KINDS[gearTab]) gearTab = 'rod';
  const v = kView(), k = gearTab, off = kReelOff(v), m = kMem(), l = off ? [] : kList(v), face = v.all ? kAt(v.here ? nowKey() : zoneKeys(v.z)[0]) : v;
  let h = '<div class="kKinds" role="tablist" aria-label="장비 종류">' + Object.entries(KINDS).map(([j, t]) => {
    const none = j === 'reel' && noReel(face.g), a = kWorn(j, face), n = j === 'bait' ? kStock(a) : null;
    return '<button role="tab" aria-selected="' + (j === k) + '" class="' + (j === k ? 'on' : '') + '" data-act="kKind" data-val="' + j + '">' + (none ? '<span class="kNone">불필요</span>' : kImg(j, a)) + '<span>' + t + '</span>' + (n === 0 ? '<sup>소진</sup>' : '') + '</button>';
  }).join('') + '</div>';
  const place = '<button class="kPlace" data-act="odds" aria-label="' + point().n + ', 보유 ' + fmt(S.gold) + '원, 입질 확률 보기"><span>' + point().n + ' · 확률 ›</span><b>' + fmt(S.gold) + '원</b></button>';
  h += k === 'line' ? '<div class="kTop">' + kMats(m.mat) + '</div>' : k === 'cool' ? '' : genreTabs(v, place);
  if (off) return h + kNoReelView(v) + kPeekView(v);
  const filters = [['fit', '사용 가능'], ['all', '전체 보유'], ...(k === 'bait' ? [['own', '남은 미끼'], ['out', '소진']] : []), ['fav', '즐겨찾기']].map(([x, t]) => [x, t + (x === m.filter ? ' ' + l.length : '')]);
  h += kFreeBait(v) + '<div class="kTools">' + kSelect('filter', '필터', filters, m.filter) + kSelect('sort', '정렬', kSorts(), m.sort) + kCheck('간단히', 'kSimple', '', !!kUI.simple) + '</div>';
  h += l.length ? '<div class="kGrid ' + (k === 'bait' ? 'gear bait' : 'list') + (kUI.simple ? ' simple' : '') + '">' + l.map(a => k === 'bait' ? kCell(a, v) : kRow(a, v)).join('') + '</div>'
    : '<div class="empty">조건에 맞는 ' + KIND_NAME[k] + '가 없어요.</div><div class="actRow">' + btn('필터 초기화', 'kClear') + btn('상점에서 찾기', 'kMode', 'shop', 'goldBtn') + '</div>';
  if (k === 'cool') h += '<p class="note">잡은 물고기를 담는 쿨러예요. 물고기를 보거나 팔려면 쿨러를 여세요.</p>' + btn('쿨러 열기', 'bag', '', 'btn wide');
  h += kNotes(v);
  if (l.length) h += btn('상점에서 ' + KIND_NAME[k] + ' 더 보기', 'kMode', 'shop', 'btn wide');
  return h + (k === 'cool' ? '' : kPeekView(v));
}
const kNotes = v => (gearTab === 'rod' && v.g && noReel(v.g) ? '<p class="note">' + genreFull(v.key) + '는 릴이 필요 없어요.</p>' : '') + (v.g && bothWaters(v.g) && gearTab !== 'cool' ? kWNote : '');
const kWNote = '<p class="note">원투 로드·릴·줄은 민물과 바다가 함께 써요. 미끼만 따로 골라요.</p>';
const kCheck = (t, act, val, on) => '<button class="kCheck" role="checkbox" aria-checked="' + on + '" data-act="' + act + '" data-val="' + val + '"><i></i>' + t + '</button>';

// ---- 상점 ----
let kLast = 'rod'; // [장비]를 눌렀을 때 돌아갈 종류
function shopView() {
  if (!KINDS[gearTab]) gearTab = 'rod';
  const v = kView(), k = gearTab, off = kReelOff(v), w = v.all ? null : kWorn(k, v), m = kMem(), c = kFilters(v), l = off ? [] : kList(v), kit = k !== 'bait' && k !== 'cool'; if (kit) kLast = k;
  const tab = (t, act, val, on) => '<button role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + '" data-act="' + act + '" data-val="' + val + '">' + t + '</button>';
  let h = '<div class="kGroups" role="tablist" aria-label="상품 분류">' + tab('장비', 'kGroup', '', kit) + tab('미끼·채비', 'kKind', 'bait', k === 'bait') + tab('쿨러', 'kKind', 'cool', k === 'cool') + '</div>';
  const face = v.all ? kAt(v.here ? nowKey() : zoneKeys(v.z)[0]) : v;
  if (kit) h += '<div class="kKinds sub" role="tablist" aria-label="장비 종류">' + ['rod', 'reel', 'line'].map(j => tab(kImg(j, kWorn(j, face)) + '<span>' + KIND_NAME[j] + '</span>', 'kKind', j, j === k)).join('') + '</div>';
  const sizes = k === 'reel' ? kSizes(v) : [], count = Object.values(c).filter(Boolean).length;
  const more = (sizes.length > 1 ? kSelect('size', '릴 크기', [['', '크기'], ...sizes.map(z => [z, REEL_SIZE[z]])], c.size) : '') + (off ? '' : '<button class="btn kFilter' + (count ? ' on' : '') + '" data-act="kFilter" aria-haspopup="dialog">필터' + (count ? ' ' + count : '') + '</button>');
  h += k === 'line' ? '<div class="kTools">' + kMats(c.mat) + more + '</div>' : k === 'cool' ? '<div class="kTools">' + kChips('정렬', 'kSort', kSorts().filter(([x]) => x !== 'name'), m.sort) + more + '</div>' : genreTabs(v, more);
  if (off) return h + kNoReelView(v) + kPeekView(v);
  h += kFreeBait(v);
  // 지금 보는 목록의 이름과 착용 중인 장비, 정렬
  const title = k === 'cool' ? '쿨러' : (v.all ? ZONES[v.z] + ' 전체' : genreFull(v.key)) + ' ' + KIND_NAME[k];
  const nowText = v.all ? '' : k === 'bait' ? '×' + fmt(kStock(w)) : k === 'cool' ? S.bag.length + ' / ' + w.c + '마리' : kBrief(k, w);
  h += '<div class="kWear">' + (v.all ? '<div class="kNow"><b>' + title + '</b><span>상품 ' + l.length + '종 · 장르별 비교</span></div>'
    : '<button class="kNow" data-act="kPick" data-val="' + w.id + '" aria-label="' + title + ', ' + kOn(k) + ' ' + w.n + ' 상세"><b>' + title + '</b><span><small>' + kOn(k) + '</small> ' + (w.tier != null ? TIERS[w.tier].code + ' ' : '') + w.n + ' · ' + nowText + '</span></button>') + (k === 'cool' ? '' : kSelect('sort', '정렬', kSorts(), m.sort)) + '</div>';
  const first = m.sort === 'rec' && k !== 'bait' && l[0] && kAim(k, l[0], v), best = first && kRank(k, l[0], first, kWorn(k, first)) === 0 ? l[0].id : null;
  h += l.length ? '<div class="kGrid list shop ' + k + '">' + l.map(a => kRow(a, v, a.id === best)).join('') + '</div>'
    : '<div class="empty">조건에 맞는 ' + KIND_NAME[k] + '가 없어요.</div><div class="actRow">' + btn('필터 초기화', 'kClear') + btn('가방 보기', 'kMode', 'gear') + '</div>';
  if (k === 'cool') h += '<p class="note">쿨러를 사면 가지고 있는 것 중 가장 큰 쿨러가 자동으로 쓰여요.</p>';
  return h + kNotes(v) + (k === 'cool' ? '' : kPeekView(v));
}
function kFilterView() {
  const v = kView(), m = kMem(), n = kList(v).length, k = gearTab;
  return '<div class="kHead"><h3 id="kTitle" tabindex="-1">' + KIND_NAME[k] + ' 필터</h3><button data-act="kClose" aria-label="필터 닫기">×</button></div><div class="kBody">' +
    (k === 'line' ? '<p class="kLine">비교하고 장착할 낚시법</p><div class="kChips wrap" role="group" aria-label="비교 기준 낚시법">' + genreKeys().map(x => '<button aria-pressed="' + (x === v.key) + '" class="' + (x === v.key ? 'on' : '') + '" data-act="kLineFor" data-val="' + x + '">' + (bothWaters(x[0]) || genreShort(x) === '루어' ? WATERS[keyWater(x)] + ' ' : '') + genreShort(x) + '</button>').join('') + '</div>' : '') + '<div class="kChecks">' + kCheck('지금 살 수 있는 상품만', 'kToggle', 'afford', m.afford) + kCheck(k === 'bait' ? '가지고 있는 미끼 빼기' : '가지고 있는 장비 빼기', 'kToggle', 'unowned', m.unowned) + '</div></div>' +
    '<div class="kFoot"><div class="actRow">' + btn('초기화', 'kClear', '', 'btn') + btn(n + '개 상품 보기', 'kClose', '', 'goldBtn') + '</div></div>';
}

// ---- 비교창 ----
// 지금 장착할 수 없는 이유. 비어 있으면 가능
function kBlock(k, a, v) {
  if (!kFits(k, a, v)) return kGenreName(v.key) + '에서는 쓸 수 없어요 (' + kFor(k, a) + ' 전용)';
  const over = S.bag.length + S.live.length - a.c; // 던져 둔 채비마다 곧 잡을 1마리 자리도 필요
  if (k === 'cool') return over > 0 ? '물고기를 담을 자리가 ' + fmt(over) + '마리 모자라 바꿀 수 없어요' : '';
  return v.cur && inFight() ? '파이팅이 끝난 뒤 바꿀 수 있어요' : '';
}
function kQty(a) {
  // 수량 확인: 1 이상의 정수만
  const n = /^\d{1,7}$/.test(kCount.trim()) ? Number(kCount) : 0, cost = a.p * n, add = n;
  const why = n < 1 ? '1 이상의 정수로 입력하세요' : kStock(a) + add > 1e7 ? '한 번에 살 수 있는 수량을 넘었어요' : cost > S.gold ? fmt(cost - S.gold) + '원 부족' : '';
  return { n, cost, add, why };
}
function kBaitInfo(a, v, w) {
  const names = Object.keys(a.tb);
  if (!v.here) return '<p class="kLine">대상어 ' + (names.join(', ') || '특정 대상어 없음') + '</p><p class="note">입질 비중은 이 낚시법을 할 수 있는 포인트에서 볼 수 있어요.</p>';
  const next = odds(point(), v.g, a), old = new Map(odds(point(), v.g, w).map(x => [x.f.i, x.p])), hit = next.filter(x => a.tb[x.f.name]).slice(0, 3), list = hit.length ? hit : next.slice(0, 3), pc = x => x.toFixed(1) + '%';
  return '<p class="kLine">' + (hit.length ? '지금 이곳의 대상어 입질 비중' : names.length ? '이 미끼의 대상어(' + names.slice(0, 3).join(', ') + ')가 지금 이곳에는 없어요. 이곳의 입질 비중' : '특정 대상어가 없는 기본 미끼예요. 지금 이곳의 입질 비중') + '</p><div class="kTable">' + list.map(x => {
    const was = old.get(x.f.i) || 0, d = x.p - was, same = a.id === w.id;
    return '<div><span>' + x.f.name + '</span>' + (same ? '' : '<b>' + pc(was) + '</b>') + '<b>' + pc(x.p) + '</b>' + (same ? '' : '<em>' + (Math.abs(d) < .05 ? '<span class="kSame">같음</span>' : '<span class="' + (d > 0 ? 'kUp">▲ +' : 'kDown">▼ −') + Math.abs(d).toFixed(1) + '%p</span>') + '</em>') + '</div>';
  }).join('') + '</div><p class="note">' + month() + '월 ' + slots[slot()] + ', 수온 ' + temperature(point()) + '°C 기준. 시간과 날씨에 따라 달라져요.</p>';
}
function kDrawerView() {
  if (kPicked === FILTER) return kFilterView();
  const k = gearTab, a = get(k, kPicked), v = kAim(k, a, kView()), w = kWorn(k, v), shop = page === 'shop', same = a.id === w.id, fit = kFits(k, a, v), have = kOwned(k, a), block = kBlock(k, a, v), what = v.cur ? '' : kGenreName(v.key) + '에 ';
  const face = (x, t, cls) => '<div class="kFace ' + cls + '"><small>' + t + '</small>' + kPic(k, x) + '<b>' + x.n + '</b>' + (x.tier != null ? tierBadge(x.tier) : '') + '</div>';
  const solo = same || !fit;
  let h = '<div class="kFaces' + (solo ? ' one' : '') + (k === 'bait' ? ' low' : '') + '">' + (solo ? '' : face(w, k === 'bait' || k === 'cool' ? '사용 중' : '착용 중', '')) + face(a, same ? k === 'bait' || k === 'cool' ? '사용 중' : '착용 중' : have ? '보유' : '상점', 'new') + '</div>';
  const faces = h; h = '';
  if (k === 'rod') h += '<div class="kFull">' + kImg(k, a, 'full') + '</div>';
  if (k !== 'bait' && fit) {
    const next = kStats(k, a, v), old = kStats(k, w, v);
    h += '<div class="kTable' + (solo ? ' one' : '') + '">' + next.map((x, i) => '<div><span>' + x.n + '</span>' + (solo ? '' : '<b>' + old[i].t + '</b>') + '<b>' + x.t + '</b>' + (solo ? '' : '<em>' + kChange(old[i], x) + '</em>') + '</div>').join('') + '</div>' + kFacts(k, a, v);
  }
  if (k === 'bait') h += (fit ? kBaitInfo(a, v, w) : '') + '<p class="kLine">1개 ' + fmt(a.p) + '원 · 보유 ' + fmt(kStock(a)) + '개</p>';
  if (k === 'rod' && have && rodCap(a) > 1) h += rodBox(a, v);
  if (k !== 'cool' && !same) h += '<p class="kLine">적용할 낚시법 · <b>' + kGenreName(v.key) + '</b></p>';
  h += '<p class="kLine">쓸 수 있는 낚시법 · ' + kFor(k, a) + '</p>';
  if (bothWaters(v.g) && k !== 'bait' && k !== 'cool' && !same) h += '<p class="note">장착하면 ' + DB.gen[v.g] + '의 민물·바다 세팅이 함께 바뀌어요. 다른 낚시법은 그대로예요.</p>';
  if (k === 'cool' && !have) h += '<p class="note">사면 가진 것 중 가장 큰 쿨러가 자동으로 쓰여요. 보관 중인 물고기는 그대로예요.</p>';

  // 행동 영역
  let money = '', acts = '', qty = '';
  const no = t => '<button class="btn" disabled>' + t + '</button>', wear = have && !same ? block ? no(k === 'bait' ? '사용 불가' : '장착 불가') : btn(what + (k === 'bait' || k === 'cool' ? '사용하기' : '장착하기'), 'kWear', a.id, 'btn kEq') : '';
  if (k === 'bait' && shop) {
    const max = Math.max(1, Math.floor(S.gold / a.p));
    qty = '<div class="kQty"><div class="kPacks">' + [10, 50].map(n => btn('+' + n + '개', 'kQty', '+' + n, 'btn')).join('') + '</div><div class="kStep">' + '<button class="btn" data-act="kQty" data-val="-" aria-label="1개 빼기">−</button><input id="kN" type="text" inputmode="numeric" autocomplete="off" maxlength="7" aria-label="살 개수" value="' + escapeText(kCount) + '"><button class="btn" data-act="kQty" data-val="+" aria-label="1개 더하기">+</button><span>개</span></div></div>';
    money = '<div class="kMoney" id="kSum" aria-live="polite"></div>';
    acts = wear + '<button class="goldBtn" id="kBuyBait" data-act="kBuy" data-val="' + a.id + '">구매하기</button>';
    qty += '<p class="note">미끼를 사도 지금 쓰는 미끼는 바뀌지 않아요. 지금 돈으로 ' + (a.p <= S.gold ? '최대 ' + fmt(max) + '개까지 살 수 있어요.' : '1개도 살 수 없어요.') + '</p>';
  } else if (k === 'bait') acts = (wear || no(kStock(a) ? '사용 중' : '소진')) + btn('상점에서 보충', 'kStockUp', '', 'goldBtn');
  else if (same) acts = no(k === 'cool' ? '사용 중' : '착용 중');
  else if (have) acts = wear;
  else {
    const left = S.gold - a.p;
    money = '<div class="kMoney"><span>보유 <b>' + fmt(S.gold) + '원</b></span><span>가격 <b>' + fmt(a.p) + '원</b></span><span>' + (left < 0 ? '부족 <b class="kDown">' + fmt(-left) + '원</b>' : '구매 후 <b>' + fmt(left) + '원</b>') + '</span></div>';
    if (left < 0) acts = no(fmt(-left) + '원 부족') + btn('쿨러에서 판매하기', 'bag', '', 'goldBtn');
    else if (k === 'cool') acts = btn('구매하기', 'kBuy', a.id, 'goldBtn');
    else acts = btn('구매만 하기', 'kBuy', a.id, 'btn') + (block ? no('장착 불가') : btn('구매 후 ' + (v.cur ? '' : kGenreName(v.key) + '에 ') + '장착', 'kBuyWear', a.id, 'goldBtn'));
  }
  if (!fit && a.fit) acts += btn(DB.gen[a.fit[0]] + ' 장비로 보기', 'kGo', setKey(a.fit[0], type()), 'btn');
  const warn = block && !same ? '<p class="kWarn">' + block + '</p>' : '';
  return '<div class="kHead"><h3 id="kTitle" tabindex="-1">' + (same ? KIND_NAME[k] + ' 상세' : fit ? KIND_NAME[k] + ' 비교' : KIND_NAME[k] + ' 정보') + '</h3><button class="kStar" data-act="kStar" data-val="' + a.id + '" aria-pressed="' + starred(k, a.id) + '" aria-label="즐겨찾기">' + (starred(k, a.id) ? '★' : '☆') + '</button><button data-act="kClose" aria-label="비교창 닫기">×</button></div><div class="kBody">' + faces + qty + h + '</div><div class="kFoot">' + warn + money + '<div class="actRow">' + acts + '</div></div>';
}
function kSum() {
  const box = $('kSum'); if (!box) return;
  const a = get('bait', kPicked), q = kQty(a), b = $('kBuyBait');
  box.innerHTML = q.n < 1 ? '<span class="kDown">' + q.why + '</span>' : '<span>' + fmt(q.add) + '개 <b>' + fmt(q.cost) + '원</b></span><span>구매 후 재고 <b>' + fmt(kStock(a) + q.add) + '개</b></span><span>' + (q.why ? '<b class="kDown">' + q.why + '</b>' : '잔액 <b>' + fmt(S.gold - q.cost) + '원</b>') + '</span>';
  b.disabled = !!q.why;
}
const kTopBars = () => [$('sheet').querySelector('.sheetHead'), $('kBar')];
const kOpen = () => !!$('kDrawer');
function kDraw(focus) {
  let d = $('kDrawer');
  if (kPicked == null) return;
  if (!d) {
    const shade = document.createElement('div'); shade.id = 'kShade'; shade.dataset.act = 'kClose';
    d = document.createElement('section'); d.id = 'kDrawer'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'kTitle');
    $('sheet').append(shade, d); B.inert = true; for (const x of kTopBars()) x.inert = true;
  }
  const top = d.querySelector('.kBody')?.scrollTop || 0; focus ??= true; focus ||= d.contains(document.activeElement);
  d.innerHTML = kDrawerView(); d.querySelector('.kBody').scrollTop = top;
  const input = $('kN'); if (input) input.oninput = () => { kCount = input.value; kSum(); };
  kSum();
  if (focus) $('kTitle').focus({ preventScroll: true });
  B.querySelectorAll('.kItem').forEach(x => x.classList.toggle('sel', x.dataset.val === String(kPicked)));
}
// 보충하러 온 상점에서 원래 화면으로. 샀으면 같은 미끼의 상세를 다시 열어 늘어난 수량을 보여줍니다.
function kGoBack({ page: to, id }, bought) {
  kVisit(to);
  if (to === 'gear' && bought) { kPicked = id; kDraw(); }
  else kFocus(to === 'gear' ? '.kItem[data-val="' + id + '"]' : '[data-act=kRefill]');
}
function kClose(back = true) {
  const id = kPicked, from = back ? kReturn : null; kPicked = null; kCount = '1'; kReturn = null;
  if (!kOpen()) return;
  $('kDrawer').remove(); $('kShade').remove(); B.inert = false; for (const x of kTopBars()) x.inert = false;
  B.querySelectorAll('.kItem.sel').forEach(x => x.classList.remove('sel'));
  if (from) return kGoBack(from, false);
  if (back) (B.querySelector(id === FILTER ? '.kFilter' : '.kItem[data-val="' + id + '"]') || B.querySelector('.kNow'))?.focus({ preventScroll: true });
}
// refresh() 뒤에 불립니다: 머리줄의 탭, 글자 확대 여부, 열려 있던 비교창을 맞춥니다.
function kSync() {
  const info = !!INFO[page], kit = info || page === 'shop';
  $('sheet').classList.toggle('kit', kit); $('sheet').classList.toggle('info', info);
  $('kMeta').innerHTML = info ? infoMeta() : page === 'shop' ? '<button class="kPlace" data-act="odds" aria-label="' + point().n + ', 보유 ' + fmt(S.gold) + '원, 입질 확률 보기"><span>' + point().n + ' · 확률 ›</span><b>' + fmt(S.gold) + '원</b></button><button class="kGoBag" data-act="kMode" data-val="gear">가방</button>' : '';
  $('sheet').classList.toggle('slim', info && infoSlim());
  $('kBar').hidden = !info; $('kBar').innerHTML = info ? infoBar() : ''; if (info) heroPaint();
  if (!kit) return kClose(false);
  // 기기에서 글자를 키우면 열 수를 줄입니다.
  const probe = document.createElement('span'); probe.className = 'kProbe'; probe.textContent = '가'; B.append(probe);
  const zoom = probe.offsetHeight / 16; probe.remove();
  $('sheet').classList.toggle('kBig', zoom > 1.25); $('sheet').classList.toggle('kHuge', zoom > 1.7);
  if (kPicked != null) kDraw(false);
}

// ---- 구매와 장착 ----
function kPut(k, id, v) {
  // 원투 로드·릴·줄은 민물·바다 세팅이 공용이고, 미끼는 수역마다 따로입니다.
  if (k === 'cool') S.cool = id;
  else if (k === 'bait') S.sets[v.key].bait = id;
  else for (const key of Object.keys(S.sets)) if (key[0] === v.g) S.sets[key][k] = id;
}
function kDone(msg) {
  save(); tone(930); paint(); refresh();
  tell(storage ? msg : msg + ' · 이 기기에 저장하지 못했어요. 저장 공간을 확인하세요.');
}
// 조건을 모두 확인한 뒤 한 번에 반영합니다. 하나라도 어긋나면 아무것도 바꾸지 않습니다.
function kTrade(k, id, buying, wearing) {
  if (performance.now() < kBusy) return false; // 연달아 누른 두 번째 탭은 무시
  const a = get(k, id); if (!a) return false;
  const v = kAim(k, a, kView());
  const stop = why => { tell(why); return false; };
  let cost = 0, add = 0;
  if (buying) {
    if (k === 'bait') { const q = kQty(a); if (q.why) return stop(q.why); cost = q.cost; add = q.add; }
    else { if (S.own[k].includes(id)) return stop('이미 가지고 있어요.'); cost = a.p; if (cost > S.gold) return stop(fmt(cost - S.gold) + '원이 부족해요. 쿨러에서 물고기를 팔아 보세요.'); }
  } else if (!kOwned(k, a)) return stop(k === 'bait' ? '남은 미끼가 없어요.' : '아직 가지고 있지 않아요.');
  if (wearing) {
    const why = kBlock(k, a, v); if (why) return stop(why);
    if (v.cur && k !== 'cool' && !ready() && !withdraw()) return false; // 던져 둔 채비를 걷음. 쓴 미끼는 돌아오지 않음
  }
  kBusy = performance.now() + 450;
  S.gold -= cost;
  if (buying) { if (k === 'bait') S.inv[id] = kStock(a) + add; else S.own[k].push(id); }
  if (buying && k === 'cool') S.cool = S.own.cool.reduce((m, x) => get('cool', x).c > get('cool', m).c ? x : m);
  if (wearing) kPut(k, id, v);
  const where = v.cur || k === 'cool' ? '' : kGenreName(v.key) + '에 ', use = k === 'bait' || k === 'cool' ? '사용' : '장착';
  kCount = '1';
  kDone(k === 'bait' && buying ? a.n + ' ' + fmt(add) + '개 구매 완료' : a.n + (buying ? wearing ? ' 구매 · ' + where + '장착 완료' : ' 구매 완료' : ' ' + where + use + ' 완료'));
  return true;
}

// ---- 같은 낚싯대 여러 대 ----
const rodMore = (a, shop) => { const n = rodQty(S, a.id), cap = rodCap(a); return '보유 ' + n + '/' + cap + (shop && n < cap ? ' · ' + (n + 1) + '번째 ' + fmt(rodPrice(a, n + 1)) + '원' : ''); };
// 실제 거치할 수 고르기: 같은 모델을 가진 만큼, 장르의 최대 수까지
function layPicker(key) {
  const g = key[0], id = S.sets[key].rod, have = rodQty(S, id), now = laid(S, g, id);
  return '<div class="stepRow" role="radiogroup" aria-label="' + genreShort(key) + ' 거치 수">' + Array.from({ length: rodLimit(g) }, (_, i) => '<button role="radio" aria-checked="' + (now === i + 1) + '" data-act="kLay" data-val="' + g + ':' + (i + 1) + '"' + (i < have ? '' : ' disabled aria-label="' + (i + 1) + '대, 낚싯대가 부족해요"') + '>' + (i + 1) + '대</button>').join('') + '</div>';
}
function rodBox(a, v) {
  const n = rodQty(S, a.id), cap = rodCap(a), cost = n < cap ? rodPrice(a, n + 1) : 0, worn = S.sets[v.key].rod === a.id && rodLimit(v.g) > 1;
  return '<div class="vibBox"><b>같은 낚싯대 여러 대</b><small>' + rodMore(a, true) + (n < cap ? '' : ' · 최대로 가지고 있어요') + '</small>' + (worn ? layPicker(v.key) + '<small>자동낚시는 여러 대를 놓을수록 입질이 빨라지고 한 번에 한 마리를 잡아요. 수동낚시는 대마다 따로 입질이 와요.</small>' : rodLimit(v.g) > 1 ? '<small>장착하면 거치할 수를 고를 수 있어요.</small>' : '') +
    (n < cap ? '<button class="btn wide" data-act="kMoreRod" data-val="' + a.id + '"' + (cost > S.gold || moreBusy ? ' disabled' : '') + '>' + (moreBusy ? '구매 확인 중' : (n + 1) + '번째 구매 · ' + fmt(cost) + '원' + (cost > S.gold ? ' (' + fmt(cost - S.gold) + '원 부족)' : '')) + '</button>' : '') + '</div>';
}
function layRods(g, n) {
  if (n > rodQty(S, S.sets[Object.keys(S.sets).find(k => k[0] === g)].rod) || n > rodLimit(g)) return;
  S.lay = { ...S.lay, [g]: n }; save(); paint(); refresh(); ($('kDrawer') || B).querySelector('[data-act=kLay][data-val="' + g + ':' + n + '"]')?.focus({ preventScroll: true });
}
let moreBusy = false;
async function kMoreRod(id) {
  if (moreBusy || performance.now() < kBusy) return;
  const a = get('rod', id), nth = rodQty(S, id) + 1, price = rodPrice(a, nth), why = buyRod(structuredClone(S), id, nth, price); if (why) return tell(why);
  moreBusy = true; refresh();
  const r = window.mulbitBuyRod ? await window.mulbitBuyRod(id, nth, price).catch(() => ({ why: '연결이 끊겨 사지 않았어요.' })) : { local: true }; moreBusy = false;
  const no = r.why || buyRod(S, id, nth, price); if (no) { refresh(); return tell(no, 4000); } // 서버가 확인한 것과 같은 규칙으로 화면의 저장본에도 반영
  if (r.rev) S.rev = r.rev; kBusy = performance.now() + 450; kDone(a.n + ' ' + nth + '번째 구매 완료 · 거치할 수를 골라 주세요');
}

function kGoto(change) {
  // 탭이나 낚시법을 바꿀 때: 지금 목록 위치를 기억하고, 선택을 풀고, 바뀐 화면의 위치를 되살립니다.
  kSpots[kTile()] = B.scrollTop; kClose(false); change();
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) B.animate([{ opacity: .35 }, { opacity: 1 }], 160);
  $('title').textContent = titles[page]; $('back').style.visibility = stack.length ? 'visible' : 'hidden';
  refresh(false); B.scrollTop = kSpots[kTile()] || 0;
}
// 내 정보·가방과 상점 사이를 오갈 때: '이전' 버튼으로 돌아올 수 있게 기록하고, 이미 온 길이면 되돌아갑니다.
function kVisit(to) {
  if (stack.length && stack[stack.length - 1][0] === to) stack.pop(); else stack.push([page, arg, B.scrollTop]);
  kGoto(() => page = to);
}
// 상점의 미끼 구매창을 열고, 끝나면 지금 화면으로 돌아오게 합니다.
function kSupply(id) {
  const from = { page, id };
  kGoto(() => gearTab = 'bait'); kVisit('shop');
  if (id === kBase().id && !kStock(kBase()) && kView().cur) return; // 무료 보충 안내가 보이도록 창을 열지 않음
  kPicked = id; kDraw(); kReturn = from;
}
// game.html의 클릭 처리에서 먼저 불립니다. 처리했으면 true
function gearAct(k, val) {
  if (genreAct(k, val)) return true;
  if (infoAct(k, val)) return true;
  if (k === 'kPick') { kPicked = +val; kCount = '1'; kDraw(); }
  else if (k === 'kClose') kClose();
  else if (k === 'kKind') { if (val !== gearTab) { kGoto(() => gearTab = val); kFocus('[data-act=kKind].on'); } }
  else if (k === 'kGroup') { if (gearTab === 'bait' || gearTab === 'cool') { kGoto(() => gearTab = kLast); kFocus('[data-act=kGroup]'); } }
  else if (k === 'kMode') { if (val !== page) { if (val === 'shop' || page === 'shop') kVisit(val); else kGoto(() => page = val); $('kBar').querySelector('.on')?.focus({ preventScroll: true }); } }
  else if (k === 'kFilter') { kPicked = FILTER; kDraw(); }
  else if (k === 'kSimple') { kSetUI('simple', !kUI.simple); refresh(); kFocus('[data-act=kSimple]'); }
  else if (k === 'kMat' || k === 'kSort') { kMem()[k === 'kMat' ? 'mat' : 'sort'] = val; refresh(false); kFocus('[data-act=' + k + '].on'); }
  else if (k === 'kGo') kGoto(() => kBrowse = val);
  else if (k === 'kStockUp') kSupply(kPicked);
  else if (k === 'kUse') genreApply(val);
  else if (k === 'kToggle') { const m = kMem(); m[val] = !m[val]; refresh(); $('kDrawer')?.querySelector('[data-val="' + val + '"]')?.focus(); }
  else if (k === 'kClear') { Object.assign(kMem(), { filter: 'fit', afford: false, unowned: false, mat: '', size: '' }); refresh(false); }
  else if (k === 'kStar') { const key = gearTab + '-' + val; S.fav = starred(gearTab, +val) ? S.fav.filter(x => x !== key) : [...(S.fav || []), key]; save(); refresh(); $('kDrawer').querySelector('.kStar').focus(); }
  else if (k === 'kQty') { const n = parseInt(kCount, 10) || 0; kCount = String(val[0] === '+' ? Math.min(9999999, n + (+val.slice(1) || 1)) : val === '-' ? Math.max(1, n - 1) : val); $('kN').value = kCount; kSum(); }
  else if (k === 'kBuy') { const from = kReturn; if (kTrade(gearTab, +val, true, false) && from) kGoBack(from, true); }
  else if (k === 'kMoreRod') kMoreRod(+val);
  else if (k === 'kLay') { const [g, n] = val.split(':'); layRods(g, +n); }
  else if (k === 'kBuyWear') kTrade(gearTab, +val, true, true);
  else if (k === 'kWear') kTrade(gearTab, +val, false, true);
  else return false;
  return true;
}
const kFocus = q => B.querySelector(q)?.focus({ preventScroll: true });
document.addEventListener('change', e => {
  const k = e.target.dataset?.k; if (!k) return;
  kMem()[k] = e.target.value; refresh(false);
  B.querySelector('[data-k="' + k + '"]')?.focus({ preventScroll: true });
});
// 비교창이 열려 있는 동안 Tab은 비교창 안에서만 돌고, Esc는 비교창만 닫습니다.
window.addEventListener('keydown', e => {
  if (!kOpen()) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); kClose(); }
  if (e.key !== 'Tab') return;
  const l = [...$('kDrawer').querySelectorAll('button:not(:disabled),input,select')], first = l[0], last = l[l.length - 1], at = document.activeElement;
  if (e.shiftKey && (at === first || at.id === 'kTitle')) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
}, true);
// 화면 키보드가 올라오면 비교창을 그 위로 올립니다.
window.visualViewport?.addEventListener('resize', () => { const d = document.getElementById('kDrawer'), v = window.visualViewport; if (d) d.style.setProperty('--kb', Math.max(0, Math.round(innerHeight - v.height * v.scale)) + 'px'); });
