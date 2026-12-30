import { store } from './core/store.js';
import { checkProject } from './core/projectfile.js';
import { h, icon, btn, toast, fmt } from './core/ui.js';
export const NAV = [
  ['시작', [['start','한눈에','home'], ['site','땅·법규','site']]],
  ['설계', [['plan','평면 설계','plan'], ['model','3D 목업','cube'], ['place','실제 땅에 세우기','eye'], ['drawings','설계도면','sheet'], ['engineering','구조·단열','gauge']]],
  ['인허가', [['docs','서류','check'], ['law','법령 원문','book']]],
  ['돈·자재', [['materials','자재 구매','cart'], ['budget','예산','won'], ['team','업체·견적','people']]],
  ['시공', [['schedule','공정표','cal'], ['build','시공 매뉴얼','hammer'], ['log','현장 일지','log']]],
  ['도움', [['ask','물어보기','chat']]]
];
const all = NAV.flatMap(g => g[1]), main = document.getElementById('main'), nav = document.getElementById('nav'), top = document.getElementById('topbar');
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
  cur = id; document.body.classList.remove('navopen'); drawNav();
  main.replaceChildren(h('div.loading', '불러오는 중')); main.scrollTop = 0; window.scrollTo(0, 0);
  let styled; if (!document.querySelector(`link[data-v=${id}]`)) { const l = h('link', { rel: 'stylesheet', href: `css/${id}.css`, dataset: { v: id } }); styled = ready(l); document.head.append(l); }
  try { const [m] = await Promise.all([import(`./views/${id}.js`), styled]); if (my !== token) return;
    const root = h('section.view.v-' + id); main.replaceChildren(root); const u = await m.mount(root, makeCtx(mine)); if (my !== token) { if (typeof u === 'function') u(); release(mine); return; } unmount = typeof u === 'function' ? u : null;
  } catch (e) { console.error(e); release(mine); if (my === token) main.replaceChildren(h('div.view', h('h1', '이 화면을 못 열었어'), h('p', '새로고침 후 다시 시도해. 저장된 내용은 그대로 있어.'), h('pre', String(e?.message || e)))); }
}
function drawNav() {
  nav.replaceChildren(...NAV.map(([g, vs]) => h('div.grp', h('h2', g), vs.map(([id, l, ic]) => h('a', { href: '#' + id, 'aria-current': id === cur ? 'page' : null }, icon(ic), h('span', l))))));
}
function drawTop() {
  const p = store.project, a = store.derived.areas;
  top.querySelector('.pname').textContent = p.meta.name + (p.meta.sample ? ' (예시)' : ''); top.querySelector('.pinfo').textContent = `${a.floors}층 · 연면적 ${fmt.area(a.gross)}`;
  top.querySelector('#undo').disabled = !store.canUndo; top.querySelector('#redo').disabled = !store.canRedo;
}
top.append(btn('', () => document.body.classList.toggle('navopen'), { icon: 'menu', kind: 'ghost', title: '메뉴' }), h('a.brand', { href: '#start' }, '집짓기'),
  h('button.proj', { type: 'button', onclick: async () => (await import('./core/projects.js')).openProjects({ store }) }, h('b.pname'), h('span.pinfo')),
  h('span.sp'), Object.assign(btn('', () => { const l = store.undo(); l && toast('되돌림: ' + l); }, { icon: 'undo', kind: 'ghost', title: '되돌리기' }), { id: 'undo' }), Object.assign(btn('', () => { const l = store.redo(); l && toast('다시 실행: ' + l); }, { icon: 'redo', kind: 'ghost', title: '다시 실행' }), { id: 'redo' }));
document.getElementById('scrim').addEventListener('click', () => document.body.classList.remove('navopen'));
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); e.shiftKey ? store.redo() : store.undo(); } });
addEventListener('hashchange', show); store.subscribe(drawTop);
const h0 = window.claude?.hot, boot = async d => { await store.init(); if (d?.project) try { store.replace(checkProject(d.project).project, '이어하기'); } catch (e) { console.warn('이어하기 실패', e); } show(); };
h0?.snapshot?.(() => ({ project: store.project })); h0?.ready ? h0.ready(boot) : boot(h0?.data);
