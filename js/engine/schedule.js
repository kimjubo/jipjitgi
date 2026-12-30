// 공정 계산: 선후행 + 날씨 달력 + 실제 기록 → 날짜, 주공정(하루 늦으면 입주도 하루 늦는 길), 여유
import { STAGES } from '../data/stages.js';
import { buildTasks } from './schedule-tasks.js';
import { dn, toDate, parseDay, firstDay, finishDay, inRain, inWinter } from './schedule-calendar.js';
export { permitGuess } from './schedule-tasks.js';
export { dn, toDate, parseDay, weatherBands, holidayName } from './schedule-calendar.js';

/** ext.schedule 저장 모양. records[id]={start,end,delay,days,why,skip,checks:[]}, custom=[{id,name,stage,days,who,after,before}], orders={key:true} */
export const EMPTY = { records: {}, custom: [], orders: {}, fiveDay: false, avoidWinter: false };
/** 저장칸 초기값은 매번 새로 만든다(store.setExt가 초기값 객체를 그대로 넣어 고치기 때문) */
export const fresh = () => ({ ...EMPTY, records: {}, custom: [], orders: {} });
export const SOURCES = [
  { text: '건축신고 수리 5일(협의 필요하면 20일)', law: '건축법 제14조', ref: '찾기쉬운 생활법령', url: 'https://easylaw.go.kr/CSP/CnpClsMainBtr.laf?ccfNo=2&cciNo=2&cnpClsNo=1&csmSeq=2861&popMenu=ov', ok: true },
  { text: '착공신고 처리 3일', law: '건축법 제21조', ref: '정부24', url: 'https://www.gov.kr/mw/AA020InfoCappView.do?HighCtgCD=A09006&CappBizCD=15000000069', ok: true },
  { text: '사용승인 신청 후 7일 안에 현장검사', law: '건축법 제22조', ref: '찾기쉬운 생활법령', url: 'https://easylaw.go.kr/CSP/CnpClsMainBtr.laf?ccfNo=3&cciNo=1&cnpClsNo=1&csmSeq=2602&popMenu=ov', ok: true },
  { text: '정화조 준공검사 5일', law: '하수도법 제37조', ref: '정부24', url: 'https://www.gov.kr/mw/AA020InfoCappView.do?HighCtgCD=A02002&CappBizCD=14800000119&tp_seq=', ok: true },
  { text: '전기 사용전점검 3일', law: '전기안전관리법 제12조', ref: '정부24', url: 'https://www.gov.kr/mw/AA020InfoCappView.do?HighCtgCD=A03006&CappBizCD=14500000133', ok: true },
  { text: '취득세 신고 60일', law: '지방세법 제20조', ref: '찾기쉬운 생활법령', url: 'https://www.easylaw.go.kr/CSP/CnpClsMainBtr.laf?popMenu=ov&csmSeq=2602&ccfNo=3&cciNo=2&cnpClsNo=1', ok: true },
  { text: '장마 평년: 중부 6.25~7.26, 남부 6.23~7.24, 제주 6.19~7.20', law: '1991~2020 평년값', ref: '기상청 기상자료개방포털', url: 'https://data.kma.go.kr/climate/rainySeason/selectRainySeasonList.do', ok: true },
  { text: '하루 평균 4℃ 이하면 한중 콘크리트. 굳을 때까지 5℃ 이상 유지', law: 'KCS 14 20 40', ref: '학술 자료와 고시 해설로 확인, 원문 대조 필요', url: 'https://www.kcsc.re.kr', ok: false },
  { text: '양생·받침 기둥 유지 날짜, 팀별 하루 작업량, 제작 기간', law: '기준값', ref: '확인 필요. 업체와 감리에게 물어보고 고쳐', url: '', ok: false }
];
export const CHECKED_AT = '2026-12-30';

function assemble(project, d, saved, opts) {
  let list = buildTasks(project, d, opts).map(t => ({ ...t, planDays: t.days }));
  const has = id => list.some(t => t.id === id), reach = (from, to) => { const seen = new Set(), st = [from]; while (st.length) { const i = st.pop(); if (i === to) return true; if (seen.has(i)) continue; seen.add(i); st.push(...(list.find(t => t.id === i)?.deps || [])); } return false; };
  const custom = saved.custom || [];
  for (const c of custom) list.push({ id: c.id, stage: STAGES.some(s => s.id === c.stage) ? c.stage : 'finish', name: String(c.name || '추가 작업'), who: c.who || '건축주', days: Math.max(1, +c.days || 1), planDays: Math.max(1, +c.days || 1), deps: [], cal: 'work', rain: c.rain ? 1 : 0, tip: '직접 추가한 작업', custom: true });
  for (const c of custom) { // 고리가 생기는 연결은 버린다
    if (c.after && has(c.after) && !reach(c.after, c.id)) list.find(t => t.id === c.id).deps.push(c.after);
    if (c.before && has(c.before) && !reach(c.id, c.before)) list.find(t => t.id === c.before).deps.push(c.id);
  }
  const rec = opts.ignoreRecords ? {} : saved.records || {}, skip = new Set(list.filter(t => rec[t.id]?.skip).map(t => t.id)), by = new Map(list.map(t => [t.id, t]));
  const through = (id, seen = new Set()) => skip.has(id) ? by.get(id).deps.flatMap(x => seen.has(x) ? [] : (seen.add(x), through(x, seen))) : by.has(id) ? [id] : [];
  list = list.filter(t => !skip.has(t.id)).map(t => ({ ...t, deps: [...new Set(t.deps.flatMap(x => through(x)))] }));
  const sorted = [], done = new Set(); let guard = 0; // 위상 정렬
  while (sorted.length < list.length && guard++ < 500) for (const t of list) if (!done.has(t.id) && t.deps.every(x => done.has(x))) { sorted.push(t); done.add(t.id); }
  return { list: sorted, rec };
}

function run(project, d, opts) {
  const saved = { ...EMPTY, ...(opts.saved || project.ext?.schedule || {}) }, { list, rec } = assemble(project, d, saved, opts);
  const o = { climate: project.site.climate || '중부2', fiveDay: !!saved.fiveDay, avoidWinter: !!saved.avoidWinter };
  const today = dn(opts.today || new Date()), begin = parseDay(opts.startDate || project.meta.startDate) ?? today;
  const tracking = Object.values(rec).some(r => r.start || r.end), by = new Map(), succ = new Map();
  for (const t of list) {
    const r = rec[t.id] || {}, aS = parseDay(r.start), aE = parseDay(r.end), T = { ...t, days: Math.max(1, +r.days || t.days) + Math.max(0, +r.delay || 0) };
    const ready = Math.max(begin, ...t.deps.map(x => by.get(x).e + 1));
    let s, e, status = 'todo';
    if (aE != null) { e = aE; s = Math.min(aS ?? Math.min(firstDay(ready, T, o), e), e); status = 'done'; }
    else if (aS != null) { s = aS; e = Math.max(finishDay(s, T, o), today); status = finishDay(s, T, o) < today ? 'late' : 'doing'; }
    else { s = firstDay(tracking ? Math.max(ready, today) : ready, T, o); e = finishDay(s, T, o); if (e < today) status = 'late'; }
    const calm = status === 'done' || T.cal === 'cure' && !T.cure ? e : T.cal === 'cure' ? s + T.days - 1 : finishDay(s, T, { ...o, noWeather: true, avoidWinter: false });
    by.set(t.id, { ...T, s, e, ready, status, record: r, weatherDays: Math.max(0, e - calm), wet: T.rain && days(s, e, n => inRain(n, o.climate)), icy: (T.cold || T.cure === 1) && days(s, e, inWinter) });
    t.deps.forEach(x => (succ.get(x) || succ.set(x, []).get(x)).push(t.id));
  }
  // 주공정: 마지막 작업에서 "나를 기다리게 한 작업"을 거꾸로 따라간다(달력이 여러 개일 때 쓰는 최장경로 방식)
  const goal = by.get('z_move') || [...by.values()].reduce((a, b) => b.e > a.e ? b : a), crit = new Set(), st = [goal.id];
  while (st.length) { const id = st.pop(); if (crit.has(id)) continue; crit.add(id); const t = by.get(id), p = t.deps.map(x => by.get(x)), m = Math.max(...p.map(x => x.e)); if (t.ready > begin || p.length) p.filter(x => x.e === m).forEach(x => st.push(x.id)); }
  // 여유: 입주일을 안 미루고 늦춰도 되는 날수(달력일)
  const late = new Map();
  for (const t of [...by.values()].reverse()) { const ss = succ.get(t.id) || []; const lf = ss.length ? Math.min(...ss.map(x => late.get(x) - 1)) : Math.max(goal.e, t.e); let ls = t.s; while (ls < lf && finishDay(firstDay(ls + 1, t, o), t, o) <= lf) ls++; late.set(t.id, ls); t.float = crit.has(t.id) ? 0 : t.s > goal.e ? null : Math.max(0, ls - t.s); }
  return { by, crit };
}
const days = (a, b, f) => { let c = 0; for (let n = a; n <= b; n++) if (f(n)) c++; return c; };

/**
 * computeSchedule(project, d, opts?) → 작업 배열. start/end는 그날을 포함한다(end=마지막 일하는 날).
 * project.ext.schedule 기록을 자동으로 읽는다. opts: {today, startDate, saved, ignoreRecords, permitType}
 * 추가 칸: status(todo|doing|done|late), float(여유 달력일, 입주 뒤 일은 null), planStart/planEnd(기록 없는 처음 계획), slip(처음보다 늦은 날), check[], basis, custom, weatherNote, weatherDays
 */
export function computeSchedule(project, d, opts = {}) {
  if (!d?.floors?.some(f => f.rooms.length)) return [];
  const { by, crit } = run(project, d, opts), base = opts.ignoreRecords ? by : run(project, d, { ...opts, ignoreRecords: true }).by, ord = new Map(STAGES.map((s, i) => [s.id, i]));
  return [...by.values()].map(t => {
    const p = base.get(t.id) || t, notes = [];
    if (t.wet && t.status !== 'done') notes.push('장마에 걸림'); if (t.icy && t.status !== 'done') notes.push('겨울 추위에 걸림');
    if (t.weatherDays && t.status !== 'done') notes.push(`날씨로 ${t.weatherDays}일 늘림`);
    return { id: t.id, stage: t.stage, name: t.name, days: t.days, planDays: t.planDays, cal: t.cal, start: toDate(t.s), end: toDate(t.e), deps: t.deps, who: t.who,
      weather: [t.rain && '비', (t.cold || t.cure === 1) && '추위'].filter(Boolean).join('·'), weatherNote: notes.join('. '), weatherDays: t.weatherDays, wet: !!t.wet, icy: !!t.icy,
      hold: !!t.hold, critical: crit.has(t.id), float: t.float, tip: t.tip, check: t.check || [], basis: t.basis || '', status: t.status, record: t.record, custom: !!t.custom, concrete: !!t.concrete,
      planStart: toDate(p.s), planEnd: toDate(p.e), slip: t.e - p.e };
  }).sort((a, b) => ord.get(a.stage) - ord.get(b.stage) || a.start - b.start || a.end - b.end);
}

/** 요약: 시작, 착공, 입주, 총 달력일, 처음 계획보다 늦은 날, 진행률 */
export function summarize(tasks) {
  if (!tasks.length) return null;
  const f = id => tasks.find(t => t.id === id), last = f('z_move') || tasks.reduce((a, b) => b.end > a.end ? b : a), first = tasks.reduce((a, b) => b.start < a.start ? b : a), total = tasks.reduce((s, t) => s + t.days, 0);
  return { start: first.start, groundbreak: (f('s_mark') || f('s_dig') || first).start, approval: f('z_apply')?.end || last.end, move: last.end, days: dn(last.end) - dn(first.start) + 1, buildDays: dn((f('z_apply') || last).end) - dn((f('s_mark') || first).start) + 1, slip: last.slip, progress: tasks.filter(t => t.status === 'done').reduce((s, t) => s + t.days, 0) / total, doneCount: tasks.filter(t => t.status === 'done').length };
}
/** 땅 파는 날을 want(YYYY-MM-DD) 근처로 맞추려면 준비를 언제 시작할지 → 'YYYY-MM-DD' */
export function startForGroundbreak(project, d, want, opts = {}) {
  const goal = parseDay(want); if (goal == null) return null; const iso = n => new Date(n * 864e5).toISOString().slice(0, 10), at = n => dn(summarize(computeSchedule(project, d, { ...opts, ignoreRecords: true, startDate: iso(n) })).groundbreak);
  let lo = goal - 500, hi = goal; while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (at(m) <= goal) lo = m; else hi = m - 1; } return iso(lo);
}

// 자재 → 처음 쓰는 작업. [이름 규칙, 자재 단계, 작업 후보…] 위에서부터 먼저 맞는 것. 없으면 단계의 첫 현장 작업
const USE = [
  [/측량/, 'site', 'p_survey'], [/임시 (전기|수도)/, 'site', 's_temp'], [/비계|추락|분진망/, 'site', 'fr_scaf'], [/규준틀/, 'site', 's_mark'], [/되메우기/, 'site', 'f_strip'], [/터파기|굴착|잔토/, 'site', 's_dig'], [/덮개/, 'site', 's_dig'], [/폐기물/, 'site', 'fr_scaf'],
  [/잡석|쇄석|버림/, 'foundation', 's_base'], [/옆면/, 'foundation', 'f_strip'], [/방습|바닥 단열/, 'foundation', 'f_insul'], [/철근|거푸집|스페이서|결속/, 'foundation', 'f_rebar'], [/레미콘|콘크리트|펌프카|양생/, 'foundation', 'f_pour'],
  [/앵커볼트|홀다운/, 'frame', 'f_rebar'], [/안벽|내벽 시멘트|칸막이 블록|문 위 인방/, 'frame', 'fr_block', 'fr_brick1'], [/벽돌|조적|인방/, 'frame', 'fr_brick1', 'fr_block'], [/레미콘|콘크리트|펌프카|양생/, 'frame', 'fr_pour1'], [/철근|거푸집|동바리|스페이서|결속|전선관|플랫타이|지수재/, 'frame', 'fr_form1'], [/2층|장선/, 'frame', 'fr_floor2', 'fr_sill'],
  [/물받이|선홈통|빗물관/, 'roof', 'rf_gutter'], [/마감재|용마루 마감|후레싱|통기/, 'roof', 'rf_cover', 'rf_mem'], [/OSB|시트|H클립|보강 방수/, 'roof', 'rf_sheath', 'rf_mem', 'rf_base'], [/방수/, 'roof', 'rf_mem', 'rf_base'],
  [/도어록/, 'window', 'x_door'], [/한전|계량기함/, 'mep', 'v_elec'], [/가스|보일러/, 'mep', 'x_boiler'], [/경보기|감지기|환풍기|분전반|차단기|조명|스위치/, 'mep', 'x_light'], [/온수분배기|온도조절기|난방|엑셀/, 'mep', 'n_heat'], [/통신|LAN/, 'mep', 'm_net'], [/전선|박스|콘센트|접지/, 'mep', 'm_elec'], [/엘보|급수|급탕|오수|배수|PVC|통기관|트랩|보온재/, 'mep', 'm_plumb'], [/변기|세면|수전|위생/, 'mep', 'x_bath'],
  [/기초판 밑/, 'insul', 'f_insul'], [/바닥|측면 완충/, 'insul', 'n_heat'], [/투습|기밀테이프/, 'insul', 'i_wrap', 'i_seal'], [/바깥|외단열|앙카/, 'insul', 'i_ext'], [/방습지/, 'insul', 'i_vapor', 'i_seal'], [/글라스울|그라스울|지붕/, 'insul', 'i_cav', 'rf_base'],
  [/도장|코킹|실리콘/, 'exterior', 'e_seal'], [/쫄대|방충/, 'exterior', 'e_batten', 'e_clad'], [/./, 'exterior', 'e_clad'],
  [/석고|바탕 각재|조인트|목공용/, 'interior', 'n_gyp'], [/물매 몰탈|타일|줄눈/, 'interior', 'x_tile'], [/벽지|도배|초배|페인트/, 'interior', 'x_paper'], [/마루|장판|걸레받이/, 'interior', 'x_floor'], [/방수/, 'interior', 'n_wp'], [/기포|난방|엑셀|XL/, 'interior', 'n_heat'], [/방통|모르타르|몰탈/, 'interior', 'n_mortar'], [/계단|난간/, 'interior', 'n_stair'], [/문틀|몰딩/, 'interior', 'n_wood'], [/실내문|문짝|여닫이|미닫이|중문|도어|손잡이|경첩/, 'interior', 'x_door'],
  [/타일|줄눈/, 'finish', 'x_tile'], [/벽지|도배|초배|페인트/, 'finish', 'x_paper'], [/마루|장판|걸레받이/, 'finish', 'x_floor'], [/싱크|주방|후드|상판|레인지|쿡탑/, 'finish', 'x_kit'], [/변기|세면|수전|위생|욕실|샤워|욕조|거울|수건/, 'finish', 'x_bath'], [/조명|등$|등기구|스위치|콘센트|다운라이트/, 'finish', 'x_light'], [/보일러/, 'finish', 'x_boiler'], [/신발장|붙박이|시스템장|실내문|문짝|여닫이|미닫이|중문|도어|손잡이|경첩|블라인드|커튼(?!박스)/, 'finish', 'x_door'], [/몰딩|문틀|커튼박스/, 'finish', 'n_wood'],
  [/청소/, 'finish', 'x_clean'], [/실리콘/, 'finish', 'x_kit'],
  [/상수도/, 'civil', 'v_water'], [/지하수|관정/, 'civil', 'v_well'], [/정화조|오수/, 'civil', 'v_sewer'], [/빗물|트렌치|우수|배수관|맨홀/, 'civil', 'v_drain'], [/주차|포장|보도블록|진입/, 'civil', 'v_pave'], [/담장|울타리|대문|우편함|번지|잔디|조경|외부등|나무/, 'civil', 'v_fence']
];
/** 자재 주문 역산. boq의 lead(도착 일수)만큼 거꾸로 + 여유 buffer일 → [{key, taskId, taskName, need, order, lead, names, where, items}] 주문일순 */
export function orderPlan(tasks, boq, buffer = 3) {
  const by = new Map(tasks.map(t => [t.id, t])), groups = new Map(), used = (stage, name) => { for (const [re, st, ...ids] of USE) if (st === stage && re.test(name)) { const id = ids.find(i => by.has(i)); if (id) return by.get(id); } return null; };
  for (const it of boq || []) { if (!(it.qty > 0 || it.orderQty > 0)) continue;
    const t = used(it.stage, it.name) || tasks.filter(t => t.stage === it.stage && t.cal === 'work' && !t.hold).reduce((a, b) => !a || b.start < a.start ? b : a, null);
    if (!t) continue; const lead = Math.max(0, Math.round(+it.lead || 0)), key = `${t.id}:${it.where || ''}`; // 같은 작업·같은 구매처는 한 번에 주문. 제일 오래 걸리는 것에 맞춘다
    const g = groups.get(key) || groups.set(key, { key, taskId: t.id, taskName: t.name, stage: t.stage, need: t.start, order: null, lead: 0, where: it.where || '', started: t.status === 'done' || t.status === 'doing', items: [] }).get(key); g.items.push(it); g.lead = Math.max(g.lead, lead);
  }
  const begin = Math.min(...tasks.map(t => dn(t.planStart))), make = { w_install: by.get('w_order'), x_kit: by.get('x_kitmake') }; // 공장 제작 작업이 따로 있으면 그 시작일이 주문일
  const when = g => { const n = dn(g.need) - g.lead - buffer, m = g.lead >= 14 && make[g.taskId]; return toDate(Math.max(begin, m ? Math.min(n, dn(m.start)) : n)); };
  return [...groups.values()].map(g => ({ ...g, order: when(g), names: g.items.map(i => i.name) })).sort((a, b) => a.order - b.order);
}

/** 눈에 띄는 위험만 */
export function alerts(tasks) {
  const live = tasks.filter(t => t.status !== 'done'), out = [], names = a => a.slice(0, 2).map(t => t.name).join(', ') + (a.length > 2 ? ` 외 ${a.length - 2}개` : '');
  const ice = live.filter(t => t.concrete && t.icy), rain = live.filter(t => t.wet && ['s_dig','f_pour','rf_truss','rf_sheath','rf_base','rf_mem'].includes(t.id)), late = live.filter(t => t.status === 'late');
  if (late.length) out.push({ kind: 'fail', text: `끝났어야 할 일 ${late.length}개. 했으면 완료로 적고, 아니면 날짜를 고쳐: ${names(late)}` });
  if (ice.length) out.push({ kind: 'warn', text: `겨울 콘크리트: ${names(ice)}. 굳기 전에 얼면 다시 부어야 해. 봄으로 미루거나 보온 비용을 잡아`, fix: 'winter' });
  if (rain.length) out.push({ kind: 'warn', text: `장마와 겹침: ${names(rain)}. 덮개를 미리 사고 배수로부터 파` });
  return out;
}

const icsEsc = s => String(s ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const fold = line => { const enc = new TextEncoder(); let out = '', cur = 0; for (const ch of line) { const b = enc.encode(ch).length; if (cur + b > 73) { out += '\r\n '; cur = 1; } out += ch; cur += b; } return out; };
/** 달력 파일(.ics). 종일 일정, 주문 마감은 하루 전 알림 */
export function toICS(tasks, orders = [], name = '우리 집', now = new Date()) {
  const f = d => `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`, stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''), next = d => toDate(dn(d) + 1);
  const ev = (uid, a, b, sum, desc, alarm) => ['BEGIN:VEVENT', `UID:${uid}@jipjitgi`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${f(a)}`, `DTEND;VALUE=DATE:${f(next(b))}`, `SUMMARY:${icsEsc(sum)}`, `DESCRIPTION:${icsEsc(desc)}`, 'TRANSP:TRANSPARENT', ...(alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(sum)}`, 'TRIGGER:-PT15H', 'END:VALARM'] : []), 'END:VEVENT'];
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//jipjitgi//schedule//KO', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsEsc(name + ' 공정')}`,
    ...tasks.flatMap(t => ev(t.id, t.start, t.end, (t.hold ? '[검측] ' : '') + t.name, [`담당: ${t.who}`, t.tip, ...t.check.map(c => '- ' + c)].filter(Boolean).join('\n'), t.hold)),
    ...orders.flatMap((o, i) => ev(`order-${o.taskId}-${i}`, o.order, o.order, `[주문] ${o.names[0]}${o.names.length > 1 ? ` 외 ${o.names.length - 1}개` : ''}`, `${o.names.join(', ')}\n도착까지 ${o.lead}일. ${o.taskName}에 필요`, true)), 'END:VCALENDAR'];
  return L.map(fold).join('\r\n') + '\r\n';
}
