// 첫 화면 글상자 → 안 고르기 → 말로 고치기 → 안 바꾸기 → 성적표까지 실제로 눌러 본다. 사용: node test/talk-ui.mjs
import { createRequire } from 'module'; import assert from 'assert'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire('/')('playwright'), root = path.resolve(import.meta.dirname, '..'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
/** 설정판의 한 화면으로 간다: 휴대폰이면 시트를 올리고, 다른 판이면 집 정보로 돌아간 뒤 줄을 누른다 */
const tab = async (p, t) => { if (!await p.isVisible('.v-plan .side')) { await p.click('#pl-open'); await p.waitForTimeout(450); } if (await p.isVisible('#pl-back')) await p.click('#pl-back'); await p.click(`#pl-tab-${t}`); await p.waitForTimeout(450); };
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
await Promise.all([1280, 390].map(async W => {
  const p = await (await b.newContext({ viewport: { width: W, height: 844 }, hasTouch: W < 700, isMobile: W < 700 })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/ERR_|404/.test(m.text()) && errs.push(m.text())); await p.route(/fonts\.g/, r => r.abort());
  const over = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth), out = () => p.textContent('.tk-out'), on = () => p.$$eval('.drafts [aria-pressed=true] b', e => e.map(x => x.textContent).join()), size = () => p.textContent('.strip');
  await p.goto(`http://localhost:${srv.address().port}/#start`); await p.waitForSelector('#need'); assert.equal(await p.locator('.n-quick button').count(), 4);
  await p.click('.n-quick button >> nth=2'); await p.waitForSelector('.n-list'); assert.ok(await p.locator('.n-list button').count() >= 3, '안이 셋 이상'); assert.ok(await over() <= 0);
  await p.click('.n-list button >> nth=0'); await p.waitForSelector('#pl-talk'); await p.waitForTimeout(400); assert.equal(await on(), '가안'); const before = await size();
  const say = async t => { await p.fill('#pl-talk', t); await p.press('#pl-talk', 'Enter'); await p.waitForTimeout(250); return out(); };
  assert.match(await say('안방 50cm 넓혀 줘'), /안방.*넓혔어/); assert.equal(await on(), '가안 고침'); await p.click('.tk-act .btn'); await p.waitForTimeout(250); assert.equal(await on(), '가안'); assert.equal(await size(), before);
  assert.match(await say('뭐시기 해 줘'), /못 알아들었어/); assert.equal(await p.locator('text=AI로 다시 읽기').count(), 0, 'AI 없는 곳에선 단추도 없다');
  assert.match(await say('안방 50cm 넓혀 줘'), /넓혔어/); await p.click('.drafts button >> nth=1'); await p.waitForTimeout(250); assert.equal(await on(), '나안'); await p.click('#undo'); await p.waitForTimeout(250); assert.equal(await on(), '가안 고침', '손으로 고친 것이 되돌리기로 살아난다');
  await tab(p, 'review'); for (const id of ['sum', 'use', 'rooms', 'law', 'fire', 'heat', 'cost']) await p.click(`#pl-rp-${id} summary`); assert.match(await p.textContent('.rpt'), /법적 효력은 없어/); assert.ok(await over() <= 0);
  await p.click('#pl-rp-cost .btn'); await p.waitForFunction(() => location.hash === '#budget'); await p.goto(p.url().replace('budget', 'plan')); await p.waitForSelector('#pl-talk'); await say('2층 올려 줘'); await p.waitForSelector('dialog[open]');
}));
await b.close(); srv.close(); assert.deepEqual(errs, []); console.log('말로 고치기 화면: 첫 화면 → 안 → 말 → 성적표 통과');
