'use strict';
// Loaded after real.js. Real weather in every weather widget, for the city chosen in Settings. The helper asks for it, see weather.py.
{const WX={place:null,now:null,ready:false},cl='M7 14.500a4.500 4.500 0 0 1 0-9 6 6 0 0 1 11.300 1.500A3.800 3.800 0 0 1 18 14.500z';
Object.assign(IC,{wxpart:'M8 3v1.500M2.500 8.500H4M4 4.500l1 1M12 4.500l-1 1M5.300 10.500a3 3 0 1 1 4.900-3M9 19.500a3.500 3.500 0 0 1 0-7 4.800 4.800 0 0 1 9 1.200 3 3 0 0 1-.2 5.800z',wxfog:cl+'M4 18h16M7 21h10',wxrain:cl+'M8 17.500l-1 3.500M12.500 17.500l-1 3.500M17 17.500l-1 3.500',wxsnow:cl+'M7.500 18.500h.01M12 18.500h.01M16.500 18.500h.01M9.700 21.500h.01M14.300 21.500h.01',wxstorm:cl+'M13 12l-3 4.500h4L11 21.500'});
// The numbers are the world weather organisation's own.
const kind=(c,day)=>c===0?[day?'sun':'moon',day?'Sunny':'Clear']:c===1?[day?'sun':'moon','Mostly clear']:c===2?[day?'wxpart':'cloud','Partly cloudy']:c===3?['cloud','Cloudy']:c<=48?['wxfog','Fog']:c<=57?['wxrain','Drizzle']:c<=67?['wxrain',c===61||c===66?'Light rain':c===65||c===67?'Heavy rain':'Rain']:c<=77?['wxsnow','Snow']:c<=82?['wxrain','Showers']:c<=86?['wxsnow','Snow showers']:['wxstorm','Thunderstorm'];
const deg=c=>Math.round(store.get('fahrenheit')?c*9/5+32:c)+'°';
// What a widget says now. Weather older than six hours is not shown as if it were true.
const say=()=>{const w=WX.now,p=WX.place;if(!WX.ready)return{i:'cloud',t:'--',s:'Weather',n:'',h:''};if(!p)return{i:'cloud',t:'--',s:'Choose your city',n:'Set city',h:'Choose your city in Settings'};
 if(!w||Date.now()/1000-w.t>21600)return{i:'cloud',t:'--',s:'No news yet',n:p.n,h:`No weather for ${p.n} yet. Is there internet?`};
 const[i,s]=kind(w.code,w.day);return{i,t:deg(w.temp),s,n:p.n,h:`${p.n}: ${s}, ${deg(w.temp)}. Today ${deg(w.min)} to ${deg(w.max)}. From ${new Date(w.t*1000).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}, Open-Meteo.com`}};
const got=r=>r.then(s=>{Object.assign(WX,{place:s.place,now:s.now,ready:true});emit('weather')});
let busy=false;const ask=()=>{if(busy)return;busy=true;got(API('weather')).catch(()=>{}).finally(()=>busy=false)};
const live=(e,f)=>{e.dataset.wx='';e.style.cursor='pointer';const g=()=>{const x=say();e.title=x.h;f(x)};g();on('weather',g);on('set',g);if(!WX.ready)ask();
 e.addEventListener('click',()=>{if(!B.classList.contains('edit')&&!B.classList.contains('locked'))openSet('weather')})};
const put=(n,t)=>{if(n)n.textContent=t};
const mk=WG.weather.mk;WG.weather.mk=(e,o)=>{mk(e,o);const q=s=>e.querySelector(s);
 if(o.v==='row')live(e,x=>{q('.shape').innerHTML=ic(x.i);put(q('[data-x]'),x.t);put(q('.dm'),x.n?x.s+(WX.place?', '+x.n:''):x.s)});
 else if(q('.wcard'))live(e,x=>{const p=e.querySelectorAll('.wtxt>*');put(p[0],x.t);put(p[1],x.s);put(p[2],WX.place?x.n:'');p[2].classList.add('ell');q('.badge').innerHTML=ic(x.i)});
 else{const[a,b]=e.querySelectorAll('.shape'),[n,t]=a.children;n.className='ell';n.style.maxWidth='60cqw';live(e,x=>{put(n,x.n);put(t,x.t);b.innerHTML=ic(x.i)})}};
BL.weather.mk=e=>{e.innerHTML='<span class="row" style="gap:0"></span><span></span>';live(e,x=>{e.firstChild.innerHTML=ic(x.i);put(e.lastChild,x.t)})};
// Asked every minute while a weather widget is on the screen; the helper only goes out once in half an hour.
setInterval(()=>{if(!document.hidden&&document.querySelector('[data-wx]'))ask()},60000);
on('net',()=>{if(NET.net==='full'&&WX.place&&!WX.now&&document.querySelector('[data-wx]'))ask()});

// ---------- Settings, Weather
const draw=h=>{h.classList.add('sys');h.innerHTML=`<div class="opt" data-l="City"><div>City<small></small></div><button class="btn q" data-off style="justify-self:end">Remove</button></div><form><input class="field" maxlength="80" placeholder="Name of your city" aria-label="Name of your city" autocomplete="off" spellcheck="false"><button class="btn">Find</button></form><p role="status"></p><div data-list></div>
 <div class="opt" data-l="Fahrenheit"><div>Fahrenheit</div><button class="sw" role="switch" aria-label="Fahrenheit"></button></div><p class="dm">Weather comes from Open-Meteo.com. Only the place you choose is sent to it.</p>`;
 const q=s=>h.querySelector(s),st=q('[role=status]'),box=q('[data-list]'),sw=q('.sw');let L=[],turn=0;
 const f=()=>{const x=say();put(q('small'),WX.place?`${WX.place.n}${WX.place.in?', '+WX.place.in:''}. ${WX.now?`${x.t} ${x.s}`:'No weather yet'}`:'None chosen, so no weather is asked for');q('[data-off]').style.display=WX.place?'':'none';const y=!!store.get('fahrenheit');sw.classList.toggle('on',y);sw.setAttribute('aria-checked',y)};
 f();on('weather',f);ask();sw.onclick=()=>{store.set('fahrenheit',!store.get('fahrenheit'));emit('weather')};
 const go=async(o,t)=>{const me=++turn;st.textContent=t;box.innerHTML='';try{const r=await API('weather',o);if(me!==turn)return;st.textContent='';return r}catch(x){if(me===turn)st.textContent=x.message}};
 q('form').onsubmit=async e=>{e.preventDefault();const r=await go({find:e.target[0].value},'Looking...');if(!r)return;L=r.list;if(!L.length){st.textContent='No place with that name. Try a bigger city nearby.';return}
  box.innerHTML=L.map((p,i)=>`<button class="li" data-i="${i}">${ic('cloud')}<span class="ell">${esc(p.n)}</span><span class="dm">${esc(p.in)}</span></button>`).join('')};
 box.onclick=async e=>{const b=e.target.closest('[data-i]');if(!b)return;const r=await go({place:L[b.dataset.i]},'One moment...');if(r){got(Promise.resolve(r));q('form')[0].value=''}};
 q('[data-off]').onclick=async()=>{const r=await go({place:null},'');if(r)got(Promise.resolve(r))}};
// real.js puts its own pages first when everything is loaded. This one goes among them.
addEventListener('load',()=>{const all={...PG};for(const k in all)delete PG[k];for(const k in all){if(k==='about')PG.weather={n:'Weather',i:'cloud',sys:1,rows:['City','Fahrenheit'].map(l=>({l,t:'sys'})),draw};PG[k]=all[k]}})}
