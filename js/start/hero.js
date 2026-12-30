// 첫 화면의 집 그림. 1) 배경 없는 3D(분홍 위에 모형처럼) 2) renderThumb 3) SVG 입면. 앞 단계가 안 되면 다음으로 내려간다.
import { ROOM_TYPES } from '../core/model.js';
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, a, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
export const hasWebGL = () => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } };

/** 남쪽에서 본 간단 입면. 3D가 준비될 때까지, 또는 3D가 안 되는 기기에서 쓴다 */
export function elevationSVG(p, d) {
  const F = p.house.finishes, rs = d.footprint; if (!rs.length) return el('svg', { viewBox: '0 0 10 6', role: 'img', 'aria-label': '아직 집이 없음' });
  const x0 = Math.min(...rs.map(r => r.x)), x1 = Math.max(...rs.map(r => r.x + r.w)), top = Math.max(d.areas.height, d.areas.eaveHeight + 600), pad = 1500, line = { stroke: '#17181a', 'stroke-width': 45, 'stroke-linejoin': 'round' }, y = z => top - z;
  const svg = el('svg', { viewBox: `${x0 - pad} ${-500} ${x1 - x0 + pad * 2} ${top + 1100}`, role: 'img', 'aria-label': '남쪽에서 본 집 모습' });
  svg.append(el('rect', { x: x0 - pad, y: y(0), width: x1 - x0 + pad * 2, height: 300, fill: '#17181a', opacity: .16 }));
  for (const f of d.floors) for (const r of f.rects) svg.append(el('rect', { x: r.x, y: y(f.z1), width: r.w, height: f.z1 - (f.index ? f.z0 : 0), fill: F.extColor || '#f2f0ea', ...line }));
  for (const r of d.roofs) { const b = r.bbox, o = r.overhang; let pts;
    if (r.type === '평지붕') pts = [[b.x, r.z0], [b.x, r.z0 + 600], [b.x + b.w, r.z0 + 600], [b.x + b.w, r.z0]];
    else { const X = [b.x - o, b.x, b.x + b.w / 2 - Math.max(0, b.w - b.h) / 2, b.x + b.w / 2, b.x + b.w / 2 + Math.max(0, b.w - b.h) / 2, b.x + b.w, b.x + b.w + o].sort((a, c) => a - c); // 모임지붕 용마루 끝점 포함
      const hi = x => Math.max(...[0, .25, .5, .75, 1].map(t => r.zAt(x, b.y + b.h * t))), lo = x => Math.min(r.zAt(x, b.y + b.h + o), hi(x) - 180);
      pts = [...X.map(x => [x, hi(x)]), ...[...X].reverse().map(x => [x, lo(x)])]; }
    svg.append(el('polygon', { points: pts.map(([x, z]) => `${x},${y(z)}`).join(' '), fill: F.roofColor || '#3a3d42', ...line })); }
  for (const f of d.floors) for (const w of f.walls) if (w.ext && w.face === 'S') for (const o of w.openings) if (o.kind !== 'open') {
    const X = w.a + o.off, Y = y(f.z0 + (o.sill || 0) + o.h);
    svg.append(el('rect', { x: X, y: Y, width: o.w, height: o.h, fill: o.kind === 'door' ? '#5c5f63' : '#cfe0ea', ...line })); if (o.kind === 'window' && o.w > 1000) svg.append(el('line', { x1: X + o.w / 2, x2: X + o.w / 2, y1: Y, y2: Y + o.h, ...line })); }
  return svg;
}

/** 견본 비교용 작은 평면. 종이라서 늘 흰 바탕 */
export function planSVG(d) {
  const fs = d.floors.filter(f => f.rooms.length), gap = 1200, W = fs.reduce((s, f) => s + f.bbox.w, 0) + gap * (fs.length - 1), H = Math.max(...fs.map(f => f.bbox.h)), svg = el('svg', { viewBox: `-300 -300 ${W + 600} ${H + 600}`, role: 'img', 'aria-label': '평면 미리보기' }); let x = 0;
  for (const f of fs) { const g = el('g', { transform: `translate(${x - f.bbox.x} ${-f.bbox.y})` }), k = Math.max(W, H) / 26;
    for (const r of f.rooms) { g.append(el('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: ROOM_TYPES[r.type]?.color || '#e8e8e4', stroke: '#17181a', 'stroke-width': 90 })); const n = r.name.length > 4 ? r.name.replace(/[·\s].*$/, '') : r.name;
      if (n.length * k < r.w * .95 && k * 1.3 < r.h) { const t = el('text', { x: r.x + r.w / 2, y: r.y + r.h / 2 + k * .36, 'text-anchor': 'middle', 'font-size': k, fill: '#17181a' }); t.textContent = n; g.append(t); } }
    svg.append(g); x += f.bbox.w + gap; }
  return svg;
}

/** 다각형을 [x0,x1,y0,y1] 네모로 자른다 */
function clipRect(poly, [x0, x1, y0, y1]) {
  for (const [i, v, s] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) { const out = [];
    poly.forEach((a, k) => { const b = poly[(k + 1) % poly.length], A = (a[i] - v) * s, B = (b[i] - v) * s; if (A >= 0) out.push(a); if ((A >= 0) !== (B >= 0)) { const t = A / (A - B); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); poly = out; }
  return poly;
}
/** 땅 한 조각 위에 집만 놓은 투명 배경 3D. 실패하면 throw */
async function cutout(p, d, w, h, ratio) {
  const THREE = await import('three'), [{ createMats }, { buildHouse }, { makeRenderer, makeStage, heroCamera }, { sunAt, azToPlan }] = await Promise.all(['materials', 'build', 'viewer', 'sky'].map(n => import(`../model3d/${n}.js`)));
  let r, st, mats, b;
  try {
    r = makeRenderer({ alpha: true, preserveDrawingBuffer: true }); st = makeStage(r, { shadow: 2048 }); r.setPixelRatio(1); r.setSize(Math.round(w * ratio), Math.round(h * ratio), false); r.setClearColor(0, 0);
    mats = createMats(p.house.finishes, { aniso: 4 }); b = buildHouse(p, d, mats, { lite: true }); b.filter({ stage: 10, roof: true, level: null, furniture: true, context: false }); st.scene.add(b.root);
    const R = b.box, M = 7, lim = [R.min.x - M, R.max.x + M, R.min.z - M, R.max.z + M], land = clipRect(p.site.poly.map(([x, y]) => [x / 1000, y / 1000]), lim); // 넓은 땅은 집 둘레 7m만 잘라서 보여 준다
    r.clippingPlanes = [[1, 0, 0, -lim[0]], [-1, 0, 0, lim[1]], [0, 0, 1, -lim[2]], [0, 0, -1, lim[3]]].map(([x, y, z, k]) => new THREE.Plane(new THREE.Vector3(x, y, z), k + .001));
    const poly = land.map(([x, y]) => new THREE.Vector2(x, -y)); // 두께 있는 땅판: 모형 받침
    const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(poly), { depth: .5, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: '#cfcfc9', roughness: 1 })); slab.rotation.x = -Math.PI / 2; slab.position.y = -.62; st.scene.add(slab);
    for (const m of b.metas) if (m.part === 'road' || m.mats[10] === 'field') m.mesh.visible = false; // 도로와 들판은 빼고 우리 땅만
    const s = sunAt({ date: '2026-05-10', hour: 15.2 }), v = azToPlan(s.az, p.site.north || 0), a = s.alt * Math.PI / 180;
    st.setSun(s.alt, new THREE.Vector3(v[0] * Math.cos(a), Math.sin(a), v[1] * Math.cos(a)), new THREE.Vector3(b.ctx.center[0], 0, b.ctx.center[1]), Math.min(30, b.ctx.radius + 6));
    st.sky.visible = false; st.scene.fog = null; st.scene.background = null;
    const view = b.box.clone(); land.forEach(([x, y]) => view.expandByPoint(new THREE.Vector3(x, -.6, y)));
    const cam = new THREE.PerspectiveCamera(30, w / h, .1, 900), q = heroCamera(cam, view, w / h, [-.6, .4, .78], 1.0); cam.position.copy(q.pos); cam.lookAt(q.target);
    r.shadowMap.needsUpdate = true; r.render(st.scene, cam);
    const out = document.createElement('canvas'); out.width = r.domElement.width; out.height = r.domElement.height; out.getContext('2d').drawImage(r.domElement, 0, 0); slab.geometry.dispose(); slab.material.dispose(); return out;
  } finally { b?.dispose(); mats?.dispose(); st?.dispose?.(); r?.dispose(); r?.forceContextLoss(); }
}
/** → {node, kind:'cut'|'thumb'|'svg'} */
export async function heroImage(p, d, { w, h, ratio = Math.min(2, devicePixelRatio || 1) }) {
  if (d.footprint.length && hasWebGL()) {
    try { return { node: await cutout(p, d, w, h, ratio), kind: 'cut' }; } catch (e) { console.warn('첫 화면 3D 대신 미리보기 사용', e); }
    try { const { renderThumb } = await import('../model3d/thumb.js'); return { node: renderThumb(p, d, { w, h }), kind: 'thumb' }; } catch (e) { console.warn('미리보기 대신 입면 사용', e); }
  }
  return { node: elevationSVG(p, d), kind: 'svg' };
}
