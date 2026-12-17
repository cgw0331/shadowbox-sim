'use strict';
const requests={
 fox:{
  title:'여우가 찾은 별',
  text:'동생이 처음으로 별똥별을 봤어요. 그날 밤을 기억할 수 있게, 별은 무지갯빛으로 빛나고 여우의 스카프는 톡 튀어나오게 만들어 줄래요?',
  goals:[['별빛을 오려 카드에 올리기','star'],['별빛에 오팔 레진 입히기','star',l=>l.glaze?.length?Varnish.has(l,S.sprite(l),2):l.resin===2],['스카프를 오려 2 mm 이상 띄우기','scarf',l=>l.gap>=2]]
 },
 bunny:{
  title:'나비를 만난 오후',
  text:'정원에서 만난 토끼를 봄 소풍 기념으로 간직하고 싶어요. 리본은 도톰하게, 딸기는 이슬이 맺힌 것처럼 반짝이게 해 주세요.',
  goals:[['리본을 오려 2.5 mm 이상 띄우기','bow',l=>l.gap>=2.5],['딸기에 투명 레진 입히기','strawberries',l=>l.glaze?.length?Varnish.has(l,S.sprite(l),1):l.resin===1],['나비를 1.5 mm 이상 띄우기','butterfly',l=>l.gap>=1.5]]
 },
 whale:{
  title:'노을을 건너는 배',
  text:'작은 종이배가 고래와 나란히 여행을 떠나는 장면을 선물하고 싶어요. 배는 파도 위에, 파도는 햇빛을 받아 반짝이게 부탁해요.',
  goals:[['가슴지느러미를 오려 올리기','fin'],['종이배를 앞 파도보다 위에 놓기','boat',(l,ls)=>ls.some(p=>p.part==='wave'&&ls.indexOf(l)>ls.indexOf(p))],['앞 파도에 투명 레진 입히기','wave',l=>l.glaze?.length?Varnish.has(l,S.sprite(l),1):l.resin===1]]
 }
};
function checks(){
 const req=requests[current?.id];if(!req)return [];
 const ls=Assembly.flatten(S.layers.filter(l=>!l.hidden)).filter(l=>!l.hidden);
 return req.goals.map(([message,id,test])=>({message,done:ls.some(l=>l.part===id&&(!test||test(l,ls)))}))
}
function updateLetter(){
 let active=quest===current?.id&&!S.solo,done=get('stamps',[]).includes(current?.id),btn=byId('objective');
 byId('letter').hidden=!requests[current?.id];
 byId('letter').classList.toggle('gold',done);
 byId('letter').classList.toggle('accepted',quest===current?.id);
 byId('hint').style.visibility=active?'hidden':'visible';btn.hidden=!active;
 if(!active)return;
 const list=checks(),next=list.find(g=>!g.done);
 btn.innerHTML=icon(next?'check':'spark')+(next?list.filter(v=>v.done).length+'/3 · '+next.message:'의뢰 완성 · 도장 받기');
 btn.classList.toggle('stamp',!next)
}
function openLetter(){
 const req=requests[current.id];if(!req)return;
 const results=checks(),allDone=results.every(v=>v.done),working=quest===current.id,stamps=get('stamps',[]);
 show('제작 의뢰','<article class="mail"><span>'+current.title+'</span><h3>'+req.title+'</h3><p>'+req.text+'</p><section>'+results.map(g=>'<div class="'+(g.done?'met':'')+'"><i>'+(g.done?icon('check'):'')+'</i>'+g.message+'</div>').join('')+'</section></article><p class="modalnote">도안마다 의뢰가 하나씩 있어요. 지금까지 받은 도장 '+stamps.length+' / 3</p><div class="dialogActions">'+(working?'<button class="secondary" id="relax">자유 제작</button>':'')+'<button class="cta" id="accept">'+(allDone?'도장 받기':working?'계속 만들기':'의뢰 시작')+'</button></div>');
 action('accept',()=>{
  hide();
  if(allDone){
   quest=null;
   if(!stamps.includes(current.id))put('stamps',[...stamps,current.id]);
   updateLetter();sound('finish');toast('✦  '+req.title+' · 의뢰 완료!',3300);
   const seal=document.createElement('div');seal.className='seal';seal.innerHTML=icon('spark')+'<b>의뢰 완료</b>';main.appendChild(seal);setTimeout(()=>seal.remove(),1800)
  }else{quest=current.id;setView(false);sound()}
 });
 action('relax',()=>{hide();quest=null;updateLetter()})
}
byId('letter').onclick=openLetter;byId('objective').onclick=openLetter
