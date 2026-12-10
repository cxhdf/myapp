import test from 'node:test';
import assert from 'node:assert/strict';

import { buildRound, buildFreeRound, unitQuestions, roundFromIds, termsNeeded } from '../app/core/bank.js';

function fakeBank() {
  const units = ['u1', 'u2', 'u3'].map((id) => ({ id, title: id }));
  const questions = [];
  for (const unit of units) {
    for (let i = 0; i < 6; i += 1) {
      questions.push({
        id: `${unit.id}-q${i}`, unit: unit.id, skill: 's', type: 'fill', input: 'number',
        stem: `${unit.id} 第 ${i} 题`, answer: ['1'], explain: '解析',
      });
    }
  }
  return { id: 'test', units, questions, all: questions };
}

test('组卷数量与去重', () => {
  const bank = fakeBank();
  const round = buildRound({ bank, unitId: 'u1', size: 4, rng: () => 0.5 });
  assert.equal(round.length, 4);
  assert.equal(new Set(round.map((q) => q.id)).size, 4);
  assert.ok(round.every((q) => q.unit === 'u1'));
});

test('题目不足时取全部', () => {
  const bank = fakeBank();
  const round = buildRound({ bank, unitId: 'u1', size: 50 });
  assert.equal(round.length, 6);
});

test('优先没做过的题', () => {
  const bank = fakeBank();
  const progress = {};
  for (const question of unitQuestions(bank, 'u1').slice(0, 5)) {
    progress[question.id] = { seen: 3, correct: 3, wrong: 0, mastered: true, box: 4 };
  }
  const round = buildRound({ bank, unitId: 'u1', size: 1, progress, rng: () => 0.99 });
  assert.ok(!progress[round[0].id], `不该优先已掌握的题：${round[0].id}`);
});

test('错得多的题优先', () => {
  const bank = fakeBank();
  const questions = unitQuestions(bank, 'u1');
  const progress = {
    [questions[0].id]: { seen: 5, correct: 1, wrong: 4, mastered: false, box: 0 },
    [questions[1].id]: { seen: 5, correct: 5, wrong: 0, mastered: false, box: 3 },
  };
  const round = buildRound({ bank, unitId: 'u1', size: 1, progress, rng: () => 0.5 });
  assert.equal(round[0].id, questions[0].id);
});

test('自由练习覆盖多个单元', () => {
  const bank = fakeBank();
  const round = buildFreeRound({ bank, size: 9, rng: () => 0.5 });
  const units = new Set(round.map((q) => q.unit));
  assert.equal(round.length, 9);
  assert.equal(units.size, 3);
});

test('按 id 组复习题，跨册也能找到', () => {
  const a = fakeBank();
  const b = { ...fakeBank(), all: [...a.all, { id: 'other', unit: 'u9', type: 'fill', answer: ['1'] }] };
  const round = roundFromIds([a, b], ['u1-q0', 'other'], { rng: () => 0.5 });
  assert.equal(round.length, 2);
});

test('不存在的 id 被忽略', () => {
  const round = roundFromIds([fakeBank()], ['nope']);
  assert.equal(round.length, 0);
});

test('复习只加载用到科目的册次', () => {
  const index = {
    terms: [
      { id: 'chinese-g1t1', subject: 'chinese' },
      { id: 'chinese-g2t1', subject: 'chinese' },
      { id: 'math-g1t1', subject: 'math' },
      { id: 'english-pep-g3t1', subject: 'english' },
    ],
  };
  const progress = {
    a: { subject: 'math' },
    b: { subject: 'math' },
  };
  assert.deepEqual(termsNeeded(index, progress).map((t) => t.id), ['math-g1t1']);
  assert.equal(termsNeeded(index, {}).length, 0);
});

test('进度里缺少科目时退回加载全部册次', () => {
  const index = { terms: [{ id: 'a', subject: 'chinese' }, { id: 'b', subject: 'math' }] };
  assert.equal(termsNeeded(index, { x: { seen: 1 } }).length, 2);
});
