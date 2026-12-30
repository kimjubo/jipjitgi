// 화면 밖 그림 한 장. renderThumb(project, d, {w,h}) → canvas. 시작 화면·템플릿 목록용.
import * as THREE from 'three';
import { createMats } from './materials.js';
import { buildHouse } from './build.js';
import { makeRenderer, makeStage, heroCamera } from './viewer.js';
import { sunAt, azToPlan } from './sky.js';
let kit = null, timer = 0;
function drop() { kit?.st.dispose(); kit?.r.dispose(); kit?.r.forceContextLoss(); kit = null; }
/** 동기 함수. WebGL이 없으면 글자만 있는 캔버스를 준다. 여러 장 연속 호출하면 렌더러 하나를 돌려 쓴다 */
export function renderThumb(project, d, { w = 640, h = 420, ratio = Math.min(2, globalThis.devicePixelRatio || 1), context = true, date = '2026-05-10', hour = 15.2 } = {}) {
  const out = document.createElement('canvas'); out.width = Math.round(w * ratio); out.height = Math.round(h * ratio); out.style.cssText = 'width:100%;height:auto;display:block'; const x = out.getContext('2d'); let mats, b;
  try { clearTimeout(timer); if (!kit) { const r = makeRenderer({ preserveDrawingBuffer: true }); kit = { r, st: makeStage(r, { shadow: 1024 }) }; } const { r, st } = kit; r.setPixelRatio(1); r.setSize(out.width, out.height, false); mats = createMats(project.house.finishes, { aniso: 4 }); b = buildHouse(project, d, mats, { lite: true }); b.filter({ stage: 10, roof: true, level: null, furniture: true, context }); st.scene.add(b.root);
    const north = project.site.north || 0, s = sunAt({ date, hour }), v = azToPlan(s.az, north), a = s.alt * Math.PI / 180; st.setSun(s.alt, new THREE.Vector3(v[0] * Math.cos(a), Math.sin(a), v[1] * Math.cos(a)), new THREE.Vector3(b.ctx.center[0], 0, b.ctx.center[1]), Math.min(30, b.ctx.radius + 6)); const cam = new THREE.PerspectiveCamera(32, w / h, .1, 900), q = heroCamera(cam, b.box.clone().expandByScalar(.35), w / h, [.62, .24, .74], 1.02); cam.position.copy(q.pos); cam.lookAt(q.target); r.shadowMap.needsUpdate = true; r.render(st.scene, cam); x.drawImage(r.domElement, 0, 0);
  } catch (e) { console.warn('3D 미리보기', e); x.fillStyle = '#e3e3df'; x.fillRect(0, 0, out.width, out.height); x.fillStyle = '#5c5f63'; x.font = `${15 * ratio}px sans-serif`; x.textAlign = 'center'; x.fillText('이 기기는 3D를 못 그려', out.width / 2, out.height / 2); }
  b?.dispose(); mats?.dispose(); timer = setTimeout(drop, 3000); return out;
}
