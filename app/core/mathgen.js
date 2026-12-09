/** 数学题生成器：模板 + 确定性随机（同一 id 永远生成同一题，保证进度不串） */

export function hashString(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const randInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const pick = (rng, list) => list[Math.floor(rng() * list.length)];

const NAMES = ['小明', '小红', '小美', '小杰', '阿明', '阿花'];
const PLACES = ['广州塔', '花城广场', '越秀公园', '沙面', '地铁三号线', '珠江边'];

const PLACE_TOKEN = '{place}';
const NAME_TOKEN = '{name}';

function fillTokens(text, rng) {
  return text
    .replaceAll(PLACE_TOKEN, pick(rng, PLACES))
    .replaceAll(NAME_TOKEN, pick(rng, NAMES));
}

export const GENERATORS = {
  arith(rng, params = {}) {
    const min = params.min ?? 1;
    const max = params.max ?? 20;
    const op = params.op ?? '+';
    let a = randInt(rng, min, max);
    let b = randInt(rng, min, max);
    let result;
    let expression;
    if (op === '+') {
      result = a + b;
      expression = `${a} + ${b}`;
    } else if (op === '-') {
      if (a < b) [a, b] = [b, a];
      result = a - b;
      expression = `${a} - ${b}`;
    } else if (op === '×') {
      a = randInt(rng, params.factorMin ?? 2, params.factorMax ?? 9);
      b = randInt(rng, params.factorMin ?? 2, params.factorMax ?? 9);
      result = a * b;
      expression = `${a} × ${b}`;
    } else {
      b = randInt(rng, 2, 9);
      result = randInt(rng, 2, 9);
      a = b * result;
      expression = `${a} ÷ ${b}`;
    }
    const blank = params.blank === 'b';
    const stem = blank ? `${a} ${op} □ = ${result}，□ 里填几？` : `${expression} = ?`;
    return {
      type: 'fill',
      input: 'number',
      stem,
      answer: [String(blank ? b : result)],
      explain: `${expression} = ${result}`,
    };
  },

  compare(rng, params = {}) {
    const min = params.min ?? 1;
    const max = params.max ?? 100;
    let a = randInt(rng, min, max);
    let b = randInt(rng, min, max);
    if (params.forceEqual && rng() < 0.3) b = a;
    const symbol = a > b ? '>' : a < b ? '<' : '=';
    return {
      type: 'single',
      stem: `${a} ○ ${b}，○ 里应填？`,
      options: ['>', '<', '='],
      answer: [symbol],
      explain: `${a} ${symbol} ${b}`,
    };
  },

  unit(rng, params = {}) {
    const pairs = params.pairs ?? [['米', '厘米', 100], ['千克', '克', 1000]];
    const [from, to, rate] = pick(rng, pairs);
    const value = randInt(rng, 2, 9);
    return {
      type: 'fill',
      input: 'number',
      stem: `${value} ${from} = ? ${to}`,
      answer: [String(value * rate)],
      explain: `1 ${from} = ${rate} ${to}，所以 ${value} ${from} = ${value * rate} ${to}`,
    };
  },

  missing(rng, params = {}) {
    const max = params.max ?? 100;
    const sum = randInt(rng, 5, max);
    const part = randInt(rng, 1, sum - 1);
    const op = params.op ?? '+';
    if (op === '-') {
      const start = sum;
      const minus = part;
      const answer = start - minus;
      return {
        type: 'fill',
        input: 'number',
        stem: `${start} - □ = ${answer}，□ 里填几？`,
        answer: [String(minus)],
        explain: `${start} - ${minus} = ${answer}`,
      };
    }
    return {
      type: 'fill',
      input: 'number',
      stem: `${part} + □ = ${sum}，□ 里填几？`,
      answer: [String(sum - part)],
      explain: `${sum} - ${part} = ${sum - part}`,
    };
  },

  perimeter(rng, params = {}) {
    const shape = params.shape ?? 'rect';
    if (shape === 'square') {
      const side = randInt(rng, 2, 12);
      return {
        type: 'fill',
        input: 'number',
        stem: `一个正方形的边长是 ${side} 厘米，它的周长是多少厘米？`,
        answer: [String(side * 4)],
        explain: `正方形周长 = 边长 × 4，${side} × 4 = ${side * 4}（厘米）`,
      };
    }
    const long = randInt(rng, 4, 15);
    const short = randInt(rng, 2, long - 1);
    return {
      type: 'fill',
      input: 'number',
      stem: `一个长方形的长是 ${long} 米，宽是 ${short} 米，它的周长是多少米？`,
      answer: [String(2 * (long + short))],
      explain: `长方形周长 =（长 + 宽）× 2，(${long} + ${short}) × 2 = ${2 * (long + short)}（米）`,
    };
  },

  fraction(rng, params = {}) {
    const den = params.den ?? randInt(rng, 3, 9);
    const a = randInt(rng, 1, den - 1);
    const b = randInt(rng, 1, den - a);
    const sum = a + b;
    const options = [`${sum}/${den}`, `${a * b}/${den}`, `${sum}/${den + 1}`, `${sum + 1}/${den}`];
    const unique = [...new Set(options)];
    return {
      type: 'single',
      stem: `${a}/${den} + ${b}/${den} = ？`,
      options: unique,
      answer: [`${sum}/${den}`],
      explain: `分母不变，分子相加：${a} + ${b} = ${sum}，所以是 ${sum}/${den}`,
    };
  },

  multiple(rng, params = {}) {
    const base = randInt(rng, 2, Math.min(9, params.maxBase ?? 9));
    const times = randInt(rng, 2, Math.min(9, params.maxTimes ?? 9));
    const askProduct = params.ask !== 'quotient';
    if (askProduct) {
      return {
        type: 'fill',
        input: 'number',
        stem: `${base} 的 ${times} 倍是多少？`,
        answer: [String(base * times)],
        explain: `${base} × ${times} = ${base * times}`,
      };
    }
    return {
      type: 'fill',
      input: 'number',
      stem: `${base * times} 是 ${base} 的多少倍？`,
      answer: [String(times)],
      explain: `${base * times} ÷ ${base} = ${times}`,
    };
  },

  word(rng, params = {}) {
    const variant = params.variant ?? 'buy';
    const name = pick(rng, NAMES);
    const place = pick(rng, PLACES);
    if (variant === 'share') {
      const people = randInt(rng, 2, 5);
      const each = randInt(rng, 2, 6);
      return {
        type: 'fill',
        input: 'number',
        stem: `${place}有 ${people} 个小朋友，每人分 ${each} 颗糖，一共需要多少颗糖？`,
        answer: [String(people * each)],
        explain: `每人 ${each} 颗，${people} 人就是 ${each} × ${people} = ${people * each}（颗）`,
      };
    }
    if (variant === 'metro') {
      const up = randInt(rng, 12, 48);
      const down = randInt(rng, 5, up - 1);
      return {
        type: 'fill',
        input: 'number',
        stem: `地铁进站时车上有 ${up} 人，到站后下去 ${down} 人，车上还有多少人？`,
        answer: [String(up - down)],
        explain: `${up} - ${down} = ${up - down}（人）`,
      };
    }
    if (variant === 'dimsum') {
      const kinds = randInt(rng, 2, 4);
      const each = randInt(rng, 6, 12);
      return {
        type: 'fill',
        input: 'number',
        stem: `${name}在${place}喝早茶，点了 ${kinds} 笼点心，每笼 ${each} 元，一共多少元？`,
        answer: [String(kinds * each)],
        explain: `${kinds} × ${each} = ${kinds * each}（元）`,
      };
    }
    const price = randInt(rng, 2, 9);
    const count = randInt(rng, 2, 9);
    return {
      type: 'fill',
      input: 'number',
      stem: `${name}在${place}的文具店买了 ${count} 支铅笔，每支 ${price} 元，一共要付多少元？`,
      answer: [String(price * count)],
      explain: `${count} × ${price} = ${price * count}（元）`,
    };
  },
};

/**
 * 展开一条模板为若干道固定题目
 * @param {object} template { id, unit, skill, gen, count, params, difficulty }
 * @param {object} meta { id, subject, grade, term }
 */
export function expandTemplate(template, meta) {
  const generate = GENERATORS[template.gen];
  if (!generate) return [];
  const count = Math.max(1, Number(template.count) || 1);
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const seed = hashString(`${meta.id}:${template.id}:${i}`);
    const rng = mulberry32(seed);
    const built = generate(rng, template.params || {});
    out.push({
      id: `${meta.id}-${template.id}-${i + 1}`,
      unit: template.unit,
      skill: template.skill || built.skill || '计算',
      type: built.type,
      stem: fillTokens(built.stem, rng),
      input: built.input,
      options: built.options,
      answer: built.answer,
      explain: fillTokens(built.explain || '', rng),
      difficulty: template.difficulty ?? 2,
      tags: template.tags || [],
      generated: true,
    });
  }
  return out;
}

export function expandBank(bank) {
  const meta = { id: bank.id, subject: bank.subject, grade: bank.grade, term: bank.term };
  const generated = (bank.templates || []).flatMap((template) => expandTemplate(template, meta));
  return generated;
}
