// 낚시 규칙의 원본. 화면(game.html)과 서버(supabase/functions/auto-fish)가 같은 코드를 씁니다.
// 화면 요소나 전역 상태를 쓰지 않고, 필요한 것은 모두 인자로 받습니다. 어종·포인트·장비 자료는 DB, 조절값은 js/balance.js의 BALANCE입니다.
// 고치면 `node tools/build-auto.mjs`로 서버용 파일을 다시 만드세요(tests/engine.test.mjs가 확인).
const RULES = '4.2'; // 서버와 화면의 규칙 버전

// ---- 장르 자료 ----
// 새 장르는 여기에 한 줄을 더하고, 어종의 gen, 낚싯대의 fit, 미끼의 g에 같은 글자(한 글자)를 넣으면 모든 화면에 나옵니다.
//   water: 할 수 있는 수역(r 민물, o 바다). 둘 다면 낚싯대·릴·줄은 함께 쓰고 미끼만 따로 고릅니다.
//   at: 할 수 있는 낚시터 종류와 그곳에서 보여줄 순서.  noReel: 릴을 쓰지 않음.  reels: 쓸 수 있는 릴 크기(s 소형, m 중형, l 대형). 첫 글자가 기본 지급 릴입니다.  float: 찌를 보고 챔질함.
//   rods: 같은 낚싯대를 함께 거치할 수 있는 최대 수(없으면 1).  rest: 대를 거치하고 앉아서 기다림.
//   아이콘은 js/gearart.js의 GENRE_ART. 없으면 낚싯바늘 그림을 씁니다.
const GENRES = {
  D: { name: '민물 대낚시', short: '대낚시', water: 'r', at: { fresh: 1 }, noReel: true, float: true, rods: 3, rest: true },
  U: { name: '민물 루어', short: '루어', water: 'r', reels: 'sm', at: { fresh: 2 } },
  F: { name: '바다 찌낚시', short: '찌낚시', water: 'o', reels: 'sm', at: { land: 1, boat: 5 }, float: true },
  W: { name: '원투낚시', short: '원투', water: 'ro', reels: 'lm', at: { fresh: 3, land: 2 }, rods: 2, rest: true },
  L: { name: '바다 루어', short: '루어', water: 'o', reels: 'sml', at: { land: 3, boat: 4 } },
  B: { name: '선상 외수질·다운샷', short: '외수질·다운샷', water: 'o', reels: 'ml', at: { boat: 1 } },
  T: { name: '타이라바', short: '타이라바', water: 'o', reels: 'ml', at: { boat: 2 } },
  G: { name: '에깅', short: '에깅', water: 'o', reels: 'sm', at: { land: 4 } },
  J: { name: '빅게임', short: '빅게임', water: 'o', reels: 'l', at: { boat: 3 } }
};
const PLACE_FIRST = { land: 'W' }; // 배에서 내리는 등 자동으로 고를 때 먼저 쓰는 장르
const bothWaters = g => GENRES[g].water.length > 1, noReel = g => !!GENRES[g]?.noReel;
const setKey = (g, w) => g + (bothWaters(g) ? w : ''); // 세팅 키: 'U', 'D' ... 두 수역에서 쓰는 장르는 'Wr', 'Wo'
const waterOf = p => p.sea === 'I' ? 'r' : 'o', placeKind = p => p.sea === 'I' ? 'fresh' : p.ty === '선상' ? 'boat' : 'land';
const pointOf = id => DB.points.find(p => p.id === id), fishOf = id => DB.fish.find(f => f.i === id), gearOf = (k, id) => DB.gear[k].find(a => a.id === id);
const limitTo = (n, a, b) => Math.max(a, Math.min(n, b));
const GRADES = ['c', 'n', 'r', 'U', 'L'];

function eligible(p, s, g) {
  if (!s.gen.includes(g) || !s.seas.includes(p.sea)) return false;
  if (p.sea === 'I') return p.pool.includes(s.i);
  if (['도화새우', '닭새우', '꽃새우'].includes(s.name) && p.id !== 'e_ddg') return false;
  return p.ty === '선상' ? s.hab.includes('B') : s.hab !== 'B';
}
// 낚시터에서 할 수 있는 장르(글자). 그 장르로 만날 어종이 있어야 합니다.
function methodsAt(p) {
  const at = placeKind(p), first = g => g === PLACE_FIRST[at] ? 0 : GENRES[g].at[at];
  return Object.keys(GENRES).filter(g => GENRES[g].at[at] && DB.fish.some(f => eligible(p, f, g))).sort((a, b) => first(a) - first(b));
}

// ---- 시간과 물: 모두 실제 한국 시간(UTC+9) ----
const kstOf = ms => new Date(ms + 9 * 3600e3), monthOf = ms => kstOf(ms).getUTCMonth() + 1;
const SUNRISE = [7.7, 7.3, 6.7, 6.0, 5.4, 5.2, 5.4, 5.8, 6.2, 6.6, 7.1, 7.5], SUNSET = [17.6, 18.1, 18.6, 19.1, 19.5, 19.9, 19.9, 19.4, 18.8, 18.1, 17.5, 17.3];
const hourOf = ms => { const k = kstOf(ms); return k.getUTCHours() + k.getUTCMinutes() / 60; };
const slotOf = ms => { const h = hourOf(ms), m = monthOf(ms) - 1, r = SUNRISE[m], s = SUNSET[m]; return h >= r - 1.5 && h < r + 1 ? 'd' : h >= r + 1 && h < s - 1 ? 'y' : h >= s - 1 && h < s + 1 ? 'e' : 'n'; };
function seasonal(f, m) { return f.mon.split(',').some(v => { let [a, b] = v.split('-').map(Number); if (!b) b = a; return a <= b ? m >= a && m <= b : m >= a || m <= b; }); }
// 민물: 월평균에서 해가 뜬 뒤 15시까지 +4도, 다음 일출까지 -1도 (1시간 단위)
function freshShiftAt(ms) {
  const h = Math.floor(hourOf(ms)), r = Math.round(SUNRISE[monthOf(ms) - 1]), peak = 15;
  if (h >= r && h <= peak) return -1 + 5 * (h - r) / (peak - r);
  const k = ((h - peak) + 24) % 24 / ((r + 24 - peak) % 24 || 24); return 4 - 5 * k;
}
// w는 그 시각의 관측 기록 { sky, sst, observed_at }. 없으면 월평균 수온을 씁니다.
function temperatureAt(p, ms, w) {
  const mean = DB.temps[p.sea][monthOf(ms) - 1];
  if (p.sea === 'I') return +(mean + (p.reg.includes('강원') ? -2 : p.lat < 36 ? 2 : 0) + freshShiftAt(ms)).toFixed(1);
  return w && w.sst != null && Number.isFinite(+w.sst) ? +(+w.sst).toFixed(1) : mean;
}
const SKY_MAX_AGE = 6 * 3600e3; // 이보다 오래된 하늘 상태는 모르는 것으로 봅니다.
const skyAt = (w, ms) => w && ['clear', 'cloud', 'rain', 'snow'].includes(w.sky) && !(Date.parse(w.observed_at) < ms - SKY_MAX_AGE) ? w.sky : null;

// ---- 입질 비중 ----
// 선호 수온을 벗어난 만큼 등장 가중치에 곱하는 값. 기온이 아니라 수온이고, 등급별 배분을 정하기 전의 상대 가중치입니다.
const tempGap = (f, c) => Math.max(0, f.t0 - c, c - f.t1);
function tempKeep(d) {
  const k = BALANCE.temp, i = Math.floor(d); if (i >= k.length - 1) return k[k.length - 1];
  return k[i] + (k[i + 1] - k[i]) * (d - i);
}
function oddsAt(p, g, b, ms, celsius) {
  const night = slotOf(ms), mo = monthOf(ms);
  const items = DB.fish.filter(f => eligible(p, f, g)).map(f => ({ f, w: (p.boost[f.name] || 1) * (seasonal(f, mo) ? 1.65 : .74) * (f.time.includes(night) ? 1.6 : .8) * (b.tb[f.name] || 1) * tempKeep(tempGap(f, celsius)) }));
  // 등급별 몫(흔함, 보통, 희귀, 유니크, 전설)은 모든 포인트에서 같습니다.
  const weights = [45, 35, 14, 5, 1]; let total = 0, base = 0, more = 0;
  for (let i = 0; i < weights.length; i++) {
    const set = items.filter(a => a.f.rar === GRADES[i]); if (!set.length) { more += weights[i]; continue; }
    const sum = set.reduce((x, y) => x + y.w, 0); for (const q of set) { q.p = q.w / sum * weights[i]; if (i < 2) base += q.p; }
    total += weights[i];
  }
  for (const q of items) { if (base > 0) { if ('cn'.includes(q.f.rar)) q.p *= 1 + more / base; } else q.p *= 100 / total; }
  return items.sort((a, b) => b.p - a.p);
}

// ---- 크기와 무게 ----
// 길이는 어종 평균을 중심으로 한 정규분포(표준편차 = (최대-평균)/3)이고 평균의 90%와 최대 길이에서 자릅니다. 상위 20%는 준대물, 5%는 대물.
const erf = x => { const t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; }, cdf = z => .5 * (1 + erf(z / Math.SQRT2));
function icdf(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-.007784894002430293, -.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [.007784695709041462, .3224671290700398, 2.445134137142996, 3.754408661907416];
  p = limitTo(p, 1e-9, 1 - 1e-9);
  const tail = q => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < .02425) return tail(Math.sqrt(-2 * Math.log(p)));
  if (p > 1 - .02425) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - .5, r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
const SEMI = .8, TROPHY = .95;
function sizeAt(f, u) { const sd = Math.max(.1, (f.max - f.avg) / 3), lo = cdf(-.1 * f.avg / sd), hi = cdf((f.max - f.avg) / sd); return limitTo(f.avg + icdf(lo + u * (hi - lo)) * sd, f.avg * .9, f.max); }
// 난수 세 개로 어종, 길이, 체중 보정을 정합니다.
function rollFish(o, rnd, pt, key) {
  let v = rnd() * 100; const f = (o.find(x => (v -= x.p) <= 0) || o[0]).f, u = rnd(), len = +sizeAt(f, u).toFixed(1);
  const w = +Math.max(.001, f.weight * (len / f.avg) ** 2.86 * (.9 + rnd() * .22)).toFixed(3), big = u >= TROPHY, semi = !big && u >= SEMI;
  return { id: f.i, w, len, big, semi, price: Math.round((38 + f.kg * (w ** .72)) * [1, 1.25, 1.8, 2, 3][GRADES.indexOf(f.rar)] * (big ? 1.6 : semi ? 1.25 : 1)), pt, key };
}

// ---- 낚싯대 수량과 거치 ----
const rodLimit = g => GENRES[g].rods || 1, rodCap = a => Math.max(...[...a.fit].map(rodLimit));
const rodQty = (s, id) => s.own.rod.includes(id) ? Math.max(1, s.qty?.[id] || 1) : 0;
const rodPrice = (a, nth) => a.p * [1, 3, 5][nth - 1]; // 첫 대는 정가, 2번째 3배, 3번째 5배
const laid = (s, g, rod = null) => limitTo(s.lay?.[g] || 1, 1, Math.min(rodLimit(g), rodQty(s, rod ?? s.sets[Object.keys(s.sets).find(k => k[0] === g)].rod)));
// 낚싯대 한 대 더 사기. 문제가 없으면 저장본 s를 바꾸고 null을, 아니면 이유를 돌려줍니다. 서버와 화면이 같이 씁니다.
function buyRod(s, id, nth, price) {
  const a = gearOf('rod', id); if (!a) return '없는 낚싯대예요.';
  const have = rodQty(s, id), cap = rodCap(a);
  if (have >= cap) return '이 낚싯대는 ' + cap + '대까지만 가질 수 있어요.';
  if (nth !== have + 1) return '보유 수량이 바뀌었어요. 다시 확인해 주세요.';
  const cost = rodPrice(a, nth); if (price !== cost) return '가격이 바뀌었어요. 다시 확인해 주세요.';
  if (!(s.gold >= cost)) return Math.round(cost - s.gold).toLocaleString('ko-KR') + '원이 부족해요. 쿨러에서 물고기를 팔아 보세요.';
  s.gold -= cost; if (!have) s.own.rod.push(id); else s.qty = { ...s.qty, [id]: nth };
  return null;
}

// ---- 투척 ----
// 투척마다 번호(id)가 있고 꽝·이탈·성공 난수와 물고기는 던질 때 한 번만 정합니다. 결과를 정산하면 s.live에서 빠지므로 다시 추첨하거나 두 번 받을 수 없습니다.
const TIMES = { idle: .38, cast: 1.22, strike: .53, haul: 1.75, slip: .62, lose: 1.65, show: 2.2 }; // 초. slip은 랜딩에서 빠지는 시점의 비율
function mulberry(n) { return () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function seedOf(text) { let n = 2166136261; for (let i = 0; i < text.length; i++) { n ^= text.charCodeAt(i); n = Math.imul(n, 16777619); } n ^= n >>> 16; n = Math.imul(n, 2246822507); return (n ^ n >>> 13) >>> 0; }
const setOf = s => s.sets[setKey(s.genre, waterOf(pointOf(s.pt)))];
const kitOf = (s, g = s.genre) => { const t = s.sets[Object.keys(s.sets).find(k => k[0] === g)]; return kitStats(gearOf('rod', t.rod), gearOf('reel', t.reel), gearOf('line', t.line), g); };
const roomLeft = s => gearOf('cool', s.cool).c - s.bag.length - s.live.length; // 던져 둔 채비마다 한 칸을 비워 둡니다.
const castBlock = s => roomLeft(s) <= 0 ? 'cooler' : !(s.inv[setOf(s).bait] > 0) ? 'bait' : '';
function newCast(s, ms, w, { auto = true, rod = 0 } = {}) {
  if (castBlock(s)) return null;
  const p = pointOf(s.pt), g = s.genre, t = setOf(s), o = oddsAt(p, g, gearOf('bait', t.bait), ms, temperatureAt(p, ms, w)); if (!o.length) return null;
  s.inv[t.bait]--; s.cast++;
  const n = ++s.auto.seq, rnd = mulberry(seedOf(s.auto.seed + ':' + n)), rods = laid(s, g, t.rod), sky = skyAt(w, ms);
  const [uWait, uBlank, uSlip, luck, uRod] = [rnd(), rnd(), rnd(), rnd(), rnd()], blank = uBlank < BALANCE.chance.blank;
  const c = { id: s.auto.sid + ':' + n, t: ms, pt: p.id, g, bait: t.bait, sky, rods, rod: auto ? Math.floor(uRod * rods) : rod, wait: finalWait(biteWait(uWait, gearOf('reel', t.reel), gearOf('line', t.line), g), sky, auto ? rods : 1), blank, slip: !blank && uSlip < BALANCE.chance.slip, luck, fish: blank ? null : rollFish(o, rnd, p.id, ++s.serial) };
  s.live.push(c); return c;
}
const strikeLimit = c => BALANCE.manual.strike + (c.rods > 1 ? BALANCE.manual.extra : 0); // 수동 챔질 제한시간(초). 그 투척의 거치 편성 기준
// 자동낚시에서 이 투척이 어떻게 끝나는지. left는 수동 파이팅을 이어받았을 때 남은 체력(0~1)
function autoPlan(c, kit) {
  const T = TIMES, lead = T.cast + c.wait;
  if (c.blank) return { end: 'blank', fight: 0, time: lead + T.lose };
  const f = c.fish, left = c.left ?? 1, over = overKg(f.w, kit), fights = f.big || f.semi || over > 0;
  const chance = 1 - (1 - autoChance(f.w, kit)) * left, win = !fights || chance >= 1 || c.luck < chance, full = autoTime(f.w, kit), fight = fights ? Math.max(Math.min(2, full), full * left) : 0;
  const t = lead + T.strike + fight;
  return !win ? { end: 'heavy', fight, time: t + T.lose } : c.slip ? { end: 'slip', fight, time: t + T.haul * T.slip + T.lose } : { end: 'land', fight, time: t + T.haul + T.show };
}
const levelNeed = lv => Math.round(55 + lv * 18 + lv ** 1.35 * 2);
const castGone = (s, c) => { const i = s.live.findIndex(x => x.id === c.id); if (i < 0) return false; s.live.splice(i, 1); return true; };
// 실패 한 건: 이유별로 한 번만 셉니다. blank 꽝, slip 랜딩 이탈, early·late 챔질 실패, snap 줄 끊김, heavy 무게 초과, cancel 채비 회수, left 수동 중 접속 종료
function settleFail(s, c, why) { if (!castGone(s, c)) return false; s.miss++; s.fails = { ...s.fails, [why]: (s.fails?.[why] || 0) + 1 }; return true; }
function settleCatch(s, c) {
  if (!castGone(s, c)) return null;
  const f = c.fish, a = fishOf(f.id), old = s.dex[f.id], first = !old, record = !!(old && old.best < f.len);
  if (a.release) f.price = 0; else s.bag.push({ ...f });
  s.dex[f.id] = { n: (old?.n || 0) + 1, best: Math.max(old?.best || 0, f.len), w: Math.max(old?.w || 0, f.w) };
  s.points[c.pt] = (s.points[c.pt] || 0) + 1; s.count++; s.log.unshift(f); s.log = s.log.slice(0, 12);
  const xp = [11, 17, 34, 79, 155][GRADES.indexOf(a.rar)] + (first ? 20 : 0); let up = 0;
  s.xp += xp; while (s.xp >= levelNeed(s.lv)) { s.xp -= levelNeed(s.lv); s.lv++; up += 300; } s.gold += up;
  return { first, record, xp, up, release: !!a.release };
}
const catchLog = (s, c, r, mode) => { const f = c.fish, a = fishOf(f.id); return { fish: f.id, name: a.name, rar: a.rar, len: f.len, w: f.w, big: !!f.big, price: f.price, pt: c.pt, genre: c.g, mode, first: r.first, record: r.record, xp: r.xp, lv: s.lv, levelUp: !!r.up, gold: s.gold }; };

// ---- 배: 출항과 귀항 ----
const TRIP = 3600000;
function shoreNear(p) {
  let best = null, bd = 1e9;
  for (const q of DB.points) { if (q.ty === '선상' || q.sea === 'I') continue; const dx = (q.lon - p.lon) * Math.cos(p.lat * Math.PI / 180), dy = q.lat - p.lat, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = q; } }
  return best;
}
// 접속이 끊긴 동안의 출항·귀항. 던져 둔 채비가 없을 때만 부릅니다.
function voyageStep(s, ms) {
  const v = s.voyage; if (!v || ms < v.dep) return;
  const p = pointOf(v.pt), go = (q, g) => { s.pt = q.id; s.genre = g; s.movedAt = ms; };
  if (ms < v.dep + TRIP) { if (s.pt !== v.pt) go(p, methodsAt(p).includes(v.genre) ? v.genre : methodsAt(p)[0]); return; }
  const land = shoreNear(p); s.voyage = null; if (s.pt === v.pt && land) go(land, methodsAt(land)[0]);
}

// ---- 접속이 끊긴 동안의 자동낚시 ----
// 저장본 s를 서버 시각 to까지 진행합니다. wx(포인트, 시각)은 그때의 관측 기록. 투척 수 max에서 끊고 이어서 부를 수 있습니다.
// 시각이 to를 넘어 끝나는 투척은 판정과 함께 s.live에 남겨 다음에 이어받습니다.
function runAuto(s, to, wx, max = 2000) {
  const A = s.auto, a = s.away ??= { from: A.t, to: A.t, casts: 0, caught: 0, blank: 0, slip: 0, fail: 0, release: 0, bait: 0, best: null, stop: '' }, events = [];
  let done = 0, more = false; a.stop = '';
  for (;;) {
    if (s.live.length) {
      const kit = kitOf(s, s.live[0].g), ends = s.live.map(c => { const plan = autoPlan(c, kit); return { c, plan, at: c.t + plan.time * 1000 }; }).sort((x, y) => x.at - y.at);
      if (ends[0].at > to) break;
      const { c, plan, at } = ends[0], log = { id: c.id, at, end: plan.end, pt: c.pt, g: c.g, bait: c.bait };
      if (plan.end === 'land') {
        const r = settleCatch(s, c), f = c.fish; a.caught++; if (r.release) { a.release++; log.end = 'release'; }
        if (!a.best || f.w > a.best.w) a.best = { id: f.id, w: f.w, len: f.len, pt: c.pt };
        log.log = catchLog(s, c, r, 'auto');
      } else { settleFail(s, c, plan.end); if (plan.end === 'blank' || plan.end === 'slip') a[plan.end]++; else a.fail++; log.fish = c.fish?.id; }
      events.push(log); A.t = Math.max(A.t, at); done++; continue;
    }
    if (done >= max) { more = true; break; }
    const at = A.t + TIMES.idle * 1000; if (at > to) break;
    voyageStep(s, at);
    a.stop = castBlock(s); if (a.stop) break;
    const c = newCast(s, at, wx(s.pt, at)); if (!c) { a.stop = 'fish'; break; }
    a.casts++; a.bait++; A.t = at;
  }
  if (!more) { a.to = to; if (a.stop) A.t = to; } else a.to = A.t;
  return { events, more, stop: a.stop, next: s.live.length ? Math.min(...s.live.map(c => c.t + autoPlan(c, kitOf(s, c.g)).time * 1000)) : A.t };
}
