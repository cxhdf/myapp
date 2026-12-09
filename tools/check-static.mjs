/** 静态一致性检查：文件齐全 / 无外链 / SW 预缓存清单 / CSP。`--fix` 重写 sw.js 的 PRECACHE */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const TEXT_EXT = new Set(['.js', '.mjs', '.css', '.html', '.json', '.webmanifest', '.svg']);

export function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name.startsWith('.')) continue;
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

export function toUrl(file) {
  return './' + relative(ROOT, file).split(sep).join('/');
}

export function precacheList() {
  const files = walk(ROOT).filter((file) => {
    const rel = relative(ROOT, file).split(sep).join('/');
    if (rel.startsWith('tests/') || rel.startsWith('tools/')) return false;
    if (rel.endsWith('.md') || rel.endsWith('.py')) return false;
    if (rel === 'sw.js') return false;
    return TEXT_EXT.has(extname(file).toLowerCase()) || /\.(png|svg|ico|woff2)$/i.test(rel);
  });
  return files.map(toUrl).sort();
}

const CORE_FILES = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'app/main.js',
  'app/router.js',
  'app/store.js',
  'app/ui.js',
  'app/styles/tokens.css',
  'app/styles/base.css',
  'app/styles/views.css',
  'assets/icon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-180.png',
  'assets/icon-maskable-512.png',
];

function readText(file) {
  return readFileSync(file, 'utf8');
}

function checkHtml(errors, warnings) {
  const file = join(ROOT, 'index.html');
  const html = readText(file);
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  for (const ref of refs) {
    if (/^(https?:)?\/\//i.test(ref) || ref.startsWith('data:')) {
      errors.push(`index.html 引用了外部资源：${ref}`);
      continue;
    }
    const target = join(ROOT, ref.replace(/^\.\//, ''));
    try { statSync(target); } catch { errors.push(`index.html 引用不存在的文件：${ref}`); }
  }
  if (/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(html)) {
    errors.push('index.html 含内联脚本，CSP 会拦截');
  }
  if (!/Content-Security-Policy/i.test(html)) errors.push('index.html 缺少 CSP');
  if (/unsafe-eval/i.test(html)) errors.push('CSP 不允许出现 unsafe-eval');
  if (/(^|\s)on[a-z]+\s*=\s*"/i.test(html.replace(/<!--[\s\S]*?-->/g, ''))) {
    warnings.push('index.html 含内联事件属性');
  }
}

function checkSources(errors) {
  const files = walk(join(ROOT, 'app')).concat([join(ROOT, 'sw.js')]);
  for (const file of files) {
    if (!TEXT_EXT.has(extname(file).toLowerCase())) continue;
    const text = readText(file);
    const rel = relative(ROOT, file);
    text.split('\n').forEach((line, index) => {
      if (/^\s*(\*|\/\/|\/\*)/.test(line)) return;
      if (/https?:\/\//.test(line)) errors.push(`${rel}:${index + 1} 出现外部 URL`);
      if (/\beval\s*\(/.test(line)) errors.push(`${rel}:${index + 1} 使用了 eval`);
      if (/new\s+Function\s*\(/.test(line)) errors.push(`${rel}:${index + 1} 使用了 new Function`);
    });
  }
}

function checkManifest(errors) {
  let manifest;
  try {
    manifest = JSON.parse(readText(join(ROOT, 'manifest.webmanifest')));
  } catch (err) {
    errors.push(`manifest 解析失败：${err.message}`);
    return;
  }
  for (const field of ['name', 'short_name', 'start_url', 'display', 'icons', 'theme_color', 'background_color']) {
    if (!manifest[field]) errors.push(`manifest 缺少字段：${field}`);
  }
  if (manifest.display !== 'standalone') errors.push('manifest display 应为 standalone');
  if (!Array.isArray(manifest.icons) || manifest.icons.length < 2) errors.push('manifest 至少需要 2 个图标');
  for (const item of manifest.icons || []) {
    const target = join(ROOT, String(item.src).replace(/^\.\//, ''));
    try { statSync(target); } catch { errors.push(`manifest 图标不存在：${item.src}`); }
  }
}

function checkServiceWorker(errors) {
  const text = readText(join(ROOT, 'sw.js'));
  const match = text.match(/const PRECACHE = (\[[\s\S]*?\]);/);
  if (!match) {
    errors.push('sw.js 找不到 PRECACHE 数组');
    return { actual: [], expected: precacheList() };
  }
  let actual;
  try {
    actual = JSON.parse(match[1]);
  } catch (err) {
    errors.push(`sw.js PRECACHE 不是合法 JSON：${err.message}`);
    return { actual: [], expected: precacheList() };
  }
  const expected = precacheList();
  const missing = expected.filter((item) => !actual.includes(item));
  const extra = actual.filter((item) => !expected.includes(item));
  if (missing.length) errors.push(`sw 预缓存缺少 ${missing.length} 个文件，例如：${missing.slice(0, 5).join(', ')}`);
  if (extra.length) errors.push(`sw 预缓存有 ${extra.length} 个文件已不存在：${extra.slice(0, 5).join(', ')}`);
  for (const item of actual) {
    try { statSync(join(ROOT, item.replace(/^\.\//, ''))); } catch { errors.push(`sw 预缓存条目不存在：${item}`); }
  }
  return { actual, expected };
}

export function runStaticChecks({ fix = false } = {}) {
  const errors = [];
  const warnings = [];

  for (const rel of CORE_FILES) {
    try { statSync(join(ROOT, rel)); } catch { errors.push(`缺少核心文件：${rel}`); }
  }
  if (!errors.length || errors.every((e) => !e.startsWith('缺少核心文件'))) {
    checkManifest(errors);
    checkHtml(errors, warnings);
    checkSources(errors);
  }

  let sw = { actual: [], expected: precacheList() };
  try {
    sw = checkServiceWorker(errors);
  } catch (err) {
    errors.push(`sw.js 检查失败：${err.message}`);
  }

  if (fix) {
    const file = join(ROOT, 'sw.js');
    const text = readText(file);
    const list = JSON.stringify(sw.expected, null, 2)
      .split('\n')
      .map((line, i) => (i === 0 ? line : '  ' + line))
      .join('\n');
    const next = text.replace(/const PRECACHE = \[[\s\S]*?\];/, `const PRECACHE = ${list};`);
    if (next !== text) {
      writeFileSync(file, next, 'utf8');
      errors.length = 0;
      warnings.push(`已重写 PRECACHE，共 ${sw.expected.length} 个文件`);
      // 重写后错误已消除，重新跑一遍确认
      return runStaticChecks();
    }
  }

  return { errors, warnings, precache: sw.expected };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = runStaticChecks({ fix: process.argv.includes('--fix') });
  for (const warning of result.warnings) console.log(`提示：${warning}`);
  if (result.errors.length) {
    for (const error of result.errors) console.error(`错误：${error}`);
    console.error(`\n静态检查失败：${result.errors.length} 个问题`);
    process.exit(1);
  }
  console.log(`静态检查通过，预缓存 ${result.precache.length} 个文件`);
}
