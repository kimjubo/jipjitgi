// AI 답변을 화면 요소로. innerHTML을 쓰지 않아서 답 속의 태그는 글자로만 보인다.
import { h } from '../core/ui.js';
const INLINE = /\*\*([^*\n]+)\*\*|`([^`\n]+)`|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)|(https:\/\/[^\s<>()\]"'*]+)/g;
export const link = (url, text) => { let ok; try { ok = new URL(url).protocol === 'https:'; } catch { ok = false; } return ok ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer nofollow' }, text || url) : h('span', text || url); };
function inline(s) {
  const out = []; let at = 0;
  for (const m of s.matchAll(INLINE)) {
    if (m.index > at) out.push(s.slice(at, m.index));
    if (m[1]) out.push(h('strong', m[1])); else if (m[2]) out.push(h('code', m[2])); else if (m[4]) out.push(link(m[4], m[3]));
    else { const u = m[5].replace(/[.,;:!?]+$/, ''); out.push(link(u), m[5].slice(u.length)); }
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at)); return out;
}
const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
const isTable = (l, n) => /\|/.test(l) && /^\s*\|?[\s:|-]*-[\s:|-]*$/.test(n || '') && n.includes('|');
const LI = /^(\s*)(?:[-*•]|(\d+)[.)])\s+(.*)$/, HEAD = /^(#{1,6})\s+(.*)$/, HR = /^\s*([-*_])(\s*\1){2,}\s*$/;

/** 최소 마크다운(제목, 목록, 표, 굵게, 코드, 인용, https 링크) → DocumentFragment */
export function render(src) {
  const f = document.createDocumentFragment(), L = String(src || '').replace(/\r/g, '').split('\n'); let i = 0;
  while (i < L.length) {
    const l = L[i], m = l.match(LI), hd = l.match(HEAD);
    if (!l.trim()) { i++; continue; }
    if (l.trim().startsWith('```')) { const b = []; i++; while (i < L.length && !L[i].trim().startsWith('```')) b.push(L[i++]); i++; f.append(h('pre', b.join('\n'))); continue; }
    if (HR.test(l)) { f.append(h('hr')); i++; continue; }
    if (hd) { f.append(h('h3', inline(hd[2]))); i++; continue; }
    if (isTable(l, L[i + 1])) { const head = cells(l), rows = []; i += 2; while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++]));
      f.append(h('div.scroll', h('table', h('thead', h('tr', head.map(c => h('th', inline(c))))), h('tbody', rows.map(r => h('tr', r.map(c => h('td', inline(c)))))))) ); continue; }
    if (m) { const tag = m[2] ? 'ol' : 'ul', list = h(tag, m[2] && m[2] !== '1' ? { start: +m[2] } : {}); let last = null, sub = null; const base = m[1].length;
      for (; i < L.length; i++) { const x = L[i].match(LI);
        if (!x) { if (L[i].trim() && /^\s+/.test(L[i]) && last) { (sub?.lastElementChild || last).append(' ', ...inline(L[i].trim())); continue; } if (!L[i].trim() && L[i + 1]?.match(LI)) continue; break; }
        const li = h('li', inline(x[3]));
        if (x[1].length > base && last) { if (!sub) last.append(sub = h(x[2] ? 'ol' : 'ul')); sub.append(li); } else { if ((x[2] ? 'ol' : 'ul') !== tag) break; list.append(li); last = li; sub = null; } }
      f.append(list); continue; }
    if (/^\s*>/.test(l)) { const b = []; while (i < L.length && /^\s*>/.test(L[i])) b.push(L[i++].replace(/^\s*>\s?/, '')); f.append(h('blockquote', render(b.join('\n')))); continue; }
    const p = [l]; i++; while (i < L.length && L[i].trim() && !LI.test(L[i]) && !HEAD.test(L[i]) && !/^\s*(>|```)/.test(L[i]) && !HR.test(L[i]) && !isTable(L[i], L[i + 1])) p.push(L[i++]);
    f.append(h('p', p.flatMap((s, k) => k ? [h('br'), ...inline(s)] : inline(s))));
  }
  return f;
}
