import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const QUEUE = [
  {
    id: 'DQ-01',
    file: 'billing.js',
    pattern: 'var-instead-of-const',
    description: 'Use of var instead of let or const',
    expectedFix: 'Replace var with const or let'
  },
  {
    id: 'DQ-02',
    file: 'billing.js',
    pattern: 'loose-equality',
    description: 'Use of loose equality operator == instead of ===',
    expectedFix: 'Replace == with ==='
  },
  {
    id: 'DQ-03',
    file: 'billing.js',
    pattern: 'unused-variable',
    description: 'Unused local variable declared inside function',
    expectedFix: 'Remove unused variable'
  },
  {
    id: 'DQ-04',
    file: 'inventory.js',
    pattern: 'var-instead-of-const',
    description: 'Use of var instead of let or const',
    expectedFix: 'Replace var with const or let'
  },
  {
    id: 'DQ-05',
    file: 'inventory.js',
    pattern: 'loose-equality',
    description: 'Use of loose equality operator == instead of ===',
    expectedFix: 'Replace == with ==='
  },
  {
    id: 'DQ-06',
    file: 'inventory.js',
    pattern: 'unused-variable',
    description: 'Unused local variable declared inside function',
    expectedFix: 'Remove unused variable'
  },
  {
    id: 'DQ-07',
    file: 'notifications.js',
    pattern: 'var-instead-of-const',
    description: 'Use of var instead of let or const',
    expectedFix: 'Replace var with const or let'
  },
  {
    id: 'DQ-08',
    file: 'notifications.js',
    pattern: 'loose-equality',
    description: 'Use of loose equality operator == instead of ===',
    expectedFix: 'Replace == with ==='
  },
  {
    id: 'DQ-09',
    file: 'notifications.js',
    pattern: 'unused-variable',
    description: 'Unused local variable declared inside function',
    expectedFix: 'Remove unused variable'
  },
  {
    id: 'DQ-10',
    file: 'reports.js',
    pattern: 'var-instead-of-const',
    description: 'Use of var instead of let or const',
    expectedFix: 'Replace var with const or let'
  },
  {
    id: 'DQ-11',
    file: 'reports.js',
    pattern: 'loose-equality',
    description: 'Use of loose equality operator == instead of ===',
    expectedFix: 'Replace == with ==='
  },
  {
    id: 'DQ-12',
    file: 'reports.js',
    pattern: 'unused-variable',
    description: 'Unused local variable declared inside function',
    expectedFix: 'Remove unused variable'
  },
  {
    id: 'DQ-13',
    file: 'sessions.js',
    pattern: 'var-instead-of-const',
    description: 'Use of var instead of let or const',
    expectedFix: 'Replace var with const or let'
  },
  {
    id: 'DQ-14',
    file: 'sessions.js',
    pattern: 'loose-equality',
    description: 'Use of loose equality operator == instead of ===',
    expectedFix: 'Replace == with ==='
  },
  {
    id: 'DQ-15',
    file: 'sessions.js',
    pattern: 'unused-variable',
    description: 'Unused local variable declared inside function',
    expectedFix: 'Remove unused variable'
  },
  {
    id: 'DQ-16',
    file: 'pricing.js',
    pattern: 'var-instead-of-const',
    description: 'Use of var instead of let or const',
    expectedFix: 'Replace var with const or let'
  },
  {
    id: 'DQ-17',
    file: 'pricing.js',
    pattern: 'loose-equality',
    description: 'Use of loose equality operator == instead of ===',
    expectedFix: 'Replace == with ==='
  },
  {
    id: 'DQ-18',
    file: 'pricing.js',
    pattern: 'unused-variable',
    description: 'Unused local variable declared inside function',
    expectedFix: 'Remove unused variable'
  }
];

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
  switch (file) {
    case 'billing.js':
      return `export function calculateBilling(items, taxRate) {
  var total = 0;
  var unusedLegacyVar = 42;
  for (const item of items) {
    if (item.status == 'active') {
      total += item.price * (1 + (taxRate || 0));
    }
  }
  return Number(total.toFixed(2));
}

export function validateInvoice(invoice) {
  if (!invoice) return false;
  return invoice.amount > 0 && invoice.status == 'approved';
}
`;
    case 'inventory.js':
      return `export function checkStock(inventory, sku) {
  var count = 0;
  var debugFlag = true;
  for (const item of inventory) {
    if (item.sku == sku) {
      count += item.qty;
    }
  }
  return count;
}

export function reserveItem(item, quantity) {
  if (!item) return false;
  return item.qty >= quantity && item.status == 'available';
}
`;
    case 'notifications.js':
      return `export function formatNotification(user, message) {
  var prefix = 'ALERT: ';
  var templateId = 101;
  if (user.role == 'admin') {
    return prefix + message;
  }
  return message;
}

export function sendAlert(user, alert) {
  if (!user || !alert) return false;
  return user.active == true;
}
`;
    case 'reports.js':
      return `export function summarizeReport(records) {
  var sum = 0;
  var legacyCounter = 99;
  for (const r of records) {
    if (r.type == 'sales') {
      sum += r.value;
    }
  }
  return sum;
}

export function validateReport(report) {
  if (!report) return false;
  return report.status == 'ready';
}
`;
    case 'sessions.js':
      return `export function validateSession(session) {
  var timeout = 3600;
  var oldToken = 'xyz';
  if (!session) return false;
  return session.active == true && session.duration < timeout;
}

export function refreshSession(session) {
  if (!session) return null;
  return { ...session, refreshed: true };
}
`;
    case 'pricing.js':
      return `export function calculateDiscount(price, tier) {
  var discount = 0;
  var baseFee = 5;
  if (tier == 'gold') {
    discount = price * 0.2;
  } else {
    discount = price * 0.05;
  }
  return Math.max(0, price - discount);
}

export function validatePricing(pricing) {
  if (!pricing) return false;
  return pricing.currency == 'USD';
}
`;
    default:
      throw new Error('Unknown module file: ' + file);
  }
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
