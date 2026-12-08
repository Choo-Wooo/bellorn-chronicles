
'use strict';
const $ = id => document.getElementById(id);
const data = FURNITURE_CATALOG;
const canvas = $('scene');
const radians = degrees => degrees * Math.PI / 180;
const I = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
function product(a,b) {
  const result = Array(16);
  for (let col=0; col<4; col++) for (let row=0; row<4; row++) {
    let sum=0;
    for (let k=0; k<4; k++) sum += a[k*4+row]*b[col*4+k];
    result[col*4+row]=sum;
  }
  return result;
}
const compose = (...matrices) => matrices.reduce(product);
function move(x,y,z) { const m=I.slice(); m[12]=x; m[13]=y; m[14]=z; return m; }
function scale(x,y,z) { const m=I.slice(); m[0]=x; m[5]=y; m[10]=z; return m; }
function rot(axis,degrees) {
  const c=Math.cos(radians(degrees)), s=Math.sin(radians(degrees));
  if (axis==='x') return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1];
  if (axis==='y') return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1];
  return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1];
}
function point(m,p) {
  return [0,1,2].map(i => m[i]*p[0]+m[4+i]*p[1]+m[8+i]*p[2]+m[12+i]);
}
const neg = v => v.map(x=>-x);
function elementMatrix(r) {
  if (!r || !r.angle) return I;
  const origin=r.origin || [0,0,0];
  const factor=r.rescale ? 1/Math.cos(radians(r.angle)) : 1;
  const stretch=[...'xyz'].map(axis=>axis===r.axis ? 1 : factor);
  return compose(move(...origin),scale(...stretch),rot(r.axis,r.angle),move(...neg(origin)));
}
function displayMatrix(d={}) {
  const [x,y,z]=d.rotation || [0,0,0];
  return compose(move(...(d.translation || [0,0,0])),rot('x',x),rot('y',y),rot('z',z),
                 scale(...(d.scale || [1,1,1])));
}
// FaceBakery order: top left, bottom left, bottom right, top right as seen from outside.
// Each bit selects from/to on X (4), Y (2) or Z (1).
const corners={north:[6,4,0,2], south:[3,1,5,7], west:[2,0,1,3],
               east:[7,5,4,6], up:[2,3,7,6], down:[1,0,4,5]};
const shade={north:.8,south:.8,east:.6,west:.6,up:1,down:.5};
function defaultUV(dir,[x,y,z],[X,Y,Z]) {
  switch(dir) {
    case 'down': return [x,16-Z,X,16-z];
    case 'up': return [x,z,X,Z];
    case 'north': return [16-X,16-Y,16-x,16-y];
    case 'south': return [x,16-Y,X,16-y];
    case 'west': return [z,16-Y,Z,16-y];
    case 'east': return [16-Z,16-Y,16-z,16-y];
  }
}
const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true});
function buffer(values,stride) {
  const handle=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,handle);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.STATIC_DRAW);
  return {handle,count:values.length/stride};
}
function program(vertex,fragment,attributes,uniforms) {
  const id=gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source); gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(id,shader); gl.deleteShader(shader);
  }
  gl.linkProgram(id);
  if (!gl.getProgramParameter(id,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(id));
  const out={id};
  for (const key of attributes) out[key]=gl.getAttribLocation(id,key);
  for (const key of uniforms) out[key]=gl.getUniformLocation(id,key);
  return out;
}
const texturedVertex=`attribute vec3 pos; attribute vec2 uv; attribute float shade;
uniform mat4 mvp; varying mediump vec2 texUV; varying lowp float light;
void main(){gl_Position=mvp*vec4(pos,1.0);texUV=uv;light=shade;}`;
const texturedFragment=`precision highp float;
uniform sampler2D atlas; uniform vec2 gridSize, framePx, current, next; uniform float blend; uniform bool translucent;
varying mediump vec2 texUV; varying lowp float light;
void main(){
  vec2 local=clamp(fract(texUV),0.5/framePx,1.0-0.5/framePx);
  vec4 a=texture2D(atlas,(current+local)/gridSize);
  if(a.a<0.1 || (a.a<0.98) != translucent) discard;
  vec3 b=texture2D(atlas,(next+local)/gridSize).rgb;
  gl_FragColor=vec4(mix(a.rgb,b,blend)*light,a.a);
}`;
const lineVertex='attribute vec3 pos; uniform mat4 mvp; void main(){gl_Position=mvp*vec4(pos,1.0);}';
const lineFragment='precision mediump float; uniform vec3 color; void main(){gl_FragColor=vec4(color,1.0);}';
let surface, lines, floor;
const textures=new Map(), meshes=new Map();
function timeline(spec) {
  const a=spec.meta?.animation;
  if (!a) return {w:spec.width,h:spec.height,count:1,steps:[{index:0,end:1}],ticks:1,interpolate:false};
  const explicit=a.width!==undefined || a.height!==undefined;
  const w=a.width ?? (explicit ? spec.width : Math.min(spec.width,spec.height));
  const h=a.height ?? (explicit ? spec.height : Math.min(spec.width,spec.height));
  const count=spec.width/w*spec.height/h;
  const frames=a.frames?.length ? a.frames : Array.from({length:count},(_,i)=>i);
  let ticks=0;
  const steps=frames.map(frame=>{
    ticks += frame.time ?? a.frametime ?? 1;
    return {index:frame.index ?? frame,end:ticks};
  });
  return {w,h,count,steps,ticks,interpolate:!!a.interpolate};
}
async function loadTexture(ref,layers) {
  const images=await Promise.all(layers.map(async key=>{
    const image=new Image();image.src='data:image/png;base64,'+data.images[data.textures[key].image];
    await image.decode();return image;
  }));
  if(!wantedTextures.has(ref)) return;
  const layersTime=layers.map(key=>timeline(data.textures[key]));
  // Meteor Light has a static outline beneath an animated, nine-frame overlay.
  const seq=layersTime.find(layer=>layer.count>1) || layersTime[0];
  let pixels=images[0],cols=1,rows=1;
  if(seq.count>1 || images.length>1){
    // Tile long strips in two dimensions to stay within GPU texture limits.
    cols=Math.min(seq.count,Math.ceil(Math.sqrt(seq.count*seq.h/seq.w)));rows=Math.ceil(seq.count/cols);
    pixels=document.createElement('canvas'); pixels.width=cols*seq.w; pixels.height=rows*seq.h;
    const ctx=pixels.getContext('2d');
    for(const [index,image] of images.entries()){
      const layer=layersTime[index],srcCols=image.width/layer.w;
      for(let i=0;i<seq.count;i++){
        const frame=i%layer.count;
        ctx.drawImage(image,frame%srcCols*layer.w,Math.floor(frame/srcCols)*layer.h,layer.w,layer.h,
                      i%cols*seq.w,Math.floor(i/cols)*seq.h,seq.w,seq.h);
      }
    }
  }
  const handle=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,handle);
  for(const dir of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,dir,gl.CLAMP_TO_EDGE);
  for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  textures.set(ref,{...seq,handle,cols,rows,img:pixels});
}
function frameAt(seq,time) {
  const tick=Math.floor(time)%seq.ticks, i=seq.steps.findIndex(s=>s.end>tick);
  const start=i ? seq.steps[i-1].end : 0;
  return [seq.steps[i].index,seq.steps[(i+1)%seq.steps.length].index,
          seq.interpolate ? (tick-start)/(seq.steps[i].end-start) : 0];
}
function mapTexture(seq,time) {
  const [a,b,blend]=frameAt(seq,time);
  gl.bindTexture(gl.TEXTURE_2D,seq.handle);
  gl.uniform2f(surface.gridSize,seq.cols,seq.rows); gl.uniform2f(surface.framePx,seq.w,seq.h);
  gl.uniform2f(surface.current,a%seq.cols,Math.floor(a/seq.cols));
  gl.uniform2f(surface.next,b%seq.cols,Math.floor(b/seq.cols)); gl.uniform1f(surface.blend,blend);
}
function attribute(location,size,stride,offset) {
  gl.enableVertexAttribArray(location);
  gl.vertexAttribPointer(location,size,gl.FLOAT,false,stride*4,offset*4);
}
function drawLines(batch,matrix,color) {
  gl.useProgram(lines.id); gl.bindBuffer(gl.ARRAY_BUFFER,batch.handle); attribute(lines.pos,3,3,0);
  gl.uniformMatrix4fv(lines.mvp,false,matrix); gl.uniform3fv(lines.color,color);
  gl.drawArrays(gl.LINES,0,batch.count); gl.disableVertexAttribArray(lines.pos);
}

const state={row:null,tier:'all',view:'iso',turn:false,wire:false,grid:true,
             yaw:148,pitch:22,zoom:1,pan:[0,0],ticks:0};
const themeNames={medieval:'중세풍',cute:'아기자기한 장식',plushie:'봉제인형',lights:'조명·가랜드'};
const decoded=new Map(), uploads=new Map();
let wantedTextures=new Set();
let current=null, revision=0, dirty=true, visibleRows=[], activeButton=null;
function geometry(key) {
  if (!decoded.has(key)) decoded.set(key,(async()=>{
    const bytes=Uint8Array.from(atob(data.geometry[key]),c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).json();
  })());
  trim(decoded,64,new Set([key]),()=>{});
  return decoded.get(key);
}
function upload(ref,layers=[ref]) {
  if(textures.has(ref)) return;
  if(!uploads.has(ref)) uploads.set(ref,loadTexture(ref,layers).finally(()=>uploads.delete(ref)));
  return uploads.get(ref);
}
function quad(batch,points,uv,light) {
  for(const k of [0,1,2,0,2,3]) batch.push(...points[k],...uv[k],light);
}
function faceLight(p,dir) {
  const a=p[1].map((v,i)=>v-p[0][i]),b=p[2].map((v,i)=>v-p[0][i]);
  const n=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const len=Math.hypot(...n);
  return len ? (Math.abs(n[0])*.7 + Math.max(n[1],0) + Math.max(-n[1],0)*.55
                     + Math.abs(n[2])*.85)/(Math.abs(n[0])+Math.abs(n[1])+Math.abs(n[2])) : shade[dir];
}
function addElement(e,part,groups,edges,points,coverage) {
  const transform=compose(move(...part.offset),move(8,8,8),rot('y',-part.y),rot('x',-part.x),
                          move(-8,-8,-8),...(e.joints || []).map(([pivot,[x,y,z]])=>
                            compose(move(...pivot),rot('z',z),rot('y',y),rot('x',x),move(...neg(pivot)))),
                          elementMatrix(e.rotation));
  const vertices=Array.from({length:8},(_,bits)=>point(transform,
    [4,2,1].map((bit,i)=>(bits & bit ? e.to : e.from)[i])));
  points.push(...vertices);
  const seen=new Set();
  for(const [dir,face] of Object.entries(e.faces)) {
    const ref=part.materials[face.texture];
    if(!groups.has(ref)) groups.set(ref,[]);
    const [u,v,U,V]=(face.uv || defaultUV(dir,e.from,e.to)).map(n=>n/16);
    const uv=[[u,v],[u,V],[U,V],[U,v]],ids=corners[dir],p=ids.map(i=>vertices[i]);
    // Projected textured area distinguishes edge-on paper from bulky furniture.
    if(u!==U && v!==V){
      const a=p[1].map((n,i)=>n-p[0][i]),b=p[3].map((n,i)=>n-p[0][i]);
      for(let i=0;i<3;i++){const j=(i+1)%3,k=(i+2)%3;coverage[i]+=Math.abs(a[j]*b[k]-a[k]*b[j]);}
    }
    quad(groups.get(ref),p,ids.map((_,i)=>uv[(i+(face.rotation || 0)/90)%4]),e.shade===false?1:faceLight(p,dir));
    for(let k=0;k<4;k++){
      const a=ids[k],b=ids[(k+1)%4],key=Math.min(a,b)*8+Math.max(a,b);
      if(!seen.has(key)){seen.add(key);edges.push(...vertices[a],...vertices[b]);}
    }
  }
}
function sprite(row,groups,edges,points) {
  const tex=textures.get(row.sprite),w=tex.w,h=tex.h;
  const img=document.createElement('canvas');img.width=w;img.height=h;
  const ctx=img.getContext('2d');ctx.drawImage(tex.img,0,0,w,h,0,0,w,h);
  const rgba=ctx.getImageData(0,0,w,h).data, batch=[];
  const opaque=(x,y)=>x>=0 && x<w && y>=0 && y<h && rgba[4*(y*w+x)+3]>=26;
  const p=(x,y,z)=>[16-16*x/w,16-16*y/h,z];
  const front=7.35,back=8.65;
  const uv=[[0,0],[0,1],[1,1],[1,0]];
  for(const z of [front,back]){
    const plane=[[0,0],[0,h],[w,h],[w,0]].map(([x,y])=>p(x,y,z));
    quad(batch,plane,uv,1);
  }
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    if(!opaque(x,y))continue;
    const center=[(x+.5)/w,(y+.5)/h];
    for(const [dx,dy,ax,ay,bx,by] of [[-1,0,x,y,x,y+1],[1,0,x+1,y+1,x+1,y],
      [0,-1,x+1,y,x,y],[0,1,x,y+1,x+1,y+1]]){
      if(opaque(x+dx,y+dy))continue;
      const q=[p(ax,ay,front),p(bx,by,front),p(bx,by,back),p(ax,ay,back)];
      quad(batch,q,Array(4).fill(center),dy===-1?.95:.75);
      edges.push(...q[0],...q[1],...q[2],...q[3]);points.push(...q);
    }
  }
  if(!points.length)throw Error('원본 아이콘이 투명합니다. '+row.id);
  groups.set(row.sprite,batch);
}
async function buildMesh(row) {
  const groups=new Map(),edges=[],points=[],coverage=[0,0,0];
  let mountOffset;
  if(row.sprite){
    sprite(row,groups,edges,points);
    if(row.parts.length){
      const top=Math.max(...points.map(p=>p[1])),rim=points.filter(p=>p[1]===top).map(p=>p[0]);
      // The authored ceiling mount ends at local y=12 after its blockstate rotation.
      mountOffset=[(Math.min(...rim)+Math.max(...rim))/2-8,top-12,0];
    }
  }
  for(const part of row.parts){
    const placed=mountOffset ? {...part,offset:mountOffset} : part;
    for(const e of await geometry(part.geometry))addElement(e,placed,groups,edges,points,coverage);
  }
  const min=[Infinity,Infinity,Infinity],max=neg(min);
  for(const p of points) for(let i=0;i<3;i++){min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]);}
  const center=min.map((v,i)=>(v+max[i])/2);
  // Fit the actual vertices, even for long thin objects turned diagonally.
  const radius=Math.max(2,...points.map(p=>Math.hypot(...p.map((v,i)=>v-center[i]))));
  return {min,max,center,radius,coverage,groups:[...groups].map(([ref,a])=>({ref,...buffer(a,6)})),
          edges:buffer(edges,3)};
}
function drawModel(mesh,matrix) {
  gl.useProgram(surface.id);gl.uniformMatrix4fv(surface.mvp,false,matrix);
  for(const translucent of [false,true]){
    gl.uniform1i(surface.translucent,translucent);gl.depthMask(!translucent);
    for(const b of mesh.groups){
      gl.bindBuffer(gl.ARRAY_BUFFER,b.handle);attribute(surface.pos,3,6,0);
      attribute(surface.uv,2,6,3);attribute(surface.shade,1,6,5);
      mapTexture(textures.get(b.ref),state.ticks);
      gl.drawArrays(gl.TRIANGLES,0,b.count);
    }
  }
  gl.depthMask(true);
  for(const loc of [surface.pos,surface.uv,surface.shade])gl.disableVertexAttribArray(loc);
}
function render() {
  const dpr=Math.min(devicePixelRatio || 1,2);
  const w=Math.max(1,Math.round(canvas.clientWidth*dpr)),h=Math.max(1,Math.round(canvas.clientHeight*dpr));
  if(w!==canvas.width || h!==canvas.height){canvas.width=w;canvas.height=h;}
  gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  if(!current)return;
  const {radius,min,center}=current,aspect=w/h;
  const span=radius*1.28/Math.min(aspect,1)/state.zoom;
  const scene=compose(move(...state.pan,0),scale(1/(span*aspect),1/span,-1/512),
                      rot('x',state.pitch),rot('y',state.yaw));
  const origin=move(...neg(center));
  const gui=state.row.gui;
  let model=compose(scene,origin);
  if(state.view==='gui'){
    const pivot=move(-8,-8,-8);
    // Show the authored item pose. For assembled blocks with generated icons,
    // use the standard block GUI pose and the assembly's own bounds.
    const pose=state.row.sprite ? {rotation:[0,180,0]} : gui.rotation || gui.scale ? gui : {rotation:[30,225,0],scale:[.625,.625,.625]};
    const at=state.row.parts.length===1 ? pivot : origin;
    model=compose(scene,displayMatrix(pose),at);
  }
  if(state.grid && state.view!=='gui'){
    const ground=compose(scene,move(0,min[1]-center[1]-.12,0));
    drawLines(floor,ground,$('theme').value==='dark'?[.28,.36,.32]:[.68,.73,.66]);
  }
  if(state.wire){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);}
  // Inverted cuboids are intentional interior liners (e.g. wardrobe doors).
  // Their back faces must not overpaint the outside at the same depth.
  if(state.row.renderFallback)gl.disable(gl.CULL_FACE);
  else gl.enable(gl.CULL_FACE);
  const ds=state.view==='gui' ? gui.scale || [1,1,1] : [1,1,1];
  gl.frontFace(ds[0]*ds[1]*ds[2]<0?gl.CW:gl.CCW);
  drawModel(current,model);
  if(state.wire){gl.disable(gl.POLYGON_OFFSET_FILL);drawLines(current.edges,model,[.82,.53,.20]);}
}
function resetPose(){
  state.view=$('view').value;
  const angles={iso:[148,22],front:[180,0],side:[90,0],top:[180,90],gui:[0,0]};
  [state.yaw,state.pitch]=angles[state.view];state.zoom=1;state.pan=[0,0];dirty=true;
  $('viewTag').textContent=$('view').selectedOptions[0].text;
  revealThinSurface();
  $('scaleLabel').hidden=!state.grid || state.view==='gui';
}
function revealThinSurface(){
  const axis={side:0,top:1,front:2}[state.view];
  if(current && !state.row.sprite && current.coverage[axis]<Math.max(...current.coverage)*0.1){
    state.yaw-=5;state.pitch+=state.view==='top'?-5:5;
    $('viewTag').textContent+=' · 얇은 면 5° 기울임';dirty=true;
  }
}
function notify(message){
  $('status').hidden=!message;$('status').textContent=message;
}
const placementByCategory={
  seating:'좌석을 탁자나 벽난로 쪽으로 돌려 보세요. 정면과 측면에서 등받이 높이와 통로 폭을 비교할 수 있습니다.',
  tables:'위에서 본 상판의 폭을 확인하고 주변에 의자와 통로를 배치해 보세요.',
  storage:'벽을 따라 정렬하거나 좌우 대칭으로 두면 수납 공간의 간격을 맞추기 쉽습니다.',
  bedding:'침상 옆을 비워 두고 위에서 본 길이와 높이를 확인해 침실 동선을 잡아 보세요.',
  lighting:'창가, 머리맡 또는 정원길의 포인트로 놓고 주변 가구와 높이를 비교해 보세요.',
  curtains:'정면에서 창틀과 장식의 폭을 대조하고 측면에서 돌출 정도를 확인해 보세요.',
  kitchen:'조리 공간이나 식탁 주변에 두고 다른 작업대와 높이를 맞춰 보세요.',
  tools:'작업대 옆이나 공방의 진열 공간에 두고 주변 도구와 간격을 비교해 보세요.',
  decor:'벽이나 선반 주변의 장식으로 놓고 정면·측면에서 실루엣과 깊이를 확인해 보세요.'
};
const compactLibrary=matchMedia('(max-width:760px)');
function setLibrary(open){
  const toggle=$('library-toggle');
  toggle.setAttribute('aria-expanded',String(open));
  toggle.textContent=open?'목록 닫기':'목록 열기';
  if(open){
    const index=visibleRows.indexOf(state.row);
    if(index>=0)$('list').scrollTop=Math.max(0,index*rowHeight-$('list').clientHeight/3);
    drawEntries(true);
  }
}
function info(row){
  const special=row.tier==='special';
  $('crumb').textContent=themeNames[row.theme]+'  /  '+data.categories[row.category];
  $('name').textContent=row.nameKo;
  $('badge').className='badge'+(special?' special':'');
  $('badge').textContent=special?'스페셜':'일반';
  $('source-note').textContent=special?'벨로른 성 가구 공방 · 장인 의뢰 완료 보상. 이 가구의 추첨 확률은 회당 1/857입니다.':
    '벨로른 성 가구 공방 · 가구 상인에게 '+row.priceCopper+'구리로 구입할 수 있습니다.';
  $('placement').textContent=placementByCategory[row.category];
  $('dimensions').textContent='모형을 측정하는 중…';

}
function trim(cache,limit,keep,dispose){
  for(const [k,v] of cache){
    if(cache.size<=limit)break;
    if(!keep.has(k)){dispose(v);cache.delete(k);}
  }
}
async function selectRow(row,button) {
  const ticket=++revision;current=null;state.row=row;dirty=true;
  activeButton?.removeAttribute('aria-current');activeButton=button;
  if(!row){wantedTextures=new Set();$('info').hidden=true;$('info').style.display='none';notify('검색 결과가 없습니다.');return;}
  $('info').hidden=false;$('info').style.display='';
  button?.setAttribute('aria-current','true');info(row);resetPose();notify('모델을 여는 중…');
  const refs=new Set(row.parts.flatMap(p=>Object.values(p.materials)));
  if(row.sprite)refs.add(row.sprite);
  wantedTextures=refs;
  try {
    await Promise.all([...refs].map(ref=>upload(ref,ref===row.sprite ? row.spriteLayers : [ref])));
    if(ticket!==revision)return;
    let mesh=meshes.get(row.id);
    if(!mesh){mesh=await buildMesh(row);
      if(ticket!==revision){disposeMesh(mesh);return;}
      meshes.set(row.id,mesh);}
    current=mesh;
    const size=mesh.max.map((max,axis)=>(max-mesh.min[axis])/16);
    $('dimensions').textContent=size.map(v=>v.toLocaleString('ko-KR',{maximumFractionDigits:2})).join(' × ');
    revealThinSurface();trim(meshes,24,new Set([row.id]),disposeMesh);
    trim(textures,72,refs,t=>gl.deleteTexture(t.handle));
    notify('');render();dirty=false;
  }catch(error){
    if(ticket===revision){notify('모델 표시 오류 · '+error.message);console.error(error);}
  }
}
function disposeMesh(mesh){for(const b of [...mesh.groups,mesh.edges])gl.deleteBuffer(b.handle);}
const compareName=new Intl.Collator('ko',{numeric:true}).compare;
function order(a,b){
  let diff=0;
  switch($('sort').value){
    case 'special':diff=(b.tier==='special')-(a.tier==='special') || b.qualityScore-a.qualityScore;break;
    case 'low':case 'high':
      if(a.tier!==b.tier)return a.tier==='shop'?-1:1;
      diff=((a.priceCopper||0)-(b.priceCopper||0))*($('sort').value==='high'?-1:1);break;
    case 'category':diff=compareName(data.categories[a.category],data.categories[b.category]);break;
  }
  return diff || compareName(a.nameKo,b.nameKo) || a.id.localeCompare(b.id);
}
function element(tag,text,cls){
  const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;
}
const rowHeight=54;
let windowStart=-1,windowEnd=-1;
function drawEntries(force=false){
  const list=$('list'),entries=$('entries');
  const start=Math.max(0,Math.floor(list.scrollTop/rowHeight)-4);
  const end=Math.min(visibleRows.length,Math.ceil((list.scrollTop+list.clientHeight)/rowHeight)+4);
  if(!force && start===windowStart && end===windowEnd)return;
  windowStart=start;windowEnd=end;
  const fragment=document.createDocumentFragment(),focused=document.activeElement?.dataset.id;
  for(let i=start;i<end;i++){
    const row=visibleRows[i],button=element('button','','entry');button.dataset.id=row.id;
    button.style.top=(i*rowHeight)+'px';
    const names=element('span','');names.append(element('strong',row.nameKo),element('small',data.categories[row.category]));
    const special=row.tier==='special';
    button.append(names,element('span',special?'★ 스페셜':row.priceCopper+'구리',special?'price rare':'price'));
    if(row===state.row){button.setAttribute('aria-current','true');activeButton=button;}
    fragment.append(button);
  }
  if(!visibleRows.length)fragment.append(element('p','조건에 맞는 가구가 없습니다.','empty'));
  entries.replaceChildren(fragment);
  if(focused)entries.querySelector('[data-id="'+CSS.escape(focused)+'"]')?.focus({preventScroll:true});
}
function refresh(initial=false){
  const q=$('search').value.trim().normalize().toLowerCase();
  visibleRows=data.items.filter(r=>(state.tier==='all' || r.tier===state.tier) &&
    (!$('category').value || r.category===$('category').value) &&
    (!$('obtain').value || r.obtain===$('obtain').value) &&
    (!$('itemTheme').value || r.theme===$('itemTheme').value) &&
    r.nameKo.normalize().toLowerCase().includes(q)).sort(order);
  $('count').textContent=visibleRows.length.toLocaleString('ko-KR')+'종';
  document.querySelectorAll('[data-tier]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tier===state.tier));
  const target=visibleRows.find(r=>r===state.row || (initial && r.id==='handcrafted:oak_fancy_bed')) || visibleRows[0];
  $('entries').style.height=(visibleRows.length*rowHeight)+'px';
  $('list').scrollTop=Math.max(0,visibleRows.indexOf(target)*rowHeight-$('list').clientHeight/3);
  if(target!==state.row || !current)selectRow(target);
  drawEntries(true);
}
function connect(){

  for(const [id,label] of Object.entries(themeNames))$('itemTheme').add(new Option(label,id));
  for(const [id,label] of Object.entries(data.categories))$('category').add(new Option(label,id));
  document.querySelectorAll('[data-tier]').forEach(b=>b.onclick=()=>{state.tier=b.dataset.tier;refresh();});
  for(const id of ['category','itemTheme','obtain','sort'])$(id).onchange=()=>refresh();
  $('search').oninput=()=>refresh();
  $('reset-filters').onclick=()=>{
    state.tier='all';
    for(const id of ['search','category','itemTheme','obtain'])$(id).value='';
    $('sort').value='name';refresh();
  };
  $('library-toggle').onclick=()=>setLibrary($('library-toggle').getAttribute('aria-expanded')!=='true');
  compactLibrary.addEventListener('change',()=>setLibrary(!compactLibrary.matches));
  setLibrary(!compactLibrary.matches);
  const list=$('list');
  list.onscroll=()=>drawEntries();
  new ResizeObserver(()=>drawEntries()).observe(list);
  list.onclick=e=>{
    const b=e.target.closest('button[data-id]');if(!b)return;
    selectRow(visibleRows.find(r=>r.id===b.dataset.id),b);
    if(compactLibrary.matches){
      setLibrary(false);$('name').focus({preventScroll:true});
    }
  };
  list.onkeydown=e=>{
    const step={ArrowDown:1,ArrowUp:-1,Home:-Infinity,End:Infinity}[e.key];
    if(step===undefined || !e.target.dataset.id)return;
    e.preventDefault();
    const i=Math.max(0,Math.min(visibleRows.length-1,visibleRows.findIndex(r=>r.id===e.target.dataset.id)+step));
    if(i*rowHeight<list.scrollTop)list.scrollTop=i*rowHeight;
    if((i+1)*rowHeight>list.scrollTop+list.clientHeight)list.scrollTop=(i+1)*rowHeight-list.clientHeight;
    drawEntries();$('entries').querySelector('[data-id="'+CSS.escape(visibleRows[i].id)+'"]').focus();
  };
  $('view').onchange=resetPose;
  $('theme').onchange=()=>{$('stage').dataset.theme=$('theme').value;dirty=true;};
  for(const key of ['turn','grid','wire'])$(key).onclick=()=>{
    state[key]=!state[key];$(key).setAttribute('aria-pressed',state[key]);dirty=true;
    $('scaleLabel').hidden=!state.grid || state.view==='gui';
  };
  let drag=null;
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,pan:e.shiftKey || e.button===2};
  };
  canvas.onpointermove=e=>{
    if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(drag.pan){state.pan[0]+=2*dx/canvas.clientWidth;state.pan[1]-=2*dy/canvas.clientHeight;}
    else{state.yaw+=dx*.5;state.pitch=Math.max(-90,Math.min(90,state.pitch+dy*.45));}
    drag.x=e.clientX;drag.y=e.clientY;dirty=true;
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,-8],ArrowDown:[0,8]}[e.key];
    if(!delta)return;
    e.preventDefault();state.yaw+=delta[0];state.pitch=Math.max(-90,Math.min(90,state.pitch+delta[1]));dirty=true;
  };
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();const units=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
    state.zoom=Math.max(.22,Math.min(6,state.zoom*Math.exp(-e.deltaY*units*.0015)));dirty=true;
  },{passive:false});
  new ResizeObserver(()=>{dirty=true;}).observe(canvas);
}
function start(){
  if(!gl)throw Error('이 브라우저에서 WebGL을 사용할 수 없습니다.');
  surface=program(texturedVertex,texturedFragment,['pos','uv','shade'],
                  ['mvp','gridSize','framePx','current','next','blend','translucent']);
  lines=program(lineVertex,lineFragment,['pos'],['mvp','color']);
  const segments=[];for(let i=-128;i<=128;i+=16)segments.push(i,0,-128,i,0,128,-128,0,i,128,0,i);
  floor=buffer(segments,3);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  connect();refresh(true);
  let last=0;
  function tick(now){
    const dt=Math.min(100,now-last);last=now;
    if(state.turn && current){state.yaw=(state.yaw+dt*.022)%360;dirty=true;}
    const ticks=now/50;
    if(Math.floor(state.ticks)!==Math.floor(ticks) && current?.groups.some(b=>textures.get(b.ref)?.count>1))dirty=true;
    state.ticks=ticks;if(dirty){render();dirty=false;}
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
try{start();}catch(error){notify(error.message);console.error(error);}
