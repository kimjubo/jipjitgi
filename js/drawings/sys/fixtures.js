// 위생기구·가전 자동 배치. 방 종류와 문 위치를 보고 벽에 붙인다. 단위 실제 mm.
import { inner, openingsOf, mainDoor, liveFloors } from './base.js';
import { subsOf, isHome } from './split.js';
const vec = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] };
const len = (b, s) => s === 'N' || s === 'S' ? b.w : b.h;

/** 층별 기구 [{type,name,x,y(기구 중심),w,h(벽 따라 폭, 벽에서 깊이),side,n,room, cold,hot,drain(관경 mm),soil}] */
export function fixturesOf(floor) {
  const out = [];
  for (const r of floor.rooms) {
    const b = inner(floor, r), ops = openingsOf(floor, r), dr = mainDoor(floor, r), D = dr ? dr.c : [b.x, b.y];
    const put = (type, name, side, along, w, dp, o = {}) => { const n = vec[side], x = side === 'W' ? b.x + dp / 2 : side === 'E' ? b.x + b.w - dp / 2 : along, y = side === 'N' ? b.y + dp / 2 : side === 'S' ? b.y + b.h - dp / 2 : along;
      const f = { id: `${r.id}_${type}`, type, name, x, y, w, h: dp, side, n, room: r, ...o }; out.push(f); return f; };
    const doorsOn = s => ops.filter(q => q.side === s && q.o.kind !== 'window').length, extOn = s => floor.walls.some(w => w.ext && w.rooms.includes(r.id) && (w.dir === 'h' ? (w.rooms[1] === r.id ? 'N' : 'S') : (w.rooms[1] === r.id ? 'W' : 'E')) === s);
    const winOn = s => ops.find(q => q.side === s && q.o.kind === 'window');
    if (r.type === 'bath') { // 문에서 먼 쪽부터 샤워 → 양변기 → 세면기, 문 없는 긴 벽 하나에 모은다(배관이 짧아짐)
      const ss = ['N', 'S', 'W', 'E'].filter(s => !doorsOn(s)), side = (ss.length ? ss : ['N']).sort((p, q) => len(b, q) - len(b, p) || Math.abs(sideAt(b, q) - axis(q, D)) - Math.abs(sideAt(b, p) - axis(p, D)))[0];
      const h = side === 'N' || side === 'S', a0 = h ? b.x : b.y, L = len(b, side), far = Math.abs(D[h ? 0 : 1] - a0) > L / 2 ? 1 : -1, at = v => far > 0 ? a0 + v : a0 + L - v; // v=먼 끝에서부터 거리
      if (L >= 1900) { put('shower', '샤워', side, at(450), 900, 900, { cold: 1, hot: 1, drain: 50 }); put('wc', '양변기', side, at(1300), 400, 700, { cold: 1, drain: 100, soil: 1 }); put('basin', '세면기', side, at(Math.min(L - 300, 1950)), 550, 450, { cold: 1, hot: 1, drain: 50 }); }
      else { put('wc', '양변기', side, at(400), 400, 700, { cold: 1, drain: 100, soil: 1 }); put('basin', '세면기', side, at(Math.min(L - 280, 1050)), 500, 450, { cold: 1, hot: 1, drain: 50 }); }
    } else if (r.type === 'shop' && r.w * r.h > 15e6) { // 가게: 안쪽 벽에 작은 싱크 하나
      const side = ['N', 'W', 'E', 'S'].sort((p, q) => so(q) - so(p))[0]; function so(s) { return (extOn(s) ? 0 : 2) - ops.filter(q => q.side === s).length * 4 + len(b, s) / 9000; }
      const h = side === 'N' || side === 'S', a0 = h ? b.x : b.y; if (!ops.some(q => q.side === side && Math.abs(q.c[h ? 0 : 1] - a0 - 600) < q.o.w / 2 + 650)) put('sink', '싱크', side, a0 + 600, 800, 600, { cold: 1, hot: 1, drain: 50 });
    } else if (r.type === 'kitchen') {
      const side = ['N', 'S', 'W', 'E'].sort((p, q) => sc(q) - sc(p))[0]; function sc(s) { return (extOn(s) ? 4 : 0) + (winOn(s) && winOn(s).o.sill > 700 ? 3 : 0) - doorsOn(s) * 5 + len(b, s) / 3000; }
      const h = side === 'N' || side === 'S', a0 = h ? b.x : b.y, L = len(b, side), W = winOn(side), c = W ? W.c[h ? 0 : 1] : a0 + L / 2, sk = Math.min(a0 + L - 600, Math.max(a0 + 600, c)), dir = sk - a0 > L / 2 - 1 ? -1 : 1;
      put('sink', '싱크', side, sk, 800, 600, { cold: 1, hot: 1, drain: 50 }); const ck = sk + dir * 1250, ok = v => v > a0 + 350 && v < a0 + L - 350;
      if (ok(ck)) put('cook', '인덕션', side, ck, 600, 600); if (ok(ck + dir * 1000) || !ok(sk - dir * 1100)) { if (ok(ck + dir * 1000)) put('fridge', '냉장고', side, dir > 0 ? a0 + L - 500 : a0 + 500, 900, 750); } else put('fridge', '냉장고', side, dir > 0 ? a0 + 500 : a0 + L - 500, 900, 750);
    } else if (r.type === 'utility' || r.type === 'boiler') {
      const side = ['N', 'S', 'W', 'E'].sort((p, q) => sc(q) - sc(p))[0]; function sc(s) { return (extOn(s) ? 5 : 0) - doorsOn(s) * 6 + len(b, s) / 3000; }
      const h = side === 'N' || side === 'S', a0 = h ? b.x : b.y, L = len(b, side), g = Math.min(700, L / 3);
      if (r.type === 'utility') put('wash', '세탁기', side, a0 + 380, 650, 650, { cold: 1, hot: 1, drain: 50 });
      if (r.type === 'boiler' || !floor.rooms.some(q => q.type === 'boiler')) if (!out.some(q => q.type === 'boiler')) put('boiler', '보일러', side, a0 + L - Math.max(280, g / 2), 450, 350, { cold: 1, hot: 1 });
      out.push({ id: r.id + '_fd', type: 'fd', name: '바닥배수', x: b.x + b.w / 2, y: b.y + b.h * 0.62, w: 150, h: 150, n: [0, 0], room: r, drain: 50 });
    }
  }
  return out;
}
const sideAt = (b, s) => ({ N: b.y, S: b.y + b.h, W: b.x, E: b.x + b.w })[s], axis = (s, D) => s === 'N' || s === 'S' ? D[1] : D[0];
/** 보일러가 어느 층에도 없으면 1층 주방(없으면 첫 방) 옆에 있다고 본다 */
export function allFixtures(d) {
  const subs = subsOf(d); if (subs) { const L = subs.map(allFixtures); return liveFloors(d).map(f => ({ floor: f, list: L.flat().filter(x => x.floor.index === f.index).flatMap(x => x.list) })); } // 여러 집: 보일러도 집마다
  const fs = liveFloors(d).map(f => ({ floor: f, list: fixturesOf(f) })); let seen = false; if (!isHome(d)) { fs.forEach(x => { x.list = x.list.filter(q => q.type !== 'boiler' && q.type !== 'shower'); }); return fs; } // 보일러는 집 전체에 한 대
  fs.forEach(x => { x.list = x.list.filter(q => q.type !== 'boiler' || (!seen && (seen = true))); });
  if (!seen && fs[0]) { const f = fs[0].floor, r = f.rooms.find(q => ['storage', 'kitchen', 'hall'].includes(q.type)) || f.rooms[0], b = inner(f, r); fs[0].list.push({ id: 'boiler_auto', type: 'boiler', name: '보일러(위치 협의)', x: b.x + b.w - 300, y: b.y + b.h - 250, w: 450, h: 350, side: 'S', n: [0, -1], room: r, cold: 1, hot: 1 }); }
  return fs;
}
