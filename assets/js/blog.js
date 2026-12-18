// Section C blog: shell nav, index filters/search, share, reading progress,
// Play-gate live 3D (mute by default; voice only after explicit unmute).
(function () {
  "use strict";
  // ---- shell nav ----
  var menuBtn = document.getElementById("menuBtn");
  var mainNav = document.getElementById("mainNav");
  if (menuBtn && mainNav) {
    menuBtn.addEventListener("click", function () {
      var open = mainNav.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", String(open));
      menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
  }
  document.querySelectorAll(".gt-acc-toggle").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var item = btn.closest(".navitem");
      var open = item && item.classList.toggle("gt-expanded");
      btn.setAttribute("aria-expanded", String(!!open));
    });
  });

  // ---- reading progress + back to top ----
  var bar = document.getElementById("reading-progress-bar");
  var topBtn = document.createElement("button");
  topBtn.type = "button"; topBtn.className = "gt5-top";
  topBtn.setAttribute("aria-label", "Back to top");
  topBtn.innerHTML = '<span aria-hidden="true">↑</span>';
  topBtn.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
  document.body.appendChild(topBtn);
  function onScroll() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
    if (bar) { bar.style.width = pct + "%"; bar.setAttribute("aria-valuenow", String(Math.round(pct))); }
    topBtn.style.display = window.scrollY > 900 ? "block" : "none";
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // ---- share buttons ----
  document.querySelectorAll(".share-btn[data-action]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var url = location.href.split("#")[0];
      var title = document.title;
      var action = btn.getAttribute("data-action");
      if (action === "facebook") {
        window.open("https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(url), "_blank", "noopener,width=640,height=560");
      } else if (action === "twitter") {
        window.open("https://twitter.com/intent/tweet?text=" + encodeURIComponent(title) + "&url=" + encodeURIComponent(url), "_blank", "noopener,width=640,height=560");
      } else if (action === "copy") {
        var done = function () { var old = btn.textContent; btn.textContent = "Copied ✓"; setTimeout(function () { btn.textContent = old; }, 1800); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done).catch(function () {});
      }
    });
  });

  // ---- blog index filters + search + show more ----
  var grid = document.getElementById("gtBlogGrid");
  if (grid) {
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".card[data-cat]"));
    var countEl = document.getElementById("gtBlogCount");
    var emptyEl = document.getElementById("gtBlogEmpty");
    var moreBtn = document.getElementById("gtBlogMore");
    var searchEl = document.getElementById("gtBlogSearch");
    var BATCH = 24, shown = BATCH, activeCat = "All", query = "";
    var params = new URLSearchParams(location.search);
    if (params.get("cat")) activeCat = params.get("cat");
    if (params.get("q")) { query = params.get("q").toLowerCase(); if (searchEl) searchEl.value = params.get("q"); }
    function matches(card) {
      if (activeCat !== "All" && card.getAttribute("data-cat") !== activeCat) return false;
      if (query && card.getAttribute("data-search").indexOf(query) === -1) return false;
      return true;
    }
    function render() {
      var list = cards.filter(matches);
      var filtering = activeCat !== "All" || !!query;
      var limit = filtering ? list.length : shown;
      cards.forEach(function (c) { c.style.display = "none"; });
      list.slice(0, limit).forEach(function (c) { c.style.display = ""; });
      if (countEl) {
        countEl.textContent = filtering
          ? list.length + (list.length === 1 ? " page" : " pages") + (activeCat !== "All" ? " in " + activeCat : "") + (query ? ' matching "' + query + '"' : "")
          : "164 pages (153 articles + 10 category guides + author page) — showing " + Math.min(shown, list.length);
      }
      if (emptyEl) emptyEl.style.display = list.length ? "none" : "block";
      if (moreBtn) {
        var left = list.length - limit;
        moreBtn.style.display = !filtering && left > 0 ? "block" : "none";
        moreBtn.textContent = "Show more articles (" + left + " remaining)";
      }
      document.querySelectorAll(".gt-filter[data-cat]").forEach(function (b) {
        var on = b.getAttribute("data-cat") === activeCat;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", String(on));
      });
    }
    document.querySelectorAll(".gt-filter[data-cat]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeCat = btn.getAttribute("data-cat"); shown = BATCH; render();
      });
    });
    if (searchEl) searchEl.addEventListener("input", function () {
      query = searchEl.value.trim().toLowerCase(); render();
    });
    if (moreBtn) moreBtn.addEventListener("click", function () { shown += BATCH; render(); });
    render();
  }

  // ---- Play-gate live 3D: nothing loads or plays until Play is tapped ----
  document.querySelectorAll(".gt-blog-play[data-exercise]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (btn.disabled) return;
      btn.disabled = true;
      var slug = btn.getAttribute("data-exercise");
      var name = btn.getAttribute("data-name") || slug;
      var gate = btn.closest(".gt-blog-gate");
      var label = btn.querySelector(".gt-blog-play-label");
      if (label) label.textContent = "Loading 3D…";
      import("./exercise-viewer.js").then(function (m) {
        var host = document.createElement("div");
        host.className = "gt-blog-stage";
        host.innerHTML =
          '<div class="stage" id="stage"><div class="vp" id="viewport">' +
          '<div class="livechip"><span class="livedot"></span><span>Live 3D · ' + name + "</span></div>" +
          '<div class="reps" style="display:none">Reps <span id="repCount">0</span></div>' +
          '<div class="hint">Drag to rotate · Pinch to zoom</div>' +
          '<div id="loading" style="display:none"><div id="loadStatus">Loading…</div><div id="loadBarWrap"><div id="loadBar"></div></div><div id="loadPct"></div></div>' +
          '<div id="fallback" style="display:none"><p id="fallbackText"></p></div></div>' +
          '<div class="controls">' +
          '<button id="playBtn" type="button">❚❚ Pause</button>' +
          '<button id="muteBtn" type="button" aria-label="Unmute voice guide (currently muted)" aria-pressed="false" title="Unmute voice guide" class="muted">🔇</button>' +
          '<input id="scrub" type="range" min="0" max="1000" value="0" aria-label="Scrub animation">' +
          '<span class="pct" id="phaseLabel">0%</span>' +
          '<button id="speed05" type="button">0.5×</button>' +
          '<button id="speed10" type="button" class="active">1×</button>' +
          '<button id="resetBtn" type="button">Reset view</button>' +
          '<button id="fsBtn" type="button" aria-label="Enter fullscreen" aria-pressed="false">⛶ Fullscreen</button>' +
          "</div></div>";
        if (gate) gate.replaceWith(host);
        var fs = host.querySelector("#fsBtn");
        if (fs) fs.addEventListener("click", function () {
          var stage = host.querySelector("#stage");
          if (document.fullscreenElement) document.exitFullscreen();
          else if (stage && stage.requestFullscreen) stage.requestFullscreen();
        });
        m.initViewer({
          viewportId: "viewport", fallbackId: "fallback", fallbackTextId: "fallbackText",
          loadingId: "loading", playBtnId: "playBtn", scrubId: "scrub", phaseLabelId: "phaseLabel",
          repCountId: "repCount", speed05Id: "speed05", speed10Id: "speed10", resetBtnId: "resetBtn",
          muteBtnId: "muteBtn", modelUrl: "/assets/models/character.glb",
          animationUrl: "/assets/anim/" + slug + ".json",
          voiceUrl: "/assets/audio/" + slug + ".mp3",
          audioUnlocked: false, exerciseName: name
        });
      }).catch(function (e) {
        btn.disabled = false;
        if (label) label.textContent = "Play 3D animation (retry)";
        console.error(e);
      });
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
