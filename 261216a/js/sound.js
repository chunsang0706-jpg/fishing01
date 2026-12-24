// Sound of the place (waves, river, rain, wind, birds), the reel, and vibration while reeling in manual mode.
// Everything is synthesized with Web Audio, so there are no sound files. Shares S, phase, point() ... with game.html.
let soundReady = false, amb = null; // browsers allow sound only after the first touch
const canVibrate = () => typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;

function noiseBuffer(ac, sec) {
  const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0), n = Math.floor(ac.sampleRate * .3);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * Math.sqrt(k) + d[d.length - n + i] * Math.sqrt(1 - k); }
  return b;
}
// One second of reel clicks: a ratchet of short metallic ticks. Played faster it becomes the "지이익" of a running drag.
function reelBuffer(ac) {
  const r = ac.sampleRate, b = ac.createBuffer(1, r, r), d = b.getChannelData(0), n = 24;
  for (let j = 0; j < n; j++) { const at = Math.floor(j * r / n), loud = j % 2 ? .75 : 1; for (let i = 0; i < r * .028; i++) { const t = i / r; d[at + i] += loud * (Math.exp(-t * 420) * (Math.random() * 2 - 1) * .7 + Math.exp(-t * 230) * (Math.sin(t * 6.283 * 3350) * .42 + Math.sin(t * 6.283 * 5200) * .25)); } }
  return b;
}
function buildSound() {
  const ac = audioCtx, noise = noiseBuffer(ac, 6), master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
  const layer = (type, freq, q, rate = 1) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(0, Math.random() * 5); return { f: f.frequency, g: g.gain }; };
  const reel = ac.createBufferSource(), rg = ac.createGain(); reel.buffer = reelBuffer(ac); reel.loop = true; rg.gain.value = 0; reel.connect(rg).connect(ac.destination); reel.start();
  const hum = ac.createOscillator(), hf = ac.createBiquadFilter(), hg = ac.createGain(); hum.type = 'sawtooth'; hum.frequency.value = 46; hf.type = 'lowpass'; hf.frequency.value = 150; hg.gain.value = 0; hum.connect(hf).connect(hg).connect(master); hum.start();
  amb = { master: master.gain, bus: master, noise, wave: layer('lowpass', 520, .3, .8), wave2: layer('lowpass', 780, .3, .93), foam: layer('bandpass', 2600, .5), stream: layer('bandpass', 950, .8), brook: layer('bandpass', 2100, 1.4, 1.1), rain: layer('highpass', 2400, .3), patter: layer('bandpass', 720, .6), wind: layer('bandpass', 380, 2.2, .7), engine: hg.gain, reel: rg.gain, reelRate: reel.playbackRate, bird: 0 };
}
function wakeSound() {
  soundReady = true;
  if (!S.sound) return;
  try { audioCtx ??= new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state !== 'running') audioCtx.resume(); if (!amb) buildSound(); } catch {}
}
for (const v of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(v, wakeSound, { capture: true, passive: true });

// A burst of water, or the slap of a fish on the ground.
function splashSound(level = .16, freq = 1500, len = .5) {
  if (!S.sound || !amb || audioCtx.state !== 'running') return;
  const ac = audioCtx, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
  s.buffer = amb.noise; f.type = 'bandpass'; f.Q.value = .6; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * .35, t + len);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(level, t + .018); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(f).connect(g).connect(ac.destination); s.start(t, Math.random() * 5, len + .05);
}
function chirp(list, level, type = 'sine') {
  const ac = audioCtx; let t = ac.currentTime + .05;
  for (const [f0, f1, len, gap] of list) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(level, t + len * .25); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(amb.bus); o.start(t); o.stop(t + len + .02); t += len + gap; }
}

// What the reel is doing: 0 none, otherwise [volume, speed].
function reelState() {
  if (S.genre === 'D' || paused) return null; // the pole for 민물 대낚시 has no reel
  const age = clock - enter;
  if (phase === 'fight' && fightData) return reeling ? [.2, fightData.ten > fightData.hi ? 1.9 : 1 + fightData.ten / 160] : fightData.ten > fightData.lo && Math.sin(age * 2.12 + fightData.seed) > .35 ? [.12, 2.5] : null;
  if (phase === 'fight') return Math.sin(age * 4.1) > .2 ? [.13, 2.5] : [.17, 1.15];
  if (phase === 'haul' && age < HAUL_TIME * .42) return [.2, 1.5];
  return null;
}
let lastPulse = 0, pulsing = false;
function soundTick() {
  // Vibration: pulses that grow with the line tension while the reel button is held in manual mode.
  const turn = reeling && phase === 'fight' && fightData && !paused && !document.hidden && S.vib && canVibrate(), now = performance.now();
  if (turn && now - lastPulse > 170) { lastPulse = now; pulsing = true; navigator.vibrate(Math.round(fightData.ten >= 90 ? 130 : 22 + fightData.ten * .6)); }
  else if (!turn && pulsing) { pulsing = false; navigator.vibrate(0); }
  if (!amb) return;
  const ac = audioCtx, t = ac.currentTime, to = (p, v, k = .25) => p.setTargetAtTime(v, t, k), on = S.sound && !document.hidden;
  to(amb.master, on ? paused ? .35 : 1 : 0, .15);
  const r = on ? reelState() : null; to(amb.reel, r ? r[0] : 0, .025); if (r) to(amb.reelRate, r[1], .04);
  if (!on) return;
  const p = point(), kind = groundKind(p), sea = p.sea !== 'I', sky = skyOf(p), w = wx(p.id) || {}, high = sea ? clamp(.55 + (Number(w.wave) || .6) * .4, .55, 1.6) : 0, wind = Number(w.wind) || 0;
  // Two sets of waves that roll in every 6-9 seconds, each ending in hissing foam.
  const roll = (len, off) => { const q = ((t + off) % len) / len; return q < .38 ? (q / .38) ** 2 : ((1 - q) / .62) ** 1.7; }, a = roll(7.3, 0), b = roll(9.1, 3.4), near = { sand: 1.15, rock: 1.1, pier: 1, quay: .62, boat: .7 }[kind] || 0;
  to(amb.wave.g, high * near * (.1 + .34 * a)); to(amb.wave2.g, high * near * (.04 + .26 * b)); to(amb.foam.g, high * near * (.006 + .05 * roll(7.3, -1.1) + .035 * roll(9.1, 2.2)));
  to(amb.stream.g, kind === 'river' ? .06 + .012 * Math.sin(t * 2.3) : kind === 'deck' ? .014 + .01 * a : 0); to(amb.brook.g, kind === 'river' ? .022 + .012 * Math.sin(t * 5.1) * Math.sin(t * 1.7) : 0);
  to(amb.rain.g, sky === 'rain' ? .075 + .012 * Math.sin(t * .7) : 0); to(amb.patter.g, sky === 'rain' ? .075 : 0);
  const gust = sky === 'snow' ? .1 : wind > 7 ? clamp((wind - 6) * .016, 0, .12) : 0; to(amb.wind.g, gust * (.55 + .45 * Math.sin(t * .55) * Math.sin(t * .23 + 1)), .5); to(amb.wind.f, 380 + 130 * Math.sin(t * .4), .5);
  to(amb.engine, kind === 'boat' ? .02 : 0);
  if (sky === 'rain' && Math.random() < .3) chirp([[900 + Math.random() * 1500, 500, .03, 0]], .012);
  if (t > amb.bird) {
    const first = !amb.bird; amb.bird = t + 11 + Math.random() * 16;
    if (!first && slot() !== 'n' && sky !== 'rain' && sky !== 'snow') {
      if (sea) chirp(Array.from({ length: 2 + Math.floor(Math.random() * 3) }, () => [1250 + Math.random() * 250, 800, .26, .1]), .022, 'triangle');
      else chirp(Array.from({ length: 3 + Math.floor(Math.random() * 4) }, () => [3100 + Math.random() * 900, 4300 - Math.random() * 1500, .07, .06]), .016);
    }
  }
}
addEventListener('DOMContentLoaded', () => setInterval(soundTick, 110)); // game.html's own script must have run first
document.addEventListener('visibilitychange', () => { if (audioCtx) document.hidden ? audioCtx.suspend() : S.sound && soundReady && audioCtx.resume(); });
