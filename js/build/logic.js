// 시공 매뉴얼 계산부(DOM 없음). 단계 거르기, 기록 키, 진행률, 내 집 숫자, 자재 짝짓기, 검색, CSV.
import { fmt } from '../core/ui.js';
import { hasLift } from '../engine/lift.js';
import { systemLayers, SYSTEMS, ROOM_TYPES } from '../core/model.js';

/** ext.build 저장 모양. steps[key]=완료 시각, insp[key]={r:'pass'|'fail'|'', memo, at, log:[{r,at}]}. key는 '단계/id' 또는 '단계/질문'. clash[id]={ok:'yes'|'na', at, memo}=공종 부딪힘 */
export const init = () => ({ stage: '', steps: {}, insp: {}, clash: {} });
export const arr = v => v == null ? [] : Array.isArray(v) ? v : [v];
export const fits = (x, sys) => !x.system || arr(x.system).includes(sys);
export const stepKey = (stage, s) => `${stage}/${s.id || s.title}`;
export const inspKey = (stage, q) => `${stage}/${q.id || q.q}`;

// 매뉴얼에는 모든 마감이 다 있다. 우리 집에 확실히 없는 것만 뺀다. [제목·질문 정규식, (집, 유도값, 마감) → 우리 집 것인가]
const flat = d => d.roofs.some(r => r.type === '평지붕'), pitched = d => d.roofs.some(r => r.type !== '평지붕');
const ONLY = [
  [/^엘리베이터/, p => hasLift(p)],
  [/\(2층집\)|^계단|난간이 튼튼/, (p, d) => d.floors.length > 1], [/평지붕|^난간벽|배수구가 둘/, (p, d) => flat(d)], [/^금속지붕/, (p, d, F) => pitched(d) && !/슁글|기와/.test(F.roof)], [/슁글/, (p, d, F) => pitched(d) && /슁글|기와/.test(F.roof)],
  [/^스타코/, (p, d, F) => /스타코|미장|드라이|스톤/.test(F.ext)], [/치장벽돌|벽돌 연결/, (p, d, F) => /벽돌/.test(F.ext) || p.house.system === '조적'], [/^사이딩/, (p, d, F) => !/스타코|미장|드라이|벽돌/.test(F.ext)],
  [/^정화조/, p => !/공공/.test(p.site.sewer)], [/^공공하수도/, p => /공공/.test(p.site.sewer)], [/^페인트/, (p, d, F) => /페인트|도장/.test(F.wall)]
];
export const mine = (text, p, d) => ONLY.every(([re, ok]) => !re.test(text) || ok(p, d, p.house.finishes));

/** 매뉴얼 원본 + 구조방식 → 이 집에 맞는 순서와 검측만. 도구 표기도 한 모양으로 */
export function forSystem(man, project, d, all = false) {
  if (!man) return null;
  const sys = project.house.system, my = t => all || mine(t, project, d), only = a => arr(a).filter(x => fits(x, sys));
  return { ...man, hidden: [...only(man.steps).map(s => s.title), ...only(man.inspect).map(q => q.q)].filter(t => !mine(t, project, d)), steps: only(man.steps).filter(s => my(s.title)).map(s => ({ ...s, key: stepKey(man.stage, s) })), inspect: only(man.inspect).filter(q => my(q.q)).map(q => ({ ...q, key: inspKey(man.stage, q) })),
    tools: only(man.tools).map(t => typeof t === 'string' ? { name: t } : t), materials: only(man.materials).map(m => typeof m === 'string' ? m : m.name),
    safety: only(man.safety).map(s => typeof s === 'string' ? s : s.text), pro: only(man.pro).map(s => typeof s === 'string' ? s : s.text || s.what), faq: only(man.faq), sources: arr(man.sources) };
}

export function progress(man, ext) {
  if (!man) return { done: 0, total: 0, pct: 0, fails: [], openCritical: [], checked: 0, started: false };
  const done = man.steps.filter(s => ext.steps[s.key]).length, r = q => ext.insp[q.key]?.r, checked = man.inspect.filter(r).length, passed = man.inspect.filter(q => r(q) === 'pass').length;
  const total = man.steps.length + man.inspect.length, n = done + passed; // 불합격은 봤어도 끝난 게 아니다
  return { done, checked, passed, total, pct: total ? Math.floor(n / total * 100) : 0, fails: man.inspect.filter(q => r(q) === 'fail'), criticalFails: man.inspect.filter(q => q.critical && r(q) === 'fail'),
    openCritical: man.inspect.filter(q => q.critical && !r(q)), started: done + checked > 0 };
}

/** 앞 단계에 남은 문제. 불합격은 몇 단계 뒤에서도 계속, 안 본 필수 검측은 지금 단계를 시작했을 때 바로 앞 시작한 단계만 */
export function gate(order, stage, mans, ext) {
  const i = order.indexOf(stage), prev = order.slice(0, i).filter(id => mans[id]), fails = prev.flatMap(id => progress(mans[id], ext).criticalFails.map(q => ({ stage: id, q })));
  const last = prev[prev.length - 1], here = progress(mans[stage], ext), p = last && progress(mans[last], ext);
  return { fails, unchecked: p && here.started && p.openCritical.length ? { stage: last, list: p.openCritical } : null };
}

export function mark(ext, key, r, at = new Date().toISOString()) {
  const o = ext.insp[key] ||= { r: '', memo: '', at: '', log: [] }; o.log ||= [];
  o.r = o.r === r ? '' : r; o.at = o.r ? at : ''; // 같은 단추를 다시 누르면 취소
  if (o.r) o.log.push({ r: o.r, at }); else o.log.pop();
  if (!o.r && !o.memo && !o.log.length) delete ext.insp[key];
}
const p2 = n => String(n).padStart(2, '0');
export const when = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${fmt.date(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };

/** 단계마다 현장에서 바로 쓰는 우리 집 숫자 [[이름, 값, 뜻]] */
export function houseFacts(stage, project, d) {
  const H = project.house, q = d.q, a = d.areas, F = H.foundation, m = d.mainRoof, n = fmt.n, one = v => n(v, 1), ops = d.floors.flatMap(f => f.walls.flatMap(w => w.openings)), rooms = d.floors.flatMap(f => f.rooms);
  const wins = ops.filter(o => o.kind === 'window'), big = [...wins].sort((x, y) => y.w * y.h - x.w * x.h)[0], wet = rooms.filter(r => ROOM_TYPES[r.type]?.wet), box = d.floors[0]?.bbox;
  const layer = systemLayers(H.system, project.site.climate).filter(l => /단열|글라스울|EPS/.test(l[0])), diag = box && Math.hypot(box.w, box.h);
  const outer = box && ['집 크기', `${n(box.w)} × ${n(box.h)}mm`, d.floors[0].rects.length > 1 ? '벽 중심선, 꺾인 집이라 제일 긴 쪽' : '벽 중심선 기준'];
  const T = {
    prep: [['대지', fmt.area(a.site)], ['연면적', fmt.area(a.gross)], ['층수', a.floors + '층']],
    permit: [['건축면적', fmt.m2(a.building, 2)], ['연면적', fmt.m2(a.gross, 2)], ['건폐율', one(a.bcr) + '%'], ['높이', fmt.m(a.height)]],
    site: [outer, box && d.floors[0].rects.length === 1 && ['네모 대각선', n(diag) + 'mm', '벽 중심선 네모. 두 대각선이 이 숫자면 직각'], ['기초 깊이', n(F.depth) + 'mm', '설정값. 어는 깊이는 구조·단열에서 확인'], ['제일 가까운 경계까지', fmt.m(Math.min(...d.edges.map(e => e.setback))), '벽 중심선 기준']],
    foundation: [outer, ['기초 종류', F.type, `두께 ${n(F.thick)}mm`], ['1층 바닥면적', fmt.m2(q.slabArea)], ['집 둘레', one(q.extPerimeter) + 'm', '거푸집 길이의 바탕'], ['땅에서 1층 바닥까지', n(F.height) + 'mm']],
    frame: [['구조', SYSTEMS[H.system].label], ['바깥벽 길이', one(q.extLen) + 'm', a.floors > 1 ? '모든 층 합' : ''], ['안쪽벽 길이', one(q.intLen) + 'm'], ...d.floors.map(f => [f.name + ' 층고', n(f.height) + 'mm', `천장까지 ${n(f.ceiling)}mm`])],
    roof: [['지붕 모양', H.roof.type, m?.pitch ? `기울기 ${one(Math.atan(m.pitch) * 180 / Math.PI)}도, 1m에 ${n(m.pitch * 1000)}mm` : ''], ['지붕 면적', fmt.m2(q.roofArea), '경사 따라 잰 값'], m?.overhang ? ['처마 나온 길이', n(m.overhang) + 'mm'] : null, ['제일 높은 곳', fmt.m(a.height), '추락 위험']],
    window: [['창', wins.length + '개', '합계 ' + fmt.m2(q.windowArea)], big && ['제일 큰 창', `${n(big.w)} × ${n(big.h)}mm`, `5mm 유리 두 장이면 유리만 약 ${n(big.w * big.h / 1e6 * 25)}kg${big.w * big.h > 1.2e6 ? '. 여럿이 들어' : ''}`], ['바깥문', ops.filter(o => o.kind === 'door').length - q.intDoors + '개']],
    mep: [['물 쓰는 방', wet.length + (rooms.some(r => r.type === 'kitchen') ? 1 : 0) + '곳', wet.map(r => r.name).join(', ') + (rooms.some(r => r.type === 'kitchen') ? ', 주방' : '')], ['난방', H.finishes.heating], ['난방 바닥', fmt.m2(q.floorFinish), '물 쓰는 방 빼고']],
    insul: [['바깥벽(창 뺀)', fmt.m2(q.extWallNet)], ['단열재', layer.map(l => `${l[0]} ${l[1]}mm`).join(' + ') || '-', '기본 구성. 바꿨으면 구조·단열 화면 값'], ['천장 면적', fmt.m2(q.ceiling)]],
    exterior: [['외장재', H.finishes.ext], ['바르거나 붙일 면적', fmt.m2(q.extWallNet), '박공벽 포함, 창 뺀 값'], ['처마 높이', fmt.m(a.eaveHeight), '비계 높이의 바탕']],
    interior: [['석고보드 칠 벽면', fmt.m2(q.intWallFace)], ['천장', fmt.m2(q.ceiling)], ['방수할 바닥', fmt.m2(q.wetFloor), wet.map(r => r.name).join(', ')], ['난방 바닥', fmt.m2(q.floorFinish)]],
    finish: [['바닥재', H.finishes.floor, fmt.m2(q.floorFinish)], ['벽', H.finishes.wall], ['실내문', q.intDoors + '개'], ['욕실·물 쓰는 벽', fmt.m2(q.wetWall), '창·문 안 뺀 값']],
    civil: [['마당', fmt.m2(a.site - a.building), '대지에서 집 뺀 값'], ['하수', project.site.sewer], ['물', project.site.water], ['땅 기울기', n(project.site.slopePct, 1) + '%']],
    approval: [['연면적', fmt.m2(a.gross, 2)], ['건축면적', fmt.m2(a.building, 2)], ['높이', fmt.m(a.height)]]
  };
  return (T[stage] || []).filter(Boolean);
}

/** 단계 → 볼 도면(sheet.id 정규식) */
const SHEETS = { prep: /^(outline|site-plan|plan-f)/, permit: /^(outline|measure|site-plan)/, site: /^(site-plan|S-101)/, foundation: /^(S-101|S-301|D-101|M-102)/, frame: /^(S-102|S-20|S-301|D-102)/, roof: /^(plan-roof|S-103|D-104|D-105)/, window: /^(A-50|D-103)/,
  mep: /^(M-10[124]|E-)/, insul: /^(sec-wall|D-102)/, exterior: /^(elev|D-103)/, interior: /^(D-106|D-107|M-103|A-611)/, finish: /^(A-601|D-106|E-10[12])/, civil: /^(site-plan|M-102|D-108)/, approval: /^(index|outline|measure)/ };
export const sheetsFor = (stage, sheets) => sheets.filter(s => SHEETS[stage]?.test(s.id)).sort((a, b) => /^D-/.test(a.id) - /^D-/.test(b.id)); // 상세도는 뒤로

// 너무 흔해서 짝짓기에 쓰면 엉뚱한 자재가 붙는 낱말
const COMMON = new Set('기초 외벽 내벽 지붕 바닥 벽 천장 욕실 다용도실 현관 주방 바깥 실내 외부 단열재 옆면 추가 보강 이음 임시 공사용 문 창 마감 처리 설치 임대 공사 부속 각재 바탕 큰 작은 가스 안쪽 둘레 마감재 자재 하단 받침 기둥 배관 처마 조인트 테이프 메쉬 비닐 방수 콘크리트 1층 고정 철물'.split(' '));
/** 이 순서 글에 나오는 우리 집 자재(최대 4). 자재 이름의 낱말이 제목·재료 기준·방법에 있으면 짝 */
export function stepItems(step, items) {
  const title = step.title, spec = arr(step.spec).join(' '), how = step.how || '', out = [];
  for (const it of items) { if (!(it.qty > 0)) continue; let s = 0;
    for (const w of it.name.split(/[\s·(),/×~]+/)) { if (w.length < 2 || COMMON.has(w) || /^\d/.test(w)) continue; s += title.includes(w) ? 4 : spec.includes(w) ? 2 : how.includes(w) ? 1 : 0; }
    if (s > 1) out.push([s, it]); } // 방법 글에 한 번 스친 것은 뺀다
  out.sort((a, b) => b[0] - a[0]); return out.filter(x => x[0] * 2 > out[0][0]).slice(0, 4).map(x => x[1]);
}
export const qtyText = it => `${fmt.n(it.orderQty, 1)}${it.orderUnit}` + (it.orderUnit !== it.unit ? ` (실제 ${fmt.n(it.qty, 1)}${it.unit})` : '');

/** 띄어 쓴 낱말이 모두 들어 있는 것만. 제목에 있으면 위로 */
export function search(query, mans, order, defects = [], clashes = []) {
  const ws = query.trim().toLowerCase().split(/\s+/).filter(Boolean), out = []; if (!ws.length) return out;
  const add = (o, title, ...texts) => { const t = title.toLowerCase(), body = texts.flat(9).filter(Boolean).join(' '), all = t + ' ' + body.toLowerCase(); if (!ws.every(w => all.includes(w))) return;
    const at = body.toLowerCase().indexOf(ws.find(w => body.toLowerCase().includes(w)) ?? '\0'), from = Math.max(0, at - 24); out.push({ ...o, title, score: ws.filter(w => t.includes(w)).length, text: (from ? '…' : '') + body.slice(from, from + 96) + (body.length > from + 96 ? '…' : '') }); };
  for (const id of order) { const m = mans[id]; if (!m) continue;
    m.steps.forEach(s => add({ kind: '순서', stage: id, key: s.key }, s.title, s.how, s.spec, s.tip, s.mistake, s.stop)); m.inspect.forEach(q => add({ kind: '검측', stage: id, key: q.key }, q.q, q.how, q.pass));
    m.faq.forEach((f, i) => add({ kind: '질문', stage: id, key: 'faq' + i }, f.q, f.a)); m.tools.forEach(t => add({ kind: '도구', stage: id, key: 'tools' }, t.name, t.use)); m.safety.forEach(s => add({ kind: '안전', stage: id, key: 'safety' }, s)); }
  clashes.forEach(c => add({ kind: '부딪힘', stage: c.stage, key: c.key }, c.title, c.check, c.risk, c.who));
  defects.forEach(x => add({ kind: '하자', key: x.id }, x.title, x.signs, x.causes, x.check, x.fix));
  return out.sort((a, b) => b.score - a.score);
}

const R = { pass: '합격', fail: '불합격' };
export function inspRows(order, names, mans, ext) {
  const rows = [['단계', '검측 항목', '확인 방법', '합격 기준', '필수', '결과', '확인 시각', '메모', '지난 기록']], seen = new Set();
  for (const id of order) for (const q of mans[id]?.inspect || []) { const o = ext.insp[q.key] || {}; seen.add(q.key); rows.push([names[id], q.q, q.how, q.pass, q.critical ? '필수' : '', R[o.r] || '안 봄', when(o.at), o.memo, (o.log || []).map(l => `${when(l.at)} ${R[l.r]}`).join(' / ')]); }
  for (const [k, o] of Object.entries(ext.insp)) if (!seen.has(k) && o.r) { const [s, ...q] = k.split('/'); rows.push([names[s] || s, q.join('/'), '', '', '', R[o.r], when(o.at), o.memo, '지금 구조방식이나 매뉴얼에는 없는 항목']); } // 구조를 바꿔도 기록은 안 버린다
  return rows;
}
