/* Brakes Out! An original 3D downhill truck crash game for Pocket Arcade. */
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Reflector} from 'three/addons/objects/Reflector.js';

/* models made in Blender (brakes-assets.glb); if they fail to load the game falls back to simple shapes */
const ASSET={};
await (async()=>{try{const buf=window.__ASSETBUF||await Promise.race([fetch('brakes-assets.glb').then(r=>{if(!r.ok)throw new Error('http '+r.status);return r.arrayBuffer()}),new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),12000))]);
  const gltf=await new Promise((ok,no)=>new GLTFLoader().parse(buf,'',ok,no));for(const o of gltf.scene.children)ASSET[o.name]=o}catch(e){console.warn('Brakes Out! models did not load, using simple shapes',e)}})();
// meshes of a Blender model, stretched to w x h x l, centred on x,y,z, with the paint recoloured. Returns the painted mesh (for dents).
const _fitCache=new Map(),_paintCache=new Map();
function fromAsset(name,w,h,l,x,y,z,c,parent,list,share){const src=ASSET[name];if(!src)return null;const ck=name+'|'+w.toFixed(3)+'|'+h.toFixed(3)+'|'+l.toFixed(3);let cached=share&&_fitCache.get(ck),ci=0;if(share&&!cached){cached=[];_fitCache.set(ck,cached)}const box3=new THREE.Box3().setFromObject(src),sz=box3.getSize(new THREE.Vector3()),ce=box3.getCenter(new THREE.Vector3());
  const m4=new THREE.Matrix4().makeScale(w/sz.x,h/sz.y,l/sz.z).multiply(new THREE.Matrix4().makeTranslation(-ce.x,-ce.y,-ce.z));let paint=null;
  src.updateMatrixWorld(true);src.traverse(o=>{if(!o.isMesh)return;let g;if(share&&cached.length>ci)g=cached[ci];else{g=o.geometry.clone();g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m4,o.matrixWorld));if(share)cached.push(g)}ci++;
    let mt=o.material;if(mt.name==='Paint'&&c){const pk=c;if(share&&_paintCache.has(pk))mt=_paintCache.get(pk);else{mt=mt.clone();mt.color.set(c);mt.vertexColors=true;if(share)_paintCache.set(pk,mt)}}
    const m=new THREE.Mesh(g,mt);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;m.userData.dent=0;if(share)m.userData.shared=1;if(parent)parent.add(m);if(list)list.push(m);if(mt.name==='Paint')paint=m});
  return paint||true}

const glCv=document.getElementById('gl'), cv=document.getElementById('ui'), ctx=cv.getContext('2d');
const TAU=Math.PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
function mulberry(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const R=(a,b)=>a+Math.random()*(b-a);
function hash2(i,j){let h=(i*374761393+j*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296}

/* ---------- Style Bible palette ---------- */
const PAL={green:'#0B6E4F',white:'#FFFFFF',amber:'#F5A623',asphalt:'#2B2F33',pine:'#0E8A63',sky:'#8FD3F4',mint:'#3DDC97',red:'#E74C3C',
  ink:'#15181b',greenD:'#08573f',amberD:'#c7851a',skyL:'#d6f0fb',pineD:'#0a6a4c',asphaltL:'#474c52',asphaltD:'#1f2225'};
const FONT='"Lilita One","Fredoka One",Impact,sans-serif', SMALL='800 {s}px Nunito,system-ui,sans-serif';

function money(v){v=Math.floor(v||0);const a=Math.abs(v);
  for(const[u,s]of[[1e12,'T'],[1e9,'B'],[1e6,'M']])if(a>=u){const d=v/u;return '$'+(d>=100?d.toFixed(0):d>=10?d.toFixed(1):d.toFixed(2)).replace(/\.?0+$/,'')+s}
  return '$'+v.toLocaleString('en-US')}
const num=v=>Math.floor(v).toLocaleString('en-US');

/* ---------- game data ---------- */
const GRAV=15, L_END=8000, TL=L_END+600, START_D=20;
const ZONES=[
 {n:'Summit Depot',a:0,m:1.0,snow:1},{n:'Pine Switchbacks',a:600,m:1.2,snow:1},{n:'Quarry Cut',a:1500,m:1.4},{n:'Sawmill Valley',a:2600,m:1.6},
 {n:'Dam Drop',a:3700,m:1.9},{n:'Tunnel Town',a:4800,m:2.2},{n:'Canyon Run',a:5900,m:2.6},{n:'Harbor Finish',a:7000,m:3.0}];
const ZCOL=[['#e9f2f5','#d3e3e8'],['#e9f2f5','#cfe0e6'],['#a39a90','#8e857b'],['#1f9a6b','#178a5e'],['#1f9a6b','#178a5e'],['#9aa3a8','#8b9499'],['#c98a4b','#b87a3f'],['#9aa1a7','#8a9197']];
function zoneAt(d){for(let i=ZONES.length-1;i>=0;i--)if(d>=ZONES[i].a)return i;return 0}
// len, wid, body height, wheel radius, axles (front first, metres from the middle), mass in tonnes
const TRUCKS=[
 {id:'rustbucket',name:'Rustbucket',desc:'An old rusty pickup. It still rolls.',price:0,cash:1,wc:1,mass:1.6,str:1,top:30,len:5.3,wid:2.1,h:1.7,r:.44,axles:[1.65,-1.6],drive:[1],stats:[4,2,1]},
 {id:'dunehopper',name:'Dune Hopper',desc:'Lifted pickup. Big tires, big air.',price:2500,cash:1.2,wc:1,mass:1.7,str:1.2,top:32,len:5.4,wid:2.3,h:1.7,r:.62,axles:[1.7,-1.7],drive:[0,1],soft:1,air:1.3,stats:[5,2,1]},
 {id:'mule',name:'Mule',desc:'Box delivery van full of parcels.',price:12000,cash:1.5,wc:2,mass:3,str:1.7,top:32,len:6.4,wid:2.3,h:2.9,r:.48,axles:[2.15,-2.2],drive:[1],cargo:{k:'box',n:8,v:1},stats:[4,3,2]},
 {id:'gravelgus',name:'Gravel Gus',desc:'Small dump truck. Gravel goes everywhere.',price:45000,cash:1.8,wc:3,mass:6,str:2.3,top:32,len:7.4,wid:2.5,h:3,r:.55,axles:[2.55,-1.6,-2.85],drive:[1,2],cargo:{k:'rock',n:14,v:1},stats:[4,4,3]},
 {id:'ladderblaze',name:'Ladder Blaze',desc:'Fire ladder truck. Lights on, brakes out.',price:150000,cash:2.7,wc:4,mass:9,str:3.4,top:34,len:10,wid:2.5,h:3.1,r:.58,axles:[3.4,-2.6,-3.85],drive:[1,2],cargo:{k:'hose',n:6,v:2},stats:[5,5,4]},
 {id:'roadrunner',name:'Roadrunner',desc:'Day cab semi with a box trailer.',price:600000,cash:5,wc:6,mass:15,str:5.6,top:36,len:16,wid:2.6,h:3.9,r:.55,axles:[6.6,2.7,1.5,-5.6,-6.8],drive:[1,2],cargo:{k:'crate',n:12,v:2},need:4,stats:[6,6,6]},
 {id:'nightowl',name:'Night Owl',desc:'Sleeper semi hauling a shipping container.',price:2000000,cash:6.5,wc:7,mass:20,str:7.6,top:37,len:17.6,wid:2.6,h:4.1,r:.58,axles:[7.3,2.5,1.3,-6.2,-7.4],drive:[1,2],cargo:{k:'container',n:3,v:10},need:6,stats:[6,7,7]}];
const UPS=[
 {id:'chassis',n:'Chassis',d:'+8% toughness',base:300},{id:'motor',n:'Motor',d:'+5% speed',base:300},{id:'boost',n:'Boost Tank',d:'+10% nitro',base:350},
 {id:'ram',n:'Ram Plate',d:'+10% smash force',base:260},{id:'fins',n:'Air Fins',d:'+8% air control',base:240},{id:'cash',n:'Cash Meter',d:'+0.1x run cash',base:450}];
function upPrice(T,i,lvl){return Math.round(UPS[i].base*Math.max(1,T.price/2000)*Math.pow(1.45,lvl))}
const tById=id=>TRUCKS.find(t=>t.id===id)||TRUCKS[0];

/* ---------- save ---------- */
const SKEY='brakes-out-v1';
function defSave(){return{cash:0,owned:{rustbucket:1},sel:'rustbucket',up:{},best:{dist:0,pay:0},reach:0,tut:0,set:{snd:1,shake:1,mph:1,gfx:'auto'},runs:0,earned:0}}
function load(){try{const s=JSON.parse(localStorage.getItem(SKEY));if(s&&typeof s==='object'){const d=defSave();return Object.assign(d,s,{set:Object.assign(d.set,s.set||{}),best:Object.assign(d.best,s.best||{}),owned:Object.assign({rustbucket:1},s.owned||{})})}}catch(e){}return defSave()}
let S=load();
function save(){try{localStorage.setItem(SKEY,JSON.stringify(S))}catch(e){}}
function lv(id){const a=S.up[id];if(Array.isArray(a)&&a.length===6)return a;return(S.up[id]=[0,0,0,0,0,0])}
const pickT=()=>tById(S.sel);

/* ---------- the mountain: height along the road and the road's curves ---------- */
const HB=new Float32Array(TL+2), CX=new Float32Array(TL+2), RAMPS=[];
let GAP=null, SEA_X=7990, SEA_Y=0;const PIER_A=7880;
function buildMountain(){
  const r=mulberry(1987),s=new Float32Array(TL+2);
  for(let x=0;x<=TL;x++){let k;
    if(x<12)k=0;else if(x<45)k=-0.1;
    else if(x<600)k=-0.10-0.035*Math.sin(x/37);
    else if(x<1500){const p=(x-600)%150;k=p<30?-0.26:p<72?-0.05:-0.15}
    else if(x<2600)k=-0.2+0.05*Math.sin(x/23);
    else if(x<3700)k=-0.12+0.15*Math.sin(x/33);
    else if(x<4150)k=-0.012;else if(x<4215)k=-0.95;else if(x<4800)k=-0.17;
    else if(x<5900)k=-0.09+0.03*Math.sin(x/41);else if(x<7000)k=-0.18+0.04*Math.sin(x/29);
    else if(x<PIER_A)k=-0.06;else k=0;
    s[x]=k+(x>45&&x<PIER_A?(r()-.5)*.03:0)}
  const sm=new Float32Array(TL+2);for(let x=0;x<=TL;x++){let a=0,n=0;for(let k=-7;k<=7;k++){const i=x+k;if(i>=0&&i<=TL){a+=s[i];n++}}sm[x]=a/n}
  HB[0]=1500;for(let x=0;x<=TL;x++)HB[x+1]=HB[x]+sm[x];
  for(let x=2300;x<2350;x++)HB[x]-=6*Math.sin((x-2300)/50*Math.PI);
  const land=a=>{const D=14,Lg=80;for(let x=a;x<=TL+1;x++){const f=Math.min(1,(x-a)/Lg);HB[x]-=D*f*f*(3-2*f)}};
  [[180,12,1.8],[380,14,2.2],[520,28,5,1],[1000,14,2.4],[1330,26,5,1],[1700,12,2.2],[1960,14,2.6],[2265,30,5.5,1],
   [2820,12,2.2],[3120,14,2.6],[3480,28,5,1],[3880,10,1.8],[4020,12,2.2],[4520,28,5,1],[4960,12,2.2],[5160,14,2.4],[5760,26,5,1],
   [6080,12,2.4],[6240,14,2.6],[7200,12,2.2],[7450,14,2.4],[7700,26,5,1]].forEach(([a,l,h,m])=>{RAMPS.push({a,b:a+l,h,mega:!!m,w:m?16:9});if(m)land(a+l+6)});
  RAMPS.push({a:6380,b:6410,h:5,mega:true,w:17});const lip=6410,lipY=HB[lip]+5,landD=6478,dd=(lipY-24)-HB[landD];
  for(let x=landD;x<=TL+1;x++)HB[x]+=dd;GAP={a:lip+.5,b:landD,y:lipY};
  RAMPS.push({a:7952,b:7986,h:5,mega:true,w:17});SEA_X=7988;SEA_Y=HB[7940]-5;
  // the road's curves
  const amp=d=>d<70?0:d<600?9:d<1500?34:d<2600?16:d<3700?20:d<4100?6:d<4300?0:d<4800?10:d<5900?12:d<6250?22:d<6560?0:d<7000?18:d<7800?10:0;
  let ph=0;const raw=new Float32Array(TL+2);for(let d=0;d<=TL;d++){const lam=d>=600&&d<1500?75:d>=5900&&d<7000?95:130;ph+=TAU/(lam*2.2);raw[d]=amp(d)*Math.sin(ph)}
  for(let d=0;d<=TL;d++){let a=0,n=0;for(let k=-40;k<=40;k+=4){const i=d+k;if(i>=0&&i<=TL){a+=raw[i];n++}}CX[d]=a/n}
}
buildMountain();
function hB(d){if(d<=0)return HB[0];if(d>=TL)return HB[TL];const i=d|0,f=d-i;return HB[i]+(HB[i+1]-HB[i])*f}
function cX(d){if(d<=0)return CX[0];if(d>=TL)return CX[TL];const i=d|0,f=d-i;return CX[i]+(CX[i+1]-CX[i])*f}
const dcx=d=>(cX(d+1)-cX(d-1))/2, slopeD=d=>(hB(d+1)-hB(d-1))/2;
const inGap=d=>GAP&&d>GAP.a&&d<GAP.b;
const SIDE=[[.22,9,-.22,-9],[.6,30,-.8,-70],[.9,24,.9,24],[.3,12,-.3,-12],[.5,20,-.9,-60],[.04,2,.04,2],[.8,30,-1,-90],[.02,1,-.3,-6]];
function sideP(d){const z=zoneAt(d);let p=SIDE[z];if(z<7){const t=clamp((d-(ZONES[z+1].a-70))/70,0,1);if(t>0)p=p.map((v,i)=>lerp(v,SIDE[z+1][i],t))}if(d<60)p=[.15,6,-.15,-6];return p}
function terrainH(x,d){
  if(inGap(d))return GAP.y-130;if(d>=SEA_X)return SEA_Y-14;
  const u=x-cX(d),a=Math.abs(u),base=hB(d);if(a<=9.2)return base;
  const k=a-9.2;let off;
  if(d>PIER_A-6)off=-Math.min(28,k*2.2);
  else{const p=sideP(d);if(u<0)off=p[0]>=0?Math.min(p[1],k*p[0]):Math.max(p[1],k*p[0]);else off=p[2]>=0?Math.min(p[3],k*p[2]):Math.max(p[3],k*p[2])}
  return base+off+(hash2(Math.round(x/2),Math.round(d/2))-.5)*Math.min(1,k/5)*1.4}

/* ---------- physics ---------- */
const world=new CANNON.World({gravity:new CANNON.Vec3(0,-GRAV,0)});
// bodies removed inside collision callbacks are removed after the step, so the solver never loses track of them
{const rm=world.removeBody.bind(world),ad=world.addBody.bind(world),st=world.step.bind(world),pend=new Set();let busy=false;
 world.removeBody=b=>{if(busy){pend.add(b);return}rm(b)};
 world.addBody=b=>{if(pend.has(b)){pend.delete(b);return}if(b.world===world&&world.bodies.includes(b))return;ad(b)};
 world.step=(...a)=>{busy=true;try{st(...a)}finally{busy=false;for(const b of pend)rm(b);pend.clear()}}}
world.broadphase=new CANNON.SAPBroadphase(world);world.allowSleep=true;world.solver.iterations=10;
const mGround=new CANNON.Material('ground'),mBody=new CANNON.Material('body'),mProp=new CANNON.Material('prop');
world.defaultContactMaterial.friction=.35;world.defaultContactMaterial.restitution=.08;
world.addContactMaterial(new CANNON.ContactMaterial(mGround,mBody,{friction:.32,restitution:.06}));
world.addContactMaterial(new CANNON.ContactMaterial(mGround,mProp,{friction:.5,restitution:.15}));
world.addContactMaterial(new CANNON.ContactMaterial(mBody,mProp,{friction:.3,restitution:.1}));
const V3=(x,y,z)=>new CANNON.Vec3(x,y,z);

/* ---------- rendering ---------- */
const isTouch=(typeof navigator!=='undefined'&&navigator.maxTouchPoints>0)||('ontouchstart' in window);
let touchUI=isTouch;
const renderer=new THREE.WebGLRenderer({canvas:glCv,antialias:!isTouch,context:window.__GLCTX||undefined,powerPreference:'high-performance'});
renderer.setClearColor(0x8FD3F4);renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color(PAL.sky);scene.fog=new THREE.Fog(0xb4d6ee,150,420);
const camera=new THREE.PerspectiveCamera(58,1,1.5,900);
const hemi=new THREE.HemisphereLight(0xe8f6ff,0x5d6b54,1.15);scene.add(hemi);
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
const SUN_DIR=new THREE.Vector3(55,70,-35).normalize();
const sun=new THREE.DirectionalLight(0xfff4e0,2.2);sun.position.copy(SUN_DIR).multiplyScalar(90);scene.add(sun);scene.add(sun.target);
sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-45,right:45,top:45,bottom:-45,near:1,far:220});sun.shadow.bias=-.0005;sun.shadow.normalBias=.04;
const matCache={};
function mat(c,o){const k=c+(o?JSON.stringify(o):'');return matCache[k]||(matCache[k]=new THREE.MeshLambertMaterial(Object.assign({color:c,flatShading:true},o||{})))}
/* ---------- effects: sky, procedural ground, roughness, fake subsurface light, water reflections, AO, light shafts, motion blur, colour grade ---------- */
// HDR sky dome: pale horizon, deep blue overhead, a sun brighter than white that the tone mapping rolls off
function makeSky(r){const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthTest:false,depthWrite:false,fog:false,uniforms:{sunDir:{value:SUN_DIR.clone()}},
  vertexShader:`varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader:`uniform vec3 sunDir;varying vec3 vDir;
  #include <common>
  void main(){vec3 d=normalize(vDir);float h=clamp(d.y,0.,1.);vec3 col=mix(vec3(.3,.58,.95),vec3(.07,.27,.78),pow(h,.6));float s=max(dot(d,sunDir),0.);
    col+=vec3(1.,.88,.68)*(pow(s,24.)*.18+pow(s,900.)*12.);col=mix(col,vec3(.62,.68,.72),clamp(-d.y*2.5,0.,1.));gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`});const o=new THREE.Mesh(new THREE.SphereGeometry(r,32,16),m);o.frustumCulled=false;o.renderOrder=-10;return o}
const sky=makeSky(100);
let envTex=null;
function buildEnv(){if(envTex)return;try{const pm=new THREE.PMREMGenerator(renderer),sc=new THREE.Scene();sc.add(makeSky(500));envTex=pm.fromScene(sc,0,.1,1000).texture;pm.dispose()}catch(e){envTex=null}}
const FXU={sunV:{value:new THREE.Vector3(0,1,0)}};
const NOISE_GLSL=`float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.5+vn(p*2.03)*.25+vn(p*4.1)*.125+vn(p*8.3)*.0625;}`;
// light that soaks into snow and needles and glows through when the sun is behind them
const SSS_GLSL=(tint,k)=>`{vec3 Vv=normalize(vViewPosition);float back=pow(clamp(dot(-Vv,sunV),0.,1.),3.);float nd=dot(normal,sunV);float wrap=clamp((nd+.6)/1.6,0.,1.)-clamp(nd,0.,1.);
  outgoingLight+=diffuseColor.rgb*vec3(${tint})*(back*.45+wrap*.35)*(${k});}`;
function fxShader(m,opts){m.onBeforeCompile=sh=>{sh.uniforms.sunV=FXU.sunV;
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>','#include <project_vertex>\nvWP=(modelMatrix*'+(opts.inst?'instanceMatrix*':'')+'vec4(transformed,1.)).xyz;');
  let f=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;uniform vec3 sunV;\n'+NOISE_GLSL);
  if(opts.noise)f=f.replace('#include <color_fragment>','#include <color_fragment>\nfloat nz=fbm(vWP*.33),nz2=fbm(vWP*1.9);diffuseColor.rgb*=.8+.4*nz+.1*(nz2-.5);');
  if(opts.rough)f=f.replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(roughness-.3+.5*nz2,.3,1.);');
  if(opts.sss)f=f.replace('#include <opaque_fragment>',SSS_GLSL(opts.sss[0],opts.sss[1])+'\n#include <opaque_fragment>');
  sh.fragmentShader=f};m.customProgramCacheKey=()=>JSON.stringify(opts);return m}
let _terrM=null,_leafM=null,_snowM=null,_roadM=null,_roadL=null;
const terrainMat=()=>_terrM||(_terrM=fxShader(new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.92,metalness:0,envMapIntensity:.35}),{noise:1,rough:1,sss:['.75,.85,1.','smoothstep(.55,.85,dot(diffuseColor.rgb,vec3(.33)))']}));
const leafMat=()=>_leafM||(_leafM=fxShader(new THREE.MeshLambertMaterial({color:PAL.pine,flatShading:true}),{inst:1,sss:['.55,.95,.35','.9']}));
const snowMat=()=>_snowM||(_snowM=fxShader(new THREE.MeshLambertMaterial({color:'#ffffff',flatShading:true}),{inst:1,sss:['.7,.85,1.','.6']}));
let composer=null,PS={};
const RAYS={uniforms:{tDiffuse:{value:null},sunPos:{value:new THREE.Vector2(.5,1.2)},k:{value:0}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 sunPos;uniform float k;varying vec2 vUv;void main(){vec3 base=texture2D(tDiffuse,vUv).rgb;vec2 d=(vUv-sunPos)/28.;vec2 uv=vUv;vec3 acc=vec3(0.);float w=1.;
    for(int i=0;i<28;i++){uv-=d;vec3 c=texture2D(tDiffuse,clamp(uv,0.,1.)).rgb;acc+=c*max(0.,dot(c,vec3(.333))-.8)*w;w*=.94;}gl_FragColor=vec4(base+acc*k*.22*vec3(1.,.93,.8),1.);}`};
const MBLUR={uniforms:{tDiffuse:{value:null},amt:{value:0},ctr:{value:new THREE.Vector2(.5,.45)}},vertexShader:RAYS.vertexShader,
  fragmentShader:`uniform sampler2D tDiffuse;uniform float amt;uniform vec2 ctr;varying vec2 vUv;void main(){vec2 d=(vUv-ctr)*amt;float e=smoothstep(.25,.7,length(vUv-ctr));vec3 c=vec3(0.);
    for(int i=0;i<8;i++)c+=texture2D(tDiffuse,vUv-d*e*float(i)/7.).rgb;gl_FragColor=vec4(c/8.,1.);}`};
const GRADE={uniforms:{tDiffuse:{value:null}},vertexShader:RAYS.vertexShader,
  fragmentShader:`uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;c=(c-.5)*1.07+.5;float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.14);
    c*=mix(vec3(.95,.99,1.06),vec3(1.025,1.,.97),smoothstep(.15,.85,l));vec2 q=vUv-.5;c*=1.-dot(q,q)*.5;gl_FragColor=vec4(clamp(c,0.,1.),1.);}`};
function buildComposer(){if(composer){composer.dispose();composer=null}PS={};if(QL<1||window.__NOFX)return;
  try{const hf=canHalf();composer=hf?new EffectComposer(renderer):new EffectComposer(renderer,new THREE.WebGLRenderTarget(W,H,{type:THREE.UnsignedByteType}));composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(W,H);composer.addPass(new RenderPass(scene,camera));
    if(QL===2){
      PS.rays=new ShaderPass(RAYS);composer.addPass(PS.rays)}
    PS.blur=new ShaderPass(MBLUR);composer.addPass(PS.blur);composer.addPass(new OutputPass());PS.grade=new ShaderPass(GRADE);composer.addPass(PS.grade)}catch(e){console.warn('effects off',e);composer=null}}
const _sp=new THREE.Vector3();
function fxFrame(){sky.position.copy(camera.position);FXU.sunV.value.copy(SUN_DIR).transformDirection(camera.matrixWorldInverse);
  if(!composer)return;if(PS.rays){_sp.copy(camera.position).addScaledVector(SUN_DIR,400).project(camera);const on=_sp.z<1;const dx=_sp.x*.5,dy=_sp.y*.5;PS.rays.uniforms.sunPos.value.set(dx+.5,dy+.5);
    const dist=Math.hypot(dx,dy);PS.rays.uniforms.k.value=on?clamp(1.6-dist,0,1):0;PS.rays.enabled=PS.rays.uniforms.k.value>.01}
  const sp=run&&run.truck?camV:0,a=clamp((sp-22)/40,0,1)*.03;PS.blur.uniforms.amt.value=a;PS.blur.enabled=a>.004}
function cvTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=window.__GLCTX?THREE.NoColorSpace:THREE.SRGBColorSpace;t.anisotropy=4;return t}
const roadTex=cvTex(256,512,(g,w,h)=>{g.fillStyle=PAL.asphalt;g.fillRect(0,0,w,h);const r=mulberry(5);for(let i=0;i<900;i++){g.fillStyle=r()<.5?'#33383d':'#25292c';g.fillRect(r()*w,r()*h,2,2)}
  g.fillStyle='#e9eef0';g.fillRect(10,0,6,h);g.fillRect(w-16,0,6,h);g.fillStyle=PAL.amber;g.fillRect(w/2-8,0,5,h);g.fillRect(w/2+3,0,5,h);
  g.fillStyle='#e9eef0';for(let y=0;y<h;y+=128){g.fillRect(w*.25-2,y,4,64);g.fillRect(w*.75-2,y,4,64)}});
roadTex.wrapS=roadTex.wrapT=THREE.RepeatWrapping;
// roughness map: worn smooth wheel tracks and a few shiny patches catch the sky
const roadRough=cvTex(128,256,(g,w,h)=>{g.fillStyle='#e0e0e0';g.fillRect(0,0,w,h);const r=mulberry(11);for(let i=0;i<500;i++){const v=150+Math.floor(r()*100);g.fillStyle=`rgb(${v},${v},${v})`;g.fillRect(r()*w,r()*h,2+r()*3,2+r()*3)}
  for(const x of[.28,.4,.6,.72]){g.fillStyle='rgba(90,90,90,.35)';g.fillRect(x*w-5,0,10,h)}for(let i=0;i<6;i++){g.fillStyle='rgba(40,40,40,.5)';g.beginPath();g.ellipse(r()*w,r()*h,6+r()*14,10+r()*30,0,0,7);g.fill()}});
roadRough.colorSpace=THREE.NoColorSpace;roadRough.wrapS=roadRough.wrapT=THREE.RepeatWrapping;
const stripeTex=cvTex(64,64,(g,w,h)=>{g.fillStyle=PAL.amber;g.fillRect(0,0,w,h);g.fillStyle=PAL.ink;for(let i=-64;i<128;i+=32){g.beginPath();g.moveTo(i,0);g.lineTo(i+16,0);g.lineTo(i+16-64,64);g.lineTo(i-64,64);g.fill()}});
stripeTex.wrapS=stripeTex.wrapT=THREE.RepeatWrapping;
const chevTex=cvTex(128,128,(g,w,h)=>{g.fillStyle='#3a3f44';g.fillRect(0,0,w,h);g.fillStyle=PAL.amber;for(let y=-20;y<h;y+=48){g.beginPath();g.moveTo(w*.15,y+30);g.lineTo(w*.5,y);g.lineTo(w*.85,y+30);g.lineTo(w*.85,y+44);g.lineTo(w*.5,y+14);g.lineTo(w*.15,y+44);g.fill()}});
chevTex.wrapS=chevTex.wrapT=THREE.RepeatWrapping;
function signTex(lines,bg,fg,w,h){return cvTex(w||512,h||256,(g,W,H)=>{g.fillStyle='#ffffff';g.fillRect(0,0,W,H);g.fillStyle=bg;g.fillRect(10,10,W-20,H-20);
  lines.forEach((l,i)=>{const sz=l[1];g.font=sz+'px '+FONT;g.fillStyle=l[2]||fg;g.textAlign='center';g.textBaseline='middle';let s=sz;while(g.measureText(l[0]).width>W-40&&s>10){s-=2;g.font=s+'px '+FONT}g.fillText(l[0],W/2,l[3]*H)})})}

/* quality */
let QL=S.set.gfx==='auto'?(isTouch?1:2):({high:2,med:1,low:0}[S.set.gfx]??1);
function applyQuality(){const pr=Math.min(window.devicePixelRatio||1,QL===2?2:QL===1?(isTouch?1.25:1.5):1)*(QL===0?.8:1);renderer.setPixelRatio(pr);
  renderer.shadowMap.enabled=QL===2;sun.castShadow=QL===2;buildEnv();scene.environment=envTex;if(QL>=1){scene.background=null;if(!sky.parent)scene.add(sky)}else{scene.background=new THREE.Color(PAL.sky);scene.remove(sky)}if(typeof W!=='undefined')buildComposer();scene.fog.far=QL===2?440:QL===1?360:260;camera.far=scene.fog.far+40;camera.updateProjectionMatrix()}
let W=800,H=600,DPR=1,U=1;
function resize(){W=Math.max(320,window.innerWidth||800);H=Math.max(280,window.innerHeight||600);DPR=Math.min(window.devicePixelRatio||1,2);
  cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);if(cv.style){cv.style.width=W+'px';cv.style.height=H+'px'}U=clamp(Math.min(W,H)/380,.82,1.5);
  renderer.setSize(W,H,false);if(glCv.style){glCv.style.width=W+'px';glCv.style.height=H+'px'}camera.aspect=W/H;camera.fov=W<H?70:58;camera.updateProjectionMatrix();applyQuality()}
window.addEventListener('resize',resize);resize();

/* ---------- shared geometry ---------- */
const GEO={box:new THREE.BoxGeometry(1,1,1),cyl:new THREE.CylinderGeometry(1,1,1,14),cone:new THREE.ConeGeometry(1,1,7),sph:new THREE.IcosahedronGeometry(1,0),dod:ASSET.Rock?ASSET.Rock.geometry:new THREE.DodecahedronGeometry(1,0)};
GEO.wheel=new THREE.CylinderGeometry(1,1,1,16);GEO.wheel.rotateZ(Math.PI/2);
function box(w,h,l,x,y,z,c,parent,o){const m=new THREE.Mesh(GEO.box,mat(c,o));m.scale.set(w,h,l);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;if(parent)parent.add(m);return m}
function dbox(w,h,l,x,y,z,c,parent){const g=new THREE.BoxGeometry(w,h,l,2,2,Math.max(2,Math.ceil(l/1.1)));const m=new THREE.Mesh(g,mat(c));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;m.userData.dent=0;if(parent)parent.add(m);return m}

/* ---------- the world in chunks ---------- */
const CL=64,ES=2,CW=220;const chunks=new Map();
const pineG=ASSET.PineLeaves?ASSET.PineLeaves.geometry:(()=>{const g=new THREE.ConeGeometry(1,2.6,7);g.translate(0,1.9,0);return g})(),trunkG=ASSET.PineTrunk?ASSET.PineTrunk.geometry:(()=>{const g=new THREE.CylinderGeometry(.18,.22,1.2,6);g.translate(0,.6,0);return g})(),snowG=ASSET.PineSnow?ASSET.PineSnow.geometry:(()=>{const g=new THREE.ConeGeometry(.45,.9,7);g.translate(0,2.85,0);return g})();
function roadFrame(d){const k=dcx(d),n=Math.hypot(1,k);return{x:cX(d),y:hB(d),z:-d,rx:1/n,rz:k/n,fx:k/n,fz:-1/n}}
function chunkFor(c){if(chunks.has(c))return chunks.get(c);const ch=buildChunk(c);chunks.set(c,ch);return ch}
function buildChunk(c){const d0=c*CL;let xm=0;for(let k=0;k<=8;k++)xm+=cX(d0+k*8);xm=Math.round(xm/9/ES)*ES;const x0=xm-CW/2,ni=CW/ES+1,nj=CL/ES+1;
  const data=[];for(let i=0;i<ni;i++){const col=new Array(nj);for(let j=0;j<nj;j++)col[j]=terrainH(x0+i*ES,d0+j*ES);data.push(col)}
  const ch={c,d0,bodies:[],meshes:[],props:[]};
  const body=new CANNON.Body({mass:0,material:mGround});body.addShape(new CANNON.Heightfield(data,{elementSize:ES}));body.position.set(x0,0,-d0);body.quaternion.setFromEuler(-Math.PI/2,0,0);body.userData={ground:1};
  world.addBody(body);ch.bodies.push(body);
  // terrain mesh
  const st=QL===0?2:1,pos=[],col=[],zc=new THREE.Color(),tmp=new THREE.Color();
  for(let i=0;i+st<ni;i+=st)for(let j=0;j+st<nj;j+=st){const xa=x0+i*ES,xb=x0+(i+st)*ES,da=d0+j*ES,db=d0+(j+st)*ES;
    const h00=data[i][j],h10=data[i+st][j],h01=data[i][j+st],h11=data[i+st][j+st];
    const mx=(xa+xb)/2,md=(da+db)/2;const sink=(x,d)=>(!inGap(d)&&d<SEA_X&&Math.abs(x-cX(d))<9.6)?.35:0;
    const z=zoneAt(md),hc=(h00+h10+h01+h11)/4-hB(md),steep=Math.max(Math.abs(h10-h00),Math.abs(h01-h00),Math.abs(h11-h00))/ (ES*st);
    let base=ZCOL[z][(i+j)&1];if(steep>1.1)base='#8a8279';if(inGap(md)||md>=SEA_X-2)base='#9c5f33';if(md>PIER_A-6&&Math.abs(mx-cX(md))>9)base='#7d858b';
    if(ZONES[z].snow&&hc<-6&&steep>.5)base='#b9c7cc';
    zc.set(base);const jit=(hash2(i+c*999,j)-.5)*.08;zc.offsetHSL(0,0,jit);
    const tri=(ax,ay,az,bx,by,bz,cx2,cy,cz)=>{pos.push(ax,ay,az,bx,by,bz,cx2,cy,cz);for(let q=0;q<3;q++)col.push(zc.r,zc.g,zc.b)};
    const s00=h00-sink(xa,da),s10=h10-sink(xb,da),s01=h01-sink(xa,db),s11=h11-sink(xb,db);tri(xa,s00,-da,xb,s10,-da,xa,s01,-db);tmp.copy(zc);zc.offsetHSL(0,0,-.025);tri(xb,s10,-da,xb,s11,-db,xa,s01,-db);zc.copy(tmp)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();
  const tm=new THREE.Mesh(g,QL>=1?terrainMat():mat('#ffffff',{vertexColors:true}));tm.receiveShadow=true;add(ch,tm);
  // road ribbon
  if(d0<SEA_X){const rp=[],uv=[],idx=[];let n=0;for(let d=d0;d<=Math.min(d0+CL,SEA_X);d+=2){if(inGap(d)&&inGap(d+.01)){continue}const f=roadFrame(d);
      for(const s of[-1,1]){const x=f.x+f.rx*9.3*s,z=f.z+f.rz*9.3*s;rp.push(x,hB(-z)+.015,z);uv.push(s<0?0:1,d/24)}
      if(n>0){const a=(n-1)*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}n++}
    if(n>1){const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.Float32BufferAttribute(rp,3));rg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));rg.setIndex(idx);rg.computeVertexNormals();
      const rm=new THREE.Mesh(rg,QL>=1?(_roadM||(_roadM=new THREE.MeshStandardMaterial({map:roadTex,roughnessMap:roadRough,roughness:1,metalness:0,envMapIntensity:.6}))):(_roadL||(_roadL=new THREE.MeshLambertMaterial({map:roadTex}))));rm.receiveShadow=true;add(ch,rm)}}
  decorate(ch,x0);
  return ch}
function add(ch,m){scene.add(m);ch.meshes.push(m)}
function disposeChunk(ch){for(const b of ch.bodies)world.removeBody(b);for(const p of ch.props){if(p.body.world)world.removeBody(p.body);scene.remove(p.mesh)}
  for(const m of ch.meshes){scene.remove(m);if(m.userData.reflector)m.dispose();m.traverse(o=>{if(o.geometry&&!o.userData.shared&&!Object.values(GEO).includes(o.geometry)&&o.geometry!==pineG&&o.geometry!==trunkG&&o.geometry!==snowG)o.geometry.dispose();if(o.material&&o.material.map&&o.userData.ownTex)o.material.map.dispose()})}}
function ensureChunks(d,ahead){const c0=Math.floor((d-100)/CL),c1=Math.floor((d+(ahead||300))/CL);let built=0;
  for(const[c,ch]of chunks)if(c<c0-1||c>c1+1){disposeChunk(ch);chunks.delete(c)}
  for(let c=Math.max(0,c0);c<=c1;c++)if(!chunks.has(c)){if(built>=1&&Math.abs(c*CL-d)>140)continue;chunkFor(c);built++}}

/* scenery */
function decorate(ch,x0){const r=mulberry(ch.c*7919+13),d0=ch.d0;const pines=[],rocks=[];
  const z=zoneAt(d0+CL/2),dens=QL===0?.5:1;
  if(d0<SEA_X)for(let k=0;k<70*dens;k++){const d=d0+r()*CL;if(inGap(d)||d>PIER_A-20)continue;const u=(r()<.5?-1:1)*(13+r()*85),x=cX(d)+u,y=terrainH(x,d);if(y<hB(d)-50)continue;
    const zz=zoneAt(d);if(zz===5&&Math.abs(u)<40)continue;if(zz===2||zz===6){if(r()<.6){rocks.push([x,y,-d,1+r()*2.5]);if(Math.abs(u)<40){const rr=rocks[rocks.length-1];solid(ch,0,0,0,x,y,-d,0,new CANNON.Sphere(rr[3]*.75))}continue}}
    if(zz===7)continue;const sc=.8+r()*1.1;pines.push([x,y,-d,sc,ZONES[zz].snow]);if(Math.abs(u)<40)solid(ch,.5*sc,3*sc,.5*sc,x,y+1.5*sc,-d)}
  if(pines.length){const s=new THREE.Matrix4(),q=new THREE.Quaternion(),p=new THREE.Vector3(),sc=new THREE.Vector3();
    const im=new THREE.InstancedMesh(pineG,QL>=1?leafMat():mat(PAL.pine),pines.length),it=new THREE.InstancedMesh(trunkG,mat('#6a4a33'),pines.length),sn=new THREE.InstancedMesh(snowG,QL>=1?snowMat():mat('#ffffff'),pines.length);let ns=0;
    pines.forEach((a,i)=>{q.setFromAxisAngle(new THREE.Vector3(0,1,0),hash2(i,ch.c)*6);p.set(a[0],a[1],a[2]);sc.set(a[3]*1.3,a[3]*1.5,a[3]*1.3);s.compose(p,q,sc);im.setMatrixAt(i,s);it.setMatrixAt(i,s);if(a[4]){sn.setMatrixAt(ns++,s)}
      im.setColorAt(i,new THREE.Color(i%3?PAL.pine:'#0b7a57'))});
    sn.count=ns;im.castShadow=true;[im,it,sn].forEach(m=>{m.userData.shared=1;add(ch,m)})}
  if(rocks.length){const im=new THREE.InstancedMesh(GEO.dod,mat('#8f877d'),rocks.length),s=new THREE.Matrix4(),q=new THREE.Quaternion(),p=new THREE.Vector3(),sc=new THREE.Vector3();
    rocks.forEach((a,i)=>{q.setFromEuler(new THREE.Euler(i,i*2,i*3));p.set(a[0],a[1],a[2]);sc.set(a[3],a[3]*.7,a[3]);s.compose(p,q,sc);im.setMatrixAt(i,s)});im.castShadow=true;im.userData.shared=1;add(ch,im)}
  // town houses, harbor containers
  if(z===5)for(let k=0;k<4;k++){const d=d0+8+k*14+r()*4;if(d>5280&&d<5620)continue;const u=(k%2?1:-1)*(16+r()*10),f=roadFrame(d),x=cX(d)+u,y=hB(d);const g=new THREE.Group();g.position.set(x,y,-d);g.rotation.y=Math.atan2(f.fx,-f.fz)*-1;
    const w=7+r()*4,hh=4+r()*3;box(w,hh,8,0,hh/2,0,['#e8e1d3','#cfe7ef','#f1d9a7','#d8dde0'][k%4],g);box(w+.6,.6,8.6,0,hh+.3,0,k%2?PAL.red:PAL.green,g);box(1.4,2.2,.2,0,1.1,u>0?-4.05:4.05,'#7b5a3c',g);
    for(const wx of[-w/3,w/3])box(1.4,1.2,.2,wx,hh*.62,u>0?-4.05:4.05,'#bfe6f7',g);add(ch,g);solid(ch,w,hh+.6,8,x,y+(hh+.6)/2,-d,g.rotation.y)}
  if(z===7)for(let k=0;k<3;k++){const d=d0+10+k*20;if(d>PIER_A-30)continue;const u=(k%2?1:-1)*(20+r()*12),x=cX(d)+u,y=terrainH(x,d);const n=1+Math.floor(r()*3);const g=new THREE.Group();g.position.set(x,y,-d);
    for(let i=0;i<n;i++)box(12,2.6,2.6,0,1.3+i*2.6,0,[PAL.green,PAL.red,PAL.amber,PAL.sky][(i+k)%4],g);add(ch,g);solid(ch,12,2.6*n,2.6,x,y+1.3*n,-d)}
  // zone signs, warnings, jokes and landmarks in this chunk
  ZONES.forEach((Z,i)=>{const d=Z.a+(i?8:34);if(d>=d0&&d<d0+CL)bigSign(ch,d,[[Z.n.toUpperCase(),74,null,.38],['x'+Z.m.toFixed(1)+' CASH',58,PAL.amber,.72]],PAL.green,-12.5)});
  for(const p of RAMPS){const d=p.a-26;if(d>=d0&&d<d0+CL)diamond(ch,d,p.mega?'MEGA':'JUMP')}
  for(const[d,t]of[[260,'BRAKES ARE OPTIONAL'],[1180,'TRUCK STOP: WE MEAN IT'],[3330,'DUSTY WAS HERE'],[6330,'BRIDGE OUT. GOOD LUCK'],[SEA_X-70,'LAST STOP: THE SEA'],[4080,'SLOW']])if(d>=d0&&d<d0+CL)bigSign(ch,d,[[t,60,PAL.ink,.5]],PAL.amber,12,true);
  for(const p of RAMPS)if(p.a>=d0&&p.a<d0+CL)rampBody(ch,p);
  landmarks(ch);
  makeProps(ch,r)}
function bigSign(ch,d,lines,bg,u,small){const f=roadFrame(d),x=cX(d)+u,y=hB(d);const g=new THREE.Group();g.position.set(x,y,-d);g.rotation.y=-Math.atan(dcx(d));
  const w=small?7:9,h=small?2.2:4.4;box(.3,h+2.4,.3,-w/2+.6,(h+2.4)/2,0,'#8b9196',g);box(.3,h+2.4,.3,w/2-.6,(h+2.4)/2,0,'#8b9196',g);
  const t=signTex(lines,bg,PAL.white,512,small?128:256);const pm=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshLambertMaterial({map:t}));pm.position.set(0,2.4+h/2,.2);pm.userData.ownTex=1;g.add(pm);
  box(w,h,.25,0,2.4+h/2,0,'#ffffff',g);add(ch,g);for(const sx of[-w/2+.6,w/2-.6]){const px=x+Math.cos(g.rotation.y)*sx,pz=-d-Math.sin(g.rotation.y)*sx;solid(ch,.35,h+2.4,.35,px,y+(h+2.4)/2,pz)}}
function diamond(ch,d,t){const x=cX(d)+10.5,y=hB(d);const g=new THREE.Group();g.position.set(x,y,-d);g.rotation.y=-Math.atan(dcx(d));box(.2,2.6,.2,0,1.3,0,'#8b9196',g);
  const tx=signTex([[t,110,PAL.ink,.5]],PAL.amber,PAL.ink,256,256);const pm=new THREE.Mesh(new THREE.PlaneGeometry(2.2,2.2),new THREE.MeshLambertMaterial({map:tx}));pm.rotation.z=Math.PI/4;pm.position.set(0,3.4,.12);pm.userData.ownTex=1;g.add(pm);add(ch,g)}
function rampFrame(p){const fa=roadFrame(p.a),fb=roadFrame(p.b);const A=new THREE.Vector3(fa.x,hB(p.a),fa.z),B=new THREE.Vector3(fb.x,hB(p.b)+p.h,fb.z);
  const fwd=B.clone().sub(A).normalize(),right=new THREE.Vector3().crossVectors(fwd,new THREE.Vector3(0,1,0)).normalize(),up=new THREE.Vector3().crossVectors(right,fwd).normalize();
  const m=new THREE.Matrix4().makeBasis(right,up,fwd.clone().negate());const q=new THREE.Quaternion().setFromRotationMatrix(m);const len=A.distanceTo(B);return{A,B,q,len,up}}
function rampBody(ch,p){const{A,B,q,len,up}=rampFrame(p),t=2.4;const c=A.clone().add(B).multiplyScalar(.5).addScaledVector(up,-t/2);
  const body=new CANNON.Body({mass:0,material:mGround});body.addShape(new CANNON.Box(V3(p.w/2,t/2,len/2+.2)));body.position.set(c.x,c.y,c.z);body.quaternion.set(q.x,q.y,q.z,q.w);body.userData={ground:1,ramp:p};world.addBody(body);ch.bodies.push(body);
  const tex=chevTex.clone();tex.repeat.set(1,len/6);tex.needsUpdate=true;const st=stripeTex.clone();st.repeat.set(len/3,1);st.needsUpdate=true;
  const mats=[new THREE.MeshLambertMaterial({map:st}),new THREE.MeshLambertMaterial({map:st}),new THREE.MeshLambertMaterial({map:tex}),mat('#2f3337'),new THREE.MeshLambertMaterial({map:stripeTex}),mat('#2f3337')];
  const m=new THREE.Mesh(new THREE.BoxGeometry(p.w,t,len+.4),mats);m.position.copy(c);m.quaternion.copy(q);m.castShadow=true;m.receiveShadow=true;add(ch,m);
  // support legs under the lip
  const lipY=B.y,gy=hB(p.b);if(lipY-gy>1.2)for(const s of[-1,1]){const f=roadFrame(p.b);box(.5,lipY-gy,.5,B.x+f.rx*s*(p.w/2-.6),gy+(lipY-gy)/2,B.z+f.rz*s*(p.w/2-.6),'#8b9196',null).parent||add(ch,lastBox)}}
let lastBox=null;
function solid(ch,w,h,l,x,y,z,ry,shape){const b=new CANNON.Body({mass:0,material:mGround});b.addShape(shape||new CANNON.Box(V3(w/2,h/2,l/2)));b.position.set(x,y,z);if(ry)b.quaternion.setFromEuler(0,ry,0);b.userData={ground:1,wall:1};world.addBody(b);ch.bodies.push(b);return b}
function canHalf(){const e=renderer.extensions;return renderer.capabilities.isWebGL2&&(e.has('EXT_color_buffer_float')||e.has('EXT_color_buffer_half_float'))}
function water(w,l,c,op){if(QL===2&&!window.__NOFX&&canHalf()){try{const r=new Reflector(new THREE.PlaneGeometry(w,l),{textureWidth:512,textureHeight:512,color:new THREE.Color(c).multiplyScalar(.75),clipBias:.003});r.userData.reflector=1;return r}catch(e){}}
  return new THREE.Mesh(new THREE.PlaneGeometry(w,l),mat(c,{transparent:true,opacity:op}))}
function landmarks(ch){const d0=ch.d0,inC=d=>d>=d0&&d<d0+CL;
  if(inC(2950)){const d=2950,x=cX(d)-24,y=terrainH(x,d);const g=new THREE.Group();g.position.set(x,y,-d);const wheel=new THREE.Group();wheel.position.set(0,8,0);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(7,.4,6,24),mat('#7a5132'));wheel.add(rim);for(let i=0;i<8;i++){const sp=box(.5,7,.5,0,0,0,'#8f6039',wheel);sp.rotation.z=i*TAU/8;sp.position.set(Math.sin(i*TAU/8)*3.5,Math.cos(i*TAU/8)*3.5,0);sp.rotation.z=-i*TAU/8}
    wheel.rotation.y=Math.PI/2;g.add(wheel);g.userData.spin=wheel;box(10,8,10,0,4,8,'#a0663a',g);box(11,1,11,0,8.5,8,'#7a4d2c',g);add(ch,g);solid(ch,10,8,10,x,y+4,-d-8);spinners.push(wheel)}
  if(d0<=4150&&d0+CL>3700){const g=water(160,Math.min(CL,4150-Math.max(d0,3700)+2),'#4aa7d6',.85);const dm=(Math.max(d0,3700)+Math.min(d0+CL,4150))/2;
    g.rotation.x=-Math.PI/2;g.position.set(cX(dm)+90,hB(dm)-5,-dm);add(ch,g)}
  if(d0<=5600&&d0+CL>5300){for(let d=Math.max(5300,Math.ceil(d0/8)*8);d<Math.min(5600,d0+CL);d+=8){const f=roadFrame(d),g=new THREE.Group();g.position.set(f.x,hB(d),f.z);g.rotation.y=-Math.atan(dcx(d));
      box(1.2,9,8.2,-10.4,4.5,0,'#9aa1a6',g);box(1.2,9,8.2,10.4,4.5,0,'#9aa1a6',g);box(22,1.2,8.2,0,9.6,0,'#8f969b',g);const l=box(.6,.3,.6,0,8.9,0,PAL.amber,g);add(ch,g);for(const sx of[-10.4,10.4])solid(ch,1.2,9,8.2,f.x+f.rx*sx,hB(d)+4.5,f.z+f.rz*sx,g.rotation.y)}}
  if(inC(5650)){const d=5650,x=cX(d)+10.5,y=hB(d);const g=new THREE.Group();g.position.set(x,y,-d);box(.3,6,.3,0,3,0,'#8b9196',g);box(1.6,1,1.2,0,6.2,0,PAL.asphalt,g);box(.5,.5,.2,0,6.2,-.65,PAL.sky,g);add(ch,g)}
  if(GAP&&d0<=GAP.b+10&&d0+CL>GAP.a-10){for(const[dd,dir]of[[GAP.a,1],[GAP.b,-1]]){const f=roadFrame(dd);for(let k=0;k<4;k++){const pl=box(15,.4,1.6,f.x,(dir>0?GAP.y-5:HB[Math.round(GAP.b)])-.3-k*.15,f.z-dir*(1+k*1.7),'#8a5a32',null);pl.rotation.x=dir*k*.12;add(ch,pl)}}
    const rv=new THREE.Mesh(new THREE.PlaneGeometry(220,GAP.b-GAP.a+6),mat('#4aa7d6'));rv.rotation.x=-Math.PI/2;const dm=(GAP.a+GAP.b)/2;rv.position.set(cX(dm),GAP.y-128,-dm);add(ch,rv)}
  if(d0+CL>PIER_A-40){const sea=water(600,CL+2,'#3592c4',.92);sea.rotation.x=-Math.PI/2;sea.position.set(cX(d0+CL/2),SEA_Y,-(d0+CL/2));add(ch,sea);
    for(let d=Math.max(PIER_A,Math.ceil(d0/8)*8);d<Math.min(SEA_X,d0+CL);d+=8){const f=roadFrame(d);for(const s of[-1,1])box(.7,hB(d)-SEA_Y+14,.7,f.x+f.rx*s*8,(hB(d)+SEA_Y-14)/2,f.z,'#7a5132',null)&&add(ch,lastBox)}}}
const spinners=[];
{const ob=box;box=function(...a){const m=ob(...a);lastBox=m;return m}}

/* props on the road */
const PROP={cone:{s:[.55,.8,.55],m:4,pay:5,c:PAL.amber},mailbox:{s:[.5,1.3,.6],m:20,pay:15,c:PAL.sky},fence:{s:[3,1.1,.25],m:60,pay:25,c:'#b07a45'},
 box:{s:[1,1,1],m:60,pay:30,c:'#c99a5c'},barrel:{s:[.9,1.2,.9],m:90,pay:50,c:PAL.red,boom:1},rock:{s:[1.4,1.1,1.4],m:700,pay:30,c:'#8c857c'},
 logs:{s:[3.2,1.4,1.4],m:1200,pay:60,c:'#a0663a'},hydrant:{s:[.45,.8,.45],m:40,pay:15,c:PAL.red},container:{s:[6,2.6,2.5],m:3500,pay:250,c:PAL.green}};
const ZPROPS=[['cone','cone','mailbox','box'],['fence','cone','box'],['rock','box','barrel'],['logs','fence','box'],['barrel','cone','fence'],['mailbox','hydrant','cone','barrel','box'],['barrel','rock','fence'],['container','box','barrel','cone']];
function propMesh(k){const P=PROP[k],[w,h,l]=P.s,g=new THREE.Group();
  if((k==='cone'&&ASSET.Cone)||(k==='barrel'&&ASSET.Barrel)){fromAsset(k==='cone'?'Cone':'Barrel',w,h,l,0,0,0,null,g,null,true);return g}
  if(k==='cone'){const c=new THREE.Mesh(GEO.cone,mat(PAL.amber));c.scale.set(w/2,h,l/2);g.add(c);box(w*.62,h*.12,l*.62,0,0,0,'#ffffff',g);box(w,.08,l,0,-h/2+.04,0,PAL.amber,g)}
  else if(k==='barrel'){const c=new THREE.Mesh(GEO.cyl,mat(PAL.red));c.scale.set(w/2,h,l/2);g.add(c);const b=new THREE.Mesh(GEO.cyl,mat(PAL.amber));b.scale.set(w/2+.02,.14,l/2+.02);b.position.y=.2;g.add(b)}
  else if(k==='rock'){const c=new THREE.Mesh(GEO.dod,mat(P.c));c.scale.set(w/2,h/2,l/2);g.add(c)}
  else if(k==='logs'){for(let i=0;i<3;i++){const c=new THREE.Mesh(GEO.cyl,mat(i%2?'#a0663a':'#8b5631'));c.scale.set(h/3,w,h/3);c.rotation.z=Math.PI/2;c.position.set(0,(i-1)*h/3.2,0);g.add(c)}}
  else if(k==='mailbox'){box(.12,h*.6,.12,0,-h*.2,0,'#6b4a33',g);box(w,h*.35,l,0,h*.3,0,PAL.sky,g)}
  else if(k==='fence'){for(let i=0;i<4;i++)box(.15,h,.15,-w/2+i*w/3,0,0,'#b07a45',g);box(w,.18,.08,0,h*.25,0,'#c08a55',g);box(w,.18,.08,0,-h*.15,0,'#c08a55',g)}
  else if(k==='container'){box(w,h,l,0,0,0,hash2(w*99,Math.random()*99)>.5?PAL.green:PAL.red,g);for(let i=1;i<8;i++)box(.08,h*.96,l+.04,-w/2+i*w/8,0,0,'rgba(0,0,0,0)'===''?'#000':'#0a5a40',g)}
  else box(w,h,l,0,0,0,P.c,g);
  g.traverse(o=>{if(o.isMesh)o.castShadow=true});return g}
function makeProps(ch,r){const d0=ch.d0;if(d0<START_D+40-CL)return;for(let d=d0+r()*20;d<d0+CL;d+=22+r()*34*(QL===0?1.6:1)){if(d<START_D+50||d>SEA_X-15||inGap(d)||(GAP&&d>GAP.a-45&&d<GAP.b+20)||RAMPS.some(p=>d>p.a-8&&d<p.b+12))continue;
    const z=zoneAt(d),k=ZPROPS[z][Math.floor(r()*ZPROPS[z].length)],u=k==='mailbox'||k==='hydrant'||k==='fence'||k==='container'?(r()<.5?-1:1)*(7.2+r()*1.2):(r()-.5)*13;
    const n=k==='cone'?3+Math.floor(r()*3):1;for(let i=0;i<n;i++)addProp(ch,k,d+i*1.6,u+(k==='cone'?(i%2)*.8:0))}}
function addProp(ch,k,d,u){const P=PROP[k],[w,h,l]=P.s,f=roadFrame(d),x=f.x+f.rx*u,z=f.z+f.rz*u,y=hB(-z)+h/2+.08;
  const body=new CANNON.Body({mass:P.m,material:mProp,allowSleep:true,sleepSpeedLimit:.3,sleepTimeLimit:.4});body.addShape(new CANNON.Box(V3(w/2,h/2,l/2)));body.position.set(x,y,z);
  body.quaternion.setFromEuler(0,-Math.atan(dcx(d)),0);body.linearDamping=.05;body.angularDamping=.1;world.addBody(body);body.sleep();
  const mesh=propMesh(k);mesh.position.copy(body.position);mesh.quaternion.copy(body.quaternion);scene.add(mesh);const p={k,body,mesh,hit:0};body.userData={prop:p};ch.props.push(p);return p}

/* ---------- trucks ---------- */
const TCOL={rustbucket:['#d08a2e','#a8691f'],dunehopper:[PAL.mint,'#2fb57c'],mule:[PAL.white,PAL.green],gravelgus:[PAL.asphalt,PAL.amber],ladderblaze:[PAL.red,'#ffffff'],roadrunner:[PAL.green,PAL.white],nightowl:[PAL.asphalt,PAL.green]};
function buildModel(T){let noWin=false,noLights=false;const g=new THREE.Group(),L=T.len,Wd=T.wid,h=T.h,yb=-.35*h,yt=.65*h,[c1,c2]=TCOL[T.id],deform=[],parts=[],cargo=[];const fz=-L/2,bz=L/2;
  const cabA=(w,hh,l,x,y,z,c)=>{const m=fromAsset('Cab',w,hh,l,x,y,z,c,g);if(m&&m!==true){noWin=true;return m}return dbox(w,hh,l,x,y,z,c,g)};
  const win=(w,hh,x,y,z,rx)=>{if(noWin)return null;const m=box(w,hh,.12,x,y,z,'#9fd3ea',g);if(rx)m.rotation.x=rx;return m};
  const lights=()=>{if(noLights)return;box(.4,.25,.1,-Wd/2+.35,yb+.75,fz-.03,'#fff6d8',g);box(.4,.25,.1,Wd/2-.35,yb+.75,fz-.03,'#fff6d8',g);box(.35,.22,.1,-Wd/2+.3,yb+.7,bz+.03,PAL.red,g);box(.35,.22,.1,Wd/2-.3,yb+.7,bz+.03,PAL.red,g)};
  const bumpers=()=>{parts.push(box(Wd+.1,.3,.3,0,yb+.25,fz-.1,'#9aa1a8',g),box(Wd+.1,.3,.3,0,yb+.25,bz+.1,'#9aa1a8',g));parts.push(box(.15,.3,.4,-Wd/2-.12,yt-.55,fz+1.6,'#2b2f33',g),box(.15,.3,.4,Wd/2+.12,yt-.55,fz+1.6,'#2b2f33',g))};
  box(Wd*.8,.35,L*.92,0,yb+.1,0,'#2b2f33',g);
  switch(T.id){
   case'rustbucket':case'dunehopper':{const pk=fromAsset('Pickup',Wd,.9+h*.45,L,0,yb+.15+(.9+h*.45)/2,0,c1,g);if(pk&&pk!==true){deform.push(pk);noWin=true;noLights=true}else{deform.push(dbox(Wd,.95,L,0,yb+.62,0,c1,g),dbox(Wd*.96,h*.45,1.9,0,yb+1.05+h*.22,fz+2.35,c1,g));box(Wd*.9,.08,2.2,0,yb+1.12,bz-1.2,c2,g)}
     win(Wd*.86,h*.32,0,yb+1.05+h*.26,fz+1.38,-.35);win(.1,h*.3,-Wd*.49,yb+1.1+h*.22,fz+2.35);win(.1,h*.3,Wd*.49,yb+1.1+h*.22,fz+2.35);
     if(T.id==='rustbucket'&&!noWin){for(let i=0;i<5;i++)box(.5,.06,.5,(hash2(i,1)-.5)*Wd*.8,yb+1.1,(hash2(i,2)-.5)*L*.8,'#8a4e1c',g)}
     else{parts.push(box(Wd*.9,.12,.12,0,yb+1.05+h*.5,fz+3.4,PAL.ink,g));for(const s of[-1,1])box(.12,h*.45,.12,s*Wd*.42,yb+1.05+h*.25,fz+3.4,PAL.ink,g);const lb=box(1.4,.18,.3,0,yb+1.1+h*.45,fz+2,PAL.ink,g);parts.push(lb);for(let i=0;i<4;i++)box(.22,.14,.08,-.5+i*.33,yb+1.1+h*.45,fz+1.84,PAL.amber,g)}
     bumpers();lights();break}
   case'mule':deform.push(dbox(Wd,h*.62,L-2,0,yb+.4+h*.31,bz-(L-2)/2,c1,g),cabA(Wd,h*.55,2.1,0,yb+.3+h*.27,fz+1.05,c1));box(Wd+.02,.3,L-2,0,yb+.4+h*.31,bz-(L-2)/2,PAL.green,g);win(Wd*.86,h*.2,0,yb+.3+h*.44,fz+.25,-.5);bumpers();lights();
     for(let i=0;i<T.cargo.n;i++)cargo.push(box(.6,.5,.6,(i%2?.4:-.4),yb+.65+Math.floor(i/4)*.55,bz-1-(i%4)*1,'#c99a5c',g));cargo.forEach(c=>c.visible=false);break;
   case'gravelgus':{deform.push(cabA(Wd,h*.62,2.3,0,yb+.3+h*.31,fz+1.15,c1));box(Wd+.02,.25,2.3,0,yb+.3+h*.6,fz+1.15,PAL.amber,g);win(Wd*.86,h*.2,0,yb+.3+h*.45,fz+.03,-.3);
     const bed=dbox(Wd,1.3,L-2.6,0,yb+1,bz-(L-2.6)/2,PAL.amber,g);deform.push(bed);box(Wd*.86,.1,L-3,0,yb+1.66,bz-(L-2.6)/2,'#5a5f64',g);
     for(let i=0;i<T.cargo.n;i++){const m=new THREE.Mesh(GEO.sph,mat(i%2?'#9a948b':'#7f7a72'));m.scale.setScalar(.34);m.position.set((hash2(i,3)-.5)*Wd*.7,yb+1.85,bz-.6-(i/T.cargo.n)*(L-3.4));g.add(m);cargo.push(m)}bumpers();lights();break}
   case'ladderblaze':deform.push(dbox(Wd,h*.65,L,0,yb+.3+h*.33,0,c1,g),dbox(Wd,h*.2,2.8,0,yb+.3+h*.75,fz+1.4,c1,g));win(Wd*.86,h*.24,0,yb+.3+h*.62,fz+.01,-.2);box(Wd+.02,.18,L,0,yb+.6,0,'#ffffff',g);
     for(const s of[-1,1])box(.14,.14,L-1.5,s*.5,yt+.15,1.2,'#e9eef0',g);for(let i=0;i<14;i++)box(1,.08,.08,0,yt+.15,-L/2+3+i*.6,'#e9eef0',g);
     {const lb=box(1.6,.2,.4,0,yb+.3+h*.87,fz+1,PAL.ink,g);parts.push(lb);g.userData.siren=[box(.35,.18,.3,-.45,yb+.3+h*.92,fz+1,PAL.red,g),box(.35,.18,.3,.45,yb+.3+h*.92,fz+1,'#ffffff',g)]}
     for(let i=0;i<T.cargo.n;i++)cargo.push(box(.7,.7,.7,(i%2?.5:-.5),yb+.3+h*.7,bz-1-Math.floor(i/2)*1.1,PAL.amber,g));bumpers();lights();break;
   case'roadrunner':case'nightowl':{const ow=T.id==='nightowl',cabL=ow?5.6:4.2,tl=L-cabL-.6,tz=bz-tl/2;
     deform.push(dbox(Wd,h*.82,tl,0,yb+.75+h*.41,tz,ow?PAL.green:PAL.white,g));
     if(ow)for(let i=0;i<Math.floor(tl/.9);i++)box(.06,h*.78,.06,Wd/2+.02,yb+.75+h*.41,bz-.5-i*.9,PAL.greenD,g),box(.06,h*.78,.06,-Wd/2-.02,yb+.75+h*.41,bz-.5-i*.9,PAL.greenD,g);
     else box(Wd+.02,.35,tl,0,yb+.75+h*.3,tz,PAL.sky,g);
     const cab=cabA(Wd,h*(ow?.8:.68),cabL,0,yb+.3+h*(ow?.4:.34),fz+cabL/2,ow?PAL.asphalt:PAL.green);deform.push(cab);
     win(Wd*.86,h*.22,0,yb+.3+h*(ow?.62:.52),fz+.02,-.12);box(Wd+.02,.3,cabL,0,yb+.55,fz+cabL/2,ow?PAL.sky:PAL.amber,g);
     parts.push(box(.25,1.8,.25,Wd/2-.2,yb+.3+h*(ow?.8:.68)+.6,fz+cabL-.5,'#b9c0c6',g));
     for(let i=0;i<T.cargo.n;i++)cargo.push(ow?box(Wd*.9,1.2,2.4,0,yb+1.4,tz-tl/2+1.6+i*3,PAL.red,g):box(1,1,1,(i%2?.5:-.5),yb+1.3+Math.floor(i/6)*1.05,bz-1-(i%6)*1.2,'#c49253',g));cargo.forEach(c=>c.visible=false);
     bumpers();lights();break}}
  g.traverse(o=>{if(o.isMesh){o.castShadow=true}});return{g,deform,parts,cargo,yb,yt}}
function wheelMesh(r,w){if(ASSET.Wheel){const g=new THREE.Group();fromAsset('Wheel',w,r*2,r*2,0,0,0,null,g,null,true);return g}const g=new THREE.Group();const t=new THREE.Mesh(GEO.wheel,mat('#1c1f22'));t.scale.set(w,r,r);g.add(t);const hb=new THREE.Mesh(GEO.wheel,mat('#c9ced3'));hb.scale.set(w+.04,r*.55,r*.55);g.add(hb);
  const sp=box(w+.06,r*.2,r*1.05,0,0,0,'#555a60',g);g.traverse(o=>{if(o.isMesh)o.castShadow=true});return g}
function makeTruck(T,d){const l=lv(T.id),mot=1+.05*l[1];const mass=T.mass*1000;
  const body=new CANNON.Body({mass,material:mBody});const h=T.h;
  const cdr=h*.32;body.addShape(new CANNON.Box(V3(T.wid/2,h*.4,T.len/2)),V3(0,.25*h+cdr,0));
  const f=roadFrame(d);body.position.set(f.x,hB(d)+T.r+.35+.35*h+.2-cdr,f.z);body.quaternion.setFromEuler(0,-Math.atan(dcx(d)),0);
  body.angularDamping=.25;body.linearDamping=.005;body.userData={truck:1};
  const veh=new CANNON.RaycastVehicle({chassisBody:body,indexRightAxis:0,indexUpAxis:1,indexForwardAxis:2});
  const rest=T.soft?.55:.38,wo={radius:T.r,directionLocal:V3(0,-1,0),suspensionStiffness:T.soft?26:42,suspensionRestLength:rest,frictionSlip:2.6,dampingRelaxation:2.2,dampingCompression:3.6,
    maxSuspensionForce:mass*GRAV*8,rollInfluence:.02,axleLocal:V3(1,0,0),maxSuspensionTravel:rest*.9,customSlidingRotationalSpeed:-30,useCustomSlidingRotationalSpeed:true};
  T.axles.forEach(ax=>{for(const s of[-1,1])veh.addWheel(Object.assign({},wo,{chassisConnectionPointLocal:V3(s*(T.wid/2-.25),-.35*h+.15+cdr,-ax)}))});
  veh.addToWorld(world);
  const M=buildModel(T);{const root=new THREE.Group();root.add(M.g);M.g.position.y=cdr;root.userData=M.g.userData;M.g=root}scene.add(M.g);const wheels=veh.wheelInfos.map(()=>{const m=wheelMesh(T.r,.42+T.r*.25);scene.add(m);return m});
  const t={T,body,veh,M,wheels,str:T.str*(1+.08*l[0]),top:T.top*mot,acc:3.4*mot,tank:2.6*(1+.1*l[2]),ram:Math.min(.9,.1*l[3]),fins:(1+.08*l[4])*(T.air||1),meter:1+.1*l[5],
    nitro:2.6*(1+.1*l[2]),cdr,dmg:0,wreck:false,air:0,rot:[0,0,0],flips:0,rolls:0,spins:0,stop:0,upside:0,cargo:T.cargo?T.cargo.n:0,boost:0,vyPrev:0,steer:0,hitCd:new Map(),freeWheels:[]};
  t.cd=GRAV*.14/Math.pow(t.top*.85,2);
  body.addEventListener('collide',e=>onTruckHit(t,e));
  return t}
function syncTruck(t){const b=t.body;t.M.g.position.copy(b.position);t.M.g.quaternion.copy(b.quaternion);if(!t.wreck)for(let i=0;i<t.wheels.length;i++){t.veh.updateWheelTransform(i);const tr=t.veh.wheelInfos[i].worldTransform;t.wheels[i].position.copy(tr.position);t.wheels[i].quaternion.copy(tr.quaternion)}}
function removeTruck(t){if(!t)return;if(!t.wreck)t.veh.removeFromWorld(world);else world.removeBody(t.body);scene.remove(t.M.g);t.wheels.forEach(w=>scene.remove(w));t.freeWheels.forEach(w=>{world.removeBody(w.body);scene.remove(w.mesh)})}
const _q=new CANNON.Quaternion(),_v=new CANNON.Vec3();
function localOf(t,v){return t.body.quaternion.conjugate(_q).vmult(v,new CANNON.Vec3())}
function worldOf(t,x,y,z){return t.body.pointToWorldFrame(V3(x,y,z))}
function speedOf(b){return b.velocity.length()}
function upY(t){return t.body.quaternion.vmult(V3(0,1,0),_v).y}
function onTruckHit(t,e){if(!run||run.over)return;const o=e.body,ud=o.userData||{};let v=Math.abs(e.contact.getImpactVelocityAlongNormal());
  const key=o.id,now=run.time;if((t.hitCd.get(key)||-9)>now-.25&&!ud.ground)return;t.hitCd.set(key,now);
  const isBi=e.contact.bi===t.body,rp=isBi?e.contact.ri:e.contact.rj;const wp=t.body.position.vadd(rp);
  if(ud.car){const c=ud.car;if(!c.hit){c.hit=1;freeCar(c);event('smash',c.pay,'SMASH!',{c:PAL.amber,big:1.15});SFX.crash(.8);shake(.6)}
    const dm=c.m/(t.body.mass+c.m)*v*2/(t.str*(1+t.ram));damage(t,dm,v,wp,rp);burst(wp,20,[1,.8,.3],.25,.5,6);return}
  if(ud.prop){const p=ud.prop;if(!p.hit){p.hit=1;const P=PROP[p.k];if(P.boom){boom(p,t)}else{SFX.smash();event('prop',P.pay,P.pay>=60?'SMASH!':'',{nolink:P.pay<25});}
      if(P.m>300)damage(t,P.m/t.body.mass*v*2.2/(t.str*(1+t.ram)),v,wp,rp)}return}
  if(ud.ground){if(speedOf(t.body)>8&&Math.random()<.3)sparks(wp,2);if(v>(t.gHit?t.gHit.v:0))t.gHit={v,wp:wp.clone(),rp:rp.clone()}}}
function damage(t,d,v,wp,rp){if(t.wreck||d<=0||!run)return;t.dmg+=d;if(d>2){shake(Math.min(1.2,d*.05));if(rp)dent(t,rp,Math.min(1,d/12))}
  if(d>4&&t.M.parts.length&&Math.random()<.55)detach(t,rp);if(d>2&&t.cargo>0&&Math.random()<.5)spill(t,1+Math.floor(d/7));
  if(d>14)slowmo(.35,.45);
  if(t.dmg>=100){t.dmg=100;wreck(t,v)}}
function dent(t,rp,k){const lp=localOf(t,rp);lp.y-=t.cdr;for(const m of t.M.deform){const ga=m.geometry.attributes.position,c=m.position;if((m.userData.dent||0)>1.6)continue;let moved=0;
    for(let i=0;i<ga.count;i++){const x=ga.getX(i)+c.x,y=ga.getY(i)+c.y,z=ga.getZ(i)+c.z,dx=x-lp.x,dy=y-lp.y,dz=z-lp.z,dist=Math.hypot(dx,dy,dz);if(dist<1.5){const f=(1-dist/1.5)*.32*k;
      const nx=-lp.x,ny=-lp.y*.4,nz=-lp.z*.25,nl=Math.hypot(nx,ny,nz)||1;ga.setXYZ(i,ga.getX(i)+nx/nl*f,ga.getY(i)+ny/nl*f,ga.getZ(i)+nz/nl*f);moved=1}}
    if(moved){ga.needsUpdate=true;m.geometry.computeVertexNormals();m.userData.dent=(m.userData.dent||0)+.2*k}}}
const debris=[];
function launch(mesh,shape,mass,pos,quat,vel,life){scene.add(mesh);const b=new CANNON.Body({mass,material:mProp});b.addShape(shape);b.position.copy(pos);if(quat)b.quaternion.copy(quat);b.velocity.copy(vel);
  b.angularVelocity.set(R(-6,6),R(-6,6),R(-6,6));b.linearDamping=.02;world.addBody(b);const d={mesh,body:b,life:life||8};debris.push(d);if(debris.length>70){const o=debris.shift();world.removeBody(o.body);scene.remove(o.mesh)}return d}
function detachMesh(t,m,mass,boost){const wp=new THREE.Vector3(),wq=new THREE.Quaternion(),ws=new THREE.Vector3();m.updateWorldMatrix(true,false);m.matrixWorld.decompose(wp,wq,ws);m.parent.remove(m);
  m.position.set(0,0,0);m.quaternion.identity();const holder=new THREE.Group();holder.add(m);const sc=m.scale.clone();const half=V3(Math.max(.08,sc.x/2),Math.max(.08,sc.y/2),Math.max(.08,sc.z/2));
  if(m.geometry===GEO.sph)half.set(sc.x,sc.x,sc.x);const v=t.body.velocity.clone();v.x+=R(-3,3);v.y+=R(2,6)+(boost||0);v.z+=R(-3,3);
  return launch(holder,new CANNON.Box(half),mass,V3(wp.x,wp.y,wp.z),new CANNON.Quaternion(wq.x,wq.y,wq.z,wq.w),v)}
function detach(t,rp){let best=null,bd=1e9;const lp=rp?localOf(t,rp):V3(0,0,0);for(const m of t.M.parts){const d=m.position.distanceTo(new THREE.Vector3(lp.x,lp.y,lp.z));if(d<bd){bd=d;best=m}}
  if(!best)return;t.M.parts.splice(t.M.parts.indexOf(best),1);detachMesh(t,best,40,2)}
function spill(t,n){n=Math.min(n,t.cargo);if(n<=0)return;const C=t.T.cargo;t.cargo-=n;
  for(let i=0;i<n;i++){const m=t.M.cargo.pop();if(!m)break;m.visible=true;detachMesh(t,m,C.k==='container'?2500:C.k==='rock'?60:80,3)}
  event('cargo',20*C.v*n,'CARGO SPILL x'+n,{sum:n})}
function boom(p,t){SFX.boom();const pos=p.body.position;world.removeBody(p.body);scene.remove(p.mesh);burst(pos,50,[1,.6,.15],.6,.9,10);smoke(pos,14);
  const dv=t.body.position.vsub(pos);const dist=Math.max(1,dv.length());dv.normalize();t.body.applyImpulse(V3(dv.x*t.body.mass*3/dist,t.body.mass*7/Math.sqrt(dist),dv.z*t.body.mass*3/dist),V3(R(-1,1),0,R(-1,1)));
  damage(t,5/t.str,6,null,null);shake(1.2);event('boom',PROP.barrel.pay,'BOOM!',{c:PAL.red,big:1.2});flash=.25}
function wreck(t,v){if(t.wreck)return;t.wreck=true;const sp=Math.max(v||0,speedOf(t.body));run.bigCrash=Math.max(run.bigCrash,sp);run.wreckT=0;shake(1.6);SFX.crash(2);slowmo(.3,.7);pop('WRECKED!','',PAL.red,1.4);
  const vel=t.body.velocity.clone(),av=t.body.angularVelocity.clone();t.veh.wheelInfos.forEach((wi,i)=>{t.veh.updateWheelTransform(i);const tr=wi.worldTransform;const mesh=t.wheels[i];
    const sh=new CANNON.Cylinder(t.T.r,t.T.r,.5,10);const b=new CANNON.Body({mass:60,material:mProp});b.addShape(sh,V3(0,0,0),new CANNON.Quaternion().setFromEuler(0,0,Math.PI/2));b.position.copy(tr.position);b.quaternion.copy(tr.quaternion);
    b.velocity.set(vel.x+R(-4,4),vel.y+R(2,7),vel.z+R(-4,4));b.angularVelocity.set(R(-10,10),R(-3,3),R(-10,10));world.addBody(b);t.freeWheels.push({body:b,mesh})});
  t.veh.removeFromWorld(world);world.addBody(t.body);t.body.velocity.copy(vel);t.body.angularVelocity.copy(av);
  while(t.M.parts.length)detachMesh(t,t.M.parts.pop(),40,3);if(t.cargo>0)spill(t,t.cargo);smoke(t.body.position,20);
  if(!run.ejected&&S.set.auto!==0&&sp>8)eject(true)}

/* particles */
const PMAX=700,pPos=new Float32Array(PMAX*3),pCol=new Float32Array(PMAX*4),pSize=new Float32Array(PMAX),pData=[];for(let i=0;i<PMAX;i++){pPos[i*3+1]=-1e5;pData.push({l:0})}
const pGeo=new THREE.BufferGeometry();pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3));pGeo.setAttribute('pcol',new THREE.BufferAttribute(pCol,4));pGeo.setAttribute('psize',new THREE.BufferAttribute(pSize,1));
const pMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:'attribute vec4 pcol;attribute float psize;varying vec4 vc;void main(){vc=pcol;vec4 mv=modelViewMatrix*vec4(position,1.0);gl_PointSize=psize*(420.0/max(1.0,-mv.z));gl_Position=projectionMatrix*mv;}',
  fragmentShader:'varying vec4 vc;void main(){vec2 d=gl_PointCoord-0.5;if(dot(d,d)>0.25)discard;gl_FragColor=vc;}'});
const pts=new THREE.Points(pGeo,pMat);pts.frustumCulled=false;scene.add(pts);let pNext=0;
function emit(x,y,z,vx,vy,vz,c,size,life,g){const i=pNext;pNext=(pNext+1)%PMAX;const p=pData[i];Object.assign(p,{x,y,z,vx,vy,vz,c,size,l:life,m:life,g:g==null?-GRAV*.6:g})}
function burst(pos,n,c,size,life,sp){for(let i=0;i<n;i++)emit(pos.x,pos.y,pos.z,R(-sp,sp),R(0,sp),R(-sp,sp),c,size*R(.5,1.2),life*R(.6,1.2))}
function sparks(pos,n){for(let i=0;i<n;i++)emit(pos.x,pos.y+.1,pos.z,R(-5,5),R(1,6),R(-5,5),[1,.85,.35],R(.08,.18),R(.25,.6))}
function smoke(pos,n){for(let i=0;i<n;i++)emit(pos.x+R(-1,1),pos.y+R(0,1),pos.z+R(-1,1),R(-1,1),R(1,3),R(-1,1),[.45,.47,.5],R(.8,1.6),R(1,2),.5)}
function dust(pos,n){for(let i=0;i<n;i++)emit(pos.x+R(-1.5,1.5),pos.y+.2,pos.z+R(-1.5,1.5),R(-2,2),R(.5,2),R(-2,2),[.85,.8,.72],R(.6,1.2),R(.6,1.1),.3)}
function stepParticles(dt){for(let i=0;i<PMAX;i++){const p=pData[i];if(p.l<=0){if(pPos[i*3+1]>-1e4)pPos[i*3+1]=-1e5;continue}p.l-=dt;p.vy+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
  pPos[i*3]=p.x;pPos[i*3+1]=p.l>0?p.y:-1e5;pPos[i*3+2]=p.z;const a=clamp(p.l/p.m,0,1);pCol[i*4]=p.c[0];pCol[i*4+1]=p.c[1];pCol[i*4+2]=p.c[2];pCol[i*4+3]=a*(p.g>0?.7:1);pSize[i]=p.size*(p.g>0?(2-a):1)}
  pGeo.attributes.position.needsUpdate=true;pGeo.attributes.pcol.needsUpdate=true;pGeo.attributes.psize.needsUpdate=true}

/* ---------- traffic ---------- */
const CARC=[PAL.sky,PAL.red,PAL.white,PAL.mint,PAL.amber,'#b9c0c6'];
function carModel(k,c){const g=new THREE.Group();const D={car:[2,1.45,4.3],van:[2.2,2.3,5.2],bus:[2.6,3,11]}[k],[w,h,l]=D;
  const an={car:'Sedan',van:'Van',bus:'Bus'}[k];if(ASSET[an])fromAsset(an,w+.04,h-.25,l,0,.125,0,c,g,null,true);
  else if(k==='car'){box(w,.8,l,0,-h/2+.65,0,c,g);box(w*.9,.6,l*.5,0,-h/2+1.35,.15,c,g);box(w*.92,.45,l*.08,0,-h/2+1.3,-l*.27,'#9fd3ea',g)}
  else if(k==='van'){box(w,h-.4,l,0,.2,0,c,g);box(w*.92,.6,.1,0,.6,-l/2-.02,'#9fd3ea',g);box(w+.02,.25,l,0,-.1,0,PAL.red,g)}
  else{box(w,h-.4,l,0,.2,0,c,g);box(w+.02,.25,l,0,-.1,0,PAL.ink,g);for(let i=0;i<6;i++)for(const s of[-1,1])box(.06,.7,1.2,s*(w/2+.02),.8,-l/2+1.4+i*1.6,'#9fd3ea',g)}
  for(const zz of[-l/2+.9,l/2-.9])for(const s of[-1,1]){const wm=wheelMesh(.4,.3);wm.position.set(s*(w/2-.1),-h/2+.4,zz);g.add(wm)}
  g.traverse(o=>{if(o.isMesh)o.castShadow=true});return{g,w,h,l}}
function spawnCar(d,u,dir,k){k=k||'car';const c=k==='bus'?PAL.amber:k==='van'?PAL.white:CARC[Math.floor(Math.random()*CARC.length)];const M=carModel(k,c);
  const m={car:1300,van:2500,bus:9000}[k],pay={car:150,van:200,bus:250}[k];
  const body=new CANNON.Body({mass:m,material:mBody,type:CANNON.Body.KINEMATIC});body.addShape(new CANNON.Box(V3(M.w/2,M.h/2,M.l/2)));world.addBody(body);scene.add(M.g);
  const car={d,u,dir,v:dir<0?R(8,12):R(6,9),k,m,pay,body,mesh:M.g,dim:M,hit:0,free:0,passed:0,lastLat:99};body.userData={car};placeCar(car);run.traffic.push(car);return car}
function placeCar(c){const f=roadFrame(c.d),x=f.x+f.rx*c.u,z=f.z+f.rz*c.u,y=hB(c.d)+c.dim.h/2+.38;const yaw=-Math.atan(dcx(c.d))+(c.dir<0?Math.PI:0),pitch=Math.atan(slopeD(c.d))*(c.dir<0?-1:1);
  c.body.position.set(x,y,z);const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));c.body.quaternion.set(q.x,q.y,q.z,q.w);
  c.body.velocity.set(c.dir*c.v*f.fx,c.dir*c.v*slopeD(c.d),c.dir*c.v*f.fz)}
function freeCar(c){if(c.free)return;c.free=1;c.body.type=CANNON.Body.DYNAMIC;c.body.mass=c.m;c.body.updateMassProperties();c.body.wakeUp();c.body.linearDamping=.02;c.body.angularDamping=.1;c.body.aabbNeedsUpdate=true}
function stepTraffic(t,dt){const td=run.dist+START_D,tp=t.body.position;
  // spawn
  const z=zoneAt(td),dens=z===0?0:z>=5?1.4:1;if(dens&&run.time-run.lastSpawn>(1.6/dens)&&run.traffic.filter(c=>!c.hit&&c.d>td).length<(QL===0?4:7)){run.lastSpawn=run.time;const d=td+230+R(0,60);
    if(!inGap(d)&&!(GAP&&d>GAP.a-40&&d<GAP.b+20)&&d<SEA_X-40&&!RAMPS.some(p=>d>p.a-10&&d<p.b+20)){const lane=[-5.4,-1.8,1.8,5.4][Math.floor(Math.random()*4)];spawnCar(d,lane,lane<0?-1:1,z>=5&&Math.random()<.2?'bus':Math.random()<.3?'van':'car')}}
  for(let i=run.traffic.length-1;i>=0;i--){const c=run.traffic[i];
    const cdd=c.free?-c.body.position.z:c.d;if(cdd<td-90||cdd>td+420){world.removeBody(c.body);scene.remove(c.mesh);run.traffic.splice(i,1);continue}
    if(!c.free){c.d+=c.v*c.dir*dt;placeCar(c);
      const dx=c.body.position.x-tp.x,dz=c.body.position.z-tp.z,dist=Math.hypot(dx,dz);if(dist<(c.dim.l+t.T.len)/2+2.5&&!t.wreck)freeCar(c)}
    else if(!c.hit){const dist=c.body.position.distanceTo(tp);if(dist>(c.dim.l+t.T.len)/2+6&&Math.abs(c.body.quaternion.vmult(V3(0,1,0)).y)>.95){c.free=0;c.body.type=CANNON.Body.KINEMATIC;c.body.updateMassProperties();c.d=-c.body.position.z}}
    // near misses
    if(!c.hit&&!c.passed){const rel=-c.body.position.z-(-tp.z);if(rel<0){c.passed=1;const f=roadFrame(-tp.z),lat=Math.abs((c.body.position.x-tp.x)*f.rx+(c.body.position.z-tp.z)*f.rz);
      if(lat<(c.dim.w+t.T.wid)/2+2.8&&speedOf(t.body)>13.4&&!t.wreck)event('near',40,'NEAR MISS')}}
    c.mesh.position.copy(c.body.position);c.mesh.quaternion.copy(c.body.quaternion)}}

/* ---------- audio ---------- */
const AU={c:null,m:null,nb:null,eng:null};
function auInit(){try{if(!AU.c){const A=window.AudioContext||window.webkitAudioContext;if(!A)return;AU.c=new A();AU.m=AU.c.createGain();AU.m.connect(AU.c.destination);
  const n=AU.c.sampleRate,b=AU.c.createBuffer(1,n,n),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=Math.random()*2-1;AU.nb=b}
  AU.m.gain.value=S.set.snd?.5:0;if(AU.c.state==='suspended')AU.c.resume()}catch(e){}}
function tone(f,dur,type,vol,slide,delay){const c=AU.c;if(!c||!S.set.snd)return;try{const t=c.currentTime+(delay||0),o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f,t);
  if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,slide),t+dur);g.gain.setValueAtTime(vol||.2,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);g.connect(AU.m);o.start(t);o.stop(t+dur+.02)}catch(e){}}
function noise(dur,vol,ft,fq,delay){const c=AU.c;if(!c||!S.set.snd||!AU.nb)return;try{const t=c.currentTime+(delay||0),s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=AU.nb;f.type=ft||'lowpass';f.frequency.value=fq||1000;
  g.gain.setValueAtTime(vol||.3,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);g.connect(AU.m);s.start(t,Math.random()*.5);s.stop(t+dur+.02)}catch(e){}}
let sfxT={};const gate=(k,s)=>{if(rt-(sfxT[k]||-9)<s)return false;sfxT[k]=rt;return true};
const SFX={
 cash(){tone(1568,.09,'triangle',.16);tone(2093,.16,'triangle',.14,0,.07);noise(.05,.12,'highpass',4000)},
 hiss(){noise(.8,.28,'highpass',2600)},
 crash(k){if(!gate('crash',.12))return;k=clamp(k||1,.3,2);noise(.5*k,.45*k,'lowpass',900);tone(80,.35*k,'sine',.45*k,35)},
 smash(){if(gate('smash',.05))noise(.12,.22,'bandpass',1700)},
 boom(){noise(1,.6,'lowpass',450);tone(55,.7,'sine',.55,30)},
 horn(){tone(311,.42,'square',.09);tone(392,.42,'square',.08)},
 thud(){if(gate('thud',.2))tone(95,.16,'sine',.3,50)},
 squeak(){if(gate('sq',.1))tone(950,.09,'sine',.1,600)},
 beep(go){tone(go?990:660,go?.3:.12,'square',.09)},
 tier(n){for(let i=0;i<3;i++)tone(520*Math.pow(1.26,i+n),.09,'triangle',.12,0,i*.06)},
 buy(){tone(660,.08,'triangle',.14);tone(990,.14,'triangle',.14,0,.08)},
 no(){tone(150,.14,'square',.07)},
 splash(){noise(1.2,.5,'lowpass',1500)}};
function engineOn(){const c=AU.c;if(!c||AU.eng)return;try{const o=c.createOscillator(),o2=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain();o.type='sawtooth';o2.type='square';o2.detune.value=-1200;
  f.type='lowpass';f.frequency.value=380;g.gain.value=0;o.connect(f);o2.connect(f);f.connect(g);g.connect(AU.m);o.start();o2.start();AU.eng={o,o2,f,g}}catch(e){}}
function engineSet(sp,on){const e=AU.eng;if(!e)return;const t=AU.c.currentTime;e.o.frequency.setTargetAtTime(38+sp*2.2,t,.08);e.o2.frequency.setTargetAtTime(38+sp*2.2,t,.08);e.g.gain.setTargetAtTime(on&&S.set.snd?.06:0,t,.1)}
function engineOff(){const e=AU.eng;if(!e)return;AU.eng=null;try{e.g.gain.setTargetAtTime(0,AU.c.currentTime,.05);e.o.stop(AU.c.currentTime+.3);e.o2.stop(AU.c.currentTime+.3)}catch(_){}}

/* ---------- state ---------- */
let screen='depot',paused=false,run=null,res=null,gsel=S.sel,conf=0,toast=null,rt=0,flash=0,camShake=0,banner=null,pops=[];
const homeT={t:null,id:null};
function shake(k){camShake=Math.min(1.6,camShake+k)}
function pop(t,sub,c,big){pops.unshift({t,sub,c:c||PAL.white,l:1.6,big:big||1});if(pops.length>4)pops.pop()}
function slowmo(sc,dur){if(!run)return;run.slow=Math.max(run.slow,dur);run.slowS=Math.min(run.slowS<1&&run.slow>0?run.slowS:1,sc)}
function comboX(){return Math.min(5,1+.25*run.combo.n)}
function event(kind,base,label,o){if(!run||run.over)return;o=o||{};
  const zm=ZONES[run.zone].m,cx=o.nocombo?1:comboX(),amt=base*zm*cx;
  run.lines[kind]=(run.lines[kind]||0)+amt;run.total+=amt;
  if(!o.nocombo&&!o.nolink){const before=Math.floor(comboX());run.combo.n++;run.combo.t=2.5;run.combo.bank+=amt;run.bestCombo=Math.max(run.bestCombo,comboX());
    const after=Math.floor(comboX());if(after>before&&after>=2){SFX.tier(after-2);pop('x'+after+' COMBO!','',PAL.amber,1.2)}if(run.truck)run.truck.nitro=Math.min(run.truck.tank,run.truck.nitro+.3)}
  if(label)pop(label,'+'+money(amt),o.c||PAL.mint,o.big||1);run.count[kind]=(run.count[kind]||0)+(o.sum||1)}

/* ---------- runs ---------- */
function clearWorldRun(){if(!run)return;removeTruck(run.truck);for(const c of run.traffic){world.removeBody(c.body);scene.remove(c.mesh)}if(run.dusty){world.removeBody(run.dusty.body);scene.remove(run.dusty.mesh)}
  for(const d of debris){world.removeBody(d.body);scene.remove(d.mesh)}debris.length=0}
function syncProps(){for(const ch of chunks.values())for(const p of ch.props)if(p.body.sleepState!==CANNON.Body.SLEEPING||p.moved!==p.body.world){p.moved=p.body.world;p.mesh.position.copy(p.body.position);p.mesh.quaternion.copy(p.body.quaternion)}}
function resetProps(){for(const[c,ch]of chunks){disposeChunk(ch)}chunks.clear()}
function startRun(){auInit();clearWorldRun();hideHome();resetProps();const T=pickT();S.sel=T.id;
  ensureChunks(START_D,260);for(let i=0;i<6;i++)ensureChunks(START_D,260);
  run={T,time:0,phase:'count',cd:2.4,x0:START_D,maxD:START_D,zone:0,zseen:[1,0,0,0,0,0,0,0],lines:{dist:0},count:{},total:0,combo:{n:0,t:0,bank:0},bestCombo:1,
    topSp:0,bigCrash:0,ejected:false,dusty:null,traffic:[],over:false,slow:0,slowS:1,reason:'',trap:0,dist:0,finished:false,wreckT:0,lastSpawn:0,fallT:0,airTotal:0};
  run.truck=makeTruck(T,START_D);pops=[];screen='run';paused=false;banner={i:0,l:2.4};engineOn();camSnap=true}
function endRun(reason){if(!run||run.over)return;run.over=true;run.reason=reason;engineOff();
  const t=run.truck,T=run.T;const L={};const add=(k,n,v,c)=>{if(v>0||k==='dist')L[k]={n,v,c}};
  add('dist','Distance',run.lines.dist,num(run.dist)+' m');add('speed','Top speed',Math.max(0,Math.round(run.topSp*2.237)-40)*2,spd(run.topSp));
  add('air','Air time',(run.lines.air||0)+(run.lines.clean||0),run.airTotal.toFixed(1)+' s');add('flip','Flips and rolls',run.lines.flip||0,(run.count.flip||0)+'');
  add('near','Near misses',run.lines.near||0,(run.count.near||0)+'');add('smash','Smashes',(run.lines.smash||0)+(run.lines.prop||0)+(run.lines.boom||0),((run.count.smash||0)+(run.count.prop||0)+(run.count.boom||0))+'');
  add('cargo','Cargo spill',run.lines.cargo||0,(run.count.cargo||0)+' pieces');add('damage','Truck damage',Math.round(t.dmg)*8,Math.round(t.dmg)+'%');
  add('driver','Driver bonus',(run.lines.driver||0)+(run.lines.fly||0),run.dusty?num(run.dusty.dist)+' m, '+run.dusty.bumps+' bumps':'');
  add('crash','Big crash',run.bigCrash>0?Math.round(run.bigCrash*2.237)*T.wc*3:0,run.bigCrash>0?spd(run.bigCrash)+' hit':'');
  add('zones','Zones reached',run.zseen.reduce((s,v,i)=>s+(v?100*(i+1):0),0),(run.zseen.lastIndexOf(1)+1)+' of 8');add('finish','Finish bonus',run.finished?25000:0,'Splashdown!');
  if(run.lines.trap)add('trap','Speed trap',run.lines.trap,'flash!');
  let sub=0;for(const k in L)sub+=L[k].v;
  if(S.tut>0&&S.tut<99&&sub*T.cash*t.meter<500){L.rookie={n:'Rookie bonus',v:Math.ceil(500/(T.cash*t.meter))-sub,c:'first run'};sub+=L.rookie.v}
  let total=Math.round(sub*T.cash*t.meter);total=Math.min(total,Math.round(T.cash*250000));
  res={lines:Object.entries(L).map(([k,v])=>Object.assign({k},v)),sub,mults:[[T.name+' cash',T.cash],['Cash Meter',t.meter]],total,t:0,done:false,reason,dist:run.dist,zone:run.zseen.lastIndexOf(1),newBest:[],collected:false};
  if(run.dist>S.best.dist){S.best.dist=Math.round(run.dist);res.newBest.push('Farthest run')}if(total>S.best.pay){S.best.pay=total;res.newBest.push('Biggest payout')}
  S.reach=Math.max(S.reach||0,res.zone);S.runs++;if(S.tut>=1&&S.tut<=5){S.tut=6;tutActive=false;tutDone={}}save();
  run.endT=reason==='Run ended'?.15:1.1}
function collect(again){if(!res||res.collected)return;res.collected=true;S.cash+=res.total;S.earned+=res.total;save();SFX.cash();if(S.tut===6)S.tut=7;
  if(again&&S.tut>=99)startRun();else{clearWorldRun();run=null;screen='depot';showHome()}}
const spd=v=>S.set.mph?Math.round(v*2.237)+' mph':Math.round(v*3.6)+' km/h';

/* Dusty the crash test dummy */
function dustyModel(){const g=new THREE.Group();box(.5,.62,.3,0,0,0,'#f4f1ea',g);box(.2,.2,.32,-.12,.12,0,PAL.ink,g);box(.2,.2,.32,.12,-.12,0,PAL.ink,g);
  const head=new THREE.Mesh(GEO.sph,mat('#f4f1ea'));head.scale.setScalar(.22);head.position.y=.52;g.add(head);const hat=new THREE.Mesh(new THREE.SphereGeometry(.26,10,6,0,TAU,0,Math.PI/2),mat(PAL.amber));hat.position.y=.58;g.add(hat);
  const limbs=[];for(const[x,y,l]of[[-.33,.15,.5],[.33,.15,.5],[-.13,-.5,.6],[.13,-.5,.6]]){const p=new THREE.Group();p.position.set(x,y+(y>0?.12:.28),0);const m=box(.14,l,.14,0,-l/2,0,'#f4f1ea',p);g.add(p);limbs.push(p)}
  g.userData.limbs=limbs;g.traverse(o=>{if(o.isMesh)o.castShadow=true});return g}
function eject(auto){if(!run||run.ejected||run.over)return;const t=run.truck;run.ejected=true;const p=worldOf(t,0,t.T.h*.8+t.cdr,-t.T.len/2+1.8);
  const b=new CANNON.Body({mass:70,material:mProp});b.addShape(new CANNON.Box(V3(.25,.35,.15)));b.addShape(new CANNON.Sphere(.22),V3(0,.52,0));b.position.copy(p);
  const fwd=t.body.quaternion.vmult(V3(0,0,-1));b.velocity.set(t.body.velocity.x+fwd.x*6,t.body.velocity.y+10,t.body.velocity.z+fwd.z*6);b.angularVelocity.set(R(-8,8),R(-4,4),R(-8,8));b.linearDamping=.01;world.addBody(b);
  const mesh=dustyModel();scene.add(mesh);const d={body:b,mesh,x0:-p.z,dist:0,bumps:0,still:0,t:0,lb:0};run.dusty=d;
  b.addEventListener('collide',e=>{const v=Math.abs(e.contact.getImpactVelocityAlongNormal());if(v>3&&d.lb<=0&&run&&!run.over){d.lb=.15;if(d.bumps<20){d.bumps++;event('driver',25,d.bumps%4===1?'BUMP!':'',{c:PAL.amber});SFX.squeak()}dust(b.position,4)}});
  SFX.squeak();pop(auto?'DUSTY FLIES!':'EJECT!','',PAL.amber,1.2)}
function stepDusty(d,dt){d.t+=dt;d.lb-=dt;d.dist=Math.max(d.dist,-d.body.position.z-d.x0);if(speedOf(d.body)<.8)d.still+=dt;else d.still=0;
  d.mesh.position.copy(d.body.position);d.mesh.quaternion.copy(d.body.quaternion);const f=Math.sin(d.t*16);d.mesh.userData.limbs.forEach((l,i)=>{l.rotation.x=f*(i%2?1:-1)*(speedOf(d.body)>2?1.2:.2);l.rotation.z=(i<2?(i?-1:1)*1.1:0)})}

/* ---------- controls and the run step ---------- */
const keys={},held={};
function controls(){const k=keys;return{left:!!(k.a||k.ArrowLeft||held.left),right:!!(k.d||k.ArrowRight||held.right),gas:!!(k.w||k.ArrowUp||held.gas),brake:!!(k.s||k.ArrowDown||held.brake),nitro:!!(k.Shift||k[' ']||held.nitro)}}
const FIX=1/90;
function stepRun(dt){const t=run.truck,b=t.body,inp=controls();run.time+=dt;
  if(run.phase==='count'){run.cd-=dt;const p=Math.ceil(run.cd+.0001);if(p!==run.lastBeep&&p>0){run.lastBeep=p;SFX.beep(0)}
    for(let i=0;i<t.veh.wheelInfos.length;i++)t.veh.setBrake(t.body.mass*.5,i);world.step(FIX);syncTruck(t);if(run.cd<=0){run.phase='go';SFX.beep(1);SFX.hiss();pop('BRAKES OUT!','',PAL.amber,1.5);for(let i=0;i<t.veh.wheelInfos.length;i++)t.veh.setBrake(0,i)}return}
  if(!run.over)tutRunCheck(t);
  const alive=!t.wreck&&!run.ejected&&!run.over,sp=speedOf(b),fwd=b.quaternion.vmult(V3(0,0,-1)),vf=b.velocity.dot(fwd);
  const nw=t.veh.wheelInfos.length;let contact=t.wreck?0:(t.contact??nw);
  if(!t.wreck){const st=(inp.left?1:0)-(inp.right?1:0),maxS=lerp(.5,.085,clamp(sp/40,0,1));t.steer=lerp(t.steer,alive?st*maxS:0,1-Math.exp(-dt*6));
    for(let i=0;i<nw;i++){const ax=Math.floor(i/2);if(ax===0)t.veh.setSteeringValue(t.steer,i);
      t.veh.applyEngineForce(0,i);
      t.veh.setBrake(alive&&inp.brake?(vf>1?b.mass*9*FIX/nw*1.2:0):0,i)}
    const cf=contact/nw;if(alive&&inp.gas&&vf<t.top&&cf>0)b.applyForce(V3(fwd.x*b.mass*t.acc*cf,0,fwd.z*b.mass*t.acc*cf));
    if(alive&&inp.brake&&vf<1.5&&cf>0)b.applyForce(V3(-fwd.x*b.mass*2*cf,0,-fwd.z*b.mass*2*cf))}
  // drag, nitro, air control
  if(sp>0){const k=t.cd*sp*b.mass;b.applyForce(V3(-b.velocity.x*k,-b.velocity.y*k*.3,-b.velocity.z*k))}
  if(alive&&inp.nitro&&t.nitro>0){t.nitro=Math.max(0,t.nitro-dt);b.applyForce(V3(fwd.x*b.mass*11,Math.min(fwd.y,.15)*b.mass*11,fwd.z*b.mass*11));t.boost=1}else{t.boost=0;t.nitro=Math.min(t.tank,t.nitro+dt*.12)}
  const airborne=contact===0&&!t.wreck;
  if(!t.wreck&&contact>=nw-1){const fz=b.quaternion.vmult(V3(0,0,-1)),wr=b.angularVelocity.dot(fz);b.angularVelocity.vsub(fz.scale(wr*Math.min(1,4*dt)),b.angularVelocity)}
  if(alive&&airborne&&t.air>.12){const a=2.6*t.fins*Math.sqrt(5.4/t.T.len)*dt,pitch=inp.brake?1:0,yaw=(inp.left?1:0)-(inp.right?1:0);
    const ax=b.quaternion.vmult(V3(1,0,0));b.angularVelocity.x+=ax.x*pitch*a;b.angularVelocity.y+=ax.y*pitch*a+yaw*a*.6;b.angularVelocity.z+=ax.z*pitch*a;
    if(!pitch){// gentle help to land on the wheels
      const up=b.quaternion.vmult(V3(0,1,0)),sl=slopeD(-b.position.z),gn=V3(0,1,sl);gn.normalize();const ax2=up.cross(gn),k=10*t.fins*dt;b.angularVelocity.x+=ax2.x*k;b.angularVelocity.z+=ax2.z*k;
      const damp=1-Math.min(1,2.2*dt);b.angularVelocity.x*=damp;b.angularVelocity.z*=damp}}
  t.gHit=null;world.step(FIX);
  if(t.gHit){const gh=t.gHit;if(upY(t)<0)damage(t,.6*FIX*60/t.str,0,null,null);if(gh.v>4.5){damage(t,(gh.v-4.5)*1.7/t.str,gh.v,gh.wp,gh.rp);sparks(gh.wp,Math.min(30,gh.v*2));if(gh.v>8)SFX.crash(gh.v/16)}}
  if(!t.wreck){contact=0;for(const w of t.veh.wheelInfos)if(w.isInContact)contact++;t.contact=contact}
  // air time, flips, landings
  const inAir=contact===0&&!t.wreck;
  if(inAir){t.air+=dt;const lw=localOf(t,b.angularVelocity);t.rot[0]+=lw.x*dt;t.rot[1]+=lw.y*dt;t.rot[2]+=lw.z*dt;
    const f=Math.floor((Math.abs(t.rot[0])+.5)/TAU),rl=Math.floor((Math.abs(t.rot[2])+.5)/TAU),sn=Math.floor((Math.abs(t.rot[1])+.4)/TAU);
    if(f>t.flips){t.flips=f;event('flip',100,f>1?'FLIP x'+f+'!':'FLIP!',{c:PAL.amber,big:1.2})}if(rl>t.rolls){t.rolls=rl;event('flip',100,'BARREL ROLL!',{c:PAL.amber,big:1.2})}
    if(sn>t.spins){t.spins=sn;event('flip',60,'360 SPIN!',{c:PAL.amber})}const sl=slopeD(-b.position.z);t.vyPrev=(b.velocity.y+b.velocity.z*sl)/Math.hypot(1,sl)}
  else if(!t.wreck){if(t.air>.45){const a=t.air;run.airTotal+=a;event('air',15*a+(a>3?50:0),(a>3?'BIG AIR ':'AIR ')+a.toFixed(1)+'s',{big:a>3?1.3:1});
      const clean=upY(t)>.9&&contact>=nw-1,land=-t.vyPrev;if(clean&&land<20)event('clean',30,'CLEAN LANDING');if(land>14)damage(t,(land-14)*.6*(clean?.35:1)/t.str,land,null,null);if(land>7){SFX.thud();dust(b.position,10)}}
    t.air=0;t.rot=[0,0,0];t.flips=t.rolls=t.spins=0}
  // mega ramp slow motion
  for(const p of RAMPS)if(p.mega&&!p.done&&run.dist+START_D>p.b&&run.dist+START_D<p.b+8&&airborne){p.done=1;slowmo(.35,.5)}
  const d=-b.position.z;run.topSp=Math.max(run.topSp,run.over?0:sp);
  if(d>run.maxD){run.lines.dist+=(d-run.maxD)*.5*ZONES[zoneAt(d)].m;run.maxD=d}run.dist=Math.max(0,run.maxD-START_D);
  const z=zoneAt(d);if(z!==run.zone&&d>=run.maxD-1){run.zone=z;if(!run.zseen[z]){run.zseen[z]=1;banner={i:z,l:2.4};SFX.tier(z%3)}}
  if(run.combo.n){run.combo.t-=dt;if(run.combo.t<=0){if(run.combo.n>1)pop('COMBO BANKED',money(run.combo.bank),PAL.amber);run.combo={n:0,t:0,bank:0}}}
  if(!run.trap&&d>5650){run.trap=1;if(sp>31){run.lines.trap=200*ZONES[5].m;run.total+=run.lines.trap;pop('SPEED TRAP!','+'+money(run.lines.trap),PAL.amber,1.2);flash=.3}}
  if(t.boost&&Math.random()<.7){const p=worldOf(t,0,t.T.h*.05,t.T.len/2+.3);emit(p.x,p.y,p.z,-fwd.x*8+b.velocity.x*.6,R(0,1),-fwd.z*8+b.velocity.z*.6,Math.random()<.5?[1,.65,.14]:[1,.85,.45],R(.25,.5),.3,0)}
  if(t.dmg>45&&Math.random()<t.dmg/110*.5){const p=worldOf(t,0,t.T.h*.6,-t.T.len/2+.8);emit(p.x,p.y,p.z,R(-1,1)+b.velocity.x*.3,R(1,3),R(-1,1)+b.velocity.z*.3,t.dmg>80?[.25,.26,.28]:[.6,.62,.65],R(.6,1.2),1.4,.6)}
  stepTraffic(t,dt);if(run.dusty)stepDusty(run.dusty,dt);
  for(let i=debris.length-1;i>=0;i--){const o=debris[i];o.life-=dt;o.mesh.position.copy(o.body.position);o.mesh.quaternion.copy(o.body.quaternion);if(o.life<=0){world.removeBody(o.body);scene.remove(o.mesh);debris.splice(i,1)}}
  for(const w of t.freeWheels){w.mesh.position.copy(w.body.position);w.mesh.quaternion.copy(w.body.quaternion)}
  // end checks
  if(!run.over){const roadY=hB(d);
    if(d>SEA_X&&b.position.y<SEA_Y+1&&!run.finished){run.finished=true;SFX.splash();burst(b.position,60,[.9,.97,1],.5,1.2,9);pop('SPLASHDOWN!','Finish bonus',PAL.sky,1.5);run.bigCrash=Math.max(run.bigCrash,sp);run.splashT=1.2}
    if(run.splashT){run.splashT-=dt;if(run.splashT<=0)endRun('Splashdown!')}
    if(inGap(d)&&b.position.y<GAP.y-40){run.bigCrash=Math.max(run.bigCrash,sp);endRun('Into the canyon!')}
    if(b.position.y<roadY-22&&!inGap(d)&&!run.finished){run.fallT+=dt;if(run.fallT>.1&&!run.cliff){run.cliff=1;pop('OFF THE ROAD!','',PAL.red,1.2)}if((sp<2&&run.fallT>1.5)||run.fallT>7){run.bigCrash=Math.max(run.bigCrash,run.fallSp||sp);endRun('Off the cliff!')}run.fallSp=Math.max(run.fallSp||0,sp)}
    if(sp<1.34&&!t.wreck)t.stop+=dt;else t.stop=0;if(t.stop>3&&!run.ejected)endRun('Rolled to a stop');
    if(upY(t)<.2&&!t.wreck&&contact===0&&!airborne){t.upside+=dt;if(t.upside>1.8&&sp<3)damage(t,100,sp,null,null)}else t.upside=0;
    if(t.wreck){run.wreckT+=dt;const settled=sp<1.5||run.wreckT>6;if(settled&&(!run.dusty||run.dusty.still>.8||run.wreckT>6)&&run.wreckT>1.6)endRun('Wrecked!')}
    else if(run.ejected&&run.dusty&&(run.dusty.still>1||run.dusty.t>9))endRun('Dusty landed');
    if(run.time>240)endRun('Out of time')}
  else if(run.endT>0){run.endT-=dt;if(run.endT<=0){screen='results';SFX.cash()}}
  if(run.dusty)run.lines.fly=run.dusty.dist*2*ZONES[run.zone].m;
  syncTruck(t);
  if(t.M.g.userData.siren)t.M.g.userData.siren.forEach((s,i)=>s.material=mat(Math.sin(rt*12)>0===!!i?PAL.red:'#ffffff'));
  // ground scraping sparks
  if(contact<nw&&sp>8&&!airborne){} }

/* ---------- input ---------- */
let tapQ=[];const ptr=new Map();let bts=[];
function press(id){if(id==='left'||id==='right'){tutDid(id);return}if(id==='nitro'){tutDid('nitro');return}if(id==='gas'||id==='brake')return;
  if(id==='horn')return horn();if(id==='eject')return eject(false);if(id==='end'){if(run&&!run.over&&run.phase==='go'){tutDid('end');endRun('Run ended')}return}}
function horn(){if(!run||run.over||run.phase!=='go'||run.ejected)return;if(run.hornT&&run.time-run.hornT<.6)return;run.hornT=run.time;SFX.horn();const t=run.truck;
  for(const c of run.traffic){if(c.free||c.hit)continue;const rel=c.d-(-t.body.position.z);if(rel>0&&rel<100){const f=roadFrame(c.d),lat=(c.body.position.x-t.body.position.x)*f.rx+(c.body.position.z-t.body.position.z)*f.rz;if(Math.abs(lat)<3.5){c.u=clamp(c.u+(lat>=0?3.6:-3.6),-6.6,6.6)}}}}
function hitBtn(x,y){for(let i=bts.length-1;i>=0;i--){const b=bts[i];if(x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)return b}return null}
function tapAt(x,y,pid){const b=hitBtn(x,y);if(!b)return null;if(!tutAllow(b.id))return null;
  if(b.hold){ptr.set(pid,b.id);recalcHeld();press(b.id);return b}if(b.off){SFX.no();return b}
  if(b.cb){b.cb();if(!b.quiet)tone(700,.04,'triangle',.06)}else press(b.id);return b}
function recalcHeld(){for(const k in held)held[k]=false;for(const v of ptr.values())held[v]=true}
cv.addEventListener('pointerdown',e=>{auInit();if(e.pointerType==='touch'&&!touchUI)touchUI=true;try{cv.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault&&e.preventDefault();tapAt(e.clientX,e.clientY,e.pointerId);tutPoke()});
cv.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;const b=hitBtn(e.clientX,e.clientY);if(b&&b.hold&&b.id!==ptr.get(e.pointerId)){ptr.set(e.pointerId,b.id);recalcHeld();press(b.id)}});
const pup=e=>{if(ptr.delete(e.pointerId))recalcHeld()};cv.addEventListener('pointerup',pup);cv.addEventListener('pointercancel',pup);cv.addEventListener('contextmenu',e=>e.preventDefault&&e.preventDefault());
const kn=e=>e.key&&e.key.length===1?e.key.toLowerCase():e.key;
window.addEventListener('keydown',e=>{auInit();const k=kn(e);if([' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))e.preventDefault&&e.preventDefault();if(keys[k]&&e.repeat)return;keys[k]=true;tutPoke();keyAct(k)});
window.addEventListener('keyup',e=>{keys[kn(e)]=false});
window.addEventListener('blur',()=>{for(const k in keys)keys[k]=false;ptr.clear();recalcHeld();if(screen==='run'&&run&&!run.over)paused=true});
document.addEventListener&&document.addEventListener('visibilitychange',()=>{if(document.hidden&&screen==='run'&&run&&!run.over)paused=true});
function keyAct(k){
  if(screen==='run'&&run&&!paused){if(k==='a'||k==='ArrowLeft')press('left');if(k==='d'||k==='ArrowRight')press('right');if(k==='Shift'||k===' ')press('nitro');
    if(k==='h')horn();if(k==='e')eject(false);if(k==='r'&&tutAllow('end'))press('end');if(k==='Escape'&&!run.over)paused=true;return}
  if(screen==='run'&&paused){if(k==='Escape'||k==='Enter')paused=false;return}
  if(k==='Enter'||k===' '){const id={depot:'drive',results:'collect'}[screen];if(id&&tutAllow(id)){const b=bts.find(q=>q.id===id);b&&b.cb&&b.cb()}}
  if(k==='Escape'){if(screen==='garage'&&tutAllow('close'))closeGarage();else if(screen==='settings')screen='depot'}
  if(screen==='garage'){if(k==='ArrowLeft')gstep(-1);if(k==='ArrowRight')gstep(1)}if(k==='g'&&screen==='depot'&&tutAllow('garage'))openGarage()}

/* ---------- tutorial ---------- */
const TUT=[
 {s:'depot',t:['drive'],say:'Tap DRIVE to roll!'},
 {s:'run',t:['left','right'],say:'Steer with ◀ and ▶',kb:'A and D',need:['left','right']},
 {s:'run',t:['nitro'],say:'Hold NITRO for big air!',kb:'Shift',need:['nitro']},
 {s:'run',t:[],say:'Smash cars or dodge them!',auto:3},
 {s:'run',t:['combo'],say:'Chain hits for bigger combos!',auto:3},
 {s:'run',t:['end'],say:'Tap END RUN to get paid!',kb:'R',need:['end']},
 {s:'results',t:['collect'],say:'Collect your cash!'},
 {s:'depot',t:['garage'],say:'Upgrades = more cash!'},
 {s:'garage',t:['up5'],say:'Buy a Cash Meter level!'},
 {s:'garage',t:['close'],say:'Nice. Back to the road!'},
 {s:'depot',t:['drive'],say:'Go further this time!'},
 {s:'run',t:[],say:"You're a trucker now. Brakes out!",auto:3.2}];
let tutDone={},tutIdle=0,tutActive=false,tutAutoT=0;
function tutStep(){return S.tut<TUT.length?TUT[S.tut]:null}
function tutAllow(id){if(S.tut>=99||id==='skip')return true;const s=tutStep();if(!s)return true;if(screen==='run'){if(!tutActive||paused)return true;return s.t.includes(id)||['left','right','gas','brake','nitro','pause'].includes(id)}if(s.s!==screen)return true;return s.t.includes(id)}
function tutDid(what){const s=tutStep();if(!s||!tutActive||!s.need)return;tutDone[what]=1;if(s.need.every(n=>tutDone[n])){tutNext();SFX.buy()}}
function tutNext(){tutActive=false;tutDone={};tutIdle=0;S.tut++;if(S.tut>=TUT.length){S.tut=99;S.cash+=250;toast={t:'Tutorial done! +$250',l:2.5}}save();if(run)run.slowHold=0}
function tutPoke(){tutIdle=0}
function tutSkip(){S.tut=99;tutActive=false;save();if(run)run.slowHold=0}
function tutRunCheck(t){if(S.tut>=99||!run||run.over)return;const s=tutStep();if(!s||s.s!=='run')return;if(tutActive)return;const i=S.tut,d=-t.body.position.z;
  if(i===1&&d>START_D+18)tutActive=true;else if(i===2&&d>150)tutActive=true;
  else if(i===3&&d>250){tutActive=true;tutAutoT=s.auto;const f=roadFrame(d),lat=(t.body.position.x-f.x)*f.rx+(t.body.position.z-f.z)*f.rz;spawnCar(d+80,clamp(lat,-6,6),-1,'car').v=4}
  else if(i===4&&(run.combo.n>=1||d>480)){tutActive=true;tutAutoT=s.auto}
  else if(i===5&&run.time>8&&speedOf(t.body)<10&&!t.wreck&&!run.ejected)tutActive=true;
  else if(i===11&&run.phase==='go'){tutActive=true;tutAutoT=s.auto}
  if(tutActive){tutIdle=0;if(s.need)SFX.tier(0)}}
function tutTick(rdt){if(S.tut>=99)return;const s=tutStep();tutIdle+=rdt;if(tutActive&&s&&s.auto){tutAutoT-=rdt;if(tutAutoT<=0)tutNext()}if(run&&screen==='run')run.slowHold=tutActive&&s&&s.need?.12:0}

/* ---------- 2D overlay drawing ---------- */
function rr(x,y,w,h,r,f){ctx.beginPath();ctx.roundRect(x,y,w,h,Math.max(0,Math.min(r,w/2,h/2)));if(f){ctx.fillStyle=f;ctx.fill()}}
function circ(x,y,r,f){ctx.beginPath();ctx.arc(x,y,Math.max(0,r),0,TAU);ctx.fillStyle=f;ctx.fill()}
function txt(s,x,y,size,col,al,outline,font){ctx.font=font?SMALL.replace('{s}',Math.round(size)):Math.round(size)+'px '+FONT;ctx.textAlign=al||'center';ctx.textBaseline='middle';
  if(outline!==0){ctx.lineJoin='round';ctx.lineWidth=Math.max(2,size*.14);ctx.strokeStyle=outline||'rgba(16,20,22,.85)';ctx.strokeText(s,x,y)}ctx.fillStyle=col||PAL.white;ctx.fillText(s,x,y)}
function fitTxt(s,x,y,size,maxW,col,al,outline,font){ctx.font=font?SMALL.replace('{s}',Math.round(size)):Math.round(size)+'px '+FONT;const w=ctx.measureText(s).width;if(w>maxW)size*=maxW/w;txt(s,x,y,size,col,al,outline,font)}
function stripes(x,y,w,h,s){ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.fillStyle=PAL.asphaltD;ctx.fillRect(x,y,w,h);ctx.fillStyle=PAL.amber;
  for(let i=-h;i<w+h;i+=s*2){ctx.beginPath();ctx.moveTo(x+i,y+h);ctx.lineTo(x+i+s,y+h);ctx.lineTo(x+i+s+h,y);ctx.lineTo(x+i+h,y);ctx.fill()}ctx.restore()}
let UI={s:1,ox:0,oy:0};
function uiBox(vw,vh,maxS){const s=Math.min((W-16)/vw,(H-16)/vh,maxS||1.6);UI={s,ox:(W-vw*s)/2,oy:(H-vh*s)/2};ctx.setTransform(DPR*s,0,0,DPR*s,DPR*UI.ox,DPR*UI.oy)}
function uiScreen(){UI={s:1,ox:0,oy:0};ctx.setTransform(DPR,0,0,DPR,0,0)}
function reg(id,x,y,w,h,cb,o){bts.push(Object.assign({id,x:UI.ox+x*UI.s,y:UI.oy+y*UI.s,w:w*UI.s,h:h*UI.s,cb},o||{}))}
function signPanel(x,y,w,h,title){rr(x+3,y+5,w,h,12,'rgba(0,0,0,.28)');rr(x,y,w,h,12,PAL.white);rr(x+4,y+4,w-8,h-8,9,PAL.green);if(title)txt(title,x+w/2,y+28,26,PAL.white)}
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
function gear(x,y,r){ctx.save();ctx.translate(x,y);ctx.fillStyle=PAL.white;for(let i=0;i<8;i++){ctx.rotate(TAU/8);ctx.fillRect(-r*.22,-r*1.25,r*.44,r*.6)}circ(0,0,r*.9,PAL.white);circ(0,0,r*.4,PAL.green);ctx.restore()}

/* HUD */
function hudBtn(id,x,y,w,h,label,o){o=o||{};const on=held[id];ctx.save();ctx.globalAlpha=o.a||.9;rr(x,y+3,w,h,h*.3,'rgba(0,0,0,.25)');rr(x,y,w,h,h*.3,on?PAL.white:o.c||'rgba(21,24,27,.62)');
  ctx.globalAlpha=1;if(o.icon)o.icon(x+w/2,y+h/2,Math.min(w,h)*.3,on?PAL.ink:PAL.white);else fitTxt(label,x+w/2,y+h/2+1,o.size||h*.32,w-8,on?PAL.ink:(o.ink||PAL.white),'center',0);
  if(o.key&&!touchUI)txt(o.key,x+w/2,y+h+10,11,PAL.white,'center',undefined,1);ctx.restore();reg(id,x,y,w,h,null,{hold:o.hold})}
const tri=dir=>(x,y,s,c)=>{ctx.fillStyle=c;ctx.beginPath();if(dir==='l'){ctx.moveTo(x-s,y);ctx.lineTo(x+s*.7,y-s);ctx.lineTo(x+s*.7,y+s)}else if(dir==='r'){ctx.moveTo(x+s,y);ctx.lineTo(x-s*.7,y-s);ctx.lineTo(x-s*.7,y+s)}else if(dir==='u'){ctx.moveTo(x,y-s);ctx.lineTo(x-s,y+s*.7);ctx.lineTo(x+s,y+s*.7)}else{ctx.moveTo(x,y+s);ctx.lineTo(x-s,y-s*.7);ctx.lineTo(x+s,y-s*.7)}ctx.closePath();ctx.fill()};
function drawHUD(){uiScreen();const t=run.truck,u=U,sp=speedOf(t.body),m=12*u;
  hudBtn('pause',m,m,40*u,40*u,'',{icon:(x,y,s,c)=>{ctx.fillStyle=c;ctx.fillRect(x-s*.7,y-s,s*.5,s*2);ctx.fillRect(x+s*.2,y-s,s*.5,s*2)}});bts[bts.length-1].cb=()=>{if(!run.over)paused=true};
  if(W>=560)cashPill(m+48*u,m+2*u,S.cash,18*u);
  const dy=m+50*u;rr(m,dy,128*u,40*u,10*u,'rgba(21,24,27,.62)');const dc=t.dmg>66?PAL.red:t.dmg>33?PAL.amber:PAL.mint;rr(m+8*u,dy+14*u,34*u,12*u,3*u,dc);rr(m+26*u,dy+8*u,12*u,8*u,2*u,dc);circ(m+14*u,dy+27*u,4*u,PAL.white);circ(m+36*u,dy+27*u,4*u,PAL.white);
  txt(Math.round(t.dmg)+'%',m+56*u,dy+14*u,15*u,t.dmg>66?PAL.red:PAL.white,'left');rr(m+56*u,dy+26*u,62*u,6*u,3*u,'rgba(255,255,255,.2)');rr(m+56*u,dy+26*u,62*u*t.dmg/100,6*u,3*u,PAL.red);
  if(run.dusty)txt('Dusty '+run.dusty.bumps+' bumps',m,dy+54*u,12*u,PAL.amber,'left',undefined,1);
  const Z=ZONES[run.zone];ctx.font=Math.round(17*u)+'px '+FONT;const zw=Math.max(150*u,ctx.measureText(Z.n.toUpperCase()).width+86*u),zx=W/2-zw/2;
  rr(zx,m,zw,34*u,7*u,PAL.white);rr(zx+3*u,m+3*u,zw-6*u,28*u,5*u,PAL.green);txt(Z.n.toUpperCase(),W/2-14*u,m+17*u,17*u,PAL.white,'center',0);txt('x'+Z.m.toFixed(1),zx+zw-24*u,m+17*u,13*u,PAL.amber,'center',0);
  const pw=Math.min(W*.42,300*u),px=W/2-pw/2,py=m+40*u;rr(px,py,pw,6*u,3*u,'rgba(21,24,27,.45)');for(const zz of ZONES){ctx.fillStyle='rgba(255,255,255,.7)';ctx.fillRect(px+pw*zz.a/L_END,py-2*u,2*u,10*u)}
  const f=clamp((run.dist+START_D)/L_END,0,1);rr(px,py,pw*f,6*u,3*u,PAL.amber);circ(px+pw*f,py+3*u,6*u,PAL.white);
  const cy=py+38*u;if(run.combo.n>0||S.tut===4){const cx=comboX(),Rr=24*u;circ(W/2,cy,Rr,'rgba(21,24,27,.7)');ctx.lineWidth=5*u;ctx.strokeStyle=cx>=4?PAL.red:cx>=3?PAL.amber:cx>=2?PAL.mint:PAL.white;ctx.beginPath();ctx.arc(W/2,cy,Rr-3*u,-Math.PI/2,-Math.PI/2+TAU*clamp(run.combo.t/2.5,0,1));ctx.stroke();
    txt('x'+cx.toFixed(2).replace(/0$/,''),W/2,cy+1,16*u,PAL.white);reg('combo',W/2-Rr,cy-Rr,Rr*2,Rr*2,null,{quiet:1})}
  txt(num(run.dist)+' m',W-m,m+14*u,20*u,PAL.white,'right');txt(money(run.total),W-m,m+40*u,24*u,PAL.mint,'right');
  const sr=40*u,scx=W-m-sr,scy=touchUI?H-m-170*u-sr*.4:H-m-sr*.5-14*u;
  ctx.save();ctx.beginPath();ctx.arc(scx,scy,sr,Math.PI,0);ctx.lineTo(scx+sr,scy+6*u);ctx.lineTo(scx-sr,scy+6*u);ctx.closePath();ctx.fillStyle=PAL.white;ctx.fill();
  ctx.beginPath();ctx.arc(scx,scy,sr-3*u,Math.PI,0);ctx.lineTo(scx+sr-3*u,scy+3*u);ctx.lineTo(scx-sr+3*u,scy+3*u);ctx.closePath();ctx.fillStyle=PAL.green;ctx.fill();
  const va=Math.PI+clamp(sp/55,0,1)*Math.PI;ctx.strokeStyle=PAL.amber;ctx.lineWidth=3*u;ctx.beginPath();ctx.moveTo(scx,scy);ctx.lineTo(scx+Math.cos(va)*(sr-8*u),scy+Math.sin(va)*(sr-8*u));ctx.stroke();ctx.restore();
  txt(spd(sp).split(' ')[0],scx,scy-12*u,17*u,PAL.white,'center',0);txt(S.set.mph?'mph':'km/h',scx,scy-1*u,10*u,PAL.white,'center',0,1);
  rr(scx-sr,scy+10*u,sr*2,7*u,3.5*u,'rgba(21,24,27,.55)');rr(scx-sr,scy+10*u,sr*2*t.nitro/t.tank,7*u,3.5*u,PAL.amber);
  const live=run.phase==='go'&&!run.over&&!run.ejected&&!t.wreck;
  if(touchUI){const b=Math.min(72*u,W*.17),g=10*u,by=H-m-b;
    hudBtn('left',m,by,b,b,'',{hold:1,icon:tri('l')});hudBtn('right',m+b+g,by,b,b,'',{hold:1,icon:tri('r')});
    const gx=W-m-b*.95;hudBtn('gas',gx,by-b*.98-g,b*.95,b*.98,'',{hold:1,icon:tri('u'),c:'rgba(61,220,151,.6)'});hudBtn('brake',gx,by,b*.95,b,'',{hold:1,icon:tri('d'),c:'rgba(231,76,60,.55)'});
    const nb=b*.9;hudBtn('nitro',gx-g-nb,by+b-nb,nb,nb,'NITRO',{hold:1,c:'rgba(245,166,35,.85)',ink:PAL.ink,size:14*u});
    hudBtn('horn',gx-g-nb,by-b*.7-g,nb,b*.62,'HORN',{size:13*u});hudBtn('eject',m+b*.5+g*.5,by-b*.7-g,b,b*.6,'EJECT',{size:13*u,c:'rgba(231,76,60,.75)'})}
  else{const cw=Math.min(62*u,(W-2*m)/7.8),ch=34*u,y=H-m-ch-12*u;let x=m;const chip=(id,l,k,hold,c)=>{hudBtn(id,x,y,cw,ch,l,{key:k,hold,size:13*u,c});x+=cw+6*u};
    chip('left','◀ STEER','A',1);chip('right','STEER ▶','D',1);chip('gas','GAS','W',1,'rgba(61,220,151,.6)');chip('brake','BRAKE','S',1,'rgba(231,76,60,.55)');chip('nitro','NITRO','Shift',1,'rgba(245,166,35,.85)');chip('horn','HORN','H');chip('eject','EJECT','E',0,'rgba(231,76,60,.75)')}
  if(live&&sp<11&&run.time>6.5){const w=120*u,h=44*u,x=W/2-w/2,bb=Math.min(72*u,W*.17),y=touchUI?(W<620?H-m-bb*1.75-30*u-h:H-m-h):H-m-h-56*u;hazardBtn('end',x,y,w,h,'END RUN',touchUI?'':'R',()=>press('end'),{size:18*u})}
  let yy=(banner&&banner.l>0?196:136)*u;for(const p of pops.slice(0,3)){const a=clamp(p.l*2,0,1),s=(1+(1.6-p.l)*.12)*p.big*.85;ctx.globalAlpha=a;txt(p.t,W/2,yy,26*u*s,p.c);if(p.sub)txt(p.sub,W/2,yy+21*u*s,17*u*s,PAL.mint);yy+=(p.sub?46:32)*u*s;ctx.globalAlpha=1}
  if(banner&&banner.l>0){const b=banner,Z2=ZONES[b.i],a=clamp(Math.min(b.l,2.4-b.l)*3,0,1),yb=128*u-(1-a)*30*u;ctx.globalAlpha=a;ctx.font=Math.round(24*u)+'px '+FONT;const w=Math.max(ctx.measureText(Z2.n.toUpperCase()).width+80*u,220*u);
    rr(W/2-w/2,yb,w,64*u,10*u,PAL.white);rr(W/2-w/2+4*u,yb+4*u,w-8*u,56*u,8*u,PAL.green);fitTxt('ZONE '+(b.i+1)+': '+Z2.n.toUpperCase(),W/2,yb+24*u,22*u,w-20*u,PAL.white,'center',0);txt('x'+Z2.m.toFixed(1)+' CASH',W/2,yb+46*u,15*u,PAL.amber,'center',0);ctx.globalAlpha=1}
  if(run.phase==='count'){const n=Math.ceil(run.cd);txt(n>0?String(n):'',W/2,H*.45,90*u,PAL.amber)}
  if(flash>0){ctx.fillStyle='rgba(255,255,255,'+Math.min(.6,flash)+')';ctx.fillRect(0,0,W,H)}}

/* screens */
let preview=null;
function depotUI(){uiScreen();const u=U,m=12*u;
  signBtn('arcade',m,m,104*u,38*u,'‹ Arcade',()=>{location.href='../'},{size:17*u});cashPill(W-m-140*u,m+2*u,S.cash,20*u);
  signBtn('settings',W-m-40*u,m+46*u,40*u,38*u,'',()=>{screen='settings';conf=0});gear(W-m-20*u,m+65*u,10*u);
  uiBox(420,560,1.5);rr(54,24,312,132,16,'rgba(0,0,0,.28)');rr(50,18,320,132,16,PAL.white);rr(56,24,308,120,12,PAL.green);txt('BRAKES OUT!',210,72,50,PAL.white,'center',0);
  txt('THE MOUNT FREIGHTMORE DOWNHILL',210,112,15,PAL.amber,'center',0);ctx.fillStyle='#8b9196';ctx.fillRect(110,150,10,40);ctx.fillRect(300,150,10,40);
  const T=pickT();hazardBtn('drive',85,380,250,86,'DRIVE',T.name+' · Summit Depot',()=>{if(S.tut===10||S.tut===0)tutNext();startRun()},{size:40});
  signBtn('garage',85,478,250,52,'GARAGE',openGarage,{size:24});const b=S.best;if(b.dist>0)txt('Farthest '+num(b.dist)+' m  ·  Best run '+money(b.pay),210,546,14,PAL.white,'center',undefined,1);
  if(touchUI&&H>W*1.2){uiScreen();txt('Turn your phone sideways for more road',W/2,H-18*u,13*u,PAL.white,'center',undefined,1)}}
function openGarage(){gsel=S.sel;screen='garage';if(S.tut===7)tutNext()}
function closeGarage(){screen='depot';preview=null;if(S.tut===9)tutNext()}
function gstep(d){const i=TRUCKS.findIndex(t=>t.id===gsel);gsel=TRUCKS[(i+d+TRUCKS.length)%TRUCKS.length].id}
function garageUI(){uiScreen();ctx.fillStyle='rgba(21,24,27,.45)';ctx.fillRect(0,0,W,H);const land=W>H*1.1;const vw=land?780:400,vh=land?430:760;uiBox(vw,vh,1.5);
  signPanel(0,0,vw,vh,'GARAGE');closeX('close',vw-50,10,closeGarage);cashPill(16,12,S.cash,18);
  const T=tById(gsel),idx=TRUCKS.indexOf(T),own=!!S.owned[T.id],locked=T.need!=null&&(S.reach||0)<T.need;
  const pw=land?370:368,px=16,py=56;rr(px,py,pw,land?356:330,10,'rgba(0,0,0,.18)');
  txt(T.name.toUpperCase(),px+pw/2,py+24,26,PAL.white);txt('Truck '+(idx+1)+' of '+TRUCKS.length+'  ·  x'+T.cash+' cash',px+pw/2,py+48,13,PAL.amber,'center',0,1);
  const pr={x:px+46,y:py+60,w:pw-92,h:126};rr(pr.x,pr.y,pr.w,pr.h,10,'rgba(0,0,0,.25)');ctx.save();ctx.beginPath();ctx.roundRect(pr.x,pr.y,pr.w,pr.h,10);ctx.clip();ctx.clearRect(pr.x-2,pr.y-2,pr.w+4,pr.h+4);ctx.restore();
  preview={x:UI.ox+pr.x*UI.s,y:UI.oy+pr.y*UI.s,w:pr.w*UI.s,h:pr.h*UI.s,T,dim:!own};
  signBtn('prev',px+6,py+100,36,48,'‹',()=>gstep(-1),{size:28});signBtn('next',px+pw-42,py+100,36,48,'›',()=>gstep(1),{size:28});
  txt(T.desc,px+pw/2,py+200,13,PAL.white,'center',0,1);statBar(px+20,py+214,pw-40,'Speed',T.stats[0]);statBar(px+20,py+234,pw-40,'Strength',T.stats[1]);statBar(px+20,py+254,pw-40,'Weight',T.stats[2]);
  const ay=py+(land?286:272);
  if(own){const cur=S.sel===T.id;hazardBtn('pick',px+20,ay,pw-40,54,cur?'DRIVING THIS':'PICK TRUCK','',()=>{if(!cur){S.sel=T.id;save();SFX.buy();showHome()}},{off:cur,size:22})}
  else if(locked)hazardBtn('buy',px+20,ay,pw-40,54,'LOCKED','Reach '+ZONES[T.need].n+' first',null,{off:1,size:22});
  else{const can=S.cash>=T.price;hazardBtn('buy',px+20,ay,pw-40,54,'BUY '+money(T.price),can?'':'Need '+money(T.price-S.cash)+' more',()=>{if(S.cash>=T.price){S.cash-=T.price;S.owned[T.id]=1;S.sel=T.id;save();SFX.cash();showHome();toast={t:T.name+' is yours!',l:2}}},{off:!can,size:22})}
  const ux=land?px+pw+14:16,uy=land?56:py+346,uw=land?vw-ux-16:368,cols=2,tw=(uw-10)/cols,th=land?104:116;
  txt(own?'UPGRADES':'UPGRADES (BUY THE TRUCK FIRST)',ux+uw/2,uy+12,16,PAL.white,'center',0);
  const Lv=lv(T.id);UPS.forEach((up,i)=>{const cx=ux+(i%cols)*(tw+10),cy=uy+28+Math.floor(i/cols)*(th+8),l=Lv[i],max=l>=10,pc=max?0:upPrice(T,i,l),can=own&&!max&&S.cash>=pc;
    rr(cx,cy,tw,th,10,'rgba(0,0,0,.22)');txt(up.n,cx+12,cy+18,17,PAL.white,'left',0);txt(up.d,cx+12,cy+38,12,'#cfeee2','left',0,1);
    for(let k=0;k<10;k++)rr(cx+12+k*(tw-24)/10,cy+50,(tw-24)/10-3,8,3,k<l?PAL.amber:'rgba(255,255,255,.22)');
    hazardBtn('up'+i,cx+10,cy+64,tw-20,th-74,max?'MAX':money(pc),'',()=>{if(!own)return;const p=upPrice(T,i,Lv[i]);if(Lv[i]<10&&S.cash>=p){S.cash-=p;Lv[i]++;save();SFX.buy();if(S.tut===8)tutNext()}else SFX.no()},{off:!can,size:Math.min(20,(th-74)*.5)})})}
function resultsUI(){uiScreen();ctx.fillStyle='rgba(21,24,27,.55)';ctx.fillRect(0,0,W,H);const r=res;const vh=150+r.lines.length*26+r.mults.length*24+150;uiBox(420,vh,1.4);
  signPanel(0,0,420,vh,r.reason.toUpperCase());let y=58;const per=.16;
  r.lines.forEach((l,i)=>{const show=clamp((r.t-i*per)/per,0,1);if(show<=0)return;ctx.globalAlpha=show;txt(l.n,24,y,17,PAL.white,'left',0);if(l.c)txt(l.c,214,y,12,'#cfeee2','center',0,1);txt(money(l.v*show),396,y,18,PAL.mint,'right',0);ctx.globalAlpha=1;y+=26});
  y+=6;const t2=r.t-r.lines.length*per;ctx.fillStyle='rgba(255,255,255,.4)';ctx.fillRect(24,y-12,372,2);
  if(t2>0){txt('Subtotal',24,y+4,16,PAL.white,'left',0);txt(money(r.sub),396,y+4,18,PAL.white,'right',0);y+=26;
    r.mults.forEach((mm,i)=>{const s=clamp((t2-.2-i*.25)/.25,0,1);if(s<=0)return;ctx.globalAlpha=s;txt(mm[0],24,y+4,16,PAL.amber,'left',0);txt('x'+(+mm[1].toFixed(2)),396,y+4,18,PAL.amber,'right',0);ctx.globalAlpha=1;y+=24})}
  const t3=t2-.3-r.mults.length*.25,tot=t3>0?r.total*clamp(t3/.7,0,1):0;rr(24,y+14,372,58,10,'rgba(0,0,0,.25)');txt('TOTAL',44,y+43,22,PAL.white,'left',0);txt(money(tot),380,y+43,32,PAL.mint,'right',0);
  if(t3>.7&&!r.done){r.done=true;SFX.cash()}if(r.done&&r.newBest.length)txt('New record: '+r.newBest.join(' and '),210,y+88,14,PAL.amber,'center',0,1);
  const by=vh-70;hazardBtn('collect',24,by,S.tut<99?372:220,54,'COLLECT','',()=>{if(!r.done){r.t=99;return}collect(false)},{size:24});
  if(S.tut>=99)signBtn('again',254,by,142,54,'GO AGAIN',()=>{if(!r.done){r.t=99;return}collect(true)},{size:20})}
function settingsUI(){uiScreen();ctx.fillStyle='rgba(21,24,27,.45)';ctx.fillRect(0,0,W,H);uiBox(380,484,1.4);signPanel(0,0,380,484,'SETTINGS');closeX('close',330,10,()=>{screen='depot'});
  const row=(y,label,val,cb)=>{txt(label,24,y+22,17,PAL.white,'left',0);signBtn('s'+y,240,y,116,44,val,cb,{size:17,col:PAL.greenD})};
  row(64,'Sound',S.set.snd?'On':'Off',()=>{S.set.snd=S.set.snd?0:1;save();auInit()});row(118,'Camera shake',S.set.shake?'On':'Off',()=>{S.set.shake=S.set.shake?0:1;save()});
  row(172,'Speed units',S.set.mph?'mph':'km/h',()=>{S.set.mph=S.set.mph?0:1;save()});row(226,'Auto eject Dusty',S.set.auto===0?'Off':'On',()=>{S.set.auto=S.set.auto===0?1:0;save()});
  const gl={auto:'Auto',high:'High',med:'Medium',low:'Low'};row(280,'Graphics',gl[S.set.gfx]||'Auto',()=>{const o=['auto','high','med','low'];S.set.gfx=o[(o.indexOf(S.set.gfx)+1)%4];QL=S.set.gfx==='auto'?(isTouch?1:2):{high:2,med:1,low:0}[S.set.gfx];applyQuality();save()});
  signBtn('replay',24,342,332,44,'Replay tutorial',()=>{S.tut=0;tutActive=false;save();screen='depot'},{size:18,col:PAL.greenD});
  hazardBtn('reset',24,400,332,54,conf?'TAP AGAIN TO WIPE IT':'RESET PROGRESS','',()=>{if(!conf){conf=1;return}const keep=S.set;S=defSave();S.set=keep;save();conf=0;screen='depot';showHome();toast={t:'Progress reset',l:2}},{size:18,col:conf?PAL.red:PAL.amber})}
function pauseUI(){uiScreen();ctx.fillStyle='rgba(21,24,27,.55)';ctx.fillRect(0,0,W,H);uiBox(340,300,1.4);signPanel(0,0,340,300,'PAUSED');
  hazardBtn('resume',30,60,280,60,'KEEP DRIVING','',()=>{paused=false},{size:24});signBtn('quit',30,136,280,50,'End run and get paid',()=>{paused=false;endRun('Run ended')},{size:18});
  signBtn('arcade2',30,200,280,50,'Back to Pocket Arcade',()=>{location.href='../'},{size:18,col:PAL.greenD})}
function unionRect(ids){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,f=0;for(const id of ids){const b=bts.find(q=>q.id===id);if(!b)continue;f=1;x0=Math.min(x0,b.x);y0=Math.min(y0,b.y);x1=Math.max(x1,b.x+b.w);y1=Math.max(y1,b.y+b.h)}return f?{x:x0,y:y0,w:x1-x0,h:y1-y0}:null}
function tutUI(){if(S.tut>=99)return;const s=tutStep();if(!s||s.s!==screen)return;if(s.s==='run'&&!tutActive)return;uiScreen();const u=U,pulse=.5+.5*Math.sin(rt*6),big=tutIdle>20?1.35:1;
  const r=unionRect(s.t),pad=8*u;
  if(s.s!=='run'&&r){ctx.fillStyle='rgba(10,12,14,.7)';ctx.beginPath();ctx.rect(0,0,W,H);ctx.roundRect(r.x-pad,r.y-pad,r.w+pad*2,r.h+pad*2,12*u);ctx.fill('evenodd')}
  if(r){ctx.lineWidth=(3+pulse*3)*u;ctx.strokeStyle=PAL.amber;ctx.beginPath();ctx.roundRect(r.x-pad,r.y-pad,r.w+pad*2,r.h+pad*2,12*u);ctx.stroke();
    const above=r.y>H*.45,ax=r.x+r.w/2,ay=above?r.y-pad-14*u-pulse*10*u:r.y+r.h+pad+14*u+pulse*10*u,as=16*u*big;ctx.fillStyle=PAL.amber;ctx.beginPath();
    if(above){ctx.moveTo(ax,ay+as);ctx.lineTo(ax-as,ay-as*.2);ctx.lineTo(ax+as,ay-as*.2)}else{ctx.moveTo(ax,ay-as);ctx.lineTo(ax-as,ay+as*.2);ctx.lineTo(ax+as,ay+as*.2)}ctx.fill()}
  const say=s.say+(s.kb&&!touchUI?'  ('+s.kb+')':'');ctx.font=Math.round(19*u*big)+'px '+FONT;const tw=Math.min(W-90*u,ctx.measureText(say).width+30*u);
  let by=r?(r.y>H*.45?r.y-pad-110*u:r.y+r.h+pad+50*u):H*.3;by=clamp(by,70*u,H-70*u);const bx=W/2-tw/2+22*u;
  dustyFace(bx-26*u,by+22*u,20*u);rr(bx,by,tw,44*u,14*u,PAL.white);fitTxt(say,bx+tw/2,by+23*u,19*u*big,tw-20*u,PAL.ink,'center',0);
  if(S.tut>=4)signBtn('skip',W-120*u,H*.5-20*u,108*u,36*u,'Skip tutorial',tutSkip,{size:14*u,col:PAL.greenD})}
function toastUI(rdt){if(!toast)return;toast.l-=rdt;if(toast.l<=0){toast=null;return}uiScreen();ctx.globalAlpha=clamp(toast.l*3,0,1);ctx.font=Math.round(20*U)+'px '+FONT;const w=ctx.measureText(toast.t).width+40*U;rr(W/2-w/2,H*.12,w,44*U,12*U,PAL.white);rr(W/2-w/2+3*U,H*.12+3*U,w-6*U,38*U,10*U,PAL.green);txt(toast.t,W/2,H*.12+23*U,20*U,PAL.white,'center',0);ctx.globalAlpha=1}

/* ---------- home truck, showroom and camera ---------- */
function showHome(){hideHome();const T=pickT();const M=buildModel(T);const f=roadFrame(START_D);M.g.position.set(f.x,hB(START_D)+T.r+.35*T.h+.28,f.z);M.g.rotation.y=-Math.atan(dcx(START_D));scene.add(M.g);
  const wm=[];T.axles.forEach(ax=>{for(const s of[-1,1]){const w=wheelMesh(T.r,.42+T.r*.25);w.position.set(s*(T.wid/2-.25),-.35*T.h+.15-.3,-ax);M.g.add(w);wm.push(w)}});homeT.t=M;homeT.id=T.id;ensureChunks(START_D,200);for(let i=0;i<5;i++)ensureChunks(START_D,200)}
function hideHome(){if(homeT.t){scene.remove(homeT.t.g);homeT.t=null}}
const show={scene:new THREE.Scene(),cam:new THREE.PerspectiveCamera(32,2,.1,200),id:null,g:null};
show.scene.add(new THREE.HemisphereLight(0xffffff,0x445544,1.3));{const dl=new THREE.DirectionalLight(0xffffff,1.4);dl.position.set(5,8,6);show.scene.add(dl);const tt=new THREE.Mesh(new THREE.CylinderGeometry(1,1,.3,40),mat('#2b2f33'));tt.scale.set(12,1,12);tt.position.y=-.15;show.scene.add(tt);show.tt=tt}
function showroom(T){if(show.id===T.id)return;if(show.g)show.scene.remove(show.g);const M=buildModel(T);const g=new THREE.Group();g.add(M.g);M.g.position.y=T.r+.35*T.h+.12;
  T.axles.forEach(ax=>{for(const s of[-1,1]){const w=wheelMesh(T.r,.42+T.r*.25);w.position.set(s*(T.wid/2-.25),T.r,-ax);g.add(w)}});show.scene.add(g);show.g=g;show.id=T.id;show.tt.scale.set(T.len*.62,1,T.len*.62)}
let camSnap=true;const camPos=new THREE.Vector3(),camLook=new THREE.Vector3();
let camV=0,camT=null,camF=null;
function stepCam(rdt){let target,fwdX,fwdZ,len=pickT().len,v=0;
  if(run){const t=run.truck,d=run.dusty;len=t.T.len;const b=(d&&(run.ejected&&!t.wreck||t.wreck&&run.wreckT>1))?d.body:t.body;target=b===t.body&&run.pp?camTgt:b.position;v=speedOf(b);const dd=-b.position.z,f=roadFrame(dd);fwdX=f.fx;fwdZ=f.fz;
    const vx=b.velocity.x,vz=b.velocity.z,vl=Math.hypot(vx,vz);if(vl>6){const k=clamp((vl-6)/10,0,.5);fwdX=lerp(fwdX,vx/vl,k);fwdZ=lerp(fwdZ,vz/vl,k);const n=Math.hypot(fwdX,fwdZ);fwdX/=n;fwdZ/=n}}
  else{const f=roadFrame(START_D);target=new THREE.Vector3(f.x,hB(START_D)+1.2,f.z);const a=rt*.18;fwdX=Math.sin(a)*.8+f.fx*.2;fwdZ=-Math.cos(a)*.8+f.fz*.2;const n=Math.hypot(fwdX,fwdZ);fwdX/=n;fwdZ/=n}
  if(run){camV=lerp(camV,v,1-Math.exp(-rdt*1.5));v=camV;const tg=new THREE.Vector3(target.x,target.y,target.z);if(!camT||camSnap){camT=tg;camF=new THREE.Vector2(fwdX,fwdZ)}else{const ty=camT.y;camT.lerp(tg,1-Math.exp(-rdt*14));camT.y=ty;camT.y=lerp(camT.y,target.y,1-Math.exp(-rdt*(run.phase==='count'?2:5)));camF.lerp(new THREE.Vector2(fwdX,fwdZ),1-Math.exp(-rdt*3)).normalize()}target=camT;fwdX=camF.x;fwdZ=camF.y}else{camV=0;camT=null}
  const dist=run?8+len*.7+v*.1:9+len*.9,hgt=run?11+len*.75+v*.1:4+len*.35,ahead=run?7+v*.3:0;
  const want=new THREE.Vector3(target.x-fwdX*dist,target.y+hgt,target.z-fwdZ*dist),look=new THREE.Vector3(target.x+fwdX*ahead,target.y+(run?0:.6),target.z+fwdZ*ahead);
  if(camSnap){camPos.copy(want);camLook.copy(look);camSnap=false}else{const k=1-Math.exp(-rdt*(run?4:2));camPos.lerp(want,k);camLook.lerp(look,1-Math.exp(-rdt*6))}
  const gy=terrainH(camPos.x,-camPos.z)+2.5,need=Math.max(0,gy-camPos.y);camLift=need>camLift?lerp(camLift,need,1-Math.exp(-rdt*10)):lerp(camLift,need,1-Math.exp(-rdt*2));
  camera.position.copy(camPos);camera.position.y+=camLift;if(camShake>0&&S.set.shake){const a=Math.min(camShake,1)*.22;camera.position.x+=Math.sin(rt*37)*a;camera.position.y+=Math.sin(rt*29+1.3)*a}camShake=Math.max(0,camShake-rdt*3);
  camera.lookAt(camLook);sun.position.set(target.x+SUN_DIR.x*90,target.y+SUN_DIR.y*90,target.z+SUN_DIR.z*90);sun.target.position.copy(target);sun.target.updateMatrixWorld()}

/* ---------- main loop ---------- */
let last=0,acc=0,ema=1/60,slowT=0;
const _ip=new CANNON.Vec3(),_iq=new CANNON.Quaternion(),_cp=new CANNON.Vec3(),_cq=new CANNON.Quaternion(),camTgt=new THREE.Vector3();let camLift=0;
// draw the truck between physics steps so it glides instead of stepping on screens faster or slower than 60 fps
function interpTruck(a){const t=run.truck,b=t.body;if(!run.pp){camTgt.copy(b.position);return}a=clamp(a,0,1);_cp.copy(b.position);_cq.copy(b.quaternion);
  run.pp.lerp(_cp,a,_ip);run.pq.slerp(_cq,a,_iq);b.position.copy(_ip);b.quaternion.copy(_iq);syncTruck(t);camTgt.set(_ip.x,_ip.y,_ip.z);b.position.copy(_cp);b.quaternion.copy(_cq)}
function update(rdt){rt+=rdt;tutTick(rdt);if(banner)banner.l-=rdt;if(flash>0)flash-=rdt;for(const p of pops)p.l-=rdt;pops=pops.filter(p=>p.l>0);
  if(screen==='run'&&run&&!paused){let ts=1;if(run.slowHold)ts=run.slowHold;else if(run.slow>0){run.slow-=rdt;ts=run.slowS}else run.slowS=1;
    acc+=rdt*ts;let n=0;while(acc>=FIX&&n<8){const tb=run.truck.body;run.pp=run.pp||new CANNON.Vec3();run.pq=run.pq||new CANNON.Quaternion();run.pp.copy(tb.position);run.pq.copy(tb.quaternion);stepRun(FIX);acc-=FIX;n++}if(n>=8)acc=0;stepParticles(rdt*ts);syncProps();if(n||run.pp)interpTruck(acc/FIX);
    ensureChunks(-run.truck.body.position.z,QL===0?230:300);engineSet(speedOf(run.truck.body),run.phase==='go'&&!run.over&&!run.truck.wreck)}
  else{stepParticles(rdt);if(screen==='results'&&res)res.t+=rdt}
  for(const s of spinners)s.rotation.x+=rdt*.6;
  stepCam(rdt)}
function render(){bts=[];ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);preview=null;
  if(screen==='run'&&run){drawHUD();if(paused)pauseUI()}else if(screen==='depot')depotUI();else if(screen==='garage')garageUI();else if(screen==='results')resultsUI();else if(screen==='settings')settingsUI();
  tutUI();toastUI(1/60);
  renderer.setScissorTest(false);renderer.setViewport(0,0,W,H);camera.updateMatrixWorld();fxFrame();if(composer){try{composer.render()}catch(e){console.warn('effects off',e);composer=null;renderer.render(scene,camera)}}else renderer.render(scene,camera);
  if(preview){const p=preview;showroom(p.T);show.g.rotation.y=rt*.5;show.cam.aspect=p.w/p.h;show.cam.updateProjectionMatrix();const L=p.T.len;show.cam.position.set(L*.95,L*.42+1.5,L*.95);show.cam.lookAt(0,p.T.h*.45,0);
    const y=H-(p.y+p.h);renderer.setScissorTest(true);renderer.setScissor(p.x,y,p.w,p.h);renderer.setViewport(p.x,y,p.w,p.h);renderer.setClearColor(0x15332a);renderer.clear();renderer.render(show.scene,show.cam);renderer.setScissorTest(false);renderer.setClearColor(0x8FD3F4)}}
function frame(now){requestAnimationFrame(frame);const raw=Math.max(0,Math.min(.1,(now-last)/1000||0));last=now;const d=Math.min(.05,raw);
  if(raw<.25&&screen==='run'&&S.set.gfx==='auto'){ema=ema*.95+raw*.05;if(ema>1/38&&QL>0){if(++slowT>120){QL--;slowT=0;ema=1/60;applyQuality()}}else slowT=0}
  try{update(d);render()}catch(e){console.error(e)}}
showHome();requestAnimationFrame(frame);

/* test hooks */
window.__BO={get S(){return S},set S(v){S=v},get run(){return run},get res(){return res},get screen(){return screen},set screen(v){screen=v},get bts(){return bts},
  update,render,startRun,endRun,collect,tapAt,keys,held,press,TRUCKS,ZONES,RAMPS,hB,cX,terrainH,camera,renderer,scene,world,upPrice,lv,save,openGarage,closeGarage,chunks,
  get tutActive(){return tutActive},tutNext,tutSkip,set touch(v){touchUI=v},GAP,SEA_X,SEA_Y,money,roadFrame,eject,spawnCar,buildModel,carModel,TRUCKS,set QL(v){QL=v;applyQuality()}};
{const ld=document.getElementById('load');if(ld&&ld.id==='load')ld.style.display='none'}
