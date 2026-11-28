import * as T from 'three';
import { Actor } from './actor.js';
import { SwingTrail } from './vfx.js';
const plane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const frost=[.73,1.8,2.65],shadow=[1.18,.48,2.20],safe=[.35,2.25,1.6];

/** One floor material drives the exact width of the combat trace on every quality setting. */
export function moonTrace(g,{origin,dir=V(0,0,1),width,length,seconds,mode=0,angle=1.9,inner=0,color=shadow,phase=0}){
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
  uniforms:{t:{value:0},life:{value:seconds},angle:{value:angle},inner:{value:inner/width},mode:{value:mode},tone:{value:new T.Color(...color)},phase:{value:phase}},
  vertexShader:'varying vec2 p;void main(){p=position.xz*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform float t,life,angle,inner,mode,phase;uniform vec3 tone;
   void main(){
    vec2 q=p;
    float dist=length(q),d=max(abs(q.x),abs(q.y));
    if(mode>.5 && mode<1.5)d=dist;
    if(mode>1.5)d=max(dist,abs(atan(q.x,q.y))/angle);
    if(d>1.||dist<inner)discard;
    float k=clamp(t/life,0.,1.);
    float edge=max(smoothstep(.91,.985,d),step(.001,inner)*(1.-smoothstep(inner,inner+.045,dist)));
    float ticks=step(.83,cos(atan(q.x,q.y)*28.))*smoothstep(.77,.85,d);
    float engrave=pow(.5+.5*sin(q.x*65.+cos(q.y*20.)*.65),12.)*pow(.5+.5*sin(q.y*53.),14.);
    float grain=pow(.5+.5*sin(92.*q.x-75.*q.y+q.y*q.y*48.+t*12.),12.);
    float scan=exp(-25.*abs((mode<.5?(q.y+1.)*.5:d)-max(.05,k)));
    float leading=.50+.26*sin(t*13.+phase*2.1);
    float alpha=(.095+edge*.49+ticks*.21+grain*.067+engrave*.22+scan*.29)*leading;
    if(phase>1.5)alpha*=min(1.,k*6.)*pow(1.-k,1.3)*3.;
    gl_FragColor=vec4(mix(tone,tone+vec3(.65,.6,.45),edge*.55),alpha);
   }`,
 });
 const m=new T.Mesh(plane,mat);
 m.position.copy(origin).setY(.087+(phase>0?.015:0));
 if(mode===0){m.position.addScaledVector(dir,length*.5);m.scale.set(width,1,length);}else m.scale.set(width*2,1,width*2);
 m.rotation.y=Math.atan2(dir.x,dir.z);m.renderOrder=5;
 g.gfx.scene.add(m);let t=0,removed=false;
 const stop=()=>{if(removed)return;removed=true;m.removeFromParent();mat.dispose();};
 g.fx.add(dt=>{if(removed)return false;if(g.cinematic)return true;t+=dt;mat.uniforms.t.value=t;return t<seconds;},stop);
 return {stop};
}

export function moonSweep(g,lane,color=frost,flash=.48){
 const {origin,dir,length,width}=lane;
 moonTrace(g,{...lane,color,seconds:flash,phase:2});
 const p=origin.clone().addScaledVector(dir,length*.76);
 g.fx.bolt(origin.clone().setY(.58),p.clone().setY(.52),{color,dur:.16,width:.07,branches:g.low?0:1});
 g.particles.emit({pos:p,count:g.low?7:21,radius:width*.40,speed:[1.8,6.5],up:2.7,life:[.22,.77],size:[.047,.14],c0:color,c1:[.15,.11,.32],tex:'glint',gravity:6});
 g.smoke.emit({pos:p,count:g.low?1:4,radius:width/2,flat:true,speed:[.3,1],up:.4,life:[.48,1.2],size:[.7,2.2],c0:[.26,.24,.41],c1:[.08,.10,.18],alpha:.3});
}

/** Sweep a ribbon between two points baked onto Roland's sword. */
export function oathBladeTrail(e,c,beats){
 const root=e.model,heel=root?.getObjectByName('RolandEdgeHeel'),tip=root?.getObjectByName('RolandEdgeTip');
 if(!heel||!tip)return;
 const g=e.game,a=V(),b=V(),trail=new SwingTrail(g.gfx.scene,{color:[.85,1.95,3.6],life:.19,max:g.low?14:24});
 let stopped=false;
 const stop=()=>{if(!stopped){stopped=true;trail.dispose();}};
 g.fx.add(dt=>{
  if(stopped||!e.alive)return false;
  if(g.cinematic)return true;
  const t=c.t-c.windup;
  if(beats.some(beat=>t>beat-.13&&t<beat+.16))trail.push(heel.getWorldPosition(a),tip.getWorldPosition(b));
  trail.update(dt);
  return true;
 },stop);
 c.visuals.push({stop});
}

/** Narrow white cutting edge with two translucent faces that dissolve behind the flash. */
export function oathEdge(g,lane,color){
 if(lane.length<.05)return;
 const geo=new T.PlaneGeometry(1,1),mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  uniforms:{t:{value:0},tone:{value:new T.Color(...color)}},
  vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform float t;uniform vec3 tone;void main(){
   float taper=pow(max(0.,sin(p.x*3.14159)),.62);
   float curve=.16*sin(p.x*3.14159)*t;
   float edge=abs((p.y-.5)*2.-curve);
   float spine=exp(-36.*edge/max(.10,taper));
   float foil=pow(max(0.,taper-edge*1.4),2.45)*(.48+.52*sin(p.x*117.+edge*57.-25.*t));
   float travel=exp(-72.*pow(p.x-min(1.,t*4.6),2.));
   float fade=pow(max(0.,1.-t),2.1);
   float ratio=1.-smoothstep(.27,.68,edge);
   gl_FragColor=vec4(tone+vec3(2.1,2.4,2.7)*spine,fade*taper*ratio*(spine*.96+foil*.24+travel*taper*.31));
  }`,
 });
 const at=lane.origin.clone().addScaledVector(lane.dir,lane.length/2).setY(.71);
 const planes=(g.low?[0]:[-.31,.81]).map(roll=>{
  const m=new T.Mesh(geo,mat);
  m.position.copy(at);m.scale.set(lane.length,lane.width*.72,1);
  m.rotation.y=Math.atan2(-lane.dir.z,lane.dir.x);m.rotateX(roll);
  m.renderOrder=8;g.gfx.scene.add(m);return m;
 });
 let t=0;
 g.fx.add(dt=>{if(g.cinematic)return true;t+=dt;mat.uniforms.t.value=t/.32;return t<.32;},()=>{
  for(const m of planes)m.removeFromParent();geo.dispose();mat.dispose();
 });
}

/** Each verdict leaves a short row of steel points above the same projected cut. */
export function oathSuspendedBlades(g,lane,seconds){
 const geo=new T.OctahedronGeometry(1),mat=new T.MeshStandardMaterial({
  color:0xb9b7d1,emissive:0x6949bd,emissiveIntensity:.52,metalness:.51,roughness:.27,
  transparent:true,depthWrite:false,opacity:0,
 });
 const count=g.low?2:4;
 const points=Array.from({length:count},(_,i)=>lane.origin.clone().addScaledVector(lane.dir,lane.length*(i+.8)/(count+.5)));
 const blades=new T.InstancedMesh(geo,mat,points.length),dummy=new T.Object3D();
 blades.frustumCulled=false;blades.renderOrder=7;blades.instanceMatrix.setUsage(T.DynamicDrawUsage);
 g.gfx.scene.add(blades);
 let t=0,stopped=false;
 const stop=()=>{if(stopped)return;stopped=true;blades.removeFromParent();blades.dispose();geo.dispose();mat.dispose();};
 g.fx.add(dt=>{
  if(stopped)return false;
  if(g.cinematic)return true;
  t+=dt;
  const rise=Math.min(1,t/.15),drop=T.MathUtils.clamp((t-seconds+.11)/.11,0,1);
  mat.opacity=.83*rise*Math.max(0,1-(t-seconds)/.27);
  points.forEach((p,i)=>{
   const height=T.MathUtils.lerp(1.9+rise*1.25+Math.sin(t*9+i*.62)*.22,.35,drop**3);
   dummy.position.copy(p).setY(height);
   dummy.rotation.set(.16*(1-drop),t*.95+i*.84,-.19*(1-drop));
   dummy.scale.set(.21+rise*.18,1.05+rise*.57,.11);
   dummy.updateMatrix();blades.setMatrixAt(i,dummy.matrix);
  });
  blades.instanceMatrix.needsUpdate=true;
  return t<seconds+.27;
 },stop);
 return {stop};
}

// Two translucent slabs share the same opening as the moving attack.
export function oathCurtain(g,left,right,gap,z) {
 const panel=new T.PlaneGeometry(1,1);
 const ink=new T.ShaderMaterial({
  uniforms:{glow:{value:.7},travel:{value:0}},
  transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform float glow,travel;void main(){
   float arch=pow(.5+.5*cos(8.*p.y+p.x*75.-travel*.8),12.);
   float edge=1.-smoothstep(.0,.10,min(p.y,1.-p.y));
   float fringe=pow(.5+.5*sin(p.x*43.-p.y*21.+travel*1.2),7.)*smoothstep(.42,.97,p.y);
   float base=(1.-p.y)*.16+arch*.32+edge*.46+fringe*.24;
   gl_FragColor=vec4(.43+.56*edge,.63+.65*edge,1.+.85*fringe,base*glow);
  }`,
 });
 const parts=[[left,gap[0]],[gap[1],right]].map(([a,b])=>{
  const mesh=new T.Mesh(panel,ink);
  mesh.scale.set(b-a,2.7,1);mesh.position.set((a+b)/2,1.37,z);mesh.renderOrder=6;g.gfx.scene.add(mesh);
  return mesh;
 });
 const safeEdge=new T.MeshBasicMaterial({color:0x8dffdc,transparent:true,opacity:.64,depthWrite:false,side:T.DoubleSide});
 for(const x of gap){
  const edge=new T.Mesh(panel,safeEdge);
  edge.scale.set(.2,2.7,1);edge.position.set(x,1.37,z);edge.renderOrder=7;g.gfx.scene.add(edge);parts.push(edge);
 }
 let stopped=false;
 return {
  move(at,active){for(const p of parts)p.position.z=at;ink.uniforms.glow.value=active?1:.58;ink.uniforms.travel.value=at;},
  stop(){if(stopped)return;stopped=true;for(const p of parts)p.removeFromParent();panel.dispose();ink.dispose();safeEdge.dispose();},
 };
}

export function oathPhantom(g,e,origin,dir,seconds,{profile='oathroland',clip='oathThrust',tint=0x7271bf,color=0x41426c,opacity=.37}={}){
 const image=new Actor(g,profile,{scale:e.scale});
 image.pos.copy(origin);
 image.facing=image.root.rotation.y=Math.atan2(dir.x,dir.z);
 image.playTimed(clip,seconds-.18,{fade:.035});
 for(const mat of image.mats){
  mat.color.set(color);mat.emissive.set(tint);mat.emissiveIntensity=.64;
  mat.transparent=true;mat.depthWrite=false;
 }
 image.root.traverse(m=>{if(m.isMesh){m.castShadow=false;m.receiveShadow=false;m.renderOrder=11;}});
 g.gfx.scene.add(image.root);
 let t=0,stopped=false;
 const stop=()=>{if(stopped)return;stopped=true;image.dispose();};
 g.fx.add(dt=>{
  if(stopped||!e.alive)return false;
  if(g.cinematic)return true;
  t+=dt;image.mixer.update(dt);
  const fade=Math.min(1,t/.25,(seconds-t)/.18);
  for(const mat of image.mats)mat.opacity=Math.max(0,fade)*(opacity+Math.sin(t*34)*.06);
  return t<seconds;
 },stop);
 return {stop};
}
