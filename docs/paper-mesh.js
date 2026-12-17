'use strict';
// A shared depth-tested GPU workspace. Each returned canvas is independent of
// the drawing buffer and can be composited with ordinary 2D paper layers.
const PaperMesh=(()=>{
  const vertex=`#version 300 es
  precision highp float;
  precision highp int;
  uniform highp sampler2D grid;
  uniform bool walls;
  uniform bool instant;
  uniform vec2 origin,extent,sz,slope;
  uniform float thickness,drop;
  uniform vec3 lamp,halfway;
  layout(location=0) in vec4 segment;
  layout(location=1) in vec2 corner;
  out vec2 uv;
  out float brightness;
  vec2 node(ivec2 p){return texelFetch(grid,p,0).rg;}
  float spec(float n){n=max(n,0.);n*=n;n*=n;n*=n;return n*n;}
  void main(){
    ivec2 count=textureSize(grid,0),last=count-1;
    vec2 xy;float z;
    if(walls){
      float endp=corner.x,lower=corner.y;
      xy=segment.xy+endp*vec2(segment.z,1.-segment.z);
      // Match the diagonal used by the top triangle strip, including holes.
      vec2 p=xy*vec2(last)/sz;
      ivec2 q=clamp(ivec2(p),ivec2(0),last-1);
      vec2 st=clamp(p-vec2(q),0.,1.);
      vec2 b=node(q+ivec2(1,0)),c=node(q+ivec2(0,1)),mat;
      if(st.x+st.y<=1.)mat=node(q)*(1.-st.x-st.y)+b*st.x+c*st.y;
      else mat=node(q+ivec2(1))*(st.x+st.y-1.)+b*(1.-st.y)+c*(1.-st.x);
      float pressed=clamp(mat.y,0.,1.);
      float bulk=thickness*(1.-(instant?.999:.99)*pressed)*lower;
      z=mat.x-bulk;xy.y+=drop*bulk;
      brightness=(.93+.09*segment.w*mix(lamp.x,lamp.y,segment.z))*(1.-.19*lower);
      if(instant)brightness*=1.-.24*pressed;
    }else{
      int id=gl_VertexID;
      ivec2 q=ivec2(id%count.x,id/count.x);
      vec2 material=node(q);
      xy=vec2(q)*sz/vec2(last);z=material.x;
      ivec2 l=max(q-1,ivec2(0)),r=min(q+1,last);
      vec2 diff=vec2(node(ivec2(l.x,q.y)).x-node(ivec2(r.x,q.y)).x,
                     node(ivec2(q.x,l.y)).x-node(ivec2(q.x,r.y)).x);
      vec3 normal=normalize(vec3(diff*vec2(last)/(sz*vec2(r-l)),1.));
      float key=dot(normal,lamp)-lamp.z;
      float shine=spec(dot(normal,halfway))-spec(halfway.z);
      // Compressed fibers darken gently as the pale cut face rolls under.
      brightness=instant ? clamp(1.12*key+.31*shine-.075*material.y,-.6,.58)
                         : clamp(.93*key+.22*shine,-.55,.55);
    }
    uv=xy/sz;
    // The outer studio projects the in-plane axes. Only project height here.
    vec2 ndc=2.*(xy+z*slope-origin)/extent-1.;
    gl_Position=vec4(ndc.x,-ndc.y,-z/256.,1.);
  }`;
  const fragment=`#version 300 es
  precision highp float;
  uniform bool walls;
  uniform sampler2D pigment;
  uniform vec3 edge;
  in vec2 uv;
  in float brightness;
  out vec4 color;
  void main(){
    if(walls){color=vec4(edge*brightness,1.);return;}
    vec4 ink=texture(pigment,uv);
    if(ink.a<.003) discard;
    vec3 glint=vec3(1.,.980392,.92941)*max(brightness,0.)*.25*ink.a;
    color=vec4(ink.rgb*(1.+.86*min(brightness,0.)+.36*max(brightness,0.))+glint,ink.a);
  }`;
  const results=new WeakMap(),flat=new WeakMap();
  const sheet=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  let gpu=null,disabled=false;
  function engine(){
    const surface=sheet(1,1);
    const gl=surface.getContext('webgl2',{alpha:true,depth:true,stencil:false,antialias:true,
      premultipliedAlpha:true,preserveDrawingBuffer:false});
    if(!gl)throw Error('WebGL2 unavailable');
    surface.addEventListener('webglcontextlost',()=>{disabled=true;gpu=null});
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u={};
    for(const k of ['grid','pigment','walls','instant','origin','extent','sz','slope','thickness','drop','lamp','halfway','edge'])
      u[k]=gl.getUniformLocation(program,k);
    gl.uniform1i(u.pigment,0);gl.uniform1i(u.grid,1);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.SCISSOR_TEST);
    const corners=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,corners);
    gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
    gl.vertexAttribPointer(1,2,gl.UNSIGNED_BYTE,false,0,0);
    gl.vertexAttribDivisor(1,0);
    const max=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    return {gl,surface,u,corners,max,pool:[],clock:0};
  }
  function texture(gl,filter){
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return tex;
  }
  const boundaries=new WeakMap();
  function contour(tex){
    const cached=boundaries.get(tex);
    if(cached)return cached;
    const w=tex.width,h=tex.height,a=tex.getContext('2d').getImageData(0,0,w,h).data;
    const segments=[];
    for(let y=0;y<=h&&segments.length<320000;y++){
      let left=false;
      for(let x=0,j=y*w*4+3;x<=w;x++,j+=4){
        const solid=y<h&&x<w&&a[j]>=96;
        if(solid!==left)segments.push(x,y,0,solid?-1:1);
        if(x<w&&solid!==(y>0&&a[j-w*4]>=96))segments.push(x,y,1,solid?-1:1);
        left=solid;
      }
    }
    const data=new Int16Array(segments);
    boundaries.set(tex,data);
    return data;
  }
  function upload(tex,f,cut){
    const {gl,pool}=gpu,{cols,rows,top,press}=f;
    // A full card can carry many small reliefs. Count their actual grid,
    // index and texture storage to avoid cycling every layer through 8 slots.
    // Gloss changes the print as the camera moves, but the cut stays put.
    let obj=pool.find(o=>o.tex===tex||o.field===f);
    if(!obj){
      obj={ink:texture(gl,gl.LINEAR),grid:texture(gl,gl.NEAREST),
           walls:gl.createBuffer(),faces:gl.createBuffer()};
      pool.push(obj);
    }
    if(obj.tex!==tex){
      obj.tex=tex;
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,obj.ink);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,tex);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    }
    if(obj.cut!==cut){
      const data=contour(cut);
      obj.cut=cut;obj.segments=data.length/4;
      gl.bindBuffer(gl.ARRAY_BUFFER,obj.walls);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    }
    obj.bytes=tex.width*tex.height*4+cols*rows*24+obj.segments*8;
    obj.clock=++gpu.clock;
    let total=pool.reduce((sum,o)=>sum+o.bytes,0);
    while(pool.length>1&&(pool.length>40||total>96*1024*1024)){
      const old=pool.reduce((a,b)=>a.clock<b.clock?a:b);
      gl.deleteTexture(old.ink);gl.deleteTexture(old.grid);
      gl.deleteBuffer(old.walls);gl.deleteBuffer(old.faces);
      total-=old.bytes;pool.splice(pool.indexOf(old),1);
    }
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,obj.ink);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,obj.grid);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,obj.faces);
    if(obj.field!==f||obj.version!==f.version||obj.top!==top||obj.press!==press){
      const resize=cols!==obj.cols||rows!==obj.rows;
      if(resize){
        const index=new Uint32Array((2*cols+1)*(rows-1));
        let p=0;
        for(let y=0;y<rows-1;y++){
          for(let x=0,q=y*cols;x<cols;x++){index[p++]=q;index[p++]=q+cols;q++}
          index[p++]=0xffffffff;
        }
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);
        obj.count=p;obj.data=new Float32Array(2*cols*rows);
        obj.cols=cols;obj.rows=rows;
      }
      const data=obj.data;let lo=0,hi=0;
      for(let i=0;i<cols*rows;i++){
        const z=top[i];data[i*2]=z;data[i*2+1]=press?.[i]||0;
        if(z<lo)lo=z;if(z>hi)hi=z;
      }
      if(resize)gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,cols,rows,0,gl.RG,gl.FLOAT,data);
      else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,cols,rows,gl.RG,gl.FLOAT,data);
      Object.assign(obj,{field:f,version:f.version,top,press,lo,hi});
    }
    return obj;
  }
  function draw(f,tex,yaw,pitch,thickness,edgeColor,cut){
    if(!gpu)gpu=engine();
    const {gl,u,surface,max}=gpu;
    if(gl.isContextLost())throw Error('WebGL2 context lost');
    const obj=upload(tex,f,cut),w=tex.width,h=tex.height;
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    const px=sy/Math.max(.001,cy*cp),py=-sp/Math.max(.001,cp);
    const drop=.82*Math.max(0,1-1.2*Math.hypot(px,py));
    const lo=obj.lo-thickness,hi=obj.hi;
    const x=Math.floor(Math.min(px*lo,px*hi))-1,y=Math.floor(Math.min(py*lo,py*hi))-1;
    const width=w+Math.ceil(Math.max(px*lo,px*hi))+1-x;
    const height=h+Math.ceil(Math.max(py*lo,py*hi)+drop*thickness)+1-y;
    if(width>max||height>max)throw Error('Paper surface exceeds GPU limits');
    if(surface.width<width)surface.width=Math.min(max,Math.ceil(width/64)*64);
    if(surface.height<height)surface.height=Math.min(max,Math.ceil(height/64)*64);
    const offset=surface.height-height;
    gl.viewport(0,offset,width,height);gl.scissor(0,offset,width,height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const rgb=parseInt(edgeColor.slice(1),16);
    gl.uniform3f(u.edge,((rgb>>16)&255)/255,((rgb>>8)&255)/255,(rgb&255)/255);
    gl.uniform2f(u.origin,x,y);gl.uniform2f(u.extent,width,height);
    gl.uniform2f(u.sz,w,h);gl.uniform2f(u.slope,px,py);
    gl.uniform1i(u.instant,f.instant?1:0);
    gl.uniform1f(u.thickness,thickness);gl.uniform1f(u.drop,drop);
    let lx=-.53*cy-.74*sy-.21,ly=-.57*cp+(.74*cy-.53*sy)*sp-.22,lz=(.74*cy-.53*sy)*cp+.57*sp+.22;
    const ln=1/Math.hypot(lx,ly,lz);lx*=ln;ly*=ln;lz*=ln;
    const hx=lx-sy,hy=ly+sp*cy,hz=lz+cp*cy,hn=1/Math.max(.001,Math.hypot(hx,hy,hz));
    gl.uniform3f(u.lamp,lx,ly,lz);gl.uniform3f(u.halfway,hx*hn,hy*hn,hz*hn);
    if(thickness>0&&obj.segments){
      gl.uniform1i(u.walls,1);gl.enableVertexAttribArray(1);
      gl.bindBuffer(gl.ARRAY_BUFFER,obj.walls);gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,4,gl.SHORT,false,0,0);gl.vertexAttribDivisor(0,1);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,obj.segments);
      gl.vertexAttribDivisor(0,0);gl.disableVertexAttribArray(0);gl.disableVertexAttribArray(1);
    }
    gl.uniform1i(u.walls,0);
    gl.drawElements(gl.TRIANGLE_STRIP,obj.count,gl.UNSIGNED_INT,0);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Paper mesh draw failed');
    const old=results.get(f)?.result?.canvas;
    const canvas=old?.width===width&&old.height===height?old:sheet(width,height);
    const c=canvas.getContext('2d');c.globalCompositeOperation='copy';
    c.drawImage(surface,0,0,width,height,0,0,width,height);c.globalCompositeOperation='source-over';
    return {canvas,x,y};
  }
  function render(field,tex,yaw=0,pitch=0,thickness=5,edgeColor='#ffefc6',cut=tex){
    let f=field||flat.get(tex);
    if(!f){f={cols:2,rows:2,dx:tex.width,dy:tex.height,top:new Float32Array(4)};flat.set(tex,f)}
    const old=results.get(f);
    if(old&&old.tex===tex&&old.top===f.top&&old.press===f.press&&old.version===f.version&&
        old.yaw===yaw&&old.pitch===pitch&&old.thickness===thickness&&old.edgeColor===edgeColor)return old.result;
    if(!disabled)try{
      const result=draw(f,tex,yaw,pitch,thickness,edgeColor,cut);
      results.set(f,{result,tex,top:f.top,press:f.press,version:f.version,yaw,pitch,thickness,edgeColor});
      return result;
    }catch(err){disabled=true;gpu=null;console.warn('Using software paper mesh.',err)}
    return SoftPaper.render(f,tex,yaw,pitch,thickness,edgeColor);
  }
  return Object.freeze({render,software:()=>disabled});
})();
