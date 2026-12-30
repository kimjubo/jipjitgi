// 다시 그리기를 미루는 도우미.
// 글칸에 쓰고 바로 탭이나 단추를 누르면 "글칸 저장 → 화면 다시 그리기"가 누름보다 먼저 끝나서,
// 누르던 단추가 새 단추로 바뀌고 누름이 사라진다. 손을 뗄 때까지 기다렸다가 그린다.
let pressed = false; const waiting = new Set();
const release = () => { pressed = false; const jobs = [...waiting]; waiting.clear(); jobs.forEach(run => run()); };
if (typeof document !== 'undefined') {
  document.addEventListener('pointerdown', e => { pressed = !!e.target.closest?.('button,a,summary,label'); }, true);
  for (const t of ['pointerup', 'pointercancel', 'dragend']) document.addEventListener(t, release, true);
}
/** fn을 잠시 뒤 한 번만 부르는 함수. stop()으로 취소 */
export function settled(fn) {
  let timer = 0; const run = () => { clearTimeout(timer); waiting.delete(run); timer = setTimeout(() => pressed ? waiting.add(run) : fn(), 0); };
  run.stop = () => { clearTimeout(timer); waiting.delete(run); }; return run;
}
