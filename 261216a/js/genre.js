// 낚시 장르 공통 자료와 화면 부품: 상점·가방의 수역별 탭, 바텀시트, 메인 화면 장르 줄, 지도의 장르 버튼이 모두 여기 자료를 씁니다.
// game.html의 상태(S, K, page ...)와 계산 함수(odds, methods, withdraw ...)를 함께 씁니다.

// ---- 장르 자료 ----
// 새 장르는 여기에 한 줄을 더하고, 어종의 gen, 낚싯대·릴의 fit, 미끼의 g에 같은 글자(한 글자)를 넣으면 모든 화면에 나옵니다.
//   water: 할 수 있는 수역(r 민물, o 바다). 둘 다면 낚싯대·릴·줄은 함께 쓰고 미끼만 따로 고릅니다.
//   at: 할 수 있는 낚시터 종류와 그곳에서 보여줄 순서.  noReel: 릴을 쓰지 않음.  float: 찌를 보고 챔질함.
//   아이콘은 js/gearart.js의 GENRE_ART. 없으면 낚싯바늘 그림을 씁니다.
const GENRES = {
  D: { name: '민물 대낚시', short: '대낚시', water: 'r', at: { fresh: 1 }, noReel: true, float: true },
  U: { name: '민물 루어', short: '루어', water: 'r', at: { fresh: 2 } },
  F: { name: '바다 찌낚시', short: '찌낚시', water: 'o', at: { land: 1, boat: 5 }, float: true },
  W: { name: '원투낚시', short: '원투', water: 'ro', at: { fresh: 3, land: 2 } },
  L: { name: '바다 루어', short: '루어', water: 'o', at: { land: 3, boat: 4 } },
  B: { name: '선상 외수질·다운샷', short: '선상', water: 'o', at: { boat: 1 } },
  T: { name: '타이라바', short: '타이라바', water: 'o', at: { boat: 2 } },
  G: { name: '에깅', short: '에깅', water: 'o', at: { land: 4 } },
  J: { name: '빅게임', short: '빅게임', water: 'o', at: { boat: 3 } }
};
const WATERS = { r: '민물', o: '바다' };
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
// 장르 버튼 줄(메인 화면과 지도). 1~4개는 한 줄, 5개부터는 두 줄로 고르게 나눕니다.
function genreButtons(keys, act, on, p = point()) {
  return '<div class="gBtns" role="group" aria-label="낚시 장르" style="--n:' + (keys.length > 4 ? Math.ceil(keys.length / 2) : keys.length) + '">' + keys.map(key => {
    const s = genreState(key, p), warn = !['ok', 'far'].includes(s.code);
    return '<button data-act="' + act + '" data-val="' + key + '" aria-pressed="' + (key === on) + '" aria-label="' + genreFull(key) + (s.now ? ', 현재 낚시 중' : '') + (warn ? ', ' + s.text : '') + '" class="' + [key === on && 'on', s.now && 'now', warn && 'warn'].filter(Boolean).join(' ') + '">' + genreIcon(key) + '<span>' + genreShort(key) + '</span></button>';
  }).join('') + '</div>';
}
// 전체 장르 격자. 지금 있는 수역을 먼저 보여줍니다.
function genreGrid(sel) {
  return Object.keys(WATERS).sort((a, b) => (b === type()) - (a === type())).map(w => '<h4>' + WATERS[w] + ' 낚시</h4><div class="gGrid">' + genreKeys(w).map(key => {
    const s = genreState(key);
    return '<button data-act="gSelect" data-val="' + key + '" aria-pressed="' + (key === sel) + '" class="gCell ' + s.code + (s.now ? ' now' : '') + (key === sel ? ' on' : '') + '">' + genreIcon(key) + '<b>' + genreShort(key) + '</b><small>' + (s.now && s.code === 'ok' ? '현재' : s.text) + '</small></button>';
  }).join('') + '</div>').join('');
}

// ---- 상점·가방의 수역별 2단계 탭 ----
// 둘러보는 장르(kBrowse)만 바꿉니다. '*r', '*o'는 그 수역 전체입니다.
function genreTabs(v, more = '') {
  const now = nowKey(), tab = (act, val, on, text, cls = '') => '<button role="tab" aria-selected="' + on + '" class="' + (on ? 'on' : '') + cls + '" data-act="' + act + '" data-val="' + val + '">' + text + '</button>';
  return '<div class="gWaterRow"><div class="gWater" role="tablist" aria-label="수역">' + Object.entries(WATERS).map(([w, t]) => tab('kWater', w, w === v.w, genreIcon(w) + '<span>' + t + '</span>')).join('') + '</div>' + more + '</div>' +
    '<div class="gTabs" role="tablist" aria-label="낚시 장르">' + tab('kGenreTab', '*' + v.w, !!v.all, '<span>전체</span>') +
    genreKeys(v.w).map(key => tab('kGenreTab', key, key === v.key, genreIcon(key) + '<span>' + genreShort(key) + '</span>' + (key === now ? '<i class="gNow">✓<span class="sr"> 현재 낚시 중</span></i>' : ''), key === now ? ' now' : '')).join('') + '</div>';
}
const isBrowse = key => !!key && (!!S.sets[key] || key[0] === '*' && !!WATERS[key[1]]);
function genreBrowse(key) {
  // 수역마다 마지막으로 고른 장르를 이 기기에 기억합니다.
  const v = kView(); kSetUI('pick', { ...kUI.pick, [v.w]: v.key, [key[0] === '*' ? key[1] : keyWater(key)]: key });
  kGoto(() => kBrowse = key === nowKey() ? '' : key);
}
const genreLast = w => isBrowse(kUI.pick?.[w]) ? kUI.pick[w] : '*' + w;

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
let gPick = ''; // 선택창에서 고른 장르. 적용하기 전에는 S를 바꾸지 않습니다.
function genreSheet(key = nowKey()) {
  gPick = key;
  sheetOpen({ title: '낚시 장르 선택', sub: icon('pin') + escapeText(point().n), body: () => genreGrid(gPick), foot: genreFoot, focus: page === 'profile' ? '.kGenre button' : '#genreBar button' });
}
function genreFoot() {
  const key = gPick, s = genreState(key), x = genreKit(key), busy = ['fight', 'haul'].includes(phase), blocked = s.now || busy || ['far', 'gear'].includes(s.code);
  const kit = [x.rod, x.reel, x.line].filter(Boolean).map(a => a.n).join(' · ') + ' · ' + x.bait.n + ' ×' + fmt(x.n), base = get('bait', fresh().sets[key].bait).id === x.bait.id;
  const say = s.code === 'far' ? '<b class="gFar">' + point().n + '에서는 할 수 없어요.</b> 가능한 낚시터가 ' + DB.points.filter(p => genreHere(key, p)).length + '곳 있어요.'
    : s.code === 'gear' ? '<b class="gWarn">' + josa(s.lack.map(k => KIND_NAME[k]).join(', '), '이', '가') + ' 없어요.</b> 상점에서 준비하면 바꿀 수 있어요.'
    : busy ? '<b class="gWarn">파이팅이 끝난 뒤 바꿀 수 있어요.</b>'
    : s.code === 'bait' ? '<b class="gWarn">' + josa(x.bait.n, '이', '가') + ' 떨어졌어요.</b> ' + (base ? '적용한 뒤 상점에서 무료 10개를 받을 수 있어요.' : '미끼를 사거나 다른 미끼로 바꾸세요.')
    : s.code === 'low' ? '<b class="gWarn">' + josa(x.bait.n, '이', '가') + ' ' + s.n + '개 남았어요.</b>'
    : s.now ? '지금 이 장르로 낚시하고 있어요.' : '적용하면 이 장르의 세팅으로 바뀌어요.';
  const help = s.code === 'far' ? btn('가능한 낚시터 보기', 'gPlaces', key, 'goldBtn') : s.code === 'gear' ? btn('상점에서 장비 보기', 'gShop', s.lack[0], 'goldBtn') : ['bait', 'low'].includes(s.code) ? btn('미끼 구매', 'gShop', 'bait', 'btn') : '';
  return '<p class="gSay" aria-live="polite"><strong>' + genreFull(key) + '</strong> ' + say + '<small>' + kit + '</small></p><div class="actRow">' + help + '<button class="goldBtn" data-act="gApply"' + (blocked ? ' disabled' : '') + '>' + (s.now ? '현재 사용 중' : '선택한 장르 적용') + '</button></div>';
}

// ---- 메인 화면의 장르 줄 ----
let barHtml = '';
function renderGenreBar() {
  const el = $('genreBar'), keys = genresAt(point()), now = nowKey(), open = kUI.genres !== false;
  const all = '<button class="gAll" data-act="genreSheet" aria-label="전체 장르 보기">전체<br>장르 ›</button>', fold = '<button class="gFold" data-act="gFold" aria-expanded="' + open + '" aria-label="낚시 장르 ' + (open ? '접기' : '펼치기') + '">' + (open ? '▾' : '▴') + '</button>';
  const one = '<button class="gOne" data-act="genreSheet">' + genreIcon(now) + '<span><small>현재 낚시 장르</small><b>' + genreFull(now) + '</b></span></button>';
  const h = open && keys.length > 1 ? genreButtons(keys, 'genrePick', now) + '<div class="gSide">' + all + fold + '</div>' : one + '<div class="gSide">' + (keys.length > 1 ? all + fold : all) + '</div>';
  el.classList.toggle('two', open && keys.length > 4);
  if (h !== barHtml) { const at = el.contains(document.activeElement) && document.activeElement.dataset; el.innerHTML = barHtml = h; if (at) el.querySelector('[data-act="' + at.act + '"]' + (at.val ? '[data-val="' + at.val + '"]' : ''))?.focus({ preventScroll: true }); }
}

// game.html의 클릭 처리에서 gearAct보다 먼저 불립니다. 처리했으면 true
function genreAct(k, val) {
  if (k === 'genreSheet') genreSheet();
  else if (k === 'bClose') sheetClose();
  else if (k === 'gSelect') { gPick = val; sheetDraw(); }
  else if (k === 'gApply') { const key = gPick; sheetClose(); if (genreApply(key) && page === 'profile') kFocus('.kGenre button'); }
  else if (k === 'gPlaces') { sheetClose(); show('places', '@' + val); }
  else if (k === 'gShop') genreShop(val, gPick);
  else if (k === 'mapShop') { const [key, kind] = val.split(':'); genreShop(kind, key); }
  else if (k === 'mapBuy') { const [key, id] = val.split(':'); genreShop('bait', key, +id); }
  else if (k === 'genrePick') { if (val !== nowKey()) { if (['gear', 'bait'].includes(genreState(val).code)) genreSheet(val); else genreApply(val); } }
  else if (k === 'gFold') { kSetUI('genres', kUI.genres === false); renderGenreBar(); $('genreBar').querySelector('.gFold').focus({ preventScroll: true }); }
  else if (k === 'kWater') { if (val !== kView().w) { genreBrowse(genreLast(val)); kFocus('.gWater .on'); } }
  else if (k === 'kGenreTab') { if (val !== kView().key) { genreBrowse(val); kFocus('.gTabs .on'); } }
  else if (k === 'kLineFor') { kGoto(() => kBrowse = val === nowKey() ? '' : val); kPicked = FILTER; kDraw(); $('kDrawer').querySelector('[data-val="' + val + '"]').focus(); }
  else return false;
  return true;
}
