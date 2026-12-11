import * as THREE from '../vendor/three.module.js';

const carousel = document.querySelector('[data-card-motion="prismatic"]');
const track = document.querySelector('#carouselTrack');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// The home page's 17-sample, alpha-weighted blur and RGB separation, rotated
// into the card's vertical flip direction instead of its horizontal spin.
const vertexShader = `
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`;
const fragmentShader = `
  uniform sampler2D uMap;
  uniform float uOpacity, uMotion, uMonochrome;
  uniform vec2 uDirection;
  varying vec2 vUv;
  vec4 sampleImage(vec2 uv){
    if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return vec4(0.);
    if(!gl_FrontFacing)uv.y=1.-uv.y;
    return texture2D(uMap,uv);
  }
  void main(){
    // Transparent padding leaves room for the prism trail beyond the image.
    vec2 uv=vec2((vUv.x-.11)/.78,(vUv.y-.25)*2.);
    vec4 sharp=sampleImage(uv);
    vec3 smear=vec3(0.);float alpha=0.,totalWeight=0.;
    for(int i=0;i<17;i++){
      float f=float(i)/16.;
      vec2 shift=(f-.5)*uMotion*.36*uDirection;
      vec4 middle=sampleImage(uv+shift);
      vec4 red=sampleImage(uv+shift+.055*uMotion*uDirection);
      vec4 blue=sampleImage(uv+shift-.055*uMotion*uDirection);
      float weight=1.-abs(f-.5)*.8;
      smear+=vec3(red.r*red.a,middle.g*middle.a,blue.b*blue.a)*weight;
      alpha+=middle.a*weight;totalWeight+=weight;
    }
    float blurAlpha=alpha/totalWeight;
    vec3 blurColor=smear/max(alpha,.001);
    float mixAmount=smoothstep(.05,.75,uMotion);
    float a=mix(sharp.a,blurAlpha,mixAmount)*uOpacity;
    vec3 rgb=mix(sharp.rgb,blurColor,mixAmount);
    float grey=dot(rgb,vec3(.2126,.7152,.0722));
    rgb=mix(rgb,vec3(grey),uMonochrome*(1.-mixAmount*.85));
    if(a<.006)discard;
    gl_FragColor=vec4(rgb,a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

if (carousel && track) initialize();

function initialize() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true, powerPreference:'low-power' });
  } catch (error) {
    console.warn('Prismatic card motion unavailable; the film cards remain usable.', error);
    return;
  }
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xffffff, 0);
  renderer.domElement.className = 'videography-prismatic-canvas';
  renderer.domElement.setAttribute('aria-hidden', 'true');
  carousel.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 4000);
  camera.position.z = 1200;
  const geometry = new THREE.PlaneGeometry(1 / .78, 2);
  const records = new Map();
  let width=0, height=0, broken=false, lastNow=0;
  let smoothedSpeed=0;

  function textureFor(image) {
    // Match the existing 4:3 frame and object-fit:cover crop.
    const canvas=document.createElement('canvas');
    canvas.width=800; canvas.height=600;
    const sourceAspect=image.naturalWidth/image.naturalHeight;
    let sw=image.naturalWidth, sh=image.naturalHeight, sx=0, sy=0;
    if(sourceAspect>4/3){sw=sh*4/3;sx=(image.naturalWidth-sw)/2;}
    else{sh=sw*3/4;sy=(image.naturalHeight-sh)/2;}
    canvas.getContext('2d').drawImage(image,sx,sy,sw,sh,0,0,800,600);
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  function discover() {
    for(const element of track.querySelectorAll('.project-card')) {
      if(records.has(element))continue;
      const image=element.querySelector('img');
      if(!image?.complete||!image.naturalWidth)continue;
      const uniforms={uMap:{value:textureFor(image)},uOpacity:{value:1},uMotion:{value:0},
        uDirection:{value:new THREE.Vector2(0,1)},uMonochrome:{value:1}};
      const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,
        transparent:true,depthWrite:false,depthTest:false,side:THREE.DoubleSide});
      const mesh=new THREE.Mesh(geometry,material);
      const group=new THREE.Group();group.add(mesh);scene.add(group);
      mesh.frustumCulled=false;
      records.set(element,{group,mesh,uniforms,monochrome:1});
    }
  }

  function render(event) {
    if(broken||document.hidden||document.querySelector('#projectDialog').open)return;
    const frame=event.detail;
    const now=performance.now();
    const dt=lastNow?Math.min((now-lastNow)/1000,.05):1/60;
    lastNow=now;
    if(width!==frame.width||height!==frame.height){
      width=frame.width;height=frame.height;
      if(!width||!height)return;
      renderer.setPixelRatio(Math.max(1,Math.min(devicePixelRatio||1,width<=760?1.25:1.65)));
      renderer.setSize(width,height,false);
      // Pixel units at z=0 keep the existing orbit and card dimensions exact.
      camera.fov=THREE.MathUtils.radToDeg(2*Math.atan(height/(2*camera.position.z)));
      camera.aspect=width/height;camera.updateProjectionMatrix();
    }
    try {
      discover();
      smoothedSpeed=THREE.MathUtils.lerp(smoothedSpeed,Math.abs(frame.angularVelocity),1-Math.exp(-18*dt));
      // One half-turn per project interval. Its phase follows rotation,
      // including drag reversals, and lands flat at every settled selection.
      const phase=frame.rotation/frame.step*Math.PI;
      const movement=THREE.MathUtils.smoothstep(smoothedSpeed,.006,.35);
      for(const pose of frame.cards){
        const record=records.get(pose.element);
        if(!record)continue;
        const {group,mesh,uniforms}=record;
        const flipping=!reduced.matches;
        const hover=pose.element.matches(':hover, :focus-visible');
        // Stagger the turns slightly without changing their flat resting poses.
        const stagger=(pose.index-3)*.09+Math.sin(pose.angle)*.18;
        const flip=flipping?phase+Math.sin(phase)*stagger:0;
        const turn=Math.pow(Math.abs(Math.sin(flip)),2);
        const motion=flipping?turn*movement*(.72+.28*Math.min(smoothedSpeed,1.)):0;
        const lean=flipping?Math.sin(phase)*(.18+pose.index*.018):0;
        group.position.set(pose.x-width/2,height/2-pose.y,0);
        group.rotation.set(flip,lean,-THREE.MathUtils.degToRad(pose.tilt),'ZYX');
        group.scale.setScalar(pose.scale*(hover?1.025:1));
        mesh.scale.set(frame.cardWidth,frame.cardHeight,1);
        mesh.renderOrder=Math.round(pose.depth*100);
        // Keep the source's back face readable, as on the home page.
        uniforms.uMotion.value=motion;
        uniforms.uOpacity.value=pose.opacity;
        uniforms.uDirection.value.set(Math.sin(pose.angle)*.16,frame.angularVelocity<0?-1:1).normalize();
        const mono=pose.element.classList.contains('is-active')||hover?0:1;
        record.monochrome=THREE.MathUtils.lerp(record.monochrome,mono,1-Math.exp(-8*dt));
        uniforms.uMonochrome.value=record.monochrome;
        group.visible=pose.x+frame.cardWidth*pose.scale>0&&pose.x-frame.cardWidth*pose.scale<width;
        pose.element.style.setProperty('--card-flip',`${flip.toFixed(4)}rad`);
        pose.element.style.setProperty('--prism-motion',motion.toFixed(3));
      }
      renderer.render(scene,camera);
      for(const [element,record] of records)element.classList.toggle('has-prismatic-card',record.group.visible);
    } catch(error) {
      broken=true;
      records.forEach((record,element)=>element.classList.remove('has-prismatic-card'));
      renderer.domElement.hidden=true;
      console.warn('Prismatic card motion paused; the film cards remain usable.',error);
    }
  }
  carousel.addEventListener('videography:orbit-frame',render);
  renderer.domElement.addEventListener('webglcontextlost',()=>{
    broken=true;
    records.forEach((record,element)=>element.classList.remove('has-prismatic-card'));
    renderer.domElement.hidden=true;
  });
  addEventListener('pagehide',event=>{
    if(event.persisted)return;
    carousel.removeEventListener('videography:orbit-frame',render);
    for(const record of records.values()){
      record.uniforms.uMap.value.dispose();record.mesh.material.dispose();
    }
    geometry.dispose();renderer.dispose();
  },{once:true});
}
