// 덮기 전 꼭 찍을 25장
import { h, btn, badge, field, segmented, fmt } from '../core/ui.js';
import { stageOf, STAGES } from '../data/stages.js';
import { hiddenShots } from './data.js';
import { fill, photoStrip, localNote } from './parts.js';
/** [{...shot, photos, st}] st: photo|else|na|todo */
export function shotState(L) { const by = {}; for (const m of Object.values(L.log.photos)) if (m.hid) by[m.hid] = (by[m.hid] || 0) + 1; return hiddenShots(L.system).map(s => ({ ...s, photos: by[s.id] || 0, st: by[s.id] ? 'photo' : L.log.hidden[s.id]?.st || 'todo' })); }
const howto = () => h('div.howto', [['넓게', '방 전체. 어느 벽인지 알게'], ['가까이', '이음, 못, 라벨'], ['줄자 대고', '모서리에서 거리가 읽히게']].map(([t, s], i) => h('figure', { html: `<svg viewBox="0 0 120 80" aria-hidden="true"><rect class="bg" width="120" height="80"/>${[
  '<path class="l" d="M0 66H120M22 66V12H98V66M42 66V12M60 66V12M78 66V12"/><path class="p" d="M42 44H78"/><circle class="p f" cx="60" cy="44" r="4"/>', '<path class="l" d="M36 0V80M84 0V80"/><path class="p" d="M36 40H84"/><rect class="p f" x="48" y="28" width="24" height="24" rx="2"/>',
  '<path class="l" d="M30 0V80M0 68H120"/><rect class="p f" x="76" y="24" width="18" height="18" rx="2"/><path class="t" d="M30 50H94V58H30Z"/><path class="l" d="M38 50v4M46 50v6M54 50v4M62 50v6M70 50v4M78 50v6M86 50v4"/>'][i]}</svg>` }, h('figcaption', h('b', t), h('span', s)))));

export function hidden(L) {
  const el = h('div.hidden');
  const draw = () => {
    const all = shotState(L), done = all.filter(s => s.st !== 'todo').length, today = new Date(), tasks = L.tasks(), rows = L.ui.shots === 'left' ? all.filter(s => s.st === 'todo') : all;
    const span = id => { const t = tasks.filter(x => x.stage === id); return t.length ? [new Date(Math.min(...t.map(x => +x.start))), new Date(Math.max(...t.map(x => +x.end)))] : null; };
    fill(el, h('div.lead', h('div', h('h2', `덮기 전 꼭 찍을 25장 중 ${done}장 해결`), h('p.mute', '콘크리트, 석고보드, 흙으로 덮으면 다시 못 봐. 누수와 하자 다툼, 못 박을 자리 찾기가 전부 이 사진으로 풀려.')), howto()),
      h('div.bar', segmented([['left', `남은 ${all.length - done}`], ['all', '전체 25']], L.ui.shots, v => { L.ui.shots = v; draw(); }), localNote(L)),
      !rows.length && h('p', '전부 해결. 이제 백업만 하면 돼.'),
      STAGES.filter(s => rows.some(r => r.stage === s.id)).map(s => { const sp = span(s.id), g = all.filter(r => r.stage === s.id), now = sp && sp[0] <= today && sp[1] >= today;
        return h('section', h('header', h('h3', stageOf(s.id).name), now && badge('warn', '지금 하는 단계'), h('span.mute', `${g.filter(r => r.st !== 'todo').length}/${g.length}`), sp && h('span.mute', `공정표 ${fmt.date(sp[0])} ~ ${fmt.date(sp[1])}`)), h('ul.shots', rows.filter(r => r.stage === s.id).map(row))); }));
  };
  const row = s => h('li' + (s.st !== 'todo' ? '.ok' : ''), h('div.what', h('h4', s.name), h('p', s.shot), h('p.mute', s.why)), h('div.do', photoStrip(L, m => m.hid === s.id, { date: fmt.iso(new Date()), hid: s.id }, { label: '사진 넣기', small: true, after: draw }),
    !s.photos && field('사진이 없으면', { value: s.st === 'todo' ? '' : s.st, options: [['', '아직 안 찍음'], ['else', '다른 곳에 보관함'], ['na', '우리 집엔 없음']], onchange: v => { L.set(o => { if (v) o.hidden[s.id] = { st: v, date: fmt.iso(new Date()) }; else delete o.hidden[s.id]; }); draw(); } })));
  draw(); return el;
}
