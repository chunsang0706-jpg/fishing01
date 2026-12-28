// 챔피언쉽(지역별 주간 상금), 레벨 랭킹, 생생조과통(지역별 날씨와 대물 자막).
// 집계는 모두 서버(supabase/migrations/20261228090000_championship_ranking_tv.sql)가 하고, 여기서는 읽어서 보여주기만 합니다.
const SEAS = { E: '동해', W: '서해', S: '남해', J: '제주', I: '민물' };
const LIVE = { champ: 'championship_board', rank: 'level_ranking', tv: 'big_catch_feed' };
const LIVE_EVERY = 5000; // 화면을 열어 둔 동안 새로 읽는 간격
const liveData = {}, liveFail = {};
let liveTimer = 0;

async function liveCall(name, args) {
  if (!window.mulbitSb) throw Error('offline');
  const r = await window.mulbitSb.rpc(name, args);
  if (r.error) throw r.error;
  return r.data;
}
async function liveLoad(p) {
  let data = null;
  try { data = await liveCall(LIVE[p]); } catch (e) { console.warn(LIVE[p], e.message); }
  const before = JSON.stringify([liveData[p], liveFail[p]]);
  liveFail[p] = !data; if (data) liveData[p] = data;
  if (page !== p || JSON.stringify([liveData[p], liveFail[p]]) === before) return;
  if (p === 'tv') tickerUpdate(); else refresh();
}
// show()에서 화면을 열 때 불립니다. 다른 화면으로 가거나 닫으면 다음 차례에 스스로 멈춥니다.
function liveOpen(p) {
  clearInterval(liveTimer); if (!LIVE[p]) return;
  liveTimer = setInterval(() => { if (page !== p) clearInterval(liveTimer); else if (!document.hidden) { if (p === 'tv') tvClock(); liveLoad(p); } }, LIVE_EVERY);
  // 랭킹은 저장본의 레벨로 매기므로, 방금 오른 내 레벨을 먼저 올립니다.
  Promise.resolve(p === 'rank' && window.mulbitUpload?.()).catch(() => {}).then(() => liveLoad(p));
  if (p === 'champ') claimPrizes();
}
const liveWait = p => empty(liveFail[p] ? '정보를 불러오지 못했어요.<br>잠시 뒤 자동으로 다시 시도해요.' : '불러오는 중이에요.', p === 'champ' ? 'coin' : 'dex');

// ---- 챔피언쉽 ----
const wonText = v => (v > 0 && v < 100 ? String(+(+v).toFixed(2)) : fmt(v)) + '원'; // 적립률이 낮아 작은 금액은 소수점까지 보여줌
function untilText(ms) {
  const m = Math.max(0, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
  return d ? d + '일 ' + h + '시간' : h ? h + '시간 ' + m % 60 + '분' : m + '분';
}
function champView() {
  const d = liveData.champ; if (!d) return liveWait('champ');
  const row = (e, i) => {
    const s = e && species(e.fish); if (!s) return '<li class="none"><i>' + (i + 1) + '</i><span>도전자를 기다려요</span></li>';
    return '<li' + (e.me ? ' class="me"' : '') + '><i>' + (i + 1) + '</i>' + photo(s) + '<span><b>' + escapeText(e.nick) + (e.me ? ' (나)' : '') + '</b><small>' + s.name + '</small></span><strong>' + amount(+e.w) + '</strong></li>';
  };
  const card = ([sea, name]) => {
    const r = d.regions[sea], last = r.last;
    return '<section class="lvCard" data-sea="' + sea + '"><header><h3>' + name + (sea === point().sea ? ' <small>지금 여기</small>' : '') + '</h3><span>누적 상금 <b>' + wonText(+r.prize) + '</b></span></header><ol>' + (r.top.length ? [0, 1, 2].map(i => row(r.top[i], i)).join('') : '<li class="none"><span>아직 도전자가 없어요. 첫 기록에 도전해 보세요!</span></li>') + '</ol>' +
      (last && species(last.fish) ? '<p>지난주 우승 <b>' + escapeText(last.nick) + '</b> · ' + species(last.fish).name + ' ' + amount(+last.w) + ' · ' + fmt(last.amount) + '원</p>' : '') + '</section>';
  };
  return '<p class="lvEnd">이번 주 마감까지 <b>' + untilText(Date.parse(d.ends_at) - serverNow()) + '</b></p>' + Object.entries(SEAS).map(card).join('') +
    '<p class="note">각 지역에서 잡은 물고기 판매가의 ' + +(d.rate * 100).toFixed(4) + '%가 상금으로 쌓이고, 그 주에 가장 무거운 물고기를 잡은 사람이 모두 받아요. 한국 시간 월요일 0시에 마감하고, 상금은 원 단위로 올려서 게임에 접속하면 자동으로 들어와요. 무게가 같으면 먼저 잡은 사람이 앞서요.</p>';
}
// 받은 상금 번호(S.prizeId)를 돈과 같은 저장본에 두어, 한 번만 들어오고 빠지지도 않습니다.
let prizeReady = false;
async function claimPrizes() {
  if (!prizeReady) return;
  let list; try { list = await liveCall('my_championship_prizes', { p_after: S.prizeId || 0 }); } catch { return; }
  const mine = (list || []).filter(z => z.id > (S.prizeId || 0)); if (!mine.length) return;
  const sum = mine.reduce((n, z) => n + z.amount, 0);
  S.gold += sum; S.prizeId = Math.max(...mine.map(z => z.id)); save(); paint();
  tell('🏆 ' + [...new Set(mine.map(z => SEAS[z.sea]))].join('·') + ' 챔피언쉽 우승! 상금 +' + fmt(sum) + '원'); tone(880, .2); tone(1320, .3, .2);
}
// 계정 저장본을 불러온 뒤에만 지급합니다.
window.addEventListener('mulbit:ready', () => { prizeReady = true; claimPrizes(); setInterval(claimPrizes, 10 * 60 * 1000); }, { once: true });

// ---- 랭킹 ----
function rankView() {
  const d = liveData.rank; if (!d) return liveWait('rank');
  const row = r => '<li class="' + (r.me ? 'me ' : '') + (r.pos < 4 ? 'top' : '') + '"><i>' + fmt(r.pos) + '</i><span class="face">' + portrait(r.gender, 0) + '</span><span><b>' + escapeText(r.nick) + (r.me ? ' (나)' : '') + '</b></span><strong>Lv.' + r.lv + '<small>' + fmt(+r.xp) + ' XP</small></strong></li>';
  return (d.me ? '<ol class="lvList mine" aria-label="내 순위">' + row({ ...d.me, me: true }) + '</ol>' : '') +
    (d.top.length ? '<ol class="lvList" aria-label="레벨 순위">' + d.top.map(row).join('') + '</ol>' : empty('아직 순위가 없어요.', 'dex')) +
    '<p class="note">레벨이 높은 순서예요. 레벨이 같으면 경험치가 많은 사람이 앞서요. 50위까지 보여요.</p>';
}

// ---- 생생조과통 ----
// 지역 안 포인트들의 실제 날씨를 하나로 묶습니다: 가장 많은 하늘 상태, 평균 바람·파고·수온.
function seaWeather(sea) {
  const pts = DB.points.filter(p => p.sea === sea), live = pts.filter(skyKnown), n = {};
  for (const p of live) n[skyOf(p)] = (n[skyOf(p)] || 0) + 1;
  const sky = ['snow', 'rain', 'cloud', 'clear'].filter(k => n[k]).sort((a, b) => n[b] - n[a])[0];
  const mean = f => { const v = live.map(f).filter(x => x != null && Number.isFinite(+x)); return v.length ? v.reduce((a, b) => a + +b, 0) / v.length : null; };
  const temps = pts.map(temperature);
  return { sky, part: ['snow', 'rain'].find(k => k !== sky && n[k]), wind: mean(p => wx(p.id).wind), wave: sea === 'I' ? null : mean(p => wx(p.id).wave), water: temps.reduce((a, b) => a + b, 0) / temps.length };
}
function tvWeather() {
  return Object.entries(SEAS).map(([sea, name]) => {
    const w = seaWeather(sea), moon = w.sky === 'clear' && slot() === 'n';
    return '<div class="tvW" data-sea="' + sea + '"><b>' + name + (w.part ? ' <em>일부 ' + SKY_NAME[w.part] + '</em>' : '') + '</b><div><i>' + (w.sky ? moon ? '🌙' : SKY_ICON[w.sky] : '–') + '</i><strong>' + (w.sky ? SKY_NAME[w.sky] : '정보 없음') + '</strong></div>' +
      '<small>수온 ' + w.water.toFixed(0) + '°' + (w.wind == null ? '' : ' · 바람 ' + w.wind.toFixed(0) + 'm/s') + '</small>' + (w.wave == null ? '' : '<small>파고 ' + w.wave.toFixed(1) + 'm</small>') + '</div>';
  }).join('');
}
function tvView() {
  return '<div class="tv"><svg class="tvAnt" viewBox="0 0 120 34" aria-hidden="true"><path d="M60 33 28 4M60 33 92 4" stroke="#b9c7d3" stroke-width="3" stroke-linecap="round"/><circle cx="28" cy="4" r="4" fill="#ffd36b"/><circle cx="92" cy="4" r="4" fill="#ffd36b"/></svg>' +
    '<div class="tvBody"><div class="tvScreen"><canvas id="tvMap" aria-hidden="true"></canvas><div class="tvTop"><b>생생조과통</b><span>LIVE</span><time id="tvTime"></time></div><div id="tvSky">' + tvWeather() + '</div>' +
    '<div class="tvNews"><b>조과정보</b><div id="ticker"></div></div></div><div class="tvFoot" aria-hidden="true"><i></i><i></i><span></span></div></div></div>' +
    '<p class="note">날씨는 지역 안 포인트들의 기상청 자료를 묶은 대략적인 값이에요. 아래 자막에는 가장 최근 대물 10마리가 지나가요.</p>';
}
const tvClock = () => { const e = $('tvTime'); if (e) e.textContent = clockText(); };
function tvPaint() {
  const c = $('tvMap'); if (!c) return;
  const box = c.getBoundingClientRect(), r = Math.min(3, devicePixelRatio || 1), w = box.width, h = box.height; if (!w || !h) return;
  c.width = Math.round(w * r); c.height = Math.round(h * r);
  const a = c.getContext('2d'); mapShapes ??= mapGeometry(a);
  const g = a.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#1d5f9c'); g.addColorStop(1, '#2f8fb5'); a.fillStyle = g; a.fillRect(0, 0, c.width, c.height);
  const k = Math.min(w / 5.9, (h - 62) / 5.9) * r; // 위도 33~38.7도가 위아래 띠 사이에 들어오는 배율
  a.translate(c.width / 2 - 127.75 * MAP_KX * k, (h - 4) / 2 * r + 35.9 * k); a.scale(k, k); a.lineJoin = 'round';
  a.fillStyle = '#55788d'; a.fill(mapShapes.etc);
  a.fillStyle = '#7fb765'; a.fill(mapShapes.kr); a.strokeStyle = '#f8e7ae'; a.lineWidth = 1.4 * r / k; a.stroke(mapShapes.kr);
}
const tickerHTML = list => list.map(f => {
  const s = species(f.fish), p = byPt.get(f.pt); if (!s) return '';
  return '<span class="tick" data-id="' + f.id + '"><em>대물</em>' + SEAS[f.sea] + (p ? ' ' + p.n : '') + ' · <b>' + s.name + ' ' + (+(+f.len).toFixed(1)) + 'cm ' + amount(+f.w) + '</b> · ' + escapeText(f.nick) + ' 님</span>';
}).join('');
// 새 대물이 올라오면 지나가던 자막이 한 바퀴 끝날 때 바꿉니다. 서버가 10마리만 남기므로 가장 오래된 것이 빠집니다.
let tickerNext = null;
function tickerPut(html) {
  const box = $('ticker'); if (!box) return;
  tickerNext = null; box.dataset.html = html;
  box.innerHTML = '<div class="run"><div>' + html + '</div><div aria-hidden="true">' + html + '</div></div>';
  const run = box.firstChild; run.style.animationDuration = Math.max(8, run.firstChild.offsetWidth / 55) + 's';
  run.addEventListener('animationiteration', () => { if (tickerNext != null) tickerPut(tickerNext); });
}
function tickerUpdate() {
  const box = $('ticker'); if (!box) return;
  const list = (liveData.tv || []).slice(0, 10), html = tickerHTML(list) || '<span class="tick">' + (liveFail.tv ? '조과정보를 불러오지 못했어요. 잠시 뒤 다시 시도해요.' : liveData.tv ? '아직 올라온 대물이 없어요. 첫 대물의 주인공이 되어 보세요!' : '조과정보를 불러오는 중이에요.') + '</span>';
  if (html === box.dataset.html) { tickerNext = null; return; }
  const moving = box.querySelector('.tick[data-id]') && getComputedStyle(box.firstChild).animationName !== 'none';
  if (moving) tickerNext = html; else tickerPut(html);
}
// refresh()가 화면을 그린 뒤 불립니다.
function liveMount() { if (page === 'tv') { tvPaint(); tvClock(); tickerUpdate(); } }
window.addEventListener('mulbit:weather', () => { const e = document.getElementById('tvSky'); if (e) e.innerHTML = tvWeather(); });
window.addEventListener('resize', () => { if (document.getElementById('tvMap')) tvPaint(); });
