(() => {
  "use strict";
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const clamp = (value, min, max, fallback = min) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
  const mode = (project, config) => ["square", "natural", "scattered"].includes(config?.layout) ? config.layout
    : ["war-2026", "dreamcore-georgia"].includes(project.id) ? "square" : project.id === "tai-yuan-road" ? "scattered" : "natural";
  const ratio = (src, sizes) => sizes[src] ? sizes[src][0] / sizes[src][1] : 1.5;
  const fonts = ["inherit", "Arial", "Helvetica", "Times New Roman", "Georgia", "Courier New", "Verdana", "Trebuchet MS"];
  function uploadsFor(project, input) {
    const base = project._source || project;
    return (Array.isArray(input?.uploads) ? input.uploads : []).filter((photo) => photo &&
      typeof photo.src === "string" && new RegExp(`^assets/photography/uploads/${base.id}/[a-f0-9-]+\\.jpg$`).test(photo.src) &&
      Number.isInteger(photo.section) && photo.section >= 0 && photo.section < base.sections.length &&
      photo.width > 0 && photo.height > 0).map((photo) => ({ src: photo.src, section: photo.section,
        width: Math.round(clamp(photo.width, 1, 50000)), height: Math.round(clamp(photo.height, 1, 50000)), name: String(photo.name || "Uploaded photograph").slice(0, 160) }));
  }
  function libraryProject(project, input) {
    const base = project._source || project;
    const library = { ...base, _source: base, sections: base.sections.map((section) => ({ ...section, images: [...section.images] })) };
    uploadsFor(base, input).forEach((photo) => { if (!library.sections[photo.section].images.includes(photo.src)) library.sections[photo.section].images.push(photo.src); });
    return library;
  }
  function dimensions(sizes, config) {
    const result = { ...sizes };
    (config?.uploads || []).forEach((photo) => { result[photo.src] = [photo.width, photo.height]; });
    return result;
  }
  function textStyle(input, content = "", size = null) {
    const value = input || {};
    return { content: typeof value.content === "string" ? value.content.slice(0, 5000) : content,
      font: fonts.includes(value.font) ? value.font : "inherit",
      size: value.size === null || value.size === undefined ? size : clamp(value.size, 8, 160, 20),
      color: /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : "inherit",
      bold: Boolean(value.bold), italic: Boolean(value.italic),
      align: ["left", "center", "right"].includes(value.align) ? value.align : "left",
      lineHeight: value.lineHeight == null ? null : clamp(value.lineHeight, .9, 3, 1.2),
      tracking: value.tracking == null ? null : clamp(value.tracking, -5, 20, 0) };
  }

  function rowsFor(order, sizes, fullLast = false) {
    const remaining = [...order];
    const last = fullLast ? remaining.pop() : null;
    const rows = [];
    while (remaining.length) {
      let count = Math.min(remaining.length, 3), best = Infinity;
      for (let length = Math.min(remaining.length, 2); length <= Math.min(remaining.length, 3); length++) {
        if (remaining.length > 3 && remaining.length - length === 1) continue;
        const cost = Math.abs(remaining.slice(0, length).reduce((sum, src) => sum + ratio(src, sizes), 0) - 2.8);
        if (cost < best) { best = cost; count = length; }
      }
      rows.push(remaining.splice(0, count));
    }
    if (last) rows.push([last]);
    return rows;
  }

  function defaults(project, sizes) {
    const placements = [[0, 0, 66], [78, 28, 22], [18, 80, 74], [0, 140, 40], [60, 160, 40], [8, 220, 84]];
    return {
      background: project.sections[0].images[0], focalX: 50, focalY: 50, layout: mode(project), uploads: [],
      transitionColor: null,
      texts: { title: textStyle(null, project.title), subtitle: textStyle(null, "", 12),
        sections: project.sections.map((section) => textStyle(null, section.title || "", 10)) }, textBoxes: [],
      galleryWidth: 66, gap: 16, columns: 3,
      sections: project.sections.map((section, index) => {
        const order = [...section.images];
        if (index === 0 && order.length > 1) order.push(order.shift());
        const frames = {};
        order.forEach((src, i) => {
          const [x, y, width] = placements[i % 6];
          frames[src] = { span: 1, x, y: y + Math.floor(i / 6) * 300, width, rotation: 0 };
        });
        return { order, hidden: [], rows: rowsFor(order, sizes, project.id === "analog-photography"), frames };
      }),
    };
  }

  function normalize(project, input, sizes) {
    sizes = dimensions(sizes, input);
    project = libraryProject(project, input);
    const fallback = defaults(project, sizes);
    if (!input) return fallback;
    const sources = project.sections.flatMap((section) => section.images);
    const config = {
      background: sources.includes(input.background) ? input.background : fallback.background,
      transitionColor: /^#[0-9a-f]{6}$/i.test(input.transitionColor) ? input.transitionColor.toLowerCase() : null,
      layout: mode(project, input), uploads: uploadsFor(project, input),
      texts: { title: textStyle(input.texts?.title, (project._source || project).title), subtitle: textStyle(input.texts?.subtitle, "", 12),
        sections: project.sections.map((section, index) => textStyle(input.texts?.sections?.[index], section.title || "", 10)) },
      textBoxes: (Array.isArray(input.textBoxes) ? input.textBoxes : []).slice(0, 50).filter((box) => box && /^[a-zA-Z0-9_-]{1,80}$/.test(box.id)).map((box) => ({
        id: box.id, anchor: box.anchor === "opening" ? "opening" : "gallery", x: clamp(box.x, 0, 95, 5), y: clamp(box.y, 0, 2000, 5),
        width: clamp(box.width, 5, 100, 40), ...textStyle(box, "Your text", 20) })),
      focalX: clamp(input.focalX, 0, 100, 50), focalY: clamp(input.focalY, 0, 100, 50),
      galleryWidth: clamp(input.galleryWidth, 40, 76, 66), gap: clamp(input.gap, 0, 60, 16),
      columns: Math.round(clamp(input.columns, 2, 4, 3)), sections: [],
    };
    project.sections.forEach((section, index) => {
      const saved = input.sections?.[index] || fallback.sections[index];
      const hidden = [...new Set((Array.isArray(saved.hidden) ? saved.hidden : []).filter((src) => section.images.includes(src)))];
      const visible = section.images.filter((src) => !hidden.includes(src));
      const order = [...new Set((Array.isArray(saved.order) ? saved.order : []).filter((src) => visible.includes(src)))];
      visible.forEach((src) => { if (!order.includes(src)) order.push(src); });
      const rows = [], used = new Set();
      if (Array.isArray(saved.rows)) saved.rows.forEach((row) => {
        if (!Array.isArray(row)) return;
        const valid = row.filter((src) => visible.includes(src) && !used.has(src) && used.add(src));
        if (valid.length) rows.push(valid);
      });
      order.forEach((src) => { if (!used.has(src)) rows.push([src]); });
      const frames = {};
      section.images.forEach((src) => {
        const frame = saved.frames?.[src] || fallback.sections[index].frames[src];
        frames[src] = {
          span: Math.round(clamp(frame.span, 1, 4, 1)), x: clamp(frame.x, 0, 95),
          y: clamp(frame.y, 0, 2000), width: clamp(frame.width, 5, 100, 40),
          rotation: clamp(frame.rotation, -45, 45),
        };
      });
      config.sections.push({ order, hidden, rows, frames });
    });
    if (!config.sections.some((section) => section.order.length)) {
      config.sections[0].hidden = config.sections[0].hidden.filter((src) => src !== sources[0]);
      config.sections[0].order = [sources[0]]; config.sections[0].rows = [[sources[0]]];
    }
    if (!config.sections.some((section) => section.order.includes(config.background))) config.background = config.sections.flatMap((section) => section.order)[0];
    return config;
  }

  function publicProject(project, input) {
    if (!input) return project;
    const library = libraryProject(project, input), config = normalize(library, input, {});
    return { ...library, title: config.texts.title.content || project.title, subtitle: config.texts.subtitle.content,
      sections: library.sections.map((section, index) => ({ ...section, title: config.texts.sections[index].content || section.title, images: config.sections[index].order })) };
  }
  let settingsPromise;
  function loadSettings() {
    return settingsPromise ||= fetch("alt/photography-layouts.json", { cache: "no-store" }).then((response) => response.ok ? response.json() : { projects: {} }).catch(() => ({ projects: {} }));
  }

  const observers = new WeakMap();
  function dispose(root) {
    observers.get(root)?.disconnect();
    root.querySelectorAll(".photo-grid").forEach((grid) => observers.get(grid)?.disconnect());
  }
  function apply(project, config, sizes, root) {
    sizes = dimensions(sizes, config);
    const layout = mode(project, config);
    root.dataset.layout = layout;
    root.classList.add("has-custom-layout");
    root.style.setProperty("--custom-gallery-width", `${config.galleryWidth}%`);
    root.style.setProperty("--gallery-gap", `${config.gap}px`);
    root.querySelectorAll(".photo-grid").forEach((grid, index) => {
      observers.get(grid)?.disconnect();
      const section = config.sections[index];
      const buttons = new Map([...grid.querySelectorAll(".photo-item")].map((item) => [item.querySelector("img").getAttribute("src"), item]));
      grid.replaceChildren();
      section.order.forEach((src) => {
        const item = buttons.get(src);
        if (!item) return;
        item.dataset.src = src;
        item.dataset.section = String(index);
        item.style.cssText = "";
        const image = item.querySelector("img");
        if (sizes[src]) { image.width = sizes[src][0]; image.height = sizes[src][1]; }
        image.style.aspectRatio = String(ratio(src, sizes));
        grid.append(item);
      });
      if (layout === "natural") {
        section.rows.forEach((sources) => {
          const row = document.createElement("div");
          row.className = "photo-row";
          row.style.gridTemplateColumns = sources.length === 1 ? "minmax(0, 1fr)" : sources.map((src) => `minmax(0, ${ratio(src, sizes)}fr)`).join(" ");
          sources.forEach((src) => {
            const item = buttons.get(src);
            if (item) { item.style.aspectRatio = String(ratio(src, sizes)); row.append(item); }
          });
          grid.append(row);
        });
      } else if (layout === "square") {
        const resize = () => {
          const columns = Math.min(config.columns, root.clientWidth < 700 ? 2 : 4);
          grid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
          grid.style.gridAutoRows = `${Math.max(1, (grid.clientWidth - config.gap * (columns - 1)) / columns)}px`;
          section.order.forEach((src) => {
            const item = buttons.get(src), span = Math.min(section.frames[src].span, columns);
            item.style.gridColumn = `span ${span}`;
            item.style.gridRow = `span ${span}`;
          });
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(grid); observers.set(grid, observer);
      } else {
        let bottom = 0;
        section.order.forEach((src, layer) => {
          const frame = section.frames[src], item = buttons.get(src);
          item.style.left = `${frame.x}%`;
          item.style.top = `${frame.y}cqw`;
          item.style.width = `${frame.width}%`;
          item.style.transform = `rotate(${frame.rotation}deg)`;
          item.style.zIndex = String(layer + 1);
          item.style.aspectRatio = String(ratio(src, sizes));
          bottom = Math.max(bottom, frame.y + frame.width / ratio(src, sizes));
        });
        grid.style.height = `${bottom + 8}cqw`;
      }
    });
    applyTexts(project, config, root);
  }

  function paintText(element, style) {
    element.textContent = style.content;
    Object.assign(element.style, { fontFamily: style.font, fontSize: style.size === null ? "" : `${style.size}px`,
      color: style.color, fontWeight: style.bold ? "700" : "400", fontStyle: style.italic ? "italic" : "normal",
      textAlign: style.align, lineHeight: style.lineHeight === null ? "" : String(style.lineHeight),
      letterSpacing: style.tracking === null ? "" : `${style.tracking}px`, whiteSpace: "pre-wrap" });
  }
  function applyTexts(project, config, root) {
    const heading = root.querySelector(".project-view__heading,.editor-opening");
    const title = heading?.querySelector("h1");
    if (title) { paintText(title, config.texts.title); title.dataset.textTarget = "title"; }
    if (heading) {
      let subtitle = heading.querySelector(".portfolio-subtitle");
      if (!subtitle) { subtitle = document.createElement("p"); subtitle.className = "portfolio-subtitle"; heading.append(subtitle); }
      paintText(subtitle, config.texts.subtitle); subtitle.hidden = !config.texts.subtitle.content; subtitle.dataset.textTarget = "subtitle";
    }
    root.querySelectorAll(".project-section__heading h2").forEach((element, index) => {
      if (config.texts.sections[index]) { paintText(element, config.texts.sections[index]); element.dataset.textTarget = `section:${index}`; }
    });
    root.querySelectorAll(".portfolio-text-layer").forEach((layer) => layer.remove());
    for (const anchor of ["opening", "gallery"]) {
      const host = anchor === "opening" ? heading : root.querySelector(".project-sections");
      if (!host) continue;
      const layer = document.createElement("div"); layer.className = "portfolio-text-layer"; layer.dataset.anchor = anchor;
      config.textBoxes.filter((box) => box.anchor === anchor).forEach((box) => {
        const element = document.createElement("div"); element.className = "portfolio-text-box"; element.dataset.textId = box.id;
        paintText(element, box); Object.assign(element.style, { left: `${box.x}%`, top: `${box.y}cqw`, width: `${box.width}%` }); layer.append(element);
      });
      host.append(layer);
      if (anchor === "gallery") {
        const measure = () => {
          let bottom = 0;
          for (const box of config.textBoxes.filter((box) => box.anchor === anchor)) {
            const element = [...layer.children].find((node) => node.dataset.textId === box.id);
            bottom = Math.max(bottom, box.y / 100 * host.clientWidth + (element?.offsetHeight || 0) + 20);
          }
          host.style.minHeight = bottom ? `${bottom}px` : "";
        };
        const observer = new ResizeObserver(measure); observer.observe(host);
        observers.get(root)?.disconnect(); observers.set(root, observer); measure();
      }
    }
  }

  window.PhotographyLayouts = { defaults, normalize, apply, dispose, mode, rowsFor, ratio, clone, libraryProject, dimensions, publicProject, loadSettings, fonts };
})();
