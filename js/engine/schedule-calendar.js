// 공정표용 달력: 공휴일, 장마, 동절기, 양생 온도 보정. 날짜는 내부에서 "일 번호"(정수)로 계산한다.
export const dn = d => { d = new Date(d); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
export const toDate = n => { const u = new Date(n * 864e5); return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()); };
/** 'YYYY-MM-DD' → 일 번호 | null */
export const parseDay = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m && +m[1] >= 2000 ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : null; };
const dow = n => (n + 4) % 7; // 0=일
const ymd = n => { const u = new Date(n * 864e5); return [u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate()]; };
const day = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;

// 음력 명절 양력 날짜. 2027은 월력요항(우주항공청 2026-06-29 발표)을 다룬 자료로 확인. 2028은 달력 사이트 대조, 2029는 계산값(확인 필요)
const LUNAR = { 2026: { seol: [2,17], buddha: [5,24], chuseok: [9,25] }, 2027: { seol: [2,7], buddha: [5,13], chuseok: [9,15] }, 2028: { seol: [1,27], buddha: [5,2], chuseok: [10,3] }, 2029: { seol: [2,13], buddha: [5,20], chuseok: [9,22] } };
const cache = new Map();
/** 그 해 공휴일 Map(일 번호 → 이름). 선거일·임시공휴일은 안 들어 있다 */
export function holidays(y) {
  if (cache.has(y)) return cache.get(y);
  const map = new Map(), put = (n, name) => map.set(n, map.has(n) ? map.get(n) + '·' + name : name), L = LUNAR[y], subs = [];
  put(day(y,1,1), '신정'); put(day(y,6,6), '현충일');
  if (L) for (const [k, name] of [['seol','설날'], ['chuseok','추석']]) { const c = day(y, ...L[k]); for (const n of [c-1, c, c+1]) put(n, name); subs.push({ days: [c-1, c, c+1], name, satOff: true }); }
  const fixed = [[3,1,'삼일절'], [5,1,'노동절'], [5,5,'어린이날'], ...(y >= 2026 ? [[7,17,'제헌절']] : []), [8,15,'광복절'], [10,3,'개천절'], [10,9,'한글날'], [12,25,'성탄절'], ...(L ? [[...L.buddha, '부처님오신날']] : [])];
  const clash = [];
  for (const [m, d, name] of fixed) { const n = day(y, m, d); if (map.has(n)) clash.push(n); put(n, name); if (dow(n) === 0 || dow(n) === 6 || clash.includes(n)) subs.push({ days: [n], name, force: true }); }
  for (const s of subs) { // 대체공휴일: 겹친 날 다음 첫 평일
    if (!s.force && !s.days.some(n => dow(n) === 0)) continue;
    let n = Math.max(...s.days) + 1; while (dow(n) === 0 || dow(n) === 6 || map.has(n)) n++; map.set(n, `대체공휴일(${s.name})`);
  }
  cache.set(y, map); return map;
}
export const holidayName = n => holidays(ymd(n)[0]).get(n) || '';

// 장마 평년(1991~2020) 시작·종료. 기상청 기상자료개방포털 장마 통계, 2026-12-30 확인
const RAIN = { 중부: [[6,25],[7,26]], 남부: [[6,23],[7,24]], 제주: [[6,19],[7,20]] };
export const region = climate => /제주/.test(climate) ? '제주' : /남부/.test(climate) ? '남부' : '중부';
// 월평균기온 어림값(℃). 양생 기간을 늘리는 데만 쓴다. 실제로는 현장 온도를 재야 한다.
const TEMP = { 중부1: [-5,-2,4,11,17,21.5,24,24.5,19,12,5,-2.5], 중부2: [-2,0.7,6,12.5,18,22.5,25.3,26,21.5,15,7.5,0], 남부: [1.5,3.8,8.5,14.4,19.3,23,26.2,26.7,22.2,16.5,9.7,3.4], 제주: [6,7,10,14,18,22,26,27,24,19,13,8] };
export const inRain = (n, climate) => { const [y] = ymd(n), [a, b] = RAIN[region(climate)]; return n >= day(y, ...a) && n <= day(y, ...b); };
export const inWinter = n => [12,1,2].includes(ymd(n)[1]);
export const tempOf = (n, climate) => (TEMP[climate] || TEMP[region(climate)] || TEMP.중부2)[ymd(n)[1] - 1];
export const RATE = { rain: 0.45, cold: 0.7 }; // 장마 31.5일 중 비 17.7일 → 일할 수 있는 날 약 45%. 동절기 70%는 기준값(확인 필요)

/** 하루에 나가는 진도(0~1). cal: work=현장(월~토), office=관청(월~금), cure=매일 */
export function dayRate(n, t, o) {
  if (t.cal === 'cure') return t.cure ? Math.min(1, (Math.max(tempOf(n, o.climate), t.cure === 'indoor' ? 15 : 5) + 10) / 30) : 1; // 적산온도: 20℃ 하루를 1로. 겨울엔 보온해서 5℃ 유지한다고 본다
  const w = dow(n); if (w === 0 || (w === 6 && (t.cal === 'office' || o.fiveDay)) || holidayName(n)) return 0;
  if (t.concrete && o.avoidWinter && inWinter(n)) return 0;
  if (o.noWeather) return 1;
  return (t.rain && inRain(n, o.climate) ? RATE.rain : 1) * (t.cold && inWinter(n) ? RATE.cold : 1);
}
export const firstDay = (n, t, o) => { let i = 0; while (dayRate(n, t, o) === 0 && i++ < 400) n++; return n; };
export function finishDay(start, t, o) { let left = Math.max(1, t.days), n = start, i = 0; for (;;) { left -= dayRate(n, t, o); if (left <= 1e-6 || i++ > 1500) return n; n++; } }

/** 간트 배경용: [from,to] 사이 장마·동절기 띠 [{kind,from,to}] (일 번호) */
export function weatherBands(from, to, climate) {
  const out = []; let cur = null;
  for (let n = from; n <= to + 1; n++) { const k = n > to ? '' : inRain(n, climate) ? 'rain' : inWinter(n) ? 'cold' : ''; if (cur && cur.kind !== k) { out.push(cur); cur = null; } if (k && !cur) cur = { kind: k, from: n, to: n }; if (cur) cur.to = n; }
  return out;
}
