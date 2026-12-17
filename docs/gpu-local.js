'use strict';
// Opt into a separate high-performance context only from the offline app or
// loopback. The normal editor still uses its existing renderer and fallback.
const LocalGPU=(()=>{
 const available=()=>{
  const loc=globalThis.location;
  return !!loc&&(loc.protocol==='file:'||
   (['http:','https:'].includes(loc.protocol)&&['localhost','127.0.0.1','[::1]','::1'].includes(loc.hostname)))
 };
 let active=null,reason='';
 function release(gl){
  if(!gl||gl.isContextLost())return;
  try{gl.getExtension('WEBGL_lose_context')?.loseContext()}catch{}
 }
 function fail(gl,why){
  if(active?.gl!==gl)return;
  active=null;reason=why;release(gl);
  // Notify the controls after this paint has finished falling back.
  queueMicrotask(()=>{if(!active)window.dispatchEvent(new Event('shadowbox-gpu'))})
 }
 function set(on){
  if(!on){
   const gl=active?.gl;active=null;reason='';release(gl);return true
  }
  if(!available()){reason='web';return false}
  if(active&&!active.gl.isContextLost())return true;
  active=null;
  let gl=null;
  try{
   reason='unsupported';
   const canvas=document.createElement('canvas');
   canvas.width=canvas.height=16;
   gl=canvas.getContext('webgl2',{powerPreference:'high-performance',failIfMajorPerformanceCaveat:true,
    alpha:true,depth:true,stencil:false,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false});
   if(!gl)return false;
   if(!gl.getContextAttributes()?.depth||gl.isContextLost())throw Error();
   const debug=gl.getExtension('WEBGL_debug_renderer_info');
   const device=gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER)||'';
   if(/swiftshader|software|llvmpipe|softpipe|swrast|lavapipe|basic render|warp\b/i.test(device)){
    reason='software';throw Error()
   }
   reason='failed';
   const draw=PaperMesh.accelerator(gl);
   // Verify shader compilation, depth, texture uploads and a pixel of the
   // projected mesh instead of declaring success from getContext alone.
   const tile=document.createElement('canvas');tile.width=tile.height=8;
   const ink=tile.getContext('2d');ink.fillStyle='#ffffff';ink.fillRect(0,0,8,8);
   const probe={cols:2,rows:2,top:new Float32Array(4)};
   const test=draw(probe,tile,.4,0,1,'#111111',tile,tile);
   if(!test.canvas.getContext('2d').getImageData(4-test.x,4-test.y,1,1).data[3])throw Error();
   canvas.addEventListener('webglcontextlost',()=>fail(gl,'lost'));
   active={gl,draw};reason='';return true
  }catch{release(gl);return false}
 }
 function scene(view,items){
  if(!active?.draw.scene)return null;
  const {gl,draw}=active;
  try{return draw.scene(view,items)}
  catch{fail(gl,gl.isContextLost()?'lost':'failed');return null}
 }
 function project(...args){
  if(!active)return null;
  const {gl,draw}=active;
  try{return draw(...args)}
  catch{fail(gl,gl.isContextLost()?'lost':'failed');return null}
 }
 return Object.freeze({available,enabled:()=>!!active,reason:()=>reason,set,project,scene})
})();
