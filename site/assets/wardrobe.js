'use strict';
const look = id => document.getElementById(id);
const themes = {
  all: {label: '전체'},
  shop: {label: '중세 · 왕국 상점', badge: '왕국 상점', about: '왕국 상점에 어울리는 중세풍 의상과 장식입니다.'},
  special: {label: '비중세 · 스페셜 뽑기', badge: '★ 스페셜 뽑기', about: '스페셜 뽑기 분류에 속하는 테마 치장입니다.'},
  rare: {label: '중세 희귀 · 레이드', badge: '희귀 · 레이드', about: '탐험과 레이드에서 얻는 희귀 외형입니다.'}
};
const categories = {all:'전체', back:'날개/등', head:'머리/모자', face:'얼굴/안경', animal:'동물귀/장식', neck:'목/소품', set:'세트 의상', clothes:'단품 의상', pet:'어깨 펫', aura:'이동 오라', tail:'꼬리'};
const partNames = {head:'머리', chest:'상의', legs:'하의', feet:'신발'};
const library = new Map(WARDROBE_RELEASE.map(r=>[r.key,r]));
for (const entry of COSMETICS_MASTER_CATALOG.items) library.set(entry.key,{...library.get(entry.key),...entry});
const allLooks = [...library.values()];
const perPage = 18;
const signatures = allLooks.filter(r=>r.signature);
const tierNames = {1:'일반',2:'희귀',3:'특급'};
const isAnimated = row => Boolean(row.hasAnimation || row.motion);

let theme = 'all', filter = 'all', page = 0, rows = [], chosen = allLooks[0], angle;
const compact = s => (s||'').normalize('NFC').replace(/\s+/g,'').toLocaleLowerCase('ko');
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function badge(node,row) {
  node.className = 'acquisition '+row.theme;
  node.textContent = themes[row.theme].badge;
}
function views(row) {
  const result = [];
  if (row.front) result.push(['front','착용 앞모습',row.front]);
  if (row.rear) result.push(['rear','착용 뒷모습',row.rear]);
  if (row.item) result.push(['item',row.format==='model'?'모형 앞면':'아이템 모습',row.item]);
  if (row.itemRear) result.push(['itemRear','모형 뒷면',row.itemRear]);
  if (row.detail) result.push(['detail','확대 보기',row.detail]);
  if (row.companionFront) result.push(['companionFront','동반 요정 정면',row.companionFront],['companionRear','동반 요정 후면',row.companionRear]);
  if (row.motion) result.push(['motion',row.motionLabel||'애니메이션',row.motion]);
  return result;
}
function selectRow(row) {
  chosen = row;
  angle = row.preferredView || (row.rear && ['back','tail'].includes(row.category) ? 'rear' : row.front ? 'front' : 'item');
}
function previewImage(row) {
  return row.signature && row.detail ? row.detail : row.item || row.front;
}
function drawView() {
  const options=views(chosen);
  const [key,label,file]=options.find(v=>v[0]===angle)||options[0];
  const movie=look('outfit-motion'),picture=look('outfit');
  const video=key==='motion' && /\.(mp4|webm)$/i.test(file);
  movie.hidden=!video;
  picture.hidden=video;
  if(video) {
    if(movie.getAttribute('src')!==file){movie.src=file;movie.load();}
    movie.setAttribute('aria-label',chosen.name+' 애니메이션');
  } else {
    if(movie.hasAttribute('src')){movie.pause();movie.removeAttribute('src');movie.load();}
    picture.src=file;picture.alt=chosen.name+' '+label;
  }
  look('angle-name').textContent=label;
  look('portrait').dataset.view=key;
  for (const b of look('angles').children) b.setAttribute('aria-pressed',String(b.dataset.angle===key));
}
function paintLook() {
  const row=chosen;
  badge(look('outfit-theme'),row);
  look('outfit-animated').hidden=!isAnimated(row);
  const description=look('outfit-animation');
  description.textContent=row.animationDesc||'';
  description.hidden=!description.textContent;
  look('outfit-kind').textContent=categories[row.category]+(row.kind==='partial'?' · 부분 세트':'');
  look('outfit-name').textContent=row.name;
  look('outfit-source').textContent=(row.seasonTier?'시즌 1 '+tierNames[row.seasonTier]+' 보상입니다.':themes[row.theme].about)+(row.variantOf?' '+row.variantOf+'의 변형입니다.':'');
  const angles=look('angles');angles.replaceChildren();
  for(const [key,label] of views(row)){
    const b=el('button',label);b.dataset.angle=key;
    b.onclick=()=>{angle=key;drawView();};angles.append(b);
  }
  const parts=look('outfit-parts');parts.replaceChildren();
  const components=row.parts?.map(p=>[p.wing?'날개':partNames[p.part]||p.part,p.label])||[['착용 부위',row.slot]];
  for(const [label,name] of components){
    const cell=el('div');cell.append(el('dt',label),el('dd',name));parts.append(cell);
  }
  drawView();
}
function filterRows() {
  const query=compact(look('costume-search').value),animated=look('motion-only').checked;
  rows=allLooks.filter(r=>(theme==='all'||r.theme===theme)&&(filter==='all'||r.category===filter)&&(!animated||isAnimated(r))&&(!look('signature-only').checked||r.signature)&&
    [r.name,r.alias,r.slot,r.variantOf,r.animationDesc,categories[r.category],...(r.parts||[]).flatMap(p=>[p.label,p.wing?'날개':partNames[p.part]])].some(s=>compact(s).includes(query)));
  if(rows.length&&!rows.includes(chosen))selectRow(rows[0]);
  look('fitting').hidden=!rows.length;
  if(rows.length)paintLook();else look('outfit-motion').pause();
  page=0;showPage();
}
function showPage(){
  look('wardrobe-count').textContent=rows.length.toLocaleString('ko')+'종';
  for(const b of look('wardrobe-filters').children)b.setAttribute('aria-pressed',String(b.dataset.filter===filter));
  for(const b of look('theme-tabs').children)b.setAttribute('aria-pressed',String(b.dataset.theme===theme));
  const results=look('outfits');results.replaceChildren();
  for(const row of rows.slice(page*perPage,(page+1)*perPage)){
    const b=el('button',null,'outfit-card'),im=el('img'),copy=el('span',null,'card-copy'),tag=el('small'),name=el('strong',row.name);
    im.src=previewImage(row);im.alt='';im.loading='lazy';b.dataset.format=row.signature?'detail':row.item?'object':'photo';badge(tag,row);
    copy.append(tag,name);
    if(isAnimated(row)){
      copy.append(el('small','✦ 애니메이션','motion-badge'));
      if(row.animationDesc)copy.append(el('span',row.animationDesc,'card-motion'));
    }
    b.append(im,copy);b.setAttribute('aria-pressed',String(chosen===row));
    b.onclick=()=>{selectRow(row);paintLook();showPage();look('fitting').scrollIntoView({block:'start'});};results.append(b);
  }
  if(!rows.length){
    const blank=el('div',null,'wardrobe-empty');
    blank.append(el('p',look('motion-only').checked?'이 조건에 등록된 애니메이션 치장이 없습니다.':'조건에 맞는 치장템이 없습니다.'));
    const reset=el('button','전체 보기');reset.onclick=()=>{theme=filter='all';look('costume-search').value='';look('motion-only').checked=false;look('signature-only').checked=false;filterRows();};blank.append(reset);results.append(blank);
  }
  const end=Math.ceil(rows.length/perPage);look('page-number').textContent=end?(page+1)+' / '+end:'0 / 0';
  look('previous').disabled=page===0;look('next').disabled=page+1>=end;
}
for(const [key,group] of Object.entries(themes)){
  const b=el('button',group.label);b.dataset.theme=key;
  b.onclick=()=>{theme=key;filterRows();};look('theme-tabs').append(b);
}
for(const [key,label] of Object.entries(categories)){
  const b=el('button',label);b.dataset.filter=key;b.onclick=()=>{filter=key;filterRows();};look('wardrobe-filters').append(b);
}
look('signature-only').onchange=filterRows;look('motion-only').onchange=filterRows;look('costume-search').oninput=filterRows;
for(const [id,delta] of [['previous',-1],['next',1]])look(id).onclick=()=>{page+=delta;showPage();look('collection').scrollIntoView();};
look('wardrobe-total').textContent='치장 외형 '+allLooks.length.toLocaleString('ko')+'종';
function openFeatured(row){
  theme=filter='all';look('costume-search').value='';
  if(!row.signature)look('signature-only').checked=false;
  if(!isAnimated(row))look('motion-only').checked=false;
  selectRow(row);filterRows();page=Math.floor(rows.indexOf(row)/perPage);showPage();
  look('outfit-name').setAttribute('tabindex','-1');look('outfit-name').focus({preventScroll:true});look('fitting').scrollIntoView({block:'start'});
}
function buildFeatures(){
  const rail=look('signature-rail');
  for(const row of signatures){
    const button=el('button',null,'signature-card'),image=el('img'),label=el('span',null,'signature-caption');
    image.src=row.detail||previewImage(row);image.alt='';image.loading='lazy';
    label.append(el('small',categories[row.category]),el('strong',row.name));
    button.append(image,label);button.setAttribute('aria-label',row.name+' 상세 보기');button.onclick=()=>openFeatured(row);rail.append(button);
  }
  function trackRail(){
    const nodes=[...rail.children],bounds=rail.getBoundingClientRect();
    const inView=nodes.filter(n=>{const rect=n.getBoundingClientRect();return rect.left>=bounds.left-2 && rect.right<=bounds.right+2;});
    if(inView.length)look('rail-position').textContent=(nodes.indexOf(inView[0])+1)+'–'+(nodes.indexOf(inView.at(-1))+1)+' / '+nodes.length+'종';
    look('rail-prev').disabled=rail.scrollLeft<=2;
    look('rail-next').disabled=rail.scrollWidth-rail.clientWidth-rail.scrollLeft<=2;
  }
  for(const [id,step] of [['rail-prev',-1],['rail-next',1]]){
    look(id).onclick=()=>rail.scrollBy({left:step*rail.clientWidth,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  rail.onscroll=trackRail;new ResizeObserver(trackRail).observe(rail);trackRail();
  look('show-signatures').onclick=()=>{
    theme=filter='all';look('costume-search').value='';look('signature-only').checked=true;look('motion-only').checked=true;
    filterRows();look('gallery-controls').scrollIntoView({block:'start'});look('signature-only').focus({preventScroll:true});
  };
  for(const [tier,percent] of [[3,3],[2,17],[1,80]]){
    const group=el('div',null,'reward-tier tier-'+tier),heading=el('span',null,'reward-grade'),names=el('div',null,'reward-links');
    heading.append(el('small',tierNames[tier]),el('strong',percent+'%'));
    for(const row of allLooks.filter(r=>r.seasonTier===tier)){
      const button=el('button',row.name);button.onclick=()=>openFeatured(row);names.append(button);
    }
    group.append(heading,names);look('season-rewards').append(group);
  }
}
buildFeatures();selectRow(chosen);filterRows();
