'use strict';
// Loaded only in the bootable system, between parts.js and shell.js.
// It swaps the sample's example apps and numbers for real ones; the look stays the sample's own.
const API=async(p,body)=>{const r=await fetch('/api/'+p,body?{method:'POST',body:JSON.stringify(body)}:{}),j=await r.json().catch(()=>({error:'The system did not answer.'}));if(!r.ok)throw Error(j.error||'That did not work.');return j};
const size=n=>{for(const u of['B','KB','MB','GB'])if(n<1000||u==='GB')return(n<10&&u!=='B'?n.toFixed(1):Math.round(n))+' '+u;else n/=1000};

// ---------- System numbers
D.free=D.size=0;D.h.fill(0);D.m.fill(0);
let asking=false;
live=()=>{if(asking)return;asking=true;API('stats').then(s=>{Object.assign(D,{cpu:s.cpu,mem:s.mem,tmp:s.tmp,bat:s.bat??100,chg:s.plug,free:s.free,size:s.size,disk:s.size?100-s.free/s.size*100:0});D.h.push(D.cpu);D.h.shift();D.m.push(D.mem);D.m.shift()},()=>{}).finally(()=>asking=false)};
WG.storage.mk=(e,o)=>{
  if(o.v==='bar'){e.innerHTML='<div class="in" style="justify-content:center;gap:.5rem"><div class="row sb"><b>Your space</b><span class="dm"></span></div><div class="track"><i></i></div></div>';every(e,()=>{e.querySelector('span').textContent=`${size(D.size-D.free)} of ${size(D.size)}`;e.querySelector('i').style.transform=`scaleX(${D.disk/100})`})}
  else{e.innerHTML=pill('disk','x','free for your files');every(e,()=>e.querySelector('[data-x]').textContent=size(D.free))}};
{const mk=WG.load.mk;WG.load.mk=(e,o)=>{if(o.v!=='pill')return mk(e,o);e.innerHTML=pill('cpu','x','Processor');every(e,()=>e.querySelector('[data-x]').textContent=Math.round(D.cpu)+'%')}}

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
// Every layout needs a way to shut down. These two have no dock, and an older saved dock gets the icon once.
for(const k of['terminal','zen'])LAYOUTS[k].s.bars.top[2].push('power');
if(!store.get('power')){const s=store.get('now');if(Array.isArray(s?.pins)&&!s.pins.includes('power')){s.pins.push('power');store.set('now',s)}store.set('power',1)}
// Enter opens a terminal, but only on an empty desktop. With a window open it means "yes" to that window.
addEventListener('keydown',e=>{const w=desks[cur].on;
  if(e.key!=='Enter'||e.ctrlKey||e.altKey||e.shiftKey||!w||S.keys.term!=='Enter'||rec||['locked','launch','edit'].some(c=>B.classList.contains(c))||e.target.closest?.('button,[role=button],input,textarea'))return;
  e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)w.e.querySelector('.body button,.body input,.body textarea')?.focus()},true);

// ---------- Switches. Only the ones that do something are here.
WG.toggles.mk=e=>{const L=[['wifi','wifi','Wi-Fi'],['night','moon','Night light'],['dark','sun','Dark'],['lock','lock','Lock'],['power','power','Power']];
  e.innerHTML=`<div class="in"><div class="tg">${L.map(([k,i,n])=>`<button data-k="${k}">${ic(i)}<span class="ell">${n}</span></button>`).join('')}</div></div>`;
  const f=()=>e.querySelectorAll('[data-k]').forEach(b=>b.classList.toggle('on',b.dataset.k==='dark'?dark:!!Q[b.dataset.k])),net=r=>r.then(s=>{Q.wifi=s.on;emit('q')});
  f();on('set',f);on('q',f);net(API('wifi')).catch(()=>{Q.wifi=false;f()});
  e.onclick=v=>{const k=v.target.closest('[data-k]')?.dataset.k;if(!k)return;if(k==='lock')return lock(true);if(k==='power')return start('power');if(k==='dark')return set({mode:dark?'light':'dark'});
    if(k==='wifi')return net(API('wifi',{on:!Q.wifi})).catch(x=>toast(x.message));Q.night=!Q.night;$('warm').style.opacity=Q.night?.17:0;emit('q')}};

// ---------- Music: the songs in your Music folder.
const NONE=['No songs yet','Put songs in your Music folder',0,'w24'];M.list=[NONE];M.i=0;M.pos=0;M.on=false;
const finds=async(p='Music',deep=2)=>{const{items}=await API('ls?p='+encodeURIComponent(p)),out=[];for(const f of items){const q=p+'/'+f.n;if(f.dir){if(deep)out.push(...await finds(q,deep-1))}else if(KIND(f.n)==='song')out.push([f.n.replace(/\.\w+$/,''),p.split('/').slice(1).pop()||'Your song',0,rand(WALLS).id,'/api/raw?p='+encodeURIComponent(q)])}return out};
const scan=async()=>{const L=await finds().catch(()=>[]);if(!L.length||M.list[0]!==NONE)return false;M.list=L;M.i=0;emit('music');return true};
{const go=play,make=sound;
 play=(i=M.i,on=true)=>{if(M.list[0]!==NONE)return go(i,on);scan().then(ok=>ok?go(0):toast('Put songs in your Music folder, then press play.'))};
 sound=()=>{M.au?.pause();make();M.au.onloadedmetadata=()=>{song()[2]=M.au.duration;emit('music')}}}
setTimeout(scan,2500);

// ---------- Backup is not built yet. It must never look as if anything was saved.
BK.on=false;BK.got=0;
APPS.backup.make=b=>{b.innerHTML='<div style="height:100%;display:grid;place-content:center;gap:.6rem;text-align:center"><b style="font-size:1.35rem">PC backup is not ready yet</b><p class="dm" style="max-width:26rem">Selmora cannot copy files from this PC so far. Nothing has been backed up.</p></div>'};
WG.backup.mk=e=>{e.innerHTML=pill('save','x','PC backup');e.querySelector('[data-x]').textContent='Not ready'};
BL.backup.mk=e=>{e.innerHTML=ic('save');e.dataset.app='backup'};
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
APPS.term.make=(b,w)=>{named(w);shell(b,w)};
function shell(b,w,ask=''){
  b.classList.add('mono');b.style.overflow='hidden';b.innerHTML='<div style="height:100%"></div>';const box=b.firstChild;
  const t=new Terminal({fontFamily:'"Cascadia Mono",monospace',fontSize:15,lineHeight:1.15,cursorBlink:!still,cursorStyle:'bar',cursorWidth:2,allowTransparency:true,scrollback:5000,theme:inks()}),fit=new FitAddon.FitAddon();
  t.loadAddon(fit);t.open(box);
  t.attachCustomKeyEventHandler(e=>{
    if(e.ctrlKey&&e.code==='Space')return false;                                    // search, as everywhere
    if(e.ctrlKey&&e.shiftKey&&e.code==='KeyC'){if(e.type==='keydown'&&t.hasSelection())navigator.clipboard.writeText(t.getSelection()).catch(()=>{});e.preventDefault();return false}
    if(e.ctrlKey&&e.shiftKey&&e.code==='KeyV')return false;                         // the browser pastes
    return true});
  box.addEventListener('keydown',e=>{if(!(e.ctrlKey&&e.code==='Space'))e.stopPropagation()});  // keys typed here are not desktop shortcuts
  t.parser.registerOscHandler(777,d=>{const[k,c,...a]=d.split(';');if(live1&&k==='kit'&&Object.hasOwn(KIT,c))KIT[c](a.join(';'));return true});
  const ws=new WebSocket(`ws://${location.host}/api/term?id=${w.sid}${ask}`),enc=new TextEncoder();ws.binaryType='arraybuffer';
  let live1=false;const send=d=>ws.readyState===1&&ws.send(d),dims=()=>send(JSON.stringify([t.cols,t.rows]));
  ws.onopen=()=>{fit.fit();dims()};ws.onmessage=e=>{if(typeof e.data==='string')t.write('',()=>live1=true);else t.write(new Uint8Array(e.data))};
  ws.onclose=()=>{if(b.isConnected)closeW(w)};
  t.onData(d=>live1&&send(enc.encode(d)));t.onBinary(d=>live1&&send(Uint8Array.from(d,c=>c.charCodeAt(0))));t.onResize(dims);
  let h;const ro=new ResizeObserver(()=>{clearTimeout(h);h=setTimeout(()=>b.isConnected&&fit.fit(),90)});ro.observe(box);
  on('set',()=>setTimeout(()=>{if(b.isConnected)t.options.theme=inks()}));
  const end=setInterval(()=>{if(!b.isConnected){clearInterval(end);ro.disconnect();ws.close(1000);t.dispose()}},500);
  b.onclick=()=>t.focus();setTimeout(()=>{if(!B.classList.contains('locked')&&b.isConnected&&desks[cur].on===w)t.focus()},80)}

// The first terminal is slow to open because its font and code are still cold. Warm them up once, out of sight.
setTimeout(()=>requestIdleCallback(()=>document.fonts.load('15px "Cascadia Mono"').catch(()=>{}).then(()=>{
  const h=el('<div class="mono" style="position:fixed;left:-9999px;width:600px;height:300px"></div>');B.append(h);const t=new Terminal({fontFamily:'"Cascadia Mono",monospace',fontSize:15,lineHeight:1.15,allowTransparency:true,theme:inks()});
  t.open(h);t.write('kit',()=>setTimeout(()=>{t.dispose();h.remove()},200))}),{timeout:4000}),1500);

// ---------- Claude: the real Claude Code. Your login lives in a locked area that opens with your password.
APPS.claude.info='Ask, find, build';
APPS.claude.make=(b,w)=>{
  named(w);
  const go=()=>shell(b,w,'&app=claude'+(w.arg?'&ask='+encodeURIComponent(w.arg):''));
  const card=(title,text,fields,btn,ok,more='')=>{b.innerHTML=`<form style="min-height:100%;display:grid;place-content:center;justify-items:center;gap:.9rem;text-align:center"><div class="shape" style="width:4.2rem;height:4.2rem;background:var(--p);color:var(--op);display:grid;place-items:center;font-size:1.7rem">${ic('spark')}</div><b style="font-size:1.35rem">${title}</b><p class="dm" style="max-width:26rem">${text}</p>${fields.map(f=>`<input class="field" type="password" placeholder="${f}" aria-label="${f}" autocomplete="off" style="width:min(22rem,80%)">`).join('')}<p data-err role="alert" style="min-height:1.4em;color:var(--t)"></p><div class="row"><button class="btn">${btn}</button>${more}</div></form>`;
    const f=b.firstChild,i=[...f.querySelectorAll('input')],er=f.querySelector('[data-err]'),bt=f.querySelector('.btn');
    f.onsubmit=async e=>{e.preventDefault();if(bt.disabled)return;bt.disabled=true;er.textContent='';try{await ok(...i.map(x=>x.value))}catch(x){er.textContent=x.message;i.forEach(q=>q.value='');i[0]?.focus()}bt.disabled=false};
    setTimeout(()=>{if(!B.classList.contains('locked')&&desks[cur].on===w)i[0]?.focus()},80);return f};
  const make=()=>card('Make a password for Claude','It locks your Claude login on this stick, so nobody who finds the stick can use it. It cannot be recovered. If you forget it, you sign in to Claude again.',['New password','Same password again'],'Lock it',async(p,q)=>{if(p!==q)throw Error('The two passwords are different.');await API('vault',{op:'create',pw:p});go()});
  const unlock=()=>{card('Claude is locked','Type the password you made for this stick.',['Password'],'Unlock',async p=>{await API('vault',{op:'open',pw:p});go()},'<button type="button" class="btn q" data-k="forgot">Forgot it</button>').querySelector('[data-k=forgot]').onclick=()=>card('Start over?','This deletes the Claude login and Claude history on this stick for good. Your files stay. You can then make a new password and sign in again.',[],'Delete and start over',async()=>{await API('vault',{op:'reset'});make()},'<button type="button" class="btn q" data-k="keep">Go back</button>').querySelector('[data-k=keep]').onclick=unlock};
  API('vault').then(v=>({none:make,locked:unlock,open:go})[v.state](),e=>toast(e.message))};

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

// The browser's own shortcuts (new tab, close, reload, tools) have no place here.
addEventListener('keydown',e=>{if(/^F(1|3|5|7|11|12)$/.test(e.key)||e.ctrlKey&&/^Key[WTNRPOUJHDGF]$/.test(e.code)||e.ctrlKey&&e.shiftKey&&/^Key[ICJ]$/.test(e.code)||e.altKey&&/^Arrow(Left|Right)$/.test(e.key)&&!e.target.closest?.('.xterm'))e.preventDefault()},true);
addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()});

// Search fades in, and a box that is still hidden cannot take the keyboard: keep trying until it does.
new MutationObserver(()=>{const f=n=>{if(n&&B.classList.contains('launch')&&document.activeElement!==$('q')){$('q').focus();requestAnimationFrame(()=>f(n-1))}};f(40)}).observe(B,{attributeFilter:['class']});

// ---------- After a crash: the helper remembers which windows were open, and gives them back.
(async()=>{
  while(B.classList.contains('locked')||typeof S!=='object')await wait(100);
  let told='';const list=()=>JSON.stringify({cur,w:desks.flatMap((d,i)=>d.w.map(w=>({id:w.id,desk:i,fl:!!w.fl,full:!!w.full,r:w.r,sid:w.sid,on:d.on===w})))});
  const join=first=>{const ws=new WebSocket(`ws://${location.host}/api/alive`);let t;
    ws.onmessage=e=>{const o=JSON.parse(e.data);if(first&&o.w?.length){
        for(const x of o.w){if(!APPS[x.id])continue;given=x.sid||'';const w=openW(x.id,{desk:x.desk,fl:x.fl});given='';w.r=x.r;w.full=x.full}
        cur=o.cur||0;tile();for(const[i,d]of desks.entries()){const k=o.w.filter(x=>x.desk===i).findIndex(x=>x.on);if(d.w[k])d.on=d.w[k]}focus(desks[cur].on);toast('The desktop restarted. Your windows are back.')}
      first=false;t=setInterval(()=>{const n=list();if(n!==told){told=n;ws.send(n)}},1000)};
    ws.onclose=()=>{clearInterval(t);told='';setTimeout(()=>join(first),1000)}};
  join(true)})();
