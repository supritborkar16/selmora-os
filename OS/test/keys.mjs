// The Windows shortcuts, pressed as real keys. Start OS/test/keys.sh first, then: node OS/test/keys.mjs PORT CONTAINER 1 [folder for pictures]
// Part 1 is the desktop, part 2 the programs above it. Each can have its own container, so both run at once.
import { spawn, spawnSync } from 'node:child_process';
const [port, box, part, dir] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
// One shell in the container for everything: starting a new one each time takes most of a second.
const box1 = spawn('docker', ['exec', '-i', '-u', 'kit', '-e', 'XDG_RUNTIME_DIR=/run/t', '-e', 'WAYLAND_DISPLAY=wayland-0', '-e', 'HOME=/home/kit', box, 'sh'], { stdio: ['pipe', 'pipe', 'ignore'] });
let heard = '', asked = null; box1.stdout.on('data', d => { heard += d; const i = heard.indexOf('\x01\n'); if (i >= 0) { const t = heard.slice(0, i); heard = heard.slice(i + 2); asked(t.trim()) } });
const sh = c => new Promise(r => { asked = r; box1.stdin.write(`( ${c}\n) </dev/null; printf '\\001\\n'\n`) });
await sh(':'); box1.stdin.write('export DBUS_SESSION_BUS_ADDRESS=$(cat /run/t/bus)\n');
const press = a => sh(`XDG_RUNTIME_DIR=/run/t/out python3 /src/OS/test/press.py ${a}`);
const pic = (n, a) => sh(`(XDG_RUNTIME_DIR=/run/t/out python3 /src/OS/test/press.py ${a} &) ; sleep 1; grim /tmp/${n}.png; sleep .6`);
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
let id = 0, bad = 0; const wait = {}, errors = [];
ws.onmessage = m => { m = JSON.parse(m.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); wait[m.id]?.(m.result) };
const js = async e => { const r = await new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })) }); if (r.exceptionDetails) throw Error(e + '\n' + r.exceptionDetails.exception?.description); return r.result.value };
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'BAD ', n, v ? '' : x); if (!v) bad++ };
const till = async (n, f, s = 3) => { let v; for (let i = 0; i < s * 5; i++) { if ((v = await f()) === true) return ok(n, true); await sleep(200) } ok(n, false, JSON.stringify(v)) };
const on = 'desks[cur].on?.id', is = v => async () => (await js(on)) === v || js(on);
const front = async () => (await sh('wlrctl toplevel list state:activated')).split(':')[0], said = async () => decodeURIComponent((await sh('grep -a said /tmp/site.log | tail -1')).match(/said\?(\S*)/)?.[1] || '');
const inFront = v => async () => (await front()).startsWith(v) || await front();
ws.send(JSON.stringify({ id: ++id, method: 'Runtime.enable' }));
await js(`if(B.classList.contains('locked'))lock(false);desks.forEach(d=>[...d.w].forEach(closeW));go(0);1`); await sleep(500);

if(part==='1'){
await press('win+e wait=500 win+i wait=500'); await till('two windows open', is('settings'));
await press('alt+tab'); await till('a quick Alt+Tab goes to the other one', is('files'));
await press('alt+tab:300'); await till('and back', is('settings'));
await press('win+t wait=900'); await till('a terminal', is('term'));
await press('alt+tab,tab:300'); await till('two taps go two back', is('files'));
await press('alt+shift+tab:300'); await till('Shift goes the other way', is('settings'));
await press('alt+tab,_,esc:300'); await sleep(400); ok('Esc stays where you were', (await js(on)) === 'settings');
await press('win+left wait=300'); ok('Windows+Left: half', await js(`(()=>{const r=desks[cur].on.r;return r.x<40&&r.w<innerWidth*.51&&r.w>innerWidth*.45})()`));
await press('win+up wait=300'); ok('Windows+Up: full', await js(`desks[cur].on.full`)); await press('win+down wait=300'); ok('Windows+Down: not full', !await js(`desks[cur].on.full`));
await press('win+ctrl+right wait=300'); ok('desktop 2', await js('cur') === 1); await press('win+ctrl+left wait=300'); ok('desktop 1', await js('cur') === 0);
await press('win+ctrl+d wait=300'); ok('an empty desktop', await js('cur') === 1); await press('win+ctrl+f4 wait=400'); ok('closed', await js('cur') === 0);
await press('ctrl+shift+esc wait=1500'); await till('Task Manager', is('taskman')); ok('it lists the terminal', await js(`!!desks[cur].on.e.querySelector('[data-n="Terminal"]')`));
await js(`(()=>{const c=()=>desks[cur].on.e.querySelector('[data-n="Terminal"]').click();c();c()})()`); await till('ending the terminal closes it', () => js(`!desks.some(d=>d.w.some(w=>w.id==='term'))`), 6);
await press('win+x wait=400 down enter wait=500'); await till('quick menu opens Settings', is('settings'));
await press('ctrl+alt+del wait=400 down enter wait=500'); await till('Ctrl+Alt+Delete opens Task Manager', is('taskman'));
await press('win+r wait=400 text=files enter wait=500'); await till('run: an app', is('files'));
await press('win+r wait=400 text=seq space text=77 enter wait=1500'); await till('run: a command', () => js(`desks[cur].on.id==='term'&&desks[cur].on.e.innerText.includes('77')`));
await sh(`printf 'echo pasted-here' | wl-copy`); await sleep(500); await press('win+v wait=500 enter wait=900'); await till('pasting into the terminal', () => js(`desks[cur].on.e.innerText.includes('echo pasted-here')||desks[cur].on.e.innerText`));

await press('win+e wait=500'); await js(`list0=desks[cur].on.e.querySelector('[data-list] .li')||0,list0&&list0.click();1`); await sleep(400); await press('f2 wait=300'); ok('F2 renames', await js(`!!desks[cur].on.e.querySelector('form input')`)); await js(`desks[cur].on.e.querySelector('[data-k=back]').click()`);

}else{
await press('win+t wait=900');
await sh('/usr/lib/usbkit/open http://localhost:8000/ >/dev/null 2>&1; sleep 1.5'); await till('Brave in front', inFront('brave'), 10);
await press('text=one'); await till('typing in Brave', async () => (await said()) === 'one' || said());
await sh(`printf two | wl-copy`); await sleep(400); await sh(`printf three | wl-copy`); await sleep(400);
await press('win+v wait=500 down enter wait=1000'); await till('Windows+V pastes the one before', async () => (await said()) === 'onetwo' || said());
await press('win+dot wait=700 text=rocket wait=400 enter wait=1500'); await till('emoji', async () => (await said()) === 'onetwo🚀' || said()); ok('the clipboard has its old text back', await sh('wl-paste -n') === 'two');
await press('win+v wait=400 esc wait=300 text=x'); await till('after Esc the keyboard is back in Brave', async () => (await said()) === 'onetwo🚀x' || said());
if (dir) { await press('win+v wait=100 esc'); await sh('grim -s .4 /tmp/s.png; wl-copy -t image/png < /tmp/s.png; sleep .6'); await pic('clip', 'win+v wait=1200 esc'); await pic('tab', 'alt+tab:1200'); await press('alt+tab'); await pic('emoji', 'win+dot wait=1200 esc'); await pic('quick', 'win+a wait=1200 esc'); await pic('menu', 'win+x wait=1200 esc'); await pic('cad', 'ctrl+alt+del wait=1200 esc'); await pic('project', 'win+p wait=1200 esc') }
await till('Brave still in front', inFront('brave')); await press('alt+tab:200'); await till('Alt+Tab from Brave to the desktop', inFront('chrome')); ok('to the terminal', (await js(on)) === 'term'); await press('alt+tab:200'); await till('and to Brave', inFront('brave'));
await press('win+d wait=400'); await till('Windows+D: desktop', inFront('chrome')); await press('win+d wait=400'); await till('again: Brave is back', inFront('brave'));
await press('win+m wait=400'); await till('Windows+M', inFront('chrome')); await press('win+m wait=400'); await till('Windows+M again changes nothing', inFront('chrome')); await press('win+d wait=400'); await till('back', inFront('brave'));
await press('win wait=400'); await till('the Windows key alone', inFront('chrome'));
const note = t => sh(`busctl --address="$DBUS_SESSION_BUS_ADDRESS" call org.freedesktop.Notifications /org/freedesktop/Notifications org.freedesktop.Notifications Notify 'susssasa{sv}i' Brave 0 '' '${t}' 'See <b>you</b> at 5 &amp; bring tea' 2 default Open 0 5000`);
ok('a notification is taken', (await note('Message from Sam')).startsWith('u ')); if (dir) { await sh('sleep .5; grim /tmp/note.png'); await pic('notes', 'win+n wait=1200 esc'); await pic('zoom', 'win+equal wait=1200 win+minus') }
await press('win+l wait=600'); ok('locked', await js(`B.classList.contains('locked')`)); await sh('/usr/lib/usbkit/key clip; /usr/lib/usbkit/key tab'); await sleep(600); if (dir) await sh('grim /tmp/lock.png'); ok('no panel over the lock screen', !await sh('grep -a "did not work" /tmp/helper.log') && await js(`B.classList.contains('locked')&&document.hasFocus()`)); await js('lock(false)');
}
ok('the overlay never stopped', !await sh('grep -a "stopped\\|Traceback\\|did not work" /tmp/helper.log'), await sh('grep -a -A12 "stopped\\|Traceback\\|did not work" /tmp/helper.log | tail -20'));
ok('no errors in the page', !errors.length, errors.join(' | ').slice(0, 500)); if (dir && part==='2') for (const n of ['clip', 'tab', 'emoji', 'quick', 'menu', 'cad', 'project', 'note', 'notes', 'zoom', 'lock']) spawnSync('docker', ['cp', `${box}:/tmp/${n}.png`, `${dir}/${n}.png`]);
ws.close(); box1.kill(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
