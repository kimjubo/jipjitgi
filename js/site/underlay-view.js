// 지적도·위성사진 깔기: 올리기 → 두 점으로 축척 맞추기 → 옮기기 → 모서리 따라 그리기. 자리 계산은 underlay.js
import { h, btn, field, note, modal, confirmBox, toast, segmented, menu, fmt } from '../core/ui.js';
import { bboxOf, polyArea } from '../core/model.js';
import { selfCrossing } from '../engine/sitegeo.js';
import * as photos from '../core/photos.js';
import { IMG, place, scaleOf, followTurn, landKey, mid } from './underlay.js';
const KEY = 'siteImage', NS = 'http://www.w3.org/2000/svg';

export function createUnderlay({ store, canvas }) {
  const get = () => ({ ...IMG, ...store.ext(KEY, IMG) }), set = fn => store.setExt(KEY, o => { Object.assign(o, fn({ ...o })); }, IMG);
  let url = null, loaded = '', gone = false, drawn = '', dead = false, busy = false;
  const el = h('div.under'), file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = file.files[0]; file.value = ''; if (f) await upload(f); } });
  const signed = d => ((d + 180) % 360 + 360) % 360 - 180;

  async function upload(f) {
    if (busy) return; busy = true; let r; try { r = await photos.put(f, { kind: 'site' }); } catch (e) { toast(e.message, 'bad'); return; } finally { busy = false; }
    if (dead) return; const old = get(), again = gone && old.w === r.w && old.h === r.h; // 다른 기기에서 같은 그림을 다시 올리면 맞춰 둔 자리를 살린다
    const P = store.project.site.poly, b = bboxOf(P.map(([x, y]) => ({ x, y, w: 0, h: 0 })));
    set(o => again ? { ...o, id: r.id, show: true } : place({ ...IMG, id: r.id, w: r.w, h: r.h, rot: signed(store.project.site.north || 0) }, { mm: Math.max(b.w, b.h) * 1.6 / Math.max(r.w, r.h) }, [b.x + b.w / 2, b.y + b.h / 2]));
    if (old.id && old.id !== r.id) photos.del(old.id).catch(() => {});
    if (!again) await calibrate();
  }
  async function wipe() {
    if (!await confirmBox('깔아 둔 그림 지우기', '그림만 지워. 그려 둔 땅 모양은 그대로야. 이 집을 복제했거나 버전으로 남겼으면 거기서도 그림이 사라져.', '지우기')) return;
    const id = get().id; canvas.setMode(null); set(() => ({ ...IMG })); if (id) photos.del(id).catch(() => {});
  }
  /** 그림에서 두 점을 찍고 실제 거리를 넣는다 */
  async function calibrate() {
    const o = get(), src = await photos.fullUrl(o.id); if (!src || dead) return toast('그림을 못 읽었어. 다시 올려', 'bad');
    canvas.setMode(null); const pts = []; let zoom = 1;
    const svg = document.createElementNS(NS, 'svg'), pic = document.createElementNS(NS, 'image'), ink = document.createElementNS(NS, 'g'); svg.setAttribute('viewBox', `0 0 ${o.w} ${o.h}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', '올린 그림. 길이를 아는 두 점을 눌러'); pic.setAttribute('href', src); pic.setAttribute('width', o.w); pic.setAttribute('height', o.h); svg.append(pic, ink);
    const box = h('div.calbox', { tabIndex: 0, role: 'region', 'aria-label': '그림' }, svg), out = h('p.mute', { 'aria-live': 'polite' }), segs = h('div'), dist = field('두 점 사이 실제 거리', { type: 'number', min: .5, step: .1, suffix: 'm', hint: '지적도 축척 막대나 길이를 아는 변' });
    const mm = () => pts.length === 2 ? scaleOf(...pts, dist.value()) : null;
    const draw = () => { const k = o.w / (svg.clientWidth || 600), dot = (p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${9 * k}" fill="#fff" fill-opacity=".35" stroke="#fff" stroke-width="${5 * k}"/><circle cx="${p[0]}" cy="${p[1]}" r="${9 * k}" fill="none" stroke="#0d7355" stroke-width="${2.5 * k}"/><circle cx="${p[0]}" cy="${p[1]}" r="${1.8 * k}" fill="#0d7355"/>`;
      ink.innerHTML = (pts.length === 2 ? `<path d="M${pts[0].join(' ')}L${pts[1].join(' ')}" stroke="#fff" stroke-width="${5 * k}"/><path d="M${pts[0].join(' ')}L${pts[1].join(' ')}" stroke="#0d7355" stroke-width="${2 * k}"/>` : '') + pts.map(dot).join('');
      const v = mm(); out.textContent = pts.length === 0 ? '첫 번째 점을 눌러.' : pts.length === 1 ? '두 번째 점을 눌러. 멀리 떨어질수록 정확해.' : v ? `그림 가로가 실제로 약 ${fmt.n(o.w * v / 1000, 1)}m야. 말이 되는지 봐.` : dist.value() > 0 ? '두 점이 너무 붙어 있어. 더 멀리 찍어.' : '이제 실제 거리를 넣어. 점을 다시 누르면 가까운 점이 옮겨져.'; if (ok) ok.disabled = !v; };
    const size = z => { const cx = (box.scrollLeft + box.clientWidth / 2) / zoom, cy = (box.scrollTop + box.clientHeight / 2) / zoom; zoom = z; svg.style.width = z * 100 + '%'; box.scrollLeft = cx * z - box.clientWidth / 2; box.scrollTop = cy * z - box.clientHeight / 2; segs.replaceChildren(segmented([[1, '전체'], [2, '2배'], [4, '4배']], z, size, '그림 크기')); draw(); };
    svg.addEventListener('click', e => { const r = svg.getBoundingClientRect(), q = [(e.clientX - r.left) / r.width * o.w, (e.clientY - r.top) / r.height * o.h], d = p => Math.hypot(p[0] - q[0], p[1] - q[1]); if (pts.length < 2) pts.push(q); else pts[d(pts[0]) < d(pts[1]) ? 0 : 1] = q; draw(); });
    dist.input.addEventListener('input', () => draw()); let ok = null;
    const done = modal({ title: '축척 맞추기', wide: true, body: h('div.cal', h('p', '실제 길이를 아는 두 점을 그림에서 눌러.'), segs, box, out, dist), actions: [{ label: '나중에', value: false }, { label: '맞추기', value: true, kind: 'primary' }] });
    ok = box.closest('dialog').querySelector('footer .primary'); box.closest('dialog').classList.add('v-site-cal'); size(1);
    const yes = await done, v = mm(); if (!yes || !v || dead) return;
    set(q => ({ ...place(q, { mm: v }), scaled: true, show: true })); toast('축척을 맞췄어. 이제 모서리를 따라 그려');
  }
  const mode = m => { if (m && !get().show) set(o => ({ ...o, show: true })); canvas.setMode(m); render(true); };
  /** 찍은 점으로 땅을 바꾼다. 도로 표시는 변이 달라져서 새로 해야 한다 */
  function finish() {
    const P = canvas.points.map(q => q.slice()); if (P.length < 3) return toast('점을 3개 이상 찍어', 'bad');
    if (selfCrossing(P)) return toast('선이 서로 꼬였어. 점 하나 지우고 다시 찍어', 'bad'); if (polyArea(P) < 1e6) return toast('땅이 너무 작아. 축척을 확인해', 'bad');
    const f = store.derived.footprint, b = f.length ? bboxOf(f) : { x: 0, y: 0, w: 0, h: 0 }, c = mid(P); canvas.setMode(null);
    store.update(p => { p.site.poly = P; p.site.roads = []; p.house.pos = { x: Math.round(c[0] - b.x - b.w / 2), y: Math.round(c[1] - b.y - b.h / 2) }; }, '땅 따라 그리기'); render(true); toast('땅을 바꿨어. 도로에 닿는 변을 눌러 다시 표시해');
  }

  function render(force) {
    const o = get(), m = canvas.mode, key = [o.id, o.scaled, o.show, o.rot, gone, m, m === 'trace' && canvas.points.length].join(); if (!force && key === drawn) return; drawn = key;
    const act = el.contains(document.activeElement) ? document.activeElement.dataset.k : null, b = (k, label, on, more) => { const x = btn(label, on, more); x.dataset.k = k; return x; }, up = more => b('up', '지적도·위성사진 깔기', () => file.click(), { icon: 'folder', ...more });
    let kids; el.hidden = !o.id; // 까는 단추는 화면 아래 줄과 더 보기에 있다
    if (!o.id) kids = [];
    else if (gone) kids = [note('warn', '깔아 둔 그림이 이 기기에는 없어. 같은 그림을 다시 올리면 맞춘 자리 그대로 나와.'), h('div.row', up({ kind: 'primary' }), b('del', '그림 빼기', wipe, { icon: 'trash' }))];
    else if (m === 'trace') { const n = canvas.points.length; kids = [h('p', { role: 'status' }, n ? `점 ${n}개. ${n < 3 ? '모서리를 차례로 눌러.' : '첫 점을 다시 누르거나 다 그렸어를 눌러.'}` : '땅 모서리를 한 바퀴 차례로 눌러. 끌면 그림이 움직이고, + 버튼으로 크게 봐.'),
      h('div.row', b('ok', '다 그렸어', finish, { kind: 'primary', icon: 'check', disabled: n < 3 }), b('back', '점 하나 지우기', () => canvas.undoPoint(), { icon: 'undo', disabled: !n }), b('no', '그만두기', () => mode(null)))]; }
    else if (m === 'move') { const rot = field('그림 기울기', { type: 'number', value: Math.round(o.rot * 10) / 10, step: .5, min: -180, max: 180, suffix: '도', onchange: v => { if (Number.isFinite(v)) set(q => place(q, { rot: signed(v) })); } }); rot.input.dataset.k = 'rot';
      kids = [h('p', { role: 'status' }, '그림을 끌어서 검은 땅 선에 맞춰. 화살표 키는 10cm씩.'), h('div.row.end', rot, b('ok', '다 맞췄어', () => mode(null), { kind: 'primary', icon: 'check' }))]; }
    else { const op = h('input', { type: 'range', min: 10, max: 100, step: 5, value: Math.round(o.op * 100), id: 'under-op', oninput: e => canvas.setImage({ ...get(), op: e.target.value / 100, url }), onchange: e => set(q => ({ ...q, op: e.target.value / 100 })) }); op.dataset.k = 'op';
      const show = field('그림 보이기', { type: 'checkbox', value: o.show, onchange: v => set(q => ({ ...q, show: v })) }); show.input.dataset.k = 'show';
      kids = [!o.scaled && note('warn', '축척을 아직 안 맞췄어. 이대로 그리면 땅 크기가 틀려.'), h('div.row', o.scaled ? b('trace', '모서리 따라 그리기', () => mode('trace'), { icon: 'edit' }) : b('cal', '축척 맞추기', calibrate, { icon: 'ruler' }),
          menu([b('move', '그림 옮기기', () => mode('move'), { icon: 'site' }), o.scaled && b('cal', '축척 다시 맞추기', calibrate, { icon: 'ruler' }), b('up', '다른 그림으로 바꾸기', () => file.click(), { icon: 'folder' }), b('del', '그림 지우기', wipe, { icon: 'trash', kind: 'danger' })])),
        h('div.look', show, o.show && h('div.sl2', h('label', { htmlFor: 'under-op' }, '진하기'), op)), h('p.mute', '그림은 이 기기에만 저장돼. 진짜 경계는 측량 말뚝이야.')]; }
    el.replaceChildren(...kids.filter(Boolean), file); if (act) (el.querySelector(`[data-k="${act}"]:not(:disabled)`) || el.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }
  /** 저장된 값을 그림에 반영. 그림 파일은 id가 바뀔 때만 읽는다 */
  function sync() {
    const o = get(), back = followTurn(o, landKey(store.project.site)); if (back) return set(() => back);
    if (o.id !== loaded) { loaded = o.id; url = null; gone = false; canvas.setImage(null);
      if (o.id) photos.fullUrl(o.id).then(u => { if (dead || loaded !== o.id) return; url = u; gone = !u; sync(); }); }
    canvas.setImage(url && o.show ? { ...o, url } : null); render();
  }
  return { el, sync, pick: () => file.click(), moved: o => set(q => ({ ...q, ...o })), traced: (_, close) => close ? finish() : render(), destroy: () => { dead = true; } };
}
