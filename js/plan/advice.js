// 평면 점검: 살아보면 불편할 곳을 미리 찾는다. 순수 함수(DOM 없음).
// 법 근거가 있는 항목만 law 를 달고, 나머지는 설계 관행에 따른 권장값이다.
import { ROOM_TYPES, SYSTEMS, unionRects } from '../core/model.js';
import { innerRect, doorSwing, stairSpec } from '../drawings/plan-parts.js';
import { lightGroups } from '../engine/rules.js';
import { LIFT, isLift, liftShafts } from '../engine/lift.js';
import { addLift } from './lift.js';
import { addRoom, freeSpot, autoDoor, autoWindow, findRoom, overlap } from './geom.js';
export const ADVICE_AS_OF = '2026-12-30';
export const LAWS = {
  light: '건축물의 피난·방화구조 등의 기준에 관한 규칙 제17조', ceiling: '같은 규칙 제16조', stair: '건축법 시행령 제48조, 같은 규칙 제15조'
};
const m = v => (Math.round(v / 10) / 100).toLocaleString('ko-KR') + 'm', a1 = v => (Math.round(v * 10) / 10).toLocaleString('ko-KR') + '㎡';
/** 조사 붙이기: josa('거실','이','가') → '거실이' */
export const josa = (w, a, b) => { const c = String(w).trim().slice(-1), n = c.charCodeAt(0) - 0xac00, has = n >= 0 && n < 11172 ? n % 28 > 0 : /[013678LMNR]/i.test(c); return w + (has ? a : b); };
const SLEEP = ['bed', 'master'], isSlide = s => /미닫이|미서기|슬라이딩|포켓|연동|중문/.test(s || '');

/** 도면 방위(N·E·S·W) → 실제 방위. north=북쪽이 시계방향으로 돌아간 각도 */
export function trueFace(face, north = 0) { const D = ['N', 'E', 'S', 'W']; return D[(((D.indexOf(face) - Math.round(north / 90)) % 4) + 4) % 4]; }
const KO = { N: '북', E: '동', S: '남', W: '서' };

/** 문·트인 벽으로 이어진 방 관계 → Map(id → [{to, o}]) , 바깥은 'out' */
export function links(f) {
  const g = new Map(f.rooms.map(r => [r.id, []])); g.set('out', []);
  f.walls.forEach(w => w.openings.forEach(o => { if (o.kind === 'window') return; const [a, b] = w.rooms.map(v => v || 'out'); g.get(a)?.push({ to: b, o, w }); g.get(b)?.push({ to: a, o, w }); }));
  return g;
}
/** 문짝이 쓸고 지나가는 네모. 미닫이·바깥은 null */
export function swingBox(o, w, f) {
  if (o.kind !== 'door' || isSlide(o.style)) return null; const { v, into } = doorSwing(o, w, f); if (!into) return null;
  const c = w.dir === 'h' ? o.x : o.y, near = v > 0 ? w.at + w.thick / 2 : w.at - w.thick / 2 - o.w;
  return w.dir === 'h' ? { x: c - o.w / 2, y: near, w: o.w, h: o.w, into } : { x: near, y: c - o.w / 2, w: o.w, h: o.w, into };
}

/** → [{id, level:'fail'|'warn'|'tip', group, title, msg, floor, ids, law, fix?:{label, run(project)}}] 와 통과한 점검 이름들 */
export function reviewPlan(project, d) {
  const out = [], passed = [], H = project.house, sys = H.system, all = d.floors.flatMap(f => f.rooms.map(r => ({ ...r, f })));
  /** 점검 하나: fn 이 문제 배열을 돌려준다. 비면 통과 */
  const check = (id, group, name, fn) => { let r; try { r = (fn() || []).filter(Boolean); } catch (e) { console.warn('점검 실패', id, e); return; } r.length ? r.forEach((v, i) => out.push({ id: id + '-' + i, group, level: 'warn', ids: [], floor: 0, ...v })) : passed.push(name); };
  const each = fn => d.floors.flatMap(f => fn(f, links(f)) || []), of = (...t) => all.filter(r => t.includes(r.type));
  const inner = r => innerRect(r, r.f), short = r => { const I = inner(r); return Math.min(I.w, I.h); }, clear = r => { const I = inner(r); return I.w * I.h / 1e6; };
  const doorFix = r => ({ label: '문 달기', run: p => { const f = p.house.floors[r.f.index], o = autoDoor(f, r.id, sys); if (o) f.openings.push(o); return !!o; } });
  const winFix = (r, need) => ({ label: '창 달기', run: p => { const f = p.house.floors[r.f.index], o = autoWindow(f, r.id, sys, need); if (o) f.openings.push(o); return !!o; } });
  const flipFix = (o, f, bit = 2, label = '여는 쪽 바꾸기') => ({ label, run: p => { const q = p.house.floors[f.index].openings.find(v => v.id === o.id); q.flip = (q.flip || 0) ^ bit; return true; } });
  let G = '드나들기';

  check('front', G, '바깥으로 나가는 문', () => { const f = d.floors[0]; if (!f.rooms.length) return [{ level: 'fail', title: '1층이 비었어', msg: '방부터 하나 놓아.' }]; const outs = f.walls.filter(w => w.ext).flatMap(w => w.openings.filter(o => o.kind !== 'window'));
    if (outs.length) return []; const e = f.rooms.find(r => r.type === 'entry'); return [{ level: 'fail', title: '집에 들어갈 문이 없어', msg: '바깥벽에 현관문을 하나 달아. 폭 1m면 냉장고도 들어와.', ids: e ? [e.id] : [], fix: { label: '현관문 달기', run: p => { const F = p.house.floors[0], o = autoDoor(F, e?.id, sys, true); if (o) F.openings.push(o); return !!o; } } }]; });
  check('entry', G, '현관 자리', () => of('entry').length ? [] : [{ title: '현관이 없어', msg: '신발 벗고 우산 둘 자리가 필요해. 1.8m×1.8m면 신발장까지 들어가.' }]);
  check('nodoor', G, '문 없는 방', () => each((f, g) => f.rooms.filter(r => r.type !== 'void' && !g.get(r.id).length).map(r => ({ level: 'fail', title: `${r.name}에 문이 없어`, msg: '들어갈 수 없는 방이야. 복도나 거실 쪽 벽에 문을 달아.', floor: f.index, ids: [r.id], fix: doorFix({ ...r, f }) }))));
  check('reach', G, '현관에서 모든 방까지 가는 길', () => {
    const seen = new Set(), key = (f, id) => f.index + ':' + id, q = [[d.floors[0], 'out']]; const maps = d.floors.map(links);
    while (q.length) { const [f, id] = q.pop(), k = key(f, id); if (seen.has(k)) continue; seen.add(k); (maps[f.index].get(id) || []).forEach(l => { if (l.to !== 'out') q.push([f, l.to]); });
      const r = f.rooms.find(v => v.id === id); if (r?.type === 'stairs') for (const n of [d.floors[f.index + 1], d.floors[f.index - 1]]) n?.rooms.forEach(v => { if (v.type === 'stairs' && overlap(v, r)) q.push([n, v.id]); }); }
    return d.floors.flatMap(f => { const cut = f.rooms.filter(r => r.type !== 'void' && maps[f.index].get(r.id).length && !seen.has(key(f, r.id))); if (!cut.length || (!f.index && !maps[0].get('out').length)) return [];
      return [{ level: 'fail', title: cut.length > 1 ? `${f.name} ${cut[0].name} 등 ${cut.length}곳에 갈 길이 끊겼어` : `${cut[0].name}까지 갈 길이 끊겼어`, msg: f.index ? '문은 있는데 계단에서 이어지지 않아. 위아래층 계단 자리가 겹치는지, 계단 칸이 복도로 트였는지 봐.' : '문은 있는데 현관에서 이어지지 않아. 사이에 낀 방의 문을 확인해.', floor: f.index, ids: cut.map(r => r.id) }]; }); });
  check('through', G, '남의 방을 지나야 하는 방', () => each((f, g) => f.rooms.flatMap(r => { const ls = g.get(r.id); if (!ls.length || ['void', 'dress', 'storage', 'boiler', 'lift'].includes(r.type)) return []; const to = ls.map(l => f.rooms.find(q => q.id === l.to)).filter(Boolean);
    const bad = to.length && to.length === ls.length && to.every(q => SLEEP.includes(q.type) || q.type === 'bath'); if (!bad || (r.type === 'bath' && f.rooms.filter(q => q.type === 'bath').length + (d.floors.length > 1) > 1)) return [];
    return [{ title: `${r.name}에 가려면 ${josa(to[0].name, '을', '를')} 지나야 해`, msg: r.type === 'bath' ? '손님도 침실을 지나야 해. 복도 쪽에 문을 달거나 욕실을 하나 더 둬.' : '자는 사람 옆을 지나다니게 돼. 복도나 거실로 문을 내.', floor: f.index, ids: [r.id, to[0].id] }]; })));
  check('hall', G, '복도 폭', () => of('hall').filter(r => short(r) < 900).map(r => ({ title: `${r.name} 폭이 ${m(short(r))}`, msg: '두 사람이 못 비켜 가. 안쪽 폭 1m부터 편하고, 휠체어까지 생각하면 1.2m가 좋아.', floor: r.f.index, ids: [r.id] })));
  check('doorw', G, '문 폭', () => each(f => f.walls.flatMap(w => w.openings.filter(o => o.kind === 'door').flatMap(o => { const bath = w.rooms.some(id => findRoom(f, id)?.type === 'bath'), min = w.ext && o.style === '현관문' ? 900 : bath ? 700 : 800;
    return o.w < min ? [{ title: `${o.style} 폭이 ${m(o.w)}`, msg: `${m(min)}보다 좁으면 침대·세탁기 옮길 때 걸려. 문 폭은 틀 때문에 실제로 8cm쯤 더 좁아져.`, floor: f.index, ids: [o.id], fix: { label: `${m(min)}로 넓히기`, run: p => { p.house.floors[f.index].openings.find(v => v.id === o.id).w = min; return true; } } }] : []; }))));
  check('swing', G, '문끼리 부딪힘', () => each(f => { const bs = f.walls.flatMap(w => w.openings.map(o => ({ o, w, b: swingBox(o, w, f) }))).filter(v => v.b), r = []; for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (bs[i].b.into === bs[j].b.into && overlap(bs[i].b, bs[j].b))
    r.push({ level: 'tip', title: `${findRoom(f, bs[i].b.into)?.name}에서 문 두 개가 겹쳐`, msg: '두 문을 같이 열면 부딪혀. 하나를 미닫이로 바꾸거나 여는 쪽을 바꿔.', floor: f.index, ids: [bs[i].o.id, bs[j].o.id], fix: { label: '하나를 미닫이로', run: p => { p.house.floors[f.index].openings.find(v => v.id === bs[j].o.id).style = '미닫이문'; return true; } } }); return r; }));

  G = '방 크기';
  check('bedsize', G, '침실 최소 크기', () => of('bed').filter(r => short(r) < 2400 || clear(r) < 7).map(r => ({ title: `${josa(r.name, '이', '가')} 좁아 (안쪽 ${m(short(r))}, ${a1(clear(r))})`, msg: '싱글침대(1×2m)와 책상, 옷장을 놓으려면 짧은 쪽 2.4m, 넓이 7㎡는 돼야 해.', floor: r.f.index, ids: [r.id] })));
  check('mastersize', G, '안방 크기', () => of('master').filter(r => short(r) < 3000 || clear(r) < 11).map(r => ({ title: `${josa(r.name, '이', '가')} 좁아 (안쪽 ${m(short(r))}, ${a1(clear(r))})`, msg: '퀸침대(1.5×2m) 양옆으로 걸어 다니려면 짧은 쪽 3m, 넓이 11㎡는 필요해.', floor: r.f.index, ids: [r.id] })));
  check('bathsize', G, '욕실 크기', () => of('bath').filter(r => short(r) < 1300 || clear(r) < 2.4).map(r => ({ title: `${josa(r.name, '이', '가')} 좁아 (안쪽 ${m(short(r))}, ${a1(clear(r))})`, msg: '변기·세면대·샤워가 같이 들어가려면 안쪽 1.5×2.1m쯤 필요해. 변기만 둘 거면 괜찮아.', floor: r.f.index, ids: [r.id] })));
  check('entrysize', G, '현관 크기', () => of('entry').filter(r => short(r) < 1200 || clear(r) < 1.8).map(r => ({ title: `${josa(r.name, '이', '가')} 좁아 (안쪽 ${m(short(r))})`, msg: '문이 열리고 신발장이 들어가려면 안쪽 1.2m는 돼야 해.', floor: r.f.index, ids: [r.id] })));
  check('kitchen', G, '주방 작업대 길이', () => { const ks = of('kitchen'); if (!ks.length) return [{ level: 'fail', title: '주방이 없어', msg: '주방 방을 하나 놓아. 거실과 붙이고 벽을 트면 넓어 보여.' }];
    return ks.filter(r => { const I = inner(r); return Math.max(I.w, I.h) < 2700 || short(r) < 1800; }).map(r => ({ title: `${r.name} 작업대 자리가 모자라`, msg: '냉장고·개수대·조리대·인덕션을 한 줄로 놓으면 3m쯤 돼. 긴 쪽 2.7m, 짧은 쪽 1.8m는 확보해.', floor: r.f.index, ids: [r.id] })); });
  check('hallshare', G, '복도가 차지하는 넓이', () => { const h = of('hall').reduce((s, r) => s + r.area, 0), t = d.areas.gross; return t && h / t > .12 ? [{ level: 'tip', title: `복도가 전체의 ${Math.round(h / t * 100)}%`, msg: '지나다니기만 하는 넓이도 공사비는 똑같이 들어. 10% 아래로 줄이면 방이 넓어져.', floor: of('hall')[0].f.index, ids: of('hall').map(r => r.id) }] : []; });
  check('storage', G, '수납 자리', () => { const s = of('dress', 'storage', 'utility').reduce((x, r) => x + r.area, 0), t = d.areas.gross; return t > 40 && s / t < .07 ? [{ level: 'tip', title: `수납이 전체의 ${Math.round(s / t * 100)}%뿐`, msg: '창고·드레스룸·다용도실을 합쳐 7~10%는 있어야 짐이 거실로 안 나와.' }] : []; });

  G = '물과 설비';
  check('bathdoor', G, '욕실 문 여는 방향', () => each(f => f.walls.flatMap(w => w.openings.filter(o => o.kind === 'door' && !isSlide(o.style)).flatMap(o => { const into = findRoom(f, doorSwing(o, w, f).into); if (into?.type !== 'bath' || into.w * into.h / 1e6 > 4) return [];
    return [{ level: 'tip', title: `${into.name} 문이 안쪽으로 열려`, msg: '안에서 사람이 쓰러지면 문이 막혀. 좁은 욕실은 미닫이나 밖여닫이가 안전해. 대신 밖으로 열면 물이 떨어지고 복도를 막을 수 있어.', floor: f.index, ids: [o.id], fix: { label: '미닫이로', run: p => { p.house.floors[f.index].openings.find(v => v.id === o.id).style = '미닫이문'; return true; } } }]; }))));
  check('bathface', G, '욕실 문이 마주 보는 곳', () => each((f, g) => f.rooms.filter(r => r.type === 'bath').flatMap(r => g.get(r.id).map(l => findRoom(f, l.to)).filter(q => q?.type === 'kitchen').map(q => ({ title: `${r.name} 문이 ${q.name}으로 바로 열려`, msg: '밥 먹는 데서 화장실이 보이고 냄새가 나. 복도 쪽으로 문을 옮겨.', floor: f.index, ids: [r.id, q.id] })))));
  check('utility', G, '주방과 다용도실 이웃', () => { const ks = of('kitchen'), us = of('utility'); if (!ks.length) return [];
    if (!us.length) return [{ level: 'tip', title: '다용도실이 없어', msg: '세탁기, 보일러, 재활용품 둘 곳이 필요해. 주방 옆 1.8×2.4m면 충분해.' }];
    const ok = us.some(u => links(u.f).get(u.id).some(l => findRoom(u.f, l.to)?.type === 'kitchen')); return ok ? [] : [{ level: 'tip', title: '주방에서 다용도실로 바로 못 가', msg: '음식물 버리고 세탁기 돌리러 매번 돌아가야 해. 주방 옆에 붙이고 문을 내.', floor: us[0].f.index, ids: [us[0].id, ks[0].id] }]; });
  check('wet', G, '물 쓰는 방 모임', () => each(f => { const ws = f.rooms.filter(r => ['bath', 'kitchen', 'utility', 'boiler'].includes(r.type)); if (ws.length < 2) return []; const gap = (a, b) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
    const far = ws.map(a => ({ a, g: Math.min(...ws.filter(b => b !== a).map(b => gap(a, b))) })).filter(v => v.g > 3000); return far.slice(0, 1).map(v => ({ level: 'tip', title: `${josa(v.a.name, '이', '가')} 다른 물 쓰는 방과 ${m(v.g)} 떨어졌어`, msg: '배관이 길어지면 돈이 더 들고 뜨거운 물이 늦게 나와. 욕실·주방·다용도실은 가까이 모아.', floor: f.index, ids: [v.a.id] })); }));
  check('stack', G, '위아래층 물 쓰는 방 맞춤', () => d.floors.slice(1).flatMap((f, i) => { const lo = d.floors[i]; return f.rooms.filter(r => r.type === 'bath').flatMap(r => { const under = lo.rooms.filter(q => overlap(q, r)); if (under.some(q => ROOM_TYPES[q.type]?.wet || q.type === 'kitchen')) return []; const bed = under.find(q => SLEEP.includes(q.type));
    return [{ level: bed ? 'warn' : 'tip', title: `${f.name} ${r.name} 아래가 ${under[0]?.name || '바깥'}`, msg: bed ? '밤에 물 내리는 소리가 자는 방으로 떨어져. 욕실 위에 욕실을 맞춰.' : '배관이 천장 속을 길게 지나가. 아래층 욕실이나 다용도실 위로 맞추면 싸고 조용해.', floor: f.index, ids: [r.id] }]; }); }));
  check('boiler', G, '보일러 자리', () => { if (!/보일러/.test(H.finishes.heating || '')) return []; const b = of('boiler', 'utility'); if (!b.length) return [{ title: '보일러 둘 곳이 없어', msg: '다용도실이나 보일러실이 필요해. 가스보일러 설치는 자격 있는 업체만 할 수 있어.' }];
    return b.some(r => r.f.walls.some(w => w.ext && w.rooms.includes(r.id))) ? [] : [{ level: 'fail', title: '보일러 둘 방이 바깥벽에 안 닿아', msg: '배기통(연기 나가는 관)이 밖으로 나가야 해. 바깥벽에 붙은 방으로 옮겨.', floor: b[0].f.index, ids: [b[0].id] }]; });
  check('bathcount', G, '욕실 개수', () => { const b = of('bath').length, s = of(...SLEEP).length; if (!b) return [{ level: 'fail', title: '욕실이 없어', msg: '욕실을 하나 놓아. 1.8×2.4m면 샤워까지 들어가.' }]; return s >= 3 && b < 2 ? [{ level: 'tip', title: `침실 ${s}개에 욕실 1개`, msg: '아침마다 줄 서. 침실 3개부터는 욕실 2개가 편해.' }] : []; });

  G = '햇빛과 바람';
  check('light', G, '채광·환기 면적', () => each(f => lightGroups(f).filter(g => g.glass < g.area * .1 || g.vent < g.area * .05).map(g => { const need = g.area * .1 - g.glass, r = f.rooms.filter(v => g.ids.includes(v.id)).sort((a, b) => +f.walls.some(w => w.ext && w.rooms.includes(b.id)) - +f.walls.some(w => w.ext && w.rooms.includes(a.id)))[0];
    return { level: 'fail', title: `${g.names.join('·')} ${need > 0 ? '채광' : '환기'} 부족`, msg: need > 0 ? `햇빛 드는 유리가 ${a1(g.area * .1)} 필요한데 ${a1(g.glass)}뿐이야. 바닥의 10분의 1이 기준이야.` : `열리는 창이 바닥의 20분의 1(${a1(g.area * .05)}) 필요한데 ${a1(g.vent)}뿐이야. 고정창 말고 여는 창을 달아.`, floor: f.index, ids: g.ids, law: LAWS.light + ' (조명·환기장치로 대신하는 예외 있음)', fix: winFix({ ...r, f }, Math.max(need, g.area * .05 - g.vent, .3)) }; })));
  check('bathwin', G, '욕실 창', () => of('bath').filter(r => !r.f.walls.some(w => w.ext && w.rooms.includes(r.id) && w.openings.some(o => o.kind === 'window'))).map(r => ({ level: 'tip', title: `${r.name}에 창이 없어`, msg: '창이 없으면 곰팡이가 잘 생겨. 작은 창을 달거나 환풍기를 밖으로 꼭 빼.', floor: r.f.index, ids: [r.id], fix: r.f.walls.some(w => w.ext && w.rooms.includes(r.id)) ? winFix(r) : null })));
  check('south', G, '거실 남향', () => of('living').filter(r => r.f.index === 0 || !d.floors[0].rooms.some(q => q.type === 'living')).filter(r => !r.f.walls.some(w => w.ext && w.rooms.includes(r.id) && trueFace(w.face, project.site.north) === 'S' && w.openings.some(o => o.kind === 'window'))).map(r => ({ level: 'tip', title: `${r.name}에 남쪽 창이 없어`, msg: '겨울 낮 난방을 햇빛이 도와줘. 거실은 남쪽에 붙이고 큰 창을 내. 도면을 위아래로 뒤집는 것도 방법이야.', floor: r.f.index, ids: [r.id] })));
  check('west', G, '서쪽 큰 창', () => each(f => f.walls.filter(w => w.ext && trueFace(w.face, project.site.north) === 'W').flatMap(w => w.openings.filter(o => o.kind === 'window' && o.w * o.h > 2.5e6).map(o => ({ level: 'tip', title: `${KO.W}쪽 큰 창 ${m(o.w)}`, msg: '여름 오후 햇빛이 깊게 들어와 뜨거워. 창을 줄이거나 바깥 블라인드를 달아.', floor: f.index, ids: [o.id] })))));
  check('innerwin', G, '바깥벽에 있는 창', () => each(f => f.walls.filter(w => !w.ext).flatMap(w => w.openings.filter(o => o.kind === 'window').map(o => ({ title: '창이 방과 방 사이 벽에 있어', msg: '햇빛이 안 들어와서 채광으로 못 쳐. 바깥벽으로 옮기거나 지워.', floor: f.index, ids: [o.id] })))));

  G = '구조와 안전';
  check('stairs', G, '층마다 계단', () => d.floors.slice(0, -1).flatMap((f, i) => { const st = f.rooms.filter(r => r.type === 'stairs'), up = d.floors[i + 1]; if (!st.length) return [{ level: 'fail', title: `${f.name}에 계단이 없어`, msg: `${up.name}으로 올라갈 길이 없어. 2.1×3.6m 계단을 ${f.name}에 놓고 위층 같은 자리에도 놓아.`, floor: i, fix: { label: '두 층에 계단 놓기', run: p => { const F = p.house.floors, at = freeSpot({ rooms: [...F[i].rooms, ...F[i + 1].rooms], openings: [...F[i].openings, ...F[i + 1].openings] }, 2100, 3600);
      for (const n of [i, i + 1]) { const r = addRoom(F, n, 'stairs', at, [2100, 3600], sys), o = autoDoor(F[n], r.id, sys); if (o) F[n].openings.push(o); } return true; } } }];
    return st.flatMap(r => { const res = []; if (!up.rooms.some(q => ['stairs', 'void'].includes(q.type) && overlap(q, r))) res.push({ level: 'fail', title: `${r.name} 위가 ${up.name} 바닥으로 막혔어`, msg: '위층 같은 자리에 계단 칸이 있어야 머리가 안 부딪혀.', floor: i, ids: [r.id], fix: { label: '위층에도 넣기', run: p => { const F = p.house.floors[i + 1], s = findRoom(p.house.floors[i], r.id); F.rooms.push({ ...s, id: s.id + 'u' + F.rooms.length }); return true; } } });
      const sp = stairSpec(r, innerRect(r, f), f.height); if (sp.tread < 230 || short({ ...r, f }) < 850) res.push({ level: sp.tread < 200 ? 'fail' : 'warn', title: `${josa(r.name, '이', '가')} 가팔라 (디딤 ${Math.round(sp.tread)}mm)`, msg: `${m(f.height)}를 오르려면 ${sp.n}단이 필요해. 발이 편한 디딤은 260mm부터야. 폭 2.1m, 길이 3.6m로 키우면 꺾인 계단이 들어가.`, floor: i, ids: [r.id], law: LAWS.stair + ' (연면적 200㎡ 초과부터 의무)' }); return res; }); }));
  const liftFix = label => ({ label, run: p => { const r = addLift(p); if (r.ok) p.house.floors.splice(0, p.house.floors.length, ...r.floors); return r.ok; } });
  check('lift', G, '엘리베이터', () => { const n = d.floors.length, ss = liftShafts(d), res = []; if (!ss.length) return n >= 3 ? [{ level: 'tip', title: `${n}층인데 엘리베이터가 없어`, msg: '법 의무는 아니야. 무릎이 아프거나 짐이 많으면 매일 힘들어. 나중에 넣으면 층마다 바닥을 뚫어야 하니 지금 자리라도 잡아 둬.', floor: n - 1, fix: liftFix('엘리베이터 넣기') }] : [];
    if (n < 2) return [{ level: 'tip', title: '1층집에는 엘리베이터가 필요 없어', msg: '지우면 그만큼 방이 넓어져. 나중에 위층을 올릴 생각이면 창고로 쓰면서 자리만 남겨.', ids: ss.map(s => s.stops[0].r.id) }];
    for (const s of ss) { const ids = s.stops.map(v => v.r.id), low = Math.min(s.I.w, s.I.h);
      if (!s.full) { const no = d.floors.filter((f, i) => i < s.from || i > s.to).map(f => f.name); res.push({ level: 'fail', title: `엘리베이터가 ${no.join('·')}에 안 이어져`, msg: '모든 층에서 같은 자리, 같은 크기로 겹쳐야 카가 오르내려.', floor: s.from, ids, fix: liftFix('모든 층에 맞추기') }); }
      if (low < LIFT.inner) res.push({ title: `승강로 안쪽이 ${m(low)}뿐`, msg: `3인승도 안쪽 ${m(LIFT.inner)}는 잡아야 해. 방을 ${m(Math.ceil((Math.min(s.w, s.h) + LIFT.inner - low) / 100) * 100)}로 키워. 제품마다 다르니 업체 도면으로 확정해.`, floor: s.from, ids: [ids[0]] });
      if (s.travel > LIFT.travel) res.push({ title: `카가 ${m(s.travel)} 올라가`, msg: '주택용 엘리베이터는 운행거리 12m 이하야. 넘으면 일반 승객용이라 승강로도 값도 커져. 층고를 낮춰.', floor: s.to, ids: [ids.at(-1)], law: '승강기 안전관리법 시행규칙 별표 1' });
      if (s.sides.length > 1) { const flat = s.sides.length === 2 && ['NS', 'EW'].includes([...s.sides].sort((a, b) => 'NSEW'.indexOf(a) - 'NSEW'.indexOf(b)).join('')); res.push({ level: flat ? 'tip' : 'warn', title: '층마다 엘리베이터 문 방향이 달라', msg: flat ? '앞뒤로 문이 달린 제품이 필요해. 한쪽으로 맞추면 값이 싸고 고장도 적어.' : '옆면으로 꺾이는 문은 승강로가 더 커져. 문을 한쪽 벽으로 맞춰.', floor: s.from, ids }); }
      for (const v of s.stops) { const f = v.f; for (const k of v.doors) { if (!k.to) { res.push({ title: `${f.name} 엘리베이터 문이 바깥으로 나 있어`, msg: '비를 맞으면 고장 나. 집 안쪽 벽으로 옮겨.', floor: f.index, ids: [k.o.id] }); continue; } const I = innerRect(k.to, f), deep = k.w.dir === 'h' ? I.h : I.w;
          if (SLEEP.includes(k.to.type) || ['bath', 'boiler'].includes(k.to.type)) res.push({ title: `엘리베이터가 ${k.to.name} 쪽으로 바로 열려`, msg: '복도나 거실 쪽으로 문을 옮겨. 자는 방 옆이면 소리도 들려.', floor: f.index, ids: [k.o.id, k.to.id] }); else if (deep < LIFT.front - 160) res.push({ title: `${f.name} 엘리베이터 앞이 ${m(deep)}뿐`, msg: `내리고 돌아설 자리가 ${m(LIFT.front)}쯤 있어야 짐이나 휠체어를 돌려.`, floor: f.index, ids: [k.to.id] }); }
        if (f.walls.some(w => w.rooms.includes(v.r.id) && w.openings.some(o => o.kind === 'window'))) res.push({ level: 'tip', title: `${f.name} 승강로에 창이 있어`, msg: '카가 지나는 자리라 창을 못 쓰는 제품이 많아. 창을 빼.', floor: f.index, ids: [v.r.id] }); } }
    return res; });
  check('overhang', G, '위층이 허공에 뜬 곳', () => d.floors.slice(1).flatMap((f, i) => { const rest = unionRects(f.rects, d.floors[i].rects), s = rest.reduce((x, r) => x + r.w * r.h, 0) / 1e6; return s > .05 ? [{ level: 'fail', title: `${f.name} ${a1(s)}가 아래층 밖으로 나왔어`, msg: '받쳐 주는 벽이 없는 바닥이야. 아래층 안으로 넣거나 구조 기술자 계산을 받아.', floor: i + 1, ids: f.rooms.filter(r => rest.some(q => overlap(q, r))).map(r => r.id) }] : []; }));
  check('bearing', G, '위아래 벽 맞춤', () => d.floors.slice(1).flatMap((f, i) => { const lo = d.floors[i].walls, off = f.walls.filter(w => w.len >= 1500 && !lo.some(v => v.dir === w.dir && Math.abs(v.at - w.at) <= 400 && Math.min(v.b, w.b) - Math.max(v.a, w.a) > w.len * .4)); return off.length > 2 ? [{ level: 'tip', title: `${f.name} 벽 ${off.length}줄 아래에 벽이 없어`, msg: '위층 벽 무게를 바닥만으로 받게 돼. 보를 넣거나 아래층 벽과 줄을 맞추면 뼈대값이 줄어.', floor: i + 1 }] : []; }));
  check('span', G, '넓은 방의 뼈대', () => all.filter(r => !['void', 'stairs', 'lift'].includes(r.type)).filter(r => short(r) > (sys === '철근콘크리트' ? 6000 : 4800)).map(r => ({ title: `${r.name} 짧은 쪽이 ${m(short(r))}`, msg: '일반 각재로 건너기엔 길어서 굵은 보나 공학목재가 필요할 수 있어. 구조·단열 화면에서 확인하고 전문가 계산을 받아.', floor: r.f.index, ids: [r.id] })));
  check('ceiling', G, '천장 높이', () => d.floors.flatMap(f => { const o = []; if (f.ceiling < 2100) o.push({ level: 'fail', title: `${f.name} 천장이 ${m(f.ceiling)}`, msg: '방 천장은 2.1m 이상이어야 해.', floor: f.index, law: LAWS.ceiling, fix: { label: '2.4m로', run: p => { const q = p.house.floors[f.index]; q.ceiling = 2400; q.height = Math.max(q.height, 2400 + SYSTEMS[sys].slab + 100); return true; } } });
    if (f.height - f.ceiling < SYSTEMS[sys].slab) o.push({ title: `${f.name} 천장 속이 ${m(f.height - f.ceiling)}뿐`, msg: `바닥 뼈대와 전선·환기관이 들어가려면 ${m(SYSTEMS[sys].slab)}는 필요해. 층고를 올리거나 천장을 낮춰.`, floor: f.index }); return o; }));
  check('lowsill', G, '위층 창 추락', () => d.floors.slice(1).flatMap(f => f.walls.filter(w => w.ext).flatMap(w => w.openings.filter(o => o.kind === 'window' && o.sill < 900 && !/고정/.test(o.style)).map(o => ({ title: `${f.name} 창 아래가 ${m(o.sill)}`, msg: '아이가 넘어가 떨어질 수 있어. 0.9m 이상으로 올리거나 난간을 달아.', floor: f.index, ids: [o.id], fix: { label: '0.9m로 올리기', run: p => { const F = p.house.floors[f.index], q = F.openings.find(v => v.id === o.id); q.sill = 900; q.h = Math.min(q.h, F.ceiling - 900); return true; } } })))));
  check('clash', G, '문·창 겹침', () => each(f => f.walls.flatMap(w => w.openings.flatMap((o, i) => { const n = w.openings[i + 1], r = []; if (n && o.off + o.w > n.off + 1) r.push({ level: 'fail', title: `${josa(o.style, '과', '와')} ${josa(n.style, '이', '가')} 겹쳤어`, msg: '한쪽을 벽을 따라 끌어서 떼어 놔.', floor: f.index, ids: [o.id, n.id] }); if (o.sill + o.h > f.ceiling + 1) r.push({ title: `${o.style} 위끝이 천장보다 높아`, msg: `아래 높이와 창 높이를 더하면 ${m(o.sill + o.h)}인데 천장은 ${m(f.ceiling)}야.`, floor: f.index, ids: [o.id] }); return r; }))));
  check('gap', G, '방 사이 틈', () => each(f => { const res = []; f.rooms.forEach((a, i) => f.rooms.slice(i + 1).forEach(b => { const gx = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w), gy = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h); if ((gx > 1 && gx < 500 && gy < -600) || (gy > 1 && gy < 500 && gx < -600)) res.push({ title: `${josa(a.name, '과', '와')} ${b.name} 사이에 ${Math.round(Math.max(gx, gy))}mm 틈`, msg: '못 쓰는 틈이고 벽만 두 겹이 돼. 한쪽을 끌어 붙여.', floor: f.index, ids: [a.id, b.id] }); })); return res; }));
  check('corner', G, '집 모양의 꺾임', () => { const n = d.footprintLoops.reduce((s, l) => s + l.length, 0); return n > 10 ? [{ level: 'tip', title: `집 모서리가 ${n}개`, msg: '꺾일 때마다 돈이 들고 물 새고 열 새는 곳이 늘어. 네모나 L자(6개)가 제일 싸고 튼튼해.' }] : []; });

  const order = { fail: 0, warn: 1, tip: 2 }; out.sort((a, b) => order[a.level] - order[b.level]);
  return { items: out, passed, total: out.length ? new Set(out.map(v => v.id.replace(/-\d+$/, ''))).size + passed.length : passed.length };
}
