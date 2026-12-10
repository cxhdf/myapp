/** 统计页：正确率趋势、每日题量、科目掌握度、学习热力 */

import { store } from '../store.js';
import { loadIndex, loadBank } from '../core/bank.js';
import {
  dailySeries, subjectBreakdown, overallAccuracy, totalMinutes, activeDayCount, lastNDays, dayKey,
} from '../core/stats.js';
import { linePoints, areaPath, barRects, donutDash } from '../core/chart.js';
import { esc, icon, emptyState } from '../ui.js';
import { pageHead, errorCard, subjectMeta, bindNav } from './parts.js';

let range = 30;

export async function render() {
  const profile = store.activeProfile();
  const history = profile.history;

  let index;
  try {
    index = await loadIndex();
  } catch (err) {
    return errorCard(err.message);
  }

  // 旧数据没有记录科目时，才需要加载题库反查；新数据直接用存下来的科目
  const progress = profile.progress;
  const needsLookup = Object.values(progress).some((entry) => !entry?.subject);
  let lookup = null;
  if (needsLookup) {
    const banks = await Promise.all(index.terms.map((term) => loadBank(term).catch(() => null)));
    lookup = new Map();
    for (const bank of banks.filter(Boolean)) {
      for (const question of bank.all) lookup.set(question.id, bank.subject);
    }
  }
  const subjectOf = (qid) => progress[qid]?.subject || lookup?.get(qid);

  const series = dailySeries(history, range);
  const line = linePoints(series, { width: 320, height: 140 });
  const bars = barRects(series.map((item) => ({ value: item.total, day: item.day })), { width: 320, height: 96 });
  const breakdown = subjectBreakdown(progress, subjectOf);
  const accuracy = overallAccuracy(history);
  const minutes = totalMinutes(history);
  const activeDays = activeDayCount(history);
  const todayKey = dayKey(Date.now());
  const todayTotal = series.find((item) => item.day === todayKey)?.total || 0;

  const root = document.createElement('div');
  root.className = 'stack fade-in';
  root.innerHTML = `
    ${pageHead('学习统计')}

    <section class="result-grid">
      <div class="stat"><span class="stat__value">${Math.round(accuracy * 100)}%</span><span class="stat__label">总正确率</span></div>
      <div class="stat"><span class="stat__value">${minutes}</span><span class="stat__label">累计分钟</span></div>
      <div class="stat"><span class="stat__value">${activeDays}</span><span class="stat__label">学习天数</span></div>
    </section>

    <div class="seg">
      ${[7, 30, 90].map((n) => `<button class="seg__btn" data-range="${n}" aria-pressed="${range === n}">近 ${n} 天</button>`).join('')}
    </div>

    <section class="card chart-card">
      <h2>正确率趋势</h2>
      ${line.empty ? emptyState('还没有练习记录', '做一轮题，这里就有曲线了', 'stats') : `
      <svg class="chart" viewBox="0 0 ${line.width} ${line.height}" role="img" aria-label="最近 ${range} 天正确率">
        ${[0.25, 0.5, 0.75].map((ratio) => `<line class="chart__grid" x1="0" x2="${line.width}" y1="${line.padY + (1 - ratio) * (line.height - line.padY * 2)}" y2="${line.padY + (1 - ratio) * (line.height - line.padY * 2)}"/>`).join('')}
        <path class="chart__area" d="${areaPath(line.points.filter((p) => p.rate !== null && p.total > 0), { height: line.height, padY: line.padY })}"/>
        <path class="chart__line" d="${line.path}"/>
        ${line.points.filter((p) => p.rate !== null && p.total > 0).map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3" fill="var(--c-brand)"/>`).join('')}
      </svg>
      <div class="row row--between small muted"><span>${esc(series[0]?.day.slice(5) || '')}</span><span>${esc(series.at(-1)?.day.slice(5) || '')}</span></div>`}
    </section>

    <section class="card chart-card">
      <h2>每天做了多少题（今天 ${todayTotal} 题）</h2>
      ${series.some((item) => item.total > 0) ? `<svg class="chart" viewBox="0 0 320 96" role="img" aria-label="每日题量">
        ${bars.map((bar) => `<rect class="chart__bar" x="${bar.x.toFixed(1)}" y="${bar.y.toFixed(1)}" width="${bar.w.toFixed(1)}" height="${bar.h.toFixed(1)}" rx="3"><title>${esc(bar.day)}：${bar.value} 题</title></rect>`).join('')}
      </svg>` : emptyState('这几天还没做题', '做完一轮，这里就有柱状图', 'clock')}
    </section>

    <section class="card chart-card">
      <h2>三科掌握度</h2>
      ${breakdown.length ? `<div class="row" style="gap:18px;align-items:flex-start;flex-wrap:wrap">
        ${breakdown.map((item) => {
          const meta = subjectMeta(item.subject);
          const arc = donutDash(item.rate, 40);
          return `<div class="stack" style="gap:6px;align-items:center;width:96px">
            <svg viewBox="0 0 100 100" width="84" height="84" role="img" aria-label="${meta.name}正确率 ${Math.round(item.rate * 100)}%">
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--c-bg-2)" stroke-width="10"/>
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--c-${item.subject})" stroke-width="10"
                stroke-linecap="round" stroke-dasharray="${arc.dash} ${arc.gap}" transform="rotate(-90 50 50)"/>
              <text x="50" y="56" text-anchor="middle" font-size="18" font-weight="800" fill="var(--c-text)">${Math.round(item.rate * 100)}%</text>
            </svg>
            <span class="small bold">${meta.name}</span>
            <span class="small muted">${item.questions} 题已练</span>
          </div>`;
        }).join('')}
      </div>` : emptyState('还没有科目数据', '练几关就能看到三科对比')}
    </section>

    <section class="card chart-card">
      <h2>最近 4 周学习日历</h2>
      ${heatGrid(history)}
      <div class="row row--between mt-2">
        <span class="legend"><span class="legend__swatch" style="background:var(--c-bg-2)"></span>没练</span>
        <span class="legend"><span class="legend__swatch" style="background:var(--c-brand-soft)"></span>少量</span>
        <span class="legend"><span class="legend__swatch" style="background:var(--c-brand)"></span>很多</span>
      </div>
    </section>
  `;

  bindNav(root);
  root.querySelectorAll('[data-range]').forEach((btn) => btn.addEventListener('click', () => {
    range = Number(btn.dataset.range);
    render().then((next) => root.replaceWith(next));
  }));
  return root;
}

function heatGrid(history) {
  const days = lastNDays(28);
  const counts = new Map(days.map((day) => [day, 0]));
  for (const item of history) {
    const key = dayKey(item.at);
    if (counts.has(key)) counts.set(key, counts.get(key) + item.total);
  }
  const max = Math.max(1, ...[...counts.values()]);
  return `<div class="heat">${days.map((day) => {
    const value = counts.get(day) || 0;
    const alpha = value ? 0.25 + (value / max) * 0.75 : 0;
    const style = value
      ? `background:color-mix(in srgb, var(--c-brand) ${Math.round(alpha * 100)}%, var(--c-bg-2))`
      : '';
    return `<div class="heat__cell" style="${style}" title="${day}：${value} 题"></div>`;
  }).join('')}</div>
  <p class="small muted mt-2">${icon('fire', 14)} 颜色越深，那天练得越多</p>`;
}
