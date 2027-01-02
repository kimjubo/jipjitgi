// 3D 목업 화면. 엔진은 js/model3d/viewer.js, 여기는 그 위에 뜬 조작만.
import { h, icon, btn, toast, segmented, field, fmt, group, row, more } from '../core/ui.js';
import { saveFile } from '../core/files.js';
import { MAX_FLOORS } from '../core/model.js';
import { stageList } from '../model3d/stages.js';
import { EXT_LIST, ROOF_LIST } from '../model3d/materials.js';
import { CAP } from '../model3d/section.js';
import { floatPanel, slider, cell } from '../model3d/float.js';

const REGION = [['37.9', '경기·강원 북부 (북위 37.9도)'], ['37.5', '서울·수도권 (37.5도)'], ['36.4', '충청·경북 (36.4도)'], ['35.5', '전라·경남 (35.5도)'], ['33.4', '제주 (33.4도)']];
const latOf = c => /제주/.test(c) ? '33.4' : /남부/.test(c) ? '35.5' : /중부1/.test(c) ? '37.9' : '37.5';
const hm = v => { const m = Math.round(v * 60), r = m % 60; return `${Math.floor(m / 60)}시${r ? ` ${r}분` : ''}`; }, DIR = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'], dirOf = a => DIR[Math.round(a / 45) % 8];
const DAYS = [['03-21', '춘분'], ['06-21', '하지'], ['09-23', '추분'], ['12-22', '동지']], YEAR = new Date().getFullYear();

export async function mount(root, ctx) {
  const { store } = ctx, sig = () => JSON.stringify([store.project.house, store.project.site, store.project.meta.name]), init = { lat: latOf(store.project.site.climate || ''), date: `${YEAR}-03-21`, hour: 14 };
  const host = h('div.stagebox'), cams = h('div.cams.glass'), floors = h('div.floors.glass', { role: 'group', 'aria-label': '층 고르기', hidden: true }), hud = h('div.hud', { 'aria-live': 'polite' }), dock = h('div.dock.glass'), needle = h('span.needle.glass', { 'aria-hidden': 'true' }, h('i'), h('b', '북'));
  const ui = h('div.ui', cams, needle, floors, hud, dock), scene = h('div.scene', host); root.append(h('h1.sr', '3D'), scene, ui); host.append(h('p.loading', '집 세우는 중')); ui.hidden = true;
  let V; try { const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) throw new Error('webgl'); gl.getExtension('WEBGL_lose_context')?.loseContext(); await new Promise(r => setTimeout(r, 20)); const { Viewer } = await import('../model3d/viewer.js'); if (!root.isConnected) return; V = new Viewer(host, { onframe, onmeasure, onwalk }); }
  catch (e) { console.warn(e); root.classList.add('nogl'); ui.remove(); host.replaceChildren(h('h2', '이 브라우저에서 3D를 못 켰어'), h('p', '브라우저 설정에서 하드웨어 가속(그래픽 가속)을 켜고 새로고침해. 회사 컴퓨터나 원격 접속에서는 막혀 있을 때가 많아.'), btn('도면으로 보기', () => ctx.go('drawings'), { icon: 'sheet', kind: 'primary' })); return; }
  host.querySelector('.loading')?.remove(); ui.hidden = false; let cur = '', play = 0, player = null, labels = false, mText = '', whereEl, lastRoom, said = '', sayT;
  const sunState = store.ext('model3d', init), hasRooms = () => store.derived.floors.some(f => f.rooms.length);
  function load() { cur = sig(); Object.assign(V.sun, { lat: Number(sunState.lat), date: sunState.date, hour: sunState.hour }); const lost = !hasRooms() && V.sect.on; if (lost) V.sect.on = false; try { V.setModel(store.project, store.derived); if (lost) V.view('hero', true); } catch (e) { console.error(e); toast('3D를 다시 만들지 못했어. 평면을 확인해.', 'bad'); } }
  const redraw = () => { drawCams(); drawFloors(); drawHud(); drawDock(); panel.draw(); };

  /* ---- 위 막대: 어디서 볼까 ---- */
  function drawCams() {
    cams.replaceChildren(...(V.mode === 'walk' ? [btn('나가기', () => V.setMode('orbit'), { icon: 'left', kind: 'primary' }), roomPick()]
      : [...[['hero', '전경'], ['front', '정면'], ['back', '뒷면'], ['top', '위']].map(([k, l]) => btn(l, () => V.view(k))), btn('걸어보기', () => { if (!hasRooms()) return toast('방이 없어. 평면부터 그려.', 'bad'); stop(); V.setMode('walk'); }, { kind: 'primary' })]));
  }
  const roomPick = () => { const sel = h('select', { 'aria-label': '방으로 바로 가기', onchange: () => { if (sel.value) V.setMode('walk', sel.value); sel.value = ''; V.canvas.focus({ preventScroll: true }); } }, h('option', { value: '' }, '방으로 바로 가기'), store.derived.floors.map(f => h('optgroup', { label: f.name }, f.rooms.filter(r => r.type !== 'void').map(r => h('option', { value: r.id }, r.name))))); return sel; };
  function stick() { const nub = h('i'), el = h('div.stick.glass', { role: 'presentation' }, nub); let id = null; const mv = e => { if (e.pointerId !== id) return; const r = el.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * .7), y = (e.clientY - r.top - R) / (R * .7); const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } nub.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; V.stick = [x, y]; V.invalidate(); }, up = () => { id = null; V.stick = [0, 0]; nub.style.transform = ''; V.invalidate(); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); mv(e); }); el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); return el; }
  function onframe(v) { needle.style.setProperty('--a', -v.heading() + 'deg'); if (v.mode === 'walk' && whereEl) { const r = v.walker.where(), k = r?.name || '집 밖'; if (k !== lastRoom) { lastRoom = k; whereEl.textContent = k; } } }
  function onwalk() { if (V.mode === 'walk') panel.close(); said = ''; redraw(); }

  /* ---- 오른쪽: 층 ---- */
  function drawFloors() {
    const fl = store.derived.floors, now = V.state.level; floors.hidden = fl.length < 2 || V.mode === 'walk'; if (floors.hidden) return;
    floors.replaceChildren(...[[null, '전체'], ...fl.map(f => [f.index, f.name]).reverse()].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(now === v), onclick: () => { V.set({ level: v }); if (v != null && V.mode !== 'walk') V.view('peel'); drawFloors(); drawDock(); } }, l)));
  }

  /* ---- 집 위에 잠깐 뜨는 말 ---- */
  function say(t) { said = t; clearTimeout(sayT); sayT = setTimeout(() => { said = ''; drawHud(); }, 3600); drawHud(); }
  function drawHud() {
    hud.replaceChildren(); whereEl = null; const walk = V.mode === 'walk';
    if (!hasRooms()) hud.append(h('div.hint.glass', h('p', '방을 그리면 여기에 집이 서.'), btn('평면 그리러 가기', () => ctx.go('plan'), { kind: 'primary' })));
    else if (walk) { whereEl = h('b'); lastRoom = undefined; const touch = matchMedia('(pointer:coarse)').matches || innerWidth < 700; if (touch) hud.append(stick()); hud.append(h('p.hint.glass', whereEl, touch ? ' 동그라미로 걷고 화면을 밀어 둘러봐' : ' W A S D로 걷고 드래그로 둘러봐. Shift는 빠르게')); }
    else if (V.sect.on && !(panel.on && panel.page === 'cut')) hud.append(legend(true)); else if (said) hud.append(h('p.hint.glass', said));
  }
  function legend(float) { const s = V.state.stage, v = new Set(V.built.solids.filter(q => s >= q.from).map(q => q.kind)), el = h('ul.legend', { 'aria-label': '자른 면 색' }, Object.keys(CAP).filter(k => v.has(k)).map(k => h('li', h('i', { style: { background: CAP[k][1] } }), CAP[k][0]))); if (float) { el.classList.add('glass'); el.append(h('li', btn('그만 자르기', () => setCut('off'), { kind: 'ghost' }))); } return el; }

  /* ---- 아래 막대: 집 안 들여다보기 · 공사 순서 · 보기 설정 ---- */
  const PEEL = [['all', '다 덮기', '지붕까지 덮은 완성 모습'], ['peel', '지붕 벗기기', '지붕과 천장만 들어냈어'], ['front', '앞벽 내리기', '방을 가리는 벽만 내렸어. 돌리면 따라 바뀌어'], ['down', '벽 빼기', '진한 줄이 벽, 끊긴 데가 문, 옅은 칸이 창이야']];
  const peelNow = () => V.state.walls !== 'up' ? V.state.walls : V.state.roof && V.state.level == null ? 'all' : 'peel';
  function setPeel(v) { const was = peelNow(), all = v === 'all'; if (all && labels) { labels = false; V.setLabels(false); } V.set({ roof: all, walls: v === 'front' || v === 'down' ? v : 'up', ...(all ? { level: null } : {}) }); if (V.mode !== 'walk' && (all || was === 'all')) V.view(all ? 'hero' : 'peel'); drawFloors(); drawDock(); panel.draw(); say(PEEL.find(p => p[0] === v)[2]); }
  function drawDock() {
    const set = btn(V.mode === 'walk' ? '설정' : '보기 설정', () => panel.toggle(), { icon: 'menu' }), walk = V.mode === 'walk'; set.classList.add('setb'); set.setAttribute('aria-expanded', String(panel.on)); dock.hidden = !hasRooms(); dock.setAttribute('role', 'group');
    if (V.measuring && !walk) { dock.className = 'dock glass ruler'; dock.setAttribute('aria-label', '치수 재기'); return dock.replaceChildren(h('p', { role: 'status' }, mText || '두 점을 차례로 눌러. 모서리에 저절로 붙어'), btn('지우기', () => { V.clearMarks(); mText = ''; drawDock(); }), btn('끝내기', () => { V.setMeasure(false); mText = ''; drawDock(); }, { kind: 'primary' })); }
    if (player) { dock.className = 'dock glass play'; dock.setAttribute('aria-label', '공사 순서'); return dock.replaceChildren(...player.kids); }
    dock.className = 'dock glass main'; dock.setAttribute('aria-label', '보기'); dock.replaceChildren(...(walk ? [] : [segmented(PEEL.map(p => p.slice(0, 2)), peelNow(), setPeel, '벽과 지붕 보기'), h('span.split')]), btn('공사 순서', openPlayer, { icon: 'hammer' }), set);
  }
  function onmeasure(m) { mText = m.miss ? '허공을 눌렀어. 벽이나 바닥을 눌러' : m.first ? '첫 점을 찍었어. 다음 점을 눌러' : [h('b', `${m.length.toFixed(2)}m`), ` 가로 ${m.flat.toFixed(2)}m, 높이 ${m.height.toFixed(2)}m`]; drawDock(); }

  /* ---- 공사 순서: 기초부터 완성까지 재생 ---- */
  function openPlayer() {
    panel.close(); const list = stageList(store.project.house.system), N = list.length - 1, name = h('b'), no = h('small'), desc = h('p.desc'), rg = h('input', { type: 'range', 'aria-label': '공사 순서', oninput: () => { stop(); setStage(+rg.value); } }), track = h('div.track', list.map((_, i) => h('i', { style: { left: `calc(13px + (100% - 26px)*${i / N})` } })), rg);
    rg.setAttribute('type', 'range'); Object.assign(rg, { min: 0, max: N, step: 1 }); const p = btn('', () => play ? stop() : start(), { kind: 'primary', title: '재생' });
    player = { N, setStage, mark: () => { p.replaceChildren(play ? h('span.pause', { 'aria-hidden': 'true' }) : icon('right', 24)); p.setAttribute('aria-label', play ? '멈춤' : '재생'); p.title = play ? '멈춤' : '재생'; }, kids: [h('div.ptop', p, h('div.ptext', h('p', name, no), desc), btn('', closePlayer, { icon: 'x', title: '공사 순서 닫기' })), track] };
    function setStage(i) { V.set({ stage: i }); rg.value = i; rg.setAttribute('aria-valuetext', list[i].name); track.style.setProperty('--p', `calc(13px + (100% - 26px)*${i / N})`); name.textContent = list[i].name; no.textContent = `${i + 1} / ${N + 1}`; desc.textContent = list[i].desc; for (const e of [name, desc]) { e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); } if (V.sect.on) drawHud(); }
    setStage(0); drawDock(); start(); p.focus({ preventScroll: true });
  }
  function start() { if (!player) return; if (V.state.stage >= player.N) player.setStage(0); clearInterval(play); play = setInterval(() => { if (V.state.stage < player.N) player.setStage(V.state.stage + 1); if (V.state.stage >= player.N) stop(); }, 2200); player.mark(); }
  function stop() { clearInterval(play); play = 0; player?.mark(); }
  function closePlayer() { stop(); player = null; V.set({ stage: 10 }); drawDock(); dock.querySelector('.btn')?.focus({ preventScroll: true }); }

  /* ---- 보기 설정 ---- */
  /** 한 층 올리기. 방 배치와 계단은 평면 쪽 창이 묻는다 */
  async function addFloor() {
    let up; try { up = await import('../plan/upstairs-dialog.js'); } catch (e) { console.warn('층 올리기 창 없음', e); ctx.go('plan'); return; }
    await up.openUpstairs({ store, commit: (label, fn, o) => store.update(p => fn(p.house.floors, p), label, o), onDone: () => { if (!root.isConnected) return; clearTimeout(t); stop(); player = null; if (sig() !== cur) load(); V.set({ stage: 10, roof: false, level: null }); if (V.mode === 'walk') V.setMode('orbit'); V.view('peel'); panel.close(); redraw(); } });
  }
  const check = (label, v, f, hint) => cell(field(label, { type: 'checkbox', value: v, onchange: f, hint }));
  const PAGES = { root: { title: '보기 설정', body: rootPage }, sun: { title: '해와 그림자', body: sunPage }, mat: { title: '외장과 지붕', body: matPage }, cut: { title: '잘라 보기', body: cutPage } }, panel = floatPanel(root, { pages: PAGES, onchange: () => { dock.querySelector('.setb')?.setAttribute('aria-expanded', String(panel.on)); drawHud(); } }); root.append(panel.el);
  function rootPage() {
    const fl = store.derived.floors, [, m, d] = sunState.date.split('-').map(Number), off = !V.sect.on;
    return [group('', [check('방 이름과 넓이', labels, v => { labels = v; V.setLabels(v); if (v && !V.sect.on && V.state.roof && V.state.level == null) { V.set({ roof: false }); if (V.mode !== 'walk') V.view('peel'); drawDock(); } }, '넓이는 벽 중심선 기준'), check('가구', V.state.furniture, v => V.set({ furniture: v })), check('이웃·나무·사람', V.state.context, v => V.set({ context: v }), '이웃집과 나무는 가정이야')]),
      group('', [row({ title: '해와 그림자', value: `${m}월 ${d}일 ${hm(sunState.hour)}`, onclick: () => panel.open('sun') }), row({ title: '외장과 지붕', value: store.project.house.finishes.ext, onclick: () => panel.open('mat') }), row({ title: '잘라 보기', value: off ? '안 자름' : CUTS.find(c => c[0] === V.sect.axis)[1], onclick: () => panel.open('cut') })]),
      group('', [row({ title: '치수 재기', icon: 'ruler', onclick: () => { panel.close(); if (V.mode === 'walk') V.setMode('orbit'); if (player) closePlayer(); V.setMeasure(true); mText = ''; drawDock(); } }), fl.length < MAX_FLOORS && hasRooms() && row({ title: `${fl.length + 1}층 올리기`, icon: 'plus', onclick: addFloor }), row({ title: '동네에서 보기', icon: 'site', onclick: () => ctx.go('place') })], '잰 길이는 마감면 기준이라 도면 치수보다 벽 두께만큼 짧아. 자재는 현장에서 다시 재.'),
      group('', [row({ title: '사진으로 저장', sub: '지금 보이는 모습 그대로', icon: 'down', onclick: async () => { const f = await V.png(); f ? saveFile(fname('png'), f, 'image/png') : toast('그림을 만들지 못했어', 'bad'); } }), row({ title: '3D 파일로 저장', sub: 'GLB. 블렌더 같은 3D 프로그램용', icon: 'cube', onclick: async () => { toast('3D 파일 만드는 중'); try { saveFile(fname('glb'), await V.glb(), 'model/gltf-binary'); } catch (e) { console.error(e); toast('3D 파일을 만들지 못했어', 'bad'); } } })], '3D는 모양 확인용이야. 뼈대와 철근의 실제 크기는 건축사와 구조기술사의 도면을 따라.')];
  }
  const fname = e => `${(store.project.meta.name || '우리집').replace(/[\\/:*?"<>|]/g, '')}_3D.${e}`;
  let saveT; const keepSun = () => { clearTimeout(saveT); saveT = setTimeout(() => store.setExt('model3d', o => Object.assign(o, sunState), init), 500); };
  function sunPage() {
    const out = h('div.sunout', { 'aria-live': 'polite' }), day = h('p.mute'), show = () => { const s = V.sunInfo; if (!s) return; out.replaceChildren(...(s.alt > 0 ? [h('b', `${dirOf(s.az)}쪽 하늘, 높이 ${s.alt.toFixed(0)}도`), h('span', s.alt < 12 ? '낮아서 그림자가 아주 길어' : `1m 막대 그림자가 ${(1 / Math.tan(s.alt * Math.PI / 180)).toFixed(1)}m`)] : [h('b', '해가 진 시간'), h('span', '창 밖으로 불빛이 새어 나와')])); day.textContent = `해 뜸 ${hm(s.rise)}, 해 짐 ${hm(s.set)}`; }, go = (o, keep) => { Object.assign(sunState, o); V.setSun({ lat: Number(sunState.lat), date: sunState.date, hour: Number(sunState.hour) }); show(); if (keep) keepSun(); };
    const kids = [out, group('', [cell(slider('시각', sunState.hour, { min: 4, max: 21, step: .25, id: 'm-hour', say: hm, on: v => go({ hour: v }), done: keepSun }), h('div.chips', DAYS.map(([md, l]) => h('button', { type: 'button', 'aria-pressed': String(sunState.date.slice(5) === md), onclick: () => { go({ date: `${sunState.date.slice(0, 4)}-${md}` }, true); panel.draw(); } }, l))), day)], '동지 오전 9시부터 오후 3시 사이를 움직여 봐. 그때 거실에 드는 해가 1년 중 가장 귀해.'),
      more('날짜와 지역', h('div.grid', field('날짜', { type: 'date', value: sunState.date, onchange: v => { if (/^\d{4}-\d\d-\d\d$/.test(v)) { go({ date: v }, true); panel.draw(); } } }), field('지역', { options: REGION, value: String(sunState.lat), onchange: v => go({ lat: v }, true) }), h('p.mute', `정북은 땅 화면에서 정한 방향(${store.project.site.north || 0}도)이야. 해 위치는 계산식 근삿값이고, 산과 실제 이웃 건물 그림자는 안 들어 있어.`)))]; show(); return kids;
  }
  function matPage() {
    const F = store.project.house.finishes, put = (k, v, l, merge) => store.update(p => { Object.assign(p.house.finishes, k ? { [k]: v } : v); }, l, { merge });
    const sw = (list, key, ckey) => h('div.swatches', (list.some(q => q[0] === F[key]) ? list : [[F[key], F[ckey]], ...list]).map(([n, c]) => h('button', { type: 'button', 'aria-pressed': String(F[key] === n), onclick: () => put('', { [key]: n, [ckey]: c }, `${n}(으)로 바꿈`) }, h('i', { style: { background: F[key] === n ? F[ckey] : c } }), n)));
    const color = (l, k) => { const c = h('input', { type: 'color', id: 'm-' + k, value: F[k], onchange: () => put(k, c.value, l, true) }); c.setAttribute('type', 'color'); c.value = F[k]; return h('div.colorrow', h('label', { htmlFor: 'm-' + k }, l), h('code', F[k]), c); };
    return [group('외장', [cell(sw(EXT_LIST, 'ext', 'extColor')), cell(color('외장 색', 'extColor'))]), group('지붕', [cell(store.derived.mainRoof?.type === '평지붕' ? h('p.mute', '평지붕이라 지붕재가 안 보여. 색은 테두리 덮개와 창 둘레에 쓰여.') : sw(ROOF_LIST, 'roof', 'roofColor')), cell(color('지붕 색', 'roofColor'))], '도면과 자재 목록도 같이 바뀌어. 실물 색은 달라. 손바닥만 한 견본을 햇빛 아래서 보고 정해.')];
  }
  const CUTS = [['off', '안 자름'], ['x', '동서'], ['y', '남북'], ['z', '높이']];
  function setCut(v) { if (v === 'off' && labels && V.state.roof && V.state.level == null) { labels = false; V.setLabels(false); } V.setSection(v === 'off' ? { on: false } : { on: true, axis: v, t: v === 'z' ? .5 : V.bestCut(v) }); if (v === 'z') { const [a, c] = V.sectionRange(); V.setSection({ t: Math.min(.98, (store.derived.floors[0].z0 / 1000 + 1.2 - a) / (c - a)) }); } if (v === 'x' || v === 'y') V.fly(...cutCam(v)); else if (v === 'z') V.view('top'); else V.view('hero'); V.openDoors(); drawHud(); panel.draw(); }
  function cutPage() {
    if (!hasRooms()) return h('p.mute', '아직 자를 집이 없어. 평면에서 방부터 넣어.'); const s = V.sect, at = t => { const [a, c] = V.sectionRange(), p = a + (c - a) * t; return s.axis === 'z' ? `땅에서 ${p.toFixed(1)}m` : `${s.axis === 'x' ? '서쪽' : '북쪽'} 끝에서 ${fmt.n(Math.max(0, p - a - .9), 1)}m`; };
    return [segmented(CUTS, s.on ? s.axis : 'off', setCut, '자르는 방향'), s.on && group('', [cell(slider('자르는 자리', s.t, { min: 0, max: 1, step: .005, id: 'm-cut', say: at, on: t => V.setSection({ t }) })), check('반대쪽 남기기', s.flip, v => { V.setSection({ flip: v }); if (s.axis !== 'z') V.fly(...cutCam(s.axis)); })]), s.on && legend(), h('p.mute', s.on ? '분홍 단열재가 벽과 지붕을 끊김 없이 두르는지 봐. 끊긴 곳에서 열이 새고 물방울(결로)이 맺혀.' : '케이크처럼 집을 잘라 벽 속과 천장 속을 보여 줘.')];
  }
  const cutCam = a => { const c = V.built.box.getCenter(V.ctl.target.clone()), z = V.built.box.getSize(c.clone()), D = Math.max(z.y * 2.6, (a === 'x' ? z.z : z.x) / Math.min(1.5, V.cam.aspect) * 1.95) + 3, k = V.sect.flip ? -1 : 1, p = c.clone(); p.y += D * .22; if (a === 'x') p.x += D * k; else p.z += D * k; return [p, c]; };

  load(); if (new URLSearchParams(location.search).has('debug3d')) globalThis.__v3d = V; redraw();
  let t; const un = store.subscribe((p, why) => { if (String(why).startsWith('ext:')) return; clearTimeout(t); t = setTimeout(() => { if (sig() === cur) return; stop(); player = null; V.state.stage = 10; load(); redraw(); }, 60); });
  return () => { un(); clearTimeout(t); clearTimeout(saveT); clearTimeout(sayT); clearInterval(play); V.dispose(); };
}
