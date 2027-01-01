// 지을 수 있는 건물 종류. project.house.use 에 열쇠를 적는다. 없으면 'house'.
// homes/shops: 그 종류가 되려면 있어야 하는 세대·가게 수 [최소, 최대]. homeFloors: 집으로 쓰는 층수 한도(이하). homeArea: 집으로 쓰는 바닥면적 합계 한도 ㎡(한 동, 이 값 미만. 공용 몫까지 넣어 센다). selfBuild: 200㎡ 이하일 때 건축주가 직접 지어도 되나.
// 숫자는 건축법 시행령 별표 1(2026-11-12 시행, 2026-11-10 개정): 다가구 4개 층 이하·1천㎡ 미만·19세대 이하, 다세대 4개 층 이하·1천㎡ 미만. 그 전 기준은 다가구 3개 층, 둘 다 660㎡ 이하였다.
export const USES = {
  house: { name: '단독주택', legal: '단독주택', group: '집', homes: [1, 1], shops: [0, 0], common: false, selfBuild: true, sale: '한 사람 것', desc: '한 가족이 사는 집' },
  duplex: { name: '땅콩집(두 집)', legal: '단독주택(다가구주택)', group: '집', homes: [2, 2], shops: [0, 0], common: false, selfBuild: false, homeFloors: 4, homeArea: 1000, sale: '한 사람 것. 집마다 따로 못 팔아', desc: '벽을 맞댄 두 집. 현관도 계단도 따로 써' },
  multi: { name: '다가구주택', legal: '단독주택(다가구주택)', group: '빌라·임대', homes: [2, 19], shops: [0, 0], common: true, selfBuild: false, homeFloors: 4, homeArea: 1000, sale: '한 사람 것. 집마다 따로 못 팔아', desc: '주인 한 명이 여러 집을 세놓는 건물' },
  villa: { name: '다세대주택(빌라)', legal: '공동주택(다세대주택)', group: '빌라·임대', homes: [2, 299], shops: [0, 0], common: true, selfBuild: false, homeFloors: 4, homeArea: 1000, sale: '집마다 주인이 따로. 한 채씩 팔 수 있어', desc: '집마다 따로 팔 수 있는 빌라' },
  shophouse: { name: '상가주택', legal: '단독주택(다가구주택) 및 제1·2종 근린생활시설', group: '상가 딸린 건물', homes: [1, 19], shops: [1, 20], common: true, selfBuild: false, homeFloors: 4, homeArea: 1000, sale: '한 사람 것', desc: '1층은 가게, 위층은 세놓는 집과 주인집' },
  shopvilla: { name: '상가 딸린 빌라', legal: '공동주택(다세대주택) 및 제1·2종 근린생활시설', group: '상가 딸린 건물', homes: [2, 299], shops: [1, 20], common: true, selfBuild: false, homeFloors: 4, homeArea: 1000, sale: '가게와 집을 하나씩 팔 수 있어', desc: '1층은 가게, 위층은 한 채씩 파는 빌라' },
  shop: { name: '상가·사무실', legal: '제1·2종 근린생활시설', group: '가게', homes: [0, 0], shops: [1, 50], common: true, selfBuild: true, sale: '한 사람 것. 나눠 등기하면 칸마다 팔 수 있어', desc: '카페, 가게, 사무실만 있는 건물' }
};
export const useId = p => USES[p?.house?.use] ? p.house.use : 'house';
export const useOf = p => USES[useId(p)];
/** 집이 둘 이상이거나 가게가 있는 건물인가 */
export const isComplex = p => useId(p) !== 'house';
