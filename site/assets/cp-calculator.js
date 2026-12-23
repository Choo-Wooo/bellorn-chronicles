'use strict';
(()=>{
  const el=id=>document.getElementById('cp-'+id);
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const opt=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
  const labels={weapon:'무기',head:'투구',chest:'갑옷',legs:'바지',feet:'신발'};
  const names={attack:'공격력',armor:'방어력',toughness:'강인함',hp:'최대 체력',...ITEM_ATTRIBUTES,crit:'치명타 확률',cdmg:'치명타 피해',dr:'예상 피해 감소율'};
  const geometry=WEAPON_CATALOG.slots,armor=ARMOR_CATALOG,pieces=new Map(armor.pieces.map(p=>[p.item_id,p]));
  const groups=new Map(armor.groups.map(g=>[g.id,g])),weapons=new Map(geometry.map(w=>[w.slot,w]));
  const sets=armor.groups.filter(g=>g.kind==='set').flatMap(g=>g.variants.map(v=>({group:g,variant:v})));
  const jobIds=[13,2,14,1,3,4,5,6,15],book=GEAR_BOOK,slotNames=Object.keys(labels);
  let buildId='13A',active='weapon',loadout={},previous=null,current=null,preset='';
  const build=()=>book.builds[buildId],job=()=>book.classes[build().job].name;
  const label=item=>item.name_ko||item.name;
  const idOf=item=>item.item_id||item.slot;
  const gradeOf=(g,level)=>Math.max(0,Math.min(RULES.grades[g].cap,Number.parseInt(level,10)||0));
  const entry=(item,level=0)=>({item,group:groups.get(item.group_id),level:item.rpg&&!item.rpg.combat?0:gradeOf(item.grade,level),fixed:true,rolls:[null,null]});
  const isRecommended=item=>item.item_id?item.profile===build().armor_profile:item.classes.some(c=>c.name.split('(')[0].trim()===job());
  const optionName=item=>item.grade+' · '+label(item);
  function setChoices(){
    const ordered=sets.map((s,index)=>({s,index})).sort((a,b)=>Number(b.s.group.profile===build().armor_profile)-Number(a.s.group.profile===build().armor_profile)||a.s.group.name_ko.localeCompare(b.s.group.name_ko,'ko'));
    el('set').innerHTML=ordered.map(({s,index})=>opt(index,optionName(s.group)+(s.group.variants.length>1?' · '+s.variant.name_ko:'')+' ('+Object.keys(s.variant.slots).length+'부위)')).join('');
  }
  function career(){
    const jobId=build().job;
    el('job').value=jobId;
    el('build').innerHTML=Object.entries(book.builds).filter(([,b])=>b.job===jobId).map(([id,b])=>opt(id,b.name+' · '+ROLE_NAMES[b.role])).join('');
    el('build').value=buildId;setChoices();
  }
  function itemChoices(){
    const isWeapon=active==='weapon',key=el('search').value.trim().toLocaleLowerCase(),grade=el('grade').value,kind=el('kind').value;
    const source=isWeapon?geometry:armor.pieces.filter(p=>p.slot===active);
    const candidates=source.filter(i=>(!grade||i.grade===grade)&&(!kind||(isWeapon?i.category:i.profile)===kind)&&(!key||label(i).toLocaleLowerCase().includes(key)));
    const picks=[candidates.filter(isRecommended),candidates.filter(i=>!isRecommended(i))];
    const groupLabel=isWeapon&&build().job===15?'능력치 비교용':'추천';
    const selected=loadout[active]?.item;
    let html=opt('','미착용');
    if(selected&&!candidates.includes(selected))html+='<optgroup label="현재 장착 중">'+opt(idOf(selected),optionName(selected))+'</optgroup>';
    picks.forEach((items,i)=>{if(items.length)html+='<optgroup label="'+(i?'다른 장비':job()+' '+groupLabel)+'">'+items.map(item=>opt(idOf(item),optionName(item))).join('')+'</optgroup>';});
    el('item').innerHTML=html;el('item').value=selected?idOf(selected):'';
    el('match').textContent=candidates.length+'종 · '+groupLabel+' '+picks[0].length+'종';
  }
  function filterKinds(){
    const w=active==='weapon';el('kind-label').querySelector('span').textContent=w?'무기군':'방어구 유형';
    el('kind').innerHTML=opt('',w?'모든 무기군':'모든 유형')+(w?[...new Set(geometry.map(i=>i.category))].map(i=>opt(i,i)):Object.entries(armor.profiles).map(([id,p])=>opt(id,p.name_ko))).join('');
  }
  function runes(e,keepRange=false){
    if(!e){el('enhance').innerHTML='<p class="cp-note">장비를 선택하면 강화 단계와 각인을 설정할 수 있습니다.</p>';return;}
    const w=active==='weapon',item=e.item;
    if(w&&!item.rpg.combat){el('enhance').innerHTML='<p class="cp-note">생활·연출용 장비입니다. 착장 미리보기에서 외형을 확인하세요.</p>';return;}
    const rule=RULES.grades[item.grade],pool=w?RULES.random:armor.random_enchants;
    const fixed=w?item.rpg.enchant.fixed?.ko:armor.fixed_enchants[item.fixed_enchant]?.name_ko;
    const options=[];
    for(const [n,key] of Object.entries(rule.unlocks)){
      const locked=e.level<Number(n);
      if(locked){options.push('<small>+'+n+'강 · '+(key==='fixed'?'고정 각인':'랜덤 각인 '+key.slice(-1))+' 개방</small>');continue;}
      if(key==='fixed'){
        if(fixed)options.push('<label class="cp-fixed"><input type="checkbox" id="cp-fixed" '+(e.fixed?'checked':'')+'> 고정 각인 · '+esc(fixed)+'</label>');continue;
      }
      const index=Number(key.slice(-1))-1,r=e.rolls[index],first=e.rolls[0]?.id;
      const allowed=Object.entries(pool).filter(([id,def])=>!index||(!w?id!==first:RULES.random2.includes(def.cat)&&def.cat!==pool[first]?.cat));
      options.push('<div class="cp-rune"><label>랜덤 각인 '+(index+1)+'<select data-rune="'+index+'">'+opt('','각인 없음')+allowed.map(([id,def])=>opt(id,def.ko||def.name_ko)).join('')+'</select></label><label>각인 등급<select data-rank="'+index+'" '+(!r?'disabled':'')+'>'+Array.from({length:rule.max_rank},(_,i)=>opt(i+1,['Ⅰ','Ⅱ','Ⅲ'][i])).join('')+'</select></label></div>');
    }
    const display='<div class="cp-level-head"><b>강화 단계</b><small>'+(item.grade==='S'?'S급 확정 강화 없음':'최대 +'+rule.cap+'강')+'</small></div>'+
      '<label class="cp-range"><input id="cp-level" aria-label="강화 단계" type="range" min="0" max="'+rule.cap+'" value="'+e.level+'"><b>+'+e.level+'</b></label><div class="cp-sockets">'+options.join('')+'</div>';
    const focused=document.activeElement;
    const restore=!keepRange&&el('enhance').contains(focused)?
      (focused.id?'#'+focused.id:focused.dataset.rune!==undefined?'[data-rune="'+focused.dataset.rune+'"]':focused.dataset.rank!==undefined?'[data-rank="'+focused.dataset.rank+'"]':null):null;
    if(keepRange){
      el('level').nextElementSibling.textContent='+'+e.level;
      el('enhance').querySelector('.cp-sockets').innerHTML=options.join('');
    }else el('enhance').innerHTML=display;
    for(const sel of el('enhance').querySelectorAll('[data-rune]'))sel.value=e.rolls[+sel.dataset.rune]?.id||'';
    for(const sel of el('enhance').querySelectorAll('[data-rank]'))sel.value=e.rolls[+sel.dataset.rank]?.rank||rule.max_rank;
    if(restore)el('enhance').querySelector(restore)?.focus({preventScroll:true});
  }
  function editor(reset=false){
    if(reset){el('search').value='';el('grade').value='';filterKinds();}
    for(const button of el('tabs').children)button.setAttribute('aria-pressed',String(button.dataset.tab===active));
    itemChoices();runes(loadout[active]);
  }
  function board(){
    el('portrait-name').textContent=job();el('portrait-role').textContent=build().name+' · '+ROLE_NAMES[build().role];
    el('slot-count').textContent=Object.values(loadout).filter(Boolean).length+' / 5';
    el('slots').innerHTML=slotNames.map(key=>{
      const e=loadout[key],icon=e&&(key==='weapon'?e.item.icon:e.item.icon.png);
      return '<div class="cp-slot-row"><button class="cp-slot" data-edit="'+key+'" aria-label="'+labels[key]+' 장비 선택">'+(icon?'<img alt="" src="'+esc(icon)+'">':'<i aria-hidden="true">＋</i>')+'<span><small>'+labels[key]+'</small><b>'+(e?esc(label(e.item))+' +'+e.level:'미착용')+'</b></span></button>'+(e?'<button class="cp-clear-one" data-clear="'+key+'" aria-label="'+labels[key]+' 해제">×</button>':'')+'</div>';
    }).join('');
    for(const b of el('presets').children)b.setAttribute('aria-pressed',String(preset===b.dataset.preset));
    Avatar.setLoadout(loadout).catch(()=>{document.getElementById('avatar-status').textContent='무기 외형을 불러올 수 없습니다.';});
  }
  function feedback(){
    const {effects,compatible,armorCount}=current,b=build(),groupsWorn=new Set(CP_ENGINE.parts.map(k=>loadout[k]?.group?.id).filter(Boolean));
    const summary=effects.length?effects.map(e=>'<p><strong>'+esc(e.group)+' · '+e.threshold+'세트 '+(e.threshold===4?'완성':'활성')+'</strong>　'+esc(e.name)+'<br>'+esc(e.effect)+'</p>').join(''):'<p>'+(groupsWorn.size>1?'혼합 조합 · 활성 세트 효과가 없습니다.':'같은 계열의 방어구를 2부위 또는 4부위 장착하면 세트 효과가 열립니다.')+'</p>';
    const fit=armorCount?(compatible===armorCount?'최적 궁합':'권장 유형 '+compatible+' / '+armorCount+'부위'):'권장 방어구';
    const different=[...new Set(CP_ENGINE.parts.map(k=>loadout[k]?.group?.profile).filter(p=>p&&p!==b.armor_profile))];
    const armorHint=different.length?'<p>'+different.map(p=>esc(armor.profiles[p].name_ko)).join(', ')+' 부위에는 해당 방어구의 역할 비중을 적용합니다.</p>':'';
    const mixed=groupsWorn.size>1&&effects.length?'<p><strong>혼합 조합</strong>　'+groupsWorn.size+'개 계열을 함께 착용했습니다.</p>':'';
    const weapon=loadout.weapon?.item;
    const hand=b.job===15?'도감 무기는 능력치 비교용입니다. 샤먼의 평타와 기술에는 블레이즈 막대 기반 홀이나 성서가 필요합니다.':
      weapon?(weapon.rpg.combat?(CP_ENGINE.weaponRole(weapon,b).compatible?'직업 추천 무기입니다.':'이 무기는 '+ROLE_NAMES[CP_ENGINE.weaponRole(weapon,b).role]+'의 기여 비중을 적용합니다.'):'생활·연출용 무기입니다.'):'무기를 선택해 공격 기여를 비교하세요.';
    const tip={tank:'방어구를 먼저 강화하면 생존 기여가 커집니다.',dps:'주무기를 먼저 강화해 공격 기여를 비교하세요.',support:'정신력과 회복 각인을 우선해 지원 기여를 높이세요.',hybrid:'공격과 지원 기여가 함께 오르는 부위를 비교하세요.'};
    el('feedback').innerHTML='<p><strong>'+fit+'</strong>　'+esc(armor.profiles[b.armor_profile].name_ko)+' · '+b.armor.map(k=>ITEM_ATTRIBUTES[k].split(' ')[0]).join(' / ')+'</p>'+armorHint+'<p>'+hand+' '+tip[b.role]+'</p>'+mixed+summary;
    const t=el('tier').value.split('+');el('reference-result').textContent=job()+' · '+b.name+' 기준 '+itemNumber(CP_ENGINE.standard(buildId,t[0],+t[1]).cp,2)+' 장비 점수';
  }
  function trend(value,digits=1,suffix=''){
    const rounded=+value.toFixed(digits);if(!rounded)return '';
    return '<em class="'+(rounded>0?'gain':'loss')+'">'+(rounded>0?'▲ +':'▼ −')+itemNumber(Math.abs(rounded),digits)+suffix+'</em>';
  }
  function report(){
    const total=current.total;
    el('total').textContent=itemNumber(total,0);
    el('change').innerHTML=previous?trend(total-previous.total,0):'';
    el('band').textContent=total<3500?'입문':total<5500?'성장':total<8000?'정예':total<11000?'레이드 권장':'종결';
    const captions=['공격','방어 · 생존','지원 · 회복','인챈트 · 세트'],colors=['#dab77d','#79a99b','#9bb9d0','#baa1cd'];
    el('bars').innerHTML=current.bars.map((n,i)=>'<div class="cp-bar" style="--bar:'+colors[i]+'"><div><span>'+captions[i]+'</span><b>'+itemNumber(n,0)+'</b></div><i><span style="width:'+(total?100*n/total:0)+'%"></span></i></div>').join('');
    el('stats').innerHTML=Object.entries(names).map(([k,n])=>{const percent=['crit','cdmg','dr'].includes(k);return '<div class="cp-stat" data-attribute="'+k+'"><small>'+n+'</small><strong>'+itemNumber(current.stats[k],2)+(percent?'%':'')+'</strong>'+(previous?trend(current.stats[k]-previous.stats[k],2,percent?'%p':''):'')+'</div>';}).join('');
    feedback();
  }
  function refresh({reset=false,sameRange=null}={}){
    previous=current;current=CP_ENGINE.outfit(buildId,loadout);board();report();
    if(sameRange)runes(loadout[active],true);
    else editor(reset);
  }
  function chooseTab(key){active=key;editor(true);}
  function equipSet(pair,level=0,rolls=false){
    for(const k of CP_ENGINE.parts){const item=pieces.get(pair.variant.slots[k]);if(!item){delete loadout[k];continue;}const e=entry(item,level);if(rolls)e.rolls=suggest(build().armor_rolls[CP_ENGINE.parts.indexOf(k)],item.grade,level);loadout[k]=e;}
  }
  function suggest(ids,grade,level){
    const rule=RULES.grades[grade];return [0,1].map(i=>Object.entries(rule.unlocks).some(([n,key])=>key==='random'+(i+1)&&level>=+n)?{id:ids[i],rank:rule.max_rank}:null);
  }
  function quick(value){
    preset=value;loadout={};
    if(value){
      const grade=value[0],level=+value.slice(1),b=build();
      const rank=w=>Number(isRecommended(w))*100+Number(w.rpg.type===b.main)*20+Number(w.rpg.enchant.fixed?.id===b.fixed[0])*6+Number(!('off_base' in w.rpg.stats['+0']))*3;
      const pick=geometry.filter(w=>w.grade===grade&&w.rpg.combat).sort((a,b)=>rank(b)-rank(a))[0];
      const hand=CP_ENGINE.weaponRole(pick,b).index;
      loadout.weapon=entry(pick,level);loadout.weapon.rolls=suggest(b.weapon_rolls[hand],grade,level);
      const match=sets.filter(s=>s.group.grade===grade&&s.group.profile===b.armor_profile&&Object.keys(s.variant.slots).length===4).sort((a,c)=>Number(c.group.core_stats.join()===b.armor.join())-Number(a.group.core_stats.join()===b.armor.join()))[0];
      equipSet(match,level,true);el('set').value=sets.indexOf(match);
    }
    refresh({reset:true});
  }
  el('job').innerHTML=jobIds.map(id=>opt(id,book.classes[id].name)).join('');
  el('tabs').innerHTML=slotNames.map(k=>'<button data-tab="'+k+'">'+labels[k]+'</button>').join('');
  el('tier').innerHTML=['B+10','A+15','A+20','A+25','S+15','S+20','S+25'].map(k=>opt(k,k)).join('');
  el('job').onchange=()=>{buildId=Object.keys(book.builds).find(k=>book.builds[k].job===+el('job').value);preset=null;career();refresh({reset:true});};
  el('build').onchange=()=>{buildId=el('build').value;preset=null;career();refresh({reset:true});};
  el('tier').onchange=feedback;
  el('presets').onclick=e=>{const button=e.target.closest('[data-preset]');if(button)quick(button.dataset.preset);};
  el('clear').onclick=()=>quick('');
  el('tabs').onclick=e=>{if(e.target.dataset.tab)chooseTab(e.target.dataset.tab);};
  el('slots').onclick=e=>{const button=e.target.closest('button');if(!button)return;if(button.dataset.clear){delete loadout[button.dataset.clear];preset=null;refresh();}else{chooseTab(button.dataset.edit);el('editor').scrollIntoView({block:'start'});el('item').focus({preventScroll:true});}};
  el('search').oninput=itemChoices;el('grade').onchange=itemChoices;el('kind').onchange=itemChoices;
  el('item').onchange=()=>{const item=(active==='weapon'?weapons:pieces).get(el('item').value);if(item)loadout[active]=entry(item);else delete loadout[active];preset=null;refresh();};
  el('apply-set').onclick=()=>{equipSet(sets[+el('set').value]);preset=null;refresh();};
  el('enhance').oninput=event=>{
    const target=event.target;if(target.id!=='cp-level')return;
    const e=loadout[active];e.level=+target.value;const unlocks=RULES.grades[e.item.grade].unlocks;
    for(const [n,key] of Object.entries(unlocks))if(key.startsWith('random')&&+n>e.level)e.rolls[+key.slice(-1)-1]=null;
    preset=null;refresh({sameRange:target});
  };
  el('enhance').onchange=event=>{
    const t=event.target,e=loadout[active];if(t.id==='cp-level')return;
    if(t.id==='cp-fixed')e.fixed=t.checked;
    else if(t.dataset.rune!==undefined){
      const index=+t.dataset.rune;e.rolls[index]=t.value?{id:t.value,rank:RULES.grades[e.item.grade].max_rank}:null;
      if(index===0&&e.rolls[1]&&e.rolls[0]){
        const same=active==='weapon'?RULES.random[e.rolls[0].id].cat===RULES.random[e.rolls[1].id].cat:e.rolls[0].id===e.rolls[1].id;
        if(same)e.rolls[1]=null;
      }
    }else if(t.dataset.rank!==undefined)e.rolls[+t.dataset.rank].rank=+t.value;
    else return;preset=null;refresh();
  };
  const query=new URLSearchParams(location.search),wantedWeapon=weapons.get(query.get('weapon')),wantedArmor=pieces.get(query.get('armor'));
  const selected=wantedWeapon||wantedArmor;
  if(selected){
    active=wantedWeapon?'weapon':selected.slot;
    const preferred=wantedWeapon?selected.classes[0]?.name:selected.classes[0];
    const spec=Object.entries(book.builds).find(([,b])=>book.classes[b.job].name===preferred&&(!wantedArmor||b.armor_profile===selected.profile));
    if(spec)buildId=spec[0];loadout[active]=entry(selected,query.get('level'));preset=null;
  }
  career();refresh({reset:true});
})();