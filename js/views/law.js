// 법령 원문: 왼쪽 목록, 오른쪽 읽기. 순서는 원문 → 쉬운 설명 → 내 집에 적용하면.
import { h, icon, btn, badge, field, segmented, pageHead, note } from '../core/ui.js';
import { copy } from '../core/files.js';
import { LAWS, TOPICS, UNVERIFIED, LAWS_AS_OF } from '../data/laws.js';
import { MINE } from '../law/mine.js';

const RANK = { fail: 0, warn: 1, info: 2, ok: 3 };
const norm = s => s.toLowerCase().replace(/[\sㆍ·,.]/g, '');
const INDEX = new Map(LAWS.map(l => [l.id, norm([l.law, l.article, l.title, l.text, l.more, l.kid, ...l.tags].join(' '))]));
const topicName = Object.fromEntries(TOPICS), dot = s => s.replaceAll('-', '.');
const matches = (key, id) => id === key || id.startsWith(key + '-');

export async function mount(root, ctx) {
  let checkRules = null;
  try { ({ checkRules } = await import('../engine/rules.js')); } catch (e) { console.warn('법규 검토 엔진 없음', e); }
  const { store } = ctx;
  let q = '', topic = '', scope = 'all', hits = new Map();
  const linked = LAWS.find(l => l.id === store.ext('law', {}).open)?.id; let cur = linked || 'act-14';
  if (linked) store.setExt('law', o => { delete o.open; }); // 링크는 한 번만 쓴다. 다음에 메뉴로 오면 목록부터

  const list = h('nav.list', { 'aria-label': '조문 목록' }), read = h('article.read', { tabIndex: -1, 'aria-live': 'off' }), count = h('p.count', { role: 'status' }), seg = h('div.segwrap');
  const work = h('div.work' + (linked ? '.reading' : ''), h('div.side', count, list), read);
  const search = h('input', { id: 'lawq', type: 'search', placeholder: '예: 정화조, 2m, 처마', autocomplete: 'off', oninput: e => { q = e.target.value; drawList(); } });
  const topicField = field('주제', { options: [['', '모든 주제'], ...TOPICS], value: '', onchange: v => { topic = v; drawList(); } });

  root.append(
    pageHead('법령 원문', `집 지을 때 걸리는 조문 ${LAWS.length}개. 원문을 먼저 보고, 쉬운 말로 풀고, 지금 그린 집에 대 봐.`),
    h('div.tools', h('div.field.q', h('label', { htmlFor: 'lawq' }, '검색'), h('div.ctl', search)), topicField, seg), work,
    note('info', h('p', `${dot(LAWS_AS_OF)}에 국가법령정보센터의 현행 전문과 대조했어. 점 세 개(…)는 뺀 부분이야.${UNVERIFIED.length ? ` 아직 덜 확인한 조문 ${UNVERIFIED.length}개는 따로 표시했어.` : ''} "덧붙임"과 쉬운 설명은 원문이 아니야. 법은 바뀌고 시·군 조례는 따로 있으니까 접수 전에 링크로 지금 조문을 꼭 봐.`)));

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
  const open = l => l.verified && !l.gap;

  function drawList() {
    const words = q.trim().split(/\s+/).map(norm).filter(Boolean);
    const base = LAWS.filter(l => (!topic || l.topic === topic) && words.every(w => INDEX.get(l.id).includes(w)));
    const shown = base.filter(l => scope === 'alert' ? alert(l) : scope === 'todo' ? !open(l) : true);
    seg.replaceChildren(segmented([['all', `전체 ${base.length}`], ['alert', `내 집 주의 ${base.filter(alert).length}`], ['todo', `확인 필요 ${base.filter(l => !open(l)).length}`]], scope, v => { scope = v; drawList(); seg.querySelector('[aria-pressed=true]')?.focus(); }, '조문 거르기'));
    count.textContent = `${shown.length}개`;
    const groups = TOPICS.map(([id, name]) => [name, shown.filter(l => l.topic === id)]).filter(g => g[1].length);
    list.replaceChildren(...(groups.length ? groups.map(([name, ls]) => h('section', h('h2', name), h('ul', ls.map(item)))) :
      [h('p.empty', '찾는 조문이 없어. 낱말을 줄이거나 주제를 "모든 주제"로 바꿔.'), btn('검색 지우기', () => { q = topic = ''; scope = 'all'; search.value = ''; topicField.input.value = ''; drawList(); search.focus(); })]));
  }
  function item(l) {
    const w = hits.get(l.id).worst;
    return h('li', h('button', { type: 'button', dataset: { id: l.id }, 'aria-current': l.id === cur ? 'true' : null, onclick: () => select(l.id) },
      h('span.t', l.title, h('small', `${short(l.law)} ${l.article}`)), (w === 'fail' || w === 'warn') && badge(w)));
  }
  const short = s => ({ '고용보험 및 산업재해보상보험의 보험료징수 등에 관한 법률': '보험료징수법', '국토의 계획 및 이용에 관한 법률': '국토계획법', '건축물의 피난ㆍ방화구조 등의 기준에 관한 규칙': '피난·방화규칙', '건축물의 설비기준 등에 관한 규칙': '설비규칙', '중대재해 처벌 등에 관한 법률': '중대재해처벌법', '산업안전보건기준에 관한 규칙': '안전보건규칙', '소방시설 설치 및 관리에 관한 법률': '소방시설법', '건축물의 에너지절약설계기준': '에너지절약기준', '녹색건축물 조성 지원법 시행령': '녹색건축법 시행령' })[s] || s;

  function select(id) {
    cur = id; list.querySelectorAll('[aria-current]').forEach(b => b.removeAttribute('aria-current')); list.querySelector(`[data-id="${id}"]`)?.setAttribute('aria-current', 'true');
    drawRead(); work.classList.add('reading'); read.focus({ preventScroll: true });
    if (work.getBoundingClientRect().top < 0 || getComputedStyle(list.parentElement).display === 'none') work.scrollIntoView();
  }
  function back() { work.classList.remove('reading'); const b = list.querySelector(`[data-id="${cur}"]`); b?.scrollIntoView({ block: 'center' }); b?.focus({ preventScroll: true }); }

  function drawRead() {
    const l = LAWS.find(x => x.id === cur), { rs, own } = hits.get(cur), name = `${l.law} ${l.article}`;
    read.replaceChildren(
      btn('목록', back, { icon: 'left', kind: 'ghost' }),
      h('header', h('p.name', name), h('h2', l.title), h('div.row', h('span.tag', topicName[l.topic]), h('span.state' + (open(l) ? '.ok' : ''), icon(open(l) ? 'check' : 'warn', 16), open(l) ? '전문과 대조함' : l.verified ? '일부 확인 필요' : '요약. 원문 확인 필요'))),
      h('section.law', h('h3', l.verified ? '원문 발췌' : '요약(원문 아님)'), h(l.verified ? 'blockquote' : 'div.summary', l.text.split('\n').map(t => h('p', t))),
        l.more && h('div.more', h('b', '덧붙임 '), l.more),
        h('p.src', `확인일 ${dot(l.asOf)}`, l.ver && ` · 본 자료: ${l.ver}`), l.gap && h('p.src.gap', '아직 확인 못 한 점: ' + l.gap),
        h('div.row', h('a.btn', { href: l.url, target: '_blank', rel: 'noopener' }, icon('book', 18), '국가법령정보센터에서 보기'), btn(l.verified ? '원문 복사' : '요약 복사', () => copy(`${name}(${l.title})${l.verified ? '' : ' 요약'}\n${l.text}\n${l.url}\n확인일 ${l.asOf}`), { icon: 'copy' }))),
      h('section.kid', h('h3', '12살도 알게'), h('p', l.kid)),
      h('section.home', h('h3', '내 집에 적용하면'), store.project.meta.sample && h('p.src', '지금은 예시 집으로 계산한 거야. 내 땅과 집을 넣으면 바뀌어.'),
        own && h('div.hit', badge(own.status), h('p', own.text)),
        rs.map(r => h('div.hit', badge(r.status), h('div', h('p', h('b', r.title), ` ${r.value}`, h('span.lim', ` / 기준 ${r.limit}`)), h('p', r.status === 'ok' ? r.why : r.fix)))),
        !own && !rs.length && h('p', checkRules || !l.rules.length ? '지금 설계에서 자동으로 견줄 숫자가 없어. 위 설명을 읽고 시·군이나 건축사에게 물어봐.' : '법규 검토를 못 불러왔어. 새로고침해.'),
        rs.length > 0 && btn('땅·법규에서 자세히', () => ctx.go('site'), { icon: 'site' })));
  }

  recompute(); drawList(); drawRead();
  if (linked && getComputedStyle(list.parentElement).display === 'none') { read.focus({ preventScroll: true }); work.scrollIntoView(); }
  return store.subscribe((_, why) => { if (String(why).startsWith('ext:')) return; recompute(); drawList(); drawRead(); });
}
