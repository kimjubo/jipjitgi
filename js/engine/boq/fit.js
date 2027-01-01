// 창호·단열·외장, 전기·설비, 내장·마감, 외부 물량. m=measure() 결과, add=품목 등록 함수(boq.js)
import { systemLayers, roofInsul } from '../../core/model.js';
import { num } from '../boq.js';
import { UNDER_SLAB } from './shell.js';
import { heatModel } from '../../drawings/sys/pipe.js';
const BATH = '위생도기상';
const sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
const names = a => { const c = {}; a.forEach(o => { const k = `${o.floor}${o.room ? ' ' + o.room : ''}`; c[k] = (c[k] || 0) + 1; }); return Object.entries(c).map(([k, n]) => n > 1 ? `${k} ${n}` : k).join(', '); };
/** 같은 종류·크기끼리 묶기 → [{key, style, w, h, n, area, list}] */
function groupOpen(m, list) {
  const g = new Map(), rn = id => m.rooms.find(r => r.id === id)?.name;
  list.forEach(o => { const k = `${o.style}-${o.w}x${o.h}`; if (!g.has(k)) g.set(k, { key: k.replace(/[\s·/]/g, ''), style: o.style, w: o.w, h: o.h, area: o.w * o.h / 1e6, list: [] }); g.get(k).list.push({ ...o, room: o.rooms.map(rn).find(Boolean) }); });
  return [...g.values()].sort((a, b) => b.area - a.area || a.key.localeCompare(b.key)).map(v => ({ ...v, n: v.list.length, where: names(v.list) }));
}

export function envelopeItems(m, add) {
  const S = 'window', G = '창호', W = '창호대리점';
  for (const g of groupOpen(m, m.windows)) {
    const fix = /고정|픽스/.test(g.style), slide = /미서기|미닫이|슬라이드/.test(g.style), rate = fix ? 270000 : slide ? 320000 : 460000, price = Math.round((rate * Math.max(0.6, g.area) + 60000) / 1000) * 1000;
    add('window-' + g.key, S, G, `${g.style} ${g.w}×${g.h}`, slide ? 'PVC 이중창, 22mm 로이복층×2, 에너지 1등급 수준' : 'PVC 시스템창, 로이 삼중유리 39~43mm급', '개', g.n, { price, labor: Math.round(35000 + 38000 * g.area), where: W, lead: 21,
      tip: '구멍 뚫린 뒤 실측하고 주문. 창틀은 구멍보다 사방 1~1.5cm 작게.' + (g.area > 4 ? ' 유리만 100kg 넘음(성인 2명 무게 이상). 크레인이나 흡착기 준비.' : ''), f: `${g.where} (장당 ${num(g.area, 2)}㎡)` });
  }
  for (const g of groupOpen(m, m.extDoors)) {
    const glass = /유리|폴딩|미서기|창/.test(g.style), util = !glass && m.extDoors.length > 1 && g.list.every(o => /다용도|보일러|창고/.test(o.room || ''));
    add('extdoor-' + g.key, S, '문', `${util ? '외부 단열문' : g.style} ${g.w}×${g.h}`, glass ? '시스템도어 로이 삼중' : '단열도어, 우레탄 충전, 도어록 별도', '개', g.n, { price: glass ? Math.round(620000 * g.area) : util ? 520000 : 1450000, labor: 180000, where: W, lead: 21, tip: '열관류율(숫자가 낮을수록 따뜻함) 시험성적서를 달라고 해.', f: g.where });
  }
  add('doorlock', S, '문', '디지털 도어록', '푸시풀형, 비상 열쇠 포함', '개', m.locks ?? m.extDoors.length, { price: 230000, labor: 50000, where: '온라인', lead: 3, f: m.cx ? `집 ${m.locks}채에 하나씩` : `바깥문 ${m.extDoors.length}개` });
  const op = m.openPeri, no = m.windows.length + m.extDoors.length;
  add('win-screen', S, G, '방충망', '창 세트 외 추가·교체분', '개', m.windows.filter(o => !/고정|픽스/.test(o.style)).length, { price: 38000, labor: 5000, where: W, lead: 21, tip: '창 견적에 이미 들어있으면 0원으로 고쳐.', f: '열리는 창 수' });
  add('win-foam', S, G, '창 둘레 우레탄폼', '저발포(창호용) 750ml', 'm', op, { waste: 10, per: 9, ou: '캔', price: 11500, labor: 1500, where: '철물점', lead: 1, tip: '일반 폼은 부풀어 창틀을 휘게 한다. 꼭 저발포로.', f: `창·문 ${no}개 둘레 ${num(op)}m` });
  add('win-tape', S, G, '창 플래싱 테이프', '부틸 100mm×25m', 'm', op, { waste: 15, per: 25, ou: '롤', price: 34000, labor: 1500, where: '온라인', lead: 4, tip: '붙이는 순서: 아래→옆→위. 거꾸로 하면 물이 들어온다.', f: `둘레 ${num(op)}m` });
  add('win-inner', S, G, '창 안쪽 기밀테이프', '실내측 방습형 75mm', 'm', op, { waste: 10, per: 25, ou: '롤', price: 38000, labor: 1200, where: '온라인', lead: 4, f: `둘레 ${num(op)}m` });
  add('win-sill', S, G, '창 밑 물끊기 후레싱', '알루미늄/강판 폭 200', 'm', sum(m.windows, o => o.w / 1000 + 0.1), { waste: 8, per: 3, ou: '본(3m)', price: 29000, labor: 7000, where: '지붕자재상', lead: 5, f: `창 ${m.windows.length}개 (폭+10cm)` });
  add('win-caulk', S, G, '외부 코킹', '변성실리콘 비오염 500ml', 'm', op, { waste: 15, per: 7, ou: '개', price: 8500, labor: 3500, where: '철물점', lead: 1, tip: '외벽엔 욕실용 실리콘 말고 변성실리콘. 백업재(스펀지 끈)를 먼저 넣어.', f: `창·문 둘레 ${num(op)}m` });

  // 단열
  const I = 'insul', D = '단열', IW = '단열재상', inner = m.q.extWallNet, ext = m.skin,  stud = m.wood || m.steel, layers = systemLayers(m.sys, m.site.climate), ri = roofInsul(m.sys, m.site.climate), eps = layers.find(l => /EPS|비드법/.test(l[0])), safe = m.cx && m.rc; // 여러 집·가게: 불에 잘 안 타는(준불연) 단열재로 본다. energy.js defaultLayers 와 같은 규칙
  if (stud) add('ins-wall-gw', I, D, '외벽 글라스울', 'R21 HD급 140mm, 16인치 폭', '㎡', inner, { waste: 5, per: 5.1, ou: '팩', price: 52000, labor: 4500, where: IW, lead: 5, tip: '구겨 넣으면 성능이 뚝. 스터드 사이에 꽉 차되 눌리지 않게.', f: `외벽(창 빼고 박공 더함) ${num(inner)}㎡` });
  if (eps) add('ins-wall-eps', I, D, '외벽 바깥 단열재', safe ? `준불연 단열재 ${eps[1]}T(열전도율 0.022 이하)` : `비드법 2종(회색) ${eps[1]}T`, '㎡', ext, { waste: 10, per: 1.08, ou: '장(0.6×1.8)', price: Math.round(eps[1] * (safe ? 225 : 118) / 100) * 100, labor: stud ? 7000 : 9500, where: IW, lead: 5, tip: safe ? '여러 집이 사는 건물은 바깥 단열재도 불에 잘 안 타야 해. 시험성적서와 현장 포장지를 맞춰 봐.' : '흰색(1종)과 회색(2종)은 다른 물건. 도면에 가등급이면 회색. 필요한 두께는 단열 검토 화면에서 확인.', f: `외벽(모서리·밑단 더함) ${num(ext)}㎡, 벽 구성표 두께 ${eps[1]}mm` });
  add('ins-fix', I, D, '단열재 고정 앙카·접착제', stud ? '와셔 스크류' : '단열재 전용 앙카+본드', '㎡', ext, { waste: 5, per: 10, ou: '봉지(10㎡분)', price: 14000, where: IW, lead: 3, f: `외벽 ${num(ext)}㎡, 6개/㎡` });
  const roofIn = sum(m.pitched, r => sum(r.rects, q => q.w * q.h) / 1e6 * Math.hypot(1, r.pitch)) + m.flatArea;
  if (stud) add('ins-roof-gw', I, D, '지붕 글라스울', 'R37 235mm, 16인치 폭', '㎡', roofIn, { waste: 5, per: 3.3, ou: '팩', price: 56000, labor: 5500, where: IW, lead: 5, tip: '단열재 위로 공기길 3cm 이상 남겨. 배플(공기길 판) 먼저.', f: `벽 안쪽 지붕 경사면 ${num(roofIn)}㎡(처마 제외)` });
  add('ins-roof-eps', I, D, '지붕 추가 단열재', stud ? `비드법 2종 ${ri}T` : '비드법 2종 110T×2겹', '㎡', roofIn * (stud ? 1 : 2), { waste: 10, per: 1.08, ou: '장(0.6×1.8)', price: stud ? Math.round(ri * 118 / 100) * 100 : 13000, labor: 6500, where: IW, lead: 5, tip: '지붕은 벽보다 두껍게. 법정 두께는 지역별로 달라 단열 검토 화면에서 확인.', f: `지붕 ${num(roofIn)}㎡${stud ? '' : '×2겹'}` });
  if (stud) add('ins-baffle', I, D, '지붕 통기 배플', '서까래 사이용', '㎡', roofIn, { waste: 5, per: 0.5, ou: '장', price: 2600, labor: 1200, where: IW, lead: 5, f: `${num(roofIn)}㎡÷0.5㎡` });
  const c = m.site.climate || '', ft = /중부1/.test(c) ? 150 : /중부2/.test(c) ? 130 : /제주/.test(c) ? 70 : 100;
  const over = 70, under = UNDER_SLAB * 1000, uA = Math.max(0, m.slabOut - m.P * 0.45), extra = Math.max(0, ft - over - under);
  add('ins-floor-under', I, D, '기초판 밑 단열재', `압출법 가등급 ${under + extra}T`, '㎡', uA, { waste: 8, per: 1.62, ou: '장(0.9×1.8)', price: (under + extra) * 340, labor: 3500, where: IW, lead: 5, tip: '콘크리트 붓기 전에 깐다. 압출법(분홍판)만. 발로 밟아 덜컹거리면 바닥부터 다시 골라.', f: `기초판에서 둘레 벽 자리를 뺀 ${num(uA)}㎡, 상세도 D-101 두께` });
  add('ins-floor', I, D, '1층 방바닥 단열재', /중부1/.test(c) ? `경질우레탄 보드 ${over}T(열전도율 0.023 이하)` : `압출법 가등급 ${over}T`, '㎡', m.A, { waste: 10, per: 1.62, ou: '장(0.9×1.8)', price: over * (/중부1/.test(c) ? 620 : 340), labor: 4500, where: IW, lead: 5, tip: '온수관 밑 단열재가 바닥 단열의 60% 이상을 맡아야 한다(에너지절약설계기준 제6조). 얇거나 약한 것으로 바꾸지 마.', f: `1층 바닥 ${num(m.A)}㎡, 기초판 밑과 합쳐 ${over + under + extra}mm(${c || '남부'} 가정 최소 ${ft}mm)` });
  add('ins-edge', I, D, '바닥 측면 완충재', '발포 PE 10T×150', 'm', sum(m.rooms, r => r.peri), { waste: 10, per: 50, ou: '롤', price: 17000, labor: 500, where: IW, lead: 3, tip: '방바닥 몰탈이 벽에 붙지 않게 하는 띠. 층간소음과 균열을 줄인다.', f: `방 둘레 합 ${num(sum(m.rooms, r => r.peri))}m` });
  if (stud) {
    const net = ext;
    add('ins-wrb', I, '방습·기밀', '투습방수지', '투습형 1.5×50m', '㎡', net, { waste: 15, per: 75, ou: '롤', price: 98000, labor: 1500, where: '온라인', lead: 4, tip: '물은 막고 수증기는 내보내는 종이. 글자 있는 쪽이 바깥.', f: `외벽 ${num(ext)}㎡, 겹침 15cm` });
    add('ins-wrb-tape', I, '방습·기밀', '투습방수지 테이프', '60mm×25m', 'm', net / 1.5 + net / 10, { waste: 10, per: 25, ou: '롤', price: 24000, labor: 300, where: '온라인', lead: 4, f: `이음 길이=${num(net)}㎡÷1.5m+세로이음` });
  }
  const vb = inner + roofIn;
  add('ins-vapor', I, '방습·기밀', '실내 방습지', stud ? '가변형 투습 방습지 1.5×50m' : 'PE 0.1mm(지붕·벽 안쪽)', '㎡', stud ? vb : roofIn, { waste: 12, per: 75, ou: '롤', price: stud ? 128000 : 32000, labor: 1500, where: '온라인', lead: 5, tip: '단열재의 따뜻한 쪽(실내)에. 찢어진 곳은 바로 테이프.', f: stud ? `외벽 ${num(inner)}㎡+지붕 ${num(roofIn)}㎡` : `지붕 ${num(roofIn)}㎡` });
  add('ins-airtape', I, '방습·기밀', '기밀테이프', '60mm×25m, 이음·관통부', 'm', vb * 0.9, { waste: 5, per: 25, ou: '롤', price: 23000, labor: 300, where: '온라인', lead: 4, f: `${num(vb)}㎡×0.9m/㎡` });
  add('ins-foam', I, '방습·기밀', '틈새 우레탄폼', '750ml 건용', '캔', m.gross / 12, { price: 8500, labor: 9000, where: '철물점', lead: 1, f: `연면적 ${num(m.gross)}㎡÷12㎡/캔` });

  // 외장
  const X = 'exterior', XG = '외장', XW = '외장재상', fin = m.fin.ext || '', wf = /벽돌/.test(fin) || m.brick, st = /스타코|드라이비트|미장/.test(fin);
  if (stud && !st && !wf) {
    add('ext-batten', X, XG, '외벽 통기 쫄대', '방부 19×38 @406', 'm', ext / 0.406, { waste: 8, per: 3.6, ou: '본', price: 2400, labor: 900, where: '목자재상', lead: 5, tip: '외장재 뒤 공기길 2cm. 결로와 썩음을 막는다.', f: `외벽 ${num(ext)}㎡÷0.406m` });
    add('ext-bug', X, XG, '통기층 방충 스트립', '타공 L형', 'm', m.P + op / 2, { waste: 5, per: 2.5, ou: '본', price: 6500, labor: 1200, where: XW, lead: 5, f: `둘레 ${num(m.P)}m+창 위아래` });
  }
  const f = st ? { n: fin, s: '메쉬+베이스+탄성 마감', per: 1, ou: '㎡', p: 21000, l: 34000, w: 5, d: 5, t: '메쉬를 두 겹으로. 영상 5도 아래나 비 예보면 중단.' }
    : wf ? { n: /벽돌/.test(fin) ? fin : '치장벽돌', s: '190×90×57, 0.5B, 75장/㎡', per: 1 / 75, ou: '장', p: 680, l: 62000, w: 3, d: 14, t: '한 번에 같은 로트로 주문. 색이 다르면 줄무늬가 생긴다.' }
    : /징크|강판|금속|메탈|알루미늄/.test(fin) ? { n: fin, s: '0.5T 돌출이음', per: 1, ou: '㎡', p: 33000, l: 40000, w: 10, d: 10, t: '햇볕에 늘어난다. 고정 클립은 움직이는 형으로.' }
    : /세라믹/.test(fin) ? { n: fin, s: '16T 455×3030, 스타터·클립 포함', per: 1.378, ou: '장', p: 58000, l: 30000, w: 10, d: 10, t: '모서리재와 스타터를 같이 주문.' }
    : /목|우드|삼목|탄화|루나/.test(fin) ? { n: fin, s: '19T 채널형, 오일스테인', per: 1, ou: '㎡', p: 62000, l: 35000, w: 12, d: 7, t: '1~2년마다 오일을 다시 발라야 한다.' }
    : /석|돌|현무암|화강/.test(fin) ? { n: fin, s: '30T, 건식 앵글 시공', per: 1, ou: '㎡', p: 78000, l: 85000, w: 10, d: 14, t: '1㎡에 80kg 안팎. 구조계산에 무게를 넣어야 한다.' }
    : { n: fin || '시멘트사이딩', s: '8T 210×3600, 겹침 32mm', per: 0.178 * 3.6, ou: '장', p: 11500, l: 26000, w: 10, d: 7, t: '자른 면은 전용 페인트로 막아. 분진 마스크 필수(규산 가루).' };
  add('ext-finish', X, XG, '외장재 ' + f.n, f.s, '㎡', ext, { waste: f.w, per: f.per, ou: f.ou, price: f.p, labor: f.l, where: XW, lead: f.d, tip: f.t, f: `외벽(창 빼고 박공·모서리·밑단 더함) ${num(ext)}㎡` });
  if (st) { add('ext-mesh', X, XG, '유리섬유 메쉬', '145g/㎡ 이상 1×50m', '㎡', ext * 1.3, { waste: 10, per: 50, ou: '롤', price: 62000, labor: 1500, where: XW, lead: 4, f: `외벽 ${num(ext)}㎡, 1층·모서리 2겹 1.3배` }); add('ext-primer', X, XG, '스타코 프라이머', '18L', '㎡', ext, { waste: 5, per: 70, ou: '통', price: 65000, labor: 1500, where: XW, lead: 4 }); }
  if (wf) { add('ext-tie', X, XG, '벽돌 연결철물', '스테인리스 타이', '개', ext * 4, { waste: 5, per: 100, ou: '상자', price: 42000, where: XW, lead: 5, tip: '벽돌 벽이 떨어지지 않게 본체에 묶는 쇠. 지진 때 생명줄.', f: `외벽 ${num(ext)}㎡×4개/㎡` }); add('ext-brickmortar', X, XG, '치장벽돌 몰탈·줄눈', '레미탈 40kg', '포', ext * 1.15, { waste: 5, price: 7200, lead: 2, f: `${num(ext)}㎡×1.15포` });
    add('ext-angle', X, XG, '벽돌 받침 앵글', 'L-90×90×7 용융도금', 'm', m.P * (m.n - 1) + sum(m.extOpen, o => o.w / 1000 + 0.3), { waste: 5, price: 17500, labor: 12000, where: '철물점', lead: 6, f: `창·문 위${m.n > 1 ? '+층 사이 둘레' : ''}` }); }
  if (!st && !wf) { add('ext-corner', X, XG, '외장 모서리·창 둘레 몰딩', '알루미늄/시멘트 트림', 'm', m.corners * 2.9 + op, { waste: 8, per: 3, ou: '본(3m)', price: 13500, labor: 4500, where: XW, lead: 7, f: `모서리 ${m.corners}곳×2.9m+개구부 둘레 ${num(op)}m` });
    add('ext-screw', X, XG, '외장용 나사못', '스테인리스/도금 41mm', '㎡', ext, { per: 25, ou: '상자(500개)', price: 24000, where: '철물점', lead: 2, f: `${num(ext)}㎡×20개÷500` }); }
  add('ext-caulk', X, XG, '외장 이음 코킹', '변성실리콘 500ml', 'm', ext * 0.5, { waste: 10, per: 7, ou: '개', price: 8500, labor: 3000, where: '철물점', lead: 1, f: `외벽 ${num(ext)}㎡×0.5m` });
  add('ext-paint', X, XG, '외부 도장', '수성 외부용 18L, 2회(하단·보수)', '㎡', /시멘트사이딩/.test(f.n) ? ext : m.P * 0.4, { waste: 2, per: 45, ou: '통(18L)', price: 115000, labor: 7000, where: '페인트상', lead: 2, f: /시멘트사이딩/.test(f.n) ? `외벽 ${num(ext)}㎡ 2회, 45㎡/통` : `기초 노출면 ${num(m.P)}m×0.4m` });
  add('ext-base', X, XG, '하단 물끊기(스타터)', '알루미늄 PVC 겸용', 'm', m.P, { waste: 5, per: 2.5, ou: '본', price: 11000, labor: 2500, where: XW, lead: 5, tip: '외장재 끝은 땅에서 20cm 이상 띄워.', f: `둘레 ${num(m.P)}m` });
}

// 방별 전기 기준 [콘센트(2구), 스위치, 등, LAN/TV] — 배치 도면이 나오기 전 추정
const EL = { living: [5, 2, 6, 2], kitchen: [6, 1, 4, 0], bed: [4, 1, 1, 1], master: [4, 2, 2, 1], bath: [1, 1, 2, 0], entry: [1, 1, 1, 0], hall: [1, 2, 2, 0], dress: [1, 1, 1, 0], utility: [3, 1, 1, 0], study: [4, 1, 1, 1], stairs: [1, 2, 2, 0], lift: [0, 0, 0, 0], storage: [1, 1, 1, 0], boiler: [2, 1, 1, 0], etc: [2, 1, 1, 0] };
export function mepItems(m, add) {
  const S = 'mep', G = '전기', W = '전기자재상', cnt = i => sum(m.rooms, r => (EL[r.type] || EL.etc)[i]), U = m.units || 1, out = cnt(0) + 2 * U, sw = cnt(1), li = cnt(2), lan = cnt(3), pts = out + sw + li, heat = m.fin.heating || '';
  const elec = /전기보일러|전기/.test(heat), hp = /히트펌프|지열/.test(heat), oil = /기름|등유/.test(heat), gas = !elec && !hp && !oil, circ = Math.ceil(out / U / 8) + Math.ceil(li / U / 12) + 4 + (elec || hp ? 1 : 0);
  const many = U > 1 ? ` (집 ${U}채에 하나씩)` : '', pipe = pts * 6 + circ * 6 * U, wire = pipe * 3 * 1.05, w25 = wire * 0.7, w15 = wire * 0.3;
  add('el-panel', S, G, '세대 분전반', `매입형 ${circ + 4}회로, 주차단기 50A`, '면', U, { price: 260000, labor: 280000, where: W, lead: 5, tip: '여유 회로 4개 이상. 나중에 에어컨·전기차 붙일 자리.', f: `콘센트 ${Math.ceil(out / U / 8)}+전등 ${Math.ceil(li / U / 12)}+주방·세탁·에어컨·보일러 등 ${circ - Math.ceil(out / U / 8) - Math.ceil(li / U / 12)}=${circ}회로, 예비 4${many}` });
  add('el-breaker', S, G, '누전차단기', '20A/30A, 30mA', '개', circ * U, { price: 13500, where: W, lead: 2, f: `회로 ${circ * U}개마다 1개` });
  add('el-cd', S, G, '전선관', m.heavy ? '난연 CD관 16mm' : '난연 CD/플렉시블 16mm', 'm', pipe, { waste: 10, per: 100, ou: '롤(100m)', price: 32000, labor: 2600, where: W, lead: 2, tip: '방마다 빈 관 하나 더. 나중에 벽 안 뜯어도 된다.', f: `기구 ${pts}곳×6m+회로 ${circ * U}×6m=${num(pipe)}m` });
  add('el-wire25', S, G, '전선 2.5SQ', 'HFIX 3색(전원·중성·접지)', 'm', w25, { waste: 5, per: 300, ou: '롤(300m)', price: 175000, labor: 450, where: W, lead: 2, tip: '콘센트용. 접지선(초록)까지 세 가닥.', f: `전선관 ${num(pipe)}m×3가닥×여유 1.05의 70%` });
  add('el-wire15', S, G, '전선 1.5SQ', 'HFIX', 'm', w15, { waste: 5, per: 300, ou: '롤(300m)', price: 112000, labor: 400, where: W, lead: 2, tip: '전등용. 콘센트에 쓰면 과열 위험.', f: `나머지 30%` });
  add('el-wire4', S, G, '전선 4~6SQ', '인덕션·에어컨 전용', 'm', 60 * U + 20 * m.n + (elec || hp ? 40 * U : 0), { waste: 5, per: 100, ou: '롤(100m)', price: 185000, labor: 700, where: W, lead: 2, f: '주방·실외기 전용 회로 길이 가정' });
  add('el-box', S, G, '매입 박스', '스위치·콘센트·8각', '개', pts, { waste: 5, price: 900, labor: 9000, where: W, lead: 2, f: `콘센트 ${out}+스위치 ${sw}+등 ${li}` });
  add('el-outlet', S, G, '콘센트', '2구 접지형, 물 쓰는 곳은 방우형', '개', out, { price: 4800, labor: 9000, where: W, lead: 2, tip: '침대 양옆, 식탁 옆, 현관, 외부까지 생활 동선을 그려보고 늘려.', f: `방별 기준 합계 ${out - 2 * U}+외부 ${2 * U}` });
  add('el-switch', S, G, '스위치', '1~3구, 층계는 3로', '개', sw, { price: 6200, labor: 8000, where: W, lead: 2, f: '방 종류별 기준 합계' });
  add('el-light', S, G, 'LED 조명', '매입등·방등 KS/KC', '개', li, { price: 34000, labor: 16000, where: '온라인', lead: 4, tip: '거실·침실은 전구색(3000K), 주방은 주백색(4000K).', f: '방 종류별 기준 합계' });
  add('el-lan', S, G, '통신선·단자', 'CAT6 305m, 단자·허브함 포함', 'm', lan * 20 + 30 * U, { waste: 5, per: 305, ou: '롤', price: 145000, labor: 900, where: W, lead: 3, f: `단자 ${lan}곳×20m+인입 ${30 * U}m` });
  add('el-lanout', S, G, 'LAN·TV 수구', 'CAT6', '개', lan, { price: 9500, labor: 12000, where: W, lead: 3 });
  add('el-smoke', S, G, '단독경보형 감지기', '연기식, 10년 배터리', '개', m.rooms.filter(r => !['bath', 'dress', 'storage', 'void', 'lift'].includes(r.type)).length, { price: 12500, labor: 5000, where: '온라인', lead: 3, tip: '신축 주택은 소화기와 감지기 설치가 의무. 방마다 하나씩.', f: '욕실·드레스룸·창고 뺀 방마다 1개' });
  add('el-ground', S, G, '접지 공사', '접지봉 1.8m, GV 16SQ', '식', 1, { price: 95000, labor: 180000, where: W, lead: 2, tip: '기초 되메우기 전에 묻어.' });
  if (!m.cx) add('el-service', S, G, '한전 인입·계량기함', '계약전력 ' + (elec || hp ? '10' : '5') + 'kW 가정, 불입금·검사 별도 확인', '식', 1, { price: elec || hp ? 1100000 : 650000, labor: 550000, where: '전기공사업체', lead: 21, tip: '면허업체만 가능. 전봇대가 멀면 비용이 크게 뛴다.' });
  add('el-ac', S, G, '에어컨 매립배관', '동관 6.35/9.52+드레인', '곳', m.by('living', 'bed', 'master', 'study').length, { price: 135000, labor: 130000, where: '온라인', lead: 4, tip: '석고보드 치기 전에. 배수관 기울기 확인.', f: '거실·침실마다 1곳' });
  add('el-fan', S, '환기', '욕실·다용도실 환풍기', '역류방지 댐퍼, Ø100 배관 포함', '개', m.wets.filter(r => r.type !== 'boiler').length, { price: 78000, labor: 45000, where: '온라인', lead: 3, f: `물 쓰는 방 ${m.wets.filter(r => r.type !== 'boiler').length}곳` });
  add('el-erv', S, '환기', '열회수 환기장치', '150~250㎥/h, 배관·디퓨저', '식', U, { price: 1900000, labor: 900000, where: '환기설비업체', lead: 14, tip: '기밀을 잘한 집일수록 필요. 필터 값도 확인. 안 쓸 거면 단가 0원으로.' });
  // 설비
  const P = '급배수', PW = '배관자재상', nb = m.baths.length, nu = m.by('utility').length, nk = Math.max(U, m.by('kitchen').length), wp = nb * 3 + nk + nu * 2 + 1, hot = nb * 2 + nk + nu, run = wp * 9 + (m.riser ?? 25 * (m.n - 1)), hrun = hot * 9 + (m.riser ?? 20 * (m.n - 1)), low = m.wets.filter(r => r.type !== 'boiler').length + nk;
  add('pl-cold', S, P, '급수관(찬물)', 'PB/XL 15A, 연결부속 포함', 'm', run, { waste: 5, per: 50, ou: '롤(50m)', price: 68000, labor: 4200, where: PW, lead: 2, tip: '벽 속에 이음매를 두지 마. 분배기에서 한 줄로.', f: `수도 꼭지점 ${wp}곳×9m${m.n > 1 ? '+층간' : ''}=${num(run)}m` });
  add('pl-hot', S, P, '급탕관(더운물)', 'PB/XL 15A+보온재', 'm', hrun, { waste: 5, per: 50, ou: '롤(50m)', price: 78000, labor: 4500, where: PW, lead: 2, f: `더운물 ${hot}곳×9m=${num(hrun)}m` });
  add('pl-manifold', S, P, '급수·급탕 분배기', `황동 ${Math.max(Math.ceil(wp / U), 6)}구`, '세트', U, { price: 190000, labor: 110000, where: PW, lead: 3 });
  add('pl-fit', S, P, '벽붙이 엘보·부속', '15A 수도꼭지 소켓', '개', wp + hot, { waste: 5, price: 5500, labor: 7000, where: PW, lead: 2, f: `찬물 ${wp}+더운물 ${hot}` });
  add('pl-pvc100', S, P, '오수관', 'PVC VG1 Ø100', 'm', nb * 5 + 12 + 3 * (m.n - 1), { waste: 5, per: 4, ou: '본(4m)', price: 25000, labor: 12000, where: PW, lead: 2, tip: '기울기 1/100~1/50. 너무 급하면 물만 빠지고 찌꺼기가 남는다.', f: `욕실 ${nb}곳×5m+외부 연결 12m` });
  add('pl-pvc75', S, P, '배수관', 'PVC VG1 Ø50~75', 'm', low * 6 + 8, { waste: 5, per: 4, ou: '본(4m)', price: 14500, labor: 10000, where: PW, lead: 2, f: `배수 있는 곳 ${low}×6m+8m` });
  add('pl-pvcfit', S, P, 'PVC 엘보·Y관·본드', 'DTS/VG1', '식', low, { price: 65000, labor: 0, where: PW, lead: 2, f: `배수 있는 곳 ${low}마다 1식` });
  add('pl-vent', S, P, '통기관', 'PVC Ø75, 지붕·외벽 배출', 'm', 7 + 3 * m.n, { waste: 5, per: 4, ou: '본(4m)', price: 14500, labor: 9000, where: PW, lead: 2, tip: '없으면 물 내릴 때 꾸룩거리고 하수 냄새가 올라온다.', f: `수직·수평 ${7 + 3 * m.n}m` });
  add('pl-drain', S, P, '바닥 배수구(트랩)', '스테인리스 100각, 냄새 차단', '개', nb * 2 + nu + m.by('boiler').length, { price: 24000, labor: 18000, where: PW, lead: 2, f: `욕실 ${nb}×2+다용도실 ${nu}+보일러실 ${m.by('boiler').length}` });
  add('pl-insul', S, P, '배관 보온재', '발포 PE 15A용', 'm', run + hrun, { waste: 5, per: 2, ou: '본(2m)', price: 1300, labor: 500, where: PW, lead: 2, f: `급수 ${num(run)}+급탕 ${num(hrun)}m` });
  const H = '난방', hf = m.heatFloor, HM = m.loops ? null : heatModel(m.project, m.d), per = m.perUnit || HM.map(h => h.loops.length), loops = per.reduce((a, b) => a + b, 0), hl = m.loops ? m.loops.reduce((s, l) => s + l.len, 0) / 1000 : HM.flatMap(h => h.loops).reduce((s, l) => s + l.len, 0) / 1000; // 난방 도면 M-103과 같은 계산
  add('ht-pipe', S, H, '온수난방관', 'PE-Xa/PE-RT 15A, 간격 20cm', 'm', hl, { waste: 5, per: 200, ou: '롤(200m)', price: 118000, labor: 1100, where: PW, lead: 3, tip: '한 구역 80m 안쪽으로. 몰탈 덮기 전 수압시험 사진 필수.', f: m.cx ? `집 안 ${loops}개 회로 길이 합(집마다 분배기, 왕복 포함)=${num(hl)}m. 가게·공용은 뺌` : `난방 도면 M-103의 ${loops}개 회로 길이 합(분배기 왕복 포함)=${num(hl)}m` });
  add('ht-manifold', S, H, '온수분배기', `${m.cx ? [...new Set(per)].sort((a, b) => a - b).join('·') : per.join('구+')}구, 유량계·자동밸브`, '세트', per.length, { price: 210000 + Math.round(32000 * loops / (per.length || 1)), labor: 160000, where: PW, lead: 5, f: `난방 도면 M-103 회로 ${loops}개(한 회로 80m 이하), ${m.cx ? '집마다 층마다' : '층마다'} 1세트` });
  add('ht-clip', S, H, '난방관 고정핀·메쉬', '와이어메쉬 #8 150×150', '㎡', hf, { waste: 10, per: 3.24, ou: '장(1.8×1.8)', price: 9500, labor: 2500, where: '건재상', lead: 2, f: `${num(hf)}㎡` });
  add('ht-thermo', S, H, '방별 온도조절기', '유선/무선', '개', m.by('living', 'bed', 'master', 'study').length, { price: 62000, labor: 20000, where: PW, lead: 4 });
  add('ht-boiler', S, H, hp ? '히트펌프(온수난방)' : elec ? '전기보일러' : oil ? '기름보일러' : '가스보일러(콘덴싱)', hp ? '공기열 9~12kW, 축열탱크' : elec ? '15~20kW' : `${m.gross / U > 130 ? '30,000' : '20,000'}kcal/h급, 친환경 1종`, '대', U, { price: hp ? 8500000 : elec ? 1150000 : oil ? 980000 : 920000, labor: hp ? 1500000 : 320000, where: hp ? '냉난방설비업체' : '보일러대리점', lead: hp ? 30 : 5, tip: gas ? '가스 연결은 자격자만. 일산화탄소 경보기 같이 설치.' : '용량은 난방부하 계산 후 확정.', f: '용량은 연면적 기준 가정, 난방부하로 확인' + many });
  if (gas) { add('ht-gas', S, H, '가스 배관·계량기', m.cx ? '집마다 계량기, 도시가스 인입 별도' : 'LPG 용기 2개/도시가스 인입 별도', '식', U, { price: 480000, labor: 550000, where: '가스시공업체', lead: 10, tip: '가스는 면허업체만. 도시가스 인입비는 거리로 달라지니 도시가스사에 문의.' }); add('ht-co', S, H, '일산화탄소 경보기', 'KFI 인증', '개', U, { price: 42000, where: '온라인', lead: 3 }); }
  if (oil) add('ht-tank', S, H, '기름탱크', '400L, 방유턱', '개', U, { price: 330000, labor: 120000, where: '보일러대리점', lead: 5 });
  // 위생도기
  const B = '위생기구', BW = '위생도기상';
  add('sn-toilet', 'finish', B, '양변기', '원피스/투피스, 절수 1등급', '개', nb, { price: 240000, labor: 75000, where: BW, lead: 5, tip: '벽에서 배수구 중심까지 거리(보통 30cm)를 재고 주문.', f: `욕실 ${nb}곳` });
  add('sn-basin', 'finish', B, '세면대', '반다리형, 폽업·트랩 포함', '개', nb, { price: 135000, labor: 65000, where: BW, lead: 5, f: `욕실 ${nb}곳` });
  add('sn-basinfaucet', 'finish', B, '세면 수전', '원홀, KC 위생안전', '개', nb, { price: 68000, labor: 15000, where: BW, lead: 3, f: `욕실 ${nb}곳` });
  add('sn-shower', 'finish', B, '샤워 수전', '해바라기형/선반형', '개', nb, { price: 145000, labor: 35000, where: BW, lead: 3, f: `욕실 ${nb}곳` });
  add('sn-partition', 'finish', B, '샤워 유리 칸막이', '강화유리 8T', '개', nb, { price: 210000, labor: 90000, where: BW, lead: 10, tip: '타일 붙인 뒤 실측하고 주문.', f: `욕실 ${nb}곳` });
  add('sn-cabinet', 'finish', B, '욕실장·거울', '폭 800~1200', '개', nb, { price: 165000, labor: 45000, where: BW, lead: 7, f: `욕실 ${nb}곳` });
  add('sn-acc', 'finish', B, '수건걸이·휴지걸이·선반', '스테인리스 304', '세트', nb, { price: 58000, labor: 25000, where: '온라인', lead: 3, f: `욕실 ${nb}곳` });
  add('sn-util', 'finish', B, '세탁·청소용 수전', '벽붙이', '개', nu + 1, { price: 26000, labor: 15000, where: BW, lead: 2, f: `다용도실 ${nu}+외부 1(겨울엔 부동전)` });
}

export function interiorItems(m, add) {
  const S = 'interior', D = '석고·목공', two = m.sys !== '조적', wallF = Math.max(0, m.q.intWallFace - m.bathWall), W = '건재상', stud = m.wood || m.steel;
  const extFace = sum(m.floors, f => sum(f.walls.filter(w => w.ext), w => w.len / 1000 * f.ceiling / 1000 - sum(w.openings, o => o.w * o.h) / 1e6)), ply = m.brick ? extFace : stud ? wallF * 2 : wallF + extFace;
  add('dw-wall', S, D, '벽 석고보드', '9.5T 900×1800, KS', '㎡', ply, { waste: 5, per: 1.62, ou: '장', price: 4600, labor: 4200, where: W, lead: 2, tip: '두 겹이면 이음매를 어긋나게. 현장 도착 날 비 오면 받지 마.', f: m.brick ? `바깥벽 안쪽 ${num(extFace)}㎡×1겹` : stud ? `욕실 뺀 벽면 ${num(wallF)}㎡×2겹` : `벽면 ${num(wallF)}㎡×1겹+바깥벽 추가 1겹 ${num(extFace)}㎡` });
  add('dw-ceil', S, D, '천장 석고보드', '9.5T 900×1800', '㎡', (m.ceil - sum(m.baths, r => r.net)) * 2, { waste: 5, per: 1.62, ou: '장', price: 4600, labor: 6500, where: W, lead: 2, f: `욕실 뺀 천장 ${num(m.ceil - sum(m.baths, r => r.net))}㎡×2겹` });
  if (stud) add('dw-wet', S, D, '욕실 방수석고보드', '12.5T 방수형+시멘트보드', '㎡', m.bathWall * 2, { waste: 8, per: 1.62, ou: '장', price: 10500, labor: 5500, where: W, lead: 3, tip: '일반 석고보드는 물 먹으면 무너진다. 욕실은 초록색 방수형.', f: `욕실 벽 ${num(m.bathWall)}㎡×2겹` });
  add('dw-stick', S, D, '천장·벽 바탕 각재', '한치각 30×30×3.6m', 'm', m.ceil / 0.3 * 1.15 + (stud ? 0 : extFace / 0.45), { waste: 8, per: 3.6 * 12, ou: '단(12개)', price: 24000, labor: 1500, where: '목자재상', lead: 3, f: `천장 ${num(m.ceil)}㎡÷0.3m×1.15${stud ? '' : '+바깥벽 상 @450'}` });
  add('dw-screw', S, D, '석고 나사못·타카핀', '3.5×32, F30', '㎡', ply + m.ceil * 2, { per: 40, ou: '상자', price: 11000, where: '철물점', lead: 1, f: `석고보드 ${num(ply + m.ceil * 2)}㎡÷40㎡` });
  add('dw-joint', S, D, '조인트 테이프·퍼티', '메쉬테이프+핸디코트', '㎡', wallF + m.ceil, { per: 30, ou: '통(25kg)', price: 21000, labor: 3500, where: W, lead: 1, f: `벽 ${num(wallF)}+천장 ${num(m.ceil)}㎡` });
  add('dw-bond', S, D, '목공용 본드·우레탄본드', '작업용', '㎡', m.gross, { per: 25, ou: '통', price: 14000, where: '철물점', lead: 1, f: `연면적 ${num(m.gross)}㎡÷25㎡` });
  if (m.brick) add('dw-plaster', S, D, '벽 미장 몰탈', '레미탈 40kg, 15mm', '포', Math.max(0, wallF - extFace) * 0.75, { waste: 5, price: 6300, labor: 14000, where: W, lead: 2, f: `내벽면 ${num(Math.max(0, wallF - extFace))}㎡×0.75포/㎡` });
  const F = '바닥 온돌층', hf = m.ceil, mortar = hf * 0.05, up = m.heavy ? sum(m.rooms.filter(r => r.fi > 0 && !['stairs', 'lift'].includes(r.type)), r => r.net) : 0, light = up * 0.04; // 1층은 단열재 위에 바로 방통, 뼈대집 윗층은 무게 때문에 안 넣음(도면 층 구성과 같음)
  add('fl-light', S, F, '기포 콘크리트', '0.5품, 두께 4cm', '㎥', light, { waste: 5, price: 72000, labor: 95000, where: '방통업체', lead: 7, tip: '단열재 위를 평평하게 하고 배관을 받치는 가벼운 층.', f: `윗층 바닥 ${num(up)}㎡×0.04m` });
  add('fl-mortar', S, F, '방통 몰탈', '바닥용 몰탈, 두께 5cm', '㎥', mortar, { waste: 3, price: 135000, labor: 130000, where: '방통업체', lead: 7, tip: '방통=난방관 위에 몰탈 부어 방바닥 만드는 일. 3일은 밟지 말고 3주는 마루 깔지 마.', f: `바닥 ${num(hf)}㎡×0.05m, 1㎥당 자재비` });
  if (m.upper.length) add('fl-noise', S, F, '윗층 완충재', 'EVA/EPP 30T', '㎡', m.upperArea, { waste: 5, price: 9800, labor: 2500, where: '단열재상', lead: 5, f: `윗층 바닥 ${num(m.upperArea)}㎡` });
  // 방수
  const V = '방수', wf = sum(m.wets, r => r.net), wp = sum(m.baths, r => r.peri * 1.8) + sum(m.wets.filter(r => r.type !== 'bath'), r => r.peri * 0.3);
  add('wp-coat', S, V, '욕실 도막방수제', '탄성 시멘트계 2회', '㎡', wf + wp, { waste: 5, per: 8, ou: '세트(20kg)', price: 48000, labor: 16000, where: '방수자재상', lead: 3, tip: '샤워 쪽 벽은 1.8m 이상 올려. 물 채우고 48시간 새는지 확인한 뒤 타일.', f: `물 쓰는 바닥 ${num(wf)}㎡+욕실 벽 1.8m·다용도실 벽 0.3m ${num(wp)}㎡` });
  add('wp-band', S, V, '방수 보강 부직포·코너밴드', '폭 120', 'm', sum(m.wets, r => r.peri + 4 * 1.8), { waste: 10, per: 10, ou: '롤', price: 17000, labor: 1500, where: '방수자재상', lead: 3, f: '바닥·벽 만나는 선+모서리' });
  add('wp-slope', S, V, '욕실 바닥 물매 몰탈', '레미탈 40kg', '포', wf * 2.2, { waste: 5, price: 6300, labor: 9000, where: W, lead: 2, f: `${num(wf)}㎡×4.5cm` });
  // 마감
  const X = 'finish', T = '타일', TW = '타일상', bf = sum(m.baths, r => r.net), entry = sum(m.by('entry'), r => r.net), uf = wf - bf;
  add('tl-bathwall', X, T, '욕실 벽타일', '도기질 300×600', '㎡', m.bathWall, { waste: 8, per: 1.44, ou: '박스', price: 30000, labor: 38000, where: TW, lead: 5, tip: '같은 생산번호로 한 번에. 남은 1박스는 보관.', f: `욕실 ${m.baths.length}곳 벽 ${num(m.bathWall)}㎡(문·창 뺌)` });
  add('tl-bathfloor', X, T, '욕실 바닥타일', '자기질 300각 미끄럼방지', '㎡', bf, { waste: 10, per: 1.44, ou: '박스', price: 33000, labor: 42000, where: TW, lead: 5, tip: '벽타일을 바닥에 쓰면 깨지고 미끄럽다.', f: `욕실 안목 바닥 ${num(bf)}㎡` });
  add('tl-utility', X, T, '현관·다용도실 바닥타일', '포세린 600각/300각', '㎡', entry + uf, { waste: 10, per: 1.44, ou: '박스', price: 36000, labor: 42000, where: TW, lead: 5, f: `현관 ${num(entry)}㎡+다용도·보일러실 ${num(uf)}㎡` });
  const nk = m.kitchens ? m.units : m.kitchen ? 1 : 0, kw = m.kitchens ? sum(m.kitchens, v => v) : m.kitchen ? Math.min(3.6, Math.max(m.kitchen.nw, m.kitchen.nh)) : 0;
  add('tl-kitchen', X, T, '주방 벽타일', '상판 위 60cm', '㎡', kw * 0.7, { waste: 12, per: 1, ou: '박스', price: 32000, labor: 45000, where: TW, lead: 5, f: `싱크 ${num(kw)}m×0.7m` });
  const ta = m.bathWall + wf + entry + kw * 0.7;
  add('tl-bond', X, T, '타일 접착제', '압착시멘트/에폭시 20kg', '㎡', ta, { waste: 5, per: 4.5, ou: '포', price: 14500, where: TW, lead: 2, f: `타일 ${num(ta)}㎡÷4.5㎡/포` });
  add('tl-grout', X, T, '줄눈재·코너비드', '항균 줄눈 3kg', '㎡', ta, { waste: 5, per: 8, ou: '봉지', price: 11000, labor: 1500, where: TW, lead: 2, f: `타일 ${num(ta)}㎡÷8㎡` });
  add('tl-silicone', X, T, '바이오 실리콘', '욕실·주방용 270ml', '개', m.baths.length * 4 + 4 * (m.units || 1), { price: 5200, labor: 6000, where: '철물점', lead: 1, f: `욕실 ${m.baths.length}×4+주방 ${4 * (m.units || 1)}` });
  add('bath-ceil', X, T, '욕실 천장재', 'SMC/ABS 평천장, 점검구', '㎡', bf, { waste: 10, price: 32000, labor: 24000, where: BATH, lead: 5, f: `욕실 ${num(bf)}㎡` });
  const floor = m.fin.floor || '강마루', ff = m.dryFloor, FT = /타일|포세린|폴리싱/.test(floor) ? { s: '포세린 600×600', per: 1.44, ou: '박스', p: 42000, l: 45000, w: 8 } : /장판|비닐|PVC/i.test(floor) ? { s: '4.5T 폭 1.83m', per: 1.83, ou: 'm', p: 27000, l: 7000, w: 10 } : /원목/.test(floor) ? { s: '원목 온돌마루 14T', per: 3.3, ou: '평', p: 260000, l: 18000, w: 8 } : /강화/.test(floor) ? { s: '8T 클릭형', per: 3.3, ou: '평', p: 72000, l: 9000, w: 8 } : { s: '7.5T, 접착형', per: 3.3, ou: '평', p: 98000, l: 14000, w: 8 };
  add('fn-floor', X, '바닥', '바닥재 ' + floor, FT.s, '㎡', ff, { waste: FT.w, per: FT.per, ou: FT.ou, price: FT.p, labor: FT.l, where: '바닥재상', lead: 5, tip: '바닥 습기 4.5% 이하인지 재고 깔아. 덜 마르면 들뜬다.', f: `방·거실·주방·복도 안목 바닥 ${num(ff)}㎡` });
  if (!/타일|포세린|폴리싱|장판|강화/.test(floor)) add('fn-floorbond', X, '바닥', '마루 접착제', '친환경 에폭시 10kg', '㎡', ff, { waste: 5, per: 10, ou: '통', price: 36000, where: '바닥재상', lead: 3, f: `${num(ff)}㎡÷10㎡/통` });
  const base = sum(m.rooms.filter(r => !m.wets.includes(r)), r => r.peri) - sum(m.opens.filter(o => o.kind !== 'window'), o => o.w / 1000 * (o.ext ? 1 : 2));
  add('fn-base', X, '바닥', '걸레받이', 'MDF 랩핑 80×2.4m', 'm', base, { waste: 8, per: 2.4, ou: '본', price: 4200, labor: 3500, where: '목자재상', lead: 4, f: `방 둘레 합−문 폭=${num(base)}m` });
  add('fn-molding', X, '벽·천장', '천장 몰딩', '계단/평몰딩 2.4m', 'm', sum(m.rooms.filter(r => r.type !== 'bath'), r => r.peri), { waste: 8, per: 2.4, ou: '본', price: 3600, labor: 3000, where: '목자재상', lead: 4, f: '욕실 뺀 방 둘레 합' });
  const wall = m.fin.wall || '실크벽지', wpA = wallF + m.ceil - bf, WP = /페인트|도장/.test(wall) ? { s: '수성 친환경 18L, 2회', per: 60, ou: '통(18L)', p: 98000, l: 14000, w: 5, wh: '페인트상' } : /합지/.test(wall) ? { s: '광폭 93cm×17.75m', per: 16.5, ou: '롤', p: 26000, l: 4500, w: 10, wh: '벽지상' } : { s: '실크 106cm×15.6m', per: 16.5, ou: '롤', p: 48000, l: 6500, w: 10, wh: '벽지상' };
  add('fn-wall', X, '벽·천장', '벽·천장 마감 ' + wall, WP.s, '㎡', wpA, { waste: WP.w, per: WP.per, ou: WP.ou, price: WP.p, labor: WP.l, where: WP.wh, lead: 4, tip: '무늬 맞추는 벽지는 더 버리니 15%로 올려 잡아.', f: `벽 ${num(wallF)}㎡+천장 ${num(m.ceil - bf)}㎡` });
  add('fn-wallsub', X, '벽·천장', /페인트|도장/.test(wall) ? '프라이머·올퍼티' : '초배지·풀·부자재', '바탕 작업', '㎡', wpA, { per: 50, ou: '세트', price: /페인트|도장/.test(wall) ? 88000 : 32000, labor: /페인트|도장/.test(wall) ? 9000 : 0, where: WP.wh, lead: 3, f: `${num(wpA)}㎡÷50㎡` });
  for (const g of groupOpen(m, m.inDoors)) { const mid = /중문/.test(g.style), sl = /미닫이|포켓|슬라이딩/.test(g.style), wet = !mid && g.list.every(o => /욕실|화장실/.test(o.rooms.map(id => m.rooms.find(r => r.id === id)?.name).join()));
    add('indoor-' + g.key, X, '내부 문', `${g.style} ${g.w}×${g.h}`, mid ? '알루미늄 3연동/여닫이, 강화유리' : wet ? 'ABS 문틀·문짝(물에 강함)' : sl ? 'ABS/멤브레인, 레일·댐퍼' : 'ABS/멤브레인, 문틀·경첩 포함', '세트', g.n, { price: mid ? 780000 : sl ? 270000 : 185000, labor: mid ? 150000 : 75000, where: '문짝공장', lead: mid ? 14 : 10, tip: '문틀 폭은 벽 두께에 맞춰 주문. 석고보드 두께까지 더해서 재.', f: g.where }); }
  add('door-handle', X, '내부 문', '문 손잡이·스토퍼', '레버형, 욕실은 잠금형', '개', m.inDoors.filter(o => !/중문/.test(o.style)).length, { price: 19000, labor: 8000, where: '온라인', lead: 3, f: '중문 뺀 내부 문 수' });
  // 가구
  const K = '가구', KW = '가구공장';
  add('kc-sink', X, K, '싱크대·상부장', `인조대리석 상판, 길이 ${num(kw)}m`, 'm', kw, { price: 720000, labor: 110000, where: KW, lead: 21, tip: '타일·전기·배수 위치 확정 전에 도면을 먼저 받아.', f: m.kitchens ? `집 ${m.units}채 주방 긴 벽(하나에 최대 3.6m) 합=${num(kw)}m` : `주방 긴 벽(최대 3.6m)=${num(kw)}m` });
  add('kc-faucet', X, K, '싱크 수전', '거위목/인출형', '개', nk, { price: 125000, labor: 25000, where: BATH, lead: 3 });
  add('kc-hood', X, K, '주방 후드', '침니형, 외부 배출', '대', nk, { price: 230000, labor: 60000, where: '온라인', lead: 5 });
  add('kc-cooktop', X, K, '인덕션/가스레인지', '3구 빌트인', '대', nk, { price: 480000, labor: 40000, where: '온라인', lead: 5 });
  const br = m.by('bed', 'master', 'study');
  add('fu-shoes', X, K, '신발장', '높이 2.3m', 'm', m.by('entry').length * 1.2, { price: 310000, labor: 50000, where: KW, lead: 21, f: '현관마다 1.2m 가정' });
  add('fu-closet', X, K, '붙박이장', '높이 2.3m, 깊이 60cm', 'm', br.filter(r => r.type !== 'study').length * 1.8, { price: 330000, labor: 45000, where: KW, lead: 21, tip: '급하지 않다. 입주하고 해도 되는 품목.', f: `침실 ${br.filter(r => r.type !== 'study').length}곳×1.8m 가정` });
  add('fu-dress', X, K, '드레스룸 시스템장', '행거·선반', 'm', sum(m.by('dress'), r => r.nw), { price: 170000, labor: 30000, where: '온라인', lead: 10, f: '드레스룸 긴 벽' });
  add('fn-clean', X, '마무리', '입주 청소·보양지', '전문업체', '㎡', m.gross, { per: 3.3, ou: '평', price: 16000, where: '청소업체', lead: 5, f: `연면적 ${num(m.gross)}㎡` });
  add('fn-curtainbox', X, '마무리', '커튼박스', '합판 9T', 'm', sum(m.windows.filter(o => o.w >= 1500), o => o.w / 1000 + 0.4), { waste: 5, price: 9000, labor: 9000, where: '목자재상', lead: 3, f: '폭 1.5m 이상 창 (폭+40cm)' });
}

export function outsideItems(m, add) {
  const S = 'civil', G = '외부', W = '건재상', per = sum(m.d.edges, e => e.len) / 1000, s = m.site, free = Math.max(0, m.d.areas.site - m.d.areas.building), well = /지하수|관정/.test(s.water || ''), septic = /정화조|오수/.test(s.sewer || '');
  const flow = m.persons * 0.2;
  if (septic) { add('cv-septic', S, '오수', flow > 2 ? '오수처리시설' : '정화조', `${Math.max(5, Math.ceil(m.persons / 5) * 5)}인용 가정, FRP`, '기', 1, { price: flow > 2 ? 5200000 + (m.cx ? Math.round((flow - 2) * 9) * 100000 : 0) : 1300000, labor: 1500000, where: '정화조업체', lead: 14, tip: '등록업체만 설치. 하수처리구역 밖은 하루 오수가 2㎥를 넘으면 정화조 대신 오수처리시설. 용량은 군청 환경과 기준으로 확정.', f: `${m.persons}명(${m.cx ? '집마다 침실+1, 가게 10㎡에 1명' : '침실+1'})×하루 0.2㎥ 가정=${num(flow)}㎥` });
    add('cv-septicbase', S, '오수', '정화조 바닥 콘크리트·모래', '레미콘 1.5㎥+모래', '식', 1, { price: 420000, labor: 250000, where: '정화조업체', lead: 14 }); }
  else add('cv-sewer', S, '오수', '공공하수도 연결', '배수설비 설치 신고, 도로 굴착 별도', '식', 1, { price: 1500000, labor: 1500000, where: '하수도 등록업체', lead: 21, tip: '도로를 파면 굴착·복구비가 커진다. 군·구청 하수과에 먼저 문의.' });
  if (well) { add('cv-well', S, '급수', '지하수 관정 개발', '소공, 신고·수질검사 포함', '공', 1, { price: 8500000, where: '지하수개발업체', lead: 21, tip: '물이 안 나와도 돈을 내는 계약인지 확인.' }); add('cv-pump', S, '급수', '수중펌프·가압펌프', '1마력, 제어함·보온함', '식', 1, { price: 1200000, labor: 350000, where: '지하수개발업체', lead: 7 }); }
  else add('cv-water', S, '급수', '상수도 인입·계량기', '15~20mm, 시설분담금 별도', '식', 1, { price: 1300000, labor: 900000, where: '수도사업소 지정업체', lead: 21, tip: '분담금은 지자체마다 다르다. 땅 사기 전에 수도사업소에 전화.' });
  const dr = per * 0.5;
  add('cv-manhole', S, '배수', '오수·우수 맨홀', 'PE/콘크리트 Ø400~600', '개', 4 + m.n, { price: 95000, labor: 75000, where: '배관자재상', lead: 4, f: `모서리 4곳+${m.n}` });
  add('cv-pipe', S, '배수', '외부 배수관', '이중벽 PE Ø150~200', 'm', dr, { waste: 5, per: 6, ou: '본(6m)', price: 58000, labor: 14000, where: '배관자재상', lead: 3, tip: '빗물과 화장실 물은 다른 관으로.', f: `대지 둘레 ${num(per)}m의 절반` });
  add('cv-trench', S, '배수', '빗물 트렌치', '폭 200, 그레이팅', 'm', Math.min(8, per * 0.1), { per: 1, price: 62000, labor: 35000, where: W, lead: 5, f: '주차장 입구' });
  const slim = m.gross <= 33 && !m.project.ext?.budget?.yard, opt = slim ? () => {} : m.cx ? (id, ...a) => { if (id !== 'cv-gate') add(id, ...a); } : add; // 33㎡ 이하 작은 집은 담장·대문·보도블록·잔디·외부등을 기본으로 뺀다. 총액 화면에서 켤 수 있다
  const park = m.cx ? m.cx.parking * 25 : 30, path = 12;
  add('cv-pave', S, G, '주차장·진입 콘크리트', '25-21-120, 두께 15cm', '㎥', park * 0.15, { waste: 2, price: 108000, labor: 90000, where: '레미콘사', lead: 5, tip: '20㎡마다 줄눈을 잘라야 금이 똑바로 간다.', f: `주차 ${m.cx ? m.cx.parking : 2}대 ${park}㎡×0.15m` });
  add('cv-mesh', S, G, '포장용 와이어메쉬·비닐', '#8 150×150', '㎡', park, { waste: 10, per: 3.24, ou: '장', price: 9500, labor: 2500, where: W, lead: 2, f: `${park}㎡` });
  opt('cv-block', S, G, '보도블록·디딤돌', '투수블록 60T, 모래 포함', '㎡', path, { waste: 5, price: 21000, labor: 24000, where: W, lead: 5, f: `현관 앞길 ${path}㎡ 가정` });
  add('cv-gravel', S, G, '집 둘레 쇄석', '폭 60cm×10cm', '㎥', m.P * 0.6 * 0.1, { waste: 5, price: 42000, labor: 35000, where: '골재상', lead: 2, tip: '빗물이 벽에 튀는 걸 줄이고 잡초를 막는다.', f: `둘레 ${num(m.P)}m×0.6×0.1m` });
  const road = m.d.edges.filter(e => e.road).reduce((a, e) => a + e.len / 1000, 0), fence = Math.max(0, per - Math.min(4, road || 4));
  opt('cv-fence', S, G, '담장·메쉬 울타리', '메쉬휀스 H1.2m, 기초 포함', 'm', fence, { waste: 3, price: 33000, labor: 17000, where: '금속공사업체', lead: 10, tip: '급하지 않다. 돈이 모자라면 제일 먼저 미룰 품목.', f: `대지 둘레 ${num(per)}m−대문 4m` });
  opt('cv-gate', S, G, '대문', '폭 4m 슬라이딩/여닫이', '개', 1, { price: 1300000, labor: 450000, where: '금속공사업체', lead: 14 });
  if (!m.cx) add('cv-post', S, G, '우편함·번지판', '도로명주소판은 지자체 규격', '세트', 1, { price: 55000, labor: 10000, where: '온라인', lead: 5 });
  opt('cv-lawn', S, G, '잔디·조경 흙', '평떼 30×30cm', '㎡', Math.min(150, free * (m.cx ? 0.1 : 0.4)), { waste: 5, price: 6500, labor: 6500, where: '조경업체', lead: 5, f: `빈 땅 ${num(free)}㎡의 ${m.cx ? 10 : 40}%(최대 150㎡)` });
  opt('cv-light', S, G, '외부등', '방수 IP65, 센서형', '개', 4, { price: 45000, labor: 40000, where: '전기자재상', lead: 4, f: '현관·주차장·마당·뒤뜰' });
  if (s.slopePct > 15) add('cv-retain', S, G, '옹벽·석축', '설계 필요, 높이 1m 가정', 'm', per / 4, { price: 260000, labor: 220000, where: '토목업체', lead: 14, tip: '높이 2m 넘는 옹벽은 따로 신고 대상. 토목 설계 필요.', f: `경사 ${s.slopePct}%, 한 변 ${num(per / 4)}m` });
}
