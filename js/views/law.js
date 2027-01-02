// 법 찾아보기: 찾기 칸 하나 → 내 집에 걸리는 것·주제 → 조문. 조문은 쉬운 설명과 원문을 한 화면에 같이 보여 주고, 그다음이 내 집 판정.
import { h, icon, btn, badge, pageHead, menu, more, group, row } from '../core/ui.js';
import { copy } from '../core/files.js';
import { LAWS, TOPICS, UNVERIFIED, LAWS_AS_OF } from '../data/laws.js';
import { MINE } from '../law/mine.js';

const RANK = { fail: 0, warn: 1, info: 2, ok: 3 };
const norm = s => s.toLowerCase().replace(/[\sㆍ·,.]/g, '');
const INDEX = new Map(LAWS.map(l => [l.id, norm([l.law, l.article, l.title, l.text, l.more, l.kid, ...l.tags].join(' '))]));
const topicName = Object.fromEntries(TOPICS), dot = s => s.replaceAll('-', '.');
const matches = (key, id) => id === key || id.startsWith(key + '-');

let seen = { view: 'home', id: '', topic: '', q: '' }; // 보던 자리. 다른 화면에 갔다 와도 유지

export async function mount(root, ctx) {
  let checkRules = null;
  try { ({ checkRules } = await import('../engine/rules.js')); } catch (e) { console.warn('법규 검토 엔진 없음', e); }
  const { store } = ctx; let hits = new Map(), v = { ...seen }, from = null, at = 0; // from=조문을 열기 전에 보던 목록
  const linked = LAWS.find(l => l.id === store.ext('law', {}).open)?.id;
  if (linked) { store.setExt('law', o => { delete o.open; }); v = { view: 'law', id: linked, topic: '', q: '' }; } // 링크는 한 번만 쓴다

  /** 조문 하나를 내 집에 대 본 결과: 법규 엔진 결과 + 따로 계산한 것 */
  function apply(l, results) {
    const rs = results.filter(r => l.rules.some(k => matches(k, r.id))).sort((a, b) => RANK[a.status] - RANK[b.status]);
    let own = null; try { own = MINE[l.id]?.(store.project, store.derived) || null; } catch (e) { console.error(l.id, e); }
    const worst = [...rs.map(r => r.status), own?.status].filter(Boolean).sort((a, b) => RANK[a] - RANK[b])[0] || null;
    return { rs, own, worst };
  }
  function recompute() {
    let results = []; try { results = checkRules?.(store.project, store.derived) || []; } catch (e) { console.error(e); }
    hits = new Map(LAWS.map(l => [l.id, apply(l, results)]));
  }
  const alert = l => ['fail', 'warn'].includes(hits.get(l.id).worst);

  const short = s => ({ '고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률': '보험료징수법', '국토의 계획 및 이용에 관한 법률': '국토계획법', '건축물의 피난ㆍ방화구조 등의 기준에 관한 규칙': '피난·방화규칙', '건축물의 설비기준 등에 관한 규칙': '설비규칙', '중대재해 처벌 등에 관한 법률': '중대재해처벌법', '산업안전보건기준에 관한 규칙': '안전보건규칙', '소방시설 설치 및 관리에 관한 법률': '소방시설법', '건축물의 에너지절약설계기준': '에너지절약기준', '녹색건축물 조성 지원법 시행령': '녹색건축법 시행령' })[s] || s;

  const list = h('div.list'), count = h('p.count', { role: 'status' });
  const search = h('input', { id: 'lawq', type: 'search', placeholder: '정화조, 2m, 처마', 'aria-label': '조문 찾기', autocomplete: 'off', value: v.q, oninput: e => { v.q = e.target.value; drawList(); } });
  const go = (next, y = 0) => { v = { ...v, ...next }; draw(); window.scrollTo(0, y); };
  const open = id => { if (v.view !== 'law') { from = { view: v.view, topic: v.topic }; at = window.scrollY; } go({ view: 'law', id }); root.querySelector('.read')?.focus({ preventScroll: true }); };
  const back = () => { const id = v.id, y = from ? at : 0; go(from || { view: 'home' }, y); from = null; root.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true }); };

  /** 걸리는 까닭 한 줄: 위반·주의가 난 첫 항목 */
  const reason = l => { const { rs, own, worst } = hits.get(l.id), r = rs.find(x => x.status === worst); return r ? `${r.title} ${r.value} (기준 ${r.limit})` : own?.status === worst ? own.text : ''; };
  function item(l, why) { const w = hits.get(l.id).worst, el = row({ title: l.title, sub: why && reason(l) || `${short(l.law)} ${l.article}`, badge: (w === 'fail' || w === 'warn') && badge(w), onclick: () => open(l.id) }); el.dataset.id = l.id; return el; }
  const byWorst = (a, b) => RANK[hits.get(a.id).worst] - RANK[hits.get(b.id).worst];

  function drawList() {
    const words = v.q.trim().split(/\s+/).map(norm).filter(Boolean);
    if (words.length) { const found = LAWS.filter(l => words.every(w => INDEX.get(l.id).includes(w)));
      count.textContent = found.length ? `${found.length}개 찾았어` : '';
      list.replaceChildren(...(found.length ? TOPICS.map(([id, name]) => [name, found.filter(l => l.topic === id)]).filter(g => g[1].length).map(([name, ls]) => group(name, ls.map(l => item(l)))) : [h('div.empty', h('p', '찾는 조문이 없어. 낱말을 줄여 봐.'), btn('찾은 말 지우기', () => { v.q = search.value = ''; drawList(); search.focus(); }))])); return; }
    const mine = LAWS.filter(alert).sort(byWorst), heads = mine.filter((l, i) => mine.findIndex(x => reason(x) === reason(l)) === i).slice(0, 4), rest = LAWS.filter(l => !ok(l));
    count.textContent = '';
    list.replaceChildren(
      mine.length ? group('내 집에 걸리는 것', [...heads.map(l => item(l, true)), mine.length > heads.length && row({ title: `${mine.length}개 모두 보기`, onclick: () => go({ view: 'topic', topic: '!' }) })], store.project.meta.sample && '예시 집으로 본 거야. 내 땅과 집을 넣으면 바뀌어.') : group('내 집에 걸리는 것', [row({ title: '지금은 걸리는 게 없어', icon: 'check' })]),
      group('주제로 찾기', TOPICS.map(([id, name]) => row({ title: name, value: LAWS.filter(l => l.topic === id).length, onclick: () => go({ view: 'topic', topic: id }) }))),
      group(null, [row({ title: '전체 조문', value: LAWS.length, onclick: () => go({ view: 'topic', topic: '*' }) }), rest.length > 0 && row({ title: '아직 덜 확인한 조문', value: rest.length, onclick: () => go({ view: 'topic', topic: '?' }) })]),
      more('어디서 가져왔어?', h('p', `${dot(LAWS_AS_OF)}에 국가법령정보센터의 현행 전문과 대조했어. 점 세 개(…)는 뺀 부분이야. "덧붙임"과 쉬운 설명은 원문이 아니야.${UNVERIFIED.length ? ` 아직 덜 확인한 조문 ${UNVERIFIED.length}개는 따로 표시했어.` : ''}`)),
      h('p.foot', '법은 바뀌고 시·군 조례는 따로 있어. 접수 전에 지금 조문을 꼭 봐.'));
  }
  const ok = l => l.verified && !l.gap;
  const home = () => { drawList(); return [pageHead('법 찾아보기', '쉬운 말과 원문을 같이 보여 줄게.'), h('div.find', icon('search', 22), search), count, list]; };

  function topicView() {
    const t = v.topic, ls = t === '!' ? LAWS.filter(alert).sort(byWorst) : t === '?' ? LAWS.filter(l => !ok(l)) : t === '*' ? LAWS : LAWS.filter(l => l.topic === t), name = { '!': '내 집에 걸리는 것', '?': '아직 덜 확인한 조문', '*': '전체 조문' }[t] || topicName[t];
    return [h('div.back', btn('법 찾아보기', () => go({ view: 'home' }), { icon: 'left', kind: 'ghost' })), h('h1', name),
      ...(t === '*' ? TOPICS.map(([id, n]) => group(n, ls.filter(l => l.topic === id).map(l => item(l)))) : [ls.length ? group(null, ls.map(l => item(l, t === '!'))) : h('p.empty', '지금은 없어.')])];
  }

  /** 원문이 길면 앞부분만. 단추로 다 편다 */
  function original(l) {
    const box = h(l.verified ? 'blockquote' : 'div.summary', l.text.split('\n').map(t => h('p', t)), l.more && h('p.add', h('b', '덧붙임. '), l.more)), long = l.text.length + (l.more?.length || 0) > 320;
    if (!long) return box; box.classList.add('cut');
    const b = btn(l.verified ? '원문 더 보기' : '더 보기', () => { const on = box.classList.toggle('cut'); b.textContent = on ? (l.verified ? '원문 더 보기' : '더 보기') : '접기'; b.setAttribute('aria-expanded', String(!on)); }, { kind: 'ghost' }); b.setAttribute('aria-expanded', 'false'); return [box, b];
  }
  function lawView() {
    const l = LAWS.find(x => x.id === v.id), { rs, own, worst } = hits.get(l.id), name = `${l.law} ${l.article}`, where = v.q.trim() && from?.view === 'home' ? '찾은 조문' : from?.view === 'topic' ? { '!': '내 집에 걸리는 것', '?': '덜 확인한 조문', '*': '전체 조문' }[from.topic] || topicName[from.topic] : '법 찾아보기';
    return [h('div.back', btn(where, back, { icon: 'left', kind: 'ghost' })),
      h('article.read', { tabIndex: -1, 'aria-label': l.title },
        h('header', h('div', h('h1', l.title), h('p.name', name)), menu([btn(l.verified ? '원문 복사' : '요약 복사', () => copy(`${name}(${l.title})${l.verified ? '' : ' 요약'}\n${l.text}\n${l.url}\n확인일 ${l.asOf}`), { icon: 'copy' }), h('a.btn', { href: l.url, target: '_blank', rel: 'noopener' }, icon('book', 18), '국가법령정보센터에서 보기')])),
        h('section.kid', h('h2', '쉽게 말하면'), h('p', l.kid)),
        h('section.law', h('h2', l.verified ? '원문' : '요약(원문 아님)'), original(l), !ok(l) && h('p.gap', icon('warn', 16), l.gap ? '아직 확인 못 한 점: ' + l.gap : '원문 확인이 필요해.')),
        h('section.home', h('h2', '내 집에 대 보면'), h('div.rows', own && hit(own.status, own.text), rs.map(r => hit(r.status, h('b', `${r.title} ${r.value}`), h('small', `기준 ${r.limit}`), r.status === 'ok' ? r.why : r.fix)),
          !own && !rs.length && hit(null, checkRules || !l.rules.length ? '자동으로 견줄 숫자가 없어. 시·군이나 건축사에게 물어봐.' : '법규 검토를 못 불러왔어. 새로고침해.')),
          worst && store.project.meta.sample && h('p.src', '예시 집으로 본 거야.'), rs.length > 0 && btn('땅 화면에서 고치기', () => ctx.go('site'), { kind: alert(l) ? 'primary' : '' })),
        h('p.src', `확인일 ${dot(l.asOf)}${l.ver ? ` · ${l.ver}` : ''} `, h('a', { href: l.url, target: '_blank', rel: 'noopener' }, '지금 조문 보기')))];
  }
  const hit = (s, ...kids) => h('div.hit', s ? (s === 'info' ? icon('info', 22) : s === 'ok' ? icon('check', 22) : badge(s)) : icon('info', 22), h('div', kids.map(k => typeof k === 'string' ? h('p', k) : k)));

  function draw() { if (v.view === 'law' && !LAWS.some(l => l.id === v.id)) v.view = 'home'; seen = v; root.replaceChildren(...(v.view === 'law' ? lawView() : v.view === 'topic' ? topicView() : home())); }
  recompute(); draw();
  return store.subscribe((_, why) => { if (String(why).startsWith('ext:')) return; recompute(); v.view === 'home' && root.contains(search) ? drawList() : draw(); });
}
