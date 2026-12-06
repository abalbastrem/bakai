'use strict';

function proposedOrder(issues) {
  const remaining=new Map(issues.map(i=>[i.id,i])), done=new Set(), plan=[];
  while(remaining.size) {
    const ready=[...remaining.values()].filter(i=>i.depends.every(d=>done.has(d)));
    ready.sort((a,b)=>Number(b.impact>=6)-Number(a.impact>=6)||Number(b.ease>=6)-Number(a.ease>=6)||b.impact-a.impact||b.ease-a.ease||a.id.localeCompare(b.id));
    if(!ready.length)throw Error('No executable issue remains.');
    const i=ready[0],bits='1'+Number(i.impact>=6)+Number(i.ease>=6);
    plan.push({...i,executionBits:bits,position:plan.length+1});
    remaining.delete(i.id);done.add(i.id);
  }
  return plan;
}

function demoFindings(issues,plan) {
  const rank=new Map(plan.map(i=>[i.id,i.position]));
  const blocked=issues.filter(i=>!i.independent);
  const totalImpact=issues.reduce((s,i)=>s+i.impact,0);
  const blockedImpact=blocked.reduce((s,i)=>s+i.impact,0);
  const gems=issues.filter(i=>i.unlockCount>0).sort((a,b)=>b.unlockPower-a.unlockPower||a.id.localeCompare(b.id));
  const trapped=gems.filter(i=>!i.independent).sort((a,b)=>b.unlockPower-a.unlockPower||b.dependencyBurden-a.dependencyBurden);
  const containment=issues.filter(i=>(i.independent&&i.ease<6&&i.unlockPower>0)||(i.impact>=6&&(!i.independent||i.ease<6)));
  const redundant=[];
  for(const i of issues) for(const d of i.depends) {
    const others=i.depends.filter(p=>p!==d);
    const upstream=new Set(others), pending=[...others];
    while(pending.length)for(const p of issues.find(j=>j.id===pending.pop())?.depends||[])if(!upstream.has(p)){upstream.add(p);pending.push(p);}
    if(upstream.has(d))redundant.push([d,i.id]);
  }
  return {blocked,blockedImpact,totalImpact,gems,trapped,containment,redundant,rank};
}


function categoryDistribution(issues) {
  return Object.keys(octants).sort((a,b)=>b.localeCompare(a)).map(bits=>({
    bits, ...octants[bits], count:issues.filter(i=>i.bits===bits).length,
    cost:issues.filter(i=>i.bits===bits).reduce((sum,i)=>sum+11-i.ease,0)
  }));
}
function distributionMarkup(issues,label) {
  const categories=categoryDistribution(issues);
  return '<div class="distribution-label">'+escapeHtml(label)+' · '+issues.length+' issues</div>'+
    '<div class="category-bar" role="img" aria-label="'+escapeHtml(categories.map(c=>c.element+' '+c.count).join(', '))+'">'+
    categories.filter(c=>c.count).map(c=>'<div style="flex:'+c.count+';background:'+c.color+';border-color:'+c.edge+';color:'+(['110','010','000'].includes(c.bits)?'#fff':'#172033')+'" title="'+c.element+': '+c.count+'">'+c.count+'</div>').join('')+'</div>'+
    '<div class="category-counts">'+categories.filter(c=>c.count).map(c=>'<span><i style="background:'+c.color+';border-color:'+c.edge+'"></i>'+c.element+' '+c.count+'</span>').join('')+'</div>';
}
function costDistributionMarkup(issues,label,maxCost) {
  const categories=categoryDistribution(issues), total=categories.reduce((s,c)=>s+c.cost,0);
  return '<div class="distribution-label">'+escapeHtml(label)+' · '+total+' Cost points</div>'+
    '<div class="cost-track"><div class="category-bar" style="width:'+(100*total/Math.max(1,maxCost))+'%" role="img" aria-label="'+escapeHtml(categories.map(c=>c.element+' '+c.cost+' Cost points').join(', '))+'">'+
    categories.filter(c=>c.cost).map(c=>'<div style="flex:'+c.cost+';background:'+c.color+';border-color:'+c.edge+';color:'+(['110','010','000'].includes(c.bits)?'#fff':'#172033')+'" title="'+c.element+': '+c.cost+' Cost points">'+c.cost+'</div>').join('')+'</div></div>'+
    '<div class="category-counts">'+categories.filter(c=>c.cost).map(c=>'<span><i style="background:'+c.color+';border-color:'+c.edge+'"></i>'+c.element+' '+c.cost+'</span>').join('')+'</div>';
}
function gemIcon(issue) {
  const radius=issue.markerSize/2;
  return '<svg class="diagnostic-gem" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 '+(32-radius)+' L'+(32+radius)+' 32 L32 '+(32+radius)+' L'+(32-radius)+' 32 Z" fill="'+issue.color+'" stroke="#111827" stroke-width="2"/></svg>';
}
function renderGemAnalysis(issues,refined) {
  const gems=issues.filter(i=>i.unlockCount>0).sort((a,b)=>b.unlockPower-a.unlockPower||a.id.localeCompare(b.id));
  const esc=escapeHtml;
  document.getElementById('gem-analysis').innerHTML=gems.map(i=>
    '<div class="gem-row">'+gemIcon(i)+'<div><strong>'+esc(i.id)+' · '+i.element+'</strong><div>'+esc(i.title)+'</div><div class="small">Unlocking Power: '+i.unlockPower+' · Cost: '+(11-i.ease)+' · Dependency Burden: '+i.dependencyBurden+'</div><div class="small">'+(!i.independent?'Trapped enabling value — inspect upstream barriers.':i.ease<6&&i.impact>=6?'Costly enabling work — investigate earlier access to downstream value.':'Review downstream benefit against effort.')+'</div></div></div>'
  ).join('');
  const original=issues.find(i=>i.id==='BUG-03'), oldWater=issues.find(i=>i.id==='BUG-06');
  const mitigation=refined.find(i=>i.id==='BUG-03A'), newWater=refined.find(i=>i.id==='BUG-06');
  const node=i=>'<div class="gem-node">'+gemIcon(i)+'<strong>'+esc(i.id)+' · '+i.element+'</strong><span>Power '+i.unlockPower+' · Burden '+i.dependencyBurden+'</span><span>Own Cost '+(11-i.ease)+'</span></div>';
  if(original&&oldWater&&mitigation&&newWater) {
    document.getElementById('gem-transformation').innerHTML='<div class="gem-comparison"><div><h4>Original</h4>'+node(original)+'<div class="gem-connector"></div>'+node(oldWater)+'</div><div><h4>Refined</h4>'+node(mitigation)+'<div class="gem-connector"></div>'+node(newWater)+'</div></div><p class="small">Selected prerequisite path, not the complete network. BUG-06 remains a Water Gem initially, but its Dependency Burden falls from '+oldWater.dependencyBurden+' to '+newWater.dependencyBurden+'. It becomes Heaven after its new prerequisite is resolved. Gem sizes use the Bagraph marker-size rule; split outcome scores are illustrative, so total Unlocking Power is not directly comparable as realized value.</p>';
  }
}

function renderDemoAnalysis(issues,refined) {
  const plan=proposedOrder(issues), f=demoFindings(issues,plan), esc=escapeHtml;
  const section=document.getElementById('demo-analysis');
  section.hidden=false;
  const byId=new Map(issues.map(i=>[i.id,i]));
  const category=bits=>renderTrigram(bits)+' '+octants[bits].element;
  document.getElementById('demo-plan').innerHTML=plan.map(i=>'<tr><td>'+i.position+'</td><td><strong>'+esc(i.id)+'</strong><br>'+esc(i.title)+'</td><td>'+category(i.bits)+'</td><td>'+category(i.executionBits)+'</td><td>'+i.impact+'</td><td>'+i.ease+'</td><td>'+esc(i.depends.join(', ')||'—')+'</td></tr>').join('');
  const heaven=issues.filter(i=>i.bits==='111').length;
  const largest=f.gems[0], trapped=f.trapped[0];
  const blockedPercent=Math.round(100*f.blockedImpact/f.totalImpact);
  document.getElementById('initial-distribution').innerHTML=distributionMarkup(issues,'Original Backlog');
  const initialCost=issues.reduce((s,i)=>s+11-i.ease,0);
  document.getElementById('initial-cost').innerHTML=costDistributionMarkup(issues,'Original Backlog',initialCost)+'<p class="small">Total estimated Cost: '+initialCost+' points · Average: '+(initialCost/issues.length).toFixed(1)+' points per issue.</p>';
  document.getElementById('initial-assessment').textContent=
    'The baseline contains '+heaven+' Heaven issues ('+Math.round(100*heaven/issues.length)+'%), offering readily accessible high-value improvements. A large '+largest.element+' Gem ('+largest.id+') is a major bottleneck, while another valuable Gem remains trapped in '+trapped.element+' ('+trapped.id+'); '+blockedPercent+'% of total Impact is currently blocked. At the lower end of the proposed order, the Fog–Swamp chain requires 17 estimated Cost points for only 5 Impact points.';
  renderGemAnalysis(issues,refined);
  const metric=(value,label)=>'<div class="demo-metric"><strong>'+value+'</strong><span>'+label+'</span></div>';
  document.getElementById('demo-metrics').innerHTML=metric(issues.length,'Issues')+metric(issues.length-f.blocked.length,'Ready now')+metric(Math.round(100*f.blockedImpact/f.totalImpact)+'%','Blocked impact')+metric(f.gems.length,'Gems');
  const label=i=>'<strong>'+esc(i.id)+' · '+esc(i.title)+'</strong> <span class="small">('+i.element+' · plan #'+f.rank.get(i.id)+')</span>';
  const list=items=>items.length?'<ul>'+items.map(x=>'<li>'+x+'</li>').join('')+'</ul>':'<p class="small">None detected.</p>';
  const top=f.gems[0];
  const lowChain=issues.filter(i=>i.impact<6&&i.ease<6&&i.unlockCount>0).map(i=>{
    const descendants=dependencyNetwork(issues,i.id).downstream.nodes.map(id=>byId.get(id));
    if(descendants.some(d=>d.impact>=6))return null;
    const chain=[i,...descendants], cost=chain.reduce((s,j)=>s+11-j.ease,0), impact=chain.reduce((s,j)=>s+j.impact,0);
    return label(i)+' — with '+esc(descendants.map(j=>j.id).join(', '))+': combined Cost '+cost+', Impact '+impact+'. Review whether this work is worth doing; check for external obligations.';
  }).filter(Boolean);
  document.getElementById('demo-diagnosis').innerHTML=
    '<h3>Containment Opportunities</h3><p class="small">Investigate smaller interventions; splitting is not automatic.</p>'+
    list(f.containment.map(i=>label(i)+' — '+(i.independent&&i.ease<6&&i.unlockPower>0?'Dependency-driven: look for a smaller change that satisfies prerequisites earlier. ':'')+(i.impact>=6&&(!i.independent||i.ease<6)?'Impact-driven: investigate a temporary mitigation of harm. ':'')+'Burden '+i.dependencyBurden+' · Unlocking Power '+i.unlockPower+'.'))+
    '<h3>Structural Warnings</h3>'+
    (top?'<p>'+label(top)+' reaches '+top.unlockCount+' downstream issues, representing '+top.unlockPower+' of '+f.blockedImpact+' currently blocked Impact points. This is potential value, not immediate unblocking.</p>':'')+
    list(f.trapped.map(i=>label(i)+' — blocked enabling value: Burden '+i.dependencyBurden+', Unlocking Power '+i.unlockPower+'. Inspect its upstream network for avoidable coupling or decomposition opportunities.'))+
    (f.redundant.length?'<p>Transitively redundant ordering edges: '+esc(f.redundant.map(e=>e.join(' → ')).join(', '))+'. Verify their functional meaning before removing any edge.</p>':'')+
    '<p class="small">Graph patterns are signals for investigation, not proof of architectural defects.</p>'+
    '<h3>Priority Reconsiderations</h3>'+
    (top?'<p>Review whether '+esc(top.id)+' should move earlier than some ready high-value work, given its downstream potential. The baseline intentionally prioritizes direct value.</p>':'')+
    list(lowChain)+
    '<h3>Example engineering questions</h3><ul><li>BUG-03: could a targeted database contention mitigation unblock BUG-06 without a complete fix?</li><li>BUG-06: can its prerequisite be satisfied through a smaller intervention?</li><li>BUG-07: could a temporary safeguard prevent data loss before the root cause is fixed?</li></ul><p class="small">These are fictional teaching prompts, not verified technical remedies. The scenario below assumes the interventions are accepted.</p>';
}

function renderRefinedPlan(original,refined) {
  const baseline=proposedOrder(original), plan=proposedOrder(refined), esc=escapeHtml;
  const rank=new Map(baseline.map(i=>[i.id,i.position]));
  const category=bits=>renderTrigram(bits)+' '+octants[bits].element;
  document.getElementById('refined-plan').innerHTML=plan.map(i=>{
    const old=rank.get(i.id);
    const change=old===undefined?'Split':old>i.position?'Earlier by '+(old-i.position):old<i.position?'Later by '+(i.position-old):'Unchanged';
    return '<tr><td>'+i.position+'</td><td><strong>'+esc(i.id)+'</strong><br>'+esc(i.title)+'</td><td>'+category(i.bits)+'</td><td>'+category(i.executionBits)+'</td><td>'+i.impact+'</td><td>'+i.ease+'</td><td>'+esc(i.depends.join(', ')||'—')+'</td><td>'+change+'</td></tr>';
  }).join('');
  const costBefore=original.reduce((s,i)=>s+11-i.ease,0), costAfter=refined.reduce((s,i)=>s+11-i.ease,0);
  const cumulativeCost=(p,id)=>p.slice(0,p.findIndex(i=>i.id===id)+1).reduce((s,i)=>s+11-i.ease,0);
  const before=cumulativeCost(baseline,'BUG-06'), after=cumulativeCost(plan,'BUG-06');
  const hBefore=original.filter(i=>i.bits==='111').length,hAfter=refined.filter(i=>i.bits==='111').length;
  const hardBefore=original.filter(i=>['100','000'].includes(i.bits)).length,hardAfter=refined.filter(i=>['100','000'].includes(i.bits)).length;
  const oldWater=original.find(i=>i.id==='BUG-06'),newWater=refined.find(i=>i.id==='BUG-06');
  document.getElementById('refined-distribution').innerHTML=distributionMarkup(original,'Original Backlog')+distributionMarkup(refined,'Refined Backlog');
  const maxCost=Math.max(costBefore,costAfter);
  const deferredIds=['BUG-05','BUG-09'];
  const deferredCost=original.filter(i=>deferredIds.includes(i.id)).reduce((s,i)=>s+11-i.ease,0);
  const scenarioDelta=costAfter-(costBefore-deferredCost);
  const signed=n=>n>0?'+'+n:String(n);
  const percent=100*(costAfter-costBefore)/costBefore;
  document.getElementById('cost-comparison').innerHTML=
    '<div class="demo-metrics"><div class="demo-metric"><strong>'+costBefore+' → '+costAfter+'</strong><span>Active Cost points ('+signed(Number(percent.toFixed(1)))+'%)</span></div><div class="demo-metric"><strong>'+(costBefore/original.length).toFixed(1)+' → '+(costAfter/refined.length).toFixed(1)+'</strong><span>Average Cost per issue</span></div></div>'+
    costDistributionMarkup(original,'Original Backlog',maxCost)+costDistributionMarkup(refined,'Refined Backlog',maxCost)+
    '<table class="cost-breakdown"><tbody><tr><td>Original active Cost</td><td>'+costBefore+'</td></tr><tr><td>Deferred low-return work (BUG-05, BUG-09)</td><td>'+signed(-deferredCost)+'</td></tr><tr><td>Net additional effort from containment and revised scope</td><td>'+signed(scenarioDelta)+'</td></tr><tr><td><strong>Refined active Cost</strong></td><td><strong>'+costAfter+'</strong></td></tr></tbody></table>'+
    '<p class="small">Cost = 11 − Ease. Both bars share the same scale. Cost scores are illustrative additive estimates, not measured hours or monetary savings. Deferred issues remain unresolved; their effort is excluded from the active plan, not eliminated.</p>';
  document.getElementById('expected-improvement').textContent=
    'Heaven increases from '+hBefore+' to '+hAfter+' issues ('+Math.round(100*hBefore/original.length)+'% to '+Math.round(100*hAfter/refined.length)+'%), while Fog and Swamp fall from '+hardBefore+' to '+hardAfter+' in the active backlog. The main enabling Fire Gem is split, with an independent Heaven Gem providing earlier access to BUG-06: its Water Gem burden falls from '+oldWater.dependencyBurden+' to '+newWater.dependencyBurden+'. The data-loss safeguard is available at step '+plan.find(i=>i.id==='BUG-07A').position+', and payment idempotency is completed after '+after+' rather than '+before+' cumulative estimated Cost points; active scope changes from '+costBefore+' to '+costAfter+' Cost points, including containment effort and deferred work. These are illustrative scenario estimates, not measured savings.';
}
