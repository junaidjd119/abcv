
/* Batch 4 — calculator validation + stale-result guard + measured contrast fix.
   No formula is changed: invalid input is blocked with an inline message before
   the page's own handler runs; valid input passes through untouched. */
(function(){
  if(window.__gt4)return; window.__gt4=1;
  var CALC_RE=/calculate|convert|classify|analy[sz]e|estimate|evaluate|track trimester/i;
  var hasResult=false, liveTimer=null;
  function mainEl(){return document.querySelector('main#app')||document.querySelector('main#main-content')||document.querySelector('main');}
  function slug(){var m=location.pathname.match(/\/([\w-]+)\.html/);return m?m[1]:'';}
  function visible(el){if(!el)return false;var r=el.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(el).display!=='none'&&getComputedStyle(el).visibility!=='hidden';}
  /* Calculator category per slug (same map as calc-accent.js in the repo).
     The single-file page chunks run an older calc-accent that reads the
     pathname (the one big file) and falls back to data-gt-cat="health" for
     every calculator, so the route sync — which already owns gt-route-* —
     also owns data-gt-cat and restores both whenever the router or a page
     chunk rewrites body.className / data-gt-cat. */
  var CALC_CAT={};
  [['weight',['bmi-calculator','bodyfat-calculator','caloriecalculator','ideal-weight-calculator','tdee-calculator','weight-metabolic-calculators']],
   ['nutrition',['macro-calculator','nutrition-calculator','protein-calculator','water-intake-calculator']],
   ['heart',['blood-pressure-calculator','cardiovascular-risk-calculator','heart-calculators','heart-rate-zones','max-heart-rate','mean-arterial-pressure-calculator','pulse-pressure-calculator','resting-heart-rate']],
   ['diabetes',['blood-sugar-converter','diabetes-calculators','diabetes-nutrition','diabetes-risk-calculator','hba1c-calculator']],
   ['cholesterol',['cholesterol-calculators','cholesterol-unit-converter','ldl-calculator','ldl-hdl-ratio-calculator','non-hdl-calculator','total-hdl-ratio-calculator']],
   ['kidney',['creatinine-clearance-calculator','creatinine-unit-converter','egfr-calculator','kidney-calculators']],
   ['liver',['ast-alt-ratio-calculator','fib4-calculator','liver-calculators','liver-unit-converter']],
   ['anemia',['anemia-nutrition-calculators','hematocrit-converter','hemoglobin-converter','iron-intake-calculator']],
   ['pregnancy',['gestational-age-calculator','pre-pregnancy-bmi-calculator','pregnancy-calculators','pregnancy-calorie-calculator','pregnancy-calorie-needs-trimester','pregnancy-due-date-calculator','pregnancy-weight-gain-calculator','trimester-calculator']],
   ['cancer',['breast-cancer-risk','cancer-risk-calculators','cancer-risk-factors','colorectal-cancer-risk','lung-cancer-risk','skin-cancer-risk']]
  ].forEach(function(pair){pair[1].forEach(function(slugName){CALC_CAT[slugName]=pair[0];});});
  function syncRoute(){var b=document.body;if(!b)return;var s=slug();if(!s)return;
    Array.prototype.slice.call(b.classList).forEach(function(c){
      if(c.indexOf('gt-route-')===0&&c!=='gt-route-'+s)b.classList.remove(c);});
    if(!b.classList.contains('gt-route-'+s))b.classList.add('gt-route-'+s);
    var cat=CALC_CAT[s]||'health';
    if(b.getAttribute('data-gt-cat')!==cat)b.setAttribute('data-gt-cat',cat);}
  function setRoute(){syncRoute();hasResult=false;scheduleFix();}
  /* ---------- measured contrast fix (headings/labels/captions only) ---------- */
  function parseRGB(c){var m=String(c).match(/rgba?\(([^)]+)\)/);if(!m)return null;var p=m[1].split(',').map(function(x){return parseFloat(x);});return [p[0],p[1],p[2],p.length>3?p[3]:1];}
  function lum(rgb){function f(v){v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4);}return 0.2126*f(rgb[0])+0.7152*f(rgb[1])+0.0722*f(rgb[2]);}
  function ratio(a,b){var x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);}
  function effBgs(el){var n=el;while(n&&n!==document.documentElement){var cs=getComputedStyle(n);
      var img=cs.backgroundImage;
      if(img&&img!=='none'&&/gradient/.test(img)){var stops=[],re=/rgba?\([^)]+\)/g,m;while((m=re.exec(img))){var c=parseRGB(m[0]);if(c&&c[3]>0.85)stops.push(c);}if(stops.length)return stops;}
      var bg=parseRGB(cs.backgroundColor);if(bg&&bg[3]>0.85)return [bg];
      n=n.parentElement;}
    return [[6,10,19,1]];}
  function parseAny(c){c=String(c);
    var m=c.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)/);
    if(m)return[Math.round(m[1]*255),Math.round(m[2]*255),Math.round(m[3]*255),m[4]?parseFloat(m[4]):1];
    return parseRGB(c);}
  function composite(fg,bg){var a=fg[3];return[Math.round(fg[0]*a+bg[0]*(1-a)),
    Math.round(fg[1]*a+bg[1]*(1-a)),Math.round(fg[2]*a+bg[2]*(1-a)),1];}
  /* Effective background candidates: composite every ancestor layer
     (translucent card over gradient stops over page) instead of taking
     the first opaque colour — glass cards lighten the gradient. */
  function splitLayers(img){var out=[],depth=0,cur='';
    for(var i=0;i<img.length;i++){var ch=img[i];
      if(ch==='(')depth++;if(ch===')')depth--;
      if(ch===','&&depth===0){out.push(cur);cur='';}else cur+=ch;}
    if(cur)out.push(cur);return out;}
  function effBgs2(el){var layers=[],n=el;
    while(n&&n!==document.documentElement){var cs=getComputedStyle(n);
      var img=cs.backgroundImage;
      if(img&&img!=='none'&&/gradient/.test(img)){
        /* Each comma layer stacks (dark overlay over category gradient);
           stops within one layer are the alternatives. */
        splitLayers(img).forEach(function(layer){
          var stops=[],re=/(?:rgba?\([^)]+\)|color\(srgb[^)]+\))/g,m;
          while((m=re.exec(layer))){var c=parseAny(m[0]);if(c&&c[3]>0.03)stops.push(c);}
          if(stops.length)layers.push(stops);});
      }
      var bg=parseAny(cs.backgroundColor);
      if(bg&&bg[3]>0.03)layers.push([bg]);
      n=n.parentElement;}
    var cands=[[6,10,19,1]];
    for(var li=layers.length-1;li>=0;li--){var next=[];
      layers[li].forEach(function(stop){cands.forEach(function(base){
        next.push(composite(stop,base));});});
      cands=next.slice(0,24);}
    return cands;}
  function fixContrast(){var main=mainEl();if(!main||!document.body.classList.contains('gt-calc'))return;
    var els=main.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,a,span,div,td,th,small,strong,em,label,legend,caption,summary,button,dt,dd');
    els.forEach(function(el){
      if(el.closest('.gt4-error,.gt4-stale-note'))return;
      var hasText=Array.prototype.some.call(el.childNodes,function(nd){
        return nd.nodeType===3&&nd.textContent.trim();});
      if(!hasText||!visible(el))return;
      var cs=getComputedStyle(el);
      var fg=parseAny(cs.color);if(!fg)return;
      var bgs=effBgs2(el);
      var worst=Math.min.apply(null,bgs.map(function(b){return ratio(fg,b);}));
      var fs=parseFloat(cs.fontSize)||16;
      var need=fs>=32?3:4.5;
      if(worst>=need)return;
      var whiteWorst=Math.min.apply(null,bgs.map(function(b){return ratio([255,255,255],b);}));
      var darkWorst=Math.min.apply(null,bgs.map(function(b){return ratio([15,30,51],b);}));
      if(whiteWorst>=darkWorst){
        el.style.setProperty('color','#ffffff','important');
        if(whiteWorst<need){el.style.backgroundColor='rgba(6,10,19,.62)';
          el.style.borderRadius='6px';el.style.padding='0 .3em';}
      }else{
        el.style.setProperty('color','#0f1e33','important');
        if(darkWorst<need){el.style.backgroundColor='rgba(255,255,255,.92)';
          el.style.borderRadius='6px';el.style.padding='0 .3em';}
      }
      el.dataset.gt4c=worst.toFixed(2);
    });}
  var fixTimer=null;
  /* Batch 9: calculator tables get the same accessible scroll-wrap as
     article tables instead of table-layout:fixed squishing words. */
  function wrapCalcTables(){var main=mainEl();
    if(!main||!document.body.classList.contains('gt-calc'))return;
    main.querySelectorAll('table').forEach(function(t){
      if(t.closest('.gt5-table-wrap'))return;
      var wrap=document.createElement('div');wrap.className='gt5-table-wrap';
      wrap.setAttribute('tabindex','0');wrap.setAttribute('role','region');
      var cap=t.querySelector('caption');
      wrap.setAttribute('aria-label',cap?cap.innerText.trim():'Calculator table (scrollable)');
      t.parentNode.insertBefore(wrap,t);wrap.appendChild(t);
      var hint=document.createElement('div');hint.className='gt5-scroll-hint';
      hint.innerHTML='<span aria-hidden="true">\u21c4</span> Scroll sideways to see the full table';
      wrap.parentNode.insertBefore(hint,wrap.nextSibling);
      function check(){hint.classList.toggle('gt5-on',wrap.scrollWidth>wrap.clientWidth+4);}
      check();window.addEventListener('resize',check);
    });}
  function scheduleFix(){clearTimeout(fixTimer);fixTimer=setTimeout(function(){fixContrast();wrapCalcTables();},250);}
  /* ---------- validation ---------- */
  function labelOf(el){var t='';
    if(el.id){var l=document.querySelector('label[for="'+el.id+'"]');if(l)t=l.textContent;}
    if(!t){var p=el.closest('label');if(p)t=p.textContent;}
    if(!t)t=el.getAttribute('aria-label')||el.placeholder||el.id||'this field';
    return t.replace(/\s+/g,' ').trim().replace(/:$/,'').slice(0,70);}
  /* v8: this validator is for CALCULATOR numeric inputs only. Text, search
     and note fields are optional everywhere (workout/diet notes, nutrition
     search, log names) and must never produce "Please enter ..." errors.
     Non-calculator routes are never validated here at all. */
  function isCalcRoute(){return !!CALC_CAT[slug()]||document.body.classList.contains('gt-calc');}
  function fields(){var main=mainEl();if(!main||!isCalcRoute())return[];
    return Array.prototype.slice.call(main.querySelectorAll('input')).filter(function(el){
      if(el.disabled||el.readOnly)return false;
      if(['number','date'].indexOf(el.type)<0)return false;
      if(el.closest('.herosearch,.gt-wo-row,.gt-wo-edit'))return false;
      if(/search|note/i.test((el.id||'')+' '+(el.className||'')+' '+(el.placeholder||'')+' '+(el.getAttribute('aria-label')||'')))return false;
      return visible(el);});}
  function isOptional(el){return /optional/i.test(labelOf(el))||el.id==='hrzRHR'||el.id==='currentWeek';}
  function checkField(el,errs){var v=String(el.value||'').trim(),lab=labelOf(el);
    if(el.type==='text'||el.tagName==='TEXTAREA')return; /* notes/text: optional, never required */
    if(v===''){errs.push({el:el,msg:'Please enter '+lab+'.'});return;}
    if(el.type==='date'){var d=new Date(v+'T00:00:00');
      if(isNaN(d.getTime())){errs.push({el:el,msg:lab+' is not a valid date.'});return;}
      if(['gestLMP','lmpDate','conceptionDate','triDate'].indexOf(el.id)>=0&&d.getTime()>Date.now())errs.push({el:el,msg:lab+' cannot be in the future.'});
      return;}
    if(el.type==='text')return;
    var n=Number(v);
    if(!isFinite(n)){errs.push({el:el,msg:lab+' must be a number.'});return;}
    var min=el.getAttribute('min'),max=el.getAttribute('max');
    if(min!==null&&min!==''&&n<Number(min))errs.push({el:el,msg:lab+' must be at least '+min+'.'});
    else if(max!==null&&max!==''&&n>Number(max))errs.push({el:el,msg:lab+' must be at most '+max+'.'});
    else if((min===null||min==='')&&n<=0)errs.push({el:el,msg:lab+' must be greater than 0.'});}
  function validate(){if(!isCalcRoute())return[];var errs=[],s=slug(),fs=fields();
    var alt={};
    if(s==='pregnancy-due-date-calculator')alt={dates:['lmpDate','conceptionDate','ivfTransferDate']};
    if(s==='pregnancy-weight-gain-calculator')alt={bmiOrWH:['bmiValue','prepregnancyWeight','prepregnancyHeight']};
    fs.forEach(function(el){
      if(alt.dates&&alt.dates.indexOf(el.id)>=0)return;
      if(alt.bmiOrWH&&alt.bmiOrWH.indexOf(el.id)>=0)return;
      if(isOptional(el)){if(String(el.value||'').trim()!=='')checkField(el,errs);return;}
      checkField(el,errs);});
    if(alt.dates){var any=alt.dates.some(function(id){var el=document.getElementById(id);return el&&String(el.value||'').trim()!=='';});
      if(!any){var f=document.getElementById('lmpDate');errs.push({el:f,msg:'Please enter your Last Menstrual Period (LMP) date, conception date, or IVF transfer date.'});}
      else alt.dates.forEach(function(id){var el=document.getElementById(id);if(el&&String(el.value||'').trim()!=='')checkField(el,errs);});}
    if(alt.bmiOrWH){var bmi=document.getElementById('bmiValue'),w=document.getElementById('prepregnancyWeight'),h=document.getElementById('prepregnancyHeight');
      var hasBmi=bmi&&String(bmi.value||'').trim()!=='',hasW=w&&String(w.value||'').trim()!=='',hasH=h&&String(h.value||'').trim()!=='';
      if(hasBmi)checkField(bmi,errs);
      if(hasW)checkField(w,errs);
      if(hasH)checkField(h,errs);
      if(!hasBmi&&!(hasW&&hasH))errs.push({el:w||bmi,msg:'Please enter your pre-pregnancy weight and height, or enter your BMI directly.'});}
    var bfW=document.getElementById('bfWaist'),bfN=document.getElementById('bfNeck');
    if(bfW&&bfN&&bfW.value&&bfN.value&&Number(bfW.value)<=Number(bfN.value)&&!errs.some(function(e){return e.el===bfW||e.el===bfN;}))
      errs.push({el:bfW,msg:'Waist circumference should be larger than neck circumference. Please check both measurements.'});
    [['systolicInput','diastolicInput'],['mapSys','mapDia'],['pSys','pDia']].forEach(function(pair){
      var a=document.getElementById(pair[0]),b=document.getElementById(pair[1]);
      if(a&&b&&a.value&&b.value&&Number(a.value)<=Number(b.value)&&!errs.some(function(e){return e.el===a||e.el===b;}))
        errs.push({el:a,msg:'Systolic pressure should be higher than diastolic pressure. Please check both numbers.'});});
    return errs;}
  function clearErrors(){var main=mainEl();if(!main)return;
    main.querySelectorAll('.gt4-error').forEach(function(e){e.remove();});
    main.querySelectorAll('.gt4-invalid').forEach(function(e){e.classList.remove('gt4-invalid');e.removeAttribute('aria-invalid');});}
  function showErrors(errs,anchor){clearErrors();var main=mainEl();if(!main||!errs.length)return;
    errs.forEach(function(e){if(e.el){e.el.classList.add('gt4-invalid');e.el.setAttribute('aria-invalid','true');}});
    var box=document.createElement('div');box.className='gt4-error';box.setAttribute('role','alert');
    box.innerHTML='<strong>Please check your inputs:</strong><ul>'+errs.map(function(e){return '<li>'+e.msg.replace(/</g,'&lt;')+'</li>';}).join('')+'</ul>';
    if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(box,anchor);
    else{var f=main.querySelector('form');if(f)f.appendChild(box);else main.prepend(box);}
    if(errs[0].el)errs[0].el.focus({preventScroll:false});}
  /* ---------- stale result marking ---------- */
  function resultEls(){var main=mainEl();if(!main)return[];
    var all=Array.prototype.slice.call(main.querySelectorAll('[id*="result" i],[class*="result" i],[id*="output" i],[class*="output" i],.gt-viz2'));
    return all.filter(function(el){
      if(!visible(el)||!/\d/.test(el.textContent))return false;
      if(/disclaimer/i.test(el.className||''))return false;
      return !all.some(function(o){return o!==el&&o.contains(el)&&visible(o)&&/\d/.test(o.textContent)&&!/disclaimer/i.test(o.className||'');});});}
  function markStale(){resultEls().forEach(function(el){
      if(!el.querySelector(':scope > .gt4-stale-note')){var note=document.createElement('div');
        note.className='gt4-stale-note';note.textContent='Previous result \u2014 inputs changed. Calculate again to update.';
        el.insertBefore(note,el.firstChild);}
      el.classList.add('gt4-stale');});}
  var staleTimer=null;
  function resultSnapshot(){return resultEls().map(function(el){
      var t=el.textContent;var note=el.querySelector(':scope > .gt4-stale-note');
      if(note)t=t.replace(note.textContent,'');return t;}).join('|');}
  function scheduleStale(){var before=resultSnapshot();clearTimeout(staleTimer);
    staleTimer=setTimeout(function(){if(resultSnapshot()===before)markStale();else clearStale();},450);}
  function clearStale(){var main=mainEl();if(!main)return;
    main.querySelectorAll('.gt4-stale-note').forEach(function(e){e.remove();});
    main.querySelectorAll('.gt4-stale').forEach(function(e){e.classList.remove('gt4-stale');});}
  function calcButton(){var main=mainEl();if(!main)return null;
    return Array.prototype.slice.call(main.querySelectorAll('button,input[type=submit]')).filter(function(b){
      return visible(b)&&CALC_RE.test(b.textContent||b.value||'')&&!b.classList.contains('tab-btn');})[0]||null;}
  /* ---------- events ---------- */
  document.addEventListener('click',function(e){
    var btn=e.target.closest?e.target.closest('button,input[type=submit],input[type=button]'):null;
    var main=mainEl();if(!btn||!main||!main.contains(btn)||!isCalcRoute())return;
    var text=(btn.textContent||btn.value||'').trim();
    if(/reset/i.test(text)){clearErrors();clearStale();hasResult=false;
      setTimeout(function(){main.querySelectorAll('.gt-viz2').forEach(function(x){x.remove();});},60);return;}
    if(btn.classList.contains('tab-btn')||!CALC_RE.test(text))return;
    var errs=validate();
    if(errs.length){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
      showErrors(errs,btn);markStale();return;}
    clearErrors();clearStale();
    main.querySelectorAll('.gt-viz2').forEach(function(x){x.remove();});
    hasResult=true;
  },true);
  document.addEventListener('submit',function(e){
    var main=mainEl();if(!main||!main.contains(e.target)||!isCalcRoute())return;
    if(!calcButton())return;
    var errs=validate();
    if(errs.length){e.preventDefault();e.stopPropagation();showErrors(errs,calcButton());markStale();}
  },true);
  document.addEventListener('input',function(e){
    var main=mainEl();if(!main||!main.contains(e.target)||!isCalcRoute())return;
    if(/search|note/i.test((e.target.id||'')+' '+(e.target.className||'')+' '+(e.target.placeholder||'')+' '+(e.target.getAttribute&&e.target.getAttribute('aria-label')||'')))return;
    var el=e.target;
    if(el.classList&&el.classList.contains('gt4-invalid')){el.classList.remove('gt4-invalid');el.removeAttribute('aria-invalid');}
    /* Fix #12: an error box must not linger after the input is corrected;
       re-check on input and clear it as soon as everything validates. */
    if(main.querySelector('.gt4-error')&&!validate().length)clearErrors();
    if(!calcButton()&&fields().length){ /* live converter: validate as you type */
      clearTimeout(liveTimer);liveTimer=setTimeout(function(){
        var errs=validate();
        if(errs.length){showErrors(errs,fields()[0]);markStale();}
        else{clearErrors();clearStale();hasResult=true;}
      },500);return;}
    if(hasResult)scheduleStale();
  },true);
  document.addEventListener('change',function(e){
    var main=mainEl();if(!main||!main.contains(e.target))return;
    if(hasResult&&calcButton())scheduleStale();
  },true);
  window.addEventListener('hashchange',function(){
    setRoute();setTimeout(setRoute,60);setTimeout(scheduleFix,600);});
  /* Batch 9: no permanent polling. Route class/category restore is driven
     by the body class/data-gt-cat MutationObserver below (fires whenever
     the router rewrites body.className) + hashchange; contrast/table wrap
     by the debounced main observer. */
  function boot(){setRoute();var main=mainEl();
    setTimeout(function(){if(resultEls().length)hasResult=true;},700);
    if(window.MutationObserver){
      if(main)new MutationObserver(function(){scheduleFix();}).observe(main,{childList:true,subtree:true});
      new MutationObserver(function(){syncRoute();})
        .observe(document.body,{attributes:true,attributeFilter:['class','data-gt-cat']});
    }}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
