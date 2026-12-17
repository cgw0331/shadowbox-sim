'use strict';
// Full-bleed print. The studio applies the paper silhouette and any cutouts.
// Keep the medallion round even on unusually long or wide imported stock.
const BackArt=(()=>{
 const tau=2*Math.PI;
 function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 }
 function grain(c,vanilla){
  const tile=surface(256,256),t=tile.getContext('2d'),rand=random(1211);
  const im=t.createImageData(256,256),d=im.data;
  for(let p=0;p<d.length;p+=4){
   const n=rand()+rand()-1;
   d[p]=d[p+1]=d[p+2]=n>0?255:0;
   d[p+3]=Math.abs(n)*(vanilla?(n>0?62:13):(n>0?16:34))
  }
  t.putImageData(im,0,0);
  for(let i=0;i<800;i++){
   const x=rand()*256,y=rand()*256,a=rand()*tau,r=rand()**2*7+1;
   t.strokeStyle=rand()<.5?'#fffad21c':'#5b381821';t.lineWidth=rand()*.8+.2;
   t.beginPath();t.moveTo(x,y);t.lineTo(x+r*Math.cos(a),y+r*Math.sin(a));t.stroke()
  }
  c.save();c.resetTransform();c.fillStyle=c.createPattern(tile,'repeat');
  c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore()
 }
 function paper(w,h){
  const C=surface(w,h),c=C.getContext('2d'),tint=c.createLinearGradient(0,0,w,h);
  tint.addColorStop(0,'#fcf4dd');tint.addColorStop(.48,'#f6ecd2');tint.addColorStop(1,'#ebdfc1');
  c.fillStyle=tint;c.fillRect(0,0,w,h);grain(c,true);return C
 }
 function make(w,h){
  const C=surface(w,h),c=C.getContext('2d'),u=Math.min(w,h)/1000;
  if(!(u>0))return C;
  const X=w/(2*u),Y=h/(2*u),rand=random(214);
  c.translate(w/2,h/2);c.scale(u,u);c.lineCap=c.lineJoin='round';
  function gradient(g,...colors){
   colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
  }
  function path(d,fill,line,width=2){
   const p=typeof d==='string'?new Path2D(d):d;
   if(fill){c.fillStyle=fill;c.fill(p)}
   if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke(p)}
  }
  function dot(x,y,r,fill,line,width){
   const p=new Path2D();p.arc(x,y,r,0,tau);path(p,fill,line,width)
  }
  function star(x,y,r,color){
   c.save();c.translate(x,y);c.scale(r*.82,r);c.fillStyle=color;
   path('M0 -1 Q.12 -.12 1 0 Q.12 .12 0 1 Q-.12 .12 -1 0 Q-.12 -.12 0 -1Z',color);
   c.restore()
  }
  function leaf(x,y,a,r,color){
   c.save();c.translate(x,y);c.rotate(a);c.scale(r,r);
   path('M0 0 Q.27 -.39 1 0 Q.54 .31 0 0',color);c.restore()
  }
  const warm='#fff1be',gold='#e9bb70',green='#85bca2',deep='#144849';
  const sky=gradient(c.createRadialGradient(-100,-110,40,0,0,Math.hypot(X,Y)),
    '#28665f','#205b58','#14484a','#103738');
  c.fillStyle=sky;c.fillRect(-X,-Y,X*2,Y*2);
  const foil=gradient(c.createLinearGradient(-X,-Y,X,Y),'#c69750','#ffe0a0','#be9552','#ffdf95','#bb8d4e');
  for(const [i,r,t] of [[30,45,4],[44,34,1.8]]){
   const p=new Path2D();p.roundRect(i-X,i-Y,2*(X-i),2*(Y-i),r);path(p,null,foil,t)
  }
  // Corner shoots curve into the double rule.
  for(const a of [-1,1])for(const b of [-1,1]){
   c.save();c.scale(a,b);c.translate(-X,-Y);
   path('M44 218 Q44 44 218 44 M72 147 Q83 83 147 72',null,gold,2);
   path('M107 109 Q145 141 208 110 M109 107 Q141 145 110 208',null,green,1.9);
   for(const v of [0,1]){
    c.save();if(v)c.transform(0,1,1,0,0,0);
    leaf(136,121,-.72,47,gold);leaf(154,122,.59,43,green);
    leaf(181,120,-.84,34,green);leaf(204,112,-.26,48,gold);
    dot(262,97,3,warm);dot(160,80,3.5,gold);c.restore()
   }
   star(81,81,15,warm);star(145,145,9,gold);
   c.restore()
  }
  for(let i=0;i<4;i++){
   const length=i%2?X:Y;
   c.save();c.rotate(i*Math.PI/2);c.translate(0,44-length);
   path('M-93 0 Q-26 2 0 28 Q26 2 93 0',null,gold,2);
   star(0,5,17,warm);dot(-45,13,3,gold);dot(45,13,3,gold);c.restore()
  }
  // Distant flecks stay subdued so relief remains legible over the print.
  for(let i=0;i<Math.min(1800,X*Y/950);i++){
   const x=(rand()*2-1)*(X-72),y=(rand()*2-1)*(Y-72);
   if(Math.hypot(x,y)<348||(X-Math.abs(x)<220&&Y-Math.abs(y)<220))continue;
   dot(x,y,rand()*1.65+.5,rand()<.65?'#fbeaab63':'#d8ffe888')
  }
  for(const s of [-1,1]){
   for(const [x,y,r] of [[344,116,11],[267,294,7],[350,-248,6],[201,-346,11],[303,-45,6]]){
    star(s*x,y,r,gold)
   }
   c.save();c.scale(s,1);
   path('M-2 272 Q-185 258 -260 75',null,gold,2.8);
   for(let i=0;i<7;i++){
    const t=.16+i*.134,v=1-t;
    const x=-2*v*v-370*v*t-260*t*t,y=272*v*v+516*t*v+75*t*t;
    const a=Math.atan2(-14*v-183*t,-183*v-75*t);
    leaf(x,y,a-.72,53-i*1.7,i%2?gold:green);
    leaf(x,y,a+.47,40-i*1.5,i%3?green:warm)
   }
   star(-269,53,14,warm);dot(-269,28,3,gold);c.restore()
  }
  const rim=gradient(c.createLinearGradient(-180,-210,185,197),'#f3c981','#fff1b3','#c49352','#fce3a0');
  const center=gradient(c.createLinearGradient(0,-210,0,210),'#123b43','#145256','#266465');
  dot(0,0,207,center,rim,4);
  dot(0,0,217,null,'#d8b46c',1.4);
  c.save();c.setLineDash([1,10]);dot(0,0,228,null,gold,2);c.restore();
  for(const s of [-1,1]){
   c.save();c.scale(1,s);
   path('M-81 -238 Q-24 -246 0 -282 Q24 -246 81 -238',null,gold,2);
   star(0,-246,24,warm);dot(0,-300,5,gold);dot(0,-320,2.7,warm);
   if(Y>550){
    path('M0 -339 V'+(135-Y),null,'#c49d5f9e',1.7);star(0,114-Y,13,gold)
   }
   if(X>570&&s===1)for(const k of [-1,1])star(k*(X-173),0,16,warm);
   c.restore()
  }
  // Gilt crescent and a fox gazing up from its curled tail.
  const moon=gradient(c.createLinearGradient(-130,-150,-45,-49),'#fff8d3','#ffdf87','#d59843');
  path('M-56 -152 C-145 -147 -150 -31 -65 -25 Q-28 -24 -7 -56 C-76 -31 -111 -115 -56 -152',moon);
  for(const [x,y,r] of [[-35,-114,17],[5,-144,9],[98,-113,12],[139,-60,8],[-145,28,9],[-158,-57,6],[11,-91,6],[-100,43,5]])
   star(x,y,r,warm);
  for(let i=0;i<56;i++){
   const x=rand()*380-190,y=rand()*280-196;
   if(Math.hypot(x,y)<189)dot(x,y,rand()*1.5+.7,'#ffedb3b5')
  }
  const coat=gradient(c.createLinearGradient(5,-75,88,153),'#ffe393','#ebad53','#c47338');
  path('M19 -35 L28 -95 Q47 -78 45 -45 Z','#cd833e');
  path('M-32 -29 Q-1 -25 14 -44 Q27 -53 44 -52 Q63 -69 74 -86 Q80 -53 65 -29 Q73 -9 88 -5 L76 0 L91 13 L74 14 C116 52 137 140 65 159 L-28 159 Q-35 147 -14 143 Q-13 106 -18 83 Q-28 58 -7 37 L-20 41 L-3 12 Q-34 -5 -32 -29',coat);
  path('M-32 -29 Q-17 -14 3 -18 Q20 -16 29 -3 Q27 23 8 45 L17 41 Q2 66 5 99 L-9 88 L-13 109 Q-44 65 -7 37 L-20 41 L-3 12 Q-34 -5 -32 -29',warm);
  path('M53 -47 Q67 -59 71 -74 Q74 -50 60 -36 Z','#965737');
  path('M-36 -32 L-21 -29 L-31 -21 Z',deep);dot(12,-31,5.2,deep);dot(11,-33,1.6,warm);
  path('M22 109 Q30 69 70 78 M55 27 Q69 50 68 60',null,'#a56338',3);
  path('M106 86 C130 169 29 203 -65 149 Q-104 124 -127 73 Q-100 97 -67 92 L-79 84 Q-41 89 -24 106 C32 141 82 131 106 86',coat,deep,5);
  path('M-127 73 Q-100 97 -67 92 L-79 84 Q-41 89 -24 106 L-45 104 L-25 123 L-50 118 L-35 145 Q-79 142 -127 73',warm);
  path('M49 152 Q83 149 98 129',null,'#ffdd81',2.5);
  grain(c,false);return C
 }
 return Object.freeze({make,paper})
})();
