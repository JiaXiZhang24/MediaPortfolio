import * as THREE from '../../vendor/three.module.js';

const $ = (selector) => document.querySelector(selector);
const archive = document.body.dataset.demo === 'archive';
const stage = $('#galleryStage');
const host = $('#canvasHost');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const categoryNames = {photography:'Photography',videography:'Videography',graphic:'Graphic design'};
const photo = (id,title) => ({id,title,category:'photography',src:`assets/photography/projects/${id}/cover.jpg`,href:`alt/alt-photography.html?project=${id}`});
const originalWorks = [
  photo('botanic-gardens','Botanic Gardens'),
  {title:'Surveillance',category:'videography',src:'assets/videography/surveillance/poster.jpg',href:'alt/alt-videography.html'},
  photo('analog-photography','Analog Photography'),
  {title:'5 Eras of Pablo Picasso',category:'graphic',src:'assets/zine/cover.jpg',href:'alt/alt-graphic-design.html'},
  photo('dreamcore-georgia','a dream, about dream'),
  {title:'Bad Film',category:'videography',src:'assets/videography/bad-film/cover.jpg',href:'alt/alt-videography.html'},
  photo('tai-yuan-road','No. 190, Tai Yuan Road'),
  {title:'Picasso / Blue period',category:'graphic',src:'assets/zine/02-03.jpg',href:'alt/alt-graphic-design.html'},
  photo('kidcore-belfast','Kidcore in Belfast'),
  {title:'Roaming',category:'videography',src:'assets/videography/roaming/cover.jpg',href:'alt/alt-videography.html'},
  photo('war-2026','Checkpoint, 2026'),
  {title:'Picasso / Collected pages',category:'graphic',src:'assets/zine/06-07.jpg',href:'alt/alt-graphic-design.html'},
  photo('australia-australia','Australia, Australia'),
  {title:'Kinoeyes',category:'videography',src:'assets/videography/kinoeyes/cover.jpg',href:'alt/alt-videography.html'},
  photo('luna-luna','Luna Luna'),
];
// All 28 supplied web covers, with their original image proportions.
const coverCategories = ['photography','photography','photography','photography','photography','videography','photography','photography','photography','videography','videography','videography','videography','videography','photography','videography','photography','photography','photography','graphic','photography','photography','videography','graphic','videography','videography','photography','photography'];
const sectionLinks = {photography:'alt/alt-photography.html',videography:'alt/alt-videography.html',graphic:'alt/alt-graphic-design.html'};
const works = archive ? coverCategories.map((category,index)=>({
  title:`${categoryNames[category]} / ${String(index+1).padStart(2,'0')}`,
  category,src:`assets/covers/web/cover-${String(index+1).padStart(2,'0')}.webp`,href:sectionLinks[category]
})) : originalWorks;


const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
  }
`;
const fragmentShader = `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uTrail;
  uniform float uHover;
  uniform float uPixelSize;
  varying vec2 vUv;
  float bayer2(vec2 p) { return 2.0*p.x+3.0*p.y-4.0*p.x*p.y; }
  float bayer4(vec2 p) {
    p = mod(p,4.0);
    return (4.0*bayer2(mod(p,2.0))+bayer2(floor(p/2.0))+0.5)/16.0;
  }
  void main() {
    vec2 imageUv = vec2(vUv.x*1.55,(vUv.y-0.037)/0.926);
    bool inside = imageUv.x>=0.0 && imageUv.x<=1.0 && imageUv.y>=0.0 && imageUv.y<=1.0;
    vec2 sampleUv = clamp(imageUv,0.002,0.998);
    if(!gl_FrontFacing) sampleUv.x = 1.0-sampleUv.x;
    vec4 texel = texture2D(uMap,sampleUv);
    float ink = 1.0-dot(texel.rgb,vec3(0.2126,0.7152,0.0722));
    vec2 grid = gl_FragCoord.xy/uPixelSize;
    vec2 cell = floor(grid);
    vec2 grain = abs(fract(grid)-0.5);
    float square = 1.0-step(0.22,max(grain.x,grain.y));
    float threshold = bayer4(cell);
    float strength = uTrail*(1.0-uHover);
    float waviness = 0.82+0.18*sin(cell.y*0.17+uTime*0.5);
    if(inside) {
      float edge = smoothstep(0.84,1.0,imageUv.x)*strength;
      float keep = step(threshold,clamp(1.0-edge*0.92,0.0,1.0));
      gl_FragColor = vec4(texel.rgb,uOpacity*mix(1.0,keep,edge));
    } else {
      float distance = max(0.0,imageUv.x-1.0);
      float tail = (1.0-smoothstep(0.0,0.55,distance))*strength;
      float vertical = smoothstep(-0.04,0.15,imageUv.y)*(1.0-smoothstep(0.85,1.04,imageUv.y));
      float density = tail*vertical*(0.14+ink*0.56)*waviness;
      float pixel = step(threshold,density)*square;
      gl_FragColor = vec4(vec3(0.30),pixel*tail*uOpacity*0.32);
      if(imageUv.x<1.0) discard;
    }
    if(gl_FragColor.a<0.008) discard;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const cleanFragmentShader = `
  uniform sampler2D uMap;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 imageUv = vUv;
    if(!gl_FrontFacing) imageUv.x = 1.0-imageUv.x;
    vec4 texel = texture2D(uMap,imageUv);
    gl_FragColor = vec4(texel.rgb,texel.a*uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

let renderer,scene,camera;
let cards=[];
let width=1,height=1,worldWidth=1,worldHeight=1;
let compact=false;
let frame=0,lastTick=0,motionTime=0,introStarted=0;
let paused=false,ready=false,indexCategory=null,hovered=null;
let pointerInside=false,pointerDown=null;
let protectedAreas=[];
const pointer=new THREE.Vector2(10,10);
const raycaster=new THREE.Raycaster();
const projected=new THREE.Vector3();
const goalQuaternion=new THREE.Quaternion();
const hoverQuaternion=new THREE.Quaternion();
const euler=new THREE.Euler();
const clamp=THREE.MathUtils.clamp;
const smooth=(a,b,x)=>THREE.MathUtils.smoothstep(x,a,b);
const seed=(i,n=0)=>{
  const s=Math.sin(i*127.1+n*311.7+7.3)*43758.5453;
  return s-Math.floor(s);
};
const damping=(value,target,speed,dt)=>THREE.MathUtils.lerp(value,target,1-Math.exp(-speed*dt));

function progress(value) {
  $('.loading-rule').style.setProperty('--loaded',String(value/100));
  $('.loading-rule').setAttribute('aria-valuenow',String(Math.round(value)));
  $('#loadPercent').textContent=`${Math.round(value)}%`;
}

function makeTexture(image,work,index) {
  const aspect=archive ? image.naturalWidth/image.naturalHeight : 0.78;
  const canvas=document.createElement('canvas');
  const max=640;
  let contentWidth,contentHeight;
  if(aspect>=1) {contentWidth=max;contentHeight=Math.round(max/aspect);}
  else {contentHeight=max;contentWidth=Math.round(max*aspect);}
  const border=0,caption=0;
  canvas.width=contentWidth+border*2;
  canvas.height=contentHeight+border*2+caption;
  const context=canvas.getContext('2d');
  context.fillStyle='#fdfdfc';context.fillRect(0,0,canvas.width,canvas.height);
  if(archive) context.drawImage(image,border,border,contentWidth,contentHeight);
  else {
    const sourceAspect=image.naturalWidth/image.naturalHeight;
    let sw=image.naturalWidth,sh=image.naturalHeight;
    if(sourceAspect>aspect) sw=sh*aspect;else sh=sw/aspect;
    context.drawImage(image,(image.naturalWidth-sw)/2,(image.naturalHeight-sh)/2,sw,sh,0,0,contentWidth,contentHeight);
  }
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  return {texture,aspect:canvas.width/canvas.height};
}

function addCard(work,image,index,total) {
  const {texture,aspect}=makeTexture(image,work,index);
  let h=(archive?1.30:1.80)*(0.92+seed(index,1)*0.16),w=h*aspect;
  const maxWidth=archive?1.85:2.30;
  if(w>maxWidth) {h*=maxWidth/w;w=maxWidth;}
  const uniforms={uMap:{value:texture},uOpacity:{value:0},uTime:{value:0},uTrail:{value:0.4},uHover:{value:0},uPixelSize:{value:3}};
  const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader:archive?cleanFragmentShader:fragmentShader,transparent:true,depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w*(archive?1:1.55),h*(archive?1:1.08)),material);
  mesh.position.x=archive?0:w*0.275;
  const group=new THREE.Group();group.add(mesh);scene.add(group);
  const card={work,group,mesh,uniforms,w,h,spiral:(index+.5)/total,angle:index/total*Math.PI*2-1.2,
    speed:0.047+seed(index,2)*0.021,phase:seed(index,3)*Math.PI*2,
    rotationSpeed:0.055+seed(index,4)*0.065,hover:0,emphasis:0,opacity:0};
  mesh.userData.card=card;cards.push(card);
}

function resize() {
  if(!renderer) return;
  width=host.clientWidth;height=host.clientHeight;compact=width<=760;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,compact?1.4:1.7));
  renderer.setSize(width,height,false);
  camera.aspect=width/height;camera.updateProjectionMatrix();
  worldHeight=2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.position.z;
  worldWidth=worldHeight*camera.aspect;
  if(archive) {
    const context=document.createElement('canvas').getContext('2d');
    context.font='13px Arial';
    const sentence=$('.introduction').textContent;
    const textWidth=context.measureText(sentence).width+sentence.length*13*.015;
    $('.identity').style.setProperty('--intro-size',`${Math.min(13,13*width*.63/textWidth)}px`);
  }
  const origin=stage.getBoundingClientRect();
  const protectedElements=archive?[...document.querySelectorAll('.identity h1,.identity .introduction')]:['.identity','.work-index'].map(selector=>$(selector)).filter(Boolean);
  protectedAreas=protectedElements.map(element=>{
    const range=document.createRange();range.selectNodeContents(element);
    const box=archive?range.getBoundingClientRect():element.getBoundingClientRect();
    return {left:box.left-origin.left,right:box.right-origin.left,top:box.top-origin.top,bottom:box.bottom-origin.top};
  });
  for(const card of cards)card.uniforms.uPixelSize.value=(compact?2.6:3)*renderer.getPixelRatio();
}

function setHovered(card) {
  if(hovered===card)return;
  hovered=card;
  host.style.cursor=card?'pointer':'default';
  if(!archive) {
    $('#artCaption').classList.toggle('is-visible',Boolean(card));
    if(card) {$('#captionTitle').textContent=card.work.title;$('#captionMedium').textContent=categoryNames[card.work.category];}
  }
  for(const link of document.querySelectorAll('.work-index [data-category]'))
    link.classList.toggle('is-emphasized',Boolean(card)&&link.dataset.category===card.work.category);
}

function updatePicking() {
  if(!pointerInside||indexCategory||!ready) {setHovered(null);return;}
  raycaster.setFromCamera(pointer,camera);
  const hits=raycaster.intersectObjects(cards.map(card=>card.mesh),false);
  const hit=hits.find(hit=>(archive||(hit.uv.x*1.55<=1&&hit.uv.y>0.037&&hit.uv.y<0.963))&&hit.object.userData.card.opacity>.35);
  setHovered(hit?.object.userData.card||null);
}

function compositionOpacity(card) {
  projected.copy(card.group.position).project(camera);
  const x=(projected.x*.5+.5)*width,y=(-projected.y*.5+.5)*height;
  let opacity=1;
  for(const area of protectedAreas) {
    const dx=Math.max(area.left-x,0,x-area.right),dy=Math.max(area.top-y,0,y-area.bottom);
    opacity=Math.min(opacity,archive?0.16+0.84*smooth(5,42,Math.hypot(dx,dy)):0.06+0.94*smooth(28,88,Math.hypot(dx,dy)));
  }
  return opacity;
}

function draw(now) {
  frame=0;
  if(document.hidden)return;
  const dt=lastTick?Math.min((now-lastTick)/1000,.05):1/60;lastTick=now;
  if(!paused&&!reduced.matches)motionTime+=dt;
  const raw=clamp((now-introStarted)/2400,0,1);
  const unfold=reduced.matches?1:1-Math.pow(1-raw,3);
  const introRotation=reduced.matches?0:(1-unfold)*-.45;
  const centerX=archive?0:compact?worldWidth*.035:worldWidth*.10;
  const centerY=archive?0:compact?-worldHeight*.18:worldHeight*.015;
  const rx=archive?worldWidth*.405:compact?worldWidth*.37:Math.min(3.85,worldWidth*.255);
  const ry=archive?worldHeight*.355:compact?worldHeight*.225:Math.min(2.5,worldHeight*.305);
  for(let i=0;i<cards.length;i++) {
    const card=cards[i];
    const filtered=indexCategory===card.work.category;
    card.hover=damping(card.hover,hovered===card?1:0,8,dt);
    card.emphasis=damping(card.emphasis,filtered?1:0,4,dt);
    if(!archive&&!paused&&!reduced.matches)card.angle+=card.speed*dt*(1-card.hover);
    // Travel from the distant inner rim along 1.5 turns to the near outer rim.
    // Fade only at the ends so recycling the artwork never visibly jumps.
    const travel=archive?(card.spiral+motionTime*.012)%1:card.spiral;
    const a=archive ? .45-travel*Math.PI*3 : card.angle+introRotation;
    const radius=archive?.74+.26*travel:1;
    let x=Math.cos(a)*rx*radius;
    let y=Math.sin(a)*ry*radius;
    const z=archive?-6.5+9.0*travel:Math.cos(a)*.65+Math.sin(motionTime*.13+card.phase)*.6;
    const perspectiveScale=archive?.78+.24*travel:1;
    const size=(compact?(archive?.57:.69):1)*perspectiveScale*(0.74+unfold*.26)*(1+card.hover*.13+card.emphasis*.06);
    if(archive) {
      // Keep the full two-line text area open, including the rotating print edges.
      const textHalfWidth=Math.max(...protectedAreas.map(area=>(area.right-area.left)/2));
      const projectedSize=camera.position.z/(camera.position.z-z)*size;
      const reserveX=textHalfWidth/width*worldWidth+card.w*projectedSize*.55+.10;
      const reserveY=worldHeight*.055+card.h*projectedSize*.55+.10;
      if(Math.abs(x)<reserveX&&Math.abs(y)<reserveY) {
        const clearance=Math.min(reserveX/Math.max(.001,Math.abs(x)),reserveY/Math.max(.001,Math.abs(y)));
        x*=clearance;y*=clearance;
      }
      // Position compensation leaves a centered oval opening while depth changes
      // the actual perspective and apparent image size along the spiral.
      const depthFactor=(camera.position.z-z)/camera.position.z;
      card.group.position.set(x*depthFactor,y*depthFactor,z+card.hover*.35);
    } else {
      const tilt=-.12;
      const driftX=Math.sin(motionTime*.16+card.phase)*.13;
      const driftY=Math.cos(motionTime*.19+card.phase)*.14;
      card.group.position.set(
        centerX+(x*Math.cos(tilt)-y*Math.sin(tilt)+driftX)*unfold+(i-cards.length/2)*.018*(1-unfold),
        centerY+(x*Math.sin(tilt)+y*Math.cos(tilt)+driftY)*unfold+(i%3)*.018*(1-unfold),
        z*unfold+card.hover*1.55+card.emphasis*.65+i*.003
      );
    }
    const rotationY=reduced.matches?Math.sin(card.phase)*.32:Math.sin(card.phase)*.58+motionTime*card.rotationSpeed;
    euler.set(Math.sin(motionTime*.17+card.phase)*.23*unfold,rotationY*unfold,(Math.sin(motionTime*.14+card.phase)*.16+Math.sin(card.phase)*.13)*unfold);
    goalQuaternion.setFromEuler(euler);
    goalQuaternion.slerp(hoverQuaternion,card.hover*.94);
    card.group.quaternion.slerp(goalQuaternion,1-Math.exp(-7*dt));
    card.group.scale.setScalar(size);
    const baseOpacity=indexCategory&&!filtered?.12:1;
    const recycleOpacity=archive?smooth(0,.045,travel)*(1-smooth(.95,1,travel)):1;
    const opacity=baseOpacity*(archive?recycleOpacity:compositionOpacity(card))*smooth(0,.12,raw);
    card.opacity=damping(card.opacity,opacity,6,dt);
    card.uniforms.uOpacity.value=card.opacity;
    card.uniforms.uHover.value=card.hover;
    card.uniforms.uTime.value=motionTime;
    card.uniforms.uTrail.value=reduced.matches?0:(.18+.58*Math.pow(Math.abs(Math.sin(rotationY)),2))*(.7+.3*Math.sin(motionTime*.23+card.phase));
  }
  scene.updateMatrixWorld();
  if(unfold>.95)updatePicking();
  renderer.render(scene,camera);
  frame=requestAnimationFrame(draw);
}

function start() {if(!frame&&!document.hidden){lastTick=0;frame=requestAnimationFrame(draw);}}
function replay() {
  if(!ready)return;
  introStarted=performance.now()+120;setHovered(null);motionTime=0;
  document.body.classList.remove('is-open');
  setTimeout(()=>document.body.classList.add('is-open'),140);
  start();
}

host.addEventListener('pointermove',event=>{
  if(event.pointerType==='touch')return;
  const box=host.getBoundingClientRect();
  pointer.set((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1);pointerInside=true;
});
host.addEventListener('pointerleave',()=>{pointerInside=false;setHovered(null);});
host.addEventListener('pointerdown',event=>{
  const box=host.getBoundingClientRect();
  pointer.set((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1);pointerInside=true;updatePicking();
  pointerDown={x:event.clientX,y:event.clientY,card:hovered};
});
host.addEventListener('pointerup',event=>{
  if(pointerDown?.card&&Math.hypot(event.clientX-pointerDown.x,event.clientY-pointerDown.y)<8)location.href=pointerDown.card.work.href;
  pointerDown=null;
});
for(const link of document.querySelectorAll('[data-category]')) {
  const select=()=>{indexCategory=link.dataset.category;setHovered(null);};
  const clear=()=>{indexCategory=null;};
  link.addEventListener('pointerenter',select);link.addEventListener('pointerleave',clear);
  link.addEventListener('focus',select);link.addEventListener('blur',clear);
}
$('#replayIntro')?.addEventListener('click',replay);
$('#toggleMotion')?.addEventListener('click',()=>{
  paused=!paused;$('#toggleMotion').textContent=paused?'Resume motion':'Pause motion';
  $('#toggleMotion').setAttribute('aria-pressed',String(paused));
});
const about=$('#aboutDialog');
document.querySelectorAll('.about-trigger').forEach(button=>button.addEventListener('click',()=>about.showModal()));
$('#closeAbout').addEventListener('click',()=>about.close());
about.addEventListener('click',event=>{if(event.target===about)about.close();});
window.addEventListener('resize',resize,{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;lastTick=0;}else if(ready)start();});
function syncMotionPreference() {
  const control=$('#toggleMotion');
  if(control) {control.disabled=reduced.matches;control.textContent=reduced.matches?'Reduced motion':paused?'Resume motion':'Pause motion';}
  if(reduced.matches&&ready)document.body.classList.add('is-open');
}
reduced.addEventListener('change',syncMotionPreference);syncMotionPreference();

async function initialize() {
  try {
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.setClearColor(0xfdfdfc,0);
    host.append(renderer.domElement);
    renderer.domElement.setAttribute('aria-hidden','true');
    scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(40,1,.1,60);camera.position.z=11;
    resize();
    try {
      const response=await fetch('alt/photography-layouts.json',{cache:'no-store'});
      if(response.ok){const settings=await response.json();for(const work of works){const title=settings.projects?.[work.id]?.texts?.title?.content;if(title)work.title=title;}}
    }catch(error){console.info('Using project titles from the demo collection.');}
    const selection=compact&&!archive?[0,1,3,4,6,8,9,11,14].map(index=>works[index]):works;
    let loaded=0;
    const images=await Promise.all(selection.map(work=>new Promise(resolve=>{
      const image=new Image();image.decoding='async';
      image.onload=()=>{loaded++;progress(loaded/selection.length*100);resolve({work,image});};
      image.onerror=()=>{loaded++;progress(loaded/selection.length*100);resolve(null);};
      image.src=work.src;
    })));
    const available=images.filter(Boolean);
    if(!available.length)throw new Error('No artwork images could load.');
    available.forEach(({work,image},index)=>addCard(work,image,index,available.length));
    host.setAttribute('aria-label',`${available.length} floating artworks. Select an image to open its portfolio section.`);
    resize();renderer.compile(scene,camera);
    ready=true;document.body.classList.add('is-ready');
    $('#loadMessage').setAttribute('aria-hidden','true');
    progress(100);replay();
  }catch(error) {
    console.error('Homepage motion preview:',error);
    document.body.classList.add('is-ready','is-open');
    const fallback=$('#fallbackWorks');fallback.hidden=false;
    for(const work of archive?works:works.slice(0,6)){
      const link=document.createElement('a');link.href=work.href;
      const image=new Image();image.src=work.src;image.alt=work.title;link.append(image);fallback.append(link);
    }
    if($('#replayIntro'))$('#replayIntro').disabled=true;
    if($('#toggleMotion'))$('#toggleMotion').disabled=true;
  }
}
initialize();
