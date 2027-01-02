// "이 땅에 얼마나 지을 수 있나" 칸. 계산은 capacity.js, 여기는 숫자·막대·그림만
import { boxOf } from '../core/units.js';
import { h, btn, field, note, more, fmt } from '../core/ui.js';
import { ZONES, checkRules, permitPath } from '../engine/rules.js';
import { northVec } from '../engine/sitegeo.js';
import { capacity, pick, reason, section, quads, minGap, MAX_FLOORS } from './capacity.js';
const INIT = { gap: 0, fh: 0 }, f1 = v => Math.round(v * 10) / 10, m2 = v => fmt.n(v, 1) + '㎡', m = v => fmt.n(v / 1000, 1) + 'm';

export function createCapacity({ store, askOrd }) {
  let n = 0, want = Infinity, cap = null, cur = null; // n=0이면 한도를 다 쓰는 층수
  const lead = h('p.why1'), stats = h('dl.stats'), warns = h('div.warns'), cut = h('div.fig'), plan = h('div.fig'), cutCap = h('figcaption'), planCap = h('figcaption'), res = h('dl.capres', { 'aria-live': 'polite' }), foot = h('ul.capfoot');
  const nIn = h('input', { type: 'range', min: 1, step: 1, id: 'cap-n', oninput: e => { n = +e.target.value; tune(); } }), nOut = h('output', { htmlFor: 'cap-n' });
  const gIn = h('input', { type: 'range', min: 10, step: 1, id: 'cap-g', oninput: e => { want = +e.target.value >= +e.target.max ? Infinity : +e.target.value; tune(); } }), gOut = h('output', { htmlFor: 'cap-g' });
  const save = (k, lo, hi) => v => { if (!Number.isFinite(v)) return; const mm = v > 0 ? Math.round(Math.min(hi, Math.max(lo, v * 1000))) : 0; store.setExt('capacity', o => { o[k] = mm; }, INIT); };
  const fh = field('한 층 높이', { type: 'number', min: 2.2, max: 6, step: .1, suffix: 'm', hint: '바닥에서 윗층 바닥까지', onchange: v => save('fh', 2200, 6000)(v) }), gap = field('이웃 경계에서 띄울 거리', { type: 'number', min: 0, max: 20, step: .1, suffix: 'm', onchange: v => save('gap', 0, 20000)(v) }), gapHint = h('small'); gap.append(gapHint);
  const sliders = h('div.sliders', h('div.sl', h('label', { htmlFor: 'cap-n' }, '층수'), nIn, nOut), h('div.sl', h('label', { htmlFor: 'cap-g' }, '연면적'), gIn, gOut), res), body = h('div.capbody', sliders, h('div.capfigs', h('figure', cut, cutCap), h('figure', plan, planCap)), more('층 높이와 띄울 거리 바꾸기', h('div.two', fh, gap)), more('어떻게 계산했나', foot));
  const el = h('section.cap', { 'aria-label': '지을 수 있는 크기' }, lead, stats, warns, body);
  const pair = (k, v, s) => h('div', h('dt', k), h('dd', v), s && h('dd.sub', s));

  const widePair = (...a) => { const e = pair(...a); e.className = 'wide'; return e; };

  function draw() {
    const p = store.project, d = store.derived, o = store.ext('capacity', INIT), s = p.site, z = ZONES[s.zone]; cap = capacity(p, { ...o, d });
    const some = cap.gross >= 10, rs = checkRules(p, d), L = cap.limits, green = rs.find(r => r.id === 'green');
    lead.textContent = reason(cap); body.hidden = !some;
    stats.replaceChildren(pair('1층 최대 바닥', m2(cap.floor1), fmt.py(cap.floor1)), pair('최대 연면적(모든 층 합)', m2(cap.gross), fmt.py(cap.gross)),
      pair('가능한 층수', cap.legal ? `${cap.legal}층까지` : '조례 확인', some ? `${cap.floors}층이면 ${cap.why === 'far' ? '연면적 한도를 다 써' : '가장 넓게 지어'}` : null), pair('집 놓을 수 있는 자리', m2(cap.levels[0].area), `땅 ${m2(cap.net)} 중`),
      ...(cap.use && some ? [widePair(`${cap.use.name}이면`, `${cap.use.floors}층, ${m2(cap.use.gross)}까지`, cap.use.why)] : []));
    const miss = [!L.byOrd.bcr && '건폐율', !L.byOrd.far && '용적률'].filter(Boolean);
    warns.replaceChildren(...[z && z.house !== 'ok' && note('warn', `${s.zone}은 ${z.house === 'no' ? '집이 원칙적으로 안 되는 땅이야' : '집이 되는지부터 확인해야 해'}. 아래 숫자는 허용될 때 얘기야.`),
      miss.length && note('warn', h('p', `조례 ${miss.join('·')}을 안 넣어서 시행령 상한으로 계산했어. 시·군 조례가 더 낮으면 줄어.`), btn('조례값 넣기', askOrd, { icon: 'edit' }))].filter(Boolean));
    if (document.activeElement !== fh.input) fh.input.value = cap.fh / 1000; if (document.activeElement !== gap.input) gap.input.value = cap.gap / 1000; gapHint.textContent = `법 최소 ${m(minGap(s.zone))}. 조례가 더 크면 그 값`;
    foot.replaceChildren(...['벽 두께를 빼고 벽 중심선으로 셌고, 지붕은 평평하다고 봤어. 처마를 내거나 지붕이 높으면 더 줄어.',
      green && (green.status === 'info' ? '주차 자리와 나무 심을 땅(조경)은 아직 안 뺐어. 둘 다 1층 자리를 먹어서 실제로는 더 작아져.' : '주차 자리는 아직 안 뺐어. 1층 자리를 먹어서 실제로는 더 작아져.') || '주차 자리는 아직 안 뺐어. 1층 자리를 먹어서 실제로는 더 작아져. 조경은 조례를 확인해.',
      cap.legal ? `층수 ${cap.legal}층은 용도지역 기준이야. 조례나 지구단위계획이 더 낮게 정할 수 있으니 건축과에 확인해.` : `이 용도지역의 층수·높이 제한은 조례와 지구단위계획에서 확인해. 여기서는 ${MAX_FLOORS}층까지만 계산해.`,
      cap.solar && '북쪽 옆 땅이 전용·일반주거지역이 아니면 햇빛 거리는 빠질 수 있어.', rs.some(r => r.id.startsWith('corner-')) && '길모퉁이에서 잘라내는 자리는 안 뺐어.'].filter(Boolean).map(t => h('li', t)));
    if (some) tune();
  }
  function tune() {
    const p = store.project, k = n ? Math.min(n, cap.top) : cap.floors; cur = pick(cap, k, want);
    nIn.max = cap.top; nIn.value = cur.n; nOut.textContent = cur.n + '층'; gIn.max = Math.max(10, Math.floor(cur.max)); gIn.value = Math.floor(cur.gross); gOut.textContent = m2(cur.gross); nIn.setAttribute('aria-valuetext', cur.n + '층'); gIn.setAttribute('aria-valuetext', m2(cur.gross));
    const pp = permitPath(p, { areas: { gross: cur.gross, floors: cur.n } }), full = cur.plates[0], now = store.derived.areas.gross;
    res.replaceChildren(pair('1층 바닥', m2(full), `건폐율 ${fmt.n(cur.bcr, 1)} / ${cap.limits.bcr}%`), pair('용적률', fmt.n(cur.far, 1) + '%', `한도 ${cap.limits.far}%`), pair('높이', m(cur.top), '난간벽 0.6m 포함'), pair('주차', cur.cars ? cur.cars + '대' : '의무 없음', cur.cars ? `칸만 ${fmt.n(cur.carArea, 1)}㎡${cap.use ? '. 지금 건물 비율로 어림' : ''}` : null),
      pair('절차', pp.type, pp.selfBuild.ok ? '직접 시공 가능' : '건설사에 맡겨야 해'), pair(cap.use ? '지금 그린 건물' : '지금 그린 집', m2(now), now > cur.gross + .05 ? `${m2(now - cur.gross)} 넘어` : `${m2(cur.gross - now)} 여유`));
    const small = cur.plates.map((a, i) => a < full - .05 ? `${i + 1}층 ${m2(a)}` : null).filter(Boolean);
    cutCap.textContent = cap.solar ? (small.length ? `북쪽 햇빛 거리 때문에 위층이 깎여: ${small.join(', ')}.` : '남북으로 자른 모양. 점선 밖으로는 못 지어. 이 크기는 안 깎여.') : `남북으로 자른 모양. ${p.site.zone}은 북쪽 햇빛 사선이 없어.`;
    planCap.textContent = `위에서 본 모양. 초록이 집을 놓을 수 있는 자리${cap.levels[cur.n - 1].area < cap.levels[0].area - .05 ? `, 진한 초록은 ${cur.n}층까지 올릴 수 있는 자리` : ''}야.`;
    paint();
  }
  const txt = (x, y, s, more = '') => `<text x="${f1(x)}" y="${f1(y)}" text-anchor="middle" ${more}>${s}</text>`;
  function paint() {
    if (!cur || body.hidden) return; const W = cut.clientWidth; if (W) cut.innerHTML = cutSvg(W); if (plan.clientWidth) plan.innerHTML = planSvg(plan.clientWidth);
  }
  function cutSvg(W) {
    let lim = Math.max(cur.top + 1800, cap.solar ? 11800 : 0); if (cap.solar && lim > 17000 && cur.top < 16500) lim = 17000; // 17m 턱까지만 보이게
    const S = section(cap, cur, lim), H = Math.min(330, Math.max(280, W * .62)); if (!S) return '';
    const [a, b] = S.land, side = 2600, right = S.road ? S.road + 1500 : side, k = Math.min((W - 16) / (b - a + side + right), (H - 58) / S.lim), wide = (b - a + side + right) * k, X = u => (W - wide) / 2 + (u - a + side) * k, Y = z => H - 34 - z * k;
    const line = S.env.map(([u, z]) => `${f1(X(u))} ${f1(Y(z))}`).join('L'), e0 = S.env[0][0], e1 = S.env.at(-1)[0]; let o = `<defs><linearGradient id="cap-fade" x2="0" y2="1"><stop stop-color="#e3f0ea" stop-opacity="0"/><stop offset=".6" stop-color="#e3f0ea"/></linearGradient></defs><path d="M${f1(X(e0))} ${Y(0)}L${line}L${f1(X(e1))} ${Y(0)}Z" fill="${cap.solar ? '#e3f0ea' : 'url(#cap-fade)'}"/>`;
    if (cap.solar) o += `<path d="M${line}L${f1(X(e1))} ${Y(0)}" fill="none" stroke="#0d7355" stroke-width="1.5" stroke-dasharray="6 4"/>`;
    cur.plates.forEach((_, i) => { const r = S.boxes[i], w = (r.u1 - r.u0) * k, hh = (r.z1 - r.z0) * k; o += `<rect x="${f1(X(r.u0))}" y="${f1(Y(r.z1))}" width="${f1(w)}" height="${f1(hh)}" fill="#66a893" stroke="#111" stroke-width="1.4"/>`; if (w > 30 && hh > 15) o += txt(X((r.u0 + r.u1) / 2), Y((r.z0 + r.z1) / 2) + 4.5, `${i + 1}층`, 'font-weight="600"'); });
    const base = S.boxes[0]; o += `<rect x="${f1(X(base.u0))}" y="${f1(Y(cap.base))}" width="${f1((base.u1 - base.u0) * k)}" height="${f1(cap.base * k)}" fill="#bbb" stroke="#111"/>`;
    if (S.road) o += `<rect x="${f1(X(b))}" y="${Y(0)}" width="${f1(S.road * k)}" height="6" fill="#8a8a86"/>`; o += `<path d="M4 ${Y(0)}H${W - 4}" stroke="#111" stroke-width="1.6"/>`;
    [a, b].forEach(u => { o += `<path d="M${f1(X(u))} ${Y(0)}V${f1(Y(S.lim))}" stroke="#555" stroke-dasharray="2 4"/>`; });
    o += `<text x="${f1(Math.max(4, X(a) - 26))}" y="${H - 12}">남쪽 경계</text><text x="${f1(Math.min(W - 4, X(b) + 26))}" y="${H - 12}" text-anchor="end">북쪽 경계</text>`; if (S.road && S.road * k > 40) o += txt(X(b + S.road / 2), Y(0) - 8, '도로');
    if (cap.solar) for (const [need, z] of [[1500, 10000], [5000, 17000]]) { const u = Math.min(e1, b + S.road - need); if (z <= S.lim && u > e0 && b + S.road - need - e1 < 1000) o += `<text x="${f1(Math.min(W - 6, X(u) + 5))}" y="${f1(Y(z) - 5)}" text-anchor="${X(u) + 62 > W ? 'end' : 'start'}" fill="#0d5a43" stroke="#fff" stroke-width="3" paint-order="stroke">${z / 1000}m까지</text>`; }
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="남북 단면. ${cur.n}층, 높이 ${m(cur.top)}" font-size="13" fill="#111">${o}</svg>`;
  }
  function planSvg(W) {
    const p = store.project, P = p.site.poly, xs = P.map(q => q[0]), ys = P.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, t = Math.max(...ys) - y0, H = Math.min(330, Math.max(280, W * .62)), k = Math.min((W - 90) / w, (H - 36) / t), ox = (W - w * k) / 2, oy = (H - t * k) / 2;
    const at = ([x, y]) => f1(ox + (x - x0) * k) + ' ' + f1(oy + (y - y0) * k), path = l => 'M' + l.map(at).join('L') + 'Z', fill = (r, c) => `<path d="${quads(cap, r).map(path).join('')}" fill="${c}" stroke="${c}" stroke-width=".8"/>`, topL = cap.levels[cur.n - 1], pos = p.house.pos, n = northVec(p.site.north || 0), c = [W - 24, 30];
    let o = `<path d="${path(P)}" fill="#fff"/>` + fill(cap.levels[0], '#cfe5db') + (topL.area < cap.levels[0].area - .05 ? fill(topL, '#8fc3b0') : '') + `<path d="${path(P)}" fill="none" stroke="#111" stroke-width="2"/>`;
    o += `<path d="${store.derived.footprintLoops.map(l => path(l.map(([x, y]) => [x + pos.x, y + pos.y]))).join('')}" fill="none" stroke="#111" stroke-dasharray="4 3"/>`;
    const b = store.derived.footprint[0]; if (b) { const q = boxOf(store.derived), [x, y] = at([q.x + q.w / 2 + pos.x, q.y + q.h / 2 + pos.y]).split(' ').map(Number); if (q.w * k > 56) o += txt(x, y + 4, cap.use ? '지금 건물' : '지금 집'); }
    o += `<path d="M${f1(c[0] - n[0] * 10)} ${f1(c[1] - n[1] * 10)}L${f1(c[0] + n[0] * 12)} ${f1(c[1] + n[1] * 12)}" stroke="#111" stroke-width="2"/><circle cx="${f1(c[0] + n[0] * 12)}" cy="${f1(c[1] + n[1] * 12)}" r="3.5"/>` + txt(c[0] - n[0] * 20, c[1] - n[1] * 20 + 4, '북');
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="집을 놓을 수 있는 자리 ${m2(cap.levels[0].area)}" font-size="13" fill="#111">${o}</svg>`;
  }
  let seen = 0; const ro = new ResizeObserver(() => { if (cut.clientWidth !== seen) { seen = cut.clientWidth; paint(); } }); ro.observe(cut);
  /** 줄에 적을 한마디 */
  const brief = () => cap && cap.gross >= 10 ? `최대 ${m2(cap.gross)}` : '자리가 모자라';
  return { el, draw, brief, destroy: () => ro.disconnect() };
}
