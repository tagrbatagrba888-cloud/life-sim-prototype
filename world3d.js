// محاكي الحياة الواقعية - 3D city module (Three.js, free/CC0 procedural assets)
let THREE=null, renderer=null, scene=null, camera=null, raf=0, active=false, built=false;
let buildings=[], palms=[], lamps=[], keys={}, joy={x:0,y:0,on:false,id:null}, look={yaw:0,pitch:0,dragId:null,lx:0,ly:0};
let camPos={x:0,y:2.7,z:2}, lastDragT=0, stepT=0, wasDrv=false;
let player={x:0,z:8}, quality='med', container=null, lastT=0;
let sunRef=null, hemiRef=null, dayTime=0.4;

const Q={
 low :{pr:0.7, shadow:false, blocks:5,  aa:false, lamps:false, fog:70,  npc:3,  cars:2},
 med :{pr:1.2, shadow:true,  blocks:7,  aa:true,  lamps:false, fog:95,  npc:7,  cars:4},
 high:{pr:Math.min(devicePixelRatio||1,2), shadow:true, blocks:9, aa:true, lamps:true, fog:120, npc:12, cars:6},
};

async function loadThree(){
 if(THREE)return;
 const name=window.THREE_SRC||'https://unpkg.com/three@0.160.0/build/three.module.js';
 THREE=await import(name);
}

function facadeTexture(w,h,base,lit){
 const c=document.createElement('canvas');c.width=64;c.height=128;
 const g=c.getContext('2d');
 g.fillStyle=base;g.fillRect(0,0,64,128);
 g.fillStyle='rgba(0,0,0,.12)';for(let y=6;y<128;y+=14)g.fillRect(0,y,64,2); // slab lines
 g.fillStyle='rgba(60,50,40,.9)';g.fillRect(0,110,64,18); // ground-floor shops
 g.fillStyle='#ffe9b0';g.fillRect(5,114,15,10);g.fillRect(42,114,15,10);
 g.fillStyle='rgba(255,255,255,.25)';g.fillRect(0,0,64,3); // roof lip
 for(let y=8;y<106;y+=14)for(let x=6;x<56;x+=12){
  g.fillStyle=Math.random()<lit?'#ffd98a':'#22303d';
  g.fillRect(x,y,7,9);
  g.strokeStyle='rgba(0,0,0,.35)';g.strokeRect(x-.5,y-.5,8,10);
 }
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

function buildCity(){
 const q=Q[quality];
 const city=new THREE.Group();
 const B=q.blocks, pitch=26, half=B*pitch/2;
 const bases=['#c8b299','#b7a189','#d6c2a5','#a99e8f','#bfae9c','#cbb79b'];
 for(let i=0;i<B;i++)for(let j=0;j<B;j++){
  if((i+j)%3===2){ // block with palms instead of a building
   const p=makePalm();p.position.set(-half+i*pitch+8,0,-half+j*pitch+8);city.add(p);palms.push(p);continue;
  }
  const w=10+Math.random()*8, d=10+Math.random()*8, h=12+Math.random()*(quality==='high'?46:30);
  const tex=facadeTexture(w,h,bases[(i*7+j)%bases.length],.42);
  const mat=new THREE.MeshStandardMaterial({map:tex,roughness:.92,metalness:.02});
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
  m.position.set(-half+i*pitch,h/2,-half+j*pitch);
  m.castShadow=q.shadow;m.receiveShadow=q.shadow;
  city.add(m);buildings.push(m);
  if(quality!=='low'){ // Cairo rooftops: water tank + stairwell penthouse
   const tank=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1.6,8),new THREE.MeshStandardMaterial({color:0xe8e4dc,roughness:.85}));
   tank.position.set(m.position.x-w/4,h+0.8,m.position.z-d/4);city.add(tank);
   const stair=new THREE.Mesh(new THREE.BoxGeometry(3,2.2,3),new THREE.MeshStandardMaterial({color:0x9c8b74,roughness:.95}));
   stair.position.set(m.position.x+w/4,h+1.1,m.position.z+d/4);stair.castShadow=q.shadow;city.add(stair);
  }
  if(q.lamps&&(i+j)%2===0){const l=makeLamp();l.position.set(-half+i*pitch+13,0,-half+j*pitch+13);city.add(l);lamps.push(l)}
 }
 // ground
 const gTex=(()=>{const c=document.createElement('canvas');c.width=256;c.height=256;const g=c.getContext('2d');
  g.fillStyle='#9a9080';g.fillRect(0,0,256,256); // dusty ground
  g.fillStyle='#b5a98f';g.fillRect(0,84,256,16);g.fillRect(0,156,256,16); // sidewalks
  g.fillStyle='#3d4248';g.fillRect(0,100,256,56); // road
  g.fillStyle='#7d7466';g.fillRect(0,98,256,2);g.fillRect(0,156,256,2); // curbs
  g.fillStyle='#e8e2cf';for(let x=8;x<256;x+=32)g.fillRect(x,126,16,4); // lane marks
  for(let i=0;i<420;i++){g.fillStyle='rgba(0,0,0,'+(Math.random()*.09)+')';g.fillRect(Math.random()*256,Math.random()*256,1,1)} // grime
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(B,B);t.colorSpace=THREE.SRGBColorSpace;return t})();
 const ground=new THREE.Mesh(new THREE.PlaneGeometry(B*pitch+80,B*pitch+80),new THREE.MeshStandardMaterial({map:gTex,roughness:1}));
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=q.shadow;city.add(ground);
 // Nile on the east side
 const water=new THREE.Mesh(new THREE.PlaneGeometry(300,B*pitch+300),new THREE.MeshStandardMaterial({color:0x1d5f7a,roughness:.25,metalness:.35}));
 water.rotation.x=-Math.PI/2;water.position.set(half+180,0.05,0);city.add(water);
 city.userData.bounds=half+40;
 return city;
}

function makePalm(){
 const g=new THREE.Group();
 const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.25,.4,5,6),new THREE.MeshStandardMaterial({color:0x7a5a3a,roughness:1}));
 trunk.position.y=2.5;g.add(trunk);
 for(let i=0;i<5;i++){
  const leaf=new THREE.Mesh(new THREE.ConeGeometry(.7,3.4,5),new THREE.MeshStandardMaterial({color:0x2e7d43,roughness:.9}));
  leaf.position.y=5.2;leaf.rotation.z=1.1;leaf.rotation.y=i/5*Math.PI*2;
  leaf.translateX(1.1);g.add(leaf);
 }
 return g;
}

function makeLamp(){
 const g=new THREE.Group();
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,5.5,6),new THREE.MeshStandardMaterial({color:0x333940}));
 pole.position.y=2.75;g.add(pole);
 const bulb=new THREE.Mesh(new THREE.SphereGeometry(.35,8,8),new THREE.MeshStandardMaterial({color:0xffe6a8,emissive:0xffca66,emissiveIntensity:1.4}));
 bulb.position.y=5.6;g.add(bulb);
 const pl=new THREE.PointLight(0xffd28a,.8,22);pl.position.y=5.6;g.add(pl);
 return g;
}

// ---- points of interest: real places you walk into ----
const poiBeams={};
const POIS=[
 {id:'office',label:'🏢 المكتب',x:-40,z:-24,color:0x3b82f6},
 {id:'bank',label:'🏦 البنك',x:40,z:-14,color:0x16a34a},
 {id:'stock',label:'📈 البورصة',x:-30,z:36,color:0xf59e0b},
 {id:'food',label:'🍲 عربة الكشري',x:14,z:44,color:0xef4444},
 {id:'biz',label:'🏬 المحلات',x:-14,z:46,color:0x0d9488},
 {id:'home',label:'🏠 البيت',x:36,z:38,color:0x8b5cf6},
 {id:'home2',label:'🏡 شقة الراحة',x:-60,z:60,color:0x14b8a6},
 {id:'car',label:'🚗 معرض العربيات',x:60,z:-40,color:0xe11d48},
 {id:'cafe',label:'☕ قهوة النصر',x:-64,z:-6,color:0xb45309},
 {id:'clothes',label:'👕 محل الهدوم',x:64,z:20,color:0xdb2777},
];
function makeLabel(txt){
 const cv=document.createElement('canvas');cv.width=256;cv.height=64;const g=cv.getContext('2d');
 g.fillStyle='rgba(8,12,18,.82)';g.fillRect(0,0,256,64);
 g.fillStyle='#fff';g.font='bold 30px Tahoma,Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,128,34);
 const tx=new THREE.CanvasTexture(cv);if(THREE.SRGBColorSpace)tx.colorSpace=THREE.SRGBColorSpace;
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,transparent:true,depthWrite:false}));
 sp.scale.set(9,2.25,1);return sp;
}
function makeBubble(txt){
 const cv=document.createElement('canvas');cv.width=300;cv.height=88;const g=cv.getContext('2d');
 g.fillStyle='rgba(255,255,255,.95)';g.beginPath();g.roundRect(2,2,296,70,18);g.fill();
 g.beginPath();g.moveTo(130,70);g.lineTo(150,86);g.lineTo(170,70);g.fill();
 g.fillStyle='#1c2733';g.font='bold 24px Tahoma,Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,150,38);
 const tx=new THREE.CanvasTexture(cv);if(THREE.SRGBColorSpace)tx.colorSpace=THREE.SRGBColorSpace;
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tx,transparent:true,depthWrite:false}));
 sp.scale.set(6,1.76,1);return sp;
}
// rain: a shower window opens every ~110s of outdoor play and lasts ~35s
function makeRain(){
 const N=quality==='low'?250:600;
 const pos=new Float32Array(N*3);
 for(let i=0;i<N;i++){pos[i*3]=player.x+(Math.random()*2-1)*25;pos[i*3+1]=Math.random()*22;pos[i*3+2]=player.z+(Math.random()*2-1)*25}
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
 const mat=new THREE.PointsMaterial({color:0x9fb8cc,size:.14,transparent:true,opacity:.75});
 const pts=new THREE.Points(geo,mat);pts.visible=false;
 return pts;
}
function updateRain(dt){
 if(!rainPts||interior){if(rainPts)rainPts.visible=false;return}
 rainRoll+=dt;
 raining=(rainRoll%110)>75;
 rainPts.visible=raining;
 if(!raining)return;
 const a=rainPts.geometry.attributes.position.array;
 for(let i=0;i<a.length;i+=3){
  a[i+1]-=dt*16;
  if(a[i+1]<0){a[i+1]=22;a[i]=player.x+(Math.random()*2-1)*25;a[i+2]=player.z+(Math.random()*2-1)*25}
 }
 rainPts.geometry.attributes.position.needsUpdate=true;
}
function npcChatter(dt){
 if(interior||!scene)return;
 if(bubble){
  if(!bubbleNpc||!bubbleNpc.visible||performance.now()>bubbleUntil){scene.remove(bubble);bubble=null;bubbleNpc=null}
  else bubble.position.set(bubbleNpc.position.x,3.1,bubbleNpc.position.z);
 }
 bubbleT+=dt;
 if(bubbleT>7&&!bubble){
  bubbleT=0;
  const near=npcs.filter(p=>p.visible&&(p.position.x-player.x)**2+(p.position.z-player.z)**2<324);
  if(near.length){
   const n=near[Math.floor(Math.random()*near.length)];
   bubble=makeBubble(NPC_LINES[Math.floor(Math.random()*NPC_LINES.length)]);
   bubble.position.set(n.position.x,3.1,n.position.z);
   scene.add(bubble);bubbleNpc=n;bubbleUntil=performance.now()+4200;
  }
 }
}
function buildPois(){
 for(const p of POIS){
  const g=new THREE.Group();
  const base=new THREE.Mesh(new THREE.BoxGeometry(3.4,2.2,3.4),new THREE.MeshStandardMaterial({color:0xf4efe8,roughness:.8}));
  base.position.y=1.1;base.castShadow=true;g.add(base);
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,7,12),new THREE.MeshStandardMaterial({color:p.color,emissive:p.color,emissiveIntensity:.7,transparent:true,opacity:.5}));
  beam.position.y=5.6;g.add(beam);poiBeams[p.id]=beam;
  const lbl=makeLabel(p.label);lbl.position.y=10.2;g.add(lbl);
  g.position.set(p.x,0,p.z);scene.add(g);
 }
}
let npcs=[], cars=[], remote={}, riding=null, driving=null, dSpeed=0, fareT=0, fareSum=0, ownCar=null, selfBody=null;
let bubble=null, bubbleNpc=null, bubbleUntil=0, bubbleT=0;
let raining=false, rainPts=null, rainRoll=0;
const NPC_LINES=['صباح الفل! 🌸','الزحمة مش طبيعية النهاردة','رايح الشغل 🏃','إيه الأخبار يا باشا؟','الكشري هنا جامد 🍲','يلا بينا 🚶','الجو جميل النهاردة ☀️','مستني الميكروباص 🚌'];
let interior=null, savedStreet=null, interiorGroup=null;

// ---- interiors: one cozy room per place ----
const INTERIORS={
 office:{name:'🏢 المكتب',carpet:0x5b6b7c,wall:0xcfd6dd,props:[['desk',0,-3],['desk',-4.5,-4.5],['desk',4.5,-4.5],['plant',8,-6]]},
 bank:{name:'🏦 البنك',carpet:0x4c5b50,wall:0xd8d2c4,props:[['counter',0,-4],['plant',-8,-6],['plant',8,-6],['sofa',-6,2]]},
 home:{name:'🏠 البيت',carpet:0x7a5c48,wall:0xe3d7c8,props:[['bed',-5,-4],['table',3,-3],['sofa',5,2],['plant',-8,4]]},
 home2:{name:'🏡 شقة الراحة',carpet:0x6b7a8c,wall:0xece6da,props:[['bed',-5,-4],['sofa',5,2],['table',3,-3],['plant',-8,4],['shelf',8,-4]]},
 biz:{name:'🏬 المحلات',carpet:0x6b5e52,wall:0xdccfc0,props:[['shelf',-6,-4],['shelf',0,-4],['shelf',6,-4],['counter',3,1]]},
 stock:{name:'📈 البورصة',carpet:0x3c4654,wall:0xc8ccd4,props:[['screen',0,-6],['desk',-4,-2],['desk',4,-2],['plant',8,-6]]},
 food:{name:'🍲 عربة الكشري',carpet:0x74552f,wall:0xe8dcc8,props:[['counter',0,-3],['table',-5,0],['table',5,0],['plant',8,-6]]},
 cafe:{name:'☕ قهوة النصر',carpet:0x6b4a2f,wall:0xe8d9be,props:[['counter',0,-4],['table',-4,0],['table',4,0],['sofa',6,3],['plant',-8,-6]]},
 clothes:{name:'👕 محل الهدوم',carpet:0x7c5a74,wall:0xe9dfe6,props:[['shelf',-6,-4],['shelf',6,-4],['counter',0,-4],['sofa',5,3],['plant',-8,-6]]},
};
function makeProp(kind,x,z){
 const g=new THREE.Group();
 const box=(w,h,d,c,y)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:c,roughness:.85}));m.position.y=y;return m};
 if(kind==='desk'){g.add(box(2.4,.15,1.2,0x8a6a48,.95));g.add(box(.15,.9,1.1,0x6e5439,.45));g.children[1].position.x=-1;const l2=box(.15,.9,1.1,0x6e5439,.45);l2.position.x=1;g.add(l2);const scr=box(.9,.55,.06,0x1a2630,1.35);g.add(scr)}
 else if(kind==='counter'){g.add(box(6,1.1,1,0x9a7b52,.55));const top=box(6.3,.12,1.2,0xc9b18a,1.16);g.add(top)}
 else if(kind==='bed'){g.add(box(2.2,.5,3.4,0x7c4a3a,.35));const pil=box(1.6,.22,.8,0xf2ede4,.7);pil.position.z=-1.2;g.add(pil)}
 else if(kind==='sofa'){g.add(box(2.6,.55,1.1,0x88444f,.35));const bk=box(2.6,.8,.3,0x88444f,.85);bk.position.z=-.4;g.add(bk)}
 else if(kind==='table'){g.add(box(1.4,.1,1.4,0x8a6a48,.85));g.add(box(.14,.8,.14,0x6e5439,.4))}
 else if(kind==='shelf'){const s=box(2.4,2.4,.6,0x8a6a48,1.2);g.add(s);for(let i=0;i<3;i++){const it=box(.5,.4,.4,[0xc0392b,0x2980b9,0xf39c12][i],1.9-i*.6);it.position.x=-.7+i*.7;it.position.z=.35;g.add(it)}}
 else if(kind==='screen'){const w=box(6,2.2,.15,0x0d1b12,2.2);w.material.emissive=new THREE.Color(0x0f7b6c);w.material.emissiveIntensity=.9;g.add(w)}
 else if(kind==='plant'){g.add(box(.5,.5,.5,0xa0562f,.25));const leaf=new THREE.Mesh(new THREE.SphereGeometry(.55,7,7),new THREE.MeshStandardMaterial({color:0x2e7d43,roughness:1}));leaf.position.y=1;g.add(leaf)}
 g.position.set(x,0,z);return g;
}
function buildInterior(id){
 const cfg=INTERIORS[id];
 const g=new THREE.Group();
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(20,15),new THREE.MeshStandardMaterial({color:cfg.carpet,roughness:1}));
 floor.rotation.x=-Math.PI/2;g.add(floor);
 const wm=new THREE.MeshStandardMaterial({color:cfg.wall,roughness:.95});
 const back=new THREE.Mesh(new THREE.BoxGeometry(20,4.5,.4),wm);back.position.set(0,2.25,-7.5);g.add(back);
 const left=new THREE.Mesh(new THREE.BoxGeometry(.4,4.5,15),wm);left.position.set(-10,2.25,0);g.add(left);
 const right=left.clone();right.position.x=10;g.add(right);
 const ceil=new THREE.Mesh(new THREE.PlaneGeometry(20,15),new THREE.MeshStandardMaterial({color:0xf5efe6}));
 ceil.rotation.x=Math.PI/2;ceil.position.y=4.5;g.add(ceil);
 const amb=new THREE.AmbientLight(0xfff4e0,1.05);g.add(amb);
 const pl=new THREE.PointLight(0xffeccc,55,40);pl.position.set(0,4,0);g.add(pl);
 for(const [k,x,z] of cfg.props)g.add(makeProp(k,x,z));
 const lbl=makeLabel(cfg.name);lbl.position.set(0,3.4,-7);g.add(lbl);
 const door=new THREE.Mesh(new THREE.CylinderGeometry(.5,.5,2.6,10),new THREE.MeshStandardMaterial({color:0x16a34a,emissive:0x16a34a,emissiveIntensity:1.1}));
 door.position.set(0,1.3,6.8);g.add(door);
 const dlbl=makeLabel('🚪 الخروج');dlbl.scale.set(4.5,1.12,1);dlbl.position.set(0,3,6.8);g.add(dlbl);
 return g;
}
function makeAvatar(name){
 const g=makePerson();
 const lbl=makeLabel(name||'لاعب');lbl.position.y=2.9;lbl.scale.set(5,1.25,1);g.add(lbl);
 return g;
}
function makePerson(){
 const g=new THREE.Group();
 const shirt=[0xc0392b,0x2980b9,0x27ae60,0x8e44ad,0xd35400,0x16a085][Math.floor(Math.random()*6)];
 const legs=new THREE.Mesh(new THREE.CylinderGeometry(.3,.34,.55,8),new THREE.MeshStandardMaterial({color:0x2c3e50,roughness:.95}));
 legs.position.y=.42;g.add(legs);
 const body=new THREE.Mesh(new THREE.CylinderGeometry(.32,.38,1.1,8),new THREE.MeshStandardMaterial({color:shirt,roughness:.9}));
 body.position.y=1.05;g.add(body);
 const head=new THREE.Mesh(new THREE.SphereGeometry(.24,8,8),new THREE.MeshStandardMaterial({color:0xd9a066,roughness:.8}));
 head.position.y=1.9;g.add(head);
 return g;
}
function makeCar(micro,fixCol){
 const g=new THREE.Group();
 const col=fixCol||(micro?0xf0f0f0:[0xc0392b,0x2980b9,0xf39c12,0x7f8c8d][Math.floor(Math.random()*4)]);
 const body=new THREE.Mesh(new THREE.BoxGeometry(micro?3.4:2.6,micro?1.5:1.0,micro?1.5:1.3),new THREE.MeshStandardMaterial({color:col,roughness:.6,metalness:.3}));
 body.position.y=micro?1.0:.75;g.add(body);
 const cab=new THREE.Mesh(new THREE.BoxGeometry(micro?3.0:1.4,micro?.8:.7,micro?1.3:1.1),new THREE.MeshStandardMaterial({color:micro?0x2244aa:0x1a2630,roughness:.3,metalness:.5}));
 cab.position.set(micro?0:-.2,micro?1.9:1.35,0);g.add(cab);
 const wg=new THREE.CylinderGeometry(.3,.3,.25,8),wm=new THREE.MeshStandardMaterial({color:0x151515});
 [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(p=>{const w=new THREE.Mesh(wg,wm);w.rotation.x=Math.PI/2;w.position.set(p[0]*(micro?1.2:.9),.3,p[1]*(micro?.7:.55));g.add(w)});
 return g;
}
function spawnOwnCar(){
 if(!scene||ownCar||typeof S==='undefined'||!S.car)return false;
 const c=makeCar(false,0xd4a017);
 const px=(typeof S.carX==='number')?S.carX:60, pz=(typeof S.carZ==='number')?S.carZ:-34;
 c.userData={micro:false,own:true,x:px,z:pz,dir:0,sp:0,h:Math.PI/2};
 c.rotation.y=Math.PI/2;c.position.set(px,0,pz);
 scene.add(c);cars.push(c);ownCar=c;return true;
}
function spawnLife(){
 npcs=[];cars=[];
 for(const id in remote)scene.add(remote[id]);
 const q=Q[quality],blk=26;
 for(let i=0;i<q.npc;i++){
  const p=makePerson();
  p.userData={cx:(Math.floor(Math.random()*q.blocks)-q.blocks/2)*blk+13, cz:(Math.floor(Math.random()*q.blocks)-q.blocks/2)*blk+13, t:Math.random()*160, sp:.8+Math.random()*.7};
  scene.add(p);npcs.push(p);
 }
 for(let i=0;i<q.cars;i++){
  const micro=i%3===2, c=makeCar(micro);
  c.userData={micro:micro,z:(i%2?1:-1)*(13+(i>>1)*blk), x:(Math.random()*2-1)*80, dir:i%2?1:-1, sp:micro?6.5+Math.random()*2:8.5+Math.random()*4};
  c.rotation.y=c.userData.dir>0?Math.PI/2:-Math.PI/2;
  scene.add(c);cars.push(c);
 }
 ownCar=null;spawnOwnCar();
}
function animateLife(dt){
 const per=48;
 for(const p of npcs){
  const u=p.userData;u.t+=dt*u.sp*2.2;
  const s=u.t%(per*4);let dx,dz,rx,rz;
  if(s<per){dx=s-per/2;dz=-per/2;rx=1;rz=0}
  else if(s<per*2){dx=per/2;dz=s-per-per/2;rx=0;rz=1}
  else if(s<per*3){dx=per*2.5-s;dz=per/2;rx=-1;rz=0}
  else{dx=-per/2;dz=per*3.5-s;rx=0;rz=-1}
  p.position.set(u.cx+dx*.45,0,u.cz+dz*.45);
  p.rotation.y=Math.atan2(rx,rz);
 }
 for(const c of cars){
  const u=c.userData;if(u.driven)continue;
  u.x+=u.dir*u.sp*dt;
  if(u.x>130)u.x=-130; if(u.x<-130)u.x=130;
  c.position.set(u.x,0,u.z);
 }
}
function setupScene(){
 riding=null;driving=null;dSpeed=0;fareT=0;
 const q=Q[quality];
 scene=new THREE.Scene();
 scene.background=new THREE.Color(0xf2b56b); // Cairo dusk
 scene.fog=new THREE.Fog(0xf2b56b,30,q.fog+60);
 camera=new THREE.PerspectiveCamera(68,1,0.1,600);
 const hemi=new THREE.HemisphereLight(0xffe3b3,0x5a4a3a,.75);scene.add(hemi);
 const sun=new THREE.DirectionalLight(0xffd9a0,1.6);
 sun.position.set(-60,50,30);
 sunRef=sun;hemiRef=hemi;
 if(q.shadow){sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-90;sun.shadow.camera.right=90;sun.shadow.camera.top=90;sun.shadow.camera.bottom=-90}
 scene.add(sun);
 const city=buildCity();scene.add(city);
 scene.userData.bounds=city.userData.bounds;
 buildPois();
 spawnLife();
 selfBody=makePerson();
 camPos.x=player.x-Math.sin(look.yaw)*5.2;camPos.y=2.7;camPos.z=player.z-Math.cos(look.yaw)*5.2;
 if(typeof S!=='undefined'&&S.outfit)selfBody.children[1].material.color.set(S.outfit);
 scene.add(selfBody);
 rainPts=makeRain();scene.add(rainPts);
 applyDayTime();
}

// full Cairo day in ~4 real minutes: 0=midnight, 0.5=noon
function applyDayTime(){
 if(!scene||!sunRef)return;
 if(interior){scene.background=new THREE.Color(0x14100c);scene.fog.color.set(0x14100c);return}
 const el=Math.sin((dayTime-0.25)*2*Math.PI); // +1 noon, -1 midnight
 const day=Math.max(0,el);
 const dayC=new THREE.Color(0x8ec3e0),duskC=new THREE.Color(0xf2b56b),nightC=new THREE.Color(0x0b1026),rainC=new THREE.Color(0x5a6470);
 const duskiness=Math.max(0,1-Math.abs(el)*3);
 let c=el>0?nightC.clone().lerp(dayC,Math.min(1,el*2.2)).lerp(duskC,duskiness*.8):nightC.clone();
 if(raining&&day>0)c.lerp(rainC,.72);
 scene.background=c;scene.fog.color.copy(c);
 sunRef.intensity=(0.12+1.5*day)*(raining?.45:1);
 sunRef.position.set(-80*Math.cos((dayTime-0.25)*2*Math.PI),8+55*Math.max(.04,day),30);
 hemiRef.intensity=0.18+0.6*day;
 for(const l of lamps)for(const ch of l.children)if(ch.isPointLight)ch.intensity=0.2+1.1*(1-day);
 // streets empty out after dark; koshary cart becomes the late-night spot
 const crowd=0.2+0.8*day;
 for(let i=0;i<npcs.length;i++)npcs[i].visible=i<npcs.length*crowd;
 for(let i=0;i<cars.length;i++)cars[i].visible=i<Math.max(1,cars.length*(0.35+0.65*day));
 const fb=poiBeams['food'];
 if(fb){fb.material.emissiveIntensity=0.7+2*(1-day);fb.scale.setScalar(1+0.5*(1-day))}
}

function makeRenderer(){
 const q=Q[quality];
 if(renderer){renderer.dispose();container.querySelector('canvas')?.remove()}
 renderer=new THREE.WebGLRenderer({antialias:q.aa,powerPreference:'high-performance'});
 renderer.setPixelRatio(q.pr);
 if(THREE.SRGBColorSpace)renderer.outputColorSpace=THREE.SRGBColorSpace;
 if(THREE.ACESFilmicToneMapping!==undefined){renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12}
 renderer.shadowMap.enabled=q.shadow;
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.domElement.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none';
 container.appendChild(renderer.domElement);
 bindInput(renderer.domElement);
 resize();
}

let inputBound=false;
function bindInput(cv){
 if(inputBound)return;inputBound=true;
 // delegated handlers: survive render() rebuilding #joy and quality switches rebuilding the canvas
 addEventListener('pointerdown',e=>{
  const joyEl=document.getElementById('joy');
  if(joyEl&&(e.target===joyEl||e.target.parentNode===joyEl)){
   if(joy.id==null){joy.id=e.pointerId;joy.on=true;joyMove(e,joyEl,document.getElementById('joyStick'));e.preventDefault()}
   return}
  const cvs=renderer&&renderer.domElement;
  if(cvs&&e.target===cvs&&look.dragId==null){look.dragId=e.pointerId;look.lx=e.clientX;look.ly=e.clientY}
 },{passive:false});
 addEventListener('pointermove',e=>{
  if(joy.on&&e.pointerId===joy.id){const joyEl=document.getElementById('joy');if(joyEl)joyMove(e,joyEl,document.getElementById('joyStick'));return}
  if(e.pointerId!==look.dragId)return;
  look.yaw-=(e.clientX-look.lx)*.005;look.pitch=Math.max(-1.2,Math.min(1.2,look.pitch-(e.clientY-look.ly)*.004));lastDragT=performance.now();
  look.lx=e.clientX;look.ly=e.clientY});
 const up=e=>{
  if(e.pointerId===joy.id){joy.on=false;joy.id=null;joy.x=0;joy.y=0;const st=document.getElementById('joyStick');if(st)st.style.transform='translate(0px,0px)'}
  if(e.pointerId===look.dragId)look.dragId=null};
 addEventListener('pointerup',up);addEventListener('pointercancel',up);
 addEventListener('keydown',e=>keys[e.key.toLowerCase()]=true);
 addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
}
function joyMove(e,el,stick){
 const r=el.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
 let dx=(e.clientX-cx)/(r.width/2),dy=(e.clientY-cy)/(r.height/2);
 const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m}
 joy.x=dx;joy.y=dy;
 if(stick)stick.style.transform=`translate(${dx*32}px,${dy*32}px)`;
}

function resize(){
 if(!renderer||!container)return;
 const w=container.clientWidth,h=container.clientHeight;
 renderer.setSize(w,h,false);
 if(camera){camera.aspect=w/h;camera.updateProjectionMatrix()}
}

function loop(t){
 if(!active){raf=0;return}
 raf=requestAnimationFrame(loop);
 const dt=Math.min(.05,(t-lastT)/1000||0);lastT=t;
 dayTime=(dayTime+dt/240)%1;applyDayTime();
 const sp=(keys['shift']?10:5.5)*dt;
 let fwd=(keys['w']||keys['arrowup']?1:0)-(keys['s']||keys['arrowdown']?1:0)-joy.y;
 let str=(keys['d']||keys['arrowright']?1:0)-(keys['a']||keys['arrowleft']?1:0)+joy.x;
 const ln=Math.hypot(fwd,str);if(ln>1){fwd/=ln;str/=ln}
 const mx=Math.sin(look.yaw)*fwd-Math.cos(look.yaw)*str;
 const mz=Math.cos(look.yaw)*fwd+Math.sin(look.yaw)*str;
 const b=scene.userData.bounds;
 if(driving){
  if(!cars.includes(driving)||interior){driving=null;dSpeed=0}
  else{
   const u=driving.userData;
   if(u.h===undefined)u.h=driving.rotation.y;
   dSpeed+=(fwd*(u.own?26:16)-dSpeed)*Math.min(1,dt*2.2);
   u.h-=str*dt*1.7*Math.max(-1,Math.min(1,dSpeed/6));
   u.x=Math.max(-b,Math.min(b,u.x+Math.sin(u.h)*dSpeed*dt));
   u.z=Math.max(-b,Math.min(b,u.z+Math.cos(u.h)*dSpeed*dt));
   driving.position.set(u.x,0,u.z);driving.rotation.y=u.h;
   player.x=u.x;player.z=u.z;
   if(u.micro&&Math.abs(dSpeed)>3){fareT+=dt;if(fareT>=20){fareT=0;fareSum+=(dayTime<0.25||dayTime>0.75)?12:8}}
   look.yaw=u.h;look.pitch=-0.18;
  }
 }
 if(riding){
  if(!cars.includes(riding))riding=null;
  else{player.x=riding.position.x;player.z=riding.position.z+1.4}
 }else if(!driving){
 // auto swing camera behind the direction you walk
 if(ln>.25&&performance.now()-lastDragT>700){const des=Math.atan2(mx,mz);let dd=des-look.yaw;while(dd>Math.PI)dd-=2*Math.PI;while(dd<-Math.PI)dd+=2*Math.PI;look.yaw+=dd*Math.min(1,dt*3.2)}
 player.x=Math.max(-b,Math.min(b,player.x+mx*sp));
 player.z=Math.max(-b,Math.min(b,player.z+mz*sp));
 // footsteps
 if(ln>.25){stepT+=dt;if(stepT>.36){stepT=0;if(typeof SND!=='undefined')SND.step()}}else stepT=.2
 }
 // engine sound state
 if(!!driving!==wasDrv){wasDrv=!!driving;if(typeof SND!=='undefined')SND.engine(wasDrv)}
 if(driving&&typeof SND!=='undefined')SND.engine(true,Math.abs(dSpeed));
 // camera: first-person (default indoors / when toggled) or smooth third-person follow
 const fp=!driving&&((typeof S!=='undefined'&&S.camMode==='fp')||((typeof S==='undefined'||S.camMode!=='tp')&&!!interior));
 if(fp){
  camera.position.set(player.x,1.62,player.z);
  camera.rotation.order='YXZ';camera.rotation.set(look.pitch,look.yaw+Math.PI,0);
  camPos.x=player.x;camPos.y=1.62;camPos.z=player.z;
  if(selfBody){selfBody.visible=false;selfBody.position.set(player.x,0,player.z);selfBody.rotation.y=look.yaw+Math.PI}
 }else{
 const tpD=driving?10:(interior?3.0:5.2), tpH=driving?4.6:2.7;
 let tpx=player.x-Math.sin(look.yaw)*tpD, tpz=player.z-Math.cos(look.yaw)*tpD;
 let tpy=tpH+Math.sin(Math.max(-.6,Math.min(1.2,look.pitch)))*tpD*.7;
 if(!interior){for(let bi=0;bi<buildings.length;bi++){const m=buildings[bi],gp=m.geometry.parameters,hw=gp.width/2+.5,hd=gp.depth/2+.5;
  if(Math.abs(tpx-m.position.x)<hw&&Math.abs(tpz-m.position.z)<hd&&tpy<gp.height){
   let d2=tpD;for(let k=0;k<7;k++){d2*=.62;tpx=player.x-Math.sin(look.yaw)*d2;tpz=player.z-Math.cos(look.yaw)*d2;if(!(Math.abs(tpx-m.position.x)<hw&&Math.abs(tpz-m.position.z)<hd))break}
   if(tpy>gp.height)tpy=gp.height+1;
  }}}
 const ck=Math.min(1,dt*7);
 camPos.x+=(tpx-camPos.x)*ck;camPos.y+=(tpy-camPos.y)*ck;camPos.z+=(tpz-camPos.z)*ck;
 camera.position.copy(camPos);
 camera.lookAt(player.x,driving?1.2:1.5,player.z);
 if(selfBody){selfBody.visible=true;selfBody.position.set(player.x,driving?0.62:0,player.z);selfBody.rotation.y=look.yaw+Math.PI}
 }
 let near=null;
 if(interior){
  const dx=player.x,dz=player.z-6.8;
  if(dx*dx+dz*dz<6.5)near={id:'__exit'};
  else if(interior==='office'){const wx=player.x,wz=player.z+3;if(wx*wx+wz*wz<6)near={id:'__desk'}}
  else if(interior==='home'||interior==='home2'){const wx=player.x+5,wz=player.z+4;if(wx*wx+wz*wz<6)near={id:'__bed'}}
  else if(interior==='cafe'){const wx=player.x,wz=player.z+4;if(wx*wx+wz*wz<6)near={id:'__barista'}}
  else if(interior==='clothes'){const wx=player.x,wz=player.z+4;if(wx*wx+wz*wz<6)near={id:'__shop'}}
 }else{
 for(const p of POIS){const dx=p.x-player.x,dz=p.z-player.z;if(dx*dx+dz*dz<49){near=p;break}}
 }
 if(window.CITY3D_ON_NEAR)window.CITY3D_ON_NEAR(near);
 animateLife(dt);
 npcChatter(dt);
 updateRain(dt);
 renderer.render(scene,camera);
}

window.CITY3D={
 async boot(el,q){
  container=el;quality=q||'med';
  if(built&&renderer){
   if(renderer.domElement.parentNode!==el)el.appendChild(renderer.domElement);
   resize();this.setActive(true);return;
  }
  try{
   await loadThree();
   setupScene();makeRenderer();built=true;
   this.setActive(true);
  }catch(err){
   el.innerHTML='<div style="padding:20px;color:#6b6567;font-size:13px">متعذّر تحميل المدينة ثلاثية الأبعاد (محتاج إنترنت أول مرة). باقي اللعبة شغال عادي من التبويبات.</div>';
  }
 },
 setActive(v){
  active=v&&built;
  if(active&&!raf){lastT=performance.now();raf=requestAnimationFrame(loop)}
  if(!active&&raf){cancelAnimationFrame(raf);raf=0}
 },
 setQuality(q){
  quality=q;if(!built)return;
  const keep={x:player.x,z:player.z,yaw:look.yaw};
  const wasIn=interior;
  interior=null;interiorGroup=null;
  setupScene();makeRenderer();
  if(wasIn){
   for(const ch of scene.children)ch.visible=false;
   interiorGroup=buildInterior(wasIn);scene.add(interiorGroup);interior=wasIn;
  }
  player.x=keep.x;player.z=keep.z;look.yaw=keep.yaw;
 },
 resize,
 pos(){return {x:player.x,z:player.z,yaw:look.yaw}},
 snap(){ if(!renderer)return null; renderer.render(scene,camera); return renderer.domElement.toDataURL('image/jpeg',0.72) },
 peers:{
  set(id,d){ if(!scene)return; let r=remote[id];
   if(!r){r=makeAvatar(d.name);remote[id]=r;scene.add(r)}
   r.position.set(d.x,0,d.z); if(d.yaw!=null)r.rotation.y=d.yaw;
  },
  remove(id){const r=remote[id];if(r){scene.remove(r);delete remote[id]}},
  count(){return Object.keys(remote).length},
 },
 time(v){ if(v==null)return dayTime; dayTime=v; applyDayTime(); },
 inside(){return interior},
 outfit(hex){ if(selfBody)selfBody.children[1].material.color.set(hex) },
 _dbg(){return{bubbleT:+bubbleT.toFixed(1),bubble:!!bubble,nearN:npcs.filter(p=>p.visible&&(p.position.x-player.x)**2+(p.position.z-player.z)**2<324).length,drv:!!driving,spd:+dSpeed.toFixed(1),fare:fareSum}},
 rain(v){ if(v==null)return raining; rainRoll=v?76:0; },
 enter(id){
  if(!INTERIORS[id]||interior||!scene||driving)return false;
  savedStreet={x:player.x,z:player.z,yaw:look.yaw};
  for(const ch of scene.children)ch.visible=false;
  interiorGroup=buildInterior(id);scene.add(interiorGroup);
  interior=id;player.x=0;player.z=4.2;look.yaw=Math.PI;
  if(typeof SND!=='undefined')SND.door();
  camPos.x=player.x-Math.sin(look.yaw)*3;camPos.y=2.7;camPos.z=player.z-Math.cos(look.yaw)*3;
  scene.userData.bounds=8.5;applyDayTime();
  return true;
 },
 exit(){
  if(!interior)return;
  if(typeof SND!=='undefined')SND.door();
  scene.remove(interiorGroup);interiorGroup=null;interior=null;
  for(const ch of scene.children)ch.visible=true;
  const b=scene.userData;b.bounds=(Q[quality].blocks*26)/2+40;
  if(savedStreet){player.x=savedStreet.x;player.z=savedStreet.z;look.yaw=savedStreet.yaw}
  applyDayTime();
 },
 bus:{
  near(){ if(!scene||riding)return null;
   let best=null,bd=25;
   for(const c of cars){ if(!c.userData.micro)continue;
    const dx=c.position.x-player.x,dz=c.position.z-player.z,d=dx*dx+dz*dz;
    if(d<bd){bd=d;best=c} }
   return best },
  ride(){const b=this.near();if(!b)return false;riding=b;return true},
  leave(){riding=null},
  riding(){return !!riding},
 },
 drive:{
  near(){ if(!scene||riding||driving)return null;
   let best=null,bd=25;
   for(const c of cars){ if(!c.userData.micro&&!c.userData.own)continue;
    const dx=c.position.x-player.x,dz=c.position.z-player.z,d=dx*dx+dz*dz;
    if(d<bd){bd=d;best=c} }
   return best },
  enter(){ const b=this.near(); if(!b)return false;
   driving=b;b.userData.driven=true;if(b.userData.h===undefined)b.userData.h=b.rotation.y;dSpeed=0;fareT=0;return true },
  exit(){ if(!driving)return false;
   const b=driving;driving=null;dSpeed=0;
   b.userData.driven=false;
   if(b.userData.own&&typeof S!=='undefined'){S.carX=Math.round(b.userData.x*10)/10;S.carZ=Math.round(b.userData.z*10)/10;if(window.save)save()}
   player.x=b.position.x+2.2;player.z=b.position.z+2.2;
   return true },
  own(){return !!(driving&&driving.userData.own)},
  nearOwn(){const n=this.near();return !!(n&&n.userData.own)},
  spawnOwnCar,
  active(){return !!driving},
  speed(){return Math.abs(dSpeed)},
  earned(){return fareSum},
  collect(){const s=fareSum;fareSum=0;return s},
 },
};

// auto-boot when the module is ready (module scripts execute after the classic game script)
(function autoBoot(){
 const el=document.getElementById('city3d');
 if(el){let q='med';try{q=(JSON.parse(localStorage.getItem('lifesim1')||'{}').quality)||'med'}catch(e){}
  window.CITY3D.boot(el,q);
 }
})();
