/* A slowly changing, ordered ink field for the first alternate photography page. */
(() => {
  "use strict";

  const bayer = [
    0, 48, 12, 60, 3, 51, 15, 63,
    32, 16, 44, 28, 35, 19, 47, 31,
    8, 56, 4, 52, 11, 59, 7, 55,
    40, 24, 36, 20, 43, 27, 39, 23,
    2, 50, 14, 62, 1, 49, 13, 61,
    34, 18, 46, 30, 33, 17, 45, 29,
    10, 58, 6, 54, 9, 57, 5, 53,
    42, 26, 38, 22, 41, 25, 37, 21,
  ];
  const smooth = (low, high, value) => {
    const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
  };
  const hash = (column, row) => {
    let value = Math.imul(column + 1, 374761393) ^ Math.imul(row + 1, 668265263);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
  };

  window.createPhotographyContourField = (canvas) => {
    const context = canvas.getContext("2d", { alpha: true });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const isDetail = canvas.classList.contains("halftone-field--detail");
    let width = 0;
    let height = 0;
    let scale = 1;
    let compact = false;
    let cells = [];
    let frame = 0;
    let lastPaint = 0;
    let lastTick = 0;
    let elapsed = 0;

    function draw(time) {
      if (!width || !height || !context) return;
      context.clearRect(0, 0, width, height);
      // Render small marks together by ink strength, rather than making a draw call per dot.
      const ink = Array.from({ length: 8 }, () => new Path2D());
      const motion = compact ? time * 0.65 : time;
      const phase = motion * 0.12;
      const leftX = -0.72 + Math.sin(phase * 0.67) * 0.18;
      const leftY = 0.08 + Math.cos(phase * 0.53) * 0.17;
      const rightX = 0.78 + Math.sin(phase * 0.49 + 1.4) * 0.24;
      const rightY = -0.24 + Math.sin(phase * 0.61 + 0.8) * 0.2;
      const radius = 0.61 + Math.sin(phase * 0.83 + 0.6) * 0.12;
      const sphereMix = 0.62 + 0.22 * Math.sin(phase * 0.76);
      const warpPixels = Math.min(width, height) * (compact ? 0.027 : 0.04);

      for (const cell of cells) {
        const { u, v, x, y, threshold, random, motif } = cell;
        const waveX = Math.sin(v * 6.2 + phase * 0.73) * 0.11
          + Math.sin(u * 3.1 - v * 2.6 - phase * 0.51) * 0.075;
        const waveY = Math.sin(u * 4.3 + v * 2.4 + phase * 0.6) * 0.08;
        const fieldX = u + waveX;
        const fieldY = v + waveY;
        const leftDistance = Math.hypot((fieldX - leftX) * 0.83, (fieldY - leftY) * 1.12);
        const rightDistance = Math.hypot((fieldX - rightX) * 0.92, (fieldY - rightY) * 1.07);

        // Two soft spherical fields exchange ink with slanted, rippling contour bands.
        const leftEnvelope = 1 - smooth(radius * 0.55, radius * 1.72, leftDistance);
        const rightEnvelope = 1 - smooth(radius * 0.45, radius * 1.53, rightDistance);
        const leftBands = 0.48 + 0.36 * Math.cos(leftDistance * 16 - phase * 1.15
          + Math.sin(fieldY * 4 + phase) * 0.75);
        const rightBands = 0.55 + 0.35 * Math.cos(rightDistance * 14 + phase * 0.9);
        const slope = fieldX * 1.15 + fieldY * 0.72;
        const wave = 0.5 + 0.5 * Math.sin(slope * 8.2 - phase * 0.83
          + Math.sin(fieldY * 4.1 + phase * 0.63) * 1.4);
        const waveEnvelope = (1 - smooth(0.75, 1.48, Math.abs(fieldY + 0.12)))
          * (0.48 + 0.32 * Math.sin(fieldX * 2.4 + phase * 0.44));
        const spheres = Math.max(leftEnvelope * leftBands, rightEnvelope * rightBands);
        let density = spheres * sphereMix + wave * waveEnvelope * (1.03 - sphereMix);

        // Broad blank areas drift between the forms; the center and reading areas stay quiet.
        const opening = smooth(-0.32, 0.5,
          Math.sin(fieldX * 2.05 - fieldY * 2.1 + phase * 0.41));
        density *= 0.34 + opening * 0.77;
        const center = 1 - smooth(0.08, 0.45, Math.hypot(u, v));
        density *= 1 - center * 0.6;
        const readingEdge = smooth(0.68, 0.96, x / width)
          * (1 - smooth(0.25, 0.61, y / height));
        const captionEdge = (1 - smooth(0.22, 0.48, x / width))
          * smooth(0.73, 0.97, y / height);
        density *= 1 - Math.max(readingEdge, captionEdge) * 0.82;
        if (isDetail) density *= 0.67;

        // Slightly irregular thresholds scatter the outer edges while retaining a fine grid.
        const flicker = 0.018 * Math.sin(motion * 0.46 + u * 7.3 + v * 5.7);
        const strength = smooth(-0.055, 0.09, density + flicker - threshold);
        if (strength <= 0.02) continue;
        const level = Math.min(7, Math.floor(strength * 7.99));
        const path = ink[level];
        const curve = (leftEnvelope + rightEnvelope) * 0.42 + 0.3;
        const centerX = x + Math.sin(v * 6.6 + u * 1.6 + phase * 0.82) * warpPixels * curve;
        const centerY = y + Math.sin(u * 4.1 - v * 2.2 - phase * 0.65) * warpPixels * curve * 0.68;
        const size = compact ? 0.95 : 0.85 + density * 0.36;
        const pixel = size * 0.57;
        const half = size / 2;
        if (motif > 0.73 && density > 0.16) {
          // Tiny five-pixel x/plus marks, with no larger particle sprites.
          const reach = size * 0.83;
          path.rect(centerX - pixel / 2, centerY - pixel / 2, pixel, pixel);
          if (random > 0.46) {
            path.rect(centerX - reach - pixel / 2, centerY - reach - pixel / 2, pixel, pixel);
            path.rect(centerX + reach - pixel / 2, centerY + reach - pixel / 2, pixel, pixel);
            path.rect(centerX - reach - pixel / 2, centerY + reach - pixel / 2, pixel, pixel);
            path.rect(centerX + reach - pixel / 2, centerY - reach - pixel / 2, pixel, pixel);
          } else {
            path.rect(centerX - reach - pixel / 2, centerY - pixel / 2, pixel, pixel);
            path.rect(centerX + reach - pixel / 2, centerY - pixel / 2, pixel, pixel);
            path.rect(centerX - pixel / 2, centerY - reach - pixel / 2, pixel, pixel);
            path.rect(centerX - pixel / 2, centerY + reach - pixel / 2, pixel, pixel);
          }
        } else {
          path.rect(centerX - half, centerY - half, size, size);
        }
      }
      context.fillStyle = "#585d5a";
      for (let level = 0; level < ink.length; level += 1) {
        context.globalAlpha = (compact ? 0.8 : 1) * (0.045 + level * 0.052);
        context.fill(ink[level]);
      }
      context.globalAlpha = 1;
    }

    function resize() {
      if (!context || canvas.closest("[hidden]")) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      compact = window.innerWidth <= 700;
      scale = Math.min(width, height);
      const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1), 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      cells = [];
      const spacing = Math.max(compact ? 5.5 : 4.2, Math.sqrt(width * height / 68000));
      const columns = Math.ceil(width / spacing) + 12;
      const rows = Math.ceil(height / spacing) + 12;
      for (let row = -6; row < rows - 6; row += 1) {
        for (let column = -6; column < columns - 6; column += 1) {
          const x = (column + 0.5) * spacing;
          const y = (row + 0.5) * spacing;
          const random = hash(column, row);
          cells.push({
            x, y, u: (x - width * 0.5) / scale, v: (y - height * 0.5) / scale,
            random,
            threshold: ((bayer[((row & 7) * 8) + (column & 7)] + 0.5) / 64) * 0.83 + random * 0.17,
            motif: hash(column + 137, row + 91),
          });
        }
      }
      draw(reduceMotion.matches ? 0 : elapsed);
    }

    function tick(timestamp) {
      frame = 0;
      if (document.hidden || reduceMotion.matches || canvas.closest("[hidden]")) return;
      if (lastTick) elapsed += Math.min(timestamp - lastTick, 100) / 1000;
      lastTick = timestamp;
      if (timestamp - lastPaint >= (compact ? 180 : 85)) {
        draw(elapsed);
        lastPaint = timestamp;
      }
      frame = requestAnimationFrame(tick);
    }

    function start() {
      if (!context || document.hidden || canvas.closest("[hidden]")) return;
      resize();
      if (!reduceMotion.matches && !frame) frame = requestAnimationFrame(tick);
    }

    function stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastTick = 0;
      lastPaint = 0;
    }

    return { resize, start, stop };
  };
})();
