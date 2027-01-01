// 재질 이름 → three 재질. 필요한 것만 그때 만들고 한꺼번에 치운다.
import * as THREE from 'three';
import { TEX, texture } from './textures.js';

/** 고를 수 있는 외장·지붕. 이름은 물량·도면 모듈이 알아보는 말과 맞춘다 */
export const EXT_LIST = [['시멘트사이딩', '#f2f0ea'], ['스타코', '#eeebe3'], ['치장벽돌', '#a4583f'], ['목재사이딩', '#a8713f'], ['세라믹사이딩', '#b9b2a6'], ['징크', '#5a5f64'], ['노출콘크리트', '#b7b6b1'], ['석재', '#c2bbae']];
export const ROOF_LIST = [['컬러강판', '#3a3d42'], ['징크', '#6d7276'], ['아스팔트 슁글', '#4b4744'], ['기와', '#4a4e55']];
export const extTexture = (n, c) => /벽돌/.test(n) ? TEX.brick(c) : /스타코|스터코|드라이비트|미장|도장|페인트|테라/.test(n) ? TEX.stucco(c) : /목재|우드|루나우드|탄화/.test(n) ? TEX.boards(c) : /징크|강판|금속|메탈|알루미늄|리얼/.test(n) ? TEX.seam(c) : /콘크리트/.test(n) ? TEX.concrete(c, true) : /석재|화강|대리석|현무|타일/.test(n) ? TEX.stone(c) : /세라믹|패널/.test(n) ? TEX.panel(c) : TEX.lap(c);
export const roofTexture = (n, c) => /[슁싱]글/.test(n) ? TEX.shingle(c) : /기와/.test(n) ? TEX.giwa(c) : { ...TEX.seam(c), flat: true };
/** 지붕 표면에 진짜로 솟은 줄: seam=돌출이음, round=기와 골 */
export const roofRib = n => /[슁싱]글/.test(n) ? null : /기와/.test(n) ? 'round' : 'seam';

/** 간판 앞면. 'sign:가로세로비:글자' */
function signMat(k, texs) {
  const [, r, ...t] = k.split(':'), text = t.join(':'); if (typeof document === 'undefined') return new THREE.MeshStandardMaterial({ color: '#f4f1e8' });
  const c = document.createElement('canvas'), h = 160, w = c.width = Math.round(Math.min(12, Math.max(1, +r)) * h); c.height = h; const g = c.getContext('2d'); g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#1f4d3f'; g.fillRect(0, 0, h * .16, h); let s = h * .68; g.font = `700 ${s}px Pretendard, 'Noto Sans KR', sans-serif`; s *= Math.min(1, w * .78 / g.measureText(text).width); g.font = `700 ${s}px Pretendard, 'Noto Sans KR', sans-serif`; g.fillStyle = '#22302b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2 + h * .08, h * .53);
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.anisotropy = 8; texs.push(m); return new THREE.MeshStandardMaterial({ map: m, roughness: .6, emissive: '#fff', emissiveMap: m, emissiveIntensity: .18 });
}
export function createMats(finishes, { aniso = 8 } = {}) {
  const made = new Map(), texs = [], F = finishes, floorC = /타일|포세린/.test(F.floor) ? null : /장판/.test(F.floor) ? '#d9c7a4' : /원목/.test(F.floor) ? '#b98a55' : '#cba67a';
  const T = (d, o = {}) => { const m = { roughness: d.rough ?? .8, metalness: d.metal || 0, ...o }; m.map = texture(d.map, d.w, d.h, true, aniso); texs.push(m.map); if (d.bump && d.bumpScale) { m.bumpMap = texture(d.bump, d.w, d.h, false, aniso); m.bumpScale = d.bumpScale; texs.push(m.bumpMap); } return new THREE.MeshStandardMaterial(m); };
  const C = (color, roughness = .8, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...o });
  const make = {
    ext: () => T(extTexture(F.ext || '', F.extColor)), roof: () => roofRib(F.roof || '') === 'seam' ? C(F.roofColor, .74, { metalness: .08, envMapIntensity: .55 }) : T(roofTexture(F.roof || '', F.roofColor)), trim: () => C(F.roofColor, .5, { metalness: .3 }),
    osb: () => T(TEX.osb()), wrap: () => T(TEX.wrap()), under: () => T(TEX.wrap('#4c5257', '#c9ced2', '지붕 방수시트')), eps: () => T(TEX.foam()), form: () => T(TEX.form()), conc: () => T(TEX.concrete()), block: () => T(TEX.brick('#a9a69f')), membrane: () => C('#c4c6c4', .85),
    stud: () => C('#dcb67f', .85), steel: () => C('#b9c1c6', .38, { metalness: .75 }), rebar: () => C('#7a5542', .7, { metalness: .4 }), bolt: () => C('#9aa1a6', .4, { metalness: .8 }),
    gyp: () => C('#e9e7e2', .95), paper: () => C(/페인트|도장/.test(F.wall) ? '#f4f1ea' : '#f1ede5', .95), ceil: () => C('#faf8f4', .95, { side: THREE.DoubleSide }), base: () => C('#f7f5f0', .6), soffit: () => C('#e9e5dc', .85),
    floor: () => floorC ? T(TEX.planks(floorC)) : T(TEX.tiles('#dcd8cf', .6)), wet: () => T(TEX.tiles('#a9aaa6', .3)), wetwall: () => T(TEX.tiles('#e8e7e2', .3, '#cfcdc8')), entry: () => T(TEX.tiles('#8d8a85', .6, '#77746f')),
    frame: () => C('#2e3134', .5, { metalness: .3 }), inner: () => C('#f5f3ee', .55), glass: () => new THREE.MeshPhysicalMaterial({ color: '#dcebf0', roughness: .04, metalness: 0, transparent: true, opacity: .26, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false, emissive: '#ff9f3c', emissiveIntensity: 0 }), frost: () => C('#e9f1f2', .5, { transparent: true, opacity: .55, side: THREE.DoubleSide }),
    cuttop: () => C('#000', 1, { emissive: '#1f2b26', toneMapped: false, envMapIntensity: 0 }), cutwin: () => C('#a9cfc6', .7), cutside: () => C('#e4e0d6', .9),
    metal: () => C('#8b9094', .32, { metalness: .8 }), firedoor: () => C('#5c666c', .5, { metalness: .25 }), pilotifloor: () => C('#a5a49f', .9), granite: () => T(TEX.stone('#a8a6a1')),
    door: () => C('#f0ece3', .6), entrydoor: () => T(TEX.boards('#6b4a33')), handle: () => C('#24262a', .35, { metalness: .6 }), lamp: () => C('#fffaf0', .6, { emissive: '#fff1d6', emissiveIntensity: .9 }),
    wood: () => T(TEX.planks('#b98d5e')), dark: () => C('#2b2d31', .55), white: () => C('#fbfaf7', .35), cab: () => C('#e7e3da', .55), cab2: () => C('#8c9a8f', .6), stone: () => C('#d9d6cf', .3), sofa: () => T(TEX.fabric('#8f9a9c')), cushion: () => T(TEX.fabric('#8fb8a6')), linen: () => T(TEX.fabric('#f1ede6')), blanket: () => T(TEX.fabric('#9fb0bd')), rug: () => T(TEX.fabric('#d8cfbf')), screen: () => C('#111316', .2), chrome: () => C('#dfe4e6', .15, { metalness: .9 }), mirror: () => C('#cfd9dc', .05, { metalness: 1 }), cloth1: () => C('#6f7f90', .95), cloth2: () => C('#c9b79f', .95), pot: () => C('#c9c3b8', .8),
    leaf: () => leafMat('#7f9b4e', '#66833d'), leaf2: () => leafMat('#97a356', '#77883f'), pine: () => leafMat('#587550', '#486348'), bark: () => C('#6d5a48', .95),
    grass: () => T(TEX.grass()), field: () => { const d = TEX.stucco('#a3a878'); return T({ ...d, bump: null, w: 34, h: 34, rough: 1 }); }, asphalt: () => T(TEX.asphalt()), line: () => C('#f2efe6', .8), gravel: () => T(TEX.gravel()), soil: () => T(TEX.soil()), paver: () => T(TEX.paver()), curb: () => C('#bdbbb5', .9), bound: () => new THREE.MeshBasicMaterial({ color: '#0d7355' }), massing: () => C('#dedbd4', .95), massroof: () => C('#c5c1b8', .95), hill: () => C('#8ba08b', 1), hill2: () => C('#a3b6b0', 1), person: () => C('#4a5058', .8), person2: () => C('#0d7355', .8), skin: () => C('#e3c1a5', .8), carbody: () => C('#e6e7e6', .25, { metalness: .3 }), carglass: () => C('#23292e', .1, { metalness: .4 }), tire: () => C('#1d1e20', .9)
  };
  const leafMat = (a, b) => { const d = TEX.leaf(a, b), t = texture(d.map, 1, 1, true, 4); texs.push(t); return new THREE.MeshStandardMaterial({ map: t, alphaTest: .28, alphaToCoverage: true, roughness: 1, side: THREE.DoubleSide }); };
  return { get(k) { let m = made.get(k); if (!m) { m = (make[k] || (k.startsWith('sign:') ? () => signMat(k, texs) : null) || (() => { console.warn('없는 재질', k); return C('#f0f'); }))(); m.name = k; if ('shadowSide' in m && k !== 'glass') m.shadowSide = THREE.DoubleSide; made.set(k, m); } return m; }, has: k => made.has(k), each: f => made.forEach(f), dispose() { made.forEach(m => m.dispose()); texs.forEach(t => t.dispose()); made.clear(); texs.length = 0; } };
}
