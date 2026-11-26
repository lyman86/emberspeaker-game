import * as T from 'three';
import { CELL } from './level.js';

export function forgeShards(g, at, scale, hot) {
 const asset='forge_splinter';
 if(!g.assets?.gltf.has(asset))return;
 const size=g.low?7:16, parts=g.assets.parts(asset);
 const meshes=parts.filter(p=>hot||!p.material.emissive?.getHex()).map(p=>{
  const mesh=new T.InstancedMesh(p.geometry,p.material,size);
  mesh.name='Spalling forge clinker';mesh.frustumCulled=false;
  g.gfx.scene.add(mesh);return {mesh,matrix:p.matrix};
 });
 const clinkers=Array.from({length:size},(_,i)=>{
  const a=i/size*Math.PI*2+Math.random()*.55;
  const speed=2.1+Math.random()*5.7;
  return {x:Math.cos(a)*speed,z:Math.sin(a)*speed,y:2.2+Math.random()*5.4,
   size:(.23+Math.random()*.49)*scale,life:.48+Math.random()*.52,spin:2+Math.random()*7};
 });
 const part=new T.Object3D(), transform=new T.Matrix4();
 let t=0;
 g.fx.add(dt=>{
  if(g.cinematic)return true;
  t+=dt;
  for(let i=0;i<size;i++){
   const d=clinkers[i],x=at.x+d.x*t,z=at.z+d.z*t;
   const y=.12+d.y*t-7.6*t*t;
   part.position.set(x,Math.max(.08,y),z);
   part.rotation.set(d.spin*t,d.spin*.85*t+i,d.spin*t*.34);
   part.scale.setScalar(y>0&&g.level.isFloor?.(Math.floor(x/CELL),Math.floor(z/CELL))!==false?d.size*(1-T.MathUtils.smoothstep(t,d.life-.16,d.life)):0);
   part.updateMatrix();
   for(const {mesh,matrix} of meshes)mesh.setMatrixAt(i,transform.copy(part.matrix).multiply(matrix));
  }
  for(const {mesh} of meshes)mesh.instanceMatrix.needsUpdate=true;
  return t<1;
 },()=>meshes.forEach(({mesh})=>{mesh.removeFromParent();mesh.dispose();}));
}

/** The trail follows both ends of the actual hammer head. */
export function traceForgeHammer(e,c) {
 const face=e.bone?.('HammerFace'),peen=e.bone?.('HammerPeen');
 if(!face||!peen)return;
 const length=e.game.low?8:14;
 const positions=new Float32Array(length*6),stamps=new Float32Array(length*2),corners=new Float32Array(length*2),indices=[];
 for(let i=0;i<length;i++){
  corners[i*2+1]=1;
  if(i<length-1)indices.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);
 }
 const geo=new T.BufferGeometry();
 geo.setIndex(indices);geo.setDrawRange(0,0);
 geo.setAttribute('position',new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
 geo.setAttribute('stamp',new T.BufferAttribute(stamps,1).setUsage(T.DynamicDrawUsage));
 geo.setAttribute('sidePosition',new T.BufferAttribute(corners,1));
 const material=new T.ShaderMaterial({
  side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  uniforms:{now:{value:0}},
  vertexShader:`attribute float stamp,sidePosition;varying float birth,edge;
   void main(){birth=stamp;edge=sidePosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float now;varying float birth,edge;
   void main(){
    float age=clamp((now-birth)*4.9,0.,1.);
    float striae=.66+.34*sin(edge*59.+birth*12.);
    float band=smoothstep(.0,.13,edge)*(1.-smoothstep(.34,1.,edge));
    vec3 ember=mix(vec3(3.5,1.45,.52),vec3(.58,.076,.023),age);
    gl_FragColor=vec4(ember,band*striae*pow(1.-age,2.)*.67);
   }`,
 });
 const mesh=new T.Mesh(geo,material), tip=new T.Vector3(),heel=new T.Vector3();
 mesh.name='Forge King hammer arc';mesh.frustumCulled=false;
 const g=e.game;
 g.gfx.scene.add(mesh);
 let count=0,window=-1,last=-Infinity;
 g.fx.add(()=>{
  if(!e.alive||e.forge?.cast!==c)return false;
  const t=c.t-c.windup;
  const cue=c.kind==='hammer'&&t>.23?.34:0;
  if(t>=cue-.24&&t<cue+.092&&t-last>.011){
   if(cue!==window||(c.rushed&&last<0&&t>=0)){count=0;window=cue;geo.setDrawRange(0,0);}
   last=t;
   face.getWorldPosition(tip);peen.getWorldPosition(heel);
   positions.copyWithin(6,0,(length-1)*6);stamps.copyWithin(2,0,(length-1)*2);
   tip.toArray(positions,0);heel.toArray(positions,3);
   stamps[0]=stamps[1]=t;
   count=Math.min(length,count+1);geo.setDrawRange(0,(count-1)*6);
   geo.attributes.position.needsUpdate=geo.attributes.stamp.needsUpdate=true;
  }
  material.uniforms.now.value=t;
  return t<(c.kind==='hammer'?.72:.39);
 },()=>{mesh.removeFromParent();geo.dispose();material.dispose();});
}
