import test from 'node:test';
import assert from 'node:assert/strict';

import {
  dayKey, todaySummary, dailySeries, overallAccuracy, subjectBreakdown,
  unitAccuracy, totalMinutes, activeDayCount, lastNDays,
} from '../app/core/stats.js';

const DAY = 86400000;
const NOW = new Date(2026, 4, 20, 12, 0, 0).getTime();
const at = (daysAgo) => NOW - daysAgo * DAY;

const HISTORY = [
  { at: at(0), subject: 'chinese', term: 'g3t1', unit: 'u1', total: 10, correct: 8, ms: 60000, stars: 2 },
  { at: at(0), subject: 'math', term: 'g3t1', unit: 'u2', total: 10, correct: 10, ms: 90000, stars: 3 },
  { at: at(1), subject: 'chinese', term: 'g3t1', unit: 'u1', total: 8, correct: 4, ms: 30000, stars: 0 },
  { at: at(3), subject: 'english', term: 'g3t1', unit: 'u1', total: 6, correct: 5, ms: 40000, stars: 1 },
];

test('dayKey 按本地时区切日', () => {
  assert.equal(dayKey(new Date(2026, 4, 20, 23, 59).getTime()), '2026-05-20');
  assert.equal(dayKey(new Date(2026, 4, 21, 0, 1).getTime()), '2026-05-21');
});

test('今日汇总只统计当天', () => {
  const today = todaySummary(HISTORY, NOW);
  assert.equal(today.sessions, 2);
  assert.equal(today.total, 20);
  assert.equal(today.correct, 18);
  assert.equal(today.ms, 150000);
  assert.equal(today.rate, 0.9);
});

test('每日曲线补齐空白日期', () => {
  const series = dailySeries(HISTORY, 5, NOW);
  assert.equal(series.length, 5);
  assert.equal(series.at(-1).day, '2026-05-20');
  assert.equal(series.at(-1).total, 20);
  assert.equal(series.at(-2).total, 8);
  assert.equal(series[0].total, 0);
  assert.equal(series[0].rate, null, '没练的日子正确率为 null');
});

test('空数据不报错', () => {
  const series = dailySeries([], 7, NOW);
  assert.equal(series.length, 7);
  assert.equal(overallAccuracy([]), 0);
  assert.deepEqual(subjectBreakdown({}, () => null), []);
  assert.equal(totalMinutes([]), 0);
  assert.equal(activeDayCount([]), 0);
});

test('总正确率', () => {
  assert.equal(overallAccuracy(HISTORY), 27 / 34);
});

test('科目掌握度按 qid 归属聚合', () => {
  const progress = {
    'chinese-g3t1-u1-s1': { seen: 2, correct: 2, wrong: 0, mastered: true },
    'chinese-g3t1-u1-s2': { seen: 1, correct: 0, wrong: 1, mastered: false },
    'math-g3t1-u1-s1': { seen: 4, correct: 3, wrong: 1, mastered: false },
  };
  const subjectOf = (qid) => (qid.startsWith('chinese') ? 'chinese' : qid.startsWith('math') ? 'math' : null);
  const list = subjectBreakdown(progress, subjectOf);
  const chinese = list.find((item) => item.subject === 'chinese');
  assert.equal(chinese.seen, 3);
  assert.equal(chinese.correct, 2);
  assert.equal(chinese.questions, 2);
  assert.equal(chinese.mastery, 0.5);
  assert.equal(list.length, 2);
});

test('单元正确率只统计同科同册', () => {
  const list = unitAccuracy(HISTORY, 'chinese', 'g3t1');
  assert.equal(list.length, 1);
  assert.equal(list[0].unit, 'u1');
  assert.equal(list[0].total, 18);
  assert.equal(list[0].attempts, 2);
});

test('累计分钟与学习天数', () => {
  assert.equal(totalMinutes(HISTORY), 4);
  assert.equal(activeDayCount(HISTORY), 3);
});

test('lastNDays 顺序正确', () => {
  const days = lastNDays(3, NOW);
  assert.deepEqual(days, ['2026-05-18', '2026-05-19', '2026-05-20']);
});
