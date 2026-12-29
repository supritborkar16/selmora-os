// An older stick, used once, updated with write-stick.ps1's own code, then started again: are the files and logins still there?
//   docker run -d --name selmora-upd --device /dev/kvm -p 127.0.0.1:19231:9223 -v "$PWD/OS/out/stick:/img:ro" -v "$PWD/OS/test/vm.sh:/vm.sh:ro" -e DISK=/img/OLD.img -e FMT=raw -e SIZE=4G -e RAM=2560 selmora-test
//   node OS/test/updatevm.mjs 19231 1    (leaves things behind and switches off). Take /tmp/run.qcow2 out as a raw file and run
//   [Stick]::Update on it. Then start a container with that file as DISK, and: node OS/test/updatevm.mjs 19231 2
const [port, part] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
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
const L = '~/.private/config/BraveSoftware/Brave-Browser/Default';
await sh('PS1=; cd');
if (part === '1') {
  await sh(`mkdir -p ${L} ~/.private/claude ~/Documents; head -c 3000000 /dev/urandom > ${L}/upd; echo login > ~/.private/claude/upd; echo mine > ~/Documents/upd; md5sum ${L}/upd ~/.private/claude/upd ~/Documents/upd > ~/upd.md5; sync`);
  ok('things left behind', /upd: OK[\s\S]*upd: OK[\s\S]*upd: OK/.test(await sh('md5sum -c ~/upd.md5')));
} else {
  const r = await sh('md5sum -c ~/upd.md5'); ok('files and logins are the same after the update', (r.match(/upd: OK/g) || []).length === 3, r);
  ok('they are on the stick, not in memory', /\/dev\/sd/.test(await sh('findmnt -no SOURCE ~')));
  ok('nothing failed', !/failed/.test((await sh('systemctl --failed --no-legend --plain')).replace(/--failed/g, '')));
}
// Which system this is: changes when the system file does.
console.log('     system:', (await sh('stat -c "SQ%s" /run/live/medium/live/filesystem.squashfs')).match(/SQ\d+/)?.[0]);
if (part === '1') await js(`API('power',{op:'off'}).catch(()=>{});1`);
ws.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
