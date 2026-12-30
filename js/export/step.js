// STEP(ISO 10303-21) 글자 파일 쓰기: 줄 번호, 한글 인코딩, 고유 번호. IFC 내용은 ifc.js 가 만든다. DOM 없음.

/** 글자 → STEP 문자열. ASCII 밖의 글자는 규격대로 \X2\UTF-16 16진\X0\ 로 적는다 */
export function stepText(s) {
  let out = '', wide = false;
  for (const u of String(s ?? '').split('')) { // 이모지처럼 두 칸짜리 글자도 UTF-16 단위 그대로 이어 적으면 된다
    const c = u.charCodeAt(0), plain = c >= 32 && c < 127;
    if (plain === wide) { out += wide ? '\\X0\\' : '\\X2\\'; wide = !wide; }
    out += plain ? (u === "'" ? "''" : u === '\\' ? '\\\\' : u) : c.toString(16).toUpperCase().padStart(4, '0');
  }
  return `'${out}${wide ? '\\X0\\' : ''}'`;
}
/** 실수. STEP 실수에는 소수점이 꼭 있어야 한다 */
export function stepReal(n, d = 4) {
  if (!Number.isFinite(n)) throw new Error('IFC에 숫자가 아닌 값이 있어');
  const s = String(+n.toFixed(d) || 0); return /e/i.test(s) ? s.replace(/^(-?\d+)(\.\d+)?e/i, (_, a, b) => a + (b || '.') + 'E') : s.includes('.') ? s : s + '.';
}

const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
/** 이름표(key) → 22글자 IFC 고유 번호. 같은 집을 다시 내보내면 같은 부재는 같은 번호라서 BIM 프로그램이 바뀐 것만 알아본다 */
export function ifcGuid(key) {
  const b = []; for (let k = 0; k < 4; k++) { let h = 0x811c9dc5 ^ Math.imul(k + 1, 0x9e3779b1); for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; b.push(h >>> 24, h >>> 16 & 255, h >>> 8 & 255, h & 255); }
  let v = 0n; for (const x of b) v = v << 8n | BigInt(x);
  let s = ''; for (let i = 0; i < 22; i++) { s = CH[Number(v & 63n)] + s; v >>= 6n; } return s; // 128비트라 첫 글자는 늘 0~3
}

export const S = s => ({ raw: stepText(s) }), I = n => ({ raw: String(Math.round(n)) }), E = s => ({ raw: `.${s}.` }), N = (n, d) => ({ raw: stepReal(n, d) });
/** 형식을 밝힌 값. T('IFCLABEL', S('글')) */
export const T = (type, v) => ({ raw: `${type}(${token(v)})` });
/** 숫자=실수, '#12'=참조, null=비움($), '*'=유도값, 배열=묶음, 참·거짓=.T./.F. */
function token(v) {
  if (v === null || v === undefined) return '$'; if (typeof v === 'number') return stepReal(v); if (typeof v === 'boolean') return v ? '.T.' : '.F.';
  if (Array.isArray(v)) return `(${v.map(token).join(',')})`; if (typeof v === 'object') return v.raw;
  if (v === '*' || /^#\d+$/.test(v)) return v; throw new Error('STEP 값이 잘못됐어: ' + v);
}
export class Step {
  constructor() { this.rows = []; this.seen = new Map(); }
  /** 한 줄 추가 → '#번호' */
  add(type, ...args) { this.rows.push(`${type}(${args.map(token).join(',')})`); return '#' + this.rows.length; }
  /** 같은 내용이면 이미 쓴 줄을 돌려준다(점·방향·재료처럼 이름표 없는 것만) */
  once(type, ...args) { const k = `${type}(${args.map(token).join(',')})`, id = this.seen.get(k); if (id) return id; this.rows.push(k); this.seen.set(k, '#' + this.rows.length); return '#' + this.rows.length; }
  text({ schema, name, description, app, time }) {
    return `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((${description.map(stepText).join(',')}),'2;1');\nFILE_NAME(${stepText(name)},${stepText(time)},(''),(''),${stepText(app)},${stepText(app)},'');\nFILE_SCHEMA((${stepText(schema)}));\nENDSEC;\nDATA;\n${this.rows.map((r, i) => `#${i + 1}=${r};`).join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
  }
}
