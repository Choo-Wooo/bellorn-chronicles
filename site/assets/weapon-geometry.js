'use strict';
// Shared by the weapon gallery and the character equipment preview.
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
async function decodeModel(target) {
  const bytes=Uint8Array.from(atob(data.models[target]),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
}
function binding(ref,vars) { while(ref.startsWith('#')) ref=vars[ref.slice(1)]; return ref; }
function meshFor(model) {
  const groups=new Map(), edges=[], bounds=[];
  for (const e of model.elements) {
    const matrix=elementMatrix(e.rotation);
    const vertices=Array.from({length:8},(_,bits)=>point(matrix,
      [4,2,1].map((bit,i)=>(bits & bit ? e.to : e.from)[i])).map(x=>x-8));
    bounds.push(...vertices);
    const traced=new Set();
    for (const [dir,face] of Object.entries(e.faces)) {
      const ref=binding(face.texture,model.textures);
      if (!groups.has(ref)) groups.set(ref,{values:[],faces:[]});
      const group=groups.get(ref);
      const [u,v,U,V]=face.uv || defaultUV(dir,e.from,e.to);
      const uv=[[u,v],[u,V],[U,V],[U,v]];
      const ids=corners[dir];
      const center=vertices[ids[0]].map((v,i)=>(v+vertices[ids[2]][i])/2);
      group.faces.push({center,first:group.values.length/6});
      for (const k of [0,1,2,0,2,3]) {
        const tex=uv[(k+(face.rotation || 0)/90)%4];
        group.values.push(...vertices[ids[k]],tex[0]/16,tex[1]/16,
                             e.shade===false ? 1 : shade[dir]);
      }
      for (let k=0;k<4;k++) {
        const a=ids[k], b=ids[(k+1)%4], key=Math.min(a,b)*8+Math.max(a,b);
        if (!traced.has(key)) { traced.add(key); edges.push(...vertices[a],...vertices[b]); }
      }
    }
  }
  // Some bows are authored along Z, with the string and limbs in the YZ plane.
  const span=axis=>{
    let lo=Infinity,hi=-Infinity;
    for(const v of bounds){lo=Math.min(lo,v[axis]);hi=Math.max(hi,v[axis]);}
    return hi-lo;
  };
  return {display:model.display,bounds,sideFacing:span(0)<span(2)*.45,groups:[...groups].map(([ref,{values,faces}])=>({ref,faces,...buffer(values,6)})),
          edges:buffer(edges,3)};
}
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
  vec2 local=clamp(texUV,0.5/framePx,1.0-0.5/framePx);
  vec4 a=texture2D(atlas,(current+local)/gridSize);
  vec4 b=texture2D(atlas,(next+local)/gridSize);
  // Interpolate premultiplied samples so invisible texels cannot introduce black fringes.
  vec4 color=mix(a,b,blend);
  if(color.a<=0.0 || (color.a<1.0)!=translucent) discard;
  gl_FragColor=vec4((color.rgb/color.a)*light,color.a);
}`;
const lineVertex='attribute vec3 pos; uniform mat4 mvp; void main(){gl_Position=mvp*vec4(pos,1.0);}';
const lineFragment='precision mediump float; uniform vec3 color; void main(){gl_FragColor=vec4(color,1.0);}';
let surface,lines,floor,axisLines;
const textures=new Map(), meshes=new Map();
let wantedMeshes=new Set(), wantedTextures=new Set();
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
async function loadTexture([ref,spec]) {
  const img=new Image(); img.src='data:image/png;base64,'+data.images[spec.image]; await img.decode();
  if(!wantedTextures.has(ref)||textures.has(ref)) return;
  const seq=timeline(spec);
  let pixels=img, cols=1, rows=1;
  if (seq.count>1) {
    // A 120-frame vertical strip may exceed a GPU's maximum texture height.
    const srcCols=img.width/seq.w;
    cols=Math.ceil(Math.sqrt(seq.count*seq.h/seq.w)); rows=Math.ceil(seq.count/cols);
    pixels=document.createElement('canvas'); pixels.width=cols*seq.w; pixels.height=rows*seq.h;
    const ctx=pixels.getContext('2d');
    for(let i=0;i<seq.count;i++) ctx.drawImage(img,i%srcCols*seq.w,Math.floor(i/srcCols)*seq.h,
      seq.w,seq.h,i%cols*seq.w,Math.floor(i/cols)*seq.h,seq.w,seq.h);
  }
  const handle=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,handle);
  for(const dir of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,dir,gl.CLAMP_TO_EDGE);
  for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,filter,gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  // A cutout texture only needs the depth-writing pass. Interpolated cutouts can fade.
  let plane=pixels;
  if(plane===img){
    plane=document.createElement('canvas'); plane.width=img.width; plane.height=img.height;
    plane.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0);
  }
  const rgba=plane.getContext('2d').getImageData(0,0,plane.width,plane.height).data;
  let soft=false;
  for(let i=3;i<rgba.length;i+=4) {
    if(rgba[i]<255 && (rgba[i]>0 || seq.interpolate)){soft=true;break;}
  }
  textures.set(ref,{...seq,handle,cols,rows,soft});
}
function frameAt(seq,time) {
  const tick=time%seq.ticks, i=seq.steps.findIndex(s=>s.end>tick);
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
function bindSurface(batch) {
  gl.bindBuffer(gl.ARRAY_BUFFER,batch.handle);
  attribute(surface.pos,3,6,0); attribute(surface.uv,2,6,3); attribute(surface.shade,1,6,5);
  mapTexture(textures.get(batch.ref),state.ticks);
}
function drawModels(instances) {
  gl.useProgram(surface.id);gl.uniform1i(surface.translucent,0);
  const layers=[];
  function place(instance){
    gl.frontFace(instance.winding);
    gl.uniformMatrix4fv(surface.mvp,false,instance.matrix);
  }
  for(const instance of instances){
    place(instance);
    const {mesh,matrix}=instance;
    for(const batch of mesh.groups){
      bindSurface(batch);
      gl.drawArrays(gl.TRIANGLES,0,batch.count);
      if(textures.get(batch.ref).soft)for(const {center,first} of batch.faces){
        const depth=matrix[2]*center[0]+matrix[6]*center[1]+matrix[10]*center[2]+matrix[14];
        layers.push({instance,batch,first,depth});
      }
    }
  }
  if(layers.length){
    // All opaque objects occlude rear effects. Composite soft faces across comparison slots.
    layers.sort((a,b)=>b.depth-a.depth);
    gl.enable(gl.BLEND);gl.depthMask(false);gl.uniform1i(surface.translucent,1);
    let placed,bound;
    for(const {instance,batch,first} of layers){
      if(placed!==instance){place(instance);placed=instance;}
      if(bound!==batch){bindSurface(batch);bound=batch;}
      gl.drawArrays(gl.TRIANGLES,first,6);
    }
    gl.depthMask(true);gl.disable(gl.BLEND);
  }
  for (const loc of [surface.pos,surface.uv,surface.shade]) gl.disableVertexAttribArray(loc);
}
