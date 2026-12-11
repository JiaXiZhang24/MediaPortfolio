/* This adapter runs only in the continuous home's section documents. */
(() => {
  const section=document.documentElement.dataset.homeSection;
  const origin=location.origin==='null'?new URL(document.baseURI).origin:location.origin;
  const post=data=>parent.postMessage(data,origin);

  // Pause offscreen animation callbacks while keeping each section's state.
  // The standalone pages use the browser's normal animation scheduler.
  const nativeRequest=requestAnimationFrame.bind(window);
  const nativeCancel=cancelAnimationFrame.bind(window);
  const pending=new Map();let next=0,visible=true;
  function schedule(id,entry){
    entry.handle=nativeRequest(time=>{pending.delete(id);entry.callback(time);});
  }
  window.requestAnimationFrame=callback=>{
    const id=++next,entry={callback,handle:null};pending.set(id,entry);
    if(visible)schedule(id,entry);return id;
  };
  window.cancelAnimationFrame=id=>{
    const entry=pending.get(id);if(!entry)return;
    if(entry.handle!==null)nativeCancel(entry.handle);pending.delete(id);
  };
  addEventListener('message',event=>{
    if(event.source!==parent||event.origin!==origin)return;
    if(event.data?.type==='portfolio:preview-project'&&['photography','videography'].includes(section)){
      document.dispatchEvent(new CustomEvent(`${section}:preview-project`,{detail:{project:event.data.project}}));
      return;
    }
    if(event.data?.type!=='portfolio:visibility')return;
    const active=event.data.active===true;if(active===visible)return;visible=active;
    for(const [id,entry] of pending){
      if(visible)schedule(id,entry);
      else if(entry.handle!==null){nativeCancel(entry.handle);entry.handle=null;}
    }
  });

  function modalOpen(){return Boolean(document.querySelector('dialog[open]'));}
  document.addEventListener('wheel',event=>{
    if(event.ctrlKey||modalOpen()||event.shiftKey||Math.abs(event.deltaX)>Math.abs(event.deltaY))return;
    event.preventDefault();event.stopImmediatePropagation();
    const unit=event.deltaMode===1?16:event.deltaMode===2?innerHeight:1;
    post({type:'portfolio:scroll',delta:event.deltaY*unit});
  },{capture:true,passive:false});

  // Route vertical touch swipes into the same outer scroll. Horizontal drags
  // remain available for the film orbit and the floating puzzle pieces.
  let touch=null,lastPointer=null;
  document.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')lastPointer={id:event.pointerId,target:event.target};},{capture:true,passive:true});
  document.addEventListener('touchstart',event=>{
    if(event.touches.length!==1||modalOpen()){touch=null;return;}
    touch={x:event.touches[0].clientX,y:event.touches[0].clientY,lastY:event.touches[0].clientY,vertical:false,cancelled:false};
  },{capture:true,passive:true});
  document.addEventListener('touchmove',event=>{
    if(!touch||event.touches.length!==1||modalOpen())return;
    const point=event.touches[0],dx=point.clientX-touch.x,dy=point.clientY-touch.y;
    if(!touch.vertical&&Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)*1.2)touch.vertical=true;
    if(!touch.vertical)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!touch.cancelled&&lastPointer){
      touch.cancelled=true;
      lastPointer.target.dispatchEvent(new PointerEvent('pointercancel',{bubbles:true,pointerId:lastPointer.id,pointerType:'touch'}));
    }
    post({type:'portfolio:scroll',delta:touch.lastY-point.clientY});touch.lastY=point.clientY;
  },{capture:true,passive:false});
  document.addEventListener('pointermove',event=>{if(event.pointerType==='touch'&&touch?.vertical){event.preventDefault();event.stopImmediatePropagation();}},{capture:true,passive:false});
  document.addEventListener('pointerup',event=>{if(event.pointerType==='touch'&&touch?.vertical)event.stopImmediatePropagation();},{capture:true});
  document.addEventListener('touchend',()=>{touch=null;lastPointer=null;},{capture:true,passive:true});

  document.addEventListener('keydown',event=>{
    if(modalOpen()||event.altKey||event.metaKey||event.ctrlKey)return;
    if(event.target.closest('[data-design-row]')&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    if(event.target.closest('input,textarea,select,[contenteditable="true"]'))return;
    const deltas={PageDown:innerHeight*.85,PageUp:-innerHeight*.85,ArrowDown:60,ArrowUp:-60};
    if(event.key===' '&&!event.target.closest('button,a'))deltas[' ']=event.shiftKey?-innerHeight*.85:innerHeight*.85;
    if(event.key in deltas){event.preventDefault();event.stopImmediatePropagation();post({type:'portfolio:scroll',delta:deltas[event.key]});}
    if(event.key==='Home'||event.key==='End'){event.preventDefault();event.stopImmediatePropagation();post({type:'portfolio:jump',id:event.key==='Home'?'home':'about'});}
  },{capture:true});

  document.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    if(section==='photography'&&event.target.closest('#centerCover')){
      event.preventDefault();event.stopImmediatePropagation();
      const project=document.querySelector('#centerCover').dataset.projectId;
      if(project)post({type:'portfolio:photo-project',project});
      return;
    }
    const link=event.target.closest('a[href]');if(!link)return;
    const url=new URL(link.href);
    const id={'alt-home.html':'home','alt-photography.html':'photography','alt-videography.html':'videography','alt-graphic-design.html':'graphic-design','alt-about.html':'about'}[url.pathname.split('/').pop()];
    if(id&&url.origin===origin){event.preventDefault();event.stopImmediatePropagation();post({type:'portfolio:jump',id});}
    else if(link.target!=='_blank')link.target='_top';
  },{capture:true});

  addEventListener('DOMContentLoaded',()=>{
    const word=document.querySelector('[data-home-letter-motion]');
    if(word){
      const reduced=matchMedia('(prefers-reduced-motion: reduce)');
      let elapsed=0,last=0;
      const animate=now=>{
        if(!reduced.matches)elapsed+=last?Math.min((now-last)/1000,.05):0;
        last=now;const cycle=elapsed%4;
        word.classList.toggle('is-shifting',!reduced.matches&&cycle>2.1&&cycle<2.8);
        requestAnimationFrame(animate);
      };
      requestAnimationFrame(animate);
    }
    let wasOpen=false;
    new MutationObserver(()=>{
      const open=modalOpen();if(open===wasOpen)return;wasOpen=open;post({type:'portfolio:modal',open});
    }).observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['open']});
  },{once:true});
})();
