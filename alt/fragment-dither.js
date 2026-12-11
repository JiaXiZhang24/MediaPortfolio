/* Ordered greyscale dither for the decorative puzzle pieces; the book stays in colour. */
(() => {
  "use strict";
  const bayer = [
    0, 48, 12, 60, 3, 51, 15, 63, 32, 16, 44, 28, 35, 19, 47, 31,
    8, 56, 4, 52, 11, 59, 7, 55, 40, 24, 36, 20, 43, 27, 39, 23,
    2, 50, 14, 62, 1, 49, 13, 61, 34, 18, 46, 30, 33, 17, 45, 29,
    10, 58, 6, 54, 9, 57, 5, 53, 42, 26, 38, 22, 41, 25, 37, 21,
  ];
  const originals = new Map();
  const rendered = new Map();

  function loadOriginal(src) {
    if (!originals.has(src)) {
      originals.set(src, new Promise((resolve, reject) => {
        const original = new Image();
        original.onload = () => resolve(original);
        original.onerror = reject;
        original.src = src;
      }));
    }
    return originals.get(src);
  }

  function renderDither(original, cell) {
    const surface = document.createElement("canvas");
    surface.width = original.naturalWidth;
    surface.height = original.naturalHeight;
    const context = surface.getContext("2d", {willReadFrequently: true});
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(original, 0, 0);
    const image = context.getImageData(0, 0, surface.width, surface.height);
    const {data, width, height} = image;
    for (let y = 0; y < height; y += cell) {
      for (let x = 0; x < width; x += cell) {
        const right = Math.min(width, x + cell), bottom = Math.min(height, y + cell);
        let tone = 0, weight = 0;
        for (let py = y; py < bottom; py += 1) {
          for (let px = x; px < right; px += 1) {
            const offset = (py * width + px) * 4;
            const alpha = data[offset + 3] / 255;
            tone += (data[offset] * 0.2126 + data[offset + 1] * 0.7152 + data[offset + 2] * 0.0722) * alpha;
            weight += alpha;
          }
        }
        if (!weight) continue;
        const luminance = tone / (255 * weight);
        const density = Math.min(0.94, 0.035 + Math.pow(1 - luminance, 0.78) * 1.03);
        const threshold = (bayer[(((y / cell) & 7) * 8) + ((x / cell) & 7)] + 0.5) / 64;
        const ink = density > threshold;
        for (let py = y; py < bottom; py += 1) {
          for (let px = x; px < right; px += 1) {
            const offset = (py * width + px) * 4;
            data[offset] = ink ? 79 : 253;
            data[offset + 1] = ink ? 86 : 253;
            data[offset + 2] = ink ? 84 : 252;
            // Retain the original per-pixel alpha so the puzzle outline stays exact.
          }
        }
      }
    }
    context.putImageData(image, 0, 0);
    return surface.toDataURL("image/png");
  }

  async function prepare(image) {
    const source = image.getAttribute("src");
    try {
      const original = await loadOriginal(source);
      const displayWidth = parseFloat(getComputedStyle(image).width) || original.naturalWidth;
      // Approximately one CSS pixel per ink square at the current piece size.
      const cell = Math.max(1, Math.round(original.naturalWidth / displayWidth));
      const key = `${source}:${cell}`;
      if (!rendered.has(key)) rendered.set(key, renderDither(original, cell));
      image.src = rendered.get(key);
      await image.decode();
      image.dataset.ditherReady = "true";
    } catch {
      image.src = source;
      image.dataset.ditherReady = "fallback";
    }
  }

  // Render once per source/size; the existing motion moves the images without redithering frames.
  Promise.allSettled(Array.from(document.querySelectorAll(".fragment"), prepare))
    .then(() => document.documentElement.classList.remove("fragment-dither-pending"));
})();
