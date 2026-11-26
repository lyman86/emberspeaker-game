import * as THREE from 'three';

const clamp = x => Math.max(0, Math.min(1, x));
const TAU = Math.PI * 2;

const vertexShader = `
attribute float density;
attribute float seed;
varying vec2 p;
varying float shade, id, height;
void main() {
  p = uv * 2. - 1.;
  shade = density;
  id = seed;
  vec4 origin = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
  vec4 center = viewMatrix * origin;
  vec2 size = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
  vec2 offset = position.xy * size;
  height = origin.y + offset.y * .62;
  gl_Position = projectionMatrix * (center + vec4(offset, 0., 0.));
}`;
const fragmentShader = `
uniform float time, age;
varying vec2 p;
varying float shade, id, height;
float hash(vec2 x) {
  vec3 q = fract(vec3(x.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 x) {
  vec2 a = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(a), hash(a + vec2(1.,0.)), f.x),
             mix(hash(a + vec2(0.,1.)), hash(a + 1.), f.x), f.y);
}
void main() {
  vec2 q = p * 2.35 + id * 17. - vec2(.25, .61) * time;
  float billow = noise(q);
  float veil = .65 * billow + .25 * noise(q * 2.1 + billow) + .1 * noise(q * 4.6);
  float shape = 1. - dot(p,p) + (veil - .7) * 1.04;
  float body = smoothstep(.035, .62, shape) * (.63 + .42 * veil);
  float edge = smoothstep(.02,.27,shape) * (1. - smoothstep(.24,.55,shape));
  vec3 ink = mix(vec3(.003,.0035,.006), vec3(.024,.021,.032), veil * veil);
  vec3 silver = vec3(.19,.18,.25) * (.45 + veil * .55);
  float alpha = (body + edge * .21) * shade * age * smoothstep(-.2,.25,height);
  if (alpha < .006) discard;
  gl_FragColor = vec4(mix(ink, silver, edge * veil * .53), alpha);
  #include <colorspace_fragment>
}`;

function smoke(count, name) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  const densities = new Float32Array(count);
  geometry.setAttribute('density', new THREE.InstancedBufferAttribute(densities, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(
    Float32Array.from({length:count}, (_, i) => (i * .618034) % 1), 1));
  const material = new THREE.ShaderMaterial({
    uniforms:{time:{value:0},age:{value:1}},
    vertexShader,fragmentShader,transparent:true,depthWrite:false,toneMapped:false,
  });
  const mesh = new THREE.InstancedMesh(geometry,material,count);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matrix = new THREE.Matrix4();
  return {
    mesh,
    frame(time,opacity,position) {
      material.uniforms.time.value = time;
      material.uniforms.age.value = opacity;
      for(let i=0;i<count;i++) {
        const [x,y,z,width,height,density] = position(i,i/count);
        matrix.makeScale(width,height,1);
        matrix.setPosition(x,y,z);
        mesh.setMatrixAt(i,matrix);
        densities[i] = density;
      }
      mesh.instanceMatrix.needsUpdate = geometry.attributes.density.needsUpdate = true;
    },
  };
}

/** Two streams rise behind the shoulders and coil around the sides of the cloak. */
export function mountAbbessMist(enemy) {
  const cloud = smoke(enemy.game.low ? 16 : 24, 'Abbess back mist');
  cloud.mesh.visible=false;
  enemy.root.add(cloud.mesh);
  let time=0, strength=0;
  const update=dt=>{
    time+=dt;
    const c=enemy.winter?.cast, phase=enemy.winter?.phase??1;
    const drawing=c?.kind==='mist'&&c.t<c.windup;
    const want=enemy.alive === false ? 0 : enemy.asleep ? .56 : drawing ? 1.18 : .78+(phase-1)*.18;
    strength=THREE.MathUtils.damp(strength,want,4.8,dt);
    cloud.mesh.visible=strength>.018;
    if(!cloud.mesh.visible)return;
    cloud.frame(time,strength,(i,f)=>{
      const side=i%2===0?1:-1;
      const age=(f + time*(drawing?.32:.19))%1;
      const coil=time*1.55+age*TAU+side*.9;
      const spread=.47+1.60*age+(.27+.25*age)*Math.cos(coil);
      const radius=1.42 + 1.85*age;
      return [side*spread,.72+age*4.4+.31*Math.cos(coil),
        -.66-age*1.35+(.42+.22*age)*Math.sin(coil),radius,radius*1.17,
        .90*Math.sin(Math.PI*age)**.65];
    });
  };
  return {
    update,
    dispose(){
      cloud.mesh.removeFromParent();
      cloud.mesh.dispose();
      cloud.mesh.geometry.dispose();
      cloud.mesh.material.dispose();
    },
  };
}

export function abbessMistWave(game,cast,root) {
  root.name='Abbess mist wave';
  root.rotation.y=Math.atan2(cast.dir.x,cast.dir.z);
  const cloud=smoke(game.low?20:32,'Abbess advancing mist');
  root.add(cloud.mesh);
  return ()=>{
    const elapsed=cast.t-cast.windup;
    const charge=clamp(cast.t/cast.windup);
    const fade=clamp(1-(elapsed-cast.active)/.54);
    const front=cast.mistFront??0;
    cloud.frame(cast.t,elapsed<0?charge*.84:fade,(i,f)=>{
      const a=f*TAU+cast.t*(elapsed<0?3.8:7.4);
      const spread=((i*7)%19)/18*2-1;
      if(elapsed<0){
        const coil=.48+charge*.70;
        return [Math.sin(a)*coil*(1+f),1.38+f*1.7+Math.cos(a)*.35,
          -.6+f*2.7+Math.cos(a)*coil,1.05+charge*.95,1.15+f,.82*Math.sin(f*Math.PI)];
      }
      const trail=f<.78 ? f/.78*cast.mistDepth : cast.mistDepth+(f-.78)*10;
      const along=front-trail;
      const across=spread*(cast.width*.42)*(1-.17*f)+.24*Math.cos(a);
      const height=.52+(1-f)*1.02+.46*Math.sin(a)**2;
      const opacity=along<0 ? 0 : .82*(1-f*.72);
      return [across,height,along,1.74+.82*f,1.85+.76*f,opacity];
    });
  };
}
