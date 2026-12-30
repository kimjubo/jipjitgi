// 실제 땅에 세우기: 카카오 지도에서 자리를 잡고, 위성지도와 길거리 사진 위에 우리 집을 실제 크기로 세운다.
import { h, btn, note, segmented, field, toast, confirmBox } from '../core/ui.js';
import { loadKakao, search, panos, toLL, HOME } from '../place/kakao.js';
import { link } from '../ask/markdown.js';
const INIT = { lat: null, lng: null, addr: '', turn: 0, lift: 0, labels: false, date: '2026-06-21', hour: 14, blds: [] }, DAYS = [['03-21', '춘분'], ['06-21', '하지'], ['09-23', '추분'], ['12-22', '동지']];
const hm = v => `${Math.floor(v)}시 ${String(Math.round(v % 1 * 60)).padStart(2, '0')}분`;

export async function mount(root, ctx) {
  const { store } = ctx, S = store.ext('place', INIT); let tab = S.lat == null ? 'put' : 'sky', M, V, map, marks = [], pen = null, found = null, stands = null, stand = null, dead = false, seq = 0, saveT;
  const host = h('div.stagebox'), flat = h('div.flat', h('div')), cams = h('div.cams'), hud = h('div.hud', { role: 'status' }), side = h('div.panelbody'), scene = h('div.scene', flat, host, cams, hud);
  root.append(h('h1.sr', '실제 땅에 세우기'), scene, h('aside.side', { 'aria-label': '조작판' }, side)); hud.append(h('p.hint', '지도 여는 중'));
  try { M = await loadKakao(); } catch (e) {
    console.warn('지도 안 열림', e); if (dead) return; root.classList.add('off'); root.replaceChildren(h('h1', '실제 땅에 세우기'), h('p', '위성지도와 길거리 사진 위에 네 집을 실제 크기로 세워 보는 화면이야.'),
      note('info', h('p', '여기서는 카카오 지도를 못 열어. 지도는 공개 주소에서만 돼.'), h('p', link(HOME, '공개 주소에서 열기'))), h('p.mute', '지금 집을 옮기려면 왼쪽 위 집 이름을 눌러 파일로 저장하고, 공개 주소에서 그 파일을 열어. 공개 주소에서도 안 열리면 인터넷 연결이나 광고 차단기를 확인해.')); return;
  }
  const keep = (now) => { clearTimeout(saveT); const f = () => store.setExt('place', o => Object.assign(o, S), INIT); now ? f() : saveT = setTimeout(f, 400); }, at = () => ({ lat: S.lat, lng: S.lng }), has = () => S.lat != null, LL = p => new M.LatLng(...p);
  try { const { PlaceStage } = await import('../place/stage.js'); if (dead || !root.isConnected) return; V = new PlaceStage(host, M, { onview: v => needle?.style.setProperty('--a', -v.heading() + 'deg') }); V.onstep = id => V.goPano(id, true).then(() => { if (dead) return; stand = id; drawSide(); }).catch(() => {}); V.turn = S.turn; V.lift = S.lift; V.sunset = { date: S.date, hour: S.hour }; V.setModel(store.project, store.derived); if (has()) { V.setPlace(at(), S.labels); V.setBuildings(S.blds); } }
  catch (e) { console.warn(e); hud.replaceChildren(h('p.hint', '이 브라우저에서 3D를 못 켰어. 브라우저 설정에서 하드웨어 가속을 켜고 새로고침해.')); }
  let needle;

  /* ---- 평면 지도: 자리 잡기 ---- */
  function openMap() {
    if (map) { map.relayout(); if (has()) map.setCenter(LL([S.lat, S.lng])); return drawMarks(); }
    map = new M.Map(flat.firstChild, { center: LL(has() ? [S.lat, S.lng] : [36.3, 127.8]), level: has() ? 2 : 13 }); map.setMapTypeId(M.MapTypeId.HYBRID); map.addControl(new M.ZoomControl(), M.ControlPosition.RIGHT);
    M.event.addListener(map, 'click', e => { const p = [e.latLng.getLat(), e.latLng.getLng()]; if (pen) { pen.push(p); drawMarks(); drawSide(); } else if (map.getLevel() > 5) toast('더 확대한 다음 땅 가운데를 눌러'); else put(p); }); drawMarks();
  }
  function put(p, addr) { S.lat = p[0]; S.lng = p[1]; if (addr != null) S.addr = addr; S.lift = 0; if (V) V.lift = 0; stands = stand = null; keep(true); V?.setPlace(at(), S.labels); V?.setBuildings(S.blds); drawMarks(); drawSide(); drawTop(); }
  function drawMarks() {
    marks.forEach(m => m.setMap(null)); marks = []; if (!map) return; const add = (m) => { m.setMap(map); marks.push(m); return m; }, poly = (pts, c, o, f = .2) => add(new M.Polygon({ path: pts.map(LL), strokeWeight: 3, strokeColor: c, strokeOpacity: 1, fillColor: c, fillOpacity: f, ...o }));
    if (has() && V) { const g = p => toLL(at(), V.ground(p)), hp = store.project.house.pos; poly(store.project.site.poly.map(g), '#62cba2'); for (const r of store.derived.footprint) poly([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(p => g([p[0] + hp.x, p[1] + hp.y])), '#ffffff', { strokeWeight: 0 }, .75);
      const mk = add(new M.Marker({ position: LL([S.lat, S.lng]), draggable: true, title: '끌어서 옮기기' })); M.event.addListener(mk, 'dragend', () => { const q = mk.getPosition(); put([q.getLat(), q.getLng()]); }); }
    S.blds.forEach(b => poly(b.pts, '#f2bd4b')); if (pen?.length) { if (pen.length > 1) poly(pen, '#f2857d'); pen.forEach(p => add(new M.Circle({ center: LL(p), radius: .5, strokeWeight: 2, strokeColor: '#b3261e', fillColor: '#fff', fillOpacity: 1 }))); }
  }

  /* ---- 화면 바꾸기 ---- */
  async function go(t) {
    if (t !== 'put' && !has()) return toast('먼저 땅 자리를 잡아', 'bad'); if (t !== 'put' && !V) return toast('이 브라우저에서는 3D가 안 돼', 'bad'); const my = ++seq; pen = null; tab = t; flat.hidden = t !== 'put'; host.style.visibility = t === 'put' ? 'hidden' : ''; hud.replaceChildren(); drawTop(); drawSide();
    if (t === 'put') return openMap(); if (t === 'sky') return V.setMode('sky');
    if (!stands) { hud.replaceChildren(h('p.hint', '가까운 길거리 사진 찾는 중')); const got = await panos(M, at()).catch(() => []); if (dead || my !== seq) return; stands = got; }
    if (!stands.length) { hud.replaceChildren(h('p.hint', '이 땅 40m 안팎에는 카카오 길거리 사진이 없어. 하늘에서 보기를 써.')); await V.setMode('sky'); return drawSide(); }
    await walk(stand || stands[0].id, my);
  }
  async function walk(id, my = ++seq) { stand = id; hud.replaceChildren(h('p.hint', '길거리 사진 여는 중')); drawSide(); try { await V.setMode('road', id); if (dead || my !== seq) return; hud.replaceChildren(V.away < 9 ? h('p.hint', '사진 찍은 자리가 집과 너무 가까워. 다른 자리를 골라 봐.') : ''); } catch (e) { console.warn(e); if (my === seq) hud.replaceChildren(h('p.hint', '이 자리 사진을 못 열었어. 다른 자리를 골라.')); } }
  function drawTop() {
    needle = h('span.needle', { 'aria-hidden': 'true' }, h('i'), h('b', '북')); cams.replaceChildren(segmented([['put', '자리 잡기'], ['sky', '하늘에서'], ['road', '길에서']], tab, go, '보기'), ...(tab === 'sky' ? [h('div.camset', [['hero', '집'], ['wide', '동네'], ['top', '바로 위']].map(([k, l]) => btn(l, () => V.frame(k))))] : tab === 'road' ? [h('div.camset', btn('', () => V.setZoom(V.zoom + 1), { icon: 'plus', title: '크게' }), btn('넓게', () => V.setZoom(V.zoom - 1)), btn('집 보기', () => V.look(Math.atan2(-V.stand[0], V.stand[1]) * 180 / Math.PI, 6)))] : []), tab === 'put' ? '' : needle); V?.invalidate();
  }

  /* ---- 옆 조작판 ---- */
  const slide = (label, v, o, fmt, on) => { const out = h('output', fmt(v)), i = h('input', { type: 'range', value: v, oninput: () => { out.textContent = fmt(+i.value); on(+i.value); }, ...o }); i.setAttribute('type', 'range'); for (const k in o) i.setAttribute(k, o[k]); i.value = v; return h('div.rng', h('label', label, out, i)); };
  function drawSide() {
    const f = document.activeElement?.id; side.replaceChildren(...(tab === 'put' ? putPanel() : tab === 'sky' ? skyPanel() : roadPanel()).flat(Infinity).filter(Boolean)); if (f) document.getElementById(f)?.focus({ preventScroll: true });
  }
  function putPanel() {
    const q = field('주소나 장소', { id: 'pl-q', value: S.addr || store.project.meta.address || '', placeholder: '예: 양평군 서종면 문호리 100' }), run = async () => { const v = q.value().trim(); if (!v) return toast('주소를 써', 'bad'); try { found = await search(M, v); if (dead) return; if (found.length === 1) pick(found[0]); else drawSide(); } catch { toast('주소를 못 찾았어. 잠시 뒤 다시 해 봐', 'bad'); } }, pick = r => { found = null; put([r.lat, r.lng], r.name); map.setLevel(2); map.setCenter(LL([r.lat, r.lng])); };
    q.input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); run(); } });
    return [h('h2', '땅 찾기'), q, h('div.row', btn('찾기', run, { icon: 'search', kind: 'primary' })), h('p.mute', '찾기를 누르면 이 주소가 카카오로 가.'), found && (found.length ? h('div.found', found.map(r => btn(r.name, () => pick(r)))) : h('p', '그런 곳이 없어. 지번이나 읍·면 이름까지 써 봐.')),
      !has() ? h('p', '주소로 찾거나 지도를 확대해서 땅 가운데를 눌러.') : [h('h2', '자리 맞추기'), h('p.mute', '핀을 끌거나 땅 가운데를 눌러 옮겨. 초록은 네 땅, 하양은 집이야.'), V && turner(), h('div.row', btn('지적도 겹치기', () => { const T = M.MapTypeId.USE_DISTRICT; (map.jj = !map.jj) ? map.addOverlayMapTypeId(T) : map.removeOverlayMapTypeId(T); }, { icon: 'site' })),
        h('h2', '옆 건물 세우기'), h('p.mute', pen ? '지도에서 옆 건물 모서리를 차례로 눌러. 세 곳 넘게.' : '위성지도는 납작해. 옆 건물을 세우면 그림자와 높이를 견줄 수 있어.'), h('div.row', pen ? [btn('다 찍었어', () => { if (pen.length < 3) return toast('모서리를 세 곳 넘게 찍어', 'bad'); S.blds.push({ pts: pen, floors: 2 }); pen = null; keep(true); V?.setBuildings(S.blds); drawMarks(); drawSide(); }, { kind: 'primary' }), btn('그만', () => { pen = null; drawMarks(); drawSide(); })] : btn('건물 추가', () => { pen = []; drawSide(); }, { icon: 'plus' })), blds(),
        h('div.row.next', btn('하늘에서 보기', () => go('sky'), { icon: 'cube', kind: 'primary' }), btn('길에서 보기', () => go('road'), { icon: 'eye' }))]];
  }
  const blds = () => S.blds.length > 0 && h('ul.blds', S.blds.map((b, i) => h('li', field(`건물 ${i + 1}`, { value: b.floors, options: Array.from({ length: 25 }, (_, k) => [k + 1, `${k + 1}층`]), onchange: v => { b.floors = +v; keep(true); V?.setBuildings(S.blds); } }), btn('', () => { S.blds.splice(i, 1); keep(true); V?.setBuildings(S.blds); drawMarks(); drawSide(); }, { icon: 'trash', title: `건물 ${i + 1} 지우기` }))));
  const turner = () => [slide('방향 돌리기', S.turn, { min: -180, max: 180, step: 1 }, v => `${v}도`, v => { S.turn = v; V.setTurn(v); if (tab === 'put') drawMarks(); keep(); const b = side.querySelector('.fix'); if (b) b.hidden = !v; }), h('div.row.fix', { hidden: !S.turn }, btn('이 방향을 땅 정보에 넣기', async () => { if (!await confirmBox('땅 방향 바꾸기', '진북 방향이 바뀌면 일조 사선, 해 그림자, 도면의 방위가 같이 바뀌어.', '바꾸기')) return; const n = (((store.project.site.north || 0) - S.turn + 540) % 360) - 180; S.turn = V.turn = 0; keep(true); store.update(p => { p.site.north = n; }, '땅 방향'); drawSide(); }))];
  function sunPart() {
    const info = h('p.mute'), show = s => { info.textContent = s && s.alt > 0 ? `해 높이 ${s.alt.toFixed(0)}도` : '해가 진 시각'; }, set = o => { Object.assign(S, o); show(V.setSun({ date: S.date, hour: S.hour })); keep(); }; show(V.sun);
    return [h('h2', '해와 그림자'), slide('시각', S.hour, { min: 5, max: 20, step: .25 }, hm, v => set({ hour: v })), h('div.chips', DAYS.map(([d, l]) => h('button', { type: 'button', 'aria-pressed': String(S.date.slice(5) === d), onclick: e => { set({ date: S.date.slice(0, 5) + d }); side.querySelectorAll('.chips button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, l))), info];
  }
  const skyPanel = () => [h('h2', '하늘에서 보기'), h('p.mute', S.addr || '지도에서 고른 땅'), field('지도에 글자와 길 이름', { type: 'checkbox', value: S.labels, onchange: v => { S.labels = v; keep(); V.setPlace(at(), v); } }), turner(), ...sunPart(), S.blds.length > 0 && h('h2', '옆 건물'), blds(), note('info', '위성지도는 납작한 사진이야. 땅의 높낮이와 옆 건물은 안 솟아. 사진 속 그림자는 찍은 날 것이라 우리 집 그림자와 방향이 달라.')];
  const roadPanel = () => [h('h2', '서는 자리'), stands?.length ? h('div.found', stands.map(s => { const b = btn(s.name, () => walk(s.id)); b.setAttribute('aria-pressed', String(s.id === stand)); return b; })) : h('p.mute', stands ? '이 근처에는 길거리 사진이 없어.' : '찾는 중'), stands?.length > 0 && h('p.mute', '사진 속 길바닥을 누르면 그리로 걸어가.'),
    stands?.length > 0 && [h('h2', '사진과 맞추기'), slide('집 높낮이', S.lift, { min: -5, max: 5, step: .1 }, v => `${v > 0 ? '+' : ''}${v.toFixed(1)}m`, v => { S.lift = v; V.setLift(v); keep(); }), h('p.mute', '땅이 길보다 높으면 올리고 낮으면 내려. 사진기 높이는 2.5m로 어림했어.'), turner(), ...sunPart(), note('info', '사진은 납작해서 집 앞의 나무나 전봇대도 집 뒤로 가려져. 지금 땅에 있는 건물도 사진에 그대로 남아.')]];

  drawTop(); await go(tab); const off = store.subscribe((p, why) => { if (dead || String(why).startsWith('ext:')) return; V?.setModel(store.project, store.derived); if (tab === 'put') drawMarks(); });
  return () => { dead = true; clearTimeout(saveT); off(); V?.dispose(); };
}
