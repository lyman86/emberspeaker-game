import * as T from 'three';
import { Actor } from './actor.js';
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

export function oathPhantom(g,e,origin,dir,seconds,{profile='oathroland',clip='oathReturn',tint=0x7271bf,color=0x41426c,opacity=.37}={}){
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
