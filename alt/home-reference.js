import * as THREE from '../vendor/three.module.min.js';
import {homeCardLinks} from './home-card-links.js?v=20261108-years-2';

const $=selector=>document.querySelector(selector);
const host=$('#artworkCanvas');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const continuous=document.documentElement.dataset.homeLayout==='continuous';
const works=Object.entries(homeCardLinks).map(([filename,project])=>({
 ...project,filename,src:`assets/covers/web/${filename}`,
 href:project.type==='photo'
  ?`alt/alt-home.html?photo=${encodeURIComponent(project.project)}#photography`
  :project.type==='film'
   ?`alt/alt-home.html?film=${encodeURIComponent(project.project)}#videography`
   :'alt/alt-home.html#graphic-design'
}));
function openWork(work){
 if(continuous&&(work.type==='film'||work.type==='photo')){
  window.dispatchEvent(new CustomEvent('portfolio:preview',{detail:{section:work.type==='film'?'videography':'photography',project:work.project}}));
 }else if(continuous&&work.type==='design'){
  window.dispatchEvent(new CustomEvent('portfolio:jump',{detail:{id:'graphic-design'}}));
 }else location.href=new URL(work.href,document.baseURI).href;
}
const seed=(index,offset=0)=>{const n=Math.sin(index*127.1+offset*311.7+7.3)*43758.5453;return n-Math.floor(n);};
const smooth=THREE.MathUtils.smoothstep;
const clamp=THREE.MathUtils.clamp;
const vertexShader=`
 varying vec2 vUv;
 void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;
const fragmentShader=`
 uniform sampler2D uMap;
 uniform float uOpacity;
 uniform float uMotion;
 uniform float uDirection;
 varying vec2 vUv;
 vec4 sampleImage(vec2 uv) {
   if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0)return vec4(0.0);
   if(!gl_FrontFacing)uv.x=1.0-uv.x;
   return texture2D(uMap,uv);
 }
 void main(){
   vec2 uv=vec2((vUv.x-.25)*2.0,(vUv.y-.11)/.78);
   vec4 sharp=sampleImage(uv);
   vec3 smear=vec3(0.0);float alpha=0.0;float totalWeight=0.0;
   for(int i=0;i<17;i++){
     float f=float(i)/16.0;
     vec2 shift=vec2((f-.5)*uMotion*.36*uDirection,0.0);
     vec4 middle=sampleImage(uv+shift);
     vec4 red=sampleImage(uv+shift+vec2(.055*uMotion,0.0));
     vec4 blue=sampleImage(uv+shift-vec2(.055*uMotion,0.0));
     float weight=1.0-abs(f-.5)*.8;
     smear+=vec3(red.r*red.a,middle.g*middle.a,blue.b*blue.a)*weight;
     alpha+=middle.a*weight;totalWeight+=weight;
   }
   float blurAlpha=alpha/totalWeight;
   vec3 blurColor=smear/max(alpha,.001);
   float mixAmount=smoothstep(.05,.75,uMotion);
   float a=mix(sharp.a,blurAlpha,mixAmount)*uOpacity;
   vec3 rgb=mix(sharp.rgb,blurColor,mixAmount);
   if(a<.006)discard;
   gl_FragColor=vec4(rgb,a);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
 }
`;
let renderer,scene,camera,cards=[];
let width=1,height=1,worldWidth=1,worldHeight=1,compact=false;
let frame=0,last=0,time=0,entranceTime=0,ready=false,hovered=null,inside=false,down=null,onScreen=true;
const pointer=new THREE.Vector2(10,10);
const raycaster=new THREE.Raycaster();
const goal=new THREE.Quaternion(),face=new THREE.Quaternion(),euler=new THREE.Euler();

function updateCathy(){
 const cycle=time%4;
 $('#cathyWord').classList.toggle('is-shifting',!reduced.matches&&cycle>2.1&&cycle<2.8);
}

function resize(){
 if(!renderer)return;
 width=host.clientWidth;height=host.clientHeight;compact=width<=760;
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,compact?1.35:1.65));renderer.setSize(width,height,false);
 camera.aspect=width/height;camera.updateProjectionMatrix();
 worldHeight=2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.position.z;
 worldWidth=worldHeight*camera.aspect;
}
function textureFor(image){
 const ratio=image.naturalWidth/image.naturalHeight;
 const canvas=document.createElement('canvas');
 canvas.width=Math.round(ratio>=1?800:800*ratio);canvas.height=Math.round(ratio>=1?800/ratio:800);
 canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
 return {texture,ratio};
}
function addCard(work,image,index,total){
 const {texture,ratio}=textureFor(image);
 let h=.98*(.88+.24*seed(index,1)),w=h*ratio;
 if(w>1.48){h*=1.48/w;w=1.48;}
 const uniforms={uMap:{value:texture},uOpacity:{value:0},uMotion:{value:0},uDirection:{value:1}};
 const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,side:THREE.DoubleSide});
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w*2,h/.78),material);
 const group=new THREE.Group();group.add(mesh);scene.add(group);
 const card={work,group,mesh,uniforms,w,h,angle:index*2.399963229728653,phase:seed(index,2)*Math.PI*2,spin:(.45+seed(index,3)*.9)*(index%3===0?-1:1),flight:(index+.5)/total,flightSpeed:.066+seed(index,4)*.027,orbitSpeed:.22+seed(index,5)*.14,hover:0};
 mesh.userData.card=card;cards.push(card);
}
function setHover(card){hovered=card;host.style.cursor=card?'pointer':'default';}
function pick(){
 if(!inside||!ready){setHover(null);return;}
 raycaster.setFromCamera(pointer,camera);
 const hits=raycaster.intersectObjects(cards.map(card=>card.mesh),false);
 const hit=hits.find(hit=>hit.uv.x>.25&&hit.uv.x<.75&&hit.uv.y>.11&&hit.uv.y<.89&&hit.object.material.uniforms.uOpacity.value>.4);
 setHover(hit?.object.userData.card||null);
}
function draw(now){
 frame=0;if(document.hidden||!onScreen)return;
 const dt=last?Math.min((now-last)/1000,.05):1/60;last=now;
 if(!reduced.matches)time+=dt;
 const opening=reduced.matches?1:clamp((now-entranceTime)/2150,0,1);
 const spread=1-Math.pow(1-opening,3);
 const rx=worldWidth*(compact?.51:.445),ry=worldHeight*(compact?.36:.43);
 for(let i=0;i<cards.length;i++){
  const card=cards[i];
  card.hover=THREE.MathUtils.lerp(card.hover,hovered===card?1:0,1-Math.exp(-7*dt));
  if(!reduced.matches){
   const momentum=1-card.hover*.97;
   card.flight=(card.flight+dt*card.flightSpeed*momentum)%1;
   card.angle+=dt*card.orbitSpeed*momentum;
  }
  const progress=card.flight;
  // A continuous outward flight: every card is born far behind the center,
  // approaches the camera, then fades at the outer edge before recycling.
  const outward=Math.pow(progress,1.20);
  const radial=.045+.66*outward;
  const a=card.angle+progress*1.45+Math.sin(time*.55+card.phase)*.18;
  const drift=outward*(.035+.025*Math.sin(time*.61+card.phase));
  const x=Math.cos(a)*rx*radial+Math.sin(time*.91+card.phase)*worldWidth*drift;
  const y=Math.sin(a)*ry*radial+Math.cos(time*.83+card.phase)*worldHeight*drift;
  const z=-10+15*progress;
  card.group.position.set(x*(.28+spread*.72),y*(.28+spread*.72),z);
  const spin=reduced.matches?Math.sin(card.phase)*.4:card.phase+time*card.spin;
  euler.set(Math.sin(time*.67+card.phase)*.65,spin,Math.sin(time*.76+card.phase)*.58);
  goal.setFromEuler(euler);goal.slerp(face,card.hover*.98);
  card.group.quaternion.slerp(goal,1-Math.exp(-9*dt));
  const scale=(compact?.65:1)*(.82+.18*progress)*(.4+.6*spread)*(1+card.hover*.12);
  card.group.scale.setScalar(scale);
  const turn=Math.pow(Math.abs(Math.sin(spin)),2);
  card.uniforms.uMotion.value=reduced.matches?0:turn*(1-card.hover)*(.55+.45*Math.abs(Math.cos(time*.6+card.phase)));
  card.uniforms.uDirection.value=card.spin>0?1:-1;
  const flightFade=smooth(progress,0,.065)*(1-smooth(progress,.91,1));
  card.uniforms.uOpacity.value=(.60+.40*progress)*flightFade*smooth(opening,0,.18);
 }
 updateCathy();
 scene.updateMatrixWorld();if(opening>.7)pick();
 renderer.render(scene,camera);frame=requestAnimationFrame(draw);
}
function start(){if(!frame&&!document.hidden&&onScreen){last=0;frame=requestAnimationFrame(draw);}}
function pointerAt(event){const box=host.getBoundingClientRect();pointer.set((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1);inside=true;}
host.addEventListener('pointermove',event=>{if(event.pointerType!=='touch')pointerAt(event);});
host.addEventListener('pointerleave',()=>{inside=false;setHover(null);});
host.addEventListener('pointerdown',event=>{pointerAt(event);pick();down={card:hovered,x:event.clientX,y:event.clientY};});
host.addEventListener('pointerup',event=>{
 if(down?.card&&Math.hypot(down.x-event.clientX,down.y-event.clientY)<8){
  openWork(down.card.work);
 }
 down=null;
});
new IntersectionObserver(([entry])=>{
 onScreen=entry.isIntersecting;
 if(!onScreen){cancelAnimationFrame(frame);frame=0;last=0;}
 else if(ready)start();
},{rootMargin:'100px 0px'}).observe(host);
function reveal(){
 resize();document.body.classList.add('is-loaded','is-revealed');
 entranceTime=performance.now();ready=true;start();
 $('#loadingStatus').textContent=`Portfolio ready. ${cards.length} images loaded.`;
 window.PortfolioLoading?.finish('home');
}
const about=$('#aboutDialog');
const aboutButton=$('#aboutButton');
if(about && aboutButton?.tagName==='BUTTON') {
 aboutButton.addEventListener('click',()=>about.showModal());
 $('#closeAbout')?.addEventListener('click',()=>about.close());
 about.addEventListener('click',event=>{if(event.target===about)about.close();});
}
window.addEventListener('resize',resize,{passive:true});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){cancelAnimationFrame(frame);frame=0;}
 else if(ready){start();}
});
reduced.addEventListener('change',updateCathy);
async function initialize(){
 try{
  renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0xffffff,0);
  host.append(renderer.domElement);renderer.domElement.setAttribute('aria-hidden','true');
  scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(43,1,.1,60);camera.position.z=10;
  resize();let loaded=0;
  const initial=works.map((work,index)=>({work,index})).filter(({index})=>index%4===0);
  const load=({work,index},critical=false)=>new Promise(resolve=>{
   const image=new Image();image.decoding='async';image.fetchPriority=critical?'high':'low';
   image.onload=()=>{addCard(work,image,index,works.length);loaded++;if(critical)window.PortfolioLoading?.update('home',Math.round(loaded/initial.length*95));host.setAttribute('aria-label',`${cards.length} floating portfolio images. Click an image to preview its project.`);resolve();};
   image.onerror=()=>resolve();image.src=work.src;
  });
  await Promise.all(initial.map(item=>load(item,true)));
  if(!cards.length)throw new Error('Portfolio images could not load.');
  renderer.compile(scene,camera);reveal();
  const remaining=works.map((work,index)=>({work,index})).filter(({index})=>index%4!==0);
  async function next(){while(remaining.length){await load(remaining.shift());$('#loadingStatus').textContent=`Portfolio ready. ${cards.length} images loaded.`;}}
  await Promise.all([next(),next(),next()]);
 }catch(error){
  console.error('Portfolio gallery:',error);
  const fallback=$('#fallbackGallery');fallback.hidden=false;
  let loaded=0;
  const fallbackLoads=[];
  for(const work of works){
   const a=document.createElement('a');a.href=work.href;
   a.setAttribute('aria-label',`Open ${work.title} (${work.filename})`);
   a.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();openWork(work);
   });
   const image=new Image();
   fallbackLoads.push(new Promise(resolve=>{let settled=false;const finish=()=>{if(settled)return;settled=true;loaded++;window.PortfolioLoading?.update('home',Math.round(loaded/works.length*95));resolve();};image.onload=finish;image.onerror=finish;}));
   image.src=work.src;image.alt=work.title;a.append(image);fallback.append(a);
  }
  await Promise.all(fallbackLoads);
  document.body.classList.add('is-loaded','is-revealed');$('#loadingStatus').textContent='Portfolio loaded in still image mode.';
  window.PortfolioLoading?.finish('home');
 }
}
initialize();
