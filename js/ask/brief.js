// AI에게 보낼 글을 만든다. 이름·주소·소유자는 넣지 않고, 사람이 직접 지은 방·층·작업 이름도 종류 이름으로 바꾼다.
import { ROOM_TYPES, SYSTEMS, PYEONG } from '../core/model.js';
import { LAWS } from '../data/laws.js';
import { fmt } from '../core/ui.js';
import { norm } from '../data/glossary.js';
import { isComplex, useOf } from '../data/uses.js';
import { useFacts, legalUse, unitText, parkingFor } from '../engine/uses-rules.js';

const load = async (path, name) => { try { return (await import(path))[name] || null; } catch (e) { console.warn(path, e); return null; } };
let engines; const getEngines = () => engines ||= Promise.all([load('../engine/rules.js', 'checkRules'), load('../engine/rules.js', 'permitPath'), load('../engine/structure.js', 'checkStructure'), load('../engine/energy.js', 'checkEnergy'), load('../engine/schedule.js', 'computeSchedule')])
  .then(([rules, permit, structure, energy, schedule]) => ({ rules, permit, structure, energy, schedule }));
const run = (f, ...a) => { try { return f?.(...a) || null; } catch (e) { console.error(e); return null; } };

/** 지금 집의 계산 결과 → {checks:[...], permit, tasks:[...]} */
export async function facts(project, d) {
  const E = await getEngines(), at = (group, xs) => (xs || []).map(x => ({ ...x, from: group }));
  return { checks: [...at('법규', run(E.rules, project, d)), ...at('구조', run(E.structure, project, d)), ...at('단열', run(E.energy, project, d))], permit: run(E.permit, project, d), tasks: run(E.schedule, project, d) || [] };
}
export const nextTasks = (tasks, n = 3) => [...tasks.filter(t => t.status === 'doing' || (t.status === 'late' && t.record?.start)), ...tasks.filter(t => t.status !== 'done' && !(t.status === 'doing' || (t.status === 'late' && t.record?.start))).sort((a, b) => a.start - b.start)].slice(0, n);

/** 보내기 직전에 모든 글에 씌우는 가림막 */
export function scrubber(project) {
  const m = project.meta || {}, pairs = [], add = (s, to) => { s = String(s || '').trim(); if (s.length >= 2) pairs.push([s, to]); };
  add(m.address, '(주소)'); for (const w of String(m.address || '').split(/[\s,()]+/)) if (/^[가-힣\d]{2,}(읍|면|리|동|로|길)$/.test(w)) add(w, '(동네)'); add(m.owner, '(이름)'); if (m.name !== '우리 집') add(m.name, '(집 이름)');
  for (const f of project.house.floors) { if (!/^(지하\s*)?\d+층$/.test(f.name || '')) add(f.name, '한 층'); for (const r of f.rooms) { const k = ROOM_TYPES[r.type]?.label || '방'; if (r.name !== k) add(r.name, k); } }
  for (const t of project.ext?.schedule?.custom || []) add(t.name, '직접 추가한 작업');
  pairs.sort((a, b) => b[0].length - a[0].length);
  return s => { const names = t => pairs.reduce((x, [a, b]) => x.split(a).join(b), t);
    return names(String(s).replace(/\d{6}\s*-\s*[1-8]\d{6}/g, '(주민번호)').replace(/01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/g, '(전화번호)').replace(/0\d{1,2}-\d{3,4}-\d{4}/g, '(전화번호)').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '(메일)')
      .replace(/[가-힣]{1,10}[리동가로길]\s*(산\s*)?\d+(-\d+)?\s*번지/g, '(지번)').replace(/[가-힣]{1,10}[리동]\s*(산\s*)?\d+-\d+/g, '(지번)').replace(/[가-힣\d]{1,12}[로길]\s*\d+-\d+/g, '(지번)')); };
}

const FACE = { N: '북', S: '남', E: '동', W: '서' };
/** 건물 종류와 집·가게 수 한 줄 */
function kindLine(p, d, f) {
  const U = useOf(p), F = useFacts(p, d), P = parkingFor(p, d), pm = f.permit || {}, n = fmt.n;
  return `건물 종류: ${U.name}(법 이름 ${legalUse(p, d)}). ${unitText(p, d)}. 집 넓이 합계 ${n(F.homeArea, 1)}㎡${F.nh ? `, 집이 있는 층 ${F.homeFloors}개` : ''}${F.shopArea ? `, 가게 몫 ${n(F.shopArea, 1)}㎡` : ''}. 필요한 주차 ${P.cars}대(조례 전). ${F.piloti > .5 ? '1층 필로티 주차장 있음. ' : ''}등기: ${U.sale}. 감리: ${pm.designated ? '허가권자 지정 대상' : '건축주 선정 또는 의무 아님'}. 소방서 동의: ${{ need: '대상', maybe: '확인 필요' }[pm.fire?.k] || '대상 아님'}`;
}
export function summary(project, d, f) {
  const H = project.house, S = project.site, a = d.areas, n = fmt.n, today = fmt.iso(new Date()), cx = isComplex(project);
  const line = x => `- [${x.from}] ${x.title}: ${x.status === 'fail' ? '위반' : '주의'}. 지금 ${x.value} / 기준 ${x.limit}${x.fix ? ` / 고치는 법 ${x.fix}` : ''}`;
  const bad = f.checks.filter(c => c.status === 'fail'), warn = f.checks.filter(c => c.status === 'warn'), done = f.tasks.filter(t => t.status === 'done').length, left = nextTasks(f.tasks, 5);
  return [
    `오늘 ${today}`,
    `땅: ${n(a.site, 1)}㎡, ${S.zone}, 지목 ${S.landCategory}, ${S.eupmyeon ? '읍·면' : '동 지역'}, 닿은 도로 ${d.edges.filter(e => e.road).map(e => `${FACE[e.face]}쪽 폭 ${n(e.road.width / 1000, 1)}m`).join(', ') || '없음'}, 물 ${S.water}, 하수 ${S.sewer}, 단열지역 ${S.climate}, 경사 ${S.slopePct}%`,
    cx ? kindLine(project, d, f) : '',
    `${cx ? '건물' : '집'}: ${SYSTEMS[H.system]?.label || H.system}, ${a.floors}층, 연면적 ${n(a.gross, 1)}㎡(${n(a.gross / PYEONG, 1)}평), 건축면적 ${n(a.building, 1)}㎡, 건폐율 ${n(a.bcr, 1)}%, 용적률 ${n(a.far, 1)}%, 높이 ${n(a.height / 1000, 2)}m`,
    `지붕 ${H.roof.type} 물매 ${H.roof.pitch}, 처마 ${H.roof.overhang}mm. 기초 ${H.foundation.type} 두께 ${H.foundation.thick}mm 깊이 ${H.foundation.depth}mm. 난방 ${H.finishes.heating}`,
    ...d.floors.map((fl, i) => `${i + 1}층 방: ${fl.rooms.map(r => `${ROOM_TYPES[r.type]?.label || '방'} ${n(r.w / 1000, 2)}x${n(r.h / 1000, 2)}m`).join(', ')}. 천장 ${n(fl.ceiling / 1000, 2)}m`),
    f.permit ? `절차: ${f.permit.type}. 직접 시공 ${f.permit.selfBuild?.ok ? '가능' : '불가'}. 감리: ${f.permit.supervision}` : '',
    `앱 판정: 위반 ${bad.length}개, 주의 ${warn.length}개`, ...bad.map(line), ...warn.map(line),
    f.tasks.length ? `공정: 전체 ${f.tasks.length}개 중 완료 ${done}개. 다음 일: ${left.map(t => `${t.name}(${fmt.iso(t.start)}, 담당 ${t.custom ? '미정' : t.who})`).join(' / ')}` : ''
  ].filter(Boolean).join('\n');
}

const STOP = new Set(['건축', '공사', '주택', '단독주택', '별표', '1종', '2종', '건축주', '건물', '대지', '집']);
/** 질문과 관계있는 조문(앱에 저장된 것) 최대 3개 */
export function lawsFor(q, n = 3) {
  const k = norm(q);
  return LAWS.map(l => [[...l.tags, ...l.title.split(/\s+/)].map(norm).filter(t => t.length >= 2 && !STOP.has(t) && k.includes(t)).reduce((s, t) => s + t.length, 0), l]).filter(x => x[0]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
}
const lawText = l => `[${l.law} ${l.article}] ${l.verified ? '원문 일부' : '원문 아님, 요약'}: ${l.text}${l.more ? `\n덧붙임: ${l.more}` : ''}${l.gap ? `\n덜 확인한 점: ${l.gap}` : ''}\n링크: ${l.url} (확인일 ${l.asOf})`;

const RULES = `너는 한국에서 처음 집을 짓는 건축주를 돕는 집짓기 선생님이야. 아래 규칙을 지켜.
- 짧은 반말로 써. 이모지는 쓰지 마.
- 첫 줄에 결론. 그다음 까닭, 그다음 지금 할 일을 순서대로.
- 전문용어는 처음 나올 때 괄호로 쉬운 말을 붙여. 크기와 무게는 떠올리기 쉬운 것과 비교해.
- 법 이야기는 "원문"을 먼저 따옴표로 옮기고, 그 아래 "쉽게 말하면"으로 12살도 알게 풀어. 아래 준 원문이나 웹에서 직접 본 원문만 인용해. 없으면 원문을 지어내지 말고 "원문은 못 봤어"라고 말해. 조문 번호도 확실할 때만 적어.
- 모르면 모른다고 해. 지역 조례, 최신 단가, 현장 상태처럼 여기서 알 수 없는 것은 누구에게 무엇을 물어야 하는지 알려 줘.
- 새로 짓는 집의 설계는 신고 대상이어도 원칙적으로 건축사 몫이야. 구조계산, 전기, 가스, 소방, 정화조도 자격자가 해야 해. 대신할 수 있다고 말하지 마.
- 무너짐, 추락, 감전, 가스처럼 다칠 수 있는 일은 멈추고 확인할 것부터 말해.
- 집 정보에 없는 숫자를 있는 것처럼 말하지 마. 계산은 식을 보여 줘.
- 질문이 짧으면 답도 짧게. 제목, 목록, 표, 굵게만 써.`;
/** 첫 메시지 앞에 붙일 글 전체. 화면의 "보내는 내용 보기"도 이걸 그대로 보여 준다. */
export function briefing(project, d, f, question = '') {
  const laws = lawsFor(question);
  return `${RULES}\n\n[지금 설계 중인 ${isComplex(project) ? '건물' : '집'}. 앱이 계산한 값이야]\n${summary(project, d, f)}${laws.length ? `\n\n[앱에 저장된 관련 법]\n${laws.map(lawText).join('\n\n')}` : ''}`;
}

/** 지금 상태에서 나올 만한 질문 */
export function quickQuestions(f) {
  const out = [], bad = f.checks.filter(c => c.status === 'fail'), warn = f.checks.filter(c => c.status === 'warn');
  for (const c of bad.slice(0, 2)) out.push([`${c.title} 위반, 어떻게 고쳐?`, 'fail']);
  for (const c of warn.slice(0, bad.length ? 1 : 2)) out.push([`${c.title} 주의, 뭘 확인해?`, 'warn']);
  const t = nextTasks(f.tasks, 1)[0]; if (t) out.push([`"${t.name}" 할 때 뭘 챙겨?`, '']);
  if (f.permit) out.push([`${f.permit.type} 전에 준비할 서류 순서대로 알려 줘`, '']);
  out.push(['이 평면에서 불편할 곳 세 군데만 짚어 줘', '']); return out.slice(0, 6);
}
