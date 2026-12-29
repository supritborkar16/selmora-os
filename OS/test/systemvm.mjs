// Bluetooth, a broken name server and the real Windows keys, in a virtual machine whose image has "btvirt" (two pretend Bluetooth
// parts that can see each other, from bluez-test-tools). Start it with vm.sh, then: node OS/test/systemvm.mjs PORT CONTAINER ['bt dns keys brave']
// Without btvirt in the image, leave out "bt".
import { execFileSync } from 'node:child_process';
const [port, box, JOBS = 'bt dns keys brave'] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'BAD ', n, x); if (!v) bad++ };
let page; for (let i = 0; i < 90 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(1500) })).json()).find(p => p.type === 'page') } catch {} if (!page) await sleep(1000) }
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
let id = 0; const wait = {}; ws.onmessage = m => { m = JSON.parse(m.data); wait[m.id]?.(m.result) };
const js = async e => { const r = await new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })) }); if (r.exceptionDetails) return 'ERR ' + r.exceptionDetails.exception?.description; return r.result.value };
const until = async (e, s = 20) => { let v; for (let i = 0; i < s * 2; i++) { v = await js(e); if (v && !String(v).startsWith('ERR')) return v; await sleep(500) } console.log('   last:', v); return false };
const key = (...k) => execFileSync('docker', ['exec', box, 'python3', '-c', `import socket,json
s=socket.socket(socket.AF_UNIX);s.connect('/tmp/qmp');f=s.makefile('rw');f.readline()
for c in ({'execute':'qmp_capabilities'},{'execute':'send-key','arguments':{'keys':[{'type':'qcode','data':k} for k in '${k.join(' ')}'.split()]}}): f.write(json.dumps(c)+'\\n');f.flush();f.readline()`]);
await until(`typeof S==='object'&&drawn`, 60); await js(`if(B.classList.contains('locked'))lock(false)`);
const bt = o => js(`API('bt?scan=1'${o ? ',' + JSON.stringify(o) : ''}).then(r=>r,x=>({err:x.message}))`);
let s = await until(`API('wifi').then(s=>s.net==='full'&&s)`, 60); ok('internet is really there', s);
let r = {};
if (JOBS.includes('bt')) {
  ok('kit may use Bluetooth', await until(`API('bt?scan=1').then(r=>r.has)`, 20), JSON.stringify(await bt()));
r = await bt({ on: false }); ok('Bluetooth off', r.on === false, r.err); r = await bt({ on: true }); await sleep(500); r = await bt(); ok('Bluetooth on', r.on === true, r.err);
}
const pc = await js(`API('pc').then(r=>r,x=>x.message)`); console.log('   pc', JSON.stringify(pc)); ok('PC page', pc.about?.mem > 1e8);
// A shell in the machine, to play the other device and to break the name server.
await js(`window.tShell=new WebSocket('ws://'+location.host+'/api/term?id=test');tShell.binaryType='arraybuffer';window.tOut='';tShell.onmessage=e=>{if(typeof e.data!=='string')tOut+=new TextDecoder().decode(e.data)};new Promise(r=>{tShell.onopen=()=>r(1);tShell.onclose=tShell.onerror=e=>r('closed '+e.code);setTimeout(r,5000,'state '+tShell.readyState)})`);
console.log('   shell', await js('tShell.readyState'));
const sh = async (c, s = 1500) => { await js(`tOut='';tShell.send(new TextEncoder().encode(${JSON.stringify(c + '\n')}))`); await sleep(s); return js('tOut') };
if (JOBS.includes('bt')) {
  const all = await sh('bluetoothctl list'), macs = [...new Set(all.match(/([0-9A-F]{2}:){5}[0-9A-F]{2}/g))]; console.log('   parts', macs.join(' '));
  // The page uses the first part. The other one plays a device that wants to be found. Searching the old way does not work between pretend parts.
  await sh('bluetoothctl', 1500); await sh('default-agent', 500); await sh('select ' + macs.sort().pop(), 500);
  for (const c of ['system-alias Pretend', 'discoverable on', 'pairable on', 'advertise.name Pretend', 'advertise.discoverable on', 'advertise on']) await sh(c, 600);
  const d = await until(`API('bt?scan=1').then(r=>r.list.find(d=>d.n.startsWith('Pretend'))||0)`, 25); ok('a device nearby is found', d, JSON.stringify(d));
  if (d) {
    const id = d.id; await js(`window.J=0;API('bt',{do:'join',id:'${id}'}).then(r=>J=r,x=>J={err:x.message});1`);
    const q = await until(`API('bt').then(r=>r.ask)`, 10); ok('the number to compare is shown', q?.same, JSON.stringify(q));
    if (q) { await sh('yes', 800); await js(`API('bt',{answer:true})`) }
    const j = await until('J', 90); console.log('   joined', JSON.stringify(j)); const l = await js(`API('bt').then(r=>r.list.find(d=>d.id==='${id}'))`); ok('it is paired', l?.paired, JSON.stringify(l));
    console.log('   other side', JSON.stringify((await js('tOut')).slice(-500)));
    if (l?.paired) { await bt({ do: 'forget', id }); await sleep(800); ok('forget', !(await js(`API('bt').then(r=>r.list.some(d=>d.id==='${id}'&&d.paired))`))) } }
  await sh('quit', 800);
}
if (JOBS.includes('dns')) {
  await sh(`nmcli device modify $(nmcli -t -f DEVICE,TYPE d | sed -n 's/:ethernet//p') ipv4.ignore-auto-dns yes ipv4.dns 192.0.2.1 ipv6.ignore-auto-dns yes; cat /etc/resolv.conf`, 2500); console.log('   ', (await js('tOut')).match(/nameserver.*/g));
  ok('a dead name server is noticed and replaced', await until(`API('wifi').then(s=>s.net==='full'&&s.fixed)`, 60), await js(`API('wifi').then(s=>s.net+' '+s.fixed)`));
  console.log('   ', (await sh('clear; cat /etc/resolv.conf; tail -30 ~/.usbkit/network.txt')).match(/nameserver.*|== .*/g));
}
if (JOBS.includes('keys')) for (const [k, e, n] of [[['spc'], `B.classList.contains('launch')`, 'Windows+Space'], [['esc'], '', ''], [['i'], `desks[cur].w.some(w=>w.id==='settings')`, 'Windows+I'], [['q'], `!desks[cur].w.some(w=>w.id==='settings')`, 'Windows+Q'], [['t'], `desks[cur].w.some(w=>w.id==='term')`, 'Windows+T'], [['3'], 'cur===2', 'Windows+3'], [['1'], 'cur===0', 'Windows+1']]) {
  if (!n) { await js(`toggle('launch',false)`); continue } key('meta_l', ...k); ok(n, await until(e, 6)) }
if (JOBS.includes('brave')) { key('meta_l', 'b'); ok('Windows+B opens Brave', await until(`!document.hasFocus()`, 90)); await sleep(2000);
key('meta_l', 'q'); ok('Windows+Q closes Brave', await until(`document.hasFocus()`, 12)); ok('the desktop is still there', await js('drawn') === true) }
ws.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
