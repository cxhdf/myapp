/** 期末考试规则与派生状态 */

import { unitBest, totalStars, unlockedUnits } from './stars.js';

export const EXAM_SIZE = 20;
export const EXAM_PASS_RATE = 0.9;

export function examRecord(profile, termId) {
  return profile?.exams?.[termId] || null;
}

export function isExamPassed(profile, termId) {
  return Boolean(examRecord(profile, termId)?.passed);
}

/**
 * 一册书的学习状态：期末考试通过则整册直接满星、全部解锁
 * @returns {{passed:boolean, unlocked:Set<string>, stars:number, unitStars:(id:string)=>number, exam:object|null}}
 */
export function termProgress(profile, { subject, termId, history = [], units = [] }) {
  const passed = isExamPassed(profile, termId);
  const exam = examRecord(profile, termId);
  if (passed) {
    return {
      passed,
      exam,
      unlocked: new Set(units.map((unit) => unit.id)),
      stars: units.length * 3,
      unitStars: () => 3,
    };
  }
  return {
    passed,
    exam,
    unlocked: unlockedUnits(units, history, subject, termId),
    stars: totalStars(history, subject, termId),
    unitStars: (unitId) => unitBest(history, subject, termId, unitId).stars,
  };
}

export function examRate(correct, total) {
  return total ? correct / total : 0;
}

export function examVerdict(correct, total) {
  const rate = examRate(correct, total);
  return { rate, passed: rate >= EXAM_PASS_RATE, need: Math.ceil(total * EXAM_PASS_RATE) };
}
