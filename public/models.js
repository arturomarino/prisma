// Meshes use local coordinates, with positive Y pointing up.
export const models=[
  {id:'orbita',name:'Orbita',type:'Sistema planetario',color:'#efad70'},
  {id:'robot',name:'Unità 07',type:'Personaggio',color:'#9bd8c3'},
  {id:'cristallo',name:'Ametista',type:'Minerale',color:'#b8a0f4'},
  {id:'razzo',name:'Vettore',type:'Veicolo spaziale',color:'#adc9f1'}
];
function makeMesh(id){
  const faces=[];
  function rings(x,y,z,levels,n,color,tilt=0){
    const rows=levels.map(([h,r])=>Array.from({length:n},(_,i)=>{
      const a=i*2*Math.PI/n, u=r*Math.cos(a), v=r*Math.sin(a);
      return [x+u*Math.cos(tilt)-h*Math.sin(tilt),y+h*Math.cos(tilt)+u*Math.sin(tilt),z+v];
    }));
    for(let j=1;j<rows.length;j++)for(let i=0;i<n;i++){
      const k=(i+1)%n;faces.push({p:[rows[j-1][i],rows[j-1][k],rows[j][k],rows[j][i]],color});
    }
  }
  function sphere(x,y,z,r,c){
    rings(x,y,z,Array.from({length:15},(_,i)=>{const a=(i/14-.5)*Math.PI;return [r*Math.sin(a),r*Math.cos(a)]}),32,c);
  }
  if(id==='orbita'){
    sphere(0,0,0,.78,'#f1ac73');
    for(const [a,b,c] of [[.98,1.10,'#b67e59'],[1.13,1.33,'#f8ce99'],[1.36,1.42,'#e69657']])rings(0,0,0,[[0,a],[0,b]],80,c,.26);
    sphere(1.33,.75,-.3,.12,'#ffdaa4');
  } else if(id==='robot'){
    const limb=(x,y,r,h,c)=>rings(x,y,0,[[-h,0],[-h,r],[h,r],[h,0]],8,c);
    limb(0,-.08,.46,.39,'#6da993');limb(0,.61,.54,.31,'#abdcca');
    for(const x of [-.22,.22]){sphere(x,.65,.44,.085,'#254863');limb(x,-.70,.15,.23,'#94bfb7')}
    for(const x of [-.58,.58])limb(x,-.04,.12,.32,'#d7c6a0');
    limb(0,1.02,.04,.12,'#e0c49c');sphere(0,1.16,0,.09,'#f9b37c');
  } else if(id==='cristallo'){
    for(const [x,y,z,r,h,t,c] of [[0,0,0,.45,1.28,-.12,'#ae88ec'],[-.48,-.36,.1,.26,.81,.38,'#d9b8ff'],[.47,-.43,.18,.31,.89,-.42,'#9278d9']])
      rings(x,y,z,[[-.64,0],[-.50,r],[h*.52,r],[h,0]],6,c,t);
  } else {
    rings(0,0,0,[[-.77,0],[-.77,.28],[-.44,.40],[.38,.40],[.82,.25],[1.22,0]],16,'#bed2e0');
    sphere(0,.32,.36,.15,'#517dae');
    for(let i=0;i<3;i++){const a=i*2*Math.PI/3;faces.push({color:'#ed9a76',p:[[.28,-.14],[.75,-.97],[.29,-.74]].map(([r,h])=>[r*Math.cos(a),h,r*Math.sin(a)])})}
    rings(0,0,0,[[-1.28,0],[-.76,.21]],12,'#f6b35c');
  }
  return faces;
}
const meshes=Object.fromEntries(models.map(m=>[m.id,makeMesh(m.id)]));
export function draw(canvas,id,time){
  const ctx=canvas.getContext('2d'),box=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio,2);
  const w=Math.round(box.width*dpr),h=Math.round(box.height*dpr);
  if(!w||!h)return;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  ctx.clearRect(0,0,w,h);if(!meshes[id])return;
  const a=time*.00032+.25,c=Math.cos(a),s=Math.sin(a), tilt=.23, scale=Math.min(w,h)*.318;
  const polygons=meshes[id].map(({p,color})=>{
    const v=p.map(([x,y,z])=>{const u=x*c+z*s,b=z*c-x*s;return [u,y*Math.cos(tilt)-b*Math.sin(tilt),y*Math.sin(tilt)+b*Math.cos(tilt)]});
    const diff=(i,j)=>v[i].map((e,k)=>e-v[j][k]);
    const [ax,ay,az]=diff(1,0),[bx,by,bz]=diff(3%v.length,0);
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
    const sign=nz<0?-1:1;
    const light=.63+.42*sign*(-.40*nx+.66*ny+.63*nz)/(Math.hypot(nx,ny,nz)||1);
    const rgb=[1,3,5].map(i=>Math.min(255,Math.round(parseInt(color.slice(i,i+2),16)*light)));
    return {v,z:v.reduce((sum,p)=>sum+p[2],0)/v.length,fill:'rgb('+rgb.join(',')+')'};
  }).sort((a,b)=>a.z-b.z);
  for(const {v,fill} of polygons){
    ctx.beginPath();v.forEach(([x,y,z],i)=>{const k=scale*5/(5-z);ctx[i?'lineTo':'moveTo'](w/2+x*k,h/2-y*k)});
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=fill;ctx.lineWidth=.55*dpr;ctx.stroke();
  }
}
