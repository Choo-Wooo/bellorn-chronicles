'use strict';
const ITEM_ATTRIBUTES = {STR:'힘 (STR)',DEX:'민첩 (DEX)',INT:'지능 (INT)',SPR:'정신력 (SPR)',VIT:'체력 (VIT)'};
const ARMOR_PARTS = ['head','chest','legs','feet'];
const ROLE_NAMES = {tank:'탱커',dps:'딜러',support:'힐·지원',hybrid:'혼합'};
const itemNumber = (n, digits=3) => Number(n.toFixed(digits)).toLocaleString('ko-KR',{maximumFractionDigits:digits});
const multiplier = level => level ? FORGE.steps[level-1].M : 1;
function weaponVariants(slot,profession){
  const choices=slot.rpg.variants.filter(v=>!profession || v.cid===profession);
  return choices.length?choices:slot.rpg.variants;
}
function weaponPoints(slot,level){
  const published=slot.rpg.stats['+'+level];
  return published?.wp??published?.off_base??GEAR_BOOK.wp[slot.rpg.type]*RULES.grades[slot.grade].base*multiplier(level);
}
function weaponSummary(slot,profession){
  if(!slot.rpg.combat)return '생활·연출용';
  const main=statBuildChoices({type:'weapon',slot,profession})[0].stat;
  const points=weaponPoints(slot,0);
  return (slot.rpg.stats['+0'].off_base?'보조 위력 ':'공격력 ')+itemNumber(points,2)+' · '+ITEM_ATTRIBUTES[main].split(' ')[0]+' +'+itemNumber(slot.rpg.stats['+0'].stat_line,2);
}
function statBuildChoices(equip){
  const choices=[];
  for(const [id,b] of Object.entries(GEAR_BOOK.builds)){
    const job=GEAR_BOOK.classes[b.job].name;
    if(equip.type==='armor'){
      if(equip.group.classes.includes(job))choices.push({id,stat:null,label:job+' · '+b.name,match:b.armor_profile===equip.group.profile});
    }else{
      const variants=weaponVariants(equip.slot,equip.profession).filter(v=>v.class.split('(')[0].trim()===job);
      const lines=new Set(variants.flatMap(v=>v.stat.match(/STR|DEX|INT|SPR|VIT/g)));
      for(const stat of lines){
        const hand=equip.slot.rpg.stats['+0'].off_base!==undefined?1:0;
        choices.push({id,stat,label:job+' · '+b.name+' / '+ITEM_ATTRIBUTES[stat],match:b.lines[hand]===stat && (hand?b.off:b.main)===equip.slot.rpg.type});
      }
    }
  }
  return choices.sort((a,b)=>Number(b.match)-Number(a.match));
}
function unitValue(grade,level,main){
  const marks=GEAR_BOOK.signatures;
  let premium=.1;
  if(main){
    const upper=level<=15?15:level<=20?20:25;
    const lower=upper===15?0:upper===20?15:20;
    premium=marks[lower]+(marks[upper]-marks[lower])*(level-lower)/(upper-lower);
  }
  return RULES.grades[grade].base*multiplier(level)*(grade==='S'?1+premium:1);
}
function referencePower(equip,choice,level,selected){
  const book=GEAR_BOOK,g=book.gear,b=book.builds[choice.id],job=book.classes[b.job];
  const affected=equip.type==='armor'?equip.parts.map(p=>2+ARMOR_PARTS.indexOf(p.slot)):[equip.slot.rpg.stats['+0'].off_base!==undefined?1:0];
  const handLines=[...b.lines];
  if(equip.type==='weapon')handLines[affected[0]]=choice.stat;
  const raw=Object.fromEntries(Object.keys(ITEM_ATTRIBUTES).map(k=>[k,5+b.points[k]]));
  const channel=[0,0,0];
  for(let i=0;i<6;i++){
    const changed=affected.includes(i), grade=changed?equip.grade:'S', lv=changed?level:15;
    const group=Math.min(i,2),part=ARMOR_PARTS[i-2];
    const share=part?g.part_shares[part]:1;
    const q=unitValue(grade,lv,i===0)/unitValue('S',15,i===0);
    const amount=g.stat_budget_S15*g.stat_budget_fractions[group]*share*q;
    if(i<2)raw[handLines[i]]+=amount;
    else {
      const pair=changed?equip.group.core_stats:b.armor;
      [...pair,'VIT'].forEach((key,j)=>raw[key]+=amount*g.armor_stat_fractions[j]);
    }
    const opens=Object.entries(RULES.grades[grade].unlocks).filter(([n])=>lv>=Number(n)).map(entry=>entry[1]);
    const bonus=[0,0,0];
    if(opens.includes('fixed')){
      const fixedId=changed&&i<2?equip.slot.rpg.enchant.fixed?.id:b.fixed[i];
      const weights=i<2?g.fixed_channels[fixedId]:g.armor_fixed_channels[changed?equip.group.profile:b.armor_profile][i-2];
      if(weights)weights.forEach((v,c)=>bonus[c]+=v*(i<2?g.fixed_equivalent_fraction:g.armor_fixed_equivalent_fraction));
    }
    const rolls=changed?(i<2||equip.active.slot===part?[selected.random1,selected.random2]:[]):(i<2?b.weapon_rolls[i]:b.armor_rolls[i-2]);
    rolls.forEach((id,j)=>{
      if(!id||!opens.includes('random'+(j+1)))return;
      const rank=RULES.grades[grade].max_rank-1;
      const coeff=i<2?g.weapon_stat_conversion[id]:g.armor_random_equivalent[id];
      const v=i<2?book.weaponRandom[id][rank]:book.armorRandom[id][rank]/100;
      coeff.forEach((c,k)=>bonus[k]+=c*v);
    });
    channel.forEach((_,k)=>channel[k]+=q*share*g.channel_slot_weights[k][group]*g.profiles[b.role][group][k]*(1+bonus[k]));
  }
  const effective=Object.values(raw).map(x=>Math.min(50,x)+.4*Math.max(0,x-50));
  const [str,,int,spr,vit]=effective;
  const factors=[1+effective.reduce((n,v,i)=>n+v*job.attack_vector[i],0),1+(b.job===1?.0027*vit+.0011*spr:.003*vit+.0005*str),1+.003*spr+.0005*vit+(b.job===15?.00065*int:0)];
  return Math.round(channel.reduce((sum,c,i)=>sum+c*factors[i]*book.cp.weights[b.role][i],0)*book.cp.scale/book.cp.role_reference[b.role]);
}
function armorValues(group,parts,level){
  const f=ARMOR_CATALOG.formula, values={hp:0,armor:0,dr_pct:0,toughness:0,...Object.fromEntries(Object.keys(ITEM_ATTRIBUTES).map(k=>[k,0]))};
  const toughness=GEAR_BOOK.toughness[group.design_id]||{};
  for(const p of parts){
    const base={...f.profile_base[p.profile],...Object.fromEntries(p.core_stats.map((k,j)=>[k,f.core_base[j]]))};
    const scale=f.slot_weight[p.slot]*f.grade_scale[p.grade]*multiplier(level);
    for(const [k,v] of Object.entries(base))values[k]+=p.stats[level]?.[k]??Number((v*scale).toFixed(3));
    values.toughness+=toughness[p.slot]||0;
  }
  return values;
}
function statLines(equip,choice,level,selected){
  const lines=[],add=(name,n,unit='',digits=2)=>lines.push({name,n:Number(n.toFixed(digits)),unit});
  const details={};
  if(equip.type==='armor'){
    const values=armorValues(equip.group,equip.parts,level);
    add('방어력',values.armor,'',3);add('최대 체력',values.hp,'',3);add('강인함',values.toughness,'',3);
    add('피해 감소',values.dr_pct,'%',3);Object.assign(details,values);
  }else{
    const slot=equip.slot,r=slot.rpg,points=weaponPoints(slot,level),base=r.stats['+0'],published=r.stats['+'+level];
    add(base.off_base!==undefined?'보조 위력':'공격력',points);
    if(base.hp_flat)add('최대 체력',published?.hp_flat??points*.3);
    if(base.mag_bonus)add('추가 마력',published?.mag_bonus??points*.1);
    if(base.converted?.INT_wp)add('마법 전환 위력',published?.converted?.INT_wp??points*(slot.magicConversion==='holy'?.7:.8));
    if(base.converted?.SPR_heal_wp)add('치유 전환 위력',published?.converted?.SPR_heal_wp??points*.95);
    details[choice.stat]=published?.stat_line??points*.5;
  }
  for(const [key,label] of Object.entries(ITEM_ATTRIBUTES).sort(([a],[b])=>(details[b]||0)-(details[a]||0)))add(label,details[key]||0,'',equip.type==='armor'?3:2);
  if(equip.type==='weapon'){
    const opts={'치명타 확률':0,'치명타 피해':0};
    for(const [name,v] of GEAR_BOOK.options[equip.slot.slot])opts[name]=(opts[name]||0)+v*100*GEAR_BOOK.optionCurve[level];
    const open=Object.entries(RULES.grades[equip.grade].unlocks).filter(([at])=>level>=Number(at));
    const rollNames={keen:'물리 피해 증가',sunder:'물리 방어 관통',eagle:'치명타 확률',executioner:'치명타 피해',gale:'공격속도',arcane:'주문 피해 증가',spellpierce:'마법 방어 관통',chrono:'쿨타임 감소',blessing:'치유효율',resonance:'보호막량 증가',bulwark:'피해감소',vigor:'최대 HP',leech:'흡혈',affliction:'상태이상 증폭',attune:'같은 원소 피해 증가',swift:'이동 속도'};
    const caps={'치명타 확률':40,'치명타 피해':200,'공격속도':20,'쿨타임 감소':20,'방어관통':25,'치유효율':30,'흡혈':5,'상태이상 증폭':50,'피해감소':75};
    for(const [,key] of open){
      const id=selected[key];if(!id)continue;
      const name=rollNames[id],hand=equip.slot.rpg.hand==='two'?1.5:1;
      opts[name]=(opts[name]||0)+100*GEAR_BOOK.weaponRandom[id][RULES.grades[equip.grade].max_rank-1]*hand;
    }
    for(const [name,value] of Object.entries(opts))add(name==='최대 HP'?'최대 체력 증가율':name,Math.min(value,caps[name]??Infinity),'%');
  }else{
    for(const [at,key] of Object.entries(RULES.grades[equip.grade].unlocks)){
      const id=selected[key];if(level<Number(at)||!id)continue;
      const opt=ARMOR_CATALOG.random_enchants[id],rank=RULES.grades[equip.grade].max_rank-1;
      add(opt.stat==='최대 HP'?'최대 체력 증가율':opt.stat,opt.levels[rank],opt.unit.startsWith('%')?'%':opt.unit);
    }
  }
  add(ROLE_NAMES[GEAR_BOOK.builds[choice.id].role]+' 전투력 (CP)',referencePower(equip,choice,level,selected),'',0);
  return lines;
}
