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

const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function cnNumber(value) {
  const n = Number(value);
  return n >= 1 && n <= 9 ? CN_DIGITS[n] : String(value ?? '');
}

export function termLabel(term) {
  if (!term) return '';
  return `${cnNumber(term.grade)}年级${term.term === 1 ? '上' : '下'}册`;
}

export function pageHead(title, { back = null, right = '' } = {}) {
  return `<header class="page-head">
    ${back ? `<button class="page-head__back" data-nav="${esc(back)}" aria-label="返回">${icon('back', 24)}</button>` : ''}
    <h1 class="grow">${esc(title)}</h1>
    ${right}
  </header>`;
}

/** 当前应该展示的册次：优先上次练习，其次练得最多的，最后最高年级 */
/** 当前应该展示的册次：上次练习 > 练得最多的 > 设置里的年级上册 > 最高年级上册 */
export function currentTermFor(index, subject, {
  edition = null, history = [], lastSession = null, gradeLevel = 3,
} = {}) {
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
  if (best) return best;
  const preferred = list.find((item) => item.grade === Number(gradeLevel) && item.term === 1);
  if (preferred) return preferred;
  const topGrade = Math.max(...list.map((item) => item.grade));
  return list.find((item) => item.grade === topGrade && item.term === 1) || list[list.length - 1];
}

export function greeting(now = new Date()) {
  const hour = now.getHours();
  if (hour < 6) return '夜深了';
  if (hour < 11) return '早上好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

/** 绑定所有 data-nav 跳转；兼容 "${'#'}/path" 与 "/path" 两种写法 */
export function bindNav(root) {
  root.querySelectorAll('[data-nav]').forEach((node) => {
    node.addEventListener('click', (ev) => {
      ev.preventDefault();
      const target = String(node.dataset.nav || '').trim();
      if (!target) return;
      location.hash = target.startsWith('#') ? target : `#${target}`;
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
