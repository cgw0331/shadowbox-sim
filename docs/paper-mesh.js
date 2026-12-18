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
  #ifdef LOCAL_GPU
  uniform bool direct,underside;
  uniform vec4 eye;
  uniform vec2 spin;
  uniform float invDepth;
  // placement.w is zero for independent editable sheet renders. During
  // a camera gesture all sheets share a viewport and a single depth buffer.
  uniform vec4 placement;
  uniform bool pad;
  uniform float shade;
  #endif
  uniform vec2 origin,extent,sz,slope;
  uniform float thickness,drop;
  uniform vec3 lamp,halfway;
  layout(location=0) in vec4 segment;
  layout(location=1) in vec2 corner;
  layout(location=2) in vec3 wallInk;
  flat out vec3 edge;
  out vec2 uv;
  out float brightness;
  vec2 node(ivec2 p){
    vec2 material=texelFetch(grid,p,0).rg;
    #ifdef LOCAL_GPU
    // Mirror a camera turn without uploading another copy of the grid.
    // Same rear height as Reverse.rear, including a compressed cut edge.
    if(placement.w<0.)material.x=-material.x-thickness*(instant?.999:.99)*material.y;
    #endif
    return material;
  }
  float spec(float n){n=max(n,0.);n*=n;n*=n;n*=n;return n*n;}
  void main(){
    ivec2 count=textureSize(grid,0),last=count-1;
    vec2 xy;float z;edge=wallInk;
    #ifdef LOCAL_GPU
    if(pad){
      xy=segment.xy;z=placement.w*segment.z-(placement.w<0.?thickness:0.);
      brightness=1.;
    }else if(shade>0.){
      xy=vec2(gl_VertexID%2,gl_VertexID/2)*sz;z=0.;
      brightness=-1.-shade;
    }else
    #endif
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
      #ifdef LOCAL_GPU
      if(direct){
        float incidence=clamp(eye.x*eye.z*5.,0.,1.);
        brightness=(.93+.09*incidence*segment.w*mix(lamp.x,lamp.y,segment.z))
                   *(.905+.095*incidence*(1.-2.*lower));
      }
      #endif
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
      #ifdef LOCAL_GPU
      if(direct){
        brightness*=clamp(eye.x*eye.z*5.,0.,1.);
        if(underside){
          float bulk=thickness*(1.-(instant?.999:.99)*clamp(material.y,0.,1.));
          z-=bulk;brightness*=-.74;
        }
      }
      #endif
    }
    uv=xy/sz;
    #ifdef LOCAL_GPU
    if(direct){
      // At grazing angles the inverse of the sheet plane is singular.
      // Project the entire paper and depth-test along the viewing ray.
      xy+=placement.xy;z+=placement.z;
      float t=eye.w*xy.y+eye.z*z;
      vec2 screen=vec2(eye.x*xy.x+eye.y*t,eye.z*xy.y-eye.w*z);
      if(placement.w<0.)screen.x=-screen.x;
      if(placement.w!=0.)screen=mat2(spin.x,spin.y,-spin.y,spin.x)*screen;
      float depth=-eye.y*xy.x+eye.x*t;
      vec2 projected=2.*(screen-origin)/extent-1.;
      gl_Position=vec4(projected.x,-projected.y,-depth*invDepth,1.);
      return;
    }
    #endif
    // The outer studio projects the in-plane axes. Only project height here.
    vec2 ndc=2.*(xy+z*slope-origin)/extent-1.;
    gl_Position=vec4(ndc.x,-ndc.y,-z/256.,1.);
  }`;
  const fragment=`#version 300 es
  precision highp float;
  uniform bool walls;
  uniform sampler2D pigment;
  flat in vec3 edge;
  in vec2 uv;
  in float brightness;
  out vec4 color;
  void main(){
    if(walls){color=vec4(edge*brightness,1.);return;}
    vec4 ink=texture(pigment,uv);
    #ifdef LOCAL_GPU
    if(brightness< -1.){color=ink*(-1.-brightness);return;}
    #endif
    if(ink.a<.003) discard;
    vec3 glint=vec3(1.,.980392,.92941)*max(brightness,0.)*.25*ink.a;
    color=vec4(ink.rgb*(1.+.86*min(brightness,0.)+.36*max(brightness,0.))+glint,ink.a);
  }`;
  const flat=new WeakMap();
  const sheet=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  let gpu=null,disabled=false;
  function engine(local=null){
    const surface=local?.canvas||sheet(1,1);
    const gl=local||surface.getContext('webgl2',{alpha:true,depth:true,stencil:false,antialias:true,
      premultipliedAlpha:true,preserveDrawingBuffer:false});
    if(!gl)throw Error('WebGL2 unavailable');
    if(!local)surface.addEventListener('webglcontextlost',()=>{disabled=true;gpu=null});
    const program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,local?src.replace('#version 300 es','#version 300 es\n#define LOCAL_GPU'):src);
      gl.compileShader(sh);
      if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(program,sh);gl.deleteShader(sh);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u={};
    for(const k of ['grid','pigment','walls','instant','origin','extent','sz','slope','thickness','drop','lamp','halfway'])
      u[k]=gl.getUniformLocation(program,k);
    if(local)for(const k of ['direct','underside','eye','spin','invDepth','placement','pad','shade'])u[k]=gl.getUniformLocation(program,k);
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
    return {gl,surface,u,corners,max,pool:[],clock:0,cache:new WeakMap()};
  }
  function texture(gl,filter){
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return tex;
  }
  const contour=tex=>EdgeInk.contour(tex);
  function upload(work,tex,f,cut,edgeColor,opposite){
    const {gl,pool}=work,{cols,rows,top,press}=f;
    // A full card can carry many small reliefs. Count their actual grid,
    // index and texture storage to avoid cycling every layer through 8 slots.
    // Gloss changes the print as the camera moves, but the cut stays put.
    let obj=pool.find(o=>o.field===f)||pool.find(o=>o.tex===tex);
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
    if(opposite&&obj.back!==opposite){
      gl.activeTexture(gl.TEXTURE0);
      obj.reverse??=texture(gl,gl.LINEAR);gl.bindTexture(gl.TEXTURE_2D,obj.reverse);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,opposite);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      obj.back=opposite;
    }
    const data=edgeColor?.contour||contour(cut);
    if(obj.segs!==data){
      obj.segs=data;
      obj.cut=cut;obj.segments=data.length/4;
      gl.bindBuffer(gl.ARRAY_BUFFER,obj.walls);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    }
    // One 8-bit colour per extruded contour segment. A uniform ink uses
    // the constant vertex attribute and does not allocate a colour buffer.
    const rgb=edgeColor?.rgb;
    if(rgb&&obj.rgb!==rgb){
      obj.inkBuffer??=gl.createBuffer();obj.rgb=rgb;
      gl.bindBuffer(gl.ARRAY_BUFFER,obj.inkBuffer);gl.bufferData(gl.ARRAY_BUFFER,rgb,gl.DYNAMIC_DRAW)
    }
    obj.bytes=tex.width*tex.height*(obj.back?8:4)+cols*rows*24+obj.segments*8+(obj.rgb?.byteLength||0)+(obj.padData?.byteLength||0)+(obj.shadow?obj.shadow.width*obj.shadow.height*4:0);
    obj.clock=++work.clock;
    let total=pool.reduce((sum,o)=>sum+o.bytes,0);
    while(pool.length>1&&(pool.length>40||total>96*1024*1024)){
      const old=pool.reduce((a,b)=>a.clock<b.clock?a:b);
      gl.deleteTexture(old.ink);gl.deleteTexture(old.grid);if(old.reverse)gl.deleteTexture(old.reverse);
      if(old.padBuffer)gl.deleteBuffer(old.padBuffer);if(old.shadowInk)gl.deleteTexture(old.shadowInk);
      gl.deleteBuffer(old.walls);gl.deleteBuffer(old.faces);if(old.inkBuffer)gl.deleteBuffer(old.inkBuffer);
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
  function draw(work,f,tex,yaw,pitch,thickness,edgeColor,cut,opposite=null){
    const {gl,u,surface,max}=work;
    if(gl.isContextLost())throw Error('WebGL2 context lost');
    const obj=upload(work,tex,f,cut,edgeColor,opposite),w=tex.width,h=tex.height;
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    const px=sy/Math.max(.001,cy*cp),py=-sp/Math.max(.001,cp);
    const drop=.82*Math.max(0,1-1.2*Math.hypot(px,py));
    const lo=obj.lo-thickness,hi=obj.hi;
    let x,y,width,height;
    if(u.direct){
      gl.uniform1i(u.direct,opposite?1:0);gl.uniform1i(u.underside,0);
    }
    if(opposite){
      // Bound the projected 3D box, not the unbounded height / cos(yaw).
      const zx=sy*cp,xy=sy*sp*h;
      x=Math.floor(Math.min(0,xy)+Math.min(zx*lo,zx*hi))-1;
      y=Math.floor(Math.min(-sp*lo,-sp*hi))-1;
      width=Math.ceil(cy*w+Math.max(0,xy)+Math.max(zx*lo,zx*hi))+1-x;
      height=Math.ceil(cp*h+Math.max(-sp*lo,-sp*hi))+1-y;
      gl.uniform4f(u.eye,cy,sy,cp,sp);
      gl.uniform1f(u.invDepth,1/(w+h+Math.max(-lo,hi)+1));
    }else{
      x=Math.floor(Math.min(px*lo,px*hi))-1;y=Math.floor(Math.min(py*lo,py*hi))-1;
      width=w+Math.ceil(Math.max(px*lo,px*hi))+1-x;
      height=h+Math.ceil(Math.max(py*lo,py*hi)+drop*thickness)+1-y;
    }
    if(width>max||height>max)throw Error('Paper surface exceeds GPU limits');
    if(surface.width<width)surface.width=Math.min(max,Math.ceil(width/64)*64);
    if(surface.height<height)surface.height=Math.min(max,Math.ceil(height/64)*64);
    const offset=surface.height-height;
    gl.viewport(0,offset,width,height);gl.scissor(0,offset,width,height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(u.origin,x,y);gl.uniform2f(u.extent,width,height);
    gl.uniform2f(u.sz,w,h);gl.uniform2f(u.slope,px,py);
    gl.uniform1i(u.instant,f.instant?1:0);
    gl.uniform1f(u.thickness,thickness);gl.uniform1f(u.drop,drop);
    lighting(gl,u,cy,sy,cp,sp);
    paintSheet(work,obj,thickness,edgeColor,opposite,false);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Paper mesh draw failed');
    const old=work.cache.get(f)?.result?.canvas;
    const canvas=old?.width===width&&old.height===height?old:sheet(width,height);
    const c=canvas.getContext('2d');c.globalCompositeOperation='copy';
    c.drawImage(surface,0,0,width,height,0,0,width,height);c.globalCompositeOperation='source-over';
    return {canvas,x,y};
  }
  function lighting(gl,u,cy,sy,cp,sp){
    let lx=-.53*cy-.74*sy-.21,ly=-.57*cp+(.74*cy-.53*sy)*sp-.22,lz=(.74*cy-.53*sy)*cp+.57*sp+.22;
    const ln=1/Math.hypot(lx,ly,lz);lx*=ln;ly*=ln;lz*=ln;
    const hx=lx-sy,hy=ly+sp*cy,hz=lz+cp*cy,hn=1/Math.max(.001,Math.hypot(hx,hy,hz));
    gl.uniform3f(u.lamp,lx,ly,lz);gl.uniform3f(u.halfway,hx*hn,hy*hn,hz*hn);
  }
  function paintSheet({gl,u},obj,thickness,edgeColor,opposite,mirror){
    if(thickness>0&&obj.segments){
      gl.uniform1i(u.walls,1);gl.enableVertexAttribArray(1);
      gl.bindBuffer(gl.ARRAY_BUFFER,obj.walls);gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,4,gl.SHORT,false,0,0);gl.vertexAttribDivisor(0,1);
      if(edgeColor.rgb){
        gl.bindBuffer(gl.ARRAY_BUFFER,obj.inkBuffer);gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2,3,gl.UNSIGNED_BYTE,true,0,0);gl.vertexAttribDivisor(2,1)
      }else{
        const rgb=parseInt(edgeColor.slice(1),16);
        gl.vertexAttrib3f(2,((rgb>>16)&255)/255,((rgb>>8)&255)/255,(rgb&255)/255)
      }
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,obj.segments);
      if(edgeColor.rgb){gl.vertexAttribDivisor(2,0);gl.disableVertexAttribArray(2)}
      gl.vertexAttribDivisor(0,0);gl.disableVertexAttribArray(0);gl.disableVertexAttribArray(1);
    }
    gl.uniform1i(u.walls,0);
    if(opposite){gl.enable(gl.CULL_FACE);gl.cullFace(mirror?gl.FRONT:gl.BACK)}
    gl.drawElements(gl.TRIANGLE_STRIP,obj.count,gl.UNSIGNED_INT,0);
    if(opposite){
      // A curled edge may expose the opposite printed side of this sheet.
      gl.cullFace(mirror?gl.BACK:gl.FRONT);gl.uniform1i(u.underside,1);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,mirror?obj.ink:obj.reverse);
      gl.drawElements(gl.TRIANGLE_STRIP,obj.count,gl.UNSIGNED_INT,0);
      gl.disable(gl.CULL_FACE);
    }
  }
  // Use the same physical surfaces and pigments, but composite once after
  // the complete turn frame. No per-layer readback, temporary canvases,
  // error polling or CPU intersection masks in this pass.
  function scene(work,view,items){
    const {gl,u,surface,max}=work;
    const {width,height,cx,cy,scale,dir,yaw,pitch}=view;
    if(!items.length||width>max||height>max||!width||!height||scale<=0)return null;
    if(gl.isContextLost())throw Error('WebGL2 context lost');
    if(surface.width<width)surface.width=width;
    if(surface.height<height)surface.height=height;
    const off=surface.height-height,mirror=dir<0;
    const co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
    const side=co*cp<Math.cos(1.18);
    const drop=.82*Math.max(0,1-1.2*Math.hypot(si/(co*cp),sp/cp));
    const bounds=items.reduce((b,q)=>Math.max(b,Math.abs(q.x)+q.tex.width+Math.abs(q.y)+q.tex.height+Math.abs(q.z)),512);
    gl.viewport(0,off,width,height);gl.scissor(0,off,width,height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(u.direct,1);gl.uniform4f(u.eye,co,si,cp,sp);
    gl.uniform1f(u.invDepth,1/(bounds+1024));
    gl.uniform2f(u.spin,Math.cos(view.roll||0),Math.sin(view.roll||0));
    gl.uniform2f(u.origin,-cx/scale,-cy/scale);
    gl.uniform2f(u.extent,width/scale,height/scale);
    gl.uniform1f(u.drop,drop);
    lighting(gl,u,co,si,cp,sp);
    for(const item of items){
      const {tex,field,edge,cut,thickness,opposite,x,y,z,pad,shadow}=item;
      const obj=upload(work,tex,paperField(field,cut),cut,edge,opposite);
      gl.uniform1i(u.underside,0);
      if(shadow&&shadow.alpha>.001){
        const t=shadow.tex;
        gl.activeTexture(gl.TEXTURE0);
        obj.shadowInk??=texture(gl,gl.LINEAR);
        gl.bindTexture(gl.TEXTURE_2D,obj.shadowInk);
        if(obj.shadow!==t){
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,t);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);obj.shadow=t
        }
        gl.uniform2f(u.sz,t.width*2,t.height*2);
        gl.uniform4f(u.placement,shadow.x,shadow.y,shadow.z,dir);
        gl.uniform1f(u.shade,shadow.alpha);gl.uniform1i(u.walls,0);
        gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.enable(gl.DEPTH_TEST);
        gl.uniform1f(u.shade,0);
        gl.bindTexture(gl.TEXTURE_2D,obj.ink)
      }
      gl.uniform2f(u.sz,tex.width,tex.height);
      gl.uniform1i(u.instant,field?.instant?1:0);
      gl.uniform1f(u.thickness,thickness);
      gl.uniform4f(u.placement,x,y,z,dir);
      if(pad){
        obj.padBuffer??=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,obj.padBuffer);
        if(obj.padData!==pad.data){
          gl.bufferData(gl.ARRAY_BUFFER,pad.data,gl.STATIC_DRAW);obj.padData=pad.data
        }
        gl.uniform1i(u.pad,1);gl.uniform1i(u.walls,1);
        gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
        gl.vertexAttribPointer(2,3,gl.FLOAT,false,24,12);
        gl.drawArrays(gl.TRIANGLES,0,pad.data.length/6);
        gl.disableVertexAttribArray(0);gl.disableVertexAttribArray(2);gl.uniform1i(u.pad,0)
      }
      if(mirror){
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,obj.reverse)
      }
      paintSheet(work,obj,thickness,edge,side&&opposite,mirror)
    }
    gl.uniform4f(u.placement,0,0,0,0);
    if(!work.checkedScene){
      if(gl.getError()!==gl.NO_ERROR)throw Error('Unable to draw the stack');
      work.checkedScene=true
    }
    return surface
  }
  function paperField(field,cut){
    if(field)return field;
    // A plain sheet can still have a painted rim, including at edge-on angles.
    let f=flat.get(cut);
    if(!f){
      f={cols:2,rows:2,dx:cut.width,dy:cut.height,top:new Float32Array(4)};
      flat.set(cut,f);
    }
    return f
  }
  function cached(work,field,tex,yaw,pitch,thickness,edgeColor,cut,opposite=null){
    const f=paperField(field,cut),old=work.cache.get(f);
    if(old&&old.tex===tex&&old.top===f.top&&old.press===f.press&&old.version===f.version&&
       old.yaw===yaw&&old.pitch===pitch&&old.thickness===thickness&&old.edgeColor===edgeColor&&
       old.opposite===opposite&&old.cut===cut)return old.result;
    const result=draw(work,f,tex,yaw,pitch,thickness,edgeColor,cut,opposite);
    work.cache.set(f,{result,tex,top:f.top,press:f.press,version:f.version,yaw,pitch,thickness,edgeColor,opposite,cut});
    return result
  }
  function render(field,tex,yaw=0,pitch=0,thickness=5,edgeColor='#ffefc6',cut=tex){
    if(typeof LocalGPU!=='undefined'&&LocalGPU.enabled()){
      const view=LocalGPU.project(field,tex,yaw,pitch,thickness,edgeColor,cut);
      if(view)return view
    }
    if(!disabled)try{
      return cached(gpu??=engine(),field,tex,yaw,pitch,thickness,edgeColor,cut);
    }catch(err){disabled=true;gpu=null;console.warn('Using software paper mesh.',err)}
    return SoftPaper.render(paperField(field,cut),tex,yaw,pitch,thickness,edgeColor);
  }
  function accelerator(gl){
    if(!LocalGPU.available())throw Error('Local mode only');
    const work=engine(gl),draw=cached.bind(null,work);
    draw.scene=(view,items)=>scene(work,view,items);
    return draw
  }
  return Object.freeze({render,accelerator,software:()=>disabled&&!(typeof LocalGPU!=='undefined'&&LocalGPU.enabled())});
})();
