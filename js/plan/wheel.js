// 휠체어 점검. 순수 함수(DOM 없음). 문 유효폭·복도 폭·현관 턱·욕실 회전 공간을 한데 묶어 지금 집에서 판정한다.
import { innerRect } from '../drawings/plan-parts.js';
import { fixturesOf } from '../drawings/sys/fixtures.js';
import { slotOn } from './geom.js';
import { LIFT, liftOf } from '../engine/lift.js';
import { isComplex } from '../data/uses.js';
import { unitsOf } from '../core/units.js';
export const WHEEL = { door: 900, frame: 80, hall: 1200, turn: 1500, step: 20, slope: 12 };
export const WHEEL_NOTE = '공공건물 등에 쓰는 편의시설 기준(장애인등편의법 시행규칙 별표 1)의 문 0.9m, 복도 1.2m, 턱 2cm를 빌려 왔어. 내 집은 의무가 아니야. 회전 지름 1.5m는 넉넉히 잡은 권장값이고, 최신 조문은 확인 필요.';
const m = v => (Math.round(v / 10) / 100).toLocaleString('ko-KR') + 'm';
/** 사각형 I 안에서 막는 것들(rects)을 피한 가장 큰 원의 지름 */
export function freeCircle(I, rects, step = 50) {
  let best = 0; for (let x = I.x; x <= I.x + I.w; x += step) for (let y = I.y; y <= I.y + I.h; y += step) {
    let r = Math.min(x - I.x, I.x + I.w - x, y - I.y, I.y + I.h - y); if (r * 2 <= best) continue;
    for (const b of rects) { const inside = x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h; r = inside ? 0 : Math.min(r, Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h))); if (r * 2 <= best) break; }
    best = Math.max(best, r * 2); }
  return best;
}
const boxOf = x => 'NS'.includes(x.side) ? { x: x.x - x.w / 2, y: x.y - x.h / 2, w: x.w, h: x.h } : { x: x.x - x.h / 2, y: x.y - x.w / 2, w: x.h, h: x.w };

/** → [{id, title, status:'ok'|'warn'|'fail'|'info', value, limit, msg, floor, ids, fix?}] 항상 다섯 줄 */
export function checkWheel(project, d) {
  const out = [], fs = d.floors.filter(f => f.rooms.length), nm = (f, id) => f.rooms.find(r => r.id === id)?.name, multi = fs.length > 1, cx = isComplex(project), units = cx ? unitsOf(d) : [], shops = units.filter(u => u.kind === 'shop'), homes = units.filter(u => u.kind === 'home'), add = v => out.push({ floor: 0, ids: [], ...v });
  { // 문: 틀 빼고 남는 폭. 창고·보일러실 문과 엘리베이터 승강장 문은 뺀다
    const doors = fs.flatMap(f => f.walls.flatMap(w => w.openings.filter(o => o.kind === 'door' && !w.rooms.some(id => ['storage', 'boiler', 'lift'].includes(f.rooms.find(r => r.id === id)?.type))).map(o => ({ f, w, o, clear: o.w - WHEEL.frame })))), bad = doors.filter(v => v.clear < WHEEL.door).sort((a, b) => a.clear - b.clear), worst = bad[0], need = WHEEL.door + WHEEL.frame;
    const label = v => (multi ? v.f.name + ' ' : '') + v.w.rooms.filter(Boolean).map(id => nm(v.f, id)).join('↔');
    add(!doors.length ? { id: 'door', title: '문 유효폭', status: 'info', value: '문 없음', limit: m(WHEEL.door) + ' 이상', msg: '문을 먼저 달아.' } : { id: 'door', title: '문 유효폭', status: !worst ? 'ok' : worst.clear < 800 ? 'fail' : 'warn', value: worst ? `${bad.length}/${doors.length}개 좁음, 최소 ${m(worst.clear)}` : `${doors.length}개 모두 통과`, limit: m(WHEEL.door) + ' 이상',
      msg: worst ? `문틀 8cm를 빼고 남는 폭이야. 좁은 곳: ${bad.slice(0, 3).map(label).join(', ')}${bad.length > 3 ? ` 외 ${bad.length - 3}` : ''}` : '문틀 8cm를 빼고도 넉넉해. 실제 통과폭은 문 만드는 곳에 확인해.', floor: worst?.f.index || 0, ids: worst ? [worst.o.id] : [],
      fix: worst && { label: '문 1m로 넓히기', run: p => { let n = 0; for (const v of bad) { const F = p.house.floors[v.f.index], o = F.openings.find(q => q.id === v.o.id), w = v.w, want = Math.ceil(need / 100) * 100, c = slotOn(w, want, w.dir === 'h' ? o.x : o.y, F.openings.filter(q => q.id !== o.id)); if (c === null) continue; o.w = want; if (w.dir === 'h') o.x = c; else o.y = c; n++; } return n; } } });
  }
  { const hs = fs.flatMap(f => f.rooms.filter(r => r.type === 'hall' || (cx && r.type === 'core')).map(r => { const I = innerRect(r, f); return { f, r, w: Math.min(I.w, I.h) }; })).sort((a, b) => a.w - b.w), v = hs[0];
    add({ id: 'hall', title: '복도 폭', status: !v ? 'ok' : v.w >= WHEEL.hall ? 'ok' : v.w < 900 ? 'fail' : 'warn', value: v ? m(v.w) : '복도 없음', limit: m(WHEEL.hall) + ' 이상', msg: !v ? '거실에서 바로 방으로 가.' : v.w >= WHEEL.hall ? '벽 안쪽으로 잰 폭이야.' : `${v.r.name} 안쪽 폭이야. ${m(WHEEL.hall - v.w)} 모자라. 벽 끌기로 넓혀.`, floor: v?.f.index || 0, ids: v && v.w < WHEEL.hall ? [v.r.id] : [] }); }
  { const h = project.house.foundation?.height || 0, en = fs[0]?.rooms.find(r => r.type === 'entry') || (cx && fs[0]?.rooms.find(r => ['core', 'shop'].includes(r.type))), law = shops.length ? ' 가게는 크기와 업종에 따라 턱 없애기와 장애인 화장실이 의무일 수 있어. 구청에 확인해.' : ''; // 1층 바닥은 땅보다 기초 높이만큼 높다
    add({ id: 'step', title: cx ? '1층 들어오는 턱' : '현관 턱', status: h <= WHEEL.step ? 'info' : 'warn', value: `땅에서 바닥까지 ${m(h)}`, limit: '2cm 이하 또는 경사로', msg: (h <= WHEEL.step ? '바닥은 땅과 거의 같아. 문턱 높이는 이 앱이 몰라. 2cm 이하로 주문해.' : `계단 대신 경사로를 놓으려면 길이가 ${m(h * WHEEL.slope)} 필요해(1m 오를 때 12m). 마당에 자리를 남겨. 문턱 높이는 이 앱이 몰라. 2cm 이하로 주문해.`) + law, ids: en ? [en.id] : [] }); }
  { const bs = fs.flatMap(f => { const fx = fixturesOf(f); return f.rooms.filter(r => r.type === 'bath').map(r => ({ f, r, D: freeCircle(innerRect(r, f), fx.filter(x => x.room.id === r.id && x.side && x.type !== 'shower').map(boxOf)) })); }).sort((a, b) => b.D - a.D), v = bs[0];
    add(!v ? { id: 'turn', title: '욕실 회전 공간', status: 'fail', value: '욕실 없음', limit: '지름 ' + m(WHEEL.turn), msg: '욕실을 하나 놓아.' } : { id: 'turn', title: '욕실 회전 공간', status: v.D >= WHEEL.turn ? 'ok' : 'fail', value: `${v.r.name} 지름 ${m(v.D)}`, limit: `지름 ${m(WHEEL.turn)} 이상`, msg: (v.D >= WHEEL.turn ? '한 바퀴 돌 수 있어. ' : `제일 넓은 욕실도 한 바퀴를 못 돌아. 짧은 쪽을 ${m(WHEEL.turn - v.D)}쯤 늘려 봐. `) + '변기와 세면대를 피한 빈 원이야. 샤워 칸은 턱 없이 튼다고 봤어.', floor: v.f.index, ids: v.D >= WHEEL.turn ? [] : [v.r.id] }); }
  { const f = fs[0], has = (...t) => f?.rooms.some(r => t.includes(r.type)), lift = liftOf(d), up = lift?.full && lift.stops.every(s => s.doors.length), miss = [!has('bed', 'master') && '침실', !has('bath') && '욕실', !has('kitchen') && '주방'].filter(Boolean);
    if (up) add({ id: 'ground', title: '위층까지 갈 수 있나', status: 'ok', value: `엘리베이터로 ${d.floors.length}개 층 모두`, limit: '모든 층', msg: cx ? '계단 없이 모든 층에 가. 여럿이 쓰는 건물은 휠체어와 보호자가 같이 타는 큰 카를 업체와 먼저 정해.' : `계단 없이 다 다녀. 다만 ${LIFT.people}인승 카 안쪽은 ${m(LIFT.car.w)}×${m(LIFT.car.d)}쯤이라 휠체어와 보호자가 같이 타기엔 빠듯해. 타는 휠체어 크기를 업체에 먼저 말하고 카와 문 크기를 정해.`, floor: 0, ids: [lift.stops[0].r.id] });
    else if (cx) { const low = homes.filter(u => u.floor === 0 && u.baths && u.floors.length === 1), none = !low.length && homes.length; add({ id: 'ground', title: '계단 없이 쓸 수 있는 집·가게', status: d.floors.length > 1 && (none || d.floors.length > 2) ? 'warn' : 'ok', value: `1층에 집 ${low.length}채, 가게 ${shops.filter(u => u.floor === 0).length}칸`, limit: '모든 층', msg: d.floors.length > 1 ? '위층은 계단뿐이야. 공용 복도 옆에 엘리베이터를 넣으면 모든 집에 닿아.' : '모두 1층이라 계단이 없어.' }); }
    else add({ id: 'ground', title: '1층에서 다 되나', status: miss.length ? 'warn' : 'ok', value: miss.length ? `1층에 ${miss.join('·')} 없음` : '침실·욕실·주방 있음', limit: '셋 다 1층', msg: miss.length ? '계단을 못 오르면 못 쓰는 방이야. 1층에 옮기거나 엘리베이터를 넣어.' : '계단 없이 하루를 지낼 수 있어.' }); }
  return out;
}
