'use strict';
// Add the results below the exported work. The original crop and alpha stay
// untouched. Turntable uses strip() once for all frames of a GIF.
const ScorePrint=(()=>{
 const ink='#193f38',pine='#185d50',honey='#ffc456',cream='#fff9e9';
 const sans='Arial,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR",sans-serif';
 const serif='Georgia,"Times New Roman","Noto Serif",serif';
 function label(ctx,value,x,y,size,maxWidth,color=ink,face=sans){
  ctx.font='bold '+size+'px '+face;ctx.fillStyle=color;
  ctx.fillText(String(value),x,y,maxWidth)
 }
 function titleLine(ctx,title,x,y,size,width){
  const glyphs=Array.from(String(title||'').trim()).slice(0,64);
  ctx.font='bold '+size+'px '+sans;
  let text=glyphs.join('');
  while(glyphs.length&&ctx.measureText(text).width>width){
   glyphs.pop();text=glyphs.join('')+'…'
  }
  ctx.fillStyle=ink;ctx.fillText(text,x,y)
 }
 // Match the three cut sheets in the app mark, even when exported offline.
 function brand(ctx,x,y,width){
  ctx.save();ctx.translate(x,y);ctx.scale(width/160,width/160);
  ctx.lineJoin='round';ctx.lineWidth=1.4;ctx.strokeStyle=ink;
  for(const [k,color] of ['#68bcb1','#fb9366','#ffdf95'].entries()){
   const mid=3-k*4.5;
   ctx.beginPath();ctx.moveTo(0,mid);ctx.lineTo(11,mid-5.5);
   ctx.lineTo(22,mid);ctx.lineTo(11,mid+5.5);ctx.closePath();
   ctx.fillStyle=color;ctx.fill();ctx.stroke()
  }
  label(ctx,'ShadowBox Sim',29,0,19,131,ink,serif);ctx.restore()
 }
 function seal(ctx,x,y,r,grade){
  ctx.save();ctx.translate(x,y);ctx.scale(r/32,r/32);
  ctx.beginPath();
  for(let i=0;i<=18;i++){
   const a=Math.PI*2*i/18,t=a-Math.PI/18;
   if(!i)ctx.moveTo(30,0);
   else ctx.quadraticCurveTo(36*Math.cos(t),36*Math.sin(t),30*Math.cos(a),30*Math.sin(a))
  }
  ctx.closePath();ctx.fillStyle=pine;ctx.fill();
  ctx.beginPath();ctx.arc(0,0,26.5,0,2*Math.PI);
  ctx.strokeStyle='#ffda88';ctx.lineWidth=1.2;ctx.stroke();
  ctx.textAlign='center';
  label(ctx,grade,0,0,grade==='S+'?27:33,39,cream,serif);
  ctx.restore()
 }
 function rating(ctx,x,y,width,stars,en){
  ctx.save();ctx.translate(x,y);ctx.scale(width/160,width/160);
  const start=en?62:47,step=(160-start)/5;
  label(ctx,en?'Difficulty':'난이도',0,0,13,start-7,'#46655b');
  ctx.lineJoin='round';ctx.lineWidth=1.15;
  for(let i=0;i<5;i++){
   const cx=start+(i+.5)*step;
   ctx.beginPath();
   for(let j=0;j<10;j++){
    const a=j*Math.PI/5-Math.PI/2,r=step*(j%2 ? .224 : .458);
    ctx.lineTo(cx+Math.cos(a)*r,Math.sin(a)*r)
   }
   ctx.closePath();ctx.fillStyle=i<stars?honey:'#eee7d4';ctx.fill();
   ctx.strokeStyle=i<stars?'#a96114':'#aba68e';ctx.stroke()
  }
  ctx.restore()
 }
 function points(ctx,score,x,y,width){
  ctx.save();ctx.translate(x,y);ctx.scale(width/98,width/98);
  label(ctx,score,0,0,35,56,pine);
  const w=Math.min(56,ctx.measureText(String(score)).width);
  label(ctx,'/ 100',w+5,4,15,37,'#60766b');ctx.restore()
 }
 function strip(w,h,{score,stars,count,grade},title,en){
  const ratio=w/h;
  const W=ratio<.34?184:ratio<.56?300:ratio<1?480:ratio<1.8?550:640;
  const H=W===184?148:W===300?105:94;
  const out=surface(w,Math.round(w*H/W)),ctx=out.getContext('2d');
  ctx.scale(w/W,out.height/H);
  ctx.fillStyle=cream;ctx.fillRect(0,0,W,H);
  ctx.fillStyle=pine;ctx.fillRect(0,0,W,3);
  ctx.textBaseline='middle';
  const name=title||'ShadowBox Sim';
  const pieces=en?count+(count===1?' piece':' pieces'):'조각 '+count+'개';
  if(W===184){
   titleLine(ctx,name,12,20,15,160);
   seal(ctx,37,56,25,grade);points(ctx,score,72,56,98);
   rating(ctx,12,96,160,stars,en);brand(ctx,17,127,150)
  }else if(W===300){
   seal(ctx,37,35,26,grade);points(ctx,score,68,35,72);
   rating(ctx,151,35,136,stars,en);
   ctx.fillStyle='#dbd9bf';ctx.fillRect(13,66,274,1);
   titleLine(ctx,name,13,85,14,130);brand(ctx,161,85,126)
  }else{
   const split=W-198;
   seal(ctx,48,48,32,grade);
   titleLine(ctx,name,95,29,17,split-110);
   points(ctx,score,94,62,98);
   label(ctx,pieces,201,65,14,split-212,'#46655b');
   ctx.fillStyle='#dbd9bf';ctx.fillRect(split,18,1,60);
   brand(ctx,split+19,30,160);rating(ctx,split+19,64,160,stars,en)
  }
  return out
 }
 function compose(canvas,stats,title,en){
  const {width:w,height:h}=canvas,footer=strip(w,h,stats,title,en);
  const out=surface(w,h+footer.height),ctx=out.getContext('2d');
  ctx.drawImage(canvas,0,0);ctx.drawImage(footer,0,h);
  return out
 }
 return {compose,strip}
})();
