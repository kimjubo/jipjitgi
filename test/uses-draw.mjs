// node test/uses-draw.mjs [견본 id ...] : 상가주택·빌라 같은 건물의 도면·IFC·공사 부딪힘. 브라우저(playwright)가 있으면 글자가 도곽(바깥 테두리) 밖으로 나가는지도 잰다
import assert from 'assert'; import { createRequire } from 'module';
import { defaultProject, derive } from '../js/core/model.js'; import { TEMPLATES } from '../js/data/templates.js'; import { isComplex } from '../js/data/uses.js';
import { allSheets, sheetErrors } from '../js/drawings/index.js'; import { bld, signsOf } from '../js/drawings/units.js'; import { elecModel } from '../js/drawings/sys/elec.js';
import { parkingLayout } from '../js/engine/rules.js'; import { buildIFC } from '../js/export/ifc.js'; import { autoClash } from '../js/build/clash.js';
const only = process.argv.slice(2), make = t => { const p = defaultProject(); p.house = structuredClone(t.house); return p; }, strip = s => s.replace(/<[^>]+>/g, '\n'), pages = [];
/* 단독주택에는 새 도면과 새 기록이 안 생긴다 */
{ const p = defaultProject(), d = derive(p), s = allSheets(p, d), f = buildIFC(p, d); assert.deepEqual(sheetErrors(), []); for (const no of ['S-104', 'D-111', 'D-112']) assert(!s.some(q => q.no === no), no); assert(!/IFCZONE|IFCCOLUMN/.test(f.text)); assert(!('zones' in f.stats)); }
const list = TEMPLATES.filter(t => isComplex({ house: t.house }) && (!only.length || only.includes(t.id))); assert(list.length, '견본 없음');
for (const t of list) {
  const p = make(t), d = derive(p), B = bld(p, d), warn = console.warn, bad = []; console.warn = (...a) => bad.push(a.join(' ')); const s = allSheets(p, d), clash = autoClash(p, d), f = buildIFC(p, d); console.warn = warn;
  assert.deepEqual(sheetErrors(), [], t.id); assert.deepEqual(bad, [], t.id); assert(B.on && B.units.length, t.id);
  for (const q of s) assert(!/NaN|undefined|Infinity|\[object/.test(q.svg), `${t.id} ${q.no} 숫자 깨짐`); assert.equal(new Set(s.map(q => q.no)).size, s.length, t.id + ' 도면 번호 겹침');
  // 모든 호수·가게 이름이 그 층 평면도에 있다
  const plan = s.filter(q => /^A-2/.test(q.no) && /평면/.test(q.title)); for (const u of B.units.filter(u => u.kind !== 'common')) assert(plan.some(q => strip(q.svg).includes(u.name)), `${t.id} ${u.name} 표기 없음`);
  if (B.units.length > 1) assert(s.some(q => q.no === 'D-111') && s.some(q => q.no === 'D-112'), t.id + ' 경계벽·층간 바닥 상세'); assert.equal(s.some(q => q.no === 'S-104'), B.posts.length > 0, t.id + ' 필로티 구조도');
  const E = elecModel(p, d), panels = E.floors.flatMap(q => q.panels); assert(panels.length >= B.units.filter(u => u.kind !== 'common').length, t.id + ' 집마다 분전반'); if (B.sum.shops.length) assert(signsOf(p, d).length, t.id + ' 간판');
  assert.equal(parkingLayout(p, d).under.length, B.stalls.length, t.id + ' 땅 화면과 같은 필로티 칸');
  // IFC: 세대마다 묶음, 필로티 기둥 수, 참조하는 줄이 모두 있음
  const n = k => (f.text.match(new RegExp(`=\\s*${k}\\(`, 'g')) || []).length; assert.equal(n('IFCZONE'), B.units.length, t.id + ' IFC 세대'); assert.equal(n('IFCCOLUMN'), B.posts.length, t.id + ' IFC 기둥'); assert(!/[(,]-?(NaN|undefined|Infinity)/.test(f.text), t.id); // 식별 글자 속 우연한 NaN 은 괜찮다
  const ids = new Set([...f.text.matchAll(/^#(\d+)\s*=/gm)].map(m => m[1])); for (const m of f.text.matchAll(/#(\d+)/g)) assert(ids.has(m[1]), `${t.id} #${m[1]}`);
  assert(clash.panel && clash.cabinet, t.id + ' 분전반 점검'); pages.push([t.id, s]); console.log(t.id, `${s.length}장`, B.units.map(u => u.name).join(' '), B.posts.length ? `기둥 ${B.posts.length}` : '');
}
let chromium = null; try { ({ chromium } = createRequire('/')('playwright')); } catch { console.log('브라우저가 없어 글자 넘침은 안 쟀어'); }
if (chromium) {
  const b = await chromium.launch(), g = await b.newPage(), over = []; for (const [id, s] of pages) for (const r of await g.evaluate(list => list.flatMap(([no, svg]) => { document.body.innerHTML = svg; const e = document.querySelector('svg'), v = e.viewBox.baseVal; e.setAttribute('width', v.width * 4); e.setAttribute('height', v.height * 4); const q = e.getBoundingClientRect(); return [...e.querySelectorAll('text')].filter(t => { if (!t.textContent.trim()) return false; const c = t.getBoundingClientRect(); return c.left < q.left + 36 || c.top < q.top + 28 || c.right > q.right - 28 || c.bottom > q.bottom - 28; }).map(t => `${no} ${t.textContent.slice(0, 30)}`); }), s.map(q => [q.no, q.svg]))) over.push(`${id} ${r}`);
  await b.close(); assert.deepEqual(over, []);
}
console.log('건물 종류 도면 검사 통과', list.length);
