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
function categorySegment(c,value,unit,optional=false) {
  const title=c.element+': '+value+' '+unit+(optional?' (deferrable)':'');
  return '<div class="'+(optional?'deferrable-segment':'')+'" style="flex:'+value+';background-color:'+c.color+';border-color:'+c.edge+';color:'+(['110','010','000'].includes(c.bits)?'#fff':'#172033')+'" title="'+escapeHtml(title)+'"><span>'+value+'</span></div>';
}
const demoDeferrableIds=new Set(['BUG-05','BUG-09']);
function distributionMarkup(issues,label,deferrable=[],maxCount=issues.length) {
  const ids=new Set(deferrable.map(i=>i.id));
  const required=categoryDistribution(issues.filter(i=>!ids.has(i.id))), optional=categoryDistribution(deferrable);
  const segments=(items,flag)=>items.filter(c=>c.count).map(c=>categorySegment(c,c.count,'issues',flag)).join('');
  return '<div class="distribution-label">'+escapeHtml(label)+' · '+issues.length+' issues</div>'+
    '<div class="cost-track"><div class="category-bar" style="width:'+(100*issues.length/Math.max(1,maxCount))+'%" role="img" aria-label="'+escapeHtml(required.map(c=>c.element+' '+c.count).concat(optional.filter(c=>c.count).map(c=>c.element+' '+c.count+' deferrable')).join(', '))+'">'+
    segments(required,false)+segments(optional,true)+'</div></div>';
}
function costDistributionMarkup(issues,label,maxCost,deferrable=[]) {
  const ids=new Set(deferrable.map(i=>i.id));
  const categories=categoryDistribution(issues.filter(i=>!ids.has(i.id))), optional=categoryDistribution(deferrable);
  const active=categories.reduce((s,c)=>s+c.cost,0), deferred=optional.reduce((s,c)=>s+c.cost,0), total=active+deferred;
  const segments=(items,flag)=>items.filter(c=>c.cost).map(c=>categorySegment(c,c.cost,'Cost points',flag)).join('');
  return '<div class="distribution-label">'+escapeHtml(label)+' · '+total+' Cost points</div>'+
    '<div class="cost-track"><div class="category-bar" style="width:'+(100*total/Math.max(1,maxCost))+'%" role="img" aria-label="'+escapeHtml(categories.map(c=>c.element+' '+c.cost+' non-deferrable Cost points').concat(optional.filter(c=>c.cost).map(c=>c.element+' '+c.cost+' deferrable Cost points')).join(', '))+'">'+
    segments(categories,false)+segments(optional,true)+'</div></div>'+
    (deferred?'<div class="scope-labels" style="width:'+(100*total/Math.max(1,maxCost))+'%"><span style="flex:'+active+'">'+active+' · Recommended scope</span><span style="flex:'+deferred+'">'+deferred+' · Deferrable</span></div>':'');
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
  renderBacklogTransformation(issues,refined);
}

function transformationIcon(i) {
  if(i.unlockCount>0)return gemIcon(i);
  const style=orbStyles[i.bits];
  return '<svg class="diagnostic-gem" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="'+i.markerSize/2+'" fill="'+style.fill+'" stroke="'+style.edge+'" stroke-width="2"/></svg>';
}
function transformationNode(i,role) {
  return '<div class="gem-node">'+transformationIcon(i)+'<strong>'+escapeHtml(i.id)+' · '+escapeHtml(i.element)+' '+(i.unlockCount>0?'Gem':'Orb')+'</strong><span>'+escapeHtml(role)+'</span><span>Cost '+(11-i.ease)+' · Power '+i.unlockPower+' · Burden '+i.dependencyBurden+'</span></div>';
}
function renderBacklogTransformation(original,refined) {
  const splits=[
    {id:'BUG-03',parts:[['BUG-03A','Containment'],['BUG-03B','Root fix']],note:'The containment takes over the prerequisite for payment idempotency; the definitive database fix still enables the definitive data-loss fix.'},
    {id:'BUG-07',parts:[['BUG-07A','Temporary safeguard'],['BUG-07B','Definitive fix']],note:'The independent safeguard becomes a Gem because it is a prerequisite of the definitive fix, which remains an Orb.'}
  ];
  document.getElementById('split-transformation').innerHTML=splits.map(s=>{
    const parent=original.find(i=>i.id===s.id), parts=s.parts.map(([id,role])=>[refined.find(i=>i.id===id),role]);
    if(!parent||parts.some(([i])=>!i))return '';
    return '<div class="split-example"><div class="split-parent">'+transformationNode(parent,'Original issue')+'</div><div class="split-branch" aria-hidden="true"></div><div class="split-children">'+parts.map(([i,role])=>transformationNode(i,role)).join('')+'</div><p class="small">'+escapeHtml(s.note)+'</p></div>';
  }).join('');
  const oldWater=original.find(i=>i.id==='BUG-06'),newWater=refined.find(i=>i.id==='BUG-06');
  const oldPrerequisite=original.find(i=>i.id==='BUG-03'),newPrerequisite=refined.find(i=>i.id==='BUG-03A');
  if(oldWater&&newWater&&oldPrerequisite&&newPrerequisite) {
    document.getElementById('gem-transformation').innerHTML='<div class="gem-comparison"><div><h4>Original</h4>'+transformationNode(oldPrerequisite,'Prerequisite')+'<div class="gem-connector"></div>'+transformationNode(oldWater,'Payment idempotency')+'</div><div><h4>Refined</h4>'+transformationNode(newPrerequisite,'Prerequisite')+'<div class="gem-connector"></div>'+transformationNode(newWater,'Payment idempotency')+'</div></div><p class="small">BUG-06 remains a Water Gem initially, retaining Unlocking Power '+newWater.unlockPower+' while its Dependency Burden falls from '+oldWater.dependencyBurden+' to '+newWater.dependencyBurden+'. It becomes Heaven after its new prerequisite is resolved. This is a selected dependency path, not the full network.</p>';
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
  document.getElementById('initial-cost').innerHTML=costDistributionMarkup(issues,'Original Backlog',initialCost);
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

function renderDeferralOpportunities(issues) {
  const details={
    'BUG-05': {
      purpose:'Rewrites the legacy export implementation and enables the subsequent report migration.',
      tradeoff:'The legacy implementation remains in place, retaining its existing maintenance burden and blocking BUG-09.'
    },
    'BUG-09': {
      purpose:'Migrates obsolete reports to a newer implementation.',
      tradeoff:'Obsolete reports remain on the legacy system, postponing the associated modernization benefits.'
    }
  };
  const esc=escapeHtml;
  const totalCost=issues.reduce((s,i)=>s+11-i.ease,0);
  const totalImpact=issues.reduce((s,i)=>s+i.impact,0);
  document.getElementById('deferral-opportunities').innerHTML=issues.map(i=>{
    const d=details[i.id];
    const icon=i.unlockCount>0?gemIcon(i):'<svg class="diagnostic-gem" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="9" fill="#79B846" stroke="#C1E68B" stroke-width="2"/></svg>';
    return '<div class="gem-row deferral-row">'+icon+'<div><strong>'+esc(i.id)+' · '+esc(i.title)+'</strong><div class="small">'+esc(i.element)+' · Impact '+i.impact+' · Cost '+(11-i.ease)+' · '+(i.unlockCount>0?'Unlocking Power '+i.unlockPower:'Dependency Burden '+i.dependencyBurden)+'</div><p>'+esc(d.purpose)+'</p><p><strong>Deferral trade-off:</strong> '+esc(d.tradeoff)+'</p></div></div>';
  }).join('')+
  '<p><strong>Combined trade-off:</strong> '+totalCost+' Cost points deferred in exchange for postponing '+totalImpact+' Impact points. Consider deferring the chain together unless maintenance, compatibility or business requirements justify its completion. Both issues remain in the refined execution order until the developer decides otherwise.</p>'+
  '<p class="small">Functional consequences are illustrative assumptions based on the fictional issue titles, not verified system behavior.</p>';
}

function renderRefinedPlan(original,refined) {
  const baseline=proposedOrder(original), plan=proposedOrder(refined), esc=escapeHtml;
  const rank=new Map(baseline.map(i=>[i.id,i.position]));
  const category=bits=>renderTrigram(bits)+' '+octants[bits].element;
  document.getElementById('refined-plan').innerHTML=plan.map(i=>{
    const old=rank.get(i.id);
    const deferrable=demoDeferrableIds.has(i.id);
    const change=old===undefined?'Split':old>i.position?'Earlier by '+(old-i.position):old<i.position?'Later by '+(i.position-old):'Unchanged';
    return '<tr><td>'+i.position+'</td><td><strong>'+esc(i.id)+'</strong><br>'+esc(i.title)+(deferrable?'<br><span class="small deferrable-label">Deferrable</span>':'')+'</td><td>'+category(i.bits)+'</td><td>'+category(i.executionBits)+'</td><td>'+i.impact+'</td><td>'+i.ease+'</td><td>'+esc(i.depends.join(', ')||'—')+'</td><td>'+change+'</td></tr>';
  }).join('');
  const costBefore=original.reduce((s,i)=>s+11-i.ease,0), costAfter=refined.reduce((s,i)=>s+11-i.ease,0);
  const cumulativeCost=(p,id)=>p.slice(0,p.findIndex(i=>i.id===id)+1).reduce((s,i)=>s+11-i.ease,0);
  const before=cumulativeCost(baseline,'BUG-06'), after=cumulativeCost(plan,'BUG-06');
  const deferrable=refined.filter(i=>demoDeferrableIds.has(i.id));
  renderDeferralOpportunities(deferrable);
  document.getElementById('refined-distribution').innerHTML=distributionMarkup(original,'Original Backlog',[],Math.max(original.length,refined.length))+distributionMarkup(refined,'Refined Backlog',deferrable,Math.max(original.length,refined.length));
  const fullCost=costAfter;
  const scenarioDelta=fullCost-costBefore;
  const maxCost=Math.max(costBefore,fullCost);
  document.getElementById('cost-comparison').innerHTML=
    costDistributionMarkup(original,'Original Backlog',maxCost)+costDistributionMarkup(refined,'Refined Backlog',maxCost,deferrable)+
    '<p class="small">Hatched segments indicate work recommended for optional deferral; all issues remain in the full plan. Both bars share the same scale. Cost = 11 − Ease; scores are illustrative estimates, not measured hours.</p>';
  document.getElementById('expected-improvement').textContent=
    'The refined full plan offers a higher proportion of Heaven issues and makes valuable Gems more accessible. Containment adds '+scenarioDelta+' Cost points to the full scope, but enables earlier value delivery and risk mitigation: payment idempotency is reached after '+after+' rather than '+before+' cumulative Cost points. The Fog and Swamp work remains in the proposed order; its deferral is optional and subject to the developer’s decision.';
}
