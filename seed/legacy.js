/**
 * Intentionally imperfect seed module for Tech-Debt Night Crew fix targets.
 * Excluded from tests, contains Sonar-detectable issues.
 */

// Issue 1: Unused variable
const unusedConfig = { timeout: 5000, retries: 3 };

export function calculateTotal(items) {
  let total = 0;
  for (let i = 0; i < items.length; i++) {
    // Issue 2: == instead of ===
    if (items[i].status == 'active') {
      total += items[i].price;
    }
  }
  return total;
}

export function processUserData(user) {
  // TODO: Implement robust input sanitization
  if (!user) return null;
  
  // Issue 3: Duplicated block
  let score = 0;
  if (user.tier === 'gold') {
    score += 100;
  } else if (user.tier === 'silver') {
    score += 50;
  } else {
    score += 10;
  }

  let bonus = 0;
  if (user.tier === 'gold') {
    bonus += 100;
  } else if (user.tier === 'silver') {
    bonus += 50;
  } else {
    bonus += 10;
  }

  return { score, bonus, name: user.name };
}
