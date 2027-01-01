// 상세도 D-101~D-110. 구조방식·지붕·바닥·층수에 따라 그림이 바뀐다. 실제 그리는 코드는 details/ 아래.
import { footing, wall } from './details/base.js';
import { windowDetail } from './details/window.js';
import { eave, roofing, terrace } from './details/roof.js';
import { bath, ondol } from './details/wet.js';
import { entry, stair } from './details/steps.js';
import { partyWall, unitFloor } from './details/party.js';
/** 빈 집이면 []. 욕실 없으면 D-106, 단층이면 D-109, 평지붕 테라스 없으면 D-110이 빠진다. 여러 집·가게면 D-111·D-112가 붙는다 */
export function sheets(project, d) {
  if (!d.floors[0]?.rooms.length) return [];
  return [footing, wall, windowDetail, eave, roofing, bath, ondol, entry, stair, terrace, partyWall, unitFloor].map(f => f(project, d)).filter(Boolean);
}
