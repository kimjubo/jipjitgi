// d(derive 결과)에는 함수가 있어 못 보낸다. 받는 쪽이 다시 계산한다. 위층 안 계산을 따로 돌린다(화면이 멈추지 않게). 계산은 upstairs.js
import { raisePlans } from './upstairs.js';
onmessage = e => { try { const r = raisePlans(e.data.project, { target: e.data.target }); postMessage({ r: { ...r, plans: r.plans.map(({ d, ...v }) => v) } }); } catch (x) { postMessage({ err: String(x?.stack || x) }); } };
