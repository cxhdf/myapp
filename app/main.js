/** 应用启动：主题/字号、路由、底部导航、Service Worker */

import * as router from './router.js';
import { store } from './store.js';
import { icon, toast } from './ui.js';

const VIEW_MODULES = {
  home: () => import('./views/home.js'),
  subject: () => import('./views/subject.js'),
  quiz: () => import('./views/quiz.js'),
  result: () => import('./views/result.js'),
  review: () => import('./views/review.js'),
  stats: () => import('./views/stats.js'),
  me: () => import('./views/me.js'),
};

const TABS = [
  { name: 'home', label: '学习', path: '/home', icon: 'learn' },
  { name: 'review', label: '复习', path: '/review', icon: 'review' },
  { name: 'stats', label: '统计', path: '/stats', icon: 'stats' },
  { name: 'me', label: '我的', path: '/me', icon: 'me' },
];

const TAB_OF_ROUTE = {
  home: 'home',
  subject: 'home',
  quiz: null,
  result: null,
  review: 'review',
  stats: 'stats',
  me: 'me',
};

let currentModule = null;
let renderToken = 0;

function applyTheme() {
  const settings = store.get().settings;
  const root = document.documentElement;
  root.dataset.theme = settings.theme === 'auto' ? '' : settings.theme;
  if (settings.theme === 'auto') delete root.dataset.theme;
  root.style.setProperty('--fs-root', `${16 * (Number(settings.fontScale) || 1)}px`);
  root.dataset.motion = settings.motion ? 'on' : 'off';
  document.documentElement.classList.toggle('no-motion', !settings.motion);
}

function renderTabbar(activeName) {
  const bar = document.getElementById('tabbar');
  if (!bar) return;
  if (activeName === null) {
    bar.classList.add('tabbar--hidden');
    return;
  }
  bar.classList.remove('tabbar--hidden');
  bar.innerHTML = TABS.map((tab) => `
    <button class="tabbar__item" data-tab="${tab.name}" aria-current="${tab.name === activeName ? 'page' : 'false'}">
      ${icon(tab.icon, 24)}
      <span>${tab.label}</span>
    </button>`).join('');
}

function setView(element) {
  const view = document.getElementById('view');
  if (!view) return;
  view.replaceChildren(element);
}

function errorView(message) {
  const node = document.createElement('div');
  node.className = 'card card--pad stack mt-6';
  node.innerHTML = `<h1 class="bold">页面加载失败</h1>
    <p class="small muted">${message}</p>
    <button class="btn btn--primary" onclick="location.hash='#/home';location.reload()">回到首页</button>`;
  return node;
}

async function handleRoute(route) {
  const token = ++renderToken;
  const loader = VIEW_MODULES[route.name] || VIEW_MODULES.home;
  try {
    const mod = await loader();
    if (token !== renderToken) return;
    if (currentModule?.leave) {
      try { currentModule.leave(); } catch (err) { console.warn('[view] leave error', err); }
    }
    currentModule = mod;
    const ctx = {
      params: route.params,
      query: route.query,
      navigate: router.navigate,
      back: router.back,
    };
    const element = await mod.render(ctx);
    if (token !== renderToken) return;
    renderTabbar(TAB_OF_ROUTE[route.name] ?? null);
    setView(element);
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    document.getElementById('view')?.focus({ preventScroll: true });
  } catch (err) {
    console.error('[route] failed', err);
    if (token === renderToken) {
      renderTabbar(TAB_OF_ROUTE[route.name] ?? null);
      setView(errorView(String(err?.message || err)));
    }
  }
}

function bindGlobalHandlers() {
  document.getElementById('tabbar')?.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-tab]');
    if (!btn) return;
    const tab = TABS.find((t) => t.name === btn.dataset.tab);
    if (tab) router.navigate(tab.path);
  });

  window.addEventListener('error', (ev) => {
    console.error('[window error]', ev.error || ev.message);
    toast('出了点小问题，已记录');
  });

  window.addEventListener('unhandledrejection', (ev) => {
    console.error('[unhandled rejection]', ev.reason);
  });

  store.subscribe(() => applyTheme());
}

async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== '127.0.0.1' && location.hostname !== 'localhost') return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
    reg.update().catch(() => {});
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      if (sessionStorage.getItem('xxd.reloaded')) return;
      reloading = true;
      sessionStorage.setItem('xxd.reloaded', '1');
      location.reload();
    });
    setTimeout(() => sessionStorage.removeItem('xxd.reloaded'), 8000);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          toast('正在更新到新版本…', 2600);
        }
      });
    });
  } catch (err) {
    console.warn('[sw] 注册失败', err);
  }
}

function boot() {
  store.init();
  applyTheme();
  bindGlobalHandlers();
  router.register(Object.keys(VIEW_MODULES).map((name) => ({
    name,
    pattern: {
      home: ['home'],
      subject: ['subject', ':subject', ':term'],
      quiz: ['quiz', ':subject', ':term', ':unit'],
      result: ['result', ':sessionId'],
      review: ['review'],
      stats: ['stats'],
      me: ['me'],
    }[name],
    view: VIEW_MODULES[name],
  })));
  router.setHandler(handleRoute);
  router.start();
  registerSW();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
