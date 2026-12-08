'use strict';
// Minecraft ModelPart and GeckoLib quads are exported in the neutral player's pixel space.
// Each buffer retains its baked per-face UVs. Bones provide the only per-frame transform.
const WearAssets=(()=>{
  const geometry=new Map(),pictures=new Map(),pieces=new Map();
  function cached(map,key,create){
    if(!map.has(key))map.set(key,Promise.resolve().then(create).catch(error=>{map.delete(key);throw error;}));
    return map.get(key);
  }
  async function geometryFor(id){
    return cached(geometry,id,async()=>{
      const bytes=Uint8Array.from(atob(ARMOR_WEAR.meshes[id]),c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const raw=new Float32Array(await new Response(stream).arrayBuffer());
      const vertices=[],faces=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
      for(let i=0;i<raw.length;i+=20){
        const a=raw.subarray(i,i+5),b=raw.subarray(i+5,i+10),c=raw.subarray(i+10,i+15);
        const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ac=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
        const n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]],len=Math.hypot(...n)||1;
        const light=.72+.19*Math.max(0,n[1]/len)+.13*Math.max(0,n[2]/len)-.06*n[0]/len;
        faces.push({center:[0,1,2].map(k=>(a[k]+c[k])/2),first:vertices.length/6});
        for(const corner of [0,1,2,0,2,3]){
          const start=i+corner*5;
          for(let k=0;k<3;k++){min[k]=Math.min(min[k],raw[start+k]);max[k]=Math.max(max[k],raw[start+k]);}
          vertices.push(...raw.subarray(start,start+5),light);
        }
      }
      const bounds=Array.from({length:8},(_,i)=>[0,1,2].map(k=>(i&(1<<k)?max:min)[k]));
      return {batch:{...buffer(vertices,6),faces},bounds};
    });
  }
  function textureFor(id,upload){
    return cached(pictures,id,async()=>{
      const im=new Image();im.src='data:image/png;base64,'+ARMOR_WEAR.images[id];await im.decode();
      const ref='wear:'+id;upload(ref,im,true,ARMOR_WEAR.animations[id]);return ref;
    });
  }
  function load(id,upload){
    return cached(pieces,id,()=>Promise.all(ARMOR_WEAR.items[id].map(async([bone,g,t])=>{
      const [geom,ref]=await Promise.all([geometryFor(g),textureFor(t,upload)]);
      return {bone,mesh:{groups:[{...geom.batch,ref}],bounds:geom.bounds}};
    })));
  }
  return {load};
})();