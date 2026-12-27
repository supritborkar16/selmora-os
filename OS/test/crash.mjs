// Breaks the running system on purpose and checks that the desktop comes back.
//   docker build -f OS/Dockerfile --target test -t selmora-test .
//   docker run -d --rm --name selmora-test --device /dev/kvm -p 127.0.0.1:19223:9223 -v "$PWD/OS/out:/img:ro" -e DISK=/img/usbkit.qcow2 selmora-test
//   node OS/test/crash.mjs 19223 start disks css renderer helper browser screen full memory hang
// Never on a disk that holds a real login: the test door gives full control. "broken" needs a fresh machine.
const [port, ...want] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
let ws, id = 0, wait = {}; const t0 = Date.now(), sec = t => ((Date.now() - t) / 1000).toFixed(1) + ' s';
async function join() {
  const L = await (await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(1500) })).json();
  const p = L.find(x => x.type === 'page' && x.url.startsWith('http://127.0.0.1:7070')); if (!p) throw Error('no page');
  ws?.close(); ws = new WebSocket(p.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); wait = {};
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; setTimeout(j, 2000, Error('slow')) });
  ws.onmessage = m => { const d = JSON.parse(m.data); wait[d.id]?.(d) };
}
const cmd = (method, params = {}, ms = 4000) => new Promise((r, j) => { const n = ++id; wait[n] = r; ws.send(JSON.stringify({ id: n, method, params })); setTimeout(j, ms, Error('no answer')) });
const js = async (expression, ms) => { const d = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, ms); if (d.result?.exceptionDetails) throw Error(d.result.exceptionDetails.exception?.description || 'error'); return d.result?.result?.value };
// The page is back when it answers, was drawn, and is not the page from before.
async function back(limit) { const t = Date.now(); for (;;) { try { await join(); if (await js('drawn&&!window.old&&!!document.querySelector("#wid *")', 1500)) return sec(t) } catch {} if (Date.now() - t > limit * 1000) throw Error(`not back after ${limit} s`); await sleep(400) } }
const mark = () => js('window.old=1');
// Runs a command in a real terminal of the desktop, as its user. The marks are split, so the typed line itself does not match.
const sh = (c, ms = 8000) => js(`new Promise(r=>{const s=new WebSocket('ws://'+location.host+'/api/term');s.binaryType='arraybuffer';let o='';const e=()=>{s.close(1000);r((o.split('@@A')[1]||'').split('@@B')[0].trim())};
  s.onopen=()=>s.send(new TextEncoder().encode(${JSON.stringify(`echo '@@'A; ${c}; echo '@@'B\n`)}));s.onmessage=m=>{if(typeof m.data==='string')return;o+=new TextDecoder().decode(m.data);if(o.includes('@@B'))e()};setTimeout(e,${ms - 1000})})`, ms);
const T = {
  async start() { return 'desktop drawn after ' + await back(150) },
  async disks() { const r = await sh('cat /sys/block/nvme0n1/ro /sys/block/sda/ro; echo $(cat /sys/block/nvme0n1/nvme0n1p*/ro); findmnt -no SOURCE /home/kit; grep -c nvme /proc/mounts; swapon --noheadings --show=NAME; id -Gn; systemctl is-active earlyoom; sysctl -n vm.dirty_bytes');
    const L = r.split(/\r?\n/).map(x => x.trim()); if (L[0] !== '1' || L[1] !== '0' || L[2] !== '1 1' || !L[3].startsWith('/dev/sda') || L[4] !== '0' || !r.includes('zram') || /\binput\b/.test(r)) throw Error(L.join(' | ')); return L.join(' | ') },
  async renderer() { await sh('echo kept > ~/kept; sync'); await mark(); sh("pkill -9 -f 'type=renderer.*'").catch(() => {}); const t = await back(40); if (await sh('cat ~/kept') !== 'kept') throw Error('file lost'); return 'back after ' + t },
  // A window with a running program has to come back, still running.
  async windows() {
    const id = await js("openW('term').sid"); await sleep(2500); await cmd('Input.insertText', { text: 'sleep 98765' }); for (const type of ['keyDown', 'keyUp']) await cmd('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined });
    await sleep(2500); const pid = await sh('pgrep -x sleep -a | grep 98765 | cut -d" " -f1'); if (!+pid) throw Error('the program did not start: ' + pid);
    await mark(); sh("pkill -9 -f 'type=renderer.*'").catch(() => {}); const t = await back(40); await sleep(5000);
    const now = await js("JSON.stringify(desks.flatMap(d=>d.w).map(w=>w.id+' '+w.sid))"), run = await sh('pgrep -x sleep -a | grep 98765 | cut -d" " -f1');
    if (now !== JSON.stringify(['term ' + id])) throw Error('windows: ' + now); if (run !== pid) throw Error('the program ended'); await js("closeW(desks.flatMap(d=>d.w)[0])"); await sleep(2000);
    if (await sh('pgrep -x sleep -a | grep -c 98765') !== '0') throw Error('closing the window did not end the program'); return `terminal and its program came back after ${t}, and closing the window ended both` },
  // A program window over the desktop hides it. That must not be taken for a freeze.
  async covered() {
    const n = await sh('wc -l < $XDG_RUNTIME_DIR/desktop.starts'); await mark();
    await sh('WAYLAND_DISPLAY=wayland-0 LIBGL_ALWAYS_SOFTWARE=1 setsid -f brave-browser --ozone-platform=wayland --user-data-dir=/tmp/cover --no-first-run --password-store=basic --start-fullscreen about:blank >/dev/null 2>&1; sleep 1'); await sleep(85000);
    const w = await sh('WAYLAND_DISPLAY=wayland-0 wlrctl toplevel list'); if (!/brave/i.test(w)) throw Error('no Brave window: ' + w); if (!await js('window.old') || await sh('wc -l < $XDG_RUNTIME_DIR/desktop.starts') !== n) throw Error('the desktop was restarted');
    await sh('pkill -f /tmp/cover'); return 'Brave covered it for 85 s, not restarted' },
  async browser() { await mark(); sh('kill -9 $(cat $XDG_RUNTIME_DIR/desktop.pid)').catch(() => {}); return 'back after ' + await back(40) },
  async screen() { await mark(); sh('pkill -9 -x cage; pkill -9 -x labwc').catch(() => {}); const t = await back(40); await sh('true'); return 'back after ' + t },
  async helper() { sh("pkill -9 -f usbkit/helper").catch(() => {}); await sleep(6000); await join(); if (await sh('echo fine') !== 'fine') throw Error('terminal did not come back'); return 'terminal works again, page stayed' },
  async hang() { await mark(); js('for(;;);').catch(() => {}); return 'back after ' + await back(95) },
  async css() { await js("set({css:'body{display:none!important}'})"); for (const type of ['keyDown', 'keyUp']) await cmd('Input.dispatchKeyEvent', { type, modifiers: 3, key: '0', code: 'Digit0', windowsVirtualKeyCode: 48 }); await sleep(300); const v = await js('getComputedStyle(document.body).display+S.css'); if (v !== (await js('getComputedStyle(document.body).display'))) throw Error(v); if (v === 'none') throw Error('still hidden'); return 'Ctrl+Alt+0 brought it back' },
  async memory() {
    await mark(); const t = Date.now(); let end, worst = 0;
    sh("python3 -c 'while 1: globals().setdefault(\"a\",[]).append(b\"x\"*9999999)'; echo ended $?", 58000).then(r => end = r || 'cut off', e => end = 'lost: ' + e.message);
    while (!end) { const a = Date.now(); await js('1', 20000); worst = Math.max(worst, Date.now() - a); await sleep(250) }
    if (!/ended (137|143)/.test(end)) throw Error(end.slice(-200)); if (!await js('window.old')) throw Error('the desktop was restarted');
    return `memory hog ended after ${sec(t)}, desktop stayed, longest wait ${worst} ms` },
  async full() {
    const left = await sh('fallocate -l $(df --output=avail -B1 ~ | tail -1) ~/big; dd if=/dev/zero of=~/big2 bs=64k 2>/dev/null; sync; df --output=avail ~ | tail -1', 20000); if (+left > 64) throw Error(left + ' KB still free');
    await mark(); sh('kill $(cat $XDG_RUNTIME_DIR/desktop.pid)').catch(() => {}); let t; try { t = await back(60) } finally { await join().then(() => sh('rm -f ~/big ~/big2; echo ok > ~/after; sync')).catch(() => {}) }
    if (await sh('cat ~/after') !== 'ok') throw Error('cannot save after'); return `restarted with ${left} KB free, back after ` + t },
  // A saved setting that makes the start-up fail. Safe mode has to come, and the settings must still be there.
  // For a power cut: save one file for sure, then keep writing while the machine is switched off from outside.
  async writing() { const v = 'v' + Date.now(); await sh(`echo ${v} > ~/sure; sync`); await js(`(async()=>{for(let i=0;i<1e5;i++)await API('do',{op:'write',p:'note.txt',text:('line '+i+'\\n').repeat(9000)+'END'}).catch(()=>{})})();API('do',{op:'new',p:'',n:'note.txt'}).catch(()=>{});1`); await sleep(2500); return v },
  // Nothing may have restarted yet: a slow PC (docker run --cpus 1) is not a broken one.
  async once() { if (!await js("typeof named==='function'&&/shell/.test(APPS.term.make)&&!!APPS.power")) throw Error('real.js did not load to its end'); await sleep(25000); const r = await sh('cat $XDG_RUNTIME_DIR/desktop.starts; cut -d. -f1 /proc/uptime'); if (r.split('\n').length !== 2) throw Error('restarted: ' + r); return 'started once, running for ' + r.split('\n')[1] + ' s' },
  async plain() { if (!(await js("API('stats')")).safe || !(await sh('cat /proc/cmdline')).includes('selmora.plain')) throw Error('not in safe mode'); return 'safe mode chosen in the start menu' },
  async memorystart() { const r = await sh('grep -c /dev/sd /proc/mounts; timedatectl show -p LocalRTC --value; grep -E "^HandleLid" /etc/systemd/logind.conf.d/selmora.conf | head -1'); if (!/^0\s+yes/.test(r)) throw Error(r); return 'nothing is used from the stick, clock in local time' },
  async after() { const r = await sh('cat ~/sure; tail -c 3 ~/note.txt; echo; touch ~/w && echo can write'); if (!/^v\d+\s+END\s+can write$/.test(r)) throw Error(r); return r.replace(/\s+/g, ' ') },
  async broken() {   // needs a fresh machine: earlier crashes count too
    if ((await js("API('stats')")).safe) throw Error('already in safe mode before the test');
    await js(`localStorage.setItem('usbkit-now',JSON.stringify({widgets:[{t:'constructor',x:1,y:1,w:1,h:1}]}));1`); await sleep(6000); await mark(); sh('kill $(cat $XDG_RUNTIME_DIR/desktop.pid)').catch(() => {});
    const t = await back(110); if (!(await js("API('stats')")).safe) throw Error('back, but not in safe mode');
    const kept = await sh("grep -rlaE 'constructor' ~/.usbkit/Default/Local\\ Storage | wc -l"); return `safe mode after ${t}, saved settings still there: ${+kept > 0}` },
};
let bad = 0;
for (const n of want) { const t = Date.now(); try { if (n !== 'start') { await join(); await js('window.old=0') } console.log(`PASS ${n}: ${await T[n]()}`) } catch (e) { bad++; console.log(`FAIL ${n} after ${sec(t)}: ${e.message}`) } }
console.log(`${want.length - bad} of ${want.length} passed in ${sec(t0)}`); process.exit(bad ? 1 : 0);
