// 단열 탭: 답 한 줄 → 걸린 것 → 열이 새는 곳과 난방비 → 벽 속 온도. 층 고치기와 조건은 접어 둔다
import { h, btn, field, badge, note, segmented, toast, fmt, more } from '../core/ui.js';
import { CITIES, FUELS, limitsOf, MATERIALS, WINDOWS, addInsulation, checkEnergy, enOpts, heatLoad, profile, uValue } from '../engine/energy.js';
import { answer, binder, count, resultList } from './list.js';
import { sectionSvg } from './section-graph.js';

const INIT = { st: {}, en: {} }, PART = [['wall', '외벽'], ['roof', '지붕'], ['floor', '1층 바닥']];
export function energyTab({ store }) {
  let part = 'wall', rows = [], shown = '';
  const o = () => enOpts(store.project), set = k => v => store.setExt('engineering', e => { e.en[k] = v; }, INIT), B = binder(field), graph = h('div.graph'), bar = h('div.bar'), uBox = h('div.ubox', { 'aria-live': 'polite' }), editor = h('div.editor'), loss = h('div.loss'), list = resultList();
  /** 층을 고친다. redraw=false면 타자 치는 칸을 건드리지 않는다 */
  const edit = (fn, redraw = true) => { const cur = o(), L = cur.layers[part].map(l => [...l]); fn(L); if (redraw) shown = ''; store.setExt('engineering', e => { if (e.en.sys !== cur.key) e.en.layers = {}; e.en.sys = cur.key; (e.en.layers ||= {})[part] = L; }, INIT); };
  const cond = h('div.assume', h('div.fields',
    B.add('가까운 도시', () => o().city.name, v => store.setExt('engineering', e => { e.en.city = v; e.en.to = null; e.en.hdd = null; }, INIT), { options: CITIES.map(c => c.name), hint: '설계 외기온을 정해' }), B.add('바깥 온도', () => o().to, set('to'), { type: 'number', step: .1, suffix: '도' }),
    B.add('실내 온도', () => o().ti, set('ti'), { type: 'number', step: .5, suffix: '도' }), B.add('실내 습도', () => o().rh, set('rh'), { type: 'number', min: 10, max: 95, suffix: '%' }),
    B.add('창', () => o().winU, v => set('winU')(+v), { options: WINDOWS, hint: '창틀 포함 열관류율' }), B.add('현관문 열관류율', () => o().doorU, set('doorU'), { type: 'number', min: .4, step: .1 }),
    B.add('열회수 환기장치 있음', () => o().hrv, set('hrv'), { type: 'checkbox' }), B.add('틈새바람', () => o().leak, set('leak'), { type: 'number', min: 0, step: .05, suffix: '회/시', hint: '기밀 시공 0.1, 보통 0.2, 허술 0.5' }),
    B.add('연료', () => o().fuel, v => store.setExt('engineering', e => { e.en.fuel = v; e.en.price = null; e.en.eff = null; }, INIT), { options: Object.entries(FUELS).map(([k, f]) => [k, f.label]) }), B.add('연료 단가', () => o().price, set('price'), { type: 'number', min: 0, step: .01, suffix: '원/단위' }),
    B.add('보일러 효율', () => o().eff, set('eff'), { type: 'number', min: 30, suffix: '%', hint: '히트펌프는 260처럼 100을 넘어' }), B.add('난방도일(추운 정도 합계)', () => o().hdd, set('hdd'), { type: 'number', min: 0, step: 50, suffix: '도·일', hint: '18도 기준 어림값. 확인 필요' })));

  function drawEditor() {
    const cur = o(), L = cur.layers[part], k = JSON.stringify([part, L]); if (k === shown) return; if (editor.contains(document.activeElement) && document.activeElement.type === 'number' && shown) { shown = k; return; } shown = k;
    const num = (v, i, j, label, step) => h('input', { type: 'number', value: v, min: 0, step, 'aria-label': `${i + 1}번 층 ${label}`, oninput: e => { const x = parseFloat(e.target.value); if (Number.isFinite(x) && x >= 0) edit(a => { a[i][j] = x; }, false); } });
    const name = (l, i) => h('select', { 'aria-label': `${i + 1}번 층 재료`, onchange: e => { const m = MATERIALS.find(q => q[0] === e.target.value); if (m) edit(a => { a[i] = [m[0], m[0] === l[0] ? l[1] : m[1], m[2]]; }); } }, !MATERIALS.some(m => m[0] === l[0]) && h('option', { value: l[0], selected: true }, l[0]), MATERIALS.map(m => h('option', { value: m[0], selected: m[0] === l[0] }, m[0])));
    editor.replaceChildren(h('div.scroll', { tabIndex: 0, role: 'region', 'aria-label': '층 편집 표' }, h('table', h('thead', h('tr', h('th', ''), h('th', part === 'floor' ? '재료 (땅에서 실내로)' : '재료 (바깥에서 실내로)'), h('th', '두께 mm'), h('th', '열전도율'), h('th', ''))),
      h('tbody', L.map((l, i) => h('tr', h('td', String(i + 1)), h('td', name(l, i)), h('td', num(l[1], i, 1, '두께', 1)), h('td', num(l[2], i, 2, '열전도율', .001)), h('td.tools', btn('', () => edit(a => { a.splice(i - 1, 0, a.splice(i, 1)[0]); }), { icon: 'back', kind: 'ghost', title: `${i + 1}번 층을 바깥쪽으로`, disabled: i === 0 }), btn('', () => edit(a => a.splice(i, 1)), { icon: 'trash', kind: 'ghost', title: `${i + 1}번 층 지우기`, disabled: L.length <= 1 }))))))),
      h('div.row', btn('층 추가', () => edit(a => a.splice(Math.max(1, a.length - 1), 0, ['비드법 2종 단열재(회색)', 50, .031])), { icon: 'plus' }), btn('기본값으로', () => { const cur = o(); shown = ''; store.setExt('engineering', e => { if (e.en.layers) delete e.en.layers[part]; e.en.sys = cur.key; }, INIT); }, { icon: 'undo', disabled: !cur.edited[part] })),
      h('p.mute', '열전도율은 낮을수록 따뜻해. 0은 셈에서 빼는 얇은 막이나 공기길이야. 나무 뼈대 층은 뼈대로 새는 열까지 섞은 값이라 제품 카탈로그 숫자보다 높아.'));
  }
  function fit() { // 뼈대가 아닌 단열재 층을 두껍게
    const cur = o(), lim = limitsOf(store.project)[part], u = uValue(cur.layers[part], part); if (+u.U.toFixed(3) <= lim) return toast('이미 기준을 지켜');
    const i = u.rows.findIndex(r => !r.out && /단열재|EPS|XPS|우레탄 보드|미네랄/.test(r.n) && !/스터드|서까래/.test(r.n)), k = i >= 0 ? u.rows[i].k : .031, more = addInsulation(u.U, lim, k); edit(a => { if (i >= 0) a[i][1] = +a[i][1] + more; else a.splice(Math.max(1, a.length - 1), 0, ['비드법 2종 단열재(회색)', more, .031]); }); toast(`단열재 ${more}mm 더 넣었어`); }
  function drawGraph() {
    const cur = o(), f = profile(cur.layers[part], part, { ti: cur.ti, rh: cur.rh, to: cur.to }), lim = limitsOf(store.project)[part], ok = +f.U.toFixed(3) <= lim;
    bar.replaceChildren(segmented(PART, part, v => { part = v; shown = ''; draw(); }, '부위'), h('span.mute', `${cur.climate} 기준`));
    graph.innerHTML = sectionSvg({ f, c: { ti: cur.ti, to: cur.to }, px: graph.clientWidth || 640, ground: part === 'floor' });
    uBox.replaceChildren(...[h('div.big', h('b', f.U.toFixed(3)), h('span', '열이 새는 정도(열관류율) W/㎡K')), h('p', ok ? `기준 ${lim.toFixed(3)} 이하를 지켜.` : [badge('fail', '기준 미달'), ` ${lim.toFixed(3)} 이하여야 해.`]), !ok && btn('기준에 맞추기', fit, { kind: 'primary' }), h('div', h('p.mute', `전체 두께 ${fmt.n(f.thick)}mm, 안쪽 표면 ${fmt.n(f.Ts, 1)}도, 이슬점(물 맺히는 온도) ${fmt.n(f.dew, 1)}도`), f.wet && part !== 'floor' && h('p', badge('warn', '속 결로'), ` ${f.wetBetween.filter(Boolean).join('과 ')} 사이`))].filter(Boolean));
  }
  function drawLoss() {
    const cur = o(), H = heatLoad(store.project, store.derived, cur), P = [...H.parts].filter(x => x.W > 0).sort((a, b) => b.W - a.W), top = P[0]?.W || 1, F = H.fuel;
    loss.replaceChildren(h('h2', '열이 새는 곳과 난방비'), h('div.lossgrid', h('div', h('p.mute', `바깥 ${fmt.n(cur.to, 1)}도, 실내 ${fmt.n(cur.ti, 1)}도일 때 열이 새는 곳`), h('div.bars', P.map(x => h('div.barrow', h('span', x.name), h('div.track', h('i', { style: { width: Math.max(1, x.W / top * 100) + '%' } })), h('span.num', `${fmt.n(x.W)}W`), h('span.num.mute', fmt.n(x.W / H.W * 100) + '%')))), P[0] && h('p', h('b', '가장 많이 새는 곳: ' + P[0].name + '. '), { wall: '외벽 단열을 늘리면 바로 줄어.', window: '창 등급을 한 단계 올리거나 북쪽 창을 줄여.', air: cur.hrv ? '틈을 테이프로 막는 기밀 시공이 가장 싸게 먹혀.' : '열회수 환기장치를 달면 크게 줄어.', roof: '지붕 단열을 늘려.', floor: '바닥 단열을 늘려.' }[P[0].id] || '이음새 상세를 도면대로 지켜.')),
      h('dl', H.units && h('dt', H.homes ? H.shops ? '집·가게마다' : '집마다' : '가게마다'), H.units && h('dd', H.units.map(u => h('div', h('b', `${u.name} ${fmt.n(u.kW, 1)}kW`), u.boiler ? ` 보일러 ${Math.ceil(u.boiler)}kW급` : ' 냉난방기'))), h('dt', H.units ? H.homes ? `집 ${H.homes}채 합` : '가게 합' : '난방부하'), h('dd', h('b', fmt.n(H.kW, 1) + 'kW'), ` 1㎡에 ${fmt.n(H.perM2)}W`), H.boiler > 0 && h('dt', H.units ? '보일러(집마다)' : '보일러'), H.boiler > 0 && h('dd', h('b', `${fmt.n(Math.ceil(H.boiler))}kW급`), H.boiler > H.need + .1 ? ` 온수(분당 10L를 35도 데우기)가 ${fmt.n(H.dhw, 0)}kW라 난방(${fmt.n(H.need, 1)}kW)보다 커` : ' 여유 25% 포함. 온수는 따로 확인'), h('dt', '1년 난방 열량'), h('dd', h('b', fmt.n(H.demand) + 'kWh'), ` 1㎡에 ${fmt.n(H.demandM2)}kWh`), h('dt', `${F.label} 사용량`), h('dd', `${fmt.n(F.amount)}${F.unit}`), h('dt', '1년 난방비'), h('dd', h('b.cost', '약 ' + fmt.man(F.cost)), ` 겨울 5개월로 나누면 달마다 ${fmt.man(F.cost / 5)}`))),
      h('p.mute', `${F.note}. 온수·취사·기본요금은 뺐고, 햇볕과 생활 습관에 따라 30% 넘게 달라져.`));
  }
  function draw() { rows = checkEnergy(store.project, store.derived); drawGraph(); drawEditor(); drawLoss(); list.draw(rows); B.sync(); const c = count(rows), H = heatLoad(store.project, store.derived, o()), cost = H.fuel.cost > 0 ? `1년 난방비는 약 ${fmt.man(H.fuel.cost)}(추정).` : ''; sum.replaceChildren(c.fail ? answer(`${c.fail}곳이 기준에 못 미쳐`, `${rows.filter(r => r.status === 'fail').slice(0, 3).map(r => r.title).join(', ')}. ${cost}`, 'fail') : answer('단열 기준 통과', `${c.warn ? `확인할 것 ${c.warn}개. ` : ''}${cost}`)); }
  const sum = h('div.verdict'), el = h('div.tab', sum, note('info', '간이 계산이야. 에너지절약계획서와 단열재 두께 확정은 건축사에게 넘겨. 가스·전기 보일러 연결은 자격 있는 시공업체가 해야 해.'), list.el, loss,
    h('section', h('h2', '벽 속 들여다보기'), bar, h('div.work', h('div', graph, h('div.key', h('span', h('i.dash', { style: { background: '#cf2f66' } }), '온도'), h('span', h('i.dash.dot'), '이슬점. 온도 선보다 위로 가면 물이 맺혀'))), uBox), more('층 고치기', editor)), h('div', more('계산에 쓴 조건', cond)));
  const ro = new ResizeObserver(() => { if (el.isConnected && Math.abs((graph._w || 0) - graph.clientWidth) > 4) { graph._w = graph.clientWidth; drawGraph(); } }); ro.observe(graph);
  return { el, draw, stop: () => ro.disconnect(), csv: () => { const cur = o(); return [['구분', '항목', '판정', '값', '기준', '조치', '근거'], ...rows.map(r => [r.group, r.title, { ok: '통과', warn: '주의', fail: '위반', info: '확인' }[r.status], r.value, r.limit, r.fix, r.law]), [], ['부위', '층(바깥→안)', '두께 mm', '열전도율 W/mK'], ...PART.flatMap(([k, l]) => cur.layers[k].map(x => [l, ...x]))]; } };
}
