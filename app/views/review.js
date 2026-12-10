/** 复习页：今日到期队列 + 错题本（可标记掌握、删除） */

import { store } from '../store.js';
import { loadIndex, loadBank, termsNeeded } from '../core/bank.js';
import { dueEntries, wrongEntries, boxLabel } from '../core/srs.js';
import { setPendingReview } from '../core/session.js';
import { icon, esc, toast, emptyState } from '../ui.js';
import { pageHead, errorCard, bindNav, subjectMeta } from './parts.js';

let currentTab = 'due';
let currentSubject = 'all';

export async function render() {
  const state = store.get();
  const profile = store.activeProfile();

  let index;
  try {
    index = await loadIndex();
  } catch (err) {
    return errorCard(err.message);
  }

  const banks = await Promise.all(
    termsNeeded(index, profile.progress).map((term) => loadBank(term).catch(() => null)),
  );
  const questionMap = new Map();
  const subjectOf = new Map();
  for (const bank of banks.filter(Boolean)) {
    for (const question of bank.all) {
      questionMap.set(question.id, question);
      subjectOf.set(question.id, bank.subject);
    }
  }
  for (const [qid, entry] of Object.entries(profile.progress)) {
    if (entry.subject && !subjectOf.has(qid)) subjectOf.set(qid, entry.subject);
  }

  const due = dueEntries(profile.progress).filter((item) => questionMap.has(item.qid));
  const wrong = wrongEntries(profile.progress).filter((item) => questionMap.has(item.qid));

  const filterList = (list) => (currentSubject === 'all'
    ? list
    : list.filter((item) => subjectOf.get(item.qid) === currentSubject));

  const dueList = filterList(due);
  const wrongList = filterList(wrong);
  const list = currentTab === 'due' ? dueList : wrongList;

  const root = document.createElement('div');
  root.className = 'stack fade-in';
  root.innerHTML = `
    ${pageHead('复习')}

    <div class="seg" role="tablist">
      <button class="seg__btn" data-tab="due" aria-pressed="${currentTab === 'due'}">今日复习 ${due.length}</button>
      <button class="seg__btn" data-tab="wrong" aria-pressed="${currentTab === 'wrong'}">错题本 ${wrong.length}</button>
    </div>

    <div class="term-switch">
      ${['all', 'chinese', 'math', 'english'].map((key) => `<button class="term-switch__btn" data-subject="${key}"
        aria-pressed="${currentSubject === key}">${key === 'all' ? '全部' : subjectMeta(key).name}</button>`).join('')}
    </div>

    ${currentTab === 'due' ? `<section class="card card--pad row row--between">
      <div class="stack" style="gap:2px">
        <p class="bold">${dueList.length ? `今天到期 ${dueList.length} 题` : '今天没有到期的题'}</p>
        <p class="small muted">复习按记忆曲线安排，做对了就隔更久再来</p>
      </div>
      <button class="btn btn--primary btn--sm" data-act="start" ${dueList.length ? '' : 'disabled'}>开始复习</button>
    </section>` : ''}

    ${list.length ? `<div class="list">
      ${list.map((item) => {
        const question = questionMap.get(item.qid);
        const subject = subjectOf.get(item.qid);
        return `<div class="mistake-item" data-qid="${item.qid}">
          <p class="mistake-item__stem">${esc(question.stem)}</p>
          <p class="mistake-item__meta">
            <span class="chip">${esc(subjectMeta(subject).name)}</span>
            <span class="chip">${esc(question.skill || '')}</span>
            <span class="chip ${currentTab === 'due' ? 'chip--accent' : 'chip--danger'}">${currentTab === 'due' ? boxLabel(item.box) : `错 ${item.wrong} 次`}</span>
            <span class="chip">答案：${esc((question.answer || []).join(' / '))}</span>
          </p>
          <div class="mistake-item__actions">
            <button class="btn btn--sm" data-act="practice" data-qid="${item.qid}">${icon('pencil', 14)} 练这题</button>
            <button class="btn btn--sm" data-act="master" data-qid="${item.qid}">标记已掌握</button>
            <button class="btn btn--sm btn--danger" data-act="remove" data-qid="${item.qid}">删除</button>
          </div>
        </div>`;
      }).join('')}
    </div>` : `<div class="card">${emptyState(
    currentTab === 'due' ? '暂时没有要复习的题' : '错题本是空的',
    currentTab === 'due' ? '多练几关，系统会自动安排复习' : '答错的题会出现在这里',
  )}</div>`}
  `;

  bindNav(root);

  root.querySelectorAll('[data-tab]').forEach((btn) => btn.addEventListener('click', () => {
    currentTab = btn.dataset.tab;
    rerender(root);
  }));
  root.querySelectorAll('[data-subject]').forEach((btn) => btn.addEventListener('click', () => {
    currentSubject = btn.dataset.subject;
    rerender(root);
  }));

  root.querySelector('[data-act="start"]')?.addEventListener('click', () => {
    const questions = dueList.slice(0, 20).map((item) => questionMap.get(item.qid)).filter(Boolean);
    if (!questions.length) return;
    setPendingReview({ questions, at: Date.now() });
    location.hash = '#/quiz/mix/review/review?mode=review';
  });

  root.querySelectorAll('[data-act="practice"]').forEach((btn) => btn.addEventListener('click', () => {
    const question = questionMap.get(btn.dataset.qid);
    if (!question) return;
    setPendingReview({ questions: [question], at: Date.now() });
    location.hash = '#/quiz/mix/review/review?mode=review';
  }));

  root.querySelectorAll('[data-act="master"]').forEach((btn) => btn.addEventListener('click', () => {
    const qid = btn.dataset.qid;
    store.update((state2) => {
      const profile2 = state2.profiles.find((p) => p.id === state2.activeProfileId) || state2.profiles[0];
      if (profile2.progress[qid]) profile2.progress[qid].mastered = true;
    });
    toast('已标记为掌握');
    rerender(root);
  }));

  root.querySelectorAll('[data-act="remove"]').forEach((btn) => btn.addEventListener('click', () => {
    const qid = btn.dataset.qid;
    store.update((state2) => {
      const profile2 = state2.profiles.find((p) => p.id === state2.activeProfileId) || state2.profiles[0];
      delete profile2.progress[qid];
    });
    toast('已从复习里移除');
    rerender(root);
  }));

  async function rerender(container) {
    const next = await render();
    container.replaceWith(next);
  }

  return root;
}
