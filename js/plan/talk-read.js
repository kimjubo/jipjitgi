// "주방 1m 넓히고 안방 남쪽에 창" → 명령 목록. AI 없이 낱말 규칙으로 읽는다. 순수 함수(DOM 없음).
// 띄어쓰기를 다 지우고 왼쪽부터 제일 긴 낱말을 떼어 낸 다음, 움직임말(넓혀·지워…)에서 문장을 끊는다.
import { koNum } from './wish.js';

/** 방 부르는 말 → 쓰임. name 은 새로 만들 때 붙일 이름 */
const ROOM = [['거실|리빙룸|응접실', 'living', '거실'], ['가족실', 'living', '가족실'], ['주방식당|주방|부엌|부억|키친|식당|다이닝룸|다이닝', 'kitchen', '주방'], ['안방|큰방|주침실|마스터룸|부부침실', 'master', '안방'],
  ['작은방', 'bed', '침실', 'small'], ['침실|침대방', 'bed', '침실'], ['아이방|애기방|아기방|애들방|아들방|딸방|자녀방', 'bed', '아이방'], ['손님방|게스트룸', 'bed', '손님방'], ['할머니방|할아버지방|부모님방|어머니방|아버지방', 'bed', '부모님방'],
  ['안방화장실|안방욕실|부부욕실|안방에딸린욕실', 'bath', '안방 욕실', 'own'], ['공용욕실|공용화장실|거실욕실|거실화장실', 'bath', '욕실', 'guest'], ['욕실|화장실|샤워실|목욕탕|변소', 'bath', '욕실'], ['현관', 'entry', '현관'], ['복도', 'hall', '복도'], ['드레스룸|드래스룸|드레스름|옷방|파우더룸', 'dress', '드레스룸'],
  ['다용도실|세탁실|빨래방|보조주방', 'utility', '다용도실'], ['서재|공부방|사무실', 'study', '서재'], ['작업실|작업방', 'study', '작업실'], ['계단실|계단', 'stairs', '계단'], ['창고|팬트리|펜트리|수납실', 'storage', '창고'], ['보일러실', 'boiler', '보일러실'], ['다목적실|취미방|놀이방|알파룸|운동방', 'etc', '다목적실'], ['오픈천장|보이드', 'void', '오픈 천장'],
  ['(?<![가-힣])방|룸', 'bed', '침실', 'any'], ['(?:이|그|저)방|여기|고른방|선택한방', '', '', 'sel']];
/** 이 앱에 없는 것 → 까닭 */
const NONE = [['차고|주차장|주차칸', '차고는 방 종류에 없어. 주차 자리는 땅·법규 화면에서 봐.'], ['발코니|베란다', '발코니·베란다는 방 종류에 없어. 위층을 아래층보다 작게 하면 그 자리가 평평한 옥상이 돼.'], ['테라스|데크|마당|정원|수영장', '집 바깥은 아직 말로 못 고쳐.'], ['다락|지하실|지하', '다락과 지하는 아직 못 만들어. 건축사와 상의해.'], ['엘리베이터|승강기', '승강기는 위층 올리기 창에서 넣어.'], ['벽난로|붙박이장|옷장|책장|신발장|싱크대|아일랜드|변기|욕조|침대|소파|냉장고|세면대|에어컨|콘센트|조명', '가구와 기구는 아직 말로 못 옮겨.'], ['외벽|벽지|바닥재|마루|타일|색깔|색상|색|페인트', '마감과 색은 오른쪽 집 전체 탭에서 골라.'], ['(?<![가-힣])땅|대지|도로', '땅은 땅·법규 화면에서 고쳐.']];
/** 움직임말 어간. 앞에 있을수록 먼저 */
const VERB = [['grow', '넓[혀히힐힌혔힘여]|널[펴혀]|넓게|널게|넓었|더넓|넓은|늘[려리릴여이린]|키[워우울]|크게|확장|더크|커지|커졌|커야|밀(?=어|고|자)'], ['shrink', '줄[여이일였]|작게|좁[혀히게]|축소|더작'], ['del', '없[애앨앤앴]|업애|없에|지[워우울웠]|삭제|제거|치워|치우|빼|뺄|뺐|떼|필요없|없어도|없었으면|철거'], ['merge', '합[쳐치칠]|통합|하나로'],
  ['open', '터(?=줘|주|라|서|버|봐|요|$|놔)|트(?=고|자|기|면|는|여|이게)|틀(?=래|어)|뚫[어고을]|개방'], ['block', '막[아고을자는]|칸막이|가벽|세[워우]'], ['split', '나[눠누눌]|쪼[개갤]|분리|갈라'], ['swap', '맞바[꿔꾸]|자리바[꿔꾸]|자리를바[꿔꾸]|위치바[꿔꾸]|위치를바[꿔꾸]|서로바[꿔꾸]|교환'],
  ['change', '바[꿔꾸꿀꿨]|바까|바꺼|변경|(?<=로)(?:해줘|해주|해|하|쓰|써줘|써|만들)|교체'], ['flip', '뒤[집짚]|반전|대칭|뒤바[꿔꾸]'], ['rotate', '돌[려리릴]|회전'], ['raise', '높[여이일]|올[려리릴]|높게'], ['lower', '낮[춰추출]|낮게|내[려리릴]'],
  ['add', '추가|넣|달[아고래자]|만[들드]|붙[여이]|놓|놔|설치|더해|생기|생겼|있었으면|있으면|있게|필요해|필요하|내(?=줘|주|고|자|라)|증축|얹|심어'], ['move', '옮[겨기길긴]|이동|보[내낼]|가게|두(?=고|자)|둬']];
const NOTE = '(?:[0-9]+(?:\\.[0-9]+)?|이십|삼십|사십|오십|육십|칠십|팔십|구십|십|한|두|세|네|다섯|여섯|일|이|삼|사|오|육)';
const JOINT = { and: '와|과|이랑|랑|하고|및|그리고|,', to: '으로|로|까지', at: '에다가|에다|에서|에도|에', near: '옆에다|옆에|옆으로|옆|근처에|근처|붙여서|붙은', between: '사이에|사이를|사이의|사이', of: '의', side: '쪽|방향' };
const rx = s => new RegExp(s, 'y'), RULES = [
  ...VERB.map(([k, s]) => ['V', rx(s), { v: k }]), ...ROOM.map(([s, type, name, how]) => ['R', rx(s), { type, name, how }]), ...NONE.map(([s, why]) => ['NONE', rx(s), { why }]),
  ['W', rx('창문|창호|통창|(?<!고정)창(?!고)|윈도우'), {}], ['D', rx('현관문|중문|방문|출입문|문짝|문(?!턱)'), {}], ['WALL', rx('벽체|벽'), {}], ['CEIL', rx('천장|천정|층고'), {}], ['ROOF', rx('지붕'), {}], ['HOUSE', rx('집전체|전체|집|평면|평수|도면|건물|연면적'), {}],
  ['F', rx('(\\d|일|이|삼|사|오)층|아래층|위층|윗층|꼭대기층'), {}], ['A', rx(`(${NOTE})(㎡|m²|m2|제곱미터|제곱|헤베|평방미터|평(?!면|수|지)|미터|메타|미타|m|센티미터|센치미터|센티|센치|cm|밀리미터|미리|밀리|mm|배|퍼센트|프로|%)(반)?`), {}], ['A', rx('절반|반(?=으로|만|만큼|정도|줄|키|넓)|두배'), {}],
  ['SIZE', rx('(\\d+(?:\\.\\d+)?)(?:m|미터)?(?:x|×|\\*|곱하기)(\\d+(?:\\.\\d+)?)(?:m|미터)?'), {}], ['N', rx('(\\d+|한|두|세|네)(?:개|칸|짝)|하나|둘|셋'), {}], ['MORE', rx('더|추가로|또'), {}], ['DEG', rx('조금|쪼금|쪼끔|살짝|약간'), { mm: 300 }], ['DEG', rx('많이|훨씬|확|크게크게|아주'), { mm: 1000 }], ['ALL', rx('모두|전부|다(?=없|지|빼|막)'), {}],
  ['FACE', rx('남향|동향|서향|북향|(?:남|동|서|북)(?=쪽|측|벽|으로|창)'), {}], ['FACE', rx('왼|오른|좌측|우측|위(?=쪽|로|에)|아래(?=쪽|로|에)|윗(?=쪽)|아랫(?=쪽)'), {}], ['AX', rx('가로세로|가로|좌우|옆으로|폭|너비|세로|위아래|상하|앞뒤|깊이|길이|높이'), {}], ['STYLE', rx('미닫이문?|슬라이딩문?|포켓문?|여닫이문?|양여닫이문?|미서기창?|프로젝트창?|시스템창?|고정창?|픽스창?|박공|외쪽|모임|평지붕|평평'), {}], ['BIG', rx('큰|커다란|널찍한|넓은(?=창)'), {}], ['REV', rx('반대로|반대쪽으로|거꾸로|밖으로열|안으로열|바깥으로열'), {}], ['OUT', rx('마당으로|마당쪽|바깥으로|바깥|밖으로|외부로|외부'), {}], ['NAME', rx('이름'), {}], ['SMALL', rx('(?:너무|좀)?(?:비?좁|작)(?:아서|은데|아|다|네)'), { v: 'grow' }], ['SMALL', rx('너무(?:커서|넓어서|큰데|넓은데|커|넓어|크다|크네)'), { v: 'shrink' }],
  ['VIEW', rx('가구|3d|삼디|입체|치수|확대|보여|보기|보고싶|밑그림'), {}], ['Q', rx('얼마|왜|어때|어떨까|몇|언제|무엇|뭐가|알려|\\?'), {}], ['UNDO', rx('되돌[려리]|취소|원래대로|방금거|아까처럼'), {}], ['NEG', rx('지마|지말|지않'), {}], ['UP', rx('이층집|[2-5]층집|삼층집|사층집|오층집|복층'), {}],
  ...Object.entries(JOINT).map(([k, s]) => [k, rx(s), {}]),
  ['END', rx('주세요|주십시오|줄래|줄수있|해줘|줘요|줘|주라|주면|주고|했으면|으면|었으면|좋겠어요|으면|면|좋겠어|좋겠다|좋겠|싶어요|싶어|싶은데|부탁드려요|부탁해|부탁|할래|하자|해|하고|요|고|서|자|라|봐|좀|쫌|쯤|정도|만큼|짜리|크기|을|를|은|는|이|가|도|만|어|아|여|기|게|네|버려|버리|새로|새|그냥|일단|제발|있는|있던|안에|안쪽|안|한|할|하|되|됐|측|벽에|:|\\.|!|~|\\||"|\'|·'), {}]];
/** 앞말과 붙어 받침이 들어간 '으로' 등은 JOINT 가 처리한다. 숫자 뒤 숫자는 '|' 로 떼어 둔다 */
export const squeeze = s => String(s || '').normalize('NFC').toLowerCase().replace(/(\d)\s+(?=\d)/g, '$1|').replace(/[\s·"'“”‘’()\[\]]+/g, '').replace(/[.!~]+(?=\D|$)/g, ',');

/** 낱말 떼기. names=[{id, name}] 지금 집의 방 이름(가장 먼저 맞춘다) */
export function lex(text, names = []) {
  const s = squeeze(text), out = [], own = names.map(n => ({ ...n, s: squeeze(n.name) })).filter(n => n.s.length > 1).sort((a, b) => b.s.length - a.s.length); let i = 0;
  while (i < s.length) {
    let best = null; const put = (k, len, more) => { if (!best || len > best.t.length) best = { k, t: s.slice(i, i + len), i, ...more }; };
    for (const n of own) if (s.startsWith(n.s, i) && !(/\d$/.test(n.s) ? /[\d]/ : /^$/).test(s[i + n.s.length] || '')) { if (/\d$/.test(n.s) && /^(개|칸|층|m|미터|평|cm|센)/.test(s.slice(i + n.s.length))) continue; put('R', n.s.length, { id: n.id }); break; }
    for (const [k, re, more] of RULES) { if (k === 'AX' && out.at(-1)?.k === 'R' && s.startsWith('옆으로', i)) continue; re.lastIndex = i; const m = re.exec(s); if (m && m[0]) put(k, m[0].length, { ...more, m }); }
    if (best?.k === 'R' && !best.id && best.type) { const n = /^(\d)(?!\d|개|칸|층|m|미터|평|cm|센|㎡|배|%|\.)/.exec(s.slice(i + best.t.length)); if (n) { best.n = +n[1]; best.t += n[1]; } } // '침실2' = 두 번째 침실
    if (!best) { const last = out.at(-1); if (last?.k === 'X') last.t += s[i]; else out.push({ k: 'X', t: s[i], i }); i++; continue; }
    out.push(best); i += best.t.length;
  }
  return out;
}

/* ---------- 오타 한 글자 ---------- */
const jamo = s => [...s.normalize('NFD')], WORDS = [...ROOM.filter(r => r[3] !== 'any' && r[3] !== 'sel').flatMap(r => r[0].split('|')).filter(w => w.length > 1 && w !== '변소'), '창문', '넓혀', '넓히고', '늘려', '줄여', '없애', '추가', '옮겨', '바꿔', '바꾸고', '합쳐', '뒤집어', '돌려', '넓게', '크게', '작게'];
function near(a, b) { const x = jamo(a), y = jamo(b); if (Math.abs(x.length - y.length) > 1) return false; let i = 0, j = 0, bad = 0; while (i < x.length && j < y.length) { if (x[i] === y[j]) { i++; j++; continue; } if (++bad > 1) return false; if (x.length > y.length) i++; else if (y.length > x.length) j++; else { i++; j++; } } return bad + (x.length - i) + (y.length - j) <= 1; }
const known = (w, names) => lex(w, names).some(t => !['X', 'END', 'and', 'to', 'at', 'of', 'side', 'near', 'MORE'].includes(t.k));
/** 모르는 낱말 앞머리가 아는 말과 자모 하나만 다르면 고쳐 읽는다 → {text, fixed:[[적은 말, 읽은 말]]} */
export function fixTypos(text, names) {
  const fixed = [], out = String(text || '').normalize('NFC').split(/(\s+)/).map(w => { if (!/[가-힣]{2}/.test(w) || known(w, names)) return w;
    for (let L = Math.min(4, w.length); L >= 2; L--) { const head = w.slice(0, L), hit = WORDS.find(v => v.length === L && near(head, v)); if (hit) { fixed.push([head, hit]); return hit + w.slice(L); } } return w; }).join('');
  return { text: out, fixed };
}

/* ---------- 낱말 → 명령 ---------- */
const FACES = { 남: 'S', 동: 'E', 서: 'W', 북: 'N' }, PAGE = [[/^(왼|좌측)/, 'W'], [/^(오른|우측)/, 'E'], [/^(위|윗)/, 'N'], [/^(아래|아랫)/, 'S']];
const faceOf = t => FACES[t.t[0]] ? { true: FACES[t.t[0]] } : { page: PAGE.find(p => p[0].test(t.t))[1] };
/** 길이·넓이 말 → {mm} | {m2} | {k:배율}, abs=그 크기로 */
function amountOf(T) {
  const i = T.findIndex(t => t.k === 'A'); if (i < 0) { const d = T.find(t => t.k === 'DEG'); return d ? { mm: d.mm, vague: true } : null; }
  const t = T[i]; let n = i + 1; while (T[n]?.k === 'END') n++; const abs = T[n]?.k === 'to' || (T[n]?.k === 'V' && /이?되/.test(T[n].t)); if (/절반|^반/.test(t.t)) return { k: .5, abs }; if (t.t === '두배') return { k: 2, abs: true };
  const v = koNum(t.m[1]) + (t.m[3] ? .5 : 0), u = t.m[2]; if (/평방|㎡|m²|m2|제곱|헤베/.test(u)) return { m2: v, abs }; if (u === '평') return { m2: v * 3.305785, py: v, abs }; if (u === '배') return { k: v, abs: true }; if (/퍼|프|%/.test(u)) return { pct: v, abs };
  return { mm: v * (/cm|센/.test(u) ? 10 : /mm|미리|밀/.test(u) ? 1 : 1000), abs };
}
const floorOf = T => { const t = T.find(t => t.k === 'F'); if (!t) return undefined; const c = t.t[0]; return c === '아' ? 'down' : c === '꼭' || /위|윗/.test(c) ? 'up' : ({ 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5 }[c] || +c) - 1; };
const ref = t => ({ word: t.t, ...(t.id ? { id: t.id } : { type: t.type, name: t.name, how: t.how, n: t.n }) });
const num = T => { const t = T.find(t => t.k === 'N'); return t ? ({ 하나: 1, 둘: 2, 셋: 3 }[t.t] || koNum(t.m[1])) : 0; };
const STYLE = t => /양여닫/.test(t) ? '양여닫이문' : /여닫/.test(t) ? '여닫이문' : /미닫|슬라|포켓/.test(t) ? '미닫이문' : /미서기/.test(t) ? '미서기창' : /프로/.test(t) ? '프로젝트창' : /시스/.test(t) ? '시스템창(틸트턴)' : /고정|픽스/.test(t) ? '고정창' : /평/.test(t) ? '평지붕' : t;

/** 한 도막(움직임말 하나까지) → 명령 하나. last=앞 도막에서 말한 방 */
function clause(T, last) {
  const raw = T.map(t => t.t).join(''), has = k => T.some(t => t.k === k), V = T.filter(t => t.k === 'V'), v = V.at(-1)?.v, first = V[0]?.v, R = T.map((t, i) => ({ ...t, next: T.slice(i + 1).find(q => !(q.k === 'END' && /^[은는이가을를|]$/.test(q.t))), at: i })).filter(t => t.k === 'R');
  const c = { raw, floor: floorOf(T), amount: amountOf(T), axis: '', face: null, count: num(T) }, ax = T.find(t => t.k === 'AX' && t.t !== '높이'), fc = T.find(t => t.k === 'FACE'), st = T.find(t => t.k === 'STYLE'), tall = T.some(t => t.t === '높이'), say = (op, more) => ({ op, ...c, ...more }), none = T.find(t => t.k === 'NONE');
  if (ax) c.axis = /가로세로/.test(ax.t) ? '' : /가로|좌우|옆|폭|너비/.test(ax.t) ? 'x' : 'y'; if (fc) c.face = faceOf(fc); const wd = T.findIndex(t => t.k === 'W' || t.k === 'D'), sized = c.amount && !c.amount.vague && wd >= 0 && T.findIndex(t => t.k === 'A') > wd; // '창 2.4m' 는 그 크기로, '1.2m 창' 은 새로 달기
  const verb = v || (has('MORE') || c.count ? (c.amount && !c.amount.vague ? 'grow' : 'add') : has('SMALL') ? T.find(t => t.k === 'SMALL').v : sized ? 'grow' : R.length && (c.amount?.abs || (c.amount && c.axis)) ? 'change' : '');
  if (!v && (verb === 'change' || sized)) c.amount.abs = true;
  if (has('NEG')) return say('keep'); if (has('UNDO')) return say('undo'); if (has('Q')) return say('question'); if (none && !(has('OUT') && has('D')) && !(R.length && ['grow', 'shrink'].includes(verb))) return say('none', { why: none.why });
  if (first === 'flip' || (has('HOUSE') && v === 'swap')) return say('flip', { how: c.axis === 'y' || /상하|위아래/.test(raw) ? 'y' : 'x' }); if (v === 'rotate') return say('rotate', { turns: /180|백팔십|반바퀴|거꾸로/.test(raw) ? 2 : /왼|반시계|270/.test(raw) ? 3 : 1 });
  const vk = verb === 'raise' ? 'grow' : verb === 'lower' ? 'shrink' : verb, rooms = R.map(ref);
  if (has('CEIL') && ['grow', 'shrink', 'change', ''].includes(vk)) return say('ceiling', { dir: vk === 'shrink' ? -1 : 1 }); if (has('ROOF')) return st || /평평|평지붕/.test(raw) ? say('roof', { style: STYLE((st || { t: '평평' }).t) }) : say('none', { why: '지붕은 박공, 외쪽, 모임, 평지붕 중에 골라 말해. 경사와 처마는 집 전체 탭에서 고쳐.' });
  if (has('VIEW')) return say('view'); if (has('UP') && ['add', 'change', 'raise', ''].includes(verb)) return say('upstairs', { floor: /5|오\s*층/.test(raw) ? 4 : /4|사\s*층/.test(raw) ? 3 : /3|삼/.test(raw) ? 2 : 1 });
  if (has('F') && !R.length && !has('W') && !has('D')) { if (['add', 'raise', 'change'].includes(verb) || (verb === 'grow' && /늘/.test(raw))) return say('upstairs'); if (verb === 'del') return say('dropfloor'); if (['grow', 'shrink'].includes(verb)) return say('scale', { dir: verb === 'grow' ? 1 : -1 }); }
  if (/문턱/.test(raw)) return say('none', { why: '문턱 높이는 도면에 안 적혀. 문을 주문할 때 2cm 이하로 말해.' });
  const pick = rooms.length ? rooms : last || [];
  if (has('NAME')) { const s = raw.replace(/^.*?이름(을|를|은)?/, '').replace(/(이?라고|으로|로)?(바꿔|바꾸|변경|해|하|지어|불러).*$/, ''); return say('rename', { rooms: rooms.slice(0, 1), name: s }); }
  /* 창 */
  if (has('W')) { const big = /통창/.test(raw) ? 'full' : has('BIG') || (vk === 'grow' && V.length > 1 && v === 'add') ? 'big' : '', op = v === 'add' || v === 'open' || (!vk && !st) ? 'add' : vk === 'grow' ? 'grow' : vk === 'shrink' ? 'shrink' : vk === 'del' || vk === 'block' ? 'del' : vk === 'move' ? 'move' : 'change'; return say('window', { act: op, rooms: pick, style: st && STYLE(st.t), big, tall, all: has('ALL') }); }
  /* 문 */
  if (has('D')) { const w = T.find(t => t.k === 'D').t, op = has('REV') ? 'turn' : vk === 'add' || !vk && !st || v === 'open' ? 'add' : vk === 'grow' ? 'grow' : vk === 'shrink' ? 'shrink' : vk === 'del' || vk === 'block' ? 'del' : vk === 'move' ? 'move' : 'change'; return say('door', { act: op, rooms: w === '현관문' && !rooms.length ? [] : pick, front: w === '현관문', mid: w === '중문', out: has('OUT') || w === '현관문', style: st && STYLE(st.t), tall, flipIn: /안으로|밖으로|바깥으로/.test(raw), all: has('ALL') }); }
  if (has('REV')) return say('flip', { how: 'x' });
  if (has('WALL') || has('between')) { if (rooms.length === 2 && ['del', 'open', 'merge'].includes(verb)) return say('open', { rooms }); if (rooms.length === 2 && ['block', 'add', 'split'].includes(verb)) return say('block', { rooms }); if (has('WALL') && ['del', 'open'].includes(verb)) return say('open', { rooms: pick }); }
  if (has('HOUSE') && !rooms.length) { if (['grow', 'shrink', 'change'].includes(vk)) return say('scale', { dir: vk === 'shrink' ? -1 : 1 }); if (v === 'move') return c.face ? say('none', { why: '집 자리는 땅·법규 화면에서 끌어서 옮겨.' }) : say('center'); }
  const side = R.filter(t => t.next?.k === 'side'), to = R.filter(t => t.next?.k === 'to'), host = R.filter(t => ['at', 'near', 'between', 'side'].includes(t.next?.k)), main = R.filter(t => !host.includes(t) && !to.includes(t));
  if (c.count && T[T.findIndex(t => t.k === 'N') + 1]?.k === 'to' && rooms.length === 1 && vk !== 'split') return say('count', { rooms });
  if (c.count && ['grow', 'shrink'].includes(vk) && rooms.length === 1 && !c.amount) return vk === 'grow' ? say('add', { rooms, hosts: [] }) : say('remove', { rooms });
  if (['grow', 'shrink'].includes(vk)) { const t = side.length && R.length > side.length ? R.filter(t => !side.includes(t)).map(ref) : pick; const size = T.find(t => t.k === 'SIZE'); return say('resize', { rooms: t, dir: vk === 'grow' ? 1 : -1, toward: side.length && R.length > side.length ? ref(side[0]) : null, size: size && [+size.m[1] * 1000, +size.m[2] * 1000] }); }
  if (vk === 'del') return say('remove', { rooms: pick, all: has('ALL') }); if (vk === 'open' || (vk === 'merge' && rooms.length < 2)) return say('open', { rooms: pick }); if (vk === 'merge') return say('merge', { rooms }); if (vk === 'block') return say('block', { rooms: pick }); if (vk === 'split') return say('split', { rooms: pick });
  if (vk === 'swap') return rooms.length === 1 && last?.length === 1 ? say('swap', { rooms: [...last, ...rooms] }) : say('swap', { rooms });
  if (vk === 'move') { const t = R.filter(t => t.next?.k === 'near' || t.next?.k === 'side' || t.next?.k === 'to'), m = R.filter(q => !t.includes(q)); return rooms.length === 2 && !t.length && !c.face ? say('swap', { rooms }) : say('move', { rooms: m.length ? m.map(ref) : last || [], near: t[0] && ref(t[0]) }); }
  if (vk === 'change') { if (rooms.length === 2 && !to.length) return say('swap', { rooms }); if (to.length && R.length > 1) return say('retype', { rooms: R.filter(t => t !== to[0]).map(ref), to: ref(to[0]) }); if (to.length === 1 && last?.length) return say('retype', { rooms: last, to: ref(to[0]) }); if (rooms.length === 1 && c.amount?.abs) return say('resize', { rooms, dir: 1, any: true, toward: null });
    const X = T.filter(t => t.k === 'X').map(t => t.t).join(''); if (rooms.length === 1 && X && has('to')) return say('rename', { rooms, name: raw.slice(R[0].t.length).replace(/^(을|를|은|는|도)/, '').replace(/(으로|로)(바꿔|바꾸|변경|해|하|써|만들|쓰).*$/, ''), soft: true }); }
  if (vk === 'add') { if (rooms.length) { const X = T.filter(t => t.k === 'X').map(t => t.t).join(''); if (!main.length && !to.length && X) return say('none', { why: `'${X}'${/[가-힣]$/.test(X) && (X.charCodeAt(X.length - 1) - 0xac00) % 28 ? '은' : '는'} 아직 못 넣어. 방, 문, 창만 말로 넣을 수 있어` }); const o = main.at(-1) || R.at(-1), size = T.find(t => t.k === 'SIZE'); return say('add', { rooms: [ref(o)], hosts: R.filter(t => t !== o).map(ref), size: size && [+size.m[1] * 1000, +size.m[2] * 1000], big: has('BIG') }); } }
  return say('unknown', { rooms });
}
/** → {cmds:[명령], fixed:[고쳐 읽은 오타]} */
export function readTalk(text, names = []) {
  const { text: t, fixed } = fixTypos(text, names), T = lex(t, names), parts = []; let cur = [];
  T.forEach((q, i) => { cur.push(q); if (q.k === 'NEG') { parts.push(cur); cur = []; return; } if (q.k !== 'V') return; const rest = T.slice(i + 1), n = rest.findIndex(z => !['END', 'and'].includes(z.k)), nx = rest[n]; // '크게 해', '없애 줘' 처럼 이어지는 말은 한 도막
    if (nx?.k === 'NEG' || nx?.k === 'Q' && !rest.slice(n + 1).some(z => z.k === 'V')) return; if (nx?.k === 'V' && n === 0 && /게$|하나로|^넓은|^있/.test(q.t)) return; if (q.v === 'swap' || nx) { parts.push(cur); cur = []; } });
  if (cur.length) parts.push(cur);
  const meaty = p => p.some(t => !['END', 'and', 'X', 'MORE', 'to'].includes(t.k)), out = []; for (const p of parts) { // 움직임말 뒤에 붙은 크기 말('넓혀 줘 1m로')은 앞 도막으로
    const add = p.every(t => ['A', 'DEG', 'END', 'and', 'to', 'FACE', 'side', 'MORE', 'AX'].includes(t.k)); if (out.length && add) { const v = out.at(-1), k = v.findIndex(t => t.k === 'V'); v.splice(k, 0, ...p); } else if (meaty(p) || p.some(t => t.k === 'X')) out.push(p); }
  // 움직임말 없는 도막 안의 쉼표·'하고'는 나열이다. '안방, 거실 넓혀'는 한 도막으로 남는다
  let last = null; const cmds = []; for (const p of out) { if (!p.some(t => !['END', 'and', 'to', 'at'].includes(t.k))) continue; const only = p.every(t => ['X', 'END', 'and', 'to', 'at', 'MORE', 'of'].includes(t.k)); const c = only ? { op: 'unknown', raw: p.map(t => t.t).join(''), rooms: [] } : clause(p, last); cmds.push(c); if (c.rooms?.length) last = c.rooms; }
  return { cmds, fixed };
}
