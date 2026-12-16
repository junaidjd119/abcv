// GymTranning multipage shell: mobile menu + nav dropdown toggles.
// (Homepage staging shell had the button/dropdown markup + CSS but no JS;
//  this shared file wires it for every multipage page.)
(function () {
  'use strict';
  var btn = document.getElementById('menuBtn');
  var nav = document.getElementById('mainNav');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      document.body.classList.toggle('gt-nav-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
  }
  document.querySelectorAll('.gt-acc-toggle').forEach(function (t) {
    t.addEventListener('click', function () {
      var item = t.closest('.navitem');
      if (!item) return;
      var open = item.classList.toggle('gt-expanded');
      t.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });
  // Lazy images: fade in when loaded (shared CSS starts them transparent
  // only for data-slug/data-img thumbs; plain imgs are unaffected).
  document.querySelectorAll('img[loading="lazy"]').forEach(function (img) {
    if (img.complete && img.naturalWidth) img.classList.add('loaded');
    else img.addEventListener('load', function () { img.classList.add('loaded'); });
  });
})();

/* deploy-push: posters are base64 text files (push-files is UTF-8 only).
   Hydrate img[data-b64] lazily into data URIs. */
(function(){
  if(window.__b64Posters)return; window.__b64Posters=1;
  var cache={};
  function load(img){
    var u=img.getAttribute('data-b64'); if(!u||img.dataset.b64done)return;
    img.dataset.b64done='1';
    if(!cache[u])cache[u]=fetch(u).then(function(r){if(!r.ok)throw 0;return r.text();});
    cache[u].then(function(t){img.src='data:image/webp;base64,'+t.trim();})
      .catch(function(){img.classList.add('poster-failed');});
  }
  function scan(root){
    document.querySelectorAll('video[data-b64-poster]:not([data-b64done])').forEach(function(v){
      v.dataset.b64done='1';
      fetch(v.getAttribute('data-b64-poster')).then(function(r){return r.text();})
        .then(function(t){v.poster='data:image/webp;base64,'+t.trim();}).catch(function(){});
    });
    var imgs=(root||document).querySelectorAll('img[data-b64]:not([data-b64done])');
    if(!('IntersectionObserver' in window)){imgs.forEach(load);return;}
    var io=new IntersectionObserver(function(es){es.forEach(function(e){
      if(e.isIntersecting){load(e.target);io.unobserve(e.target);}});},{rootMargin:'600px'});
    imgs.forEach(function(i){io.observe(i);});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){scan();});
  else scan();
  new MutationObserver(function(ms){ms.forEach(function(m){
    m.addedNodes.forEach(function(n){if(n.nodeType===1)scan(n.parentNode||document);});});})
    .observe(document.documentElement,{childList:true,subtree:true});
})();
