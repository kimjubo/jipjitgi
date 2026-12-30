// 저장 담당. localStorage로 바로 시작하고, claude db가 붙으면 뒤에서 맞춘다.
// 기록 1개 = 집 1개. 키 jipjitgi.p.<id> = {v, id, u, base, n, uid, name, deleted, project}
//   u    = 이 기기 내용의 판 번호(저장 시각, 항상 커진다)
//   base = 마지막으로 클라우드와 같았던 판. u !== base 면 올릴 것이 있다. 시계가 틀린 기기가 있어도 되게 크기 대신 "같은가"로 판단한다.
//   past = 문서에 적는 조상 판 목록(최근 40개). 두 기기가 똑같은 순간에 써서 하나가 덮였는지 알아낸다.
//   n    = 클라우드 문서의 쓰기 횟수. 늦게 도착한 옛 소식을 걸러낸다.
// 둘 다 바뀌었으면 화면에 열린 이 기기 것을 그대로 두고, 저쪽 것은 새 집으로 복사해 남긴다. 지운 집은 기기에 남아 되살릴 수 있다.
import { defaultProject, uid as newId } from './model.js';
import { checkProject, clone, sum, usable } from './projectfile.js';
import * as cloudLib from './cloud.js';
const V = 2, OLD = 'jipjitgi.project', P = 'jipjitgi.p.', S = 'jipjitgi.s.', ACTIVE = 'jipjitgi.active', DEVICE = 'jipjitgi.device', BROKEN = 'jipjitgi.broken.';
export const MAX_VERSIONS = 20; const LOCAL_MS = 250, CLOUD_MS = 1500, CLOUD_MAX_MS = 10000, QUIET_MS = 4000, TRASH_MS = 30 * 864e5, PAST = 40;

/* ---------- 이 기기 저장소. 막혔거나 꽉 차면 메모리로 버틴다 ---------- */
const mem = new Map(); let localBad = null; // null | 'full' | 'blocked'
const box = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const ls = {
  get(k) { if (mem.has(k)) return mem.get(k); try { return box()?.getItem(k) ?? null; } catch { return null; } },
  set(k, v) { try { const b = box(); if (!b) throw 0; b.setItem(k, v); mem.delete(k); if (![...mem.keys()].some(x => x.startsWith(P))) localBad = null; return true; } catch (e) { mem.set(k, v); localBad = e && /quota/i.test(e.name + e.message) ? 'full' : 'blocked'; return false; } },
  del(k) { mem.delete(k); try { box()?.removeItem(k); } catch { /* 막힘 */ } },
  keys(pre) { const o = new Set([...mem.keys()]); try { const b = box(); for (let i = 0; b && i < b.length; i++) o.add(b.key(i)); } catch { /* 막힘 */ } return [...o].filter(k => k.startsWith(pre)); }
};
const read = id => { const raw = ls.get(P + id); if (!raw) return null; try { const r = JSON.parse(raw); return r && r.id === id && typeof r.u === 'number' ? r : null; } catch { return null; } };
const write = r => ls.set(P + r.id, JSON.stringify({ v: V, base: 0, n: 0, uid: null, ...r, name: r.project?.meta?.name || r.name }));
const stamp = (...min) => Math.floor(Math.max(Date.now(), ...min.map(m => (m || 0) + 1))) + Math.floor(Math.random() * 1000) / 1000; // 두 기기가 같은 1/1000초에 저장해도 다른 판이 되게 끝자리를 섞는다
const okId = s => typeof s === 'string' && /^[\w-]{1,60}$/.test(s), freshId = () => newId('p') + Math.random().toString(36).slice(2, 5);
const say = (msg, kind) => { if (typeof document !== 'undefined') import('./ui.js').then(m => m.toast(msg, kind)).catch(() => {}); };
const untouched = p => !!p?.meta?.sample && !Object.keys(p.ext || {}).length; // 손 안 댄 예시 집은 클라우드에 올리지 않는다

/* ---------- 지금 열린 집 ---------- */
let cur = { id: null, u: 0 }, next = null, timer = 0, remote = null, touched = 0, opening = null;
const put = (id, project, extra = {}) => { const old = read(id), r = { ...(old || {}), id, deleted: false, project, u: stamp(old?.u, old?.base), ...extra }; delete r.deletedAt; const ok = write(r); return { r, ok }; };
const newest = (skip) => records().filter(r => !r.deleted && r.id !== skip && usable(r.project)).sort((a, b) => b.u - a.u)[0];
const records = () => ls.keys(P).map(k => read(k.slice(P.length))).filter(Boolean);
function setActive(id, u) { cur = { id, u }; ls.set(ACTIVE, id); }
function sampleRecord() { const p = defaultProject(); p.meta.id = freshId(); return put(p.meta.id, p).r; }

/** 옛 저장칸(집 1개)을 새 칸으로 옮긴다. 옮긴 것을 다시 읽어 확인한 뒤에만 옛 칸을 지운다 */
function migrate() {
  const raw = ls.get(OLD); if (!raw) return null; let p; try { p = JSON.parse(raw); } catch { p = null; }
  if (p && !usable(p)) try { p = checkProject(p).project; } catch { p = null; }
  if (!p) { if (ls.set(BROKEN + 'old', raw)) ls.del(OLD); return null; }
  p.meta = { ...p.meta, id: 'p' + sum(raw).replace('-', '') }; const had = read(p.meta.id); if (had) { ls.del(OLD); return had; }
  const { r, ok } = put(p.meta.id, p); if (ok && read(r.id)) ls.del(OLD); return r;
}
export async function load() {
  for (const k of ls.keys(P)) { const id = k.slice(P.length), r = read(id); // 못 읽는 기록은 지우지 않고 따로 둔다
    if (!r) { const raw = ls.get(k); if (raw && ls.set(BROKEN + id, raw)) ls.del(k); }
    else if (r.deleted && r.project && Date.now() - (r.deletedAt || r.u) > TRASH_MS) { write({ ...r, project: null }); dropVersions(id); } }
  const moved = migrate(), want = read(ls.get(ACTIVE)); let r = moved || (want && !want.deleted ? want : null);
  if (r) { const raw = JSON.stringify(r); // 열 때마다 칸을 검사한다. 고친 것이 있으면 원본을 따로 두고 알린다
    try { const { project, fixes } = checkProject(r.project); project.meta.id = r.id; if (fixes.length) { ls.set(BROKEN + r.id, raw); say(`저장된 집에서 깨진 값 ${fixes.length}곳을 고쳤어. 원본은 집 목록에 남겨 뒀어.`, 'bad'); } r = { ...r, project }; }
    catch { ls.set(BROKEN + r.id, raw); ls.del(P + r.id); say('저장된 집을 못 읽어서 다른 집을 열었어. 원본은 집 목록에 남겨 뒀어.', 'bad'); r = null; } }
  r = r || newest() || sampleRecord(); r.project.meta.id = r.id; setActive(r.id, r.u); return clone(r.project);
}

/** store가 고칠 때마다 부른다. p는 store가 들고 있는 그 객체라서 여기서 id를 달 수 있다 */
export function save(p) {
  if (!okId(p.meta.id)) p.meta.id = cur.id || freshId();
  if (cur.id && p.meta.id !== cur.id && opening !== p.meta.id) { // 되돌리기가 집 바꾸기를 넘어간 경우: 기록(ext)이 앞 집 것으로 섞이므로 원래 것을 되찾는다
    flush(); const r = read(p.meta.id); if (r?.project) p.ext = clone(r.project.ext || {}); setActive(p.meta.id, r?.u || 0);
  } else if (cur.id !== p.meta.id) setActive(p.meta.id, read(p.meta.id)?.u || 0);
  next = p; touched = Date.now(); clearTimeout(timer); timer = setTimeout(flush, LOCAL_MS); tell();
}
export function flush() {
  clearTimeout(timer); if (!next) return; const p = next, id = p.meta.id, old = read(id); next = null;
  if (old && !old.deleted && JSON.stringify(old.project) === JSON.stringify(p)) { if (cur.id === id) cur.u = old.u; return tell(); }
  if (old && !old.deleted && cur.id === id && cur.u && old.u !== cur.u) fork(old.project, old.u, '다른 창'); // 같은 브라우저의 다른 창이 먼저 고침
  const was = localBad, { r, ok } = put(id, p); if (cur.id === id) cur.u = r.u;
  if (!ok && localBad !== was) say(localBad === 'full' ? '이 기기 저장 공간이 꽉 찼어. 집 파일을 받아 둬.' : '이 창에서는 저장이 막혔어. 닫기 전에 집 파일을 받아 둬.', 'bad');
  push(id); tell(); changed();
}
/** 다른 곳에서 바뀐 내용을 화면에 넣을 때 부를 함수를 받는다(store.init이 등록). 클라우드 연결도 여기서 시작 */
export function onRemote(cb) { remote = cb; if (!booted) { booted = true; listenPage(); setTimeout(attach, 0); } }
let booted = false;

/* ---------- 충돌 ---------- */
function fork(project, u, where) { // 같은 판이면 어느 기기에서 만들어도 id가 같아서 복사본이 불어나지 않는다
  const from = project.meta.id || cur.id, id = `${from}-${cloudLib.tag(u)}`.slice(-60).replace(/^-+/, ''); if (read(id)) return id;
  const p = clone(project), t = new Date(u); p.meta.id = id; p.meta.name = `${p.meta.name} (${where} ${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')})`; p.meta.sample = false;
  put(id, p, { u, base: 0, n: 0, uid: null }); push(id); say(where === '겹친 수정' ? '두 기기에서 동시에 고쳤어. 덮인 쪽은 따로 남겨 뒀어.' : `${where}에서도 고쳤어. 그쪽 내용은 따로 남겨 뒀어.`); changed(); return id;
}
const waiting = new Set(); // 편집 중이라 미뤄 둔 집
function busy() {
  if (next || pressed || Date.now() - touched < QUIET_MS) return true; if (typeof document === 'undefined') return false;
  const a = document.activeElement; return !!document.querySelector('dialog[open]') || !!a && (a.isContentEditable || /^(TEXTAREA|SELECT)$/.test(a.tagName) || a.tagName === 'INPUT' && !/^(checkbox|radio|button|range|file)$/.test(a.type));
}
function showNow(r) { r.project.meta.id = r.id; setActive(r.id, r.u); remote?.(clone(r.project)); changed(); }
function leaveDeleted() { const r = newest(cur.id) || sampleRecord(); showNow(r); say('다른 곳에서 지운 집이라 닫았어. 집 목록의 지운 집에서 살릴 수 있어.'); }

/* ---------- 클라우드 ---------- */
let cloud = null, link = 'none', heads = new Map(), badTries = new Map(), queue = Promise.resolve(), stopWatch = null, swept = false; // link: none|connecting|ready|error|denied|full|newer
const jobs = new Map(); let running = null, watchWait = 2000;
const device = () => { let d = ls.get(DEVICE); if (!d) ls.set(DEVICE, d = 'd' + Math.random().toString(36).slice(2, 12)); return d; };
async function attach() {
  if (typeof globalThis.window?.claude?.use !== 'function') return; link = 'connecting'; tell();
  try { cloud = await cloudLib.connect(); } catch (e) { console.warn('클라우드 연결 실패', e); cloud = null; }
  if (!cloud) { link = 'none'; tell(); return; } watch();
}
function watch() {
  try { stopWatch?.(); } catch { /* 이미 끊김 */ } let first = true;
  const fail = e => { if (e.code === 'denied') { link = 'denied'; tell(); return; } link = 'error'; tell(); setTimeout(watch, watchWait); watchWait = Math.min(watchWait * 2, 300000); };
  try { stopWatch = cloud.watch((list, parts) => {
    heads = new Map(list.map(h => [h.id, h])); watchWait = 2000; if (link !== 'full' && link !== 'newer') link = 'ready'; if (!swept) { swept = true; cloud.sweep(list, parts); }
    const ids = first ? new Set([...heads.keys(), ...records().map(r => r.id)]) : new Set(heads.keys());
    for (const id of ids) enqueue(() => reconcile(id, heads.get(id) || null)); /* 차례가 왔을 때의 최신 문서를 쓴다 */ if (first) enqueue(adopt); first = false; tell();
  }, fail); } catch (e) { fail(e); }
}
const enqueue = fn => queue = queue.then(fn).catch(e => { if (e.code === 'denied') link = 'denied'; else if (e.code !== 'net') console.warn('동기화', e); tell(); });
const mine = r => !r.uid || r.uid === cloud?.uid; // 같은 브라우저를 다른 계정이 쓰면 남의 집을 올리지 않는다
const needs = r => r && mine(r) && r.u !== r.base && !(r.deleted && !r.base) && !untouched(r.project);

/** 클라우드 문서 h와 이 기기 기록을 맞춘다 */
async function reconcile(id, h) {
  if (!h) { if (needs(read(id))) push(id); return; }
  if (h.v > cloudLib.CLOUD_V) { link = 'newer'; tell(); return; }
  let L = read(id), body = null, broken = false; if (L && !mine(L)) return;
  if (!h.deleted && (!L || h.u !== L.base && h.u !== L.u && h.n >= L.n)) {
    try { body = await cloud.body(h); if (!usable(body)) body = { ...checkProject(body).project, meta: { ...body.meta } }; badTries.delete(id); }
    catch (e) { if (e.code === 'net' || e.code === 'denied') { retry(id, h); throw e; } const k = (badTries.get(id) || 0) + 1; badTries.set(id, k); if (k < 3) { retry(id, h); return; } broken = true; }
  }
  if (cur.id === id) flush(); L = read(id); // 기다리는 동안 바뀌었을 수 있어 다시 읽는다. 여기부터는 끊기지 않는다
  const sync = extra => { write({ ...L, base: h.u, n: h.n, uid: cloud.uid, ...extra }); L = read(id); if (needs(L)) push(id); tell(); };
  if (!L) { if (h.deleted || broken) return; body.meta.id = id; write({ id, u: h.u, base: h.u, n: h.n, uid: cloud.uid, project: body }); changed(); tell(); return; }
  if (h.n < L.n) return;
  if (h.u === L.base || h.u === L.u || broken || h.device === device() && h.u < L.u) return sync();
  const clean = L.u === L.base || untouched(L.project), open = cur.id === id;
  if (clean || L.deleted && !h.deleted) { // 저쪽 것을 받는다
    if (open && busy()) { waiting.add(id); return; }
    if (L.base && !L.deleted && !untouched(L.project) && h.past && h.past.length < PAST && !h.past.includes(L.base) && (h.deleted || JSON.stringify(body) !== JSON.stringify(L.project))) fork(L.project, L.u, '겹친 수정'); // 저쪽 판이 여기 판을 모른 채 덮었다
    if (h.deleted) { sync({ u: h.u, deleted: true, deletedAt: Date.now() }); if (open) leaveDeleted(); }
    else { body.meta.id = id; sync({ u: h.u, deleted: false, project: body }); if (open) showNow(read(id)); }
    changed(); return;
  }
  if (h.deleted) return sync(); // 저쪽은 지웠고 여기는 고쳤다 → 고친 쪽을 살린다
  body.meta.id = id; if (JSON.stringify(body) !== JSON.stringify(L.project)) fork(body, h.u, '다른 기기'); sync();
}
/** 처음 붙었을 때 아직 예시 집 그대로면 클라우드의 가장 최근 집을 연다 */
function adopt() {
  const L = read(cur.id), r = newest(cur.id); if (!L || !r || !untouched(L.project) || !r.base) return; if (busy() || next) { waiting.add('*'); return; }
  const old = cur.id; showNow(r); ls.del(P + old); changed(); say(`저장해 둔 '${r.project.meta.name}'을 열었어`);
}
setInterval(() => { if (!waiting.size || busy()) return; const w = [...waiting]; waiting.clear(); for (const id of w) enqueue(() => id === '*' ? adopt() : id === 'local' ? tabChanged() : reconcile(id, heads.get(id) || null)); }, 1000).unref?.();
const retry = (id, h) => setTimeout(() => enqueue(() => reconcile(id, heads.get(id) || h)), 5000);

function push(id, delay = CLOUD_MS) { // 문서마다 예약 1개. 계속 고치고 있어도 10초에 한 번은 올린다
  if (!cloud || link === 'denied' || link === 'newer') return; const j = jobs.get(id) || { since: Date.now(), tries: 0 }; clearTimeout(j.t);
  j.t = setTimeout(() => enqueue(() => pushNow(id, j)), Math.max(0, delay > CLOUD_MS ? delay : Math.min(delay, j.since + CLOUD_MAX_MS - Date.now()))); jobs.set(id, j); tell();
}
async function pushNow(id, j) {
  if (link === 'connecting' || link === 'denied' || link === 'newer') return; // 서버 내용을 한 번도 못 봤으면 쓰지 않는다(첫 읽기 뒤에 다시 예약된다)
  clearTimeout(j.t); if (jobs.get(id) === j) jobs.delete(id); if (cur.id === id) flush(); let j2 = jobs.get(id); if (j2) { clearTimeout(j2.t); jobs.delete(id); }
  const L = read(id); if (!needs(L)) return tell(); running = id; tell();
  try {
    const h = await cloud.head(id); if (h) heads.set(id, h); if (h && h.u !== L.base) return await reconcile(id, h);
    const n = Math.max(h?.n || 0, L.n || 0) + 1, past = L.base ? [L.base, ...(h?.past || [])].slice(0, PAST) : [], meta = { u: L.u, n, past, device: device(), name: L.name || '', deleted: !!L.deleted };
    const before = heads.get(id); await cloud.write(id, meta, L.deleted ? null : L.project, h); if (heads.get(id) === before) heads.set(id, { id, v: cloudLib.CLOUD_V, ...meta }); // 쓰는 사이 온 소식은 덮지 않는다
    const now = read(id); if (now) { write({ ...now, base: L.u, n, uid: cloud.uid }); if (needs(read(id))) push(id); } link = 'ready';
  } catch (e) {
    if (e.code === 'denied') link = 'denied'; else { link = e.code === 'full' ? 'full' : 'error'; const k = { since: Date.now(), tries: j.tries + 1 }; if (!jobs.has(id)) jobs.set(id, k); push(id, Math.min(5000 * 3 ** j.tries, 300000)); } console.warn('클라우드 저장 실패', e);
  } finally { running = null; tell(); }
}

/* ---------- 창·탭 ---------- */
let pressed = false;
function tabChanged() { // 같은 브라우저의 다른 창이 이 집을 고쳤다
  const r = read(cur.id); if (!r || r.u === cur.u) return; if (busy()) { waiting.add('local'); return; } if (r.deleted) leaveDeleted(); else showNow(r);
}
function listenPage() {
  if (typeof window === 'undefined' || !window.addEventListener) return; const hide = () => { flush(); for (const id of jobs.keys()) push(id, 0); };
  window.addEventListener('storage', e => { if (!e.key || e.key === P + cur.id) tabChanged(); if (!e.key || e.key.startsWith(P) || e.key.startsWith(S)) changed(); });
  window.addEventListener('pagehide', hide); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') hide(); });
  window.addEventListener('pointerdown', () => { pressed = true; }, true); for (const k of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(k, () => { pressed = false; }, true);
  window.addEventListener('online', () => { if (cloud && link === 'error') watch(); });
}

/* ---------- 상태 표시 ---------- */
const lis = new Set(), subs = new Set(); let lastTold = '';
/** {state:'saving'|'local'|'syncing'|'synced'|'warn'|'bad', text, cloud:true|false, at:마지막 저장 시각} */
export function getStatus() {
  if (next) return { state: 'saving', text: '저장 중', cloud: link === 'ready', at: cur.u || null }; // 끌기 중에 자주 불리니 기록을 읽지 않는다
  const r = read(cur.id), at = r?.u || null, dirty = cloud && records().some(needs), here = localBad ? '이 창에만 있음' : '이 기기에 저장됨', s = (state, text) => ({ state, text, cloud: link === 'ready', at });
  if (localBad && (link !== 'ready' || dirty)) return s('bad', localBad === 'full' ? '이 기기 저장 공간이 꽉 찼어. 집 파일을 받아 둬' : '창을 닫으면 사라져. 집 파일을 받아 둬');
  if (r?.uid && cloud && !mine(r)) return s('warn', `${here}. 다른 계정의 집이라 클라우드에는 안 올림`);
  return { none: () => s('local', here), connecting: () => s('local', `${here}. 클라우드 연결 중`), denied: () => s('warn', `${here}. 이 계정은 클라우드 저장 권한이 없어`), full: () => s('warn', `${here}. 클라우드가 꽉 찼어. 안 쓰는 집을 지워`),
    newer: () => s('warn', `${here}. 앱이 새 버전이야. 새로고침해`), error: () => s('warn', `${here}. 클라우드는 다시 시도 중`),
    ready: () => dirty || running ? s('syncing', `${here}. 클라우드에 올리는 중`) : untouched(r?.project) ? s('local', '예시 집. 고치면 저장돼') : s('synced', '클라우드까지 저장됨') }[link]();
}
function tell() { const s = getStatus(), k = JSON.stringify(s); if (k === lastTold) return; lastTold = k; lis.forEach(f => { try { f(s); } catch (e) { console.error(e); } }); }
/** 상태가 바뀔 때마다 cb(status). 등록하자마자 한 번 부른다. 돌려주는 함수로 해제 */
export function onStatus(cb) { lis.add(cb); cb(getStatus()); return () => lis.delete(cb); }
const changed = () => subs.forEach(f => { try { f(); } catch (e) { console.error(e); } });
/** 집 목록이 바뀌면 cb() */
export function onList(cb) { subs.add(cb); return () => subs.delete(cb); }

/* ---------- 여러 집 ---------- */
export const activeId = () => cur.id;
export function listProjects() { flush(); return records().filter(r => !r.deleted && r.project).sort((a, b) => (b.id === cur.id) - (a.id === cur.id) || b.u - a.u).map(r => ({ id: r.id, name: r.project.meta?.name || '이름 없는 집', at: r.u, project: r.project, active: r.id === cur.id, sample: !!r.project.meta?.sample, synced: !!cloud && r.u === r.base })); }
export function listDeleted() { return records().filter(r => r.deleted && r.project).sort((a, b) => b.u - a.u).map(r => ({ id: r.id, name: r.project.meta?.name || '이름 없는 집', at: r.deletedAt || r.u, left: Math.max(0, Math.ceil(((r.deletedAt || r.u) + TRASH_MS - Date.now()) / 864e5)) })); }
export const getProject = id => { if (id === cur.id) flush(); const r = read(id); return r?.project ? clone(r.project) : null; };
/** 열기. store.replace를 써서 되돌리기로 앞 집에 돌아올 수 있다 */
export function openProject(store, id, label = '집 바꾸기') {
  flush(); const r = read(id); if (!r || r.deleted || !usable(r.project)) return false; const old = read(cur.id);
  r.project.meta.id = id; opening = id; try { store.replace(r.project, label); } finally { opening = null; } flush();
  if (old && old.id !== id && untouched(old.project) && !old.base) ls.del(P + old.id); changed(); return true; // 손 안 댄 예시 집은 목록에 쌓지 않는다
}
/** 새 집 기록을 만들고 id를 준다(열지는 않음) */
export function addProject(project, name) { const p = clone(project); p.meta = { ...defaultProject().meta, ...p.meta, id: freshId(), createdAt: Date.now(), sample: false }; if (name) p.meta.name = name; const { ok } = put(p.meta.id, p); push(p.meta.id); changed(); tell(); if (!ok) say('이 기기 저장 공간이 꽉 찼어. 집 파일을 받아 둬.', 'bad'); return p.meta.id; }
export const duplicateProject = id => { const p = getProject(id); return p && addProject(p, `${p.meta.name} 사본`); };
/** 열려 있지 않은 집의 이름 바꾸기. 열린 집은 store.update로 바꾼다 */
export function renameProject(id, name) { const r = read(id); if (!r?.project) return; r.project.meta.name = name; put(id, r.project); push(id); changed(); }
export function deleteProject(store, id) { // 30일 동안 이 기기에 남는다
  flush(); if (id === cur.id) { const r = newest(id) || sampleRecord(); openProject(store, r.id, '집 지우기'); } const r = read(id); if (!r) return;
  write({ ...r, deleted: true, deletedAt: Date.now(), u: stamp(r.u, r.base) }); push(id); changed(); tell();
}
export function restoreProject(id) { const r = read(id); if (!r?.project) return false; put(id, r.project); push(id); changed(); return true; }
export function purgeProject(id) { const r = read(id); if (!r?.deleted) return; dropVersions(id); if (r.base) { write({ ...r, project: null }); push(id); } else ls.del(P + id); changed(); }
/** 못 읽어서 따로 둔 원본들 [{key, raw}] */
export const listBroken = () => ls.keys(BROKEN).map(key => ({ key, raw: ls.get(key) })); export const dropBroken = key => { if (key.startsWith(BROKEN)) ls.del(key); changed(); };

/* ---------- 버전(이 기기에만) ---------- */
const verKey = (id, at) => `${S}${id}.${at}`;
export function listVersions(id = cur.id) { return ls.keys(`${S}${id}.`).map(k => { try { return JSON.parse(ls.get(k)); } catch { return null; } }).filter(v => v?.project).sort((a, b) => b.at - a.at); }
const dropVersions = id => ls.keys(`${S}${id}.`).forEach(k => ls.del(k));
export const deleteVersion = (at, id = cur.id) => { ls.del(verKey(id, at)); changed(); };
/** 꽉 찼으면 {full:true, oldest}. dropOldest:true로 다시 부르면 가장 오래된 것을 지우고 저장. auto=복원 직전 자동 저장(1개만 유지, 20개에 안 셈) */
export function saveVersion(name, { id = cur.id, project, at, auto = false, dropOldest = false } = {}) {
  if (id === cur.id) flush(); const all = listVersions(id), named = all.filter(v => !v.auto), p = project || getProject(id); if (!p) return { ok: false };
  if (!auto && named.length >= MAX_VERSIONS && !dropOldest) return { ok: false, full: true, oldest: named.at(-1) };
  at = at || Date.now(); while (all.some(v => v.at === at)) at++; const k = verKey(id, at);
  if (!ls.set(k, JSON.stringify({ v: V, id, name: String(name).slice(0, 60), at, auto, project: p }))) { ls.del(k); if (![...mem.keys()].some(x => x.startsWith(P))) localBad = null; return { ok: false, noSpace: true }; }
  if (auto) all.filter(v => v.auto).forEach(v => ls.del(verKey(id, v.at))); else named.slice(MAX_VERSIONS - 1).forEach(v => ls.del(verKey(id, v.at))); changed(); return { ok: true, at };
}
/** 복원 전 상태를 자동 버전으로 남기고 되돌린다. 남기지 못하면 force 없이는 멈춘다 */
export function restoreVersion(store, at, force = false) {
  const id = cur.id, v = listVersions(id).find(v => v.at === at); if (!v || !usable(v.project)) return { ok: false }; const s = saveVersion(`'${v.name}' 복원 직전`.slice(0, 60), { auto: true }); if (!s.ok && !force) return s;
  const p = clone(v.project); p.meta.id = id; store.replace(p, '버전 복원'); flush(); return { ok: true };
}
