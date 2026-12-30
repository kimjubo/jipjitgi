// 돈 떼이지 않는 장치: 설명과 점검. 순수 함수와 자료. 저장 키 'bonds'
export const CHECKED_ON = '2026-12-30';
export const bondsInit = () => ({ by: {} });
export const newBond = () => ({ got: false, org: '', amount: null, until: '', no: '', real: false });
export const KINDS = [
  { id: 'contract', name: '계약이행보증', what: '업체가 공사를 안 끝내면 보증기관이 정해진 만큼 물어 줘.', when: '계약금을 주기 전에', how: '흔한 값은 계약금액의 10~20%. 협의해서 정해.', end: '공사 끝나는 날보다 뒤' },
  { id: 'advance', name: '선급금보증', what: '먼저 준 돈을 업체가 일도 안 하고 안 돌려주면 보증기관이 물어 줘.', when: '계약금·선금을 보내기 전에', how: '먼저 주는 돈과 같은 금액으로 받아.', end: '공사 끝나는 날까지' },
  { id: 'defect', name: '하자이행보증', what: '다 지은 뒤 새거나 갈라졌는데 업체가 안 고치면 고칠 돈을 물어 줘. 하자보수보증이라고도 해.', when: '잔금을 주기 전에', how: '정해진 비율은 없어. 계약금액의 2~5%로 적은 예가 있어. 협의해서 계약서에 적어.', end: '계약서에 적은 하자 책임 기간 끝까지' },
  { id: 'escrow', name: '에스크로(출금 제한 계좌)', what: '공사비를 따로 묶어 두고, 일이 된 만큼만 나가게 하는 통장이야.', when: '첫 돈을 보내기 전에', how: '넣어 둔 돈만 지켜져. 수수료와 누가 출금을 승인하는지 물어봐.', end: '' }
];
export const ORGS = [
  { id: 'sgi', name: 'SGI서울보증', check: '홈페이지의 증권 진위여부 확인에 증권번호 18자리를 넣어.', url: 'https://www.sgic.co.kr/chp/iutf/ib/elfi/ir/search/CIBELFI104VM0.mvc' },
  { id: 'cg', name: '건설공제조합', check: '홈페이지의 발급사실 조회에 보증서 번호를 넣거나 QR코드를 찍어.', url: 'https://www.cgbest.co.kr/' },
  { id: 'kf', name: '전문건설공제조합(K-FINCO)', check: '발급사실 조회에 보증서 번호, 금액, 발급일을 넣거나 앱으로 찍어.', url: 'https://www.kfinco.co.kr/cs/status' },
  { id: 'hug', name: '주택도시보증공사(HUG)', check: '홈페이지에서 찾은 번호로 전화해 보증서 번호를 불러 줘.', url: 'https://www.khug.or.kr/' }
];
export const FAILED = [
  ['남은 돈을 멈춰', '새 돈을 보내지 마. 급하다고 해도 마찬가지야.'],
  ['현장을 찍어', '한 일과 안 한 일, 남은 자재를 날짜가 나오게 사진과 영상으로 남겨. 건축사나 감리자를 불러 같이 봐.'],
  ['보증기관에 바로 전화해', '청구 기한, 필요한 서류, 순서를 물어봐. 증권 뒤 약관에도 있어.'],
  ['글로 재촉해', '언제까지 다시 시작하라고 내용증명 우편으로 보내.'],
  ['계약을 끝낸다고 알려', '늦어진다는 말만으로는 보증금이 안 나올 수 있어. 계약을 끝냈다는 통지가 필요한 경우가 많아. 보내기 전에 변호사와 상의해.'],
  ['보증금을 청구해', '계약서, 준 돈 기록, 사진, 보낸 글을 같이 내.'],
  ['다음 업체는 그 뒤에', '누가 어디까지 했는지 정리되기 전에 이어서 지으면 증거가 사라져.']
];
/** 확인한 사실과 출처. 원문 페이지는 검색으로 확인했다 */
export const FACTS = [
  { text: '계약보증, 선급금보증, 하자보수보증은 각각 계약을 안 지킬 때, 선금을 안 돌려줄 때, 하자를 안 고칠 때를 맡아', src: [['건설공제조합', 'https://www.cgbest.co.kr/cgbest/guarantee/intro02.do'], ['SGI서울보증', 'https://www.sgic.co.kr/chp/iutf/hp/insurance/CHPINFO002VM0_06.mvc?q_insrnSrlno=9'], ['기계설비신문', 'http://www.kmecnews.co.kr/news/articleView.html?idxno=7801']] },
  { text: '건설공제조합은 가짜 보증서가 돈다고 알리고, 발급사실 조회나 QR코드로 확인하라고 해', src: [['한국건설신문', 'http://www.conslove.co.kr/news/articleView.html?idxno=79477'], ['이데일리', 'https://edaily.co.kr/News/Read?mediaCodeNo=257&newsId=03768726635778496']] },
  { text: 'SGI서울보증은 홈페이지에서 증권번호로 진위를 확인해', src: [['진위 확인', 'https://www.sgic.co.kr/chp/iutf/ib/elfi/ir/search/CIBELFI104VM0.mvc'], ['위변조 검증', 'https://www.sgic.co.kr/chp/iutf/hp/download/CHPCUST601VM8.mvc']] },
  { text: '전문건설공제조합은 발급사실 조회와 앱으로 확인해. 받은 사람도 로그인 없이 할 수 있어', src: [['발급사실 조회', 'https://www.kfinco.co.kr/cs/status'], ['대한전문건설신문', 'https://www.koscaj.com/news/articleView.html?idxno=323908']] },
  { text: 'HUG에는 단독주택 건축주를 위한 준공보증이 있어. 총공사비의 20%까지, 사용승인까지. 시공업체가 건축허가 뒤 착공 전에 신청해. 철근콘크리트·조적 집이고 건축허가를 받은 집이 대상이라고 나와 있어. 건축신고로 짓는 작은 집이나 목구조는 안 될 수 있어', src: [['HUG', 'https://www.khug.or.kr/hug/web/ig/hc/ighc000001.jsp'], ['이투데이', 'https://www.etoday.co.kr/news/view/1725894'], ['이데일리', 'https://edaily.co.kr/News/Read?mediaCodeNo=257&newsId=03224246622393144']], old: '신청 조건은 상품이 처음 나왔을 때 기사야. 지금 조건은 HUG에 물어봐' },
  { text: '공사비를 은행 에스크로 계좌에 넣고 공정률에 따라 내보내는 민간 서비스가 있어(하나은행·하우빌드, 2024년 8월)', src: [['한국경제', 'https://www.hankyung.com/article/202408142198P'], ['스마트투데이', 'https://www.smarttoday.co.kr/ko-kr/articles/57387']], old: '우리 집도 되는지, 수수료가 얼마인지는 확인 필요' },
  { text: '계약보증 비율은 조사에서 계약금액의 10~20%가 가장 많았어. 표준도급계약서는 비율을 빈칸으로 둬', src: [['한국건설산업연구원 2018', 'https://www.e-ia.co.kr/cg/vol226/226_news.pdf'], ['민간건설공사 표준도급계약서', 'https://law.go.kr/LSW/flDownload.do?flSeq=132844007&flNm=%5B%EB%B6%99%EC%9E%84%5D+%EB%AF%BC%EA%B0%84%EA%B1%B4%EC%84%A4%EA%B3%B5%EC%82%AC+%ED%91%9C%EC%A4%80%EB%8F%84%EA%B8%89%EA%B3%84%EC%95%BD%EC%84%9C&bylClsCd=200208']] },
  { text: '보증기관은 늦어진다는 사정만으로는 돈을 안 줄 수 있고, 계약을 끝냈는지를 봐', src: [['로앤굿 변호사 칼럼', 'https://www.lawandgood.com/posts/lawyer-column/%EA%B8%B0%ED%83%80-%EB%B6%80%EB%8F%99%EC%82%B0/lc-12710'], ['로톡', 'https://www.lawtalk.co.kr/posts/209641']] }
];
const won = w => Math.round(w / 1e4).toLocaleString('ko-KR') + '만원', dot = s => s.replaceAll('-', '.');
/**
 * 증권 하나 점검 → [{level, text}].
 * x = {today, end 공사 끝나는 날(ISO), first 첫 지급에서 실제로 준 돈(원), lastPaid 잔금을 줬는지}
 */
export function bondWarnings(kind, b, { today, end = '', first = 0, lastPaid = false }) {
  const out = [], add = (level, text) => out.push({ level, text });
  if (!b?.got) {
    if (kind === 'advance' && first > 0) add('warn', `먼저 준 돈이 ${won(first)}인데 지켜 줄 증권이 없어. 지금이라도 달라고 해.`);
    if (kind === 'defect' && lastPaid) add('warn', '잔금을 다 줬는데 하자 증권이 없어. 지금이라도 달라고 해.');
    return out;
  }
  if (!(b.amount > 0)) add('warn', '금액을 적어.'); else if (kind === 'advance' && first > b.amount) add('warn', `먼저 준 돈은 ${won(first)}인데 증권은 ${won(b.amount)}이야. ${won(first - b.amount)}은 못 지켜.`);
  if (kind === 'escrow') return out;
  if (!b.real) add('warn', '진짜인지 아직 확인 안 했어. 아래 조회 화면에서 번호를 넣어 봐.');
  if (!b.until) add('warn', '언제까지인지 적어.');
  else if (b.until < today) add('fail', `${dot(b.until)}에 끝난 증권이야. 새로 받아.`);
  else if (kind === 'defect' && end && b.until <= end) add('fail', `공사가 ${dot(end)}에 끝날 예정인데 증권은 그 전에 끝나. 하자를 하나도 못 지켜.`);
  else if (end && b.until < end) add('warn', `공사는 ${dot(end)}에 끝날 예정인데 증권은 ${dot(b.until)}까지야. 늘려서 다시 받아.`);
  return out;
}
