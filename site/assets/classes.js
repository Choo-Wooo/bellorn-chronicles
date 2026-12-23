'use strict';
const byId=id=>document.getElementById(id);
const player=byId('player'), sample=byId('sample'), classes=GUIDE.classes;
let selectedClass, selectedMedia, series=[], activeChapter=-1, lastStage='', currentSound=null, frame=0;
let trackUrls=[], captionsOn=true;
player.controls=false;
const time=t=>Math.floor(Math.max(t,0)/60)+':'+String(Math.floor(Math.max(t,0)%60)).padStart(2,'0');
function node(tag, label, cls){
  const el=document.createElement(tag);
  if(label!==undefined)el.textContent=label;
  if(cls)el.className=cls;
  return el;
}
function image(src){const img=node('img');img.src=src;img.alt='';return img;}
function button(label,fn,cls){const el=node('button',label,cls);el.type='button';el.addEventListener('click',fn);return el;}
const labelFor=i=>i===0?'전체 소개':i===1?'기본 공격':i===2?'패시브':i===7?'궁극기':'스킬 '+(i-2);
function showError(error){
  if(error.name!=='AbortError'){byId('heard').textContent='재생 오류 · '+error.message;console.error(error);}
}
function stopSample(){
  sample.pause();currentSound=null;
  document.querySelectorAll('.sounds .on').forEach(el=>{el.classList.remove('on');el.setAttribute('aria-pressed','false');});
  byId('heard').textContent='';
}
function leaveComparison(){
  byId('compareView').hidden=true;
  byId('guide').hidden=false;
  byId('compare').setAttribute('aria-expanded','false');
  byId('compare').textContent='9직업 전체 비교 보기';
}
function classSelect(index){
  leaveComparison();
  selectedClass=classes[index];
  const c=selectedClass;
  document.documentElement.style.setProperty('--a',c.accent);
  byId('classes').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  byId('family').textContent='선행 직업 '+c.family+'  /  '+c.roleBadge+'  ·  '+c.primaryStats.join(' + ');
  byId('className').textContent=c.name;
  byId('role').textContent=c.role;
  byId('cadence-rows').replaceChildren(...c.skills.map(s=>{
    const tr=node('tr');
    for(const value of [s.key+' · '+s.name,s.cooldown,s.windupTicks+'틱',s.cost,s.power??'—',s.contact])tr.append(node('td',value));
    return tr;
  }));
  byId('tip').textContent=c.tip;
  byId('buildList').replaceChildren(...c.builds.map(b=>{
    const el=node('article',undefined,'build-row');
    el.dataset.priority=b.priority;
    el.append(node('small',b.priority),node('h3',b.stat+' · '+b.label),node('p',b.text));
    return el;
  }));
  const roster=[c,...c.skills].map((m,i)=>{
    const pick=button(undefined,()=>mediaSelect(i,true),'pick');
    const icon=i?image(m.icon):node('span','▤','overview-mark');
    const text=node('span');text.append(node('small',i?labelFor(i)+(m.cooldown?' · '+m.cooldown:''):'기본 · 패시브 · 능동기'),node('strong',i?m.name:'전체 소개'));
    pick.append(icon,text,node('kbd',i?m.key.replace(' 기본','').replace(' 궁극기',''):time(c.duration)));
    pick.dataset.slot=i;
    return pick;
  });
  byId('roster').replaceChildren(...roster);
  byId('variant').value='0';
  renderSounds();
  mediaSelect(0,false);
}
function renderSounds(){
  const c=selectedClass;
  const pref=['cast','hit','impact','ultimate','cathedral','buff_activate','buff_ready','buff_consume','sprint_start'];
  if(c.id==='elementalist')pref.push('barrier','ice_break');
  for(const id of ['soundTop','soundMore'])byId(id).replaceChildren();
  for(const group of c.sfx){
    const variation=Number(byId('variant').value);
    const el=button(group.label,()=>{
      if(currentSound===el&&!sample.paused){stopSample();return;}
      stopSample();player.pause();currentSound=el;el.classList.add('on');el.setAttribute('aria-pressed','true');
      sample.src=group.variants[variation];sample.play().catch(showError);
      byId('heard').textContent=c.name+' · '+group.label+' · 변주 '+(variation+1);
    });
    el.dataset.sound=group.id;
    el.setAttribute('aria-pressed','false');
    if(!group.variants[variation]){el.disabled=true;el.title='이 효과음의 변주는 '+group.variants.length+'개입니다.';}
    byId(pref.includes(group.id)?'soundTop':'soundMore').append(el);
  }
  const max=Math.max(...c.sfx.map(g=>g.variants.length));
  for(const o of byId('variant').options)o.disabled=Number(o.value)>=max;
}
function mediaSelect(index,autoplay){
  stopSample();player.pause();
  const c=selectedClass;
  selectedMedia=index===0?c:c.skills[index-1];
  const m=selectedMedia;
  activeChapter=-1;lastStage='';
  byId('roster').querySelectorAll('button').forEach((el,i)=>el.setAttribute('aria-pressed',String(i===index)));
  byId('now').textContent=index?m.name:'전체 소개';
  const meta=byId('conditions');meta.replaceChildren();
  if(index){for(const t of m.tags)meta.append(node('span',t,'chip'));meta.append(node('p',m.help),node('p',m.conditions.join(' ')),node('p','재사용 '+m.cooldown+' · 준비 '+m.windupTicks+'틱 · 자원 '+m.cost+' · 기본 계수 '+(m.power??'—')),node('p',m.contact));}
  else meta.textContent='기본 공격부터 궁극기까지 순서대로 재생합니다.';
  for(const kind of ['mp4','webm','captions','chapters'])byId(kind).href=m[kind];
  const oldUrls=trackUrls;trackUrls=[];
  player.replaceChildren();
  for(const [ext,type] of [['mp4','video/mp4'],['webm','video/webm']]){
    const source=node('source');source.src=m[ext];source.type=type;player.append(source);
  }
  for(const [kind,field] of [['captions','captions'],['chapters','chapters']]){
    const track=node('track');
    track.kind=kind;track.label=kind==='captions'?'한국어':'단계';track.srclang='ko';
    // A local document has an opaque origin. Blob-backed tracks read the same shipped VTT offline.
    let content=TRACKS[m[field]];
    if(kind==='captions')content=content.replace(/( --> \d\d:\d\d:\d\d\.\d{3})/g,'$1 line:65% size:80% align:center');
    const url=URL.createObjectURL(new Blob([content],{type:'text/vtt;charset=utf-8'}));
    trackUrls.push(url);track.src=url;track.default=kind==='captions';player.append(track);
    track.track.mode=kind==='captions'?(captionsOn?'showing':'disabled'):'hidden';
  }
  player.poster=m.poster;player.load();
  oldUrls.forEach(url=>URL.revokeObjectURL(url));
  player.playbackRate=Number(byId('speed').value);
  series=index?[m]:c.skills;
  renderTimeline(0);
  if(autoplay)player.play().catch(showError);
}
function seek(t){
  if(player.readyState<1){player.addEventListener('loadedmetadata',()=>seek(t),{once:true});return;}
  player.currentTime=Math.max(0,Math.min(t,player.duration-.03));
  renderTimeline(player.currentTime);
}
function jump(t,label,cls,title){
  const el=button(label,()=>seek(t),cls);el.title=title||label;el.dataset.seek=t;return el;
}
function renderTimeline(t){
  if(!selectedMedia)return;
  const overview=selectedMedia===selectedClass;
  const ch=overview?Math.max(0,series.findLastIndex(s=>s.start<=t)):0;
  const m=series[ch], offset=overview?m.start:0;
  if(ch!==activeChapter){
    activeChapter=ch;lastStage='';
    const jumps=byId('jumps');jumps.replaceChildren();
    if(overview){
      const chapters=node('div',undefined,'chapter-picks');
      for(const [i,s] of series.entries()){
        const el=jump(s.start,labelFor(i+1),'chapter',s.name);
        el.classList.toggle('on',i===ch);chapters.append(el);
      }
      jumps.append(chapters);
    }
    for(const [i,s] of m.stages.entries())jumps.append(jump(offset+s.start,(i+1)+'단계 · '+s.start.toFixed(1)+'초','event-jump',time(offset+s.start)+' · '+s.text));
  }
  const at=m.stages.findIndex(s=>s.start<=t-offset+.0001&&s.end>t-offset);
  const identity=ch+'/'+at;
  if(lastStage!==identity){
    lastStage=identity;
    byId('jumps').querySelectorAll('.event-jump').forEach((el,i)=>el.classList.toggle('on',i===at));
    byId('eventText').textContent=m.name+' · '+(at>=0?m.stages[at].text:'시연 관찰');
  }
  const meter=byId('meter');meter.value=Math.round(t/selectedMedia.duration*1000);meter.style.setProperty('--played',Math.min(100,t/selectedMedia.duration*100)+'%');meter.setAttribute('aria-valuetext',time(t));
  byId('clock').textContent=time(t)+' / '+time(selectedMedia.duration);
}
function animate(){
  renderTimeline(player.currentTime);
  if(!player.paused&&!player.ended)frame=requestAnimationFrame(animate);
}
player.addEventListener('play',()=>{stopSample();cancelAnimationFrame(frame);animate();});
for(const name of ['timeupdate','seeked','loadedmetadata'])player.addEventListener(name,()=>renderTimeline(player.currentTime));
function togglePlay(){if(player.paused)player.play().catch(showError);else player.pause();}
function playState(){byId('play').textContent=player.paused?'재생':'일시정지';byId('play').setAttribute('aria-label','영상 '+byId('play').textContent);}
for(const event of ['play','pause','ended','emptied'])player.addEventListener(event,playState);
byId('play').addEventListener('click',togglePlay);
player.addEventListener('click',togglePlay);
byId('meter').addEventListener('input',e=>seek(Number(e.target.value)/1000*selectedMedia.duration));
byId('mute').addEventListener('click',()=>{player.muted=!player.muted;byId('mute').setAttribute('aria-pressed',String(player.muted));});
byId('sub').addEventListener('click',()=>{captionsOn=!captionsOn;player.textTracks[0].mode=captionsOn?'showing':'disabled';byId('sub').setAttribute('aria-pressed',String(captionsOn));});
byId('full').addEventListener('click',()=>{if(document.fullscreenElement)document.exitFullscreen().catch(showError);else player.requestFullscreen().catch(showError);});
document.addEventListener('fullscreenchange',()=>{player.controls=document.fullscreenElement===player;});
sample.addEventListener('ended',stopSample);
byId('speed').addEventListener('change',e=>{player.playbackRate=Number(e.target.value);});
byId('variant').addEventListener('change',()=>{stopSample();renderSounds();});
byId('compare').addEventListener('click',()=>{
  if(!byId('compareView').hidden){leaveComparison();return;}
  player.pause();stopSample();byId('guide').hidden=true;byId('compareView').hidden=false;
  byId('compare').setAttribute('aria-expanded','true');byId('compare').textContent='직업 시연 보기';
});
document.addEventListener('keydown',e=>{
  if(!byId('compareView').hidden||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,select,textarea,[contenteditable]'))return;
  if(/^[1-7]$/.test(e.key)){e.preventDefault();mediaSelect(Number(e.key),true);return;}
  if(e.code==='Space'&&!e.repeat&&(!e.target.closest('button,summary,a')||e.target.closest('.pick'))){e.preventDefault();player.paused?player.play().catch(showError):player.pause();}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(player.currentTime+(e.key==='ArrowLeft'?-5:5));}
});
classes.forEach((c,i)=>{
  const tab=button(undefined,()=>navigateClass(i),'class-tab');tab.style.setProperty('--class',c.accent);
  const title=node('span',c.name);title.append(node('small',c.shortRole));tab.append(image(c.skills[6].icon),title);byId('classes').append(tab);
  const cmp=button(undefined,()=>navigateClass(i),'compare-card');cmp.style.setProperty('--class',c.accent);
  cmp.append(image(c.poster),node('b',c.name+' · '+c.family),node('small',c.roleBadge+' / '+c.primaryStats.join(' + ')),node('small',c.role));
  byId('compareList').append(cmp);
});
function navigateClass(index){
  if(location.hash.slice(1)===classes[index].id){classSelect(index);return;}
  location.hash=classes[index].id;
}
function selectFromHash(){const index=classes.findIndex(c=>c.id===location.hash.slice(1));classSelect(index<0?0:index);}
window.addEventListener('hashchange',selectFromHash);selectFromHash();

