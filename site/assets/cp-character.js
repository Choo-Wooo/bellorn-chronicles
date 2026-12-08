'use strict';
const data=WEAPON_CATALOG;
const canvas=document.getElementById('cp-avatar');
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true});
const state={ticks:0};
const Avatar=(()=>{
  let yaw=-45,pitch=6,zoom=1,avatarReady=false,held=null,revision=0,outfit={},activeSlot=null,queued=false;
  let onscreen=true;const reduceMotion=matchMedia('(prefers-reduced-motion:reduce)');
  const geometry=new Map(),parts=['head','chest','legs','feet'];
  let wearing=[],wearRevision=0,wearKey='',wearPending=Promise.resolve(),weaponPending=Promise.resolve();
  const at=(x,y,z)=>move(x,y,z);
  const skeleton=new THREE.Bone(),joints={},inverseBind={};
  const anchors={head:[0,24,0],body:[0,24,0],right_arm:[-5,22,0],left_arm:[5,22,0],right_leg:[-1.9,12,0],left_leg:[1.9,12,0]};
  for(const [key,pos] of Object.entries(anchors)){
    const bone=new THREE.Bone();bone.name=key.replace(/_([a-z])/g,(_,c)=>c.toUpperCase());
    bone.position.set(...pos);skeleton.add(bone);joints[key]=bone;
  }
  const handSocket=new THREE.Bone();handSocket.name='rightHand';
  // The game's palm offset (-1,+10,-2) converts from Y-down/Z-back to Y-up/Z-forward.
  handSocket.position.set(-1,-10,2);handSocket.rotation.set(Math.PI/2,Math.PI,0);
  joints.right_arm.add(handSocket);skeleton.updateMatrixWorld(true);
  for(const key of Object.keys(joints))inverseBind[key]=joints[key].matrixWorld.clone().invert();
  function poseBones(armed){
    joints.right_arm.rotation.set(armed?radians(-12):0,0,armed?radians(-6):0,'ZXY');
    skeleton.updateMatrixWorld(true);
    return Object.fromEntries(Object.entries(joints).map(([key,bone])=>[key,bone.matrixWorld.clone().multiply(inverseBind[key]).elements]));
  }
  function upload(ref,image,checkAlpha=false,meta){
    const handle=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,handle);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    let soft=false;
    if(checkAlpha){
      const plane=document.createElement('canvas');plane.width=image.width;plane.height=image.height;
      const ctx=plane.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
      const rgba=ctx.getImageData(0,0,plane.width,plane.height).data;
      for(let i=3;i<rgba.length;i+=4)if(rgba[i]&&rgba[i]!==255){soft=true;break;}
    }
    const seq=timeline({width:image.width,height:image.height,meta});
    textures.set(ref,{...seq,handle,cols:image.width/seq.w,rows:image.height/seq.h,soft:soft||seq.interpolate});
  }
  function pedestalTexture(ref,color){
    if(textures.has(ref))return;
    const tile=document.createElement('canvas');tile.width=tile.height=16;const ctx=tile.getContext('2d');
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const grain=((x*13+y*31+x*y*5)%13)-6+(x<2?9:0)+(y<2?15:0);
      ctx.fillStyle='rgb('+color.map(v=>Math.max(0,Math.min(255,v+grain))).join(',')+')';ctx.fillRect(x,y,1,1);
    }
    upload(ref,tile);
  }
  function cube(w,h,d,atlas=null){
    const key=[w,h,d,atlas].join('|');if(geometry.has(key))return geometry.get(key);
    const [u,v]=atlas||[0,0],uv=(a,b,c,e)=>[a,b,c,e].map(x=>x/4);
    const faces=atlas?{south:uv(u+d,v+d,u+d+w,v+d+h),north:uv(u+2*d+w,v+d,u+2*d+2*w,v+d+h),
      west:uv(u,v+d,u+d,v+d+h),east:uv(u+d+w,v+d,u+2*d+w,v+d+h),
      up:uv(u+d,v,u+d+w,v+d),down:uv(u+d+w,v,u+d+2*w,v+d)}:{};
    const def={from:[8-w/2,8-h/2,8-d/2],to:[8+w/2,8+h/2,8+d/2],faces:{}};
    for(const face of Object.keys(corners))def.faces[face]={texture:'skin',uv:faces[face]||[0,0,16,16]};
    const mesh=meshFor({elements:[def],textures:{},display:{}});geometry.set(key,mesh);return mesh;
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;render();});}}
  function render(){
    if(!gl||!avatarReady)return;
    const dpr=Math.min(devicePixelRatio||1,2),w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    // Mojang right-arm pivot (-5,2,0), shown here in the preview's Y-up, Z-forward space.
    const pose=poseBones(!!outfit.weapon),arm=pose.right_arm;
    const camera=compose(rot('x',pitch),rot('y',yaw)),bounds=[[-9,-2,-7],[9,-2,7],[-8,32,-4],[8,32,4]];
    for(const piece of wearing)for(const part of piece.parts){
      const m=pose[part.bone];for(const p of part.mesh.bounds)bounds.push(point(m,p));
    }
    const hand=held?compose(handSocket.matrixWorld.elements,held.transform):null;
    if(held)for(const p of held.bounds)bounds.push(point(arm,p));
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(const p of bounds){const [x,y]=point(camera,p);left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);}
    const aspect=w/h,span=Math.max(20,(top-bottom)*.56,(right-left)*.56/aspect)/zoom;
    const scene=compose(scale(1/(span*aspect),1/span,-1/220),at(-(left+right)/2,-(top+bottom)/2,0),camera);
    const instances=[];
    function box(x,y,z,w,h,d,ref,pose=I,atlas=null){
      const model=cube(w,h,d,atlas);
      const mesh={...model,groups:model.groups.map(batch=>({...batch,ref}))};
      instances.push({mesh,matrix:compose(scene,pose,at(x,y,z)),winding:gl.CCW});
    }
    box(0,28,0,8,8,8,'skin',I,[0,0]);box(0,18,0,8,12,4,'skin',I,[16,16]);
    box(-6,18,0,4,12,4,'skin',arm,[40,16]);box(6,18,0,4,12,4,'skin',I,[32,48]);
    box(-1.9,6,0,4,12,4,'skin',I,[0,16]);box(1.9,6,0,4,12,4,'skin',I,[16,48]);
    // Stepped, in-world plinth and a gold inlay are part of the turntable.
    box(0,-1.4,0,18,1,14,'stone');box(0,-.8,0,17,.25,13,'inlay');box(0,-.4,0,16.7,.6,12.7,'plinth');
    const highest=Math.max(0,...Object.values(outfit).filter(Boolean).map(e=>e.level));
    for(const piece of wearing)for(const part of piece.parts){
      instances.push({mesh:part.mesh,matrix:compose(scene,pose[part.bone]),winding:gl.CCW});
    }
    if(held)instances.push({mesh:held.mesh,matrix:compose(scene,hand),winding:gl.CCW});
    const animated=instances.some(i=>i.mesh.groups.some(g=>textures.get(g.ref).steps.length>1));
    if(animated&&onscreen&&!document.hidden&&!reduceMotion.matches){
      state.ticks=performance.now()/50;schedule();
    }else state.ticks=0;
    drawModels(instances);
    if(highest>=10){
      const ringScale=highest>=20?1.2:1;
      drawLines(auraRing,compose(scene,at(0,-.02,0),scale(ringScale,1,ringScale)),highest>=20?[.96,.76,.39]:[.40,.77,.65]);
    }
    canvas.dataset.body='ready';canvas.dataset.armor=wearing.length;
    canvas.dataset.weapon=held?held.name:'';canvas.dataset.faces=instances.reduce((s,v)=>s+v.mesh.groups.reduce((n,b)=>n+b.count/3,0),0);
  }
  let auraRing;
  async function init(){
    if(!gl){document.getElementById('avatar-status').textContent='입체 미리보기를 표시하려면 WebGL을 켜 주세요.';return;}
    surface=program(texturedVertex,texturedFragment,['pos','uv','shade'],['mvp','gridSize','framePx','current','next','blend','translucent']);
    lines=program(lineVertex,lineFragment,['pos'],['mvp','color']);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const img=new Image();img.src=CP_SKIN;await img.decode();upload('skin',img);
    pedestalTexture('stone',[56,67,68]);pedestalTexture('inlay',[144,118,75]);pedestalTexture('plinth',[69,83,80]);
    const ring=[];for(let i=0;i<64;i++){for(const n of [i,i+1])ring.push(9*Math.cos(n*Math.PI/32),0,7.3*Math.sin(n*Math.PI/32));}
    auraRing=buffer(ring,3);avatarReady=true;schedule();
  }
  function destroy(mesh){if(mesh)for(const batch of [...mesh.groups,mesh.edges])gl.deleteBuffer(batch.handle);}
  async function equipWeapon(slot,ticket){
    if(held)destroy(held.mesh);held=null;canvas.dataset.weapon='';
    const refs=new Set(slot?slot.poses[0].materials:[]);wantedTextures=refs;
    for(const [ref,tex] of textures)if(data.textures[ref]&&!refs.has(ref)){gl.deleteTexture(tex.handle);textures.delete(ref);}
    if(!slot)return;
    const model=await decodeModel(slot.targets[0]);if(ticket!==revision)return;
    await Promise.all([...refs].filter(ref=>!textures.has(ref)).map(ref=>loadTexture([ref,data.textures[ref]])));
    if(ticket!==revision)return;
    const mesh=meshFor(model);
    // The single special orb without a right-hand transform uses Minecraft's generated-item preset.
    const d=mesh.display.thirdperson_righthand||{translation:[0,3,1],scale:[.55,.55,.55]};
    const transform=displayMatrix(d);
    const placement=compose(at(-5,22,0),rot('x',90),rot('y',180),at(1,2,-10),transform);
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(const v of mesh.bounds){const p=point(placement,v);for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}}
    held={mesh,name:slot.name,transform,bounds:Array.from({length:8},(_,i)=>[0,1,2].map(k=>(i&(1<<k)?max:min)[k]))};
    document.getElementById('avatar-status').textContent='';schedule();
  }
  async function setLoadout(next){
    outfit={...next};if(!gl)return;
    const chosen=parts.filter(k=>next[k]).map(k=>next[k].item.item_id),key=chosen.join('|');
    if(key!==wearKey){
      wearKey=key;const rev=++wearRevision;
      wearing=wearing.filter(p=>chosen.includes(p.id));
      wearPending=Promise.all(chosen.map(async id=>({id,parts:await WearAssets.load(id,upload)}))).then(result=>{
        if(rev===wearRevision){wearing=result;schedule();}
      });
    }
    const slot=next.weapon?.item||null;
    if(slot!==activeSlot){activeSlot=slot;weaponPending=equipWeapon(slot,++revision);}
    schedule();await Promise.all([wearPending,weaponPending]);
  }
  let drag=null;canvas.onpointerdown=e=>{if(e.button!==0)return;drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};
  canvas.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-drag[0])*.7;pitch=Math.max(-40,Math.min(38,pitch+(e.clientY-drag[1])*.42));drag=[e.clientX,e.clientY];canvas.dataset.rotation=String(yaw);schedule();};
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();yaw+=(e.key==='ArrowLeft'?-10:e.key==='ArrowRight'?10:0);pitch=Math.max(-40,Math.min(38,pitch+(e.key==='ArrowUp'?-5:e.key==='ArrowDown'?5:0)));schedule();};
  document.getElementById('cp-camera').onclick=()=>{yaw=-45;pitch=6;zoom=1;schedule();};
  new ResizeObserver(schedule).observe(canvas);
  new IntersectionObserver(([entry])=>{onscreen=entry.isIntersecting;schedule();}).observe(canvas);
  document.addEventListener('visibilitychange',schedule);reduceMotion.addEventListener('change',schedule);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();document.getElementById('avatar-status').textContent='입체 화면을 복구하고 있습니다.';});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  init().catch(()=>{document.getElementById('avatar-status').textContent='캐릭터를 표시할 수 없습니다.';});
  return {setLoadout,render};
})();
