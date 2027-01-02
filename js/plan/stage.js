// 평면 캔버스: 보기 이동·확대, 누르기 판정, 끌기. 끄는 동안은 초안만 그리고 손을 떼면 저장을 한 번 한다.
import { derive, ROOM_TYPES, bboxOf } from '../core/model.js';
import * as G from './geom.js';
import { drawPlan, drawOverlay } from './draw.js';
const NS = 'http://www.w3.org/2000/svg';
const CUR = { N: 'ns-resize', S: 'ns-resize', E: 'ew-resize', W: 'ew-resize', NW: 'nwse-resize', SE: 'nwse-resize', NE: 'nesw-resize', SW: 'nesw-resize' };
/** opt: {S, store, commit(label, fn), onSelect(), onDraft(d|null), onPlace(result), say(msg)} */
export function createStage(host, { S, store, commit, onSelect, onDraft, say, onTrace }) {
  const svg = document.createElementNS(NS, 'svg'), base = document.createElementNS(NS, 'g'), over = document.createElementNS(NS, 'g'), under = document.createElementNS(NS, 'image');
  svg.setAttribute('tabindex', '0'); svg.setAttribute('role', 'application'); svg.setAttribute('aria-label', '평면 그림판. 방을 고르고 방향키로 옮겨. 방 목록에서도 고를 수 있어.'); under.setAttribute('class', 'trace'); under.setAttribute('preserveAspectRatio', 'none'); under.style.display = 'none'; svg.append(base, under, over); host.prepend(svg);
  let W = 800, H = 500, u = 20, x0 = 0, y0 = 0, draft = null, drag = null, raf = 0, rafAll = false, fitted = false; const ptrs = new Map(); let pinch = null, coarse = matchMedia('(pointer:coarse)').matches;
  const D = () => draft?.d || store.derived, P = () => draft?.p || store.project, F = () => D().floors[S.floor], floorsNow = () => store.project.house.floors, sys = () => store.project.house.system;

  /* ---- 그리기 ---- */
  function paint() { raf = 0; svg.setAttribute('viewBox', `${x0} ${y0} ${W * u} ${H * u}`); if (rafAll) base.innerHTML = drawPlan(P(), D(), S, { x: x0, y: y0, w: W * u, h: H * u, u }, { dragging: !!drag }); rafAll = false; base.style.opacity = S.trace ? .3 : ''; over.innerHTML = drawOverlay(D(), S, { x: x0, y: y0, w: W * u, h: H * u, u }, coarse); }
  const draw = (all = true) => { rafAll ||= all; raf ||= requestAnimationFrame(paint); };
  function fit() {
    const rs = store.project.house.floors.flatMap(f => f.rooms), b = rs.length ? bboxOf(rs) : { x: 0, y: 0, w: 8000, h: 8000 }, low = H < 320, padL = S.opts.dims ? 68 : 26, padT = S.opts.dims ? low ? 54 : 74 : low ? 20 : 40, padR = 26, padB = low ? 18 : 64; // 시트가 올라와 낮아지면 여백부터 줄인다
    u = Math.max(b.w / Math.max(80, W - padL - padR), b.h / Math.max(80, H - padT - padB)); x0 = b.x + b.w / 2 - (padL + (W - padL - padR) / 2) * u; y0 = b.y + b.h / 2 - (padT + (H - padT - padB) / 2) * u; draw();
  }
  const zoomAt = (px, py, k) => { const n = G.clamp(u * k, 1.5, 120), wx = x0 + px * u, wy = y0 + py * u; u = n; x0 = wx - px * u; y0 = wy - py * u; draw(); };
  const ro = new ResizeObserver(() => { const b = host.getBoundingClientRect(); if (!b.width || !b.height) return; const cx = x0 + W * u / 2, cy = y0 + H * u / 2; W = b.width; H = b.height; if (!fitted) { fitted = true; fit(); } else { x0 = cx - W * u / 2; y0 = cy - H * u / 2; draw(); } }); ro.observe(host);

  /* ---- 밑그림 사진 ---- */
  const nudge = b => { for (const k of ['x', 'y']) under.setAttribute(k, b[k]); under.setAttribute('width', b.w); under.setAttribute('height', b.h); under.setAttribute('transform', b.turn); under.style.opacity = b.op; };
  function image(b) { under.style.display = b ? '' : 'none'; if (!b) return under.removeAttribute('href'); if (under.getAttribute('href') !== b.href) under.setAttribute('href', b.href); nudge(b); }

  /* ---- 판정 ---- */
  const at = e => { const b = svg.getBoundingClientRect(), px = e.clientX - b.left, py = e.clientY - b.top; return { px, py, x: x0 + px * u, y: y0 + py * u }; };
  function hit(p, touch) {
    const f = F(), reach = (touch ? 24 : 10) * u, sel = S.sel;
    if (S.mode === 'wall') { const n = G.nearestWall(f.walls, p.x, p.y); if (n && n.dist < Math.max(n.w.thick / 2, reach)) return { kind: 'wall', w: n.w }; return { kind: 'none' }; }
    if (sel?.kind === 'open') { const w = f.walls.find(w => w.openings.some(o => o.id === sel.id)); if (w) { const o = w.openings.find(o => o.id === sel.id), c = w.dir === 'h' ? o.x : o.y, q = w.dir === 'h' ? p.x : p.y, v = Math.abs((w.dir === 'h' ? p.y : p.x) - w.at), r = Math.min(reach, o.w * .3);
      if (v < Math.max(reach, w.thick / 2)) for (const e of [-1, 1]) { const g = (q - c - e * o.w / 2) * e; if (g > -r && g < reach) return { kind: 'end', end: e, id: o.id, w }; } } }
    const r = sel?.kind === 'room' && f.rooms.find(q => q.id === sel.id);
    const sides = big => { if (!r) return null; const inX = Math.min(reach, r.w * .22), inY = Math.min(reach, r.h * .22), dx0 = p.x - r.x, dx1 = r.x + r.w - p.x, dy0 = p.y - r.y, dy1 = r.y + r.h - p.y; if (Math.min(dx0, dx1, dy0, dy1) < -reach) return null;
      const s = (dy0 < inY && dy0 > -reach ? 'N' : dy1 < inY && dy1 > -reach ? 'S' : '') + (dx0 < inX && dx0 > -reach ? 'W' : dx1 < inX && dx1 > -reach ? 'E' : ''); if (!s) return null; if (s.length === 2) return s;
      return !big || (s === 'N' || s === 'S' ? Math.abs(p.x - r.x - r.w / 2) : Math.abs(p.y - r.y - r.h / 2)) < Math.max(reach, 14 * u) ? s : null; };
    const k = sides(true); if (k) return { kind: 'size', side: k, id: r.id };
    let best = null; for (const w of f.walls) for (const o of w.openings) { const h = w.dir === 'h', a = Math.max(0, Math.abs((h ? p.x : p.y) - (h ? o.x : o.y)) - o.w / 2), v = Math.abs((h ? p.y : p.x) - w.at); if (a < reach * .4 && v < Math.max(w.thick / 2 + 3 * u, reach * .7) && (!best || a + v < best.d)) best = { d: a + v, o }; }
    for (const o of f.orphans) if (Math.hypot(p.x - o.x, p.y - o.y) < Math.max(o.w / 2, reach)) best ||= { o, d: 0 };
    if (best) return { kind: 'open', id: best.o.id }; const k2 = sides(false); if (k2) return { kind: 'size', side: k2, id: r.id };
    const inR = f.rooms.filter(q => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h).sort((a, b) => (b.id === sel?.id) - (a.id === sel?.id) || a.w * a.h - b.w * b.h)[0];
    return inR ? { kind: 'room', id: inR.id } : { kind: 'none' };
  }

  /* ---- 문·창·방 놓기 ---- */
  function placeGhost(p) {
    const pl = S.place; if (!pl) return null;
    if (pl.what === 'opening') { const n = G.nearestWall(F().walls, p.x, p.y, w => !pl.preset.ext || w.ext); if (!n || n.dist > Math.max(700, 40 * u)) return null; const max = Math.min(pl.preset.w, Math.max(400, G.snap(n.w.len - 200))), ops = floorsNow()[S.floor].openings;
      for (let width = max; width >= Math.min(600, max); width -= 100) { const c = G.slotOn(n.w, width, n.c, ops); if (c !== null && Math.abs(c - n.c) <= width / 2 + 200) return { kind: 'open', w: n.w, c, width }; } return { full: true }; }
    const [w, hh] = G.ROOM_SIZE[pl.type], q = { x: G.snap(p.x - w / 2), y: G.snap(p.y - hh / 2), w, h: hh }; S.guides = magnetBox(q, []); return { kind: 'room', ...q, label: ROOM_TYPES[pl.type].label, bad: F().rooms.some(r => G.overlap(r, q)) };
  }
  const ghostOf = p => { const q = placeGhost(p); return q?.full ? null : q; };
  function dropPlace(p) {
    const q = placeGhost(p), pl = S.place; S.guides = []; if (q?.full) { say('여긴 자리가 모자라. 벽의 빈 곳을 눌러', 'bad'); return false; }
    if (!q) { say(pl.what === 'opening' ? (pl.preset.ext ? '바깥벽(굵은 검은 벽)을 눌러' : '벽을 눌러') : ''); return false; } let sel; S.ghost = null; S.place = null;
    if (q.kind === 'open') { const o = G.makeOpening({ ...pl.preset, w: q.width, h: Math.min(pl.preset.h, floorsNow()[S.floor].ceiling - pl.preset.sill) }, q.w, q.c); sel = { kind: 'open', id: o.id }; S.sel = sel; commit(pl.preset.label + ' 추가', fl => fl[S.floor].openings.push(o)); }
    else { let id; S.sel = null; commit(ROOM_TYPES[pl.type].label + ' 추가', fl => { id = G.addRoom(fl, S.floor, pl.type, q, [q.w, q.h]).id; S.sel = { kind: 'room', id }; }); }
    onSelect(true); return true;
  }

  /* ---- 자석 ---- */
  const lowLines = () => { const lo = D().floors[S.floor - 1]; return lo ? G.edgeLines(lo.rooms) : { xs: [], ys: [] }; };
  /** q={x,y,w,h} 를 이웃 선에 붙인다. 붙은 안내선 반환 */
  function magnetBox(q, skip) { const L = G.edgeLines(floorsNow()[S.floor].rooms, skip), lo = lowLines(), tol = G.clamp(9 * u, 120, 400), out = [];
    const mx = G.magnet([q.x, q.x + q.w], [...L.xs, ...lo.xs], tol), my = G.magnet([q.y, q.y + q.h], [...L.ys, ...lo.ys], tol); if (mx) { q.x += mx.d; out.push({ dir: 'v', at: mx.at }); } if (my) { q.y += my.d; out.push({ dir: 'h', at: my.at }); } return out; }
  function snapLine(v, axis, skip, free) { const L = G.edgeLines(floorsNow()[S.floor].rooms, skip), lo = lowLines(), m = !free && G.magnet([v], [...L[axis], ...lo[axis]], G.clamp(9 * u, 120, 400)); return m ? [m.at, { dir: axis === 'xs' ? 'v' : 'h', at: m.at }] : [G.snap(v, free ? 10 : G.GRID), null]; }

  /* ---- 끌기 ---- */
  const OPS = {
    room(fl, p, e) { const r = G.findRoom(fl[S.floor], drag.id), q = { x: G.snap(r.x + p.x - drag.x, e.altKey ? 10 : 100), y: G.snap(r.y + p.y - drag.y, e.altKey ? 10 : 100), w: r.w, h: r.h }; if (e.shiftKey) Math.abs(p.x - drag.x) > Math.abs(p.y - drag.y) ? q.y = r.y : q.x = r.x;
      S.guides = e.altKey ? [] : magnetBox(q, G.linked(fl, S.floor, drag.id).filter(l => l[0] === S.floor).map(l => l[1])); G.moveRoom(fl, S.floor, drag.id, q.x - r.x, q.y - r.y, sys()); },
    size(fl, p, e) { const to = {}, r = G.findRoom(fl[S.floor], drag.id), s = drag.side; S.guides = []; const ox = s.includes('W') ? r.x : r.x + r.w, oy = s.includes('N') ? r.y : r.y + r.h;
      if (/[EW]/.test(s)) { const [v, g] = snapLine(ox + p.x - drag.x, 'xs', [drag.id], e.altKey); to.x = v; g && S.guides.push(g); } if (/[NS]/.test(s)) { const [v, g] = snapLine(oy + p.y - drag.y, 'ys', [drag.id], e.altKey); to.y = v; g && S.guides.push(g); } G.resizeRoom(fl, S.floor, drag.id, s, to, sys()); },
    open(fl, p) { const o = fl[S.floor].openings.find(v => v.id === drag.id), px = p.x - drag.gx, py = p.y - drag.gy, ext = o.kind === 'window' || o.style === '현관문', W0 = store.derived.floors[S.floor].walls;
      const ok = w => (!ext || w.ext) && w.len >= o.w, cur = drag.w, cd = cur ? Math.abs((cur.dir === 'h' ? p.y : p.x) - cur.at) : Infinity; const n = G.nearestWall(W0, p.x, p.y, ok); if (!n) return;
      const same = cur && cd < Math.max(500, 26 * u) && (cur.dir === 'h' ? p.x > cur.a - 200 && p.x < cur.b + 200 : p.y > cur.a - 200 && p.y < cur.b + 200) && ok(cur), w = same ? cur : n.w; drag.w = w; G.moveOpening(fl[S.floor], drag.id, w, same && w === drag.w0 ? (w.dir === 'h' ? px : py) : w.dir === 'h' ? p.x : p.y); },
    end(fl, p) { G.stretchOpening(fl[S.floor], drag.id, drag.end, drag.w.dir === 'h' ? p.x : p.y, drag.w); },
    wall(fl, p, e) { const h = drag.run.dir === 'h', [v, g] = snapLine(drag.run.at + (h ? p.y - drag.y : p.x - drag.x), h ? 'ys' : 'xs', drag.run.edges.map(q => q.id), e.altKey), d = G.pushWall(fl, S.floor, drag.run, v, sys()); S.guides = g && drag.run.at + d === g.at ? [g] : []; Object.assign(S.sel, { at: drag.run.at + d }); S.sel.near = wallNear(fl[S.floor], drag.run, d); }
  };
  const wallNear = (f, run, d = 0) => run.edges.map(e => { const r = f.rooms.find(q => q.id === e.id), h = run.dir === 'h'; return { lo: e.a, hi: e.b, at: e.side === 0 ? run.at + d + (h ? r.h : r.w) : run.at + d - (h ? r.h : r.w) }; }).filter((e, i, A) => A.findIndex(q => q.at === e.at) === i);
  function selectWall(w, full) { const run = G.wallRun(floorsNow()[S.floor], w.dir, w.at, w.a, w.b, full); S.sel = { kind: 'wall', dir: w.dir, at: w.at, a: run.a, b: run.b, wa: w.a, wb: w.b, full: !!full, near: wallNear(floorsNow()[S.floor], run) }; return run; }
  function step(e) { const p = at(e), fl = G.clone(floorsNow()); OPS[drag.op](fl, p, e); const pr = { ...store.project, house: { ...store.project.house, floors: fl } }; draft = { p: pr, d: derive(pr) }; onDraft(draft.d); draw(); }
  function cancel() { if (drag?.op === 'wall' && S.sel?.kind === 'wall') { S.sel.at = drag.run.at; S.sel.near = wallNear(floorsNow()[S.floor], drag.run); } drag = null; draft = null; S.guides = []; onDraft(null); draw(); }
  const LABEL = { room: '방 옮기기', size: '방 크기', open: '문·창 옮기기', end: '문·창 폭', wall: '벽 끌기' };

  function down(e) {
    if (e.button === 2) return; coarse = e.pointerType !== 'mouse'; svg.classList.add('ptr'); svg.focus({ preventScroll: true }); svg.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); e.preventDefault();
    if (ptrs.size === 2) { cancel(); const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; return; }
    if (ptrs.size > 2) return; const p = at(e); if (S.place) { drag = { op: 'place', x: p.x, y: p.y, px: p.px, py: p.py, live: true }; S.ghost = ghostOf(p); draw(false); return; }
    if (S.trace && e.button !== 1 && !S.space) { drag = { op: S.trace.mode === 'move' ? 'photo' : 'pan', trace: true, x: p.x, y: p.y, px: p.px, py: p.py, sx: x0, sy: y0, live: false }; return; }
    const t = e.button === 1 || S.space ? { kind: 'none' } : hit(p, coarse), touch = coarse, was = S.sel; drag = { x: p.x, y: p.y, px: p.px, py: p.py, sx: x0, sy: y0, t, live: false, op: 'pan' };
    const isSel = was && was.kind === t.kind && was.id === t.id;
    if (t.kind === 'room' && (!touch || isSel)) Object.assign(drag, { op: 'room', id: t.id });
    if (t.kind === 'size') Object.assign(drag, { op: 'size', id: t.id, side: t.side });
    if (t.kind === 'open' && (!touch || isSel)) { const o = floorsNow()[S.floor].openings.find(v => v.id === t.id), w = F().walls.find(w => w.openings.some(v => v.id === t.id)); Object.assign(drag, { op: 'open', id: t.id, gx: p.x - o.x, gy: p.y - o.y, w, w0: w }); }
    if (t.kind === 'end') Object.assign(drag, { op: 'end', id: t.id, end: t.end, w: t.w });
    if (t.kind === 'wall') drag.op = 'wall';
    if (!touch && ['room', 'open', 'wall'].includes(t.kind) && !isSel) { pick(t); onSelect(); }
    if (t.kind === 'wall') { if (touch) { pick(t); onSelect(); } drag.run = G.wallRun(floorsNow()[S.floor], S.sel.dir, S.sel.at, S.sel.a, S.sel.b, S.sel.full); }
    draw(false);
  }
  function pick(t) { if (t.kind === 'wall') { const k = S.sel, keep = k?.kind === 'wall' && k.dir === t.w.dir && Math.abs(k.at - t.w.at) < 1 && t.w.a >= k.a && t.w.b <= k.b; if (!keep) selectWall(t.w); } else S.sel = t.kind === 'none' ? null : { kind: t.kind, id: t.id }; }
  function move(e) {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, e);
    if (pinch && ptrs.size >= 2) { const [a, b] = [...ptrs.values()], n = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }, r = svg.getBoundingClientRect(); x0 -= (n.x - pinch.x) * u; y0 -= (n.y - pinch.y) * u; zoomAt(n.x - r.left, n.y - r.top, pinch.d / n.d); pinch = n; return; }
    const p = at(e); if (!drag) { if (e.pointerType !== 'mouse' || pinch) return; if (S.trace) { svg.style.cursor = S.trace.mode === 'move' ? 'move' : 'crosshair'; return; } if (S.place) { S.ghost = ghostOf(p); svg.style.cursor = 'copy'; return draw(false); } const t = hit(p, false); svg.style.cursor = t.kind === 'size' ? CUR[t.side] : t.kind === 'wall' ? (t.w.dir === 'h' ? 'ns-resize' : 'ew-resize') : t.kind === 'end' ? (t.w.dir === 'h' ? 'ew-resize' : 'ns-resize') : t.kind === 'none' ? 'grab' : 'move'; return; }
    if (drag.op === 'place') { S.ghost = ghostOf(p); return draw(false); }
    if (!drag.live && Math.hypot(p.px - drag.px, p.py - drag.py) < (coarse ? 9 : 4)) return; drag.live = true;
    if (drag.op === 'pan') { x0 = drag.sx - (p.px - drag.px) * u; y0 = drag.sy - (p.py - drag.py) * u; return draw(); }
    if (drag.op === 'photo') return onTrace.drag(p.x - drag.x, p.y - drag.y, false);
    drag.last = e; if (!drag.q) drag.q = requestAnimationFrame(() => { if (drag?.last) { drag.q = 0; step(drag.last); } });
  }
  function up(e) {
    ptrs.delete(e.pointerId); if (pinch) { if (!ptrs.size) pinch = null; return; } if (!drag) return; const g = drag;
    if (e.type === 'pointercancel') { S.ghost = null; return cancel(); }
    if (g.trace) { drag = null; if (g.op === 'photo') { if (g.live) { const p = at(e); onTrace.drag(p.x - g.x, p.y - g.y, true); } } else if (!g.live) onTrace.tap(at(e)); return draw(); }
    if (g.op === 'place') { drag = null; if (!dropPlace(at(e))) { S.ghost = null; draw(false); } return; }
    if (g.live && g.op !== 'pan') { step(e); const fl = draft.p.house.floors, same = JSON.stringify(fl) === JSON.stringify(floorsNow()); drag = null; draft = null; S.guides = []; onDraft(null); if (!same) commit(LABEL[g.op], (f, pr) => { pr.house.floors = fl; }); draw(); if (g.op === 'room' || g.op === 'size') api.show(g.id); return; }
    drag = null; if (!g.live && !['size', 'end'].includes(g.t.kind)) { pick(g.t); onSelect(true); } draw();
  }
  const wheel = e => { e.preventDefault(); const p = at(e); if (e.ctrlKey || !e.shiftKey) zoomAt(p.px, p.py, Math.exp(G.clamp(e.deltaY, -120, 120) * .0022)); else { x0 += e.deltaY * u; draw(); } };
  svg.addEventListener('pointerdown', down); svg.addEventListener('keydown', () => svg.classList.remove('ptr')); svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up); svg.addEventListener('wheel', wheel, { passive: false }); svg.addEventListener('pointerleave', () => { if (S.ghost && !drag) { S.ghost = null; S.guides = []; draw(false); } });
  const api = { svg, draw, fit, selectWall, image, nudge, zoom: k => zoomAt(W / 2, H / 2, k), get busy() { return !!drag?.live; }, cancel: () => { S.place = null; S.ghost = null; cancel(); },
    /** 팔레트에서 끌어온 방을 화면 좌표로 놓기 */
    ghostAt(e) { const b = svg.getBoundingClientRect(), inside = e.clientX > b.left && e.clientX < b.right && e.clientY > b.top && e.clientY < b.bottom; S.ghost = inside ? ghostOf(at(e)) : null; draw(false); return inside; }, dropAt: e => dropPlace(at(e)),
    /** 방이 화면 밖이면 전체 보기로 */
    show(id) { const r = store.derived.floors[S.floor].rooms.find(q => q.id === id); if (r && (r.x < x0 || r.y < y0 || r.x + r.w > x0 + W * u || r.y + r.h > y0 + H * u)) fit(); }, center: () => ({ x: x0 + W * u / 2, y: y0 + H * u / 2, w: 0, h: 0 }), destroy() { ro.disconnect(); cancelAnimationFrame(raf); svg.remove(); } };
  return api;
}
