/* Shared text-only progress for the opening view and lazy section documents. */
(() => {
  const root=document.documentElement;
  const known=new Set(['home','photography','videography','graphic-design','internships','about']);
  const url=new URL(location.href),hash=url.hash.slice(1);
  const target=url.searchParams.has('film')?'videography':url.searchParams.has('photo')?'photography':known.has(hash)?hash:'home';
  const values=new Map();let dismissed=false,closing=false;
  root.classList.add('has-initial-loader');
  function render(){
    const overlay=document.querySelector('#portfolioLoader');
    if(overlay){
      const value=Math.floor(values.get(target)||0);
      overlay.querySelector('[data-loading-number]').textContent=`${value}%`;
      overlay.setAttribute('aria-valuenow',String(value));
    }
    for(const panel of document.querySelectorAll('[data-section-source]')){
      const loader=panel.querySelector('[data-section-loading]');if(!loader)continue;
      const value=Math.floor(values.get(panel.id)||0);
      const number=loader.querySelector('[data-loading-number]');if(number)number.textContent=`${value}%`;
      loader.setAttribute('aria-valuenow',String(value));
    }
    if(!dismissed)for(const content of document.querySelectorAll('.home-header,.continuous-portfolio'))content.inert=true;
  }
  function dismiss(){
    if(closing||dismissed)return;closing=true;
    const overlay=document.querySelector('#portfolioLoader');
    overlay?.classList.add('is-leaving');
    const finish=()=>{
      dismissed=true;root.classList.remove('has-initial-loader');
      for(const content of document.querySelectorAll('.home-header,.continuous-portfolio'))content.inert=false;
      if(overlay)overlay.hidden=true;render();clearTimeout(safety);window.dispatchEvent(new window.Event('portfolio:loading-dismissed'));
    };
    if(!overlay||matchMedia('(prefers-reduced-motion: reduce)').matches)finish();else setTimeout(finish,140);
  }
  function update(id,value){
    if(!Number.isFinite(value))return;
    values.set(id,Math.max(values.get(id)||0,Math.min(100,Math.max(0,value))));render();
  }
  function finish(id){update(id,100);if(id===target)dismiss();}
  function fail(id){if(id===target)dismiss();}
  const safety=setTimeout(()=>{if(!dismissed)dismiss();},20000);
  window.PortfolioLoading={update,finish,fail};
  const ready=()=>{render();finish('internships');};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
  window.addEventListener('pageshow',event=>{if(event.persisted)dismiss();});
})();
