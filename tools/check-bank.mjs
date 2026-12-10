/** 题库校验：字段完整、答案合法、id 唯一、题量达标、无外链 */

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { TYPES } from '../app/core/grade.js';
import { GENERATORS, expandBank } from '../app/core/mathgen.js';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DATA = join(ROOT, 'app', 'data');

export const MIN_PER_UNIT = 3;
export const MIN_TOTAL = { chinese: 140, english: 60, math: 40 };

const readJSON = (file) => JSON.parse(readFileSync(file, 'utf8'));

function checkQuestion(question, units, errors, where) {
  const at = `${where} ${question.id || '(无 id)'}`;
  if (!question.id || typeof question.id !== 'string') errors.push(`${at}：缺少 id`);
  if (!question.unit || !units.has(question.unit)) errors.push(`${at}：unit 不存在（${question.unit}）`);
  if (!question.skill) errors.push(`${at}：缺少 skill`);
  if (!question.stem || !String(question.stem).trim()) errors.push(`${at}：缺少题干`);
  if (!TYPES.includes(question.type)) errors.push(`${at}：未知题型 ${question.type}`);
  if (!Array.isArray(question.answer) || question.answer.length === 0) errors.push(`${at}：缺少答案`);
  if (!question.explain || !String(question.explain).trim()) errors.push(`${at}：缺少解析`);
  if (question.difficulty && ![1, 2, 3].includes(question.difficulty)) errors.push(`${at}：难度只能是 1/2/3`);
  if (/https?:\/\//i.test(JSON.stringify(question))) errors.push(`${at}：出现外链`);

  const answer = question.answer || [];
  if (['single', 'judge', 'listen', 'multi'].includes(question.type)) {
    if (!Array.isArray(question.options) || question.options.length < 2) errors.push(`${at}：选项不足 2 个`);
    for (const item of answer) {
      if (!(question.options || []).includes(item)) errors.push(`${at}：答案「${item}」不在选项里`);
    }
    if (question.type === 'multi' && answer.length < 2) errors.push(`${at}：多选题答案应 ≥2`);
  }
  if (question.type === 'listen' && !question.audio) errors.push(`${at}：听力题缺少 audio`);
  if (question.type === 'fill') {
    if (!['number', 'text', 'letters'].includes(question.input)) errors.push(`${at}：fill 需要 input`);
  }
  if (question.type === 'order') {
    if (!Array.isArray(question.tokens) || question.tokens.length < 2) errors.push(`${at}：排序题 tokens 不足`);
    const sortedTokens = [...(question.tokens || [])].sort().join('|');
    const sortedAnswer = [...answer].sort().join('|');
    if (sortedTokens !== sortedAnswer) errors.push(`${at}：排序答案与词块不一致`);
  }
  if (question.type === 'match') {
    if (!Array.isArray(question.pairs) || question.pairs.length < 2) errors.push(`${at}：配对题 pairs 不足`);
    for (const pair of question.pairs || []) {
      if (!Array.isArray(pair) || pair.length !== 2) errors.push(`${at}：pairs 每项应为 [左, 右]`);
    }
  }
}

export function runBankChecks() {
  const errors = [];
  const stats = { total: 0, bySubject: {}, byTerm: [] };
  const index = readJSON(join(DATA, 'index.json'));
  const allIds = new Set();

  for (const term of index.terms) {
    let bank;
    try {
      bank = readJSON(join(ROOT, term.file));
    } catch (err) {
      errors.push(`${term.id}：题库文件读不到（${term.file}）：${err.code || err.message}`);
      continue;
    }
    const where = term.id;
    if (bank.subject !== term.subject) errors.push(`${where}：subject 不一致`);
    if (bank.grade !== term.grade) errors.push(`${where}：grade 不一致`);
    if (bank.term !== term.term) errors.push(`${where}：term 不一致`);
    if (!Array.isArray(bank.units) || bank.units.length === 0) {
      errors.push(`${where}：没有单元`);
      continue;
    }

    const units = new Set(bank.units.map((unit) => unit.id));
    if (units.size !== bank.units.length) errors.push(`${where}：单元 id 重复`);
    for (const unit of bank.units) {
      if (!unit.title) errors.push(`${where}/${unit.id}：缺少单元标题`);
    }

    const questions = Array.isArray(bank.questions) ? bank.questions : [];
    for (const question of questions) checkQuestion(question, units, errors, where);

    for (const template of bank.templates || []) {
      if (!GENERATORS[template.gen]) errors.push(`${where}：未知生成器 ${template.gen}`);
      if (!units.has(template.unit)) errors.push(`${where}：模板 ${template.id} 的单元不存在`);
    }

    let generated = [];
    try {
      generated = expandBank(bank);
    } catch (err) {
      errors.push(`${where}：生成题目失败 ${err.message}`);
    }
    for (const question of generated) checkQuestion(question, units, errors, where);

    const all = [...questions, ...generated];
    for (const question of all) {
      if (allIds.has(question.id)) errors.push(`${where}：题目 id 全局重复 ${question.id}`);
      allIds.add(question.id);
    }

    const perUnit = new Map(bank.units.map((unit) => [unit.id, 0]));
    for (const question of all) perUnit.set(question.unit, (perUnit.get(question.unit) || 0) + 1);
    for (const [unitId, count] of perUnit) {
      if (count < MIN_PER_UNIT) errors.push(`${where}/${unitId}：只有 ${count} 题，至少 ${MIN_PER_UNIT} 题`);
    }

    const realUnits = bank.units.length;
    if (term.units !== realUnits) errors.push(`${where}：index 里写 ${term.units} 个单元，实际 ${realUnits} 个`);

    stats.total += all.length;
    stats.bySubject[bank.subject] = (stats.bySubject[bank.subject] || 0) + all.length;
    stats.byTerm.push({ id: where, units: realUnits, questions: all.length });
  }

  for (const [subject, minimum] of Object.entries(MIN_TOTAL)) {
    const actual = stats.bySubject[subject] || 0;
    if (actual < minimum) errors.push(`${subject}：总题量 ${actual}，低于门槛 ${minimum}`);
  }

  return { errors, stats, index };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { errors, stats } = runBankChecks();
  for (const item of stats.byTerm) {
    console.log(`${item.id.padEnd(20)} ${String(item.units).padStart(2)} 单元 ${String(item.questions).padStart(4)} 题`);
  }
  console.log(`\n总计 ${stats.total} 题：${Object.entries(stats.bySubject).map(([k, v]) => `${k} ${v}`).join('，')}`);
  if (errors.length) {
    for (const error of errors) console.error(`错误：${error}`);
    console.error(`\n题库校验失败：${errors.length} 个问题`);
    process.exit(1);
  }
  console.log('题库校验通过');
}
