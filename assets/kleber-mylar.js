// Separate developable Mylar mesh, split into narrow diagonal bend panels.
export function attachMylar(frame, config) {
  const model=frame.querySelector('.css-blanket-model');
  const mesh=document.createElement('div');mesh.className='kleber-mylar-mesh';
  const panels=[];
  function clip(points, limit, greater) {
    const result=[];
    for(let i=0;i<points.length;i++) {
      const a=points[i],b=points[(i+1)%points.length];
      const da=a[0]+a[1]-limit,db=b[0]+b[1]-limit;
      const inside=greater?da>=0:da<=0, next=greater?db>=0:db<=0;
      if(inside)result.push(a);
      if(inside!==next){const t=da/(da-db);result.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
    }return result;
  }
  const ranges=[[0,1.35]];
  for(let i=0;i<24;i++)ranges.push([1.35+.65*i/24,1.35+.65*(i+1)/24]);
  for(const [start,end] of ranges) {
    const face=document.createElement('div');face.className='kleber-mylar-panel';
    const points=clip(clip([[0,0],[1,0],[1,1],[0,1]],start-.006,true),end+.006,false);
    face.style.clipPath='polygon('+points.map(([u,v])=>`${u*100}% ${v*100}%`).join(',')+')';
    mesh.append(face);panels.push({face,start,end});
  }
  model.append(mesh);
  function layout() {
    const width=frame.clientWidth,depth=frame.clientHeight;if(!width)return;
    const unit=width/config.width;
    const bottom=-config.layers.reduce((s,l)=>s+l.thickness,0)/2-.04;
    for(const {face,start,end} of panels) {
      const bend=t=>Math.max(0,(t-1.35)/.65)**2;
      const slope=(bend(end)-bend(start))/(end-start),constant=bend(start)-slope*start;
      const dx=unit*1.5,dy=unit*2,dz=-unit*config.peelableMylar.drop;
      face.style.width=width+'px';face.style.height=depth+'px';
      face.style.backgroundColor='#b6b8ba';
      face.style.transform=`matrix3d(${[1+dx*slope/width,dy*slope/width,dz*slope/width,0,dx*slope/depth,1+dy*slope/depth,dz*slope/depth,0,0,0,1,0,dx*constant,dy*constant,bottom*unit+dz*constant,1].join(',')})`;
    }
  }
  const align=frame._alignSolidLayers;frame._alignSolidLayers=()=>{align?.();layout();};
  frame._layerGeometryObserver?.disconnect();frame._layerGeometryObserver=new ResizeObserver(frame._alignSolidLayers);frame._layerGeometryObserver.observe(frame);layout();
}
