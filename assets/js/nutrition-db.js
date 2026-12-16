
/* Batch 5 — blog TOC/share/tables/cards/back-to-top + nutrition database.
   Content, dates, disclaimers, references untouched. No credentials added.
   3D play-gate untouched: nothing autoplays. */
(function(){
  if(window.__gt5)return; window.__gt5=1;
  var MACROS={"Apple":[0.3,14,0.2],"Banana":[1.1,23,0.3],"Orange":[0.9,12,0.1],"Grapes":[0.7,18,0.2],"Strawberry":[0.7,7.7,0.3],"Mango":[0.8,15,0.4],"Pineapple":[0.5,13,0.1],"Watermelon":[0.6,7.6,0.2],"Papaya":[0.5,11,0.3],"Kiwi":[1.1,15,0.5],"Peach":[0.9,10,0.3],"Pear":[0.4,15,0.1],"Cherry":[1.1,12,0.2],"Blueberry":[0.7,14,0.3],"Raspberry":[1.2,12,0.7],"Avocado":[2,9,15],"Pomegranate":[1.7,19,1.2],"Lemon":[1.1,9.3,0.3],"Coconut":[3.3,15,33],"Date":[2.5,75,0.4],"Plum":[0.7,11,0.3],"Apricot":[1.4,11,0.4],"Fig":[0.8,19,0.3],"Blackberry":[1.4,10,0.5],"Cranberry":[0.5,12,0.1],"Grapefruit":[0.8,11,0.1],"Melon":[0.8,8.2,0.2],"Guava":[2.6,14,1],"Passion Fruit":[2.2,23,0.7],"Lychee":[0.8,17,0.4],"Dragon Fruit":[1.2,13,0.4],"Jackfruit":[1.7,23,0.6],"Tangerine":[0.8,13,0.3],"Persimmon":[0.6,18,0.2],"Starfruit":[1,6.7,0.3],"Mulberry":[1.4,10,0.4],"Cantaloupe":[0.8,8.2,0.2],"Olive":[0.8,6,11],"Tomato":[0.9,3.9,0.2],"Potato":[2,17,0.1],"Onion":[1.1,9.3,0.1],"Carrot":[0.9,10,0.2],"Cucumber":[0.7,3.6,0.1],"Broccoli":[2.8,6.6,0.4],"Cauliflower":[1.9,5,0.3],"Spinach":[2.9,3.6,0.4],"Lettuce":[1.4,2.9,0.2],"Capsicum":[1,6,0.3],"Eggplant":[1,6,0.2],"Cabbage":[1.3,5.8,0.1],"Peas":[5.4,14,0.4],"Corn":[3.3,19,1.4],"Mushroom":[3.1,3.3,0.3],"Garlic":[6.4,33,0.5],"Ginger":[1.8,18,0.8],"Beetroot":[1.6,9.6,0.2],"Radish":[0.7,3.4,0.1],"Pumpkin":[1,6.5,0.1],"Zucchini":[1.2,3.1,0.3],"Celery":[0.7,3,0.2],"Asparagus":[2.2,3.9,0.1],"Sweet Potato":[1.6,20,0.1],"Brussels Sprouts":[3.4,9,0.3],"Artichoke":[2.4,8.5,0.3],"Leek":[1.5,14,0.3],"Okra":[1.9,7.5,0.2],"Green Bean":[1.8,7,0.2],"Turnip":[0.9,6.4,0.1],"Parsnip":[1.2,18,0.3],"Squash":[1.2,3.4,0.2],"Bok Choy":[1.5,2.2,0.2],"Kale":[2.9,4.4,0.4],"Swiss Chard":[1.8,3.7,0.2],"Chicken Breast":[31,0,3.6],"Beef":[26,0,15],"Pork":[27,0,14],"Fish":[22,0,12],"Egg":[13,1.1,11],"Shrimp":[24,0.2,0.3],"Turkey":[29,0,3],"Lamb":[25,0,21],"Tofu":[8,1.9,4.8],"Lentils":[9,20,0.4],"Chickpeas":[19,61,6],"Black Beans":[8.9,24,0.5],"Almonds":[21,22,50],"Peanuts":[26,16,49],"Walnuts":[15,14,65],"Cashews":[18,30,44],"Sunflower Seeds":[21,20,51],"Pistachios":[20,28,45],"Cheese":[25,1.3,33],"Yogurt":[3.5,4.7,3.3],"Salmon":[20,0,13],"Tuna":[28,0,2],"Seitan":[75,14,1.9],"Tempeh":[19,9,11],"Edamame":[11,9,5],"Chia Seeds":[17,42,31],"Flaxseeds":[18,29,42],"Pumpkin Seeds":[30,11,49],"Macadamia Nuts":[7.9,14,76],"Pecan":[9.2,14,72],"Brazil Nuts":[14,12,66],"Pine Nuts":[14,13,68],"White Rice":[2.7,28,0.3],"Brown Rice":[2.6,23,0.9],"Whole Wheat Bread":[13,41,3.4],"White Bread":[9,49,3.2],"Oats":[17,66,6.9],"Quinoa":[4.4,21,1.9],"Pasta":[5.8,25,1.1],"Barley":[12,73,2.3],"Millet":[11,73,4.2],"Cornflakes":[7.5,84,0.9],"Wheat Flour":[10,76,1],"Bagel":[10,49,1.5],"Croissant":[8.2,46,21],"Tortilla":[8.3,49,7.7],"Pancake":[6.4,28,9.7],"Bun":[9,47,4],"Muffin":[6.2,52,16],"Donut":[4.9,51,25],"Biscuit":[6,65,13],"Cracker":[9,61,26],"Rye Bread":[8.5,48,3.3],"Sourdough Bread":[8,50,2],"Pita Bread":[9.1,56,1.2],"Couscous":[3.8,23,0.2],"Bulgur":[3.1,19,0.2],"Buckwheat":[13,72,3.4],"Granola":[9.7,64,20],"Milk":[3.4,5,1],"Butter":[0.9,0.1,81],"Cheddar Cheese":[25,1.3,33],"Mozzarella":[22,2.2,22],"Cream":[2.1,2.8,36],"Ice Cream":[3.5,24,11],"Ghee":[0,0,100],"Paneer":[18,3.6,20],"Condensed Milk":[7.9,54,8.7],"Whipped Cream":[3.2,12.5,22],"Sour Cream":[2.4,4.6,19],"Cream Cheese":[6.2,4.1,34],"Greek Yogurt":[10,3.6,0.4],"Buttermilk":[3.3,4.8,0.9],"Custard":[3.3,18,4],"Pudding":[2.8,20,3],"Milkshake":[3.5,18,2.5],"Yogurt Drink":[2.5,8,1.5],"Cottage Cheese":[11,3.4,4.3],"Ricotta":[11,3,13],"Evaporated Milk":[6.8,10,7.6],"Gouda":[25,2.2,27],"Brie":[21,0.5,28],"Parmesan":[38,4.1,29],"Swiss Cheese":[27,5.4,28],"Feta":[14,4.1,21],"Blue Cheese":[21,2.3,29],"Goat Cheese":[22,2.5,30],"Kefir":[3.3,4.7,2],"Chocolate Cake":[5.3,57.6,15.5],"Vanilla Cake":[4.5,57,12],"Cupcake":[4,54,11],"Brownie":[6.2,59,29],"Apple Pie":[1.9,34,11],"Cheesecake":[5.5,26,23],"Chocolate Chip Cookie":[5.1,65,29],"Danish Pastry":[6.5,47,20],"Eclair":[5.5,30,15],"Scone":[7,50,16],"Pretzel":[10,80,2.6],"Garlic Bread":[8,45,18],"Pizza Slice":[11,33,10],"Burger Bun":[9,47,4],"Hot Dog Bun":[9,48,4],"Sandwich Bread":[9,49,3.2],"Waffle":[7.9,33,14],"Cinnamon Roll":[6.8,55,20],"Macaron":[8.4,60,21],"Puff Pastry":[7.3,45,38],"Shortbread":[6,64,29],"Fruit Cake":[4.5,63,12],"Orange Juice":[0.7,10,0.2],"Apple Juice":[0.1,11,0.1],"Coca Cola":[0,10.6,0],"Pepsi":[0,10.4,0],"Coffee":[0.3,0,0],"Tea":[0,0.3,0],"Milk Tea":[1.5,5,1],"Lemonade":[0,10,0],"Beer":[0.5,3.6,0],"Wine":[0.1,2.6,0],"Whiskey":[0,0,0],"Vodka":[0,0,0],"Smoothie":[1.5,7,0.5],"Energy Drink":[0,11,0],"Coconut Water":[0.7,3.7,0.2],"Soda Water":[0,0,0],"Tomato Juice":[0.9,3.5,0.1],"Carrot Juice":[0.9,9.3,0.2],"Soy Milk":[3.3,6,1.8],"Almond Milk":[0.6,1.5,1.1],"Green Tea":[0,0,0],"Iced Tea":[0,7.2,0],"Latte":[2.2,3.9,1.8],"Cappuccino":[2,3.5,1.6],"Espresso":[0.1,1.7,0.2],"Hot Chocolate":[2.5,13,2.5],"Pineapple Juice":[0.4,13,0.1],"Grape Juice":[0.4,15,0.1],"Potato Chips":[7,53,35],"Popcorn":[13,78,4.3],"Pretzels":[10,80,2.6],"Crackers":[9,61,26],"Trail Mix":[14,45,30],"Granola Bar":[9.7,64,20],"Chocolate Bar":[7.5,59,30],"Candy":[0,98,0],"Gum":[0,97,0],"Marshmallow":[1.8,81,0.2],"Beef Jerky":[33,11,26],"Sausage":[12,2,27],"Samosas":[5,32,18],"Spring Roll":[5,36,9],"Nachos":[7,55,20],"Cheese Puffs":[6,55,35],"Tortilla Chips":[7,63,23],"Pork Rinds":[61,0,31],"Seeds Mix":[21,20,51],"Pita Chips":[11,63,9],"Rice Cakes":[8.2,82,2.8],"Mixed Nuts":[20,21,54],"Dried Figs":[3.3,64,0.9],"Raisins":[3.1,79,0.5],"Jelly Beans":[0,93,0]};
  function mainEl(){return document.querySelector('main#app');}
  function route(){var h=location.pathname;
    if(/^#\/blog\/.+/.test(h))return 'article';
    if(h==='#/blog'||/^#\/blog\?/.test(h))return 'blog';
    if(h==='/nutrition.html')return 'nutrition';
    return 'other';}
  function slug(){var m=(location.hash||'').match(/#\/blog\/([\w-]+)/);return m?m[1]:'';}
  function esc(t){return String(t).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}

  /* ---------- A8/A9: blog card images + meaningful alt ---------- */
  var THUMB={'1200-calorie-diet-plan-pakistan':1,'1500-calorie-diet-plan-pakistan':1,
    '2000-calorie-diet-plan-pakistan':1,'beginner-gym-workout-plan-pakistan':1,
    'best-cheap-protein-foods-pakistan':1,'creatine-guide-pakistan-beginners':1,
    'desi-cheap-weight-loss-diet-plan-pakistan':1,'how-much-protein-per-day-pakistan':1,
    'ramadan-diet-plan-pakistan':1,'walking-for-weight-loss-pakistan':1,
    'weight-gain-diet-plan-pakistan':1,'ultimate-back-training-beginners':1};
  var CAT_HERO={'Fat Loss':'images/heroes/hero-category-fat-loss.jpg',
    'Nutrition':'images/heroes/hero-v3-nutrition.jpg','Cardio':'images/heroes/hero-v3-cardio.jpg',
    'Flexibility':'images/heroes/hero-v3-flexibility.jpg',
    'Home Workouts':'images/heroes/hero-v3-home-workouts.jpg',
    'Muscle Gain':'images/heroes/hero-v3-muscle-gain.jpg',
    'Recovery':'images/heroes/hero-v3-recovery.jpg','Strength':'images/heroes/hero-v3-strength.jpg',
    'Categories':'images/heroes/hero-v3-nutrition-category.jpg'};
  var KEY_HERO=[[/supplement|creatine|vitamin|omega|magnesium|whey/,'images/heroes/hero-v3-supplements.jpg'],
    [/mindset|motivation|habit|discipline|psychology/,'images/heroes/hero-v3-mindset.jpg'],
    [/back|lat|row|pull-?up|deadlift/,'images/heroes/hero-v3-build-a-stronger-back-with-rows.jpg'],
    [/chest|bench|push-?up/,'images/heroes/hero-v3-chest-workout-for-beginners.jpg'],
    [/bicep|arm|curl|tricep/,'images/heroes/hero-v3-heavy-biceps-workout-for-size-gains.jpg'],
    [/core|abs|plank/,'images/heroes/hero-v3-core-stability-workout.jpg'],
    [/stretch|yoga|mobility|flexibility|posture/,'images/heroes/hero-v3-core-mobility-and-stretch.jpg'],
    [/diet|calorie|meal|protein|food|nutrition|cholesterol|diabetes/,'images/heroes/hero-v3-nutrition.jpg'],
    [/home|no-equipment|bodyweight/,'images/heroes/hero-v3-home-workouts.jpg'],
    [/cardio|running|walking|hiit|fat/,'images/heroes/hero-v3-cardio.jpg'],
    [/sleep|recovery|rest|sore/,'images/heroes/hero-v3-recovery.jpg'],
    [/muscle|strength|hypertrophy|progressive/,'images/heroes/hero-v3-muscle-gain.jpg']];
  function cardImage(meta){
    if(THUMB[meta.slug])return 'thumbnails/'+meta.slug+'.jpg';
    var hay=(meta.slug+' '+meta.title).toLowerCase();
    for(var i=0;i<KEY_HERO.length;i++)if(KEY_HERO[i][0].test(hay))return KEY_HERO[i][1];
    return CAT_HERO[meta.cat]||null; /* null = keep accent 3D poster (honest generic) */
  }
  function enhanceCards(){
    var main=mainEl();if(!main||!window.__BLOG__)return;
    var bySlug={};window.__BLOG__.forEach(function(b){bySlug[b.slug]=b;});
    main.querySelectorAll('a[href^="#/blog/"] img').forEach(function(img){
      var a=img.closest('a');var m=(a.getAttribute('href')||'').match(/#\/blog\/([\w-]+)/);
      if(!m)return;var meta=bySlug[m[1]];if(!meta)return;
      img.alt=meta.title+' — GymTranning guide';
      img.loading='lazy';
      if(img.dataset.gt5img===meta.slug)return;
      var path=cardImage(meta);if(!path){img.dataset.gt5img=meta.slug;return;}
      img.dataset.gt5img=meta.slug;
      if(window.__imgUrl)window.__imgUrl(path).then(function(u){
        if(img.dataset.gt5img===meta.slug)img.src=u;
      }).catch(function(){});
    });
  }

  /* ---------- A4/A5/A6/A9/A12: article ---------- */
  function articleHeadings(main){
    var art=main.querySelector('article')||main;
    return Array.prototype.slice.call(art.querySelectorAll('h2')).filter(function(h){
      var t=h.innerText.trim();
      if(!t||/key takeaways/i.test(t)||/related articles/i.test(t))return false;
      if(h.closest('.gt-blog-3d,.gt-blog-gate,aside'))return false;
      return true;});
  }
  function scrollToHeading(h){
    h.setAttribute('tabindex','-1');
    var y=h.getBoundingClientRect().top+window.scrollY-92;
    var reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({top:Math.max(0,y),behavior:reduced?'auto':'smooth'});
    h.focus({preventScroll:true});
  }
  function buildTocList(headings){
    var ol=document.createElement('ol');ol.className='gt5-toc-list';
    headings.forEach(function(h){
      var li=document.createElement('li');
      var btn=document.createElement('button');btn.type='button';btn.className='gt5-toc-link';
      btn.textContent=h.innerText.trim().replace(/\s+/g,' ');
      btn.addEventListener('click',function(){scrollToHeading(h);});
      li.appendChild(btn);ol.appendChild(li);});
    return ol;
  }
  function enhanceToc(main){
    var headings=articleHeadings(main);
    if(headings.length<4)return;
    var widget=main.querySelector('.toc-widget');
    if(widget){
      if(widget.dataset.gt5toc)return;widget.dataset.gt5toc='1';
      var old=widget.querySelector('#toc-list,.toc-list');
      var list=buildTocList(headings);list.id='toc-list';
      if(old)old.replaceWith(list);else widget.appendChild(list);
      var toggle=widget.querySelector('.toc-toggle');
      if(toggle&&!toggle.dataset.gt5){
        toggle.dataset.gt5='1';toggle.setAttribute('aria-expanded','true');
        toggle.addEventListener('click',function(){
          var open=toggle.getAttribute('aria-expanded')!=='true';
          toggle.setAttribute('aria-expanded',String(open));
          list.style.display=open?'':'none';
          list.setAttribute('aria-hidden',String(!open));});
      }
      return;
    }
    if(main.querySelector('.gt5-toc'))return;
    var nav=document.createElement('nav');nav.className='gt5-toc';
    nav.setAttribute('aria-label','Table of contents');
    var toggle2=document.createElement('button');toggle2.type='button';toggle2.className='gt5-toc-toggle';
    toggle2.setAttribute('aria-expanded','true');
    toggle2.innerHTML='Contents <span aria-hidden="true">▾</span>';
    var list2=buildTocList(headings);
    toggle2.addEventListener('click',function(){
      var open=toggle2.getAttribute('aria-expanded')!=='true';
      toggle2.setAttribute('aria-expanded',String(open));
      list2.style.display=open?'':'none';});
    nav.appendChild(toggle2);nav.appendChild(list2);
    var art=main.querySelector('article')||main;
    var anchor=art.querySelector('header')||headings[0];
    if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(nav,anchor.nextSibling);
  }
  function enhanceTables(main){
    main.querySelectorAll('article table, .article-content table').forEach(function(t){
      if(t.closest('.gt5-table-wrap'))return;
      var wrap=document.createElement('div');wrap.className='gt5-table-wrap';
      wrap.setAttribute('tabindex','0');wrap.setAttribute('role','region');
      var cap=t.querySelector('caption');
      wrap.setAttribute('aria-label',cap?cap.innerText.trim():'Article table (scrollable)');
      t.parentNode.insertBefore(wrap,t);wrap.appendChild(t);
      var hint=document.createElement('div');hint.className='gt5-scroll-hint';
      hint.innerHTML='<span aria-hidden="true">⇄</span> Scroll sideways to see the full table';
      wrap.parentNode.insertBefore(hint,wrap.nextSibling);
      function check(){hint.classList.toggle('gt5-on',wrap.scrollWidth>wrap.clientWidth+4);}
      check();window.addEventListener('resize',check);
    });
  }
  function enhanceArticleImgs(main){
    var title=(main.querySelector('h1')||{}).innerText||'GymTranning article';
    main.querySelectorAll('article img').forEach(function(img){
      if(img.alt&&img.alt.trim())return;
      var fig=img.closest('figure');
      var cap=fig&&fig.querySelector('figcaption');
      if(cap&&cap.innerText.trim()){img.alt=cap.innerText.trim();return;}
      var h=img.closest('section,div');
      var head=h&&h.querySelector('h2,h3');
      img.alt=head?head.innerText.trim()+' — illustration for '+title.trim()
                  :title.trim()+' — article illustration';
    });
  }
  function articleUrl(){
    var s=slug();
    return s?'https://gymtranning.com/blog/'+s+'.html':location.href;
  }
  function enhanceShare(main){
    main.querySelectorAll('.share-btn').forEach(function(btn){
      if(btn.dataset.gt5share)return;btn.dataset.gt5share='1';
      var label=(btn.getAttribute('aria-label')||btn.innerText||'').toLowerCase();
      btn.addEventListener('click',function(ev){
        var url=articleUrl();
        var title=(main.querySelector('h1')||{}).innerText||document.title;
        if(/copy/.test(label)){
          ev.preventDefault();ev.stopPropagation();
          var fb=btn.parentNode.querySelector('.gt5-share-feedback');
          if(!fb){fb=document.createElement('span');fb.className='gt5-share-feedback';
            fb.setAttribute('role','status');fb.setAttribute('aria-live','polite');
            btn.parentNode.appendChild(fb);}
          function done(ok){
            fb.className='gt5-share-feedback'+(ok?'':' gt5-err');
            fb.textContent=ok?'Link copied ✓':'Copy failed — link: '+url;
            var orig=btn.innerText;
            if(ok){btn.innerText='Copied ✓';setTimeout(function(){btn.innerText=orig;},2200);}
          }
          if(navigator.clipboard&&navigator.clipboard.writeText){
            navigator.clipboard.writeText(url).then(function(){done(true);},function(){fallback();});
          }else fallback();
          function fallback(){
            try{var ta=document.createElement('textarea');ta.value=url;
              ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);
              ta.select();var ok=document.execCommand('copy');ta.remove();done(!!ok);
            }catch(e){done(false);}
          }
        }else if(/facebook/.test(label)){
          ev.preventDefault();ev.stopPropagation();
          window.open('https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(url),'_blank','noopener,width=640,height=560');
        }else if(/twitter|^x$|share on x/.test(label)||btn.innerText.trim()==='X'){
          ev.preventDefault();ev.stopPropagation();
          window.open('https://twitter.com/intent/tweet?text='+encodeURIComponent(title.trim())+'&url='+encodeURIComponent(url),'_blank','noopener,width=640,height=560');
        }
      },true);
    });
    /* share label contrast (some templates render it dark-on-dark) */
    main.querySelectorAll('*').forEach(function(el){
      if(el.children.length===0&&/^share this article:?$/i.test((el.innerText||'').trim())){
        el.style.color='#a9bcd6';}
    });
  }

  /* ---------- A7: back-to-top ---------- */
  var topBtn=null;
  function ensureTop(){
    if(topBtn)return topBtn;
    topBtn=document.createElement('button');topBtn.type='button';topBtn.className='gt5-top';
    topBtn.setAttribute('aria-label','Back to top');topBtn.innerHTML='<span aria-hidden="true">↑</span>';
    topBtn.addEventListener('click',function(){
      var reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({top:0,behavior:reduced?'auto':'smooth'});});
    document.body.appendChild(topBtn);return topBtn;
  }
  function updateTop(){
    var btn=ensureTop();
    btn.classList.toggle('gt5-show',route()==='article'&&window.scrollY>900);
  }
  window.addEventListener('scroll',updateTop,{passive:true});

  /* ---------- B: nutrition database ---------- */
  function selectedItems(main){
    return Array.prototype.slice.call(main.querySelectorAll('.added-food-item')).map(function(el){
      var name=(el.querySelector('.item-name')||{}).innerText||'';
      var qtyEl=el.querySelector('input[type="number"]');
      var qty=qtyEl?parseFloat(qtyEl.value)||0:0;
      var calMatch=(el.innerText||'').match(/([\d.]+)\s*cal per 100g/);
      return {name:name.trim(),qty:qty,calPer100:calMatch?parseFloat(calMatch[1]):0};
    }).filter(function(x){return x.name;});
  }
  function macroTotals(main){
    var t={p:0,c:0,f:0,cal:0,weight:0,n:0};
    selectedItems(main).forEach(function(it){
      var m=MACROS[it.name]||MACROS[it.name.replace(/\s*\([^)]*\)$/,'')]||[0,0,0];var k=it.qty/100;
      t.p+=m[0]*k;t.c+=m[1]*k;t.f+=m[2]*k;
      t.cal+=it.calPer100*k;t.weight+=it.qty;t.n++;});
    return t;
  }
  function enhanceNutrition(main){
    var tabs=main.querySelector('#foodTabsContent');
    if(!tabs)return;
    /* category tab switching (works with or without Bootstrap JS) */
    main.querySelectorAll('[data-bs-target]').forEach(function(tab){
      if(tab.dataset.gt5tab)return;tab.dataset.gt5tab='1';
      tab.addEventListener('click',function(){
        var target=tab.getAttribute('data-bs-target');
        main.querySelectorAll('[data-bs-target]').forEach(function(x){
          x.classList.toggle('active',x===tab);
          x.setAttribute('aria-selected',String(x===tab));});
        tabs.querySelectorAll('.tab-pane').forEach(function(p){
          var on=('#'+p.id)===target;
          p.style.display='';p.classList.toggle('active',on);p.classList.toggle('show',on);});
        updateFoodCount(main);
      });
    });
    /* food cards keyboard-operable */
    main.querySelectorAll('.food-card').forEach(function(card){
      if(card.dataset.gt5card)return;card.dataset.gt5card='1';
      card.setAttribute('aria-label',(card.querySelector('.food-name')||{}).innerText+
        ', '+(card.querySelector('.food-calories')||{}).innerText+' calories per 100 grams. Activate to add or remove.');
      card.addEventListener('keydown',function(ev){
        if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();card.click();}});
    });
    /* count + empty state */
    if(!main.querySelector('.gt5-food-count')){
      var count=document.createElement('p');count.className='gt5-food-count';
      count.setAttribute('role','status');count.setAttribute('aria-live','polite');
      tabs.parentNode.insertBefore(count,tabs);
      var empty=document.createElement('div');empty.className='gt5-no-foods';
      empty.textContent='No foods match your search. Try a shorter word, for example "chicken" or "rice".';
      tabs.parentNode.insertBefore(empty,tabs.nextSibling);
    }
    /* Polish v7: plate macros live in the single Section-3 card
       (#gtNutBars: macros + daily target). The duplicate batch-5
       .gt5-macros panel is retired. */
    updateFoodCount(main);
    /* v13: section3 capture handler owns search input; batch5 listener removed */
  }
  function visibleFoods(main){
    return Array.prototype.slice.call(main.querySelectorAll('.food-item')).filter(function(i){
      var r=i.getBoundingClientRect();return r.width>0&&r.height>0;});
  }
  function updateFoodCount(main){
    var count=main.querySelector('.gt5-food-count');if(!count)return;
    var search=main.querySelector('#searchInput');
    var q=search?search.value.trim():'';
    var vis=visibleFoods(main);
    var empty=main.querySelector('.gt5-no-foods');
    if(q){
      count.textContent=vis.length===1?'1 food matches "'+q+'"'
        :vis.length+' foods match "'+q+'"';
      /* v13: banner owned by section3 applySearch only */
    }else{
      var active=main.querySelector('#foodTabsContent .tab-pane.active');
      var catName=active?active.id:'';
      var inCat=active?active.querySelectorAll('.food-item:not([data-gt10dup])').length:0;
      count.textContent=inCat?('Showing '+inCat+' foods in '+catName+
        ' — 234 unique foods across eight categories. Search to find any food.')
        :'234 unique foods across eight categories.';
      /* v13: banner owned by section3 applySearch only */
    }
  }
  /* B9: offline PDF export (jsPDF CDN cannot load in the single file).
     Capture the Export button and generate a real PDF locally. */
  function pdfEscape(t){return String(t).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)')
    .replace(/[^\x20-\x7E]/g,'-');}
  function makePdf(lines){
    var pages=[],per=42;
    for(var i=0;i<lines.length;i+=per)pages.push(lines.slice(i,i+per));
    if(!pages.length)pages=[[]];
    var objs=[];function obj(body){objs.push(body);return objs.length;}
    var fontId=obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
    var fontBId=obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
    var pageIds=[];
    var contentIds=pages.map(function(pageLines){
      var stream='BT /F2 20 Tf 56 780 Td (GymTranning Nutrition Report) Tj ET\n';
      var y=748;
      pageLines.forEach(function(line){
        var bold=line.charAt(0)==='#';var text=bold?line.slice(1):line;
        stream+='BT '+(bold?'/F2 13':'/F1 11.5')+' Tf 56 '+y+' Td ('+pdfEscape(text)+') Tj ET\n';
        y-=bold?22:17;});
      stream+='BT /F1 9 Tf 56 40 Td (Generated by GymTranning - estimates for planning, not medical advice.) Tj ET';
      return obj('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
    });
    var pagesId=objs.length+pages.length+1;
    contentIds.forEach(function(cid){
      pageIds.push(obj('<< /Type /Page /Parent '+pagesId+' 0 R /MediaBox [0 0 595 842] '+
        '/Contents '+cid+' 0 R /Resources << /Font << /F1 '+fontId+' 0 R /F2 '+fontBId+' 0 R >> >> >>'));});
    obj('<< /Type /Pages /Kids ['+pageIds.map(function(id){return id+' 0 R';}).join(' ')+
      '] /Count '+pageIds.length+' >>');
    var catalogId=obj('<< /Type /Catalog /Pages '+pagesId+' 0 R >>');
    var out='%PDF-1.4\n';var offsets=[];
    objs.forEach(function(body,i){offsets[i]=out.length;
      out+=(i+1)+' 0 obj\n'+body+'\nendobj\n';});
    var xref=out.length;
    out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n';
    offsets.forEach(function(off){out+=String(off).padStart(10,'0')+' 00000 n \n';});
    out+='trailer\n<< /Size '+(objs.length+1)+' /Root '+catalogId+' 0 R >>\nstartxref\n'+xref+'\n%%EOF';
    return new Blob([out],{type:'application/pdf'});
  }
  document.addEventListener('click',function(ev){
    if(route()!=='nutrition')return;
    var btn=ev.target.closest&&ev.target.closest('button');
    if(!btn||!/export as pdf/i.test(btn.innerText||''))return;
    var main=mainEl();var items=selectedItems(main);
    ev.preventDefault();ev.stopPropagation();
    if(!items.length){
      if(window.showToast)window.showToast('No items to export','info');
      btn.dataset.gt5export='empty';return;
    }
    var t=macroTotals(main);
    var lines=['#Date: '+new Date().toLocaleDateString(),'',
      '#Summary',
      'Total items: '+t.n,
      'Total weight: '+Math.round(t.weight)+' g',
      'Total calories: '+(Math.round(t.cal*10)/10)+' cal',
      'Protein (estimated): '+(Math.round(t.p*10)/10)+' g',
      'Carbs (estimated): '+(Math.round(t.c*10)/10)+' g',
      'Fat (estimated): '+(Math.round(t.f*10)/10)+' g','',
      '#Foods'];
    items.forEach(function(it){
      var m=MACROS[it.name]||MACROS[it.name.replace(/\s*\([^)]*\)$/,'')]||[0,0,0];var k=it.qty/100;
      lines.push(it.name+' - '+it.qty+' g - '+(Math.round(it.calPer100*k*10)/10)+' cal'+
        ' - P '+(Math.round(m[0]*k*10)/10)+' g, C '+(Math.round(m[1]*k*10)/10)+
        ' g, F '+(Math.round(m[2]*k*10)/10)+' g');});
    lines.push('','Values are typical estimates per 100 g, scaled to your quantities.',
      'For planning only - not medical advice. Check food labels for exact values.');
    var blob=makePdf(lines);
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='nutrition-report-'+new Date().toISOString().slice(0,10)+'.pdf';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href);},4000);
    btn.dataset.gt5export='done';
    if(window.showToast)window.showToast('Report exported as PDF','success');
  },true);

  /* ---------- orchestration ---------- */
  var timer=null;
  function enhance(){
    var main=mainEl();if(!main)return;
    var r=route();
    if(r==='blog')enhanceCards();
    else if(r==='article'){
      enhanceToc(main);enhanceTables(main);enhanceArticleImgs(main);enhanceShare(main);
    }else if(r==='nutrition'){
      enhanceNutrition(main);
    }
    updateTop();
  }
  function schedule(){clearTimeout(timer);timer=setTimeout(enhance,180);}
  window.addEventListener('hashchange',function(){schedule();setTimeout(enhance,900);});
  document.addEventListener('DOMContentLoaded',function(){
    var main=mainEl();
    if(main&&window.MutationObserver){
      new MutationObserver(function(muts){
        var relevant=muts.some(function(m){return m.addedNodes.length||m.removedNodes.length;});
        if(relevant)schedule();
      }).observe(main,{childList:true,subtree:true});
    }
    schedule();
  });
  /* selection changes update macro totals + counts promptly */
  document.addEventListener('click',function(){
    if(route()==='nutrition')setTimeout(function(){var m=mainEl();if(m){updateFoodCount(m);}},120);
  },true);
  document.addEventListener('input',function(ev){
    if(route()==='nutrition'&&ev.target.closest&&ev.target.closest('.added-food-item'))
      setTimeout(function(){var m=mainEl();if(m)updateFoodCount(m);},120);
  },true);
})();
