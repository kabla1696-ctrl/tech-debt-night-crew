export function validateExternalTarget(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    return { ok: false, errors: ['input must be an object'], config: null };
  }

  let repoUrl = input.repoUrl;
  if (typeof repoUrl !== 'string' || !repoUrl.trim()) {
    errors.push('repoUrl is required and must be a non-empty string');
  } else {
    repoUrl = repoUrl.trim();
    if (repoUrl.endsWith('.git')) {
      repoUrl = repoUrl.slice(0, -4);
    }
    try {
      const parsed = new URL(repoUrl);
      if (parsed.protocol !== 'https:') {
        errors.push('repoUrl protocol must be https');
      }
      if (parsed.hostname !== 'github.com') {
        errors.push('repoUrl hostname must be github.com');
      }
      if (parsed.username || parsed.password) {
        errors.push('repoUrl must not contain credentials');
      }
      if (parsed.search || parsed.searchParams.toString() || parsed.hash) {
        errors.push('repoUrl must not contain query or fragment');
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length < 2 || !parts[0] || !parts[1]) {
        errors.push('repoUrl must include owner and repository name');
      }
    } catch {
      errors.push('repoUrl is not a valid URL');
    }
  }

  let branchPrefix = input.branchPrefix !== undefined ? input.branchPrefix : 'night-crew/';
  if (typeof branchPrefix !== 'string') {
    errors.push('branchPrefix must be a string');
  } else {
    if (branchPrefix.startsWith('/') || branchPrefix.startsWith('-')) {
      errors.push('branchPrefix must not start with slash or dash');
    }
    if (branchPrefix.includes('..')) {
      errors.push('branchPrefix must not contain ..');
    }
    const safeBranchRegex = /^[a-zA-Z0-9_./-]+$/;
    if (!safeBranchRegex.test(branchPrefix)) {
      errors.push('branchPrefix contains invalid characters');
    }
  }

  let maxFixesPerNight = input.maxFixesPerNight !== undefined ? input.maxFixesPerNight : 5;
  if (typeof maxFixesPerNight !== 'number' || !Number.isInteger(maxFixesPerNight) || maxFixesPerNight < 1 || maxFixesPerNight > 20) {
    errors.push('maxFixesPerNight must be an integer between 1 and 20');
  }

  if (input.requireGatePass !== true) {
    errors.push('gate pass is not optional');
  }

  let dryRun = input.dryRun !== undefined ? input.dryRun : true;
  if (typeof dryRun !== 'boolean') {
    errors.push('dryRun must be a boolean');
  }

  if (errors.length > 0) {
    return { ok: false, errors, config: null };
  }

  return {
    ok: true,
    errors: [],
    config: {
      repoUrl,
      branchPrefix,
      maxFixesPerNight,
      requireGatePass: true,
      dryRun
    }
  };
}

export function planExternalRun(config, issues) {
  if (!config || !Array.isArray(issues) || issues.length === 0) {
    return [];
  }

  const severityWeights = {
    BLOCKER: 5,
    CRITICAL: 4,
    MAJOR: 3,
    MINOR: 2,
    INFO: 1
  };

  const cloned = issues.map(issue => ({ ...issue }));

  cloned.sort((a, b) => {
    const wA = severityWeights[a.severity] || 0;
    const wB = severityWeights[b.severity] || 0;
    if (wA !== wB) {
      return wB - wA; // descending weight: BLOCKER first
    }
    const effortA = Number.isFinite(a.effortMinutes) ? a.effortMinutes : 0;
    const effortB = Number.isFinite(b.effortMinutes) ? b.effortMinutes : 0;
    if (effortA !== effortB) {
      return effortA - effortB; // ascending effort
    }
    const keyA = String(a.key || '');
    const keyB = String(b.key || '');
    return keyA.localeCompare(keyB);
  });

  const capped = cloned.slice(0, config.maxFixesPerNight);

  const sanitizeKey = (key) => String(key || 'issue').replace(/[^a-zA-Z0-9_.-]/g, '-');

  return capped.map(issue => {
    const sanitized = sanitizeKey(issue.key);
    return {
      key: issue.key,
      branch: config.branchPrefix + sanitized,
      action: config.dryRun ? 'dry-run' : 'fix',
      mergeRule: 'merge only on explicit SonarQube gate OK'
    };
  });
}
