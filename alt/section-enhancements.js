(() => {
  const start=()=>import('./photography-glass.js?v=20261211-perf-1').catch(error=>console.warn('Photo optics unavailable',error));
  if(document.documentElement.dataset.sectionReady==='true')start();else document.addEventListener('portfolio:section-ready',start,{once:true});
})();
