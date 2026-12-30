// node test/robust.mjs — 상태·저장 튼튼함: 기본값 오염, 되돌리기, 깨진 저장본, 도면·물량의 태그 주입, CSV
import assert from 'assert';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
const { defaultProject, derive } = await import('../js/core/model.js'), { checkProject } = await import('../js/core/projectfile.js'), { allSheets, sheetErrors } = await import('../js/drawings/index.js');
const put = (id, project) => { mem.set('jipjitgi.p.' + id, JSON.stringify({ v: 2, id, u: 1, base: 0, n: 0, project })); mem.set('jipjitgi.active', id); };
// 깨진 저장본: 살릴 수 있는 것은 살리고 원본을 남긴다
const bad = defaultProject(); bad.meta.name = '깨진집'; bad.meta.sample = false; bad.site.poly = [[0, 0], [0, 0], [0, 0]]; bad.house.roof.pitch = null; bad.house.floors[0].rooms[0].w = null; bad.house.floors[0].openings = null; bad.ext = { budget: 'x', team: { a: 1 } }; put('pbad', bad);
const { store } = await import('../js/core/store.js'), ps = await import('../js/core/persist.js'); await store.init();
assert.equal(store.project.meta.name, '깨진집'); assert.equal(store.project.house.floors[0].rooms.length, 9); assert.equal(store.project.house.roof.pitch, .4); assert.equal(store.derived.areas.site, 440); assert.deepEqual(store.project.ext, { team: { a: 1 } }); assert.equal(ps.listBroken().length, 1); console.log('통과 깨진 저장본');
// 기본값 상수를 넘겨도 물들지 않는다
const INIT = { items: {}, list: [], deep: { a: 1 } }; store.setExt('t', o => { o.items.x = 1; o.list.push(1); o.deep.a = 2; }, INIT); assert.deepEqual(INIT, { items: {}, list: [], deep: { a: 1 } });
store.setExt('t2', o => { o.list = '글자'; o.items = null; }, INIT); assert.deepEqual(store.ext('t2', INIT), INIT); assert.notEqual(store.ext('t2', INIT).items, INIT.items); console.log('통과 저장칸 기본값');
// 고치다 난 오류, 되돌리기, 다시 실행
const had = store.canUndo; assert.throws(() => store.update(() => { throw new Error('x'); })); assert.equal(store.canUndo, had);
store.update(p => { p.meta.name = 'A'; }, '이름'); store.setExt('log', o => { o.a = 1; }); store.undo(); assert.equal(store.project.meta.name, '깨진집'); assert.equal(store.project.ext.log.a, 1); store.redo(); assert.equal(store.project.meta.name, 'A');
const p2 = JSON.parse(JSON.stringify(store.project)); p2.ext = {}; p2.meta.name = '옛 버전'; store.replace(p2, '버전 복원'); assert(!store.canRedo); store.undo(); assert.equal(store.project.meta.name, 'A'); assert.equal(store.project.ext.log.a, 1); store.redo(); assert.equal(store.project.meta.name, '옛 버전'); assert.equal(store.project.ext.log, undefined); console.log('통과 되돌리기');
let n = 0; const re = () => { n++; off(); off = store.subscribe(re); }; let off = store.subscribe(re); store.update(p => { p.meta.name = 'B'; }); off(); assert.equal(n, 1); console.log('통과 구독 중 다시 구독');
// 태그 주입
const X = '"\'><img src=x onerror=alert(1)>', q = defaultProject(); Object.assign(q.meta, { name: X, owner: X, address: X }); Object.assign(q.site, { zone: X, climate: X, landCategory: X, sewer: X, water: X }); for (const f of q.house.floors) { f.name = X; f.rooms.forEach(r => { r.name = X; }); f.openings.forEach(o => { o.style = X; }); } for (const k of ['ext', 'roof', 'floor', 'wall', 'heating']) q.house.finishes[k] = X; q.house.finishes.extColor = '"/><img src=x>';
const c = checkProject(q).project; assert.equal(c.house.finishes.extColor, '#f2f0ea'); const sheets = allSheets(c, derive(c)); assert(sheets.length > 30); assert.deepEqual(sheets.filter(s => /<img/.test(s.svg)).map(s => s.id), []); assert.deepEqual(sheetErrors(), []); console.log('통과 도면', sheets.length, '장 태그 주입 없음');
globalThis.window = globalThis; const { csv } = await import('../js/core/files.js'); assert.equal(csv([['=1+1', -5, 'a,b', 'x\ry', '\t=1']]), "\ufeff'=1+1,-5,\"a,b\",\"x\ry\",'\t=1"); console.log('통과 CSV'); process.exit(0);
