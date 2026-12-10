import test from 'node:test';
import assert from 'node:assert/strict';

import { judge, hasResponse, answerText } from '../app/core/grade.js';
import { normalizeAnswer, isSameAnswer, sameNumber, cnToNum } from '../app/core/text.js';

test('单选：正确 / 错误 / 未作答', () => {
  const q = { type: 'single', options: ['róng', 'rǒng', 'yóng'], answer: ['róng'] };
  assert.equal(judge(q, { choices: [0] }).ok, true);
  assert.equal(judge(q, { choices: [1] }).ok, false);
  assert.equal(judge(q, { choices: [] }).ok, false);
  assert.equal(judge(q, {}).given, '未作答');
});

test('单选：全角与空格不影响判分', () => {
  const q = { type: 'single', options: ['Ａ　Ｂ', 'C'], answer: ['Ａ　Ｂ'] };
  assert.equal(judge(q, { choices: [0] }).ok, true);
});

test('多选：必须完全一致，顺序无关', () => {
  const q = { type: 'multi', options: ['甲', '乙', '丙', '丁'], answer: ['甲', '丙'] };
  assert.equal(judge(q, { choices: [0, 2] }).ok, true);
  assert.equal(judge(q, { choices: [2, 0] }).ok, true, '顺序不影响');
  assert.equal(judge(q, { choices: [0] }).ok, false, '少选算错');
  assert.equal(judge(q, { choices: [0, 1, 2] }).ok, false, '多选算错');
});

test('判断：对 / 错', () => {
  const q = { type: 'judge', options: ['对', '错'], answer: ['错'] };
  assert.equal(judge(q, { choices: [1] }).ok, true);
  assert.equal(judge(q, { choices: [0] }).ok, false);
});

test('填空：数字与中文数字互认', () => {
  const q = { type: 'fill', input: 'number', answer: ['84'] };
  assert.equal(judge(q, { text: '84' }).ok, true);
  assert.equal(judge(q, { text: ' 84 ' }).ok, true);
  assert.equal(judge(q, { text: '８４' }).ok, true, '全角数字');
  assert.equal(judge(q, { text: '八十四' }).ok, true, '中文数字');
  assert.equal(judge(q, { text: '83' }).ok, false);
});

test('填空：多个可接受答案 + 英文大小写', () => {
  const q = { type: 'fill', input: 'text', answer: ['apple', '苹果'] };
  assert.equal(judge(q, { text: 'Apple' }).ok, true);
  assert.equal(judge(q, { text: '苹果' }).ok, true);
  assert.equal(judge(q, { text: 'apples' }).ok, false);
});

test('填空：分数答案', () => {
  const q = { type: 'fill', input: 'text', answer: ['3/5'] };
  assert.equal(judge(q, { text: '3/5' }).ok, true);
  assert.equal(judge(q, { text: '3 / 5' }).ok, true);
  assert.equal(judge(q, { text: '4/5' }).ok, false);
});

test('排序：必须完全对位', () => {
  const q = { type: 'order', tokens: ['我', '爱', '学习'], answer: ['我', '爱', '学习'] };
  assert.equal(judge(q, { order: ['我', '爱', '学习'] }).ok, true);
  assert.equal(judge(q, { order: ['爱', '我', '学习'] }).ok, false);
  assert.equal(judge(q, { order: ['我', '爱'] }).ok, false, '少一块算错');
});

test('配对：缺一不可', () => {
  const q = { type: 'match', pairs: [['apple', '苹果'], ['book', '书']] };
  assert.equal(judge(q, { links: { apple: '苹果', book: '书' } }).ok, true);
  assert.equal(judge(q, { links: { apple: '苹果' } }).ok, false);
  assert.equal(judge(q, { links: { apple: '书', book: '苹果' } }).ok, false);
});

test('听力题与单选判分一致', () => {
  const q = { type: 'listen', audio: 'banana', options: ['apple', 'banana'], answer: ['banana'] };
  assert.equal(judge(q, { choices: [1] }).ok, true);
});

test('hasResponse 判断是否可提交', () => {
  assert.equal(hasResponse({ type: 'single', options: ['a'] }, { choices: [0] }), true);
  assert.equal(hasResponse({ type: 'single', options: ['a'] }, {}), false);
  assert.equal(hasResponse({ type: 'fill' }, { text: '  ' }), false);
  assert.equal(hasResponse({ type: 'fill' }, { text: '3' }), true);
  assert.equal(hasResponse({ type: 'order', answer: ['a', 'b'] }, { order: ['a'] }), false);
  assert.equal(hasResponse({ type: 'order', answer: ['a', 'b'] }, { order: ['a', 'b'] }), true);
  assert.equal(hasResponse({ type: 'match', pairs: [['a', 'b']] }, { links: {} }), false);
  assert.equal(hasResponse({ type: 'match', pairs: [['a', 'b']] }, { links: { a: 'b' } }), true);
});

test('answerText 可读文本', () => {
  assert.equal(answerText({ type: 'single', answer: ['甲'] }), '甲');
  assert.equal(answerText({ type: 'order', answer: ['我', '爱'] }), '我 爱');
  assert.equal(answerText({ type: 'match', pairs: [['a', 'b']] }), 'a→b');
});

test('填空：拼音带不带声调都算对', () => {
  const q = { type: 'fill', input: 'text', answer: ['piàn'] };
  assert.equal(judge(q, { text: 'piàn' }).ok, true);
  assert.equal(judge(q, { text: 'pian' }).ok, true, '不打声调也接受');
  assert.equal(judge(q, { text: 'PIAN' }).ok, true);
  assert.equal(judge(q, { text: 'pia' }).ok, false);
});

test('填空：中文答案', () => {
  const q = { type: 'fill', input: 'text', answer: ['比喻'] };
  assert.equal(judge(q, { text: '比喻' }).ok, true);
  assert.equal(judge(q, { text: ' 比喻 ' }).ok, true);
  assert.equal(judge(q, { text: '拟人' }).ok, false);
});

test('文本工具：归一化与中文数字', () => {
  assert.equal(normalizeAnswer(' Ａ　Ｂ '), 'ab');
  assert.equal(isSameAnswer('Apple', ['apple']), true);
  assert.equal(sameNumber('十二', '12'), true);
  assert.equal(cnToNum('一百零五'), 105);
  assert.equal(cnToNum('abc'), null);
});
