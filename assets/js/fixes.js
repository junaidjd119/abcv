
(function(){
  function tick(){
    /* nutrition: stale "No foods match" must hide when foods are visible */
    var no=document.querySelector('.gt5-no-foods');
    if(no){
      var vis=[...document.querySelectorAll('.food-item')].some(function(e){
        var r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).display!=='none';});
      if(vis)no.classList.remove('gt5-on');
    }
    /* nutrition remove buttons: visible label, not a bare diamond */
    document.querySelectorAll('button[aria-label^="Remove "]').forEach(function(b){
      if(b.textContent.trim().length<3)b.textContent='Remove';});
    /* exercise detail duplicate chips (Chest / Chest) */
    document.querySelectorAll('.exlayout .chip,.exlayout [class*="chip"]').forEach(function(c){
      var t=c.textContent.trim();if(!t||c.dataset.gtDedup)return;c.dataset.gtDedup='1';
      var sib=c.parentElement?[...c.parentElement.children]:[];
      if(sib.some(function(o){return o!==c&&o.textContent.trim()===t&&o.dataset.gtDedup;}))c.style.display='none';});
    document.querySelectorAll('main img').forEach(function(i){
      if(i.closest('.gt-blog-gate'))return;
      /* v13: lazy poster/img images start src-less by design; hiding them
         killed IntersectionObserver loading (recipes/related/library) */
      if(i.hasAttribute('data-slug')||i.hasAttribute('data-img'))return;
      if(!i.getAttribute('src')||(i.complete&&i.naturalWidth===0))i.style.display='none';});
    /* search placeholders fit phone width */
    document.querySelectorAll('input[placeholder^="Search exercises"]:not(#exercise-search),input[placeholder^="Search workouts"]').forEach(function(i){
      i.placeholder='Search exercises, calculators\u2026';});
  }
  /* Batch 9: event-driven, no permanent polling. */
  var tickTimer=null;
  function scheduleTick(){clearTimeout(tickTimer);tickTimer=setTimeout(tick,300);}
  window.addEventListener('hashchange',function(){
    [200,800,1600].forEach(function(t){setTimeout(tick,t);});});
  document.addEventListener('click',scheduleTick,true);
  document.addEventListener('input',scheduleTick,true);
  var appEl=document.querySelector('main#app');
  if(appEl&&window.MutationObserver)
    new MutationObserver(scheduleTick).observe(appEl,{childList:true,subtree:true});
  tick();
  /* Voice is muted by default on EVERY route: the shared stage carries
     its unmuted state across navigation, so re-mute on route change. */
  window.addEventListener('hashchange',function(){
    [120,600].forEach(function(t){setTimeout(function(){
      var mb=document.getElementById('muteBtn');
      if(mb&&mb.getAttribute('aria-label')==='Mute voice guide')mb.click();
    },t);});
  });
})();
