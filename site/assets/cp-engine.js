'use strict';
// Six positions follow the v4 reference sheet: main hand, off hand, then head/chest/legs/feet.
// Empty positions contribute zero. A reference build and a player outfit use the same calculation.
const CP_ENGINE=(()=>{
  const stats=['STR','DEX','INT','SPR','VIT'],parts=['head','chest','legs','feet'];
  const book=GEAR_BOOK,gear=book.gear;
  const naturalRole={plate:'tank',light:'dps',arcane:'dps',sacred:'support'};
  function legalRolls(piece,index){
    const rule=RULES.grades[piece.grade],seen=new Set(),result=[];
    for(const [n,key] of Object.entries(rule.unlocks)){
      if(Number(n)>piece.level||!key.startsWith('random'))continue;
      const roll=piece.rolls?.[Number(key.slice(-1))-1];if(!roll)continue;
      const entry=index<2?RULES.random[roll.id]:book.armorRandom[roll.id];if(!entry)continue;
      const family=index<2?entry.cat:roll.id;
      if(seen.has(family)||index<2&&key==='random2'&&!RULES.random2.includes(family))continue;
      seen.add(family);
      result.push({id:roll.id,rank:Math.max(1,Math.min(rule.max_rank,roll.rank||rule.max_rank))});
    }
    return result;
  }
  function score(buildId,items,set={},enchanted=true){
    const b=book.builds[buildId],job=book.classes[b.job],role=b.role;
    const raw=Object.fromEntries(stats.map(k=>[k,5+b.points[k]+(set[k]||0)]));
    const channel=[0,0,0];
    items.forEach((piece,i)=>{
      if(!piece)return;
      const {grade,level}=piece,r=RULES.grades[grade];
      if(!r||!Number.isInteger(level)||level<0||level>r.cap)throw new RangeError('장비 강화 단계를 확인하세요.');
      const group=Math.min(2,i),share=i<2?1:gear.part_shares[parts[i-2]];
      const ratio=unitValue(grade,level,i===0)/unitValue('S',15,i===0);
      const amount=gear.stat_budget_S15*gear.stat_budget_fractions[group]*share*ratio;
      if(i<2)raw[piece.line]+=amount;
      else [...piece.pair,'VIT'].forEach((k,j)=>raw[k]+=amount*gear.armor_stat_fractions[j]);
      const mods=[0,0,0];
      const fixedOpen=Object.entries(r.unlocks).some(([at,kind])=>kind==='fixed'&&level>=+at);
      if(enchanted&&fixedOpen&&piece.fixed){
        const vector=i<2?gear.fixed_channels[piece.fixed]:gear.armor_fixed_channels[piece.profile][i-2];
        if(vector)vector.forEach((v,k)=>mods[k]+=v*(i<2?gear.fixed_equivalent_fraction:gear.armor_fixed_equivalent_fraction));
      }
      if(enchanted)for(const roll of legalRolls(piece,i)){
        const weights=i<2?gear.weapon_stat_conversion[roll.id]:gear.armor_random_equivalent[roll.id];
        const amount=i<2?book.weaponRandom[roll.id][roll.rank-1]:book.armorRandom[roll.id][roll.rank-1]/100;
        weights.forEach((v,k)=>mods[k]+=v*amount*(piece.twohand?CP_EXTRA.weaponRules.twohand_fold:1));
      }
      const profile=gear.profiles[piece.role||role][group];
      for(let k=0;k<3;k++)channel[k]+=ratio*share*gear.channel_slot_weights[k][group]*profile[k]*(1+mods[k]);
    });
    // Only unconditional set effects with published quantities are projected into channels.
    const gearGuard=channel[1];
    channel[0]+=((set['물리 위력']||0)+(set['주문·지원 위력']||0))/50;
    channel[1]+=(set['최대 HP']||0)/56;
    channel[2]+=(set['주문·지원 위력']||0)/22;
    const eff=stats.map(k=>Math.min(50,raw[k])+.4*Math.max(0,raw[k]-50));
    const [str,,int,spr,vit]=eff;
    const factors=[1+eff.reduce((sum,x,k)=>sum+x*job.attack_vector[k],0),
      1+(b.job===1?.0027*vit+.0011*spr:.003*vit+.0005*str),
      1+.003*spr+.0005*vit+(b.job===15?.00065*int:0)];
    const weighted=channel.map((c,k)=>c*factors[k]*book.cp.scale/book.cp.role_reference[role]*book.cp.weights[role][k]);
    const basicAttack=50*channel[0]*(1+eff.reduce((sum,x,k)=>sum+x*CP_BASIC_ATTACK[b.job][k],0))*job.damage_mastery*b.attack_stance;
    return {raw,channel,weighted,basicAttack,cp:weighted.reduce((sum,v)=>sum+v,0),
      hp:50+job.hp_base+56*gearGuard+.6*raw.VIT+(set['최대 HP']||0),
      dr:100*Math.min(.75,1-(1-job.innate_dr)*(1-Math.min(.42,.16*gearGuard))*(1-Math.min(.15,.001*raw.VIT)))};
  }
  function standard(buildId,grade,level){
    const b=book.builds[buildId],rank=RULES.grades[grade].max_rank;
    const items=Array.from({length:6},(_,i)=>({grade,level,role:b.role,line:b.lines[i],pair:b.armor,profile:b.armor_profile,
      fixed:i<2?b.fixed[i]:b.armor_fixed[i-2],rolls:(i<2?b.weapon_rolls[i]:b.armor_rolls[i-2]).map(id=>({id,rank}))}));
    return score(buildId,items);
  }
  function weaponRole(slot,build){
    const preferred=slot.rpg.variants.filter(v=>v.class.split('(')[0].trim()===book.classes[build.job].name);
    const allowed=(preferred.length?preferred:slot.rpg.variants).flatMap(v=>v.stat.match(/STR|DEX|INT|SPR|VIT/g)||[]);
    const off='off_base' in slot.rpg.stats['+0'],native=slot.rpg.variants[0].class.split('(')[0].trim();
    const natural=Object.values(book.builds).find(b=>book.classes[b.job].name===native);
    return {index:off?1:0,line:allowed.includes(build.lines[off?1:0])?build.lines[off?1:0]:allowed[0],
      compatible:!!preferred.length,role:preferred.length?build.role:natural.role};
  }
  function outfit(buildId,loadout){
    const b=book.builds[buildId],items=Array(6).fill(null),counts=new Map(),effects=[],permanent={};
    let armor=0,toughness=0,crit=0,cdmg=0,compatible=0,armorCount=0;
    if(loadout.weapon?.item.rpg.combat){
      const w=loadout.weapon,slot=w.item,a=weaponRole(slot,b);
      items[a.index]={...w,grade:slot.grade,line:a.line,role:a.role,twohand:slot.rpg.hand==='two',
        fixed:w.fixed?slot.rpg.enchant.fixed?.id:null};
      const opt=book.options[slot.slot]||[];
      for(const [name,fraction] of opt){
        if(name==='치명타 확률')crit+=fraction*book.optionCurve[w.level];
        if(name==='치명타 피해')cdmg+=fraction*book.optionCurve[w.level];
      }
      for(const {id,rank} of legalRolls(items[a.index],a.index)){
        const value=book.weaponRandom[id][rank-1]*(items[a.index].twohand?CP_EXTRA.weaponRules.twohand_fold:1);
        if(id==='eagle')crit+=value;if(id==='executioner')cdmg+=value;
      }
    }
    parts.forEach((key,k)=>{
      const entry=loadout[key];if(!entry)return;
      const {item,group}=entry,values=armorValues(group,[item],entry.level);
      const match=group.profile===b.armor_profile;
      compatible+=Number(match);armorCount++;
      items[k+2]={...entry,grade:item.grade,pair:item.core_stats,profile:item.profile,role:match?b.role:naturalRole[item.profile],
        fixed:entry.fixed?item.fixed_enchant:null};
      armor+=values.armor;toughness+=values.toughness;
      for(const {id,rank} of legalRolls(items[k+2],k+2))if(id==='focus')crit+=book.armorRandom[id][rank-1]/100;
      if(group.kind==='set')counts.set(group,(counts.get(group)||0)+1);
    });
    for(const [group,count] of counts){
      for(const threshold of [2,4]){
        const bonus=group.bonuses[threshold];if(count<threshold||!bonus)continue;
        effects.push({group:group.name_ko,count,threshold,...bonus});
        for(const [key,v] of Object.entries(CP_EXTRA.sets[group.id]?.[threshold]||{}))permanent[key]=(permanent[key]||0)+v;
      }
    }
    const pure=score(buildId,items,{},false),enchanted=score(buildId,items),full=score(buildId,items,permanent);
    const total=Math.round(full.cp);
    // Largest remainder keeps the four displayed integers exactly additive.
    const floats=[...pure.weighted,Math.max(0,full.cp-pure.cp)],bars=floats.map(Math.floor);
    const order=floats.map((v,i)=>[v-bars[i],i]).sort((a,b)=>b[0]-a[0]);
    const remaining=total-bars.reduce((a,b)=>a+b,0);for(let n=0;n<remaining;n++)bars[order[n][1]]++;
    const rider=CP_EXTRA.riders;
    const panel={attack:full.basicAttack,armor:armor+(permanent['방어력']||0),toughness,hp:full.hp,...full.raw,
      crit:100*(CP_EXTRA.baseCrit+Math.min(rider.caps.dex_crit,full.raw.DEX*rider.per_point.DEX.crit)+Math.min(crit,CP_EXTRA.caps.crit)),
      cdmg:100*(CP_EXTRA.baseCdmg+Math.min(rider.caps.str_cdmg,full.raw.STR*rider.per_point.STR.cdmg)+Math.min(cdmg,CP_EXTRA.caps.cdmg)),
      dr:full.dr};
    return {total,bars,stats:panel,effects,compatible,armorCount,base:Math.round(pure.cp),enchanted:Math.round(enchanted.cp),items};
  }
  return {score,standard,outfit,weaponRole,legalRolls,parts};
})();
