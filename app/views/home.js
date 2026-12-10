/** 首页：今日概览 + 三科入口 + 继续上次 */

import { store } from '../store.js';
import { loadIndex } from '../core/bank.js';
import { dueEntries, wrongEntries } from '../core/srs.js';
import { todaySummary, totalMinutes } from '../core/stats.js';
import { icon, ring, esc } from '../ui.js';
import {
  SUBJECTS, termLabel, currentTermFor, greeting, errorCard, bindNav,
} from './parts.js';

export async function render() {
  const state = store.get();
  const profile = store.activeProfile();
  const settings = state.settings;
  const history = profile.history;

  let index;
  try {
    index = await loadIndex();
  } catch (err) {
    return errorCard(err.message);
  }

  const today = todaySummary(history);
  const goal = Math.max(1, Number(settings.dailyGoal) || 30);
  const progress = Math.min(1, today.total / goal);
  const due = dueEntries(profile.progress);
  const wrong = wrongEntries(profile.progress);
  const streak = profile.streak;

  const subjects = Object.keys(SUBJECTS).map((key) => {
    const term = currentTermFor(index, key, {
      edition: key === 'english' ? settings.englishEdition : null,
      history,
      lastSession: settings.lastSession,
      gradeLevel: settings.gradeLevel,
    });
    const units = term?.units || 0;
    const passed = term ? Boolean(profile.exams?.[term.id]?.passed) : false;
    const doneUnits = passed ? units : new Set(
      history
        .filter((item) => item.subject === key && item.stars > 0 && item.unit !== 'exam')
        .map((item) => item.unit),
    ).size;
    return { key, term, units, doneUnits, passed };
  });

  const last = settings.lastSession;
  const lastTerm = last
    ? index.terms.find((item) => item.id === last.term)
    : null;
  const continueHref = last && lastTerm
    ? `#/quiz/${last.subject}/${last.term}/${last.unit}`
    : `#/subject/chinese/${subjects[0]?.term?.id || 'chinese-g1t1'}`;
  const continueTitle = last && lastTerm
    ? `继续：${SUBJECTS[last.subject]?.name || ''} ${termLabel(lastTerm)}`
    : '开始今天的练习';
  const continueSub = last && lastTerm
    ? `上次练到 ${last.unitName || '这一单元'}`
    : `${termLabel(subjects[0]?.term)} · 从第一单元开始，10 题一组`;

  const root = document.createElement('div');
  root.className = 'stack fade-in';
  root.innerHTML = `
    <section class="home-hero">
      <div class="grow">
        <p class="home-hero__sub">${greeting()}，${esc(profile.name)}</p>
        <p class="home-hero__name">${today.total ? `今天已经做了 ${today.total} 题` : '今天还没开始哦'}</p>
        <p class="home-hero__sub">🔥 连续 ${streak.days} 天 · 累计 ${totalMinutes(history)} 分钟</p>
      </div>
      <div class="home-hero__avatar" aria-hidden="true">${esc(profile.avatar)}</div>
    </section>

    <section class="card goal-card">
      <div class="goal-ring">
        ${ring(progress)}
        <div class="goal-ring__text">${today.total}<small>/ ${goal} 题</small></div>
      </div>
      <div class="grow stack" style="gap:6px">
        <p class="bold">今日目标</p>
        <p class="small muted">${progress >= 1 ? '目标完成，真棒！' : `还差 ${Math.max(0, goal - today.total)} 题就完成啦`}</p>
        <div class="progress"><div class="progress__bar" style="width:${Math.round(progress * 100)}%"></div></div>
      </div>
    </section>

    <button class="continue-card" data-nav="${continueHref}" aria-label="${esc(continueTitle)}">
      <span class="chip chip--accent">${icon('arrow', 16)}</span>
      <span class="grow">
        <span class="bold" style="display:block">${esc(continueTitle)}</span>
        <span class="small" style="opacity:.8">${esc(continueSub)}</span>
      </span>
      ${icon('arrow', 20)}
    </button>

    <section class="subject-grid">
      ${subjects.map((item) => {
        const meta = SUBJECTS[item.key];
        const percent = item.units ? Math.round((item.doneUnits / item.units) * 100) : 0;
        return `<button class="subject-card subject--${item.key}" data-nav="#/subject/${item.key}/${item.term?.id || ''}">
          <span class="subject-card__icon" aria-hidden="true">${meta.icon}</span>
          <span class="subject-card__body">
            <span class="subject-card__name">${meta.name}</span>
            <span class="subject-card__meta">${item.term ? termLabel(item.term) : '暂无内容'} · ${item.passed ? '🏆 已通关' : `已完成 ${item.doneUnits}/${item.units} 单元`}</span>
            <span class="subject-card__bar progress"><span class="progress__bar" style="width:${percent}%"></span></span>
          </span>
        </button>`;
      }).join('')}
    </section>

    <button class="card card--pad row row--between" data-nav="#/review" style="width:100%;text-align:left">
      <span class="row">
        <span class="chip ${due.length ? 'chip--accent' : 'chip--brand'}">${icon('review', 16)}</span>
        <span class="stack" style="gap:0">
          <span class="bold">${due.length ? `今天该复习 ${due.length} 题` : '复习与错题本'}</span>
          <span class="small muted">${due.length ? '趁热打铁，记牢不容易忘' : wrong.length ? `错题本里有 ${wrong.length} 道待巩固` : '暂时没有要复习的题'}</span>
        </span>
      </span>
      ${icon('arrow', 18)}
    </button>
  `;
  bindNav(root);
  return root;
}
