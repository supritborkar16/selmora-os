// Weather widgets with the real service. Start setups.sh as it says there, then: node OS/test/weather.mjs PORT [folder for pictures]
import { writeFileSync } from 'node:fs';
const [port, dir] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms));
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl.replace(/\/\/[^/]+/, `//127.0.0.1:${port}`)); await new Promise(r => ws.onopen = r);
let id = 0, bad = 0; const wait = {}, errors = [];
ws.onmessage = m => { m = JSON.parse(m.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); wait[m.id]?.(m.result) };
const send = (method, params = {}) => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method, params })) });
const js = async e => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(e + '\n' + r.exceptionDetails.exception?.description); return r.result.value };
const ok = (n, v) => { console.log(v ? 'ok  ' : 'BAD ', n); if (!v) bad++ };
const till = async (n, e, s = 12) => { for (let i = 0; i < s * 5; i++) { if (await js(e)) return ok(n, true); await sleep(200) } ok(n, false) };
const shot = async n => { if (dir) writeFileSync(`${dir}/${n}.png`, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64')) };
const W = `[...document.querySelectorAll('[data-wx]')]`, P = `desks[cur].on.e.querySelector('.page')`;
await send('Runtime.enable'); await send('Page.enable'); await send('Page.reload'); await sleep(3500);
await js(`API('weather',{place:null})`); await send('Page.reload'); await sleep(3500);
await js(`if(B.classList.contains('locked'))lock(false);set({bars:{...S.bars,top:[['weather'],[],[]]},widgets:WG.weather.vs.map((v,i)=>w('weather',v,1+i*9,2,8,6))});1`);
await till('five places show weather, none has a made-up number', `${W}.length>=5&&${W}.every(e=>!/22|Example/.test(e.textContent)&&e.textContent.includes('--'))`); await shot('weather-none');
await js(`${W}[1].click()`); await sleep(700); ok('a click opens Settings on Weather', (await js(`${P}.querySelector('h2').textContent`)) === 'Weather');
const find = n => js(`{const f=${P}.querySelector('form');f[0].value='${n}';f.requestSubmit()};1`);
await find('Qzxqzx'); await till('an unknown name says so', `${P}.textContent.includes('No place with that name')`);
await find('Mumbai'); await till('Mumbai is found', `${P}.querySelector('[data-i]')?.textContent.includes('Mumbai')`); await shot('weather-find');
await js(`${P}.querySelector('[data-i]').click()`); await till('all widgets show real numbers', `${W}.length>=5&&${W}.every(e=>/-?\\d+°/.test(e.textContent))`);
const s = await js(`API('weather')`), c = await (await fetch('https://api.open-meteo.com/v1/forecast?latitude=19.07&longitude=72.88&current=temperature_2m')).json();
ok(`the number is right: ${s.now.temp}, asked from here ${c.current.temperature_2m}`, Math.abs(s.now.temp - c.current.temperature_2m) < 3);
ok('asked once, then kept', (await js(`API('weather').then(s=>s.now.t)`)) === s.now.t); await sleep(400); await shot('weather-settings');
await js(`${P}.querySelector('.sw').click()`); await till('Fahrenheit', `${W}[0].textContent.includes('${Math.round(s.now.temp * 9 / 5 + 32)}°')`); await js(`${P}.querySelector('.sw').click()`);
await js(`sysKey('close')`); await sleep(600); await shot('weather-widgets');
for (const [code, day, t] of [[0, 1, 'Sunny'], [0, 0, 'Clear'], [2, 1, 'Partly cloudy'], [45, 1, 'Fog'], [65, 1, 'Heavy rain'], [75, 1, 'Snow'], [95, 1, 'Thunderstorm']]) {
  await js(`{const f=window.fetch;window.fetch=(u,o)=>String(u).endsWith('api/weather')?Promise.resolve(new Response(JSON.stringify({place:{n:'Test <b>x</b>',in:'',lat:1,lon:1},now:{t:Date.now()/1000-${code === 95 ? 0 : 5},temp:-3.4,code:${code},day:${!!day},min:-8,max:1}}))):f(u,o);openSet('weather');setTimeout(()=>window.fetch=f,300)};1`);
  await sleep(500); await js(`sysKey('close')`); await sleep(300); ok(t, await js(`${W}.some(e=>e.textContent.includes(${JSON.stringify(t)}))&&${W}.every(e=>e.textContent.includes('-3°'))`)); await shot('weather-' + code + day) }
await send('Page.reload'); await sleep(3500); await till('after a restart the city is still there', `${W}.length>=5&&${W}[0].title.startsWith('Mumbai')`);
ok('no errors in the page: ' + errors.join(' | ').slice(0, 400), !errors.length); ws.close(); console.log(bad ? bad + ' BAD' : 'all good'); process.exit(bad ? 1 : 0);
