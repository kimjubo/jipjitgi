// 실제 땅에 세우기: 카카오 지도에서 자리를 잡고, 위성지도와 길거리 사진 위에 우리 집을 실제 크기로 세운다.
import { h, btn, note, segmented, field, toast, confirmBox } from '../core/ui.js';
import { loadKakao, search, panos, toLL, toXZ, HOME } from '../place/kakao.js';
import { around, far } from '../place/around.js';
import { LOOKS, lookOf } from '../place/blocks.js';
import { link } from '../ask/markdown.js';
const INIT = { lat: null, lng: null, addr: '', turn: 0, lift: 0, labels: false, date: '2026-06-21', hour: 14, blds: [], near: true, edits: {} }, DAYS = [['03-21', '춘분'], ['06-21', '하지'], ['09-23', '추분'], ['12-22', '동지']];
const hm = v => `${Math.floor(v)}시 ${String(Math.round(v % 1 * 60)).padStart(2, '0')}분`;

export async function mount(root, ctx) {
  const { store } = ctx, S = store.ext('place', INIT); let tab = S.lat == null ? 'put' : 'sky', M, V, map, marks = [], pen = null, found = null, stands = null, stand = null, dead = false, seq = 0, saveT, city = [], cityState = '', sel = null, askN = 0;
  const RANGE = 50;
  const host = h('div.stagebox'), flat = h('div.flat', h('div')), cams = h('div.cams'), hud = h('div.hud', { role: 'status' }), side = h('div.panelbody'), scene = h('div.scene', flat, host, cams, hud);
  root.append(h('h1.sr', '실제 땅에 세우기'), scene, h('aside.side', { 'aria-label': '조작판' }, side)); hud.append(h('p.hint', '지도 여는 중'));
  try { M = await loadKakao(); } catch (e) {
    console.warn('지도 안 열림', e); if (dead) return; root.classList.add('off'); root.replaceChildren(h('h1', '실제 땅에 세우기'), h('p', '위성지도와 길거리 사진 위에 네 집을 실제 크기로 세워 보는 화면이야.'),
      note('info', h('p', '여기서는 카카오 지도를 못 열어. 지도는 공개 주소에서만 돼.'), h('p', link(HOME, '공개 주소에서 열기'))), h('p.mute', '지금 집을 옮기려면 왼쪽 위 집 이름을 눌러 파일로 저장하고, 공개 주소에서 그 파일을 열어. 공개 주소에서도 안 열리면 인터넷 연결이나 광고 차단기를 확인해.')); return;
  }
  const keep = (now) => { clearTimeout(saveT); const f = () => store.setExt('place', o => Object.assign(o, S), INIT); now ? f() : saveT = setTimeout(f, 400); }, at = () => ({ lat: S.lat, lng: S.lng }), has = () => S.lat != null, LL = p => new M.LatLng(...p);
  try { const { PlaceStage } = await import('../place/stage.js'); if (dead || !root.isConnected) return; V = new PlaceStage(host, M, { onview: v => needle?.style.setProperty('--a', -v.heading() + 'deg'), onpick: id => { if (tab === 'put') return go('sky'); if (id !== sel) choose(id); } }); V.onstep = id => V.goPano(id, true).then(() => { if (dead) return; stand = id; drawSide(); }).catch(() => {}); V.turn = S.turn; V.lift = S.lift; V.sunset = { date: S.date, hour: S.hour }; V.setModel(store.project, store.derived); if (has()) { V.setPlace(at(), S.labels); } }
  catch (e) { console.warn(e); hud.replaceChildren(h('p.hint', '이 브라우저에서 3D를 못 켰어. 브라우저 설정에서 하드웨어 가속을 켜고 새로고침해.')); }
  let needle;

  /* ---- 평면 지도: 자리 잡기 ---- */
  function openMap() {
    if (map) { map.relayout(); if (has()) map.setCenter(LL([S.lat, S.lng])); return drawMarks(); }
    map = new M.Map(flat.firstChild, { center: LL(has() ? [S.lat, S.lng] : [36.3, 127.8]), level: has() ? 2 : 13 }); map.setMapTypeId(M.MapTypeId.HYBRID); map.addControl(new M.ZoomControl(), M.ControlPosition.RIGHT);
    M.event.addListener(map, 'click', e => { const p = [e.latLng.getLat(), e.latLng.getLng()]; if (pen) { pen.push(p); drawMarks(); drawSide(); } else if (map.getLevel() > 5) toast('더 확대한 다음 땅 가운데를 눌러'); else put(p); }); drawMarks();
  }
  function put(p, addr) { S.lat = p[0]; S.lng = p[1]; if (addr != null) S.addr = addr; S.lift = 0; if (V) V.lift = 0; stands = stand = null; keep(true); V?.setPlace(at(), S.labels); loadCity(); drawMarks(); drawSide(); drawTop(); if (tab === 'put' && V) { host.style.visibility = ''; V.resize(); V.setMode('sky'); } }
  function drawMarks() {
    marks.forEach(m => m.setMap(null)); marks = []; if (!map) return; const add = (m) => { m.setMap(map); marks.push(m); return m; }, poly = (pts, c, o, f = .2) => add(new M.Polygon({ path: pts.map(LL), strokeWeight: 3, strokeColor: c, strokeOpacity: 1, fillColor: c, fillOpacity: f, ...o }));
    if (has() && V) { const g = p => toLL(at(), V.ground(p)), hp = store.project.house.pos; poly(store.project.site.poly.map(g), '#62cba2'); for (const r of store.derived.footprint) poly([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(p => g([p[0] + hp.x, p[1] + hp.y])), '#ffffff', { strokeWeight: 0 }, .75);
      const mk = add(new M.Marker({ position: LL([S.lat, S.lng]), draggable: true, title: '끌어서 옮기기' })); M.event.addListener(mk, 'dragend', () => { const q = mk.getPosition(); put([q.getLat(), q.getLng()]); }); }
    if (has() && S.near) add(new M.Circle({ center: LL([S.lat, S.lng]), radius: RANGE, strokeWeight: 2, strokeColor: '#ffffff', strokeOpacity: .9, strokeStyle: 'shortdash', fillOpacity: 0 }));
    for (const b of shown(true)) { const m = poly(b.pts.map(p => toLL(at(), p)), b.mine ? '#f2857d' : '#f2bd4b', { strokeWeight: b.id === sel ? 5 : 2 }, b.off ? 0 : .35); M.event.addListener(m, 'click', e => { if (pen) return pen.push([e.latLng.getLat(), e.latLng.getLng()]), drawMarks(), drawSide(); choose(b.id === sel ? null : b.id); }); } if (pen?.length) { if (pen.length > 1) poly(pen, '#f2857d'); pen.forEach(p => add(new M.Circle({ center: LL(p), radius: .5, strokeWeight: 2, strokeColor: '#b3261e', fillColor: '#fff', fillOpacity: 1 }))); }
  }

  /* ---- 화면 바꾸기 ---- */
  async function go(t) {
    if (t !== 'put' && !has()) return toast('먼저 땅 자리를 잡아', 'bad'); if (t !== 'put' && !V) return toast('이 브라우저에서는 3D가 안 돼', 'bad'); const my = ++seq; pen = null; if (t !== tab) hud.replaceChildren(); tab = t; flat.hidden = t !== 'put'; host.classList.toggle('mini', t === 'put'); host.style.visibility = t === 'put' && !(V && has()) ? 'hidden' : ''; V?.resize(); hud.replaceChildren(); drawTop(); drawSide();
    if (t === 'put') { openMap(); if (V && has()) { V.resize(); await V.setMode('sky'); } return; } if (t === 'sky') return V.setMode('sky');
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
        ...cityPart(), pen && h('p.mute', '지도에서 빠진 건물의 모서리를 차례로 눌러. 세 곳 넘게.'), h('div.row', pen ? [btn('다 찍었어', () => { if (pen.length < 3) return toast('모서리를 세 곳 넘게 찍어', 'bad'); S.blds.push({ id: 'my' + Date.now().toString(36), pts: pen, floors: 2 }); pen = null; keep(true); refresh(); drawMarks(); drawSide(); }, { kind: 'primary' }), btn('그만', () => { pen = null; drawMarks(); drawSide(); })] : btn('빠진 건물 그리기', () => { pen = []; drawSide(); }, { icon: 'plus' })),
        h('div.row.next', btn('하늘에서 보기', () => go('sky'), { icon: 'cube', kind: 'primary' }), btn('길에서 보기', () => go('road'), { icon: 'eye' }))]];
  }
  /* ---- 둘레 건물: 자료에서 받은 것 + 손으로 그린 것 + 고친 값 ---- */
  /** 화면에 쓸 목록. all이면 숨긴 것도 */
  function shown(all) {
    if (!has()) return []; const lot = V ? store.project.site.poly.map(p => V.ground(p)) : [], cen = b => b.pts.reduce((s, p) => [s[0] + p[0] / b.pts.length, s[1] + p[1] / b.pts.length], [0, 0]), my = S.blds.map((b, i) => { const pts = b.pts.map(p => toXZ(at(), p)); return { id: b.id || 'my' + i, pts, floors: b.floors, known: '', dist: far(pts), area: Math.abs(pts.reduce((s, a, k) => { const q = pts[(k + 1) % pts.length]; return s + a[0] * q[1] - q[0] * a[1]; }, 0) / 2), drawn: i + 1 }; });
    return [...(S.near ? city : []), ...my].map(b => { const c = cen(b), e = S.edits[b.id] || {}, mine = lot.length > 2 && !b.drawn && (b.dist === 0 || far(lot.map(p => [p[0] - c[0], p[1] - c[1]])) === 0), v = { ...b, ...e, c, mine, edited: e.floors != null, off: e.off ?? mine }; return { ...v, look: e.look || lookOf(v) }; }).filter(b => all || !b.off);
  }
  function refresh() { V?.setBuildings(shown().map(b => ({ ...b })), sel); }
  async function loadCity() {
    const my = ++askN; city = []; sel = null; refresh(); if (!S.near || !has()) { cityState = ''; return; } cityState = 'wait'; drawSide();
    try { const got = await around(at(), RANGE); if (dead || my !== askN) return; city = got; cityState = 'ok'; } catch (e) { console.warn('둘레 건물', e); if (dead || my !== askN) return; cityState = 'fail'; }
    refresh(); if (tab === 'put') drawMarks(); drawSide();
  }
  function choose(id) { sel = id; V?.selectBuilding(id); if (tab === 'put') drawMarks(); drawSide(); if (id) side.querySelector('.bedit')?.scrollIntoView({ block: 'nearest' }); }
  const DIR = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'], labelOf = b => `${b.mine ? '내 땅' : `${DIR[Math.round((Math.atan2(b.c[0], -b.c[1]) / Math.PI * 180 + 360) % 360 / 45) % 8]}쪽 ${Math.round(b.dist)}m`}, ${b.name || `${Math.round(b.area)}㎡`}`;
  function cityPart() {
    const list = shown(true), b = list.find(v => v.id === sel), n = list.filter(v => !v.off).length, mine = list.filter(v => v.mine && v.off).length, set = (o) => { S.edits[b.id] = { ...(S.edits[b.id] || {}), ...o }; keep(true); refresh(); if (tab === 'put') drawMarks(); drawSide(); };
    return [h('h2', '둘레 건물'), field(`${RANGE}m 안의 실제 건물 세우기`, { type: 'checkbox', value: S.near, onchange: v => { S.near = v; keep(true); loadCity(); if (tab === 'put') drawMarks(); drawSide(); } }),
      cityState === 'wait' ? h('p.mute', '건물 자료 받는 중') : cityState === 'fail' ? h('div', h('p', '건물 자료를 못 받았어. 인터넷을 확인해.'), h('div.row', btn('다시 받기', loadCity))) : S.near && h('p.mute', n ? `${n}채를 세웠어. 윤곽은 실제 자료, 지붕은 위성사진이야. 벽 모양은 어림했어.` : '이 둘레에는 건물 자료가 없어. 시골이나 새로 지은 곳은 빠질 수 있어.', mine > 0 && ` 네 땅에 걸친 ${mine}채는 헐었다고 보고 뺐어.`),
      list.length > 0 && field('건물 고르기', { value: sel || '', options: [['', tab === 'road' ? '목록에서 고르기' : '화면에서 누르거나 여기서 고르기'], ...list.map(v => [v.id, labelOf(v) + (v.off ? ' (숨김)' : '')])], onchange: v => choose(v || null) }),
      b && h('div.bedit', h('p.mute', b.edited ? '층수는 네가 고친 값이야.' : b.known === 'height' ? `높이 ${b.height.toFixed(1)}m는 자료에 있는 값이야.` : b.known === 'floors' ? '층수는 자료에 있는 값이야.' : b.drawn ? '네가 그린 건물이야.' : '층수는 둘레를 보고 어림했어. 길거리 사진을 보고 고쳐.'),
        h('div.two', field('층수', { value: b.floors, options: Array.from({ length: Math.max(30, b.floors) }, (_, k) => [k + 1, `${k + 1}층`]), onchange: v => set({ floors: +v }) }), field('생김새', { value: b.look, options: LOOKS, onchange: v => set({ look: v }) })),
        h('div.row', btn(b.off ? '다시 세우기' : '숨기기', () => set({ off: !b.off })), b.drawn && btn('지우기', () => { S.blds.splice(b.drawn - 1, 1); delete S.edits[b.id]; sel = null; keep(true); refresh(); if (tab === 'put') drawMarks(); drawSide(); }, { icon: 'trash' }))),
      S.near && h('p.mute.credit', '건물 자료: ', link('https://overturemaps.org', '오버추어 지도'), ', ', link('https://www.openstreetmap.org/copyright', '© OpenStreetMap 기여자'), '. 받을 때 이 땅 둘레 2km쯤의 위치가 그쪽 서버로 가.')];
  }
  const turner = () => [slide('방향 돌리기', S.turn, { min: -180, max: 180, step: 1 }, v => `${v}도`, v => { S.turn = v; V.setTurn(v); refresh(); if (tab === 'put') drawMarks(); keep(); const b = side.querySelector('.fix'); if (b) b.hidden = !v; }), h('div.row.fix', { hidden: !S.turn }, btn('이 방향을 땅 정보에 넣기', async () => { if (!await confirmBox('땅 방향 바꾸기', '진북 방향이 바뀌면 일조 사선, 해 그림자, 도면의 방위가 같이 바뀌어.', '바꾸기')) return; const n = (((store.project.site.north || 0) - S.turn + 540) % 360) - 180; S.turn = V.turn = 0; keep(true); store.update(p => { p.site.north = n; }, '땅 방향'); drawSide(); }))];
  function sunPart() {
    const info = h('p.mute'), show = s => { info.textContent = s && s.alt > 0 ? `해 높이 ${s.alt.toFixed(0)}도` : '해가 진 시각'; }, set = o => { Object.assign(S, o); show(V.setSun({ date: S.date, hour: S.hour })); keep(); }; show(V.sun);
    return [h('h2', '해와 그림자'), slide('시각', S.hour, { min: 5, max: 20, step: .25 }, hm, v => set({ hour: v })), h('div.chips', DAYS.map(([d, l]) => h('button', { type: 'button', 'aria-pressed': String(S.date.slice(5) === d), onclick: e => { set({ date: S.date.slice(0, 5) + d }); side.querySelectorAll('.chips button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); } }, l))), info];
  }
  const skyPanel = () => [h('h2', '하늘에서 보기'), h('p.mute', S.addr || '지도에서 고른 땅'), field('지도에 글자와 길 이름', { type: 'checkbox', value: S.labels, onchange: v => { S.labels = v; keep(); V.setPlace(at(), v); } }), turner(), ...cityPart(), ...sunPart(), note('info', '바닥은 납작한 위성사진이라 땅의 높낮이는 안 나와. 사진 속 그림자는 찍은 날 것이라 우리 집 그림자와 방향이 달라.')];
  const roadPanel = () => [h('h2', '서는 자리'), stands?.length ? h('div.found', stands.map(s => { const b = btn(s.name, () => walk(s.id)); b.setAttribute('aria-pressed', String(s.id === stand)); return b; })) : h('p.mute', stands ? '이 근처에는 길거리 사진이 없어.' : '찾는 중'), stands?.length > 0 && h('p.mute', '사진 속 길바닥을 누르면 그리로 걸어가.'),
    stands?.length > 0 && [h('h2', '사진과 맞추기'), slide('집 높낮이', S.lift, { min: -5, max: 5, step: .1 }, v => `${v > 0 ? '+' : ''}${v.toFixed(1)}m`, v => { S.lift = v; V.setLift(v); keep(); }), h('p.mute', '땅이 길보다 높으면 올리고 낮으면 내려. 사진기 높이는 2.5m로 어림했어.'), turner(), ...cityPart(), ...sunPart(), note('info', '집 앞에 다른 건물이 있으면 그 뒤로 가려지게 했어. 나무나 전봇대는 못 가려. 지금 땅에 있는 건물도 사진에 그대로 남아.')]];

  refresh(); if (has()) loadCity(); drawTop(); await go(tab); const off = store.subscribe((p, why) => { if (dead || String(why).startsWith('ext:')) return; V?.setModel(store.project, store.derived); refresh(); if (tab === 'put') drawMarks(); });
  return () => { dead = true; clearTimeout(saveT); off(); V?.dispose(); };
}
