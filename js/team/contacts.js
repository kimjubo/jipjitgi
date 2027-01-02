// 연락처: 업체, 관공서, 이웃
import { uid } from '../core/model.js';
import { h, btn, icon, field, modal, confirmBox, toast, group, menu } from '../core/ui.js';
import { saveFile, csv, copy } from '../core/files.js';
import { looksPrivate } from '../docs/render.js';
import { EXPERTS } from '../data/team.js';
import { tradeOf } from './scope.js';

// 전국 공통 번호. 누구나 아는 대표번호만
const PUBLIC = [['119', '불, 다침'], ['112', '범죄'], ['120', '시·도 민원(지역번호와 함께)'], ['123', '한전'], ['126', '국세상담'], ['1350', '고용노동부'], ['1588-0075', '근로복지공단'], ['1544-4500', '가스안전공사']];
const tel = v => 'tel:' + String(v).replace(/[^\d+*#]/g, '');

export function contactsTab(s) {
  const list = s.team.contacts, fromQ = s.team.quotes.filter(q => q.phone && !list.some(c => c.phone === q.phone)), roles = [...EXPERTS.map(e => e.name), '시·군 건축과', '이웃', '마을 이장', '자재상', '기타'];
  async function edit(old) {
    const c = { role: roles[0], name: '', phone: '', memo: '', ...old }, f = { role: field('하는 일', { value: c.role, options: roles.includes(c.role) ? roles : [c.role, ...roles] }), name: field('이름·상호', { value: c.name, maxLength: 40 }), phone: field('전화', { type: 'tel', value: c.phone, maxLength: 20 }), memo: field('메모', { type: 'textarea', value: c.memo, maxLength: 300, placeholder: '약속한 것, 소개해 준 사람' }) }, err = h('p.t-err', { role: 'alert' }), body = h('div.t-stack', f.role, f.name, f.phone, f.memo, err);
    for (;;) { const a = await modal({ title: old ? '연락처 고치기' : '연락처 넣기', body, actions: [...(old ? [{ label: '지우기', value: 'del', kind: 'danger' }] : []), { label: '취소', value: null }, { label: '저장', value: 'ok', kind: 'primary' }] }); if (!a) return;
      if (a === 'del') { if (await confirmBox('연락처를 지울까', `${old.name}. 되돌릴 수 없어.`, '지우기')) { s.save(t => { t.contacts = t.contacts.filter(x => x.id !== old.id); }); return; } continue; }
      const n = { ...c, id: c.id || uid('c'), role: f.role.value(), name: f.name.value().trim(), phone: f.phone.value().trim(), memo: f.memo.value().trim() }; err.textContent = !n.name ? '이름이나 상호를 넣어.' : [n.name, n.phone, n.memo].some(looksPrivate) ? '주민등록번호처럼 보이는 숫자가 있어. 빼고 저장해.' : ''; if (err.textContent) continue;
      s.save(t => { const i = t.contacts.findIndex(x => x.id === n.id); if (i < 0) t.contacts.push(n); else t.contacts[i] = n; }); toast('저장했어'); return; }
  }
  const pull = () => { s.save(t => fromQ.forEach(q => { if (!t.contacts.some(c => c.phone === q.phone)) t.contacts.push({ id: uid('c'), role: tradeOf(q.trade).name, name: q.vendor, phone: q.phone, memo: '견적에서 가져옴' }); })); toast('가져왔어'); };
  const take = fromQ.length > 0 && btn(`견적 업체 ${fromQ.length}곳 가져오기`, pull), file = [take, btn('복사', () => copy(list.map(c => `${c.role} ${c.name} ${c.phone}`).join('\n')), { icon: 'copy' }), btn('CSV 저장', () => saveFile('현장연락처.csv', csv([['하는 일', '이름·상호', '전화', '메모'], ...list.map(c => [c.role, c.name, c.phone, c.memo])]), 'text/csv'), { icon: 'down' })];
  const line = c => h('div.r', h('button.t-who', { type: 'button', 'aria-label': c.name + ' 고치기', onclick: () => edit(c) }, h('b', c.name), h('small', [c.role, c.memo].filter(Boolean).join(' · '))), c.phone ? h('a.btn', { href: tel(c.phone), 'aria-label': `${c.name}에게 전화` }, c.phone) : h('span.t-cap', '전화 없음'));
  return [h('section', h('div.row', btn('연락처 넣기', () => edit(), { icon: 'plus', kind: 'primary' }), list.length > 0 ? menu(file) : take),
    list.length ? group(null, [...list].sort((a, b) => a.role.localeCompare(b.role, 'ko')).map(line), '이름을 누르면 고칠 수 있어.') : h('p.t-lead', '아직 비었어. 견적에 전화번호를 적으면 여기로 가져올 수 있어.')),
  group('급할 때', PUBLIC.map(([n, l]) => h('a.r', { href: tel(n) }, h('span.r-t', h('b', l)), h('span.r-v.t-tel', n), icon('chev', 16))), '대표번호는 바뀔 수 있어. 우리 시·군 건축과 번호는 직접 저장해 둬.')];
}
