import * as THREE from '../vendor/three.module.min.js';

// One transparent WebGL surface follows the existing, accessible DOM circles.
// Their buttons, orbit calculation, hover scale, and slideshow remain authoritative.
const atlas = document.querySelector('#atlasView[data-optics="prismatic"]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const compact = matchMedia('(max-width: 760px)');
const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = vec2(uv.x, 1.0 - uv.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  precision highp float;
  uniform sampler2D uPhotoA;
  uniform sampler2D uPhotoB;
  uniform vec2 uAspect;
  uniform float uMix;
  uniform float uTime;
  uniform float uPhase;
  uniform float uHover;
  varying vec2 vUv;

  vec2 cover(vec2 uv, float aspect) {
    return (uv - .5) * vec2(min(1.0, 1.0 / aspect), min(1.0, aspect)) + .5;
  }
  vec3 photo(sampler2D image, vec2 uv, float aspect, vec2 dispersion) {
    uv = cover(uv, aspect);
    float blur = mix(.0038, .0015, uHover);
    vec3 col = texture2D(image, uv).rgb * .28;
    col += texture2D(image, uv + vec2(blur, 0.)).rgb * .13;
    col += texture2D(image, uv - vec2(blur, 0.)).rgb * .13;
    col += texture2D(image, uv + vec2(0., blur)).rgb * .13;
    col += texture2D(image, uv - vec2(0., blur)).rgb * .13;
    col += texture2D(image, uv + vec2(blur, blur)).rgb * .05;
    col += texture2D(image, uv - vec2(blur, blur)).rgb * .05;
    col += texture2D(image, uv + vec2(blur, -blur)).rgb * .05;
    col += texture2D(image, uv + vec2(-blur, blur)).rgb * .05;
    vec3 split = vec3(texture2D(image, uv + dispersion).r, col.g,
                      texture2D(image, uv - dispersion).b);
    return mix(col, split, .30);
  }
  // Radial stretching lives from .56R to 1.11R: 80% inside, 20% outside.
  // Average neighboring angles so individual rays melt into soft ribbons.
  vec3 tunnel(sampler2D image, float aspect, vec2 direction, float radius, float t) {
    vec3 color = vec3(0.);
    float total = 0.;
    for (int i = 0; i < 9; i++) {
      float f = float(i) / 8.;
      float turn = (f - .5) * .044;
      vec2 ray = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * direction;
      float pull = .53 + (radius - .56) * .38;
      pull += sin(float(i) * 2.4) * .028;
      pull += .002 * sin(t + f * 2.);
      vec2 uv = cover(.5 + ray * pull * .5, aspect);
      float weight = 1. - abs(f - .5) * .8;
      color += texture2D(image, uv).rgb * weight;
      total += weight;
    }
    return color / total;
  }
  void main() {
    // The quad includes a small transparent margin for the glass bloom.
    vec2 p = (vUv - .5) * 2.4;
    float r = length(p);
    float angle = atan(p.y, p.x);
    float t = uTime * .19 + uPhase;
    vec3 spectrum = .66 + .25 * cos(angle * 1.6 + t + vec3(0., 2.1, 4.2));
    if (r > 1.13) discard;
    vec3 trail = vec3(0.);
    if (r > .56) {
      vec2 direction = p / max(r, .001);
      trail = mix(tunnel(uPhotoA, uAspect.x, direction, r, t),
                  tunnel(uPhotoB, uAspect.y, direction, r, t), uMix);
    }
    float luminance = dot(trail, vec3(.2126, .7152, .0722));
    vec3 radiance = mix(trail, spectrum, .23);
    radiance = 1. - (1. - radiance) * (1. - spectrum * .16);
    float radianceAlpha = (.10 + .19 * smoothstep(.10, .75, luminance))
                        * smoothstep(.56, .94, r)
                        * (1. - smoothstep(.98, 1.11, r));
    if (r >= 1.) {
      gl_FragColor = vec4(radiance, radianceAlpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }

    float z = sqrt(max(0., 1. - r * r));
    vec3 normal = normalize(vec3(p, z));
    float fresnel = pow(1. - z, 2.2);
    // Restore the previous glass-lens distortion, keeping reflections smooth.
    vec2 lens = p * (.70 + .30 * z);
    vec2 uv = .5 + lens * .5;
    vec2 split = p * (.0015 + .009 * pow(r, 4.));
    vec3 a = photo(uPhotoA, uv, uAspect.x, split);
    vec3 b = photo(uPhotoB, uv, uAspect.y, split);
    vec3 image = mix(a, b, uMix);
    // Keep the original photograph's saturation; reserve color shifts for the rim.
    image = mix(image, vec3(.91, .94, 1.), .018);

    // Crystal-ball lighting: a champagne cap, cool curved bounce, and one
    // concentrated prismatic glare. No window pattern or shaded outline.
    vec3 capLight = normalize(vec3(-.22 + .025 * sin(t * .31), .79, .57));
    float cap = pow(max(0., dot(normal, capLight)), 8.);
    float capArc = exp(-pow((r - .86) / .115, 2.)) * smoothstep(.28, .72, p.y);
    vec3 sideLight = normalize(vec3(.89, .14 + .02 * cos(t * .29), .36));
    float coolBounce = pow(max(0., dot(normal, sideLight)), 20.);
    vec3 glareLight = normalize(vec3(-.83, .14 + .025 * sin(t * .27), .52));
    float glare = pow(max(0., dot(normal, glareLight)), 110.);
    vec3 redLight = normalize(glareLight + vec3(-.035, .018, 0.));
    vec3 blueLight = normalize(glareLight + vec3(.035, -.018, 0.));
    vec3 dispersionGlow = vec3(pow(max(0., dot(normal, redLight)), 62.),
                               pow(max(0., dot(normal, glareLight)), 78.),
                               pow(max(0., dot(normal, blueLight)), 62.));
    vec3 color = image;
    float tunnelEdge = smoothstep(.56, .96, r) * (.70 - .13 * uHover);
    vec3 prismaticTrail = mix(trail, spectrum, smoothstep(.65, 1., r) * .16);
    prismaticTrail = 1. - (1. - prismaticTrail) * (1. - spectrum * .045);
    color = mix(color, prismaticTrail, tunnelEdge);
    // Retain faint spectral color, without a shaded outer ring or inset rim.
    color = mix(color, spectrum, fresnel * .15);
    color = mix(color, vec3(1., .94, .82), min(.32, cap * .18 + capArc * .19));
    color = 1. - (1. - color) * (1. - vec3(.56, .77, 1.) * coolBounce * .23);
    color = 1. - (1. - color) * (1. - dispersionGlow * .48);
    color = mix(color, vec3(1.), glare * .88);

    float opacity = mix(.97 + .02 * uHover, .76, fresnel);
    opacity *= 1. - smoothstep(.94, 1., r);
    // The same light layer continues across the boundary, avoiding a hard rim.
    float alpha = opacity + radianceAlpha * (1. - opacity);
    color = (color * opacity + radiance * radianceAlpha * (1. - opacity)) / max(alpha, .001);
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

if (atlas) initialize();

function initialize() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    document.documentElement.dataset.glassState='fallback';
    console.warn('Glass previews unavailable; circular photographs remain visible.', error);
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xffffff, 0);
  renderer.domElement.className = 'photography-glass-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  atlas.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -10, 10);
  const geometry = new THREE.PlaneGeometry(1, 1);
  const records = new Map();
  const textures = new Map();
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blank.colorSpace = THREE.SRGBColorSpace;
  blank.needsUpdate = true;
  let width = 0, height = 0, frame = 0, lastPaint = 0, time = 0, previous = 0;
  let broken = false;

  function getTexture(image) {
    const source = image?.currentSrc || image?.src;
    if (!source || !image.complete || !image.naturalWidth) return null;
    if (textures.has(source)) return textures.get(source);
    const ratio = image.naturalWidth / image.naturalHeight;
    const size = compact.matches ? 512 : 800;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(ratio >= 1 ? size : size * ratio));
    canvas.height = Math.max(1, Math.round(ratio >= 1 ? size / ratio : size));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    const result = { texture, ratio };
    textures.set(source, result);
    return result;
  }

  function discover() {
    for (const button of atlas.querySelectorAll('.photo-circle')) {
      if (records.has(button)) continue;
      const wrap = button.querySelector('.circle-image-wrap');
      if (!wrap) continue;
      const uniforms = {
        uPhotoA: { value: blank }, uPhotoB: { value: blank },
        uAspect: { value: new THREE.Vector2(1, 1) }, uMix: { value: 0 },
        uTime: { value: 0 }, uPhase: { value: records.size * .91 }, uHover: { value: 0 },
      };
      const material = new THREE.ShaderMaterial({
        uniforms, vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = button.id === 'centerCover' ? 5 : 1;
      scene.add(mesh);
      records.set(button, { wrap, mesh, uniforms, sources: [], incoming: 0 });
    }
  }

  function resize() {
    width = atlas.clientWidth;
    height = atlas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.max(1, Math.min(devicePixelRatio || 1, compact.matches ? 1.25 : 1.7)));
    renderer.setSize(width, height, false);
    camera.left = 0; camera.right = width; camera.top = 0; camera.bottom = height;
    camera.updateProjectionMatrix();
    start();
  }

  function paint(now) {
    frame = 0;
    if (broken || atlas.hidden || document.hidden) return;
    const interval = compact.matches ? 1000 / 24 : 1000 / 40;
    if (!reduced.matches && now - lastPaint < interval) { start(); return; }
    const dt = previous ? Math.min((now - previous) / 1000, .1) : 1 / 40;
    previous = now; lastPaint = now;
    if (!reduced.matches) time += dt;
    discover();
    const origin = atlas.getBoundingClientRect();
    try {
      for (const [button, record] of records) {
        const { wrap, mesh, uniforms } = record;
        const images = [...wrap.querySelectorAll('img')];
        const sources = images.map(image => image.currentSrc || image.src);
        sources.forEach((source, index) => {
          if (source !== record.sources[index]) record.incoming = index;
        });
        record.sources = sources;
        const candidates = images.map(image => ({ image, texture: getTexture(image), opacity: Number(getComputedStyle(image).opacity) }))
          .filter(item => item.texture);
        if (!candidates.length) { mesh.visible = false; button.classList.remove('has-glass-preview'); continue; }
        mesh.visible = true;
        const first = candidates[0];
        const second = candidates[1] || first;
        uniforms.uPhotoA.value = first.texture.texture;
        uniforms.uPhotoB.value = second.texture.texture;
        uniforms.uAspect.value.set(first.texture.ratio, second.texture.ratio);
        // CSS opacity remains the slideshow's source of truth, including instant cuts.
        uniforms.uMix.value = candidates.length === 1 ? 0 : record.incoming === 0 ? 1 - first.opacity : second.opacity;
        uniforms.uTime.value = time;
        const hover = button.matches(':hover,:focus-visible') ? 1 : 0;
        uniforms.uHover.value += (hover - uniforms.uHover.value) * (1 - Math.exp(-8 * dt));
        const box = wrap.getBoundingClientRect();
        mesh.position.set(box.left - origin.left + box.width / 2, box.top - origin.top + box.height / 2, 0);
        mesh.scale.set(box.width * 1.2, box.height * 1.2, 1);
        mesh.renderOrder = button.id === 'centerCover' ? 5 : button.classList.contains('is-hovered') ? 7 : 1;
      }
      renderer.render(scene, camera);
      // Reveal only after a successful render; failed or lost GL keeps the DOM fallback.
      for (const [button, record] of records) button.classList.toggle('has-glass-preview', record.mesh.visible);
      if(records.size>=8&&[...records.keys()].every(button=>button.classList.contains('has-glass-preview')||[...button.querySelectorAll('img')].every(image=>image.complete)))document.documentElement.dataset.glassState='ready';
      trimTextures();
    } catch (error) {
      broken = true;
      for (const button of records.keys()) button.classList.remove('has-glass-preview');
      renderer.domElement.hidden = true;
      document.documentElement.dataset.glassState='fallback';
      console.warn('Glass previews returned to still photograph mode.', error);
      return;
    }
    if (!reduced.matches) start();
  }

  function trimTextures() {
    if (textures.size <= 22) return;
    const used = new Set();
    for (const { uniforms } of records.values()) { used.add(uniforms.uPhotoA.value); used.add(uniforms.uPhotoB.value); }
    for (const [source, entry] of textures) {
      if (!used.has(entry.texture)) { entry.texture.dispose(); textures.delete(source); }
      if (textures.size <= 18) break;
    }
  }
  function start() {
    if (!frame && !broken && !atlas.hidden && !document.hidden) frame = requestAnimationFrame(paint);
  }
  function stop() { cancelAnimationFrame(frame); frame = 0; previous = 0; }
  renderer.debug.onShaderError = () => { throw new Error('Glass shader could not compile.'); };
  new MutationObserver(() => { if (atlas.hidden) stop(); else { resize(); start(); } })
    .observe(atlas, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(start).observe(atlas.querySelector('#orbitDiagram'), {
    subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'class'],
  });
  atlas.addEventListener('load', start, true);
  atlas.addEventListener('pointerover', start, { passive: true });
  atlas.addEventListener('focusin', start);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  reduced.addEventListener('change', start);
  window.addEventListener('resize', resize, { passive: true });
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault(); broken = true; stop();
    for (const button of records.keys()) button.classList.remove('has-glass-preview');
    renderer.domElement.hidden = true;
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    broken = false; renderer.domElement.hidden = false; resize();
  });
  resize();
}
