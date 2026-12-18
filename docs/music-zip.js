'use strict';
// The small ZIP is usable on its own with Paper Layers. Only an explicit
// download requests the remaining tracks. Keep the original compressed
// entries intact and append the MP3s as uncompressed ZIP32 records.
(()=>{
 if(location.protocol==='file:')return;
 let busy=false;
 const lang=(ko,en)=>document.documentElement.lang==='en'?en:ko;
 function status(message,ms=30000){
  const panel=document.querySelector('dialog[open] .gpuNote');
  if(!panel){toast(message,ms);return}
  let p=panel.querySelector('[role=status]');
  if(!p){p=document.createElement('p');p.setAttribute('role','status');panel.appendChild(p)}
  p.textContent=message
 }
 function save(blob){
  const link=document.createElement('a'),url=URL.createObjectURL(blob);
  link.href=url;link.download='ShadowBoxSim.zip';
  (document.querySelector('dialog[open]')||document.body).appendChild(link);
  link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
 }
 async function read(url){
  const r=await fetch(url,{signal:globalThis.AbortSignal?.timeout?.(90000)});
  if(r.status!==200)throw Error('Incomplete file');
  return new Uint8Array(await r.arrayBuffer())
 }
 const table=Uint32Array.from({length:256},(_,x)=>{
  for(let b=0;b<8;b++)x=(x>>>1)^((x&1)?0xedb88320:0);
  return x
 });
 function crc32(bytes){
  let c=0xffffffff;
  for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^(c>>>8);
  return ~c
 }
 function entry(name,bytes,offset,date){
  const text=new TextEncoder().encode(name);
  const local=new Uint8Array(30+text.length),header=new DataView(local.buffer);
  header.setUint32(0,0x04034b50,true);header.setUint16(4,20,true);
  header.setUint32(10,date,true);header.setUint32(14,crc32(bytes),true);
  header.setUint32(18,bytes.length,true);header.setUint32(22,bytes.length,true);
  header.setUint16(26,text.length,true);local.set(text,30);
  // The local and directory headers share the ZIP version through extra length.
  const record=new Uint8Array(46+text.length),dir=new DataView(record.buffer);
  dir.setUint32(0,0x02014b50,true);dir.setUint16(4,0x0314,true);
  record.set(local.subarray(4,30),6);
  dir.setUint32(38,0x81a40000,true);dir.setUint32(42,offset,true);record.set(text,46);
  return {local,record}
 }
 async function bundle(base,end){
  // Our build writes a single disk, no comment, and four entries: the app,
  // example, guide and first MP3. Never patch a different archive format.
  const start=end.getUint32(16,true),n=end.getUint16(10,true);
  if(n!==4||start+end.getUint32(12,true)!==base.length-22)throw Error('Unexpected base archive');
  const files=GameMusic.files,date=new DataView(base.buffer).getUint32(10,true);
  if(files[0]!=='01_paper_layers_s11.mp3')throw Error('Unexpected first track');
  const body=[base.subarray(0,start)],directory=[base.subarray(start,-22)];
  let offset=start;
  for(let i=1;i<files.length;i++){
   const name=files[i];
   if(!/^[a-z0-9_]+\.mp3$/i.test(name))throw Error('Invalid audio filename');
   status(lang('배경음악을 담고 있어요','Adding music')+' · '+(i+1)+' / '+files.length);
   const bytes=await read(name);
   if(bytes.length<4||!(bytes[0]===73&&bytes[1]===68&&bytes[2]===51||bytes[0]===255&&(bytes[1]&224)===224))throw Error('Invalid MP3');
   const {local,record}=entry(name,bytes,offset,date);
   body.push(local,bytes);directory.push(record);offset+=local.length+bytes.length
  }
  const count=n+directory.length-1;
  end.setUint16(8,count,true);end.setUint16(10,count,true);
  end.setUint32(12,directory.reduce((sum,v)=>sum+v.length,0),true);
  end.setUint32(16,offset,true);
  return new Blob([...body,...directory,end],{type:'application/zip'})
 }
 document.addEventListener('click',async event=>{
  const link=event.target.closest?.('#offlineZip, a.zipBtn');
  if(!link||event.defaultPrevented||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(busy)return;
  busy=true;link.setAttribute('aria-busy','true');
  let base;
  try{
   status(lang('로컬 ZIP을 준비하고 있어요.','Preparing offline ZIP…'));
   const bytes=await read(link.href);
   const end=new DataView(bytes.slice(-22).buffer);
   if(end.getUint32(0,true)!==0x06054b50||end.getUint16(20,true)!==0)throw Error('Invalid ZIP');
   base=bytes;
   const zip=await bundle(base,end);
   save(zip);
   status(lang('배경음악 9곡이 포함된 ZIP을 다운로드해요.','Downloading the ZIP with all 9 tracks.'),3000)
  }catch{
   if(base){
    save(new Blob([base],{type:'application/zip'}));
    status(lang('음악을 다 받지 못해 1곡 기본판을 내려받아요.','Music incomplete. Downloading the 1-track ZIP.'),6500)
   }else status(lang('ZIP을 받지 못했어요. 연결을 확인하고 다시 시도하세요.','ZIP unavailable. Check your connection.'),5000)
  }finally{
   busy=false;link.removeAttribute('aria-busy')
  }
 })
})();
