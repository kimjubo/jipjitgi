// 성적표 계산. 새 잣대를 만들지 않고 법규·점수·단열·비용 엔진 값을 불러 모은다. 순수 함수(DOM 없음).
import { innerRect } from '../drawings/plan-parts.js';
import { trueFace } from './advice.js';
import { checkRules, permitPath } from '../engine/rules.js';
import { checkEnergy } from '../engine/energy.js';
import { computeCost } from '../engine/cost.js';
const safe = (name, fn, no) => { try { return fn(); } catch (e) { console.warn('성적표: ' + name + ' 계산 실패', e); return no; } };
const tally = L => ({ list: L, bad: L.filter(r => r.status === 'fail'), warn: L.filter(r => r.status === 'warn'), info: L.filter(r => r.status === 'info'), ok: L.filter(r => r.status === 'ok') });
/** → {rooms, use, hall, south, light, law, permit, fire, exits, energy, cost} */
export function buildReport(p, d) {
  const rooms = d.floors.flatMap(f => f.rooms.filter(r => r.type !== 'void').map(r => { const I = innerRect(r, f); return { floor: f.name, id: r.id, fi: f.index, name: r.name, type: r.type, w: I.w, h: I.h, area: I.w * I.h / 1e6 }; }));
  const gross = d.areas.gross, sum = L => L.reduce((s, r) => s + r.area, 0), north = p.site.north || 0;
  const wins = d.floors.flatMap(f => f.walls.filter(w => w.ext).flatMap(w => w.openings.filter(o => o.kind === 'window').map(o => ({ a: o.w * o.h, s: trueFace(w.face, north) === 'S' })))), glass = wins.reduce((s, w) => s + w.a, 0);
  const all = safe('법규', () => checkRules(p, d), []), isFire = r => r.id === 'smoke', light = all.filter(r => /^light-/.test(r.id));
  return { rooms, use: gross ? sum(rooms) / gross : 0, hall: gross ? sum(rooms.filter(r => r.type === 'hall')) / gross : 0, south: glass ? wins.filter(w => w.s).reduce((s, w) => s + w.a, 0) / glass : 0,
    light: { n: light.length, ok: light.filter(r => r.status === 'ok').length }, law: tally(all.filter(r => !isFire(r))), permit: safe('신고·허가', () => permitPath(p, d), null), fire: all.filter(isFire),
    exits: d.floors[0] ? d.floors[0].walls.filter(w => w.ext).flatMap(w => w.openings).filter(o => o.kind === 'door').length : 0, energy: tally(safe('단열', () => checkEnergy(p, d), [])), cost: safe('비용', () => computeCost(p, d), null), budget: +p.ext?.start?.answers?.budget || 0 };
}
