'use strict';
const PlanUI=(()=>{
 const {mm,number,label,countText,shift,material}=CutPlan;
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
   '<div class="cpNav"><button id="cpMap">'+t('카드별 재단','Card map')+'</button><button id="cpOrder">'+t('조립 순서','Assembly')+'</button>'+
   '<div class="cpPages"><button id="cpPrev" aria-label="'+t('이전 도면','Previous page')+'">‹</button><span id="cpPage"></span><button id="cpNext" aria-label="'+t('다음 도면','Next page')+'">›</button></div></div>'+
   '<div id="cpBody"></div><div class="cpFoot"><div id="cpStatus" role="status"></div>'+
   '<div class="cpSave"><button id="cpOriginal">'+t('원본 인쇄 PDF','Print originals')+'</button>'+
   '<button id="cpPNG">'+t('현재 도면 PNG','Page PNG')+'</button>'+
   '<button id="cpPDF">'+icon('download')+t('전체 도면 PDF','Plan PDF')+'</button></div></div>';
  document.body.appendChild(dlg);
  $('Name').textContent=title;
  $('Width').value=initial.initial;
  $('Shelf').disabled=!initial.shelved.length;
  $('Close').onclick=()=>dlg.close();
  dlg.onclose=()=>{abort?.abort();dlg.remove()};
  dlg.showModal();
  const status=s=>{$('Status').textContent=s};
  const go=(type,key)=>show(pages.findIndex(p=>p.type===type&&(!key||p.key===key)));
  $('Map').onclick=()=>go('overview');
  $('Order').onclick=()=>go('assembly');
  $('Prev').onclick=()=>show(page-1);
  $('Next').onclick=()=>show(page+1);
  function calc(){
   const requested=Number($('Width').value);
   const data=CutPlan.build(S,{width:Math.round(requested*10)/10,gap:Number($('Gap').value),shelf:$('Shelf').checked,title,en});
   plan=data;pages=PlanDraw.pages(plan);
   $('Width').max=plan.max;$('Width').value=mm(plan.width);$('Height').textContent=mm(plan.height);
   $('Count').textContent=countText(plan);
   $('Basis').textContent=(plan.exact?t('최소','Minimum'):t('추천','Suggested'))+
    t(' · 바탕 1 + 재단 '+(plan.count-1),' · 1 base + '+(plan.count-1)+' to cut')+' · '+totalParts(plan.pieces.length);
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
  function tile(card){
   const base=card.kind==='base',b=button('',base?'cpTile cpBase':'cpTile',base?()=>zoom(PlanDraw.preview(plan,card)):()=>go('guide',card.num));
   const heading=el('div','cpTileTitle');
   heading.append(el('b','',label(plan,card)),el('span','',base?t('바탕','Backing'):totalParts(card.pieces.length)+'  ›'));
   const center=el('div','cpTileCenter'),cv=PlanDraw.preview(plan,card,0,true),list=el('div','cpNames');
   if(base)list.append(el('b','',t('그대로 보관','Keep whole')),el('span','',t('맨 아래에 깔아요.','Use as the base.')));
   for(const p of card.pieces.slice(0,6)){
    const row=el('div','cpName');
    row.append(el('b','',number(p.num)),el('span','',p.name));row.title=p.name;list.append(row)
   }
   if(card.pieces.length>6)list.append(el('span','','+ '+(card.pieces.length-6)));
   center.append(cv,list);b.append(heading,center);return b
  }
  function overview(key){
   const area=$('Body'),grid=el('div','cpGrid');
   const msg=plan.pieces.length?t('같은 카드에 진하게 표시된 부위를 함께 오리세요. 카드를 누르면 재단선이 보여요.',
    'Cut the full-color parts together. Open a card for its numbered guide.'):
    plan.shelfCount?t('선반 포함을 켜면 선반에 둔 파트까지 계산해요.','Turn on Include shelf to plan the parts on your shelf.'):
    t('그림을 오려 작업대에 올리면 필요한 장수와 재단선이 여기에 표시돼요.','Cut and place parts to see their outlines and required copies.');
   area.append(el('div','cpNote',msg));
   for(const card of plan.cards.slice(key-1,key+5))grid.append(tile(card));
   area.append(grid)
  }
  function partRow(p){
   const row=el('div','cpPart'),cv=surface(120,104),txt=el('span','cpCaption');
   PlanDraw.thumb(cv.getContext('2d'),p,0,0,120,104);
   txt.append(el('b','',p.name),el('small','',material(plan,p)));
   row.append(el('b','cpID',number(p.num)),cv,txt);
   return row
  }
  function zoom(cv){
   const overlay=el('dialog','cpZoom'),close=button(t('닫기','Close'),'cpZoomClose',()=>overlay.close());
   overlay.append(cv,close);document.body.appendChild(overlay);
   overlay.onclose=()=>overlay.remove();overlay.showModal();
   cv.onclick=()=>cv.classList.toggle('cpLarge');
   overlay.onclick=e=>{if(e.target===overlay)overlay.close()}
  }
  function guide(card){
   const area=$('Body'),wrap=el('div','cpGuide'),left=button('','cpDiagram',()=>zoom(PlanDraw.preview(plan,card,active))),
    right=el('div','cpDetail'),list=el('div','cpList'),hint=el('p','cpHelp');
   left.title=t('크게 보기','Enlarge');left.setAttribute('aria-label',left.title);
   right.append(el('h3','',label(plan,card)+'  ·  '+totalParts(card.pieces.length)),
    el('p','cpHelp',t('부위를 눌러 원본에서 위치를 확인하세요.','Select a part to isolate it on the print.')),list,hint);
   const update=p=>{
    active=p&&p.num!==active?p.num:0;
    left.replaceChildren(PlanDraw.preview(plan,card,active));
    for(const [i,btn] of [...list.children].entries())btn.setAttribute('aria-pressed',String(card.pieces[i].num===active));
    if(!active)hint.textContent=t('번호는 조립 순서예요. 한 번호에 떨어진 윤곽이 여러 개일 수 있어요.','Numbers show assembly order. A part may contain several outlines.');
    else hint.textContent=p.conflicts.length?t('같은 장에서 오릴 수 없는 번호  ','Needs a different copy from  ')+p.conflicts.map(number).join(', '):
     t('다른 파트와 겹치지 않아요.','Clear of every other part.')
   };
   for(const p of card.pieces){
    const b=button('','cpPartBtn',()=>update(p)),r=PlanDraw.shape(p);
    b.append(partRow(p),el('small','',mm(r.w*plan.scale)+' × '+mm(r.h*plan.scale)+' mm'));
    list.append(b)
   }
   update();wrap.append(left,right);area.append(wrap)
  }
  function assembly(key){
   const area=$('Body');
   area.append(el('div','cpNote',t('카드 01 위에 번호순으로 붙이세요. 화살표는 원래 위치에서 옮긴 거리예요.','Start on card 01. Arrows show offsets from the printed position.')));
   for(const p of plan.pieces.slice(key-1,key+14)){
    const b=button('','cpAssemble',()=>{go('guide',p.card);const index=plan.cards[p.card-1].pieces.indexOf(p);dlg.querySelectorAll('.cpPartBtn')[index]?.click()});
    b.append(partRow(p),el('span','cpMove',shift(plan,p)),el('b','cpLink',label(plan,plan.cards[p.card-1])+'  ›'));
    area.append(b)
   }
  }
  function show(index){
   if(busy||!pages[index])return;
   page=index;active=0;
   const entry=pages[page],area=$('Body');
   $('Page').textContent=(page+1)+' / '+pages.length;
   $('Prev').disabled=!page;$('Next').disabled=page===pages.length-1;
   $('Map').setAttribute('aria-pressed',String(entry.type!=='assembly'));
   $('Order').setAttribute('aria-pressed',String(entry.type==='assembly'));
   area.replaceChildren();
   if(entry.type==='overview')overview(entry.key);
   else if(entry.type==='assembly')assembly(entry.key);
   else if(entry.type==='template'||pages[page-1]?.key===entry.key&&pages[page-1]?.type==='guide'){
    const img=entry();img.className='cpFull';img.onclick=()=>zoom(entry());area.append(img)
   }else guide(plan.cards[entry.key-1]);
   area.scrollTop=0;
   status(t('원본 가로는 테두리를 뺀 그림 기준이에요. PDF는 100%로 인쇄하세요.','Width excludes the virtual border. Print PDFs at 100%.'))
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
     suffix='-CutPlan-'+number(page+1)+'.png'
    }else{
     const originals=mode==='original';
     file=await PlanPDF.create(originals?PlanDraw.originals(plan):pages,
      f=>status(t('PDF 만드는 중  ','Creating PDF  ')+Math.round(f*100)+'%'),abort.signal);
     suffix=originals?'-Originals.pdf':'-CutPlan.pdf'
    }
    if(!file)throw Error('Empty file');
    if(!dlg.open)return;
    download(file,name+suffix);
    status(mode==='original'?t('재단선 없는 원본 '+plan.count+'장을 담았어요. 프레임 용지는 별도예요.','Included '+plan.count+' clean copies. Mats are separate.'):t('도면을 저장했어요.','Plan saved.'))
   }catch(err){
    if(!abort.signal.aborted){console.warn('Plan export',err);status(t('저장하지 못했어요. 다시 시도해 주세요.','Export failed. Please try again.'))}
   }finally{busy=false;for(const s of sections)s.inert=false}
  }
  $('PNG').onclick=()=>save('png');$('PDF').onclick=()=>save('pdf');$('Original').onclick=()=>save('original');
  rebuild()
 }
 return Object.freeze({open})
})();
