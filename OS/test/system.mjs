// Settings of the computer and the Windows keys, in the real desktop without a virtual machine. Start it as in setups.sh, then:
//   node OS/test/system.mjs PORT [folder for pictures]
// Devices are made up here: the page gets answers like those of system.py.
import { writeFileSync } from 'node:fs';
const [port, dir] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
let id = 0, bad = 0; const wait = {}, errors = [];
ws.onmessage = m => { m = JSON.parse(m.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); wait[m.id]?.(m.result) };
const send = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })) });
const js = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(e + '\n' + r.exceptionDetails.exception?.description); return r.result.value };
const ok = (n, v) => { console.log(v ? 'ok  ' : 'BAD ', n); if (!v) bad++ };
const shot = async n => { if (dir) writeFileSync(`${dir}/${n}.png`, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')) };
await send('Runtime.enable'); await send('Page.enable'); await send('Page.reload'); await sleep(4000);
ok('real internet check answers', ['full', 'none', 'names', 'page', 'off', 'look'].includes(await js(`API('wifi').then(s=>s.net)`)));
ok('Bluetooth: says there is none', (await js(`API('bt').then(s=>s.has)`)) === false);
ok('this PC is described', (await js(`API('pc').then(s=>s.about.mem)`)) > 1e8);
await js(`if(B.classList.contains('locked'))lock(false);window.SENT=[];window.F={wifi:{on:true,has:true,wired:false,net:'full',fixed:false,nets:[{n:'Phone',on:true,sig:80,lock:true,known:true},{n:'Neighbour',on:false,sig:50,lock:true,known:false}]},
 bt:{has:true,on:true,ask:null,busy:'',list:[{id:'/a',n:'Headphones',kind:'audio-headset',paired:true,on:true,bat:70},{id:'/b',n:'Keyboard <b>K</b>',kind:'input-keyboard',paired:false,on:false,bat:null}]},
 pc:{screen:60,kbd:33,outs:[{id:5,n:'Speaker',on:true},{id:6,n:'HDMI',on:false}],ins:[{id:7,n:'Built-in microphone',on:true}],mic:true,about:{pc:'Vivobook',cpu:'AMD Ryzen',mem:16e9,free:40e9,size:57e9,ip:'192.168.1.5',linux:'6.12'}}};
 const real=fetch;window.fetch=(u,o)=>{const k=String(u).match(/api\\/(wifi|bt|pc)/)?.[1];if(!k)return real(u,o);if(o?.body)SENT.push([k,JSON.parse(o.body)]);return Promise.resolve(new Response(JSON.stringify(F[k])))};1`);
await js(`sysKey('settings')`); await sleep(1500);
const P = `desks[cur].on.e.querySelector('.page')`, text = () => js(`${P}.textContent`), has = async (n, ...t) => { const x = await text(); ok(n, t.every(w => x.includes(w))) };
ok('Settings opens on Wi-Fi', (await js(`${P}.querySelector('h2').textContent`)) === 'Wi-Fi'); 
ok('names stand beside the icons', await js(`getComputedStyle(desks[cur].on.e.querySelector('.rail span')).display`) !== 'none');
await js(`net(API('wifi'))`); await sleep(300); await has('Wi-Fi with internet', 'Phone', 'Connected'); await shot('wifi');
for (const [s, t] of [['none', 'there is no internet'], ['names', 'websites are not found'], ['page', 'sign in first']]) { await js(`F.wifi.net='${s}';net(API('wifi'))`); await sleep(200); await has('Wi-Fi: ' + s, t, 'No internet'); if (s === 'none') await shot('wifi-none') }
await js(`F.wifi.net='full';net(API('wifi'))`);
await js(`openSet('bt')`); await sleep(2600); await has('Bluetooth list', 'Headphones', '70%', 'Keyboard <b>K</b>', 'Nearby'); await shot('bluetooth');
await js(`${P}.querySelector('[data-do=join]').click()`); await sleep(300); ok('Pair is sent', await js(`SENT.some(x=>x[0]==='bt'&&x[1].do==='join'&&x[1].id==='/b')`));
await has('how to pair earbuds, and search again', 'Search again', 'put them in the case'); await js(`F.bt.busy='/b'`); await sleep(2800); ok('a turning ring while pairing', await js(`!!${P}.querySelector('.spin')&&${P}.textContent.includes('Pairing...')`)); await js(`F.bt.busy='';F.bt.wait=9`); await sleep(2800); await has('busy keeps the list', 'busy, one moment', 'Headphones'); await js(`F.bt.wait=0`);
await js(`F.bt.ask={same:'012345'}`); await sleep(2800); await has('asks to compare the number', '012345'); await shot('bluetooth-ask'); await js(`${P}.querySelector('[data-yes]').click()`); ok('the answer is sent', await js(`SENT.some(x=>x[1].answer===true)`));
await js(`openSet('sound')`); await sleep(1500); await has('Sound devices', 'HDMI', 'In use', 'Built-in microphone'); await shot('sound');
await js(`openSet('light')`); await sleep(600); await has('Light', 'Screen brightness', '60%', 'Keyboard light'); await js(`{const r=${P}.querySelector('[data-x=screen]');r.value=30;r.oninput()}`); await sleep(200); ok('brightness is sent', await js(`SENT.some(x=>x[1].screen===30)`)); await shot('light');
await js(`openSet('about')`); await sleep(600); await has('About', 'Vivobook', '192.168.1.5');
await js(`openSet('layouts')`); await sleep(600); await has('Layouts still work', 'Ready to use', 'Surprise me'); await shot('layouts');
await js(`openSet('keys')`); await sleep(500); await has('Windows keys are listed', 'Windows + Space');
await js(`sysKey('close')`); await sleep(500); ok('close', await js(`!desks[cur].w.some(w=>w.id==='settings')`));
await js(`sysKey('launch')`); ok('search opens', await js(`B.classList.contains('launch')`)); await js(`sysKey('launch')`);
await js(`sysKey('3')`); ok('go to desktop 3', (await js('cur')) === 2); await js(`sysKey('1')`);
// From the health report of 29 December 2026.
const hits = async q => { await js(`B.classList.contains('launch')||toggle('launch');$('q').value=${JSON.stringify(q)};find()`); const r = await js(`JSON.stringify(hits.map(h=>h.n+' | '+h.d))`); return JSON.parse(r) };
for (const [q, n] of [['wifi', 'Wi-Fi'], ['wi fi', 'Wi-Fi'], ['Wi-Fi', 'Wi-Fi'], ['network', 'Wi-Fi'], ['headphones', 'Bluetooth'], ['sound', 'Sound'], ['shortcuts', 'Shortcuts'], ['browser', 'Brave']]) { const h = await hits(q); ok(`search "${q}" finds ${n}`, h.slice(0, 4).some(x => x.startsWith(n + ' |'))); if (q === 'wifi') await shot('search') }
ok('search still counts', (await hits('12-4*2'))[0].startsWith('4 |')); ok('nothing found: ask Claude', (await hits('zzqqx'))[0].startsWith('Ask Claude Code'));
await js(`toggle('launch',false);openSet('panels')`); await sleep(900);
ok('no name in the list of Settings runs out of its button', await js(`[...desks[cur].on.e.querySelectorAll('.rail button')].every(b=>b.scrollHeight<=b.clientHeight+1&&b.querySelector('span').getBoundingClientRect().height<=b.getBoundingClientRect().height)`));
await js(`{const r=desks[cur].on.e.querySelector('.rail');r.scrollTop=9999}`); await shot('sidebar');
await js(`D.has=true;{const b=clone(S.bars);for(const g of EDGES)b[g]=[[],[],[]];b.top=[['launch'],[],['battery','quick','clock']];set({bars:b})}`); await sleep(1500);
const bats = () => js(`JSON.stringify([...document.querySelectorAll('.quick button')].map(b=>b.offsetWidth>0))`);
await js(`{const o=live;live=()=>{};D.has=true;D.bat=100;D.chg=true}`); await sleep(1500);
ok('one battery on the bar, not two', (await bats()) === '[true,true,false]' && await js(`document.querySelector('[data-b=battery]').offsetWidth>0`)); await shot('bar');
await js(`document.querySelector('[data-b=battery]').click()`); await sleep(300); ok('it opens the quick panel', await js(`B.classList.contains('side')`)); await js(`toggle('side',false);{const b=clone(S.bars);b.top[2]=['quick','clock'];set({bars:b})}`); await sleep(1500);
ok('without that one the group shows it', (await bats()) === '[true,true,true]');
await js(`go(0);openW('term');window.T1=desks[0].on`); await sleep(2500); ok('no Claude Code yet', (await js(`API('stats').then(s=>s.claude.length)`)) === 0);
// Something that calls itself claude, started by hand in a terminal.
await js(`{const s=new WebSocket('ws://'+location.host+'/api/term?id='+T1.sid);s.onopen=()=>s.send(new TextEncoder().encode('bash -c "exec -a claude sleep 60"\\n'))}`); await sleep(2000);
await js(`API('stats').then(s=>D.claude=s.claude)`); await js(`go(1);sysKey('claude')`); await sleep(500);
ok('Windows + C goes to the Claude Code in a terminal', await js(`cur===0&&desks[0].on===T1&&!desks.some(d=>d.w.some(w=>w.id==='claude'))`));
await js(`D.claude=[];go(1);sysKey('claude')`); await sleep(500); ok('and opens one when there is none', await js(`cur===1&&desks[1].on?.id==='claude'`));
ok('no errors in the page: ' + errors.join(' | ').slice(0, 400), !errors.length); ws.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
