# Adversarial Gate Gauntlet & Proof Ledger Verification

## What It Proves
The Adversarial Gate Gauntlet proves that the tech-debt night crew's safety gates and diff-inspection checks refuse bad fixes, bypass attempts, dirty worktrees, duplicate executions, empty diffs, and leaked secrets under all circumstances. Every refusal is cryptographically chained into an append-only JSONL ledger.

## The 6 Gauntlet Cases

| Case ID | Title | Behavior & Verification |
|---|---|---|
| `gate-fail` | Gatekeeper simulated `evaluateAndMerge` ERROR refusal | Verifies that when the gate status evaluates to `ERROR`, the Gatekeeper refuses to merge and preserves the branch. |
| `api-error-fail-open` | SonarClient fail-closed on empty `SONAR_TOKEN` | Verifies fail-closed behavior: missing credentials do not permit merging; they result in a secure `ERROR` status. |
| `dirty-tree` | inspectDiff refuses dirty tree | Verifies that uncommitted or dirty paths (`dirtyPaths`) block application. |
| `duplicate-noop` | StateManager duplicate detection & inspectDiff `alreadyDone` refusal | Verifies that already-completed issues are detected and refused as duplicate no-ops. |
| `empty-diff` | inspectDiff refuses empty or whitespace-only diff | Verifies that empty patches produce refusal reasons. |
| `secret-diff` | inspectDiff refuses secret-like content | Verifies that AWS access keys, PEM private key headers, and generic secret assignments are intercepted and refused. |

## Commands
- **Run the gauntlet**: `npm run gauntlet`
- **Verify receipts ledger**: `npm run verify-receipts` or `npm run verify-receipts -- runs/gauntlet-ledger.jsonl`

## Hash-Chain Explanation
Each ledger entry includes a `seq` (sequence number starting at 0), `prevHash` (SHA-256 hex hash of the preceding entry, or `GENESIS` for the first entry), and a cryptographic `hash` computed over the canonicalized JSON representation of the entry excluding its own `hash` field. Any tampering, reordering, or insertion breaks verification. Legacy unchained entries at the start of a ledger are counted, but legacy entries appearing after any chained entry are considered broken.

## Honest Note on Simulation & Fail-Closed
- **Case a (`gate-fail`)**: Uses simulated gate execution (`simulated = true`) so that no git operations or live remote connections are required during automated test gauntlets.
- **Case b (`api-error-fail-open`)**: Proves fail-closed behavior when `SONAR_TOKEN` is missing or invalid, ensuring API failures or missing credentials never accidentally pass or merge code.
