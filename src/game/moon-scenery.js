import * as T from 'three';

export function moonProp(lv,p,x,z){
 if(lv.spec.episode!==8)return;
 const s=p.s??1;
 if(p.prop==='moon_arch'||p.prop==='moon_gate'){
  const r=(p.prop==='moon_gate'?3.13:2.29)*s,a=p.rot??0;
  for(const side of [-1,1])lv.addBox(x+side*r*Math.cos(a),z-side*r*Math.sin(a),.58*s,.70*s,a,p.prop);
 }
 if(p.prop==='moon_alder')lv.addCircle(x,z,.80*s);
 if(p.prop==='moon_tribunal')lv.addBox(x,z-1,.99,1.04,p.rot??0,p.prop);
 if(p.prop==='moon_column')lv.addBox(x,z,.59*s,.59*s,p.rot??0,p.prop);
 if(p.prop.startsWith('moon_lamp')){
  const warm=p.prop==='moon_lamp_warm',color=new T.Color(warm?0xffa45e:0x7cc9f6);
  lv.torches.push({x,y:2.32*s,z,color,power:warm?51:42,seed:(p.x*.17+p.z*.23)%5});
 }
}

export function moonScenery(lv){
 if(lv.spec.episode!==8)return;
 const g=lv.game,woods=lv.id==='moonwood';
 let elapsed=0;
 lv.anim.push(dt=>{
  elapsed+=dt;
  if(elapsed<(g.low?.48:.26))return true;
  elapsed=0;
  const p=g.player.pos.clone();
  if(woods||!g.low){
   g.smoke.emit({pos:p,count:g.low?1:2,radius:15,flat:true,speed:[.12,.48],up:.05,life:[3,5],size:[3.1,6.9],
    c0:woods?[.24,.40,.47]:[.28,.29,.40],c1:[.10,.13,.20],alpha:woods?.15:.10,tex:'smoke',grow1:1.75});
  }
  p.y=woods?2.6:1.1;
  g.particles.emit({pos:p,count:g.low?1:2,radius:13,speed:[.08,.24],up:.19,life:[1.9,3.6],size:[.025,.055],
   c0:[.65,1.34,1.5],c1:[.13,.25,.37],tex:'glint'});
  return true;
 });
}
