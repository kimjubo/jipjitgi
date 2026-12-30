// 단열·결로·난방 예비 검토. 순수 함수(DOM 금지). U값 W/㎡K, 열저항 ㎡K/W, 온도 ℃. 확인일 2026-12-30.
// 확인 방법: 국가법령정보센터의 고시 전문과 별표 1·5·6·7 원문 PDF로 대조. src 'checked'=원문 대조, 'known'=원문 확인 필요.
import { systemLayers, roofInsul } from '../core/model.js';
export const AS_OF = '2026-12-30';
export const LAW = '건축물의 에너지절약설계기준 별표 1(국토교통부고시 제2026-360호, 2026.7.8 시행)';
export const REGIONS = ['중부1', '중부2', '남부', '제주'];
/** 별표 1, 단독주택(공동주택 외) 한도. wall·roof·window=외기에 직접, floor=땅에 닿는 바닥난방 바닥(외기에 간접), floorOut=필로티처럼 바깥에 뜬 바닥 */
export const LIMITS = {
  중부1: { wall: .170, roof: .150, floor: .210, floorOut: .150, window: 1.3, door: 1.5 }, 중부2: { wall: .240, roof: .150, floor: .240, floorOut: .170, window: 1.5, door: 1.5 },
  남부: { wall: .320, roof: .180, floor: .310, floorOut: .220, window: 1.8, door: 1.8 }, 제주: { wall: .410, roof: .250, floor: .410, floorOut: .290, window: 2.2, door: 2.2 }
};
/** [도시, 난방 설계 외기온(별표 7), 난방도일 HDD18(대표 추정), 온도 원문 대조 여부] */
export const CITIES = [['서울', -11.3, 2700, 1], ['인천', -10.4, 2700, 1], ['수원', -12.4, 2800, 1], ['춘천', -14.7, 3150, 1], ['강릉', -7.9, 2300, 1], ['대전', -10.3, 2600, 1], ['청주', -12.1, 2700, 1], ['전주', -8.7, 2450, 1], ['서산', -9.6, 2750, 1], ['광주', -6.6, 2300, 1], ['대구', -7.6, 2250, 1], ['포항', -6.4, 2050, 1], ['울산', -7.0, 2050, 1], ['부산', -5.3, 1800, 1], ['진주', -8.4, 2350, 1], ['목포', -4.7, 2150, 1], ['제주', 0.1, 1550, 1]].map(([name, t, hdd, ok]) => ({ name, t, hdd, ok: !!ok }));
const CITY_OF = { 중부1: '춘천', 중부2: '서울', 남부: '대구', 제주: '제주' };

/** 표면 열저항(별표 5). [실내, 실외] */
export const SURF = { wall: [.11, .043], roof: [.086, .043], floor: [.086, .15], floorOut: [.086, .043], int: [.11, .11] };
/** 투습저항계수 μ(수증기가 지나기 힘든 정도, 공기=1). 대표값 */
const MU = [[/방습지/, null, 5], [/투습방수지/, null, .05], [/방수시트|방수층|PE 필름/, null, 50], [/강판|금속|징크/, null, 100], [/압출|XPS/, 100], [/경질우레탄|PIR|페놀/, 60], [/수성연질폼/, 4], [/EPS|비드법/, 40], [/글라스울|미네랄울|흡음|셀룰로오스/, 1], [/OSB|합판/, 60], [/철근콘크리트/, 100], [/석고/, 8], [/벽돌/, 12], [/모르타르|미장|방통|기포/, 15], [/마루|마감/, 50]];
/** 재료 고르기 목록 [이름, 두께, 열전도율] */
export const MATERIALS = [['외장 마감', 18, .35], ['통기층(쫄대)', 19, 0], ['투습방수지', 1, 0], ['비드법 1종 단열재(흰색)', 100, .036], ['비드법 2종 단열재(회색)', 100, .031], ['압출법 단열재(XPS)', 100, .028], ['경질우레탄 보드', 100, .023], ['글라스울(스터드 없이)', 100, .036], ['미네랄울', 100, .037], ['수성연질폼', 140, .038], ['OSB 합판', 11, .13], ['2x6 스터드+글라스울 R21', 140, .044], ['2x8 서까래+글라스울', 184, .044], ['2x10 서까래+글라스울 R37', 235, .044], ['철근콘크리트', 200, 1.6], ['시멘트벽돌 1.0B', 190, .6], ['치장벽돌', 90, .6], ['공기층', 20, 0], ['가변형 방습지', 1, 0], ['석고보드 1겹', 9.5, .18], ['석고보드 2겹', 19, .18], ['방통 모르타르', 40, 1.4], ['기포콘크리트', 50, .13], ['강마루', 8, .17]];
const obj = l => Array.isArray(l) ? { n: l[0], t: +l[1] || 0, k: +l[2] || 0 } : { n: l.n ?? l.name ?? '', t: +(l.t ?? 0) || 0, k: +(l.k ?? l.lam ?? 0) || 0 };
const muOf = l => { const m = MU.find(q => q[0].test(l.n)); return !m ? 10 * l.t / 1000 : m[1] ? m[1] * l.t / 1000 : m[2]; };

/** 열관류율. layers=바깥→안 [[이름,mm,W/mK],...]. 통기층이 있으면 그 바깥은 셈에서 뺀다. kind: wall|roof|floor|floorOut|int */
export function uValue(layers, kind = 'wall') {
  const L = layers.map(obj), s = SURF[kind] || SURF.wall, vent = kind === 'int' ? -1 : L.findLastIndex(l => /통기층/.test(l.n)), Rsi = s[0], Rso = vent >= 0 ? (kind === 'roof' ? .086 : .11) : s[1];
  const rows = L.map((l, i) => ({ ...l, out: i <= vent, R: i <= vent ? 0 : l.k > 0 ? l.t / 1000 / l.k : /공기층/.test(l.n) && l.t >= 5 ? .086 * Math.min(1, l.t / 10) : 0, sd: i <= vent ? 0 : /공기층/.test(l.n) ? .01 : muOf(l) }));
  const R = Rsi + Rso + rows.reduce((a, r) => a + r.R, 0); return { U: 1 / R, R, Rsi, Rso, rows, thick: L.reduce((a, l) => a + l.t, 0) };
}

/* ---------- 습기 ---------- */
export const psat = t => t >= 0 ? 610.5 * Math.exp(17.269 * t / (237.3 + t)) : 610.5 * Math.exp(21.875 * t / (265.5 + t));
export const dewPoint = (t, rh) => { const p = psat(t) * rh / 100, a = Math.log(p / 610.5); return p >= 610.5 ? 237.3 * a / (17.269 - a) : 265.5 * a / (21.875 - a); };
/** 단면 온도와 속결로(벽 속 물방울). 정상상태 글레이저 방법. 경계점은 바깥→안 */
export function profile(layers, kind, c) {
  const u = uValue(layers, kind), dt = c.ti - c.to, act = u.rows.filter(r => !r.out), pts = []; let R = u.Rso, x = u.rows.filter(r => r.out).reduce((a, r) => a + r.t, 0), sd = 0;
  pts.push({ x, T: c.to + dt * R / u.R, sd }); act.forEach(r => { R += r.R; x += r.t; sd += r.sd; pts.push({ x, T: c.to + dt * R / u.R, sd, row: r }); });
  const pi = psat(c.ti) * c.rh / 100, po = psat(c.to) * (c.rho ?? 70) / 100, tot = sd || 1, ground = kind === 'floor'; let wet = null;
  pts.forEach((p, i) => { p.ps = psat(p.T); p.p = po + (pi - po) * p.sd / tot; p.dew = dewPoint(20, Math.min(100, Math.max(.5, p.p / psat(20) * 100))); if (!ground && i < pts.length - 1 && i > 0 && p.p > p.ps * 1.001 && (!wet || p.p / p.ps > wet.p / wet.ps)) wet = p; });
  const dew = dewPoint(c.ti, c.rh), Ts = pts.at(-1).T, corner = c.ti - dt * .25 / (u.R - u.Rsi + .25), mold = tempAt(psat(c.ti) * c.rh / 100 / .8);
  return { ...u, pts, wet, wetBetween: wet && [wet.row.n, act[pts.indexOf(wet)]?.n], dew, Ts, corner, mold, cold: Ts < dew, cornerWet: corner < dew, cornerMold: corner < mold };
}
const tempAt = ps => { const a = Math.log(ps / 610.5); return ps >= 610.5 ? 237.3 * a / (17.269 - a) : 265.5 * a / (21.875 - a); };

/* ---------- 기본 구성과 저장값 ---------- */
export function defaultLayers(p) {
  const s = p.house.system, stud = s === '목구조' || s === '경량철골', wood = s === '목구조', flat = p.house.roof.type === '평지붕', fin = p.house.finishes, c = REGIONS.includes(p.site?.climate) ? p.site.climate : '중부2';
  const wall = systemLayers(s, c).map(l => [...l]); if (stud) wall.splice(wall.length - 1, 0, ['가변형 방습지', 1, 0]);
  const roof = stud ? [[`지붕 마감(${fin.roof})`, 1, 0], ['방수시트', 2, 0], ['OSB 합판', 11, .13], ['통기층(배플)', 40, 0], [wood ? '2x10 서까래+글라스울 R37' : 'C200 스틸+글라스울', 235, wood ? .044 : .07], ['비드법 2종 단열재(회색)', roofInsul(s, c), .031], ['가변형 방습지', 1, 0], ['석고보드 2겹', 19, .18]]
    : [[flat ? '방수층·누름 모르타르' : `지붕 마감(${fin.roof})`, flat ? 60 : 1, flat ? 1.4 : 0], ['비드법 2종 단열재(회색)', roofInsul(s, c), .031], ['PE 필름 방습층', 1, 0], ['철근콘크리트', 200, 1.6], ['석고보드 1겹', 9.5, .18]];
  const floor = [['압출법 단열재(XPS, 기초판 밑)', 100, .028], ['기초 콘크리트', p.house.foundation.thick || 300, 1.6], ['PE 필름', 1, 0], c === '중부1' ? ['경질우레탄 보드(온돌 밑)', 70, .023] : ['압출법 단열재(XPS, 온돌 밑)', 70, .028], ['방통 모르타르', 50, 1.4], [fin.floor || '강마루', 8, .17]];
  return { wall, roof, floor };
}
export const WINDOWS = [['1.0', '로이 삼중 시스템창급 (1.0)'], ['1.2', '로이 삼중·이중창 좋은 것 (1.2)'], ['1.5', '로이 복층 이중창 (1.5)'], ['1.8', '일반 로이 복층 (1.8)'], ['2.4', '일반 복층 알루미늄 단열바 (2.4)']];
/** 연료: 단위당 열량(kWh)과 단가(원) */
export const FUELS = {
  gas: { label: '도시가스', unit: 'MJ', kwh: 1 / 3.6, price: 22.53, eff: 87, ok: true, note: '서울 주택용 22.5268원/MJ(2026.10.1, 단가표를 옮긴 글로 대조). 지역마다 조금 달라' }, lpg: { label: 'LPG', unit: 'kg', kwh: 13.9, price: 2600, eff: 87, note: '단가 확인 필요. 동네 가스집에 물어봐' },
  oil: { label: '등유', unit: 'L', kwh: 10.2, price: 1576, eff: 85, ok: true, note: '실내등유 전국 평균 1,575.67원/L(오피넷 2026.9.12). 오늘 값은 오피넷에서' }, hp: { label: '공기열 히트펌프', unit: 'kWh', kwh: 1, price: 200, eff: 260, note: '성능계수 2.6 가정, 전기 단가 200원 가정. 누진제면 훨씬 비쌀 수 있어' }, elec: { label: '전기보일러', unit: 'kWh', kwh: 1, price: 200, eff: 98, note: '전기 단가 200원 가정. 심야전력 신규 신청 가능 여부는 한전 확인' }
};
export function fuelOf(p) { const s = p.house.finishes?.heating || ''; return /히트펌프|공기열|지열/.test(s) ? 'hp' : /전기|심야/.test(s) ? 'elec' : /기름|등유/.test(s) ? 'oil' : /LPG|프로판/i.test(s) ? 'lpg' : 'gas'; }
export function enOpts(p) {
  const e = p.ext?.engineering?.en || {}, a = p.meta?.address || '', num = (v, d, lo, hi) => v !== null && v !== undefined && v !== '' && Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : d, c = REGIONS.includes(p.site?.climate) ? p.site.climate : '중부2';
  const city = CITIES.find(x => x.name === e.city) || CITIES.find(x => a.includes(x.name)) || CITIES.find(x => x.name === CITY_OF[c]), fuel = FUELS[e.fuel] ? e.fuel : fuelOf(p), D = defaultLayers(p), stud = /목구조|경량철골/.test(p.house.system), key = `${p.house.system}/${p.house.roof.type === '평지붕'}`;
  const own = e.sys === key ? e.layers || {} : {}; // 구조방식이 바뀌면 고친 층은 버리고 새 기본값
  return { climate: c, city, key, edited: { wall: !!own.wall, roof: !!own.roof, floor: !!own.floor }, layers: { wall: own.wall || D.wall, roof: own.roof || D.roof, floor: own.floor || D.floor }, ti: num(e.ti, 20, 5, 35), rh: num(e.rh, 50, 10, 95), to: num(e.to, city.t, -30, 20), hdd: num(e.hdd, city.hdd, 0, 8000), winU: num(e.winU, 1.2, .4, 6), doorU: num(e.doorU, 1.4, .4, 6), fuel, price: num(e.price, FUELS[fuel].price, 0, 1e5), eff: num(e.eff, FUELS[fuel].eff, 30, 600), hrv: e.hrv !== false, hrvEff: num(e.hrvEff, 70, 0, 95), leak: num(e.leak, .2, 0, 3), tb: num(e.tb, stud ? .03 : .06, 0, .5) };
}

/* ---------- 난방부하 ---------- */
export function heatLoad(p, d, o = enOpts(p)) {
  const q = d.q, U = { wall: uValue(o.layers.wall, 'wall').U, roof: uValue(o.layers.roof, 'roof').U, floor: uValue(o.layers.floor, 'floor').U }, slope = d.mainRoof?.type === '평지붕' ? 1 : Math.hypot(1, d.mainRoof?.pitch || 0), inRoof = d.roofs.reduce((s, r) => s + r.rects.reduce((a, k) => a + k.w * k.h, 0) / 1e6 * (r.type === '평지붕' ? 1 : slope), 0), under = d.floors[0]?.area || 0;
  let hang = 0; d.floors.slice(1).forEach((f, i) => { hang += Math.max(0, f.rects.reduce((s, r) => s + r.w * r.h, 0) - f.rects.reduce((s, r) => s + d.floors[i].rects.reduce((t, k) => t + Math.max(0, Math.min(r.x + r.w, k.x + k.w) - Math.max(r.x, k.x)) * Math.max(0, Math.min(r.y + r.h, k.y + k.h) - Math.max(r.y, k.y)), 0), 0)) / 1e6; });
  const vol = d.floors.reduce((s, f) => s + f.area * f.ceiling / 1000, 0), dt = o.ti - o.to, part = [], push = (id, name, A, u, f = 1) => part.push({ id, name, A, U: u, f, H: A * u * f, W: A * u * f * dt });
  push('wall', '외벽', q.extWallNet, U.wall); push('roof', '지붕', inRoof, U.roof); push('floor', '1층 바닥', under, U.floor, .5); if (hang > .05) push('hang', '바깥에 뜬 바닥', hang, U.wall); push('window', '창', q.windowArea, o.winU); push('door', '바깥문', q.extDoorArea, o.doorU);
  const env = q.extWallNet + inRoof + q.windowArea + q.extDoorArea + hang; push('tb', '열교(열이 새는 이음새)', env, o.tb);
  const ach = o.leak + .5 * (o.hrv ? 1 - o.hrvEff / 100 : 1), HV = .34 * vol * ach; part.push({ id: 'air', name: '환기·틈새바람', A: null, U: null, f: 1, H: HV, W: HV * dt });
  const H = part.reduce((s, x) => s + x.H, 0), W = H * dt, area = d.areas.gross || 1, need = W * 1.25 / 1000, dhw = 10 / 60 * 4.186 * 35, dem = H * 24 * o.hdd / 1000, F = FUELS[o.fuel], amount = dem / (o.eff / 100) / F.kwh;
  return { parts: part, H, W, kW: W / 1000, perM2: W / area, dt, vol, ach, U, need, dhw, boiler: Math.max(need, o.fuel === 'gas' || o.fuel === 'lpg' || o.fuel === 'oil' ? dhw : 0), demand: dem, demandM2: dem / area, fuel: { id: o.fuel, ...F, amount, cost: amount * o.price, price: o.price, eff: o.eff }, vent: vol * .5, area, env };
}
/** 방위별 창 넓이. 북쪽 각도를 반영 */
export function windowsByFace(p, d) {
  const r = { N: { win: 0, wall: 0 }, E: { win: 0, wall: 0 }, S: { win: 0, wall: 0 }, W: { win: 0, wall: 0 } }, turn = (p.site.north || 0) * Math.PI / 180, V = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
  d.floors.forEach(f => f.walls.filter(w => w.ext).forEach(w => { const v = V[w.face], ny = v[1] * Math.cos(turn) - v[0] * Math.sin(turn), nx = v[0] * Math.cos(turn) + v[1] * Math.sin(turn), k = Math.abs(ny) >= Math.abs(nx) ? (ny < 0 ? 'N' : 'S') : nx > 0 ? 'E' : 'W'; r[k].wall += w.len * f.height / 1e6; w.openings.forEach(q => { if (q.kind === 'window') r[k].win += q.w * q.h / 1e6; }); }));
  const win = Object.values(r).reduce((s, x) => s + x.win, 0), wall = Object.values(r).reduce((s, x) => s + x.wall, 0); return { ...r, win, wall, ratio: wall ? win / wall : 0 };
}
/** 한도를 맞추려면 그 재료를 몇 mm 더 넣어야 하나 */
export function addInsulation(U, limit, k = .031) { return U <= limit ? 0 : Math.ceil((1 / limit - 1 / U) * k * 1000 / 10) * 10; }

const n = (v, k = 1) => Number(v.toFixed(k)).toLocaleString('ko-KR');
export function checkEnergy(p, d) {
  const o = enOpts(p), L = LIMITS[o.climate], out = [], add = (id, group, title, status, value, limit, why, fix, law, calc = [], src = 'known') => out.push({ id, group, title, status, value, limit, why, fix, law, calc, src, asOf: AS_OF }), G1 = '법정 단열', G2 = '결로', G3 = '난방·환기';
  const parts = [['wall', '외벽'], ['roof', '지붕'], ['floor', '1층 바닥']], fmtU = u => Number(u.toFixed(3)).toFixed(3);
  for (const [k, name] of parts) { const u = uValue(o.layers[k], k), lim = L[k], ok = +u.U.toFixed(3) <= lim, more = addInsulation(u.U, lim);
    add('u-' + k, G1, name + ' 열관류율', ok ? 'ok' : 'fail', fmtU(u.U), `${fmtU(lim)} 이하 (${o.climate})`, { wall: '열관류율(1㎡로 1도 차이일 때 새는 열)이 낮을수록 따뜻해. 나무나 철 뼈대로 새는 열까지 섞은 값을 넣어야 정직한 숫자가 나와.', roof: '따뜻한 공기는 위로 가. 그래서 지붕 기준이 가장 빡빡해.', floor: '땅에 닿은 바닥은 "외기에 간접 면함", 바닥난방 기준으로 봤어.' }[k], ok ? `두께 ${n(u.thick, 0)}mm. 단열재 시험성적서의 열전도율이 여기 넣은 값과 같은지 확인해.` : `비드법 2종(0.031) 기준 ${more}mm를 더 넣어.`, LAW, [`실내 표면 ${u.Rsi} + 바깥 표면 ${u.Rso}`, ...u.rows.map(r => r.out ? `${r.n} ${r.t}mm: 통기층 바깥이라 셈에서 뺌` : r.R ? `${r.n} ${r.t}mm${r.k ? ` ÷ ${r.k}` : ''} = ${n(r.R, 3)}` : `${r.n}: 얇은 막이라 0`), `합 R = ${n(u.R, 3)} ㎡K/W, U = 1/R = ${fmtU(u.U)}`, ...(k === 'floor' ? ['집 둘레 약 450mm(두꺼운 벽 자리)는 기초판 밑 단열이 없어 이 값보다 더 새. 기초 옆 단열을 꼭 이어'] : [])], 'checked'); }
  add('u-win', G1, '창 열관류율', o.winU <= L.window ? 'ok' : 'fail', n(o.winU, 2), `${L.window} 이하 (${o.climate})`, '창틀까지 포함한 값이야. 유리만의 값과 헷갈리면 안 돼.', o.winU <= L.window ? '납품 전에 창 세트 시험성적서나 효율등급 라벨을 받아.' : '로이 삼중유리나 이중창으로 올려.', LAW, [], 'checked');
  add('u-door', G1, '현관문 열관류율', o.doorU <= L.door ? 'ok' : 'fail', n(o.doorU, 2), `${L.door} 이하`, '철문은 생각보다 열이 많이 새.', o.doorU <= L.door ? '문틀 틈 기밀 고무까지 확인해.' : '단열 현관문으로 바꾸거나 중문을 더해.', LAW, [], 'checked');
  const fr = uValue(o.layers.floor, 'floor').rows, slab = fr.findLastIndex(r => /콘크리트/.test(r.n) && !/기포/.test(r.n)), pipe = fr.findIndex((r, i) => i > slab && /모르타르/.test(r.n));
  if (slab >= 0 && pipe > slab) { const mid = fr.slice(slab + 1, pipe), got = mid.reduce((a, r) => a + r.R, 0), need = .6 / L.floor, ok = got >= need - .005;
    add('ondol-60', G1, '온돌 밑 단열', ok ? 'ok' : 'fail', `열저항 ${n(got, 2)}`, `${n(need, 2)} 이상 (${o.climate})`, '온수관과 콘크리트 사이 단열재가 바닥에 필요한 단열의 60% 이상을 맡아야 해. 안 그러면 데운 열이 땅으로 새.', ok ? '기초판 밑 단열재만 두껍게 하고 온돌 밑을 줄이면 안 돼.' : `온돌 밑 압출법 단열재(XPS)를 ${Math.ceil((need - got) * .028 * 100) * 10}mm 더 넣어. 바닥 높이도 그만큼 다시 잡아.`, '건축물의 에너지절약설계기준 제6조제3호', [...mid.map(r => `${r.n} ${r.t}mm = ${n(r.R, 3)}`), `필요 = 1 ÷ ${L.floor} × 0.6 = ${n(need, 2)}`], 'checked'); }
  const h = heatLoad(p, d, o), hang = h.parts.find(x => x.id === 'hang');
  if (hang) add('u-out', G1, '바깥에 뜬 바닥(필로티)', hang.U <= L.floorOut ? 'ok' : 'fail', `외벽 단열로 가정 ${fmtU(hang.U)}`, `${fmtU(L.floorOut)} 이하`, `아래가 바깥인 윗층 바닥이 ${n(hang.A)}㎡ 있어. 땅에 닿은 바닥보다 훨씬 추워서 기준도 빡빡해.`, '바닥 아래에 단열재를 더 붙이고 천장 마감으로 감싸.', LAW, [], 'checked');
  const c = { ti: o.ti, rh: o.rh, to: o.to }, dew = dewPoint(o.ti, o.rh);
  for (const [k, name] of parts.slice(0, 2)) { const f = profile(o.layers[k], k, c);
    add('surf-' + k, G2, `${name} 안쪽 표면`, f.cold || f.cornerWet ? 'fail' : f.cornerMold ? 'warn' : 'ok', `평면 ${n(f.Ts)}도, 모서리 ${n(f.corner)}도`, `이슬점 ${n(dew)}도, 곰팡이 ${n(f.mold)}도 위`, `실내 ${o.ti}도·습도 ${o.rh}%면 ${n(dew)}도보다 차가운 면에 물이 맺혀. 가구 뒤 모서리는 공기가 안 돌아 더 차가워.`, f.cornerWet ? '단열을 두껍게 하거나 습도를 낮춰.' : f.cornerMold ? '겨울 습도를 40~50%로 낮추고 붙박이장은 바깥벽에서 5cm 띄워.' : '이대로 좋아. 실제 이음새는 도면 상세대로 끊김 없이.', '공동주택 결로 방지를 위한 설계기준(단독주택은 의무 아님, 참고)', [`표면온도 = ${o.ti} − ${n(o.ti - o.to)} × ${f.Rsi} ÷ ${n(f.R, 2)} = ${n(f.Ts)}도`, `모서리는 실내 표면저항 0.25로 계산 = ${n(f.corner)}도`, `곰팡이 온도 = 표면 습도가 80%가 되는 온도 ${n(f.mold)}도`]);
    add('in-' + k, G2, `${name} 속 결로`, f.wet ? 'warn' : 'ok', f.wet ? `${f.wetBetween.filter(Boolean).join('과 ')} 사이` : '맺힐 곳 없음', '수증기압이 포화보다 낮게', '집 안 습기가 벽을 지나다 차가운 층에서 물이 돼. 나무는 썩고 단열재는 젖어.', f.wet ? '방습지를 따뜻한 쪽(실내)에 넣고 이음과 콘센트 둘레를 테이프로 막아. 바깥 단열을 늘려도 돼.' : '방습지가 찢어지면 이 결과가 바로 뒤집혀. 이음 테이프가 핵심이야.', '글레이저 정상상태 계산(ISO 13788 취지). 가장 추운 온도가 계속된다고 본 엄한 조건', f.pts.map((q, i) => `${i ? q.row.n + ' 안쪽' : '바깥 표면'}: ${n(q.T)}도, 수증기압 ${n(q.p, 0)} / 포화 ${n(q.ps, 0)}Pa`)); }
  const Tw = o.ti - (o.ti - o.to) * o.winU * .13;
  add('surf-win', G2, '창 안쪽 표면', Tw < dew ? 'warn' : 'ok', `${n(Tw)}도`, `이슬점 ${n(dew)}도 위`, '집에서 가장 차가운 곳은 창이야. 유리 가장자리와 창틀은 이 값보다 더 차가워.', Tw < dew ? '창 등급을 올리거나 습도를 낮춰. 커튼을 닫아 두면 더 심해져.' : '아침에 창틀 물기가 보이면 습도부터 재.', '평균값 계산. 제품별 결로 시험성적서가 정확함', [`${o.ti} − ${n(o.ti - o.to)} × ${o.winU} × 0.13 = ${n(Tw)}도`]);
  const w = windowsByFace(p, d);
  add('load', G3, '난방부하', 'info', `${n(h.kW)}kW (㎡당 ${n(h.perM2, 0)}W)`, `바깥 ${n(o.to)}도일 때`, `가장 추운 날 집을 ${o.ti}도로 지키는 데 필요한 힘이야. 전기히터(2kW) ${Math.max(1, Math.ceil(h.kW / 2))}대쯤.`, `난방만이면 ${n(h.need)}kW면 되지만 온수 때문에 ${n(h.boiler, 0)}kW급을 골라.`, '정상상태 간이계산. 설계 외기온은 에너지절약설계기준 별표 7', h.parts.map(x => `${x.name}: ${x.A === null ? `${n(h.vol, 0)}㎥ × ${n(h.ach, 2)}회/시 × 0.34` : `${n(x.A)}㎡ × ${n(x.U, 3)}${x.f !== 1 ? ` × 땅 보정 ${x.f}` : ''}`} × ${n(h.dt)}도 = ${n(x.W, 0)}W`), o.city.ok ? 'checked' : 'known');
  add('winratio', G3, '창 넓이 비율', w.ratio > .4 ? 'warn' : 'info', `외벽의 ${n(w.ratio * 100, 0)}% (남 ${n(w.S.win)}㎡, 북 ${n(w.N.win)}㎡)`, '20~30%가 무난', '남쪽 창은 겨울 햇볕을 벌어 주고 북쪽 창은 잃기만 해.', w.N.win > w.S.win ? '북쪽 창을 줄이고 남쪽으로 옮겨.' : '남쪽 큰 창에는 여름 볕을 막을 처마나 바깥 블라인드를 달아.', '법정 한도가 아니라 설계 참고값', [...'NESW'].map(k => `${{ N: '북', E: '동', S: '남', W: '서' }[k]}: 창 ${n(w[k].win)}㎡ / 벽 ${n(w[k].wall)}㎡`));
  add('vent', G3, '환기량', o.hrv ? 'ok' : 'warn', o.hrv ? `열회수 환기 ${n(Math.ceil(h.vent / 10) * 10, 0)}㎥/h` : '환기장치 없음', `시간당 0.5번 = ${n(h.vent, 0)}㎥/h`, '단열 잘 된 집은 숨을 안 쉬어. 두 시간에 한 번 집 공기를 통째로 바꿔야 습기와 이산화탄소가 빠져.', o.hrv ? '방마다 급기, 욕실·주방 쪽에서 배기. 필터는 6개월마다 갈아.' : '열회수형 환기장치를 달거나 하루 세 번 10분씩 맞바람을 쳐.', '건축물의 설비기준 등에 관한 규칙 제11조의 공동주택 기준 0.5회/시를 참고로 씀. 단독주택은 의무가 아니라 허가권자가 권장할 수 있는 것(같은 조 제4항)', [`실내 부피 ${n(h.vol, 0)}㎥ × 0.5 = ${n(h.vent, 0)}㎥/h`]);
  return out;
}
