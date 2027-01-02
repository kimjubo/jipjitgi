// 현장 일지: 첫 화면은 오늘(사진, 한 일). 나머지는 아래 줄을 눌러 들어간다
import { h, btn, pageHead, fmt, note } from '../core/ui.js';
import { estimate, releaseUrls } from '../core/photos.js';
import { fresh } from '../log/data.js';
import { autosave } from '../log/parts.js';
import { diary, past } from '../log/diary.js';
import { pages, innerHead } from '../work/pages.js';
import { hidden } from '../log/hidden.js';
import { issues, editIssue, saveIssues } from '../log/issues.js';
import { labor } from '../log/labor.js';
import { safety } from '../log/safety.js';
import { storage } from '../log/storage.js';
import { story } from '../log/story-view.js';
import { reportDialog } from '../log/report.js';
// [제목, 한 줄 설명, 그리는 함수, 오른쪽 단추들]
const report = L => btn('보고서 저장', () => { L.auto.flush(); reportDialog(L); }, { icon: 'down' });
const VIEWS = { day: ['현장 일지', null, diary, L => [report(L)]], past: ['지난 기록', null, past, L => [report(L)]], shots: ['덮기 전 사진', '콘크리트, 석고보드, 흙으로 덮으면 다시 못 봐. 누수와 하자 다툼, 못 박을 자리 찾기가 이 사진으로 풀려.', hidden],
  issues: ['문제·하자', null, issues, L => L.log.issues.length ? [btn('표로 저장', () => saveIssues(L), { icon: 'down' })] : []], labor: ['인건비', null, labor], safety: ['안전 점검', '일 시작 전에 다 같이 서서 10분. 현장에서는 TBM이라고 불러.', safety], store: ['사진 보관', null, storage], story: ['이야기책', '일지, 사진, 검측 기록이 날짜 순서대로 한 권이 돼. 새로 쓴 기록은 저절로 들어가.', story] };

export async function mount(root, { store }) {
  const today = fmt.iso(new Date()), ui = { side: 'cal', open: new Set(), shots: 'left', issues: 'open', date: today, month: today.slice(0, 7) }; let nav = null, computeSchedule, computeBOQ, cache = null, names = null, mine = false, alive = true;
  try { ({ computeSchedule } = await import('../engine/schedule.js')); } catch (e) { console.warn('공정표 없음', e); } try { ({ computeBOQ } = await import('../engine/boq.js')); } catch (e) { console.warn('자재 목록 없음', e); }
  const saved = h('span.mute', { role: 'status' }, '쓰면 바로 저장돼'), alarm = h('div.alarm');
  const L = { store, ui, saved, asked: false, get log() { return store.ext('log', fresh()); }, get system() { return store.project.house.system; },
    set(fn) { mine = true; try { store.setExt('log', fn, fresh()); } finally { mine = false; } saved.textContent = `저장됨 ${new Date().toTimeString().slice(0, 5)}`; },
    tasks() { if (!cache) try { cache = computeSchedule?.(store.project, store.derived) || []; } catch (e) { console.warn(e); cache = []; } return cache; },
    matNames() { if (!names) try { names = (computeBOQ?.(store.project, store.derived) || []).map(b => b.name); } catch (e) { console.warn(e); names = []; } return names; },
    photosOn: iso => Object.values(L.log.photos).filter(m => m.date === iso), newIssue: (init, done) => editIssue(L, init, done), tab(t) { L.auto.flush(); nav.to(t); } };
  L.auto = autosave();
  const draw = () => { L.auto.flush(); const [title, lead, view, act] = VIEWS[nav.cur], a = act?.(L) || []; root.classList.toggle('wide', nav.cur === 'story'); root.replaceChildren(nav.cur === 'day' ? pageHead(title, lead, ...a) : innerHead(nav, '현장 일지', title, lead, ...a), alarm, view(L)); };
  nav = pages(Object.keys(VIEWS), draw); draw();
  estimate().then(e => { if (alive && e.mode === 'memory') alarm.replaceChildren(note('fail', '이 창에서는 사진이 저장 안 돼. 글은 저장되지만, 사진은 창을 닫으면 사라져. ', h('button.lnk', { type: 'button', onclick: () => L.tab('store') }, '사진 보관 보기'))); });
  const off = store.subscribe((_, why) => { if (why !== 'ext:log') cache = names = null; if (mine || /^ext:/.test(why)) return; draw(); }), flush = () => L.auto.flush(), hide = () => { if (document.hidden) flush(); };
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', hide);
  return () => { alive = false; flush(); off(); nav.stop(); removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); releaseUrls(); };
}
