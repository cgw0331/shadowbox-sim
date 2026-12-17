'use strict';
importScripts('subject.js');
let data=null;
self.onmessage=e=>{
 const {rgba,w,h,x,y,range,positive,negative,id}=e.data;
 try{
  if(rgba)data=Subject.prepare(rgba,w,h);
  const mask=Subject.select(data,x,y,range,positive,negative);
  self.postMessage({id,mask},[mask.buffer])
 }catch(error){self.postMessage({id,error:true})}
};
