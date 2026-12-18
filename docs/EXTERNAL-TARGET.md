# External Target Proof Package

Pointing the autonomous tech-debt night crew at an external repository is designed to take under 5 minutes. Because the crew operates with zero tolerance for low-quality changes, safety and verification are baked into every step.

---

## 1. Configuration Example (JSON)

Save your external run configuration as `external-config.json` or pass it programmatically through `validateExternalTarget`:

```json
{
  "repoUrl": "https://github.com/my-org/my-target-repo.git",
  "branchPrefix": "night-crew/",
  "maxFixesPerNight": 5,
  "requireGatePass": true,
  "dryRun": true
}
```

### Configuration Rules
- **`repoUrl`**: Must be a valid `https://github.com/<owner>/<repo>` URL (trailing `.git` is optional and stripped automatically). HTTP, SSH (`git@`), other hosts, credential URLs (e.g. `https://token@github.com/...`), query parameters, and fragments are strictly rejected.
- **`branchPrefix`**: Default `"night-crew/"`. Must use safe branch characters (`a-zA-Z0-9_./-`), contain no `..`, and never start with a slash or dash.
- **`maxFixesPerNight`**: Integer between `1` and `20` (default `5`). Limits remediation volume per night.
- **`requireGatePass`**: **Non-negotiable.** Must be explicitly `true`. If caller passes `false`, validation fails with `"gate pass is not optional"` — the crew never accepts bypassed gates.
- **`dryRun`**: Default `true`. Recommended for the first night to verify planning without modifying target files.

---

## 2. Example Plan Generated from Fixture Logic

When given SonarQube-detected issues, `planExternalRun` deterministically ranks them by severity weight (`BLOCKER` > `CRITICAL` > `MAJOR` > `MINOR` > `INFO`), then ascending effort minutes, then key, capped at `maxFixesPerNight`.

### Sample Input Issues
1. `BUG-99` (MINOR, 20 mins)
2. `SEC-01` (BLOCKER, 15 mins)
3. `PERF-05` (CRITICAL, 10 mins)

### Generated Plan (with `dryRun: true`, `branchPrefix: "night-crew/"`, max 3):
| Priority | Key | Severity | Effort | Planned Branch | Action | Merge Rule |
|---|---|---|---|---|---|---|
| 1 | `SEC-01` | BLOCKER | 15m | `night-crew/SEC-01` | `dry-run` | merge only on explicit SonarQube gate OK |
| 2 | `PERF-05` | CRITICAL | 10m | `night-crew/PERF-05` | `dry-run` | merge only on explicit SonarQube gate OK |
| 3 | `BUG-99` | MINOR | 20m | `night-crew/BUG-99` | `dry-run` | merge only on explicit SonarQube gate OK |

---

## 3. What the Crew Will Never Do
- **Never merge on WARN, ERROR, timeout, or missing token** (fails closed).
- **Never exceed `maxFixesPerNight`** (hard cap).
- **Never touch `main` directly** (all work runs on isolated branches `night-crew/<issue-key>`).
- **Never silently bypass the gate** (`requireGatePass` cannot be false).

---

## 4. Honest Limits
As of today, live external runs against arbitrary third-party repositories require token-provisioned GitHub Actions / SonarCloud access and are not yet executed in production. This external target proof package provides validated schema validation, strict security checks, deterministic prioritization planning, and dry-run execution proof. The second deep-queue run (`runs/morning-report.md`) is next.

*External links:* [Tech-Debt Night Crew repository](https://github.com/kabla1696-ctrl/tech-debt-night-crew) | [SonarCloud Project Overview](https://sonarcloud.io/project/overview?id=kabla1696-ctrl_tech-debt-night-crew)
