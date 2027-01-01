// 건축사 검토 패키지 문서. 순수 함수. 본문은 남에게 보내는 글이라 공식 문체.
import { SYSTEMS, systemLayers, ROOM_TYPES, PYEONG } from '../core/model.js';
import { fmt } from '../core/ui.js';
import { T, toHTML, toText } from '../docs/render.js';
import { BASE_QUESTIONS, kindQuestions } from '../data/team.js';
import { isComplex, useOf } from '../data/uses.js';
import { legalUse, unitText, parkingFor } from '../engine/uses-rules.js';

export const packInit = () => ({ person: false, limit: null, movein: '', family: '', must: '', give: '', more: '', have: {}, off: {}, sheets: true });
export const HAVE = [['survey', '경계복원측량 결과도'], ['soil', '지반조사 보고서'], ['landuse', '토지이용계획확인서'], ['register', '토지 등기사항증명서'], ['photo', '대지와 진입로 사진'], ['neighbor', '이웃 건물 위치를 표시한 메모']];
const n = (v, d = 1) => Number(v || 0).toLocaleString('ko-KR', { maximumFractionDigits: d }), LAB = { ok: '적합', warn: '검토 요청', fail: '부적합', info: '확인 사항' };
const area = a => `${n(a, 2)}㎡ (${n(a / PYEONG)}평)`, man = w => fmt.man(w), line = s => String(s ?? '').replace(/\s*\n\s*/g, ' / ').trim();

/** 자동으로 뽑은 질문 + 늘 묻는 질문. [{key, text, from}] — from: '위반'|'검토'|'기본'|'직접' */
export function questions(x) {
  const all = [...x.rules, ...x.structure, ...x.energy], out = [], seen = new Set();
  const add = (key, text, from) => { if (!seen.has(key)) { seen.add(key); out.push({ key, text, from }); } };
  for (const r of all.filter(r => r.status === 'fail')) add(r.id, `「${r.title}」 항목이 기준을 벗어난 것으로 계산되었습니다(계획 ${r.value}, 기준 ${r.limit}). 해결 방법을 제안해 주십시오.`, '위반');
  for (const r of all.filter(r => r.status === 'warn')) add(r.id, `「${r.title}」 항목의 검토를 부탁드립니다(계획 ${r.value}, 기준 ${r.limit}).`, '검토');
  BASE_QUESTIONS.forEach(([k, t]) => add('q-' + k, t, '기본'));
  kindQuestions(x.project, x.d, x.path).forEach(([k, t]) => add('q-' + k, t, '기본'));
  String(x.pack.more || '').split('\n').map(s => s.trim()).filter(Boolean).forEach((t, i) => add('m-' + i, t, '직접'));
  return out;
}
/** 문서 제목에 쓸 건물 이름 */
const kindOf = x => isComplex(x.project) ? useOf(x.project).name.replace(/\(.*\)$/, '') : '단독주택';
export const activeQuestions = x => questions(x).filter(q => !x.pack.off?.[q.key]);

/** 여기까지 해 온 것. [{ok, name, value}] */
export function progress(x) {
  const p = x.project, rooms = x.d.floors.reduce((s, f) => s + f.rooms.length, 0), all = [...x.rules, ...x.structure, ...x.energy], fail = all.filter(r => r.status === 'fail').length, real = !p.meta.sample;
  return [
    { ok: real, name: '내 땅과 내 평면 입력', value: real ? `대지 ${n(x.d.areas.site)}㎡, ${x.d.areas.floors}층 방 ${rooms}개` : '아직 예시 집' },
    { ok: fail === 0 && all.length > 0, name: '법규·구조·단열 예비 판정', value: `${all.length}항목 중 부적합 ${fail}개` },
    { ok: x.sheets.length > 0, name: '도면 초안', value: x.sheets.length ? `${x.sheets.length}장` : '없음' },
    { ok: x.boq.length > 0, name: '자재 물량표', value: `${x.boq.length}품목` },
    { ok: x.pack.limit > 0, name: '예산 상한', value: x.pack.limit > 0 ? man(x.pack.limit) : '안 정함' },
    { ok: !!(x.pack.family || x.pack.must), name: '가족과 원하는 것', value: x.pack.family || x.pack.must ? '적음' : '안 적음' },
    { ok: !!x.pack.have?.survey, name: '경계측량 결과', value: x.pack.have?.survey ? '있음' : '아직' },
    { ok: !!x.pack.have?.landuse, name: '토지이용계획확인서', value: x.pack.have?.landuse ? '있음' : '아직' }
  ];
}

export function packageBlocks(x) {
  const { project: p, d, pack } = x, s = p.site, H = p.house, A = d.areas, F = H.finishes, sys = SYSTEMS[H.system], roof = H.roof, qs = activeQuestions(x), b = [];
  const all = [...x.rules, ...x.structure, ...x.energy], cnt = k => all.filter(r => r.status === k).length, road = d.edges.filter(e => e.road);
  b.push(T.title(`${kindOf(x)} 설계 검토 요청서`, `${p.meta.name} · 작성일 ${x.date}`));
  b.push(T.p('건축주가 직접 정리한 사전 검토 자료입니다. 첨부 도면과 계산은 허가용 설계도서가 아니며, 건축사의 검토와 설계를 요청드리기 위한 초안입니다.'));
  if (p.meta.sample) b.push(T.p('주의: 이 자료는 아직 예시 주택의 값으로 작성되었습니다.'));
  b.push(T.h('1. 요청 개요'), T.kv([
    ...(pack.person ? [['건축주', p.meta.owner || '별도 전달'], ['대지 위치', p.meta.address || '별도 전달']] : [['건축주·대지 위치', '별도 전달']]),
    ['요청 업무', '설계도서 작성, 인허가 대행, 구조 확인 협의, 착공신고·사용승인 대행, 단계별 현장 점검'], ['공사 방식', x.path.selfBuild.ok && x.mode === '직영' ? '건축주 직접 시공 예정' : '시공사 도급 예정'],
    ['공사비 상한', pack.limit > 0 ? `${man(pack.limit)} (토지비 제외)` : '협의'], ['입주 희망', line(pack.movein) || '협의'], ['가족과 생활', line(pack.family) || '협의'], ['꼭 필요한 조건', line(pack.must) || '협의'], ['조정 가능한 조건', line(pack.give) || '협의']
  ]));
  b.push(T.h('2. 건축 개요'), T.kv([
    ...(isComplex(p) ? [['주용도', legalUse(p, d)], ['세대·가구·호실', unitText(p, d)], ['필요 주차대수', `${parkingFor(p, d).cars}대(법령 기준 계산값, 조례 확인 요청)`], ['공사감리', x.path.designated ? '허가권자 지정 대상으로 예상' : '건축주 선정 대상으로 예상']] : []),
    ['용도지역 / 지목', `${s.zone} / ${s.landCategory}`], ['대지면적', area(A.site)], ['접한 도로', road.length ? road.map(e => `${{ N: '북', S: '남', E: '동', W: '서' }[e.face]}측 폭 ${n(e.road.width / 1000)}m, 접한 길이 ${n(e.len / 1000)}m`).join(' / ') : '없음'],
    ['건축면적 / 건폐율', `${area(A.building)} / ${n(A.bcr)}%`], ['연면적 / 용적률', `${area(A.gross)} / ${n(A.far)}%`], ['층수 / 최고높이', `지상 ${A.floors}층 / ${n(A.height / 1000, 2)}m`], ['예상 인허가', `${x.path.type}${x.path.also.length ? `, ${x.path.also.join(', ')} 협의 예상` : ''}`],
    ['구조', sys.label], ['지붕', `${roof.type}${roof.type === '평지붕' ? '' : `, 물매 ${n(roof.pitch * 10)}/10, 처마 ${n(roof.overhang)}mm`}, ${F.roof}`], ['기초', `${H.foundation.type}, 두께 ${n(H.foundation.thick)}mm, 깊이 ${n(H.foundation.depth)}mm`],
    ['외장 / 난방', `${F.ext} / ${F.heating}`], ['급수 / 오수', `${s.water} / ${s.sewer}`], ['대지 경사', `약 ${n(s.slopePct)}%`]
  ]));
  b.push(T.h('3. 층별 면적표'), T.table(['층', '실', '가로(mm)', '세로(mm)', '면적(㎡)'], [
    ...d.floors.flatMap(f => [...f.rooms.map(r => [f.name, r.name + (ROOM_TYPES[r.type]?.noArea ? '(면적 제외)' : ''), n(r.w, 0), n(r.h, 0), n(r.area, 2)]), [f.name, '소계', '', '', n(f.area, 2)]]), ['', '연면적 합계', '', '', n(A.gross, 2)]], [2, 3, 4]), T.small('실 면적은 벽 중심선 기준입니다.'));
  const wins = d.floors.flatMap(f => f.walls.filter(w => w.ext).flatMap(w => w.openings.map(o => [f.name, `${{ N: '북', S: '남', E: '동', W: '서' }[w.face]}측`, o.style, `${o.w}×${o.h}`])));
  if (wins.length) { const m = new Map(); wins.forEach(w => m.set(w.join('|'), (m.get(w.join('|')) || 0) + 1)); b.push(T.h('4. 외부 창호'), T.table(['층', '방향', '종류', '크기(mm)', '수량'], [...m].map(([k, c]) => [...k.split('|'), String(c)]), [4])); }
  b.push(T.h('5. 외벽 구성(바깥에서 안쪽)'), T.table(['재료', '두께(mm)', '열전도율(W/mK)'], systemLayers(H.system, s.climate).map(([a, t, k]) => [a, String(t), k ? String(k) : '-']), [1, 2]));
  b.push(T.h('6. 예비 판정 결과'), T.p(`총 ${all.length}개 항목: 적합 ${cnt('ok')}, 검토 요청 ${cnt('warn')}, 부적합 ${cnt('fail')}, 확인 사항 ${cnt('info')}. 앱의 자동 계산이므로 법령과 조례 원문 대조가 필요합니다.`));
  const order = { fail: 0, warn: 1, info: 2, ok: 3 }, block = (title, rows) => rows.length && b.push(T.p(title), T.table(['항목', '판정', '계획', '기준', '근거'], [...rows].sort((a, c) => order[a.status] - order[c.status]).map(r => [r.title, LAB[r.status], r.value, r.limit, r.law || '-'])));
  block('가. 건축 법규', x.rules); block('나. 구조 예비 검토(구조계산서 아님)', x.structure); block('다. 단열·환기 예비 검토', x.energy);
  b.push(T.h('7. 예상 사업비'), T.kv([['공사비(직접비)', man(x.cost.direct)], ['설계·조사·보험 등', man(x.cost.indirect)], ['세금과 부가세', man(x.cost.taxes)], ['예비비', man(x.cost.contingency)], ['합계(토지비 제외)', man(x.cost.total)], ...(pack.limit > 0 ? [['상한 대비', x.cost.total > pack.limit ? `${man(x.cost.total - pack.limit)} 초과. 면적 또는 사양 조정 제안 요청` : `${man(pack.limit - x.cost.total)} 여유`] ] : [])]), T.small('2026년 추정 단가 기준이며 견적으로 확정되지 않은 금액입니다.'));
  b.push(T.h('8. 문의 사항'), T.ol(qs.map(q => q.text)));
  b.push(T.h('9. 보유 자료'), T.check(HAVE.map(([k, l]) => [!!pack.have?.[k], l])));
  if (x.sheets.length) b.push(T.h(`10. 첨부 도면 초안(${x.sheets.length}장)`), T.table(['번호', '도면명', '축척'], x.sheets.map(t => [t.no, t.title, t.scale || '-'])));
  b.push(T.p('답변에는 업무 범위, 포함되지 않는 업무, 설계비(부가세 포함 여부), 예상 기간을 함께 적어 주시기 바랍니다.'));
  return b;
}
export const packageText = x => toText(packageBlocks(x));
const make = (x, o) => toHTML(`${kindOf(x)} 설계 검토 요청서`, packageBlocks(x), o).replace('</style>', 'tr{break-inside:avoid}.tb td:nth-child(2){white-space:nowrap}</style>');
export const packageWord = x => make(x, { word: true });
/** 도면은 서로 id가 부딪치지 않게 한 장씩 그림(data URI)으로 넣는다 */
export function packageHTML(x) {
  const html = make(x); if (!x.pack.sheets || !x.sheets.length) return html;
  const alt = s => String(s).replace(/[<>&"]/g, ' ');
  const imgs = x.sheets.map(s => `<figure><img alt="${alt(s.no + ' ' + s.title)}" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(s.svg)}"></figure>`).join('\n');
  return html.replace('</style>', '@page dwg{size:A3 landscape;margin:0}body{max-width:none}main{max-width:174mm;margin:0 auto}figure{page:dwg;break-before:page;margin:20px auto;width:min(420mm,96vw)}figure img{width:100%;display:block;background:#fff;outline:1px solid #ccc}@media print{figure{width:420mm;height:296.5mm;margin:0;overflow:hidden}}</style>').replace('<body>', '<body><main>').replace('</body>', '</main>' + imgs + '\n</body>');
}
export function areaRows(d) {
  return [['층', '실', '종류', '가로(mm)', '세로(mm)', '면적(㎡)'], ...d.floors.flatMap(f => f.rooms.map(r => [f.name, r.name, ROOM_TYPES[r.type]?.label || '', r.w, r.h, r.area.toFixed(2)])), ['', '연면적', '', '', '', d.areas.gross.toFixed(2)], ['', '건축면적', '', '', '', d.areas.building.toFixed(2)], ['', '대지면적', '', '', '', d.areas.site.toFixed(2)]];
}
/** 첫 연락 문자. 개인정보는 넣지 않는다 */
export function firstMessage(x) {
  const A = x.d.areas, qs = activeQuestions(x).length;
  return `안녕하세요. 단독주택 신축 설계를 문의드립니다.\n\n대지 ${n(A.site)}㎡(${x.project.site.zone}), 연면적 약 ${n(A.gross)}㎡, ${A.floors}층, ${SYSTEMS[x.project.house.system].label}로 계획하고 있습니다.\n평면·입면·단면 초안${x.sheets.length ? ` ${x.sheets.length}장` : ''}, 면적표, 법규 예비 판정, 자재 물량표를 정리해 두었습니다. 확인을 부탁드릴 질문은 ${qs}개입니다.\n\n검토 요청서를 보내드리면 설계비와 업무 범위, 예상 기간을 알려 주실 수 있을까요? 이 초안을 활용하면 줄일 수 있는 업무가 있는지도 궁금합니다.\n\n감사합니다.`;
}
