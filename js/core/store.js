import { defaultProject, derive } from './model.js';
import * as persist from './persist.js';
const subs = new Set(); let project = defaultProject(), derived = null, undo = [], redo = [], last = { label: '', t: 0 };
const clone = o => JSON.parse(JSON.stringify(o));
function merge(base, over) { // 옛 저장본에 빠진 칸 채우기. 기본값은 늘 복제해서 준다(부른 쪽의 상수가 물들지 않게)
  if (over === undefined) return base === undefined ? base : clone(base);
  if (Array.isArray(base)) return Array.isArray(over) ? over : clone(base);
  if (typeof base !== 'object' || base === null) return over;
  if (typeof over !== 'object' || over === null || Array.isArray(over)) return clone(base);
  const out = { ...over }; for (const k in base) out[k] = merge(base[k], over[k]); return out;
}
const snap = (label, full = false) => ({ label, full, data: clone(full ? project : { ...project, ext: {} }) }); // full=집을 통째로 바꿀 때만 화면 기록(ext)까지 담는다
function step(from, to) { const s = from.pop(); if (!s) return null; to.push(snap(s.label, s.full)); const ext = project.ext; project = s.data; if (!s.full) project.ext = ext; last.t = 0; persist.save(project); return s.label; }
const emit = why => { derived = null; [...subs].forEach(f => { try { f(project, why); } catch (e) { console.error(e); } }); };
export const store = {
  get project() { return project; },
  get derived() { return derived || (derived = derive(project)); },
  /** store.update(p => { p.house... = }, '라벨', {undo:true, merge:false}) — p를 직접 고친다. merge:true면 같은 라벨 연속 수정(드래그)을 undo 한 칸으로 */
  update(fn, label = '수정', { undo: u = true, merge: m = false } = {}) {
    const next = clone(project); fn(next); // 고치다 오류가 나면 되돌리기 목록도 건드리지 않는다
    if (u) { if (!(m && last.label === label && Date.now() - last.t < 1500 && undo.length)) { undo.push(snap(label)); if (undo.length > 80) undo.shift(); } redo = []; last = { label, t: Date.now() }; next.meta.sample = false; }
    project = next; persist.save(project); emit(label);
  },
  /** 화면별 저장칸. ext('budget') 읽기 / setExt('budget', obj=>{...}) 쓰기(undo 제외) */
  ext(key, init = {}) { return project.ext[key] ? merge(init, project.ext[key]) : clone(init); },
  setExt(key, fn, init = {}) { store.update(p => { const o = p.ext[key] = merge(init, p.ext[key]); fn(o); }, 'ext:' + key, { undo: false }); },
  undo() { const l = step(undo, redo); if (l !== null) emit('undo'); return l; },
  redo() { const l = step(redo, undo); if (l !== null) emit('redo'); return l; },
  get canUndo() { return undo.length > 0; }, get canRedo() { return redo.length > 0; },
  replace(p, label = '불러오기') { undo.push(snap(label, true)); if (undo.length > 80) undo.shift(); redo = []; last.t = 0; project = merge(defaultProject(), clone(p)); persist.save(project); emit(label); },
  subscribe(f) { subs.add(f); return () => subs.delete(f); },
  async init() { try { const p = await persist.load(); if (p && p.house) project = merge(defaultProject(), p); } catch (e) { console.error(e); }
    persist.onRemote?.(p => { project = merge(defaultProject(), p); emit('remote'); }); emit('init'); }
};
