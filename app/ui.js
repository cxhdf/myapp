/** 通用 UI 工具：转义、提示条、确认弹层、图标、环形进度 */

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function el(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild;
}

let toastTimer = null;

export function toast(message, ms = 1900) {
  const node = document.getElementById('toast');
  if (!node) return;
  node.textContent = message;
  node.classList.add('toast--show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('toast--show'), ms);
}

export function confirmSheet({ title, text, okText = '确定', cancelText = '取消', danger = false }) {
  return new Promise((resolve) => {
    const mask = el(`
      <div class="sheet-mask" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet">
          <h2>${esc(title)}</h2>
          <p>${esc(text)}</p>
          <div class="sheet__actions">
            <button class="btn ${danger ? 'btn--danger' : 'btn--primary'} btn--lg" data-act="ok">${esc(okText)}</button>
            <button class="btn btn--ghost btn--lg" data-act="cancel">${esc(cancelText)}</button>
          </div>
        </div>
      </div>`);
    const close = (value) => {
      mask.remove();
      document.removeEventListener('keydown', onKey);
      resolve(value);
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') close(false);
    };
    mask.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (btn) close(btn.dataset.act === 'ok');
      else if (ev.target === mask) close(false);
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(mask);
    mask.querySelector('[data-act="ok"]')?.focus();
  });
}

export function promptSheet({ title, label, value = '', placeholder = '', okText = '保存' }) {
  return new Promise((resolve) => {
    const mask = el(`
      <div class="sheet-mask" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet">
          <h2>${esc(title)}</h2>
          <label class="stack" style="display:block;margin-bottom:16px">
            <span class="small muted">${esc(label)}</span>
            <input class="input" type="text" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="24" style="width:100%;min-height:44px;margin-top:6px;padding:8px 12px;border-radius:12px;border:1px solid var(--c-line);background:var(--c-surface-2);color:var(--c-text);font-size:16px">
          </label>
          <div class="sheet__actions">
            <button class="btn btn--primary btn--lg" data-act="ok">${esc(okText)}</button>
            <button class="btn btn--ghost btn--lg" data-act="cancel">取消</button>
          </div>
        </div>
      </div>`);
    const input = mask.querySelector('input');
    const close = (val) => {
      mask.remove();
      document.removeEventListener('keydown', onKey);
      resolve(val);
    };
    const onKey = (ev) => {
      if (ev.key === 'Escape') close(null);
      if (ev.key === 'Enter') close(input.value.trim() || null);
    };
    mask.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-act]');
      if (btn) close(btn.dataset.act === 'ok' ? (input.value.trim() || null) : null);
      else if (ev.target === mask) close(null);
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(mask);
    input.focus();
    input.select();
  });
}

const ICONS = {
  learn: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15.5H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H19"/><path d="M8 7h7"/>',
  review: '<path d="M20 11a8 8 0 1 0-2.6 6"/><path d="M20 5v6h-6"/>',
  stats: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.9-5.2 2.9 1-5.9L3.5 9.7l5.9-.8L12 3.5Z"/>',
  fire: '<path d="M12 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9Z"/><path d="M12 21a2.5 2.5 0 0 1-2.5-2.5c0-1.4 1-2.4 2.5-3.5 1.5 1.1 2.5 2.1 2.5 3.5A2.5 2.5 0 0 1 12 21Z"/>',
  check: '<path d="M4 12.5l5 5L20 6.5"/>',
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  download: '<path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>',
  upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 20h16"/>',
  speaker: '<path d="M11 5L6 9H3v6h3l5 4V5Z"/><path d="M16 8.5a4.5 4.5 0 0 1 0 7"/><path d="M19 6a8 8 0 0 1 0 12"/>',
  pencil: '<path d="M4 20h4l10-10-4-4L4 16v4Z"/><path d="M13.5 6.5l4 4"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M9 4v5h6V4"/><path d="M9 14h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sparkle: '<path d="M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5 10.2 10.8 5.5 9l4.7-1.3L12 3Z"/><path d="M18.5 15.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9.9-2.3Z"/>',
};

export function icon(name, size = 24) {
  const path = ICONS[name] || ICONS.sparkle;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${path}</svg>`;
}

export function ring(percent, { size = 84, stroke = 10 } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, percent));
  return `<svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--c-bg-2)" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--c-brand)" stroke-width="${stroke}"
      stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"
      transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dashoffset var(--dur) var(--ease)"/>
  </svg>`;
}

export function starsText(count, total = 3) {
  const filled = '★'.repeat(count);
  const empty = '☆'.repeat(Math.max(0, total - count));
  return `<span class="stars">${filled}</span><span class="stars stars--empty">${empty}</span>`;
}

export function emptyState(title, sub = '', iconName = 'sparkle') {
  return `<div class="empty">
    ${icon(iconName, 64)}
    <p class="bold">${esc(title)}</p>
    ${sub ? `<p class="small">${esc(sub)}</p>` : ''}
  </div>`;
}

export function fmtDuration(ms) {
  const total = Math.round((Number(ms) || 0) / 1000);
  if (total < 60) return `${total} 秒`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return s ? `${m} 分 ${s} 秒` : `${m} 分`;
}

export function fmtDate(ts) {
  const d = new Date(ts);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export function fmtClock(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
