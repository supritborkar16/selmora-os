// How long the first start takes on a stick as slow as a cheap one, and what it reads and writes.
//   docker run -d --rm --name selmora-slow --device /dev/kvm -p 127.0.0.1:19224:9223 -v "$PWD/OS/out/stick:/img:ro" -e DISK=/img/selmora.img -e FMT=raw -e SIZE=57G -e SLOW=1 -e RAM=3000 selmora-test
//   node OS/test/slow.mjs 19224 selmora-slow
import { execFileSync } from 'node:child_process';
const [port, box] = process.argv.slice(2), t0 = Date.now(), sleep = ms => new Promise(r => setTimeout(r, ms)), sec = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
const io = () => { try { return execFileSync('docker', ['exec', box, 'python3', '-c', `import socket,json
s=socket.socket(socket.AF_UNIX);s.connect('/tmp/qmp');f=s.makefile('rw')
f.readline()
def q(c):
    f.write(json.dumps({'execute':c})+'\\n');f.flush()
    while 1:
        r=json.loads(f.readline())
        if 'return' in r: return r['return']
q('qmp_capabilities')
for d in q('query-blockstats'):
    if d.get('device')=='d': x=d['stats'];print('read %d MB in %d, wrote %d MB in %d, flushes %d'%(x['rd_bytes']/1e6,x['rd_operations'],x['wr_bytes']/1e6,x['wr_operations'],x['flush_operations']))`], { encoding: 'utf8' }).trim() } catch { return 'no answer' } };
let seen = 0, last = 0;
for (;;) {
  try {
    const p = (await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(1500) })).json()).find(x => x.type === 'page' && x.url.startsWith('http://127.0.0.1:7070'));
    if (p) { if (!seen++) console.log('page exists after', sec(), '|', io());
      const ws = new WebSocket(p.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`));
      const ok = await new Promise(r => { setTimeout(r, 3000, false); ws.onerror = () => r(false); ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: 'drawn&&!!document.querySelector("#wid *")' } })); ws.onmessage = m => r(JSON.parse(m.data).result?.result?.value === true) }); ws.close();
      if (ok) { console.log('DESKTOP DRAWN after', sec(), '|', io()); break } }
  } catch {}
  if (Date.now() - last > 20000) { last = Date.now(); console.log(sec(), io()) }
  if (Date.now() - t0 > 480000) { console.log('gave up after', sec()); process.exit(1) }
  await sleep(500);
}
