// 2층집: 좁은 땅, 30평대, 45평. 계단은 위아래층이 같은 네모고 남쪽 끝에서 오르기 시작해 같은 쪽으로 도착한다.
// innerShear: 바깥벽만으로는 옆으로 미는 힘을 못 버텨 안벽에도 구조용 합판을 대야 하는 집. 설명에도 적었다.
import { floor, house } from './build.js';

export const TWO = [
  { id: 'narrow30', name: '좁은 땅 2층 30평', tags: ['2층', '좁은 땅', '방 2', '100㎡ 이하'], innerShear: true,
    desc: '폭 5.1m라 7m쯤 되는 좁은 땅에도 들어가. 1층은 거실, 2층은 자는 층. 욕실 아래에 다용도실을 맞춰 배관이 짧아. 앞뒤 벽이 짧아서 안벽 몇 곳에도 합판을 대야 옆으로 버텨. 구조·단열 화면에서 안벽 합판 칸을 켜고 봐.',
    house: house([floor(1, [
      ['entry', '현관', 'entry', 0, 0, 1500, 2400], ['bath', '욕실', 'bath', 1500, 0, 1500, 2400], ['hall', '복도', 'hall', 0, 2400, 3000, 1200], ['st', '계단', 'stairs', 3000, 0, 2100, 3600],
      ['util', '다용도실', 'utility', 0, 3600, 1800, 3300], ['kit', '주방', 'kitchen', 1800, 3600, 3300, 3300], ['liv', '거실', 'living', 0, 6900, 5100, 2700]
    ], [
      ['front', 'entry', 'N', 900], ['mid', 'entry', 'hall', 1000], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'kit', 900], ['open', 'st', 'kit', 900, 's'], ['slide', 'util', 'kit', 800, 's'], ['open', 'kit', 'liv', 2100, 'e'],
      ['big', 'liv', 'S', 2400, 1700], ['tilt', 'liv', 'W', 900], ['tilt', 'liv', 'E', 900], ['cook', 'kit', 'E', 1200, 1550], ['bath', 'bath', 'N', 600], ['tilt', 'util', 'W', 600], ['tilt', 'st', 'E', 600]
    ]), floor(2, [
      ['bed', '침실', 'bed', 0, 0, 3000, 3600], ['st', '계단', 'stairs', 3000, 0, 2100, 3600], ['bath', '욕실', 'bath', 0, 3600, 1800, 2400], ['hall', '책장 복도', 'hall', 1800, 3600, 3300, 2400],
      ['mas', '안방', 'master', 0, 6000, 3600, 3600], ['dress', '드레스룸', 'dress', 3600, 6000, 1500, 3600]
    ], [
      ['open', 'st', 'hall', 900, 'e'], ['hinge', 'bed', 'hall', 900], ['slide', 'bath', 'hall', 800, 's'], ['hinge', 'mas', 'hall', 900, 1270], ['slide', 'mas', 'dress', 800],
      ['high', 'mas', 'S', 2100], ['tilt', 'mas', 'W', 600], ['high', 'bed', 'N', 1800], ['tilt', 'bed', 'W', 600], ['tilt', 'hall', 'E', 1200], ['bath', 'bath', 'W', 600], ['bath', 'dress', 'E', 600], ['tilt', 'st', 'E', 600]
    ])], { pos: { x: 8450, y: 5000 }, roof: { pitch: 0.25, overhang: 400, ridge: 'y' } }) },

  { id: 'two34', name: '2층 34평', tags: ['2층', '4인', '방 3'], innerShear: true,
    desc: '1층은 모두의 공간, 2층은 자는 방 셋. 계단이 거실로 내려와서 아이가 드나드는 게 보여. 옆으로 버티게 안벽 몇 곳에도 합판을 대야 해. 구조·단열 화면에서 안벽 합판 칸을 켜고 봐.',
    house: house([floor(1, [
      ['entry', '현관', 'entry', 0, 0, 1500, 2400], ['bath', '욕실', 'bath', 1500, 0, 1500, 2400], ['hall', '복도', 'hall', 0, 2400, 3000, 1200], ['st', '계단', 'stairs', 3000, 0, 2100, 3600], ['util', '다용도실', 'utility', 5100, 0, 1800, 3600],
      ['liv', '거실', 'living', 0, 3600, 4200, 4500], ['kit', '주방·식당', 'kitchen', 4200, 3600, 2700, 4500]
    ], [
      ['front', 'entry', 'N', 900], ['mid', 'entry', 'hall', 1000], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'liv', 1200, 'e'], ['open', 'st', 'liv', 900], ['open', 'liv', 'kit', 3300], ['hinge', 'kit', 'util', 800],
      ['big', 'liv', 'S', 2400, 'e'], ['tilt', 'liv', 'W', 1200], ['big', 'kit', 'S', 1200, 's'], ['cook', 'kit', 'E', 1800], ['bath', 'bath', 'N', 600], ['tilt', 'util', 'E', 600], ['tilt', 'st', 'N', 600, 's']
    ]), floor(2, [
      ['bed2', '침실 2', 'bed', 0, 0, 3000, 3600], ['st', '계단', 'stairs', 3000, 0, 2100, 3600], ['bath', '욕실', 'bath', 5100, 0, 1800, 3600],
      ['dress', '드레스룸', 'dress', 0, 3600, 1800, 1200], ['hall', '복도', 'hall', 1800, 3600, 5100, 1200], ['mas', '안방', 'master', 0, 4800, 3900, 3300], ['bed3', '침실 3', 'bed', 3900, 4800, 3000, 3300]
    ], [
      ['open', 'st', 'hall', 900, 'e'], ['hinge', 'bed2', 'hall', 900], ['slide', 'bath', 'hall', 800], ['hinge', 'mas', 'hall', 900, 'e'], ['slide', 'dress', 'mas', 800], ['hinge', 'bed3', 'hall', 900, 's'],
      ['high', 'mas', 'S', 2100], ['tilt', 'mas', 'W', 600], ['high', 'bed3', 'S', 1800], ['tilt', 'bed3', 'E', 600], ['high', 'bed2', 'N', 1800], ['tilt', 'bed2', 'W', 600], ['tilt', 'hall', 'E', 600], ['bath', 'bath', 'E', 600], ['tilt', 'st', 'N', 600, 's']
    ])], { roof: { pitch: 0.35 } }) },

  { id: 'two45', name: '2층 45평', tags: ['2층', '3대', '방 4', '테라스'],
    desc: '부모님 방은 1층, 아이들 방은 2층. 거실 위 한쪽은 빨래 널고 고기 굽는 테라스로 비웠어. 테라스에는 1.2m 난간을 꼭 달아.',
    house: house([floor(1, [
      ['store', '현관 창고', 'storage', 0, 0, 3600, 1500], ['mbath', '안방 욕실', 'bath', 0, 1500, 1800, 2400], ['bath', '욕실', 'bath', 1800, 1500, 1800, 2400], ['entry', '현관', 'entry', 3600, 0, 1800, 2100], ['hall', '복도', 'hall', 3600, 2100, 1800, 1800],
      ['st', '계단', 'stairs', 5400, 0, 2100, 3900], ['kit', '주방', 'kitchen', 7500, 0, 3300, 2400], ['pass', '주방 통로', 'hall', 7500, 2400, 1500, 1500], ['util', '다용도실', 'utility', 9000, 2400, 1800, 1500],
      ['mas', '안방', 'master', 0, 3900, 3600, 3900], ['liv', '거실·식당', 'living', 3600, 3900, 7200, 3900]
    ], [
      ['front', 'entry', 'N', 1000], ['mid', 'entry', 'hall', 1200], ['slide', 'store', 'entry', 900], ['slide', 'bath', 'hall', 800, 'e'], ['open', 'hall', 'liv'], ['open', 'st', 'liv', 900, 's'], ['open', 'kit', 'pass'], ['open', 'pass', 'liv'], ['slide', 'util', 'kit', 800],
      ['hinge', 'mas', 'liv', 900, 's'], ['slide', 'mbath', 'mas', 800],
      ['big', 'liv', 'S', 2400, 1500], ['big', 'liv', 'S', 2400, 5700], ['tilt', 'liv', 'E', 900], ['pane', 'mas', 'S', 1500, 's'], ['tilt', 'mas', 'W', 600], ['cook', 'kit', 'N', 1500, 1700], ['tilt', 'util', 'E', 600], ['bath', 'mbath', 'W', 600], ['bath', 'store', 'N', 600], ['tilt', 'st', 'N', 600, 's']
    ]), floor(2, [
      ['laun', '세탁실', 'utility', 1800, 0, 1800, 1500], ['bath', '욕실', 'bath', 1800, 1500, 1800, 2400], ['dress', '가족 옷방', 'dress', 3600, 0, 1800, 3900], ['st', '계단', 'stairs', 5400, 0, 2100, 3900], ['fam', '서재', 'study', 7500, 0, 3300, 3900],
      ['hall', '복도', 'hall', 1800, 3900, 9000, 1200], ['bed2', '침실 2', 'bed', 1800, 5100, 3000, 2700], ['bed3', '침실 3', 'bed', 4800, 5100, 3000, 2700]
    ], [
      ['open', 'st', 'hall', 900, 'e'], ['slide', 'bath', 'hall', 800], ['slide', 'dress', 'hall', 800], ['slide', 'laun', 'dress', 800], ['hinge', 'fam', 'hall', 900, 's'], ['hinge', 'bed2', 'hall', 900, 'e'], ['hinge', 'bed3', 'hall', 900, 'e'],
      ['hinge', 'hall', 'S', 900, 7000], ['high', 'bed2', 'S', 1800], ['tilt', 'bed2', 'W', 600], ['high', 'bed3', 'S', 1800], ['tilt', 'bed3', 'E', 600], ['high', 'fam', 'E', 1500], ['tilt', 'fam', 'N', 900], ['tilt', 'hall', 'E', 600], ['bath', 'bath', 'W', 600], ['tilt', 'laun', 'N', 600], ['bath', 'dress', 'N', 600], ['tilt', 'st', 'N', 600, 's']
    ])], { roof: { pitch: 0.3 } }) }
];
