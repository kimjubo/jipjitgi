// 평면 설계 화면: 도구줄 + 그림판 + 설정판을 엮는다. 계산은 js/plan/geom.js, 그리기는 draw.js, 끌기는 stage.js
import { h, btn, icon, menu, fmt, toast, confirmBox } from '../core/ui.js';
import { doorSwing } from '../drawings/plan-parts.js';
import { createStage } from '../plan/stage.js';
import * as G from '../plan/geom.js';
import { reviewPlan } from '../plan/advice.js';
import { propsPanel, addPanel, roomsPanel, viewPanel, housePanel, propsTitle, duplicate, duplicateOpening, remove } from '../plan/panel.js';
import { reviewPanel } from '../plan/review-panel.js';
import { openTemplates } from '../plan/templates-dialog.js';
import { openMake } from '../plan/make-dialog.js';
import { openUpstairs } from '../plan/upstairs-dialog.js';
import { settled } from '../core/settle.js';
import { MAX_FLOORS } from '../core/model.js';
import { createTrace } from '../plan/trace.js';
import { talkBar } from '../plan/talk-bar.js';
import { draftStrip } from '../plan/draft-strip.js';
let keep = { floor: 0, tab: 'props', opts: null }; // 화면을 나갔다 와도 보던 층·탭 유지
const PREF = { furniture: true, dims: true, below: true };
const TITLE = { add: '추가', rooms: '방 목록', house: '지붕·뼈대·마감', review: '점검', view: '보이는 것' }, TIP = 'jipjitgi.plan.tip'; // 첫 안내는 기기마다 한 번
const firstTime = () => { try { if (localStorage.getItem(TIP)) return false; localStorage.setItem(TIP, '1'); return true; } catch { return false; } };
const small = () => innerWidth <= 900;

export function mount(root, { store, go }) {
  const S = { floor: Math.min(keep.floor, store.project.house.floors.length - 1), sel: null, mode: 'select', place: null, ghost: null, guides: [], trace: null, push: false, tab: keep.tab, opts: keep.opts || { ...store.ext('plan', PREF) } };
  const say = (m, k) => toast(m, k), bar = h('div.bar'), host = h('div.stage'), hint = h('div.hint'), zoom = h('div.zoom'), strip = h('div.strip', { role: 'status', 'aria-live': 'off' }), peek = h('div.peek'), side = h('aside.side', { 'aria-label': '설정판' }), head = h('div.sh'), body = h('div.sbody');
  let tip = firstTime();
  side.append(head, body); host.append(hint, zoom); root.append(bar, host, peek, side); // 안 띠와 말로 고치기 줄은 ctx 가 생긴 다음 끼운다
  /** 휴대폰에서 아래 시트를 올리고 내린다. 그림판은 남은 자리에 다시 맞춘다 */
  const sheet = on => { if (root.classList.contains('open') === on) return; root.classList.toggle('open', on); if (small()) requestAnimationFrame(() => requestAnimationFrame(() => stage.fit())); };
  /** 평면을 고치는 유일한 길. fn(floors, project) */
  const commit = (label, fn, o) => store.update(p => fn(p.house.floors, p), label, o);
  const stage = createStage(host, { S, store, commit, say, onTrace: { tap: p => trace.tap(p), drag: (...a) => trace.drag(...a) }, onSelect: () => { tip = false; if (S.sel) S.unit = ''; S.tab = 'props'; drawSide(); drawChrome(); }, onDraft: d => drawStrip(d || store.derived, !!d) });
  const ctx = { S, store, go, commit, stage, say, setTab: t => { tip = false; S.tab = t; S.place = null; S.ghost = null; S.trace = null; if (t !== 'props') S.sel = null; ctx.redraw(); sheet(true); },
    redraw: () => { if (S.trace) sheet(S.trace.pts.length === 2); drawSide(); drawChrome(); stage.draw(); }, reveal: () => { sheet(false); if (S.sel && S.tab === 'add') { S.tab = 'props'; drawSide(); drawChrome(); } if (S.sel?.kind === 'room') stage.show(S.sel.id); }, make, templates, addFloorHere: () => addFloor(),
    showUnit: u => { const on = S.unit !== u.id; if (on && !u.floors.includes(S.floor)) setFloor(u.floor, true); S.sel = null; S.unit = on ? u.id : ''; ctx.redraw(); if (on) ctx.reveal(); },
    select: s => { S.sel = s; if (s) S.unit = ''; if (s) S.tab = 'props'; if (S.mode === 'wall' && s?.kind !== 'wall') S.mode = 'select'; ctx.redraw(); },
    focus: (fi, id) => { setFloor(fi, true); const f = store.project.house.floors[fi]; S.mode = 'select'; S.sel = f.rooms.some(r => r.id === id) ? { kind: 'room', id } : { kind: 'open', id }; if (small()) { S.tab = 'props'; drawSide(); } drawChrome(); stage.draw(); ctx.reveal(); },
    addFloor, removeFloor: async () => { const f = store.project.house.floors[S.floor]; if (!await confirmBox(f.name + ' 지우기', `방 ${f.rooms.length}개가 같이 지워져. 되돌리기로 살릴 수 있어.`, '지우기')) return; const fi = S.floor; S.floor = Math.max(0, fi - 1); S.sel = null; commit('층 지우기', fl => G.removeFloor(fl, fi)); },
    flip: how => { S.sel = null; commit({ x: '좌우 뒤집기', y: '위아래 뒤집기', r: '90도 돌리기' }[how], (_, p) => { G.transformHouse(p, how, doorSwing); if (how === 'r' && store.derived.edges.some(e => e.setback >= 0)) fixSite(p); }); stage.fit(); } };
  const trace = ctx.trace = createTrace(ctx);
  const drafts = draftStrip(ctx), talk = talkBar(ctx); host.before(drafts.el); peek.after(talk.el);
  const fixSite = p => { const xs = p.site.poly.map(v => v[0]), rs = p.house.floors.flatMap(f => f.rooms); if (Math.max(...rs.map(r => r.x + r.w)) + p.house.pos.x > Math.max(...xs) || Math.min(...rs.map(r => r.x)) + p.house.pos.x < Math.min(...xs)) G.centerOnSite(p); };
  function setFloor(i, quiet) { if (i === S.floor && quiet) return; S.floor = keep.floor = i; S.sel = null; S.place = null; S.ghost = null; S.trace = null; trace.show(); drawStrip(store.derived); if (!quiet) ctx.redraw(); }
  /** 위층 올리기 창. target 층까지 한 번에. 5층이면 창 대신 까닭을 말한다 */
  function addFloor(target) { return openUpstairs({ store, commit, target: Number.isInteger(target) ? target : 0, onDone: v => { S.sel = null; S.tab = 'props'; setFloor(v.floor); stage.fit(); say(`${v.floor + 1}층이야. 되돌리기로 전 평면을 살릴 수 있어`); } }); }

  const fresh = t => { S.floor = 0; S.sel = null; S.tab = 'props'; sheet(false); ctx.redraw(); stage.fit(); say(t); };
  function make() { return openMake({ store, commit, onDone: v => fresh(`바꿨어. ${v.miss.length ? '못 맞춘 조건은 직접 고쳐 봐. ' : ''}되돌리기로 전 평면을 살릴 수 있어`) }); }
  function templates() { return openTemplates({ store, commit, onDone: () => fresh('불러왔어. 되돌리기로 전 평면을 살릴 수 있어') }); }
  const setMode = v => { S.mode = v; S.sel = null; S.place = null; S.ghost = null; S.trace = null; sheet(false); ctx.redraw(); };

  /* ---- 화면 조각 ---- */
  function drawChrome() {
    const fl = store.project.house.floors, wall = S.mode === 'wall', more = fl.length < MAX_FLOORS;
    bar.replaceChildren(h('h1', '평면'), h('div.seg.floors', { role: 'group', 'aria-label': '층' }, fl.map((f, i) => h('button', { type: 'button', 'aria-pressed': String(i === S.floor), onclick: () => setFloor(i) }, f.name))), strip,
      Object.assign(btn('추가', () => ctx.setTab('add'), { icon: 'plus' }), { id: 'pl-add' }),
      menu([btn('조건으로 만들기', make, { icon: 'edit' }), btn('견본에서 고르기', templates, { icon: 'folder' }), btn(more ? `${fl.length + 1}층 올리기` : '더 못 올리는 까닭', () => addFloor(), { icon: more ? 'plus' : 'info' }), btn(wall ? '방 옮기기' : '벽 끌기', () => setMode(wall ? 'select' : 'wall'), { icon: wall ? 'plan' : 'ruler' }), btn('보이는 것 고르기', () => ctx.setTab('view'), { icon: 'eye' }), btn('3D로 보기', () => go('model'), { icon: 'cube' })]));
    const p = S.place, T = S.trace, stop = T ? [T.mode === 'move' ? '옮기기 끝' : '그만', () => { S.trace = null; ctx.redraw(); sheet(true); }] : p ? ['놓기 그만', () => { stage.cancel(); ctx.redraw(); }] : wall ? ['끝', () => setMode('select')] : null;
    const text = T ? (T.mode === 'move' ? '사진을 끌어서 옮겨' : T.pts.length === 2 ? '' : '길이를 아는 벽의 양 끝을 눌러') : p ? (p.what === 'opening' ? `${p.preset.label} 놓을 ${p.preset.ext ? '바깥벽(검은 벽)' : '벽'}을 눌러` : '놓을 자리에서 손을 떼') : wall ? '벽을 끌면 양쪽 방이 같이 바뀌어' : tip && !S.sel && fl[S.floor].rooms.length ? (matchMedia('(pointer:coarse)').matches ? '방을 누르면 고칠 수 있어' : '방을 누르거나 끌어서 고쳐') : '';
    hint.hidden = !text; hint.replaceChildren(h('span', text), stop ? btn(...stop) : ''); drawPeek();
  }
  zoom.append(btn('', () => stage.zoom(1 / 1.3), { icon: 'plus', title: '크게' }), Object.assign(btn('', () => stage.zoom(1.3), { title: '작게' }), { innerHTML: '<svg class="ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 12h16"/></svg>' }), btn('맞춤', () => stage.fit(), { title: '집 전체 보기' }));
  const trouble = () => reviewPlan(store.project, store.derived).items.filter(v => v.level !== 'tip').length + store.derived.warnings.length;
  /** 휴대폰에서 그림 밑 한 줄: 고른 것이나 집 요약. 누르면 시트가 올라온다 */
  function drawPeek(d = store.derived) {
    const k = S.sel, f = d.floors[S.floor], r = k?.kind === 'room' && f.rooms.find(q => q.id === k.id), o = k?.kind === 'open' && store.project.house.floors[S.floor].openings.find(q => q.id === k.id), up = () => { tip = false; drawChrome(); sheet(true); }, n = k || d !== store.derived ? 0 : trouble();
    peek.replaceChildren(...(k ? [h('span.pk', h('b', propsTitle(ctx)), h('small', r ? fmt.m2(r.area) : o ? `폭 ${fmt.m(o.w)}` : `길이 ${fmt.m(k.b - k.a)}`)), (r || o) && btn('', () => r ? duplicate(ctx, r) : duplicateOpening(ctx, o.id), { icon: 'copy', kind: 'ghost', title: '복제' }), (r || o) && btn('', () => remove(ctx), { icon: 'trash', title: '지우기', kind: 'ghost' }), Object.assign(btn('고치기', up), { id: 'pl-open' })].filter(Boolean)
      : [h('button.pk', { type: 'button', id: 'pl-open', onclick: up }, h('b', '집 정보'), h('small', `${f.name} ${fmt.m2(f.area)}`), n ? h('span.cnt', `고칠 곳 ${n}`) : null, icon('chev', 16))]));
  }
  function drawStrip(d, live) {
    const a = d.areas, f = d.floors[S.floor] || d.floors[0], w = d.warnings.length; host.classList.toggle('drag', !!live); strip.classList.toggle('live', !!live);
    strip.replaceChildren(h('span', h('small', f.name), h('b', fmt.m2(f.area))), h('span.x', h('small', '연면적'), h('b', fmt.m2(a.gross)), ' ' + fmt.py(a.gross)), h('span.x', h('small', '땅을 덮는 비율'), h('b', fmt.n(a.bcr, 1) + '%')),
      w ? h('button', { type: 'button', onclick: () => ctx.setTab('review') }, icon('warn', 17), d.warnings[0].msg + (w > 1 ? ` 외 ${w - 1}` : '')) : '');
    if (live) drawPeek(d);
  }
  const back = () => { S.place = null; S.ghost = null; S.trace = null; S.sel = null; S.tab = 'props'; ctx.redraw(); document.getElementById('pl-tab-review')?.focus({ preventScroll: true }); };
  function drawSide() {
    keep.tab = S.tab; const act = document.activeElement, id = side.contains(act) ? act.id : '', top = body.scrollTop, was = body.dataset.k, open = new Map([...body.querySelectorAll('details[id]')].map(e => [e.id, e.open])), root0 = S.tab === 'props' && !S.sel;
    head.replaceChildren(...[!root0 && Object.assign(btn('', back, { icon: 'back', kind: 'ghost', title: '집 정보로 돌아가기' }), { id: 'pl-back' }), h('h2', S.tab === 'props' ? propsTitle(ctx) : TITLE[S.tab]), Object.assign(btn('', () => sheet(false), { icon: 'x', title: '닫기' }), { id: 'pl-close' })].filter(Boolean));
    body.replaceChildren(({ props: propsPanel, add: addPanel, rooms: roomsPanel, view: viewPanel, house: housePanel, review: reviewPanel })[S.tab](ctx)); body.dataset.k = S.tab + (S.sel?.id || ''); const same = was === body.dataset.k;
    if (same) open.forEach((on, i) => { const e = document.getElementById(i); if (e && on) e.open = true; }); body.scrollTop = same ? top : 0;
    if (id) { const e = document.getElementById(id); if (e && e !== document.activeElement) { e.focus({ preventScroll: true }); if (e.select && e.type !== 'color') e.select(); } }
  }
  function check() { // 되돌리기 등으로 사라진 선택 정리
    const fl = store.project.house.floors; if (S.floor >= fl.length) S.floor = keep.floor = fl.length - 1; const f = fl[S.floor], k = S.sel; if (!k) return;
    if (k.kind === 'room' ? !f.rooms.some(r => r.id === k.id) : k.kind === 'open' ? !f.openings.some(o => o.id === k.id) : false) S.sel = null;
    if (k.kind === 'wall') { const w = store.derived.floors[S.floor].walls.find(w => w.dir === k.dir && Math.abs(w.at - k.at) < 1 && w.a < k.b && w.b > k.a); if (w) { const run = store.derived.floors[S.floor].walls.find(v => v.dir === k.dir && v.at === w.at && v.a === k.wa) || w; stage.selectWall(run, k.full); } else S.sel = null; }
  }
  const redrawSide = settled(() => { drawSide(); drawChrome(); }), off = store.subscribe((p, why) => { if (String(why).startsWith('ext:')) return; check(); drawStrip(store.derived); stage.draw(); trace.show(); redrawSide(); });

  /* ---- 키보드 ---- */
  const DIR = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const onKey = e => {
    if (document.querySelector('dialog[open]')) return; const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName), k = S.sel; if (e.key === ' ' && document.activeElement === stage.svg) { S.space = true; e.preventDefault(); return; } if (typing || stage.busy) { if (e.key === 'Escape' && stage.busy) stage.cancel(); return; }
    if (e.key === 'Escape') { if (S.trace) { S.trace = null; ctx.redraw(); return; } if (S.place || k) { stage.cancel(); S.sel = null; ctx.redraw(); } return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && k && k.kind !== 'wall') { e.preventDefault(); return remove(ctx); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && k && k.kind !== 'wall') { e.preventDefault(); return k.kind === 'room' ? duplicate(ctx, store.derived.floors[S.floor].rooms.find(r => r.id === k.id)) : duplicateOpening(ctx, k.id); }
    const v = DIR[e.key]; if (!v || !k || e.ctrlKey || e.metaKey || !(document.activeElement === stage.svg || document.activeElement === document.body)) return; e.preventDefault(); const n = e.shiftKey ? 500 : e.altKey ? 10 : 100, fi = S.floor, sys = store.project.house.system;
    if (k.kind === 'room') commit('방 옮기기 ' + k.id, fl => G.moveRoom(fl, fi, k.id, v[0] * n, v[1] * n, sys), { merge: true });
    else if (k.kind === 'open') { const w = store.derived.floors[fi].walls.find(w => w.openings.some(o => o.id === k.id)); if (w) commit('문·창 옮기기 ' + k.id, fl => { const o = fl[fi].openings.find(q => q.id === k.id), hz = w.dir === 'h', c = (hz ? o.x : o.y) + v[hz ? 0 : 1] * n; G.moveOpening(fl[fi], k.id, w, c); }, { merge: true }); }
    else { const d = v[k.dir === 'h' ? 1 : 0] * n; if (d) { const run = G.wallRun(store.project.house.floors[fi], k.dir, k.at, k.a, k.b, k.full); let g = 0; commit('벽 끌기 ' + k.dir, fl => { g = G.pushWall(fl, fi, run, k.at + d, sys); if (S.sel) S.sel.at = k.at + g; }, { merge: true }); } }
  }, onUp = e => { if (e.key === ' ') S.space = false; };
  addEventListener('keydown', onKey); addEventListener('keyup', onUp);
  drawChrome(); drawStrip(store.derived); drawSide(); stage.draw(); trace.show();
  return () => { off(); drafts.stop(); talk.stop(); redrawSide.stop(); removeEventListener('keydown', onKey); removeEventListener('keyup', onUp); stage.destroy(); };
}
