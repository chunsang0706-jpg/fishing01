// 규칙·서버 테스트용 저장본
import * as m from '../supabase/functions/auto-fish/core.js';
export const T0 = Date.parse('2026-12-29T03:00:00Z');
export const SID = '11111111-1111-4111-8111-111111111111';
export function save(over = {}) {
  const K = m.DB.gear, base = k => K[k].filter(a => !a.tier).map(a => a.id), s = { nick: '테스트', gender: 'f', pt: 'river0', genre: 'D', mode: 'auto', lv: 1, xp: 0, gold: 5000, sets: {}, own: { rod: base('rod'), reel: base('reel'), line: [0], cool: [0] }, cool: 0, inv: {}, bag: [], tank: [], dex: {}, log: [], count: 0, serial: 0, points: {}, tasks: {}, daily: '', cast: 0, miss: 0, fails: {}, live: [], qty: {}, lay: {}, played: 0, auto: { sid: SID, seed: 'seed', seq: 0, t: T0, on: true, v: m.RULES } };
  for (const g in m.GENRES) for (const w of m.GENRES[g].water) { const b = K.bait.find(a => a.water === w && a.g.includes(g)); s.sets[m.setKey(g, w)] = { rod: K.rod.find(a => !a.tier && a.fit === g).id, reel: (K.reel.find(a => !a.tier && a.size === (m.GENRES[g].reels || 's')[0])).id, line: 0, bait: b.id }; s.inv[b.id] = 1e6; }
  return Object.assign(s, over);
}
