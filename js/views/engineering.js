// 구조·단열 화면: 두 탭을 바꿔 끼운다. 계산은 engine/structure.js, engine/energy.js
import { h, btn, pageHead, segmented } from '../core/ui.js';
import { saveFile, csv } from '../core/files.js';
import { structTab } from '../engineering/struct-tab.js';
import { energyTab } from '../engineering/energy-tab.js';

const TABS = { st: [structTab, '구조'], en: [energyTab, '단열'] };
let last = 'st'; // 화면을 떠났다 와도 보던 탭
export function mount(root, ctx) {
  const box = h('div'), sw = h('div'); let tab = null;
  const open = id => { tab?.stop(); last = id; tab = TABS[id][0](ctx); box.replaceChildren(tab.el); tab.draw(); sw.replaceChildren(segmented(Object.entries(TABS).map(([k, v]) => [k, v[1]]), id, open, '검토 종류')); sw.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true }); };
  root.append(pageHead('구조·단열', '집이 버티는지, 따뜻한지 미리 따져 봐.', sw, btn('검토표 저장', () => saveFile(`${last === 'st' ? '구조' : '단열'}_예비검토.csv`, csv([[`${ctx.project.meta.name} ${TABS[last][1]} 예비 검토`, '구조계산서·에너지절약계획서 아님'], [], ...tab.csv()]), 'text/csv'), { icon: 'down' })), box);
  open(last); document.activeElement?.blur?.();
  const off = ctx.store.subscribe((_, why) => { if (String(why).startsWith('ext:') && why !== 'ext:engineering') return; tab.draw(); });
  return () => { off(); tab?.stop(); };
}
