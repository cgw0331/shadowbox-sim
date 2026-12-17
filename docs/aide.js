'use strict';
// All masks and paths are in native picture pixels. No colour data leaves
// the browser. A transparent pixel can't be included in a paper cut.
const MaskTools=(()=>{
 function flood(rgba,w,h,x,y,tolerance,silhouette=false){
  const n=w*h,out=new Uint8Array(n);
  if(x<0||x>=w||y<0||y>=h)return out;
  const start=(y|0)*w+(x|0),p=start*4;
  if(!rgba[p+3])return out;
  const R=rgba[p],G=rgba[p+1],B=rgba[p+2];
  const limit=3*(1+Math.pow(tolerance/100,1.52)*216)**2;
  const pending=new Int32Array(n),seen=new Uint8Array(n);
  let length=0;
  function add(i){
   if(seen[i])return;
   seen[i]=1;
   const k=i*4;
   if(!rgba[k+3])return;
   if(!silhouette){
    const r=rgba[k]-R,g=rgba[k+1]-G,b=rgba[k+2]-B;
    if(.96*r*r+1.39*g*g+.65*b*b>limit)return
   }
   out[i]=255;pending[length++]=i
  }
  add(start);
  for(let j=0;j<length;j++){
   const i=pending[j],u=i%w;
   if(u)add(i-1);if(u+1<w)add(i+1);
   if(i>=w)add(i-w);if(i+w<n)add(i+w)
  }
  return out
 }
 function raster(w,h,path){
  const cv=surface(w,h),c=cv.getContext('2d',{willReadFrequently:true});
  c.fill(path,'evenodd');
  const a=c.getImageData(0,0,w,h).data;
  const out=new Uint8Array(w*h);
  for(let i=0;i<out.length;i++)out[i]=a[4*i+3]>=128?255:0;
  return out
 }
 function fromImage(source){
  const {tex,w,h}=source;
  const rgba=tex.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
  let clear=0,total=0;
  for(let i=3;i<rgba.length;i+=4){if(rgba[i]<16)clear++;if(rgba[i])total++}
  let air=0;
  for(let x=0;x<w;x++)air+=(rgba[x*4+3]<16)+(rgba[(x+w*(h-1))*4+3]<16);
  for(let y=0;y<h;y++)air+=(rgba[(y*w)*4+3]<16)+(rgba[(y*w+w-1)*4+3]<16);
  return {rgba,w,h,alpha:air>.4*(w+h)&&clear>Math.max(3,.002*w*h),total}
 }
 function split({rgba,w,h},mask){
  const parts=[{area:0,runs:[]},{area:0,runs:[]}];
  for(let i=0;i<w*h;){
   if(!rgba[i*4+3]){i++;continue}
   const j=i,last=i-i%w+w,inside=!!mask[i];
   while(++i<last&&rgba[i*4+3]&&!!mask[i]===inside){}
   const part=parts[inside?0:1];part.area+=i-j;part.runs.push(j,i-j)
  }
  return parts
 }
 // Keep the preview editable as a raster mask. Build a single outline for
 // display, coalescing runs, including punched-out inner contours.
 function outline(a,w,h){
  const curve=new Path2D();
  let paths=0;
  for(let y=0;y<=h;y++){
   let from=-1;
   for(let x=0,i=w*y;x<=w;x++,i++){
    const rim=x<w&&((y<h?!!a[i]:false)!==(y>0?!!a[i-w]:false));
    if(rim&&from<0)from=x;
    if(!rim&&from>=0){curve.moveTo(from,y);curve.lineTo(x,y);from=-1;if(++paths>55000)return null}
   }
  }
  for(let x=0;x<=w;x++){
   let from=-1;
   for(let y=0,i=x;y<=h;y++,i+=w){
    const rim=y<h&&((x<w?!!a[i]:false)!==(x>0?!!a[i-1]:false));
    if(rim&&from<0)from=y;
    if(!rim&&from>=0){curve.moveTo(x,from);curve.lineTo(x,y);from=-1;if(++paths>55000)return null}
   }
  }
  return curve
 }
 function showMask(src,values){
  const {w,h,rgba}=src,cv=surface(w,h),c=cv.getContext('2d'),im=c.createImageData(w,h),data=im.data;
  let n=0,l=w,t=h,r=-1,b=-1;
  for(let i=0,p=0;i<w*h;i++,p+=4){
   if(!rgba[p+3]||!values[i]){values[i]=0;continue}
   let x=i%w,y=(i/w)|0;
   n++;if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y;
   data[p]=255;data[p+1]=255;data[p+2]=255;data[p+3]=255
  }
  if(!n)return null;
  c.putImageData(im,0,0);
  // Ignore faint alpha fringe only while drawing the preview outline.
  // The saved mask retains every selected source pixel.
  const solid=src.alpha?values.map((v,i)=>rgba[4*i+3]>=64?v:0):values;
  return {mask:values,canvas:cv,curve:outline(solid,w,h),n,x:l,y:t,w:r-l+1,h:b-t+1}
 }
 return {fromImage,flood,raster,split,showMask}
})();
