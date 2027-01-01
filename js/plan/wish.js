// "32평 단층 방 3 욕실 2 남향 거실, 안방 드레스룸" → 조건. AI 없이 낱말 규칙으로만 읽는다. 순수 함수.
import { PYEONG } from '../core/model.js';
import { USES } from '../data/uses.js';
/** 조건 기본값. 0·''·false = 말 안 함. use=건물 종류(''=단독), homes=집 수, per=한 층 집 수, shops=가게 수. 집이 여럿이면 rooms·baths 는 한 집 기준 */
export const WISH = { py: 0, floors: 0, rooms: 0, baths: 0, face: '', dress: false, study: false, fit: true, shape: '', easy: false, kind: '', use: '', homes: 0, per: 0, shops: 0, piloti: false };
const NUM = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6 }, TEN = { 열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50 }, ONE = { 하나: 1, 한: 1, 둘: 2, 두: 2, 셋: 3, 세: 3, 넷: 4, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 }, SINO = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
/** '32', '서른두', '삼십이' → 수 */
export function koNum(s) {
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s); if (NUM[s]) return NUM[s]; let m;
  if ((m = /^(열|스물|스무|서른|마흔|쉰)(하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉)?$/.exec(s))) return TEN[m[1]] + (ONE[m[2]] || 0);
  if ((m = /^([일이삼사오육칠팔구])?십([일이삼사오육칠팔구])?$/.exec(s))) return (SINO[m[1]] || 1) * 10 + (SINO[m[2]] || 0); return null;
}
const N = '(\\d+(?:\\.\\d+)?|하나|한|둘|두|셋|세|넷|네|다섯|여섯)', P = '\\s*(?:은|는|이|가|을|를|만)?\\s*', NOT = '(\\s*(?:은|는|이|가)?\\s*(?:없이|없는|없어도|빼고|필요\\s*없))?', HEAD = '(?<![가-힣])';
const FACE = { 남: 'S', 동: 'E', 서: 'W', 북: 'N' };
/** 뜻 없이 넘어가도 되는 말 */
const SKIP = /^(집|주택|평면|단독주택|전원주택|거실|안방|주방|부엌|현관|땅|대지|방|침실|욕실|화장실|층|개|칸|쪽|크기|정도|쯤|약|그리고|하고|또|좀|꼭|딸린|붙은|있는|있고|있으면|있게|들어간|들어가는|큰방|원해|원하는|좋겠어|좋아|해줘|줘|만들어|만들어줘|그려줘|지어줘|짓고|싶어|지을|거야|으로|로|에|의|과|와|랑|도|이|가|을|를|은|는|각각|총|전체|우리|내|한|할|수|게|해|하는|된|되는|맞게|맞춰|맞춰서|맞추기|맞는)$/;

/* ---------- 건물 종류. 여기서 못 찾으면 글을 건드리지 않아서 단독주택 읽기는 그대로다 ---------- */
const TRADE = '상가|가게|점포|매장|근생|근린생활시설|카페|커피숍|식당|음식점|편의점|미용실|약국|학원|병원|의원|사무실|오피스|빵집|꽃집', HOMES = '빌라|다세대|다가구|원룸|투룸|쓰리룸|스리룸', JOIN = '\\s*(?:이|가|를|을)?\\s*(?:딸린|딸려|붙은|있는|달린|낀|들어간|포함된|포함|끼고|겸)\\s*', LVL = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5 }, OFF = '\\s*(?:은|는|이|가)?\\s*(?:말고|아니고|아닌|빼고|없이|없는)', CNT = '(\\d+|하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉|열)', cnt = v => koNum(v) ?? ONE[v] ?? TEN[v] ?? null;
const PHRASE = '지하철|상가\\s*(?:근처|옆|가까|거리)';
/** 글 → {use, s:읽은 말을 뺀 글} 또는 null */
function readUse(raw) {
  const s = raw.replace(new RegExp(`(?:${TRADE}|${HOMES}|땅콩집|듀플렉스)(?:\\s*(?:주택|건물|빌딩))?${OFF}`, 'g'), ' ').replace(new RegExp(PHRASE, 'g'), ' '), has = re => new RegExp(re).test(s), shop = has(`(?:1층|일층|아래층?|밑에?)(?:은|에|엔|에는)?\\s*(?:${TRADE})`) || has(`(?:${TRADE.replace('사무실|오피스|', '')})${JOIN}`) || has(`(?:${TRADE})\\s*(?:${CNT}|빌라|다세대|다가구|주택|원룸|위)`);
  const villa = has('빌라|다세대'), multi = has('다가구|(?:원룸|투룸|쓰리룸|스리룸)\\s*(?:건물|빌딩|주택|텔|촌)|임대\\s*(?:건물|주택)') || has(`(?:원룸|투룸|쓰리룸|스리룸)\\s*(?:이|을|만)?\\s*(?:\\d+|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\\s*(?:개|칸|세대|가구|호|집|채)`) || has('(?<!\\d)(?:[3-9]|[1-9]\\d)\\s*(?:세대|가구)(?![가-힣])');
  const home = has('주택|(?<![가-힣])(?:[1-5일이삼사오]층)?\\s*(?:우리\\s*|주인\\s*)?집(?:이|은|으로)?(?![가-힣])|살림집|주인집'), one = has('단독주택|전원주택');
  if (villa) return shop || has(`(?:${TRADE})`) ? 'shopvilla' : 'villa'; if (has('주상\\s*복합')) return 'shopvilla';
  if (has('상가\\s*주택|점포\\s*(?:겸용\\s*)?주택|근생\\s*주택') || (shop && (home || multi))) return one && !has('1층|일층|딸린') ? '' : 'shophouse'; if (multi) return 'multi';
  if (has('땅콩\\s*(?:집|주택)|듀플렉스|쌍둥이\\s*(?:집|주택)') || has('(?<![가-힣])(?:두|2)\\s*(?:집|가구)(?:이|가|용|짜리)?(?![가-힣])') && !has('층마다|층당|한\\s*층에')) return 'duplex';
  if (has(`(?:${TRADE})\\s*(?:용\\s*)?(?:건물|빌딩)|꼬마\\s*(?:빌딩|건물)|근린생활시설|(?<![가-힣])(?:근생|상가)(?![가-힣])|(?<![가-힣])빌딩`) || (shop && !home)) return one ? '' : 'shop'; return '';
}

/** 글이 종류를 또렷이 말하지 않으면 고른 종류(hint)를 따른다 */
function kindWith(s, hint) { const use = readUse(s); if (!hint || hint === 'house' || !USES[hint]) return use; if (!use) return /단독주택|전원주택/.test(s) ? '' : hint; if (use === 'multi' && !/다가구|룸|임대/.test(s)) return hint; if (use === 'duplex' && !/땅콩|듀플|쌍둥이/.test(s)) return hint; if (use === 'shop' && USES[hint].shops[1] && !/건물|빌딩/.test(s)) return hint; return use; }
/** → {wish, got:[읽은 조건 글], unknown:[못 알아들은 말]}. hint=미리 고른 종류 */
export function readWish(text, hint = '') {
  let s = ' ' + String(text || '').normalize('NFC').replace(/[,.\/·+~!?()[\]"'\n\r\t]+(?!\d)/g, ' ') + ' '; const wish = { ...WISH }, got = [], seen = {};
  /** 처음 맞은 값만 쓴다. 두 번째 다른 값은 못 알아들은 말로 남긴다 */
  const take = (re, key, val, say) => { s = s.replace(new RegExp(re, 'g'), (all, ...g) => { const v = val(g); if (v == null || v === '' || (key in seen && seen[key] !== v)) return all; if (!(key in seen)) { seen[key] = wish[key] = v; got.push(say(v)); } return ' '; }); };
  const use = kindWith(s, hint); if (use) building(use);
  function building(use) {
    wish.use = seen.use = use; got.push(USES[use].name); s = s.replace(new RegExp(`(${TRADE})${OFF}`, 'g'), ' ');
    take('(?:층마다|층당|한\\s*층에?|각\\s*층에?)\\s*' + CNT + '\\s*(?:개)?\\s*(?:세대|가구|집|채|호)?(?:씩)?', 'per', g => cnt(g[0]), v => `한 층에 ${v}집`); take(CNT + '\\s*(?:세대|가구|집|채|호)씩', 'per', g => cnt(g[0]), v => `한 층에 ${v}집`);
    if (use === 'duplex') s = s.replace(/(?<![가-힣])(?:두|2)\s*(?:집|가구|세대)(?:이|가|용|짜리)?(?:\s*(?:사는|살))?(?![가-힣])/g, ' '); if (use !== 'shop') { if (use !== 'duplex') take('(원룸|투룸|쓰리룸|스리룸)\\s*(?:이|을|만)?\\s*' + CNT + '\\s*(?:개|칸|세대|가구|호|집|채)', 'homes', g => { const r = { 원룸: 1, 투룸: 2 }[g[0]] || 3; if (!('rooms' in seen)) { seen.rooms = wish.rooms = r; got.push(`집마다 방 ${r}`); } return cnt(g[1]) + (/주인\s*집|주인\s*세대/.test(s) ? 1 : 0); }, v => `집 ${v}채`); take('(?<![가-힣\\d])' + CNT + '\\s*(?:세대|가구|집|채|호실|호)(?:이고|고|이랑|랑|가|이|를|을|짜리)?(?:\\s*(?:사는|살))?(?![가-힣])', 'homes', g => cnt(g[0]), v => `집 ${v}채`); take(HEAD + '(?:세대|가구|집)(?:\\s*수)?\\s*' + CNT + '\\s*(?:개|채)', 'homes', g => cnt(g[0]), v => `집 ${v}채`); }
    take(HEAD + `(?:${TRADE})\\s*(?:은|는|이|가|을|를)?\\s*` + CNT + '\\s*(?:개|칸|곳|호)(?:이고|고|이랑|랑|씩|에|를|을)?(?![층가-힣])', 'shops', g => cnt(g[0]), v => `가게 ${v}칸`); take('(?<![가-힣\\d])' + CNT + `\\s*(?:개의?|칸의?|곳의?)?\\s*(?:${TRADE})(?![가-힣])`, 'shops', g => cnt(g[0]), v => `가게 ${v}칸`);
    const nums = [...s.matchAll(/(?<![\d가-힣])(?:지상\s*)?(\d+|[일이삼사오])\s*층/g)].map(m => +m[1] || LVL[m[1]]).filter(Boolean), two = /(?<![가-힣])복층/.test(s), over = new RegExp(`위(?:에|로|는)?\\s*(?:집|주택|원룸|투룸)?\\s*${CNT}\\s*(?:개\\s*)?층`).exec(s), top = /(\d+|[일이삼사오])\s*층(?:\s*(?:짜리|건물|빌딩|규모))/.exec(s), n = over ? 1 + cnt(over[1]) : top ? +top[1] || LVL[top[1]] : nums.length ? Math.max(...nums) : /단층/.test(s) ? 1 : two && use === 'duplex' ? 2 : 0;
    if (n > 1 || (n === 1 && /(?:1|일)\s*층\s*(?:짜리|건물|빌딩|집|$)|단층/.test(s))) { wish.floors = seen.floors = n; got.push(`${n}층 건물`); } s = s.replace(new RegExp(`(?<![\\d가-힣])(?:지상\\s*)?(?:\\d+|[일이삼사오]|${CNT}\\s*(?:개\\s*)?)\\s*층(?:\\s*(?:짜리|건물|빌딩|규모))?(?:에는|에|은|는|엔|부터|까지)?|단층|(?<![가-힣])복층`, 'g'), ' '); if (!n) seen.floors = 0;
    take('필로티', 'piloti', () => true, () => '1층 필로티'); take(HEAD + '원룸', 'rooms', () => 1, () => '집마다 방 1'); take(HEAD + '투룸', 'rooms', () => 2, () => '집마다 방 2'); take(HEAD + '(?:쓰리|스리)룸', 'rooms', () => 3, () => '집마다 방 3');
    s = s.replace(new RegExp(`(?:${TRADE}|빌라|다세대|다가구|땅콩|듀플렉스|쌍둥이|주상\\s*복합|꼬마|겸용|임대|공동주택)(?:이고|이랑|이|가|은|는|을|를|고|랑|하고|으로|로|용)?(?:\\s*(?:주택|건물|빌딩|집))?(?![가-힣])`, 'g'), ' ').replace(/(?<![가-힣])(?:건물|빌딩|주인집|주인|살림집|집집마다|집마다|위에는|위에|위는|위로|위|아래에|아래는|아래|나머지는|나머지|세놓는|세놓을|올리고|올린|세대|가구|끼고|낀|딸려|달린|포함된|포함|겸|텔)(?![가-힣])/g, ' '); // 종류를 읽은 글에서만 넘기는 말
  }
  const big = '(\\d+(?:\\.\\d+)?|[가-힣]{1,4}?)';
  take(HEAD + big + '\\s*평(?:대|형|짜리|정도|쯤)?(?!면)', 'py', g => koNum(g[0]), v => v + '평');
  take('(\\d+(?:\\.\\d+)?)\\s*(?:㎡|m²|m2|제곱미터|제곱|헤베)', 'py', g => Math.round(g[0] / PYEONG * 10) / 10, v => v + '평');
  take('농촌\\s*체류형\\s*쉼터|체류형\\s*쉼터|쉼터', 'kind', () => 'shelter', () => '농촌체류형 쉼터'); take('농막', 'kind', () => 'farmhut', () => '농막');
  take(HEAD + '(?:단층|일층)(?:\\s*(?:집|주택))?', 'floors', () => 1, () => '1층집'); take(HEAD + '(?:이층|복층)(?:\\s*(?:집|주택))?', 'floors', () => 2, () => '2층집'); take(HEAD + '삼층(?:\\s*(?:집|주택))?', 'floors', () => 3, () => '3층집'); take(HEAD + '사층(?:\\s*(?:집|주택))?', 'floors', () => 4, () => '4층집'); take(HEAD + '오층(?:\\s*(?:집|주택))?', 'floors', () => 5, () => '5층집');
  take('(?<!\\d)([1-9])\\s*층(?:\\s*(?:집|주택|짜리))?', 'floors', g => +g[0], v => v + '층집');
  take(HEAD + '원룸', 'rooms', () => 1, () => '방 1'); take(HEAD + '투룸', 'rooms', () => 2, () => '방 2'); take(HEAD + '(?:쓰리|스리)룸', 'rooms', () => 3, () => '방 3');
  take(HEAD + '(?:욕실|화장실)' + P + N + '\\s*(?:개|칸)?(?![평층\\d])', 'baths', g => koNum(g[0]), v => (use ? '집마다 욕실 ' : '욕실 ') + v); take(HEAD + '(?:방|침실|룸)' + P + N + '\\s*(?:개|칸)?(?![평층\\d])', 'rooms', g => koNum(g[0]), v => (use ? '집마다 방 ' : '방 ') + v);
  take('(?<![가-힣\\d])' + N + '\\s*(?:개의?|칸)?\\s*(?:욕실|화장실)', 'baths', g => koNum(g[0]), v => (use ? '집마다 욕실 ' : '욕실 ') + v); take('(?<![가-힣\\d])' + N + '\\s*(?:개의?|칸)?\\s*(?:방|침실)(?![가-힣])', 'rooms', g => koNum(g[0]), v => (use ? '집마다 방 ' : '방 ') + v);
  take('(?:거실\\s*(?:은|이|을)?\\s*)?([남동서북])(?:향|쪽)(?:\\s*(?:으로|인|의))?(?:\\s*(?:거실|집))?', 'face', g => FACE[g[0]], v => `거실 ${{ S: '남', E: '동', W: '서', N: '북' }[v]}향`);
  take('(?:드레스\\s*룸|옷\\s*방)' + NOT, 'dress', g => !g[0], v => v ? '드레스룸' : '드레스룸 없이'); take('(?:서재|작업실|공부방)' + NOT, 'study', g => !g[0], v => v ? '서재' : '서재 없이');
  take('([ㄱㄷ]|기역|디귿)\\s*자(?:\\s*(?:집|형|모양))?', 'shape', g => /ㄱ|기역/.test(g[0]) ? 'ㄱ자' : 'ㄷ자', v => v + ' 집'); take('중정|마당집', 'shape', () => 'ㄷ자', v => v + ' 마당집');
  take('무장애|휠체어|문턱\\s*없(?:는|이|게)|배리어\\s*프리', 'easy', () => true, () => '휠체어로 다니기'); take('(?:내\\s*|우리\\s*)?(?:땅|대지)에\\s*(?:딱\\s*)?맞(?:게|춰서|춰|추기|는)', 'fit', () => true, () => '땅에 맞추기');
  const unknown = [...new Set(s.split(/\s+/).map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(w => w && !SKIP.test(w) && !SKIP.test(w.replace(/(으로|에서|에는|이랑|하고|은|는|이|가|을|를|에|로|도|와|과|랑|의|만)$/, ''))))];
  return { wish, got, unknown };
}
