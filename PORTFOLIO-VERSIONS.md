# Portfolio versions and file names

## Published entry point (2026-12-11)

The GitHub Pages domain https://JiaXiZhang24.github.io/MediaPortfolio/ opens the current continuous Alt 1 portfolio. Root `index.html` redirects to `alt/alt-home.html` and preserves queries and hashes. The prior root homepage is preserved as `original-home.html`; all saved layouts and alternate assets remain available.


## Main portfolio (top-level pages)

The main pages are at the portfolio folder's top level. On 2026-11-02, **Videography** and **Graphic Design** were replaced with the Alt 1 designs and their tabs now start with **[MAIN]**. Home and Photography keep their original designs. Navigation on these main pages stays within the top-level site.

| Page | File |
| --- | --- |
| Home | `index.html` |
| Photography | `photography.html` |
| Videography | `videography.html` |
| Graphic Design | `graphic-design.html` |

The published GitHub website is a separate deployed snapshot. If an animation or design is referenced by a published URL, inspect that published source instead of assuming it matches the local original files.

The replaced original videography and graphic design HTML files are backed up outside the served website in `../backups/original-pages-before-alt1-20261102/`.

## Saved photography design: Glass Ball Orbit

Open `photography-glass-ball-orbit.html` for the saved glass-ball orbit design. Its browser tab starts with **[SAVED]**. Preview: `http://127.0.0.1:4173/photography-glass-ball-orbit.html`.

Its optical effect and typography are saved in `alt/photography-glass-ball-orbit.js` and `alt/photography-glass-ball-orbit.css`. They are separate from the Alt 1 working files, so future changes to `alt/photography-glass.js` or `alt/photography-prismatic.css` do not change this saved effect. General portfolio code, photographs, and saved editor layouts remain shared; the HTML belongs with the portfolio folder and is not a single-file asset bundle.

## First alternate portfolio

Edit these files for **Alt 1**. Their browser tabs start with **[ALT 1]**. These are the pages currently being designed.

| Page | File | Local editor-server address |
| --- | --- | --- |
| Home | `alt/alt-home.html` | `http://127.0.0.1:4174/alt/alt-home.html` |
| Photography | `alt/alt-photography.html` | `http://127.0.0.1:4174/alt/alt-photography.html` |
| Videography | `alt/alt-videography.html` | `http://127.0.0.1:4174/alt/alt-videography.html` |
| Graphic Design | `alt/alt-graphic-design.html` | `http://127.0.0.1:4174/alt/alt-graphic-design.html` |
| Photography editor | `alt/photography-editor.html` | `http://127.0.0.1:4174/alt/photography-editor.html` |

The editor's tab starts with **[ALT 1 EDITOR]**. The same portfolio pages can be previewed on port 4173 while that server is running. Direct editing and photo uploads require the editor server on port 4174.

The old Alt 1 names (`alt/index.html`, `alt/photography.html`, `alt/videography.html`, `alt/graphic-design.html`) are redirect files for existing bookmarks. Edit the explicitly named `alt-*.html` files, not those redirects. Redirects preserve project query parameters and section hashes.

Alt 1 layout styles are in `alt/alt.css`, `alt/home.css`, `alt/navigation.css`, and `alt/graphic-design.css`. Photography styles, editor code, and saved layouts are also in `alt/`. Some rendering scripts, assets, and data are shared with the original portfolio. Apply version-specific behaviour through the page's version setting rather than changing the other version accidentally.

### Continuous Alt 1 home (2026-11-03)

`alt/alt-home.html` now scrolls through Home → Photography → Videography → Graphic Design under one sticky navigation bar. Navigation links jump to their sections. Flying home cards open their matching project using the filename map in `alt/home-card-links.js`: photos select their central orbit preview, films select their orbit card without opening the viewer, and the two zine cards jump to the Picasso book. Photo preview links support `alt/alt-home.html?photo=dreamcore-georgia#photography`. Film preview links also support `alt/alt-home.html?film=loading#videography` (replace `loading` with the film ID). Opening a photography project goes to its complete standalone exhibition; film dialogs and the book remain interactive within the home page.

`alt/home-continuous.js` loads the current canonical section HTML into isolated section documents, so later changes to their shared designs and assets appear when the home page is refreshed. It removes the videography dither canvases only from the home copy before the film script starts; `alt/alt-videography.html` remains unchanged. `alt/home-section-bridge.js` handles scrolling, dialogs and pauses offscreen animation. Home scrolling styles are in `alt/home-continuous.css`; section-only adjustments are in `alt/home-section.css`.

The home before this change is backed up in `../backups/alt1-home-before-continuous-20261103/`.

## Quick check before changing a page

Check the URL, browser tab label, and `data-portfolio-version` in the HTML. For Alt 1 use the `alt/alt-*.html` paths above. Visual navigation labels remain Home, Photography, Videography, and Graphic Design.

## Photography opening layout

The title spacing and initial photo peek are saved in `alt/photography-opening.css`. Both `alt/alt-photography.html` and `alt/photography-editor.html` load that stylesheet, so these defaults persist on refresh and apply to every project. The editor also remembers Gallery versus Opening view when its tab is refreshed. Photo arrangement and text content are saved separately through Save changes.

Photography titles and both project indexes use dated titles and newest-first order: Checkpoint (2026), Tai Yuan Road (2025), a dream (2025), Australia (2025), Botanic Gardens (2024), Kidcore (2024), Luna Luna (2024), with Analog Photography (2022–present) last. Default selection remains Botanic Gardens.
