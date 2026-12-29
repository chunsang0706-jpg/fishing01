// 접속을 끊은 동안의 자동낚시: 서버(supabase/functions/auto-fish)에 정산을 부탁하고, 돌아왔을 때 결과를 보여줍니다.
// 계산은 서버와 화면이 같은 js/engine.js를 씁니다. 여기서는 결과를 받아 보여주기만 하고 스스로 정산하지 않습니다.
// 던진 뒤 지난 시간(초). 서버가 이어받을 수 있게 저장본의 투척 시각을 실제로 진행한 만큼에 맞춥니다.
function castElapsed(c, st, age) {
  const T = TIMES, plan = autoPlan(c, kitOf(S, c.g));
  return st === 'cast' ? Math.min(age, T.cast) : st === 'wait' ? T.cast + Math.min(age, c.wait) : T.cast + c.wait + (st === 'bite' ? Math.min(age, T.strike) : st === 'fight' ? T.strike + Math.min(age, plan.fight) : T.strike + plan.fight + age);
}
// 화면이 떠 있는 동안에는 화면이 시간의 주인입니다. 올리기 직전에 지금까지 진행한 상태를 서버 시각으로 적습니다.
function stampAuto() {
  const now = serverNow(), at = c => { const l = lines.find(x => x.c === c); return l ? castElapsed(c, l.phase, lineAge(l)) : c === live ? castElapsed(c, phase, clock - enter) : (now - c.t) / 1000; };
  if (S.mode === 'auto') for (const c of S.live) c.t = Math.round(now - at(c) * 1000);
  S.auto.t = Math.round(now); S.auto.v = RULES;
}
// 다른 창에서 이어 간 저장본을 받았을 때: 화면을 새 상태로 바꾸고 요약을 띄웁니다.
const cloudNow = () => window.mulbitUpload?.();

// 저장본을 맞추는 동안 낚시를 멈추는 가림막. button이 있으면 누를 때까지 기다립니다.
function waitCover(text, button) {
  document.getElementById('cloudWait')?.remove(); if (!text) return;
  const el = document.createElement('div'); el.id = 'cloudWait'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', text);
  el.innerHTML = '<div><p>' + text + '</p>' + (button ? '<button class="goldBtn">' + button.text + '</button>' : '') + '</div>'; $('app').append(el);
  if (button) { el.querySelector('button').onclick = button.go; el.querySelector('button').focus(); }
}

// ---- 돌아왔을 때의 결과 ----
const spanText = ms => { const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60); return h ? h + '시간' + (m % 60 ? ' ' + m % 60 + '분' : '') : m + '분'; };
const AWAY_STOP = { cooler: '쿨러가 가득 차서 멈췄어요.', bait: '미끼를 다 써서 멈췄어요.', fish: '이곳에서 지금 입질할 물고기가 없어 멈췄어요.' };
function awayView() {
  const a = S.away, cell = (t, x, u) => '<div><small>' + t + '</small><b>' + fmt(x) + '<i>' + u + '</i></b></div>', f = a.best && species(a.best.id);
  return '<p class="lvEnd"><b>' + spanText(a.to - a.from) + '</b> 동안 서버가 이어서 낚시했어요.</p><div class="kStats">' + cell('투척', a.casts, '회') + cell('성공', a.caught, '마리') + cell('쓴 미끼', a.bait, '개') + '</div><div class="kStats">' + cell('꽝', a.blank, '회') + cell('랜딩 이탈', a.slip, '회') + cell('무게로 놓침', a.fail, '회') + '</div>' +
    (a.release ? '<p class="note">성공한 물고기 가운데 ' + fmt(a.release) + '마리는 보호 어종이라 자동으로 방류했어요.</p>' : '') +
    (f ? '<div class="tile awayBest">' + photo(f) + '<div class="grow"><b>최고 기록 · ' + f.name + '</b><small>' + a.best.len + ' cm · ' + amount(a.best.w) + ' · ' + pointName(a.best.pt) + '</small></div></div>' : '') +
    '<p class="' + (a.stop ? 'kWarn' : 'note') + '">' + (AWAY_STOP[a.stop] || '자동낚시는 계속되고 있어요.') + '</p>';
}
function awayFoot() {
  const a = S.away, more = a.stop === 'bait' ? btn('미끼 보충하기', 'awayGo', 'bait', 'goldBtn') : S.bag.length ? btn('쿨러에서 판매하기', 'awayGo', 'bag', a.stop === 'cooler' ? 'goldBtn' : 'btn') : '';
  return '<div class="actRow">' + more + btn('확인', 'awayGo', '', a.stop && more ? 'btn' : 'goldBtn') + '</div>';
}
function awayShow() {
  const a = S.away; if (!a) return;
  if (!a.casts && !a.caught && !a.blank && !a.slip && !a.fail) { delete S.away; return; }
  if (a.to - a.from < 12e4 && !a.stop) { tell('자리를 비운 사이 ' + (a.caught ? a.caught + '마리를 더 잡았어요.' : '자동낚시가 이어졌어요.'), 4000); delete S.away; save(); return; }
  sheetOpen({ title: '자리를 비운 동안', sub: '자동낚시 결과', body: awayView, foot: awayFoot, focus: '#mode' });
}
// 설정의 켬·끔과 요약 창의 버튼. 처리했으면 true
function awayAct(k, v) {
  if (k === 'awayOn') {
    S.auto.on = !S.auto.on; save(); cloudNow(); refresh();
    tell(!S.auto.on ? '창을 닫으면 자동낚시도 멈춰요.' : window.mulbitAway === false ? '서버가 아직 준비되지 않았어요. 준비되면 이어서 낚시해요.' : '창을 닫아도 자동낚시가 이어져요.', 4000); return true;
  }
  if (k === 'awayGo') { const bag = S.away; delete S.away; save(); sheetClose(); if (bag && v === 'bag') show('bag'); else if (v === 'bait') show('shop', 'bait'); return true; }
  return false;
}
