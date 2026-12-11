(() => {
  const experience = document.querySelector('[data-graphic-project]');
  const toggle = document.querySelector('[data-graphic-project-toggle]');
  const title = document.querySelector('#zine-title');
  const book = document.querySelector('#bookStage');
  const posters = document.querySelector('#posterDesigns');
  if (!experience || !toggle || !title || !book || !posters) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const viewer = document.querySelector('#posterViewer');
  const projectLabel = toggle.querySelector('[data-graphic-project-label]');
  let frame = 0, last = 0, visible = true, changing = false;
  let viewerItems = [], viewerIndex = 0, returnFocus = null;
  toggle.hidden = false;

  const rows = [...posters.querySelectorAll('[data-design-row]')].map(track => {
    const collection = track.closest('.poster-collection');
    const row = {track, collection, index:0, target:0, position:0, drag:null, suppressUntil:0, step:180, elapsed:0, floatTime:0, userPaused:false, hovered:false, focused:false,
      pause:collection.querySelector('[data-auto-toggle]'),
      previous:collection.querySelector('[data-row-prev]'), next:collection.querySelector('[data-row-next]'),
      items:[...track.querySelectorAll('[data-poster-open]')]};
    row.slides = [...track.children].map((element, index) => {
      const image = element.querySelector('img');
      element.classList.add('focus-slide');element.dataset.focusIndex = String(index);
      const aspect = element.classList.contains('poster-pair') ? 2454/2362 : Number(image.getAttribute('width'))/Number(image.getAttribute('height'));
      element.querySelectorAll('img').forEach(img => {img.draggable = false;});
      return {element,index,aspect};
    });
    row.initialIndex=Math.max(0,row.slides.findIndex(slide=>slide.element.dataset.designId===track.dataset.initialDesign));
    row.index=row.target=row.position=row.initialIndex;
    row.pause.addEventListener('click',()=>{
      row.userPaused=!row.userPaused;
      row.pause.setAttribute('aria-pressed',String(row.userPaused));
      row.pause.setAttribute('aria-label',row.userPaused?'Play automatic carousel':'Pause automatic carousel');
      row.pause.querySelector('path').setAttribute('d',row.userPaused?'m9 6 9 6-9 6Z':'M9 6v12M15 6v12');
      row.elapsed=0;last=0;invalidate();
    });
    track.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')row.hovered=true;invalidate();});
    track.addEventListener('pointerleave',()=>{row.hovered=false;last=0;invalidate();});
    track.addEventListener('focusin',()=>{row.focused=true;invalidate();});
    track.addEventListener('focusout',event=>{if(!track.contains(event.relatedTarget)){row.focused=false;last=0;invalidate();}});
    row.previous.addEventListener('click', () => select(row, row.index - 1));
    row.next.addEventListener('click', () => select(row, row.index + 1));
    track.addEventListener('dragstart', event => event.preventDefault());
    track.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();event.stopPropagation();
      select(row, event.key === 'Home' ? 0 : event.key === 'End' ? row.slides.length-1 : row.index + (event.key === 'ArrowRight' ? 1 : -1));
      if (event.target.closest('[data-poster-open]')) {
        const slide=row.slides[row.index].element;
        (slide.matches('button')?slide:slide.querySelector('button'))?.focus({preventScroll:true});
      }
    });
    let wheelAt = -Infinity;
    track.addEventListener('wheel', event => {
      if (event.ctrlKey || (!event.shiftKey && Math.abs(event.deltaX) <= Math.abs(event.deltaY))) return;
      event.preventDefault();event.stopPropagation();
      const delta = event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
      const now = performance.now();
      if (Math.abs(delta)>8 && now-wheelAt>260) {wheelAt=now;select(row,row.index+(delta>0?1:-1));}
    },{passive:false});
    track.addEventListener('pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      row.drag = {id:event.pointerId,x:event.clientX,y:event.clientY,position:row.position,lastX:event.clientX,time:performance.now(),velocity:0,moved:false};
    });
    track.addEventListener('pointermove', event => {
      const drag = row.drag;
      if (!drag || event.pointerId !== drag.id) return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if (!drag.moved) {
        if (Math.abs(dy)>8 && Math.abs(dy)>Math.abs(dx)) {row.drag=null;invalidate();return;}
        if (Math.abs(dx)<8) return;
        drag.moved=true;track.setPointerCapture?.(event.pointerId);track.classList.add('is-dragging');
      }
      event.preventDefault();
      const now=performance.now(),dt=Math.max(8,now-drag.time);
      drag.velocity=(event.clientX-drag.lastX)/dt;drag.lastX=event.clientX;drag.time=now;
      row.position=drag.position-dx/row.step;invalidate();
    });
    function endDrag(event, cancelled=false) {
      const drag=row.drag;if(!drag || event.pointerId!==drag.id)return;
      row.drag=null;row.elapsed=0;track.classList.remove('is-dragging');invalidate();
      if (drag.moved) {
        row.suppressUntil=performance.now()+350;
        const momentum=cancelled||performance.now()-drag.time>100?0:clamp(drag.velocity*120/row.step,-.8,.8);
        select(row,Math.round(row.position-momentum));
        if (track.hasPointerCapture?.(event.pointerId)) track.releasePointerCapture(event.pointerId);
      }
    }
    window.addEventListener('pointerup', event => endDrag(event));
    window.addEventListener('pointercancel', event => endDrag(event,true));
    track.addEventListener('click', event => {
      const button=event.target.closest('[data-poster-open]');if(!button)return;
      if(performance.now()<row.suppressUntil){event.preventDefault();return;}
      const slide=button.closest('.focus-slide'),index=Number(slide.dataset.focusIndex);
      if(index!==row.index || Math.abs(row.position-row.target)>.04){select(row,index);return;}
      openViewer(row,button);
    });
    updateSelection(row);
    return row;
  });
  function clamp(value,low,high){return Math.max(low,Math.min(high,value));}
  function wrap(value,count){return ((value%count)+count)%count;}
  function updateSelection(row){
    row.previous.disabled=row.next.disabled=row.slides.length<2;
    row.slides.forEach(slide=>{
      const distance=Math.min(wrap(slide.index-row.index,row.slides.length),wrap(row.index-slide.index,row.slides.length));
      if(experience.dataset.graphicProject==='posters'&&distance<=2)slide.element.querySelectorAll('img[data-design-src]').forEach(image=>{image.loading=distance===0?'eager':'lazy';image.src=image.dataset.designSrc;image.removeAttribute('data-design-src');});
      const active=slide.index===row.index;slide.element.classList.toggle('is-active',active);
      slide.element.setAttribute('aria-current',String(active));
      const buttons=slide.element.matches('[data-poster-open]')?[slide.element]:[...slide.element.querySelectorAll('[data-poster-open]')];
      buttons.forEach(button=>{button.tabIndex=active?0:-1;button.setAttribute('aria-hidden',String(!active));});
    });
  }
  function select(row,index,automatic=false){
    if(!automatic)row.elapsed=0;
    const count=row.slides.length;
    row.index=wrap(index,count);
    let difference=wrap(row.index-row.position+count/2,count)-count/2;
    row.target=Math.round(row.position+difference);
    if(reduced.matches)row.position=row.target;
    updateSelection(row);invalidate();
  }
  function layout(row){
    const w=row.track.clientWidth,h=row.track.clientHeight;if(!w||!h)return;
    const imageH=Math.max(40,Math.min(h-30,280,w*.64));
    const widths=row.slides.map(slide=>imageH*slide.aspect),centers=[];
    let left=0;for(let i=0;i<widths.length;i++){centers.push(left+widths[i]/2);left+=widths[i]+22;}
    const count=row.slides.length,period=left;
    const cycle=Math.floor(row.position/count),local=row.position-cycle*count;
    const first=Math.floor(local),fraction=local-first;
    const nextCenter=first+1<count?centers[first+1]:centers[0]+period;
    const center=cycle*period+centers[first]+(nextCenter-centers[first])*fraction;
    row.step=Math.max(80,((widths[row.index]??imageH)+(widths[Math.min(row.index+1,widths.length-1)]??imageH))/2+22);
    row.slides.forEach((slide,i)=>{
      const copy=Math.round((row.position-i)/count),logical=i+copy*count;
      const distance=Math.abs(logical-row.position),scale=1-Math.min(distance,2.6)*.2;
      const baseOffset=(centers[i]+copy*period-center)*(1-Math.min(distance,2.6)*.13);
      const offset=baseOffset+Math.sign(baseOffset)*Math.pow(Math.max(0,distance-2),2)*w*.5;
      const opacity=1;
      const floatY=reduced.matches?0:Math.sin(row.floatTime*.95+i*.65)*3.5;
      const style=slide.element.style;
      style.width=`${widths[i]}px`;style.height=`${imageH}px`;
      style.transform=`translate(-50%,-50%) translate3d(${offset}px,${floatY}px,0) scale(${scale})`;
      style.opacity=String(opacity);style.filter='none';
      style.zIndex=String(1000-Math.round(distance*100));style.visibility=distance>=3?'hidden':'visible';
      slide.layout={x:w/2+offset,y:h/2+floatY,w:widths[i],h:imageH,scale,opacity};
    });
  }
  function resetRows(){
    rows.forEach(row=>{row.index=row.target=row.position=row.initialIndex;row.elapsed=0;row.floatTime=0;row.drag=null;row.track.classList.remove('is-dragging');updateSelection(row);});
    last=0;
  }
  function isPaused(row){return Boolean(document.documentElement.dataset.homeSection&&document.documentElement.dataset.sectionReady!=='true')||reduced.matches||row.userPaused||row.hovered||row.focused||row.drag||viewer?.open;}
  function invalidate(){if(!frame && visible && !document.hidden && experience.dataset.graphicProject==='posters')frame=requestAnimationFrame(animate);}
  function animate(now){
    frame=0;if(!visible||document.hidden||experience.dataset.graphicProject!=='posters'){last=0;return;}
    const dt=last?Math.min((now-last)/1000,.05):0;last=now;let moving=false,playing=false;
    rows.forEach(row=>{
      if(!isPaused(row)){
        row.elapsed+=dt;row.floatTime+=dt;playing=true;
        if(row.elapsed>=3){row.elapsed-=3;select(row,row.index+1,true);}
      }
      if(!row.drag?.moved){row.position=reduced.matches?row.target:row.position+(row.target-row.position)*(1-Math.exp(-12*dt));if(Math.abs(row.position-row.target)<.0005)row.position=row.target;}
      layout(row);moving ||= !row.drag?.moved && row.position!==row.target;
    });
    if(moving||playing)invalidate();else last=0;
  }
  if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(invalidate);observer.observe(posters);rows.forEach(row=>observer.observe(row.track));}
  document.addEventListener('portfolio:section-ready',()=>{resetRows();invalidate();});
  reduced.addEventListener?.('change',()=>{last=0;invalidate();});document.addEventListener('visibilitychange',()=>{last=0;invalidate();});
  window.addEventListener('message',event=>{
    if(event.source!==window.parent||event.origin!==new URL(document.baseURI).origin||event.data?.type!=='portfolio:visibility')return;
    const wasVisible=visible;visible=event.data.active===true;last=0;
    if(visible&&!wasVisible)resetRows();invalidate();
  });
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);frame=0;last=0;});window.addEventListener('pageshow',invalidate);
  function openViewer(row,button){
    if(!viewer)return;viewerItems=row.items;viewerIndex=viewerItems.indexOf(button);returnFocus=button;showImage();viewer.showModal();
  }
  function showImage(){
    const source=viewerItems[viewerIndex].querySelector('img'),image=viewer.querySelector('[data-poster-image]');image.src=source.dataset.fullSrc||source.src;image.alt=source.alt;
    viewer.querySelector('[data-poster-prev]').disabled=viewerIndex===0;viewer.querySelector('[data-poster-next]').disabled=viewerIndex===viewerItems.length-1;
  }
  function moveImage(step){viewerIndex=clamp(viewerIndex+step,0,viewerItems.length-1);showImage();}
  if(viewer){
    viewer.querySelector('[data-poster-prev]').addEventListener('click',()=>moveImage(-1));viewer.querySelector('[data-poster-next]').addEventListener('click',()=>moveImage(1));
    viewer.querySelector('[data-poster-close]').addEventListener('click',()=>viewer.close());
    viewer.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();event.stopPropagation();moveImage(event.key==='ArrowLeft'?-1:1);});
    viewer.addEventListener('close',()=>{rows.forEach(row=>{row.elapsed=0;});last=0;returnFocus?.focus({preventScroll:true});invalidate();});
  }
  function setProject(show){
    experience.dataset.graphicProject=show?'posters':'zine';
    book.hidden=show;posters.hidden=!show;document.dispatchEvent(new Event('graphic:project-change'));
    if(show){resetRows();experience.removeAttribute('aria-labelledby');experience.setAttribute('aria-label','Poster and Kpop Fan Design galleries');invalidate();}
    else{experience.removeAttribute('aria-label');experience.setAttribute('aria-labelledby','zine-title');window.dispatchEvent(new Event('resize'));}
    if(projectLabel)projectLabel.hidden=show;
    toggle.setAttribute('aria-label',show?'Back to the Pablo Picasso zine':'View Posters');toggle.setAttribute('aria-controls',show?'bookStage':'posterDesigns');
    toggle.querySelector('path').setAttribute('d',show?'m15 5-7 7 7 7':'m9 5 7 7-7 7');
  }
  function changeProject(){setProject(experience.dataset.graphicProject!=='posters');}
  // The Picasso zine opens first; Posters remains one click away.
  setProject(false);
  toggle.addEventListener('click',()=>{
    if(changing)return;if(reduced.matches){changeProject();return;}
    changing=true;experience.classList.add('is-project-changing');
    setTimeout(()=>{changeProject();requestAnimationFrame(()=>requestAnimationFrame(()=>{experience.classList.remove('is-project-changing');setTimeout(()=>{changing=false;},180);}));},180);
  });
})();
