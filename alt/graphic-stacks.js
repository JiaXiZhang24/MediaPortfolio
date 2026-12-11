/* Stationary paper stacks. Three.js draws the artwork; DOM buttons stay usable. */
(() => {
  const mix = (a, b, t) => a + (b - a) * t;
  // Curated collage poses: x/y within the pile, height, angle and paint order.
  // Source order and IDs remain independent of this visual arrangement.
  const pilePoses = [
    [
      [-.07,-.17,.60,-3,3], [.035,.055,.64,5,4], [-.30,-.015,.55,-12,1],
      [.235,-.18,.53,17,0], [.30,.14,.55,-7,5], [-.205,.205,.45,7,6]
    ],
    [
      [-.34,-.06,.47,-10,1], [-.21,-.18,.51,8,0], [-.035,-.18,.60,-3,3],
      [.205,-.18,.50,15,2], [.35,-.015,.46,-8,4], [-.30,.16,.47,7,7],
      [-.075,.035,.64,-4,6], [.14,.005,.54,5,5], [.32,.195,.44,-7,8],
      [-.19,.12,.48,12,9], [.055,.225,.40,4,10], [.265,.15,.40,4,11]
    ]
  ];
  function roundedCard(T) {
    const positions = [0,0,0], uvs = [.5,.5], normals = [0,0,1], indices = [];
    const r = .035;
    for (let corner = 0; corner < 4; corner++) {
      const cx = corner === 0 || corner === 3 ? .5-r : -.5+r;
      const cy = corner < 2 ? .5-r : -.5+r;
      for (let step = 0; step <= 8; step++) {
        const angle = (corner * .5 + step / 16) * Math.PI;
        const x = cx + Math.cos(angle) * r, y = cy + Math.sin(angle) * r;
        positions.push(x,y,0);uvs.push(x+.5,y+.5);normals.push(0,0,1);
      }
    }
    const count = positions.length / 3 - 1;
    for (let i = 1; i <= count; i++) indices.push(0,i,i === count ? 1 : i+1);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(positions),3));
    geometry.setAttribute('uv', new T.BufferAttribute(new Float32Array(uvs),2));
    geometry.setAttribute('normal', new T.BufferAttribute(new Float32Array(normals),3));
    geometry.setIndex(indices);return geometry;
  }
  class DesignStacks {
    constructor(container, reduced) {
      this.container = container;this.reduced = reduced;this.rows = [];
      this.active = false;this.visible = true;this.frame = 0;this.last = 0;
      this.THREE = window.THREE;
      if (this.THREE) {
        try {
          const T = this.THREE;
          this.renderer = new T.WebGLRenderer({alpha:true, antialias:true, powerPreference:'low-power'});
          this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
          this.renderer.outputColorSpace = T.SRGBColorSpace;
          this.renderer.toneMapping = T.NoToneMapping;
          this.renderer.setClearColor(0xffffff, 0);this.renderer.autoClear = false;
          this.renderer.domElement.className = 'design-stacks-canvas';
          this.renderer.domElement.setAttribute('aria-hidden', 'true');
          container.append(this.renderer.domElement);
          this.renderer.domElement.addEventListener('webglcontextlost', event => {event.preventDefault();this.fallback();});
          this.geometry = roundedCard(T);
        } catch (_) {this.fallback();}
      }
      if (typeof ResizeObserver !== 'undefined') {
        this.resize = new ResizeObserver(() => this.invalidate());
        this.resize.observe(container);
      }
      reduced.addEventListener?.('change', () => this.invalidate());
      document.addEventListener('visibilitychange', () => this.invalidate());
      window.addEventListener('pageshow', () => this.invalidate());
      window.addEventListener('pagehide', event => {
        cancelAnimationFrame(this.frame);this.frame = 0;this.last = 0;
        if (!event.persisted) this.dispose();
      });
    }
    fallback() {
      if (this.renderer) this.renderer.domElement.hidden = true;
      this.renderer = null;
      for (const row of this.rows) for (const tile of row.tiles) tile.element.classList.remove('has-stack-mesh');
    }
    add(track) {
      const collection = track.closest('.poster-collection');
      const opener = track.querySelector('[data-stack-open]');
      const content = document.createElement('div');content.className = 'poster-stack-content';
      const elements = [...track.children].filter(el => el !== opener);
      elements.forEach(el => content.append(el));track.prepend(content);
      const row = {track, collection, opener, content, expanded:false, progress:0,
        previous:collection.querySelector('[data-row-prev]'), next:collection.querySelector('[data-row-next]'), tiles:[]};
      if (this.renderer) {
        const T = this.THREE;
        row.scene = new T.Scene();row.camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2000);row.camera.position.z = 1000;
      }
      elements.forEach((element, index) => {
        const images = [...element.querySelectorAll('img')];
        const pair = element.classList.contains('poster-pair');
        const first = images[0];
        const pose = pilePoses[this.rows.length][index];
        const tile = {element, index, pair, images, pose, aspect:pair ? 2454/2362 : Number(first.getAttribute('width')) / Number(first.getAttribute('height')), parts:[]};
        row.tiles.push(tile);
        if (this.renderer) this.createMesh(row, tile);
      });
      this.rows.push(row);this.setExpanded(row, false);
      this.resize?.observe(track);
      track.addEventListener('scroll', () => this.invalidate(), {passive:true});
      return row;
    }
    createMesh(row, tile) {
      const T = this.THREE, order = 100 + tile.pose[4] * 10;
      const material = opts => new T.MeshBasicMaterial({transparent:true,depthWrite:false,depthTest:false,toneMapped:false,...opts});
      tile.group = new T.Group();row.scene.add(tile.group);
      tile.shadow = new T.Mesh(this.geometry, material({color:0x000000,opacity:.055}));tile.shadow.renderOrder = order;tile.group.add(tile.shadow);
      tile.paper = new T.Mesh(this.geometry, material({color:0xffffff}));tile.paper.renderOrder = order + 1;tile.group.add(tile.paper);
      tile.edge = new T.Mesh(this.geometry, material({color:0xe3e3e0,opacity:.75}));
      tile.edge.renderOrder = order + 1;tile.paper.renderOrder = order + 2;tile.group.add(tile.edge);
      tile.images.forEach((image, index) => {
        const mesh = new T.Mesh(this.geometry, material({opacity:0}));mesh.renderOrder = order + 3;
        tile.group.add(mesh);const part = {mesh, image, loaded:false};tile.parts.push(part);
        const load = () => {
          if (!this.renderer || !image.naturalWidth) return;
          try {
            // Browser color management honors the image's embedded sRGB profile.
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
            canvas.width = Math.round(image.naturalWidth * scale);canvas.height = Math.round(image.naturalHeight * scale);
            canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
            const texture = new T.Texture(canvas);texture.needsUpdate = true;texture.colorSpace = T.SRGBColorSpace;
            texture.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
            mesh.material.map = texture;mesh.material.opacity = 1;mesh.material.needsUpdate = true;
            part.loaded = true;this.invalidate();
          } catch (_) { /* Keep the actual DOM image if a texture cannot load. */ }
        };
        image.loading = 'eager';
        if (image.complete && image.naturalWidth) load();else image.addEventListener('load', load, {once:true});
      });
    }
    setExpanded(row, expanded) {
      row.expanded = expanded;row.collection.dataset.stackState = expanded ? 'row' : 'stack';
      row.opener.hidden = expanded;row.opener.setAttribute('aria-expanded', String(expanded));
      row.track.setAttribute('aria-label', expanded ? 'Design row; scroll horizontally to browse, click a design to enlarge' : 'Design stack; click to open the row');
      row.track.scrollLeft = 0;
      for (const button of row.content.querySelectorAll('[data-poster-open]')) {
        button.tabIndex = expanded ? 0 : -1;
        button.setAttribute('aria-hidden', String(!expanded));
      }
      this.invalidate();
    }
    collapseAll(immediate = false) {
      for (const row of this.rows) {
        this.setExpanded(row, false);
        if (immediate) row.progress = 0;
      }
    }
    setActive(active) {this.active = active;this.invalidate();}
    setVisible(visible) {this.visible = visible;this.invalidate();}
    invalidate() {
      if (!this.frame && this.active && this.visible && !document.hidden) this.frame = requestAnimationFrame(now => this.draw(now));
    }
    layout(row, dt) {
      const width = row.track.clientWidth, height = row.track.clientHeight;
      if (!width || !height) return false;
      const target = Number(row.expanded), delta = target - row.progress;
      row.progress = this.reduced.matches || Math.abs(delta) < .0005 ? target : row.progress + delta * (1 - Math.exp(-10 * dt));
      if (Math.abs(target - row.progress) < .0005) row.progress = target;
      const p = row.progress * row.progress * (3 - 2 * row.progress);
      const rowH = Math.max(40, Math.min(height - 38, 280));
      const cy = height * .5;
      // Fit the complete collage (including rotated corners) into its viewport.
      // Fitting as a group preserves the reference's loose, overlapping shapes.
      const poses = row.tiles.map(tile => {
        const [x,y,size,degrees,layer] = tile.pose;
        const h = height * size, w = h * tile.aspect, angle = degrees * Math.PI / 180;
        return {x:x * width,y:y * height,w,h,angle,layer,
          rx:(Math.abs(Math.cos(angle))*w + Math.abs(Math.sin(angle))*h)/2,
          ry:(Math.abs(Math.sin(angle))*w + Math.abs(Math.cos(angle))*h)/2};
      });
      const left = Math.min(...poses.map(pose => pose.x-pose.rx));
      const right = Math.max(...poses.map(pose => pose.x+pose.rx));
      const top = Math.min(...poses.map(pose => pose.y-pose.ry));
      const bottom = Math.max(...poses.map(pose => pose.y+pose.ry));
      const fit = Math.min(1,(width-28)/(right-left),(height-22)/(bottom-top));
      const centerX = (left+right)/2, centerY = (top+bottom)/2;
      let x = 18;
      for (const tile of row.tiles) {
        const pose = poses[tile.index];
        const expandedW = rowH * tile.aspect;
        const w = mix(pose.w * fit, expandedW, p), h = mix(pose.h * fit, rowH, p);
        const pileX = width/2 + (pose.x-centerX)*fit, pileY = cy + (pose.y-centerY)*fit;
        const px = mix(pileX, x + expandedW/2, p), py = mix(pileY, cy, p);
        const angle = pose.angle * (1-p);
        tile.layout = {x:px,y:py,w,h,angle,layer:pose.layer};
        Object.assign(tile.element.style, {width:`${w}px`,height:`${h}px`,left:'0px',top:'0px',zIndex:String(100 + pose.layer),transform:`translate(${px - w/2}px,${py - h/2}px) rotate(${angle}rad)`});
        if (tile.group) {
          tile.group.position.set(px - row.track.scrollLeft - width/2, height/2 - py, 0);
          tile.group.rotation.z = -angle;
          tile.paper.scale.set(w, h, 1);
          tile.shadow.scale.set(w + 4, h + 4, 1);tile.shadow.position.set(2, -3, 0);
          tile.edge.scale.set(w + 1, h + 1, 1);
          tile.parts.forEach((part, index) => {
            const boxH = tile.pair ? (h - 6)/2 : h;
            const aspect = Number(part.image.getAttribute('width')) / Number(part.image.getAttribute('height'));
            const imageW = Math.min(w, boxH * aspect), imageH = imageW / aspect;
            part.mesh.scale.set(imageW, imageH, 1);
            part.mesh.position.y = tile.pair ? (index ? -1 : 1) * (h + 6)/4 : 0;
          });
        }
        x += expandedW + 18;
      }
      row.content.style.width = `${mix(width, Math.max(width, x), p)}px`;
      Object.assign(row.opener.style, {left:`${width/2 + (left-centerX)*fit - 4}px`,top:`${cy + (top-centerY)*fit - 4}px`,width:`${(right-left)*fit + 8}px`,height:`${(bottom-top)*fit + 8}px`});
      row.previous.disabled = row.track.scrollLeft <= 1;
      row.next.disabled = row.track.scrollLeft >= row.track.scrollWidth - row.track.clientWidth - 1;
      return Math.abs(target - row.progress) > .0005;
    }
    draw(now) {
      this.frame = 0;
      if (!this.active || !this.visible || document.hidden) {this.last = 0;return;}
      const dt = this.last ? Math.min((now - this.last) / 1000, .05) : 1/60;this.last = now;
      let moving = false;
      for (const row of this.rows) moving = this.layout(row, dt) || moving;
      if (this.renderer) {
        try {
          const box = this.container.getBoundingClientRect();
          if (box.width && box.height) {
            if (box.width !== this.width || box.height !== this.height) {this.width = box.width;this.height = box.height;this.renderer.setSize(box.width, box.height, false);}
            this.renderer.setScissorTest(false);this.renderer.clear();this.renderer.setScissorTest(true);
            for (const row of this.rows) {
              const rect = row.track.getBoundingClientRect(), w = rect.width, h = rect.height;
              if (!w || !h) continue;
              Object.assign(row.camera, {left:-w/2,right:w/2,top:h/2,bottom:-h/2});row.camera.updateProjectionMatrix();
              this.renderer.setViewport(rect.left - box.left, box.bottom - rect.bottom, w, h);
              this.renderer.setScissor(rect.left - box.left, box.bottom - rect.bottom, w, h);
              this.renderer.render(row.scene, row.camera);
              for (const tile of row.tiles) tile.element.classList.toggle('has-stack-mesh', tile.parts.every(part => part.loaded));
            }
          }
        } catch (_) {this.fallback();}
      }
      if (moving) this.invalidate();else this.last = 0;
    }
    dispose() {
      this.resize?.disconnect();
      for (const row of this.rows) for (const tile of row.tiles) {
        tile.group?.traverse(object => {
          if (object.geometry && object.geometry !== this.geometry) object.geometry.dispose();
          object.material?.map?.dispose();object.material?.dispose();
        });
      }
      this.geometry?.dispose();this.renderer?.dispose();
    }
  }
  window.PortfolioDesignStacks = DesignStacks;
})();
