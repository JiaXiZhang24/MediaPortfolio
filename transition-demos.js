(() => {
  "use strict";

  const preview = document.querySelector("#preview");
  const currentScene = document.querySelector("#currentScene");
  const incomingScene = document.querySelector("#incomingScene");
  const pixelCanvas = document.querySelector("#pixelOverlay");
  const pixelContext = pixelCanvas.getContext("2d");
  const orbitOverlay = document.querySelector("#orbitOverlay");
  const lineOverlay = document.querySelector("#lineOverlay");
  const lineFill = lineOverlay.querySelector("span");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const labels = { dither: "DITHER DISSOLVE", orbit: "ORBIT REVEAL", line: "INK LINE" };
  const pageOrder = ["photography", "videography", "graphic"];
  let mode = "dither";
  let currentPage = "photography";
  let busy = false;

  const nav = (active) => `<div class="mock-nav"><span>Home</span><div class="mock-nav__right"><span class="${active === "photography" ? "mock-nav__active" : ""}">Photography</span><span class="${active === "videography" ? "mock-nav__active" : ""}">Videography</span><span class="${active === "graphic" ? "mock-nav__active" : ""}">Graphic Design</span><span class="mock-nav__muted">About</span></div></div>`;
  const index = (titles, active) => `<div class="mock-index"><small>INDEX / SELECTED WORK</small>${titles.map((title, position) => `<span class="${position === active ? "active" : ""}">${String(position + 1).padStart(2, "0")} ${title}</span>`).join("")}</div>`;

  function sceneMarkup(page) {
    if (page === "photography") {
      return `<div class="mock-photography">${nav(page)}<div class="mock-body"><div class="axis"></div><div class="axis axis--vertical"></div><div class="ring ring--one"></div><div class="ring ring--two"></div><div class="ring ring--three"></div><img class="moon-photo" src="assets/photography/projects/botanic-gardens/cover.jpg" alt="" /><img class="small-photo small-photo--one" src="assets/photography/projects/war-2026/cover.jpg" alt="" /><img class="small-photo small-photo--two" src="assets/photography/projects/dreamcore-georgia/cover.jpg" alt="" /><img class="small-photo small-photo--three" src="assets/photography/projects/luna-luna/cover.jpg" alt="" /><img class="small-photo small-photo--four" src="assets/photography/projects/kidcore-belfast/cover.jpg" alt="" /><div class="mock-caption"><small>04 / PHOTOGRAPHY SERIES</small><strong>Botanic Gardens</strong></div>${index(["War, 2026", "Dreamcore", "Analog", "Botanic Gardens", "Australia", "Kidcore", "No. 190", "Luna Luna"], 3)}</div></div>`;
    }
    if (page === "videography") {
      return `<div class="mock-videography">${nav(page)}<div class="mock-body"><div class="video-haze"></div><div class="video-orbit"></div><img class="video-card video-card--one" src="assets/videography/roaming/cover.jpg" alt="" /><img class="video-card video-card--two" src="assets/videography/surveillance/poster.jpg" alt="" /><img class="video-card video-card--three" src="assets/videography/bad-film/cover.jpg" alt="" /><div class="mock-video-text"><small>FICTIONAL SHORT FILM / 01:07</small><strong>Surveillance</strong></div>${index(["Surveillance", "Bad Film", "White Christmas", "Roaming", "Kinoeyes", "Loading", "Escape"], 0)}</div></div>`;
    }
    return `<div class="mock-graphic">${nav(page)}<div class="mock-body"><img class="fragment fragment--a" src="assets/graphic-design/fragment-top-left.png" alt="" /><img class="fragment fragment--b" src="assets/graphic-design/fragment-top-right.png" alt="" /><img class="fragment fragment--c" src="assets/graphic-design/fragment-bottom-left.png" alt="" /><img class="fragment fragment--d" src="assets/graphic-design/fragment-bottom-right.png" alt="" /><div class="mock-book"><img src="assets/zine/cover.jpg" alt="" /></div><div class="mock-graphic-text"><small>ZINE / 2020</small><strong>5 Eras of Pablo Picasso</strong></div></div></div>`;
  }

  const delay = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  function readyImages(scene) {
    return Promise.all(Array.from(scene.querySelectorAll("img"), (image) => {
      if (image.complete && image.naturalWidth) return image.decode?.().catch(() => {}) || Promise.resolve();
      return new Promise((resolve) => {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", resolve, { once: true });
      });
    }));
  }

  function setCurrent(page) {
    currentPage = page;
    currentScene.innerHTML = sceneMarkup(page);
    document.querySelectorAll("[data-page]").forEach((button) => button.classList.toggle("is-active", button.dataset.page === page));
  }

  function resetOverlays() {
    preview.classList.remove("is-working");
    incomingScene.className = "scene scene--incoming";
    incomingScene.innerHTML = "";
    orbitOverlay.classList.remove("is-active");
    orbitOverlay.style.visibility = "hidden";
    pixelCanvas.style.visibility = "hidden";
    pixelContext.clearRect(0, 0, pixelCanvas.width, pixelCanvas.height);
    lineOverlay.style.visibility = "hidden";
    lineFill.style.transition = "none";
    lineFill.style.width = "0";
  }

  function drawDither(coverage) {
    const width = pixelCanvas.width;
    const height = pixelCanvas.height;
    const cell = 9;
    const bayer = [
      [0, 48, 12, 60, 3, 51, 15, 63], [32, 16, 44, 28, 35, 19, 47, 31],
      [8, 56, 4, 52, 11, 59, 7, 55], [40, 24, 36, 20, 43, 27, 39, 23],
      [2, 50, 14, 62, 1, 49, 13, 61], [34, 18, 46, 30, 33, 17, 45, 29],
      [10, 58, 6, 54, 9, 57, 5, 53], [42, 26, 38, 22, 41, 25, 37, 21],
    ];
    pixelContext.clearRect(0, 0, width, height);
    for (let y = 0, row = 0; y < height; y += cell, row += 1) {
      for (let x = 0, column = 0; x < width; x += cell, column += 1) {
        const edgeBias = (x / width - .5) * .12;
        if ((bayer[row & 7][column & 7] + .5) / 64 > coverage + edgeBias) continue;
        pixelContext.fillStyle = "#f7f6f2";
        pixelContext.fillRect(x, y, cell + .4, cell + .4);
        const mark = (column * 13 + row * 7) % 11;
        if (mark > 3) continue;
        pixelContext.fillStyle = mark === 0 ? "#777772" : "#aaa9a2";
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        pixelContext.fillRect(cx - .7, cy - .7, 1.4, 1.4);
        if (mark === 0) {
          pixelContext.fillRect(cx - 2.6, cy - .5, 5.2, 1);
          pixelContext.fillRect(cx - .5, cy - 2.6, 1, 5.2);
        }
      }
    }
  }

  function animateCoverage(from, to, duration) {
    return new Promise((resolve) => {
      const start = performance.now();
      function step(now) {
        const fraction = Math.min(1, (now - start) / duration);
        const eased = fraction * fraction * (3 - 2 * fraction);
        drawDither(from + (to - from) * eased);
        if (fraction < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  async function ditherTransition(ready) {
    pixelCanvas.width = Math.ceil(preview.clientWidth);
    pixelCanvas.height = Math.ceil(preview.clientHeight);
    pixelCanvas.style.visibility = "visible";
    await animateCoverage(0, 1, 530);
    await ready;
    setCurrent(incomingScene.dataset.page);
    await animateCoverage(1, 0, 640);
  }

  async function orbitTransition(ready) {
    orbitOverlay.style.visibility = "visible";
    orbitOverlay.classList.add("is-active");
    await ready;
    incomingScene.classList.add("is-orbiting");
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    incomingScene.classList.add("is-revealed");
    await delay(1000);
    setCurrent(incomingScene.dataset.page);
  }

  async function lineTransition(ready) {
    lineOverlay.style.visibility = "visible";
    await new Promise((resolve) => requestAnimationFrame(resolve));
    lineFill.style.transition = "width 450ms cubic-bezier(.1,.7,.2,1)";
    lineFill.style.width = "72%";
    await ready;
    lineFill.style.transition = "width 240ms ease-out";
    lineFill.style.width = "100%";
    await delay(270);
    incomingScene.classList.add("is-fading");
    await delay(500);
    setCurrent(incomingScene.dataset.page);
  }

  async function transitionTo(page, force = false) {
    if (busy || (page === currentPage && !force)) return;
    busy = true;
    preview.classList.add("is-working");
    incomingScene.dataset.page = page;
    incomingScene.innerHTML = sceneMarkup(page);
    const ready = Promise.all([readyImages(incomingScene), delay(650)]);
    try {
      if (reducedMotion.matches) {
        await ready;
        setCurrent(page);
      } else if (mode === "dither") await ditherTransition(ready);
      else if (mode === "orbit") await orbitTransition(ready);
      else await lineTransition(ready);
    } finally {
      resetOverlays();
      busy = false;
    }
  }

  document.querySelectorAll("[data-mode]").forEach((button) => button.addEventListener("click", () => {
    mode = button.dataset.mode;
    document.querySelector("#modeLabel").textContent = labels[mode];
    document.querySelectorAll("[data-mode]").forEach((option) => {
      const selected = option === button;
      option.classList.toggle("is-selected", selected);
      option.setAttribute("aria-pressed", String(selected));
    });
  }));
  document.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", () => transitionTo(button.dataset.page)));
  document.querySelector("#replay").addEventListener("click", () => transitionTo(currentPage, true));

  setCurrent(pageOrder[0]);
})();
