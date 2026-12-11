(() => {
  "use strict";
  window.createPhotographyEditorExtras = (api) => {
    const { $, L, scene, project, config, change, status } = api;
    let target = "title", previousProject = "", pending = false, uploading = false, gesture = null, fileDragDepth = 0;
    const isBox = () => target.startsWith("box:");
    function styleFor(c, key = target) {
      if (key.startsWith("box:")) return c.textBoxes.find((box) => box.id === key.slice(4));
      if (key.startsWith("section:")) return c.texts.sections[Number(key.slice(8))];
      return c.texts[key];
    }
    function flush() {
      if (!pending) return;
      const content = $("textContent").value, key = target;
      pending = false;
      change((c) => { const text = styleFor(c, key); if (text) text.content = content; }, "Text updated · Save to apply");
    }
    function chooseText(key) {
      flush(); target = key; api.clearSelection(); $("textTools").open = true; render();
    }
    function render() {
      const p = project(), c = config();
      if (previousProject !== p.id) { previousProject = p.id; target = "title"; pending = false; }
      $("layoutStyle").value = L.mode(p, c);
      $("transitionColor").value = c.transitionColor || "#555555";
      $("transitionColorHex").value = c.transitionColor || "#555555";
      $("transitionColorSample").hidden = !c.transitionColor;
      $("transitionColorSample").style.backgroundColor = c.transitionColor || "";
      $("automaticTransitionColor").disabled = !c.transitionColor;
      $("transitionColorHelp").textContent = c.transitionColor
        ? "Custom color · used when leaving this project. Save changes to keep it."
        : "Automatic accent. Pick a color to override it for this project.";
      const sectionPicker = $("uploadSection"), currentSection = sectionPicker.value;
      sectionPicker.replaceChildren();
      p.sections.forEach((section, index) => { const option = document.createElement("option"); option.value = String(index); option.textContent = section.title || p.title; sectionPicker.append(option); });
      sectionPicker.value = currentSection !== "" && c.sections[Number(currentSection)] ? currentSection : "0";
      $("uploadPhotos").disabled = uploading || !api.canUpload();
      $("uploadPhotos").textContent = uploading ? "Uploading…" : "Upload photos";
      $("photoDropZone").disabled = uploading || !api.canUpload();
      sectionPicker.disabled = uploading;
      $("photoDropZone").querySelector("span").textContent = uploading ? "Uploading photos…" : "Drop photos here";
      $("photoDropDestination").textContent = `Add to ${p.sections[Number(sectionPicker.value)]?.title || p.title} · or click to choose`;
      $("uploadHelp").textContent = api.canUpload() ? "Drop one or more photos here or onto the preview. Then Save changes to keep them in the portfolio." : "Restart the editor server to enable uploads.";
      const picker = $("textTarget"); picker.replaceChildren();
      const options = [["title", "Project title"], ["subtitle", "Project subtitle"], ...p.sections.flatMap((section, index) => section.title ? [[`section:${index}`, section.title]] : []),
        ...c.textBoxes.map((box, index) => [`box:${box.id}`, `Text box ${index + 1} — ${box.content.slice(0, 24)}`])];
      options.forEach(([value, label]) => { const option = document.createElement("option"); option.value = value; option.textContent = label; picker.append(option); });
      if (!options.some(([key]) => key === target)) target = "title";
      picker.value = target;
      const text = styleFor(c);
      if (!pending) $("textContent").value = text.content;
      $("textFont").value = text.font; $("textSize").value = text.size ?? "";
      $("textColor").value = text.color === "inherit" ? "#ffffff" : text.color;
      $("textBold").checked = text.bold; $("textItalic").checked = text.italic;
      $("textAlign").value = text.align;
      $("textLineHeight").value = text.lineHeight ?? ""; $("textTracking").value = text.tracking ?? "";
      $("textBoxPosition").hidden = !isBox(); $("removeTextBox").disabled = !isBox();
      $("addTextBox").disabled = c.textBoxes.length >= 50;
      if (isBox()) {
        $("textAnchor").value = text.anchor; $("textX").value = Math.round(text.x * 10) / 10;
        $("textY").value = Math.round(text.y * 10) / 10; $("textWidth").value = text.width;
      }
      scene.querySelectorAll(".portfolio-text-box").forEach((element) => {
        element.tabIndex = 0; element.setAttribute("role", "button");
        element.setAttribute("aria-label", `Select text box ${element.textContent.slice(0, 40)}`);
        element.classList.toggle("is-selected-text", target === `box:${element.dataset.textId}`);
        element.querySelectorAll(".text-resize-handle").forEach((handle) => handle.remove());
        const handle = document.createElement("span"); handle.className = "text-resize-handle"; handle.setAttribute("aria-hidden", "true"); element.append(handle);
      });
    }

    function setTransitionColor(value) {
      const color = value.trim();
      if (!/^#[0-9a-f]{6}$/i.test(color)) {
        status("Enter a six-digit hex color, for example #c36961.");
        render(); return;
      }
      if (config().transitionColor === color.toLowerCase()) return;
      change((c) => { c.transitionColor = color.toLowerCase(); }, "Transition line color updated · Save to apply");
    }
    $("transitionColor").addEventListener("change", (event) => setTransitionColor(event.target.value));
    $("transitionColorHex").addEventListener("change", (event) => setTransitionColor(event.target.value));
    $("transitionColorHex").addEventListener("input", (event) => {
      if (/^#[0-9a-f]{6}$/i.test(event.target.value)) setTransitionColor(event.target.value);
    });
    $("transitionColorHex").addEventListener("keydown", (event) => {
      if (event.key === "Enter") { event.preventDefault(); setTransitionColor(event.target.value); event.target.blur(); }
    });
    $("automaticTransitionColor").addEventListener("click", () => {
      change((c) => { c.transitionColor = null; }, "Automatic transition color restored · Save to apply");
    });
    $("layoutStyle").addEventListener("change", (event) => {
      const layout = event.target.value;
      change((c) => { c.layout = layout; }, "Layout changed · Save to apply");
    });
    function removePhoto(src, sectionIndex) {
      if (config().sections.flatMap((section) => section.order).length <= 1) { status("Keep at least one photograph in the project."); return; }
      api.clearSelection();
      change((c) => {
        const section = c.sections[sectionIndex];
        section.hidden.push(src); section.order = section.order.filter((item) => item !== src);
        section.rows = section.rows.map((row) => row.filter((item) => item !== src)).filter((row) => row.length);
      }, "Photo removed · Restore it in Manage photos or use Undo");
    }
    $("removePhoto").addEventListener("click", () => { const selected = api.getSelection(); if (selected) removePhoto(selected.src, selected.section); });
    function drawLibrary() {
      const p = project(), c = config(), choices = $("photoLibraryChoices"); choices.replaceChildren();
      p.sections.forEach((section, index) => section.images.forEach((src, photoIndex) => {
        const hidden = c.sections[index].hidden.includes(src);
        const card = document.createElement("div"); card.className = `library-photo${hidden ? " is-removed" : ""}`;
        const image = document.createElement("img"); image.src = src; image.alt = "";
        const label = document.createElement("p");
        label.textContent = c.uploads.find((photo) => photo.src === src)?.name || `${section.title || p.title} / ${String(photoIndex + 1).padStart(2, "0")}`;
        const button = document.createElement("button"); button.textContent = hidden ? "Restore photo" : "Remove photo";
        button.setAttribute("aria-label", `${hidden ? "Restore" : "Remove"} ${label.textContent}`);
        button.addEventListener("click", () => {
          if (hidden) change((settings) => {
            const section = settings.sections[index]; section.hidden = section.hidden.filter((item) => item !== src);
            section.order.push(src); section.rows.push([src]);
          }, "Photo restored · Save to apply");
          else removePhoto(src, index);
          drawLibrary();
        });
        card.append(image, label, button); choices.append(card);
      }));
    }
    $("managePhotos").addEventListener("click", () => { flush(); drawLibrary(); $("photoLibraryDialog").showModal(); });
    $("closePhotoLibrary").addEventListener("click", () => $("photoLibraryDialog").close());
    $("photoLibraryDialog").addEventListener("click", (event) => { if (event.target === $("photoLibraryDialog")) $("photoLibraryDialog").close(); });
    $("uploadPhotos").addEventListener("click", () => $("photoFiles").click());
    $("photoDropZone").addEventListener("click", () => $("photoFiles").click());
    $("uploadSection").addEventListener("change", render);
    async function uploadFiles(fileList) {
      const files = [...fileList]; if (!files.length) return;
      if (uploading) { status("Photos are still uploading. Please wait before adding more."); return; }
      if (!api.canUpload()) { status("Open this editor on port 4174 to upload photos."); return; }
      const invalid = files.find((file) => !/\.(jpe?g|png|webp|heic|heif|gif)$/i.test(file.name) && !/^image\/(jpeg|png|webp|heic|heif|gif)$/i.test(file.type));
      if (invalid) { status(`${invalid.name} is not a supported photograph. Choose JPEG, PNG, WebP, HEIC, HEIF or GIF files.`); return; }
      const oversized = files.find((file) => file.size > 32 * 1024 * 1024);
      if (oversized) { status(`${oversized.name} is larger than 32 MB.`); return; }
      flush();
      const id = project().id, sectionIndex = Number($("uploadSection").value);
      uploading = true; render();
      $("projectPicker").disabled = true;
      let completed = 0;
      try {
        for (const file of files) {
          status(`Uploading ${completed + 1} of ${files.length} photographs…`);
          const query = new URLSearchParams({ project: id, section: String(sectionIndex), name: file.name });
          const response = await fetch(`__portfolio_editor/upload?${query}`, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Upload failed");
          const photo = result.photo; api.addSize(photo.src, photo.width, photo.height);
          change((c) => {
            c.uploads.push(photo);
            const section = c.sections[sectionIndex]; section.order.push(photo.src);
            section.rows.push([photo.src]);
            const bottom = Math.max(0, ...Object.values(section.frames).map((frame) => frame.y + frame.width * 1.5));
            section.frames[photo.src] = { span: 1, x: 5, y: bottom + 10, width: 45, rotation: 0 };
          });
          completed++;
        }
        status(`${completed} photograph${completed === 1 ? "" : "s"} uploaded · Save changes to add them to the site`);
      } catch (error) { status(`${completed ? `${completed} uploaded. ` : ""}Upload failed: ${error.message}`); }
      finally { uploading = false; $("projectPicker").disabled = false; render(); }
    }
    $("photoFiles").addEventListener("change", async (event) => {
      const files = [...event.target.files]; event.target.value = "";
      await uploadFiles(files);
    });
    // File drags are separate from the editor's existing photo-reordering drags.
    const isFileDrag = (event) => [...(event.dataTransfer?.types || [])].includes("Files");
    const isUploadTarget = (event) => Boolean(event.target.closest?.("#photoDropZone,#previewScroll"));
    function clearFileDrag() {
      fileDragDepth = 0;
      document.body.classList.remove("is-photo-file-drag");
      $("photoDropZone").classList.remove("is-file-drag");
    }
    document.addEventListener("dragenter", (event) => {
      if (!isFileDrag(event)) return;
      event.preventDefault(); fileDragDepth++;
      if (!uploading && api.canUpload()) {
        document.body.classList.add("is-photo-file-drag");
        $("photoDropZone").classList.add("is-file-drag");
      }
    });
    document.addEventListener("dragover", (event) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = isUploadTarget(event) && !uploading && api.canUpload() ? "copy" : "none";
    });
    document.addEventListener("dragleave", (event) => {
      if (isFileDrag(event) && --fileDragDepth <= 0) clearFileDrag();
    });
    document.addEventListener("drop", (event) => {
      if (!isFileDrag(event)) return;
      event.preventDefault(); clearFileDrag();
      if (isUploadTarget(event)) {
        if (!event.dataTransfer.files.length) { status("Drop individual photo files to upload them."); return; }
        void uploadFiles(event.dataTransfer.files);
      } else status("Drop your photos in the upload area or onto the preview.");
    });
    document.addEventListener("dragend", clearFileDrag);
    window.addEventListener("blur", clearFileDrag);

    $("textTarget").addEventListener("change", (event) => chooseText(event.target.value));
    $("textContent").addEventListener("input", () => { pending = true; api.controls(); status("Text edited · Apply text or Save changes"); });
    $("applyText").addEventListener("click", flush);
    const fields = [["textFont", "font", "string"], ["textSize", "size", "number"], ["textColor", "color", "string"],
      ["textBold", "bold", "check"], ["textItalic", "italic", "check"], ["textAlign", "align", "string"],
      ["textLineHeight", "lineHeight", "number"], ["textTracking", "tracking", "number"],
      ["textAnchor", "anchor", "string"], ["textX", "x", "number"], ["textY", "y", "number"], ["textWidth", "width", "number"]];
    fields.forEach(([id, key, type]) => $(id).addEventListener("change", (event) => {
      const value = type === "check" ? event.target.checked : type === "number" ? event.target.value === "" ? null : Number(event.target.value) : event.target.value;
      change((c) => { const text = styleFor(c); if (text) text[key] = value; }, "Text formatting updated · Save to apply");
    }));
    $("addTextBox").addEventListener("click", () => {
      flush(); const id = `text-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      target = `box:${id}`; $("textTools").open = true; api.clearSelection();
      change((c) => {
        c.textBoxes.push({ id, anchor: scene.classList.contains("opening-mode") ? "opening" : "gallery", content: "Your text", font: "Arial", size: 22,
          color: "#ffffff", bold: false, italic: false, align: "left", lineHeight: 1.3, tracking: 0, x: 5, y: 5, width: 40 });
      }, "Text box added · Drag it to position it");
    });
    $("removeTextBox").addEventListener("click", () => {
      if (!isBox()) return;
      const id = target.slice(4); pending = false; target = "title";
      change((c) => { c.textBoxes = c.textBoxes.filter((box) => box.id !== id); }, "Text box removed · Undo is available");
    });
    scene.addEventListener("click", (event) => {
      const box = event.target.closest(".portfolio-text-box"), text = event.target.closest("[data-text-target]");
      if (box) chooseText(`box:${box.dataset.textId}`);
      else if (text) chooseText(text.dataset.textTarget);
    });
    scene.addEventListener("pointerdown", (event) => {
      const element = event.target.closest(".portfolio-text-box"); if (!element || event.button !== 0) return;
      event.preventDefault();
      const id = element.dataset.textId;
      chooseText(`box:${id}`);
      const box = config().textBoxes.find((box) => box.id === id);
      gesture = { id: event.pointerId, element, box: L.clone(box), x: event.clientX, y: event.clientY,
        width: element.parentElement.parentElement.clientWidth, resize: event.target.classList.contains("text-resize-handle"), moved: false };
      element.setPointerCapture(event.pointerId);
    });
    scene.addEventListener("pointermove", (event) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const dx = (event.clientX - gesture.x) / gesture.width * 100, dy = (event.clientY - gesture.y) / gesture.width * 100;
      if (Math.abs(dx) + Math.abs(dy) < .2 && !gesture.moved) return;
      gesture.moved = true;
      const frame = { ...gesture.box };
      if (gesture.resize) frame.width = Math.max(5, Math.min(100, frame.width + dx));
      else { frame.x = Math.max(0, Math.min(95, frame.x + dx)); frame.y = Math.max(0, Math.min(2000, frame.y + dy)); }
      gesture.result = frame;
      Object.assign(gesture.element.style, { left: `${frame.x}%`, top: `${frame.y}cqw`, width: `${frame.width}%` });
      $("textX").value = Math.round(frame.x * 10) / 10; $("textY").value = Math.round(frame.y * 10) / 10; $("textWidth").value = frame.width;
    });
    function finish(event) {
      if (!gesture || gesture.id !== event.pointerId) return;
      const completed = gesture; gesture = null;
      if (completed.moved) change((c) => {
        const box = c.textBoxes.find((box) => box.id === completed.box.id);
        if (box) Object.assign(box, { x: completed.result.x, y: completed.result.y, width: completed.result.width });
      }, "Text box positioned · Save to apply");
    }
    scene.addEventListener("pointerup", finish); scene.addEventListener("pointercancel", finish);
    scene.addEventListener("keydown", (event) => {
      const element = event.target.closest(".portfolio-text-box"); if (!element || !event.key.startsWith("Arrow")) return;
      event.preventDefault(); const id = element.dataset.textId, amount = event.shiftKey ? 5 : 1;
      change((c) => {
        const box = c.textBoxes.find((box) => box.id === id);
        if (event.key === "ArrowLeft") box.x -= amount; if (event.key === "ArrowRight") box.x += amount;
        if (event.key === "ArrowUp") box.y -= amount; if (event.key === "ArrowDown") box.y += amount;
      });
      [...scene.querySelectorAll(".portfolio-text-box")].find((box) => box.dataset.textId === id)?.focus({ preventScroll: true });
    });
    return { render, flush, pending: () => pending };
  };
})();
