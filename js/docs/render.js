// 문서 블록 → HTML(미리보기·.html·.doc) / 텍스트. 문서 내용은 블록 배열이고 사용자 값은 여기서만 이스케이프한다.
import { esc } from '../core/ui.js';
const OPEN = '\u27e6', CLOSE = '\u27e7', MARK = /\u27e6([^\u27e7]*)\u27e7/g;
/** 빈칸 표시. blank('도장') → 문서에 밑줄 친 빈칸으로 나온다 */
export const blank = (label = '') => OPEN + label + CLOSE;
export const clean = v => String(v ?? '').replace(/[\u27e6\u27e7]/g, '').trim();
const stamp = k => /주소|연락처|계좌|번호|확인/.test(k) ? '' : '(서명 또는 인)';
/** 값이 있으면 값, 없으면 빈칸 */
export const val = (v, label, suffix = '') => clean(v) ? clean(v) + suffix : blank(label);
export const T = { title: (text, sub) => ({ t: 'title', text, sub }), h: text => ({ t: 'h', text }), p: text => ({ t: 'p', text }), small: text => ({ t: 'small', text }), kv: rows => ({ t: 'kv', rows }), table: (head, rows, num = []) => ({ t: 'table', head, rows, num }),
  ol: items => ({ t: 'ol', items }), ul: items => ({ t: 'ul', items }), check: items => ({ t: 'check', items }), sign: (date, rows) => ({ t: 'sign', date, rows }) };

const x = s => esc(s).replace(MARK, (_, l) => `<span class="bl">${l ? `(${l})` : '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;'}</span>`).replace(/ {2}/g, '&nbsp;&nbsp;').replace(/\n/g, '<br>');
const cells = (r, tag, num = []) => r.map((c, i) => `<${tag}${num.includes(i) ? ' class="nm"' : ''}>${x(c)}</${tag}>`).join('');
const OUT = {
  title: b => `<h1>${x(b.text)}</h1>${b.sub ? `<p class="sub">${x(b.sub)}</p>` : ''}`, h: b => `<h2>${x(b.text)}</h2>`, p: b => `<p>${x(b.text)}</p>`, small: b => `<p class="sm">${x(b.text)}</p>`,
  kv: b => `<table class="kv"><tbody>${b.rows.map(([k, v]) => `<tr><th>${x(k)}</th><td>${x(v)}</td></tr>`).join('')}</tbody></table>`,
  table: b => `<table class="tb"><thead><tr>${cells(b.head, 'th', b.num)}</tr></thead><tbody>${b.rows.map(r => `<tr>${cells(r, 'td', b.num)}</tr>`).join('')}</tbody></table>`,
  ol: b => `<ol>${b.items.map(i => `<li>${x(i)}</li>`).join('')}</ol>`, ul: b => `<ul>${b.items.map(i => `<li>${x(i)}</li>`).join('')}</ul>`,
  check: b => `<table class="ck"><tbody>${b.items.map(([on, s]) => `<tr><td class="bx">${on ? '[V]' : '[&nbsp;&nbsp;]'}</td><td>${x(s)}</td></tr>`).join('')}</tbody></table>`,
  sign: b => `<p class="dt">${x(b.date)}</p><table class="sg"><tbody>${b.rows.map(([k, v]) => `<tr><th>${x(k)}</th><td>${x(v)}</td><td class="st">${stamp(k)}</td></tr>`).join('')}</tbody></table>`
};
export const DRAFT = '작성용 초안. 관공서 제출은 세움터 또는 해당 기관의 공식 서식으로 한다.';
export const toBody = (blocks, official) => (official ? `<p class="draft">${DRAFT}</p>` : '') + blocks.map(b => OUT[b.t](b)).join('\n');

const CSS = `@page{size:A4;margin:20mm 18mm}body{font-family:"맑은 고딕","Malgun Gothic","Apple SD Gothic Neo",sans-serif;font-size:10.5pt;line-height:1.6;color:#000;background:#fff;max-width:174mm;margin:0 auto}
h1{font-size:18pt;text-align:center;margin:6pt 0 4pt}h2{font-size:12pt;margin:14pt 0 4pt}p{margin:4pt 0}.sub{text-align:center}.sm{font-size:9pt;color:#333}.draft{border:1px solid #000;padding:4pt 8pt;font-size:9pt}
table{width:100%;border-collapse:collapse;margin:4pt 0}.kv th,.kv td,.tb th,.tb td{border:1px solid #000;padding:4pt 6pt;vertical-align:top;text-align:left}.kv th{width:30%;background:#eee;font-weight:normal}.tb th{background:#eee}.tb .nm{text-align:right}
.ck td{padding:2pt 4pt;vertical-align:top}.ck .bx{width:28pt;white-space:nowrap}.bl{color:#555;border-bottom:1px solid #000}.dt{text-align:center;margin:18pt 0 8pt}.sg th{width:26%;text-align:left;font-weight:normal;padding:6pt 4pt}.sg td{border-bottom:1px solid #000;padding:6pt 4pt}.sg .st{width:24%;border:0;font-size:9pt}ol,ul{margin:4pt 0;padding-left:20pt}li{margin:3pt 0}`;
/** word=true면 .doc로 저장해 워드·한컴오피스에서 여는 HTML */
export function toHTML(title, blocks, { official = false, word = false } = {}) {
  return `\ufeff<!DOCTYPE html>\n<html lang="ko"${word ? ' xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"' : ''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>`
    + (word ? '<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->' : '') + `<style>${CSS}</style></head><body>\n${toBody(blocks, official)}\n</body></html>`;
}
const s = v => String(v ?? '').replace(MARK, (_, l) => l ? `________(${l})` : '________');
export function toText(blocks, official) {
  const out = official ? [DRAFT, ''] : [];
  for (const b of blocks) {
    if (b.t === 'title') out.push(s(b.text), ...(b.sub ? [s(b.sub)] : []), ''); else if (b.t === 'h') out.push('', '■ ' + s(b.text));
    else if (b.t === 'p' || b.t === 'small') out.push(s(b.text)); else if (b.t === 'kv') b.rows.forEach(([k, v]) => out.push(`${s(k)}: ${s(v)}`));
    else if (b.t === 'table') { out.push(b.head.map(s).join(' | ')); b.rows.forEach(r => out.push(r.map(s).join(' | '))); }
    else if (b.t === 'ol') b.items.forEach((i, n) => out.push(`${n + 1}. ${s(i)}`)); else if (b.t === 'ul') b.items.forEach(i => out.push('- ' + s(i)));
    else if (b.t === 'check') b.items.forEach(([on, i]) => out.push(`[${on ? 'V' : ' '}] ${s(i)}`)); else if (b.t === 'sign') { out.push('', s(b.date)); b.rows.forEach(([k, v]) => out.push(`${s(k)}: ${s(v)}   ${stamp(k)}`.trimEnd())); }
  }
  return out.join('\r\n');
}
/** 주민등록번호·외국인등록번호 모양이면 저장을 막는다 */
export const looksPrivate = v => /(^|\D)\d{6}\s*[-–]?\s*[1-8]\d{6}(?!\d)/.test(String(v ?? ''));
export const kdate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ''); return m ? `${m[1]}년 ${+m[2]}월 ${+m[3]}일` : '        년      월      일'; };
/** 12500000 → '일천이백오십만' (계약서 한글 금액) */
export function koreanWon(n) {
  n = Math.floor(Number(n) || 0); if (n <= 0) return ''; const D = '영일이삼사오육칠팔구', U = ['', '십', '백', '천'], B = ['', '만', '억', '조']; let out = '', i = 0;
  while (n > 0) { let p = n % 10000, t = '', j = 0; while (p > 0) { if (p % 10) t = D[p % 10] + U[j] + t; p = Math.floor(p / 10); j++; } if (t) out = t + B[i] + out; n = Math.floor(n / 10000); i++; }
  return out;
}
