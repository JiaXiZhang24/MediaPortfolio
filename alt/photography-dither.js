/* Drifting dust clusters and fine contour lines for the Alt 1 photography atlas. */
(() => {
  "use strict";

  const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  const smooth = (low, high, value) => {
    const t = clamp((value - low) / (high - low));
    return t * t * (3 - 2 * t);
  };
  const hash = (column, row) => {
    let value = Math.imul(column + 1, 374761393) ^ Math.imul(row + 1, 668265263);
    value = Math.imul(value ^ (value >>> 13), 1274126177);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
  };
  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  }
  window.createPhotographyContourField = (canvas) => {
    const context = canvas.getContext("2d", {alpha: true});
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const isDetail = canvas.classList.contains("halftone-field--detail");
    let width = 0, height = 0, scale = 1, compact = false;
    let particles = [];
    const clusters = [
      {x: 0.13, y: 0.24, rx: 0.13, ry: 0.19, phase: 0.4},
      {x: 0.75, y: 0.66, rx: 0.15, ry: 0.15, phase: 2.1},
      {x: 0.32, y: 0.86, rx: 0.19, ry: 0.11, phase: 4.3},
      {x: 0.92, y: 0.19, rx: 0.11, ry: 0.21, phase: 5.6},
    ];
    let frame = 0, lastPaint = 0, lastTick = 0, elapsed = 0;

    function paperMask(x, y) {
      const nx = x / width, ny = y / height;
      const index = smooth(0.70, 0.88, nx) * (1 - smooth(0.31, 0.60, ny));
      const caption = (1 - smooth(0.22, 0.44, nx)) * smooth(0.69, 0.91, ny);
      const hint = smooth(0.57, 0.83, nx) * smooth(0.86, 0.98, ny);
      const center = 1 - smooth(0.08, 0.38,
        Math.hypot((x - width * 0.5) / scale, (y - height * 0.5) / scale));
      return (1 - Math.max(index, caption, hint) * 0.96) * (1 - center * 0.42)
        * (isDetail ? 0.57 : 1) * (compact ? 0.78 : 1);
    }

    function seedParticles() {
      const count = Math.min(compact ? 650 : 2600,
        Math.round(width * height / (compact ? 720 : 470)));
      particles = Array.from({length: count}, (_, index) => {
        const random = (channel) => hash(index + 31, channel + 79);
        const angle = random(0) * Math.PI * 2;
        const radius = Math.sqrt(-2 * Math.log(Math.max(0.001, random(1))));
        const near = random(2) > 0.58;
        return {
          cluster: random(3) < 0.76 ? index % clusters.length : -1,
          x: random(4), y: random(5),
          offsetX: Math.cos(angle) * radius,
          offsetY: Math.sin(angle) * radius,
          phase: random(6) * Math.PI * 2,
          speed: (near ? 1.8 : 0.6) * (0.6 + random(7)),
          size: near ? 0.75 + random(8) * 0.65 : 0.45 + random(8) * 0.4,
          alpha: near ? 0.22 + random(9) * 0.23 : 0.12 + random(9) * 0.15,
        };
      });
    }

    function drawParticles(time) {
      const motion = compact ? 0.6 : 1;
      const phase = time * motion;
      // Only individual square grains are painted: density never becomes a grey wash.
      const movingClusters = clusters.map((cluster) => ({
        x: width * (cluster.x + 0.055 * Math.sin(phase * 0.065 + cluster.phase)),
        y: height * (cluster.y + 0.055 * Math.cos(phase * 0.052 + cluster.phase)),
        rx: width * cluster.rx * (1 + 0.25 * Math.sin(phase * 0.11 + cluster.phase)),
        ry: height * cluster.ry * (1 + 0.23 * Math.cos(phase * 0.09 + cluster.phase)),
      }));
      const wrap = (value, length) => ((value % length) + length) % length;
      context.save();
      context.fillStyle = "#687076";
      for (const particle of particles) {
        const cluster = movingClusters[particle.cluster];
        const drift = phase * particle.speed;
        const flowX = 14 * Math.sin(phase * 0.18 + particle.phase)
          + 9 * Math.sin(phase * 0.08 + particle.y * 8);
        const flowY = 13 * Math.cos(phase * 0.15 + particle.phase)
          + 8 * Math.sin(phase * 0.1 + particle.x * 7);
        const rawX = (cluster ? cluster.x + particle.offsetX * cluster.rx : particle.x * width)
          + drift * 0.65 + flowX;
        const rawY = (cluster ? cluster.y + particle.offsetY * cluster.ry : particle.y * height)
          - drift * 0.3 + flowY;
        const x = wrap(rawX + 24, width + 48) - 24;
        const y = wrap(rawY + 24, height + 48) - 24;
        const edgeFade = smooth(0, 24, Math.min(x, y, width - x, height - y));
        const density = noise(x / scale * 4.2 + phase * 0.035 + 13,
          y / scale * 4.2 - phase * 0.028 + 9);
        const gather = 0.12 + 0.88 * smooth(0.25, 0.68, density);
        const shimmer = 0.72 + 0.28 * Math.sin(phase * 0.43 + particle.phase);
        context.globalAlpha = particle.alpha * gather * shimmer * edgeFade * paperMask(x, y);
        context.fillRect(x, y, particle.size, particle.size);
      }
      context.restore();
    }

    function drawContours(phase) {
      context.save();
      context.strokeStyle = "rgba(91, 107, 113, 0.10)";
      context.lineWidth = compact ? 0.5 : 0.62;
      for (let band = 0; band < (compact ? 7 : 11); band += 1) {
        context.beginPath();
        for (let step = 0; step <= 120; step += 1) {
          const t = step / 120;
          const y = height * (-0.2 + t * 1.46);
          const bend = Math.exp(-((t - 0.57) ** 2) * 13);
          const curl = Math.exp(-((t - 0.78) ** 2) * 65);
          const x = width * (-0.34 + band * (compact ? 0.078 : 0.058)
            + 0.13 * Math.sin(t * 6.1 + phase * 0.24)
            + bend * 0.25 * Math.sin(t * 8.3 - band * 0.07)
            - curl * 0.15 * Math.cos(t * 18 + band * 0.14));
          if (step === 0) context.moveTo(x, y); else context.lineTo(x, y);
        }
        context.stroke();
      }
      context.restore();
    }

    function draw(time) {
      if (!width || !height || !context) return;
      context.clearRect(0, 0, width, height);
      // Dust drifts in two depth layers; the original contour lines stay independent.
      const motion = compact ? 0.55 : 1;
      drawParticles(time);
      drawContours(time * 0.72 * motion);
    }

    function resize() {
      if (!context || canvas.closest("[hidden]")) return;
      width = canvas.clientWidth; height = canvas.clientHeight;
      if (!width || !height) return;
      compact = window.innerWidth <= 700;
      scale = Math.min(width, height);
      const ratio = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      seedParticles();
      draw(reduceMotion.matches ? 0 : elapsed);
    }

    function tick(timestamp) {
      frame = 0;
      if (document.hidden || reduceMotion.matches || canvas.closest("[hidden]")) return;
      if (document.documentElement.classList.contains("page-transition-running")) {
        lastTick=0;frame=requestAnimationFrame(tick);return;
      }
      if (lastTick) elapsed += Math.min(timestamp - lastTick, 100) / 1000;
      lastTick = timestamp;
      if (timestamp - lastPaint >= (compact ? 80 : 32)) {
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
    return {resize, start, stop};
  };
})();
