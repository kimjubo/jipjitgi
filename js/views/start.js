// 첫 화면: 어떤 집이 필요해?(안 만들기) → 내 집 → 핵심 숫자 → 지금 할 일 → 여정 → 직접 짓기 현실.
import { h, icon, btn, badge, note, fmt } from '../core/ui.js';
import { loadEngines, snapshot, reality, ym } from '../start/status.js';
import { heroImage, elevationSVG } from '../start/hero.js';
import { openWizard } from '../start/wizard.js';
import { needBox } from '../start/need.js';
import { useOf, isComplex } from '../data/uses.js';
import { unitLine } from '../plan/drafts.js';
import { beds, baths } from '../start/advise.js';
import { upOrder } from '../data/second-floor.js';
const fill = (el, ...kids) => el.replaceChildren(...kids.filter(Boolean)); // replaceChildren 은 false 를 글자로 찍는다
const about = w => fmt.man(Math.round(w / 1e6) * 1e6);
const SELF = [['땅 조사', '서류 떼기, 이웃과 길 확인'], ['평면과 마감 고르기', '이 앱에서 그리고 비교'], ['견적 비교와 자재 구매', '품목마다 세 곳 물어보기'], ['현장 기록', '덮기 전 사진, 자재 도착 확인'], ['손으로 하는 마감', '페인트, 도배, 데크, 나무 심기'], ['세금과 등기', '취득세, 소유권 보존등기']];
const PRO = [['설계도서', '건축사', '건축법 제23조'], ['현장관리인', '건설기술인 1명 지정', '건축법 제24조'], ['전기', '등록한 전기공사업체', '전기공사업법 제3조'], ['정화조', '등록한 설계·시공업체', '하수도법 제38조'], ['가스', '자격 있는 시공업체', '업종은 도시가스사·지자체에 확인'], ['까다로운 구조', '구조기술사', '큰 보, 약한 땅, 다락·2층은 건축사와 상의']];

export async function mount(root, { store, go }) {
  let M = {}, snap = null, alive = true, heroKey = '', heroTok = 0, closeWiz = null, timer = 0;
  const stage = h('div.s-stage'), need = needBox({ store, go }), title = h('div.s-title'), figs = h('dl.s-figs'), hero = h('header.s-hero', title, stage, figs), todo = h('section.s-todo'), trip = h('section.s-trip'), up = h('div.s-up'), real = h('section.s-real');
  const mine = !store.project.meta.sample; root.append(...(mine ? [hero, need.el] : [need.el, hero]), h('div.s-in', todo, trip, up, real)); need.el.classList.toggle('mine', mine); // 이미 그린 집이 있으면 내 집이 먼저
  const wizard = () => { closeWiz = openWizard({ host: root, store, M, snap }); };

  /* ---------- 집 ---------- */
  function drawTitle() {
    const p = store.project, d = store.derived, n = d.floors.filter(f => f.rooms.length).length;
    fill(title, h('h1', p.meta.name), h('p', n && isComplex(p) ? `${n}층 ${useOf(p).name}. ${unitLine(d)}, 마당까지 ${fmt.m2(d.areas.site, 0)}.` : n ? `${n}층 집. 침실 ${beds(d)}, 욕실 ${baths(d)}, 마당까지 ${fmt.m2(d.areas.site, 0)}.` : '아직 방이 없어. 견본으로 시작해.'),
      h('div.s-act', p.meta.sample ? null : btn('평면 고치기', () => go('plan'), { icon: 'plan', kind: 'primary' }), btn('땅과 예산 넣기', wizard, { icon: 'site', disabled: !snap }), btn('3D로 둘러보기', () => go('model'), { icon: 'cube' })),
      p.meta.sample && h('p.s-sample', '지금 보이는 건 예시 집이야. 위에서 안을 고르면 네 집으로 바뀌어.'));
  }
  async function drawHero() {
    const p = store.project, d = store.derived, key = JSON.stringify([p.house, p.site]); if (key === heroKey) return; heroKey = key; const tok = ++heroTok; stage.classList.toggle('tall', d.floors.length > 2);
    if (!stage.firstChild) stage.append(elevationSVG(p, d));
    await new Promise(r => setTimeout(r, 60)); if (!alive || tok !== heroTok) return;
    const w = Math.max(280, stage.clientWidth), ht = Math.max(200, stage.clientHeight), { node, kind } = await heroImage(p, d, { w, h: ht });
    if (!alive || tok !== heroTok) return; if (kind !== 'svg') { node.setAttribute('role', 'img'); node.setAttribute('aria-label', `${p.meta.name} 3D 모습`); }
    stage.dataset.kind = kind; stage.replaceChildren(node);
  }

  /* ---------- 숫자 ---------- */
  function drawFigs() {
    const s = snap, d = store.derived, fig = (k, v, sub, view) => h('div', h('dt', k), h('dd', h('button', { type: 'button', onclick: () => go(view), 'aria-label': `${k} ${v}. 자세히 보기` }, v)), h('dd.sub', sub));
    const wait = s ? '못 구했어' : '계산 중', mo = s?.sum ? s.sum.days / 30.4 : 0, f = s?.ruleN;
    figs.replaceChildren(fig('면적', fmt.py(d.areas.gross), fmt.m2(d.areas.gross), 'plan'),
      fig('예상 비용', s?.cost ? about(s.cost.total) : wait, s?.cost ? (s.budget && s.cost.total > s.budget ? `정한 돈보다 ${about(s.cost.total - s.budget)} 많음` : '땅값 빼고, 예비비 넣고. 추정값') : '', 'budget'),
      fig('걸리는 시간', mo ? `${fmt.n(mo, 0)}개월` : wait, s?.sum ? `공사는 ${fmt.n(s.sum.buildDays / 30.4, 0)}개월, 입주 ${ym(s.sum.move)}` : '', 'schedule'),
      fig('땅 법규', f ? (f.fail ? `위반 ${f.fail}개` : '위반 없음') : wait, s?.permit ? `${s.engN?.fail ? `구조·단열은 위반 ${s.engN.fail}개. ` : ''}${s.permit.type} 대상${f?.warn ? `, 주의 ${f.warn}` : ''}${f?.info ? `, 직접 확인할 것 ${f.info}` : ''}` : '', 'site'));
  }

  /* ---------- 할 일 ---------- */
  function drawTodo() {
    fill(todo, h('h2', '지금 할 일'), h('ul', snap.todos.map((t, i) => h('li' + (i ? '' : '.top'), h('div', h('h3', t.title), h('p', t.why.replace(/\.\.+/g, '.'))), btn(t.act, () => go(t.view), { kind: i ? '' : 'primary' })))),
      !snap.todos.length && h('p.mute', '급한 일이 없어. 공정표에서 다음 작업을 봐.'));
  }

  /* ---------- 여정 ---------- */
  function drawTrip() {
    const { steps, now } = snap.journey, cur = steps[now];
    trip.replaceChildren(h('h2', now === 5 && cur.done ? '다 왔어. 집 완성' : `지금은 ${cur.name} 단계`), h('ol', steps.map((s, i) => h('li' + (s.done ? '.done' : '') + (i === now ? '.now' : ''), { 'aria-current': i === now ? 'step' : null },
      h('button', { type: 'button', onclick: () => go(s.view) }, h('i.mark', i === now ? icon('home', 20) : s.done ? icon('check', 16) : null), h('b', s.name), h('span', s.text)))))); upLine();
  }
  /** 위층 올리기와 짓는 순서로 가는 길 */
  function upLine() {
    const n = store.derived.floors.length, order = () => { store.setExt('build', o => { o.stage = 'frame'; }, { stage: '', steps: {}, insp: {}, clash: {} }); go('build'); };
    fill(up, h('p', n > 1 ? `${n}층집이야. 위층 바닥, 임시 계단, 벽을 어떤 순서로 짓는지 매뉴얼에 있어.` : '2층이 필요하면 평면 설계에서 2층 올리기를 눌러. 계단 자리와 위층 방까지 안을 보여 줘.'), h('div.row', n < 2 ? btn('2층 올리러 가기', () => go('plan'), { icon: 'plan' }) : null, btn(upOrder(store.project.house.system, n).title, order, { icon: 'hammer' })));
  }

  /* ---------- 현실 ---------- */
  function drawReal() {
    const r = reality(snap), b = snap.permit?.selfBuild, col = (k, big, txt) => h('div', h('h3', k), h('p.big', big), h('p', txt));
    fill(real, h('h2', '직접 지으면 이런 일이 생겨'), b && !b.ok && note('fail', `이 집은 직접 시공이 안 돼. ${b.why}. 건설회사에 맡겨야 해.`),
      h('div.s-three', col('시간', r.months ? `공사 ${fmt.n(r.months, 0)}개월` : '몇 달', r.mine ? `네가 챙길 작업이 ${r.mine}개, 덮기 전에 멈추고 검사할 날이 ${r.hold}번. 낮에 현장에 못 가면 대신 볼 사람부터 구해.` : '덮기 전에 멈추고 검사할 날이 여러 번이야. 낮에 현장에 갈 사람이 있어야 해.'),
        col('돈', r.gap > 0 ? `${about(r.gap)} 차이` : '예산 비교', r.gap > 0 ? `맡기면 ${about(r.contract)}, 직접 지으면 ${about(r.self)}. 추정값이야. 한 번 뜯고 다시 하면 이 차이가 먼저 사라져.` : '맡길 때와 직접 지을 때를 예산 화면에서 비교해.'),
        col('위험', '책임이 다 네 몫', '일꾼이 다치면 산재, 물이 새면 하자. 고쳐 줄 회사가 따로 없어. 산재보험 성립신고부터 하고 단계마다 사진을 남겨.')),
      h('div.s-split', h('div', h('h3', '네가 할 수 있는 일'), h('ul', SELF.map(([t, x]) => h('li', h('b', t), h('span', x))))), h('div', h('h3', '자격 있는 사람 몫'), h('ul', PRO.map(([t, x, l]) => h('li', h('b', t), h('span', x, h('small', l))))))),
      h('p.s-arch', '새 집 설계는 신고만 하는 작은 집이라도 건축사가 해야 해. 정부가 공고한 표준설계도서를 그대로 쓰면 예외야. 이 앱은 건축사에게 넘길 수준까지 만들어서 돈과 시간을 줄여.'),
      h('div.row', btn('법령 원문 보기', () => go('law'), { icon: 'book' }), btn('업체 찾고 견적 비교', () => go('team'), { icon: 'people' })));
  }

  function draw() { snap = snapshot(M, store.project, store.derived); drawTitle(); drawFigs(); drawTodo(); drawTrip(); drawReal(); drawHero(); }
  drawTitle(); drawFigs(); drawHero();
  const un = store.subscribe(() => { clearTimeout(timer); timer = setTimeout(() => { if (alive && snap) draw(); }, 30); });
  let lastW = 0; const ro = new ResizeObserver(() => { const w = stage.clientWidth; if (lastW && Math.abs(w - lastW) > 80) { heroKey = ''; clearTimeout(ro.t); ro.t = setTimeout(() => alive && drawHero(), 250); lastW = w; } lastW ||= w; }); ro.observe(stage);
  loadEngines().then(m => { if (!alive) return; M = m; draw(); }).catch(e => console.error(e));
  return () => { alive = false; clearTimeout(timer); ro.disconnect(); un(); need.stop(); closeWiz?.(); };
}
