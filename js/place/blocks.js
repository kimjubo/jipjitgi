// 둘레 건물을 그 동네 건물답게 세운다. 윤곽·층수는 자료 그대로, 벽과 지붕 생김새는 종류로 어림한다. 단위 m, x 동, z 남.
import * as THREE from 'three';
export const LOOKS = [['house', '박공지붕 집'], ['flat', '옥상 있는 양옥'], ['villa', '벽돌 빌라'], ['apt', '아파트'], ['shop', '상가·사무실'], ['shed', '창고·축사']];
const C2 = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const FLOOR = { house: 2.9, flat: 3, villa: 2.9, apt: 2.85, shop: 3.6, shed: 4.5 }, BAY = { house: 3.2, flat: 3.4, villa: 3, apt: 3.6, shop: 3.2, shed: 5 };
const WALL = { house: ['#e9e2d3', '#d8cfc0', '#efece4', '#c9b9a2'], flat: ['#d9d2c4', '#c98f74', '#e6e0d5', '#bfae98'], villa: ['#a5654d', '#8f5341', '#b98468', '#cfc4b2'], apt: ['#ece8df', '#e2ded4', '#d9dcdc'], shop: ['#cfd2d2', '#b9b4aa', '#e3e0d9', '#9ea5a6'], shed: ['#cfd3d2', '#dedfd9', '#b8c0bd'] };
const ROOF = { house: ['#4b5257', '#7a4a3c', '#3f6d8c', '#45705a', '#8c3f36', '#5b5e60'], flat: ['#5c8f70', '#5c8f70', '#8f938f', '#a9a59b'], villa: ['#5c8f70', '#8f938f', '#6b9a7d'], apt: ['#8f938f', '#6f7779'], shop: ['#8f938f', '#a9a59b', '#5c8f70'], shed: ['#5a87a6', '#b9bfbe', '#8f9a94', '#4f7f69'] };
/** 자료의 종류·넓이·층수로 생김새를 고른다 */
export function lookOf({ kind = '', area = 100, floors = 1 }) {
  if (/apartments/.test(kind) || floors >= 10) return 'apt'; if (/warehouse|industrial|farm|barn|greenhouse|garage|shed|agricultural|outbuilding|hangar/.test(kind)) return 'shed';
  if (/commercial|retail|office|hotel|hospital|school|public|civic|education|medical|religious|government|supermarket/.test(kind)) return 'shop'; if (floors >= 6) return 'shop'; if (floors >= 3) return 'villa'; if (floors === 1 && area > 260) return 'shed'; return floors === 1 && area < 180 ? 'house' : 'flat';
}
/** 한 칸(창 하나 너비 × 한 층) 벽 그림 */
function facade(look, wall, first) {
  const c = C2(256, 256), g = c.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, 256, 256);
  if (look === 'villa') { g.fillStyle = 'rgba(255,255,255,.10)'; for (let y = 0; y < 256; y += 8) { g.fillRect(0, y, 256, 1.5); for (let x = y / 8 % 2 * 9; x < 256; x += 18) g.fillRect(x, y, 1.5, 8); } } else if (look === 'shed') { for (let x = 0; x < 256; x += 16) { g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(x, 0, 4, 256); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x + 5, 0, 3, 256); } }
  else for (let i = 0; i < 500; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.03)' : 'rgba(255,255,255,.05)'; g.fillRect(i * 97 % 256, i * 57 % 256, 3, 2); }
  const win = (x, y, w, h, frame = '#f3f3ef') => { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x - 3, y + h, w + 8, 6); g.fillStyle = frame; g.fillRect(x - 5, y - 5, w + 10, h + 10); const q = g.createLinearGradient(x, y, x + w * .6, y + h); q.addColorStop(0, '#93a9b3'); q.addColorStop(.5, '#4d626c'); q.addColorStop(1, '#33444c'); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = frame; g.fillRect(x + w / 2 - 2, y, 4, h); };
  if (look === 'apt') { win(28, 62, 200, 118); g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(0, 214, 256, 8); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(24, 184, 208, 24); g.strokeStyle = 'rgba(60,70,70,.5)'; g.lineWidth = 2; for (let x = 28; x < 232; x += 12) { g.beginPath(); g.moveTo(x, 184); g.lineTo(x, 208); g.stroke(); } }
  else if (look === 'shop') { if (first) { win(12, 74, 232, 176, '#5a6062'); g.fillStyle = ['#2d5d86', '#a8443a', '#3e7152', '#d9a53a'][hash(wall + 's') % 4]; g.fillRect(6, 22, 244, 40); g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 5; i++) g.fillRect(48 + i * 34, 33, 22, 18); } else { win(16, 66, 224, 124, '#6b7274'); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 248, 256, 8); } }
  else if (look === 'shed') { if (!first) win(70, 40, 116, 44, '#8b9291'); } else if (look === 'villa') { win(62, 66, 132, 104); g.fillStyle = '#d8d2c6'; g.fillRect(0, 246, 256, 10); } else { win(64, 72, 128, 104); if (look === 'flat') { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, 246, 256, 10); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function ribs(color, look) { const c = C2(64, 64), g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 64, 64); if (look === 'house' || look === 'shed') { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 0, 5, 64); g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(6, 0, 4, 64); } else for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.06)'; g.fillRect(i * 23 % 64, i * 37 % 64, 5, 4); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }

/** 가장 작은 네모로 감싸기 → {c:[x,z], u:[긴 쪽 방향], L, W, area} */
export function boxOf(pts) {
  let best = null; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .3) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [-u[1], u[0]], U = pts.map(p => p[0] * u[0] + p[1] * u[1]), V = pts.map(p => p[0] * v[0] + p[1] * v[1]), r = [Math.min(...U), Math.max(...U), Math.min(...V), Math.max(...V)], L = r[1] - r[0], W = r[3] - r[2];
    if (!best || L * W < best.area) { const s = (r[0] + r[1]) / 2, t = (r[2] + r[3]) / 2; best = { c: [s * u[0] + t * v[0], s * u[1] + t * v[1]], u: L >= W ? u : v, L: Math.max(L, W), W: Math.min(L, W), area: L * W }; } }); return best;
}
const inside = (p, P) => { let r = false; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) r = !r; }); return r; };
/** 건물 전체 높이(m). 자료에 있으면 그 값 */
export const heightOf = b => b.known === 'height' && !b.edited ? b.height : b.floors * FLOOR[b.look];

export class Blocks {
  constructor() { this.group = new THREE.Group(); this.cache = new Map(); this.mask = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); this.hole = new THREE.MeshBasicMaterial({ color: 0, opacity: 0, transparent: true, blending: THREE.NoBlending, depthWrite: true, side: THREE.DoubleSide }); this.shade = new THREE.ShadowMaterial({ opacity: .42, side: THREE.DoubleSide }); this.pick = new THREE.MeshStandardMaterial({ color: '#62cba2', emissive: '#1f7a5a', emissiveIntensity: .5, side: THREE.DoubleSide, roughness: .9 }); }
  mat(key, make) { if (!this.cache.has(key)) this.cache.set(key, make()); return this.cache.get(key); }
  wallMat(look, col, first) { return this.mat(`w${look}${col}${first}`, () => new THREE.MeshStandardMaterial({ map: facade(look, col, first), roughness: .88, side: THREE.DoubleSide })); }
  plain(col) { return this.mat('p' + col, () => new THREE.MeshStandardMaterial({ color: col, roughness: .92, side: THREE.DoubleSide })); }
  roofMat(col, look) { return this.mat('r' + look + col, () => new THREE.MeshStandardMaterial({ map: ribs(col, look), roughness: .8, side: THREE.DoubleSide })); }
  /** list: [{id, pts, holes, floors, look, height, known, base}] pts는 [동,남] m */
  set(list, selected) { this.clear(); for (const b of list) { const g = this.one(b); g.userData.id = b.id; g.userData.pts = b.pts; this.group.add(g); } this.select(selected); this.road(this.isRoad, this.stand); }
  one(b) {
    const look = b.look, n = hash(b.id), col = b.color || WALL[look][n % WALL[look].length], rc = b.roofColor || ROOF[look][(n >>> 4) % ROOF[look].length], H = heightOf(b), fh = H / b.floors, y0 = b.base || 0, g = new THREE.Group(), B = boxOf(b.pts), rect = B && Math.abs(area(b.pts)) / B.area > .82, gable = rect && ['house', 'shed'].includes(look) && B.W < 40, rise = gable ? Math.min(look === 'shed' ? 2.2 : 2.4, B.W * (look === 'shed' ? .14 : .24)) : 0, par = gable ? 0 : look === 'house' ? .25 : look === 'shed' ? .3 : 1;
    const body = [], low = [], blank = []; const quad = (to, a, c, l0, l1, v0, v1, y1, y2) => to.push([a[0], y1, a[1], l0, v0], [c[0], y1, c[1], l1, v0], [c[0], y2, c[1], l1, v1], [a[0], y1, a[1], l0, v0], [c[0], y2, c[1], l1, v1], [a[0], y2, a[1], l0, v1]);
    const isGableEnd = (a, c) => gable && Math.abs((c[0] - a[0]) * B.u[0] + (c[1] - a[1]) * B.u[1]) < Math.hypot(c[0] - a[0], c[1] - a[1]) * .5;
    for (const ring of [b.pts, ...(b.holes || [])]) ring.forEach((a, i) => { const c = ring[(i + 1) % ring.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < .05) return; const bays = Math.round(l / BAY[look]), side = look === 'apt' && B && Math.abs((c[0] - a[0]) * B.u[0] + (c[1] - a[1]) * B.u[1]) < l * .5 && l < 16; // 아파트 옆벽에는 창이 거의 없다
      if (!bays || l < 1.8 || side || isGableEnd(a, c) && look === 'shed') quad(blank, a, c, 0, l, 0, H, y0, y0 + H); else { const split = ['shop', 'shed'].includes(look); if (split) quad(low, a, c, 0, bays, 0, 1, y0, y0 + fh); if (b.floors > 1 || !split) quad(body, a, c, 0, bays, split ? 1 : 0, b.floors, y0 + (split ? fh : 0), y0 + H); } if (par) quad(blank, a, c, 0, l, 0, par, y0 + H, y0 + H + par); });
    const add = (V, m) => { if (!V.length) return; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(V.flatMap(v => v.slice(0, 3)), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(V.flatMap(v => v.slice(3)), 2)); q.computeVertexNormals(); const me = new THREE.Mesh(q, m); me.castShadow = me.receiveShadow = true; me.userData.mat = m; g.add(me); return me; };
    if (gable) { // 용마루는 긴 쪽 방향. 처마 0.4m
      const u = B.u, v = [-u[1], u[0]], e = .4, L = B.L / 2 + e, W = B.W / 2 + e, y = y0 + H - rise * e / (B.W / 2) + .06, top = y0 + H + rise + .06, P = (s, t, h) => [B.c[0] + u[0] * s + v[0] * t, h, B.c[1] + u[1] * s + v[1] * t], R = [], G = [], sl = Math.hypot(W, top - y), T = (p, a, c) => [...p, a, c];
      for (const s of [1, -1]) { const a = T(P(-L, s * W, y), 0, 0), b2 = T(P(L, s * W, y), L * 2 / .5, 0), c = T(P(L, 0, top), L * 2 / .5, sl), d = T(P(-L, 0, top), 0, sl); const k = (top - y) / W * s; R.push(s > 0 ? [a, b2, c, a, c, d] : [b2, a, d, b2, d, c]); G.push({ poly: [a, b2, c, d].map(q => [q[0], q[2]]), plane: [top + k * (v[0] * B.c[0] + v[1] * B.c[1]), -k * v[0], -k * v[1]] }); blank.push(T(P(s * B.L / 2, -B.W / 2, y0 + H), 0, 0), T(P(s * B.L / 2, B.W / 2, y0 + H), 1, 0), T(P(s * B.L / 2, 0, top - .06), .5, 1)); } R.forEach((q, i) => this.roof(g, add(q, this.roofMat(rc, look)), G[i], b));
    } else {
      const S = new THREE.Shape(b.pts.map(p => new THREE.Vector2(p[0], -p[1]))); (b.holes || []).forEach(q => S.holes.push(new THREE.Path(q.map(p => new THREE.Vector2(p[0], -p[1]))))); const q = new THREE.ShapeGeometry(S).rotateX(-Math.PI / 2), m = this.roofMat(rc, 'flat'), me = new THREE.Mesh(q, m), uv = q.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3, uv.getY(i) / 3); me.position.y = y0 + H + .02; me.castShadow = me.receiveShadow = true; me.userData.mat = m; g.add(me); this.roof(g, me, { poly: b.pts, plane: [y0 + H + .02, 0, 0] }, b);
      const c = B?.c, box = (x, z, w, h, d, m2, r) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m2); k.position.set(x, y0 + H + h / 2, z); k.rotation.y = r; k.castShadow = k.receiveShadow = true; k.userData.mat = m2; g.add(k); }; // 옥상 계단실과 물탱크
      if (c && inside(c, b.pts) && !(b.holes || []).some(h => inside(c, h)) && b.floors > 1 && look !== 'shed' && B.W > 6) { const r = -Math.atan2(B.u[1], B.u[0]); box(c[0], c[1], Math.min(5, B.L * .3), 2.6, Math.min(3.2, B.W * .4), this.plain(col), r); const t = [c[0] + B.u[0] * B.L * .3, c[1] + B.u[1] * B.L * .3]; if (['villa', 'flat'].includes(look) && n % 3 && inside(t, b.pts)) { const k = new THREE.Mesh(new THREE.CylinderGeometry(.8, .9, 1.5, 14), this.plain(n % 2 ? '#e3c24d' : '#3f7fb0')); k.position.set(t[0], y0 + H + .75, t[1]); k.castShadow = true; k.userData.mat = k.material; g.add(k); } }
    }
    add(body, this.wallMat(look, col, false)); add(low, this.wallMat(look, col, true)); add(blank, this.plain(col)); return g;
  }
  /** 위성사진을 입힐 수 있는 지붕. 높은 건물은 사진이 기울어 찍혀 지붕 자리가 어긋나서 뺀다 */
  roof(g, mesh, r, b) { if (b.floors > 7) return; const s = new THREE.Mesh(mesh.geometry, this.shade); s.receiveShadow = true; s.renderOrder = -2; s.visible = false; s.userData.shade = true; s.raycast = () => {}; g.add(s); Object.assign(mesh.userData, { roof: r, veil: s }); }
  roofs() { const o = []; this.group.children.forEach(g => g.children.forEach(m => { if (m.userData.roof) o.push(m); })); return o; }
  /** 지붕 자리를 뚫어 아래에 깔린 위성사진 지붕이 보이게 한다 */
  photo(m, on) { m.userData.photo = on; this.paint(m); }
  paint(m) { const u = m.userData; if (u.shade) return; const sel = m.parent.userData.id === this.sel, h = u.photo && !sel && !this.isRoad; m.material = this.isRoad ? this.mask : sel ? this.pick : h ? this.hole : u.mat; m.renderOrder = this.isRoad ? -4 : h ? -3 : 0; m.castShadow = !this.isRoad; if (u.veil) u.veil.visible = !!h; }
  select(id) { this.sel = id; this.group.children.forEach(g => g.children.forEach(m => this.paint(m))); }
  /** 길거리 사진에는 진짜 건물이 이미 찍혀 있다. 여기서는 안 보이는 가림막 노릇만 해서 우리 집을 가린다 */
  road(on, stand) { this.isRoad = on; this.stand = stand; this.group.children.forEach(g => { g.visible = !on || !stand || clear(g.userData.pts, stand) > 2.5; g.children.forEach(m => this.paint(m)); }); }
  clear() { this.group.traverse(m => m.geometry?.dispose()); this.group.clear(); }
  dispose() { this.clear(); this.cache.forEach(m => { m.map?.dispose(); m.dispose(); }); this.cache.clear(); this.mask.dispose(); this.hole.dispose(); this.shade.dispose(); this.pick.dispose(); }
}
const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const clear = (P, s) => inside(s, P) ? 0 : Math.min(...P.map((a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((s[0] - a[0]) * dx + (s[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - s[0], a[1] + dz * t - s[1]); }));
