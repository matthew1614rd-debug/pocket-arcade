/* Brakes Out! An original downhill truck crash game for Pocket Arcade. */
(function(){
'use strict';
const cv=document.getElementById('game');
const ctx=cv.getContext('2d');
const TAU=Math.PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const R=(a,b)=>a+Math.random()*(b-a);

/* ---------- Style Bible palette ---------- */
const PAL={green:'#0B6E4F',white:'#FFFFFF',amber:'#F5A623',asphalt:'#2B2F33',pine:'#0E8A63',sky:'#8FD3F4',mint:'#3DDC97',red:'#E74C3C',
  ink:'#15181b',greenD:'#08573f',amberD:'#c7851a',skyL:'#d6f0fb',pineD:'#0a6a4c',asphaltL:'#474c52',asphaltD:'#1f2225'};
const FONT='"Lilita One","Fredoka One",Impact,sans-serif', SMALL='800 {s}px Nunito,system-ui,sans-serif';

/* ---------- numbers ---------- */
function money(v){v=Math.floor(v||0);const a=Math.abs(v);
  for(const[u,s]of[[1e12,'T'],[1e9,'B'],[1e6,'M']])if(a>=u){const d=v/u;return '$'+(d>=100?d.toFixed(0):d>=10?d.toFixed(1):d.toFixed(2)).replace(/\.?0+$/,'')+s}
  return '$'+v.toLocaleString('en-US')}
const num=v=>Math.floor(v).toLocaleString('en-US');

/* ---------- game data ---------- */
const G=12, L_END=8000, TL=L_END+400;
const ZONES=[
 {n:'Summit Depot',a:0,m:1.0,gr:PAL.pine,deep:'#5d4634',snow:1},
 {n:'Pine Switchbacks',a:600,m:1.2,gr:PAL.pine,deep:'#5d4634',snow:1,rail:1},
 {n:'Quarry Cut',a:1500,m:1.4,gr:'#9b9288',deep:'#6e655c'},
 {n:'Sawmill Valley',a:2600,m:1.6,gr:PAL.pine,deep:'#5d4634'},
 {n:'Dam Drop',a:3700,m:1.9,gr:PAL.pine,deep:'#5d4634'},
 {n:'Tunnel Town',a:4800,m:2.2,gr:'#848e93',deep:'#5b6064'},
 {n:'Canyon Run',a:5900,m:2.6,gr:'#c98a4b',deep:'#97592f',rail:1},
 {n:'Harbor Finish',a:7000,m:3.0,gr:'#8d959c',deep:'#5e656b'}];
function zoneAt(x){for(let i=ZONES.length-1;i>=0;i--)if(x>=ZONES[i].a)return i;return 0}
const TRUCKS=[
 {id:'rustbucket',name:'Rustbucket',desc:'An old rusty pickup. It still rolls.',price:0,cash:1,wc:1,mass:1.6,str:1,top:30,len:5.4,h:1.55,r:.46,axles:[-1.75,1.65],stats:[4,2,1]},
 {id:'dunehopper',name:'Dune Hopper',desc:'Lifted pickup. Big tires, big air.',price:2500,cash:1.2,wc:1,mass:1.7,str:1.2,top:32,len:5.5,h:1.55,r:.68,axles:[-1.75,1.7],soft:1,air:1.3,stats:[5,2,1]},
 {id:'mule',name:'Mule',desc:'Box delivery van full of parcels.',price:12000,cash:1.5,wc:2,mass:3,str:1.7,top:32,len:6.6,h:2.8,r:.5,axles:[-2.3,2.15],cargo:{k:'box',n:8,v:1},stats:[4,3,2]},
 {id:'gravelgus',name:'Gravel Gus',desc:'Small dump truck. Gravel goes everywhere.',price:45000,cash:1.8,wc:3,mass:6,str:2.3,top:32,len:7.4,h:2.9,r:.6,axles:[-2.7,-1.4,2.45],cargo:{k:'rock',n:14,v:1},stats:[4,4,3]},
 {id:'ladderblaze',name:'Ladder Blaze',desc:'Fire ladder truck. Lights on, brakes out.',price:150000,cash:2.7,wc:4,mass:9,str:3.4,top:34,len:10,h:3,r:.62,axles:[-3.8,-2.55,3.35],cargo:{k:'hose',n:6,v:2},stats:[5,5,4]},
 {id:'roadrunner',name:'Roadrunner',desc:'Day cab semi with a box trailer.',price:600000,cash:5,wc:6,mass:15,str:5.6,top:36,len:16,h:3.9,r:.58,axles:[-6.8,-5.6,1.4,2.6,6.5],cargo:{k:'crate',n:12,v:2},need:4,stats:[6,6,6]},
 {id:'nightowl',name:'Night Owl',desc:'Sleeper semi hauling a shipping container.',price:2000000,cash:6.5,wc:7,mass:20,str:7.6,top:37,len:17.6,h:4.1,r:.6,axles:[-7.4,-6.2,1.2,2.4,7.2],cargo:{k:'container',n:3,v:10},need:6,stats:[6,7,7]}];
const UPS=[
 {id:'chassis',n:'Chassis',d:'+8% toughness',base:300},
 {id:'motor',n:'Motor',d:'+5% speed',base:300},
 {id:'boost',n:'Boost Tank',d:'+10% nitro',base:350},
 {id:'ram',n:'Ram Plate',d:'+10% smash force',base:260},
 {id:'fins',n:'Air Fins',d:'+8% air control',base:240},
 {id:'cash',n:'Cash Meter',d:'+0.1x run cash',base:450}];
function upPrice(T,i,lvl){return Math.round(UPS[i].base*Math.max(1,T.price/2000)*Math.pow(1.45,lvl))}
const tById=id=>TRUCKS.find(t=>t.id===id)||TRUCKS[0];

/* ---------- save ---------- */
const SKEY='brakes-out-v1';
function defSave(){return{cash:0,owned:{rustbucket:1},sel:'rustbucket',up:{},best:{dist:0,pay:0},reach:0,tut:0,set:{snd:1,shake:1,mph:1},runs:0,earned:0}}
function load(){try{const s=JSON.parse(localStorage.getItem(SKEY));if(s&&typeof s==='object'){const d=defSave();return Object.assign(d,s,{set:Object.assign(d.set,s.set||{}),best:Object.assign(d.best,s.best||{}),owned:Object.assign({rustbucket:1},s.owned||{})})}}catch(e){}return defSave()}
let S=load();
function save(){try{localStorage.setItem(SKEY,JSON.stringify(S))}catch(e){}}
function lv(id){const a=S.up[id];if(Array.isArray(a)&&a.length===6)return a;return(S.up[id]=[0,0,0,0,0,0])}

/* ---------- the mountain ---------- */
const HT=new Float32Array(TL+2), SAND=new Uint8Array(TL+2), RAMPS=[], SCEN=[];
let GAP=null, SEA_X=7990, SEA_Y=0, PIER_A=7880;
function buildMountain(){
  const r=mulberry(1987), s=new Float32Array(TL+2);
  for(let x=0;x<=TL;x++){let k;
    if(x<18)k=0;else if(x<45)k=-0.11;
    else if(x<600)k=-0.10-0.035*Math.sin(x/37);
    else if(x<1500){const p=(x-600)%150;k=p<30?-0.3:p<72?-0.04:-0.15}
    else if(x<2600)k=-0.2+0.05*Math.sin(x/23);
    else if(x<3700)k=-0.12+0.15*Math.sin(x/33);
    else if(x<4150)k=-0.012;
    else if(x<4215)k=-1.05;
    else if(x<4800)k=-0.17;
    else if(x<5900)k=-0.09+0.03*Math.sin(x/41);
    else if(x<7000)k=-0.18+0.04*Math.sin(x/29);
    else if(x<PIER_A)k=-0.06;
    else k=0;
    s[x]=k+(x>45&&x<PIER_A?(r()-.5)*.05:0)}
  // smooth the slope so kinks become curves
  const sm=new Float32Array(TL+2);for(let x=0;x<=TL;x++){let a=0,n=0;for(let k=-7;k<=7;k++){const i=x+k;if(i>=0&&i<=TL){a+=s[i];n++}}sm[x]=a/n}
  for(let x=4150;x<=4230;x++)sm[x]=s[x]<-1?lerp(sm[x],s[x],.85):sm[x];
  HT[0]=1500;for(let x=0;x<=TL;x++)HT[x+1]=HT[x]+sm[x];
  // pit after the quarry mega ramp
  for(let x=2300;x<2350;x++)HT[x]-=6*Math.sin((x-2300)/50*Math.PI);
  const ramp=(x0,len,h,mega,noLand)=>{for(let t=0;t<=len;t++)HT[x0+t]+=h*Math.pow(t/len,1.6);RAMPS.push({a:x0,b:x0+len,h,mega:!!mega});
    if(mega&&!noLand){const a=x0+len+6,D=9,Lg=70;for(let x=a;x<=TL+1;x++){const f=Math.min(1,(x-a)/Lg);HT[x]-=D*f*f*(3-2*f)}}};
  [[180,12,2.2],[380,14,2.6],[520,28,6,1],[700,12,2.4],[1000,14,2.8],[1330,26,5.5,1],[1700,12,2.6],[1960,14,3],[2270,30,6.5,1],
   [2820,12,2.6],[3120,14,3],[3480,28,6,1],[3880,10,2],[4020,12,2.4],[4520,28,6,1],[4960,12,2.4],[5160,14,2.8],[5760,26,6,1],
   [6080,12,2.6],[6240,14,3],[7200,12,2.4],[7450,14,2.8],[7700,26,5.5,1]].forEach(a=>ramp(...a));
  // the broken bridge over the canyon
  ramp(6378,32,5,1,1);const lip=6410,lipY=HT[lip],land=6478,d=(lipY-20)-HT[land];
  for(let x=land;x<=TL+1;x++)HT[x]+=d;for(let x=lip+1;x<land;x++)HT[x]=lipY-130;GAP={a:lip+1,b:land,y:lipY};
  // the pier ramp and the sea
  ramp(7952,34,5,1,1);SEA_X=7987;SEA_Y=HT[7940]-5;for(let x=SEA_X;x<=TL+1;x++)HT[x]=SEA_Y-14;
  for(const[a,b]of[[1090,1135],[3290,3335],[5040,5085],[6640,6685]])for(let x=a;x<b;x++)SAND[x]=1;
  // scenery
  const add=(x,k,o)=>SCEN.push(Object.assign({x,k},o||{}));
  for(let x=10;x<SEA_X;x+=6+r()*14){const z=zoneAt(x);if(GAP&&x>GAP.a-30&&x<GAP.b+10)continue;
    if(z<=1)add(x,'pine',{s:.8+r()*.7,snow:1});else if(z===2)add(x,r()<.5?'rock':'pine',{s:.7+r()*.8});
    else if(z===3)add(x,r()<.8?'pine':'logs',{s:.8+r()*.7});else if(z===4){if(x<4150)add(x,'water',{w:16});else add(x,'pine',{s:.8+r()*.6})}
    else if(z===5){if(x<5300||x>5600)add(x,r()<.5?'house':'shop',{s:.9+r()*.4,c:r()})}else if(z===6)add(x,r()<.6?'rock':'mesa',{s:.7+r()*.9});
    else add(x,r()<.55?'stack':'crane',{s:.8+r()*.5,c:r()})}
  ZONES.forEach((z,i)=>add(z.a+(i?6:30),'zsign',{z:i}));
  RAMPS.forEach(p=>add(p.a-24,'warn',{t:p.mega?'MEGA JUMP':'JUMP'}));
  add(250,'joke',{t:'BRAKES ARE OPTIONAL'});add(1180,'joke',{t:'TRUCK STOP: WE MEAN IT'});add(3330,'joke',{t:'DUSTY WAS HERE'});
  add(6330,'joke',{t:'BRIDGE OUT. GOOD LUCK'});add(4100,'joke',{t:'SLOW'});add(1850,'wreck');add(2950,'wheel');add(5650,'trap');
  add(5300,'tunnel',{b:5600});add(SEA_X-60,'joke',{t:'LAST STOP: THE SEA'});
  SCEN.sort((a,b)=>a.x-b.x);
}
buildMountain();
function hAt(x){if(x<=0)return HT[0];if(x>=TL)return HT[TL];const i=x|0,f=x-i;return HT[i]+(HT[i+1]-HT[i])*f}
function slopeAt(x){return(hAt(x+.6)-hAt(x-.6))/1.2}
const inGap=x=>GAP&&x>GAP.a-.5&&x<GAP.b;

/* ---------- props on the road ---------- */
const PROP={cone:{w:.55,h:.75,pay:5,m:.04,c:PAL.amber},mailbox:{w:.6,h:1.3,pay:15,m:.08,c:PAL.sky},fence:{w:3,h:1.1,pay:25,m:.25,c:'#b07a45'},
 box:{w:1,h:1,pay:30,m:.15,c:'#c99a5c'},sign:{w:.8,h:2.1,pay:20,m:.08,c:PAL.white},rock:{w:1.4,h:1.1,pay:30,m:.9,c:'#8c857c'},
 logs:{w:3,h:1.5,pay:60,m:1.4,c:'#a0663a'},barrel:{w:.9,h:1.2,pay:50,m:.3,c:PAL.red,boom:1},hydrant:{w:.5,h:.8,pay:15,m:.1,c:PAL.red},
 container:{w:6,h:2.6,pay:250,m:5,c:PAL.green}};
const ZPROPS=[['cone','cone','mailbox','box','sign'],['fence','cone','box'],['rock','box','barrel'],['logs','fence','box'],['barrel','cone','fence'],
 ['mailbox','hydrant','cone','barrel','box'],['barrel','rock','fence'],['container','box','barrel','cone']];
function makeProps(){const r=mulberry(4242),a=[];let x=70;
  while(x<SEA_X-20){const z=zoneAt(x);x+=22+r()*40;if(RAMPS.some(p=>x>p.a-8&&x<p.b+14)||inGap(x)||(GAP&&x>GAP.a-40&&x<GAP.b+20))continue;
    const k=ZPROPS[z][Math.floor(r()*ZPROPS[z].length)];
    if(k==='cone'){const n=3+Math.floor(r()*3);for(let i=0;i<n;i++)a.push({x:x+i*1.3,k,hit:0})}else a.push({x,k,hit:0})}
  return a}

/* ---------- audio ---------- */
const AU={c:null,m:null,nb:null,eng:null};
function auInit(){try{if(!AU.c){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;AU.c=new A();AU.m=AU.c.createGain();AU.m.connect(AU.c.destination);
  const n=AU.c.sampleRate,b=AU.c.createBuffer(1,n,n),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;AU.nb=b}
  AU.m.gain.value=S.set.snd?.5:0;if(AU.c.state==='suspended')AU.c.resume()}catch(e){}}
function tone(f,dur,type,vol,slide,delay){const c=AU.c;if(!c||!S.set.snd)return;try{const t=c.currentTime+(delay||0),o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,slide),t+dur);g.gain.setValueAtTime(vol||.2,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(AU.m);o.start(t);o.stop(t+dur+.02)}catch(e){}}
function noise(dur,vol,ft,fq,delay){const c=AU.c;if(!c||!S.set.snd||!AU.nb)return;try{const t=c.currentTime+(delay||0),s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=AU.nb;f.type=ft||'lowpass';f.frequency.value=fq||1000;
  g.gain.setValueAtTime(vol||.3,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(AU.m);s.start(t,Math.random()*.5);s.stop(t+dur+.02)}catch(e){}}
const SFX={
 cash(){tone(1568,.09,'triangle',.16);tone(2093,.16,'triangle',.14,0,.07);noise(.05,.12,'highpass',4000)},
 hiss(){noise(.8,.28,'highpass',2600)},
 crash(k){k=clamp(k||1,.3,2);noise(.5*k,.45*k,'lowpass',900);tone(80,.35*k,'sine',.45*k,35)},
 smash(){noise(.12,.22,'bandpass',1700)},
 boom(){noise(1,.6,'lowpass',450);tone(55,.7,'sine',.55,30)},
 horn(){tone(311,.42,'square',.09);tone(392,.42,'square',.08)},
 thud(){tone(95,.16,'sine',.3,50)},
 squeak(){tone(950,.09,'sine',.1,600)},
 beep(go){tone(go?990:660,go?.3:.12,'square',.09)},
 tick(i){tone(900+i*40,.03,'square',.04)},
 tier(n){for(let i=0;i<3;i++)tone(520*Math.pow(1.26,i+n),.09,'triangle',.12,0,i*.06)},
 buy(){tone(660,.08,'triangle',.14);tone(990,.14,'triangle',.14,0,.08)},
 no(){tone(150,.14,'square',.07)},
 splash(){noise(1.2,.5,'lowpass',1500)}};
function engineOn(){const c=AU.c;if(!c||AU.eng)return;try{const o=c.createOscillator(),o2=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain();o.type='sawtooth';o2.type='square';o2.detune.value=-1200;
  f.type='lowpass';f.frequency.value=380;g.gain.value=0;o.connect(f);o2.connect(f);f.connect(g);g.connect(AU.m);o.start();o2.start();AU.eng={o,o2,f,g}}catch(e){}}
function engineSet(sp,on){const e=AU.eng;if(!e)return;const t=AU.c.currentTime;e.o.frequency.setTargetAtTime(38+sp*2.4,t,.08);e.o2.frequency.setTargetAtTime(38+sp*2.4,t,.08);e.g.gain.setTargetAtTime(on&&S.set.snd?.06:0,t,.1)}
function engineOff(){const e=AU.eng;if(!e)return;AU.eng=null;try{e.g.gain.setTargetAtTime(0,AU.c.currentTime,.05);e.o.stop(AU.c.currentTime+.3);e.o2.stop(AU.c.currentTime+.3)}catch(_){}}

/* ---------- screen and layout ---------- */
let W=800,H=600,DPR=1,Q=1,U=1;
const isTouch=(typeof navigator!=='undefined'&&(navigator.maxTouchPoints>0))||('ontouchstart' in window);
let touchUI=isTouch;
function resize(){W=Math.max(320,window.innerWidth||800);H=Math.max(280,window.innerHeight||600);DPR=Math.min(window.devicePixelRatio||1,2)*Q;
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);if(cv.style){cv.style.width=W+'px';cv.style.height=H+'px'}U=clamp(Math.min(W,H)/380,.82,1.5)}
window.addEventListener('resize',resize);resize();

/* ---------- state ---------- */
let screen='depot', paused=false, run=null, res=null, gsel=S.sel, conf=0, toast=null;
const cam={x:10,y:HT[10],z:20,sh:0};
let rt=0; // real time
function pickT(){return tById(S.sel)}

/* ---------- the truck ---------- */
function makeTruck(T,x){const l=lv(T.id),hl=T.len/2,r=T.r;
  const yb0=r*.45,yt0=yb0+T.h,comY=yb0+T.h*.36,yb=yb0-comY,yt=yt0-comY;
  const nw=T.axles.length,m=T.mass,mot=1+.05*l[1];
  const k=m*G/(nw*.1),c=2*Math.sqrt(k*m/nw)*(T.soft?.22:.34);
  const top=T.top*mot,pts=[[-hl,yb,0],[hl,yb,0],[-hl,yt,1],[hl,yt,1],[0,yt,1],[-hl,(yb+yt)/2,0],[hl,(yb+yt)/2,0]];
  if(T.len>8)pts.push([-hl/2,yt,1],[hl/2,yt,1],[-hl/2,yb,0],[hl/2,yb,0]);
  const t={T,x,y:hAt(x)-yb+r+.05,a:Math.atan(slopeAt(x)),vx:0,vy:0,w:0,m,I:m*(T.len*T.len+T.h*T.h)/12,hl,yb,yt,r,rc:r+.05,
    wheels:T.axles.map(ax=>({lx:ax,ly:-comY,spin:0,c:0,was:1})),pts,k,c,
    str:T.str*(1+.08*l[0]),top,acc:3.6*mot,cd:G*.15/Math.pow(top*.85,2),
    tank:2.6*(1+.1*l[2]),ram:Math.min(.9,.1*l[3]),fins:(1+.08*l[4])*(T.air||1),meter:1+.1*l[5],
    nitro:2.6*(1+.1*l[2]),dmg:0,wreck:false,lane:0,laneT:0,air:0,rot:0,flips:0,ground:1,landHit:0,stop:0,roofT:0,cargo:T.cargo?T.cargo.n:0,smoke:0,boostFx:0};
  t.y=hAt(x)+comY+r;return t}
function wpos(t,lx,ly){const c=Math.cos(t.a),s=Math.sin(t.a);return[t.x+lx*c-ly*s,t.y+lx*s+ly*c]}
function applyJ(t,px,py,jx,jy){t.vx+=jx/t.m;t.vy+=jy/t.m;t.w+=((px-t.x)*jy-(py-t.y)*jx)/t.I}
function truckAABB(t){let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const p of t.pts){const[x,y]=wpos(t,p[0],p[1]);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
  for(const w of t.wheels){const[x,y]=wpos(t,w.lx,w.ly);if(y-t.r<y0)y0=y-t.r}return{x0,x1,y0,y1}}
function stepTruck(t,dt,inp){
  const ca=Math.cos(t.a),sa=Math.sin(t.a),alive=!t.wreck&&!run.ejected;
  t.vy-=G*dt;
  let sp=Math.hypot(t.vx,t.vy);
  if(sp>0){const d=Math.min(sp,t.cd*sp*sp*dt);t.vx-=t.vx/sp*d;t.vy-=t.vy/sp*d}
  let wc=0,maxHit=0;
  if(!t.wreck)for(const wl of t.wheels){const wx=t.x+wl.lx*ca-wl.ly*sa,wy=t.y+wl.lx*sa+wl.ly*ca;
    if(inGap(wx)&&wy<GAP.y-3){wl.c=0;wl.was=0;continue}
    const gy=hAt(wx),sl=slopeAt(wx),nl=Math.hypot(1,sl),nx=-sl/nl,ny=1/nl;
    let pen=t.rc-(wy-gy)*ny;wl.c=0;
    if(pen>0){if(pen>t.rc*1.5)pen=t.rc*1.5;
      const rx=wx-t.x,ry=wy-t.y,pvx=t.vx-t.w*ry,pvy=t.vy+t.w*rx,vn=pvx*nx+pvy*ny,tx=ny,ty=-nx,vt=pvx*tx+pvy*ty;
      if(!wl.was&&-vn>maxHit)maxHit=-vn;
      let F=t.k*pen-t.c*vn;if(F<0)F=0;
      let Ft=-Math.sign(vt)*Math.min(Math.abs(vt)*t.m*3,.012*F);
      if(SAND[wx|0])Ft-=Math.sign(vt)*Math.min(Math.abs(vt)*t.m*6,.55*F);
      if(alive&&inp.brake)Ft-=clamp(vt*t.m*12,-.85*F,.85*F);
      else if(alive&&inp.gas&&vt<t.top*1.05)Ft+=Math.min(t.m*t.acc/t.wheels.length*1.4,.9*F);
      const jx=(nx*F+tx*Ft)*dt,jy=(ny*F+ty*Ft)*dt;applyJ(t,wx,wy,jx,jy);
      wl.c=1;wc++;wl.spin+=vt/t.r*dt;wl.sv=vt/t.r}else wl.spin+=(wl.sv||0)*dt*.98;
    wl.was=wl.c}
  if(maxHit>t.landHit)t.landHit=maxHit;
  // nitro and leaning
  if(alive&&inp.nitro&&t.nitro>0){t.nitro=Math.max(0,t.nitro-dt);t.vx+=ca*9*dt;t.vy+=sa*9*dt;t.boostFx=1}else{t.boostFx=0;t.nitro=Math.min(t.tank,t.nitro+dt*.12)}
  const airborne=wc===0;
  if(alive){const lean=(inp.brake?1:0)-(inp.gas?1:0);
    if(airborne)t.w+=lean*3.4*t.fins*Math.sqrt(5.4/t.T.len)*dt;else t.w+=lean*1.1*dt}
  t.w*=1-(airborne?.15:.6)*dt;
  t.x+=t.vx*dt;t.y+=t.vy*dt;t.a+=t.w*dt;
  // body against ground
  let hc=0,hit=0,roof=0;
  const c2=Math.cos(t.a),s2=Math.sin(t.a);
  const pts=t.wreck?t.pts.concat(t.wheels.map(w=>[w.lx,w.ly-t.r*.7,0])):t.pts;
  for(const p of pts){const px=t.x+p[0]*c2-p[1]*s2,py=t.y+p[0]*s2+p[1]*c2;if(inGap(px)&&py<GAP.y-3)continue;
    const gy=hAt(px);if(py>=gy)continue;
    const sl=slopeAt(px),nl=Math.hypot(1,sl),nx=-sl/nl,ny=1/nl,pen=(gy-py)*ny;
    const rx=px-t.x,ry=py-t.y,pvx=t.vx-t.w*ry,pvy=t.vy+t.w*rx,vn=pvx*nx+pvy*ny;hc++;if(p[2])roof=1;
    t.x+=nx*pen*.7;t.y+=ny*pen*.7;
    if(vn<0){const rn=rx*ny-ry*nx,kn=1/t.m+rn*rn/t.I,jn=-(1.18)*vn/kn;
      const tx=ny,ty=-nx,vt=pvx*tx+pvy*ty,rt2=rx*ty-ry*tx,kt=1/t.m+rt2*rt2/t.I;let jt=-vt/kt;const mu=.55*jn;jt=clamp(jt,-mu,mu);
      applyJ(t,px,py,nx*jn+tx*jt,ny*jn+ty*jt);if(-vn>hit)hit=-vn;
      if(p[2]&&-vn>1.5)damage(t,(2+(-vn-1.5)*2.4)/t.str,-vn,1);else if(!p[2]&&-vn>6)damage(t,(-vn-6)*1.25/t.str,-vn)}}
  if(roof){t.roofT+=dt;damage(t,7*dt/t.str*(Math.hypot(t.vx,t.vy)>3?1:.3),0)}else t.roofT=Math.max(0,t.roofT-dt);
  t.ground=wc>0||hc>0;
  return{wc,hc,roof,hit}}
function damage(t,d,imp,isRoof){if(t.wreck||d<=0)return;t.dmg+=d;if(d>3){cam.sh=Math.min(1.4,cam.sh+d*.04);if(d>6)SFX.crash(d/14)}
  if(d>2&&t.cargo>0&&Math.random()<.5)spill(t,1+Math.floor(d/6));
  if(t.dmg>=100){t.dmg=100;wreck(t,imp)}}
function wreck(t,imp){if(t.wreck)return;t.wreck=true;const sp=Math.max(imp||0,Math.hypot(t.vx,t.vy));run.bigCrash=Math.max(run.bigCrash,sp);
  run.wreckT=0;cam.sh=1.6;SFX.crash(2);slowmo(.6,.3);pop('WRECKED!','',PAL.red,1.4);
  for(const w of t.wheels){const[x,y]=wpos(t,w.lx,w.ly);debris(x,y,t.vx*.8+R(-3,3),t.vy+R(3,9),'wheel',t.r)}
  for(let i=0;i<8;i++){const[x,y]=wpos(t,R(-t.hl,t.hl),R(t.yb,t.yt));debris(x,y,t.vx*.7+R(-5,5),t.vy+R(2,10),'panel',R(.4,1.1))}
  if(t.cargo>0)spill(t,t.cargo);
  if(!run.ejected&&S.set.auto!==0&&sp>8)eject(true)}
function spill(t,n){n=Math.min(n,t.cargo);if(n<=0)return;const C=t.T.cargo;t.cargo-=n;
  for(let i=0;i<n;i++){const[x,y]=wpos(t,R(-t.hl*.8,t.hl*.3),t.yt*.6);debris(x,y,t.vx*.6+R(-4,4),Math.max(t.vy,0)+R(3,9),C.k,C.k==='container'?2.4:C.k==='rock'?.35:.6)}
  event('cargo',20*C.v*n,'CARGO SPILL x'+n,{sum:n})}

/* ---------- effects ---------- */
let parts=[],debs=[],pops=[];
function puff(x,y,vx,vy,c,s,l){if(parts.length>320)parts.shift();parts.push({x,y,vx,vy,c,s,l,m:l})}
function debris(x,y,vx,vy,k,s){if(debs.length>200)debs.shift();const d={x,y,vx,vy,a:R(0,TAU),w:R(-8,8),k,s,c:null,l:9};debs.push(d);return d}
function pop(t,sub,c,big){pops.unshift({t,sub,c:c||PAL.white,l:1.6,big:big||1,y:0});if(pops.length>4)pops.pop()}
function slowmo(sc,dur){run.slow=Math.max(run.slow,dur);run.slowS=sc}

/* ---------- events and cash ---------- */
function comboX(){return Math.min(5,1+.25*run.combo.n)}
function event(kind,base,label,o){if(!run||run.over)return;o=o||{};
  const zm=ZONES[run.zone].m,cx=o.nocombo?1:comboX(),amt=base*zm*cx;
  run.lines[kind]=(run.lines[kind]||0)+amt;run.total+=amt;
  if(!o.nocombo&&!o.nolink){const before=Math.floor(comboX());run.combo.n++;run.combo.t=2.5;run.combo.bank+=amt;run.bestCombo=Math.max(run.bestCombo,comboX());
    const after=Math.floor(comboX());if(after>before&&after>=2){SFX.tier(after-2);pop('x'+after+' COMBO!','',PAL.amber,1.2)}
    if(run.truck)run.truck.nitro=Math.min(run.truck.tank,run.truck.nitro+.3)}
  if(label)pop(label,'+'+money(amt),o.c||PAL.mint,o.big||1);
  if(o.sum)run.count[kind]=(run.count[kind]||0)+o.sum;else run.count[kind]=(run.count[kind]||0)+1}

/* ---------- runs ---------- */
function newTraffic(){const a=[];let x=700;const r=Math.random;
  while(x<SEA_X-60){const z=zoneAt(x);x+=z>=5?70+r()*130:95+r()*170;if(inGap(x)||(GAP&&x>GAP.a-60&&x<GAP.b+30))continue;
    const k=z>=5&&r()<.25?'bus':r()<.35?'van':'car';a.push(car(x,r()<.5?0:1,k))}
  return a}
const CARC=[PAL.sky,PAL.red,PAL.white,PAL.mint,PAL.amber,'#b9c0c6'];
function car(x,lane,k){const D={car:[4.2,1.45,1.4,150],van:[5.2,2.2,2.6,200],bus:[11,3,9,250]}[k];
  return{x,lane,laneT:lane,k,len:D[0],h:D[1],m:D[2],pay:D[3],v:k==='bus'?7:R(8,12),hit:0,side:1,c:k==='bus'?PAL.amber:k==='van'?PAL.white:CARC[Math.floor(Math.random()*CARC.length)],vx:0,vy:0,a:0,w:0,y:0}}
function startRun(){auInit();const T=pickT();S.sel=T.id;
  const t=makeTruck(T,24);
  run={truck:t,T,time:0,phase:'count',cd:2.4,x0:t.x,maxX:t.x,zone:0,zseen:[1,0,0,0,0,0,0,0],lines:{dist:0},count:{},total:0,combo:{n:0,t:0,bank:0},bestCombo:1,
    topSp:0,bigCrash:0,ejected:false,dusty:null,props:makeProps(),traffic:newTraffic(),over:false,endT:0,slow:0,slowS:1,reason:'',lastLane:-9,trap:0,dist:0,
    tutCar:null,finished:false,wreckT:0};
  run.traffic.push(Object.assign(car(330,1,'car'),{v:3}));
  parts=[];debs=[];pops=[];cam.x=t.x;cam.y=t.y;screen='run';paused=false;zoneBanner(0);engineOn();
  if(S.tut===11){/* last tutorial step shows after the countdown */}}
let banner=null;function zoneBanner(i){banner={i,l:2.4}}
function endRun(reason){if(!run||run.over)return;run.over=true;run.reason=reason;run.endT=0;engineOff();
  const t=run.truck,T=run.T;run.lines.dist=run.lines.dist||0;
  const L={};const add=(k,n,v,c)=>{if(v>0||k==='dist')L[k]={n,v,c}};
  add('dist','Distance',run.lines.dist,num(run.dist)+' m');
  add('speed','Top speed',Math.max(0,Math.round(run.topSp*2.237)-40)*2,spd(run.topSp));
  add('air','Air time',(run.lines.air||0)+(run.lines.clean||0),(run.airTotal||0).toFixed(1)+' s');
  add('flip','Flips',run.lines.flip||0,(run.count.flip||0)+'');
  add('near','Near misses',run.lines.near||0,(run.count.near||0)+'');
  add('smash','Smashes',(run.lines.smash||0)+(run.lines.prop||0)+(run.lines.boom||0),((run.count.smash||0)+(run.count.prop||0))+'');
  add('cargo','Cargo spill',run.lines.cargo||0,(run.count.cargo||0)+' pieces');
  add('damage','Truck damage',Math.round(t.dmg)*8,Math.round(t.dmg)+'%');
  add('driver','Driver bonus',(run.lines.driver||0)+(run.lines.fly||0),run.dusty?num(run.dusty.dist)+' m, '+run.dusty.bumps+' bumps':'');
  add('crash','Big crash',run.bigCrash>0?Math.round(run.bigCrash*2.237)*T.wc*3:0,run.bigCrash>0?spd(run.bigCrash)+' hit':'');
  add('zones','Zones reached',run.zseen.reduce((s,v,i)=>s+(v?100*(i+1):0),0),(run.zseen.lastIndexOf(1)+1)+' of 8');
  add('finish','Finish bonus',run.finished?25000:0,'Splashdown!');
  if(run.lines.trap)add('trap','Speed trap',run.lines.trap,'flash!');
  let sub=0;for(const k in L)sub+=L[k].v;
  if(S.tut>0&&S.tut<99&&sub*T.cash*t.meter<500){L.rookie={n:'Rookie bonus',v:Math.ceil(500/(T.cash*t.meter))-sub,c:'first run'};sub+=L.rookie.v}
  const mult=T.cash*t.meter;let total=Math.round(sub*mult);total=Math.min(total,Math.round(T.cash*250000));
  res={lines:Object.entries(L).map(([k,v])=>Object.assign({k},v)),sub,mults:[[T.name+' cash',T.cash],['Cash Meter',t.meter]],total,t:0,shown:0,done:false,reason,
    dist:run.dist,zone:run.zseen.lastIndexOf(1),newBest:[],collected:false};
  if(run.dist>S.best.dist){S.best.dist=Math.round(run.dist);res.newBest.push('Farthest run')}
  if(total>S.best.pay){S.best.pay=total;res.newBest.push('Biggest payout')}
  S.reach=Math.max(S.reach||0,res.zone);S.runs++;save();
  if(S.tut>=1&&S.tut<=5){S.tut=6;tutActive=false;tutDone={}}
  setTimeout(()=>{if(screen==='run'&&run&&run.over){screen='results';SFX.cash()}},reason==='Run ended'?150:900)}
function collect(again){if(!res||res.collected)return;res.collected=true;S.cash+=res.total;S.earned+=res.total;save();SFX.cash();
  if(S.tut===6)S.tut=7;run=null;if(again&&S.tut>=99)startRun();else{screen='depot';homeCam()}}
function homeCam(){const t=pickT();cam.x=24+t.len*.2;cam.y=hAt(24)+2;if(!cam.z)cam.z=20}
const spd=v=>S.set.mph?Math.round(v*2.237)+' mph':Math.round(v*3.6)+' km/h';

/* Dusty the crash test dummy */
function eject(auto){if(!run||run.ejected||run.over)return;const t=run.truck;run.ejected=true;
  const[x,y]=wpos(t,t.hl*.25,t.yt*.6);const ca=Math.cos(t.a),sa=Math.sin(t.a);
  run.dusty={x,y,vx:t.vx+ca*5-sa*8,vy:t.vy+sa*5+ca*8,a:t.a,w:R(-9,9),x0:x,dist:0,bumps:0,still:0,lb:0,t:0};
  SFX.squeak();pop(auto?'DUSTY FLIES!':'EJECT!','',PAL.amber,1.2)}
function stepDusty(d,dt){d.t+=dt;d.vy-=G*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.a+=d.w*dt;d.lb-=dt;
  if(inGap(d.x)&&d.y<GAP.y-3){}else{const gy=hAt(d.x)+.35;if(d.y<gy){const sl=slopeAt(d.x),nl=Math.hypot(1,sl),nx=-sl/nl,ny=1/nl,vn=d.vx*nx+d.vy*ny;
    d.y=gy;if(vn<0){d.vx-=1.5*vn*nx;d.vy-=1.5*vn*ny;d.vx*=.86;d.w=d.w*.6+R(-6,6)*clamp(-vn/8,0,1);
      if(-vn>3&&d.lb<=0){d.lb=.15;if(d.bumps<20){d.bumps++;event('driver',25,d.bumps%4===1?'BUMP!':'',{c:PAL.amber});SFX.squeak()}for(let i=0;i<4;i++)puff(d.x,d.y-.3,R(-2,2),R(1,3),'#d9cdb8',R(.3,.6),.6)}}}}
  d.dist=Math.max(d.dist,d.x-d.x0);const s=Math.hypot(d.vx,d.vy);if(s<.8)d.still+=dt;else d.still=0}

function stepRun(dt){const t=run.truck,inp=controls();run.time+=dt;
  if(run.phase==='count'){run.cd-=dt;const p=Math.ceil(run.cd+.0001);if(p!==run.lastBeep&&p>0){run.lastBeep=p;SFX.beep(0)}
    if(run.cd<=0){run.phase='go';SFX.beep(1);SFX.hiss();pop('BRAKES OUT!','',PAL.amber,1.5);if(S.tut===11){tutSay=3.2}}
    t.vx=t.vy=t.w=0;return}
  // tutorial triggers in the run
  tutRunCheck(t);
  const r=stepTruck(t,dt,inp);
  const sp=Math.hypot(t.vx,t.vy);run.topSp=Math.max(run.topSp,run.over?0:sp);
  if(t.boostFx&&Math.random()<.6){const[x,y]=wpos(t,-t.hl,t.yb+.4);puff(x,y,-Math.cos(t.a)*8+t.vx*.5,R(-1,1)+t.vy*.5,Math.random()<.5?PAL.amber:'#ffd27a',R(.2,.45),.35)}
  if(t.dmg>45&&Math.random()<t.dmg/120*dt*40){const[x,y]=wpos(t,t.hl*.7,t.yt);puff(x,y,t.vx*.3+R(-1,1),t.vy*.2+R(1,3),t.dmg>80?'#3b3f44':'#9aa1a8',R(.4,.9),1.2)}
  // distance and zones
  if(t.x>run.maxX){const z=ZONES[zoneAt(t.x)].m;run.lines.dist+=(t.x-run.maxX)*.5*z;run.maxX=t.x}
  run.dist=Math.max(0,run.maxX-run.x0);
  const z=zoneAt(t.x);if(z!==run.zone){run.zone=z;if(!run.zseen[z]){run.zseen[z]=1;zoneBanner(z);SFX.tier(z%3)}}
  // air, flips and landings
  if(!r.wc&&!r.hc){t.air+=dt;t.rot+=t.w*dt;const f=Math.floor((Math.abs(t.rot)+.5)/TAU);if(f>t.flips){t.flips=f;event('flip',100,f>1?'FLIP x'+f+'!':'FLIP!',{c:PAL.amber,big:1.2})}}
  else{if(t.air>.45&&!t.wreck){const a=t.air;run.airTotal=(run.airTotal||0)+a;event('air',15*a+(a>3?50:0),(a>3?'BIG AIR ':'AIR ')+a.toFixed(1)+'s',{big:a>3?1.3:1});
      const lean=Math.abs(angDiff(t.a,Math.atan(slopeAt(t.x)))),clean=r.wc>=2&&lean<.3;if(clean&&t.landHit<18){event('clean',30,'CLEAN LANDING');}
      if(t.landHit>10)damage(t,(t.landHit-10)*1.3*(clean?.45:1)/t.str,t.landHit);if(t.landHit>6)SFX.thud();for(let i=0;i<8;i++)puff(t.x+R(-t.hl,t.hl),hAt(t.x)+.2,R(-3,3)+t.vx*.3,R(.5,2.5),'#d9cdb8',R(.4,.9),.8)}
    t.air=0;t.rot=0;t.flips=0;t.landHit=0}
  // mega ramp slow motion
  for(const p of RAMPS)if(p.mega&&!p.done&&t.x>p.b&&t.x<p.b+6&&!r.wc){p.done=run.time;slowmo(.35,.5)}
  // lanes
  t.laneT+=clamp(t.lane-t.laneT,-dt*5,dt*5);
  // combo timer
  if(run.combo.n){run.combo.t-=dt;if(run.combo.t<=0){if(run.combo.n>1)pop('COMBO BANKED',money(run.combo.bank),PAL.amber);run.combo={n:0,t:0,bank:0}}}
  // speed trap
  if(!run.trap&&t.x>5650){run.trap=1;if(sp>31){run.lines.trap=200*ZONES[5].m;run.total+=run.lines.trap;pop('SPEED TRAP!','+'+money(run.lines.trap),PAL.amber,1.2);run.flash=.3}}
  stepTraffic(t,dt,sp);stepProps(t,sp);
  if(run.dusty)stepDusty(run.dusty,dt);
  // run end checks
  if(!run.over){
    if(t.x>SEA_X&&t.y<SEA_Y+1.5&&!run.finished){run.finished=true;SFX.splash();for(let i=0;i<40;i++)puff(t.x+R(-4,4),SEA_Y,R(-6,6),R(4,14),i%2?PAL.white:PAL.sky,R(.3,.8),1.2);pop('SPLASHDOWN!','Finish bonus',PAL.sky,1.5);run.bigCrash=Math.max(run.bigCrash,sp);setTimeout(()=>endRun('Splashdown!'),1200)}
    if(GAP&&t.x>GAP.a&&t.x<GAP.b&&t.y<GAP.y-32){run.bigCrash=Math.max(run.bigCrash,sp);endRun('Into the canyon!')}
    if(sp<1.34&&!t.wreck)t.stop+=dt;else t.stop=0;
    if(t.stop>3&&!run.ejected)endRun('Rolled to a stop');
    if(t.roofT>1.6&&sp<2)damage(t,100,sp,1);
    if(t.wreck){run.wreckT+=dt;if((sp<1.5||run.wreckT>6)&&(!run.dusty||run.dusty.still>.8||run.wreckT>6)&&run.wreckT>1.4)endRun('Wrecked!')}
    else if(run.ejected&&run.dusty&&(run.dusty.still>1||run.dusty.t>9))endRun('Dusty landed');
    if(run.time>240)endRun('Out of time');}
  if(run.dusty){const d=run.dusty;run.lines.fly=d.dist*2*ZONES[run.zone].m}
}
function angDiff(a,b){let d=(a-b)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d}
function stepTraffic(t,dt,sp){const bb=truckAABB(t);
  for(const c of run.traffic){if(Math.abs(c.x-t.x)>260&&!c.hit)continue;
    if(c.hit){c.vy-=G*dt;c.x+=c.vx*dt;c.y+=c.vy*dt;c.a+=c.w*dt;const gy=hAt(c.x)+c.h*.4;if(c.y<gy&&!(inGap(c.x))){c.y=gy;if(c.vy<0)c.vy*=-.3;c.vx*=.9;c.w*=.7;if(Math.abs(c.vy)<1){c.a*=.9}}continue}
    c.x-=c.v*dt;c.laneT+=clamp(c.lane-c.laneT,-dt*3,dt*3);c.y=hAt(c.x);
    const rel=c.x-t.x,sameLane=Math.abs(c.laneT-t.laneT)<.5;
    if(!t.wreck&&sameLane&&bb.x1>c.x-c.len/2&&bb.x0<c.x+c.len/2&&bb.y0<c.y+c.h){
      c.hit=1;const rv=t.vx+c.v,ratio=c.m/(t.m+c.m),loss=ratio*(1-t.ram);t.vx-=t.vx*loss*.9;t.vy+=Math.min(4,ratio*6);
      c.vx=t.vx+rv*.35*(1-ratio)+2;c.vy=6+rv*.2*(1-ratio);c.w=R(-6,-2);c.y=c.y+c.h*.5;
      SFX.crash(.8);cam.sh=Math.min(1.5,cam.sh+.6);for(let i=0;i<10;i++)puff(c.x,c.y,R(-4,4)+t.vx*.4,R(1,5),i%2?c.c:'#cfd5da',R(.2,.45),.7);
      event('smash',c.pay,'SMASH!',{c:PAL.amber,big:1.15});damage(t,c.m*Math.abs(rv)*.32/(t.str*(1+t.ram)),rv);continue}
    if(c.side>0&&rel<0){c.side=-1;if(!sameLane&&sp>13.4&&!t.wreck){const dodge=run.time-run.lastLane<1.3;event('near',40,dodge?'DODGE! NEAR MISS':'NEAR MISS')}}}}
function stepProps(t,sp){const bb=truckAABB(t);
  for(const p of run.props){if(p.hit){if(p.hit===1)continue;}if(p.x<bb.x0-6||p.x>bb.x1+6)continue;const P=PROP[p.k],gy=hAt(p.x);
    if(bb.x1>p.x-P.w/2&&bb.x0<p.x+P.w/2&&bb.y0<gy+P.h&&!t.wreck){p.hit=1;const loss=Math.min(.6,P.m/(t.m+P.m)*(1-t.ram)*1.6);t.vx*=1-loss;
      const n=P.w>2?7:4;for(let i=0;i<n;i++)debris(p.x+R(-P.w/2,P.w/2),gy+R(0,P.h),t.vx*R(.5,1.1)+R(-2,2),R(2,8),'chunk',R(.15,.45)*Math.min(2.2,P.w)).c=P.c;
      if(P.boom){SFX.boom();t.vy+=7;t.w+=R(-1.4,1.4);damage(t,4/t.str,0);cam.sh=1.2;for(let i=0;i<24;i++)puff(p.x,gy+.6,R(-7,7),R(2,10),i%3?PAL.amber:'#545a60',R(.4,1),.9);event('boom',P.pay,'BOOM!',{c:PAL.red,big:1.2})}
      else{SFX.smash();event('prop',P.pay,P.pay>=60?'SMASH!':'',{nolink:P.pay<25});if(P.m>.5)damage(t,P.m*sp*.06/t.str,sp)}}}}
function stepFx(dt){for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.l-=dt;if(p.l<=0){parts.splice(i,1);continue}p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=(p.c===PAL.amber||p.c==='#ffd27a'?0:-1.5)*dt;p.vx*=1-dt}
  for(let i=debs.length-1;i>=0;i--){const d=debs[i];d.l-=dt;if(d.l<=0){debs.splice(i,1);continue}d.vy-=G*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.a+=d.w*dt;
    if(inGap(d.x)&&d.y<GAP.y-3)continue;const gy=hAt(d.x)+d.s*.4;if(d.y<gy){d.y=gy;if(d.vy<0)d.vy*=-.35;d.vx*=.82;d.w*=.75}}
  for(let i=pops.length-1;i>=0;i--){pops[i].l-=dt;if(pops[i].l<=0)pops.splice(i,1)}}

/* ---------- input ---------- */
const keys={};let tapQ=[];const held={};const ptr=new Map();let bts=[];
function controls(){const k=keys;return{gas:!!(k.d||k.ArrowRight||held.gas),brake:!!(k.a||k.ArrowLeft||held.brake),nitro:!!(k.Shift||k[' ']||held.nitro)}}
function lane(d){if(!run||run.over||run.phase!=='go'||run.ejected||run.truck.wreck)return;const t=run.truck,n=clamp(t.lane+d,0,1);if(n!==t.lane){t.lane=n;run.lastLane=run.time;tutDid('lane');tone(520+n*120,.05,'triangle',.06)}}
function horn(){if(!run||run.over||run.phase!=='go'||run.ejected)return;if(run.hornT&&run.time-run.hornT<.6)return;run.hornT=run.time;SFX.horn();const t=run.truck;
  for(const c of run.traffic){if(c.hit)continue;const rel=c.x-t.x;if(rel>0&&rel<90&&Math.abs(c.laneT-t.laneT)<.5){const o=1-c.lane;if(!run.traffic.some(q=>q!==c&&!q.hit&&q.lane===o&&Math.abs(q.x-c.x)<9))c.lane=o}}}
function press(id){
  if(id==='brake'||id==='gas'){tutDid(id);return}
  if(id==='nitro'){tutDid('nitro');return}
  if(id==='up')return lane(1);if(id==='dn')return lane(-1);if(id==='horn')return horn();if(id==='eject')return eject(false);
  if(id==='end'){if(run&&!run.over&&run.phase==='go'){tutDid('end');endRun('Run ended')}return}}
function hitBtn(x,y){for(let i=bts.length-1;i>=0;i--){const b=bts[i];if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)return b}return null}
function tapAt(x,y,pid){const b=hitBtn(x,y);if(!b)return null;if(!tutAllow(b.id))return null;
  if(b.hold){ptr.set(pid,b.id);recalcHeld();press(b.id);return b}
  if(b.off){SFX.no();return b}
  if(b.cb){b.cb();if(!b.quiet)tone(700,.04,'triangle',.06)}else press(b.id);return b}
function recalcHeld(){for(const k in held)held[k]=false;for(const v of ptr.values())held[v]=true}
cv.addEventListener('pointerdown',e=>{auInit();if(e.pointerType==='touch'&&!touchUI)touchUI=true;try{cv.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault&&e.preventDefault();tapAt(e.clientX,e.clientY,e.pointerId);tutPoke()});
cv.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;const b=hitBtn(e.clientX,e.clientY);if(b&&b.hold&&b.id!==ptr.get(e.pointerId)){ptr.set(e.pointerId,b.id);recalcHeld();press(b.id)}});
const pup=e=>{if(ptr.delete(e.pointerId))recalcHeld()};
cv.addEventListener('pointerup',pup);cv.addEventListener('pointercancel',pup);cv.addEventListener('contextmenu',e=>e.preventDefault&&e.preventDefault());
const kn=e=>e.key&&e.key.length===1?e.key.toLowerCase():e.key;
window.addEventListener('keydown',e=>{auInit();const k=kn(e);if([' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))e.preventDefault&&e.preventDefault();
  if(keys[k]&&e.repeat)return;keys[k]=true;tutPoke();keyAct(k)});
window.addEventListener('keyup',e=>{keys[kn(e)]=false});
window.addEventListener('blur',()=>{for(const k in keys)keys[k]=false;ptr.clear();recalcHeld();if(screen==='run'&&run&&!run.over)paused=true});
document.addEventListener&&document.addEventListener('visibilitychange',()=>{if(document.hidden&&screen==='run'&&run&&!run.over)paused=true});
function keyAct(k){
  if(screen==='run'&&run&&!paused){
    if(k==='d'||k==='ArrowRight')press('gas');if(k==='a'||k==='ArrowLeft')press('brake');if(k==='Shift'||k===' ')press('nitro');
    if(k==='w'||k==='ArrowUp')tutAllow('up')&&lane(1);if(k==='s'||k==='ArrowDown')tutAllow('dn')&&lane(-1);
    if(k==='h')horn();if(k==='e')eject(false);if(k==='r'&&tutAllow('end'))press('end');if(k==='Escape'&&!run.over)paused=true;return}
  if(screen==='run'&&paused){if(k==='Escape'||k==='Enter')paused=false;return}
  if(k==='Enter'||k===' '){const id={depot:'drive',results:'collect'}[screen];if(id&&tutAllow(id)){const b=bts.find(q=>q.id===id);b&&b.cb&&b.cb()}}
  if(k==='Escape'){if(screen==='garage'&&tutAllow('close'))closeGarage();else if(screen==='settings')screen='depot'}
  if(screen==='garage'){if(k==='ArrowLeft')gstep(-1);if(k==='ArrowRight')gstep(1)}
  if(k==='g'&&screen==='depot'&&tutAllow('garage'))openGarage()}

/* ---------- tutorial: dim the screen, light up one thing ---------- */
const TUT=[
 {s:'depot',t:['drive'],say:'Tap DRIVE to roll!'},
 {s:'run',t:['brake','gas'],say:'Lean with ◀ and ▶',kb:'A and D',need:['brake','gas']},
 {s:'run',t:['nitro'],say:'Hold NITRO for big air!',kb:'Shift',need:['nitro']},
 {s:'run',t:['up','dn'],say:'Switch lanes to dodge!',kb:'W or S',need:['lane']},
 {s:'run',t:['combo'],say:'Chain hits for bigger combos!',auto:3},
 {s:'run',t:['end'],say:'Tap END RUN to get paid!',kb:'R',need:['end']},
 {s:'results',t:['collect'],say:'Collect your cash!'},
 {s:'depot',t:['garage'],say:'Upgrades = more cash!'},
 {s:'garage',t:['up5'],say:'Buy a Cash Meter level!'},
 {s:'garage',t:['close'],say:'Nice. Back to the road!'},
 {s:'depot',t:['drive'],say:'Go further this time!'},
 {s:'run',t:[],say:"You're a trucker now. Brakes out!",auto:3.2}];
let tutDone={},tutSay=0,tutIdle=0,tutActive=false,tutAutoT=0;
function tutStep(){return S.tut<TUT.length?TUT[S.tut]:null}
function tutOn(){const s=tutStep();return!!s&&s.s===screen&&(s.s!=='run'||tutActive)}
function tutAllow(id){if(S.tut>=99||id==='skip')return true;const s=tutStep();if(!s)return true;
  if(screen==='run'){if(!tutActive||paused)return true;return s.t.includes(id)||['brake','gas','nitro','pause'].includes(id)}
  if(s.s!==screen)return true;return s.t.includes(id)}
function tutDid(what){const s=tutStep();if(!s||!tutActive||!s.need)return;tutDone[what]=1;if(s.need.every(n=>tutDone[n])){tutNext();SFX.buy()}}
function tutNext(){tutActive=false;tutDone={};tutIdle=0;S.tut++;if(S.tut>=TUT.length){S.tut=99;S.cash+=250;toast={t:'Tutorial done! +$250',l:2.5}}save();if(run)run.slow=0}
function tutPoke(){tutIdle=0}
function tutSkip(){S.tut=99;tutActive=false;save();if(run)run.slow=0}
function tutRunCheck(t){if(S.tut>=99||!run||run.over)return;const s=tutStep();if(!s||s.s!=='run'){return}
  if(!tutActive){const i=S.tut;
    if(i===1&&t.x>48)tutActive=true;
    else if(i===2&&t.x>150)tutActive=true;
    else if(i===3&&t.x>262){tutActive=true;const c=Object.assign(car(t.x+52,t.lane,'car'),{v:2.5});run.traffic.push(c)}
    else if(i===4&&(run.combo.n>=1||t.x>420)){tutActive=true;tutAutoT=s.auto}
    else if(i===5&&run.time>6&&Math.hypot(t.vx,t.vy)<10&&!t.wreck&&!run.ejected)tutActive=true;
    else if(i===11&&run.phase==='go'){tutActive=true;tutAutoT=s.auto}
    if(tutActive){tutIdle=0;if(s.need)SFX.tier(0)}}
}
function tutTick(rdt){if(S.tut>=99)return;const s=tutStep();tutIdle+=rdt;if(tutActive&&s&&s.auto){tutAutoT-=rdt;if(tutAutoT<=0)tutNext()}
  if(run&&screen==='run'&&tutActive&&s&&s.need)run.slowHold=.12;else if(run)run.slowHold=0}

/* ---------- drawing helpers ---------- */
function sx(x){return(x-cam.x)*cam.z+W*.36}
function sy(y){return H*.57-(y-cam.y)*cam.z}
function rr(x,y,w,h,r,f){ctx.beginPath();ctx.roundRect(x,y,w,h,Math.max(0,Math.min(r,w/2,h/2)));if(f){ctx.fillStyle=f;ctx.fill()}}
function circ(x,y,r,f){ctx.beginPath();ctx.arc(x,y,Math.max(0,r),0,TAU);ctx.fillStyle=f;ctx.fill()}
function poly(p,f){ctx.beginPath();ctx.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)ctx.lineTo(p[i],p[i+1]);ctx.closePath();ctx.fillStyle=f;ctx.fill()}
function txt(s,x,y,size,col,al,outline,font){ctx.font=font?SMALL.replace('{s}',Math.round(size)):Math.round(size)+'px '+FONT;ctx.textAlign=al||'center';ctx.textBaseline='middle';
  if(outline!==0){ctx.lineJoin='round';ctx.lineWidth=Math.max(2,size*.14);ctx.strokeStyle=outline||'rgba(16,20,22,.85)';ctx.strokeText(s,x,y)}ctx.fillStyle=col||PAL.white;ctx.fillText(s,x,y)}
function fitTxt(s,x,y,size,maxW,col,al,outline,font){ctx.font=font?SMALL.replace('{s}',Math.round(size)):Math.round(size)+'px '+FONT;const w=ctx.measureText(s).width;if(w>maxW)size*=maxW/w;txt(s,x,y,size,col,al,outline,font)}
function stripes(x,y,w,h,s){ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.fillStyle=PAL.asphaltD;ctx.fillRect(x,y,w,h);ctx.fillStyle=PAL.amber;
  for(let i=-h;i<w+h;i+=s*2){ctx.beginPath();ctx.moveTo(x+i,y+h);ctx.lineTo(x+i+s,y+h);ctx.lineTo(x+i+s+h,y);ctx.lineTo(x+i+h,y);ctx.fill()}ctx.restore()}

/* ---------- UI kit: Sign Panel, Hazard Button, Cash Pill, Stat Bar, Close X ---------- */
let UI={s:1,ox:0,oy:0};
function uiBox(vw,vh,maxS){const s=Math.min((W-16)/vw,(H-16)/vh,maxS||1.6);UI={s,ox:(W-vw*s)/2,oy:(H-vh*s)/2};ctx.setTransform(DPR*s,0,0,DPR*s,DPR*UI.ox,DPR*UI.oy)}
function uiScreen(){UI={s:1,ox:0,oy:0};ctx.setTransform(DPR,0,0,DPR,0,0)}
function reg(id,x,y,w,h,cb,o){bts.push(Object.assign({id,x:UI.ox+x*UI.s,y:UI.oy+y*UI.s,w:w*UI.s,h:h*UI.s,cb},o||{}))}
function signPanel(x,y,w,h,title){rr(x+3,y+5,w,h,12,'rgba(0,0,0,.28)');rr(x,y,w,h,12,PAL.white);rr(x+4,y+4,w-8,h-8,9,PAL.green);
  if(title)txt(title,x+w/2,y+28,26,PAL.white)}
function hazardBtn(id,x,y,w,h,label,sub,cb,o){o=o||{};const off=o.off;ctx.save();if(off)ctx.globalAlpha=.55;rr(x+2,y+4,w,h,10,'rgba(0,0,0,.3)');
  ctx.save();rr(x,y,w,h,10);ctx.clip();stripes(x,y,w,h,10);ctx.restore();rr(x+6,y+6,w-12,h-12,7,o.col||PAL.amber);
  txt(label,x+w/2,y+h/2-(sub?7:0),o.size||Math.min(26,h*.42),o.ink||PAL.white);if(sub)txt(sub,x+w/2,y+h/2+h*.22,Math.min(14,h*.2),o.ink||PAL.white,'center',0,1);ctx.restore();reg(id,x,y,w,h,cb,{off})}
function signBtn(id,x,y,w,h,label,cb,o){o=o||{};ctx.save();if(o.off)ctx.globalAlpha=.5;rr(x+2,y+3,w,h,9,'rgba(0,0,0,.25)');rr(x,y,w,h,9,PAL.white);rr(x+3,y+3,w-6,h-6,7,o.col||PAL.green);
  fitTxt(label,x+w/2,y+h/2+1,o.size||Math.min(20,h*.45),w-12,o.ink||PAL.white);ctx.restore();reg(id,x,y,w,h,cb,{off:o.off})}
function cashPill(x,y,v,size){size=size||22;ctx.font=Math.round(size)+'px '+FONT;const s=money(v),w=ctx.measureText(s).width+size*1.2;rr(x,y,w,size*1.55,size*.78,'rgba(21,24,27,.82)');txt(s,x+w/2,y+size*.8,size,PAL.mint);return w}
function statBar(x,y,w,label,v){txt(label,x,y+8,13,PAL.white,'left',0,1);const bx=x+78,bw=w-78;rr(bx,y+2,bw,12,6,'rgba(0,0,0,.3)');rr(bx,y+2,Math.max(12,bw*v/10),12,6,PAL.amber)}
function closeX(id,x,y,cb){rr(x,y,40,40,10,PAL.white);rr(x+3,y+3,34,34,8,PAL.red);ctx.strokeStyle=PAL.white;ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x+13,y+13);ctx.lineTo(x+27,y+27);ctx.moveTo(x+27,y+13);ctx.lineTo(x+13,y+27);ctx.stroke();reg(id,x,y,40,40,cb)}
function dustyFace(x,y,s){circ(x,y,s,PAL.white);ctx.fillStyle=PAL.asphalt;ctx.beginPath();ctx.arc(x,y,s,-Math.PI/2,0);ctx.lineTo(x,y);ctx.fill();ctx.beginPath();ctx.arc(x,y,s,Math.PI/2,Math.PI);ctx.lineTo(x,y);ctx.fill();
  ctx.beginPath();ctx.ellipse(x,y-s*.55,s*1.15,s*.62,0,Math.PI,0);ctx.fillStyle=PAL.amber;ctx.fill();rr(x-s*1.35,y-s*.62,s*2.7,s*.28,s*.14,PAL.amberD);circ(x-s*.38,y+s*.1,s*.13,PAL.ink);circ(x+s*.38,y+s*.1,s*.13,PAL.ink)}

/* ---------- world drawing ---------- */
let skyG=null,skyH=0;
function drawSky(){if(!skyG||skyH!==H){skyG=ctx.createLinearGradient(0,0,0,H);skyG.addColorStop(0,PAL.sky);skyG.addColorStop(1,PAL.skyL);skyH=H}ctx.fillStyle=skyG;ctx.fillRect(0,0,W,H);
  circ(W*.8,H*.16,Math.min(W,H)*.07,'rgba(255,255,255,.55)');
  const hz=H*.5;const off=cam.x*1.6;
  ctx.fillStyle='#b9dfee';ctx.beginPath();ctx.moveTo(0,H);for(let px=0;px<=W+40;px+=40){const u=(px+off*.25)/260;ctx.lineTo(px,hz-H*.12-Math.sin(u)*H*.07-Math.sin(u*2.7)*H*.04)}ctx.lineTo(W,H);ctx.fill();
  const snowLine=hz-H*.17;ctx.fillStyle='#e9f6fb';ctx.beginPath();for(let px=0;px<=W+40;px+=40){const u=(px+off*.25)/260,y=hz-H*.12-Math.sin(u)*H*.07-Math.sin(u*2.7)*H*.04;if(y<snowLine){ctx.moveTo(px-14,y+12);ctx.lineTo(px,y);ctx.lineTo(px+14,y+12)}}ctx.fill();
  ctx.fillStyle='#7cc1a8';ctx.beginPath();ctx.moveTo(0,H);for(let px=0;px<=W+30;px+=30){const u=(px+off*.5)/170;ctx.lineTo(px,hz-Math.sin(u)*H*.05-Math.sin(u*3.1)*H*.025)}ctx.lineTo(W,H);ctx.fill();
  ctx.fillStyle='#5aa98c';const step=34,o2=(off*.8)%step;for(let px=-step;px<W+step;px+=step){const id=Math.floor((px+off*.8)/step),hh=(14+((id*37)%11)*2)*U,bx=px-o2+step,by=hz+H*.03+((id*53)%7)*3;poly([bx,by-hh,bx-hh*.38,by,bx+hh*.38,by],'#4f9c80')}
}
function drawScenery(back){const x0=cam.x-W*.36/cam.z-30,x1=cam.x+W*.64/cam.z+30,z=cam.z;
  for(const s of SCEN){if(s.x<x0||s.x>x1){if(!(s.k==='tunnel'&&s.b>x0&&s.x<x1))continue}
    const X=sx(s.x),Y=sy(hAt(s.x)+.95);
    switch(s.k){
     case'pine':{const h=6*s.s*z,w=2.4*s.s*z;rr(X-.18*z,Y-1.2*z,.36*z,1.3*z,2,'#6a4a33');poly([X,Y-h,X-w,Y-h*.25,X+w,Y-h*.25],PAL.pineD);poly([X,Y-h*1.12,X-w*.75,Y-h*.55,X+w*.75,Y-h*.55],PAL.pine);if(s.snow){poly([X,Y-h*1.12,X-w*.32,Y-h*.9,X+w*.32,Y-h*.9],PAL.white)}break}
     case'rock':rr(X-1.6*s.s*z,Y-1.4*s.s*z,3.2*s.s*z,1.6*s.s*z,.7*s.s*z,'#8d867d');rr(X-1.2*s.s*z,Y-1.4*s.s*z,1.6*s.s*z,.5*s.s*z,.3*z,'#a8a196');break;
     case'mesa':rr(X-4*s.s*z,Y-7*s.s*z,8*s.s*z,7.2*s.s*z,.6*z,'#c47c40');rr(X-4*s.s*z,Y-7*s.s*z,8*s.s*z,1.1*z,.6*z,'#d99a5e');break;
     case'logs':for(let i=0;i<3;i++)for(let j=0;j<3-i;j++){circ(X+(j-1+i*.5)*.9*z,Y-(.45+i*.8)*z,.42*z,'#9a6236');circ(X+(j-1+i*.5)*.9*z,Y-(.45+i*.8)*z,.22*z,'#d9a86e')}break;
     case'water':ctx.fillStyle='#5fb7dd';ctx.fillRect(X-s.w/2*z-1,Y-2.2*z,s.w*z+2,2.25*z);ctx.fillStyle='rgba(255,255,255,.5)';ctx.fillRect(X-s.w/2*z,Y-2.2*z,s.w*z,.18*z);break;
     case'house':{const w=7*s.s*z,h=4.5*s.s*z,c=['#e8e1d3','#cfe7ef','#f1d9a7'][Math.floor(s.c*3)];rr(X-w/2,Y-h,w,h,2,c);poly([X-w/2-.4*z,Y-h,X,Y-h-2.6*s.s*z,X+w/2+.4*z,Y-h],PAL.red);rr(X-w*.3,Y-h*.65,w*.2,h*.25,1,PAL.sky);rr(X+w*.1,Y-h*.65,w*.2,h*.25,1,PAL.sky);rr(X-w*.06,Y-h*.45,w*.14,h*.45,1,'#7b5a3c');break}
     case'shop':{const w=9*s.s*z,h=5.5*s.s*z;rr(X-w/2,Y-h,w,h,2,'#d8dde0');rr(X-w/2,Y-h,w,1.1*z,2,s.c>.5?PAL.green:PAL.red);rr(X-w*.4,Y-h*.6,w*.8,h*.35,2,PAL.sky);break}
     case'stack':{const n=1+Math.floor(s.c*3),cols=[PAL.green,PAL.red,PAL.amber,PAL.sky];for(let i=0;i<n;i++){rr(X-6*z,Y-(i+1)*2.6*z,12*z,2.5*z,2,cols[(i+Math.floor(s.c*7))%4]);ctx.fillStyle='rgba(0,0,0,.12)';for(let k=1;k<8;k++)ctx.fillRect(X-6*z+k*1.5*z,Y-(i+1)*2.6*z,.12*z,2.5*z)}break}
     case'crane':{ctx.fillStyle=PAL.amber;ctx.fillRect(X-.4*z,Y-16*z,.8*z,16*z);ctx.fillRect(X-10*z,Y-16*z,16*z,.8*z);ctx.fillRect(X-10*z,Y-16*z,.25*z,6*z);rr(X-10.6*z,Y-10.2*z,1.4*z,1*z,1,PAL.asphalt);break}
     case'zsign':{const Z=ZONES[s.z];ctx.fillStyle='#8b9196';ctx.fillRect(X-3*z,Y-5*z,.3*z,5*z);ctx.fillRect(X+2.7*z,Y-5*z,.3*z,5*z);rr(X-4*z,Y-8.6*z,8*z,4*z,.5*z,PAL.white);rr(X-3.8*z,Y-8.4*z,7.6*z,3.6*z,.4*z,PAL.green);
       if(z>4){fitTxt(Z.n.toUpperCase(),X,Y-7.3*z,1.2*z,7*z,PAL.white,'center',0);txt('x'+Z.m.toFixed(1)+' CASH',X,Y-5.8*z,.95*z,PAL.amber,'center',0)}break}
     case'warn':{ctx.fillStyle='#8b9196';ctx.fillRect(X-.12*z,Y-3.2*z,.24*z,3.2*z);ctx.save();ctx.translate(X,Y-4.2*z);ctx.rotate(Math.PI/4);rr(-1.15*z,-1.15*z,2.3*z,2.3*z,.2*z,PAL.ink);rr(-1*z,-1*z,2*z,2*z,.15*z,PAL.amber);ctx.restore();
       if(z>6){ctx.fillStyle=PAL.ink;poly([X-.7*z,Y-3.7*z,X+.7*z,Y-3.7*z,X+.7*z,Y-4.6*z],PAL.ink)}
       if(z>9)txt(s.t,X,Y-6.3*z,.75*z,PAL.white,'center');break}
     case'joke':{if(s.t==='SLOW')break;ctx.fillStyle='#8b9196';ctx.fillRect(X-.15*z,Y-3*z,.3*z,3*z);ctx.font=Math.round(.75*z)+'px '+FONT;const w=ctx.measureText(s.t).width+z;rr(X-w/2,Y-4.6*z,w,1.7*z,.3*z,PAL.white);rr(X-w/2+.12*z,Y-4.48*z,w-.24*z,1.46*z,.25*z,PAL.amber);if(z>5)txt(s.t,X,Y-3.75*z,.75*z,PAL.ink,'center',0);break}
     case'wreck':{ctx.save();ctx.translate(X,Y+.2*z);ctx.rotate(.5);rr(-2.5*z,-1.5*z,5*z,1.4*z,.3*z,'#7a5a3c');rr(-.8*z,-2.6*z,2*z,1.2*z,.3*z,'#6b4e34');circ(-1.5*z,0,.45*z,PAL.asphaltD);ctx.restore();break}
     case'wheel':{const r=7*z;ctx.save();ctx.translate(X,Y-r*.9);ctx.rotate(rt*.6);ctx.strokeStyle='#7a5132';ctx.lineWidth=.6*z;ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();for(let i=0;i<8;i++){ctx.rotate(TAU/8);ctx.fillStyle='#8f6039';ctx.fillRect(-.3*z,0,.6*z,r);ctx.fillRect(-1.2*z,r-.6*z,2.4*z,1.2*z)}ctx.restore();circ(X,Y-r*.9,.9*z,'#5d3f27');rr(X+3*z,Y-8*z,10*z,8*z,.4*z,'#a0663a');poly([X+2.4*z,Y-8*z,X+8*z,Y-11.5*z,X+13.6*z,Y-8*z],'#7a4d2c');break}
     case'trap':{ctx.fillStyle='#8b9196';ctx.fillRect(X-.15*z,Y-5*z,.3*z,5*z);rr(X-1.2*z,Y-6.2*z,2.4*z,1.4*z,.3*z,PAL.asphalt);circ(X+.6*z,Y-5.5*z,.4*z,run&&run.flash>0?PAL.white:PAL.sky);break}
    }}}
function groundPts(){if(!(cam.z>0.5))cam.z=20;const x0=cam.x-W*.36/cam.z-4,x1=cam.x+W*.64/cam.z+4,st=clamp(3.5/cam.z,.25,1.2),a=[];for(let x=x0;x<=x1+st;x+=st)a.push(x);return a}
function drawGround(){const xs=groundPts(),n=xs.length;const bottom=H+20;
  // zone ground segments
  let i=0;while(i<n){const z=zoneAt(Math.max(0,xs[i]));let j=i;while(j<n-1&&zoneAt(Math.max(0,xs[j+1]))===z)j++;const Z=ZONES[z],a=Math.max(0,i-1),b=Math.min(n-1,j+1);
    // back verge
    ctx.beginPath();ctx.moveTo(sx(xs[a]),sy(hAt(xs[a])+.9));for(let k=a;k<=b;k++)ctx.lineTo(sx(xs[k]),sy(hAt(xs[k])+1.35));for(let k=b;k>=a;k--)ctx.lineTo(sx(xs[k]),sy(hAt(xs[k])+.9));ctx.fillStyle=Z.snow?PAL.white:Z.gr;ctx.fill();
    // earth under the road
    ctx.beginPath();ctx.moveTo(sx(xs[a]),bottom);for(let k=a;k<=b;k++){const x=xs[k];ctx.lineTo(sx(x),sy(hAt(x)-.15))}ctx.lineTo(sx(xs[b]),bottom);ctx.closePath();
    ctx.fillStyle=z===4&&xs[a]<4230?'#b9c0c4':Z.deep;ctx.fill();
    ctx.beginPath();for(let k=a;k<=b;k++){const x=xs[k];k===a?ctx.moveTo(sx(x),sy(hAt(x)-.15)):ctx.lineTo(sx(x),sy(hAt(x)-.15))}for(let k=b;k>=a;k--){const x=xs[k];ctx.lineTo(sx(x),sy(hAt(x)-.95))}ctx.closePath();ctx.fillStyle=z===4&&xs[a]<4230?'#cdd3d6':Z.gr;ctx.fill();
    i=j+1}
  // strata lines in the earth
  ctx.lineWidth=Math.max(1,.25*cam.z);ctx.strokeStyle='rgba(0,0,0,.09)';for(const d of[3.2,7.5,13]){ctx.beginPath();for(let k=0;k<n;k++){const x=xs[k],p=[sx(x),sy(hAt(x)-d-Math.sin(x*.07)*.8)];k?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.stroke()}
  // dam wall paint
  if(cam.x>3900&&cam.x<4300){const X=sx(4120),Y=sy(hAt(4120)-6);txt('SLOW',X,Y,3.2*cam.z,PAL.amber,'center',0)}
  // road surface
  ctx.beginPath();ctx.moveTo(sx(xs[0]),sy(hAt(xs[0])+.95));for(let k=0;k<n;k++)ctx.lineTo(sx(xs[k]),sy(hAt(xs[k])+.95));for(let k=n-1;k>=0;k--)ctx.lineTo(sx(xs[k]),sy(hAt(xs[k])-.15));ctx.closePath();ctx.fillStyle=PAL.asphalt;ctx.fill();
  ctx.beginPath();ctx.moveTo(sx(xs[0]),sy(hAt(xs[0])+.95));for(let k=0;k<n;k++)ctx.lineTo(sx(xs[k]),sy(hAt(xs[k])+.95));for(let k=n-1;k>=0;k--)ctx.lineTo(sx(xs[k]),sy(hAt(xs[k])+.48));ctx.closePath();ctx.fillStyle=PAL.asphaltL;ctx.globalAlpha=.35;ctx.fill();ctx.globalAlpha=1;
  // lines
  ctx.lineWidth=Math.max(1,.09*cam.z);ctx.strokeStyle=PAL.white;ctx.setLineDash([2*cam.z,2.2*cam.z]);ctx.lineDashOffset=cam.x*cam.z;ctx.beginPath();for(let k=0;k<n;k++){const p=[sx(xs[k]),sy(hAt(xs[k])+.45)];k?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.stroke();ctx.setLineDash([]);
  ctx.strokeStyle=PAL.amber;ctx.beginPath();for(let k=0;k<n;k++){const p=[sx(xs[k]),sy(hAt(xs[k])-.1)];k?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.stroke();
  // sand pits
  for(const[a,b]of[[1090,1135],[3290,3335],[5040,5085],[6640,6685]]){if(b<xs[0]||a>xs[n-1])continue;ctx.beginPath();for(let x=a;x<=b;x+=1){const p=[sx(x),sy(hAt(x)+.98)];x===a?ctx.moveTo(...p):ctx.lineTo(...p)}for(let x=b;x>=a;x-=1)ctx.lineTo(sx(x),sy(hAt(x)-.12));ctx.fillStyle='#e7c27d';ctx.fill();
    ctx.fillStyle='#c99f55';for(let x=a+1;x<b;x+=1.7)circ(sx(x),sy(hAt(x)+.3+((x*7)%5)/10),.08*cam.z,'#c99f55')}
  // ramp lips
  for(const p of RAMPS){if(p.b<xs[0]-2||p.a>xs[n-1]+2)continue;const X=sx(p.b),Y1=sy(hAt(p.b)+.95),Y2=sy(hAt(p.b+1)-.15);ctx.save();ctx.beginPath();ctx.rect(X-.45*cam.z,Y1,.45*cam.z,Y2-Y1);ctx.clip();stripes(X-.45*cam.z,Y1,.45*cam.z,Y2-Y1,.3*cam.z);ctx.restore()}
  // canyon
  if(GAP&&xs[0]<GAP.b+10&&xs[n-1]>GAP.a-10){const X0=sx(GAP.a),X1=sx(GAP.b),Yf=sy(GAP.y-130);ctx.fillStyle='#6d3b1f';ctx.fillRect(X0,sy(GAP.y-6),X1-X0,Yf-sy(GAP.y-6)+4);ctx.fillStyle=PAL.sky;ctx.fillRect(X0,Yf-1.2*cam.z,X1-X0,1.5*cam.z);
    ctx.fillStyle='#8a5a32';for(let k=0;k<5;k++){rr(X0+k*.9*cam.z,sy(GAP.y+.9)+k*.15*cam.z,.7*cam.z,.25*cam.z,1,'#8a5a32')}poly([X1,sy(GAP.y-19),X1+3*cam.z,sy(GAP.y-19),X1+3*cam.z,sy(GAP.y-21),X1-2*cam.z,sy(GAP.y-23.5)],'#7a4d2c')}
  // pier posts
  if(xs[n-1]>PIER_A){for(let x=Math.ceil(PIER_A/6)*6;x<SEA_X;x+=6){const X=sx(x);if(X<-20||X>W+20)continue;ctx.fillStyle='#7a5132';ctx.fillRect(X-.3*cam.z,sy(hAt(x)-.2),.6*cam.z,sy(SEA_Y-14)-sy(hAt(x)))}}
}
function drawSea(){if(cam.x+W*.64/cam.z<PIER_A-40)return;const Y=sy(SEA_Y);const X0=Math.max(-10,sx(PIER_A-200));ctx.fillStyle='#3592c4';ctx.fillRect(X0,Y,W-X0+10,H-Y+10);
  ctx.fillStyle=PAL.sky;ctx.beginPath();ctx.moveTo(X0,Y+4);for(let px=X0;px<=W+20;px+=16)ctx.lineTo(px,Y+Math.sin(px*.05+rt*2)*3);ctx.lineTo(W+20,Y+10);ctx.lineTo(X0,Y+10);ctx.fill()}
function drawTunnel(){const t=SCEN.find(s=>s.k==='tunnel');if(!t)return;const a=t.x,b=t.b;if(cam.x-W*.36/cam.z>b+5||cam.x+W*.64/cam.z<a-5)return;
  ctx.save();const xs=[];for(let x=a;x<=b;x+=2)xs.push(x);
  ctx.beginPath();xs.forEach((x,i)=>{const p=[sx(x),sy(hAt(x)+7.5)];i?ctx.lineTo(...p):ctx.moveTo(...p)});for(let i=xs.length-1;i>=0;i--)ctx.lineTo(sx(xs[i]),sy(hAt(xs[i])+9.5));ctx.closePath();ctx.fillStyle='#8f969b';ctx.fill();
  ctx.beginPath();xs.forEach((x,i)=>{const p=[sx(x),sy(hAt(x)+7.5)];i?ctx.lineTo(...p):ctx.moveTo(...p)});for(let i=xs.length-1;i>=0;i--)ctx.lineTo(sx(xs[i]),sy(hAt(xs[i])-1.2));ctx.closePath();ctx.fillStyle='rgba(20,24,28,.38)';ctx.fill();
  for(let x=a+8;x<b;x+=16){const fl=Math.sin(x*13.1+rt*9)>.85?.2:1;circ(sx(x),sy(hAt(x)+7.1),.35*cam.z,'rgba(245,166,35,'+fl+')')}
  for(const x of[a,b]){rr(sx(x)-.8*cam.z,sy(hAt(x)+10),1.6*cam.z,11.2*cam.z,2,'#9aa1a6')}
  ctx.restore()}
function drawRails(){const x0=cam.x-W*.36/cam.z-4,x1=cam.x+W*.64/cam.z+4;for(let x=Math.ceil(x0/4)*4;x<x1;x+=4){const z=zoneAt(Math.max(0,x));if(!ZONES[z].rail||inGap(x)||RAMPS.some(p=>x>p.a-4&&x<p.b+3))continue;
    const X=sx(x),Y=sy(hAt(x)-.1);ctx.fillStyle='#d9dde0';ctx.fillRect(X-.08*cam.z,Y-.55*cam.z,.16*cam.z,.6*cam.z)}
  ctx.strokeStyle='#eef1f3';ctx.lineWidth=Math.max(1,.12*cam.z);ctx.beginPath();let on=false;for(let x=x0;x<x1;x+=1){const z=zoneAt(Math.max(0,x)),ok=ZONES[z].rail&&!inGap(x)&&!RAMPS.some(p=>x>p.a-4&&x<p.b+3);
    if(ok){const p=[sx(x),sy(hAt(x)+.38)];on?ctx.lineTo(...p):ctx.moveTo(...p);on=true}else on=false}ctx.stroke()}

/* trucks, cars, props */
function wheel(x,y,r,spin){circ(x,y,r,'#1c1f22');circ(x,y,r*.56,'#c9ced3');circ(x,y,r*.22,PAL.asphalt);ctx.strokeStyle=PAL.asphalt;ctx.lineWidth=r*.12;ctx.beginPath();for(let i=0;i<3;i++){const a=spin+i*TAU/3;ctx.moveTo(x+Math.cos(a)*r*.25,y+Math.sin(a)*r*.25);ctx.lineTo(x+Math.cos(a)*r*.52,y+Math.sin(a)*r*.52)}ctx.stroke()}
function cabWindow(x,y,w,h,dusty){rr(x,y,w,h,Math.min(w,h)*.2,'#bfe6f7');ctx.fillStyle='rgba(255,255,255,.5)';ctx.fillRect(x+w*.12,y+h*.12,w*.12,h*.7);if(dusty){const s=Math.min(w,h)*.26;dustyFace(x+w*.55,y+h*.55,s)}}
function drawTruckShape(T,t,o){// local coords: meters, y down positive, origin = COM
  o=o||{};const hl=T.len/2,yb=-(t?t.yb:o.yb),yt=-(t?t.yt:o.yt),h=yb-yt,dmg=t?t.dmg:0,dusty=!(run&&run.ejected)&&!o.noDusty,cargo=t?t.cargo:(T.cargo?T.cargo.n:0);
  const body=(x,y,w,hh,c,r)=>rr(x,y,w,hh,r==null?Math.min(.35,hh*.3):r,c);
  switch(T.id){
   case'rustbucket':case'dunehopper':{const c=T.id==='rustbucket'?'#d08a2e':PAL.mint,cd=T.id==='rustbucket'?'#a8691f':'#2fb57c';
     body(-hl,yb-1.05,hl*2,1.05,cd,.3);body(-hl+.05,yb-1.0,2.6,.85,c,.2);body(-.25,yt,1.8,h,c,.35);body(1.4,yb-1.05,hl-1.4,1.05,c,.35);cabWindow(.0,yt+.18,1.25,h-1.25,dusty);
     rr(hl-.18,yb-.85,.22,.4,.08,PAL.white);rr(hl-.3,yb-.55,.32,.35,.08,PAL.ink);rr(-hl-.1,yb-.45,.4,.25,.08,'#8b9196');rr(hl-.15,yb-.45,.35,.25,.08,'#8b9196');
     if(T.id==='rustbucket'){circ(-1.5,yb-.55,.18,'#8a4e1c');circ(2,yb-.7,.14,'#8a4e1c');circ(-.7,yb-.3,.12,'#8a4e1c')}
     else{ctx.strokeStyle=PAL.ink;ctx.lineWidth=.14;ctx.beginPath();ctx.moveTo(-2.2,yb-.95);ctx.lineTo(-1.8,yt+.1);ctx.lineTo(-.4,yt+.1);ctx.stroke();rr(-.1,yt-.22,1.5,.22,.08,PAL.ink);for(let i=0;i<4;i++)circ(.15+i*.37,yt-.11,.07,PAL.amber)}break}
   case'mule':body(-hl,yt,hl*2-1.7,h-.25,PAL.white,.25);ctx.fillStyle=PAL.green;ctx.fillRect(-hl,yt+h*.55,hl*2-1.7,.35);body(hl-1.85,yt+h*.25,1.85,h*.75,PAL.white,.4);cabWindow(hl-1.6,yt+h*.32,1.1,h*.3,dusty);
     rr(hl-.18,yb-.65,.22,.32,.08,PAL.amber);rr(-hl-.05,yb-.35,hl*2+.1,.25,.1,'#8b9196');for(let i=0;i<cargo&&i<8;i++){}break;
   case'gravelgus':{const bx=-hl,bw=hl*2-2.3;poly([bx,yt+.6,bx+bw,yt+.6,bx+bw-.3,yb-.45,bx+.4,yb-.45],PAL.amber);ctx.fillStyle=PAL.amberD;ctx.fillRect(bx+.4,yt+1.3,bw-.8,.18);
     for(let i=0;i<Math.min(cargo,14);i++)circ(bx+.5+(i%7)*(bw-1)/6,yt+.55-(i>6?.3:0),.34,i%2?'#9a948b':'#7f7a72');
     body(hl-2.25,yt+.15,2.25,h-.15,PAL.asphalt,.4);cabWindow(hl-1.85,yt+.4,1.25,h*.32,dusty);rr(hl-2.25,yt+.15,2.25,.25,.1,PAL.amber);rr(hl-.2,yb-.8,.22,.32,.08,PAL.white);rr(-hl,yb-.4,hl*2,.3,.1,'#55595e');break}
   case'ladderblaze':body(-hl,yt+.7,hl*2,h-.7,PAL.red,.35);body(hl-2.6,yt,2.6,h,PAL.red,.45);cabWindow(hl-2.2,yt+.25,1.5,h*.35,dusty);ctx.fillStyle='rgba(255,255,255,.85)';ctx.fillRect(-hl,yb-.95,hl*2,.16);
     ctx.strokeStyle='#e9eef0';ctx.lineWidth=.12;ctx.strokeRect(-hl-.6,yt+.2,hl*2-1.4,.45);ctx.beginPath();for(let x=-hl-.4;x<hl-2;x+=.55){ctx.moveTo(x,yt+.2);ctx.lineTo(x,yt+.65)}ctx.stroke();
     rr(hl-2.2,yt-.25,1.4,.25,.08,PAL.ink);circ(hl-1.9,yt-.12,.1,run&&Math.sin(rt*12)>0?PAL.red:PAL.white);circ(hl-1.2,yt-.12,.1,run&&Math.sin(rt*12)<0?PAL.red:PAL.white);
     for(let i=0;i<Math.min(cargo,6);i++)circ(-hl+1+i*.9,yb-1.6,.32,PAL.amber);rr(hl-.15,yb-.8,.2,.3,.08,PAL.white);break;
   case'roadrunner':case'nightowl':{const ow=T.id==='nightowl',cabL=ow?5.4:4.1,tl=hl*2-cabL-.5,cc=ow?PAL.asphalt:PAL.green;
     if(ow){body(-hl,yt,tl,h-.85,PAL.green,.2);ctx.fillStyle=PAL.greenD;for(let x=-hl+.6;x<-hl+tl-.3;x+=.7)ctx.fillRect(x,yt+.2,.16,h-1.25)}
     else{body(-hl,yt,tl,h-.85,PAL.white,.25);ctx.fillStyle=PAL.sky;ctx.fillRect(-hl,yt+h*.45,tl,.3)}
     stripes(-hl,yb-1.25,.5,.6,.15);rr(-hl,yb-.65,tl,.3,.1,'#55595e');
     const cx=hl-cabL;body(cx,yt+(ow?.35:.8),cabL,h-(ow?.35:.8),cc,.5);if(ow){rr(cx+.3,yt+.75,1.6,1,.2,PAL.sky)}cabWindow(hl-1.9,yt+(ow?1.1:1.2),1.3,h*.28,dusty);
     rr(cx,yb-.85,cabL,.3,.1,ow?PAL.sky:PAL.amber);rr(hl-.2,yb-.9,.22,.35,.08,PAL.white);rr(cx-.25,yt+(ow?.1:.5),.22,1.6,.08,'#b9c0c6');
     if(cargo>0&&!ow){}break}
  }
  // damage marks
  if(dmg>25){ctx.fillStyle='rgba(20,24,28,.32)';const n=Math.floor(dmg/25);for(let i=0;i<n;i++){const px=-hl*.8+((i*1.7)%(hl*1.6)),py=yt+h*(.3+(i%2)*.35);ctx.beginPath();ctx.ellipse(px,py,.45,.25,i,0,TAU);ctx.fill()}}
  if(t&&t.wreck){ctx.fillStyle='rgba(20,24,28,.35)';ctx.fillRect(-hl,yt,hl*2,h)}}
function drawTruck(t,lane){const T=t.T,X=sx(t.x),Y=sy(t.y+lane*.55),z=cam.z;ctx.save();ctx.translate(X,Y);ctx.rotate(-t.a);ctx.scale(z,z);
  if(lane>.01){ctx.globalAlpha=1}
  drawTruckShape(T,t);
  if(!t.wreck)for(const w of t.wheels)wheel(w.lx,-w.ly,t.r,-w.spin);
  ctx.restore();
  if(t.boostFx){const[x,y]=wpos(t,-t.hl-.3,t.yb+.5);circ(sx(x),sy(y+lane*.55),(.45+Math.random()*.2)*z,PAL.amber)}}
function drawCar(c,lane){const z=cam.z,X=sx(c.x),Y=sy((c.hit?c.y:c.y)+lane*.55);ctx.save();ctx.translate(X,Y);ctx.rotate(c.hit?-c.a:-Math.atan(slopeAt(c.x)));ctx.scale(-z,z);
  const L=c.len/2,h=c.h,yo=c.hit?h*.4:0;ctx.translate(0,yo);
  if(c.k==='bus'){rr(-L,-h-.35,L*2,h,.5,c.c);ctx.fillStyle=PAL.ink;ctx.fillRect(-L,-h*.55-.35,L*2,.25);for(let x=-L+1;x<L-1.5;x+=1.6)rr(x,-h-.1,1.2,.8,.15,'#bfe6f7');rr(L-1.3,-h-.1,1,1.2,.15,'#bfe6f7')}
  else if(c.k==='van'){rr(-L,-h-.35,L*2,h,.45,c.c);rr(L-1.4,-h,1.1,.8,.2,'#bfe6f7');ctx.fillStyle=PAL.red;ctx.fillRect(-L,-h*.5-.35,L*2-1.5,.22)}
  else{rr(-L,-.95-.35,L*2,.95,.35,c.c);poly([-L*.55,-.95-.35,L*.25,-.95-.35,L*.05,-h-.35,-L*.4,-h-.35],c.c);poly([-L*.45,-1.32,L*.12,-1.32,-.05,-h-.25,-L*.33,-h-.25],'#bfe6f7');rr(L-.25,-.9,.25,.25,.08,PAL.white)}
  const wr=c.k==='bus'?.55:.38;for(const wx of c.k==='bus'?[-L+1.6,L-1.8]:[-L*.62,L*.62])wheel(wx,-wr,wr,c.hit?0:rt*c.v*2);
  ctx.restore()}
function drawProp(p){const P=PROP[p.k],X=sx(p.x),Y=sy(hAt(p.x)+.2),z=cam.z,w=P.w*z,h=P.h*z;
  switch(p.k){
   case'cone':poly([X-w/2,Y,X+w/2,Y,X+w*.12,Y-h,X-w*.12,Y-h],PAL.amber);ctx.fillStyle=PAL.white;ctx.fillRect(X-w*.3,Y-h*.55,w*.6,h*.14);break;
   case'mailbox':ctx.fillStyle='#6b4a33';ctx.fillRect(X-.07*z,Y-h*.6,.14*z,h*.6);rr(X-w/2,Y-h,w,h*.42,w*.3,PAL.sky);ctx.fillStyle=PAL.red;ctx.fillRect(X+w*.3,Y-h*1.05,.08*z,h*.25);break;
   case'fence':ctx.fillStyle='#b07a45';for(let i=0;i<4;i++)ctx.fillRect(X-w/2+i*w/3-.08*z,Y-h,.16*z,h);ctx.fillRect(X-w/2,Y-h*.8,w,.18*z);ctx.fillRect(X-w/2,Y-h*.4,w,.18*z);break;
   case'box':rr(X-w/2,Y-h,w,h,.08*z,'#c99a5c');ctx.strokeStyle='#9b7440';ctx.lineWidth=.08*z;ctx.strokeRect(X-w/2+.1*z,Y-h+.1*z,w-.2*z,h-.2*z);break;
   case'sign':ctx.fillStyle='#8b9196';ctx.fillRect(X-.06*z,Y-h,.12*z,h);circ(X,Y-h,.4*z,PAL.white);circ(X,Y-h,.32*z,PAL.red);break;
   case'rock':rr(X-w/2,Y-h,w,h,h*.45,'#8c857c');rr(X-w*.3,Y-h,w*.4,h*.35,h*.2,'#a39c92');break;
   case'logs':for(let i=0;i<3;i++)rr(X-w/2,Y-(i+1)*h/3,w,h/3-.05*z,h/6,i%2?'#a0663a':'#8b5631');for(let i=0;i<3;i++)circ(X+w/2,Y-(i+.5)*h/3,h/7,'#d9a86e');break;
   case'barrel':rr(X-w/2,Y-h,w,h,.18*z,PAL.red);ctx.fillStyle=PAL.amber;ctx.fillRect(X-w/2,Y-h*.7,w,h*.12);ctx.fillRect(X-w/2,Y-h*.35,w,h*.12);break;
   case'hydrant':rr(X-w/2,Y-h,w,h,w*.4,PAL.red);rr(X-w*.75,Y-h*.6,w*1.5,h*.18,2,PAL.red);break;
   case'container':rr(X-w/2,Y-h,w,h,.1*z,p.x%3<1.5?PAL.green:PAL.red);ctx.fillStyle='rgba(0,0,0,.15)';for(let i=1;i<10;i++)ctx.fillRect(X-w/2+i*w/10,Y-h,.1*z,h);break;
  }}
function drawDebris(d){const z=cam.z,X=sx(d.x),Y=sy(d.y);if(X<-50||X>W+50)return;ctx.save();ctx.translate(X,Y);ctx.rotate(-d.a);const s=d.s*z;
  switch(d.k){case'wheel':wheel(0,0,s,0);break;case'panel':rr(-s,-s*.35,s*2,s*.7,s*.15,run?run.T&&truckColor(run.T):PAL.amber);break;
   case'rock':circ(0,0,s,'#8f8980');break;case'box':rr(-s/2,-s/2,s,s,s*.1,'#c99a5c');break;case'crate':rr(-s/2,-s/2,s,s,s*.1,'#c49253');ctx.strokeStyle='#8f6a37';ctx.lineWidth=s*.12;ctx.strokeRect(-s*.4,-s*.4,s*.8,s*.8);break;
   case'hose':circ(0,0,s*.6,PAL.amber);circ(0,0,s*.25,PAL.amberD);break;case'container':rr(-s*1.25,-s*.55,s*2.5,s*1.1,s*.05,PAL.green);break;
   default:rr(-s/2,-s/2,s,s,s*.2,d.c||'#999')}ctx.restore()}
function truckColor(T){return{rustbucket:'#d08a2e',dunehopper:PAL.mint,mule:PAL.white,gravelgus:PAL.amber,ladderblaze:PAL.red,roadrunner:PAL.green,nightowl:PAL.asphalt}[T.id]}
function drawDusty(d){const z=cam.z,X=sx(d.x),Y=sy(d.y);ctx.save();ctx.translate(X,Y);ctx.rotate(-d.a);ctx.scale(z,z);const f=Math.sin(d.t*18)*.6;
  ctx.strokeStyle=PAL.white;ctx.lineCap='round';ctx.lineWidth=.22;ctx.beginPath();ctx.moveTo(0,-.1);ctx.lineTo(Math.cos(1+f)*.6,-.1-Math.sin(1+f)*.6);ctx.moveTo(0,-.1);ctx.lineTo(-Math.cos(1-f)*.6,-.1-Math.sin(1-f)*.6);
  ctx.moveTo(0,.35);ctx.lineTo(.3+f*.2,.85);ctx.moveTo(0,.35);ctx.lineTo(-.3-f*.2,.85);ctx.stroke();rr(-.25,-.3,.5,.75,.2,PAL.white);circ(0,.05,.12,PAL.asphalt);dustyFace(0,-.55,.26);ctx.restore()}
function drawParts(){for(const p of parts){const a=clamp(p.l/p.m,0,1);ctx.globalAlpha=a;circ(sx(p.x),sy(p.y),p.s*cam.z*(1.4-a*.4),p.c)}ctx.globalAlpha=1}

function drawWorld(){drawSky();
  if(run||screen!=='run'){}
  drawScenery();drawGround();
  const t=run&&run.truck,x0=cam.x-W*.36/cam.z-20,x1=cam.x+W*.64/cam.z+20;
  // back lane first
  if(run){for(const c of run.traffic)if(c.x>x0&&c.x<x1&&c.laneT>=.5)drawCar(c,c.laneT);if(t&&t.laneT>=.5)drawTruck(t,t.laneT)}
  if(run)for(const p of run.props)if(!p.hit&&p.x>x0&&p.x<x1)drawProp(p);
  if(!run&&(screen==='depot'||screen==='garage'||screen==='settings')){const T=pickT();homeTruck=homeTruck&&homeTruck.T===T?homeTruck:makeTruck(T,24);drawTruck(homeTruck,0);drawGate()}
  if(run){for(const c of run.traffic)if(c.x>x0&&c.x<x1&&c.laneT<.5)drawCar(c,c.laneT);if(t&&t.laneT<.5)drawTruck(t,t.laneT)}
  for(const d of debs)drawDebris(d);if(run&&run.dusty)drawDusty(run.dusty);
  drawParts();drawRails();drawTunnel();drawSea()}
let homeTruck=null;
function drawGate(){const z=cam.z,X=sx(36+pickT().len*.3),Y=sy(hAt(36+pickT().len*.3)+.95);ctx.fillStyle=PAL.amber;ctx.fillRect(X-.2*z,Y-2.2*z,.4*z,2.2*z);ctx.save();ctx.translate(X,Y-2*z);ctx.rotate(-1.2);stripes(0,-.18*z,6*z,.36*z,.4*z);ctx.restore()}

/* ---------- HUD ---------- */
function hudBtn(id,x,y,w,h,label,o){o=o||{};const on=held[id];ctx.save();ctx.globalAlpha=o.a||.9;rr(x,y+3,w,h,h*.3,'rgba(0,0,0,.25)');rr(x,y,w,h,h*.3,on?PAL.white:o.c||'rgba(21,24,27,.62)');
  ctx.globalAlpha=1;if(o.ring){ctx.lineWidth=3;ctx.strokeStyle=o.ring;ctx.stroke()}
  if(o.icon)o.icon(x+w/2,y+h/2,Math.min(w,h)*.3,on?PAL.ink:PAL.white);else fitTxt(label,x+w/2,y+h/2+1,o.size||h*.32,w-8,on?PAL.ink:(o.ink||PAL.white),'center',0);
  if(o.key&&!touchUI)txt(o.key,x+w/2,y+h+10,11,PAL.white,'center',undefined,1);ctx.restore();reg(id,x,y,w,h,null,{hold:o.hold})}
const tri=(dir)=>(x,y,s,c)=>{ctx.fillStyle=c;ctx.beginPath();if(dir==='l'){ctx.moveTo(x-s,y);ctx.lineTo(x+s*.7,y-s);ctx.lineTo(x+s*.7,y+s)}else if(dir==='r'){ctx.moveTo(x+s,y);ctx.lineTo(x-s*.7,y-s);ctx.lineTo(x-s*.7,y+s)}else if(dir==='u'){ctx.moveTo(x,y-s);ctx.lineTo(x-s,y+s*.7);ctx.lineTo(x+s,y+s*.7)}else{ctx.moveTo(x,y+s);ctx.lineTo(x-s,y-s*.7);ctx.lineTo(x+s,y-s*.7)}ctx.closePath();ctx.fill()};
function drawHUD(){uiScreen();const t=run.truck,u=U,sp=Math.hypot(t.vx,t.vy),m=12*u;
  // top left: pause and total cash
  hudBtn('pause',m,m,40*u,40*u,'',{icon:(x,y,s,c)=>{ctx.fillStyle=c;ctx.fillRect(x-s*.7,y-s,s*.5,s*2);ctx.fillRect(x+s*.2,y-s,s*.5,s*2)}});bts[bts.length-1].cb=()=>{if(!run.over)paused=true};
  if(W>=560)cashPill(m+48*u,m+2*u,S.cash,18*u);
  // damage panel
  const dy=m+50*u;rr(m,dy,128*u,40*u,10*u,'rgba(21,24,27,.62)');ctx.save();ctx.translate(m+26*u,dy+21*u);const k=u*3.4/t.T.len*5.4;ctx.scale(k,k);
  ctx.globalAlpha=.95;rr(-3,-2.2,6,1.6,.5,t.dmg>66?PAL.red:t.dmg>33?PAL.amber:PAL.mint);rr(-.6,-3.4,2.4,1.4,.4,t.dmg>66?PAL.red:t.dmg>33?PAL.amber:PAL.mint);circ(-1.8,-.5,.6,PAL.white);circ(1.8,-.5,.6,PAL.white);ctx.restore();
  txt(Math.round(t.dmg)+'%',m+56*u,dy+14*u,15*u,t.dmg>66?PAL.red:PAL.white,'left');rr(m+56*u,dy+26*u,62*u,6*u,3*u,'rgba(255,255,255,.2)');rr(m+56*u,dy+26*u,62*u*t.dmg/100,6*u,3*u,PAL.red);
  if(run.dusty)txt('Dusty '+run.dusty.bumps+' bumps',m,dy+54*u,12*u,PAL.amber,'left',undefined,1);
  // top center: zone sign, progress, combo
  const Z=ZONES[run.zone];ctx.font=Math.round(17*u)+'px '+FONT;const zw=Math.max(150*u,ctx.measureText(Z.n.toUpperCase()).width+86*u),zx=W/2-zw/2;
  rr(zx,m,zw,34*u,7*u,PAL.white);rr(zx+3*u,m+3*u,zw-6*u,28*u,5*u,PAL.green);txt(Z.n.toUpperCase(),W/2-14*u,m+17*u,17*u,PAL.white,'center',0);txt('x'+Z.m.toFixed(1),zx+zw-24*u,m+17*u,13*u,PAL.amber,'center',0);
  const pw=Math.min(W*.42,300*u),px=W/2-pw/2,py=m+40*u;rr(px,py,pw,6*u,3*u,'rgba(21,24,27,.45)');for(const zz of ZONES)ctx.fillStyle='rgba(255,255,255,.7)',ctx.fillRect(px+pw*zz.a/L_END,py-2*u,2*u,10*u);
  const f=clamp((t.x)/L_END,0,1);rr(px,py,pw*f,6*u,3*u,PAL.amber);circ(px+pw*f,py+3*u,6*u,PAL.white);
  const cy=py+38*u;if(run.combo.n>0||S.tut===4){const cx=comboX(),R=24*u;circ(W/2,cy,R,'rgba(21,24,27,.7)');ctx.lineWidth=5*u;ctx.strokeStyle=cx>=4?PAL.red:cx>=3?PAL.amber:cx>=2?PAL.mint:PAL.white;ctx.beginPath();ctx.arc(W/2,cy,R-3*u,-Math.PI/2,-Math.PI/2+TAU*clamp(run.combo.t/2.5,0,1));ctx.stroke();
    txt('x'+cx.toFixed(2).replace(/0$/,''),W/2,cy+1,16*u,PAL.white);reg('combo',W/2-R,cy-R,R*2,R*2,null,{quiet:1})}
  // top right: distance and run cash
  txt(num(run.dist)+' m',W-m,m+14*u,20*u,PAL.white,'right');txt(money(run.total),W-m,m+40*u,24*u,PAL.mint,'right');
  // speedometer
  const sr=40*u,scx=W-m-sr-(touchUI?0:0),scy=touchUI?H-m-150*u-sr*.4:H-m-sr*.5-14*u;
  ctx.save();ctx.beginPath();ctx.arc(scx,scy,sr,Math.PI,0);ctx.lineTo(scx+sr,scy+6*u);ctx.lineTo(scx-sr,scy+6*u);ctx.closePath();ctx.fillStyle=PAL.white;ctx.fill();
  ctx.beginPath();ctx.arc(scx,scy,sr-3*u,Math.PI,0);ctx.lineTo(scx+sr-3*u,scy+3*u);ctx.lineTo(scx-sr+3*u,scy+3*u);ctx.closePath();ctx.fillStyle=PAL.green;ctx.fill();
  const va=Math.PI+clamp(sp/55,0,1)*Math.PI;ctx.strokeStyle=PAL.amber;ctx.lineWidth=3*u;ctx.beginPath();ctx.moveTo(scx,scy);ctx.lineTo(scx+Math.cos(va)*(sr-8*u),scy+Math.sin(va)*(sr-8*u));ctx.stroke();ctx.restore();
  txt(spd(sp).split(' ')[0],scx,scy-12*u,17*u,PAL.white,'center',0);txt(S.set.mph?'mph':'km/h',scx,scy-1*u,10*u,PAL.white,'center',0,1);
  const nw=sr*2;rr(scx-sr,scy+10*u,nw,7*u,3.5*u,'rgba(21,24,27,.55)');rr(scx-sr,scy+10*u,nw*t.nitro/t.tank,7*u,3.5*u,PAL.amber);
  // controls
  const live=run.phase==='go'&&!run.over&&!run.ejected&&!t.wreck;
  if(touchUI){const b=Math.min(72*u,W*.17),g=10*u,by=H-m-b;
    hudBtn('brake',m,by,b,b,'',{hold:1,icon:tri('l')});hudBtn('gas',m+b+g,by,b,b,'',{hold:1,icon:tri('r')});
    hudBtn('up',m+b*.5+g*.5,by-b*.75-g,b*.72,b*.62,'',{icon:tri('u')});hudBtn('dn',m+b*.5+g*.5+b*.72+g,by-b*.75-g,b*.72,b*.62,'',{icon:tri('d')});
    const nb=b*1.05;hudBtn('nitro',W-m-nb,by-b*.05,nb,nb,'NITRO',{hold:1,c:'rgba(245,166,35,.85)',ink:PAL.ink,size:16*u});
    hudBtn('horn',W-m-nb-g-b*.8,by+b*.2,b*.8,b*.8,'HORN',{size:13*u});hudBtn('eject',W-m-nb-g-b*.8,by-b*.75,b*.8,b*.62,'EJECT',{size:13*u,c:'rgba(231,76,60,.75)'});
  }else{const cw=Math.min(58*u,(W-2*m)/7.6),ch=34*u,y=H-m-ch-12*u;let x=m;const chip=(id,l,k,w,hold,c)=>{hudBtn(id,x,y,w,ch,l,{key:k,hold,size:13*u,c});x+=w+6*u};
    chip('brake','◀ LEAN','A',cw,1);chip('gas','LEAN ▶','D',cw,1);chip('up','LANE ▲','W',cw);chip('dn','LANE ▼','S',cw);chip('nitro','NITRO','Shift',cw,1,'rgba(245,166,35,.85)');chip('horn','HORN','H',cw);chip('eject','EJECT','E',cw,0,'rgba(231,76,60,.75)')}
  if(live&&sp<11&&run.time>6.5){const w=120*u,h=44*u,x=W/2-w/2,bb=Math.min(72*u,W*.17),y=touchUI?(W<620?H-m-bb*1.75-30*u-h:H-m-h):H-m-h-56*u;hazardBtn('end',(x),(y),w,h,'END RUN',touchUI?'':'R',()=>press('end'),{size:18*u})}
  // popups and banner
  let yy=H*.4;for(const p of pops){const a=clamp(p.l*2,0,1),s=(1+(1.6-p.l)*.15)*p.big;ctx.globalAlpha=a;txt(p.t,W/2,yy,26*u*s,p.c);if(p.sub)txt(p.sub,W/2,yy+22*u*s,18*u*s,PAL.mint);yy+=(p.sub?50:34)*u*s;ctx.globalAlpha=1}
  if(banner&&banner.l>0){const b=banner,Z=ZONES[b.i],a=clamp(Math.min(b.l,2.4-b.l)*3,0,1),yb=H*.24-(1-a)*30*u;ctx.globalAlpha=a;ctx.font=Math.round(24*u)+'px '+FONT;const w=Math.max(ctx.measureText(Z.n.toUpperCase()).width+60*u,220*u);
    rr(W/2-w/2,yb,w,64*u,10*u,PAL.white);rr(W/2-w/2+4*u,yb+4*u,w-8*u,56*u,8*u,PAL.green);txt('ZONE '+(b.i+1)+': '+Z.n.toUpperCase(),W/2,yb+24*u,22*u,PAL.white,'center',0);txt('x'+Z.m.toFixed(1)+' CASH',W/2,yb+46*u,15*u,PAL.amber,'center',0);ctx.globalAlpha=1}
  if(run.phase==='count'){const n=Math.ceil(run.cd);txt(n>0?String(n):'',W/2,H*.45,90*u,PAL.amber)}
  if(run.flash>0){ctx.fillStyle='rgba(255,255,255,'+run.flash+')';ctx.fillRect(0,0,W,H)}
}

/* ---------- screens ---------- */
function depotUI(){uiScreen();const u=U,m=12*u;
  signBtn('arcade',m,m,104*u,38*u,'‹ Arcade',()=>{location.href='../'},{size:17*u});
  const cw=cashPill(W-m-140*u,m+2*u,S.cash,20*u);
  signBtn('settings',W-m-40*u,m+46*u,40*u,38*u,'',()=>{screen='settings';conf=0});gear(W-m-20*u,m+65*u,10*u);
  uiBox(420,560,1.5);
  // logo
  rr(54,24,312,132,16,'rgba(0,0,0,.28)');rr(50,18,320,132,16,PAL.white);rr(56,24,308,120,12,PAL.green);txt('BRAKES OUT!',210,72,50,PAL.white,'center',0);
  txt('THE MOUNT FREIGHTMORE DOWNHILL',210,112,15,PAL.amber,'center',0);ctx.fillStyle='#8b9196';ctx.fillRect(110,150,10,40);ctx.fillRect(300,150,10,40);
  const T=pickT();hazardBtn('drive',85,380,250,86,'DRIVE',T.name+' · Summit Depot',()=>{if(S.tut===10){tutNext()}if(S.tut===0)tutNext();startRun()},{size:40});
  signBtn('garage',85,478,250,52,'GARAGE',openGarage,{size:24});
  const b=S.best;if(b.dist>0)txt('Farthest '+num(b.dist)+' m  ·  Best run '+money(b.pay),210,546,14,PAL.white,'center',undefined,1);
}
function gear(x,y,r){ctx.save();ctx.translate(x,y);ctx.fillStyle=PAL.white;for(let i=0;i<8;i++){ctx.rotate(TAU/8);ctx.fillRect(-r*.22,-r*1.25,r*.44,r*.6)}circ(0,0,r*.9,PAL.white);circ(0,0,r*.4,PAL.green);ctx.restore()}
function openGarage(){gsel=S.sel;screen='garage';if(S.tut===7)tutNext()}
function closeGarage(){screen='depot';if(S.tut===9)tutNext()}
function gstep(d){const i=TRUCKS.findIndex(t=>t.id===gsel);gsel=TRUCKS[(i+d+TRUCKS.length)%TRUCKS.length].id}
function garageUI(){uiScreen();ctx.fillStyle='rgba(21,24,27,.45)';ctx.fillRect(0,0,W,H);const land=W>H*1.1;const vw=land?780:400,vh=land?430:760;uiBox(vw,vh,1.5);
  signPanel(0,0,vw,vh,'GARAGE');closeX('close',vw-50,10,closeGarage);cashPill(16,12,S.cash,18);
  const T=tById(gsel),idx=TRUCKS.indexOf(T),own=!!S.owned[T.id],locked=T.need!=null&&(S.reach||0)<T.need;
  const pw=land?370:368,px=16,py=56;rr(px,py,pw,land?356:330,10,'rgba(0,0,0,.18)');
  txt(T.name.toUpperCase(),px+pw/2,py+24,26,PAL.white);txt('Truck '+(idx+1)+' of '+TRUCKS.length+'  ·  x'+T.cash+' cash',px+pw/2,py+48,13,PAL.amber,'center',0,1);
  // preview
  ctx.save();ctx.beginPath();ctx.rect(px+6,py+60,pw-12,120);ctx.clip();const sc=Math.min(26,(pw-110)/T.len);ctx.translate(px+pw/2,py+150);ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(0,18,T.len*sc*.55,6,0,0,TAU);ctx.fill();
  const r0=T.r,yb0=r0*.45,comY=yb0+T.h*.36;ctx.translate(0,-(comY-r0)*sc+12);ctx.scale(sc,sc);if(locked||!own)ctx.globalAlpha=own?1:.92;
  drawTruckShape(T,null,{yb:yb0-comY,yt:yb0+T.h-comY,noDusty:!own});for(const ax of T.axles)wheel(ax,comY,r0,rt*.8);ctx.restore();
  signBtn('prev',px+6,py+100,36,48,'‹',()=>gstep(-1),{size:28});signBtn('next',px+pw-42,py+100,36,48,'›',()=>gstep(1),{size:28});
  txt(T.desc,px+pw/2,py+196,13,PAL.white,'center',0,1);
  statBar(px+20,py+212,pw-40,'Speed',T.stats[0]);statBar(px+20,py+232,pw-40,'Strength',T.stats[1]);statBar(px+20,py+252,pw-40,'Weight',T.stats[2]);
  const ay=py+(land?286:272);
  if(own){const cur=S.sel===T.id;hazardBtn('pick',px+20,ay,pw-40,54,cur?'DRIVING THIS':'PICK TRUCK','',()=>{if(!cur){S.sel=T.id;save();SFX.buy();homeTruck=null}},{off:cur,size:22})}
  else if(locked)hazardBtn('buy',px+20,ay,pw-40,54,'LOCKED','Reach '+ZONES[T.need].n+' first',null,{off:1,size:22});
  else{const can=S.cash>=T.price;hazardBtn('buy',px+20,ay,pw-40,54,'BUY '+money(T.price),can?'':'Need '+money(T.price-S.cash)+' more',()=>{if(S.cash>=T.price){S.cash-=T.price;S.owned[T.id]=1;S.sel=T.id;save();SFX.cash();homeTruck=null;toast={t:T.name+' is yours!',l:2}}},{off:!can,size:22})}
  // upgrades
  const ux=land?px+pw+14:16,uy=land?56:py+346,uw=land?vw-ux-16:368,cols=land?2:2,tw=(uw-(cols-1)*10)/cols,th=land?104:116;
  txt(own?'UPGRADES':'UPGRADES (BUY THE TRUCK FIRST)',ux+uw/2,uy+12,16,PAL.white,'center',0);
  const L=lv(T.id);UPS.forEach((up,i)=>{const cx=ux+(i%cols)*(tw+10),cy=uy+28+Math.floor(i/cols)*(th+8),l=L[i],max=l>=10,pr=max?0:upPrice(T,i,l),can=own&&!max&&S.cash>=pr;
    rr(cx,cy,tw,th,10,'rgba(0,0,0,.22)');txt(up.n,cx+12,cy+18,17,PAL.white,'left',0);txt(up.d,cx+12,cy+38,12,'#cfeee2','left',0,1);
    for(let k=0;k<10;k++)rr(cx+12+k*(tw-24)/10,cy+50,(tw-24)/10-3,8,3,k<l?PAL.amber:'rgba(255,255,255,.22)');
    hazardBtn('up'+i,cx+10,cy+64,tw-20,th-74,max?'MAX':money(pr),'',()=>{if(!own)return;const p=upPrice(T,i,L[i]);if(L[i]<10&&S.cash>=p){S.cash-=p;L[i]++;save();SFX.buy();if(S.tut===8)tutNext()}else SFX.no()},{off:!can,size:Math.min(20,(th-74)*.5)})});
}
function resultsUI(){uiScreen();ctx.fillStyle='rgba(21,24,27,.55)';ctx.fillRect(0,0,W,H);const r=res;const vh=150+r.lines.length*26+r.mults.length*24+150;uiBox(420,vh,1.4);
  signPanel(0,0,420,vh,r.reason.toUpperCase());let y=58;const per=.16;let tsum=0;
  r.lines.forEach((l,i)=>{const show=clamp((r.t-i*per)/per,0,1);if(show<=0)return;ctx.globalAlpha=show;txt(l.n,24,y,17,PAL.white,'left',0);if(l.c)txt(l.c,214,y,12,'#cfeee2','center',0,1);txt(money(l.v*show),396,y,18,PAL.mint,'right',0);ctx.globalAlpha=1;y+=26;tsum+=l.v});
  y+=6;const t2=r.t-r.lines.length*per;ctx.fillStyle='rgba(255,255,255,.4)';ctx.fillRect(24,y-12,372,2);
  if(t2>0){txt('Subtotal',24,y+4,16,PAL.white,'left',0);txt(money(r.sub),396,y+4,18,PAL.white,'right',0);y+=26;
    r.mults.forEach((mm,i)=>{const s=clamp((t2-.2-i*.25)/.25,0,1);if(s<=0)return;ctx.globalAlpha=s;txt(mm[0],24,y+4,16,PAL.amber,'left',0);txt('x'+(+mm[1].toFixed(2)),396,y+4,18,PAL.amber,'right',0);ctx.globalAlpha=1;y+=24})}
  const t3=t2-.3-r.mults.length*.25;const tot=t3>0?r.total*clamp(t3/.7,0,1):0;
  rr(24,y+14,372,58,10,'rgba(0,0,0,.25)');txt('TOTAL',44,y+43,22,PAL.white,'left',0);txt(money(tot),380,y+43,32,PAL.mint,'right',0);
  if(t3>.7&&!r.done){r.done=true;SFX.cash()}
  if(r.done&&r.newBest.length)txt('New record: '+r.newBest.join(' and '),210,y+88,14,PAL.amber,'center',0,1);
  const by=vh-70;hazardBtn('collect',24,by,S.tut<99?372:220,54,'COLLECT','',()=>{if(!r.done){r.t=99;return}collect(false)},{size:24});
  if(S.tut>=99)signBtn('again',254,by,142,54,'GO AGAIN',()=>{if(!r.done){r.t=99;return}collect(true)},{size:20});
}
function settingsUI(){uiScreen();ctx.fillStyle='rgba(21,24,27,.45)';ctx.fillRect(0,0,W,H);uiBox(380,430,1.4);signPanel(0,0,380,430,'SETTINGS');closeX('close',330,10,()=>{screen='depot'});
  const row=(y,label,val,cb)=>{txt(label,24,y+22,17,PAL.white,'left',0);signBtn('s'+y,240,y,116,44,val,cb,{size:17,col:PAL.greenD})};
  row(64,'Sound',S.set.snd?'On':'Off',()=>{S.set.snd=S.set.snd?0:1;save();auInit()});
  row(118,'Camera shake',S.set.shake?'On':'Off',()=>{S.set.shake=S.set.shake?0:1;save()});
  row(172,'Speed units',S.set.mph?'mph':'km/h',()=>{S.set.mph=S.set.mph?0:1;save()});
  row(226,'Auto eject Dusty',S.set.auto===0?'Off':'On',()=>{S.set.auto=S.set.auto===0?1:0;save()});
  signBtn('replay',24,288,332,44,'Replay tutorial',()=>{S.tut=0;tutActive=false;save();screen='depot'},{size:18,col:PAL.greenD});
  hazardBtn('reset',24,346,332,54,conf?'TAP AGAIN TO WIPE IT':'RESET PROGRESS','',()=>{if(!conf){conf=1;return}const keep=S.set;S=defSave();S.set=keep;save();conf=0;homeTruck=null;screen='depot';toast={t:'Progress reset',l:2}},{size:18,col:conf?PAL.red:PAL.amber});}
function pauseUI(){uiScreen();ctx.fillStyle='rgba(21,24,27,.55)';ctx.fillRect(0,0,W,H);uiBox(340,300,1.4);signPanel(0,0,340,300,'PAUSED');
  hazardBtn('resume',30,60,280,60,'KEEP DRIVING','',()=>{paused=false},{size:24});
  signBtn('quit',30,136,280,50,'End run and get paid',()=>{paused=false;endRun('Run ended')},{size:18});
  signBtn('arcade2',30,200,280,50,'Back to Pocket Arcade',()=>{location.href='../'},{size:18,col:PAL.greenD})}

/* tutorial overlay */
function unionRect(ids){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,f=0;for(const id of ids){const b=bts.find(q=>q.id===id);if(!b)continue;f=1;x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+b.w);y1=Math.max(y1,b.y+b.h)}return f?{x:x0,y:y0,w:x1-x0,h:y1-y0}:null}
function tutUI(){if(S.tut>=99)return;const s=tutStep();if(!s||s.s!==screen)return;if(s.s==='run'&&!tutActive)return;uiScreen();const u=U,pulse=.5+.5*Math.sin(rt*6),big=tutIdle>20?1.35:1;
  const r=unionRect(s.t);const pad=8*u;
  if(s.s!=='run'&&r){ctx.fillStyle='rgba(10,12,14,.7)';ctx.beginPath();ctx.rect(0,0,W,H);ctx.roundRect(r.x-pad,r.y-pad,r.w+pad*2,r.h+pad*2,12*u);ctx.fill('evenodd')}
  if(r){ctx.lineWidth=(3+pulse*3)*u;ctx.strokeStyle=PAL.amber;ctx.beginPath();ctx.roundRect(r.x-pad,r.y-pad,r.w+pad*2,r.h+pad*2,12*u);ctx.stroke();
    const above=r.y>H*.45,ax=r.x+r.w/2,ay=above?r.y-pad-14*u-pulse*10*u:r.y+r.h+pad+14*u+pulse*10*u,as=16*u*big;ctx.fillStyle=PAL.amber;ctx.beginPath();
    if(above){ctx.moveTo(ax,ay+as);ctx.lineTo(ax-as,ay-as*.2);ctx.lineTo(ax+as,ay-as*.2)}else{ctx.moveTo(ax,ay-as);ctx.lineTo(ax-as,ay+as*.2);ctx.lineTo(ax+as,ay+as*.2)}ctx.fill()}
  // Dusty's bubble
  const say=s.say+(s.kb&&!touchUI?'  ('+s.kb+')':'');ctx.font=Math.round(19*u*big)+'px '+FONT;const tw=Math.min(W-90*u,ctx.measureText(say).width+30*u);
  let by=r?(r.y>H*.45?r.y-pad-110*u:r.y+r.h+pad+50*u):H*.3;if(s.t.includes('combo'))by=r.y+r.h+pad+50*u;by=clamp(by,70*u,H-70*u);const bx=W/2-tw/2+22*u;
  dustyFace(bx-26*u,by+22*u,20*u);rr(bx,by,tw,44*u,14*u,PAL.white);fitTxt(say,bx+tw/2,by+23*u,19*u*big,tw-20*u,PAL.ink,'center',0);
  if(S.tut>=4)signBtn('skip',W-120*u,H*.5-20*u,108*u,36*u,'Skip tutorial',tutSkip,{size:14*u,col:PAL.greenD})}

/* toast */
function toastUI(rdt){if(!toast)return;toast.l-=rdt;if(toast.l<=0){toast=null;return}uiScreen();ctx.globalAlpha=clamp(toast.l*3,0,1);ctx.font=Math.round(20*U)+'px '+FONT;const w=ctx.measureText(toast.t).width+40*U;rr(W/2-w/2,H*.12,w,44*U,12*U,PAL.white);rr(W/2-w/2+3*U,H*.12+3*U,w-6*U,38*U,10*U,PAL.green);txt(toast.t,W/2,H*.12+23*U,20*U,PAL.white,'center',0);ctx.globalAlpha=1}

/* ---------- camera ---------- */
function stepCam(rdt){let tx,ty,v=0,len=pickT().len;
  if(run){const t=run.truck,d=run.dusty;len=t.T.len;if(d&&run.ejected&&!t.wreck||d&&t.wreck&&run.wreckT>1){tx=d.x;ty=d.y;v=Math.hypot(d.vx,d.vy)}else{tx=t.x;ty=t.y+t.laneT*.3;v=Math.hypot(t.vx,t.vy)}
    tx+=clamp(run.truck.vx,0,50)*.28}else{tx=24+len*.15;ty=hAt(24)+2}
  const view=12+len*.95+v*.32+(run&&run.truck.air>.4?6:0),zt=Math.min(W/(view*(W>H?2.15:1.45)),H/(view*.85));const k=1-Math.exp(-rdt*(run?3.2:6));
  if(!cam.z)cam.z=zt;cam.z=lerp(cam.z,zt,1-Math.exp(-rdt*1.6));cam.x=lerp(cam.x,tx,k);cam.y=lerp(cam.y,ty,1-Math.exp(-rdt*(run?4.5:6)));
  if(cam.sh>0)cam.sh=Math.max(0,cam.sh-rdt*2.2)}

/* ---------- main loop ---------- */
let last=0,acc=0,slowT=0,ema=1/60;
function update(rdt){rt+=rdt;tutTick(rdt);
  if(banner)banner.l-=rdt;
  if(screen==='run'&&run&&!paused){let ts=1;if(run.slowHold)ts=run.slowHold;else if(run.slow>0){run.slow-=rdt;ts=run.slowS}
    acc+=rdt*ts;let n=0;while(acc>=1/120&&n<14){stepRun(1/120);acc-=1/120;n++}if(n>=14)acc=0;stepFx(rdt*ts);if(run.flash>0)run.flash-=rdt;
    engineSet(Math.hypot(run.truck.vx,run.truck.vy),run.phase==='go'&&!run.over&&!run.truck.wreck)}
  else if(screen==='results'&&res){res.t+=rdt}
  stepCam(rdt)}
function render(){bts=[];ctx.setTransform(DPR,0,0,DPR,0,0);ctx.save();
  if(cam.sh>0&&S.set.shake){ctx.translate(R(-1,1)*cam.sh*6*U,R(-1,1)*cam.sh*6*U)}
  drawWorld();ctx.restore();
  if(screen==='run'&&run){drawHUD();if(paused)pauseUI()}
  else if(screen==='depot')depotUI();else if(screen==='garage')garageUI();else if(screen==='results')resultsUI();else if(screen==='settings')settingsUI();
  tutUI();toastUI(1/60)}
function frame(now){requestAnimationFrame(frame);const raw=Math.max(0,Math.min(.1,(now-last)/1000||0));last=now;const d=Math.min(.05,raw);
  if(raw<.25&&screen==='run'){ema=ema*.95+raw*.05;if(ema>1/40&&Q>.55){if(++slowT>90){Q=Math.max(.55,Q*.8);slowT=0;ema=1/60;resize()}}else slowT=0}
  try{update(d);render()}catch(e){console.error(e)}}
homeCam();requestAnimationFrame(frame);

/* test hooks */
window.__BO={get S(){return S},set S(v){S=v},get run(){return run},get res(){return res},get screen(){return screen},set screen(v){screen=v},get bts(){return bts},
  update,render,startRun,endRun,collect,tapAt,keys,held,press,lane,TRUCKS,ZONES,RAMPS,hAt,cam,makeTruck,stepTruck,upPrice,lv,save,openGarage,closeGarage,
  get tutActive(){return tutActive},tutNext,tutSkip,set touch(v){touchUI=v},GAP,SEA_X,SEA_Y,money};
})();
