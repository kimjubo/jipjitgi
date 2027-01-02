// 건축사에게 보내기: 검토 요청서 편집, 미리보기, 복사, 저장
import { h, btn, field, fmt, icon, badge, menu, note } from '../core/ui.js';
import { saveFile, csv, copy } from '../core/files.js';
import { moneyField } from '../budget/parts.js';
import { checkRules } from '../engine/rules.js';
import { fold, hero } from './parts.js';
import { toBody, looksPrivate } from '../docs/render.js';
import { packageBlocks, packageText, packageWord, packageHTML, areaRows, firstMessage, questions, activeQuestions, progress, HAVE } from './package-doc.js';

let made = { key: '', v: null, busy: '' };
/** 도면·구조·단열은 무거워서 집이 바뀔 때만 다시 만든다 */
const keyOf = s => { const p = s.project; return JSON.stringify([p.house, p.site, p.meta, p.ext.engineering, p.ext.energy, s.team.pack.person]); };
async function heavy(s) {
  const p = s.project, key = keyOf(s); if (made.key === key || made.busy === key) return; made.busy = key;
  await new Promise(r => setTimeout(r, 30)); const v = { structure: [], energy: [], sheets: [] };
  const part = async (name, file, f) => { try { v[name] = f(await import(file)) || []; } catch (e) { console.warn(name + ' 못 만듦', e); } };
  await part('structure', '../engine/structure.js', m => m.checkStructure(p, s.d)); await part('energy', '../engine/energy.js', m => m.checkEnergy(p, s.d)); await part('sheets', '../drawings/index.js', m => m.allSheets(s.team.pack.person ? p : { ...p, meta: { ...p.meta, owner: '', address: '' } }, s.d)); // 끄면 도면 표제란에서도 이름·주소를 뺀다
 ;
  made = { key, v, busy: '' }; if (s.alive()) s.redraw();
}

export function packTab(s) {
  const p = s.project, key = keyOf(s), ready = made.key === key; if (!ready) heavy(s);
  const pack = s.team.pack, v = ready ? made.v : { structure: [], energy: [], sheets: [] }, x = { project: p, d: s.d, pack, boq: s.boq, cost: s.cost, path: s.path, mode: s.mode, rules: checkRules(p, s.d), ...v, date: fmt.date(new Date()) };
  const set = (k, val) => s.save(t => { t.pack[k] = val; }), txt = (k, l, o = {}) => field(l, { id: 'pk-' + k, value: pack[k], maxLength: 400, ...o, onchange: val => set(k, val) }), steps = progress(x), done = steps.filter(i => i.ok).length, qs = questions(x), on = activeQuestions(x).length;
  const bad = [pack.family, pack.must, pack.give, pack.more, pack.movein].some(looksPrivate), wait = !ready || bad;
  const paper = h('article.t-paper', { html: toBody(packageBlocks(x)) }); // toBody가 모든 값을 이스케이프한다
  const save = btn(ready ? '도면까지 저장' : '도면 만드는 중', () => saveFile('설계검토요청서.html', packageHTML(x), 'text/html'), { icon: 'down', kind: 'primary', disabled: wait }), others = menu([btn('워드로 저장', () => saveFile('설계검토요청서.doc', packageWord(x), 'application/msword'), { icon: 'down', disabled: wait }), btn('글 복사', () => copy(packageText(x)), { icon: 'copy', disabled: wait }), btn('첫 문자 복사', () => copy(firstMessage(x)), { icon: 'chat', disabled: wait }), btn('면적표 CSV', () => saveFile('면적표.csv', csv(areaRows(s.d)), 'text/csv'), { icon: 'down' })]);
  return [
    hero({ k: '준비한 것', title: `${steps.length}가지 중 ${done}가지`, text: '도면 초안과 질문이 정리돼 있으면 상담이 빨라져. 허가 도면은 건축사가 완성해.', actions: [save, others] }),
    bad && note('fail', '주민등록번호처럼 보이는 숫자가 있어. 빼야 저장할 수 있어.'),
    h('section', h('h2', '빈칸 채우기'), h('div.t-stack', h('div.t-form', moneyField('pk-limit', '집에 쓸 수 있는 돈(땅값 빼고)', pack.limit, val => set('limit', val), { hint: `지금 예산 화면 총액은 ${fmt.man(s.cost.total)}` }), txt('movein', '언제 들어가고 싶어', { placeholder: '2027년 가을' })), txt('family', '누가 어떻게 살아', { type: 'textarea', placeholder: '부부와 아이 둘. 재택근무 일주일에 2번' }), txt('must', '꼭 있어야 해', { type: 'textarea', placeholder: '1층에 안방, 휠체어로 욕실까지' }), txt('give', '돈이 모자라면 포기할 것', { type: 'textarea', placeholder: '드레스룸, 데크' }))),
    h('section', h('h2', '넣을 것'),
      fold(s, 'pk-steps', `준비한 것 ${done}/${steps.length}`, h('ul.t-steps', steps.map(i => h('li' + (i.ok ? '.on' : ''), icon(i.ok ? 'check' : 'x', 18), h('span', i.name), h('small', ready || !/도면 초안|예비 판정/.test(i.name) ? i.value : '계산 중'))))),
      fold(s, 'pk-have', `가진 서류 ${HAVE.filter(([k]) => pack.have[k]).length}/${HAVE.length}`, HAVE.map(([k, l]) => field(l, { type: 'checkbox', id: 'pk-h-' + k, value: pack.have[k], onchange: val => s.save(t => { t.pack.have[k] = val; }) }))),
      fold(s, 'pk-qs', `질문 ${on}개`, h('p.t-cap', '규칙, 구조, 단열에서 걸린 것을 질문으로 바꿨어. 뺄 건 꺼.'),
        h('div.t-flat', qs.map(q => h('label.r', { htmlFor: 'pk-q-' + q.key }, h('input', { type: 'checkbox', id: 'pk-q-' + q.key, checked: !pack.off[q.key], onchange: e => { const val = e.target.checked; s.save(t => { if (val) delete t.pack.off[q.key]; else t.pack.off[q.key] = true; }); } }), h('span.r-t', q.text), q.from !== '기본' && badge({ 위반: 'fail', 검토: 'warn', 직접: 'info' }[q.from], q.from)))),
        txt('more', '더 물어볼 것(한 줄에 하나)', { type: 'textarea', maxLength: 1500 })),
      h('div.rows.t-sw', field('이름과 주소', { type: 'checkbox', id: 'pk-person', value: pack.person, hint: '처음 상담이면 꺼 둬. 만나서 알려 줘도 늦지 않아', onchange: val => set('person', val) }), field(`도면 ${v.sheets.length}장`, { type: 'checkbox', id: 'pk-sheets', value: pack.sheets, hint: '웹문서로 저장할 때만 들어가', onchange: val => set('sheets', val) }))),
    h('section', h('h2', '미리보기'), h('p.t-cap', '저장한 웹문서를 열어 인쇄에서 PDF로 저장하면 돼. 보내기 전에 한 번 읽어.'), h('div.t-sheet', { tabIndex: 0, role: 'region', 'aria-label': '검토 요청서 미리보기' }, paper))
  ];
}
