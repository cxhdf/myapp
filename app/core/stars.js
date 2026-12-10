/** 星级与解锁规则 */

export const STAR_THRESHOLDS = [0.6, 0.8, 0.95];
export const MIN_UNIT_SIZE = 8;

export function starsFor(correct, total) {
  if (!total || total <= 0) return 0;
  const rate = correct / total;
  let stars = 0;
  for (const threshold of STAR_THRESHOLDS) {
    if (rate >= threshold) stars += 1;
  }
  return stars;
}

/** 某单元历史最好成绩 */
export function unitBest(history = [], subject, term, unitId) {
  let best = { stars: 0, correct: 0, total: 0, at: 0 };
  for (const item of history) {
    if (item.subject !== subject || item.unit !== unitId) continue;
    if (term && item.term !== term) continue;
    if (item.stars > best.stars || (item.stars === best.stars && item.at > best.at)) {
      best = { stars: item.stars, correct: item.correct, total: item.total, at: item.at };
    }
  }
  return best;
}

/**
 * 单元解锁：第一个单元永远开放；其余需要上一单元至少 1 星，或该单元已有练习记录。
 * @returns {Set<string>} 已解锁的单元 id
 */
export function unlockedUnits(units = [], history = [], subject, term) {
  const unlocked = new Set();
  const played = new Map();
  for (const item of history) {
    if (item.subject === subject && item.term === term) {
      played.set(item.unit, (played.get(item.unit) || 0) + 1);
    }
  }
  units.forEach((unit, index) => {
    const prev = units[index - 1];
    const prevBest = prev ? unitBest(history, subject, term, prev.id) : null;
    if (index === 0 || played.has(unit.id) || (prevBest && prevBest.stars >= 1)) {
      unlocked.add(unit.id);
    }
  });
  // 已解锁单元后面若断档，允许下一单元也跟着解锁，避免孩子被卡住
  let reachable = true;
  for (let i = 0; i < units.length; i += 1) {
    if (!unlocked.has(units[i].id)) reachable = false;
    if (reachable) unlocked.add(units[i].id);
    else if (i > 0 && !unlocked.has(units[i].id)) break;
  }
  return unlocked;
}

export function totalStars(history = [], subject, term) {
  const seen = new Map();
  for (const item of history) {
    if (item.subject !== subject) continue;
    if (term && item.term !== term) continue;
    if (item.unit === 'exam') continue;
    seen.set(item.unit, Math.max(seen.get(item.unit) || 0, item.stars || 0));
  }
  let sum = 0;
  for (const value of seen.values()) sum += value;
  return sum;
}

export function starsPercent(total, units) {
  if (!units) return 0;
  return Math.min(1, total / (units * 3));
}
