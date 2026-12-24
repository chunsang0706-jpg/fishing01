// 내 정보: 상단 프로필과 탭(장비·가방·기록), 메인 화면의 준비 요약.
// 가방 목록과 비교창은 js/gearui.js에 있고, 여기서는 현재 적용된 세팅만 보여줍니다.
const INFO = { profile: '장비', gear: '가방', record: '기록' };
let infoGenre = false; // 장비 탭에서 낚시법 고르기를 펼쳤는지
// 가방에서는 항상, 다른 탭에서는 접었을 때(작은 화면은 처음부터) 상단을 한 줄로 줄입니다.
const infoSlim = () => page === 'gear' || (kUI.fold ?? innerHeight < 700);

const infoXP = () => '<span class="meter"><span style="width:' + Math.min(100, S.xp / need() * 100) + '%"></span></span>';
function infoMeta() {
  const who = '<span class="face">' + portrait(S.gender, S.costume) + '</span><span class="kWho"><b>' + escapeText(S.nick) + ' <i>Lv.' + S.lv + '</i></b>' + infoXP() + '</span>';
  return (!infoSlim() ? '' : page === 'gear' ? '<div class="kSlim">' + who + '</div>' : '<button class="kSlim" data-act="kFold" aria-expanded="false" aria-label="프로필 펼치기">' + who + '<span>▾</span></button>') +
    '<button class="kGear" data-act="settings" aria-label="설정">' + icon('settings') + '</button>';
}
function infoBar() {
  const hero = infoSlim() ? '' : '<div class="kHero"><canvas id="kScene" aria-hidden="true"></canvas><button data-act="kFold" aria-expanded="true" aria-label="프로필 접기">접기 ▴</button><div><b>' + escapeText(S.nick) + ' <i>Lv.' + S.lv + '</i></b>' + infoXP() + '<small>' + fmt(S.xp) + ' / ' + fmt(need()) + ' XP</small></div></div>';
  return hero + '<div class="kInfoTabs"><div role="tablist" aria-label="내 정보">' + Object.entries(INFO).map(([p, t]) => '<button role="tab" aria-selected="' + (p === page) + '" class="' + (p === page ? 'on' : '') + '" data-act="kMode" data-val="' + p + '">' + t + '</button>').join('') + '</div><button class="kToShop" data-act="kMode" data-val="shop">상점 ›</button></div>';
}
// 지금 있는 포인트의 풍경 앞에 내 캐릭터를 그립니다. 물가 장면과 같은 그림을 씁니다.
let heroKey = '', heroBack = null;
function heroPaint() {
  const c = $('kScene'); if (!c) return;
  const box = c.getBoundingClientRect(), r = Math.min(2, devicePixelRatio || 1), w = Math.round(box.width * r), h = Math.round(box.height * r); if (!w || !h) return;
  if (![...backdrops, heroes, wardrobe].every(x => x.naturalWidth)) return void setTimeout(heroPaint, 200);
  const key = [fieldKey(), w, h].join();
  if (key !== heroKey) { heroBack = terrain(point(), season(), w, h, slot(), false, skyOf(point())).canvas; heroKey = key; }
  c.width = w; c.height = h;
  const a = c.getContext('2d'), [sx, sy, sw, sh] = poses[S.gender][S.costume], tall = h * 1.45;
  a.drawImage(heroBack, 0, 0); a.drawImage(S.costume ? wardrobe : heroes, sx, sy, sw, sh, w * .05, h * .1, tall * sw / sh, tall);
}

// ---- 장비 탭: 지금 적용된 세팅 ----
function profileView() {
  const v = { ...kView(), key: S.genre + (S.genre === 'W' ? type() : ''), g: S.genre, w: type() }, r = rig('rod'), e = rig('reel'), l = rig('line'), b = rig('bait'), wait = [0, 1].map(u => biteWait(u, r, e, l, S.genre));
  const row = (k, a, text, more = '') => '<div class="kSet"><button data-act="kKindGo" data-val="' + k + '" aria-label="' + KIND_NAME[k] + ' ' + a.n + ', 가방에서 바꾸기">' + kImg(k, a) + '<small>' + KINDS[k] + '</small><b>' + a.n + '</b><span>' + text + '</span>' + (more ? '' : '<i>›</i>') + '</button>' + more + '</div>';
  const others = methods(point()).map(g => g + (g === 'W' ? type() : ''));
  return '<div class="kSet kGenre"><button data-act="kGenre" aria-expanded="' + infoGenre + '"><small>현재 낚시법</small><b>' + kGenreName(v.key) + '</b><i>변경 ' + (infoGenre ? '▴' : '›') + '</i></button></div>' +
    (infoGenre ? '<div class="kPick"><div class="kChips wrap" role="group" aria-label="이곳에서 가능한 낚시법">' + others.map(x => '<button aria-pressed="' + (x === v.key) + '" class="' + (x === v.key ? 'on' : '') + '" data-act="kSetGenre" data-val="' + x + '">' + kGenreName(x) + '</button>').join('') + '</div><p class="note">' + point().n + '에서 할 수 있는 낚시법이에요. 다른 낚시법은 포인트를 옮기면 할 수 있어요.</p>' + btn('다른 포인트 보기', 'places', '', 'btn wide') + '</div>' : '') +
    row('rod', r, tierBadge(r.tier)) +
    (S.genre === 'D' ? '<div class="kSet"><div class="kOff"><span class="kNone">없음</span><small>릴</small><b>필요 없음</b><span>민물 대낚시</span></div></div>' : row('reel', e, '규격 ' + reelSize(e, S.genre) + ' · 호환')) +
    row('line', l, l.lb + ' lb') + row('bait', b, stock() ? fmt(stock()) + '개' : '<em class="kDown">소진</em>', '<button class="btn" data-act="kRefill" data-val="' + b.id + '" aria-label="' + b.n + ' 보충">보충</button>') +
    row('cool', cool(), S.bag.length + ' / ' + cool().c + '마리') +
    '<div class="kSum2"><div><small>예상 입질 대기</small><b>' + sec1(wait[0]) + '~' + sec1(wait[1]) + '초</b></div><div><small>현재 채비 힘</small><b>' + rigPower(r, e, l, S.genre).toFixed(1) + '</b></div></div>';
}

// ---- 기록 탭 ----
function recordView() {
  const n = Object.keys(S.dex).length, all = DB.fish.length, cell = (t, x, u) => '<div><small>' + t + '</small><b>' + fmt(x) + '<i>' + u + '</i></b></div>';
  return '<div class="kStats">' + cell('던진 횟수', S.cast, '회') + cell('포획', S.count, '마리') + cell('실패', S.miss, '회') + '</div>' +
    '<div class="kDex"><div class="flex"><b>도감 ' + n + ' / ' + all + '종</b><span>' + (100 * n / all).toFixed(1) + '%</span></div><span class="meter"><span style="width:' + 100 * n / all + '%"></span></span>' + btn('도감 보기', 'dex', '', 'btn wide') + '</div>' +
    '<h3>최근 조과</h3>' + (S.log.length ? '<div>' + S.log.map(f => catchRow(f, 'link')).join('') + '</div>' : empty('아직 잡은 물고기가 없어요.', 'dex'));
}

// ---- 메인 화면의 준비 요약 ----
function renderPrep() {
  const open = !!kUI.prep, b = $('prepBtn'), box = $('prep');
  $('app').classList.toggle('prepOpen', open); b.setAttribute('aria-expanded', open); b.setAttribute('aria-label', '장비와 채비 요약 ' + (open ? '접기' : '펼치기')); box.hidden = !open;
  if (!open) return;
  const row = (act, val, t, x, warn) => '<button data-act="' + act + '" data-val="' + val + '"><small>' + t + '</small><b' + (warn ? ' class="kDown"' : '') + '>' + x + '</b></button>', left = cool().c - S.bag.length;
  box.innerHTML = '<section aria-label="장비"><h3>장비</h3>' + row('gear', 'rod', '낚싯대', rig('rod').n) + (S.genre === 'D' ? '<div><small>릴</small><b>필요 없음</b></div>' : row('gear', 'reel', '릴', rig('reel').n)) + row('gear', 'line', '줄', rig('line').n) + row('gear', 'cool', '쿨러 여유', left > 0 ? fmt(left) + '마리' : '가득 참', left <= 0) + '</section>' +
    '<section aria-label="채비"><h3>채비</h3>' + row('profile', '', '낚시법', DB.gen[S.genre]) + row('gear', 'bait', '미끼', rig('bait').n) + row('gear', 'bait', '남은 수량', stock() ? fmt(stock()) + '개' : '소진 · 보충', !stock()) + '</section>';
}

// gearAct에서 먼저 불립니다. 처리했으면 true
function infoAct(k, val) {
  if (k === 'prep') { kSetUI('prep', !kUI.prep); renderPrep(); }
  else if (k === 'kFold') { kSetUI('fold', !infoSlim()); kSync(); $('sheet').querySelector('[data-act=kFold]').focus({ preventScroll: true }); }
  else if (k === 'kGenre') { infoGenre = !infoGenre; refresh(); kFocus('[data-act=kGenre]'); }
  else if (k === 'kSetGenre') { if (val !== S.genre + (S.genre === 'W' ? type() : '')) gearAct('kUse', val); infoGenre = false; refresh(); kFocus('[data-act=kGenre]'); }
  else if (k === 'kKindGo') { kGoto(() => { page = 'gear'; gearTab = val; kBrowse = ''; }); kFocus('[data-act=kKind].on'); }
  else if (k === 'kRefill') { kBrowse = ''; kSupply(+val); }
  else return false;
  return true;
}
