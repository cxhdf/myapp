import test from 'node:test';
import assert from 'node:assert/strict';

import { BOX_DAYS, MAX_BOX, emptyEntry, recordReview, isDue, dueEntries, boxLabel } from '../app/core/srs.js';

const DAY = 86400000;
const NOW = 1_800_000_000_000;

test('答对推进盒子，间隔按 0/1/3/7/15 天', () => {
  let entry = recordReview(null, true, NOW);
  assert.equal(entry.box, 1);
  assert.equal(entry.dueAt, NOW + DAY);
  assert.equal(entry.mastered, false);

  entry = recordReview(entry, true, NOW);
  assert.equal(entry.box, 2);
  assert.equal(entry.dueAt, NOW + 3 * DAY);

  entry = recordReview(entry, true, NOW);
  assert.equal(entry.box, 3);
  assert.equal(entry.dueAt, NOW + 7 * DAY);
  assert.deepEqual(BOX_DAYS, [0, 1, 3, 7, 15]);
});

test('连续答对到顶盒即掌握', () => {
  let entry = null;
  for (let i = 0; i < 6; i += 1) entry = recordReview(entry, true, NOW);
  assert.equal(entry.box, MAX_BOX);
  assert.equal(entry.mastered, true);
  assert.equal(isDue(entry, NOW + 365 * DAY), false, '掌握后不再进复习');
});

test('答错回到第 1 盒并立即到期', () => {
  let entry = recordReview(null, true, NOW);
  entry = recordReview(entry, true, NOW);
  assert.equal(entry.box, 2);
  entry = recordReview(entry, false, NOW);
  assert.equal(entry.box, 0);
  assert.equal(entry.dueAt, NOW);
  assert.equal(entry.wrong, 1);
  assert.equal(isDue(entry, NOW), true);
});

test('计数正确累计', () => {
  let entry = null;
  entry = recordReview(entry, true, NOW);
  entry = recordReview(entry, false, NOW);
  entry = recordReview(entry, true, NOW);
  assert.deepEqual([entry.seen, entry.correct, entry.wrong], [3, 2, 1]);
});

test('到期筛选与排序', () => {
  const progress = {
    a: { ...emptyEntry(), seen: 1, box: 0, dueAt: NOW - 1000 },
    b: { ...emptyEntry(), seen: 1, box: 0, dueAt: NOW - 5000 },
    c: { ...emptyEntry(), seen: 1, box: 3, dueAt: NOW + DAY },
    d: { ...emptyEntry(), seen: 2, mastered: true, dueAt: NOW - 9000 },
    e: emptyEntry(),
  };
  const due = dueEntries(progress, NOW);
  assert.deepEqual(due.map((item) => item.qid), ['b', 'a']);
});

test('盒子文案', () => {
  assert.equal(boxLabel(0), '今天再练');
  assert.equal(boxLabel(1), '1 天后再练');
  assert.equal(boxLabel(4), '已掌握');
});
