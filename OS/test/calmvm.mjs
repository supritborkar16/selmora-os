// Does the PC stay usable while Brave's folder is saved to a slow stick? Compares two versions of "keep", in a virtual machine started as in keepvm.mjs:
//   node OS/test/calmvm.mjs PORT BOX - keep.old OS/system/usr/lib/usbkit/keep
import { readFileSync } from 'node:fs';
const [port, box, part = '1', ...versions] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'BAD ', n, x); if (!v) bad++ };
let page; for (let i = 0; i < 300 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(1500) })).json()).find(p => p.type === 'page') } catch {} if (!page) await sleep(1000) }
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
let id = 0; const wait = {}; ws.onmessage = m => { m = JSON.parse(m.data); wait[m.id]?.(m.result) };
const js = async e => { const r = await new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })) }); return r.exceptionDetails ? 'ERR ' + r.exceptionDetails.exception?.description : r.result.value };
for (let i = 0; i < 240 && await js(`typeof S==='object'&&drawn`) !== true; i++) await sleep(500);
await js(`if(B.classList.contains('locked'))lock(false)`);
await js(`window.tShell=new WebSocket('ws://'+location.host+'/api/term?id=keeptest');tShell.binaryType='arraybuffer';window.tOut='';tShell.onmessage=e=>{if(typeof e.data!=='string')tOut+=new TextDecoder().decode(e.data)};new Promise(r=>{tShell.onopen=()=>r(1);setTimeout(r,8000)})`);
// Runs a command in the machine's own terminal and gives back what it said.
let nr = 0; const sh = async (c, s = 30) => { const e = `E${++nr}E`; await js(`tOut='';tShell.send(new TextEncoder().encode(${JSON.stringify(`clear; ${c}; echo "E"${nr}"E"\n`)}))`);
  for (let i = 0; i < s * 4; i++) { const o = (await js('tOut')).replace(/\x1b(\[[0-9;?]*[A-Za-z]|[=>])/g, '').replace(/\r/g, ''), n = o.indexOf('\n'), z = o.indexOf(e, n);
    if (n >= 0 && z > 0) return o.slice(n + 1, z).trim(); await sleep(250) }
  return 'no answer: ' + (await js('tOut')).slice(-300) };
await js(`tShell.send(new TextEncoder().encode('\\x03'))`); await sh('PS1=; cd', 60);
const state = async () => { for (let i = 0; i < 20; i++) { const s = await sh('cat /run/keep/state'); if (/^(ram|stick)$/m.test(s)) return s; await sleep(1000) } return 'none' };
const st = await state(); ok('Brave is kept in memory', /ram/.test(st), st);
console.log('     sound:', await sh('ps -eo cls,rtprio,ni,comm -L | grep -E "pipewire|wireplumber|data-loop" | sort -u'));
ok('the sound goes first', /(FF|RR) +\d+/.test(await sh('ps -eLo cls,rtprio,comm | grep -E "data-loop|pipewire"')));
{ const f = (await sh('systemctl --failed --no-legend --plain')).trim(); ok('nothing failed', !f, f + (f ? await sh(`journalctl -b -u ${f.split(' ')[0]} -o cat --no-pager | tail -4`) : '')) }
const M = String.raw`import os,subprocess,sys,time,signal
i=sys.argv[1]; R=f'/dev/shm/r{i}'; H=f'/home/kit/calm{i}'; subprocess.run(['pkill','-9','-f','/tmp/k[0-9].py']); subprocess.run(['rm','-rf',R,H]); os.makedirs(R); os.makedirs(H)
p=subprocess.Popen(['python3','-u',f'/tmp/k{i}.py'],env={**os.environ,'HOME':H,'KEEP_RAM':R},stdout=open(R+'/log','w')); time.sleep(6)
os.makedirs(R+'/brave/Default/x'); open(R+'/brave/Local State','w').write('{}')
for n in range(100): open(f'{R}/brave/Default/x/{n}','wb').write(os.urandom(200<<10))
psi=lambda: int(open('/proc/pressure/io').read().split('full')[1].split('total=')[1])
os.symlink(f'x-{os.getpid()}',R+'/brave/SingletonLock'); time.sleep(4); os.remove(R+'/brave/SingletonLock')
t0=time.monotonic(); a=psi(); w=[]; said=''
while time.monotonic()-t0<110 and 'Saved' not in said:
    t=time.monotonic(); fd=os.open(H+'/probe',os.O_WRONLY|os.O_CREAT); os.write(fd,os.urandom(8192)); os.fsync(fd); os.close(fd); w.append(time.monotonic()-t); time.sleep(.5); said=open(R+'/log').read()
T=time.monotonic()-t0; w.sort()
print(f'RESULT everything waiting {(psi()-a)/T/1e4:.0f}%, small writes: middle {w[len(w)//2]:.2f} s, longest {w[-1]:.2f} s, {len(w)} in {T:.0f} s;',said.strip().split(chr(10))[-1]); p.send_signal(signal.SIGTERM); p.wait()`;
const put = async (d, to) => { const b = Buffer.from(d).toString('base64'); await sh(`rm -f ${to}.b`); for (let j = 0; j < b.length; j += 3000) await sh(`echo ${b.slice(j, j + 3000)} >> ${to}.b`); await sh(`base64 -d ${to}.b > ${to}`) };
await put(M, '/tmp/m.py');
for (const [i, f] of versions.entries()) {
  await put(readFileSync(f), `/tmp/k${i}.py`);
  // 20 MB in 100 files, all new. Every half second something else wants to write 8 KB.
  const r = await sh(`sync; python3 /tmp/m.py ${i}`, 170);
  console.log('    ', f.split(/[\\/]/).pop(), r.split('\n').filter(x => /^RESULT|Error|no answer/.test(x)).join(' '));
}
ws.close(); process.exit(bad ? 1 : 0);
