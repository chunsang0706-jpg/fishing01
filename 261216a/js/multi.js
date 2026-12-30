// 거치 낚시: 자동낚시의 의자·받침대·올림찌 그림과, 수동낚시에서 2~3대를 함께 다루는 화면.
// 한 대만 쓸 때의 수동낚시와 모든 자동낚시는 game.html의 한 대 흐름을 쓰고, 여기는 수동 다대만 맡습니다.
// 각 대(lines)는 투척 기록 c(S.live 안의 것), 단계, 시각, 파이팅을 따로 갖고 매 프레임 모두 갱신합니다.
//   phase: idle → cast → wait → bite → fight → haul → caught 또는 lose
let lines = [];
const SIDES = ['좌측', '우측'];
let mHolds = new Map();   // pointerId → { i 대, side 버튼 }. 누르고 있는 손가락
let mQueue = [], mNotes = [];
const lineAge = l => clock - l.at;
const pressing = l => [...mHolds.values()].some(h => h.i === l.i);
const newLine = i => ({ i, phase: 'idle', at: clock, c: null, f: null, auto: null, side: -1, say: '' });
function lineTo(l, phase) {
  if (l.phase === 'fight' && phase !== 'fight') { l.f = l.auto = null; l.side = -1; for (const [id, h] of mHolds) if (h.i === l.i) mHolds.delete(id); } // 끝난 대를 누르던 손가락은 다음 대로 이어지지 않음
  l.phase = phase; l.at = clock;
}
// 수동 다대로 들어가거나, 자동으로 바뀐 뒤 던져 둔 대를 마저 정리하도록 바꿉니다. 이미 던진 투척은 그대로 이어받습니다.
function multiMode() {
  if (!lines.length) {
    const n = Math.max(rodsNow(), ...S.live.map(c => c.rod + 1)), one = live, was = phase, at = enter; lines = Array.from({ length: n }, (_, i) => newLine(i));
    S.live.forEach(c => {
      const l = lines[lines[c.rod].c ? lines.findIndex(x => !x.c) : c.rod], t = Math.max(0, (serverNow() - c.t) / 1000); l.c = c; c.rod = l.i;
      if (c === one) { l.phase = was; l.at = at; } else { l.phase = t < CAST_TIME ? 'cast' : 'wait'; l.at = clock - (t < CAST_TIME ? t : Math.min(t - CAST_TIME, c.wait)); }
    });
    live = null; change('multi'); $('trophy').replaceChildren();
  } else for (const l of lines) {
    // 파이팅 중에 자동으로 바꾸면 남은 체력으로 이어서 겨룹니다.
    if (l.phase === 'fight' && S.mode === 'auto' && l.f) { const left = l.f.life / l.f.max; if (overKg(l.c.fish.w, kitNow())) { l.f = null; l.at = clock; l.auto = brawlPlan(l.c, left); for (const [id, h] of mHolds) if (h.i === l.i) mHolds.delete(id); } else lineTo(l, 'haul'); }
    else if (l.phase === 'bite') l.at = clock;
  }
  updateControls(); multiDraw();
}

// ---- 진행 ----
function lineCast(l) {
  const c = newCast(S, serverNow(), wx(S.pt), { auto: false, rod: l.i }); if (!c) return;
  l.c = c; primeFish(c.fish); lineTo(l, 'cast'); save(); renderRig();
}
function lineLost(l, why, s = FAIL[why]) {
  const c = l.c; l.c = null; failCast(c, why, s); l.say = why === 'blank' ? '꽝' : why === 'slip' ? '랜딩 이탈' : why === 'late' ? '놓침' : why === 'early' ? '이른 챔질' : why === 'snap' ? '줄 끊김' : '놓침';
  lineTo(l, 'lose'); mNote(l, l.say, why === 'blank' ? '' : 'bad'); tone(why === 'blank' ? 300 : 190, .16);
}
function lineLanded(l) {
  const c = l.c, r = c && landCast(c); l.c = null; if (!r) return lineTo(l, 'idle');
  const f = c.fish, s = species(f.id); l.fish = f; l.say = r.release ? '방류' : '포획'; lineTo(l, 'caught');
  mNote(l, (f.big ? '대물 ' : f.semi ? '준대물 ' : '') + s.name + ' ' + f.len + 'cm · ' + (r.release ? '방류' : fmt(f.price) + '원'), 'good');
}
// 비어 있는 손. 2대면 1번 좌측, 2번 우측으로 고정이고 3대면 1번은 좌측, 3번은 우측을 먼저 쓰며 2번은 빈 쪽(좌측 먼저)을 씁니다.
function freeSide(i) {
  const busy = lines.filter(l => l.phase === 'fight').map(l => l.side); if (busy.length >= 2) return -1;
  const want = i === lines.length - 1 && i > 0 ? 1 : 0; return !busy.includes(want) ? want : lines.length === 2 ? -1 : 1 - want;
}
// 누른 순서대로, 같은 시각이면 낮은 대 번호부터 챔질합니다.
function multiStrikes() {
  const q = mQueue.sort((a, b) => a.ts - b.ts || a.i - b.i); mQueue = [];
  for (const { i } of q) {
    const l = lines[i]; if (!l || S.mode !== 'manual') continue;
    if (l.phase === 'cast' || l.phase === 'wait') { lineLost(l, 'early'); continue; }
    if (l.phase !== 'bite' || lineAge(l) > strikeLimit(l.c) + 1e-9) continue;
    const side = freeSide(i); if (side < 0) { mNote(l, '양손 사용 중', 'bad'); continue; }
    l.f = newFight(l.c.fish.w, kitNow(), Math.random() * 6); lineTo(l, 'fight'); l.side = side; tone(740); tone(1070, .18, .09);
  }
}
function strikeLine(i, ts = performance.now()) { mQueue.push({ i, ts }); }
function lineStep(l, dt, manual) {
  const t = lineAge(l), c = l.c;
  if (l.phase === 'idle') { if (manual && multiWanted() && l.i < rodsNow() && t > TIMES.idle && artReady() && !castBlock(S)) lineCast(l); }
  else if (l.phase === 'cast') { if (t - dt < .43 && t >= .43) tone(440, .075); if (t >= CAST_TIME) { lineTo(l, 'wait'); splashSound(.08, 1300, .4); } }
  else if (l.phase === 'wait') { if (t >= c.wait) { if (c.blank) lineLost(l, 'blank'); else { lineTo(l, 'bite'); tone(1050, .15); tone(1350, .18, .18); if (manual) buzzBite(); } } }
  else if (l.phase === 'bite') {
    if (!manual && t >= TIMES.strike) { if (c.fish.big || c.fish.semi || overKg(c.fish.w, kitNow())) { l.auto = brawlPlan(c); lineTo(l, 'fight'); l.side = -1; } else lineTo(l, 'haul'); }
    else if (t > strikeLimit(c) + 1e-9) lineLost(l, 'late');
  } else if (l.phase === 'fight') {
    if (l.auto) { Object.assign(l.auto, autoGauge(l.auto, t / l.auto.dur)); if (t >= l.auto.dur) l.auto.win ? lineTo(l, 'haul') : lineLost(l, 'heavy', heavyText(c)); }
    else if (l.f) { const end = fightStep(l.f, pressing(l), dt); if (end === 'snap') lineLost(l, 'snap'); else if (end === 'win') { splashSound(.2, 1700, .7); lineTo(l, 'haul'); } }
  } else if (l.phase === 'haul') { if (c.slip && t >= HAUL_TIME * TIMES.slip) { splashSound(.22, 1500, .6); lineLost(l, 'slip'); } else if (t >= HAUL_TIME) lineLanded(l); }
  else if (t >= (l.phase === 'caught' ? TIMES.show : TIMES.lose)) lineTo(l, 'idle');
}
// 모든 대를 한 프레임에 함께 갱신합니다. game.html의 step()에서 부릅니다.
function multiStep(dt) {
  const manual = S.mode === 'manual';
  if (!lines.length) multiMode();
  if (phase !== 'multi') change('multi');
  multiStrikes();
  while (manual && lines.length < rodsNow()) lines.push(newLine(lines.length));
  for (const l of [...lines]) lineStep(l, dt, manual);
  if (lines.every(l => l.phase === 'idle') && !(manual && rodsNow() > 1)) { lines = []; mHolds.clear(); change('idle'); }
  multiDraw();
}
function multiRelease() { mHolds.clear(); }

// ---- 화면: 양쪽 텐션 게이지, 대마다 하나씩 붙은 챔질 버튼, 좌우 제압 버튼 ----
// 버튼은 처음 만든 뒤 글자만 바꿉니다. 누르고 있는 손가락이 화면 갱신 때문에 끊기지 않습니다.
function mNote(l, text, cls = '') { mNotes = mNotes.filter(n => n.i !== l.i); mNotes.push({ i: l.i, text, cls, until: clock + 2.4 }); }
function multiBuild() {
  const f = $('field');
  for (const s of [0, 1]) {
    const g = document.createElement('div'); g.className = 'mGauge s' + s; g.id = 'mG' + s; g.hidden = true;
    g.innerHTML = '<b></b><small></small><div class="mBar"><i class="mSafe"></i><i class="mPin"></i></div><em></em>'; f.append(g);
  }
  const notes = document.createElement('div'); notes.id = 'mNotes'; notes.setAttribute('role', 'status'); f.append(notes);
  const box = document.createElement('div'); box.id = 'multi'; box.hidden = true;
  const button = (cls, act, n) => '<button type="button" class="' + cls + '" data-m="' + act + '" data-i="' + n + '"></button>';
  box.innerHTML = '<div class="mRods">' + [0, 1, 2].map(i => button('mRod', 'rod', i)).join('') + '</div><div class="mHolds">' + [0, 1].map(i => button('mHold', 'hold', i)).join('') + '</div>';
  $('dock').append(box);
  const lineOf = b => b.dataset.m === 'rod' ? lines[+b.dataset.i] : lines.find(l => l.phase === 'fight' && l.side === +b.dataset.i);
  for (const b of box.querySelectorAll('button')) {
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); if (paused || S.mode !== 'manual') return; try { b.setPointerCapture(e.pointerId); } catch {}
      const l = lineOf(b); if (!l) return;
      if (l.phase === 'fight') { if (b.dataset.m === 'hold' || lines.length === 2) { mHolds.set(e.pointerId, { i: l.i }); multiDraw(); } }
      else if (b.dataset.m === 'rod') strikeLine(l.i, e.timeStamp);
    });
    for (const v of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(v, e => { if (mHolds.delete(e.pointerId)) multiDraw(); });
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('click', e => { e.preventDefault(); if (e.detail === 0 && !paused && b.dataset.m === 'rod') strikeLine(+b.dataset.i); }); // 화면 낭독기와 키보드
  }
}
// PC: 1·2·3은 그 대의 챔질, 왼쪽·오른쪽 화살표는 그쪽 제압
window.addEventListener('keydown', e => {
  if (!lines.length || paused || S.mode !== 'manual' || e.repeat || e.target.matches?.('input,select')) return;
  const n = '123'.indexOf(e.key), s = ['ArrowLeft', 'ArrowRight'].indexOf(e.key);
  if (n >= 0 && lines[n]) strikeLine(n, e.timeStamp);
  if (s >= 0) { const l = lines.find(x => x.phase === 'fight' && x.side === s); if (l) mHolds.set('key' + s, { i: l.i }); e.preventDefault(); }
});
window.addEventListener('keyup', e => { const s = ['ArrowLeft', 'ArrowRight'].indexOf(e.key); if (s >= 0) mHolds.delete('key' + s); });
const holdWord = () => noReel(S.genre) ? '당기기' : '릴 감기';
function rodText(l) {
  const n = l.i + 1 + '번', left = l.phase === 'bite' ? Math.max(0, strikeLimit(l.c) - lineAge(l)).toFixed(1) + '초' : '';
  if (l.phase === 'bite') return S.mode !== 'manual' ? [n, '입질!'] : freeSide(l.i) < 0 ? [n + ' 양손 사용 중', left] : [n + ' 챔질', left];
  if (l.phase === 'fight') return l.auto ? [n, '자동 제압 중'] : lines.length === 2 ? [n + ' ' + holdWord() + ' · 꾹', SIDES[l.side] + ' 제압 중'] : [n, SIDES[l.side] + ' 제압 중'];
  return [n, { idle: castBlock(S) ? BLOCK[castBlock(S)].split(' · ')[0] : '준비', cast: '캐스팅', wait: '대기', haul: '랜딩 중', lose: l.say, caught: l.say }[l.phase]];
}
function multiDraw() {
  let box = document.getElementById('multi'); const on = phase === 'multi' && lines.length > 0;
  if (!box) { if (!on) return; multiBuild(); box = $('multi'); }
  const app = $('app'); app.classList.toggle('multi', on); app.classList.toggle('mBusy', on && lines.some(l => l.phase === 'fight')); box.hidden = !on;
  const put = (e, html) => { if (e.dataset.h !== html) { e.dataset.h = html; e.innerHTML = html; } };
  if (!on) { for (const s of [0, 1]) $('mG' + s).hidden = true; put($('mNotes'), ''); return; }
  const three = lines.length > 2;
  box.querySelectorAll('.mRod').forEach((b, i) => {
    const l = lines[i]; b.hidden = !l; if (!l) return; const [a, t] = rodText(l), hot = l.phase === 'bite';
    b.className = 'mRod ' + l.phase + (hot && freeSide(i) < 0 ? ' full' : '') + (!three && pressing(l) ? ' pressed' : ''); b.disabled = S.mode !== 'manual' || ['idle', 'cast', 'haul', 'lose', 'caught'].includes(l.phase) || three && l.phase === 'fight';
    put(b, '<b>' + a + '</b><span>' + t + '</span>');
  });
  box.querySelector('.mHolds').hidden = !three;
  for (const s of [0, 1]) {
    const l = lines.find(x => x.phase === 'fight' && x.side === s && x.f), g = $('mG' + s), b = box.querySelectorAll('.mHold')[s]; g.hidden = !l;
    b.disabled = !l; b.classList.toggle('pressed', !!l && pressing(l)); put(b, l ? '<b>' + (l.i + 1) + '번 ' + holdWord() + ' · 꾹</b>' : '<span>' + SIDES[s] + ' 비어 있음</span>');
    if (!l) continue;
    const f = l.f, state = f.ten >= 90 ? 'bad' : f.ten > f.hi ? 'high' : f.ten < f.lo ? 'low' : 'ok';
    put(g.children[0], l.i + 1 + '번 텐션'); put(g.children[1], '체력 ' + Math.max(0, Math.ceil(100 * f.life / f.max)) + '%'); put(g.children[3], { bad: '놓기!', high: '풀기', low: '당기기', ok: '적정' }[state]); g.dataset.state = state;
    const [safe, pin] = g.children[2].children; safe.style.bottom = f.lo + '%'; safe.style.height = f.hi - f.lo + '%'; pin.style.bottom = f.ten + '%';
  }
  mNotes = mNotes.filter(n => n.until > clock);
  put($('mNotes'), mNotes.map(n => '<span class="' + n.cls + '"><b>' + (n.i + 1) + '번</b> ' + n.text + '</span>').join(''));
}

// ---- 그림: 올림찌, 의자, 받침대 ----
// 민물 올림찌. y는 수면이고 rise(0~1)만큼 찌톱이 솟습니다. 몸통과 찌다리는 물속에 잠겨 흐리게 비칩니다.
function olimFloat(a, x, y, q, rise, wob = 0) {
  const up = 11 + 31 * rise, night = slot() === 'n' || slot() === 'd';
  a.save(); a.translate(x + wob, y); a.scale(q, q);
  // 수면 아래: 찌톱 나머지, 방추형 몸통, 찌다리
  a.save(); a.beginPath(); a.rect(-20, 0, 40, 110); a.clip(); a.globalAlpha = .34; const top = 44 - up;
  stroke(a, '#ffb14a', 1.6, 0, 0, 0, top); a.beginPath(); a.moveTo(0, top); a.quadraticCurveTo(4.6, top + 12, 0, top + 33); a.quadraticCurveTo(-4.6, top + 12, 0, top); a.fillStyle = '#c8682f'; a.fill(); a.lineWidth = .8; a.strokeStyle = '#2a1a26'; a.stroke(); stroke(a, '#2a1a26', 1.2, 0, top + 33, 0, top + 47);
  // 수면에 비친 찌톱
  a.globalAlpha = .28; for (let i = 0; i * 4 < up; i++) stroke(a, i % 2 ? '#ffe94f' : '#ff7a2a', 2, Math.sin(clock * 5 + i) * .9, i * 4 * .6, Math.sin(clock * 5 + i + 1) * .9, Math.min(up, i * 4 + 4) * .6);
  a.restore();
  // 수면 위: 가는 찌톱의 형광 마디
  if (night) { a.shadowColor = '#ff9a3c'; a.shadowBlur = 9 * u; }
  stroke(a, '#141020', 4, 0, 0, 0, -up);
  for (let i = 0, d = up; d > 0; i++, d -= 5) { const col = ['#ff5a1f', '#fff04a', '#17131f'][i % 3]; stroke(a, col, 2.5, 0, -d, 0, -Math.max(0, d - 5)); }
  arc(a, 0, -up - .6, 1.9, 1.9, night ? '#fffbd0' : '#ff5a1f'); a.shadowBlur = 0;
  a.globalAlpha = .8; arc(a, 0, 0, 5 + 5 * rise, 1.6 + rise, '#e9ffff', 1); a.restore();
}
// 단계와 시간에 따른 찌 움직임: 예신 때 미세하게 흔들리고, 본신에 찌톱이 솟은 뒤 멈춥니다. left는 본신까지 남은 시간
function olimMove(stage, e, left = 9) {
  if (stage === 'bite') return { rise: ease(e / .34), wob: .25 * Math.sin(e * 9) };
  if (stage === 'wait' && left < 1.1) { const n = 1 - left / 1.1; return { rise: .09 * n * (1 + Math.sin(e * 17)) * .5, wob: 1.1 * n * Math.sin(e * 23) }; }
  return { rise: .02 * (1 + Math.sin(e * 1.6)), wob: .3 * Math.sin(e * 1.3) };
}
const INK = '#1b2036';
function drawChair(a, x, y, s) {
  // x는 앉는 자리의 가운데, y는 발밑, s는 캐릭터 키
  const seat = y - s * .215, w = s * .2;
  for (const [c, l] of [[INK, 5], ['#8fa3b5', 2.4]]) { stroke(a, c, l, x - w, y, x + w * .8, seat); stroke(a, c, l, x + w * .8, y, x - w, seat); stroke(a, c, l, x - w, seat, x - w * 1.35, seat - s * .27); }
  poly(a, INK, x - w * 1.5, seat - s * .29, x - w * 1.1, seat - s * .3, x - w * .78, seat - 1, x - w * 1.18, seat + 2); poly(a, '#2f8f7f', x - w * 1.42, seat - s * .27, x - w * 1.17, seat - s * .28, x - w * .9, seat - 2, x - w * 1.1, seat);
  stroke(a, INK, 7, x - w * 1.08, seat, x + w * .92, seat); stroke(a, '#3fae9b', 4, x - w * 1.05, seat, x + w * .9, seat);
}
// 거치 자세의 손잡이와 초릿대. 대낚시는 앞뒤 받침에 낮게, 원투는 샌드폴에 꽂아 높게 세웁니다. 뒤쪽 대일수록 위로 비켜 놓습니다.
function restPose(genre, x, y, s, j) {
  const pole = genre === 'D', len = Math.min(85, s * .775), bx = x + s * (pole ? .34 : .43) + j * s * (pole ? .05 : .17), by = y - s * (pole ? .2 : .17) - j * s * (pole ? .1 : .055), ang = pole ? -.17 : -1.16;
  return { x: bx, y: by, ang, len: len * (pole ? 1.12 : 1.08), foot: y - j * s * (pole ? .1 : .055) };
}
function drawRest(a, genre, r, s) {
  const at = n => [r.x + Math.cos(r.ang) * r.len * n, r.y + Math.sin(r.ang) * r.len * n];
  if (genre === 'D') for (const [n, h] of [[.06, .16], [.42, .24]]) { // 뒷받침, 앞받침
    const [x, y] = at(n); for (const [c, l] of [[INK, 4], ['#c9d3da', 1.8]]) { stroke(a, c, l, x, y + 3, x - 1, y + s * h); stroke(a, c, l, x - 3.5, y - 2.5, x, y + 3); stroke(a, c, l, x + 3.5, y - 2.5, x, y + 3); }
  } else { // 지면에 박은 샌드폴의 원통
    const [x0, y0] = at(-.05), [x1, y1] = at(.2); stroke(a, INK, 5.5, x0, y0, x0 - s * .035, r.foot + 4); stroke(a, '#9fb1bf', 2.6, x0, y0, x0 - s * .035, r.foot + 4); arc(a, x0 - s * .035, r.foot + 4, 8, 2.6, '#1b203688');
    stroke(a, INK, 9, x0, y0, x1, y1); stroke(a, '#d9e4ea', 6, x0, y0, x1, y1); stroke(a, '#ff8a3c', 6, ...at(.14), ...at(.18));
  }
}
// 앉은 다리. 상체는 그림을 그대로 쓰고 다리만 의자에 맞춰 접습니다.
function drawLegs(a, x, y, s, k, female) {
  const hip = y - s * .235, kx = x + s * .2, ky = y - s * .22;
  for (const o of [-.045, .03]) {
    const dx = s * o, fx = kx + dx + s * .03;
    stroke(a, INK, s * .125, x + dx, hip, kx + dx, ky); stroke(a, INK, s * .1, kx + dx, ky, fx, y - s * .05);
    stroke(a, '#5b83cc', s * .075, kx + dx, ky, fx, y - s * .06); stroke(a, female ? '#27457a' : '#34599b', s * .1, x + dx, hip, kx + dx - s * .02, ky);
    poly(a, INK, fx - s * .06, y - s * .085, fx + s * .05, y - s * .085, fx + s * .12, y - s * .03, fx + s * .12, y + 2, fx - s * .06, y + 2); poly(a, female ? '#eba63a' : '#bf6f30', fx - s * .04, y - s * .07, fx + s * .035, y - s * .07, fx + s * .1, y - s * .025, fx + s * .1, y - 1, fx - s * .04, y - 1);
  }
}
// 대를 잡으러 뻗는 팔
function drawArm(a, x, y, hx, hy, s) { stroke(a, INK, s * .085, x, y, hx, hy); stroke(a, '#f6f8fb', s * .06, x, y, lerp(x, hx, .72), lerp(y, hy, .72)); stroke(a, '#ffc9a0', s * .05, lerp(x, hx, .72), lerp(y, hy, .72), hx, hy); }

// ---- 수동 다대 장면: 대마다 받침대, 찌 또는 초릿대 신호, 파이팅, 랜딩을 따로 그립니다. ----
// 양쪽 게이지에 가리지 않도록 가운데로 모아 세웁니다.
function multiSpot(l, h) {
  const n = lines.length, cx = 195 + (l.i - (n - 1) / 2) * (n > 2 ? 80 : 128), pole = S.genre === 'D', wy = waterRel / u;
  return { cx, bx: cx + 15, by: h * .985, tx: cx + (pole ? 17 : 13), ty: h * (pole ? .56 : .44), fx: cx - (pole ? 24 : 20), fy: pole ? h * (.655 + .03 * (l.i % 2)) : Math.max(wy + 20, h * .6) };
}
function multiScene(a, h, t) {
  const g = S.genre, pole = g === 'D', scale = lines.length > 2 ? .8 : 1;
  for (const l of lines) { // 받침대는 대를 들고 있어도 자리에 남습니다.
    const s = multiSpot(l, h);
    if (pole) for (const [y, w] of [[h * .84, 9], [h * .95, 7]]) { for (const [c, z] of [[INK, 6], ['#cfd8de', 3]]) { stroke(a, c, z, s.bx, y + 6, s.bx, y + 32); stroke(a, c, z, s.bx - w, y - 5, s.bx, y + 6); stroke(a, c, z, s.bx + w, y - 5, s.bx, y + 6); } }
    else { stroke(a, INK, 19, s.bx, h * .84, s.bx, h + 10); stroke(a, '#d9e4ea', 14, s.bx, h * .845, s.bx, h + 10); stroke(a, '#ff8a3c', 14, s.bx, h * .865, s.bx, h * .885); stroke(a, INK, 4, s.bx - 12, h * .84, s.bx + 12, h * .84); }
  }
  for (const l of lines) {
    const s = multiSpot(l, h), e = lineAge(l), st = l.phase, c = l.c, bite = st === 'bite', fight = st === 'fight', haul = st === 'haul', rec = haul ? sat(e / HAUL_TIME) : 0, thrown = st === 'cast', q = thrown ? sat(e / CAST_TIME) : 0, held = fight || haul || thrown;
    const dip = bite && !pole ? Math.max(0, Math.sin(e * 10.6)) ** 2 : 0, ten = l.f ? l.f.ten / 100 : l.auto ? l.auto.ten / 100 : .4, wave = Math.sin(t * 2 + l.i * 2);
    let { fx, fy } = s, tx = s.tx + wave * (held ? 1 : .4), ty = s.ty + (bite ? dip * 16 : 0), dx = 0, dy = -6;
    if (thrown) { const b = Math.sin(sat((q - .1) / .44) * Math.PI), sw = Math.sin(q * Math.PI * 2) * Math.sin(q * Math.PI); tx += sw * 40; ty -= 46 * b; dx = -30 * sw; }
    if (fight) { ty += 26 * ten + 4 * Math.sin(t * 6 + l.i); dx = -8 - 20 * ten; dy = -20 - 16 * ten; fx += Math.sin(e * 2.09) * 26 + Math.cos(e * 3.43) * 9; fy += Math.cos(e * 2.81) * 13; }
    if (haul) { ty -= h * .12 * ease(rec / .45); dy = -20; }
    if (st === 'wait' || bite || fight) { if (fight) { splash(a, fx, fy, e, .95 * scale, true); splash(a, fx + 7, fy + 2, e + .3, .5, true); } }
    const L = c?.fish || l.fish, fish = L && { s: species(L.id), len: L.len }, big = 1.7 * scale;
    if (haul && fish) {
      const len = fishLength(fish) * big, m = landingPath(rec, [fx, fy], [tx, ty], [s.cx + len / 2 - 14, h * .9], h * .09); splash(a, fx, fy, rec * 1.3, 1.2 * scale); fx = m.x; fy = m.y;
      hangingFish(a, fx, fy, fish, t + l.i, sat(rec / .1), big, lerp(Math.min(-.35, Math.atan2(ty - fy, tx - fx)), 0, m.lying), m.lying);
    }
    if (st === 'caught' && fish) { const len = fishLength(fish) * big; hangingFish(a, s.cx + len / 2 - 14, h * .9 - Math.max(0, Math.sin(e * 7.5)) ** 3 * 5 * Math.max(0, 1 - e / 2.4), fish, t, 1, big, 0, 1); }
    if (st === 'lose' && l.say === '랜딩 이탈' && e < 1) splash(a, fx, fy, e, 1.3 * scale);
    if (thrown) { const fly = sat((q - .395) / .55); if (fly > 0) { fx = lerp(tx, fx, fly); fy = lerp(ty, fy, fly) - 4 * fly * (1 - fly) * h * .12; arc(a, fx, fy, 5, 5, '#ffec8988'); arc(a, fx, fy, 2.6, 2.6, '#fffdef'); } else { fx = tx; fy = ty + 14; } }
    if (['cast', 'wait', 'bite', 'fight', 'haul'].includes(st)) {
      const slack = fight ? 1 : haul ? 4 : 7; stroke(a, '#082f5c66', 2, tx, ty, (tx + fx) / 2, (ty + fy) / 2 + slack, fx, fy); stroke(a, '#ffffffed', 1.05, tx, ty, (tx + fx) / 2, (ty + fy) / 2 + slack, fx, fy);
      if (st === 'wait' || bite) {
        for (let j = 0; j < 3; j++) { const n = (t * (bite ? 1.45 : .6) + j / 3) % 1; a.globalAlpha = 1 - n; arc(a, fx, fy, 2 + n * (bite ? 26 : 15), 1 + n * (bite ? 7 : 3.4), '#cefcff', 1.2); } a.globalAlpha = 1;
        if (pole) { const m = olimMove(st, e, st === 'wait' && !c.blank ? c.wait - e : 9); olimFloat(a, fx, fy, 1.15 * scale, m.rise, m.wob); }
      }
    }
    castRod(a, s.bx + (fight ? -4 : 0), s.by + (held ? 8 : 0), tx, ty, [dx, dy], true, toolColor(rig('rod').id), g);
    if (!pole) { arc(a, tx - 5, ty + 9 + dip * 4, 3.4, 3.4, INK); arc(a, tx - 5, ty + 9 + dip * 4, 2.2, 2.2, '#ffd24a'); } // 초릿대 방울
    if (bite) { // 번호가 붙은 입질 표시
      const x = clamp(pole ? fx : tx, 26, 364), y = (pole ? fy - 62 * scale : ty - 26); a.globalAlpha = .6 + .4 * Math.abs(Math.sin(e * 6)); arc(a, x, y, 14, 14, '#542543'); arc(a, x, y, 11.5, 11.5, '#ffd94b'); a.globalAlpha = 1;
      a.fillStyle = '#3b1430'; a.font = '900 15px system-ui,sans-serif'; a.textAlign = 'center'; a.textBaseline = 'middle'; a.fillText(l.i + 1 + '!', x, y + 1);
    }
  }
}
