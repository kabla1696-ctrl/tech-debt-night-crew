# Code Coverage (measured 2026-12-17)

Measured on PR #2 branch `fix/coverage-sonar-reporter` (Tirion session
sess_1ef5718ff2dd8ba5), before merge:

- Tests: **33/33 pass**
- All-files line coverage: **93.76%** (branch 81.95%, functions 96.58%)
- `src/sonar.js`: **100% lines**
- `src/reporter.js`: **100% lines**
- Before this PR: 25/25 tests, 89.33% all-files lines, sonar.js 52.56%

Reproduce after PR #2 merges:

```bash
npm run test:coverage
```
