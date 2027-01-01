// 집 목록 창: 새로·열기·복제·이름·삭제·파일·버전·저장 상태. 상단 집 이름을 누르면 app.js가 openProjects(ctx)를 부른다.
import { USES, isComplex } from '../data/uses.js';
import { h, btn, field, modal, note, toast, fmt, confirmBox, segmented } from './ui.js';
import { defaultProject, derive, ROOM_TYPES } from './model.js';
import * as ps from './persist.js';
import { toFile, readFile, FileError, MAX_BYTES } from './projectfile.js';
import { saveFile } from './files.js';

const CSS = `
.pj{display:grid;gap:20px}.pj-top{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
.pj-st{display:inline-flex;align-items:center;gap:8px;font-size:15px}.pj-st i{flex:none;width:10px;height:10px;border-radius:50%;background:var(--mute)}.pj-st[data-s=synced] i,.pj-st[data-s=local] i{background:var(--ok)}.pj-st[data-s=saving] i,.pj-st[data-s=syncing] i{background:var(--blue)}.pj-st[data-s=warn] i{background:var(--warn)}.pj-st[data-s=bad]{color:var(--bad);font-weight:600}.pj-st[data-s=bad] i{background:var(--bad)}
.pj-list{list-style:none;margin:0;padding:0}.pj-list{display:grid;gap:10px}.pj-list>li{padding:14px;border-radius:var(--r2);background:var(--panel)}.pj-list>li[aria-current]{background:var(--pinkbg)}
.pj-row{display:grid;grid-template-columns:84px 1fr auto;gap:14px;align-items:center}.pj-th{width:84px;height:64px;background:#fff;border-radius:10px;display:block}.pj-row b{display:block;font-size:17px;line-height:1.35}.pj-row small{color:var(--mute);font-size:14px}.pj-row .btn{align-self:center}
.pj-more{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0 0 98px}.pj-more[hidden]{display:none}.pj-more .btn{padding:0 12px;font-size:15px}
.pj h4{font-size:16px;margin:0 0 4px}.pj details summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:500}.pj details summary::before{content:'';width:7px;height:7px;margin:0 12px 0 4px;border:solid;border-width:0 2px 2px 0;transform:rotate(-45deg)}.pj details[open] summary::before{transform:rotate(45deg)}
.pj-line{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;padding:6px 0;border-top:1px solid var(--hair)}.pj-line>div{flex:1 1 200px}.pj-line small{display:block;color:var(--mute);font-size:14px}.pj-hint{color:var(--mute);font-size:14px}
.pj-form{margin-bottom:12px;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end}.pj-form .field{flex:1 1 220px}.pj ul.pj-fix{margin:0;padding-left:20px;max-height:240px;overflow:auto}
.pj-start{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;max-height:44vh;overflow:auto;padding:3px}.pj-start button{display:grid;gap:6px;align-content:start;text-align:left;padding:10px 10px 14px;border:0;border-radius:18px;background:var(--panel);color:var(--ink);font:inherit;font-size:15px;cursor:pointer}.pj-start button[aria-pressed=true]{background:var(--bluebg);box-shadow:inset 0 0 0 2px var(--blue)}.pj-start .pj-th{width:100%;height:84px}.pj-start small{color:var(--mute);font-size:14px;line-height:1.4;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
@media(max-width:600px){.pj-row{grid-template-columns:64px 1fr auto;gap:10px}.pj-th{width:64px;height:52px}.pj-more{margin-left:0}.pj-row>.row{flex-direction:column;gap:2px;align-items:stretch}}`;
const style = () => { if (!document.getElementById('pj-css')) document.head.append(h('style#pj-css', CSS)); };
const when = t => { const d = new Date(t), s = Math.round((Date.now() - t) / 60000); return s < 1 && s >= -1 ? '방금' : s > 0 && s < 60 ? `${s}분 전` : `${fmt.date(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const sizeOf = p => { try { const a = derive(p).areas; return `${a.floors}층, ${fmt.area(a.gross)}`; } catch { return '면적 계산 안 됨'; } };
const closeUp = el => el.closest('dialog')?.dispatchEvent(new Event('cancel', { cancelable: true }));

/** 1층 방 배치 작은 그림 */
function thumb(house) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), rs = house?.floors?.[0]?.rooms || []; s.setAttribute('class', 'pj-th'); s.setAttribute('aria-hidden', 'true'); if (!rs.length) return s;
  const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y)), w = Math.max(...rs.map(r => r.x + r.w)) - x, d = Math.max(...rs.map(r => r.y + r.h)) - y, m = Math.max(w, d) * .08; s.setAttribute('viewBox', `${x - m} ${y - m} ${w + 2 * m} ${d + 2 * m}`);
  for (const r of rs) { const e = document.createElementNS(NS, 'rect'); for (const [k, v] of Object.entries({ x: r.x, y: r.y, width: r.w, height: r.h, fill: ROOM_TYPES[r.type]?.color || '#eee', stroke: '#17181a', 'stroke-width': 1.4, 'vector-effect': 'non-scaling-stroke' })) e.setAttribute(k, v); s.append(e); } return s;
}
/** 저장 상태 한 줄. 상단바 등 어디에나 붙일 수 있다. el.stop()으로 해제 */
export function statusLine() { style(); const t = h('span'), el = h('span.pj-st', { role: 'status' }, h('i'), t); el.stop = ps.onStatus(s => { el.dataset.s = s.state; t.textContent = s.text; }); return el; }

const askName = async (title, value, ok) => { const f = field('집 이름', { value, maxlength: 60 }); f.input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); f.closest('dialog').querySelector('footer .primary').click(); } }); setTimeout(() => f.input.select()); const go = await modal({ title, body: f, actions: [{ label: '취소', value: false }, { label: ok, value: true, kind: 'primary' }] }); return go ? f.input.value.trim().slice(0, 60) || value : null; };
const fileName = (name, ext = 'json') => `집짓기_${name.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40)}_${fmt.iso(new Date())}.${ext}`;

async function newProject(store) {
  style(); const base = defaultProject(); let T = []; try { T = (await import('../data/templates.js')).TEMPLATES || []; } catch { /* 아직 없으면 예시 집만 */ }
  const opts = [{ id: '', name: '예시 집', desc: '방 2개 단층', house: base.house }, ...T.filter(t => t.house?.floors)]; let pick = opts[0], keep = 'new';
  const nm = field('집 이름', { value: '새 집', maxlength: 60 }), grid = h('div.pj-start', { role: 'group', 'aria-label': '시작 평면' }), land = h('div');
  const draw = () => { grid.replaceChildren(...opts.map(o => h('button', { type: 'button', 'aria-pressed': String(o === pick), onclick: () => { pick = o; for (const [i, b] of [...grid.children].entries()) b.setAttribute('aria-pressed', String(opts[i] === pick)); } }, thumb(o.house), h('b', o.name), h('small', isComplex(o) ? `${USES[o.house.use].name}. ${o.desc || ''}` : o.desc || '')))); };
  const drawLand = () => land.replaceChildren(segmented([['new', '예시 땅'], ['keep', '지금 집의 땅']], keep, v => { keep = v; drawLand(); }, '땅 고르기')); draw(); drawLand();
  const go = await modal({ title: '새 집', wide: true, body: h('div.pj', nm, h('div', h('h4', '어디서 시작할까'), grid), h('div', h('h4', '땅'), land)), actions: [{ label: '취소', value: false }, { label: '만들고 열기', value: true, kind: 'primary' }] }); if (!go) return false;
  const now = store.project, p = { ...base, house: pick.house }; if (keep === 'keep') { p.site = now.site; p.meta = { ...base.meta, address: now.meta.address, owner: now.meta.owner }; }
  return ps.openProject(store, ps.addProject(p, nm.input.value.trim().slice(0, 60) || '새 집'), '새 집');
}
/** 파일 하나를 읽어 새 집으로 넣고 연다. 지금 집은 그대로 남는다 */
export async function importFile(store, file) {
  style(); let r; try { if (file.size > MAX_BYTES) throw new FileError('파일이 20MB를 넘어. 이 앱에서 받은 파일이 맞는지 확인해.'); r = readFile(await file.text()); }
  catch (e) { await modal({ title: '못 불러왔어', body: h('p', e instanceof FileError ? e.message : '파일을 읽지 못했어. 다시 골라.') }); return false; }
  if (!r.sumOk || r.fixes.length) { const go = await modal({ title: '확인하고 불러와', body: h('div.pj', !r.sumOk && note('warn', '받은 뒤에 내용이 바뀐 파일이야. 직접 고친 게 아니라면 원본을 다시 받는 게 안전해.'), r.fixes.length ? h('div', h('p', '이렇게 고쳐서 불러와.'), h('ul.pj-fix', r.fixes.slice(0, 50).map(f => h('li', f)))) : null), actions: [{ label: '취소', value: false }, { label: '불러오기', value: true, kind: 'primary' }] }); if (!go) return false; }
  const id = ps.addProject(r.project); let lost = 0; for (const v of [...r.versions].reverse()) if (!ps.saveVersion(v.name, { id, project: { ...v.project, meta: { ...v.project.meta, id } }, at: v.at }).ok) lost++;
  const ok = ps.openProject(store, id, '파일 불러오기'); if (ok) toast(lost ? `불러왔어. 공간이 모자라 버전 ${lost}개는 빠졌어` : `'${r.project.meta.name}'을 새 집으로 불러왔어`, lost ? 'bad' : ''); return ok;
}
async function saveVer(name) { let r = ps.saveVersion(name); if (r.full) { if (!await confirmBox('버전이 20개로 꽉 찼어', `가장 오래된 '${r.oldest.name}' (${when(r.oldest.at)})을 지우고 저장할까?`, '지우고 저장')) return false; r = ps.saveVersion(name, { dropOldest: true }); } if (r.noSpace) toast('이 기기 저장 공간이 모자라. 오래된 버전을 지워.', 'bad'); else if (r.ok) toast('버전을 저장했어'); return r.ok; }

export function openProjects(ctx) {
  style(); if (document.querySelector('.pj-main')) return; const store = ctx.store, root = h('div.pj.pj-main'), st = statusLine(), list = h('ul.pj-list'), vers = h('section'), rest = h('div'); let open = ps.activeId(), restOpen = false;
  const pick = h('input', { type: 'file', hidden: true, onchange: async () => { const f = pick.files[0]; pick.value = ''; if (f && await importFile(store, f)) closeUp(root); } }); pick.accept = '.json,application/json'; pick.addEventListener('cancel', e => e.stopPropagation()); // 파일 고르기를 취소해도 이 창은 안 닫히게
  const act = (label, icon, fn, kind = 'ghost') => btn(label, fn, { icon, kind });
  const rename = async p => { const n = await askName('이름 바꾸기', p.name, '바꾸기'); if (n == null || n === p.name) return; p.id === ps.activeId() ? store.update(q => { q.meta.name = n; }, '이름 바꾸기') : ps.renameProject(p.id, n); ps.flush(); draw(); };
  const remove = async p => { if (!await confirmBox(`'${p.name}' 지우기`, '30일 동안은 이 기기의 지운 집에서 살릴 수 있어. 다른 기기에서도 닫혀.', '지우기')) return; ps.deleteProject(store, p.id); open = ps.activeId(); draw(); toast('지웠어'); };
  function drawList() {
    list.replaceChildren(...ps.listProjects().map(p => { const more = h('div.pj-more', { hidden: open !== p.id }, act('이름', 'edit', () => rename(p)), act('복제', 'copy', () => { ps.duplicateProject(p.id); toast('사본을 만들었어'); draw(); }),
      act('파일로 저장', 'down', () => saveFile(fileName(p.name), toFile(ps.getProject(p.id), ps.listVersions(p.id).filter(v => !v.auto)), 'application/json')), act('지우기', 'trash', () => remove(p), 'ghost.danger'));
      const toggle = h('button.btn.ghost', { type: 'button', 'aria-expanded': String(open === p.id), 'aria-label': `${p.name} 더보기`, onclick: () => { open = open === p.id ? null : p.id; drawList(); list.querySelector(`[data-t="${CSS_ID(p.id)}"]`)?.focus(); }, dataset: { t: p.id } }, open === p.id ? '접기' : '더보기');
      return h('li', { 'aria-current': p.active ? 'true' : null }, h('div.pj-row', thumb(p.project.house), h('div', h('b', p.name + (p.sample ? ' (예시)' : '')), h('small', `${sizeOf(p.project)}. ${when(p.at)}${p.active ? '. 지금 열려 있어' : ''}`)), h('div.row', !p.active && btn('열기', () => { if (ps.openProject(store, p.id)) { closeUp(root); toast(`'${p.name}'을 열었어`); } else toast('이 집은 내용이 깨져서 못 열어', 'bad'); }), toggle)), more); }));
  }
  const nameIn = field('지금 상태를 버전으로 남기기', { value: '', placeholder: '예: 2층 올리기 전', maxlength: 60 }), save = async () => { if (await saveVer(nameIn.input.value.trim() || `${fmt.date(new Date())} 버전`)) { nameIn.input.value = ''; drawVers(); } }, vlist = h('div');
  nameIn.input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) save(); });
  const restore = async v => { if (!await confirmBox(`'${v.name}'(으)로 되돌리기`, '도면·예산·일지까지 그때로 돌아가. 지금 상태는 자동으로 한 벌 남겨 둬.', '되돌리기')) return; let r = ps.restoreVersion(store, v.at); if (!r.ok && r.noSpace && await confirmBox('지금 상태를 남길 공간이 없어', '그래도 되돌리면 지금 상태는 사라져.', '그래도 되돌리기')) r = ps.restoreVersion(store, v.at, true); if (r.ok) { closeUp(root); toast(`'${v.name}' 버전으로 돌아왔어`); } };
  function drawVers() {
    const vs = ps.listVersions(); vlist.replaceChildren(...(vs.length ? vs.map(v => h('div.pj-line', h('div', v.name, h('small', `${when(v.at)}. ${sizeOf(v.project)}`)), btn('되돌리기', () => restore(v), { kind: 'ghost' }), btn('', async () => { if (await confirmBox(`버전 '${v.name}' 지우기`, '지운 버전은 되살릴 수 없어.', '지우기')) { ps.deleteVersion(v.at); drawVers(); } }, { icon: 'trash', kind: 'ghost', title: `버전 ${v.name} 지우기` }))) : []), h('p.pj-hint', `버전은 이 기기에만 ${ps.MAX_VERSIONS}개까지 남아. 다른 기기로 옮기려면 파일로 저장해.`));
  }
  vers.append(h('div.pj-form', nameIn, btn('버전 저장', save)), vlist);
  function drawRest() { const del = ps.listDeleted(), bad = ps.listBroken(); if (!del.length && !bad.length) return rest.replaceChildren();
    rest.replaceChildren(h('details', { open: restOpen, ontoggle: e => { restOpen = e.target.open; } }, h('summary', `지운 집 ${del.length + bad.length}`),
      del.map(d => h('div.pj-line', h('div', d.name, h('small', `${d.left}일 뒤 이 기기에서 완전히 사라져`)), btn('살리기', () => { ps.restoreProject(d.id); draw(); toast('살렸어'); }, { kind: 'ghost' }), btn('완전히 지우기', async () => { if (await confirmBox(`'${d.name}' 완전히 지우기`, '버전까지 사라지고 되살릴 수 없어.', '완전히 지우기')) { ps.purgeProject(d.id); draw(); } }, { kind: 'ghost.danger' }))),
      bad.map(b => h('div.pj-line', h('div', '읽지 못한 저장본', h('small', '원본을 그대로 보관 중이야')), btn('원본 받기', () => saveFile(fileName('원본', 'txt'), b.raw), { kind: 'ghost' }), btn('버리기', async () => { if (await confirmBox('원본 버리기', '되살릴 수 없어.', '버리기')) { ps.dropBroken(b.key); draw(); } }, { kind: 'ghost.danger' }))))); }
  const draw = () => { drawList(); drawVers(); drawRest(); };
  root.append(h('div.pj-top', st, h('div.row', btn('새 집', async () => { if (await newProject(store)) closeUp(root); }, { icon: 'plus', kind: 'primary' }), btn('파일 불러오기', () => pick.click(), { icon: 'folder' }), pick)), list, vers, rest, h('p.pj-hint', '현장 일지 사진은 집 파일에 안 들어가. 일지의 사진 보관에서 따로 백업해.')); draw();
  let q = 0; const off = ps.onList(() => { cancelAnimationFrame(q); q = requestAnimationFrame(draw); });
  return modal({ title: '내 집', body: root, wide: true, actions: [] }).finally(() => { off(); st.stop(); });
}
const CSS_ID = s => globalThis.CSS?.escape ? CSS.escape(s) : s;
