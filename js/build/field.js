// 현장 모드: 한 번에 하나씩, 큰 글씨. 안전 → 순서 → 검측 → 끝
import { h, btn, note, badge } from '../core/ui.js';
import { arr, progress, qtyText, stepItems } from './logic.js';
import { figure, inspectRow } from './parts.js';

export function openField({ man, name, svg, items, ext, warn, setStep, onMark, onMemo }) {
  const pages = [man.safety.length && { kind: 'safety' }, ...man.steps.map(s => ({ kind: 'step', s })), ...man.inspect.map(q => ({ kind: 'insp', q })), { kind: 'end' }].filter(Boolean);
  const e0 = ext(), first = pages.findIndex(p => p.kind === 'step' ? !e0.steps[p.s.key] : p.kind === 'insp' ? !e0.insp[p.q.key]?.r : p.kind === 'end');
  let i = progress(man, e0).started ? first : 0, lock = null;
  return new Promise(res => {
    const bar = h('i'), where = h('span.wh'), page = h('div.pg', { tabIndex: -1 }), foot = h('footer');
    const d = h('dialog.v-build.b-field', { 'aria-label': `${name} 현장 모드` }, h('header', h('b', name), where, btn('', () => d.close(), { icon: 'x', kind: 'ghost', title: '현장 모드 닫기' })), h('div.pbar', bar), page, foot);
    const move = n => { page.querySelector('.memo')?.blur(); i = Math.max(0, Math.min(pages.length - 1, i + n)); draw(); page.scrollTop = 0; page.focus(); };
    function draw() {
      const p = pages[i], e = ext(), n = pages.filter(x => x.kind === p.kind), at = n.indexOf(p) + 1;
      where.textContent = p.kind === 'step' ? `순서 ${at}/${n.length}` : p.kind === 'insp' ? `검측 ${at}/${n.length}` : p.kind === 'safety' ? '시작 전' : '끝'; bar.style.width = i / (pages.length - 1) * 100 + '%';
      const bad = progress(man, e).criticalFails; let next = btn('다음', () => move(1), { icon: 'right', kind: 'primary' });
      if (p.kind === 'safety') { page.replaceChildren(warn.length ? note('fail', h('b', '앞 단계 불합격이 남았어. '), warn.join(', ')) : '', h('h2', '다치지 않기'), h('ul.big', man.safety.map(s => h('li', s)))); next = btn('읽었어, 시작', () => move(1), { kind: 'primary' }); }
      else if (p.kind === 'step') { const s = p.s, done = e.steps[s.key], mine = stepItems(s, items);
        page.replaceChildren(h('h2', s.title, done && [' ', badge('ok', '했어')]), h('p', s.how), arr(s.spec).length ? h('ul.big.spec', arr(s.spec).map(x => h('li', x))) : '', figure(svg[s.svg]) || '',
          mine.length ? h('p.mine', h('b', '우리 집 자재 '), mine.map(x => `${x.name} ${qtyText(x)}`).join(', ')) : '', s.mistake ? h('p', h('b', '흔한 실수 '), s.mistake) : '', s.stop ? note('fail', h('b', '멈출 때 '), s.stop) : '', s.tip ? h('p', h('b', '요령 '), s.tip) : '');
        next = done ? next : btn('했어, 다음', () => { setStep(s.key, true); move(1); }, { icon: 'check', kind: 'primary' }); }
      else if (p.kind === 'insp') { const q = p.q, r = e.insp[q.key], act = (k, v) => { page.querySelector('.memo')?.blur(); onMark(k, v); draw(); page.querySelector(`[data-r=${v}]`)?.focus(); };
        page.replaceChildren(inspectRow(q, r, act, onMemo), q.critical && r?.r === 'fail' ? note('fail', h('b', '여기서 멈춰. '), '고치고 다시 재서 합격일 때 덮어. 감리자에게도 알려.') : ''); if (!r?.r) next = btn('나중에 볼게', () => move(1), { icon: 'right' }); }
      else { const pr = progress(man, e); page.replaceChildren(h('h2', bad.length ? '아직 넘어가지 마' : pr.pct === 100 ? `${name} 끝` : '남은 게 있어'), h('p', `순서 ${pr.done}/${man.steps.length}, 검측 합격 ${pr.passed}/${man.inspect.length}`),
          bad.length ? note('fail', '필수 불합격: ' + bad.map(q => q.q).join(', ')) : '', pr.openCritical.length ? note('warn', '안 본 필수 검측: ' + pr.openCritical.map(q => q.q).join(', ')) : ''); next = btn('닫기', () => d.close(), { kind: 'primary' }); }
      foot.replaceChildren(btn('이전', () => move(-1), { icon: 'left', disabled: i === 0 }), next);
    }
    d.addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === 'ArrowRight' && i < pages.length - 1) move(1); if (e.key === 'ArrowLeft') move(-1); });
    d.addEventListener('close', () => { page.querySelector('.memo')?.blur(); lock?.release?.().catch(() => {}); d.remove(); res(); });
    document.body.append(d); draw(); d.showModal(); page.focus();
    navigator.wakeLock?.request('screen').then(l => { d.isConnected ? lock = l : l.release(); }).catch(() => {}); // 되면 화면 안 꺼지게
  });
}
