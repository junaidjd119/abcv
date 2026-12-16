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
    cache[u].then(function(t){img.src='data:image/webp;base64,'+t.trim();img.style.display='';})
      .catch(function(){if(img.dataset.fallback){img.src=img.dataset.fallback;}else{img.classList.add('poster-failed');}});
  }
  function scan(root){
    /* Section E: video poster wahi cache use kare jo img poster ka hai
       (exercise page par same .b64 pehle 2x fetch+decode hota tha). */
    document.querySelectorAll('video[data-b64-poster]:not([data-b64done])').forEach(function(v){
      var u=v.getAttribute('data-b64-poster'); v.dataset.b64done='1';
      if(!cache[u])cache[u]=fetch(u).then(function(r){if(!r.ok)throw 0;return r.text();});
      cache[u].then(function(t){v.poster='data:image/webp;base64,'+t.trim();}).catch(function(){});
    });
    var imgs=(root||document).querySelectorAll('img[data-b64]:not([data-b64done])');
    /* Section E: LCP poster (hero/exercise) IntersectionObserver ka wait na
       kare — foran load ho. Baqi lazy posters ke liye rootMargin 600->300px
       taake below-fold posters initial load mein na aayein. */
    var lazy=[];
    imgs.forEach(function(i){
      if(i.id==='heroPoster'||i.id==='exPoster'||i.getAttribute('fetchpriority')==='high')load(i);
      else lazy.push(i);
    });
    if(!('IntersectionObserver' in window)){lazy.forEach(load);return;}
    var io=new IntersectionObserver(function(es){es.forEach(function(e){
      if(e.isIntersecting){load(e.target);io.unobserve(e.target);}});},{rootMargin:'300px'});
    lazy.forEach(function(i){io.observe(i);});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){scan();});
  else scan();
  new MutationObserver(function(ms){ms.forEach(function(m){
    m.addedNodes.forEach(function(n){if(n.nodeType===1)scan(n.parentNode||document);});});})
    .observe(document.documentElement,{childList:true,subtree:true});
})();

/* Live-audit fixes 2026-12-16 (sections A+C): mobile logo clip, table
   overflow, 3D controls wrap. Injected here so site.css stays untouched
   (calculator CSS work is happening there in parallel). */
(function () {
  if (window.__gtAuditFixes) return; window.__gtAuditFixes = 1;
  var css = [
    '@media(max-width:860px){header.shell .wrap{padding-left:14px!important;padding-right:14px!important}',
    'header.shell .logo{margin-left:0!important;flex-shrink:0}}',
    'main table{max-width:100%}',
    'main table::-webkit-scrollbar{height:6px}',
    'main table::-webkit-scrollbar-thumb{background:rgba(45,212,191,.55);border-radius:99px}',
    '.gt-table-hint{display:none;font-size:12px;color:#94a3b8;margin:6px 2px 0}',
    '@media(max-width:640px){.gt-table-hint.gt-on{display:block}',
    '.controls{flex-wrap:wrap}.controls button{white-space:nowrap}',
    '.stage .controls{grid-template-areas:"play mute scrub pct" "s05 s10 reset fs"!important}',
    '#fsBtn{grid-area:fs}.gt5-top{bottom:92px!important}}'
  ].join('');
  var st = document.createElement('style');
  st.id = 'gt-audit-fixes'; st.textContent = css;
  document.head.appendChild(st);
  function wrapTables() {
    /* Tables already scroll internally (site.css display:block +
       overflow-x:auto); the audit issue was no affordance. Add a
       swipe hint under any table wider than its box. */
    document.querySelectorAll('main table, article table').forEach(function (t) {
      if (t.closest('.gt5-table-wrap') || t.dataset.gtHint) return;
      if (t.scrollWidth > t.clientWidth + 4) {
        t.dataset.gtHint = '1';
        var h = document.createElement('p');
        h.className = 'gt-table-hint gt-on';
        h.textContent = 'Swipe sideways to see the full table →';
        t.parentNode.insertBefore(h, t.nextSibling);
      }
    });
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', wrapTables);
  else wrapTables();
})();

/* Live-audit fixes 2026-12-16 (section A): blog submenu category links
   pointed at "/" or generic "/blog.html" on non-blog pages; point each
   label at its real category page. Also hydrate img[data-slug] thumbs
   that have no src/data-b64 (homepage blog cards stuck on placeholder). */
(function () {
  var cats = {
    'Cardio': '/blog/category-cardio.html', 'Fat Loss': '/blog/category-fat-loss.html',
    'Flexibility': '/blog/category-flexibility.html', 'Guides': '/blog.html?cat=Guides',
    'Home Workouts': '/blog/category-home-workouts.html',
    'Kegel': '/blog/kegel-exercises-complete-guide.html',
    'Mindset': '/blog/category-mindset.html', 'Muscle Gain': '/blog/category-muscle-gain.html',
    'Nutrition': '/blog/category-nutrition.html', 'Recovery': '/blog/category-recovery.html',
    'Strength': '/blog/category-strength-training.html'
  };
  document.querySelectorAll('header .dropdown a, footer #footBlogCats a').forEach(function (a) {
    var href = cats[a.textContent.trim()];
    var cur = a.getAttribute('href');
    if (href && (cur === '/' || cur === '/blog.html')) a.setAttribute('href', href);
  });
  var imgs = document.querySelectorAll('img[data-slug]:not([src]):not([data-b64])');
  if (!imgs.length) return;
  function load(img) {
    fetch('/assets/posters/' + img.getAttribute('data-slug') + '.webp.b64')
      .then(function (r) { if (!r.ok) throw 0; return r.text(); })
      .then(function (t) { img.src = 'data:image/webp;base64,' + t.trim(); img.classList.add('loaded'); })
      .catch(function () { img.classList.add('poster-failed'); });
  }
  if (!('IntersectionObserver' in window)) { imgs.forEach(load); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { load(e.target); io.unobserve(e.target); } });
  }, { rootMargin: '600px' });
  imgs.forEach(function (i) { io.observe(i); });
})();

/* Section E: homepage duplicate inline images HTML mein ek hi dafa hain;
   data-dup wale thumbs pehli copy se src le lete hain (design waisa hi). */
(function(){
  document.querySelectorAll('img[data-dup]').forEach(function(img){
    var first=document.querySelector('img[data-slug="'+img.getAttribute('data-dup')+'"]:not([data-dup])');
    if(first&&first.src)img.src=first.src;
  });
})();

(function(){document.addEventListener('click',function(e){var b=e.target.closest('.gtvideo-thumb');if(!b)return;var v=document.getElementById('exVideo');if(!v)return;document.querySelectorAll('.gtvideo-thumb').forEach(function(x){x.classList.remove('active')});b.classList.add('active');v.src=b.dataset.src;if(b.dataset.poster){fetch(b.dataset.poster).then(function(r){return r.text()}).then(function(t){v.poster='data:image/webp;base64,'+t.trim()}).catch(function(){});}var c=document.getElementById('exVideoCap');if(c)c.textContent=b.dataset.cap;v.load();v.play().catch(function(){});});})();

/* video-poster-fix: hidden Video tab thumbs IntersectionObserver se load nahi hote thay;
   tab khulte hi saare thumb posters hydrate karo. */
(function(){document.addEventListener('click',function(e){if(!e.target.closest||!e.target.closest('#tabVideo'))return;
 document.querySelectorAll('.gtvideo-thumb img[data-b64]').forEach(function(img){if(img.dataset.vdone)return;img.dataset.vdone='1';
  fetch(img.getAttribute('data-b64')).then(function(r){return r.text()}).then(function(t){img.src='data:image/webp;base64,'+t.trim()}).catch(function(){});});});})();
