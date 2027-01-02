// 물어보기: 큰 물음 칸 하나. 치면 질문·용어·서비스를 한꺼번에 찾고, AI가 되는 곳이면 그대로 물어본다
import { h, icon, btn, pageHead, modal, group, row } from '../core/ui.js';
import { GLOSSARY, CATS, searchTerms, norm, GLOSSARY_AS_OF } from '../data/glossary.js';
import { FAQ, FAQ_GROUPS } from '../ask/faq.js';
import { SERVICES, SERVICE_GROUPS, SERVICES_AS_OF } from '../data/services.js';
import { LAWS } from '../data/laws.js';
import { link } from '../ask/markdown.js';
import { mountChat } from '../ask/chat.js';
import { NAV } from '../app.js';
import { isComplex } from '../data/uses.js';

const VIEW = Object.fromEntries(NAV.flatMap(g => g[1]).map(([id, l]) => [id, l])), IDX = [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎA'], law = Object.fromEntries(LAWS.map(l => [l.id, l]));
const FAQ_KEY = new Map(FAQ.map(f => [f.id, norm(f.q + f.a + f.more)]));

/** 첫 화면에 꺼내 두는 질문. 여러 집·가게 건물은 앞의 셋이 바뀐다 */
const PICK = ['order', 'report', 'cost', 'self', 'howlong', 'pay'], PICK_MANY = ['selfmulti', 'kind', 'parkmulti', 'order', 'cost', 'pay'];

export function mount(root, ctx) {
  const { store } = ctx, hasAI = typeof window.claude?.use === 'function';
  let view = 'home', ai = hasAI ? 'wait' : 'off', q = '', cat = '', chat = null, dead = false; // view: home / faq / terms / svc / chat
  const list = h('div.out'), chatBox = h('div.chat'), ask = h('div.ask');
  const search = h('input', { id: 'askfind', type: 'search', autocomplete: 'off', 'aria-label': '물어볼 말', value: q, oninput: e => { q = e.target.value; drawList(); drawAsk(); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing && ai === 'on' && view === 'home') { e.preventDefault(); send(); } } });
  const pick = h('select', { id: 'askcat', 'aria-label': '분야', onchange: e => { cat = e.target.value; drawList(); } }, h('option', { value: '' }, '모든 분야'), CATS.map(([id, l]) => h('option', { value: id }, l)));
  const words = () => q.trim().split(/\s+/).map(norm).filter(Boolean), head = t => h('div.back', btn(t, () => go('home'), { icon: 'left', kind: 'ghost' }));
  const faqHits = () => { const w = words(); return FAQ.filter(f => w.every(x => FAQ_KEY.get(f.id).includes(x))); };
  const svcHits = () => { const w = words(); return SERVICES.filter(s => w.every(x => norm([s.name, s.by, s.what, s.when, s.warn].join(' ')).includes(x))); };
  const go = (v, keep) => { view = v; if (!keep) { q = cat = ''; search.value = pick.value = ''; } draw(); window.scrollTo(0, 0); };
  const clear = () => { q = cat = ''; search.value = pick.value = ''; drawList(); drawAsk(); search.focus(); };
  const toChat = text => { go('chat'); if (text) chat.ask(text); }, send = () => q.trim() ? toChat(q.trim()) : search.focus();
  const toView = id => VIEW[id] && btn(`${VIEW[id]} 화면으로`, () => ctx.go(id), { icon: 'right' });
  const more = t => ai === 'on' && btn('AI에게 더 묻기', () => { go('chat'); chat.prefill(t); }, { icon: 'chat', kind: 'ghost' });
  const empty = (msg, ...acts) => h('div.empty', h('p', msg), h('div.row', acts, btn('찾은 말 지우기', clear)));

  /* ---------- 답 조각 ---------- */
  function faqBody(f) {
    return h('div.body', h('p.concl', f.a), h('p', f.more),
      f.laws.length > 0 && h('div.basis', h('span', '근거'), f.laws.map(id => h('button.word', { type: 'button', title: '법 찾아보기에서 열기', onclick: () => { store.setExt('law', o => { o.open = id; }); ctx.go('law'); } }, `${law[id].law} ${law[id].article}`))),
      f.src && h('div.basis', h('span', '확인한 곳'), f.src.map(s => link(s.url, s.title))), f.base && h('p.base', f.base), h('div.row', toView(f.go), more(f.q)));
  }
  function termBody(g) {
    return h('div.body', h('p', g.more), g.slang.length > 0 && h('p.slang', h('b', g.cat === 'site' ? '같은 말 ' : '현장·다른 말 '), g.slang.join(', ')), h('div.row', toView(g.view), more(`${g.term}이(가) 내 집에서는 어떻게 되는지 알려 줘`)));
  }
  const qa = (f, open) => h('details.qa', { open: open || null }, h('summary', h('span', f.q), icon('chev', 16)), faqBody(f));
  function term(g, open) { const k = norm(q), s = k && !g._t.includes(k) && g.slang.find((x, i) => g._s[i].includes(k) || g._sc[i].includes(k)); return h('details.term', { open: open || null }, h('summary', h('span', h('b', g.term), s && h('small', `현장말 ${s}`), h('span.easy', g.easy)), icon('chev', 16)), termBody(g)); }
  const service = s => h('article', { class: s.off ? 'off' : null }, h('h3', s.name, s.by !== s.name && h('small', s.by), s.off && h('span.badge.warn', '중단')), h('p', s.what), h('dl', h('dt', '언제'), h('dd', s.when), h('dt', '비용'), h('dd', s.cost)), s.warn && h('p.base', s.warn), h('div.go', s.links.map(([u, t]) => link(u, t)), !s.home && h('span.base', '공식 홈페이지는 못 찾았어')));
  const box = (title, xs, foot) => h('section.group', title && h('h2', title), h('div.rows', xs), foot);

  /* ---------- 첫 화면 ---------- */
  function drawAsk() {
    ask.replaceChildren(...(ai === 'on' ? [btn('AI에게 묻기', send, { kind: 'primary' }), h('p', 'AI 답은 틀릴 수 있어. 물을 때만 네 Claude 사용량을 써.')] : [h('p', { role: 'status' }, ai === 'wait' ? 'AI 연결을 확인하는 중. 길면 1분 걸려. 아래 답은 바로 볼 수 있어.' : '여기서는 AI 상담이 안 돼. 아래 답에서 찾아 줄게.')]));
  }
  function drawHome() {
    if (!q.trim()) return list.replaceChildren(...[chat?.size() > 0 && group(null, [row({ title: '하던 이야기 이어서', sub: 'AI 상담', icon: 'chat', onclick: () => toChat() })]),
      box('자주 묻는 것', [...(isComplex(store.project) ? PICK_MANY : PICK).map(id => FAQ.find(f => f.id === id)).filter(Boolean).map(f => qa(f)), row({ title: '질문 모두 보기', value: FAQ.length, onclick: () => go('faq') })]),
      group('더 찾아보기', [row({ title: '용어사전', sub: '현장에서 처음 듣는 말', icon: 'book', value: GLOSSARY.length, onclick: () => go('terms') }), row({ title: '관련 서비스', sub: '이어서 쓸 만한 한국 사이트', icon: 'folder', value: SERVICES.length, onclick: () => go('svc') })])].filter(Boolean));
    const f = faqHits(), t = searchTerms(q), s = svcHits(), one = f.length + t.length <= 2, all = (n, max, v) => n > max && row({ title: `${n}개 모두 보기`, onclick: () => go(v, true) });
    list.replaceChildren(...(f.length + t.length + s.length ? [f.length > 0 && box('질문', [...f.slice(0, 5).map(x => qa(x, one)), all(f.length, 5, 'faq')].filter(Boolean)), t.length > 0 && box('용어', [...t.slice(0, 5).map(x => term(x, one)), all(t.length, 5, 'terms')].filter(Boolean)), s.length > 0 && group('서비스', [row({ title: `${s.length}곳 보기`, sub: s.slice(0, 3).map(x => x.name).join(', '), onclick: () => go('svc', true) })])].filter(Boolean)
      : [empty(`"${q.trim()}"은(는) 아직 없어. 짧은 낱말로 다시 쳐 봐.`)]));
  }

  /* ---------- 안쪽 화면 ---------- */
  function drawFaq() {
    const hits = faqHits(), few = q.trim() && hits.length <= 3;
    list.replaceChildren(...(hits.length ? FAQ_GROUPS.map(([id, name]) => [name, hits.filter(f => f.group === id)]).filter(g => g[1].length).map(([name, fs]) => box(name, fs.map(f => qa(f, few)))) : [empty(`"${q.trim()}"이(가) 들어간 질문은 없어.`, searchTerms(q).length > 0 && btn('용어사전에서 보기', () => go('terms', true)), more(q.trim()))]));
  }
  function drawTerms() {
    const hits = searchTerms(q, cat), k = norm(q);
    if (!hits.length) return list.replaceChildren(empty(`"${q.trim()}"은(는) 아직 없는 말이야. 비슷한 소리로 다시 쳐 보거나 분야를 넓혀.`, more(`현장에서 "${q.trim()}"이(가) 무슨 뜻이야?`)));
    if (k) return list.replaceChildren(box(null, hits.map(g => term(g, hits.length <= 3))));
    const groups = IDX.map(c => [c, hits.filter(g => g.idx === c)]).filter(g => g[1].length);
    list.replaceChildren(h('div.idx', { role: 'group', 'aria-label': '첫소리로 가기' }, groups.map(([c]) => h('button', { type: 'button', onclick: () => { const t = list.querySelector(`[data-i="${c}"]`); t.scrollIntoView({ block: 'start' }); t.focus({ preventScroll: true }); } }, c))),
      ...groups.map(([c, gs]) => h('section.group', h('h2', { dataset: { i: c }, tabIndex: -1 }, c), h('div.rows', gs.map(g => term(g))))), h('p.foot', `법에 나오는 숫자는 ${GLOSSARY_AS_OF.replaceAll('-', '.')}에 확인했어. 두께와 간격은 흔히 쓰는 기준값이라 네 도면이 먼저야. 현장말은 동네와 사람마다 조금씩 달라.`));
  }
  function drawSvc() {
    const hits = svcHits();
    list.replaceChildren(...(hits.length ? SERVICE_GROUPS.map(([id, n]) => [n, hits.filter(s => s.group === id)]).filter(g => g[1].length).map(([n, l]) => h('section.group.svc', h('h2', n), h('div.rows', l.map(service)))) : [empty(`"${q.trim()}"이(가) 들어간 서비스는 없어.`)]),
      h('p.foot', `홈페이지와 기사에서 본 내용이야. 써 보고 권하는 것도, 광고도, 보증도 아니야. ${SERVICES_AS_OF.replaceAll('-', '.')}에 확인했고 주소와 값은 바뀔 수 있어. 땅 주소나 연락처를 넣기 전에 그 사이트의 개인정보 안내를 읽어.`));
  }
  const openTerm = g => modal({ title: g.term, body: h('div.v-ask', h('p.concl', g.easy), h('p', g.more), g.slang.length > 0 && h('p.slang', h('b', '다른 말 '), g.slang.join(', '))) });
  const INNER = { faq: ['자주 묻는 것', '예: 정화조, 취득세'], terms: ['용어사전', '예: 공구리, 결로, ㄱㅍㅇ'], svc: ['관련 서비스', '예: 견적, 도면'] };
  function drawList() { ({ home: drawHome, faq: drawFaq, terms: drawTerms, svc: drawSvc })[view]?.(); }
  function draw() {
    search.placeholder = view === 'home' ? '뭐가 궁금해?' : INNER[view]?.[1] || '';
    const find = h('div.find', icon('search', 22), search);
    if (view === 'chat') root.replaceChildren(h('div.back', btn('물어보기', () => go('home'), { icon: 'left', kind: 'ghost' }), chat.more), chatBox);
    else if (view === 'home') { root.replaceChildren(pageHead('물어보기', null), find, ask, list); drawAsk(); }
    else root.replaceChildren(head('물어보기'), h('h1', INNER[view][0]), h('div.tools', find, view === 'terms' && pick), list);
    drawList();
  }

  draw();
  if (hasAI) Promise.resolve().then(() => window.claude.use('sample')).catch(e => { console.warn('AI 연결 안 됨', e); return null; }).then(sample => {
    if (dead) return; ai = sample ? 'on' : 'off';
    if (sample) { chatBox.append(h('p.caution', 'AI 답은 틀릴 수 있어. 접수하거나 돈을 쓰기 전에 건축사와 시·군에 확인해.')); chat = mountChat(chatBox, ctx, { sample, openTerm }); }
    drawAsk(); if (!list.contains(document.activeElement) && !list.querySelector('details[open]')) drawList();
  });
  const off = store.subscribe((_, why) => chat?.refresh(why));
  return () => { dead = true; off(); chat?.stop(); };
}
