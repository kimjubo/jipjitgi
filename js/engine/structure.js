// 구조 예비 검토 엔진. checkStructure(project,d) → 판정 목록, members(project,d) → 부재 크기·경간. 순수 함수.
// 구조계산서가 아니다. 하중 경로를 단순하게 보고 안전한 쪽으로 고른 값이다.
import { AS_OF, engOpts, n } from './structure/base.js';
import { bars, continuity, footing, headers, lateral, loadPath, rafters, spans, studs } from './structure/frame.js';
import { pilotiMembers, softStory, splitByBeams } from './structure/complex.js';
import { isComplex, useOf } from '../data/uses.js';
export { AS_OF, NOT_CALC, SNOW, SOILS, WINDS, WOOD, engOpts, DEFAULTS as ST_DEFAULTS } from './structure/base.js';

const mm = v => n(v / 1000, 2) + 'm', pct = v => n(v * 100, 0) + '%', worst = a => a.reduce((x, y) => !x || (y.ratio ?? 0) > (x.ratio ?? 0) ? y : x, null), DIR = { x: '동서', y: '남북' };
const KIND = { floor: '윗층 바닥 장선', flat: '평지붕 장선', roof: '천장 장선' };

/** 부재 크기와 근거 숫자. joist·rafter·header·footing 은 다른 화면·도면에서도 쓴다 */
export function members(p, d) {
  const o = engOpts(p); if (!d.floors[0]?.rooms.length) return { opts: o, empty: true, spans: [], joist: null, ceiling: null, rafter: null, header: [], stud: [], footing: null, lateral: null, wall: null, continuity: [], rooms: {} };
  const lp = loadPath(p, d, o), sp = spans(p, d, o, lp), lat = lateral(p, d, o, lp), foot = footing(p, d, o, lp, lat), rooms = {};
  sp.forEach(s => { (rooms[s.fid] ||= {})[s.room.id] = s; });
  const multi = isComplex(p), rc = p.house.system === '철근콘크리트', more = multi ? { beams: rc ? splitByBeams(sp) : [], piloti: pilotiMembers(p, d, lp) } : {}; // 단독주택은 예전 결과 그대로
  const t = rc ? 200 : null, wall = t && { t, v: bars(.0012 * 1000 * t, t), h: bars(.002 * 1000 * t, t) };
  return { opts: o, dead: lp.W, snow: lp.snow, roofLive: lp.roofLive, spans: sp, joist: worst(sp.filter(s => s.kind !== 'roof')), ceiling: worst(sp.filter(s => s.kind === 'roof')), rafter: rafters(p, d, o, lp), header: headers(p, d, o, lp), stud: studs(p, d, o, lp, lat.q * lat.G), footing: foot, lateral: lat, wall, continuity: continuity(d), rooms, ...more };
}

export function checkStructure(p, d, M = members(p, d)) {
  const out = [], add = (id, group, title, status, value, limit, why, fix, law, calc = [], src = 'known') => out.push({ id, group, title, status, value, limit, why, fix, law, calc, src, asOf: AS_OF });
  if (M.empty) { add('empty', '바닥·지붕', '방이 없어', 'info', '-', '방 1개 이상', '계산할 집이 없어.', '평면 설계에서 방부터 그려.', '-'); return out; }
  const o = M.opts, sys = p.house.system, frame = M.dead.frame, wood = sys === '목구조', st = r => r > 1.0001 ? 'fail' : r > .95 ? 'warn' : 'ok', steel = frame && !wood, soft = s => steel && s === 'ok' ? 'info' : s;
  const steelNote = steel ? ' 지금 집은 경량철골이라 목구조로 바꿔 본 어림값이야. 스틸 부재는 제조사 경간표로 정해.' : '', LW = 'KDS 41 50 목구조 허용응력설계 취지(원문 대조 필요)', G1 = '바닥·지붕', G2 = '벽', G3 = '지진·바람', G4 = '기초', G5 = '서류';

  const F0 = d.areas.floors; if (F0 >= 3) { const rc = sys === '철근콘크리트', bad = !rc && F0 >= 4 || sys === '조적';
    add('story-scope', G5, `${F0}층은 간이 계산 밖`, bad ? 'fail' : F0 >= 4 || !rc ? 'warn' : 'info', `${F0}층, ${sys}`, rc ? '3층까지 참고' : sys === '조적' ? '2층까지 참고' : '3층까지 참고', rc ? '층이 높을수록 지진과 바람에 휘는 힘, 기초로 내려오는 무게가 커져. 이 화면은 그 힘의 흐름을 다 보지 못해.' : `${sys} 어림 기준은 3층까지만 갖고 있어. ${F0 >= 4 ? '아래 숫자가 통과로 나와도 믿지 마. ' : ''}${sys === '조적' ? '벽돌만 쌓은 벽은 옆으로 미는 힘에 약해.' : '벽 끝이 들리는 힘과 아래층 벽이 받는 무게가 크게 늘어.'}`, rc ? '건축구조기술사 구조계산을 받아서 벽 두께와 철근을 정해.' : `구조를 철근콘크리트로 바꾸는 걸 권해. 그대로 가려면 건축구조기술사가 처음부터 계산해야 해.`, '앱의 간이 기준 범위. 건축법 시행령 제32조·제91조의3도 확인', [`높이 ${mm(d.areas.height)}, 연면적 ${n(d.areas.gross)}㎡`], 'known'); }
  // 바닥·지붕
  for (const k of ['floor', 'flat', 'roof']) {
    const list = M.spans.filter(s => s.kind === k); if (!list.length) continue; const bad = list.filter(s => !s.fits), w = worst(list), nm = `${w.floorName} ${w.room.name}`;
    if (frame) { const big = list.reduce((a, b) => ['2x6', '2x8', '2x10', '2x12'].indexOf(b.size) > ['2x6', '2x8', '2x10', '2x12'].indexOf(a.size) ? b : a);
      add('joist-' + k, G1, KIND[k], bad.length ? 'fail' : soft(st(w.ratio)), bad.length ? `${bad.map(b => b.room.name).join(', ')} 너무 넓음` : `${big.size} @${o.spacing}, 가장 긴 곳 ${mm(Math.max(...list.map(s => s.span)))}`, `2x12로 ${mm(w.max)}까지`,
        `${{ floor: '장선(바닥을 받치는 가로 나무)은 방의 짧은 쪽으로 걸쳐. 온돌 무게까지 넣어 휨·전단·처짐을 다 봤어.', flat: '평지붕 장선은 지붕 무게에 눈이나 사람 무게를 더해 버텨야 해.', roof: '천장 장선은 석고보드와 다락 짐 약간(㎡당 50kg)을 받아.' }[k]}${steelNote}`,
        bad.length ? `방의 짧은 쪽을 ${mm(w.max)} 이하로 줄이거나, 가운데 보와 기둥을 넣거나, 간격을 305로 좁혀.` : w.ratio > .95 ? '한 단계 큰 규격으로 올리면 덜 출렁거려.' : '도면의 장선 크기와 자재표가 이 규격과 같은지 맞춰.', LW, [`가장 빠듯한 방: ${nm}, 경간 ${mm(w.span)}, ${w.size} @${o.spacing}`, `고정하중 ${n(w.D, 2)} + 사용하중 ${n(w.Lv, 2)} kN/㎡`, ...w.calc, `결정한 항목: ${w.by}`, ...w.all.map(a => `${a.size} @${o.spacing} 최대 경간 ${mm(a.max)}`)]);
    } else add('slab-' + k, G1, k === 'floor' ? '윗층 바닥 슬래브' : '지붕 슬래브', bad.length ? 'fail' : list.some(s => s.beam) ? 'warn' : st(w.ratio), list.some(s => s.beam) && !bad.length ? `${w.t}mm+보, ${[...new Set(list.filter(s => s.beam).map(s => `${s.floorName} ${s.room.name}`))].slice(0, 3).join(', ')}` : `${w.t}mm, 가장 긴 짧은 변 ${mm(w.span)}`, `${mm(w.max)} 이하`, `콘크리트 판은 얇고 길면 처지고 금이 가. 두께는 짧은 변의 ${w.k0}분의 1 이상이 출발점이야.${sys === '조적' ? ' 0.5B 칸막이는 판을 못 받쳐서 바깥벽 사이 전체를 경간으로 봤어.' : ''}`, bad.length ? sys === '조적' ? '보와 기둥을 넣거나 안쪽 벽을 1.0B 내력벽으로 바꿔 경간을 줄여. 구조계산이 꼭 필요해.' : '슬래브를 두껍게 하거나 보를 넣어.' : list.some(s => s.beam) ? '넓은 방이라 판만으로는 얇아. 방을 가로지르는 보를 넣고 구조계산으로 크기를 정해.' : `아래쪽 철근은 최소 ${w.rebar.bar}@${w.rebar.s}. 위쪽 철근은 구조도로 정해.`, '건축물의 구조기준 등에 관한 규칙 별표 9(슬래브 최소두께) 취지, KDS 14 20 최소철근', [`가장 빠듯한 방: ${nm}`, ...w.calc]);
  }
  const R = M.rafter;
  if (R) {
    add('rafter', G1, '서까래', R.fits ? soft(st(R.ratio)) : 'fail', `${R.fits ? R.size : '2x12로도 부족'} @${o.spacing}, 수평 ${mm(R.span)}`, `2x12로 ${mm(R.max)}까지`, `서까래(지붕을 받치는 경사 나무)가 ${R.how} 조건이야. 눈 ${n(M.snow.S, 2)}과 최소 지붕하중 1.0 중 큰 ${n(R.Lv, 2)} kN/㎡를 넣었어.${steelNote}`, R.fits ? '단열재 두께 때문에 계산보다 큰 2x10 이상을 쓰는 일이 많아. 단열 화면도 같이 봐.' : '안쪽 내력벽이나 보로 가운데를 받치거나 공장제 트러스로 바꿔.', LW, [`지붕 고정하중(수평면 환산) ${n(R.D, 2)} kN/㎡`, `지붕 적설 = 0.7 × 지상적설 ${n(o.snow, 2)} × 경사계수 ${n(M.snow.cs, 2)} (경사 ${n(M.snow.deg)}도, 낮은 지붕은 하한 적용) = ${n(M.snow.S, 2)} kN/㎡`, ...R.calc, ...R.all.map(a => `${a.size} @${o.spacing} 최대 수평 경간 ${mm(a.max)}`)]);
    if (R.ridge) add('ridge', G1, '용마루보', R.ridge.ok ? 'warn' : 'fail', `${R.ridge.ok ? R.ridge.size : 'LVL 3겹으로도 부족'}, 받침 사이 ${mm(R.ridge.span)}`, '구조계산 필수', '지붕 꼭대기 보가 지붕 무게의 절반을 받아. 이 보가 처지면 벽이 바깥으로 벌어져.', `받침 기둥을 기초까지 똑바로 잇고, 약 ${n(R.ridge.post / 9.81)}톤이 한 점에 모이니 그 밑 기초를 보강해. 보를 빼려면 서까래 밑을 묶는 수평재나 트러스로 구조기술사가 정해야 해.`, LW, [`받침은 막힌 안벽만 셌어. 받침 위치 ${R.ridge.pts.length}곳`, `지붕 폭 ${n(R.ridge.trib, 2)}m만큼 부담`, `가장 무거운 받침 기둥 ${n(R.ridge.post)}kN(${n(R.ridge.post / 9.81 * 1000, 0)}kg). 아래 "땅이 버티는 힘" 계산에는 이 한 점 무게가 안 들어가 있어`, ...R.ridge.calc]);
  }
  // 벽
  const H = M.header.filter(h => h.w > 0), hb = H.filter(h => !h.ok), hw = worst(H.filter(h => h.lvl)) || worst(H);
  if (hw) add('header', G2, '문·창 위 헤더', hb.length ? 'fail' : hw.lvl ? 'warn' : soft(st(hw.ratio)), hb.length ? `${hb.length}곳 규격재로 안 됨` : `가장 센 곳 ${hw.name} ${mm(hw.w)}: ${hw.size}`, '휨·전단·처짐 100% 이하', '헤더(구멍 위 가로보)가 윗무게를 양옆 기둥으로 넘겨. 윗층 바닥, 벽, 지붕이 겹쳐 내려온 무게를 넣었어.' + steelNote, hb.length ? '구멍 폭을 줄이거나 가운데 기둥을 세우거나 H형강 보로 구조계산을 받아.' : hw.lvl ? 'LVL(얇은 나무를 겹쳐 붙인 공학목재)이 들어가는 곳은 제조사 경간표와 구조계산으로 확정해.' : '아래 부재표대로 도면에 적어.', LW, [`${hw.floorName} ${hw.name} 폭 ${n(hw.w, 0)}mm`, ...hw.calc]);
  const S = worst(M.stud); if (S) add('stud', G2, '스터드(세로 나무 기둥)', S.slender > 50 ? 'fail' : soft(st(S.ratio)), `${S.ext ? '바깥벽' : '안벽'} ${S.size} @${o.spacing}, ${pct(S.ratio)}`, '100% 이하', '스터드가 위에서 누르는 무게와 바람에 미는 힘을 같이 받아.' + steelNote, S.ratio > 1 ? '간격을 305로 좁히거나 한 단계 큰 규격으로.' : '바깥벽은 2x6, 안벽은 2x4 기준이야. 무거운 헤더 옆은 기둥을 겹쳐.', LW, [`${S.floorName} 가장 무거운 ${S.ext ? '바깥벽' : '안벽'}`, ...S.calc]);
  if (wood) { const F = d.floors, need = i => ({ 1: [25], 2: [30, 25], 3: [40, 30, 25] }[Math.min(3, F.length)][Math.min(i, 2)] / 100), low = M.lateral.dirs.filter(x => x.extRatio < need(x.floor)), w = M.lateral.dirs.reduce((a, b) => a.extRatio - need(a.floor) < b.extRatio - need(b.floor) ? a : b);
    add('wallratio', G2, '바깥벽 중 막힌 벽 비율', low.length ? 'warn' : 'ok', `${w.floorName} ${DIR[w.dir]} 방향 ${pct(w.extRatio)}`, `${pct(need(w.floor))} 이상`, '창과 문을 뺀 온전한 벽이 층 높이만큼 이어져야 집이 옆으로 안 밀려.', low.length ? '그 방향 창을 줄이거나 창을 모아서 90cm 넘는 막힌 벽을 만들어.' : '창을 더 키우기 전에 이 숫자를 다시 봐.', '옛 건축구조설계기준 8장 경골목구조(3층의 1층 40%, 2층 30%, 맨 위층 25%)를 옮겨 적은 자료로 대조. 현행 KDS 42 50 10 확인 필요', M.lateral.dirs.map(x => `${x.floorName} ${DIR[x.dir]}: ${pct(x.extRatio)} (기준 ${pct(need(x.floor))}), ${n(x.min, 0)}mm 이상 막힌 벽만 셈`), 'checked');
    const box = enclosed(d), big = box[0]; add('wallarea', G2, '벽으로 둘러싼 넓이', big.area > 60 ? 'fail' : big.area > 40 ? 'warn' : 'ok', `${big.names} ${n(big.area)}㎡`, '40㎡ 이하(보강하면 60㎡)', '벽 없이 뻥 뚫린 공간이 너무 넓으면 지진 때 비틀려.', big.area > 40 ? '가운데 막힌 벽을 하나 세우거나 구조계산을 받아.' : '벽을 트기 전에 다시 확인해.', '옛 건축구조설계기준 경골목구조: 내력벽 간격 12m 이하, 둘러싼 넓이 40㎡ 이하. 현행 원문 확인 필요', box.slice(0, 4).map(b => `${b.names}: ${n(b.area)}㎡`), 'checked');
    const c = corners(d); add('corner', G2, '모서리 막힌 벽 90cm', c.length ? 'warn' : 'ok', c.length ? `${c.length}곳 부족: ${c[0].t}` : '모든 모서리 통과', '한쪽이라도 900mm', '집 모서리는 흔들릴 때 힘이 가장 몰려.', c.length ? '모서리에서 창을 90cm 넘게 띄워.' : '모서리 창을 넣고 싶으면 구조계산부터.', '옛 건축구조설계기준 경골목구조, 외벽 교차부 900mm 이상 내력벽', c.map(x => x.t), 'checked'); }
  if (M.wall) add('rcwall', G2, 'RC 벽 최소 철근', 'info', `벽 ${M.wall.t}mm: 세로 ${M.wall.v.bar}@${M.wall.v.s}, 가로 ${M.wall.h.bar}@${M.wall.h.s}`, '세로 0.12%, 가로 0.20%', '콘크리트는 마르면서 금이 가. 계산으로 필요 없어도 이만큼은 넣어.', '창 모서리에 대각선 D13 두 가닥씩 더 넣고, 구조도로 확정해.', 'KDS 14 20 벽체 최소철근비(D16 이하, 항복강도 400MPa 이상 기준) 취지', [`세로 0.0012×1000×${M.wall.t} = ${n(1.2 * M.wall.t, 0)}㎟/m`, `가로 0.0020×1000×${M.wall.t} = ${n(2 * M.wall.t, 0)}㎟/m`]);
  if (sys === '조적') add('masonry', G2, '벽돌벽', 'warn', '구조기술사 확인 필수', '직접 판정 안 함', '벽돌만 쌓은 벽은 지진에 가장 약해. 앱이 통과라고 말하지 않을게.', '철근 넣은 테두리보와 보강 기둥을 넣고, 구조기술사에게 맡겨. 아니면 목구조나 콘크리트로 바꿔.', 'KDS 41 90 34 소규모건축구조기준 조적식구조', []);
  // 지진·바람
  const L = M.lateral;
  for (const dir of ['x', 'y']) { const a = L.dirs.filter(x => x.dir === dir), w = a.reduce((x, y) => (y.need ?? y.unit) / (y.eff || .01) > (x.need ?? x.unit) / (x.eff || .01) ? y : x), r = w.need === null ? 0 : w.need / (w.eff || .01), one = w.lines.filter(l => l.eff > 0).length < 2, up = a.some(x => x.uplift === null) ? null : Math.max(...a.map(x => x.uplift));
    const past = r > 1 && isComplex(p) && sys === '철근콘크리트' && (M.piloti && w.floor === 0 || d.floors.length > 3) ? M.piloti && w.floor === 0 ? '1층은 기둥도 나눠 버티는데 그 몫은 여기서 못 세' : '4층부터는 이 간이 계산이 맞는지 장담 못 해' : ''; // 여러 집 건물: 벽만 세는 어림이 안 맞는 자리라 못 쓴다고 단정하지 않는다
    add('shear-' + dir, G3, `${DIR[dir]} 방향으로 미는 힘`, w.need === null ? 'warn' : r > 1 ? past ? 'warn' : 'fail' : one || r > .9 ? 'warn' : soft('ok'), `${past && r > 1 ? '여기서 판정 못 해. ' : ''}버티는 벽 ${n(w.eff, 2)}m (${w.floorName})`, w.need === null ? '구조기술사 판단' : `${n(w.need, 2)}m 이상, ${w.gov} 기준`, `${DIR[dir]}${dir === 'x' ? '로' : '으로'} 밀 때는 ${DIR[dir]}${dir === 'x' ? '로' : '으로'} 뻗은 ${o.innerShear ? '벽이' : isComplex(p) && sys === '철근콘크리트' ? '바깥벽과 세대 사이 콘크리트 벽이' : '바깥벽이'} 버텨. ${frame ? 'OSB 합판을 못으로 촘촘히 박은 벽만 셌어.' : ''}${one ? ' 이 방향은 한쪽 면에만 벽이 있어 집이 비틀릴 수 있어.' : ''}${steelNote}${past ? ` 벽만 세면 모자라. ${past}. 괜찮다는 뜻이 아니야. 구조계산이 나오기 전에는 이대로 짓지 마.` : ''}`, r > 1 && isComplex(p) && sys === '철근콘크리트' ? `이 방향으로 뻗은 콘크리트 벽을 ${n(Math.max(.1, w.need - w.eff))}m쯤 더 세우거나, 기둥과 보가 같이 버티게 구조기술사에게 계산을 맡겨.` : r > 1 ? `막힌 벽을 ${n(Math.max(.1, w.need - w.eff))}m 더 만들어. 안벽에도 합판을 대고 가정값에서 안벽 포함을 켜 볼 수 있어.` : one ? '반대쪽 면에도 막힌 벽을 만들어.' : frame ? '벽 양끝에 홀다운(벽이 들리지 않게 기초에 묶는 철물)을 넣어.' : '벽 배치가 한쪽으로 쏠리지 않게 해.', '건축물 내진설계기준 KDS 41 17 00, 설계하중 KDS 41 12 00 취지. 벽 강도는 북미 SDPWS·IBC 표(11mm OSB, 8d못 @150) 값에 SPF 0.92배', [
      `지진: 지진구역 ${o.zone} 유효지반가속도 ${L.S}g × 2.5 × 지반증폭 ${L.Fa}(가정) × 2/3 = ${n(L.SDS, 2)}, 반응수정계수 ${L.R}`, `집 무게 ${n(L.W, 0)}kN × ${n(L.Cs, 3)} = 밑바닥 힘 ${n(L.V)}kN`, `바람: 기본풍속 ${o.wind}m/s → 속도압 ${n(L.q, 2)} × 가스트 ${L.G}(가정) × 풍력계수 ${L.Cf} = ${n(L.pw, 2)} kN/㎡`, '풍속은 옛 기준(100년에 한 번 바람) 계열 어림값이야. 2022년 뒤 기준 지도는 500년에 한 번 바람이라 숫자가 더 크고 하중계수도 달라. 섞어 쓰지 마(원문 확인 필요)',
      ...a.map(x => `${x.floorName}: 바람 ${n(x.wind)}kN(면적 ${n(x.area)}㎡), 지진 ${n(x.eq)}kN, 막힌 벽 ${n(x.eff)}m${x.need === null ? '' : `, 필요 ${n(x.need)}m`}`), ...(L.cap ? [`벽 1m가 버티는 힘: 바람 ${L.cap.w}, 지진 ${L.cap.e} kN/m. 하중은 바람 ${L.load.w}배, 지진 ${L.load.e}배로 조합`] : []), ...(frame && up !== null ? [`벽 끝을 드는 힘 약 ${n(up)}kN(${n(up / 9.81 * 1000, 0)}kg, 위층에서 내려온 몫 포함, 집 무게로 누르는 몫은 안 뺌) → 홀다운 용량 고를 때 사용`] : []), '비틀림(무게중심과 벽 중심 차이)은 계산하지 않았어.']); }
  const PL = M.piloti, held = PL && sys === '철근콘크리트', fl2 = d.floors[1]?.id; if (PL) pilotiRows(add, { p, d, M, PL, G3, G2, held });
  for (const c of M.continuity) if (c.kind === 'cantilever' && !(held && c.fid === fl2)) add('cant-' + c.fid, G3, `${c.floor} 튀어나온 부분`, c.depth > 600 ? 'fail' : 'warn', `${n(c.area)}㎡, 최대 ${n(c.depth, 0)}mm`, '아래층 벽 위', '아래에 벽이 없는 윗층은 허공에 뜬 셈이야. 장선 끝이 처지고 벽이 갈라져.', '아래층을 넓히거나 기둥과 보를 세워 구조계산을 받아.', LW, []); 
  const off = M.continuity.filter(c => c.kind === 'offset'); if (off.length) add('offset', G3, '윗벽 아래 벽이 없음', 'warn', `${off.length}곳, 합 ${mm(off.reduce((s, c) => s + c.len, 0))}`, '벽 위에 벽', '윗층 바깥벽 무게가 아래 방 천장 장선 위로 떨어져.', '아래위 벽 줄을 맞추거나 그 자리에 보를 넣어.', '소규모건축구조기준: 2층 내력벽 중심이 1층 벽에서 바닥 두께 안에 있어야 이어진 벽으로 봄', off.map(c => `${c.floor} ${c.wall.dir === 'h' ? '동서' : '남북'} 벽 ${mm(c.len)}`), 'checked');
  // 기초
  const many = isComplex(p), f = M.footing; add('bearing', G4, '땅이 버티는 힘', !f.ok && many && !o.soilTested ? 'warn' : !f.ok ? f.mat && f.avgOk && f.ratio < 2 ? 'warn' : 'fail' : o.soilTested ? 'ok' : 'warn', `${n(f.press)} kN/㎡ (1㎡에 ${n(f.press / 9.81 * 1000, 0)}kg)`, `${n(o.soil, 0)} kN/㎡ 이하`, `집 무게가 땅을 누르는 세기야. ${o.soilTested ? '지반조사 값으로 봤어.' : '땅을 조사하기 전이라 가정값이야. 그래서 통과로 안 적었어.'}`, !f.ok && many && !o.soilTested ? '이 무게면 지반조사(시추)부터 해. 조사 값을 넣으면 기초판으로 되는지 말뚝이 필요한지 다시 볼게.' : !f.ok ? '기초를 넓히거나 자갈 치환·말뚝 같은 지반 보강을 구조기술사와 정해.' : o.soilTested ? '터파기 후 바닥이 조사 결과와 같은지 눈으로 확인해.' : '평판재하시험(땅을 눌러 보는 시험)을 해서 숫자를 넣어. 논·매립지·성토한 땅은 꼭.', '건축물의 구조기준 등에 관한 규칙 별표 8, 지반조사가 원칙', f.calc, 'checked');
  add('frost', G4, '기초 깊이', f.depth >= o.frost ? 'info' : 'warn', `${n(f.depth, 0)}mm`, `가정 ${n(o.frost, 0)}mm, 지역 확인`, '겨울에 땅이 얼면 부풀어 집을 들어 올려. 기초 밑면은 어는 깊이보다 깊어야 해.', f.depth >= o.frost ? '이 동결심도는 가정값이야. 시·군 건축과나 구조기술사에게 지역값을 물어 고쳐.' : '기초를 더 깊이 묻거나 둘레에 압출법 단열재를 넓게 깔아 어는 것을 막아.', 'KDS 41 20 00: 직접기초 밑면은 동결심도 아래. 전국 지역별 표는 지금 기준에 없음', [], 'checked');
  add('mat', G4, f.mat ? '매트 두께·철근' : '기초판 철근', f.thick < 200 ? 'fail' : 'info', `${f.thick}mm, 위아래 ${f.rebar.bar}@${f.rebar.s} 최소`, '최소 철근 0.20%', '최소량이야. 기둥이나 무거운 벽 밑은 더 들어가.', '실무는 D13@200 두 겹이 흔해. 구조도로 확정하고 배근 사진을 남겨.', 'KDS 14 20 수축·온도철근비 0.002 취지', [`0.002×1000×${f.thick} = ${n(2 * f.thick, 0)}㎟/m를 위아래 반씩`, `${f.rebar.bar}@${f.rebar.s} = ${n(f.rebar.As, 0)}㎟/m`]);
  // 서류
  const g = d.areas.gross; add('paper', G5, '구조안전 확인서', 'info', '착공신고 때 제출', many ? useOf(p).name : '모든 단독주택', `${many ? '여러 사람이 쓰는 건물은' : '단독주택은 크기와 상관없이'} 지진을 견디게 설계하고, 설계자에게 받은 구조안전 확인서를 내야 해.`, `건축사에게 이 화면의 가정값과 부재표를 넘겨.${d.areas.floors >= 3 || g >= 500 || M.spans.some(s => s.span >= 6000) ? ' 이 집은 규모나 경간이 커서 구조기술사 협력이 필요한지 꼭 물어봐.' : ''}`, '건축법 제48조, 같은 법 시행령 제32조(표준설계도서로 지으면 예외)', [], 'checked');
  return out;
}

/** 필로티 판정: 기둥 크기, 약한 층, 구조기술사. 철근콘크리트가 아니면 기둥으로 받친다고 보지 않는다 */
function pilotiRows(add, { d, M, PL, G3, G2, held }) {
  const F = d.areas.floors, KS = '건축물 내진설계기준 KDS 41 17 00 취지. 원문 대조 필요';
  if (!held) { add('piloti-sys', G2, '필로티 구조', 'fail', d.floors[1].name + ` ${n(PL.area)}㎡가 떠 있음`, '철근콘크리트', '나무나 벽돌, 얇은 철골로는 윗집을 기둥 위에 올리는 계산을 이 앱이 못 해.', '구조를 철근콘크리트로 바꾸거나 1층을 벽으로 채워.', KS); return; }
  add('piloti', G2, '필로티 기둥', 'warn', `${PL.posts.length}개, ${PL.size}×${PL.size}mm 어림`, '구조계산 필수', `윗집 무게가 벽이 아니라 기둥 몇 개로 내려와. 가장 무거운 기둥 하나가 약 ${n(PL.service / 9.81, 0)}톤을 받아.`, '기둥 자리와 주차 칸을 같이 맞추고, 크기와 철근은 구조기술사 도면대로. 띠철근은 촘촘히.', KS, PL.calc);
  const soft = softStory(M.lateral), w = soft.reduce((a, b) => b.ratio < a.ratio ? b : a);
  add('softstory', G3, '약한 층(1층)', 'warn', `1층 막힌 벽이 2층의 ${pct(Math.min(1, w.ratio))} (${DIR[w.dir]})`, '윗층과 비슷하게', '1층만 벽이 적으면 지진 때 흔들림이 1층에 몰려. 필로티 건물이 지진에 약한 까닭이야.', w.ratio < .8 ? '계단실 벽을 1층까지 똑바로 내리고, 반대쪽에도 콘크리트 벽을 세워 한쪽으로 쏠리지 않게 해. 필로티 층에는 특별한 지진 하중을 넣어 계산해.' : '벽 길이는 비슷해도 기둥 층은 따로 계산해야 해.', KS, soft.map(s => `${DIR[s.dir]}: 1층 ${n(s.low)}m, 2층 ${n(s.up)}m`));
  add('piloti-eng', '서류', '필로티 구조기술사', F >= 3 ? 'warn' : 'info', F >= 3 ? '반드시 참여' : '참여 권장', '3층 이상 필로티', `${F}층 건물이고 1층 일부가 기둥뿐이야.${F >= 3 ? ' 설계와 기둥 철근 확인에 구조기술사가 들어와야 해.' : ''}`, '설계 계약에 구조계산과 현장 확인 횟수를 같이 적어.', '건축법 시행령 제91조의3', [], 'checked');
}

/** 넓은 오픈(폭 1.8m 이상)으로 이어진 방을 한 덩어리로 묶은 넓이. 큰 순서 */
export function enclosed(d) {
  return d.floors.flatMap(f => { const g = new Map(f.rooms.map(r => [r.id, r.id])), root = x => g.get(x) === x ? x : root(g.get(x)); f.walls.forEach(w => { if (!w.ext && w.openings.some(q => q.kind === 'open' && q.w >= 1800)) g.set(root(w.rooms[0]), root(w.rooms[1])); });
    const m = new Map(); f.rooms.forEach(r => { const k = root(r.id), v = m.get(k) || { area: 0, list: [] }; v.area += r.area; v.list.push(r.name); m.set(k, v); }); return [...m.values()].map(v => ({ area: v.area, names: `${f.name} ${v.list.join('+')}` })); }).sort((a, b) => b.area - a.area);
}
/** 두 바깥벽이 만나는 볼록·오목 모서리에서 양쪽 다 90cm 막힌 벽이 없는 곳 */
function corners(d) {
  const bad = []; d.floors.forEach(f => { const E = f.walls.filter(w => w.ext), clear = (w, end) => { const o = w.openings; return !o.length ? w.len : end === 'a' ? o[0].off : w.len - (o.at(-1).off + o.at(-1).w); };
    E.filter(w => w.dir === 'h').forEach(h => { for (const end of ['a', 'b']) { const x = h[end], v = E.find(q => q.dir === 'v' && Math.abs(q.at - x) < 2 && (Math.abs(q.a - h.at) < 2 || Math.abs(q.b - h.at) < 2)); if (!v) continue; const c = Math.max(clear(h, end), clear(v, Math.abs(v.a - h.at) < 2 ? 'a' : 'b')); if (c < 900) { const r = f.rooms.find(q => h.rooms.includes(q.id)); bad.push({ t: `${f.name} ${r?.name || ''} 모서리 ${n(c, 0)}mm` }); } } }); });
  return bad;
}
