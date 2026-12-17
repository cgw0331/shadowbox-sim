'use strict';
// Each page is a fresh opaque canvas. Place it at the exact physical A4
// size, independent of browser print margins, CSS zoom and screen density.
const PlanPDF=(()=>{
 const points=mm=>(mm*72/25.4).toFixed(6);
 const width=points(210),height=points(297);
 function check(signal){
  if(signal?.aborted)throw new DOMException('Canceled','AbortError')
 }
 async function jpeg(canvas,signal){
  const mime='image/jpeg',quality=.95;
  if(typeof canvas.toBlob==='function'){
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,quality)).catch(()=>null);
   check(signal);
   if(blob?.type===mime&&blob.size)return blob
  }
  const url=canvas.toDataURL(mime,quality),prefix='data:image/jpeg;base64,';
  if(!url.startsWith(prefix))throw Error('JPEG encoding unavailable');
  const raw=atob(url.slice(prefix.length)),bytes=new Uint8Array(raw.length);
  for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
  return new Blob([bytes],{type:mime})
 }
 async function create(pages,progress,signal){
  check(signal);
  if(!Array.isArray(pages)||!pages.length)throw Error('No pages to export');
  const count=pages.length,chunks=[],offsets=[0];
  let position=0;
  // PDF syntax is ASCII only. Keep compressed images as binary blobs
  // so that the cross-reference table counts bytes, not UTF-16 characters.
  function add(data){
   chunks.push(data);
   position+=typeof data==='string'?data.length:data.size
  }
  function object(id,dict,stream){
   offsets[id]=position;
   add(id+' 0 obj\n<< '+dict+' >>\n');
   if(stream){add('stream\n');add(stream);add('\nendstream\n')}
   add('endobj\n')
  }
  add('%PDF-1.4\n');
  add(new Blob([new Uint8Array([37,226,227,207,211,10])]));
  object(1,'/Type /Catalog /Pages 2 0 R');
  const kids=Array.from({length:count},(_,i)=>(4+2*i)+' 0 R').join(' ');
  object(2,'/Type /Pages /Count '+count+' /Kids ['+kids+'] /MediaBox [0 0 '+width+' '+height+']');
  // One shared painting instruction, with a different image on each page.
  const draw='q\n'+width+' 0 0 '+height+' 0 0 cm\n/Sheet Do\nQ';
  object(3,'/Length '+draw.length,draw);
  progress?.(0);
  for(let i=0;i<count;i++){
   await new Promise(resolve=>setTimeout(resolve,0));
   check(signal);
   const canvas=await pages[i]();
   if(!canvas?.width||!canvas.height)throw Error('Empty plan page');
   try{
    check(signal);
    const image=await jpeg(canvas,signal),id=4+2*i;
    check(signal);
    object(id,'/Type /Page /Parent 2 0 R /Contents 3 0 R /Resources << /XObject << /Sheet '+(id+1)+' 0 R >> >>');
    object(id+1,'/Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+
     ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+image.size,image)
   }finally{canvas.width=canvas.height=1}
   progress?.((i+1)/count)
  }
  check(signal);
  const start=position;
  add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(let i=1;i<offsets.length;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
  add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'})
 }
 return Object.freeze({create})
})();
