import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  CommandSubagentRunner,
  createSandbox,
  createShellSubagentProfile
} from '@future-agi/omega-core';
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

function dirtyPaths(cwd) {
  const out = git(['status', '--porcelain', '--', '.', ':!runs'], { cwd: cwd || process.cwd() });
  return out.split('\n').filter(Boolean);
}

function cleanupAfterFailure(branchName, preHead, cwd) {
  const repoCwd = cwd || process.cwd();
  try {
    git(['checkout', 'main'], { stdio: 'inherit', cwd: repoCwd });
  } catch {
    // already on main
  }
  // Restore dirty paths outside runs (Tirion leftovers)
  const dirty = dirtyPaths(repoCwd);
  if (dirty.length > 0) {
    git(['checkout', 'HEAD', '--', '.', ':!runs'], { stdio: 'inherit', cwd: repoCwd });
    git(['checkout-index', '--stage=all', '--', '.'], { stdio: 'inherit', cwd: repoCwd });
    git(['clean', '-fd', '--exclude=runs'], { stdio: 'inherit', cwd: repoCwd });
  }
  try {
    git(['branch', '-D', branchName], { stdio: 'inherit', cwd: repoCwd });
  } catch {
    // branch might not exist
  }
}

function stageAndCommit(issue, cwd) {
  const repoCwd = cwd || process.cwd();
  git(['add', '-A', '--', '.', ':!runs'], { stdio: 'inherit', cwd: repoCwd });
  const subject = `Fix ${issue.key}: ${String(issue.message || 'tech debt remediation').replace(/\s+/g, ' ').slice(0, 100)}`;
  git(['commit', '-m', subject], { stdio: 'inherit', cwd: repoCwd });
}

function moveToBranchAndRestoreMain(branchName, commitHash, preHead, cwd) {
  const repoCwd = cwd || process.cwd();
  git(['checkout', branchName], { stdio: 'inherit', cwd: repoCwd });
  git(['cherry-pick', commitHash], { stdio: 'inherit', cwd: repoCwd });
  git(['checkout', 'main'], { stdio: 'inherit', cwd: repoCwd });
  git(['reset', '--hard', preHead], { stdio: 'inherit', cwd: repoCwd });
  git(['checkout', branchName], { stdio: 'inherit', cwd: repoCwd });
}

/**
 * Fixer: creates fix/<key>, hands the fix to Tirion headless with a bounded
 * prompt (--max-model-requests caps Gemini quota), commits only if Tirion
 * actually changed something. Tirion runs as an Omega subagent through
 * CommandSubagentRunner in a local sandbox whose command allowlist contains
 * only the Tirion binary. No shell anywhere: git is execFile with an
 * argument array and the subagent profile is a command + args array, so
 * issue text can never inject commands.
 * In DRY_RUN / simulation it touches no git state at all.
 */
export class Fixer {
  constructor(config = loadConfig(), subagentRunner = null) {
    this.config = config;
    this.subagentRunner = subagentRunner || new CommandSubagentRunner({ defaultTimeoutMs: 900_000 });
    this.lastSubagentRun = null;
    this.repoDir = config.REPO_DIR || process.cwd();
  }

  /**
   * Run Tirion headless as an Omega CommandSubagentRunner subagent.
   * Throws with the subagent summary on any non-success status, so the
   * caller's existing failure path (back to main, nothing gated) applies.
   */
  resolveTirionBin() {
    const bin = this.config.TIRION_BIN;
    if (bin.includes('/')) return bin;
    for (const dir of SAFE_PATH.split(':')) {
      const candidate = path.join(dir, bin);
      try {
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      } catch {
        // keep looking along the fixed PATH
      }
    }
    return bin;
  }

  async runTirionSubagent(issue, prompt) {
    // PATH only: the Omega sandbox inherits HOME itself and refuses a
    // HOME override (it decides which shell startup files are read).
    const env = { PATH: SAFE_PATH };
    const command = this.resolveTirionBin();
    const profile = createShellSubagentProfile({
      id: 'tirion-fixer',
      name: 'tirion-fixer',
      runtime: 'code-agent',
      command,
      args: ['--prompt', prompt, '--max-model-requests', '12', '--no-subagents'],
      cwd: this.repoDir,
      env,
      timeoutMs: 900_000,
      description: 'Tirion headless fixer subagent, bounded model requests, no subagents of its own.'
    });
    const sandbox = createSandbox({
      mode: 'local',
      root: this.repoDir,
      timeoutMs: 900_000,
      env,
      commandAllowlist: [command, this.config.TIRION_BIN, path.basename(command)]
    });
    const result = await this.subagentRunner.run({
      task: `Fix SonarQube issue ${issue.key} with Tirion headless`,
      stdin: '',
      profile,
      sandbox,
      timeoutMs: 900_000,
      metadata: { issueKey: String(issue.key) }
    });
    this.lastSubagentRun = {
      id: result.id,
      profileId: result.profileId,
      status: result.status,
      exitCode: result.exitCode,
      durationMs: result.durationMs,
      summary: result.summary
    };
    if (result.status !== 'succeeded') {
      const tail = String(result.stderr || '').trim().split('\n').slice(-3).join(' ');
      throw new Error(`${result.summary}${tail ? ` ${tail}` : ''}`);
    }
    return result;
  }

  async fixIssue(issue, simulated = false) {
    const branchName = branchNameFor(issue.key);
    const repoCwd = this.repoDir;
    const prompt = [
      `Fix exactly one SonarQube issue and nothing else.`,
      `Issue ${issue.key}: ${issue.message || 'Remediate code smell or bug'}`,
      `Component: ${issue.component || 'codebase'}.`,
      `Make the smallest correct change, keep style clean, no unused variables, strict equality ===.`,
      `Do not run git commands; the crew commits and gates your change.`,
      `Do not commit and do not switch branches.`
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
      const dirty = dirtyPaths(repoCwd);
      if (dirty.length > 0) {
        return {
          success: false,
          branch: branchName,
          error: `Working tree not clean (${dirty.length} path(s)); refusing to sweep unrelated work into a fix commit`
        };
      }

      git(['checkout', '-b', branchName], { stdio: 'inherit', cwd: repoCwd });

      const preHead = git(['rev-parse', 'HEAD'], { cwd: repoCwd }).trim();
      const preBranch = git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoCwd }).trim();

      try {
        await this.runTirionSubagent(issue, prompt);
      } catch (tirionErr) {
        git(['checkout', 'main'], { stdio: 'inherit', cwd: repoCwd });
        return {
          success: false,
          branch: branchName,
          error: `Tirion invocation failed: ${tirionErr.message}`
        };
      }

      const postHead = git(['rev-parse', 'HEAD'], { cwd: repoCwd }).trim();
      const currentBranch = git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repoCwd }).trim();
      const postDirty = dirtyPaths(repoCwd);

      if (currentBranch === 'main' && postHead !== preHead && postDirty.length > 0) {
        // Tirion switched to main, committed or made changes there.
        // Stage/commit on main temporarily or stash/move them to fix branch, reset main, and commit on fix branch.
        git(['add', '-A', '--', '.', ':!runs'], { stdio: 'inherit', cwd: repoCwd });
        git(['commit', '-m', `Temporary commit for ${issue.key}`], { stdio: 'inherit', cwd: repoCwd });
        const dirtyCommit = git(['rev-parse', 'HEAD'], { cwd: repoCwd }).trim();
        git(['checkout', branchName], { stdio: 'inherit', cwd: repoCwd });
        git(['cherry-pick', dirtyCommit], { stdio: 'inherit', cwd: repoCwd });
        git(['checkout', 'main'], { stdio: 'inherit', cwd: repoCwd });
        git(['reset', '--hard', preHead], { stdio: 'inherit', cwd: repoCwd });
        git(['checkout', branchName], { stdio: 'inherit', cwd: repoCwd });

        return {
          success: true,
          branch: branchName,
          simulated: false,
          message: `Tirion modified/committed on main with dirty paths; moved to ${branchName} and restored main`
        };
      } else if (postDirty.length > 0) {
        git(['add', '-A', '--', '.', ':!runs'], { stdio: 'inherit', cwd: repoCwd });
        const subject = `Fix ${issue.key}: ${String(issue.message || 'tech debt remediation').replace(/\s+/g, ' ').slice(0, 100)}`;
        git(['commit', '-m', subject], { stdio: 'inherit', cwd: repoCwd });

        return {
          success: true,
          branch: branchName,
          simulated: false,
          message: `Tirion fixed ${issue.key} on branch ${branchName}`
        };
      } else if (postHead !== preHead && currentBranch === branchName) {
        return {
          success: true,
          branch: branchName,
          simulated: false,
          message: `Tirion committed fix for ${issue.key} on branch ${branchName}`
        };
      } else if (postHead !== preHead && currentBranch === 'main') {
        // Tirion switched to main and committed there. Move that commit onto the fix branch
        // and reset main back to preHead, keeping nothing on main without the gate.
        const tirionCommit = postHead;
        git(['checkout', branchName], { stdio: 'inherit', cwd: repoCwd });
        git(['cherry-pick', tirionCommit], { stdio: 'inherit', cwd: repoCwd });
        git(['checkout', 'main'], { stdio: 'inherit', cwd: repoCwd });
        git(['reset', '--hard', preHead], { stdio: 'inherit', cwd: repoCwd });
        git(['checkout', branchName], { stdio: 'inherit', cwd: repoCwd });

        return {
          success: true,
          branch: branchName,
          simulated: false,
          message: `Tirion committed on main; moved fix commit to ${branchName} and restored main`
        };
      } else {
        git(['checkout', 'main'], { stdio: 'inherit', cwd: repoCwd });
        git(['branch', '-D', branchName], { stdio: 'inherit', cwd: repoCwd });
        return {
          success: false,
          branch: branchName,
          error: 'Tirion produced no changes; nothing to gate or merge'
        };
      }
    } catch (err) {
      try {
        git(['checkout', 'main'], { stdio: 'inherit', cwd: repoCwd });
      } catch {
        // already on main or branch never created
      }
      return { success: false, branch: branchName, error: err.message };
    }
  }
}
