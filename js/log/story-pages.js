// 이야기책 한 쪽 → SVG, 표지 그림, PDF. 책은 종이라서 화면이 어두워도 흰 바탕이다.
// 한글 PDF는 도면과 같은 길(drawings/export.js): 쪽을 SVG로 그리고 글자는 잰 자리에 캔버스로 찍는다.
import { esc } from '../core/ui.js';
import * as photos from '../core/photos.js';
import { PAGE } from './story.js';
const FONT = '"IBM Plex Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif', COLOR = { ink: '#1b2420', mute: '#5f6d66', accent: '#0d7355', bad: '#b3261e' };
const r2 = v => Math.round(v * 100) / 100;

/** src(id) → 그림 주소 | {svg} | null. 주소는 blob:·data: 만 온다 */
export function pageSVG(page, src) {
  const one = i => {
    if (i.t === 'text') return `<text x="${r2(i.x)}" y="${r2(i.y)}" font-size="${i.s}"${i.b ? ' font-weight="700"' : ''}${i.a ? ` text-anchor="${i.a}"` : ''} fill="${COLOR[i.c || 'ink']}">${esc(i.v)}</text>`;
    if (i.t === 'line') return `<path d="M${i.x} ${r2(i.y)}h${i.w}" stroke="${COLOR.accent}" stroke-width=".6"/>`;
    const s = src(i.id), box = `x="${r2(i.x)}" y="${r2(i.y)}" width="${r2(i.w)}" height="${r2(i.h)}"`;
    if (s?.svg) return `<rect ${box} fill="#eff3f0"/>` + s.svg(i);
    return `<rect ${box} fill="#e3e8e5"/>` + (s ? `<image href="${esc(s)}" ${box} preserveAspectRatio="xMidYMid ${i.fill ? 'slice' : 'meet'}"/>` : '');
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.w} ${PAGE.h}" font-family='${FONT}'><rect width="${PAGE.w}" height="${PAGE.h}" fill="#fff"/>${page.items.map(one).join('')}</svg>`;
}

/** 3D를 못 그릴 때 표지에 넣을 1층 평면. box 안에 가운데로 */
export function planArt(d) {
  const f = d.floors.find(x => x.rooms.length); if (!f) return null;
  return i => { const pad = 26, k = Math.min((i.w - pad * 2) / f.bbox.w, (i.h - pad * 2) / f.bbox.h), X = v => r2(i.x + i.w / 2 + (v - f.bbox.x - f.bbox.w / 2) * k), Y = v => r2(i.y + i.h / 2 + (v - f.bbox.y - f.bbox.h / 2) * k);
    return f.rooms.map(r => `<rect x="${X(r.x)}" y="${Y(r.y)}" width="${r2(r.w * k)}" height="${r2(r.h * k)}" fill="#fff"/>`).join('')
      + f.walls.map(w => `<path d="M${X(w.x1)} ${Y(w.y1)}L${X(w.x2)} ${Y(w.y2)}" stroke="${COLOR.ink}" stroke-width="${r2(Math.max(.5, w.thick * k))}" stroke-linecap="square"/>`).join('')
      + f.walls.flatMap(w => w.openings.map(o => { const h = w.dir === 'h', a = (h ? o.x : o.y) - o.w / 2, b = a + o.w; return `<path d="M${h ? X(a) : X(w.at)} ${h ? Y(w.at) : Y(a)}L${h ? X(b) : X(w.at)} ${h ? Y(w.at) : Y(b)}" stroke="${o.kind === 'window' ? '#9cc7b6' : '#fff'}" stroke-width="${r2(Math.max(.6, w.thick * k * 1.05))}"/>`; })).join('')
      + f.rooms.map(r => { const s = Math.min(3.6, r.w * k / (r.name.length + 1)); return s < 1.6 ? '' : `<text x="${X(r.x + r.w / 2)}" y="${r2(+Y(r.y + r.h / 2) + s * .35)}" font-size="${r2(s)}" text-anchor="middle" fill="${COLOR.mute}">${esc(r.name)}</text>`; }).join(''); };
}
const webgl = () => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } };
/** 표지 그림: 3D가 되면 그림 주소, 안 되면 평면, 평면도 없으면 null */
export async function coverArt(project, d) {
  if (!d.floors.some(f => f.rooms.length)) return null;
  if (webgl()) try { const { renderThumb } = await import('../model3d/thumb.js'); return renderThumb(project, d, { w: 1050, h: 860, ratio: 1.4 }).toDataURL('image/jpeg', .88); } catch (e) { console.warn('표지 3D 대신 평면', e); }
  const svg = planArt(d); return svg && { svg };
}

/** 실제 글꼴로 글자 폭 재기. 글꼴을 다 받은 뒤에 불러야 맞는다 */
export async function measurer(text) {
  try { const all = [...new Set(text)].join('') || '가'; await Promise.race([Promise.all([400, 700].map(w => document.fonts.load(`${w} 40px "IBM Plex Sans KR"`, all))), new Promise(r => setTimeout(r, 2500))]); } catch { /* 기기 글꼴로 */ }
  const g = document.createElement('canvas').getContext('2d'), memo = new Map();
  return (s, size, weight = 400) => { const k = weight + s; if (!memo.has(k)) { g.font = `${weight} 100px ${FONT}`; memo.set(k, g.measureText(s).width / 100); } return memo.get(k) * size * 1.01; };
}
const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
/** 쪽들 → PDF. 사진은 긴 변 1200px로 줄여 넣는다. → {blob, failed, missing} */
export async function storyPDF(pages, cover, { title, onProgress, signal }) {
  const ids = [...new Set(pages.flatMap(p => p.items.filter(i => i.t === 'img' && i.id !== '3d').map(i => i.id)))], pic = new Map([['3d', cover]]); let missing = 0;
  for (const [i, id] of ids.entries()) { onProgress?.(`사진 ${i + 1}/${ids.length}`); if (signal?.aborted) throw new DOMException('취소', 'AbortError');
    try { const r = await photos.get(id); if (!r) { missing++; continue; } pic.set(id, await dataUrl((await photos.shrink(r.blob, 1200, .8)).blob)); } catch (e) { console.warn('이야기책 사진', e); missing++; } }
  const { exportPDF } = await import('../drawings/export.js'), sheets = pages.map(p => ({ no: String(p.no), title: p.title, w: PAGE.w, h: PAGE.h, get svg() { return pageSVG(p, id => pic.get(id)); } }));
  return { ...await exportPDF(sheets, { dpi: 200, quality: .88, title, signal, onProgress: (n, all) => onProgress?.(n < all ? `${n + 1}/${all}쪽` : '파일 묶는 중') }), missing };
}
