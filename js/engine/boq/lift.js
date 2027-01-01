// 엘리베이터와 높은 집에 더 드는 품목. m=measure() 결과, add=품목 등록 함수(boq.js). 단가는 전부 추정 대표값.
import { num } from '../boq.js';
import { LIFT, liftOf } from '../lift.js';
/** 층수에 따른 장비: 크레인·펌프카 급과 하루(회) 값, 비계를 세워 두는 달 */
export const rigOf = n => ({ crane: n > 3 ? ['25톤', 900000] : n > 2 ? ['11톤', 680000] : ['5톤', 550000], pump: n > 3 ? ['37~43m급', 780000] : ['32m급', 600000], scaf: 3 + Math.max(0, n - 2), high: Math.max(0, n - 2) });

export function liftItems(m, add) {
  const k = m.n - 2; if (k > 0) add('str-high', 'frame', '구조 보강', '높은 집 구조 보강', m.rc ? '아래층 벽·보 철근과 이음 추가' : m.brick ? '보강 기둥·테두리보 추가' : '홀다운·전단벽 합판·겹기둥 추가', '㎡', m.gross, { price: 5000 + 10000 * k, labor: 5000 + 6000 * k, where: '구조기술사 도면대로', lead: 7, tip: '층이 늘면 아래층이 받는 무게와 미는 힘이 같이 커져. 구조계산이 나오면 이 줄을 진짜 물량으로 바꿔.', f: `${m.n}층, 연면적 ${num(m.gross)}㎡ 기준 추정` });
  const s = liftOf(m.d); if (!s) return; const n = s.stops.length, H = (s.z1 - s.pit) / 1000, w = s.I.w / 1000, h = s.I.h / 1000, p = 2 * (w + h), pit = LIFT.pit / 1000, G = '엘리베이터', t = .2;
  const conc = (w + 2 * t) * (h + 2 * t) * .3 + (p + 4 * t) * t * pit, dig = (w + 1.4) * (h + 1.4) * (pit + .3), where = '승강기 업체';
  add('lift-dig', 'site', G, '피트 터파기', '승강로 밑을 더 깊이', '㎥', dig, { price: 12000, labor: 18000, where: '중기업체', lead: 4, tip: '기초 팔 때 같이 파야 싸. 물이 고이면 집수정을 물어봐.', f: `(${num(w, 2)}+1.4)m×(${num(h, 2)}+1.4)m×깊이 ${num(pit + .3)}m` });
  add('lift-pit', 'foundation', G, '피트 콘크리트', '바닥 30cm·벽 20cm, 철근·거푸집 포함', '㎥', conc, { waste: 5, price: 230000, labor: 420000, where: '레미콘사', lead: 5, tip: '승강기 업체 도면의 깊이와 앵커 자리를 받고 부어.', f: `바닥판+벽 ${num(p + 4 * t)}m×0.2m×${num(pit)}m` });
  add('lift-pitwp', 'foundation', G, '피트 방수', '안쪽 바닥·벽 도막 2회', '㎡', w * h + p * pit, { waste: 10, price: 14000, labor: 26000, where: '방수업체', lead: 2, tip: '물을 채워 하루 두고 새는지 봐.', f: `바닥 ${num(w * h)}㎡+벽 ${num(p * pit)}㎡` });
  if (m.rc) add('lift-shaft', 'frame', G, '승강로 거푸집·매입 철물', '레일 앵커 판, 안쪽 수직 맞춤', '㎡', p * H, { price: 9000, labor: 22000, where, lead: 14, tip: '콘크리트 벽 자체는 골조 물량에 들어 있어. 안쪽 면이 수직이어야 해.', f: `안둘레 ${num(p)}m×높이 ${num(H)}m` });
  else add('lift-shaft', 'frame', G, '승강로 철골 틀', '각관 기둥 4개+띠장, 방청', 'kg', H * 85, { waste: 5, price: 2100, labor: 2900, where: '철골업체', lead: 21, tip: '카 레일은 나무 벽에 못 달아. 틀이 기초에서 지붕까지 따로 서야 해.', f: `높이 ${num(H)}m×85kg/m 추정` });
  if (s.out) add('lift-tower', 'roof', G, '지붕 위 승강로 벽·방수', '벽체+외장+둘레 후레싱', '㎡', (p + 8 * t) * s.out / 1000 + (w + 2 * t) * (h + 2 * t), { waste: 5, price: 85000, labor: 95000, where: '지붕업체', lead: 7, tip: '지붕과 만나는 둘레가 제일 잘 새. 물 흐르는 위쪽에 물길을 내.', f: `지붕 위로 ${num(s.out / 1000, 2)}m 나온 벽과 뚜껑` });
  add('lift-power', 'mep', G, '엘리베이터 전용 전기', `${LIFT.breaker}A 차단기, 분전반에서 제어반까지`, 'm', H + 12, { waste: 5, price: 6500, labor: 9000, where: '전기공사업체', lead: 3, tip: `제품마다 단상 220V와 3상 380V가 달라. 약 ${LIFT.kw}kW라 계약전력도 같이 봐.`, f: `승강로 ${num(H)}m+수평 12m` });
  if (m.cx) add('lift-machine', 'interior', G, `엘리베이터 ${n}개 층`, '여러 집이 함께 쓰는 승객용 6인승, 카·레일·승강장 문 포함', '대', 1, { price: 32000000 + 3000000 * n, labor: 4500000 + 900000 * n, where, lead: 75, tip: '공용은 주택용 소형보다 커. 지금 그린 승강로에 들어가는지 업체 도면으로 확인 필요.', f: `승객용 소형 ${n}개 층 추정. 업체 3곳 견적으로 바꿔` });
  else add('lift-machine', 'interior', G, `엘리베이터 ${n}개 층`, `주택용 ${LIFT.people}인승 ${LIFT.kg}kg, 카·레일·승강장 문 포함`, '대', 1, { price: 24000000 + 2400000 * n, labor: 2000000 + 600000 * n, where, lead: 60, tip: '3곳 견적을 받아. 설치신고, 설치검사, 첫해 점검이 값에 들었는지 물어봐.', f: `공개된 2~3층 주택용 값 약 3,500만원에 맞춘 추정. ${n}개 층` });
  add('lift-trim', 'interior', G, '승강장 문 둘레 마감', '문틀 둘레 메움, 석고·금속 몰딩', '곳', s.stops.reduce((a, v) => a + Math.max(1, v.doors.length), 0), { price: 160000, labor: 140000, where: '금속업체', lead: 7, f: `${n}개 층` });
}
