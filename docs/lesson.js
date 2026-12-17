'use strict';
// The shared workshop reads these stencils from the original illustration.
// Practice and Example have independent save slots.
const LessonPattern=designs.fox.cuts;
const Lesson=(()=>{
 const tips=[
  ['달을 띄워요','초승달을 한 장 올려요. T를 누르면 아래 카드에 검은 테이프로 붙어요.','Lift the moon','Place the crescent moon. Press T to tape it to the card.'],
  ['별빛을 더해요','별빛을 얹고 간격을 0.3 mm로 줄이면 달이 더 가까워 보여요.','Light the stars','Place the stars and reduce the gap to 0.3 mm so the moon stands out.'],
  ['꼬리를 먼저 놓아요','꼬리를 올리고 오른쪽 버튼을 누른 채 돌려 가장자리를 살펴보세요.','Start with the tail','Add the tail. Right-drag to check its edge from the side.'],
  ['여우를 올려요','꼬리 위에 얼굴과 몸을 겹쳐요. 구부리기로 볼을 살짝 올려도 좋아요.','Place the fox','Layer the fox over its tail. Try Bend to round out the cheeks.'],
  ['스카프를 매요','스카프를 올리고 별 장식에 부분 레진을 한 방울 찍어 보세요.','Tie the scarf','Add the scarf and try a spot of clear resin on the star pin.'],
  ['버섯을 심어요','왼쪽 아래 버섯을 올려요. 받침이 잘 닿는지 옆으로 돌려 보세요.','Plant mushrooms','Layer the mushrooms at bottom left. Rotate to check their support.'],
  ['꽃으로 마무리해요','오른쪽 꽃을 올리고 펼치기를 눌러 일곱 조각을 확인하세요.','Finish with daisies','Add the flowers on the right. Use Explode to inspect all seven pieces.']
 ];
 const stages=LessonPattern.map(({id},i)=>{
  const [title,help,heading,instruction]=tips[i];
  English.add({[title]:heading,[help]:instruction,[(i+1)+'　'+title]:(i+1)+' · '+heading});
  return {title,help,ids:[id],hero:id}
 });
 const card=designs.foxshow={...designs.fox,id:'foxshow',title:'별밤의 여우 완성 예시',start:LessonPattern.map(p=>p.id),hero:'scarf'};
 const lab={...card,id:'foxlab',title:'여우 조립 연습',start:[],hero:'base'};
 Object.defineProperty(designs,lab.id,{value:lab});
 const gaps=[.5,.3,.7,1,.4,.8,.7];
 function piece(p){
  const {id,name}=p;
  const l={id,part:id,name,x:0,y:0,hidden:false,gap:gaps[LessonPattern.indexOf(p)],bond:'black',resin:id==='star'?1:0};
  if(['tail','fox','scarf'].includes(id)){
   l.ops=[{mode:'raise',all:true,instant:true,sculpt:true,force:id==='fox' ? .17 : .11,radius:70,points:[]},
    {mode:'edge',all:true,instant:true,sculpt:true,force:.22,radius:9,points:[]}]
  }
  return l
 }
 function build(d,base){
  const parts=LessonPattern.map(piece);
  return d===lab?{layers:[base],tray:parts,selected:'base',trayPick:parts[0].id}:
   {layers:[base,...parts],tray:[],selected:card.hero}
 }
 return {card,lab,stages,piece,build}
})();
