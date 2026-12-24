// The ground the anglers stand on, one kind per point type: 갯바위 rock, 항구 quay, 방파제 breakwater with
// tetrapods, 백사장 sand, 강 river bank, 호수 wooden deck, 선상 boat deck.
// Drawn once per field size (buildField) in the game's 390-unit wide coordinates, at a low resolution so it reads as pixel art.
// Uses helpers and state declared in game.html (S, point, season, crewSpot, stroke, arc, poly, surf, rnd, hash ...).
const GROUND_PX = 1.6;
let ground = null; // {canvas, edge:[[x,y]...], side(x,y)} side > 0 is land

const GROUND_KIND = { '갯바위': 'rock', '항구': 'quay', '방파제': 'pier', '백사장': 'sand', '강': 'river', '호수': 'deck', '선상': 'boat' };
const groundKind = p => GROUND_KIND[p.ty] || 'rock';

function groundLine(h, manual) {
  let px, py, tx, ty;
  if (manual) { px = 195; py = h * .862; tx = 1; ty = -.045; }
  else {
    const a = crewSpot(h, 0), b = crewSpot(h, 3);
    px = a.x + a.size * .5 + 5; py = a.feet - 4; tx = a.x - b.x; ty = a.feet - b.feet;
  }
  const l = Math.hypot(tx, ty); tx /= l; ty /= l;
  return {
    px, py, tx, ty, nx: -ty, ny: tx,
    along: (x, y) => (x - px) * tx + (y - py) * ty,
    depth: (x, y) => (x - px) * -ty + (y - py) * tx,
    at: (s, d) => [px + s * tx - d * ty, py + s * ty + d * tx]
  };
}

function groundNoise(seed) {
  const cell = (x, y) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const smooth = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v) + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v;
  };
  // Nearest and second nearest stone centre: [edge distance, stone id 0-1, offset x, offset y]
  const out = [0, 0, 0, 0];
  const stones = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9;
    for (let q = -1; q < 2; q++) for (let r = -1; r < 2; r++) {
      const cx = i + q + .15 + .7 * cell(i + q, j + r), cy = j + r + .15 + .7 * cell(i + q + 71, j + r - 37), d = Math.hypot(cx - x, cy - y);
      if (d < a) { b = a; a = d; out[1] = cell(i + q - 13, j + r + 91); out[2] = x - cx; out[3] = y - cy; } else if (d < b) b = d;
    }
    out[0] = b - a; return out;
  };
  return { cell, smooth, stones };
}

const GRASS = [['#5f5644', '#7d6f52', '#9c8b64', '#b9a87c'], ['#3c6b3a', '#558a42', '#76a84c', '#a3c863'], ['#23543a', '#337240', '#4a9148', '#74b355'], ['#6b4a2c', '#94672f', '#bb8a3a', '#d9ae55']];

function buildGround(p, seas, width, height, time, manual, sky) {
  const U = width / 390, h = height / U, kind = groundKind(p), L = groundLine(h, manual), N = groundNoise(hash(p.id));
  const extra = 6, snowy = seas === 0 || sky === 'snow', jeju = p.sea === 'J' || p.reg === '울릉도';
  const wob = kind === 'rock' ? s => (N.smooth(s / 27, 3) - .5) * 30 + (N.smooth(s / 8, 9) - .5) * 13
    : kind === 'sand' ? s => (N.smooth(s / 75, 3) - .5) * 22 + 6
    : kind === 'river' ? s => (N.smooth(s / 34, 3) - .5) * 17 + (N.smooth(s / 7, 5) - .5) * 5
    : kind === 'pier' ? () => -13 : () => 0;
  const side = (x, y) => L.depth(x, y) + wob(L.along(x, y));
  const cw = Math.ceil(390 * GROUND_PX), ch = Math.ceil((h + extra) * GROUND_PX), low = surf(cw, ch), la = low.getContext('2d'), im = la.createImageData(cw, ch), px = im.data;
  const pal = l => l.map(rgb), rock = pal(jeju ? ['#15161d', '#272932', '#3b3d47', '#54565f', '#757880'] : ['#2a2938', '#474552', '#6c6769', '#938a80', '#bcb09c']);
  const conc = pal(['#5c6470', '#7d858e', '#9aa0a5', '#b2b5b3', '#c9c8c0']), sand = pal(['#a98455', '#c9a56e', '#dfc089', '#edd4a0', '#f7e6bd']);
  const pebble = pal(['#3d4350', '#646a74', '#8b8c8c', '#aca596', '#cbc3b0']), grass = pal(GRASS[seas]), wood = pal(['#5a3626', '#84502f', '#a96d3d', '#c98b50', '#e3ad6c']);
  const deck = pal(['#25675f', '#358577', '#439b8a', '#55ae9b', '#70c4b0']), white = pal(['#a9b6c6', '#d3dce6', '#f4f6f4']), snow = pal(['#a9c6e4', '#cfe2f4', '#eef6fd', '#ffffff']), ink = rgb('#1b2036');
  const pick = (l, v) => l[v <= 0 ? 0 : v >= 1 ? l.length - 1 : Math.floor(v * l.length)];
  const top = Math.max(0, Math.floor((manual ? h * .8 : L.py - L.px * L.ty / L.tx - 34) * GROUND_PX));
  const lawn = (x, y, d) => pick(grass, N.smooth(x / 24, y / 15) * .55 + N.cell(Math.floor(x / 1.3), Math.floor(y / 4.5)) * .55 - .02);
  for (let j = top; j < ch; j++) for (let i = 0; i < cw; i++) {
    const x = i / GROUND_PX, y = j / GROUND_PX, s = L.along(x, y), d = L.depth(x, y) + wob(s), k = (j * cw + i) * 4;
    if (d <= 0) {
      // Dark water right under the edge.
      if (d > -9) { px[k] = 6; px[k + 1] = 22; px[k + 2] = 52; px[k + 3] = 120 * (1 + d / 9); }
      continue;
    }
    const g = N.cell(i, j) - .5; let c, cover = 0;
    if (kind === 'rock') {
      // Big slabs, bent by noise so they look broken rather than laid, with ledges and fine cracks on top.
      const wx1 = x + 26 * N.smooth(x / 21, y / 17) + 7 * N.smooth(x / 6, y / 5), wy1 = y + 20 * N.smooth(x / 19 + 50, y / 15) + 6 * N.smooth(x / 5 + 9, y / 5);
      const v = N.stones(wx1 / 47, wy1 / 27), big = v[0], ledge = Math.abs(N.smooth(wx1 / 26 + 7, wy1 / 7) - .5), tilt = (v[1] - .5) * 1.3;
      const light = .47 + v[1] * .26 - v[3] * .75 - v[2] * tilt * .8 + (N.smooth(x / 7, y / 3.2) - .5) * .5 + (ledge < .035 ? -.3 : ledge < .075 ? .13 : 0) + g * .08;
      const wet = d < 13 + 5 * N.smooth(s / 6, 2);
      c = big < .035 ? rock[0] : pick(rock, big < .075 ? light - .28 : wet ? light - .27 : light - .04);
      if (jeju && g > .43) c = rock[0];
      if (wet && big >= .035) { c = [c[0] * .8, c[1] * .95, c[2] * .92]; if (N.smooth(x / 7, y / 5) > .68) c = [70, 104, 66]; }
      cover = !wet && big > .06 && -v[3] * 1.1 + v[1] * .3 + (N.smooth(x / 11, y / 5) - .5) * .9 > .55 ? 1 : 0;
    } else if (kind === 'quay' || kind === 'pier') {
      const curb = kind === 'quay' ? 9 : 5;
      if (d < curb) {
        const stripe = ((s % 30) + 30) % 30 < 15;
        c = kind === 'quay' ? (stripe ? [246, 198, 60] : [48, 50, 62]) : conc[4];
        if (d > curb - 2.4) c = c.map(q => q * .72); else if (d < 1.5) c = c.map(q => Math.min(255, q * 1.12));
      } else if (d < curb + 3) c = conc[0];
      else {
        const slab = kind === 'quay' ? 58 : 74, js = ((s % slab) + slab) % slab, jd = (d - curb) % (slab * .62);
        c = pick(conc, .58 + (N.smooth(x / 30, y / 18) - .5) * .5 + g * .22 + (N.cell(Math.floor(s / slab), Math.floor((d - curb) / (slab * .62))) - .5) * .16);
        if (js < 1 || jd < 1) c = conc[0]; else if (js < 2 || jd < 2) c = conc[4];
        if (N.smooth(x / 9 + 40, y / 6) > .84) c = conc[1];
        cover = N.smooth(x / 26 + 9, y / 13) + g * .025 > .7 ? 1 : 0;
      }
    } else if (kind === 'sand') {
      const wet = 15 + 7 * N.smooth(s / 18, 7);
      const ripple = Math.sin((d + 9 * N.smooth(x / 26, y / 18)) / 3.1);
      c = d < wet ? pick(sand, .1 + d / wet * .3 + g * .14) : pick(sand, .66 + ripple * .1 + (N.smooth(x / 38, y / 22) - .5) * .4 + g * .22);
      if (d > wet && g > .487) c = [255, 250, 236]; if (g < -.49) c = sand[0];
      cover = d > wet + 22 && N.smooth(x / 24 + 9, y / 12) + g * .025 > .78 ? 1 : 0;
    } else if (kind === 'river') {
      const bank = 25 + 11 * N.smooth(s / 13, 7);
      if (d < bank) {
        const v = N.stones(x / 8.5, y / 6), light = .42 + v[1] * .5 - v[3] * .5 + g * .1;
        c = v[0] < .13 ? pebble[0] : pick(pebble, d < 7 ? light - .3 : light);
        cover = d > 9 && v[0] > .16 && v[3] < -.05 && v[1] > .55 ? 1 : 0;
      } else { c = lawn(x, y, d); if (d < bank + 2) c = grass[0]; cover = N.smooth(x / 17 + 9, y / 9) + g * .05 > .6 ? 1 : 0; }
    } else if (kind === 'deck') {
      const wide = manual ? 400 : 84;
      if (d < wide) {
        const n = Math.floor(s / 12), f = ((s % 12) + 12) % 12, tone = N.cell(n, 5);
        c = d < 4 ? wood[1] : f < 1.1 ? wood[0] : pick(wood, .42 + tone * .34 + (N.smooth(s * 1.1, d / 13) - .5) * .4 + (f < 2.2 ? .16 : 0));
        if (d >= 4 && d < 5.6) c = wood[4];
        if ((Math.abs(d - 11) < 1 || Math.abs(d - wide + 9) < 1) && Math.abs(f - 6) < 1) c = ink;
        cover = N.smooth(x / 15 + 9, y / 8) + g * .03 > .7 ? 1 : 0;
      } else if (d < wide + 4) c = wood[0];
      else { c = lawn(x, y, d); cover = N.smooth(x / 17 + 9, y / 9) + g * .05 > .6 ? 1 : 0; }
    } else {
      if (d < 13) c = d < 2 ? white[1] : d < 6 ? [226, 82, 66] : d < 10.5 ? white[2] : white[0];
      else if (d < 17) c = deck[0];
      else {
        const f = (d - 17) % 17; c = f < 1 ? deck[0] : pick(deck, .5 + (N.smooth(x / 30, y / 16) - .5) * .45 + g * .2);
        if ((Math.floor(s / 5) + Math.floor(d / 5)) % 2 && f > 3 && g > .1) c = deck[3];
        cover = N.smooth(x / 20 + 9, y / 10) + g * .025 > .8 ? 1 : 0;
      }
    }
    if (snowy && cover) c = pick(snow, .62 + g * .5);
    if (d < 1.3) c = ink;
    px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; px[k + 3] = 255;
  }
  la.putImageData(im, 0, 0);
  const canvas = surf(width, Math.ceil((h + extra) * U)), a = canvas.getContext('2d');
  a.scale(U, U); a.imageSmoothingEnabled = false; a.drawImage(low, 0, 0, cw / GROUND_PX, ch / GROUND_PX);
  a.lineCap = 'round'; a.lineJoin = 'round';
  groundProps(a, kind, L, N, h, seas, manual, snowy);
  // Same light as the scenery: time of day, then weather.
  a.globalCompositeOperation = 'source-atop';
  const tint = { n: '#0a1450a0', e: '#a0405a4a', d: '#6a50903a' }[time]; if (tint) { a.fillStyle = tint; a.fillRect(0, 0, 390, h + extra); }
  const dull = { cloud: '#4a566a48', rain: '#2c3a5470', snow: '#8fa3bc30' }[sky]; if (dull) { a.fillStyle = dull; a.fillRect(0, 0, 390, h + extra); }
  const edge = []; for (let s = -520; s < 420; s += 5) { const q = L.at(s, -wob(s)); if (q[0] > -12 && q[0] < 402 && q[1] < h + 12) edge.push(q); }
  return { canvas, kind, edge, side, line: L };
}

function tetrapod(a, x, y, z, turn, tone) {
  // Four stubby concrete legs around one body.
  const col = [['#8b929a', '#b9bdbd', '#d9d9d2'], ['#767e88', '#a2a7aa', '#c6c7c2']][tone];
  a.save(); a.translate(x, y); a.scale(z, z); a.rotate(turn);
  const legs = [[-2.5, 17], [-.6, 17], [1.57, 15]];
  for (const [r, l] of legs) stroke(a, '#1d2438', 14, 0, 0, Math.cos(r) * l, Math.sin(r) * l);
  for (const [r, l] of legs) {
    const x1 = Math.cos(r) * l, y1 = Math.sin(r) * l;
    stroke(a, col[0], 11, 0, 0, x1, y1); stroke(a, col[1], 6, -1.6, -1.8, x1 - 1.6, y1 - 1.8);
    arc(a, x1, y1, 5.6, 5.6, '#1d2438'); arc(a, x1, y1, 4.6, 4.6, col[2]); arc(a, x1 + .8, y1 + .9, 3, 3, col[1]);
  }
  arc(a, 0, -1, 6.4, 6.4, col[1]); arc(a, -1.2, -2.4, 3.6, 3.4, col[2]);
  a.restore();
}

function groundProps(a, kind, L, N, h, seas, manual, snowy) {
  const ink = '#1b2036', z = manual ? 1.5 : clamp(h / 640, .55, 1.1), put = (s, d, fn, k = 1) => { const [x, y] = L.at(s, d); a.save(); a.translate(x, y); a.scale(z * k, z * k); fn(); a.restore(); };
  const box = (x, y, w, t, c, edge = ink) => { a.fillStyle = edge; a.fillRect(x - 1, y - 1, w + 2, t + 2); a.fillStyle = c; a.fillRect(x, y, w, t); };
  // Positions along the edge that fall between two anglers.
  const gap = manual ? 90 : Math.hypot(crewSpot(h, 0).x - crewSpot(h, 1).x, crewSpot(h, 0).feet - crewSpot(h, 1).feet), s0 = manual ? 40 : L.along(crewSpot(h, 0).x, crewSpot(h, 0).feet);
  const mids = [-3.4, -2.5, -1.5, -.5, 1.3].map(k => s0 + k * gap);
  const corner = manual ? null : [30, h - 26 * z]; // lower left, clear of the anglers
  if (kind === 'quay') {
    for (const s of mids) {
      put(s + 12, -1, () => { arc(a, 0, 3, 7, 8.5, ink); arc(a, 0, 3, 5.6, 7, '#3a3d4d'); arc(a, 0, 3, 2.6, 3.6, '#10131f'); });
      put(s, 21, () => { arc(a, 0, 4, 11, 4.5, '#1b203688'); box(-5, -9, 10, 12, '#e2a92d'); a.fillStyle = '#f8d467'; a.fillRect(-4, -9, 3, 12); a.fillStyle = '#2d3040'; a.fillRect(-5, -4, 10, 3); arc(a, 0, -10, 9, 4.2, ink); arc(a, 0, -10.6, 7.8, 3.2, snowy ? '#eef6fd' : '#f2c044'); });
    }
    if (corner) { a.save(); a.translate(...corner); a.scale(z, z);
      for (const [x, y, c] of [[-24, -4, '#d9503f'], [8, -2, '#3b82c4'], [-9, -20, '#e8b23a']]) { box(x, y, 29, 15, c); a.fillStyle = '#ffffff30'; a.fillRect(x, y, 29, 3); a.fillStyle = '#0c123055'; for (let i = 3; i < 27; i += 6) a.fillRect(x + i, y + 6, 3, 6); }
      for (let i = 4; i > 0; i--) { arc(a, 62, 8, 4 + i * 3.4, 2 + i * 1.7, ink, 3.4); arc(a, 62, 8, 4 + i * 3.4, 2 + i * 1.7, i % 2 ? '#d8b984' : '#b8935f', 2); }
      a.restore(); }
  } else if (kind === 'pier') {
    const list = []; for (let s = -480; s < 330; s += 29 * z) { list.push([s, -6 + 5 * N.cell(s | 0, 1), 0]); list.push([s + 14 * z, 9 + 4 * N.cell(s | 0, 2), 1]); }
    list.map(([s, d, t]) => [...L.at(s, d), t, s]).sort((p, q) => p[1] - q[1]).forEach(([x, y, t, s]) => { if (x > -25 && x < 415 && y < h + 25) tetrapod(a, x, y, z * 1.12, (N.cell(s | 0, 3) - .5) * 2.2, t); });
    if (snowy) list.forEach(([s, d], i) => { if (i % 3 === 0) put(s, d, () => arc(a, 0, -5, 5, 2.4, '#eef6fd')); });
    if (corner) { a.save(); a.translate(corner[0] - 4, corner[1] + 8); a.scale(z, z);
      arc(a, 0, 3, 17, 6, '#1b203677'); poly(a, ink, -13, 3, -9, -40, 9, -40, 13, 3); poly(a, '#e4483c', -11, 2, -7.5, -39, 7.5, -39, 11, 2); poly(a, '#fff3e2', -10, -10, -8.8, -22, 8.8, -22, 10, -10); poly(a, '#ffffff44', -9, 2, -6, -39, -3, -39, -5, 2); box(-6, -51, 12, 10, '#ffe88a'); poly(a, ink, -10, -51, 0, -60, 10, -51); poly(a, '#c9372e', -8, -52, 0, -58.5, 8, -52); a.restore(); }
  } else if (kind === 'rock') {
    // Tide pools, barnacles and a cooler.
    for (const [s, d] of [[mids[1], 24], [mids[3], 21], [mids[4] + 14, 30]]) put(s, d, () => { arc(a, 0, 0, 13, 5, ink); arc(a, 0, .6, 11.6, 4, '#2f7fa8'); arc(a, -3, -.4, 5, 1.2, '#a6ecff'); });
    for (let i = 0; i < 46; i++) { const s = -430 + N.cell(i, 8) * 720, d = 5 + N.cell(i, 9) * 12, [x, y] = L.at(s, d - 4); arc(a, x, y, 1.7, 1.4, '#e9e2cf'); arc(a, x, y, .6, .5, '#4a4553'); }
    if (corner) { a.save(); a.translate(...corner); a.scale(z, z); arc(a, 2, 13, 22, 5, '#0d102288'); box(-17, -8, 36, 20, '#3a86c8'); box(-19, -13, 40, 7, '#f3f5f2'); a.fillStyle = '#ffffff44'; a.fillRect(-15, -6, 32, 3); stroke(a, ink, 3, -10, -14, 0, -23, 12, -14); a.restore(); }
  } else if (kind === 'sand') {
    for (let i = 0; i < 9; i++) { const s = -330 + N.cell(i, 8) * 560, d = 24 + N.cell(i, 9) * 120, c = ['#ffd9c9', '#fff4de', '#f0a68c'][i % 3]; put(s, d, () => { poly(a, '#7d5b3c', -5, 3, 0, -4.5, 5, 3); poly(a, c, -3.8, 2.2, 0, -3.4, 3.8, 2.2); stroke(a, '#a9745a', .7, 0, -2.4, 0, 2); }, .9); }
    put(mids[2] - 8, 30, () => { for (let i = 0; i < 5; i++) { const r = i * 1.257 - 1.57; stroke(a, '#9c3f2c', 4.4, 0, 0, Math.cos(r) * 7, Math.sin(r) * 5); } for (let i = 0; i < 5; i++) { const r = i * 1.257 - 1.57; stroke(a, '#f58055', 2.8, 0, 0, Math.cos(r) * 7, Math.sin(r) * 5); } });
    if (corner) { a.save(); a.translate(...corner); a.scale(z, z); arc(a, 6, 14, 25, 6, '#5b3b2266'); stroke(a, ink, 5, 2, 14, 2, -24); stroke(a, '#f4ead2', 2.6, 2, 14, 2, -24); for (let i = 0; i < 6; i++) poly(a, i % 2 ? '#fff6e4' : '#ef5a4c', 2, -47, -34 + i * 12, -21 + Math.abs(i - 2.5) * -.6, -22 + i * 12, -21 + Math.abs(i - 1.5) * -.6); stroke(a, ink, 1.6, -34, -22, 2, -48); stroke(a, ink, 1.6, 38, -22, 2, -48); box(18, 2, 15, 12, '#48b7d8'); a.restore(); }
  } else if (kind === 'river' || kind === 'deck') {
    const cols = ['#a08a5e', '#6fae4a', '#4a9147', '#c2923c'][seas], blade = (x, y, t, k) => { stroke(a, '#26351f88', 2.6, x, y, x + k * .3, y - t * .6, x + k, y - t); stroke(a, cols, 1.5, x, y, x + k * .3, y - t * .6, x + k, y - t); };
    if (kind === 'deck') for (const s of mids.flatMap(q => [q - gap * .25, q + gap * .25])) put(s, 0, () => { box(-4, -15, 8, 25, '#8a5532'); a.fillStyle = '#b9794a'; a.fillRect(-3, -15, 2.4, 25); arc(a, 0, -15, 5, 2.2, ink); arc(a, 0, -15.4, 4, 1.6, snowy ? '#f4faff' : '#dca468'); });
    if (!manual) { for (let i = 0; i < 44; i++) { const x = N.cell(i, 21) * 74 - 6, y = h + 6 - N.cell(i, 22) * 8, t = (24 + N.cell(i, 23) * 42) * z * (1 - x / 130), k = (N.cell(i, 24) - .5) * 20; blade(x, y, t, k); if (i % 5 === 0) stroke(a, seas === 0 ? '#e8d3ac' : '#8a5a34', 3.4, x + k, y - t, x + k * 1.1, y - t - 7); } }
    if (kind === 'river' && seas > 0) for (let i = 0; i < 16; i++) { const [x, y] = L.at(-300 + N.cell(i, 31) * 480, 44 + N.cell(i, 32) * 90); arc(a, x, y, 1.7, 1.7, ['', '#fff3b0', '#ffffff', '#ff9a5a'][seas]); }
  } else if (kind === 'boat') {
    const up = 21 * z, a0 = L.at(-520, 5), b0 = L.at(420, 5);
    for (const s of mids.flatMap(q => [q - gap * .02, q + gap * .5])) { const [x, y] = L.at(s, 5); stroke(a, ink, 4.6 * z, x, y, x, y - up); stroke(a, '#e9eef2', 2.6 * z, x, y, x, y - up); }
    for (const k of [1, .52]) { stroke(a, ink, 5 * z, a0[0], a0[1] - up * k, b0[0], b0[1] - up * k); stroke(a, '#c4ced8', 3.1 * z, a0[0], a0[1] - up * k, b0[0], b0[1] - up * k); stroke(a, '#ffffff', 1.2 * z, a0[0], a0[1] - up * k - .7, b0[0], b0[1] - up * k - .7); }
    if (corner) { a.save(); a.translate(...corner); a.scale(z, z); box(-26, -10, 46, 26, '#eef2f3'); box(-28, -15, 50, 8, '#cbd6df'); a.fillStyle = '#2f6fb0'; a.fillRect(-26, 2, 46, 4); arc(a, 48, 6, 13, 11, ink, 8); arc(a, 48, 6, 13, 11, '#fff7ea', 6); for (let i = 0; i < 4; i++) { a.beginPath(); a.ellipse(48, 6, 13, 11, 0, i * 1.571 + .5, i * 1.571 + 1.1); a.lineWidth = 6; a.strokeStyle = '#f0553f'; a.lineCap = 'butt'; a.stroke(); } a.restore(); }
  }
}

// Foam that comes and goes along the edge, livelier with higher waves.
function drawShore(a, t) {
  const e = ground.edge, k = ground.kind, sea = point().sea !== 'I', w = Number(wx(S.pt)?.wave) || .5, force = sea ? clamp(.6 + w * .35, .6, 1.7) : .35, light = slot() === 'n' ? .5 : 1;
  const { nx, ny } = ground.line;
  for (let r = 0; r < (sea ? 3 : 1); r++) {
    const beat = Math.sin(t * (k === 'sand' ? .9 : 1.35) - r * 1.1), out = (k === 'sand' ? 7 + 8 * beat : 3 + 2.4 * beat) * force + r * 5;
    a.globalAlpha = (.75 - r * .24) * (.72 + .28 * beat) * (sea ? 1 : .55) * light; a.strokeStyle = r ? '#c8f5ff' : '#ffffff'; a.lineWidth = (r ? 1.4 : k === 'sand' ? 3.4 : 2.6) * (sea ? 1 : .6);
    a.setLineDash(r ? [9, 7, 15, 6] : [22, 5, 9, 4]); a.lineDashOffset = r * 13 + t * 3; a.beginPath();
    e.forEach(([x, y], i) => { const q = out + Math.sin(i * .9 + t * 1.6 + r) * 1.8; a.lineTo(x - nx * q, y - ny * q); }); a.stroke();
  }
  a.setLineDash([]);
  // Waves breaking against rocks and tetrapods.
  if (sea && (k === 'rock' || k === 'pier')) for (let i = 0; i < 5; i++) {
    const c = (t * .34 + i * .37) % 1, j = Math.floor(e.length * ((i * .23 + Math.floor(t * .34 + i * .37) * .317) % 1)), q = e[j]; if (!q || c > .5) continue;
    for (let m = 0; m < 9; m++) { const [r1, r2, r3] = scatter[(i * 9 + m) % 200], v = c * 2, rise = (13 + r2 * 17) * force * 4 * v * (1 - v); a.globalAlpha = (1 - v) * .9; arc(a, q[0] - nx * 3 + (r1 - .5) * 26, q[1] - ny * 3 - rise * .6, 1 + r3 * 1.7, 1 + r3 * 1.7, '#f4ffff'); }
  }
  a.globalAlpha = 1;
}
