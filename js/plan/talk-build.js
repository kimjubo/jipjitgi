// 말로 고치기 중 집이 여럿이거나 가게가 있는 건물에서만 쓰는 몫: '201호' 읽기, 층 똑같이 하기, 가게 나누기, 층 빼기. 순수 함수(DOM 없음).
import { derive, MAX_FLOORS } from '../core/model.js';
import { unitsOf, unitSummary } from '../core/units.js';
import { USES, useId } from '../data/uses.js';
import { josa } from './advice.js';
import { addLift, removeLift } from './lift.js';
import { clone } from './geom.js';
import { layoutKey, matchFloor, dropFloor, splitShop, joinShops, useGap } from './repeat.js';
const NUM = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5 }, num = s => NUM[s] || +s, TR = '가게|상가|점포|매장|카페|사무실';
export const homesOf = units => units.filter(u => u.kind !== 'common');
/** 이름 → 집·가게. '201호', '가게 1', '주인집'(제일 큰 집) */
export const unitBy = (units, name) => name === '주인집' ? units.filter(u => u.kind === 'home').sort((a, b) => b.area - a.area)[0] : units.find(u => u.name.replace(/\s/g, '') === String(name).replace(/\s/g, ''));
/** 집 묶음이 그대로인지 보는 열쇠 */
export const shapeKey = units => homesOf(units).map(u => u.name).join();
/** 글을 집 단위로 자른다 → [{unit:이름|'', text}] */
export function byUnit(text) {
  const re = /(\d{3})\s*호(?:실|집)?|(?:가게|상가|점포)\s*(\d)(?!\s*(?:개|칸|층|곳|m|미터|평))\s*(?:호|번)?|주인\s*집/g, t = String(text || ''), out = []; let m, last = 0, unit = '', wait = [];
  const put = s => { const body = s.replace(/^\s*(?:의|에서|에도|에|은|는|이랑|하고|이|가|을|를|도|랑|와|과|,)\s*/, ''); if (body.trim()) { for (const u of wait.length ? wait : [unit]) out.push({ unit: u, text: body }); wait = []; } };
  while ((m = re.exec(t))) { if (m.index > last) { if (unit || t.slice(0, m.index).trim()) put(t.slice(last, m.index)); } unit = m[1] ? m[1] + '호' : m[2] ? '가게 ' + m[2] : '주인집'; wait.push(unit); last = re.lastIndex; }
  put(t.slice(last)); if (!out.length && wait.length) out.push({ unit: wait.at(-1), text: '' }); return out;
}
const fail = why => ({ why });
/** 고친 층들을 얹어 온전한지 본다 */
function tryFloors(A, floors, done, { focus, free } = {}) {
  const p = clone(A.p); p.house.floors = floors; const d = derive(p), bad = d.warnings.filter(w => !/대지/.test(w.msg)), had = A.d.warnings.filter(w => !/대지/.test(w.msg)); if (bad.length > had.length) return fail(`그러면 ${(bad.find(w => !had.some(q => q.msg === w.msg)) || bad[0]).msg}`);
  if (!free && shapeKey(unitsOf(d)) !== shapeKey(unitsOf(A.d))) return fail('그러면 집 사이 경계가 무너져'); return { p, done, focus: focus || null, notes: [], whole: !focus };
}
/** 건물에서만 통하는 말이면 결과를, 아니면 null */
export function buildTalk(A, text) {
  const s = String(text).replace(/[\s.,!~"']/g, ''), F = A.p.house.floors, units = unitsOf(A.d), sys = A.p.house.system; let m;
  if (!/(?:지|말)(?:마|아|고|지)/.test(s) && (m = /^(?:(\d|[일이삼사오])층|(위층|윗층|나머지층|다른층|모든층|전층|층))(?:들)?(?:을|를|은|는|도|이|가)?(?:모두|전부|다)?(\d|[일이삼사오])층(?:과|와|이랑|하고|처럼|랑|으로|으로다)?(?:완전히)?(?:똑?같[이은게]|맞춰|복사|처럼|대로|그대로)?/.exec(s)) && /같[이은게]|처럼|대로|맞춰|복사/.test(s)) {
    const b = num(m[3]) - 1, list = m[1] ? [num(m[1]) - 1] : F.map((_, i) => i).filter(i => i > 0 && i !== b); return same(A, list, b);
  }
  if ((m = /^(\d|[일이삼사오])층(?:처럼|과같이|하고같이|대로|그대로|을)(\d|[일이삼사오])층(?:도|을|은|에)?(?:똑같이|그대로|복사|해|만들|맞춰)/.exec(s))) return same(A, [num(m[2]) - 1], num(m[1]) - 1);
  if (/^(?:(?:한|두|\d)?층(?:을|하나|한개|한층|만)?(?:더|추가로)?|위로(?:한|두)?층(?:더)?|똑같은층(?:을|하나)?(?:더)?)(?:더|하나더|위로)?(?:올려|올리|쌓|추가|늘려|늘리|더해|얹|만들|넣)/.test(s)) return F.length >= MAX_FLOORS ? fail(`이 앱은 ${MAX_FLOORS}층까지야`) : { action: 'upstairs', target: Math.min(MAX_FLOORS, F.length + (/^두|^위로두/.test(s) ? 2 : /^(\d)층/.test(s) ? Math.max(1, +s[0] > F.length ? +s[0] - F.length : 1) : 1)) };
  const shops = units.filter(u => u.kind === 'shop'), shopWord = new RegExp(`(?:${TR})`).test(s), wide = /넓|키[워우]|크게|줄[여이]|좁/.test(s);
  if (shopWord && !wide && !/벽지|간판|(?:창|문)(?:을|를|하나)/.test(s)) {
    if (new RegExp(`(?:${TR})\\d?(?:을|를|은|하나|한칸|두칸|둘|\\d개|\\d칸|칸)*(?:을|를|로|더|하나더|추가로|반으로|둘로)*(?:더|추가|늘려|넣|만들|나[눠누]|쪼개|생기|필요)`).test(s)) { if (!shops.length) return fail('지금 건물에는 가게가 없어. 상가주택이나 상가 딸린 빌라로 다시 만들어'); const f = /(\d|[일이삼사오])층/.exec(s), want = /두|둘(?!로)|2(?:개|칸)/.test(s) ? 2 : 1; let fl = F, notes = [], at = null;
      for (let i = 0; i < want; i++) { const r = splitShop(fl, sys, f ? num(f[1]) - 1 : undefined); if (!r) break; fl = r.floors; notes.push(r.note); at = [r.floor, r.room]; } if (!at) return fail(f && !shops.some(u => u.floors.includes(num(f[1]) - 1)) ? `${f[1]}층에는 나눌 가게가 없어. 있는 가게 칸을 나누는 것만 돼` : '가게 칸이 작아서 더 못 나눠. 나눈 칸이 한쪽 2.7m는 돼야 해'); const o = tryFloors(A, fl, notes, { focus: at, free: true }); if (o.p) { const n = unitSummary(unitsOf(derive(o.p))).shops.length; if (n <= shops.length) return fail('나눠도 가게가 따로 안 갈라져'); o.done.push(`가게가 ${shops.length}칸에서 ${n}칸이 됐어`); } return o; }
    if (/합[쳐치]|하나로|터(?:줘|$|서)|없애|줄/.test(s) && shops.length) { const r = joinShops(F, sys, units); return r ? tryFloors(A, r.floors, [r.note], { free: true }) : fail(shops.length < 2 ? '가게가 하나뿐이라 못 합쳐. 가게를 없애는 건 아직 말로 못 해' : '맞닿은 가게가 없어서 못 합쳐'); }
  }
  if (/엘리베이터|승강기/.test(s) && /넣|달|설치|추가|놓|만들|빼|없애/.test(s)) { const out = /빼|없애/.test(s), r = out ? removeLift(A.p) : addLift(A.p); return r.ok ? tryFloors(A, r.floors, [r.why.replace(/\.$/, '')], { free: true }) : fail(r.why.replace(/\.$/, '')); }
  if (/(?:^|[^가-힣])?(?:집|세대|가구|호실|원룸|투룸)(?:을|를|이|수)?(?:하나|한채|두채|한개|\d채|\d개|\d세대)?(?:더|늘려|추가)/.test(s) && !/\d층집|집을?\d+평/.test(s)) return fail("집만 따로 끼워 넣지는 못해. 층을 올리거나 '3층을 2층과 똑같이'라고 말해");
  if (/필로티/.test(s)) return fail('필로티는 말로 못 바꿔. 1층 방을 지워서 비우거나 필로티 견본으로 시작해');
  if ((m = /(상가딸린빌라|상가주택|점포주택|다가구(?:주택)?|다세대(?:주택)?|빌라|단독주택|땅콩집|상가건물|상가사무실)(?:으로|로)(?:바꿔|바꾸|변경|해|만들)/.exec(s))) { const u = /딸린/.test(m[1]) ? 'shopvilla' : /상가주택|점포/.test(m[1]) ? 'shophouse' : /다가구/.test(m[1]) ? 'multi' : /다세대|빌라/.test(m[1]) ? 'villa' : /단독/.test(m[1]) ? 'house' : /땅콩/.test(m[1]) ? 'duplex' : 'shop'; if (u === useId(A.p)) return fail(`이미 ${josa(USES[u].name, '이야', '야')}`); const why = useGap(units, u); if (why) return fail(why); const p = clone(A.p); p.house.use = u; return { p, done: [`종류를 ${josa(USES[u].name.replace(/\(.*\)/, ''), '으로', '로')} 바꿨어. 법 기준도 같이 바뀌어`], whole: true }; }
  return null;
}
function same(A, list, b) {
  const F = A.p.house.floors, no = [...list, b].find(i => !F[i]); if (no !== undefined) return fail(`${no + 1}층이 없어`); if (b === 0 || list.includes(0)) return fail('1층은 현관이나 가게가 있어서 위층과 똑같이 못 해'); const L = list.filter(i => i !== b && layoutKey(F[i]) !== layoutKey(F[b])); if (!L.length) return fail('이미 방 배치가 똑같아');
  let fl = F; for (const i of L) fl = matchFloor(fl, i, b); const o = tryFloors(A, fl, [`${L.map(i => F[i].name).join(', ')}을 ${F[b].name}과 똑같이 만들었어`], { free: true }); if (!o.p) return o; const n0 = unitSummary(unitsOf(A.d)).homes.length, n1 = unitSummary(unitsOf(derive(o.p))).homes.length; if (n0 !== n1) o.done.push(`집이 ${n0}채에서 ${n1}채가 됐어`); return o;
}
/** 가운데 층도 뺄 수 있다. 공용 계단 자리가 층마다 같기 때문 */
export function dropAt(A, c) {
  const F = A.p.house.floors, i = c.floor === 'up' ? F.length - 1 : c.floor === 'down' ? 0 : c.floor; if (!F[i]) return fail(`${i + 1}층이 없어`); if (i === 0) return fail('1층은 못 없애'); if (F.length < 3) return fail('위층이 하나뿐이라 못 없애');
  const o = tryFloors(A, dropFloor(F, i), [`${F[i].name}을 없앴어${i < F.length - 1 ? '. 위층이 한 층씩 내려왔어' : ''}`], { free: true }); if (o.p) { const why = useGap(unitsOf(derive(o.p)), useId(A.p)); if (why) return fail(`그러면 ${why}`); } return o;
}
/** 한 집을 고쳐서 옆집이 바뀌었거나 다른 층과 달라졌으면 알린다 → [글] */
export function sideNotes(A, B) {
  const u0 = unitsOf(A.d), u1 = unitsOf(B.d), ch = homesOf(u0).map(u => [u, unitBy(u1, u.name)]).filter(([a, b]) => b && Math.abs(a.area - b.area) > .05), out = []; if (ch.length > 1) out.push(ch.map(([a, b]) => `${a.name} ${(Math.round(a.area * 10) / 10).toLocaleString('ko-KR')}㎡에서 ${(Math.round(b.area * 10) / 10).toLocaleString('ko-KR')}㎡`).join(', '));
  const F = A.p.house.floors, G = B.p.house.floors; if (F.length === G.length) { const hit = F.findIndex((f, i) => i > 0 && layoutKey(f) !== layoutKey(G[i])), tw = hit > 0 ? F.findIndex((f, i) => i > 0 && i !== hit && layoutKey(f) === layoutKey(F[hit]) && layoutKey(G[i]) === layoutKey(f)) : -1; if (tw > 0) out.push(`${G[hit].name}만 바뀌어서 다른 층과 벽이 어긋나. 똑같이 하려면 '${G[tw].name}을 ${G[hit].name}과 똑같이'라고 말해`); }
  return out;
}
