'use strict';
// Achievements belong to this browser, never to a shared .SB file. A score is
// a fresh measurement. Its thresholds are independent, permanent milestones.
const Achievements=(()=>{
 const awards=[
  ['first','첫 작품','First creation','조각을 올려 작품 완성하기','Finish a piece with a cutout','layers',r=>[r.count,1]],
  ['score70','장인의 시작','Getting started','완성도 70점 이상','Score 70 or more','pen',r=>[r.score,70]],
  ['score80','실력자','Expert','완성도 80점 이상','Score 80 or more','spark',r=>[r.score,80]],
  ['score90','금손','Golden touch','완성도 90점 이상','Score 90 or more','trophy',r=>[r.score,90]],
  ['score95','명작의 탄생','Masterpiece','완성도 95점 이상','Score 95 or more','medal',r=>[r.score,95]],
  ['delicate','섬세한 손길','Delicate touch','난이도 ★3 이상에서 80점 달성','Score 80 with 3 or more stars','scissors',r=>[r.score,80,r.stars>=3]],
  ['extreme','한계에 도전','Take it to the limit','난이도 ★5 작품 완성하기','Finish a 5-star project','height',r=>[r.stars,5]],
  ['trail','인간 레이저 커터','Human laser cutter','한 작품의 재단선 길이 200cm 이상','Cut 200 cm in one project','scissors',r=>[r.cutCm,200]],
  ['economy','작은 거장','Small wonders','바탕 포함 3장 이하로 80점 달성','Score 80 using up to 3 sheets including the base','cards',r=>[r.score,80,r.sheets>0&&r.sheets<=3]],
  ['minimal','미니멀리스트','Minimalist','조각 10개 이하로 80점 달성','Score 80 with up to 10 cutouts','solo',r=>[r.score,80,r.count<=10]],
  ['sculpt','입체의 마술사','Paper sculptor','입체 표현 25점 달성','Earn 25 points for shaping','cube',r=>[r.quality[2],25]],
  ['edges','깔끔한 마감','Polished edges','마감 처리 15점 달성','Earn 15 points for finishing','brush',r=>[r.quality[3],15]],
  ['original','나만의 작품','My own artwork','내 그림을 불러와 85점 달성','Score 85 with imported artwork','gallery',r=>[r.score,85,r.original]],
  ['master','장인의 경지','Master artisan','난이도 ★5에서 95점 달성','Score 95 on a 5-star project','medal',r=>[r.score,95,r.stars===5]]
 ].map(([id,ko,en,goal,goalEn,symbol,metric])=>({id,ko,en,goal,goalEn,symbol,metric}));
 const memory=new Map();
 let temporary=false;
 const stamp=id=>'achievement.'+id;
 const read=k=>memory.get(k)??get(k,null);
 function store(k,data){
  if(!put(k,data)){temporary=true;memory.set(k,data)}
 }
 function earned(a){return read(stamp(a.id))}
 function progress(a,r){
  const [n,max,extra=true]=a.metric(r);
  return {n,max,extra,ready:r.eligible&&n>=max&&extra}
 }
 function grade(n){return n>=95?'S+':n>=90?'S':n>=80?'A':n>=70?'B':n>=50?'C':'D'}
 // Ignore selection, language, names and revision tokens. A stock preview
 // must not yield awards simply by being opened, renamed, or saved again.
 function starterOnly(studio,design){
  if(!design.start?.length)return false;
  const original=starter(design).layers.slice(1);
  const placed=studio.layers.slice(1).filter(l=>!l.hidden);
  const samePart=(a,b)=>a.part===b.part&&!a.attached?.length&&!a.fragment&&!a.custom&&!a.frame&&
   a.x===b.x&&a.y===b.y&&a.gap===b.gap&&a.resin===b.resin&&a.bond===b.bond&&a.plane===b.plane&&
   a.edgeInk===b.edgeInk&&!a.edgeStrokes?.length&&!a.edgeMatch&&
   JSON.stringify(a.ops||[])===JSON.stringify(b.ops||[])&&JSON.stringify(a.glaze||[])===JSON.stringify(b.glaze||[]);
  // Hiding one sheet or copying another in place isn't a new build.
  return placed.every(l=>original.some(b=>samePart(l,b)))
 }
 function inspect(studio=S,design=current){
  const r=CraftScore.measure(studio);
  r.grade=r.count?grade(r.score):'–';
  r.original=MyArt.own(design);
  r.sample=!r.original&&starterOnly(studio,design);
  r.eligible=!!r.count&&!r.sample;
  r.id=design.id;
  r.sheets=0;
  if(r.count)try{
   // Same defaults as the cutting plan, including external sheets.
   const plan=CutPlan.build(studio,{shelf:false});
   r.sheets=plan.count;r.estimate=!plan.exact
  }catch(e){console.warn('Score sheet count unavailable',e)}
  return r
 }
 function record(r){
  const unlocked=[];
  if(!r.eligible)return {unlocked};
  const now=Date.now();
  for(const a of awards)if(!earned(a)&&progress(a,r).ready){
   store(stamp(a.id),now);unlocked.push(a.id)
  }
  const key='scores.'+r.id,previous=read(key);
  const best=Math.max(previous?.best||0,r.score);
  store(key,{best,last:r.score});
  return {unlocked,best,previous:previous?.last}
 }
 async function finish(r){
  if(globalThis.navigator?.locks?.request){
   try{return await navigator.locks.request('shadowbox-achievements',()=>record(r))}
   catch{} // Local file origins may not expose Web Locks.
  }
  return record(r)
 }
 return {awards,earned,progress,grade,inspect,finish,temporary:()=>temporary}
})();
