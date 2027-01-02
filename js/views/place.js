// 동네에서 보기: 카카오 지도에서 자리를 잡고, 위성지도와 길거리 사진 위에 우리 집을 실제 크기로 세운다.
import { h, btn, segmented, field, toast, confirmBox, group, row, more, menu } from '../core/ui.js';
import { loadKakao, search, panos, toLL, toXZ, HOME } from '../place/kakao.js';
import { around, far } from '../place/around.js';
import { LOOKS, lookOf } from '../place/blocks.js';
import { floatPanel, slider, cell } from '../model3d/float.js';
import { link } from '../ask/markdown.js';
const INIT = { lat: null, lng: null, addr: '', turn: 0, lift: 0, labels: false, date: '2026-06-21', hour: 14, blds: [], near: true, edits: {} }, DAYS = [['03-21', '춘분'], ['06-21', '하지'], ['09-23', '추분'], ['12-22', '동지']];
const hm = v => { const r = Math.round(v % 1 * 60); return `${Math.floor(v)}시${r ? ` ${r}분` : ''}`; };

export async function mount(root, ctx) {
  const { store } = ctx, S = store.ext('place', INIT); let tab = S.lat == null ? 'put' : 'sky', asking = S.lat == null, M, V, map, marks = [], pen = null, found = null, stands = null, stand = null, dead = false, seq = 0, saveT, city = [], cityState = '', sel = null, askN = 0;
  const RANGE = 50;
  const host = h('div.stagebox'), flat = h('div.flat', h('div')), cams = h('div.cams.glass'), ask = h('div.ask.glass'), hud = h('div.hud', { role: 'status' }), dock = h('div.dock.glass'), needle = h('span.needle.glass', { 'aria-hidden': 'true' }, h('i'), h('b', '북'));
  root.append(h('h1.sr', '동네에서 보기'), h('div.scene', flat, host), h('div.ui', cams, needle, ask, hud, dock)); [cams, ask, dock, needle].forEach(e => e.hidden = true); const tell = (...t) => hud.replaceChildren(...(t[0] ? [h('p.hint.glass', t)] : [])); tell('지도 여는 중');
  try { M = await loadKakao(); } catch (e) {
    console.warn('지도 안 열림', e); if (dead) return; const a = link(HOME, '공개 주소에서 열기'); a.className = 'btn primary'; root.classList.add('off');
    root.replaceChildren(h('h1', '동네에서 보기'), h('p.lead', '카카오 지도는 공개 주소에서만 열려서 여기서는 못 보여 줘.'), a,
      more('지금 집을 가져가려면', h('ol', h('li', '왼쪽 위 집 이름을 눌러 파일로 저장해.'), h('li', '공개 주소에서 그 파일을 열어.')), h('p.mute', '공개 주소에서도 안 열리면 인터넷 연결이나 광고 차단기를 확인해.'))); return;
  }
  const keep = (now) => { clearTimeout(saveT); const f = () => store.setExt('place', o => Object.assign(o, S), INIT); now ? f() : saveT = setTimeout(f, 400); }, at = () => ({ lat: S.lat, lng: S.lng }), has = () => S.lat != null, LL = p => new M.LatLng(...p);
  try { const { PlaceStage } = await import('../place/stage.js'); if (dead || !root.isConnected) return; V = new PlaceStage(host, M, { onview: v => needle.style.setProperty('--a', -v.heading() + 'deg'), onpick: id => { if (tab === 'put') return go('sky'); if (id !== sel) choose(id); } }); V.onstep = id => V.goPano(id, true).then(() => { if (dead) return; stand = id; panel.draw(); }).catch(() => {}); V.turn = S.turn; V.lift = S.lift; V.sunset = { date: S.date, hour: S.hour }; V.setModel(store.project, store.derived); if (has()) { V.setPlace(at(), S.labels); } }
  catch (e) { console.warn(e); }

  /* ---- 평면 지도: 자리 잡기 ---- */
  function openMap() {
    if (map) { map.relayout(); if (has()) map.setCenter(LL([S.lat, S.lng])); return drawMarks(); }
    map = new M.Map(flat.firstChild, { center: LL(has() ? [S.lat, S.lng] : [36.3, 127.8]), level: has() ? 2 : 13 }); map.setMapTypeId(M.MapTypeId.HYBRID); map.addControl(new M.ZoomControl(), M.ControlPosition.RIGHT);
    M.event.addListener(map, 'click', e => { const p = [e.latLng.getLat(), e.latLng.getLng()]; if (pen) { pen.push(p); drawMarks(); drawDock(); } else if (map.getLevel() > 5) toast('더 확대한 다음 땅 가운데를 눌러'); else put(p); }); drawMarks();
  }
  function put(p, addr) { S.lat = p[0]; S.lng = p[1]; if (addr != null) S.addr = addr; S.lift = 0; if (V) V.lift = 0; stands = stand = null; keep(true); V?.setPlace(at(), S.labels); loadCity(); drawMarks(); asking = false; redraw(); if (tab === 'put' && V) { host.style.visibility = ''; V.resize(); V.setMode('sky'); } }
  function drawMarks() {
    marks.forEach(m => m.setMap(null)); marks = []; if (!map) return; const add = (m) => { m.setMap(map); marks.push(m); return m; }, poly = (pts, c, o, f = .2) => add(new M.Polygon({ path: pts.map(LL), strokeWeight: 3, strokeColor: c, strokeOpacity: 1, fillColor: c, fillOpacity: f, ...o }));
    if (has() && V) { const g = p => toLL(at(), V.ground(p)), hp = store.project.house.pos; poly(store.project.site.poly.map(g), '#62cba2'); for (const r of store.derived.footprint) poly([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(p => g([p[0] + hp.x, p[1] + hp.y])), '#ffffff', { strokeWeight: 0 }, .75);
      const mk = add(new M.Marker({ position: LL([S.lat, S.lng]), draggable: true, title: '끌어서 옮기기' })); M.event.addListener(mk, 'dragend', () => { const q = mk.getPosition(); put([q.getLat(), q.getLng()]); }); }
    if (has() && S.near) add(new M.Circle({ center: LL([S.lat, S.lng]), radius: RANGE, strokeWeight: 2, strokeColor: '#ffffff', strokeOpacity: .9, strokeStyle: 'shortdash', fillOpacity: 0 }));
    for (const b of shown(true)) { const m = poly(b.pts.map(p => toLL(at(), p)), b.mine ? '#f2857d' : '#f2bd4b', { strokeWeight: b.id === sel ? 5 : 2 }, b.off ? 0 : .35); M.event.addListener(m, 'click', e => { if (pen) return pen.push([e.latLng.getLat(), e.latLng.getLng()]), drawMarks(), drawDock(); choose(b.id === sel ? null : b.id); }); } if (pen?.length) { if (pen.length > 1) poly(pen, '#f2857d'); pen.forEach(p => add(new M.Circle({ center: LL(p), radius: .5, strokeWeight: 2, strokeColor: '#b3261e', fillColor: '#fff', fillOpacity: 1 }))); }
  }

  /* ---- 화면 바꾸기 ---- */
  const redraw = () => { drawTop(); drawAsk(); drawDock(); panel.draw(); };
  async function go(t) {
    if (t !== 'put' && !has()) return toast('먼저 땅 자리를 잡아', 'bad'); if (t !== 'put' && !V) return toast('이 브라우저에서는 3D가 안 돼', 'bad'); const my = ++seq; pen = null; asking = !has(); if (t !== tab) panel.close(); tab = t; flat.hidden = t !== 'put'; host.classList.toggle('mini', t === 'put'); host.style.visibility = t === 'put' && !(V && has()) ? 'hidden' : ''; V?.resize(); tell(); redraw();
    if (t === 'put') { openMap(); if (V && has()) { V.resize(); await V.setMode('sky'); } return; } if (t === 'sky') return V.setMode('sky');
    if (!stands) { tell('가까운 길거리 사진 찾는 중'); const got = await panos(M, at()).catch(() => []); if (dead || my !== seq) return; stands = got; }
    if (!stands.length) { tell('이 땅 40m 안팎에는 길거리 사진이 없어. 하늘에서 봐.'); await V.setMode('sky'); return redraw(); }
    await walk(stand || stands[0].id, my);
  }
  async function walk(id, my = ++seq) { stand = id; tell('길거리 사진 여는 중'); redraw(); try { await V.setMode('road', id); if (dead || my !== seq) return; tell(V.away < 9 ? '사진 찍은 자리가 집과 너무 가까워. 다른 자리를 골라 봐.' : ''); } catch (e) { console.warn(e); if (my === seq) tell('이 자리 사진을 못 열었어. 다른 자리를 골라.'); } }
  function drawTop() {
    cams.hidden = !has(); needle.hidden = tab === 'put'; cams.replaceChildren(segmented([['put', '자리'], ['sky', '하늘에서'], ['road', '길에서']], tab, go, '보기')); V?.invalidate();
  }

  /* ---- 땅 찾기: 주소 한 칸과 단추 하나 ---- */
  function drawAsk() {
    ask.hidden = tab !== 'put' || !asking; if (ask.hidden) return ask.replaceChildren(); const old = document.getElementById('pl-q')?.value, had = document.activeElement?.id === 'pl-q';
    const q = h('input', { id: 'pl-q', type: 'search', 'aria-label': '주소나 장소', value: old ?? (S.addr || store.project.meta.address || ''), placeholder: '예: 양평군 서종면 문호리 100', enterKeyHint: 'search' }), pick = r => { found = null; put([r.lat, r.lng], r.name); map.setLevel(2); map.setCenter(LL([r.lat, r.lng])); };
    const run = async () => { const v = q.value.trim(); if (!v) return toast('주소를 써', 'bad'); try { found = await search(M, v); if (dead) return; if (found.length === 1) pick(found[0]); else drawAsk(); } catch (e) { console.warn(e); toast('주소를 못 찾았어. 잠시 뒤 다시 해 봐', 'bad'); } };
    q.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); run(); } });
    ask.replaceChildren(...[h('div.askh', h('h2', has() ? '다른 땅 찾기' : '네 땅이 어디야?'), has() && btn('', () => { asking = false; found = null; redraw(); }, { icon: 'x', title: '닫기' })), h('div.askq', q, btn('찾기', run, { kind: 'primary' })),
      found && (found.length ? h('div.found.rows', found.map(r => row({ title: r.name, onclick: () => pick(r) }))) : h('p', '그런 곳이 없어. 지번이나 읍·면 이름까지 써 봐.')), h('p.mute', '지도를 확대해서 땅을 바로 눌러도 돼. 찾기를 누르면 주소가 카카오로 가.')].filter(Boolean)); if (had) q.focus({ preventScroll: true });
  }

  /* ---- 아래 막대: 지금 할 일 ---- */
  function drawDock() {
    dock.hidden = !has() && !pen; if (dock.hidden) return; const set = btn('보기 설정', () => panel.toggle(), { icon: 'menu' }); set.classList.add('setb'); set.setAttribute('aria-expanded', String(panel.on)); dock.className = 'dock glass' + (tab === 'put' ? ' put' : '');
    if (tab === 'put' && pen) return dock.replaceChildren(h('p', h('b', '빠진 건물 그리기'), h('small', `모서리를 차례로 눌러. ${pen.length}곳 찍음`)), btn('그만', () => { pen = null; drawMarks(); drawDock(); }), btn('다 찍었어', () => { if (pen.length < 3) return toast('모서리를 세 곳 넘게 찍어', 'bad'); S.blds.push({ id: 'my' + Date.now().toString(36), pts: pen, floors: 2 }); pen = null; keep(true); refresh(); drawMarks(); redraw(); }, { kind: 'primary' }));
    if (tab === 'put') return dock.replaceChildren(h('p', h('b', '여기 맞아?'), h('small', '핀을 끌거나 땅 가운데를 눌러 옮겨')), h('div.next', V && btn('하늘에서 보기', () => go('sky'), { kind: 'primary' }), menu([btn('다른 땅 찾기', () => { asking = true; redraw(); document.getElementById('pl-q')?.select(); }, { icon: 'search' }), V && btn('방향 돌리기', () => panel.open(), { icon: 'redo' }),
      btn('지적도 겹치기', () => { const T = M.MapTypeId.USE_DISTRICT; (map.jj = !map.jj) ? map.addOverlayMapTypeId(T) : map.removeOverlayMapTypeId(T); }, { icon: 'site' }), btn('둘레 건물', () => panel.open('city'), { icon: 'home' }), btn('빠진 건물 그리기', () => { panel.close(); pen = []; drawDock(); }, { icon: 'plus' })])));
    if (tab === 'sky') return dock.replaceChildren(...[['hero', '집'], ['wide', '동네'], ['top', '바로 위']].map(([k, l]) => btn(l, () => V.frame(k))), h('span.split'), set);
    const at = h('select', { 'aria-label': '서는 자리', onchange: () => walk(at.value) }, !stands?.some(s => s.id === stand) && h('option', { value: '' }, '걸어간 자리'), (stands || []).map(s => h('option', { value: s.id }, `${s.name}에서`))); at.value = stands?.some(s => s.id === stand) ? stand : '';
    dock.replaceChildren(...(stands?.length ? [at, btn('', () => V.setZoom(V.zoom + 1), { icon: 'plus', title: '크게' }), btn('넓게', () => V.setZoom(V.zoom - 1)), btn('집 보기', () => V.look(Math.atan2(-V.stand[0], V.stand[1]) * 180 / Math.PI, 6))] : []), h('span.split'), set);
  }

  /* ---- 둘레 건물: 자료에서 받은 것 + 손으로 그린 것 + 고친 값 ---- */
  /** 화면에 쓸 목록. all이면 숨긴 것도 */
  function shown(all) {
    if (!has()) return []; const lot = V ? store.project.site.poly.map(p => V.ground(p)) : [], cen = b => b.pts.reduce((s, p) => [s[0] + p[0] / b.pts.length, s[1] + p[1] / b.pts.length], [0, 0]), my = S.blds.map((b, i) => { const pts = b.pts.map(p => toXZ(at(), p)); return { id: b.id || 'my' + i, pts, floors: b.floors, known: '', dist: far(pts), area: Math.abs(pts.reduce((s, a, k) => { const q = pts[(k + 1) % pts.length]; return s + a[0] * q[1] - q[0] * a[1]; }, 0) / 2), drawn: i + 1 }; });
    return [...(S.near ? city : []), ...my].map(b => { const c = cen(b), e = S.edits[b.id] || {}, mine = lot.length > 2 && !b.drawn && (b.dist === 0 || far(lot.map(p => [p[0] - c[0], p[1] - c[1]])) === 0), v = { ...b, ...e, c, mine, edited: e.floors != null, off: e.off ?? mine }; return { ...v, look: e.look || lookOf(v) }; }).filter(b => all || !b.off);
  }
  function refresh() { V?.setBuildings(shown().map(b => ({ ...b })), sel); }
  async function loadCity() {
    const my = ++askN; city = []; sel = null; refresh(); if (!S.near || !has()) { cityState = ''; return; } cityState = 'wait'; panel.draw();
    try { const got = await around(at(), RANGE); if (dead || my !== askN) return; city = got; cityState = 'ok'; } catch (e) { console.warn('둘레 건물', e); if (dead || my !== askN) return; cityState = 'fail'; }
    refresh(); if (tab === 'put') drawMarks(); panel.draw();
  }
  function choose(id) { sel = id; V?.selectBuilding(id); if (tab === 'put') drawMarks(); if (id) panel.open('bld'); else panel.draw(); }
  const DIR = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'], labelOf = b => `${b.mine ? '내 땅' : `${DIR[Math.round((Math.atan2(b.c[0], -b.c[1]) / Math.PI * 180 + 360) % 360 / 45) % 8]}쪽 ${Math.round(b.dist)}m`}, ${b.name || `${Math.round(b.area)}㎡`}`;

  /* ---- 보기 설정 ---- */
  const live = () => shown().length, PAGES = { root: { title: '보기 설정', body: rootPage }, sun: { title: '해와 그림자', body: sunPage }, city: { title: '둘레 건물', body: cityPage }, bld: { title: '건물 고치기', body: bldPage, up: 'city' } }, panel = floatPanel(root, { pages: PAGES, onchange: () => dock.querySelector('.setb')?.setAttribute('aria-expanded', String(panel.on)) }); root.append(panel.el);
  const turner = () => V && cell(slider('방향 돌리기', S.turn, { min: -180, max: 180, step: 1, id: 'pl-turn', say: v => `${v}도`, on: v => { S.turn = v; V.setTurn(v); refresh(); if (tab === 'put') drawMarks(); keep(); const b = panel.el.querySelector('.fix'); if (b) b.hidden = !v; } }), h('div.fix', { hidden: !S.turn }, btn('이 방향을 땅 정보에 넣기', async () => { if (!await confirmBox('땅 방향 바꾸기', '진북 방향이 바뀌면 일조 사선, 해 그림자, 도면의 방위가 같이 바뀌어.', '바꾸기')) return; const n = (((store.project.site.north || 0) - S.turn + 540) % 360) - 180; S.turn = V.turn = 0; keep(true); store.update(p => { p.site.north = n; }, '땅 방향'); panel.draw(); })));
  function rootPage() {
    return [group('', [turner(), tab === 'road' && cell(slider('집 높낮이', S.lift, { min: -5, max: 5, step: .1, id: 'pl-lift', say: v => `${v > 0 ? '+' : ''}${v.toFixed(1)}m`, on: v => { S.lift = v; V.setLift(v); keep(); } }))], tab === 'road' ? '땅이 길보다 높으면 올리고 낮으면 내려. 사진 속 길바닥을 누르면 그리로 걸어가.' : S.addr || ''),
      group('', [tab === 'sky' && cell(field('지도에 글자와 길 이름', { type: 'checkbox', value: S.labels, onchange: v => { S.labels = v; keep(); V.setPlace(at(), v); } })), V && tab !== 'put' && row({ title: '해와 그림자', value: `${+S.date.slice(5, 7)}월 ${+S.date.slice(8)}일 ${hm(S.hour)}`, onclick: () => panel.open('sun') }), row({ title: '둘레 건물', value: cityState === 'wait' ? '받는 중' : S.near || live() ? `${live()}채` : '안 세움', onclick: () => panel.open('city') })]),
      tab !== 'put' && h('p.mute', tab === 'sky' ? '바닥은 납작한 위성사진이라 땅의 높낮이는 안 나와. 사진 속 그림자는 찍은 날 것이라 우리 집 그림자와 방향이 달라.' : '사진기 높이는 2.5m로 어림했어. 앞 건물 뒤로는 가려지지만 나무나 전봇대는 못 가려. 지금 땅에 있는 건물도 사진에 그대로 남아.')];
  }
  function sunPage() {
    const info = h('p.mute'), show = s => { info.textContent = s && s.alt > 0 ? `해 높이 ${s.alt.toFixed(0)}도` : '해가 진 시각'; }, set = o => { Object.assign(S, o); show(V.setSun({ date: S.date, hour: S.hour })); keep(); }; show(V.sun);
    return group('', [cell(slider('시각', S.hour, { min: 5, max: 20, step: .25, id: 'pl-hour', say: hm, on: v => set({ hour: v }) }), h('div.chips', DAYS.map(([d, l]) => h('button', { type: 'button', 'aria-pressed': String(S.date.slice(5) === d), onclick: () => { set({ date: S.date.slice(0, 5) + d }); panel.draw(); } }, l))), info)]);
  }
  function cityPage() {
    const list = shown(true), n = live(), mine = list.filter(v => v.mine && v.off).length;
    return [group('', [cell(field(`${RANGE}m 안의 실제 건물 세우기`, { type: 'checkbox', value: S.near, onchange: v => { S.near = v; keep(true); loadCity(); if (tab === 'put') drawMarks(); panel.draw(); } }))], cityState === 'wait' ? '건물 자료 받는 중' : cityState === 'fail' ? '' : S.near ? [n ? `${n}채를 세웠어. 벽 모양은 어림했어.` : '이 둘레에는 건물 자료가 없어. 시골이나 새로 지은 곳은 빠질 수 있어.', mine > 0 && ` 네 땅에 걸친 ${mine}채는 헐었다고 보고 뺐어.`] : ''),
      cityState === 'fail' && h('div', h('p', '건물 자료를 못 받았어. 인터넷을 확인해.'), btn('다시 받기', loadCity)), list.length > 0 && group('고칠 건물 고르기', list.map(v => row({ title: labelOf(v), value: v.off ? '숨김' : `${v.floors}층`, current: v.id === sel, onclick: () => choose(v.id) })), tab === 'road' ? '' : '화면에서 건물을 눌러도 돼.'),
      S.near && h('p.mute', '윤곽은 실제 자료, 지붕은 위성사진이야. 자료: ', link('https://overturemaps.org', '오버추어 지도'), ', ', link('https://www.openstreetmap.org/copyright', '© OpenStreetMap 기여자'), '. 받을 때 이 땅 둘레 2km쯤의 위치가 그쪽 서버로 가.')];
  }
  function bldPage() {
    const b = shown(true).find(v => v.id === sel); if (!b) return h('p.mute', '건물을 골라.'); const set = o => { S.edits[b.id] = { ...(S.edits[b.id] || {}), ...o }; keep(true); refresh(); if (tab === 'put') drawMarks(); panel.draw(); };
    return [group(labelOf(b), [cell(field('층수', { id: 'pl-fl', value: b.floors, options: Array.from({ length: Math.max(30, b.floors) }, (_, k) => [k + 1, `${k + 1}층`]), onchange: v => set({ floors: +v }) })), cell(field('생김새', { id: 'pl-look', value: b.look, options: LOOKS, onchange: v => set({ look: v }) })), cell(field('세우기', { id: 'pl-off', type: 'checkbox', value: !b.off, onchange: v => set({ off: !v }) }))], b.edited ? '층수는 네가 고친 값이야.' : b.known === 'height' ? `높이 ${b.height.toFixed(1)}m는 자료에 있는 값이야.` : b.known === 'floors' ? '층수는 자료에 있는 값이야.' : b.drawn ? '네가 그린 건물이야.' : '층수는 둘레를 보고 어림했어. 길거리 사진을 보고 고쳐.'),
      b.drawn && btn('이 건물 지우기', () => { S.blds.splice(b.drawn - 1, 1); delete S.edits[b.id]; sel = null; keep(true); refresh(); if (tab === 'put') drawMarks(); panel.open('city'); }, { icon: 'trash', kind: 'danger' })];
  }

  refresh(); if (has()) loadCity(); await go(tab); if (V === undefined) tell('이 브라우저에서 3D를 못 켰어. 브라우저 설정에서 하드웨어 가속을 켜고 새로고침해.');
  const off = store.subscribe((p, why) => { if (dead || String(why).startsWith('ext:')) return; V?.setModel(store.project, store.derived); refresh(); if (tab === 'put') drawMarks(); });
  return () => { dead = true; clearTimeout(saveT); off(); V?.dispose(); };
}
