import fs from 'node:fs';

/**
 * State module: atomic state.json checkpoint, resume, never redo done keys.
 */
export class StateManager {
  constructor(stateFile = 'state.json') {
    this.stateFile = stateFile;
  }

  load() {
    try {
      if (fs.existsSync(this.stateFile)) {
        const raw = fs.readFileSync(this.stateFile, 'utf8');
        return JSON.parse(raw);
      }
    } catch (err) {
      // Return default state if unparseable or error
    }
    return {
      completedKeys: [],
      skippedKeys: [],
      inProgressKey: null,
      lastRunTimestamp: null,
      history: []
    };
  }

  save(state) {
    const tmpFile = `${this.stateFile}.tmp`;
    const payload = JSON.stringify({
      ...state,
      lastRunTimestamp: new Date().toISOString()
    }, null, 2);

    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, this.stateFile);
  }

  isDone(key) {
    const state = this.load();
    return state.completedKeys.includes(key) || state.skippedKeys.includes(key);
  }

  markCompleted(key, metadata = {}) {
    const state = this.load();
    if (!state.completedKeys.includes(key)) {
      state.completedKeys.push(key);
    }
    state.inProgressKey = null;
    state.history.push({ key, action: 'completed', timestamp: new Date().toISOString(), ...metadata });
    this.save(state);
  }

  markSkipped(key, reason = '') {
    const state = this.load();
    if (!state.skippedKeys.includes(key)) {
      state.skippedKeys.push(key);
    }
    state.inProgressKey = null;
    state.history.push({ key, action: 'skipped', reason, timestamp: new Date().toISOString() });
    this.save(state);
  }

  setInProgress(key) {
    const state = this.load();
    state.inProgressKey = key;
    this.save(state);
  }
}
