'use strict';
// Every copy carries the same print. A piece can move on the table, never on
// the source. An edge in the graph means two cuts need separate copies.
const CutSolver=(()=>{
 // Pack only the rows needed by overlapping bounding boxes. Word boundaries
 // are in global source coordinates, so holes and negative origins work too.
 function scan(m,y){
  const j=y-m.y;
  if(m.rows[j]!==undefined)return m.rows[j];
  const start=j*m.w,offset=m.x-32*m.word;
  let first=m.w,last=-1,bits;
  for(let i=0;i<m.w;i++){
   if(m.alpha[start+i]<96)continue;
   if(!bits){first=i;bits=new Uint32Array(Math.ceil((offset+m.w)/32))}
   const u=offset+i;
   bits[u>>>5]|=1<<(u&31);last=i
  }
  return m.rows[j]=bits?{bits,first:first+m.x,last:last+m.x,word:m.word}:null
 }
 // True if two solid pixels are at most r columns apart. Within one word,
 // dilate the bits logarithmically. Across words only the nearest ends matter.
 function close(a,b,r){
  if(a.first>b.last+r||b.first>a.last+r)return false;
  if(Math.abs(a.first-b.first)<=r||Math.abs(a.last-b.last)<=r)return true;
  const lo=Math.floor(Math.max(Math.min(a.first,b.first),Math.max(a.first,b.first)-r)/32);
  const hi=Math.floor(Math.min(Math.max(a.last,b.last),Math.min(a.last,b.last)+r)/32);
  let ax=-Infinity,bx=-Infinity;
  for(let k=lo;k<=hi;k++){
   const left=a.bits[k-a.word]|0,right=b.bits[k-b.word]|0;
   if(left&right)return true;
   if(!r)continue;
   if(left&&right){
    if(r>=31)return true;
    let span=left;
    for(let step=1,n=r;n>0;step*=2){
     const d=Math.min(n,step);
     span|=(span<<d)|(span>>>d);n-=d
    }
    if(span&right)return true
   }
   if(left&&k*32+31-Math.clz32(left&-left)-bx<=r)return true;
   if(right&&k*32+31-Math.clz32(right&-right)-ax<=r)return true;
   if(left)ax=k*32+31-Math.clz32(left);
   if(right)bx=k*32+31-Math.clz32(right)
  }
  return false
 }
 function graph(items,gap){
  const masks=items.map(({x,y,w,h,alpha})=>({x,y,w,h,alpha,word:Math.floor(x/32),rows:[]}));
  const edges=items.map(()=>[]),reach=Math.ceil(gap),widths=[];
  // Unit pixel squares at alpha >= 96. At zero clearance only a shared
  // source pixel conflicts. Otherwise compare Euclidean edge-to-edge
  // distance strictly below the gap, allowing exactly the stated clearance.
  function radius(rows){
   if(!rows)return reach;
   if(widths[rows]!==undefined)return widths[rows];
   const v=rows-1;
   let r=Math.ceil(Math.sqrt(Math.max(0,gap*gap-v*v)));
   if(r>1&&Math.hypot(r-1,v)>=gap)r--;
   return widths[rows]=Math.max(1,r)
  }
  function clash(a,b){
   if(a.x>=b.x+b.w+reach||b.x>=a.x+a.w+reach)return false;
   const y0=Math.max(a.y,b.y-reach),end=Math.min(a.y+a.h,b.y+b.h+reach);
   for(let y=y0;y<end;y++){
    const row=scan(a,y);if(!row)continue;
    if(row.first>=b.x+b.w+reach||row.last+reach<b.x)continue;
    const last=Math.min(b.y+b.h,y+reach+1);
    for(let v=Math.max(b.y,y-reach);v<last;v++){
     const other=scan(b,v);
     if(other&&close(row,other,radius(Math.abs(y-v))))return true
    }
   }
   return false
  }
  for(let i=0;i<masks.length;i++)for(let j=i+1;j<masks.length;j++){
   if(clash(masks[i],masks[j])){edges[i].push(j);edges[j].push(i)}
  }
  return edges
 }
 // Seed DSATUR with a clique to break colour symmetry. Search smaller
 // colour counts only within a deterministic node budget. On exhaustion the
 // best complete colouring is still legal and the lower bound is certified.
 function paint(nodes,edges,budget){
  nodes.sort((a,b)=>edges[b].length-edges[a].length||a-b);
  let clique=[];
  for(const start of nodes){
   const found=[start];
   for(const v of nodes)if(found.every(u=>edges[u].includes(v)))found.push(v);
   if(found.length>clique.length)clique=found;
   if(clique.length===nodes.length)break
  }
  const n=edges.length,color=new Int32Array(n).fill(-1);
  const sat=new Uint16Array(n),used=[];
  for(const u of nodes)used[u]=new Uint16Array(nodes.length);
  function next(){
   let best=-1;
   for(const v of nodes)if(color[v]<0&&(best<0||sat[v]>sat[best]))best=v;
   return best
  }
  function mark(v,c,add){
   color[v]=add?c:-1;
   for(const u of edges[v]){
    if(add){if(!used[u][c]++)sat[u]++}
    else if(!--used[u][c])sat[u]--
   }
  }
  let lower=clique.length,upper=lower;
  clique.forEach((v,c)=>mark(v,c,true));
  const extra=[];
  for(let v=next();v>=0;v=next()){
   let c=0;while(used[v][c])c++;
   mark(v,c,true);extra.push(v);upper=Math.max(upper,c+1)
  }
  const greedy=color.slice();
  for(const v of extra)mark(v,color[v],false);
  function search(count,limit){
   if(!budget.left)return false;
   budget.left--;
   const v=next();
   if(v<0)return true;
   if(sat[v]>=limit)return false;
   for(let c=0;c<Math.min(limit,count+1)&&budget.left;c++){
    if(used[v][c])continue;
    mark(v,c,true);
    if(search(Math.max(count,c+1),limit))return true;
    mark(v,c,false)
   }
   return false
  }
  while(lower<upper&&budget.left){
   if(search(clique.length,lower))return {color,lower};
   if(budget.left)lower++
  }
  return {color:greedy,lower}
 }
 function solve(items,gapPx=0){
  if(!Number.isFinite(gapPx)||gapPx<0)throw RangeError('Invalid cutting clearance');
  const conflicts=graph(items,gapPx),budget={left:45000};
  const colors=new Int32Array(items.length).fill(-1),sizes=[];
  let lower=0;
  // Disconnected components can reuse the same set of prints.
  for(let i=0;i<items.length;i++){
   if(colors[i]!==-1)continue;
   const nodes=[i];colors[i]=-2;
   for(const v of nodes)for(const u of conflicts[v]){
    if(colors[u]===-1){nodes.push(u);colors[u]=-2}
   }
   const result=paint(nodes,conflicts,budget);
   lower=Math.max(lower,result.lower);
   for(const v of nodes){
    const c=colors[v]=result.color[v];
    sizes[c]=(sizes[c]||0)+1
   }
  }
  // Spread independent decorations over available sheets for legible maps.
  // Each transfer strictly decreases the sum of the squared group sizes.
  let changed;
  do{
   changed=false;
   for(let v=colors.length-1;v>=0;v--){
    const from=colors[v];let to=from;
    for(let c=0;c<sizes.length;c++){
     if(sizes[c]<sizes[to]&&sizes[c]+1<sizes[from]&&!conflicts[v].some(u=>colors[u]===c))to=c
    }
    if(to!==from){sizes[from]--;sizes[to]++;colors[v]=to;changed=true}
   }
  }while(changed);
  const groups=sizes.map(()=>[]);
  colors.forEach((c,v)=>groups[c].push(v));
  groups.sort((a,b)=>a[0]-b[0]);
  return {groups,exact:groups.length===lower,lower,conflicts}
 }
 return Object.freeze({solve})
})();
