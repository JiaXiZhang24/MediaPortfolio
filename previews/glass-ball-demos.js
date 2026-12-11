import * as THREE from '../vendor/three.module.js';

// Isolated studies: no imports from, or writes to, the live portfolio settings.
const vertexShader = `
  varying vec2 vUv;
  void main(){
    vUv=vec2(uv.x,1.-uv.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const fragmentShader = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uPhoto;
  uniform float uAspect, uTime, uEffect;
  vec2 cover(vec2 uv){return (uv-.5)*vec2(min(1.,1./uAspect),min(1.,uAspect))+.5;}
  vec3 samplePhoto(vec2 uv,float blur,vec2 split){
    uv=cover(uv);
    vec3 c=texture2D(uPhoto,uv).rgb*.40;
    c+=texture2D(uPhoto,uv+vec2(blur,0.)).rgb*.15;
    c+=texture2D(uPhoto,uv-vec2(blur,0.)).rgb*.15;
    c+=texture2D(uPhoto,uv+vec2(0.,blur)).rgb*.15;
    c+=texture2D(uPhoto,uv-vec2(0.,blur)).rgb*.15;
    vec3 dispersed=vec3(texture2D(uPhoto,uv+split).r,c.g,texture2D(uPhoto,uv-split).b);
    return mix(c,dispersed,.45);
  }
  // A rounded rectangle in polar coordinates bows with the sphere's surface.
  // This is a solid softbox reflection, without window dividers or dark shading.
  float panel(float r,float angle,float center,float radius,vec2 size,float soft){
    float a=atan(sin(angle-center),cos(angle-center));
    vec2 q=abs(vec2(r-radius,a*radius))-size+vec2(.022);
    float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.022;
    return 1.-smoothstep(-soft,soft,d);
  }
  vec3 screenLight(vec3 base,vec3 light,float strength){return 1.-(1.-base)*(1.-light*strength);}
  void main(){
    vec2 p=(vUv-.5)*2.26;
    float r=length(p),a=atan(-p.y,p.x);
    if(r>1.10)discard;
    float t=uTime*.30;
    float drift=.024*sin(t*.47);
    float z=sqrt(max(0.,1.-min(r*r,1.)));
    float edge=pow(1.-z,2.1);
    vec3 spectrum=.68+.26*cos(a*1.4+t*.33+vec3(0.,2.1,4.2));
    float blur=.0022,refraction=.30,opacity=.98,softEdge=.018;
    if(uEffect>2.5&&uEffect<3.5){blur=.013;refraction=.39;opacity=.92;softEdge=.055;}
    if(uEffect>3.5){blur=.004;softEdge=.04;}
    if(uEffect>.5&&uEffect<1.5){blur=.001;refraction=.20;}
    vec2 lens=p*(1.-refraction+refraction*z);
    float dispersion=(uEffect>1.5&&uEffect<2.5)?.016:.003;
    vec3 color=samplePhoto(.5+lens*.5,blur,p*dispersion*pow(r,3.));
    float halo=0.;
    if(uEffect>1.5&&uEffect<2.5){
      color=mix(color,spectrum,edge*.24);
      halo=exp(-pow((r-.988)/.042,2.))*.17;
    }
    if(uEffect>2.5&&uEffect<3.5){color=mix(color,vec3(.93,.95,.98),.19+.10*edge);}
    if(uEffect>3.5){
      vec2 direction=p/max(r,.001);
      vec3 trail=vec3(0.);
      for(int i=0;i<11;i++){
        float f=float(i)/10.;
        float turn=(f-.5)*.035;
        vec2 ray=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*direction;
        trail+=texture2D(uPhoto,cover(.5+ray*(.53+(r-.56)*.34+sin(f*25.)*.018)*.5)).rgb/11.;
      }
      trail=mix(trail,spectrum,.17);
      color=mix(color,trail,smoothstep(.56,.95,r)*.74);
      color=screenLight(color,spectrum,edge*.18);
      halo=(.11+.12*dot(trail,vec3(.2126,.7152,.0722)))*smoothstep(.80,1.,r)*(1.-smoothstep(.99,1.10,r));
    }
    float white=0.,rainbow=0.;
    if(uEffect<.5){
      // Reference: one panel on the upper right, another on the lower left.
      white=panel(r,a,-.74+drift,.81,vec2(.085,.34),.016)*.88;
      white+=panel(r,a,2.31+drift,.80,vec2(.09,.32),.012)*.94;
      white+=panel(r,a,2.35+drift,.956,vec2(.010,.38),.009)*.45;
    }else if(uEffect<1.5){
      white=panel(r,a,-.50+drift,.948,vec2(.014,.50),.006)*.98;
      white+=panel(r,a,2.76+drift,.947,vec2(.018,.34),.008)*.98;
      white+=panel(r,a,-1.65+drift,.90,vec2(.021,.12),.012)*.65;
    }else if(uEffect<2.5){
      white=panel(r,a,-.76+drift,.83,vec2(.055,.36),.012)*.90;
      white+=panel(r,a,2.30+drift,.87,vec2(.048,.32),.012)*.92;
      rainbow=panel(r,a,-.76+drift,.83,vec2(.105,.40),.027)*.48;
      rainbow+=panel(r,a,2.30+drift,.87,vec2(.095,.37),.024)*.40;
    }else if(uEffect<3.5){
      white=panel(r,a,-.86+drift,.77,vec2(.14,.36),.065)*.76;
      white+=panel(r,a,2.28+drift,.81,vec2(.13,.34),.050)*.86;
      white+=panel(r,a,-1.00+drift,.955,vec2(.025,.52),.028)*.28;
      rainbow=exp(-pow((r-.95)/.08,2.))*.15;
    }else{
      white=panel(r,a,-.66+drift,.86,vec2(.052,.34),.018)*.84;
      white+=panel(r,a,2.39+drift,.89,vec2(.035,.31),.015)*.88;
      rainbow=panel(r,a,-.66+drift,.86,vec2(.085,.38),.035)*.25;
    }
    color=screenLight(color,spectrum,min(rainbow,.70));
    color=mix(color,vec3(1.),min(white,.99));
    float alpha=opacity*(1.-smoothstep(1.-softEdge,1.,r));
    float total=alpha+halo*(1.-alpha);
    color=(color*alpha+spectrum*halo*(1.-alpha))/max(total,.001);
    gl_FragColor=vec4(color,total);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const hosts=[...document.querySelectorAll('.ball')];
const detail=document.querySelector('#detail');
const select=document.querySelector('#photo');
const status=document.querySelector('#status');
const motion=document.querySelector('#motion');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let paused=reduced.matches, selected=0, returnFocus=null, clock=0, previous=0, lastPaint=0, raf=0, loadVersion=0;
motion.textContent=paused?'Play motion':'Pause motion';
const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.setClearColor(0xffffff,0);
renderer.domElement.className='glass-canvas';
renderer.domElement.setAttribute('aria-hidden','true');
document.body.append(renderer.domElement);
const camera=new THREE.OrthographicCamera(0,1,0,1,-10,10);
const scene=new THREE.Scene();
const geometry=new THREE.PlaneGeometry(1,1);
const blank=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);
blank.colorSpace=THREE.SRGBColorSpace;blank.needsUpdate=true;
const records=hosts.map(host=>{
  const material=new THREE.ShaderMaterial({vertexShader,fragmentShader,
    uniforms:{uPhoto:{value:blank},uAspect:{value:1},uTime:{value:0},uEffect:{value:+host.dataset.effect}},
    transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;scene.add(mesh);
  return {host,mesh,uniforms:material.uniforms};
});
let photoTexture=null;
function resize(){
  renderer.setPixelRatio(Math.max(1,Math.min(devicePixelRatio||1,1.65)));
  renderer.setSize(innerWidth,innerHeight,false);
  camera.right=innerWidth;camera.bottom=innerHeight;camera.updateProjectionMatrix();
  requestPaint();
}
function paint(now){
  raf=0;
  if(document.hidden)return;
  if(!paused&&now-lastPaint<1000/30){requestPaint();return;}
  if(!paused&&previous)clock+=Math.min((now-previous)/1000,.1);
  previous=now;lastPaint=now;
  for(const {host,mesh,uniforms} of records){
    const isDetail=host.classList.contains('detail-ball');
    const rect=host.getBoundingClientRect();
    mesh.visible=photoTexture!==null&&(detail.hidden?!isDetail:isDetail)&&rect.bottom>0&&rect.top<innerHeight;
    if(!mesh.visible)continue;
    mesh.position.set(rect.left+rect.width/2,rect.top+rect.height/2,0);
    mesh.scale.set(rect.width*1.13,rect.height*1.13,1);
    uniforms.uEffect.value=+host.dataset.effect;
    uniforms.uTime.value=clock;
  }
  renderer.render(scene,camera);
  if(!paused)requestPaint();
}
function requestPaint(){if(!raf)raf=requestAnimationFrame(paint);}
async function loadPhoto(){
  const version=++loadVersion;
  status.textContent='Loading photograph…';
  const src=`../assets/photography/projects/${select.value}/cover.jpg`;
  const image=new Image();image.src=src;
  try{
    await image.decode();if(version!==loadVersion)return;
    const aspect=image.naturalWidth/image.naturalHeight;
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(aspect>=1?1000:1000*aspect);
    canvas.height=Math.round(aspect>=1?1000/aspect:1000);
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    texture.generateMipmaps=false;texture.minFilter=THREE.LinearFilter;
    for(const {host,uniforms} of records){
      uniforms.uPhoto.value=texture;uniforms.uAspect.value=aspect;
      host.querySelector('img').src=src;host.querySelector('img').alt=select.selectedOptions[0].text;
      host.dataset.ready='true';
    }
    const old=photoTexture;photoTexture=texture;old?.dispose();
    status.textContent='Same photograph in every study. Click a ball to inspect it larger.';
    requestPaint();
  }catch(error){status.textContent='Could not load this photograph. Please try another.';console.error(error);}
}
function openDetail(index){
  selected=(index+5)%5;
  const article=document.querySelectorAll('.study')[selected];
  document.querySelector('#detail-title').textContent=article.querySelector('h2').textContent;
  document.querySelector('#detail-number').textContent=`Study 0${selected+1} / 05`;
  document.querySelector('#detail-caption').textContent=article.querySelector('p').textContent;
  document.querySelector('.detail-ball').dataset.effect=selected;
  detail.hidden=false;renderer.domElement.classList.add('detail-open');
  document.body.style.overflow='hidden';
  document.querySelector('main').inert=true;document.querySelector('.masthead').inert=true;
  document.querySelector('#close').focus({preventScroll:true});requestPaint();
}
function closeDetail(){
  detail.hidden=true;renderer.domElement.classList.remove('detail-open');document.body.style.overflow='';
  document.querySelector('main').inert=false;document.querySelector('.masthead').inert=false;
  returnFocus?.focus({preventScroll:true});requestPaint();
}
hosts.slice(0,5).forEach((host,index)=>host.addEventListener('click',()=>{returnFocus=host;openDetail(index);}));
document.querySelector('#close').addEventListener('click',closeDetail);
document.querySelector('#previous').addEventListener('click',()=>openDetail(selected-1));
document.querySelector('#next').addEventListener('click',()=>openDetail(selected+1));
document.addEventListener('keydown',event=>{
  if(detail.hidden)return;
  if(event.key==='Escape')closeDetail();
  if(event.key==='ArrowLeft')openDetail(selected-1);
  if(event.key==='ArrowRight')openDetail(selected+1);
  if(event.key==='Tab'){
    const buttons=[...detail.querySelectorAll('button')];
    if(event.shiftKey&&document.activeElement===buttons[0]){buttons.at(-1).focus();event.preventDefault();}
    else if(!event.shiftKey&&document.activeElement===buttons.at(-1)){buttons[0].focus();event.preventDefault();}
  }
});
motion.addEventListener('click',()=>{paused=!paused;previous=0;motion.textContent=paused?'Play motion':'Pause motion';requestPaint();});
select.addEventListener('change',loadPhoto);
addEventListener('resize',resize);
addEventListener('scroll',requestPaint,{passive:true});
document.addEventListener('visibilitychange',()=>{previous=0;requestPaint();});
reduced.addEventListener('change',()=>{paused=reduced.matches;motion.textContent=paused?'Play motion':'Pause motion';requestPaint();});
renderer.domElement.addEventListener('webglcontextlost',()=>{
  paused=true;hosts.forEach(host=>delete host.dataset.ready);
  status.textContent='WebGL preview interrupted. Reload to restore the glass effects.';
});
resize();loadPhoto();
