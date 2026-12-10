import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const jsdomModule = await import('jsdom').catch(() => null);
const JSDOM = jsdomModule?.JSDOM ?? null;

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const flowTest = (name, fn) => test(name, async (t) => {
  if (!JSDOM) return t.skip('未安装 jsdom');
  return fn(t);
});

async function waitFor(check, { timeout = 4000, label = '条件' } = {}) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error(`等待超时：${label}`);
}

const dom = new JSDOM(`<!doctype html><html lang="zh-CN"><head><title>小步闯关</title></head><body>
  <div class="app" id="app">
    <main class="view" id="view" tabindex="-1"></main>
    <nav class="tabbar" id="tabbar"></nav>
  </div>
  <div class="toast" id="toast" role="status"></div>
</body></html>`, { url: 'http://localhost:5173/#/home', pretendToBeVisual: true });

if (JSDOM) {
  const { window } = dom;
  const assign = (key, value) => {
    try {
      Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    } catch {
      globalThis[key] = value;
    }
  };
  assign('window', window);
  assign('document', window.document);
  assign('location', window.location);
  assign('navigator', window.navigator);
  assign('localStorage', window.localStorage);
  assign('sessionStorage', window.sessionStorage);
  assign('HTMLElement', window.HTMLElement);
  assign('Element', window.Element);
  assign('Node', window.Node);
  assign('Event', window.Event);
  assign('MouseEvent', window.MouseEvent);
  assign('CustomEvent', window.CustomEvent);
  assign('getComputedStyle', window.getComputedStyle.bind(window));
  assign('requestAnimationFrame', window.requestAnimationFrame.bind(window));
  assign('cancelAnimationFrame', window.cancelAnimationFrame.bind(window));
  window.Element.prototype.scrollIntoView = () => {};
  window.scrollTo = () => {};

  globalThis.fetch = async (url) => {
    const clean = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\.\//, '').split('?')[0];
    const file = join(ROOT, clean.replace(/^\//, ''));
    try {
      return new Response(readFileSync(file, 'utf8'), { status: 200 });
    } catch {
      return new Response('not found', { status: 404 });
    }
  };
}

await (async () => {
  if (!JSDOM) return;
  await import('../app/main.js');
  await waitFor(() => location.hash === '#/home', { label: '初始路由' });
})();

const view = () => document.getElementById('view');

flowTest('首页能渲染出三科与开始按钮', async () => {
  await waitFor(() => view().querySelector('.subject-grid'), { label: '首页内容' });
  assert.equal(view().querySelectorAll('.subject-card').length, 3);
  assert.ok(view().querySelector('.continue-card'));
});

flowTest('点“开始练习”能进入科目页', async () => {
  view().querySelector('.continue-card').click();
  await waitFor(() => location.hash.startsWith('#/subject/'), { label: '跳到科目页' });
  await waitFor(() => view().querySelector('.unit-node'), { label: '科目页内容' });
  assert.equal(view().querySelectorAll('.unit-node').length, 8);
  assert.ok(view().textContent.includes('三年级上册'));
});

flowTest('点第一单元能进入答题页', async () => {
  view().querySelector('.unit-node').click();
  await waitFor(() => location.hash.startsWith('#/quiz/'), { label: '跳到答题页' });
  await waitFor(() => view().querySelector('.quiz__stem'), { label: '题目渲染' });
  assert.ok(view().querySelectorAll('.option, .keypad, .tokens, .match-grid').length > 0);
  assert.equal(view().querySelector('#check').disabled, true, '没选答案时检查按钮应禁用');
});

flowTest('选中答案后能判分并进入下一题', async () => {
  const first = view().querySelector('[data-choice="0"], [data-key]');
  assert.ok(first, '应该有可点的选项');
  first.click();
  const check = view().querySelector('#check');
  assert.equal(check.disabled, false, '选完答案应该可以检查');
  check.click();
  await waitFor(() => view().querySelector('#feedback .feedback'), { label: '判分反馈' });
  const feedback = view().querySelector('#feedback').textContent;
  assert.match(feedback, /答对了|再想想/);
  assert.ok(view().querySelector('#feedback [data-act="next"]'), '应该有继续按钮');
});

test('锁定单元点击有提示而不是白屏', async () => {
  location.hash = '#/subject/math/math-g3t1';
  await waitFor(() => view().querySelectorAll('.unit-node').length > 1, { label: '数学科目页' });
  const locked = [...view().querySelectorAll('.unit-node')].find((node) => node.getAttribute('aria-disabled') === 'true');
  assert.ok(locked, '新档案应该有被锁的单元');
  locked.click();
  assert.ok(location.hash.startsWith('#/subject/'), '点锁定单元不应该跳转');
});
