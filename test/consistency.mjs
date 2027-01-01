// node test/consistency.mjs — 기준값이 구조 계산·도면·물량에서 같은지: 앵커 개수, 서까래·장선, 슬래브 두께, 난방 회로 80m, 버림 50·잡석 200, 지역별 단열
import assert from 'assert';
import { TEMPLATES } from '../js/data/templates.js'; import { defaultProject, derive } from '../js/core/model.js'; import { computeBOQ } from '../js/engine/boq.js';
import { members } from '../js/engine/structure.js'; import { checkEnergy } from '../js/engine/energy.js'; import { allSheets } from '../js/drawings/index.js';
import { joist, rafter } from '../js/drawings/sys/struct-calc.js'; import { isComplex } from '../js/data/uses.js'; import { heatModel } from '../js/drawings/sys/pipe.js';
let n = 0; const S = ['목구조', '철근콘크리트', '경량철골', '조적'], C = ['중부1', '중부2', '남부', '제주'];
const [part, parts] = (process.argv[2] || '0/1').split('/').map(Number); // 나눠 돌리기: node test/consistency.mjs 0/8
[null, ...TEMPLATES].forEach((T, k) => S.forEach((sys, i) => {
  if ((k * S.length + i) % parts !== part) return;
  const p = defaultProject(); if (T) p.house = structuredClone(T.house); p.house.system = sys; p.site.climate = C[(k + i) % 4]; if (i % 2) p.ext = { engineering: { st: { spacing: 305 } } };
  if (isComplex(p) && sys !== T.house.system) return; // 여러 집·가게 건물은 견본이 쓰는 구조로만. 4층 목구조 같은 건 점검이 따로 막는다
  const t = `${T?.id || '기본'}/${sys}/${p.site.climate}`, d = derive(p), M = members(p, d), b = computeBOQ(p, d), g = id => b.find(x => x.id === id), s = allSheets(p, d), sv = no => s.filter(x => x.no.startsWith(no)).map(x => x.svg).join('');
  assert(!s.some(x => /NaN|undefined/.test(x.svg)), t + ' 도면 NaN'); assert(!/NaN|undefined/.test(JSON.stringify(b)), t + ' 물량 NaN');
  if (M.dead.frame) assert.equal((g('w-anchor') || g('s-anchor')).qty, (sv('S-101').match(/r="0\.55"/g) || []).length, t + ' 앵커');
  if (sys === '목구조') { if (g('r-rafter')) assert(g('r-rafter').spec.includes(rafter(p, d).s.slice(0, 4)) && g('r-rafter').spec.includes('@' + M.opts.spacing), t + ' 서까래'); for (const [kind, id] of [['floor', 'w-joist'], ['flat', 'rf-joist']]) if (g(id)) assert(g(id).spec.includes(joist(p, d, kind).s.slice(0, 4)), t + id); }
  if (!M.dead.frame) for (const z of M.spans) assert.equal(z.t, z.kind === 'floor' ? 210 : 200, t + ' 슬래브');
  const l = heatModel(p, d).flatMap(h => h.loops); assert(l.every(x => x.len <= 80000), t + ' 난방 80m'); if (l.length || g('ht-pipe')) assert(g('ht-pipe').formula.includes(`${l.length}개 회로`), t + ' 난방 구수');
  assert(/20cm/.test(g('gravel').spec) && /5cm/.test(g('lean-conc').spec) && sv('D-101').includes('버림 콘크리트 50') && sv('D-101').includes('잡석 다짐 200'), t + ' 버림·잡석');
  assert(!checkEnergy(p, d).some(e => e.status === 'fail'), t + ' 단열'); n++;
}));
console.log('기준값 일치', n, '사례 통과');
