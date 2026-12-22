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
// Each row registers one model latitude to the approved front, turned and lifted views.
// Columns: latitude, front y/radius, side midline x/y, lifted midline x/y (panel pixels).
const landmarks=[
 [18,18,1,310,18,323,30],[24,43,90,290,42,312,48],[38,94,143,268,88,284,86],
 [58,154,177,237,151,257,124],[85,207,190,211,204,230,171],
 [95,234,193,205,235,217,188],[109,293,194,196,295,214,220],
 [128,355,191,174,354,199,270],[143,416,177,161,416,196,317],
 [168,487,163,159,489,202,395],[181,531,145,171,530,215,439],
 [198,581,123,164,574,219,492],[210,605,123,177,598,230,519],
 [216,622,129,201,620,251,555],[234,675,132,215,670,265,621],
 [266,767,158,231,763,272,745]
];
const poses=[{yaw:0,pitch:0},{yaw:40,pitch:0},{yaw:30,pitch:22}];
const scale=278/819;
function rowAt(y){
 let i=landmarks.findIndex(row=>row[0]>=y);
 if(i<1)i=i<0?landmarks.length-1:1;
 const a=landmarks[i-1],b=landmarks[i],f=clamp((y-a[0])/(b[0]-a[0]),0,1);
 return a.map((v,k)=>v+f*(b[k]-v));
}
function rawProjection(t,y,horizontal,vertical){
 const [,w,offset]=ringAt(y),a=t*rad,v=horizontal*rad,h=vertical*rad;
 const x=w*Math.sin(a),z=w*Math.cos(a)+offset+bump(t,y);
 const d=x*Math.sin(v)+z*Math.cos(v);
 return [150+x*Math.cos(v)-z*Math.sin(v),142+(y-142)*Math.cos(h)-d*Math.sin(h),(y-142)*Math.sin(h)+d*Math.cos(h)];
}
function sourcePixel(t,y,k){
 const row=rowAt(y),a=t*rad,pose=poses[k],v=pose.yaw*rad,h=pose.pitch*rad;
 if(k===0)return [330+row[2]*Math.sin(a),row[1]];
 const lateral=row[2]*Math.sin(a);
 const dz=ringAt(y)[1]*(Math.cos(a)-1)+bump(t,y)-bump(0,y);
 return [row[1+k*2]+lateral*Math.cos(v)-dz*3*Math.sin(v),
         row[2+k*2]-(lateral*Math.sin(v)+dz*3*Math.cos(v))*Math.sin(h)];
}
function referenceView(){
 const v=Math.abs(yaw);
 let best=0,distance=Infinity;
 for(let k=0;k<poses.length;k++){
   const d=Math.hypot(v-poses[k].yaw,pitch-poses[k].pitch);
   if(d<distance){best=k;distance=d}
 }
 return {index:best,distance};
}
function project(t,y){
 const xyz=rawProjection(t,y,yaw,pitch),sign=yaw<0?-1:1;
 let dx=0,dy=0,ws=0;
 for(let k=0;k<poses.length;k++){
   const pose=poses[k],dist=Math.hypot(Math.abs(yaw)-pose.yaw,pitch-pose.pitch);
   const w=1/Math.max(.001,dist*dist),p=sourcePixel(t*sign,y,k);
   const ref=rawProjection(t,y,pose.yaw*sign,pose.pitch);
   dx+=w*(150+sign*(p[0]-320)*scale-ref[0]);dy+=w*(p[1]*scale-ref[1]);ws+=w;
 }
 return [xyz[0]+dx/ws,xyz[1]+dy/ws,xyz[2]];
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
const portrait=new Image();
let texture=null;
portrait.onload=()=>{
 const c=document.createElement('canvas');c.width=portrait.width;c.height=portrait.height;
 const ctx=c.getContext('2d');ctx.drawImage(portrait,0,0);
 texture=ctx.getImageData(0,0,c.width,c.height).data;paintHead();drawRegions();
};
portrait.src='female-clay.jpg?build=clay-12';
function paintTriangle(frame,depth,screen,uv){
 const [a,b,c]=screen,[p,q,r]=uv;
 const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],det=ux*vy-uy*vx;
 if(det<.002)return;
 const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])*2)),x1=Math.min(599,Math.ceil(Math.max(a[0],b[0],c[0])*2));
 const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])*2)),y1=Math.min(555,Math.ceil(Math.max(a[1],b[1],c[1])*2));
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const xx=(x+.5)/2-a[0],yy=(y+.5)/2-a[1];
   const u=(xx*vy-yy*vx)/det,v=(ux*yy-uy*xx)/det;
   if(u<0||v<0||u+v>1)continue;
   const n=y*600+x,z=a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]);
   if(z<depth[n])continue;depth[n]=z;
   const tx=clamp(Math.round(p[0]+u*(q[0]-p[0])+v*(r[0]-p[0])),0,1919);
   const ty=clamp(Math.round(p[1]+u*(q[1]-p[1])+v*(r[1]-p[1])),0,818);
   const src=(ty*1920+tx)*4,i=n*4;
   frame[i]=texture[src];frame[i+1]=texture[src+1];frame[i+2]=texture[src+2];frame[i+3]=255;
 }
}
// Extend the surface motion over the whole reference panel to retain the natural
// scalp, jaw silhouette and neck edges between the three registered poses.
function paintPanel(frame,depth,k,mirror){
 const controls=[];
 for(let y=18;y<=266;y+=16)for(let a=-72;a<=72;a+=18){
   const t=(poses[k].yaw+a)*mirror,uv=sourcePixel(t*mirror,y,k),p=project(t,y);
   const x=150+mirror*(uv[0]-320)*scale,sy=uv[1]*scale;
   controls.push([x,sy,p[0]-x,p[1]-sy]);
 }
 function sample(u,v){
   const x=150+mirror*(u-320)*scale,y=v*scale;
   let sx=0,sy=0,sw=0;
   for(const [cx,cy,dx,dy] of controls){
     const d=(x-cx)**2+(y-cy)**2+10,w=1/(d*d);
     sx+=w*dx;sy+=w*dy;sw+=w;
   }
   return {p:[x+sx/sw,y+sy/sw,0],uv:[u+k*640,v]};
 }
 let prev=[];
 for(let j=0;j<=48;j++){
   const row=[];
   for(let i=0;i<=36;i++)row.push(sample((mirror>0?i:36-i)*639/36,j*818/48));
   if(j)for(let i=0;i<36;i++){
     const a=prev[i],b=prev[i+1],c=row[i+1],d=row[i];
     paintTriangle(frame.data,depth,[a.p,b.p,c.p],[a.uv,b.uv,c.uv]);
     paintTriangle(frame.data,depth,[a.p,c.p,d.p],[a.uv,c.uv,d.uv]);
   }
   prev=row;
 }
}
function paintHead(){
 const c=document.getElementById('headCanvas'),ctx=c.getContext('2d');
 const view=referenceView(),k=view.index,mirror=yaw<0?-1:1;
 const exact=view.distance<.001,frame=!exact&&texture?ctx.createImageData(600,556):null;
 const depth=frame?new Float32Array(600*556).fill(-Infinity):null;
 pickFaces=[];
 const vertices=new Map();
 function vertex(t,y){const key=t+','+y;if(!vertices.has(key)){
   vertices.set(key,project(t,y));
 }return vertices.get(key)}
 for(let y=18;y<266;y+=4)for(let t=-180;t<180;t+=6){
   if(Math.cos((t+3-yaw)*rad)<-.22)continue;
   const a=vertex(t,y),b=vertex(t+6,y),c=vertex(t+6,y+4),d=vertex(t,y+4);
   pickFaces.push({t,y,points:[a,b,c,d]});
 }
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,600,556);
 if(frame){paintPanel(frame,depth,k,mirror);ctx.putImageData(frame,0,0)}
 else if(texture&&exact){
   ctx.setTransform(mirror*2,0,0,2,300,0);
   ctx.drawImage(portrait,k*640,0,640,819,-320*scale,0,640*scale,278);
 }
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
