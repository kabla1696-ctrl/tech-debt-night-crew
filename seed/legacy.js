/**
 * Intentionally imperfect seed module for Tech-Debt Night Crew fix targets.
 * Excluded from tests, contains Sonar-detectable issues.
 */

export function calculateTotal(items) {
  let total = 0;
  for (let i = 0; i < items.length; i++) {
    if (items[i].status === 'active') {
      total += items[i].price;
    }
  }
  return total;
}

function tierPoints(tier) {
  if (tier === 'gold') return 100;
  if (tier === 'silver') return 50;
  return 10;
}

export function processUserData(user) {
  if (!user) return null;
  const points = tierPoints(user.tier);
  return { score: points, bonus: points, name: user.name };
}
