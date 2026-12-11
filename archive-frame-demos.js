(() => {
  "use strict";

  const viewport = document.querySelector("#archiveViewport");
  const content = document.querySelector("#sheetContent");
  const themeLabel = document.querySelector("#themeLabel");
  const footLeft = document.querySelector("#sheetFootLeft");
  const fileNumber = document.querySelector("#fileNumber");
  const themeNames = { white: "PAPER ON PAPER", beige: "WHITE ON BEIGE", folio: "STACKED SHEETS", detached: "TABS ABOVE THE PAGE" };
  const pageNames = { home: "HOME", photography: "PHOTOGRAPHY", videography: "VIDEOGRAPHY", graphic: "GRAPHIC DESIGN" };
  const pageNumbers = { home: "00", photography: "01", videography: "02", graphic: "03" };

  const photoIndex = ["War, 2026", "Dreamcore", "Analog", "Botanic Gardens", "Australia", "Kidcore", "No. 190", "Luna Luna"];
  const filmIndex = ["Surveillance", "Bad Film", "White Christmas", "Roaming", "Kinoeyes", "Loading", "Escape"];
  const indexMarkup = (items, active) => `<aside class="scene-index"><p>INDEX / SELECTED WORK</p>${items.map((item, index) => `<span class="${index === active ? "is-current" : ""}"><em>${String(index + 1).padStart(2, "0")}</em>${item}</span>`).join("")}</aside>`;

  function scene(page) {
    if (page === "home") {
      return `<div class="scene-home"><div class="home-orbit home-orbit--one"></div><div class="home-orbit home-orbit--two"></div><p class="scene-kicker">CATHY ZHANG / MEDIA PORTFOLIO</p><h2>Between image<br />and motion<span>.</span></h2><div class="home-bottom"><p>A collection of photography, moving image, and graphic design.</p><p>THREE DISCIPLINES<br />ONE PORTFOLIO</p></div><div class="home-plates"><div><img src="assets/photography/projects/botanic-gardens/cover.jpg" alt="Botanic Gardens project" /><span>01 / PHOTOGRAPHY</span></div><div><img src="assets/videography/surveillance/poster.jpg" alt="Surveillance project" /><span>02 / VIDEOGRAPHY</span></div><div><img src="assets/zine/cover.jpg" alt="Picasso zine" /><span>03 / GRAPHIC DESIGN</span></div></div></div>`;
    }
    if (page === "videography") {
      return `<div class="scene-video"><div class="video-orbit"></div><img class="video-frame video-frame--left" src="assets/videography/roaming/cover.jpg" alt="" /><img class="video-frame video-frame--center" src="assets/videography/surveillance/poster.jpg" alt="Surveillance film still" /><img class="video-frame video-frame--right" src="assets/videography/bad-film/cover.jpg" alt="" /><div class="scene-caption"><span>01 / FICTIONAL SHORT FILM</span><h2>Surveillance<span>.</span></h2></div>${indexMarkup(filmIndex, 0)}</div>`;
    }
    if (page === "graphic") {
      return `<div class="scene-graphic"><div class="graphic-rule"></div><img class="graphic-fragment graphic-fragment--one" src="assets/graphic-design/fragment-top-left.png" alt="" /><img class="graphic-fragment graphic-fragment--two" src="assets/graphic-design/fragment-top-right.png" alt="" /><img class="graphic-fragment graphic-fragment--three" src="assets/graphic-design/fragment-bottom-left.png" alt="" /><div class="graphic-copy"><span>03 / ZINE / 2020</span><h2>5 Eras of<br />Pablo Picasso<span>.</span></h2><p>An illustrated book that unfolds through five periods.</p></div><div class="graphic-book"><img src="assets/zine/cover.jpg" alt="Pablo Picasso zine cover" /></div><p class="graphic-instruction">TURN THE PAGES <b>↗</b></p></div>`;
    }
    return `<div class="scene-photo"><div class="photo-axis photo-axis--horizontal"></div><div class="photo-axis photo-axis--vertical"></div><div class="photo-orbit photo-orbit--outer"></div><div class="photo-orbit photo-orbit--middle"></div><div class="photo-orbit photo-orbit--inner"></div><img class="photo-cover" src="assets/photography/projects/botanic-gardens/cover.jpg" alt="Botanic Gardens project" /><img class="photo-satellite photo-satellite--one" src="assets/photography/projects/war-2026/cover.jpg" alt="" /><img class="photo-satellite photo-satellite--two" src="assets/photography/projects/dreamcore-georgia/cover.jpg" alt="" /><img class="photo-satellite photo-satellite--three" src="assets/photography/projects/luna-luna/cover.jpg" alt="" /><img class="photo-satellite photo-satellite--four" src="assets/photography/projects/kidcore-belfast/cover.jpg" alt="" /><div class="scene-caption"><span>04 / PHOTOGRAPHY SERIES</span><h2>Botanic<br />Gardens<span>.</span></h2><p>Kew Garden · Shanghai Botanic Garden</p></div>${indexMarkup(photoIndex, 3)}</div>`;
  }

  function selectTheme(theme) {
    viewport.className = `archive-viewport theme-${theme}`;
    themeLabel.textContent = themeNames[theme];
    document.querySelectorAll("[data-theme]").forEach((button) => {
      const selected = button.dataset.theme === theme;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }

  function selectPage(page) {
    content.innerHTML = scene(page);
    footLeft.textContent = `PLATE ${pageNumbers[page]} / ${pageNames[page]}`;
    fileNumber.textContent = pageNumbers[page];
    document.querySelectorAll("[data-page]").forEach((button) => {
      const selected = button.dataset.page === page;
      button.classList.toggle("is-active", selected);
      if (selected) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }

  document.querySelectorAll("[data-theme]").forEach((button) => button.addEventListener("click", () => selectTheme(button.dataset.theme)));
  document.querySelectorAll("[data-page]").forEach((button) => button.addEventListener("click", () => selectPage(button.dataset.page)));
  selectPage("photography");
})();
