// 시공 안내(후반 8단계) 공용 도우미. 스키마는 ../manual-b.js 머리말 참고.
export const ASOF = '2026-12-30';
/** 도구: 이름, 쓰임, '구매'|'대여'|'업체' */
export const tool = (name, use, rentOrBuy) => ({ name, use, rentOrBuy });
/** 작업 한 단계. svg=manual-svg-b.js 키, system=해당 골조만(배열). 없으면 모든 골조 공통 */
export const step = (title, how, spec, { tip = '', mistake = '', stop = '', svg = null, system = null } = {}) => ({ title, how, spec, tip, mistake, stop, svg, system });
/** 검측 한 줄. critical=true 는 통과 못 하면 다음 공정 금지 */
export const chk = (q, how, pass, critical = false, system = null) => ({ q, how, pass, critical, system });
export const faq = (q, a) => ({ q, a });
/** 근거. verified=true 는 2026-12-30 공식 기관 자료(검색에 뜬 본문 발췌)로 내용 확인, false 는 실무 대표값이거나 2차 자료 */
export const src = (name, url, note, verified = true) => ({ name, what: name, basis: verified ? '공식 기관 자료' : '대표값 또는 2차 자료', url, note, verified, asOf: ASOF });
/** 자재: {BOQ id: 이름} → [{id, name}] */
export const mats = o => Object.entries(o).map(([id, name]) => ({ id, name }));
export const LIGHT = ['목구조', '경량철골'], HEAVY = ['철근콘크리트', '조적'];
export const FIELD = src('실무 대표값', '', '법정 수치가 아니다. 제품 설명서와 구조도, 감리 지시가 다르면 그쪽이 우선', false);
export const KOSHA = src('산업안전보건기준에 관한 규칙(비계·사다리)', 'https://www.law.go.kr/법령/산업안전보건기준에관한규칙', '작업발판 폭 40cm 이상, 발판 틈 3cm 이하, 상부 난간대 90cm 이상, 이동식 사다리 작업 높이 3.5m 이하. 제13조·제42조·제56조 원문 대조(시행 2026.3.2)', true);
