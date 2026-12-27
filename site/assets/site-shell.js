(() => {
  'use strict';
  const page = document.body.dataset.page;
  const groups = [
    {id:'guide', label:'게임 가이드', links:[
      ['guide.html#combat','전투·성장 설계'], ['guide.html#life','생활·경제 가이드'],
      ['guide.html#mounts','비행 탈것'], ['guide.html#cosmetics-guide','치장·스페셜 뽑기 안내']
    ]},
    {id:'combat', label:'전투 도감', links:[
      ['classes.html','직업'], ['weapons.html','무기'], ['armor.html','방어구'], ['cp-calculator.html','CP 계산기']
    ]},
    {id:'style', label:'꾸밈 도감', links:[['cosmetics.html','치장템'],['furniture.html','가구']]}
  ];
  const file = page + '.html';
  const section = groups.find(group => group.links.some(([href]) => href.split('#')[0] === file));
  const crest = '<span class="realm-crest" aria-hidden="true"><i></i></span>';
  const brand = '<a class="realm-brand" href="index.html">'+crest+'<span>벨로른 연대기<small>BELLORN CHRONICLES</small></span></a>';
  function links(group) {
    return group.links.map(([href, label]) => '<a href="'+href+'"'+(href===file?' aria-current="page"':'')+'>'+label+'</a>').join('');
  }
  function groupMenu(group) {
    const isGuide = group.id==='guide';
    const isCurrent = section===group;
    const front = isGuide ? '<a class="realm-top" href="guide.html"'+(isCurrent?' aria-current="page"':'')+'>게임 가이드</a>' : '';
    const action = '<button class="realm-disclose'+(isGuide?' realm-caret-only':' realm-top')+'" type="button" aria-expanded="false" aria-controls="menu-'+group.id+'"'+(isGuide?' aria-label="게임 가이드 목차"':isCurrent?' aria-current="true"':'')+'>'+(isGuide?'':group.label)+'<i aria-hidden="true"></i></button>';
    return '<div class="realm-group'+(isCurrent?' realm-current':'')+'" data-group="'+group.id+'">'+front+action+'<div class="realm-drop" id="menu-'+group.id+'" hidden>'+links(group)+'</div></div>';
  }
  const nav = document.createElement('nav');
  nav.className = 'realm-nav';
  nav.setAttribute('aria-label','주 메뉴');
  const soundtrack = '<a class="realm-top" href="ost.html"'+(page==='ost'?' aria-current="page"':'')+'>사운드트랙</a>';
  const prereg = '<a class="realm-top" href="preregister.html"'+(page==='preregister'?' aria-current="page"':'')+'>사전 예약</a>';
  const downloadState = page==='download'?' aria-current="page"':'';
  const downloadAction = '<a class="realm-download" href="download.html"'+downloadState+'><span aria-hidden="true">↓</span> 다운로드</a>';
  const downloadMenu = '<a class="realm-download-menu" href="download.html"'+downloadState+'>다운로드 · 접속 방법</a>';
  nav.innerHTML = '<div class="realm-nav-in">'+brand+'<button class="realm-menu" type="button" aria-expanded="false" aria-controls="realm-links" aria-label="메뉴 열기"><i></i><i></i><i></i></button><div id="realm-links"><a class="realm-top" href="index.html"'+(page==='index'?' aria-current="page"':'')+'>홈</a>'+groups.map(groupMenu).join('')+soundtrack+prereg+downloadMenu+'</div><span class="realm-version"><i></i> JAVA 1.21.1</span>'+downloadAction+'</div>';
  document.body.prepend(nav);
  const mobile = matchMedia('(max-width:900px)');
  const menu = nav.querySelector('.realm-menu');
  let opened = null, pinned = false;
  function setGroup(group, hold=false) {
    if(opened && opened!==group) {
      opened.querySelector('.realm-drop').hidden=true;
      opened.querySelector('button').setAttribute('aria-expanded','false');
    }
    opened=group;
    pinned=hold;
    if(group) {
      group.querySelector('.realm-drop').hidden=false;
      group.querySelector('button').setAttribute('aria-expanded','true');
    }
  }
  function setMenu(show) {
    menu.setAttribute('aria-expanded',String(show));
    menu.setAttribute('aria-label',show?'메뉴 닫기':'메뉴 열기');
    nav.classList.toggle('open',show);
    setGroup(show?nav.querySelector('.realm-current'):null, show);
  }
  menu.addEventListener('click',()=>setMenu(!nav.classList.contains('open')));
  nav.querySelectorAll('.realm-group').forEach(group=>{
    const button=group.querySelector('button');
    button.addEventListener('click',()=>setGroup(opened===group && pinned?null:group,true));
    group.addEventListener('pointerenter',e=>{
      if(!mobile.matches && e.pointerType==='mouse' && opened!==group) setGroup(group);
    });
    group.addEventListener('pointerleave',()=>{
      if(!mobile.matches && !pinned && opened===group && !group.contains(document.activeElement)) setGroup(null);
    });
    group.addEventListener('focusout',e=>{
      if(!mobile.matches && e.relatedTarget && !group.contains(e.relatedTarget) && opened===group) setGroup(null);
    });
    group.addEventListener('keydown',e=>{
      if(e.key!=='ArrowDown' && e.key!=='ArrowUp') return;
      e.preventDefault();
      setGroup(group,true);
      const items=[...group.querySelectorAll('.realm-drop a')];
      const i=items.indexOf(document.activeElement);
      const next=e.key==='ArrowDown'?(i+1)%items.length:(i<=0?items.length-1:i-1);
      items[next].focus();
    });
  });
  nav.addEventListener('click',e=>{
    if(e.target.closest('a')) setMenu(false);
  });
  document.addEventListener('pointerdown',e=>{
    if(!nav.contains(e.target)) setMenu(false);
  });
  nav.addEventListener('focusout',e=>{
    if(e.relatedTarget && !nav.contains(e.relatedTarget)) setMenu(false);
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape') return;
    if(opened) {
      const button=opened.querySelector('button');
      setGroup(null);button.focus();
    } else if(nav.classList.contains('open')) {
      setMenu(false);menu.focus();
    }
  });
  mobile.addEventListener('change',()=>setMenu(false));

  if(section) {
    const sub=document.createElement('nav');
    sub.className='realm-subnav';
    sub.setAttribute('aria-label',section.label+' 하위 메뉴');
    sub.innerHTML='<div class="realm-wrap"><span class="realm-subname">'+section.label+'</span><div class="realm-subitems">'+links(section)+'</div></div>';
    nav.after(sub);
    if(page==='guide') {
      const entries=section.links.map(([href])=>document.getElementById(href.split('#')[1]));
      const items=[...sub.querySelectorAll('a'),...nav.querySelectorAll('#menu-guide a')];
      let frame=0;
      function syncSection() {
        frame=0;
        const visibleTop=Math.max(nav.getBoundingClientRect().bottom,sub.getBoundingClientRect().bottom,0)+10;
        let active=entries[0];
        for(const entry of entries) if(entry.getBoundingClientRect().top<=visibleTop) active=entry;
        if(scrollY>0 && innerHeight+scrollY>=document.documentElement.scrollHeight-2) active=entries.at(-1);
        for(const item of items) {
          if(item.hash==='#'+active.id) item.setAttribute('aria-current','location');
          else item.removeAttribute('aria-current');
        }
      }
      function queueSync(){if(!frame) frame=requestAnimationFrame(syncSection);}
      window.addEventListener('scroll',queueSync,{passive:true});
      window.addEventListener('resize',queueSync);
      window.addEventListener('hashchange',queueSync);
      window.addEventListener('load',queueSync);
      syncSection();
    }
  }
  const foot=document.createElement('footer');
  foot.className='realm-foot';
  foot.innerHTML='<div>'+brand+'<span>마인크래프트 Java Edition · 벨로른 공식 가이드</span><a href="#top" aria-label="페이지 맨 위로">맨 위로 ↑</a></div>';
  document.body.append(foot);

  let ostHost=null;
  try {
    if(window.parent!==window && window.parent.__BELLORN_OST_HOST__) ostHost=window.parent.__BELLORN_OST_HOST__;
  } catch {}
  if(ostHost) {
    document.body.classList.add('in-ost-host');
    ostHost.syncUrl(location.href, document.title);
    document.addEventListener('click', e => {
      if(e.defaultPrevented || e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a=e.target.closest('a[href]');
      if(!a || a.hasAttribute('download')) return;
      const target=a.getAttribute('target');
      if(target && target!=='_self') return;
      const raw=a.getAttribute('href');
      if(!raw || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) return;
      if(raw.startsWith('#')) {
        setTimeout(() => ostHost.syncUrl(location.href, document.title), 0);
        return;
      }
      let resolved;
      try { resolved=new URL(a.href, location.href); } catch { return; }
      if(resolved.origin!==location.origin) {
        e.preventDefault();
        window.top.location.href=resolved.href;
        return;
      }
      if(resolved.pathname===location.pathname && resolved.search===location.search && resolved.hash) {
        setTimeout(() => ostHost.syncUrl(location.href, document.title), 0);
        return;
      }
      if(ostHost.canNavigate(resolved.href)) {
        e.preventDefault();
        ostHost.navigate(resolved.href);
      }
    });
    window.addEventListener('hashchange', () => ostHost.syncUrl(location.href, document.title));
    document.addEventListener('play', e => {
      const media=e.target;
      if(media && media.tagName==='VIDEO' && !media.muted && media.volume>0) ostHost.pauseForMedia();
    }, true);
  }

  if(page !== 'preregister' && window.parent === window) {
    const popup = document.createElement('script');
    popup.defer = true;
    popup.src = 'assets/prereg-popup.js';
    document.head.append(popup);
  }
})();
