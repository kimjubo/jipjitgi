// 설계변경·추가공사 장부. 승인된 것만 합계에 들어간다. 저장 키 'changes'. 여기는 순수 함수만(DOM 없음), 화면은 changes-tab.js
export const changesInit = () => ({ list: [] });
export const STATE = [['ask', '물어보는 중'], ['ok', '승인'], ['no', '거절']];
export const WHO = [['me', '나(건축주)'], ['vendor', '업체'], ['arch', '건축사·감리자'], ['office', '관공서'], ['etc', '그 밖']];
/** 승인을 무엇으로 남겼나. 말로만 한 승인은 받지 않는다 */
export const PROOF = [['', '아직 말로만 했어'], ['sign', '서명한 합의서'], ['msg', '문자·이메일 답장']];
/** amount 원(부가세까지), days 일. 늘면 +, 줄면 -. null은 아직 모름 */
export const newChange = (id, date = '') => ({ id, date, what: '', why: '', who: 'me', amount: null, days: null, state: 'ask', okOn: '', proof: '', trade: 'all', vendor: '' });
const num = v => Number.isFinite(+v) ? +v : 0;
const add = list => ({ amount: list.reduce((s, c) => s + num(c.amount), 0), days: list.reduce((s, c) => s + num(c.days), 0), count: list.length });
/** changeTotals(store.ext('changes', {list: []})) → {amount, days, count}. 승인된 변경만. amount 원, days 일 */
export const changeTotals = ext => add((Array.isArray(ext?.list) ? ext.list : []).filter(c => c?.state === 'ok'));
/** 아직 답이 안 난 변경의 합. unknown=금액을 못 받은 건수 */
export const pendingTotals = ext => { const l = (ext?.list || []).filter(c => c?.state === 'ask'); return { ...add(l), unknown: l.filter(c => c.amount == null).length }; };
/** 승인으로 바꾸기 전에 비어 있는 것. 비면 [] */
export const missing = c => [!c.date && '날짜', !String(c.what || '').trim() && '무엇을', !String(c.why || '').trim() && '왜', c.amount == null && '금액(그대로면 0)', c.days == null && '날수(그대로면 0)', !c.proof && '글로 남긴 증거'].filter(Boolean);
/** 한 계약에 걸린 변경만 */
export const ofTrade = (ext, trade) => ({ list: (ext?.list || []).filter(c => c.trade === trade) });
const day = c => c.okOn || c.date || '';
/** 이 변경보다 먼저 승인된 같은 계약의 변경 합. 합의서의 '이전 변경' 칸에 쓴다 */
export function approvedBefore(ext, c) {
  const list = ofTrade(ext, c.trade).list, at = list.findIndex(x => x.id === c.id);
  return changeTotals({ list: list.filter((x, i) => x.id !== c.id && (c.state !== 'ok' || day(x) < day(c) || day(x) === day(c) && i < at)) });
}
export const signed = (v, f) => (v > 0 ? '+' : v < 0 ? '-' : '') + f(Math.abs(v));
