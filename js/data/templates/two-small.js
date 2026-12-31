// 25평 안팎 작은 2층집. 계단은 북서쪽 모서리. 1층은 남쪽 거실에서 오르고, 2층은 동쪽 복도로 내려서 복도가 짧다.
// 앱 점검(침실 짧은 쪽 2.4m, 안방 3m, 싱크·인덕션·냉장고 한 줄)을 지키면 방 1개 18평, 방 2개 20평, 방 3개 26평쯤이 바닥이다.
import { floor, house } from './build.js';
const SHEAR = '앞뒤 벽에 창이 많아서 안벽 몇 곳에도 합판을 대야 옆으로 버텨. 구조·단열 화면에서 안벽 합판 칸을 켜고 봐.', ROOF = { roof: { pitch: 0.35, overhang: 400 } };

export const TWO_SMALL = [
  { id: 'mini19', name: '작은 2층 19평', tags: ['2층', '1~2인', '방 1', '100㎡ 이하'], innerShear: true,
    desc: `땅을 9평만 덮어. 1층은 거실과 주방, 2층은 침실과 욕실. 화장실이 2층에만 있어. ${SHEAR}`,
    house: house([floor(1, [
      ['st', '계단', 'stairs', 0, 0, 2100, 3600], ['kit', '주방', 'kitchen', 2100, 0, 2400, 3600], ['liv', '거실', 'living', 0, 3600, 3000, 3300], ['entry', '현관', 'entry', 3000, 3600, 1500, 1600], ['util', '다용도실', 'utility', 3000, 5200, 1500, 1700]
    ], [
      ['front', 'entry', 'E', 900], ['mid', 'entry', 'liv', 900], ['slide', 'util', 'liv', 800], ['open', 'st', 'liv', 900, 's'], ['open', 'kit', 'liv', 700],
      ['big', 'liv', 'S', 1800], ['tilt', 'liv', 'W', 600], ['cook', 'kit', 'E', 1200, 900], ['tilt', 'kit', 'N', 600], ['bath', 'util', 'E', 600], ['tilt', 'st', 'W', 600]
    ]), floor(2, [
      ['st', '계단', 'stairs', 0, 0, 2100, 3600], ['bath', '욕실', 'bath', 2100, 0, 2400, 2300], ['hall', '복도', 'hall', 2100, 2300, 2400, 1300], ['mas', '안방', 'master', 0, 3600, 4500, 3300]
    ], [
      ['open', 'st', 'hall', 900, 'e'], ['slide', 'bath', 'hall', 800], ['hinge', 'mas', 'hall', 900],
      ['high', 'mas', 'S', 1800], ['tilt', 'mas', 'W', 600], ['bath', 'bath', 'N', 600], ['tilt', 'hall', 'E', 600], ['tilt', 'st', 'W', 600]
    ])], ROOF) },

  { id: 'mini20', name: '작은 2층 20평', tags: ['2층', '신혼', '방 2', '100㎡ 이하'], innerShear: true,
    desc: `땅을 10평만 덮어. 1층은 식탁 놓는 주방과 거실, 2층은 침실 둘과 욕실. 화장실이 2층에만 있어. ${SHEAR}`,
    house: house([floor(1, [
      ['st', '계단', 'stairs', 0, 0, 2100, 4200], ['kit', '주방·식당', 'kitchen', 2100, 0, 2700, 4200], ['liv', '거실', 'living', 0, 4200, 3300, 2800], ['entry', '현관', 'entry', 3300, 4200, 1500, 1600], ['util', '다용도실', 'utility', 3300, 5800, 1500, 1200]
    ], [
      ['front', 'entry', 'E', 900], ['mid', 'entry', 'liv', 900], ['slide', 'util', 'liv', 800], ['open', 'st', 'liv', 900, 's'], ['open', 'kit', 'liv', 1000],
      ['big', 'liv', 'S', 1800], ['tilt', 'liv', 'W', 600], ['cook', 'kit', 'E', 1200, 900], ['tilt', 'kit', 'N', 900], ['bath', 'util', 'E', 600], ['tilt', 'st', 'W', 600]
    ]), floor(2, [
      ['st', '계단', 'stairs', 0, 0, 2100, 4200], ['bed2', '침실 2', 'bed', 2100, 0, 2700, 3000], ['hall', '복도', 'hall', 2100, 3000, 2700, 1200],
      ['bed1', '침실 1', 'bed', 0, 4200, 3300, 2800], ['bath', '욕실', 'bath', 3300, 4200, 1500, 2800]
    ], [
      ['open', 'st', 'hall', 900, 'e'], ['hinge', 'bed2', 'hall', 900], ['slide', 'bed1', 'hall', 800], ['slide', 'bath', 'hall', 800],
      ['high', 'bed1', 'S', 1500], ['tilt', 'bed1', 'W', 600], ['high', 'bed2', 'N', 1200], ['tilt', 'bed2', 'E', 600], ['tilt', 'hall', 'E', 600], ['bath', 'bath', 'E', 600], ['tilt', 'st', 'W', 600]
    ])], ROOF) },

  { id: 'mini23', name: '작은 2층 23평', tags: ['2층', '2~3인', '방 2', '100㎡ 이하'], innerShear: true,
    desc: `욕실이 층마다 하나씩, 아래위로 맞춰 배관이 짧아. 1층은 거실과 긴 주방, 2층은 침실 둘과 세탁실. ${SHEAR}`,
    house: house([floor(1, [
      ['st', '계단', 'stairs', 0, 0, 2100, 3600], ['bath', '욕실', 'bath', 2100, 0, 1500, 2400], ['entry', '현관', 'entry', 3600, 0, 2100, 1800], ['hall', '복도', 'hall', 2100, 2400, 1500, 1200],
      ['kit', '주방·식당', 'kitchen', 3600, 1800, 2100, 4950], ['liv', '거실', 'living', 0, 3600, 3600, 3150]
    ], [
      ['front', 'entry', 'N', 900], ['mid', 'entry', 'kit', 900], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'kit', 800], ['open', 'hall', 'liv', 900], ['open', 'st', 'liv', 900, 's'], ['open', 'liv', 'kit', 2100],
      ['big', 'liv', 'S', 1600], ['tilt', 'liv', 'W', 900], ['cook', 'kit', 'E', 1200, 1200], ['bath', 'bath', 'N', 600], ['tilt', 'st', 'W', 600]
    ]), floor(2, [
      ['st', '계단', 'stairs', 0, 0, 2100, 3600], ['bath', '욕실', 'bath', 2100, 0, 1500, 2400], ['util', '세탁실', 'utility', 3600, 0, 2100, 2400], ['hall', '복도', 'hall', 2100, 2400, 3600, 1200],
      ['bed1', '침실 1', 'bed', 0, 3600, 3100, 3150], ['bed2', '침실 2', 'bed', 3100, 3600, 2600, 3150]
    ], [
      ['open', 'st', 'hall', 900, 'e'], ['slide', 'bath', 'hall', 800], ['slide', 'util', 'hall', 800], ['slide', 'bed1', 'hall', 800], ['hinge', 'bed2', 'hall', 900],
      ['high', 'bed1', 'S', 1200], ['tilt', 'bed1', 'W', 600], ['high', 'bed2', 'S', 1200], ['tilt', 'bed2', 'E', 600], ['tilt', 'hall', 'E', 600], ['bath', 'bath', 'N', 600], ['bath', 'util', 'N', 600], ['tilt', 'st', 'W', 600]
    ])], ROOF) },

  { id: 'mini26', name: '작은 2층 26평', tags: ['2층', '3~4인', '방 3', '100㎡ 이하'], innerShear: true,
    desc: `땅을 13평만 덮는데 방이 셋이야. 1층은 거실과 주방, 2층은 자는 방 셋. 욕실은 층마다 하나. ${SHEAR}`,
    house: house([floor(1, [
      ['st', '계단', 'stairs', 0, 0, 2100, 3600], ['bath', '욕실', 'bath', 2100, 0, 1500, 2400], ['entry', '현관', 'entry', 3600, 0, 1500, 2400], ['util', '다용도실', 'utility', 5100, 0, 1700, 3600],
      ['hall', '복도', 'hall', 2100, 2400, 3000, 1200], ['liv', '거실', 'living', 0, 3600, 3200, 2700], ['kit', '주방·식당', 'kitchen', 3200, 3600, 3600, 2700]
    ], [
      ['front', 'entry', 'N', 900], ['mid', 'entry', 'hall', 900], ['slide', 'bath', 'hall', 800], ['open', 'hall', 'liv', 800], ['open', 'hall', 'kit', 1000], ['open', 'st', 'liv', 900, 's'], ['open', 'liv', 'kit', 1900], ['slide', 'util', 'kit', 800],
      ['big', 'liv', 'S', 1800], ['tilt', 'liv', 'W', 900], ['cook', 'kit', 'S', 1200, 2700], ['tilt', 'kit', 'E', 900], ['bath', 'bath', 'N', 600], ['tilt', 'util', 'E', 600], ['tilt', 'st', 'W', 600]
    ]), floor(2, [
      ['st', '계단', 'stairs', 0, 0, 2100, 3600], ['bath', '욕실', 'bath', 2100, 0, 2100, 2300], ['bed3', '침실 3', 'bed', 4200, 0, 2600, 3600], ['hall', '복도', 'hall', 2100, 2300, 2100, 1300],
      ['bed1', '침실 1', 'bed', 0, 3600, 3150, 2700], ['bed2', '침실 2', 'bed', 3150, 3600, 3650, 2700]
    ], [
      ['open', 'st', 'hall', 900, 'e'], ['slide', 'bath', 'hall', 800], ['hinge', 'bed3', 'hall', 900], ['slide', 'bed1', 'hall', 800], ['slide', 'bed2', 'hall', 800],
      ['high', 'bed1', 'S', 1200], ['tilt', 'bed1', 'W', 600], ['high', 'bed2', 'S', 1200], ['tilt', 'bed2', 'E', 600], ['high', 'bed3', 'N', 1200], ['tilt', 'bed3', 'E', 600], ['bath', 'bath', 'N', 600], ['tilt', 'st', 'W', 600]
    ])], ROOF) }
];
