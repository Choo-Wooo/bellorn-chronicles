(() => {
  'use strict';
  const get=id=>document.getElementById(id);
  const rail=get('filmstrip'), dialog=get('film-dialog'), hero=get('hero-loop'), screen=get('dialog-screen');
  let current=null, lastIndex='', heroFiles='', muted=false, resumeHero=false;
  function hasMovie(entry){return Boolean(entry.files.mp4||entry.files.webm);}
  function sources(video,entry){
    for(const ext of ['mp4','webm']){
      if(!entry.files[ext])continue;
      const source=document.createElement('source');source.src=entry.files[ext];source.type='video/'+ext;video.append(source);
    }
  }
  function show(entry){
    current=entry.id;
    if(!dialog.open){resumeHero=!hero.paused;dialog.showModal();}
    hero.pause();
    screen.querySelector('video')?.pause();screen.replaceChildren();
    get('film-title').textContent=entry.title;
    get('film-note').textContent=[entry.subtitle,entry.description,hasMovie(entry)?'':entry.files.poster?'포스터 미리보기':'콘셉트 아트 미리보기'].filter(Boolean).join(' · ');
    if(hasMovie(entry)){
      const video=document.createElement('video');
      video.controls=true;video.playsInline=true;video.poster=entry.files.poster||entry.preview;video.muted=muted;
      sources(video,entry);screen.append(video);video.play().catch(()=>{});
    }else{
      const img=document.createElement('img');img.alt=entry.title;img.src=entry.files.poster||entry.preview;screen.append(img);
    }
    get('film-volume').hidden=!hasMovie(entry);get('film-volume').textContent=muted?'소리 켜기':'음소거';
  }
  function sync(){
    const index=window.CINEMATIC;
    const signature=JSON.stringify(index);
    if(!index||signature===lastIndex)return;
    lastIndex=signature;
    const entry=index.hero, files=JSON.stringify(entry);
    if(files!==heroFiles){
      heroFiles=files;hero.pause();hero.replaceChildren();
      get('hero-art').src=entry.files.poster||entry.preview;
      hero.hidden=true;
      if(hasMovie(entry)){
        sources(hero,entry);hero.muted=true;hero.load();
        if(!dialog.open&&!matchMedia('(prefers-reduced-motion: reduce)').matches)hero.play().catch(()=>{});
      }
      get('hero-open-label').textContent=hasMovie(entry)?'시네마틱 감상':'시네마틱 미리보기';
      get('hero-credit').textContent=hasMovie(entry)?'OFFICIAL FILM':entry.files.poster?'OFFICIAL POSTER':'CONCEPT ART';
      get('hero-toggle').hidden=!hasMovie(entry);
    }
    const pos=rail.scrollLeft;rail.replaceChildren();
    index.scenes.forEach((scene,i)=>{
      const b=document.createElement('button');b.className='film-card';b.type='button';
      const frame=document.createElement('span');frame.className='film-frame';
      const image=document.createElement('img');image.src=scene.files.poster||scene.preview;image.alt='';
      const tag=document.createElement('span');tag.className='film-number';tag.textContent='SCENE '+String(i+1).padStart(2,'0');
      const mark=document.createElement('span');mark.className='film-mark';mark.setAttribute('aria-hidden','true');mark.textContent=hasMovie(scene)?'▶':'⤢';
      frame.append(image,tag,mark);
      const title=document.createElement('strong');title.textContent=scene.title;
      const label=document.createElement('small');
      const details=[scene.subtitle,scene.activity].filter(Boolean);
      if(!hasMovie(scene))details.push(scene.files.poster?'공식 포스터':'콘셉트 보드');
      label.textContent=details.length?details.join(' · '):'시네마틱 클립';
      b.append(frame,title,label);b.onclick=()=>show(scene);rail.append(b);
    });rail.scrollLeft=pos;updateArrows();
    if(dialog.open&&current)show([entry,...index.scenes].find(s=>s.id===current)||entry);
  }
  function updateArrows(){
    get('film-prev').disabled=rail.scrollLeft<2;
    get('film-next').disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2;
  }
  for(const [id,dir] of [['film-prev',-1],['film-next',1]])get(id).onclick=()=>rail.scrollBy({left:dir*(rail.firstElementChild.offsetWidth+16),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  rail.addEventListener('scroll',updateArrows);window.addEventListener('resize',updateArrows);
  hero.addEventListener('playing',()=>{hero.hidden=false;get('hero-toggle').textContent='배경 일시정지';});
  hero.addEventListener('pause',()=>{get('hero-toggle').textContent='배경 재생';});
  get('hero-toggle').onclick=()=>hero.paused?hero.play().catch(()=>{}):hero.pause();
  get('hero-open').onclick=()=>{muted=false;show(window.CINEMATIC.hero);};
  get('film-close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dialog.close();
  });
  dialog.addEventListener('close',()=>{
    current=null;screen.querySelector('video')?.pause();screen.replaceChildren();
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    if(resumeHero)hero.play().catch(()=>{});
  });
  get('film-full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{});
  get('film-volume').onclick=()=>{muted=!muted;screen.querySelector('video').muted=muted;get('film-volume').textContent=muted?'소리 켜기':'음소거';};
  window.addEventListener('cinematicindex',sync);sync();
  // Draft tabs pick up a delivery from disk. The signed release index is immutable.
  const published=()=>Boolean(window.CINEMATIC?.fileIndex?.length);
  if(published())return;
  let reading=false;
  const poll=setInterval(()=>{
    if(published()){clearInterval(poll);return;}
    if(document.hidden||reading)return;
    reading=true;
    const s=document.createElement('script');s.src='media/cinematic/cinematic-manifest.js?t='+Date.now();
    s.onload=s.onerror=()=>{reading=false;s.remove();};document.head.append(s);
  },5000);
})();