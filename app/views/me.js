/** 我的：档案、每日目标、偏好、备份与恢复 */

import { store } from '../store.js';
import { pageHead, bindNav } from './parts.js';
import { APP_VERSION, BUILD_NOTE } from '../version.js';
import { icon, esc, toast, confirmSheet, promptSheet, fmtClock } from '../ui.js';

const AVATARS = ['🐣', '🐼', '🦊', '🐯', '🐨', '🐵', '🐰', '🦄', '🐶', '🐱'];

export async function render() {
  const state = store.get();
  const profile = store.activeProfile();
  const settings = state.settings;
  const savedAt = state.updatedAt;

  const root = document.createElement('div');
  root.className = 'stack fade-in';
  root.innerHTML = `
    ${pageHead('我的')}

    <section class="card">
      <div class="profile-row" style="border-bottom:1px solid var(--c-line)">
        <span class="bold grow">学习档案</span>
        <button class="btn btn--sm" data-act="add-profile">${icon('plus', 14)} 新增</button>
      </div>
      ${state.profiles.map((item) => `
        <div class="profile-row">
          <span class="profile-row__avatar" aria-hidden="true">${esc(item.avatar)}</span>
          <span class="grow stack" style="gap:0">
            <span class="bold">${esc(item.name)}${item.id === state.activeProfileId ? ' <span class="chip chip--brand">当前</span>' : ''}</span>
            <span class="small muted">连续 ${item.streak.days} 天 · 练过 ${item.history.length} 轮</span>
          </span>
          ${item.id === state.activeProfileId
    ? `<button class="btn btn--sm" data-act="rename" data-id="${item.id}">改名</button>`
    : `<button class="btn btn--sm" data-act="switch" data-id="${item.id}">切换</button>`}
          ${state.profiles.length > 1 ? `<button class="btn btn--sm btn--danger" data-act="delete-profile" data-id="${item.id}">删除</button>` : ''}
        </div>`).join('')}
    </section>

    <section class="card">
      <div class="setting-row"><span class="bold grow">当前年级</span><span class="small muted">首页默认从这一册开始</span></div>
      <div class="setting-row">
        <div class="seg-inline">
          ${[1, 2, 3, 4, 5, 6].map((n) => `<button data-grade="${n}" aria-pressed="${settings.gradeLevel === n}">${n} 年级</button>`).join('')}
        </div>
      </div>
    </section>

    <section class="card">
      <div class="setting-row"><span class="bold grow">每日目标</span><span class="small muted">做完才算达标</span></div>
      <div class="setting-row">
        <div class="seg-inline">
          ${[15, 30, 45, 60].map((n) => `<button data-goal="${n}" aria-pressed="${settings.dailyGoal === n}">${n} 题</button>`).join('')}
        </div>
      </div>
    </section>

    <section class="card">
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">答题音效</span><span class="setting-row__hint">答对答错的提示音</span></span>
        <button class="switch" data-toggle="sound" role="switch" aria-checked="${settings.sound}" aria-label="答题音效"></button>
      </div>
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">英语朗读</span><span class="setting-row__hint">用手机自带语音读单词</span></span>
        <button class="switch" data-toggle="tts" role="switch" aria-checked="${settings.tts}" aria-label="英语朗读"></button>
      </div>
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">动画效果</span><span class="setting-row__hint">关掉更省电</span></span>
        <button class="switch" data-toggle="motion" role="switch" aria-checked="${settings.motion}" aria-label="动画效果"></button>
      </div>
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">主题</span></span>
        <div class="seg-inline">
          ${[['auto', '跟随系统'], ['light', '浅色'], ['dark', '深色']].map(([key, label]) => `<button data-theme="${key}" aria-pressed="${settings.theme === key}">${label}</button>`).join('')}
        </div>
      </div>
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">字号</span></span>
        <div class="seg-inline">
          ${[[0.92, '小'], [1, '标准'], [1.12, '大']].map(([value, label]) => `<button data-font="${value}" aria-pressed="${Math.abs(settings.fontScale - value) < 0.01}">${label}</button>`).join('')}
        </div>
      </div>
    </section>

    <section class="card">
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">英语教材</span><span class="setting-row__hint">切换后单元内容会变</span></span>
        <div class="seg-inline">
          <button data-edition="pep" aria-pressed="${settings.englishEdition === 'pep'}">人教版</button>
          <button data-edition="gz" aria-pressed="${settings.englishEdition === 'gz'}">广州版</button>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="setting-row"><span class="bold grow">数据</span><span class="small muted">只存在这台设备</span></div>
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">手动保存</span><span class="setting-row__hint">上次保存 ${fmtClock(savedAt)}</span></span>
        <button class="btn btn--primary btn--sm" data-act="save">${icon('save', 14)} 保存</button>
      </div>
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">导出备份</span><span class="setting-row__hint">换设备时用得上</span></span>
        <button class="btn btn--sm" data-act="export">${icon('download', 14)} 导出</button>
      </div>
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label">导入备份</span><span class="setting-row__hint">会覆盖当前数据</span></span>
        <button class="btn btn--sm" data-act="import">${icon('upload', 14)} 导入</button>
      </div>
      <div class="setting-row">
        <span class="grow"><span class="setting-row__label" style="color:var(--c-danger)">清空全部数据</span><span class="setting-row__hint">不可恢复，先导出再清空</span></span>
        <button class="btn btn--danger btn--sm" data-act="reset">清空</button>
      </div>
    </section>

    <p class="small muted text-center">
      小步闯关 v${esc(APP_VERSION)} · ${esc(BUILD_NOTE)}<br>
      ${esc(profile.name)} 的进度已保存在本机浏览器
    </p>
    <input type="file" accept="application/json,.json" id="import-file" hidden>
  `;

  bindNav(root);

  const setSetting = (patch) => store.setSettings(patch);

  root.querySelectorAll('[data-goal]').forEach((btn) => btn.addEventListener('click', () => {
    setSetting({ dailyGoal: Number(btn.dataset.goal) });
    refresh(root);
  }));
  root.querySelectorAll('[data-grade]').forEach((btn) => btn.addEventListener('click', () => {
    setSetting({ gradeLevel: Number(btn.dataset.grade) });
    toast(`已切换到${btn.textContent.trim()}`);
    refresh(root);
  }));
  root.querySelectorAll('[data-toggle]').forEach((btn) => btn.addEventListener('click', () => {
    const key = btn.dataset.toggle;
    setSetting({ [key]: !settings[key] });
    refresh(root);
  }));
  root.querySelectorAll('[data-theme]').forEach((btn) => btn.addEventListener('click', () => {
    setSetting({ theme: btn.dataset.theme });
    refresh(root);
  }));
  root.querySelectorAll('[data-font]').forEach((btn) => btn.addEventListener('click', () => {
    setSetting({ fontScale: Number(btn.dataset.font) });
    refresh(root);
  }));
  root.querySelectorAll('[data-edition]').forEach((btn) => btn.addEventListener('click', () => {
    setSetting({ englishEdition: btn.dataset.edition });
    toast('已切换英语教材');
    refresh(root);
  }));

  root.querySelector('[data-act="add-profile"]').addEventListener('click', async () => {
    const name = await promptSheet({ title: '新增档案', label: '小朋友的昵称', placeholder: '比如：小明' });
    if (!name) return;
    const avatar = AVATARS[state.profiles.length % AVATARS.length];
    store.addProfile({ name, avatar });
    toast(`已添加 ${name}`);
    refresh(root);
  });

  root.querySelectorAll('[data-act="switch"]').forEach((btn) => btn.addEventListener('click', () => {
    store.setActiveProfile(btn.dataset.id);
    toast('已切换档案');
    refresh(root);
  }));

  root.querySelectorAll('[data-act="rename"]').forEach((btn) => btn.addEventListener('click', async () => {
    const name = await promptSheet({ title: '改昵称', label: '新昵称', value: profile.name });
    if (!name) return;
    store.patchProfile(btn.dataset.id, { name });
    refresh(root);
  }));

  root.querySelectorAll('[data-act="delete-profile"]').forEach((btn) => btn.addEventListener('click', async () => {
    const target = state.profiles.find((item) => item.id === btn.dataset.id);
    const ok = await confirmSheet({
      title: `删除「${target?.name || ''}」？`,
      text: '这个档案的进度、星星和错题都会一起删除，无法恢复。',
      okText: '删除',
      danger: true,
    });
    if (!ok) return;
    store.removeProfile(btn.dataset.id);
    toast('已删除');
    refresh(root);
  }));

  root.querySelector('[data-act="save"]').addEventListener('click', () => {
    const result = store.save();
    if (result.ok) toast(`已保存 · ${fmtClock(result.at)}`);
    else toast('保存失败：浏览器不允许存储');
    refresh(root);
  });

  root.querySelector('[data-act="export"]').addEventListener('click', () => {
    const text = store.exportJSON();
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `小步闯关备份-${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('备份已导出');
  });

  const fileInput = root.querySelector('#import-file');
  root.querySelector('[data-act="import"]').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = await confirmSheet({
      title: '导入这份备份？',
      text: '当前设备上的学习数据会被完全覆盖，建议先导出一份再导入。',
      okText: '覆盖导入',
      danger: true,
    });
    if (!ok) { fileInput.value = ''; return; }
    try {
      const result = store.importJSON(text);
      toast(`已恢复 ${result.profiles} 个档案、${result.records} 条记录`);
      refresh(root);
    } catch (err) {
      toast(`导入失败：${err.message}`, 3000);
    } finally {
      fileInput.value = '';
    }
  });

  root.querySelector('[data-act="reset"]').addEventListener('click', async () => {
    const ok = await confirmSheet({
      title: '清空全部数据？',
      text: '所有档案、进度、星星、错题都会删除，且无法恢复。',
      okText: '确认清空',
      danger: true,
    });
    if (!ok) return;
    store.reset();
    toast('已清空');
    refresh(root);
  });

  async function refresh(container) {
    const next = await render();
    container.replaceWith(next);
  }

  return root;
}
