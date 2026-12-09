/** 视图共享部件与小工具 */

import { icon, esc } from '../ui.js';
import { termsFor } from '../core/bank.js';

export const SUBJECTS = {
  chinese: { key: 'chinese', name: '语文', short: '语', icon: '📖' },
  math: { key: 'math', name: '数学', short: '数', icon: '🧮' },
  english: { key: 'english', name: '英语', short: '英', icon: '🔤' },
};

export function subjectMeta(key) {
  return SUBJECTS[key] || { key, name: key, short: '?', icon: '❓' };
}

export function termLabel(term) {
  if (!term) return '';
  return `${term.grade}年级${term.term === 1 ? '上' : '下'}册`;
}

export function pageHead(title, { back = null, right = '' } = {}) {
  return `<header class="page-head">
    ${back ? `<button class="page-head__back" data-nav="${esc(back)}" aria-label="返回">${icon('back', 24)}</button>` : ''}
    <h1 class="grow">${esc(title)}</h1>
    ${right}
  </header>`;
}

/** 当前应该展示的册次：优先上次练习，其次练得最多的，最后最高年级 */
export function currentTermFor(index, subject, { edition = null, history = [], lastSession = null } = {}) {
  const list = termsFor(index, subject, { edition });
  if (!list.length) return null;
  if (lastSession && lastSession.subject === subject) {
    const hit = list.find((item) => item.id === lastSession.term);
    if (hit) return hit;
  }
  let best = null;
  let bestCount = 0;
  for (const term of list) {
    const count = history.filter((item) => item.subject === subject && item.term === term.id).length;
    if (count > bestCount) { best = term; bestCount = count; }
  }
  return best || list[list.length - 1];
}

export function greeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 6) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

export function bindNav(root) {
  root.querySelectorAll('[data-nav]').forEach((node) => {
    node.addEventListener('click', (ev) => {
      ev.preventDefault();
      location.hash = '#' + node.dataset.nav;
    });
  });
}

export function errorCard(message) {
  const node = document.createElement('div');
  node.className = 'card card--pad stack mt-6';
  node.innerHTML = `<p class="bold">加载失败</p><p class="small muted">${esc(message)}</p>
    <button class="btn btn--primary btn--block" data-act="retry">重试</button>`;
  node.querySelector('[data-act="retry"]').addEventListener('click', () => location.reload());
  return node;
}
