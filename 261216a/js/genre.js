// 낚시 장르 공통 자료와 화면 부품: 상점·가방의 권역별 탭, 바텀시트, 메인 화면 장르 줄, 지도의 장르 버튼이 모두 여기 자료를 씁니다.
// game.html의 상태(S, K, page ...)와 계산 함수(odds, methods, withdraw ...)를 함께 씁니다.

// ---- 장르 자료 ----
// 새 장르는 여기에 한 줄을 더하고, 어종의 gen, 낚싯대의 fit, 미끼의 g에 같은 글자(한 글자)를 넣으면 모든 화면에 나옵니다.
//   water: 할 수 있는 수역(r 민물, o 바다). 둘 다면 낚싯대·릴·줄은 함께 쓰고 미끼만 따로 고릅니다.
//   at: 할 수 있는 낚시터 종류와 그곳에서 보여줄 순서.  noReel: 릴을 쓰지 않음.  reels: 쓸 수 있는 릴 크기(s 소형, m 중형, l 대형). 첫 글자가 기본 지급 릴입니다.  float: 찌를 보고 챔질함.
//   아이콘은 js/gearart.js의 GENRE_ART. 없으면 낚싯바늘 그림을 씁니다.
const GENRES = {
  D: { name: '민물 대낚시', short: '대낚시', water: 'r', at: { fresh: 1 }, noReel: true, float: true },
  U: { name: '민물 루어', short: '루어', water: 'r', reels: 'sm', at: { fresh: 2 } },
  F: { name: '바다 찌낚시', short: '찌낚시', water: 'o', reels: 'sm', at: { land: 1, boat: 5 }, float: true },
  W: { name: '원투낚시', short: '원투', water: 'ro', reels: 'lm', at: { fresh: 3, land: 2 } },
  L: { name: '바다 루어', short: '루어', water: 'o', reels: 'sml', at: { land: 3, boat: 4 } },
  B: { name: '선상 외수질·다운샷', short: '외수질·다운샷', water: 'o', reels: 'ml', at: { boat: 1 } },
  T: { name: '타이라바', short: '타이라바', water: 'o', reels: 'ml', at: { boat: 2 } },
  G: { name: '에깅', short: '에깅', water: 'o', reels: 'sm', at: { land: 4 } },
  J: { name: '빅게임', short: '빅게임', water: 'o', reels: 'l', at: { boat: 3 } }
};
const WATERS = { r: '민물', o: '바다' }; // 물의 종류. 미끼와 세팅 키(Wr, Wo)를 나눕니다.
const ZONES = { fresh: '민물', land: '바다', boat: '선상' }; // 권역: 낚시터와 상점 탭의 분류(placeKind와 같은 값). 선상도 물은 바다(o)입니다.
const PLACE_FIRST = { land: 'W' }; // 배에서 내리는 등 자동으로 고를 때 먼저 쓰는 장르
const LOW_BAIT = 10;               // 미끼가 이보다 적으면 부족하다고 알림

// 받침에 맞는 조사: josa('웜', '이', '가') → '웜이'. '으로'는 ㄹ받침 뒤에서 '로'가 됩니다.
function josa(w, a, b) { const c = w.charCodeAt(w.length - 1) - 0xac00, end = c >= 0 && c < 11172 ? c % 28 : 0; return w + (end && !(a === '으로' && end === 8) ? a : b); }

// 세팅 키: 'U', 'D' ... 두 수역에서 쓰는 장르는 'Wr', 'Wo'
const genreNames = () => Object.fromEntries(Object.entries(GENRES).map(([g, x]) => [g, x.name]));
const bothWaters = g => GENRES[g].water.length > 1;
const setKey = (g, w) => g + (bothWaters(g) ? w : '');
const nowKey = () => setKey(S.genre, type());
const keyWater = key => key[1] || GENRES[key[0]].water;
const genreKeys = (w = '') => w ? Object.keys(GENRES).filter(g => GENRES[g].water.includes(w)).map(g => setKey(g, w)) : Object.keys(GENRES).flatMap(g => [...GENRES[g].water].map(x => setKey(g, x)));
const noReel = g => !!GENRES[g]?.noReel;
const genreFull = key => (bothWaters(key[0]) ? WATERS[key[1]] + ' ' : '') + GENRES[key[0]].name;
const genreShort = key => GENRES[key[0]].short;
const genreLabel = key => genreShort(key).replace('·', '·<wbr>'); // 좁은 버튼에서는 가운뎃점 뒤에서 두 줄로
// 권역에서 할 수 있는 장르의 세팅 키. GENRES의 at만 고치면 상점·가방 탭도 따라갑니다.
const zoneKeys = z => Object.keys(GENRES).filter(g => GENRES[g].at[z]).sort((a, b) => GENRES[a].at[z] - GENRES[b].at[z]).map(g => setKey(g, z === 'fresh' ? 'r' : 'o'));
const zoneOf = (key, near) => [near, ...Object.keys(ZONES)].find(z => z && zoneKeys(z).includes(key));
const placeKind = p => p.sea === 'I' ? 'fresh' : p.ty === '선상' ? 'boat' : 'land';
// 낚시터에서 할 수 있는 장르(글자). 그 장르로 만날 어종이 있어야 합니다.
function methods(p) {
  const at = placeKind(p), first = g => g === PLACE_FIRST[at] ? 0 : GENRES[g].at[at];
  return Object.keys(GENRES).filter(g => GENRES[g].at[at] && DB.fish.some(f => eligible(p, f, g))).sort((a, b) => first(a) - first(b));
}
const genresAt = p => methods(p).sort((a, b) => GENRES[a].at[placeKind(p)] - GENRES[b].at[placeKind(p)]).map(g => setKey(g, water(p))); // 화면에 보여주는 순서
const genreHere = (key, p = point()) => keyWater(key) === water(p) && methods(p).includes(key[0]);

// ---- 장비와 미끼 상태 ----
function genreKit(key) {
  const t = S.sets[key], bait = get('bait', t.bait);
  return { rod: get('rod', t.rod), reel: noReel(key[0]) ? null : get('reel', t.reel), line: get('line', t.line), bait, n: S.inv[bait.id] || 0 };
}
// 갖고 있지 않거나 맞지 않는 장비 종류. 비어 있으면 준비된 상태
function genreLack(key) {
  const x = genreKit(key), g = key[0], own = (k, a) => a && S.own[k].includes(a.id);
  return [!(own('rod', x.rod) && fits(x.rod, g)) && 'rod', x.reel !== null && !(own('reel', x.reel) && reelFits(x.reel, g)) && 'reel', !own('line', x.line) && 'line'].filter(Boolean);
}
// 화면에 보여줄 상태 하나. code: far 장소 불가, gear 장비 부족, bait 미끼 없음, low 미끼 적음, ok
function genreState(key, p = point()) {
  const lack = genreLack(key), n = genreKit(key).n;
  const code = !genreHere(key, p) ? 'far' : lack.length ? 'gear' : !n ? 'bait' : n < LOW_BAIT ? 'low' : 'ok';
  return { code, lack, n, now: p.id === S.pt && key === nowKey(), text: { far: '장소 불가', gear: '장비 부족', bait: '미끼 없음', low: '미끼 ' + n + '개', ok: '가능' }[code] };
}
// 실제 낚시 장르를 바꾸는 유일한 곳(이동과 출항 제외). 던져 둔 채비는 걷고 미끼를 돌려받습니다.
function genreApply(key) {
  if (key === nowKey()) return false;
  if (!genreHere(key)) { tell(point().n + '에서는 할 수 없는 장르예요.'); return false; }
  if (genreLack(key).length) { tell('장비가 부족해요.'); return false; }
  if (!withdraw()) return false;
  S.genre = key[0]; kBrowse = ''; save(); paint(); if (page) refresh(); tell(josa(genreFull(key), '으로', '로') + ' 바꿨어요.');
  return true;
}
// 지금 조건에서 대상어 입질 비중의 합이 가장 큰 미끼. 확률은 실제 낚시와 같은 odds()로 구합니다.
function bestBait(p, key) {
  let best = null;
  for (const a of K.bait) if (matchesBait(a, key[0], p)) {
    const share = odds(p, key[0], a).reduce((n, x) => n + (a.tb[x.f.name] ? x.p : 0), 0);
    if (!best || share > best.share + 1e-9 || Math.abs(share - best.share) < 1e-9 && a.p / a.q < best.a.p / best.a.q) best = { a, share };
  }
  return best;
}
// 장르에 맞는 상점 화면을 엽니다. 미끼는 지금 세팅의 미끼 구매창까지 엽니다.
function genreShop(kind, key, id) {
  sheetClose(); show('shop', kind); kGoto(() => kBrowse = key === nowKey() ? '' : key);
  id ??= genreKit(key).bait.id;
  if (kind === 'bait' && !(kView().cur && id === kBase().id && !kStock(kBase()))) { kPicked = id; // 무료로 받을 수 있으면 안내가 보이도록 창을 열지 않음
    kCount = '1'; kDraw(); }
}

// ---- 부품: 아이콘, 버튼 줄, 격자 ----
const genreIcon = key => '<img class="gIcon" src="' + genreArt(key[0]) + '" alt="" width="48" height="48">';
// 장르 버튼 줄(메인 화면과 지도). 메인은 항상 한 줄, 지도는 5개부터 두 줄로 고르게 나눕니다.
function genreButtons(keys, act, on, p = point()) {
  return '<div class="gBtns" role="group" aria-label="낚시 장르" style="--n:' + (act !== 'genrePick' && keys.length > 4 ? Math.ceil(keys.length / 2) : keys.length) + '">' + keys.map(key => {
    const s = genreState(key, p), warn = !['ok', 'far'].includes(s.code);
    return '<button data-act="' + act + '" data-val="' + key + '" aria-pressed="' + (key === on) + '" aria-label="' + genreFull(key) + (s.now ? ', 현재 낚시 중' : '') + (warn ? ', ' + s.text : '') + '" class="' + [key === on && 'on', s.now && 'now', warn && 'warn'].filter(Boolean).join(' ') + '">' + genreIcon(key) + '<span>' + genreLabel(key) + '</span></button>';
  }).join('') + '</div>';
}
// 장르 선택 격자. 메인 화면에서는 이 낚시터에서 되는 장르만, 내 정보에서는 전체를 권역별로 보여줍니다.
function genreGrid(sel, here) {
  const cells = keys => '<div class="gGrid">' + keys.map(key => {
    const s = genreState(key);
    return '<button data-act="gSelect" data-val="' + key + '" aria-pressed="' + (key === sel) + '" class="gCell ' + s.code + (s.now ? ' now' : '') + (key === sel ? ' on' : '') + '">' + genreIcon(key) + '<b>' + genreLabel(key) + '</b><small>' + (s.now && s.code === 'ok' ? '현재' : s.text) + '</small></button>';
  }).join('') + '</div>';
  if (here) return cells(genresAt(point()));
  // 바다와 선상 양쪽에서 되는 장르는 바다에 한 번만 보여줍니다.
  const parts = [['fresh', '민물 낚시', zoneKeys('fresh')], ['land', '바다 낚시', zoneKeys('land')], ['boat', '선상 전용 낚시', zoneKeys('boat').filter(k => !zoneKeys('land').includes(k))]];
  return parts.sort((a, b) => (b[0] === placeKind(point())) - (a[0] === placeKind(point()))).map(([, t, keys]) => '<h4>' + t + '</h4>' + cells(keys)).join('');
}

// ---- 상점·가방의 권역별 2단계 탭 ----
// 둘러보는 권역(kZone)과 장르(kBrowse)만 바꿉니다. '*fresh', '*land', '*boat'는 그 권역 전체입니다.
let kZone = ''; // 비어 있거나 둘러보는 장르가 없는 권역이면 그 장르가 되는 권역(지금 낚시터 먼저)을 씁니다.
const zoneNow = () => kBrowse[0] === '*' ? kBrowse.slice(1) : zoneOf(kBrowse || nowKey(), kZone || placeKind(point()));
function genreTabs(v, more = '') {
  const now = nowKey(), tab = (act, val, on, text, cls = '') => '<button role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + cls + '" data-act="' + act + '" data-val="' + val + '">' + text + '</button>';
  const keys = zoneKeys(v.z), n = keys.length + 1; // 전체를 더해 다섯 개까지는 한 줄, 여섯 개는 3칸 두 줄
  return '<div class="gWaterRow"><div class="gWater" role="tablist" aria-label="권역">' + Object.entries(ZONES).map(([z, t]) => tab('kZone', z, z === v.z, genreIcon({ fresh: 'r', land: 'o', boat: 's' }[z]) + '<span>' + t + '</span>')).join('') + '</div>' + more + '</div>' +
    '<div class="gTabs' + (n === 5 ? ' five' : '') + '" style="--n:' + (n > 5 ? Math.ceil(n / 2) : n) + '" role="tablist" aria-label="낚시 장르">' + tab('kGenreTab', '*' + v.z, !!v.all, '<span>전체</span>') +
    keys.map(key => tab('kGenreTab', key, key === v.key, genreIcon(key) + '<span>' + genreLabel(key) + '</span>' + (key === now ? '<i class="gNow">현재<span class="sr"> 낚시 중</span></i>' : ''), key === now ? ' now' : '')).join('') + '</div>';
}
const isBrowse = key => !!key && (!!S.sets[key] || key[0] === '*' && !!ZONES[key.slice(1)]);
function genreBrowse(key, zone) {
  // 권역마다 마지막으로 고른 장르를 이 기기에 기억합니다.
  const v = kView(); kSetUI('pick', { ...kUI.pick, [v.z]: v.key, [zone]: key });
  kGoto(() => { kZone = zone; kBrowse = key === nowKey() ? '' : key; });
}
const genreLast = z => { const key = kUI.pick?.[z]; return key === '*' + z || zoneKeys(z).includes(key) ? key : '*' + z; };

// ---- 바텀시트 (장르 선택에 쓰고, 나중에 프리셋 선택에도 씁니다) ----
// o: { title, sub, body(), foot(), focus } — focus는 닫을 때 돌아갈 버튼의 선택자
let bs = null;
function sheetOpen(o) {
  sheetClose(); document.querySelectorAll('.bSheet').forEach(x => x.remove());
  const el = document.createElement('div'); el.className = 'bSheet';
  el.innerHTML = '<div class="bShade" data-act="bClose"></div><section class="bBox" role="dialog" aria-modal="true" aria-labelledby="bTitle"><header><i></i><div><h3 id="bTitle" tabindex="-1">' + o.title + '</h3><button data-act="bClose" aria-label="닫기">×</button></div><p>' + o.sub + '</p></header><div class="bBody"></div><div class="bFoot"></div></section>';
  const rest = [...$('app').children].filter(x => !x.inert && x.id !== 'notice'); $('app').append(el);
  bs = { ...o, el, rest, held: !paused, from: document.activeElement };
  for (const x of rest) x.inert = true;
  paused = true; setPressed(false); sheetDraw(); sheetDrag(el.querySelector('.bBox'), el.querySelector('header')); $('bTitle').focus({ preventScroll: true });
}
function sheetDraw() {
  const [body, foot] = ['.bBody', '.bFoot'].map(q => bs.el.querySelector(q)), at = document.activeElement?.dataset, top = body.scrollTop;
  body.innerHTML = bs.body(); foot.innerHTML = bs.foot(); body.scrollTop = top;
  if (at?.act === 'gSelect') body.querySelector('[data-val="' + at.val + '"]')?.focus({ preventScroll: true });
}
function sheetClose() {
  if (!bs) return;
  const { el, rest, held, from, focus } = bs; bs = null;
  for (const x of rest) x.inert = false;
  if (held) paused = false; // 메인 화면에서 열었으면 낚시를 이어감
  el.inert = true; el.classList.add('out'); setTimeout(() => el.remove(), 200);
  (from?.isConnected ? from : document.querySelector(focus))?.focus({ preventScroll: true });
}
// 손잡이와 제목 부분을 아래로 끌면 닫힙니다.
function sheetDrag(box, head) {
  let y = null, dy = 0;
  head.onpointerdown = e => { if (e.target.closest('button')) return; y = e.clientY; dy = 0; box.style.transition = 'none'; try { head.setPointerCapture(e.pointerId); } catch {} };
  head.onpointermove = e => { if (y == null) return; dy = Math.max(0, e.clientY - y); box.style.transform = 'translateY(' + dy + 'px)'; };
  head.onpointerup = head.onpointercancel = e => { if (y == null) return; y = null; box.style.transition = ''; if (e.type === 'pointerup' && dy > 70) sheetClose(); else box.style.transform = ''; };
}
window.addEventListener('keydown', e => {
  if (!bs) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); sheetClose(); return; }
  if (e.code === 'Space') return e.stopImmediatePropagation(); // 버튼은 눌리되 챔질로 이어지지 않게
  if (e.key !== 'Tab') return;
  const l = [...bs.el.querySelectorAll('button:not(:disabled)')], first = l[0], last = l[l.length - 1], at = document.activeElement;
  if (e.shiftKey && (at === first || at.id === 'bTitle')) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
}, true);

// ---- 장르 선택창 ----
let gPick = '', gHere = false; // 선택창에서 고른 장르(적용하기 전에는 S를 바꾸지 않음), 메인 화면에서 열었는지
// here: 메인 화면에서 열면 이 낚시터에서 되는 장르(genresAt)만 보여줍니다. 내 정보에서는 전체를 봅니다.
function genreSheet(key = nowKey(), here = true) {
  gPick = key; gHere = here;
  sheetOpen({ title: here ? '이곳의 낚시 장르' : '낚시 장르 선택', sub: icon('pin') + escapeText(point().n), body: () => genreGrid(gPick, gHere), foot: genreFoot, focus: here ? '#genreBar button' : '.kGenre button' });
}
function genreFoot() {
  // 메인 화면의 목록은 그릴 때마다 지금 낚시터 기준으로 다시 확인합니다.
  const keys = genresAt(point()), fold = gHere && keys.length > 1 ? '<button class="btn bFold" data-act="gFold" aria-pressed="' + (kUI.genres === false) + '">메인 화면의 빠른 장르 ' + (kUI.genres === false ? '펼치기' : '접기') + '</button>' : '';
  if (gHere && !keys.length) return '<p class="gSay">이곳에서 지금 할 수 있는 낚시 장르가 없어요. 지도에서 다른 낚시터를 골라 주세요.</p><div class="actRow">' + btn('지도에서 낚시터 고르기', 'gPlaces', '', 'goldBtn') + '</div>';
  if (gHere && !keys.includes(gPick)) gPick = nowKey();
  const key = gPick, s = genreState(key), x = genreKit(key), busy = ['fight', 'haul'].includes(phase), blocked = s.now || busy || ['far', 'gear'].includes(s.code);
  const kit = [x.rod, x.reel, x.line].filter(Boolean).map(a => a.n).join(' · ') + ' · ' + x.bait.n + ' ×' + fmt(x.n), base = get('bait', fresh().sets[key].bait).id === x.bait.id;
  const say = s.code === 'far' ? '<b class="gFar">' + point().n + '에서는 할 수 없어요.</b> 가능한 낚시터가 ' + DB.points.filter(p => genreHere(key, p)).length + '곳 있어요.'
    : s.code === 'gear' ? '<b class="gWarn">' + josa(s.lack.map(k => KIND_NAME[k]).join(', '), '이', '가') + ' 없어요.</b> 상점에서 준비하면 바꿀 수 있어요.'
    : busy ? '<b class="gWarn">파이팅이 끝난 뒤 바꿀 수 있어요.</b>'
    : s.code === 'bait' ? '<b class="gWarn">' + josa(x.bait.n, '이', '가') + ' 떨어졌어요.</b> ' + (base ? '적용한 뒤 상점에서 무료 10개를 받을 수 있어요.' : '미끼를 사거나 다른 미끼로 바꾸세요.')
    : s.code === 'low' ? '<b class="gWarn">' + josa(x.bait.n, '이', '가') + ' ' + s.n + '개 남았어요.</b>'
    : s.now ? '지금 이 장르로 낚시하고 있어요.' : '적용하면 이 장르의 세팅으로 바뀌어요.';
  const help = s.code === 'far' ? btn('가능한 낚시터 보기', 'gPlaces', key, 'goldBtn') : s.code === 'gear' ? btn('상점에서 장비 보기', 'gShop', s.lack[0], 'goldBtn') : ['bait', 'low'].includes(s.code) ? btn('미끼 구매', 'gShop', 'bait', 'btn') : '';
  return '<p class="gSay" aria-live="polite"><strong>' + genreFull(key) + '</strong> ' + say + '<small>' + kit + '</small></p><div class="actRow">' + help + '<button class="goldBtn" data-act="gApply"' + (blocked ? ' disabled' : '') + '>' + (s.now ? '현재 사용 중' : '선택한 장르 적용') + '</button></div>' + fold;
}

// ---- 메인 화면의 장르 줄 ----
// 빠른 버튼은 한 칸이 44px보다 좁거나 글자가 잘리면 현재 장르 하나로 줄이고, 나머지는 선택창에서 고릅니다.
let barHtml = '';
function renderGenreBar() {
  const el = $('gQuick'), keys = genresAt(point()), now = nowKey(), all = '<button class="gAll" data-act="genreSheet" aria-haspopup="dialog" aria-label="전체 장르 보기">전체<br>장르 ▾</button>';
  const one = '<button class="gOne" data-act="genreSheet" aria-haspopup="dialog">' + genreIcon(now) + '<span><small>현재 장르</small><b>' + genreFull(now).replace('·', '·<wbr>') + '</b></span></button>' + all;
  const many = genreButtons(keys, 'genrePick', now) + all, room = el.clientWidth - 62, fit = (room - 4 * (keys.length - 1)) / keys.length >= 44;
  const h = kUI.genres !== false && keys.length > 1 && fit ? many : one, was = h + el.clientWidth + document.documentElement.style.fontSize;
  if (was === barHtml) return;
  const at = el.contains(document.activeElement) && document.activeElement.dataset; barHtml = was; el.innerHTML = h;
  if (h === many && [...el.querySelectorAll('.gBtns span')].some(x => x.offsetWidth > x.parentNode.clientWidth || x.offsetHeight > 30)) el.innerHTML = one;
  if (at) (el.querySelector('[data-act="' + at.act + '"]' + (at.val ? '[data-val="' + at.val + '"]' : '')) || el.querySelector('button')).focus({ preventScroll: true });
}

// game.html의 클릭 처리에서 gearAct보다 먼저 불립니다. 처리했으면 true
function genreAct(k, val) {
  if (k === 'genreSheet') genreSheet(nowKey(), val !== 'all');
  else if (k === 'bClose') sheetClose();
  else if (k === 'gSelect') { gPick = val; sheetDraw(); }
  else if (k === 'gApply') { const key = gPick; sheetClose(); if (genreApply(key) && page === 'profile') kFocus('.kGenre button'); }
  else if (k === 'gPlaces') { sheetClose(); show('places', val && '@' + val); }
  else if (k === 'gShop') genreShop(val, gPick);
  else if (k === 'mapShop') { const [key, kind] = val.split(':'); genreShop(kind, key); }
  else if (k === 'mapBuy') { const [key, id] = val.split(':'); genreShop('bait', key, +id); }
  else if (k === 'genrePick') { if (val !== nowKey()) { if (['gear', 'bait'].includes(genreState(val).code)) genreSheet(val); else genreApply(val); } }
  else if (k === 'gFold') { kSetUI('genres', kUI.genres === false); renderGenreBar(); sheetDraw(); bs.el.querySelector('.bFold').focus({ preventScroll: true }); }
  else if (k === 'kZone') { if (val !== kView().z) { genreBrowse(genreLast(val), val); kFocus('.gWater .on'); } }
  else if (k === 'kGenreTab') { if (val !== kView().key) { genreBrowse(val, kView().z); kFocus('.gTabs .on'); } }
  else if (k === 'kLineFor') { kGoto(() => kBrowse = val === nowKey() ? '' : val); kPicked = FILTER; kDraw(); $('kDrawer').querySelector('[data-val="' + val + '"]').focus(); }
  else return false;
  return true;
}
