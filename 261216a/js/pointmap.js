// The point map: every fishing point with its name, pinch / wheel / button zoom, and the chosen point's details under the map.
// Shares state with game.html (S, page, arg, region, qPlace, point data, btn, tabs, caption ...).
const TYPE_COLOR = { '갯바위': '#e0a15e', '항구': '#5cb0ff', '방파제': '#e4ebf2', '백사장': '#ffe07a', '선상': '#d4a8ff', '강': '#5fe6d2', '호수': '#5fe6d2' };
const MAP_KX = Math.cos(36 * Math.PI / 180), MAP_REGIONS = { A: '전체', I: '민물', W: '서해', S: '남해', E: '동해', J: '제주' };
const CITIES = [['서울', 126.98, 37.57], ['인천', 126.68, 37.43], ['강릉', 128.87, 37.74], ['대전', 127.38, 36.33], ['대구', 128.6, 35.87], ['광주', 126.85, 35.16], ['부산', 129.06, 35.16], ['포항', 129.33, 36.02], ['목포', 126.41, 34.82], ['여수', 127.68, 34.77], ['제주', 126.54, 33.44], ['춘천', 127.73, 37.87], ['군산', 126.72, 35.95], ['울산', 129.3, 35.55]];
const RIVERS = [[126.45, 37.5, 126.9, 37.53, 127.3, 37.52, 127.63, 37.3, 128.05, 37, 128.64, 37.25], [127.31, 37.52, 127.45, 37.72, 127.73, 37.88, 127.85, 37.95, 127.82, 38.12], [126.7, 36.01, 127.12, 36.46, 127.5, 36.47, 127.73, 36.21], [128.94, 35.09, 128.45, 35.49, 128.4, 36.11, 128.81, 36.6], [126.45, 34.78, 126.72, 35.02, 126.85, 35.2], [127.77, 34.98, 127.49, 35.19, 127.2, 35.5]];
const view = { x: 128, y: 35.8, k: 0, w: 1, h: 1 }; // centre in degrees, k = CSS pixels per degree of latitude
let mapShapes = null, mapLabels = [], mapFrame = 0, mapGenre = '';
let mapMore = false; // 입질 비중을 모두 펼쳤는지
let mapOnly = ''; // 장비 화면에서 온 경우: 이 낚시법(U, D, Wr ...)이 가능한 포인트만 보여줌
const onlyCache = {};
const mapFits = p => !mapOnly || (onlyCache[mapOnly] ??= new Set(DB.points.filter(q => genreHere(mapOnly, q)).map(q => q.id))).has(p.id);

const mapXY = (lon, lat) => [view.w / 2 + (lon - view.x) * MAP_KX * view.k, view.h / 2 - (lat - view.y) * view.k];
const mapPoints = () => DB.points.filter(p => mapFits(p) && (region === 'A' || qPlace.trim() || p.sea === region) && [p.n, p.reg, p.ty, ...Object.keys(p.boost)].join(' ').includes(qPlace.trim()));

function mapLimits() {
  const fit = Math.min(view.w / (7.7 * MAP_KX), view.h / 5.9);
  view.k = clamp(view.k, fit * .9, 1500); view.x = clamp(view.x, 124.3, 132.2); view.y = clamp(view.y, 32.8, 38.8);
}
function mapFit(list) {
  if (!list.length) return mapDraw();
  const xs = list.map(p => p.lon), ys = list.map(p => p.lat), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  view.x = (x0 + x1) / 2; view.y = (y0 + y1) / 2;
  view.k = Math.min(520, (view.w - 70) / Math.max(.02, (x1 - x0) * MAP_KX), (view.h - 64) / Math.max(.02, y1 - y0)); mapLimits(); mapDraw();
}
function mapZoom(f, px = view.w / 2, py = view.h / 2) {
  const lon = view.x + (px - view.w / 2) / (MAP_KX * view.k), lat = view.y - (py - view.h / 2) / view.k;
  view.k *= f; mapLimits(); view.x = lon - (px - view.w / 2) / (MAP_KX * view.k); view.y = lat + (py - view.h / 2) / view.k; mapLimits(); mapDraw();
}
function mapDraw() { if (!mapFrame) mapFrame = requestAnimationFrame(() => { mapFrame = 0; mapPaint(); }); }

function mapGeometry(a) {
  const ring = l => { const p = new Path2D(); for (const r of l) { for (let i = 0; i < r.length; i += 2) p.lineTo(r[i] / 1000 * MAP_KX, -r[i + 1] / 1000); p.closePath(); } return p; };
  const rings = l => { const p = new Path2D(); for (const r of l) p.addPath(ring([r])); return p; };
  const kr = rings(KOREA_MAP.kr), river = new Path2D();
  for (const r of RIVERS) { const q = new Path2D(); for (let i = 0; i < r.length; i += 2) q.lineTo(r[i] * MAP_KX, -r[i + 1]); river.addPath(q); }
  // Islets too small for the coastline data still get land under their point.
  a.save(); a.setTransform(1, 0, 0, 1, 0, 0);
  const islets = DB.points.filter(p => p.sea !== 'I' && p.ty !== '선상' && !a.isPointInPath(kr, p.lon * MAP_KX, -p.lat));
  a.restore();
  return { kr, etc: rings(KOREA_MAP.etc), river, islets };
}

function mapPaint() {
  const c = $('coasts'); if (!c) return;
  const box = c.getBoundingClientRect(), r = Math.min(3, devicePixelRatio || 1), w = view.w = Math.max(1, box.width), h = view.h = Math.max(1, box.height);
  if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const a = c.getContext('2d'); a.setTransform(r, 0, 0, r, 0, 0); mapShapes ??= mapGeometry(a);
  const g = a.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2f78b4'); g.addColorStop(1, '#3fa9c4'); a.fillStyle = g; a.fillRect(0, 0, w, h);
  const s = mapShapes, k = view.k, unit = 1 / k;
  a.save(); a.translate(w / 2 - view.x * MAP_KX * k, h / 2 + view.y * k); a.scale(k, k); a.lineJoin = 'round'; a.lineCap = 'round';
  a.strokeStyle = '#8fdcf055'; a.lineWidth = 9 * unit; a.stroke(s.kr);
  a.fillStyle = '#7d93a0'; a.fill(s.etc); a.strokeStyle = '#a7b8c0'; a.lineWidth = unit; a.stroke(s.etc);
  a.fillStyle = '#8cc26b'; a.fill(s.kr); a.strokeStyle = '#f8e7ae'; a.lineWidth = 1.6 * unit; a.stroke(s.kr);
  a.save(); a.clip(s.kr); a.strokeStyle = '#4fa8d8'; a.lineWidth = clamp(k / 60, 1.6, 5) * unit; a.stroke(s.river); a.restore();
  for (const p of s.islets) { a.beginPath(); a.ellipse(p.lon * MAP_KX, -p.lat, Math.max(.016, 6.5 * unit), Math.max(.012, 5 * unit), (hash(p.id) % 30) / 10, 0, 7); a.fillStyle = '#8cc26b'; a.fill(); a.stroke(); }
  a.restore();

  const used = [[w - 72, h - 148, 72, 148]],  hits = (x, y, q, t) => used.some(b => x < b[0] + b[2] && x + q > b[0] && y < b[1] + b[3] && y + t > b[1]);
  const text = (t, x, y, col, halo, size, bold = 800) => { a.font = bold + ' ' + size + 'px system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif'; a.lineWidth = 3.4; a.strokeStyle = halo; a.strokeText(t, x, y); a.fillStyle = col; a.fillText(t, x, y); };
  a.textBaseline = 'middle'; a.lineJoin = 'round';
  const list = mapPoints(); if (!list.length) { a.textAlign = 'center'; text('검색어와 맞는 포인트가 없어요', w / 2, h / 2, '#fff', '#14284aee', 14); a.textAlign = 'left'; }
  const on = list.map(p => ({ p, xy: mapXY(p.lon, p.lat) })).filter(({ xy: [x, y] }) => x > -20 && y > -20 && x < w + 20 && y < h + 20);
  const rank = p => p.id === arg ? 0 : p.id === S.pt ? 1 : p.ty === '선상' ? 4 : p.ty === '갯바위' ? 3 : 2;
  on.sort((p, q) => rank(p.p) - rank(q.p) || hash(p.p.id) - hash(q.p.id));
  const dot = clamp(3.4 + k / 160, 3.8, 7);
  for (const { xy: [x, y] } of on) used.push([x - dot, y - dot, dot * 2, dot * 2]);
  for (const { p, xy: [x, y] } of on.slice().reverse()) {
    const sel = p.id === arg, now = p.id === S.pt;
    if (sel) { a.beginPath(); a.arc(x, y, dot + 6, 0, 7); a.fillStyle = '#ffffff55'; a.fill(); a.strokeStyle = '#fff'; a.lineWidth = 2; a.stroke(); }
    a.beginPath(); a.arc(x, y, dot + (sel || now ? 2 : 0), 0, 7); a.fillStyle = now ? '#ff5a48' : TYPE_COLOR[p.ty]; a.fill(); a.strokeStyle = '#1b2b49'; a.lineWidth = 1.7; a.stroke();
  }
  // Names: as many as fit without covering each other; zooming in reveals the rest.
  mapLabels = []; const size = k > 260 ? 13 : 12, full = k > 330;
  for (const { p, xy: [x, y] } of on) {
    const main = p.id === arg || p.id === S.pt, name = full || main ? p.n : p.n.replace(/ (선상|갯바위|백사장|방파제|선착장)$/, '').replace(/^.*·/, ''), z = main ? size + 1 : size;
    a.font = '800 ' + z + 'px system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    const q = a.measureText(name).width + 4, t = z + 4, o = dot + (main ? 6 : 3);
    const spots = [[x + o, y - t / 2], [x - o - q, y - t / 2], [x - q / 2, y - o - t], [x - q / 2, y + o]];
    const free = spots.find(([X, Y]) => X > 2 && Y > 2 && X + q < w - 2 && Y + t < h - 2 && !hits(X, Y, q, t)) || (main ? spots[x > w * .6 ? 1 : 0] : null);
    if (!free) continue;
    used.push([...free, q, t]); mapLabels.push([p.id, ...free, q, t]);
    text(name, free[0] + 2, free[1] + t / 2 + .5, p.id === S.pt ? '#ffd9d2' : p.id === arg ? '#fff3b8' : '#ffffff', '#14284aee', z);
  }
  a.textAlign = 'center';
  for (const [n, lon, lat] of k > 420 ? [] : CITIES) { const [x, y] = mapXY(lon, lat); a.font = '600 11px sans-serif'; const q = a.measureText(n).width + 4; if (hits(x - q / 2, y - 8, q, 16)) continue; used.push([x - q / 2, y - 8, q, 16]); a.fillStyle = '#23502ecc'; a.fillText(n, x, y); }
  if (k < 200) for (const [n, lon, lat] of [['서 해', 125.1, 36.7], ['동 해', 130.3, 38], ['남 해', 129.2, 33.9]]) { const [x, y] = mapXY(lon, lat); a.font = '800 16px sans-serif'; if (hits(x - 24, y - 9, 48, 18)) continue; a.fillStyle = '#d6f3ff99'; a.fillText(n, x, y); }
  a.textAlign = 'left';
}

function mapPick(x, y) {
  let best = null, bd = 26;
  for (const p of mapPoints()) { const [X, Y] = mapXY(p.lon, p.lat), d = Math.hypot(X - x, Y - y); if (d < bd) { bd = d; best = p.id; } }
  if (bd > 9) { const l = mapLabels.find(([, X, Y, w, h]) => x >= X - 2 && y >= Y - 2 && x <= X + w + 2 && y <= Y + h + 2); if (l) best = l[0]; }
  if (best) mapSelect(best);
}
function mapSelect(id) { arg = id; mapGenre = ''; mapMore = false; mapInfo(); mapDraw(); }
function mapInfo() { const e = $('pointInfo'); if (e) e.innerHTML = pointInfo(byPt.get(arg)); }

function mapMount(focus) {
  const c = $('coasts'); if (!c) return;
  const box = c.getBoundingClientRect(); view.w = box.width; view.h = box.height;
  if (focus === 'point') { const p = byPt.get(arg); view.x = p.lon; view.y = p.lat; view.k = 300; mapLimits(); }
  else if (focus || !view.k) mapFit(region === 'A' && !qPlace && !mapOnly ? DB.points : mapPoints());
  const at = new Map(); let moved = 0, gap = 0;
  const pos = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.x, e.clientY - b.y]; };
  const pinch = () => { const [p, q] = [...at.values()]; return [Math.hypot(p[0] - q[0], p[1] - q[1]), (p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
  c.onpointerdown = e => { try { c.setPointerCapture(e.pointerId); } catch {} at.set(e.pointerId, pos(e)); if (at.size === 1) moved = 0; else { moved = 99; if (at.size === 2) gap = pinch(); } };
  c.onpointermove = e => {
    if (!at.has(e.pointerId)) return;
    const old = at.get(e.pointerId), now = pos(e); at.set(e.pointerId, now);
    if (at.size === 1) { const dx = now[0] - old[0], dy = now[1] - old[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 7) { view.x -= dx / (MAP_KX * view.k); view.y += dy / view.k; mapLimits(); mapDraw(); } }
    else if (at.size === 2) { const g = pinch(); view.x -= (g[1] - gap[1]) / (MAP_KX * view.k); view.y += (g[2] - gap[2]) / view.k; mapZoom(g[0] / Math.max(1, gap[0]), g[1], g[2]); gap = g; }
  };
  const up = e => { if (!at.has(e.pointerId)) return; const p = at.get(e.pointerId); at.delete(e.pointerId); if (at.size === 2) gap = pinch(); if (e.type === 'pointerup' && !at.size && moved <= 7) mapPick(...p); };
  c.onpointerup = up; c.onpointercancel = up;
  c.onwheel = e => { e.preventDefault(); mapZoom(Math.exp(-clamp(e.deltaY, -120, 120) * .0028), ...pos(e)); };
  mapPaint();
}

function placesView() {
  const legend = ['갯바위', '항구', '방파제', '백사장', '선상'].map(t => '<span><i style="background:' + TYPE_COLOR[t] + '"></i>' + t + '</span>').join('') + '<span><i style="background:' + TYPE_COLOR['강'] + '"></i>민물</span><span><i style="background:#ff5a48"></i>현재 위치</span>';
  return (mapOnly ? '<div class="kPeek"><p><b>' + kGenreName(mapOnly) + '</b> 가능한 포인트 ' + DB.points.filter(mapFits).length + '곳만 보는 중</p>' + btn('전체 보기', 'mapAll') + '</div>' : '') + tabs(MAP_REGIONS, 'region', region) + searchHtml('지명이나 대표 어종으로 찾기') +
    '<div class="mapBox"><canvas id="coasts" aria-label="국내 포인트 지도"></canvas><div class="mapBtns">' +
    ['me:내 위치:현재 위치로', 'in:+:확대', 'out:−:축소'].map(v => { const [k, t, l] = v.split(':'); return '<button data-act="mapZoom" data-val="' + k + '" aria-label="' + l + '">' + t + '</button>'; }).join('') +
    '</div></div><div class="mapLegend">' + legend + '</div><div id="pointInfo">' + pointInfo(byPt.get(arg)) + '</div>';
}

// 고른 낚시터의 상세. 장르 버튼은 미리보기만 하고, 이동·예약·변경 버튼을 눌러야 실제로 바뀝니다.
function pointInfo(p) {
  const keys = genresAt(p), here = p.id === S.pt, boat = p.ty === '선상', v = S.voyage, ss = DB.fish.filter(f => keys.some(k => eligible(p, f, k[0])));
  if (!keys.some(k => k[0] === mapGenre)) mapGenre = (keys.find(k => k === mapOnly) || keys.find(k => k[0] === S.genre) || setKey(methods(p)[0], water(p)))[0];
  const key = setKey(mapGenre, water(p)), facts = [skyLabel(p), '수온 ' + temperature(p) + '°C', weatherText(p), '누적 ' + (Number(S.points[p.id]) || 0) + '마리'].filter(Boolean).join(' · ');
  let go = '', act = '';
  if (here) act = key === nowKey() ? '' : btn(josa(genreFull(key), '으로', '로') + ' 변경', 'move', mapGenre, 'goldBtn wide');
  else if (aboard()) act = '<p class="note">' + (v.pt === p.id ? '지금 이 배를 타고 있어요.' : byPt.get(v.pt).n + ' 배를 타고 있어요.') + ' ' + hm(v.dep + TRIP) + '에 돌아온 뒤 이동할 수 있어요.</p>';
  else if (boat && v && v.pt === p.id) act = '<p class="note">' + hm(v.dep) + ' 출항을 예약했어요 (' + DB.gen[v.genre] + '). 출항 ' + minsLeft(v.dep) + '분 전이에요.</p>' + btn('예약 취소', 'unreserve', '', 'btn wide');
  else if (boat) act = btn(hm(nextDeparture()) + ' 출항 예약하기', 'reserve', mapGenre, 'goldBtn wide') + '<p class="note">배는 매시 정각과 30분에 출항해요. 1시간 동안 배에서 낚시하고, 돌아오면 가장 가까운 육지 포인트에 내려요.' + (v ? ' 지금 예약한 ' + byPt.get(v.pt).n + ' 대신 이 배로 바꿔요.' : '') + '</p>';
  else go = '<button class="goldBtn" id="moveBtn" data-act="move" data-val="' + mapGenre + '"' + (moveWait() > 0 ? ' disabled' : '') + '>' + moveText() + '</button>';
  return '<div class="flex pointHead"><h3><i style="background:' + (here ? '#ff5a48' : TYPE_COLOR[p.ty]) + '"></i>' + p.n + '<small>' + (here ? '현재 위치 · ' : '') + p.reg + ' · ' + p.ty + '</small></h3>' + go + '</div>' + (go ? '<p class="note" id="moveNote"' + (moveWait() > 0 ? '' : ' hidden') + '>포인트를 옮긴 뒤에는 잠시 기다려야 다시 옮길 수 있어요.</p>' : '') + '<p class="note">' + facts + '</p>' +
    label('가능한 낚시 장르') + genreButtons(keys, 'pickG', key, p) + act + mapOddsView(p, key) +
    label('이곳에서 만나는 물고기 ' + ss.length + '종') + fishGrid(ss.sort((a, b) => (p.boost[b.name] || 1) - (p.boost[a.name] || 1)), p);
}
// 고른 장르의 입질 비중과 채비. 확률은 이동했을 때와 같은 odds()로, 그 장르에 걸어 둔 미끼 기준입니다.
const MAP_ODDS = 6;
function mapOddsView(p, key) {
  const x = genreKit(key), lack = genreLack(key), o = odds(p, key[0], x.bait), best = bestBait(p, key), kit = kitStats(x.rod, x.reel, x.line, key[0], multFor(key, p));
  const bait = (t, a, more = '') => '<div class="mapBait"><small>' + t + '</small>' + kImg('bait', a) + '<b>' + a.n + '<small class="' + (kStock(a) ? '' : 'kDown') + '">' + (kStock(a) ? '보유 ' + fmt(kStock(a)) + '개' : '없음') + '</small></b>' + more + '</div>', buy = a => btn('구매', 'mapBuy', key + ':' + a.id);
  return label('현재 선택한 낚시법의 입질 비중') + '<p class="note">' + genreFull(key) + ' · 미끼 ' + x.bait.n + ' · ' + month() + '월 ' + slots[slot()] + ' · ' + temperature(p) + '°C</p>' + chanceNote+
    (o.length ? '<div id="mapOdds">' + oddsBars(o, mapMore ? o.length : MAP_ODDS) + '</div>' + (o.length > MAP_ODDS ? btn(mapMore ? '적게 보기 ▴' : '전체 ' + o.length + '종 보기 ▾', 'mapOdds', '', 'btn wide') : '') : empty('지금 이 조건에서 입질할 어종이 없어요.', 'fish')) +
    (lack.length ? '<div class="kPeek gLack"><p><b>' + lack.map(k => KIND_NAME[k]).join(', ') + ' 부족</b><small>이 장르에 쓸 장비가 없어요.</small></p>' + btn('상점에서 장비 보기', 'mapShop', key + ':' + lack[0], 'goldBtn') + '</div>' : '') +
    '<div class="mapBaits">' + bait('지금 미끼', x.bait, x.n < LOW_BAIT ? buy(x.bait) : '') + (best && best.a.id !== x.bait.id && best.share > 0 ? bait('추천 미끼', best.a, kStock(best.a) < LOW_BAIT ? buy(best.a) : '') : '') + '</div>' +
    '<p class="note">' + (best && best.share > 0 ? '추천 미끼는 지금 대상어 입질 비중이 가장 높은 미끼예요 (' + best.share.toFixed(1) + '%). ' : '') + '채비 ' + [x.rod, x.reel, x.line].filter(Boolean).map(a => a.n).join(' · ') + ', 권장 제압 중량 ' + kit.kg + ' kg, 평균 입질 대기 ' + sec1(kit.avg) + '초</p>';
}
const moveText = () => moveWait() > 0 ? waitText() + ' 뒤' : '이동';
setInterval(() => { const b = $('moveBtn'); if (b && page === 'places') { b.textContent = moveText(); b.disabled = moveWait() > 0; $('moveNote').hidden = !b.disabled; } }, 500);
