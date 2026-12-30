// 단면 온도 그래프: 층은 실제 두께(얇은 막은 보이게 과장), 분홍 선=온도, 파랑 점선=이슬점. 종이라서 늘 흰 바탕
import { esc, fmt } from '../core/ui.js';
const FILL = [[/방습지|방수지|필름|시트/, '#0d7355'], [/단열재|EPS|XPS|비드법|우레탄|글라스울|미네랄|연질폼|흡음/, '#fbd3e0'], [/통기층|공기층|배플/, '#ffffff'], [/콘크리트/, '#d5d5d0'], [/벽돌/, '#e6cbb8'], [/OSB|합판|마루/, '#ecdcb9'], [/석고|모르타르|미장|방통/, '#ececea']];
export function sectionSvg({ f, c, px, ground }) {
  const W = Math.max(300, px), H = W < 480 ? 330 : 400, L = 40, R = 14, T = 34, B = 40, n = f.rows.length, minW = 7, free = W - L - R - 2 * 26, tot = f.rows.reduce((s, r) => s + r.t, 0) || 1;
  let w = f.rows.map(r => r.t / tot * free); const thin = w.map(v => v < minW), k = (free - thin.filter(Boolean).length * minW) / (w.filter((_, i) => !thin[i]).reduce((s, v) => s + v, 0) || 1); w = w.map((v, i) => thin[i] ? minW : v * k);
  const xs = [L + 26]; w.forEach(v => xs.push(xs.at(-1) + v)); const lo = Math.floor(Math.min(c.to, ...f.pts.map(p => p.dew)) / 5) * 5 - 2, hi = Math.ceil(c.ti / 5) * 5 + 2, Y = t => T + (hi - t) / (hi - lo) * (H - T - B), first = f.rows.findIndex(r => !r.out), px0 = f.pts.map((p, i) => xs[(first < 0 ? n : first) + i]);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="단면 온도: 바깥 ${fmt.n(c.to, 1)}도, 안쪽 표면 ${fmt.n(f.Ts, 1)}도, 이슬점 ${fmt.n(f.dew, 1)}도" font-size="13" fill="#17181a"><rect width="${W}" height="${H}" fill="#fff"/>`;
  f.rows.forEach((r, i) => { const fill = (FILL.find(q => q[0].test(r.n)) || [0, '#e8e8e4'])[1]; s += `<rect x="${xs[i]}" y="${T}" width="${w[i]}" height="${H - T - B}" fill="${fill}" stroke="#17181a" stroke-width=".8"/>`; });
  for (let t = Math.ceil(lo / 10) * 10; t <= hi; t += 10) s += `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="#17181a" stroke-opacity="${t === 0 ? .55 : .16}" stroke-width="1"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end" fill="#5c5f63">${t}</text>`;
  s += `<text x="${L}" y="20" font-weight="600">${ground ? '땅' : '바깥'} ${fmt.n(c.to, 1)}도</text><text x="${W - R}" y="20" text-anchor="end" font-weight="600">실내 ${fmt.n(c.ti, 1)}도</text>`;
  const path = (a, o) => `<polyline points="${a.map(q => q.map(v => v.toFixed(1)).join()).join(' ')}" fill="none" ${o}/>`;
  s += path([[L, Y(c.to)], ...(first > 0 ? [[xs[first], Y(c.to)]] : []), ...f.pts.map((p, i) => [px0[i], Y(p.T)]), [xs[n] + 20, Y(c.ti)], [W - R, Y(c.ti)]], 'stroke="#fff" stroke-width="7" stroke-linejoin="round"') + (ground ? '' : path([...f.pts.map((p, i) => [px0[i], Y(Math.max(lo, p.dew))]), [W - R, Y(f.dew)]], 'stroke="#0d7355" stroke-width="2.2" stroke-dasharray="7 4"'));
  s += path([[L, Y(c.to)], ...(first > 0 ? [[xs[first], Y(c.to)]] : []), ...f.pts.map((p, i) => [px0[i], Y(p.T)]), [xs[n] + 20, Y(c.ti)], [W - R, Y(c.ti)]], 'stroke="#cf2f66" stroke-width="3.2" stroke-linejoin="round"');
  if (f.wet) { const i = f.pts.indexOf(f.wet), x = px0[i], y = Y(f.wet.T); s += `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#b3201b" stroke-width="3"/><text x="${x > W / 2 ? x - 14 : x + 14}" y="${y + 24}" text-anchor="${x > W / 2 ? 'end' : 'start'}" fill="#b3201b" font-weight="700" stroke="#fff" stroke-width="4" paint-order="stroke">여기 물 맺힘</text>`; }
  let last = -99; f.rows.forEach((r, i) => { const x = xs[i] + w[i] / 2, near = x - last < 19; if (!near) last = x; s += `<text x="${x}" y="${H - (near ? 8 : 22)}" text-anchor="middle" font-weight="600">${i + 1}</text>`; });
  return s + `<title>${esc('층 번호는 옆 표의 번호와 같음')}</title></svg>`;
}
