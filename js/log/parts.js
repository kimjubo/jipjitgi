// 일지 화면들이 같이 쓰는 부품: 사진 줄, 사진 크게 보기, 입력 자동 저장
import { h, icon, btn, field, modal, toast, confirmBox, fmt } from '../core/ui.js';
import { saveFile } from '../core/files.js';
import * as photos from '../core/photos.js';
import { hiddenShots } from './data.js';
import { dayLabel } from './calc.js';
/** replaceChildren과 같지만 false·null·배열을 알아서 거른다 */
export const fill = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(k => k != null && k !== false));
export const mb = b => b >= 1e9 ? fmt.n(b / 1e9, 1) + 'GB' : fmt.n(Math.max(b / 1e6, b ? .1 : 0), 1) + 'MB';
export const refs = (items, ok) => h('details.src', h('summary', '근거 보기'), h('ul', items.map(([t, s, u, v]) => h('li', h('span', t + ' '), h('small', u ? h('a', { href: encodeURI(decodeURI(u)), target: '_blank', rel: 'noopener' }, s) : s, v ? `. ${ok} 확인` : '. 확인 필요')))));
export const datalist = (id, items) => h('datalist', { id }, [...new Set(items)].map(v => h('option', { value: v })));
export const chip = (label, on, click) => h('button.chip', { type: 'button', 'aria-pressed': String(!!on), onclick: click }, label);

/** 이 기기 브라우저에만 있다는 한 줄. 사진이 나오는 곳마다 */
export const localNote = L => h('p.local', '사진은 이 기기의 이 브라우저에만 있어. ', h('button.lnk', { type: 'button', onclick: () => L.tab('store') }, '백업하기'));

const metas = (L, f) => Object.entries(L.log.photos).filter(([, m]) => f(m)).map(([id, m]) => ({ id, ...m })).sort((a, b) => (a.at || 0) - (b.at || 0));
/** 조건에 맞는 사진 줄 + 추가 버튼. info=새 사진에 붙일 정보 {date, hid, issue} */
export function photoStrip(L, filter, info, { label = '사진 추가', after, small } = {}) {
  const box = h('div.strip' + (small ? '.small' : ''));
  const draw = () => { const list = metas(L, filter); box.replaceChildren(...list.map(m => thumb(L, m.id, () => openPhoto(L, m.id, list.map(x => x.id), redraw))), adder(L, info, label, redraw)); }, redraw = () => { draw(); after?.(); };
  draw(); return box;
}
export function thumb(L, id, click) {
  const m = L.log.photos[id] || {}, hid = m.hid && hiddenShots(L.system).find(x => x.id === m.hid)?.name, name = m.cap || hid || (m.date ? dayLabel(m.date) + ' 사진' : '사진');
  const b = h('button.ph', { type: 'button', onclick: click, 'aria-label': name + ' 크게 보기' }, h('span.wait'));
  photos.thumbUrl(id).then(u => b.firstChild.replaceWith(u ? h('img', { src: u, alt: name, decoding: 'async' }) : h('span.gone', '이 기기에 없는 사진'))); if (m.cap || hid) b.append(h('span.cap', name)); return b;
}
export function adder(L, info, label, done) {
  const input = h('input', { type: 'file', accept: 'image/*', multiple: true, class: 'sr', 'aria-label': label, onchange: () => add([...input.files]) }), text = h('span', label), el = h('label.add', input, icon('plus', 22), text); let busy = false;
  async function add(files) {
    if (!files.length || busy) return; busy = true; el.classList.add('busy'); const n = await addPhotos(L, files, info, i => { text.textContent = `${i}/${files.length} 줄이는 중`; }); busy = false; input.value = ''; el.classList.remove('busy'); text.textContent = label; if (n) done?.();
  }
  el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); }); el.addEventListener('dragleave', () => el.classList.remove('over')); el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('over'); add([...e.dataTransfer.files]); }); return el;
}
export async function addPhotos(L, files, info, step) {
  const ok = [], bad = [];
  for (const [i, f] of files.entries()) { step?.(i + 1); try { ok.push(await photos.put(f, { project: L.store.project.meta.name })); } catch (e) { bad.push(e); if (e.code === 'full') break; } }
  if (ok.length) L.set(o => ok.forEach((r, i) => { o.photos[r.id] = { ...info, cap: '', w: r.w, h: r.h, size: r.size, taken: r.taken, at: Date.now() + i }; }));
  if (bad.length) toast(`${bad.length}장 실패. ${bad[0].message}`, 'bad'); else toast(`${ok.length}장 넣었어`);
  if (ok.length && !L.asked) { L.asked = true; photos.persist(); } return ok.length;
}
export async function removePhotos(L, ids) { try { await photos.del(ids); } catch (e) { toast(e.message, 'bad'); return false; } L.set(o => ids.forEach(i => { delete o.photos[i]; })); return true; }

export async function openPhoto(L, id, ids = [id], done) {
  const m = L.log.photos[id]; if (!m) return; const at = ids.indexOf(id), url = await photos.fullUrl(id);
  const cap = field('설명', { value: m.cap || '', maxLength: 120, placeholder: '예: 안방 북쪽 벽, 콘센트 높이 300mm' }), date = field('날짜', { type: 'date', value: m.date || '' }), hid = field('덮기 전 25장 중', { value: m.hid || '', options: [['', '해당 없음'], ...hiddenShots(L.system).map(x => [x.id, x.name])] });
  const save = () => L.set(o => { const p = o.photos[id]; if (p) { p.cap = cap.value().trim(); if (date.value()) p.date = date.value(); p.hid = hid.value() || null; } });
  const v = await modal({ title: dayLabel(m.date), wide: true, body: h('div.v-log.shotdlg', url ? h('img', { src: url, alt: m.cap || '현장 사진' }) : h('p.gone', '사진 파일이 이 기기에 없어. 찍은 기기에서 열거나, 사진 보관에서 백업 파일을 되살려.'),
    h('div.form', cap, date, hid), h('p.mute', [m.taken && `파일 날짜 ${fmt.date(m.taken)}`, m.w && `${m.w}×${m.h}`, m.size && mb(m.size)].filter(Boolean).join(' · '))),
    actions: [{ label: '지우기', value: 'del', kind: 'danger' }, ...(url ? [{ label: '사진 저장', value: 'save' }] : []), ...(at > 0 ? [{ label: '이전', value: 'prev' }] : []), ...(at < ids.length - 1 ? [{ label: '다음', value: 'next' }] : []), { label: '완료', value: 'ok', kind: 'primary' }] });
  if (v === 'del') { if (await confirmBox('사진 지우기', '되돌릴 수 없어. 벽을 덮었다면 다시 못 찍어.', '지우기') && await removePhotos(L, [id])) done?.(); return; }
  save(); if (v === 'save') { const r = await photos.get(id).catch(() => null); if (r) saveFile(`${m.date}-${(cap.value() || '현장사진').replace(/[\\/:*?"<>|]/g, '')}.jpg`, r.blob, 'image/jpeg'); }
  if (v === 'prev' || v === 'next') return openPhoto(L, ids[at + (v === 'next' ? 1 : -1)], ids, done); done?.();
}

/** 타이핑이 멈추면 저장. flush()로 남은 것 바로 저장 */
export function autosave(onSaved) {
  const wait = new Map(); let t; const flush = () => { clearTimeout(t); const jobs = [...wait.values()]; wait.clear(); jobs.forEach(f => f()); if (jobs.length) onSaved?.(); };
  return { flush, live(el, fn) { const c = el.input || el; c.addEventListener('input', () => { wait.set(c, () => fn(c.value)); clearTimeout(t); t = setTimeout(flush, 700); }); c.addEventListener('change', () => { wait.set(c, () => fn(c.value)); flush(); }); return el; } };
}
