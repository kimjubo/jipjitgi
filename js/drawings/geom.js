// 도면용 작은 기하 함수
/** 직교 외곽선을 dd mm 안으로(음수면 밖으로) 옮긴다. 고리 방향은 model.outlineLoops 와 같음 */
export function insetLoop(lp, dd) {
  return lp.map((p, i) => {
    const a = lp[(i + lp.length - 1) % lp.length], b = lp[(i + 1) % lp.length], n = (u, v) => [Math.sign(v[1] - u[1]), -Math.sign(v[0] - u[0])], m = n(a, p), q = n(p, b);
    return [p[0] - (m[0] + q[0]) * dd, p[1] - (m[1] + q[1]) * dd];
  });
}
/** 볼록 다각형 둘이 겹치나(분리축) */
export function overlap(A, B) {
  for (const poly of [A, B]) for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], n = [b[1] - a[1], a[0] - b[0]], f = q => q[0] * n[0] + q[1] * n[1], x = A.map(f), y = B.map(f);
    if (Math.max(...x) <= Math.min(...y) + 1 || Math.max(...y) <= Math.min(...x) + 1) return false;
  }
  return true;
}
export const boxPts = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
