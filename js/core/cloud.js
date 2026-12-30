// claude db 통로. 판단(누가 최신인지)은 persist.js가 하고, 여기는 읽기·쓰기만 한다.
// 저장 모양: data/users/<id>/<프로젝트id> = {v, u, n, past, device, name, deleted, len, sum, json} 문서 1개.
//   집 데이터는 JSON 문자열로 넣는다(대지 좌표 같은 이중 배열을 그대로 받지 않는 저장소가 있어서).
//   문자열이 CHUNK 바이트를 넘으면 <프로젝트id>~<u>~<번호> 조각 문서로 나눠 먼저 쓰고, 머리 문서를 마지막에 바꾼다(중간에 끊겨도 옛 버전이 온전).
import { sum } from './projectfile.js';
export const CLOUD_V = 1; let CHUNK = 180_000; const MIN_CHUNK = 20_000, DAY = 864e5;
/** 판 번호 → 문서 이름에 쓰는 꼬리표 */
export const tag = u => Math.round(u * 1000).toString(36);
const bytes = s => new TextEncoder().encode(s).length, err = (code, message = code, cause) => Object.assign(new Error(message, { cause }), { code });
/** 이모지 같은 두 칸짜리 글자를 가르지 않고, 바이트 기준으로 자른다 */
export function split(s, max = CHUNK) { const out = []; let a = 0, n = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i), pair = c >= 0xd800 && c < 0xdc00 && i + 1 < s.length, w = pair ? 4 : c < 128 ? (c === 34 || c === 92 ? 2 : 1) : c < 2048 ? 2 : 3; if (n + w > max && i > a) { out.push(s.slice(a, i)); a = i; n = 0; } n += w; if (pair) i++; } out.push(s.slice(a)); return out; }
export const setChunk = n => { CHUNK = n; }; // 테스트용
const why = e => { const m = `${e?.code || ''} ${e?.name || ''} ${e?.message || e}`; return /permission|denied|forbidden|unauthori/i.test(m) ? 'denied' : /rate|429/i.test(m) ? 'net' : /too.?(large|big|long)|exceeds? the max|document size|1048|payload/i.test(m) ? 'size' : /quota|storage.?full|resource.?exhausted|limit/i.test(m) ? 'full' : 'net'; };
const limit = (p, ms = 30000) => { let t; return Promise.race([p, new Promise((_, r) => { t = setTimeout(() => r(err('net', '응답 없음')), ms); })]).finally(() => clearTimeout(t)); };

/** 못 쓰면 null. use()가 1분 넘게 걸릴 수 있으니 부르는 쪽은 절대 기다리며 멈추지 않는다 */
export async function connect() {
  const use = globalThis.window?.claude?.use; if (typeof use !== 'function') return null;
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')].map(p => Promise.resolve(p).catch(() => null))); if (!db || !user) return null;
  const uid = await Promise.resolve(user.id()).catch(() => null); if (!uid) return null;
  const base = 'data/users/' + uid, at = id => db.doc(`${base}/${id}`);
  const head = (id, d) => ({ id, v: d.v, u: d.u, n: d.n || 0, device: d.device, name: d.name, deleted: !!d.deleted, past: Array.isArray(d.past) ? d.past : null, parts: d.parts || 0, len: d.len, sum: d.sum, json: d.json });
  const isHead = d => d && typeof d.u === 'number' && !d.part;
  return {
    uid,
    /** 바뀔 때마다 on(머리문서 배열). 서버가 확인한 결과만 넘긴다 */
    watch(on, fail) {
      return db.collection(base).onSnapshot(s => { if (s.metadata?.fromCache) return; const all = s.docs.map(d => [d.id, d.data()]);
        on(all.filter(([, d]) => isHead(d)).map(([i, d]) => head(i, d)), all.filter(([, d]) => d?.part).map(([i, d]) => ({ id: i, of: d.of, u: d.u }))); }, e => fail(err(why(e), e?.message, e)));
    },
    /** 서버의 머리 문서 하나. 없으면 null, 서버 확인을 못 했으면 던진다 */
    async head(id) { let s; try { s = await limit(at(id).get()); } catch (e) { throw err(e.code === 'net' ? 'net' : why(e), e?.message, e); } if (s.metadata?.fromCache) throw err('net', '서버 확인 전'); const d = s.exists ? s.data() : null; return isHead(d) ? head(id, d) : null; },
    /** 머리 문서의 집 데이터. 깨졌으면 code 'broken' */
    async body(h) {
      let s = h.json || '';
      if (h.parts) { const got = []; for (let i = 0; i < h.parts; i++) { let p; try { p = await limit(at(`${h.id}~${tag(h.u)}~${i}`).get()); } catch (e) { throw err(why(e), e?.message, e); } if (!p.exists) throw err(p.metadata?.fromCache ? 'net' : 'broken', '조각 없음'); got.push(p.data().s); } s = got.join(''); }
      if (s.length !== h.len || sum(s) !== h.sum) throw err('broken', '지문 다름'); try { return JSON.parse(s); } catch (e) { throw err('broken', '못 읽음', e); }
    },
    async write(id, meta, project, old) {
      const json = project ? JSON.stringify(project) : '';
      for (;;) try {
        const list = split(json); let parts = 0;
        if (list.length > 1) { parts = list.length; for (let i = 0; i < parts; i++) await limit(at(`${id}~${tag(meta.u)}~${i}`).set({ part: true, of: id, u: meta.u, s: list[i] })); }
        await limit(at(id).set({ v: CLOUD_V, ...meta, parts, len: json.length, sum: sum(json), json: parts ? '' : json })); break;
      } catch (e) { const c = e.code === 'net' ? 'net' : why(e); if (c === 'size' && CHUNK > MIN_CHUNK && bytes(json) > MIN_CHUNK) { CHUNK = Math.max(MIN_CHUNK, CHUNK >> 1); continue; } throw err(c, e?.message, e); }
      if (old?.parts && old.u !== meta.u) for (let i = 0; i < old.parts; i++) await at(`${id}~${tag(old.u)}~${i}`).delete().catch(() => {});
    },
    /** 쓰다 끊겨 남은 조각 청소: 머리 문서가 가리키지 않고 하루 지난 것만 */
    async sweep(heads, parts) { for (const p of parts) if (Date.now() - p.u > DAY && !heads.some(h => h.id === p.of && h.u === p.u)) await at(p.id).delete().catch(() => {}); }
  };
}
