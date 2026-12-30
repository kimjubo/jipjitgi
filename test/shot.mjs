// node test/shot.mjs <view> [폭] [출력.png] [light|dark] — 화면 찍고 콘솔 오류·가로 넘침 출력
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const { chromium } = createRequire('/')('playwright'); const root = path.resolve(import.meta.dirname, '..');
const T = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0);
const [v = 'start', w = '1280', out = `${process.env.OUT || '/tmp'}/${v}-${w}.png`, theme = 'light'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: +w, height: +w < 700 ? 844 : 900 } });
p.on('console', m => { if (m.type() === 'error' && !/ERR_|fonts|404/.test(m.text())) console.log('CONSOLE', m.text()); }); p.on('pageerror', e => console.log('PAGEERROR', e.stack)); p.on('response', r => { if (r.status() === 404 && !r.url().includes('favicon')) console.log('404', r.url()); });
await p.route(/fonts\.g/, r => r.abort()); await p.goto(`http://localhost:${srv.address().port}/#${v}`); await p.evaluate(t => document.documentElement.dataset.theme = t, theme); await p.waitForTimeout(2500);
console.log('넘침(px):', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), '높이:', await p.evaluate(() => document.documentElement.scrollHeight));
await p.screenshot({ path: out, fullPage: process.env.FULL === '1' }); console.log(out); await b.close(); srv.close();
