'use strict';

function projectPoint(camera,point,rect) {
  let v=[...point,1];
  for(const m of [camera.model,camera.view,camera.projection]) {
    if(!m || m.length!==16)return null;
    v=[0,1,2,3].map(j=>v.reduce((sum,value,i)=>sum+m[4*i+j]*value,0));
  }
  if(!v.every(Number.isFinite)||v[3]<=0)return null;
  const [x,y,z]=v.slice(0,3).map(n=>n/v[3]);
  if(Math.abs(x)>1||Math.abs(y)>1||Math.abs(z)>1)return null;
  return {x:rect.left+(x+1)*rect.width/2,y:rect.top+(1-y)*rect.height/2,depth:z};
}

function nearestIssue(camera,rect,points,x,y) {
  const hits=[];
  for(const p of points) {
    const screen=projectPoint(camera,p.position,rect);
    if(!screen)continue;
    const distance=Math.hypot(screen.x-x,screen.y-y);
    if(distance<=Math.max(6,p.size/2+3))hits.push({id:p.id,distance,depth:screen.depth});
  }
  hits.sort((a,b)=>a.depth-b.depth||a.distance-b.distance||a.id.localeCompare(b.id));
  return hits[0]?.id??null;
}

function installIssuePicking(plot,issues,scale,pickIssue) {
  // Plotly 2.35.2 private GL3D interface; isolate all access here.
  const getScene=()=>plot._fullLayout?.scene?._scene;
  let press=null;
  plot.addEventListener('pointerdown',event=>{
    const scene=getScene();
    if(!event.isPrimary||event.button!==0||!scene?.container?.contains(event.target)) {press=null;return;}
    press={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
  },true);
  plot.addEventListener('pointermove',event=>{
    if(press?.id===event.pointerId&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>5)press.moved=true;
  },true);
  plot.addEventListener('pointercancel',()=>{press=null;},true);
  plot.addEventListener('pointerup',event=>{
    const start=press;press=null;
    if(!start||start.id!==event.pointerId||start.moved||Math.hypot(event.clientX-start.x,event.clientY-start.y)>5)return;
    const scene=getScene(),glplot=scene?.glplot;
    if(!glplot?.cameraParams||!scene.dataScale||!glplot.canvas)return;
    const rect=glplot.canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const points=issues.map(i=>({id:i.id,size:i.markerSize,position:[i.impact,i.ease,scale.z(i.dependencyBurden)].map((v,k)=>v*scene.dataScale[k])}));
    const id=nearestIssue(glplot.cameraParams,rect,points,event.clientX,event.clientY);
    if(id!==null)pickIssue(id);
  },true);
}

if(typeof module!=='undefined')module.exports={projectPoint,nearestIssue};
