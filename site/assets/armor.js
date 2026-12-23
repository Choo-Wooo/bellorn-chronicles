
'use strict';
// The shared avatar only reads weapon textures for a held item. Skip the 30 MB weapon catalog here.
const WEAPON_CATALOG={textures:{}};
document.addEventListener('DOMContentLoaded',()=>{
const D=ARMOR_CATALOG;
let previewRevision=0;
const $=id=>document.getElementById(id);
const pieces=new Map(D.pieces.map(p=>[p.item_id,p]));
const groups=new Map(D.groups.map(g=>[g.id,g]));
const featured='armoroftheages:exalted_aurum_armor';
const state={job:'',mode:'set',active:null,variant:0,slot:'head',scope:'total'};
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const opt=(v,n,sel=false)=>'<option value="'+esc(v)+'"'+(sel?' selected':'')+'>'+esc(n)+'</option>';
const modes={set:'세트',standalone:'단품',piece:'모든 부위'};
const badge=g=>'<span class="badge g'+g+'" aria-label="'+g+'등급">'+g+'</span>';
const label={S:'★ 고정 1 + ◇ 랜덤 2',A:'★ 고정 1 + ◇ 랜덤 1',B:'◇ 랜덤 1'};
const normalized=x=>String(x).normalize('NFKC').toLocaleLowerCase('ko');
const jobs=['',...D.classes];
const searchableGroup=g=>[g.name_ko,g.name_en,g.id,g.mod_id==='fantasy_armor'?'Fantasy Armor 환상 갑주 레이드':'',D.profiles[g.profile].name_ko,...g.classes,...g.core_stats,...Object.values(g.bonuses).filter(Boolean).map(b=>b.name+' '+b.effect)].join(' ');
function pieceText(p){
  const fix=D.fixed_enchants[p.fixed_enchant];
  return [p.name_ko,p.name_en,p.item_id,p.slot_ko,fix?.name_ko,fix?.effect,...p.recommended_random.map(id=>{const v=D.random_enchants[id];return [v.name_ko,v.family,v.stat].join(' ')})].join(' ');
}
const indexPiece=new Map(D.pieces.map(p=>[p.item_id,normalized(pieceText(p)+' '+searchableGroup(groups.get(p.group_id)))]));
const indexGroup=new Map(D.groups.map(g=>[g.id,normalized(searchableGroup(g)+' '+g.piece_ids.map(i=>pieceText(pieces.get(i))).join(' ')+' '+g.variants.map(v=>v.name_ko).join(' '))]));
function representative(g,v=g.variants[0]){
  return pieces.get(v.slots.head||v.slots.chest||Object.values(v.slots)[0]);
}
function image(p,c){return '<img class="'+c+'" alt="" src="'+p.icon.png+'">';}
function selectorControls(){
  $('jobs').innerHTML=jobs.map(j=>'<button data-job="'+esc(j)+'" aria-pressed="'+(j===state.job)+'">'+esc(j||'전체 직업')+'</button>').join('');
  $('modes').innerHTML=Object.entries(modes).map(([id,n])=>'<button data-mode="'+id+'" aria-pressed="'+(id===state.mode)+'">'+n+'</button>').join('');
}
$('profile').innerHTML=opt('','모든 프로필')+Object.entries(D.profiles).map(([k,v])=>opt(k,v.name_ko)).join('');
$('grade').innerHTML=opt('','모든 등급')+['S','A','B'].map(k=>opt(k,k+'등급')).join('');
document.querySelector('.realm-stat').textContent=D.statistics.included+' PIECES';
$('totals').innerHTML=[[D.statistics.sets,'세트 계열'],[D.statistics.standalones,'단품'],[D.statistics.included,'고유 부위']].map(([n,k])=>'<div class="metric"><strong>'+n+'</strong><small>'+k+'</small></div>').join('');
let rows=[];
function activate(id){
  state.active=id;
  const p=state.mode==='piece'?pieces.get(id):null;
  const g=p?groups.get(p.group_id):groups.get(id);
  if(!g)return;
  const q=normalized($('query').value.trim());
  const target=p?.item_id||(q&&g.piece_ids.find(i=>normalized(pieceText(pieces.get(i))).includes(q)));
  state.variant=Math.max(0,g.variants.findIndex(v=>Object.values(v.slots).includes(target)));
  const v=g.variants[state.variant];
  state.slot=p?.slot||Object.keys(v.slots).find(s=>v.slots[s]===target)||representative(g,v).slot;
  state.scope=p||g.kind==='standalone'?'piece':'total';
}
function drawCards(){
  const query=normalized($('query').value.trim());
  const idx=state.mode==='piece'?indexPiece:indexGroup;
  rows=(state.mode==='piece'?D.pieces:D.groups.filter(g=>g.kind===state.mode)).filter(r=>
    (!$('origin').value||r.mod_id===$('origin').value)&&(!state.job||r.classes.includes(state.job))&&(!$('profile').value||r.profile===$('profile').value)&&
    (!$('grade').value||r.grade===$('grade').value)&&
    (!query||idx.get(r.item_id||r.id).includes(query)));
  rows.sort((a,b)=>{
    const order=r=>r.id===featured||r.group_id===featured?-1:'SAB'.indexOf(r.grade);
    return order(a)-order(b)||a.name_ko.localeCompare(b.name_ko,'ko');
  });
  const id=r=>r.item_id||r.id;
  if(!rows.some(r=>id(r)===state.active))activate(rows.length?id(rows[0]):null);
  $('results').textContent=rows.length.toLocaleString('ko-KR')+(state.mode==='set'?'계열':'개');
  $('cards').innerHTML=rows.length?rows.map(r=>{
    const p=r.item_id?r:representative(r);
    const fixed=D.fixed_enchants[p.fixed_enchant]?.name_ko;
    return '<button class="entry" data-entry="'+esc(id(r))+'" aria-current="'+(state.active===id(r))+'"><span class="thumb">'+image(p,'')+'</span><span><strong>'+esc(r.name_ko)+'</strong><span class="meta" style="display:block">'+esc(D.profiles[r.profile].name_ko)+' · '+r.core_stats.map(k=>ITEM_ATTRIBUTES[k].split(' ')[0]).join(' · ')+'</span><span class="enchline">'+label[r.grade]+(fixed?' <span class="fixedpill">'+esc(fixed)+'</span>':'')+'</span></span>'+badge(r.grade)+'</button>';
  }).join(''):'<div class="empty"><strong>검색 결과가 없습니다</strong><small>검색어나 필터를 바꿔 보세요.</small></div>';
  drawDetail();
}
function enchantBook(){
  const fixed=Object.values(D.fixed_enchants).map(v=>'<li><b>'+v.name_ko+'</b> · '+D.profiles[v.profile].name_ko+' / '+D.slots[v.slot]+' — '+v.effect+'</li>').join('');
  const random=Object.values(D.random_enchants).map(v=>'<li><b>'+v.name_ko+'</b> · '+v.family+' / '+v.stat+' '+v.levels.map(x=>x+v.unit).join(' / ')+' · '+v.cap+'</li>').join('');
  return '<details class="book"><summary>각인 16종 · 랜덤 인챈트 14종 전체 보기</summary><h4>고정 전용 각인</h4><ul>'+fixed+'</ul><h4>랜덤 옵션 · Lv.I / II / III</h4><ul>'+random+'</ul></details>';
}
function drawDetail(){
  const p0=state.mode==='piece'?pieces.get(state.active):null;
  const g=p0?groups.get(p0.group_id):groups.get(state.active);
  const ticket=++previewRevision;
  $('armor-hero').hidden=!g;
  if(!g){$('armor-detail').innerHTML='<div class="empty"><strong>선택한 장비가 없습니다</strong><small>목록에 표시된 장비를 선택하세요.</small></div>';return}
  const oldPanel=$('inspector').querySelector('.forge-panel');
  const previousLevel=oldPanel?.dataset.group===g.id?Number(oldPanel.querySelector('input').value):0;
  const v=g.variants[state.variant];
  const p=pieces.get(v.slots[state.slot])||representative(g,v);
  const n=Object.keys(v.slots).length;
  const solo=g.kind==='standalone';
  const showPiece=state.scope==='piece'||solo;
  const chosen=showPiece?[p]:Object.values(v.slots).map(id=>pieces.get(id));
  const title=showPiece?p.name_ko:g.name_ko;
  const source=g.mod_id==='fantasy_armor'?' · '+g.grade_basis.split(' · ').slice(0,-1).join(' · '):'';
  const choose=g.variants.length>1?'<select aria-label="착장 변형" class="select" id="variant">'+g.variants.map((v,i)=>opt(i,v.name_ko+' · '+Object.keys(v.slots).length+'부위',i===state.variant)).join('')+'</select>':'<small>'+n+'부위</small>';
  const slots=Object.entries(D.slots).map(([s,k])=>{
    const item=pieces.get(v.slots[s]);
    return item?'<button class="equipped" data-slot="'+s+'" aria-pressed="'+(showPiece&&p.slot===s)+'">'+image(item,'sloticon')+'<span class="slotname">'+k+'</span><small>'+esc(item.name_ko)+'</small></button>':
    '<div class="equipped absent"><span class="slotname">'+k+'</span><small>구성 없음</small></div>';
  }).join('');
  const bonus=solo?'<p class="muted">단독 착용 장비입니다.</p>':Object.entries(g.bonuses).map(([count,b])=>'<div class="notebox"><b>'+count+'세트'+(b?' · '+esc(b.name):'')+'</b><p>'+(b?esc(b.effect):'이 계열에는 4부위 구성이 없습니다.')+'</p></div>').join('');
  const guard=D.fixed_enchants[p.fixed_enchant];const rules=D.enhancement_rules[g.grade];
  const fixed=guard?'<b>★ '+esc(guard.name_ko)+'</b><p>+'+rules.unlocks[0][0]+'강 개방 · '+p.slot_ko+'</p><p>'+esc(guard.effect)+'</p>':'<b>고정 슬롯 없음</b><p>B등급은 +10강에서 랜덤 슬롯을 엽니다.</p>';
  const rand=rules.unlocks.filter(v=>v[1]==='random').map(v=>'+'+v[0]+'강 ◇ 랜덤 '+v[2]).join(' · ');
  const rec=p.recommended_random.map(id=>D.random_enchants[id].name_ko).join(' · ');
  $('armor-info').innerHTML='<div class="source">'+badge(g.grade)+' '+(solo?'단품':showPiece?'한 부위':n+'부위 착장')+esc(source)+'</div>'+
    '<h2>'+esc(title)+'</h2><div class="tags"><span class="pill">'+D.profiles[g.profile].name_ko+'</span><span class="pill mono">'+g.core_stats.join(' + ')+'</span><span class="pill">강화 상한 +'+rules.cap+'</span></div><p class="classesline">'+g.classes.join(' · ')+'</p>';
  const all=solo?'':'<button class="all-slots" type="button" data-whole aria-pressed="'+!showPiece+'">세트 전체</button>';
  $('armor-detail').innerHTML='<div class="section"><div class="sectionhead"><h3>착용 부위</h3>'+all+choose+'</div><div class="piecegrid">'+slots+'</div></div>'+
  '<div class="armor-forge"><label class="scope-control">강화할 부위<select class="statpicker" id="scope" aria-label="강화 수치 범위">'+(solo?'':opt('total',n+'부위 합계',state.scope==='total'))+opt('piece',p.slot_ko+' 1부위',state.scope==='piece')+'</select></label></div>'+
  '<div class="section"><div class="sectionhead"><h3>세트 효과</h3><small>동일 계열의 서로 다른 부위</small></div><div class="bonusrow">'+bonus+'</div></div>'+
  '<div class="section"><div class="sectionhead"><h3>인챈트 슬롯</h3><small>'+p.slot_ko+' · '+label[g.grade]+'</small></div><div class="enchantgrid"><div class="notebox"><p>★ 고정 커스텀 (랜덤 불가)</p>'+fixed+'</div><div class="notebox rand"><b>◇ 랜덤 부여 슬롯</b><p>'+rand+' · 최대 Lv.'+(rules.max_random_level===3?'III':'II')+'</p><p>추천 · '+rec+'</p></div></div></div>'+enchantBook();
  const link=document.createElement('a');
  link.className='cp-deeplink';link.id='cp-armor-link';link.textContent=(showPiece?'이 부위':'이 세트')+'로 CP 계산하기 →';
  const base='cp-calculator.html?armor='+encodeURIComponent(p.item_id)+(showPiece?'':'&outfit='+encodeURIComponent(v.id));
  $('inspector').querySelector('.heroInfo').append(link);
  const panel=forgePanel({type:'armor',grade:g.grade,active:p,parts:chosen,group:g,initialLevel:previousLevel,fixed:guard?.name_ko});
  panel.dataset.group=g.id;
  const builds=panel.querySelector('.forge-build select');
  const primary=[...builds.options].find(o=>o.text.startsWith(g.classes[0]+' · '));
  const selected=oldPanel?.dataset.group===g.id?oldPanel.querySelector('.forge-build select').value:
    g.mod_id==='fantasy_armor'?primary?.value:null;
  if(selected!=null&&builds.value!==selected){
    builds.value=selected;
    builds.dispatchEvent(new Event('change'));
  }
  $('inspector').querySelector('.armor-forge').append(panel,standardBuilds(g.classes));
  // Keep the same canvas, WebGL context and rotation when the panel or variant changes.
  const view=$('cp-avatar'),level=panel.querySelector('input[type=range]');
  const status=$('avatar-status');
  view.setAttribute('aria-label',title+' 착용 모습. 드래그 또는 방향키로 회전');
  function preview(){
    link.href=base+'&level='+level.value;
    if(!gl)return;
    const items=Object.fromEntries(chosen.map(item=>[item.slot,{item,level:Number(level.value)}]));
    const ids=chosen.map(item=>item.item_id).join('|');
    view.setAttribute('aria-busy','true');
    Avatar.setLoadout(items).then(()=>{
      if(ticket!==previewRevision)return;
      view.dataset.equipped=ids;
      view.setAttribute('aria-busy','false');
      if(status.dataset.loadError){status.textContent='';delete status.dataset.loadError;}
    }).catch(()=>{
      if(ticket!==previewRevision)return;
      view.setAttribute('aria-busy','false');
      status.dataset.loadError='true';
      status.textContent='착용 모델을 불러올 수 없습니다.';
    });
  }
  level.addEventListener('input',preview);
  preview();

}
$('jobs').onclick=e=>{const b=e.target.closest('[data-job]');if(b){state.job=b.dataset.job;selectorControls();drawCards()}};
$('modes').onclick=e=>{const b=e.target.closest('[data-mode]');if(b){state.mode=b.dataset.mode;state.active=null;selectorControls();drawCards()}};
$('cards').onclick=e=>{const b=e.target.closest('[data-entry]');if(b){activate(b.dataset.entry);drawCards()}};
for(const id of ['profile','grade','origin'])$(id).onchange=()=>{state.active=null;drawCards()};
$('query').oninput=()=>{state.active=null;drawCards()};
$('reset').onclick=()=>{for(const id of ['profile','grade','origin','query'])$(id).value='';state.job='';state.mode='set';state.active=null;selectorControls();drawCards()};
$('inspector').onchange=e=>{
  if(e.target.id==='scope'){state.scope=e.target.value;drawDetail()}
  if(e.target.id==='variant'){
    state.variant=Number(e.target.value);
    const p=state.mode==='piece'?pieces.get(state.active):null;
    const g=p?groups.get(p.group_id):groups.get(state.active);
    const v=g.variants[state.variant];
    if(!v.slots[state.slot])state.slot=representative(g,v).slot;
    drawDetail();
  }
};
$('inspector').onclick=e=>{
  if(e.target.closest('[data-whole]')){state.scope='total';drawDetail();return;}
  const slot=e.target.closest('[data-slot]');
  if(slot){
    state.slot=slot.dataset.slot;state.scope='piece';
    drawDetail();
  }

};
selectorControls();drawCards();
});
