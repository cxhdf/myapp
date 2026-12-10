import test from 'node:test';
import assert from 'node:assert/strict';

import { EXAM_SIZE, EXAM_PASS_RATE, examVerdict, isExamPassed, termProgress } from '../app/core/exam.js';
import { buildExamRound } from '../app/core/bank.js';
import { totalStars } from '../app/core/stars.js';
import { createStore, createMemoryBackend } from '../app/store.js';

const UNITS = [{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }];
const ENTRY = (unit, stars) => ({ subject: 'math', term: 'math-g3t1', unit, stars, correct: 8, total: 10, at: 1 });

test('考试规则：20 题、90% 通过', () => {
  assert.equal(EXAM_SIZE, 20);
  assert.equal(EXAM_PASS_RATE, 0.9);
  assert.equal(examVerdict(18, 20).passed, true, '90% 应该通过');
  assert.equal(examVerdict(17, 20).passed, false, '85% 不通过');
  assert.equal(examVerdict(17, 20).need, 18);
  assert.equal(examVerdict(0, 0).passed, false);
});

test('未考试时沿用普通星级与解锁', () => {
  const profile = { history: [ENTRY('u1', 1)] };
  const progress = termProgress(profile, {
    subject: 'math', termId: 'math-g3t1', history: profile.history, units: UNITS,
  });
  assert.equal(progress.passed, false);
  assert.equal(progress.stars, 1);
  assert.equal(progress.unitStars('u1'), 1);
  assert.equal(progress.unitStars('u2'), 0);
  assert.equal(progress.unlocked.has('u1'), true);
  assert.equal(progress.unlocked.has('u2'), true, '拿到 1 星解锁下一关');
  assert.equal(progress.unlocked.has('u3'), false);
});

test('考试通过后整册满星、全部解锁', () => {
  const profile = { history: [], exams: { 'math-g3t1': { passed: true, rate: 0.95, at: 2 } } };
  const progress = termProgress(profile, {
    subject: 'math', termId: 'math-g3t1', history: [], units: UNITS,
  });
  assert.equal(progress.passed, true);
  assert.equal(progress.stars, 9, '3 个单元 × 3 星');
  assert.deepEqual([...progress.unlocked].sort(), ['u1', 'u2', 'u3']);
  assert.equal(progress.unitStars('u3'), 3, '没做过的单元也算满星');
});

test('考试成绩写入存档，通过后不会因为再考砸而撤销', () => {
  const backend = createMemoryBackend();
  const store = createStore({ backend, key: 'exam-test' });
  store.init();

  const fail = store.recordExam('math-g3t1', { correct: 15, total: 20 });
  assert.equal(fail.passed, false);
  assert.equal(fail.attempts, 1);
  assert.equal(isExamPassed(store.activeProfile(), 'math-g3t1'), false);

  const pass = store.recordExam('math-g3t1', { correct: 19, total: 20 });
  assert.equal(pass.passed, true);
  assert.equal(pass.passedNow, true);
  assert.equal(isExamPassed(store.activeProfile(), 'math-g3t1'), true);

  const again = store.recordExam('math-g3t1', { correct: 10, total: 20 });
  assert.equal(again.passed, true, '通过记录保持');
  assert.equal(again.passedNow, false);
  assert.equal(again.attempts, 3);
});

test('考试通过状态会跟着存档一起保存和恢复', () => {
  const backend = createMemoryBackend();
  const store = createStore({ backend, key: 'exam-persist' });
  store.init();
  store.recordExam('chinese-g3t1', { correct: 18, total: 20 });

  const restored = createStore({ backend, key: 'exam-persist' });
  restored.init();
  assert.equal(isExamPassed(restored.activeProfile(), 'chinese-g3t1'), true);
  assert.equal(restored.activeProfile().exams['chinese-g3t1'].attempts, 1);
});

test('考试题覆盖每个单元且不重复', () => {
  const bank = {
    units: ['u1', 'u2', 'u3', 'u4'].map((id) => ({ id, title: id })),
    all: [],
  };
  let seq = 0;
  for (const unit of bank.units) {
    for (let i = 0; i < 10; i += 1) {
      seq += 1;
      bank.all.push({ id: `${unit.id}-q${i}`, unit: unit.id, type: 'fill', answer: ['1'], stem: `题${seq}` });
    }
  }
  const round = buildExamRound({ bank, size: 20, rng: () => 0.42 });
  assert.equal(round.length, 20);
  assert.equal(new Set(round.map((q) => q.id)).size, 20);
  const units = new Set(round.map((q) => q.unit));
  assert.deepEqual([...units].sort(), ['u1', 'u2', 'u3', 'u4'], '每个单元都要考到');
});

test('考试记录不污染本册星数', () => {
  const history = [
    { subject: 'math', term: 'math-g3t1', unit: 'exam', stars: 3, at: 1 },
    ENTRY('u1', 2),
  ];
  assert.equal(totalStars(history, 'math', 'math-g3t1'), 2);
});
