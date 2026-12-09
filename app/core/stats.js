/** 统计聚合：全部是纯函数，输入 history / progress，输出图表用数据 */

export const DAY = 86400000;

export function dayKey(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayKey(now = Date.now()) {
  return dayKey(now);
}

export function lastNDays(n, now = Date.now()) {
  const out = [];
  const base = new Date(now);
  base.setHours(0, 0, 0, 0);
  for (let i = n - 1; i >= 0; i -= 1) {
    out.push(dayKey(base.getTime() - i * DAY));
  }
  return out;
}

export function todaySummary(history = [], now = Date.now()) {
  const key = todayKey(now);
  let total = 0;
  let correct = 0;
  let ms = 0;
  let sessions = 0;
  for (const item of history) {
    if (dayKey(item.at) !== key) continue;
    total += item.total;
    correct += item.correct;
    ms += item.ms;
    sessions += 1;
  }
  return { total, correct, ms, sessions, rate: total ? correct / total : 0 };
}

export function dailySeries(history = [], days = 30, now = Date.now()) {
  const keys = lastNDays(days, now);
  const map = new Map(keys.map((key) => [key, { day: key, total: 0, correct: 0, ms: 0 }]));
  for (const item of history) {
    const key = dayKey(item.at);
    const slot = map.get(key);
    if (!slot) continue;
    slot.total += item.total;
    slot.correct += item.correct;
    slot.ms += item.ms;
  }
  return keys.map((key) => {
    const slot = map.get(key);
    return { ...slot, rate: slot.total ? slot.correct / slot.total : null };
  });
}

export function overallAccuracy(history = []) {
  let total = 0;
  let correct = 0;
  for (const item of history) {
    total += item.total;
    correct += item.correct;
  }
  return total ? correct / total : 0;
}

/** 按科目聚合（需要 qid -> subject 的映射） */
export function subjectBreakdown(progress = {}, subjectOfQuestion) {
  const acc = new Map();
  for (const [qid, entry] of Object.entries(progress)) {
    const subject = subjectOfQuestion(qid);
    if (!subject) continue;
    const slot = acc.get(subject) || { subject, seen: 0, correct: 0, wrong: 0, mastered: 0, questions: 0 };
    slot.seen += entry.seen;
    slot.correct += entry.correct;
    slot.wrong += entry.wrong;
    slot.mastered += entry.mastered ? 1 : 0;
    slot.questions += 1;
    acc.set(subject, slot);
  }
  return [...acc.values()].map((slot) => ({
    ...slot,
    rate: slot.seen ? slot.correct / slot.seen : 0,
    mastery: slot.questions ? slot.mastered / slot.questions : 0,
  }));
}

export function unitAccuracy(history = [], subject, term) {
  const map = new Map();
  for (const item of history) {
    if (item.subject !== subject) continue;
    if (term && item.term !== term) continue;
    const slot = map.get(item.unit) || { unit: item.unit, total: 0, correct: 0, attempts: 0 };
    slot.total += item.total;
    slot.correct += item.correct;
    slot.attempts += 1;
    map.set(item.unit, slot);
  }
  return [...map.values()].map((slot) => ({
    ...slot,
    rate: slot.total ? slot.correct / slot.total : 0,
  }));
}

export function totalMinutes(history = []) {
  const ms = history.reduce((sum, item) => sum + (item.ms || 0), 0);
  return Math.round(ms / 60000);
}

export function activeDayCount(history = []) {
  const set = new Set(history.map((item) => dayKey(item.at)));
  return set.size;
}

export function subjectStudyTime(history = []) {
  const map = new Map();
  for (const item of history) {
    map.set(item.subject, (map.get(item.subject) || 0) + (item.ms || 0));
  }
  return [...map.entries()].map(([subject, ms]) => ({ subject, ms }));
}
