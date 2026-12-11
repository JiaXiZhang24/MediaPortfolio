const root=document.documentElement;
const header=document.querySelector('.home-header');
const panels=[...document.querySelectorAll('.portfolio-panel')];
const embeds=panels.filter(panel=>panel.dataset.sectionSource);
const frames=new Map();
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const baseURL=new URL('../',location.href);
let scrollFrame=0,pendingScroll=0,active='home',navigationTarget=null;

function measureHeader(){root.style.setProperty('--home-header-height',`${header.getBoundingClientRect().height}px`);}
new ResizeObserver(measureHeader).observe(header);measureHeader();

function setActive(id){
  if(active===id)return;
  active=id;
  for(const link of header.querySelectorAll('[data-section-link]')){
    const current=link.dataset.sectionLink===id;
    link.classList.toggle('is-current',current);
    if(current)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
  }
}

function updateVisible(){
  const headerHeight=header.getBoundingClientRect().height;
  const middle=headerHeight+(innerHeight-headerHeight)*.5;
  let nearest=panels[0],distance=Infinity;
  for(const panel of panels){
    const rect=panel.getBoundingClientRect();
    const d=rect.top<=middle&&rect.bottom>=middle?0:Math.min(Math.abs(rect.top-middle),Math.abs(rect.bottom-middle));
    if(d<distance){nearest=panel;distance=d;}
    const visible=rect.bottom>headerHeight+1&&rect.top<innerHeight-1;
    const record=frames.get(panel.id);
    if(record&&record.visible!==visible){
      record.visible=visible;
      record.iframe.contentWindow?.postMessage({type:'portfolio:visibility',active:visible},location.origin);
    }
  }
  setActive(nearest.id);
}

function jump(id,behavior=reduced.matches?'auto':'smooth'){
  const panel=document.getElementById(id);
  if(!panels.includes(panel))return;
  if(panel.dataset.sectionSource){navigationTarget=frames.get(id)?.ready?null:id;loadSection(panel);}else navigationTarget=null;
  const top=id==='home'?0:panel.getBoundingClientRect().top+scrollY-header.getBoundingClientRect().height;
  window.scrollTo({top,behavior});
  const url=new URL(location.href);url.hash=id;
  history.replaceState(history.state,'',url);
}

document.addEventListener('click',event=>{
  const link=event.target.closest('a');
  if(!link||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const url=new URL(link.href);
  if(url.origin!==location.origin||url.pathname!==location.pathname||!url.hash)return;
  if(!panels.some(panel=>`#${panel.id}`===url.hash))return;
  event.preventDefault();jump(url.hash.slice(1));
});
addEventListener('portfolio:jump',event=>jump(event.detail.id));
const filmProjects=new Set(['surveillance','bad-film','white-christmas','roaming','kinoeyes','loading','escape']);
const photoProjects=new Set(['war-2026','dreamcore-georgia','analog-photography','botanic-gardens','australia-australia','kidcore-belfast','tai-yuan-road','luna-luna']);
async function previewProject(section,project){
  const projects=section==='videography'?filmProjects:section==='photography'?photoProjects:null;
  if(!projects?.has(project))return;
  const panel=document.getElementById(section);
  jump(section,'instant');
  await loadSection(panel);
  // Recheck the target after lazy loading has settled the section layout.
  jump(section,'instant');
  const frame=frames.get(section);
  if(frame?.ready)frame.iframe.contentWindow.postMessage({type:'portfolio:preview-project',project},location.origin);
}
addEventListener('portfolio:preview',event=>previewProject(event.detail?.section,event.detail?.project));
addEventListener('hashchange',()=>jump(location.hash.slice(1)));
addEventListener('scroll',()=>{
  if(scrollFrame)return;
  scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;updateVisible();});
},{passive:true});
addEventListener('resize',updateVisible,{passive:true});

function failSection(panel,record,error){
  if(record.ready)return;
  clearTimeout(record.loadingTimeout);panel.classList.add('is-error');
  const status=panel.querySelector('[data-section-loading]');
  if(status){status.removeAttribute('role');status.textContent='This section could not load.';}
  window.PortfolioLoading?.fail(panel.id);record.resolveReady?.();
  console.warn(`Could not load ${panel.id} in the home page.`,error);
}

async function loadSection(panel){
  if(frames.has(panel.id))return frames.get(panel.id).promise;
  const iframe=document.createElement('iframe');
  iframe.title=`${panel.querySelector('h2').textContent} portfolio`;
  const record={iframe,promise:null,visible:true};frames.set(panel.id,record);
  const sectionReady=new Promise(resolve=>{record.resolveReady=resolve;});
  record.loadingTimeout=setTimeout(()=>failSection(panel,record,new Error('Section loading timed out.')),180000);
  window.PortfolioLoading?.update(panel.id,0);
  record.promise=(async()=>{
    try{
      // Reuse the current canonical markup on every visit. Nothing is written
      // into those standalone files, and shared scripts/assets stay shared.
      const response=await fetch(new URL(panel.dataset.sectionSource,baseURL),{cache:'no-cache'});
      if(!response.ok)throw new Error(`Section returned HTTP ${response.status}`);
      const doc=new DOMParser().parseFromString(await response.text(),'text/html');
      window.PortfolioLoading?.update(panel.id,15);
      doc.documentElement.dataset.homeSection=panel.id;
      let base=doc.querySelector('base');
      if(!base){base=doc.createElement('base');doc.head.prepend(base);}
      base.href=baseURL.href;
      for(const script of doc.querySelectorAll('script')){
        if(script.src.includes('page-transition.js')||(!script.src&&script.textContent.includes('page-transition-pending')))script.remove();
      }
      doc.documentElement.classList.remove('page-transition-pending','page-transition-running');
      if(['photography','videography','graphic-design'].includes(panel.id)){
        const title=doc.createElement('h2');
        title.className='embedded-section-title';title.textContent=panel.id==='photography'?'photography':panel.querySelector('h2').textContent;
        const stage=doc.querySelector({photography:'.project-caption',videography:'#carousel','graphic-design':'.zine-heading'}[panel.id]);
        if(panel.id==='photography'){
          const current=doc.querySelector('#activeTitle'),project=doc.createElement('h3');
          for(const attribute of current.attributes)project.setAttribute(attribute.name,attribute.value);
          project.textContent=current.textContent;current.replaceWith(project);
          // Growing the oval should not also grow the surrounding thumbnails.
          doc.querySelector('#orbitDiagram').dataset.orbitLayoutScale='.8925';
          doc.querySelector('#activeSubtitle').setAttribute('aria-hidden','true');
          const optics=doc.querySelector('script[src^="alt/photography-glass.js"]');
          if(optics){optics.src=new URL('alt/photography-glass.js?v=20261211-glass-restored-1',baseURL).href;doc.documentElement.dataset.glassExpected='true';}
        }
        stage?.prepend(title);
        if(panel.id==='photography'){
          stage.prepend(doc.querySelector('#activeTitle'));
          doc.querySelector('script[src^="photography.js"]').src=new URL('photography.js?v=20261211-clear-1',baseURL).href;
        }
        if(panel.id==='videography'){
          const word=doc.createElement('span');word.className='section-motion-word';
          word.dataset.homeLetterMotion='';word.setAttribute('aria-hidden','true');
          for(const letter of 'FILMs'){const character=doc.createElement('i');character.textContent=letter;word.append(character);}
          title.replaceChildren('short ',word);title.setAttribute('aria-label','short FILMs');
        }
        if(panel.id==='graphic-design'){
          title.textContent='graphic design';
          const year=stage.querySelector('.zine-heading__year');
          const note=stage.querySelector('.zine-heading__eyebrow');
          stage.querySelector('h1').before(year);
          note.textContent='A ZINE I MADE AT 16';stage.append(note);
        }
      }
      if(panel.id==='graphic-design'){
        // The zine opens first; poster originals and previews stay deferred until requested.
        for(const script of doc.querySelectorAll('script[src]'))if(/(?:three\.classic|graphic-design\.js|fragment-dither\.js)/.test(script.getAttribute('src')))script.remove();
        for(const image of doc.querySelectorAll('.fragment,.book-fallback')){image.dataset.bookSrc=image.getAttribute('src');image.removeAttribute('src');}
        for(const image of doc.querySelectorAll('#posterDesigns img')){
          const original=image.getAttribute('src');image.dataset.fullSrc=new URL(original,baseURL).href;
          const preview=original.endsWith('.svg')?original:original.replace(/assets\/(kpop|posters)\//,'assets/$1/previews/');
          image.dataset.designSrc=preview;image.removeAttribute('src');
        }
        const loader=doc.createElement('script');loader.src=new URL('alt/graphic-book-loader.js?v=20261211-zine-first-1',baseURL).href;loader.defer=true;doc.body.append(loader);
        doc.querySelector('script[src^="alt/graphic-projects.js"]').src=new URL('alt/graphic-projects.js?v=20261211-zine-first-1',baseURL).href;
      }
      if(panel.id==='about'){for(const image of doc.querySelectorAll('img[src]'))image.src=new URL(image.getAttribute('src').replace('assets/about/','assets/about/previews/').replace(/\.(png|jpg)$/i,'.webp'),baseURL).href;doc.querySelector('script[src^="alt/about.js"]').src=new URL('alt/about.js?v=20261211-perf-1',baseURL).href;}
      // Remove the dither before videography.js queries its canvases, so the
      // home copy neither displays nor generates that background.
      if(panel.id==='videography'){
        doc.querySelector('.dither-layer')?.remove();
        doc.querySelector('script[src^="videography.js"]').src=new URL('videography.js?v=20261108-card-previews-2',baseURL).href;
      }
      const css=doc.createElement('link');css.rel='stylesheet';css.href=new URL('alt/home-section.css?v=20261120-about-scroll-1',baseURL).href;doc.head.append(css);
      const bridge=doc.createElement('script');bridge.src=new URL('alt/home-section-bridge.js?v=20261210-rows-1',baseURL).href;doc.head.insertBefore(bridge,doc.head.firstChild);
      const progress=doc.createElement('script');progress.src=new URL('alt/section-loading-progress.js?v=20261211-glass-restored-1',baseURL).href;
      doc.head.insertBefore(progress,bridge.nextSibling);
      iframe.srcdoc='<!doctype html>\n'+doc.documentElement.outerHTML;
      iframe.addEventListener('load',()=>{
        record.loaded=true;window.PortfolioLoading?.update(panel.id,25);updateVisible();
        iframe.contentWindow.postMessage({type:'portfolio:visibility',active:record.visible},location.origin);
      },{once:true});
      panel.append(iframe);await sectionReady;
    }catch(error){
      failSection(panel,record,error);
    }
  })();
  return record.promise;
}

addEventListener('message',event=>{
  if(event.origin!==location.origin)return;
  const entry=[...frames.entries()].find(([,record])=>record.iframe.contentWindow===event.source);
  if(!entry)return;
  const [id,record]=entry;
  const data=event.data;
  if(!data||typeof data!=='object')return;
  if(data.type==='portfolio:loading'){
    window.PortfolioLoading?.update(id,Math.max(15,Math.min(100,Number(data.progress)||0)));
    if(data.ready===true){
      record.ready=true;if(navigationTarget===id)navigationTarget=null;clearTimeout(record.loadingTimeout);
      const panel=document.getElementById(id);panel.classList.remove('is-error');panel.classList.add('is-ready');
      window.PortfolioLoading?.finish(id);record.resolveReady?.();updateVisible();
    }
  }
  if(data.type==='portfolio:loading-timeout')failSection(document.getElementById(id),record,new Error('Section assets did not finish loading.'));
  if(data.type==='portfolio:scroll'&&Number.isFinite(data.delta)&&!document.body.classList.contains('has-section-modal')){
    pendingScroll+=Math.max(-innerHeight*2,Math.min(innerHeight*2,data.delta));
    if(!record.scrollFrame)record.scrollFrame=requestAnimationFrame(()=>{
      record.scrollFrame=0;const delta=pendingScroll;pendingScroll=0;
      window.scrollBy({top:delta,behavior:'instant'});
    });
  }
  if(data.type==='portfolio:jump')jump(data.id);
  if(data.type==='portfolio:photo-project'&&id==='photography'&&/^[a-z0-9-]+$/.test(data.project)){
    const url=new URL('alt/alt-photography.html',baseURL);url.searchParams.set('project',data.project);url.searchParams.set('from','home');location.href=url.href;
  }
  if(data.type==='portfolio:modal'){
    const open=data.open===true;
    document.body.classList.toggle('has-section-modal',open);
    header.inert=open;
    panels.forEach(panel=>{panel.inert=open&&panel.id!==id;});
  }
});

const preload=new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting&&(!navigationTarget||navigationTarget===entry.target.id)){loadSection(entry.target);preload.unobserve(entry.target);}
},{rootMargin:'0px 0px'});
embeds.forEach(panel=>preload.observe(panel));
updateVisible();
if(location.hash&&panels.some(panel=>`#${panel.id}`===location.hash))requestAnimationFrame(()=>jump(location.hash.slice(1),'auto'));
const requestedURL=new URL(location.href);
for(const [parameter,section] of [['film','videography'],['photo','photography']]){
  const project=requestedURL.searchParams.get(parameter);
  if(!project)continue;
  requestedURL.searchParams.delete(parameter);history.replaceState(history.state,'',requestedURL);
  previewProject(section,project);
}
