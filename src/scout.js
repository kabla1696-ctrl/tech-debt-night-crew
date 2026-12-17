/**
 * Scout module: ranks issues by severity weight / effort, skips security hotspots.
 */
export class Scout {
  constructor() {
    this.severityWeights = {
      BLOCKER: 100,
      CRITICAL: 75,
      MAJOR: 50,
      MINOR: 25,
      INFO: 10
    };
  }

  rankIssues(issues = []) {
    const queue = [];
    for (const issue of issues) {
      // Skip security hotspots or vulnerabilities marked as security hotspots if any
      if (issue.type === 'SECURITY_HOTSPOT' || issue.category === 'SECURITY_HOTSPOT') {
        continue;
      }

      const severity = issue.severity || 'MAJOR';
      const weight = this.severityWeights[severity] || 30;
      // Effort might be '1h', '30min' or numeric minutes, or debt string like '10min'. Parse or default to 15 mins (1)
      const effortMins = this.parseEffort(issue.effort || issue.debt || '15min');
      
      // Score: higher weight, lower effort = higher priority
      const score = weight / Math.max(effortMins, 5);

      queue.push({
        ...issue,
        key: issue.key || `issue-${Math.random().toString(36).substring(7)}`,
        score,
        effortMins
      });
    }

    // Sort descending by score
    queue.sort((a, b) => b.score - a.score);
    return queue;
  }

  parseEffort(effortStr) {
    if (typeof effortStr === 'number') return effortStr;
    if (!effortStr) return 15;
    const match = effortStr.match(/(\d+)(h|min|d)?/);
    if (!match) return 15;
    const val = Number.parseInt(match[1], 10);
    const unit = match[2];
    if (unit === 'h') return val * 60;
    if (unit === 'd') return val * 440;
    return val;
  }
}
