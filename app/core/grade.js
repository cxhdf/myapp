/** 判分：按题型给出是否答对，以及标准答案与用户答案的可读文本 */

import { isSameAnswer, isSameAnswerLoose, normalizeAnswer, sameNumber } from './text.js';

export const TYPES = ['single', 'multi', 'judge', 'fill', 'order', 'match', 'listen'];

export const TYPE_LABEL = {
  single: '单选题',
  multi: '多选题',
  judge: '判断题',
  fill: '填空题',
  order: '排序题',
  match: '配对题',
  listen: '听力题',
};

function optionText(question, index) {
  return String(question.options?.[index] ?? '');
}

export function answerText(question) {
  const { type, answer = [] } = question;
  if (type === 'order') return answer.join(' ');
  if (type === 'match') {
    return (question.pairs || []).map(([left, right]) => `${left}→${right}`).join('，');
  }
  return answer.join(' / ');
}

/**
 * @param {object} question
 * @param {object} response
 *   single/multi/judge/listen: { choices: number[] }
 *   fill: { text: string }
 *   order: { order: string[] }
 *   match: { links: Record<string, string> }  // 左 -> 右
 * @returns {{ok:boolean, expected:string, given:string}}
 */
export function judge(question, response = {}) {
  switch (question.type) {
    case 'single':
    case 'judge':
    case 'listen': {
      const picked = response.choices || [];
      const chosen = picked.map((i) => optionText(question, i));
      const ok = chosen.length === 1 && isSameAnswer(chosen[0], question.answer?.[0]);
      return { ok, expected: answerText(question), given: chosen.join(' / ') || '未作答' };
    }
    case 'multi': {
      const picked = [...new Set(response.choices || [])].sort((a, b) => a - b);
      const chosen = picked.map((i) => optionText(question, i));
      const target = [...(question.answer || [])].map(normalizeAnswer).sort();
      const got = chosen.map(normalizeAnswer).sort();
      const ok = target.length > 0 && target.length === got.length && target.every((v, i) => v === got[i]);
      return { ok, expected: answerText(question), given: chosen.join(' / ') || '未作答' };
    }
    case 'fill': {
      const text = String(response.text ?? '');
      const expected = question.answer || [];
      const ok = question.input === 'number'
        ? expected.some((item) => sameNumber(text, item))
        : expected.some((item) => isSameAnswerLoose(text, item));
      return { ok, expected: answerText(question), given: text.trim() || '未作答' };
    }
    case 'order': {
      const given = response.order || [];
      const expected = question.answer || [];
      const ok = given.length === expected.length && expected.every((token, i) => given[i] === token);
      return { ok, expected: expected.join(' '), given: given.join(' ') || '未作答' };
    }
    case 'match': {
      const links = response.links || {};
      const pairs = question.pairs || [];
      const ok = pairs.length > 0 && pairs.every(([left, right]) => links[left] === right);
      const given = Object.entries(links).map(([k, v]) => `${k}→${v}`).join('，') || '未作答';
      return { ok, expected: answerText(question), given };
    }
    default:
      return { ok: false, expected: answerText(question), given: '不支持的题型' };
  }
}

/** 判断作答是否"已经填了内容"（用于禁用检查按钮） */
export function hasResponse(question, response = {}) {
  switch (question.type) {
    case 'fill': return String(response.text ?? '').trim().length > 0;
    case 'order': return (response.order || []).length === (question.answer || []).length;
    case 'match': return Object.keys(response.links || {}).length === (question.pairs || []).length;
    default: return (response.choices || []).length > 0;
  }
}
