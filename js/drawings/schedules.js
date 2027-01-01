// 표 도면: 창호도 A-501~, 실내재료마감표 A-601~, 벽 종류표 A-611. openingTags(d)는 평면도도 쓴다.
import * as F from './frame.js';
import { ROOM_TYPES } from '../core/model.js';
import { layers, wallU, sysOf, view, nf, climateOf, WIN_U, DOOR_U, REF, title } from './details/common.js';
import { skin } from './elevations.js';
import { bld } from './units.js';
import { isComplex } from '../data/uses.js';
import { partyU } from './details/party.js';
const { LW, AREA } = F;
const PRE = { window: 'W', door: 'D', open: 'OP' };

/** 같은 종류·모양·크기·안팎끼리 묶은 창호 목록. 벽 위에 없는 개구부는 뺀다 */
export function openingTypes(d) {
  const map = new Map();
  d.floors.forEach(f => f.walls.forEach(w => w.openings.forEach(o => {
    const key = [o.kind, o.style, o.w, o.h, w.ext ? 1 : 0].join('|');
    if (!map.has(key)) map.set(key, { key, kind: o.kind, style: o.style, w: o.w, h: o.h, ext: w.ext, items: [] });
    const nm = w.rooms.map(id => f.rooms.find(r => r.id === id)).filter(Boolean);
    map.get(key).items.push({ id: o.id, floor: f, rooms: nm, sill: o.sill || 0, face: w.face, fits: o.fits, wall: w });
  })));
  const list = [...map.values()], ord = { window: 0, door: 1, open: 2 }, cnt = {};
  list.sort((a, b) => (ord[a.kind] ?? 3) - (ord[b.kind] ?? 3) || b.ext - a.ext || b.w * b.h - a.w * a.h || a.key.localeCompare(b.key));
  const id = F.openingTags(d).byId; // 평면·입면과 같은 번호
  list.forEach(t => { const p = PRE[t.kind] || 'X'; t.tag = id[t.items[0].id] || p + (cnt[p] = (cnt[p] || 0) + 1); });
  return list;
}
/** Map(개구부 id → 'W1' | 'D1' | 'OP1') */
export function openingTags(d) { const m = new Map(); openingTypes(d).forEach(t => t.items.forEach(i => m.set(i.id, t.tag))); return m; }

/* ---------- 규격 문구 ---------- */
const wetRoom = r => ROOM_TYPES[r.type]?.wet;
const isSlide = s => /미서기|미닫이|슬라이딩|포켓|이중창|LS|리프트/.test(s), isFix = s => /고정|픽스|FIX/i.test(s), isTilt = s => /턴|틸트/.test(s), isProj = s => /프로젝트|들창|어닝/.test(s), isFold = s => /폴딩|접이/.test(s);
const span = a => { const lo = Math.min(...a), hi = Math.max(...a); return lo === hi ? nf(lo) : `${nf(lo)}~${nf(hi)}`; };
function spec(t, p) {
  const cl = climateOf(p), low = t.items.some(i => i.sill < 500), up = t.items.some(i => i.floor.index > 0 && i.sill < 1200), wet = t.items.some(i => i.rooms.some(r => r.type === 'bath'));
  if (t.kind === 'open') return { body: '문 없이 뚫린 곳. 위에 인방(헤더) 필요', u: '해당 없음', hw: '마감 몰딩. 인방 크기는 구조도' };
  if (t.kind === 'window') {
    if (!t.ext) return { body: '실내 창. 유리는 강화 5mm 이상 제안', u: '해당 없음', hw: '손잡이, 레일' };
    const glass = cl === '제주' || cl === '남부' ? '로이 복층 24mm(아르곤)' : '로이 삼중 39mm 이상(아르곤)';
    const hw = isSlide(t.style) ? '크리센트 잠금, 스토퍼, 방충망, 물구멍 덮개' : isTilt(t.style) ? '턴앤틸트 핸들(다점 잠금), 방충망' : isFix(t.style) ? '없음(안 열림)' : isProj(t.style) ? '핸들, 스테이 암, 안쪽 방충망' : '핸들, 경첩, 방충망';
    return { body: `PVC 또는 단열 알루미늄 창틀 + ${glass}${low ? '. 낮은 유리는 강화나 접합' : ''}${wet ? '. 불투명 유리' : ''}`, u: `${WIN_U[cl].toFixed(1)} 이하`, hw: hw + (up ? '. 추락 방지 난간 1,200 이상 제안' : '') };
  }
  if (t.style === '유리문') return { body: `${t.ext ? '단열 금속 틀 + 강화 복층유리(로이)' : '강화유리 12mm, 위아래 금속 띠'}${t.w >= 1500 ? '. 두 짝' : ''}. 눈높이에 부딪힘 막는 띠`, u: t.ext ? `${DOOR_U[cl].toFixed(1)} 이하` : '해당 없음', hw: '바닥 경첩(플로어힌지), 긴 손잡이, 아래 잠금, 끼임 방지. 문턱 없음' };
  if (!t.ext && t.style === '현관문' && isComplex(p)) return { body: '방화문(60분급, 시험성적서 확인) + 금속 문틀, 문풍지', u: `${DOOR_U[cl].toFixed(1)} 안팎(확인)`, hw: '디지털 도어록, 도어클로저(저절로 닫힘), 경첩 4개, 외시경' };
  if (t.ext && (isFold(t.style) || isSlide(t.style) || /유리|테라스|발코니|시스템/.test(t.style))) return { body: `단열 알루미늄 또는 PVC 틀 + ${WIN_U[cl] > 1.6 ? '로이 복층' : '로이 삼중'} 강화유리`, u: `${Math.min(DOOR_U, WIN_U[cl]).toFixed(1)} 이하`, hw: '다점 잠금, 손잡이, 방충망, 낮은 문턱+배수 레일' };
  if (t.ext) return { body: '단열 도어(문틀 열교 차단), 문풍지 이중', u: `${DOOR_U[cl].toFixed(1)} 이하`, hw: '디지털 도어록, 도어클로저, 경첩 4개, 말굽(스토퍼), 문턱 후레싱' };
  const hw = isSlide(t.style) ? '상부 레일, 댐퍼, 오목 손잡이' : isFold(t.style) ? '접이 레일, 경첩, 손잡이' : '경첩 3개, 레버 손잡이, 말굽(스토퍼)';
  if (/중문/.test(t.style)) return { body: '알루미늄 틀 + 강화유리 5mm 이상', u: '해당 없음', hw: '연동 레일 또는 경첩, 댐퍼, 손잡이' };
  return { body: wet ? 'ABS 도어(물에 강함) + 방수 문틀. 문 아래 틈 10~15로 환기' : 'ABS 또는 목재 도어 + 문틀', u: '해당 없음', hw: hw + (wet ? '. 안쪽 잠금(밖에서 비상 열림)' : '') };
}
/** 만드는 크기(창틀 바깥): 개구부에서 사방 10 여유. 문은 바닥 쪽 여유 없음 */
const makeSize = t => t.kind === 'open' ? '-' : t.kind === 'window' ? `${nf(t.w - 20)} × ${nf(t.h - 20)}` : `${nf(t.w - 20)} × ${nf(t.h - 10)}`;
const where = (t, one) => { const m = new Map(); t.items.forEach(i => { const inner = i.rooms.map(r => r.name).join('↔'), s = `${one ? '' : i.floor.name + ' '}${inner}${i.face ? `(${{ N: '북', S: '남', E: '동', W: '서' }[i.face]})` : ''}`; m.set(s, (m.get(s) || 0) + 1); }); return [...m].map(([s, n]) => n > 1 ? `${s} ${n}개` : s).join(', '); };

/* ---------- 창·문 입면 ---------- */
function elev(t, x, y, k) { // (x,y)=왼쪽 위. 방 안에서 본 모습
  const W = t.w * k, H = t.h * k, f = 45 * k, sash = 55 * k; let s = '';
  if (t.kind === 'open') return F.rect(x, y, W, H, { w: LW.main, dash: 'dash' }) + F.line(x, y, x + W, y + H, { w: LW.hair, dash: 'dash' }) + F.line(x + W, y, x, y + H, { w: LW.hair, dash: 'dash' });
  const door = t.kind === 'door', ix = x + f, iy = y + f, iw = W - 2 * f, ih = H - (door ? f : 2 * f);
  s += F.rect(x, y, W, H, { w: LW.cut, fill: '#fff' }) + F.rect(ix, iy, iw, ih, { w: LW.thin });
  const pane = (a, w) => F.rect(a, iy, w, ih, { w: LW.thin }) + F.rect(a + sash, iy + sash, w - 2 * sash, ih - 2 * sash, { w: LW.thin }) + F.line(a + sash + 1, iy + ih * 0.45, a + sash + 3.2, iy + ih * 0.45 - 2.2, { w: LW.hair }) + F.line(a + sash + 1, iy + ih * 0.45 + 1.4, a + sash + 4.4, iy + ih * 0.45 - 2, { w: LW.hair });
  const arrow = (cx, dir, L = 3) => { const cy = iy + ih * 0.62; return F.line(cx - dir * L, cy, cx + dir * L, cy, { w: LW.thin }) + F.poly([[cx + dir * L, cy], [cx + dir * (L - 1.4), cy - 0.8], [cx + dir * (L - 1.4), cy + 0.8]], { fill: '#000', w: LW.hair }); };
  if (t.style === '유리문') { const two = t.w >= 1500, n = two ? 2 : 1, w = iw / n; for (let i = 0; i < n; i++) { const a = ix + w * i, hx = two ? (i ? a + 2 : a + w - 2) : a + w - 2.4; s += F.rect(a, iy, w, ih, { w: LW.main }) + F.line(a, iy + 100 * k, a + w, iy + 100 * k, { w: LW.thin }) + F.line(a, iy + ih - 150 * k, a + w, iy + ih - 150 * k, { w: LW.thin }) + F.line(hx, iy + ih * .35, hx, iy + ih * .7, { w: .6 }) + F.line(a + w * .3, iy + ih * .3, a + w * .3 + 3, iy + ih * .3 - 3, { w: LW.hair }); } return s + F.line(x - 2, y + H, x + W + 2, y + H, { w: LW.cut }); }
  const dash = pts => F.poly(pts, { close: false, w: LW.hair, dash: 'dash' });
  if (door && !/중문|유리|테라스|폴딩/.test(t.style)) {
    if (/양개/.test(t.style)) s += F.line(ix + iw / 2, iy, ix + iw / 2, iy + ih, { w: LW.main });
    if (isSlide(t.style)) s += F.rect(ix + 1.6, iy + ih * 0.42, 0.9, 3.4, { w: LW.thin }) + arrow(ix + iw / 2, 1);
    else s += dash([[ix + iw, iy], [ix, iy + ih / 2], [ix + iw, iy + ih]]) + F.rect(ix + iw - 3.4, iy + ih * 0.52, 2.2, 0.7, { w: LW.thin, fill: '#fff' });
    if (t.ext) s += F.rect(ix + iw * 0.3, iy + ih * 0.14, iw * 0.4, ih * 0.16, { w: LW.thin }) + F.line(x - 2, y + H, x + W + 2, y + H, { w: LW.cut });
    return s;
  }
  if (isFold(t.style)) { const n = Math.max(3, Math.round(t.w / 800)); for (let i = 0; i < n; i++) s += pane(ix + iw / n * i, iw / n) + dash([[ix + iw / n * (i + i % 2), iy], [ix + iw / n * (i + 1 - i % 2), iy + ih / 2], [ix + iw / n * (i + i % 2), iy + ih]]); return s; }
  if (isSlide(t.style) || /중문/.test(t.style)) { const n = t.w > 3600 ? 4 : /3연동/.test(t.style) ? 3 : 2; for (let i = 0; i < n; i++) s += pane(ix + iw / n * i, iw / n) + arrow(ix + iw / n * (i + 0.5), n === 4 ? (i === 1 ? -1 : i === 2 ? 1 : 0) || (i ? -1 : 1) : i ? -1 : 1, Math.min(3, iw / n * 0.25)); return s; }
  s += pane(ix, iw);
  if (isFix(t.style)) return s + F.text(ix + iw / 2, iy + ih * 0.7, '고정', { size: 2.2 });
  if (isProj(t.style)) return s + dash([[ix, iy + ih], [ix + iw / 2, iy], [ix + iw, iy + ih]]);
  s += dash([[ix + iw, iy], [ix, iy + ih / 2], [ix + iw, iy + ih]]);
  if (isTilt(t.style)) s += dash([[ix, iy + ih], [ix + iw / 2, iy], [ix + iw, iy + ih]]);
  return s;
}

function windowSheets(p, d) {
  const types = openingTypes(d), out = []; let no = 501;
  const orphan = d.floors.reduce((a, f) => a + f.orphans.length, 0), bad = types.filter(t => t.items.some(i => !i.fits)).map(t => t.tag);
  if (!types.length) return [];
  const notes = ['그림은 방 안에서 본 모습이다. 화살표는 미는 방향, 점선이 모이는 꼭짓점은 경첩(돌쩌귀) 쪽이다.', '치수는 벽에 뚫는 크기(개구부)다. 창틀은 사방 10mm 작게 만들고 틈은 저팽창 폼으로 채운다.',
    '골조가 선 뒤 개구부를 3곳(위·가운데·아래)씩 직접 재고 주문한다. 이 도면 치수만 보고 주문하지 않는다.', '여닫는 방향(좌·우)은 평면도를 따른다.', ...(types.some(t => t.kind === 'open') ? ['OP는 문 없이 뚫린 곳이다. 평면도에는 번호를 쓰지 않는다.'] : []),
    `창 열관류율(열이 새는 정도, 낮을수록 좋음) 한도는 ${climateOf(p)}지역 ${WIN_U[climateOf(p)]}, 창틀까지 포함한 값이다. 근거: 건축물의 에너지절약설계기준 별표1, 국토교통부고시 제2026-360호(2026.7.8 시행). 2026-12-30 원문 확인.`,
    '납품 때 창호 시험성적서와 모델명을 대조한다. 유리 구성은 제안이고 성적서 값이 기준이다.',
    ...(bad.length ? [`확인 필요: ${bad.join(', ')} 폭이 벽보다 크다. 평면을 고친다.`] : []), ...(orphan ? [`벽 위에 없는 창·문 ${orphan}개는 뺐다.`] : [])];
  // 입면: 가로로 채우고 넘치면 다음 줄, 다음 장
  const maxW = Math.max(...types.map(t => t.w)), maxH = Math.max(...types.map(t => t.h)), n = F.pickScale(maxW + 1300, maxH + 1600, AREA.w, 135, [50, 60, 100, 150]), k = 1 / n;
  const pages = [], cw = t => Math.max(t.w * k + 18, 40); let page = [], x = AREA.x, y = AREA.y, row = [];
  const endRow = () => { if (!row.length) return; const h = Math.max(...row.map(c => c.t.h * k)) + 34; if (y + h > AREA.y + AREA.h) { pages.push(page); page = []; y = AREA.y; }
    const gap = Math.min(14, (AREA.w - row.reduce((a, c) => a + c.w, 0)) / row.length); let cx = AREA.x + gap / 2; row.forEach(c => { page.push({ ...c, x: cx, y, h }); cx += c.w + gap; }); y += h; row = []; x = AREA.x; };
  types.forEach(t => { const w = cw(t); if (x + w > AREA.x + AREA.w) endRow(); row.push({ t, w }); x += w; }); endRow(); pages.push(page);
  pages.forEach((pg, i) => {
    let b = '';
    for (const c of pg) { const t = c.t, H = t.h * k, W = t.w * k, bx = c.x + 12 + (c.w - 14 - W) / 2, base = c.y + c.h - 18, cx = bx + W / 2;
      b += elev(t, bx, base - H, k) + F.dimH(bx, bx + W, base + 5, nf(t.w), { from: base }) + F.dimV(base - H, base, bx - 5, nf(t.h), { from: bx });
      b += F.circle(cx, base - H - 7, 4.2, { w: LW.main, fill: '#fff' }) + F.text(cx, base - H - 7, t.tag, { size: t.tag.length > 3 ? 2.4 : 3, bold: true, mid: true });
      b += F.text(cx, base + 10, `${t.style} ${t.items.length}개`, { size: 2.7, bold: true }) + F.text(cx, base + 13.8, t.kind === 'window' ? `바닥에서 창 아래까지 ${span(t.items.map(i => i.sill))}` : t.kind === 'door' ? (t.ext ? '바깥 문' : '실내 문') : '문 없음', { size: 2.1 }); }
    out.push(F.sheet({ id: 'A-' + no, no: 'A-' + no, title: pages.length > 1 ? `창호도(입면) ${i + 1}` : '창호도(입면)', scale: '1:' + n, project: p, body: b, notes })); no++;
  });
  // 표
  const cols = [[11, '번호'], [24, '종류'], [25, '개구부\n(폭×높이)'], [25, '만드는 크기\n(창틀 바깥)'], [17, '창턱\n높이'], [10, '개수'], [58, '위치'], [66, '틀·유리·문짝'], [22, '열관류율\nW/㎡K'], [62, '하드웨어(부속)']].map(([w, label], i) => ({ w, label, align: i < 6 || i === 8 ? 'middle' : 'start' }));
  const rows = types.map(t => { const s = spec(t, p); return [t.tag, t.style, `${nf(t.w)} × ${nf(t.h)}`, makeSize(t), t.kind === 'window' ? span(t.items.map(i => i.sill)) : '-', String(t.items.length), where(t, d.floors.length === 1), s.body, s.u, s.hw]; });
  const sum = kind => { const a = types.filter(t => t.kind === kind && t.ext); return a.reduce((s, t) => s + t.w * t.h * t.items.length / 1e6, 0); };
  const size = bigFont(cols, rows, 2.3, AREA.h - 14);
  paginate(cols, rows, size, AREA.h - 14).forEach((part, i, all) => {
    const tb = F.table(AREA.x, AREA.y + 8, cols, part, { size });
    const foot = i === all.length - 1 ? F.text(AREA.x, AREA.y + 14 + tb.h, `창 ${types.filter(t => t.kind === 'window').reduce((s, t) => s + t.items.length, 0)}개, 문 ${types.filter(t => t.kind === 'door').reduce((s, t) => s + t.items.length, 0)}개. 바깥 창 넓이 ${sum('window').toFixed(1)}㎡, 바깥 문 넓이 ${sum('door').toFixed(1)}㎡.`, { size: 2.6, anchor: 'start' }) : '';
    out.push(F.sheet({ id: 'A-' + no, no: 'A-' + no, title: all.length > 1 ? `창호표 ${i + 1}` : '창호표', scale: '', project: p, body: F.text(AREA.x, AREA.y + 4, '창호표: 이 표 그대로 견적을 받는다', { size: 3.4, bold: true, anchor: 'start' }) + tb.svg + foot, notes })); no++;
  });
  return out;
}
/** 한 장에 다 들어가는 가장 큰 글자 크기(없으면 min) */
const bigFont = (cols, rows, min, maxH) => [2.9, 2.7, 2.5].find(s => F.table(0, 0, cols, rows, { size: s }).h <= maxH) || min;
/** 표가 한 장을 넘으면 나눈다 */
function paginate(cols, rows, size, maxH) {
  const out = []; let cur = [];
  for (const r of rows) { if (cur.length && F.table(0, 0, cols, [...cur, r], { size }).h > maxH) { out.push(cur); cur = []; } cur.push(r); }
  if (cur.length) out.push(cur); return out;
}

/* ---------- 실내재료마감표 ---------- */
function finishOf(r, f, fin, frame) {
  const board = frame ? '석고보드 2겹' : '석고보드', T = { bath: ['미끄럼 방지 타일(C2 이상 접착제)', '없음', `타일 / ${frame ? '시멘트보드' : '미장 바탕'}`, 'SMC 천장재 또는 방수 석고보드+방수 페인트', '바닥 전체, 샤워 벽 1,800 이상, 나머지 벽 300 이상', '바닥 물매 1/100~1/50. 문턱 안쪽이 복도보다 낮게'],
    utility: ['타일', '타일 100', `${fin.wall} 또는 수성 페인트 / 방수 석고보드`, '수성 페인트 / 방수 석고보드', '바닥 전체, 벽 300 이상', '바닥 배수구. 세탁기 자리 급배수'], boiler: ['타일', '타일 100', '수성 페인트 / 방수 석고보드', '수성 페인트 / 방수 석고보드', '바닥 전체, 벽 300 이상', '환기구와 연통은 제조사 기준. 가스는 자격자 시공'],
    entry: ['포세린 타일', '타일 또는 석재 100', `${fin.wall} / ${board}`, `천장지 / ${board}`, '바닥 1겹(권장)', '거실 바닥보다 50~100 낮게'], stairs: ['목재 디딤판 또는 같은 마루', '옆판', `${fin.wall} / ${board}`, `천장지 / ${board}`, '-', '난간, 손잡이, 발밑 조명'], lift: ['승강로(바닥 없음), 피트 방수', '-', '승강로 벽. 마감 없음', '-', '피트 바닥·벽 전체', '카 안 마감은 승강기 업체. 승강장 문틀 둘레 마감 맞춤'], kitchen: [fin.floor, 'MDF 60~80', `${fin.wall} / ${board}. 싱크 앞 타일 600`, `천장지 / ${board}`, '-', '싱크 하부장 안 배관은 점검되게'],
    storage: [fin.floor, 'MDF 60~80', `수성 페인트 / ${board}`, `수성 페인트 / ${board}`, '-', '벽에 붙는 짐 뒤 결로 주의. 50 띄움'], dress: [fin.floor, 'MDF 60~80', `${fin.wall} / ${board}`, `천장지 / ${board}`, '-', '환기구 또는 문 아래 틈. 바깥벽 쪽 옷장은 50 띄움'] };
  const cold = ['포세린 타일(바탕 모르타르, 온수관 없음)', '타일 100', '수성 페인트 / 석고보드 또는 미장', '석고 텍스 또는 노출+도장', '-'];
  Object.assign(T, { shop: [...cold, '입주 업종이 마감을 바꿀 수 있음. 어디까지 해 줄지 계약서에'], office: [...cold, '바닥 콘센트 자리 먼저 정함'], core: ['석재 또는 포세린(미끄럼 방지)', '석재 100', '불연 도장 / 미장', '불연 도장 / 미장', '-', '대피 길이라 불에 안 타는 재료만. 손잡이·논슬립'] });
  return T[r.type] || [fin.floor, 'MDF 60~80', `${fin.wall} / ${board}`, `천장지 / ${board}`, '-', r.type === 'master' || r.type === 'bed' || r.type === 'living' ? '커튼 박스 자리에 합판 보강' : '-'];
}
function finishSheets(p, d) {
  const fin = p.house.finishes, frame = ['목구조', '경량철골'].includes(sysOf(p));
  const cols = [[26, '방'], [16, '넓이\n㎡'], [44, '바닥'], [26, '걸레받이'], [54, '벽(마감 / 바탕)'], [50, '천장(마감 / 바탕)'], [15, '천장\n높이'], [43, '방수'], [46, '챙길 것']].map(([w, label], i) => ({ w, label, align: [0, 1, 6].includes(i) ? 'middle' : 'start' }));
  const rows = d.floors.flatMap(f => f.rooms.filter(r => !ROOM_TYPES[r.type]?.noArea).map(r => { const v = finishOf(r, f, fin, frame); return [`${d.floors.length > 1 ? f.name + ' ' : ''}${r.name}`, r.area.toFixed(1), v[0], v[1], v[2], v[3], nf(f.ceiling), v[4], v[5]]; }));
  if (!rows.length) return [];
  const notes = ['넓이는 벽 중심선 기준이다. 타일·마루는 물량표의 주문량으로 산다.', '젖는 방(욕실·다용도실)은 일반 석고보드 금지. 시멘트보드나 방수 석고보드를 쓴다.', '마감 순서: 천장, 벽 타일, 바닥 타일, 도배, 마루, 걸레받이, 실리콘.', '방바닥 모르타르가 마른 뒤 마루를 깐다. 습도계로 재고 마루 제조사 기준(보통 함수율 4~5% 이하, 확인 필요)을 맞춘다.', '도배·마루·페인트는 친환경 등급(HB 마크, SE0·E0)을 확인한다.', '난연·준불연 의무는 건물 용도와 규모로 달라진다. 법규 화면과 건축사에게 확인한다.', '방수 높이는 실무 대표값. ' + REF];
  const room = AREA.h - 14 - 66, size = bigFont(cols, rows, 2.35, room), pages = paginate(cols, rows, size, room);
  return pages.map((part, i) => {
    const tb = F.table(AREA.x, AREA.y + 8, cols, part, { size }); let b = F.text(AREA.x, AREA.y + 4, '실내재료마감표', { size: 3.4, bold: true, anchor: 'start' }) + tb.svg;
    if (i === pages.length - 1) { const y = AREA.y + tb.h + 20;
      b += F.text(AREA.x, y - 4, '바깥 마감표', { size: 3.4, bold: true, anchor: 'start' }) + F.table(AREA.x, y, [{ w: 40, label: '부위', align: 'middle' }, { w: 90, label: '재료' }, { w: 190, label: '시공할 때' }], [
        ['외벽', skin(p) === fin.ext ? `${fin.ext} (색 ${fin.extColor})` : `치장벽돌 0.5B(조적 벽 기본). 화면에서 고른 '${fin.ext}'는 이 벽 구성에 없음`, '땅에서 200 이상 띄운다. 색은 A4 크기 견본을 햇빛 아래서 고른다'], ['지붕', d.mainRoof?.type === '평지붕' ? '노출 방수시트(TPO·PVC 1.5T)' : `${fin.roof} (색 ${fin.roofColor})`, d.mainRoof?.type === '평지붕' ? '물매 1/50 이상, 배수구 2곳 이상. 상세 D-104' : '후레싱·용마루·처마 부속은 같은 회사 제품으로'],
        ['처마 밑', '통기 소핏(구멍 뚫린 처마 천장재)', '벌레망을 같이 넣는다'], ['홈통', '컬러강판 또는 PVC', '물은 우리 땅 배수로로. 옆집으로 떨어지면 안 된다'], ['현관·데크 바닥', '거친 면 석재 또는 외부용 타일', '물매 1/50, 물이 집 반대쪽으로'] ], { size }).svg; }
    return F.sheet({ id: 'A-' + (601 + i), no: 'A-' + (601 + i), title: pages.length > 1 ? `실내재료마감표 ${i + 1}` : '재료마감표', project: p, body: b, notes });
  });
}

/* ---------- 벽 종류표 ---------- */
function wallSheet(p, d) {
  const sys = sysOf(p), W = { ext: { L: 0, A: 0 }, dry: { L: 0, A: 0 }, wet: { L: 0, A: 0 }, party: { L: 0, A: 0 } }, of = bld(p, d).of;
  d.floors.forEach(f => f.walls.forEach(w => { const wet = w.rooms.some(id => { const r = f.rooms.find(q => q.id === id); return r && wetRoom(r); }), t = W[w.ext ? 'ext' : of.size && of.get(w.rooms[0]) !== of.get(w.rooms[1]) ? 'party' : wet ? 'wet' : 'dry']; t.L += w.len / 1000; t.A += w.len * f.height / 1e6 - w.openings.reduce((s, o) => s + o.w * o.h / 1e6, 0); }));
  if (!W.ext.L) return [];
  const uE = wallU(sys, true, p.site.climate), uI = wallU(sys, false), n = 10; let b = F.text(AREA.x, AREA.y + 4, '벽 종류표', { size: 3.4, bold: true, anchor: 'start' });
  const kinds = [['EW1', '바깥벽', uE, W.ext, true, `열관류율 ${uE.U.toFixed(3)} W/㎡K`], ['IW1', '안벽(마른 방끼리)', uI, W.dry, false, '양쪽 석고보드 이음매를 엇갈리게'], ['IW2', '안벽(욕실·다용도실 쪽)', uI, W.wet, false, '젖는 쪽은 시멘트보드 또는 방수 석고보드, 그 위 방수+타일'], ...(W.party.L ? [['PW1', '세대 경계벽(집·가게·공용 사이)', partyU(p), W.party, false, '내화구조. 위층 바닥 밑까지 막는다. 상세 D-111']] : [])].filter(q => q[3].L > 0);
  let y = AREA.y + 9;
  kinds.forEach(([tag, name, u, q, ext, memo]) => {
    const L = u.rows, T = L.reduce((s, l) => s + l.t, 0), v = view(AREA.x + 3, y + 16, n), len = 720, x0 = L[0].x0; let s = '';
    s += F.text(AREA.x, y + 5, `${tag}  ${name}`, { size: 3.2, bold: true, anchor: 'start' });
    L.forEach(l => { if (l.t >= 5) s += v.box(0, -(l.x1 - x0), len, l.t, { h: l.h, w: l.struct ? LW.cut : LW.thin }); else s += v.ln([[0, -(l.x0 - x0)], [len, -(l.x0 - x0)]], { w: LW.main, dash: 'dash' }); });
    L.filter(l => /스터드/.test(l.name)).forEach(l => { for (let x = 60; x < len; x += 406) s += studPlan(v, x, -(l.x1 - x0), l.t, sys); });
    s += v.dv(-T, 0, len + 60, nf(T), { from: len, right: true }) + v.tx(len / 2, 15, ext ? '바깥' : '방', { size: 2.1 }) + v.tx(len / 2, -T - 35, ext ? '안' : '방', { size: 2.1 });
    const tb = F.table(AREA.x + 96, y + 2, [{ w: 80, label: '층(' + (ext ? '바깥→안' : '한쪽→반대쪽') + ')' }, { w: 24, label: '두께 mm', align: 'end' }, { w: 32, label: '열전도율 W/mK', align: 'end' }, { w: 32, label: '열저항 ㎡K/W', align: 'end' }], L.map((l, i) => [tag === 'IW2' && !i && /석고보드 2겹/.test(l.name) ? '시멘트보드 또는 방수 석고보드(젖는 쪽)' : l.name, l.t, l.lam || '-', l.R == null ? '제외(통기층 바깥)' : l.R ? l.R.toFixed(3) : '-']), { size: 2.3 });
    s += tb.svg; const x = AREA.x + 268; [`두께 ${nf(T)}mm`, `길이 ${q.L.toFixed(1)}m`, `넓이 ${q.A.toFixed(1)}㎡ (창·문 뺌)`, ...F.wrap(memo, 21)].forEach((t, i) => { s += F.text(x + 1, y + 7 + i * 4.2, t, { size: 2.4, anchor: 'start' }); });
    b += s; y += Math.max(tb.h + 10, T / n + 28);
  });
  return [F.sheet({ id: 'A-611', no: 'A-611', title: '벽 종류표', scale: '1:' + n, project: p, body: b, notes: ['넓이는 층고 기준이고 박공 삼각벽은 빠져 있다. 주문량은 물량표를 본다.', '열관류율은 층별 두께÷열전도율을 더해서 뒤집은 값이다. 표면 열저항은 실내 0.11, 실외 0.043(통기층이 있으면 0.11)을 썼다(기준값, 원문 확인 필요).', '스터드 층의 열전도율은 뼈대와 단열재를 합친 대표값이다. 제출용 계산은 건축사가 성적서 값으로 다시 한다.', '선반·TV·세면대·에어컨 자리는 석고보드를 덮기 전에 합판 12mm 이상을 넣고 사진을 남긴다.', ...(sys === '조적' ? ['조적조는 지진에 약하다. 벽 길이·높이·테두리보 기준은 구조 검토를 받아야 한다.'] : []), REF] })];
}
/** 스터드 평단면. 목재=가위표 네모, 스틸=ㄷ자 */
export function studPlan(v, x, z, depth, sys) {
  if (sys === '경량철골') return v.box(x, z, 45, depth, { w: LW.hair }) + v.ln([[x + 45, z + 12], [x + 45, z], [x, z], [x, z + depth], [x + 45, z + depth], [x + 45, z + depth - 12]], { w: LW.cut });
  return v.box(x, z, 38, depth, { w: LW.main }) + v.ln([[x, z], [x + 38, z + depth]], { w: LW.hair }) + v.ln([[x + 38, z], [x, z + depth]], { w: LW.hair });
}

export const sheets = (project, d) => [...windowSheets(project, d), ...finishSheets(project, d), ...wallSheet(project, d)];
