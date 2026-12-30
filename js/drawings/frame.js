// 도면 공용 부품. 좌표는 전부 종이 mm(A3 가로 420×297), 모든 함수는 SVG 문자열을 돌려준다. DOM 없음(node에서도 동작).
// 규칙: 색은 검정이 기본. text()의 y는 글자 밑줄(baseline). mid:true 를 주면 y가 글자 세로 중심.
// ** 도면끼리 번호가 맞아야 하는 것은 이 파일 맨 아래 공용 함수를 쓴다: openingTags(d) 창호 번호, sectionCuts(d) 단면 위치 A·B, axes(d) 축열 X1/Y1 **
// 그 밖에 viewTitle(도면 아래 제목), table(표), wrap·textW(줄바꿈·글자 폭), DASH(선 종류 이름: hidden center dash dot site)도 있다.
import { esc } from '../core/ui.js';

export const LW = { cut: 0.5, main: 0.35, thin: 0.18, hair: 0.1 }; // 선 굵기: 잘린 면 > 보이는 윤곽 > 치수·마감 > 해칭
export const AREA = { x: 15, y: 12, w: 320, h: 270 };              // 본문이 쓸 수 있는 칸
export const SHEET = { w: 420, h: 297 };
const FONT = "'IBM Plex Sans KR','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif";
/** 축척 → 배율. C(50)=C('1:50')=0.02. 종이mm = 실제mm × 배율 */
export const C = n => 1 / Number(String(n).split(/[:/]/).pop());
export const DASH = { hidden: '1.6 0.8', center: '7 1.2 1 1.2', dash: '3 1.2', dot: '0.4 0.9', site: '9 1.2 1 1.2 1 1.2' };

const r = v => Math.round((Number(v) || 0) * 1000) / 1000;
const pen = (o = {}, w = LW.thin) => `stroke="${o.stroke || o.color || '#000'}" stroke-width="${o.w ?? w}"` + (o.dash ? ` stroke-dasharray="${DASH[o.dash] || o.dash}"` : '');
const num = mm => Math.round(mm).toLocaleString('en-US');

/** 글자 폭 어림(mm). 한글=1em, 숫자·영문≈0.56em */
export const textW = (s, size = 2.5) => [...String(s ?? '')].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e7f ? 1 : /[\s.,:;'|il()\-]/.test(c) ? 0.33 : /[mwMW%@]/.test(c) ? 0.86 : 0.58), 0) * size;
/** 한글 n자 폭으로 줄바꿈 → 문자열 배열. 띄어쓰기에서 우선 끊는다 */
export function wrap(str, n) {
  const out = [];
  for (const para of String(str ?? '').split('\n')) {
    let cur = '';
    for (let word of para.split(' ')) {
      if (cur && textW(cur + ' ' + word, 1) <= n) { cur += ' ' + word; continue; }
      if (cur) { out.push(cur); cur = ''; }
      while (textW(word, 1) > n) { let i = 1; while (i < word.length && textW(word.slice(0, i + 1), 1) <= n) i++; out.push(word.slice(0, i)); word = word.slice(i); }
      cur = word;
    }
    out.push(cur);
  }
  return out;
}

/* ---------- 기본 도형 ---------- */
export const line = (x1, y1, x2, y2, o = {}) => `<line x1="${r(x1)}" y1="${r(y1)}" x2="${r(x2)}" y2="${r(y2)}" ${pen(o)}/>`;
export const rect = (x, y, w, h, o = {}) => `<rect x="${r(x)}" y="${r(y)}" width="${r(Math.max(0, w))}" height="${r(Math.max(0, h))}"${o.rx ? ` rx="${r(o.rx)}"` : ''} fill="${o.fill || 'none'}" ${o.stroke === 'none' ? 'stroke="none"' : pen(o)}/>`;
export const poly = (pts, o = {}) => `<${o.close === false ? 'polyline' : 'polygon'} points="${pts.map(p => r(p[0]) + ',' + r(p[1])).join(' ')}" fill="${o.fill || 'none'}" stroke-linejoin="miter" ${o.stroke === 'none' ? 'stroke="none"' : pen(o)}/>`;
export const circle = (cx, cy, rad, o = {}) => `<circle cx="${r(cx)}" cy="${r(cy)}" r="${r(rad)}" fill="${o.fill || 'none'}" ${o.stroke === 'none' ? 'stroke="none"' : pen(o)}/>`;
export const path = (d, o = {}) => `<path d="${esc(d)}" fill="${o.fill || 'none'}" ${o.stroke === 'none' ? 'stroke="none"' : pen(o)}/>`;
/** 구멍 뚫린 면 채우기: loops=[점열,...] even-odd */
export const loops = (ls, o = {}) => `<path d="${ls.map(l => 'M' + l.map(p => r(p[0]) + ' ' + r(p[1])).join('L') + 'Z').join('')}" fill-rule="evenodd" fill="${o.fill || 'none'}" ${o.stroke === 'none' ? 'stroke="none"' : pen(o)}/>`;
/** text(x,y,'글',{size,anchor:'start|middle|end',rot(도),bold,fill,mid,bg}) bg:true면 글자 뒤를 흰색으로 지운다 */
export function text(x, y, str, o = {}) {
  const size = o.size || 2.5, anchor = o.anchor || 'middle', by = o.mid ? y + size * 0.36 : y, w = textW(str, size);
  const tr = o.rot ? ` transform="rotate(${r(o.rot)} ${r(x)} ${r(y)})"` : '', bx = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  const back = o.bg ? `<rect x="${r(bx - 0.4)}" y="${r(by - size * 0.88)}" width="${r(w + 0.8)}" height="${r(size * 1.12)}" fill="#fff"${tr}/>` : '';
  return `${back}<text x="${r(x)}" y="${r(by)}" font-size="${r(size)}" text-anchor="${anchor}"${o.bold ? ' font-weight="700"' : ''} fill="${o.fill || '#000'}"${tr}>${esc(str)}</text>`;
}

/* ---------- 치수 ---------- */
const DS = 2.2; // 치수 글자 크기
const tick = (x, y) => line(x - 0.75, y + 0.75, x + 0.75, y - 0.75, { w: LW.main });
/** 가로 치수선. y=치수선 높이, from=보조선이 시작하는 원래 물체의 y. lift=글자를 더 띄울 mm */
export function dimH(x1, x2, y, label, o = {}) {
  if (x2 < x1) [x1, x2] = [x2, x1];
  const s = o.size || DS, L = String(label ?? ''), mid = (x1 + x2) / 2, up = o.below ? s + 0.6 + (o.lift || 0) : -0.8 - (o.lift || 0);
  return `<g>${line(x1 - 1, y, x2 + 1, y, { w: LW.hair })}${ext('h', x1, y, o.from)}${ext('h', x2, y, o.from)}${tick(x1, y)}${tick(x2, y)}${o.lift ? line(mid, y, mid, y + up + (o.below ? -s : 0.3), { w: LW.hair }) : ''}${text(mid, y + up, L, { size: s, bg: o.bg })}</g>`;
}
/** 세로 치수선. x=치수선 위치, from=보조선이 시작하는 원래 물체의 x. 글자는 왼쪽에 세워 쓴다 */
export function dimV(y1, y2, x, label, o = {}) {
  if (y2 < y1) [y1, y2] = [y2, y1];
  const s = o.size || DS, L = String(label ?? ''), mid = (y1 + y2) / 2, lx = x + (o.right ? s + 0.6 + (o.lift || 0) : -0.8 - (o.lift || 0));
  return `<g>${line(x, y1 - 1, x, y2 + 1, { w: LW.hair })}${ext('v', y1, x, o.from)}${ext('v', y2, x, o.from)}${tick(x, y1)}${tick(x, y2)}${o.lift ? line(x, mid, lx + (o.right ? -s : 0.3), mid, { w: LW.hair }) : ''}${text(lx, mid, L, { size: s, rot: -90, bg: o.bg })}</g>`;
}
function ext(dir, a, at, from) { // 보조선: 물체에서 1mm 띄우고 치수선을 0.8mm 넘긴다
  if (from == null) return '';
  const s = Math.sign(at - from) || 1, p = from + s, q = at + s * 0.8;
  if ((q - p) * s <= 0) return '';
  return dir === 'h' ? line(a, p, a, q, { w: LW.hair }) : line(p, a, q, a, { w: LW.hair });
}
/** 이어진 치수. pos=[종이mm,...], labels=[칸마다]. labels 대신 o.k(배율)를 주면 실제 mm 자동 표기. 좁은 칸은 글자를 번갈아 띄운다 */
export function dimChain(dir, pos, at, labels, o = {}) {
  const p = [...pos].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.01); let out = '', lifted = 0;
  const L = p.slice(1).map((v, i) => labels?.[i] ?? (o.k ? num((v - p[i]) / o.k) : ''));
  for (let i = 0; i < p.length - 1; i++) {
    const room = p[i + 1] - p[i] - 0.6, base = o.size || DS; let size = base, lift = 0;
    if (textW(L[i], size) > room) size = Math.max(1.7, base * 0.82);
    if (textW(L[i], size) > room) { lifted++; lift = lifted % 2 ? size + 0.5 : 2 * (size + 0.4); } else lifted = 0;
    out += (dir === 'h' ? dimH : dimV)(p[i], p[i + 1], at, L[i], { ...o, size, lift });
  }
  return out;
}

/* ---------- 기호 ---------- */
/** 레벨 표시(역삼각형). (x,y)=재는 선 위의 점. o.left 면 글자가 왼쪽 */
export function level(x, y, label, o = {}) {
  const d = o.left ? -1 : 1, w = textW(label, 2.3) + 3;
  return `<g>${poly([[x, y], [x - 1.4, y - 2.2], [x + 1.4, y - 2.2]], { w: LW.thin, fill: o.solid ? '#000' : '#fff' })}${line(x, y - 2.2, x + d * w, y - 2.2, { w: LW.thin })}${text(x + d * 2, y - 2.8, label, { size: 2.3, anchor: o.left ? 'end' : 'start' })}</g>`;
}
/** 북쪽 표시. deg=시계방향 회전(site.north 그대로) */
export function northArrow(x, y, rad, deg = 0) {
  const a = deg * Math.PI / 180, nx = x + Math.sin(a) * (rad + 3.2), ny = y - Math.cos(a) * (rad + 3.2);
  return `<g>${circle(x, y, rad, { w: LW.thin })}<g transform="rotate(${r(deg)} ${r(x)} ${r(y)})">${poly([[x, y - rad], [x - rad * 0.42, y + rad * 0.72], [x, y + rad * 0.35]], { w: LW.thin, fill: '#000' })}${poly([[x, y - rad], [x + rad * 0.42, y + rad * 0.72], [x, y + rad * 0.35]], { w: LW.thin, fill: '#fff' })}</g>${text(nx, ny, 'N', { size: 3.4, bold: true, mid: true })}</g>`;
}
/** 막대 축척자. k=배율 */
export function scaleBar(x, y, k) {
  const step = [500, 1000, 2000, 5000, 10000].find(s => s * k >= 9) || 10000, n = 4; let o = '';
  for (let i = 0; i < n; i++) o += rect(x + i * step * k, y, step * k, 1.2, { w: LW.hair, fill: i % 2 ? '#fff' : '#000' });
  for (let i = 0; i <= n; i++) o += text(x + i * step * k, y - 0.8, i * step / 1000 + (i === n ? 'm' : ''), { size: 1.9 });
  return `<g>${o}</g>`;
}
/** 축열(기둥열) 표시. grid(xs, {y1,y2, ys, x1,x2, r}) xs/ys=[{at:종이mm,label}]. xs 풍선은 y1(위), ys 풍선은 x1(왼쪽) */
export function grid(xs = [], o = {}) {
  const R = o.r || 3, one = (x, y, l) => circle(x, y, R, { w: LW.thin, fill: '#fff' }) + text(x, y, l, { size: R * 0.82, mid: true }); let s = '';
  const y1 = o.y1 ?? AREA.y + 6, y2 = o.y2 ?? AREA.y + AREA.h, x1 = o.x1 ?? AREA.x + 6, x2 = o.x2 ?? AREA.x + AREA.w;
  // 풍선이 겹칠 만큼 가까운 축은 한 칸 밖으로 밀어 엇갈리게
  const place = as => { let last = -1e9, stag = 0; return [...as].sort((a, b) => a.at - b.at).map(a => { stag = a.at - last < R * 2 + 0.4 ? (stag + 1) % 3 : 0; last = a.at; return { ...a, off: stag * (R * 2 + 0.5) }; }); };
  for (const a of place(xs)) s += line(a.at, y1 - a.off, a.at, y2, { w: LW.hair, dash: 'center' }) + one(a.at, y1 - R - a.off, a.label);
  for (const a of place(o.ys || [])) s += line(x1 - a.off, a.at, x2, a.at, { w: LW.hair, dash: 'center' }) + one(x1 - R - a.off, a.at, a.label);
  return `<g>${s}</g>`;
}
/** 지시선. (x1,y1)=가리키는 점, (x2,y2)=글자 쪽 꺾임점. 글자는 진행 방향으로. str 여러 줄(\n) 가능 */
export function leader(x1, y1, x2, y2, str, o = {}) {
  const left = o.left ?? x2 < x1, d = left ? -1 : 1, s = o.size || 2.3, rows = Array.isArray(str) ? str : String(str ?? '').split('\n');
  return `<g>${circle(x1, y1, 0.45, { fill: '#000', stroke: 'none' })}${line(x1, y1, x2, y2, { w: LW.hair })}${line(x2, y2, x2 + d * 3, y2, { w: LW.hair })}${rows.map((t, i) => text(x2 + d * 3.8, y2 + i * s * 1.4, t, { size: s, anchor: left ? 'end' : 'start', mid: true, bg: o.bg })).join('')}</g>`;
}
/** 단면선 끝 표시. dir=바라보는 방향 'N|S|E|W' */
export function sectionMark(x, y, label, dir = 'N', o = {}) {
  const R = o.r || 3.6, a = { N: 0, E: 90, S: 180, W: 270, up: 0, right: 90, down: 180, left: 270 }[dir] ?? 0;
  return `<g><g transform="rotate(${a} ${r(x)} ${r(y)})">${poly([[x - R * 1.42, y], [x, y - R * 1.42], [x + R * 1.42, y]], { fill: '#000', w: LW.thin })}</g>${circle(x, y, R, { fill: '#fff', w: LW.main })}${text(x, y, label, { size: R * 0.85, bold: true, mid: true })}</g>`;
}
/** 도면 아래 제목: 이름 + 굵은 밑줄 + 축척. x,y=가운데 */
export function viewTitle(x, y, title, scale = '') {
  const w = Math.max(textW(title, 4) + 8, 30);
  return `<g>${text(x, y, title, { size: 4, bold: true })}${line(x - w / 2, y + 1.6, x + w / 2, y + 1.6, { w: LW.cut })}${line(x - w / 2, y + 2.4, x + w / 2, y + 2.4, { w: LW.hair })}${scale ? text(x, y + 5.6, 'S = ' + scale.replaceAll(':', ' : '), { size: 2.4 }) : ''}</g>`;
}
/** 표. cols=[{w,label,align:'start|middle|end'}], rows=[[...]]. 칸을 넘치는 글자는 줄바꿈하고 행을 높인다. {svg,h} 반환 */
export function table(x, y, cols, rows, o = {}) {
  const s = o.size || 2.4, rh = o.row || s * 2.1, W = cols.reduce((a, c) => a + c.w, 0); let cy = y, out = '';
  const draw = (cells, head) => {
    const ls = cells.map((v, i) => wrap(v, Math.max(1, (cols[i].w - 2) / s))), h = Math.max(rh, Math.max(...ls.map(l => l.length)) * s * 1.35 + s * 0.8); let cx = x;
    if (head) out += rect(x, cy, W, h, { fill: '#e9e9e6', stroke: 'none' });
    ls.forEach((l, i) => { const c = cols[i], al = head ? 'middle' : c.align || 'start', tx = al === 'middle' ? cx + c.w / 2 : al === 'end' ? cx + c.w - 1.2 : cx + 1.2, y0 = cy + h / 2 - (l.length - 1) * s * 0.675;
      l.forEach((t, j) => out += text(tx, y0 + j * s * 1.35, t, { size: s, anchor: al, mid: true, bold: head })); cx += c.w; });
    cy += h; out += line(x, cy, x + W, cy, { w: head ? LW.main : LW.hair });
  };
  if (cols.some(c => c.label)) draw(cols.map(c => c.label || ''), true);
  rows.forEach(v => draw(v)); let cx = x;
  for (const c of cols.slice(0, -1)) { cx += c.w; out += line(cx, y, cx, cy, { w: LW.hair }); }
  return { svg: `<g>${out}${rect(x, y, W, cy - y, { w: LW.main })}</g>`, h: cy - y };
}

/* ---------- 해칭: 다각형을 직접 잘라 그린다(clipPath id 충돌 없음) ---------- */
const toPts = a => Array.isArray(a) ? (typeof a[0] === 'number' ? toPts({ x: a[0], y: a[1], w: a[2], h: a[3] }) : a) : [[a.x, a.y], [a.x + a.w, a.y], [a.x + a.w, a.y + a.h], [a.x, a.y + a.h]];
const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
/** 각도 deg, 간격 gap 평행선을 다각형 안으로 자른 [x1,y1,x2,y2] 목록. pattern=[켜기 여부...] 주기 */
export function hatchLines(pts, deg, gap, pattern = [1]) {
  const a = deg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux, ds = pts.map(p => p[0] * nx + p[1] * ny), out = [];
  const i0 = Math.ceil(Math.min(...ds) / gap), i1 = Math.floor(Math.max(...ds) / gap); if (i1 - i0 > 4000) return out;
  for (let i = i0; i <= i1; i++) {
    if (!pattern[((i % pattern.length) + pattern.length) % pattern.length]) continue;
    const d = i * gap + 1e-6, ts = [];
    pts.forEach((p, j) => { const q = pts[(j + 1) % pts.length], dp = p[0] * nx + p[1] * ny - d, dq = q[0] * nx + q[1] * ny - d; if ((dp > 0) !== (dq > 0)) { const t = dp / (dp - dq); ts.push((p[0] + (q[0] - p[0]) * t) * ux + (p[1] + (q[1] - p[1]) * t) * uy); } });
    ts.sort((p, q) => p - q);
    for (let j = 0; j + 1 < ts.length; j += 2) out.push([ts[j] * ux + d * nx, ts[j] * uy + d * ny, ts[j + 1] * ux + d * nx, ts[j + 1] * uy + d * ny]);
  }
  return out;
}
const segs = (ls, o = {}) => ls.length ? `<path d="${ls.map(l => `M${r(l[0])} ${r(l[1])}L${r(l[2])} ${r(l[3])}`).join('')}" fill="none" ${pen(o, LW.hair)}/>` : '';
/** hatch(점열 | {x,y,w,h} | [x,y,w,h], 'concrete'|'insul'|'wood'|'earth'|'brick'|'tile'|'gravel', {gap,color}) */
export function hatch(shape, kind, o = {}) {
  const pts = toPts(shape), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), b = { x: Math.min(...xs), y: Math.min(...ys) }; b.w = Math.max(...xs) - b.x; b.h = Math.max(...ys) - b.y;
  if (!(b.w > 0 && b.h > 0)) return ''; const po = { w: o.w || LW.hair, color: o.color || '#444' };
  const scatter = (step, fn) => { let s = '', i = 0; for (let y = b.y + step / 2; y < b.y + b.h; y += step) for (let x = b.x + step / 2; x < b.x + b.w; x += step) { i++; const q = Math.sin(i * 12.9898 + 4.1) * 43758.5453, f = q - Math.floor(q), g = (f * 7.3) % 1, px = x + (f - 0.5) * step * 0.7, py = y + (g - 0.5) * step * 0.7; if (i < 6000 && inside(pts, px, py)) s += fn(px, py, f); } return s; };
  if (kind === 'concrete') { const g = o.gap || 2.4; return segs(hatchLines(pts, -45, g / 3, [1, 0, 0, 1, 0, 0, 0, 0, 0]), po) + scatter(g, (x, y, f) => f > 0.62 ? poly([[x, y - 0.35], [x + 0.35, y + 0.25], [x - 0.35, y + 0.25]], { w: 0.07, color: po.color }) : circle(x, y, 0.11, { fill: po.color, stroke: 'none' })); }
  if (kind === 'insul') { // 솜 모양: 두께 방향으로 이어지는 물결. 네모가 아니면 엇갈린 망
    const isRect = pts.length === 4 && pts.every((p, i) => { const q = pts[(i + 1) % 4]; return Math.abs(p[0] - q[0]) < 1e-6 || Math.abs(p[1] - q[1]) < 1e-6; });
    if (!isRect) return segs(hatchLines(pts, 45, o.gap || 1.5), po) + segs(hatchLines(pts, -45, o.gap || 1.5), po);
    const hz = b.w >= b.h, T = hz ? b.h : b.w, L = hz ? b.w : b.h, st = Math.max(0.5, Math.min(T * 0.45, o.gap || 3)), n = Math.max(1, Math.round(L / st)), d = L / n; if (n > 4000) return '';
    const P = (u, v) => hz ? `${r(b.x + u)} ${r(b.y + v)}` : `${r(b.x + v)} ${r(b.y + u)}`; let s = 'M' + P(0, 0);
    for (let i = 0; i < n; i++) { const e = i % 2 ? 0 : T, m = i % 2 ? T : 0; s += `C${P((i + 0.75) * d, m)} ${P((i + 0.25) * d, e)} ${P((i + 1) * d, e)}`; }
    return path(s, po);
  }
  if (kind === 'wood') { const v = b.h > b.w; return segs(hatchLines(pts, v ? 82 : 8, o.gap || 0.9), po); }
  if (kind === 'earth') return segs(hatchLines(pts, 45, (o.gap || 1) * 0.8, [1, 1, 1, 0, 0, 0, 0, 0]), po) + segs(hatchLines(pts, -45, (o.gap || 1) * 0.8, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), po);
  if (kind === 'brick') return segs(hatchLines(pts, -45, o.gap || 1.1), po);
  if (kind === 'tile') return segs(hatchLines(pts, 0, o.gap || 3), po) + segs(hatchLines(pts, 90, o.gap || 3), po);
  if (kind === 'gravel') return scatter(o.gap || 1.7, (x, y, f) => circle(x, y, (o.gap || 1.7) * (0.22 + f * 0.2), po));
  return segs(hatchLines(pts, 45, o.gap || 1.5), po);
}

/** 도면이 칸에 들어가는 가장 큰 축척의 분모. 실제 mm 크기와 종이 칸 mm */
export const pickScale = (wmm, hmm, maxW = AREA.w, maxH = AREA.h, list = [50, 60, 100, 150, 200, 300]) => list.find(n => wmm / n <= maxW && hmm / n <= maxH) || list[list.length - 1];

/* ---------- 도곽 ---------- */
/** 완성 시트. body는 AREA 안에 그린 SVG 문자열, notes는 오른쪽 주기(문자열 배열) */
export function sheet({ id, no, title, scale = '', project, body = '', notes = [] }) {
  const { w, h } = SHEET, m = project?.meta || {}, X = 340, R = 412, W = R - X, now = new Date(), date = `${now.getFullYear()}. ${now.getMonth() + 1}. ${now.getDate()}.`;
  let s = rect(0, 0, w, h, { fill: '#fff', stroke: 'none' }) + rect(10, 8, 402, 281, { w: 0.7 }) + line(X, 8, X, 289, { w: LW.cut });
  const top = 184; // 표제란 시작
  if (notes.length) { // 주기: 넘치면 글자를 줄인다
    let size = 2.5, rows; do { rows = notes.map(n => wrap(n, (W - 10.5) / size)); if (rows.reduce((a, l) => a + l.length * size * 1.45 + size * 0.55, 0) <= top - 24) break; size -= 0.1; } while (size > 1.75);
    s += text(X + 4, 16, '주  기', { size: 3.2, bold: true, anchor: 'start' }) + line(X + 4, 18, R - 4, 18, { w: LW.thin }); let y = 22.5;
    rows.forEach((l, i) => { s += text(X + 4, y, i + 1 + '.', { size, anchor: 'start' }); l.forEach(t => { if (y < top - 1) s += text(X + 8.4, y, t, { size, anchor: 'start' }); y += size * 1.45; }); y += size * 0.55; });
  }
  s += line(X, top, R, top, { w: LW.cut }); let y = top;
  const row = (hh, label, val, o = {}) => { s += text(X + 2.5, y + 3.6, label, { size: 2, anchor: 'start', fill: '#444' }); let size = o.size || 3, ls = wrap(val, (W - 5) / size); while (ls.length * size * 1.3 > hh - 4.6 && size > 1.9) { size -= 0.2; ls = wrap(val, (W - 5) / size); }
    ls.slice(0, 4).forEach((t, i) => s += text(o.center ? X + W / 2 : X + 2.5, y + 4.6 + size * (0.85 + i * 1.3), t, { size, bold: o.bold, anchor: o.center ? 'middle' : 'start' })); y += hh; s += line(X, y, R, y, { w: LW.thin }); };
  row(14, '공사명', (m.name || '우리 집') + ' 신축공사', { size: 3.6, bold: true });
  row(12, '대지위치', m.address || '(주소 미입력)', { size: 2.7 });
  const y0 = y; row(15, '건축주', m.owner || '(미입력)', { size: 2.7 }); s += line(X + 26, y0, X + 26, y, { w: LW.thin }) + text(X + 28.5, y0 + 3.6, '설계자(건축사) 확인·서명', { size: 2, anchor: 'start', fill: '#444' }) + text(R - 3, y - 2, '(인)', { size: 2.4, anchor: 'end' });
  row(18, '도면명', title || '', { size: 5, bold: true, center: true });
  const y1 = y; row(12, '축척', scale ? scale.replaceAll(':', ' : ') + ' (A3)' : '없음', { size: 2.8 }); s += line(X + 36, y1, X + 36, y, { w: LW.thin }) + text(X + 38.5, y1 + 3.6, '작성일', { size: 2, anchor: 'start', fill: '#444' }) + text(X + 38.5, y1 + 7, date, { size: 2.8, anchor: 'start' });
  s += text(X + 2.5, y + 3.6, '도면번호', { size: 2, anchor: 'start', fill: '#444' }) + text(X + W / 2, y + 15, no || '', { size: 9, bold: true });
  s += line(X, 279, R, 279, { w: LW.thin }) + text(X + W / 2, 282.8, '검토용 도면. 건축사 확인·서명 전에는', { size: 2.2 }) + text(X + W / 2, 286.4, '신고·시공에 쓰지 말 것', { size: 2.2 });
  return { id: id || no, no, title, scale, w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" font-family="${FONT}" role="img" aria-label="${esc(`${no} ${title}`)}">${s}${body}</svg>` };
}

/* ---------- 도면끼리 맞춰야 하는 공통 번호(평면·입면·단면·창호표가 모두 이걸 써야 번호가 일치한다) ---------- */
/** 창호 번호. 같은 종류·형식·크기·안팎은 한 번호(외벽·큰 것부터). 창호도(schedules.js)와 같은 규칙이므로 함께 고칠 것.
 * → {byId:{개구부id:'W1'}, list:[{tag,kind,style,w,h,ext,count,items:[{id,floor,sill,wall}]}]} */
export function openingTags(d) {
  const map = new Map(), n = {}, byId = {}, ord = { window: 0, door: 1 };
  for (const f of d.floors) for (const w of f.walls) for (const o of w.openings) {
    if (!(o.kind in ord)) continue; // 문틀 없는 오픈은 번호 없음
    const key = [o.kind, o.style, o.w, o.h, w.ext ? 1 : 0].join('|'); if (!map.has(key)) map.set(key, { key, kind: o.kind, style: o.style, w: o.w, h: o.h, ext: w.ext, count: 0, items: [] });
    const g = map.get(key); g.count++; g.items.push({ id: o.id, floor: f.name, sill: o.sill, wall: w.id });
  }
  const list = [...map.values()].sort((a, b) => ord[a.kind] - ord[b.kind] || b.ext - a.ext || b.w * b.h - a.w * a.h || a.key.localeCompare(b.key));
  list.forEach(g => { const c = g.kind === 'window' ? 'W' : 'D'; g.tag = c + (n[c] = (n[c] || 0) + 1); g.items.forEach(i => byId[i.id] = g.tag); });
  return { byId, list };
}
/** 단면선 두 개. A=남북으로 자름(x=at, 동쪽을 봄), B=동서로 자름(y=at, 북쪽을 봄). at은 집 좌표 mm. 벽 속을 타지 않게 비켜 둔다 */
export function sectionCuts(d) {
  const f = d.floors[0], b = f.bbox, rooms = f.rooms;
  const free = (dir, v) => { const at = d.floors.flatMap(q => q.walls.filter(w => w.dir === dir).map(w => w.at)); for (let k = 0; k < 40; k++) for (const s of [1, -1]) { const t = v + s * k * 100; if (at.every(a => Math.abs(a - t) >= 350)) return t; } return v; };
  const liv = rooms.find(r => r.type === 'living') || rooms[0] || { x: b.x, w: b.w }, wet = rooms.find(r => r.type === 'bath');
  return { A: { label: 'A', axis: 'x', at: free('v', liv.x + liv.w * 0.38), look: 'E' }, B: { label: 'B', axis: 'y', at: free('h', wet ? wet.y + wet.h * 0.6 : b.y + b.h * 0.4), look: 'N' } };
}
/** 축열. 벽 중심선에서 뽑는다. X1=서쪽 끝, Y1=남쪽 끝. → {xs:[{at,label}], ys:[{at,label}]} (at=집 좌표 mm) */
export function axes(d) {
  const pick = dir => { const m = new Map(); d.floors.forEach(f => f.walls.forEach(w => { if (w.dir === dir) { const o = m.get(w.at) || { len: 0, ext: false }; o.len += w.len; o.ext ||= w.ext; m.set(w.at, o); } }));
    const all = [...m].sort((a, b) => a[0] - b[0]), lo = all[0]?.[0], hi = all[all.length - 1]?.[0]; return all.filter(([at, o]) => at === lo || at === hi || o.ext || o.len >= 1500).map(a => a[0]); };
  return { xs: pick('v').map((at, i) => ({ at, label: 'X' + (i + 1) })), ys: pick('h').reverse().map((at, i) => ({ at, label: 'Y' + (i + 1) })) };
}
