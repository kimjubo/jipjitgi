// 땅·법규 화면: 대지 그림 + 입력 + 실시간 판정 + 인허가 경로 + 땅 사기 전 확인
import { h, icon, btn, field, badge, note, pageHead, segmented, modal, toast, fmt } from '../core/ui.js';
import { bboxOf } from '../core/model.js';
import { ZONES, checkRules, permitPath, parkingFor, limits, coverageArea, summarize, RULES_AS_OF } from '../engine/rules.js';
import { USES, useId, useOf, isComplex } from '../data/uses.js';
import { parkingLayout } from '../engine/uses-rules.js';
import { autoPlace, effectiveSite } from '../engine/sitegeo.js';
import { createCanvas, addVertex, removeVertex, setEdgeLength, rotateSite } from '../site/canvas.js';
import { BUY } from '../site/buy.js';
import { createCapacity } from '../site/capacity-view.js';
import { createUnderlay } from '../site/underlay-view.js';
import { IMG, turnWith, landKey, mid } from '../site/underlay.js';

const FACE = { N: '북쪽', S: '남쪽', E: '동쪽', W: '서쪽' };
export function mount(root, ctx) {
  const { store } = ctx, INIT = { checks: {} }, open = new Set(), syncs = [];
  let filter = 'all', chosen = false, offs = [];
  const site = () => store.project.site, put = (fn, label) => store.update(p => fn(p.site, p), label);
  /** 입력칸을 만들고 되돌리기·원격 변경 때 값만 맞춘다(포커스 유지) */
  const bind = (label, get, set, opt = {}) => { const el = field(label, { ...opt, value: get() ?? '', onchange: v => { if (opt.type === 'number' && !Number.isFinite(v)) return; put((s, p) => set(s, v, p), label); } });
    syncs.push(() => { if (document.activeElement === el.input) return; if (opt.type === 'checkbox') el.input.checked = !!get(); else el.input.value = get() ?? ''; }); return el; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* 그림 */
  const picked = h('div.picked'), canvas = createCanvas({ store, onSelect: s => drawPicked(s), onImage: o => under.moved(o), onTrace: (q, close) => under.traced(q, close) }), under = createUnderlay({ store, canvas });
  const quick = h('div.quick');
  const place = () => { const p = store.project, solar = /전용주거|일반주거/.test(p.site.zone), pos = autoPlace(p, store.derived, { sun: solar, cars: isComplex(p) ? Math.max(0, (l => l.need - l.under.length)(parkingLayout(p, store.derived))) : store.derived.areas.gross > 50 ? 1 : 0 });
    if (!pos) return toast('띄울 자리가 안 나와. 집을 줄이거나 땅 모양을 확인해', 'bad'); store.update(q => { q.house.pos = pos; }, '집 자리 자동 잡기'); toast('남쪽 마당이 넓게 자리 잡았어'); };
  const rect = async () => { const b = bboxOf(site().poly.map(([x, y]) => ({ x, y, w: 0, h: 0 }))), w = field('가로', { type: 'number', value: b.w / 1000, min: 3, step: .1, suffix: 'm' }), t = field('세로', { type: 'number', value: b.h / 1000, min: 3, step: .1, suffix: 'm' });
    if (!await modal({ title: '네모난 땅으로 다시 시작', body: h('div.grid', h('p', '지금 땅 모양과 도로 표시가 바뀌어. 되돌리기로 돌아올 수 있어.'), w, t), actions: [{ label: '취소', value: false }, { label: '바꾸기', value: true, kind: 'primary' }] })) return;
    const W = Math.round(w.value() * 1000), T = Math.round(t.value() * 1000); if (!(W >= 3000 && T >= 3000 && W <= 5e5 && T <= 5e5)) return toast('3m에서 500m 사이로 넣어', 'bad');
    canvas.select(null); store.update(p => { p.site.poly = [[0, 0], [W, 0], [W, T], [0, T]]; p.site.roads = p.site.roads.slice(0, 1).map(r => ({ ...r, edge: 0 })); }, '네모난 땅'); };
  const splitEdge = i => { const P = site().poly, a = P[i], b = P[(i + 1) % P.length]; store.update(p => addVertex(p.site, i, [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)]), '꼭짓점 추가'); canvas.select({ kind: 'v', i: i + 1 }); };

  let pickKey = '', pickSyncs = [];
  const keyOf = sel => sel ? `${sel.kind}${sel.i}/${site().poly.length}/${sel.kind === 'e' && !!roadOf(sel.i)}` : '';
  const roadOf = i => site().roads.find(r => r.edge === i);
  function drawPicked(sel) { // 고른 것(점·변·집)에 맞는 입력
    pickKey = keyOf(sel); pickSyncs = [];
    const P = site().poly, pos = () => store.project.house.pos;
    const num = (label, get, on, more = {}) => { const el = field(label, { type: 'number', value: get() / 1000, step: .1, suffix: 'm', onchange: v => { if (Number.isFinite(v)) on(Math.round(v * 1000)); }, ...more }); pickSyncs.push(() => { if (document.activeElement !== el.input) el.input.value = Math.round(get()) / 1000; }); return el; };
    if (sel?.kind === 'v' && P[sel.i]) { const i = sel.i, at = n => () => site().poly[i][n], set = n => v => put(o => { o.poly[i][n] = v; }, '꼭짓점 위치');
      picked.replaceChildren(h('h2', `꼭짓점 ${i + 1}`), h('div.two', num('가로 위치', at(0), set(0)), num('세로 위치', at(1), set(1))),
        btn('이 점 지우기', () => { canvas.select(null); put(o => removeVertex(o, i), '꼭짓점 삭제'); }, { icon: 'trash', kind: 'danger', disabled: P.length <= 3 }));
    } else if (sel?.kind === 'e' && P[sel.i]) { const i = sel.i, edge = () => store.derived.edges[i], r = roadOf(i), title = h('h2'); pickSyncs.push(() => { title.textContent = `${FACE[edge().face]} 변`; }); pickSyncs[0]();
      const straight = () => { const { a, b } = edge(), ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, tilt = ((ang + 45) % 90 + 90) % 90 - 45; if (Math.abs(tilt) < .05) return toast('이미 똑바로야');
        const f = store.derived.footprint; store.update(q => { const im = q.ext.siteImage, c = mid(q.site.poly), was = landKey(q.site); rotateSite(q, -tilt, bboxOf(f.length ? f : [{ x: 0, y: 0, w: 0, h: 0 }])); if (im?.id) q.ext.siteImage = turnWith({ ...IMG, ...im }, -tilt, c, was, landKey(q.site)); }, '땅 돌리기'); toast('땅을 돌렸어. 북쪽 각도도 같이 맞췄어'); };
      picked.replaceChildren(...[title, num('길이', () => edge().len, v => { if (v < 500) return toast('0.5m 이상으로 넣어', 'bad'); put(o => setEdgeLength(o, i, v), '변 길이'); }, { min: .5, hint: '끝점이 같은 방향으로 움직여' }),
        field('이 변이 도로에 닿음', { type: 'checkbox', value: !!r, onchange: v => put(o => { o.roads = o.roads.filter(q => q.edge !== i); if (v) o.roads.push({ edge: i, width: 4000, deadEnd: 0 }); }, '도로 표시') }),
        r && num('도로 폭', () => roadOf(i)?.width || 0, v => put(o => { o.roads.find(q => q.edge === i).width = clamp(v, 500, 60000); }, '도로 폭'), { min: .5, hint: '지적도에서 잰 폭' }),
        r && num('막다른 길이면 길이', () => roadOf(i)?.deadEnd || 0, v => put(o => { o.roads.find(q => q.edge === i).deadEnd = clamp(v, 0, 5e5); }, '막다른 길 길이'), { min: 0, step: 1, hint: '통과되는 길이면 0' }),
        h('div.row', btn('가운데에 점 넣기', () => splitEdge(i), { icon: 'plus' }), btn('이 변을 똑바로', straight, { icon: 'ruler', title: '집은 화면에 나란히만 놓여. 땅을 돌려 맞춰' }))].filter(Boolean));
    } else if (sel?.kind === 'h') { const set = n => v => store.update(o => { o.house.pos[n] = v; }, '집 위치');
      picked.replaceChildren(h('h2', '집 자리'), h('div.two', num('가로 위치', () => pos().x, set('x')), num('세로 위치', () => pos().y, set('y'))), h('p.mute', '집 모양은 평면 설계에서 고쳐.'), btn('평면 설계 열기', () => ctx.go('plan'), { icon: 'plan' }));
    } else picked.replaceChildren(h('h2', '그림에서 골라'), h('p.mute', '점을 끌면 땅 모양이 바뀌고, 변을 누르면 길이와 도로를 넣을 수 있어. 집은 통째로 끌어.'));
  }
  const refreshPicked = () => { if (keyOf(canvas.sel) === pickKey) return pickSyncs.forEach(f => f());
    const box = picked.contains(document.activeElement) && document.activeElement.type === 'checkbox'; drawPicked(canvas.sel); if (box) picked.querySelector('input[type=checkbox]')?.focus(); };

  /* 건물 종류 */
  const kind = bind('건물 종류', () => useId(store.project), (s, v, p) => { p.house.use = v; }, { options: Object.entries(USES).map(([k, u]) => [k, u.name]) }), kindNote = h('p.mute');
  const kindBox = h('div.kind', kind, kindNote), drawKind = (rs, park) => {
    const p = store.project, U = useOf(p), fit = rs.find(r => r.id === 'use-fit'), bad = fit && fit.status !== 'ok';
    kindNote.replaceChildren(U.desc + '. ', isComplex(p) ? h('span', { className: bad ? 'off' : '' }, `지금 평면에 있는 건 ${fit ? fit.value : U.name}. ${bad ? '고른 종류와 안 맞아. ' : ''}`) : '', `주차 ${park ? park + '대가 필요해.' : '의무는 없어.'} 종류만 바꾸면 평면은 그대로야.`);
  };

  /* 조건 입력 */
  const zoneHint = h('p.mute'), admin = () => site().admin || '';
  const form = h('div.form',
    h('h2', '땅 정보'),
    h('div.fields',
      field('주소 또는 지번', { value: store.project.meta.address, placeholder: '예: 행복면 새터리 12-3', onchange: v => store.update(p => { p.meta.address = v; }, '주소') }),
      bind('용도지역', () => site().zone, (s, v) => { s.zone = v; s.ordBcr = 0; s.ordFar = 0; }, { options: Object.keys(ZONES), hint: '토지이음에서 확인' }),
      bind('겹친 지구', () => site().district || '없음', (s, v) => { s.district = v; }, { options: ['없음', '자연취락지구', '지구단위계획구역'] }),
      bind('동·읍·면', admin, (s, v) => { s.admin = v; s.eupmyeon = v !== '동'; }, { options: [['', '아직 모름'], '동', '읍', '면'], hint: '면이면 길 기준이 달라져' }),
      bind('지목', () => site().landCategory, (s, v) => { s.landCategory = v; }, { options: ['대', '전', '답', '과수원', '임야', '잡종지', '목장용지', '기타'].map(v => [v, { 대: '대(집터)', 전: '전(밭)', 답: '답(논)' }[v] || v]) }),
      bind('단열 지역', () => site().climate, (s, v) => { s.climate = v; }, { options: ['중부1', '중부2', '남부', '제주'], hint: '강원 대부분·경기 북부는 중부1' }),
      bind('조례 건폐율', () => site().ordBcr || '', (s, v) => { s.ordBcr = clamp(v, 0, 100); }, { type: 'number', min: 0, suffix: '%', hint: '비우면 시행령 상한' }),
      bind('조례 용적률', () => site().ordFar || '', (s, v) => { s.ordFar = clamp(v, 0, 1500); }, { type: 'number', min: 0, suffix: '%', hint: '비우면 시행령 상한' }),
      bind('물', () => site().water, (s, v) => { s.water = v; }, { options: ['상수도', '지하수'] }),
      bind('하수', () => site().sewer, (s, v) => { s.sewer = v; }, { options: ['공공하수도', '정화조', '오수처리시설'] }),
      bind('땅 경사', () => site().slopePct, (s, v) => { s.slopePct = clamp(v, 0, 100); }, { type: 'number', min: 0, step: 1, suffix: '%', hint: '10m에 1m 오르면 10%' }),
      bind('개별공시지가', () => site().publicPrice || '', (s, v) => { s.publicPrice = Math.max(0, v); }, { type: 'number', min: 0, step: 1000, suffix: '원/㎡', hint: '농지 부담금 계산용' }),
      bind('땅값', () => site().landPricePerM2, (s, v) => { s.landPricePerM2 = Math.max(0, v); }, { type: 'number', min: 0, step: 10000, suffix: '원/㎡', hint: '예산 화면에서 써' })),
    h('div.checks',
      bind('산에서 50m 안', () => site().nearForest, (s, v) => { s.nearForest = v; }, { type: 'checkbox' }),
      bind('재해취약지역', () => site().disaster, (s, v) => { s.disaster = v; }, { type: 'checkbox' }),
      bind('농업진흥지역', () => site().farmPromo, (s, v) => { s.farmPromo = v; }, { type: 'checkbox' })), zoneHint);

  const cap = createCapacity({ store, askOrd: () => { const el = [...form.querySelectorAll('.field')].find(f => f.firstChild.textContent === '조례 건폐율').querySelector('input'); el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); } });

  /* 북쪽 */
  const nIn = h('input', { type: 'range', min: -180, max: 180, step: 1, id: 'site-north', oninput: e => store.update(p => { p.site.north = (+e.target.value + 360) % 360; }, '북쪽 각도', { merge: true }) }), nOut = h('output');
  const north = h('div.north', h('label', { htmlFor: 'site-north' }, '북쪽 각도'), nIn, nOut);

  /* 결과 */
  const verdict = h('div.verdict', { 'aria-live': 'polite' }), table = h('div.rules'), path = h('div.path'), buy = h('div.buy');
  function drawResults() {
    const p = store.project, d = store.derived, rs = checkRules(p, d), c = summarize(rs), L = limits(p.site), A = d.areas, pp = permitPath(p, d), park = parkingFor(p, d).cars; drawKind(rs, park);
    quick.replaceChildren(...[['땅', fmt.area(A.site)], ['건폐율', `${fmt.n(coverageArea(d) / effectiveSite(p.site) * 100, 1)} / ${L.bcr}%`], ['용적률', `${fmt.n(A.gross / effectiveSite(p.site) * 100, 1)} / ${L.far}%`], ['절차', pp.type], ...(isComplex(p) ? [['필요한 주차', park + '대']] : [])].map(([k, v]) => h('div', h('span', k), h('b', v))));
    if (!chosen) filter = c.fail + c.warn ? 'todo' : 'all'; const bad = rs.filter(r => r.status === 'fail');
    verdict.replaceChildren(h('h2', c.fail ? `고칠 것 ${c.fail}개` : c.warn ? '위반 없음. 주의만 확인해' : '자동 검토에서 위반 없음'),
      bad.length ? h('ul', bad.slice(0, 4).map(r => h('li', h('b', r.title), ' ', r.fix))) : h('p.mute', `주의 ${c.warn}개, 직접 확인할 것 ${c.info}개. 입력한 값이 맞을 때만 맞는 결과야.`));
    const shown = rs.filter(r => filter === 'all' || (filter === 'todo' ? r.status === 'fail' || r.status === 'warn' : r.status === filter)), groups = [...new Set(shown.map(r => r.group))];
    const act = document.activeElement?.closest?.('details')?.dataset.id;
    table.replaceChildren(h('div.ruleshead', h('h2', '법규 판정표'), segmented([['todo', `고칠 것·주의 ${c.fail + c.warn}`], ['info', `확인 ${c.info}`], ['ok', `통과 ${c.ok}`], ['all', '전체']], filter, v => { filter = v; chosen = true; drawResults(); }, '판정 거르기')),
      shown.length ? h('div', groups.map(g => h('section', h('h3', g), shown.filter(r => r.group === g).map(rule)))) : h('p.empty', '여기 해당하는 항목이 없어. 전체를 눌러 근거까지 봐.'),
      h('p.mute', `${RULES_AS_OF}에 주요 조문을 국가법령정보센터 현행 전문과 대조했어. 시·군 조례는 안 봤으니까 접수 전에 건축사와 시·군이 한 번 더 봐야 해.`));
    if (act) table.querySelector(`details[data-id="${act}"] summary`)?.focus({ preventScroll: true });
    drawPath(pp);
  }
  const rule = r => h('details', { open: open.has(r.id), dataset: { id: r.id }, ontoggle: e => e.target.open ? open.add(r.id) : open.delete(r.id) },
    h('summary', badge(r.status), h('b', r.title), h('span.val', r.value), h('span.lim', '기준 ' + r.limit), icon('right', 16)),
    h('div.why', h('p', r.why), h('p', h('b', '이렇게 해 '), r.fix), h('p.mute', '근거 ' + r.law, r.src === 'known' ? ' · 숫자를 원문으로 확인 못 했어. 확인 필요' : ` · 확인 ${r.asOf}`)));

  function drawPath(pp) {
    path.replaceChildren(h('h2', '인허가 경로'),
      h('div.pathtop', h('div', h('p.big', pp.type), h('ul', pp.reasons.map(t => h('li', t)))),
        h('dl', h('dt', '설계'), h('dd', pp.architectNote + '.'), h('dt', '직접 시공'), h('dd', badge(pp.selfBuild.ok ? 'ok' : isComplex(store.project) ? 'info' : 'fail', pp.selfBuild.ok ? '가능' : '불가'), ' ', pp.selfBuild.why + '.'), h('dt', '감리(따로 점검하는 사람)'), h('dd', pp.supervision + '.'))),
      note('info', '이 앱은 건축사에게 넘길 수준까지 만들어 비용과 시간을 줄이는 도구야. 설계 도장, 전기, 가스, 정화조는 자격 있는 사람이 해야 해.'),
      h('div.scroll', { tabIndex: 0, role: 'region', 'aria-label': '인허가 순서표' }, h('table', h('thead', h('tr', ['할 일', '누가', '걸리는 시간', '알아둘 것'].map(t => h('th', t)))), h('tbody', pp.steps.map(s => h('tr', h('td', h('b', s.name)), h('td', s.who), h('td', s.time), h('td', s.desc)))))),
      h('div.row', btn('서류 만들러 가기', () => ctx.go('docs'), { icon: 'check', kind: 'primary' }), btn('법령 원문 보기', () => ctx.go('law'), { icon: 'book' })));
  }
  const all = BUY.flatMap(g => g.items), prog = h('span.mute');
  const count = () => { const c = store.ext('site', INIT).checks; prog.textContent = `${all.filter(i => c[i[0]]).length} / ${all.length} 확인`; };
  function drawBuy() {
    const c = store.ext('site', INIT).checks;
    buy.replaceChildren(h('div.ruleshead', h('h2', '땅 사기 전 확인'), prog), h('div.buygrid', BUY.map(g => h('section', h('h3', g.name), g.items.map(([id, t, desc, ln, url]) => h('div.item', h('input', { type: 'checkbox', id: 'buy-' + id, checked: !!c[id], onchange: e => { const v = e.target.checked; store.setExt('site', o => { o.checks[id] = v; }, INIT); } }), h('div', h('label', { htmlFor: 'buy-' + id }, t), h('p', desc), ln && h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, ln + ' 열기'))))))));
    count();
  }

  function sync() {
    syncs.forEach(f => f()); const s = site(), z = ZONES[s.zone], v = ((s.north + 180) % 360) - 180;
    if (document.activeElement !== nIn) nIn.value = v; nOut.textContent = v === 0 ? '화면 위가 북쪽' : `${v > 0 ? '오른쪽' : '왼쪽'}으로 ${fmt.n(Math.abs(v), 1)}도`;
    zoneHint.textContent = z ? `${s.zone}: ${z.note}. 건폐율 ${z.bcr}%까지, 용적률은 조례가 ${z.farMin}~${z.far}% 안에서 정해.` : '';
  }
  root.append(pageHead('땅·법규', '땅을 그리고 건물을 놓으면 종류에 맞는 법 기준을 바로 따져 줘.', btn('네모로 시작', rect, { icon: 'edit' }), btn('자리 자동 잡기', place, { icon: 'site', kind: 'primary' })),
    h('div.work', h('div.left', canvas.el, north, under.el), h('div.side', kindBox, quick, verdict, picked)), form, cap.el, table, path, buy);
  const update = () => { under.sync(); canvas.draw(); sync(); cap.draw(); drawResults(); refreshPicked(); };
  drawPicked(null); drawBuy(); sync(); under.sync(); canvas.draw(); cap.draw(); drawResults();
  offs.push(store.subscribe((_, why) => { if (why === 'ext:site') return count(); if (why === 'ext:capacity') return cap.draw(); if (why === 'ext:siteImage') return under.sync(); if (String(why).startsWith('ext:')) return; const s = canvas.sel; if (s && s.kind !== 'h' && s.i >= site().poly.length) canvas.select(null); update(); if (why === 'remote' || why === '불러오기') drawBuy(); }));
  return () => { offs.forEach(f => f()); canvas.destroy(); cap.destroy(); under.destroy(); };
}
