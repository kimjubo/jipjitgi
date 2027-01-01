import { store } from './core/store.js';
import { checkProject } from './core/projectfile.js';
import { h, icon, btn, toast, fmt } from './core/ui.js';
/** 다섯 묶음. [id, 이름, 아이콘, [[화면, 이름], …]]. 한 묶음 안의 화면은 위쪽 둘째 줄에 나온다 */
export const TABS = [
  ['home', '홈', 'home', [['start', '홈']]],
  ['design', '설계', 'plan', [['site', '땅'], ['plan', '평면'], ['model', '3D'], ['place', '동네에서 보기'], ['drawings', '도면'], ['engineering', '튼튼함·단열']]],
  ['money', '비용', 'won', [['budget', '예산'], ['materials', '자재'], ['team', '업체']]],
  ['permit', '허가', 'sheet', [['docs', '서류'], ['law', '법 찾아보기']]],
  ['work', '시공', 'hammer', [['schedule', '일정'], ['build', '짓는 법'], ['log', '현장 일지']]]
];
const HELP = ['ask', '물어보기', 'chat'];
/** 화면 전체 목록(옛 형식). 다른 화면이 이름을 찾을 때 쓴다 */
export const NAV = [...TABS.map(([, g, ic, vs]) => [g, vs.map(([id, l]) => [id, l, ic])]), ['도움', [HELP]]];
const all = NAV.flatMap(g => g[1]), main = document.getElementById('main'), nav = document.getElementById('nav'), sub = document.getElementById('sub'), top = document.getElementById('topbar'), last = {};
const tabOf = id => TABS.find(t => t[3].some(v => v[0] === id));
let cur = null, unmount = null, token = 0, held = new Set(); // held=지금 화면이 건 구독. 화면이 해제를 잊거나 여는 중 오류가 나도 여기서 끊는다
export const go = id => { if (location.hash === '#' + id) show(); else location.hash = id; };
const tracked = mine => Object.create(store, { subscribe: { value: f => { const off = store.subscribe(f), end = () => { mine.delete(end); off(); }; mine.add(end); return end; } } });
const makeCtx = mine => ({ store: tracked(mine), go, get project() { return store.project; }, get derived() { return store.derived; } });
const release = mine => { for (const end of [...mine]) end(); };
const ready = l => new Promise(r => { l.onload = l.onerror = r; setTimeout(r, 1500); }); // 스타일이 붙은 뒤에 그려야 크기를 바로 잰다
async function show() {
  const id = all.some(v => v[0] === location.hash.slice(1)) ? location.hash.slice(1) : 'start', my = ++token;
  try { unmount?.(); } catch (e) { console.error(e); } unmount = null; release(held); const mine = held = new Set();
  document.querySelectorAll('dialog.modal[open]').forEach(d => d.dispatchEvent(new Event('cancel', { cancelable: true }))); // 뒤로 가기로 화면을 떠나면 열린 창도 닫는다
  cur = id; drawNav();
  main.replaceChildren(h('div.loading', '불러오는 중')); main.scrollTop = 0; window.scrollTo(0, 0);
  let styled; if (!document.querySelector(`link[data-v=${id}]`)) { const l = h('link', { rel: 'stylesheet', href: `css/${id}.css`, dataset: { v: id } }); styled = ready(l); document.head.append(l); }
  try { const [m] = await Promise.all([import(`./views/${id}.js`), styled]); if (my !== token) return;
    const root = h('section.view.v-' + id); main.replaceChildren(root); const u = await m.mount(root, makeCtx(mine)); if (my !== token) { if (typeof u === 'function') u(); release(mine); return; } unmount = typeof u === 'function' ? u : null;
  } catch (e) { console.error(e); release(mine); if (my === token) main.replaceChildren(h('div.view', h('h1', '이 화면을 못 열었어'), h('p', '새로고침 후 다시 시도해. 저장된 내용은 그대로 있어.'), h('pre', String(e?.message || e)))); }
}
function drawNav() {
  const t = tabOf(cur); if (t) last[t[0]] = cur; document.title = `${all.find(v => v[0] === cur)[1]} · 집짓기 설계실`; top.querySelector('.help').toggleAttribute('data-on', cur === 'ask');
  nav.replaceChildren(...TABS.map(([id, l, ic, vs]) => h('a', { href: '#' + (last[id] || vs[0][0]), 'aria-current': t?.[0] === id ? 'page' : null }, icon(ic, 22), h('span', l)))); // 마지막에 보던 화면으로 돌아간다
  const vs = t && t[3].length > 1 ? t[3] : []; document.body.toggleAttribute('data-sub', !!vs.length); sub.replaceChildren(...vs.map(([id, l]) => h('a', { href: '#' + id, 'aria-current': id === cur ? 'page' : null }, l)));
  const on = sub.querySelector('[aria-current]'); if (on) sub.scrollLeft = on.offsetLeft - (sub.clientWidth - on.offsetWidth) / 2;
}
function drawTop() {
  const p = store.project, a = store.derived.areas;
  top.querySelector('.pname').textContent = p.meta.name + (p.meta.sample ? ' (예시)' : ''); top.querySelector('.pinfo').textContent = `${a.floors}층 · 연면적 ${fmt.area(a.gross)}`;
  top.querySelector('#undo').disabled = !store.canUndo; top.querySelector('#redo').disabled = !store.canRedo;
}
top.append(h('button.proj', { type: 'button', title: '내 집 목록', onclick: async () => (await import('./core/projects.js')).openProjects({ store }) }, h('span.p-t', h('b.pname'), h('span.pinfo')), icon('chev', 14)), nav,
  h('div.t-r', Object.assign(btn('', () => { const l = store.undo(); l && toast('되돌림: ' + l); }, { icon: 'undo', kind: 'ghost', title: '되돌리기' }), { id: 'undo' }), Object.assign(btn('', () => { const l = store.redo(); l && toast('다시 실행: ' + l); }, { icon: 'redo', kind: 'ghost', title: '다시 실행' }), { id: 'redo' }),
    h('a.btn.ghost.help', { href: '#ask', title: '물어보기', 'aria-label': '물어보기' }, icon('help', 22))));
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); } });
addEventListener('hashchange', show); store.subscribe(drawTop);
const h0 = window.claude?.hot, boot = async d => { await store.init(); if (d?.project) try { store.replace(checkProject(d.project).project, '이어하기'); } catch (e) { console.warn('이어하기 실패', e); } show(); };
h0?.snapshot?.(() => ({ project: store.project })); h0?.ready ? h0.ready(boot) : boot(h0?.data);
