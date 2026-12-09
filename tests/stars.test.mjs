import test from 'node:test';
import assert from 'node:assert/strict';

import { starsFor, unitBest, unlockedUnits, totalStars, starsPercent, STAR_THRESHOLDS } from '../app/core/stars.js';

const UNITS = [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }];
const entry = (unit, stars, at = 1) => ({ subject: 'chinese', term: 'g1t1', unit, stars, correct: 8, total: 10, at });

test('星级阈值', () => {
  assert.deepEqual(STAR_THRESHOLDS, [0.6, 0.8, 0.95]);
  assert.equal(starsFor(10, 10), 3);
  assert.equal(starsFor(9, 10), 2);
  assert.equal(starsFor(8, 10), 2);
  assert.equal(starsFor(7, 10), 1);
  assert.equal(starsFor(6, 10), 1);
  assert.equal(starsFor(5, 10), 0);
  assert.equal(starsFor(0, 0), 0);
  assert.equal(starsFor(1, 1), 3);
});

test('单元最好成绩', () => {
  const history = [entry('u1', 1, 10), entry('u1', 3, 20), entry('u2', 2, 30)];
  assert.equal(unitBest(history, 'chinese', 'g1t1', 'u1').stars, 3);
  assert.equal(unitBest(history, 'chinese', 'g1t1', 'u9').stars, 0);
});

test('解锁：只有第一单元开放时', () => {
  const unlocked = unlockedUnits(UNITS, [], 'chinese', 'g1t1');
  assert.deepEqual([...unlocked], ['u1']);
});

test('解锁：上一单元拿到 1 星后开放下一关', () => {
  const unlocked = unlockedUnits(UNITS, [entry('u1', 1)], 'chinese', 'g1t1');
  assert.equal(unlocked.has('u1'), true);
  assert.equal(unlocked.has('u2'), true);
  assert.equal(unlocked.has('u3'), false, '不能跳关');
});

test('解锁：做过的单元保持开放（避免卡死）', () => {
  const unlocked = unlockedUnits(UNITS, [entry('u3', 0)], 'chinese', 'g1t1');
  assert.equal(unlocked.has('u3'), true);
});

test('解锁只认同一册同一科', () => {
  const other = [{ subject: 'math', term: 'g1t1', unit: 'u1', stars: 3, correct: 8, total: 10, at: 1 }];
  const unlocked = unlockedUnits(UNITS, other, 'chinese', 'g1t1');
  assert.equal(unlocked.has('u2'), false);
});

test('总星数取每单元最高', () => {
  const history = [entry('u1', 1, 1), entry('u1', 3, 2), entry('u2', 2, 3)];
  assert.equal(totalStars(history, 'chinese', 'g1t1'), 5);
  assert.equal(starsPercent(5, 3), 5 / 9);
});
