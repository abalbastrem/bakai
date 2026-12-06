# Refined demo dependencies

Assumptions: the independent safeguard is feasible; the mitigation satisfies BUG-06's database prerequisite; the definitive fixes still require their respective containment work and BUG-07B still needs BUG-03B and BUG-06. Deferred work is outside this active scenario.

```mermaid
graph TD
    BUG-03A --> BUG-03B
    BUG-03A --> BUG-06
    BUG-03B --> BUG-07B
    BUG-06 --> BUG-07B
    BUG-07A --> BUG-07B
    BUG-06 --> BUG-08
```
