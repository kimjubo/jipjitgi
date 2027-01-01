// 홈. 처음이면: 어떤 집을 지을까?(글 한 줄 → 안) → 예시 집. 내 집이 있으면: 집 → 숫자 넷 → 다음 할 일 하나 → 집 짓기까지 → 더 보기.
import { h, icon, btn, note, fmt, modal, row } from '../core/ui.js';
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
const WHAT = { site: '살 수 있는 땅, 지을 수 있는 크기', plan: '평면, 3D, 도면', docs: '뗄 서류와 신고', materials: '살 것과 주문할 날', build: '매일 할 일과 덮기 전 검사', move: '사용승인과 등기' };

export async function mount(root, { store, go }) {
  let M = {}, snap = null, alive = true, heroKey = '', heroTok = 0, closeWiz = null, timer = 0;
  const mine = !store.project.meta.sample, stage = h('div.s-stage'), need = needBox({ store, go, mine }), title = h('div.s-title'), figs = h('dl.s-figs'), hero = h('header.s-hero', title, h('button.s-pic', { type: 'button', title: '3D로 둘러보기', onclick: () => go('model') }, stage, h('span.btn', icon('cube', 18), '3D로 둘러보기')), figs);
  const todo = h('section.s-todo'), trip = h('section.s-trip'), up = h('div.rows'), end = h('section.group', h('h2', '더 보기'), up), must = h('div.s-must'), arch = h('p.s-arch', '새 집 설계는 작은 집이라도 건축사가 해야 해. 이 앱은 건축사에게 넘길 준비까지 도와줘. 금액과 날짜는 추정값이야.');
  root.append(...(mine ? [hero, must, todo, trip, end, need.el, arch] : [need.el, hero, trip, end, arch])); need.el.classList.toggle('mine', mine); // 이미 그린 집이 있으면 내 집이 먼저
  const wizard = () => { closeWiz = openWizard({ host: root, store, M, snap }); };

  /* ---------- 집 ---------- */
  function drawTitle() {
    const p = store.project, d = store.derived, n = d.floors.filter(f => f.rooms.length).length, what = !n ? '아직 방이 없어. 평면에서 견본으로 시작해.' : isComplex(p) ? `${n}층 ${useOf(p).name}. ${unitLine(d)}.` : `${n}층, 침실 ${beds(d)}개, 욕실 ${baths(d)}개.`;
    fill(title, h(mine ? 'h1' : 'h2', mine ? p.meta.name : '이런 집이 나와'), h('p', mine ? what : `예시 집이야. ${what} 눌러서 돌려 봐.`));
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
    const s = snap, d = store.derived, fig = (k, v, sub, view) => h('div', h('dt', k), h('dd', h('button', { type: 'button', onclick: () => go(view), 'aria-label': `${k} ${v}. 자세히 보기` }, v)), sub && h('dd.sub', sub));
    const wait = s ? '못 구했어' : '계산 중', mo = s?.sum ? s.sum.days / 30.4 : 0, f = s?.ruleN;
    figs.replaceChildren(fig('면적', fmt.py(d.areas.gross), fmt.m2(d.areas.gross), 'plan'),
      fig('예상 비용', s?.cost ? about(s.cost.total) : wait, s?.cost ? (s.budget && s.cost.total > s.budget ? `정한 돈보다 ${about(s.cost.total - s.budget)} 많음` : '땅값 뺀 추정값') : '', 'budget'),
      fig('걸리는 시간', mo ? `${fmt.n(mo, 0)}개월` : wait, s?.sum ? `${ym(s.sum.move)} 입주` : '', 'schedule'),
      fig('땅 법규', f ? (f.fail ? `${f.fail}개 걸림` : '걸린 것 없음') : wait, s?.permit ? `${s.permit.type} 대상${f?.info ? `. 직접 확인할 것 ${f.info}개` : ''}` : '', 'site'));
  }

  /* ---------- 할 일 ---------- */
  const clean = t => t.replace(/\.\.+/g, '.');
  function drawTodo() {
    const [a, ...more] = snap.todos;
    fill(todo, a ? h('div.s-next', h('div', h('p.s-k', '다음 할 일'), h('h2', a.title), h('p', clean(a.why))), btn(a.act, () => go(a.view), { kind: 'primary' })) : h('div.s-next', h('div', h('h2', '급한 일이 없어'), h('p', '일정에서 다음 작업을 봐.')), btn('일정 보기', () => go('schedule'), { kind: 'primary' })),
      more.length && h('div.rows', more.map(t => row({ title: t.title, sub: clean(t.why), onclick: () => go(t.view) }))));
  }

  /* ---------- 여정 ---------- */
  function drawTrip() {
    const { steps, now } = snap.journey, cur = steps[now];
    trip.replaceChildren(h('h2', !mine ? '집 짓는 순서' : now === 5 && cur.done ? '다 왔어. 집 완성' : `지금은 ${cur.name} 단계`), h('ol', steps.map((s, i) => h('li' + (s.done ? '.done' : '') + (i === now ? '.now' : ''), { 'aria-current': i === now ? 'step' : null },
      h('button', { type: 'button', onclick: () => go(s.view) }, h('i.mark', s.done ? icon('check', 14) : String(i + 1)), h('span', h('b', s.name), h('small', mine ? s.text : WHAT[s.id])))))));
  }
  /** 급하지 않지만 알아야 할 것들 */
  function drawEnd() {
    const n = store.derived.floors.length, sb = snap.permit?.selfBuild, order = () => { store.setExt('build', o => { o.stage = 'frame'; }, { stage: '', steps: {}, insp: {}, clash: {} }); go('build'); };
    fill(must, sb && !sb.ok && note('fail', `이 집은 직접 시공이 안 돼. ${sb.why}. 건설회사에 맡겨야 해.`));
    fill(up, row({ icon: 'won', title: '땅과 예산 넣기', sub: '세 가지만 답하면 숫자가 네 땅에 맞춰져', onclick: wizard }), n < 2 && row({ icon: 'plan', title: '2층 올리기', sub: '계단 자리와 위층 방까지 안을 보여 줘. 5층까지 돼', onclick: () => go('plan') }),
      row({ icon: 'hammer', title: upOrder(store.project.house.system, n).title, sub: '바닥, 계단, 벽을 올리는 순서', onclick: order }), row({ icon: 'people', title: '직접 지으면 생기는 일', sub: '시간, 돈, 위험. 내가 할 일과 자격자 몫', onclick: openReal }));
  }

  /* ---------- 현실 ---------- */
  function openReal() {
    const r = reality(snap), col = (k, big, txt) => h('div', h('h3', k), h('p.big', big), h('p', txt)), jobs = (t, L) => h('section.group', h('h2', t), h('div.rows', L.map(([a, b, c]) => row({ title: a, sub: c ? `${b}. ${c}` : b }))));
    let to = ''; const jump = (label, id) => btn(label, e => { to = id; e.target.closest('dialog').dispatchEvent(new Event('cancel', { cancelable: true })); });
    modal({ title: '직접 지으면 생기는 일', wide: true, actions: [], body: h('div.s-real', h('div.s-three', col('시간', r.months ? `공사 ${fmt.n(r.months, 0)}개월` : '몇 달', r.mine ? `네가 챙길 작업이 ${r.mine}개, 덮기 전에 멈추고 검사할 날이 ${r.hold}번. 낮에 현장에 못 가면 대신 볼 사람부터 구해.` : '덮기 전에 멈추고 검사할 날이 여러 번이야. 낮에 현장에 갈 사람이 있어야 해.'),
        col('돈', r.gap > 0 ? `${about(r.gap)} 차이` : '예산 비교', r.gap > 0 ? `맡기면 ${about(r.contract)}, 직접 지으면 ${about(r.self)}. 추정값이야. 한 번 뜯고 다시 하면 이 차이가 먼저 사라져.` : '맡길 때와 직접 지을 때를 예산 화면에서 비교해.'),
        col('위험', '책임이 다 네 몫', '일꾼이 다치면 산재, 물이 새면 하자. 고쳐 줄 회사가 따로 없어. 산재보험 성립신고부터 하고 단계마다 사진을 남겨.')),
      h('div.s-split', jobs('네가 할 수 있는 일', SELF), jobs('자격 있는 사람 몫', PRO)), h('p', '새 집 설계는 신고만 하는 작은 집이라도 건축사가 해야 해. 정부가 공고한 표준설계도서를 그대로 쓰면 예외야.'), h('div.row', jump('법 원문 보기', 'law'), jump('업체 찾기', 'team'))) }).then(() => to && go(to));
  }

  function draw() { snap = snapshot(M, store.project, store.derived); drawTitle(); drawFigs(); if (mine) drawTodo(); drawTrip(); drawEnd(); drawHero(); }
  drawTitle(); drawFigs(); drawHero();
  const un = store.subscribe(() => { clearTimeout(timer); timer = setTimeout(() => { if (alive && snap) draw(); }, 30); });
  let lastW = 0; const ro = new ResizeObserver(() => { const w = stage.clientWidth; if (lastW && Math.abs(w - lastW) > 80) { heroKey = ''; clearTimeout(ro.t); ro.t = setTimeout(() => alive && drawHero(), 250); lastW = w; } lastW ||= w; }); ro.observe(stage);
  loadEngines().then(m => { if (!alive) return; M = m; draw(); }).catch(e => console.error(e));
  return () => { alive = false; clearTimeout(timer); ro.disconnect(); un(); need.stop(); closeWiz?.(); };
}
