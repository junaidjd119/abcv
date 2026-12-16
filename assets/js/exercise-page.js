// Exercise page: 3D viewer lazy-loads ONLY on Play tap (shared model +
// per-exercise animation chunk). Voice MP3 loads only on unmute
// (enforced in exercise-viewer.js). Mute by default. Fullscreen on stage
// and on the video pane (verified-video pages only).
(function(){
  var cfg=window.GT_EXERCISE||{};
  var loaded=false,viewer=null;
  function load3D(){
    if(loaded||!cfg.slug)return;loaded=true;
    var btn=document.getElementById('load3d');
    if(btn)btn.textContent='Loading 3D…';
    import('./exercise-viewer.js').then(function(m){
      var poster=document.getElementById('exPoster');
      if(poster)poster.remove();
      if(btn)btn.remove();
      viewer=m.initViewer({viewportId:'viewport',fallbackId:'fallback',fallbackTextId:'fallbackText',
        loadingId:'loading',playBtnId:'playBtn',scrubId:'scrub',phaseLabelId:'phaseLabel',
        repCountId:'repCount',speed05Id:'speed05',speed10Id:'speed10',resetBtnId:'resetBtn',
        muteBtnId:'muteBtn',modelUrl:'../assets/models/character.glb',
        animationUrl:'../assets/anim/'+cfg.slug+'.json',
        voiceUrl:'../assets/audio/'+cfg.slug+'.mp3',
        audioUnlocked:false,exerciseName:cfg.name});
      window.__gtViewer=viewer;
    }).catch(function(e){
      loaded=false;
      var b=document.getElementById('load3d');
      if(b)b.textContent='▶ Play live 3D (retry)';
      console.error(e);
    });
  }
  var play=document.getElementById('load3d');
  if(play)play.addEventListener('click',load3D);

  function fs(el){
    if(document.fullscreenElement)document.exitFullscreen();
    else if(el&&el.requestFullscreen)el.requestFullscreen();
  }
  var fsBtn=document.getElementById('fsBtn');
  if(fsBtn)fsBtn.addEventListener('click',function(){fs(document.getElementById('stage'));});
  var vfs=document.getElementById('videoFsBtn');
  if(vfs)vfs.addEventListener('click',function(){fs(document.getElementById('videoPane'));});

  // Tabs: only present on verified-video pages.
  var t3=document.getElementById('tab3d'),tv=document.getElementById('tabVideo'),
      vp=document.getElementById('videoPaneWrap'),slot=document.getElementById('exSlot');
  if(t3&&tv&&vp&&slot){
    tv.addEventListener('click',function(){
      tv.classList.add('on');t3.classList.remove('on');
      tv.setAttribute('aria-selected','true');t3.setAttribute('aria-selected','false');
      vp.style.display='block';slot.style.display='none';
      if(viewer&&viewer.setPlaying)viewer.setPlaying(false);
    });
    t3.addEventListener('click',function(){
      t3.classList.add('on');tv.classList.remove('on');
      t3.setAttribute('aria-selected','true');tv.setAttribute('aria-selected','false');
      vp.style.display='none';slot.style.display='block';
      var v=document.getElementById('exVideo');if(v)v.pause();
      if(viewer&&viewer.setPlaying)viewer.setPlaying(true);
    });
  }

  // Save actions (v13 keys preserved: gt_custom_routine / gt_pending_log).
  var daySel=document.getElementById('gtPlanDay'),
      addBtn=document.getElementById('gtAddPlan'),
      logBtn=document.getElementById('gtLogEx'),
      status=document.getElementById('gtSaveStatus');
  function readRoutine(){
    try{var raw=localStorage.getItem('gt_custom_routine');
      if(!raw)return null;var r=JSON.parse(raw);
      return (r&&Array.isArray(r.days)&&r.meta)?r:null;}catch(e){return null;}
  }
  if(daySel&&addBtn&&logBtn&&cfg.slug){
    var r0=readRoutine();
    if(r0&&r0.meta.target_type!=='challenge'&&r0.days.length){
      daySel.style.display='';
      daySel.innerHTML=r0.days.map(function(d,i){
        return '<option value="'+i+'">Day '+(i+1)+' — '+String(d.title||'Workout').replace(/</g,'&lt;')+'</option>';
      }).join('');
    }
    addBtn.addEventListener('click',function(){
      var r=readRoutine();
      if(r&&r.meta.target_type==='challenge'){
        status.innerHTML='Your saved plan is a 30-day challenge, so exercises cannot be added to it. Generate a custom routine in the <a href="/workoutplanner.html">Workout Planner</a> first — it will not be overwritten here.';
        return;
      }
      if(!r){
        r={title:'My Workout Plan',
           meta:{goal:'custom_plan',location:cfg.equip==='Bodyweight'?'home':'gym',
                 experience:String(cfg.level||'beginner').toLowerCase(),days:1,target_type:'custom'},
           days:[{title:'My Exercises',data:[]}]};
      }
      var dayIdx=Math.min(parseInt(daySel.value||'0',10)||0,r.days.length-1);
      var day=r.days[dayIdx];
      if(day.data.some(function(x){return x.slug===cfg.slug||x.name===cfg.name;})){
        status.innerHTML=cfg.name+' is already in Day '+(dayIdx+1)+'. <a href="/workoutplanner.html">Open Workout Planner →</a>';
        return;
      }
      day.data.push({name:cfg.name,slug:cfg.slug,sets:cfg.sets||3,reps:String(cfg.reps||''),tip:cfg.tip||''});
      try{localStorage.setItem('gt_custom_routine',JSON.stringify(r));}
      catch(e){status.textContent='Could not save — this browser blocked local storage.';return;}
      status.innerHTML='Added '+cfg.name+' to Day '+(dayIdx+1)+'. <a href="/workoutplanner.html">Open Workout Planner →</a>';
    });
    logBtn.addEventListener('click',function(){
      try{localStorage.setItem('gt_pending_log',JSON.stringify(
        {slug:cfg.slug,name:cfg.name,sets:cfg.sets||3,amount:cfg.amount,unit:cfg.unit,
         equip:cfg.equip,display:cfg.setsDisplay,ts:Date.now()}));}catch(e){}
      location.href='/workout-log.html';
    });
  }
})();
