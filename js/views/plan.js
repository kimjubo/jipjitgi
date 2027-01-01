// 평면 설계 화면: 도구줄 + 그림판 + 설정판을 엮는다. 계산은 js/plan/geom.js, 그리기는 draw.js, 끌기는 stage.js
import { h, btn, icon, fmt, toast, confirmBox, segmented } from '../core/ui.js';
import { doorSwing } from '../drawings/plan-parts.js';
import { createStage } from '../plan/stage.js';
import * as G from '../plan/geom.js';
import { reviewPlan } from '../plan/advice.js';
import { propsPanel, addPanel, housePanel, duplicate, duplicateOpening, remove } from '../plan/panel.js';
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

export function mount(root, { store, go }) {
  const S = { floor: Math.min(keep.floor, store.project.house.floors.length - 1), sel: null, mode: 'select', place: null, ghost: null, guides: [], trace: null, push: false, tab: keep.tab, opts: keep.opts || { ...store.ext('plan', PREF) } };
  const say = (m, k) => toast(m, k), bar = h('div.bar'), host = h('div.stage'), hint = h('p.hint'), sel = h('div.selbar'), strip = h('div.strip', { role: 'status', 'aria-live': 'off' }), side = h('aside.side', { 'aria-label': '설정판' }), tabs = h('div.tabs'), body = h('div.sbody');
  side.append(tabs, body); host.append(hint, sel); root.append(bar, host, strip, side); // 안 띠와 말로 고치기 줄은 ctx 가 생긴 다음 끼운다
  /** 평면을 고치는 유일한 길. fn(floors, project) */
  const commit = (label, fn, o) => store.update(p => fn(p.house.floors, p), label, o);
  const stage = createStage(host, { S, store, commit, say, onTrace: { tap: p => trace.tap(p), drag: (...a) => trace.drag(...a) }, onSelect: tap => { if (S.sel) S.unit = ''; if (S.sel) S.tab = 'props'; else if (S.tab === 'props' || !tap) S.tab = 'props'; drawSide(); drawChrome(); }, onDraft: d => { drawStrip(d || store.derived, !!d); if (!d) return; host.classList.toggle('drag', true); } });
  const ctx = { S, store, go, commit, stage, say, setTab: t => { S.tab = t; drawSide(); scrollSide(); }, redraw: () => { drawSide(); drawChrome(); stage.draw(); }, reveal: () => { if (S.sel?.kind === 'room') stage.show(S.sel.id); if (innerWidth <= 900) host.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
    showUnit: u => { const on = S.unit !== u.id; if (on && !u.floors.includes(S.floor)) setFloor(u.floor, true); S.sel = null; S.unit = on ? u.id : ''; ctx.redraw(); if (on) ctx.reveal(); },
    select: s => { S.sel = s; if (s) S.unit = ''; if (s) S.tab = 'props'; if (S.mode === 'wall' && s?.kind !== 'wall') S.mode = 'select'; ctx.redraw(); },
    focus: (fi, id) => { setFloor(fi, true); const f = store.project.house.floors[fi]; S.mode = 'select'; S.sel = f.rooms.some(r => r.id === id) ? { kind: 'room', id } : { kind: 'open', id }; drawChrome(); stage.draw(); ctx.reveal(); },
    addFloor, removeFloor: async () => { const f = store.project.house.floors[S.floor]; if (!await confirmBox(f.name + ' 지우기', `방 ${f.rooms.length}개가 같이 지워져. 되돌리기로 살릴 수 있어.`, '지우기')) return; const fi = S.floor; S.floor = Math.max(0, fi - 1); S.sel = null; commit('층 지우기', fl => G.removeFloor(fl, fi)); },
    flip: how => { S.sel = null; commit({ x: '좌우 뒤집기', y: '위아래 뒤집기', r: '90도 돌리기' }[how], (_, p) => { G.transformHouse(p, how, doorSwing); if (how === 'r' && store.derived.edges.some(e => e.setback >= 0)) fixSite(p); }); stage.fit(); } };
  const trace = ctx.trace = createTrace(ctx);
  const drafts = draftStrip(ctx), talk = talkBar(ctx); host.before(drafts.el); host.after(talk.el);
  const fixSite = p => { const xs = p.site.poly.map(v => v[0]), rs = p.house.floors.flatMap(f => f.rooms); if (Math.max(...rs.map(r => r.x + r.w)) + p.house.pos.x > Math.max(...xs) || Math.min(...rs.map(r => r.x)) + p.house.pos.x < Math.min(...xs)) G.centerOnSite(p); };
  const scrollSide = () => { body.scrollTop = 0; if (innerWidth <= 900) side.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  function setFloor(i, quiet) { if (i === S.floor && quiet) return; S.floor = keep.floor = i; S.sel = null; S.place = null; S.ghost = null; S.trace = null; trace.show(); drawStrip(store.derived); if (!quiet) ctx.redraw(); }
  /** 위층 올리기 창. target 층까지 한 번에. 5층이면 창 대신 까닭을 말한다 */
  function addFloor(target) { return openUpstairs({ store, commit, target: Number.isInteger(target) ? target : 0, onDone: v => { S.sel = null; S.tab = 'props'; setFloor(v.floor); stage.fit(); say(`${v.floor + 1}층이야. 되돌리기로 전 평면을 살릴 수 있어`); } }); }

  /* ---- 화면 조각 ---- */
  const TOG = [['furniture', '가구'], ['dims', '치수'], ['below', '아래층 비침']];
  function drawChrome() {
    const fl = store.project.house.floors;
    bar.replaceChildren(h('h1', '평면 설계'), h('div.seg.floors', { role: 'group', 'aria-label': '층' }, fl.map((f, i) => h('button', { type: 'button', 'aria-pressed': String(i === S.floor), onclick: () => setFloor(i) }, f.name))), btn(fl.length < MAX_FLOORS ? `${fl.length + 1}층 올리기` : `${MAX_FLOORS}층이 끝`, () => addFloor(), { title: fl.length < MAX_FLOORS ? '계단과 위층 방을 같이 놓는다' : '왜 더 못 올리는지 보기', icon: fl.length < MAX_FLOORS ? 'plus' : 'info' }),
      segmented([['select', '방 옮기기'], ['wall', '벽 끌기']], S.mode, v => { S.mode = v; S.sel = null; S.place = null; S.ghost = null; ctx.redraw(); }, '도구'),
      h('div.tog', TOG.filter(t => t[0] !== 'below' || S.floor > 0).map(([k, l]) => h('label', h('input', { type: 'checkbox', checked: S.opts[k], onchange: e => { S.opts[k] = e.target.checked; keep.opts = S.opts; store.setExt('plan', o => Object.assign(o, S.opts), PREF); stage.draw(); } }), l))),
      h('span.gap'), btn('조건으로 만들기', () => openMake({ store, commit, onDone: v => { S.floor = 0; S.sel = null; S.tab = 'review'; ctx.redraw(); stage.fit(); say(`바꿨어. ${v.miss.length ? '못 맞춘 조건은 직접 고쳐 봐. ' : ''}되돌리기로 전 평면을 살릴 수 있어`); } }), { icon: 'edit' }), btn('견본', () => openTemplates({ store, commit, onDone: () => { S.floor = 0; S.sel = null; S.tab = 'props'; ctx.redraw(); stage.fit(); say('불러왔어. 되돌리기로 전 평면을 살릴 수 있어'); } }), { icon: 'folder' }), btn('3D로 보기', () => go('model'), { icon: 'cube' }));
    const p = S.place; hint.textContent = S.trace ? (S.trace.mode === 'move' ? '사진을 끌어서 옮겨' : S.trace.pts.length === 2 ? '두 점 사이 길이를 설정판에 넣어' : '사진에서 길이를 아는 벽의 양 끝을 눌러') : p ? (p.what === 'opening' ? `${p.preset.label}: ${p.preset.ext ? '바깥벽(검은 벽)' : '벽'}을 눌러` : '놓을 자리에서 손을 떼') : S.mode === 'wall' ? '벽을 끌면 양쪽 방 크기가 같이 바뀌어' : S.sel ? '' : matchMedia('(pointer:coarse)').matches ? '방을 눌러 고르고, 한 번 더 끌어서 옮겨' : '방을 끌어서 옮기고, 모서리를 끌어 크기를 바꿔';
    hint.hidden = !hint.textContent; drawSel();
  }
  function drawSel() {
    const zoom = h('div.zoom', btn('', () => stage.zoom(1 / 1.3), { icon: 'plus', title: '크게' }), Object.assign(btn('', () => stage.zoom(1.3), { title: '작게' }), { innerHTML: '<svg class="ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 12h16"/></svg>' }), btn('맞춤', () => stage.fit(), { title: '집 전체 보기' }));
    const k = S.sel, f = store.derived.floors[S.floor], r = k?.kind === 'room' && f.rooms.find(q => q.id === k.id), o = k?.kind === 'open' && store.project.house.floors[S.floor].openings.find(q => q.id === k.id);
    sel.replaceChildren(...[zoom, S.place ? h('div.act', btn('놓기 그만', () => { stage.cancel(); ctx.redraw(); }, { icon: 'x' })) : (r || o) && h('div.act', h('b', r ? r.name : o.style), btn('', () => r ? duplicate(ctx, r) : duplicateOpening(ctx, o.id), { icon: 'copy', title: '복제' }), btn('', () => remove(ctx), { icon: 'trash', title: '지우기', kind: 'danger' }))].filter(Boolean));
  }
  function drawStrip(d, live) {
    const a = d.areas, f = d.floors[S.floor] || d.floors[0], w = d.warnings.length; host.classList.toggle('drag', !!live);
    strip.replaceChildren(h('span', h('small', d.floors.length > 1 ? f.name + ' 보는 중' : f.name), h('b', fmt.m2(f.area))), h('span', h('small', '연면적'), h('b', fmt.m2(a.gross)), ' ' + fmt.py(a.gross)), h('span', h('small', '땅을 덮는 비율'), h('b', fmt.n(a.bcr, 1) + '%')),
      h('button', { type: 'button', class: w ? 'bad' : 'good', onclick: () => ctx.setTab('review') }, icon(w ? 'warn' : 'check', 17), w ? d.warnings[0].msg + (w > 1 ? ` 외 ${w - 1}` : '') : '겹침 없음'));
  }
  function drawSide() {
    keep.tab = S.tab; const r = reviewPlan(store.project, store.derived), n = r.items.filter(v => v.level !== 'tip').length + store.derived.warnings.length;
    const act = document.activeElement, id = body.contains(act) || tabs.contains(act) ? act.id : '', top = body.scrollTop, was = body.dataset.k, open = [...body.querySelectorAll('details.fold[open]')].map(e => e.id);
    tabs.replaceChildren(...[['props', S.sel ? '고른 것' : '방 목록'], ['add', '추가'], ['house', '집 전체'], ['review', '점검', n]].map(([k, l, c]) => h('button', { type: 'button', id: 'pl-tab-' + k, 'aria-pressed': String(S.tab === k), onclick: () => { if (k === 'props' && S.tab === 'props' && S.sel) S.sel = null; S.tab = k; S.place = null; S.ghost = null; S.trace = null; ctx.redraw(); } }, l, c ? h('i', String(c)) : null)));
    body.replaceChildren(({ props: propsPanel, add: addPanel, house: housePanel, review: reviewPanel })[S.tab](ctx)); open.forEach(i => { const e = document.getElementById(i); if (e) e.open = true; }); body.dataset.k = S.tab + (S.sel?.id || ''); body.scrollTop = was === body.dataset.k ? top : 0;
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
