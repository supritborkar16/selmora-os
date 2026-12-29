// Screenshots, and Claude's tool for the screen, on a real build in a virtual machine. Start it as updatevm.mjs says, then:
//   node OS/test/screenvm.mjs PORT [folder for pictures]
import { readFileSync, writeFileSync } from 'node:fs';
const [port, dir] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'BAD ', n, x); if (!v) bad++ };
let page; for (let i = 0; i < 90 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(1500) })).json()).find(p => p.type === 'page') } catch {} if (!page) await sleep(1000) }
if (!page) { console.log('BAD  it did not start'); process.exit(1) }
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
let id = 0; const wait = {}; ws.onmessage = m => { m = JSON.parse(m.data); wait[m.id]?.(m.result) };
const js = async e => (await new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })) })).result?.value;
for (let i = 0; i < 120 && await js(`typeof S==='object'&&drawn`) !== true; i++) await sleep(500);
await js(`if(B.classList.contains('locked'))lock(false)`);
await js(`window.tS=new WebSocket('ws://'+location.host+'/api/term?id=updtest');tS.binaryType='arraybuffer';window.tO='';tS.onmessage=e=>{if(typeof e.data!=='string')tO+=new TextDecoder().decode(e.data)};new Promise(r=>{tS.onopen=()=>r(1);setTimeout(r,8000)})`);
let nr = 0; const sh = async (c, s = 40) => { nr++; await js(`tO='';tS.send(new TextEncoder().encode(${JSON.stringify(`${c}; echo "E"${nr}"E"\n`)}))`);
  for (let i = 0; i < s * 4; i++) { const o = await js('tO'); if (o.includes(`E${nr}E`)) return o; await sleep(250) } return 'no answer: ' + await js('tO') };
await sh('PS1=; cd', 60);
const has = async (n, c, re, s) => { const o = (await sh(c, s)).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''); ok(n, re.test(o), re.test(o) ? '' : o.slice(-600)); return o };
await has('nothing failed at the start', 'systemctl --failed --no-legend --plain | wc -l | sed "s/^/N/"', /N0\b/);
await has('programs are there', 'for p in grim slurp wl-copy claude claude-desktop brave-browser spotify; do command -v $p >/dev/null || echo MISS-"$p"; done; echo done"-"list', /^(?![\s\S]*MISS-[a-z])[\s\S]*done-list/);
await has('Claude knows the screen tool', 'grep -c usbkit/screen ~/.private/claude/.claude.json | sed "s/^/N/"', /N1\b/);
const b = Buffer.from(readFileSync(new URL('./screen.py', import.meta.url), 'utf8').replace(/\r/g, '')).toString('base64');
await sh('rm -f /tmp/s.b64'); for (let i = 0; i < b.length; i += 900) await sh(`printf %s ${b.slice(i, i + 900)} >> /tmp/s.b64`);
const o = await has('screen.py ran', 'base64 -d /tmp/s.b64 > /tmp/s.py; python3 /tmp/s.py > /tmp/s.out 2>&1; cat /tmp/s.out', /make two: 2/, 120);
ok('typing', /typed right: True/.test(o)); ok('Esc', /no picture: True/.test(o)); ok('no errors', !/ERROR|Traceback/.test(o), o.slice(-800));
if (dir) for (const n of ['1', '4', '5']) { await sh(`cp /tmp/pic-${n}.jpg ~/Pictures/vm-${n}.png`);
  const d = await js(`fetch('/api/raw?p='+encodeURIComponent('Pictures/vm-${n}.png')).then(r=>r.arrayBuffer()).then(b=>{let s='';for(const x of new Uint8Array(b))s+=String.fromCharCode(x);return btoa(s)})`); if (d) writeFileSync(`${dir}/vm-${n}.png`, Buffer.from(d, 'base64')); }
ws.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
