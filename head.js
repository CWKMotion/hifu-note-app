// Fixed anatomical geometry; the same camera matrix drives shading, tracing and labels.
const rad=Math.PI/180, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let yaw=0,pitch=0;
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
const mesh=Float32Array.from(new Int16Array(decode(surfacePositions)),v=>v/100);
const indices=new Uint16Array(decode(surfaceIndices)),normals=new Float32Array(mesh.length);
const screen=new Float32Array(mesh.length),lights=new Float32Array(mesh.length/3);
const pixelWidth=600,pixelHeight=556;
const depthMap=new Float32Array(pixelWidth*pixelHeight);
const faceMap=new Int32Array(depthMap.length);
const canvas=document.getElementById('headCanvas'),ctx=canvas.getContext('2d');
const frame=ctx.createImageData(pixelWidth,pixelHeight);
const slices=new Map(),resolved=new Map();
// Match the legacy annotation latitudes to stable anatomical levels, from scalp to neck.
const bands=[[18,6.7763,18],[24,6.70,43],[38,6.53,94],[58,6.30,154],[85,6.04,207],[95,5.97,234],[109,5.80,293],[128,5.60,355],[143,5.42,416],[168,5.17,487],[181,5.02,531],[198,4.91,581],[210,4.80,605],[216,4.72,622],[234,4.44,675],[266,4.04,767]].map(([t,h,v])=>[t,(6.7763-h)*88+13,v]);
function interp(value,from,to){
 let k=1;while(k<bands.length-1&&value>bands[k][from])k++;
 const a=bands[k-1],b=bands[k],f=clamp((value-a[from])/(b[from]-a[from]),0,1);
 return a[to]+f*(b[to]-a[to]);
}
function vertex(i){return [mesh[3*i],mesh[3*i+1],mesh[3*i+2]]}
for(let f=0;f<indices.length;f+=3){
 const a=vertex(indices[f]),b=vertex(indices[f+1]),c=vertex(indices[f+2]);
 const u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
 const n=[u[2]*v[1]-u[1]*v[2],u[0]*v[2]-u[2]*v[0],u[1]*v[0]-u[0]*v[1]];
 for(const i of [indices[f],indices[f+1],indices[f+2]])for(let k=0;k<3;k++)normals[i*3+k]+=n[k];
 for(let bin=Math.floor(Math.min(a[1],b[1],c[1])/4);bin<=Math.floor(Math.max(a[1],b[1],c[1])/4);bin++){
   if(!slices.has(bin))slices.set(bin,[]);slices.get(bin).push(f);
 }
}
for(let i=0;i<normals.length;i+=3){
 const len=Math.hypot(normals[i],normals[i+1],normals[i+2])||1;
 for(let k=0;k<3;k++)normals[i+k]/=len;
}
const pivotZ=y=>24-40*clamp((y-175)/46,0,1);
function resolveSurface(t,latitude){
 const key=t+','+latitude;if(resolved.has(key))return resolved.get(key);
 const y=interp(latitude,0,1),origin=pivotZ(y),sx=Math.sin(t*rad),sz=Math.cos(t*rad);
 let radius=0;
 for(const f of slices.get(Math.floor(y/4))||[]){
   const ab=[];
   for(let j=0;j<3;j++){
     const a=indices[f+j]*3,b=indices[f+(j+1)%3]*3;
     if((mesh[a+1]>y)===(mesh[b+1]>y))continue;
     const u=(y-mesh[a+1])/(mesh[b+1]-mesh[a+1]);
     ab.push([mesh[a]+u*(mesh[b]-mesh[a]),mesh[a+2]-origin+u*(mesh[b+2]-mesh[a+2])]);
   }
   if(ab.length!==2)continue;
   const [[x,z],[xx,zz]]=ab,d=(xx-x)*sz-(zz-z)*sx;
   if(Math.abs(d)<1e-9)continue;
   const u=(z*sx-x*sz)/d;
   if(u>=0&&u<=1)radius=Math.max(radius,(x+u*(xx-x))*sx+(z+u*(zz-z))*sz);
 }
 const pos=[radius*sx,y,origin+radius*sz];resolved.set(key,pos);return pos;
}
let cy=1,sy=0,cp=1,sp=0;
function camera(x,y,z){const d=x*sy+z*cy;return [150+x*cy-z*sy,142+(y-142)*cp-d*sp,(y-142)*sp+d*cp]}
function project(t,y,pos){return camera(...(pos||resolveSurface(t,y)))}
function surfacePoint(p){
 if(p.length>=6)return [p[2],p[1],p.slice(3,6)];
 const w=Math.max(2,Math.min(60,ringWidth(p[1])));
 return [p[2]??Math.asin(clamp((p[0]-150)/w,-1,1))/rad,p[1]];
}
function ringWidth(y){
 const rings=[[18,2],[24,26],[38,45],[58,56],[85,60],[105,61],[127,59],[150,55],[172,48],[190,39],[202,30],[210,24],[215,23],[221,26],[234,29],[251,31],[266,32]];
 const i=rings.findIndex(r=>r[0]>=y);if(i<1)return i===0?2:32;
 const a=rings[i-1],b=rings[i];return a[1]+(b[1]-a[1])*(y-a[0])/(b[0]-a[0]);
}
function svgNode(tag,attrs,parent){
 const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);parent.append(el);return el;
}
const portrait=new Image();let texture=null;
const texCoords=new Float32Array(mesh.length);
for(let i=0;i<mesh.length;i+=3){
 const x=mesh[i],y=mesh[i+1],z=mesh[i+2],v=interp(y,1,2);
 texCoords[i]=330+x*3.38;texCoords[i+1]=v;
 // Keep the approved frontal eye, brow and lip detail anchored on the actual surface.
 texCoords[i+2]=clamp((z-30)/25,0,1)*clamp((58-Math.abs(x))/12,0,1)*clamp((205-y)/18,0,1);
}
portrait.onload=()=>{
 const tmp=document.createElement('canvas');tmp.width=640;tmp.height=819;
 const gc=tmp.getContext('2d');gc.drawImage(portrait,0,0,640,819,0,0,640,819);
 texture=gc.getImageData(0,0,640,819).data;paintHead();drawRegions();
};
portrait.src='female-clay.jpg?build=rigid-13';
function paintHead(){
 cy=Math.cos(yaw*rad);sy=Math.sin(yaw*rad);cp=Math.cos(pitch*rad);sp=Math.sin(pitch*rad);
 depthMap.fill(-Infinity);faceMap.fill(-1);frame.data.fill(0);
 for(let i=0;i<mesh.length;i+=3){
   const p=camera(mesh[i],mesh[i+1],mesh[i+2]);
   screen[i]=p[0]*2;screen[i+1]=p[1]*2;screen[i+2]=p[2];
   const x=normals[i]*cy-normals[i+2]*sy,d=normals[i]*sy+normals[i+2]*cy;
   lights[i/3]=clamp(-.32*x-.49*(normals[i+1]*cp-d*sp)+.76*(normals[i+1]*sp+d*cp),-.85,1);
 }
 for(let f=0;f<indices.length;f+=3)rasterize(f);
 ctx.putImageData(frame,0,0);
}
function rasterize(f){
 const ai=indices[f],bi=indices[f+1],ci=indices[f+2],a=ai*3,b=bi*3,c=ci*3;
 const x=screen[a],y=screen[a+1],ux=screen[b]-x,uy=screen[b+1]-y,vx=screen[c]-x,vy=screen[c+1]-y,det=ux*vy-uy*vx;
 if(Math.abs(det)<1e-5)return;
 const left=Math.max(0,Math.floor(Math.min(x,screen[b],screen[c]))),right=Math.min(599,Math.ceil(Math.max(x,screen[b],screen[c])));
 const top=Math.max(0,Math.floor(Math.min(y,screen[b+1],screen[c+1]))),bottom=Math.min(555,Math.ceil(Math.max(y,screen[b+1],screen[c+1])));
 const out=frame.data;
 for(let py=top;py<=bottom;py++)for(let px=left;px<=right;px++){
   const xx=px+.5-x,yy=py+.5-y,u=(xx*vy-yy*vx)/det,v=(ux*yy-uy*xx)/det,w=1-u-v;
   if(w<0||u<0||v<0)continue;
   const n=py*600+px,z=w*screen[a+2]+u*screen[b+2]+v*screen[c+2];if(z<depthMap[n])continue;
   depthMap[n]=z;faceMap[n]=f;
   const light=w*lights[ai]+u*lights[bi]+v*lights[ci];let tone=155+53*light;
   const blend=w*texCoords[a+2]+u*texCoords[b+2]+v*texCoords[c+2];
   if(texture&&blend>0){
    const tx=clamp(Math.round(w*texCoords[a]+u*texCoords[b]+v*texCoords[c]),0,639);
    const ty=clamp(Math.round(w*texCoords[a+1]+u*texCoords[b+1]+v*texCoords[c+1]),0,818);
    const sample=texture[(ty*640+tx)*4];
    tone+=blend*.84*(sample-182);
   }
   const i=n*4;out[i]=tone+4;out[i+1]=tone;out[i+2]=tone-5;out[i+3]=255;
 }
}
function hitSurface(x,y){
 const ix=Math.floor(2*x),iy=Math.floor(2*y);if(ix<0||ix>=600||iy<0||iy>=556)return null;
 const n=iy*600+ix;if(faceMap[n]<0)return null;
 // Invert the rigid camera using the visible surface depth at this exact pixel.
 const xx=(ix+.5)/2-150,yy=(iy+.5)/2-142,z=depthMap[n],d=-yy*sp+z*cp;
 const pos=[xx*cy+d*sy,142+yy*cp+z*sp,-xx*sy+d*cy];
 const latitude=interp(pos[1],1,0),angle=Math.atan2(pos[0],pos[2]-pivotZ(pos[1]))/rad;
 return [150+angle,latitude,angle,...pos];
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
    const projected=poly.map(p=>project(...p));
    // Occluded regions must not reappear on the opposite cheek when turning.
    if(!projected.some(([x,y,z])=>{
      const px=Math.floor(x*2),py=Math.floor(y*2);
      return px>=0&&px<600&&py>=0&&py<556&&z>=depthMap[py*600+px]-1.8;
    }))continue;
    const xy=projected.map(p=>p.slice(0,2)),selected=a.id===state.selected[state.side];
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
