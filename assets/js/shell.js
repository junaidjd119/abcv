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
  document.querySelectorAll('img[loading="lazy"]:not([data-b64])').forEach(function (img) {
    /* Fix #11: data-b64 posters manage .loaded themselves -- their
       placeholder GIF "loading" first used to hide the loading pill
       and fade in a blank poster before the real image arrived. */
    if (img.complete && img.naturalWidth > 2) img.classList.add('loaded');
    else img.addEventListener('load', function () {
      if (img.naturalWidth > 2) img.classList.add('loaded');
    });
  });
})();

/* deploy-push: posters are base64 text files (push-files is UTF-8 only).
   Hydrate img[data-b64] lazily into data URIs.
   Fix #11: a poster must always end in exactly one visible state --
   loaded (image shown, pill hidden) or poster-failed (fallback visual +
   "Preview unavailable"). Previously load() never added .loaded (the
   card CSS keeps the img at opacity:0 and shows "Loading preview…"
   until .loaded), failures marked only the img while the pill rule
   expected the class on .thumb, a hung fetch left the pill up forever,
   and fast scrolling could jump a card past the IntersectionObserver
   so its poster never started loading at all. */
(function(){
  if(window.__b64Posters)return; window.__b64Posters=1;
  var cache={};
  var TIMEOUT_MS=10000;
  function thumbOf(img){return img.closest?img.closest('.thumb'):null;}
  function markLoaded(img){
    img.classList.add('loaded'); img.classList.remove('poster-failed');
    var t=thumbOf(img); if(t)t.classList.remove('poster-loading','poster-failed');
  }
  function markFailed(img){
    if(img.dataset.fallback&&!img.dataset.fallbackTried){
      img.dataset.fallbackTried='1';
      img.onload=function(){markLoaded(img);};
      img.onerror=function(){markFailed(img);};
      img.src=img.dataset.fallback; return;
    }
    img.classList.add('poster-failed'); img.classList.remove('loaded');
    var t=thumbOf(img); if(t){t.classList.remove('poster-loading');t.classList.add('poster-failed');}
  }
  function fetchB64(u){
    if(!cache[u])cache[u]=fetch(u).then(function(r){if(!r.ok)throw 0;return r.text();});
    return cache[u];
  }
  function load(img){
    var u=img.getAttribute('data-b64'); if(!u||img.dataset.b64done)return;
    img.dataset.b64done='1';
    var t=thumbOf(img); if(t)t.classList.add('poster-loading');
    var settled=false;
    var timer=setTimeout(function(){if(!settled)markFailed(img);},TIMEOUT_MS);
    fetchB64(u).then(function(txt){
      img.onload=function(){settled=true;clearTimeout(timer);markLoaded(img);};
      img.onerror=function(){settled=true;clearTimeout(timer);markFailed(img);};
      img.src='data:image/webp;base64,'+txt.trim(); img.style.display='';
      if(img.complete&&img.naturalWidth){settled=true;clearTimeout(timer);markLoaded(img);}
    }).catch(function(){settled=true;clearTimeout(timer);markFailed(img);});
  }
  /* Plain (non-b64) card/related thumbnails: same loaded/failed states,
     so a broken JPG shows the fallback visual instead of its alt text. */
  function guardPlain(root){
    (root||document).querySelectorAll('.card .thumb img:not([data-b64]),.gt-related-card img,.blog-card img,.article-card img').forEach(function(img){
      if(img.dataset.gtGuard)return; img.dataset.gtGuard='1';
      if(img.complete){ if(img.naturalWidth)markLoaded(img); else if(img.getAttribute('src'))markFailed(img); }
      img.addEventListener('load',function(){markLoaded(img);});
      img.addEventListener('error',function(){markFailed(img);});
    });
  }
  /* Sweep: load any pending poster already in/near the viewport. This
     catches cards a fast scroll or anchor jump moved past the
     IntersectionObserver without it ever reporting them visible. */
  function sweep(){
    document.querySelectorAll('img[data-b64]:not([data-b64done])').forEach(function(img){
      var r=img.getBoundingClientRect();
      if(r.bottom>-600&&r.top<window.innerHeight+600)load(img);
    });
    /* Native loading=lazy has the same jump-past failure: a fast scroll
       can leave a thumbnail unloaded forever. Force eager once near. */
    document.querySelectorAll('.card .thumb img[loading="lazy"]:not([data-b64]),.gt-related-card img[loading="lazy"]').forEach(function(img){
      if(img.complete&&img.naturalWidth)return;
      var r=img.getBoundingClientRect();
      if(r.bottom>-600&&r.top<window.innerHeight+600)img.loading='eager';
    });
  }
  var sweepQueued=false;
  function queueSweep(){
    if(sweepQueued)return; sweepQueued=true;
    requestAnimationFrame(function(){sweepQueued=false;sweep();});
  }
  function scan(root){
    /* Section E: video poster wahi cache use kare jo img poster ka hai
       (exercise page par same .b64 pehle 2x fetch+decode hota tha). */
    document.querySelectorAll('video[data-b64-poster]:not([data-b64done])').forEach(function(v){
      var u=v.getAttribute('data-b64-poster'); v.dataset.b64done='1';
      fetchB64(u).then(function(txt){v.poster='data:image/webp;base64,'+txt.trim();}).catch(function(){});
    });
    guardPlain(root);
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
    queueSweep();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){scan();});
  else scan();
  window.addEventListener('scroll',queueSweep,{passive:true});
  window.addEventListener('resize',queueSweep);
  setInterval(sweep,2000);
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
    if (img.dataset.slugDone) return; img.dataset.slugDone = '1';
    var thumb = img.closest ? img.closest('.thumb') : null;
    if (thumb) thumb.classList.add('poster-loading');
    var settled = false;
    var timer = setTimeout(function () { if (!settled) fail(); }, 10000);
    function fail() {
      settled = true; clearTimeout(timer);
      img.classList.add('poster-failed'); img.classList.remove('loaded');
      if (thumb) { thumb.classList.remove('poster-loading'); thumb.classList.add('poster-failed'); }
    }
    fetch('/assets/posters/' + img.getAttribute('data-slug') + '.webp.b64')
      .then(function (r) { if (!r.ok) throw 0; return r.text(); })
      .then(function (t) {
        img.onload = function () {
          settled = true; clearTimeout(timer);
          img.classList.add('loaded'); img.classList.remove('poster-failed');
          if (thumb) thumb.classList.remove('poster-loading', 'poster-failed');
        };
        img.onerror = fail;
        img.src = 'data:image/webp;base64,' + t.trim();
        if (img.complete && img.naturalWidth) img.onload();
      })
      .catch(fail);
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

/* Correct-spelling badge overlay for workout videos: the burned-in
   watermark reads "GYM TANNING"; cover it with a "GYM TRANNING" badge.
   Big logo on named/animated clips, small corner logo on MVI_* clips,
   no badge on the one no-logo clip. Mute/audio untouched. Native video
   fullscreen would hide the overlay, so covered videos get a wrapper
   fullscreen button instead. */
(function(){
  var DUMB='<svg viewBox="0 0 24 24" fill="none" stroke="#ff8c1a" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11"/></svg>';
  function kind(src){
    if(!src)return null;
    var s=decodeURIComponent(src).split('?')[0];
    if(/(^|\/)animated-videos\/Abs\/1\.mp4$/i.test(s))return 'none';
    if(/\/(MVI_[^\/]*)\.mp4$/i.test(s))return 'small';
    if(/(^|\/)(downloads|animated-videos)\//i.test(s))return 'big';
    return null;
  }
  function srcOf(v){
    if(v.getAttribute('src'))return v.getAttribute('src');
    var so=v.querySelector('source[src]');
    return so?so.getAttribute('src'):null;
  }
  function apply(v){
    var k=kind(srcOf(v));
    if(!k)return;
    var wrap=v.parentElement;
    if(!wrap||!wrap.classList.contains('gtwrap')){
      wrap=document.createElement('div');wrap.className='gtwrap';
      v.parentNode.insertBefore(wrap,v);wrap.appendChild(v);
      var badge=document.createElement('div');badge.className='gtbadge';
      badge.setAttribute('aria-hidden','true');
      badge.innerHTML=DUMB+'<span class="gtb-gym">GYM</span><span class="gtb-name">TRANNING</span>';
      wrap.appendChild(badge);
      var btn=document.createElement('button');
      btn.type='button';btn.className='gtfsbtn';btn.textContent='\u26F6';
      btn.setAttribute('aria-label','Video fullscreen');
      btn.addEventListener('click',function(){
        if(document.fullscreenElement)document.exitFullscreen();
        else if(wrap.requestFullscreen)wrap.requestFullscreen();
      });
      wrap.appendChild(btn);
      v.setAttribute('controlsList','nofullscreen');
    }
    var b=wrap.querySelector('.gtbadge,.gtbadge-big,.gtbadge-small,.gtbadge-none');
    if(b)b.className='gtbadge gtbadge-'+k;
    v.dataset.gtbadge=k;
  }
  function scan(root){
    (root.querySelectorAll?root.querySelectorAll('video'):[]).forEach(apply);
    if(root.tagName==='VIDEO')apply(root);
  }
  scan(document);
  new MutationObserver(function(muts){
    muts.forEach(function(m){
      if(m.type==='attributes'&&m.target.tagName==='VIDEO')apply(m.target);
      m.addedNodes.forEach(function(n){if(n.nodeType===1)scan(n);});
    });
  }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
})();
