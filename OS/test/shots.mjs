// Screenshots that can be taken back, the open programs in the bar, words deleted in the terminal. Start OS/test/keys.sh first, then:
//   node OS/test/shots.mjs PORT CONTAINER 1 [folder for pictures]
// Part 1 is the terminal and screenshots, part 2 the open programs. Each can have its own container, so both run at once.
import { spawnSync } from 'node:child_process';
const [port, box, part, dir] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
const sh = c => spawnSync('docker', ['exec', '-u', 'kit', '-e', 'XDG_RUNTIME_DIR=/run/t', '-e', 'WAYLAND_DISPLAY=wayland-0', '-e', 'HOME=/home/kit', box, 'sh', '-c', c], { encoding: 'utf8' }).stdout.trim();
const press = a => sh(`XDG_RUNTIME_DIR=/run/t/out python3 /src/OS/test/press.py ${a}`);
const pic = n => { if (dir) { sh(`grim /tmp/${n}.png`); spawnSync('docker', ['cp', `${box}:/tmp/${n}.png`, `${dir}/${n}.png`]) } };
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
let id = 0, bad = 0; const wait = {}, errors = [];
ws.onmessage = m => { m = JSON.parse(m.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); wait[m.id]?.(m.result) };
const js = async e => { const r = await new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })) }); if (r.exceptionDetails) throw Error(e + '\n' + r.exceptionDetails.exception?.description); return r.result.value };
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'BAD ', n, v ? '' : x); if (!v) bad++ };
const till = async (n, f, s = 4) => { let v; for (let i = 0; i < s * 5; i++) { if ((v = await f()) === true) return ok(n, true); await sleep(200) } ok(n, false, JSON.stringify(v)) };
ws.send(JSON.stringify({ id: ++id, method: 'Runtime.enable' }));
await js(`if(B.classList.contains('locked'))lock(false);desks.forEach(d=>[...d.w].forEach(closeW));go(0);1`);
const files = () => sh('ls ~/Pictures/Screenshots 2>/dev/null | wc -l'), click = (x, y) => sh(`wlrctl pointer move -4000 -4000; wlrctl pointer move ${x} ${y}; sleep .2; wlrctl pointer click left`);

if (part === '1') {
// Words in the terminal
await js(`openW('term');1`); await sleep(1500); await press('text=abc wait=100'); await press('ctrl+back');
await press("'text=echo one two three' wait=100 ctrl+back ctrl+back 'text=four' enter wait=400");
const screen = () => js(`desks[cur].on.e.querySelector('.xterm-rows')?.textContent||''`);
await till('Ctrl+Backspace deletes words', async () => { const t = sh('true') || await screen(); return t.includes('one four') || t }); pic('term');
await js(`closeW(desks[cur].on);1`);

// Screenshots
const n0 = +files(); await press('win+shift+s wait=900'); pic('hint'); await press('esc wait=500'); ok('Esc saves nothing', +files() === n0);
await press('win+shift+s wait=900'); click(300, 300); await sleep(1300); ok('a click takes the whole screen', +files() === n0 + 1); pic('saved');
sh('cp "$(cat $XDG_RUNTIME_DIR/last-shot)" /tmp/taken.png'); if (dir) spawnSync('docker', ['cp', `${box}:/tmp/taken.png`, `${dir}/taken.png`]);
ok('it is ready to paste', sh('wl-paste --list-types').includes('image/png'));
click(1600 - 24 - 45, 900 - 16 - await js('PAD.B') - 32); await sleep(700); pic('deleted');
ok('Delete removes the file', +files() === n0, files()); ok('and what was copied', !sh('wl-paste --list-types 2>/dev/null').includes('image/png'));
await press('print wait=900'); ok('Print saves', +files() === n0 + 1); sh('echo other | wl-copy'); await sleep(300); click(1600 - 24 - 45, 900 - 16 - await js('PAD.B') - 32); await sleep(700);
ok('Delete leaves alone what you copied since', +files() === n0 && sh('wl-paste') === 'other', sh('wl-paste'));

} else {
// Open programs
const dock = q => js(`document.querySelector('.dock [data-app=brave]')?.matches('${q}')`);
ok('Brave is not marked yet', !await dock('.run')); sh('/usr/lib/usbkit/open http://127.0.0.1:8000 >/dev/null 2>&1');
await till('the dock marks Brave', () => dock('.run:not(.put)'), 20); pic('brave');
await press('win+down'); await till('put away is shown', () => dock('.run.put')); ok('and said', (await js(`document.querySelector('.dock [data-app=brave]').title`)).includes('put away')); pic('put');
await js(`document.querySelector('.dock [data-app=brave]').click()`); await till('a click brings it back', async () => sh('wlrctl toplevel list state:activated').startsWith('brave') && await dock('.run:not(.put)'));
await press('win+down'); await js(`set({pins:S.pins.filter(k=>k!=='brave')});1`); await till('not in the dock: it has an icon of its own', () => js(`!!document.querySelector('.progs .put')&&document.querySelector('.progs').parentNode.offsetWidth>0`)); pic('own');
await js(`document.querySelector('.progs button').click()`); await till('and that brings it back', async () => sh('wlrctl toplevel list state:activated').startsWith('brave'));
for (const k of await js(`Object.keys(LAYOUTS)`)) { await js(`use('${k}');1`); await sleep(350); const v = await js(`[...document.querySelectorAll('.progs button,.dock .run')].some(e=>e.offsetWidth>0)`); if (!v) ok('shown in layout ' + k, false); if (k === 'zen' || k === 'leafrail') { await press('win+down'); await sleep(700); pic('layout-' + k); await js(`API('program',{op:'show',id:PROGS[0].id})`) } }
ok('every layout shows it', !bad); await js(`use('blossom');1`);
await press('alt+f4'); await till('closed: the mark goes away', () => js(`!PROGS.length&&!document.querySelector('.dock .run,.progs button')`), 8);
}
ok('no errors in the page: ' + errors.join(' | ').slice(0, 400), !errors.length); ws.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
