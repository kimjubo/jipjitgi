// 집 모델 → IFC4 파일(BIM 프로그램용). 길이 mm, 넓이 ㎡. 좌표: x 동, y 북, z 위. 원점 = 대지 좌표 원점, z 0 = 지반(GL).
// 두께와 높이는 단면도(drawings/sections.js build)와 같은 값을 쓴다. 형태 검토용이고 허가 도서가 아니다.
// 규격: ISO 16739-1:2018(IFC4). 검사: test/export.mjs(문법·개수·넓이), 스키마 검증은 ifcopenshell 로 따로 돌렸다.
import { SYSTEMS, systemLayers, ROOM_TYPES } from '../core/model.js';
import { build } from '../drawings/sections.js';
import { doorSwing } from '../drawings/plan-parts.js';
import { stackT } from '../drawings/details/common.js';
import { uValue } from '../engine/energy.js';
import { bld as complexOf, POST, BEAM } from '../drawings/units.js';
import { pilotiBeams } from '../drawings/sys/piloti.js';
import { Step, S, I, E, N, T, ifcGuid } from './step.js';
import { grow, wallBox, trimWall, regions, regionArea, floorHoles, roofFacets, wallTop, parapets, unionRects, innerRect } from './solid.js';

const M2 = 1e6, ROOF_FIN = 30, SLIDE = /미닫이|미서기|슬라이딩|포켓|연동|중문/, sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
export const IFC_NOTE = '형태 검토용. 건축허가·신고 도서가 아님. 치수·재료·구조는 건축사와 기술자가 다시 확인할 것';

/** buildIFC(project, d) → {text, stats:{storeys, walls, parapets, doors, windows, openings, spaces, slabs, roofFaces}, skipped:[빠진 창·문 이름]} */
export function buildIFC(project, d, { now = new Date() } = {}) {
  const f = new Step(), H = project.house, B = build(project, d), sys = SYSTEMS[H.system] ? H.system : '목구조', name = project.meta?.name || '우리 집', climate = project.site.climate;
  const stats = { storeys: 0, walls: 0, parapets: 0, doors: 0, windows: 0, openings: 0, spaces: 0, slabs: 0, roofFaces: 0 }, skipped = [], used = new Set();
  const gid = key => { let k = key, n = 1; while (used.has(k)) k = `${key}~${++n}`; used.add(k); return S(ifcGuid(`${project.meta?.createdAt || ''}|${k}`)); };

  /* ---------- 점·자리·입체 ---------- */
  const pt = (...c) => f.once('IFCCARTESIANPOINT', c), dir = (...c) => f.once('IFCDIRECTION', c.map(v => N(v, 9)));
  const axis = (o, z, x) => f.once('IFCAXIS2PLACEMENT3D', pt(...o), z ? dir(...z) : null, x ? dir(...x) : null), place = (rel, o = [0, 0, 0], x) => f.add('IFCLOCALPLACEMENT', rel, axis(o, x ? [0, 0, 1] : null, x ? [...x, 0] : null));
  const closed = pts => f.add('IFCPOLYLINE', [...pts, pts[0]].map(p => pt(...p))), poly = (outer, holes = []) => holes.length ? f.add('IFCARBITRARYPROFILEDEFWITHVOIDS', E('AREA'), null, closed(outer), holes.map(closed)) : f.add('IFCARBITRARYCLOSEDPROFILEDEF', E('AREA'), null, closed(outer));
  const rectP = (w, h, cx = 0, cy = 0) => f.once('IFCRECTANGLEPROFILEDEF', E('AREA'), null, f.once('IFCAXIS2PLACEMENT2D', pt(cx, cy), null), w, h);
  const extrude = (profile, depth, pos = axis([0, 0, 0]), up = [0, 0, 1]) => f.add('IFCEXTRUDEDAREASOLID', profile, pos, dir(...up), depth);
  const box = (x0, x1, y0, y1, z0, z1) => extrude(rectP(x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2), z1 - z0, axis([0, 0, z0]));
  /** 벽면(가로 x, 높이 z)에 그린 모양을 두께 방향(y0→y1)으로 민다 */
  const upright = (profile, y0, y1) => extrude(profile, y1 - y0, axis([0, y1, 0], [0, -1, 0], [1, 0, 0]));
  const flip = l => l.map(([x, y]) => [x, -y]).reverse(), prism = (R, z0, z1) => R.map(r => extrude(poly(flip(r.outer), r.holes.map(flip)), z1 - z0, axis([0, 0, z0])));

  /* ---------- 단위·바탕 ---------- */
  const units = f.add('IFCUNITASSIGNMENT', [f.add('IFCSIUNIT', '*', E('LENGTHUNIT'), E('MILLI'), E('METRE')), f.add('IFCSIUNIT', '*', E('AREAUNIT'), null, E('SQUARE_METRE')), f.add('IFCSIUNIT', '*', E('VOLUMEUNIT'), null, E('CUBIC_METRE')), f.add('IFCSIUNIT', '*', E('PLANEANGLEUNIT'), null, E('RADIAN')), f.add('IFCSIUNIT', '*', E('THERMODYNAMICTEMPERATUREUNIT'), null, E('KELVIN'))]);
  const na = (project.site.north || 0) * Math.PI / 180, world = f.add('IFCGEOMETRICREPRESENTATIONCONTEXT', null, S('Model'), I(3), N(.01), axis([0, 0, 0]), dir(Math.sin(na), Math.cos(na)));
  const sub = (id, view) => f.add('IFCGEOMETRICREPRESENTATIONSUBCONTEXT', S(id), S('Model'), '*', '*', '*', '*', world, null, E(view), null), body = sub('Body', 'MODEL_VIEW'), axisC = sub('Axis', 'GRAPH_VIEW'), foot = sub('FootPrint', 'PLAN_VIEW');
  const shape = (items, extra = []) => f.add('IFCPRODUCTDEFINITIONSHAPE', null, null, [...extra, f.add('IFCSHAPEREPRESENTATION', body, S('Body'), S('SweptSolid'), items)]);

  const rgb = hex => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '') || [0, 'cc', 'cc', 'cc']; return f.once('IFCCOLOURRGB', null, ...m.slice(1).map(v => N(parseInt(v, 16) / 255, 3))); };
  const style = (label, hex, clear = 0) => f.once('IFCSURFACESTYLE', S(label), E('BOTH'), [f.once('IFCSURFACESTYLESHADING', rgb(hex), N(clear, 2))]);
  const LOOK = { ext: style(H.finishes.ext || '외벽', H.finishes.extColor), int: style('내벽', '#f3f1ec'), roof: style(H.finishes.roof || '지붕', H.finishes.roofColor), conc: style('콘크리트', '#b4b4ae'), floor: style(H.finishes.floor || '바닥', '#c9ab82'), glass: style('유리', '#bcd6d2', .6), frame: style('창틀', '#4a4d50'), door: style('문짝', '#9a7a56'), space: style('방', '#dfe8dd', .8) };
  const paint = (items, look) => { items.forEach(i => f.add('IFCSTYLEDITEM', i, [LOOK[look]], null)); return items; };

  /* ---------- 재료·속성·물량 ---------- */
  const mat = n => f.once('IFCMATERIAL', S(n), null, null), byMat = new Map(), useMat = (id, to) => (byMat.get(id) || byMat.set(id, []).get(id)).push(to);
  const layerSet = (label, L) => f.add('IFCMATERIALLAYERSET', L.map(([n, t]) => f.add('IFCMATERIALLAYER', mat(n), N(t), /통기층|공기층/.test(n) ? true : null, S(n), null, null, null)), S(label), null);
  const psets = [], sharedSet = new Map(), clean = o => Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '');
  const relate = (owner, set) => { const g = sharedSet.get(set); g ? g.push(owner) : sharedSet.set(set, [owner]); }, setCache = new Map();
  const pset = (owner, label, props) => { const list = clean(props); if (!list.length) return; const k = label + JSON.stringify(list.map(([n, v]) => [n, v.raw ?? v])); let id = setCache.get(k);
    if (!id) { id = f.add('IFCPROPERTYSET', gid('pset|' + k), null, S(label), null, list.map(([n, v]) => f.add('IFCPROPERTYSINGLEVALUE', S(n), null, typeof v === 'boolean' ? T('IFCBOOLEAN', v) : typeof v === 'string' ? T('IFCTEXT', S(v)) : v, null))); setCache.set(k, id); } relate(owner, id); };
  const qto = (key, owner, label, q) => { const kind = { L: 'IFCQUANTITYLENGTH', A: 'IFCQUANTITYAREA', V: 'IFCQUANTITYVOLUME', C: 'IFCQUANTITYCOUNT' }, list = clean(q); psets.push([owner, f.add('IFCELEMENTQUANTITY', gid('qto|' + label + key), null, S(label), null, null, list.map(([n, [k, v]]) => f.add(kind[k], S(n), null, null, N(v), null)))]); };

  /* ---------- 프로젝트·대지·건물 ---------- */
  const proj = f.add('IFCPROJECT', gid('project'), null, S(name), S(IFC_NOTE), null, S(name), S('형태 검토용 초안'), [world], units);
  const P = project.site.poly, sitePl = place(null), siteLine = f.add('IFCSHAPEREPRESENTATION', foot, S('FootPrint'), S('GeometricCurveSet'), [f.add('IFCGEOMETRICCURVESET', [f.add('IFCPOLYLINE', [...P, P[0]].map(([x, y]) => pt(x, -y, 0)))])]);
  const address = project.meta?.address ? f.add('IFCPOSTALADDRESS', null, null, null, null, [S(project.meta.address)], null, null, null, null, S('대한민국')) : null;
  const site = f.add('IFCSITE', gid('site'), null, S('대지'), null, null, sitePl, f.add('IFCPRODUCTDEFINITIONSHAPE', null, null, [siteLine]), null, E('ELEMENT'), null, null, N(0), null, address);
  const bldPl = place(sitePl, [H.pos.x, -H.pos.y, 0]), bld = f.add('IFCBUILDING', gid('building'), null, S(name), S(IFC_NOTE), null, bldPl, null, S(name), E('ELEMENT'), null, null, address);
  const agg = (key, owner, kids) => kids.length && f.add('IFCRELAGGREGATES', gid('agg|' + key), null, null, null, owner, kids);
  agg('project', proj, [site]); agg('site', site, [bld]);
  pset(proj, '집짓기_안내', { 쓰임: IFC_NOTE, 면적기준: '방과 층의 중심선면적은 벽 중심선 기준. 방의 NetFloorArea는 벽 안쪽 실제 바닥', 빠진것: '계단 디딤판, 기둥·보·서까래, 엘리베이터 기계와 피트, 가구, 전기·설비. 도면(PDF)을 볼 것' });
  pset(site, 'Pset_SiteCommon', { TotalArea: T('IFCAREAMEASURE', N(d.areas.site)) }); qto('site', site, 'Qto_SiteBaseQuantities', { GrossArea: ['A', d.areas.site] });
  pset(bld, 'Pset_BuildingCommon', { NumberOfStoreys: T('IFCINTEGER', I(d.floors.length)) });
  pset(bld, '집짓기_건물', { 구조방식: SYSTEMS[sys].label, 건축면적: T('IFCAREAMEASURE', N(d.areas.building)), 연면적: T('IFCAREAMEASURE', N(d.areas.gross)), 지붕: d.mainRoof?.type, 외장: H.finishes.ext, 지붕마감: H.finishes.roof, 단열지역: climate, 용도지역: project.site.zone });

  /* ---------- 벽 종류 ---------- */
  const EL = systemLayers(sys, climate), IL = SYSTEMS[sys].int, sets = { ext: layerSet('외벽', EL), int: layerSet('내벽', IL) }, U = uValue(EL, 'wall').U, members = { ext: [], int: [] };
  const types = Object.fromEntries(['ext', 'int'].map(k => { const n = `${k === 'ext' ? '외벽' : '내벽'} ${sum(k === 'ext' ? EL : IL, l => l[1])}`, t = f.add('IFCWALLTYPE', gid('walltype|' + k), null, S(n), null, null, null, null, null, null, E(k === 'ext' ? 'SOLIDWALL' : 'PARTITIONING')); useMat(sets[k], t); return [k, { t, n }]; }));
  const usage = (set, half, sense) => f.once('IFCMATERIALLAYERSETUSAGE', set, E('AXIS2'), E(sense), N(half), null), thickE = sum(EL, l => l[1]), thickI = sum(IL, l => l[1]);
  const roofDrop = r => B.deckT * Math.hypot(1, r.pitch), flatDrop = B.flatTop + B.flatJ, floorDrop = stackT(B.st1) + B.joist, main = d.mainRoof, pitched = main && main.type !== '평지붕', facets = pitched ? roofFacets(main, H.roof) : [];

  /* ---------- 창·문 ---------- */
  function openingOf(fl, w, o, wall, wallPl, xs, base, key) {
    const c = w.dir === 'h' ? o.x : o.y, x0 = c - o.w / 2 - xs, z = fl.z0 + (o.sill || 0) - base, T2 = w.thick / 2, pl = place(wallPl, [x0, 0, z]), nm = o.kind === 'open' ? '개구부' : o.style || (o.kind === 'door' ? '문' : '창');
    const op = f.add('IFCOPENINGELEMENT', gid('opening|' + key), null, S(nm), null, null, pl, shape([box(0, o.w, -T2 - 50, T2 + 50, 0, o.h)]), null, E('OPENING')), area = o.w * o.h / M2; stats.openings++;
    f.add('IFCRELVOIDSELEMENT', gid('void|' + key), null, null, null, wall, op); qto(key, op, 'Qto_OpeningElementBaseQuantities', { Width: ['L', o.w], Height: ['L', o.h], Depth: ['L', w.thick], Area: ['A', area] });
    if (o.kind === 'open') return null;
    const door = o.kind === 'door', J = Math.min(door ? 38 : 45, o.w / 6, o.h / 6), D = Math.min(door ? 100 : 110, w.thick), slide = SLIDE.test(o.style || ''), two = /양개|양여닫이/.test(o.style || '');
    let el; const outer = [[0, 0], [o.w, 0], [o.w, o.h], [0, o.h]], hole = [[J, J], [o.w - J, J], [o.w - J, o.h - J], [J, o.h - J]];
    if (door) { // 문은 +y 쪽으로 열리게 놓는 것이 규격이다. 왼쪽·오른쪽은 +y를 바라보고 정한다
      const sw = doorSwing(o, w, fl), back = w.dir === 'h' ? sw.v > 0 : sw.v < 0, hingeStart = sw.h < 0, left = back ? !hingeStart : hingeStart, dpl = place(pl, back ? [o.w, 0, 0] : [0, 0, 0], back ? [-1, 0] : [1, 0]);
      const kind = slide ? `SLIDING_TO_${left ? 'RIGHT' : 'LEFT'}` : two ? 'DOUBLE_DOOR_SINGLE_SWING' : `SINGLE_SWING_${left ? 'LEFT' : 'RIGHT'}`, frame = upright(poly([[0, 0], [J, 0], [J, o.h - J], [o.w - J, o.h - J], [o.w - J, 0], [o.w, 0], [o.w, o.h], [0, o.h]]), -D / 2, D / 2);
      const leafs = two ? [[J, o.w / 2 - 2], [o.w / 2 + 2, o.w - J]] : [[J, o.w - J]], glass = /중문|연동/.test(o.style || '');
      el = f.add('IFCDOOR', gid('door|' + key), null, S(nm), null, S(nm), dpl, shape([...paint([frame], 'frame'), ...paint(leafs.map(([a, b]) => box(a, b, -20, 20, 8, o.h - J)), glass ? 'glass' : 'door')]), null, o.h, o.w, E('DOOR'), E(kind), null); stats.doors++;
    } else {
      const n = slide ? (o.w >= 3600 ? 4 : 2) : o.w > 2000 ? 2 : 1, part = n === 1 ? 'SINGLE_PANEL' : n === 2 ? 'DOUBLE_PANEL_VERTICAL' : 'USERDEFINED', bars = Array.from({ length: n - 1 }, (_, i) => { const x = J + (o.w - 2 * J) * (i + 1) / n; return box(x - 22, x + 22, -D / 2 + 10, D / 2 - 10, J, o.h - J); });
      el = f.add('IFCWINDOW', gid('window|' + key), null, S(nm), null, S(nm), place(pl), shape([...paint([upright(poly(outer, [hole.slice().reverse()]), -D / 2, D / 2), ...bars], 'frame'), ...paint([box(J, o.w - J, -12, 12, J, o.h - J)], 'glass')]), null, o.h, o.w, E('WINDOW'), E(part), n > 2 ? S(`${n}짝 미서기`) : null); stats.windows++;
    }
    f.add('IFCRELFILLSELEMENT', gid('fill|' + key), null, null, null, op, el);
    pset(el, door ? 'Pset_DoorCommon' : 'Pset_WindowCommon', { IsExternal: w.ext }); qto(key + 'f', el, door ? 'Qto_DoorBaseQuantities' : 'Qto_WindowBaseQuantities', { Width: ['L', o.w], Height: ['L', o.h], Area: ['A', area] });
    return el;
  }

  /* ---------- 벽 한 장 ---------- */
  function wallOf(fl, w, pl, all, { base, top, key, parapet }) {
    const [a, b] = trimWall(w, all); if (b - a < 1) return null; const L = b - a, T2 = w.thick / 2, h = w.dir === 'h', out = 'NE'.includes(w.face || 'N') ? 1 : -1, rel = base - fl.z0;
    const wpl = place(pl, h ? [a, -w.at, rel] : [w.at, -a, rel], h ? null : [0, -1]), line = typeof top === 'number' ? [[a, top], [b, top]] : top([a, b]), level = line.every(p => Math.abs(p[1] - line[0][1]) < .5), face = line.map(([t, z]) => [t - a, z - base]);
    const area = sum(face.slice(1), (p) => { const o = face[face.indexOf(p) - 1]; return (p[0] - o[0]) * (p[1] + o[1]) / 2; }) / M2, solid = level ? box(0, L, -T2, T2, 0, face[0][1]) : upright(poly([[0, 0], [L, 0], ...face.slice().reverse()]), -T2, T2);
    const ax = f.add('IFCSHAPEREPRESENTATION', axisC, S('Axis'), S('Curve2D'), [f.add('IFCPOLYLINE', [pt(0, 0), pt(L, 0)])]), k = w.ext ? 'ext' : 'int', nm = parapet ? '난간벽' : k === 'ext' ? `외벽 ${{ N: '북', S: '남', E: '동', W: '서' }[w.face]}` : '내벽';
    const id = f.add('IFCWALL', gid('wall|' + key), null, S(nm), null, S(parapet ? '난간벽' : types[k].n), wpl, shape(paint([solid], parapet || w.ext ? 'ext' : 'int'), [ax]), null, E(parapet ? 'PARAPET' : k === 'ext' ? 'SOLIDWALL' : 'PARTITIONING'));
    if (parapet) { stats.parapets++; useMat(mat('난간벽(구성 확인 필요)'), id); } else { stats.walls++; members[k].push(id); useMat(k === 'ext' ? usage(sets.ext, out * thickE / 2, out > 0 ? 'NEGATIVE' : 'POSITIVE') : usage(sets.int, thickI / 2, 'NEGATIVE'), id); }
    pset(id, 'Pset_WallCommon', { IsExternal: !!(parapet || w.ext), ThermalTransmittance: !parapet && w.ext ? T('IFCTHERMALTRANSMITTANCEMEASURE', N(U, 3)) : null });
    const kids = [], seen = []; if (!parapet) for (const o of w.openings) { seen.push(o); const e = openingOf(fl, w, o, id, wpl, a, base, `${key}|${o.id}`); if (e) kids.push(e); }
    const low = Math.min(...line.map(p => p[1])), cut = sum(seen, o => { const c = h ? o.x : o.y; return Math.max(0, Math.min(b, c + o.w / 2) - Math.max(a, c - o.w / 2)) * Math.max(0, Math.min(o.h, low - fl.z0 - (o.sill || 0))); }) / M2; // 벽 끝이나 벽 위로 넘은 문은 벽에 걸친 만큼만 센다
    qto(key, id, 'Qto_WallBaseQuantities', { Length: ['L', L], Width: ['L', w.thick], Height: ['L', Math.max(...face.map(p => p[1]))], GrossSideArea: ['A', area], NetSideArea: ['A', area - cut], GrossFootprintArea: ['A', L * w.thick / M2] });
    return [id, ...kids];
  }
  const slabOf = (key, nm, pl, R, z0, z1, kind, L, look) => { if (!R.length || z1 - z0 < 1) return null; const id = f.add('IFCSLAB', gid('slab|' + key), null, S(nm), null, null, pl, shape(paint(prism(R, z0, z1), look)), null, E(kind)), A = regionArea(R) / M2; stats.slabs++;
    useMat(L.length > 1 ? layerSet(nm, L) : mat(L[0][0]), id); pset(id, 'Pset_SlabCommon', { IsExternal: kind !== 'FLOOR' }); qto(key, id, 'Qto_SlabBaseQuantities', { Width: ['L', z1 - z0], GrossArea: ['A', A], NetArea: ['A', A], GrossVolume: ['V', A * (z1 - z0) / 1000] }); return id; };

  /* ---------- 층 ---------- */
  const storeys = [], U0 = complexOf(project, d), spaceId = new Map();
  d.floors.forEach((fl, i) => {
    const pl = place(bldPl, [0, 0, fl.z0]), st = f.add('IFCBUILDINGSTOREY', gid('storey|' + fl.id), null, S(fl.name), null, null, pl, null, S(fl.name), E('ELEMENT'), fl.z0), kids = [], up = d.floors[i + 1], roofs = d.roofs.filter(r => r.level === i); storeys.push(st); stats.storeys++;
    qto('storey' + fl.id, st, 'Qto_BuildingStoreyBaseQuantities', { GrossHeight: ['L', fl.height], NetHeight: ['L', fl.ceiling] }); qto('storeyarea' + fl.id, st, '집짓기_면적', { 중심선면적: ['A', fl.area] });
    fl.orphans.forEach(o => skipped.push(`${fl.name} ${o.style}`)); if (!fl.rooms.length) return;
    const deep = (rs, x, y, m) => rs?.some(r => x > r.x + m && x < r.x + r.w - m && y > r.y + m && y < r.y + r.h - m), at = (w, t) => w.dir === 'h' ? [t, w.at] : [w.at, t], along = w => [.02, .25, .5, .75, .98].map(k => at(w, w.a + w.len * k)), over = w => along(w).filter(p => deep(up?.rects, ...p, 1)).length > 2, full = [];
    for (const w of fl.walls) {
      let top = fl.z1; if (pitched && main.level === i) top = q => wallTop(w, q, main, facets, roofDrop(main), w.ext ? Infinity : fl.z1);
      else if (w.ext) { if (over(w)) top = fl.z1 - floorDrop; else full.push(w); } // 윗층 바닥 밑으로 들어가는 외벽만 바닥판 아래에서 끝난다
      else top = fl.z1 - Math.max(...along(w).map(p => up && deep(grow(up.rects, thickE / 2), ...p, 0) ? floorDrop : flatDrop));
      const ids = wallOf(fl, w, pl, fl.walls, { base: w.ext && !i ? B.ST : fl.z0, top, key: `${fl.id}|${w.id}` }); if (ids) kids.push(...ids);
    }
    const E1 = fl.walls.filter(w => w.ext), boxes = E1.map(w => wallBox(w, ...trimWall(w, fl.walls)));
    if (!i) foundation(fl, pl, kids, boxes);
    if (i) { const low = d.floors[i - 1], lowFull = low.walls.filter(w => w.ext && !(along(w).filter(p => deep(fl.rects, ...p, 1)).length > 2)).map(w => wallBox(w, ...trimWall(w, low.walls)));
      kids.push(slabOf('floor' + fl.id, `${fl.name} 바닥`, pl, regions(unionRects(grow(fl.rects, thickE / 2)), [...lowFull, ...floorHoles(d, i)]), -floorDrop, 0, 'FLOOR', [...B.st1.map(l => [l.n, l.t]), [B.frame ? `장선 ${B.joist}` : '철근콘크리트 슬래브', B.joist]], 'floor')); }
    for (const r of roofs) if (r.type === '평지붕') {
      const cover = up?.rects?.length ? grow(up.rects, thickE / 2) : [], R = regions(r.rects, [...full.map(w => wallBox(w, ...trimWall(w, fl.walls))), ...cover]), z = fl.z1 - fl.z0;
      const deck = slabOf(`deck${i}|${r.level}`, up ? '테라스 바닥' : '평지붕', pl, R, z - flatDrop, z, 'ROOF', [['방수·단열·경사 바탕', B.flatTop], [B.frame ? `장선 ${B.flatJ}` : '철근콘크리트 슬래브', B.flatJ]], 'conc');
      const top = up ? null : f.add('IFCROOF', gid('roof'), null, S('평지붕'), null, null, place(pl), null, null, E('FLAT_ROOF')); if (top) { if (deck) agg('roof', top, [deck]); kids.push(top); } else if (deck) kids.push(deck);
      const segs = parapets(r, up?.rects, thickE); segs.forEach((w, n) => { const ids = wallOf(fl, w, pl, [...segs, ...(up?.walls.filter(q => q.ext) || [])], { base: fl.z1, top: fl.z1 + (r.parapet || 600), key: `parapet${i}|${n}`, parapet: true }); if (ids) kids.push(...ids); });
    } else kids.push(pitchedRoof(fl, r, pl));
    const rooms = fl.rooms.filter(r => !ROOM_TYPES[r.type]?.noArea).map(r => spaceOf(fl, r, pl)); agg('rooms' + fl.id, st, rooms);
    const list = kids.filter(Boolean); if (list.length) f.add('IFCRELCONTAINEDINSPATIALSTRUCTURE', gid('in|' + fl.id), null, null, null, list, st);
  });
  agg('building', bld, storeys);
  if (U0.on) { stats.zones = 0; for (const u of U0.units) { const list = u.rooms.map(r => spaceId.get(r.id)).filter(Boolean); if (!list.length) continue; const kind = { home: '세대', shop: '가게·사무실', common: '공용' }[u.kind], z = f.add('IFCZONE', gid('zone|' + u.id), null, S(u.name), S(kind), S(kind), S(u.name)); stats.zones++; f.add('IFCRELASSIGNSTOGROUP', gid('zoneof|' + u.id), null, null, null, list, null, z); pset(z, '집짓기_세대', { 종류: kind, 층: u.floors.map(i => d.floors[i].name).join(', '), 중심선면적: T('IFCAREAMEASURE', N(u.area)) }); } }

  function foundation(fl, pl, kids, boxes) {
    const ts = EL.slice(0, EL.findIndex(l => l[0] === B.S.name)).reduce((s, l) => s + l[1], 0), off = B.sys === '조적' ? thickE / 2 : thickE / 2 - ts, rects = unionRects(grow(fl.rects, off)), top = B.ST - fl.z0, low = -B.depth - fl.z0, bot = top - B.slabT, F = H.foundation;
    kids.push(slabOf('ground', '1층 바닥층(단열·온수관·마감)', pl, regions(fl.rects, boxes), top, 0, 'FLOOR', B.st0.map(l => [l.n, l.t]), 'floor'), slabOf('base', B.strip ? '1층 바닥 콘크리트' : F.type, pl, regions(rects), top - B.slabT, top, 'BASESLAB', [['철근콘크리트', B.slabT]], 'conc'));
    const ext = fl.walls.filter(w => w.ext), items = [], strip = t => unionRects(fl.walls.map(w => wallBox(w, w.a - t / 2, w.b + t / 2, t)));
    if (bot - low > 1) {
      if (B.strip) { const wide = B.sys === '조적', rib = wide ? 430 : 200, ft = wide ? 730 : 600, th = Math.min(250, bot - low);
        items.push(...prism(regions(strip(ft)), low, low + th)); if (bot - low - th > 1) items.push(...prism(regions(strip(rib)), low + th, bot)); }
      else { const e = 450 - off, core = unionRects(fl.rects, ext.map(w => wallBox(w, w.a - e, w.b + e, 2 * e))); items.push(...prism(regions(rects, core), low, bot)); }
      const id = f.add('IFCFOOTING', gid('footing'), null, S(B.strip ? '줄기초' : '기초 둘레 벽(동결선)'), null, null, pl, shape(paint(items, 'conc')), null, E('STRIP_FOOTING')); useMat(mat('철근콘크리트'), id); kids.push(id);
    }
    if (U0.on && U0.posts.length) pilotiOf(fl, pl, kids, low, top);
  }
  /** 필로티 기둥·독립기초·보(여러 집·가게 건물) */
  function pilotiOf(fl, pl, kids, low, top) {
    const zt = d.floors[1].z0 - fl.z0 - 350, e = POST / 2, rc = mat('철근콘크리트'); stats.columns = 0; stats.beams = 0;
    U0.posts.forEach(([x, y], n) => { const at = place(pl, [x, -y, low]), h = zt - BEAM - low, id = f.add('IFCCOLUMN', gid('column|' + n), null, S(`필로티 기둥 ${n + 1}`), null, S(`${POST}×${POST}`), at, shape(paint([box(-e, e, -e, e, 0, h)], 'conc')), null, E('COLUMN')); useMat(rc, id); pset(id, 'Pset_ColumnCommon', { IsExternal: true, LoadBearing: true }); qto('column' + n, id, 'Qto_ColumnBaseQuantities', { Length: ['L', h], CrossSectionArea: ['A', POST * POST / M2], GrossVolume: ['V', POST * POST * h / 1e9] }); kids.push(id); stats.columns++; });
    pilotiBeams(U0).forEach((b, n) => { const L = b.b - b.a, h = b.dir === 'h', id = f.add('IFCBEAM', gid('beam|' + n), null, S(`필로티 보 ${n + 1}`), null, S(`400×${BEAM}`), place(pl, h ? [b.a, -b.at, zt - BEAM] : [b.at, -b.a, zt - BEAM], h ? null : [0, -1]), shape(paint([box(0, L, -200, 200, 0, BEAM)], 'conc')), null, E('BEAM')); useMat(rc, id); pset(id, 'Pset_BeamCommon', { LoadBearing: true }); kids.push(id); stats.beams++; });
  }
  function pitchedRoof(fl, r, pl) {
    const sl = Math.hypot(1, r.pitch), T1 = roofDrop(r) + ROOF_FIN, groups = new Map(), kind = { 박공: 'GABLE_ROOF', 모임: 'HIP_ROOF', 외쪽: 'SHED_ROOF' }[r.type], multi = r.wings.length > 1;
    const roof = f.add('IFCROOF', gid('roof'), null, S(`${r.type}지붕`), null, null, place(pl), null, null, E(kind));
    facets.forEach((q, n) => { const k = multi ? String(n) : q.g.join(); (groups.get(k) || groups.set(k, []).get(k)).push(q); });
    const L = [[`지붕 마감(${H.finishes.roof || '확인 필요'})`, ROOF_FIN / sl], ...(B.frame ? [[`서까래 ${B.rafter}+단열`, B.deckT]] : [['단열재와 바탕', B.deckT - 200], ['철근콘크리트 슬래브', 200]])], set = layerSet('지붕', L);
    const ids = [...groups].map(([key, qs]) => { const g = qs[0].g, G = [r.pitch * g[0], -r.pitch * g[1]], nz = [-G[0] / sl, -G[1] / sl, 1 / sl], m = Math.hypot(...G) || 1, X = [-G[1] / m, G[0] / m, 0], Y = [nz[1] * X[2] - nz[2] * X[1], nz[2] * X[0] - nz[0] * X[2], nz[0] * X[1] - nz[1] * X[0]];
      const items = qs.map(q => { const c = [0, 1].map(k => sum(q.poly, p => p[k]) / q.poly.length), zc = r.zAt(...c) - roofDrop(r) - fl.z0, P3 = q.poly.map(([x, y]) => [x, -y, zc + G[0] * (x - c[0]) + G[1] * (c[1] - y)]), o = P3[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        const flat = P3.map(p => { const v = p.map((t, i) => t - o[i]); return [dot(v, X), dot(v, Y)]; }), turn = sum(flat, p => { const b = flat[(flat.indexOf(p) + 1) % flat.length]; return p[0] * b[1] - b[0] * p[1]; }); return extrude(poly(turn < 0 ? flat.reverse() : flat), T1, axis(o, nz, X), [0, Y[2], nz[2]]); });
      const A = sum(qs, q => Math.abs(sum(q.poly, p => { const b = q.poly[(q.poly.indexOf(p) + 1) % q.poly.length]; return p[0] * b[1] - b[0] * p[1]; })) / 2) * sl / M2, side = (g[1] > 0 ? '북' : g[1] < 0 ? '남' : g[0] > 0 ? '서' : '동');
      const id = f.add('IFCSLAB', gid('roofslab|' + key), null, S(`지붕면 ${side}`), null, null, place(pl), shape(paint(items, 'roof')), null, E('ROOF')); stats.roofFaces++; useMat(set, id); pset(id, 'Pset_SlabCommon', { IsExternal: true, PitchAngle: T('IFCPLANEANGLEMEASURE', N(Math.atan(r.pitch), 6)) }); qto('roof' + key, id, 'Qto_SlabBaseQuantities', { Width: ['L', T1 / sl], GrossArea: ['A', A], NetArea: ['A', A] }); return id; });
    agg('roof', roof, ids); return roof;
  }
  function spaceOf(fl, r, pl) {
    const I0 = innerRect(r, fl), n = I0.w > 10 && I0.h > 10 ? I0 : r, key = `${fl.id}|${r.id}`, nm = r.name || ROOM_TYPES[r.type]?.label || '방';
    const id = f.add('IFCSPACE', gid('space|' + key), null, S(nm), null, S(ROOM_TYPES[r.type]?.label || '기타'), place(pl, [n.x, -n.y - n.h, 0]), shape(paint([box(0, n.w, 0, n.h, 0, fl.ceiling)], 'space')), S(nm), E('ELEMENT'), E('INTERNAL'), null); stats.spaces++; spaceId.set(r.id, id);
    pset(id, 'Pset_SpaceCommon', { IsExternal: false }); qto(key, id, 'Qto_SpaceBaseQuantities', { FinishCeilingHeight: ['L', fl.ceiling], NetFloorArea: ['A', n.w * n.h / M2] }); qto('c' + key, id, '집짓기_면적', { 중심선면적: ['A', r.area] }); return id;
  }

  /* ---------- 묶음 관계 ---------- */
  for (const k of ['ext', 'int']) if (members[k].length) f.add('IFCRELDEFINESBYTYPE', gid('type|' + k), null, null, null, members[k], types[k].t);
  let n = 0; for (const [m, list] of byMat) f.add('IFCRELASSOCIATESMATERIAL', gid('mat|' + n++), null, null, null, list, m);
  for (const [set, owners] of sharedSet) f.add('IFCRELDEFINESBYPROPERTIES', gid('props|' + n++), null, null, null, owners, set);
  for (const [owner, set] of psets) f.add('IFCRELDEFINESBYPROPERTIES', gid('props|' + n++), null, null, null, [owner], set);
  return { text: f.text({ schema: 'IFC4', name: `${name}.ifc`, description: ['ViewDefinition [notYetAssigned]', IFC_NOTE], app: '집짓기 설계실', time: now.toISOString().slice(0, 19) }), stats, skipped };
}
