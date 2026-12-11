(() => {
  const home=document.getElementById('home'),url=new URL(location.href);
  const direct=url.searchParams.has('photo')||url.searchParams.has('film')||(url.hash&&url.hash!=='#home');
  let started=false,enabled=!direct;
  function start(){if(started)return;started=true;import('./home-reference.js?v=20261211-perf-1').catch(error=>{console.error(error);window.PortfolioLoading?.fail('home');});}
  function check(){const box=home.getBoundingClientRect();if(enabled&&box.bottom>0&&box.top<innerHeight)start();}
  const observer=new IntersectionObserver(check,{rootMargin:'0px'});observer.observe(home);
  window.addEventListener('portfolio:loading-dismissed',()=>{enabled=true;check();},{once:true});
  document.addEventListener('click',event=>{if(event.target.closest('[data-section-link="home"]')){enabled=true;start();}});
  if(!direct)start();
})();
