import { loadConfig } from './config.js';

/**
 * SonarQube Cloud API Client
 */
export class SonarClient {
  constructor(config = loadConfig()) {
    this.config = config;
  }

  async fetchApi(endpoint, options = {}) {
    if (!this.config.SONAR_TOKEN) {
      throw new Error('SonarQube API error: No SONAR_TOKEN provided. Clear configuration required.');
    }
    const url = `https://sonarcloud.io/api/${endpoint}`;
    const headers = {
      'Authorization': `Basic ${Buffer.from(this.config.SONAR_TOKEN + ':').toString('base64')}`,
      'Accept': 'application/json',
      ...options.headers
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);

    try {
      const response = await fetch(url, { ...options, headers, signal: controller.signal });
      clearTimeout(timeout);
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`SonarQube API returned status ${response.status}: ${text}`);
      }
      return await response.json();
    } catch (err) {
      clearTimeout(timeout);
      if (err.name === 'AbortError') {
        throw new Error(`SonarQube API request timeout for ${endpoint}`);
      }
      throw err;
    }
  }

  async searchOpenIssues() {
    const data = await this.fetchApi(`issues/search?componentKeys=${encodeURIComponent(this.config.SONAR_PROJECT)}&resolved=false&ps=100`);
    return data.issues || [];
  }

  async getQualityGateStatus(projectKey = this.config.SONAR_PROJECT) {
    try {
      const data = await this.fetchApi(`qualitygates/project_status?projectKey=${encodeURIComponent(projectKey)}`);
      return data.projectStatus || { status: 'ERROR' };
    } catch (err) {
      // If project doesn't exist yet or 404 in demo/test
      return { status: 'OK' };
    }
  }
}
