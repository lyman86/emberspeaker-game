import * as T from 'three';
import { bossHasSight, lockBossRush, releaseBossRush } from './combat.js';
import { FINALE_STYLE, finaleMoveCue } from './finale-data.js';
import { moonTrace, moonSweep, oathPhantom } from './moon-vfx.js';

const up=new T.Vector3(0,1,0);
const gold=[2.2,1.46,.43],safe=[.49,2.25,1.64],blood=[2.9,.23,.54],voidLight=[1.66,.90,3.4],ash=[2.42,.57,.28];
const ground=p=>p.clone().setY(0);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const dir=(a,b)=>{
 const out=ground(b).sub(ground(a)).normalize();
 return out.lengthSq()?out:out.set(0,0,1);
};
const across=d=>d.clone().applyAxisAngle(up,Math.PI/2);
const around=(p,d,n)=>ground(p).addScaledVector(d,n);
const circle=(origin,width,inner=0)=>({origin,width,inner,mode:1});
const fan=(origin,dir,width,angle)=>({origin,dir,width,angle,mode:2});
const lane=(a,b,width)=>({origin:a,dir:dir(a,b),length:distance(a,b),width});
function contains(q,s){
 const x=q.x-s.origin.x,z=q.z-s.origin.z,d=Math.hypot(x,z);
 if(s.mode===1)return d<=s.width&&d>=s.inner;
 const along=x*s.dir.x+z*s.dir.z;
 if(s.mode===2)return d<=s.width&&along>=d*Math.cos(s.angle);
 return along>=0&&along<=s.length&&Math.abs(x*s.dir.z-z*s.dir.x)<=s.width*.5;
}

export const FINALE_CASTS={
 rolling_gear:[1.12,1.28,1.32,'滚齿轮 · 横移离开滚道','finaleThrow'],
 pendulum:[1.12,1.03,1.32,'擒纵摆锤 · 离开扇区','finaleSlash'],
 clamp:[1.21,.62,1.32,'对合夹钳 · 从两端撤离','finaleCrush'],
 rewind:[2.37,1.18,1.58,'逆时回拨 · 远离旧脚印','finaleRaise'],
 midnight:[2.36,3.20,2.40,'大招 · 零点停摆 · 让开旋转的钟面','finaleConjure'],
 red_duet:[1.08,.91,1.18,'双影突刺 · 躲开交叉的红线','finaleThrust'],
 blood_thread:[2.15,.08,1.50,'血契绞索 · 跑出血印挣断绳索','finaleGrab'],
 blood_orbs:[1.07,2.27,1.18,'噬血珠 · 拉开后横切甩开追踪','finaleThrow'],
 blood_guard:[2.05,.08,1.50,'月镜反刺 · 绕至女爵背后','finaleBrace'],
 blood_moon:[2.88,2.42,2.35,'大招 · 血月洪潮 · 登上高亮石岛','finaleSummon'],
 feathers:[1.27,.82,1.23,'裂羽齐射 · 穿过羽刃之间的空隙','finaleThrow'],
 star_well:[2.12,.08,1.55,'坠星井 · 逆着引力跑出裂环','finaleConjure'],
 rift_scar:[1.18,2.34,1.20,'虚空裂痕 · 绕过地缝或用位移穿越','finaleCrush'],
 rift_anchors:[1.38,1.42,1.42,'三角锚链 · 远离亮起的那条边','finaleSummon'],
 skyfall:[2.28,1.99,2.42,'大招 · 天穹坠落 · 先进星核','finaleRaise'],
 royal_step:[1.37,.14,1.20,'夺步重斩 · 落点锁定后横移','finaleSlash'],
 royal_echoes:[1.18,1.18,1.30,'王影夹击 · 依次避开两侧影卫','finaleGrab'],
 royal_guard:[1.35,.36,1.58,'灰烬近卫 · 优先击杀护卫','finaleSummon'],
 royal_decree:[2.56,.14,1.68,'七钟王令 · 绕到王背后，或打断','finaleBrace'],
 seventh_toll:[2.46,4.50,2.66,'大招 · 第七响 · 准备站稳','finaleRaise'],
};

function visual(g,c,geometry,color,{metal=false,opacity=1}={}){
 const mat=metal?new T.MeshStandardMaterial({color:new T.Color(...color).multiplyScalar(.42),metalness:.82,roughness:.31,
  emissive:new T.Color(...color).multiplyScalar(.27),emissiveIntensity:.52}):
  new T.MeshBasicMaterial({color:new T.Color(...color),transparent:true,opacity,depthWrite:false});
 const mesh=new T.Mesh(geometry,mat);
 g.gfx.scene.add(mesh);
 c.markers.push({stop(){mesh.removeFromParent();geometry.dispose();mat.dispose();}});
 return mesh;
}

function makeGear(){
 const shape=new T.Shape(),hole=new T.Path(),teeth=14;
 for(let i=0;i<teeth*4;i++){
  const a=i/(teeth*4)*Math.PI*2,r=i%4===1||i%4===2?1.57:1.23;
  shape[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r);
 }
 shape.closePath();hole.absarc(0,0,.51,0,Math.PI*2,true);shape.holes.push(hole);
 return new T.ExtrudeGeometry(shape,{depth:.49,bevelEnabled:true,bevelThickness:.08,bevelSize:.075,bevelSegments:1,curveSegments:12}).translate(0,0,-.245);
}

function floodSurface(g,c,center,islands,radius,seconds,impact){
 const geometry=new T.PlaneGeometry(102,102).rotateX(-Math.PI/2);
 const off=new T.Vector2(999,999);
 const positions=Array.from({length:6},(_,i)=>islands[i]?new T.Vector2(islands[i].x-center.x,islands[i].z-center.z):off);
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{
   t:{value:0},strength:{value:impact?.75:.25},islands:{value:positions},radius:{value:radius},
  },
  vertexShader:'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform float t,strength,radius;uniform vec2 islands[6];
   void main(){
    if(length(p)>51.)discard;
    float d=99.;
    for(int i=0;i<6;i++)d=min(d,length(p-islands[i]));
    if(d<radius)discard;
    float foam=exp(-(d-radius)*2.4);
    float wave=.5+.5*sin(p.y*.73+sin(p.x*.47-t*4.)*.9-t*9.);
    float rift=pow(.5+.5*cos(p.x*.37+p.y*.17-t*2.4),4.);
    vec3 color=mix(vec3(.19,.015,.036),vec3(.86,.21,.33),wave*.4+foam*.4+rift*.12);
    gl_FragColor=vec4(color,strength*(.44+wave*.45+foam*.24));
   }`,
 });
 const mesh=new T.Mesh(geometry,mat);
 mesh.position.copy(center).setY(.074);mesh.renderOrder=4;g.gfx.scene.add(mesh);
 let elapsed=0,stopped=false;
 const stop=()=>{if(!stopped){stopped=true;mesh.removeFromParent();geometry.dispose();mat.dispose();}};
 if(!impact)c.markers.push({stop});
 g.fx.add(dt=>{
  if(stopped)return false;
  if(g.cinematic)return true;
  elapsed+=dt;mat.uniforms.t.value=elapsed;
  if(impact)mat.uniforms.strength.value=.75*(1-elapsed/seconds)**2;
  return elapsed<seconds;
 },stop);
}

function prepare(e,c,hit){
 const g=e.game,p=g.player,lv=g.level,st=FINALE_STYLE[e.T.episode];
 const w=c.windup,origin=c.origin,d=c.dir,arena=lv.center(lv.spec.arena,14);
 const mid=distance(arena,p.pos)>23?ground(p.pos):arena;
 const at=(seconds,act)=>c.events.push({seconds,act});
 const watch=(from,to,tick)=>c.motions.push({from,to,tick});
 const warn=(shape,seconds,color=st.trace)=>c.markers.push(moonTrace(g,{...shape,seconds,color}));
 const flash=(shape,color=st.trace)=>moonTrace(g,{...shape,seconds:.23,color,phase:2});
 const mark=(point,r,seconds,color=safe)=>warn(circle(point,r,r*.72),seconds,color);
 const hitShapes=(shapes,power,heavy=true,breaks=false,source=origin)=>hit(source,power,q=>shapes.some(s=>contains(q,s)),heavy,breaks);
 const say=text=>{e.intent=text;};
 const cue=(point=e.pos,volume=.86)=>g.audio.play(finaleMoveCue(e.T.episode,c.kind),point,volume);
 const crack=(point,color=st.trace,r=3.2)=>g.fx.ring(point,{color,r0:.22,r1:r,dur:.39,opacity:.84});
 const spark=(point,color=st.trace,r=1)=>g.particles.emit({pos:point,count:g.low?6:16,radius:r,speed:[2,5.5],up:3.6,life:[.18,.55],
  size:[.06,.19],c0:color,c1:[.23,.13,.19],tex:'glint',gravity:8});
 const bind=(a,b,color=st.trace,dur=.19,width=.055)=>g.fx.bolt(a.clone().setY(.5),b.clone().setY(.5),{color,dur,width,branches:0});
 const free=(p,r)=>{
  const point=lv.nearestFree(p.x,p.z,r)??origin;
  return new T.Vector3(point.x,0,point.z);
 };
 return {g,p,lv,st,w,origin,d,mid,at,watch,warn,flash,mark,hitShapes,say,cue,crack,spark,bind,free};
}

export function planFinaleBoss(e,c,hit){
 const {g,p,lv,st,w,origin,d,mid,at,watch,warn,flash,mark,hitShapes,say,cue,crack,spark,bind,free}=prepare(e,c,hit);
 const t=()=>ground(p.pos);
 switch(c.kind){
 case 'rolling_gear': {
  const bearing=dir(origin,p.pos),end=lv.displacement(origin,around(origin,bearing,29),.46);
  const track=lane(origin,end,3.7);
  warn(track,w,gold);
  const gear=visual(g,c,makeGear(),[1.46,.82,.29],{metal:true});
  gear.position.copy(origin).setY(2.45);
  gear.rotation.y=Math.atan2(bearing.x,bearing.z)+Math.PI/2;
  const struck=new Set();
  at(w,()=>cue(origin));
  watch(w,w+1.28,(k)=>{
   gear.position.lerpVectors(origin,end,k).setY(1.65);
   gear.rotation.z=k*track.length*.69;
   hit(gear.position,1.00,(q,target)=>distance(q,gear.position)<=1.83&&bossHasSight(e,gear.position,q)&&!struck.has(target)&&struck.add(target),true);
  });
  at(w+1.28,()=>{crack(gear.position,gold,2.2);spark(gear.position,gold);gear.visible=false;});
  break;
 }
 case 'pendulum': {
  // A warning shows the full swing. The impact follows the arm and hammer head.
  const arc=1.22,length=14,pivot=origin;
  warn(fan(pivot,d,length+1.95,arc+.13),w,gold);
  const arm=visual(g,c,new T.BoxGeometry(.22,.28,length),[.91,.62,.26],{metal:true});
  const weight=visual(g,c,new T.CylinderGeometry(1.45,1.85,1.55,8),[1.65,1.12,.39],{metal:true});
  const orient=k=>{
   const heading=d.clone().applyAxisAngle(up,arc*(1-2*k));
   arm.position.copy(around(pivot,heading,length*.5)).setY(1.56);
   arm.rotation.y=Math.atan2(heading.x,heading.z);
   weight.position.copy(around(pivot,heading,length)).setY(1.42);
   return heading;
  };
  orient(0);at(w,()=>cue(pivot));
  const struck=new Set();
  watch(w,w+1.03,k=>{
   const heading=orient(k),s={origin:pivot,dir:heading,length,width:1.46};
   hit(pivot,.90,(q,target)=>(contains(q,s)||distance(q,weight.position)<1.9)&&bossHasSight(e,pivot,q)&&!struck.has(target)&&struck.add(target),true);
  });
  at(w+1.03,()=>{spark(weight.position,gold,2);});
  break;
 }
 case 'clamp': {
  const pinch=t(),side=across(d),length=15,width=2.2;
  const jaws=[-1,1].map(sign=>{
   const start=around(pinch,side,sign*5.4),end=around(pinch,side,sign*1.02);
   warn(lane(around(start,d,-length/2),around(start,d,length/2),width),w,gold);
   warn(lane(around(end,d,-length/2),around(end,d,length/2),width),w,gold);
   const obj=visual(g,c,new T.BoxGeometry(width,.85,length),[1.48,.95,.37],{metal:true});
   obj.position.copy(start).setY(.64);obj.rotation.y=Math.atan2(d.x,d.z);
   return {start,end,obj};
  });
  at(w,()=>cue(pinch));const struck=new Set();
  watch(w,w+.62,k=>{
   for(const j of jaws)j.obj.position.lerpVectors(j.start,j.end,k).setY(.64);
   const tracks=jaws.map(j=>lane(around(j.obj.position,d,-length/2),around(j.obj.position,d,length/2),width));
   hit(pinch,.93,(q,target)=>tracks.some(s=>contains(q,s))&&!struck.has(target)&&struck.add(target),true);
  });
  at(w+.62,()=>{crack(pinch,gold,3.7);spark(pinch,gold,3.5);});
  break;
 }
 case 'rewind': {
  const past=[];
  for(const snap of [0,.46,.92])at(snap,()=>{
   const atFoot=t();past.push(atFoot);mark(atFoot,1.1,w-snap+.55,gold);
  });
  for(const [i,leave] of [w,w+.53,w+1.06].entries()){
   at(leave-1.03,()=>{warn(circle(past[2-i],3.35),1.03,[1.14,2.17,2.75]);});
   at(leave,()=>{
    const point=past[2-i];cue(point,.65);flash(circle(point,3.35));spark(point,st.trace,2.2);crack(point,st.trace,3.35);
    hitShapes([circle(point,3.35)],i===0?.77:.54,i===0,false,point);
   });
  }
  break;
 }
 case 'midnight': {
  const axis=dir(mid,p.pos);
  const dial=visual(g,c,makeGear(),[1.65,1.03,.34],{metal:true});
  dial.position.copy(mid).setY(.39);dial.rotation.x=-Math.PI/2;dial.scale.setScalar(1.75);
  watch(0,w+3.20,k=>{dial.rotation.z=k*2.24;});
  mark(mid,3.4,w+3.06,gold);
  for(const [i,fire] of [w,w+1.58,w+3.16].entries()){
   const direction=axis.clone().applyAxisAngle(up,.63*i);
   const danger=[direction,direction.clone().negate()].map(v=>fan(mid,v,48,.73));
   at(i===0?0:fire-1.52,()=>{danger.forEach(s=>warn(s,i===0?w:1.52,gold));if(i)say('零点停摆 · 第 '+(i+1)+' 次转位');});
   at(fire,()=>{
    cue(mid);danger.forEach(s=>{flash(s,gold);bind(mid,around(mid,s.dir,25),gold,.24,.11);});
    hitShapes(danger,i===0?1:.87,true,i===2,mid);
   });
  }
  break;
 }
 case 'red_duet': {
  const aim=t(),side=across(d);
  const thrusts=[1,-1].map(sign=>{
   const a=free(around(around(aim,d,-6.4),side,sign*8.5),e.radius);
   const b=free(around(around(aim,d,6.6),side,-sign*7.1),e.radius);
   const end=lv.displacement(a,b,e.radius);
   return lane(a,end,2.85);
  });
  thrusts.forEach((s,i)=>warn(s,w+i*.84,i?blood:[3.1,.73,.88]));
  thrusts.forEach((s,i)=>at(w+i*.84,()=>{
   const end=around(s.origin,s.dir,s.length);
   cue(s.origin,.75);flash(s,blood);bind(s.origin,end,blood,.16,.10);
   e.pos.copy(end);e.face(s.origin.x,s.origin.z);
   g.fx.slash(end,e.facing,{r:3,color:blood,arc:1.4,tilt:.24});
   hitShapes([s],i?.63:1.04,i===0,false,s.origin);
  }));
  break;
 }
 case 'blood_thread': {
  const stamp=t(),radius=8.4;let broken=false;
  warn(circle(stamp,radius,radius-.29),w,blood);
  mark(stamp,2.0,w,blood);
  const thread=visual(g,c,new T.CylinderGeometry(.067,.105,1,7),blood,{opacity:.90});
  watch(0,w,()=>{
   if(!broken&&(distance(p.pos,stamp)>radius||!bossHasSight(e,e.pos,p.pos))){
    broken=true;thread.visible=false;say('血契已挣断 · 反击');crack(p.pos,safe,2.4);g.audio.play('fa_10_break',p.pos,.74);
   }
   if(broken)return;
   const a=e.pos.clone().setY(1.8),b=p.pos.clone().setY(1.25),axis=b.clone().sub(a);
   thread.position.copy(a).lerp(b,.5);thread.quaternion.setFromUnitVectors(up,axis.clone().normalize());
   thread.scale.y=axis.length();
  });
  at(w,()=>{
   if(broken)return;
   cue(p.pos);crack(p.pos,blood,4);spark(p.pos,blood,2);
   const hp=p.hp;
   hit(p.pos,1.02,(_,target)=>target===p,true);
   if(p.hp<hp){
    e.hp=Math.min(e.maxHp,e.hp+e.maxHp*.037);
    g.ui.number?.(e.pos,'吸取生命','info');
   }
  });
  break;
 }
 case 'blood_orbs': {
  const orbs=[-.63,0,.63].map(angle=>{
   const heading=d.clone().applyAxisAngle(up,angle);
   const ball=visual(g,c,new T.IcosahedronGeometry(.76,1),blood,{opacity:.93});
   ball.position.copy(around(origin,heading,3.0)).setY(1.5);crack(ball.position,blood,1.5);
   return {ball,heading,pos:ground(ball.position)};
  });
  let struck=false;
  at(w,()=>cue(origin));
  watch(w,w+2.27,(k,dt)=>{
   for(const o of orbs){
    if(!o.ball.visible)continue;
    if(k<.36)o.heading.lerp(dir(o.pos,p.pos),Math.min(1,dt*1.95)).normalize();
    const next=around(o.pos,o.heading,dt*(8+k*4));
    if(!bossHasSight(e,o.pos,next)){o.ball.visible=false;spark(o.pos,blood);continue;}
    o.pos.copy(next);o.ball.position.copy(o.pos).setY(1.5+.23*Math.sin(k*20));o.ball.rotation.y+=dt*4;
    if(!struck&&distance(p.pos,o.pos)<=1.26){
     struck=true;o.ball.visible=false;crack(o.pos,blood,2.2);
     hit(o.pos,1.19,(_,target)=>target===p,false);
    }
   }
  });
  break;
 }
 case 'blood_guard': {
  const arc=fan(origin,d,10.5,1.20);
  warn(arc,w,blood);c.guard=arc;
  mark(origin,2.3,w,blood);
  at(w,()=>{
   c.guard=null;cue(origin);flash(arc,blood);g.fx.slash(origin,e.facing,{r:8,color:blood,arc:2.4,y:1.1});
   hitShapes([arc],1.08,true,false,origin);
  });
  break;
 }
 case 'blood_moon': {
  const islands=[];
  for(const x of [-13,0,13])for(const z of [-8,8]){
   const point=free(mid.clone().add(new T.Vector3(x,0,z)),.7);
   if(islands.every(q=>distance(q,point)>5))islands.push(point);
  }
  // The center corridor always has a walkable strip even if the fight left the hall.
  if(islands.length<2)islands.push(free(around(mid,dir(mid,origin),10),.7),mid);
  const radius=5.55,area=circle(mid,51);
  const show=(points,length)=>{
   floodSurface(g,c,mid,points,radius,length,false);
   points.forEach(q=>{warn(circle(q,radius,radius-.42),length,safe);mark(q,radius*.77,length,safe);});
  };
  const flood=points=>{
   floodSurface(g,c,mid,points,radius,.71,true);
   cue(mid,.97);g.fx.shockwave(mid,{r1:31,dur:.50,strength:.035});
   g.fx.ring(mid,{color:blood,r0:10,r1:32,dur:.62,opacity:.96});
   hit(mid,1.08,q=>contains(q,area)&&!points.some(a=>distance(a,q)<=radius),true);
  };
  show(islands,w);
  at(w,()=>{
   flood(islands);
   const taken=islands.reduce((a,b)=>distance(p.pos,a)<distance(p.pos,b)?a:b);
   const next=islands.filter(q=>distance(q,taken)>radius);
   if(!next.length)next.push(free(around(mid,dir(taken,origin),12),.7));
   say('血月洪潮 · 你最近的石岛开始下沉，换岛');
   warn(circle(taken,radius),2.35,blood);show(next,2.35);
   at(w+2.35,()=>flood(next));
  });
  break;
 }
 case 'feathers': {
  const count=7,length=26;
  const wings=Array.from({length:count},(_,i)=>{
   const heading=d.clone().applyAxisAngle(up,(i-3)*.315);
   const start=around(origin,heading,1.8),shape={origin:start,dir:heading,length,width:1.65};
   warn(shape,w,voidLight);
   const shard=visual(g,c,new T.ConeGeometry(.32,1.8,4),voidLight,{opacity:.93});
   shard.rotation.x=Math.PI/2;shard.rotation.z=-Math.atan2(heading.x,heading.z);
   shard.position.copy(start).setY(2.65);
   return {start,heading,shape,shard};
  });
  at(w,()=>cue(origin));
  const struck=new Set();
  watch(w,w+.82,k=>{
   for(const f of wings){
    f.shard.position.copy(around(f.start,f.heading,length*k)).setY(1.04+1.6*(1-k));
    if(!bossHasSight(e,f.start,f.shard.position))f.shard.visible=false;
    const point=f.shard.position;
    hit(point,1.02,(q,target)=>f.shard.visible&&distance(q,point)<.87&&!struck.has(target)&&struck.add(target),true);
   }
  });
  break;
 }
 case 'star_well': {
  const anchor=t(),radius=8.5,well=circle(anchor,5.15);
  warn(circle(anchor,radius,radius-.30),w,voidLight);
  warn(well,w,voidLight);mark(anchor,3.5,w+.12,st.trace);
  const core=visual(g,c,new T.IcosahedronGeometry(1.32,1),[.30,.13,.64],{opacity:.96});
  core.position.copy(anchor).setY(1.45);
  watch(0,w,(k,dt)=>{
   core.rotation.y+=dt*2.8;core.scale.setScalar(.70+.55*k);
   const range=distance(p.pos,anchor);
   if(k>=.18&&range>.15&&range<radius&&p.alive&&p.invuln<=0&&!p.buffs?.divineWings){
    const v=dir(p.pos,anchor);
    lv.move(p.pos,v.x*dt*2.0,v.z*dt*2.0,p.radius);
   }
  });
  at(w,()=>{
   cue(anchor);flash(well,voidLight);crack(anchor,voidLight,8);
   g.fx.shockwave(anchor,{r1:9,dur:.47,strength:.048});
   spark(anchor,voidLight,3.4);hitShapes([well],1.20,true,true,anchor);
  });
  break;
 }
 case 'rift_scar': {
  const target=t(),normal=across(d);
  const scar=lane(around(target,normal,-18),around(target,normal,18),3.05);
  warn(scar,w,voidLight);
  at(w,()=>{cue(target);warn(scar,2.34,voidLight);moonSweep(g,scar,voidLight,.29);});
  const struck=new Set();
  watch(w,w+2.34,()=>{
   hit(target,1.47,(q,actor)=>contains(q,scar)&&!struck.has(actor)&&struck.add(actor),false);
  });
  break;
 }
 case 'rift_anchors': {
  const focus=t(),nodes=[0,2.094,4.189].map(angle=>free(around(focus,d.clone().applyAxisAngle(up,angle),7.8),.6));
  const prisms=nodes.map(q=>{
   mark(q,1.33,w+1.39,voidLight);
   const gem=visual(g,c,new T.OctahedronGeometry(.97),voidLight,{opacity:.86});
   gem.position.copy(q).setY(1.25);return gem;
  });
  watch(0,w+1.42,(k,dt)=>{prisms.forEach(gem=>{gem.rotation.y+=dt*2.4;gem.position.y=1.25+.4*Math.sin(k*10);});});
  const struck=new Set();
  nodes.forEach((a,i)=>{
   const b=nodes[(i+1)%3],beam=lane(a,b,2.55),fire=w+i*.65;
   at(fire-.91,()=>warn(beam,.91,voidLight));
   at(fire,()=>{
    cue(a,.78);flash(beam,voidLight);bind(a,b,voidLight,.24,.11);
    hit(a,1.10,(q,target)=>contains(q,beam)&&!struck.has(target)&&struck.add(target),true);
   });
  });
  break;
 }
 case 'skyfall': {
  const core=t(),rim=circle(core,49,8.5),inner=circle(core,9.2);
  warn(rim,w,voidLight);mark(core,7.6,w,safe);
  const comet=visual(g,c,new T.IcosahedronGeometry(2.25,1),voidLight,{opacity:.90});
  comet.position.copy(core).setY(18);
  watch(0,w,(k,dt)=>{comet.position.y=18-16*k*k;comet.rotation.y+=dt*3;});
  at(w,()=>{
   cue(core,1);g.gfx.addShake(.56);flash(rim,voidLight);crack(core,voidLight,33);
   g.fx.shockwave(core,{r1:33,dur:.78,strength:.055});comet.visible=false;
   hitShapes([rim],1.14,true,false,core);warn(inner,1.86,ash);
   say('天穹坠落 · 星核过载，撤到外圈');
  });
  at(w+1.86,()=>{
   cue(core,1);flash(inner,ash);g.fx.explode(core,9.2,'dark',1.1);spark(core,voidLight,5);
   hitShapes([inner],1.24,true,true,core);
  });
  break;
 }
 case 'royal_step': {
  c.r=7.05;
  const angle=1.62;
  at(w-.72,()=>{
   c.dir.copy(dir(origin,p.pos));e.face(p.pos.x,p.pos.z);
   lockBossRush(e,c,.72);warn(fan(c.landing,c.dir,c.r,angle),.72,gold);
  });
  at(w,()=>{
   cue(c.landing);releaseBossRush(e,c);const slash=fan(c.origin,c.dir,c.r,angle);
   flash(slash,gold);g.fx.slash(e.pos,e.facing,{r:c.r,color:gold,arc:angle*2,y:1.15,tilt:-.19});spark(e.pos,gold,3);
   hit(e.pos,1.16,q=>contains(q,slash)&&bossHasSight(e,e.pos,q),true,true);
  });
  break;
 }
 case 'royal_echoes': {
  const aim=t(),side=across(d);
  const twins=[-1,1].map(sign=>{
   const point=free(around(aim,side,sign*7.1),e.radius);
   mark(point,2.0,w+(sign===1?1.07:0),ash);
   return point;
  });
  twins.forEach((point,i)=>{
   const fire=w+i*1.06;
   let scene;
   at(fire-.93,()=>{
    const heading=dir(point,p.pos);scene=fan(point,heading,9,1.28);warn(scene,.93,i?ash:gold);
    c.markers.push(oathPhantom(g,e,point,heading,.93,{
     profile:'ashenking',clip:'finaleSlash',tint:0xf4b273,color:0x84624f,opacity:.55,
    }));
   });
   at(fire,()=>{
    cue(point,.78);flash(scene,ash);
    g.fx.slash(point,Math.atan2(scene.dir.x,scene.dir.z),{r:9,color:ash,y:1.32,arc:2.56,tilt:.26});spark(point,ash,1.6);
    hitShapes([scene],i?.81:1.03,true,false,point);
   });
  });
  break;
 }
 case 'royal_guard': {
  const side=across(d);
  const posts=[-1,1].map(sign=>free(around(origin,side,sign*5.7),.93));
  posts.forEach(point=>mark(point,2.6,w,gold));
  at(w,()=>{
   cue(origin);crack(origin,gold,6);
   for(const point of posts){
    g.fx.pillar(point,'fire',10,2.15);
    const guard=g.spawnEnemy('crownattendant',point.x,point.z,{tag:'summon',level:e.level,spawnIn:true});
    e.finale.guards.push(guard);
   }
   say('近卫护王 · 击杀可解除王的减伤');
  });
  break;
 }
 case 'royal_decree': {
  const decree=fan(origin,d,34,Math.PI*.50);
  warn(decree,w,gold);c.interruptible=true;
  mark(origin,2.85,w,gold);
  at(w,()=>{
   c.interruptible=false;
   cue(origin,1);flash(decree,gold);g.fx.shockwave(origin,{r1:27,dur:.60,strength:.048});spark(origin,gold,3);
   hit(e.pos,1.23,q=>contains(q,decree)&&bossHasSight(e,origin,q),true,true);
  });
  break;
 }
 case 'seventh_toll': {
  const stay=1.20,jump=4.45,near=7.3;
  let stayAt,leaveAt,royalAt;
  // The first order only samples the last part of the warning.
  at(w-.62,()=>{stayAt=t();mark(stayAt,stay,.62,safe);say('第一拍 · 止步 · 留在脚下的小圈');});
  at(w,()=>{
   cue(stayAt);crack(stayAt,gold,4);hit(stayAt,1.04,(q,target)=>target===p&&distance(q,stayAt)>stay,true);
   leaveAt=t();warn(circle(leaveAt,jump),1.38,ash);say('第二拍 · 离印 · 跑出脚下红圈');
  });
  at(w+1.38,()=>{
   cue(leaveAt);flash(circle(leaveAt,jump),ash);spark(leaveAt,ash,4);crack(leaveAt,ash,jump);
   hitShapes([circle(leaveAt,jump)],1.13,true,false,leaveAt);
   if(distance(e.pos,p.pos)>17){
    const goal=around(e.pos,dir(e.pos,p.pos),distance(e.pos,p.pos)-15.4);
    const landing=lv.displacement(e.pos,goal,e.radius);
    bind(e.pos,landing,gold,.21,.10);e.pos.copy(landing);
   }
   royalAt=ground(e.pos);warn(circle(royalAt,near,near-.32),2.96,safe);mark(royalAt,near*.87,2.96,safe);
   c.interruptible=true;e.poise=0;say('第三拍 · 破誓 · 进王身金圈或打断');
  });
  at(w+4.34,()=>{
   e.playTimed('finaleCrush',.23);
   c.interruptible=false;
   cue(royalAt,1);g.gfx.addShake(.68);g.fx.shockwave(royalAt,{r1:37,dur:.77,strength:.061});
   crack(royalAt,gold,33);spark(royalAt,gold,6);
   hit(royalAt,1.21,q=>distance(q,royalAt)>near,true,true);
  });
  break;
 }
 }
}

export function tickFinaleBossCast(c,dt){
 for(const m of c.motions){
  const step=Math.min(c.t,m.to)-Math.max(c.t-dt,m.from);
  if(step>0)m.tick((Math.min(c.t,m.to)-m.from)/(m.to-m.from),step);
 }
 while(c.events[0]?.seconds<=c.t)c.events.shift().act();
}
