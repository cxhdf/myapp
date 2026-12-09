/** 图表几何计算（纯函数，便于单测）：折线、柱状、环形 */

export function linePoints(series, { width = 320, height = 132, padX = 10, padY = 16 } = {}) {
  const count = series.length;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const points = series.map((item, index) => ({
    ...item,
    x: count > 1 ? padX + (index / (count - 1)) * innerW : width / 2,
    y: padY + (1 - Math.max(0, Math.min(1, item.rate ?? 0))) * innerH,
  }));
  const valid = points.filter((point) => point.rate !== null && point.rate !== undefined && (point.total ?? 1) > 0);
  const path = valid.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
  return { points, path, width, height, padX, padY, empty: valid.length === 0 };
}

export function areaPath(points, { height, padY = 16 } = {}) {
  if (points.length < 2) return '';
  const first = points[0];
  const last = points[points.length - 1];
  const bottom = height - padY;
  return `${points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ')}
    L${last.x.toFixed(1)} ${bottom} L${first.x.toFixed(1)} ${bottom} Z`.replace(/\s+/g, ' ');
}

export function barRects(values, { width = 320, height = 120, padX = 8, padY = 12, gap = 3 } = {}) {
  const count = values.length || 1;
  const innerW = width - padX * 2;
  const barW = Math.max(2, innerW / count - gap);
  const max = Math.max(1, ...values.map((item) => item.value || 0));
  return values.map((item, index) => {
    const h = ((item.value || 0) / max) * (height - padY * 2);
    return {
      ...item,
      x: padX + index * (innerW / count) + gap / 2,
      y: height - padY - h,
      w: barW,
      h: Math.max(item.value ? 2 : 0, h),
    };
  });
}

export function donutDash(percent, radius, circumference = 2 * Math.PI * radius) {
  const clamped = Math.max(0, Math.min(1, percent));
  return { dash: circumference * clamped, gap: circumference * (1 - clamped), circumference };
}

export function clampPercent(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}
