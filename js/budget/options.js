// 돈 줄이는 선택지. 집 모델을 복사해 바꾸고 물량·예산을 처음부터 다시 계산한 차액을 준다.
import { derive } from '../core/model.js';
import { computeBOQ, applyPrices } from '../engine/boq.js';
import { computeCost } from '../engine/cost.js';
const clone = o => JSON.parse(JSON.stringify(o));
const total = p => { const d = derive(p); return { cost: computeCost(p, d, applyPrices(computeBOQ(p, d), p.ext?.materials?.prices)), d }; };

/** 방 배치를 유지한 채 가로로만 줄인다. 개구부는 자기 벽 위 비율대로 따라간다 */
function shrink(p, ratio) {
  const f = v => Math.round(v * ratio / 50) * 50;
  p.house.floors.forEach(fl => { fl.rooms.forEach(r => { const a = f(r.x), b = f(r.x + r.w); r.x = a; r.w = b - a; }); fl.openings.forEach(o => { o.x = o.dir === 'v' ? f(o.x) : Math.round(o.x * ratio); }); });
}
const finish = (k, v) => p => { p.house.finishes[k] = v; };
/** apply:true 는 버튼 한 번으로 내 집에 넣을 수 있는 것 */
export const OPTIONS = [
  { id: 'area10', group: '크기', name: '집 가로 10% 줄이기', apply: false, note: '제일 확실한 절약. 방이 좁아지니 배치 화면에서 직접 줄여', skip: () => false, change: p => shrink(p, .9) },
  { id: 'win20', group: '창', name: '큰 창 폭 20% 줄이기', apply: true, note: '폭 1.5m 넘는 창만. 여름 더위와 겨울 난방비도 줄어', skip: p => !p.house.floors.some(f => f.openings.some(o => o.kind === 'window' && o.w >= 1500)), change: p => p.house.floors.forEach(f => f.openings.forEach(o => { if (o.kind === 'window' && o.w >= 1500) o.w = Math.round(o.w * .8 / 100) * 100; })) },
  { id: 'oh', group: '지붕', name: '처마 300mm로 줄이기', apply: true, note: '지붕 면적이 줄어. 대신 벽이 비를 더 맞고 여름 햇빛이 더 들어와', skip: p => p.house.roof.type === '평지붕' || p.house.roof.overhang <= 300, change: p => { p.house.roof.overhang = 300; } },
  ...['박공', '외쪽', '모임'].map(t => ({ id: 'roof-' + t, group: '지붕', name: t + '지붕으로', apply: true, note: { 박공: '삼각 지붕. 단순하고 물이 잘 빠져', 외쪽: '한쪽으로 기운 지붕. 높은 쪽 벽이 늘어', 모임: '네 면 지붕. 모서리마다 잘라내는 자재가 늘어' }[t], skip: p => p.house.roof.type === t, change: p => { p.house.roof.type = t; } })),
  ...['목구조', '철근콘크리트', '경량철골', '조적'].map(s => ({ id: 'sys-' + s, group: '구조', name: s + (s === '조적' ? '으로' : '로'), apply: true, note: '구조를 바꾸면 벽 두께, 기초, 도면이 전부 바뀌어. 건축사와 먼저 확인', skip: p => p.house.system === s, change: p => { p.house.system = s; } })),
  ...['시멘트사이딩', '스타코', '컬러강판', '치장벽돌'].map(v => ({ id: 'ext-' + v, group: '외장', name: v + ' 외벽', apply: true, note: { 시멘트사이딩: '10년쯤마다 다시 칠해', 스타코: '이음매가 없어 깔끔. 때와 금이 보여', 컬러강판: '가볍고 빠름. 찍힌 자국은 못 지워', 치장벽돌: '오래가고 손이 덜 가. 벽돌 받침이 필요해' }[v], skip: p => p.house.finishes.ext === v, change: finish('ext', v) })),
  ...['컬러강판', '아스팔트슁글'].map(v => ({ id: 'rf-' + v, group: '지붕', name: `지붕재 ${v}`, apply: true, note: v === '컬러강판' ? '두께 0.5mm 이상으로' : '빗소리가 조용. 바람 센 곳은 못을 더 박아', skip: p => p.house.roof.type === '평지붕' || p.house.finishes.roof === v, change: finish('roof', v) })),
  ...['강마루', '장판', '강화마루'].map(v => ({ id: 'fl-' + v, group: '실내', name: `바닥 ${v}`, apply: true, note: '나중에 바꿀 수 있는 부분이라 아껴도 안전', skip: p => p.house.finishes.floor === v, change: finish('floor', v) })),
  ...['합지벽지', '페인트'].map(v => ({ id: 'wl-' + v, group: '실내', name: `벽 ${v}`, apply: true, note: v === '합지벽지' ? '나중에 다시 바르면 돼' : '바탕 퍼티를 곱게 해야 해서 품이 더 들어', skip: p => p.house.finishes.wall === v, change: finish('wall', v) }))
];
/** 지금 집과 견준 차액. diff<0 이면 절약 */
export function runOptions(project) {
  const now = total(project).cost.total;
  return OPTIONS.filter(o => !o.skip(project)).map(o => { try { const p = clone(project); o.change(p); const r = total(p); return { ...o, diff: r.cost.total - now, total: r.cost.total, gross: r.d.areas.gross }; } catch (e) { console.warn('비교 실패', o.id, e); return null; } }).filter(Boolean).sort((a, b) => a.diff - b.diff);
}
/** 입주 뒤로 미뤄도 되는 품목(사용승인·안전과 무관한 것만) */
export const LATER = ['cv-fence', 'cv-gate', 'cv-lawn', 'cv-block', 'cv-light', 'cv-gravel', 'fu-dress', 'fu-closet', 'fu-shoes', 'indoor-중문', 'fn-curtainbox', 'sn-partition'];
export const laterItems = boq => boq.filter(i => LATER.some(k => i.id.startsWith(k)));
/** 줄이면 안 되는 항목: [이름, 이유, 물량표 id 규칙 또는 예산 항목 id] */
export const KEEP = [
  ['지반조사', '땅이 무르면 집이 기울어. 다 짓고 나면 제일 고치기 어려운 곳', ['#soil']],
  ['기초 철근·콘크리트', '덮으면 못 고쳐. 두께와 철근 간격은 도면대로', [/^fnd-(rebar|conc|spacer|form)/]],
  ['구조 철물', '태풍과 지진 때 집을 붙잡는 쇠붙이', [/^w-(anchor|holddown|strap|header)/, /^r-tie/]],
  ['방수·물길', '누수는 원인 찾기도 어려워. 벽을 다 뜯게 돼', [/^wp-/, /^r-(under|ice|flash|ridgecap)/, /^rf-/, /^win-(tape|caulk)/, /^fnd-waterproof/, /^ins-wrb/]],
  ['단열·기밀', '법으로 정한 두께가 있고, 나중에 못 바꿔. 난방비를 평생 내', [/^ins-(?!wrb)/, /^win-(foam|inner)/]],
  ['접지·누전차단기·경보기', '감전과 불, 가스 중독을 막는 마지막 장치', [/^el-(ground|breaker|smoke|panel)/, /^ht-co/]],
  ['건축사 점검·감리', '덮기 전에 남의 눈으로 한 번 더. 분쟁 때 증거', ['#super']],
  ['비계·안전 장비', '추락은 공사장에서 제일 큰 사고 원인', [/^tmp-(scaffold|net|safety|fire)/]],
  ['산재·고용보험', '미가입 중 사고가 나면 치료비를 건축주가 물 수 있어', ['#sanjae', '#goyong']]
];
export function keepRows(cost, boq) {
  const items = cost.groups.flatMap(g => g.items);
  return KEEP.map(([name, why, rules]) => ({ name, why, amount: rules.reduce((s, r) => s + (typeof r === 'string' ? items.find(i => i.id === r.slice(1))?.amount || 0 : boq.filter(i => r.test(i.id)).reduce((a, i) => a + i.amount + i.laborAmount, 0)), 0) })).filter(r => r.amount > 0);
}
