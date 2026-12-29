// 진동: 세기 [끔][하][중][상], 입질 알림, 릴 감는 진동. S.vib는 0~3이고 예전의 켬(true)은 중, 끔(false)은 끔으로 읽습니다(tidySave).
// 입질 알림은 수동낚시에서 대마다 입질이 시작될 때 한 번만 울립니다. 자동낚시와 접속이 끊긴 동안에는 울리지 않습니다.
const VIB = ['끔', '하', '중', '상'], VIB_BITE = [0, 35, 70, [90, 45, 90]], VIB_REEL = [0, .55, 1, 1.5];
const BITE_MERGE = 150; // 이 시간(밀리초) 안에 겹친 입질은 한 번으로 묶음
let biteAtMs = -1e9, biteUntil = 0, lastPulse = 0, pulsing = false;
const canVibrate = () => typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;
const buzz = pattern => { try { return navigator.vibrate(pattern); } catch { return false; } };
const vibLong = p => Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p;
function buzzBite() {
  const now = performance.now(); if (!S.vib || !canVibrate() || document.hidden || paused || now - biteAtMs < BITE_MERGE) return;
  biteAtMs = now; biteUntil = now + vibLong(VIB_BITE[S.vib]); pulsing = false; buzz(VIB_BITE[S.vib]);
}
function hapticStop() { biteUntil = 0; pulsing = false; if (canVibrate()) buzz(0); }
// 지금 손으로 감고 있는 물고기들 가운데 가장 팽팽한 줄. 없으면 null
function reelTension() {
  if (paused || document.hidden) return null;
  const l = lines.filter(x => x.phase === 'fight' && x.f && pressing(x)).map(x => x.f.ten); if (reeling && phase === 'fight' && fightData) l.push(fightData.ten);
  return l.length ? Math.max(...l) : null;
}
// 감는 동안 텐션에 따라 커지는 짧은 진동. 입질 알림이 울리는 동안에는 끼어들지 않습니다. sound.js가 주기적으로 부릅니다.
function reelPulse() {
  const now = performance.now(), ten = S.vib && canVibrate() ? reelTension() : null; if (now < biteUntil) return;
  if (ten != null) { if (now - lastPulse > 170) { lastPulse = now; pulsing = true; buzz(Math.round((ten >= 90 ? 110 : 18 + ten * .5) * VIB_REEL[S.vib])); } }
  else if (pulsing) { pulsing = false; buzz(0); }
}
function vibView() {
  const ok = canVibrate();
  return '<div class="vibBox"><b id="vibT">진동</b><small>' + (ok ? '수동낚시에서 입질이 오거나 릴을 감을 때 울려요. 느낌은 기기마다 다를 수 있어요.' : '이 기기에서는 화면으로 입질을 알려드려요') + '</small><div class="stepRow" role="radiogroup" aria-labelledby="vibT">' +
    VIB.map((t, i) => '<button role="radio" aria-checked="' + (S.vib === i) + '" data-act="vib" data-val="' + i + '"' + (ok ? '' : ' disabled') + '>' + t + '</button>').join('') + '</div><button class="btn wide" data-act="vibTest"' + (ok && S.vib ? '' : ' disabled') + '>진동 테스트</button></div>';
}
// 설정 화면의 버튼. 처리했으면 true
function vibAct(k, v) {
  if (k === 'vib') {
    if (!canVibrate()) return true;
    S.vib = Math.max(0, Math.min(3, +v || 0)); hapticStop(); save(); refresh(); B.querySelector('[data-act=vib][data-val="' + S.vib + '"]')?.focus({ preventScroll: true });
    if (S.vib) vibTest(); return true;
  }
  if (k === 'vibTest') { if (canVibrate() && S.vib) vibTest(); return true; }
  return false;
}
function vibTest() { hapticStop(); if (!buzz(VIB_BITE[S.vib])) tell('이 기기가 진동을 막고 있어요. 기기의 진동 설정을 확인해 주세요.', 4000); }
