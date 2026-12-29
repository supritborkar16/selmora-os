// Pastes a setup code from the Selmora Screens site into the real desktop, tries it, puts the old one back and keeps it.
//   docker build -f OS/Dockerfile --target root -t selmora-root .
//   docker run -d --rm --name selmora-setups --shm-size 1g -p 127.0.0.1:19224:9223 -v "$PWD:/src:ro" --entrypoint sh selmora-root /src/OS/test/setups.sh
//   node OS/test/setups.mjs 19224 [file with a setup code] [folder for pictures]
import fs from 'node:fs';
const [port, file, pics] = process.argv.slice(2), sleep = t => new Promise(r => setTimeout(r, t)); let bad = 0, id = 0; const wait = {}, logs = [];
const ok = (n, v, x = '') => { console.log((v ? 'ok   ' : 'FAIL ') + n, v ? '' : x); if (!v) bad++ };
let page; for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page') } catch {} if (!page) await sleep(1000) }
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') { const x = m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text;
    // xterm.js says this when a terminal is closed in the middle of a frame. It does no harm.
    if (!/reading 'dimensions'[^]*xterm\.js/.test(x)) logs.push(x) } wait[m.id]?.(m.result || m.error); delete wait[m.id] };
const cmd = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })) });
const js = async x => { const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true }); return r.exceptionDetails ? 'ERROR ' + r.exceptionDetails.exception?.description : r.result?.value };
const until = async (x, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { if (await js(x) === true) return true; await sleep(200) } return false };
const pic = async n => pics && fs.writeFileSync(`${pics}/${n}.png`, Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
const start = async () => { await cmd('Page.reload'); await sleep(1500); return until(`typeof S==='object'&&drawn&&!!document.querySelector('#wid *')`, 40000) };
const unlock = async () => { await js(`document.body.classList.contains('locked')&&(document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'a',code:'KeyA',bubbles:true})))`); return until(`!document.body.classList.contains('locked')`) };
const paste = async c => { await js(`openSet('layouts')`); await sleep(600); await js(`{const t=document.querySelector('.code');t.scrollIntoView();t.focus();t.select()}`); await cmd('Input.insertText', { text: c }); await sleep(600) };
const tryIt = async () => { await js(`document.querySelector('.seen .btn').click()`); const v = await until(`!document.querySelector('#trial').hidden`, 25000); await sleep(1500); return v };
await cmd('Runtime.enable'); await cmd('Page.enable');
ok('the desktop starts', await start(), logs.join(' | ')); await unlock();
ok('the real parts are in', await js(`APPS.brave&&APPS.power&&typeof NET==='object'`) !== undefined && await js(`!!APPS.brave&&!!APPS.power`));
const mine = await js('JSON.stringify(S)'), code = file ? fs.readFileSync(file, 'utf8') : await js(`pack(pre('impulse'),{name:'Impulse'})`);
await paste(code); ok('the code is read', await js(`!!document.querySelector('.seen')`), await js(`document.querySelector('.set [role=status]').textContent`)); ok('nothing changes yet', await js('JSON.stringify(S)') === mine); await pic('1-paste');
const want = await js(`(async()=>{const u=await unpack(${JSON.stringify(code)});return JSON.stringify([u.wall,u.s.barStyle,u.s.widgets.length,u.s.bars])})()`);
ok('Try it changes the desktop', await tryIt()); ok('and it looks as copied', await js('JSON.stringify([S.wall,S.barStyle,S.widgets.length,S.bars])') === want, want); await js(`openSet&&document.querySelectorAll('.set').length&&desks[cur].on&&closeW(desks[cur].on)`); await sleep(1200); await pic('2-trying');
ok('after a restart it still asks', await start() && await unlock() && await js(`!document.querySelector('#trial').hidden`));
await js(`document.querySelector('#trial [data-k=back]').click()`); await sleep(600); ok('Put mine back brings everything back', await js('JSON.stringify(S)') === mine);
await paste(code); await tryIt(); await js(`document.querySelector('#trial [data-k=keep]').click()`); await sleep(600); await start(); await unlock();
ok('Keep stays after a restart', await js('JSON.stringify([S.wall,S.barStyle,S.widgets.length,S.bars])') === want);
// Every ready layout has to draw, and has a way to shut down.
for (const k of JSON.parse(await js('JSON.stringify(Object.keys(LAYOUTS))'))) { const n = logs.length; await js(`use('${k}')`); await sleep(700);
  ok('layout ' + k, logs.length === n && await js(`[...document.querySelectorAll('.bar [data-app=power]')].length>0`), logs.slice(n).join(' | ') || 'no power button') }
// The weather is not real yet, so it still says example.
// Parts that are examples on the site have to be real here.
await js(`set({bars:{...S.bars,top:[['volume','meter','rings','dials','spark','matrix'],[],[]]},widgets:[w('panel','cores',0,2,9,7),w('panel','memory',10,2,9,5),w('load','tile',20,2,4,4),w('battery','tile',25,2,4,4),w('toggles','tiles',0,10,11,9),w('shell','tabs',12,10,24,14),w('music','halo',37,2,11,10)]})`); await sleep(3500);
ok('nothing real is called an example', await js(`![...document.querySelectorAll('#wid *,.bar *')].some(e=>!e.closest('[data-b=weather]')&&(/example/i.test(e.title||'')||!e.children.length&&/example/i.test(e.textContent)))`));
ok('no made-up battery', await js(`D.has!==false||[...document.querySelectorAll('.tile')].some(t=>/Battery/.test(t.textContent)&&/None/.test(t.textContent))`));
// The keyboard light has a switch only where there is such a light, and there is none here.
ok('the switches are the real ones', await js(`[...document.querySelectorAll('.qt button')].filter(b=>b.offsetWidth).map(b=>b.dataset.k).join()`) === 'wifi,night,dark,lock,power');
await js(`Object.assign(SND,{vol:35,mute:false});emit('snd')`); ok('the volume is the system volume', await js(`document.querySelector('.blk[data-b=volume] .lbl').textContent+document.querySelector('[data-v]').textContent`) === '35%35%');
const typed = async t => { await js(`document.querySelector('.shl .xterm-helper-textarea').focus()`); await cmd('Input.insertText', { text: t }); await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }) }, screen = `document.querySelector('.shl .xterm-rows').textContent`;
await typed('echo a$((40+2))b'); ok('the terminal on the desktop is a real shell', await until(`${screen}.includes('a42b')`, 6000), await js(screen)); await pic('3-real');
await typed('exit'); await sleep(3000); await typed('echo c$((40+3))d'); ok('and starts again after exit', await until(`${screen}.includes('c43d')&&!${screen}.includes('a42b')`, 6000), await js(screen));
ok('no errors', !logs.length, logs.slice(0, 5).join(' | ')); ws.close(); process.exit(bad ? 1 : 0);
