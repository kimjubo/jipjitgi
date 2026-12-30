// 물어보기: AI 대화(될 때만) + 자주 묻는 질문 + 용어사전
import { h, btn, pageHead, segmented, modal } from '../core/ui.js';
import { GLOSSARY, CATS, searchTerms, norm, GLOSSARY_AS_OF } from '../data/glossary.js';
import { FAQ, FAQ_GROUPS } from '../ask/faq.js';
import { SERVICES, SERVICE_GROUPS, SERVICES_AS_OF } from '../data/services.js';
import { LAWS } from '../data/laws.js';
import { link } from '../ask/markdown.js';
import { mountChat } from '../ask/chat.js';
import { NAV } from '../app.js';

const VIEW = Object.fromEntries(NAV.flatMap(g => g[1]).map(([id, l]) => [id, l])), IDX = [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎA'], law = Object.fromEntries(LAWS.map(l => [l.id, l]));
const FAQ_KEY = new Map(FAQ.map(f => [f.id, norm(f.q + f.a + f.more)]));

export function mount(root, ctx) {
  const { store } = ctx, hasAI = typeof window.claude?.use === 'function';
  let tab = hasAI ? 'chat' : 'faq', ai = hasAI ? 'wait' : 'off', q = '', cat = '', chat = null, dead = false;

  const seg = h('div.tabs'), panel = { chat: h('div.chat'), faq: h('div.faq'), terms: h('div.terms'), svc: h('div.svc') };
  const search = h('input', { id: 'askfind', type: 'search', autocomplete: 'off', placeholder: '예: 공구리, 결로, ㄱㅍㅇ', oninput: e => { q = e.target.value; drawSeg(); drawList(); } });
  const pick = h('select', { id: 'askcat', onchange: e => { cat = e.target.value; drawList(); drawSeg(); } }, h('option', { value: '' }, '모든 분야'), CATS.map(([id, l]) => h('option', { value: id }, l)));
  const catField = h('div.field.cat', h('label', { htmlFor: 'askcat' }, '분야'), pick);
  const tools = h('div.tools', h('div.field.find', h('label', { htmlFor: 'askfind' }, '찾기'), search), catField);
  root.append(pageHead('물어보기', '집짓다 막히면 여기서 풀어. 현장에서 처음 듣는 말도 찾아봐.'), seg, tools, panel.chat, panel.faq, panel.terms, panel.svc);

  const faqHits = () => { const w = q.trim().split(/\s+/).map(norm).filter(Boolean); return FAQ.filter(f => w.every(x => FAQ_KEY.get(f.id).includes(x))); };
  const svcHits = () => { const w = q.trim().split(/\s+/).map(norm).filter(Boolean); return SERVICES.filter(s => w.every(x => norm([s.name, s.by, s.what, s.when, s.warn].join(' ')).includes(x))); };
  function drawSvc() {
    const hits = svcHits(); panel.svc.replaceChildren(h('p.lead', '이 앱과 비슷하거나 이어서 쓸 만한 한국 서비스야. 써 보고 권하는 게 아니라 홈페이지와 기사에서 확인한 내용이고, 광고도 보증도 아니야.'),
      ...(hits.length ? SERVICE_GROUPS.map(([id, n]) => [n, hits.filter(s => s.group === id)]).filter(g => g[1].length).map(([n, l]) => h('section', h('h2', n), h('div', l.map(s => h('article', { class: s.off ? 'off' : null }, h('h3', s.name, s.by !== s.name && h('small', s.by), s.off && h('span.badge.warn', '중단')), h('p', s.what), h('dl', h('dt', '언제'), h('dd', s.when), h('dt', '비용'), h('dd', s.cost)), s.warn && h('p.base', s.warn), h('div.go', s.links.map(([u, t]) => link(u, t)), !s.home && h('span.base', '공식 홈페이지는 못 찾았어'))))))) : [h('div.empty', h('p', `"${q.trim()}"이(가) 들어간 서비스는 없어.`), h('div.row', btn('검색 지우기', clear)))]),
      h('p.foot', `${SERVICES_AS_OF.replaceAll('-', '.')}에 확인했어. 주소와 값은 바뀔 수 있어. 땅 주소나 연락처를 넣기 전에 그 사이트의 개인정보 안내를 읽어.`));
  }
  function drawSeg() {
    const on = seg.contains(document.activeElement), n = q.trim() ? [faqHits().length, searchTerms(q, cat).length] : [FAQ.length, searchTerms('', cat).length]; n.push(svcHits().length);
    seg.replaceChildren(segmented([...(ai === 'off' ? [] : [['chat', 'AI에게 묻기']]), ['faq', `자주 묻는 질문 ${n[0]}`], ['terms', `용어사전 ${n[1]}`], ['svc', `관련 서비스 ${n[2]}`]], tab, go));
    if (on) seg.querySelector('[aria-pressed=true]')?.focus();
  }
  function go(t) { tab = t; draw(); }
  function draw() { drawSeg(); for (const k in panel) panel[k].hidden = k !== tab; tools.hidden = tab === 'chat'; catField.hidden = tab !== 'terms'; if (tab !== 'chat') drawList(); }
  function drawList() { ({ faq: drawFaq, terms: drawTerms, svc: drawSvc })[tab](); }
  const toView = id => VIEW[id] && btn(`${VIEW[id]} 화면으로`, () => ctx.go(id), { icon: 'right' });
  const more = t => ai === 'on' && btn('AI에게 더 묻기', () => { go('chat'); chat.prefill(t); }, { icon: 'chat', kind: 'ghost' });
  const clear = () => { q = cat = ''; search.value = ''; pick.value = ''; draw(); search.focus(); };

  function drawFaq() {
    const hits = faqHits(), few = q.trim() && hits.length <= 3;
    panel.faq.replaceChildren(...(hits.length ? FAQ_GROUPS.map(([id, name]) => [name, hits.filter(f => f.group === id)]).filter(g => g[1].length).map(([name, fs]) => h('section', h('h2', name), h('div', fs.map(f => h('details.qa', { open: few || null }, h('summary', f.q), faqBody(f)))))) :
      [h('div.empty', h('p', `"${q.trim()}"이(가) 들어간 질문은 없어.`), h('div.row', searchTerms(q).length > 0 && btn('용어사전에서 보기', () => go('terms'), { kind: 'primary' }), more(q.trim()), btn('검색 지우기', clear)))]));
  }
  function faqBody(f) {
    return h('div.body', h('p.concl', f.a), h('p', f.more),
      f.laws.length > 0 && h('div.basis', h('span', '근거'), f.laws.map(id => h('button.word', { type: 'button', title: '법령 원문 화면에서 열기', onclick: () => { store.setExt('law', o => { o.open = id; }); ctx.go('law'); } }, `${law[id].law} ${law[id].article}`))),
      f.src && h('div.basis', h('span', '확인한 곳'), f.src.map(s => link(s.url, s.title))), f.base && h('p.base', f.base), h('div.row', toView(f.go), more(f.q)));
  }
  function termBody(g) {
    return h('div.body', h('p', g.more), g.slang.length > 0 && h('p.slang', h('b', g.cat === 'site' ? '같은 말 ' : '현장·다른 말 '), g.slang.join(', ')), h('div.row', toView(g.view), more(`${g.term}이(가) 내 집에서는 어떻게 되는지 알려 줘`)));
  }
  function drawTerms() {
    const hits = searchTerms(q, cat), k = norm(q), few = k && hits.length <= 3;
    const row = g => { const s = k && !g._t.includes(k) && g.slang.find((x, i) => g._s[i].includes(k) || g._sc[i].includes(k)); return h('details.term', { open: few || null }, h('summary', h('span.name', g.term, s && h('small', `현장말 ${s}`)), h('span.easy', g.easy)), termBody(g)); };
    if (!hits.length) return panel.terms.replaceChildren(h('div.empty', h('p', `"${q.trim()}"은(는) 아직 없는 말이야. 비슷한 소리로 다시 쳐 보거나 분야를 넓혀.`), h('div.row', more(`현장에서 "${q.trim()}"이(가) 무슨 뜻이야?`), btn('검색 지우기', clear))));
    if (k) return panel.terms.replaceChildren(h('div.list', hits.map(row)));
    const groups = IDX.map(c => [c, hits.filter(g => g.idx === c)]).filter(g => g[1].length);
    panel.terms.replaceChildren(h('div.idx', { role: 'group', 'aria-label': '첫소리로 가기' }, groups.map(([c]) => h('button', { type: 'button', onclick: () => { const t = panel.terms.querySelector(`[data-i="${c}"]`); t.scrollIntoView({ block: 'start' }); t.focus({ preventScroll: true }); } }, c))),
      ...groups.map(([c, gs]) => h('section', h('h2', { dataset: { i: c }, tabIndex: -1 }, c), h('div.list', gs.map(row)))), h('p.foot', `용어 ${GLOSSARY.length}개. 법에 나오는 숫자는 ${GLOSSARY_AS_OF.replaceAll('-', '.')}에 확인했어. 두께와 간격은 흔히 쓰는 기준값이라 네 도면이 먼저야. 현장말은 동네와 사람마다 조금씩 달라.`));
  }
  const openTerm = g => modal({ title: g.term, body: h('div.v-ask', h('p.concl', g.easy), h('p', g.more), g.slang.length > 0 && h('p.slang', h('b', '다른 말 '), g.slang.join(', '))) });

  draw();
  if (hasAI) {
    panel.chat.append(h('div.waiting', { role: 'status' }, h('p', 'AI 연결을 확인하는 중. 길면 1분 걸려.'), h('p', '기다리는 동안 자주 묻는 질문과 용어사전은 바로 볼 수 있어.')));
    Promise.resolve().then(() => window.claude.use('sample')).catch(e => { console.warn('AI 연결 안 됨', e); return null; }).then(sample => {
      if (dead) return;
      if (!sample) { ai = 'off'; if (tab === 'chat') tab = 'faq'; return draw(); }
      ai = 'on'; panel.chat.replaceChildren(h('p.caution', 'AI 답은 틀릴 수 있어. 접수하거나 돈을 쓰기 전에 건축사와 시·군에 확인해. 물을 때만 네 Claude 사용량을 써.')); chat = mountChat(panel.chat, ctx, { sample, openTerm }); if (tab !== 'chat') drawList();
    });
  }
  const off = store.subscribe((_, why) => chat?.refresh(why));
  return () => { dead = true; off(); chat?.stop(); };
}
