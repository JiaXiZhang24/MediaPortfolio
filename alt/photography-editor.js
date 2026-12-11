(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const L = window.PhotographyLayouts;
  let projects = [], sizes = {}, store = { version: 1, projects: {} };
  let saved = JSON.stringify(store), projectIndex = 3, selected = null, history = [], future = [], dragSource = null;
  let localSave = false, canUpload = false, extras, sessionRevision = 0, gesture = null, errorState = false;
  const scene = $("editorScene");
  const sidebar = document.querySelector(".editor-sidebar");
  sidebar.insertBefore($("photoInspector"), sidebar.querySelector(".control-group"));
  const project = () => projects[projectIndex] && L.libraryProject(projects[projectIndex], store.projects[projects[projectIndex].id]);
  const config = () => L.normalize(project(), store.projects[project().id], sizes);
  const editable = () => {
    const p = project();
    // Older saved layouts may predate text tools, uploads, or layout choices.
    // Upgrade before the edit so every control receives complete settings.
    return store.projects[p.id] = L.normalize(p, store.projects[p.id], sizes);
  };
  const status = (text) => { $("status").textContent = text; };
  const dirty = () => JSON.stringify(store) !== saved || Boolean(extras?.pending());

  function controls() {
    $("undo").disabled = !history.length; $("redo").disabled = !future.length;
    $("save").disabled = !dirty();
    $("save").textContent = localSave ? "Save changes" : "Download changes";
    try {
      if (dirty()) sessionStorage.setItem("photography-layout-draft", JSON.stringify(store));
      else sessionStorage.removeItem("photography-layout-draft");
    } catch (_) {}
  }
  function remember() {
    history.push(L.clone(store));
    if (history.length > 80) history.shift();
    future = [];
  }
  function change(action, message = "Unsaved changes") {
    extras?.flush();
    remember(); action(editable());
    if (store.projects[project().id]) store.projects[project().id] = L.normalize(project(), store.projects[project().id], sizes);
    sessionRevision++;
    render(); status(message); controls();
    // A browser draft is recovery only; Save writes the portfolio's actual file.
    try { sessionStorage.setItem("photography-layout-draft", JSON.stringify(store)); } catch (_) {}
  }
  function selection(configValue = config()) {
    if (!selected) return null;
    const section = configValue.sections[selected.section];
    if (!section?.order.includes(selected.src)) return null;
    return { section, frame: section.frames[selected.src] };
  }
  function select(src, section) {
    selected = { src, section: Number(section) };
    scene.querySelectorAll(".photo-item").forEach((item) => item.classList.toggle("is-selected", item.dataset.src === src));
    inspector();
  }

  function render() {
    if (!project()) return;
    const p = project(), c = config(), mode = L.mode(p, c);
    $("projectPicker").value = String(projectIndex);
    $("projectTitle").textContent = p.title;
    $("openingTitle").textContent = p.title;
    $("previewLink").href = `alt/alt-photography.html?project=${encodeURIComponent(p.id)}`;
    $("layoutDescription").textContent = { square: "Square grid · frames stay square", natural: "Aligned rows · original photo proportions", scattered: "Free layout · move, resize, rotate, overlap" }[mode];
    $("interactionHint").textContent = mode === "scattered" ? "Select and drag a photo to move it. Use its corner handle to resize." : "Click to select. Drag photos to reorder within their section; use the controls to resize.";
    $("backgroundThumb").src = c.background;
    $("focalX").value = c.focalX; $("focalY").value = c.focalY;
    $("galleryWidth").value = c.galleryWidth; $("widthValue").textContent = `${c.galleryWidth}%`;
    $("gap").value = c.gap; $("gapValue").textContent = `${c.gap} px`;
    $("columns").value = c.columns;
    $("columnsControl").hidden = mode !== "square";
    $("gapControl").hidden = mode === "scattered";
    $("previewBackground").style.backgroundImage = `linear-gradient(90deg, rgba(0,0,0,.18), rgba(0,0,0,.35)), url("${c.background}")`;
    $("previewBackground").style.backgroundPosition = `${c.focalX}% ${c.focalY}%`;
    const sections = $("editorSections");
    L.dispose(scene);
    sections.replaceChildren();
    p.sections.forEach((section, sectionIndex) => {
      const wrapper = document.createElement("section"); wrapper.className = "project-section";
      if (section.title) {
        const heading = document.createElement("div"); heading.className = "project-section__heading";
        const title = document.createElement("h2"); title.textContent = section.title;
        heading.append(title); wrapper.append(heading);
      }
      const grid = document.createElement("div"); grid.className = "photo-grid";
      section.images.forEach((src, index) => {
        const item = document.createElement("button"); item.type = "button"; item.className = "photo-item";
        item.dataset.src = src; item.dataset.section = String(sectionIndex); item.dataset.number = String(index + 1).padStart(2, "0");
        item.setAttribute("aria-label", `Select photograph ${index + 1} from ${section.title || p.title}`);
        item.draggable = mode !== "scattered";
        const image = document.createElement("img"); image.src = src; image.alt = ""; image.draggable = false; image.decoding = "async";
        item.append(image);
        if (mode === "scattered") {
          const handle = document.createElement("span"); handle.className = "resize-handle";
          handle.setAttribute("aria-hidden", "true"); item.append(handle);
        }
        item.addEventListener("click", () => select(src, sectionIndex));
        item.classList.toggle("is-selected", selected?.src === src);
        grid.append(item);
      });
      wrapper.append(grid); sections.append(wrapper);
    });
    L.apply(p, c, sizes, scene);
    inspector(); extras?.render(); controls();
  }

  function inspector() {
    const c = config(), picked = selection(c), mode = L.mode(project(), config());
    $("photoInspector").hidden = !picked;
    if (!picked) return;
    $("selectedThumb").src = selected.src;
    const original = project().sections[selected.section].images.indexOf(selected.src) + 1;
    $("selectedNumber").textContent = String(original).padStart(2, "0");
    $("naturalControls").hidden = mode !== "natural";
    $("squareControls").hidden = mode !== "square";
    $("freeControls").hidden = mode !== "scattered";
    const row = picked.section.rows.find((row) => row.includes(selected.src));
    $("rowCount").value = String(row?.length || 1);
    [...$("squareSpan").options].forEach((option) => { option.disabled = Number(option.value) > c.columns; });
    $("squareSpan").value = Math.min(picked.frame.span, c.columns);
    $("freeX").value = Math.round(picked.frame.x * 10) / 10;
    $("freeY").value = Math.round(picked.frame.y * 10) / 10;
    $("freeWidth").value = picked.frame.width;
    $("rotation").value = picked.frame.rotation;
    $("earlier").disabled = picked.section.order.indexOf(selected.src) === 0;
    $("later").disabled = picked.section.order.indexOf(selected.src) === picked.section.order.length - 1;
  }

  function syncOrder(section, order) {
    const counts = section.rows.map((row) => row.length);
    let offset = 0;
    section.rows = counts.map((count) => { const row = order.slice(offset, offset + count); offset += count; return row; }).filter((row) => row.length);
    section.order = order;
  }
  function move(direction) {
    if (!selection()) return;
    change((c) => {
      const section = c.sections[selected.section], order = [...section.order];
      const index = order.indexOf(selected.src), target = Math.max(0, Math.min(order.length - 1, index + direction));
      order.splice(index, 1); order.splice(target, 0, selected.src); syncOrder(section, order);
    });
  }
  function setRowCount(count) {
    change((c) => {
      const section = c.sections[selected.section];
      const index = section.rows.findIndex((row) => row.includes(selected.src));
      const remainder = section.rows.slice(index).flat();
      // Keep the selection in its resized row and preserve the surrounding sequence.
      const chosen = remainder.splice(remainder.indexOf(selected.src), 1)[0];
      remainder.unshift(chosen);
      const rows = [remainder.splice(0, count), ...L.rowsFor(remainder, sizes)];
      section.rows = [...section.rows.slice(0, index), ...rows];
      section.order = section.rows.flat();
    });
  }

  scene.addEventListener("dragstart", (event) => {
    const item = event.target.closest(".photo-item"); if (!item || L.mode(project(), config()) === "scattered") return;
    select(item.dataset.src, item.dataset.section);
    dragSource = { ...selected };
    event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", item.dataset.src);
    item.classList.add("is-dragging");
  });
  scene.addEventListener("dragover", (event) => {
    const item = event.target.closest(".photo-item");
    if (!dragSource || !item || Number(item.dataset.section) !== dragSource.section) return;
    event.preventDefault(); event.dataTransfer.dropEffect = "move";
    scene.querySelectorAll(".is-drop-target").forEach((node) => node.classList.remove("is-drop-target"));
    item.classList.add("is-drop-target");
  });
  scene.addEventListener("drop", (event) => {
    const target = event.target.closest(".photo-item");
    if (!target || !dragSource || Number(target.dataset.section) !== dragSource.section) return;
    event.preventDefault();
    if (target.dataset.src !== dragSource.src) change((c) => {
      const section = c.sections[dragSource.section], order = [...section.order];
      const from = order.indexOf(dragSource.src), to = order.indexOf(target.dataset.src);
      order.splice(from, 1); order.splice(to, 0, dragSource.src); syncOrder(section, order);
    });
    dragSource = null;
  });
  scene.addEventListener("dragend", () => { dragSource = null; scene.querySelectorAll(".is-drop-target,.is-dragging").forEach((node) => node.classList.remove("is-drop-target", "is-dragging")); });

  scene.addEventListener("pointerdown", (event) => {
    if (L.mode(project(), config()) !== "scattered" || event.button !== 0) return;
    const item = event.target.closest(".photo-item"); if (!item) return;
    event.preventDefault(); select(item.dataset.src, item.dataset.section);
    const section = config().sections[selected.section], frame = L.clone(section.frames[selected.src]);
    gesture = { id: event.pointerId, item, frame, x: event.clientX, y: event.clientY,
      resize: event.target.classList.contains("resize-handle"), gridWidth: item.parentElement.clientWidth,
      before: L.clone(store), moved: false };
    item.setPointerCapture(event.pointerId);
  });
  scene.addEventListener("pointermove", (event) => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const dx = (event.clientX - gesture.x) / gesture.gridWidth * 100;
    const dy = (event.clientY - gesture.y) / gesture.gridWidth * 100;
    if (Math.abs(dx) + Math.abs(dy) < .2 && !gesture.moved) return;
    gesture.moved = true;
    const frame = editable().sections[selected.section].frames[selected.src];
    if (gesture.resize) frame.width = Math.max(5, Math.min(100, gesture.frame.width + dx));
    else {
      frame.x = Math.max(0, Math.min(95, gesture.frame.x + dx));
      frame.y = Math.max(0, Math.min(2000, gesture.frame.y + dy));
    }
    gesture.item.style.left = `${frame.x}%`; gesture.item.style.top = `${frame.y}cqw`;
    gesture.item.style.width = `${frame.width}%`;
    inspector();
  });
  function finishGesture(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (gesture.moved) {
      history.push(gesture.before); future = []; sessionRevision++;
      render(); status("Unsaved changes");
      try { sessionStorage.setItem("photography-layout-draft", JSON.stringify(store)); } catch (_) {}
    }
    gesture = null; controls();
  }
  scene.addEventListener("pointerup", finishGesture);
  scene.addEventListener("pointercancel", finishGesture);
  scene.addEventListener("keydown", (event) => {
    if (!event.target.closest(".photo-item") || !selected || !event.key.startsWith("Arrow")) return;
    event.preventDefault();
    if (L.mode(project(), config()) === "scattered") {
      change((c) => {
        const frame = c.sections[selected.section].frames[selected.src], step = event.shiftKey ? 5 : 1;
        if (event.key === "ArrowLeft") frame.x = Math.max(0, frame.x - step);
        if (event.key === "ArrowRight") frame.x = Math.min(95, frame.x + step);
        if (event.key === "ArrowUp") frame.y = Math.max(0, frame.y - step);
        if (event.key === "ArrowDown") frame.y = Math.min(2000, frame.y + step);
      });
    } else move(["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 1);
    const target = [...scene.querySelectorAll(".photo-item")].find((item) => item.dataset.src === selected.src);
    target?.focus({ preventScroll: true });
  });

  $("projectPicker").addEventListener("change", (event) => { extras?.flush(); projectIndex = Number(event.target.value); selected = null; $("previewScroll").scrollTop = 0; render(); });
  ["focalX", "focalY", "galleryWidth", "gap", "columns"].forEach((id) => {
    $(id).addEventListener("change", (event) => change((c) => { c[id] = Number(event.target.value); }));
  });
  $("squareSpan").addEventListener("change", (event) => change((c) => { c.sections[selected.section].frames[selected.src].span = Number(event.target.value); }));
  $("rowCount").addEventListener("change", (event) => setRowCount(Number(event.target.value)));
  [["freeX", "x"], ["freeY", "y"], ["freeWidth", "width"], ["rotation", "rotation"]].forEach(([id, key]) => {
    $(id).addEventListener("change", (event) => change((c) => { c.sections[selected.section].frames[selected.src][key] = Number(event.target.value); }));
  });
  $("earlier").addEventListener("click", () => move(-1)); $("later").addEventListener("click", () => move(1));
  $("sendBack").addEventListener("click", () => move(-100)); $("bringFront").addEventListener("click", () => move(100));
  $("useBackground").addEventListener("click", () => { if (selected) change((c) => { c.background = selected.src; }, "Background changed · Save to apply"); });
  $("resetProject").addEventListener("click", () => change(() => { delete store.projects[project().id]; }, "Project reset · Undo is available"));
  $("undo").addEventListener("click", () => { extras?.flush(); if (!history.length) return; future.push(L.clone(store)); store = history.pop(); sessionRevision++; render(); status(dirty() ? "Unsaved changes" : "All changes saved"); });
  $("redo").addEventListener("click", () => { extras?.flush(); if (!future.length) return; history.push(L.clone(store)); store = future.pop(); sessionRevision++; render(); status("Unsaved changes"); });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && !["INPUT", "SELECT", "TEXTAREA"].includes(event.target.tagName)) {
      event.preventDefault(); $(event.shiftKey ? "redo" : "undo").click();
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") { event.preventDefault(); if (!$("save").disabled) $("save").click(); }
  });

  function setMode(opening) {
    scene.classList.toggle("opening-mode", opening); $("previewScroll").scrollTop = 0;
    $("openingMode").setAttribute("aria-pressed", String(opening));
    $("galleryMode").setAttribute("aria-pressed", String(!opening));
    try { sessionStorage.setItem("photography-editor-preview-mode", opening ? "opening" : "gallery"); } catch (_) {}
  }
  $("galleryMode").addEventListener("click", () => setMode(false)); $("openingMode").addEventListener("click", () => setMode(true));
  $("backgroundPicker").addEventListener("click", () => {
    const choices = $("backgroundChoices"), c = config(); choices.replaceChildren();
    project().sections.forEach((section, sectionIndex) => section.images.forEach((src, index) => {
      if (c.sections[sectionIndex].hidden.includes(src)) return;
      const button = document.createElement("button");
      const image = document.createElement("img"); image.src = src; image.alt = "";
      const label = `${section.title || project().title} / ${String(index + 1).padStart(2, "0")}`;
      button.setAttribute("aria-label", `Set background ${label}`);
      button.setAttribute("aria-pressed", String(c.background === src));
      button.append(image, document.createTextNode(label));
      button.addEventListener("click", () => { change((settings) => { settings.background = src; }, "Background changed · Save to apply"); $("backgroundDialog").close(); });
      choices.append(button);
    }));
    $("backgroundDialog").showModal();
  });
  $("closeBackground").addEventListener("click", () => $("backgroundDialog").close());
  $("backgroundDialog").addEventListener("click", (event) => { if (event.target === $("backgroundDialog")) $("backgroundDialog").close(); });

  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(store, null, 2) + "\n"], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "photography-layouts.json"; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $("export").addEventListener("click", download);
  $("import").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", async (event) => {
    const file = event.target.files[0]; if (!file) return;
    try {
      if (file.size > 500000) throw new Error("This settings file is too large.");
      const input = JSON.parse(await file.text());
      if (input.version !== 1 || !input.projects || typeof input.projects !== "object" || Array.isArray(input.projects)) throw new Error("Choose a photography layout settings file.");
      const imported = { version: 1, projects: {} };
      for (const [id, settings] of Object.entries(input.projects)) {
        const p = projects.find((entry) => entry.id === id);
        if (!p || !settings || typeof settings !== "object" || !Array.isArray(settings.sections)) throw new Error(`Invalid settings for project: ${id}`);
        imported.projects[id] = L.normalize(p, settings, sizes);
      }
      remember(); store = imported; sessionRevision++; selected = null; render(); status("Settings imported · Save to apply");
    } catch (error) { status(`Import failed: ${error.message}`); }
    event.target.value = "";
  });
  $("save").addEventListener("click", async () => {
    extras?.flush();
    if (!localSave) { download(); status("Downloaded settings. Open the editor on port 4174 to save directly to the portfolio."); return; }
    const payload = JSON.stringify(store), revision = sessionRevision;
    $("save").disabled = true; status("Saving portfolio settings…");
    try {
      const response = await fetch("__portfolio_editor/layout", { method: "PUT", headers: { "Content-Type": "application/json" }, body: payload });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save");
      saved = payload;
      if (revision === sessionRevision) try { sessionStorage.removeItem("photography-layout-draft"); } catch (_) {}
      status(revision === sessionRevision ? "Saved to portfolio · Refresh the site to see your changes" : "Saved · Newer edits are still unsaved");
    } catch (error) { status(`Save failed: ${error.message}. Your edits are still here.`); }
    controls();
  });
  window.addEventListener("beforeunload", (event) => { if (dirty() && !errorState) { event.preventDefault(); event.returnValue = ""; } });

  async function initialize() {
    try {
      const responses = await Promise.all([fetch("photography-data.json"), fetch("alt/photography-image-sizes.json"), fetch("alt/photography-layouts.json", { cache: "no-store" })]);
      if (!responses[0].ok || !responses[1].ok) throw new Error("Photography files could not load.");
      projects = await responses[0].json(); sizes = await responses[1].json();
      store = responses[2].ok ? await responses[2].json() : { version: 1, projects: {} };
      saved = JSON.stringify(store);
      try {
        const capability = await fetch("__portfolio_editor/status");
        const capabilities = capability.ok ? await capability.json() : {};
        localSave = capabilities.canSave === true; canUpload = capabilities.canUpload === true;
      } catch (_) {}
      projects.forEach((p, index) => { const option = document.createElement("option"); option.value = String(index); option.textContent = p.title; $("projectPicker").append(option); });
      $("projectPicker").disabled = false;
      const draft = sessionStorage.getItem("photography-layout-draft");
      if (draft) {
        try {
          const recovered = JSON.parse(draft);
          if (recovered.version === 1 && recovered.projects) { history.push(L.clone(store)); store = recovered; }
        } catch (_) {}
      }
      extras = window.createPhotographyEditorExtras({ $, L, scene, project, config, change, status, controls,
        canUpload: () => canUpload, getSelection: () => selected,
        clearSelection: () => { selected = null; scene.querySelectorAll(".is-selected").forEach((item) => item.classList.remove("is-selected")); inspector(); },
        addSize: (src, width, height) => { sizes[src] = [width, height]; },
      });
      render();
      status(dirty() ? "Recovered unsaved edits · Undo to return to the saved version" : localSave ? "Ready · Choose a photograph to begin" : "Preview mode · Export settings, or open this editor on port 4174 for direct saving");
      // Measure only the fixed editor chrome. Observing the preview itself creates
      // a feedback loop when the opening scene uses that measurement as its height.
      const chrome = [...document.querySelectorAll(".editor-toolbar,.canvas-toolbar,.interaction-hint,.editor-status")];
      const resize = () => {
        const height = Math.max(1, window.innerHeight - chrome.reduce((sum, element) => sum + element.getBoundingClientRect().height, 0));
        $("previewScroll").style.setProperty("--preview-height", `${height}px`);
      };
      const observer = new ResizeObserver(resize);
      chrome.forEach((element) => observer.observe(element));
      window.addEventListener("resize", resize, { passive: true });
      resize();
      let openingMode = false;
      try { openingMode = sessionStorage.getItem("photography-editor-preview-mode") === "opening"; } catch (_) {}
      setMode(openingMode);
    } catch (error) { errorState = true; status(`Editor could not load: ${error.message}`); }
  }
  initialize();
})();
