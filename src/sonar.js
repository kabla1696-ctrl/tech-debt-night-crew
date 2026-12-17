import { loadConfig } from './config.js';

/**
 * SonarQube Cloud API client.
 * FAIL-CLOSED: any error, timeout, missing token or unknown status is
 * reported as gate status ERROR, never OK. The Gatekeeper must never
 * merge on the strength of a failed check.
 */
export class SonarClient {
  constructor(config = loadConfig()) {
    this.config = config;
  }

  async fetchApi(endpoint, options = {}) {
    if (!this.config.SONAR_TOKEN && !this.config.SONAR_PUBLIC_READ) {
      throw new Error('No SONAR_TOKEN provided');
    }
    const url = `https://sonarcloud.io/api/${endpoint}`;
    const headers = {
      Accept: 'application/json',
      ...options.headers
    };
    if (this.config.SONAR_TOKEN) {
      headers.Authorization = `Basic ${Buffer.from(this.config.SONAR_TOKEN + ':').toString('base64')}`;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { ...options, headers, signal: controller.signal });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`SonarQube API returned status ${response.status}: ${text.slice(0, 200)}`);
      }
      return await response.json();
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error(`SonarQube API request timeout for ${endpoint}`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  }

  async searchOpenIssues() {
    const project = encodeURIComponent(this.config.SONAR_PROJECT);
    const data = await this.fetchApi(`issues/search?componentKeys=${project}&resolved=false&ps=100`);
    return (data.issues || []).map((issue) => ({
      key: issue.key,
      severity: issue.severity,
      type: issue.type,
      message: issue.message,
      component: issue.component,
      effort: issue.effort || issue.debt,
      rule: issue.rule
    }));
  }

  /**
   * Quality gate status for the project, or for one pull request when
   * pullRequestId is given. Returns { status: 'OK' | 'ERROR' | 'NONE' | 'WARN', error? }.
   * Never invents a pass: failures come back as ERROR with the reason.
   */
  async getQualityGateStatus(projectKey = this.config.SONAR_PROJECT, pullRequestId = null) {
    try {
      let endpoint = `qualitygates/project_status?projectKey=${encodeURIComponent(projectKey)}`;
      if (pullRequestId) {
        endpoint += `&pullRequest=${encodeURIComponent(pullRequestId)}`;
      }
      const data = await this.fetchApi(endpoint);
      const status = data.projectStatus?.status;
      if (!status) {
        return { status: 'ERROR', error: 'SonarQube returned no gate status' };
      }
      return { status, conditions: data.projectStatus.conditions || [] };
    } catch (err) {
      return { status: 'ERROR', error: err.message };
    }
  }
}
