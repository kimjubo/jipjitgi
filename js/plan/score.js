// 평면 참고 점수. 순수 함수(DOM 없음). 법이나 심사 기준이 아니라 이 앱이 정한 잣대다. 다섯 갈래 × 20점 = 100점.
import { innerRect } from '../drawings/plan-parts.js';
import { links, trueFace } from './advice.js';
import { overlap } from './geom.js';
const KO = { S: '남쪽', E: '동쪽', W: '서쪽', N: '북쪽' }, SUN = { S: 1, E: .8, W: .6, N: .35 }, SLEEP = ['bed', 'master'], WET = ['bath', 'kitchen', 'utility', 'boiler'];
const clamp = v => Math.max(0, Math.min(1, v)), names = rs => rs.slice(0, 3).map(r => r.name).join(', ') + (rs.length > 3 ? ` 외 ${rs.length - 3}` : '');
export const SCORE_NOTE = '법 기준이나 심사 점수가 아니야. 이 앱이 정한 잣대로 안끼리 견줘 보라고 매긴 참고 점수야.';

/** → {total, parts:[{id, name, score, max:20, good:[글], bad:[글]}]} */
export function scorePlan(project, d) {
  const north = project.site?.north || 0, fs = d.floors.filter(f => f.rooms.length), gs = new Map(fs.map(f => [f, links(f)])), rooms = fs.flatMap(f => f.rooms.map(r => ({ ...r, f }))), of = (...t) => rooms.filter(r => t.includes(r.type)), parts = [];
  const add = (id, name, rate, good, bad) => parts.push({ id, name, max: 20, score: Math.round(20 * clamp(Number.isFinite(rate) ? rate : 0)), good: good.filter(Boolean), bad: bad.filter(Boolean) });

  { // 1. 채광 방향: 방마다 가장 좋은 창 방향. 거실 3배, 안방 2배로 친다
    const list = of('living', 'master', 'bed', 'study', 'kitchen').map(r => { const faces = r.f.walls.filter(w => w.ext && w.rooms.includes(r.id) && w.openings.some(o => o.kind === 'window' && o.w * o.h >= .5e6)).map(w => trueFace(w.face, north)); return { r, best: faces.sort((a, b) => SUN[b] - SUN[a])[0], k: r.type === 'living' ? 3 : r.type === 'master' ? 2 : 1 }; });
    const sum = list.reduce((s, v) => s + v.k, 0), S = list.filter(v => v.best === 'S').map(v => v.r), dark = list.filter(v => !v.best).map(v => v.r), N = list.filter(v => v.best === 'N').map(v => v.r), W = list.filter(v => v.best === 'W').map(v => v.r);
    add('sun', '채광 방향', list.reduce((s, v) => s + v.k * (SUN[v.best] || 0), 0) / sum, [S.length && `남쪽 창: ${names(S)}`], [!list.length && '방이 없어', dark.length && `큰 창이 없어: ${names(dark)}`, N.length && `북쪽 창뿐이야: ${names(N)}`, W.length && `서쪽 창이라 여름 오후에 더워: ${names(W)}`]);
  }
  { // 2. 동선: 현관→거실 10점, 물 쓰는 방 모임 6점, 주방↔다용도실 4점
    const f = fs[0], g = f && gs.get(f), en = f?.rooms.find(r => r.type === 'entry'), good = [], bad = []; let a = 0;
    if (en) { const dist = new Map([[en.id, 0]]), q = [en.id]; while (q.length) { const id = q.shift(); for (const l of g.get(id) || []) if (l.to !== 'out' && !dist.has(l.to)) { dist.set(l.to, dist.get(id) + 1); q.push(l.to); } }
      const lv = f.rooms.filter(r => r.type === 'living' || r.type === 'kitchen').map(r => dist.get(r.id)).filter(v => v != null), n = lv.length ? Math.min(...lv) : null; a = n == null ? 0 : n <= 2 ? 10 : n === 3 ? 6 : 3;
      n == null ? bad.push('현관에서 거실·주방으로 가는 길이 없어') : n <= 2 ? good.push(n === 1 ? '현관에서 거실·주방이 바로 이어져' : '현관에서 한 칸만 지나면 거실·주방') : bad.push(`현관에서 거실·주방까지 ${n - 1}칸을 지나야 해`); } else bad.push('현관이 없어');
    const wet = of(...WET), touch = (p, r) => p.f === r.f ? Math.max(0, Math.max(p.x, r.x) - Math.min(p.x + p.w, r.x + r.w)) + Math.max(0, Math.max(p.y, r.y) - Math.min(p.y + p.h, r.y + r.h)) < 1 : Math.abs(p.f.index - r.f.index) === 1 && overlap(p, r), lone = wet.filter(p => !wet.some(r => r !== p && touch(p, r)));
    const b = wet.length ? 6 * (1 - (wet.length > 1 ? lone.length / wet.length : 0)) : 0; if (wet.length > 1) lone.length ? bad.push(`물 쓰는 방에서 떨어져 배관이 길어져: ${names(lone)}`) : good.push('물 쓰는 방이 서로 붙어 있어'); if (!wet.length) bad.push('물 쓰는 방이 없어');
    const ut = of('utility'), c = ut.some(u => gs.get(u.f).get(u.id).some(l => u.f.rooms.find(r => r.id === l.to)?.type === 'kitchen')) ? 4 : 0; c ? good.push('주방에서 다용도실로 바로 가') : bad.push(ut.length ? '주방에서 다용도실로 바로 못 가' : '다용도실이 없어');
    add('flow', '동선', (a + b + c) / 20, good, bad);
  }
  { // 3. 사생활: 침실 문이 어디로 열리나 10점, 손님 욕실 5점, 욕실 문 앞 5점
    const good = [], bad = [], sl = of(...SLEEP), to = r => gs.get(r.f).get(r.id).map(l => r.f.rooms.find(q => q.id === l.to)).filter(Boolean), main = r => to(r).filter(q => !['bath', 'dress', 'storage', 'utility'].includes(q.type)); let a = 0;
    const quiet = [], open = []; for (const r of sl) { const m = main(r); if (m.length && m.every(q => ['hall', 'stairs', 'lift'].includes(q.type))) { a += 1; quiet.push(r); } else if (m.length && !m.some(q => q.type === 'entry' || SLEEP.includes(q.type))) { a += .5; open.push(r); } else bad.push(`${r.name} 문이 ${m[0] ? `${m[0].name} 쪽으로 바로 열려` : '안 보여'}`); }
    a = sl.length ? a / sl.length * 10 : 0; if (!sl.length) bad.push('침실이 없어'); if (quiet.length) good.push(`복도로 문이 나서 조용해: ${names(quiet)}`); if (open.length) bad.push(`문을 열면 거실·주방이 바로 보여: ${names(open)}`);
    const baths = of('bath'), guest = baths.filter(r => to(r).some(q => !SLEEP.includes(q.type) && q.type !== 'dress')), b = guest.length ? 5 : 0; b ? good.push('손님이 침실을 안 지나고 욕실에 가') : bad.push('손님이 쓸 욕실이 따로 없어');
    const seen = guest.filter(r => to(r).some(q => ['living', 'kitchen'].includes(q.type))), c = guest.length ? 5 * (1 - seen.length / guest.length) : 0; if (seen.length) bad.push(`거실·주방에서 문이 바로 보여: ${names(seen)}`);
    add('privacy', '사생활', (a + b + c) / 20, good, bad);
  }
  { // 4. 복도 낭비: 5% 까지 만점, 17%면 0점
    const hall = of('hall').reduce((s, r) => s + r.area, 0), all = d.areas.gross, p = all ? hall / all : 1, t = `복도가 전체의 ${Math.round(p * 100)}%`; add('hall', '복도 낭비', 1 - (p - .05) / .12, [all && p <= .1 && (hall ? t : '복도가 따로 없어')], [!all ? '방이 없어' : p > .1 && t + '. 지나다니기만 하는 자리야']);
  }
  { // 5. 방 비례: 안치수 긴 쪽÷짧은 쪽. 1.5까지 만점, 2.5면 0점. 넓은 방일수록 크게 친다
    const list = of('living', 'master', 'bed', 'study').map(r => { const I = innerRect(r, r.f), a = Math.min(I.w, I.h), b = Math.max(I.w, I.h); return { r, q: a > 0 ? b / a : 9 }; }), sum = list.reduce((s, v) => s + v.r.area, 0), long = list.filter(v => v.q > 1.7);
    add('shape', '방 비례', list.reduce((s, v) => s + v.r.area * clamp(1 - (v.q - 1.5)), 0) / sum, [list.length && !long.length && '방이 네모반듯해서 가구 놓기 쉬워'], [!list.length && '방이 없어', long.length && `길쭉해서 가구 놓기 어려워: ${long.slice(0, 3).map(v => `${v.r.name}(${v.q.toFixed(1)}배)`).join(', ')}`]);
  }
  return { total: parts.reduce((s, p) => s + p.score, 0), parts };
}
export const roomCount = d => { const r = d.floors.flatMap(f => f.rooms), c = (...t) => r.filter(q => t.includes(q.type)).length; return { rooms: c('bed', 'master', 'study'), baths: c('bath'), dress: c('dress'), study: c('study'), utility: c('utility'), storage: c('storage') }; };
