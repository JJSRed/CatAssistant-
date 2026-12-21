// Screenshots local pages with Chrome over CDP and reports console errors + horizontal overflow.
// Usage: node .claude/preview-shots.mjs <outDir> <width> <height>   (env: ONLY=/path, FULL=1, EVAL="<js>", BASE=url)
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PAGES = ['/']; // add each new page's path here
const [out = '.claude/shots', w = '1440', h = '900'] = process.argv.slice(2);
const BASE = process.env.BASE || 'http://localhost:3001';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const pages = process.env.ONLY ? [process.env.ONLY] : PAGES;
mkdirSync(out, { recursive: true });

const port = 9333;
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shots-'))}`, 'about:blank'], { stdio: 'ignore' });

let target;
for (let i = 0; i < 50 && !target; i++) {
  await new Promise(r => setTimeout(r, 200));
  target = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(t => t.find(x => x.type === 'page')).catch(() => null);
}
if (!target) { chrome.kill(); throw new Error('Chrome did not start'); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0; const waiting = new Map(); const errors = [];
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
});
const send = (method, params = {}) => new Promise(r => { const i = ++id; waiting.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 1, mobile: +w < 600 });

for (const p of pages) {
  errors.length = 0;
  await send('Page.navigate', { url: BASE + p });
  await new Promise(r => setTimeout(r, +(process.env.WAIT || 2500)));
  const { result } = await send('Runtime.evaluate', { expression: 'JSON.stringify({scrollW: document.documentElement.scrollWidth, innerW: innerWidth})', returnByValue: true });
  const extra = process.env.EVAL ? (await send('Runtime.evaluate', { expression: process.env.EVAL, returnByValue: true, awaitPromise: true })).result.result.value : '';
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!process.env.FULL });
  const file = join(out, `${p === '/' ? 'home' : p.slice(1).replaceAll('/', '_')}-${w}.png`);
  writeFileSync(file, Buffer.from(shot.result.data, 'base64'));
  const { scrollW, innerW } = JSON.parse(result.result.value);
  console.log(`${p}  ${file}  scrollW=${scrollW}${scrollW > innerW ? ` OVERFLOW (viewport ${innerW})` : ''}  errors=${errors.length}`);
  errors.forEach(e => console.log('   ! ' + String(e).split('\n')[0]));
  if (extra) console.log(extra);
}
ws.close();
chrome.kill();
