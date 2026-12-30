// node test/export.mjs — 파일 내보내기: IFC(문법·개수·넓이·지붕면·벽 모서리), 엑셀(수식 계산값 = 화면 값). 기대값은 옆에 적은 손계산.
// IFC 스키마 검증은 ifcopenshell, 엑셀 재계산은 LibreOffice로 따로 돌린다(둘 다 저장소 밖 도구).
import assert from 'assert';
import { defaultProject, derive } from '../js/core/model.js';
import { TEMPLATES } from '../js/data/templates.js';
import { computeBOQ, applyPrices } from '../js/engine/boq.js';
import { computeCost } from '../js/engine/cost.js';
import { stepText, stepReal, ifcGuid } from '../js/export/step.js';
import { trimWall, regions, regionArea, roofFacets, wallTop, parapets } from '../js/export/solid.js';
import { buildIFC } from '../js/export/ifc.js';
import { bookSheets, buildBook } from '../js/export/book.js';
import { col, writeXLSX } from '../js/export/xlsx.js';
import { unzip } from '../js/log/zip.js';
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, `${m}: ${a} != ${b}`), copy = o => JSON.parse(JSON.stringify(o));

/* 글자: 가=AC00, 나=B098. 작은따옴표는 두 번, 역슬래시도 두 번 */
assert.equal(stepText('A가나B'), "'A\\X2\\AC00B098\\X0\\B'"); assert.equal(stepText("it's \\"), "'it''s \\\\'"); assert.equal(stepText('가'), "'\\X2\\AC00\\X0\\'"); assert.equal(stepText('🏠'), "'\\X2\\D83CDFE0\\X0\\'");
assert.equal(stepReal(3), '3.'); assert.equal(stepReal(-0), '0.'); assert.equal(stepReal(1.25), '1.25'); assert.equal(stepReal(1e-7, 9), '1.E-7'); assert.throws(() => stepReal(NaN));
assert.match(ifcGuid('a'), /^[0-3][0-9A-Za-z_$]{21}$/); assert.equal(ifcGuid('a'), ifcGuid('a')); assert.notEqual(ifcGuid('a'), ifcGuid('b'));

/* 네모 집 6×4m, 벽 200: 동서 벽은 양쪽 100씩 길어져 6200, 남북 벽은 100씩 짧아져 3800 */
const W = (dir, at, a, b, ext = true, thick = 200) => ({ dir, at, a, b, ext, thick }), sq = [W('h', 0, 0, 6000), W('h', 4000, 0, 6000), W('v', 0, 0, 4000), W('v', 6000, 0, 4000)], mid = W('v', 3000, 0, 4000, false, 120);
assert.deepEqual(trimWall(sq[0], sq), [-100, 6100]); assert.deepEqual(trimWall(sq[2], sq), [100, 3900]); assert.deepEqual(trimWall(mid, [...sq, mid]), [100, 3900]);
{ const cross = [W('h', 0, -1000, 0, false), W('h', 0, 0, 1000, false), W('v', 0, -1000, 0, false), W('v', 0, 0, 1000, false)]; assert.deepEqual(trimWall(cross[0], cross), [-1000, 0]); assert.deepEqual(trimWall(cross[3], cross), [100, 1000]); }
/* 4×3에서 가운데 1×1을 뺀 넓이 11 */
{ const R = regions([{ x: 0, y: 0, w: 4000, h: 3000 }], [{ x: 1000, y: 1000, w: 1000, h: 1000 }]); assert.equal(R.length, 1); assert.equal(R[0].holes.length, 1); near(regionArea(R), 11e6, 1, '구멍'); }
/* 6×4m 네모 옥상, 오른쪽 2m를 윗층이 덮으면: 위·아래 4m씩 + 왼쪽 4m만 남는다 */
{ const s = parapets({ rects: [{ x: 0, y: 0, w: 4000, h: 4000 }] }, [{ x: 4000, y: 0, w: 2000, h: 4000 }], 200); assert.deepEqual(s.map(q => q.b - q.a).sort(), [4000, 4000, 4000]); assert(!s.some(q => q.dir === 'v' && q.at === 4000)); }

const project = (t, f) => { const p = defaultProject(); if (t) p.house = copy(TEMPLATES.find(x => x.id === t).house); f?.(p); return p; };
/* 박공 벽 윗선: 기본 집 깊이 7800, 물매 0.4 → 용마루는 처마보다 1560 높다 */
{ const p = project(), d = derive(p), r = d.mainRoof, f = d.floors[0], w = { ...f.walls.find(w => w.face === 'W'), a: 0, b: 7800, at: 0 }, t = wallTop(w, [0, 7800], r, roofFacets(r, p.house.roof), 0); assert.equal(t.length, 3); assert.equal(t[1][0], 3900); near(t[1][1] - t[0][1], 1560, .01, '박공 높이'); assert(wallTop(w, [0, 7800], r, roofFacets(r, p.house.roof), 0, r.z0 + 500).every(q => q[1] <= r.z0 + 500.01)); }

/* IFC: 견본 전부 × 지붕 4종, 구조 4종은 돌아가며 */
let n = 0; const SYS = ['목구조', '철근콘크리트', '경량철골', '조적'];
for (const t of TEMPLATES) for (const type of ['박공', '외쪽', '모임', '평지붕']) {
  const p = project(t.id, p => { p.house.roof.type = type; p.house.system = SYS[n++ % 4]; if (n % 3 === 0) p.house.foundation.type = '줄기초'; }), d = derive(p), id = `${t.id} ${type} ${p.house.system}`, { text, stats: s } = buildIFC(p, d), walls = d.floors.flatMap(f => f.walls), ops = walls.flatMap(w => w.openings), of = k => ops.filter(o => o.kind === k).length;
  assert.deepEqual([s.walls, s.doors, s.windows, s.openings, s.storeys], [walls.length, of('door'), of('window'), ops.length, d.floors.length], id);
  assert(/^[\x0a\x20-\x7e]*$/.test(text), id + ' ASCII 아님'); const rows = text.split('\nDATA;\n')[1].split('\nENDSEC;')[0].split('\n'), count = k => rows.filter(r => r.includes(`=${k}(`)).length;
  assert.equal(count('IFCDOOR'), s.doors); assert.equal(count('IFCSPACE'), s.spaces); assert.equal(count('IFCWALL'), s.walls + s.parapets);
  rows.forEach((r, i) => { assert(r.startsWith(`#${i + 1}=`) && r.endsWith(');'), `${id} ${r.slice(0, 80)}`); for (const m of r.replace(/'(?:[^']|'')*'/g, '').slice(r.indexOf('=')).matchAll(/#(\d+)/g)) assert(+m[1] <= i, `${id} 뒤를 가리킴 ${r.slice(0, 80)}`); });
  const g = [...text.matchAll(/=IFC\w+\('([0-9A-Za-z_$]{22})',\$/g)].map(m => m[1]); assert.equal(new Set(g).size, g.length, id + ' 고유 번호 겹침');
  if (type !== '평지붕') { const A = roofFacets(d.mainRoof, p.house.roof).reduce((s, f) => s + Math.abs(f.poly.reduce((k, a, i) => { const b = f.poly[(i + 1) % f.poly.length]; return k + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2e6, 0); near(A, d.mainRoof.planArea, .01, id + ' 지붕 평면 넓이'); }
  for (const f of d.floors) near(f.walls.filter(w => w.ext).reduce((s, w) => { const [a, b] = trimWall(w, f.walls); return s + b - a; }, 0), f.walls.filter(w => w.ext).reduce((s, w) => s + w.len, 0), .01, id + ' 외벽 길이'); // 모서리에서 늘고 준 만큼이 상쇄된다
}
{ const p = project(null, p => { p.house.floors[0].openings.push({ id: 'zz', kind: 'window', style: '뜬 창', x: 1000, y: 1000, dir: 'h', w: 600, h: 600, sill: 900 }); }); assert.deepEqual(buildIFC(p, derive(p)).skipped, ['1층 뜬 창']); }

/* 엑셀: 수식을 여기서 직접 계산해 화면 합계와 맞춘다 */
assert.deepEqual([1, 26, 27, 52, 53].map(col), ['A', 'Z', 'AA', 'AZ', 'BA']);
function calc(sheets) { // 이 파일이 쓰는 함수(SUM, SUMIF, SUMIFS, ROUND, MAX, MIN)만 아는 작은 계산기
  const by = new Map(sheets.map(s => [s.name, s])), memo = new Map(), num = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const get = (sh, c, r) => { const k = `${sh}|${c}|${r}`; if (memo.has(k)) return memo.get(k); const o = by.get(sh).rows[r - 1]?.[num(c)], v = o && typeof o === 'object' ? (o.f ? run(o.f, sh) : o.v) : o; memo.set(k, v); return v; };
  const run = (f, sh) => { const src = f.replace(/"[^"]*"|(?:'([^']+)'!)?\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?/g, (m, s, c, r, c2, r2) => m[0] === '"' ? m : c2 ? `rng(${JSON.stringify(s || sh)},"${c}",${r},${r2})` : `(get(${JSON.stringify(s || sh)},"${c}",${r})??0)`).replace(/\bROUND\(/g, 'RND(');
    const rng = (s, c, a, b) => Array.from({ length: b - a + 1 }, (_, i) => get(s, c, a + i)), N = v => typeof v === 'number' ? v : 0;
    return new Function('get', 'rng', 'SUM', 'SUMIF', 'SUMIFS', 'RND', 'MAX', 'MIN', 'return ' + src)(get, rng, a => a.reduce((s, v) => s + N(v), 0), (r, k, v) => v.reduce((s, x, i) => s + (r[i] === k ? N(x) : 0), 0), (v, ...c) => v.reduce((s, x, i) => s + (c.every((_, j) => j % 2 || c[j][i] === c[j + 1]) ? N(x) : 0), 0), x => Math.sign(x) * Math.round(Math.abs(x)), Math.max, Math.min); };
  return { get, all: () => sheets.flatMap(s => s.rows.flatMap((r, i) => r.map((o, j) => o?.f ? [s.name, col(j + 1) + (i + 1), get(s.name, col(j + 1), i + 1), o.v] : null).filter(Boolean))) };
}
const rowNo = (s, name) => s.rows.findIndex(r => (r[0]?.v ?? r[0]) === name) + 1;
for (const [id, t, f] of [['기본'], ['도급', 'two45', p => { p.ext.budget = { mode: '도급', ohp: 12.5 }; }], ['직영 큰 집', 'two34', p => { p.house.system = '철근콘크리트'; }], ['농촌 감면', 'family25', p => { p.ext.budget = { rural: true }; p.meta.address = '강원도 평창군'; }], ['밭·조적', 'court32', p => { p.site.landCategory = '전'; p.house.system = '조적'; }],
  ['고친 값', null, p => { p.meta.startDate = '2027-03-02'; p.ext.materials = { prices: { 'tmp-fence': 20000.5 }, paid: { 'tmp-fence': 1500000 }, status: { 'tmp-fence': 'in' } }; p.ext.budget = { later: ['cv-fence'], over: { design: 12e6, sanjae: 1 }, contingency: 7 }; p.ext.changes = { list: [{ state: 'ok', amount: -300000 }, { state: 'ask', amount: 9e6 }] }; }]]) {
  const p = project(t, f), d = derive(p), boq = applyPrices(computeBOQ(p, d), p.ext.materials?.prices), cost = computeCost(p, d, boq), { sheets, totals } = bookSheets(p, d), c = calc(sheets);
  for (const [s, a, got, want] of c.all()) near(got, want, .01, `${id} ${s} ${a}`);
  near(c.get('요약', 'D', rowNo(sheets[0], '합계')), cost.total, .01, id + ' 총액'); near(c.get('요약', 'D', rowNo(sheets[0], '참고: 자재비만')), boq.reduce((s, i) => s + i.amount, 0), .01, id + ' 자재비'); assert.equal(totals.total, cost.total);
  if (id === '고친 값') { assert.equal(totals.changed, cost.total - 300000); assert.equal(c.get('요약', 'D', rowNo(sheets[0], '바뀐 총액')), cost.total - 300000); assert(sheets[2].rows[4][0].v instanceof Date); }
}
{ // 엑셀에서 단가를 고친 결과 = 앱에서 단가를 고친 결과
  const p = project(), d = derive(p), { sheets } = bookSheets(p, d), i = computeBOQ(p, d).findIndex(i => i.id === 'tmp-fence'); sheets[1].rows[4 + i][8].v = 99999; const c = calc(sheets), want = computeCost(p, d, applyPrices(computeBOQ(p, d), { 'tmp-fence': 99999 })).total; assert.equal(c.get('요약', 'D', rowNo(sheets[0], '합계')), want);
}
{ const p = project(null, p => { p.meta.name = '=1+1 <집> & "우리"'; }), f = await unzip((await buildBook(p, derive(p))).blob), names = [...f.keys()], s = await f.get('xl/sharedStrings.xml').text(); assert.equal(names.filter(k => /sheet\d/.test(k)).length, 3); assert(s.includes('=1+1 &lt;집&gt; &amp; &quot;우리&quot;')); assert(!(await f.get('xl/worksheets/sheet1.xml').text()).includes('<f>1+1')); }
await assert.rejects(writeXLSX([{ name: 'a', cols: [1], rows: [[NaN]] }])); { const p = project(null, p => { p.house.floors[0].rooms = []; p.house.floors[0].openings = []; }); assert.throws(() => bookSheets(p, derive(p)), /방이 없어/); buildIFC(p, derive(p)); }
console.log(`내보내기 통과: IFC ${n}채, 엑셀 6벌`);
