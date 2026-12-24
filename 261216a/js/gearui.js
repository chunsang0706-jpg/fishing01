// 태클박스와 상점: 장비 등급 표기, 목록, 비교창, 구매와 장착.
// game.html의 상태(S, K, page, gearTab ...)와 계산 함수(biteWait, rigPower, odds ...)를 함께 씁니다.

// ---- 장비 등급 (A안): 이름·표시 코드·색의 원본은 여기 한 곳입니다. 저장 데이터에는 숫자 tier만 있습니다. ----
// 마스터와 시그니처는 표시 정의만 준비해 둔 등급입니다. 판매하거나 화면에 미리 보여주지 않습니다.
const TIERS = [
  { code: 'T1', name: '베이직', color: '#B9C6D3' }, { code: 'T2', name: '스탠다드', color: '#58D493' }, { code: 'T3', name: '어드밴스', color: '#65B6FF' },
  { code: 'T4', name: '프로', color: '#C195FF' }, { code: 'T5', name: '엘리트', color: '#FFB759' }, { code: 'T6', name: '마스터', color: '#FF7984' }, { code: 'T7', name: '시그니처', color: '#4DE6D6' }
];
const tierBadge = (t, short) => TIERS[t] ? '<span class="tier" style="background:' + TIERS[t].color + '">' + TIERS[t].code + (short ? '' : ' ' + TIERS[t].name) + '</span>' : '';
const tierList = () => TIERS.filter((_, t) => K.rod.some(a => a.tier === t)).map(t => t.name).join(', ');

const KINDS = { rod: '로드', reel: '릴', line: '줄', bait: '미끼', cool: '쿨러' }, KIND_NAME = { rod: '낚싯대', reel: '릴', line: '낚싯줄', bait: '미끼·채비', cool: '쿨러' };
let gearTab = 'rod';      // 보고 있는 장비 종류
let kBrowse = '';         // 둘러보는 세팅 키(U, D, Wr, Wo ...). 비어 있으면 지금 낚시 중인 세팅
let kPicked = null, kCount = '1', kBusy = 0;
const kMemo = {}, kSpots = {};  // 탭별 필터·정렬과 목록 위치 (게임을 켜 둔 동안 유지)

// 둘러보는 낚시법. 탐색만으로는 S를 바꾸지 않습니다.
function kView() {
  const now = S.genre + (S.genre === 'W' ? type() : ''), key = kBrowse && S.sets[kBrowse] ? kBrowse : now, g = key[0], w = key[1] || ('UD'.includes(g) ? 'r' : 'o');
  return { key, g, w, cur: key === now, here: methods(point()).includes(g) && (g !== 'W' || w === type()) };
}
const kGenreName = key => DB.gen[key[0]] + (key[1] ? key[1] === 'r' ? ' · 민물' : ' · 바다' : '');
const kKeys = () => Object.keys(DB.gen).flatMap(g => g === 'W' ? ['Wr', 'Wo'] : [g]);
const kFits = (k, a, v) => k === 'rod' ? fits(a, v.g) : k === 'reel' ? v.g !== 'D' && reelFits(a, v.g) : k === 'bait' ? a.water === v.w && a.g.includes(v.g) : true;
const kWorn = (k, v) => k === 'cool' ? cool() : get(k, S.sets[v.key][k]);
const kStock = a => S.inv[a.id] || 0;
const kOwned = (k, a) => k === 'bait' ? kStock(a) > 0 : S.own[k].includes(a.id);
const kFor = (k, a) => k === 'bait' ? sign(a.g).replace('원투낚시', '원투낚시(' + (a.water === 'r' ? '민물' : '바다') + ')') : a.fit ? sign(a.fit) : '모든 낚시법';
const kBase = () => get('bait', fresh().sets[S.genre + (S.genre === 'W' ? type() : '')].bait);
const kMem = () => kMemo[page + gearTab] ??= { filter: 'fit', sort: page === 'shop' ? 'rec' : 'worn', afford: false, unowned: false };
const kTile = () => page + gearTab + kView().key;
const starred = (k, id) => (S.fav || []).includes(k + '-' + id);

// ---- 수치 ----
const sec1 = n => n.toFixed(1);
// 다른 장비는 그대로 두고 k만 a로 바꿨을 때의 채비
function kRig(k, a, v) { const r = { rod: kWorn('rod', v), reel: kWorn('reel', v), line: kWorn('line', v) }; if (r[k]) r[k] = a; return r; }
function kWait(k, a, v) { const r = kRig(k, a, v); return [0, 1].map(u => biteWait(u, r.rod, r.reel, r.line, v.g)); }
// 추천순에 쓰는 원래 수치. dir 1은 클수록, -1은 작을수록 좋음
function kRaw(k, a) {
  return k === 'rod' ? [[a.cap, 1], [a.sec, -1]] : k === 'reel' ? [[a.pw, 1], [a.m, -1], [a.ws, -1]] : k === 'line' ? [[a.lb, 1], [a.m, 1], [a.bite, 1]] : k === 'cool' ? [[a.c, 1]] : [];
}
// 비교표 한 줄: n 이름, v 비교값, t 표시, dir 좋은 방향(0이면 우열 없음), d 차이 표시
function kStats(k, a, v) {
  const num = (n, val, unit = '', digits = 0, pre = '') => ({ n, v: val, t: pre + (digits ? val.toFixed(digits) : fmt(val)) + unit, dir: 1, d: x => (digits ? x.toFixed(digits) : fmt(x)) + unit });
  if (k === 'cool') return [num('최대 보관', a.c, '마리')];
  if (k === 'bait') return [];
  const w = kWait(k, a, v), r = kRig(k, a, v);
  const wait = { n: '예상 입질 대기', v: (w[0] + w[1]) / 2, t: sec1(w[0]) + '~' + sec1(w[1]) + '초', dir: -1, d: x => sec1(x) + '초' };
  const power = num('채비 전체 힘', rigPower(r.rod, r.reel, r.line, v.g), '', 1);
  if (k === 'rod') return [num('힘', a.cap), wait, power];
  if (k === 'reel') return [num('힘 배율', a.pw, '', 2, '×'), num('제어', 100 * (1 - a.m), '%'), wait, power, { n: '규격', v: 0, t: String(reelSize(a, v.g)), dir: 0 }];
  return [num('강도', a.lb, ' lb'), num('힘 배율', a.m, '', 2, '×'), num('입질 지수', a.bite, '', 2), wait, power];
}
function kChange(cur, next) {
  const diff = next.v - cur.v, text = next.dir ? next.d(Math.abs(diff)) : '';
  if (!next.dir) return cur.t === next.t ? '' : '<span class="kSame">다름</span>';
  if (Math.abs(diff) < 1e-9 || !/[1-9]/.test(text)) return '<span class="kSame">같음</span>';
  const good = diff * next.dir > 0;
  return '<span class="' + (good ? 'kUp' : 'kDown') + '">' + (diff > 0 ? '▲ ' : '▼ ') + text + (next.dir < 0 ? diff < 0 ? ' 빠름' : ' 느림' : '') + '</span>';
}
// 목록에 짧게 보여줄 수치
const kMain = (k, a, v) => k === 'rod' ? '힘 ' + a.cap : k === 'reel' ? '규격 ' + reelSize(a, v.g) : k === 'line' ? a.lb + ' lb' : k === 'cool' ? '최대 ' + a.c + '마리' : '×' + fmt(kStock(a));
function kHint(k, a, v, w) {
  // 상점 목록: 지금 장비와의 차이 한두 가지
  const lead = k === 'line' ? '' : '<span>' + kMain(k, a, v) + '</span>';
  if (a.id === w.id || !kFits(k, a, v)) return lead;
  const part = (name, x, unit, d = 0) => Math.abs(x) < 1e-9 ? '' : '<span class="' + (x > 0 ? 'kUp">' : 'kDown">') + name + (x > 0 ? '▲' : '▼') + (d ? Math.abs(x).toFixed(d) : fmt(Math.abs(x))) + unit + '</span>';
  if (k === 'reel') return lead + (part('제어 ', 100 * (w.m - a.m), '%') || part('힘 ', a.pw - w.pw, '', 2));
  if (k === 'rod' || k === 'line') {
    const wait = kWait(k, a, v), was = kWait(k, w, v), s = (wait[0] + wait[1] - was[0] - was[1]) / 2, time = Math.abs(s) < .05 ? '' : '<span class="' + (s < 0 ? 'kUp' : 'kDown') + '">대기 ' + (s < 0 ? '▼' : '▲') + sec1(Math.abs(s)) + '초</span>';
    return lead + (k === 'rod' ? part('', a.cap - w.cap, '') : part('강도 ', a.lb - w.lb, ' lb')) + time;
  }
  return k === 'cool' ? lead + part('', a.c - w.c, '마리') : '';
}

// ---- 목록 고르기와 정렬 ----
// 추천순: 0 살 수 있고 나빠지는 수치가 없음, 1 살 수 있지만 장단점이 섞임, 2 돈이 모자란 개선 모델, 3 나머지, 4 보유
function kRank(k, a, v, w) {
  if (k === 'bait') return a.id === w.id ? 0 : S.inv[a.id] === 0 ? 1 : a.p <= S.gold ? 2 : 3;
  if (kOwned(k, a)) return 4;
  const old = kRaw(k, w), diff = kRaw(k, a).map(([x, dir], i) => (x - old[i][0]) * dir), up = diff.some(x => x > 1e-9), down = diff.some(x => x < -1e-9);
  return a.p <= S.gold ? up ? down ? 1 : 0 : 3 : up && !down ? 2 : 3;
}
const kPower = (k, a) => k === 'rod' ? a.cap : k === 'reel' ? a.pw * 10 - a.m : k === 'line' ? a.lb : k === 'cool' ? a.c : kStock(a);
function kList(v, w) {
  const k = gearTab, m = kMem(), had = a => k === 'bait' ? S.inv[a.id] != null : kOwned(k, a);
  let l = page === 'shop' ? K[k].filter(a => kFits(k, a, v) && (!m.afford || a.p <= S.gold && (k === 'bait' || !kOwned(k, a))) && (!m.unowned || !kOwned(k, a)))
    : K[k].filter(a => had(a) || a.id === w.id).filter(a => m.filter === 'all' ? true : m.filter === 'fav' ? starred(k, a.id) : m.filter === 'own' ? kStock(a) > 0 : m.filter === 'out' ? !kStock(a) : kFits(k, a, v));
  const by = { rec: a => kRank(k, a, v, w), worn: a => a.id === w.id ? 0 : 1, price: a => a.p, tier: a => -a.tier, power: a => -kPower(k, a), name: () => 0 }[m.sort] || (() => 0);
  return l.sort((a, b) => by(a) - by(b) || (m.sort === 'name' ? a.n.localeCompare(b.n, 'ko') : m.sort === 'worn' ? (b.tier ?? 0) - (a.tier ?? 0) || a.id - b.id : a.p - b.p || a.id - b.id));
}

// ---- 화면 ----
const kSelect = (name, label, options, value) => '<label class="kSel"><span class="sr">' + label + '</span><select data-k="' + name + '" aria-label="' + label + '">' + options.map(([v, t]) => '<option value="' + v + '"' + (v === value ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>';
const kImg = (k, a, view = '') => '<img src="' + gearArt(k, a.id, view) + '" data-art="' + k + '-' + a.id + '" alt="" width="' + (view ? 320 : 128) + '" height="' + (view ? 64 : 128) + '" decoding="async">';
// 낚싯줄은 그림 위에 호수를 글자로 겹쳐 보여줍니다.
const kPic = (k, a) => '<span class="kPic">' + kImg(k, a) + (k === 'line' ? '<i class="kSize">' + a.n.split(' ').pop() + '</i>' : '') + (a.tier != null ? tierBadge(a.tier, true) : '') + (starred(k, a.id) ? '<i class="kFav">★</i>' : '') + '</span>';
function kPrice(k, a, v, w) {
  if (k !== 'bait' && a.id === w.id) return '<span class="kTag wear">✓ ' + (k === 'cool' ? '사용 중' : '착용 중') + '</span>';
  if (k !== 'bait' && kOwned(k, a)) return '<span class="kTag own">보유</span>';
  const unit = k === 'bait' ? a.q + '개 ' : '';
  return a.p <= S.gold ? '<span class="kTag buy">' + unit + fmt(a.p) + '원</span>' : '<span class="kTag poor">' + unit + fmt(a.p) + '원<small>' + fmt(a.p - S.gold) + '원 부족</small></span>';
}
function kCard(a, v, w, rec) {
  const k = gearTab, shop = page === 'shop', on = a.id === w.id, fit = kFits(k, a, v), n = kStock(a);
  const state = shop ? (k === 'bait' ? on ? '✓ 사용 중' : n ? '보유 ' + fmt(n) : '' : '') : !fit ? kFor(k, a) + ' 전용' : on ? '✓ ' + (k === 'bait' && !n ? '소진' : k === 'bait' || k === 'cool' ? '사용 중' : '착용 중') : k === 'bait' && !n ? '소진' : '';
  const say = [a.n, TIERS[a.tier] && TIERS[a.tier].code + ' ' + TIERS[a.tier].name, k === 'bait' ? '보유 ' + n + '개' : kMain(k, a, v), on && (k === 'bait' || k === 'cool' ? '사용 중' : '착용 중'), !fit && kFor(k, a) + ' 전용', starred(k, a.id) && '즐겨찾기', shop && (k === 'bait' || !kOwned(k, a)) && (k === 'bait' ? a.q + '개 ' : '') + fmt(a.p) + '원' + (a.p > S.gold ? ', ' + fmt(a.p - S.gold) + '원 부족' : '')].filter(Boolean).join(', ');
  const stat = k === 'line' ? a.lb + ' lb · 입질 지수 ' + a.bite.toFixed(2) : shop ? '' : kMain(k, a, v);
  return '<button class="kItem' + (on ? ' cur' : '') + (fit ? '' : ' off') + (k === 'bait' && !n && !shop ? ' out' : '') + '" data-act="kPick" data-val="' + a.id + '" aria-label="' + say + '">' + kPic(k, a) +
    '<span class="kText"><b>' + (rec ? '<i class="kRec">추천</i> ' : '') + a.n + '</b>' + (stat ? '<span class="kNum">' + stat + '</span>' : '') + (shop ? '<span class="kDiff">' + kHint(k, a, v, w) + '</span>' : '') + (state ? '<span class="kState">' + state + '</span>' : '') + '</span>' + (shop ? kPrice(k, a, v, w) : '') + '</button>';
}
function kitView() {
  const shop = page === 'shop', v = kView(), here = methods(point());
  if (!KINDS[gearTab] || gearTab === 'reel' && v.g === 'D') gearTab = 'rod';
  const k = gearTab, w = kWorn(k, v), m = kMem(), tiered = k === 'rod' || k === 'reel';
  const spot = key => here.includes(key[0]) && (!key[1] || key[1] === type());
  const now = S.genre + (S.genre === 'W' ? type() : '');
  let h = '<div class="kTop">' + kSelect('genre', '낚시법 둘러보기', kKeys().map(x => [x, (x === now ? '✓ ' : '') + kGenreName(x) + (x !== now && spot(x) ? ' (가능)' : '')]), v.key) +
    '<button class="kPlace" data-act="odds" aria-label="' + point().n + ', 보유 ' + fmt(S.gold) + '원, 입질 확률 보기"><span>' + point().n + ' · 확률 ›</span><b>' + fmt(S.gold) + '원</b></button></div>';
  if (!v.cur) h += '<div class="kPeek"><p><b>현재 ' + kGenreName(now) + '</b> · ' + kGenreName(v.key) + ' 둘러보는 중' + (v.here ? '' : '<small>' + point().n + '에서는 할 수 없는 낚시법이에요.</small>') + '</p>' + (v.here ? btn('이 낚시법으로 변경', 'kUse', v.key, 'btn') : btn('가능한 포인트 보기', 'places', '@' + v.key, 'btn')) + '</div>';
  h += '<div class="kKinds" role="tablist" aria-label="장비 종류">' + Object.entries(KINDS).map(([j, t]) => {
    const off = j === 'reel' && v.g === 'D', a = kWorn(j, v), n = j === 'bait' ? kStock(a) : null;
    return '<button role="tab" aria-selected="' + (j === k) + '" class="' + (j === k ? 'on' : '') + '" data-act="kKind" data-val="' + j + '"' + (off ? ' disabled aria-label="릴, 민물 대낚시는 릴을 쓰지 않아요"' : '') + '>' + (off ? '<span class="kNone">없음</span>' : kImg(j, a)) + '<span>' + t + '</span>' + (n === 0 ? '<sup>소진</sup>' : '') + '</button>';
  }).join('') + '</div>';
  const nowText = k === 'bait' ? '×' + fmt(kStock(w)) : k === 'rod' ? '힘 ' + w.cap + ' · ' + kStats(k, w, v)[1].t : kMain(k, w, v);
  h += '<button class="kNow" data-act="kPick" data-val="' + w.id + '" aria-label="현재 ' + KIND_NAME[k] + ' ' + w.n + ' 상세"><small>' + (k === 'bait' || k === 'cool' ? '사용 중' : '현재') + '</small>' + (w.tier != null ? tierBadge(w.tier, true) : '') + '<b>' + w.n + '</b><span>' + nowText + '</span><i>상세 ›</i></button>';
  // 기본 미끼가 떨어졌을 때만 무료 보충을 위에 보여줍니다.
  if (k === 'bait' && v.cur && !kStock(kBase())) h += '<div class="kPeek"><p><b>' + kBase().n + ' 소진</b><small>기본 미끼는 다 쓰면 10개를 무료로 받아요.</small></p>' + btn('무료 10개 받기', 'refill', '', 'goldBtn') + '</div>';
  const l = kList(v, w);
  const sorts = [...(shop ? [['rec', '추천순'], ['price', '가격순']] : [['worn', '착용 우선']]), ...(tiered ? [['tier', '등급순']] : []), ['power', { rod: '힘순', reel: '제어순', line: '강도순', bait: '보유순', cool: '보관순' }[k]], ['name', '이름순']];
  h += '<div class="kTools">' + (shop ? '' : '<span class="kHow">' + KIND_NAME[k] + ' ' + l.length + '종</span>' + kSelect('filter', '필터', [['fit', '사용 가능'], ['all', '전체 보유'], ...(k === 'bait' ? [['own', '남은 미끼'], ['out', '소진']] : []), ['fav', '즐겨찾기']], m.filter)) + kSelect('sort', '정렬', sorts, m.sort) +
    (shop ? [['afford', '구매 가능'], ['unowned', '보유 제외']].map(([x, t]) => '<button class="kCheck" role="checkbox" aria-checked="' + m[x] + '" data-act="kToggle" data-val="' + x + '"><i></i>' + t + '</button>').join('') : '') + '</div>';
  const best = shop && m.sort === 'rec' && k !== 'bait' && l[0] && kRank(k, l[0], v, w) === 0 ? l[0].id : null;
  h += l.length ? '<div class="kGrid ' + page + ' ' + k + '">' + l.map(a => kCard(a, v, w, a.id === best)).join('') + '</div>'
    : '<div class="empty">조건에 맞는 ' + KIND_NAME[k] + '가 없어요.</div><div class="actRow">' + btn('필터 초기화', 'kClear') + (shop ? btn('태클박스 보기', 'kMode', 'gear') : btn('상점에서 찾기', 'kMode', 'shop', 'goldBtn')) + '</div>';
  if (k === 'cool') h += '<p class="note">쿨러를 사면 가지고 있는 것 중 가장 큰 쿨러가 자동으로 쓰여요.</p>';
  if (v.g === 'W' && k !== 'cool') h += '<p class="note">원투 로드·릴·줄은 민물과 바다가 함께 써요. 미끼만 따로 골라요.</p>';
  if (!shop && l.length) h += btn('상점에서 ' + KIND_NAME[k] + ' 더 보기', 'kMode', 'shop', 'btn wide');
  return h;
}

// ---- 비교창 ----
// 지금 장착할 수 없는 이유. 비어 있으면 가능
function kBlock(k, a, v) {
  if (!kFits(k, a, v)) return kGenreName(v.key) + '에서는 쓸 수 없어요 (' + kFor(k, a) + ' 전용)';
  if (k === 'cool') return S.bag.length + (ready() ? 0 : 1) > a.c ? '쿨러에 든 물고기가 ' + a.c + '마리보다 많아 바꿀 수 없어요' : '';
  return v.cur && ['fight', 'haul'].includes(phase) ? '파이팅이 끝난 뒤 바꿀 수 있어요' : '';
}
function kQty(a) {
  // 묶음 수 확인: 1 이상의 정수만
  const n = /^\d{1,7}$/.test(kCount.trim()) ? Number(kCount) : 0, cost = a.p * n, add = a.q * n;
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
  const k = gearTab, v = kView(), a = get(k, kPicked), w = kWorn(k, v), shop = page === 'shop', same = a.id === w.id, fit = kFits(k, a, v), have = kOwned(k, a), block = kBlock(k, a, v), what = v.cur ? '' : kGenreName(v.key) + '에 ';
  const face = (x, t, cls) => '<div class="kFace ' + cls + '"><small>' + t + '</small>' + kPic(k, x) + '<b>' + x.n + '</b>' + (x.tier != null ? tierBadge(x.tier) : '') + '</div>';
  const solo = same || !fit;
  let h = '<div class="kFaces' + (solo ? ' one' : '') + (k === 'bait' ? ' low' : '') + '">' + (solo ? '' : face(w, k === 'bait' || k === 'cool' ? '사용 중' : '착용 중', '')) + face(a, same ? k === 'bait' || k === 'cool' ? '사용 중' : '착용 중' : have ? '보유' : '상점', 'new') + '</div>';
  const faces = h; h = '';
  if (k === 'rod') h += '<div class="kFull">' + kImg(k, a, 'full') + '</div>';
  if (k !== 'bait' && fit) {
    const next = kStats(k, a, v), old = kStats(k, w, v);
    h += '<div class="kTable' + (solo ? ' one' : '') + '">' + next.map((x, i) => '<div><span>' + x.n + '</span>' + (solo ? '' : '<b>' + old[i].t + '</b>') + '<b>' + x.t + '</b>' + (solo ? '' : '<em>' + kChange(old[i], x) + '</em>') + '</div>').join('') + '</div>';
  }
  if (k === 'bait') h += (fit ? kBaitInfo(a, v, w) : '') + '<p class="kLine">' + a.q + '개 묶음 · 보유 ' + fmt(kStock(a)) + '개</p>';
  h += '<p class="kLine">쓸 수 있는 낚시법 · ' + kFor(k, a) + '</p>';
  if (v.g === 'W' && k !== 'bait' && k !== 'cool' && !same) h += '<p class="note">장착하면 원투낚시의 민물·바다 세팅이 함께 바뀌어요. 다른 낚시법은 그대로예요.</p>';
  if (k === 'cool' && !have) h += '<p class="note">사면 가진 것 중 가장 큰 쿨러가 자동으로 쓰여요. 보관 중인 물고기는 그대로예요.</p>';

  // 행동 영역
  let money = '', acts = '', qty = '';
  const no = t => '<button class="btn" disabled>' + t + '</button>', wear = have && !same ? block ? no(k === 'bait' ? '사용 불가' : '장착 불가') : btn(what + (k === 'bait' || k === 'cool' ? '사용하기' : '장착하기'), 'kWear', a.id, 'btn kEq') : '';
  if (k === 'bait' && shop) {
    const max = Math.max(1, Math.floor(S.gold / a.p));
    qty = '<div class="kQty"><div class="kPacks">' + [1, 5, 10].map(n => btn(n + '묶음', 'kQty', n, 'btn' + (kCount === String(n) ? ' on' : ''))).join('') + '</div><div class="kStep">' + '<button class="btn" data-act="kQty" data-val="-" aria-label="한 묶음 빼기">−</button><input id="kN" type="text" inputmode="numeric" autocomplete="off" maxlength="7" aria-label="살 묶음 수" value="' + escapeText(kCount) + '"><button class="btn" data-act="kQty" data-val="+" aria-label="한 묶음 더하기">+</button><span>묶음</span></div></div>';
    money = '<div class="kMoney" id="kSum" aria-live="polite"></div>';
    acts = wear + '<button class="goldBtn" id="kBuyBait" data-act="kBuy" data-val="' + a.id + '">구매하기</button>';
    qty += '<p class="note">미끼를 사도 지금 쓰는 미끼는 바뀌지 않아요. 지금 돈으로 ' + (a.p <= S.gold ? '최대 ' + fmt(max) + '묶음까지 살 수 있어요.' : '한 묶음도 살 수 없어요.') + '</p>';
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
  if (!fit && a.fit) acts += btn(DB.gen[a.fit[0]] + ' 장비로 보기', 'kGo', (a.fit[0] === 'W' ? 'W' + type() : a.fit[0]), 'btn');
  const warn = block && !same ? '<p class="kWarn">' + block + '</p>' : '';
  return '<div class="kHead"><h3 id="kTitle" tabindex="-1">' + (same ? KIND_NAME[k] + ' 상세' : fit ? KIND_NAME[k] + ' 비교' : KIND_NAME[k] + ' 정보') + '</h3><button class="kStar" data-act="kStar" data-val="' + a.id + '" aria-pressed="' + starred(k, a.id) + '" aria-label="즐겨찾기">' + (starred(k, a.id) ? '★' : '☆') + '</button><button data-act="kClose" aria-label="비교창 닫기">×</button></div><div class="kBody">' + faces + qty + h + '</div><div class="kFoot">' + warn + money + '<div class="actRow">' + acts + '</div></div>';
}
function kSum() {
  const box = $('kSum'); if (!box) return;
  const a = get('bait', kPicked), q = kQty(a), b = $('kBuyBait');
  box.innerHTML = q.n < 1 ? '<span class="kDown">' + q.why + '</span>' : '<span>' + fmt(q.add) + '개 <b>' + fmt(q.cost) + '원</b></span><span>구매 후 재고 <b>' + fmt(kStock(a) + q.add) + '개</b></span><span>' + (q.why ? '<b class="kDown">' + q.why + '</b>' : '잔액 <b>' + fmt(S.gold - q.cost) + '원</b>') + '</span>';
  b.disabled = !!q.why;
  $('kDrawer').querySelectorAll('.kPacks button').forEach(x => x.classList.toggle('on', x.dataset.val === kCount));
}
const kOpen = () => !!$('kDrawer');
function kDraw(focus) {
  let d = $('kDrawer');
  if (kPicked == null) return;
  if (!d) {
    const shade = document.createElement('div'); shade.id = 'kShade'; shade.dataset.act = 'kClose';
    d = document.createElement('section'); d.id = 'kDrawer'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'kTitle');
    $('sheet').append(shade, d); B.inert = true; $('sheet').querySelector('.sheetHead').inert = true;
  }
  const top = d.querySelector('.kBody')?.scrollTop || 0; focus ??= true; focus ||= d.contains(document.activeElement);
  d.innerHTML = kDrawerView(); d.querySelector('.kBody').scrollTop = top;
  const input = $('kN'); if (input) input.oninput = () => { kCount = input.value; kSum(); };
  kSum();
  if (focus) $('kTitle').focus({ preventScroll: true });
  B.querySelectorAll('.kItem').forEach(x => x.classList.toggle('sel', x.dataset.val === String(kPicked)));
}
function kClose(back = true) {
  const id = kPicked; kPicked = null; kCount = '1';
  if (!kOpen()) return;
  $('kDrawer').remove(); $('kShade').remove(); B.inert = false; $('sheet').querySelector('.sheetHead').inert = false;
  B.querySelectorAll('.kItem.sel').forEach(x => x.classList.remove('sel'));
  if (back) (B.querySelector('.kItem[data-val="' + id + '"]') || B.querySelector('.kNow'))?.focus({ preventScroll: true });
}
// refresh() 뒤에 불립니다: 머리줄의 탭, 글자 확대 여부, 열려 있던 비교창을 맞춥니다.
function kSync() {
  const kit = page === 'gear' || page === 'shop', bar = $('kTabs');
  $('sheet').classList.toggle('kit', kit); bar.hidden = !kit;
  if (!kit) return kClose(false);
  bar.innerHTML = [['gear', '태클박스'], ['shop', '상점']].map(([p, t]) => '<button role="tab" aria-selected="' + (p === page) + '" class="' + (p === page ? 'on' : '') + '" data-act="kMode" data-val="' + p + '">' + t + '</button>').join('');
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
  const v = kView(), a = get(k, id); if (!a) return false;
  const stop = why => { tell(why); return false; };
  let cost = 0, add = 0;
  if (buying) {
    if (k === 'bait') { const q = kQty(a); if (q.why) return stop(q.why); cost = q.cost; add = q.add; }
    else { if (S.own[k].includes(id)) return stop('이미 가지고 있어요.'); cost = a.p; if (cost > S.gold) return stop(fmt(cost - S.gold) + '원이 부족해요. 쿨러에서 물고기를 팔아 보세요.'); }
  } else if (!kOwned(k, a)) return stop(k === 'bait' ? '남은 미끼가 없어요.' : '아직 가지고 있지 않아요.');
  if (wearing) {
    const why = kBlock(k, a, v); if (why) return stop(why);
    if (v.cur && k !== 'cool' && !ready() && !withdraw()) return false; // 던져 둔 채비를 걷고 미끼를 돌려받음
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

function kGoto(change) {
  // 탭이나 낚시법을 바꿀 때: 지금 목록 위치를 기억하고, 선택을 풀고, 바뀐 화면의 위치를 되살립니다.
  kSpots[kTile()] = B.scrollTop; kClose(false); change();
  $('title').textContent = titles[page]; $('sheetHelp').hidden = page !== 'gear';
  refresh(false); B.scrollTop = kSpots[kTile()] || 0;
}
// game.html의 클릭 처리에서 먼저 불립니다. 처리했으면 true
function gearAct(k, val) {
  if (k === 'kPick') { kPicked = +val; kCount = '1'; kDraw(); }
  else if (k === 'kClose') kClose();
  else if (k === 'kKind') { if (val !== gearTab) kGoto(() => gearTab = val); }
  else if (k === 'kMode') { if (val !== page) kGoto(() => page = val); }
  else if (k === 'kGo') kGoto(() => kBrowse = val);
  else if (k === 'kStockUp') { const id = kPicked; kGoto(() => page = 'shop'); kPicked = id; kDraw(); }
  else if (k === 'kUse') {
    const g = val[0]; if (!methods(point()).includes(g) || g === 'W' && val[1] !== type() || lock()) return true;
    stop(); S.genre = g; kBrowse = ''; save(); paint(); refresh(); tell(DB.gen[g] + '(으)로 바꿨어요.');
  }
  else if (k === 'kToggle') { const m = kMem(); m[val] = !m[val]; refresh(); kFocus('[data-val="' + val + '"]'); }
  else if (k === 'kClear') { Object.assign(kMem(), { filter: 'fit', afford: false, unowned: false }); refresh(false); }
  else if (k === 'kStar') { const key = gearTab + '-' + val; S.fav = starred(gearTab, +val) ? S.fav.filter(x => x !== key) : [...(S.fav || []), key]; save(); refresh(); $('kDrawer').querySelector('.kStar').focus(); }
  else if (k === 'kQty') { const n = parseInt(kCount, 10) || 0; kCount = String(val === '+' ? Math.min(9999999, n + 1) : val === '-' ? Math.max(1, n - 1) : val); $('kN').value = kCount; kSum(); }
  else if (k === 'kBuy') kTrade(gearTab, +val, true, false);
  else if (k === 'kBuyWear') kTrade(gearTab, +val, true, true);
  else if (k === 'kWear') kTrade(gearTab, +val, false, true);
  else return false;
  return true;
}
const kFocus = q => B.querySelector(q)?.focus({ preventScroll: true });
document.addEventListener('change', e => {
  const k = e.target.dataset?.k; if (!k) return;
  if (k === 'genre') kGoto(() => kBrowse = e.target.value === S.genre + (S.genre === 'W' ? type() : '') ? '' : e.target.value);
  else { kMem()[k] = e.target.value; refresh(false); }
  kFocus('[data-k="' + k + '"]');
});
// 비교창이 열려 있는 동안 Tab은 비교창 안에서만 돌고, Esc는 비교창만 닫습니다.
window.addEventListener('keydown', e => {
  if (!kOpen()) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); kClose(); }
  if (e.key !== 'Tab') return;
  const l = [...$('kDrawer').querySelectorAll('button:not(:disabled),input')], first = l[0], last = l[l.length - 1], at = document.activeElement;
  if (e.shiftKey && (at === first || at.id === 'kTitle')) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
}, true);
// 화면 키보드가 올라오면 비교창을 그 위로 올립니다.
window.visualViewport?.addEventListener('resize', () => { const d = document.getElementById('kDrawer'), v = window.visualViewport; if (d) d.style.setProperty('--kb', Math.max(0, Math.round(innerHeight - v.height * v.scale)) + 'px'); });
