import test from 'node:test';
import assert from 'node:assert/strict';

import { runBankChecks, MIN_PER_UNIT } from '../tools/check-bank.mjs';

test('题库结构与答案全部合法', () => {
  const { errors } = runBankChecks();
  assert.deepEqual(errors, [], `题库校验未通过：\n${errors.join('\n')}`);
});

test('每个单元至少 3 题', () => {
  const { stats } = runBankChecks();
  assert.ok(stats.total >= 200, `总题量偏少：${stats.total}`);
  assert.ok(MIN_PER_UNIT >= 3);
});

test('三科都有题库，语文数学覆盖一到六年级', () => {
  const { index } = runBankChecks();
  const subjects = new Set(index.terms.map((term) => term.subject));
  assert.deepEqual([...subjects].sort(), ['chinese', 'english', 'math']);

  for (const subject of ['chinese', 'math']) {
    const grades = new Set(index.terms.filter((t) => t.subject === subject).map((t) => t.grade));
    assert.deepEqual([...grades].sort(), [1, 2, 3, 4, 5, 6], `${subject} 未覆盖一到六年级`);
    const terms = new Set(index.terms.filter((t) => t.subject === subject).map((t) => t.term));
    assert.deepEqual([...terms].sort(), [1, 2], `${subject} 未覆盖上下册`);
  }

  const englishGrades = new Set(index.terms.filter((t) => t.subject === 'english').map((t) => t.grade));
  assert.deepEqual([...englishGrades].sort(), [3, 4, 5, 6], '英语应覆盖三到六年级');
});

test('英语有两套教材版本，且每个年级都有', () => {
  const { index } = runBankChecks();
  const english = index.terms.filter((t) => t.subject === 'english');
  const editions = new Set(english.map((t) => t.edition));
  assert.deepEqual([...editions].sort(), ['gz', 'pep']);
  for (const edition of ['pep', 'gz']) {
    const grades = new Set(english.filter((t) => t.edition === edition).map((t) => t.grade));
    assert.deepEqual([...grades].sort(), [3, 4, 5, 6], `${edition} 缺少年级`);
  }
});
