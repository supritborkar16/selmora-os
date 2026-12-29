'use strict';
// Loaded after real.js. What plays in Spotify, YouTube Music or any page in Brave shows up in every music widget, and their buttons work it.
// The helper says what is playing, see media.py; real.js keeps the last word in "outside". While another program is player, M.i is 'out' and
// its song is M.list.out, so everything that asks for song() gets it. The songs of your Music folder stay in M.list as before.
let player=null,mineAt=0;                 // player: the player of the last news. mineAt: which of your own songs to go back to
const isOut=()=>M.i==='out';
{const mine=play;
 // The buttons of a widget ask for M.i, M.i+1 and M.i-1, which are 'out', 'out1' and 'out-1' here. A number is a song of your own.
 play=(i=M.i,on=true)=>{
  if(typeof i==='string'){if(!player)return;const k=i.slice(3),op=k==='1'?'next':k==='-1'?'prev':on?'play':'pause';if(!k){player.at=Date.now();player.pos=M.pos;player.on=M.on=on;emit('music')}
   return API('media',{id:player.id,op}).catch(x=>{toast(x.message);if(!k&&isOut()){player.on=M.on=!on;emit('music')}})}
  if(M.list[0]===NONE)return scan().then(ok=>ok?play(0):toast('Nothing is playing. Start something in Spotify or Brave, or put songs in your Music folder.'));
  if(on&&player?.on)API('media',{op:'hush'}).catch(()=>{});
  mineAt=(i+M.list.length)%M.list.length;return mine(i,on)}}
NONE[0]='Nothing is playing';NONE[1]='Try Spotify or Brave';
const hearNews=()=>{const o=outside,began=o?.on&&!(player?.on&&player.id===o.id),first=o&&!player&&!M.on;
 if(o)o.at=Date.now();player=o;
 if(!o){if(isOut()){M.i=Math.min(mineAt,M.list.length-1);M.on=false;M.pos=M.au?.currentTime||0;emit('music')}return}
 if(!began&&!first&&!isOut())return;      // your own song goes on
 if(!isOut()&&M.au&&!M.au.paused)M.au.pause();
 M.list.out=[o.n,o.a,o.len,'w24','out'];M.i='out';M.on=o.on;M.pos=o.pos;emit('music')};
on('outside',hearNews);if(outside)hearNews();
// Looking through the Music folder makes a new list. The other program's song moves along.
{const old=scan;scan=async()=>{const out=isOut()&&M.list.out,i=M.i,s=[M.on,M.pos],ok=await old();if(ok&&out&&player){M.list.out=out;M.i=i;[M.on,M.pos]=s;emit('music')}return ok}}
setInterval(()=>{if(isOut()&&player?.on)M.pos=Math.min(player.len||1e9,player.pos+(Date.now()-player.at)/1000)},500);
// The real cover goes above the picture that stands in for one, so a cover that does not load leaves no hole.
{const old=music;music=e=>{old(e);const f=()=>{if(isOut()&&player?.art)for(const a of e.querySelectorAll('[data-a]'))a.style.backgroundImage=`url("${player.art}"),${a.style.backgroundImage}`};on('music',f);f()}}
// The play, next and previous keys of the keyboard, also on the lock screen.
const MKEY={play:()=>play(M.i,!M.on),next:()=>play(M.i+1),prev:()=>play(M.i-1)};

// ---------- The moving bars follow the sound that really comes out of the speaker.
const ear={ws:null,at:0,next:0,bins:new Uint8Array(256),mag:new Float32Array(256),win:Float32Array.from({length:512},(_,i)=>.42-.5*Math.cos(2*Math.PI*i/512)+.08*Math.cos(4*Math.PI*i/512))};
// Same sums as the browser's own analyser, so both kinds of songs move the bars alike.
function listen(pcm){const N=512,re=new Float32Array(N),im=new Float32Array(N),s=pcm.length-N;if(s<0)return;
 for(let i=0;i<N;i++){let r=0;for(let b=i,k=0;k<9;k++,b>>=1)r=r<<1|b&1;re[r]=pcm[s+i]/32768*ear.win[i]}
 for(let L=2;L<=N;L*=2)for(let k=0;k<L/2;k++){const c=Math.cos(-2*Math.PI*k/L),d=Math.sin(-2*Math.PI*k/L);for(let a=k;a<N;a+=L){const b=a+L/2,x=re[b]*c-im[b]*d,y=re[b]*d+im[b]*c;re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y}}
 for(let i=0;i<256;i++){ear.mag[i]=ear.mag[i]*.7+Math.hypot(re[i],im[i])/N*.3;ear.bins[i]=Math.max(0,Math.min(255,(20*Math.log10(ear.mag[i]||1e-9)+100)/70*255))}}
{const old=spec;spec=(n,t)=>{if(!isOut())return old(n,t);ear.at=Date.now();return Array.from({length:n},(_,i)=>M.on&&ear.ws?Math.max(.03,ear.bins[Math.floor(1+(i/n)**1.7*150)]/255):.03)}}
const quietEar=()=>{ear.ws?.close();ear.ws=null;ear.mag.fill(0);ear.bins.fill(0)};
setInterval(()=>{const want=isOut()&&M.on&&!document.hidden&&Date.now()-ear.at<2000;if(!want){if(ear.ws)quietEar();return}if(ear.ws||Date.now()<ear.next)return;
 const s=ear.ws=new WebSocket(`ws://${location.host}/api/hear`);s.binaryType='arraybuffer';s.onmessage=e=>listen(new Int16Array(e.data));s.onclose=()=>{if(ear.ws===s){quietEar();ear.next=Date.now()+5000}}},500);
