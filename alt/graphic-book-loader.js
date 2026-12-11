(() => {
  const experience=document.querySelector('[data-graphic-project]');let pending;
  const script=src=>new Promise((resolve,reject)=>{const tag=document.createElement('script');tag.src=new URL(src,document.baseURI).href;tag.onload=resolve;tag.onerror=reject;document.body.append(tag);});
  function load(){
    if(experience.dataset.graphicProject!=='zine'||pending)return;
    document.querySelectorAll('[data-book-src]').forEach(image=>{image.src=image.classList.contains('book-fallback')?image.dataset.bookSrc.replace('assets/zine/','assets/zine/previews/').replace(/\.jpg$/i,'.webp'):image.dataset.bookSrc;image.removeAttribute('data-book-src');});
    pending=(async()=>{await script('vendor/three.classic.min.js');await script('graphic-design.js?v=20261211-perf-1');await script('alt/fragment-dither.js?v=20261011-1');window.dispatchEvent(new Event('resize'));})().catch(error=>{pending=null;console.warn('Book could not load',error);document.querySelector('#pageStatus').textContent='Book could not load. Try opening it again.';});
  }
  document.addEventListener('graphic:project-change',load);load();
})();
