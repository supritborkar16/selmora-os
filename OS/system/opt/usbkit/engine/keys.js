'use strict';
// Loaded after media.js. The desktop's side of the Windows shortcuts. What has to show above Brave and Spotify, such as Alt+Tab and
// the clipboard, is drawn by "overlay"; this tells it which windows are open here and how the desktop looks.
let winNr=0,toldKeys='',toldOn=null;
const PANEL_ICONS=['folder','gear','cpu','term','play','lock','power','x','win','eye','full','wifi','bt','vol','keys','sun','flag','next','prev'];
const keysNow=()=>JSON.stringify({wins:desks.flatMap((d,i)=>d.w.map(w=>({k:w.nr??='w'+ ++winNr,n:w.app.n,i:'app-'+w.id,c:(APPC[w.id]||[0,'#666'])[1],desk:i,term:w.id==='term'||w.id==='claude'}))),
  on:desks[cur].on?.nr??null,locked:B.classList.contains('locked'),
  ico:{...Object.fromEntries(PANEL_ICONS.map(k=>[k,IC[k]])),...Object.fromEntries(desks.flatMap(d=>d.w).map(w=>['app-'+w.id,IC[w.app.i]||IC.grid]))},
  look:{...Object.fromEntries(['s1','s2','s3','tx','dm','p','op'].map(k=>[k,hex(pal[k])])),r:S.radius,font:S.font,tile:S.tile,...PAD}});
const tellKeys=()=>{if(!drawn||!pal||wire.readyState!==1)return;const s=keysNow();if(s===toldKeys&&wire===toldOn)return;toldKeys=s;toldOn=wire;wire.send('@'+s)};
on('ws',()=>setTimeout(tellKeys));setInterval(tellKeys,400);
new MutationObserver(()=>tellKeys()).observe(B,{attributeFilter:['class']});

// Going to another window with the keys takes the keyboard away from a terminal, or it would still get what you type.
{let was=null;on('ws',()=>{const w=desks[cur].on,a=document.activeElement;if(w===was)return;was=w;if(a?.closest?.('.win .xterm')&&!w?.e.contains(a))a.blur()})}

// ---------- Windows + arrows, for the windows on the desktop itself
const half1=(w,right)=>{if(!w)return;const A=area(),g=S.gap;w.full=false;w.fl=true;w.snap=true;w.r={x:A.x+(right?(A.w+g)/2:0),y:A.y,w:(A.w-g)/2,h:A.h};tile();focus(w)};
const lower=w=>{if(!w)return;if(w.full)full(w);else if(w.snap&&S.tile!=='float'&&!w.app.float){w.fl=false;tile()}w.snap=false};
const moveTo=(w,n)=>{const D=desks[w.desk];D.w.splice(D.w.indexOf(w),1);if(D.on===w)D.on=null;w.desk=n;desks[n].d.append(w.e);desks[n].w.push(w);desks[n].on=w};

// Runs what was typed in the box of Windows + R. Web addresses never get here.
const runText=t=>{const q=t.toLowerCase(),k=Object.keys(APPS).find(k=>k!=='empty'&&(k===q||APPS[k].n.toLowerCase()===q))||{notepad:'files',explorer:'files',cmd:'term',powershell:'term',taskmgr:'taskman',control:'settings'}[q];
  k==='term'?openW('term'):k?desks[cur].on?.id===k||start(k):openW('term',{arg:t})};
{const old=APPS.term.make;APPS.term.make=(b,w)=>{if(!w.arg||given)return old(b,w);named(w);shell(b,w,'&run='+encodeURIComponent(w.arg))}}

// True when the word was one of these.
const moreKey=k=>{const w=desks[cur].on,[a,...r]=k.split(':'),v=r.join(':');
  const f={left:()=>half1(w,false),right:()=>half1(w,true),up:()=>w&&!w.full&&full(w),down:()=>lower(w),
    deskprev:()=>go(cur-1),desknext:()=>go(cur+1),
    desknew:()=>{const i=desks.findIndex((d,i)=>i!==cur&&!d.w.length);i<0?toast('All five desktops have windows.'):go(i)},
    // The windows move over, as in Windows, so nothing is lost.
    deskclose:()=>{const n=cur?cur-1:1;for(const x of[...desks[cur].w])moveTo(x,n);go(n)},
    win:()=>{for(const[i,d]of desks.entries()){const x=d.w.find(x=>x.nr===v);if(x){if(i!==cur)go(i);focus(x);x.e.querySelector('.xterm textarea')?.focus();return}}},
    // Goes in as if you had pasted it, so a text of several lines is not run line by line.
    paste:()=>{const t=w?.e.querySelector('.xterm textarea'),d=new DataTransfer();if(!t)return;t.focus();d.setData('text/plain',v);t.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))},
    start:()=>{if(APPS[v]&&desks[cur].on?.id!==v)start(v)},run:()=>runText(v)}[a];
  if(!f)return false;for(const c of['launch','strip','over','side'])if(B.classList.contains(c))toggle(c,false);f();return true};

// F2 renames in Files.
addEventListener('keydown',e=>{const w=desks[cur].on;if(e.key!=='F2'||w?.id!=='files'||B.classList.contains('locked')||e.target.matches?.('input,textarea'))return;e.preventDefault();e.stopImmediatePropagation();w.e.querySelector('[data-k="rename"]')?.click()},true);

// ---------- Task Manager
APPC.taskman=[210,'#4b7f9e'];
APPS.taskman={n:'Task Manager',i:'cpu',info:'What is running, and ending it',float:true,make(b){let busy=false,sure='',last=[];
  b.innerHTML='<div class="row sb" style="margin-bottom:.8rem"><b data-sum></b></div><div data-list></div>';const sum=b.querySelector('[data-sum]'),list=b.querySelector('[data-list]');
  const show=()=>{sum.textContent=`Processor ${Math.round(D.cpu)}%, memory ${Math.round(D.mem)}%`;
    list.innerHTML=last.map(x=>`<div class="opt"><div class="ell" style="flex:1">${esc(x.n)}<small>${x.own?'':'The desktop and the system'}</small></div><span class="dm" style="width:4.5rem;text-align:right">${x.cpu}%</span><span class="dm" style="width:5.5rem;text-align:right">${size(x.mem)}</span><span style="width:7.5rem;text-align:right">${x.own?`<button class="btn ${sure===x.n?'':'q'}" data-n="${esc(x.n)}">${sure===x.n?'Really end?':'End'}</button>`:''}</span></div>`).join('')};
  const look=()=>{if(busy)return;busy=true;API('tasks').then(r=>{last=r.list;show()},x=>sum.textContent=x.message).finally(()=>busy=false)};
  let t=0;every(b,()=>{if(t++%2===0)look()});look();
  // What is not saved in the program is lost, so it asks once more, in the same place.
  list.onclick=e=>{const n=e.target.closest('[data-n]')?.dataset.n;if(!n)return;if(sure!==n){sure=n;show();setTimeout(()=>{if(sure===n){sure='';if(b.isConnected)show()}},4000);return}
    sure='';show();API('tasks',{end:n}).then(()=>toast(n+' has ended.'),x=>toast(x.message)).finally(look)}}};

// ---------- The list in Settings, Shortcuts
WINKEYS.push(['V','What you copied'],['Full stop','Emoji'],['A','Quick settings'],['N','Notifications and calendar'],['R','Run something'],['X','Quick menu'],['P','Second screen'],['M','Put all programs away'],['Arrows','Half, full or normal size'],['Ctrl + Left or Right','Desktop before or after'],['Ctrl + D','An empty desktop'],['Ctrl + F4','Close this desktop, its windows move'],['Plus or minus','Magnify']);
addEventListener('load',()=>{const old=PG.keys.draw;PG.keys.draw=h=>{old(h);h.append(el(`<div><h3>More keys, from anywhere</h3>${[['Alt + Tab','Switch windows'],['Ctrl + Shift + Esc','Task Manager'],['Ctrl + Alt + Delete','Lock, Task Manager, shut down'],['Alt + F4','Close the window'],['F2','Rename, in Files']].map(([k,n])=>`<div class="opt"><div>${n}</div><span class="key">${k}</span></div>`).join('')}</div>`))}});
