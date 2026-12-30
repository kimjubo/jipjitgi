// 집짓기 14단계. id는 모든 모듈이 공유한다(바꾸지 말 것). color는 app.css 변수명 → 사용: `var(${s.color})`
// group: 준비 | 골조 | 설비·단열 | 마감 | 마무리 (공정표에서 묶음 색으로 쓴다)
export const STAGES = [
  { id: 'prep', name: '준비·설계', desc: '땅 확인, 측량, 도면, 견적. 여기서 아끼면 뒤에서 두 배로 나간다', color: '--mute', group: '준비' },
  { id: 'permit', name: '인허가·착공신고', desc: '건축신고나 허가, 착공신고. 접수증 나오기 전엔 땅 파지 마', color: '--blue', group: '준비' },
  { id: 'site', name: '가설·토공', desc: '임시 전기와 물, 울타리, 터파기', color: '--warn', group: '골조' },
  { id: 'foundation', name: '기초', desc: '철근과 콘크리트. 집에서 제일 고치기 어려운 부분', color: '--ink', group: '골조' },
  { id: 'frame', name: '골조', desc: '벽과 바닥, 집의 뼈대', color: '--ink', group: '골조' },
  { id: 'roof', name: '지붕', desc: '비를 막는 순간부터 안쪽 일을 할 수 있다', color: '--ink', group: '골조' },
  { id: 'window', name: '창호', desc: '창과 현관문. 제작 기간이 길어서 먼저 주문', color: '--blue', group: '설비·단열' },
  { id: 'mep', name: '전기·설비', desc: '벽 속 배관과 배선. 덮기 전에 사진 필수', color: '--blue', group: '설비·단열' },
  { id: 'insul', name: '단열·방습', desc: '겨울 난방비와 결로가 여기서 정해진다', color: '--pink', group: '설비·단열' },
  { id: 'exterior', name: '외장', desc: '집의 겉옷. 비계를 떼기 전에 끝낸다', color: '--ok', group: '마감' },
  { id: 'interior', name: '내장·방수', desc: '석고보드, 방바닥 난방, 욕실 방수', color: '--ok', group: '마감' },
  { id: 'finish', name: '마감', desc: '타일, 도배, 마루, 주방. 매일 손이 닿는 부분', color: '--ok', group: '마감' },
  { id: 'civil', name: '외부·부대', desc: '정화조, 배수, 포장, 울타리', color: '--warn', group: '마무리' },
  { id: 'approval', name: '사용승인·입주', desc: '사용승인, 취득세, 등기. 승인 전 입주는 불법', color: '--mute', group: '마무리' }
];
export const stageOf = id => STAGES.find(s => s.id === id) || { id, name: id, desc: '', color: '--mute', group: '기타' };
