// 구조 예비 검토 공용: 가정값, 재료, 하중, 보 계산. 순수 함수(DOM 금지). 단위 N·mm·MPa, 하중은 kN/㎡·kN/m. 확인일 2026-12-30.
// 확인 방법: 정부·공공 사이트가 이 환경에서 직접 열리지 않아 검색 요약으로 대조했다. src 'checked'=검색으로 숫자 대조, 'known'=실무 지식이라 원문 확인 필요.
export const AS_OF = '2026-12-30';
export const NOT_CALC = '예비 검토야. 구조계산서가 아니야. 허가·착공에 쓰는 구조안전 확인은 건축사나 건축구조기술사가 해.';

/** 목재 기준허용응력 MPa. Fb 휨, Fv 전단, E 탄성계수, Em 좌굴용, Fc 세로압축, Fp 가로압축 */
export const WOOD = {
  spf: { label: 'SPF 2등급(수입 구조목)', Fb: 6.03, Fv: 0.93, E: 9650, Em: 3516, Fc: 7.93, Fp: 2.93, src: 'known', note: '북미 NDS의 SPF No.1/No.2 값 환산. 국내 기준(KDS 41 33 02) 원문 대조 필요' },
  larch: { label: '낙엽송류 2등급', Fb: 6.0, Fv: 0.65, E: 10500, Em: 3800, Fc: 7.5, Fp: 2.9, src: 'checked', note: '휨 6.0, 전단 0.65, 탄성 10,500은 국내 설계 예시로 대조. 압축은 대표값' },
  pine: { label: '소나무류 2등급(국산)', Fb: 6.0, Fv: 0.5, E: 9000, Em: 3280, Fc: 6.0, Fp: 2.4, src: 'checked', note: '휨 6.0, 전단 0.5, 탄성 9,000은 옛 건축구조설계기준 표. 압축은 대표값' }
};
export const LVL = { label: 'LVL 1.9E', Fb: 17.9, Fv: 1.96, E: 13100, Fp: 5.2 };
/** 허용지내력 kN/㎡(1㎡가 버티는 무게). 건축물의 구조기준 등에 관한 규칙 별표 8 취지 */
export const SOILS = [['50', '모름·약한 땅으로 가정 (50)'], ['100', '모래 또는 점토 (100)'], ['150', '모래 섞인 점토 (150)'], ['200', '자갈·모래 섞임 (200)'], ['300', '자갈 (300)'], ['1000', '무른 암반 (1,000)'], ['30', '매립지·논 등 아주 약함 (30)']];
/** 기본지상적설하중 kN/㎡. ok=검색으로 대조한 지역 */
export const SNOW = [['0.5', '서울·경기·충청·대구·부산·광주 등 (0.5)'], ['0.65', '정읍 (0.65)'], ['0.7', '목포 (0.7)'], ['1', '울진 (1.0)'], ['3', '속초·강릉 (3.0)'], ['7', '대관령 (7.0)'], ['10', '울릉 (10.0)']];
export const WINDS = [['28', '서울·내륙 (28)'], ['32', '서해안·충청 해안 (32)'], ['36', '동해안·남해안 (36)'], ['40', '부산·목포 해안 (40)'], ['44', '제주·섬 (44)']];

const north = /속초|춘천|고성|양구|양양|인제|철원|평창|화천|홍천|횡성/;
/** 주소·기후에서 고른 처음 값. 사용자가 고치면 ext.engineering 값이 이긴다 */
export function guess(p) {
  const a = p.meta?.address || '', jeju = /제주|서귀포/.test(a) || /제주/.test(p.site?.climate || '');
  return {
    snow: /울릉/.test(a) ? 10 : /대관령/.test(a) ? 7 : /강릉|속초|고성군|양양/.test(a) && !/경남/.test(a) ? 3 : /울진/.test(a) ? 1 : /목포/.test(a) ? .7 : /정읍/.test(a) ? .65 : .5,
    wind: jeju || /울릉/.test(a) ? 44 : /부산|목포|여수|통영|거제/.test(a) ? 40 : /강릉|속초|포항|울산|울진|양양/.test(a) ? 36 : /인천|서산|태안|군산|보령|당진/.test(a) ? 32 : 28,
    zone: jeju || north.test(a) && !/경남/.test(a) ? 'II' : 'I'
  };
}
export const DEFAULTS = { snow: null, wind: null, zone: null, soil: 50, soilTested: false, species: 'spf', spacing: 406, innerBearing: true, innerShear: false, slabT: 210, frost: null };
export function engOpts(p) {
  const g = guess(p), e = { ...DEFAULTS, ...(p.ext?.engineering?.st || {}) }, num = (v, d, a, b) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(b, Math.max(a, +v)) : d;
  return { ...e, snow: num(e.snow, g.snow, 0, 15), wind: num(e.wind, g.wind, 20, 60), zone: e.zone || g.zone, soil: num(e.soil, 50, 10, 4000), spacing: num(e.spacing, 406, 200, 610), slabT: num(e.slabT, 210, 100, 400),
    frost: num(e.frost, { 중부1: 1200, 중부2: 1000, 남부: 700, 제주: 400 }[p.site?.climate] || 1000, 0, 2500), wood: WOOD[e.species] || WOOD.spf, guess: g };
}

/** 고정하중 kN/㎡ (자기 무게). 재료 무게를 더한 대표값 */
export function deadLoads(p, o) {
  const H = p.house, s = H.system, f = H.finishes || {}, frame = s === '목구조' || s === '경량철골', tile = /기와/.test(f.roof || ''), brick = /벽돌/.test(f.ext || '') ? 1.7 : /석|돌|현무암|화강/.test(f.ext || '') ? .8 : 0;
  const slab = 24 * o.slabT / 1000;
  return { frame,
    roof: frame ? (tile ? 1.0 : .6) : slab + (tile ? .9 : .5), flat: frame ? .9 : slab + 1.2, ceil: .25,
    floor: frame ? 1.6 : slab + 1.5,                                     // 온돌 방통 40mm(약 0.85)+장선·판·마감
    ext: (s === '목구조' ? .6 : s === '경량철골' ? .55 : s === '조적' ? 5.6 : 5.3) + (s === '조적' ? 0 : brick), int: s === '목구조' || s === '경량철골' ? .4 : s === '조적' ? 2.3 : 3.9 };
}
export const LIVE = { floor: 2.0, roof: 1.0, ceil: .5 };
/** 지붕 적설 kN/㎡. Sf=Cb·Ce·Ct·Is·Sg, 완만한 지붕은 지상적설(최대 1.0)보다 작게 안 본다 */
export function roofSnow(o, pitch) {
  const deg = Math.atan(pitch) * 180 / Math.PI, cs = deg <= 30 ? 1 : deg >= 70 ? 0 : (70 - deg) / 40, f = .7 * o.snow, low = deg < 15 ? Math.min(o.snow, 1) : 0;
  return { deg, cs, S: Math.max(f * cs, low) };
}

export const SIZES = { '2x6': 140, '2x8': 184, '2x10': 235, '2x12': 286 };
const CF = { '2x4': 1.5, '2x6': 1.3, '2x8': 1.2, '2x10': 1.1, '2x12': 1.0 };
const f1 = (v, k = 1) => Number(v.toFixed(k)).toLocaleString('ko-KR');
/**
 * 단순보 하나를 휨·전단·처짐으로 계산.
 * m 재료, b·d 단면(b는 겹 합친 폭), wD·wL kN/m, L mm(수평), CD 하중기간계수, Cr 반복부재계수, cf 치수계수, cos 지붕 기울기
 */
export function beam({ m, b, d, wD, wL, L, CD = 1, Cr = 1, cf = 1, cos = 1, limL = 360, limT = 240 }) {
  const w = wD + wL, S = b * d * d / 6, I = b * d ** 3 / 12, Fb = m.Fb * CD * Cr * cf, Fv = m.Fv * CD;
  const M = w * L * L / 8, V = w * Math.max(0, L / 2 - d), fb = M / S, fv = 1.5 * V / (b * d), k = cos * cos, Ls = L / cos;
  const def = q => 5 * q * k * Ls ** 4 / (384 * m.E * I), dL = def(wL), dT = def(w), r = { bend: fb / Fb, shear: fv / Fv, live: dL / (Ls / limL), total: dT / (Ls / limT) };
  const worst = Object.entries(r).sort((x, y) => y[1] - x[1])[0];
  const max = Math.min(Math.sqrt(8 * Fb * S / w), 2 * (Fv * b * d / 1.5 / w + d), cos * Math.cbrt(384 * m.E * I / (5 * limL * Math.max(1e-6, wL * k))), cos * Math.cbrt(384 * m.E * I / (5 * limT * w * k)));
  return { ratio: worst[1], by: { bend: '휨', shear: '전단', live: '사용하중 처짐', total: '전체 처짐' }[worst[0]], r, M, V, fb, Fb, fv, Fv, dL, dT, w, max, R: w * L / 2, ok: worst[1] <= 1.0001,
    calc: [`한 개가 받는 무게 w = ${f1(wD, 2)} + ${f1(wL, 2)} = ${f1(w, 2)} kN/m (1m마다 ${f1(w * 102, 0)}kg)`, `휨모멘트 M = w·L²/8 = ${f1(w, 2)}×${f1(L / 1000, 2)}²/8 = ${f1(M / 1e6, 2)} kN·m`,
      `휨응력 = M/S = ${f1(fb, 2)} / 허용 ${f1(Fb, 2)} MPa → ${f1(r.bend * 100, 0)}%`, `전단응력 = 1.5V/A = ${f1(fv, 2)} / 허용 ${f1(Fv, 2)} MPa → ${f1(r.shear * 100, 0)}%`,
      `처짐 = ${f1(dL, 1)}mm(사용하중, 한도 L/${limL}=${f1(Ls / limL, 1)}), ${f1(dT, 1)}mm(전체, 한도 L/${limT}=${f1(Ls / limT, 1)}) → ${f1(Math.max(r.live, r.total) * 100, 0)}%`] };
}
/** 장선·서까래: 버티는 가장 작은 규격 고르기. want가 있으면 그 규격만 */
export function pickJoist(o, L, D, Lv, opt = {}) {
  const run = s => { const g = beam({ m: o.wood, b: 38, d: SIZES[s], wD: D * o.spacing / 1000, wL: Lv * o.spacing / 1000, L, Cr: 1.15, cf: CF[s], ...opt }); return { size: s, ...g }; };
  const all = (opt.sizes || Object.keys(SIZES)).map(run), hit = all.find(x => x.ok);
  return { ...(hit || all.at(-1)), fits: !!hit, all };
}
const PLY = [['2x8 2겹', 184, 2, 0], ['2x10 2겹', 235, 2, 0], ['2x12 2겹', 286, 2, 0], ['2x12 3겹', 286, 3, 0], ['LVL 45×302 2겹', 302, 2, 1], ['LVL 45×356 2겹', 356, 2, 1], ['LVL 45×356 3겹', 356, 3, 1], ['LVL 45×406 3겹', 406, 3, 1], ['LVL 45×457 3겹', 457, 3, 1]];
export function pickHeader(o, L, wD, wL, CD = 1, onlyLvl = false) {
  let last; for (const [name, d, n, lvl] of PLY) { if (onlyLvl && !lvl) continue; const m = lvl ? LVL : o.wood, b = (lvl ? 45 : 38) * n, cf = lvl ? Math.min(1, (302 / d) ** .136) : CF[{ 184: '2x8', 235: '2x10', 286: '2x12' }[d]];
    last = { size: name, lvl: !!lvl, b, d, ...beam({ m, b, d, wD, wL, L, CD, cf }) }; if (last.ok) break; }
  const jack = Math.max(1, Math.ceil(last.R / (last.b * 38 * (last.lvl ? Math.min(LVL.Fp, o.wood.Fp) : o.wood.Fp)))); return { ...last, jack, calc: [...last.calc, `받침 기둥: 반력 ${f1(last.R / 1000, 1)}kN(${f1(last.R / 9.81, 0)}kg) → 양쪽에 38mm 기둥 ${jack}개씩`] };
}
/** 스터드(세로 기둥재) 압축+바람 휨 조합. P kN/개, wq kN/㎡ */
export function stud(o, d, H, P, wq, CD = 1.6) {
  const cf = d === 140 ? 1.3 : 1.5, cc = d === 140 ? 1.1 : 1.15, m = o.wood, A = 38 * d, S = 38 * d * d / 6, le = H, Fce = .822 * m.Em / (le / d) ** 2, one = cd => { const Fs = m.Fc * cd * cc, a = Fce / Fs, t = (1 + a) / 1.6; return Fs * (t - Math.sqrt(t * t - a / .8)); };
  const fc = P * 1000 / A, Fc1 = one(1), w = wq * o.spacing / 1000, fb = w * H * H / 8 / S, Fb = m.Fb * CD * 1.15 * cf, Fc2 = one(CD), comb = fc < Fce ? (fc / Fc2) ** 2 + fb / (Fb * (1 - fc / Fce)) : 9, bear = m.Fp * 1.25, ratio = Math.max(fc / Fc1, comb, fc / bear); // 깔도리 눌림: 받침 길이 38mm → 1.25배
  return { ratio, slender: H / d, calc: [`한 개가 받는 무게 P = ${f1(P, 2)} kN (${f1(P * 102, 0)}kg)`, `가는 정도(길이/폭) = ${f1(H, 0)}/${d} = ${f1(H / d, 1)} (50 이하여야)`, `압축응력 ${f1(fc, 2)} / 허용 ${f1(Fc1, 2)} MPa → ${f1(fc / Fc1 * 100, 0)}%`, `바람 휨 ${f1(fb, 2)} / 허용 ${f1(Fb, 2)} MPa, 압축과 합친 비율 ${f1(comb * 100, 0)}%`, `깔도리(벽 아래위 가로 나무) 눌림 ${f1(fc, 2)} / 허용 ${f1(bear, 2)} MPa → ${f1(fc / bear * 100, 0)}%`] };
}
export const n = f1;
export const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
export const sum = (a, f) => a.reduce((s, v) => s + f(v), 0);
