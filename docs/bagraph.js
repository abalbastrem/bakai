'use strict';

const octants = {
  "100": {
    "element": "Fog",
    "display": "Fog",
    "name": "Hidden Potential",
    "color": "#9CA3AF",
    "edge": "#6B7280",
    "desc": "Low impact · not easy · independent"
  },
  "101": {
    "element": "Lightning",
    "display": "Lightning",
    "name": "Quick Fixes",
    "color": "#FFF200",
    "edge": "#E8CB35",
    "desc": "Low impact · easy · independent"
  },
  "110": {
    "element": "Fire",
    "display": "Fire",
    "name": "Major Fixes",
    "color": "#DC2626",
    "edge": "#E05252",
    "desc": "High impact · not easy · independent"
  },
  "111": {
    "element": "Heaven",
    "display": "Heaven",
    "name": "Major Wins",
    "color": "#EAF6FF",
    "edge": "#93C5FD",
    "desc": "High impact · easy · independent"
  },
  "010": {
    "element": "Mountain",
    "display": "Mountain",
    "name": "Distant Peaks",
    "color": "#874018",
    "edge": "#663011",
    "desc": "High impact · not easy · dependent"
  },
  "011": {
    "element": "Water",
    "display": "Water",
    "name": "Stagnant Potential",
    "color": "#06B6D4",
    "edge": "#0E7490",
    "desc": "High impact · easy · dependent"
  },
  "001": {
    "element": "Earth",
    "display": "Earth",
    "name": "Deferred Polish",
    "color": "#C26D1F",
    "edge": "#92400E",
    "desc": "Low impact · easy · dependent"
  },
  "000": {
    "element": "Swamp",
    "display": "Swamp",
    "name": "Costly Quagmires",
    "color": "#567A37",
    "edge": "#8545AF",
    "desc": "Low impact · not easy · dependent"
  }
};

// Brighter orbs distinguish direct-value work without adding visual layers.
const orbStyles = {
  '111': {fill:'#FFFFFF', edge:'#60A5FA'},
  '110': {fill:'#FF4545', edge:'#FF9A9A'},
  '101': {fill:'#FFFF35', edge:'#C5A400'},
  '100': {fill:'#C0CAD7', edge:'#78879B'},
  '011': {fill:'#22DDF5', edge:'#0E93AE'},
  '010': {fill:'#BC632E', edge:'#EAA873'},
  '001': {fill:'#F69A39', edge:'#FFD095'},
  '000': {fill:'#79B846', edge:'#C1E68B'}
};

function parseIssues(markdown) {
  const lines = markdown.split(/\r?\n/);
  const cells = line => line.trim().slice(1,-1).split('|').map(v=>v.trim());
  const start=lines.findIndex(l=>l.trim().startsWith('|') && cells(l).join('|')==='ID|Title|Impact|Ease');
  if(start<0 || !/^\s*\|(?:\s*:?-{3,}:?\s*\|){4}\s*$/.test(lines[start+1]||'')) throw Error('Missing issues table or separator (ID | Title | Impact | Ease).');
  const issues=[]; const seen=new Set();
  for(let n=start+2;n<lines.length && lines[n].trim().startsWith('|');n++){
    if(!lines[n].trim().endsWith('|')) throw Error(`Invalid issues row ${n+1}.`);
    const c=cells(lines[n]); const [id,title,impact,ease]=c;
    if(c.length!==4 || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(id)||!title) throw Error(`Invalid issues row ${n+1}.`);
    if(seen.has(id)) throw Error(`Duplicate issue ID: ${id}.`);
    if(!/^(?:[1-9]|10)$/.test(impact)||!/^(?:[1-9]|10)$/.test(ease)) throw Error(`Impact and Ease must be integers from 1 to 10: ${id}.`);
    seen.add(id); issues.push({id,title,impact:Number(impact),ease:Number(ease)});
  }
  if(!issues.length) throw Error('The issues table is empty.');
  return issues;
}

function parseDependencies(markdown) {
  const blocks=[...markdown.matchAll(/^```mermaid[ \t]*\r?\n([\s\S]*?)^```[ \t]*$/gm)];
  if(blocks.length!==1) throw Error('Expected exactly one Mermaid dependency block.');
  const lines=blocks[0][1].split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith('%%'));
  if(!/^(?:graph|flowchart)\s+(?:TD|TB|LR|RL|BT)$/.test(lines.shift()||'')) throw Error('Expected a Mermaid graph direction.');
  const seen=new Set();
  return lines.map(line=>{
    const m=line.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*-->\s*([A-Za-z][A-Za-z0-9_-]*)$/);
    if(!m) throw Error(`Unsupported dependency syntax: ${line}`);
    const key=m[1]+'|'+m[2]; if(seen.has(key)) throw Error(`Duplicate dependency: ${line}`);
    seen.add(key); return [m[1],m[2]];
  });
}

function classifyIssues(raw, edges, categories) {
  const nodes=new Map(raw.map(i=>[i.id,{...i,depends:[],children:[]}]));
  for(const [from,to] of edges){
    if(!nodes.has(from)||!nodes.has(to)) throw Error(`Unknown issue in dependency: ${from} --> ${to}`);
    nodes.get(from).children.push(to); nodes.get(to).depends.push(from);
  }
  const memo=new Map(), active=new Set();
  function descendants(id) {
    if(active.has(id)) throw Error(`Circular dependency involving ${id}.`);
    if(memo.has(id)) return memo.get(id);
    active.add(id); const out=new Set();
    for(const child of nodes.get(id).children){out.add(child);for(const d of descendants(child))out.add(d);}
    active.delete(id);memo.set(id,out);return out;
  }
  const upstreamMemo=new Map(), upstreamActive=new Set();
  function ancestors(id) {
    if(upstreamActive.has(id)) throw Error(`Circular dependency involving ${id}.`);
    if(upstreamMemo.has(id)) return upstreamMemo.get(id);
    upstreamActive.add(id);
    const out=new Set();
    for(const parent of nodes.get(id).depends) {
      out.add(parent);
      for(const ancestor of ancestors(parent)) out.add(ancestor);
    }
    upstreamActive.delete(id); upstreamMemo.set(id,out); return out;
  }
  return raw.map(({id,title,impact,ease})=>{
    const {depends}=nodes.get(id); const downstream=descendants(id);
    const upstream=ancestors(id);
    const blockerCount=upstream.size;
    const dependencyBurden=[...upstream].reduce((sum,p)=>sum+11-nodes.get(p).ease,0);
    const independent=Number(dependencyBurden===0);
    const unlockCount=downstream.size;
    const unlockPower=[...downstream].reduce((sum,d)=>sum+nodes.get(d).impact,0);
    const bits=`${independent}${Number(impact>=6)}${Number(ease>=6)}`;
    const meta=categories[bits];
    return {id,title,impact,ease,independent,depends,blockerCount,dependencyBurden,unlockCount,unlockPower,bits,octant:meta.name,element:meta.element,display:meta.display,color:meta.color,edge:meta.edge,markerSize:unlockCount?Math.round((9+4*Math.sqrt(unlockPower))*10)/10:9,symbol:unlockCount?'diamond':'circle'};
  });
}

// Use a log-compressed dependent half, with a fixed independent surface.
function burdenScale(issues) {
  const maxBurden=Math.max(1,...issues.map(i=>i.dependencyBurden));
  const maxTick=Math.max(10,Math.ceil(maxBurden/10)*10);
  const z=b=>b===0?1:0.5*(1-Math.log1p(b)/Math.log1p(maxTick));
  const candidates=[1,2,5,10,20,50,100,200,500,1000,2000,5000,10000].filter(b=>b<=maxTick);
  const ticks=[...new Set([...candidates,maxTick])].sort((a,b)=>a-b);
  // Avoid overlapping labels at the low end of the compressed scale.
  const shown=[];
  for(const b of ticks) if(!shown.length || Math.abs(z(b)-z(shown[shown.length-1]))>=0.065) shown.push(b);
  if(shown[shown.length-1]!==maxTick) {
    if(Math.abs(z(maxTick)-z(shown[shown.length-1]))<0.065) shown.pop();
    shown.push(maxTick);
  }
  return {z,tickvals:[...shown.map(z),1],ticktext:[...shown.map(String),'0 · Ready']};
}
function dependencyNetwork(issues,id) {
  const byId=new Map(issues.map(i=>[i.id,i]));
  const children=new Map(issues.map(i=>[i.id,[]]));
  for(const issue of issues) for(const parent of issue.depends) children.get(parent).push(issue.id);
  function walk(neighbors,reverse) {
    const nodes=new Set(), edges=[], visited=new Set([id]), pending=[id];
    while(pending.length) {
      const current=pending.pop();
      for(const next of neighbors(current)) {
        edges.push(reverse?[next,current]:[current,next]);
        nodes.add(next);
        if(!visited.has(next)) {visited.add(next);pending.push(next);}
      }
    }
    return {nodes:[...nodes].sort(),edges};
  }
  return {upstream:walk(i=>byId.get(i).depends,true),downstream:walk(i=>children.get(i),false)};
}

async function renderPlot(issues) {
const scale=burdenScale(issues);
const groups = {};
issues.forEach(i => { (groups[i.bits] ||= []).push(i); });

function cuboidMesh(name, color, opacity, x0, x1, y0, y1, z0, z1) {
  const x = [x0,x1,x1,x0,x0,x1,x1,x0];
  const y = [y0,y0,y1,y1,y0,y0,y1,y1];
  const z = [z0,z0,z0,z0,z1,z1,z1,z1];
  const i = [0,0,4,4,0,0,1,1,2,2,3,3];
  const j = [2,3,5,6,1,5,2,6,3,7,0,4];
  const k = [1,2,6,7,5,4,6,5,7,6,4,7];
  return { type:'mesh3d', name, x, y, z, i, j, k, color, opacity, hoverinfo:'skip', showscale:false, legendgroup:'volumes', showlegend:false };
}
function cuboidEdges(name, color, x0, x1, y0, y1, z0, z1, full = false) {
  const pts = [
    [[x0,y0,z0],[x1,y0,z0]], [[x1,y0,z0],[x1,y1,z0]], [[x1,y1,z0],[x0,y1,z0]], [[x0,y1,z0],[x0,y0,z0]],
    [[x0,y0,z1],[x1,y0,z1]], [[x1,y0,z1],[x1,y1,z1]], [[x1,y1,z1],[x0,y1,z1]], [[x0,y1,z1],[x0,y0,z1]],
    [[x0,y0,z0],[x0,y0,z1]], [[x1,y0,z0],[x1,y0,z1]], [[x1,y1,z0],[x1,y1,z1]], [[x0,y1,z0],[x0,y1,z1]],
  ];
  const x = [], y = [], z = [];
  // Draw only the two end segments of each edge, leaving the middle open.
  const fraction = 0.15;
  const interpolate = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
  const addSegment = (a,b) => {
    x.push(a[0],b[0],null); y.push(a[1],b[1],null); z.push(a[2],b[2],null);
  };
  pts.forEach(([a,b]) => {
    if(full) addSegment(a,b);
    else {
      addSegment(a,interpolate(a,b,fraction));
      addSegment(interpolate(a,b,1-fraction),b);
    }
  });
  return { type:'scatter3d', mode:'lines', name, x, y, z, hoverinfo:'skip', showlegend:false, legendgroup:'volumes', line:{color, width:3} };
}
const volumeDefs = Object.keys(octants).sort((a,b)=>b.localeCompare(a)).map(bits => [bits,
  ...(bits[1] === '1' ? [5.5,10.5] : [0.5,5.5]),
  ...(bits[2] === '1' ? [5.5,10.5] : [0.5,5.5]),
  ...(bits[0] === '1' ? [0.5,1] : [0,0.5])
]);
const volumeTraces = [], edgeTraces = [];
volumeDefs.forEach(([bits, x0, x1, y0, y1, z0, z1]) => {
  const meta = octants[bits];
  // Inset only the displayed octants, not issue coordinates or classification.
  // Equal relative spacing on all axes (Independence has a 0–1 range).
  const inset = 0.015;
  x0 += 10 * inset; x1 -= 10 * inset;
  y0 += 10 * inset; y1 -= 10 * inset;
  z0 += inset; z1 -= inset;
  volumeTraces.push(cuboidMesh(`${meta.display} · ${meta.name} volume`, meta.color, 0.075, x0, x1, y0, y1, z0, z1));
  edgeTraces.push(cuboidEdges(`${meta.display} · ${meta.name} edges`, meta.edge, x0, x1, y0, y1, z0, z1));
});
const pointTraces = Object.entries(octants).sort(([a],[b])=>b.localeCompare(a)).map(([bits, meta]) => {
  const bucket = groups[bits] || [];
  return {
    type:'scatter3d', mode:'markers+text', name:`${meta.display} · ${meta.name}`,
    x: bucket.map(i => i.impact), y: bucket.map(i => i.ease), z: bucket.map(i => scale.z(i.dependencyBurden)),
    text: bucket.map(i => i.id), textposition: 'top center',
    marker: {
      size: bucket.map(i => i.markerSize), color: bucket.map(i => i.symbol==='circle'?orbStyles[i.bits].fill:i.color), symbol: bucket.map(i => i.symbol),
      line: { color:bucket.map(i=>i.symbol==='circle'?orbStyles[i.bits].edge:'#111827'), width:2.2 }, opacity: 0.98
    },
    hoverinfo:'skip',
    showlegend:false
  };
});
const networkColors={upstream:'#A855F7',downstream:'#0D9488'};
const networkTraces=Object.entries(networkColors).map(([name,color])=>({
  type:'scatter3d',mode:'lines',name,x:[null],y:[null],z:[null],line:{color,width:5},
  hoverinfo:'skip',showlegend:false
}));
// One native hollow marker for the selected issue, without changing its semantic size.
const selectionTrace={type:'scatter3d',mode:'markers',name:'Selected issue',
  x:[null],y:[null],z:[null],marker:{size:21,symbol:'circle-open',color:'#111827',line:{color:'#111827',width:3}},
  hoverinfo:'skip',showlegend:false};
const allTraces = [...volumeTraces, ...edgeTraces, ...pointTraces, ...networkTraces, selectionTrace];
const selectionIndex=allTraces.length-1;
const volumeIndices = Array.from({length: volumeTraces.length + edgeTraces.length}, (_, idx) => idx);
const visibleAll = allTraces.map(()=>true);
const visiblePointsOnly = allTraces.map((_, idx) => !volumeIndices.includes(idx));
const layout = {
  margin: {l:0,r:0,t:0,b:0}, paper_bgcolor:'rgba(0,0,0,0)', plot_bgcolor:'rgba(0,0,0,0)',
  scene: {
    xaxis: {title:'Impact', range:[0.5,10.5], tick0:1, dtick:1, gridcolor:'#e2e8f0', zeroline:false, backgroundcolor:'#ffffff', showspikes:false, spikesides:false},
    yaxis: {title:'Ease', range:[0.5,10.5], tick0:1, dtick:1, gridcolor:'#e2e8f0', zeroline:false, backgroundcolor:'#ffffff', showspikes:false, spikesides:false},
    zaxis: {title:'Independence / Dependency Burden', range:[0,1], tickmode:'array', tickvals:scale.tickvals, ticktext:scale.ticktext, gridcolor:'#e2e8f0', zeroline:false, backgroundcolor:'#ffffff', showspikes:false, spikesides:false},
    camera: {eye: {x:1.55, y:1.5, z:0.95}}, aspectmode:'cube'
  },
  updatemenus: [{
    type:'buttons', direction:'left', showactive:true, x:0.01, y:1.05, xanchor:'left', yanchor:'top',
    buttons: [
      {label:'Show octants', method:'update', args:[{visible: visibleAll}]},
      {label:'Hide octants', method:'update', args:[{visible: visiblePointsOnly}]},
      {label:'Reset view', method:'relayout', args:[{'scene.camera.eye': {x:1.55, y:1.5, z:0.95}}]}
    ]
  }]
};
const plot = await Plotly.newPlot('plot', allTraces, layout, {responsive:true, displaylogo:false});
let selectedIssue = null;
const byId=new Map(issues.map(i=>[i.id,i]));
const pointStart=volumeTraces.length+edgeTraces.length;
const networkStart=pointStart+pointTraces.length;
const pointIndices=pointTraces.map((_,i)=>pointStart+i);
function coordinates(edges) {
  const x=[],y=[],z=[];
  for(const [from,to] of edges) {
    for(const id of [from,to]) {
      const i=byId.get(id);
      x.push(i.impact);y.push(i.ease);z.push(scale.z(i.dependencyBurden));
    }
    x.push(null);y.push(null);z.push(null);
  }
  return {x,y,z};
}
function faded(hex) {
  const rgb=hex.slice(1).match(/.{2}/g).map(v=>parseInt(v,16));
  return 'rgba('+rgb.join(',')+',0.2)';
}
let selectionQueue=Promise.resolve();
function pickIssue(id) {
  selectedIssue=selectedIssue===id?null:id;
  const selected=selectedIssue;
  const issue=byId.get(selected);
  const network=issue?dependencyNetwork(issues,selected):null;
  renderIssueDetail(issue,network);
  // Update the selection outline and the two dependency traces only.
  const update={
    x:[[issue?issue.impact:null]],
    y:[[issue?issue.ease:null]],
    z:[[issue?scale.z(issue.dependencyBurden):null]],
    'marker.size':issue?issue.markerSize+12:21,
    'marker.symbol':issue?.symbol==='diamond'?'diamond-open':'circle-open'
  };
  const paths=network?[coordinates(network.upstream.edges),coordinates(network.downstream.edges)]:[];
  selectionQueue=selectionQueue.catch(console.error).then(async()=>{
    await Plotly.restyle(plot,update,[selectionIndex]);
    for(let j=0;j<2;j++){
      const p=paths[j];
      await Plotly.restyle(plot,{x:[p?.x.length?p.x:[null]],y:[p?.y.length?p.y:[null]],z:[p?.z.length?p.z:[null]]},[networkStart+j]);
    }
  }).catch(error=>console.error('Bagraph dependency network:',error));
}
document.getElementById('clear-issue').addEventListener('click',()=>{if(selectedIssue)pickIssue(selectedIssue);});
installIssuePicking(plot,issues,scale,pickIssue);
return plot;

}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function renderLegend() {
  document.getElementById('category-legend').innerHTML = Object.entries(octants).sort(([a],[b])=>b.localeCompare(a)).map(([bits,meta]) =>
    '<div class="legend-item category-item" data-octant="'+bits+'"><span class="swatch" style="background:'+meta.color+';border-color:'+meta.edge+'"></span><div><strong>'+meta.element+' · '+meta.name+'</strong> <span class="small">('+bits+')</span><br><span class="small">'+meta.desc+'</span></div></div>'
  ).join('');
}
function renderIssueDetail(issue,network) {
  const detail=document.getElementById('issue-detail');
  document.getElementById('clear-issue').hidden=!issue;
  if(!issue) {
    detail.innerHTML='<p class="small">Click an issue in the graph to inspect its dependency network.</p>';
    return;
  }
  const i=issue;
  const row=(label,value)=>'<dt>'+label+'</dt><dd>'+value+'</dd>';
  const ids=values=>escapeHtml(values.join(', ')||'—');
  detail.innerHTML='<h3>'+escapeHtml(i.id)+' · '+escapeHtml(i.title)+'</h3>'+
    '<div class="detail-category">'+renderTrigram(i.bits)+' '+i.element+' · '+i.octant+' ('+i.bits+')</div>'+
    '<dl class="issue-metrics">'+row('Impact',i.impact)+row('Ease',i.ease)+row('Independent',i.independent?'Yes':'No')+
    row('Dependency Burden',i.dependencyBurden+' · '+i.blockerCount+' total blockers')+
    row('Unlocking Power',i.unlockPower+' · '+i.unlockCount+' downstream issues')+
    row('Marker',i.symbol==='diamond'?'Gem':'Orb')+'</dl>'+
    '<p class="network-label"><span style="background:#A855F7"></span><strong>Upstream</strong></p>'+
    '<p class="small">Direct prerequisites: '+ids(i.depends)+'<br>All prerequisites: '+ids(network.upstream.nodes)+'</p>'+
    '<p class="network-label"><span style="background:#0D9488"></span><strong>Downstream</strong></p>'+
    '<p class="small">Direct dependents: '+ids(network.downstream.edges.filter(e=>e[0]===i.id).map(e=>e[1]))+'<br>All dependents: '+ids(network.downstream.nodes)+'</p>';
}
function renderTrigram(bits) {
  const meta=octants[bits];
  const fill=bits==='111'?'#FFFFFF':meta.color;
  const bar=(x,y,w)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="4" rx="1" fill="'+fill+'" stroke="'+meta.edge+'" stroke-width="0.9"/>';
  const bars=bits.split('').map((bit,i)=>bit==='1'?bar(1,1+i*7,25):bar(1,1+i*7,10)+bar(16,1+i*7,10)).join('');
  return '<svg width="27" height="20" viewBox="0 0 27 20" role="img" aria-label="Trigram '+bits+'" style="flex:none;vertical-align:middle">'+bars+'</svg>';
}
function renderTable(issues) {
  document.getElementById('issue-rows').innerHTML = [...issues].sort((a,b)=>b.bits.localeCompare(a.bits)).map(i =>
    '<tr><td><strong>'+escapeHtml(i.id)+'</strong></td><td>'+escapeHtml(i.title)+'<div class="small">depends on: '+escapeHtml(i.depends.join(', ')||'—')+'</div></td><td>'+i.element+' · '+i.octant+'<div class="small" style="display:flex;align-items:center;gap:6px;margin-top:4px">'+renderTrigram(i.bits)+i.bits+'</div></td><td>'+(i.independent?'yes':'no')+'<div class="small">Burden: '+i.dependencyBurden+' · blockers: '+i.blockerCount+'</div></td><td>'+i.impact+'</td><td>'+i.ease+'</td><td>'+i.unlockCount+' <span class="small">(power '+i.unlockPower+')</span></td></tr>'
  ).join('');
}
async function fetchText(path) {
  const response=await fetch(path,{cache:'no-cache'});
  if(!response.ok) throw Error('Could not load '+path+' (HTTP '+response.status+').');
  return response.text();
}
async function main() {
  const status=document.getElementById('data-status');
  try {
    if(location.protocol==='file:') throw Error('Serve this directory over HTTP (for example, python -m http.server) or use GitHub Pages.');
    if(typeof Plotly==='undefined') throw Error('Plotly could not load. Check your Internet connection.');
    const demo=new URLSearchParams(location.search).get('demo')==='1';
    const base=demo?'demo':'data';
    const [issueText,dependencyText]=await Promise.all([fetchText(base+'/issues.md'),fetchText(base+'/dependencies.md')]);
    const issues=classifyIssues(parseIssues(issueText),parseDependencies(dependencyText),octants);
    renderLegend(); renderTable(issues);
    if(demo) {
      document.querySelector('h1').textContent='Bagraph · Backlog Demo';
      document.title='Backlog Demo · Bakai';
      document.getElementById('issue-source').href='demo/issues.md';
      document.getElementById('dependency-source').href='demo/dependencies.md';
      const [refinedIssues,refinedDependencies]=await Promise.all([fetchText('demo/refined/issues.md'),fetchText('demo/refined/dependencies.md')]);
      const refined=classifyIssues(parseIssues(refinedIssues),parseDependencies(refinedDependencies),octants);
      renderDemoAnalysis(issues,refined);
      renderRefinedPlan(issues,refined);
      document.getElementById('working-issues').hidden=true;
      const view=document.getElementById('demo-view');
      view.hidden=false;
      const refinedView=new URLSearchParams(location.search).get('view')==='refined';
      document.getElementById('backlog-view').value=refinedView?'refined':'original';
      document.getElementById('backlog-view').addEventListener('change',event=>{
        const url=new URL(location.href);
        if(event.target.value==='refined')url.searchParams.set('view','refined');
        else url.searchParams.delete('view');
        location.href=url.href;
      });
      if(refinedView) {
        await renderPlot(refined);
        status.textContent='Showing refined scenario · '+refined.length+' issues. BUG-05 and BUG-09 are deferrable, not excluded.';
        return;
      }
    }
    await renderPlot(issues);
    status.textContent='Loaded '+issues.length+(demo?' fictional demo issues.':' issues from Markdown.');
  } catch(error) {
    status.textContent='Bagraph: '+error.message;
    status.setAttribute('role','alert');
  }
}
if(typeof document!=='undefined') main();
if(typeof module!=='undefined') module.exports={parseIssues,parseDependencies,classifyIssues,octants,burdenScale,dependencyNetwork};
