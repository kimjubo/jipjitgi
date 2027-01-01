// 평면 견본. house 는 defaultProject().house 와 같은 형태라 그대로 갈아 끼우면 된다.
// 방 넓이는 벽 중심선 기준(건축법 바닥면적과 같은 방식). 검사: node test/templates.mjs
import { SMALL } from './templates/small.js';
import { FAMILY } from './templates/family.js';
import { TWO } from './templates/two.js';
import { TWO_SMALL } from './templates/two-small.js';
import { BUILDINGS } from './templates/building.js';

export const TEMPLATES = [...SMALL, ...FAMILY, ...TWO_SMALL, ...TWO, ...BUILDINGS];
/** 집 한 채짜리 견본만 */
export const HOMES = TEMPLATES.filter(t => (t.house.use || 'house') === 'house');

/** 견본의 rule 키가 기대는 근거. basis = 확인한 방법 */
export const TEMPLATE_RULES = {
  farmhut: { title: '농막', maxArea: 20, asOf: '2026-12-30', verified: false,
    text: '연면적 20㎡ 이하, 주거 목적이 아닐 것. 처마가 바깥벽 중심에서 1m 이상 나오면 건축면적도 20㎡ 이하. 가설건축물 축조신고와 농지대장 등재 필요. 데크·주차 자리는 장관 고시 면적 이하.',
    law: '농지법 시행규칙 제3조의2', url: 'https://www.law.go.kr/법령/농지법시행규칙', basis: '국가법령정보센터 원문(2026.12.17 시행, 농림축산식품부령 제806호)으로 확인. 데크·주차 고시와 시·군 조례는 신고 전에 볼 것.' },
  shelter: { title: '농촌체류형 쉼터', maxArea: 33, asOf: '2026-12-30', verified: false,
    text: '연면적 33㎡ 이하(같은 필지 농막과 합산). 농지는 쉼터와 부속시설을 합친 넓이의 두 배 이상. 소방차가 들어올 수 있는 도로에 닿을 것. 주택용 소방시설 설치. 존치기간은 3년 단위, 연장 횟수는 시·군 건축조례(3회 이상으로 정할 수 있어 보통 12년). 주차 13.5㎡, 데크는 닿은 가장 긴 외벽 길이×1.5m 이내로 농식품부 안내 자료에 나옴.',
    law: '농지법 시행규칙 제3조의4', url: 'https://www.mafra.go.kr/home/5595/subview.do', basis: '요건은 국가법령정보센터 원문(2026.12.17 시행)으로 확인. 데크·주차 수치는 안내 자료 값이고 고시 원문은 못 봄. 신고 전 현행 조문 재확인.' },
  barrierfree: { title: '무장애 치수', doorClear: 900, turn: 1400, asOf: '2026-12-30', verified: false,
    text: '문 통과폭 0.9m, 변기 앞 휠체어 회전 1.4×1.4m, 문턱 없음(부득이하면 2cm 이하). 공공건물 등에 적용되는 기준이고 개인 주택은 의무가 아니라 참고로 맞춘 값.',
    law: '장애인·노인·임산부 등의 편의증진 보장에 관한 법률 시행규칙 별표 1', url: 'https://www.law.go.kr/법령/장애인ㆍ노인ㆍ임산부등의편의증진보장에관한법률시행규칙', basis: '2023.12.11 개정본 검색 발췌로 확인. 이후 개정 여부는 확인 못함.' }
};
