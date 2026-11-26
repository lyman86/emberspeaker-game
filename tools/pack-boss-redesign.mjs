import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {weld,dedup,resample,prune,textureCompress} from '@gltf-transform/functions';import sharp from 'sharp';import fs from 'node:fs';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const abbess=process.argv.includes('--abbess-performance');
const source=abbess?'raw/frozen-sanctum/abbess-performance.glb':'raw/character-redesign/queen-rigged.glb';
const out=abbess?'winter_abbess_mist':'salt_sovereign';
const d=await io.read(source);
if(!abbess){for(const mat of d.getRoot().listMaterials()){mat.setDoubleSided(true);if(mat.getAlphaMode()==='BLEND')mat.setAlphaMode('MASK').setAlphaCutoff(.35);}const done=new Set();for(const mat of d.getRoot().listMaterials()){if(mat.getName()==='book')mat.setBaseColorFactor([1,.78,.45,1]).setRoughnessFactor(.35);const tex=mat.getBaseColorTexture();if(tex&&!done.has(tex)){done.add(tex);const image=await sharp(tex.getImage()).modulate({saturation:.22,brightness:.94}).tint('#c4c8b3').png().toBuffer();tex.setImage(image).setMimeType('image/png');}}}
if(abbess)for(const mat of d.getRoot().listMaterials())if(mat.getName().startsWith('Charcoal'))mat.setBaseColorFactor([.42,.50,.56,1]);
for(const mat of d.getRoot().listMaterials())if(mat.getName()==='Oath frost opal')mat.setEmissiveFactor([.025,.10,.12]);
await d.transform(weld(),dedup(),resample({tolerance:1e-4}),textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024],quality:88}),prune({keepLeaves:true}));
// Exported Blender scene is Y-up in glTF. Fit its real mesh to 2.05 m and place its feet at the actor origin.
const [{GLTFLoader},T]=await Promise.all([import('three/addons/loaders/GLTFLoader.js'),import('three')]);const data=await io.writeBinary(d),loader=new GLTFLoader().register(p=>{const get=p.getDependency.bind(p);p.getDependency=(t,i)=>t==='texture'?Promise.resolve(new T.Texture()):get(t,i);return{name:'TOOL_TEXTURE'};});const g=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');const idle=g.animations.find(a=>a.name==='Idle');const mixer=new T.AnimationMixer(g.scene);if(idle){mixer.clipAction(idle).play();mixer.setTime(.01);}g.scene.updateMatrixWorld(true);g.scene.traverse(o=>o.skeleton?.update());const box=new T.Box3().setFromObject(g.scene,true),size=box.getSize(new T.Vector3());
const body=g.scene.getObjectByName('OldLady');
const c=abbess&&body?new T.Box3().setFromObject(body,true).getCenter(new T.Vector3()):box.getCenter(new T.Vector3());
const k=2.05/size.y;
for(const scene of d.getRoot().listScenes()){const children=scene.listChildren(),root=d.createNode('ModelOrigin').setScale([k,k,k]).setTranslation([-c.x*k,-box.min.y*k,-c.z*k]);children.forEach(n=>root.addChild(n));scene.addChild(root);}
await io.write('public/assets/mx/'+out+'.glb',d);console.log(out,{bytes:fs.statSync('public/assets/mx/'+out+'.glb').size,size:size.toArray(),scale:k,animations:d.getRoot().listAnimations().map(a=>a.getName())});
