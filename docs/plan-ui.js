'use strict';
const PlanUI=(()=>{
 const {mm,number,label,countText}=CutPlan;
 function open(title,download){
  const en=document.documentElement.lang==='en',t=(ko,us)=>en?us:ko;
  const dlg=document.createElement('dialog');
  dlg.id='cutPlan';dlg.setAttribute('data-no-i18n','');dlg.setAttribute('aria-labelledby','cpTitle');
  const el=(tag,cls,txt)=>{const node=document.createElement(tag);node.className=cls;if(txt!=null)node.textContent=txt;return node};
  const $=id=>dlg.querySelector('#cp'+id);
  const button=(txt,cls,fn)=>{const b=el('button',cls,txt);b.onclick=fn;return b};
  const totalParts=n=>t(n+'개 파트',n+(n===1?' part':' parts'));
  const name=title.replace(/[\\/?%*:|"<>]/g,'_').slice(0,100);
  const initial=CutPlan.dimensions(S,false);
  let plan,pages,page=0,active=0,busy=false,abort;
  dlg.innerHTML='<div class="cpHead"><div><h2 id="cpTitle">'+t('제작 도면','Cutting plan')+'</h2><span id="cpName"></span></div>'+
   '<button id="cpClose" class="round" aria-label="'+t('닫기','Close')+'">'+icon('x')+'</button></div>'+
   '<section class="cpSettings"><div><strong id="cpCount"></strong><div id="cpBasis"></div></div>'+
   '<div class="cpOptions"><label>'+t('원본 가로','Print width')+'<span><input id="cpWidth" type="number" min="1" step="0.1" inputmode="decimal"> × <b id="cpHeight"></b> mm</span></label>'+
   '<label>'+t('재단 간격','Clearance')+'<select id="cpGap"><option value="0">0 mm</option><option value="0.3">0.3 mm</option><option selected value="0.5">0.5 mm</option><option value="1">1 mm</option></select></label>'+
   '<label class="cpToggle"><input id="cpShelf" type="checkbox">'+t('선반 포함','Include shelf')+' ('+initial.shelved.length+')</label></div></section>'+
   '<div class="cpNav"><button id="cpMap">'+t('카드별 재단','Card map')+'</button><button id="cpOrder">'+t('레이어 순서','Layer order')+'</button>'+
   '<div class="cpPages"><button id="cpPrev" aria-label="'+t('이전 도면','Previous page')+'">‹</button><span id="cpPage"></span><button id="cpNext" aria-label="'+t('다음 도면','Next page')+'">›</button></div></div>'+
   '<div id="cpBody"></div><div class="cpFoot"><div id="cpStatus" role="status"></div>'+
   '<div class="cpSave"><button id="cpExtras" hidden>'+t('외부만 인쇄 PDF','Print extras')+'</button><button id="cpOriginal">'+t('원본 인쇄 PDF','Print originals')+'</button>'+
   '<button id="cpPNG">'+t('요약 PNG','Summary PNG')+'</button>'+
   '<button id="cpPDF">'+icon('download')+t('요약 PDF','Summary PDF')+'</button></div></div>';
  document.body.appendChild(dlg);
  $('Name').textContent=title;
  $('Width').value=initial.initial;
  $('Shelf').disabled=!initial.shelved.length;
  $('Close').onclick=()=>dlg.close();
  dlg.onclose=()=>{abort?.abort();dlg.remove()};
  dlg.showModal();
  const status=s=>{$('Status').textContent=s};
  $('Map').onclick=()=>show(page);
  $('Order').onclick=()=>show(page,'order');
  $('Prev').onclick=()=>show(page-1);
  $('Next').onclick=()=>show(page+1);
  function calc(){
   const requested=Number($('Width').value);
   const data=CutPlan.build(S,{width:Math.round(requested*10)/10,gap:Number($('Gap').value),shelf:$('Shelf').checked,title,en});
   plan=data;pages=PlanDraw.pages(plan);
   $('Width').max=plan.max;$('Width').value=mm(plan.width);$('Height').textContent=mm(plan.height);
   $('Count').textContent=countText(plan);
   $('Extras').hidden=!plan.externalCount;
   $('Original').textContent=plan.externalCount?t('전체 인쇄 PDF','Print all'):t('원본 인쇄 PDF','Print originals');
   $('Map').textContent=plan.externalCount?t('원본별 재단','Cut by source'):t('카드별 재단','Card map');
   $('Basis').textContent=(plan.exact?t('최소','Minimum'):t('추천','Suggested'))+
    (plan.trimmed?t(' · 배경 포함 재단 '+plan.mainCount+'장',' · '+plan.mainCount+' to cut including backing'):
     t(' · 바탕 1 + 재단 '+(plan.mainCount-1),' · 1 base + '+(plan.mainCount-1)+' to cut'))+
    (plan.externalCount?t(' + 외부 '+plan.externalCount,' + '+plan.externalCount+' extra'):'')+' · '+totalParts(plan.pieces.length);
   $('Order').disabled=!plan.pieces.length;
   show(0);
   if(Math.abs(plan.width-requested)>.051)status(t('A4 도안에 맞게 가로를 '+mm(plan.width)+' mm로 조정했어요.','Width adjusted to '+mm(plan.width)+' mm to fit the A4 template.'))
  }
  function rebuild(){
   try{calc()}catch(err){
    console.warn('Cutting plan',err);
    $('Body').replaceChildren(el('div','cpNote',t('도면을 만들지 못했어요. 조각과 원본을 확인해 주세요.','Cannot build the plan. Check the artwork and pieces.')));
    for(const b of dlg.querySelectorAll('.cpSave button,.cpNav button'))b.disabled=true
   }
  }
  for(const id of ['Width','Gap','Shelf'])$(id).onchange=rebuild;
  $('Width').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
  function sourceInfo(card){
   const line=el('div','cpSource',card.title+' · '+mm(card.w*plan.scale)+' × '+mm(card.h*plan.scale)+' mm');
   line.title=line.textContent;
   return line
  }
  function tile(card){
   const base=card.kind==='base',b=button('',base?'cpTile cpBase':'cpTile',base?()=>zoom(PlanDraw.preview(plan,card)):()=>openCard(card.num));
   const heading=el('div','cpTileTitle');
   heading.append(el('b','',label(plan,card)),el('span','',base?t('바탕','Backing'):totalParts(card.pieces.length)+'  ›'));
   const center=el('div','cpTileCenter'),cv=PlanDraw.preview(plan,card,0,true),list=el('div','cpNames');
   if(base)list.append(el('b','',t('그대로 보관','Keep whole')),el('span','',t('맨 아래에 깔아요.','Use as the base.')));
   for(const p of card.pieces.slice(0,6)){
    const row=el('div','cpName');
    row.append(el('b','',p.tag),el('span','',p.name));if(p.named)row.dataset.noI18n='';row.title=p.name;list.append(row)
   }
   if(card.pieces.length>6)list.append(el('span','','+ '+(card.pieces.length-6)));
   center.append(cv,list);b.append(heading);
   if(card.external){b.classList.add('cpExtra');b.append(sourceInfo(card))}
   b.append(center);return b
  }
  function overview(cards){
   const area=$('Body'),grid=el('div','cpGrid');
   const msg=plan.pieces.length?legend():
    plan.shelfCount?t('선반 포함을 켜면 선반에 둔 파트까지 계산해요.','Turn on Include shelf to plan the parts on your shelf.'):
    t('그림을 오려 작업대에 올리면 필요한 장수와 재단선이 여기에 표시돼요.','Cut and place parts to see their outlines and required copies.');
   area.append(el('div','cpNote',msg));
   for(const card of cards)grid.append(tile(card));
   area.append(grid)
  }
  function partRow(p){
   const row=el('div','cpPart'),cv=surface(120,104),txt=el('span','cpCaption');
   PlanDraw.thumb(cv.getContext('2d'),p,0,0,120,104);
   txt.append(el('b','',p.name));if(p.named)txt.firstChild.dataset.noI18n='';
   row.append(el('b','cpID',p.tag),cv,txt);
   return row
  }
  function zoom(cv){
   const overlay=el('dialog','cpZoom'),close=button(t('닫기','Close'),'cpZoomClose',()=>overlay.close());
   overlay.append(cv,close);document.body.appendChild(overlay);
   overlay.onclose=()=>overlay.remove();overlay.showModal();
   cv.onclick=()=>cv.classList.toggle('cpLarge');
   overlay.onclick=e=>{if(e.target===overlay)overlay.close()}
  }
  function detail(card,focus){
   const area=$('Body'),wrap=el('div','cpGuide'),left=button('','cpDiagram',()=>zoom(PlanDraw.preview(plan,card,active))),
    right=el('div','cpDetail'),list=el('div','cpList');
   left.title=t('크게 보기','Enlarge');left.setAttribute('aria-label',left.title);
   right.append(el('h3','',label(plan,card)+'  ·  '+totalParts(card.pieces.length)));
   if(card.external)right.append(sourceInfo(card));
   right.append(list);
   const update=id=>{
    active=active===id?0:id;
    left.replaceChildren(PlanDraw.preview(plan,card,active));
    for(const [i,btn] of [...list.children].entries())btn.setAttribute('aria-pressed',String(card.pieces[i].num===active))
   };
   for(const p of card.pieces){
    const b=button('','cpPartBtn',()=>update(p.num));
    b.append(partRow(p));list.append(b)
   }
   update(focus);wrap.append(left,right);area.append(wrap)
  }
  function assembly(){
   const area=$('Body');
   area.append(el('div','cpNote',legend()));
   for(const p of plan.order){
    const b=button('','cpAssemble',()=>openCard(p.card,p.num));
    b.append(partRow(p),el('b','cpLink',label(plan,plan.cards[p.card-1])+'  ›'));
    area.append(b)
   }
  }
  function legend(){
   const notes=[t('아래 → 위','Bottom to top')];
   if(plan.layers<plan.pieces.filter(p=>!p.shelf).length)notes.push(t('같은 번호는 같은 층','Same number, same layer'));
   if(plan.shelfCount&&plan.shelf)notes.push(t('S는 선반','S = shelf'));
   if(plan.borderCount)notes.push(t('재단 간격이 충분하면 테두리와 안쪽 조각을 한 장에서 잘라요.','A border and inner parts can share a card if the cutting clearance allows.'));
   if(plan.pieces.some(p=>p.frame&&p.external))notes.push(t('장식 프레임은 외부 인쇄물로 따로 계산해요.','Decorative frames count as extra prints.'));
   else if(plan.externalCount)notes.push(t('외부 이미지는 원본별로 따로 계산해요. 실물 카드가 있으면 외부만 인쇄하세요.','Extra images are counted by source. Already have the cards? Print just the extras.'));
   return notes.join('   ·   ')
  }
  function openCard(num,focus=0){
   const index=pages.findIndex(entry=>entry.cards.includes(plan.cards[num-1]));
   show(index,'detail',num,focus)
  }
  function show(index,view='map',num=0,focus=0){
   if(busy||!pages[index])return;
   page=index;active=0;
   const area=$('Body'),entry=pages[index],onMap=view==='map';
   $('Page').parentElement.hidden=!onMap||pages.length<2;
   $('Page').textContent=(page+1)+' / '+pages.length;
   $('Prev').disabled=!page;$('Next').disabled=page===pages.length-1;
   $('Map').setAttribute('aria-pressed',String(onMap));
   $('Order').setAttribute('aria-pressed',String(view==='order'));
   area.replaceChildren();
   if(onMap)overview(entry.cards);
   else if(view==='order')assembly();
   else detail(plan.cards[num-1],focus);
   area.scrollTop=0;
   status(t('요약 도면 '+pages.length+'쪽','Summary · '+pages.length+(pages.length===1?' page':' pages'))+
    (plan.borderCount?t('  ·  테두리 포함','  ·  Borders included'):'')+
    (plan.frameCount?t('  ·  프레임 포함','  ·  Frames included'):''))
  }
  async function save(mode){
   if(busy)return;
   busy=true;abort=new AbortController();
   const sections=dlg.querySelectorAll('.cpSettings,.cpNav,#cpBody,.cpSave');
   for(const s of sections)s.inert=true;
   try{
    let file,suffix;
    if(mode==='png'){
     const cv=pages[page]();
     file=await new Promise(resolve=>cv.toBlob(resolve,'image/png'));cv.width=cv.height=1;
     suffix='-Summary'+(pages.length>1?'-'+number(page+1):'')+'.png'
    }else{
     const extras=mode==='extras',originals=mode==='original'||extras;
     file=await PlanPDF.create(originals?PlanDraw.originals(plan,extras):pages,
      f=>status(t('PDF 만드는 중  ','Creating PDF  ')+Math.round(f*100)+'%'),abort.signal);
     suffix=extras?'-Extras.pdf':originals?'-Originals.pdf':'-Summary.pdf'
    }
    if(!file)throw Error('Empty file');
    if(!dlg.open)return;
    download(file,name+suffix);
    if(mode==='extras')status(t('외부 '+plan.externalCount+'장 · 100%로 인쇄하세요.','Print extra images at 100%.'));
    else if(mode==='original')status(countText(plan)+t(' · 100%로 인쇄하세요.',' · Print at 100%.'));
    else status(t('요약 도면을 저장했어요.','Summary saved.'))
   }catch(err){
    if(!abort.signal.aborted){console.warn('Plan export',err);status(t('저장하지 못했어요. 다시 시도해 주세요.','Export failed. Please try again.'))}
   }finally{busy=false;for(const s of sections)s.inert=false}
  }
  $('Extras').onclick=()=>save('extras');
  $('PNG').onclick=()=>save('png');$('PDF').onclick=()=>save('pdf');$('Original').onclick=()=>save('original');
  rebuild()
 }
 return Object.freeze({open})
})();
