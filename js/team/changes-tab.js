// 바뀐 공사: 설계변경·추가공사 장부 화면
import { uid } from '../core/model.js';
import { h, btn, badge, field, fmt, modal, note, toast, confirmBox } from '../core/ui.js';
import { saveFile, csv, copy } from '../core/files.js';
import { moneyField, digits } from '../budget/parts.js';
import { toHTML, toText, toBody, looksPrivate } from '../docs/render.js';
import { TRADES, tradeOf } from './scope.js';
import { contractOf } from './pay.js';
import { changesInit, newChange, changeTotals, pendingTotals, approvedBefore, missing, signed, STATE, WHO, PROOF } from './changes.js';
import { changeBlocks } from './change-doc.js';

const DIR = [['ask', '아직 몰라'], ['up', '늘어'], ['down', '줄어'], ['same', '그대로']], dirOf = v => v == null ? 'ask' : v > 0 ? 'up' : v < 0 ? 'down' : 'same';
const lab = (list, k) => list.find(x => x[0] === k)?.[1] || '', KIND = { ask: 'warn', ok: 'ok', no: 'info' }, day = n => fmt.n(n) + '일';
/** 방향 + 숫자 → 부호 붙은 값. 숫자가 비면 null */
const pick = (dir, n) => dir === 'same' ? 0 : dir === 'ask' || !(n > 0) ? null : dir === 'up' ? n : -n;

export function changesTab(s) {
  const ext = s.store.ext('changes', changesInit()), save = fn => s.store.setExt('changes', fn, changesInit()), today = fmt.iso(new Date()), sum = changeTotals(ext), wait = pendingTotals(ext), first = contractOf(s);
  const list = ext.list.map((c, i) => [c, i]).sort((a, b) => (b[0].date || '').localeCompare(a[0].date || '') || b[1] - a[1]).map(x => x[0]);

  async function edit(old) {
    const trade0 = first.picked[0]?.trade || first.tid, c = { ...newChange('', today), trade: trade0, vendor: first.picked.find(q => q.trade === trade0)?.vendor || '', ...old };
    const f = { date: field('날짜', { type: 'date', value: c.date }), who: field('누가 요청했어', { value: c.who, options: WHO }), what: field('무엇을 바꿔', { type: 'textarea', value: c.what, maxLength: 300, placeholder: '거실 창을 1.8m에서 2.4m로' }), why: field('왜', { type: 'textarea', value: c.why, maxLength: 300, placeholder: '마당이 더 보이게' }),
      trade: field('어느 계약', { value: c.trade, options: TRADES.map(t => [t.id, t.name]), onchange: v => { const q = first.picked.find(q => q.trade === v); if (q) f.vendor.input.value = q.vendor; } }), vendor: field('업체', { value: c.vendor, maxLength: 40 }),
      adir: field('공사비가', { value: dirOf(c.amount), options: DIR }), amount: moneyField('ch-amt', '얼마나(부가세까지)', c.amount ? Math.abs(c.amount) : null, () => {}, { suffix: '원', unit: 1 }), ddir: field('공사 날짜가', { value: dirOf(c.days), options: DIR }), days: field('며칠', { type: 'number', min: 0, max: 999, step: 1, value: c.days ? Math.abs(c.days) : '', suffix: '일' }),
      state: field('지금 상태', { value: c.state, options: STATE }), proof: field('글로 남겼어?', { value: c.proof, options: PROOF }) }, err = h('p.t-err', { role: 'alert' });
    const body = h('div.t-stack', f.what, f.why, h('div.t-form', f.date, f.who, f.trade, f.vendor, f.adir, f.amount, f.ddir, f.days, f.state, f.proof), err);
    for (;;) {
      const a = await modal({ title: old ? '바뀐 공사 고치기' : '바뀐 공사 적기', body, actions: [...(old ? [{ label: '지우기', value: 'del', kind: 'danger' }] : []), { label: '취소', value: null }, { label: '저장', value: 'ok', kind: 'primary' }] }); if (!a) return;
      if (a === 'del') { if (await confirmBox('이 기록을 지울까', '거절된 것도 남겨 두면 나중에 증거가 돼. 지우면 되돌릴 수 없어.', '지우기')) { save(o => { o.list = o.list.filter(x => x.id !== old.id); }); return; } continue; }
      const money = digits(f.amount.querySelector('input').value), n = { ...c, id: c.id || uid('ch'), date: f.date.value(), who: f.who.value(), what: f.what.value().trim(), why: f.why.value().trim(), trade: f.trade.value(), vendor: f.vendor.value().trim(), amount: pick(f.adir.value(), money), days: pick(f.ddir.value(), Math.round(f.days.value())), state: f.state.value(), proof: f.proof.value() };
      const need = n.state === 'ok' ? missing(n) : [], unsure = [[f.adir, money, '금액'], [f.ddir, f.days.value(), '날수']].find(([d, v]) => /up|down/.test(d.value()) ? !(v > 0) : v > 0);
      err.textContent = !n.what ? '무엇을 바꾸는지 적어.' : unsure ? `${unsure[2]}이 맞지 않아. 늘어·줄어를 고르고 숫자를 넣어. 그대로면 숫자를 지워.`.replace('날수이', '날수가') : need.length ? `승인하려면 더 필요해: ${need.join(', ')}.` : [n.what, n.why, n.vendor].some(looksPrivate) ? '주민등록번호처럼 보이는 숫자가 있어. 빼고 저장해.' : ''; if (err.textContent) continue;
      n.okOn = n.state === 'ok' ? c.okOn || today : ''; save(o => { const i = o.list.findIndex(x => x.id === n.id); if (i < 0) o.list.push(n); else o.list[i] = n; }); toast('적었어'); return;
    }
  }
  async function paper(c) {
    const k = contractOf(s, c.trade), m = s.project.meta, blocks = changeBlocks({ change: c, project: m, trade: tradeOf(c.trade).name, contract: k.known ? k.total : null, before: approvedBefore(ext, c), date: today }), name = `공사변경합의서_${c.date || today}`;
    const a = await modal({ title: '변경 합의서', wide: true, body: h('div.t-stack', h('p', '두 장 뽑아 둘 다 서명하고 한 장씩 가져. 완료일과 빈칸은 손으로 채워.'), !k.known && note('info', '계약금액이 정해지지 않아 빈칸으로 뒀어. 계약·돈 주기에서 넣으면 채워져.'), h('div.t-doc', { html: toBody(blocks) })), actions: [{ label: '글 복사', value: 'copy' }, { label: '웹문서', value: 'html' }, { label: '워드로', value: 'doc', kind: 'primary' }] }); // toBody가 모든 값을 이스케이프한다
    if (a === 'copy') copy(toText(blocks)); else if (a === 'html') saveFile(name + '.html', toHTML('공사 변경 합의서', blocks), 'text/html'); else if (a === 'doc') saveFile(name + '.doc', toHTML('공사 변경 합의서', blocks, { word: true }), 'application/msword');
  }
  const table = () => saveFile('변경장부.csv', csv([['날짜', '무엇을', '왜', '누가 요청', '계약', '업체', '금액(원, 부가세 포함)', '날수', '상태', '승인한 날', '글로 남긴 것'], ...list.map(c => [c.date, c.what, c.why, lab(WHO, c.who), tradeOf(c.trade).name, c.vendor, c.amount ?? '', c.days ?? '', lab(STATE, c.state), c.okOn, c.proof ? lab(PROOF, c.proof) : ''])]), 'text/csv');
  const row = c => h('li', h('div', h('b', c.what), c.why && h('p', c.why), h('small', [c.date && fmt.date(fmt.parse(c.date)), lab(WHO, c.who) + ' 요청', c.vendor || tradeOf(c.trade).name].filter(Boolean).join(' · '))),
    h('div.t-cn', h('strong.num', c.amount == null ? '금액 모름' : c.amount ? signed(c.amount, fmt.man) : '금액 그대로'), h('small', c.days == null ? '날수 모름' : c.days ? signed(c.days, day) : '날짜 그대로')), badge(KIND[c.state], lab(STATE, c.state)),
    h('div.row', c.state !== 'no' && btn('합의서', () => paper(c), { icon: 'sheet' }), btn('', () => edit(c), { icon: 'edit', kind: 'ghost', title: c.what + ' 고치기' })));
  return [
    h('section', h('p.t-lead', '바꾸는 건 말로 하지 마. 적고, 합의서에 서명하고, 그다음에 시작해.'), h('div.row.t-cact', btn('바뀐 공사 적기', () => edit(), { icon: 'plus', kind: 'primary' }), list.length > 0 && btn('CSV 저장', table, { icon: 'down' })),
      list.length > 0 ? [h('div.t-csum', h('div', h('span', '승인된 돈'), h('strong', sum.amount ? signed(sum.amount, fmt.man) : '0원')), h('div', h('span', '승인된 날수'), h('strong', signed(sum.days, day))), h('div', h('span', '물어보는 중'), h('strong', wait.count + '건'))),
        h('p.t-cap', `승인된 ${sum.count}건만 합계에 들어가.${wait.amount ? ` 물어보는 중인 것을 승인하면 ${signed(wait.amount, fmt.man)} 더 바뀌어.` : ''}${wait.unknown ? ` 금액을 아직 모르는 게 ${wait.unknown}건이야.` : ''}`), h('ul.t-changes', list.map(row))]
        : h('div.t-empty', h('p', '아직 없어. 창을 키우거나, 콘센트를 더하거나, 땅에서 바위가 나오면 여기 적어.'), h('p', '업체가 "나중에 정산해요"라고 하면 그 자리에서 적고 금액부터 물어봐.'))),
    h('section', h('h2', '시작하기 전에'), h('ul.t-list', h('li', h('b', '도면이 바뀌어? '), '건축사에게 먼저 전화해. 위치, 면적, 높이가 바뀌면 신고가 필요할 수 있어.'), h('li', h('b', '금액을 몰라? '), '업체에 항목별 금액을 글로 받아. 받기 전에는 시작하지 마.'), h('li', h('b', '줄어드는 것도 적어. '), '빼기로 한 일은 돈도 빼야 해.')))
  ];
}
