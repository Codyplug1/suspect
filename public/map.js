(function(root){
// Shared map: used by the server (bots) and the browser (rendering + collision)
const R=16,GAP=8,N=3,STEP=R+GAP,DW=4,T=.4;
const NAMES=[['Kitchen','Cafeteria','Lab'],['Storage','Lobby','Security'],['Garage','Medbay','Electrical']];
const FLOOR=[['#f0b44a','#5ab0f0','#8ee05a'],['#c8956a','#e8e4dc','#7a7ae8'],['#9a9a9a','#ff8fa0','#f2d240']];
const PROPS={Kitchen:['counter','table','crate','counter'],Cafeteria:['table','table','table','table'],Lab:['computer','tank','computer','crate'],
 Storage:['crate','crate','barrel','crate'],Lobby:['plant','couch','plant','couch'],Security:['computer','computer','couch','crate'],
 Garage:['car','barrel','crate','barrel'],Medbay:['bed','bed','tank','bed'],Electrical:['generator','barrel','generator','crate']};
function build(){
 const rooms=[],walls=[],wps=[],props=[],halls=[];
 const wp=(x,z)=>{wps.push({x,z,n:[]});return wps.length-1};
 const link=(a,b)=>{wps[a].n.push(b);wps[b].n.push(a)};
 for(let r=0;r<N;r++)for(let c=0;c<N;c++){const x0=c*STEP,z0=r*STEP;const rm={name:NAMES[r][c],color:FLOOR[r][c],x0,z0,x1:x0+R,z1:z0+R,cx:x0+R/2,cz:z0+R/2,r,c,doors:{}};rm.wp=wp(rm.cx,rm.cz);rooms.push(rm)}
 const at=(r,c)=>rooms[r*N+c];
 for(let r=0;r<N;r++)for(let c=0;c<N;c++){const a=at(r,c);
  if(c<N-1){const b=at(r,c+1);a.doors.E=1;b.doors.W=1;halls.push({x0:a.x1,z0:a.cz-DW/2,x1:b.x0,z1:a.cz+DW/2});
   walls.push({x0:a.x1,z0:a.cz-DW/2-T,x1:b.x0,z1:a.cz-DW/2},{x0:a.x1,z0:a.cz+DW/2,x1:b.x0,z1:a.cz+DW/2+T});
   const ia=wp(a.x1-1.5,a.cz),m=wp((a.x1+b.x0)/2,a.cz),ib=wp(b.x0+1.5,b.cz);link(a.wp,ia);link(ia,m);link(m,ib);link(ib,b.wp)}
  if(r<N-1){const b=at(r+1,c);a.doors.S=1;b.doors.N=1;halls.push({x0:a.cx-DW/2,z0:a.z1,x1:a.cx+DW/2,z1:b.z0});
   walls.push({x0:a.cx-DW/2-T,z0:a.z1,x1:a.cx-DW/2,z1:b.z0},{x0:a.cx+DW/2,z0:a.z1,x1:a.cx+DW/2+T,z1:b.z0});
   const ia=wp(a.cx,a.z1-1.5),m=wp(a.cx,(a.z1+b.z0)/2),ib=wp(b.cx,b.z0+1.5);link(a.wp,ia);link(ia,m);link(m,ib);link(ib,b.wp)}}
 for(const rm of rooms){const{x0,z0,x1,z1,cx,cz,doors}=rm;
  const hs=(a,b,za,zb,d)=>{if(!d)walls.push({x0:a,z0:za,x1:b,z1:zb});else{walls.push({x0:a,z0:za,x1:cx-DW/2,z1:zb},{x0:cx+DW/2,z0:za,x1:b,z1:zb})}};
  const vs=(xa,xb,a,b,d)=>{if(!d)walls.push({x0:xa,z0:a,x1:xb,z1:b});else{walls.push({x0:xa,z0:a,x1:xb,z1:cz-DW/2},{x0:xa,z0:cz+DW/2,x1:xb,z1:b})}};
  hs(x0-T,x1+T,z0-T,z0,doors.N);hs(x0-T,x1+T,z1,z1+T,doors.S);vs(x0-T,x0,z0,z1,doors.W);vs(x1,x1+T,z0,z1,doors.E);
  const kinds=PROPS[rm.name];[[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sz],i)=>{const k=kinds[i];let w=2.4,d=2.4,h=1;
   if(k=='counter'){w=3.6;d=1.2;h=1.1}if(k=='table'){w=3;d=2;h=.9}if(k=='couch'){w=3;d=1.2;h=.9}if(k=='bed'){w=2;d=3.2;h=.8}if(k=='car'){w=2.4;d=4.2;h=1.5}
   if(k=='computer'){w=2.6;d=1.2;h=1.4}if(k=='tank'){w=1.8;d=1.8;h=2.4}if(k=='plant'){w=1.2;d=1.2;h=1.8}if(k=='generator'){w=2.4;d=2;h=2}if(k=='barrel'){w=1.6;d=1.6;h=1.2}if(k=='crate'){h=1.4}
   const px=cx+sx*5,pz=cz+sz*5;props.push({kind:k,x0:px-w/2,z0:pz-d/2,x1:px+w/2,z1:pz+d/2,h,room:rm.name})})}
 return{rooms,walls,wps,props,halls,R,N,STEP,W:STEP*N-GAP};
}
function areaOf(M,x,z){for(const r of M.rooms)if(x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1)return r.name;return'Hallway'}
const API={build,areaOf};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else root.MAPLIB=API;
})(this);
