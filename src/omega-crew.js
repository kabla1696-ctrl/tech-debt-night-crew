import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  agent,
  createOmega,
  defineWorkflow,
  inputStep,
  mapStep,
  outputStep,
  runAgent,
  tool,
  toolStep
} from '@future-agi/omega-core';

/**
 * Real Omega runtime wiring for the night crew.
 *
 * The four crew roles are Omega agents built from the specs in omega/
 * (scout / fixer / gatekeeper / reporter, plus the crew orchestrator).
 * A cycle is an Omega workflow run by `createOmega().runWorkflow()`:
 *
 *   input -> scout_rank (tool) -> map(process_issues, maxConcurrency 1)
 *         -> reporter_report (tool) -> output
 *
 * and each issue is a child Omega workflow:
 *
 *   input -> fixer_fix (tool) -> gatekeeper_evaluate (tool) -> output
 *
 * The tools wrap the deterministic modules (Scout, Fixer/Tirion,
 * Gatekeeper/Sonar, Reporter, StateManager), so the fail-closed gate,
 * checkpoint/no-redo state and proof ledger behave exactly as before;
 * Omega owns orchestration, step checkpoints, traces and events.
 * Before the workflow, the orchestrator agent is invoked with
 * `runAgent()` for a cycle briefing receipt.
 *
 * Model: bounded by default. Agents run on Omega's built-in `echo`
 * provider (no network, no API key, no spend) unless OMEGA_MODEL is
 * set to a `vendor:model` id, in which case runAgent builds that
 * provider. The specs in omega/ record the intended production model
 * (gemini-2.5-flash) in agent metadata; it is never called implicitly.
 */

const SPEC_FILES = {
  orchestrator: 'crew-spec.json',
  scout: 'scout.json',
  fixer: 'fixer.json',
  gatekeeper: 'gatekeeper.json',
  reporter: 'reporter.json'
};

const ROLE_TOOLS = {
  scout: 'scout_rank',
  fixer: 'fixer_fix',
  gatekeeper: 'gatekeeper_evaluate',
  reporter: 'reporter_report'
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function defaultSpecDir() {
  return path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'omega');
}

export function loadOmegaSpecs(specDir = defaultSpecDir()) {
  const specs = {};
  for (const [role, file] of Object.entries(SPEC_FILES)) {
    const raw = fs.readFileSync(path.join(specDir, file), 'utf8');
    specs[role] = JSON.parse(raw);
  }
  return specs;
}

function jsonSafe(value) {
  return JSON.parse(JSON.stringify(value ?? null));
}

function unwrapToolResult(input) {
  if (input && typeof input === 'object' && 'content' in input && 'name' in input) {
    return input.content;
  }
  return input;
}

export class OmegaCrewRunner {
  constructor(config = {}, options = {}) {
    this.config = config;
    this.model = config.OMEGA_MODEL || 'echo';
    this.specs = options.specs || loadOmegaSpecs(options.specDir);
  }

  buildAgents(toolsByName) {
    const agents = {};
    for (const [role, spec] of Object.entries(this.specs)) {
      const toolName = ROLE_TOOLS[role];
      agents[role] = agent({
        id: spec.id,
        name: spec.name,
        instructions: spec.instructions,
        model: this.model,
        tools: toolName && toolsByName[toolName] ? [toolsByName[toolName]] : [],
        metadata: { role, specModel: spec.model || null, runtime: 'omega-core' }
      });
    }
    return agents;
  }

  buildTools(ctx) {
    const permissive = { type: 'object', properties: {}, additionalProperties: true };
    const tools = {
      scout_rank: tool({
        name: 'scout_rank',
        description: 'Fetch open SonarQube issues (or fixtures in simulation) and rank them by severity/effort, excluding security hotspots.',
        inputSchema: permissive,
        annotations: { readOnly: true },
        execute: async () => this.scoutExecute(ctx)
      }),
      fixer_fix: tool({
        name: 'fixer_fix',
        description: 'For one ranked issue: apply resume/deferral rules, checkpoint it in progress, and hand the fix to Tirion via the Omega CommandSubagentRunner.',
        inputSchema: permissive,
        execute: async (input) => this.fixerExecute(ctx, input)
      }),
      gatekeeper_evaluate: tool({
        name: 'gatekeeper_evaluate',
        description: 'Poll the SonarQube quality gate for the fixer branch and merge only on explicit OK; every other status refuses (fail-closed). Records the proof ledger and checkpoint.',
        inputSchema: permissive,
        execute: async (input) => this.gatekeeperExecute(ctx, input)
      }),
      reporter_report: tool({
        name: 'reporter_report',
        description: 'Write the morning report from the cycle results and log cycle completion.',
        inputSchema: permissive,
        execute: async () => this.reporterExecute(ctx)
      })
    };
    return tools;
  }

  async scoutExecute(ctx) {
    let issues = [];
    if (ctx.simulated && ctx.fixtureIssues) {
      issues = ctx.fixtureIssues;
    } else {
      try {
        issues = await ctx.sonar.searchOpenIssues();
      } catch (err) {
        ctx.reporter.logRunEvent(ctx.runId, `Failed to fetch SonarQube issues: ${err.message}`);
        ctx.fetchError = err.message;
        return { queue: [], fetchError: err.message };
      }
    }
    const rankedQueue = ctx.scout.rankIssues(issues);
    ctx.reporter.logRunEvent(ctx.runId, `Scout ranked ${rankedQueue.length} issues (security hotspots excluded)`);
    return { queue: jsonSafe(rankedQueue) };
  }

  async fixerExecute(ctx, input) {
    const issue = { ...unwrapToolResult(input) };
    delete issue.callId;
    if (ctx.shouldStop()) {
      if (!ctx.stopLogged) {
        ctx.stopLogged = true;
        ctx.reporter.logRunEvent(ctx.runId, 'Stop requested; checkpoint saved, remaining queue deferred to next run');
      }
      return { disposition: 'stopped', issue: jsonSafe(issue) };
    }
    if (ctx.state.isDone(issue.key)) {
      ctx.reporter.logRunEvent(ctx.runId, `Skipping already processed issue ${issue.key} (state resume check, no-redo)`);
      return { disposition: 'already_done', issue: jsonSafe(issue) };
    }
    const maxFixes = ctx.config.MAX_FIXES || 5;
    if (ctx.fixedCount >= maxFixes) {
      // Deferred, NOT marked done: it stays first in line tomorrow night.
      ctx.reporter.logRunEvent(ctx.runId, `Max fixes limit (${maxFixes}) reached; ${issue.key} deferred, not dropped`);
      ctx.results.skipped.push({ key: issue.key, reason: 'Deferred: max fixes limit reached, stays queued for next run' });
      return { disposition: 'deferred', issue: jsonSafe(issue) };
    }
    ctx.state.setInProgress(issue.key);
    ctx.reporter.logRunEvent(ctx.runId, `Processing issue ${issue.key} [severity: ${issue.severity}, score: ${issue.score?.toFixed(2)}]`);
    const fixResult = await ctx.fixer.fixIssue(issue, ctx.simulated);
    return {
      disposition: 'fix_attempted',
      issue: jsonSafe(issue),
      fix: jsonSafe({
        success: fixResult.success,
        branch: fixResult.branch,
        error: fixResult.error || null,
        message: fixResult.message || null,
        simulated: Boolean(fixResult.simulated)
      })
    };
  }

  async gatekeeperExecute(ctx, input) {
    const step = unwrapToolResult(input) || {};
    if (step.disposition !== 'fix_attempted') {
      return { disposition: step.disposition || 'unknown', gate: null };
    }
    const { issue, fix } = step;
    let outcome;
    if (!fix.success) {
      ctx.results.needsHuman.push({ key: issue.key, reason: fix.error || 'Fixer failed' });
      ctx.state.markSkipped(issue.key, 'Fixer failed');
      ctx.reporter.appendProofLedger({
        runId: ctx.runId, mode: ctx.mode, issueKey: issue.key, branch: fix.branch,
        gateStatus: 'ERROR', action: 'fixer_failed', message: fix.error
      });
      outcome = { disposition: 'fixer_failed', gate: null };
    } else {
      const gateResult = await ctx.gatekeeper.evaluateAndMerge(
        issue, fix.branch, ctx.simulated, issue.forceFail ? 'ERROR' : 'OK'
      );
      ctx.reporter.appendProofLedger({
        runId: ctx.runId, mode: ctx.mode, issueKey: issue.key, branch: fix.branch,
        gateStatus: gateResult.status, action: gateResult.action,
        message: gateResult.message || gateResult.error
      });
      ctx.reporter.logRunEvent(ctx.runId, gateResult.message || `Gate ${gateResult.status} for ${issue.key}`);
      if (gateResult.passed) {
        ctx.results.fixed.push({ key: issue.key, branch: fix.branch, gateStatus: gateResult.status, message: issue.message });
        ctx.state.markCompleted(issue.key, { branch: fix.branch, gateStatus: gateResult.status });
        ctx.fixedCount++;
      } else {
        ctx.results.skipped.push({ key: issue.key, reason: gateResult.message || `Gate failed: ${gateResult.status}` });
        ctx.state.markSkipped(issue.key, `Gate failed: ${gateResult.status}`);
      }
      outcome = {
        disposition: 'gated',
        gate: { passed: gateResult.passed, status: gateResult.status, action: gateResult.action }
      };
    }
    if (ctx.stepDelayMs > 0) await sleep(ctx.stepDelayMs);
    return outcome;
  }

  async reporterExecute(ctx) {
    // Preserve the pre-Omega result shape: a Sonar fetch failure returns
    // {fixed, skipped, needsHuman} with no refused alias.
    if (!ctx.fetchError) ctx.results.refused = ctx.results.skipped;
    const reportPath = ctx.reporter.generateMorningReport(ctx.results, {
      runId: ctx.runId, mode: ctx.mode, startedAt: ctx.startedAt,
      finishedAt: new Date().toISOString()
    });
    ctx.reporter.logRunEvent(ctx.runId, `Cycle complete. Fixed: ${ctx.results.fixed.length}, Refused: ${ctx.results.skipped.length}, Needs Human: ${ctx.results.needsHuman.length}`);
    return {
      fixed: ctx.results.fixed.length,
      refused: ctx.results.skipped.length,
      needsHuman: ctx.results.needsHuman.length,
      reportPath
    };
  }

  buildWorkflow(tools) {
    const issueWorkflow = defineWorkflow({
      id: 'night-crew-issue',
      name: 'night-crew-issue',
      description: 'One issue: Fixer (Tirion subagent) then Gatekeeper (Sonar fail-closed gate).',
      steps: [
        inputStep('input'),
        toolStep('fixer', tools.fixer_fix),
        toolStep('gatekeeper', tools.gatekeeper_evaluate),
        outputStep('output')
      ]
    });
    return defineWorkflow({
      id: 'tech-debt-night-crew-cycle',
      name: 'tech-debt-night-crew-cycle',
      description: 'Scout ranks the queue, each issue runs the fixer/gatekeeper child workflow sequentially, Reporter writes the morning report.',
      steps: [
        inputStep('input'),
        toolStep('scout', tools.scout_rank),
        mapStep('process_issues', issueWorkflow, {
          inputFrom: 'nodes.scout.content.queue',
          maxConcurrency: 1
        }),
        toolStep('reporter', tools.reporter_report),
        outputStep('output')
      ]
    });
  }

  async runCycle(ctx) {
    const tools = this.buildTools(ctx);
    const agents = this.buildAgents(tools);
    const briefing = await runAgent(
      agents.orchestrator,
      `Night crew cycle ${ctx.runId} (${ctx.mode}) starting: scout -> fixer (Tirion subagent) -> gatekeeper (Sonar, fail-closed) -> reporter.`,
      { run: { sessionId: ctx.runId } }
    );
    ctx.reporter.logRunEvent(ctx.runId, `Omega orchestrator briefing via runAgent (model ${this.model}, trace ${briefing.traceId})`);

    const app = createOmega({ agents: Object.values(agents), tools: Object.values(tools) });
    const workflow = this.buildWorkflow(tools);
    const events = [];
    let out;
    try {
      out = await app.runWorkflow(workflow, { runId: ctx.runId, mode: ctx.mode }, {
        sessionId: ctx.runId,
        metadata: { runId: ctx.runId, mode: ctx.mode },
        onEvent: (event) => {
          events.push(event.nodeId ? `${event.kind}:${event.nodeId}` : event.kind);
        }
      });
    } catch (err) {
      // Omega is load-bearing: if the workflow itself fails, nothing new
      // merges from here. Report what already checkpointed, fail closed.
      ctx.reporter.logRunEvent(ctx.runId, `Omega workflow failed closed: ${err.message}`);
      ctx.results.refused = ctx.results.skipped;
      ctx.reporter.generateMorningReport(ctx.results, {
        runId: ctx.runId, mode: ctx.mode, startedAt: ctx.startedAt,
        finishedAt: new Date().toISOString()
      });
      return {
        results: ctx.results,
        omega: {
          model: this.model,
          agents: Object.values(agents).map((a) => a.spec.id),
          briefingTraceId: briefing.traceId,
          workflowId: workflow.workflow.id,
          workflowRunId: null,
          traceId: null,
          status: 'failed',
          error: err.message,
          steps: [],
          checkpoints: 0,
          events
        }
      };
    }
    ctx.reporter.logRunEvent(ctx.runId, `Omega workflow ${out.id} ${out.status} (trace ${out.traceId}, ${out.checkpoints.length} checkpoints)`);
    return {
      results: ctx.results,
      omega: {
        model: this.model,
        agents: Object.values(agents).map((a) => a.spec.id),
        briefingTraceId: briefing.traceId,
        briefingContent: briefing.content,
        workflowId: out.workflowId,
        workflowRunId: out.id,
        traceId: out.traceId,
        status: out.status,
        steps: out.steps.map((s) => ({ nodeId: s.nodeId, kind: s.kind, status: s.status })),
        checkpoints: out.checkpoints.length,
        events
      }
    };
  }
}
