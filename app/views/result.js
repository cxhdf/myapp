/** 结算页：得分、星级、错题回顾 */

import { getLastSession } from '../core/session.js';
import { starsText, icon, fmtDuration, esc, toast } from '../ui.js';
import { pageHead } from './parts.js';
import { store } from '../store.js';

export async function render(ctx) {
  const session = getLastSession();
  const state = store.get();
  const settings = state.settings;

  if (!session) {
    const node = document.createElement('div');
    node.className = 'stack fade-in';
    node.innerHTML = `${pageHead('练习结果', { back: '/home' })}
      <div class="empty">${icon('sparkle', 64)}<p class="bold">这一轮结果已经翻篇了</p>
      <p class="small">回到首页，继续下一关吧</p>
      <button class="btn btn--primary mt-4" data-nav="#/home">回首页</button></div>`;
    node.querySelector('[data-nav]').addEventListener('click', () => { location.hash = '#/home'; });
    return node;
  }

  const rate = session.total ? session.correct / session.total : 0;
  const wrong = session.items.filter((item) => !item.ok);
  const lastTerm = settings.lastSession;
  const backTarget = session.unit === 'review' ? '#/review'
    : session.unit === 'all' ? `#/subject/${session.subject}/${session.term}`
      : `#/subject/${session.subject}/${session.term}`;
  const againTarget = session.unit === 'review'
    ? '#/review'
    : `#/quiz/${session.subject}/${session.term}/${session.unit}`;

  const praise = rate >= 0.95 ? '太厉害了，几乎全对！'
    : rate >= 0.8 ? '很棒，继续保持！'
      : rate >= 0.6 ? '不错，再练一轮就更稳了'
        : '没关系，错题会进复习本，多练几次就会了';

  const root = document.createElement('div');
  root.className = 'stack fade-in';
  root.innerHTML = `
    ${pageHead('练习结果', { back: backTarget })}

    <section class="result-hero">
      <p class="small muted">${esc(session.unitName || '本轮练习')}</p>
      <p class="result-hero__score">${session.correct} / ${session.total}</p>
      <div class="result-hero__stars" aria-label="${session.stars} 颗星">${starsText(session.stars)}</div>
      <p class="bold">${praise}</p>
      <p class="small muted">用时 ${fmtDuration(session.ms)}${session.bestCombo >= 2 ? ` · 最高连击 ${session.bestCombo}` : ''}</p>
    </section>

    <section class="result-grid">
      <div class="stat"><span class="stat__value">${Math.round(rate * 100)}%</span><span class="stat__label">正确率</span></div>
      <div class="stat"><span class="stat__value">${session.total}</span><span class="stat__label">本轮题数</span></div>
      <div class="stat"><span class="stat__value">${wrong.length}</span><span class="stat__label">答错</span></div>
    </section>

    ${wrong.length ? `<section class="card">
      <div style="padding:14px 16px 6px"><p class="bold">这几题再看一眼</p></div>
      <div class="list" style="border:0;border-radius:0">
        ${wrong.map((item) => `<div class="mistake-item">
          <p class="mistake-item__stem">${esc(item.stem)}</p>
          <p class="small muted">正确答案：${esc(item.expected)}</p>
        </div>`).join('')}
      </div>
    </section>` : ''}

    <div class="stack">
      <button class="btn btn--primary btn--lg btn--block" data-act="again">${icon('review', 18)} 再来一轮</button>
      <div class="row" style="gap:8px">
        <button class="btn grow" data-nav="#/review">看错题本</button>
        <button class="btn grow" data-nav="${backTarget}">回地图</button>
      </div>
    </div>`;

  root.querySelector('[data-act="again"]').addEventListener('click', () => {
    if (session.unit === 'review') {
      toast('回复习页挑一组新题吧');
      location.hash = '#/review';
      return;
    }
    location.hash = againTarget;
  });
  root.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => { location.hash = btn.dataset.nav; });
  });
  return root;
}
