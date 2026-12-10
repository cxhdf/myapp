/**
 * 本地存储层：单键 localStorage + 版本迁移 + 备份导入导出 + 容量保护。
 * 通过可注入的 backend 便于测试（Node 下用内存实现）。
 */

export const STORAGE_KEY = 'xxd.v1';
export const SCHEMA_VERSION = 1;
export const HISTORY_CAP = 2000;
export const MAX_BYTES = 4 * 1024 * 1024;

export function createMemoryBackend() {
  const map = new Map();
  return {
    kind: 'memory',
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
  };
}

export function detectBackend() {
  try {
    if (typeof localStorage === 'undefined') throw new Error('no localStorage');
    const probe = '__xxd_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return createMemoryBackend();
  }
}

export function defaultSettings() {
  return {
    dailyGoal: 30,
    sound: true,
    haptics: true,
    tts: true,
    motion: true,
    fontScale: 1,
    theme: 'auto',
    gradeLevel: 3,
    englishEdition: 'pep',
    reviewPerDay: 20,
    lastSession: null,
  };
}

export function createProfile({ name = '小朋友', avatar = '🐣', id = makeId('p') } = {}) {
  return {
    id,
    name,
    avatar,
    createdAt: Date.now(),
    streak: { days: 0, lastDay: null },
    progress: {},
    exams: {},
    history: [],
  };
}

export function defaultState() {
  const profile = createProfile({ name: '小朋友', avatar: '🐣' });
  return {
    schemaVersion: SCHEMA_VERSION,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    settings: defaultSettings(),
    activeProfileId: profile.id,
    profiles: [profile],
  };
}

export function makeId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

/** 规范一条练习记录 */
export function normalizeHistory(entry = {}) {
  return {
    id: String(entry.id || makeId('h')),
    at: Number(entry.at) || Date.now(),
    subject: String(entry.subject || ''),
    term: String(entry.term || ''),
    unit: String(entry.unit || ''),
    total: Number(entry.total) || 0,
    correct: Number(entry.correct) || 0,
    ms: Number(entry.ms) || 0,
    stars: Number(entry.stars) || 0,
  };
}

/** 追加历史并执行上限裁剪（只改内存） */
export function pushHistory(profile, entry) {
  const item = normalizeHistory(entry);
  profile.history.push(item);
  if (profile.history.length > HISTORY_CAP) {
    profile.history.splice(0, profile.history.length - HISTORY_CAP);
  }
  return item;
}

/** 学习日与连续天数（只改内存） */
export function touchStreak(profile, dateStr) {
  const streak = profile.streak;
  if (streak.lastDay === dateStr) return streak;
  const diff = streak.lastDay ? Math.round((dayStart(dateStr) - dayStart(streak.lastDay)) / 86400000) : null;
  streak.days = diff === 1 ? streak.days + 1 : 1;
  streak.lastDay = dateStr;
  return streak;
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 结构校验：不合法直接抛错，由调用方决定提示方式 */
export function validateState(raw) {
  if (!isPlainObject(raw)) throw new Error('数据格式不正确：不是对象');
  const version = raw.schemaVersion ?? 0;
  if (!Number.isInteger(version) || version < 1) throw new Error('数据格式不正确：缺少版本号');
  if (version > SCHEMA_VERSION) throw new Error('备份来自更高版本，请先更新应用');
  if (!Array.isArray(raw.profiles) || raw.profiles.length === 0) throw new Error('数据格式不正确：没有档案');
  for (const profile of raw.profiles) {
    if (!isPlainObject(profile) || typeof profile.id !== 'string') throw new Error('数据格式不正确：档案缺少 id');
    if (typeof profile.name !== 'string') throw new Error('数据格式不正确：档案缺少昵称');
    if (!isPlainObject(profile.progress)) throw new Error('数据格式不正确：progress 应为对象');
    if (!Array.isArray(profile.history)) throw new Error('数据格式不正确：history 应为数组');
  }
  return true;
}

/** 把任何历史版本补齐成当前版本 */
export function migrate(raw) {
  const state = JSON.parse(JSON.stringify(raw));
  state.schemaVersion = SCHEMA_VERSION;
  state.settings = { ...defaultSettings(), ...(isPlainObject(state.settings) ? state.settings : {}) };
  if (!state.activeProfileId || !state.profiles.some((p) => p.id === state.activeProfileId)) {
    state.activeProfileId = state.profiles[0].id;
  }
  state.profiles = state.profiles.map((profile) => {
    const next = {
      id: profile.id,
      name: profile.name || '小朋友',
      avatar: profile.avatar || '🐣',
      createdAt: Number(profile.createdAt) || Date.now(),
      streak: {
        days: Number(profile.streak?.days) || 0,
        lastDay: profile.streak?.lastDay ?? null,
      },
      progress: {},
      exams: {},
      history: [],
    };
    for (const [termId, record] of Object.entries(profile.exams || {})) {
      if (!isPlainObject(record)) continue;
      next.exams[termId] = {
        passed: Boolean(record.passed),
        at: Number(record.at) || 0,
        correct: Number(record.correct) || 0,
        total: Number(record.total) || 0,
        rate: Number(record.rate) || 0,
        attempts: Number(record.attempts) || 0,
      };
    }
    for (const [qid, entry] of Object.entries(profile.progress || {})) {
      if (!isPlainObject(entry)) continue;
      next.progress[qid] = {
        seen: Number(entry.seen) || 0,
        correct: Number(entry.correct) || 0,
        wrong: Number(entry.wrong) || 0,
        box: Number.isInteger(entry.box) ? entry.box : 0,
        dueAt: Number(entry.dueAt) || 0,
        lastAt: Number(entry.lastAt) || 0,
        mastered: Boolean(entry.mastered),
        ...(typeof entry.subject === 'string' && entry.subject ? { subject: entry.subject } : {}),
      };
    }
    next.history = (profile.history || [])
      .filter((h) => isPlainObject(h) && h.subject)
      .slice(-HISTORY_CAP)
      .map((h) => ({
        id: String(h.id || makeId('h')),
        at: Number(h.at) || Date.now(),
        subject: String(h.subject),
        term: String(h.term || ''),
        unit: String(h.unit || ''),
        total: Number(h.total) || 0,
        correct: Number(h.correct) || 0,
        ms: Number(h.ms) || 0,
        stars: Number(h.stars) || 0,
      }));
    return next;
  });
  state.createdAt = Number(state.createdAt) || Date.now();
  state.updatedAt = Number(state.updatedAt) || Date.now();
  return state;
}

export function createStore({ backend = detectBackend(), key = STORAGE_KEY } = {}) {
  let state = null;
  let ephemeral = false;
  let lastError = null;
  const listeners = new Set();

  function emit() {
    for (const fn of listeners) {
      try { fn(state); } catch (err) { console.error('[store] listener error', err); }
    }
  }

  function persist() {
    if (ephemeral) return { ok: false, reason: 'ephemeral', at: Date.now() };
    try {
      const json = JSON.stringify(state);
      if (json.length > MAX_BYTES) {
        trimHistory();
        return persist();
      }
      backend.setItem(key, json);
      return { ok: true, at: Date.now(), bytes: json.length };
    } catch (err) {
      lastError = err;
      ephemeral = true;
      return { ok: false, reason: 'quota', at: Date.now(), error: err };
    }
  }

  function trimHistory() {
    for (const profile of state.profiles) {
      const over = profile.history.length - Math.floor(HISTORY_CAP / 2);
      if (over > 0) profile.history.splice(0, over);
    }
  }

  function init() {
    const raw = backend.getItem(key);
    if (!raw) {
      state = defaultState();
      persist();
      return state;
    }
    try {
      const parsed = JSON.parse(raw);
      validateState(parsed);
      state = migrate(parsed);
    } catch (err) {
      lastError = err;
      // 坏数据不静默丢弃：备份到旁路键，再从默认状态开始
      try { backend.setItem(`${key}.broken.${Date.now()}`, raw); } catch { /* ignore */ }
      state = defaultState();
      persist();
    }
    return state;
  }

  function get() {
    if (!state) init();
    return state;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function update(mutator) {
    const next = typeof mutator === 'function' ? mutator(get()) : mutator;
    if (next) state = next;
    state.updatedAt = Date.now();
    const result = persist();
    emit();
    return result;
  }

  function save() {
    get();
    state.updatedAt = Date.now();
    return persist();
  }

  function activeProfile() {
    const s = get();
    return s.profiles.find((p) => p.id === s.activeProfileId) || s.profiles[0];
  }

  function setActiveProfile(id) {
    return update((s) => {
      if (s.profiles.some((p) => p.id === id)) s.activeProfileId = id;
    });
  }

  function addProfile({ name, avatar } = {}) {
    const profile = createProfile({ name: name || `小朋友${get().profiles.length + 1}`, avatar: avatar || '🐼' });
    update((s) => { s.profiles.push(profile); });
    return profile;
  }

  function removeProfile(id) {
    return update((s) => {
      if (s.profiles.length <= 1) return;
      s.profiles = s.profiles.filter((p) => p.id !== id);
      if (!s.profiles.some((p) => p.id === s.activeProfileId)) {
        s.activeProfileId = s.profiles[0].id;
      }
    });
  }

  function patchProfile(id, patch) {
    return update((s) => {
      const profile = s.profiles.find((p) => p.id === id);
      if (profile) Object.assign(profile, patch);
    });
  }

  function setSettings(patch) {
    return update((s) => { Object.assign(s.settings, patch); });
  }

  /** 只改内存，不落盘：用于 update() 内部批量修改 */
  function addHistory(entry) {
    return pushHistory(activeProfile(), entry);
  }

  /** 一轮练习结束：写历史 + 记学习日，只落盘一次 */
  function recordSession(entry, dateStr = todayStr()) {
    const item = normalizeHistory(entry);
    update((state) => {
      const profile = state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
      pushHistory(profile, item);
      touchStreak(profile, dateStr);
    });
    return item;
  }

  /** 记录学习日，维护连续天数（会落盘） */
  function markStudyDay(dateStr) {
    let streak = null;
    update((state) => {
      const profile = state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
      streak = touchStreak(profile, dateStr);
    });
    return streak;
  }

  /** 期末考试结果：通过后永久保留（再考砸也不会撤销） */
  function recordExam(termId, { correct = 0, total = 0, at = Date.now(), passRate = 0.9 } = {}) {
    const rate = total ? correct / total : 0;
    const passedNow = rate >= passRate;
    let record = null;
    update((state) => {
      const profile = state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0];
      if (!isPlainObject(profile.exams)) profile.exams = {};
      const prev = profile.exams[termId] || { passed: false, attempts: 0 };
      record = {
        passed: Boolean(prev.passed) || passedNow,
        at,
        correct,
        total,
        rate,
        attempts: (Number(prev.attempts) || 0) + 1,
      };
      profile.exams[termId] = record;
    });
    return { ...record, passedNow };
  }

  function exportJSON() {
    const s = get();
    const payload = {
      app: 'studyquest',
      exportedAt: new Date().toISOString(),
      schemaVersion: SCHEMA_VERSION,
      data: s,
    };
    return JSON.stringify(payload, null, 2);
  }

  function importJSON(text) {
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error('文件不是合法的 JSON');
    }
    const data = payload?.data ?? payload;
    validateState(data);
    const migrated = migrate(data);
    state = migrated;
    state.updatedAt = Date.now();
    persist();
    emit();
    return {
      profiles: state.profiles.length,
      records: state.profiles.reduce((sum, p) => sum + p.history.length, 0),
    };
  }

  function reset() {
    state = defaultState();
    try { backend.removeItem(key); } catch { /* ignore */ }
    persist();
    emit();
    return state;
  }

  return {
    init, get, subscribe, update, save,
    activeProfile, setActiveProfile, addProfile, removeProfile, patchProfile,
    setSettings, addHistory, recordSession, recordExam, markStudyDay,
    exportJSON, importJSON, reset,
    get ephemeral() { return ephemeral; },
    get lastError() { return lastError; },
    get key() { return key; },
  };
}

export function dayStart(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getTime();
}

export function todayStr(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 全局单例：浏览器里用 localStorage，其他环境自动退化为内存 */
export const store = createStore();
