// 카카오맵 불러오기와 좌표 셈. 열쇠는 kimjubo.github.io 에서만 듣는 공개용 JavaScript 키다(REST·Admin 키는 넣지 않는다).
const KEY = '207851b21ce961e5cea17bb20ac30576';
export const HOME = 'https://kimjubo.github.io/jipjitgi/#place';
let wait;
/** 지도 도구를 한 번만 부른다. 막힌 곳(claude.ai 아티팩트 등)이면 오류 */
export function loadKakao() {
  return wait ||= new Promise((ok, no) => {
    const s = document.createElement('script'), t = setTimeout(() => no(new Error('시간 초과')), 12000), bad = m => { clearTimeout(t); s.remove(); no(new Error(m)); };
    s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KEY}&autoload=false&libraries=services`; s.onerror = () => bad('지도 주소가 막힘');
    s.onload = () => globalThis.kakao?.maps?.load ? kakao.maps.load(() => { clearTimeout(t); ok(kakao.maps); }) : bad('지도 도구가 안 열림'); document.head.append(s);
  }).catch(e => { wait = null; throw e; });
}
/** 위도 1도, 경도 1도의 길이(m) */
export const perDeg = lat => { const r = lat * Math.PI / 180; return [111132.92 - 559.82 * Math.cos(2 * r) + 1.175 * Math.cos(4 * r), 111412.84 * Math.cos(r) - 93.5 * Math.cos(3 * r)]; };
/** 기준점에서 동쪽 x, 남쪽 z(m) ↔ 위경도 */
export const toLL = (o, [x, z]) => { const [a, b] = perDeg(o.lat); return [o.lat - z / a, o.lng + x / b]; };
export const toXZ = (o, [lat, lng]) => { const [a, b] = perDeg(o.lat); return [(lng - o.lng) * b, (o.lat - lat) * a]; };

/** 주소나 장소 이름 찾기 → [{name, lat, lng}] */
export async function search(M, q) {
  const S = M.services, ask = f => new Promise(r => { const t = setTimeout(() => r(null), 8000); f((d, st) => { clearTimeout(t); r(st === S.Status.OK ? d : st === S.Status.ZERO_RESULT ? [] : null); }); });
  const a = await ask(cb => new S.Geocoder().addressSearch(q, cb)), b = a?.length ? [] : await ask(cb => new S.Places().keywordSearch(q, cb)); if (a === null && b === null) throw new Error('찾기 실패');
  return [...(a || []).map(d => [d.address_name, d]), ...(b || []).map(d => [`${d.place_name}, ${d.road_address_name || d.address_name}`, d])].slice(0, 6).map(([name, d]) => ({ name, lat: +d.y, lng: +d.x }));
}
/** 땅 둘레 길거리 사진 자리. 방향마다 가까운 것 하나, 같은 사진은 한 번만 */
export async function panos(M, o) {
  const C = new M.RoadviewClient(), near = ([x, z], r) => new Promise(ok => { const t = setTimeout(() => ok(null), 6000), [a, b] = toLL(o, [x, z]); C.getNearestPanoId(new M.LatLng(a, b), r, id => { clearTimeout(t); ok(id || null); }); }), seen = new Set(), out = [];
  const D = [['남쪽', 0, 1], ['북쪽', 0, -1], ['동쪽', 1, 0], ['서쪽', -1, 0]], got = await Promise.all([18, 40].flatMap(r => D.map(async ([n, x, z]) => [n, r, await near([x * r, z * r], Math.round(r * .8))])));
  for (const [n, r, id] of got) if (id && !seen.has(id)) { seen.add(id); out.push({ id, name: `${n}${r > 20 ? ' 멀리' : ''}` }); } return out;
}
