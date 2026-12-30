// 가족 집: 25~40평 단층, ㄱ자, ㄷ자, 무장애
import { floor, house } from './build.js';

export const FAMILY = [
  { id: 'family25', name: '25평 방 셋', tags: ['1층', '4인', '방 3', '100㎡ 이하'],
    desc: '아파트 25평처럼 방 셋, 욕실 둘. 안방은 서쪽, 아이 방은 동쪽으로 갈라놨어. 현관 옆에 유모차와 자전거 넣는 창고도 있어.',
    house: house([floor(1, [
      ['store', '현관 창고', 'storage', 0, 0, 3600, 1200], ['mbath', '안방 욕실', 'bath', 0, 1200, 1800, 2400], ['bath', '욕실', 'bath', 1800, 1200, 1800, 2400],
      ['entry', '현관', 'entry', 3600, 0, 1500, 2400], ['kit', '주방', 'kitchen', 5100, 0, 3300, 2400], ['util', '다용도실', 'utility', 8400, 0, 3000, 1800],
      ['hall', '복도·식탁 자리', 'hall', 3600, 2400, 4800, 1200], ['mas', '안방', 'master', 0, 3600, 3600, 3600], ['liv', '거실', 'living', 3600, 3600, 4800, 3600],
      ['bed3', '침실 3', 'bed', 8400, 1800, 3000, 2700], ['bed2', '침실 2', 'bed', 8400, 4500, 3000, 2700]
    ], [
      ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 1000], ['slide', 'store', 'entry', 800], ['slide', 'bath', 'hall', 800], ['open', 'kit', 'hall'], ['open', 'hall', 'liv'],
      ['hinge', 'mas', 'liv', 900, 's'], ['slide', 'mbath', 'mas', 800], ['hinge', 'bed3', 'hall', 900], ['hinge', 'bed2', 'liv', 900, 's'], ['slide', 'kit', 'util', 800, 1250],
      ['big', 'liv', 'S', 3600], ['pane', 'mas', 'S', 1800], ['tilt', 'mas', 'W', 600], ['pane', 'bed2', 'S', 1800], ['pane', 'bed3', 'E', 1500],
      ['cook', 'kit', 'N', 1500, 1700], ['bath', 'mbath', 'W', 600], ['bath', 'store', 'N', 600], ['tilt', 'util', 'N', 600]
    ])], { roof: { pitch: 0.35 } }) },

  { id: 'south30', name: '30평 네 칸 남향', tags: ['1층', '4인', '방 3', '100㎡ 이하'],
    desc: '방 셋과 거실이 전부 남쪽 햇빛을 받아. 옆으로 길어서 폭 20m쯤 되는 땅에 맞아. 100㎡를 안 넘겨 건축신고로 되는 크기야.',
    house: house([floor(1, [
      ['store', '창고', 'storage', 0, 0, 1800, 2400], ['bath', '욕실', 'bath', 1800, 0, 1800, 2400], ['entry', '현관', 'entry', 3600, 0, 1800, 2400], ['kit', '주방·식당', 'kitchen', 5400, 0, 3300, 2400], ['util', '다용도실', 'utility', 8700, 0, 1500, 2400],
      ['mbath', '안방 욕실', 'bath', 10200, 0, 3600, 1800], ['dress', '드레스룸', 'dress', 10200, 1800, 3600, 1800], ['hall', '복도', 'hall', 0, 2400, 5400, 1200],
      ['bed3', '침실 3', 'bed', 0, 3600, 2700, 3600], ['bed2', '침실 2', 'bed', 2700, 3600, 2700, 3600], ['liv', '거실', 'living', 5400, 2400, 4800, 4800], ['mas', '안방', 'master', 10200, 3600, 3600, 3600]
    ], [
      ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 1000], ['slide', 'store', 'hall', 800], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'liv', 900], ['open', 'kit', 'liv'], ['hinge', 'kit', 'util', 800, 'e'],
      ['hinge', 'bed3', 'hall', 900, 'e'], ['hinge', 'bed2', 'hall', 900, 'e'], ['hinge', 'mas', 'liv', 900, 's'], ['slide', 'dress', 'mas', 800, 's'], ['slide', 'mbath', 'dress', 800, 's'],
      ['big', 'liv', 'S', 3600], ['pane', 'bed3', 'S', 1800], ['pane', 'bed2', 'S', 1800], ['pane', 'mas', 'S', 1800], ['tilt', 'mas', 'E', 600], ['tilt', 'hall', 'W', 600],
      ['cook', 'kit', 'N', 1500, 1700], ['bath', 'store', 'N', 600], ['bath', 'bath', 'N', 600], ['tilt', 'util', 'N', 600], ['bath', 'mbath', 'N', 900], ['bath', 'dress', 'E', 600]
    ])], { roof: { pitch: 0.35 } }) },

  { id: 'big40', name: '40평 단층', tags: ['1층', '4인', '방 4'],
    desc: '방 셋에 서재까지. 가운데 복도로 손님 공간과 자는 공간이 나뉘어. 복도에서 바로 여는 팬트리(식료품 창고)도 있어.',
    house: house([floor(1, [
      ['study', '서재', 'study', 0, 0, 3000, 2700], ['bath', '욕실', 'bath', 3000, 0, 2100, 2700], ['entry', '현관', 'entry', 5100, 0, 2100, 2700], ['kit', '주방·식당', 'kitchen', 7200, 0, 4200, 2700], ['util', '다용도실', 'utility', 11400, 0, 1800, 2700],
      ['pan', '팬트리', 'storage', 11400, 2700, 1800, 1200], ['mbath', '안방 욕실', 'bath', 13200, 0, 3000, 1800], ['dress', '드레스룸', 'dress', 13200, 1800, 3000, 2100], ['hall', '복도', 'hall', 0, 2700, 11400, 1200],
      ['bed3', '침실 3', 'bed', 0, 3900, 3000, 4200], ['bed2', '침실 2', 'bed', 3000, 3900, 3000, 4200], ['liv', '거실', 'living', 6000, 3900, 5400, 4200], ['mas', '안방', 'master', 11400, 3900, 4800, 4200]
    ], [
      ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 1200], ['hinge', 'study', 'hall', 900, 'e'], ['slide', 'bath', 'hall', 800], ['open', 'kit', 'hall', 3600], ['open', 'hall', 'liv', 3600], ['slide', 'pan', 'hall', 800], ['hinge', 'kit', 'util', 800, 'e'],
      ['hinge', 'bed3', 'hall', 900, 'e'], ['hinge', 'bed2', 'hall', 900, 's'], ['hinge', 'mas', 'liv', 900, 750], ['slide', 'dress', 'mas', 800, 's'], ['slide', 'mbath', 'dress', 800, 's'],
      ['big', 'liv', 'S', 3600], ['pane', 'bed3', 'S', 1800], ['pane', 'bed2', 'S', 1800], ['pane', 'mas', 'S', 2400], ['tilt', 'mas', 'E', 600], ['tilt', 'bed3', 'W', 600], ['tilt', 'hall', 'W', 600],
      ['pane', 'study', 'N', 1500], ['cook', 'kit', 'N', 2100], ['bath', 'bath', 'N', 600], ['tilt', 'util', 'N', 600], ['bath', 'mbath', 'N', 900], ['bath', 'dress', 'E', 600]
    ])], { roof: { pitch: 0.3 } }) },

  { id: 'ell27', name: '27평 ㄱ자 집', tags: ['1층', '부부', 'ㄱ자', '방 2', '100㎡ 이하'],
    desc: '거실과 안방이 마당을 감싸. 마당 쪽 복도 창가에 툇마루처럼 앉을 수 있어. 길에서 마당이 덜 보여.',
    house: house([floor(1, [
      ['bed', '침실', 'bed', 0, 0, 3900, 3000], ['entry', '현관', 'entry', 3900, 0, 1500, 1800], ['hall', '마당 복도', 'hall', 3900, 1800, 1500, 5100],
      ['mbath', '안방 욕실', 'bath', 0, 3000, 1800, 2400], ['bath', '욕실', 'bath', 1800, 3000, 2100, 2400], ['mas', '안방', 'master', 0, 5400, 3900, 3900], ['dress', '드레스룸', 'dress', 3900, 6900, 1500, 2400],
      ['liv', '거실', 'living', 5400, 0, 4800, 4800], ['util', '다용도실', 'utility', 10200, 0, 3300, 1800], ['kit', '주방·식당', 'kitchen', 10200, 1800, 3300, 3000]
    ], [
      ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 1000], ['hinge', 'bed', 'hall', 900, 'e'], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'liv', 2400], ['open', 'liv', 'kit'], ['hinge', 'util', 'kit', 800],
      ['hinge', 'mas', 'hall', 900, 'e'], ['slide', 'mbath', 'mas', 800], ['slide', 'dress', 'mas', 800],
      ['big', 'liv', 'S', 3600], ['pane', 'liv', 'N', 1500], ['pane', 'kit', 'S', 2100, 1700, 1300, 900], ['tilt', 'kit', 'E', 900], ['big', 'hall', 'E', 1500, 4150], ['pane', 'mas', 'S', 2400], ['tilt', 'mas', 'W', 600], ['pane', 'bed', 'N', 1800], ['tilt', 'bed', 'W', 600],
      ['bath', 'mbath', 'W', 600], ['tilt', 'util', 'N', 600], ['bath', 'dress', 'S', 600]
    ])], { roof: { type: '외쪽', pitch: 0.12, overhang: 600, low: 'N' } }) },

  { id: 'court32', name: '32평 ㄷ자 마당집', tags: ['1층', '4인', 'ㄷ자', '중정', '방 3'],
    desc: '집이 가운데 마당을 세 면에서 감싸. 옆집 눈치 안 보고 창을 크게 낼 수 있어. 대신 바깥벽이 길어 공사비가 더 들어.',
    house: house([floor(1, [
      ['bath', '욕실', 'bath', 0, 0, 1800, 2700], ['bed', '침실', 'bed', 1800, 0, 3000, 2700], ['study', '서재', 'study', 4800, 0, 2400, 2700], ['entry', '현관', 'entry', 7200, 0, 1500, 2700],
      ['hall', '마당 복도', 'hall', 0, 2700, 8700, 1200], ['kit', '주방·식당', 'kitchen', 8700, 0, 3600, 3900], ['util', '다용도실', 'utility', 12300, 0, 1800, 2400], ['pan', '팬트리', 'storage', 12300, 2400, 1800, 1500],
      ['mbath', '안방 욕실', 'bath', 0, 3900, 1800, 2400], ['dress', '드레스룸', 'dress', 1800, 3900, 2100, 2400], ['mas', '안방', 'master', 0, 6300, 3900, 3600], ['liv', '거실', 'living', 8700, 3900, 5400, 4800]
    ], [
      ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 1000], ['hinge', 'bed', 'hall', 900, 'e'], ['hinge', 'study', 'hall', 900, 's'], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'kit', 900], ['open', 'kit', 'liv'],
      ['hinge', 'kit', 'util', 800, 'e'], ['slide', 'kit', 'pan', 800], ['slide', 'hall', 'dress', 900, 'e'], ['slide', 'dress', 'mas', 900, 'e'], ['slide', 'mbath', 'mas', 800],
      ['hinge', 'hall', 'S', 900, 7900], ['big', 'hall', 'S', 2400, 5900], ['big', 'liv', 'S', 3600], ['pane', 'liv', 'W', 1600], ['pane', 'mas', 'S', 1800], ['big', 'mas', 'E', 1500],
      ['pane', 'bed', 'N', 1800], ['pane', 'study', 'N', 1200], ['bath', 'bath', 'N', 600], ['cook', 'kit', 'N', 1800], ['tilt', 'util', 'N', 600], ['bath', 'mbath', 'W', 600], ['tilt', 'hall', 'W', 600]
    ])], { pos: { x: 3900, y: 5000 }, roof: { type: '평지붕' } }) },

  { id: 'free28', name: '28평 부모님 무장애 집', tags: ['1층', '부모님', '무장애', '방 2', '100㎡ 이하'], rule: 'barrierfree',
    desc: '문턱이 없고 방문은 전부 폭 1m 미닫이. 안방에서 욕실이 바로 붙고, 욕실 안에서 휠체어를 돌릴 수 있어. 현관 앞엔 계단 대신 경사로를 둬.',
    house: house([floor(1, [
      ['dress', '드레스룸', 'dress', 0, 0, 1500, 3300], ['bath', '욕실', 'bath', 1500, 0, 2700, 3300], ['entry', '현관', 'entry', 4200, 0, 2400, 1800], ['hall', '복도', 'hall', 4200, 1800, 2400, 1500],
      ['kit', '주방·식당', 'kitchen', 6600, 0, 3600, 3300], ['util', '다용도실', 'utility', 10200, 0, 2400, 3300],
      ['mas', '안방', 'master', 0, 3300, 4200, 4200], ['liv', '거실', 'living', 4200, 3300, 5400, 4200], ['bed', '손님방', 'bed', 9600, 3300, 3000, 4200]
    ], [
      ['front', 'entry', 'N', 1100], ['mid', 'entry', 'hall', 1200], ['slide', 'bath', 'hall', 1000], ['slide', 'bath', 'mas', 1000, 'e'], ['slide', 'dress', 'mas', 1000], ['open', 'hall', 'liv', 1800], ['open', 'kit', 'liv', 2400],
      ['slide', 'mas', 'liv', 1000, 1050], ['slide', 'bed', 'liv', 1000, 1050], ['slide', 'kit', 'util', 1000, 'e'],
      ['big', 'liv', 'S', 3600], ['pane', 'mas', 'S', 2400], ['tilt', 'mas', 'W', 600], ['pane', 'bed', 'S', 1800], ['tilt', 'bed', 'E', 600],
      ['cook', 'kit', 'N', 1800], ['bath', 'bath', 'N', 900], ['bath', 'dress', 'N', 600], ['tilt', 'util', 'N', 600]
    ])], { roof: { pitch: 0.35 }, foundation: { height: 200 } }) }
];
