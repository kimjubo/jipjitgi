// 현장 사진 저장소. 줄인 JPEG를 이 브라우저의 IndexedDB에만 넣는다(서버로 안 보냄).
// put(file, info) → {id, w, h, size, taken}   get(id) → {id, blob, thumb, …}|null   list() → [{blob 뺀 정보}]
// del(id|ids)   estimate() → {usage, quota, persisted, mode, bytes, count}   thumbUrl(id)/fullUrl(id) → objectURL|null   releaseUrls()
// 실패하면 PhotoError(.code, .message=화면에 그대로 보여줄 말)를 던진다.
const DB = 'jipjitgi.photos', STORE = 'photos', LONG = 1600, THUMB = 360, QUALITY = .82, MAX_IN = 60 * 1024 * 1024;
export class PhotoError extends Error { constructor(code, message, cause) { super(message, { cause }); this.name = 'PhotoError'; this.code = code; } }
const MSG = {
  full: '이 기기에 남은 공간이 없어. 사진 보관에서 백업하고 필요 없는 사진을 지워.', decode: '이 사진은 못 열어. HEIC면 휴대폰 카메라 설정을 "높은 호환성(JPEG)"으로 바꾸거나 캡처해서 올려.',
  type: '사진 파일만 넣을 수 있어.', big: '파일이 60MB를 넘어. 작은 사진으로 골라.', read: '저장된 사진을 못 읽었어. 새로고침하고 다시 시도해.', write: '사진 저장에 실패했어. 다시 시도해.'
};
const fail = (code, e) => new PhotoError(code, MSG[code], e);

const mem = new Map(); let mode = 'idb', opening = null; // IndexedDB가 막히면(시크릿 창, 샌드박스) 메모리로 버틴다: 창을 닫으면 사라짐
function open() {
  return opening ||= new Promise(res => {
    const off = e => { console.warn('사진 저장소 막힘', e); mode = 'memory'; res(null); };
    try {
      const r = indexedDB.open(DB, 1), slow = setTimeout(() => off('응답 없음'), 6000);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' }); };
      r.onerror = () => { clearTimeout(slow); off(r.error); };
      r.onsuccess = () => { clearTimeout(slow); const db = r.result; if (mode === 'memory') { db.close(); return; }
        db.onversionchange = () => { db.close(); opening = null; }; db.onclose = () => { opening = null; }; res(db); };
    } catch (e) { off(e); }
  });
}
async function run(kind, fn) { // 트랜잭션이 끝까지 저장된 뒤에 값을 준다
  const db = await open(); if (!db) return undefined;
  return new Promise((res, rej) => { let r; try { const tx = db.transaction(STORE, kind); r = fn(tx.objectStore(STORE)); tx.oncomplete = () => res(r?.result); tx.onerror = tx.onabort = () => rej(tx.error || r?.error); } catch (e) { opening = null; rej(e); } });
}
const isFull = e => /Quota/i.test(e?.name || '') || /quota|disk/i.test(e?.message || '');

/* ---------- 줄이기 ---------- */
async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* 옛 사파리: img로 다시 */ }
  const url = URL.createObjectURL(file), img = new Image(); img.src = url;
  try { await img.decode(); return img; } catch (e) { throw fail('decode', e); } finally { setTimeout(() => URL.revokeObjectURL(url), 3000); }
}
async function draw(src, w, h, long, q) {
  const k = Math.min(1, long / Math.max(w, h)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, H);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); c.width = c.height = 0; if (!blob) throw fail('decode'); return { blob, w: W, h: H };
}
/** 긴 변 long px 이하 JPEG로 → {blob, w, h, thumb} */
export async function shrink(file, long = LONG, q = QUALITY) {
  if (file.type && !file.type.startsWith('image/')) throw fail('type'); if (file.size > MAX_IN) throw fail('big');
  const src = await decode(file), w = src.width || src.naturalWidth, h = src.height || src.naturalHeight; if (!w || !h) throw fail('decode');
  try { const full = await draw(src, w, h, long, q), t = await draw(src, w, h, THUMB, .72); return { ...full, thumb: t.blob }; } finally { src.close?.(); }
}

/* ---------- 넣고 빼기 ---------- */
let seq = 0; const newId = () => 'ph' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);
const slim = r => { const { blob, thumb, ...m } = r; return m; };
/** info.id를 주면 그 번호로(백업 되살리기), info.raw=true면 다시 줄이지 않고 썸네일만 만든다 */
export async function put(file, info = {}) {
  const { id = newId(), raw = false, taken, ...rest } = info, s = await shrink(file), blob = raw && file.type === 'image/jpeg' ? file : s.blob;
  const rec = { ...rest, id, blob, thumb: s.thumb, w: s.w, h: s.h, size: blob.size + s.thumb.size, taken: taken ?? file.lastModified ?? null, savedAt: Date.now() };
  await open();
  if (mode === 'idb') { try { await run('readwrite', st => st.put(rec)); } catch (e) { throw fail(isFull(e) ? 'full' : 'write', e); } } else mem.set(id, rec);
  drop(id); return slim(rec);
}
export async function get(id) { await open(); if (mode === 'memory') return mem.get(id) || null; try { return await run('readonly', st => st.get(id)) || null; } catch (e) { throw fail('read', e); } }
export async function list() { await open(); if (mode === 'memory') return [...mem.values()].map(slim); try { return (await run('readonly', st => st.getAll())).map(slim); } catch (e) { throw fail('read', e); } }
export async function del(ids) { ids = [ids].flat(); ids.forEach(drop); await open(); if (mode === 'memory') return ids.forEach(i => mem.delete(i)); try { await run('readwrite', st => { ids.forEach(i => st.delete(i)); }); } catch (e) { throw fail('write', e); } }
export async function estimate() {
  const l = await list().catch(() => []), out = { usage: null, quota: null, persisted: false, mode, count: l.length, bytes: l.reduce((s, r) => s + (r.size || 0), 0) };
  try { Object.assign(out, await navigator.storage.estimate()); out.persisted = await navigator.storage.persisted(); } catch { /* 지원 안 함 */ } return out;
}
/** 브라우저에 "마음대로 지우지 마" 요청 → 허락 여부 */
export async function persist() { try { return await navigator.storage.persist(); } catch { return false; } }

/* ---------- 화면용 주소 ---------- */
const urls = new Map(); const drop = id => { for (const k of ['t', 'f']) { const p = urls.get(k + id); urls.delete(k + id); p?.then(u => u && URL.revokeObjectURL(u)); } };
const url = (k, id) => { if (!urls.has(k + id)) urls.set(k + id, get(id).then(r => r ? URL.createObjectURL(k === 't' ? r.thumb : r.blob) : null).catch(() => null)); return urls.get(k + id); };
export const thumbUrl = id => url('t', id), fullUrl = id => url('f', id);
export const releaseUrls = () => { for (const p of urls.values()) p.then(u => u && URL.revokeObjectURL(u)); urls.clear(); };
