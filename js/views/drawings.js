// 도면 화면: 첫 화면은 중요한 몇 장과 묶음 목록, 누르면 종이 한 장(확대·끌기·재기·메모)
import { h, btn, icon, modal, toast, note, fmt, segmented, pageHead, menu, field, more } from '../core/ui.js';
import { saveFile, copy } from '../core/files.js';
import { parseSheet, sheetSVG, exportPDF, planDXF, checkDXF, primsSVG, safeName, makeIFC, makeBook } from '../drawings/export.js';
import { fallbackSheets } from '../drawings/dxf.js';
import { legendBody } from '../drawings/legend.js';
import { easyName, keySheets } from '../drawings/names.js';

const GROUPS = { A: '건축', C: '대지', S: '구조', D: '상세', M: '기계설비', P: '위생설비', E: '전기', F: '소방', G: '가스', L: '조경' };
const groupOf = s => GROUPS[String(s.no)[0]] || '기타', MM = 96 / 25.4, PIN0 = { pins: [] };
const SHELF = { A: '건축', C: '건축', L: '건축', D: '상세', S: '구조', M: '설비', P: '설비', G: '설비', F: '설비', E: '전기' }, SAY = { 건축: '평면·겉모습·자른 모습·목록', 상세: '이음새를 크게 그린 그림', 구조: '기초와 뼈대', 설비: '물·난방·환기', 전기: '전등·콘센트·분전반' }, shelfOf = s => SHELF[String(s.no)[0]] || '기타';
let lastId = null; // 화면을 떠났다 와도 보던 도면 유지
const ratio = s => { const m = /1\s*[:/]\s*([\d,]+)/.exec(s?.scale || ''); return m ? Number(m[1].replace(/,/g, '')) : 0; };
const len = mm => mm >= 1000 ? `${fmt.n(mm / 1000, 2)}m` : `${fmt.n(mm)}mm`;

async function loadSheets(p, d) {
  let missing = false, errors = [];
  try { const m = await import('../drawings/index.js'), s = m.allSheets(p, d); errors = m.sheetErrors?.() || []; if (s.length) return { sheets: s, errors, missing }; missing = true; } catch (e) { console.warn('도면 모듈', e); missing = true; }
  return { sheets: fallbackSheets(p, d), errors, missing };
}

export function mount(root, ctx) {
  const { store } = ctx;
  let sheets = [], cur = null, v = { s: 1, x: 0, y: 0 }, fitS = 1, mode = 'pan', measure = [], hover = null, snaps = [], scaleN = 0, alive = true, timer = 0, run = 0, touched = false, busy = null;
  const pins = () => store.ext('drawings', PIN0).pins, pinsOf = id => pins().filter(p => p.sheet === id).map((p, i) => ({ ...p, n: i + 1 }));

  /* ---------- 뼈대 ---------- */
  const list = h('nav.list', { 'aria-label': '도면 목록' }), cards = h('div.cards'), urls = [], pick = h('select.pick', { 'aria-label': '도면 고르기', onchange: () => open(pick.value) });
  const ink = h('div.ink'), shadow = ink.attachShadow({ mode: 'open' }), over = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), pinBox = h('div.pins');
  over.classList.add('over'); over.setAttribute('aria-hidden', 'true');
  const paper = h('div.paper', ink, over, pinBox), bar = h('div.sbar', h('i'), h('span')), tip = h('div.tip', { role: 'status', hidden: true });
  const stage = h('div.stage', { tabIndex: 0, role: 'group', 'aria-label': '도면. 화살표로 이동, 더하기·빼기로 확대, 0으로 맞춤, PageUp·PageDown으로 앞뒤 도면' }, paper, bar, tip);
  const title = h('div.ttl'), zoomB = h('button.btn.zoom', { type: 'button', title: '한 장이 다 보이게 맞춤', onclick: () => fit() });
  const tools = {}; const tool = (id, label, ic, say) => tools[id] = Object.assign(btn(label, () => setMode(mode === id ? 'pan' : id), { icon: ic }), { title: say });
  const msg = h('div.msgs'), act = () => [btn('읽는 법', () => modal({ title: '도면 읽는 법', wide: true, body: legendBody() }), { icon: 'book' }), btn('메모 목록', openMemos, { icon: 'chat' })];
  const home = h('div.home', pageHead('도면', ['건축사에게 넘길 검토용 초안이야. 허가용 설계는 건축사가 해야 해. ', h('button.link', { type: 'button', onclick: lawInfo }, '왜?')], btn('내보내기', openExport, { icon: 'down', kind: 'primary' }), menu(act())), msg, cards, list);
  const desk = h('div.desk', { hidden: true }, h('div.tbar', btn('도면', back, { icon: 'back', kind: 'ghost', title: '도면 목록으로' }), h('div.pickbox', title, icon('chev', 14), pick), h('div.trest', btn('', () => step(-1), { icon: 'left', title: '이전 도면' }), btn('', () => step(1), { icon: 'right', title: '다음 도면' }), menu([...act(), btn('내보내기', openExport, { icon: 'down' })]))),
    stage, h('div.tools', h('div.zooms', btn('', () => zoomBy(1 / 1.4), { title: '작게' }), zoomB, btn('', () => zoomBy(1.4), { icon: 'plus', title: '크게' })), tool('measure', '재기', 'ruler', '두 점 사이 거리 재기'), tool('pin', '메모', 'edit', '도면에 메모 꽂기')));
  root.append(h('div.loading', '도면 그리는 중'), home, desk); home.hidden = true; root.querySelector('.zooms .btn').append(h('span.minus', '−'));

  /* ---------- 첫 화면 ↔ 한 장 보기. 브라우저 뒤로 가기도 목록으로 온다 ---------- */
  const deep = () => { try { return !!history.state?.sheet; } catch { return false; } };
  function show(one) { home.hidden = one; desk.hidden = !one; root.classList.toggle('one', one); if (!one) { setMode('pan'); lastId = null; drawList(); } else window.scrollTo(0, 0); }
  function look(id) { if (desk.hidden) { at = window.scrollY; try { if (!deep()) history.pushState({ sheet: 1 }, ''); } catch { /* 막힌 곳 */ } } show(true); open(id); stage.focus({ preventScroll: true }); }
  let at = 0; function toHome() { const id = cur?.id; show(false); window.scrollTo(0, at); home.querySelector(`[data-id="${CSS.escape(id || '')}"]`)?.focus({ preventScroll: true }); }
  function back() { if (deep()) history.back(); else toHome(); }
  const onpop = () => { if (location.hash === '#drawings' && !deep() && !desk.hidden) toHome(); }; addEventListener('popstate', onpop);

  function lawInfo() { modal({ title: '왜 건축사가 필요해?', body: h('div', h('p', '건축허가나 건축신고 대상 건물의 설계는 건축사가 아니면 할 수 없다고 정해져 있어. 신축은 작아도 여기 들어가. 국토교통부의 표준설계도서나 특수 공법 설계도서를 쓰는 경우 등은 예외.'), h('p', '구조계산, 전기·가스·소방·정화조도 각 자격자 확인이 필요해. 이 도면을 들고 가면 설명 시간과 수정 횟수가 줄어.'), h('p.src', '근거: 건축법 제23조제1항·제4항(국가법령정보센터 원문 확인, 2026.12.30). 조문은 바뀔 수 있으니 신고 전 현행 조문 확인.')) }); }

  /* ---------- 시트 불러오기 ---------- */
  async function reload(first) {
    if (first) await new Promise(r => setTimeout(r, 30)); const my = ++run, r = await loadSheets(store.project, store.derived); if (!alive || my !== run) return;
    sheets = r.sheets; root.querySelector(':scope>.loading')?.remove(); home.querySelector('.pagehead .primary').disabled = !sheets.length; msg.replaceChildren(...[r.missing && note('warn', '전체 도면 묶음을 못 불러왔어. 간이 평면도만 보여줘.'), r.errors.length && note('warn', `${r.errors.map(e => e.name).join(', ')} 도면을 못 그렸어. 나머지는 정상.`)].filter(Boolean));
    if (!sheets.length) { list.replaceChildren(); cards.replaceChildren(); show(false); msg.append(note('info', h('p', '그릴 방이 없어. 평면에서 방부터 놓아.'), btn('평면 그리러 가기', () => ctx.go('plan')))); return; }
    const keep = sheets.find(s => s.id === (desk.hidden ? lastId : cur?.id)); cards.stale = true; if (keep) { show(true); open(keep.id, !first); } else show(false);
  }
  const todo = id => { const n = pinsOf(id).filter(p => !p.done).length; return n ? h('em', { title: `안 풀린 메모 ${n}개` }, `메모 ${n}`) : null; };
  /** 미리보기: 표제란은 빼고 그림 자리만. 그림 파일로 넣어 화면이 가볍다 */
  function thumb(s) { const svg = s.svg.replace(/viewBox="[^"]*"/, 'viewBox="13 10 322 276"').replace('<svg ', '<svg width="672" height="558" '), u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), im = h('img', { alt: '', loading: 'lazy', decoding: 'async', onerror: () => { im.onerror = null; if (!im.src.startsWith('data:')) im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); } }); urls.push(u); im.src = u; return im; }
  function drawList() {
    const gs = new Map(); sheets.forEach(s => { const g = shelfOf(s); (gs.get(g) || gs.set(g, []).get(g)).push(s); }); const was = new Set([...list.querySelectorAll('details[open]')].map(d => d.dataset.g));
    if (cards.stale || !cards.firstChild) { cards.stale = false; urls.splice(0).forEach(u => URL.revokeObjectURL(u)); cards.replaceChildren(...keySheets(sheets).map(s => h('button.card', { type: 'button', onclick: () => look(s.id) }, h('span.pic', thumb(s)), h('b', easyName(s.title)), h('span.memo-n', { dataset: { m: s.id } })))); }
    cards.querySelectorAll('.memo-n').forEach(e => e.replaceChildren(todo(e.dataset.m) || ''));
    list.replaceChildren(h('h2', '모든 도면'), ...[...gs].map(([g, ss]) => h('details.more', { open: was.has(g), dataset: { g } }, h('summary', h('span.g-t', g, h('small', SAY[g])), h('span.g-n', `${ss.length}장`), icon('chev', 16)), h('div.more-b', ss.map(s => h('button', { type: 'button', dataset: { id: s.id }, onclick: () => look(s.id) }, h('span', easyName(s.title)), todo(s.id), h('small', s.no)))))));
    pick.replaceChildren(...[...gs].map(([g, ss]) => h('optgroup', { label: g }, ss.map(s => h('option', { value: s.id, selected: s.id === cur?.id }, `${easyName(s.title)} (${s.no})`)))));
  }
  function open(id, keepView) {
    const s = sheets.find(x => x.id === id); if (!s) return; cur = s; lastId = id; measure = []; hover = null; scaleN = ratio(s); snaps = null;
    let el; try { el = parseSheet(s); } catch (e) { console.error(e); el = h('p', { style: { padding: '40px', color: '#111' } }, '이 도면 파일이 깨졌어. 다른 도면을 골라.'); }
    shadow.replaceChildren(h('style', ':host{display:block}svg{display:block;width:100%;height:100%;user-select:none;-webkit-user-select:none}'), el);
    over.setAttribute('viewBox', `0 0 ${s.w} ${s.h}`); title.replaceChildren(h('b', easyName(s.title)), h('span', `${s.no} ${s.title}${ratio(s) ? `, 축척 ${s.scale.replace(/ /g, '')}` : ''}`));
    pick.value = id; drawPins(); keepView ? apply() : fit(); hint();
  }
  const step = n => { const i = sheets.indexOf(cur) + n; if (i < 0 || i >= sheets.length) toast(n < 0 ? '첫 도면이야' : '마지막 도면이야'); else open(sheets[i].id); };

  /* ---------- 보기 변환: s = 종이 1mm당 화면 px ---------- */
  function apply() {
    if (!cur) return; const W = stage.clientWidth, H = stage.clientHeight, w = cur.w * v.s, hh = cur.h * v.s, m = 60;
    v.x = w <= W ? Math.min(Math.max(v.x, 0), W - w) : Math.min(m, Math.max(W - w - m, v.x)); v.y = hh <= H ? Math.min(Math.max(v.y, 0), H - hh) : Math.min(m, Math.max(H - hh - m, v.y));
    paper.style.width = w + 'px'; paper.style.height = hh + 'px'; paper.style.transform = `translate(${v.x}px,${v.y}px)`;
    zoomB.textContent = Math.round(v.s / MM * 100) + '%'; stage.classList.toggle('zoomed', v.s > fitS * 1.02); drawBar(); drawMeasure();
  }
  let raf = 0; const soon = () => { raf ||= requestAnimationFrame(() => { raf = 0; apply(); }); };
  function fit() { if (!cur) return; const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return; fitS = Math.max(.1, Math.min((W - 24) / cur.w, (H - 92) / cur.h)); v = { s: fitS, x: (W - cur.w * fitS) / 2, y: Math.max(12, (H - 80 - cur.h * fitS) / 2) }; touched = false; apply(); }
  function zoomAt(px, py, k) { const s = Math.min(Math.max(v.s * k, fitS * .7), Math.max(40, fitS * 4)), r = s / v.s; v = { s, x: px - (px - v.x) * r, y: py - (py - v.y) * r }; touched = true; soon(); }
  const zoomBy = k => zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, k);
  function drawBar() { bar.hidden = !scaleN; if (!scaleN) return; const px = v.s / scaleN * 1000, n = [.1, .2, .5, 1, 2, 5, 10, 20, 50].find(m => m * px > 50) || 100; bar.firstChild.style.width = n * px + 'px'; bar.lastChild.textContent = n < 1 ? n * 100 + 'cm' : n + 'm'; }

  /* ---------- 재기 ---------- */
  function setMode(m) { mode = m; measure = []; hover = null; for (const k in tools) tools[k].setAttribute('aria-pressed', String(k === m)); stage.dataset.mode = m; drawMeasure(); hint(); }
  function collect() { // 선 끝점·꼭짓점 모으기(자석)
    const svg = shadow.querySelector('svg'), out = []; if (!svg) return out; const inv = svg.getScreenCTM()?.inverse(); if (!inv) return out;
    for (const e of svg.querySelectorAll('line,polyline,polygon,rect,path')) { if (e.closest('defs,symbol,pattern,marker,clipPath,mask') || out.length > 30000) continue; const n = a => Number(e.getAttribute(a)) || 0; let ps = [];
      if (e.localName === 'line') ps = [[n('x1'), n('y1')], [n('x2'), n('y2')]]; else if (e.localName === 'rect') { const x = n('x'), y = n('y'), w = n('width'), hh = n('height'); ps = [[x, y], [x + w, y], [x + w, y + hh], [x, y + hh]]; }
      else if (e.localName === 'path') { for (const m of (e.getAttribute('d') || '').matchAll(/[ML]\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g)) ps.push([+m[1], +m[2]]); } else { const a = (e.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number); for (let i = 0; i + 1 < a.length; i += 2) ps.push([a[i], a[i + 1]]); }
      const c = inv.multiply(e.getScreenCTM()); ps.forEach(([x, y]) => out.push([c.a * x + c.c * y + c.e, c.b * x + c.d * y + c.f])); }
    return out;
  }
  function locate(e, ortho) {
    const r = stage.getBoundingClientRect(); let p = [(e.clientX - r.left - v.x) / v.s, (e.clientY - r.top - v.y) / v.s], best = null, bd = (e.pointerType === 'touch' ? 18 : 10) / v.s; snaps ||= collect();
    for (const q of snaps) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; best = q; } }
    if (best) p = best; const a = measure.length === 1 && measure[0]; if (ortho && a) p = Math.abs(p[0] - a.p[0]) > Math.abs(p[1] - a.p[1]) ? [p[0], a.p[1]] : [a.p[0], p[1]];
    return { p, snap: !!best };
  }
  const el = (t, a) => { const n = document.createElementNS(over.namespaceURI, t); for (const k in a) n.setAttribute(k, a[k]); return n; };
  function drawMeasure() {
    over.replaceChildren(); if (mode !== 'measure') return; const pts = [...measure, ...(measure.length < 2 && hover ? [hover] : [])], px = 1 / v.s;
    pts.forEach(q => { over.append(q.snap ? el('rect', { x: q.p[0] - 5 * px, y: q.p[1] - 5 * px, width: 10 * px, height: 10 * px }) : el('circle', { cx: q.p[0], cy: q.p[1], r: 4 * px })); });
    if (pts.length === 2) over.append(el('line', { x1: pts[0].p[0], y1: pts[0].p[1], x2: pts[1].p[0], y2: pts[1].p[1] })); hint();
  }
  function hint() {
    const kids = []; if (mode === 'pin') kids.push(h('span', '메모 남길 자리를 눌러'));
    if (mode === 'measure') { const p = [...measure, ...(measure.length === 1 && hover ? [hover] : [])];
      if (p.length === 2) { const dx = Math.abs(p[0].p[0] - p[1].p[0]), dy = Math.abs(p[0].p[1] - p[1].p[1]), d = Math.hypot(dx, dy); kids.push(h('b', scaleN ? len(d * scaleN) : `종이 위 ${fmt.n(d, 1)}mm`), scaleN && dx > .05 && dy > .05 && h('span', `가로 ${len(dx * scaleN)}, 세로 ${len(dy * scaleN)}`)); } else kids.push(h('span', p.length ? '끝점을 눌러' : '시작점을 눌러. 모서리에 자석처럼 붙어'));
      const opts = [...new Set([scaleN, ratio(cur), 5, 10, 20, 30, 50, 60, 100, 150, 200, 300])].filter(Boolean).sort((a, b) => a - b);
      if (tip._n !== scaleN || tip._id !== cur?.id || !tip._sel) { tip._n = scaleN; tip._id = cur?.id; tip._sel = h('select', { 'aria-label': '재기 축척', onchange: e => { scaleN = Number(e.target.value); apply(); } }, h('option', { value: 0, selected: !scaleN }, '축척 없음'), opts.map(n => h('option', { value: n, selected: n === scaleN }, '1:' + n))); }
      kids.push(tip._sel); } else tip._sel = null;
    tip.hidden = !kids.length; const next = kids.filter(Boolean); if (tip._sel && tip.contains(tip._sel)) { [...tip.childNodes].forEach(n => n !== tip._sel && n.remove()); tip.prepend(...next.filter(n => n !== tip._sel)); } else tip.replaceChildren(...next); // 선택상자는 그대로 두어 열린 목록이 안 닫히게
  }

  /* ---------- 메모 ---------- */
  function drawPins() {
    if (!cur) return; pinBox.replaceChildren(...pinsOf(cur.id).map(p => h('button.pin' + (p.done ? '.done' : ''), { type: 'button', style: { left: p.x / cur.w * 100 + '%', top: p.y / cur.h * 100 + '%' }, title: p.text, 'aria-label': `메모 ${p.n}: ${p.text}`, onclick: () => editPin(p) }, p.n)));
  }
  async function editPin(p) {
    const ta = h('textarea', { id: 'pinText', value: p.text || '', maxLength: 1000, placeholder: '예: 이 벽을 30cm 옮겨도 구조에 문제없나?' });
    const wait = modal({ title: p.id ? `메모 ${p.n}` : '건축사에게 물어볼 것', body: h('div.field', h('label', { htmlFor: 'pinText' }, '내용'), ta), actions: [p.id && { label: '삭제', value: 'del', kind: 'danger' }, p.id && { label: p.done ? '다시 열기' : '해결됨', value: 'done' }, { label: '저장', value: 'save', kind: 'primary' }].filter(Boolean) }); ta.focus();
    const a = await wait; if (!a || !alive) return; const text = ta.value.trim(); if (a === 'save' && !text) return toast('내용이 비었어');
    store.setExt('drawings', o => { if (!p.id) o.pins.push({ id: 'p' + Date.now().toString(36), sheet: p.sheet, x: p.x, y: p.y, text, done: false, at: fmt.iso(new Date()) }); else if (a === 'del') o.pins = o.pins.filter(q => q.id !== p.id); else { const q = o.pins.find(q => q.id === p.id); if (q) { if (text) q.text = text; if (a === 'done') q.done = !q.done; } } }, PIN0);
  }
  const memoText = () => sheets.flatMap(s => pinsOf(s.id).map(p => `${s.no} ${s.title} 메모 ${p.n}${p.done ? ' (해결)' : ''}: ${p.text}`)).join('\n');
  async function openMemos() {
    const rows = sheets.flatMap(s => pinsOf(s.id).map(p => ({ s, p }))), lost = pins().filter(p => !sheets.some(s => s.id === p.sheet));
    const row = (p, no, act) => h('button.memo' + (p.done ? '.done' : ''), { type: 'button', onclick: act }, h('b', no), h('span', p.text), h('small', p.done ? '해결' : p.at));
    let dlg; const body = h('div', rows.length || lost.length ? null : h('p', '아직 없어. 도면을 열어 "메모"를 누르고 도면에서 궁금한 자리를 눌러. PDF에 번호와 함께 실려.'), rows.map(({ s, p }) => row(p, `${s.no} ${p.n}번`, () => { dlg('go'); setMode('pan'); if (desk.hidden || cur.id !== s.id) look(s.id); v.s = Math.max(v.s, fitS * 2); v.x = stage.clientWidth / 2 - p.x * v.s; v.y = stage.clientHeight / 2 - p.y * v.s; touched = true; apply(); })),
      lost.length ? h('div', h('h3', '도면이 사라진 메모'), lost.map(p => row(p, '-', () => { dlg('go'); editPin({ ...p, n: '' }); }))) : null);
    dlg = () => body.closest('dialog')?.dispatchEvent(new Event('cancel', { cancelable: true }));
    if (await modal({ title: '검토 메모', body, actions: rows.length ? [{ label: '전체 복사', value: 'copy' }, { label: '닫기', value: null }] : undefined }) === 'copy') copy(memoText());
  }

  /* ---------- 내보내기 ---------- */
  function openExport() {
    if (!sheets.length) return toast('내보낼 도면이 없어'); const one = !desk.hidden && cur, base = safeName(store.project.meta.name);
    let range = 'all', dpi = 200, memo = pins().length > 0, dxFloor = '';
    const out = h('div.prog', { role: 'status' }), go = btn('PDF 만들기', makePDF, { icon: 'down', kind: 'primary' }), opt = h('div.opts'), dx = h('div.dx');
    const drawOpt = () => { const n = { all: sheets, ...(one ? { grp: sheets.filter(s => groupOf(s) === groupOf(one)), one: [one] } : {}) }; opt.replaceChildren(...[one && segmented([['all', `전체 ${n.all.length}장`], ['grp', `${groupOf(one)} ${n.grp.length}장`], ['one', '이 도면']], range, x => { range = x; drawOpt(); }, '범위'), segmented([[200, '보통(200dpi)'], [250, '선명(250dpi)']], dpi, x => { dpi = x; drawOpt(); }, '선명도'), field('메모 번호와 목록 넣기', { type: 'checkbox', value: memo, onchange: x => { memo = x; } })].filter(Boolean)); return n[range]; };
    async function makePDF() {
      if (busy) return; const ss = drawOpt(), ctl = busy = new AbortController(), t0 = performance.now(), meter = h('progress', { max: 1, value: 0 }), lab = h('span'); go.disabled = true;
      out.replaceChildren(meter, lab, btn('취소', () => ctl.abort()));
      try { const r = await exportPDF(ss, { dpi, title: store.project.meta.name + ' 설계도면', pins: memo ? s => pinsOf(s.id) : null, signal: ctl.signal, onProgress: (i, n, name) => { meter.value = i / n; const left = i > 1 ? Math.ceil((performance.now() - t0) / i * (n - i) / 1000) : 0; lab.textContent = `${i}/${n} ${name}${left > 1 ? `, ${left}초쯤 남음` : ''}`; } });
        const name = `${base}_${range === 'one' ? one.no : range === 'grp' ? groupOf(one) : '설계도면'}_A3.pdf`, save = () => saveFile(name, r.blob, 'application/pdf');
        out.replaceChildren(h('span', `${fmt.n(r.blob.size / 1048576, 1)}MB 완성.${r.failed.length ? ` 빠진 도면: ${r.failed.join(', ')}` : ''}`), btn('PDF 저장', save, { icon: 'down' })); await save();
      } catch (e) { if (e.name !== 'AbortError') console.error(e); out.replaceChildren(h('span', e.name === 'AbortError' ? '취소했어. 저장된 파일 없음.' : `실패: ${e.message}`)); } finally { busy = null; go.disabled = false; }
    }
    function drawDX() {
      const fl = store.derived.floors.filter(f => f.rooms.length); dxFloor ||= fl[0]?.id; if (!fl.length) return dx.replaceChildren(h('p', '방이 없어 CAD 도면을 못 만들어.'));
      const r = planDXF(store.project, store.derived, dxFloor === '*' ? null : dxFloor), res = checkDXF(r.text, r.expect), bad = res.filter(c => !c.ok).length, view = h('div.mini'); view.attachShadow({ mode: 'open' }).append(h('style', 'svg{display:block;width:100%}'), parseSheet({ no: 'DXF', w: 420, h: 297, svg: primsSVG(r.prims, { pad: 8 }) }));
      const fn = dxFloor === '*' ? '전체층' : fl.find(f => f.id === dxFloor).name;
      dx.replaceChildren(fl.length > 1 ? segmented([...fl.map(f => [f.id, f.name]), ['*', '모든 층 나란히']], dxFloor, x => { dxFloor = x; drawDX(); }, '층') : h('span'), h('div.dxgrid', view, h('div', h('b', bad ? `문법 검사 ${bad}건 문제` : '문법 검사 통과'), h('ul.checks', res.map(c => h('li' + (c.ok ? '' : '.bad'), icon(c.ok ? 'check' : 'x', 16), h('span', c.title, h('small', c.value))))))),
        btn(`${fn} DXF 저장`, () => saveFile(`${base}_${safeName(fn)}_평면.dxf`, r.text, 'application/dxf'), { icon: 'down', disabled: bad > 0 }));
    }
    const ifc = h('div.made', h('p', '만드는 중')), book = h('div.made');
    async function drawIFC() {
      try {
        const r = await makeIFC(store.project, store.derived), s = r.stats, n = (k, v) => `${k} ${fmt.n(v)}`;
        ifc.replaceChildren(h('p', `들어간 것: ${[n('층', s.storeys), n('벽', s.walls), n('문', s.doors), n('창', s.windows), n('방', s.spaces)].join(', ')}, 그리고 기초·바닥·지붕.`), r.skipped.length ? note('warn', `벽 위에 없어서 빠진 창·문: ${r.skipped.join(', ')}`) : '',
          btn('IFC 저장', () => saveFile(`${base}_모델.ifc`, r.text, 'application/x-step'), { icon: 'down' }));
      } catch (e) { console.error(e); ifc.replaceChildren(note('warn', '3D 모델 파일을 못 만들었어. PDF와 DXF는 그대로 쓸 수 있어.')); }
    }
    const bookB = btn('엑셀 저장', async () => {
      bookB.disabled = true;
      try { const r = await makeBook(store.project, store.derived); await saveFile(`${base}_공사비내역.xlsx`, r.blob, r.blob.type); book.replaceChildren(h('p', `합계 ${fmt.won(r.totals.total)}. 예산 화면 총액과 같은 값.`)); }
      catch (e) { console.error(e); book.replaceChildren(note('warn', `엑셀 파일을 못 만들었어. ${e.message}`)); } finally { bookB.disabled = false; }
    }, { icon: 'down' });
    drawOpt(); const fold = (name, say, first, ...kids) => { const d = more(name, h('p', say), kids); d.addEventListener('toggle', () => { if (d.open && !d.made) { d.made = true; first?.(); } }); return d; };
    modal({ title: '내보내기', wide: true, body: h('div.export', h('section', h('h3', `PDF${one ? '' : ` ${sheets.length}장`}`), h('p', '누구에게나 보낼 때, 인쇄할 때. A3 실제 크기라 배율 100%로 뽑아.'), opt, h('div.row', go), out),
      fold('캐드 평면(DXF)', '건축사가 CAD에서 평면을 바로 이어 그릴 때.', drawDX, dx, h('p.src', '1단위=1mm(CAD가 단위를 물으면 mm), 레이어는 벽 WALL, 창·문 OPENING, 글자 TEXT, 치수 DIM, 중심선 CENTER. 계단 디딤판과 가구는 빠져 있어. 검사는 파일을 다시 읽어 R12 문법과 집 모델을 대조한 것이라, 네 CAD에서 열리는지는 한 번 열어 봐.')),
      fold('3D 모델(IFC)', '건축사가 BIM(3D로 설계하는 프로그램)에서 집 모양을 열어 볼 때. 벽·문·창·방이 이름과 치수를 가진 채로 들어가. 길이는 mm.', drawIFC, ifc, h('p.src', '형태 검토용이고 허가 도서가 아니야. 계단 디딤판, 뼈대, 엘리베이터 기계와 피트, 가구, 전기·설비는 빠져 있어. 파일 형식(IFC4) 검사는 했지만 프로그램마다 읽는 방식이 달라. 받을 사람에게 열리는지 물어봐.')),
      fold('공사비 내역서(엑셀)', '업체와 단가를 맞출 때. 요약, 공종별 내역, 자재 주문표 세 장. 노란 칸의 단가를 고치면 합계가 따라 바뀌어.', null, h('div.row', bookB), book),
      fold('그림 파일(SVG)', one ? '인테리어·디자인 쪽에서 그림을 손볼 때. 확대해도 안 깨져.' : '도면을 하나 연 다음 내보내기를 누르면 그 도면을 SVG로 저장할 수 있어.', null, one && h('div.row', btn(`${easyName(one.title)} SVG 저장`, () => { try { saveFile(`${base}_${safeName(one.no + '_' + one.title)}.svg`, sheetSVG(one), 'image/svg+xml'); } catch (e) { toast(e.message, 'bad'); } }, { icon: 'down' })))) }).then(() => busy?.abort());
  }

  /* ---------- 손가락·마우스·자판 ---------- */
  const ps = new Map(); let moved = 0, multi = false; const grab = e => { try { stage.setPointerCapture(e.pointerId); } catch { /* 이미 끝난 포인터 */ } };
  stage.addEventListener('pointerdown', e => { if (e.button > 0 && e.button !== 1 || e.target.closest('.tip')) return; ps.set(e.pointerId, [e.clientX, e.clientY]); if (!e.target.closest('.pin')) grab(e); // 메모 핀은 그냥 누르면 열리고, 끌면 도면이 움직인다
    if (ps.size === 1) { moved = 0; multi = false; } else multi = true; stage.classList.add('drag'); });
  stage.addEventListener('pointermove', e => {
    if (!ps.has(e.pointerId)) { if (mode === 'measure' && cur && measure.length < 2 && !e.target.closest?.('.tip')) { hover = locate(e, e.shiftKey); drawMeasure(); } return; }
    const a = ps.get(e.pointerId), dx = e.clientX - a[0], dy = e.clientY - a[1], r = stage.getBoundingClientRect();
    if (ps.size === 1) { moved += Math.hypot(dx, dy); if (moved > 6) { if (!stage.hasPointerCapture(e.pointerId)) grab(e); v.x += dx; v.y += dy; touched = true; soon(); } }
    else if (ps.size === 2) { const o = [...ps].find(([id]) => id !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); v.x += dx / 2; v.y += dy / 2; if (d0 > 5) zoomAt((e.clientX + o[0]) / 2 - r.left, (e.clientY + o[1]) / 2 - r.top, d1 / d0); }
    ps.set(e.pointerId, [e.clientX, e.clientY]);
  });
  const up = e => { if (!ps.delete(e.pointerId)) return; if (!ps.size) stage.classList.remove('drag'); if (e.type !== 'pointerup' || multi || moved > 6 || !cur || e.target.closest('.pin')) return;
    const q = locate(e, e.shiftKey), r = stage.getBoundingClientRect(), raw = [(e.clientX - r.left - v.x) / v.s, (e.clientY - r.top - v.y) / v.s]; if (raw[0] < 0 || raw[1] < 0 || raw[0] > cur.w || raw[1] > cur.h) return;
    if (mode === 'measure') { if (measure.length === 2) measure = []; measure.push(q); hover = null; drawMeasure(); } else if (mode === 'pin') { setMode('pan'); editPin({ sheet: cur.id, x: +raw[0].toFixed(1), y: +raw[1].toFixed(1) }); } };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); const r = stage.getBoundingClientRect(), d = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY; zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-Math.max(-200, Math.min(200, d)) * (e.ctrlKey ? .01 : .002))); }, { passive: false });
  stage.addEventListener('dblclick', e => { if (mode === 'pan' && !e.target.closest('.pin')) { const r = stage.getBoundingClientRect(); v.s > fitS * 1.5 ? fit() : zoomAt(e.clientX - r.left, e.clientY - r.top, 2.5); } });
  stage.addEventListener('keydown', e => { if (e.target !== stage || e.ctrlKey || e.metaKey) return; const k = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (k) { v.x += k[0]; v.y += k[1]; touched = true; apply(); } else if (e.key === '+' || e.key === '=') zoomBy(1.4); else if (e.key === '-') zoomBy(1 / 1.4); else if (e.key === '0') fit(); else if (e.key === 'PageDown') step(1); else if (e.key === 'PageUp') step(-1); else if (e.key === 'Escape') mode === 'pan' ? back() : setMode('pan'); else return; e.preventDefault(); });

  const ro = new ResizeObserver(() => { if (cur) touched ? apply() : fit(); }); ro.observe(stage);
  const off = store.subscribe((_, why) => { if (why === 'ext:drawings') { drawPins(); drawList(); pick.value = cur?.id || ''; return; } if (String(why).startsWith('ext:')) return; clearTimeout(timer); timer = setTimeout(() => reload(), 250); });
  setMode('pan'); reload(true);
  return () => { alive = false; removeEventListener('popstate', onpop); urls.forEach(u => URL.revokeObjectURL(u)); off(); ro.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf); busy?.abort(); };
}
