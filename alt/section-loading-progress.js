/* Runs in a section's isolated document, without changing its source page. */
(() => {
  const origin=new URL(document.baseURI).origin,section=document.documentElement.dataset.homeSection;
  if(!section||window.parent===window)return;
  let domReady=document.readyState!=='loading',loaded=document.readyState==='complete',fontsReady=!document.fonts,done=false,queued=false;
  const send=data=>window.parent.postMessage(data,origin);
  function appReady(){
    if(section==='photography'){
      const status=document.querySelector('#loadStatus');
      const imageApp=Boolean(status?.hidden||status?.textContent.includes('could not'));
      const root=document.documentElement;
      return imageApp&&(root.dataset.glassExpected!=='true'||['ready','fallback'].includes(root.dataset.glassState));
    }
    if(section==='videography')return Boolean(document.querySelector('#carouselTrack .project-card'));
    if(section==='graphic-design'){
      const experience=document.querySelector('[data-graphic-project]');
      return experience?.dataset.graphicProject==='posters'
        ?document.querySelectorAll('[data-design-row] .focus-slide[aria-current="true"]').length===2
        :Boolean(document.querySelector('.book-stage.is-three-ready'));
    }
    return Boolean(document.querySelector('.card-surface'));
  }
  function requiredImages(){
    if(section==='graphic-design'&&document.querySelector('[data-graphic-project]')?.dataset.graphicProject==='posters'){
      return [...document.querySelectorAll('.focus-slide[aria-current="true"] img')].map(image=>{image.loading='eager';return image;});
    }
    return [...document.images].filter(image=>{
      if(!image.getAttribute('src'))return false;
      // Centered carousel covers are needed even during offscreen preloading.
      if(image.closest('.focus-slide[aria-current="true"]')){image.loading='eager';return true;}
      if(image.loading!=='lazy')return true;
      const box=image.getBoundingClientRect();
      return box.width>0&&box.height>0&&box.bottom>0&&box.top<innerHeight&&box.right>0&&box.left<innerWidth&&getComputedStyle(image).visibility!=='hidden';
    });
  }
  function check(){
    queued=false;if(done)return;
    const app=domReady&&appReady(),images=requiredImages(),settled=images.filter(image=>image.complete).length;
    const base=(domReady?.15:0)+(loaded?.1:0)+(fontsReady?.05:0);
    const progress=Math.min(95,Math.round((base+(app?.6*(images.length?settled/images.length:1):0))*100));
    const ready=domReady&&(loaded||section==='graphic-design')&&app&&settled===images.length;
    send({type:'portfolio:loading',progress:ready?100:progress,ready});
    if(ready){done=true;document.documentElement.dataset.sectionReady='true';document.dispatchEvent(new window.Event('portfolio:section-ready'));observer.disconnect();clearTimeout(timeout);}
  }
  function schedule(){if(!queued&&!done){queued=true;setTimeout(check,0);}}
  const observer=new MutationObserver(schedule);
  observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','aria-current','data-glass-state']});
  document.addEventListener('load',schedule,true);document.addEventListener('error',schedule,true);
  document.addEventListener('DOMContentLoaded',()=>{domReady=true;schedule();},{once:true});
  window.addEventListener('load',()=>{loaded=true;schedule();},{once:true});
  if(document.fonts)document.fonts.ready.then(()=>{fontsReady=true;schedule();},()=>{fontsReady=true;schedule();});
  const timeout=setTimeout(()=>{if(!done)send({type:'portfolio:loading-timeout'});},150000);
  window.addEventListener('pagehide',()=>{observer.disconnect();clearTimeout(timeout);},{once:true});
  schedule();
})();
