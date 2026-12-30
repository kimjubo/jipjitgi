// 평면 견본 고르기. js/data/templates.js 가 없어도 버틴다.
import { derive, defaultProject, ROOM_TYPES } from '../core/model.js';
import { h, btn, fmt, note, segmented } from '../core/ui.js';
import { clone, centerOnSite } from './geom.js';
import { esc } from '../core/ui.js';
async function load() { try { const m = await import('../data/templates.js'); if (m.TEMPLATES?.length) return m.TEMPLATES; } catch (e) { console.warn('견본 없음', e.message); }
  return [{ id: 'base', name: '기본 1층집', desc: '방 2, 욕실 2, 남향 거실', tags: ['1층'], house: defaultProject().house }]; }
export const thumb = (f, b) => `<svg viewBox="${b.x - 300} ${b.y - 300} ${b.w + 600} ${b.h + 600}" aria-hidden="true">` + f.rooms.map(r => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${ROOM_TYPES[r.type]?.color || '#eee'}"/>`).join('')
  + f.walls.map(w => `<line x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke="var(--ink)" stroke-width="${w.ext ? 220 : 110}" stroke-linecap="square"/>`).join('')
  + f.walls.flatMap(w => w.openings.map(o => { const a = o.w / 2, hz = o.dir === 'h'; return `<line x1="${hz ? o.x - a : w.at}" y1="${hz ? w.at : o.y - a}" x2="${hz ? o.x + a : w.at}" y2="${hz ? w.at : o.y + a}" stroke="${o.kind === 'window' ? 'var(--blue)' : 'var(--bg)'}" stroke-width="${w.ext ? 230 : 130}"/>`; })).join('')
  + f.rooms.map(r => ({ ...r, fs: Math.min(480, (r.w - 250) / r.name.length * 1.05) })).filter(r => r.fs >= 330 && r.h > 1100).map(r => `<text x="${r.x + r.w / 2}" y="${r.y + r.h / 2 + 160}" text-anchor="middle" font-size="${Math.round(r.fs)}" fill="#17181a">${esc(r.name)}</text>`).join('') + '</svg>';
/** 고르면 house 를 바꾼다. onDone(견본) */
export async function openTemplates({ store, commit, onDone }) {
  const list = await load(), site = store.project.site, info = list.map(t => { try { const p = { ...defaultProject(), site, house: clone(t.house) }; return { t, d: derive(p) }; } catch (e) { console.warn('견본 오류', t.id, e); return null; } }).filter(Boolean);
  const dlg = h('dialog.modal.wide'), body = h('div.body'), close = () => { dlg.close(); dlg.remove(); }; let tab = 'all';
  const use = ({ t }) => { close(); commit('견본: ' + t.name, (_, p) => { p.house = clone(t.house); if (derive(p).edges.some(e => e.setback < 500)) centerOnSite(p); }); const st = store.ext('engineering', {}).st; if (t.innerShear || st?.innerShear) store.setExt('engineering', o => { o.st = { ...o.st, innerShear: !!t.innerShear }; }, {}); onDone(t); }; // 안벽도 버텨야 서는 견본은 구조 설정까지 함께 켠다
  const has2 = info.some(v => v.d.floors.length > 1), draw = () => { const rows = info.filter(v => tab === 'all' || (tab === '1' ? v.d.floors.length === 1 : v.d.floors.length > 1));
    body.replaceChildren(h('p', '비슷한 집을 불러와서 고치는 게 제일 빨라. 지금 평면은 바뀌지만 되돌리기로 돌아올 수 있어.'), has2 ? segmented([['all', '전체'], ['1', '1층집'], ['2', '2층 이상']], tab, v => { tab = v; draw(); }, '층수') : '',
      h('div.tpls', rows.map(v => { const { t, d } = v, edge = d.edges.some(e => e.setback < 0); return h('article.tpl', h('div.th', { class: 'n' + Math.min(2, d.floors.length), html: d.floors.slice(0, 2).map(f => thumb(f, d.floors[0].bbox)).join('') }), h('h3', t.name), h('p.sub', `${fmt.area(d.areas.gross)}, ${d.floors.length}층, 방 ${d.floors.flatMap(f => f.rooms).filter(r => ['bed', 'master', 'study'].includes(r.type)).length}, 욕실 ${d.floors.flatMap(f => f.rooms).filter(r => r.type === 'bath').length}`), h('p', t.desc), edge ? h('p.sub', '지금 땅에는 위치를 다시 잡아야 할 수 있어') : null, btn('이 집으로 시작', () => use(v), { kind: 'primary' })); })), info.length < 2 ? note('info', '다른 견본은 아직 못 불러왔어. 잠시 뒤 다시 열어 봐.') : ''); };
  draw(); dlg.append(h('header', h('h3', '평면 견본'), btn('', close, { icon: 'x', kind: 'ghost', title: '닫기' })), body); dlg.addEventListener('cancel', e => { e.preventDefault(); close(); }); dlg.addEventListener('click', e => { if (e.target === dlg) close(); }); dlg.setAttribute('class', 'modal wide pl-dialog'); const host = document.querySelector('.v-plan') || document.body; host.append(dlg); dlg.showModal(); return close;
}
