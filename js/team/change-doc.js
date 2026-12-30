// 공사 변경 합의서. 순수 함수. 업체와 나눠 갖는 글이라 공식 문체.
import { fmt } from '../core/ui.js';
import { T, val, blank, kdate, koreanWon } from '../docs/render.js';
import { WHO } from './changes.js';

const WHO_DOC = { me: '건축주(갑)', vendor: '업체(을)', arch: '건축사·감리자', office: '관공서', etc: '그 밖' };
const won = n => (n < 0 ? '-' : '') + fmt.won(Math.abs(n));
const money = a => a == null ? blank('금액') : a === 0 ? '변동 없음' : `${a > 0 ? '증액' : '감액'} 금 ${koreanWon(Math.abs(a))}원정 (${fmt.won(Math.abs(a))}, 부가가치세 포함)`;
const days = d => d == null ? blank('일수') : d === 0 ? '변동 없음' : `${Math.abs(d)}일 ${d > 0 ? '연장' : '단축'}`;

/** x={change, project:{name, owner, address}, trade 공종 이름, contract 원|null, before:{amount, days, count}, date} */
export function changeBlocks({ change: c, project: p, trade, contract, before, date }) {
  const known = contract != null && c.amount != null;
  return [
    T.title('공사 변경 합의서', trade),
    T.kv([['공사명', val(p.name, '공사명')], ['공사 장소', val(p.address, '번지')], ['변경 요청일', kdate(c.date)], ['변경을 요청한 쪽', WHO_DOC[c.who] || WHO.find(w => w[0] === c.who)?.[1] || blank('요청자')]]),
    T.p('도급인(이하 "갑")과 수급인(이하 "을")은 위 공사의 내용을 아래와 같이 변경하기로 합의한다.'),
    T.h('제1조 변경 내용'), T.kv([['변경할 내용', val(c.what, '위치, 재료, 규격, 수량')], ['변경 사유', val(c.why, '사유')]]),
    T.h('제2조 공사금액'), T.table(['구분', '금액(부가가치세 포함)'], [['당초 계약금액', contract == null ? blank('금액') : won(contract)], [`이전까지 승인된 변경 ${before.count}건`, won(before.amount)], ['이번 변경 금액', c.amount == null ? blank('금액') : won(c.amount)], ['변경 후 계약금액', known ? won(contract + before.amount + c.amount) : blank('금액')]], [1]), T.p(`이번 변경 금액: ${money(c.amount)}`),
    T.h('제3조 공사기간'), T.kv([['이번 변경 일수', days(c.days)], ['이전까지 승인된 변경 일수', days(before.days)], ['변경 후 완료일', blank('날짜')]]),
    T.h('제4조 시공과 지급'), T.ul(['을은 이 합의서에 갑과 을이 모두 서명한 뒤에 변경 공사를 시작한다. 다만 긴급한 안전 조치는 먼저 하고 바로 알린다.', '갑은 변경 공사가 끝난 것을 확인한 뒤 변경 금액을 지급한다. 감액은 남은 공사대금에서 뺀다.', '도면이 바뀌는 경우 갑은 시공 전에 설계자의 확인을 받는다. 인허가 변경이 필요한 경우 그 절차를 마친 뒤 시공한다.', '이 합의서에 적지 않은 사항은 당초 계약서에 따른다.']),
    T.p('이 합의서는 2부를 작성하여 갑과 을이 서명한 뒤 각각 1부씩 보관한다.'),
    T.sign(kdate(date), [['도급인(갑)', val(p.owner, '성명')], ['연락처(갑)', blank()], ['수급인(을) 상호', val(c.vendor, '상호')], ['대표자(을)', blank('성명')], ['연락처(을)', blank()]])
  ];
}
