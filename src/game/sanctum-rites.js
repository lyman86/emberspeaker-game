import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const AXIS = new THREE.Vector3(0, 0, 1);
const clamp = x => THREE.MathUtils.clamp(x, 0, 1);
const names = {
  cleave: 'Cleave', lances: 'Lance', requiem: 'Requiem',
  procession: 'Procession', whiteout: 'Whiteout',
};

/** The library owns these meshes and materials. Each cast owns only its transforms and trail. */
export function mountSanctumRite(game, enemy, cast, root) {
  if (enemy.type !== 'winterabbess') return null;
  const source = game.assets?.gltf?.get('sanctum_rites')?.scene.getObjectByName(names[cast.kind]);
  if (!source) return null;
  const group = new THREE.Group();
  root.add(group);
  const offset = new THREE.Vector3();
  const shards = [];
  const copy = () => {
    const object = source.clone(true);
    object.traverse(child => { child.castShadow = false; child.receiveShadow = false; });
    group.add(object);
    shards.push(object);
    return object;
  };
  const lanes = cast.kind === 'lances' || cast.kind === 'procession';
  if (lanes) {
    for (const lane of cast.lanes) copy().quaternion.setFromUnitVectors(UP, lane.dir);
  } else if (cast.kind === 'requiem') {
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      copy().position.set(Math.sin(a) * cast.radius, 0, Math.cos(a) * cast.radius);
    }
  } else copy();

  let trail, bladeTrace;
  let sweepMaterial;
  if (cast.kind === 'cleave') {
    bladeTrace = scytheTrace(enemy, root);
    sweepMaterial = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, sweep: { value: cast.angle } },
      vertexShader: `varying vec3 local;
        void main(){local=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float time, sweep; varying vec3 local;
        void main(){
          float angle=atan(local.x,local.z);
          float travel=clamp(time/.18,0.,1.);
          float progress=angle/sweep+.5;
          float arc=1.-smoothstep(travel-.10,travel+.25,progress);
          float endFade=smoothstep(0.,.08,progress)*(1.-smoothstep(.90,1.,progress));
          float edge=exp(-abs(length(local.xz)-1.01)*18.);
          float strata=.84+.16*sin(angle*33.+local.y*43.-time*28.);
          float alpha=arc*endFade*(.17+.62*edge)*strata*(1.-smoothstep(.18,.42,time));
          gl_FragColor=vec4(mix(vec3(.06,.40,.73),vec3(.69,1.18,1.45),edge),alpha);
        }`,
    });
    shards[0].traverse(child => { if (child.isMesh) child.material = sweepMaterial; });
  }
  if (lanes) {
    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { strength: { value: 0 }, tint: { value: new THREE.Color(cast.kind === 'procession' ? 0x75b4ff : 0xb3f1ff) } },
      vertexShader: `varying vec2 p;
        void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float strength;uniform vec3 tint;
        void main(){float x=abs(p.x-.5)*2.;
        float core=exp(-x*x*32.)*.52+pow(1.-x,3.)*.23;
        gl_FragColor=vec4(tint*1.35,core*strength*smoothstep(0.,.2,p.y));}`,
    });
    trail = new THREE.InstancedMesh(geometry, material, cast.lanes.length);
    trail.frustumCulled = false;
    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    cast.lanes.forEach((lane, i) => {
      offset.copy(lane.origin).sub(cast.origin).setY(.18);
      quat.setFromUnitVectors(AXIS, lane.dir);
      matrix.compose(offset, quat, scale.set(cast.width * .88, 1, lane.length));
      trail.setMatrixAt(i, matrix);
    });
    root.add(trail);
  }

  let fired = false;
  return {
    detach() { group.removeFromParent(); sweepMaterial?.dispose(); bladeTrace?.dispose(); },
    update() {
      const elapsed = cast.t - cast.windup;
      const charge = clamp(cast.t / cast.windup);
      if (elapsed >= 0 && !fired) {
        fired = true;
        const socket = enemy.bone?.(cast.kind === 'cleave' ? 'ScytheTip' : cast.kind === 'requiem' ? 'head' : 'handL');
        const light = { cleave:0x87dfff, lances:0xbbf4ff, requiem:0xe9d9ff, procession:0x99b5ff, whiteout:0xd5eeff };
        game.gfx.flash?.(socket?.getWorldPosition(offset) ?? cast.origin, light[cast.kind], 90, .32, 16);
      }
      if (lanes) {
        const travel = clamp(elapsed / .34);
        for (let i = 0; i < shards.length; i++) {
          const lane = cast.lanes[i], shard = shards[i];
          shard.position.copy(lane.origin).sub(cast.origin)
            .addScaledVector(lane.dir, lane.length * travel).setY(1.4 + .6 * charge);
          shard.scale.setScalar(elapsed < 0 ? .25 + charge * .72 : Math.max(.05, 1 - 2 * Math.max(0, elapsed - .34)));
          shard.visible = elapsed < .62;
        }
        trail.material.uniforms.strength.value = elapsed < 0 ? 0 : clamp((.67 - elapsed) * 3) * clamp(elapsed * 24);
      } else if (cast.kind === 'cleave') {
        if (elapsed > -.15 && elapsed < .36) bladeTrace?.update(elapsed);
        else bladeTrace?.hide();
        sweepMaterial.uniforms.time.value = Math.max(0, elapsed);
        const wave = shards[0], radius = cast.radius * THREE.MathUtils.lerp(.37, 1, clamp(elapsed / .19));
        wave.visible = elapsed >= 0 && elapsed < .42;
        wave.rotation.y = Math.atan2(cast.dir.x, cast.dir.z);
        wave.scale.set(radius, Math.max(.05, 3.4 * (1-clamp(elapsed / .42))), radius);
      } else if (cast.kind === 'requiem') {
        shards.forEach((shard, i) => {
          const pulse = elapsed < 0 ? charge : .86 + .14 * Math.sin(elapsed * 7 - i * .4);
          const size = (.18 + charge * .82) * (1 - clamp((elapsed - cast.active + .36) / .36));
          shard.position.y = -.80 + pulse * .84;
          shard.rotation.y = i * .8 + cast.t * .57;
          shard.scale.setScalar(Math.max(.001, size));
        });
      } else {
        const storm = shards[0];
        storm.position.y = 2.15 + charge * 1.9 + Math.sin(cast.t * 2.2) * .2;
        storm.rotation.y = cast.t * .82 + Math.max(0, elapsed) * .50;
        storm.scale.setScalar(Math.max(.001, (.25 + charge * 1.1) * (1 - clamp((elapsed - cast.active + .75) / .75))));
      }
    },
  };
}


// A short ribbon samples the skinned weapon instead of tracing a fixed arc around the actor.
function scytheTrace(enemy, root) {
  const tip = enemy.bone?.('ScytheTip'), heel = enemy.bone?.('ScytheHeel');
  if (!tip || !heel) return null;
  const length = 12;
  const points = new Float32Array(length * 6), times = new Float32Array(length * 2);
  const geo = new THREE.BufferGeometry(), indices = [];
  for (let i = 0; i < length - 1; i++) indices.push(i*2, i*2+1, i*2+2, i*2+1, i*2+3, i*2+2);
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('stamp', new THREE.BufferAttribute(times, 1).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { now: { value: 0 } },
    vertexShader: `attribute float stamp; varying float born;
      void main(){ born=stamp; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float now; varying float born;
      void main(){float a=clamp(1.-(now-born)*5.7,0.,1.);gl_FragColor=vec4(.32,.78,1.,.65*a*a);}`,
  });
  const mesh = new THREE.Mesh(geo, material), point = new THREE.Vector3();
  mesh.frustumCulled = false;
  mesh.visible = false;
  root.add(mesh);
  let count = 0, last = -Infinity;
  return {
    update(time) {
      material.uniforms.now.value = time;
      if (time - last >= .016 && time < .17) {
        last = time;
        points.copyWithin(6, 0, (length - 1) * 6);
        times.copyWithin(2, 0, (length - 1) * 2);
        for (const [i,bone] of [heel,tip].entries()) root.worldToLocal(bone.getWorldPosition(point)).toArray(points,i*3);
        times[0] = times[1] = time;
        count = Math.min(count + 1, length);
        geo.setDrawRange(0, (count - 1) * 6);
        geo.attributes.position.needsUpdate = geo.attributes.stamp.needsUpdate = true;
      }
      mesh.visible = count > 1;
    },
    hide() { mesh.visible = false; },
    dispose() { mesh.removeFromParent(); geo.dispose(); material.dispose(); },
  };
}
