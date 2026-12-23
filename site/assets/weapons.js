
'use strict';
const data = WEAPON_CATALOG;
const $ = id => document.getElementById(id);
const canvas = $('scene');
const gl=canvas.getContext('webgl',{alpha:true,antialias:!window.buildingIcons,depth:true,premultipliedAlpha:true});
const state={slot:data.slots.find(s=>s.cmd===2103) || data.slots[0],pose:0,compare:false,
  turn:false,grid:true,wire:false,play:true,speed:1,loop:false,view:'free',
  yaw:-14,pitch:12,zoom:1,pan:[0,0],ticks:0,drawTicks:0};
let layout, dirty=true, ready=false;
function currentSlots() {
  if(state.compare) return data.slots.filter(s=>s.collection==='server' && s.job===state.slot.job);
  return state.pin && state.pin!==state.slot ? [state.pin,state.slot] : [state.slot];
}
const targetOf=slot=>slot.targets[state.pose] || slot.targets[0];
function placement(slot,mesh,target) {
  if (state.view!=='free') return displayMatrix(mesh.display[state.view]);
  // Nongko's blocking models express the gesture entirely in the hand display transform.
  if(slot.poses.some(p=>p.target===target && p.gesture==='blocking')) {
    const base=meshes.get(slot.targets[0]).display.firstperson_righthand?.rotation || [0,0,0];
    const raised=mesh.display.firstperson_righthand?.rotation || [0,0,0];
    return compose(rot('z',-24),rot('z',-base[2]),rot('y',-base[1]),rot('x',-base[0]),
                   displayMatrix({rotation:raised}));
  }
  if (slot.category==='활' && slot.collection==='server') return compose(rot('z',58),rot('x',82));
  if(slot.upgraded && slot.category==='활' && meshes.get(slot.targets[0]).sideFacing)
    return compose(rot('z',-24),rot('y',-90));
  return rot('z',-24);
}
function measure() {
  const slots=currentSlots();
  const min=[Infinity,Infinity,Infinity], max=neg(min);
  for (const slot of slots) for (const target of slot.targets) {
    const mesh=meshes.get(target), transform=placement(slot,mesh,target);
    for (const p of mesh.bounds) {
      const v=point(transform,p);
      for (let k=0;k<3;k++) { min[k]=Math.min(min[k],v[k]); max[k]=Math.max(max[k],v[k]); }
    }
  }
  // Preserve the shared item origin and the authored translations in display views.
  const center=state.view==='free' ? min.map((v,i)=>(v+max[i])/2) : [0,0,0];
  const extent=max.map((v,i)=>Math.max(v-center[i],center[i]-min[i]));
  layout={slots,center,extent,bottom:min[1]-center[1]-.65};
  dirty=true;
}
function resetCamera() {
  [state.yaw,state.pitch]=state.view==='free' ? (state.slot.initialOrbit || [-14,12]) : [0,0];
  state.pan=[0,0]; state.zoom=1; dirty=true;
}
function render() {
  const dpr=Math.min(window.devicePixelRatio || 1,2);
  const w=Math.max(1,Math.round(canvas.clientWidth*dpr)), h=Math.max(1,Math.round(canvas.clientHeight*dpr));
  if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
  gl.viewport(0,0,w,h); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  const {slots,center,extent,bottom}=layout;
  const aspect=w/h, count=slots.length;
  const width=Math.max(2,Math.hypot(extent[0],extent[2]));
  const height=Math.max(2,extent[1]+.2*extent[2]);
  const span=Math.max(height*1.35,width*count*1.18/aspect)/state.zoom;
  const proj=scale(1/(span*aspect),1/span,-1/500);
  const scene=compose(proj,move(state.pan[0]*span*aspect,state.pan[1]*span,0));
  const orbit=compose(rot('x',state.pitch),rot('y',state.yaw));
  if (state.grid) {
    const unit=Math.max(1,height/5);
    const base=compose(scene,orbit,move(0,bottom,0),scale(unit,unit,unit));
    const light=$('theme').value==='light';
    drawLines(floor,base,light ? [.65,.65,.62] : [.22,.23,.24]);
    const colors=[[.57,.32,.28],[.34,.52,.38],[.33,.44,.58]];
    axisLines.forEach((axis,i)=>drawLines(axis,base,colors[i]));
  }
  const instances=slots.map((slot,i)=>{
    const mesh=meshes.get(targetOf(slot));
    const lane=(2*i+1-count)*span*aspect/count;
    const matrix=compose(scene,move(lane,0,0),orbit,move(...neg(center)),placement(slot,mesh,targetOf(slot)));
    const ds=mesh.display[state.view]?.scale || [1,1,1];
    return {mesh,matrix,winding:ds[0]*ds[1]*ds[2]<0 ? gl.CW : gl.CCW};
  });
  if(state.wire){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);}
  drawModels(instances);
  if(state.wire){
    gl.disable(gl.POLYGON_OFFSET_FILL);
    for(const {mesh,matrix} of instances)drawLines(mesh.edges,matrix,[1,.76,.39]);
  }
}
function el(tag,content,className) {
  const node=document.createElement(tag);
  if(content!==undefined) node.textContent=content;
  if(className) node.className=className;
  return node;
}
function pressed(id,value) { $(id).setAttribute('aria-pressed',String(value)); }
let kind='', profession='';
const byId=new Map(data.slots.map(s=>[s.slot,s]));
const buttons=new Map(), searchText=new Map();
for(const s of data.slots) {
  const r=s.rpg || {};
  searchText.set(s,[s.name,s.category,data.jobs[s.job],...s.classes.map(c=>c.name),s.conversionBadge,
    ...(r.statTags||[]),r.sig?.name,r.sig?.text,r.passive?.name,r.passive?.text,
    r.enchant?.fixed?.ko,r.enchant?.fixed?.tag,r.enchant?.fixed?.text,...(r.enchant?.randomRecommended||[]).map(e=>e.ko+' '+e.cat+' '+e.desc)].join(' ').toLocaleLowerCase());
}
const koOrder=new Intl.Collator('ko');
function listWeapons(selectFirst=false) {
  const query=$('search').value.trim().toLocaleLowerCase(), list=$('list');
  const rows=data.slots.filter(s=>
    (!profession || s.classes.some(c=>c.id===profession)) &&
    (!$('grade').value || $('grade').value===s.grade) && (!kind || kind===s.category) &&
    (!$('job').value || $('job').value===s.job) &&
    (!query || searchText.get(s).includes(query)));
  const nameOrder=(a,b)=>koOrder.compare(a.name,b.name) || a.slot.localeCompare(b.slot);
  const sorts={grade:(a,b)=>'SAB'.indexOf(a.grade)-'SAB'.indexOf(b.grade) || nameOrder(a,b),
    name:nameOrder};
  rows.sort(sorts[$('sort').value]);
  const fragment=document.createDocumentFragment();
  for(const s of rows) {
    let button=buttons.get(s);
    if(!button) {
      button=listButton(s);
      buttons.set(s,button);
    }
    if(button.dataset.profession!==profession){
      button.dataset.profession=profession;
      button.querySelector('.equipment').replaceChildren(...equipmentChips(s));
    }
    button.setAttribute('aria-current',String(s===state.slot));
    fragment.append(button);
  }
  list.replaceChildren(fragment);
  if(!rows.length) list.append(el('p','검색 결과가 없습니다.','empty'));
  $('count').textContent=rows.length+' / '+data.slots.length+'종';
  $('breakdown').replaceChildren(...['S','A','B'].map(grade=>{
    const count=rows.filter(s=>s.grade===grade).length;
    const percent=rows.length ? Math.round(100*count/rows.length) : 0;
    return el('span',grade+' '+count+' ('+percent+'%)');
  }));
  $('work').hidden=$('detail').hidden=!rows.length;
  for(const b of $('professions').children)b.setAttribute('aria-pressed',String(b.dataset.profession===profession));
  for(const b of $('kinds').children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));
  if(selectFirst && rows.length && !rows.includes(state.slot)) selectWeapon(rows[0]);
  else if(selectFirst && rows.length) updateInfo();
}
function thumbnail(slot) {
  const img=el('img');
  img.alt=''; img.width=64; img.height=64; img.src=slot.icon;
  return img;
}
function equipmentChips(s,detail=false) {
  const grants=s.classes.filter(c=>!profession || c.id===profession);
  const labels=grants.map(c=>detail ? [c.name,c.hand,c.note===s.conversionBadge?'':c.note].filter(Boolean).join(' · ') : c.hand);
  const chips=[...new Set(labels)].map(label=>el('span',label,'chip hand'));
  if(!chips.length)chips.push(el('span','전직 장착 대상 외','chip'));
  if(detail&&grants.some(c=>c.id==='shaman')){
    chips.push(el('span','샤먼 장비는 능력치 비교용입니다. 평타와 기술에는 블레이즈 막대 기반 홀이나 성서가 필요합니다.','chip'));
  }
  if(s.conversionBadge){
    const badge=el('span',s.conversionBadge,'chip conversion '+s.magicConversion);
    badge.title=s.conversionEffect; chips.push(badge);
  }
  const r=s.rpg;
  if(!detail && r && r.combat) {
    chips.push(el('span',weaponSummary(s,profession),'chip stat'));
    if(r.enchant?.slots>0){
      const fN=r.enchant.fixedSlots||0, rN=r.enchant.randomSlots||0;
      const label=fN>0 ? ('★ 고정 '+fN+' + ◇ 랜덤 '+rN) : ('◇ 랜덤 '+rN);
      const ec=el('span',label,'chip enc');
      ec.dataset.s=String(r.enchant.slots);
      const tips=[];
      if(r.enchant.fixed) tips.push('★ 고정(랜덤 불가): '+r.enchant.fixed.ko+' — '+r.enchant.fixed.text);
      if(r.enchant.randomRecommended?.length) tips.push('◇ 추천 랜덤('+rN+'슬롯): '+r.enchant.randomRecommended.map(e=>e.ko+' Lv.'+e.lv).join(', '));
      ec.title=tips.join('\n');
      chips.push(ec);
      if(r.enchant.fixed){
        const fc=el('span','★ '+r.enchant.fixed.ko,'chip fixed-enc');
        fc.title='고정 전용 커스텀 인챈트 (랜덤 획득 불가): '+r.enchant.fixed.text;
        chips.push(fc);
      }
    }
    if(r.sig){
      const sc=el('span','✦ '+r.sig.name,'chip sig');
      sc.title=r.sig.text; chips.push(sc);
    } else if(r.passive){
      const pc=el('span','◇ '+r.passive.name,'chip passive');
      pc.title=r.passive.text; chips.push(pc);
    }
  }

  return chips;
}
function roman(n){return ['','I','II','III','IV','V'][n]||String(n);}
function renderRpgSpec(s) {
  const box=$('rpgSpec'); box.replaceChildren();
  const r=s.rpg; if(!r) return;
  if(!r.combat){
    const card=el('div',undefined,'rpg-card');
    card.append(el('div','생활 · 연출 전용 (비전투)','rpg-head'),el('p','생활과 연출에 사용하는 장비입니다. 전투 강화 대상에서 제외됩니다.'+(s.grade==='S'?' 확정 강화 없음.':''),'rpg-note'));
    box.append(card); return;
  }
  const activeVar=weaponVariants(s,profession)[0];
  box.append(forgePanel({type:'weapon',grade:s.grade,slot:s,profession,fixed:r.enchant?.fixed?.ko}));
  // 2. Special / Signature Effects Card
  if(r.sig || r.passive){
    const efCard=el('div',undefined,'rpg-card'+(r.sig?' sig-card':''));
    if(r.sig){
      const sh=el('div',undefined,'rpg-head');
      sh.append(el('span','✦ 서명 효과 · '+r.sig.name),el('span',(r.sig.lite?'A 쇼피스':'S 고유')+(r.sig.scaling?' · '+r.sig.scaling:''),'rpg-sub'));
      efCard.append(sh,el('p',r.sig.text,'rpg-text'));
      if(r.sig.visual) efCard.append(el('p','연출: '+r.sig.visual,'rpg-note'));
    }
    if(r.passive){
      const ph=el('div',undefined,'rpg-head');
      if(r.sig) ph.style.marginTop='7px';
      ph.append(el('span','◇ 무기군 고유 · '+r.passive.name),el('span','상시 패시브','rpg-sub'));
      efCard.append(ph,el('p',r.passive.text,'rpg-text'));
    }
    box.append(efCard);
  }

  // 3. Enchant Slots Card (Fixed Exclusive + Random Rerollable)
  const encCard=el('div',undefined,'rpg-card');
  const eh=el('div',undefined,'rpg-head');
  const fN=r.enchant?.fixedSlots || 0, rN=r.enchant?.randomSlots || 0, slotsN=r.enchant?.slots || 0;
  const splitLabel=(fN>0 ? '★고정 '+fN+' + ' : '')+'◇랜덤 '+rN+' (총 '+slotsN+'슬롯)';
  eh.append(el('span','인챈트 슬롯 ('+s.grade+'등급)'),el('span',splitLabel,'enc-sockets'));
  encCard.append(eh);
  if(r.enchant?.fixed){
    const fx=r.enchant.fixed, fbox=el('div',undefined,'enc-fixed-box'), fh=el('div',undefined,'enc-fixed-head');
    const fAt=r.enchant?.unlock?.fixedAt; fh.append(el('span','★ 고정 · '+fx.ko),el('span',(fAt?'+'+fAt+'강 개방 · ':'')+fx.tag+' · 랜덤 불가','enc-fixed-badge'));
    fbox.append(fh,el('p',fx.text,'enc-fixed-text'));
    encCard.append(fbox);
  }
  const rhead=el('div',undefined,'enc-rand-head');
  const rAt=(r.enchant?.unlock?.randomAt||[]).map(n=>'+'+n+'강').join('·'); rhead.append(el('span','◇ 랜덤 부여 슬롯 ×'+rN+(rAt?' ('+rAt+' 해금)':'')),el('span','최대 Lv.'+roman(r.enchant?.maxLv||0)));
  encCard.append(rhead);
  const rec=(activeVar && activeVar.enchants?.length) ? activeVar.enchants : (r.enchant?.randomRecommended || []);
  if(rec.length){
    const ul=el('ul',undefined,'enc-list');
    for(const e of rec){
      const li=el('li');
      li.append(el('span',e.cat,'enc-cat'),el('span',e.ko+' '+roman(e.lv),'enc-name'),el('span',e.desc,'enc-desc'));
      ul.append(li);
    }
    encCard.append(ul);
  }
  if(!activeVar && r.variants?.length>1){
    const uniq=[...new Set(r.variants.map(v=>v.class+'('+v.stat+')'))];
    encCard.append(el('p','직업별 스탯 변형: '+uniq.join(' · '),'rpg-note'));
  }
  box.append(encCard);
}
function listButton(s) {
  const btn=el('button',undefined,'entry'),grade=el('span',s.grade,'badge');
  grade.dataset.g=s.grade;btn.dataset.slot=s.slot;
  const caption=s.category;
  btn.title=s.name+' · '+caption;
  btn.append(el('span',s.name,'title'),el('small',caption),grade,el('span',undefined,'equipment'));
  btn.classList.add('has-icon');
  btn.prepend(thumbnail(s));
  return btn;
}
function selectWeapon(slot) {
  const previous=state.slot;
  state.slot=slot; state.pose=0; state.loop=false; state.ticks=0; state.drawTicks=0;
  if(slot.collection!=='server') state.compare=false;
  if(!state.compare || previous.job!==slot.job) resetCamera();
  for(const btn of $('list').querySelectorAll('.entry[aria-current=true]')) btn.setAttribute('aria-current','false');
  $('list').querySelector('[data-slot="'+CSS.escape(slot.slot)+'"]')?.setAttribute('aria-current','true');
  updateInfo();
  return activate();
}
let poseSlot, statsSlot, statsProfession;
function updateInfo() {
  const s=state.slot, server=s.collection==='server', pose=s.poses[state.pose] || s.poses[0];
  $('category').textContent=s.category+' · '+s.grade+'등급';
  $('name').textContent=state.compare?data.jobs[s.job]+' 티어 비교':s.name;
  $('detailIcon').src=s.icon;
  const link=$('cp-weapon-link'),base='cp-calculator.html?weapon='+encodeURIComponent(s.slot);
  link.href=base;
  link.onclick=()=>{link.href=base+'&level='+($('detail').querySelector('.forge-panel input[type=range]')?.value||0);};
  $('equipment').replaceChildren(...equipmentChips(s,true));
  if(s!==statsSlot||profession!==statsProfession){statsSlot=s;statsProfession=profession;renderRpgSpec(s);}
  $('poses').hidden=s.poses.length<2;
  if(poseSlot!==s) {
    poseSlot=s;
    $('poseButtons').replaceChildren(...s.poses.map((p,i)=>{
      const b=el('button',p.label || '기본'); b.dataset.pose=i; return b;
    }));
  }
  $('compare').hidden=!server;
  $('pin').textContent=state.pin?'비교 고정 해제':'비교 기준 고정'; pressed('pin',!!state.pin);
  $('pin').title=state.pin?'비교 기준 · '+state.pin.name:'현재 무기를 고정한 뒤 비교할 무기를 선택하세요';
  $('labels').replaceChildren();
  if(state.compare || state.pin) for(const slot of currentSlots()) {
    const label=el('span'); label.append(thumbnail(slot),el('b',(state.compare?'Lv.'+slot.level+' · ':'')+slot.name,'caption')); $('labels').append(label);
  }
  for(const key of ['compare','grid','wire','turn','loop','play']) pressed(key,state[key]);
  $('play').textContent=state.play?'일시정지':'재생';
  document.querySelectorAll('[data-pose]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.pose===state.pose)));
  dirty=true;
}
function connect() {

  $('job').add(new Option('전체 추천 직업',''));
  for(const [key,label] of Object.entries({'':'전체',...data.classes})){
    const b=el('button',label); b.dataset.profession=key;
    b.onclick=()=>{profession=key;listWeapons(true);}; $('professions').append(b);
  }
  for(const [key,label] of Object.entries(data.jobs)) $('job').add(new Option(label,key));
  for(const name of ['',...data.categories]){
    const b=el('button',name || '전체 무기군'); b.dataset.kind=name;
    b.onclick=()=>{kind=name;listWeapons(true);}; $('kinds').append(b);
  }
  for(const id of ['grade','job','sort']) $(id).onchange=()=>listWeapons(true);
  $('search').oninput=()=>listWeapons(true);
  $('pin').onclick=()=>{state.pin=state.pin?null:state.slot;state.compare=false;resetCamera();updateInfo();activate();};
  $('list').onclick=e=>{const b=e.target.closest('[data-slot]');if(b) selectWeapon(byId.get(b.dataset.slot));};
  listWeapons(); updateInfo();
  for(const key of ['grid','wire','turn','loop','play','compare']) $(key).onclick=()=>{
    state[key]=!state[key];
    if(key==='compare') { state.pin=null;resetCamera();activate(); }
    if(key==='loop') {state.drawTicks=0;state.pose=0;if(state.loop) state.play=true;}
    updateInfo();
  };
  $('theme').onchange=()=>{ $('stage').dataset.theme=$('theme').value; dirty=true; };
  $('view').onchange=()=>{ state.view=$('view').value; state.turn=false; resetCamera(); if(ready) measure(); updateInfo(); };
  $('reset').onclick=()=>{state.turn=false;resetCamera();updateInfo();};
  $('speed').onchange=()=>{state.speed=Number($('speed').value);};
  $('poseButtons').onclick=e=>{
    const b=e.target.closest('[data-pose]'); if(!b) return;
    state.loop=false; state.pose=+b.dataset.pose; updateInfo();
  };
  let drag=null;
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(drag || ![0,2].includes(e.button)) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button===2 || e.shiftKey};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId) return;
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
    if(drag.pan || e.shiftKey) {
      state.pan[0]+=2*dx/canvas.clientWidth; state.pan[1]-=2*dy/canvas.clientHeight;
    } else {
      state.yaw+=dx*.45; state.pitch=Math.max(-89.5,Math.min(89.5,state.pitch+dy*.45));
    }
    drag.x=e.clientX;drag.y=e.clientY;dirty=true;
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    const units=e.deltaMode===1 ? 16 : e.deltaMode===2 ? canvas.clientHeight : 1;
    state.zoom=Math.min(6,Math.max(.2,state.zoom*Math.exp(-e.deltaY*units*.0015)));dirty=true;
  },{passive:false});
  new ResizeObserver(()=>{dirty=true;}).observe(canvas);
}
// Decode only the selected weapons. Reuse pending loads during rapid list navigation.
const pendingMeshes=new Map(),pendingTextures=new Map();
let revision=0;
function cached(cache,pending,key,create) {
  if(cache.has(key)) {
    const value=cache.get(key);cache.delete(key);cache.set(key,value);
    return Promise.resolve();
  }
  if(!pending.has(key)) pending.set(key,create().finally(()=>pending.delete(key)));
  return pending.get(key);
}
function trimCache(cache,limit,keep,dispose) {
  for(const [key,value] of cache) {
    if(cache.size<=limit) break;
    if(!keep.has(key)){dispose(value);cache.delete(key);}
  }
}
async function activate() {
  const id=++revision;
  ready=false; $('alert').hidden=true;$('loading').hidden=false;
  const targets=new Set(currentSlots().flatMap(s=>s.targets));
  const refs=new Set(currentSlots().flatMap(s=>s.poses.flatMap(p=>p.materials)));
  wantedMeshes=targets;wantedTextures=refs;
  try {
    await Promise.all([
      ...Array.from(targets,key=>cached(meshes,pendingMeshes,key,async()=>{
        const model=await decodeModel(key);
        if(wantedMeshes.has(key)) meshes.set(key,meshFor(model));
      })),
      ...Array.from(refs,key=>cached(textures,pendingTextures,key,()=>loadTexture([key,data.textures[key]])))
    ]);
    if(id!==revision) return;
    trimCache(meshes,16,targets,mesh=>{
      for(const b of [...mesh.groups,mesh.edges]) gl.deleteBuffer(b.handle);
    });
    trimCache(textures,40,refs,t=>gl.deleteTexture(t.handle));
    measure();render();dirty=false;ready=true;
    $('loading').hidden=true;
  } catch(error) {
    if(id===revision){$('loading').hidden=true;console.error(error);showError('모델을 열 수 없습니다. '+error.message);}
  }
}
let lastTime;
function tick(now) {
  const dt=lastTime===undefined ? 0 : (now-lastTime)/1000; lastTime=now;
  if(!ready){requestAnimationFrame(tick);return;}
  if(state.turn){state.yaw=(state.yaw+dt*22)%360;dirty=true;}
  if(state.play) {
    const before=state.ticks; state.ticks+=dt*20*state.speed;
    const step=Math.floor(before)!==Math.floor(state.ticks);
    if(layout.slots.some(s=>meshes.get(targetOf(s)).groups.some(g=>{
      const t=textures.get(g.ref);return t.count>1 && (step || t.interpolate);
    }))) dirty=true;
    if(state.loop) {
      state.drawTicks+=dt*20*state.speed;
      const pose=Math.floor(state.drawTicks/9)%state.slot.poses.length;
      if(pose!==state.pose) {state.pose=pose;updateInfo();}
    }
  }
  if(dirty){render();dirty=false;}
  requestAnimationFrame(tick);
}
function showError(message){$('alert').textContent=message;$('alert').hidden=false;}
function initRenderer() {
  if(!gl) throw Error('이 브라우저에서 WebGL을 사용할 수 없습니다.');
  surface=program(texturedVertex,texturedFragment,['pos','uv','shade'],['mvp','gridSize','framePx','current','next','blend','translucent']);
  lines=program(lineVertex,lineFragment,['pos'],['mvp','color']);
  const segments=[];
  for(let i=-16;i<=16;i++) segments.push(i,0,-16,i,0,16,-16,0,i,16,0,i);
  floor=buffer(segments,3);
  axisLines=[[3,0,0],[0,2,0],[0,0,3]].map(tip=>buffer([0,.008,0,...tip],3));
  gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.CULL_FACE);gl.clearColor(0,0,0,0);
}
async function start() {
  initRenderer(); connect(); await activate();
  requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange',()=>{lastTime=undefined;});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();showError('그래픽 연결이 끊겼습니다. 연결을 복구하는 중입니다.');});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
if(!window.buildingIcons) start().catch(error=>{console.error(error);showError('3D 모델을 열 수 없습니다. '+error.message);});
