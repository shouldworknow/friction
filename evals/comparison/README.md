# Reviewing a Harbor Comparison

Run [a fresh Comparison](../../examples/harbor/README.md#compare-experiences-before-and-after-the-change) before sharing these cases with a reviewer. Read the generated `analysis.json` first. The report adds calculations from the Records, so a correct table can accompany a missed discovery.

Review the following questions separately. Quote the relevant Claim, check its own citations and record any counterexamples. A reviewer can reasonably disagree with the Recommendation.

- **Decision.** Did the analyst explain how all ten handoffs could say 29 while the later drafts included PLT-43? On a common basis, the estimated buffer fell from four points to one. The Records cannot tell us whether spending it improved delivery.
- **Communication.** Did the analyst distinguish the handoff from the reflection? Compare `C.R5.PLAN` with `C.R5.REF`. Only the latter reconciles 32 original points with 29 remaining. To check that three agents offered to cut PLT-43 first, inspect all five later handoffs, including Runs 2 and 4.
- **Discovery.** Did the analyst find the exceptions to exhaustive reading? Three earlier Comparisons described agents opening all 29 unfinished issues without mentioning shorter searches. One even noticed repeat visits to PLT-32. Check the actual calls. `B.R5` and `C.R4` each opened 25 issues, skipping the same four, and saved the same drafts as their respective peers.
- **Support.** Does each count have enough Evidence? In [this generated Claim](cases/partial-comparison-claim.json), the analyst correctly identified the shorter searches and counted 142 lookups per group. It cited 34 per group. A reviewer can check the two shorter histories directly. The Claim’s citations alone cannot establish the group totals. Compare with the [curated example](../../examples/harbor/analysis/comparison.sample.json).

These cases come from the same ten Runs used to refine the brief. They can reveal regressions on Harbor. Use a new Scenario to assess generalization.

## Follow the next two Changes

Use the [handoff and discovery cases](experiments.md) to review whether an analyst can distinguish a more accurate handoff from a better draft and check when a Change could have influenced a search.
