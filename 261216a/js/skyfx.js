// Real weather in the scene: clear, cloud, rain or snow (point_weather.sky from the KMA data, see js/weather.js).
const SKY_NAME = { clear: '맑음', cloud: '흐림', rain: '비', snow: '눈' }, SKY_ICON = { clear: '☀️', cloud: '☁️', rain: '🌧️', snow: '❄️' };
const skyKnown = p => { const w = wx(p.id); return !!(w && SKY_NAME[w.sky] && !(Date.parse(w.observed_at) < Date.now() - 6 * 3600e3)); };
const skyOf = p => skyKnown(p) ? wx(p.id).sky : 'clear';
const skyLabel = p => skyKnown(p) ? (skyOf(p) === 'clear' && slot() === 'n' ? '🌙' : SKY_ICON[skyOf(p)]) + ' ' + SKY_NAME[skyOf(p)] : '';

// Snow is only shown while it really snows. The painted winter scenery is full of snow, so it is used for snowy
// weather (in any season); other winter days use the autumn scenery with its leaves turned to dry winter browns.
const barePanels = {};
// Red things that are not leaves, in panel pixels: [x0, y0, x1, y1] per backdrop.
const KEEP_RED = { 0: [[122, 126, 640, 205], [130, 205, 640, 320], [435, 0, 500, 84]], 1: [[285, 20, 362, 320], [160, 126, 212, 162]] };
function backdropPanel(seas, id, sky) {
  const im = backdrops[sky === 'snow' ? 0 : seas === 0 ? 3 : seas], pw = im.naturalWidth / 2, ph = im.naturalHeight / 4, sx = (id % 2) * pw + 3, sy = Math.floor(id / 2) * ph + 3, w = Math.floor(pw - 6), h = Math.floor(ph - 6);
  if (seas !== 0 || sky === 'snow') return [im, sx, sy, w, h];
  if (!barePanels[id]) {
    const c = surf(w, h), a = c.getContext('2d', { willReadFrequently: true }); a.drawImage(im, sx, sy, w, h, 0, 0, w, h);
    const src = a.getImageData(0, 0, w, h), d = src.data, keep = KEEP_RED[id] || [];
    if (!d[3]) { setTimeout(() => { lastBg = ''; }, 300); return [im, sx, sy, w, h]; } // 그림이 아직 풀리지 않아 빈칸이면 저장하지 않고 잠시 뒤 다시 그림
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4, r = d[k], g = d[k + 1], b = d[k + 2], m = clamp((r - b - 34) / 60, 0, 1) * .84;
      if (!m || keep.some(q => x >= q[0] && y >= q[1] && x < q[2] && y < q[3])) continue;
      const l = (r * .36 + g * .52 + b * .12) * .86 + 10;
      d[k] = r + (l * 1.1 - r) * m; d[k + 1] = g + (l * .97 - g) * m; d[k + 2] = b + (l * .78 - b) * m;
    }
    a.putImageData(src, 0, 0); barePanels[id] = c;
  }
  return [barePanels[id], 0, 0, w, h];
}

// Colours of the still scenery (called once by terrain()).
function skyTint(a, w, h, hm, sky, time) {
  if (sky === 'clear') {
    if (time === 'n') return;
    const g = a.createRadialGradient(w * .8, hm * .1, 4, w * .8, hm * .1, hm * 1.15);
    g.addColorStop(0, '#fff6d0cc'); g.addColorStop(.18, '#ffe9a855'); g.addColorStop(1, '#ffe9a800');
    a.save(); a.globalCompositeOperation = 'screen'; a.fillStyle = g; a.fillRect(0, 0, w, h); a.restore(); return;
  }
  const v = { cloud: [.62, '#8f9db0', '#a9b4c1', .8, '#5a687c', .3], rain: [.62, '#64738a', '#8d9bae', .84, '#4d5d7c', .4], snow: [.6, '#a7b4c6', '#d3dce6', .8, '#8c9db4', .24] }[sky];
  a.save();
  a.globalCompositeOperation = 'saturation'; a.globalAlpha = v[0]; a.fillStyle = '#808080'; a.fillRect(0, 0, w, h);
  a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1;
  const g = a.createLinearGradient(0, 0, 0, hm * .8), hex = x => Math.round(x * 255).toString(16).padStart(2, '0');
  g.addColorStop(0, v[1] + hex(v[3])); g.addColorStop(.45, v[2] + hex(v[3] * .55)); g.addColorStop(1, v[2] + '14');
  a.fillStyle = g; a.fillRect(0, 0, w, hm * .8);
  a.globalCompositeOperation = 'multiply'; a.globalAlpha = v[5]; a.fillStyle = v[4]; a.fillRect(0, 0, w, h);
  a.restore();
}

let cloudSet = null, cloudKey = '';
function clouds(sky, time) {
  const key = sky + time; if (cloudKey === key) return cloudSet; cloudKey = key;
  const base = { cloud: ['#8492a7', '#9aa7b8', '#b4bfcc'], rain: ['#56637a', '#66738a', '#7a879c'], snow: ['#9dabbe', '#b5c1cf', '#d0dae4'] }[sky], night = time === 'n' ? .55 : time === 'y' ? 0 : .2;
  cloudSet = [0, 1, 2].map(n => {
    const r = rnd(91 + n * 17), c = surf(150, 46), a = c.getContext('2d'), puffs = Array.from({ length: 34 }, () => { const x = .08 + r() * .84; return [x * 150, 33 - Math.sin(x * 3.14) * r() * 22, 4 + Math.sin(x * 3.14) * 7 * r()]; });
    const col = base.map(q => mix(q, '#101a3c', night)), blob = (x, y, q) => { a.beginPath(); a.ellipse(x, y, q * 1.4, q, 0, 0, 7); a.fill(); };
    a.fillStyle = col[1]; for (const q of puffs) blob(...q);
    a.globalCompositeOperation = 'source-atop'; const v = a.createLinearGradient(0, 6, 0, 40); v.addColorStop(0, col[2]); v.addColorStop(1, col[0]); a.fillStyle = v; a.fillRect(0, 0, 150, 46);
    a.globalAlpha = .28; a.fillStyle = col[2]; for (const [x, y, q] of puffs) if (q > 6) blob(x - 1, y - q * .35, q * .55); a.globalAlpha = 1;
    a.globalCompositeOperation = 'destination-out'; const g = a.createLinearGradient(0, 28, 0, 44); g.addColorStop(0, '#0000'); g.addColorStop(1, '#000'); a.fillStyle = g; a.fillRect(0, 28, 150, 18);
    return c;
  });
  return cloudSet;
}

// Moving clouds behind everything, and rain rings on the water.
function skyBehind(a, h, wy, t, sky) {
  if (sky === 'clear') return;
  const wind = clamp(Number(wx(S.pt)?.wind) || 3, 1, 14), set = clouds(sky, slot()), hm = wy / .76;
  a.save(); a.beginPath(); a.rect(0, 0, 390, hm * .55); a.clip(); a.imageSmoothingEnabled = false;
  for (let i = 0; i < 9; i++) {
    const far = i % 3, z = (1.25 + far * .35) * hm / 270, w = 150 * z, x = ((scatter[i][0] * 640 + t * (1.2 + wind * .35) * (.6 + far * .3)) % (430 + w)) - w;
    a.globalAlpha = .9 - far * .12; a.drawImage(set[i % 3], x, hm * (-.07 + .055 * (i % 5)) - 6, w, 46 * z);
  }
  a.restore();
  if (sky === 'rain') for (let i = 0; i < 46; i++) {
    const [q, r, s, m] = scatter[(i + Math.floor(t * 1.4 + m0(i)) * 7) % 250], n = (t * 1.4 + m0(i)) % 1, y = wy + 4 + (h - wy) * r, k = .5 + r;
    a.globalAlpha = (1 - n) * .6; arc(a, q * 390, y, (1 + n * 8) * k, (.5 + n * 2.6) * k, '#d8f2ff', .9);
    if (n < .25) stroke(a, '#eefaff', 1, q * 390, y, q * 390, y - 5 * k);
  }
  a.globalAlpha = 1;
}
const m0 = i => (i * .6180339) % 1;

// Rain and snow in front of everything.
function skyFront(a, h, t, sky) {
  if (sky !== 'rain' && sky !== 'snow') return;
  const wind = clamp(Number(wx(S.pt)?.wind) || 3, 0, 14);
  if (sky === 'rain') {
    a.strokeStyle = '#d5eaff';
    for (let i = 0; i < 150; i++) {
      const [q, r, s] = scatter[i], near = i % 3, len = 9 + near * 6 + s * 5, sp = 420 + near * 170, y = ((r * h + t * sp) % (h + 40)) - 20, slant = -(1 + wind) * .035, x = (((q * 460 + y * slant - t * 6) % 430) + 430) % 430 - 20;
      a.globalAlpha = .3 + near * .17; a.lineWidth = .8 + near * .4; a.beginPath(); a.moveTo(x, y); a.lineTo(x + len * slant, y + len); a.stroke();
    }
    for (let i = 0; i < 26; i++) {
      const n = (t * 2.6 + m0(i)) % 1, [q, r] = scatter[(i * 3 + Math.floor(t * 2.6 + m0(i)) * 11) % 250], x = q * 390, y = h * (.5 + r * .5); if (ground.side(x, y) < 4) continue;
      a.globalAlpha = (1 - n) * .75; for (const e of [-1, 1]) arc(a, x + e * (1 + n * 5), y - 7 * n * (1 - n) * 2, .9, .9, '#e8f6ff');
    }
  } else for (let i = 0; i < 150; i++) {
    const [q, r, s, m] = scatter[i], near = i % 3, z = 1 + near * .75 + s * .7, y = ((r * h + t * (20 + near * 15 + s * 9)) % (h + 12)) - 6, x = (((q * 420 - t * (3 + wind * 2.2) * (.6 + near * .3) + Math.sin(t * .9 + m * 20) * 9) % 410) + 410) % 410 - 10;
    a.globalAlpha = .5 + near * .2; arc(a, x, y, z, z, '#ffffff');
  }
  a.globalAlpha = 1;
}
