// 현장 일지: 일지 / 덮기 전 25장 / 문제·하자 / 인건비 / 안전 / 사진 보관 / 이야기책
import { h, btn, pageHead, segmented, fmt, note } from '../core/ui.js';
import { estimate, releaseUrls } from '../core/photos.js';
import { fresh } from '../log/data.js';
import { autosave } from '../log/parts.js';
import { diary } from '../log/diary.js';
import { hidden, shotState } from '../log/hidden.js';
import { issues, editIssue } from '../log/issues.js';
import { labor } from '../log/labor.js';
import { safety } from '../log/safety.js';
import { storage } from '../log/storage.js';
import { story } from '../log/story-view.js';
import { reportDialog } from '../log/report.js';
const VIEWS = { day: diary, shots: hidden, issues, labor, safety, store: storage, story }, keep = { tab: 'day' }; // 화면을 떠났다 와도 보던 탭 그대로

export async function mount(root, { store }) {
  const today = fmt.iso(new Date()), ui = { side: 'cal', sideOpen: false, shots: 'left', issues: 'open', date: today, month: today.slice(0, 7) }; let computeSchedule, computeBOQ, cache = null, names = null, mine = false, alive = true;
  try { ({ computeSchedule } = await import('../engine/schedule.js')); } catch (e) { console.warn('공정표 없음', e); } try { ({ computeBOQ } = await import('../engine/boq.js')); } catch (e) { console.warn('자재 목록 없음', e); }
  const saved = h('span.mute', { role: 'status' }, '쓰면 바로 저장돼'), tabs = h('div.tabs'), alarm = h('div.alarm'), body = h('div.body');
  const L = { store, ui, saved, asked: false, get log() { return store.ext('log', fresh()); }, get system() { return store.project.house.system; },
    set(fn) { mine = true; try { store.setExt('log', fn, fresh()); } finally { mine = false; } saved.textContent = `저장됨 ${new Date().toTimeString().slice(0, 5)}`; drawTabs(); },
    tasks() { if (!cache) try { cache = computeSchedule?.(store.project, store.derived) || []; } catch (e) { console.warn(e); cache = []; } return cache; },
    matNames() { if (!names) try { names = (computeBOQ?.(store.project, store.derived) || []).map(b => b.name); } catch (e) { console.warn(e); names = []; } return names; },
    photosOn: iso => Object.values(L.log.photos).filter(m => m.date === iso), newIssue: (init, done) => editIssue(L, init, done), tab(t) { L.auto.flush(); keep.tab = t; draw(); scrollTo(0, 0); } };
  L.auto = autosave();
  const drawTabs = () => { const g = L.log, left = shotState(L).filter(s => s.st === 'todo').length, open = g.issues.filter(i => i.status !== 'done').length, x = tabs.firstChild?.scrollLeft || 0;
    const list = [['day', '일지'], ['shots', `덮기 전 사진${left ? ` ${left}` : ''}`], ['issues', `문제·하자${open ? ` ${open}` : ''}`], ['safety', '안전 점검'], ['labor', '인건비'], ['store', '사진 보관'], ['story', '이야기책']], b = tabs.querySelectorAll('button');
    if (b.length === list.length && b[list.findIndex(t => t[0] === keep.tab)]?.getAttribute('aria-pressed') === 'true') { b.forEach((e, i) => { if (e.textContent !== list[i][1]) e.textContent = list[i][1]; }); return; } // 글칸에서 바로 탭을 누르면 저장이 먼저 돌아. 단추를 갈아 끼우면 그 누름이 사라진다
    tabs.replaceChildren(segmented(list, keep.tab, L.tab, '일지 화면 고르기')); tabs.firstChild.scrollLeft = x; };
  const draw = () => { drawTabs(); body.replaceChildren(VIEWS[keep.tab](L)); const b = tabs.querySelector('[aria-pressed=true]'); if (b) tabs.firstChild.scrollLeft = b.offsetLeft - tabs.firstChild.offsetLeft - 40; };
  root.append(pageHead('현장 일지', null, btn('보고서 저장', () => { L.auto.flush(); reportDialog(L); }, { icon: 'down' })), tabs, alarm, body); draw();
  estimate().then(e => { if (alive && e.mode === 'memory') alarm.replaceChildren(note('fail', '이 창에서는 사진이 저장 안 돼. 글은 저장되지만, 사진은 창을 닫으면 사라져. ', h('button.lnk', { type: 'button', onclick: () => L.tab('store') }, '사진 보관 보기'))); });
  const off = store.subscribe((_, why) => { if (why !== 'ext:log') cache = names = null; if (mine || /^ext:/.test(why)) return; draw(); }), flush = () => L.auto.flush(), hide = () => { if (document.hidden) flush(); };
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', hide);
  return () => { alive = false; flush(); off(); removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); releaseUrls(); };
}
