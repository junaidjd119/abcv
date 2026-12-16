
"use strict";
/* Batch 2 — header/mobile nav/search enhancements. Enhances the existing
   shell in place; no routes, content or data changed. */
(function(){
  var btn=document.getElementById("menuBtn"),nav=document.getElementById("mainNav");
  if(btn&&nav){
    btn.setAttribute("aria-controls","mainNav");
    /* 2/3. Accordion toggles for each submenu group (mobile/tablet drawer) */
    nav.querySelectorAll(".navitem").forEach(function(item,i){
      var link=item.querySelector(":scope > a"),drop=item.querySelector(":scope > .dropdown");
      if(!link||!drop||item.querySelector(".gt-acc-toggle"))return;
      if(!drop.id)drop.id="gt-submenu-"+i;
      var t=document.createElement("button");
      t.type="button";t.className="gt-acc-toggle";
      t.setAttribute("aria-expanded","false");
      t.setAttribute("aria-controls",drop.id);
      t.setAttribute("aria-label",link.textContent.replace(/[▾\s]+$/,"").trim()+" submenu");
      t.textContent="▾";
      t.addEventListener("click",function(){
        var open=item.classList.toggle("gt-expanded");
        t.setAttribute("aria-expanded",open?"true":"false");
        t.textContent=open?"▴":"▾";
      });
      item.insertBefore(t,drop);
    });
    /* 6/7. Sync scroll-lock + aria state with the drawer, however it closes */
    var savedY=null,navJump=false;
    /* Batch 9: closing via a nav link is a navigation (new page starts at
       top); only cancel/Escape/toggle restores the previous scroll. */
    nav.addEventListener("click",function(e){
      if(e.target.closest&&e.target.closest('a[href^="#/"]'))navJump=true;},true);
    function sync(){
      var open=nav.classList.contains("open");
      if(open&&savedY===null){
        savedY=window.scrollY;
        document.body.classList.add("gt-nav-open");
        document.documentElement.style.overflow="hidden";
        document.body.style.overflow="hidden";
      }else if(!open&&savedY!==null){
        var y=navJump?0:savedY;savedY=null;navJump=false;
        document.body.classList.remove("gt-nav-open");
        document.documentElement.style.overflow="";
        document.body.style.overflow="";
        window.scrollTo({top:y,left:0,behavior:"instant"});
      }
      btn.setAttribute("aria-expanded",open?"true":"false");
      btn.setAttribute("aria-label",open?"Close menu":"Open menu");
    }
    new MutationObserver(sync).observe(nav,{attributes:true,attributeFilter:["class"]});
    sync();
    /* 5. Escape closes the drawer and returns focus to the menu button */
    document.addEventListener("keydown",function(e){
      if(e.key==="Escape"&&nav.classList.contains("open")){
        nav.classList.remove("open");sync();btn.focus();
      }
    });
  }
  /* Batch 9 nav IA: highlight the right parent for every route (the
     router's setNav keys predate the consolidated Planners/Nutrition
     parents, so remap after it runs). */
  function navParent(){
    var h=location.pathname,key="home";
    var m=h.match(/\/([\w-]+)\.html/);
    if(/^#\/(exercise|exercises|category|categories)/.test(h))key="ex";
    else if(/^#\/calculators/.test(h))key="calc";
    else if(/^#\/blog/.test(h))key="blog";
    else if(/^#\/tools/.test(h))key="planners";
    else if(m){
      var slug=m[1];
      if(slug==="search")key="search";
      else if(slug==="nutrition"||slug==="recipes"||slug==="nutrition-calculator")key="nutrition";
      else if(slug==="dietplanner")key="diet";
      else if(slug==="about")key="";
      else if(["workoutplanner","workout-log","progress-tracker","start-here","resources"].indexOf(slug)>-1)key="planners";
      else if(slug==="video-library")key="ex";
      else if(document.body.classList.contains("gt-calc")||
        /calculator|converter|zones|risk|tracker-calc/.test(slug))key="calc";
      else key=""; /* legal/resource pages highlight nothing */
    }
    document.querySelectorAll("#mainNav [data-nav]").forEach(function(a){
      a.classList.toggle("on",a.dataset.nav===key);});
  }
  window.addEventListener("hashchange",function(){
    setTimeout(navParent,0);setTimeout(navParent,120);setTimeout(navParent,650);});
  setTimeout(navParent,300);setTimeout(navParent,900);
  /* 11–14. Search page: placeholder, exact calculator/tool ranking,
     ArrowUp/ArrowDown/Enter keyboard navigation, Escape clears. */
  var activeIdx=-1;
  function rankAndWire(){
    var inp=document.getElementById("search-input");
    if(!inp)return;
    if(/medicines/i.test(inp.placeholder||""))
      inp.placeholder="Search workouts, calculators, diets, articles...";
    var box=document.getElementById("search-results");
    if(!box)return;
    var items=[].slice.call(box.querySelectorAll(":scope > .result-item"));
    if(!items.length)return;
    var q=(inp.value||"").trim().toLowerCase();
    var sig=q+"|"+items.length+"|"+(items[0].querySelector("a")||{}).href;
    if(box.dataset.gtRanked!==sig&&q){
      var score=function(it){
        var a=it.querySelector("a");if(!a)return 0;
        var title=a.textContent.trim().toLowerCase().replace(/ in live 3d$/,"").replace(/-/g," ");
        var href=a.getAttribute("href")||"";
        var isTool=/^#\/page\//.test(href)&&/(calculator|planner|tracker|log|nutrition|recipes|tools)/.test(href);
        var sc=0;
        if(title===q||title===q+" calculator")sc+=1000;
        if(title.indexOf(q)===0)sc+=400;
        if(title.indexOf(q)>-1)sc+=200;
        if(isTool&&title.indexOf(q)>-1)sc+=600;      /* exact calculator/tool first */
        if(isTool)sc+=50;
        if(/^#\/blog\//.test(href))sc-=10;
        return sc;
      };
      items.map(function(it,i){return{it:it,i:i,sc:score(it)}})
        .sort(function(x,y){return y.sc-x.sc||x.i-y.i})
        .forEach(function(r){box.appendChild(r.it)});
      box.dataset.gtRanked=q+"|"+items.length+"|"+(box.querySelector(":scope > .result-item a")||{}).href;
      items=[].slice.call(box.querySelectorAll(":scope > .result-item"));
    }
    box.setAttribute("role","listbox");
    items.forEach(function(it,i){
      if(!it.id)it.id="gt-search-result-"+i;
      it.setAttribute("role","option");
      it.setAttribute("aria-selected",i===activeIdx?"true":"false");
      it.classList.toggle("gt-search-active",i===activeIdx);
    });
    if(activeIdx>=0&&items[activeIdx])inp.setAttribute("aria-activedescendant",items[activeIdx].id);
    else inp.removeAttribute("aria-activedescendant");
  }
  document.addEventListener("keydown",function(e){
    var inp=document.getElementById("search-input");
    if(!inp||document.activeElement!==inp)return;
    var box=document.getElementById("search-results");
    var items=box?[].slice.call(box.querySelectorAll(":scope > .result-item")):[];
    if(e.key==="ArrowDown"&&items.length){
      e.preventDefault();activeIdx=Math.min(activeIdx+1,items.length-1);rankAndWire();
      items[activeIdx].scrollIntoView({block:"nearest"});
    }else if(e.key==="ArrowUp"&&items.length){
      e.preventDefault();activeIdx=Math.max(activeIdx-1,-1);rankAndWire();
      if(activeIdx>=0)items[activeIdx].scrollIntoView({block:"nearest"});
    }else if(e.key==="Enter"&&activeIdx>=0&&items[activeIdx]){
      var a=items[activeIdx].querySelector("a");
      if(a){e.preventDefault();location.href=a.getAttribute("href");}
    }else if(e.key==="Escape"){
      if(activeIdx>=0){activeIdx=-1;rankAndWire();}
      else if(inp.value){inp.value="";inp.dispatchEvent(new Event("input",{bubbles:true}));}
    }
  });
  document.addEventListener("input",function(e){
    if(e.target&&e.target.id==="search-input"){activeIdx=-1;setTimeout(rankAndWire,60);}
  });
  new MutationObserver(function(){rankAndWire();})
    .observe(document.querySelector("main#app")||document.body,{childList:true,subtree:true});
  rankAndWire();
})();
