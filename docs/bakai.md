# Bakai · 八解

![Bakai category octagon](./bakai-octagon.svg)

![Bakai category reference](./bakai-category-reference.svg)

[Bagraph — interactive 3D visualization](./bagraph.html)

## Dimensions (IIE bit order)
- Independence
- Impact
- Ease

## Category descriptions

| IIE | Element | Category | Description |
|---|---|---|---|
| 111 | Heaven | Major Wins | High-value improvements that can be delivered quickly and independently. *Thou art blessed.* |
| 110 | Fire | Major Fixes | High-impact issues that demand substantial effort but can be tackled immediately. *Fire must be extinguished.* |
| 101 | Lightning | Quick Fixes | Minor improvements that can be delivered with little effort and no blockers. *Strike while you can.* |
| 100 | Fog | Hidden Potential | Effort-intensive work with limited direct value, unless it unlocks meaningful downstream improvements. *May conceal hidden gems.* |
| 011 | Water | Stagnant Potential | High-value, low-effort opportunities waiting for their prerequisites to be resolved. *Water must flow.* |
| 010 | Mountain | Distant Peaks | High-value challenges that require both substantial effort and the resolution of dependencies. *The summit awaits.* |
| 001 | Earth | Deferred Polish | Minor, inexpensive improvements that must wait until their blockers are resolved. *Let the dust settle.* |
| 000 | Swamp | Costly Quagmires | Low-value, effort-intensive issues burdened by dependencies, rarely worth prioritizing. *No one likes it here.* |

## Point semantics in the interactive chart
- **Orb (circle)**: issue with no downstream issues to unlock; fixed marker size.
- **Gem (diamond)**: issue that unlocks downstream work; marker size grows as `9 + 4 × sqrt(Unlocking Power)`, without a fixed cap.
- Gems demand attention, not necessarily priority. Orbs can deliver substantial direct value.

## Notes
- Bit order and trigram order: top = Independence, middle = Impact, bottom = Ease.
- High Impact if score ≥ 6.
- High Ease if score ≥ 6, where Ease = 11 − Cost.
- Independent means no unresolved prerequisites.

- Plot geometry: integer scores 1–10, displayed from 0.5 to 10.5; split at 5.5 for equal octants.
- Mountain: `#874018`; Earth: `#c26d1f`.

## Bagraph reference implementation

The two sources of truth for the example dataset are [issues.md](./data/issues.md) and [dependencies.md](./data/dependencies.md). Issues specify Impact and Ease on the integer scale 1–10. The Mermaid graph uses arrows from unresolved prerequisites to their dependents. Independence is derived from the absence of incoming edges.

Unlocking Power is the sum of the Impact scores of all distinct reachable downstream issues, including indirect descendants. This is a potential benefit rather than a guarantee that completing one prerequisite will immediately unblock every descendant. The dependency graph must be acyclic.

### Dependency Burden

Dependency Burden B(i) is the sum of Cost(j) = 11 − Ease(j) for every distinct unresolved ancestor j of issue i, including direct and indirect prerequisites. Shared ancestors count once per issue. B = 0 means Independent; B > 0 means Dependent. The eight IIE categories remain unchanged.

Bagraph places independent issues at z = 1 and dependent issues in the lower half, using z = 0.5 × (1 − ln(1+B)/ln(1+M)), where M is the maximum burden rounded up to a multiple of ten (minimum 10). Axis labels show actual burden values. The scale adapts to the dataset, so absolute vertical positions should not be compared across snapshots without accounting for M. Burden estimates cumulative prerequisite cost, not elapsed time or critical-path duration. Both summed metrics assume comparable, additive scores; they are relative estimates, not measured hours or monetary value.

### Interactive dependency network

Click an issue in Bagraph to inspect its real upstream and downstream edges, including indirect prerequisites and dependents. Purple lines represent upstream dependencies; teal lines represent downstream dependencies. Unrelated markers are muted. The right-hand inspector lists the selected issue's metrics and direct and transitive relationships. Click the issue again or use Clear to reset. Octants are not interactive. Hovering does not display tooltips or highlight categories.

### Structural diagnosis

The [Backlog Demo](./bagraph.html?demo=1) illustrates a four-stage workflow: Classification → Proposed Order → Structural Diagnosis → Refined Plan. The baseline simulates completion of ready issues in category order, breaking ties by Impact, Ease and ID. Diagnosis reviews blocked enabling value across all categories, potential containment interventions, structural warnings and priority reconsiderations. Findings are invitations to investigate, not automatic changes to dependencies or the plan. The demo has separate Markdown inputs in `demo/`; the working backlog remains unchanged. The hypothetical refined dataset in `demo/refined/` models accepted containment splits and deferrable work. Both execution orders are computed with the same baseline rule; the view selector compares their graphs. Scores are illustrative and split Impact scores must not be interpreted as additive realized benefits.

Bakai supports classification, prioritization and structural diagnosis. Gem size represents downstream potential; depth represents the upstream barrier. Large deep gems warrant investigation for excessive coupling, long prerequisite chains, cross-team bottlenecks or poor work decomposition. These are signals, not proof of architectural defects. Removing dependencies or splitting work can make value more accessible; a large gem does not automatically outrank a high-impact orb. Recompute both metrics after changes to the graph.

Bagraph computes these metrics and the octant from the Markdown data at page load. The issue table and point markers are generated from the same computed records. The two static SVGs illustrate the method and its category definitions, not a particular issue dataset.

## Containment Splitting

Containment Splitting is the decomposition of an issue into a short-term containment or workaround and a long-term root cause fix. Its purpose is to deliver useful results sooner without requiring the full resolution upfront.

### Dependency-driven Splitting

**Candidates:** independent issues with Low Ease and positive Unlocking Power.

- **Fire (110) — Major Fixes**
- **Fog (100) — Hidden Potential**

The goal is to unblock downstream work through a smaller, easier intervention. The original issue's own Impact does not determine eligibility. A split is useful only if containment actually removes or satisfies a dependency earlier than the full fix would.

### Impact-driven Splitting

**Candidates:** High Impact issues that have Low Ease or are Dependent.

- **Fire (110) — Major Fixes**
- **Water (011) — Stagnant Potential**
- **Mountain (010) — Distant Peaks**

The goal is to mitigate harm while the definitive fix is difficult, time-consuming or blocked. Unlocking Power is not required. For example, temporarily disabling an affected production operation may reduce harm before the underlying defect can be fixed.

### Candidate matrix

| IIE | Element | Category | Dependency-driven | Impact-driven |
|---|---|---|---|---|
| 111 | Heaven | Major Wins | — | — |
| 110 | Fire | Major Fixes | If Unlocking Power > 0 | Yes |
| 101 | Lightning | Quick Fixes | — | — |
| 100 | Fog | Hidden Potential | If Unlocking Power > 0 | — |
| 011 | Water | Stagnant Potential | — | Yes |
| 010 | Mountain | Distant Peaks | — | Yes |
| 001 | Earth | Deferred Polish | — | — |
| 000 | Swamp | Costly Quagmires | — | — |

Fire belongs naturally to both modalities. A single containment intervention may both mitigate harm and unblock downstream work. These are screening criteria, not mandatory splits or absolute exclusions.

### Reclassification after splitting

1. Identify a viable containment intervention and a definitive root cause fix.
2. Score each resulting issue independently on Impact, Ease and Independence. A rapid, independent containment intervention may move to Heaven or Lightning, depending on its own Impact.
3. Update dependency links to reflect which intervention actually satisfies each prerequisite. Retain dependencies on the root cause fix where containment is insufficient.
4. Recalculate Unlocking Power and Dependency Burden across the affected dependency graph, counting shared descendants and ancestors only once per issue.
5. Compare the benefit of earlier containment or unblocking against the additional effort and risk of maintaining a temporary solution. If splitting offers no meaningful benefit, retain the original issue.

Classification informs prioritization; actual execution order must respect unresolved prerequisites.
