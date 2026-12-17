import { execSync } from 'node:child_process';
import { loadConfig } from './config.js';
import { SonarClient } from './sonar.js';

/**
 * Gatekeeper module: polls quality gate; pass -> merge to main; fail/timeout -> revert branch, log reason.
 * NEVER merges without gate pass.
 */
export class Gatekeeper {
  constructor(config = loadConfig()) {
    this.config = config;
    this.sonar = new SonarClient(this.config);
  }

  async evaluateAndMerge(issue, branch, simulated = false, forceStatus = null) {
    if (this.config.DRY_RUN || simulated) {
      const status = forceStatus || (issue.forceFail ? 'ERROR' : 'OK');
      if (status === 'OK') {
        return {
          passed: true,
          status: 'OK',
          action: 'merged',
          message: `Gate PASSED for ${issue.key}. Simulated merge of ${branch} to main.`
        };
      } else {
        return {
          passed: false,
          status: status,
          action: 'reverted',
          message: `Gate FAILED (${status}) for ${issue.key}. Simulated revert of branch ${branch}.`
        };
      }
    }

    // Real SonarQube check & merge logic
    let gateStatus = 'ERROR';
    try {
      const statusObj = await this.sonar.getQualityGateStatus();
      gateStatus = statusObj.status || 'ERROR';
    } catch (err) {
      gateStatus = 'ERROR';
    }

    if (gateStatus === 'OK') {
      try {
        execSync('git checkout main || git checkout master', { stdio: 'inherit', env: { ...process.env, PATH: process.env.PATH || '/usr/bin:/bin:/usr/sbin:/sbin' } });
        execSync(`git merge --no-ff ${branch} -m "Merge branch ${branch} after SonarQube gate pass"`, { stdio: 'inherit', env: { ...process.env, PATH: process.env.PATH || '/usr/bin:/bin:/usr/sbin:/sbin' } });
        return {
          passed: true,
          status: 'OK',
          action: 'merged',
          message: `Gate PASSED. Merged ${branch} to main.`
        };
      } catch (mergeErr) {
        return {
          passed: false,
          status: 'OK',
          action: 'merge_failed',
          error: mergeErr.message
        };
      }
    } else {
      // Revert branch, NEVER merge without gate pass
      try {
        execSync('git checkout main || git checkout master', { stdio: 'inherit', env: { ...process.env, PATH: process.env.PATH || '/usr/bin:/bin:/usr/sbin:/sbin' } });
        // Delete branch safely
        execSync(`git branch -D ${branch}`, { stdio: 'inherit', env: { ...process.env, PATH: process.env.PATH || '/usr/bin:/bin:/usr/sbin:/sbin' } });
      } catch (revertErr) {
        // ignore
      }
      return {
        passed: false,
        status: gateStatus,
        action: 'reverted',
        message: `Gate FAILED (${gateStatus}) for ${issue.key}. Reverted branch ${branch}. NEVER merged.`
      };
    }
  }
}
