/** 间隔复习：5 盒 Leitner（0/1/3/7/15 天） */

export const BOX_DAYS = [0, 1, 3, 7, 15];
export const MAX_BOX = BOX_DAYS.length - 1;
const DAY = 86400000;

export function emptyEntry(now = Date.now()) {
  return { seen: 0, correct: 0, wrong: 0, box: 0, dueAt: 0, lastAt: 0, mastered: false };
}

/**
 * 一次作答后的进度条目
 * @param {object|null} entry 旧条目
 * @param {boolean} ok 是否答对
 * @param {number} now
 * @param {{dirty?: boolean}} options dirty=true 表示第一次遇到（答错也应该排进复习）
 */
export function recordReview(entry, ok, now = Date.now(), { dirty = false } = {}) {
  const base = entry ? { ...entry } : emptyEntry(now);
  base.seen += 1;
  base.lastAt = now;
  if (ok) {
    base.correct += 1;
    base.box = Math.min(base.box + 1, MAX_BOX);
    base.dueAt = now + BOX_DAYS[base.box] * DAY;
    if (base.box === MAX_BOX) base.mastered = true;
  } else {
    base.wrong += 1;
    base.box = 0;
    base.dueAt = now;
    base.mastered = false;
    if (dirty) base.seen = Math.max(1, base.seen);
  }
  return base;
}

export function isDue(entry, now = Date.now()) {
  if (!entry || entry.mastered) return false;
  if (entry.seen === 0) return false;
  return entry.dueAt <= now;
}

export function dueEntries(progress = {}, now = Date.now()) {
  return Object.entries(progress)
    .filter(([, entry]) => isDue(entry, now))
    .sort((a, b) => a[1].dueAt - b[1].dueAt)
    .map(([qid, entry]) => ({ qid, ...entry }));
}

export function wrongEntries(progress = {}) {
  return Object.entries(progress)
    .filter(([, entry]) => entry.wrong > 0 && !entry.mastered)
    .sort((a, b) => b[1].lastAt - a[1].lastAt)
    .map(([qid, entry]) => ({ qid, ...entry }));
}

export function boxLabel(box) {
  const days = BOX_DAYS[box] ?? 0;
  if (box >= MAX_BOX) return '已掌握';
  return days === 0 ? '今天再练' : `${days} 天后再练`;
}
