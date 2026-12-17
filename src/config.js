import process from 'node:process';

function intEnv(name, fallback) {
  const value = Number.parseInt(process.env[name] || '', 10);
  return Number.isFinite(value) ? value : fallback;
}

export function loadConfig() {
  return {
    SONAR_TOKEN: process.env.SONAR_TOKEN || '',
    SONAR_PUBLIC_READ: process.env.SONAR_PUBLIC_READ === 'true',
    SONAR_ORG: process.env.SONAR_ORG || 'kabla1696-ctrl',
    SONAR_PROJECT: process.env.SONAR_PROJECT || 'kabla1696-ctrl_tech-debt-night-crew',
    TIRION_BIN: process.env.TIRION_BIN || 'tirion',
    MAX_FIXES: intEnv('MAX_FIXES', 5),
    POLL_MINUTES: intEnv('POLL_MINUTES', 30),
    MAX_RUNTIME_MINUTES: intEnv('MAX_RUNTIME_MINUTES', 360),
    GATE_POLL_ATTEMPTS: intEnv('GATE_POLL_ATTEMPTS', 3),
    GATE_POLL_SECONDS: intEnv('GATE_POLL_SECONDS', 20),
    STEP_DELAY_MS: intEnv('STEP_DELAY_MS', 0),
    STATE_FILE: process.env.STATE_FILE || 'state.json',
    RUNS_DIR: process.env.RUNS_DIR || 'runs',
    DRY_RUN: process.env.DRY_RUN === 'true',
    // Omega agent model: built-in echo provider by default (no key, no
    // spend). Set OMEGA_MODEL to a vendor:model id to use a real model.
    OMEGA_MODEL: process.env.OMEGA_MODEL || 'echo'
  };
}
