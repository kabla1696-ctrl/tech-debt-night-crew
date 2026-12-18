# Playbook: Night 20->21 Dec Deep Queue Run

## 1. Objective & Why
During the first unattended run (night 19->20 Dec), cycles 2 through 17 processed an empty queue because no target technical debt issues were staged for the Scout and Fixer agents. 
The **Deep Queue Prep** populates `target-queue/` with 18 realistic SonarQube-detectable JavaScript issues across 6 core modules (`billing.js`, `inventory.js`, `notifications.js`, `reports.js`, `sessions.js`, `pricing.js`), ensuring the second unattended run (night 20->21 Dec) maintains continuous remediation cycles without empty stalls.

---

## 2. Generating the Queue
Generate the deep queue into the workspace target directory using the seed CLI:
```bash
node scripts/seed-deep-queue.mjs --write --force
```
To preview the manifest without writing to disk:
```bash
npm run seed:deep-queue
```

*Note on SonarQube CPD:* `scripts/seed-deep-queue.mjs` is excluded from copy-paste detection (`sonar.cpd.exclusions`) because its six target-module templates are intentionally similar seed code, while remaining fully analyzed for issues.

---

## 3. Gate-Check & Branch Integration
1. **Gate-Check First**: Before merging or enabling the queue on the main run branch, verify that quality gates pass on main.
2. **Sonar Exclusion Removal**: `target-queue/` is currently excluded from SonarQube analysis on `main`. For the night run branch, remove this exclusion so SonarQube surfaces the 18 planted issues for the Scout agent.
3. **Run Branch Verification**: Run a dry run or local verification to ensure the Scout successfully detects all 18 issues.

---

## 4. Execution Parameters for Night 20->21 Dec
- **Poll Interval**: 20–30 minutes between cycles.
- **Total Runtime**: 420 minutes (7 hours).
- **Expected Fixes**: Continuous remediation progressing from `DQ-01` through `DQ-18` (addressing `var`, loose equality `==`, and unused variables).
- **Morning Report v2**: Automated summary tracking cycle-by-cycle issue reduction, gate status, and agent receipt verification.

---

## 5. Fallback Strategy
If the SonarQube quality gate threatens to fail or block mainline progress during the run:
- **Queue Branch Isolation**: The crew works exclusively against the queue branch PR analysis.
- **Main Protection**: `main` remains pristine and clean, insulating production code from experimental queue failures.

---

*Note: This playbook covers queue preparation and operational protocols for the upcoming unattended run. As of preparation time, the second unattended run (night 20->21 Dec) has not yet occurred.*
