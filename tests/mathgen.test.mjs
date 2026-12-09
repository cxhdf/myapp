import test from 'node:test';
import assert from 'node:assert/strict';

import { expandTemplate, expandBank, GENERATORS, hashString, mulberry32 } from '../app/core/mathgen.js';

const META = { id: 'math-g3t1', subject: 'math', grade: 3, term: 1 };

test('同一个模板生成结果稳定（id 不变题不变）', () => {
  const template = { id: 'arith', unit: 'u1', skill: '加法', gen: 'arith', count: 5, params: { min: 10, max: 90 } };
  const a = expandTemplate(template, META);
  const b = expandTemplate(template, META);
  assert.deepEqual(a, b);
  assert.equal(a.length, 5);
  assert.equal(a[0].id, 'math-g3t1-arith-1');
});

test('不同种子产生不同题目', () => {
  const template = { id: 'arith', unit: 'u1', gen: 'arith', count: 40, params: { min: 10, max: 99 } };
  const questions = expandTemplate(template, META);
  const stems = new Set(questions.map((q) => q.stem));
  assert.ok(stems.size > 20, `题目重复过多：${stems.size}`);
});

test('所有生成题字段完整、答案可判分', () => {
  const template = { id: 'mix', unit: 'u1', gen: 'arith', count: 3 };
  const [question] = expandTemplate(template, META);
  assert.ok(question.stem.length > 0);
  assert.ok(Array.isArray(question.answer) && question.answer.length > 0);
  assert.ok(question.explain.length > 0);
  assert.equal(question.type, 'fill');
  assert.equal(question.input, 'number');
});

test('每个生成器都能出题且答案非空', () => {
  const cases = [
    ['arith', { min: 1, max: 20, op: '+' }],
    ['arith', { min: 1, max: 20, op: '-' }],
    ['arith', { min: 1, max: 9, op: '×' }],
    ['arith', { op: '÷' }],
    ['compare', { min: 1, max: 1000 }],
    ['unit', { pairs: [['米', '厘米', 100]] }],
    ['missing', { max: 100 }],
    ['missing', { max: 100, op: '-' }],
    ['perimeter', { shape: 'rect' }],
    ['perimeter', { shape: 'square' }],
    ['fraction', { den: 5 }],
    ['multiple', {}],
    ['multiple', { ask: 'quotient' }],
    ['word', { variant: 'buy' }],
    ['word', { variant: 'share' }],
    ['word', { variant: 'metro' }],
    ['word', { variant: 'dimsum' }],
  ];
  for (const [gen, params] of cases) {
    const built = GENERATORS[gen](mulberry32(hashString(gen + JSON.stringify(params))), params);
    assert.ok(built.stem, `${gen} 缺题干`);
    assert.ok(built.answer?.length, `${gen} 缺答案`);
    assert.ok(built.explain, `${gen} 缺解析`);
    assert.ok(['fill', 'single'].includes(built.type), `${gen} 题型异常`);
    if (built.type === 'single') {
      assert.ok(built.options.includes(built.answer[0]), `${gen} 答案不在选项里`);
    }
  }
});

test('减法不出负数、除法整除', () => {
  for (let i = 0; i < 50; i += 1) {
    const seed = hashString(`sub${i}`);
    const minus = GENERATORS.arith(mulberry32(seed), { min: 1, max: 50, op: '-' });
    const value = Number(minus.answer[0]);
    assert.ok(value >= 0, `减法出现负数：${minus.stem}`);

    const div = GENERATORS.arith(mulberry32(seed), { op: '÷' });
    const [a, b] = div.explain.match(/(\d+)\s*÷\s*(\d+)/).slice(1).map(Number);
    assert.equal(a % b, 0, `除法不整除：${div.stem}`);
  }
});

test('分数题答案在选项内', () => {
  for (let i = 0; i < 30; i += 1) {
    const q = GENERATORS.fraction(mulberry32(hashString(`frac${i}`)), {});
    assert.ok(q.options.includes(q.answer[0]));
  }
});

test('整册展开后 id 唯一', () => {
  const bank = {
    id: 'math-g1t1',
    templates: [
      { id: 'a', unit: 'u1', gen: 'arith', count: 4, params: { min: 1, max: 10 } },
      { id: 'b', unit: 'u2', gen: 'compare', count: 4, params: { max: 20 } },
      { id: 'c', unit: 'u3', gen: 'word', count: 3, params: { variant: 'buy' } },
    ],
  };
  const list = expandBank(bank);
  assert.equal(list.length, 11);
  assert.equal(new Set(list.map((q) => q.id)).size, list.length);
});

test('应用题带广州在地地名', () => {
  const questions = expandTemplate({ id: 'w', unit: 'u4', gen: 'word', count: 30, params: { variant: 'dimsum' } }, META);
  const hit = questions.filter((q) => /广州塔|花城广场|越秀公园|沙面|地铁三号线|珠江边/.test(q.stem));
  assert.ok(hit.length > 0);
});
