// 튼튼함 탭: 답 한 줄 → 걸린 것 → 평면 그림. 부재표와 가정값은 접어 둔다
import { h, field, badge, note, segmented, fmt, more } from '../core/ui.js';
import { SNOW, SOILS, WINDS, WOOD, engOpts, members, checkStructure } from '../engine/structure.js';
import { answer, binder, count, resultList } from './list.js';
import { KEY, planSvg, stateOf } from './plan-map.js';

const INIT = { st: {}, en: {} };
export function structTab({ store }) {
  let fi = 0, mode = 'span', sel, first = true, M = null, rows = [];
  const opt = () => engOpts(store.project), set = k => v => store.setExt('engineering', o => { o.st[k] = v; }, INIT), B = binder(field);
  const map = h('div.map', { tabIndex: 0, role: 'region', 'aria-label': '구조 평면 그림' }), bar = h('div.bar'), key = h('div.key'), pick = h('div.pick', { 'aria-live': 'polite' }), verdict = h('div.verdict'), list = resultList(), table = h('div.members');
  const form = h('div.assume', h('p.mute', '주소로 어림해 넣었어. 우리 땅 값으로 고쳐.'), h('div.fields',
    B.add('지상적설(땅에 쌓이는 눈)', () => opt().snow, v => set('snow')(+v), { options: SNOW, hint: 'kN/㎡. 0.5는 50kg/㎡' }), B.add('기본풍속', () => opt().wind, v => set('wind')(+v), { options: WINDS, hint: 'm/s. 지역 표 확인 필요' }),
    B.add('지진구역', () => opt().zone, set('zone'), { options: [['I', 'I (대부분 지역)'], ['II', 'II (강원 북부·제주)']] }), B.add('땅이 버티는 힘', () => opt().soil, v => set('soil')(+v), { options: SOILS, hint: 'kN/㎡. 100이면 1㎡에 10톤' }),
    B.add('지반조사로 확인한 값', () => opt().soilTested, set('soilTested'), { type: 'checkbox' }), B.add('나무 종류', () => opt().species, set('species'), { options: Object.entries(WOOD).map(([k, v]) => [k, v.label]) }),
    B.add('장선·서까래 간격', () => opt().spacing, v => set('spacing')(+v), { options: [['305', '305mm (촘촘)'], ['406', '406mm (표준)'], ['610', '610mm (성김)']] }), B.add('콘크리트 슬래브 두께', () => opt().slabT, set('slabT'), { type: 'number', min: 100, max: 400, step: 10, suffix: 'mm' }),
    B.add('동결심도(땅이 어는 깊이)', () => opt().frost, set('frost'), { type: 'number', min: 0, max: 2500, step: 50, suffix: 'mm', hint: '시·군 건축과에 물어봐' }), B.add('외쪽지붕 서까래를 안벽이 받침', () => opt().innerBearing, set('innerBearing'), { type: 'checkbox' }), B.add('안벽에도 합판을 대서 버팀', () => opt().innerShear, set('innerShear'), { type: 'checkbox' })));
  const chip = (c, t, k = 'box') => h('span', h('i.' + k, { style: { background: c } }), t);
  function drawMap() {
    const d = store.derived; fi = Math.min(fi, d.floors.length - 1); if (first) { first = false; const w = M.joist || M.ceiling; if (w) { fi = w.floor; sel = w.room.id; } } const f = d.floors[fi], frame = M.dead?.frame, had = map.contains(document.activeElement) ? document.activeElement.dataset.room : null;
    if (!frame && mode === 'header') mode = 'span';
    bar.replaceChildren(...[d.floors.length > 1 && segmented(d.floors.map((x, i) => [i, x.name]), fi, v => { fi = v; sel = null; drawMap(); }, '층'), segmented([['span', '바닥과 지붕'], ['shear', '버티는 벽'], ...(frame ? [['header', '문·창 위']] : [])], mode, v => { mode = v; drawMap(); }, '그림 종류')].filter(Boolean));
    if (M.empty || !f?.rooms.length) { map.replaceChildren(h('p.mute.pad', '방이 없어. 평면 설계에서 방부터 그려.')); key.replaceChildren(); pick.replaceChildren(); return; }
    const hgt = Math.min(innerHeight * .62, 620), px = Math.max(Math.min(620, 62 * f.bbox.w / 1000 + 60), Math.min(map.clientWidth || 700, hgt * (f.bbox.w + 1400) / (f.bbox.h + 1400))), wide = px > map.clientWidth + 2;
    map.innerHTML = planSvg({ p: store.project, d, M, fi, mode, sel, px }); map.firstChild.style.width = px + 'px'; if (had) map.querySelector(`[data-room="${CSS.escape(had)}"]`)?.focus({ preventScroll: true });
    const top = fi === d.floors.length - 1;
    key.replaceChildren(...(wide ? [h('span', '그림은 옆으로 밀어서 봐')] : []), ...(mode === 'span' ? [chip(KEY.ok, '여유 있음'), chip(KEY.warn, '빠듯함'), chip(KEY.fail, '너무 넓음(최대 경간 넘음)'), top && M.rafter?.ridge && chip(KEY.ridge, '용마루보와 받침', 'dash'), h('span', '화살표는 방 위 나무(장선)가 걸치는 방향')] : mode === 'shear' ? [chip(KEY.shear, '지진·바람을 버티는 막힌 벽(m)', 'dash')] : [chip(KEY.shear, '규격 나무 겹보', 'dash'), chip('#a65f00', 'LVL, 구조계산 필요', 'dash'), chip(KEY.ridge, '규격 밖', 'dash')]).filter(Boolean));
    drawPick();
  }
  function drawPick() {
    const f = store.derived.floors[fi], s = sel && M.rooms[f.id]?.[sel], r = f.rooms.find(x => x.id === sel);
    if (!r) return pick.replaceChildren(h('p.mute', '방을 누르면 계산이 펼쳐져.'));
    pick.replaceChildren(h('h3', r.name, ' ', s && badge(stateOf(s), { ok: '여유 있음', warn: '빠듯함', fail: '경간 초과' }[stateOf(s)])), s ? h('p', `${{ floor: '위에 윗층 바닥이 있어', flat: '위가 평지붕이야', roof: '위는 천장과 지붕이야' }[s.kind]}. 짧은 쪽 ${fmt.m(s.span)}, 최대 ${fmt.m(s.max)}까지. ${s.fits ? `${s.size}로 돼.` : `${fmt.m(s.span - s.max)} 줄이거나 보를 넣어.`}`) : h('p', '위가 뚫려 있어서 받칠 게 없어.'), s && h('details', h('summary', '계산 과정'), h('ol', s.calc.map(t => h('li', t)))));
  }
  map.addEventListener('click', e => { const g = e.target.closest('[data-room]'); if (g) { sel = sel === g.dataset.room ? null : g.dataset.room; drawMap(); } });
  map.addEventListener('keydown', e => { const g = e.target.closest?.('[data-room]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sel = g.dataset.room; drawMap(); } });
  const st = r => badge(r > 1.0001 ? 'fail' : r > .95 ? 'warn' : 'ok', fmt.n(r * 100) + '%');
  /** 도면·자재표로 옮길 부재표 */
  function memberRows() {
    const out = [], o = M.opts; if (M.empty) return out; const by = new Map();
    M.spans.forEach(s => { const k = [s.floorName, s.kind, s.size, s.fits].join(); const v = by.get(k); if (!v) by.set(k, { ...s, names: [s.room.name] }); else { v.names.push(s.room.name); if (s.ratio > v.ratio) Object.assign(v, { ratio: s.ratio, span: s.span }); } });
    by.forEach(s => out.push([`${s.floorName} ${{ floor: '윗층 바닥 장선', flat: '평지붕 장선', roof: '천장 장선' }[s.kind]}`.replace('장선', M.dead.frame ? '장선' : '슬래브'), s.names.join(', '), M.dead.frame ? `${s.size} @${o.spacing}` : `${s.t}mm, 아래 ${s.rebar.bar}@${s.rebar.s}`, fmt.m(s.span), s.ratio]));
    const R = M.rafter; if (R) { out.push(['서까래', `${R.type} 지붕`, `${R.size} @${o.spacing}`, fmt.m(R.span), R.ratio]); if (R.ridge) out.push(['용마루보', '지붕 꼭대기', R.ridge.size + ' (구조계산)', fmt.m(R.ridge.span), R.ridge.ratio]); }
    const hd = new Map(); M.header.forEach(q => { const k = [q.floorName, q.size, q.ok].join(), v = hd.get(k); if (!v) hd.set(k, { ...q, names: [`${q.name} ${fmt.n(q.w)}`] }); else { v.names.push(`${q.name} ${fmt.n(q.w)}`); if (q.ratio > v.ratio) v.ratio = q.ratio; v.w = Math.max(v.w, q.w); v.jack = Math.max(v.jack, q.jack); } });
    hd.forEach(q => out.push([`${q.floorName} 헤더`, Object.entries(q.names.reduce((a, x) => (a[x] = (a[x] || 0) + 1, a), {})).map(([k, c]) => c > 1 ? `${k} ${c}곳` : k).join(', '), `${q.size}, 받침 기둥 ${q.jack}개씩${q.lvl ? ' (구조계산)' : ''}`, fmt.m(q.w), q.ratio]));
    M.stud.forEach(s => out.push([`${s.floorName} ${s.ext ? '바깥벽' : '안벽'} 스터드`, '가장 무거운 벽', `${s.size} @${o.spacing}`, fmt.m(s.H), s.ratio]));
    if (M.wall) out.push(['RC 벽', '전체', `${M.wall.t}mm, 세로 ${M.wall.v.bar}@${M.wall.v.s} 가로 ${M.wall.h.bar}@${M.wall.h.s}`, '-', null]);
    out.push([M.footing.type, M.footing.where, `${M.footing.thick}mm, 위아래 ${M.footing.rebar.bar}@${M.footing.rebar.s} 최소`, `${fmt.n(M.footing.press, 1)} kN/㎡`, M.footing.ratio]); return out;
  }
  function draw() {
    const p = store.project, d = store.derived; M = members(p, d); rows = checkStructure(p, d, M); const c = count(rows), bad = rows.filter(r => r.status === 'fail'), over = rows.find(r => r.id === 'story-scope' && r.status !== 'ok');
    verdict.replaceChildren(M.empty ? answer('아직 따져 볼 집이 없어', '평면에서 방부터 그려.') : c.fail ? answer(`${c.fail}곳이 약해`, `${bad.slice(0, 3).map(r => r.title).join(', ')}${c.fail > 3 ? ' 등' : ''}. 아래에서 고치는 법을 봐.`, 'fail') : over ? answer('여기 계산만으로는 부족해', `${over.title}이야. 건축구조기술사가 처음부터 계산해야 해.`) : answer('규격 넘은 곳 없어', c.warn ? `미리 확인할 것만 ${c.warn}개 있어.` : '가정값이 맞을 때만 맞는 결과야.'));
    drawMap(); list.draw(rows);
    table.replaceChildren(h('p.mute', '이 크기를 도면과 자재표에 맞춰. 비율은 버틸 수 있는 힘 중 얼마를 쓰는지야.'), h('div.scroll', { tabIndex: 0, role: 'region', 'aria-label': '부재표' }, h('table', h('thead', h('tr', ['부재', '위치', '크기', '경간·압력', '사용 비율'].map(t => h('th', t)))), h('tbody', memberRows().map(r => h('tr', h('td', h('b', r[0])), h('td', r[1]), h('td', r[2]), h('td.num', r[3]), h('td', r[4] === null ? '-' : st(r[4]))))))));
    B.sync();
  }
  const el = h('div.tab', verdict, note('warn', h('b', '예비 검토야. 구조계산서가 아니야. '), '허가·착공 서류는 건축사나 건축구조기술사가 계산하고 도장을 찍어야 해.'), list.el,
    h('section', h('h2', '방마다 살펴보기'), bar, h('div.work', h('div', map, key), pick)), h('div', more('나무·철근 크기(부재표)', table), more('계산에 쓴 가정값', form)));
  const ro = new ResizeObserver(() => { if (M && el.isConnected && Math.abs((map._w || 0) - map.clientWidth) > 4) { map._w = map.clientWidth; drawMap(); } }); ro.observe(map);
  return { el, draw, stop: () => ro.disconnect(), csv: () => [['구분', '항목', '판정', '값', '기준', '조치', '근거'], ...rows.map(r => [r.group, r.title, { ok: '통과', warn: '주의', fail: '위반', info: '확인' }[r.status], r.value, r.limit, r.fix, r.law]), [], ['부재', '위치', '크기', '경간·압력', '사용 비율(%)'], ...memberRows().map(r => [r[0], r[1], r[2], r[3], r[4] === null ? '' : Math.round(r[4] * 100)])] };
}
