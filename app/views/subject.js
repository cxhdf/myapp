/** 科目页：册次切换 + 单元闯关路径 + 自由练习 */

import { store } from '../store.js';
import { loadIndex, loadBank, termsFor, unitQuestions } from '../core/bank.js';
import { starsPercent } from '../core/stars.js';
import { termProgress, EXAM_SIZE } from '../core/exam.js';
import { icon, starsText, esc, toast, ring } from '../ui.js';
import { SUBJECTS, termLabel, cnNumber, pageHead, errorCard, bindNav } from './parts.js';

export async function render(ctx) {
  const subject = ctx.params.subject;
  const meta = SUBJECTS[subject];
  if (!meta) return errorCard(`未知科目：${subject}`);

  const state = store.get();
  const profile = store.activeProfile();
  const settings = state.settings;
  const edition = subject === 'english' ? settings.englishEdition : null;

  let index;
  try {
    index = await loadIndex();
  } catch (err) {
    return errorCard(err.message);
  }

  const list = termsFor(index, subject, { edition });
  if (!list.length) return errorCard('这一科还没有题库');

  const term = list.find((item) => item.id === ctx.params.term) || list[list.length - 1];
  const bank = await loadBank(term);
  const progress = termProgress(profile, {
    subject,
    termId: term.id,
    history: profile.history,
    units: bank.units,
  });
  const stars = progress.stars;

  const units = bank.units.map((unit, index2) => {
    const questions = unitQuestions(bank, unit.id);
    return {
      ...unit,
      count: questions.length,
      best: { stars: progress.unitStars(unit.id) },
      locked: !progress.unlocked.has(unit.id),
      order: index2 + 1,
    };
  });

  const isEnglish = subject === 'english';
  const grades = [...new Set(list.map((item) => item.grade))].sort((a, b) => a - b);
  const findTerm = (grade, termNo) => list.find((item) => item.grade === grade && item.term === termNo);
  const root = document.createElement('div');
  root.className = 'stack fade-in';
  root.innerHTML = `
    ${pageHead(`${meta.name} · ${termLabel(term)}`, { back: '/home' })}

    <div class="term-switch">
      ${grades.map((grade) => `<button class="term-switch__btn" data-grade="${grade}"
        aria-pressed="${grade === term.grade}">${cnNumber(grade)}年级</button>`).join('')}
    </div>

    <div class="seg" style="max-width:240px">
      ${[1, 2].map((termNo) => `<button class="seg__btn" data-term="${termNo}"
        aria-pressed="${term.term === termNo}">${termNo === 1 ? '上册' : '下册'}</button>`).join('')}
    </div>

    ${isEnglish ? `<div class="row row--between card card--pad" style="padding:10px 12px">
      <span class="small muted">教材版本</span>
      <div class="seg-inline">
        <button data-edition="pep" aria-pressed="${edition === 'pep'}">人教版 PEP</button>
        <button data-edition="gz" aria-pressed="${edition === 'gz'}">广州版</button>
      </div>
    </div>` : ''}

    <section class="card card--pad row" style="gap:16px">
      <div class="goal-ring" style="width:72px;height:72px">
        ${ring(starsPercent(stars, units.length), { size: 72, stroke: 9 })}
        <div class="goal-ring__text" style="font-size:14px">${stars}<small>/ ${units.length * 3}</small></div>
      </div>
      <div class="grow stack" style="gap:4px">
        <p class="bold">${progress.passed ? '本册已全通关' : `本册收集 ${stars} 颗星`}</p>
        <p class="small muted">${progress.passed
    ? '期末考试已通过，所有单元都是 3 颗星'
    : '完成一个单元最多 3 颗；够 1 颗星解锁下一关'}</p>
        <button class="btn btn--accent btn--sm" data-nav="#/quiz/${subject}/${term.id}/all" style="align-self:flex-start">
          ${icon('sparkle', 16)} 自由练习（跨单元）
        </button>
      </div>
    </section>

    <section class="card card--pad exam-card ${progress.passed ? 'exam-card--passed' : ''}">
      <div class="row row--between" style="gap:12px">
        <div class="grow stack" style="gap:2px">
          <p class="bold">${progress.passed ? '🎉 期末考试已通过' : '📝 期末考试'}</p>
          <p class="small muted">${progress.passed
    ? '本册全部单元已满星，可以随时再考一次'
    : `${EXAM_SIZE} 题 · 正确率 ≥90% 直接通关本册，所有单元一次性满星`}</p>
          ${progress.exam && !progress.passed
    ? `<p class="small muted">上次考了 ${Math.round(progress.exam.rate * 100)}%，再来一次就到 90% 了</p>` : ''}
        </div>
        <button class="btn ${progress.passed ? '' : 'btn--primary'} btn--sm nowrap"
          data-nav="#/quiz/${subject}/${term.id}/exam?mode=exam">${progress.passed ? '再考一次' : '开始考试'}</button>
      </div>
    </section>

    <div class="unit-path">
      ${units.map((unit) => `
        <button class="unit-node ${unit.locked ? 'unit-node--locked' : ''} ${unit.best.stars ? 'unit-node--done' : ''}"
          data-unit="${unit.id}" aria-disabled="${unit.locked}">
          <span class="unit-node__dot">${unit.locked ? '🔒' : unit.best.stars ? '✓' : unit.order}</span>
          <span class="grow">
            <span class="unit-node__title" style="display:block">${esc(unit.title)}</span>
            <span class="unit-node__meta">${esc(unit.focus || '')} · ${unit.count} 题</span>
          </span>
          <span class="nowrap">${starsText(unit.best.stars)}</span>
        </button>`).join('')}
    </div>
  `;

  bindNav(root);

  function go(grade, termNo) {
    const target = findTerm(grade, termNo);
    if (!target) {
      toast('这一册还没有题库');
      return;
    }
    if (target.id !== term.id) location.hash = `#/subject/${subject}/${target.id}`;
  }

  root.querySelectorAll('[data-grade]').forEach((btn) => {
    btn.addEventListener('click', () => go(Number(btn.dataset.grade), term.term));
  });
  root.querySelectorAll('[data-term]').forEach((btn) => {
    btn.addEventListener('click', () => go(term.grade, Number(btn.dataset.term)));
  });
  root.querySelectorAll('[data-edition]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.setSettings({ englishEdition: btn.dataset.edition });
      const next = termsFor(index, 'english', { edition: btn.dataset.edition })
        .find((item) => item.grade === term.grade && item.term === term.term) || null;
      location.hash = `#/subject/english/${next ? next.id : ''}`;
      if (!next) setTimeout(() => { location.hash = '#/subject/english/'; }, 0);
    });
  });
  root.querySelectorAll('[data-unit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const unit = units.find((item) => item.id === btn.dataset.unit);
      if (unit?.locked) {
        toast('先拿到上一单元 1 颗星，就能解锁这里');
        return;
      }
      location.hash = `#/quiz/${subject}/${term.id}/${btn.dataset.unit}`;
    });
  });

  return root;
}
