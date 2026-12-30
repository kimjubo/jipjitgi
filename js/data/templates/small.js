// 작은 집: 농막, 농촌체류형 쉼터, 11~20평
import { floor, house } from './build.js';

export const SMALL = [
  { id: 'farmhut6', name: '6평 농막', tags: ['농막', '1층', '20㎡ 이하'], rule: 'farmhut',
    desc: '농기구 두고 쉬는 곳. 욕실은 변기와 세면대까지만 들어가. 잠자고 사는 집으로는 못 써. 남쪽 창 앞에 툇마루처럼 데크를 붙이기 좋아.',
    house: house([floor(1, [
      ['bath', '욕실', 'bath', 0, 0, 1800, 1800], ['entry', '현관', 'entry', 0, 1800, 1800, 1500],
      ['rest', '쉬는 곳·간이주방', 'kitchen', 1800, 0, 4200, 3300]
    ], [
      ['front', 'entry', 'S', 900], ['slide', 'bath', 'entry', 800], ['mid', 'entry', 'rest', 900],
      ['big', 'rest', 'S', 2400], ['cook', 'rest', 'N', 1500], ['bath', 'bath', 'W', 600]
    ], { height: 2800 })], { roof: { type: '외쪽', pitch: 0.12, overhang: 400, low: 'N' }, foundation: { height: 300, thick: 200 }, finishes: { floor: '장판', wall: '합지벽지', heating: '전기 필름난방' } }) },

  { id: 'shelter10', name: '10평 농촌체류형 쉼터', tags: ['쉼터', '1층', '33㎡ 이하'], rule: 'shelter',
    desc: '주말에 자고 가는 농지 위 임시숙소. 침실은 따로 막고 거실과 주방은 트었어.',
    house: house([floor(1, [
      ['entry', '현관', 'entry', 0, 0, 1800, 1800], ['bath', '욕실', 'bath', 0, 1800, 1800, 2400],
      ['kit', '주방', 'kitchen', 1800, 0, 3300, 2100], ['liv', '거실', 'living', 1800, 2100, 3300, 2100], ['bed', '침실', 'bed', 5100, 0, 2700, 4200]
    ], [
      ['front', 'entry', 'N', 900], ['mid', 'entry', 'kit', 900, 'e'], ['open', 'kit', 'liv'], ['slide', 'bath', 'liv', 800], ['slide', 'liv', 'bed', 800, 'e'],
      ['big', 'liv', 'S', 2100], ['cook', 'kit', 'N', 1500, 1700], ['pane', 'bed', 'S', 1800], ['tilt', 'bed', 'E', 600], ['bath', 'bath', 'W', 600]
    ], { height: 2800 })], { roof: { type: '박공', pitch: 0.35, overhang: 500 }, foundation: { height: 300, thick: 250 }, finishes: { floor: '장판', heating: '전기 필름난방' } }) },

  { id: 'one12', name: '12평 혼자 사는 집', tags: ['1층', '1인'],
    desc: '거실이 남북으로 뚫려 바람이 잘 지나가. 침실과 거실, 다용도실이 모두 남쪽이야.',
    house: house([floor(1, [
      ['bath', '욕실', 'bath', 0, 0, 2700, 1500], ['bed', '침실', 'bed', 0, 1500, 2700, 3000], ['liv', '거실', 'living', 2700, 0, 2700, 4500],
      ['kit', '주방', 'kitchen', 5400, 0, 3300, 2250], ['entry', '현관', 'entry', 5400, 2250, 1500, 2250], ['util', '다용도실', 'utility', 6900, 2250, 1800, 2250]
    ], [
      ['front', 'entry', 'S', 900], ['mid', 'entry', 'liv', 900], ['slide', 'bath', 'liv', 800], ['hinge', 'bed', 'liv', 900, 's'], ['open', 'liv', 'kit', 1400, 'e'], ['slide', 'kit', 'util', 800],
      ['big', 'liv', 'S', 1800], ['tilt', 'liv', 'N', 900], ['cook', 'kit', 'N', 1500, 1700], ['pane', 'bed', 'S', 1800], ['bath', 'bath', 'W', 600], ['tilt', 'util', 'E', 600]
    ])], { roof: { pitch: 0.35 } }) },

  { id: 'two15', name: '15평 방 둘', tags: ['1층', '부부', '방 2'],
    desc: '방을 양끝에 떼어 놓아 코 고는 소리가 덜 들려. 욕실은 거실에서 바로 안 보이게 복도로 돌렸어.',
    house: house([floor(1, [
      ['bath', '욕실', 'bath', 0, 0, 1800, 2700], ['entry', '현관', 'entry', 1800, 0, 1800, 1500], ['hall', '복도', 'hall', 1800, 1500, 1800, 1200],
      ['kit', '주방', 'kitchen', 3600, 0, 3300, 2700], ['util', '다용도실', 'utility', 6900, 0, 2100, 2700],
      ['bed1', '침실 1', 'bed', 0, 2700, 2700, 3000], ['liv', '거실', 'living', 2700, 2700, 3600, 3000], ['bed2', '침실 2', 'bed', 6300, 2700, 2700, 3000]
    ], [
      ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 1000], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'liv', 800], ['open', 'kit', 'liv'],
      ['slide', 'bed1', 'liv', 900, 750], ['slide', 'bed2', 'liv', 900, 750], ['hinge', 'kit', 'util', 800, 'e'],
      ['big', 'liv', 'S', 2400, 's'], ['pane', 'bed1', 'S', 1500, 'e'], ['pane', 'bed2', 'S', 1500, 's'], ['tilt', 'bed1', 'W', 600], ['tilt', 'bed2', 'E', 600],
      ['cook', 'kit', 'N', 1500, 1700], ['bath', 'bath', 'N', 600], ['tilt', 'util', 'N', 600]
    ])]) },

  { id: 'couple20', name: '20평 부부 집', tags: ['1층', '부부', '방 2'],
    desc: '안방에 드레스룸을 붙이고 방 하나는 손님방이나 작업실로. 현관에 중문이 있어 겨울 찬바람을 막아.',
    house: house([floor(1, [
      ['dress', '드레스룸', 'dress', 0, 0, 1800, 2700], ['bath', '욕실', 'bath', 1800, 0, 1800, 2700], ['entry', '현관', 'entry', 3600, 0, 1800, 1500], ['hall', '복도', 'hall', 3600, 1500, 1800, 1200],
      ['kit', '주방·식당', 'kitchen', 5400, 0, 3300, 2700], ['util', '다용도실', 'utility', 8700, 0, 1800, 2700],
      ['mas', '안방', 'master', 0, 2700, 3600, 3600], ['liv', '거실', 'living', 3600, 2700, 4200, 3600], ['bed', '침실', 'bed', 7800, 2700, 2700, 3600]
    ], [
      ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 1000], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'liv'], ['open', 'kit', 'liv'],
      ['hinge', 'mas', 'liv', 900, 1000], ['slide', 'dress', 'mas', 800], ['hinge', 'bed', 'liv', 900, 1000], ['hinge', 'kit', 'util', 800, 'e'],
      ['big', 'liv', 'S', 2700, 1550], ['pane', 'mas', 'S', 1800], ['pane', 'bed', 'S', 1500, 's'], ['tilt', 'mas', 'W', 600], ['tilt', 'bed', 'E', 600],
      ['cook', 'kit', 'N', 1500, 1700], ['bath', 'bath', 'N', 600], ['tilt', 'util', 'N', 600], ['bath', 'dress', 'N', 600]
    ])]) }
];
