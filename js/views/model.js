// 3D 목업 화면. 엔진은 js/model3d/viewer.js, 여기는 조작판만.
import { h, icon, btn, toast, note, segmented, field, fmt } from '../core/ui.js';
import { saveFile } from '../core/files.js';
import { MAX_FLOORS } from '../core/model.js';
import { stageList } from '../model3d/stages.js';
import { EXT_LIST, ROOF_LIST } from '../model3d/materials.js';
import { CAP } from '../model3d/section.js';

const REGION = [['37.9', '경기·강원 북부 (북위 37.9도)'], ['37.5', '서울·수도권 (37.5도)'], ['36.4', '충청·경북 (36.4도)'], ['35.5', '전라·경남 (35.5도)'], ['33.4', '제주 (33.4도)']];
const latOf = c => /제주/.test(c) ? '33.4' : /남부/.test(c) ? '35.5' : /중부1/.test(c) ? '37.9' : '37.5';
const hm = v => { const m = Math.round(v * 60); return `${Math.floor(m / 60)}시 ${String(m % 60).padStart(2, '0')}분`; }, DIR = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'], dirOf = a => DIR[Math.round(a / 45) % 8];
const DAYS = [['03-21', '춘분'], ['06-21', '하지'], ['09-23', '추분'], ['12-22', '동지']], YEAR = new Date().getFullYear();

export async function mount(root, ctx) {
  const { store } = ctx, sig = () => JSON.stringify([store.project.house, store.project.site, store.project.meta.name]), init = { lat: latOf(store.project.site.climate || ''), date: `${YEAR}-03-21`, hour: 14 };
  const host = h('div.stagebox'), panel = h('div.panelbody'), tabs = h('div.tabs', { role: 'tablist', 'aria-label': '3D 조작' }), dock = h('div.dock'), hud = h('div.hud'), cams = h('div.cams');
  root.append(h('h1.sr', '3D 목업'), h('div.scene', host, cams, hud), dock, h('aside.side', { 'aria-label': '3D 조작판' }, tabs, panel));
  host.append(h('p.loading', '집 세우는 중'));
  let V; try { const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) throw new Error('webgl'); gl.getExtension('WEBGL_lose_context')?.loseContext(); await new Promise(r => setTimeout(r, 20)); const { Viewer } = await import('../model3d/viewer.js'); if (!root.isConnected) return; V = new Viewer(host, { onframe, onmeasure, onwalk }); }
  catch (e) { console.warn(e); root.classList.add('nogl'); host.replaceChildren(note('warn', h('p', '이 브라우저에서 3D를 못 켰어. 브라우저 설정에서 하드웨어 가속(그래픽 가속)을 켜고 새로고침해. 회사 컴퓨터나 원격 접속에서는 막혀 있을 때가 많아.'), h('p', '집 모양은 설계도면의 입면도와 단면도에서도 볼 수 있어.')), btn('설계도면 보기', () => ctx.go('drawings'), { icon: 'sheet' })); [dock, tabs, panel, cams].forEach(e => e.remove()); return; }
  host.querySelector('.loading')?.remove(); let cur = '', tab = 'look', play = 0, labels = false, mText = '', needle, whereEl, lastRoom;
  const sunState = store.ext('model3d', init), hasRooms = () => store.derived.floors.some(f => f.rooms.length);
  function load() { cur = sig(); Object.assign(V.sun, { lat: Number(sunState.lat), date: sunState.date, hour: sunState.hour }); const lost = !hasRooms() && V.sect.on; if (lost) V.sect.on = false; try { V.setModel(store.project, store.derived); if (lost) V.view('hero', true); } catch (e) { console.error(e); toast('3D를 다시 만들지 못했어. 평면을 확인해.', 'bad'); } }

  /* ---- 화면 위 단추 ---- */
  const b = (l, f, o) => btn(l, f, o);
  function drawCams() {
    const walk = V.mode === 'walk'; needle = h('span.needle', { 'aria-hidden': 'true' }, h('i'), h('b', '북')); cams.replaceChildren(...(walk ? [b('나가기', () => V.setMode('orbit'), { icon: 'left', kind: 'primary' }), roomPick()] : [h('div.camset', [['hero', '전경'], ['front', '정면'], ['back', '뒷면'], ['top', '위']].map(([k, l]) => b(l, () => V.view(k)))), b('걸어보기', () => { if (!hasRooms()) { toast('방이 없어. 평면부터 그려.', 'bad'); return; } V.setMode('walk'); }, { icon: 'eye', kind: 'primary' })]), needle);
    hud.replaceChildren(); if (!hasRooms()) hud.append(h('p.hint', '아직 방이 없어. 평면 설계에서 방을 넣으면 여기 집이 서.')); else if (walk) { whereEl = h('b'); lastRoom = undefined; const touch = matchMedia('(pointer:coarse)').matches || innerWidth < 700; hud.append(h('p.hint', whereEl, touch ? ' 왼쪽 동그라미로 걷고 화면을 밀어 둘러봐' : ' W A S D로 걷고 드래그로 둘러봐. Shift는 빠르게')); if (touch) hud.append(stick()); }
    else if (V.measuring) hud.append(h('p.hint', mText || '두 점을 차례로 눌러. 모서리 근처는 자동으로 붙어')); else if (V.sect.on) hud.append(h('ul.legend', { 'aria-label': '자른 면 색' }, legend().map(k => h('li', h('i', { style: { background: CAP[k][1] } }), CAP[k][0]))));
  }
  const legend = () => { const s = V.state.stage, v = new Set(V.built.solids.filter(q => s >= q.from).map(q => q.kind)); return Object.keys(CAP).filter(k => v.has(k)); };
  const roomPick = () => { const sel = h('select', { 'aria-label': '방으로 바로 가기', onchange: () => { if (sel.value) V.setMode('walk', sel.value); sel.value = ''; V.canvas.focus({ preventScroll: true }); } }, h('option', { value: '' }, '방으로 바로 가기'), store.derived.floors.map(f => h('optgroup', { label: f.name }, f.rooms.filter(r => r.type !== 'void').map(r => h('option', { value: r.id }, r.name))))); return sel; };
  function stick() { const nub = h('i'), el = h('div.stick', { role: 'presentation' }, nub); let id = null; const mv = e => { if (e.pointerId !== id) return; const r = el.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * .7), y = (e.clientY - r.top - R) / (R * .7); const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } nub.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; V.stick = [x, y]; V.invalidate(); }, up = () => { id = null; V.stick = [0, 0]; nub.style.transform = ''; V.invalidate(); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; el.setPointerCapture(id); mv(e); }); el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); return el; }
  function onframe(v) { if (needle) needle.style.setProperty('--a', -v.heading() + 'deg'); if (v.mode === 'walk' && whereEl) { const r = v.walker.where(), k = r?.name || '집 밖'; if (k !== lastRoom) { lastRoom = k; whereEl.textContent = k; } } }
  function onwalk() { drawDock(); drawCams(); drawPanel(); }
  function onmeasure(m) { mText = m.miss ? '허공을 눌렀어. 벽이나 바닥을 눌러' : m.first ? '첫 점 찍음. 다음 점을 눌러' : `${m.length.toFixed(2)}m (가로 ${m.flat.toFixed(2)}m, 높이 ${m.height.toFixed(2)}m)`; drawCams(); }

  /* ---- 공사 순서 막대 ---- */
  function drawDock() {
    const list = stageList(store.project.house.system), s = V.state.stage, name = h('b', list[s].name), desc = h('span', list[s].desc), rg = h('input', { type: 'range', min: 0, max: list.length - 1, step: 1, value: s, 'aria-label': '공사 순서', 'aria-valuetext': list[s].name, oninput: () => { stop(); setStage(+rg.value); } }); rg.setAttribute('type', 'range'); rg.value = s;
    const p = btn('', () => play ? stop() : start(), { icon: 'right', title: '공사 순서 재생' }); dock.replaceChildren(h('div.docktop', p, h('div.docktext', h('p', name, h('small', `${s + 1}/${list.length}단계`)), h('p.desc', desc))), rg);
    const mark = () => { p.replaceChildren(play ? h('span.pause', { 'aria-hidden': 'true' }) : icon('right', 18)); p.setAttribute('aria-label', play ? '재생 멈춤' : '공사 순서 재생'); };
    function setStage(i) { V.set({ stage: i }); rg.value = i; rg.setAttribute('aria-valuetext', list[i].name); name.textContent = list[i].name; name.nextSibling.textContent = `${i + 1}/${list.length}단계`; desc.textContent = list[i].desc; if (V.sect.on) drawCams(); }
    function start() { setStage(V.state.stage >= list.length - 1 ? 0 : V.state.stage + 1); play = setInterval(() => { if (V.state.stage >= list.length - 1) stop(); else setStage(V.state.stage + 1); }, 1600); mark(); } function stop() { clearInterval(play); play = 0; mark(); } dock.stop = stop; mark();
  }

  /* ---- 옆 조작판 ---- */
  const TAB = [['look', '보기'], ['sun', '해'], ['mat', '재료'], ['cut', '자르기'], ['save', '저장']];
  function drawTabs() { tabs.replaceChildren(...TAB.map(([k, l]) => h('button', { type: 'button', role: 'tab', id: 'mt-' + k, 'aria-selected': String(k === tab), tabIndex: k === tab ? 0 : -1, onclick: () => { tab = k; drawTabs(); drawPanel(); }, onkeydown: e => { const i = TAB.findIndex(t => t[0] === tab), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) { tab = TAB[(i + d + TAB.length) % TAB.length][0]; drawTabs(); drawPanel(); tabs.querySelector('[aria-selected=true]').focus(); } } }, l))); panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', 'mt-' + tab); }
  const PEEL = [['all', '다 덮기', '지붕까지 덮은 완성 모습.'], ['peel', '지붕 벗기기', '지붕과 천장만 들어내고 벽은 세워 둬.'], ['front', '앞벽 내리기', '방을 가리는 벽만 내려가. 돌리면 바뀌어.'], ['down', '벽 빼기', '진한 줄이 벽, 끊긴 데가 문, 옅은 칸이 창이야.']];
  const peelNow = () => V.state.walls !== 'up' ? V.state.walls : V.state.roof && V.state.level == null ? 'all' : 'peel';
  function setPeel(v) { const was = peelNow(), all = v === 'all'; if (all && labels) { labels = false; V.setLabels(false); } V.set({ roof: all, walls: v === 'front' || v === 'down' ? v : 'up', ...(all ? { level: null } : {}) }); if (V.mode !== 'walk' && (all || was === 'all')) V.view(all ? 'hero' : 'peel'); drawPanel(); }
  /** 한 층 올리기. 방 배치와 계단은 평면 쪽 창이 묻는다 */
  async function addFloor() {
    let up; try { up = await import('../plan/upstairs-dialog.js'); } catch (e) { console.warn('층 올리기 창 없음', e); ctx.go('plan'); return; }
    await up.openUpstairs({ store, commit: (label, fn, o) => store.update(p => fn(p.house.floors, p), label, o), onDone: () => { if (!root.isConnected) return; clearTimeout(t); dock.stop?.(); if (sig() !== cur) load(); V.set({ stage: 10, roof: false, level: null }); if (V.mode === 'walk') V.setMode('orbit'); V.view('peel'); drawCams(); drawPanel(); drawDock(); } });
  }
  const check = (label, v, f, hint) => field(label, { type: 'checkbox', value: v, onchange: f, hint });
  function drawPanel() {
    const fl = store.derived.floors; if (tab === 'look') panel.replaceChildren(...[
      h('h2', '집 안 들여다보기'), segmented(PEEL.map(p => p.slice(0, 2)), peelNow(), setPeel, '벽과 지붕 보기'), h('p.mute.peelsay', PEEL.find(p => p[0] === peelNow())[2]),
      fl.length > 1 ? h('div.gap', h('p.lb', '층별로 보기'), segmented([['all', '전체'], ...fl.map(f => [String(f.index), f.name])], V.state.level == null ? 'all' : String(V.state.level), v => { V.set({ level: v === 'all' ? null : +v }); if (v !== 'all' && V.mode !== 'walk') V.view('peel'); drawPanel(); }, '층 고르기')) : null,
      fl.length < MAX_FLOORS && hasRooms() ? h('div.upfloor', btn(`${fl.length + 1}층 올리기`, addFloor, { icon: 'plus', kind: 'primary' }), h('p.mute', fl.length === 1 ? '위층 방과 계단 자리까지 같이 정해.' : '아래층 계단에 맞춰 계단 자리도 정해.')) : null,
      check('방 이름과 넓이', labels, v => { labels = v; V.setLabels(v); if (v && !V.sect.on && V.state.roof && V.state.level == null) { V.set({ roof: false }); if (V.mode !== 'walk') V.view('peel'); drawPanel(); } }, '넓이는 벽 중심선 기준'), check('가구', V.state.furniture, v => V.set({ furniture: v })), check('이웃·나무·사람', V.state.context, v => V.set({ context: v }), '이웃집과 나무는 가정. 사람은 어른 1.7m, 아이 1.1m'),
      h('h2', '내 땅에서 보기'), h('div.row', btn('실제 땅에 세우기', () => ctx.go('place'), { icon: 'site' })), h('p.mute', '카카오 위성지도와 길거리 사진 위에 이 집을 실제 크기로 세워.'),
      h('h2', '치수 재기'), h('div.row', btn(V.measuring ? '재기 끝내기' : '두 점 재기', () => { V.setMeasure(!V.measuring); mText = ''; drawCams(); drawPanel(); }, { icon: 'ruler', kind: V.measuring ? 'primary' : '' }), btn('지우기', () => { V.clearMarks(); mText = ''; drawCams(); }, { icon: 'trash' })), h('p.mute', '마감면 기준이라 도면의 벽 중심선 치수보다 벽 두께만큼 짧아. 자재는 현장에서 다시 재고 주문해.')].filter(Boolean));
    else if (tab === 'sun') sunPanel(); else if (tab === 'mat') matPanel(); else if (tab === 'cut') hasRooms() ? cutPanel() : panel.replaceChildren(h('h2', '집을 칼로 자르듯 보기'), h('p.mute', '아직 자를 집이 없어. 평면 설계에서 방부터 넣어.'));
    else panel.replaceChildren(h('h2', '밖으로 가져가기'), btn('지금 화면 PNG', async () => { const f = await V.png(); f ? saveFile(fname('png'), f, 'image/png') : toast('그림을 만들지 못했어', 'bad'); }, { icon: 'down' }), h('p.mute', '보이는 각도 그대로 큰 그림으로 저장. 이웃이나 시공팀에게 보여줄 때.'), btn('3D 파일 GLB', async () => { toast('3D 파일 만드는 중'); try { saveFile(fname('glb'), await V.glb(), 'model/gltf-binary'); } catch (e) { console.error(e); toast('3D 파일을 만들지 못했어', 'bad'); } }, { icon: 'cube' }), h('p.mute', '지금 켜진 부분만 담겨. 블렌더나 GLB를 여는 3D 프로그램에서 열려. 단위는 미터.'), note('info', '3D는 모양 확인용이야. 뼈대와 철근 배치는 흔한 규격으로 그린 그림이라, 실제 크기는 건축사와 구조기술사의 도면을 따라.'));
  }
  const fname = e => `${(store.project.meta.name || '우리집').replace(/[\\/:*?"<>|]/g, '')}_3D.${e}`;
  let saveT; const keepSun = () => { clearTimeout(saveT); saveT = setTimeout(() => store.setExt('model3d', o => Object.assign(o, sunState), init), 500); };
  function sunPanel() {
    const out = h('div.sunout', { 'aria-live': 'polite' }), show = () => { const s = V.sunInfo; if (!s) return; out.replaceChildren(h('p', s.alt > 0 ? [h('b', `${dirOf(s.az)}쪽 하늘, 높이 ${s.alt.toFixed(0)}도`), h('span', s.alt < 12 ? '낮아서 그림자가 아주 길어' : `1m 막대 그림자 ${(1 / Math.tan(s.alt * Math.PI / 180)).toFixed(1)}m`)] : [h('b', '해가 진 시간'), h('span', '창 밖으로 불빛이 새어 나오는 모습')]), h('p.mute', `해 뜸 ${hm(s.rise)}, 해 짐 ${hm(s.set)}`)); }, go = (o, keep) => { Object.assign(sunState, o); V.setSun({ lat: Number(sunState.lat), date: sunState.date, hour: Number(sunState.hour) }); show(); if (keep) keepSun(); };
    const tl = h('output', hm(sunState.hour)), hr = h('input', { type: 'range', min: 4, max: 21, step: .25, id: 'm-hour', oninput: () => { tl.textContent = hm(+hr.value); go({ hour: +hr.value }); }, onchange: () => keepSun() }); hr.setAttribute('type', 'range'); hr.min = 4; hr.max = 21; hr.step = .25; hr.value = sunState.hour;
    panel.replaceChildren(h('h2', '해와 그림자'), out, h('div.rng', h('label', { htmlFor: 'm-hour' }, '시각', tl), hr), h('div.chips', DAYS.map(([md, l]) => h('button', { type: 'button', 'aria-pressed': String(sunState.date.slice(5) === md), onclick: () => { go({ date: `${sunState.date.slice(0, 4)}-${md}` }, true); sunPanel(); } }, l))), field('날짜', { type: 'date', value: sunState.date, onchange: v => { if (/^\d{4}-\d\d-\d\d$/.test(v)) { go({ date: v }, true); sunPanel(); } } }), field('지역', { options: REGION, value: String(sunState.lat), onchange: v => go({ lat: v }, true) }), h('p.mute', `정북은 땅·법규에서 정한 방향(${store.project.site.north || 0}도)을 따라가. 동지 오전 9시부터 오후 3시 사이를 움직여 봐. 그때 거실에 드는 해가 1년 중 가장 귀해.`), h('p.mute', '해 위치는 천문 계산식의 근삿값. 산과 실제 이웃 건물 그림자는 안 들어 있어.')); show();
  }
  function matPanel() {
    const F = store.project.house.finishes, put = (k, v, l, merge) => store.update(p => { Object.assign(p.house.finishes, k ? { [k]: v } : v); }, l, { merge });
    const sw = (list, key, ckey) => h('div.swatches', (list.some(q => q[0] === F[key]) ? list : [[F[key], F[ckey]], ...list]).map(([n, c]) => h('button', { type: 'button', 'aria-pressed': String(F[key] === n), onclick: () => put('', { [key]: n, [ckey]: c }, `${n}(으)로 바꿈`) }, h('i', { style: { background: F[key] === n ? F[ckey] : c } }), n)));
    const color = (l, k) => { const c = h('input', { type: 'color', id: 'm-' + k, value: F[k], onchange: () => put(k, c.value, l, true) }); c.setAttribute('type', 'color'); c.value = F[k]; return h('div.colorrow', h('label', { htmlFor: 'm-' + k }, l), c, h('code', F[k])); };
    panel.replaceChildren(h('h2', '외장'), sw(EXT_LIST, 'ext', 'extColor'), color('외장 색', 'extColor'), h('h2', '지붕'), store.derived.mainRoof?.type === '평지붕' ? h('p.mute', '평지붕이라 지붕재가 안 보여. 색은 테두리 덮개와 창 둘레에 쓰여.') : sw(ROOF_LIST, 'roof', 'roofColor'), color('지붕 색', 'roofColor'), h('p.mute', '여기서 바꾸면 도면과 자재 목록도 같이 바뀌어. 화면 색은 실물과 달라. 손바닥만 한 견본을 햇빛 아래서 보고 정해.'));
  }
  function cutPanel() {
    const s = V.sect, r = () => V.sectionRange(), pos = h('output'), upd = () => { const [a, c] = r(), p = a + (c - a) * V.sect.t; pos.textContent = s.axis === 'z' ? `땅에서 ${p.toFixed(1)}m` : `${s.axis === 'x' ? '서쪽' : '북쪽'} 끝에서 ${fmt.n(Math.max(0, p - a - .9), 1)}m`; }, rg = h('input', { type: 'range', id: 'm-cut', oninput: () => { V.setSection({ t: +rg.value }); upd(); } }); rg.setAttribute('type', 'range'); rg.min = 0; rg.max = 1; rg.step = .005; rg.value = s.t; upd();
    panel.replaceChildren(h('h2', '집을 칼로 자르듯 보기'), segmented([['off', '안 자름'], ['x', '동서'], ['y', '남북'], ['z', '높이']], s.on ? s.axis : 'off', v => { if (v === 'off' && labels && V.state.roof && V.state.level == null) { labels = false; V.setLabels(false); } V.setSection(v === 'off' ? { on: false } : { on: true, axis: v, t: v === 'z' ? .5 : V.bestCut(v) }); if (v === 'z') { const [a, c] = r(); V.setSection({ t: Math.min(.98, (store.derived.floors[0].z0 / 1000 + 1.2 - a) / (c - a)) }); } if (v === 'x' || v === 'y') V.fly(...cutCam(v)); else if (v === 'z') V.view('top'); else V.view('hero'); V.openDoors(); drawCams(); drawPanel(); }, '자르는 방향'),
      ...(s.on ? [h('div.rng', h('label', { htmlFor: 'm-cut' }, '자르는 자리', pos), rg), check('반대쪽 남기기', s.flip, v => { V.setSection({ flip: v }); if (s.axis !== 'z') V.fly(...cutCam(s.axis)); })] : []), h('p.mute', '분홍은 단열재. 분홍이 벽과 지붕을 끊김 없이 두르는지 봐. 끊긴 곳에서 열이 새고 물방울(결로)이 맺혀.'));
    panel.querySelectorAll('.seg button').forEach(e => e.classList.add('tight'));
  }
  const cutCam = a => { const c = V.built.box.getCenter(V.ctl.target.clone()), z = V.built.box.getSize(c.clone()), D = Math.max(z.y * 2.6, (a === 'x' ? z.z : z.x) / Math.min(1.5, V.cam.aspect) * 1.95) + 3, k = V.sect.flip ? -1 : 1, p = c.clone(); p.y += D * .22; if (a === 'x') p.x += D * k; else p.z += D * k; return [p, c]; };

  load(); if (new URLSearchParams(location.search).has('debug3d')) globalThis.__v3d = V; drawCams(); drawTabs(); drawPanel(); drawDock();
  let t; const un = store.subscribe((p, why) => { if (String(why).startsWith('ext:')) return; clearTimeout(t); t = setTimeout(() => { if (sig() === cur) return; dock.stop?.(); load(); drawCams(); drawPanel(); drawDock(); }, 60); });
  return () => { un(); clearTimeout(t); clearTimeout(saveT); dock.stop?.(); V.dispose(); };
}
