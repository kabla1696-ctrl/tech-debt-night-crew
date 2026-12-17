import process from 'node:process';

export function loadConfig() {
  return {
    SONAR_TOKEN: process.env.SONAR_TOKEN || '',
    SONAR_ORG: process.env.SONAR_ORG || 'kabla1696-ctrl',
    SONAR_PROJECT: process.env.SONAR_PROJECT || 'kabla1696-ctrl_tech-debt-night-crew',
    TIRION_BIN: process.env.TIRION_BIN || 'tirion',
    MAX_FIXES: Number.parseInt(process.env.MAX_FIXES || '5', 10),
    POLL_MINUTES: Number.parseInt(process.env.POLL_MINUTES || '30', 10),
    DRY_RUN: process.env.DRY_RUN === 'true' || process.env.DRY_RUN === true
  };
}
