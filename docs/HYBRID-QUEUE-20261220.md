# Hybrid queue — night 20->21 Dec 2026 (second unattended run)

Seeded 20 Dec 2026 ~22:30 Dhaka. Main gate OK / 0 issues / tests 73/73 fresh-verified before seeding.
qs Sonar (kabla1696-ctrl_qs): 43 issues, gate NONE, only analysis 2026-12-18T01:47Z (8bbb8aa);
no rescan for merged b11e82c yet, so queue = 43 minus the 4 already-fixed lib/parse.js S7773 = 39.

- Lane A (~60%, external qs Sonar): S7773 lib/utils.js, test/parse.js, test/stringify.js, test/utils.js;
  S2310 lib/parse.js; S4036 benchmark/index.mjs; S7637 workflow SHA pinning; S3785 test/parse.js;
  S8564 package.json lockfile. Merge only after qs tests pass; qs gate is NONE (no rescan) — never claimed as gate PASS.
- Lane B (~25%, own repo real debt): Sonar issue pagination (ps=100 cap), Scout compound-effort parsing,
  Gatekeeper PR-gate wiring, config validation. Merge only on Sonar PR gate PASS.
- Lane C (~15%, planted reserve, honestly labelled): DQ-01..18 in target-queue/ (this branch only;
  main keeps the exclusion). Fixes land on this queue branch; main merge only if the PR gate passes.

Pace ~1 issue/25min, 420min window, max 1 Tirion call/issue (--max-model-requests 12),
quota error -> patrol wait + one retry, then needs-human. Target 12-15 merged, 2-4 refused/needs-human, 0 empty cycles.
