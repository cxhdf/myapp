import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { currentTermFor, termLabel } from '../app/views/parts.js';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const index = JSON.parse(readFileSync(join(ROOT, 'app', 'data', 'index.json'), 'utf8'));

test('新用户默认从三年级上册开始', () => {
  assert.equal(currentTermFor(index, 'chinese').id, 'chinese-g3t1');
  assert.equal(currentTermFor(index, 'math').id, 'math-g3t1');
  assert.equal(currentTermFor(index, 'english', { edition: 'pep' }).id, 'english-pep-g3t1');
});

test('设置里的年级决定默认册次', () => {
  assert.equal(currentTermFor(index, 'chinese', { gradeLevel: 1 }).id, 'chinese-g1t1');
  assert.equal(currentTermFor(index, 'math', { gradeLevel: 5 }).id, 'math-g5t1');
  assert.equal(currentTermFor(index, 'chinese', { gradeLevel: 6 }).id, 'chinese-g6t1');
});

test('年级超出现有题库时退回最高年级上册', () => {
  const small = {
    terms: [
      { id: 'math-g1t1', subject: 'math', grade: 1, term: 1 },
      { id: 'math-g2t1', subject: 'math', grade: 2, term: 1 },
    ],
  };
  assert.equal(currentTermFor(small, 'math', { gradeLevel: 6 }).id, 'math-g2t1');
});

test('英语跟随当前教材版本', () => {
  const gz = currentTermFor(index, 'english', { edition: 'gz' });
  assert.equal(gz.id, 'english-gz-g3t1');
  assert.equal(gz.edition, 'gz');
});

test('练得最多的册次优先', () => {
  const history = [
    { subject: 'math', term: 'math-g2t1' },
    { subject: 'math', term: 'math-g2t1' },
    { subject: 'math', term: 'math-g1t2' },
  ];
  assert.equal(currentTermFor(index, 'math', { history }).id, 'math-g2t1');
});

test('上次练习的册次优先于历史统计', () => {
  const history = [{ subject: 'chinese', term: 'chinese-g1t1' }];
  const term = currentTermFor(index, 'chinese', {
    history,
    lastSession: { subject: 'chinese', term: 'chinese-g2t2', unit: 'u1' },
  });
  assert.equal(term.id, 'chinese-g2t2');
});

test('别的科目的 lastSession 不影响本册次', () => {
  const term = currentTermFor(index, 'math', {
    lastSession: { subject: 'chinese', term: 'chinese-g1t1', unit: 'u1' },
  });
  assert.equal(term.id, 'math-g3t1');
});

test('册次文案格式统一', () => {
  assert.equal(termLabel({ grade: 3, term: 1 }), '三年级上册');
  assert.equal(termLabel({ grade: 1, term: 2 }), '一年级下册');
  assert.equal(termLabel(null), '');
});
