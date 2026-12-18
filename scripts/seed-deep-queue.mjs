import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PATTERNS = {
  'var-instead-of-const': {
    description: 'Use of var instead of let or const',
    expectedFix: 'Replace var with const or let'
  },
  'loose-equality': {
    description: 'Use of loose equality operator == instead of ===',
    expectedFix: 'Replace == with ==='
  },
  'unused-variable': {
    description: 'Unused local variable declared inside function',
    expectedFix: 'Remove unused variable'
  },
  'useless-assignment': {
    description: 'Useless local variable assignment that is never read',
    expectedFix: 'Remove redundant assignment'
  },
  'nested-ternary': {
    description: 'Nested ternary operator makes code hard to read',
    expectedFix: 'Flatten nested ternary into standard conditional'
  },
  'duplicated-string-literal': {
    description: 'Duplicated string literal repeated across module',
    expectedFix: 'Extract string literal into constant'
  },
  'prefer-const': {
    description: 'Identifier is never reassigned; use const instead of let',
    expectedFix: 'Change let to const'
  },
  'empty-function': {
    description: 'Empty function body without implementation or comment',
    expectedFix: 'Add implementation or comment to function body'
  },
  'redundant-boolean-literal': {
    description: 'Redundant comparison against boolean literal',
    expectedFix: 'Simplify boolean expression'
  }
};

const MODULES_DEF = [
  ['billing.js', 'billing', ['var-instead-of-const', 'loose-equality', 'unused-variable']],
  ['inventory.js', 'inventory', ['useless-assignment', 'nested-ternary', 'duplicated-string-literal']],
  ['notifications.js', 'notifications', ['prefer-const', 'empty-function', 'redundant-boolean-literal']],
  ['reports.js', 'reports', ['var-instead-of-const', 'loose-equality', 'useless-assignment']],
  ['sessions.js', 'sessions', ['unused-variable', 'nested-ternary', 'prefer-const']],
  ['pricing.js', 'pricing', ['duplicated-string-literal', 'empty-function', 'redundant-boolean-literal']]
];

export const QUEUE = MODULES_DEF.flatMap(([file, , patterns], modIdx) =>
  patterns.map((pattern, patIdx) => {
    const seq = modIdx * 3 + patIdx + 1;
    const id = `DQ-${String(seq).padStart(2, '0')}`;
    const pMeta = PATTERNS[pattern];
    return {
      id,
      file,
      pattern,
      description: pMeta.description,
      expectedFix: pMeta.expectedFix
    };
  })
);

export function buildManifest() {
  const modules = [...new Set(QUEUE.map(e => e.file))];
  return {
    generatedBy: 'seed-deep-queue',
    totalIssues: QUEUE.length,
    modules,
    entries: QUEUE
  };
}

export function moduleSource(file) {
  const modTuple = MODULES_DEF.find(m => m[0] === file);
  if (!modTuple) {
    throw new Error('Unknown module file: ' + file);
  }
  const [, , patterns] = modTuple;
  const has = p => patterns.includes(p);

  // Modular code fragments keyed by pattern presence in the file's trio
  const varLine = has('var-instead-of-const') ? '  var total = 0;' : '  const total = 0;';
  const looseEq = has('loose-equality') ? "if (item.status == 'active')" : "if (item.status === 'active')";
  const unusedVar = has('unused-variable') ? '  const legacyCode = 999;' : '';
  const uselessAssign = has('useless-assignment') ? '  let ref = 0;\n  ref = 1;' : '  let ref = 1;';
  const nestedTernary = has('nested-ternary') ? '  const tierVal = amount > 100 ? (vip ? 20 : 10) : 0;' : '  const tierVal = amount > 100 ? 10 : 0;';
  const dupStr = has('duplicated-string-literal') ? '  const s1 = "approved";\n  const s2 = "approved";\n  const s3 = "approved";' : '  const statusMsg = "approved";';
  const preferConstLet = has('prefer-const') ? '  let retryLimit = 3;\n  return retryLimit;' : '  const retryLimit = 3;\n  return retryLimit;';
  const emptyFn = has('empty-function') ? 'export function auditLog() {}' : 'export function auditLog(msg) { return msg; }';
  const redBool = has('redundant-boolean-literal') ? '  return active == true;' : '  return Boolean(active);';

  return `// Generated module for ${file}
export function processDomainData(input) {
${varLine}
${unusedVar}
${uselessAssign}
  if (!input) return 0;
  for (const item of (input.items || [])) {
    ${looseEq} {
      total += (item.price || 1);
    }
  }
  return total;
}

export function evaluateMetrics(amount, vip) {
${nestedTernary}
${dupStr}
  return tierVal;
}

export function verifyState(active) {
${preferConstLet}
${redBool}
}

${emptyFn}
`;
}

export function writeQueue(dir, force = false) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const manifestPath = path.join(dir, 'manifest.json');
  if (fs.existsSync(manifestPath) && !force) {
    throw new Error('Queue already exists in ' + dir + '. Use --force to overwrite.');
  }

  const written = [];
  const modules = [...new Set(QUEUE.map(e => e.file))];
  for (const mod of modules) {
    const modPath = path.join(dir, mod);
    if (fs.existsSync(modPath) && !force) {
      throw new Error('Module already exists: ' + modPath + '. Use --force to overwrite.');
    }
    const content = moduleSource(mod);
    fs.writeFileSync(modPath, content, 'utf8');
    written.push(modPath);
  }

  const manifest = buildManifest();
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  written.push(manifestPath);

  return written;
}

// CLI guard
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const listFlag = args.includes('--list');
  const writeFlag = args.includes('--write');
  const forceFlag = args.includes('--force');

  if (listFlag) {
    console.log(JSON.stringify(buildManifest(), null, 2));
  } else if (writeFlag) {
    const targetDir = path.join('target-queue');
    try {
      const paths = writeQueue(targetDir, forceFlag);
      console.log('Successfully wrote deep queue to ' + targetDir + ':');
      for (const p of paths) {
        console.log('  - ' + p);
      }
    } catch (err) {
      console.error('Error writing deep queue:', err.message);
      process.exit(1);
    }
  } else {
    console.log('Usage: node scripts/seed-deep-queue.mjs [--list | --write [--force]]');
  }
}
