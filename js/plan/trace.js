// 밑그림: 손그림·도면 사진을 층마다 한 장 깔고 두 점 거리로 크기를 맞춘다. 사진은 core/photos.js(이 기기의 IndexedDB)에, 자리·크기는 store.ext('planTrace')에.
import { h, btn, field, fmt, note, confirmBox } from '../core/ui.js';
export const TRACE = { floors: {} }; // floors[층 id] = {photo, w, h(px), cx, cy(사진 가운데의 집 좌표 mm), k(mm/px), rot(0~3), op, show, mm(맞춘 길이, 0=아직)}

/** 처음 놓을 자리: 집 가운데, 집보다 조금 크게 */
export const firstPlace = (w, hh, b) => ({ w, h: hh, cx: b.w ? b.x + b.w / 2 : 6000, cy: b.h ? b.y + b.h / 2 : 4000, k: Math.max((b.w || 12000) / w, (b.h || 8000) / hh) * 1.15, rot: 0, op: .55, show: true, mm: 0 });
/** 두 점 a, b(집 좌표)가 실제 mm 떨어지게 크기를 바꾼다. a 자리는 안 움직인다. 못 하면 null */
export function calibrate(t, a, b, mm) {
  const now = Math.hypot(a[0] - b[0], a[1] - b[1]); if (!(now > 1) || !(mm > 0) || !Number.isFinite(mm)) return null; const s = mm / now;
  return { ...t, k: t.k * s, cx: a[0] + (t.cx - a[0]) * s, cy: a[1] + (t.cy - a[1]) * s, mm };
}
/** 그림판에 깔 때 쓰는 값 */
export const traceBox = t => ({ x: t.cx - t.w * t.k / 2, y: t.cy - t.h * t.k / 2, w: t.w * t.k, h: t.h * t.k, turn: `rotate(${t.rot * 90} ${t.cx} ${t.cy})`, op: t.op });

export function createTrace({ S, store, stage, say, redraw, commit }) {
  let P = null, turn = 0; const mod = async () => P ||= await import('../core/photos.js');
  const fid = () => store.project.house.floors[S.floor]?.id, cur = () => store.ext('planTrace', TRACE).floors[fid()] || null, save = (v, id = fid()) => store.setExt('planTrace', o => { if (v) o.floors[id] = v; else delete o.floors[id]; }, TRACE);
  let lost = false;
  /** 지금 층 밑그림을 그림판에 보이기 */
  async function show() {
    const t = cur(), n = ++turn; if (!t || !t.show) { lost = false; return stage.image(null); }
    let url = null; try { url = await (await mod()).fullUrl(t.photo); } catch (e) { console.warn(e); } if (n !== turn) return; const was = lost; lost = !url; stage.image(url ? { href: url, ...traceBox(t) } : null); if (was !== lost && S.tab === 'add') redraw();
  }
  const put = v => { save(v); show(); redraw(); }, stop = () => { S.trace = null; };
  async function pick(file) {
    if (!file) return; const id = fid(), old = cur()?.photo; try { const m = await mod(), r = await m.put(file, { project: store.project.meta.name, use: 'plan' }), b = store.derived.floors[S.floor].bbox; if (fid() !== id) { await m.del(r.id); return; } save({ photo: r.id, ...firstPlace(r.w, r.h, b) }); if (old) m.del(old).catch(e => console.warn(e)); S.trace = { mode: 'pick', pts: [] }; await show(); redraw(); stage.svg.scrollIntoView({ block: 'nearest' }); } catch (e) { console.warn(e); say(e.message || '사진을 못 넣었어', 'bad'); }
  }
  /** 그림판에서 온 신호 */
  function tap(p) { const T = S.trace; if (T?.mode !== 'pick') return; if (T.pts.length >= 2) T.pts = []; T.pts.push([p.x, p.y]); redraw(); if (T.pts.length === 2) { const i = document.getElementById('pl-tr-mm'); i?.focus({ preventScroll: true }); setTimeout(() => document.getElementById(innerWidth > 900 ? 'pl-trace' : 'pl-tr-mm')?.scrollIntoView({ block: innerWidth > 900 ? 'nearest' : 'center' }), 350); /* 바로 스크롤하면 같은 손가락 누름이 밑에 온 탭에 먹힌다 */ } }
  function drag(dx, dy, done) { const t = cur(); if (!t) return; const v = { ...t, cx: t.cx + dx, cy: t.cy + dy }; if (done) { save(v); show(); } else stage.nudge(traceBox(v)); }
  function panel() {
    const t = cur(), T = S.trace, file = h('input', { type: 'file', accept: 'image/*', class: 'pl-file', tabindex: -1, 'aria-label': '밑그림 사진 고르기', onchange: () => pick(file.files[0]) }), choose = btn(t ? '다른 사진' : '사진 고르기', () => file.click(), { icon: 'folder', kind: t ? '' : 'primary' }), wrap = (...k) => h('details.fold', { id: 'pl-trace', open: !!t || S.traceOpen, ontoggle: e => { S.traceOpen = e.target.open; } }, h('summary', '밑그림 깔고 따라 그리기'), h('div.pn', k));
    if (!t) return wrap(h('p.sub', '손그림이나 옛 도면 사진을 깔고 그 위에 방을 놓아. 사진은 이 기기에만 저장돼.'), h('div.row', choose, file));
    if (lost) return wrap(note('warn', '이 기기에 밑그림 사진이 없어. 넣은 기기에서 열거나 다시 골라.'), h('div.row', choose, file, btn('빼기', () => put(null))));
    const pts = T?.mode === 'pick' ? T.pts : null, mm = pts?.length === 2 && field('두 점 사이 실제 길이', { type: 'number', id: 'pl-tr-mm', min: 100, step: 10, inputmode: 'numeric', suffix: 'mm', placeholder: '예: 3600' });
    const apply = () => { const v = calibrate(t, pts[0], pts[1], Number(mm.input.value)); if (!v || v.k * v.w > 2e6 || v.k * v.w < 500) return say('길이를 mm로 넣어. 3.6m면 3600', 'bad'); stop(); put(v); stage.fit(); say('크기를 맞췄어. 이제 방을 놓고 따라 그려'); }; mm?.input?.addEventListener('keydown', e => { if (e.key === 'Enter') apply(); });
    const op = field('진하기', { type: 'range', id: 'pl-tr-op', min: .15, max: 1, step: .05, onchange: v => save({ ...cur(), op: Number(v) }), oninput: e => stage.nudge({ ...traceBox(cur()), op: Number(e.target.value) }) }); op.input.value = t.op; // min·step 뒤에 넣어야 값이 안 밀린다
    return wrap(h('p.sub', pts ? pts.length === 2 ? '도면에 적힌 길이를 mm로 넣어.' : `그림판 사진에서 길이를 아는 벽의 양 끝을 눌러. ${pts.length}/2` : t.mm ? `크기 맞춤: 두 점 사이 ${fmt.n(t.mm)}mm` : '아직 크기를 안 맞췄어. 길이를 아는 벽 하나로 맞춰.'), mm || null,
      h('div.row', mm ? btn('이 길이로 맞추기', apply, { kind: 'primary' }) : null, pts ? btn('그만', () => { stop(); redraw(); }) : btn('크기 맞추기', () => { S.place = null; S.sel = null; S.trace = { mode: 'pick', pts: [] }; if (!t.show) put({ ...t, show: true }); redraw(); if (innerWidth <= 900) stage.svg.scrollIntoView({ block: 'nearest' }); }, { icon: 'ruler', kind: t.mm ? '' : 'primary' })),
      h('div.row', btn(T?.mode === 'move' ? '옮기기 끝' : '사진 옮기기', () => { S.place = null; S.sel = null; S.trace = T?.mode === 'move' ? null : { mode: 'move', pts: [] }; redraw(); if (S.trace && innerWidth <= 900) stage.svg.scrollIntoView({ block: 'nearest' }); }), btn('90도 돌리기', () => put({ ...t, rot: (t.rot + 1) % 4 }))),
      op,
      field('밑그림 보이기', { type: 'checkbox', id: 'pl-tr-on', value: t.show, onchange: v => put({ ...t, show: v }) }),
      h('div.row', store.project.house.floors[S.floor].rooms.length ? btn('이 층 방 비우고 그리기', () => { S.sel = null; commit('방 비우기', fl => { fl[S.floor].rooms = []; fl[S.floor].openings = []; }); say('비웠어. 되돌리기로 살릴 수 있어'); }) : null, choose, file, btn('밑그림 빼기', async () => { if (!await confirmBox('밑그림 빼기', '이 기기에서 사진도 지워. 되돌릴 수 없어.', '빼기')) return; stop(); const id = t.photo; put(null); mod().then(m => m.del(id)).catch(e => console.warn(e)); }, { kind: 'danger' })));
  }
  return { show, panel, tap, drag };
}
