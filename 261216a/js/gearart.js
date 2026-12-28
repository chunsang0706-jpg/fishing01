// 장비 그림: 낚싯대·릴·낚싯줄·미끼·쿨러를 종류+ID에 따라 항상 같은 모양의 SVG로 그립니다.
// - gearArt(종류, id)          목록·슬롯·비교창용 정사각형 그림 (긴 낚싯대는 손잡이와 릴시트를 확대)
// - gearArt(종류, id, 'full')  낚싯대 전장 그림 (가로로 긴 그림)
// 그림에는 등급, 가격, 수량을 넣지 않습니다. 그런 정보는 화면(gearui.js)이 그립니다.
(function () {
  const INK = '#0d1730', GOLD = '#ffd36c', STEEL = '#c9d6e2', LIGHT = '#f4f8fb', CORK = '#d9a66a';
  const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const mix = (a, b, v) => { const x = rgb(a), y = rgb(b); return '#' + x.map((k, i) => Math.round(k * (1 - v) + y[i] * v).toString(16).padStart(2, '0')).join(''); };
  const lite = (c, v = .4) => mix(c, '#ffffff', v), dark = (c, v = .35) => mix(c, '#0a1024', v);

  // ---- 작은 그리기 도구 (SVG 문자열) ----
  let defs = [];
  const r1 = n => +n.toFixed(1);
  // 좌상단 광원의 입체 음영. dir: v 위에서 아래, h 왼쪽에서 오른쪽, d 대각선
  function shade(c, dir = 'd', a = .5, b = .4) {
    const id = 'g' + defs.length, [x, y] = { v: [0, 1], h: [1, 0], d: [1, 1] }[dir];
    defs.push('<linearGradient id="' + id + '" x2="' + x + '" y2="' + y + '"><stop stop-color="' + lite(c, a) + '"/><stop offset=".42" stop-color="' + c + '"/><stop offset="1" stop-color="' + dark(c, b) + '"/></linearGradient>');
    return 'url(#' + id + ')';
  }
  const paint = (f, s, w) => ' fill="' + (f || 'none') + '"' + (s ? ' stroke="' + s + '" stroke-width="' + w + '"' : '');
  const path = (d, f, s = INK, w = 2.4) => '<path d="' + d + '"' + paint(f, s, w) + '/>';
  const line = (d, s = INK, w = 2.4) => path(d, null, s, w);
  const cord = (d, c, w, o = 2.6) => line(d, INK, w + o) + line(d, c, w);
  const circ = (x, y, r, f, s = INK, w = 2.4) => '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r1(r) + '"' + paint(f, s, w) + '/>';
  const oval = (x, y, rx, ry, f, s = INK, w = 2.4, rot = 0) => '<ellipse cx="' + r1(x) + '" cy="' + r1(y) + '" rx="' + r1(rx) + '" ry="' + r1(ry) + '"' + paint(f, s, w) + (rot ? ' transform="rotate(' + rot + ' ' + r1(x) + ' ' + r1(y) + ')"' : '') + '/>';
  const rect = (x, y, w, h, r, f, s = INK, t = 2.4) => '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + r1(h) + '" rx="' + r + '"' + paint(f, s, t) + '/>';
  const group = (t, s) => '<g transform="' + t + '">' + s + '</g>';
  const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const polar = (x, y, r, a) => [x + r * Math.cos(a), y + r * Math.sin(a)];
  const ngon = (x, y, r, n, turn = 0, r2 = r) => 'M' + times(r2 === r ? n : n * 2, i => polar(x, y, i % 2 && r2 !== r ? r2 : r, turn + i * 2 * Math.PI / (r2 === r ? n : n * 2)).map(r1).join(' ') + 'L').slice(0, -1) + 'Z';

  // ---- 낚싯대 ----
  // [몸체, 포인트, 손잡이] 색. 이름에서 떠오르는 색을 쓰되 구분은 손잡이·릴시트·가이드 모양으로 합니다.
  const RODS = {
    1000: ['#7d8f9d', '#5fd0e0', CORK], 1001: ['#2f8f55', '#b9ef7c', '#3a4a45'], 1002: ['#2a3040', '#ff5757', '#434b5e'], 1003: ['#4b4f73', '#b58cff', '#31354c'], 1004: ['#e8edf5', '#59e6ff', '#5b6b8a'],
    1010: ['#7fb069', '#e8f2b8', '#b98a55'], 1011: ['#2f7f8f', '#ffd36c', '#8a5a3c'], 1012: ['#33406e', '#ffe9a0', '#5d6fa5'], 1013: ['#b8c7d6', '#ff7b54', '#5a4a6a'], 1014: ['#a02c3a', '#ffd34d', '#2c2338'],
    1020: ['#3e7fc4', '#d8f3ff', '#4a5568'], 1021: ['#6fc5c0', '#ffffff', '#2f5f73'], 1022: ['#1f4e79', '#ffb759', '#39465c'], 1023: ['#b8324a', '#ffd9c9', '#3a2632'], 1024: ['#1b8a8f', '#ffd34d', '#123c4f'],
    1030: ['#d1aa6c', '#7a4a24', '#4d4036'], 1031: ['#58b7d8', '#ffe08a', '#33475a'], 1032: ['#d9632f', '#f7f1e3', '#2e333f'], 1033: ['#5b6b86', '#8de4ff', '#222a3a'], 1034: ['#f08a5d', '#ffe27a', '#4a2348'],
    1040: ['#8ea3b0', '#ffffff', CORK], 1041: ['#2b62c9', '#9fe0ff', '#27324a'], 1042: ['#28b0a5', '#eafff9', '#2f3f52'], 1043: ['#d7dfe8', '#ff5757', '#262d3d'], 1044: ['#5a3fb0', '#7dfcf0', '#1f2140'],
    1050: ['#cf5a4a', '#ffffff', '#4a4f5c'], 1051: ['#30507e', '#76e3d8', '#3c4354'], 1052: ['#2c8f88', '#ffcf5a', '#24333f'], 1053: ['#383d4e', '#ff8a3d', '#1f2430'], 1054: ['#4b2f7d', '#6ff0ff', '#191a30'],
    1060: ['#d8504e', '#ffe3c2', CORK], 1061: ['#e58aa2', '#fff2f5', '#5a3b46'], 1062: ['#b3202f', '#ff9f43', '#2b2430'], 1063: ['#9d1747', '#ffc2d9', '#3a1f30'], 1064: ['#e23c25', '#ffd34d', '#2a1420'],
    1070: ['#9a7bb5', '#ffffff', CORK], 1071: ['#3f3a63', '#ff8ec7', '#2b2b3d'], 1072: ['#e9e4c8', '#6b7bd6', '#4c5478'], 1073: ['#58c7b6', '#ffb3f0', '#4a3f66'], 1074: ['#25203a', '#ffb347', '#14121f'],
    1080: ['#6c7a89', '#ffcf5a', '#363d49'], 1081: ['#1f6f8b', '#ffffff', '#27303c'], 1082: ['#a7b1bd', '#e2553d', '#20242e'], 1083: ['#3d2c63', '#7dfca5', '#1c1a2e'], 1084: ['#0f5c5c', '#ffd34d', '#101b2a']
  };
  // 장르별 뼈대 (손잡이 끝 0 → 초릿대 150). rear/fore: 손잡이 구간, seat: 릴시트, hw: 손잡이 두께, gr: 가이드 크기
  const ROD_SHAPES = {
    U: { rear: [5, 44], seat: [46, 74], fore: [74, 85], hw: 6, blank: 3.4, guides: [100, 124, 141], gr: 4 },
    F: { rear: [5, 40], seat: [44, 66], fore: [66, 78], hw: 5.2, blank: 4.4, guides: [92, 110, 126, 141], gr: 4.4, tele: true },
    W: { rear: [5, 60], seat: [62, 84], hw: 5.6, blank: 4.4, guides: [104, 128], gr: 10 },
    L: { rear: [5, 48], seat: [50, 76], fore: [76, 90], hw: 6.8, blank: 3.8, guides: [106, 134], gr: 6.6, feet: 2 },
    B: { rear: [6, 40], seat: [42, 70], fore: [70, 98], hw: 7.6, blank: 5, guides: [111, 126, 140], gr: 4.6, feet: 2, trigger: true },
    T: { rear: [5, 42], seat: [44, 72], fore: [72, 79], hw: 5.8, blank: 2.6, guides: [90, 104, 118, 130, 141], gr: 3, trigger: true, tip: true },
    G: { rear: [5, 38], seat: [40, 64], fore: [64, 74], hw: 6, blank: 3, guides: [92, 116, 136], gr: 5.4, slant: true },
    J: { rear: [9, 38], seat: [40, 72], fore: [72, 108], hw: 9.4, blank: 5.6, guides: [116, 134], gr: 6.4, feet: 2, gimbal: true }
  };
  function grip(x0, x1, hw, col, kind, acc) {
    const w = x1 - x0; if (w < 3) return '';
    const base = c => rect(x0, -hw, w, hw * 2, Math.min(3.4, hw * .6), shade(c, 'v'));
    if (kind === 0) return base(CORK) + times(Math.floor(w / 6), i => circ(x0 + 4 + i * 6, (i % 2 ? 1 : -1) * hw * .4, .9, '#9a6a3a', null)) + times(Math.floor(w / 11), i => line('M' + r1(x0 + 9 + i * 11) + ' ' + -hw + 'V' + hw, '#a8763f', 1));
    if (kind === 1) return base(lite(col, .12)) + times(Math.floor(w / 5) - 1, i => line('M' + r1(x0 + 5 + i * 5) + ' ' + r1(-hw + 1.4) + 'V' + r1(hw - 1.4), dark(col, .5), 1.7));
    if (kind === 2) return base(col) + rect(x0, -hw - 1, 4, hw * 2 + 2, 1, shade(acc, 'v')) + rect(x1 - 4, -hw - 1, 4, hw * 2 + 2, 1, shade(acc, 'v')) + (w > 16 ? line('M' + (x0 + 8) + ' ' + r1(-hw * .35) + 'H' + (x1 - 8), lite(col, .5), 1.6) : '');
    if (kind === 3) return base(dark(col, .2)) + times(Math.floor((w - 1) / 8), i => path('M' + r1(x0 + 1 + i * 8) + ' 0l4 ' + r1(-hw * .82) + 'l4 ' + r1(hw * .82) + 'l-4 ' + r1(hw * .82) + 'z', i % 2 ? lite(col, .45) : acc, null));
    return base(col) + times(Math.floor((w - 2) / 7), i => line('M' + r1(x0 + 2 + i * 7) + ' ' + hw + 'l5 ' + -2 * hw, acc, 2)) + rect(x1 - 3, -hw - 1.6, 4, hw * 2 + 3.2, 1.4, shade(GOLD, 'v'));
  }
  function buttCap(t, hw, c, acc) {
    if (t === 0) return path('M6 ' + -hw + 'Q-3 ' + -hw + ' -3 0T6 ' + hw + 'Z', shade('#4a4f5c', 'v'));
    if (t === 1) return rect(-2, -hw - 1.6, 7, hw * 2 + 3.2, 1.2, shade(c, 'v'));
    if (t === 2) return circ(2, 0, hw + 1.4, shade(acc)) + circ(2, 0, 2.2, INK, null);
    if (t === 3) return path('M9 ' + -hw * .8 + 'L-3 ' + -(hw + 2.6) + 'Q2 0 -3 ' + (hw + 2.6) + 'L8 ' + hw * .8 + 'Z', shade(c, 'v')) + line('M1 -4V4', acc, 2);
    return path('M7 ' + -(hw + 1) + 'L1 ' + -(hw + 2.6) + 'L-4 0L1 ' + (hw + 2.6) + 'L7 ' + (hw + 1) + 'Z', shade(GOLD, 'v')) + path('M0 0l3-3.4 3 3.4-3 3.4z', acc, INK, 1.2);
  }
  function rodGuide(x, r, s, t, acc) {
    // 가이드는 대 아래쪽(릴 쪽)에 달립니다. 다리 수와 기울기, 링 모양이 계열과 등급에 따라 달라요.
    const y = s.blank + r + 1.6, lean = s.slant ? r * .8 : 0, ring = t >= 3 ? GOLD : t === 2 ? acc : STEEL;
    return line('M' + r1(x - (s.feet === 2 ? r + 3 : r)) + ' ' + r1(s.blank - 1) + 'L' + r1(x + lean) + ' ' + r1(y - r * .5), INK, 3) + (s.feet === 2 ? line('M' + r1(x + r + 3) + ' ' + r1(s.blank - 1) + 'L' + r1(x + lean) + ' ' + r1(y - r * .5), INK, 3) : '') +
      oval(x + lean, y, r * (t % 2 ? .62 : .78), r, 'none', INK, 4.4) + oval(x + lean, y, r * (t % 2 ? .62 : .78), r, 'none', ring, 2.1);
  }
  function rodSeat(s, t, c, acc) {
    const [a, b] = s.seat, h = s.hw + (s.gimbal ? .4 : 1.2), hood = shade(t === 4 ? GOLD : STEEL, 'v');
    let o = '';
    if (s.trigger) o += path('M' + (a + 12) + ' ' + (h - 1) + 'q1 9 8 10q4-1 1-5l-1-5z', shade(dark(c, .1), 'v'));
    if (t % 3 === 2) o += rect(a, -h * .6, b - a, h * 1.2, 2, shade(c, 'v')) + path('M' + a + ' ' + -h + 'h8l5 ' + h * .5 + 'h' + (b - a - 26) + 'l5 ' + -h * .5 + 'h8v' + h * 2 + 'h-8l-5 ' + -h * .5 + 'h' + -(b - a - 26) + 'l-5 ' + h * .5 + 'h-8z', shade(mix(c, '#30384a', .45), 'v'));
    else o += rect(a, -h, b - a, h * 2, t % 3 === 1 ? 5 : 2, shade(mix(c, '#30384a', .5), 'v')) + (t % 3 === 1 ? oval((a + b) / 2, -1, (b - a) * .2, h * .5, dark(c, .55), lite(c, .3), 1.4) : '');
    o += rect(a - 1, -h - 1.4, 5, h * 2 + 2.8, 1.4, hood) + rect(b - 6, -h - 1.4, 6, h * 2 + 2.8, 1.4, hood);
    if (s.gimbal || t >= 3) o += rect(b - 11, -h - 1.4, 3.4, h * 2 + 2.8, 1, hood);
    return o + line('M' + (a + 8) + ' ' + -h * .45 + 'H' + (b - 12), acc, 1.8);
  }
  function rodWinding(x, s, t, acc) {
    const b = s.blank + .5, band = (at, w, c) => rect(at, -b, w, b * 2, .6, c, INK, 1.2);
    if (t === 0) return band(x, 3, acc);
    if (t === 1) return band(x, 2.6, acc) + band(x + 5, 2.6, acc);
    if (t === 2) return band(x, 8, dark(acc, .15)) + line('M' + (x + 4) + ' ' + -b + 'V' + b, LIGHT, 1.4);
    if (t === 3) return band(x, 11, acc) + path('M' + (x + 1) + ' 0l4.5 ' + -b + ' 4.5 ' + b + '-4.5 ' + b + 'z', INK, null);
    return band(x, 12, acc) + line('M' + (x + 2) + ' ' + b + 'l3 ' + -2 * b + 'l3 ' + 2 * b + 'l3 ' + -2 * b, GOLD, 1.6);
  }
  // 민물 대낚시: 릴시트와 가이드가 없는 장대. 끝에 줄과 찌가 달려요.
  function poleRod(id, t, [c, acc, gr]) {
    const hw = 6.4, end = [58, 62, 54, 60, 64][t], cuts = [[86, 116], [82, 106, 128], [80, 112], [84, 104, 124], [82, 100, 118, 134]][t];
    let o = '', x = end - 2, w = 4.8;
    for (const cut of [...cuts, 148]) { o += rect(x, -w, cut - x + 3, w * 2, .8, shade(cuts.indexOf(cut) % 2 ? c : lite(c, .16), 'v')) + rect(cut - 3, -w - .6, 4, w * 2 + 1.2, .6, shade(acc, 'v'), INK, 1.4); x = cut; w -= t === 4 ? .6 : .8; }
    // 바탕대 무늬: 대나무 마디, 물결, 달, 구름, 비늘
    const mid = end + 12;
    o += [line('M' + mid + ' -4V4M' + (mid + 7) + ' -4V4', dark(c, .4), 2), line('M' + (mid - 6) + ' 1q3-4 6 0t6 0 6 0', acc, 2), circ(mid + 1, 0, 3.4, acc, null) + circ(mid + 2.6, -1, 2.8, c, null), path('M' + (mid - 6) + ' 3q0-5 5-5q3-3 6 0q6-1 6 5z', acc, null), times(4, i => line('M' + (mid - 8 + i * 5) + ' -4q5 4 0 8', acc, 1.8))][t];
    const g = [0, 4, 2, 3, 1][t];
    if (g === 0 || t === 0) o += grip(4, end, hw, gr, 1, acc) + times(3, i => rect(12 + i * 15, -hw - .8, 3, hw * 2 + 1.6, 1, shade(acc, 'v'), INK, 1.2));
    else if (t === 1) o += grip(4, end, hw, gr, 4, acc);
    else if (t === 2) o += grip(4, end - 20, hw, gr, 3, acc) + grip(end - 20, end, hw - 1, CORK, 0, acc);
    else if (t === 3) o += grip(4, 30, hw + .6, gr, 2, acc) + grip(30, end, hw - .8, gr, 3, acc);
    else o += path('M4 ' + -hw + 'Q20 ' + -(hw + 4) + ' 34 ' + -hw + 'T' + end + ' ' + -hw + 'V' + hw + 'Q48 ' + (hw + 3) + ' 34 ' + hw + 'T4 ' + hw + 'Z', shade(gr, 'v')) + times(8, i => path('M' + (7 + i * 7) + ' -5l3.4 5-3.4 5', null, GOLD, 1.8));
    o += buttCap(t, hw, c, acc);
    const float = [path('M110 60q5 4 5 11t-5 13q-5-5-5-13t5-11z', '#ffe9c2') + path('M105.4 69h9.2q-.4-5-4.6-9-4.200 4-4.600 9z', '#ff5757', null), oval(110, 72, 4.6, 12, '#ffd36c') + rect(106, 66, 8, 4, 0, '#2f7f8f', null), circ(110, 73, 7.4, '#fff4cf') + path('M103 71a7 7 0 0 1 14 0z', '#6b7bd6', null), rect(107, 58, 6, 26, 3, '#ff7b54') + rect(107, 66, 6, 4, 0, LIGHT, null) + rect(107, 74, 6, 4, 0, LIGHT, null), path('M110 56l6 16-6 14-6-14z', shade(GOLD)) + line('M105 72h10', '#a02c3a', 3)][t];
    return group('translate(18 110) rotate(-45) scale(.93 1.16)', o) + line('M116 13Q110 30 110 60', LIGHT, 1.6) + float + line('M110 54v6M110 84v8', '#ff5757', 2.4);
  }
  function rod(id) {
    const a = item('rod', id), t = a.tier || 0, col = RODS[id] || ['#7d8f9d', GOLD, '#434b5e'], g = a.fit[0];
    if (g === 'D') return poleRod(id, t, col);
    const s = ROD_SHAPES[g], [c, acc, gr] = col, seatStart = s.seat[0], [ra, rb] = s.rear;
    // 등급이 오를수록 일체형 → 분리형 손잡이로 바뀝니다.
    const split = t < 2 && g !== 'T' && g !== 'G' ? 0 : [12, 15, 20, 17, 23][t] * (rb - ra) / 40, front = ra + (rb - ra - split) * (t === 3 ? .34 : .46);
    let o = '';
    if (s.tele) o += rect(76, -5.6, 22, 11.2, 1, shade(c, 'v')) + rect(96, -4.8, 18, 9.6, 1, shade(lite(c, .14), 'v')) + rect(112, -4, 18, 8, 1, shade(c, 'v')) + rect(128, -3.2, 21, 6.4, 1, shade(lite(c, .14), 'v'));
    else o += path('M10 ' + -s.blank + 'L' + 96 + ' ' + -s.blank + 'L149 ' + -s.blank * .6 + 'V' + s.blank * .6 + 'L96 ' + s.blank + 'H10Z', shade(c, 'v'));
    if (s.tip) o += rect(136, -1.9, 13, 3.8, 1, acc, INK, 1.4);
    o += s.guides.slice(0, t === 0 && s.guides.length > 2 ? -1 : undefined).map((x, i) => t === 3 && i === 0 ? rodGuide(x, s.gr * 1.35, s, t, acc) : rodGuide(x, s.gr, s, t, acc)).join('');
    o += rodWinding((s.fore ? s.fore[1] : s.seat[1]) + 4, s, t, acc);
    if (split) o += grip(ra, front, s.hw + .6, gr, t, acc) + rodWinding(front + split * .3, s, Math.min(t, 1), acc) + grip(front + split, rb, s.hw, gr, t, acc);
    else o += grip(ra, rb, s.hw, gr, t, acc);
    if (s.fore) o += s.gimbal || g === 'B' ? grip(s.fore[0], s.fore[1], s.hw + (t % 2 ? 1 : 0), gr, t, acc) : path('M' + s.fore[0] + ' ' + -s.hw + 'L' + (s.fore[1] - 2) + ' ' + -(s.blank + 1) + 'q3 0 3 ' + (s.blank + 1) + 't-3 ' + (s.blank + 1) + 'L' + s.fore[0] + ' ' + s.hw + 'Z', shade(t === 0 ? CORK : gr, 'v'));
    o += rodSeat(s, t, c, acc);
    o += s.gimbal ? rect(-3, -s.hw + 1, 13, s.hw * 2 - 2, 2, shade(t >= 3 ? GOLD : STEEL, 'v')) + line('M-3 0H4M1 ' + (1 - s.hw) + 'V' + (s.hw - 1), INK, 2.6) + (t % 2 ? rect(6, -s.hw - 1.6, 4, s.hw * 2 + 3.2, 1, shade(acc, 'v')) : '') : buttCap(t, s.hw, c, acc);
    // 굵기 방향으로 조금 부풀려 작은 칸에서도 손잡이와 릴시트가 보이게 합니다.
    return group(s.gimbal ? 'translate(20 109) rotate(-45) scale(.88 1)' : 'translate(17 109) rotate(-45) scale(.9 ' + (g === 'B' ? 1.12 : g === 'W' ? 1.08 : 1.24) + ')', o);
  }
  // 전장 그림: 320×64. 실제 비율보다 두껍게 그려 실선 하나로 보이지 않게 합니다.
  function rodFull(id) {
    const a = item('rod', id), t = a.tier || 0, [c, acc, gr] = RODS[id] || ['#7d8f9d', GOLD, '#434b5e'], g = a.fit[0], s = ROD_SHAPES[g], long = { U: 262, G: 268, T: 240, B: 232, J: 218, L: 286, F: 300, W: 304, D: 304 }[g];
    let o = '';
    if (!s) o = path('M60 -4L' + long + ' -1.200V1.200L60 4Z', shade(c, 'v')) + times(4, i => rect(100 + i * 46, -3.6 + i * .5, 4, 7.200 - i, .6, acc, INK, 1.2)) + grip(4, 70, 5.4, gr, [1, 4, 3, 2, 4][t], acc) + buttCap(t, 5.4, c, acc) + line('M' + long + ' 0q6 10 2 24', LIGHT, 1.2) + oval(long + 2, 27, 2.400, 5, '#ff5757', INK, 1.4);
    else {
      const k = .62, n = s.guides.length + 3, x0 = (s.fore ? s.fore[1] : s.seat[1]) * k + 16;
      o = path('M10 -3.2L' + long + ' -1V1L10 3.2Z', shade(c, 'v')) + times(n, i => { const x = x0 + (long - 4 - x0) * (1 - (1 - i / (n - 1)) ** 1.35), r = Math.max(1.9, s.gr * (1 - i / n) * .95); return line('M' + r1(x - 2) + ' 2L' + r1(x) + ' ' + r1(3 + r), INK, 1.8) + circ(x, 3 + r, r, 'none', INK, 2.6) + circ(x, 3 + r, r, 'none', t >= 3 ? GOLD : STEEL, 1.2); });
      o += group('scale(' + k + ' .8)', rodWinding((s.fore ? s.fore[1] : s.seat[1]) + 4, s, t, acc) + grip(s.rear[0], s.rear[1], s.hw, gr, t, acc) + (s.fore ? grip(s.fore[0], s.fore[1], s.hw * .9, gr, t, acc) : '') + rodSeat(s, t, c, acc) + buttCap(t, s.hw, c, acc));
    }
    return group('translate(8 24)', o);
  }

  // ---- 릴 ----
  const REELS = {
    2000: ['#7f98a8', '#5fd0e0'], 2001: ['#3f7f4f', '#d2e86a'], 2002: ['#2b6fa8', '#ffffff'], 2003: ['#6a4fc0', '#7dfcd0'], 2004: ['#e6ebf2', '#ffb759'],
    2010: ['#c9a873', '#5a7f95'], 2011: ['#3a7d90', '#ffe08a'], 2012: ['#33415c', '#ff8a5c'], 2013: ['#4f5d73', '#8de4ff'], 2014: ['#23263a', '#ffd34d'],
    2020: ['#d6533f', '#ffe08a'], 2021: ['#2f8a4c', '#101d18'], 2022: ['#59616f', '#ff5757'], 2023: ['#b07c3f', '#fff0c9'], 2024: ['#eef1f7', '#4b6fff'],
    2030: ['#8794a1', '#d8504e'], 2031: ['#1f5a8c', '#ffffff'], 2032: ['#1b8f8a', '#ffd36c'], 2033: ['#2a2f45', '#5fe6ff'], 2034: ['#c79a35', '#1b5f78'],
    2040: ['#6a7078', '#e2553d'], 2041: ['#a32d2d', '#ffd9a0'], 2042: ['#46536b', '#ffb03a'], 2043: ['#3a2b57', '#8dfc9a'], 2044: ['#1c1f2b', '#ff6a3d'],
    2050: ['#dfe4ea', '#3a86ff'], 2051: ['#2d9c6b', '#e8ff7a'], 2052: ['#c4472f', '#ffe08a'], 2053: ['#2b2f3d', '#ffe13d'], 2054: ['#d8b04a', '#5a2fb0']
  };
  function knob(x, y, t, acc, big) {
    const k = big ? 1.35 : 1;
    if (t === 0) return rect(x - 9 * k, y - 4.5 * k, 18 * k, 9 * k, 4, shade('#59616f'));
    if (t === 1) return path('M' + r1(x - 6 * k) + ' ' + r1(y - 6 * k) + 'h' + 12 * k + 'l3 ' + 13 * k + 'h' + r1(-12 * k - 6) + 'z', shade(acc));
    if (t === 2) return circ(x, y, 7.4 * k, shade('#3a4152')) + circ(x, y, 3 * k, acc, null);
    if (t === 3) return oval(x, y, 6.4 * k, 10 * k, shade(acc), INK, 2.4, -20);
    return circ(x, y, 9 * k, shade(acc)) + circ(x, y, 9 * k, 'none', GOLD, 1.6) + circ(x - 2.5 * k, y - 3 * k, 2 * k, '#ffffffcc', null);
  }
  function spoolHoles(t, x, y, h, c) {
    if (t === 0) return '';
    if (t === 1) return times(3, i => circ(x, y - h * .5 + i * h * .5, 2.9, INK, null));
    if (t === 2) return times(3, i => rect(x - 4, y - h * .62 + i * h * .48, 8, 4.4, 2, INK, null));
    if (t === 3) return times(3, i => path('M' + (x - 4) + ' ' + r1(y - h * .6 + i * h * .48) + 'l8 2.600-8 2.800z', INK, null));
    return times(5, i => rect(x - 4.6, y - h * .72 + i * h * .32, 9, 2.8, 1.4, i % 2 ? c : INK, null));
  }
  function spinning(id, t, [c, acc], kind) {
    // 스피닝릴 옆모습. surf는 길고 큰 원뿔 스풀, big은 두꺼운 바디와 큰 손잡이.
    const surf = kind === 'surf', big = kind === 'big', sh = surf ? 27 : big ? 25 : 20, sx = surf ? 9 : 15, cy = 66, back = big ? 27 : 21, bx = big ? 84 : 82;
    let o = path('M' + (bx - 24) + ' 10h' + (big ? 48 : 42) + 'q4 0 4 3.500t-4 3.500h-14l-4 ' + (big ? 32 : 34) + 'h-14l2-' + (big ? 32 : 34) + 'h-12q-4 0-4-3.500t4-3.500z', shade(dark(c, .1)));
    // 바디
    o += [circ(bx, cy, back, shade(c)), path('M' + (bx - back) + ' ' + (cy - 18) + 'h' + (back + 6) + 'q18 4 18 20t-20 18h-' + (back + 4) + 'z', shade(c)), path('M' + (bx - back) + ' ' + (cy - 20) + 'l' + (back + 8) + ' 2 14 14-6 20-16 8h-' + back + 'z', shade(c)), path('M' + (bx - back) + ' ' + (cy - 20) + 'q34-4 40 14 2 20-16 28l-24 2z', shade(c)) + path('M' + (bx - 2) + ' ' + (cy + 8) + 'l14 -2-7 12z', INK, null), path('M' + (bx - back) + ' ' + (cy - 22) + 'l26 0 18 16-2 16-16 14-26 2z', shade(c)) + path('M' + (bx + 4) + ' ' + (cy - 14) + 'l12 11-2 10', null, GOLD, 2.4)][t];
    // 로터
    o += path('M40 ' + (cy - sh - 3) + 'h14q10 4 10 ' + (sh + 3) + 't-10 ' + (sh + 3) + 'h-14z', shade(mix(c, '#30384a', .35)));
    if (t >= 3) o += path('M50 ' + (cy - sh + 6) + 'q7 8 7 ' + (sh - 6) + 't-7 ' + (sh - 6) + 'z', INK, null) + (t === 4 ? line('M46 ' + cy + 'h16', GOLD, 2.6) : '');
    // 스풀: 줄이 감긴 앞부분과 치마
    const lineCol = [ '#e6f3c4', '#8fd2ff', '#ff9f6b', '#c9ffdf', '#ffd36c'][t], fx = surf ? 34 : 33;
    o += surf ? path('M' + sx + ' ' + (cy - sh * .62) + 'L' + fx + ' ' + (cy - sh * .84) + 'V' + (cy + sh * .84) + 'L' + sx + ' ' + (cy + sh * .62) + 'Z', shade(lineCol, 'v')) + times(5, i => line('M' + (sx + 4 + i * 5) + ' ' + r1(cy - sh * (.65 + i * .035)) + 'V' + r1(cy + sh * (.65 + i * .035)), dark(lineCol, .3), 1.2)) : rect(sx + 5, cy - sh * .78, fx - sx - 5, sh * 1.56, 2, shade(lineCol, 'v')) + times(3, i => line('M' + (sx + 9 + i * 4) + ' ' + r1(cy - sh * .74) + 'V' + r1(cy + sh * .74), dark(lineCol, .3), 1.2));
    o += rect(fx, cy - sh, big ? 14 : 12, sh * 2, 3, shade(t === 4 ? GOLD : acc, 'v')) + spoolHoles(t, fx + (big ? 7 : 6), cy, sh * 1.3, lite(acc));
    o += rect(sx, cy - sh * (surf ? .8 : .95), 5.4, sh * (surf ? 1.6 : 1.9), 2.4, shade(STEEL, 'v')) + rect(sx - 5, cy - 8 - t % 2 * 2, 6, 16 + t % 2 * 4, 2, shade(t % 2 ? acc : c, 'v'));
    // 베일
    o += cord('M52 ' + (cy - sh - 1) + 'Q' + (sx + 2) + ' ' + (cy - sh - (surf ? 12 : 16)) + ' ' + (sx + 10) + ' ' + (cy - 4), t === 4 ? GOLD : STEEL, 2.6, 2.8) + circ(53, cy - sh - 1, 4, shade(STEEL));
    // 핸들
    const hx = bx + 4, hy = cy + 2, arm = big ? 7 : 5.4;
    o += circ(hx, hy, big ? 10 : 8, shade(mix(c, '#ffffff', .25)));
    if (t === 2) o += cord('M' + (hx - 14) + ' ' + (hy + 22) + 'L' + (hx + 14) + ' ' + (hy - 20), STEEL, arm - 1) + knob(hx - 15, hy + 26, 2, acc, big) + knob(hx + 15, hy - 23, 2, acc, false);
    else if (t === 4) o += cord('M' + hx + ' ' + hy + 'q16 4 10 20q-2 8 6 14', GOLD, arm) + knob(hx + 15, hy + 37, 4, acc, big);
    else o += cord('M' + hx + ' ' + hy + 'L' + (hx + 14 - t * 2) + ' ' + (hy + 32), [STEEL, STEEL, 0, dark(c, .1)][t] || STEEL, arm) + knob(hx + 14 - t * 2, hy + 35, t, acc, big);
    return o + circ(hx, hy, 3.4, t >= 3 ? GOLD : INK, INK, 1.6);
  }
  function lowProfile(id, t, [c, acc]) {
    // 캐스팅 베이트릴: 위에서 본 낮은 바디, 가운데 스풀, 오른쪽 더블 핸들
    const y0 = 30, y1 = 96;
    let o = rect(30, 100, 46, 8, 3, shade('#59616f')) + rect(44, 92, 18, 12, 2, shade('#59616f'));
    o += path(['M22 40q0-10 10-10h44q8 0 8 10v46q0 12-12 12H36q-14 0-14-14z', 'M20 48q2-18 16-18h40q8 0 8 10v44q0 14-14 14H38q-20-4-18-26z', 'M18 40l12-10h46l8 8v50l-10 10H32l-14-12z', 'M24 32l12-6h34l14 8v52l-8 12H30l-10-14z', 'M16 46l16-18h42l10 10v46l-12 14H34l-18-18z'][t], shade(c));
    // 스풀 창과 줄
    o += rect(34, 46, 38, 32, 3, INK) + rect(38, 48, 30, 28, 2, shade(['#e6f3c4', '#c8ff9a', '#ff9f6b', '#fff0c9', '#9fb8ff'][t], 'v')) + times(4, i => line('M' + (44 + i * 6) + ' 49V75', '#0d173055', 1.4)) + (t >= 2 ? rect(34, 46, 6, 32, 1, shade(acc, 'v')) + rect(66, 46, 6, 32, 1, shade(acc, 'v')) : '');
    // 줄 고르개와 클러치
    o += rect(46 + t * 2, 33, 12, 8, 2, shade(t === 4 ? GOLD : STEEL)) + rect(34, 82, 38, 9, 4, shade(mix(c, '#30384a', .45)));
    o += [circ(27, 62, 3.4, acc), line('M24 52q8 10 0 20', acc, 3.4), path('M22 52l7 5-7 5zM22 66l7 5-7 5z', acc, INK, 1.4), times(3, i => circ(28, 50 + i * 11, 2.8, INK, null)), path(ngon(27, 62, 7, 4, 0, 3), GOLD, INK, 1.6)][t];
    // 스타드랙과 더블 핸들
    o += rect(82, 56, 12, 14, 2, shade(STEEL)) + path(ngon(96, 63, 13, [4, 5, 6, 5, 8][t], .3, 6.500), shade(acc));
    const reach = [26, 28, 31, 30, 33][t], tilt = [0, 4, -5, 6, -6][t];
    o += cord('M' + (104 + tilt) + ' ' + (63 - reach) + 'Q' + (t === 4 ? 98 : 104) + ' 63 ' + (104 - tilt) + ' ' + (63 + reach), t >= 3 ? dark(c, .1) : STEEL, 6);
    if (t === 3) o += circ(104 + 3, 50, 1.6, INK, null) + circ(104 - 3, 76, 1.6, INK, null);
    return o + circ(104, 63, 5, shade(t === 4 ? GOLD : STEEL)) + knob(104 + tilt, 63 - reach, t, acc) + knob(104 - tilt, 63 + reach, t, acc);
  }
  function drum(id, t, [c, acc]) {
    // 선상 베이트릴: 둥근 드럼과 가로축, 앞쪽의 파워 핸들
    const x = 54, y = 60;
    let o = path('M32 100h46l4 10H28z', shade('#59616f')) + rect(46, 90, 18, 13, 2, shade('#59616f'));
    o += circ(x + 13, y, 34, shade(dark(c, .25))) + rect(x, y - 34, 13, 68, 0, shade(['#e6f3c4', '#9fd8ff', '#ffe5a0', '#b0fff4', '#ffd9a0'][t], 'v')) + times(3, i => line('M' + (x + 3 + i * 4) + ' ' + (y - 33) + 'V' + (y + 33), '#0d173055', 1.3));
    if (t >= 1) o += rect(x - 4, y - 39, 22, 7, 3, shade(t === 4 ? GOLD : STEEL));
    o += circ(x, y, 34, shade(c)) + circ(x, y, [22, 25, 24, 26, 25][t], shade(mix(c, '#ffffff', .18)), INK, 2);
    o += [times(4, i => circ(...polar(x, y, 28, .8 + i * Math.PI / 2), 2.4, INK, null)), times(8, i => circ(...polar(x, y, 29.500, i * Math.PI / 4), 1.9, STEEL, INK, 1)), times(3, i => line('M' + polar(x, y, 12, i * 2.1).map(r1).join(' ') + 'L' + polar(x, y, 22, i * 2.1).map(r1).join(' '), acc, 5)), path('M' + (x - 12) + ' ' + (y - 16) + 'v10q0 6 12 6t12-6v-10M' + x + ' ' + (y - 20) + 'v38', null, acc, 4), times(12, i => line('M' + polar(x, y, 27.500, i * Math.PI / 6).map(r1).join(' ') + 'L' + polar(x, y, 31, i * Math.PI / 6).map(r1).join(' '), INK, 2.6)) + path('M' + (x - 16) + ' ' + (y + 4) + 'q8-10 16 0t16 0', null, acc, 4)][t];
    o += path(ngon(x + 2, y + 1, 13, [4, 5, 6, 3, 8][t], .4, 6), shade(acc));
    const [ax, ay] = [[36, 32], [42, 24], [44, 16], [38, 30], [44, 26]][t];
    if (t === 2) o += cord('M' + (x - 30) + ' ' + (y + 14) + 'L' + (x + ax) + ' ' + (y - 12), STEEL, 7) + knob(x - 31, y + 17, 2, acc) + knob(x + ax + 3, y - 13, 2, acc, true);
    else o += cord('M' + (x + 2) + ' ' + (y + 1) + (t === 4 ? 'q24-6 26 8t14 18' : 'L' + (x + ax) + ' ' + (y + ay)), t >= 3 ? GOLD : STEEL, 7) + knob(x + ax + 3, y + ay + 3, t, acc, true);
    return o + circ(x + 2, y + 1, 5, shade(STEEL));
  }
  function electric(id, t, [c, acc]) {
    // 전동릴: 네모난 모터 하우징과 액정 화면, 전원 케이블
    let o = cord('M30 96Q12 100 14 ' + (112 - t), '#3a4152', 5) + rect(8, 106 - t, 12, 11, 3, shade(acc)) + rect(42, 98, 44, 10, 3, shade('#59616f'));
    o += path(['M20 44q0-10 10-10h62q10 0 10 10v44q0 12-12 12H32q-12 0-12-12z', 'M18 52l14-18h58l14 14v40l-10 12H28l-10-12z', 'M20 40h16l6-8h44l6 8h12v46q0 14-14 14H34q-14 0-14-14z', 'M16 50l18-16h52l18 10v36l-18 20H36L16 84z', 'M18 46q6-14 22-14h44q18 0 20 16v36q0 16-18 16H38q-18 0-20-18z'][t], shade(c));
    // 액정
    const s = [[34, 40, 44, 26], [36, 40, 46, 22], [44, 38, 34, 28], [36, 40, 48, 26], [34, 38, 50, 28]][t];
    o += rect(...s, 4, '#1a2438') + rect(s[0] + 4, s[1] + 4, s[2] - 8, s[3] - 8, 2, ['#a9d8b0', '#d8ff9a', '#ffd9a0', '#ffe96b', '#c4b0ff'][t], INK, 1.4);
    const lx = s[0] + 9, ly = s[1] + s[3] / 2;
    o += [line('M' + lx + ' ' + ly + 'h22', INK, 4), line('M' + lx + ' ' + (ly + 4) + 'v-4m7 4v-7m7 7v-10m7 10v-5', INK, 3.400), circ(lx + 8, ly, 5, 'none', INK, 3), path('M' + (lx + 17) + ' ' + (ly - 9) + 'l-9 10h6l-3 8 10-11h-6z', INK, null), path('M' + (lx + 2) + ' ' + (ly + 5) + 'l0-10 6 5 7-7 7 7 6-5 0 10z', INK, null)][t];
    // 버튼과 방열판
    o += [circ(34, 82, 6, shade(acc)), circ(32, 80, 5, shade(acc)) + circ(46, 82, 5, shade('#e2553d')), times(5, i => rect(28 + i * 8, 72, 4, 20, 2, INK, null)), path('M28 72h26l-6 18H34z', shade(acc)) + line('M34 78h14', INK, 2.6), circ(38, 82, 9, shade(acc)) + circ(38, 82, 9, 'none', GOLD, 2)][t];
    // 스풀 쪽 줄과 핸들
    o += rect(60, 72, 24, 20, 3, INK) + rect(63, 74, 18, 16, 1, shade(acc, 'v'));
    const [kx, ky] = [[108, 104], [110, 38], [112, 100], [110, 104], [111, 34]][t];
    o += circ(98, 72, 9, shade(STEEL)) + cord('M98 72L' + (kx - 1) + ' ' + ky, t >= 3 ? GOLD : STEEL, 6.4) + knob(kx - 2, ky, t, acc) + circ(98, 72, 3.4, INK, null);
    if (t === 2 || t === 4) o += cord('M' + (s[0] + s[2] + 6) + ' 40v-14', STEEL, 5) + circ(s[0] + s[2] + 6, 24, 5, shade(acc));
    return o;
  }
  function reel(id) {
    const a = item('reel', id), t = a.tier || 0, col = REELS[id] || ['#7f98a8', GOLD];
    return ({ '범용 스피닝릴': () => spinning(id, t, col), '원투 스피닝릴': () => spinning(id, t, col, 'surf'), '빅게임 스피닝릴': () => spinning(id, t, col, 'big'), '캐스팅 베이트릴': () => lowProfile(id, t, col), '선상 베이트릴': () => drum(id, t, col), '전동릴': () => electric(id, t, col) }[a.kind] || (() => spinning(id, t, col)))();
  }

  // ---- 낚싯줄 ----
  // 같은 소재는 같은 보빈을 쓰고, 굵기(호수)는 감긴 양·줄 굵기·표식 수로 구분합니다. 호수 글자는 화면이 따로 보여줘요.
  const PE = { 4: ['#7ad7f0', 1], 5: ['#f08ab8', 2], 0: ['#7fd36b', 3], 6: ['#ffb04a', 4], 1: ['#4aa3ff', 5], 2: ['#ff6d5a', 6], 7: ['#b07cff', 7], 3: ['#ffe13d', 8], 8: ['#2fb9a4', 9], 9: ['#e9edf3', 10] };
  const CARBON = { 10: 1, 11: 2, 12: 3, 13: 4, 14: 5, 15: 6 }, NYLON = { 16: 1, 17: 2, 18: 3, 19: 4, 20: 5, 21: 6 };
  function peLine(col, n) {
    // PE 합사: 세운 원통 보빈, 여러 색 띠와 엮은 무늬
    const r = 20 + n * 1.7, bands = ['#ffffff', col, dark(col, .28), col], step = 7 + n * .35, top = 36, bot = 98;
    let o = oval(64, 102, 43, 13, shade('#3b4a66')) + rect(21, 96, 86, 6, 0, '#3b4a66', null) + oval(64, 96, 43, 13, shade('#55688a'));
    let b = ''; for (let y = top, i = 0; y < bot; y += step, i++) b += path('M' + r1(64 - r) + ' ' + r1(y) + 'Q64 ' + r1(y + 12) + ' ' + r1(64 + r) + ' ' + r1(y) + 'v' + step + 'Q64 ' + r1(y + 12 + step) + ' ' + r1(64 - r) + ' ' + r1(y + step) + 'z', bands[i % 4], '#0d173066', .8);
    b += times(7, i => line('M' + r1(64 - r + i * r / 3.500) + ' 30l' + r1(r * .5) + ' 80', '#0d173044', 1.6)) + times(7, i => line('M' + r1(64 + r - i * r / 3.500) + ' 30l' + r1(-r * .5) + ' 80', '#ffffff66', 1.4));
    o += '<clipPath id="pe"><path d="M' + r1(64 - r) + ' 34Q64 48 ' + r1(64 + r) + ' 34V94Q64 110 ' + r1(64 - r) + ' 94Z"/></clipPath><g clip-path="url(#pe)">' + rect(20, 30, 88, 80, 0, col, null) + b + '</g>' + line('M' + r1(64 - r) + ' 34V94Q64 110 ' + r1(64 + r) + ' 94V34', INK, 2.4);
    o += oval(64, 34, 43, 13, shade('#3b4a66')) + oval(64, 28, 43, 13, shade('#6d82a8'));
    // 윗면 표식: 호수 순서만큼의 눈금
    o += times(n, i => { const a = -Math.PI / 2 + i * 2 * Math.PI / 10; return oval(64 + 33 * Math.cos(a), 28 + 9 * Math.sin(a), 3.200, 2, col, INK, 1); });
    o += oval(64, 28, 14, 4.8, n % 2 ? INK : GOLD, INK, 1.8);
    return o + cord('M' + r1(64 + r - 2) + ' 78Q116 84 112 112', col, 1.6 + n * .34, 2);
  }
  function carbonLine(n) {
    // 카본: 앞에서 본 투명 테두리 원반
    const w = 4 + n * 2.4, tint = ['#bfe9ff', '#a9f0df', '#d6d0ff', '#ffd9ec', '#ffeab0', '#c9d6e2'][n - 1];
    let o = circ(64, 62, 50, '#dff4ff55') + circ(64, 62, 50, 'none', '#ffffffaa', 1.4) + circ(64, 62, 45, 'none', '#e8f8ff', 2.4);
    o += circ(64, 62, 24 + w / 2 + 1, 'none', INK, w + 4) + circ(64, 62, 24 + w / 2 + 1, 'none', tint, w) + times(Math.max(1, Math.floor(w / 4)), i => circ(64, 62, 27 + i * 4, 'none', '#ffffffcc', 1.2));
    o += circ(64, 62, 23, shade(['#2b6fa8', '#1f7a6d', '#5a4fb0', '#b04a7d', '#b07c2f', '#3a4152'][n - 1]));
    o += [circ(64, 62, 9, INK), rect(55, 53, 18, 18, 2, INK), path(ngon(64, 62, 11, 3, -Math.PI / 2), INK), path(ngon(64, 62, 11, 4, 0, 5), INK), path(ngon(64, 62, 11, 6), INK), path(ngon(64, 62, 12, 5, -Math.PI / 2, 5.500), INK)][n - 1];
    o += times(n, i => rect(...polar(62.200, 60.200, 41, -Math.PI / 2 + (i - (n - 1) / 2) * .3), 4.4, 4.4, 1, GOLD, INK, 1.2));
    return o + cord('M' + (88 + w * .6) + ' 78Q112 96 100 114', lite(tint, .5), 1.2 + n * .5, 2);
  }
  function nylonLine(n) {
    // 나일론: 가로로 누운 보빈, 단색 줄과 라벨 띠
    const c = ['#f3a13c', '#e2553d', '#4bb36a', '#3a86d8', '#9a62d0', '#3c4458'][n - 1], h = 19 + n * 2.6, cy = 62;
    let o = oval(98, cy, 13, 45, shade('#e6ecf2')) + rect(30, cy - h, 68, h * 2, 0, shade(c, 'v')) + times(13 - n, i => line('M' + r1(34 + i * (62 / (13 - n))) + ' ' + r1(cy - h) + 'q' + r1(4 + n * .5) + ' ' + h + ' 0 ' + 2 * h, dark(c, .28), 1 + n * .24));
    o += [rect(48, cy - h, 26, h * 2, 0, LIGHT) + line('M52 62h18', c, 5), rect(48, cy - h, 26, h * 2, 0, LIGHT) + line('M52 54h18M52 70h18', c, 5), rect(46, cy - h, 30, h * 2, 0, LIGHT) + path('M46 ' + (cy + 12) + 'l15-24 15 24z', c, null), rect(46, cy - h, 30, h * 2, 0, LIGHT) + circ(61, cy, 11, c, null) + circ(61, cy, 5, LIGHT, null), rect(44, cy - h, 34, h * 2, 0, LIGHT) + times(4, i => line('M' + (48 + i * 8) + ' ' + (cy + 15) + 'l6-30', c, 4)), rect(44, cy - h, 34, h * 2, 0, GOLD) + path(ngon(61, cy, 15, 5, -Math.PI / 2, 7), c, null)][n - 1];
    o += oval(28, cy, 13, 45, shade(LIGHT)) + oval(28, cy, 5, 15, INK) + times(n, i => oval(28 + (i % 2 ? 1 : -1) * 6.4, cy - 27 + Math.floor(i / 2) * 27, 1.900, 3.2, c, INK, .9));
    return o + cord('M94 ' + r1(cy + h - 3) + 'Q112 100 88 114', c, 1.4 + n * .5, 2);
  }
  function lineArt(id) {
    if (PE[id]) return peLine(...PE[id]);
    if (CARBON[id]) return carbonLine(CARBON[id]);
    if (NYLON[id]) return nylonLine(NYLON[id]);
    if (id === 100) // 민물 모노 2호: 나무 줄감개
      return group('rotate(-14 64 64)', path('M34 14h14l-4 16h40l-4-16h14l6 16-10 14v40l10 14-6 16H80l4-16H44l4 16H34l-6-16 10-14V44L28 30z', shade('#c48a4e')) + rect(36, 44, 56, 40, 2, shade('#9fe08a', 'v')) + times(9, i => line('M37 ' + r1(47 + i * 4.300) + 'l54 2', '#3f8a45', 1.5)) + circ(64, 64, 7, '#c48a4e') + line('M52 24h24', '#7a4a24', 2)) + cord('M88 86Q108 92 104 112', '#9fe08a', 2.4, 2);
    if (id === 101) // 여울 카본 3호: 육각 투명 보빈과 물결 라벨
      return path(ngon(62, 60, 50, 6), '#c8f3ff66') + path(ngon(62, 60, 44, 6), null, '#eafcff', 2.2) + path(ngon(62, 60, 36, 6), shade('#5fd0d8')) + path(ngon(62, 60, 30, 6), null, '#ffffffbb', 1.4) + path(ngon(62, 60, 24, 6), shade('#1c5f86')) + line('M46 56q8-8 16 0t16 0M46 67q8-8 16 0t16 0', LIGHT, 3.6) + cord('M90 84Q112 94 98 114', '#bff6ff', 3, 2);
    return nylonLine(3);
  }

  // ---- 미끼·채비 ----
  const hook = (x, y, k = 1, c = STEEL) => cord('M' + x + ' ' + y + 'v' + r1(16 * k) + 'q0 ' + r1(10 * k) + ' ' + r1(-9 * k) + ' ' + r1(10 * k) + 't' + r1(-8 * k) + ' ' + r1(-9 * k) + 'l' + r1(4 * k) + ' ' + r1(3 * k), c, 2.2 * k, 2.4);
  const treble = (x, y, k = 1) => circ(x, y, 2.4 * k, STEEL, INK, 1.4) + [-1, 1].map(s => cord('M' + x + ' ' + (y + 2 * k) + 'v' + r1(8 * k) + 'q0 ' + r1(8 * k) + ' ' + r1(s * 7 * k) + ' ' + r1(7 * k) + 't' + r1(s * 5 * k) + ' ' + r1(-8 * k), STEEL, 1.9 * k, 2)).join('');
  const eye = (x, y, r = 4) => circ(x, y, r, '#fff6d6', INK, 1.6) + circ(x + r * .15, y, r * .5, INK, null);
  const scales = (x, y, n, c, s = 6) => times(n, i => line('M' + (x + i * s) + ' ' + y + 'q4 4 0 9', c, 1.5));
  const DEFS_WORM = (d, c, w, rings = 0) => cord(d, c, w, 3) + line(d, lite(c, .5), w * .24) + (rings ? '<path d="' + d + '" fill="none" stroke="' + dark(c, .4) + '" stroke-width="' + w + '" stroke-dasharray="1.6 ' + rings + '"/>' : '');
  const legs = (pts, c) => pts.map(([x, y, a, l = 6]) => line('M' + x + ' ' + y + 'l' + r1(l * Math.cos(a)) + ' ' + r1(l * Math.sin(a)), c, 2)).join('');
  // 갯지렁이류: 곡선·마릿수·다리 모양이 서로 다릅니다.
  function lug(kind) {
    if (kind === 0) { const d = 'M16 84C30 40 46 110 62 70S92 24 112 46'; return line(d, INK, 19) + '<path d="' + d + '" fill="none" stroke="#7a3a2a" stroke-width="17" stroke-dasharray="2 4"/>' + DEFS_WORM(d, '#c96a4a', 11, 5) + circ(112, 46, 7, '#8f3f2c'); }
    if (kind === 1) { const d = 'M24 104C-2 60 60 20 70 58S42 104 84 100 114 60 98 24'; return DEFS_WORM(d, '#e08a66', 14, 7) + line('M96 24l-5-8M100 23l4-8', '#8f3f2c', 2.6) + times(3, i => circ(35 + i * 13, 48 - i * 5, 2, '#a34a34', null)); }
    if (kind === 2) return ['M14 44C34 20 46 66 66 42S96 24 114 40', 'M16 74C36 52 50 96 70 72S98 58 112 74', 'M22 102C40 84 54 118 74 102S96 92 106 102'].map((d, i) => DEFS_WORM(d, ['#86d9ae', '#a6eec6', '#74c79c'][i], 9, 5)).join('');
    if (kind === 7) { const d = 'M64 18C22 22 20 66 54 66S108 74 84 104 30 104 26 92'; return DEFS_WORM(d, '#ff6476', 12, 4) + hook(64, 10, .9) + circ(26, 92, 6, '#8f1f34'); }
    const d = 'M22 60C22 22 62 24 60 58S76 104 96 84 104 38 92 28'; return DEFS_WORM(d, '#b0573f', 15, 10) + '<path d="M58 44Q61 52 60 60T64 78" fill="none" stroke="#e59a7a" stroke-width="16"/>' + line('M22 60l-3 8', '#7a3526', 8);
  }
  function shrimp(c, o = {}) {
    // 등이 굽은 몸통, 마디, 부채꼴 꼬리, 수염과 다리
    const s = path('M30 44Q56 14 88 34 112 54 98 88L84 92Q92 66 76 54 56 44 36 58Z', o.glass ? c + 'bb' : shade(c));
    let q = line('M34 48Q16 38 12 16M36 46Q28 30 30 10', dark(c, .2), 2.2) + legs([[48, 54, 1.9, 13], [58, 52, 1.8, 14], [68, 54, 1.7, 14], [77, 60, 1.4, 12]], dark(c, .25));
    q += path('M90 88l-14 16 12 4 6 10 8-8 12 2-8-14 2-10z', shade(dark(c, .12))) + s + path('M30 44q-10 4-16 12 12 6 24 2z', shade(c)) + times(4, i => line(['M58 27q2 12-2 20', 'M73 28q-2 12-8 20', 'M88 36q-8 8-14 14', 'M98 52q-10 6-14 10'][i], dark(c, .35), 2)) + circ(33, 49, 3.4, INK, null);
    return q;
  }
  function krill(c, spots) { return path('M18 52Q44 28 76 44 98 56 108 84L98 88Q84 68 62 64 40 62 22 66Z', shade(c)) + times(5, i => line('M' + (44 + i * 11) + ' ' + (40 + i * i * 1.3) + 'l-4 22', dark(c, .3), 1.8)) + legs(Array.from({ length: 6 }, (_, i) => [38 + i * 9, 64 + i * 1.6, 1.9 - i * .06, 13]), dark(c, .2)) + line('M20 54L8 34M24 50L20 28', dark(c, .2), 2) + path('M100 84l-4 20 10-6 10 6-4-22z', shade(dark(c, .1))) + circ(24, 56, 5, INK, null) + circ(22.500, 54.500, 1.4, '#fff', null) + (spots ? times(5, i => circ(50 + i * 9, 52 + i * 3, 2, '#ff8a7a', null)) : ''); }
  function minnow(c, belly, o = {}) {
    // 립이 달린 미노우. deep 몸통 높이, lip 립 길이, 무늬
    const h = o.deep || 13, len = o.len || 86, x = (128 - len) / 2 + 2, y = 52;
    let q = path('M' + (x + 6) + ' ' + (y + 5) + 'l' + -(o.lip || 12) + ' ' + (o.lip || 12) * 1.1 + 'q10 5 16-5z', '#d9f4ffcc') + treble(x + len * .38, y + h, .95) + treble(x + len * .84, y + h * .5, .95);
    q += path('M' + (x + len - 4) + ' ' + y + 'l14-9-3 9 3 9z', shade(c)) + path('M' + x + ' ' + (y + 2) + 'Q' + (x + len * .3) + ' ' + (y - h * 1.5) + ' ' + (x + len) + ' ' + (y - 1) + 'Q' + (x + len * .4) + ' ' + (y + h * 1.7) + ' ' + x + ' ' + (y + 2) + 'Z', shade(c, 'v')) + path('M' + (x + 3) + ' ' + (y + 5) + 'Q' + (x + len * .4) + ' ' + (y + h * 1.4) + ' ' + (x + len - 5) + ' ' + (y + 1) + 'Q' + (x + len * .45) + ' ' + (y + h * .35) + ' ' + (x + 3) + ' ' + (y + 5) + 'z', belly, null);
    q += (o.pattern || '') + eye(x + 13, y - 1, 4.4) + line('M' + (x + 23) + ' ' + (y - 5) + 'q4 6 0 12', '#e2553d', 2.4) + circ(x - 1, y + 1, 2.6, STEEL, INK, 1.4);
    return group('rotate(-16 64 60)', q);
  }
  const jigTop = (x, y) => circ(x, y - 4, 4, 'none', INK, 4.4) + circ(x, y - 4, 4, 'none', STEEL, 2);
  function jig(d, c, mark, o = {}) {
    return group('rotate(' + (o.turn ?? 24) + ' 64 64)', jigTop(64, o.top ?? 14) + (o.assist ? cord('M64 ' + ((o.top ?? 14) - 2) + 'q-24 6-22 22', '#ff8a5c', 2.6) + hook(o.assist === 2 ? 42 : 44, (o.top ?? 14) + 18, .8) + (o.assist === 2 ? cord('M64 ' + ((o.top ?? 14) - 2) + 'q24 6 22 22', '#ff8a5c', 2.6) + hook(90, (o.top ?? 14) + 18, .8) : '') : '') + path(d, shade(c, 'h')) + mark + (o.tail || ''));
  }
  function egi(c, belly, o = {}) {
    // 에기: 새우 모양 몸통, 머리 추, 꼬리의 우산 바늘
    let q = line('M94 60h12', INK, 6) + line('M94 60h12', STEEL, 3) + times(o.crown === 2 ? 2 : 1, k => times(5, i => cord('M' + (104 + k * 7) + ' 60l' + (7 - Math.abs(i - 2)) + ' ' + (i - 2) * 6 + 'l-6 ' + (i - 2) * 2.4, STEEL, 1.7, 1.9)));
    q += path('M20 56Q30 38 58 42 84 46 98 58 84 70 58 72 34 76 20 56z', shade(c, 'v')) + path('M22 60Q36 74 58 71 82 69 96 60 78 62 56 62 36 64 22 60z', belly, null) + times(o.bands || 4, i => line('M' + (48 + i * 10) + ' ' + (43 + i * 2) + 'q5 13 0 ' + (27 - i * 2.4), dark(c, .35), 2));
    q += o.sinker === 'deep' ? path('M28 66l10 22 14-2 2-15z', shade('#8c97a6')) : o.sinker === 'tip' ? path('M10 58q-2-16 16-15l5 26q-14 6-21-11z', shade(GOLD)) : path('M32 69l4 13 13-1 3-10z', shade('#8c97a6'));
    q += line('M50 66l-14 14M58 68l-8 14', '#ffffffcc', 2.6) + eye(34, 54, 4.6) + line('M20 56l-8-6', INK, 3.400);
    return group('rotate(' + (o.turn ?? -22) + ' 64 62)', q);
  }
  function tairaba(c, skirt, o = {}) {
    // 타이라바: 둥근 헤드, 넥타이와 스커트, 바늘 두 개
    let q = times(o.ties || 4, i => cord('M64 58q' + r1((i - ((o.ties || 4) - 1) / 2) * 12) + ' 20 ' + r1((i - ((o.ties || 4) - 1) / 2) * 15) + ' 34q' + (i % 2 ? 9 : -9) + ' 10 ' + (i % 2 ? -2 : 3) + ' 20', skirt[i % skirt.length], o.fat || 5, 2.4));
    q += hook(56, 64, .85) + group('translate(142 0) scale(-1 1)', hook(66, 68, .85));
    return q + line('M64 6v12', '#eaf6ff', 2.4) + (o.head || circ(64, 38, 23, shade(c))) + (o.mark || '') + (o.noEye ? '' : eye(o.ex || 54, 36, 6));
  }
  function fishBody(c, belly, o = {}) {
    const h = o.h || 20;
    return path('M96 60l20-15-5 15 5 16z', shade(c)) + path('M50 ' + (60 - h * .8) + 'q14-16 30-6l-4 12z', shade(dark(c, .1))) + path('M12 62Q40 ' + (60 - h * 1.5) + ' 100 58 60 ' + (62 + h * 1.6) + ' 12 62z', shade(c, 'v')) + path('M15 65Q54 ' + (62 + h * 1.35) + ' 94 62 54 ' + (62 + h * .3) + ' 15 65z', belly, null) + (o.mark || '') + eye(27, 57, 4.6) + line('M37 51q6 9 0 18', dark(c, .3), 2.4);
  }
  const chunk = (x, y, w, h, c, skin) => path('M' + x + ' ' + y + 'l' + w + ' ' + -h * .3 + 'l' + w * .12 + ' ' + h + 'l' + -w + ' ' + h * .34 + 'z', shade(c)) + path('M' + x + ' ' + y + 'l' + w + ' ' + -h * .3 + 'l' + r1(w * .04) + ' ' + r1(h * .3) + 'l' + -w + ' ' + r1(h * .3) + 'z', skin);
  const softTail = (d, c) => path(d, shade(c));

  const BAITS = {
    0: () => lug(0), 1: () => lug(1), 2: () => lug(2), 7: () => lug(7), 44: () => lug(44),
    3: () => group('rotate(-12 64 64)', path('M40 14q24-8 46 4l-6 86q-16 12-34 2z', shade('#fdf1f1')) + path('M40 14q24-8 46 4l-1.400 18q-24-8-45.400-2z', '#c98aa5') + times(4, i => line('M' + (46 + i * 1) + ' ' + (50 + i * 14) + 'q16 6 33 1', '#e3bccb', 2.4)) + times(6, i => circ(48 + i * 6, 20 + i % 2 * 6, 1.8, '#8f4f70', null))) + hook(64, 86, 1),
    4: () => legs([], INK) + times(3, i => cord('M' + (34 - i * 3) + ' ' + (62 + i * 10) + 'l-16 ' + (2 + i * 8), '#a5622f', 4) + cord('M' + (94 + i * 3) + ' ' + (62 + i * 10) + 'l16 ' + (2 + i * 8), '#a5622f', 4)) + cord('M36 48Q18 44 20 28', '#b8703a', 6) + cord('M92 48q18-4 16-20', '#b8703a', 6) + path('M20 32q-14-10-4-24l5 10 8-8q8 16-9 22z', shade('#c77d42')) + path('M108 32q14-10 4-24l-5 10-8-8q-8 16 9 22z', shade('#c77d42')) + path('M28 62q2-24 36-24t36 24q-4 34-36 34T28 62z', shade('#b8703a')) + line('M44 74q20 12 40 0M52 56l4 6M76 56l-4 6', '#6a3a1c', 2.6) + eye(54, 40, 5) + eye(74, 40, 5),
    5: () => shrimp('#f0906a'), 6: () => krill('#f2a0a0'), 8: () => group('translate(6 -12) scale(.72)', krill('#f3efe6', true)) + group('translate(34 40) scale(.7)', krill('#ffffff', true)),
    9: () => path('M26 50h76l-12 60H38z', shade('#e8c890')) + times(4, i => line('M' + (34 + i * 20) + ' 54l' + (6 - i * 4) + ' 52', '#b98a4a', 1.8)) + path('M22 50q0-26 20-26 6-14 24-10 20-4 22 12 20 2 18 24z', shade('#fbe9bd')) + times(9, i => circ(36 + (i * 23) % 58, 28 + (i * 11) % 18, 2.2, i % 2 ? '#d9b26a' : '#fff', null)) + times(3, i => rect(44 + i * 14, 36 - i % 2 * 9, 7, 7, 1.5, '#ffd34d', INK, 1.4)),
    10: () => group('rotate(-30 64 64)', path('M12 60q6-12 20-11h62q18 2 22 14-6 10-22 10H32q-16 0-20-13z', shade('#6fae4f')) + times(8, i => line('M' + (36 + i * 7) + ' 50v23', '#3f6f2c', 2.6)) + times(6, i => circ(38 + i * 10, 57, 1.500, '#fff6a8', null)) + eye(24, 58, 3.2)),
    11: () => minnow('#2f6fc0', '#eef4fa', { len: 90, lip: 15, pattern: scales(56, 44, 6, '#bfe0ff', 8) }),
    12: () => group('rotate(-20 64 64)', cord('M30 60h54q12 0 12-16t-14-12', STEEL, 2.4) + path('M34 52h44q28 4 36 24-10-4-18 0-14 4-24-6H34z', shade('#f07ab0')) + times(5, i => line('M' + (44 + i * 8) + ' 53v16', '#a03f72', 2.2)) + circ(26, 60, 14, shade('#9aa6b5')) + jigTop(26, 46) + eye(22, 58, 4)),
    13: () => minnow('#5cc6c0', '#fffbe6', { len: 62, lip: 8, deep: 9, pattern: line('M50 50h34', '#ff7fb0', 3) }),
    14: () => [[8, 0, '#cfe8ff'], [0, 34, '#ffc9e0'], [14, 66, '#d8ffc4']].map(([x, y, c]) => path('M' + (18 + x) + ' ' + (28 + y) + 'q4-9 14-8h22l46 7-46 7H32q-10 1-14-6z', c + 'dd') + times(4, i => circ(36 + x + i * 7, 27 + y, 1.6, '#ff6d9a', null)) + circ(25 + x, 27 + y, 2, INK, null)).join(''),
    15: () => [[4, 4, '#ffa04a'], [20, 46, '#a6e34f']].map(([x, y, c]) => group('translate(' + x + ' ' + y + ') rotate(-8 50 34)', path('M10 34q4-12 18-12h28q10 1 16 8l16-14q12 6 12 18t-12 18L72 38q-8 8-16 8H28q-14 0-18-12z', shade(c)) + times(4, i => line('M' + (32 + i * 7) + ' 23v22', dark(c, .35), 2)) + eye(20, 32, 3.400))).join(''),
    16: () => group('rotate(-24 64 60)', treble(40, 82, .9) + treble(100, 70, .9) + path('M16 60Q34 26 66 34L108 60 72 78Q34 92 16 60z', shade('#c3ccd6')) + path('M30 44Q50 30 70 37l32 20-40-8z', '#4a7fd0', null) + times(3, i => circ(50 + i * 12, 46 + i * 3, 3, INK, null)) + line('M20 66q20 14 44 10', '#8c97a6', 2.4) + eye(29, 60, 5)),
    17: () => group('rotate(28 64 64)', jigTop(64, 16) + treble(64, 100, .9) + path('M64 16Q94 50 82 84 74 100 64 100T46 84Q34 50 64 16z', shade('#e7a93c', 'h')) + path('M62 26q-18 34-6 64-22-24 6-64z', '#fff3c4', null) + times(3, i => circ(70, 48 + i * 14, 3.400, '#c4472f', null))),
    18: () => group('rotate(-38 64 64)', treble(46, 70, .9) + treble(92, 70, .9) + path('M10 62Q24 48 64 49T118 60Q100 75 64 75T10 62z', shade('#e8eef5', 'v')) + path('M14 58Q36 47 64 48t48 9q-50-2-98 1z', '#3a4f86', null) + scales(38, 57, 9, '#9fb0c6', 7) + eye(24, 60, 4.4)),
    19: () => jig('M52 20q12-8 24 0l8 46q-6 34-20 40-14-6-20-40z', '#f06a9a', path('M58 24q-8 38 4 74-20-22-14-56z', '#ffffffcc', null) + line('M56 40l18 8M54 58l22 8M56 76l16 7', '#ffd34d', 4) + eye(68, 28, 4), { tail: treble(64, 106, .8), top: 16 }),
    20: () => group('rotate(-26 64 60)', treble(48, 74, 1) + treble(98, 66, 1) + path('M10 60Q14 40 38 42 82 44 118 60 82 76 38 78 14 80 10 60z', shade('#2f9a8a', 'v')) + path('M12 64Q40 80 114 60 70 66 12 64z', '#fdf6d8', null) + path('M10 60q0-12 8-15l4 30q-10-3-12-15z', shade('#e2553d')) + scales(48, 50, 6, '#bff5e6', 9) + eye(32, 55, 5.400)),
    21: () => egi('#f0874a', '#ffe2b8'), 22: () => egi('#7a4fb5', '#ffd0ef', { sinker: 'deep', bands: 6, turn: -48 }), 23: () => egi('#2f9a68', '#eaffc4', { sinker: 'tip', bands: 3, crown: 2, turn: 14 }),
    24: () => [[-6, -20, '#ff6d9a', '#ffe0ea'], [8, 30, '#ffd34d', '#fff6d0']].map(([x, y, c, b]) => group('translate(' + (x + 14) + ' ' + (y + 14) + ') scale(.76)', egi(c, b, { bands: 2, turn: -6, sinker: '-' }))).join(''),
    25: () => jigTop(64, 14) + times(2, k => times(6, i => cord('M64 ' + (96 + k * 10) + 'l' + (i - 2.500) * 5 + ' 6l' + (i - 2.500) * 1.4 + ' -7', STEEL, 1.6, 1.8))) + path('M56 14h16l6 40-6 40H56l-6-40z', shade('#eef2f7', 'h')) + path('M52 30h24l1 12H51zM51 62h26l-1 12H52z', '#ff5f8a', null) + eye(64, 23, 5) + line('M64 94v14', STEEL, 3),
    26: () => jig('M50 16h28l6 30-6 58-14 8-14-8-6-58z', '#4aa3e0', path('M52 20h10l-2 84-9-6-5-50z', '#e8f6ff', null) + scales(66, 40, 1, '#1f5f94') + times(5, i => line('M66 ' + (42 + i * 11) + 'q8 4 13 0', '#1f5f94', 2)) + eye(66, 27, 5), { assist: 1 }),
    27: () => jig('M64 18Q92 40 84 74 76 100 64 104 52 100 44 74 36 40 64 18z', '#5b6473', path('M64 24Q46 48 54 90 40 58 64 24z', '#cfd8e3', null) + path('M50 50h29l3 10H48z', '#ffd34d', null) + eye(68, 38, 4.6), { assist: 1, turn: 10, top: 16 }),
    28: () => jig('M56 10h16l4 20-2 74-10 16-10-16-2-74z', '#e8eef4', path('M58 12h12l3 16H55z', '#e2553d', null) + times(6, i => path('M55 ' + (36 + i * 12) + 'l18 5v5l-18-5z', '#3a86d8', null)) + eye(64, 22, 4), { assist: 1, turn: 40, top: 10 }),
    29: () => jig('M60 18Q100 34 92 70 82 96 60 108 62 92 48 74 36 44 60 18z', '#ff8a4a', path('M60 24q24 16 20 44-6 20-18 30 10-26 4-42-4-18-6-32z', '#fff0c9', null) + times(4, i => circ(54 + i * 3, 46 + i * 11, 3, '#c4472f', null)) + eye(66, 34, 4.6), { assist: 2, turn: 0, top: 18 }),
    30: () => jig('M58 12l12 0 8 34-10 62-8 8-4-12-6-58z', '#2fae8f', path('M60 14l8 0 4 32-22 0z', '#d9fff2', null) + path('M52 54l24-6-3 14-20 4zM54 76l18-5-3 13-13 3z', '#123c4f', null) + eye(64, 26, 4), { assist: 1, turn: -30, top: 12, tail: '' }),
    31: () => tairaba('#e2452f', ['#ff8a4a', '#ffb347'], { mark: path('M46 26a23 23 0 0 1 24-10q-14 4-20 16z', '#ffffff88', null) }),
    32: () => tairaba('#f0a92f', ['#e2452f', '#ff7fb0', '#ffd34d'], { ties: 6, fat: 4, head: path('M42 26q22-22 44 0v26q-22 20-44 0z', shade('#f0a92f')), mark: line('M44 46h40M44 32h40', '#a5501f', 3) + scales(66, 34, 2, '#a5501f', 8) }),
    33: () => tairaba('#5b6473', ['#8fe04f', '#e8ff9a'], { ties: 3, fat: 7, head: path('M64 14l22 16-6 26-16 8-16-8-6-26z', shade('#5b6473')), mark: path('M64 14l22 16-22 6zM64 36l16 20-16 8z', '#ffffff33', null) + line('M44 34l20 4 20-4', '#ffd34d', 3), ex: 55 }),
    34: () => group('rotate(12 64 64)', jigTop(64, 12) + times(3, i => cord('M70 42q' + (14 + i * 6) + ' 14 ' + (8 + i * 9) + ' ' + (40 + i * 5), ['#ff7fb0', '#ffb347', '#ff7fb0'][i], 5, 2.2)) + hook(80, 50, .8) + hook(96, 48, .8) + path('M54 14h18l4 26-10 66-10 4-10-66z', shade('#c9d6e2', 'h')) + path('M52 40h24l-2 14H50z', '#e2452f', null) + eye(63, 26, 5) + line('M54 66l12 3M55 80l10 3', '#7f8c9c', 2.6)),
    35: () => chunk(20, 36, 56, 26, '#f7b7a6', '#8fb4d0') + DEFS_WORM('M26 92C40 74 52 108 68 90S94 78 104 92', '#c96a4a', 9, 6) + hook(94, 26, 1),
    36: () => group('translate(0 4)', fishBody('#7a9a4a', '#f2f5d8', { h: 23, mark: times(4, i => line('M' + (48 + i * 11) + ' 44q4 10 0 20', '#4a6a2a', 3)) })) + times(3, i => circ(20 + i * 9, 26 - i * 6, 3.4 - i * .6, '#dff6ff88', '#eafaff', 1.6)),
    37: () => group('rotate(180 64 64) translate(0 4)', '') + group('translate(128 0) scale(-1 1)', shrimp('#8fcfe8', { glass: true }) + times(3, i => circ(104 + i * 6, 22 + i * 9, 3 - i * .4, '#dff6ff88', '#eafaff', 1.6))),
    38: () => group('rotate(-14 64 60)', fishBody('#4a90a8', '#f4fafc', { h: 16, mark: line('M40 58q20-6 32 2t24-1', '#ffd34d', 3.400) + times(6, i => line('M' + (74 + i * 4) + ' 56v6', '#2a5a70', 1.8)) })) + group('rotate(-14 64 60)', hook(56, 24, .9)),
    39: () => group('rotate(38 64 64)', times(6, i => cord('M' + (52 + i * 5) + ' 82q' + (i - 2.500) * 5 + ' 16 ' + (i - 2.500) * 4 + ' ' + (30 - i % 2 * 5), '#e8a9b8', 3.4, 2.2)) + path('M64 6L92 34 80 38 80 74q-16 8-32 0V38L36 34z', shade('#f2c4cf')) + times(8, i => circ(54 + (i * 7) % 22, 30 + i * 5, 2, '#b0506f', null)) + path('M50 74q14 8 28 0l2 12q-16 8-32 0z', shade('#e8a9b8')) + eye(54, 82, 4) + eye(74, 82, 4)),
    40: () => chunk(16, 34, 66, 24, '#d98a7a', '#41618a') + chunk(42, 80, 58, 22, '#d98a7a', '#41618a') + line('M24 38l58-19M50 84l50-16', '#cfe0ef', 3),
    41: () => line('M64 6v110', '#eaf6ff', 2.600) + times(3, i => { const s = i % 2 ? 1 : -1, y = 20 + i * 32; return line('M64 ' + y + 'l' + s * 16 + ' 4', '#eaf6ff', 2.200) + group('translate(' + (i % 2 ? 72 : 10) + ' ' + (y - 14) + ') scale(.4)', krill('#f2a0a0')) + circ(64, y, 3.4, '#ffd34d', INK, 1.6); }) + path('M56 104h16l4 14H52z', shade('#8c97a6')),
    42: () => path('M18 78q6 34 46 34t46-34z', shade('#8a5a3c')) + [[42, 66, 17], [80, 64, 18], [62, 44, 18]].map(([x, y, r]) => circ(x, y, r, shade('#cdae6a')) + times(7, i => circ(...polar(x, y, r * .62, i * .9 + x), 1.900, i % 2 ? '#8f7038' : '#f4e3b0', null))).join('') + path('M14 74h100l-3 10H17z', shade('#a8734a')),
    43: () => [[38, 40, -20], [84, 36, 24], [32, 82, 10], [66, 66, -8], [96, 78, 30]].map(([x, y, a]) => group('rotate(' + a + ' ' + x + ' ' + y + ')', path('M' + (x - 15) + ' ' + (y - 8) + 'q15-14 30 0 2 14-8 22h-14q-10-8-8-22z', shade('#ffcf3a')) + path('M' + (x - 6) + ' ' + (y + 14) + 'h12l-2 6h-8z', '#fff3cf', INK, 1.6) + oval(x - 5, y - 6, 4, 2.600, '#fff6c9', null))).join(''),
    45: () => group('rotate(-24 60 64)', path('M12 56q6-11 20-10h34q18 2 20 18 0 12 12 10 12-4 6-14 16 2 13 18-6 18-26 14-20-6-22-22H32Q16 70 12 56z', shade('#b8508f')) + times(5, i => line('M' + (36 + i * 7) + ' 47v22', '#6f2456', 2.4)) + eye(23, 55, 3.6)),
    46: () => group('rotate(-32 64 64)', jigTop(64, 20) + treble(64, 96, .8) + path('M64 20q22 6 20 36-2 34-20 40-18-6-20-40 0-30 20-36z', shade('#dfe7ef', 'h')) + times(4, i => line('M' + (50 + i * 1) + ' ' + (42 + i * 12) + 'l26-7', '#7f9cc0', 3)) + oval(56, 40, 4, 10, '#ffffffcc', null, 0, 14)),
    47: () => minnow('#a0722f', '#ffe9b0', { len: 74, lip: 11, deep: 15, pattern: times(6, i => path('M' + (52 + i * 7) + ' 42l4 7-4 7-3-7z', '#4a2f14', null)) }),
    48: () => treble(64, 98, .9) + cord('M34 74Q14 84 20 106', '#7fb84f', 9) + cord('M94 74q20 10 14 32', '#7fb84f', 9) + path('M20 106l-9 8h20zM108 106l9 8H97z', shade('#7fb84f')) + oval(64, 64, 33, 36, shade('#8fc95c')) + oval(64, 78, 20, 18, '#f4f2c0', null) + times(5, i => circ([46, 64, 82, 54, 76][i], [56, 48, 58, 68, 70][i] - 4, 3.600, '#4f7f2c', null)) + circ(46, 30, 11, shade('#a6d873')) + circ(82, 30, 11, shade('#a6d873')) + eye(46, 29, 6) + eye(82, 29, 6) + line('M50 46q14 9 28 0', '#2f4f1c', 3)
  };

  // ---- 쿨러 ----
  const COOLERS = {
    0: () => cord('M28 44Q64 2 100 44', '#e9eef4', 6) + path('M20 54h88l-6 56H26z', shade('#58b6d6')) + rect(15, 38, 98, 18, 5, shade('#f4f8fb')) + line('M34 70v28M64 70v28M94 70v28', '#2f86a6', 3) + rect(56, 50, 16, 12, 3, shade(GOLD)),
    1: () => rect(12, 48, 104, 62, 8, shade('#3f8f6a')) + rect(8, 32, 112, 22, 7, shade('#58ae86')) + rect(44, 20, 40, 14, 6, '#2b3a44') + rect(50, 26, 28, 9, 3, '#132c43', null) + rect(55, 46, 18, 20, 3, shade('#2b3a44')) + rect(60, 51, 8, 7, 1, STEEL, INK, 1.4) + line('M26 74h20M82 74h20M26 88h76', '#2a6a4c', 4),
    2: () => circ(30, 108, 10, shade('#2b3344')) + circ(98, 108, 10, shade('#2b3344')) + circ(30, 108, 3.400, STEEL, null) + circ(98, 108, 3.400, STEEL, null) + rect(5, 50, 118, 54, 6, shade('#d9632f')) + rect(3, 34, 122, 20, 5, shade('#f4e6d0')) + rect(28, 46, 16, 20, 3, shade('#2b3344')) + rect(84, 46, 16, 20, 3, shade('#2b3344')) + path('M5 58h12v38H8q-3 0-3-4zM123 58h-12v38h9q3 0 3-4z', '#2b3344') + rect(50, 74, 28, 16, 3, '#f4e6d0') + cord('M3 42q-1-20 14-20h12', '#2b3344', 5),
    3: () => cord('M96 40V10H70', STEEL, 6) + rect(52, 4, 22, 12, 6, shade('#2b3344')) + circ(26, 110, 9, shade('#2b3344')) + circ(26, 110, 3, GOLD, null) + rect(92, 106, 16, 11, 2, shade('#2b3344')) + rect(10, 52, 108, 54, 5, shade('#c3cfdb')) + rect(7, 36, 114, 20, 4, shade('#26324f')) + times(3, i => rect(24 + i * 33, 48, 14, 18, 2, shade(GOLD))) + [[10, 90, 'v16h16'], [118, 90, 'v16h-16'], [10, 66, 'v-14h14'], [118, 66, 'v-14h-14']].map(([x, y, d]) => line('M' + x + ' ' + y + d, INK, 8) + line('M' + x + ' ' + y + d, '#26324f', 4.600)).join('') + path('M64 74v22M54.500 79.500l19 11M54.500 90.500l19-11', null, '#4a86c8', 3.400) + line('M22 76v20M32 76v20M96 76v20M106 76v20', '#8fa0b3', 2.400)
  };

  // ---- 묶기, 캐시, 대체 그림 ----
  const item = (k, id) => DB.gear[k].find(a => a.id === id);
  const FIT = { reel: .96, line: .94, bait: .91, cool: .88 }; // 종류별 안쪽 여백
  const DRAW = { rod, reel, line: lineArt, bait: id => BAITS[id](), cool: id => COOLERS[id]() };
  // 그림이 없거나 만들다 실패하면 종류별 대체 그림을 쓰고 missing에 남겨 검수에서 드러나게 합니다.
  const FALLBACK = { rod: () => cord('M14 114L112 16', STEEL, 6) + cord('M14 114L46 82', CORK, 12), reel: () => circ(64, 64, 34, shade(STEEL)) + circ(64, 64, 14, INK), line: () => circ(64, 64, 42, shade(STEEL)) + circ(64, 64, 16, INK), bait: () => hook(76, 26, 2.6), cool: () => rect(16, 36, 96, 70, 8, shade(STEEL)) + line('M16 58h96', INK, 4) };
  const cache = new Map(), missing = new Set();
  function wrap(draw, w = 128, h = 128) {
    defs = [];
    const body = draw();
    if (/NaN|undefined/.test(body)) throw Error('broken path');
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w * 2 + '" height="' + h * 2 + '" viewBox="0 0 ' + w + ' ' + h + '" stroke-linecap="round" stroke-linejoin="round"><defs>' + defs.join('') + '</defs>' + body + '</svg>');
  }
  window.gearArt = function (k, id, view = '') {
    const key = k + '-' + id + view;
    if (cache.has(key)) return cache.get(key);
    let url;
    try { url = view === 'full' ? wrap(() => rodFull(id), 320, 64) : wrap(k === 'rod' ? () => rod(id) : () => group('translate(' + r1(64 - 64 * FIT[k]) + ' ' + r1(64 - 64 * FIT[k]) + ') scale(' + FIT[k] + ')', DRAW[k](id))); }
    catch (e) { missing.add(key); console.warn('gear art', key, e.message); url = wrap(FALLBACK[k] || FALLBACK.bait); }
    cache.set(key, url);
    return url;
  };
  // ---- 낚시 장르 아이콘 ----
  // 24px에서도 구분되도록 큰 덩어리와 굵은 선으로 그립니다. 바탕색은 민물 초록, 바다 파랑 계열입니다.
  const waves = (y, c = '#bff3ff') => line('M10 ' + y + 'q13-11 27 0t27 0 27 0 27 0', INK, 11) + line('M10 ' + y + 'q13-11 27 0t27 0 27 0 27 0', c, 6);
  const sideFish = (c, belly, h, fin) => path('M92 60l28-24q-7 24 0 48z', shade(c), INK, 5) + path('M44 ' + (62 - h) + 'q18-22 38-6l-4 14z', fin || dark(c, .2), INK, 5) + path('M8 62Q34 ' + (60 - h * 1.5) + ' 102 60 38 ' + (64 + h * 1.5) + ' 8 62z', shade(c, 'v'), INK, 5) + path('M14 65Q50 ' + (64 + h * 1.15) + ' 92 62 50 70 14 65z', belly, null) + circ(30, 56, 6, '#ffffff', INK, 3.4) + circ(30, 56, 2.4, INK, null);
  const GENRE_ART = {
    // 권역 탭: 산과 강(r), 파도와 해(o), 배(s)
    r: ['#3d9a6b', () => path('M4 82L42 26 66 62 84 40 124 82z', shade('#7cc36a', 'v'), INK, 6) + path('M42 26l12 18-10 6-8-4-8 2z', '#ffffff', null) + path('M3 82H125V98Q122 121 100 124H28Q6 121 3 98z', '#3d9ad0', INK, 5) + waves(102)],
    o: ['#f0a04a', () => circ(88, 40, 20, '#ffe27a', INK, 6) + path('M0 74Q20 30 56 40 82 50 74 72 62 58 52 70 60 88 90 86L125 80V98Q122 121 100 124H28Q6 121 3 98z', shade('#3aa0e0', 'v'), INK, 6) + path('M14 66Q28 44 54 48', null, '#ffffff', 7) + waves(106)],
    s: ['#2a6fa0', () => rect(54, 18, 38, 28, 6, shade('#f4f8fb'), INK, 6) + rect(62, 25, 22, 11, 2, '#3a86d8', INK, 3) + line('M40 46V14', INK, 9) + line('M40 46V14', '#f4f8fb', 4) + path('M40 12l-20 9 20 8z', '#ffd36c', INK, 4) + path('M4 46h120l-18 36H26z', shade('#e8502f', 'v'), INK, 6) + line('M14 58h100', '#fff3cf', 6) + waves(94)],
    // 배스와 웜
    U: ['#2f8a63', () => group('translate(6 -6) scale(.98)', sideFish('#8cc152', '#f6f7d2', 27) + line('M46 58h40', '#3f6f2c', 6) + line('M10 63l18 3', INK, 4)) + cord('M18 100q12-18 24-4t24 0 24-2 20-6', '#ff7fb0', 11, 8)],
    // 붉은 장찌와 물결
    D: ['#2b7f86', () => group('rotate(14 64 64)', line('M64 4v116', INK, 11) + line('M64 6v30', '#ff5a48', 6) + line('M64 92v26', '#f6e7c4', 5) + path('M64 28q25 22 19 46-4 18-19 26-15-8-19-26-6-24 19-46z', shade('#ec3f33', 'h'), INK, 5) + path('M45 62h38v12H45z', '#fff3cf', INK, 3)) + waves(102)],
    // 주황색 구멍찌
    F: ['#2a78b8', () => line('M64 2v24', INK, 9) + line('M64 2v24', '#eaf6ff', 4) + path('M64 18q38 4 38 40 0 30-38 50-38-20-38-50 0-36 38-40z', shade('#ff8a2a', 'h'), INK, 6) + path('M27 60h74q0 9-5 17H32q-5-8-5-17z', '#fff3cf', INK, 4) + oval(64, 27, 13, 6, INK, '#ffe2b0', 3.4) + path('M40 40q6-10 14-11-8 10-9 22z', '#ffffffaa', null) + waves(108)],
    // 원투 봉돌과 채비
    W: ['#8a6a3f', () => line('M64 4v50', INK, 9) + line('M64 4v50', '#f4f8fb', 4) + cord('M64 18H30v12', '#f4f8fb', 4, 5) + cord('M64 36h34v10', '#f4f8fb', 4, 5) + [[30, 30], [98, 46]].map(([x, y]) => cord('M' + x + ' ' + y + 'v20q0 12-11 12t-10-11', '#ffd36c', 5, 6)).join('') + path('M56 52h16l14 52q-22 20-44 0z', shade('#aab6c4', 'h'), INK, 6) + path('M60 60l-8 40', null, '#ffffffbb', 5) + circ(64, 52, 7, '#ffd36c', INK, 4)],
    // 메탈지그와 농어
    L: ['#2560a0', () => group('translate(4 -18) scale(.95)', sideFish('#c3d2de', '#ffffff', 15, '#6f8aa0')) + group('translate(6 20) rotate(-18 64 74)', path('M18 74q14-16 40-15l44 9 10 6-10 7-44 8q-26 1-40-15z', shade('#ff6f91', 'v'), INK, 5) + path('M26 72q14-9 32-8l38 8-40-1z', '#ffffffcc', null) + circ(34, 73, 5, '#ffd36c', INK, 3) + cord('M112 74q12 2 10 12t-13 6', '#ffd36c', 4, 5))],
    // 낚싯배와 수직 채비
    B: ['#1f8aa3', () => rect(50, 14, 34, 26, 5, shade('#f4f8fb'), INK, 5) + rect(57, 20, 20, 10, 2, '#3a86d8', INK, 3) + path('M8 38h112l-15 28H27z', shade('#e8502f', 'v'), INK, 6) + line('M17 48h94', '#fff3cf', 5) + waves(72) + line('M64 76v26', INK, 9) + line('M64 74v26', '#f4f8fb', 4) + cord('M64 88h20v8', '#ffd36c', 4, 5) + path('M64 96l11 20H53z', shade('#c3cfdb'), INK, 5)],
    // 붉은 헤드와 스커트
    T: ['#1d4f86', () => line('M64 2v14', INK, 9) + line('M64 2v14', '#eaf6ff', 4) + [[-30, '#ffb347'], [-11, '#ff6f91'], [11, '#ffb347'], [30, '#ff6f91']].map(([x, c]) => cord('M64 62q' + x * .9 + ' 14 ' + x + ' 34t' + x * .3 + ' 24', c, 10, 7)).join('') + circ(64, 42, 30, shade('#e2352b'), INK, 6) + path('M42 34a26 26 0 0 1 22-16q-8 8-10 20z', '#ffffffaa', null) + circ(52, 42, 8, '#ffffff', INK, 4) + circ(52, 42, 3.4, INK, null)],
    // 에기와 오징어
    G: ['#5a4a9c', () => group('rotate(24 80 50)', times(4, i => cord('M' + (66 + i * 10) + ' 66q' + (i - 1.5) * 6 + ' 16 ' + (i - 1.5) * 9 + ' 34', '#ffd9e4', 6, 6)) + path('M81 4l25 26-10 4v32q-15 9-30 0V34l-10-4z', shade('#fff0f4', 'h'), INK, 5) + circ(73, 56, 4.4, INK, null) + circ(89, 56, 4.4, INK, null)) + group('translate(-4 12) rotate(-14 50 90)', cord('M86 86h16M102 78l8-6M102 86l10 0M102 94l8 6', '#ffd36c', 3, 5) + path('M10 86q18-20 44-12l34 12-34 12q-28 6-44-12z', shade('#ff8a2a', 'v'), INK, 5) + path('M26 96l6 12h14l2-9z', '#aab6c4', INK, 4) + circ(26, 84, 5, '#ffffff', INK, 3.4) + line('M50 76v22M62 80v14', '#a8431a', 4))],
    // 대형 참치와 트롤링 릴
    J: ['#12386b', () => group('translate(0 -8)', path('M94 58Q108 40 122 22q-6 36 0 76-14-22-28-34z', shade('#2f5fae'), INK, 5) + path('M42 42L64 6l14 38zM44 78l22 28 10-32z', '#ffd34d', INK, 5) + path('M4 62Q34 22 100 60 38 106 4 62z', shade('#2f6fd0', 'v'), INK, 5) + path('M10 66Q48 74 94 61 42 96 10 66z', '#eef4fa', null) + circ(26, 56, 6, '#ffffff', INK, 3.4) + circ(26, 56, 2.4, INK, null)) + line('M34 104H10', INK, 12) + line('M34 104H10', STEEL, 6) + circ(44, 102, 19, shade(GOLD), INK, 5) + circ(44, 102, 7, '#7a4a24', INK, 4)]
  };
  window.genreArt = function (g) {
    const key = 'genre-' + g;
    if (!cache.has(key)) {
      const [bg, draw] = GENRE_ART[g] || ['#44637d', () => hook(64, 26, 1.4)];
      cache.set(key, wrap(() => rect(3, 3, 122, 122, 30, shade(bg, 'v', .25, .35), '#0d1730', 5) + group('translate(9 9) scale(.86)', draw())));
    }
    return cache.get(key);
  };
  window.gearArtFallback = k => wrap(FALLBACK[k] || FALLBACK.bait);
  window.gearArtMissing = missing;
  // 이미지 표시가 실패하면 종류별 대체 그림으로 한 번만 바꿉니다.
  document.addEventListener('error', e => { const m = e.target; if (m.tagName === 'IMG' && m.dataset.art && !m.dataset.failed) { m.dataset.failed = '1'; missing.add(m.dataset.art); m.src = window.gearArtFallback(m.dataset.art.split('-')[0]); } }, true);
})();
