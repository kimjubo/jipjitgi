// 둘레 건물 읽기 검사. LIVE=1 이면 실제 서버에서 한 곳을 받아 본다(인터넷 필요).
import { tileId, readTile, far, guess, around } from '../js/place/around.js';
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? '통과' : '실패', m); };
ok([[0, 0, 0], [1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0], [2, 0, 0]].map(a => tileId(...a)).join() === '0,1,2,3,4,5', '조각 순번'); { const s = new Set(); for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) s.add(tileId(4, x, y)); ok(s.size === 256 && Math.min(...s) === 85 && Math.max(...s) === 340, '확대 4의 순번이 겹치거나 비지 않음'); }
const sq = (x, z, r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]]; ok(far(sq(0, 0, 5)) === 0, '원점을 품은 건물은 거리 0'); ok(Math.abs(far(sq(30, 0, 5)) - 25) < 1e-9, '동쪽 25m'); ok(Math.abs(far(sq(30, 40, 0.001)) - 50) < .01, '대각선 50m');
ok(guess(80) === 1 && guess(200) === 2 && guess(3000, { class: 'warehouse' }) === 1 && guess(900, { class: 'apartments' }) === 15, '층수 어림');
{ // 손으로 만든 조각: 층 building, 네모 하나, height 7.5
  const v = n => { const o = []; do { o.push(n > 127 ? n % 128 | 128 : n); n = Math.floor(n / 128); } while (n); return o; }, L = (f, b) => [...v(f << 3 | 2), ...v(b.length), ...b], S = s => [...new TextEncoder().encode(s)], zz = n => v(n < 0 ? -n * 2 - 1 : n * 2), d = new Uint8Array(new Float64Array([7.5]).buffer);
  const geo = [...v(9), ...zz(100), ...zz(100), ...v(26), ...zz(10), ...zz(0), ...zz(0), ...zz(10), ...zz(-10), ...zz(0), ...v(15)], t = readTile(new Uint8Array(L(3, [...L(1, S('building')), ...L(2, [...L(2, [0, 0]), 24, 3, ...L(4, geo)]), ...L(3, S('height')), ...L(4, [25, ...d]), 40, ...v(4096)]))); ok(JSON.stringify(t.building?.[0]) === '{"props":{"height":7.5},"rings":[[[100,100],[110,100],[110,110],[100,110]]],"size":4096}', '벡터 조각 풀기'); }
if (process.env.LIVE) { const a = await around({ lat: 37.556, lng: 126.905 }, 50); ok(a.length > 5 && a.every(b => b.dist <= 50 && b.floors >= 1 && b.pts.length >= 3), `망원동 50m 안 ${a.length}채`); }
console.log(bad ? `실패 ${bad}` : '전부 통과'); process.exit(bad ? 1 : 0);
