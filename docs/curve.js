'use strict';
// New bends use one movable control point. Existing projects may also have
// directional curls running from an anchored point to a free end.
// Heights, widths and positions use the same artwork units as the emboss mesh.
const PaperCurve=(()=>{
  function profile(op){
    const a=op?.points?.[0],b=op?.points?.[1],r=op?.radius;
    if(op?.mode==='bend'){
      if(!a||!(r>0)||![a[0],a[1],r,op.height].every(Number.isFinite)||!op.height)return null;
      const h=Math.max(-75,Math.min(75,op.height)),rr=r*r;
      // A rounded centre and a tangent join to the untouched sheet. No
      // thickness change: the back and compressed cut edges move with it.
      return (x,y)=>{
        const u=x-a[0],v=y-a[1],t=1-(u*u+v*v)/rr;
        return t>0?h*t*t:0
      }
    }
    if(!a||!b||!(r>0)||![a[0],a[1],b[0],b[1],r,op.rise,op.tip].every(Number.isFinite))return null;
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
    if(len<.001||!Number.isFinite(len))return null;
    const rise=Math.min(45,Math.max(0,op.rise)),tip=Math.min(75,Math.max(-75,op.tip));
    if(!rise&&!tip)return null;
    const ux=dx/len,uy=dy/len;
    // Hermite spans share the tangent at the midpoint. A tucked tip needs
    // a round crest. A lifted tip may keep climbing through the midpoint.
    const slope=tip>rise?2*rise*(tip-rise)/tip:0;
    return (x,y)=>{
      const px=x-a[0],py=y-a[1],along=px*ux+py*uy;
      if(!(along>0))return 0;
      const across=(py*ux-px*uy)/r,end=Math.max(0,along-len)/(.45*r);
      const d2=across*across+end*end;
      if(!(d2<1))return 0;
      // A broad centre keeps the full width of a narrow lock together.
      // The rounded cap extends just past the endpoint for edge vertices.
      const u=Math.max(0,(d2-.16)/.84),weight=1-u*u*(3-2*u);
      const t=along/len;
      if(t>=.94)return tip*weight;
      if(t<=.5){
        const s=t*2;
        return weight*s*s*((3-2*s)*rise+(s-1)*slope)
      }
      const s=(t-.5)/.44;
      return weight*(rise+(tip-rise)*s*s*(3-2*s)+.88*slope*s*(1-s)*(1-s))
    }
  }
  function sample(op,x,y){
    const z=profile(op);
    return z?z(x,y):0
  }
  function apply(field,op){
    const z=profile(op);
    if(!z)return;
    const {cols,rows,dx,dy,top}=field,{points:[a,b=a],radius:r}=op;
    const x0=Math.max(0,Math.ceil((Math.min(a[0],b[0])-r)/dx));
    const x1=Math.min(cols-1,Math.floor((Math.max(a[0],b[0])+r)/dx));
    const y0=Math.max(0,Math.ceil((Math.min(a[1],b[1])-r)/dy));
    const y1=Math.min(rows-1,Math.floor((Math.max(a[1],b[1])+r)/dy));
    for(let y=y0;y<=y1;y++)for(let x=x0,i=y*cols+x0;x<=x1;x++,i++){
      const delta=z(x*dx,y*dy);
      if(delta)top[i]=Math.max(-95,Math.min(95,top[i]+delta))
    }
  }
  return Object.freeze({apply,sample})
})();
