// node test/persist.mjs — 저장: 파일 검사(node) + 두 기기·탭·충돌·용량(Playwright, 가짜 claude db)
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path'; import assert from 'assert';
import { defaultProject } from '../js/core/model.js'; import { toFile, readFile, checkProject } from '../js/core/projectfile.js'; import { split } from '../js/core/cloud.js';
const step = s => console.log('통과', s);
{ // 파일
  const p = defaultProject(); p.meta.name = '한글 "집" 🏠'; p.ext.budget = { a: 1 }; const t = toFile(p, [{ name: 'v', at: 1, project: p }]), r = readFile(t); assert.deepEqual(r.project, p); assert(r.sumOk); assert.equal(r.fixes.length, 0); assert.equal(r.versions.length, 1);
  assert(!readFile(t.replace('"pitch": 0.4', '"pitch": 0.5')).sumOk); assert.throws(() => readFile(t.slice(0, -50)), /깨졌거나/); assert.throws(() => readFile('{"a":1}'), /집짓기 파일이 아니/); assert.throws(() => readFile('null')); assert.throws(() => readFile(JSON.stringify({ format: 'jipjitgi', v: 99 })), /새 버전/);
  const old = readFile(JSON.stringify(p)); assert(old.sumOk); // 껍데기 없는 옛 형식
  const b = JSON.parse(JSON.stringify(p)); b.house.floors[0].rooms[0].w = 'x'; b.house.floors[0].rooms[1].type = 'constructor'; b.house.floors[0].rooms[2].id = '"><img>'; b.house.system = '__proto__'; b.house.finishes.extColor = 'red" onload="x'; b.site.poly = [[0, 0]]; b.house.floors[0].openings.push(null); b.house.roof = null; b.ext.x = 3;
  const c = checkProject(b); assert.equal(c.project.house.floors[0].rooms.length, 9); assert.equal(c.project.house.floors[0].rooms[0].type, 'etc'); assert.equal(c.project.house.system, '목구조'); assert.match(c.project.house.finishes.extColor, /^#/); assert.equal(c.project.site.poly.length, 4); assert(!/onload|img/.test(JSON.stringify(c.project))); console.log(c.fixes);
  const s = '한글"\\a🏠'.repeat(5000), k = split(s, 1000); assert.equal(k.join(''), s); assert(k.every(x => Buffer.byteLength(JSON.stringify(x)) <= 1002 && !/^[\udc00-\udfff]/.test(x))); step('파일 검사·조각 나누기'); }

const { chromium } = createRequire('/')('playwright'), root = path.resolve(import.meta.dirname, '..'), OUT = (process.env.OUT || '/tmp') + '/', T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => fs.readFile(path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0]) || '.html'] || 'application/octet-stream' }); r.end(b); })).listen(0), url = `http://localhost:${srv.address().port}/#law`;
const b = await chromium.launch(), errs = [];
const DB = { docs: new Map(), writes: [], pages: new Set(), fail: null, max: Infinity, live: 0, overlap: false };
const ring = () => { for (const p of DB.pages) p.evaluate(() => window.__ring?.()).catch(() => {}); };
async function device(ctx, { cloud = true, delay = 0, cached = false } = {}) {
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => m.type() === 'error' && !/ERR_|404/.test(m.text()) && errs.push(m.text())); await p.route(/fonts\.g/, r => r.abort());
  if (cloud) { DB.pages.add(p); p.on('close', () => DB.pages.delete(p));
    await p.exposeFunction('__db', async (op, id, d) => {
      if (op === 'list') return [...DB.docs]; if (op === 'get') return DB.docs.get(id) ?? null; if (DB.fail) throw new Error(DB.fail);
      if (op === 'set') { assert(id.split('/').length % 2 === 0, '문서 경로 짝수'); if (JSON.stringify(d).length > DB.max) throw new Error('document too large'); DB.live++; if (DB.live > 1 && DB.pages.size === 1) DB.overlap = true; await new Promise(r => setTimeout(r, 30)); DB.live--; DB.docs.set(id, d); DB.writes.push(id); } else DB.docs.delete(id); ring(); });
    await p.addInitScript(({ delay, cached }) => {
      const nested = o => Array.isArray(o) ? o.some(Array.isArray) || o.some(nested) : o && typeof o === 'object' && Object.values(o).some(nested), fz = o => { if (o && typeof o === 'object') { Object.values(o).forEach(fz); Object.freeze(o); } return o; };
      const snap = (id, d, c = false) => ({ id: id.split('/').pop(), exists: d != null, data: () => d == null ? undefined : fz(d), metadata: { fromCache: c } }), subs = new Set();
      window.__ring = () => subs.forEach(f => f());
      const db = { doc: path => ({ get: async () => snap(path, await __db('get', path)), set: async d => { if (nested(d)) throw new Error('nested arrays'); await __db('set', path, d); }, delete: () => __db('delete', path) }),
        collection: c => { if (c.split('/').length % 2 === 0) throw new Error('컬렉션 경로 홀수'); return { onSnapshot(on) { const f = async () => { const l = (await __db('list')).filter(([k]) => k.startsWith(c + '/')); on({ docs: l.map(([k, d]) => snap(k, d)), metadata: { fromCache: false } }); }; subs.add(f); on({ docs: [], metadata: { fromCache: true } }); if (!cached) f(); return () => subs.delete(f); } }; } };
      window.claude = { use: async n => { await new Promise(r => setTimeout(r, delay)); return n === 'db' ? Object.freeze(db) : n === 'user' ? { id: async () => 'u-1' } : null; } };
    }, { delay, cached }); }
  await p.goto(url); await p.waitForSelector('.v-law'); return p;
}
const run = (p, f, a) => p.evaluate(`(async a => { const { store } = await import('/js/core/store.js'), ps = await import('/js/core/persist.js'); return (${f})(store, ps, a); })(${JSON.stringify(a ?? null)})`);
const nameIt = (p, n) => run(p, (s, ps, n) => { s.update(q => { q.meta.name = n; }, '이름'); }, n), look = p => run(p, (s, ps) => ({ name: s.project.meta.name, list: ps.listProjects().map(x => x.name), st: ps.getStatus() }));
const wait = ms => new Promise(r => setTimeout(r, ms)), until = async (f, what, ms = 15000) => { const t = Date.now(); for (;;) { if (await f()) return; if (Date.now() - t > ms) throw new Error('시간 초과: ' + what); await wait(150); } };
const heads = () => [...DB.docs].filter(([, d]) => !d.part).map(([k, d]) => ({ id: k.split('/').pop(), ...d }));
const synced = p => until(async () => (await look(p)).st.state === 'synced', '동기화');

{ // 옛 저장 이전, 로컬만
  const c = await b.newContext(); await c.addInitScript(p => { if (!localStorage.getItem('done')) { localStorage.setItem('done', 1); localStorage.setItem('jipjitgi.project', p); } }, JSON.stringify((() => { const p = defaultProject(); p.meta.name = '옛집'; p.meta.sample = false; p.ext.budget = { a: 7 }; return p; })()));
  let p = await device(c, { cloud: false }); assert.equal((await look(p)).name, '옛집'); assert.equal(await p.evaluate(() => localStorage.getItem('jipjitgi.project')), null); assert.equal((await look(p)).st.state, 'local');
  await nameIt(p, '바꾼집'); await p.reload(); await p.waitForSelector('.v-law'); assert.equal((await look(p)).name, '바꾼집'); assert.deepEqual((await look(p)).list, ['바꾼집']); step('옛 데이터 이전·새로고침 직전 저장');
  // 전환·되돌리기: 기록이 섞이지 않는다
  const r = await run(p, (s, ps) => { const id = ps.addProject(s.project, 'B'); const A = ps.activeId(); ps.openProject(s, id); s.setExt('budget', o => { o.a = 99; }); s.update(q => { q.house.floors[0].height = 3000; }, 'h'); s.undo(); s.undo(); ps.flush(); const back = [ps.activeId() === A, s.project.ext.budget.a, ps.getProject(id).ext.budget.a]; s.redo(); ps.flush(); return [...back, ps.activeId() === id, s.project.ext.budget.a, ps.getProject(A).ext.budget.a]; });
  assert.deepEqual(r, [true, 7, 99, true, 99, 7]); step('집 바꾸기 되돌리기');
  // 버전
  const v = await run(p, (s, ps) => { for (let i = 0; i < 20; i++) ps.saveVersion('v' + i); const full = ps.saveVersion('v20').full; ps.saveVersion('v20', { dropOldest: true }); const l = ps.listVersions(); s.setExt('budget', o => { o.a = 5; }); s.update(q => { q.meta.name = '뒤'; }); ps.restoreVersion(s, l[0].at); return [full, l.length, l.at(-1).name, s.project.ext.budget.a, s.project.meta.name, ps.listVersions().length, ps.listVersions().find(x => x.auto).project.ext.budget.a]; });
  assert.deepEqual(v, [true, 20, 'v1', 99, 'B', 21, 5]); step('버전 20개·복원');
  const d = await run(p, (s, ps) => { const id = ps.activeId(); ps.deleteProject(s, id); const x = [s.project.meta.name, ps.listDeleted().length]; ps.restoreProject(id); return [...x, ps.listProjects().length, ps.listDeleted().length]; }); assert.deepEqual(d, ['바꾼집', 1, 2, 0]); step('지우기·살리기');
  // 깨진 저장본
  await p.goto(url.replace('#law', 'css/app.css')); await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('jipjitgi.p.')).forEach(x => localStorage.setItem(x, '{깨짐'))); await p.goto(url); await p.waitForSelector('.v-law'); assert.equal((await run(p, (s, ps) => ps.listBroken().length)), 2); assert.equal((await look(p)).name, '우리 집'); step('깨진 저장본 보관');
  // 용량 초과
  await p.evaluate(() => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('jipjitgi.p.')) throw new DOMException('x', 'QuotaExceededError'); return o.call(this, k, v); }; }); await nameIt(p, '꽉'); await wait(400); let l = await look(p); assert.equal(l.st.state, 'bad'); assert.deepEqual(l.list, ['꽉']); await c.close(); step('용량 초과 알림'); }

{ // 캐시만 오면 쓰지 않는다
  const c = await b.newContext(), p = await device(c, { cached: true }); await nameIt(p, 'X'); await wait(3000); assert.equal(DB.writes.length, 0); await c.close(); step('첫 서버 읽기 전 쓰기 없음'); }
const c1 = await b.newContext(), c2 = await b.newContext(); let A = await device(c1, { delay: 300 });
await wait(2500); assert.equal(DB.writes.length, 0, '예시 집은 안 올림'); for (let i = 0; i < 8; i++) await nameIt(A, '첫집' + i); await synced(A); assert.equal(heads().length, 1); assert.equal(DB.writes.length, 1); await wait(2000); assert.equal(DB.writes.length, 1); step('디바운스 1회 쓰기');
let B = await device(c2); await until(async () => (await look(B)).name === '첫집7', 'B가 받음'); assert.deepEqual((await look(B)).list, ['첫집7']); step('새 기기가 이어받음');
await wait(4200); await nameIt(A, '둘째'); await until(async () => (await look(B)).name === '둘째', 'B 갱신'); assert.equal((await look(B)).list.length, 1); step('깨끗한 기기 갱신');
await B.evaluate(() => { const i = document.createElement('input'); i.id = 'tt'; document.body.append(i); i.focus(); }); await wait(4200); await nameIt(A, '셋째'); await synced(A); await wait(2500); assert.equal((await look(B)).name, '둘째'); await B.evaluate(() => document.getElementById('tt').remove()); await until(async () => (await look(B)).name === '셋째', '입력 끝나고 갱신'); step('입력 중 덮어쓰기 없음');
await wait(4200); await Promise.all([nameIt(A, 'A판'), nameIt(B, 'B판')]); await wait(9000); { const a = await look(A), x = await look(B); console.log(a, x.list); const all = a.list.concat().sort(); assert.deepEqual(all, x.list.concat().sort()); assert.equal(all.length, 2); assert(all.some(n => /A판/.test(n)) && all.some(n => /B판/.test(n))); } step('동시 수정: 둘 다 남음');
{ DB.fail = 'network down'; await nameIt(A, '끊김중'); await until(async () => (await look(A)).st.state === 'warn', '실패 표시'); DB.fail = null; await synced(A); step('쓰기 실패 뒤 재시도'); }
{ DB.max = 60000; await run(A, s => s.setExt('memo', o => { o.t = '가나다🏠'.repeat(30000); })); await until(async () => heads().some(h => h.parts > 1), '조각', 20000); await synced(A); const id = await run(A, (s, ps) => ps.activeId()); await until(async () => run(B, (s, ps, id) => ps.getProject(id)?.ext.memo?.t.length === 150000, id), 'B가 큰 집 받음'); const parts = () => [...DB.docs.values()].filter(d => d.part), n = parts().length; await wait(4200); await nameIt(A, '큰집'); await synced(A); await wait(500); assert.equal(parts().length, n); DB.max = Infinity; step(`큰 문서 조각 ${n}개·옛 조각 청소`); }
{ await wait(5000); const id = await run(A, (s, ps) => ps.activeId()); await run(B, (s, ps, id) => { ps.openProject(s, id); }, id); await wait(5000); await run(A, (s, ps, id) => ps.deleteProject(s, id), id); await until(async () => run(B, (s, ps, id) => ps.activeId() !== id && ps.listDeleted().some(d => d.id === id), id), '삭제 전파', 20000); await run(B, (s, ps, id) => ps.restoreProject(id), id); await until(async () => run(A, (s, ps, id) => ps.listProjects().some(d => d.id === id), id), '되살리기 전파'); step('삭제·되살리기 전파'); }
{ const A2 = await device(c1); await wait(5000); const n0 = (await look(A2)).list.length; await nameIt(A, '탭A'); await until(async () => (await look(A2)).name === '탭A', '탭 갱신'); assert.equal((await look(A2)).list.length, n0); await A2.close(); step('같은 브라우저 두 탭'); }
assert(!DB.overlap);
// 화면
for (const [w, th] of [[1280, 'light'], [390, 'light'], [390, 'dark']]) { await A.setViewportSize({ width: w, height: 844 }); await A.evaluate(t => { document.documentElement.dataset.theme = t; }, th); await run(A, (s, ps) => { if (!ps.listVersions().length) { ps.saveVersion('2층 올리기 전'); ps.saveVersion('건축사 상담 뒤'); } if (!ps.listDeleted().length) { const x = ps.addProject(s.project, '연습'); ps.deleteProject(s, x); } }); await A.click('.proj'); await A.waitForSelector('.pj-main'); await wait(300);
  console.log(w, '넘침', await A.evaluate(() => { const d = document.querySelector('dialog'); return [d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - innerWidth]; })); await A.screenshot({ path: `${OUT}pj-${w}-${th}.png` });
  if (w === 1280) { await A.click('text=새 집'); await wait(300); await A.screenshot({ path: OUT + 'pj-new.png' }); await A.click('text=만들고 열기'); await until(async () => (await look(A)).name === '새 집', '새 집'); await A.click('.proj'); const [dl] = await Promise.all([A.waitForEvent('download', { timeout: 3000 }).catch(() => null), A.click('text=파일로 저장')]); console.log('download', !!dl); await A.setInputFiles('.pj-main input[type=file]', { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(toFile({ ...defaultProject(), meta: { ...defaultProject().meta, name: '파일집' } }, [{ name: 'vv', at: 5, project: defaultProject() }])) }); await until(async () => (await look(A)).name === '파일집', '불러오기'); assert.equal(await run(A, (s, ps) => ps.listVersions().length), 1); step('새 집·불러오기 화면'); } else { await A.keyboard.press('Escape'); } }
console.log('오류', errs); assert.equal(errs.length, 0); await b.close(); srv.close(); console.log('ok');
