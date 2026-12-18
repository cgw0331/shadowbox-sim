'use strict';
/* Window mats in texture coordinates. All drawing is deterministic so a saved piece
   retains the same paper flecks, constellations and wood grain when reopened. */
const MatFrame = (() => {
  const PI = Math.PI, TAU = PI * 2, K = 0.552284749831;
  // Inset means total distance from the outer edge, in the unscaled card's
  // pixels. Legacy width measures a percentage of the image *inside* its mat.
  // Strokes are stored in texture-local pixels, not board coordinates.
  // Translate only the base of an old document, once, on a working copy.
  function offsetInk(layer,delta){
    if(!delta)return;
    for(const key of ['ops','backOps','glaze','edgeStrokes']){
      for(const op of layer[key]||[]){
        for(const point of op.points){point[0]+=delta;point[1]+=delta}
        for(const stroke of [...(op.refine||[]),...(op.rubs||[])])for(const point of stroke.points){point[0]+=delta;point[1]+=delta}
        if(op.region){op.region.x+=delta;op.region.y+=delta}
        if(op.mask){op.mask.x+=delta;op.mask.y+=delta}
      }
    }
  }
  // Only a separate decorative sheet extends beyond the print. Unmarked
  // specs belong to the original padded window mats saved in older .SB files.
  function pad(w,h,b,spec={}) {
    if(spec.kind==='border')return 0;
    if(spec.kind!=='frame')return b;
    const t=Math.max(0,Math.min(100,Number(spec.tight)||0));
    return Math.max(2,Math.round(Math.min(w,h)*(.008+.072*t/100)));
  }
  function inset(w,h,b,spec={}) {
    if(spec.kind==='frame')return pad(w,h,b,spec);
    if(spec.kind==='border')b=0;
    const s=Math.min(w,h);
    if(spec.tight==null)return b+s*Math.max(5,Math.min(28,Number(spec.width)||10))/100;
    const t=Math.max(0,Math.min(100,Math.round(Number(spec.tight)||0)));
    const max=b+s*5/100, min=Math.min(1.5,max);
    return t===100 ? max : min+(max-min)*t/100;
  }
  function geometry(w,h,b,spec={}) {
    b=pad(w,h,b,spec);
    const W=w+2*b, H=h+2*b, s=Math.min(w,h), u=s/1024;
    const cut=inset(w,h,b,spec);
    const ratio=spec.tight==null ? 1 : Math.min(1,cut/(b+s*5/100));
    const shape=spec.shape, rad=spec.kind==='border'?0:spec.kind==='frame'?Math.min(46*u,b*.86):Math.min(46,W/2,H/2);
    const box=(inset,r)=>{
      const p=new Path2D();
      p.roundRect(inset,inset,W-2*inset,H-2*inset,Math.max(0,Math.min(r,W/2-inset,H/2-inset)));
      return p;
    };
    function hole(p,expand=0){
      // Start at the bottom and go up the right side, reversing the outer winding.
      const d=cut-expand, r=W-d, l=d, t=d, z=H-d, x=W/2, y=H/2;
      const a=x-l, q=y-t;
      if(spec.kind&&shape==='round'){
        // Keep all four corners in register with a square-cornered print.
        p.moveTo(l,t);p.lineTo(l,z);p.lineTo(r,z);p.lineTo(r,t);
      }else if(shape==='oval'){
        p.moveTo(x,z);
        p.bezierCurveTo(x+K*a,z,r,y+K*q,r,y);
        p.bezierCurveTo(r,y-K*q,x+K*a,t,x,t);
        p.bezierCurveTo(x-K*a,t,l,y-K*q,l,y);
        p.bezierCurveTo(l,y+K*q,x-K*a,z,x,z);
      }else{
        // A very thin ring follows the backing radius, even for a small upload.
        const corner=(shape==='arch'?24:46)*u;
        const cr=Math.min(a,q,(ratio<1?Math.max(rad-cut,rad+(corner-rad)*ratio):corner)+expand);
        const ax=shape==='arch'?a:cr, ay=shape==='arch'?Math.min(a,(H-2*cut)*.56+expand):cr;
        p.moveTo(l+cr,z);
        p.lineTo(r-cr,z); p.bezierCurveTo(r-cr+K*cr,z,r,z-cr+K*cr,r,z-cr);
        p.lineTo(r,t+ay); p.bezierCurveTo(r,t+ay-K*ay,r-ax+K*ax,t,r-ax,t);
        p.lineTo(l+ax,t); p.bezierCurveTo(l+ax-K*ax,t,l,t+ay-K*ay,l,t+ay);
        p.lineTo(l,z-cr); p.bezierCurveTo(l,z-cr+K*cr,l+cr-K*cr,z,l+cr,z);
      }
      p.closePath(); return p;
    }
    return {W,H,u,cut,ratio,box,rad,ring:hole(box(0,rad)),inside:(e=0)=>hole(new Path2D(),e)};
  }
  function path(w,h,b,spec){return geometry(w,h,b,spec).ring}
  // Keep edge pixels aligned on both the narrow mat and its backing.
  function bleed(c,art,w,h,b){
    const iw=art.naturalWidth||art.width, ih=art.naturalHeight||art.height;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const dw=i?Math.min(b,w):w,dh=j?Math.min(b,h):h;
      if(!dw||!dh)continue;
      c.save();
      c.translate(i>0?b+w:b,j>0?b+h:b);
      c.scale(i?-1:1,j?-1:1);
      const sourceW=dw*iw/w,sourceH=dh*ih/h;
      c.drawImage(art,i>0?iw-sourceW:0,j>0?ih-sourceH:0,sourceW,sourceH,i>0?-dw:0,j>0?-dh:0,dw,dh);
      c.restore();
    }
  }
  function make(art,w,h,b,spec={}){
    const {W,H,u,cut,ratio,box,rad,inside}=geometry(w,h,b,spec);
    const canvas=document.createElement('canvas'); canvas.width=W;canvas.height=H;
    const c=canvas.getContext('2d'), pine=spec.style==='night', wood=spec.style==='wood', print=spec.style==='print';
    if(spec.kind==='border'){
      // Lift the print without resizing, extending, recolouring or filling alpha.
      c.drawImage(art,0,0,w,h);
      c.globalCompositeOperation='destination-out';c.fill(inside());
      return canvas;
    }
    const g=Math.min(cut/108,u*1.46), m=Math.min(cut/104,u*1.82);
    // Keep all ornamentation wholly inside the available paper. The original
    // layout and texture are retained at 100 and for all saved percentage mats.
    const slim=ratio<1, key=u*ratio, detail=slim?cut/u:Infinity;
    let seed=7717;
    const ran=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    const grad=(x,y,x1,y1,...colors)=>{
      const t=c.createLinearGradient(x,y,x1,y1);
      colors.forEach((col,i)=>t.addColorStop(i/(colors.length-1),col));return t;
    };
    const gold=grad(0,0,W,H,...(pine?
      ['#dfac60','#ffe4a0','#dea859','#fff2bf','#d09c52','#ffe09c','#b9813c']:
      ['#ab6928','#e7b764','#ad7029','#e4b260','#945621','#dca14c','#995324']));
    const light=grad(0,0,W*.77,H,'#fffdeb','#fff6c9','#efb458','#fff0b0','#d58b36');
    function stroke(p,ink,n){
      c.strokeStyle=ink;c.lineWidth=n;c.stroke(p);
    }
    function dot(x,y,r,ink){
      c.fillStyle=ink;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
    }
    function star(x,y,r,ink){
      c.save();c.translate(x,y);c.beginPath();c.moveTo(0,-r);
      for(let j=0;j<4;j++){
        c.quadraticCurveTo(.12*r,-.12*r,r,0);
        c.rotate(PI/2);
      }
      c.closePath(); c.fillStyle=ink;c.fill();c.restore();
    }
    function corners(draw){
      for(const dx of [1,-1])for(const dy of [1,-1]){
        c.save();c.translate(dx<0?W:0,dy<0?H:0);c.scale(dx,dy);draw();c.restore();
      }
    }
    function ornamentLine(d,r,n,col){
      stroke(box(d,Math.max(r,0)),col,n);
    }
    const folio=box(0,rad); c.save();c.clip(folio);
    c.lineJoin='round';c.lineCap='round';
    c.fillStyle=pine?grad(0,0,W*.85,H,'#244f4b','#0d3838','#082b32','#164140','#092d32'):
      grad(0,0,W*.7,H,'#fffdf1','#fff4d6','#f6e5c2','#ffefd0','#e8cca0');
    c.fillRect(0,0,W,H);

    if(print&&slim){
      // Continue the original pixels into the bleed rather than inserting a
      // fixed white strip or scaling the illustration. The centre remains in
      // registration with all existing cutouts when the mat is stacked.
      const trim=ratio*ratio*b;
      const img=box(trim,Math.max(rad-trim,rad*(1-ratio)+Math.min(23,b*.55)*ratio));
      c.save();c.clip(img);
      bleed(c,art,w,h,b);
      c.restore();
      if(trim>2*u)stroke(img,gold,Math.min(trim*.24,3.7*key));
      if(trim>10*u){
        ornamentLine(trim*.32,Math.max(8,rad-trim*.24),2.4*key,gold);
        if(trim>21*u){
          const pos=trim*.63+Math.max(0,rad-trim)*.32;
          corners(()=>star(pos,pos,trim*.35,'#b27832'));
          for(const y of [trim*.32,H-trim*.32]){
            c.fillStyle='#fff3d7';c.fillRect(W/2-trim*1.15,y-trim*.08,trim*2.3,trim*.16);
            star(W/2,y,trim*.29,'#bd8434');
            for(const i of [-2,-1,1,2])dot(W/2+i*trim*.4,y,trim*.067,'#c79040');
          }
        }
      }
    }else if(print){
      // The printed margin is registered exactly to the original picture.
      const img=box(b,Math.min(23,b*.55));
      c.save();c.clip(img);c.drawImage(art,b,b,w,h);c.restore();
      stroke(img,gold,3.7*u);
      ornamentLine(b*.32,Math.max(8,rad-b*.24),2.4*u,gold);
      corners(()=>star(b*.63,b*.63,b*.38,'#b27832'));
      for(const y of [b*.32,H-b*.32]){
        c.fillStyle='#fff3d7';c.fillRect(W/2-b*1.15,y-b*.08,b*2.3,b*.16);
        star(W/2,y,b*.29,'#bd8434');
        for(const i of [-2,-1,1,2])dot(W/2+i*b*.4,y,b*.067,'#c79040');
      }
    }else if(wood){
      // Four separate rails have longitudinal grain and meet in mitred seams.
      c.fillStyle='#62321c';c.fillRect(0,0,W,H);
      for(let j=0;j<4;j++){
        c.save();c.translate(j===1||j===2?W:0,j>=2?H:0);c.rotate(PI/2*j);
        const L=j%2?H:W, D=(j%2?W:H)/2, depth=slim&&spec.shape==='round'?Math.min(D,cut+rad+14*u):Math.min(D,cut+.5*Math.min(W,H));
        c.beginPath();c.moveTo(0,0);c.lineTo(L,0);c.lineTo(L/2,D);c.closePath();c.clip();
        c.fillStyle=grad(0,0,0,Math.max(180*u,cut*1.7),
          '#874220','#b36333','#95461f','#ad5b2a','#773916','#a54d1e','#703212');
        c.fillRect(0,0,L,D);
        const wave=ran()*TAU,cx=L*(.21+ran()*.58),cy=cut*(.42+ran()*.27),stretch=133*u;
        function grain(y){
          const a=ran()*TAU, freq=1.5+ran()*3, n=Math.max(16,Math.ceil(L/(25*u)));
          for(let i=0;i<=n;i++){
            const q=i/n, x=L*q, k=(x-cx)/stretch, v=(y-cy)/(24*u);
            const displace=Math.exp(-k*k-v*v)*v*31*u;
            const waviness=(Math.sin(q*11+wave+y/(27*u))*2.2+Math.sin(q*19+y/(40*u))+Math.sin(q*freq*4+a)*1.25+(ran()-.5)*1.25)*u;
            const z=y+displace+waviness;
            if(i===0)c.moveTo(x,z);else c.lineTo(x,z);
          }
        }
        for(const [spacing,width,col] of [[24,9,'#55240c29'],[27,8,'#ffa94e1c'],[5,1.9,'#3210013b'],[3.8,1.1,'#ffcf832e'],[2.7,.7,'#3210013b']]){
          c.beginPath();
          for(let y=0;y<depth;y+=u*spacing*(.45+ran()*1.1))grain(y);
          c.lineWidth=width*u;c.strokeStyle=col;c.stroke();
        }
        if(detail>=32)for(let i=0;i<3;i++){
          c.beginPath();c.ellipse(cx,cy,(44-i*14)*u,(9-i*3)*u,0,0,TAU);
          c.strokeStyle='#4e1c0760';c.lineWidth=1.8*u;c.stroke();
        }
        c.fillStyle=grad(0,0,0,cut,j===0||j===3?'#ffe0a745':'#25100038','#ffca7411','#28060627');
        c.fillRect(0,0,L,D);c.restore();
      }
      corners(()=>{
        const p=new Path2D();p.moveTo(0,0);p.lineTo(W/2,H/2);
        c.save();c.translate(0,1.7*u);stroke(p,'#ffbd7088',2*u);c.restore();
        stroke(p,'#351608a8',2.7*u);
      });
      ornamentLine(6*key,rad-6*key,13*key,grad(0,0,W,H,'#ffe0a377','#9d5828','#371508aa'));
      if(detail>=16)ornamentLine(16*key,rad-12*key,5*key,'#4b1d0cba');
      if(detail>=22)ornamentLine(20*key,rad-16*key,2*key,'#ffca7f94');
      if(detail>=40)ornamentLine(28*key,rad-21*key,1.7*key,'#421500aa');
      if(detail>=48)corners(()=>{
        if(slim){const shift=Math.min(cut*.15,Math.max(0,rad-46*g)*.38);c.translate(shift,shift)}
        c.scale(g,g);
        const bracket=new Path2D('M 9 57 Q 9 9 57 9 L 145 9 L 155 19 L 145 30 L 98 30 Q 80 30 81 45 Q 60 42 45 60 L 45 81 Q 30 80 30 98 L 30 145 L 19 155 L 9 145 Z');
        c.save();c.translate(1,4);c.fillStyle='#351708ad';c.fill(bracket);c.restore();
        c.fillStyle=grad(0,0,93,83,'#bc762f','#ffdf89','#ae6927','#f8cb76','#977033','#d39542');
        c.fill(bracket);stroke(bracket,'#683914',2.2);
        const shine=new Path2D('M 13 141 L 13 54 Q 14 13 54 13 L 141 13');
        stroke(shine,'#fff3c0c0',2.2);
        for(const [x,y] of [[120,19],[19,120],[31,31]]){
          dot(x,y+1.5,6.2,'#4f2615');dot(x,y,5.7,'#f8da89');dot(x,y+.7,4.4,'#ac702c');
          const slit=new Path2D();slit.moveTo(x-2.6,y-2.6);slit.lineTo(x+2.6,y+2.6);stroke(slit,'#542608',1.5);
        }
      });
    }else{
      // Laid paper texture and the fine metallic outer rule.
      const tile=document.createElement('canvas');tile.width=189;tile.height=187;
      const t=tile.getContext('2d'), data=t.createImageData(tile.width,tile.height);
      for(let i=0;i<data.data.length;i+=4){
        const pale=ran()>.51;
        data.data[i]=pale?255:35;data.data[i+1]=pale?239:18;data.data[i+2]=pale?190:4;
        data.data[i+3]=Math.floor(ran()*(pine?10:13));
      }
      t.putImageData(data,0,0);
      c.fillStyle=c.createPattern(tile,'repeat');c.fillRect(0,0,W,H);
      ornamentLine(3*key,rad-3*key,6*key,grad(0,0,W,H,'#fffbe440','#ffffff1a','#220e0033'));
      if(detail>=11)ornamentLine(15*key,rad-12*key,3.6*key,gold);
      if(detail>=40)ornamentLine(23*key,rad-18*key,1.6*key,gold);
      if(pine){
        c.save();c.clip(box(30*key,rad));
        const boundary=inside(slim?Math.max(7*u,28*key):28*u);
        for(let i=0;i<410;i++){
          const x=ran()*W,y=ran()*H;
          if(c.isPointInPath(boundary,x,y))continue;
          c.globalAlpha=.36+ran()*.62;
          if(i%9===0)star(x,y,(5+ran()*6)*u,'#ffeab4');
          else dot(x,y,(.7+ran()*1.9)*u,'#ffdb8e');
        }
        c.restore();
      }
      if(detail>=51)corners(()=>{
        if(slim){const shift=Math.min(cut*.12,Math.max(0,rad-46*m)*.33);c.translate(shift,shift)}
        c.scale(m,m);
        const ink=pine?'#eac17b':'#b98436';
        if(pine){
          const orbit=new Path2D('M 36 97 C 30 49 49 30 97 36 M 35 115 Q 43 56 115 35');
          stroke(orbit,'#edc67e',1.8);
          star(59,59,25,'#ffe49d');star(106,35,9,ink);star(35,106,9,ink);
          dot(80,40,2.9,'#ffecbd');dot(40,80,2.9,'#ffecbd');
          for(const [x,y,r] of [[142,36,3],[162,49,3.6],[197,39,2.5],[36,142,3],[49,162,3.6],[39,197,2.5]])dot(x,y,r,ink);
          stroke(new Path2D('M 142 36 L 162 49 L 197 39 M 36 142 L 49 162 L 39 197'),'#e9bf786e',1.6);
        }else{
          for(let i=0;i<2;i++){
            c.save();if(i)c.transform(0,1,1,0,0,0);
            const vine=new Path2D('M 44 44 C 60 74 113 37 160 43 Q 180 44 189 39 M 62 55 Q 101 64 126 59');
            stroke(vine,ink,2.1);
            for(const [x,y,angle,len] of [[58,51,-.93,19],[76,52,-.91,26],[98,48,-.53,27],[119,45,-.42,23],[78,57,.57,25],[104,61,.48,20],[124,59,-.06,25],[144,44,.36,24]]){
              c.save();c.translate(x,y);c.rotate(angle);
              c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(len*.5,-9,len,0);c.quadraticCurveTo(len*.52,7,0,0);
              c.fillStyle=ink;c.fill();c.restore();
            }
            dot(178,48,2.6,ink);dot(197,36,3.5,ink);c.restore();
          }
          star(43,43,14,ink);star(65,65,8,ink);
        }
      });
      if(detail>=32)for(let side=0;side<4;side++){
        c.save();c.translate([W/2,W,W/2,0][side],[0,H/2,H,H/2][side]);c.rotate(side*PI/2);
        c.translate(0,cut*.48);c.scale(m,m);
        const tone=pine?'#ffdf96':'#b47c2d', top=side===0;
        for(const dx of [-1,1]){
          c.save();c.scale(dx,1);
          stroke(new Path2D('M 50 0 Q 92 -2 123 0 Q 91 2 50 0'),tone,1.45);
          dot(36,0,3.4,tone);dot(134,0,2.3,tone);
          if(pine)star(61,0,9,tone);
          c.restore();
        }
        if(pine&&top){
          const moon=new Path2D('M 12 -20 C -26 -31 -36 22 0 23 C 13 23 20 13 22 7 C 1 20 -18 -10 12 -20 Z');
          c.fillStyle=tone;c.fill(moon);star(11,-6,9,'#fff4c0');
        }else{
          const diamond=new Path2D('M 0 -21 Q 4 -5 23 0 Q 4 5 0 21 Q -4 5 -23 0 Q -4 -5 0 -21 Z');
          stroke(diamond,tone,1.8);star(0,0,10,tone);
        }
        c.restore();
      }
    }

    // Each successive rule is centred on the same aperture. The last cut gives
    // the print, bevels, inner edge and hit path a single, identical contour.
    const lip=inside(), relief=grad(0,0,W,H,...(pine?
      ['#061516','#0a2325','#568577','#2b685f']:wood?
      ['#32150a','#713110','#dfa166','#ac632c']:['#b08345','#dfc294','#fffef4','#f6dfb4']));
    if(print){
      const rule=slim?Math.max(.15*u,key):u;
      stroke(lip,'#391c095c',10*rule);stroke(lip,light,5*rule);stroke(lip,'#60300f',1.7*rule);
    }else{
      const z=Math.min(g,u*1.22);
      if(detail>=19)stroke(inside(25*z),wood?'#fed18fa6':gold,2*z);
      stroke(lip,wood?'#361405b8':pine?'#041716aa':'#94622257',37*z);
      stroke(lip,relief,32*z);
      stroke(inside(13*z),wood?'#ffb65d9d':gold,2.1*z);
      stroke(lip,pine||wood?'#29130198':'#bc8440',17*z);
      stroke(lip,pine||wood?light:gold,12*z);
      stroke(lip,wood?'#5d2d10':pine?'#173b38':'#fff7dd',4*z);
    }
    c.globalCompositeOperation='destination-out';c.fillStyle='#000';c.fill(lip);
    c.restore();return canvas;
  }
  return {make,path,inset,bleed,pad,offsetInk};
})();
