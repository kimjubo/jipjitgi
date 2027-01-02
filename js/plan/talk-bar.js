// 그림판 아래 늘 보이는 '말로 고치기' 한 줄. 알아듣고 고치는 일은 talk.js, 여기는 입력·결과·되돌리기만.
import { h, btn } from '../core/ui.js';
import { clone, addFloor } from './geom.js';
import { isComplex } from '../data/uses.js';
import { EXAMPLES, EXAMPLES_BUILDING, editByText, runCommands, askCommands } from './talk.js';
const hasAI = () => typeof window.claude?.use === 'function';

/** ctx = 평면 화면의 ctx. → {el, stop()} */
export function talkBar({ S, store, commit, stage, say, redraw }) {
  let dead = false, ctl = null, mark = null; // mark: 말로 고친 직후의 집. 그 뒤 손을 대면 되돌리기 단추를 거둔다
  const input = h('input', { id: 'pl-talk', type: 'text', maxlength: 200, autocomplete: 'off', enterkeyhint: 'send', placeholder: '말로 고치기. 예: 주방 1m 넓혀 줘', 'aria-label': '말로 고치기' }), out = h('div.tk-out', { role: 'status' });
  const chip = (t, on) => h('button.tk-chip', { type: 'button', onclick: on }, t);
  const ex = h('div.tk-ex', { role: 'group', 'aria-label': '이렇게 말해 봐', onpointerdown: e => e.preventDefault() }); // 누르는 동안 입력칸 초점을 지켜야 예시가 안 사라진다
  const hints = () => ex.replaceChildren(...(isComplex(store.project) ? EXAMPLES_BUILDING : EXAMPLES).map(t => chip(t, () => { input.value = t; send(); })));
  const idle = () => { mark = null; out.replaceChildren(); };
  const line = (cls, L) => L.length ? h('p.' + cls, L.join('. ').replace(/\.\.+/g, '.')) : '';
  async function floors(target) {
    const onDone = v => { S.floor = v?.floor ?? store.project.house.floors.length - 1; S.sel = null; redraw(); stage.fit(); out.replaceChildren(h('p.ok', `${S.floor + 1}층을 올렸어`), undoBtn()); mark = store.project.house; };
    out.replaceChildren(h('p', '위층 올리기 창을 열었어')); let m = null; try { m = await import('./upstairs-dialog.js'); } catch (e) { console.warn('위층 올리기 창 없음', e.message); } if (dead) return;
    if (m?.openUpstairs) return m.openUpstairs({ store, commit, onDone, target: target || undefined }); commit('층 추가', f => { addFloor(f, 'small'); }); onDone();
  }
  const undoBtn = () => btn('되돌리기', () => { store.undo(); idle(); input.focus({ preventScroll: true }); }, { icon: 'undo' });
  function show(o, text, ai) {
    if (o.action === 'undo') { const l = store.undo(); idle(); return say(l ? '되돌림: ' + l : '되돌릴 게 없어'); }
    if (o.ok) {
      if (o.focus) { S.floor = o.focus[0]; S.sel = { kind: 'room', id: o.focus[1] }; } else S.sel = null; S.place = null; S.ghost = null; if (S.mode === 'wall') S.mode = 'select';
      commit('말로 고치기: ' + text.slice(0, 30), (_, p) => { p.house = clone(o.project.house); }); mark = store.project.house; if (o.whole) stage.fit(); else if (o.focus) stage.show?.(o.focus[1]); input.value = '';
    }
    if (o.action === 'upstairs') return floors(o.target);
    out.replaceChildren(...[h('div.tk-msg', !!o.heard?.length && line('mute', o.heard), line('ok', o.done), line('no', o.miss), line('mute', o.notes.map(t => '살펴볼 것: ' + t)),
      o.ask && h('div.tk-ask', h('b', o.ask.text), o.ask.options.map(v => chip(v.label, () => show(runCommands(store.project, [v.cmd], { at: S.floor }), text))))),
      h('div.tk-act', o.ok && undoBtn(), !ai && !o.ask && o.unread?.length && hasAI() ? btn('AI로 다시 읽기', () => again(o.unread.join(', '))) : null, !ai && !o.ask && o.unread?.length && hasAI() ? h('span.mute', '누르면 네 Claude 사용량을 써') : null)].filter(Boolean));
    if (o.ok) input.focus({ preventScroll: true }); 
  }
  async function again(text) {
    ctl?.abort(); const my = ctl = new AbortController(), old = [...out.childNodes]; out.replaceChildren(h('p', 'AI가 읽는 중'), h('div.tk-act', btn('그만', () => { my.abort(); out.replaceChildren(...old); })));
    try {
      const sample = await window.claude.use('sample'), cmds = sample ? await askCommands(sample, store.project, text, my.signal) : []; if (dead || my.signal.aborted) return;
      if (!cmds.length) { out.replaceChildren(...old.filter(e => !e.matches?.('.tk-act')), h('p.no', 'AI도 고칠 수 있는 말로 못 바꿨어. 방 이름과 할 일을 같이 말해 줘')); return; }
      show(runCommands(store.project, cmds, { at: S.floor, sel: S.sel?.kind === 'room' ? S.sel.id : undefined }), text, true);
    } catch (e) { if (dead || my.signal.aborted) return; console.warn('AI로 읽기 실패', e); out.replaceChildren(...old.filter(e => !e.matches?.('.tk-act')), h('p.no', 'AI에 연결이 안 됐어. 규칙으로 알아들은 데까지만 했어')); }
  }
  function send() {
    const t = input.value.trim(); if (!t) return input.focus(); ctl?.abort();
    show(editByText(store.project, t, { at: S.floor, sel: S.sel?.kind === 'room' ? S.sel.id : undefined }), t);
  }
  const el = h('form.talk', { onsubmit: e => { e.preventDefault(); if (!e.isComposing) send(); } }, h('div.tk-in', input, h('button.btn.primary', { type: 'submit' }, '고치기')), ex, out); input.addEventListener('focus', hints); hints(); idle();
  const off = store.subscribe((p, why) => { if (mark && !String(why).startsWith('ext:') && p.house !== mark) setTimeout(() => { if (!dead && mark && store.project.house !== mark) idle(); }, 0); });
  return { el, stop() { dead = true; ctl?.abort(); off(); } };
}
