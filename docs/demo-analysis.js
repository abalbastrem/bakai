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

function renderDemoAnalysis(issues,refined) {
  const plan=proposedOrder(issues), f=demoFindings(issues,plan), esc=escapeHtml;
  const section=document.getElementById('demo-analysis');
  section.hidden=false;
  const byId=new Map(issues.map(i=>[i.id,i]));
  const category=bits=>renderTrigram(bits)+' '+octants[bits].element;
  document.getElementById('demo-plan').innerHTML=plan.map(i=>'<tr><td>'+i.position+'</td><td><strong>'+esc(i.id)+'</strong><br>'+esc(i.title)+'</td><td>'+category(i.bits)+'</td><td>'+category(i.executionBits)+'</td><td>'+i.impact+'</td><td>'+i.ease+'</td><td>'+esc(i.depends.join(', ')||'—')+'</td></tr>').join('');
  const readyHigh=issues.filter(i=>i.independent&&i.impact>=6).length;
  const largest=f.gems[0];
  document.getElementById('initial-assessment').textContent=
    'The baseline contains '+readyHigh+' ready high-impact issues. '+f.blockedImpact+' of '+f.totalImpact+' Impact points are currently blocked'+(largest?', with '+largest.id+' reaching '+largest.unlockPower+' downstream Impact points.':'.')+' The low-value BUG-05 / BUG-09 chain also requires 17 estimated Cost points for 5 Impact points.';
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
  document.getElementById('expected-improvement').textContent=
    'The temporary data-loss safeguard is available at step '+plan.find(i=>i.id==='BUG-07A').position+', rather than waiting for the definitive fix. Payment idempotency is completed after '+after+' cumulative estimated Cost points instead of '+before+', without waiting for the full database fix. Active scope falls from '+costBefore+' to '+costAfter+' estimated Cost points, including deferred work and the added containment effort; this is a scenario comparison, not a measured saving.';
}
