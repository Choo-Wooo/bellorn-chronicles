'use strict';
function forgePanel(equip){
  const {grade,fixed}=equip,rule=RULES.grades[grade],weapon=equip.type==='weapon';
  const choices=statBuildChoices(equip), pool=weapon?RULES.random:ARMOR_CATALOG.random_enchants;
  const panel=document.createElement('section');panel.className='forge-panel';
  panel.innerHTML='<div class="forge-title"><strong>강화 시뮬레이터</strong><output class="forge-level"></output></div><label class="forge-build">비교 빌드<select aria-label="비교 빌드"></select></label><input type="range" min="0" step="1" value="0" aria-label="장비 강화 단계"><p class="forge-policy"></p><p class="forge-cost"></p><div class="stat-key">기본 +0 → 선택 단계 <span>증가량</span></div><div class="stat-cards" aria-live="polite"></div><p class="forge-context"></p><div class="forge-sockets"></div>';
  const selectBuild=panel.querySelector('.forge-build select'),range=panel.querySelector('input');
  choices.forEach((c,i)=>selectBuild.add(new Option(c.label,i)));
  range.max=rule.cap;range.value=Math.min(rule.cap,equip.initialLevel||0);
  const selected={};
  panel.querySelector('.forge-context').textContent='전투력은 선택한 빌드에서 표시된 장비만 바꾼 비교값입니다. 나머지 장비는 S +15 기준입니다.'+(weapon?'':' 랜덤 인챈트는 선택한 부위에 적용됩니다.');
  function update(){
    const level=Number(range.value),next=FORGE.steps[level],opened=Object.entries(rule.unlocks).filter(([at])=>level>=Number(at)).map(([,v])=>v);
    panel.querySelector('output').textContent=grade+' +'+level;
    panel.querySelector('.forge-policy').textContent=grade==='S'?'확정 강화 없음':next&&level<rule.cap?'다음 단계 '+next.guarantee+'회째 확정 강화':'';
    panel.querySelector('.forge-cost').textContent=level===rule.cap?'이 등급의 최대 강화 단계입니다.':'다음 +'+(level+1)+' · 성공률 '+itemNumber(next.probability*100)+'% · '+itemNumber(next.copper_base*FORGE.grade_cost_factor[grade])+'구리 · 제련 결정 '+next.crystals+'개';
    const sockets=panel.querySelector('.forge-sockets');sockets.replaceChildren();
    for(const [at,kind] of Object.entries(rule.unlocks)){
      const row=document.createElement('div'),label=document.createElement('span');
      row.className='socket'+(level>=Number(at)?' unlocked':'');
      label.textContent='+'+at+' · '+(kind==='fixed'?'고정 '+(fixed||'품목 전용'):kind==='random1'?'랜덤 ①':'랜덤 ②');row.append(label);
      if(kind!=='fixed'&&opened.includes(kind)){
        const select=document.createElement('select');select.setAttribute('aria-label',kind==='random1'?'첫 번째 랜덤 인챈트':'두 번째 랜덤 인챈트');select.add(new Option('빈 슬롯',''));
        for(const [id,e] of Object.entries(pool)){
          const other=kind==='random1'?'random2':'random1',otherId=opened.includes(other)&&selected[other];
          if(weapon&&kind==='random2'&&!RULES.random2.includes(e.cat))continue;
          if(otherId&&(otherId===id||weapon&&pool[otherId].cat===e.cat))continue;
          select.add(new Option(e.ko||e.name_ko,id));
        }
        select.value=selected[kind]||'';if(select.selectedIndex<0){select.selectedIndex=0;selected[kind]='';}
        select.onchange=()=>{selected[kind]=select.value;update();};row.append(select);
      }else{const tag=document.createElement('small');tag.textContent=opened.includes(kind)?'활성':'잠김';row.append(tag);}
      sockets.append(row);
    }
    const choice=choices[Number(selectBuild.value)];
    const zero=new Map(statLines(equip,choice,0,{}).map(x=>[x.name,x.n]));
    const stats=statLines(equip,choice,level,selected);
    const main=panel.querySelector('.stat-cards');main.replaceChildren();
    for(const x of stats){
      const base=zero.get(x.name)??0,delta=x.n-base,card=document.createElement('div');
      card.className='stat-card'+(x.name.endsWith('(CP)')?' stat-cp':'');
      card.dataset.stat=x.name;card.dataset.base=base;card.dataset.value=x.n;
      const label=document.createElement('strong'),current=document.createElement('b'),change=document.createElement('small');
      label.textContent=x.name;current.textContent=itemNumber(base)+x.unit+' → '+itemNumber(x.n)+x.unit;
      change.textContent=(delta>=0?'+':'')+itemNumber(delta)+(x.unit==='%'?'%p':x.unit);
      card.append(label,current,change);main.append(card);
    }
  }
  selectBuild.onchange=update;range.oninput=update;update();
  if(weapon){
    const book=document.createElement('details');book.className='forge-book';
    const summary=document.createElement('summary');summary.textContent='인챈트 도감 · 고정 19 / 랜덤 16';book.append(summary);
    for(const [label,entries] of [['고정',RULES.fixed],['랜덤',RULES.random]])for(const e of Object.values(entries)){
      const line=document.createElement('p');line.textContent=label+' · '+e.ko+' — '+(e.text_by_lv?.slice(0,rule.max_rank).join(' / ')||e.text);book.append(line);
    }
    panel.append(book);
  }
  return panel;
}
function standardBuilds(jobs){
  const panel=document.createElement('details');panel.className='forge-panel role-panel';
  panel.innerHTML='<summary>6부위 기준 빌드의 등급별 전투력</summary><label class="forge-build">기준 빌드<select aria-label="기준 빌드"></select></label><label class="forge-build">전체 장비 등급<select aria-label="기준 빌드 장비 등급"></select></label><p class="cp-output"></p>';
  const [build,tier]=panel.querySelectorAll('select'),builds=RULES.builds.filter(b=>jobs.includes(b.job));
  for(const b of builds)build.add(new Option(b.job+' · '+b.name,b.id));
  for(const name of Object.keys(builds[0].tiers))tier.add(new Option(name,name));
  tier.value='S+15';
  const show=()=>{const b=builds.find(x=>x.id===build.value);panel.querySelector('.cp-output').textContent=ROLE_NAMES[b.role]+' · '+b.tiers[tier.value].toLocaleString('ko')+' CP';};
  build.onchange=tier.onchange=show;show();return panel;
}
