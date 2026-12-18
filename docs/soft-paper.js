'use strict';
/**
 * CPU fallback for a paper height mesh. All positions are in native, unscaled
 * texture pixels. The standard path delegates the paper plane to the canvas.
 * The profile path projects both faces and the rim directly into view space,
 * including when the plane's inverse ceases to exist at a quarter turn.
 */
const SoftPaper=(()=>{
  const {min,max,ceil,floor,abs,sqrt}=Math;
  const sources=new WeakMap(),cache=new WeakMap(),directCache=new WeakMap();
  const sheet=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  const clamp=(x,a,b)=>x<a?a:x>b?b:x;

  // A real wall quad follows every opaque/translucent boundary, including
  // edges of interior holes. Store lattice coordinates plus its outward normal.
  function source(tex,needContour=true){
    const w=tex.width,h=tex.height;
    let m=sources.get(tex);
    if(!m||m.w!==w||m.h!==h){
      m={pixels:tex.getContext('2d').getImageData(0,0,w,h).data,w,h};
      sources.set(tex,m)
    }
    if(!needContour||m.contour)return m;
    const pixels=m.pixels;
    const contour=[];
    for(let y=0;y<=h&&contour.length<320000;y++){
      let left=false;
      for(let x=0,j=y*w*4+3;x<=w;x++,j+=4){
        const filled=y<h&&x<w&&pixels[j]>=96;
        if(filled!==left)contour.push(x,y,0,filled?-1:1);
        if(x<w&&filled!==(y>0&&pixels[j-w*4]>=96))contour.push(x,y,1,filled?-1:1);
        left=filled;
      }
    }
    m.contour=new Int32Array(contour);return m;
  }

  function render(field,tex,yaw=0,pitch=0,thickness=5,edgeColor='#ffefc6',direct=false,reverse=null,moving=false){
    const {w,h,pixels,contour:rimPath}=source(tex,!edgeColor.rgb);
    const contour=edgeColor.contour||rimPath;
    const f=field||{cols:2,rows:2,dx:w,dy:h,top:[0,0,0,0]};
    const {top,press,cols,rows,dx,dy}=f;
    const memo=direct?directCache:cache,last=memo.get(f);
    if(last&&last.tex===tex&&last.top===top&&last.press===press&&last.version===f.version&&
       last.yaw===yaw&&last.pitch===pitch&&last.thickness===thickness&&last.color===edgeColor&&last.reverse===reverse&&last.moving===moving)
      return last.result;

    // Preserve the last row/column when simplifying unusually dense meshes.
    const planar=last?.top===top?last.planar:!top.some(Boolean);
    const smoothPlane=planar&&(!press||!(last?.press===press?last.crimped:press.some(Boolean)));
    const instant=!!f.instant,front=!direct&&(instant||f.conformed)&&abs(yaw)+abs(pitch)<1e-6;
    // Do not decimate a pinpoint imprint out of existence. Front editing
    // uses the complete grid and a single upsampled light pass.
    // Motion uses fewer samples and returns to full relief at pointer-up.
    const stack=moving==='stack';
    const target=stack?(f.fine?3400:2200):moving?(f.fine?10000:5200):(instant?74000:31000);
    const step=smoothPlane?max(cols,rows):(!moving&&(front||f.fine))?1:max(1,ceil(sqrt(cols*rows/target)));
    const nx=ceil((cols-1)/step)+1,ny=ceil((rows-1)/step)+1,N=nx*ny;
    const vec=()=>new Float32Array(N+4);
    const x=vec(),y=vec(),z=vec(),u=vec(),v=vec(),light=vec(),bulk=vec();
    const cy=Math.cos(yaw),cp=Math.cos(pitch),sy=Math.sin(yaw),sp=Math.sin(pitch);
    const projX=direct?sy*cp:sy/max(.001,cy*cp),projY=direct?-sp:-sp/max(.001,cp);
    const xx=direct?cy:1,xy=direct?sy*sp:0,yy=direct?cp:1;
    const tilt=direct?Math.hypot(sy/max(.001,cy*cp),sp/max(.001,cp)):Math.hypot(projX,projY);
    const drop=.82*max(0,1-1.2*tilt),wallX=xy*drop-projX,wallY=yy*drop-projY;
    // At a profile both sides receive the same ambient light. This avoids a
    // jump in the brightness of a raised fold as the other side comes forward.
    const incidence=direct?clamp(cy*cp*5,0,1):1;
    const depthCoord=direct?vec():z;
    const back=direct&&reverse?source(reverse,false).pixels:null;
    // Warm upper-left key light, transformed into paper coordinates. Subtract
    // flat-plane illumination so untouched pigment reproduces faithfully.
    let lx=-.53*cy-.74*sy-.21,ly=-.57*cp+(.74*cy-.53*sy)*sp-.22,lz=(.74*cy-.53*sy)*cp+.57*sp+.22;
    const lnorm=1/Math.hypot(lx,ly,lz);
    lx*=lnorm;ly*=lnorm;lz*=lnorm;
    let hx=lx-sy,hy=ly+sp*cy,hz=lz+cp*cy;
    const hnorm=1/max(.001,Math.hypot(hx,hy,hz));
    hx*=hnorm;hy*=hnorm;hz*=hnorm;
    const specular=n=>{if(n<=0)return 0;n*=n;n*=n;n*=n;return n*n};
    const spec0=specular(hz);
    let left=Infinity,right=-Infinity,up=Infinity,down=-Infinity;
    for(let j=0,k=0;j<ny;j++){
      const row=min(rows-1,j*step);
      for(let i=0;i<nx;i++,k++){
        const col=min(cols-1,i*step),q=row*cols+col;
        u[k]=i===nx-1?w:col*dx;v[k]=j===ny-1?h:row*dy;
        z[k]=top[q];bulk[k]=thickness*(1-(instant?.999:.99)*clamp(press?.[q]||0,0,1));
        x[k]=xx*u[k]+xy*v[k]+projX*z[k];y[k]=yy*v[k]+projY*z[k];
        if(direct)depthCoord[k]=-sy*u[k]+cy*(sp*v[k]+cp*z[k]);
        const bx=x[k]+wallX*bulk[k],by=y[k]+wallY*bulk[k];
        left=min(left,x[k],bx);right=max(right,x[k],bx);
        up=min(up,y[k],by);down=max(down,y[k],by);
        const gx=(top[col?q-1:q]-top[col<cols-1?q+1:q])/(dx*(col&&col<cols-1?2:1));
        const gy=(top[row?q-cols:q]-top[row<rows-1?q+cols:q])/(dy*(row&&row<rows-1?2:1));
        const inv=1/sqrt(1+gx*gx+gy*gy);
        const key=(lx*gx+ly*gy+lz)*inv-lz,shine=specular((hx*gx+hy*gy+hz)*inv)-spec0;
        light[k]=incidence*(instant?clamp(1.12*key+.31*shine-.075*(press?.[q]||0),-.6,.58):clamp(.93*key+.22*shine,-.55,.55));
      }
    }
    left=floor(left)-1;up=floor(up)-1;
    const outW=ceil(right)+1-left,outH=ceil(down)+1-up;
    // Bound temporary color/depth buffers for grazing angles. Restore native
    // dimensions on output so the caller doesn't need to compensate for LOD.
    const budget=stack?42000:moving?96000:planar||front?230000:abs(yaw)+abs(pitch)<.01?530000:315000;
    const scale=min(1,sqrt(budget/(outW*outH)));
    const W=ceil(outW*scale),H=ceil(outH*scale),sx=W/outW,sy2=H/outH;
    for(let i=0;i<N;i++){x[i]=(x[i]-left)*sx;y[i]=(y[i]-up)*sy2}
    const temp=sheet(W,H),ctx=temp.getContext('2d'),im=ctx.createImageData(W,H),dst=im.data;
    const depth=new Float32Array(W*H);depth.fill(-Infinity);
    const tones=edgeColor.rgb,rgb=tones?0:parseInt(edgeColor.slice(1),16);
    let red=(rgb>>16)&255,green=(rgb>>8)&255,blue=rgb&255;

    // A tangent ray can encounter either face, a fold, or an exposed wall.
    // Compare depths along that ray, never just the local height of the sheet.
    function tri(a,b,c,wall,underside=false){
      const ax=x[a],ay=y[a],bx=x[b],by=y[b],cx=x[c],cy=y[c];
      const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if(abs(det)<1e-8||(!wall&&back&&(underside?det>=0:det<=0)))return;
      const x1=max(0,ceil(min(ax,bx,cx)-.500001));
      const x2=min(W-1,floor(max(ax,bx,cx)-.499999));
      const y1=max(0,ceil(min(ay,by,cy)-.500001));
      const y2=min(H-1,floor(max(ay,by,cy)-.499999));
      if(x2<x1||y2<y1)return;
      const ib=(cy-ay)/det,jb=(ax-cx)/det,ic=(ay-by)/det,jc=(bx-ax)/det;
      const az=depthCoord[a],bz=depthCoord[b]-az,cz=depthCoord[c]-az,ua=u[a],ub=u[b]-ua,uc=u[c]-ua;
      const va=v[a],vb=v[b]-va,vc=v[c]-va,la=light[a],lb=light[b]-la,lc=light[c]-la;
      const ink=underside?back:pixels;
      for(let row=y1;row<=y2;row++){
        let B=(x1+.5-ax)*ib+(row+.5-ay)*jb,C=(x1+.5-ax)*ic+(row+.5-ay)*jc;
        for(let col=x1,k=row*W+x1;col<=x2;col++,k++,B+=ib,C+=ic){
          if(B<-.000001||C<-.000001||B+C>1.000001)continue;
          const d=az+B*bz+C*cz;
          if(d<depth[k]-.00001)continue;
          const out=k*4;
          if(wall){
            const tone=la+B*lb+C*lc;
            dst[out]=red*tone;dst[out+1]=green*tone;dst[out+2]=blue*tone;dst[out+3]=255;
          }else{
            const tx=clamp(floor(ua+B*ub+C*uc),0,w-1),ty=clamp(floor(va+B*vb+C*vc),0,h-1);
            const pos=(tx+w*ty)*4,alpha=ink[pos+3];
            if(!alpha)continue;
            const shade=la+lb*B+lc*C,s=1+.86*min(shade,0)+.36*max(shade,0),glow=.25*max(shade,0);
            let r=ink[pos]*s+255*glow,g=ink[pos+1]*s+250*glow,b=ink[pos+2]*s+237*glow;
            let coverage=alpha;
            if(alpha<255&&dst[out+3]&&abs(d-depth[k])>.00001){
              const retained=dst[out+3]*(1-alpha/255);
              coverage+=retained;
              r=(r*alpha+dst[out]*retained)/coverage;
              g=(g*alpha+dst[out+1]*retained)/coverage;
              b=(b*alpha+dst[out+2]*retained)/coverage;
            }
            dst[out]=r;dst[out+1]=g;dst[out+2]=b;dst[out+3]=coverage;
          }
          depth[k]=d;
        }
      }
    }

    // Intersect each alpha silhouette segment with the same two mesh
    // triangles used below. Extrude it downward by its local compressed depth.
    function rim(px,py,k,tone){
      const col=min(nx-2,floor(px/(step*dx))),row=min(ny-2,floor(py/(step*dy)));
      const q=col+row*nx,fx=(px-u[q])/(u[q+1]-u[q]),fy=(py-v[q])/(v[q+nx]-v[q]);
      const reverse=fx+fy>1,a=reverse?q+nx+1:q,b=q+1,c=q+nx;
      const B=reverse?1-fy:fx,C=reverse?1-fx:fy,A=1-B-C;
      const thick=bulk[a]*A+bulk[b]*B+bulk[c]*C;
      z[k]=A*z[a]+B*z[b]+C*z[c];z[k+2]=z[k]-thick;
      x[k]=(xx*px+xy*py+projX*z[k]-left)*sx;y[k]=(yy*py+projY*z[k]-up)*sy2;
      if(direct){
        depthCoord[k]=-sy*px+cy*(sp*py+cp*z[k]);
        depthCoord[k+2]=depthCoord[k]-cy*cp*thick
      }
      x[k+2]=x[k]+wallX*thick*sx;y[k+2]=y[k]+wallY*thick*sy2;
      if(instant)tone*=1-.24*clamp((1-thick/thickness)/.999,0,1);
      light[k]=tone*(.905+.095*incidence);light[k+2]=tone*(.905-.095*incidence);
    }
    if(thickness>0)for(let i=0;i<contour.length;i+=4){
      const px=contour[i],py=contour[i+1],horizontal=contour[i+2],sign=contour[i+3];
      if(tones){const j=i/4*3;red=tones[j];green=tones[j+1];blue=tones[j+2]}
      // Back-facing walls normally lie inside the paper and are occluded.
      const tone=.93+.09*incidence*sign*(horizontal?ly:lx);
      rim(px,py,N,tone);rim(px+horizontal,py+1-horizontal,N+1,tone);
      tri(N,N+1,N+2,true);tri(N+1,N+3,N+2,true);
    }
    if((!planar&&!front)||direct){
      for(let j=0;j<ny-1;j++)for(let i=0,k=j*nx;i<nx-1;i++,k++){
        tri(k,k+1,k+nx,false);tri(k+nx+1,k+nx,k+1,false);
      }
      if(back&&!smoothPlane){
        // Offset the reverse face by the *local* remaining thickness. A
        // pressed border and the two ends of its wall share exact vertices.
        for(let k=0;k<N;k++){
          const d=bulk[k];
          x[k]+=wallX*d*sx;y[k]+=wallY*d*sy2;
          depthCoord[k]-=cy*cp*d;light[k]*=-.74
        }
        for(let j=0;j<ny-1;j++)for(let i=0,k=j*nx;i<nx-1;i++,k++){
          tri(k,k+1,k+nx,false,true);tri(k+nx+1,k+nx,k+1,false,true)
        }
      }
    }
    ctx.putImageData(im,0,0);
    let canvas=temp;
    if(W!==outW||H!==outH){
      canvas=sheet(outW,outH);canvas.getContext('2d').drawImage(temp,0,0,outW,outH);
    }
    // A completely flat face is an exact affine blit. Keep the printed
    // texture at its full resolution on top of its depth-tested walls.
    if(front&&!planar){
      // The orthographic z projection vanishes at zero tilt. Keep the print
      // native, shading it from the full-resolution grid instead of drawing
      // hundreds of thousands of coplanar triangles. Preserve cut alpha.
      const map=sheet(nx,ny),g=map.getContext('2d'),tones=g.createImageData(nx,ny);
      for(let k=0;k<N;k++){
        const v=light[k],p=4*k;
        if(v>0){
          tones.data[p]=255;tones.data[p+1]=250;tones.data[p+2]=237;
          tones.data[p+3]=v*.55*255;
        }else tones.data[p+3]=-v*.86*255;
      }
      g.putImageData(tones,0,0);
      const face=sheet(w,h),paint=face.getContext('2d');
      paint.drawImage(tex,0,0);paint.globalCompositeOperation='source-atop';
      paint.drawImage(map,-dx*.5,-dy*.5,dx*nx,dy*ny);
      canvas.getContext('2d').drawImage(face,-left,-up);
    }else if(planar&&!direct)canvas.getContext('2d').drawImage(tex,-left,-up);
    const result={canvas,x:left,y:up};
    memo.set(f,{tex,top,press,planar,crimped:!smoothPlane,version:f.version,yaw,pitch,thickness,color:edgeColor,reverse,moving,result});
    return result;
  }
  return Object.freeze({render});
})();

const Grazing=Object.freeze({
  render(m,tex,yaw,pitch,thickness,edgeTint,oppositeTex=null,moving=false){
    if(oppositeTex&&typeof LocalGPU!=='undefined'&&LocalGPU.enabled()){
      const view=LocalGPU.project(m.field,tex,yaw,pitch,thickness,edgeTint,m.tex,oppositeTex);
      if(view)return view
    }
    return SoftPaper.render(m.field,tex,yaw,pitch,thickness,edgeTint,true,oppositeTex,moving)
  }
});
