import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { loadConfig } from './config.js';

const GIT = '/usr/bin/git';
// Fixed PATH (Sonar S4036): no writable/world dirs, tirion lives in ~/.local/bin.
const SAFE_PATH = '/home/nishi/.local/bin:/usr/local/bin:/usr/bin:/bin';

export function branchNameFor(issueKey) {
  const safe = String(issueKey || 'issue').replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80);
  return `fix/${safe}`;
}

function git(args, options = {}) {
  return execFileSync(GIT, args, {
    encoding: 'utf8',
    env: { PATH: SAFE_PATH, HOME: process.env.HOME || '/home/nishi' },
    ...options
  });
}

function dirtyPaths() {
  const out = git(['status', '--porcelain', '--', '.', ':!state.json', ':!runs']);
  return out.split('\n').filter(Boolean);
}

/**
 * Fixer: creates fix/<key>, hands the fix to Tirion headless with a bounded
 * prompt (--max-model-requests caps Gemini quota), commits only if Tirion
 * actually changed something. No shell anywhere: every command is execFile
 * with an argument array, so issue text can never inject commands.
 * In DRY_RUN / simulation it touches no git state at all.
 */
export class Fixer {
  constructor(config = loadConfig()) {
    this.config = config;
  }

  async fixIssue(issue, simulated = false) {
    const branchName = branchNameFor(issue.key);
    const prompt = [
      `Fix exactly one SonarQube issue and nothing else.`,
      `Issue ${issue.key}: ${issue.message || 'Remediate code smell or bug'}`,
      `Component: ${issue.component || 'codebase'}.`,
      `Make the smallest correct change, keep style clean, no unused variables, strict equality ===.`,
      `Do not run git commands; the crew commits and gates your change.`
    ].join(' ');

    if (this.config.DRY_RUN || simulated) {
      return {
        success: true,
        branch: branchName,
        simulated: true,
        message: `Simulated fix for ${issue.key} on branch ${branchName}`
      };
    }

    try {
      const dirty = dirtyPaths();
      if (dirty.length > 0) {
        return {
          success: false,
          branch: branchName,
          error: `Working tree not clean (${dirty.length} path(s)); refusing to sweep unrelated work into a fix commit`
        };
      }

      git(['checkout', '-b', branchName], { stdio: 'inherit' });

      try {
        execFileSync(this.config.TIRION_BIN, [
          '--prompt', prompt,
          '--max-model-requests', '12',
          '--no-subagents'
        ], {
          stdio: 'inherit',
          timeout: 900_000,
          env: { PATH: SAFE_PATH, HOME: process.env.HOME || '/home/nishi' }
        });
      } catch (tirionErr) {
        git(['checkout', 'main'], { stdio: 'inherit' });
        return {
          success: false,
          branch: branchName,
          error: `Tirion invocation failed: ${tirionErr.message}`
        };
      }

      if (dirtyPaths().length === 0) {
        git(['checkout', 'main'], { stdio: 'inherit' });
        git(['branch', '-D', branchName], { stdio: 'inherit' });
        return {
          success: false,
          branch: branchName,
          error: 'Tirion produced no changes; nothing to gate or merge'
        };
      }

      git(['add', '-A', '--', '.', ':!state.json', ':!runs'], { stdio: 'inherit' });
      const subject = `Fix ${issue.key}: ${String(issue.message || 'tech debt remediation').replace(/\s+/g, ' ').slice(0, 100)}`;
      git(['commit', '-m', subject], { stdio: 'inherit' });

      return {
        success: true,
        branch: branchName,
        simulated: false,
        message: `Tirion fixed ${issue.key} on branch ${branchName}`
      };
    } catch (err) {
      try {
        git(['checkout', 'main'], { stdio: 'inherit' });
      } catch {
        // already on main or branch never created
      }
      return { success: false, branch: branchName, error: err.message };
    }
  }
}
