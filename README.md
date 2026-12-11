# Cathy Zhang Portfolio

See [Portfolio versions and file names](PORTFOLIO-VERSIONS.md) to distinguish the original portfolio and Alt 1. The alternate pages use explicit `alt/alt-*.html` names.

The public site is https://JiaXiZhang24.github.io/MediaPortfolio/.
`index.html` opens the current continuous portfolio at `alt/alt-home.html`, preserving query parameters and section links. The previous homepage remains at `original-home.html`.

GitHub Pages publishes the root of the `main` branch. Commit and push changes in this folder to update the site; verify the Pages deployment before sharing. The static public site does not need the local preview server running. Keep private source media and recovery ZIPs outside this repository.

The December 11 version includes the loading percentage screen, saved photography layouts, short films, two full-color floating design carousels, research and internships, and About.

## Included

- More deeply concave 3D cover gallery using all 28 supplied images
- Stationary-center camera with pan, tilt, diagonal movement, and inertia
- Fine, medium-density camera-aware 3D rain with an upward-looking vanishing perspective and projected floor ripples
- Black-and-white covers that reveal their original color on hover
- Responsive desktop and mobile layouts
- Reduced-motion support
- Camera-facing serif title and future section labels floating 2,200px in front of the curved image surface

## Graphic Design

The **Graphic Design** navigation item now links to `graphic-design.html`.

- Layout translated from the supplied Figma frame
- Local copies of the exact Figma collage fragments
- Three.js Picasso zine with a portrait cover and eight interior spreads
- Curved, shaded page turns in both directions
- Correct front/back texture mapping from the supplied two-page spread files
- Click, keyboard-arrow, touch, and interactive-mode controls
- Responsive framing and reduced-motion support

## Photography

Open `photography.html` for the orbit manuscript photography portfolio.

- Eight photography projects orbit on oval diagram lines at gentle, different speeds.
- Select a small cover or index entry to place that project in the large center circle; click the center to open its gallery.
- Galleries contain all supplied photographs. Botanic Gardens has separate Kew Garden and Shanghai Botanic Garden sections.
- Project years are currently blank in `photography-data.json`; add them there when confirmed.
- Gallery photos open in a full-size viewer, and the page supports keyboard navigation and reduced motion.

## Web performance (December 11)

The continuous home loads each section when viewed. Direct section links defer the home WebGL download. The home animation reveals its first seven cards, then loads the remaining 21 with three background requests at a time.

The design rows use nearby WebP previews and preserve full-size originals for enlargement. Graphic Design opens on the Picasso zine; the Posters arrow opens the two design rows. Poster previews remain deferred until those rows are opened. The puzzle pieces use pre-rendered, lossless dithered assets from their first paint, with responsive ink sizes and original transparency. Photography retains its original glass lenses and optical rims. In the continuous home, the section waits for the first completed glass render so it does not switch treatments after appearing. About uses smaller display copies; photo galleries and saved layouts keep their original media and stable IDs.

`preservation/optimize_web_previews.py` in the parent workspace rebuilds the display copies without replacing originals. The `.min.js` Three.js files are generated from the existing vendored revision 180 using esbuild 0.28.2 (`--minify --legal-comments=eof`; ESM for core/module). The minified module imports `three.core.min.js`. Original library files remain intact.

`preservation/build_fragment_dither.py` in the parent workspace rebuilds the static puzzle assets from the preserved original PNGs. Runtime dithering is no longer needed by the Alt 1 zine. Saved Glass Ball Orbit code and media remain separate and preserved.
