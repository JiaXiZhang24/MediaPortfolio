/* Visible fragment silhouettes for accurate, gradual collision response. */
(() => {
  "use strict";

  function hull(points) {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    if (sorted.length < 3) return sorted;
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const lower = [];
    for (const point of sorted) {
      while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), point) <= 0) lower.pop();
      lower.push(point);
    }
    const upper = [];
    for (let index = sorted.length - 1; index >= 0; index -= 1) {
      const point = sorted[index];
      while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), point) <= 0) upper.pop();
      upper.push(point);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
  }

  function overlap(first, second) {
    if (first.length < 3 || second.length < 3) return null;
    const center = (polygon) => polygon.reduce((sum, point) => ({x: sum.x + point.x, y: sum.y + point.y}), {x: 0, y: 0});
    const firstCenter = center(first), secondCenter = center(second);
    const directionX = secondCenter.x / second.length - firstCenter.x / first.length;
    const directionY = secondCenter.y / second.length - firstCenter.y / first.length;
    let leastDepth = Infinity, normalX = 0, normalY = 0;
    for (const polygon of [first, second]) {
      for (let index = 0; index < polygon.length; index += 1) {
        const start = polygon[index], end = polygon[(index + 1) % polygon.length];
        const edgeX = end.x - start.x, edgeY = end.y - start.y;
        const length = Math.hypot(edgeX, edgeY);
        if (length < 1e-8) continue;
        let axisX = -edgeY / length, axisY = edgeX / length;
        const a = first.map(point => point.x * axisX + point.y * axisY);
        const b = second.map(point => point.x * axisX + point.y * axisY);
        const depth = Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b));
        if (depth <= 0) return null;
        if (depth < leastDepth) {
          if (directionX * axisX + directionY * axisY < 0) { axisX *= -1; axisY *= -1; }
          leastDepth = depth;
          normalX = axisX;
          normalY = axisY;
        }
      }
    }
    return Number.isFinite(leastDepth) ? {depth: leastDepth, normalX, normalY} : null;
  }

  window.FragmentGeometry = {hull, overlap};
})();
