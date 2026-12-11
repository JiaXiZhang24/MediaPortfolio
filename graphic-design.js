(function () {
  "use strict";

  const stage = document.querySelector("#bookStage");
  const canvas = document.querySelector("#bookCanvas");
  const publishedBookAnimation = stage.dataset.bookAnimation === "published";
  const nextButton = document.querySelector("#nextPage");
  const previousButton = document.querySelector("#previousPage");
  const status = document.querySelector("#pageStatus");
  const fallback = document.querySelector(".book-fallback");

  if (!window.THREE) {
    status.textContent = "The 3D book could not start";
    return;
  }

  const THREE = window.THREE;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fragmentContainer = document.querySelector(".zine-experience");
  const fragmentMotion = Array.from(document.querySelectorAll(".fragment"), (element) => {
    const styles = getComputedStyle(element);
    const baseRotation = parseFloat(styles.getPropertyValue("--base-rotation")) || 0;
    const angle = Math.random() * Math.PI * 2;

    return {
      element,
      x: 0,
      y: 0,
      angle,
      targetAngle: angle,
      speed: 4 + Math.random() * 4,
      impulseX: 0,
      impulseY: 0,
      rotation: 0,
      spin: (Math.random() - 0.5) * 0.28,
      baseRotation,
      shape: [{x:-0.5,y:-0.5},{x:0.5,y:-0.5},{x:0.5,y:0.5},{x:-0.5,y:0.5}],
      layout: null,
    };
  });
  let previousFragmentTime = 0;
  let pointerWasDragged = false;
  let pendingClose = false;
  const backgroundDrag = {
    active: false,
    pointerId: null,
    x: 0,
    y: 0,
    velocityX: 0,
    velocityY: 0,
    previousTime: 0,
    startX: 0,
    startY: 0,
  };
  const spreads = [
    { src: "assets/zine/content.jpg", label: "Content · pages 0–1" },
    { src: "assets/zine/02-03.jpg", label: "The Blue Era · pages 2–3" },
    { src: "assets/zine/04-05.jpg", label: "The Rose Period · pages 4–5" },
    { src: "assets/zine/06-07.jpg", label: "Acrobat and Young Harlequin · pages 6–7" },
    { src: "assets/zine/08-09.jpg", label: "African Period · pages 8–9" },
    { src: "assets/zine/10-11.jpg", label: "Cubism · pages 10–11" },
    { src: "assets/zine/12-13.jpg", label: "Cubist works · pages 12–13" },
    { src: "assets/zine/14-15.jpg", label: "Surrealism · pages 14–15" },
  ];

  const PAGE_HEIGHT = 7;
  const PAGE_WIDTH = PAGE_HEIGHT * (1200 / 1697);
  const PAGE_SEGMENTS = 34;
  const TURN_DURATION = reducedMotion ? 1 : 920;
  const PAPER_COLOR = 0xf8f6ec;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
  } catch (error) {
    console.error("WebGL could not start.", error);
    status.textContent = "The 3D book could not start";
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 100);
  let fittedCameraZ = 20;
  const book = new THREE.Group();
  book.rotation.set(-0.075, -0.035, 0);
  book.position.x = -PAGE_WIDTH / 2;
  scene.add(book);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xc8c1b1, 1.25));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
  keyLight.position.set(-4, 7, 10);
  keyLight.castShadow = true;
  scene.add(keyLight);

  const pageGeometry = new THREE.PlaneGeometry(PAGE_WIDTH, PAGE_HEIGHT, 1, 1);
  const paperMaterial = () => new THREE.MeshBasicMaterial({ color: PAPER_COLOR });
  const leftPage = new THREE.Mesh(pageGeometry, paperMaterial());
  const rightPage = new THREE.Mesh(pageGeometry, paperMaterial());
  // Meet precisely at the spine. The former offset exposed the page block
  // between the two halves and made the center look like two parallel lines.
  leftPage.position.set(-PAGE_WIDTH / 2, 0, 0.04);
  rightPage.position.set(PAGE_WIDTH / 2, 0, 0.04);
  leftPage.visible = false;
  rightPage.visible = false;
  book.add(leftPage, rightPage);

  const pageBlock = new THREE.Mesh(
    new THREE.BoxGeometry(PAGE_WIDTH * 2 + 0.08, PAGE_HEIGHT + 0.07, 0.15),
    new THREE.MeshStandardMaterial({
      color: 0xe9e4d6,
      roughness: 0.97,
      metalness: 0,
    })
  );
  pageBlock.position.set(PAGE_WIDTH / 2, 0, -0.055);
  pageBlock.scale.x = 0.5;
  pageBlock.castShadow = true;
  pageBlock.receiveShadow = true;
  book.add(pageBlock);

  const cover = new THREE.Mesh(pageGeometry, paperMaterial());
  cover.position.set(PAGE_WIDTH / 2, 0, 0.11);
  cover.castShadow = true;
  book.add(cover);

  const textureLoader = new THREE.TextureLoader();
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  let coverTexture = null;
  let spreadTextures = [];
  let spreadIndex = -1;
  let pagesReady = false;
  const interactive = true;
  let turn = null;
  let targetTiltX = -0.075;
  let targetTiltY = -0.035;
  let targetBookX = -PAGE_WIDTH / 2;
  const bookRaycaster = new THREE.Raycaster();
  const bookPointer = new THREE.Vector2();

  function prepareTexture(texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(maxAnisotropy, 8);
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
  }

  function loadTexture(src) {
    if(document.documentElement.dataset.homeSection==='graphic-design')src=src.replace('assets/zine/','assets/zine/previews/').replace(/\.jpg$/i,'.webp');
    return new Promise((resolve, reject) => {
      textureLoader.load(
        src,
        (texture) => resolve(prepareTexture(texture)),
        undefined,
        reject
      );
    });
  }

  function cropTexture(source, side, mirrored) {
    const texture = source.clone();
    texture.image = source.image;
    texture.repeat.set(mirrored ? -0.5 : 0.5, 1);
    if (side === "left") texture.offset.set(mirrored ? 0.5 : 0, 0);
    else texture.offset.set(mirrored ? 1 : 0.5, 0);
    texture.needsUpdate = true;
    return texture;
  }

  function setPageTexture(mesh, texture) {
    if (mesh.material.map && mesh.material.map !== texture) {
      mesh.material.map.dispose();
    }
    mesh.material.map = texture || null;
    mesh.material.color.set(texture ? 0xffffff : PAPER_COLOR);
    mesh.material.needsUpdate = true;
  }

  function showSpread(leftIndex, rightIndex) {
    setPageTexture(
      leftPage,
      leftIndex >= 0 ? cropTexture(spreadTextures[leftIndex], "left", false) : null
    );
    setPageTexture(
      rightPage,
      rightIndex >= 0 ? cropTexture(spreadTextures[rightIndex], "right", false) : null
    );
  }

  function setClosed() {
    spreadIndex = -1;
    leftPage.visible = false;
    rightPage.visible = false;
    cover.visible = true;
    pageBlock.scale.x = 0.5;
    pageBlock.position.x = PAGE_WIDTH / 2;
    targetBookX = -PAGE_WIDTH / 2;
    setPageTexture(cover, coverTexture);
    updateControls();
  }

  function setOpen(index) {
    spreadIndex = index;
    cover.visible = false;
    leftPage.visible = true;
    rightPage.visible = true;
    pageBlock.scale.x = 1;
    pageBlock.position.x = 0;
    targetBookX = 0;
    showSpread(index, index);
    updateControls();
  }

  function updateControls() {
    const turning = Boolean(turn);
    status.textContent = !pagesReady && spreadIndex < 0
      ? "Loading pages…"
      : spreadIndex < 0
        ? "Cover"
        : spreads[spreadIndex].label;
    previousButton.disabled = !interactive || turning || spreadIndex < 0 || !pagesReady;
    nextButton.disabled = !interactive || turning || !pagesReady;
    stage.classList.toggle("is-turning", turning);
  }

  function createTurningSheet(origin, frontTexture, backTexture) {
    const geometry = new THREE.PlaneGeometry(
      PAGE_WIDTH,
      PAGE_HEIGHT,
      PAGE_SEGMENTS,
      2
    );
    geometry.translate(PAGE_WIDTH / 2, 0, 0);
    geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);

    const position = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const baseY = new Float32Array(position.count);
    for (let index = 0; index < position.count; index += 1) {
      baseY[index] = position.getY(index);
    }

    const material = new THREE.MeshBasicMaterial({
      map: frontTexture,
      color: frontTexture ? 0xffffff : PAPER_COLOR,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.z = 0.13;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    book.add(mesh);

    return {
      origin,
      frontTexture,
      backTexture,
      showingBack: false,
      geometry,
      position,
      uv,
      baseY,
      material,
      mesh,
    };
  }

  function deformTurningSheet(sheet, progress) {
    const eased = progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;
    const angle = sheet.origin === "right"
      ? Math.PI * eased
      : Math.PI * (1 - eased);
    const lift = Math.sin(Math.PI * progress);

    for (let index = 0; index < sheet.position.count; index += 1) {
      const u = sheet.uv.getX(index);
      const distance = u * PAGE_WIDTH;
      const curve = Math.sin(Math.PI * u) * lift;
      const edgeCurl = Math.sin(Math.PI * u * 0.92) * lift;
      const x = distance * Math.cos(angle) + (sheet.origin === "right" ? -1 : 1) * curve * 0.11;
      const z = distance * Math.sin(angle) + edgeCurl * 0.44;
      const y = sheet.baseY[index] + Math.sin(Math.PI * u) * lift * 0.035;
      sheet.position.setXYZ(index, x, y, z);
    }

    sheet.position.needsUpdate = true;
    sheet.geometry.computeVertexNormals();
    sheet.geometry.computeBoundingSphere();

    const shouldShowBack = progress >= 0.5;
    if (shouldShowBack !== sheet.showingBack) {
      sheet.showingBack = shouldShowBack;
      sheet.material.map = shouldShowBack ? sheet.backTexture : sheet.frontTexture;
      sheet.material.color.set(sheet.material.map ? 0xffffff : PAPER_COLOR);
      sheet.material.needsUpdate = true;
    }
  }

  function removeTurningSheet() {
    if (!turn) return;
    book.remove(turn.sheet.mesh);
    turn.sheet.geometry.dispose();
    turn.sheet.material.dispose();
  }

  function beginTurn(config) {
    if (!interactive || turn || !pagesReady) return;
    turn = {
      ...config,
      startedAt: performance.now(),
    };
    updateControls();
  }

  function turnForward() {
    if (!interactive || turn || !pagesReady) return;

    if (spreadIndex < 0) {
      cover.visible = false;
      leftPage.visible = false;
      rightPage.visible = true;
      targetBookX = 0;
      showSpread(-1, 0);
      beginTurn({
        kind: "open-cover",
        targetIndex: 0,
        sheet: createTurningSheet(
          "right",
          coverTexture,
          cropTexture(spreadTextures[0], "left", true)
        ),
      });
      return;
    }

    if (spreadIndex === spreads.length - 1) {
      closeBook();
      return;
    }

    const nextIndex = spreadIndex + 1;
    // The next right page sits beneath the moving current right page.
    showSpread(spreadIndex, nextIndex);
    beginTurn({
      kind: "forward",
      targetIndex: nextIndex,
      sheet: createTurningSheet(
        "right",
        cropTexture(spreadTextures[spreadIndex], "right", false),
        cropTexture(spreadTextures[nextIndex], "left", true)
      ),
    });
  }

  function turnBackward() {
    if (!interactive || turn || !pagesReady || spreadIndex < 0) return;

    if (spreadIndex === 0) {
      closeBook();
      return;
    }

    const previousIndex = spreadIndex - 1;
    // The previous left page sits beneath the moving current left page.
    showSpread(previousIndex, spreadIndex);
    beginTurn({
      kind: "backward",
      targetIndex: previousIndex,
      sheet: createTurningSheet(
        "left",
        cropTexture(spreadTextures[spreadIndex], "left", true),
        cropTexture(spreadTextures[previousIndex], "right", false)
      ),
    });
  }

  function closeBook() {
    if (turn) {
      if (turn.kind !== "close-cover") pendingClose = true;
      return;
    }
    if (!pagesReady || spreadIndex < 0) return;
    targetBookX = -PAGE_WIDTH / 2;
    leftPage.visible = false;
    pageBlock.scale.x = 0.5;
    pageBlock.position.x = PAGE_WIDTH / 2;
    beginTurn({kind: "close-cover", targetIndex: -1,
      sheet: createTurningSheet("left", cropTexture(spreadTextures[spreadIndex], "left", true), coverTexture)});
  }

  function hitBook(event) {
    const rect = (publishedBookAnimation ? canvas : stage).getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return false;
    bookPointer.set((event.clientX - rect.left) / rect.width * 2 - 1,
      1 - (event.clientY - rect.top) / rect.height * 2);
    bookRaycaster.setFromCamera(bookPointer, camera);
    return bookRaycaster.intersectObjects(book.children.filter(mesh => mesh.visible && mesh.isMesh), false).length > 0;
  }

  function finishTurn() {
    const completed = turn;
    removeTurningSheet();
    turn = null;
    if (completed.targetIndex < 0) setClosed();
    else setOpen(completed.targetIndex);
    if (pendingClose) { pendingClose = false; closeBook(); }
  }

  function animateTurn(time) {
    if (!turn) { camera.position.z = fittedCameraZ; return; }
    const progress = Math.min(1, (time - turn.startedAt) / TURN_DURATION);
    deformTurningSheet(turn.sheet, progress);
    const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
    if (!publishedBookAnimation) {
      camera.position.z = fittedCameraZ + PAGE_WIDTH * Math.sin(Math.PI * eased)
        + 0.44 * Math.sin(Math.PI * progress);
      if (turn.kind === "close-cover") book.position.x = -PAGE_WIDTH / 2 * eased;
      if (turn.kind === "open-cover") book.position.x = -PAGE_WIDTH / 2 * (1 - eased);
    }
    // The published book keeps its perspective camera still: only the sheet lifts.
    if (progress >= 1) finishTurn();
  }

  function fitPublishedBookToViewport(baseDistance, width, height) {
    const bounds = stage.getBoundingClientRect();
    const headerBottom = document.querySelector(".site-header")?.getBoundingClientRect().bottom || 0;
    const centerX = bounds.left + width / 2, centerY = bounds.top + height / 2;
    const room = { left: Math.max(16, centerX - 16), right: Math.max(16, window.innerWidth - centerX - 16),
      top: Math.max(16, centerY - headerBottom - 16), bottom: Math.max(16, window.innerHeight - centerY - 16) };
    const pixelsPerUnit = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const point = new THREE.Vector3(), rotation = new THREE.Euler();
    let requiredDistance = 0;
    // Fit the entire motion once on resize, rather than zooming during a turn.
    for (const tiltX of [-0.14, -0.075, 0.025]) for (const tiltY of [-0.09, 0, 0.09]) {
      rotation.set(tiltX, tiltY, 0);
      for (let step = 0; step <= 32; step++) {
        const progress = step / 32, lift = Math.sin(Math.PI * progress);
        const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
        for (const origin of ["left", "right"]) {
          const angle = Math.PI * (origin === "right" ? eased : 1 - eased);
          for (let column = 0; column <= PAGE_SEGMENTS; column++) {
            const u = column / PAGE_SEGMENTS, curve = Math.sin(Math.PI * u) * lift;
            for (const edge of [-PAGE_HEIGHT / 2, PAGE_HEIGHT / 2]) {
              point.set(u * PAGE_WIDTH * Math.cos(angle) + (origin === "right" ? -1 : 1) * curve * 0.11,
                edge + curve * 0.035, u * PAGE_WIDTH * Math.sin(angle) + Math.sin(Math.PI * u * 0.92) * lift * 0.44 + 0.13);
              point.applyEuler(rotation);
              for (const shift of [-PAGE_WIDTH / 2, 0]) {
                const x = point.x + shift, y = point.y - 0.15;
                requiredDistance = Math.max(requiredDistance, point.z + pixelsPerUnit * Math.max(
                  x >= 0 ? x / room.right : -x / room.left,
                  y >= 0 ? y / room.top : -y / room.bottom));
              }
            }
          }
        }
      }
    }
    return Math.max(baseDistance, requiredDistance * 1.01);
  }

  function resize() {
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    camera.aspect = width / height;
    if (publishedBookAnimation) {
      // Draw beyond the layout stage while preserving its exact projection and scale.
      // This removes the canvas edge that used to cut off the lifted/closing sheet.
      const bounds = stage.getBoundingClientRect();
      const headerBottom = document.querySelector(".site-header")?.getBoundingClientRect().bottom || 0;
      const left = Math.max(0, bounds.left);
      const right = Math.max(0, window.innerWidth - bounds.left - width);
      const top = Math.max(0, bounds.top - headerBottom);
      const bottom = Math.max(0, window.innerHeight - bounds.top - height);
      const drawWidth = width + left + right, drawHeight = height + top + bottom;
      const maxSize = renderer.capabilities.maxTextureSize;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, maxSize / drawWidth, maxSize / drawHeight));
      renderer.setSize(drawWidth, drawHeight, false);
      Object.assign(canvas.style, { position: "absolute", left: `${-left}px`, top: `${-top}px`,
        width: `${drawWidth}px`, height: `${drawHeight}px`, maxWidth: "none" });
      camera.setViewOffset(width, height, -left, -top, drawWidth, drawHeight);
    } else {
      renderer.setSize(width, height, false);
    }

    const openWidth = PAGE_WIDTH * 2;
    const verticalDistance = PAGE_HEIGHT
      / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const horizontalFov = 2 * Math.atan(
      Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect
    );
    const horizontalDistance = openWidth / (2 * Math.tan(horizontalFov / 2));
    fittedCameraZ = Math.max(verticalDistance * 1.18, horizontalDistance * 1.16);
    if (publishedBookAnimation) fittedCameraZ = fitPublishedBookToViewport(fittedCameraZ, width, height);
    camera.position.set(0, 0.15, fittedCameraZ);
    camera.updateProjectionMatrix();
    resizeFragments();
  }

  function shortestAngle(from, to) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }

  function getFragmentBounds(motion) {
    const width = motion.element.offsetWidth, height = motion.element.offsetHeight;
    const rotation = THREE.MathUtils.degToRad(motion.baseRotation + motion.rotation);
    const cosine = Math.cos(rotation), sine = Math.sin(rotation);
    const centerX = motion.element.offsetLeft + width / 2 + motion.x;
    const centerY = motion.element.offsetTop + height / 2 + motion.y;
    const polygon = motion.shape.map(point => ({
      x: centerX + point.x * width * cosine - point.y * height * sine,
      y: centerY + point.x * width * sine + point.y * height * cosine,
    }));
    const left = Math.min(...polygon.map(point => point.x)), right = Math.max(...polygon.map(point => point.x));
    const top = Math.min(...polygon.map(point => point.y)), bottom = Math.max(...polygon.map(point => point.y));
    return {left,right,top,bottom,centerX:(left+right)/2,centerY:(top+bottom)/2,polygon,
      cosine,sine,width,height,imageCenterX:centerX,imageCenterY:centerY};
  }

  function setMotionVelocity(motion, vx, vy) {
    motion.speed = Math.min(45, Math.hypot(vx, vy));
    motion.angle = motion.targetAngle = Math.atan2(vy, vx);
    motion.impulseX = motion.impulseY = 0;
  }

  function confineFragment(motion) {
    const bounds = getFragmentBounds(motion);
    let vx = Math.cos(motion.angle) * motion.speed + motion.impulseX;
    let vy = Math.sin(motion.angle) * motion.speed + motion.impulseY;
    let bounced = false;
    if (bounds.left < 0) {motion.x -= bounds.left; if (vx < 0) {vx = -vx; bounced = true;}}
    else if (bounds.right > fragmentContainer.clientWidth) {motion.x -= bounds.right - fragmentContainer.clientWidth; if (vx > 0) {vx = -vx; bounced = true;}}
    if (bounds.top < 0) {motion.y -= bounds.top; if (vy < 0) {vy = -vy; bounced = true;}}
    else if (bounds.bottom > fragmentContainer.clientHeight) {motion.y -= bounds.bottom - fragmentContainer.clientHeight; if (vy > 0) {vy = -vy; bounced = true;}}
    if (bounced) setMotionVelocity(motion, vx, vy);
  }

  function resizeFragments() {
    if (!fragmentContainer) return;
    const cw = fragmentContainer.clientWidth, ch = fragmentContainer.clientHeight;
    for (const motion of fragmentMotion) {
      const element = motion.element, old = motion.layout;
      if (old && old.cw && old.ch) {
        const cx = (old.left + old.width / 2 + motion.x) * cw / old.cw;
        const cy = (old.top + old.height / 2 + motion.y) * ch / old.ch;
        motion.x = cx - element.offsetLeft - element.offsetWidth / 2;
        motion.y = cy - element.offsetTop - element.offsetHeight / 2;
      }
      motion.layout = {cw,ch,left:element.offsetLeft,top:element.offsetTop,width:element.offsetWidth,height:element.offsetHeight};
    }
  }

  const shapeCache = new Map();
  function loadFragmentShape(src) {
    if (shapeCache.has(src)) return shapeCache.get(src);
    const promise = new Promise((resolve) => {
      const image = new Image();
      image.onload = () => {
        const surface = document.createElement("canvas");
        surface.width = image.naturalWidth; surface.height = image.naturalHeight;
        const context = surface.getContext("2d", {willReadFrequently:true});
        if (!context) return resolve(null);
        context.drawImage(image,0,0);
        const {data,width,height} = context.getImageData(0,0,surface.width,surface.height);
        const points = [];
        for (let y=0;y<height;y+=2) {
          let first=-1,last=-1;
          for (let x=0;x<width;x++) if (data[(y*width+x)*4+3]>96) {if(first<0)first=x; last=x;}
          if(first>=0) {points.push({x:first/width-0.5,y:y/height-0.5}); points.push({x:(last+1)/width-0.5,y:(y+1)/height-0.5});}
        }
        const shape = window.FragmentGeometry.hull(points);
        const alpha = new Uint8Array(width*height);
        for(let i=0;i<alpha.length;i++) alpha[i]=data[i*4+3]>96?1:0;
        resolve(shape.length>=3?{shape,alpha,width,height}:null);
      };
      image.onerror = () => resolve(null);
      image.src = src;
    });
    shapeCache.set(src,promise);
    return promise;
  }
  const fragmentShapesReady = Promise.all(fragmentMotion.map(async motion => {
    const shape = await loadFragmentShape(motion.element.currentSrc || motion.element.src);
    if (shape) {motion.shape = shape.shape; motion.alphaShape=shape;}
  }));

  function alphaContact(first, second, a, b) {
    if(!first.alphaShape || !second.alphaShape) return true;
    function opaque(motion, bounds, x, y) {
      const dx=x-bounds.imageCenterX,dy=y-bounds.imageCenterY;
      const u=(dx*bounds.cosine+dy*bounds.sine)/bounds.width+0.5;
      const v=(-dx*bounds.sine+dy*bounds.cosine)/bounds.height+0.5;
      if(u<0 || u>=1 || v<0 || v>=1) return false;
      const mask=motion.alphaShape;
      return mask.alpha[Math.floor(v*mask.height)*mask.width+Math.floor(u*mask.width)]===1;
    }
    const left=Math.max(a.left,b.left), right=Math.min(a.right,b.right);
    const top=Math.max(a.top,b.top), bottom=Math.min(a.bottom,b.bottom);
    for(let y=top+0.5;y<bottom;y+=2) {
      for(let x=left+0.5;x<right;x+=2) {
        if(opaque(first,a,x,y) && opaque(second,b,x,y)) return true;
      }
    }
    return false;
  }

  function repelOverlappingFragments(delta) {
    for (let i=0;i<fragmentMotion.length;i++) {
      for (let j=i+1;j<fragmentMotion.length;j++) {
        const first=fragmentMotion[i], second=fragmentMotion[j];
        const a=getFragmentBounds(first), b=getFragmentBounds(second);
        if(a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top) continue;
        const contact=window.FragmentGeometry.overlap(a.polygon,b.polygon);
        if(!contact || !alphaContact(first,second,a,b)) continue;
        const {normalX:nx,normalY:ny,depth}=contact;
        // Resolve only a small distance per frame; pre-existing overlap never teleports a piece.
        const correction=Math.min(depth/2+0.01,12*delta);
        first.x-=nx*correction;first.y-=ny*correction;
        second.x+=nx*correction;second.y+=ny*correction;
        const avx=Math.cos(first.angle)*first.speed+first.impulseX, avy=Math.sin(first.angle)*first.speed+first.impulseY;
        const bvx=Math.cos(second.angle)*second.speed+second.impulseX, bvy=Math.sin(second.angle)*second.speed+second.impulseY;
        const closing=(avx-bvx)*nx+(avy-bvy)*ny;
        if(closing>0) {
          setMotionVelocity(first,avx-closing*nx,avy-closing*ny);
          setMotionVelocity(second,bvx+closing*nx,bvy+closing*ny);
        }
      }
    }
  }

  function applyBackgroundDragForce(pointerX, pointerY, velocityX, velocityY) {
    if (!fragmentContainer) return;
    const reach = Math.max(
      320,
      Math.min(fragmentContainer.clientWidth, fragmentContainer.clientHeight) * 0.62
    );

    fragmentMotion.forEach((motion) => {
      const bounds = getFragmentBounds(motion);
      const deltaX = bounds.centerX - pointerX;
      const deltaY = bounds.centerY - pointerY;
      const distance = Math.hypot(deltaX, deltaY);
      if (distance >= reach) return;

      const normalizedDistance = distance / reach;
      const influence = Math.pow(1 - normalizedDistance, 2);
      const pointerSpeed = Math.hypot(velocityX, velocityY);
      const wakeStrength = Math.min(32, pointerSpeed * 0.032) * influence;
      const distanceSafe = Math.max(1, distance);

      motion.impulseX += velocityX * 0.2 * influence
        + (deltaX / distanceSafe) * wakeStrength;
      motion.impulseY += velocityY * 0.2 * influence
        + (deltaY / distanceSafe) * wakeStrength;

      const impulseMagnitude = Math.hypot(motion.impulseX, motion.impulseY);
      if (impulseMagnitude > 45) {
        const limit = 45 / impulseMagnitude;
        motion.impulseX *= limit;
        motion.impulseY *= limit;
      }
    });
  }

  function beginBackgroundDrag(event) {
    if (fragmentContainer.dataset.graphicProject === 'posters' || event.target.closest('[data-graphic-project-toggle]')) return;
    if (event.button !== 0 || hitBook(event)) return;
    const bounds = fragmentContainer.getBoundingClientRect();
    backgroundDrag.active = true;
    backgroundDrag.pointerId = event.pointerId;
    backgroundDrag.x = backgroundDrag.startX = event.clientX - bounds.left;
    backgroundDrag.y = backgroundDrag.startY = event.clientY - bounds.top;
    backgroundDrag.velocityX = 0;
    backgroundDrag.velocityY = 0;
    backgroundDrag.previousTime = performance.now();
    fragmentContainer.classList.add("is-dragging");
    fragmentContainer.setPointerCapture?.(event.pointerId);
  }

  function moveBackgroundDrag(event) {
    if (!backgroundDrag.active || event.pointerId !== backgroundDrag.pointerId) return;
    const bounds = fragmentContainer.getBoundingClientRect();
    const nextX = event.clientX - bounds.left;
    const nextY = event.clientY - bounds.top;
    if (Math.hypot(nextX-backgroundDrag.startX,nextY-backgroundDrag.startY)>6) pointerWasDragged=true;
    const now = performance.now();
    const deltaSeconds = Math.max(0.008, (now - backgroundDrag.previousTime) / 1000);
    const measuredVelocityX = (nextX - backgroundDrag.x) / deltaSeconds;
    const measuredVelocityY = (nextY - backgroundDrag.y) / deltaSeconds;

    backgroundDrag.velocityX += (measuredVelocityX - backgroundDrag.velocityX) * 0.42;
    backgroundDrag.velocityY += (measuredVelocityY - backgroundDrag.velocityY) * 0.42;
    applyBackgroundDragForce(
      nextX,
      nextY,
      backgroundDrag.velocityX,
      backgroundDrag.velocityY
    );

    backgroundDrag.x = nextX;
    backgroundDrag.y = nextY;
    backgroundDrag.previousTime = now;
  }

  function endBackgroundDrag(event) {
    if (!backgroundDrag.active || event.pointerId !== backgroundDrag.pointerId) return;
    backgroundDrag.active = false;
    fragmentContainer.classList.remove("is-dragging");
    fragmentContainer.releasePointerCapture?.(event.pointerId);
    backgroundDrag.pointerId = null;
  }

  function animateFragments(time) {
    if (reducedMotion || !fragmentContainer || document.hidden) {previousFragmentTime=0;return;}
    if(!previousFragmentTime) {previousFragmentTime=time;return;}
    const delta=Math.min(0.032,(time-previousFragmentTime)/1000);
    previousFragmentTime=time;
    for(const motion of fragmentMotion) {
      motion.x+=(Math.cos(motion.angle)*motion.speed+motion.impulseX)*delta;
      motion.y+=(Math.sin(motion.angle)*motion.speed+motion.impulseY)*delta;
      motion.rotation+=motion.spin*delta;
      const damping=Math.pow(0.93,delta*60);
      motion.impulseX*=damping;motion.impulseY*=damping;
      confineFragment(motion);
    }
    repelOverlappingFragments(delta);
    for(const motion of fragmentMotion) {
      confineFragment(motion);
      motion.element.style.transform=`translate3d(${motion.x.toFixed(2)}px, ${motion.y.toFixed(2)}px, 0) rotate(${(motion.baseRotation+motion.rotation).toFixed(2)}deg)`;
    }
  }

  function animate(time) {
    if(document.hidden || document.documentElement.classList.contains("page-transition-running") || fragmentContainer.dataset.graphicProject === 'posters') {
      previousFragmentTime=0;requestAnimationFrame(animate);return;
    }
    animateTurn(time);
    animateFragments(time);
    book.rotation.x += (targetTiltX - book.rotation.x) * 0.07;
    book.rotation.y += (targetTiltY - book.rotation.y) * 0.07;
    if (publishedBookAnimation || !turn || !["open-cover", "close-cover"].includes(turn.kind)) book.position.x += (targetBookX - book.position.x) * 0.075;
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  nextButton.addEventListener("click", event => {if(event.detail===0) turnForward();});
  previousButton.addEventListener("click", event => {if(event.detail===0) turnBackward();});
  fragmentContainer.addEventListener("pointerdown", beginBackgroundDrag);
  fragmentContainer.addEventListener("pointermove", moveBackgroundDrag);
  fragmentContainer.addEventListener("pointerup", endBackgroundDrag);
  fragmentContainer.addEventListener("pointercancel", endBackgroundDrag);

  document.addEventListener("pointerdown", () => {pointerWasDragged=false;}, true);
  document.addEventListener("pointerup", event => {
    if (fragmentContainer.dataset.graphicProject === 'posters' || event.target.closest('[data-graphic-project-toggle]')) return;
    if(event.button!==0 || pointerWasDragged) return;
    if(!hitBook(event)) {closeBook(); return;}
    if(turn || !pagesReady) return;
    const bounds=stage.getBoundingClientRect();
    if(event.clientX-bounds.left>=bounds.width/2) turnForward(); else if(spreadIndex<0) turnForward(); else turnBackward();
  });

  stage.addEventListener("pointermove", (event) => {
    if (!interactive || reducedMotion || turn) return;
    const bounds = stage.getBoundingClientRect();
    if (publishedBookAnimation && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) {
      targetTiltX = -0.075; targetTiltY = -0.035;
      return;
    }
    const x = (event.clientX - bounds.left) / bounds.width - 0.5;
    const y = (event.clientY - bounds.top) / bounds.height - 0.5;
    targetTiltY = THREE.MathUtils.clamp(x * 0.16, -0.09, 0.09);
    targetTiltX = THREE.MathUtils.clamp(-0.075 - y * 0.12, -0.14, 0.025);
  });

  stage.addEventListener("pointerleave", () => {
    targetTiltX = -0.075;
    targetTiltY = -0.035;
  });

  window.addEventListener("keydown", (event) => {
    if (fragmentContainer.dataset.graphicProject === 'posters' || event.target.closest('[data-graphic-project-toggle]')) return;
    if (event.key === "ArrowRight") turnForward();
    if (event.key === "ArrowLeft") turnBackward();
    if (event.key === "Escape") closeBook();
  });
  window.addEventListener("resize", resize);

  resize();
  updateControls();

  loadTexture("assets/zine/cover.jpg")
    .then(async (loadedCover) => {
      coverTexture = loadedCover;
      setPageTexture(cover, coverTexture);
      fallback.alt = "";
      await fragmentShapesReady;
      resizeFragments();
      fragmentMotion.forEach(motion => {
        confineFragment(motion);
        motion.element.style.transform=`translate3d(${motion.x}px, ${motion.y}px, 0) rotate(${motion.baseRotation}deg)`;
      });
      renderer.render(scene,camera);
      stage.classList.add("is-three-ready");
      requestAnimationFrame(animate);
      return Promise.all(spreads.map(({ src }) => loadTexture(src)));
    })
    .then((loadedSpreads) => {
      spreadTextures = loadedSpreads;
      pagesReady = true;
      setClosed();
      canvas.dataset.ready = "true";
    })
    .catch((error) => {
      console.error("The zine images could not be loaded.", error);
      status.textContent = coverTexture
        ? "Unable to load interior pages"
        : "Unable to load zine";
    });
})();
