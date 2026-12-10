/** 题库装载、筛选与组卷 */

import { expandBank } from './mathgen.js';
import { shuffle } from './text.js';

const DATA_BASE = './app/data/';
const bankCache = new Map();
let indexCache = null;

async function fetchJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`题库读取失败：${url} (${res.status})`);
  return res.json();
}

export function subjectOfTerm(term) {
  return term.subject;
}

export async function loadIndex() {
  if (indexCache) return indexCache;
  const data = await fetchJSON(`${DATA_BASE}index.json`);
  if (!Array.isArray(data.terms)) throw new Error('题库索引缺少 terms');
  indexCache = data;
  return data;
}

export function clearCache() {
  indexCache = null;
  bankCache.clear();
}

export async function loadBank(term) {
  const key = term.file;
  if (bankCache.has(key)) return bankCache.get(key);
  const bank = await fetchJSON(`${DATA_BASE}${term.file.replace(/^app\/data\//, '')}`);
  bank.units = Array.isArray(bank.units) ? bank.units : [];
  bank.questions = Array.isArray(bank.questions) ? bank.questions : [];
  bank.id = bank.id || term.id;
  const generated = expandBank(bank);
  bank.all = [...bank.questions, ...generated];
  const map = new Map();
  for (const question of bank.all) {
    question.subject = bank.subject;
    map.set(question.id, question);
  }
  bank.byId = map;
  bankCache.set(key, bank);
  return bank;
}

export async function loadTermById(termId) {
  const index = await loadIndex();
  const term = index.terms.find((item) => item.id === termId);
  if (!term) throw new Error(`找不到册次：${termId}`);
  return { term, bank: await loadBank(term) };
}

export function termsFor(index, subject, { edition = null } = {}) {
  return index.terms
    .filter((item) => item.subject === subject)
    .filter((item) => (edition ? item.edition === edition : true))
    .sort((a, b) => (a.grade - b.grade) || (a.term - b.term));
}

export function unitQuestions(bank, unitId) {
  return bank.all.filter((question) => question.unit === unitId);
}

/** 只挑出进度里出现过的科目对应的册次，避免每次复习都下载全部题库 */
export function termsNeeded(index, progress = {}) {
  const entries = Object.values(progress || {});
  if (!entries.length) return [];
  const subjects = new Set();
  let unknown = false;
  for (const entry of entries) {
    if (entry && typeof entry.subject === 'string' && entry.subject) subjects.add(entry.subject);
    else unknown = true;
  }
  if (unknown) return index.terms;
  return index.terms.filter((term) => subjects.has(term.subject));
}

export function questionsByIds(bank, ids = []) {
  return ids.map((id) => bank.byId.get(id)).filter(Boolean);
}

function weightOf(question, progress, rng) {
  const entry = progress?.[question.id];
  if (!entry) return 1.5 + rng() * 0.3;
  if (entry.mastered) return 0.35 + rng() * 0.2;
  const rate = entry.seen ? entry.correct / entry.seen : 0;
  const penalty = entry.wrong > 0 ? 0.35 : 0;
  return 1.5 - rate + penalty + rng() * 0.25;
}

/**
 * 组一轮题：优先没做过的、错得多的，保证不重复。
 * @param {{bank:object, unitId:string, size?:number, progress?:object, rng?:Function}} options
 */
export function buildRound({ bank, unitId, size = 10, progress = {}, rng = Math.random }) {
  const pool = unitQuestions(bank, unitId).map((question) => ({
    question,
    weight: weightOf(question, progress, rng),
  }));
  pool.sort((a, b) => b.weight - a.weight);
  const picked = pool.slice(0, Math.min(size, pool.length)).map((item) => item.question);
  return shuffle(picked, rng);
}

/** 自由练习：跨单元抽题，每个单元尽量都有 */
export function buildFreeRound({ bank, size = 12, progress = {}, rng = Math.random }) {
  const byUnit = new Map();
  for (const question of bank.all) {
    if (!byUnit.has(question.unit)) byUnit.set(question.unit, []);
    byUnit.get(question.unit).push(question);
  }
  const perUnit = Math.max(1, Math.ceil(size / Math.max(1, byUnit.size)));
  const picked = [];
  for (const list of byUnit.values()) {
    const sorted = list
      .map((question) => ({ question, weight: weightOf(question, progress, rng) }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, perUnit)
      .map((item) => item.question);
    picked.push(...sorted);
  }
  return shuffle(picked, rng).slice(0, size);
}

/** 期末考试：整册抽题，每个单元都照顾到 */
export function buildExamRound({ bank, size = 20, rng = Math.random }) {
  const byUnit = new Map();
  for (const question of bank.all) {
    if (!byUnit.has(question.unit)) byUnit.set(question.unit, []);
    byUnit.get(question.unit).push(question);
  }
  if (!byUnit.size) return [];
  const unitIds = [...byUnit.keys()];
  const perUnit = Math.max(1, Math.floor(size / unitIds.length));
  const picked = [];
  const used = new Set();
  for (const unitId of unitIds) {
    const list = shuffle(byUnit.get(unitId), rng);
    for (const question of list.slice(0, perUnit)) {
      picked.push(question);
      used.add(question.id);
    }
  }
  const rest = shuffle(bank.all.filter((question) => !used.has(question.id)), rng);
  while (picked.length < size && rest.length) picked.push(rest.pop());
  return shuffle(picked, rng).slice(0, size);
}

/** 复习：把到期/错题 id 映射成题目 */export function roundFromIds(banks, ids, { size = 999, rng = Math.random } = {}) {
  const map = new Map();
  for (const bank of banks) {
    for (const question of bank.all) map.set(question.id, question);
  }
  const questions = ids.map((id) => map.get(id)).filter(Boolean);
  return shuffle(questions, rng).slice(0, size);
}

export function questionUnitTitle(bank, unitId) {
  return bank.units.find((unit) => unit.id === unitId)?.title || unitId;
}
