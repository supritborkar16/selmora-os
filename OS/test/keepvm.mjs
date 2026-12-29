// Brave in memory, in a virtual machine on a stick as slow as a cheap one: how long everything waits, and shutting down properly.
//   docker run -d --name selmora-keep --device /dev/kvm -p 127.0.0.1:19225:9223 -v "$PWD/OS/out:/img:ro" -e DISK=/img/usbkit.qcow2 -e SLOW=1 -e RAM=2560 selmora-test
//   node OS/test/keepvm.mjs 19225 selmora-keep 1     then, after it switched itself off:   docker exec -d selmora-keep bash /vm.sh; ... 2
const [port, box, part = '1'] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms)); let bad = 0;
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
await sh('PS1=; cd', 60);
const state = async () => { for (let i = 0; i < 20; i++) { const s = await sh('cat /run/keep/state'); if (/^(ram|stick)$/m.test(s)) return s; await sleep(1000) } return 'none' };
const st = await state(); ok('Brave is kept in memory', /ram/.test(st), st);
if (part === '1') {
  ok('session type', /wayland/.test(await sh('echo $XDG_SESSION_TYPE $WAYLAND_DISPLAY')));
  ok('logs can be read', /kernel/.test(await sh('journalctl -b -k -n 3 --no-pager')));
  ok('ping, file and grim', (await sh('for p in ping file grim; do command -v $p; done')).split('\n').length === 3);
  ok('a picture of the screen', /PNG image/.test(await sh('grim /tmp/s.png; file /tmp/s.png')));
  ok('nothing failed', !(await sh('systemctl --failed --no-legend --plain')).trim(), await sh('systemctl --failed --no-legend --plain'));
  // How long everything waited for the stick in 25 seconds of opening pages. First as it is now, then as it was.
  const pages = ['https://en.wikipedia.org/wiki/USB', 'https://www.debian.org/', 'https://news.ycombinator.com/', 'https://github.com/explore'];
  const stall = async open => { await sh('sync', 60); const at = async () => +(await sh(`awk '/full/{sub("total=","",$5);print "T"$5}' /proc/pressure/io`)).match(/T(\d+)/)[1], a = await at(), t = Date.now();
    for (const p of pages) { await sh(open(p)); await sleep(5500) } return Math.round((await at() - a) / (Date.now() - t) / 10) };
  await sh('/usr/lib/usbkit/open brave', 150); await sleep(4000); const now = await stall(p => `/usr/lib/usbkit/open ${p}`);
  ok('Brave uses the folder in memory', /keep\/brave/.test(await sh(`pgrep -af 'brave/brave --user-data-dir' | head -2`)));
  ok('a program in front: the petals rest', await js(`B.classList.contains('away')`));
  await sh('pkill -f "^/opt/brave.com/brave/brave --user-data-dir"; for i in $(seq 60); do journalctl -u selmora-keep -o cat --no-pager | grep Saved && break; sleep 1; done', 80);
  const log = await sh('journalctl -u selmora-keep -o cat --no-pager'); ok('saved when Brave closes', /Saved/.test(log), log);
  const old = p => `(XDG_CONFIG_HOME=/home/kit/.oldway setsid -f /usr/bin/brave-browser --ozone-platform=wayland --password-store=basic --no-first-run --disk-cache-dir=/tmp/c2 ${p} >/dev/null 2>&1)`;
  await sh(old('about:blank')); await sleep(15000); const was = await stall(old); await sh('pkill -f "^/opt/brave.com/brave/brave"; sleep 3; rm -rf ~/.oldway', 60);
  console.log(`     everything waiting for the stick: ${was}% before, ${now}% now`); ok('it waits less', now < was);
  await sh('/usr/lib/usbkit/open brave', 150); await sleep(3000); await sh('echo kept > /run/keep/brave/Default/selmora-test');
  await js(`API('power',{op:'off'}).catch(()=>{});1`); console.log('     switching off');
} else {
  ok('what was only in memory is there after a restart', /kept/.test(await sh('cat ~/.private/config/BraveSoftware/Brave-Browser/Default/selmora-test')));
  ok('and in memory again', /kept/.test(await sh('cat /run/keep/brave/Default/selmora-test')));
  ok('no half write left', /No such/.test(await sh('ls ~/.private/config/BraveSoftware/Brave-Browser.next')));
}
ws.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
