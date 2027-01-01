// 공종 부딪힘 계산부(DOM 없음). 우리 집에 맞는 항목 고르기, 언제까지, 모델로 바로 아는 것(자동 점검).
// 콘센트·스위치·보일러는 앱 전기·설비 도면의 자동 배치, 가구는 앱 평면의 자동 배치 자리다. 실제 자리가 아니니 화면에서 꼭 그렇게 말한다.
import { fmt } from '../core/ui.js';
import { STAGES, stageOf } from '../data/stages.js';
import { CLASHES } from '../data/clash.js';
import { elecModel } from '../drawings/sys/elec.js';
import { openingsOf, inner } from '../drawings/sys/base.js';
import { furnish, doorSwing } from '../drawings/plan-parts.js';
import { swingBox } from '../plan/advice.js';
import { bld } from '../drawings/units.js';
import { isComplex } from '../data/uses.js';

const mm = v => fmt.n(Math.round(v / 10) * 10) + 'mm', hz = side => side === 'N' || side === 'S', name = (d, f, r) => (d.floors.length > 1 ? f.name + ' ' : '') + r.name;
let unitOf = null; const unitName = (d, r) => { const u = unitOf?.get(r.id); return u ? u.name + ' ' : ''; }; // 여러 집이면 호수를 앞에 붙인다
const FURN = { bed: '침대', sofa: '소파', hanger: '붙박이 옷장', shelf: '선반', shoe: '신발장' };

/** 문짝을 90도로 열어 옆벽에 붙거나, 180도로 젖혀 같은 벽에 붙을 때 벽 앞을 가리는 구간 [{side, a, b}] (벽 따라 좌표 mm) */
export function leafCover(floor, w, o) {
  if (!swingBox(o, w, floor)) return []; const { v, h, into } = doorSwing(o, w, floor), room = floor.rooms.find(r => r.id === into); if (!room) return [];
  const b = inner(floor, room), H = w.dir === 'h', c = H ? o.x : o.y, hinge = c + h * o.w / 2, own = H ? (v > 0 ? 'N' : 'S') : (v > 0 ? 'W' : 'E'), near = H ? (v > 0 ? b.y : b.y + b.h) : (v > 0 ? b.x : b.x + b.w), out = [];
  const edge = H ? (h < 0 ? b.x : b.x + b.w) : (h < 0 ? b.y : b.y + b.h), gap = Math.abs(hinge - edge);
  if (gap < o.w) out.push({ room: into, side: H ? (h < 0 ? 'W' : 'E') : (h < 0 ? 'N' : 'S'), a: Math.min(near, near + v * o.w), b: Math.max(near, near + v * o.w) }); // 옆벽이 가까우면 거기까지만 열린다
  else out.push({ room: into, side: own, a: Math.min(hinge, hinge + h * o.w), b: Math.max(hinge, hinge + h * o.w) });
  return out;
}
const along = q => hz(q.side) ? q.x : q.y;

const AUTO = {
  /** 스위치가 열린 문짝 뒤에 있나 */
  switch(p, d, E) {
    const hits = E.floors.flatMap(m => { const cover = m.floor.walls.flatMap(w => w.openings.flatMap(o => leafCover(m.floor, w, o)));
      return m.switches.filter(s => cover.some(c => c.room === s.room.id && c.side === s.side && along(s) > c.a - 60 && along(s) < c.b + 60)).map(s => `${name(d, m.floor, s.of)} 스위치가 ${s.room.name} 쪽 열린 문 뒤에 있어`); });
    return { hits, ok: '열린 문 뒤로 숨는 스위치가 없어' };
  },
  /** 벽 콘센트가 가구 뒤에 있나. 이름 붙은 것(냉장고 등)은 일부러 그 자리에 둔 것이라 뺀다 */
  outlet(p, d, E) {
    const hits = E.floors.flatMap(m => m.floor.rooms.flatMap(r => { const items = furnish(r, m.floor, p).items.filter(i => FURN[i.kind]), I = inner(m.floor, r);
      return m.outlets.filter(o => o.room.id === r.id && !o.name && !o.outdoor && o.h < 800).flatMap(o => { const u = along(o) - (hz(o.side) ? I.x : I.y), on = items.find(i => { const B = i.box, near = 60; return hz(o.side) ? o.x > B.x && o.x < B.x + B.w && Math.min(Math.abs(B.y - o.y), Math.abs(B.y + B.h - o.y)) < near : o.y > B.y && o.y < B.y + B.h && Math.min(Math.abs(B.x - o.x), Math.abs(B.x + B.w - o.x)) < near; });
        return on ? [`${name(d, m.floor, r)} ${{ N: '북', S: '남', W: '서', E: '동' }[o.side]}쪽 벽 콘센트(${hz(o.side) ? '서' : '북'}쪽 모서리에서 ${mm(u)})가 ${FURN[on.kind]} 뒤야`] : []; }); }));
    return { hits, ok: '큰 가구 뒤로 숨는 콘센트가 없어' };
  },
  /** 스위치 옆 창·문틀까지 남는 벽 */
  window(p, d, E) {
    const hits = E.floors.flatMap(m => m.switches.flatMap(s => { const q = openingsOf(m.floor, s.room).filter(x => x.side === s.side).map(x => ({ x, gap: Math.abs((hz(s.side) ? x.c[0] : x.c[1]) - along(s)) - x.o.w / 2 })).sort((a, b) => a.gap - b.gap)[0];
      return q && q.gap < 90 ? [`${name(d, m.floor, s.of)} 스위치와 ${q.x.o.kind === 'window' ? '창' : '문'} 사이가 ${mm(Math.max(0, q.gap))}뿐이야`] : []; })); // 90=도면이 스위치를 놓을 때 비우는 폭(sys/elec.js clear)
    return { hits, ok: '스위치마다 창·문 옆에 상자 놓을 벽이 있어' };
  },
  /** 창 아래 높이가 조리대보다 낮은가 */
  counter(p, d) {
    const hits = [], top = 850; for (const f of d.floors) for (const r of f.rooms.filter(r => r.type === 'kitchen')) { const I = inner(f, r), c = furnish(r, f, p).items.find(i => i.kind === 'counter'); if (!c) continue;
      for (const x of openingsOf(f, r)) if (x.o.kind === 'window' && x.side === c.side) { const u = (hz(x.side) ? x.c[0] - I.x : x.c[1] - I.y); if (u + x.o.w / 2 > c.u && u - x.o.w / 2 < c.u + c.w && x.o.sill < top) hits.push(`${name(d, f, r)} 창 아래가 바닥에서 ${mm(x.o.sill)}라 조리대(흔히 ${top}mm)보다 낮아`); } }
    return { hits, ok: '주방 창 아래가 조리대보다 높아' };
  },
  /** 분전반이 신발장·옷장 자리에 있나 */
  cabinet(p, d, E) {
    const all = E.floors.flatMap(m => (m.panels || []).map(P => ({ m, P }))); if (all.length) { const hits = all.flatMap(({ m, P }) => { const on = furnish(P.room, m.floor, p).items.find(i => FURN[i.kind] && i.side === P.side && P.x > i.box.x - 200 && P.x < i.box.x + i.box.w + 200 && P.y > i.box.y - 200 && P.y < i.box.y + i.box.h + 200); return on ? [`${unitName(d, P.room)}${P.room.name} 분전반 자리와 ${FURN[on.kind]} 자리가 겹쳐`] : []; }); return { hits, ok: `분전반 ${all.length}곳을 가리는 큰 가구가 없어` }; } // 집·가게마다 하나
    const m = E.floors.find(x => x.panel), P = m?.panel; if (!P) return null; const on = furnish(P.room, m.floor, p).items.find(i => FURN[i.kind] && i.side === P.side && P.x > i.box.x - 200 && P.x < i.box.x + i.box.w + 200 && P.y > i.box.y - 200 && P.y < i.box.y + i.box.h + 200);
    return { hits: on ? [`${P.room.name} 분전반 자리와 ${FURN[on.kind]} 자리가 겹쳐`] : [], ok: `분전반(${P.room.name})을 가리는 큰 가구가 없어` };
  },
  panel(p, d, E) { const all = E.floors.flatMap(m => m.panels || []); if (all.length) return { info: `도면의 분전반 자리 ${all.length}곳: ${[...new Set(all.map(P => unitName(d, P.room) + P.room.name))].slice(0, 6).join(', ')}${all.length > 6 ? ' 등' : ''}` }; const P = E.floors.find(x => x.panel)?.panel; return P && { info: `도면의 분전반 자리: 1층 ${P.room.name}` }; },
  ceiling(p, d) { return { info: `층 높이에서 천장 높이를 뺀 값: ${d.floors.filter(f => f.rooms.length).map(f => `${f.name} ${mm(f.height - f.ceiling)}`).join(', ')}. 여기서 보·바닥 두께를 빼면 관이 지날 자리야` }; },
  /** 보일러 방 바깥벽에서 제일 가까운 창·문. 기준 거리는 업체 확인이라 재기만 한다 */
  flue(p, d, E) {
    if (isComplex(p)) { const B = E.floors.flatMap(m => m.fixtures.filter(x => x.type === 'boiler').map(b => ({ m, b }))); if (!B.length) return null; const bad = B.filter(({ m, b }) => !m.floor.walls.some(w => w.ext && w.rooms.includes(b.room.id) && w.face === b.side)); return bad.length ? { hits: bad.map(({ b }) => `${unitName(d, b.room)}보일러가 바깥벽에 안 붙어 있어. 연통이 지나갈 길부터 정해`), ok: '' } : { info: `보일러 ${B.length}대가 모두 바깥벽에 붙어 있어. 연통 끝과 위아래 집 창 사이 거리는 확인 필요` }; }
    for (const m of E.floors) { const b = m.fixtures.find(x => x.type === 'boiler'); if (!b) continue; const own = m.floor.walls.find(w => w.ext && w.rooms.includes(b.room.id) && w.face === b.side); // 북쪽 벽에 붙은 기구는 바깥도 북쪽
      if (!own) return { hits: [`보일러(${name(d, m.floor, b.room)})가 바깥벽에 안 붙어 있어. 연통이 지나갈 길부터 정해`], ok: '' };
      const c = along(b), near = m.floor.walls.filter(w => w.ext && w.face === own.face && Math.abs(w.at - own.at) < 60).flatMap(w => w.openings).map(o => ({ o, gap: Math.max(0, Math.abs((hz(b.side) ? o.x : o.y) - c) - o.w / 2) })).sort((x, y) => x.gap - y.gap)[0];
      if (!near) return { info: `보일러(${name(d, m.floor, b.room)}) 쪽 바깥벽에 같은 층 창이 없어` };
      return near.gap ? { info: `도면의 보일러 자리에서 옆 ${near.o.kind === 'window' ? '창' : '문'}까지 가로로 ${mm(near.gap)}. 기준 거리는 확인 필요` } : { hits: [`보일러 자리 바로 위아래로 ${near.o.kind === 'window' ? '창' : '문'}이 있어. 연통을 옆으로 빼야 해`], ok: '' }; }
    return null;
  },
  /** 위층 물 쓰는 방 아래가 자는 방·거실인가 */
  stack(p, d) {
    const hits = []; d.floors.forEach((f, i) => { if (!i) return; const low = d.floors[i - 1]; for (const r of f.rooms.filter(r => ['bath', 'utility'].includes(r.type))) { const under = low.rooms.map(q => ({ q, a: Math.max(0, Math.min(r.x + r.w, q.x + q.w) - Math.max(r.x, q.x)) * Math.max(0, Math.min(r.y + r.h, q.y + q.h) - Math.max(r.y, q.y)) })).filter(x => x.a > r.w * r.h * .1 && ['living', 'master', 'bed', 'study'].includes(x.q.type));
      if (under.length) hits.push(`${f.name} ${r.name} 아래가 ${low.name} ${under.map(x => x.q.name).join(', ')}`); } });
    return { hits, ok: '위층 물 쓰는 방 아래에 침실이나 거실이 없어' };
  }
};

/** 자동 점검 → {이름: {st:'warn'|'ok'|'info', lines:[…]}}. 하나가 실패해도 나머지는 나온다 */
export function autoClash(p, d) {
  const out = {}, B = bld(p, d); unitOf = B.on ? B.of : null; if (!d.floors.some(f => f.rooms.length)) return out; let E; try { E = elecModel(p, d); } catch (e) { console.warn('부딪힘 자동 점검', e); return out; }
  for (const [k, fn] of Object.entries(AUTO)) try { const r = fn(p, d, E); if (r) out[k] = r.info ? { st: 'info', lines: [r.info] } : r.hits.length ? { st: 'warn', lines: r.hits } : { st: 'ok', lines: [r.ok] }; } catch (e) { console.warn('부딪힘', k, e); }
  return out;
}

/** 우리 집에 있는 항목만, 마감 순서대로. [{...항목, key, due:Date|null, auto:{st, lines}|null}] */
export function clashFor(p, d, tasks = []) {
  const res = autoClash(p, d), rank = Object.fromEntries(STAGES.map((s, i) => [s.id, i]));
  return CLASHES.filter(c => (!c.system || c.system.includes(p.house.system)) && (!c.when || c.when(p, d))).map((c, i) => { const t = c.before.map(id => tasks.find(x => x.id === id)).find(Boolean); return { ...c, i, key: 'clash/' + c.id, due: t ? new Date(t.start) : null, auto: c.auto ? res[c.auto] || null : null }; })
    .sort((a, b) => rank[a.stage] - rank[b.stage] || a.i - b.i);
}
/** 저장: ext.build.clash[id] = {ok:'yes'|'na'|'', at, memo} */
export function markClash(ext, id, ok, at = new Date().toISOString()) { const o = (ext.clash ||= {})[id] ||= { ok: '', at: '', memo: '' }; o.ok = o.ok === ok ? '' : ok; o.at = o.ok ? at : ''; if (!o.ok && !o.memo) delete ext.clash[id]; }
export const clashLeft = (list, ext) => list.filter(c => !ext.clash?.[c.id]?.ok);
/** 시작일을 정했을 때만: 그 작업이 이미 시작됐는데 안 본 것 */
export const isLate = (c, ext, started, now = new Date()) => !!(started && c.due && c.due <= now && !ext.clash?.[c.id]?.ok);
export function clashRows(list, ext) {
  return [['단계', '언제 전까지', '예정일', '누구끼리', '부딪히는 자리', '무엇을 확인', '안 하면', '앱이 본 것', '결과', '확인한 날', '메모'], ...list.map(c => { const r = ext.clash?.[c.id] || {}; return [stageOf(c.stage).name, c.by, c.due ? fmt.date(c.due) : '', c.who.join(', '), c.title, c.check, c.risk, c.auto?.lines.join(' / ') || '', { yes: '확인함', na: '해당 없음' }[r.ok] || '안 봄', r.at ? fmt.date(r.at) : '', r.memo || '']; })];
}
