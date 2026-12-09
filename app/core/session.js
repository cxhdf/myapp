/** 跨页面传递：本轮结果、待复习题目（sessionStorage 持久化，刷新不丢） */

const LAST_KEY = 'xxd.lastSession';
const REVIEW_KEY = 'xxd.pendingReview';

function read(key) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* 隐私模式下静默失败 */ }
}

export function setLastSession(session) {
  write(LAST_KEY, session);
}

export function getLastSession() {
  return read(LAST_KEY);
}

export function clearLastSession() {
  write(LAST_KEY, null);
}

export function setPendingReview(payload) {
  write(REVIEW_KEY, payload);
}

export function takePendingReview() {
  const value = read(REVIEW_KEY);
  write(REVIEW_KEY, null);
  return value;
}
