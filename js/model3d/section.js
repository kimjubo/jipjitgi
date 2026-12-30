// 단면 자르기: 스텐실로 자른 자리를 재료 색으로 채운다. 재료 종류마다 한 번씩 센다.
import * as THREE from 'three';
export const CAP = { soil: ['흙', '#a58a6b'], conc: ['콘크리트', '#7b7f82'], block: ['시멘트벽돌', '#a9684f'], joist: ['바닥 장선', '#d3a868'], batt: ['뼈대 사이 단열', '#fbd3df'], osb: ['OSB 합판', '#b9853f'], eps: ['바깥 단열', '#f27fa3'], gyp: ['석고보드·바닥층', '#f3f0e8'], skin: ['외장 마감', '#35393d'] };
export class Section {
  constructor(scene) { this.scene = scene; this.plane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0); this.group = new THREE.Group(); this.group.visible = false; this.caps = []; this.items = []; scene.add(this.group);
    const base = { depthWrite: false, depthTest: false, colorWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, clippingPlanes: [this.plane] }, op = o => ({ stencilFail: o, stencilZFail: o, stencilZPass: o });
    this.back = new THREE.MeshBasicMaterial({ ...base, side: THREE.BackSide, ...op(THREE.IncrementWrapStencilOp) }); this.front = new THREE.MeshBasicMaterial({ ...base, side: THREE.FrontSide, ...op(THREE.DecrementWrapStencilOp) }); this.quad = new THREE.PlaneGeometry(1, 1); }
  load(built) { this.clear(); Object.keys(CAP).forEach((kind, i) => { const list = built.solids.filter(s => s.kind === kind); if (!list.length) return; for (const s of list) for (const [k, m] of [[0, this.back], [1, this.front]]) { const o = new THREE.Mesh(s.geometry, m); o.renderOrder = 10 + i * 2 + k * .1; o.matrixAutoUpdate = false; o.matrix.copy(s.parent.matrixWorld); this.group.add(o); this.items.push({ o, s }); }
      const mat = new THREE.MeshBasicMaterial({ color: CAP[kind][1], toneMapped: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ZeroStencilOp, stencilZFail: THREE.ZeroStencilOp, stencilZPass: THREE.ZeroStencilOp, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 - i * 2 }), q = new THREE.Mesh(this.quad, mat); q.renderOrder = 11 + i * 2; q.onAfterRender = r => r.clearStencil(); this.group.add(q); this.caps.push(q); }); }
  /** pos: 세계 좌표 m, axis: x|y(남북)|z(높이) */
  set(on, axis, pos, flip, center, size, filter) { this.group.visible = on; if (!on) return; const n = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 0, 1] : [0, 1, 0], s = flip ? 1 : -1; this.plane.normal.set(...n).multiplyScalar(s); this.plane.constant = -s * pos;
    for (const q of this.caps) { q.position.set(...center); q.position.setComponent([1, 0, 0].join() === n.join() ? 0 : n[1] ? 1 : 2, pos); q.scale.set(size, size, 1); q.rotation.set(n[1] ? -Math.PI / 2 : 0, n[0] ? Math.PI / 2 : 0, 0); } for (const { o, s: e } of this.items) o.visible = filter(e); }
  clear() { this.group.clear(); this.caps.forEach(c => c.material.dispose()); this.caps = []; this.items = []; }
  dispose() { this.clear(); this.back.dispose(); this.front.dispose(); this.quad.dispose(); this.scene.remove(this.group); }
}
