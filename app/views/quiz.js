/** 答题页：题型渲染、判分、连击、生命、结算数据 */

import { store } from '../store.js';
import { loadIndex, loadBank, buildRound, buildFreeRound, buildExamRound } from '../core/bank.js';
import { judge, hasResponse, TYPE_LABEL } from '../core/grade.js';
import { recordReview } from '../core/srs.js';
import { starsFor } from '../core/stars.js';
import { EXAM_SIZE, EXAM_PASS_RATE, examVerdict } from '../core/exam.js';
import { takePendingReview, setLastSession } from '../core/session.js';
import { shuffle } from '../core/text.js';
import { icon, esc, toast, confirmSheet } from '../ui.js';
import { play, speak, stopSpeak, setSoundEnabled } from '../core/sound.js';
import { errorCard, termLabel } from './parts.js';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
let S = null;

export function leave() {
  stopSpeak();
  if (S?.onKey) document.removeEventListener('keydown', S.onKey);
  S = null;
}

function sessionId() {
  return `s_${Date.now().toString(36)}`;
}

export async function render(ctx) {
  const state = store.get();
  const profile = store.activeProfile();
  const settings = state.settings;
  setSoundEnabled(settings.sound);

  let questions = [];
  let meta = { subject: ctx.params.subject, term: ctx.params.term, unit: ctx.params.unit, unitName: '' };
  let isReview = false;
  let isExam = false;

  if (ctx.query.mode === 'review') {
    const pending = takePendingReview();
    if (!pending?.questions?.length) {
      toast('这组复习题已经做过了');
      location.hash = '#/review';
      return document.createElement('div');
    }
    questions = pending.questions;
    isReview = true;
    meta = { subject: 'mix', term: '', unit: 'review', unitName: '今日复习' };
  } else {
    const index = await loadIndex();
    const term = index.terms.find((item) => item.id === ctx.params.term);
    if (!term) return errorCard('找不到这一册题库');
    const bank = await loadBank(term);
    if (ctx.query.mode === 'exam' || ctx.params.unit === 'exam') {
      isExam = true;
      questions = buildExamRound({ bank, size: EXAM_SIZE });
      meta.unit = 'exam';
      meta.unitName = `${termLabel(term)}期末考试`;
      meta.termLabel = termLabel(term);
    } else if (ctx.params.unit === 'all') {
      questions = buildFreeRound({ bank, size: 12, progress: profile.progress });
      meta.unitName = '自由练习';
    } else {
      const unit = bank.units.find((item) => item.id === ctx.params.unit);
      questions = buildRound({ bank, unitId: ctx.params.unit, size: 10, progress: profile.progress });
      meta.unitName = unit?.title || '单元练习';
      meta.unitTitle = unit?.title;
    }
  }

  if (!questions.length) return errorCard('这一关还没有题目');

  S = {
    questions,
    index: 0,
    results: [],
    lives: 3,
    combo: 0,
    bestCombo: 0,
    startedAt: Date.now(),
    attempted: new Set(),
    current: null,
    meta,
    isReview,
    isExam,
  };

  const root = document.createElement('div');
  root.className = 'quiz fade-in';
  root.innerHTML = `
    <div class="quiz__top">
      <button class="quiz__close" data-act="close" aria-label="${isExam ? '退出考试' : '退出练习'}">${icon('close', 22)}</button>
      <div class="quiz__progress">
        <div class="progress"><div class="progress__bar" id="bar"></div></div>
      </div>
      <span class="chip chip--accent" id="combo" hidden>🔥 0</span>
      ${isExam
    ? `<span class="chip chip--info">考试 ${EXAM_SIZE} 题</span>`
    : '<span class="chip chip--danger" id="lives" aria-label="剩余机会">❤❤❤</span>'}
    </div>
    <div class="quiz__body" id="body"></div>
    <div id="feedback" aria-live="polite"></div>
    <div class="quiz__foot">
      <button class="btn btn--primary btn--block btn--lg" id="check" disabled>检查</button>
    </div>`;

  const body = root.querySelector('#body');
  const bar = root.querySelector('#bar');
  const checkBtn = root.querySelector('#check');
  const livesEl = root.querySelector('#lives');
  const comboEl = root.querySelector('#combo');
  const feedbackEl = root.querySelector('#feedback');

  function updateChrome() {
    bar.style.width = `${Math.round((S.index / S.questions.length) * 100)}%`;
    if (livesEl) {
      livesEl.textContent = '❤'.repeat(Math.max(0, S.lives)) + '♡'.repeat(Math.max(0, 3 - S.lives));
    }
    comboEl.hidden = S.combo < 2;
    comboEl.textContent = `🔥 ${S.combo}`;
  }

  function renderInput(question, resp) {
    const input = root.querySelector('#input');
    if (!input) return;
    if (question.type === 'single' || question.type === 'judge' || question.type === 'listen' || question.type === 'multi') {
      const keys = ['A', 'B', 'C', 'D', 'E', 'F'];
      input.innerHTML = `<div class="option-list">${question.options.map((option, index) => `
        <button class="option" data-choice="${index}" aria-pressed="${resp.choices.includes(index)}">
          <span class="option__key">${keys[index] || index + 1}</span>
          <span>${esc(option)}</span>
        </button>`).join('')}</div>`;
      input.querySelectorAll('[data-choice]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const index = Number(btn.dataset.choice);
          if (question.type === 'multi') {
            resp.choices = resp.choices.includes(index)
              ? resp.choices.filter((i) => i !== index)
              : [...resp.choices, index];
          } else {
            resp.choices = [index];
          }
          play('tap');
          renderInput(question, resp);
          syncCheck();
        });
      });
      return;
    }

    if (question.type === 'fill') {
      if (question.input === 'text') {
        // 中文/拼音答案：用系统键盘（手机上可切中文输入法）
        input.innerHTML = `
          <input class="answer-input" type="text" inputmode="text" autocomplete="off"
            autocapitalize="off" spellcheck="false" maxlength="20"
            aria-label="你的答案" placeholder="在这里输入答案" value="${esc(resp.text)}">`;
        const field = input.querySelector('input');
        field.addEventListener('input', () => {
          resp.text = field.value;
          syncCheck();
        });
        field.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' && !checkBtn.disabled) {
            ev.preventDefault();
            checkBtn.click();
          }
        });
        return;
      }
      const letters = question.input === 'letters';
      const keys = letters ? LETTERS : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '.', '-'];
      input.innerHTML = `
        <div class="answer-box" aria-label="你的答案">${resp.text
    ? `${esc(resp.text)}<span class="answer-box__caret" aria-hidden="true"></span>`
    : '<span class="muted" style="font-size:16px">在这里输入</span>'}
        </div>
        <div class="keypad ${letters ? 'keypad--letters' : ''} mt-4">
          ${keys.map((key) => `<button class="key" data-key="${key}">${key}</button>`).join('')}
          <button class="key" data-key="back" aria-label="删除">⌫</button>
          <button class="key" data-key="clear" aria-label="清空">C</button>
        </div>`;
      input.querySelectorAll('[data-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.key;
          if (key === 'back') resp.text = resp.text.slice(0, -1);
          else if (key === 'clear') resp.text = '';
          else if (resp.text.length < 12) resp.text += key;
          play('tap');
          renderInput(question, resp);
          syncCheck();
        });
      });
      return;
    }

    if (question.type === 'order') {
      const used = resp.orderKeys || [];
      const pool = (S.orderPool || [])
        .filter((item) => !used.includes(item.index));
      input.innerHTML = `
        <div class="tokens" id="slot">
          ${used.length ? used.map((tokenIndex) => `<button class="token" data-remove="${tokenIndex}">${esc(question.tokens[tokenIndex])}</button>`).join('')
    : '<span class="muted small" style="align-self:center">按正确顺序点下面的词</span>'}
        </div>
        <div class="tokens mt-4" id="pool">
          ${pool.map((item) => `<button class="token" data-add="${item.index}">${esc(item.token)}</button>`).join('')}
        </div>`;
      input.querySelectorAll('[data-add]').forEach((btn) => {
        btn.addEventListener('click', () => {
          resp.orderKeys = [...used, Number(btn.dataset.add)];
          play('tap');
          renderInput(question, resp);
          syncCheck();
        });
      });
      input.querySelectorAll('[data-remove]').forEach((btn) => {
        btn.addEventListener('click', () => {
          resp.orderKeys = used.filter((i) => i !== Number(btn.dataset.remove));
          play('tap');
          renderInput(question, resp);
          syncCheck();
        });
      });
      return;
    }

    if (question.type === 'match') {
      const lefts = question.pairs.map((pair) => pair[0]);
      const rights = question.pairs.map((pair) => pair[1]);
      const linkedLeft = resp.links;
      input.innerHTML = `
        <div class="match-grid">
          <div class="stack" style="gap:8px">${lefts.map((left) => {
            const done = Object.prototype.hasOwnProperty.call(linkedLeft, left);
            return `<button class="match-item ${done ? 'match-item--done' : ''} ${resp.selected === left ? 'match-item--selected' : ''}"
              data-left="${esc(left)}" aria-pressed="${resp.selected === left}">
              ${esc(left)}${done ? ' ✓' : ''}</button>`;
          }).join('')}</div>
          <div class="stack" style="gap:8px">${rights.map((right) => {
            const taken = Object.values(linkedLeft).includes(right);
            return `<button class="match-item ${taken ? 'match-item--done' : ''}" data-right="${esc(right)}">${esc(right)}</button>`;
          }).join('')}</div>
        </div>
        <p class="small muted mt-2">先点左边，再点右边配对</p>`;
      input.querySelectorAll('[data-left]').forEach((btn) => {
        btn.addEventListener('click', () => {
          resp.selected = resp.selected === btn.dataset.left ? null : btn.dataset.left;
          play('tap');
          renderInput(question, resp);
          syncCheck();
        });
      });
      input.querySelectorAll('[data-right]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!resp.selected) { toast('先点左边的词'); return; }
          for (const [key, value] of Object.entries(resp.links)) {
            if (value === btn.dataset.right) delete resp.links[key];
          }
          resp.links[resp.selected] = btn.dataset.right;
          resp.selected = null;
          play('tap');
          renderInput(question, resp);
          syncCheck();
        });
      });
    }
  }

  function renderQuestion() {
    const question = S.questions[S.index];
    S.current = question;
    S.response = {
      choices: [], text: '', orderKeys: [], links: {}, selected: null,
    };
    if (question.type === 'order') {
      S.orderPool = shuffle(question.tokens.map((token, index) => ({ token, index })), Math.random);
    }
    feedbackEl.innerHTML = '';
    checkBtn.textContent = '检查';
    checkBtn.classList.remove('btn--accent');
    checkBtn.disabled = true;
    checkBtn.dataset.mode = 'check';

    const speakable = question.type === 'listen' || (question.audio && settings.tts);
    body.innerHTML = `
      <div class="quiz__skill">
        <span class="chip">${TYPE_LABEL[question.type] || '练习'}</span>
        <span>${esc(question.skill || '')}</span>
        <span class="muted">第 ${S.index + 1}/${S.questions.length} 题</span>
      </div>
      <div class="quiz__stem">${esc(question.prompt || question.stem)}</div>
      ${speakable ? `<button class="quiz__speak" data-act="speak">${icon('speaker', 18)} 再听一遍</button>` : ''}
      <div id="input"></div>`;

    if (speakable) {
      const speakBtn = body.querySelector('[data-act="speak"]');
      const run = () => speak(question.audio || question.stem, question.lang || 'en-US');
      speakBtn.addEventListener('click', run);
      if (question.type === 'listen') setTimeout(run, 250);
    }

    renderInput(question, S.response);
    updateChrome();
    body.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function syncCheck() {
    if (checkBtn.dataset.mode !== 'check') return;
    const question = S.current;
    const payload = question.type === 'order'
      ? { order: (S.response.orderKeys || []).map((key) => question.tokens[key]) }
      : S.response;
    checkBtn.disabled = !hasResponse(question, payload);
  }

  function recordAnswer(question, ok) {
    store.update((state) => {
      const profile2 = state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
      const entry = recordReview(profile2.progress[question.id], ok, Date.now());
      if (question.subject) entry.subject = question.subject;
      profile2.progress[question.id] = entry;
    });
  }

  function showFeedback(question, ok, result) {
    const explain = question.explain ? `<p class="feedback__explain">${esc(question.explain)}</p>` : '';
    feedbackEl.innerHTML = `
      <div class="feedback ${ok ? 'feedback--ok' : 'feedback--bad'}">
        <div class="feedback__title">${ok ? '✓ 答对了' : '✗ 再想想'}</div>
        ${ok ? '' : `<div class="feedback__answer">正确答案：${esc(result.expected)}</div>
          <div class="small" style="color:var(--c-text-2)">你的答案：${esc(result.given)}</div>`}
        ${explain}
        <div class="row" style="gap:8px">
          <button class="btn btn--primary grow" data-act="next">${S.index === S.questions.length - 1 || (!S.isExam && S.lives <= 0) ? '看结果' : '继续'}</button>
          ${ok || S.isExam ? '' : '<button class="btn btn--ghost" data-act="retry">再试一次</button>'}
        </div>
      </div>`;
    feedbackEl.querySelector('[data-act="next"]').addEventListener('click', () => {
      S.index += 1;
      if (S.index >= S.questions.length || (!S.isExam && S.lives <= 0 && !ok)) finish();
      else renderQuestion();
    });
    feedbackEl.querySelector('[data-act="retry"]')?.addEventListener('click', () => {
      feedbackEl.innerHTML = '';
      checkBtn.dataset.mode = 'check';
      checkBtn.textContent = '检查';
      checkBtn.classList.remove('btn--accent');
      S.response = { choices: [], text: '', orderKeys: [], links: {}, selected: null };
      renderInput(S.current, S.response);
      syncCheck();
    });
    feedbackEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function finish() {
    const results = S.results;
    const total = results.length;
    const correct = results.filter((item) => item.ok).length;
    const stars = starsFor(correct, total);
    const session = {
      id: sessionId(),
      at: Date.now(),
      subject: S.meta.subject,
      term: S.meta.term,
      unit: S.meta.unit,
      unitName: S.meta.unitName,
      termLabel: S.meta.termLabel,
      total,
      correct,
      ms: Date.now() - S.startedAt,
      stars,
      bestCombo: S.bestCombo,
      items: results.slice(-20),
    };

    if (S.isExam) {
      const verdict = examVerdict(correct, total);
      const record = store.recordExam(S.meta.term, {
        correct,
        total,
        at: session.at,
        passRate: EXAM_PASS_RATE,
      });
      session.exam = true;
      session.examPassed = record.passed;
      session.passedNow = record.passedNow;
      session.passRate = EXAM_PASS_RATE;
      session.need = verdict.need;
    }

    setLastSession(session);
    store.recordSession({
      subject: session.subject,
      term: session.term,
      unit: session.unit,
      total,
      correct,
      ms: session.ms,
      stars,
    });
    if (!S.isReview && !S.isExam) {
      store.setSettings({
        lastSession: {
          subject: S.meta.subject,
          term: S.meta.term,
          unit: S.meta.unit === 'all' ? (S.questions[0]?.unit || '') : S.meta.unit,
          unitName: S.meta.unitName,
        },
      });
    }
    play(S.isExam ? (session.examPassed ? 'win' : 'bad') : correct / Math.max(1, total) >= 0.6 ? 'win' : 'bad');
    location.hash = `#/result/${session.id}`;
  }

  checkBtn.addEventListener('click', () => {
    if (checkBtn.dataset.mode === 'next') {
      feedbackEl.querySelector('[data-act="next"]')?.click();
      return;
    }
    const question = S.current;
    const payload = question.type === 'order'
      ? { order: S.response.orderKeys.map((tokenIndex) => question.tokens[tokenIndex]) }
      : S.response;
    const result = judge(question, payload);
    const firstAttempt = !S.attempted.has(S.index);
    if (firstAttempt) {
      S.attempted.add(S.index);
      S.results.push({ qid: question.id, ok: result.ok, stem: question.stem, expected: result.expected, given: result.given, unit: question.unit, skill: question.skill });
      recordAnswer(question, result.ok);
      if (result.ok) {
        S.combo += 1;
        S.bestCombo = Math.max(S.bestCombo, S.combo);
        play('ok');
      } else {
        S.combo = 0;
        if (!S.isExam) S.lives -= 1;
        play('bad');
      }
      if (navigator.vibrate) navigator.vibrate(result.ok ? 20 : [30, 40, 30]);
    } else if (!result.ok) {
      play('bad');
    } else {
      play('ok');
    }
    checkBtn.disabled = true;
    checkBtn.dataset.mode = 'next';
    if (result.ok) {
      checkBtn.textContent = S.index === S.questions.length - 1 ? '看结果' : '继续';
      checkBtn.classList.add('btn--accent');
    } else {
      checkBtn.textContent = S.index === S.questions.length - 1 ? '看结果' : '继续';
      checkBtn.classList.add('btn--accent');
      checkBtn.disabled = false;
    }
    updateChrome();
    showFeedback(question, result.ok, result);
  });

  root.querySelector('[data-act="close"]').addEventListener('click', async () => {
    const ok = await confirmSheet({
      title: '要退出这一轮吗？',
      text: '已经答过的题会保存，没答完不会计星。',
      okText: '退出',
      cancelText: '继续答题',
      danger: true,
    });
    if (ok) history.back();
  });

  function onKey(ev) {
    if (!S) return;
    if (checkBtn.dataset.mode === 'next') {
      if (ev.key === 'Enter') checkBtn.click();
      return;
    }
    const question = S.current;
    if (!question) return;
    if (ev.key === 'Enter' && !checkBtn.disabled) { checkBtn.click(); return; }
    if (question.type === 'fill' && question.input !== 'letters') {
      if (/^[0-9]$/.test(ev.key) && S.response.text.length < 12) {
        S.response.text += ev.key;
        renderInput(question, S.response);
        syncCheck();
      } else if (ev.key === 'Backspace') {
        S.response.text = S.response.text.slice(0, -1);
        renderInput(question, S.response);
        syncCheck();
      }
    }
    if (['single', 'judge', 'listen'].includes(question.type)) {
      const index = Number(ev.key) - 1;
      if (index >= 0 && index < question.options.length) {
        S.response.choices = [index];
        renderInput(question, S.response);
        syncCheck();
      }
    }
  }
  document.addEventListener('keydown', onKey);
  S.onKey = onKey;

  renderQuestion();
  updateChrome();
  requestAnimationFrame(() => checkBtn.focus({ preventScroll: true }));
  return root;
}
