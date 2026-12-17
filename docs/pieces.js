'use strict';
/**
 * Pixel operations on individual paper pieces. The input canvas and returned
 * textures are immutable snapshots. All coordinates are LOCAL to that canvas.
 * A stroke has {mode, points:[[x,y], ...], radius, color, opacity}. Other
 * operations (e.g. the embossing stylus) are ignored and can share the log.
 */
const Pieces = (() => {
  const HIT = 8, MIN_ISLAND = 30;
  const modes = new Set(['trim','restore','paint','unpaint','inside','outside','erasePart']);
  const alphaMaps = new WeakMap();
  let prefix = null;

  function sheet(w,h) {
    const s = document.createElement('canvas');
    s.width = w;
    s.height = h;
    return s;
  }
  function copy(src) {
    const result = sheet(src.width,src.height);
    result.getContext('2d').drawImage(src,0,0);
    return result;
  }
  function indexAt(tex,x,y) {
    return x>=0 && y>=0 && x<tex.width && y<tex.height
      ? Math.floor(y)*tex.width + Math.floor(x) : -1;
  }
  function mapFor(tex,version=tex) {
    let map = alphaMaps.get(version);
    const w=tex.width, h=tex.height;
    if (map && map.w===w && map.h===h) return map;
    const rgba=tex.getContext('2d').getImageData(0,0,w,h).data;
    const a=new Uint8Array(w*h);
    for (let i=0; i<a.length; ++i) a[i]=rgba[i*4+3];
    map={w,h,a};
    alphaMaps.set(version,map);
    return map;
  }

  /** Alpha-aware hit test, including lasso holes and erased edges. */
  function pick(tex,x,y,version=tex) {
    const i=indexAt(tex,x,y);
    return i>=0 && mapFor(tex,version).a[i]>=HIT;
  }

  /** Tight visible bounding box, or null for an empty piece. */
  function bounds(tex) {
    const map=mapFor(tex);
    if (!Object.hasOwn(map,'rect')) {
      const {w,h,a}=map;
      let x0=w, x1=-1, y0=h, y1=-1;
      for (let y=0; y<h; y++) {
        const offset=y*w;
        let first=0,last=w-1;
        while (first<w && a[offset+first]<HIT) first++;
        if (first===w) continue;
        while (last>first && a[offset+last]<HIT) last--;
        x0=Math.min(first,x0); x1=Math.max(last,x1);
        y0=Math.min(y,y0); y1=y;
      }
      map.rect=x1<0 ? null : {x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
    }
    return map.rect && {...map.rect};
  }

  // Flood four-connected pixels without recursion. Ignore faint antialiasing
  // as a bridge between separated pieces, and remove the fringe on deletion.
  function flood(data,start,seen,queue,stopAfter=Infinity) {
    const {w,a}=data;
    let n=1;
    queue[0]=start; seen[start]=1;
    for (let head=0;head<n;head++) {
      const i=queue[head], col=i%w;
      if (col && !seen[i-1] && a[i-1]>=HIT) {seen[i-1]=1;queue[n++]=i-1}
      if (col+1<w && !seen[i+1] && a[i+1]>=HIT) {seen[i+1]=1;queue[n++]=i+1}
      if (i>=w && !seen[i-w] && a[i-w]>=HIT) {seen[i-w]=1;queue[n++]=i-w}
      if (i+w<a.length && !seen[i+w] && a[i+w]>=HIT) {seen[i+w]=1;queue[n++]=i+w}
      if (n>stopAfter) break;
    }
    return n;
  }

  /** True if removing the hit component leaves another island of >30 pixels. */
  function disconnect(tex,x,y) {
    if (!pick(tex,x,y)) return false;
    const data=mapFor(tex), a=data.a;
    const seen=new Uint8Array(a.length), queue=new Int32Array(a.length);
    flood(data,indexAt(tex,x,y),seen,queue);
    for (let i=0;i<a.length;i++) {
      if (a[i]>=HIT && !seen[i] && flood(data,i,seen,queue,MIN_ISLAND)>MIN_ISLAND)
        return true;
    }
    return false;
  }

  // Cuts and pigment have separate histories. Repairing an edge can recover
  // the original alpha, while removing pigment can never remove paper.
  function flatten(state) {
    const out=copy(state.src), c=out.getContext('2d');
    if (state.ink) {
      c.globalCompositeOperation='source-atop';
      c.drawImage(state.ink,0,0);
    }
    if (state.removed) {
      c.globalCompositeOperation='destination-out';
      c.drawImage(state.removed,0,0);
    }
    c.globalCompositeOperation='source-over';
    return out;
  }
  function eraseComponent(state,at) {
    const {src,removed}=state;
    const start=indexAt(src,at[0],at[1]);
    if (start<0) return;
    const original=mapFor(src), {w,h}=original;
    const c=removed.getContext('2d'), pixels=c.getImageData(0,0,w,h), mask=pixels.data;
    const a=new Uint8Array(w*h);
    for (let i=0; i<a.length; i++)
      a[i]=Math.round(original.a[i]*(255-mask[4*i+3])/255);
    if (a[start]<HIT) return;
    const seen=new Uint8Array(a.length), queue=new Int32Array(a.length);
    const n=flood({w,a},start,seen,queue);
    for (let j=0; j<n; j++) {
      const i=queue[j], col=i%w;
      mask[i*4+3]=255;
      // A nearly transparent contour must not leave a visible halo.
      for (let k=i-w;k<=i+w;k+=w) {
        if (k<0 || k>=a.length) continue;
        for (let p=k-(col>0); p<=k+(col+1<w); ++p)
          if (a[p] && a[p]<HIT) mask[p*4+3]=255;
      }
    }
    c.putImageData(pixels,0,0);
  }

  function lasso(c,points,keepInside) {
    if (points.length<3) return;
    const [x0,y0]=points[0];
    // Ignore a line or accidental repeated clicks in "keep only" mode.
    let area=0;
    for (let i=2;i<points.length && area<.5;i++) {
      const [x,y]=points[i-1], [u,v]=points[i];
      area+=Math.abs((x-x0)*(v-y0)-(y-y0)*(u-x0));
    }
    if (area<.5) return;
    c.beginPath();
    if (keepInside) c.rect(0,0,c.canvas.width,c.canvas.height);
    c.moveTo(x0,y0);
    for (let i=1;i<points.length;i++) c.lineTo(...points[i]);
    c.closePath(); c.fill('evenodd');
  }

  // Rasterize each gesture as one path. Overlapping segments in a single
  // stroke don't become more opaque merely because pointer events were dense.
  function brush(c,points,radius) {
    const [x0,y0]=points[0];
    c.beginPath();
    if (points.length===1 || points.every(([x,y])=>x===x0 && y===y0)) {
      c.arc(x0,y0,radius,0,2*Math.PI);
      c.fill();
      return;
    }
    c.lineWidth=radius*2;
    c.lineCap='round'; c.lineJoin='round';
    c.moveTo(x0,y0);
    for (let i=1;i<points.length-1;i++) {
      const [x,y]=points[i], [u,v]=points[i+1];
      // Retain sharp corners when input points are far apart.
      if (Math.hypot(u-x,v-y)>Math.max(10,radius*2)) c.lineTo(x,y);
      else c.quadraticCurveTo(x,y,(x+u)/2,(y+v)/2);
    }
    c.lineTo(...points[points.length-1]);
    c.stroke();
  }

  function maskedPaint(c,removed,points,radius) {
    // Don't deposit new pigment on absent paper. If an edge is subsequently
    // restored, it keeps the color that was there before it was trimmed.
    let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
    for (const [x,y] of points) {
      xmin=Math.min(xmin,x); ymin=Math.min(ymin,y);
      xmax=Math.max(xmax,x); ymax=Math.max(ymax,y);
    }
    const x=Math.max(0,Math.floor(xmin-radius-2)), y=Math.max(0,Math.floor(ymin-radius-2));
    const w=Math.min(removed.width,Math.ceil(xmax+radius+2))-x;
    const h=Math.min(removed.height,Math.ceil(ymax+radius+2))-y;
    if (w<1 || h<1) return;
    const tmp=sheet(w,h), b=tmp.getContext('2d');
    b.fillStyle=b.strokeStyle=c.fillStyle;
    b.translate(-x,-y);
    brush(b,points,radius);
    b.globalCompositeOperation='destination-out';
    b.resetTransform(); b.drawImage(removed,x,y,w,h,0,0,w,h);
    c.drawImage(tmp,x,y);
  }

  function apply(state,op,fork) {
    const {mode,points}=op;
    if (!points?.length && !((mode==='trim'||mode==='restore')&&op.mask)) return;
    const pigment=mode==='paint'||mode==='unpaint';
    const key=pigment?'ink':'removed';
    if (!state[key]) {
      if (mode==='restore'||mode==='unpaint') return;
      state[key]=sheet(state.src.width,state.src.height);
    } else if (fork) state[key]=copy(state[key]);
    if (mode==='erasePart') {eraseComponent(state,points[0]);return}
    const c=state[key].getContext('2d');
    c.save();
    c.fillStyle=c.strokeStyle=pigment && /^#[0-9a-f]{6}$/i.test(op.color) ? op.color : '#000000';
    c.globalCompositeOperation=mode==='restore'||mode==='unpaint'?'destination-out':'source-over';
    if((mode==='trim'||mode==='restore')&&op.mask){
      // A split can remove a region with holes. Record the exact removed
      // pixels in the same reversible plane as hand-trimmed strokes.
      SurfaceBrush.pigment(c,op.mask);
    } else if (mode==='inside'||mode==='outside') {
      lasso(c,points,mode==='outside');
    } else {
      const radius=Number.isFinite(op.radius)?Math.max(.25,op.radius):8;
      if (pigment && Number.isFinite(op.opacity))
        c.globalAlpha=Math.max(0,Math.min(1,op.opacity));
      if (pigment && op.mask) SurfaceBrush.pigment(c,op.mask,state.removed);
      else if (mode==='paint' && state.removed) maskedPaint(c,state.removed,points,radius);
      else brush(c,points,radius);
    }
    c.restore();
  }

  /**
   * Return a fresh canvas. Only cache the completed prefix of the most recent
   * piece. The live stroke may be extended in place and undo can replace any
   * earlier operation. Its previous texture remains unchanged in either case.
   */
  function raster(source,ops=[]) {
    const edits=ops.filter(op=>op && modes.has(op.mode));
    if (!edits.length) return copy(source);
    const last=edits.pop();
    const keys=edits.map(op=>JSON.stringify(op));
    if (!prefix || prefix.src!==source || prefix.keys.length>keys.length ||
        prefix.keys.some((key,i)=>key!==keys[i])) {
      prefix={src:source,ink:null,removed:null,keys:[]};
    }
    for (let i=prefix.keys.length; i<edits.length; i++) apply(prefix,edits[i],false);
    prefix.keys=keys;
    const current={...prefix};
    apply(current,last,true);
    return flatten(current);
  }
  return Object.freeze({raster,pick,bounds,disconnect,mapFor});
})();
