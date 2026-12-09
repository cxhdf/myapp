import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createStore, createMemoryBackend, defaultState, pushHistory, todayStr, SCHEMA_VERSION, HISTORY_CAP,
} from '../app/store.js';

function freshStore() {
  const backend = createMemoryBackend();
  return { backend, store: createStore({ backend, key: 'test' }) };
}

test('首次加载生成默认档案', () => {
  const { store } = freshStore();
  const state = store.init();
  assert.equal(state.schemaVersion, SCHEMA_VERSION);
  assert.equal(state.profiles.length, 1);
  assert.equal(state.profiles[0].name, '小朋友');
  assert.equal(state.activeProfileId, state.profiles[0].id);
});

test('保存后新实例能读回', () => {
  const { backend, store } = freshStore();
  store.init();
  store.setSettings({ dailyGoal: 45 });
  store.recordSession({ subject: 'chinese', term: 'g3t1', unit: 'u1', total: 10, correct: 8, ms: 60000, stars: 2 });

  const again = createStore({ backend, key: 'test' });
  const state = again.init();
  assert.equal(state.settings.dailyGoal, 45);
  assert.equal(state.profiles[0].history.length, 1);
  assert.equal(state.profiles[0].history[0].stars, 2);
  assert.equal(state.profiles[0].streak.lastDay, todayStr());
});

test('坏 JSON 不崩溃，并保留一份坏数据', () => {
  const backend = createMemoryBackend();
  backend.setItem('test', '{不是 json');
  const store = createStore({ backend, key: 'test' });
  const state = store.init();
  assert.equal(state.profiles.length, 1);
  assert.ok(store.lastError);
  const keys = [];
  for (let i = 0; i < backend.length; i += 1) keys.push(backend.key(i));
  assert.ok(keys.some((key) => key.startsWith('test.broken.')));
});

test('更高版本的数据拒绝加载并回退默认', () => {
  const backend = createMemoryBackend();
  const data = defaultState();
  data.schemaVersion = 99;
  backend.setItem('test', JSON.stringify(data));
  const store = createStore({ backend, key: 'test' });
  const state = store.init();
  assert.equal(state.schemaVersion, SCHEMA_VERSION);
  assert.ok(store.lastError.message.includes('更高版本'));
});

test('update 会触发订阅', () => {
  const { store } = freshStore();
  store.init();
  let calls = 0;
  const off = store.subscribe(() => { calls += 1; });
  store.update((state) => { state.settings.dailyGoal = 12; });
  off();
  store.update((state) => { state.settings.dailyGoal = 13; });
  assert.equal(calls, 1);
});

test('导出再导入数据一致', () => {
  const { store } = freshStore();
  store.init();
  store.update((state) => {
    state.profiles[0].progress['q1'] = { seen: 3, correct: 2, wrong: 1, box: 1, dueAt: 0, lastAt: 1, mastered: false };
  });
  store.recordSession({ subject: 'math', term: 'g1t1', unit: 'u1', total: 8, correct: 8, ms: 1000, stars: 3 });
  const text = store.exportJSON();

  const target = freshStore();
  target.store.init();
  const result = target.store.importJSON(text);
  assert.equal(result.profiles, 1);
  assert.equal(result.records, 1);
  assert.deepEqual(target.store.get().profiles[0].progress['q1'], {
    seen: 3, correct: 2, wrong: 1, box: 1, dueAt: 0, lastAt: 1, mastered: false,
  });
});

test('导入非法数据抛错且不破坏现有状态', () => {
  const { store } = freshStore();
  store.init();
  const before = store.get().profiles[0].id;
  assert.throws(() => store.importJSON('{"data":{"schemaVersion":1,"profiles":[]}}'), /没有档案/);
  assert.throws(() => store.importJSON('not json'), /合法的 JSON/);
  assert.equal(store.get().profiles[0].id, before);
});

test('多档案：新增、切换、删除，最后一个不可删', () => {
  const { store } = freshStore();
  store.init();
  const second = store.addProfile({ name: '妹妹', avatar: '🐼' });
  assert.equal(store.get().profiles.length, 2);

  store.setActiveProfile(second.id);
  assert.equal(store.activeProfile().name, '妹妹');

  store.removeProfile(second.id);
  assert.equal(store.get().profiles.length, 1);
  assert.equal(store.get().activeProfileId, store.get().profiles[0].id);

  store.removeProfile(store.get().profiles[0].id);
  assert.equal(store.get().profiles.length, 1, '最后一个档案不能删除');
});

test('历史记录有上限', () => {
  const { store } = freshStore();
  store.init();
  const profile = store.get().profiles[0];
  for (let i = 0; i < HISTORY_CAP + 30; i += 1) {
    pushHistory(profile, { subject: 'chinese', term: 'g1t1', unit: 'u1', total: 1, correct: 1, ms: 1, stars: 1 });
  }
  assert.equal(profile.history.length, HISTORY_CAP);
  assert.equal(profile.history.at(-1).at > 0, true, '保留最新记录');
});

test('连续天数：隔天 +1，中断重置', () => {
  const { store } = freshStore();
  store.init();
  store.markStudyDay('2026-01-01');
  assert.equal(store.activeProfile().streak.days, 1);
  store.markStudyDay('2026-01-01');
  assert.equal(store.activeProfile().streak.days, 1, '同一天不增加');
  store.markStudyDay('2026-01-02');
  assert.equal(store.activeProfile().streak.days, 2);
  store.markStudyDay('2026-01-05');
  assert.equal(store.activeProfile().streak.days, 1, '中断后重新计数');
});

test('写入失败时降级为内存模式', () => {
  const backend = {
    getItem: () => null,
    setItem: () => { throw new Error('QuotaExceeded'); },
    removeItem: () => {},
    length: 0,
    key: () => null,
  };
  const store = createStore({ backend, key: 'test' });
  const state = store.init();
  assert.equal(state.profiles.length, 1);
  assert.equal(store.ephemeral, true);
  assert.equal(store.save().ok, false);
});

test('reset 回到默认状态', () => {
  const { store } = freshStore();
  store.init();
  store.addProfile({ name: '弟弟' });
  store.reset();
  assert.equal(store.get().profiles.length, 1);
  assert.equal(store.get().profiles[0].name, '小朋友');
});
