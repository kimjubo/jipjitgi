// 대지 그림(SVG). 종이라서 항상 흰 바탕 검은 선. 끌기·키보드·선택을 맡고 값은 store로만 바꾼다.
import { h, esc, btn } from '../core/ui.js';
import { bboxOf } from '../core/model.js';
import { edgeGaps, houseRects, parkingSpots, roadNeeds, northVec } from '../engine/sitegeo.js';
import { parkingFor } from '../engine/rules.js';
import { parkingLayout } from '../engine/uses-rules.js';
import { isComplex } from '../data/uses.js';
import { corners as imgCorners } from './underlay.js';

const snap = v => Math.round(v / 100) * 100, f1 = v => Math.round(v * 10) / 10, metre = v => (v / 1000).toFixed(2).replace(/0$/, '') + 'm';

/* ---------- 모양 고치기(순수) ---------- */
export function addVertex(site, i, pt) { // i번 변 가운데를 나눈다. 뒤 변의 도로 번호는 하나씩 밀린다
  site.poly.splice(i + 1, 0, pt); const same = site.roads.find(r => r.edge === i);
  site.roads.forEach(r => { if (r.edge > i) r.edge++; }); if (same) site.roads.push({ ...same, edge: i + 1 });
}
export function removeVertex(site, k) {
  const n = site.poly.length; if (n <= 3) return false;
  const map = i => k === 0 ? (i === 0 ? n - 2 : i - 1) : i < k ? i : i - 1; site.poly.splice(k, 1);
  const seen = new Set(); site.roads = site.roads.map(r => ({ ...r, edge: map(r.edge) })).filter(r => !seen.has(r.edge) && seen.add(r.edge)); return true;
}
export function setEdgeLength(site, i, len) { // 시작점은 두고 끝점만 같은 방향으로 옮긴다
  const n = site.poly.length, a = site.poly[i], b = site.poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  site.poly[(i + 1) % n] = [Math.round(a[0] + (b[0] - a[0]) / L * len), Math.round(a[1] + (b[1] - a[1]) / L * len)];
}
/** 땅 전체를 돌린다. 집 가운데와 진북도 같이 따라간다 */
export function rotateSite(p, deg, hb) {
  const t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), P = p.site.poly, ox = P.reduce((a, q) => a + q[0], 0) / P.length, oy = P.reduce((a, q) => a + q[1], 0) / P.length;
  const rot = ([x, y]) => [Math.round(ox + (x - ox) * c - (y - oy) * s), Math.round(oy + (x - ox) * s + (y - oy) * c)];
  p.site.poly = P.map(rot); p.site.north = Math.round((((p.site.north + deg) % 360 + 360) % 360) * 10) / 10;
  const k = [p.house.pos.x + hb.x + hb.w / 2, p.house.pos.y + hb.y + hb.h / 2], q = rot(k); p.house.pos = { x: p.house.pos.x + q[0] - k[0], y: p.house.pos.y + q[1] - k[1] };
}

/** createCanvas({store, onSelect, onImage, onTrace}) → {el, draw, select, setImage, setMode, …}. 선택은 {kind:'v'|'e'|'h', i} 또는 null.
 *  모드: null=땅 고치기, 'move'=깔아 둔 그림 옮기기(onImage), 'trace'=모서리 따라 찍기(onTrace) */
export function createCanvas({ store, onSelect, onImage, onTrace }) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), wrap = h('div.stage', svg);
  svg.setAttribute('role', 'group'); svg.setAttribute('aria-label', '대지 그림. 점, 변, 집을 고르고 화살표 키로 10cm씩 옮길 수 있어');
  let sel = null, drag = null, box = null, k = 1, img = null, mode = null, pts = [], view = null; // img={…자리, url}, view={c, z}
  const pic = document.createElementNS(NS, 'image'), ink = document.createElementNS(NS, 'g'); pic.setAttribute('preserveAspectRatio', 'none'); pic.setAttribute('pointer-events', 'none'); svg.append(pic, ink); // 그림은 따로 둬야 끌 때 깜빡이지 않는다
  const zoom = f => { view.z = Math.min(40, Math.max(.5, view.z * f)); draw(); }, zooms = h('div.zooms', { hidden: true }, btn('', () => zoom(1.5), { icon: 'plus', title: '크게 보기' }), btn('−', () => zoom(1 / 1.5), { title: '작게 보기' })); wrap.append(zooms);

  function fit() { // 화면에 맞는 viewBox. 끄는 동안은 고정해서 그림이 튀지 않게 한다
    const p = store.project, P = p.site.poly, pts = P.concat(houseRects(p, store.derived).eaves.flatMap(r => [[r.x, r.y], [r.x + r.w, r.y + r.h]]));
    p.site.roads.forEach(r => { const e = store.derived.edges[r.edge]; if (e) for (const q of [e.a, e.b]) pts.push([q[0] + e.outward[0] * Math.min(r.width, 8000), q[1] + e.outward[1] * Math.min(r.width, 8000)]); }); // 도로도 보이게
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), w = Math.max(...xs) - Math.min(...xs), hh = Math.max(...ys) - Math.min(...ys);
    const W = wrap.clientWidth || 600, H = wrap.clientHeight || 480;
    if (mode) { const q = imgCorners(img), wx = q.map(c => c[0]), wy = q.map(c => c[1]); view ||= { c: mode === 'move' ? [Math.min(...xs) + w / 2, Math.min(...ys) + hh / 2] : [(Math.min(...wx) + Math.max(...wx)) / 2, (Math.min(...wy) + Math.max(...wy)) / 2], z: 1 };
      k = Math.max((Math.max(...wx) - Math.min(...wx)) / W, (Math.max(...wy) - Math.min(...wy)) / H, mode === 'move' ? Math.max(w / W, hh / H) : 0) * 1.04 / view.z; box = { x: view.c[0] - W * k / 2, y: view.c[1] - H * k / 2, w: W * k, h: H * k }; return; }
    const pad = Math.max(w, hh) * .07 + 1800; k = Math.max((w + 2 * pad) / W, (hh + 2 * pad) / H, w / Math.max(80, W - 124), hh / Math.max(80, H - 76)); // 변 길이 글자(폭 약 50px)가 들어갈 자리
    box = { x: Math.min(...xs) + w / 2 - W * k / 2, y: Math.min(...ys) + hh / 2 - H * k / 2, w: W * k, h: H * k };
  }
  const text = (x, y, s, px, extra = '') => `<text x="${f1(x)}" y="${f1(y)}" font-size="${f1(px * k)}" text-anchor="middle" dominant-baseline="middle" ${extra}>${esc(s)}</text>`;
  const path = pts => 'M' + pts.map(q => f1(q[0]) + ' ' + f1(q[1])).join('L') + 'Z';

  function draw() {
    if (!box || !drag || mode) fit(); svg.setAttribute('viewBox', [box.x, box.y, box.w, box.h].map(f1).join(' '));
    if (img) for (const [a, v] of Object.entries({ width: img.w, height: img.h, opacity: img.op, transform: `translate(${f1(img.x)} ${f1(img.y)}) rotate(${img.rot}) scale(${img.mm})` })) pic.setAttribute(a, v);
    if (mode === 'trace') return drawTrace();
    const p = store.project, d = store.derived, s = p.site, P = s.poly, needs = roadNeeds(s), gaps = d.footprint.length ? edgeGaps(p, d) : [], focus = document.activeElement?.dataset?.key; let o = '';
    const taken = [], wide = t => t.length * 8 + 4, clash = (x, y, t) => taken.some(q => Math.abs(q.x - x) < (wide(q.t) + wide(t)) / 2 * k && Math.abs(q.y - y) < 18 * k); // 먼저 쓴 글자 자리
    const out = e => { const q = d.edges[e].outward; return q; };
    for (const r of needs) { const a = P[r.edge], b = P[(r.edge + 1) % P.length], v = out(r.edge), w = r.width, u = [(b[0] - a[0]) / r.len, (b[1] - a[1]) / r.len], ex = r.deadEnd ? 0 : 60000;
      const q = [[a[0] - u[0] * ex, a[1] - u[1] * ex], [b[0] + u[0] * ex, b[1] + u[1] * ex]], far = q.map(t => [t[0] + v[0] * w, t[1] + v[1] * w]);
      o += `<path d="${path([q[0], q[1], far[1], far[0]])}" fill="#dededb"${img ? ' fill-opacity=".35"' : ''}/><path d="M${far[0].map(f1).join(' ')}L${far[1].map(f1).join(' ')}" stroke="#8a8a86" stroke-width="${k}" fill="none"/>`;
      if (r.retreat) o += `<path d="${path([a, b, [b[0] - v[0] * r.retreat, b[1] - v[1] * r.retreat], [a[0] - v[0] * r.retreat, a[1] - v[1] * r.retreat]])}" fill="#f7c8c5"/>`; }
    o += `<path d="${path(P)}" fill="#fff" fill-opacity="${img ? 0 : needs.some(r => r.retreat) ? .45 : 1}" stroke="#111" stroke-width="${f1(2.2 * k)}" stroke-linejoin="round"/>`;
    needs.forEach(r => { const a = P[r.edge], b = P[(r.edge + 1) % P.length], v = out(r.edge), z = r.width / 2, x = (a[0] + b[0]) / 2 + v[0] * z, y = (a[1] + b[1]) / 2 + v[1] * z; let t = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; if (t > 90) t -= 180; else if (t <= -90) t += 180; // 글자가 뒤집히지 않게
      o += text(x, y, `도로 ${metre(r.width)}`, 13, `fill="#222" transform="rotate(${f1(t)} ${f1(x)} ${f1(y)})"`); });
    const park = isComplex(p) && d.footprint.length ? parkingLayout(p, d) : null, car = park ? (park.need ? park.yard : []) : parkingSpots(p, d, parkingFor(p, d).cars);
    car.forEach(q => { const c = q.reduce((a, t) => [a[0] + t[0] / 4, a[1] + t[1] / 4], [0, 0]); taken.push({ x: c[0], y: c[1], t: '주차' }); o += `<path d="${path(q)}" fill="#f1f1ee" stroke="#555" stroke-width="${k}" stroke-dasharray="${4 * k} ${3 * k}"/>` + text(c[0], c[1], '주차', 13, 'fill="#333"'); });
    gaps.forEach(g => { const t = g.wall, r = needs.find(q => q.edge === g.index), bad = g.eave.d < 500 + (r?.retreat || 0) && !(r && !r.retreat), n = Math.hypot(t.p[0] - t.q[0], t.p[1] - t.q[1]); if (n < 30 * k) return;
      const c = bad ? '#b3201b' : '#0d7355', mx = (t.p[0] + t.q[0]) / 2, my = (t.p[1] + t.q[1]) / 2; taken.push({ x: mx, y: my, t: metre(t.d) });
      o += `<path d="M${t.p.map(f1).join(' ')}L${t.q.map(f1).join(' ')}" stroke="${c}" stroke-width="${f1(1.2 * k)}"/>` + text(mx, my, metre(t.d), 13, `fill="${c}" stroke="#fff" stroke-width="${4 * k}" paint-order="stroke" font-weight="600"`); });
    if (d.footprint.length) { const pos = p.house.pos, hs = sel?.kind === 'h', mv = l => l.map(([x, y]) => [x + pos.x, y + pos.y]);
      const roofs = d.roofs.flatMap(r => r.loops.map(l => path(mv(l)))).join(''), body = d.footprintLoops.map(l => path(mv(l))).join(''), b = bboxOf(d.footprint);
      o += `<g data-key="h" tabindex="0" role="button" aria-label="집 옮기기" class="house"><path d="${roofs}" fill="#cfe5db"${img ? ' fill-opacity=".5"' : ''} fill-rule="evenodd" stroke="#5f6d66" stroke-width="${k}" stroke-dasharray="${5 * k} ${3 * k}"/><path d="${body}" fill="#66a893"${img ? ' fill-opacity=".6"' : ''} fill-rule="evenodd" stroke="#111" stroke-width="${f1((hs ? 3.4 : 1.8) * k)}"/>`
        + (park?.under || []).map(q => `<path d="${path(q)}" fill="#fff" fill-opacity=".55" stroke="#1b2420" stroke-width="${k}" stroke-dasharray="${4 * k} ${3 * k}"/>`).join('')
        + text(b.x + b.w / 2 + pos.x, b.y + b.h / 2 + pos.y - 9 * k, p.meta.name || '집', 15, 'font-weight="700" fill="#1b2420"') + text(b.x + b.w / 2 + pos.x, b.y + b.h / 2 + pos.y + 10 * k, `${d.areas.building.toFixed(1)}㎡`, 13, 'fill="#1b2420"') + '</g>'; }
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], v = out(i), on = sel?.kind === 'e' && sel.i === i, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], inn = needs.some(r => r.edge === i) ? 0 : 1, L = d.edges[i].len;
      const off = (inn ? 1 : -1) * (14 + 16 * Math.abs(v[0])) * k, at = f => [mid[0] + v[0] * off + (b[0] - a[0]) * f, mid[1] + v[1] * off + (b[1] - a[1]) * f];
      const lp = at([.2, -.2, .32, -.32, 0].find(f => !clash(...at(f), metre(L))) ?? .2); taken.push({ x: lp[0], y: lp[1], t: metre(L) });
      o += `<g data-key="e${i}" tabindex="0" role="button" aria-label="${i + 1}번째 변 ${metre(L)}" class="edge"><path d="M${a.join(' ')}L${b.join(' ')}" stroke="${on ? '#0d7355' : 'transparent'}" stroke-width="${on ? 5 * k : 1}"/><path d="M${a.join(' ')}L${b.join(' ')}" stroke="transparent" stroke-width="${26 * k}"/>` + text(lp[0], lp[1], metre(L), 14, `fill="${on ? '#0d7355' : '#111'}" font-weight="600" stroke="#fff" stroke-width="${4 * k}" paint-order="stroke"`) + '</g>'; });
    P.forEach((a, i) => { const on = sel?.kind === 'v' && sel.i === i; o += `<g data-key="v${i}" tabindex="0" role="button" aria-label="${i + 1}번째 꼭짓점" class="vert"><circle cx="${a[0]}" cy="${a[1]}" r="${22 * k}" fill="transparent"/><circle cx="${a[0]}" cy="${a[1]}" r="${(on ? 9 : 7) * k}" fill="${on ? '#0d7355' : '#fff'}" stroke="#0d7355" stroke-width="${2.4 * k}"/></g>`; });
    ink.innerHTML = o + marks(); if (focus) svg.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
  }
  function marks() { // 북쪽 표시와 축척 막대는 화면 귀퉁이에 고정
    const s = store.project.site; let o = '';
    const nv = northVec(s.north), c = [box.x + box.w - 38 * k, box.y + 42 * k], tip = [c[0] + nv[0] * 24 * k, c[1] + nv[1] * 24 * k], side = [nv[1], -nv[0]], tail = [c[0] - nv[0] * 14 * k, c[1] - nv[1] * 14 * k];
    o += `<g pointer-events="none"><circle cx="${c[0]}" cy="${c[1]}" r="${31 * k}" fill="#fff" fill-opacity=".9"/><path d="${path([tip, [tail[0] + side[0] * 9 * k, tail[1] + side[1] * 9 * k], c, [tail[0] - side[0] * 9 * k, tail[1] - side[1] * 9 * k]])}" fill="#111"/>` + text(c[0] - nv[0] * 24 * k, c[1] - nv[1] * 24 * k, '북', 13, 'font-weight="700" fill="#111"');
    const bar = [1000, 2000, 5000, 10000, 20000, 50000].filter(v => v / k <= 130).pop() || 1000, bx = box.x + 16 * k, by = box.y + box.h - 16 * k;
    o += `<path d="M${bx} ${by - 5 * k}V${by}H${bx + bar}V${by - 5 * k}" fill="none" stroke="#111" stroke-width="${1.5 * k}"/>` + text(bx + bar / 2, by - 12 * k, bar / 1000 + 'm', 13, `fill="#111" stroke="#fff" stroke-width="${4 * k}" paint-order="stroke"`) + '</g>'; return o;
  }

  function drawTrace() { // 원래 땅은 흐리게, 찍은 점은 차례로 잇는다
    let o = `<path d="${path(store.project.site.poly)}" fill="none" stroke="#111" stroke-width="${k}" stroke-dasharray="${6 * k} ${5 * k}" opacity=".6"/>`; const line = pts.map(q => q.map(f1).join(' ')).join('L');
    if (pts.length) o += `<path d="M${line}${pts.length > 2 ? 'Z' : ''}" fill="#0d7355" fill-opacity=".18" stroke="#fff" stroke-width="${5 * k}" stroke-linejoin="round"/><path d="M${line}" fill="none" stroke="#0d7355" stroke-width="${2.5 * k}" stroke-linejoin="round"/>`;
    pts.forEach((q, i) => { const n = pts[i + 1]; if (n) o += text((q[0] + n[0]) / 2, (q[1] + n[1]) / 2, metre(Math.hypot(n[0] - q[0], n[1] - q[1])), 13, `fill="#111" font-weight="600" stroke="#fff" stroke-width="${4 * k}" paint-order="stroke"`); });
    pts.forEach((q, i) => { o += `<circle cx="${q[0]}" cy="${q[1]}" r="${(i ? 6 : 9) * k}" fill="${i ? '#fff' : '#0d7355'}" stroke="${i ? '#0d7355' : '#fff'}" stroke-width="${2.4 * k}"/>`; });
    ink.innerHTML = o + marks();
  }

  const parse = key => ({ kind: key[0], i: +key.slice(1) || 0 });
  const select = s => { sel = s; onSelect?.(sel); draw(); };
  const toMM = e => { const r = svg.getBoundingClientRect(); return [box.x + (e.clientX - r.left) * k, box.y + (e.clientY - r.top) * k]; };
  const labels = { v: '꼭짓점 옮기기', e: '변 옮기기', h: '집 옮기기' };
  function move(t, base, dx, dy) {
    store.update(p => { const P = p.site.poly, put = (i, q) => { P[i] = [snap(q[0] + dx), snap(q[1] + dy)]; };
      if (t.kind === 'v') put(t.i, base[0]); else if (t.kind === 'e') { put(t.i, base[0]); put((t.i + 1) % P.length, base[1]); } else p.house.pos = { x: snap(base[0][0] + dx), y: snap(base[0][1] + dy) }; }, labels[t.kind], { merge: true });
  }
  const baseOf = t => { const p = store.project, P = p.site.poly; return t.kind === 'v' ? [P[t.i]] : t.kind === 'e' ? [P[t.i], P[(t.i + 1) % P.length]] : [[p.house.pos.x, p.house.pos.y]]; };
  const free = (e, phase) => { // 그림 옮기기·따라 찍기 모드의 손가락 처리
    if (phase === 'down') { if (e.button) return; e.preventDefault(); svg.focus({ preventScroll: true }); svg.setPointerCapture(e.pointerId); drag = { px: [e.clientX, e.clientY], c: view.c, img: [img.x, img.y], live: false }; return; }
    if (!drag?.px) return; const dx = (e.clientX - drag.px[0]) * k, dy = (e.clientY - drag.px[1]) * k; if (Math.hypot(dx, dy) > 6 * k) drag.live = true;
    if (phase === 'move' && drag.live) { if (mode === 'move') { img.x = drag.img[0] + dx; img.y = drag.img[1] + dy; } else view.c = [drag.c[0] - dx, drag.c[1] - dy]; draw(); }
    if (phase === 'up') { const live = drag.live; drag = null; if (mode === 'move') { if (live) onImage?.({ x: Math.round(img.x), y: Math.round(img.y) }); } else if (!live) { const q = toMM(e).map(v => Math.round(v / 10) * 10); if (pts.length > 2 && Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]) < 20 * k) return onTrace?.(pts, true); pts.push(q); onTrace?.(pts, false); draw(); } }
  };
  svg.addEventListener('pointerdown', e => { if (mode) return free(e, 'down'); const g = e.target.closest('[data-key]'); if (!g) { if (sel) select(null); return; }
    const t = parse(g.dataset.key); drag = { t, at: toMM(e), base: baseOf(t), px: [e.clientX, e.clientY], live: false }; svg.setPointerCapture(e.pointerId); e.preventDefault(); select(t); svg.querySelector(`[data-key="${g.dataset.key}"]`)?.focus({ preventScroll: true }); });
  svg.addEventListener('pointermove', e => { if (mode) return free(e, 'move'); if (!drag) return; if (!drag.live && Math.hypot(e.clientX - drag.px[0], e.clientY - drag.px[1]) < 4) return; drag.live = true; const q = toMM(e); move(drag.t, drag.base, q[0] - drag.at[0], q[1] - drag.at[1]); });
  const end = () => { if (drag) { drag = null; draw(); } }; svg.addEventListener('pointerup', e => mode ? free(e, 'up') : end()); svg.addEventListener('pointercancel', end);
  svg.addEventListener('touchstart', e => { if (mode || e.target.closest('[data-key]')) e.preventDefault(); }, { passive: false }); // 끌 때 화면이 같이 밀리지 않게
  svg.addEventListener('keydown', e => { const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (mode) { if (a && mode === 'move') { e.preventDefault(); const st = e.shiftKey ? 1000 : 100; onImage?.({ x: Math.round(img.x + a[0] * st), y: Math.round(img.y + a[1] * st) }); } return; }
    const g = e.target.closest('[data-key]'); if (!g) return; const t = parse(g.dataset.key);
    if (a) { e.preventDefault(); const st = e.shiftKey ? 1000 : 100; sel = t; onSelect?.(t); move(t, baseOf(t), a[0] * st, a[1] * st); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(t); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && t.kind === 'v') { e.preventDefault(); if (store.project.site.poly.length > 3) { sel = null; store.update(p => removeVertex(p.site, t.i), '꼭짓점 삭제'); onSelect?.(null); } } });
  const ro = new ResizeObserver(() => draw()); ro.observe(wrap);
  /** 깔아 둔 그림. null이면 뺀다 */
  function setImage(next) { if (next?.url !== img?.url) next ? pic.setAttribute('href', next.url) : pic.removeAttribute('href'); pic.style.display = next ? '' : 'none'; img = next; if (!img && mode) setMode(null); else if (!drag) draw(); }
  function setMode(m) { mode = img ? m : null; pts = []; view = null; drag = null; box = null; zooms.hidden = !mode; wrap.classList.toggle('free', !!mode); mode ? svg.setAttribute('tabindex', '0') : svg.removeAttribute('tabindex'); if (mode && sel) select(null); else draw(); }
  const undoPoint = () => { pts.pop(); onTrace?.(pts, false); draw(); };
  return { el: wrap, setImage, setMode, undoPoint, get mode() { return mode; }, get points() { return pts; }, draw, select, get sel() { return sel; }, destroy: () => ro.disconnect() };
}
