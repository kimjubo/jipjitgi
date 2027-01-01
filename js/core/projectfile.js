// 프로젝트 파일(JSON) 만들기·읽기·검사. DOM 없음(node 테스트 가능).
// toFile(project, versions?) → 문자열   readFile(text) → {project, versions, fixes:[고친 내용], sumOk}   실패하면 FileError(.message=화면에 그대로 보여줄 말)
// checkProject(raw) → {project, fixes}   usable(project) → 화면이 계산할 수 있는 상태인지
import { USES } from '../data/uses.js';
import { defaultProject, derive, polyArea, ROOM_TYPES, SYSTEMS } from './model.js';
export const FILE_V = 2, MODEL_V = 1, MAX_BYTES = 20 * 1024 * 1024;
export class FileError extends Error { constructor(message) { super(message); this.name = 'FileError'; } }
const isObj = o => typeof o === 'object' && o !== null && !Array.isArray(o), num = n => typeof n === 'number' && Number.isFinite(n);
export const clone = o => JSON.parse(JSON.stringify(o));
/** 손상 확인용 짧은 지문(FNV-1a 32비트 두 벌). 보안용이 아니다 */
export function sum(s) { let a = 0x811c9dc5, b = 0x1234567; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822519) + i | 0; } return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36); }
export const usable = p => { try { if (!isObj(p) || !Array.isArray(p.house?.floors) || !p.house.floors.length) return false; const base = defaultProject(), d = derive(fill(base, clone(p))); return num(d.areas.gross) && num(d.areas.site); } catch { return false; } };
const fill = (base, over) => { if (!isObj(base)) return over === undefined ? base : over; if (!isObj(over)) return base; const out = { ...over }; for (const k in base) out[k] = fill(base[k], over[k]); return out; };

const ROOFS = ['박공', '외쪽', '모임', '평지붕'], KINDS = ['door', 'window', 'open'], ENUMS = { 'house.use': Object.keys(USES), 'house.system': Object.keys(SYSTEMS), 'house.roof.type': ROOFS, 'house.roof.ridge': ['x', 'y'], 'house.roof.low': ['N', 'S', 'E', 'W'] };
const LABEL = { meta: '이름·주소', site: '땅', house: '집' };
/** 기본 모델과 같은 모양인지 칸마다 확인하고, 틀린 칸만 기본값으로 바꾼다 */
function conform(base, over, path, fixes) {
  if (over === undefined) return base;
  const bad = () => { fixes.push(`${LABEL[path.split('.')[0]] || path}의 '${path.split('.').at(-1)}' 값이 이상해서 기본값으로 바꿈`); return base; };
  if (Array.isArray(base)) return Array.isArray(over) ? over : bad();
  if (isObj(base)) { if (!isObj(over)) return bad(); const out = { ...over }; for (const k in base) out[k] = conform(base[k], over[k], path ? path + '.' + k : k, fixes); return out; }
  if (typeof base === 'number') return num(over) && Math.abs(over) < 1e14 ? over : bad();
  if (typeof over !== typeof base) return bad();
  if (/Color$/.test(path) && !/^#[0-9a-f]{3,8}$/i.test(over)) return bad();
  if (ENUMS[path] && !ENUMS[path].includes(over)) return bad();
  return typeof over === 'string' ? over.slice(0, 2000) : over;
}
const between = (n, a, b) => num(n) && n >= a && n <= b, okId = s => typeof s === 'string' && /^[\w-]{1,60}$/.test(s), str = (s, d) => typeof s === 'string' ? s.slice(0, 80) : d;
export function checkProject(raw) {
  if (!isObj(raw) || !isObj(raw.house) || !Array.isArray(raw.house.floors)) throw new FileError('집짓기 파일이 아니야. 이 앱에서 받은 .json 파일을 골라.');
  if (num(raw.v) && raw.v > MODEL_V) throw new FileError('더 새 버전에서 만든 파일이야. 앱을 새로고침하고 다시 불러와.');
  const base = defaultProject(), fixes = [], p = conform({ ...base, ext: {} }, clone(raw), '', fixes); p.v = MODEL_V;
  if (!p.meta.name.trim()) p.meta.name = '이름 없는 집'; p.meta.name = p.meta.name.slice(0, 60);
  // 땅
  const poly = p.site.poly.filter(v => Array.isArray(v) && between(v[0], -1e6, 1e6) && between(v[1], -1e6, 1e6)).map(v => [v[0], v[1]]);
  if (poly.length < 3 || poly.length !== p.site.poly.length || polyArea(poly) < 1e6) { fixes.push('땅 모양 좌표가 깨져서 기본 땅으로 바꿈'); p.site.poly = base.site.poly; p.site.roads = base.site.roads; } else p.site.poly = poly;
  p.site.roads = p.site.roads.filter(r => isObj(r) && Number.isInteger(r.edge) && r.edge >= 0 && r.edge < p.site.poly.length && between(r.width, 0, 1e5));
  // 층·방·창문
  const ids = new Set(); let n = 0, lostR = 0, lostO = 0; const id = v => { let k = okId(v) ? v : 'x' + n++; while (ids.has(k)) k = 'x' + n++; ids.add(k); return k; };
  const src = p.house.floors.filter(isObj).slice(0, 5); if (!src.length) throw new FileError('파일 안에 층이 하나도 없어. 다른 파일을 골라.');
  if (src.length < p.house.floors.length) fixes.push('층은 5개까지만 불러옴');
  p.house.floors = src.map((f, i) => {
    const rooms = (Array.isArray(f.rooms) ? f.rooms : []).filter(r => { const ok = isObj(r) && between(r.x, -2e5, 2e5) && between(r.y, -2e5, 2e5) && between(r.w, 1, 1e5) && between(r.h, 1, 1e5); if (!ok) lostR++; return ok; }).filter((r, k) => k < 400 || (lostR++, false))
      .map(r => { const type = Object.hasOwn(ROOM_TYPES, r.type) ? r.type : 'etc'; return { ...r, id: id(r.id), type, name: str(r.name, ROOM_TYPES[type].label) }; });
    const openings = (Array.isArray(f.openings) ? f.openings : []).filter(o => { const ok = isObj(o) && KINDS.includes(o.kind) && 'hv'.includes(o.dir || '?') && between(o.x, -2e5, 2e5) && between(o.y, -2e5, 2e5) && between(o.w, 1, 2e4) && between(o.h, 1, 2e4); if (!ok) lostO++; return ok; }).filter((o, k) => k < 1200 || (lostO++, false))
      .map(o => ({ ...o, id: id(o.id), style: str(o.style, o.kind === 'window' ? '미서기창' : o.kind === 'door' ? '여닫이문' : '오픈'), sill: between(o.sill, 0, 1e4) ? o.sill : 0, flip: num(o.flip) ? o.flip : 0 }));
    return { ...f, id: id(f.id || 'f' + (i + 1)), name: str(f.name, `${i + 1}층`), height: between(f.height, 1500, 10000) ? f.height : 2900, ceiling: between(f.ceiling, 1000, 10000) ? f.ceiling : 2400, rooms, openings };
  });
  if (lostR) fixes.push(`크기가 깨진 방 ${lostR}개는 뺌`); if (lostO) fixes.push(`크기가 깨진 문·창 ${lostO}개는 뺌`);
  for (const k of Object.keys(p.ext)) if (typeof p.ext[k] !== 'object' || p.ext[k] === null) { delete p.ext[k]; fixes.push(`'${k}' 기록을 못 읽어서 뺌`); }
  if (!usable(p)) throw new FileError('파일 안의 집 모양을 계산할 수 없어. 다른 파일을 골라.');
  return { project: p, fixes };
}
export function toFile(project, versions = []) {
  const p = clone(project); delete p.meta.id; const body = { project: p, versions: versions.map(v => { const q = clone(v.project); delete q.meta?.id; return { name: v.name, at: v.at, project: q }; }) };
  return JSON.stringify({ format: 'jipjitgi', v: FILE_V, exportedAt: new Date().toISOString(), sum: sum(JSON.stringify(body)), ...body }, null, 1);
}
export function readFile(text) {
  if (text.length > MAX_BYTES) throw new FileError('파일이 20MB를 넘어. 이 앱에서 받은 파일이 맞는지 확인해.');
  let j; try { j = JSON.parse(text.replace(/^\ufeff/, ''), (k, v) => k === '__proto__' ? undefined : v); } catch { throw new FileError('파일이 깨졌거나 끝까지 안 받아졌어. 원본을 다시 받아.'); }
  if (!isObj(j)) throw new FileError('집짓기 파일이 아니야. 이 앱에서 받은 .json 파일을 골라.');
  const wrapped = j.format === 'jipjitgi'; if (wrapped && j.v > FILE_V) throw new FileError('더 새 버전에서 만든 파일이야. 앱을 새로고침하고 다시 불러와.');
  const list = Array.isArray(j.versions) ? j.versions : [], sumOk = !wrapped || j.sum === sum(JSON.stringify({ project: j.project, versions: list })), { project, fixes } = checkProject(wrapped ? j.project : j), versions = []; delete project.meta.id;
  for (const v of list.slice(0, 20)) try { const q = checkProject(v.project).project; versions.push({ name: str(v.name, '이름 없음'), at: num(v.at) ? v.at : Date.now(), project: q }); } catch { fixes.push(`버전 '${str(v?.name, '이름 없음')}'은 못 읽어서 뺌`); }
  return { project, versions, fixes, sumOk };
}
