// 시공 안내 후반 8단계: 창호 → 전기·설비 → 단열 → 외장 → 내장·방수 → 마감 → 외부 → 사용승인. 본문은 ./manual-b/<단계>.js
// {stage, summary, duration, crew, cost, tools:[{name,use,rentOrBuy}], materials:[{id,name}], steps:[{title,how,spec:[],tip,mistake,stop,svg,system}],
//  inspect:[{q,how,pass,critical,system}], safety:[], pro:[], faq:[{q,a}], sources:[{name,what,basis,url,note,verified,asOf}]}
// - materials[].id 는 engine/boq.js 의 id. 집 조건에 따라 없는 id 도 있으니 있는 것만 그린다. window-* 는 앞부분이 같은 id 전부.
// - system 은 해당 골조 이름 배열, null 이면 모든 골조. svg 는 manual-svg-b.js 키, 없으면 null.
import windowStage from './manual-b/window.js';
import mep from './manual-b/mep.js';
import insul from './manual-b/insul.js';
import exterior from './manual-b/exterior.js';
import interior from './manual-b/interior.js';
import finish from './manual-b/finish.js';
import civil from './manual-b/civil.js';
import approval from './manual-b/approval.js';
export default [windowStage, mep, insul, exterior, interior, finish, civil, approval];
