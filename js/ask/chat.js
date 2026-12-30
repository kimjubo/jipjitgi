// AI 대화 칸. 누를 때만 AI를 부른다. 대화는 프로젝트 저장칸 ext.ask.log에 남는다.
import { h, icon, btn, toast, confirmBox, modal, note } from '../core/ui.js';
import { copy } from '../core/files.js';
import { render, link } from './markdown.js';
import { facts, briefing, quickQuestions, scrubber } from './brief.js';
import { termsIn } from '../data/glossary.js';

const INIT = { log: [] }, KEEP = 40, SEND = 10, MAXLEN = 20000;
const wait = { rate_limited: '지금 요청이 많아서 막혔어. 1~2분 뒤에 다시 눌러.', not_granted: 'AI 사용이 허용되지 않았어. 다시 묻기를 누르고 뜨는 창에서 허용하면 답할 수 있어.' };

/** mountChat(root, ctx, {sample, openTerm}) → {ask(text), prefill(text), refresh(why), stop()} */
export function mountChat(root, ctx, { sample, openTerm }) {
  const { store } = ctx, log = () => store.ext('ask', INIT).log, write = fn => store.setExt('ask', o => { fn(o); o.log = o.log.slice(-KEEP); }, INIT);
  let busy = null, f = null, dead = false, house = store.project.meta.createdAt, failed = '';
  const feed = h('div.feed'), chips = h('div.chips'), live = h('p.live', { role: 'status' }), actions = h('div.row.sub');
  const input = h('textarea', { id: 'askq', rows: 1, maxLength: 2000, placeholder: '예: 욕실 방수는 몇 번 해?', oninput: grow, onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { e.preventDefault(); submit(); } } });
  const send = btn('묻기', () => busy ? stop() : submit(), { kind: 'primary' });
  root.append(feed, chips, h('div.composer', h('label', { htmlFor: 'askq' }, '궁금한 것'), h('div.box', input, send), live), actions); // 입력칸만 화면 아래에 붙는다

  function grow() { input.style.height = 'auto'; input.style.height = Math.min(200, input.scrollHeight + 2) + 'px'; }
  function submit() { const q = input.value.trim(); if (!q) { input.focus(); return toast('물어볼 말을 적어'); } if (busy) return; input.value = ''; grow(); ask(q); }
  function stop() { busy?.ctl.abort(); }

  function user(t) { return h('div.me', h('p', t)); }
  function answer(e, last) {
    const src = (e.src || []).filter(s => /^https:\/\//.test(s.url)), words = e.t ? termsIn(e.t) : [];
    return h('article.ai', h('div.md', render(e.t)), e.cut && h('p.cut', e.cut === 'stop' ? '여기서 멈췄어.' : '답이 길어서 잘렸어.', last && !busy && btn('이어서 답하기', () => ask('방금 답을 끊긴 곳부터 이어서 써 줘'))),
      src.length > 0 && h('details.src', h('summary', `찾아본 곳 ${src.length}개`), h('ul', src.map(s => h('li', link(s.url, s.title || s.url))))),
      words.length > 0 && h('div.words', h('span', '나온 용어'), words.map(g => h('button.word', { type: 'button', onclick: () => openTerm(g) }, g.term))),
      h('div.row.sub', btn('복사', () => copy(e.t), { icon: 'copy', kind: 'ghost' }), last && !busy && btn('다시 답하기', () => redo(), { icon: 'redo', kind: 'ghost' })));
  }
  function draw() {
    const L = log(); feed.replaceChildren(...(L.length ? L.map((e, i) => e.r === 'u' ? user(e.t) : answer(e, i === L.length - 1)) : [h('div.hello', h('h2', '지금 그린 집을 놓고 물어봐'), h('p', '면적, 방 크기, 규칙 판정, 다음 할 일을 AI가 알고 답해.'))]));
    if (busy) feed.append(busy.el); else if (L.at(-1)?.r === 'u') feed.append(h('div.retry', h('p', failed || '이 질문은 아직 답이 없어.'), btn('다시 묻기', () => redo(), { kind: 'primary' })));
    drawTools();
  }
  function drawTools() {
    const any = log().length > 0;
    send.replaceChildren(busy ? '중지' : '묻기'); send.classList.toggle('primary', !busy);
    chips.replaceChildren(...(busy || !f ? [] : quickQuestions(f).map(([q, k]) => h('button.chip' + (k ? '.' + k : ''), { type: 'button', onclick: () => ask(q) }, k && icon('warn', 16), q))));
    actions.replaceChildren(btn('보내는 내용 보기', preview, { icon: 'eye', kind: 'ghost' }), any && btn('대화 복사', () => copy(log().map(e => (e.r === 'u' ? '물음: ' : '답: ') + e.t).join('\n\n')), { icon: 'copy', kind: 'ghost' }) || '', any && !busy && btn('대화 지우기', wipe, { icon: 'trash', kind: 'ghost' }) || '');
  }
  async function wipe() { if (await confirmBox('대화를 지울까', '물어본 말과 답이 모두 사라져. 되돌릴 수 없어.', '지우기')) { failed = ''; write(o => { o.log = []; }); draw(); input.focus(); } }
  async function preview() {
    f = await facts(store.project, store.derived); const clean = scrubber(store.project);
    modal({ title: 'AI에게 보내는 내용', wide: true, body: h('div.v-ask', note('info', '묻기를 누르면 이 글과 최근 대화, 질문이 같이 가. 집 이름, 주소, 소유자는 뺐어. 질문 칸에 직접 쓴 이름은 못 거를 수 있으니 적지 마.'), h('pre.brief', clean(briefing(store.project, store.derived, f, input.value)))) });
  }

  /** 저장된 대화 → AI에 보낼 순서. 번갈아 나오게 정리하고 첫 말 앞에 지침과 집 정보를 붙인다. */
  function messages(q) {
    const clean = scrubber(store.project), out = [];
    for (const e of log().slice(-SEND)) { const role = e.r === 'u' ? 'user' : 'assistant'; if (!e.t || (!out.length && role === 'assistant')) continue; if (out.at(-1)?.role === role) out.pop(); out.push({ role, content: clean(e.t) }); }
    out[0].content = clean(briefing(store.project, store.derived, f, q)) + `\n\n[질문]\n${out[0].content}`; return out;
  }
  function redo() { if (busy) return; const L = log(), q = L.findLast(e => e.r === 'u')?.t; if (!q) return; write(o => { if (o.log.at(-1)?.r === 'a') o.log.pop(); }); go(q); }
  function ask(q) { if (busy) return toast('지금 답이 끝난 뒤에 물어봐'); write(o => { if (o.log.at(-1)?.r === 'u') o.log.pop(); o.log.push({ r: 'u', t: q, at: Date.now() }); }); go(q); }

  async function go(q) {
    const ctl = new AbortController(), md = h('div.md'), el = h('article.ai', md), me = busy = { ctl, el }; let text = '', frame = 0; failed = '';
    md.append(h('p.think', '집 정보를 읽고 답을 쓰는 중')); live.textContent = '답을 쓰는 중. 1분쯤 걸릴 수 있어.'; draw(); feed.lastElementChild.previousElementSibling?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
    const paint = () => { frame = 0; if (busy === me && text) md.replaceChildren(render(text)); };
    const keep = (extra = {}) => { if (me.dropped || !text.trim()) return; write(o => { o.log.push({ r: 'a', t: text.slice(0, MAXLEN), at: Date.now(), ...extra }); }); };
    try {
      f = await facts(store.project, store.derived);
      let web = false; try { web = (await sample.limits?.())?.webSearch === true; } catch (e) { console.warn(e); }
      if (ctl.signal.aborted) throw new DOMException('중지', 'AbortError');
      const r = await sample(messages(q), { signal: ctl.signal, cache: false, ...(web ? { webSearch: true } : {}), onText: ({ text: t }) => { text = t; frame ||= requestAnimationFrame(paint); } });
      text = r?.text || text; if (!text.trim()) throw Object.assign(new Error('빈 답'), { code: 'empty' });
      const src = []; for (const s of r?.sources || []) if (s?.url && !src.some(x => x.url === s.url)) src.push({ url: String(s.url), title: String(s.title || '').slice(0, 160) });
      keep({ ...(src.length ? { src: src.slice(0, 12) } : {}), ...(r?.truncated ? { cut: 'long' } : {}) }); live.textContent = '답 완료';
    } catch (e) {
      if (ctl.signal.aborted || e?.name === 'AbortError' || e?.code === 'aborted') { keep({ cut: 'stop' }); failed = '멈췄어.'; live.textContent = '멈췄어'; }
      else { console.warn('AI 답변 실패', e); keep({ cut: 'stop' }); failed = wait[e?.code] || '답을 못 받았어. 연결을 확인하고 다시 물어봐.'; live.textContent = failed; }
    } finally { cancelAnimationFrame(frame); if (busy === me) busy = null; if (!dead) draw(); }
  }

  async function refresh(why) {
    if (why === 'ext:ask') return;
    if (store.project.meta.createdAt !== house) { house = store.project.meta.createdAt; if (busy) { busy.dropped = true; busy.ctl.abort(); busy = null; } live.textContent = ''; failed = ''; }
    const next = await facts(store.project, store.derived); if (dead) return; f = next;
    if (!String(why).startsWith('ext:') && !busy) draw(); else drawTools();
  }
  draw(); refresh('ext:');
  return { ask, refresh, prefill(t) { input.value = t; grow(); input.focus(); }, stop() { dead = true; stop(); } };
}
