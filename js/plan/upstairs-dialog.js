// '위층 올리기' 창: 층수 고르기 → 안 세 가지(작은 평면·넓이·돈·법) → 한 번에 적용. 계산은 upstairs.js
import { boxOf } from '../core/units.js';
import { derive, MAX_FLOORS } from '../core/model.js';
import { h, btn, fmt, note, toast, icon } from '../core/ui.js';
import { computeCost } from '../engine/cost.js';
import { checkRules, permitPath } from '../engine/rules.js';
import { floorCap } from '../site/capacity.js';
import { raisePlans, highNotes, frameCheck } from './upstairs.js';
import { addFloor, clone } from './geom.js';
import { thumb } from './templates-dialog.js';
const css = () => document.querySelector('link[data-v=upstairs]') ? null : new Promise(ok => { const l = h('link', { rel: 'stylesheet', href: new URL('../../css/upstairs.css', import.meta.url).href, dataset: { v: 'upstairs' } }); l.onload = l.onerror = ok; document.head.append(l); setTimeout(ok, 1500); });
/** 계산은 일꾼(Worker)에게. 못 쓰는 곳이면 여기서 바로 */
function solve(project, target, stop) {
  const here = () => new Promise(ok => setTimeout(() => ok(raisePlans(project, { target })), 30)); let w; try { w = new Worker(new URL('./upstairs-worker.js', import.meta.url), { type: 'module' }); } catch { return here(); }
  return new Promise((ok, no) => { stop(() => w.terminate()); w.onmessage = e => { w.terminate(); e.data.r ? ok({ ...e.data.r, plans: e.data.r.plans.map(v => ({ ...v, d: derive(v.project) })) }) : no(new Error(e.data.err)); }; w.onerror = e => { e.preventDefault(); w.terminate(); here().then(ok, no); }; w.postMessage({ project: clone(project), target }); });
}
const cost = (p, d) => { try { return computeCost(p, d).total; } catch (e) { console.warn('공사비 어림 실패', e); return null; } };
/** 새로 생기거나 바뀐 방에 점선 테두리 */
const mark = (f, ids) => f.rooms.filter(r => ids.includes(r.id)).map(r => `<rect x="${r.x + 90}" y="${r.y + 90}" width="${r.w - 180}" height="${r.h - 180}" fill="none" stroke="var(--bad)" stroke-width="130" stroke-dasharray="380 230"/>`).join('');
const count = l => { const m = new Map(); l.forEach(t => { const k = t.replace(/ \d+$/, ''); m.set(k, (m.get(k) || 0) + 1); }); return [...m].map(([k, n]) => n > 1 ? `${k} ${n}개` : k).join(', '); };
const pic = (f, bb, ids, cap) => h('figure', { html: thumb(f, bb).replace('</svg>', mark(f, ids) + '</svg>') }, h('figcaption', cap));

/** 고르면 한 번에 바꾼다. onDone({floor: 새로 생긴 첫 층 번호(0부터), how}) */
export async function openUpstairs({ store, commit, onDone = () => {}, target: want }) {
  const P = store.project, D = store.derived, n = P.house.floors.length; if (n >= MAX_FLOORS) { toast(raisePlans(P).why[0], 'bad'); return null; }
  let lift = null; try { lift = (await import('./lift.js')).addLift || null; } catch { /* 엘리베이터 계산이 아직 없으면 체크를 숨긴다 */ }
  await css(); const hasLift = P.house.floors.some(f => f.rooms.some(r => r.type === 'lift')); let target = Math.min(MAX_FLOORS, Math.max(n + 1, want || n + 1)), withLift = false, run = 0, kill = () => {}, res = null;
  const dlg = h('dialog.modal.wide.pl-up'), title = h('h3'), seg = h('div.seg', { role: 'group', 'aria-label': '몇 층까지' }), out = h('div', { 'aria-live': 'polite' }), close = () => { kill(); run++; dlg.close(); dlg.remove(); }, was = { cost: cost(P, D), permit: permitPath(P, D), rules: checkRules(P, D) };
  const top = () => { title.textContent = `${target}층${target - n > 1 ? '까지' : ''} 올리기`; seg.replaceChildren(...Array.from({ length: MAX_FLOORS - n }, (_, i) => n + 1 + i).map(v => h('button', { type: 'button', 'aria-pressed': String(v === target), onclick: () => { if (v === target) return; target = v; go(); } }, `${v}층`))); selfBox(); };
  async function go() {
    top(); kill(); kill = () => {}; const me = ++run; out.replaceChildren(h('p.up-wait', '계단 자리와 위층 방을 맞춰 보는 중')); let r; try { r = await solve(P, target, f => { kill = f; }); } catch (e) { console.error(e); r = { plans: [], why: ['계산하다가 오류가 났어. 아래 직접 하기로 빈 층을 올려 봐.'] }; }
    if (me !== run) return; res = r; show();
  }
  function show() {
    const { plans, why } = res; if (!plans.length) { out.replaceChildren(note('warn', h('b', '알아서 올릴 수 있는 안이 없어'), why.map(t => h('p', t)))); self.open = true; return; }
    const list = plans.map(v => withLift ? lifted(v) : v), high = highNotes(list[0].project, list[0].d, floorCap);
    out.replaceChildren(h('div.up-cards', list.map((v, i) => card(v, i))), high.length ? h('ul.up-high', { style: 'margin-top:16px' }, high.map(t => h('li', { class: t.kind }, t.text))) : '', h('p.sub', { style: 'margin-top:12px' }, [...why, '빨간 점선이 바뀌는 곳이야. 구조와 법은 어림이라 건축사와 구조기술사 확인이 필요해.'].join(' ')));
  }
  /** 엘리베이터를 넣어 본 안. 못 넣으면 까닭을 붙인 원래 안 */
  function lifted(v) { let r; try { r = lift(clone(v.project)); } catch (e) { console.error(e); r = { ok: false, why: '계산하다가 오류가 났어' }; } if (!r?.ok) return { ...v, liftWhy: [r?.why].flat().filter(Boolean).join(' ') || '놓을 자리가 없어' };
    const q = { ...v.project, house: { ...v.project.house, floors: r.floors } }, d = derive(q), ids = d.floors.flatMap(f => f.rooms).filter(x => x.type === 'lift').map(x => x.id), fr = frameCheck(q, d); return { ...v, floors: r.floors, project: q, d, area: d.areas.gross - D.areas.gross, changed: [...v.changed, ...ids], law: checkRules(q, d).filter(x => x.status === 'fail' && x.id !== 'selfbuild' && !was.rules.some(y => y.id === x.id && y.status === 'fail')), shear: fr.shear, bad: fr.bad, liftOk: true }; }
  function card(v, i) {
    const d = v.d, bb = boxOf(d), low = d.floors[(v.at ?? n) - 1], at = v.at ?? n, up = d.floors[at], money = was.cost == null ? null : cost(v.project, d), rules = checkRules(v.project, d), R = id => rules.find(r => r.id === id), pp = permitPath(v.project, d), more = target - n, pct = s => String(s || '').split(' (')[0];
    const law = v.law.length ? v.law.map(r => `${r.title} ${r.value}, 기준은 ${r.limit}`).join('. ') : `건폐율 ${pct(R('bcr')?.value)}, 용적률 ${pct(R('far')?.value)}. 이 땅 한도(${pct(R('bcr')?.limit)}, ${pct(R('far')?.limit)}) 안이야`, papers = [pp.type !== was.permit.type ? `${was.permit.type}에서 ${pp.type}로 바뀌어` : `지금처럼 ${pp.type}`, was.permit.selfBuild.ok && !pp.selfBuild.ok ? '200㎡를 넘어서 건설사업자에게 맡겨야 해' : '', D.areas.gross <= 33 && d.areas.gross > 33 ? '33㎡를 넘어서 농막이나 체류형 쉼터로는 못 둬. 정식 집으로 신고해야 해' : ''].filter(Boolean);
    const frame = v.bad.length ? [`어림으로는 ${[...new Set(v.bad)].join(', ')} 쪽이 모자라. 구조기술사 계산이 필요해`, 'mind'] : v.shear ? ['안쪽 벽에도 구조용 합판을 대야 버텨. 고르면 구조 설정도 같이 켜'] : ['어림으로는 버텨'];
    const row = (k, t, cls) => [h('dt', k), h('dd', cls ? { class: cls } : null, t)];
    return h('article.up-card', h('div.up-th', pic(low, bb, v.changed, `${low.name}${v.changed.length ? '(바뀜)' : '(그대로)'}`), pic(up, up.bbox, up.rooms.filter(r => r.type === 'lift').map(r => r.id), more > 1 ? `${at + 1}층부터 ${at + more}층까지` : `${at + 1}층${v.at == null ? '' : '(새로)'}`)),
      h('h4', v.name, h('b', `+${fmt.m2(v.area)}`)), h('p', `${v.desc}. ${v.stairFrom}.${v.moved ? ' 집 자리도 땅 안쪽으로 조금 옮겨.' : ''}${more > 1 ? ' 층마다 같은 배치라 벽과 배관이 한 줄로 서.' : ''}`),
      h('dl', row('방', count(v.rooms)), money == null ? [] : row('공사비', `어림 ${money >= was.cost ? '+' : '-'}${fmt.man(Math.abs(money - was.cost))} (전체 ${fmt.man(money)})`), v.law.length ? row('법', law, 'no') : [], papers.length > 1 ? row('서류', papers.join('. '), 'mind') : [], v.bad.length ? row('뼈대', ...frame) : [], v.liftWhy ? row('엘리베이터', v.liftWhy, 'mind') : []),
      h('details.why', h('summary', '법·서류·뼈대 자세히', icon('chev', 16)), h('dl', v.law.length ? [] : row('법', law), papers.length > 1 ? [] : row('서류', papers.join('. ')), row('높이', `${fmt.n(D.areas.height / 1000, 1)}m에서 ${fmt.n(d.areas.height / 1000, 1)}m로`), v.bad.length ? [] : row('뼈대', ...frame))),
      btn(v.law.length ? '법에 안 맞지만 올려 보기' : '이대로 올리기', () => use(v), { kind: i ? '' : 'primary' }));
  }
  function use(v) { close(); commit(`${target}층 올리기`, (_, p) => { p.house.floors = clone(v.floors); p.house.pos = { ...v.pos }; if (v.shear) { const e = p.ext.engineering ||= {}; e.st = { ...e.st, innerShear: true }; } }); onDone({ floor: v.at ?? n, how: v.id }); }
  function alone(how) { close(); commit(`${n + 1}층 올리기`, f => { addFloor(f, how); }); onDone({ floor: n, how }); }
  const self = h('details.up-self'), selfBox = () => { const has = P.house.floors.at(-1).rooms.some(r => r.type === 'stairs'); self.replaceChildren(h('summary', '직접 할래', icon('chev', 16)), h('p.sub', `${n + 1}층 하나를 대충 올려놓고 방과 계단을 손으로 고치는 방법이야. ${has ? `${P.house.floors.at(-1).name} 계단 바로 위에 계단 칸을 같이 넣어.` : `${P.house.floors.at(-1).name}에 계단이 없어. 올린 다음 두 층의 같은 자리에 계단을 놓아.`}`), h('div.row', btn('아래층 그대로 복사', () => alone('copy')), btn('방 하나로 시작', () => alone('small')))); };
  dlg.append(h('header', title, btn('', close, { icon: 'x', kind: 'ghost', title: '닫기' })), h('div.body', h('div.up-top', h('span', '몇 층까지'), seg, lift && !hasLift ? h('label.up-lift', h('input', { type: 'checkbox', onchange: e => { withLift = e.target.checked; if (res) show(); } }), '엘리베이터도 넣기') : null), hasLift ? h('p.sub', '있던 엘리베이터도 같은 자리로 이어 올려.') : null, out, self));
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); }); dlg.addEventListener('click', e => { if (e.target === dlg) close(); }); document.body.append(dlg); dlg.showModal(); go(); return close;
}
