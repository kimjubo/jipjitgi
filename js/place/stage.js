// 카카오 지도·길거리 사진 위에 우리 집 3D를 실제 크기로 겹쳐 그린다. 1 = 1m, x 동쪽, y 위, z 남쪽. 원점 = 땅 한가운데.
// 카카오 그림은 다른 서버 것이라 3D 재질로 못 쓴다. 그래서 지도 칸을 CSS matrix3d로 눕혀 카메라와 똑같이 기울이고, 투명한 3D를 위에 얹는다.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createMats } from '../model3d/materials.js';
import { buildHouse } from '../model3d/build.js';
import { makeStage, makeRenderer } from '../model3d/viewer.js';
import { sunAt } from '../model3d/sky.js';
import { Blocks } from './blocks.js';
import { toLL, toXZ } from './kakao.js';
const RAD = Math.PI / 180, V3 = THREE.Vector3;
/** 길거리 사진 세로 화각(도). 실제 사진 이동량으로 잰 값: 줌 -3은 90도, 0은 60도 */
export const rvFov = zoom => 60 - 10 * zoom;
export const CAM_H = 2.5; // 촬영차 카메라 높이(m) 어림

export class PlaceStage {
  constructor(host, M, { onview, onpick } = {}) {
    this.host = host; this.M = M; this.onview = onview; this.onpick = onpick; this.mode = 'sky'; this.turn = 0; this.lift = 0; this.pan = 0; this.tilt = 0; this.zoom = -3; this.stand = [0, 0]; this.sunset = { date: '2026-06-21', hour: 14 };
    const box = c => { const e = document.createElement('div'); e.className = c; e.append(document.createElement('div')); host.append(e); return e; };
    this.far = { el: box('layer far'), size: 2400, level: 4 }; this.near = { el: box('layer near'), size: 1800, level: 1 }; this.roofEl = document.createElement('div'); this.roofEl.className = 'roofs'; host.append(this.roofEl); this.rvEl = box('rv'); this.rvEl.hidden = true;
    const r = this.r = makeRenderer({ alpha: true }); r.setClearColor(0, 0); r.shadowMap.autoUpdate = false; this.canvas = r.domElement; this.canvas.tabIndex = 0; this.canvas.setAttribute('aria-label', '실제 땅에 세운 집. 드래그로 둘러보고 휠로 확대'); host.append(this.canvas);
    this.st = makeStage(r, { shadow: 2048 }); this.scene = this.st.scene; this.st.sky.visible = false; this.scene.fog.near = 5e4; this.scene.fog.far = 6e4; this.pivot = new THREE.Group(); this.blds = new Blocks(); this.scene.add(this.pivot, this.blds.group);
    // 땅속 기초를 가리는 안 보이는 판 + 그림자만 받는 판
    const g = new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), mask = this.mask = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false })), sh = this.floor = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: .42 })); mask.position.y = -.02; mask.renderOrder = -5; sh.receiveShadow = true; sh.position.y = -.01; this.scene.add(mask, sh);
    this.cam = new THREE.PerspectiveCamera(35, 1, .3, 5000); this.cam.position.set(24, 26, 40); this.ctl = new OrbitControls(this.cam, this.canvas); Object.assign(this.ctl, { maxPolarAngle: 82 * RAD, minDistance: 8, maxDistance: 320, enableDamping: false }); this.ctl.addEventListener('change', () => this.invalidate());
    const off = this.off = [], on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); }; let drag = null, tap = null; // 길거리 사진은 직접 돌려야 사진과 집이 같이 움직인다
    on(this.canvas, 'pointerdown', e => { tap = [e.clientX, e.clientY]; if (this.mode === 'road') { drag = [e.pointerId, e.clientX, e.clientY]; try { this.canvas.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ } } });
    on(this.canvas, 'pointermove', e => { if (!drag || drag[0] !== e.pointerId) return; const k = rvFov(this.zoom) / this.h; this.look(this.pan - (e.clientX - drag[1]) * k, this.tilt + (e.clientY - drag[2]) * k); drag = [drag[0], e.clientX, e.clientY]; });
    on(this.canvas, 'pointerup', e => { if (this.mode !== 'road' && tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 6) this.onpick?.(this.hit(e)); if (drag && tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 6) this.step(e); drag = null; }); on(this.canvas, 'pointercancel', () => { drag = null; }); on(this.canvas, 'wheel', e => { if (this.mode !== 'road') return; e.preventDefault(); this.setZoom(this.zoom - Math.sign(e.deltaY)); }, { passive: false });
    on(this.canvas, 'keydown', e => { const k = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[e.key]; if (!k) return; e.preventDefault(); if (this.mode === 'road') this.look(this.pan + k[0], this.tilt + k[1]); else { const p = this.cam.position, d = Math.hypot(p.x, p.z), a = Math.atan2(p.x, p.z) + k[0] * RAD; p.set(Math.sin(a) * d, Math.max(3, p.y + k[1] * .5), Math.cos(a) * d); this.ctl.update(); this.invalidate(); } });
    on(this.canvas, 'webglcontextrestored', () => { this.r.shadowMap.needsUpdate = true; this.applySun(); }); this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); this.resize();
  }
  /* ---- 집과 둘레 ---- */
  setModel(project, d) {
    this.built?.dispose(); this.mats?.dispose(); this.pivot.clear(); const P = project.site.poly, n = P.length, c = this.c = [0, 1].map(i => P.reduce((s, p) => s + p[i], 0) / n / 1000);
    this.mats = createMats(project.house.finishes, { aniso: 8 }); const b = this.built = buildHouse(project, d, this.mats); b.filter({ stage: 10, roof: true, level: null, furniture: true, context: false }); b.around.visible = false; b.root.position.set(-c[0], 0, -c[1]); this.pivot.add(b.root); this.north = project.site.north || 0;
    const ln = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(P.map(p => new V3(p[0] / 1000 - c[0], .06, p[1] / 1000 - c[1]))), new THREE.LineBasicMaterial({ color: '#62cba2' })); this.lotLine = ln; this.pivot.add(ln); this.size = Math.max(12, b.box.getSize(new V3()).length()); this.setTurn(this.turn); this.applySun();
  }
  /** 도면 위쪽이 진북에서 돌아간 만큼 + 손으로 더 돌린 만큼(시계방향 도) */
  setTurn(v) { this.turn = v; this.pivot.rotation.y = ((this.north || 0) - v) * RAD; this.touch(); }
  /** 도면 좌표(mm) → 원점 기준 [동쪽, 남쪽] m */
  ground([x, y]) { const a = ((this.north || 0) - this.turn) * RAD, u = x / 1000 - this.c[0], v = y / 1000 - this.c[1]; return [u * Math.cos(a) + v * Math.sin(a), -u * Math.sin(a) + v * Math.cos(a)]; }
  /** 둘레 건물. pts는 원점 기준 [동,남] m */
  setBuildings(list, sel) { this.blds.set(list, sel); this.photoRoofs(); this.wide = list.length > 0; this.applySun(); this.touch(); }
  selectBuilding(id) { this.blds.select(id); this.invalidate(); }
  /** 누른 자리의 둘레 건물 id. 우리 집이 앞에 있으면 null */
  hit(e) { const b = this.canvas.getBoundingClientRect(), rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), this.cam); const h = rc.intersectObjects(this.blds.group.children, true)[0], own = this.built && rc.ray.intersectBox(new THREE.Box3().setFromObject(this.pivot), new V3()); if (!h || (own && own.distanceTo(rc.ray.origin) < h.distance && rc.intersectObject(this.built.root, true)[0]?.distance < h.distance)) return null; let o = h.object; while (o && !o.userData.id) o = o.parent; return o?.userData.id || null; }
  touch() { this.r.shadowMap.needsUpdate = true; this.invalidate(); }
  setSun(o) { Object.assign(this.sunset, o); return this.applySun(); }
  applySun() { if (!this.built) return null; const at = this.at || { lat: 37.5, lng: 127.5 }, s = this.sun = sunAt({ lat: at.lat, lon: at.lng, ...this.sunset }), a = s.alt * RAD, z = s.az * RAD, m = this.st.setSun(s.alt, new V3(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a)), new V3(), this.wide ? 80 : 45), night = 1 - m.day; this.scene.environmentIntensity = .8 - night * .4; this.r.toneMappingExposure = 1.02 + night * .6; this.host.style.setProperty('--night', (night * .62).toFixed(2)); this.touch(); return s; }
  /* ---- 땅 자리 ---- */
  setPlace(at, labels = this.labels) {
    this.at = at; this.labels = labels; const M = this.M, c = new M.LatLng(at.lat, at.lng);
    for (const L of [this.far, this.near]) { const d = L.el.firstChild; if (!L.map) { L.el.style.width = L.el.style.height = d.style.width = d.style.height = L.size + 'px'; L.map = new M.Map(d, { center: c, level: L.level, draggable: false, scrollwheel: false, disableDoubleClick: true, keyboardShortcuts: false }); if (L === this.near) M.event.addListener(L.map, 'tilesloaded', () => this.photoRoofs()); }
      L.map.setMapTypeId(L === this.near && labels ? M.MapTypeId.HYBRID : M.MapTypeId.SKYVIEW); L.map.setLevel(L.level); L.map.setCenter(c); L.at = null; } this.applySun();
  }
  /** 지도 칸의 픽셀 → 땅 위 m. 카카오 지도는 진북에서 1도쯤 돌아가 있어 축을 실제로 재서 맞춘다 */
  affine(L) { const p = L.map.getProjection(), P = ll => { const q = p.containerPointFromCoords(new this.M.LatLng(...ll)); return [q.x, q.y]; }, o = P([this.at.lat, this.at.lng]), e = P(toLL(this.at, [100, 0])).map((v, i) => (v - o[i]) / 100), s = P(toLL(this.at, [0, 100])).map((v, i) => (v - o[i]) / 100), D = e[0] * s[1] - s[0] * e[1], a = s[1] / D, b = -s[0] / D, c = -e[1] / D, d = e[0] / D; return [a, b, -a * o[0] - b * o[1], c, d, -c * o[0] - d * o[1]]; }
  layTiles() {
    this.cam.updateMatrixWorld(); const W = this.w, H = this.h, S = new THREE.Matrix4().set(W / 2, 0, 0, W / 2, 0, -H / 2, 0, H / 2, 0, 0, 1, 0, 0, 0, 0, 1), VP = new THREE.Matrix4().multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse);
    const lay = (e, T) => { const m = S.clone().multiply(VP).multiply(T).elements; m[2] = m[6] = m[14] = 0; m[10] = 1; const k = Math.abs(m[15]) || 1; e.style.transform = `matrix3d(${Array.from(m, (v, i) => +(v / k).toFixed(i % 4 === 3 ? 12 : 8)).join(',')})`; };
    for (const L of [this.far, this.near]) { if (!L.map) continue; const [a, b, x, c, d, z] = L.at ||= this.affine(L); lay(L.el, new THREE.Matrix4().set(a, b, 0, x, 0, 0, 1, 0, c, d, 0, z, 0, 0, 0, 1)); }
    (this.cuts || []).map(q => [q, q.at.distanceTo(this.cam.position)]).sort((p, q) => q[1] - p[1]).forEach(([q], i) => { q.e.style.zIndex = i; lay(q.e, q.T); }); // 가까운 지붕이 위로
  }
  /** 위성사진에서 지붕 자리만 오려 지붕 높이와 기울기로 올린다. 사진 조각은 지도 칸에 이미 뜬 그림을 다시 쓴다 */
  photoRoofs(retry) {
    clearTimeout(this.again); if (!retry) this.tries = 0; const L = this.near, el = L.el; this.roofEl.replaceChildren(); this.cuts = []; if (this.dead || !L.map || !this.at || el.hidden) return; const roofs = this.blds.roofs(); if (!roofs.length) return;
    const keep = el.style.transform; el.style.transform = 'none'; const o = el.getBoundingClientRect(), tiles = [...el.querySelectorAll('img')].filter(i => /skyview/.test(i.src) && i.complete && i.naturalWidth > 1).map(i => { const r = i.getBoundingClientRect(); return { src: i.src, x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height }; }); el.style.transform = keep;
    const A = L.at ||= this.affine(L), [a, b, x, c, d, z] = A, D = a * d - b * c, px = ([X, Z]) => [(d * (X - x) - b * (Z - z)) / D, (a * (Z - z) - c * (X - x)) / D];
    for (const m of roofs) { const { poly, plane } = m.userData.roof, P = poly.map(px), X = P.map(p => p[0]), Y = P.map(p => p[1]), ox = Math.floor(Math.min(...X)), oy = Math.floor(Math.min(...Y)), w = Math.ceil(Math.max(...X)) - ox, h = Math.ceil(Math.max(...Y)) - oy, use = tiles.filter(t => t.x < ox + w && t.x + t.w > ox && t.y < oy + h && t.y + t.h > oy), full = use.reduce((s, t) => s + (Math.min(t.x + t.w, ox + w) - Math.max(t.x, ox)) * (Math.min(t.y + t.h, oy + h) - Math.max(t.y, oy)), 0) > w * h * .98; this.blds.photo(m, full); if (!full) continue;
      const e = document.createElement('div'); e.style.cssText = `width:${w}px;height:${h}px;clip-path:polygon(${P.map(p => { const mx = P.reduce((s, q) => s + q[0], 0) / P.length, my = P.reduce((s, q) => s + q[1], 0) / P.length, r = 1 + 2 / (Math.hypot(p[0] - mx, p[1] - my) || 1); return [mx + (p[0] - mx) * r, my + (p[1] - my) * r]; }).map(p => `${(p[0] - ox).toFixed(1)}px ${(p[1] - oy).toFixed(1)}px`)})`; for (const t of use) { const i = new Image(); i.alt = ''; i.src = t.src; i.style.cssText = `left:${t.x - ox}px;top:${t.y - oy}px;width:${t.w}px;height:${t.h}px`; e.append(i); } this.roofEl.append(e);
      const [y0, gx, gz] = plane, u = x + a * ox + b * oy, v = z + c * ox + d * oy, n = poly.length, cx = poly.reduce((s, p) => s + p[0] / n, 0), cz = poly.reduce((s, p) => s + p[1] / n, 0); this.cuts.push({ e, at: new V3(cx, y0 + gx * cx + gz * cz, cz), T: new THREE.Matrix4().set(a, b, 0, u, gx * a + gz * c, gx * b + gz * d, 1, y0 + gx * u + gz * v, c, d, 0, v, 0, 0, 0, 1) }); }
    // 지도 사진이 늦게 뜨면 조금 뒤 다시 오린다(30초까지)
    if (roofs.length > this.cuts.length && this.tries < 30) this.again = setTimeout(() => { this.tries++; this.photoRoofs(true); }, 1000);
    this.touch();
  }
  /* ---- 보기 ---- */
  async setMode(mode, id) {
    this.mode = mode; const road = mode === 'road'; this.far.el.hidden = this.near.el.hidden = this.roofEl.hidden = road; this.rvEl.hidden = !road; this.host.classList.toggle('road', road); this.ctl.enabled = !road; this.lotLine && (this.lotLine.visible = !road); this.canvas.style.touchAction = 'none';
    if (road) await this.goPano(id); else { this.blds.road(false); if (!this.cuts?.length) this.photoRoofs(); this.touch(); this.cam.up.set(0, 1, 0); this.cam.fov = 35; this.cam.updateProjectionMatrix(); this.frame(); } this.invalidate();
  }
  frame(name = 'hero') { const s = this.size, f = Math.max(1, 1.15 / (this.w / this.h || 1)), t = new V3(0, 2, 0), n = (this.north - this.turn) * RAD, mini = this.host.classList.contains('mini'), v = name === 'top' ? new V3(0, 2.4, .02) : name === 'wide' || mini ? new V3(1.35, 1.7, 2.5) : new V3(.95, .85, 1.55).applyAxisAngle(new V3(0, 1, 0), n); v.multiplyScalar(s * f); if (name === 'wide' || mini) v.setLength(Math.max(v.length(), 105 * f)); this.cam.position.copy(v).add(t); this.ctl.target.copy(t); this.ctl.update(); this.invalidate(); }
  /** 앞 사진이 다 열린 다음에 연다. 그 사이 또 누르면 마지막 것만 */
  goPano(id, keepLook) { this.want = id; return this.line = (this.line || Promise.resolve()).catch(() => {}).then(() => this.want === id && !this.dead ? this.openPano(id, keepLook) : null); }
  async openPano(id, keepLook) {
    const M = this.M; if (this.rv) this.rv.relayout(); else this.rv = new M.Roadview(this.rvEl.firstChild);
    await new Promise((ok, no) => { if (String(this.pano) === String(id)) return ok(); const E = ['init', 'position_changed'], end = f => { clearTimeout(t); E.forEach(e => M.event.removeListener(this.rv, e, done)); f(); }, t = setTimeout(() => end(() => no(new Error('사진이 안 열려'))), 25000), done = () => { if (String(this.rv.getPanoId()) === String(id) && this.rv.getPosition()) end(ok); }; E.forEach(e => M.event.addListener(this.rv, e, done)); this.rv.setPanoId(id, new M.LatLng(this.at.lat, this.at.lng)); });
    this.pano = id; const p = this.rv.getPosition(); this.stand = toXZ(this.at, [p.getLat(), p.getLng()]); this.away = Math.hypot(...this.stand); this.blds.road(true, this.stand); this.touch(); if (keepLook) return this.look(this.pan, this.tilt); this.zoom = this.away < 22 ? -3 : -1; this.look(Math.atan2(-this.stand[0], this.stand[1]) / RAD, 6);
  }
  /** 길바닥을 누르면 그 자리에서 가장 가까운 사진으로 걸어간다 */
  step(e) { const b = this.canvas.getBoundingClientRect(), rc = new THREE.Raycaster(), c = this.cam; rc.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), c); const d = rc.ray.direction; if (d.y > -.03 || d.y < -.97) return; const flat = Math.hypot(d.x, d.z), t = Math.max(9 / flat, Math.min(45, c.position.y / -d.y)), [a, g] = toLL(this.at, [c.position.x + d.x * t, c.position.z + d.z * t]); new this.M.RoadviewClient().getNearestPanoId(new this.M.LatLng(a, g), 9, id => { if (id && String(id) !== String(this.pano) && !this.dead) this.onstep?.(id); }); }
  look(pan, tilt) { this.pan = (pan + 720) % 360; this.tilt = Math.max(-60, Math.min(70, tilt)); this.rv?.setViewpoint({ pan: this.pan, tilt: this.tilt, zoom: this.zoom }); this.invalidate(); }
  setZoom(z) { this.zoom = Math.max(-3, Math.min(3, z)); this.look(this.pan, this.tilt); }
  setLift(v) { this.lift = v; this.invalidate(); }
  heading() { if (this.mode === 'road') return this.pan; const v = this.cam.getWorldDirection(new V3()); return (Math.atan2(v.x, -v.z) / RAD + 360) % 360; }
  resize() { const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; this.w = w; this.h = h; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.mode === 'road') this.rv?.relayout(); this.invalidate(); }
  invalidate() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }
  draw() {
    if (this.dead || !this.w || !this.built || !this.at) return;
    if (this.mode === 'road') { const c = this.cam; c.fov = rvFov(this.zoom); c.position.set(this.stand[0], CAM_H - this.lift, this.stand[1]); c.rotation.set(this.tilt * RAD, -this.pan * RAD, 0, 'YXZ'); c.updateProjectionMatrix(); } else this.layTiles();
    this.r.render(this.scene, this.cam); this.onview?.(this);
  }
  dispose() { this.dead = true; clearTimeout(this.again); cancelAnimationFrame(this.raf); this.ro.disconnect(); this.off.forEach(f => f()); this.ctl.dispose(); this.blds.dispose(); this.built?.dispose(); this.mats?.dispose(); this.st.dispose(); this.r.dispose(); this.r.forceContextLoss(); this.host.replaceChildren(); }
}
