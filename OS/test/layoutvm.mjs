// The layout of a stick, in a virtual machine: the first start adds the second system and SELMORA, files end up where Windows can see them.
//   docker run -d --name selmora-lay --device /dev/kvm -p 127.0.0.1:19241:9223 -v "$PWD/OS/out:/img:ro" -e DISK=/img/usbkit.qcow2 -e SIZE=16G -e RAM=2560 selmora-test
//   node OS/test/layoutvm.mjs 19241 first     then it switches off.   Start it again on the same /tmp/run.qcow2:   docker exec -d selmora-lay bash /vm.sh
//   node OS/test/layoutvm.mjs 19241 again [the version that should run]
// SMALL=1: a stick with no room for a second system.
const [port, part, want] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'BAD ', n, v ? '' : x); if (!v) bad++ };
let page; for (let i = 0; i < 150 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(1500) })).json()).find(p => p.type === 'page') } catch {} if (!page) await sleep(1000) }
if (!page) { console.log('BAD  it did not start'); process.exit(1) }
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
let id = 0; const wait = {}; ws.onmessage = m => { m = JSON.parse(m.data); wait[m.id]?.(m.result) };
const js = async e => (await new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })) })).result?.value;
for (let i = 0; i < 120 && await js(`typeof S==='object'&&drawn`) !== true; i++) await sleep(500);
await js(`if(B.classList.contains('locked'))lock(false)`);
await js(`window.tS=new WebSocket('ws://'+location.host+'/api/term?id=laytest');tS.binaryType='arraybuffer';window.tO='';tS.onmessage=e=>{if(typeof e.data!=='string')tO+=new TextDecoder().decode(e.data)};new Promise(r=>{tS.onopen=()=>r(1);setTimeout(r,8000)})`);
let nr = 0; const sh = async (c, s = 40) => { const e = `E${++nr}E`; await js(`tO='';tS.send(new TextEncoder().encode(${JSON.stringify(`clear; ${c}; echo "E"${nr}"E"\n`)}))`);
  for (let i = 0; i < s * 4; i++) { const o = (await js('tO')).replace(/\x1b(\[[0-9;?]*[A-Za-z]|[=>])/g, '').replace(/\r/g, ''), n = o.indexOf('\n'), z = o.indexOf(e, n); if (n >= 0 && z > 0) return o.slice(n + 1, z).trim(); await sleep(250) }
  return 'no answer: ' + (await js('tO')).slice(-300) };
const API = (p, b) => js(`fetch('/api/${p}',{method:'POST',headers:{'Content-Type':'application/json'},body:${JSON.stringify(JSON.stringify(b))}}).then(r=>r.json()).then(JSON.stringify)`);
await sh('PS1=; cd', 60);
for (let i = 0; i < 90 && !/^inactive|^failed/.test(await sh('systemctl show -P ActiveState selmora-grow; systemctl show -P ActiveState selmora-good')) ; i++) await sleep(1000);
for (let i = 0; i < 30 && /activating/.test(await sh('systemctl show -P ActiveState selmora-good')); i++) await sleep(1000);
console.log((await sh('lsblk -o NAME,SIZE,FSTYPE,LABEL,PARTLABEL /dev/sda; journalctl -b -u selmora-grow -u selmora-good -u selmora-shared -o cat --no-pager | tail -20')).replace(/^/gm, '     '));
const names = await sh('lsblk -no PARTLABEL /dev/sda'); ok('all parts are there', (process.env.SMALL ? /selmora-boot\s+selmora-a\s+selmora-data\s+SELMORA$/ : /selmora-boot\s+selmora-a\s+selmora-data\s+selmora-b\s+SELMORA$/).test(names), names);
ok('documents are on the part Windows can open', /exfat/.test(await sh('findmnt -no FSTYPE ~/Documents')) && /exfat/.test(await sh('findmnt -no FSTYPE ~/SELMORA')), await sh('findmnt -R ~'));
ok('settings and logins are not', /ext4/.test(await sh('findmnt -no FSTYPE ~')) && !/exfat/.test(await sh('findmnt -no FSTYPE -T ~/.private')));
ok('SELMORA is not also opened as a strange drive', !(await sh('ls /run/selmora 2>/dev/null')).trim());
ok('nothing failed', !(await sh('systemctl --failed --no-legend --plain')).trim(), await sh('systemctl --failed --no-legend --plain'));
if (part === 'first') {
  await API('do', { op: 'new', p: 'Documents', n: 'essay.txt' }); await API('do', { op: 'write', p: 'Documents/essay.txt', text: 'written in Selmora' });
  ok('a file made on the desktop', (await sh('cat ~/SELMORA/Documents/essay.txt')) === 'written in Selmora', await sh('cat ~/SELMORA/Documents/essay.txt'));
  await sh('mkdir -p ~/Documents/old/deep; echo x > ~/Documents/old/deep/f'); let r = await API('do', { op: 'trash', p: 'Documents/old' }); ok('a folder goes to the trash', !/error/.test(r) && /gone/.test(await sh('[ -e ~/Documents/old ] || echo gone')), r);
  r = await API('do', { op: 'restore', p: 'old' }); ok('and comes back', (await sh('cat ~/Documents/old/deep/f')) === 'x', r);
  ok('Documents itself has to stay', /error/.test(await API('do', { op: 'trash', p: 'Documents' })) && /essay/.test(await sh('ls ~/Documents')));
  await sh('mkdir -p ~/.private/claude; echo login > ~/.private/claude/t; sync');
} else {
  ok('the document is still there', (await sh('cat ~/Documents/essay.txt')) === 'written in Selmora'); ok('the login is still there', (await sh('cat ~/.private/claude/t')) === 'login');
  if (want) ok(`version ${want} runs`, (await sh('cat /proc/cmdline')).includes(`selmora.version=${want}`), await sh('cat /proc/cmdline'));
  console.log('     from Windows:', await sh('cat ~/SELMORA/from-windows.txt 2>/dev/null; cat ~/Documents/homework.txt 2>/dev/null'));
}
console.log('     version:', (await sh('cat /proc/cmdline')).match(/selmora-[ab] selmora\.version=\d+/)?.[0]);
await js(`fetch('/api/power',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"op":"off"}'}).catch(()=>{});1`); await sleep(500);
ws.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
