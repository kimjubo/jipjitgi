// 시작 화면 계산: 엔진과 저장값에서 핵심 숫자, 여정 위치, 할 일을 뽑는다. DOM 없음.
// 엔진은 하나씩 따로 불러온다. 하나가 없어도 나머지는 돌아가야 한다.
import { fmt } from '../core/ui.js';
const FILES = { rules: '../engine/rules.js', boq: '../engine/boq.js', cost: '../engine/cost.js', schedule: '../engine/schedule.js', structure: '../engine/structure.js',
  energy: '../engine/energy.js', geo: '../engine/sitegeo.js', docs: '../data/docs.js', stages: '../data/stages.js', templates: '../data/templates.js' };
export async function loadEngines() {
  const M = {};
  await Promise.all(Object.entries(FILES).map(async ([k, f]) => { try { M[k] = await import(f); } catch (e) { M[k] = null; console.warn('시작 화면: 없는 모듈', k, e.message); } }));
  return M;
}
const safe = (name, fn, no = null) => { try { return fn() ?? no; } catch (e) { console.warn('시작 화면 계산 실패:', name, e); return no; } };
const DAY = 864e5, day0 = d => { const x = new Date(d); return new Date(x.getFullYear(), x.getMonth(), x.getDate()); };
export const daysLeft = (d, today = new Date()) => Math.round((day0(d) - day0(today)) / DAY);
const count = a => a.reduce((o, r) => { o[r.status] = (o[r.status] || 0) + 1; return o; }, { ok: 0, warn: 0, fail: 0, info: 0 });

/** 화면이 쓰는 값 한 묶음. 못 구한 값은 null */
export function snapshot(M, p, d, today = new Date()) {
  const s = { p, d, today, ext: p.ext || {} }, start = s.ext.start || {};
  s.hasHouse = d.floors.some(f => f.rooms.length);
  s.rules = safe('법규', () => M.rules?.checkRules(p, d)); s.ruleN = s.rules && count(s.rules);
  s.permit = safe('인허가', () => M.rules?.permitPath(p, d));
  const st = safe('구조', () => M.structure?.checkStructure(p, d)), en = safe('단열', () => M.energy?.checkEnergy(p, d));
  s.eng = st || en ? [...(st || []), ...(en || [])] : null; s.engN = s.eng && count(s.eng);
  s.boq = safe('자재', () => { const b = M.boq?.computeBOQ(p, d); return b && (M.boq.applyPrices ? M.boq.applyPrices(b, s.ext.materials?.prices || {}) : b); });
  s.cost = s.boq && safe('예산', () => M.cost?.computeCost(p, d, s.boq));
  s.modes = s.boq && safe('직영·도급 비교', () => M.cost?.compareModes?.(p, d, s.boq));
  s.tasks = safe('공정', () => M.schedule?.computeSchedule(p, d, { today }), []); s.sum = s.tasks.length ? safe('공정 요약', () => M.schedule.summarize(s.tasks)) : null;
  s.docs = safe('서류', () => docState(M, p, d, s), null);
  s.mat = s.boq && matState(M, s);
  s.budget = +start.answers?.budget || 0; s.zoneUnknown = !!start.zoneUnknown && p.site.zone === start.zoneGuess;
  s.journey = journey(s); s.todos = todos(s);
  return s;
}

function docState(M, p, d, s) {
  const D = M.docs; if (!D?.judgeDocs || !s.permit) return null;
  const saved = s.ext.docs || {}, st = id => saved.items?.[id]?.st || '';
  const list = D.judgeDocs(D.docContext(p, d, s.permit, saved.cond || {})).filter(x => st(x.id) !== 'skip' && (x.state === 'need' || st(x.id))).map(x => ({ ...x, done: st(x.id) === 'done', doing: st(x.id) === 'doing' }));
  const pre = list.filter(x => ['look', 'buy', 'design', 'permit', 'start'].includes(x.phase)), phase = id => D.PHASES.find(x => x.id === id)?.name || '';
  return { list, pre, need: list.length, done: list.filter(x => x.done).length, preLeft: pre.filter(x => !x.done).length, next: list.find(x => !x.done) || null, phase, isDone: id => st(id) === 'done' };
}

function matState(M, s) {
  const status = s.ext.materials?.status || {}, orders = s.ext.schedule?.orders || {}, open = i => !['order', 'in'].includes(status[i.id]);
  const plan = s.tasks.length ? safe('주문일', () => M.schedule.orderPlan(s.tasks, s.boq), []) : [];
  const wait = plan.map(g => ({ ...g, items: g.items.filter(open) })).filter(g => g.items.length && !g.started && !orders[g.key]);
  return { total: s.boq.length, arrived: s.boq.filter(i => status[i.id] === 'in').length, ordered: s.boq.filter(i => status[i.id] === 'order').length, wait, next: wait.find(g => !['prep', 'permit', 'site'].includes(g.stage)) // 측량·울타리 같은 준비 품목 말고 진짜 자재부터
      || wait[0] || null };
}

const WORK = ['site', 'foundation', 'frame', 'roof', 'window', 'mep', 'insul', 'exterior', 'interior', 'finish', 'civil'];
const md = d => `${d.getMonth() + 1}월 ${d.getDate()}일`, ym = d => `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
export { md, ym };

/** 땅→설계→서류→자재→시공→입주. done 과 지금 위치는 기록에서만 판단한다(날짜가 지났다고 끝난 걸로 치지 않음) */
function journey(s) {
  const t = id => s.tasks.find(x => x.id === id), did = id => t(id)?.status === 'done', work = s.tasks.filter(x => WORK.includes(x.stage)), workDone = work.filter(x => x.status === 'done').length;
  const started = work.some(x => x.record?.start || x.record?.end || x.status === 'done'), docDone = id => !!s.docs?.isDone(id), sample = s.p.meta.sample, f = s.ruleN?.fail;
  const steps = [
    { id: 'site', name: '땅', view: 'site', text: s.ruleN ? (f ? `법규 위반 ${f}개` : '법규 위반 없음') : '법규 계산 못 함', done: did('p_land') || (!sample && !!s.p.meta.address && f === 0 && !s.zoneUnknown) },
    { id: 'plan', name: '설계', view: 'plan', text: s.engN ? (s.engN.fail ? `구조·단열 위반 ${s.engN.fail}개` : s.engN.warn ? `구조·단열 주의 ${s.engN.warn}개` : '구조·단열 통과') : '구조 계산 못 함', done: did('p_arch') || docDone('design-set') },
    { id: 'docs', name: '서류', view: 'docs', text: s.docs ? `${s.docs.need}개 중 ${s.docs.done}개 끝` : '서류 목록 없음', done: did('a_start') || docDone('start-report') || (!!s.docs && s.docs.pre.length > 0 && !s.docs.preLeft) },
    { id: 'materials', name: '자재', view: 'materials', text: s.mat ? (s.mat.arrived ? `${s.mat.total}개 중 ${s.mat.arrived}개 도착` : s.mat.next ? `첫 주문 ${md(s.mat.next.order)}` : `${s.mat.total}개 품목`) : '자재 계산 못 함', done: !!s.mat && s.mat.total > 0 && s.mat.arrived === s.mat.total },
    { id: 'build', name: '시공', view: 'schedule', text: workDone ? `${work.length}개 중 ${workDone}개 끝` : s.sum ? `${md(s.sum.groundbreak)} 땅 파기` : '공정 계산 못 함', done: work.length > 0 && workDone === work.length },
    { id: 'move', name: '입주', view: 'schedule', text: s.sum ? ym(s.sum.move) : '날짜 계산 못 함', done: did('z_move') }
  ];
  let now = steps.findIndex(x => !x.done); if (now < 0) now = 5;
  if (started) now = steps[4].done ? 5 : 4; // 공사를 시작했으면 앞 칸 기록이 비어 있어도 시공이 지금 자리
  return { steps, now };
}

/** 급한 순서로 3개. 같은 화면으로 가는 일은 하나만 */
export function todos(s, n = 3) {
  const out = [], add = (score, view, title, why, act) => out.push({ score, view, title, why, act }), { p, d } = s, near = x => { const k = daysLeft(x, s.today); return k < 0 ? `${-k}일 지남` : k === 0 ? '오늘' : `${k}일 뒤`; };
  if (!s.hasHouse) add(120, 'plan', '방부터 그려', '방이 하나도 없어서 면적도 비용도 못 구해.', '평면 그리기');
  const bad = s.rules?.filter(r => r.status === 'fail') || [];
  if (bad.length) add(100, 'site', bad.length > 1 ? `법규 위반 ${bad.length}개 고치기` : `${bad[0].title} 고치기`, `${bad.length > 1 ? bad[0].title + ' ' : ''}지금 ${bad[0].value}, 기준 ${bad[0].limit}. ${bad[0].fix}`, '고치러 가기');
  if (d.warnings.length) add(98, 'plan', '평면 오류 고치기', d.warnings.slice(0, 2).map(w => w.msg).join(', ') + (d.warnings.length > 2 ? ` 외 ${d.warnings.length - 2}개` : '') + '.', '평면 열기');
  if (s.zoneUnknown) add(95, 'site', '용도지역(땅의 쓰임새) 확인', `지금은 ${p.site.zone}으로 가정한 값이야. 토지이음에서 주소를 넣으면 진짜 용도지역이 나와. 이게 바뀌면 지을 수 있는 크기도 바뀌어.`, '땅 정보 넣기');
  const late = s.tasks.filter(t => t.status === 'late');
  if (late.length) add(96, 'schedule', late.length > 1 ? `밀린 일 ${late.length}개 정리` : `${late[0].name} 밀림`, `계획은 ${md(late[0].planEnd || late[0].end)}까지였어. 끝냈으면 완료로 적고, 아니면 날짜를 고쳐.`, '공정표 열기');
  const ef = s.eng?.filter(r => r.status === 'fail') || [], ew = s.eng?.filter(r => r.status === 'warn') || [];
  if (ef.length) add(90, 'engineering', `구조·단열 위반 ${ef.length}개`, `${ef[0].title}: ${ef[0].value}. ${ef[0].fix}`, '고치러 가기');
  else if (ew.length) add(62, 'engineering', `구조·단열 주의 ${ew.length}개 확인`, `${ew[0].title}: ${ew[0].value}. ${ew[0].fix}`, '구조 보기');
  if (s.budget && s.cost && s.cost.total > s.budget) add(85, 'budget', '예산 넘침', `예상 ${fmt.man(s.cost.total)}, 정한 돈은 ${fmt.man(s.budget)}. ${fmt.man(s.cost.total - s.budget)} 모자라. 면적을 줄이는 게 제일 크게 줄어.`, '줄일 곳 찾기');
  if (!p.meta.address) add(p.meta.sample ? 80 : 75, 'site', '내 땅 넣기', `지금은 ${Math.round(d.areas.site).toLocaleString('ko-KR')}㎡ ${p.meta.sample ? '예시 땅' : '땅'}, ${p.site.zone}으로 계산해. 주소와 변 길이를 넣으면 법규 판정이 네 땅 기준으로 바뀌어.`, '땅 넣기');
  const g = s.mat?.next, dated = !!p.meta.startDate;
  if (g) { const k = daysLeft(g.order, s.today), names = g.items.slice(0, 2).map(i => i.name).join(', ') + (g.items.length > 2 ? ` 외 ${g.items.length - 2}개` : '');
    add(k <= 14 ? (dated ? 88 : 66) : 40, 'materials', k < 0 ? '자재 주문 늦음' : k <= 14 ? '자재 주문할 때' : '다음 자재 주문 준비', `${names}. ${md(g.order)}까지 주문해야 ${md(g.need)} ${g.taskName}에 맞아(${near(g.order)}).`, '자재 보기'); }
  const x = (s.journey?.now === 4 && s.docs?.list.find(q => !q.done && ['build', 'finish'].includes(q.phase))) || s.docs?.next; // 공사 중이면 공사 서류부터
  if (x) add(70, 'docs', x.title, `${s.docs.phase(x.phase)} 서류. ${x.who ? `${x.who}, ` : ''}${x.where || ''}. 필요한 ${s.docs.need}개 중 ${s.docs.done}개 끝.`, '서류 열기');
  const live = s.tasks.filter(t => t.status !== 'done'), hold = live.find(t => t.hold && dated && daysLeft(t.start, s.today) <= 7);
  if (hold) add(94, 'schedule', `${hold.name}: 덮기 전에 확인`, `${md(hold.start)}(${near(hold.start)}). ${hold.tip}.`, '확인할 것 보기');
  const next = live.find(t => t.status === 'doing') || live.filter(t => t.critical).sort((a, b) => a.start - b.start)[0];
  if (!dated && s.tasks.length) add(45, 'schedule', '시작일 정하기', '날짜가 비어 있어서 오늘 시작으로 계산하고 있어. 시작일을 정해야 주문일과 장마, 추위를 맞게 따져.', '날짜 정하기');
  if (next) add(dated ? 60 : 44, 'schedule', next.name, `${md(next.start)}부터 ${md(next.end)}까지, ${next.who}. ${next.tip}.`, '공정표 열기');
  const seen = new Set();
  return out.sort((a, b) => b.score - a.score).filter(t => !seen.has(t.view) && seen.add(t.view)).slice(0, n);
}

/** 직영 현실 숫자: 건축주 몫 작업, 검측, 직접 지을 때와 맡길 때 차이 */
export function reality(s) {
  const mine = s.tasks.filter(t => /건축주/.test(t.who)), hold = s.tasks.filter(t => t.hold), c = s.modes?.contract?.total, o = s.modes?.self?.total;
  return { mine: mine.length, hold: hold.length, months: s.sum ? s.sum.buildDays / 30.4 : null, contract: c || null, self: o || null, gap: c && o ? c - o : null };
}
