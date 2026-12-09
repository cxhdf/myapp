import test from 'node:test';
import assert from 'node:assert/strict';

import { runStaticChecks, precacheList } from '../tools/check-static.mjs';

test('静态资源检查全部通过', () => {
  const { errors, warnings } = runStaticChecks();
  assert.deepEqual(errors, [], `静态检查未通过：\n${errors.join('\n')}\n提示：${warnings.join('；')}`);
});

test('Service Worker 预缓存覆盖全部应用文件', () => {
  const { errors, precache } = runStaticChecks();
  assert.ok(precache.length > 20, `预缓存文件太少：${precache.length}`);
  assert.ok(precache.every((item) => item.startsWith('./')));
  assert.ok(!precache.some((item) => item.includes('tests/') || item.includes('tools/')));
  assert.deepEqual(errors.filter((item) => item.includes('预缓存')), []);
});

test('预缓存清单里包含首页与入口脚本', () => {
  const list = precacheList();
  assert.ok(list.includes('./index.html'));
  assert.ok(list.includes('./app/main.js'));
  assert.ok(list.includes('./manifest.webmanifest'));
  assert.ok(list.some((item) => item.endsWith('tokens.css')));
});
