// 땅 정보 입력. 줄을 누르면 여는 창 하나가 한 항목이다. 값은 '저장'을 눌러야 바뀐다
import { h, icon, field, modal, fmt, group, row, btn } from '../core/ui.js';
import { bboxOf } from '../core/model.js';
import { ZONES } from '../engine/rules.js';
import { USES, useId } from '../data/uses.js';

const FACE = { N: '북쪽', S: '남쪽', E: '동쪽', W: '서쪽' }, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LAND = { 대: '대(집터)', 전: '전(밭)', 답: '답(논)' }, CAUTION = [['nearForest', '산에서 50m 안', '산사태 위험을 같이 살펴'], ['disaster', '재해취약지역', ''], ['farmPromo', '농업진흥지역', '농사 위주로 묶인 땅']];
/** 변 이름. 같은 쪽을 보는 변이 둘 이상이면 번호를 붙인다 */
export const edgeName = (edges, i) => { const same = edges.filter(e => e.face === edges[i].face); return `${FACE[edges[i].face]} 변${same.length > 1 ? ' ' + (same.indexOf(edges[i]) + 1) : ''}`; };
export const northText = deg => { const v = ((deg + 180) % 360 + 360) % 360 - 180; return Math.abs(v) < .05 ? '화면 위쪽' : `${v > 0 ? '오른쪽' : '왼쪽'}으로 ${fmt.n(Math.abs(v), 1)}도`; };
/** 열린 창 닫기(취소와 같다) */
export const shut = el => el.closest('dialog')?.dispatchEvent(new Event('cancel', { cancelable: true }));

/** createInputs({store, canvas, pickImage}) → {open: {이름: () => Promise<바꿨나>}, rows(이름들), value(이름)} */
export function createInputs({ store, canvas, pickImage }) {
  const site = () => store.project.site, edges = () => store.derived.edges, box = () => bboxOf(site().poly.map(([x, y]) => ({ x, y, w: 0, h: 0 })));
  /** 창 하나. apply(site, project) 는 저장을 눌렀을 때 한 번 */
  async function ask(title, parts, apply, { lead, ok = '저장', label = title } = {}) {
    const body = h('div.ed', lead && h('p.mute', lead), parts), done = modal({ title, body, actions: [{ label: '취소', value: false }, { label: ok, value: true, kind: 'primary' }] }), dlg = body.closest('dialog'); dlg.classList.add('v-site');
    body.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input:not([type=checkbox])')) { e.preventDefault(); dlg.querySelector('footer .primary').click(); } });
    if (!await done) return false; store.update(p => apply(p.site, p), label); return true;
  }
  const num = (label, value, more = {}) => field(label, { type: 'number', value, inputmode: 'decimal', ...more }), n = el => Number.isFinite(el.value()) ? el.value() : 0, link = (t, url) => h('a.out', { href: url, target: '_blank', rel: 'noopener noreferrer' }, t);

  const open = {
    address(o) { const a = field('주소 또는 지번', { value: store.project.meta.address, placeholder: '예: 행복면 새터리 12-3' }); return ask('주소', a, (_, p) => { p.meta.address = a.value().trim(); }, o); },
    async size(o) {
      const b = box(), W0 = Math.round(b.w) / 1000, T0 = Math.round(b.h) / 1000, w = num('가로', W0, { min: 3, max: 500, step: .1, suffix: 'm' }), t = num('세로', T0, { min: 3, max: 500, step: .1, suffix: 'm' }), area = h('p.sum'), warn = h('p.mute', { hidden: true }, '지금 땅 모양을 네모로 바꾸고 도로는 하나만 남겨. 되돌리기로 돌아올 수 있어.');
      const draw = () => { const a = n(w) * n(t); area.textContent = a > 0 ? fmt.area(a) : ''; warn.hidden = n(w) === W0 && n(t) === T0 && site().poly.length === 4; }; w.input.addEventListener('input', draw); t.input.addEventListener('input', draw); draw();
      const trace = h('div.rows', row({ title: '지적도 깔고 따라 그리기', sub: '네모가 아니면 이게 정확해', icon: 'folder', onclick: e => { pickImage(); shut(e.target); } }));
      return ask('땅 크기', [h('div.two', w, t), area, warn, trace], (s) => {
        const W = Math.round(clamp(n(w), 3, 500) * 1000), T = Math.round(clamp(n(t), 3, 500) * 1000); if (n(w) === W0 && n(t) === T0 && s.poly.length === 4) return; canvas.select(null); s.poly = [[0, 0], [W, 0], [W, T], [0, T]]; s.roads = s.roads.slice(0, 1).map(r => ({ ...r, edge: 0 })); }, { ...o, label: '네모난 땅' });
    },
    zone(o) {
      const note = h('p.mute'), z = field('용도지역(땅마다 정해진 쓰임새)', { value: site().zone, options: Object.keys(ZONES), onchange: () => draw() }), d = field('겹친 지구', { value: site().district || '없음', options: ['없음', '자연취락지구', '지구단위계획구역'] }), draw = () => { const v = ZONES[z.value()]; note.textContent = v ? `${v.note}. 땅의 ${v.bcr}%까지 덮고, 다 더한 넓이는 조례가 ${v.farMin}~${v.far}% 안에서 정해.` : ''; }; draw();
      return ask('용도지역', [z, note, d, h('p.mute', '잘 모르겠으면 ', link('토지이음', 'https://www.eum.go.kr'), '에 지번을 넣어 봐. 첫 줄에 나와.')], s => { if (s.zone !== z.value()) { s.zone = z.value(); s.ordBcr = 0; s.ordFar = 0; } s.district = d.value(); }, o);
    },
    road(o) {
      const L = edges().map((e, i) => { const r = site().roads.find(q => q.edge === i), w = num('도로 폭', (r?.width || 4000) / 1000, { min: .5, step: .1, suffix: 'm' }), dead = num('막다른 길이면 길이', (r?.deadEnd || 0) / 1000, { min: 0, step: 1, suffix: 'm' }), more = h('div.two', { hidden: !r }, w, dead), on = field(`${edgeName(edges(), i)} (${fmt.m(e.len)})`, { type: 'checkbox', value: !!r, onchange: v => { more.hidden = !v; } }); return { i, r, w, dead, on, el: h('div.edge', on, more) }; });
      return ask('도로', L.map(v => v.el), s => { s.roads = L.filter(v => v.on.value()).map(v => { const dead = clamp(Math.round(n(v.dead) * 1000), 0, 5e5), q = { ...v.r, edge: v.i, width: clamp(Math.round(n(v.w) * 1000), 500, 60000) }; if (dead || v.r?.deadEnd) q.deadEnd = dead; return q; }); }, { lead: '길에 닿는 쪽을 켜. 폭은 지적도에서 재고, 통과되는 길이면 막다른 길은 0으로 둬.', ...o });
    },
    water(o) { const w = field('물', { value: site().water, options: ['상수도', '지하수'] }), s0 = field('하수', { value: site().sewer, options: ['공공하수도', '정화조', '오수처리시설'] }); return ask('물과 하수', [w, s0], s => { s.water = w.value(); s.sewer = s0.value(); }, o); },
    ord(o) { const b = num('건폐율', site().ordBcr || '', { min: 0, max: 100, suffix: '%', placeholder: '비우면 나라 기준 상한' }), f = num('용적률', site().ordFar || '', { min: 0, max: 1500, suffix: '%', placeholder: '비우면 나라 기준 상한' }); return ask('조례 숫자', [b, f], s => { s.ordBcr = clamp(n(b), 0, 100); s.ordFar = clamp(n(f), 0, 1500); }, { lead: '시·군 도시계획조례에서 내 용도지역 숫자를 찾아 넣어. 넣으면 계산이 정확해져.', ...o }); },
    admin(o) { const a = field('동·읍·면', { value: site().admin || '', options: [['', '아직 모름'], '동', '읍', '면'], hint: '면이면 길 기준이 달라져' }), c = field('지목(서류에 적힌 땅 종류)', { value: site().landCategory, options: ['대', '전', '답', '과수원', '임야', '잡종지', '목장용지', '기타'].map(v => [v, LAND[v] || v]) }); return ask('동네와 지목', [a, c], s => { if ((s.admin || '') !== a.value()) { s.admin = a.value(); s.eupmyeon = a.value() !== '동'; } s.landCategory = c.value(); }, o); },
    climate(o) { const c = field('단열 지역', { value: site().climate, options: ['중부1', '중부2', '남부', '제주'], hint: '강원 대부분과 경기 북부는 중부1' }); return ask('단열 지역', c, s => { s.climate = c.value(); }, o); },
    risk(o) { const sl = num('땅 경사', site().slopePct, { min: 0, max: 100, step: 1, suffix: '%', hint: '10m 가서 1m 오르면 10%' }), L = CAUTION.map(([k, t, hint]) => [k, field(t, { type: 'checkbox', value: !!site()[k], hint: hint || null })]); return ask('경사와 주의 지역', [sl, ...L.map(v => v[1])], s => { s.slopePct = clamp(n(sl), 0, 100); L.forEach(([k, e]) => { if (!!s[k] !== e.value()) s[k] = e.value(); }); }, o); },
    price(o) { const l = num('땅값', site().landPricePerM2, { min: 0, step: 10000, suffix: '원/㎡', hint: '예산 화면에서 써' }), g = num('개별공시지가', site().publicPrice || '', { min: 0, step: 1000, suffix: '원/㎡', hint: '농지 부담금 계산에 써' }); return ask('땅값', [l, g], s => { s.landPricePerM2 = Math.max(0, n(l)); if (n(g) || s.publicPrice) s.publicPrice = Math.max(0, n(g)); }, o); },
    north(o) {
      const now = ((site().north + 180) % 360 + 360) % 360 - 180, out = h('p.sum', { 'aria-live': 'polite' }), pin = h('div.compass', { html: '<svg viewBox="-50 -50 100 100" width="120" height="120" aria-hidden="true"><circle r="46" fill="var(--panel)"/><g><path d="M0 -36L11 14L0 6L-11 14Z" fill="var(--accent)"/><text y="34" text-anchor="middle" font-size="15" font-weight="700" fill="var(--ink)">북</text></g></svg>' }), r = field('북쪽 각도', { type: 'range', min: -180, max: 180, step: 1, oninput: () => draw() }); r.input.value = now;
      const draw = () => { const v = Number(r.input.value); pin.querySelector('g').setAttribute('transform', `rotate(${v})`); out.textContent = northText(v); r.input.setAttribute('aria-valuetext', out.textContent); }; draw();
      return ask('북쪽 방향', [pin, out, r], s => { const v = Number(r.input.value); if (v !== Math.round(now)) s.north = (v + 360) % 360; }, { lead: '지적도를 기준으로 북쪽이 어디인지 맞춰. 햇빛 기준이 여기서 나와.', ...o });
    },
    kind(o) { const note = h('p.mute'), k = field('건물 종류', { value: useId(store.project), options: Object.entries(USES).map(([v, u]) => [v, u.name]), onchange: () => draw() }), draw = () => { const u = USES[k.value()]; note.textContent = `${u.desc}. 법으로는 ${u.legal}. 종류만 바꾸면 평면은 그대로야.`; }; draw(); return ask('건물 종류', [k, note], (_, p) => { p.house.use = k.value(); }, o); }
  };
  const INFO = {
    address: ['주소', 'search', () => store.project.meta.address || '안 적음'], size: ['땅 크기', 'ruler', () => fmt.area(store.derived.areas.site)], zone: ['용도지역', 'site', () => site().zone + (site().district && site().district !== '없음' ? `, ${site().district}` : '')],
    road: ['도로', 'right', () => site().roads.length ? site().roads.filter(r => edges()[r.edge]).map(r => `${FACE[edges()[r.edge].face]} ${fmt.m(r.width)}`).join(', ') : '닿는 길 없음'], water: ['물과 하수', 'drop', () => `${site().water}, ${site().sewer}`], north: ['북쪽 방향', 'left', () => northText(site().north || 0)], kind: ['건물 종류', 'home', () => USES[useId(store.project)].name],
    ord: ['조례 숫자', null, () => site().ordBcr || site().ordFar ? [site().ordBcr && `건폐율 ${site().ordBcr}%`, site().ordFar && `용적률 ${site().ordFar}%`].filter(Boolean).join(', ') : '안 넣음'], admin: ['동네와 지목', null, () => `${site().admin || '모름'}, ${LAND[site().landCategory] || site().landCategory}`], climate: ['단열 지역', null, () => site().climate],
    risk: ['경사와 주의 지역', null, () => [`${fmt.n(site().slopePct)}%`, ...CAUTION.filter(c => site()[c[0]]).map(c => c[1])].join(', ')], price: ['땅값', null, () => site().landPricePerM2 ? `㎡당 ${fmt.man(site().landPricePerM2)}` : '안 적음']
  };
  const one = (k, more = {}) => Object.assign(row({ title: INFO[k][0], value: INFO[k][2](), onclick: () => open[k](), ...more }), { id: 'site-' + k });
  return { open, title: k => INFO[k][0], value: k => INFO[k][2](), row: one, rows: ks => ks.map(k => one(k)) };
}
