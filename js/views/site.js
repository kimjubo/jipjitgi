// 땅 화면: 답 한 줄 + 그림 + 걸린 것. 입력은 줄을 눌러 여는 창(site/inputs.js), 나머지는 아래 줄에서 창으로
import { h, icon, btn, field, badge, pageHead, group, row, more, menu, modal, toast, fmt } from '../core/ui.js';
import { bboxOf, defaultProject } from '../core/model.js';
import { activeId } from '../core/persist.js';
import { checkRules, permitPath, parkingFor, limits, coverageArea, summarize, RULES_AS_OF } from '../engine/rules.js';
import { useOf, isComplex } from '../data/uses.js';
import { parkingLayout } from '../engine/uses-rules.js';
import { autoPlace, effectiveSite } from '../engine/sitegeo.js';
import { createCanvas, addVertex, removeVertex, setEdgeLength, rotateSite } from '../site/canvas.js';
import { BUY } from '../site/buy.js';
import { createCapacity } from '../site/capacity-view.js';
import { createUnderlay } from '../site/underlay-view.js';
import { createInputs, edgeName, shut } from '../site/inputs.js';
import { IMG, turnWith, landKey, mid } from '../site/underlay.js';

const FIRST = [['size', '가로와 세로를 넣어'], ['zone', '땅마다 지을 수 있는 게 달라'], ['road', '어느 쪽이 길에 닿는지']], MEMO = 'jipjitgi.land'; // 꼭 필요한 셋을 물어봤는지는 이 기기에만 적는다(집 파일은 그대로)
const memo = () => { try { return JSON.parse(localStorage.getItem(MEMO)) || {}; } catch { return {}; } };
/** 걸린 규칙을 고치러 갈 곳 */
const FIX = [[/^(civil|open-space|north-sun|parking|corner-|build-line|block-gap)/, 'place'], [/^(zone-use)/, 'zone'], [/^road-/, 'road'], [/^(sewer|water)/, 'water'], [/^(forest50|disaster|slope|farmland)/, 'risk'], [/^(jimok|farm-1000|forestland)/, 'admin'], [/^insul/, 'climate'], [/^(use-|homes)/, 'kind'], [/^(min-lot|site-shape)/, 'size'], [/^(bcr|far|ceiling|light|inside|stair|common|fire|escape|compart|floor-cap|low-window|privacy|party|lift|easy|two-stairs|rail|rescue)/, 'plan']];

export function mount(root, ctx) {
  const { store } = ctx, INIT = { checks: {} }, open = new Set();
  const site = () => store.project.site, put = (fn, label) => store.update(p => fn(p.site, p), label), clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* 그림 */
  const picked = h('div.picked', { hidden: true }), canvas = createCanvas({ store, onSelect: s => drawPicked(s), onImage: o => under.moved(o), onTrace: (q, close) => under.traced(q, close) }), under = createUnderlay({ store, canvas });
  const inputs = createInputs({ store, canvas, pickImage: () => under.pick() });
  const place = quiet => { const p = store.project, solar = /전용주거|일반주거/.test(p.site.zone), pos = autoPlace(p, store.derived, { sun: solar, cars: isComplex(p) ? Math.max(0, (l => l.need - l.under.length)(parkingLayout(p, store.derived))) : store.derived.areas.gross > 50 ? 1 : 0 });
    if (!pos) return toast('띄울 자리가 안 나와. 집을 줄이거나 땅 모양을 확인해', 'bad'); store.update(q => { q.house.pos = pos; }, '집 자리 자동 잡기'); if (quiet !== true) toast('남쪽 마당이 넓게 자리 잡았어'); };
  const splitEdge = i => { const P = site().poly, a = P[i], b = P[(i + 1) % P.length]; store.update(p => addVertex(p.site, i, [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)]), '꼭짓점 추가'); canvas.select({ kind: 'v', i: i + 1 }); };

  /* 그림에서 고른 것(점·변·집) */
  let pickKey = '', pickSyncs = [];
  const roadOf = i => site().roads.find(r => r.edge === i), keyOf = sel => sel ? `${sel.kind}${sel.i}/${site().poly.length}/${sel.kind === 'e' && !!roadOf(sel.i)}` : '';
  function drawPicked(sel) {
    pickKey = keyOf(sel); pickSyncs = []; const P = site().poly, pos = () => store.project.house.pos, head = t => h('div.p-h', t, btn('', () => canvas.select(null), { icon: 'x', kind: 'ghost', title: '닫기' }));
    const num = (label, get, on, rest = {}) => { const el = field(label, { type: 'number', value: get() / 1000, step: .1, suffix: 'm', onchange: v => { if (Number.isFinite(v)) on(Math.round(v * 1000)); }, ...rest }); pickSyncs.push(() => { if (document.activeElement !== el.input) el.input.value = Math.round(get()) / 1000; }); return el; };
    let kids = [];
    if (sel?.kind === 'v' && P[sel.i]) { const i = sel.i, at = n => () => site().poly[i][n], set = n => v => put(o => { o.poly[i][n] = v; }, '꼭짓점 위치');
      kids = [head(h('h2', '꼭짓점')), h('div.two', num('가로 위치', at(0), set(0)), num('세로 위치', at(1), set(1))), h('div.row', btn('이 점 지우기', () => { canvas.select(null); put(o => removeVertex(o, i), '꼭짓점 삭제'); }, { icon: 'trash', kind: 'danger', disabled: P.length <= 3 }))];
    } else if (sel?.kind === 'e' && P[sel.i]) { const i = sel.i, edge = () => store.derived.edges[i], r = roadOf(i), title = h('h2'); pickSyncs.push(() => { title.textContent = edgeName(store.derived.edges, i); }); pickSyncs[0]();
      const straight = () => { const { a, b } = edge(), ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, tilt = ((ang + 45) % 90 + 90) % 90 - 45; if (Math.abs(tilt) < .05) return toast('이미 똑바로야');
        const f = store.derived.footprint; store.update(q => { const im = q.ext.siteImage, c = mid(q.site.poly), was = landKey(q.site); rotateSite(q, -tilt, bboxOf(f.length ? f : [{ x: 0, y: 0, w: 0, h: 0 }])); if (im?.id) q.ext.siteImage = turnWith({ ...IMG, ...im }, -tilt, c, was, landKey(q.site)); }, '땅 돌리기'); toast('땅을 돌렸어. 북쪽 각도도 같이 맞췄어'); };
      kids = [head(title), num('길이', () => edge().len, v => { if (v < 500) return toast('0.5m 이상으로 넣어', 'bad'); put(o => setEdgeLength(o, i, v), '변 길이'); }, { min: .5 }),
        field('이 변이 도로에 닿음', { type: 'checkbox', value: !!r, onchange: v => put(o => { o.roads = o.roads.filter(q => q.edge !== i); if (v) o.roads.push({ edge: i, width: 4000, deadEnd: 0 }); }, '도로 표시') }),
        r && h('div.two', num('도로 폭', () => roadOf(i)?.width || 0, v => put(o => { o.roads.find(q => q.edge === i).width = clamp(v, 500, 60000); }, '도로 폭'), { min: .5 }), num('막다른 길이면 길이', () => roadOf(i)?.deadEnd || 0, v => put(o => { o.roads.find(q => q.edge === i).deadEnd = clamp(v, 0, 5e5); }, '막다른 길 길이'), { min: 0, step: 1 })),
        h('div.row', btn('가운데에 점 넣기', () => splitEdge(i), { icon: 'plus' }), btn('이 변을 똑바로', straight, { icon: 'ruler', title: '집은 화면에 나란히만 놓여. 땅을 돌려 맞춰' }))];
    } else if (sel?.kind === 'h') { const set = n => v => store.update(o => { o.house.pos[n] = v; }, '집 위치');
      kids = [head(h('h2', '집 자리')), h('div.two', num('가로 위치', () => pos().x, set('x')), num('세로 위치', () => pos().y, set('y'))), h('div.row', btn('알아서 놓기', place, { icon: 'site' }), btn('평면 고치기', () => ctx.go('plan'), { icon: 'plan' }))]; }
    picked.hidden = !kids.length; picked.replaceChildren(...kids.filter(Boolean)); tip.hidden = !!kids.length;
  }
  const tip = h('p.mute.tip', '점이나 변을 누르면 고칠 수 있어. 집은 끌어서 옮겨.');
  const refreshPicked = () => { if (keyOf(canvas.sel) === pickKey) return pickSyncs.forEach(f => f());
    const box = picked.contains(document.activeElement) && document.activeElement.type === 'checkbox'; drawPicked(canvas.sel); if (box) picked.querySelector('input[type=checkbox]')?.focus(); };

  /* 처음 온 땅: 꼭 필요한 셋부터 */
  const base = defaultProject().site, same = k => JSON.stringify(site()[k]) === JSON.stringify(base[k]), seen = new Set(memo()[activeId()] || []);
  const mark = (...ks) => { ks.forEach(k => seen.add(k)); try { const m = memo(); m[activeId()] = [...seen]; localStorage.setItem(MEMO, JSON.stringify(m)); } catch { /* 저장 못 하면 다음에 또 묻는다 */ } };
  let begun = seen.size > 0; const asking = () => FIRST.some(([k]) => !seen.has(k)) && (begun || (same('poly') && same('zone') && same('roads')));
  async function step(k, o) { if (!await inputs.open[k](o)) return false; begun = true; mark(k); drawResults(); return true; }
  async function guide() { const left = FIRST.filter(([k]) => !seen.has(k)); for (const [i, [k]] of left.entries()) if (!await step(k, { ok: i < left.length - 1 ? '다음' : '다 했어' })) return; if (store.derived.edges.some(e => e.setback < 500)) place(true); root.querySelector('h1')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }

  /* 아래 줄에서 여는 창 */
  const cap = createCapacity({ store, askOrd: () => { shut(cap.el); inputs.open.ord(); } });
  const sheet = (title, el, wide = true, actions) => { const done = modal({ title, body: el, wide, ...(actions ? { actions } : {}) }); el.closest('dialog').classList.add('v-site'); return done; };
  const openCap = () => { const done = sheet('얼마나 크게 지을 수 있나', cap.el); cap.draw(); return done; };
  async function openPath() {
    const pp = permitPath(store.project, store.derived), to = await sheet('허가 받는 순서', h('div.path', h('p.big', pp.type), h('p.mute', pp.reasons.join('. ') + '.'),
      group('누가 하나', [row({ title: '설계', sub: pp.architectNote + '.' }), row({ title: pp.selfBuild.ok ? '직접 시공 가능' : '직접 시공은 안 돼', sub: pp.selfBuild.why + '.' }), row({ title: '감리(따로 점검하는 사람)', sub: pp.supervision + '.' })]),
      group('할 일 순서', pp.steps.map(s => row({ title: s.name, sub: `${s.who}. ${s.desc}.`, value: s.time })))), true, [{ label: '법 원문 보기', value: 'law' }, { label: '서류 만들러 가기', value: 'docs', kind: 'primary' }]); if (to) ctx.go(to); }
  const all = BUY.flatMap(g => g.items), checks = () => store.ext('site', INIT).checks, count = () => `${all.filter(i => checks()[i[0]]).length} / ${all.length}`;
  const openBuy = () => { const c = checks(); return sheet('땅 살 때 볼 것', h('div.buy', BUY.map(g => group(g.name, g.items.map(([id, t, desc, ln, url]) => h('div.item', h('input', { type: 'checkbox', id: 'buy-' + id, checked: !!c[id], onchange: e => { const v = e.target.checked; store.setExt('site', o => { o.checks[id] = v; }, INIT); } }), h('div', h('label', { htmlFor: 'buy-' + id }, t), h('p', desc), ln && h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, ln + ' 열기')))))))); };
  /** 판정 하나의 까닭과 고치는 길 */
  async function openRule(r) {
    const fix = FIX.find(f => f[0].test(r.id))?.[1], label = fix && (r.status === 'ok' ? null : fix === 'place' ? '집 자리 알아서 잡기' : fix === 'plan' ? '평면 고치기' : `${inputs.title(fix)} 고치기`);
    const go = await sheet(r.title, h('div.ed', h('dl.rule', h('dt', '지금'), h('dd', h('b', r.value)), h('dt', '기준'), h('dd', r.limit)), h('p', r.why), h('p', h('b', '이렇게 해. '), r.fix), h('p.mute', '근거 ' + r.law, r.src === 'known' ? '. 숫자를 원문으로 확인 못 했어. 확인 필요' : `. 확인 ${r.asOf}`)), false, label ? [{ label: '닫기', value: null }, { label, value: 1, kind: 'primary' }] : undefined);
    if (go) fix === 'place' ? place() : fix === 'plan' ? ctx.go('plan') : inputs.open[fix](); }

  /* 답과 줄 */
  const head = h('div.ans', { 'aria-live': 'polite' }), todo = h('div.todo'), info = h('div.lists'), work = h('div.work', h('div.left', canvas.el, tip, under.el), h('div.side', picked, todo));
  const ruleRow = r => Object.assign(row({ title: r.title, sub: r.status === 'ok' ? r.value : r.fix, badge: r.status === 'fail' ? badge('fail', '걸림') : r.status === 'warn' ? badge('warn') : null, onclick: () => openRule(r) }), { id: 'rule-' + r.id });
  const fold = (id, title, ...kids) => Object.assign(more(title, kids), { id: 'fold-' + id, open: open.has(id), ontoggle: e => e.target.open ? open.add(id) : open.delete(id) });
  const byGroup = L => [...new Set(L.map(r => r.group))].map(g => group(g, L.filter(r => r.group === g).map(ruleRow)));
  function drawResults() {
    const p = store.project, d = store.derived, rs = checkRules(p, d), c = summarize(rs), L = limits(p.site), A = d.areas, pp = permitPath(p, d), ask = asking(), S = effectiveSite(p.site), pick = s => rs.filter(r => r.status === s), act = document.activeElement?.closest?.('.v-site')?.contains(document.activeElement) ? document.activeElement.id || document.activeElement.closest('details')?.id : '';
    const acts = menu([btn('집 자리 알아서 잡기', place, { icon: 'site' }), btn('네모난 땅으로 다시', () => inputs.open.size(), { icon: 'edit' }), btn('지적도·위성사진 깔기', () => under.pick(), { icon: 'folder' })]);
    head.replaceChildren(ask ? pageHead('어떤 땅이야?', '세 가지만 알려 주면 지을 수 있는지 바로 따져 줄게.') : pageHead(c.fail ? `${c.fail}가지가 걸려` : '이 땅에 지을 수 있어', c.fail ? '아래 걸린 것부터 하나씩 고쳐.' : `${useOf(p).name} ${fmt.area(A.gross)}, ${pp.type}로 진행해.${c.warn ? ` 살펴볼 것이 ${c.warn}가지 있어.` : ''}${c.info ? ` 직접 확인할 것 ${c.info}개는 아래에 있어.` : ''}`, acts));
    work.classList.toggle('first', ask); const next = ask ? null : pick('fail').some(r => FIX[0][0].test(r.id)) ? btn('집 자리 알아서 잡기', place, { icon: 'site', kind: 'primary' }) : btn(c.fail ? '평면 고치기' : '평면 그리러 가기', () => ctx.go('plan'), { icon: 'plan', kind: 'primary' });
    todo.replaceChildren(...(ask ? [group('', FIRST.map(([k, sub]) => inputs.row(k, { sub: seen.has(k) ? null : sub, value: seen.has(k) ? inputs.value(k) : '아직', icon: seen.has(k) ? 'check' : { size: 'ruler', zone: 'site', road: 'right' }[k], onclick: () => step(k) }))), h('div.row', btn('차근차근 넣기', guide, { kind: 'primary' }), btn('예시 땅 그대로 볼래', () => { mark(...FIRST.map(f => f[0])); drawResults(); }, { kind: 'ghost' }))]
      : [c.fail && group('걸린 것', pick('fail').map(ruleRow)), c.warn && (c.fail || c.warn > 3 ? fold('warn', `살펴볼 것 ${c.warn}개`, h('div.rows', pick('warn').map(ruleRow))) : group('살펴볼 것', pick('warn').map(ruleRow))), group('', [['bcr', '땅을 덮는 비율', '건폐율', `${fmt.n(coverageArea(d) / S * 100, 1)} / ${L.bcr}%`], ['far', '층을 다 더한 비율', '용적률', `${fmt.n(A.gross / S * 100, 1)} / ${L.far}%`], isComplex(p) && ['parking', '필요한 주차', '', parkingFor(p, d).cars + '대']].filter(Boolean).map(([id, title, sub, value]) => { const r = rs.find(v => v.id === id); return row({ title, sub, value, onclick: r && (() => openRule(r)) }); })), h('div.row', next)]).filter(Boolean));
    const fit = rs.find(r => r.id === 'use-fit'), off = fit && fit.status !== 'ok' && isComplex(p);
    const col = (...k) => h('div.col', k);
    info.replaceChildren(col(group('땅 정보', inputs.rows(['address', 'size', 'zone', 'road', 'water', 'north'].filter(k => !ask || !FIRST.some(f => f[0] === k)))), fold('detail', '더 정확하게 넣기', h('div.rows', inputs.rows(['ord', 'admin', 'climate', 'risk', 'price'])))),
      col(group('더 보기', [inputs.row('kind', { icon: 'home', sub: off ? `지금 평면은 ${fit.value}이라 안 맞아` : null }), row({ title: '얼마나 크게 지을 수 있나', icon: 'cube', value: cap.brief(), onclick: openCap }), row({ title: '지적도·위성사진 깔기', sub: '캡처한 그림 위에 땅을 따라 그려', icon: 'folder', onclick: () => under.pick() }), row({ title: '허가 받는 순서', icon: 'sheet', value: pp.type, onclick: openPath }), row({ title: '땅 살 때 볼 것', icon: 'check', value: count(), onclick: openBuy })].map((e, i) => Object.assign(e, { id: e.id || 'site-more' + i }))),
        !ask && fold('info', `직접 확인할 것 ${c.info}개`, byGroup(pick('info'))), !ask && fold('ok', `통과한 것 ${c.ok}개`, byGroup(pick('ok'))),
        h('p.mute.src', ask ? '' : `입력한 값이 맞을 때만 맞는 결과야. ${RULES_AS_OF}에 주요 법 조문과 대조했고 시·군 조례는 안 봤어. 접수 전에 건축사가 확인해야 해. `, '이 앱은 건축사에게 넘길 초안까지 만들어. 설계 도장, 전기, 가스, 정화조는 자격 있는 사람이 해.')));
    if (act) document.getElementById(act)?.focus({ preventScroll: true });
  }
  root.append(head, work, info);
  const update = () => { under.sync(); canvas.draw(); cap.draw(); drawResults(); refreshPicked(); };
  under.sync(); canvas.draw(); cap.draw(); drawResults(); drawPicked(null);
  const off = store.subscribe((_, why) => { if (why === 'ext:site') { const e = document.querySelector('#site-more4 .r-v'); if (e) e.textContent = count(); return; } if (why === 'ext:capacity') return cap.draw(); if (why === 'ext:siteImage') return under.sync(); if (String(why).startsWith('ext:')) return; const s = canvas.sel; if (s && s.kind !== 'h' && s.i >= site().poly.length) canvas.select(null); update(); });
  return () => { off(); canvas.destroy(); cap.destroy(); under.destroy(); };
}
