// 사진 보관: 어디에 있나, 얼마나 찼나, 백업과 되살리기
import { h, btn, note, toast, confirmBox, modal, segmented, fmt } from '../core/ui.js';
import { saveFile } from '../core/files.js';
import * as photos from '../core/photos.js';
import { zip, unzip } from './zip.js';
import { fill, thumb, openPhoto, mb } from './parts.js';
import { dayLabel } from './calc.js';
import { fresh, hiddenShots } from './data.js';
const safe = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40), KIND = 'jipjitgi-log-1';

export async function backup(L, say = () => {}) {
  const have = new Set((await photos.list()).map(p => p.id)), names = Object.fromEntries(hiddenShots(L.system).map(s => [s.id, s.name])), ids = Object.keys(L.log.photos).filter(i => have.has(i)), files = {}, name = L.store.project.meta.name;
  const list = ids.map(id => { const m = L.log.photos[id], f = files[id] = `사진/${m.date || '날짜없음'}_${safe(m.cap || names[m.hid] || '현장')}_${id}.jpg`; return { name: f, blob: async () => (await photos.get(id))?.blob }; });
  const data = new Blob([JSON.stringify({ kind: KIND, project: name, savedAt: new Date().toISOString(), log: L.log, files }, null, 1)], { type: 'application/json' });
  const readme = new Blob(['\ufeff집짓기 현장 일지 백업\r\n\r\n사진 폴더: 긴 변 1600픽셀로 줄인 JPEG. 아무 프로그램으로나 열 수 있음.\r\n일지.json: 앱의 "백업 되살리기"에 이 ZIP을 통째로 넣으면 일지와 사진이 돌아옴.\r\n'], { type: 'text/plain' });
  const z = await zip([{ name: '읽어줘.txt', blob: readme }, { name: '일지.json', blob: data }, ...list], (i, n) => say(`${i}/${n} 묶는 중`));
  const ok = await saveFile(`${safe(name)}-현장백업-${fmt.iso(new Date())}.zip`, z, 'application/zip'); if (ok) L.set(o => { o.backupAt = Date.now(); }); return ok;
}
export async function restore(L, file, say = () => {}) {
  const f = await unzip(file), j = f.get('일지.json'); if (!j) throw new Error('현장 일지 백업이 아니야'); const b = JSON.parse(await j.text()); if (b.kind !== KIND || !b.log) throw new Error('현장 일지 백업이 아니야');
  const log = { ...fresh(), ...b.log }, nDays = Object.keys(log.days).length;
  const how = await modal({ title: '백업 되살리기', body: h('div', h('p', `${b.project || '이름 없는 집'}, ${fmt.date(b.savedAt)} 백업. 일지 ${nDays}일, 사진 ${Object.keys(b.files || {}).length}장.`), h('p', '합치면 같은 날짜 글은 지금 것을 남기고, 없는 날과 사진만 채워.')), actions: [{ label: '취소', value: null }, { label: '합치기', value: 'merge', kind: 'primary' }] }); if (!how) return null;
  const have = new Set((await photos.list()).map(p => p.id)), all = Object.entries(b.files || {}), good = new Set(); let n = 0, i = 0, bad = 0;
  for (const [id, path] of all) { say(`${++i}/${all.length} 넣는 중`); if (!/^ph[\w]+$/.test(id)) continue; if (have.has(id)) { good.add(id); continue; } const blob = f.get(path), m = log.photos[id] || {}; if (!blob) { bad++; continue; }
    try { await photos.put(new Blob([blob], { type: 'image/jpeg' }), { id, raw: true, taken: m.taken ?? null, project: b.project }); good.add(id); n++; } catch (e) { bad++; if (e.code === 'full') { toast(e.message, 'bad'); break; } } }
  L.set(o => { for (const k of ['days', 'photos', 'hidden', 'tbm']) for (const [id, v] of Object.entries(log[k] || {})) if (!/^(__proto__|constructor|prototype)$/.test(id) && !o[k][id]) o[k][id] = v; for (const x of log.issues || []) if (!o.issues.some(y => y.id === x.id)) o.issues.push(x); });
  return { n, bad };
}

export function storage(L) {
  const el = h('div.store', h('p.loading', '사진 세는 중'));
  const draw = async () => {
    const [e, all] = await Promise.all([photos.estimate(), photos.list().catch(() => [])]), here = new Set(all.map(p => p.id)), mine = Object.keys(L.log.photos), ok = mine.filter(i => here.has(i)), gone = mine.length - ok.length, bytes = ok.reduce((s, i) => s + (L.log.photos[i].size || 0), 0), at = L.log.backupAt, after = ok.filter(i => (L.log.photos[i].at || 0) > (at || 0)).length;
    const say = h('span.mute'), file = h('input', { type: 'file', accept: '.zip,application/zip', class: 'sr', 'aria-label': '백업 ZIP 고르기', onchange: () => up(file.files[0]) });
    const busy = async (fn) => { el.classList.add('busy'); try { await fn(); } catch (err) { console.warn(err); toast(err.message || '실패했어', 'bad'); } el.classList.remove('busy'); await draw(); }, up = f => f && busy(async () => { const r = await restore(L, f, s => { say.textContent = s; }); if (r) toast(`사진 ${r.n}장 되살림${r.bad ? `, ${r.bad}장 실패` : ''}`, r.bad ? 'bad' : ''); });
    const pct = e.quota ? Math.min(100, e.usage / e.quota * 100) : null, left = e.quota ? Math.floor((e.quota - e.usage) / (ok.length ? Math.max(1.5e5, bytes / ok.length) : 5e5)) : null;
    fill(el, e.mode === 'memory' ? note('fail', h('b', '이 창에서는 사진이 저장 안 돼. '), '브라우저가 저장소를 막았어(시크릿 창일 때 흔해). 넣은 사진은 창을 닫으면 사라져. 닫기 전에 백업 파일을 저장해.') : null,
      h('div.where', h('div', h('h2', '사진은 이 기기, 이 브라우저에만 있어'), h('p', '서버로 안 올라가. 그래서 다른 휴대폰이나 컴퓨터에서는 글만 보이고 사진은 안 보여. 브라우저 기록을 지우거나 기기를 잃어버리면 사진도 같이 사라져.'), h('p', '백업 파일을 매주 저장해서 다른 곳(클라우드, 외장하드)에 하나 더 둬. 원본 사진도 휴대폰에서 지우지 마. 여기 사진은 줄인 복사본이라 촬영 시각과 위치 정보가 빠져 있어.')),
        h('dl.facts', h('div', h('dt', '이 집 사진'), h('dd', `${ok.length}장`), h('small', mb(bytes))), h('div', h('dt', '마지막 백업'), h('dd', at ? fmt.date(at) : '아직 없음'), h('small', at ? (after ? `그 뒤 ${after}장 추가됨` : '사진은 전부 들어 있음') : '')), left != null && h('div', h('dt', '더 넣을 수 있는 양'), h('dd', `약 ${fmt.n(Math.min(left, 99999))}장`), h('small', `브라우저 저장소 ${fmt.n(pct, 1)}% 사용`)))),
      h('div.row', btn('백업 파일 저장(.zip)', () => busy(() => backup(L, s => { say.textContent = s; })), { icon: 'down', kind: 'primary' }), btn('백업 되살리기', () => file.click(), { icon: 'folder' }), file, e.mode === 'idb' && !e.persisted && btn('자동 삭제 막기', async () => { toast(await photos.persist() ? '브라우저가 마음대로 안 지워' : '브라우저가 거절했어. 백업을 더 자주 해', ''); draw(); }), say),
      e.persisted && h('p.mute', '자동 삭제 막기 켜짐. 그래도 백업은 해.'), gone > 0 && note('warn', `사진 ${gone}장은 이 기기에 없어. 찍은 기기에서 백업 파일을 만들어 여기서 되살려.`),
      ok.length ? h('div', h('h3', '이 집 사진'), grid(ok)) : h('p.empty', '아직 사진이 없어. 일지나 "덮기 전 사진"에서 넣어.'));
  };
  const grid = ids => { const by = {}; ids.forEach(i => (by[L.log.photos[i].date] ||= []).push(i)); const days = Object.keys(by).sort().reverse(); let n = 0; const box = h('div'), more = () => { const part = days.slice(n, n += 8); box.append(...part.map(d => h('section.byday', h('h4', `${d.slice(0, 4)}. ${dayLabel(d)}`), h('div.strip', by[d].map(i => thumb(L, i, () => openPhoto(L, i, by[d], draw))))))); if (n < days.length) { const b = btn('지난 사진 더 보기', () => { b.remove(); more(); }); box.append(b); } }; more(); return box; };
  draw().catch(e => { console.error(e); fill(el, note('fail', '사진 보관함을 못 읽었어. 새로고침해.')); }); return el;
}
