/**
 * 校验线上部署：入口、关键资源、预缓存清单、以及指定内容是否已生效。
 * 用法：node tools/verify-deploy.mjs https://cxhdf.github.io/myapp/
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const base = (process.argv[2] || 'https://cxhdf.github.io/myapp/').replace(/\/?$/, '/');

const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const precache = JSON.parse(sw.match(/const PRECACHE = (\[[\s\S]*?\]);/)[1]);

let bad = 0;

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
  return { status: res.status, text: await res.text() };
}

for (const item of precache) {
  const url = base + item.replace(/^\.\//, '');
  let ok = false;
  for (let attempt = 0; attempt < 3 && !ok; attempt += 1) {
    try {
      const res = await get(url);
      ok = res.status === 200 && res.text.length > 0;
      if (!ok) console.log(`✗ ${res.status} ${item}`);
    } catch (err) {
      if (attempt === 2) console.log(`✗ ${item} (${err.message})`);
    }
  }
  if (!ok) bad += 1;
}

const views = await get(`${base}app/styles/views.css`);
const stats = await get(`${base}app/views/stats.js`);
const parts = await get(`${base}app/views/parts.js`);
const version = await get(`${base}app/version.js`);
const subjectView = await get(`${base}app/views/subject.js`);
const examCore = await get(`${base}app/core/exam.js`);
const checks = [
  ['册次标签换行', views.text.includes('flex-wrap: wrap')],
  ['答题页顶部对齐', views.text.includes('justify-content: flex-start')],
  ['统计空状态图标', stats.text.includes("'clock'")],
  ['导航 # 兼容修复', parts.text.includes("startsWith('#')")],
  ['版本文件已部署', /APP_VERSION/.test(version.text)],
  ['期末考试入口', subjectView.text.includes('期末考试')],
  ['考试核心规则', examCore.text.includes('EXAM_PASS_RATE') && examCore.text.includes('0.9')],
];

for (const [name, pass] of checks) {
  console.log(`${pass ? '✓' : '✗'} ${name}`);
  if (!pass) bad += 1;
}

console.log(`\n共校验 ${precache.length} 个资源，问题 ${bad} 个`);
process.exit(bad ? 1 : 0);
