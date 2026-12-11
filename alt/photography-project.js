(() => {
  "use strict";

  window.createPhotographyExhibition = ({ getProject, revealProject, revealAtlas, reduceMotion }) => {
    const home = new URL('alt/alt-home.html', document.baseURI);
    let cameFromHome = new URLSearchParams(location.search).get('from') === 'home';
    try {
      const referrer = new URL(document.referrer);
      cameFromHome ||= referrer.origin === home.origin && referrer.pathname === home.pathname;
    } catch (_) { /* Direct visits have no referrer. */ }
    cameFromHome = window.top === window && cameFromHome;
    if (cameFromHome) {
      const sections = {'alt-home.html':'home','alt-photography.html':'photography',
        'alt-videography.html':'videography','alt-graphic-design.html':'graphic-design'};
      document.querySelectorAll('.primary-nav a').forEach(link => {
        const section = sections[new URL(link.href).pathname.split('/').pop()];
        if (section) { const target = new URL(home); target.hash = section; link.href = target.href; }
      });
    }
    const view = document.querySelector("#projectView");
    const backdrop = document.querySelector("#projectBackdrop");
    const siteHeader = document.querySelector(".site-header");
    const updateHeaderHeight = () => {
      const header = siteHeader.getBoundingClientRect();
      const nav = siteHeader.querySelector("nav").getBoundingClientRect();
      view.style.setProperty("--exhibition-header-height", `${header.height}px`);
      document.documentElement.style.setProperty("--exhibition-progress-top", `${header.bottom}px`);
      document.documentElement.style.setProperty("--exhibition-progress-left", `${nav.left}px`);
      document.documentElement.style.setProperty("--exhibition-progress-right", `${window.innerWidth - nav.right}px`);
    };
    new ResizeObserver(updateHeaderHeight).observe(siteHeader);
    updateHeaderHeight();
    function rememberProject(id) {
      const url = new URL(window.location.href);
      const previousId = url.searchParams.get("project");
      if (id) url.searchParams.set("project", id);
      else url.searchParams.delete("project");
      if (id !== previousId) url.hash = "";
      window.history.replaceState(window.history.state, "", url);
    }
    const cache = new Map();
    const backgroundAccents = new Map();
    let currentProject = null;
    let switching = false;
    let sizes = {};
    let savedLayouts = { projects: {} };
    const layoutsReady = fetch("alt/photography-layouts.json", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : { projects: {} })
      .then((data) => { savedLayouts = data; })
      .catch(() => {});
    const dimensionsReady = fetch("alt/photography-image-sizes.json")
      .then((response) => response.ok ? response.json() : {})
      .then((data) => { sizes = data; })
      .catch(() => {});
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    const progress = document.createElement("div");
    progress.className = "exhibition-progress";
    progress.hidden = true;
    progress.setAttribute("role", "progressbar");
    progress.setAttribute("aria-label", "Loading photography project");
    progress.setAttribute("aria-valuemin", "0");
    progress.setAttribute("aria-valuemax", "100");
    progress.innerHTML = '<span class="exhibition-progress__line"></span>';
    const status = document.createElement("div");
    status.className = "exhibition-progress-status";
    status.setAttribute("role", "status");
    document.body.append(progress, status);
    const setProgress = (value) => {
      progress.style.setProperty("--exhibition-progress", String(value / 100));
      progress.setAttribute("aria-valuenow", String(value));
    };
    function backgroundAccent(src, image) {
      const bounds = image.getBoundingClientRect();
      const position = getComputedStyle(image).objectPosition;
      const cacheKey = `${src}|${bounds.width}x${bounds.height}|${position}`;
      if (backgroundAccents.has(cacheKey)) return backgroundAccents.get(cacheKey);
      let color = "#555";
      try {
        // Pick a secondary accent rather than repeating the color at the top.
        const describe = ([r, g, b]) => {
          const max = Math.max(r, g, b), min = Math.min(r, g, b), chroma = max - min;
          const hue = !chroma ? 0 : ((max === r ? (g - b) / chroma : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4) * 60 + 360) % 360;
          return { hue, saturation: max ? chroma / max : 0, brightness: .2126 * r + .7152 * g + .0722 * b };
        };
        const hueDistance = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
        const palette = (pixels) => {
          const buckets = new Map();
          for (let i = 0; i < pixels.length; i += 4) {
            const [r, g, b, alpha] = pixels.slice(i, i + 4);
            if (alpha < 200) continue;
            const key = `${r >> 5},${g >> 5},${b >> 5}`;
            const bucket = buckets.get(key) || { count: 0, sums: [0, 0, 0] };
            bucket.count++; bucket.sums[0] += r; bucket.sums[1] += g; bucket.sums[2] += b;
            buckets.set(key, bucket);
          }
          return [...buckets.values()].map(({ count, sums }) => {
            const rgb = sums.map((sum) => sum / count);
            return { count, rgb, ...describe(rgb) };
          });
        };
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        // Exact points on the pink soap and blue curtain requested for these
        // backgrounds; sampling the image preserves their photographed colors.
        const accentPoint = {
          "assets/photography/projects/tai-yuan-road/01.jpg": [.91, .615],
          "assets/photography/projects/dreamcore-georgia/07.jpg": [.442, .26],
        }[src];
        if (accentPoint) {
          context.drawImage(image, Math.floor(accentPoint[0] * image.naturalWidth), Math.floor(accentPoint[1] * image.naturalHeight), 1, 1, 0, 0, 1, 1);
          const rgb = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
          color = `rgb(${rgb.join(", ")})`;
          backgroundAccents.set(cacheKey, color);
          return color;
        }
        context.drawImage(image, 0, 0, 64, 64);
        const candidates = palette(context.getImageData(0, 0, 64, 64).data);

        // Read the actual visible top strip, accounting for cover-cropping and
        // the background position selected in the editor.
        const scale = Math.max(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
        const cropWidth = bounds.width / scale, cropHeight = bounds.height / scale;
        const focal = position.split(" ").map((value) => parseFloat(value) / 100);
        const x = (image.naturalWidth - cropWidth) * (focal[0] || 0);
        const y = (image.naturalHeight - cropHeight) * (focal[1] || 0);
        context.clearRect(0, 0, 64, 64);
        context.drawImage(image, x, y, cropWidth, cropHeight * .12, 0, 0, 64, 8);
        const top = palette(context.getImageData(0, 0, 64, 8).data).sort((a, b) => b.count - a.count)[0];
        let best, bestScore = 0;
        for (const candidate of candidates) {
          if (candidate.count < 2 || candidate.brightness < 35 || candidate.brightness > 220) continue;
          const difference = top ? Math.hypot(...candidate.rgb.map((value, index) => value - top.rgb[index])) / 255 : 1;
          const hueContrast = top && top.saturation > .12 ? hueDistance(candidate.hue, top.hue) / 180 : candidate.saturation;
          const score = Math.sqrt(candidate.count) * (.15 + 2 * candidate.saturation) * (.1 + difference + hueContrast);
          if (score > bestScore) { best = candidate; bestScore = score; }
        }
        if (best) color = `rgb(${best.rgb.map(Math.round).join(", ")})`;
      } catch (_) { /* A neutral line still works if an image cannot be sampled. */ }
      backgroundAccents.set(cacheKey, color);
      return color;
    }

    // Decode critical images before replacing the visible project. Failed requests
    // leave the previous project intact and can be retried by selecting it again.
    function prepare(src) {
      if (cache.has(src)) return cache.get(src);
      const task = new Promise((resolve, reject) => {
        const image = new Image();
        image.decoding = "async";
        image.onload = async () => {
          try { await image.decode(); } catch (_) { /* Loaded images can still be displayed. */ }
          resolve(image);
        };
        image.onerror = () => reject(new Error("Photograph could not load"));
        image.src = src;
      });
      cache.set(src, task);
      task.catch(() => cache.delete(src));
      return task;
    }

    function arrangePhotographs(project, customLayout) {
      view.classList.remove("has-custom-layout");
      if (customLayout && window.PhotographyLayouts) {
        window.PhotographyLayouts.apply(project, customLayout, sizes, view);
        return;
      }
      const layout = ["war-2026", "dreamcore-georgia"].includes(project.id)
        ? "square" : project.id === "tai-yuan-road" ? "scattered" : "natural";
      view.dataset.layout = layout;
      const grid = view.querySelector(".photo-grid");
      // The first image becomes the backdrop; start the foreground with another.
      if (grid?.children.length > 1) grid.append(grid.firstElementChild);
      view.querySelectorAll(".photo-item img").forEach((image, index) => {
        const dimensions = sizes[image.getAttribute("src")];
        if (dimensions) {
          image.width = dimensions[0];
          image.height = dimensions[1];
          image.style.aspectRatio = `${dimensions[0]} / ${dimensions[1]}`;
        }
        image.loading = index < 3 ? "eager" : "lazy";
      });
      if (layout === "natural") {
        view.querySelectorAll(".photo-grid").forEach((photoGrid) => {
          justifyPhotographs(photoGrid, project.id === "analog-photography");
        });
      }
    }

    function justifyPhotographs(grid, fullWidthLast = false) {
      const items = [...grid.children];
      const lastItem = fullWidthLast ? items.pop() : null;
      const ratio = (item) => {
        const image = item.querySelector("img");
        const dimensions = sizes[image.getAttribute("src")];
        return dimensions ? dimensions[0] / dimensions[1] : 1.5;
      };
      grid.replaceChildren();
      function appendRow(photos, fullWidth = false) {
        const row = document.createElement("div");
        row.className = fullWidth ? "photo-row photo-row--full" : "photo-row";
        row.style.gridTemplateColumns = photos.length === 1
          ? "minmax(0, 1fr)"
          : photos.map((item) => `minmax(0, ${ratio(item)}fr)`).join(" ");
        photos.forEach((item) => {
          item.style.aspectRatio = String(ratio(item));
          row.append(item);
        });
        grid.append(row);
      }
      for (let offset = 0; offset < items.length;) {
        const remaining = items.length - offset;
        let count = Math.min(remaining, 3);
        let best = Infinity;
        for (let length = Math.min(remaining, 2); length <= Math.min(remaining, 3); length++) {
          // Keep the last photograph from ending up alone in a very large row.
          if (remaining > 3 && remaining - length === 1) continue;
          const sum = items.slice(offset, offset + length).reduce((total, item) => total + ratio(item), 0);
          const difference = Math.abs(sum - 2.8);
          if (difference < best) { best = difference; count = length; }
        }
        const photos = items.slice(offset, offset + count);
        appendRow(photos);
        offset += count;
      }
      if (lastItem) appendRow([lastItem], true);
    }

    async function transition(title, prepareNext, commit) {
      if (switching) return;
      switching = true;
      let active = true;
      const previousFocus = document.activeElement;
      status.classList.remove("is-error");
      status.textContent = `Loading ${title}`;
      updateHeaderHeight();
      // Keep the outgoing page's color for the entire loading animation.
      const visibleBackground = currentProject && !view.hidden ? backdrop.getAttribute("src") : null;
      const customColor = savedLayouts.projects?.[currentProject]?.transitionColor;
      progress.style.color = /^#[0-9a-f]{6}$/i.test(customColor) ? customColor
        : visibleBackground ? backgroundAccent(visibleBackground, backdrop) : "#555";
      setProgress(0);
      progress.hidden = false;
      void progress.offsetWidth;
      progress.classList.add("is-visible");
      setProgress(10);
      view.setAttribute("aria-busy", "true");
      let timeout;
      try {
        await Promise.all([
          Promise.race([
            prepareNext((value) => {
              if (!active) return;
              setProgress(value);
            }),
            new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error("Loading timed out")), 18000); }),
          ]),
          pause(reduceMotion.matches ? 0 : 400),
        ]);
        setProgress(100);
        await pause(reduceMotion.matches ? 0 : 180);
        commit();
        updateHeaderHeight();
        status.textContent = `${title} ready`;
      } catch (error) {
        status.textContent = "Images couldn’t load. Please select the project to retry.";
        status.classList.add("is-error");
        previousFocus?.focus({ preventScroll: true });
      } finally {
        active = false;
        clearTimeout(timeout);
        view.removeAttribute("aria-busy");
        progress.classList.remove("is-visible");
        progress.hidden = true;
        switching = false;
      }
    }

    return {
      open(index) {
        const project = getProject(index);
        if (!project || switching || currentProject === project.id && !view.hidden) return;
        const images = project.sections.flatMap((section) => section.images);
        let background = savedLayouts.projects?.[project.id]?.background || images[0] || project.cover, customLayout;
        transition(project.title, async (report) => {
          await Promise.all([dimensionsReady, layoutsReady]);
          const saved = savedLayouts.projects?.[project.id];
          customLayout = saved && window.PhotographyLayouts?.normalize(project, saved, sizes);
          report(18);
          if (customLayout) background = customLayout.background;
          const firstPhotos = customLayout ? customLayout.sections.flatMap((section) => section.order).slice(0, 3) : images.slice(1, 4);
          const critical = [...new Set([background, ...firstPhotos])];
          let loaded = 0;
          await Promise.all(critical.map(async (src) => {
            await prepare(src);
            report(Math.round(18 + ++loaded / critical.length * 72));
          }));
        }, () => {
          backdrop.src = background;
          backdrop.style.objectPosition = customLayout ? `${customLayout.focalX}% ${customLayout.focalY}%` : "50% 50%";
          window.PhotographyLayouts?.dispose(view);
          revealProject(index);
          arrangePhotographs(project, customLayout);
          currentProject = project.id;
          document.body.classList.add("exhibition-open");
          rememberProject(project.id);
        });
      },
      close() {
        if (view.hidden || switching) return;
        if (cameFromHome) {
          // Return to the scrollable portfolio, rather than the fixed standalone atlas.
          home.hash = 'photography';
          window.location.replace(home.href);
          return;
        }
        transition("Photography / Selected work", () => Promise.resolve(), () => {
          document.body.classList.remove("exhibition-open");
          revealAtlas();
          currentProject = null;
          rememberProject(null);
        });
      },
    };
  };
})();
