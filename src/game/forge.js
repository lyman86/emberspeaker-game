import * as T from 'three';
import {bossTell} from './boss-sounds.js';
import { advanceBossCast,aimBossCast,bossAttack,bossHasSight,BOSS_RUSH_ANGLE,lockBossRush,releaseBossRush } from './combat.js';
import { inLane,inSector } from './stag.js';
import { harborTelegraph } from './harbor-vfx.js';
import { forgeShards,traceForgeHammer } from './forge-art.js';

const V=(x=0,z=0)=>new T.Vector3(x,0,z), north=V(0,1), clamp=x=>Math.max(0,Math.min(1,x));
const ANVIL=V(70,47.1);
export const FORGE_ARENA={left:56,right:84,front:20,back:52,cooling:[64,76],halfTrack:2.25};
const A=FORGE_ARENA;
const castInfo={
 hammer:{windup:1.10,active:.66,recover:1.13,anim:'forgeHammer',label:'落砧两拍 · 绕肩避锤'},
 rails:{windup:1.43,active:1,recover:1.08,anim:'forgeRails',label:'烧轨 · 进入未变红的走道'},
 molds:{windup:1.57,active:.9,recover:1.17,anim:'forgeMolds',label:'吊模坠击 · 离开两个落点'},
 crush:{windup:1.30,active:.36,recover:1.72,anim:'forgeCrush',label:'回压重锤 · 横移避开锤线'},
 flood:{windup:2.12,active:2.05,recover:2.38,anim:'forgeFlood',label:'满炉倒灌 · 白箭头走道安全'},
 sweep:{windup:.98,active:.36,recover:.96,anim:'forgeHammer',label:'岩臂横扫 · 绕到侧后'},
 ram:{windup:1.22,active:.72,recover:1.02,anim:'forgeCrush',label:'铁轨冲撞 · 横移，引巨像撞砧'},
};
const rotations=[['hammer','rails','crush','hammer'],['molds','crush','rails','hammer'],['flood','molds','crush','rails','hammer']];
export const FORGE_MINOR_SOUNDS=['fg_miner','fg_beast','fg_monk','fg_general','fg_golem'];
export const FORGE_HALL_SOUNDS=['fg_king','fg_counter','fg_phase','fg_hammer_slam','fg_mold_slam',...['hammer','rails','molds','crush','flood'].flatMap(n=>['fg_'+n+'_tell','fg_'+n+'_hit'])];
export const FORGE_MINE_SOUNDS=['fg_knocks','fg_ram_tell','fg_ram_hit','fg_sweep_tell','fg_sweep_hit','fg_anvil'];
export const FORGE_SHARED_SOUNDS=['fg_vent','fg_step','fg_die','fg_signal',...FORGE_MINOR_SOUNDS,...FORGE_MINOR_SOUNDS.slice(0,4).map(n=>n+'_hit')];
const targets=g=>[g.player,...(g.allies??[])].filter(p=>p.alive);
const inside=(p,l)=>inLane(l.origin,l.dir,p,l.length,l.width);
export const onCooling=p=>p.z>=A.front&&p.z<=A.back&&A.cooling.some(x=>Math.abs(p.x-x)<=A.halfTrack);
const exposed=e=>(e.forge?.exposed??0)>0;

function lane(x,width,front=A.front,back=A.back){return {origin:V(x,front),dir:north,length:back-front,width};}
function lavaBands(){
 const [l,r]=A.cooling.map(x=>[x-A.halfTrack,x+A.halfTrack]);
 return [[A.left,l[0]],[l[1],r[0]],[r[1],A.right]].map(([a,b])=>lane((a+b)/2,b-a));
}
function clearTo(g,a,b){return g.level.clear(a.x,a.z,b.x,b.z,.15);}
function hit(g,a,at,damage,attack){
 if(g.cinematic||a.invuln>0||a.buffs?.divineWings)return;
 a.hurt(damage*(a===g.player?1:.6),at,attack);
}

/** The same lane geometry drives previews, molten panels and hit tests. */
function laneHeat(g,lanes,duration,fill=false){
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  uniforms:{elapsed:{value:0},life:{value:duration},fill:{value:fill?1:0}},
  vertexShader:`varying vec2 p;varying vec3 ground;
    void main(){p=uv;ground=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 p;varying vec3 ground;uniform float elapsed,life,fill;
    float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
    void main(){
      float front=max(fill,clamp(elapsed*4.,0.,1.));
      float leading=1.-smoothstep(front-.14,front+.02,1.-p.y);
      float edge=smoothstep(.02,.15,p.x)*smoothstep(.02,.15,1.-p.x);
      vec2 bed=ground.xz*.87+vec2(.15,elapsed*.92);
      float n=noise(bed*.78);
      float fine=noise(bed*2.7+vec2(n*2.,elapsed));
      float split=abs(n-.46+(fine-.5)*.19);
      float seam=1.-smoothstep(.019,.104,split);
      float glow=seam*(.48+.52*fine);
      float ripple=.78+.22*sin(ground.z*1.39-elapsed*9.+n*3.);
      float wave=1.-smoothstep(.012,.09,abs(p.y-elapsed*2.65+n*.06));
      float slag=noise(ground.xz*5.5+vec2(.1,elapsed*3.));
      vec3 red=vec3(.29,.031,.010)*(.64+.45*fine);
      vec3 hot=mix(red,vec3(2.21,.87,.20),glow*glow*ripple)+vec3(1.42,.41,.058)*wave*(.26+.74*slag)*fill;
      float burn=edge*leading*(.29+.44*seam+wave*.48*fill)*(1.-smoothstep(life*.43,life,elapsed));
      gl_FragColor=vec4(hot,burn);}
  `,
 });
 const group=new T.Group();group.name='Forge molten lanes';
 for(const l of lanes){
  const m=new T.Mesh(new T.PlaneGeometry(l.width,l.length).rotateX(-Math.PI/2).translate(0,0,l.length/2),material);
  m.position.copy(l.origin).setY(.115);m.rotation.y=Math.atan2(l.dir.x,l.dir.z);group.add(m);
 }
 g.gfx.scene.add(group);let t=0;
 g.fx.add(dt=>{if(g.cinematic)return true;material.uniforms.elapsed.value=t+=dt;return t<duration;},()=>{
  group.removeFromParent();group.children.forEach(o=>o.geometry.dispose());material.dispose();
 });
}

function impact(g,p,scale=1,heat=true){
 g.fx.blast(p,{color:heat?[2.4,.90,.33]:[.92,.64,.45],r:1.76*scale,dur:.26});
 g.fx.ring(p,{color:[1.4,.49,.19],r0:.6,r1:4.6*scale,dur:.34,opacity:.61});
 forgeShards(g,p,scale,heat);
 g.smoke?.emit({pos:{x:p.x,y:.14,z:p.z},count:g.low?4:9,flat:true,radius:.57*scale,speed:[1.6,3.5],up:.83,
  life:[.44,.88],size:[.56,1.05],grow0:.78,grow1:2.2,alpha:.58,c0:[.38,.21,.14],c1:[.12,.10,.09],tex:'smoke',spin:[-.7,.7]});
 g.fx.spark(p,heat?'fire':'steel',g.low?8:17);
 if(heat&&!g.low)g.fx.heat(p,{r:3*scale,dur:.63,strength:.013});
 g.gfx.flash?.(p,0xff6b2a,41*scale,.33,11);
}

function hammerContact(e,fallback){
 const face=e.bone?.('HammerFace');
 if(!face)return fallback;
 const p=face.getWorldPosition(new T.Vector3()).setY(0);
 return e.game.level.blocked?.(p.x,p.z,.05)?fallback:p;
}

function strike(e,c,mark,damage,test,{kind='heavy',once=true,sound='fg_'+c.kind+'_hit'}={}){
 const g=e.game;
 g.audio.play(sound,mark,.89);
 for(const a of targets(g)){
  if((once&&c.hit.has(a))||!test(a.pos))continue;
  hit(g,a,mark,damage,{...bossAttack(e,kind,!!c.landing),scale:1.02+(c.phase-1)*.1});
  if(once)c.hit.add(a);
 }
}
function loudLane(g,l,backwash=false){
 const cp=l.origin.clone().addScaledVector(l.dir,Math.min(6,l.length*.4));
 if(!backwash){g.fx.flames(cp,{count:g.low?4:8,radius:l.width*.42,size:[.53,1.15],up:2.4,life:[.23,.53]});g.gfx.flash?.(cp,0xff6b29,38,.38,13);return;}
 let n=0,t=0;
 g.fx.add(dt=>{
  if(g.cinematic)return true;
  t+=dt;
  if(t>=n*.092&&n<5){
   cp.copy(l.origin).addScaledVector(l.dir,l.length*(.92-n*.21));
   n++;
   g.fx.flames(cp,{count:g.low?2:5,radius:l.width*.34,size:[.63,1.26],up:1.7,life:[.21,.42]});
   g.smoke?.emit({pos:{x:cp.x,y:.25,z:cp.z},count:g.low?2:5,radius:l.width*.29,flat:true,speed:[.6,1.9],up:1.48,
    life:[.32,.66],size:[.58,1.10],grow0:.7,grow1:1.7,alpha:.44,c0:[.55,.26,.13],c1:[.17,.12,.12],tex:'smoke',spin:[-.52,.52]});
  }
  return n<5;
 });
}
function warningsFor(g,c,lead){
 const warning=(kind,data,duration=lead)=>c.warnings.push(harborTelegraph(g,{kind,duration,...data}));
 if(c.kind==='hammer'||c.kind==='sweep'){
  warning('cleave',{origin:c.landing,dir:c.dir,radius:c.radius,angle:c.angle});
  if(c.kind==='hammer'&&c.lanes[0].length>.1)warning('charge',c.lanes[0],lead+.34);
 }else if(c.kind==='molds'){
  c.points.forEach((origin,i)=>warning('disc',{origin,radius:3.7},lead+i*.42));
 }else{
  c.lanes.filter(l=>l.length>.1).forEach(l=>warning('charge',l));
 }
}
function fallingMolds(e,c){
 const g=e.game;
 if(!g.assets?.gltf.has('forge_mold'))return;
 const objects=c.points.map((p,i)=>{
  const mold=g.assets.prop('forge_mold');
  mold.name='Falling foundry mold';
  mold.position.copy(p).setY(9.3);mold.rotation.y=.76+i*1.6;
  mold.visible=false;
  g.gfx.scene.add(mold);
  return mold;
 });
 g.fx.add(()=>{
  if(!e.alive||e.forge?.cast!==c)return false;
  objects.forEach((o,i)=>{
   const t=c.t-c.windup-i*.42;
   const k=clamp((t+.47)/.47);
   o.visible=t>=-.47&&t<.46;
   o.position.y=t<0?9.3*(1-k*k):Math.sin(Math.PI*clamp(t/.36))*.44-(t>.32?(t-.32)*5:0);
   o.rotation.z=(1-k)*.14+(t>0&&t<.24?Math.sin(t*25)*.08:0);
  });
  return c.t<c.windup+.91;
 },()=>objects.forEach(o=>o.removeFromParent()));
}

function start(e,kind,phase){
 const g=e.game,origin=e.pos.clone(),aim=g.player.pos.clone(),dir=aim.clone().sub(origin).setY(0).normalize();
 if(!dir.lengthSq())dir.copy(north);
 const c={kind,phase,origin,dir,t:0,hit:new Set(),warnings:[],lanes:[],radius:6.2,angle:BOSS_RUSH_ANGLE,...castInfo[kind]};
 const mark=lead=>{
  aim.copy(g.player.pos).setY(0);
  if(kind==='hammer'||kind==='sweep')lockBossRush(e,c,lead);
  if(kind==='hammer'||kind==='crush'||kind==='ram'){
   const start=c.landing??origin;
   const range=kind==='hammer'?9:kind==='ram'?23:17;
   c.end=g.level.displacement(start,start.clone().addScaledVector(dir,range),kind==='ram'?e.radius:.4);
   c.length=start.distanceTo(c.end);
   c.lanes=[{origin:start,dir,length:c.length,width:kind==='hammer'?3.15:kind==='ram'?5:4.2}];
  }
  if(kind==='rails'){
   const lanes=[60,70,80],aimed=Math.min(2,Math.max(0,Math.round((aim.x-60)/10)));
   const other=(aimed+(phase%2?1:2))%3;
   c.lanes=[aimed,other].map(i=>lane(lanes[i],5.4));
  }
  if(kind==='flood')c.lanes=lavaBands();
  if(kind==='molds'){
   c.points=[aim.setY(0)];
   const side=V(dir.z,-dir.x);
   const alt=g.level.displacement(aim,aim.clone().addScaledVector(side,6.2),.65);
   c.points.push(alt.distanceTo(aim)>3.8?alt:aim.clone().addScaledVector(dir,-5));
   c.points=c.points.map(p=>V(T.MathUtils.clamp(p.x,A.left+1,A.right-1),T.MathUtils.clamp(p.z,A.front+1,A.back-1)));
  }
  warningsFor(g,c,lead);
  if(kind==='molds')fallingMolds(e,c);
 };
 aimBossCast(c,{hammer:.66,rails:.90,molds:1.04,crush:.78,flood:c.windup,sweep:.66,ram:.82}[kind],mark);
 e.forge.cast=c;e.state='attack';e.facing=Math.atan2(dir.x,dir.z);e.intent=kind==='hammer'||kind==='sweep'?'追身重锤 · 破盾 · 落点锁定后横闪':c.label;
 e.playTimed(c.anim,c.windup,{restart:true});
 if(e.type==='forgeking'&&(kind==='hammer'||kind==='crush'))traceForgeHammer(e,c);
 c.warningAudio=bossTell(e,kind,'fg_'+kind+'_tell',.77);
}
function release(e,c,t,dt){
 const g=e.game;
 const event=(at,work)=>{if(t>=at&&t-dt<at)work();};
 if(!c.fired){c.fired=true;releaseBossRush(e,c);c.warningAudio?.stop?.();c.warningAudio=null;}
 if(c.kind==='hammer'||c.kind==='sweep'){
  const end=c.origin.clone().addScaledVector(c.dir,c.radius*.64);
  event(0,()=>{
   g.fx.slash(c.origin,Math.atan2(c.dir.x,c.dir.z),{color:[1.72,.66,.25],r:c.radius,arc:c.angle,y:1.17,dur:.22});
   strike(e,c,end,198,p=>inSector(c.origin,c.dir,p,c.radius,c.angle)&&clearTo(g,c.origin,p));
  });
  if(c.kind==='hammer')event(.34,()=>{
   const at=hammerContact(e,end);
   impact(g,at,1.03);g.gfx.addShake(.26);strike(e,c,at,198,p=>inside(p,c.lanes[0])&&clearTo(g,c.origin,p),{sound:'fg_hammer_slam'});
  });
 }else if(c.kind==='crush'){
  event(0,()=>{const at=hammerContact(e,c.end);laneHeat(g,c.lanes,.62);impact(g,at,1.25);g.gfx.addShake(.35);
   strike(e,c,at,225,p=>inside(p,c.lanes[0])&&clearTo(g,c.origin,p));});
 }else if(c.kind==='molds'){
  c.points.forEach((p,i)=>event(i*.42,()=>{
   impact(g,p,1.1);g.gfx.addShake(.27);
   strike(e,c,p,192,b=>b.distanceTo(p)<=3.7,{sound:i===0?'fg_molds_hit':'fg_mold_slam'});
  }));
 }else if(c.kind==='rails'){
  event(0,()=>{laneHeat(g,c.lanes,1.1);c.lanes.forEach(l=>loudLane(g,l));});
  event(.24,()=>strike(e,c,c.origin,126,p=>c.lanes.some(l=>inside(p,l)),{kind:'projectile'}));
 }else if(c.kind==='flood'){
  for(let i=0;i<(c.vented?2:3);i++)event(i*.82,()=>{
   laneHeat(g,c.lanes,.74,true);c.lanes.forEach(l=>loudLane(g,l,true));
   strike(e,c,c.origin,65,p=>c.lanes.some(l=>inside(p,l))&&!onCooling(p),{kind:'hazard',once:false});
   g.gfx.addShake(.17);
  });
 }else if(c.kind==='ram'){
  event(0,()=>{g.audio.play('fg_ram_hit',e.pos,.9);laneHeat(g,c.lanes,.82);});
  const from=e.pos.clone();
  e.pos.copy(c.origin).lerp(c.end,clamp(t/c.active));
  const traveled=from.distanceTo(e.pos);
  for(const a of targets(g)){
   if(c.hit.has(a)||!inLane(from.clone().addScaledVector(c.dir,-1.45),c.dir,a.pos,traveled+2.9,5))continue;
   if(!clearTo(g,from,a.pos))continue;
   hit(g,a,e.pos,155,{...bossAttack(e,'heavy'),scale:.82});c.hit.add(a);
  }
  if(!c.slammed&&t>=c.active){
   c.slammed=true;
   const hitAnvil=e.pos.distanceTo(ANVIL)<3.6&&c.dir.z>.26;
   if(hitAnvil){c.recover=3.05;g.audio.play('fg_anvil',e.pos,1);}
   impact(g,e.pos,hitAnvil?1.25:.78,false);
  }
 }
}

function mistSteam(g,p,count=9){
 g.smoke?.emit({pos:{x:p.x,y:.27,z:p.z},count:g.low?Math.ceil(count*.6):count,radius:.7,speed:[.4,1.4],up:2.4,flat:true,
  life:[.42,.8],size:[.75,1.4],grow0:.7,grow1:1.4,alpha:.49,c0:[.64,.57,.52],c1:[.39,.40,.44],tex:'smoke',spin:[.2,.6]});
}
export function updateForgeFloor(g,dt){
 const level=g.level;
 if(g.cinematic||!g.player.alive)return;
 if(level.id==='smelter'){
  const p=g.player,inTrack=onCooling(p.pos),entered=inTrack&&!level.wasCooling;
  level.wasCooling=inTrack;
  if(entered&&p.has?.('forgeboots')&&(p._forgeStepAt??0)<=g.time){p._forgeStepAt=g.time+12;p._forgeStepUntil=g.time+3;}
  return;
 }
 if(level.id!=='ironmine')return;
 const p=g.player,s=level.steamCycle??={t:3,index:0};
 if(!s.c){
  const points=g.story.seventh.vent?[V(62,90),V(54,74)]:[V(70,138),V(74,142)];
  const at=points[s.index%points.length];
  if(p.pos.distanceTo(at)>23)return;
  s.t-=dt;if(s.t>0)return;
  const l=lane(at.x,3.8,at.z-2.3,at.z+2.3);
  s.c={l,at,t:0};s.index++;
  g.audio.play('fg_vent',at,.49);mistSteam(g,at,5);
  harborTelegraph(g,{kind:'charge',...l,duration:1.25});
  return;
 }
 const c=s.c;c.t+=dt;
 if(c.t<1.25)return;
 laneHeat(g,[c.l],.59);mistSteam(g,c.at);
 if(inside(p.pos,c.l))hit(g,p,c.at,g.story.seventh.vent?81:53,undefined);
 s.c=null;s.t=5.8;
}

export function ventForge(g,t){
 if(g.level.id!=='smelter'||!t||!g.player.alive)return;
 const e=g.enemies.find(a=>a.alive&&!a.asleep&&a.type==='forgeking'),c=e?.forge?.cast;
 if(!c||!['flood','crush'].includes(c.kind)||c.t>=c.windup)return g.ui.prompt('压表升起时可用手轮泄压');
 if((e.forge.ventReady??0)>g.time||g.level.venting||c.vented)return g.ui.prompt('泄压手轮正在复位');
 const position=g.level.center(t.x,t.z),p=g.player,l=g.level;
 if(p.pos.distanceTo(position)>t.r)return;
 const hp=p.hp;
 l.venting=true;
 g.after(.35,()=>{
  l.venting=false;
  if(g.level!==l||g.cinematic||!p.alive||p.hp<hp||p.pos.distanceTo(position)>t.r||e.forge?.cast!==c||c.t>=c.windup)return;
  c.vented=true;c.recover+=1.32;e.forge.ventReady=g.time+16;
  g.audio.play('fg_vent',position,.86);mistSteam(g,position);
  if(p.has?.('forgegauntlet')&&(p._forgeGauntletAt??0)<=g.time)p._forgeGauntletReady=g.time+5;
  g.ui.toast(c.kind==='flood'?'泄压成功 · 尾波减弱，趁势反击':'泄压成功 · 炉王收锤变慢');
 });
}

function minorUpdate(e,dt,dist){
 const g=e.game,p=g.player,s=e.forge??={};
 if(e.frozen>0||e.stagger>0){if(s.minor){s.minor.w.stop();s.minor=null;s.cd=4;}s.follow=0;return false;}
 s.cd=(s.cd??2+Math.random()*1.8)-dt;
 if(s.follow>0){s.follow-=dt;if(s.follow>0)return true;}
 const c=s.minor;
 if(c){
  c.t+=dt;
  if(c.leap){
   const u=clamp((c.t-c.windup+.26)/.26);
   if(u>0)e.pos.copy(g.level.displacement(e.pos,c.leap.clone().lerp(c.at,u*u*(3-2*u)),e.radius));
  }
  if(c.t<c.windup)return true;
  c.w.stop();s.minor=null;s.cd=6+Math.random()*2;s.follow=.30;e.cd=1.1;e.state='chase';
  g.audio.play(e.T.voice+'_hit',e.pos,.78);
  if(e.type==='boilermonk'&&c.ally?.alive){
   const {ally}=c;ally.hp=Math.min(ally.maxHp,ally.hp+ally.maxHp*.085);g.fx.pillar(ally.pos,'fire',12,3);
  }else if(e.type==='boilermonk'){
   mistSteam(g,c.at,13);
   for(const a of targets(g))if(inSector(e.pos,c.dir,a.pos,6,1.25)&&clearTo(g,e.pos,a.pos))hit(g,a,e.pos,109);
  }else if(e.type==='slagbeast'){
   impact(g,e.pos,.65);
   for(const a of targets(g))if(a.pos.distanceTo(e.pos)<3.1)hit(g,a,e.pos,113);
  }else{
   const dir=c.dir;
   g.fx.slash(e.pos,Math.atan2(dir.x,dir.z),{color:[2.2,.7,.38],arc:2.35,r:4,tex:'slash',dur:.27});
   for(const a of targets(g))if(inSector(e.pos,dir,a.pos,4.1,2.34)&&clearTo(g,e.pos,a.pos))hit(g,a,e.pos,e.type==='slaggeneral'?137:94);
  }
  return true;
 }
 const reach={boilermonk:13,slagbeast:9,forgeminer:3.5,slaggeneral:4.5}[e.type];
 if(e.state==='attack'||s.cd>0||dist>reach||!clearTo(g,e.pos,p.pos))return false;
 const windup=e.type==='boilermonk'?1.4:e.type==='slagbeast'?1.04:.92;
 const dir=p.pos.clone().sub(e.pos).setY(0).normalize(),leap=e.type==='slagbeast'?e.pos.clone():null;
 const target=p.pos.clone().setY(0),at=leap?g.level.displacement(leap,target,e.radius):target;
 const ally=e.type==='boilermonk'?g.enemies.find(a=>a!==e&&a.alive&&!a.T.boss&&a.hp<a.maxHp*.82&&a.pos.distanceTo(e.pos)<10):null;
 const w=e.type==='slagbeast'||ally?harborTelegraph(g,{kind:'disc',origin:ally?.pos??at,radius:e.type==='slagbeast'?3.1:1.1,duration:windup}):
  harborTelegraph(g,{kind:'cleave',origin:e.pos,dir,radius:e.type==='boilermonk'?6:4.1,angle:e.type==='boilermonk'?1.25:2.34,duration:windup});
 s.minor={t:0,windup,dir,at,ally,w,leap};e.face(p.pos.x,p.pos.z);e.playTimed('forgeSkill',windup,{restart:true});
 g.audio.play(e.T.voice,e.pos,.7);
 if(ally)g.fx.bolt(e.pos.clone().setY(2),ally.pos.clone().setY(1.8),{color:[1.4,.5,.16],width:.045,dur:.8});
 return true;
}

export function forgeUpdate(e,dt,dist){
 if(e.T.episode!==7)return false;
 const g=e.game;
 if(e.asleep||g.cinematic||!g.player.alive)return true;
 if(!e.T.boss)return minorUpdate(e,dt,dist);
 const s=e.forge??={index:0,rest:1.25,exposed:0};
 const hp=e.hp/e.maxHp,phase=e.type==='lavagolem'?1:hp>.68?1:hp>.32?2:3;
 s.exposed=Math.max(0,s.exposed-dt);
 if(s.cast){
  const c=s.cast;advanceBossCast(e,c,dt);
  const t=c.t-c.windup;
  if(t>=0&&!c.recovering){
   release(e,c,t,dt);
   const active=c.kind==='flood'&&c.vented?1.25:c.active;
   if(t>=active){
    c.recovering=true;c.warnings.forEach(w=>w.stop());
    s.exposed=c.recover;e.state='chase';e.intent='炉压破绽 · 趁机反击';
    e.play('Idle_B',{fade:.28});
   }
  }
  if(c.recovering&&s.exposed===0){s.cast=null;s.rest=phase===3?.29:.42;}
  return true;
 }
 if(e.phase!==phase){
  e.phase=phase;
  if(e.type==='forgeking'&&phase>1)g.audio.play('fg_phase',e.pos,.64);
  if(phase>1)g.ui.toast(phase===2?'吊模开始移动 · 留意双重落点':'满炉倒灌 · 守住白箭头走道');
 }
 s.rest-=dt;
 const p=g.player;
 if((s.rest>0&&dist>6)||dist>(e.type==='lavagolem'?22:17)||!bossHasSight(e,e.pos,p.pos)){
  const oldX=e.pos.x,oldZ=e.pos.z;e._walk(p.pos.x,p.pos.z,dt,e.T.speed);
  const speed=Math.hypot(e.pos.x-oldX,e.pos.z-oldZ)/dt;
  if(speed>.13)e.locomote('Running_A',speed,{min:.1});else e.play('Idle_B');
  return true;
 }
 if(s.rest>0){e.state='chase';e.face(p.pos.x,p.pos.z);e.play('Idle_B');return true;}
 const set=e.type==='lavagolem'?['ram','sweep','ram']:rotations[phase-1];
 start(e,set[s.index++%set.length],phase);
 return true;
}
export function forgeDamage(e,n,opts,g){
 if(e.T.episode!==7)return n;
 let factor=exposed(e)?(e.type==='lavagolem'?1.2:1.25):e.T.boss?.9:1;
 if(e.type==='slaggeneral'&&e.state!=='attack'&&!e.forge?.minor){
  const d=(opts.from??g.player.pos).clone().sub(e.pos).setY(0).normalize();
  if(d.dot(V(Math.sin(e.facing),Math.cos(e.facing)))>.64)factor*=.67;
 }
 if(e.T.boss&&exposed(e)&&g.player.has?.('forgeoath'))factor*=1.1;
 return Math.max(1,Math.round(n*factor));
}
export function forgeFootfall(e,before){
 const action=e.current,half=action.getClip().duration/2,end=action.time;
 if(end>=before&&!(before<half&&end>=half))return;
 const foot=e.bone(end<before?'RightFoot':'LeftFoot');
 e.game.audio.play('fg_step',foot?.getWorldPosition(V())??e.pos,e.type==='forgeking'?.62:.46);
}
export function clearForgeCast(e){
 e.forge?.minor?.w.stop();
 const c=e.forge?.cast;
 c?.warnings.forEach(w=>w.stop());c?.warningAudio?.stop?.();
 e.forge=null;
}
