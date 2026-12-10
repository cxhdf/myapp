/** 文本归一化：全角转半角、去空格、大小写、标点统一 */

export function toHalfWidth(input) {
  return String(input ?? '').replace(/[\uFF01-\uFF5E]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');
}

export function normalizeAnswer(input) {
  return toHalfWidth(input)
    .normalize('NFKC')
    .replace(/\s+/g, '')
    .replace(/[，。！？、；：""''（）]/g, '')
    .toLowerCase();
}

/** 忽略声调/重音符号（只用于填空作答，选择题仍区分声调） */
export function normalizeLooseAnswer(input) {
  return normalizeAnswer(
    toHalfWidth(input)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, ''),
  );
}

export function isSameAnswerLoose(given, expected) {
  const list = Array.isArray(expected) ? expected : [expected];
  const target = normalizeLooseAnswer(given);
  if (!target) return false;
  return list.some((item) => normalizeLooseAnswer(item) === target);
}

export function normalizeLoose(input) {
  return toHalfWidth(input).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function isSameAnswer(given, expected) {
  const list = Array.isArray(expected) ? expected : [expected];
  const target = normalizeAnswer(given);
  if (!target) return false;
  return list.some((item) => normalizeAnswer(item) === target);
}

/** 中文数字与阿拉伯数字互认（1 ↔ 一），用于填空答案比对 */
const CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

export function cnToNum(text) {
  const raw = normalizeAnswer(text);
  if (/^\d+$/.test(raw)) return Number(raw);
  if (!/^[零一二三四五六七八九十百]+$/.test(raw)) return null;
  if (raw === '十') return 10;
  let total = 0;
  let section = 0;
  let num = 0;
  for (const ch of raw) {
    if (ch === '百') { total += (num || 1) * 100; num = 0; }
    else if (ch === '十') { section += (num || 1) * 10; num = 0; }
    else if (ch === '零') { num = 0; }
    else {
      const idx = CN_DIGITS.indexOf(ch);
      if (idx < 0) return null;
      num = idx;
    }
  }
  return total + section + num;
}

export function sameNumber(given, expected) {
  const a = cnToNum(given);
  const b = cnToNum(expected);
  return a !== null && b !== null && a === b;
}

export function shuffle(list, rng = Math.random) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
