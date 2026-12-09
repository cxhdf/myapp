import test from 'node:test';
import assert from 'node:assert/strict';

import { linePoints, areaPath, barRects, donutDash, clampPercent } from '../app/core/chart.js';

test('折线点落在画布内', () => {
  const series = [
    { rate: 0, total: 5 }, { rate: 0.5, total: 4 }, { rate: 1, total: 6 },
  ];
  const { points } = linePoints(series, { width: 320, height: 140, padY: 16 });
  assert.equal(points.length, 3);
  assert.equal(points[0].x, 10);
  assert.equal(points[2].x, 310);
  assert.equal(points[0].y, 140 - 16);
  assert.equal(points[2].y, 16);
  for (const point of points) {
    assert.ok(point.y >= 0 && point.y <= 140);
  }
});

test('空数据折线为空', () => {
  const result = linePoints([{ rate: null, total: 0 }], { width: 200, height: 100 });
  assert.equal(result.empty, true);
  assert.equal(result.path, '');
});

test('单点折线不报错', () => {
  const result = linePoints([{ rate: 1, total: 3 }], { width: 200, height: 100 });
  assert.equal(result.points.length, 1);
  assert.equal(result.empty, false);
});

test('面积路径闭合', () => {
  const { points } = linePoints([{ rate: 0, total: 1 }, { rate: 1, total: 1 }], { width: 100, height: 100 });
  const path = areaPath(points, { height: 100, padY: 10 });
  assert.ok(path.startsWith('M'));
  assert.ok(path.endsWith('Z'));
});

test('柱状高度按最大值缩放', () => {
  const bars = barRects([{ value: 0 }, { value: 5 }, { value: 10 }], { width: 300, height: 100, padY: 10 });
  assert.equal(bars.length, 3);
  assert.equal(bars[0].h, 0);
  assert.ok(Math.abs(bars[2].h - 80) < 0.001);
  assert.ok(bars[1].h > 0 && bars[1].h < bars[2].h);
});

test('环形进度裁剪到 0~1', () => {
  const arc = donutDash(0.25, 40);
  assert.ok(Math.abs(arc.dash - Math.PI * 20) < 0.001);
  assert.ok(Math.abs(arc.dash + arc.gap - arc.circumference) < 0.001);
  assert.equal(donutDash(2, 10).dash, donutDash(1, 10).dash);
  assert.equal(clampPercent(-1), 0);
  assert.equal(clampPercent('x'), 0);
  assert.equal(clampPercent(0.4), 0.4);
});
