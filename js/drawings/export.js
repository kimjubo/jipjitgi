// 도면 내보내기: SVG 한 장, PDF 묶음(A3). DXF는 dxf.js, IFC·엑셀은 js/export/. 외부 통신 없음.
// 한글: SVG를 그림으로 바꾸면 웹폰트가 빠진다. 그래서 선·면은 그림으로, 글자는 화면에서 잰 자리에 캔버스로 직접 찍는다.
import { h } from '../core/ui.js';
export { planDXF, checkDXF, primsSVG } from './dxf.js';
/** 3D 모델(IFC4) → {text, stats, skipped}. 창을 열 때만 읽는다 */
export const makeIFC = async (project, d) => (await import('../export/ifc.js')).buildIFC(project, d);
/** 공사비 내역서(엑셀) → {blob, totals} */
export const makeBook = async (project, d) => (await import('../export/book.js')).buildBook(project, d);

const NS = 'http://www.w3.org/2000/svg', FONT = '"IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
/** 시트의 svg 문자열 → 안전한 <svg> 엘리먼트(스크립트·이벤트·외부 참조 제거). 깨진 SVG면 오류를 던진다 */
export function parseSheet(sheet) {
  const doc = new DOMParser().parseFromString(sheet.svg, 'image/svg+xml'), bad = doc.querySelector('parsererror');
  if (bad || doc.documentElement.localName !== 'svg') throw new Error(`${sheet.no} 도면 문법 오류`);
  const el = document.importNode(doc.documentElement, true);
  el.querySelectorAll('script,foreignObject,iframe,a').forEach(n => n.localName === 'a' ? n.replaceWith(...n.childNodes) : n.remove());
  for (const n of [el, ...el.querySelectorAll('*')]) for (const a of [...n.attributes])
    if (/^on/i.test(a.name) || (/href$/i.test(a.name) && !/^(#|data:image\/(png|jpe?g|webp);)/i.test(a.value.trim()))) n.removeAttribute(a.name);
  if (!el.getAttribute('viewBox')) el.setAttribute('viewBox', `0 0 ${sheet.w} ${sheet.h}`);
  el.removeAttribute('width'); el.removeAttribute('height'); return el;
}
const serialize = el => new XMLSerializer().serializeToString(el);
export const safeName = s => String(s).replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || '도면';

/** 실제 크기(mm)가 들어간 단독 SVG 파일 내용 */
export function sheetSVG(sheet) {
  const el = parseSheet(sheet); el.setAttribute('width', sheet.w + 'mm'); el.setAttribute('height', sheet.h + 'mm');
  if (!el.getAttribute('font-family')) el.setAttribute('font-family', FONT);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + serialize(el);
}

/* ---------- SVG → 캔버스 ---------- */
const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('도면을 그림으로 못 바꿨어')); i.src = src; });
async function svgImage(el) {
  const s = serialize(el), url = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml;charset=utf-8' }));
  try { return await loadImage(url); } catch { return await loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s)); } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}
/** 공백을 화면에 보이는 그대로 정리해 글자 번호와 문자열 번호를 맞춘다 */
function tidy(t) {
  const nodes = [], w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); while (w.nextNode()) nodes.push(w.currentNode);
  let gap = true; nodes.forEach(n => { let s = ''; for (const c of n.data) { const sp = /\s/.test(c); if (!(sp && gap)) s += sp ? ' ' : c; gap = sp; } n.data = s; });
  for (let i = nodes.length - 1; i >= 0; i--) { if (nodes[i].data.endsWith(' ')) { nodes[i].data = nodes[i].data.slice(0, -1); break; } if (nodes[i].data) break; }
  return nodes.filter(n => n.data);
}
/** 한 장을 흰 바탕 캔버스로. pins=[{n,x,y}] 를 주면 메모 번호도 찍는다 */
export async function rasterSheet(sheet, { dpi = 200, pins = [] } = {}) {
  const W = Math.round(sheet.w / 25.4 * dpi), H = Math.round(sheet.h / 25.4 * dpi), k = W / sheet.w;
  const live = parseSheet(sheet); live.setAttribute('width', W); live.setAttribute('height', H); if (!live.getAttribute('font-family')) live.style.fontFamily = FONT;
  // shadow root 안에 넣어 도면끼리 id(#hatch 등)가 섞이지 않게 한다
  const host = h('div', { 'aria-hidden': 'true', style: { position: 'fixed', left: '0', top: '0', width: '0', height: '0', overflow: 'hidden', visibility: 'hidden' } });
  host.attachShadow({ mode: 'open' }).append(live); document.body.append(host);
  try {
    const texts = [...live.querySelectorAll('text')].filter(t => !t.closest('defs,symbol,pattern,marker,clipPath,mask') && !t.querySelector('textPath')).map(t => ({ t, nodes: tidy(t) }));
    const all = [...new Set(texts.flatMap(x => x.nodes.map(n => n.data)).join(''))].join('');
    try { await Promise.all([400, 700].map(w => document.fonts.load(`${w} 40px "IBM Plex Sans KR"`, all || '가'))); await document.fonts.ready; } catch { /* 시스템 글꼴로 */ }
    const root = live.getScreenCTM().inverse(), draw = [], F = 32;
    for (const { t, nodes } of texts) {
      if (t.getNumberOfChars() !== nodes.reduce((s, n) => s + n.data.length, 0)) continue; // 자리를 못 재면 그림 쪽 글자로 남긴다
      const m = root.multiply(t.getScreenCTM()); let i = 0;
      for (const n of nodes) { const cs = getComputedStyle(n.parentElement), size = parseFloat(cs.fontSize) || 2.5, st = { cs, font: `${cs.fontStyle} ${cs.fontWeight} ${F}px ${cs.fontFamily}`, size, fill: cs.fill, stroke: cs.stroke, sw: parseFloat(cs.strokeWidth) || 0, op: Number(cs.opacity) * Number(cs.fillOpacity) };
        for (const c of n.data) { if (c !== ' ') { const p = t.getStartPositionOfChar(i); draw.push({ c, x: p.x, y: p.y, rot: t.getRotationOfChar(i), m, st }); } i += c.length; } }
      t.setAttribute('data-drawn', '');
    }
    const plain = live.cloneNode(true); plain.querySelectorAll('[data-drawn]').forEach(t => t.remove());
    const img = await svgImage(plain), cv = h('canvas', { width: W, height: H }), g = cv.getContext('2d', { alpha: false });
    if (!g) throw new Error('그림판 메모리가 모자라. 해상도를 낮춰.');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
    for (const { c, x, y, rot, m, st } of draw) {
      g.setTransform(k * m.a, k * m.b, k * m.c, k * m.d, k * m.e, k * m.f); g.translate(x, y); g.rotate(rot * Math.PI / 180); g.scale(st.size / F, st.size / F);
      g.font = st.font; g.globalAlpha = st.op; if (st.stroke !== 'none' && st.sw) { g.strokeStyle = st.stroke; g.lineWidth = st.sw * F / st.size; g.lineJoin = 'round'; g.strokeText(c, 0, 0); }
      if (st.fill !== 'none') { g.fillStyle = st.fill; g.fillText(c, 0, 0); }
    }
    g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of pins) { g.beginPath(); g.arc(p.x, p.y, 3, 0, 7); g.fillStyle = '#0d7355'; g.fill(); g.save(); g.translate(p.x, p.y); g.scale(.1, .1); g.fillStyle = '#fff'; g.font = `700 32px ${FONT}`; g.fillText(p.n, 0, 2); g.restore(); }
    return cv;
  } finally { host.remove(); }
}

/* ---------- PDF ---------- */
let pdfLib;
const loadPDF = () => pdfLib ||= new Promise((ok, no) => {
  if (window.jspdf?.jsPDF) return ok(window.jspdf.jsPDF);
  document.head.append(h('script', { src: new URL('../../vendor/jspdf.umd.min.js', import.meta.url).href, onload: () => window.jspdf?.jsPDF ? ok(window.jspdf.jsPDF) : no(new Error('PDF 도구를 못 읽었어')), onerror: () => { pdfLib = null; no(new Error('PDF 도구를 못 읽었어')); } }));
});
const toJPEG = (cv, q) => new Promise((ok, no) => cv.toBlob(b => b ? b.arrayBuffer().then(a => ok(new Uint8Array(a)), no) : no(new Error('그림판 메모리가 모자라. 해상도를 낮춰.')), 'image/jpeg', q));
const stop = signal => { if (signal?.aborted) throw new DOMException('취소', 'AbortError'); };

/** 메모 목록을 A3 쪽으로 */
function memoSheets(rows) {
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), pages = []; let body = [], y = 40;
  const flush = () => { pages.push(body); body = []; y = 40; };
  for (const r of rows) {
    const lines = String(r.text).split('\n').flatMap(l => { const c = [...l]; return c.length ? Array.from({ length: Math.ceil(c.length / 72) }, (_, i) => c.slice(i * 72, i * 72 + 72).join('')) : ['']; });
    lines.forEach((l, i) => { if (y > 278) flush(); if (!i) body.push(`<text x="20" y="${y}" font-size="4" font-weight="700">${esc(r.no)} 메모 ${r.n}${r.done ? ' (해결)' : ''}</text>`); body.push(`<text x="75" y="${y}" font-size="4">${esc(l)}</text>`); y += 6.4; }); y += 3;
  }
  if (body.length) flush();
  return pages.map((b, i) => ({ id: 'memo' + i, no: '메모', title: '검토 메모', w: 420, h: 297, svg: `<svg xmlns="${NS}" viewBox="0 0 420 297" font-family='${FONT}'><text x="20" y="25" font-size="7" font-weight="700">건축사 검토 메모</text><path d="M20 30H400" stroke="#000" stroke-width=".35"/>${b.join('')}</svg>` }));
}

/** exportPDF(sheets, {dpi, title, pins:시트→[{n,x,y,text,done}], onProgress(done,total,이름), signal}) → {blob, failed:[도면번호]} */
export async function exportPDF(sheets, { dpi = 200, quality = .92, title = '설계도면', pins, onProgress, signal } = {}) {
  const JsPDF = await loadPDF(); stop(signal);
  const rows = pins ? sheets.flatMap(s => pins(s).map(p => ({ ...p, no: s.no }))) : [], list = [...sheets, ...memoSheets(rows)], failed = []; let doc = null;
  for (let i = 0; i < list.length; i++) {
    const s = list[i]; onProgress?.(i, list.length, `${s.no} ${s.title}`); await new Promise(r => setTimeout(r)); stop(signal);
    let jpg; try { const cv = await rasterSheet(s, { dpi, pins: i < sheets.length && pins ? pins(s) : [] }); jpg = await toJPEG(cv, quality); cv.width = cv.height = 0; }
    catch (e) { console.warn(s.no, e); failed.push(s.no); continue; }
    stop(signal);
    const o = s.w >= s.h ? 'landscape' : 'portrait', fmt = [s.w, s.h];
    if (doc) doc.addPage(fmt, o); else { doc = new JsPDF({ unit: 'mm', format: fmt, orientation: o, compress: false }); doc.setProperties({ title, creator: '집짓기 설계실' }); doc.setDisplayMode('fullpage'); }
    doc.addImage(jpg, 'JPEG', 0, 0, s.w, s.h, undefined, 'NONE');
    doc.outline?.add(null, `${s.no} ${s.title}`, { pageNumber: doc.getNumberOfPages() });
  }
  if (!doc) throw new Error('PDF로 만들 도면이 없어');
  onProgress?.(list.length, list.length, '파일 묶는 중'); await new Promise(r => setTimeout(r)); stop(signal);
  return { blob: doc.output('blob'), failed };
}
