/** 科目页：册次切换 + 单元闯关路径 + 自由练习 */

import { store } from '../store.js';
import { loadIndex, loadBank, termsFor, unitQuestions } from '../core/bank.js';
import { unitBest, unlockedUnits, totalStars, starsPercent } from '../core/stars.js';
import { icon, starsText, esc, toast, ring } from '../ui.js';
import { SUBJECTS, termLabel, pageHead, errorCard, bindNav } from './parts.js';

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
  const unlocked = unlockedUnits(bank.units, profile.history, subject, term.id);
  const stars = totalStars(profile.history, subject, term.id);

  const units = bank.units.map((unit, index2) => {
    const questions = unitQuestions(bank, unit.id);
    return {
      ...unit,
      count: questions.length,
      best: unitBest(profile.history, subject, term.id, unit.id),
      locked: !unlocked.has(unit.id),
      order: index2 + 1,
    };
  });

  const isEnglish = subject === 'english';
  const root = document.createElement('div');
  root.className = 'stack fade-in';
  root.innerHTML = `
    ${pageHead(`${meta.name} · ${termLabel(term)}`, { back: '/home' })}

    <div class="term-switch">
      ${list.map((item) => `<button class="term-switch__btn" data-term="${item.id}"
        aria-pressed="${item.id === term.id}">${termLabel(item)}</button>`).join('')}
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
        <p class="bold">本册收集 ${stars} 颗星</p>
        <p class="small muted">完成一个单元最多 3 颗；够 1 颗星解锁下一关</p>
        <button class="btn btn--accent btn--sm" data-nav="#/quiz/${subject}/${term.id}/all" style="align-self:flex-start">
          ${icon('sparkle', 16)} 自由练习（跨单元）
        </button>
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
  const activeTerm = root.querySelector('.term-switch__btn[aria-pressed="true"]');
  if (activeTerm && activeTerm.parentElement) {
    const wrap = activeTerm.parentElement;
    wrap.scrollLeft = Math.max(0, activeTerm.offsetLeft - wrap.clientWidth / 2 + activeTerm.offsetWidth / 2);
  }
  root.querySelectorAll('[data-term]').forEach((btn) => {
    btn.addEventListener('click', () => {
      location.hash = `#/subject/${subject}/${btn.dataset.term}`;
    });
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
