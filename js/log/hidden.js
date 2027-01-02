// 덮기 전 꼭 찍을 25장
import { h, field, segmented, fmt, group, row, modal } from '../core/ui.js';
import { stageOf, STAGES } from '../data/stages.js';
import { hiddenShots } from './data.js';
import { fill, photoStrip, localNote } from './parts.js';
import { fold } from '../work/pages.js';
/** [{...shot, photos, st}] st: photo|else|na|todo */
export function shotState(L) { const by = {}; for (const m of Object.values(L.log.photos)) if (m.hid) by[m.hid] = (by[m.hid] || 0) + 1; return hiddenShots(L.system).map(s => ({ ...s, photos: by[s.id] || 0, st: by[s.id] ? 'photo' : L.log.hidden[s.id]?.st || 'todo' })); }
const howto = () => h('div.howto', [['넓게', '방 전체. 어느 벽인지 알게'], ['가까이', '이음, 못, 라벨'], ['줄자 대고', '모서리에서 거리가 읽히게']].map(([t, s], i) => h('figure', { html: `<svg viewBox="0 0 120 80" aria-hidden="true"><rect class="bg" width="120" height="80"/>${[
  '<path class="l" d="M0 66H120M22 66V12H98V66M42 66V12M60 66V12M78 66V12"/><path class="p" d="M42 44H78"/><circle class="p f" cx="60" cy="44" r="4"/>', '<path class="l" d="M36 0V80M84 0V80"/><path class="p" d="M36 40H84"/><rect class="p f" x="48" y="28" width="24" height="24" rx="2"/>',
  '<path class="l" d="M30 0V80M0 68H120"/><rect class="p f" x="76" y="24" width="18" height="18" rx="2"/><path class="t" d="M30 50H94V58H30Z"/><path class="l" d="M38 50v4M46 50v6M54 50v4M62 50v6M70 50v4M78 50v6M86 50v4"/>'][i]}</svg>` }, h('figcaption', h('b', t), h('span', s)))));

export function hidden(L) {
  const el = h('div.hidden');
  const draw = () => {
    const all = shotState(L), left = all.filter(s => s.st === 'todo').length, today = new Date(), tasks = L.tasks(), rows = L.ui.shots === 'left' ? all.filter(s => s.st === 'todo') : all;
    const span = id => { const t = tasks.filter(x => x.stage === id); return t.length ? [new Date(Math.min(...t.map(x => +x.start))), new Date(Math.max(...t.map(x => +x.end)))] : null; }, isNow = id => { const p = span(id); return !!p && p[0] <= today && p[1] >= today; };
    fill(el, h('section.hero', h('p', left ? '아직 안 찍은 것' : '덮기 전 사진'), h('strong', left ? `${left}장` : '다 찍었어'), h('p.sub', left ? `꼭 찍을 25장 중 ${all.length - left}장은 해결했어.` : '이제 백업만 하면 돼.')), fold(L.ui.open, 'howto', '이렇게 찍어', howto()),
      h('div.bar', segmented([['left', `남은 것 ${left}`], ['all', '전체 25']], L.ui.shots, v => { L.ui.shots = v; draw(); }, '볼 사진')),
      STAGES.filter(s => rows.some(r => r.stage === s.id)).sort((a, b) => isNow(b.id) - isNow(a.id)).map(s => { const sp = span(s.id); return group(stageOf(s.id).name + (isNow(s.id) ? ', 지금 하는 중' : ''), rows.filter(r => r.stage === s.id).map(r => row({ title: r.name, sub: r.shot, value: r.photos ? `${r.photos}장` : { else: '다른 곳에 있음', na: '해당 없음' }[r.st] || '안 찍음', onclick: () => open(r.id) })), sp && `일정은 ${fmt.date(sp[0])} ~ ${fmt.date(sp[1])}`); }), localNote(L));
  };
  async function open(id) {
    const s = shotState(L).find(x => x.id === id), rest = h('div'), pick = () => { const n = shotState(L).find(x => x.id === id); fill(rest, !n.photos && field('사진이 없으면', { value: n.st === 'todo' ? '' : n.st, options: [['', '아직 안 찍음'], ['else', '다른 곳에 보관함'], ['na', '우리 집엔 없음']], onchange: v => L.set(o => { if (v) o.hidden[id] = { st: v, date: fmt.iso(new Date()) }; else delete o.hidden[id]; }) })); };
    pick(); await modal({ title: s.name, body: h('div.v-log.dlg', h('p', s.shot), h('p.mute', s.why), photoStrip(L, m => m.hid === id, { date: fmt.iso(new Date()), hid: id }, { label: '사진 넣기', after: pick }), rest), actions: [{ label: '완료', value: null, kind: 'primary' }] }); if (el.isConnected) draw();
  }
  draw(); return el;
}
