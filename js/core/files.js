// 파일 내보내기. claude 안에서는 downloads 기능, 밖에서는 <a download>.
import { toast } from './ui.js';
let cap; const get = () => cap ||= (window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null)); get();
/** 파일 이름에 못 쓰는 글자를 바꾸고 80자로 줄인다(확장자는 남김) */
const safeName = s => { s = String(s).replace(/[\\/:*?"<>|\x00-\x1f\x7f]+/g, '_').replace(/^[.\s]+/, ''); const ext = /\.\w{1,5}$/.exec(s)?.[0] || ''; return ([...s.slice(0, s.length - ext.length)].slice(0, 80).join('').trim() || '파일') + ext; };
/** saveFile('이름.csv', string|Blob|Uint8Array, 'text/csv') */
export async function saveFile(filename, data, mime = 'text/plain') {
  filename = safeName(filename);
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  try { const d = await get(); if (d) { await d.save({ filename, data: blob }); toast(filename + ' 저장'); return true; }
    if (window.claude?.use) { toast('이 화면에서는 파일 저장이 안 돼. 복사 버튼을 써.', 'bad'); return false; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(filename + ' 저장'); return true;
  } catch (e) { console.warn(e); toast('저장이 취소됐거나 막혔어', 'bad'); return false; }
}
export const csv = rows => '\ufeff' + rows.map(r => r.map(c => { let s = String(c ?? ''); if (/^[=+\-@\t\r]/.test(s) && isNaN(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
export async function copy(text) { try { await navigator.clipboard.writeText(text); toast('복사했어'); return true; } catch { toast('복사가 막혔어', 'bad'); return false; } }
