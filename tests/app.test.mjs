import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const jsdomModule = await import('jsdom').catch(() => null);
const JSDOM = jsdomModule?.JSDOM ?? null;
if (!JSDOM) console.warn('未安装 jsdom，页面渲染测试将跳过（pnpm install 后执行）');

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const domTest = (name, fn) => test(name, async (t) => {
  if (!JSDOM) return t.skip('未安装 jsdom');
  return fn(t);
});

/** 用 jsdom 起一个接近浏览器的环境，并把 fetch 映射到磁盘文件 */
function bootDom(hash = '#/home') {
  const dom = new JSDOM(`<!doctype html><html lang="zh-CN"><head></head><body>
    <div class="app"><main class="view" id="view" tabindex="-1"></main>
    <nav class="tabbar" id="tabbar"></nav></div>
    <div class="toast" id="toast" role="status"></div>
  </body></html>`, {
    url: `http://localhost:5173/${hash}`,
    pretendToBeVisual: true,
  });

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

  assign('fetch', async (url) => {
    const clean = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\.\//, '').split('?')[0];
    const file = join(ROOT, clean.replace(/^\//, ''));
    try {
      const text = readFileSync(file, 'utf8');
      return new Response(text, { status: 200, headers: { 'content-type': 'application/json' } });
    } catch {
      return new Response('not found', { status: 404 });
    }
  });

  return dom;
}

const ctx = (params = {}, query = {}) => ({
  params,
  query,
  navigate: () => {},
  back: () => {},
});

const { store } = await import('../app/store.js');

if (JSDOM) {
  bootDom();
  store.init();
}

domTest('首页渲染出今日目标与三科入口', async () => {
  const home = await import('../app/views/home.js');
  const node = await home.render(ctx());
  const text = node.textContent;
  assert.match(text, /今日目标/);
  assert.match(text, /语文/);
  assert.match(text, /数学/);
  assert.match(text, /英语/);
  assert.equal(node.querySelectorAll('.subject-card').length, 3);
  assert.ok(node.querySelector('.goal-ring svg'), '目标环应该渲染出 SVG');
  assert.equal(
    node.querySelector('.continue-card').dataset.nav,
    '#/subject/chinese/chinese-g3t1',
    '新用户应该从三年级上册开始',
  );
});

domTest('科目页渲染出八个单元，只有第一关开放', async () => {
  const subject = await import('../app/views/subject.js');
  const node = await subject.render(ctx({ subject: 'chinese', term: 'chinese-g3t1' }));
  const units = node.querySelectorAll('.unit-node');
  assert.equal(units.length, 8);
  assert.equal(units[0].getAttribute('aria-disabled'), 'false');
  assert.match(units[1].className, /unit-node--locked/);
  assert.equal(units[1].getAttribute('aria-disabled'), 'true');
  assert.match(node.textContent, /本册收集/);
});

domTest('英语科目页可以切换教材版本', async () => {
  const subject = await import('../app/views/subject.js');
  const node = await subject.render(ctx({ subject: 'english', term: 'english-pep-g3t1' }));
  const buttons = [...node.querySelectorAll('[data-edition]')];
  assert.equal(buttons.length, 2);
  assert.equal(buttons[0].getAttribute('aria-pressed'), 'true');
});

domTest('科目页有期末考试入口', async () => {
  const subject = await import('../app/views/subject.js');
  const node = await subject.render(ctx({ subject: 'math', term: 'math-g3t1' }));
  assert.match(node.textContent, /期末考试/);
  assert.match(node.textContent, /90%/);
  const examBtn = node.querySelector('[data-nav*="/exam"]');
  assert.ok(examBtn, '应该有考试按钮');
  assert.match(examBtn.dataset.nav, /#\/quiz\/math\/math-g3t1\/exam\?mode=exam/);
});

domTest('考试模式抽 20 题且没有生命值', async () => {
  const quiz = await import('../app/views/quiz.js');
  const node = await quiz.render(ctx({ subject: 'math', term: 'math-g3t1', unit: 'exam' }, { mode: 'exam' }));
  assert.match(node.querySelector('.quiz__top').textContent, /考试 20 题/);
  assert.equal(node.querySelector('#lives'), null, '考试不显示生命值');
  assert.match(node.textContent, /第 1\/20 题/);
  quiz.leave();
});

domTest('考试通过后科目页全部单元满星解锁', async () => {
  const { store } = await import('../app/store.js');
  store.recordExam('math-g3t1', { correct: 19, total: 20 });
  const subject = await import('../app/views/subject.js');
  const node = await subject.render(ctx({ subject: 'math', term: 'math-g3t1' }));
  const units = [...node.querySelectorAll('.unit-node')];
  assert.equal(units.length, 9);
  assert.equal(units.filter((unit) => unit.getAttribute('aria-disabled') === 'true').length, 0, '全部解锁');
  assert.match(node.textContent, /本册已全通关/);
  assert.match(node.textContent, /期末考试已通过/);
  const firstStars = units[0].querySelector('.stars').textContent;
  assert.equal(firstStars, '★★★', '每个单元都是 3 星');
  store.update((state) => { delete state.profiles[0].exams['math-g3t1']; });
});

domTest('考试结果页显示通过奖励', async () => {
  const { setLastSession } = await import('../app/core/session.js');
  setLastSession({
    id: 'exam-1', at: Date.now(), subject: 'math', term: 'math-g3t1', unit: 'exam',
    unitName: '三年级上册期末考试', total: 20, correct: 19, ms: 120000, stars: 3,
    bestCombo: 6, items: [], exam: true, examPassed: true, passedNow: true, passRate: 0.9, need: 18,
  });
  const result = await import('../app/views/result.js');
  const node = await result.render(ctx({ sessionId: 'exam-1' }));
  assert.match(node.textContent, /期末成绩/);
  assert.match(node.textContent, /奖励全解锁/);
  assert.match(node.textContent, /再考一次/);
});

domTest('考试没通过时提示还差几题', async () => {
  const { setLastSession } = await import('../app/core/session.js');
  setLastSession({
    id: 'exam-2', at: Date.now(), subject: 'math', term: 'math-g3t1', unit: 'exam',
    unitName: '三年级上册期末考试', total: 20, correct: 15, ms: 120000, stars: 1,
    bestCombo: 2, items: [], exam: true, examPassed: false, passedNow: false, passRate: 0.9, need: 18,
  });
  const result = await import('../app/views/result.js');
  const node = await result.render(ctx({ sessionId: 'exam-2' }));
  assert.match(node.textContent, /还差 3 题/);
  assert.doesNotMatch(node.textContent, /奖励全解锁/);
});

domTest('答题页：答对给出正确反馈并进入结算', async () => {
  const { setPendingReview, getLastSession } = await import('../app/core/session.js');
  setPendingReview({
    questions: [{
      id: 'test-q-ok', unit: 'u1', skill: '测试', type: 'single',
      stem: '1 + 1 = ?', options: ['2', '3'], answer: ['2'], explain: '1 加 1 等于 2。',
    }],
  });
  const quiz = await import('../app/views/quiz.js');
  const node = await quiz.render(ctx({ subject: 'mix', term: 'review', unit: 'review' }, { mode: 'review' }));

  assert.match(node.querySelector('.quiz__stem').textContent, /1 \+ 1/);
  node.querySelector('[data-choice="0"]').click();
  const check = node.querySelector('#check');
  assert.equal(check.disabled, false, '选了答案后应该可以检查');
  check.click();
  assert.match(node.querySelector('#feedback').textContent, /答对了/);
  assert.equal(store.activeProfile().progress['test-q-ok'].correct, 1);

  node.querySelector('#feedback [data-act="next"]').click();
  const session = getLastSession();
  assert.equal(session.total, 1);
  assert.equal(session.correct, 1);
  assert.equal(session.stars, 3);
  quiz.leave();
});

domTest('答题页：答错显示正确答案与解析', async () => {
  const { setPendingReview } = await import('../app/core/session.js');
  setPendingReview({
    questions: [{
      id: 'test-q-bad', unit: 'u1', skill: '测试', type: 'single',
      stem: '2 + 2 = ?', options: ['5', '4'], answer: ['4'], explain: '2 + 2 应该等于 4。',
    }],
  });
  const quiz = await import('../app/views/quiz.js');
  const node = await quiz.render(ctx({ subject: 'mix', term: 'review', unit: 'review' }, { mode: 'review' }));
  node.querySelector('[data-choice="0"]').click();
  node.querySelector('#check').click();
  const feedback = node.querySelector('#feedback').textContent;
  assert.match(feedback, /再想想/);
  assert.match(feedback, /正确答案：4/);
  assert.match(feedback, /应该等于 4/);
  assert.match(node.querySelector('#lives').textContent, /❤❤/);
  quiz.leave();
});

domTest('填空题可以用数字键盘输入', async () => {
  const { setPendingReview } = await import('../app/core/session.js');
  setPendingReview({
    questions: [{
      id: 'test-q-fill', unit: 'u1', skill: '计算', type: 'fill', input: 'number',
      stem: '3 + 4 = ?', answer: ['7'], explain: '3 + 4 = 7。',
    }],
  });
  const quiz = await import('../app/views/quiz.js');
  const node = await quiz.render(ctx({ subject: 'mix', term: 'review', unit: 'review' }, { mode: 'review' }));
  node.querySelector('[data-key="7"]').click();
  assert.match(node.querySelector('.answer-box').textContent, /7/);
  node.querySelector('#check').click();
  assert.match(node.querySelector('#feedback').textContent, /答对了/);
  quiz.leave();
});

domTest('文字填空题用系统输入框作答', async () => {
  const { setPendingReview } = await import('../app/core/session.js');
  setPendingReview({
    questions: [{
      id: 'test-q-text', unit: 'u1', skill: '修辞', type: 'fill', input: 'text',
      stem: '「白鹭是一首精巧的诗」用了什么修辞？（填两字）', answer: ['比喻'], explain: '把白鹭比作诗。',
    }],
  });
  const quiz = await import('../app/views/quiz.js');
  const node = await quiz.render(ctx({ subject: 'mix', term: 'review', unit: 'review' }, { mode: 'review' }));
  const field = node.querySelector('input.answer-input');
  assert.ok(field, '文字题要渲染原生输入框');
  field.value = '比喻';
  field.dispatchEvent(new Event('input', { bubbles: true }));
  const check = node.querySelector('#check');
  assert.equal(check.disabled, false, '输入后可以检查');
  check.click();
  assert.match(node.querySelector('#feedback').textContent, /答对了/);
  quiz.leave();
});

domTest('复习页能列出到期题目', async () => {
  const review = await import('../app/views/review.js');
  const node = await review.render();
  assert.match(node.textContent, /今日复习/);
  assert.match(node.textContent, /错题本/);
  assert.equal(node.querySelectorAll('[data-tab]').length, 2);
});

domTest('统计页渲染三个图表区块', async () => {
  const stats = await import('../app/views/stats.js');
  const node = await stats.render();
  assert.match(node.textContent, /正确率趋势/);
  assert.match(node.textContent, /三科掌握度/);
  assert.match(node.textContent, /学习日历/);
  assert.ok(node.querySelectorAll('svg').length >= 2);
});

domTest('我的页面包含档案、每日目标与手动保存', async () => {
  const me = await import('../app/views/me.js');
  const node = await me.render();
  assert.match(node.textContent, /学习档案/);
  assert.match(node.textContent, /每日目标/);
  assert.match(node.textContent, /手动保存/);
  assert.ok(node.querySelector('[data-act="save"]'));
  assert.ok(node.querySelector('[data-act="export"]'));
  assert.ok(node.querySelector('[data-act="import"]'));
});

domTest('结算页显示得分与星级', async () => {
  const result = await import('../app/views/result.js');
  const node = await result.render(ctx({ sessionId: 'x' }));
  assert.match(node.textContent, /1 \/ 1/);
  assert.match(node.textContent, /再来一轮/);
});

domTest('答题后进度写入本地存档', () => {
  const profile = store.activeProfile();
  assert.ok(Object.keys(profile.progress).length >= 2);
});
