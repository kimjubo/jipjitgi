// 집 모델: 모든 화면이 공유하는 순수 기하 계산. 단위 mm, 각도 deg. x=동, y=남(도면 아래), z=위.
// 방(room)은 벽 "중심선" 기준 직사각형이다. 벽은 저장하지 않고 방에서 유도한다.
export const ROOM_TYPES = {
  living:{label:'거실',color:'#eadbc6'}, kitchen:{label:'주방',color:'#ece3bd'}, bed:{label:'침실',color:'#d5e2e8'},
  master:{label:'안방',color:'#c3d6df'}, bath:{label:'욕실',color:'#c0dfdd',wet:true}, entry:{label:'현관',color:'#dcd8d0'},
  hall:{label:'복도',color:'#eeeae2'}, dress:{label:'드레스룸',color:'#dfdce6'}, utility:{label:'다용도실',color:'#d3e2d3',wet:true},
  study:{label:'서재',color:'#d9dcef'}, stairs:{label:'계단',color:'#d8d8d4'}, storage:{label:'창고',color:'#ddd9d2'},
  boiler:{label:'보일러실',color:'#d9cfc9',wet:true}, lift:{label:'엘리베이터',color:'#cdd3dc',shaft:true}, shop:{label:'가게',color:'#f0d9c0'}, office:{label:'사무실',color:'#dfe0ea'}, core:{label:'공용 복도',color:'#e3e3de',common:true},
  void:{label:'오픈(보이드)',color:'#ffffff',noArea:true}, etc:{label:'기타',color:'#e8e8e4'}
};
export const MAX_FLOORS = 5; // 앱이 다루는 가장 높은 층수
// 벽 레이어: 바깥 → 안. t=mm, k=열전도율 W/mK (설계값, 대표값)
export const SYSTEMS = {
  '목구조':{ label:'경량목구조', ext:[['외장 마감',18,0.35],['통기층(쫄대)',19,0],['투습방수지',1,0],['EPS 외단열',50,0.034],['OSB 합판',11,0.13],['2x6 스터드+글라스울 R21',140,0.044],['석고보드 2겹',19,0.18]],
    int:[['석고보드 2겹',19,0.18],['2x4 스터드+흡음재',89,0.044],['석고보드 2겹',19,0.18]], slab:300 },
  '철근콘크리트':{ label:'철근콘크리트', ext:[['외장 마감',20,0.6],['비드법 2종 단열재',150,0.031],['철근콘크리트',200,1.6],['석고보드 2겹',19,0.18]],
    int:[['석고보드',10,0.18],['철근콘크리트/조적',150,1.6],['석고보드',10,0.18]], slab:210 },
  '경량철골':{ label:'경량철골(스틸하우스)', ext:[['외장 마감',18,0.35],['통기층(쫄대)',19,0],['투습방수지',1,0],['EPS 외단열',100,0.031],['OSB 합판',11,0.13],['스틸 스터드 140+글라스울',140,0.07],['석고보드 2겹',19,0.18]],
    int:[['석고보드 2겹',19,0.18],['스틸 스터드 90',90,0.07],['석고보드 2겹',19,0.18]], slab:300 },
  '조적':{ label:'조적조(벽돌)', ext:[['치장벽돌',90,0.6],['공기층',20,0],['비드법 2종 단열재',130,0.031],['시멘트벽돌 1.0B',190,0.6],['미장·석고보드',19,0.18]],
    int:[['미장',15,1.0],['시멘트벽돌 0.5B',90,0.6],['미장',15,1.0]], slab:210 }
};
// 추운 지역에서 별표 1 한도(engine/energy.js LIMITS)를 지키는 단열재 두께 mm. 여기 없는 지역은 SYSTEMS 기본값 그대로
const WALL_INSUL = { '목구조': { 중부1: 80 }, '철근콘크리트': { 중부1: 180 }, '경량철골': { 중부1: 120 }, '조적': { 중부1: 160 } };
const ROOF_INSUL = { '경량철골': { 중부1: 100, 중부2: 100, 남부: 70 } };
/** 지역에 맞춘 벽 층(바깥→안). climate 를 안 주면 SYSTEMS 기본값. 벽 두께·층을 읽을 때는 SYSTEMS 대신 이걸 써라 */
export function systemLayers(system, climate, ext = true) {
  const L = SYSTEMS[system][ext ? 'ext' : 'int'], t = ext && WALL_INSUL[system]?.[climate];
  return t ? L.map(l => /EPS|비드법/.test(l[0]) ? [l[0], Math.max(t, l[1]), l[2]] : l) : L;
}
/** 지붕 비드법 2종 단열재 전체 두께 mm. 목구조·경량철골은 서까래 안쪽 추가분, 나머지는 슬래브 위(두 겹) */
export const roofInsul = (system, climate) => system === '목구조' || system === '경량철골' ? ROOF_INSUL[system]?.[climate || '중부2'] || 50 : 220;
export const wallThickness = (sys, ext, climate) => systemLayers(sys, climate, ext).reduce((s, l) => s + l[1], 0);

let seq = 0;
export const uid = (p = 'i') => p + Date.now().toString(36) + (seq++).toString(36);
const R = (id, name, type, x, y, w, h) => ({ id, name, type, x, y, w, h });
// opening: kind door|window|open. (x,y)=벽 중심선 위 개구부 중심점. dir 'h'(동서로 뻗은 벽)|'v'(남북 벽). sill=바닥에서 창 아래까지.
const O = (id, kind, style, x, y, dir, w, h, sill = 0, flip = 0) => ({ id, kind, style, x, y, dir, w, h, sill, flip });

export function defaultProject() {
  return {
    v: 1,
    meta: { name: '우리 집', owner: '', address: '', createdAt: Date.now(), startDate: '', sample: true },
    site: { poly: [[0,0],[22000,0],[22000,20000],[0,20000]], north: 0, zone: '계획관리지역', eupmyeon: true, landCategory: '대',
      roads: [{ edge: 0, width: 6000 }], climate: '중부2', water: '상수도', sewer: '정화조', slopePct: 2, landPricePerM2: 300000, nearForest: false },
    house: {
      use: 'house', // 건물 종류. js/data/uses.js USES
      system: '목구조', pos: { x: 4700, y: 6500 }, // 집 원점(방 좌표 0,0)의 대지 좌표
      floors: [{ id: 'f1', name: '1층', height: 2900, ceiling: 2400, rooms: [
        R('r1','안방 욕실','bath',0,0,1800,2400), R('r2','다용도실','utility',1800,0,2100,2400), R('r3','드레스룸','dress',0,2400,3900,1200),
        R('r4','안방','master',0,3600,3900,4200), R('r5','주방·식당','kitchen',3900,0,4800,3600), R('r6','거실','living',3900,3600,4800,4200),
        R('r7','현관','entry',8700,0,1800,2400), R('r8','욕실','bath',10500,0,2100,2400), R('r9','복도','hall',8700,2400,3900,1200), R('r10','침실','bed',8700,3600,3900,4200)
      ], openings: [
        O('d1','door','현관문',9600,0,'h',1000,2100), O('d2','door','중문',9600,2400,'h',1000,2100), O('d3','door','여닫이문',11600,2400,'h',800,2100),
        O('d4','door','여닫이문',10600,3600,'h',900,2100), O('d5','door','여닫이문',3900,4200,'v',900,2100), O('d6','door','여닫이문',900,2400,'h',800,2100),
        O('d7','door','미닫이문',1950,3600,'h',900,2100), O('d8','door','여닫이문',3900,1500,'v',800,2100),
        O('o1','open','오픈',6300,3600,'h',4500,2400), O('o2','open','오픈',8700,3000,'v',1000,2400),
        O('w1','window','미서기창',6300,7800,'h',3000,2100,100), O('w2','window','미서기창',1950,7800,'h',1800,1500,700), O('w3','window','미서기창',10650,7800,'h',1800,1500,700),
        O('w4','window','미서기창',6300,0,'h',1800,900,1200), O('w5','window','프로젝트창',900,0,'h',600,600,1600), O('w6','window','프로젝트창',11550,0,'h',600,600,1600),
        O('w7','window','프로젝트창',2850,0,'h',600,900,1300), O('w8','window','프로젝트창',0,5700,'v',900,1200,900), O('w9','window','프로젝트창',12600,5700,'v',900,1200,900)
      ] }],
      roof: { type: '박공', pitch: 0.4, overhang: 600, ridge: 'x', low: 'S' }, // type 박공|외쪽|모임|평지붕. pitch=높이/밑변. ridge 용마루 방향 x|y. low=외쪽 낮은 쪽 N|S|E|W
      foundation: { type: '매트기초', height: 400, depth: 900, thick: 300 }, // height=지반~1층 바닥(GL 위)
      finishes: { ext: '시멘트사이딩', extColor: '#f2f0ea', roof: '컬러강판', roofColor: '#3a3d42', floor: '강마루', wall: '실크벽지', heating: '가스보일러 온수난방' }
    },
    ext: {} // 화면별 저장칸: ext.docs, ext.budget, ext.schedule, ext.materials, ext.team, ext.log, ext.build, ext.ask ...
  };
}

/* ---------- 직사각형 집합 연산 ---------- */
const uniq = a => [...new Set(a)].sort((p, q) => p - q);
function grid(rects, extra = []) {
  const all = rects.concat(extra), xs = uniq(all.flatMap(r => [r.x, r.x + r.w])), ys = uniq(all.flatMap(r => [r.y, r.y + r.h]));
  const inside = (rs, cx, cy) => rs.some(r => cx > r.x && cx < r.x + r.w && cy > r.y && cy < r.y + r.h);
  return { xs, ys, inside };
}
/** 겹칠 수 있는 rects의 합집합(minus 제외)을 겹치지 않는 직사각형들로 */
export function unionRects(rects, minus = []) {
  if (!rects.length) return [];
  const { xs, ys, inside } = grid(rects, minus), out = [];
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    const cx = (xs[i] + xs[i+1]) / 2, cy = (ys[j] + ys[j+1]) / 2;
    if (!inside(rects, cx, cy) || inside(minus, cx, cy)) continue;
    const last = out[out.length - 1];
    if (last && last.y === ys[j] && last.x + last.w === xs[i]) last.w += xs[i+1] - xs[i];
    else out.push({ x: xs[i], y: ys[j], w: xs[i+1] - xs[i], h: ys[j+1] - ys[j] });
  }
  for (let a = 0; a < out.length; a++) for (let b = a + 1; b < out.length; b++) // 세로 병합
    if (out[a].x === out[b].x && out[a].w === out[b].w && out[a].y + out[a].h === out[b].y) { out[a].h += out[b].h; out.splice(b, 1); b = a; }
  return out;
}
/** 합집합 외곽선(구멍 포함) → 닫힌 점열 배열. 바깥 고리는 화면상 시계방향 */
export function outlineLoops(rects, minus = []) {
  if (!rects.length) return [];
  const { xs, ys, inside } = grid(rects, minus), nx = xs.length - 1, ny = ys.length - 1;
  const on = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && inside(rects, (xs[i]+xs[i+1])/2, (ys[j]+ys[j+1])/2) && !inside(minus, (xs[i]+xs[i+1])/2, (ys[j]+ys[j+1])/2);
  const next = new Map(), add = (a, b) => { const k = a.join(); (next.get(k) || next.set(k, []).get(k)).push(b); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (on(i, j)) {
    if (!on(i, j-1)) add([i,j],[i+1,j]); if (!on(i+1, j)) add([i+1,j],[i+1,j+1]);
    if (!on(i, j+1)) add([i+1,j+1],[i,j+1]); if (!on(i-1, j)) add([i,j+1],[i,j]);
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value; let cur = start.split(',').map(Number), prev = null; const pts = [];
    do {
      const k = cur.join(), list = next.get(k); let n = 0;
      if (list.length > 1 && prev) n = Math.max(0, list.findIndex(q => (cur[0]-prev[0])*(q[1]-cur[1]) - (cur[1]-prev[1])*(q[0]-cur[0]) > 0));
      const to = list.splice(n, 1)[0]; if (!list.length) next.delete(k);
      pts.push([xs[cur[0]], ys[cur[1]]]); prev = cur; cur = to;
    } while (cur.join() !== start);
    loops.push(pts.filter((p, i) => { const a = pts[(i+pts.length-1)%pts.length], b = pts[(i+1)%pts.length]; return !((a[0]===p[0]&&p[0]===b[0])||(a[1]===p[1]&&p[1]===b[1])); }));
  }
  return loops;
}
export const polyArea = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i+1)%p.length]; return s + a[0]*b[1] - b[0]*a[1]; }, 0) / 2);
export const bboxOf = rects => { const x = Math.min(...rects.map(r=>r.x)), y = Math.min(...rects.map(r=>r.y)); return { x, y, w: Math.max(...rects.map(r=>r.x+r.w)) - x, h: Math.max(...rects.map(r=>r.y+r.h)) - y }; };
const M2 = 1e6, sum = (a, f) => a.reduce((s, v) => s + f(v), 0);

/* ---------- 벽 유도 ---------- */
export function wallsOf(floor, system, climate) {
  const segs = [];
  for (const dir of ['h', 'v']) {
    const h = dir === 'h', lines = new Map();
    for (const r of floor.rooms) for (const side of [0, 1]) {
      const at = h ? r.y + side * r.h : r.x + side * r.w;
      (lines.get(at) || lines.set(at, []).get(at)).push({ a: h ? r.x : r.y, b: h ? r.x + r.w : r.y + r.h, id: r.id, side });
    }
    for (const [at, es] of lines) {
      const cuts = uniq(es.flatMap(e => [e.a, e.b])); let last = null;
      for (let i = 0; i < cuts.length - 1; i++) {
        const m = (cuts[i] + cuts[i+1]) / 2, plus = es.find(e => e.side === 0 && e.a < m && e.b > m), minus = es.find(e => e.side === 1 && e.a < m && e.b > m);
        if (!plus && !minus) { last = null; continue; }
        const A = minus ? minus.id : null, B = plus ? plus.id : null; // A=북/서쪽 방, B=남/동쪽 방
        if (last && last.b === cuts[i] && last.A === A && last.B === B) { last.b = cuts[i+1]; continue; }
        last = { dir, at, a: cuts[i], b: cuts[i+1], A, B }; segs.push(last);
      }
    }
  }
  return segs.map(s => {
    const ext = !s.A || !s.B, h = s.dir === 'h';
    return { id: `${s.dir}${s.at}_${s.a}`, dir: s.dir, at: s.at, a: s.a, b: s.b, len: s.b - s.a, ext,
      x1: h ? s.a : s.at, y1: h ? s.at : s.a, x2: h ? s.b : s.at, y2: h ? s.at : s.b,
      thick: wallThickness(system, ext, climate), rooms: [s.A, s.B], // [북/서쪽 방 id|null, 남/동쪽 방 id|null]
      face: ext ? (h ? (s.A ? 'S' : 'N') : (s.A ? 'E' : 'W')) : null, openings: [] };
  });
}

/* ---------- 전체 유도 ---------- */
export function derive(p) {
  const H = p.house, warnings = [], fnd = H.foundation.height; let z = fnd;
  const floors = H.floors.map((f, index) => {
    const rooms = f.rooms, walls = rooms.length ? wallsOf(f, H.system, p.site.climate) : [], orphans = [];
    for (const o of f.openings) {
      const c = o.dir === 'h' ? o.x : o.y, at = o.dir === 'h' ? o.y : o.x;
      const w = walls.find(w => w.dir === o.dir && Math.abs(w.at - at) < 60 && c > w.a && c < w.b);
      if (!w) { orphans.push(o); continue; }
      const off = c - o.w / 2 - w.a; // off=벽 시작점(a)에서 개구부 시작까지
      w.openings.push({ ...o, off, fits: off >= 0 && off + o.w <= w.len, src: o });
    }
    walls.forEach(w => w.openings.sort((a, b) => a.off - b.off));
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) { const a = rooms[i], b = rooms[j];
      if (Math.min(a.x+a.w,b.x+b.w) - Math.max(a.x,b.x) > 1 && Math.min(a.y+a.h,b.y+b.h) - Math.max(a.y,b.y) > 1) warnings.push({ floor: f.id, msg: `${f.name} ${a.name}·${b.name} 겹침`, ids: [a.id, b.id] }); }
    orphans.forEach(o => warnings.push({ floor: f.id, msg: `${f.name} ${o.style}이(가) 벽 위에 없음`, ids: [o.id] }));
    walls.forEach(w => w.openings.forEach(o => { if (!o.fits) warnings.push({ floor: f.id, msg: `${f.name} ${o.style} 폭이 벽보다 큼`, ids: [o.id] }); }));
    const rects = unionRects(rooms), area = sum(unionRects(rooms, rooms.filter(r => ROOM_TYPES[r.type]?.noArea)), r => r.w * r.h) / M2;
    const out = { id: f.id, index, name: f.name, height: f.height, ceiling: f.ceiling, z0: z, z1: z + f.height, rooms: rooms.map(r => ({ ...r, area: r.w * r.h / M2 })), walls, orphans, rects, loops: outlineLoops(rooms), bbox: rooms.length ? bboxOf(rooms) : { x:0,y:0,w:0,h:0 }, area };
    z += f.height; return out;
  });
  const top = floors[floors.length - 1], ro = H.roof, grow = (rs, d) => unionRects(rs.map(r => ({ x: r.x-d, y: r.y-d, w: r.w+2*d, h: r.h+2*d })));
  const mk = (level, rects, type, z0) => {
    const b = bboxOf(rects), pitch = type === '평지붕' ? 0 : ro.pitch, cx = b.x + b.w/2, cy = b.y + b.h/2;
    const over = type === '평지붕' ? 0 : ro.overhang, cover = over ? grow(rects, over) : rects, plan = sum(cover, r => r.w * r.h) / M2, wings = type === '박공' || type === '모임' ? splitWings() : [];
    /** ㄱ·ㄷ자 집을 날개(그 안에 들어가는 가장 큰 직사각형들)로 나눈다. 네모난 집이거나 나눌 수 없으면 한 덩어리 → [{rect, ridge, rise, span:[용마루가 이어지는 구간]}] */
    function splitWings() {
      const hip = type === '모임', one = [{ rect: b, ridge: hip ? (b.w >= b.h ? 'x' : 'y') : ro.ridge, rise: pitch * (hip ? Math.min(b.w, b.h) : ro.ridge === 'x' ? b.h : b.w) / 2 }], has = (R, x, y) => R.some(r => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
      let F = rects;
      for (let turn = 0; turn < 40; turn++) {
        const pts = outlineLoops(F).flat(), xs = uniq(pts.map(q => q[0])), ys = uniq(pts.map(q => q[1])), all = []; if (pts.length <= 4) return one;
        const full = (i, j, k, l) => { for (let u = i; u < k; u++) for (let v = j; v < l; v++) if (!has(F, (xs[u] + xs[u+1]) / 2, (ys[v] + ys[v+1]) / 2)) return false; return true; };
        for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) for (let k = i + 1; k < xs.length; k++) for (let l = j + 1; l < ys.length; l++) { if (!full(i, j, k, l)) break; all.push({ x: xs[i], y: ys[j], w: xs[k] - xs[i], h: ys[l] - ys[j] }); }
        const big = all.filter(r => !all.some(q => q !== r && q.x <= r.x && q.y <= r.y && q.x + q.w >= r.x + r.w && q.y + q.h >= r.y + r.h)), W = big.map(r => { const ridge = r.w > r.h ? 'x' : r.w < r.h ? 'y' : ro.ridge; return { rect: r, ridge, rise: pitch * Math.min(r.w, r.h) / 2 }; });
        W.sort((p, q) => q.rise - p.rise || (q.ridge === ro.ridge) - (p.ridge === ro.ridge) || q.rect.w * q.rect.h - p.rect.w * p.rect.h);
        if (hip) return W;
        // 박공: 용마루 끝은 더 높은 날개의 용마루에 물려 끝나거나(골짜기), 바깥벽 위 박공으로 끝나야 한다. 둘 다 아니면 얕은 들고남이라 그 홈을 메워 한 지붕으로 덮는다
        const E = W.map(w => { const r = w.rect, X = w.ridge === 'x'; return X ? { X, a: r.x, b: r.x + r.w, c: r.y, d: r.y + r.h } : { X, a: r.y, b: r.y + r.h, c: r.x, d: r.x + r.w }; }), at = (e, t, u) => e.X ? [t, u] : [u, t]; let bad = -1;
        W.forEach((w, i) => { const e = E[i]; w.span = [e.a, e.b].map((t, n) => { const s = n ? 1 : -1, m = W.findIndex((q, j) => j < i && q.ridge !== w.ridge && t >= E[j].c && t <= E[j].d && q.span?.[0] <= e.c && q.span[1] >= e.d);
          if (m >= 0) return (E[m].c + E[m].d) / 2; const g = uniq([e.c, e.d, ...(e.X ? ys : xs).filter(v => v > e.c && v < e.d)]); if (g.some((v, q) => q && has(F, ...at(e, t + s * 5, (v + g[q-1]) / 2)))) bad = bad < 0 ? i : bad; return t + s * (over + 400); }); });
        const hOf = (i, x, y) => { const e = E[i], t = e.X ? x : y, u = e.X ? y : x; return t < W[i].span[0] || t > W[i].span[1] ? -1e9 : Math.min(u - e.c, e.d - u); };
        if (bad < 0) bad = W.findIndex((w, i) => { const e = E[i]; return w.span.some((t, n) => { const s = n ? 1 : -1, z = n ? e.b : e.a; if (t !== z + s * (over + 400)) return false; // 박공 끝 바로 너머에 다른 지붕이 더 낮게 이어지면 안 된다
          for (let u = e.c - over + 10; u < e.d + over; u += 50) { const q = at(e, z + s * (over + 5), u); if (has(cover, ...q) && W.every((_, j) => j === i || hOf(j, ...q) < hOf(i, ...q) - 1)) return true; } return false; }); });
        if (bad < 0) return W;
        const r = W[bad].rect, hull = W.filter((_, i) => i !== bad).map(q => bboxOf([r, q.rect])).map(h => ({ h, add: sum(unionRects([h], F), q => q.w * q.h) })).sort((p, q) => p.add - q.add)[0]; if (!hull) return one; F = unionRects([...F, hull.h]);
      }
      return one;
    }
    const wingZ = (w, x, y, ends = true) => { const r = w.rect, dx = Math.min(x - r.x, r.x + r.w - x), dy = Math.min(y - r.y, r.y + r.h - y); if (type === '모임') return Math.min(dx, dy); const t = w.ridge === 'x' ? x : y; return ends && (t < w.span[0] || t > w.span[1]) ? -Infinity : w.ridge === 'x' ? dy : dx; };
    const zAt = (x, y) => { // 지붕 바탕면 높이. 처마로 나가면 z0보다 낮아진다(경사 연장)
      if (wings.length > 1) { let m = -Infinity; for (const w of wings) m = Math.max(m, wingZ(w, x, y)); if (m === -Infinity) for (const w of wings) m = Math.max(m, wingZ(w, x, y, false)); return z0 + pitch * m; } // 날개 여럿: 더 높은 쪽이 보인다 → 만나는 선이 골짜기
      if (type === '박공') return z0 + pitch * (ro.ridge === 'x' ? b.h/2 - Math.abs(y - cy) : b.w/2 - Math.abs(x - cx));
      if (type === '모임') return z0 + pitch * Math.min(x - b.x, b.x + b.w - x, y - b.y, b.y + b.h - y);
      if (type === '외쪽') return z0 + pitch * ({ S: b.y + b.h - y, N: y - b.y, E: b.x + b.w - x, W: x - b.x })[ro.low || 'S'];
      return z0; };
    const rise = wings.length > 1 ? Math.max(...wings.map(w => w.rise)) : type === '박공' ? pitch * (ro.ridge === 'x' ? b.h : b.w) / 2 : type === '모임' ? pitch * Math.min(b.w, b.h) / 2 : type === '외쪽' ? pitch * ('NS'.includes(ro.low || 'S') ? b.h : b.w) : 600;
    return { level, type, rects, cover, wings, bbox: b, z0, rise, pitch, overhang: over, parapet: type === '평지붕' ? 600 : 0, zAt, planArea: plan, area: plan * Math.hypot(1, pitch), loops: outlineLoops(cover) };
  };
  const roofs = [];
  floors.forEach((f, i) => { if (!f.rooms.length) return;
    if (f === top) roofs.push(mk(i, f.rects, ro.type, f.z1));
    else { const rest = unionRects(f.rects, floors[i+1].rects); if (rest.length) roofs.push(mk(i, rest, '평지붕', f.z1)); } }); // 윗층이 안 덮는 부분=평지붕(테라스)
  const allRects = unionRects(floors.flatMap(f => f.rects)), siteArea = polyArea(p.site.poly) / M2;
  const buildingArea = sum(allRects, r => r.w * r.h) / M2, grossArea = sum(floors, f => f.area);
  const mainRoof = roofs.find(r => r.level === floors.length - 1), ridgeZ = mainRoof ? mainRoof.z0 + mainRoof.rise + (mainRoof.type === '외쪽' ? mainRoof.pitch * mainRoof.overhang : 0) : z; // 외쪽지붕은 높은 쪽 처마 끝이 꼭대기
  const areas = { site: siteArea, building: buildingArea, gross: grossArea, bcr: buildingArea / siteArea * 100, far: grossArea / siteArea * 100, eaveHeight: z, height: ridgeZ, floors: floors.length };
  // 물량 기초값 (㎡, m, 개)
  const q = { extWallGross: 0, extWallNet: 0, gable: 0, intWallNet: 0, windowArea: 0, extDoorArea: 0, intDoors: 0, extPerimeter: 0, slabArea: floors[0]?.area || 0, roofArea: sum(roofs, r => r.area), wetFloor: 0, wetWall: 0, floorFinish: 0, ceiling: 0, intWallFace: 0, extLen: 0, intLen: 0 };
  floors.forEach(f => {
    f.walls.forEach(w => {
      const L = w.len / 1000, hh = f.height / 1000, op = sum(w.openings, o => o.w * o.h) / M2;
      if (w.ext) { q.extLen += L; q.extWallGross += L * hh; q.extWallNet += L * hh - op;
        w.openings.forEach(o => { if (o.kind === 'window') q.windowArea += o.w*o.h/M2; else if (o.kind === 'door') q.extDoorArea += o.w*o.h/M2; });
        if (f === top && mainRoof && mainRoof.type !== '평지붕') { const n = 20; let s = 0; for (let i = 0; i < n; i++) { const t = w.a + (i+.5)/n*w.len; s += Math.max(0, mainRoof.zAt(w.dir==='h'?t:w.at, w.dir==='h'?w.at:t) - f.z1); } q.gable += s / n / 1000 * L; }
        q.intWallFace += L * f.ceiling/1000 - op;
      } else { q.intLen += L; q.intWallNet += L * hh - op; q.intDoors += w.openings.filter(o => o.kind === 'door').length; q.intWallFace += 2 * (L * f.ceiling/1000 - op); }
    });
    f.rooms.forEach(r => { const t = ROOM_TYPES[r.type] || {}; if (t.noArea || t.shaft) return; if (t.wet) { q.wetFloor += r.area; q.wetWall += 2*(r.w+r.h)/1000*f.ceiling/1000; } else q.floorFinish += r.area; q.ceiling += r.area; });
  });
  q.extPerimeter = floors[0] ? sum(floors[0].walls.filter(w => w.ext), w => w.len) / 1000 : 0; q.extWallNet += q.gable;
  // 대지 경계 이격
  const hp = H.pos, pts = allRects.flatMap(r => [[r.x,r.y],[r.x+r.w,r.y],[r.x+r.w,r.y+r.h],[r.x,r.y+r.h]]).map(([x,y]) => [x+hp.x, y+hp.y]);
  const edges = p.site.poly.map((a, i, P) => { const b = P[(i+1)%P.length], L = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1; let c = [0,0]; P.forEach(v => { c[0]+=v[0]/P.length; c[1]+=v[1]/P.length; });
    const sd = v => ((b[0]-a[0])*(v[1]-a[1]) - (b[1]-a[1])*(v[0]-a[0])) / L, s = Math.sign(sd(c)) || 1, out = [ (b[1]-a[1])/L*s, -(b[0]-a[0])/L*s ];
    const ang = p.site.north * Math.PI / 180, ny = out[1]*Math.cos(ang) - out[0]*Math.sin(ang), nx = out[0]*Math.cos(ang) + out[1]*Math.sin(ang);
    return { index: i, a, b, len: L, outward: out, face: Math.abs(ny) >= Math.abs(nx) ? (ny < 0 ? 'N' : 'S') : (nx > 0 ? 'E' : 'W'), setback: pts.length ? Math.min(...pts.map(v => sd(v)*s)) : 0, road: p.site.roads.find(r => r.edge === i) || null }; });
  if (edges.some(e => e.setback < 0)) warnings.push({ msg: '집이 대지 경계를 벗어남', ids: [] });
  return { floors, roofs, mainRoof, footprint: allRects, footprintLoops: outlineLoops(allRects), areas, q, edges, warnings };
}
export const PYEONG = 3.305785;
