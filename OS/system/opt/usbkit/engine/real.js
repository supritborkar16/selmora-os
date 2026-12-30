'use strict';
// Loaded only in the bootable system, between parts.js and shell.js.
// It swaps the sample's example apps and numbers for real ones; the look stays the sample's own.
const API=async(p,body)=>{const r=await fetch('/api/'+p,body?{method:'POST',body:JSON.stringify(body)}:{}),j=await r.json().catch(()=>({error:'The system did not answer.'}));if(!r.ok)throw Error(j.error||'That did not work.');return j};
const size=n=>{for(const u of['B','KB','MB','GB'])if(n<1000||u==='GB')return(n<10&&u!=='B'?n.toFixed(1):Math.round(n))+' '+u;else n/=1000};

// ---------- Staying alive: the helper asks, this answers. No answer means a crash, and the helper opens a new desktop.
// It starts at once, so a slow PC is not taken for a broken one. 'up': the desktop is drawn. 'bad': an error, and 15 seconds later still nothing drawn.
// It also carries the list of open windows, see the end of this file.
let outside=null;   // what another program is playing, see media.js
let PROGS=[];       // the windows of Brave, Spotify and other programs, see overlay
let drawn=false,told,wire,before,sent='';const tell=t=>{told=t;if(wire?.readyState===1)wire.send(t)};
// Keys with the Windows key, from anywhere: labwc hears them, the helper passes them on. An app that is already in front stays open.
const sysKey=k=>{if(k==='shot')return toast('Screenshot saved in Pictures, Screenshots. You can also paste it.');if(MKEY[k])return MKEY[k]();if(!drawn||B.classList.contains('locked')||moreKey(k))return;if(k==='launch'||k==='over')return toggle(k);if(/^[1-5]$/.test(k))return go(k-1);if(k!=='close'&&k!=='full')for(const c of['launch','strip','over','side'])if(B.classList.contains(c))toggle(c,false);
  if(APPS[k]&&k!=='term'){if(desks[cur].on?.id!==k)start(k)}else ACT[k]?.[1]()};
(function line(){const s=wire=new WebSocket(`ws://${location.host}/api/alive`);s.onopen=()=>{sent='';if(told)s.send(told)};s.onmessage=e=>{if(e.data==='?')s.send('.');else if(e.data[0]==='!')sysKey(e.data.slice(1));else if(e.data[0]==='%'){PROGS=JSON.parse(e.data.slice(1));emit('progs')}else if(e.data[0]==='~'){outside=JSON.parse(e.data.slice(1));emit('outside')}else before??=JSON.parse(e.data)};s.onclose=()=>setTimeout(line,1000)})();
on('set',()=>{if(!drawn){drawn=true;tell('up')}});
for(const k of['error','unhandledrejection'])addEventListener(k,()=>{if(!drawn)setTimeout(()=>drawn||tell('bad'),15000)});
// Your own CSS can hide everything, on every start. Ctrl+Alt+0 always takes it away.
addEventListener('keydown',e=>{if(e.ctrlKey&&e.altKey&&e.code==='Digit0'){e.preventDefault();e.stopImmediatePropagation();set({css:''});toast('Your own CSS is off. Ctrl+Z brings it back.')}},true);
setTimeout(()=>API('stats').then(s=>s.safe&&toast('Selmora had trouble starting, so this is a plain safe mode. Restart to get your own look back.'),()=>{}),4000);

// ---------- System numbers
D.free=D.size=0;D.h.fill(0);D.m.fill(0);
let asking=false;
live=()=>{if(asking)return;asking=true;API('stats').then(s=>{if(Q.lamp!==s.lamp){Q.lamp=s.lamp;emit('q')}Object.assign(D,{claude:s.claude,t0:Date.now()-s.up*1000,cpu:s.cpu,mem:s.mem,tmp:s.tmp,bat:s.bat??100,has:s.bat!=null,chg:s.plug,free:s.free,size:s.size,disk:s.size?100-s.free/s.size*100:0});D.h.push(D.cpu);D.h.shift();D.m.push(D.mem);D.m.shift()},()=>{}).finally(()=>asking=false)};
WG.storage.mk=(e,o)=>{
  if(o.v==='bar'){e.innerHTML='<div class="in" style="justify-content:center;gap:.5rem"><div class="row sb"><b>Your space</b><span class="dm"></span></div><div class="track"><i></i></div></div>';every(e,()=>{e.querySelector('span').textContent=`${size(D.size-D.free)} of ${size(D.size)}`;e.querySelector('i').style.transform=`scaleX(${D.disk/100})`})}
  else{e.innerHTML=pill('disk','x','free for your files');every(e,()=>e.querySelector('[data-x]').textContent=size(D.free))}};
{const mk=WG.load.mk;WG.load.mk=(e,o)=>{if(o.v!=='pill')return mk(e,o);e.innerHTML=pill('cpu','x','Processor');every(e,()=>e.querySelector('[data-x]').textContent=Math.round(D.cpu)+'%')}}

// ---------- Wi-Fi, sound and battery: the icons on the bar show what is really going on
// Joined to a Wi-Fi is not the same as having internet: the helper looks, see system.py.
const noNet=()=>({none:'Connected, but there is no internet',names:'Connected, but websites are not found',page:'This Wi-Fi wants you to sign in first'})[NET.net]||'';
const NET={on:false,has:true,wired:false,nets:[]},SND={ok:true,vol:0,mute:false};let sndT=0;
const net=r=>r.then(s=>{Object.assign(NET,s);Q.wifi=s.on;emit('q');emit('net')}),snd=r=>r.then(s=>{Object.assign(SND,s);emit('snd')});
const seeSnd=()=>{if(Date.now()>sndT)snd(API('sound')).catch(()=>{})};
// While a slider moves only the newest value is sent, one at a time.
let sndNext=null,sndBusy=false;const setSnd=async o=>{Object.assign(SND,o);sndT=Date.now()+1500;emit('snd');sndNext={...sndNext,...o};if(sndBusy)return;sndBusy=true;
  try{while(sndNext){const x=sndNext;sndNext=null;await API('sound',x)}}catch(x){toast(x.message)}finally{sndBusy=false}};
const svg=p=>`<svg class="i" viewBox="0 0 24 24">${p}</svg>`,stroke=d=>`<path d="${d}"/>`;
const batI=()=>svg(stroke('M2 8h17v9H2zM22 11v3')+`<path d="M4.500 10.500h${(12*D.bat/100).toFixed(1)}v4h-${(12*D.bat/100).toFixed(1)}z" fill="currentColor" stroke="none"/>`)+(D.chg?'<svg class="i" viewBox="6 0 12 24" style="width:.55em;margin-left:.2rem"><path d="M13.500 3L7 13.500h4.500L10.500 21 17 10.500h-4.500z" fill="currentColor" stroke="none"/></svg>':'');
const volI=()=>svg(SND.mute||!SND.vol?stroke('M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5'):stroke('M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6')+(SND.vol>50?stroke('M19.500 6a8 8 0 0 1 0 12'):''));
const netI=()=>NET.wired&&!NET.nets.some(n=>n.on)?svg(stroke('M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4')):svg(NET.on?stroke(IC.wifi)+(noNet()?stroke('M20 15v4M20 22h.01'):''):`<g opacity=".45">${stroke(IC.wifi)}</g>`+stroke('M4 3l16 18'));
const batT=()=>`Battery ${D.bat}%, ${D.chg?'plugged in':'not plugged in'}`;
// Segoe UI Black is heavy at every weight. The heaviest font here is Noto Sans Bold.
document.head.append(el(`<style>@font-face{font-family:"Segoe UI Black";src:local("Noto Sans Bold"),local("NotoSans-Bold");font-weight:100 900}.quick button{height:100%;min-width:1.6rem;display:flex;align-items:center;justify-content:center}.quick button:hover{color:var(--p)}.blk.quick{gap:.2rem}.left .quick button,.right .quick button{height:1.8rem}
.qp{padding:1rem!important;max-height:min(26rem,70vh);overflow:auto;scrollbar-width:none;display:grid;gap:.6rem}.qp h3{margin:0;font-size:1.05rem}.qp .li>:first-child{flex:none}.qp .li>.ell{flex:1}.qp form{display:flex;gap:.5rem}.qp form input{flex:1;min-width:0;padding:.55rem .9rem;border-radius:2rem;background:var(--s2);user-select:text}</style>`));
BL.quick={n:'Wi-Fi, sound, battery',i:'wifi',mk(e){e.classList.add('quick');e.innerHTML='<button data-q="wifi"></button><button data-q="snd"></button><button data-act="panel"></button>';
  const[w,s,b]=e.children,put=(x,h,t)=>{if(x.h!==h){x.h=h;x.innerHTML=h}if(x.title!==t){x.title=t;x.setAttribute('aria-label',t)}};
  const f=()=>{put(w,netI(),noNet()||NET.nets.find(n=>n.on)?.n||(NET.wired?'Connected by cable':NET.on?'Wi-Fi is not connected':'Wi-Fi is off'));put(s,volI(),SND.mute?'Sound is off':`Sound ${SND.vol}%`)};
  f();on('net',f);on('snd',f);every(e,()=>{b.hidden=D.has===false||EDGES.some(g=>S.bars[g].flat().some(k=>k==='battery'||k==='meter'));b.style.display=b.hidden?'none':'';put(b,batI(),batT())});
  w.onclick=s.onclick=v=>{if(B.classList.contains('edit'))return;v.stopPropagation();pane(v.currentTarget,e.edge)}}};
{const mk=BL.meter.mk;BL.meter.mk=e=>{e.dataset.act='panel';mk(e);every(e,()=>e.style.display=D.has===false?'none':'')}}
{const mk=WG.battery.mk;WG.battery.mk=(e,o)=>{mk(e,o);const b=e.querySelector('.tile b,[data-x]');if(b)every(e,()=>{if(D.has===false)b.textContent='None'})}}
BL.conn.mk=e=>{e.innerHTML=`<span class="lamp">${ic('wifi')}<b class="lbl"></b></span>`;const l=e.firstChild,f=()=>{const y=(NET.wired||NET.nets.some(n=>n.on))&&!noNet();l.classList.toggle('on',y);l.lastChild.textContent=y?'Online':'Offline'};f();on('net',f);e.dataset.act='panel'};
// With this one on the bar the group above leaves its battery out, so this one opens the quick panel instead.
BL.battery.mk=e=>{e.dataset.act='panel';e.innerHTML='<span class="row" style="gap:0"></span><span></span>';every(e,()=>{e.style.display=D.has===false?'none':'';e.title=batT();e.firstChild.innerHTML=batI();e.lastChild.textContent=D.bat+'%'})};
// The small window above an icon.
function pane(b,edge){const k=b.dataset.q,was=popE?.k;closePop();if(was===k)return;const p=el('<div class="pop box qp"></div>');p.k=k;popE=p;p.onclick=e=>e.stopPropagation();B.append(p);owned(p,()=>PANE[k](p));
  const r=b.getBoundingClientRect(),w=p.offsetWidth,x=edge==='left'?r.right+16:edge==='right'?r.left-w-16:r.left+r.width/2-w/2;p.style.left=Math.max(8,Math.min(innerWidth-w-8,x))+'px';
  // Held at the side nearest the bar, so it can grow when the list arrives.
  if(edge==='bottom'||(edge!=='top'&&r.top>innerHeight/2))p.style.bottom=(edge==='bottom'?innerHeight-r.top+14:Math.max(8,innerHeight-r.bottom))+'px';else p.style.top=(edge==='top'?r.bottom+14:Math.max(8,r.top))+'px';
  p.style.setProperty('--oy',edge==='bottom'?'100%':'0')}
const wifiHelp=()=>{const n=noNet();return n?`<div class="warn"><b>${n}.</b><p>${NET.net==='page'?'Open the sign-in page and sign in there.':NET.net==='names'?'Turn the Wi-Fi off and on again, or try another one.':'With a phone: check that its mobile data is on. With a box at home: switch it off and on again.'}</p>${NET.net==='page'?'<button class="btn" data-sign>Open sign-in page</button>':''}</div>`:NET.fixed&&NET.net==='full'?'<p class="dm">This Wi-Fi could not find websites, so Selmora uses 1.1.1.1 and 8.8.8.8 to find them.</p>':''};
const PANE={
  snd(p){p.innerHTML=`<div class="row sb"><h3>Sound</h3><b></b></div><label class="row"><input type="range" data-s="vol" aria-label="Volume"></label><button class="btn q" style="justify-self:start"></button>`;slid(p);const[t,m]=[p.querySelector('b'),p.querySelector('button')];
    const f=()=>{t.textContent=!SND.ok?'No speaker found':SND.mute?'Off':SND.vol+'%';m.textContent=SND.mute?'Turn sound on':'Turn sound off'};f();on('snd',f);m.onclick=()=>setSnd({mute:!SND.mute});seeSnd();every(p,seeSnd)},
  wifi(p){let ask='',busy='',err='';
    const go=(o,n)=>{busy=n;err='';f();return net(API('wifi',o)).then(()=>{ask=''},x=>{err=x.message;const q=NET.nets.find(y=>y.n===n);if(q?.lock&&!q.work)ask=n}).finally(()=>{busy='';if(p.isConnected)f();else if(err)toast(err)})};
    const f=()=>{const old=p.querySelector('input')?.value||'',L=NET.nets;
      p.innerHTML=`<div class="row sb"><h3>Wi-Fi</h3>${NET.has?`<button class="btn q" data-on aria-pressed="${NET.on}">${NET.on?'Turn off':'Turn on'}</button>`:''}</div>${NET.wired?'<p class="dm">You are online through a cable.</p>':''}${!NET.has?'<p class="dm">Selmora found no Wi-Fi in this PC.</p>':!NET.on?'<p class="dm">Wi-Fi is off.</p>':L.length?'':'<p class="dm">Looking for networks...</p>'}${wifiHelp()}<p role="status" ${err?'':'hidden'}>${esc(err)}</p><div>${L.map((n,i)=>`<button class="li ${n.on?'on':''}" data-i="${i}" ${busy?'disabled':''}>${ic('wifi')}<span class="ell">${esc(n.n)}</span><span class="dm">${busy===n.n?(n.on?'Leaving...':'Connecting...'):n.on?(noNet()?'No internet':NET.net==='look'||NET.net==='off'?'Checking...':'Connected'):n.known?'Saved':n.lock?'Locked':'Open'}</span></button>${ask===n.n&&!busy?'<form><input type="password" placeholder="Password" aria-label="Wi-Fi password" autocomplete="off"><button class="btn">Connect</button></form>':''}`).join('')}</div>`;
      const h=p.querySelector('form');if(h){h[0].value=old;h[0].focus();h.onsubmit=e=>{e.preventDefault();const pw=h[0].value;if(pw.length<8){err='A Wi-Fi password has at least 8 characters.';return f()}go({join:ask,pw},ask)}}
      p.querySelector('[data-sign]')?.addEventListener('click',()=>API('program',{op:'open',n:'signin'}).catch(x=>toast(x.message)));
      p.querySelector('[data-on]')?.addEventListener('click',()=>go({on:!NET.on},'*'));
      p.querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{const n=L[b.dataset.i];if(n.on)return go({leave:n.n},n.n);if(n.work){err='Work and school networks are not supported yet.';ask='';return f()}if(n.lock&&!n.known){ask=ask===n.n?'':n.n;err='';return f()}go({join:n.n},n.n)})};
    f();on('net',()=>{if(!busy&&!ask)f()});let t=0,wait=false;every(p,()=>{if(busy||ask||wait||t++%6)return;wait=true;net(API('wifi?scan=1')).catch(()=>{}).finally(()=>wait=false)})}};
// Every volume slider moves the loudness of the whole system. Songs play at full level inside it.
M.vol=100;{const old=slid;slid=e=>{old(e);for(const r of e.querySelectorAll('input[data-s=vol]')){r.max=100;const show=()=>r.style.setProperty('--v',r.value+'%'),f=()=>{if(+r.value!==SND.vol&&Date.now()>sndT)r.value=SND.vol;show()};r.value=SND.vol;show();on('snd',f);r.oninput=()=>{show();setSnd({vol:+r.value,mute:false})}}}}
BL.volume.mk=e=>{e.innerHTML=`<span class="lamp">${ic('vol')}<b class="lbl"></b></span>`;e.tabIndex=0;e.title='Scroll to change it, click to mute';const l=e.firstChild,f=()=>{l.classList.toggle('on',!SND.mute&&SND.vol>0);l.lastChild.textContent=SND.mute?'Off':SND.vol+'%'};f();on('snd',f);
  l.onclick=()=>{if(!B.classList.contains('edit'))setSnd({mute:!SND.mute})};e.addEventListener('wheel',v=>{v.stopPropagation();setSnd({vol:Math.max(0,Math.min(100,SND.vol-Math.sign(v.deltaY)*5)),mute:false})},{passive:true})};
{const mk=WG.music.mk;WG.music.mk=(e,o)=>{mk(e,o);const v=e.querySelector('[data-v]');if(v){const f=()=>v.textContent=SND.mute?'Off':SND.vol+'%';f();on('snd',f)}}}
{let n=0;const look=()=>{if(document.hidden)return;if(!(n%3))seeSnd();if(!(n++%10)&&!popE)net(API('wifi')).catch(()=>{})};addEventListener('load',()=>{look();setInterval(look,1000)})}   // popE comes with shell.js

// ---------- Shut down
APPS.power={n:'Power',i:'power',info:'Shut down or restart',float:true,make(b,w){
  const ask=()=>{b.innerHTML=`<div style="height:100%;display:grid;place-content:center;gap:1.2rem;text-align:center"><p>Your settings and files are saved on the stick.</p><div class="row" style="justify-content:center;flex-wrap:wrap"><button class="btn" data-k="off">${ic('power')}Shut down</button><button class="btn q" data-k="restart">Restart</button><button class="btn q" data-k="lock">${ic('lock')}Lock</button></div></div>`};ask();
  b.onclick=e=>{const k=e.target.closest('[data-k]')?.dataset.k;if(!k)return;if(k==='lock'){closeW(w);return lock(true)}
    b.innerHTML=`<p role="status" style="height:100%;display:grid;place-content:center;text-align:center">${k==='off'?'Shutting down. Pull the stick out when the screen is off.':'Restarting.'}</p>`;
    API('power',{op:k}).catch(x=>{ask();toast(x.message)})};
  // Enter shuts down and the arrows choose. A key still held down from Search must not count as a yes.
  b.onkeydown=e=>{if(e.repeat)return e.preventDefault();const L=[...b.querySelectorAll('[data-k]')],i=L.indexOf(document.activeElement);if(/^Arrow/.test(e.key)&&L.length){e.preventDefault();e.stopPropagation();L[(i+(/Right|Down/.test(e.key)?1:-1)+L.length)%L.length].focus()}};
  setTimeout(()=>{if(!B.classList.contains('locked')&&desks[cur].on===w)b.querySelector('[data-k]')?.focus()},80)}};
APPC.power=[10,'#c0504d'];BASE.pins.push('power');
BL.power={n:'Power',i:'power',mk(e){e.innerHTML=ic('power');e.dataset.app='power'}};
// Every layout needs a way to shut down. One without a dock gets the icon at the end of its first bar. An older saved dock gets it once.
for(const{s:{bars:b}}of Object.values(LAYOUTS))if(b&&!Object.values(b).flat(2).some(k=>k==='dock'||k==='power'))(Object.values(b).find(e=>e.some(z=>z.length))||b.top)[2].push('power');
if(!store.get('power')){const s=store.get('now');if(Array.isArray(s?.pins)&&!s.pins.includes('power')){s.pins.push('power');store.set('now',s)}store.set('power',1)}
// Enter opens a terminal, but only on an empty desktop. With a window open it means "yes" to that window.
addEventListener('keydown',e=>{const w=desks[cur].on;
  if(e.key!=='Enter'||e.ctrlKey||e.altKey||e.shiftKey||!w||S.keys.term!=='Enter'||rec||['locked','launch','edit'].some(c=>B.classList.contains(c))||e.target.closest?.('button,[role=button],input,textarea'))return;
  e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)w.e.querySelector('.body button,.body input,.body textarea')?.focus()},true);

// ---------- Switches. Only the ones that do something are here.
WG.toggles.mk=(e,o)=>{const T=o?.v==='tiles',L=[['wifi','wifi','Wi-Fi'],['night','moon','Night light'],['lamp','keys','Keyboard light'],['dark','sun','Dark'],['lock','lock','Lock'],['power','power','Power']];
  e.innerHTML=T?`<div class="qt">${L.map(([k,i,n])=>`<button data-k="${k}"><i>${ic(i)}</i><span><b class="ell">${n}</b><small></small></span></button>`).join('')}</div>`
    :`<div class="in"><div class="tg">${L.map(([k,i,n])=>`<button data-k="${k}">${ic(i)}<span class="ell">${n}</span></button>`).join('')}</div></div>`;
  const f=()=>e.querySelectorAll('[data-k]').forEach(b=>{const k=b.dataset.k,v=k==='dark'?dark:!!Q[k];b.classList.toggle('on',v);if(k==='lamp')b.style.display=Q.lamp==null?'none':'';if(T)b.querySelector('small').textContent=k==='lock'?'Now':k==='power'?'Shut down':v?'On':'Off'});
  f();on('set',f);on('q',f);net(API('wifi')).catch(()=>{Q.wifi=false;f()});
  e.onclick=v=>{const k=v.target.closest('[data-k]')?.dataset.k;if(!k)return;if(k==='lock')return lock(true);if(k==='power')return start('power');if(k==='lamp')return API('light',{}).then(s=>{Q.lamp=s.on;emit('q')},x=>toast(x.message));if(k==='dark')return set({mode:dark?'light':'dark'});
    if(k==='wifi')return net(API('wifi',{on:!Q.wifi})).catch(x=>toast(x.message));Q.night=!Q.night;$('warm').style.opacity=Q.night?.17:0;emit('q')}};

// ---------- Music: the songs in your Music folder.
const NONE=['No songs yet','Put songs in your Music folder',0,'w24'];M.list=[NONE];M.i=0;M.pos=0;M.on=false;
const finds=async(p='Music',deep=2)=>{const{items}=await API('ls?p='+encodeURIComponent(p)),out=[];for(const f of items){const q=p+'/'+f.n;if(f.dir){if(deep)out.push(...await finds(q,deep-1))}else if(KIND(f.n)==='song')out.push([f.n.replace(/\.\w+$/,''),p.split('/').slice(1).pop()||'Your song',0,rand(WALLS).id,'/api/raw?p='+encodeURIComponent(q)])}return out};
let scan=async()=>{const L=await finds().catch(()=>[]);if(!L.length||M.list[0]!==NONE)return false;M.list=L;M.i=0;emit('music');return true};
{const go=play,make=sound;
 play=(i=M.i,on=true)=>{if(M.list[0]!==NONE)return go(i,on);scan().then(ok=>ok?go(0):toast('Put songs in your Music folder, then press play.'))};
 sound=()=>{M.au?.pause();make();M.au.onloadedmetadata=()=>{song()[2]=M.au.duration;emit('music')}}}
setTimeout(()=>scan(),2500);   // media.js puts its own in place later

// ---------- PC backup: made in Windows, opened here. Nothing on the backup drive is ever changed.
BK.on=false;BK.got=0;
const PCB={drives:[],open:null,snaps:[],job:{n:0}};let pcbSeen=null;
const pcb=(p,body)=>API(p,body).then(s=>{const j=s.job;Object.assign(PCB,s);
  if(pcbSeen===null)pcbSeen=j.busy?j.n-1:j.n;if(j.n>pcbSeen&&!j.busy){pcbSeen=j.n;toast(j.err?`${j.name} did not come back. ${j.err}`:`${j.to} is back. Look in Files, in Restored.`)}emit('pcb')});
const when=t=>new Date(t*1000).toLocaleString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
APPS.backup.info='Bring files back from your PC backup';
APPS.backup.make=(b,w)=>{
  let trail=[],view='',s='',at='',q='',items=[],sel=null,nr=0,t=0;
  const mid=h=>`<div style="min-height:100%;display:grid;place-content:center;justify-items:center;gap:.9rem;text-align:center"><div class="shape" style="width:4.2rem;height:4.2rem;background:var(--p);color:var(--op);display:grid;place-items:center;font-size:1.7rem">${ic('save')}</div>${h}</div>`;
  const none=()=>{b.innerHTML=mid('<b style="font-size:1.35rem">Plug in your backup drive</b><p class="dm" style="max-width:27rem">Backups are made in Windows, with "Back up this PC". Plug that drive in here to bring files back from it.</p>')};
  const lock=()=>{b.innerHTML=mid(`<b style="font-size:1.35rem">Your backup is here</b><p class="dm" style="max-width:26rem">Type the password you made for the backup in Windows.</p><form style="display:grid;gap:.9rem;justify-items:center;width:min(20rem,80%)">${PCB.drives.length>1?`<select class="field" aria-label="Drive">${PCB.drives.map(d=>`<option>${esc(d)}</option>`).join('')}</select>`:''}<input class="field" type="password" aria-label="Backup password" placeholder="Backup password"><p role="status" data-err style="color:var(--p);min-height:1.4em"></p><button class="btn">Open</button></form>`);
    const f=b.querySelector('form'),i=f.querySelector('input'),er=f.querySelector('[data-err]'),bt=f.querySelector('button');
    f.onsubmit=async e=>{e.preventDefault();if(bt.disabled)return;bt.disabled=true;er.textContent='Opening...';try{await pcb('backup',{op:'open',drive:f.querySelector('select')?.value||PCB.drives[0],pw:i.value})}catch(x){er.textContent=x.message;i.value='';i.focus()}bt.disabled=false};
    setTimeout(()=>{if(!B.classList.contains('locked')&&desks[cur].on===w)i.focus()},80)};
  const full=()=>{s=PCB.snaps[0]?.id||'';at=q='';
    if(!s){b.innerHTML=mid('<b style="font-size:1.35rem">This backup is empty</b><p class="dm">Run "Back up this PC" in Windows first.</p>');return}
    b.innerHTML=`<div style="display:grid;grid-template-rows:auto auto 1fr auto;gap:.8rem;height:100%"><div class="row" style="flex-wrap:wrap;gap:.6rem"><select class="field" aria-label="Which backup" style="flex:1;min-width:12rem">${PCB.snaps.map((x,i)=>`<option value="${esc(x.id)}">${i?'':'Newest: '}${when(x.t)}</option>`).join('')}</select><form style="flex:1;min-width:12rem"><input class="field" type="search" aria-label="Find by name" placeholder="Find by name"></form><button class="btn q" data-k="close">Close backup</button></div><div class="ell" data-path></div><div data-list style="overflow:auto;scrollbar-width:thin;min-height:0"></div><div class="row" style="gap:.8rem"><button class="btn" data-k="bring"></button><span class="ell dm" data-sel role="status" style="flex:1"></span></div></div>`;
    b.querySelector('select').onchange=e=>{s=e.target.value;at=q='';b.querySelector('input').value='';load()};
    b.querySelector('form').onsubmit=e=>{e.preventDefault();q=e.target.firstChild.value.trim();load()};load()};
  const foot=()=>{const x=b.querySelector('[data-sel]'),k=b.querySelector('[data-k=bring]');if(!x)return;const j=PCB.job;x.textContent=j.busy?`Bringing back ${j.name}...`:sel?`${sel.n}${sel.dir?'':', '+size(sel.size)}`:'Pick a file or folder. Open a folder with a double click.';k.textContent='Bring back';k.disabled=j.busy||!sel;k.style.opacity=k.disabled?.45:''};
  const load=async()=>{const me=++nr,L=b.querySelector('[data-list]'),P=b.querySelector('[data-path]');sel=null;foot();
    P.innerHTML=q?`<button data-go="">Backup</button> <span class="dm">/</span> <b>Names with "${esc(q)}"</b>`:'<button data-go="">Backup</button>'+trail.map((x,i)=>` <span class="dm">/</span> <button data-go="${i}">${esc(x.n)}</button>`).join('');
    L.innerHTML='<p class="dm" style="padding:.6rem">Looking...</p>';
    try{const r=await API(`backup/ls?s=${s}&`+(q?'q='+encodeURIComponent(q):'p='+encodeURIComponent(at)));if(me!==nr||!L.isConnected)return;items=r.items;
      L.innerHTML=items.length?items.map((f,i)=>`<button class="li" data-i="${i}"><span class="row" style="gap:.6rem;min-width:0"><span style="opacity:.75">${ic(f.dir?'folder':{pic:'img',song:'music',film:'play'}[KIND(f.n)]||'pen')}</span><span class="ell">${esc(f.n)}${q?` <span class="dm">${esc(f.p.split('/').slice(4,-1).join('/'))}</span>`:''}</span></span><span class="dm">${f.dir?'':size(f.size)}</span></button>`).join('')+(r.more?`<p class="dm" style="padding:.6rem">And ${r.more} more. Search for a longer part of the name.</p>`:''):`<p class="dm" style="padding:.6rem">${q?'Nothing has that name.':'This folder is empty.'}</p>`}
    catch(x){if(me===nr&&L.isConnected)L.innerHTML=`<p style="padding:.6rem">${esc(x.message)}</p>`}};
  const enter=f=>{if(q){q='';b.querySelector('input').value='';trail=[]}trail.push(f);at=f.p;load()};
  const show=()=>{const v=PCB.open?'open'+PCB.open:PCB.drives.length?'lock'+PCB.drives:'none';if(v!==view){view=v;trail=[];PCB.open?full():PCB.drives.length?lock():none()}else foot()};
  b.onclick=e=>{const g=e.target.closest('[data-go]'),l=e.target.closest('[data-i]'),k=e.target.closest('[data-k]')?.dataset.k;
    if(g){q='';b.querySelector('input').value='';trail=g.dataset.go===''?[]:trail.slice(0,+g.dataset.go+1);at=trail.at(-1)?.p||'';return load()}
    if(l){sel=items[l.dataset.i];b.querySelectorAll('[data-i]').forEach(x=>x.classList.toggle('on',x===l));return foot()}
    if(k==='close')pcb('backup',{op:'close'}).catch(x=>toast(x.message));if(k==='bring'&&sel)pcb('backup',{op:'bring',s,p:sel.p}).catch(x=>toast(x.message))};
  b.ondblclick=e=>{const l=e.target.closest('[data-i]'),f=l&&items[l.dataset.i];if(f?.dir)enter(f)};
  b.onkeydown=e=>{const l=e.target.closest('[data-i]');if(!l)return;if(/^Arrow(Up|Down)$/.test(e.key)){e.preventDefault();e.stopPropagation();const n=e.key==='ArrowDown'?l.nextElementSibling:l.previousElementSibling;if(n?.dataset.i){n.focus();n.click()}}
    else if(e.key==='Enter'){e.preventDefault();e.stopPropagation();const f=items[l.dataset.i];f.dir?enter(f):l.click()}};
  show();on('pcb',()=>{if(b.isConnected)show()});every(b,()=>{if(!(t++%2))pcb('backup').catch(()=>{})})};
WG.backup.mk=e=>{e.innerHTML=pill('save','x','PC backup');const f=()=>e.querySelector('[data-x]').textContent=PCB.open?'Open':PCB.drives.length?'Drive found':'No drive';f();on('pcb',f)};
BL.backup.mk=e=>{e.innerHTML=ic('save');e.dataset.app='backup'};
setInterval(()=>{if(!document.hidden)pcb('backup').catch(()=>{})},10000);
if(!store.get('tasks'))store.set('tasks',T().map(t=>[t[0],0]));

// ---------- Terminal: a real shell. xterm.js draws it, in the desktop's own colours.
const px=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
const hex=v=>{px.clearRect(0,0,1,1);px.fillStyle=v;px.fillRect(0,0,1,1);return'#'+[...px.getImageData(0,0,1,1).data].slice(0,3).map(x=>x.toString(16).padStart(2,'0')).join('')};
const inks=()=>{const l=dark?.8:.5,k=(h,c=.12)=>hex(`oklch(${l} ${c} ${h})`),b=(h,c=.13)=>hex(`oklch(${dark?.87:.42} ${c} ${h})`);return{background:'rgba(0,0,0,0)',foreground:hex(pal.tx),cursor:hex(pal.p),cursorAccent:hex(pal.op),selectionBackground:hex(pal.s3),
  black:hex(dark?pal.s3:pal.tx),red:k(25),green:k(145),yellow:k(85),blue:k(250),magenta:hex(pal.p),cyan:hex(pal.t),white:hex(dark?pal.tx:pal.dm),
  brightBlack:hex(pal.dm),brightRed:b(25),brightGreen:b(145),brightYellow:b(85),brightBlue:b(250),brightMagenta:b(330),brightCyan:b(200),brightWhite:hex(pal.tx)}};
// "kit wall forest" in the shell reaches the desktop through here. Only looks can be changed.
const KIT={wall:a=>{const x=a?WALLS.find(q=>q.n.toLowerCase().includes(a.toLowerCase())):rand(WALLS);x?set({wall:x.id}):toast('No wallpaper with that name.')},
  layout:a=>Object.hasOwn(LAYOUTS,a)?use(a):toast('Choose one: '+Object.keys(LAYOUTS).join(', ')),colour:a=>/^#[0-9a-f]{6}$/i.test(a)?set({src:'custom',seed:a}):set({src:'wall'}),shuffle:()=>shuffle(),mode:()=>set({mode:dark?'light':'dark'}),undo:()=>undo()};
// Every shell has a name, so after a crash its window finds it again.
let given='';const named=w=>{w.sid=given||crypto.randomUUID();given=''};
// A terminal on the desktop itself has no window to close, so it starts again when its shell ends.
APPS.term.make=(b,w)=>{if(w.app){named(w);return shell(b,w)}
  const go=()=>{const n=el('<div style="height:100%"></div>');b.replaceChildren(n);b.style.overflow='hidden';const x={again:()=>setTimeout(()=>b.isConnected&&go(),1000)};named(x);shell(n,x)};go()};
function shell(b,w,ask=''){
  b.classList.add('mono');b.style.overflow='hidden';b.innerHTML='<div style="height:100%"></div>';const box=b.firstChild;
  const t=new Terminal({fontFamily:'"Cascadia Mono",monospace',fontSize:15,lineHeight:1.15,cursorBlink:!still,cursorStyle:'bar',cursorWidth:2,allowTransparency:true,scrollback:5000,theme:inks()}),fit=new FitAddon.FitAddon();
  t.loadAddon(fit);t.open(box);
  t.attachCustomKeyEventHandler(e=>{
    if(e.ctrlKey&&e.code==='Space')return false;                                    // search, as everywhere
    if(e.ctrlKey&&e.shiftKey&&e.code==='KeyC'){if(e.type==='keydown'&&t.hasSelection())navigator.clipboard.writeText(t.getSelection()).catch(()=>{});e.preventDefault();return false}
    // Without Shift, as in other programs. With nothing marked, Ctrl+C still stops what is running.
    if(e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.code==='KeyC'&&t.hasSelection()){if(e.type==='keydown'){navigator.clipboard.writeText(t.getSelection()).catch(()=>{});t.clearSelection()}e.preventDefault();return false}
    if(e.ctrlKey&&!e.altKey&&e.code==='KeyV')return false;                          // the browser pastes
    // A word at a time, as in Windows: back is Ctrl+W for the shell, forward is Alt+D.
    if(e.ctrlKey&&!e.altKey&&(e.key==='Backspace'||e.key==='Delete')){if(e.type==='keydown'&&live1)send(enc.encode(e.key==='Delete'?'\x1bd':'\x17'));e.preventDefault();return false}
    return true});
  box.addEventListener('keydown',e=>{if(!(e.ctrlKey&&e.code==='Space'))e.stopPropagation()});  // keys typed here are not desktop shortcuts
  // Claude Code fetches a picture itself when it hears Ctrl+V, so that goes through when there is no text to paste.
  box.addEventListener('paste',e=>{const d=e.clipboardData;if(d&&!d.getData('text/plain')&&[...d.items].some(i=>i.type.startsWith('image/'))){e.preventDefault();e.stopPropagation();if(live1)send(enc.encode('\x16'))}},true);
  t.parser.registerOscHandler(777,d=>{const[k,c,...a]=d.split(';');if(live1&&k==='kit'&&Object.hasOwn(KIT,c))KIT[c](a.join(';'));return true});
  const ws=new WebSocket(`ws://${location.host}/api/term?id=${w.sid}${ask}`),enc=new TextEncoder();ws.binaryType='arraybuffer';
  let live1=false;const send=d=>ws.readyState===1&&ws.send(d),dims=()=>send(JSON.stringify([t.cols,t.rows]));
  ws.onopen=()=>{fit.fit();dims()};ws.onmessage=e=>{if(typeof e.data==='string')t.write('',()=>live1=true);else t.write(new Uint8Array(e.data))};
  ws.onclose=()=>{if(b.isConnected)w.again?w.again():closeW(w)};
  t.onData(d=>live1&&send(enc.encode(d)));t.onBinary(d=>live1&&send(Uint8Array.from(d,c=>c.charCodeAt(0))));t.onResize(dims);
  let h;const ro=new ResizeObserver(()=>{clearTimeout(h);h=setTimeout(()=>b.isConnected&&box.offsetWidth&&fit.fit(),90)});ro.observe(box);
  on('set',()=>setTimeout(()=>{if(b.isConnected)t.options.theme=inks()}));
  const end=setInterval(()=>{if(!b.isConnected){clearInterval(end);ro.disconnect();ws.close(1000);t.dispose()}},500);
  // A terminal that came with a layout waits for a click, so Space and the other shortcuts work there too.
  b.onclick=()=>t.focus();setTimeout(()=>{if(!w.auto&&!B.classList.contains('locked')&&b.isConnected&&desks[cur].on===w)t.focus()},80)}

// The first terminal is slow to open because its font and code are still cold. Warm them up once, out of sight.
setTimeout(()=>requestIdleCallback(()=>document.fonts.load('15px "Cascadia Mono"').catch(()=>{}).then(()=>{
  const h=el('<div class="mono" style="position:fixed;left:-9999px;width:600px;height:300px"></div>');B.append(h);const t=new Terminal({fontFamily:'"Cascadia Mono",monospace',fontSize:15,lineHeight:1.15,allowTransparency:true,theme:inks()});
  t.open(h);t.write('kit',()=>setTimeout(()=>{t.dispose();h.remove()},200))}),{timeout:4000}),1500);

// ---------- Logins need no password. Only a stick from before that asks for its old one, a last time, to move them out.
function locked(b,w,go){
  const app=w.app.n;
  const card=(title,text,fields,btn,ok,more='')=>{b.innerHTML=`<form style="min-height:100%;display:grid;place-content:center;justify-items:center;gap:.9rem;text-align:center"><div class="shape" style="width:4.2rem;height:4.2rem;background:var(--p);color:var(--op);display:grid;place-items:center;font-size:1.7rem">${ic(w.app.i)}</div><b style="font-size:1.35rem">${title}</b><p class="dm" style="max-width:26rem">${text}</p>${fields.map(f=>`<input class="field" type="password" placeholder="${f}" aria-label="${f}" autocomplete="off" style="width:min(22rem,80%)">`).join('')}<p data-err role="alert" style="min-height:1.4em;color:var(--t)"></p><div class="row"><button class="btn">${btn}</button>${more}</div></form>`;
    const f=b.firstChild,i=[...f.querySelectorAll('input')],er=f.querySelector('[data-err]'),bt=f.querySelector('.btn');
    f.onsubmit=async e=>{e.preventDefault();if(bt.disabled)return;bt.disabled=true;er.textContent='';try{await ok(...i.map(x=>x.value))}catch(x){er.textContent=x.message;i.forEach(q=>q.value='');i[0]?.focus()}bt.disabled=false};
    setTimeout(()=>{if(!B.classList.contains('locked')&&desks[cur].on===w)i[0]?.focus()},80);return f};
  const unlock=()=>{card(app+' is locked','Type the password you made for this stick one last time. After that, Claude, Brave and Spotify open without it.',['Password'],'Unlock',async p=>{await API('vault',{op:'open',pw:p});go()},'<button type="button" class="btn q" data-k="forgot">Forgot it</button>').querySelector('[data-k=forgot]').onclick=()=>card('Start over?','This deletes the Claude, Brave and Spotify logins on this stick for good, with the Claude history and everything saved in Brave, such as bookmarks. Your files stay. You can then sign in again.',[],'Delete and start over',async()=>{await API('vault',{op:'reset'});go()},'<button type="button" class="btn q" data-k="keep">Go back</button>').querySelector('[data-k=keep]').onclick=unlock};
  API('vault').then(v=>({locked:unlock,open:go})[v.state](),e=>toast(e.message))}

// ---------- Claude: the real Claude Code.
APPS.claude.n='Claude Code';APPS.claude.info='In the terminal';
// Claude Code may already run in a normal terminal, because it was typed there. Then that window comes forward, not a second one.
addEventListener('load',()=>{const old=start;start=(k,arg)=>{const all=desks.flatMap(d=>d.w),w=k==='claude'&&!arg&&!all.some(x=>x.id===k)&&all.find(x=>x.sid&&D.claude?.includes(x.sid));
  if(!w)return old(k,arg);if(w.desk!==cur)go(w.desk);focus(w);w.e.querySelector('.xterm textarea')?.focus();return w}});
APPS.claude.make=(b,w)=>{named(w);locked(b,w,()=>shell(b,w,'&app=claude'+(w.arg?'&ask='+encodeURIComponent(w.arg):'')))};

// ---------- Brave, Spotify and the Claude app: programs with windows of their own, above the desktop. Ours only opens them.
IC.waves='M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM7.200 9.600c3.300-1 6.900-.7 9.800.9M7.800 12.600c2.800-.8 5.700-.5 8 .8M8.400 15.500c2.200-.6 4.300-.4 6.200.6';
for(const[k,n,i,info,c]of[['brave','Brave','globe','Browse the web',[25,'#e2502b']],['spotify','Spotify','waves','Music from your account',[145,'#1f9d4d']],['claudeapp','Claude Code app','spark','In its own window',[45,'#d97757']]]){
  APPC[k]=c;if(k!=='claudeapp')BASE.pins.splice(-2,0,k);
  APPS[k]={n,i,info,float:true,make:(b,w)=>locked(b,w,()=>{b.innerHTML=`<p class="dm" style="height:100%;display:grid;place-content:center;text-align:center">Opening ${n}<br>The first time can take a minute on a slow stick.</p>`;API('program',{op:'open',n:k}).catch(e=>toast(e.message)).finally(()=>closeW(w))})}}
// A desktop saved before these two existed gets them in its dock once.
if(!store.get('programs')){const s=store.get('now');if(Array.isArray(s?.pins)){s.pins.push(...['brave','spotify'].filter(k=>!s.pins.includes(k)));store.set('now',s)}store.set('programs',1)}
// Which programs are open, also when they are put away. The dock marks its own icons; the others get an icon beside it while they are open.
const PROG=a=>({'brave-browser':'brave',spotify:'spotify','com.anthropic.claude':'claudeapp','claude-desktop':'claudeapp'})[a.toLowerCase()];
const showProg=p=>API('program',{op:'show',id:p.id}).catch(x=>toast(x.message)),progT=p=>(p.n||p.app)+(p.min?' (put away, click to bring back)':'');
document.head.append(el(`<style>.progs{display:flex;align-items:center;gap:.4rem}.left .progs,.right .progs{flex-direction:column}.progs button{position:relative;width:calc(var(--bar)*.62);height:calc(var(--bar)*.62);font-size:calc(var(--bar)*.3);display:grid;place-items:center}.progs button::after{content:'';position:absolute;bottom:-.2rem;left:calc(50% - .35rem);width:.7rem;height:.18rem;border-radius:1rem;background:var(--p)}
.progs .put>*,.dock .run.put>*{box-shadow:inset 0 0 0 2px var(--p)}</style>`));
{const mk=BL.dock.mk;BL.dock.mk=e=>{mk(e);const f=()=>{for(const b of e.querySelectorAll('[data-app]')){const k=b.dataset.app;if(!['brave','spotify','claudeapp'].includes(k))continue;const L=PROGS.filter(p=>PROG(p.app)===k),t=L[0]?.min?progT(L[0]):APPS[k].n;b.classList.toggle('run',!!L.length);b.classList.toggle('put',!!L.length&&L.every(p=>p.min));b.title=t;b.setAttribute('aria-label',t)}};
  on('ws',f);on('progs',f);f();
  e.addEventListener('click',v=>{const k=v.target.closest('[data-app]')?.dataset.app,p=k&&PROGS.find(p=>PROG(p.app)===k);if(!p||B.classList.contains('edit'))return;v.stopPropagation();closePop();showProg(p)})}}
BL.open={n:'Open programs',i:'win',mk(e){e.innerHTML='<div class="progs"></div>';const d=e.firstChild;let was='';
  const f=()=>{const dock=Object.values(S.bars).flat(2).includes('dock'),L=PROGS.filter(p=>!dock||!S.pins.includes(PROG(p.app))).sort((a,b)=>a.id-b.id),k=JSON.stringify(L);e.style.display=L.length||B.classList.contains('edit')?'':'none';if(k===was)return;was=k;
    d.innerHTML=L.map(p=>`<button data-prog="${p.id}" class="${p.min?'put':''}" title="${esc(progT(p))}" aria-label="${esc(progT(p))}">${PROG(p.app)?appIcon(PROG(p.app)):ic('win')}</button>`).join('')};
  f();on('progs',f);on('ws',f);e.onclick=v=>{const b=v.target.closest('[data-prog]');if(!b||B.classList.contains('edit'))return;v.stopPropagation();closePop();showProg({id:+b.dataset.prog})}}};
// It goes beside the dock, or else beside the desktops. A desktop saved before this existed gets it once.
{const add=b=>{const Z=Object.values(b).flat();if(Z.some(z=>z.includes('open')))return false;const z=Z.find(z=>z.includes('dock'))||Z.find(z=>z.includes('ws'))||Z.find(z=>z.length);if(!z)return false;z.splice((z.includes('dock')?z.indexOf('dock'):z.includes('ws')?z.indexOf('ws'):z.length-1)+1,0,'open');return true};
  add(BASE.bars);for(const{s:{bars:b}}of Object.values(LAYOUTS))if(b)add(b);
  if(!store.get('open')){const s=store.get('now');if(s?.bars&&add(s.bars))store.set('now',s);store.set('open',1)}}
// Watching something in Brave is not being away. And the lock screen has to cover their windows too.
setInterval(()=>{if(!document.hasFocus())act=Date.now()},4000);
// Petals, rain and the like keep the processor busy, so they stand still while Brave or Spotify is in front.
document.head.append(el('<style>.away #fx i{animation-play-state:paused!important}</style>'));
{const f=()=>B.classList.toggle('away',!document.hasFocus());addEventListener('focus',f);addEventListener('blur',f)}
{let was=true;new MutationObserver(()=>{const v=B.classList.contains('locked');if(v&&!was)API('program',{op:'hide'}).catch(()=>{});was=v}).observe(B,{attributeFilter:['class']})}

// ---------- Files
const KIND=n=>{const x=n.split('.').pop().toLowerCase();return/^(png|jpe?g|gif|webp|avif|bmp|svg)$/.test(x)?'pic':/^(mp3|ogg|wav|flac|m4a|opus)$/.test(x)?'song':/^(mp4|webm|mkv|mov)$/.test(x)?'film':/^(pdf|zip|gz|xz|7z|rar|docx?|xlsx?|pptx?|exe|iso|img|db|sqlite|ttf|woff2?)$/.test(x)?'':'text'};
APPS.files.make=(b,w)=>{
  let at='',sel=null,items=[],trash=false,dirty=false,nr=0;
  b.innerHTML=`<div style="display:grid;grid-template-rows:auto 1fr;gap:.8rem;height:100%"><div class="row" style="flex-wrap:wrap;gap:.5rem"><div class="ell" data-path style="flex:1;min-width:8rem"></div><button class="btn q" data-k="folder">${ic('folder')}New folder</button><button class="btn q" data-k="note">${ic('pen')}New note</button><button class="btn q" data-k="trash">Trash</button></div><div style="display:grid;grid-template-columns:1.1fr 1fr;gap:1.1rem;min-height:0"><div data-list tabindex="0" style="overflow:auto;scrollbar-width:thin;outline:0"></div><div data-see style="overflow:auto;scrollbar-width:none;display:flex;flex-direction:column;gap:.7rem;min-width:0"></div></div></div>`;
  const q=s=>b.querySelector(s),list=q('[data-list]'),see=q('[data-see]'),path=q('[data-path]'),full=n=>at?at+'/'+n:n,url=n=>'/api/raw?p='+encodeURIComponent(full(n));
  const safe=f=>async(...a)=>{try{return await f(...a)}catch(e){toast(e.message)}};
  const keep=()=>!dirty||(toast('Save or cancel your note first.'),false);
  const load=safe(async pick=>{
    const j=await API(trash?'ls?trash':'ls?p='+encodeURIComponent(at));items=j.items;sel=null;dirty=false;
    path.innerHTML=trash?'<b>Trash</b>':['Home',...at.split('/').filter(Boolean)].map((p,i,L)=>`<button data-go="${i}" style="${i===L.length-1?'font-weight:700':'color:var(--dm)'}">${esc(p)}</button>`).join(' <span class="dm">/</span> ');
    q('[data-k=trash]').textContent=trash?'Back to files':'Trash';for(const k of['folder','note'])q(`[data-k=${k}]`).style.display=trash?'none':'';
    list.innerHTML=items.length?items.map((f,i)=>`<button class="li" data-i="${i}"><span class="row" style="gap:.6rem;min-width:0"><span style="opacity:.75">${ic(f.dir?'folder':{pic:'img',song:'music',film:'play'}[KIND(f.n)]||'pen')}</span><span class="ell">${esc(f.n)}</span></span><span class="dm">${f.dir?'':size(f.size)}</span></button>`).join(''):`<p class="dm" style="padding:.6rem">${trash?'The trash is empty.':'Nothing here yet.'}</p>`;
    const i=items.findIndex(f=>f.n===pick);i<0?idle():show(i)});
  const idle=()=>{see.innerHTML=trash?(items.length?'<p class="dm">Pick something to bring it back.</p><div><button class="btn q" data-k="empty">Empty the trash</button></div>':''):'<p class="dm">Pick a file to see it. Open a folder with a double click.</p>'};
  const show=safe(async i=>{
    sel=items[i];const me=++nr,f=sel;list.querySelectorAll('.li').forEach(x=>x.classList.toggle('on',+x.dataset.i===i));list.querySelector('.on')?.scrollIntoView({block:'nearest'});
    if(trash){see.innerHTML=`<b class="ell">${esc(f.n)}</b><p class="dm">Was in ${esc(f.from.split('/').slice(3,-1).join('/')||'Home')}</p><div><button class="btn" data-k="restore">Put back</button></div>`;return}
    const k=f.dir?'':KIND(f.n),r='border-radius:calc(var(--r)*.6)';
    see.innerHTML=`<div data-pre></div><b class="ell">${esc(f.n)}</b><p class="dm">${f.dir?'Folder':size(f.size)}, changed ${new Date(f.t*1000).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</p><div class="row" style="flex-wrap:wrap;gap:.5rem">${f.dir?'<button class="btn" data-k="open">Open</button>':''}${k==='pic'?'<button class="btn" data-k="wall">Use as wallpaper</button>':''}${k==='song'?'<button class="btn" data-k="play">Play</button>':''}<button class="btn q" data-k="rename">Rename</button><button class="btn q" data-k="del">Move to trash</button></div>`;
    const pre=see.firstChild;
    if(k==='pic')pre.innerHTML=`<img src="${esc(url(f.n))}" alt="" style="width:100%;max-height:22rem;object-fit:contain;${r}">`;
    else if(k==='film')pre.innerHTML=`<video src="${esc(url(f.n))}" controls style="width:100%;${r}"></video>`;
    else if(k==='text'&&f.size<1e6){const t=await(await fetch(url(f.n))).text();if(me!==nr)return;if(t.includes('\0')||t.includes('\uFFFD'))return;   // not text after all
      const a=el(`<textarea class="field mono" spellcheck="false" aria-label="Text" style="height:min(20rem,45vh);padding:.8rem 1rem;resize:vertical;line-height:1.5"></textarea>`),bar=el('<div class="row" style="margin-top:.5rem;display:none"><button class="btn" data-k="save">Save</button><button class="btn q" data-k="cancel">Cancel</button></div>');
      a.value=t;a.oninput=()=>{dirty=true;bar.style.display=''};a.onkeydown=e=>{if(e.ctrlKey&&e.key==='s'){e.preventDefault();act('save')}};pre.append(a,bar)}});
  // Asks for a name in the preview side.
  const ask=(label,v,ok)=>{see.innerHTML=`<form style="display:grid;gap:.7rem"><label class="dm">${label}</label><input class="field" autocomplete="off" spellcheck="false" aria-label="${label}"><div class="row"><button class="btn">OK</button><button type="button" class="btn q" data-k="back">Cancel</button></div></form>`;const f=see.firstChild,i=f.querySelector('input');i.value=v;i.focus();const d=v.lastIndexOf('.');i.setSelectionRange(0,d>0?d:v.length);f.onsubmit=safe(async e=>{e.preventDefault();const n=await ok(i.value);load(n)})};
  const enter=n=>{at=full(n);load()};
  const act=safe(async k=>{
    if(k==='save'){await API('do',{op:'write',p:full(sel.n),text:see.querySelector('textarea').value});dirty=false;toast('Saved.');return load(sel.n)}
    if(k==='cancel'){dirty=false;return load(sel.n)}
    if(!keep())return;
    if(k==='trash'){trash=!trash;return load()}
    if(k==='folder')return ask('Name of the new folder','New folder',async n=>(await API('do',{op:'mkdir',p:at,n})).n);
    if(k==='note')return ask('Name of the new note','note.txt',async n=>(await API('do',{op:'new',p:at,n})).n);
    if(k==='back')return load(sel?.n);
    if(k==='empty'){see.innerHTML='<p>Delete everything in the trash for good? This cannot be undone.</p><div class="row"><button class="btn" data-k="really">Delete for good</button><button class="btn q" data-k="back">Keep</button></div>';return}
    if(k==='really'){await API('do',{op:'empty'});return load()}
    if(!sel)return;const f=sel;
    if(k==='open')enter(f.n);
    if(k==='restore'){const r=await API('do',{op:'restore',p:f.n});toast(r.n+' is back.');load()}
    if(k==='rename')ask('New name',f.n,async n=>(await API('do',{op:'rename',p:full(f.n),n})).n);
    if(k==='del'){await API('do',{op:'trash',p:full(f.n)});toast(f.n+' is in the trash.');load()}
    if(k==='wall'||k==='play'){const x=await(await fetch(url(f.n))).blob(),F=new File([x],f.n,{type:x.type});k==='wall'?addWall(F):songs([F])}});
  b.onclick=e=>{const g=e.target.closest('[data-go]'),k=e.target.closest('[data-k]')?.dataset.k,l=e.target.closest('[data-i]');if(k)return act(k);if(!(g||l)||!keep())return;if(g){at=at.split('/').slice(0,+g.dataset.go).join('/');load()}else show(+l.dataset.i)};
  list.ondblclick=e=>{const l=e.target.closest('[data-i]'),f=l&&items[l.dataset.i];if(f?.dir&&!trash&&keep())enter(f.n)};
  list.onkeydown=e=>{const i=items.indexOf(sel);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();if(items.length&&keep())show(Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowDown'?1:-1))))}
    else if(e.key==='Enter'&&sel?.dir&&!trash){e.preventDefault();e.stopPropagation();enter(sel.n)}else if(e.key==='Backspace'&&at&&!trash&&keep()){e.stopPropagation();at=at.split('/').slice(0,-1).join('/');load()}else if(e.key==='Delete'&&sel&&!trash){e.stopPropagation();act('del')}};
  load()};

// ---------- Settings of this computer: Wi-Fi, Bluetooth, sound, screen and light, about.
document.head.append(el(`<style>.sys .li{padding:.7rem 1rem;background:var(--s2);margin-bottom:3px}.sys .li>:first-child{flex:none}.sys .li>.ell{flex:1}.sys .li.on{background:var(--p)}.sys form{display:flex;gap:.5rem;margin:.5rem 0}.sys form input{flex:1;min-width:0}.sys>.row{margin-bottom:.8rem}.sys>.row h3{visibility:hidden}.sys .li .btn{flex:none}
.warn{padding:.9rem 1.1rem;margin:0 0 .8rem;border-radius:calc(var(--r)*.6);background:var(--s3);display:grid;gap:.4rem;justify-items:start}.warn p{margin:0}.qp .warn{margin:0}.ask{font:600 2.2rem/1.2 var(--head,inherit);letter-spacing:.2em}</style>`));
const slideRow=(n,v,k)=>`<div class="opt" data-l="${n}"><div>${n}</div><div class="rg"><input type="range" min="0" max="100" value="${v}" data-x="${k}" aria-label="${n}" style="--v:${v}%"><output>${v}%</output></div></div>`;
// Sends only the newest value while a slider moves.
const slideTo=(h)=>{for(const r of h.querySelectorAll('[data-x]')){let next=null,busy=false;r.oninput=async()=>{r.style.setProperty('--v',r.value+'%');r.nextElementSibling.textContent=r.value+'%';next=+r.value;if(busy)return;busy=true;try{while(next!=null){const v=next;next=null;await API('pc',{[r.dataset.x]:v})}}catch(x){toast(x.message)}finally{busy=false}}}};
const BTI={'audio-headset':'music','audio-headphones':'music','audio-card':'vol','input-keyboard':'keys','input-gaming':'game',phone:'bell',computer:'win'};
document.head.append(el('<style>.spin{flex:none;width:1em;height:1em;border:2px solid;border-right-color:transparent;border-radius:50%;animation:spin .9s linear infinite}@keyframes spin{to{rotate:1turn}}</style>'));
function drawBt(h){let s=null,err='',was='',wait=false,own='';h.classList.add('sys');
  const f=()=>{const k=JSON.stringify([s&&{...s,wait:s.wait>30?2:s.wait>3?1:0},err,own]);if(k===was)return;was=k;const old=h.querySelector('form input')?.value||'';
    if(!s){h.innerHTML='<p class="dm">Looking...</p>';return}
    const slow=s.wait>30?'Bluetooth does not answer. Restart the PC if it stays like this.':s.wait>3?'Bluetooth is busy, one moment...':'';
    if(s.has&&s.wait&&!s.list.length&&!s.on){h.innerHTML=`<p role="status">${slow||'One moment...'}</p>`;return}
    if(!s.has){h.innerHTML='<p>Selmora found no Bluetooth in this PC.</p><p class="dm">If the PC has it, it may be switched off in the PC\'s own start menu (BIOS).</p>';return}
    const q=s.ask,line=d=>`<div class="li ${d.on?'on':''}">${ic(BTI[d.kind]||'bt')}<span class="ell">${esc(d.n)}</span>${d.bat!=null?`<span>${d.bat}%</span>`:''}${own===d.id||s.busy===d.id?`<span class="row" style="gap:.5rem;flex:none" role="status"><i class="spin"></i>${d.on?'One moment...':d.paired?'Connecting...':'Pairing...'}</span>`:`<button class="btn q" data-do="${d.on?'leave':'join'}" data-id="${esc(d.id)}">${d.on?'Disconnect':d.paired?'Connect':'Pair'}</button>${d.paired?`<button class="btn q" data-do="forget" data-id="${esc(d.id)}">Forget</button>`:''}`}</div>`;
    h.innerHTML=`<div class="opt" data-l="Bluetooth"><div>Bluetooth</div><button class="sw ${s.on?'on':''}" role="switch" aria-checked="${s.on}" aria-label="Bluetooth"></button></div>${err?`<div class="warn" role="alert"><p>${esc(err)}</p></div>`:''}${slow?`<p role="status">${slow}</p>`:''}
      ${q?`<div class="warn">${q.show?`<b>Type this on the device, then press Enter there</b><span class="ask">${esc(q.show)}</span>`:q.same?`<b>Does the device show the same number?</b><span class="ask">${esc(q.same)}</span><p>Both should show it, so you know it is the right device. If yours has no screen, choose Yes.</p><div class="row"><button class="btn" data-yes>Yes, pair</button><button class="btn q" data-no>No</button></div>`:q.allow?'<b>Let this device connect?</b><div class="row"><button class="btn" data-yes>Yes</button><button class="btn q" data-no>No</button></div>':'<b>Type the code of the device. Often it is 0000.</b><form><input class="field" maxlength="16" aria-label="Code"><button class="btn">Pair</button></form>'}</div>`:''}
      ${!s.on?'<p class="dm">Bluetooth is off.</p>':`<h3>Your devices</h3>${s.list.filter(d=>d.paired).map(line).join('')||'<p class="dm">None yet.</p>'}<div class="row sb" style="margin-top:1rem"><h3 style="margin:0;visibility:visible">Nearby</h3><button class="btn q" data-again ${own||s.busy?'disabled':''}>${own==='again'?'Searching...':'Search again'}</button></div>${s.list.filter(d=>!d.paired).map(line).join('')||'<p class="dm">Looking for devices...</p>'}<p class="dm" style="margin-top:.8rem">Not in the list? Earbuds: put them in the case, open the lid and hold the button until the light flashes. Other devices: hold the Bluetooth button until a light flashes. Keep it close to the PC.</p>`}`;
    const i=h.querySelector('form input');if(i){i.value=old;i.focus();h.querySelector('form').onsubmit=e=>{e.preventDefault();if(i.value)send({answer:i.value})}}};
  const send=(o,id='')=>{err='';own=id;f();return API('bt?scan=1',o).then(r=>{s=r},x=>{err=x.message}).finally(()=>{own='';f()})};
  h.onclick=e=>{const b=e.target.closest('button');if(!b||own&&!('yes'in b.dataset||'no'in b.dataset))return;if(b.classList.contains('sw'))send({on:!s.on});else if('again'in b.dataset)send({search:1},'again');else if('yes'in b.dataset)API('bt',{answer:true}).catch(()=>{});else if('no'in b.dataset)API('bt',{answer:false}).catch(()=>{});else if(b.dataset.do)send({do:b.dataset.do,id:b.dataset.id},b.dataset.id)};
  let t=0;f();every(h,()=>{if(wait||t++%2)return;wait=true;API('bt?scan=1').then(r=>{s=r;f()},x=>{err=x.message;f()}).finally(()=>wait=false)})}
function drawSound(h){h.classList.add('sys');h.innerHTML='<div class="opt" data-l="Volume"><div>Volume</div><div class="rg"><input type="range" data-s="vol" aria-label="Volume"><output></output></div></div><div class="opt"><div>Sound</div><button class="sw" role="switch" aria-label="Sound"></button></div><div data-o></div>';slid(h);
  const sw=h.querySelector('.sw'),o=h.querySelector('output'),v=()=>{sw.classList.toggle('on',!SND.mute);sw.setAttribute('aria-checked',!SND.mute);o.textContent=SND.vol+'%'};v();on('snd',v);sw.onclick=()=>setSnd({mute:!SND.mute});
  const box=h.lastChild;let was='',t=0,wait=false;const f=s=>{const k=JSON.stringify([s.outs,s.ins,s.mic]);if(k===was)return;was=k;const L=(a,i)=>a.map(d=>`<button class="li ${d.on?'on':''}" data-dev="${d.id}">${ic(i)}<span class="ell">${esc(d.n)}</span><span class="dm">${d.on?'In use':'Use this'}</span></button>`).join('');
    box.innerHTML=`<h3>Play sound through</h3>${L(s.outs,'vol')||'<p class="dm">No speaker found.</p>'}<h3>Microphone</h3>${s.ins.length?`${L(s.ins,'bell')}<div class="opt"><div>Microphone</div><button class="sw ${s.mic?'on':''}" data-mic role="switch" aria-checked="${s.mic}" aria-label="Microphone"></button></div>`:'<p class="dm">No microphone found.</p>'}`;
    box.onclick=e=>{const b=e.target.closest('button');if(b)API('pc','mic'in b.dataset?{mic:!s.mic}:{dev:+b.dataset.dev}).then(f,x=>toast(x.message))}};
  every(h,()=>{seeSnd();if(wait||t++%3)return;wait=true;API('pc').then(f,()=>{}).finally(()=>wait=false)})}
function drawLight(h){h.classList.add('sys');h.innerHTML='<p class="dm">One moment...</p>';API('pc').then(s=>{
    h.innerHTML=(s.screen==null?'<p class="dm">Selmora cannot change the light of this screen.</p>':slideRow('Screen brightness',s.screen,'screen'))+(s.kbd==null?'<p class="dm">Selmora found no keyboard light in this PC.</p>':slideRow('Keyboard light',s.kbd,'kbd'))+`<div class="opt" data-l="Night light"><div>Night light<small>Warmer colours</small></div><button class="sw" role="switch" aria-label="Night light"></button></div><div class="opt"><div>Battery</div><div style="text-align:right" data-b></div></div>`;slideTo(h);
    const sw=h.querySelector('.sw'),b=h.querySelector('[data-b]'),f=()=>{sw.classList.toggle('on',!!Q.night);sw.setAttribute('aria-checked',!!Q.night)};f();sw.onclick=()=>{Q.night=!Q.night;$('warm').style.opacity=Q.night?.17:0;emit('q');f()};every(h,()=>b.textContent=D.has===false?'This PC has none':`${D.bat}%, ${D.chg?'plugged in':'not plugged in'}`)},x=>h.textContent=x.message)}
function drawAbout(h){h.classList.add('sys');h.innerHTML='<p class="dm">One moment...</p>';API('pc').then(({about:a})=>{const L=[['This PC',a.pc||'Unknown'],['Processor',a.cpu],['Memory',size(a.mem)],['Your space on the stick',`${size(a.free)} free of ${size(a.size)}`],['Address in your network',a.ip||'Not connected'],['System',`Selmora OS on Debian 13, Linux ${a.linux}`]];
  h.innerHTML=L.map(([n,v])=>`<div class="opt"><div>${n}</div><div style="text-align:right;user-select:text">${esc(v)}</div></div>`).join('')},x=>h.textContent=x.message)}
const WINKEYS=[['Space','Search'],['Q','Close the window'],['T or Enter','New terminal'],['B','Brave'],['E','Files'],['C','Claude Code'],['I','Settings'],['W','Wallpapers'],['F','Full size'],['1 to 5','Go to a desktop'],['Tab','See all desktops'],['D','Show the desktop'],['L','Lock'],['K','Keyboard light'],['Shift + S, or F11','Screenshot of a part']];
// These pages come first in Settings. shell.js makes the list, so this waits for it.
addEventListener('load',()=>{const look={...PG},r=(...a)=>a.map(l=>({l,t:'sys'}));for(const k in look)delete PG[k];
  Object.assign(PG,{wifi:{n:'Wi-Fi',i:'wifi',top:'This computer',sys:1,rows:r('Wi-Fi'),draw(h){h.classList.add('sys');h.dataset.l='Wi-Fi';PANE.wifi(h)}},bt:{n:'Bluetooth',i:'bt',sys:1,rows:r('Bluetooth'),draw:drawBt},sound:{n:'Sound',i:'vol',sys:1,rows:r('Volume'),draw:drawSound},light:{n:'Screen and light',i:'sun',sys:1,rows:r('Screen brightness','Keyboard light','Night light'),draw:drawLight},about:{n:'About this PC',i:'info',sys:1,rows:r('This PC'),draw:drawAbout}},look);
  // Other words people search for.
  for(const[k,w]of Object.entries({wifi:'network internet wireless wlan connection hotspot',bt:'headphones earbuds pair wireless',sound:'audio speaker microphone mute loudness',light:'display dim backlight night battery',about:'system storage disk space memory processor version',wall:'background picture',colour:'color theme accent dark',text:'font size time name',lock:'password screensaver',panels:'launcher',keys:'keyboard hotkeys keybinds'}))PG[k].w=w;
  for(const[k,w]of Object.entries({files:'folder explorer documents downloads',term:'shell console command',brave:'browser internet web',spotify:'music songs',taskman:'processes kill system monitor',settings:'preferences control options'}))if(APPS[k])APPS[k].w=w;
  PG.layouts.top='Look';lastP='wifi';
  const keys=PG.keys.draw;PG.keys.draw=h=>{keys(h);h.append(el(`<div><h3>With the Windows key, from anywhere</h3>${WINKEYS.map(([k,n])=>`<div class="opt"><div>${n}</div><span class="key">Windows + ${k}</span></div>`).join('')}</div>`))}});

// The browser's own shortcuts (new tab, close, reload, tools) have no place here.
addEventListener('keydown',e=>{if(/^F(1|3|5|7|11|12)$/.test(e.key)||e.ctrlKey&&/^Key[WTNRPOUJHDGF]$/.test(e.code)||e.ctrlKey&&e.shiftKey&&/^Key[ICJ]$/.test(e.code)||e.altKey&&/^Arrow(Left|Right)$/.test(e.key)&&!e.target.closest?.('.xterm'))e.preventDefault()},true);
addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()});

// Search fades in, and a box that is still hidden cannot take the keyboard: keep trying until it does.
new MutationObserver(()=>{const f=n=>{if(n&&B.classList.contains('launch')&&document.activeElement!==$('q')){$('q').focus();requestAnimationFrame(()=>f(n-1))}};f(40)}).observe(B,{attributeFilter:['class']});

// ---------- After a crash: the helper remembers which windows were open, and gives them back.
(async()=>{
  while(B.classList.contains('locked')||typeof S!=='object'||!before)await wait(100);
  if(before.w?.length){
    for(const x of before.w){if(!APPS[x.id])continue;given=x.sid||'';const w=openW(x.id,{desk:x.desk,fl:x.fl});given='';w.r=x.r;w.full=x.full}
    cur=before.cur||0;tile();for(const[i,d]of desks.entries()){const k=before.w.filter(x=>x.desk===i).findIndex(x=>x.on);if(d.w[k])d.on=d.w[k]}
    focus(desks[cur].on);toast('The desktop restarted. Your windows are back.')}
  const list=()=>JSON.stringify({cur,w:desks.flatMap((d,i)=>d.w.map(w=>({id:w.id,desk:i,fl:!!w.fl,full:!!w.full,r:w.r,sid:w.sid,on:d.on===w})))});
  setInterval(()=>{const n=list();if(n!==sent&&wire.readyState===1){sent=n;wire.send(n)}},1000)})();
