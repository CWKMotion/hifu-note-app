// Horizontal rings define the face, the underside of the chin and the anterior neck.
// Each point is stored as an unwrapped surface coordinate, independent of camera yaw.
const rings = [
  [18,2,0],[24,26,0],[38,45,0],[58,56,0],[85,60,0],[105,61,0],
  [127,59,0],[150,55,1],[172,48,3],[190,39,5],[202,30,7],
  [210,24,8],[215,23,4],[221,26,-4],[234,29,-8],[251,31,-8],[266,32,-7]
];
const rad=Math.PI/180, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let yaw=0, pitch=0;
let pickFaces=[];
function ringAt(y){
  const i=rings.findIndex(r=>r[0]>=y);
  if(i<=0)return i===0?rings[0]:rings.at(-1);
  const a=rings[i-1],b=rings[i],f=(y-a[0])/(b[0]-a[0]);
  return [y,a[1]+f*(b[1]-a[1]),a[2]+f*(b[2]-a[2])];
}
function bump(t,y){
  const g=(cx,cy,w,h)=>Math.exp(-(((t-cx)/w)**2+((y-cy)/h)**2));
  return 17*g(0,136,15,12)+10*g(0,119,10,23)+5*g(0,168,22,8)+16*g(0,198,40,14)-4*g(0,181,28,5)
    -7*g(0,219,55,7)+4*g(0,173,19,4)+4*g(12,141,8,5)+4*g(-12,141,8,5)
    +5*g(34,95,23,7)+5*g(-34,95,23,7)+6*g(82,125,9,18)+6*g(-82,125,9,18)
    +4*g(0,259,15,7)+4*g(33,132,16,15)+4*g(-33,132,16,15)
    -5*g(32,108,15,8)-5*g(-32,108,15,8);
}
function project(t,y){
  const [,w,offset]=ringAt(y),a=t*rad,v=yaw*rad;
  const x=w*Math.sin(a),z=w*Math.cos(a)+offset+bump(t,y);
  const depth=x*Math.sin(v)+z*Math.cos(v),h=pitch*rad,dy=y-142;
  const xyz=[150+x*Math.cos(v)-z*Math.sin(v),142+dy*Math.cos(h)-depth*Math.sin(h),dy*Math.sin(h)+depth*Math.cos(h)];
  const blend=clamp(1-Math.hypot(yaw,pitch)/20,0,1);
  if(blend){
    const [u,vv]=portraitPixels(t,y);
    xyz[0]+=(65+(u-32)*photoScale-(150+x))*blend;
    xyz[1]+=((vv-16)*photoScale-y)*blend;
  }
  return xyz;
}
function surfacePoint(p){
  const [x,y,t]=p;
  return [t??Math.asin(clamp((x-150)/ringAt(y)[1],-1,1))/rad,y];
}
function svgNode(tag,attrs,parent){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
  parent.append(el);return el;
}
// Register the frontal portrait to the existing surface landmarks. Texture coordinates
// stay in model space so treatment outlines and features turn together.
const portrait=new Image();
// Source landmarks measured on the photograph normalized to a 180 × 270 frame.
const portraitBands=[[18,22,92,18],[24,32,95,34],[38,45,97,46],[58,64,99,47],[85,98,101,44],[95,111,101,44],[109,123,101,43],[128,143,102,43],[143,158,103,42],[168,177,103,40],[181,188,103,36],[198,200,102,29],[210,206,101,19],[216,210,98,18],[234,219,94,23],[266,241,93,27]];
const photoScale=278/228;
function portraitPixels(t,y){
 let i=portraitBands.findIndex(r=>r[0]>=y);if(i<1)i=i<0?portraitBands.length-1:1;
 const a=portraitBands[i-1],b=portraitBands[i],f=clamp((y-a[0])/(b[0]-a[0]),0,1);
 const center=a[2]+f*(b[2]-a[2]),width=a[3]+f*(b[3]-a[3]),v=a[1]+f*(b[1]-a[1]);
 return [center+width*Math.sin(t*rad),v];
}
function portraitUV(t,y){
 const [u,v]=portraitPixels(t,y);
 return [u*portrait.width/180,v*portrait.height/270];
}
function texturedTriangle(ctx,screen,uv){
 const [[a,b],[c,d],[e,f]]=uv,[[x,y],[x1,y1],[x2,y2]]=screen;
 const det=(c-a)*(f-b)-(e-a)*(d-b);if(Math.abs(det)<.001)return;
 const A=((x1-x)*(f-b)-(x2-x)*(d-b))/det,B=((y1-y)*(f-b)-(y2-y)*(d-b))/det;
 const C=((x2-x)*(c-a)-(x1-x)*(e-a))/det,D=((y2-y)*(c-a)-(y1-y)*(e-a))/det;
 const cx=(x+x1+x2)/3,cy=(y+y1+y2)/3;
 ctx.save();ctx.beginPath();screen.forEach(([sx,sy],i)=>{
   const d=Math.hypot(sx-cx,sy-cy)||1,px=sx+.55*(sx-cx)/d,py=sy+.55*(sy-cy)/d;
   if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
 });ctx.closePath();ctx.clip();
 ctx.transform(A,B,C,D,x-A*a-C*b,y-B*a-D*b);ctx.drawImage(portrait,0,0);ctx.restore();
}
portrait.onload=()=>paintHead();portrait.src='female-photo.jpg';
function paintHead(){
  const c=document.getElementById('headCanvas'),ctx=c.getContext('2d');
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,300,278);
  const faces=[];
  for(let y=18;y<266;y+=4){
    for(let t=-180;t<180;t+=6){
      if(Math.cos((t+3-yaw)*rad)<-.22)continue;
      const p=project(t,y),q=project(t+6,y),r=project(t,y+4),s=project(t+6,y+4);
      const u=q.map((v,i)=>v-p[i]),v=r.map((n,i)=>n-p[i]);
      const nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
      const light=clamp((-.42*nx-.32*ny+.8*nz)/(Math.hypot(nx,ny,nz)||1),-.8,1);
      const cheek=Math.exp(-(((Math.abs(t)-37)/22)**2+((y-135)/17)**2));
      const underChin=Math.exp(-(((y-217)/8)**2+(t/63)**2));
      const hairline=48+7*Math.sin(Math.abs(t)*rad)**2+65*clamp((Math.abs(t)-48)/43,0,1);
      const hair=y+2<hairline;
      const color=hair?'hsl(25 19% '+(18+8*light+1.5*Math.sin(t*1.3))+ '%)':
        'hsl('+(24-7*cheek)+' '+(38+5*cheek)+'% '+(62+19*light-7*underChin)+'%)';
      faces.push({t,y,points:[p,q,s,r],z:(p[2]+s[2])/2,color});
    }
  }
  faces.sort((a,b)=>a.z-b.z);
  pickFaces=faces;
  const front=yaw===0&&pitch===0;
  document.getElementById('photoFront').style.display=front?'':'none';
  c.style.visibility=front?'hidden':'visible';
  if(front)return;
  for(const f of faces){ctx.beginPath();f.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=ctx.strokeStyle=f.color;ctx.lineWidth=.65;ctx.fill();ctx.stroke()}
  if(portrait.complete&&portrait.naturalWidth){
    for(const {t,y,points:[a,b,c,d]} of faces){
      if(Math.abs(t+3)>90)continue;
      const uv=[portraitUV(t,y),portraitUV(t+6,y),portraitUV(t+6,y+4),portraitUV(t,y+4)];
      texturedTriangle(ctx,[a,b,c],[uv[0],uv[1],uv[2]]);
      texturedTriangle(ctx,[a,c,d],[uv[0],uv[2],uv[3]]);
    }
    return;
  }
  function stroke(coords,color,width){ctx.beginPath();let start=true;for(const [t,y] of coords){if(Math.abs(t-yaw)>85){start=true;continue}const [x,sy]=project(t,y);if(start)ctx.moveTo(x,sy);else ctx.lineTo(x,sy);start=false}ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.stroke()}
  function fill(coords,color){
    if(coords.some(([t])=>Math.abs(t-yaw)>88))return;
    ctx.beginPath();coords.forEach(([t,h],i)=>{const [x,y]=project(t,h);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
    ctx.closePath();ctx.fillStyle=color;ctx.fill();
  }
  function oval(t,y,w,h,color){
    fill(Array.from({length:24},(_,i)=>[t+w*Math.cos(i*Math.PI/12),y+h*Math.sin(i*Math.PI/12)]),color);
  }
  for(const sign of [-1,1]){
    const feature=pts=>pts.map(([t,y])=>[sign*t,y]);
    const eye=feature([[15,110],[22,107.5],[32,106],[42,107],[48,109],[41,111],[32,112],[23,111.8]]);
    fill(eye,'#e3d7c9');oval(sign*31,109.1,4.3,2.8,'#5d483b');
    oval(sign*31,109.2,2,1.9,'#312c28');oval(sign*30,108.3,.85,.7,'#eee7d7');
    stroke(eye.slice(0,5),'#715449',1.05);
    stroke(feature([[17,105],[25,102.5],[34,102],[44,104]]),'#b18f79',.8);
    fill(feature([[13,97],[23,94],[34,92.8],[45,94],[51,97],[42,95.8],[33,95.4],[21,97.4],[14,99]]),'#715849');
    oval(sign*9,143,4.1,1.45,'#836452');
    stroke(feature([[13,139],[15,141],[13,144],[10,145]]),'#ac8670',.9);
    stroke(feature([[80,115],[85,112],[89,117],[89,130],[85,138],[81,140]]),'#ae896f',1.25);
    stroke(feature([[82,121],[85,119],[86,125],[82,132]]),'#ae8975',1);
  }
  fill([[-21,168],[-13,166],[-6,163.8],[0,165],[6,163.8],[13,166],[21,168],[8,168],[0,169],[-8,168]],'#b17e70');
  fill([[-21,168],[-8,168],[0,169],[8,168],[21,168],[12,171.8],[5,173.4],[-4,173.4],[-12,172]],'#c08e7e');
  stroke([[-18,168],[-8,167.8],[0,168.7],[8,167.8],[18,168]],'#976e61',.65);
  stroke([[-10,181],[-4,182],[4,182],[10,181]],'rgba(147,99,78,.38)',.8);
}
function hitSurface(x,y){
  // Interpolate model coordinates on the frontmost projected mesh triangle.
  let best=null;
  for(const {points,t,y:base} of pickFaces){
    const [a,b,c,d]=points;
    if(x<Math.min(a[0],b[0],c[0],d[0])||x>Math.max(a[0],b[0],c[0],d[0])||
       y<Math.min(a[1],b[1],c[1],d[1])||y>Math.max(a[1],b[1],c[1],d[1]))continue;
    for(const [q,r,upper] of [[b,c,true],[c,d,false]]){
      const ux=q[0]-a[0],uy=q[1]-a[1],vx=r[0]-a[0],vy=r[1]-a[1],det=ux*vy-uy*vx;
      if(Math.abs(det)<1e-8)continue;
      const u=((x-a[0])*vy-(y-a[1])*vx)/det,v=(ux*(y-a[1])-uy*(x-a[0]))/det;
      if(u<0||v<0||u+v>1)continue;
      const z=a[2]+u*(q[2]-a[2])+v*(r[2]-a[2]);
      if(!best||best.z<z)best={z,t:t+6*(upper?u+v:u),y:base+4*(upper?v:u+v)};
    }
  }
  return best?[150+best.t,best.y,best.t]:null;
}
function drawRegions(){
  const layer=document.getElementById('shapes');layer.replaceChildren();
  document.getElementById('map').setAttribute('viewBox','0 0 300 278');
  const tags=[];
  const thickness=(side,id)=>measured(side,id).map(r=>r.name+' '+r.value+' mm');
  for(const a of state.areas){
    let poly=a.points.map(surfacePoint);
    for(const [limit,direction] of [[yaw-89,1],[yaw+89,-1]]){
      const clipped=[];let prev=poly.at(-1);
      for(const p of poly){const inside=(p[0]-limit)*direction>=0,was=(prev[0]-limit)*direction>=0;
        if(inside!==was){const f=(limit-prev[0])/(p[0]-prev[0]);clipped.push([limit,prev[1]+f*(p[1]-prev[1])])}
        if(inside)clipped.push(p);prev=p;
      }poly=clipped;
    }
    if(poly.length<3)continue;
    const xy=poly.map(([t,y])=>project(t,y).slice(0,2)),selected=a.id===state.selected[state.side];
    const shape=svgNode('polygon',{points:xy.join(' '),fill:selected?'#25867560':'#538f8a38',stroke:selected?'#075b4d':'#57847a','stroke-width':selected?2:1},layer);
    shape.onclick=()=>{if(!drawing)choose(a.side,a.id)};
    const rows=state.logs.filter(r=>r.area===a.id),depths=new Map();
    for(const r of rows){const d=Number(r.depth);depths.set(d,(depths.get(d)||0)+r.shots)}
    const layers=thickness(a.side,a.id);
    if(!rows.length&&!layers.length)continue;
    const anchor=xy.reduce(([x,y],p)=>[x+p[0]/xy.length,y+p[1]/xy.length],[0,0]);
    tags.push({a,anchor,lines:[rows.length?a.name+' · '+sum(rows)+' 發':a.name,...layers,...Array.from(depths,([d,n])=>d+' mm · '+n+' 發')]});
  }
  for(const side of ['左','右']){
    const unassigned=thickness(side,'');
    if(unassigned.length)tags.push({a:{side,id:''},anchor:null,lines:['未分區',...unassigned]});
    let top=31;const right=side==='左',x=right?225:5;
    for(const tag of tags.filter(tag=>tag.a.side===side).sort((a,b)=>(a.anchor?.[1]??250)-(b.anchor?.[1]??250))){
      const y=Math.max(top,Math.min(tag.anchor?.[1]??250,244-tag.lines.length*10));
      const h=tag.lines.length*10+6;top=y+h+4;
      if(tag.anchor)svgNode('line',{x1:tag.anchor[0],y1:tag.anchor[1],x2:right?x:x+69,y2:y+6,stroke:'#668b80','stroke-width':.8,'pointer-events':'none'},layer);
      const group=svgNode('g',{},layer);
      svgNode('rect',{x,y,width:72,height:h,rx:4,fill:'#fff',stroke:'#b4c9be'},group);
      tag.lines.forEach((line,i)=>{let label=svgNode('text',{x:x+3,y:y+10+i*10,'font-size':8.4,fill:'#234c42'},group);label.textContent=line;if(label.getComputedTextLength()>66){label.setAttribute('textLength',66);label.setAttribute('lengthAdjust','spacingAndGlyphs')}});
      group.onclick=()=>{if(!drawing)choose(side,tag.a.id)};
    }
    if(top>Number(document.getElementById('map').viewBox.baseVal.height))document.getElementById('map').setAttribute('viewBox','0 0 300 '+Math.ceil(top));
  }
}
