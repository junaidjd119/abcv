/* Multipage shell extras: poster files, shared Live-3D stage mount
   (mute-by-default, voice only on unmute), fullscreen on every stage. */
window.__posterUrl=function(slug){window.__pu=window.__pu||{};if(!window.__pu[slug])window.__pu[slug]=fetch('assets/posters/'+slug+'.webp.b64').then(function(r){if(!r.ok)throw 0;return r.text();}).then(function(t){return 'data:image/webp;base64,'+t.trim();});return window.__pu[slug];};
(function(){
 var viewer=null,loading=false,pending=null;
 window.__mountViewer=function(slug,name){
  var poster=document.getElementById('gt3d-posterwrap'); if(poster)poster.classList.add('hidden');
  var fb=document.getElementById('gt3d-fallback'); if(fb)fb.classList.add('hidden');
  if(viewer){viewer.setAnimation({animationUrl:'assets/anim/'+slug+'.json',voiceUrl:'assets/audio/'+slug+'.mp3',exerciseName:name||slug});return;}
  if(loading){pending=[slug,name];return;}
  loading=true;
  var ld=document.getElementById('gt3d-loading'); if(ld)ld.classList.remove('hidden');
  import('./exercise-viewer.js').then(function(mod){
   viewer=mod.initViewer({viewportId:'gt3d-viewport',fallbackId:'gt3d-fallback',fallbackTextId:'gt3d-fallbackText',
    loadingId:'gt3d-loading',playBtnId:'gt3d-play',scrubId:'gt3d-scrub',phaseLabelId:'gt3d-phase',repCountId:'gt3d-reps',
    speed05Id:'gt3d-s05',speed10Id:'gt3d-s10',resetBtnId:'gt3d-reset',muteBtnId:'gt3d-mute',
    modelUrl:'assets/models/character.glb',animationUrl:'assets/anim/'+slug+'.json',
    voiceUrl:'assets/audio/'+slug+'.mp3',audioUnlocked:false,exerciseName:name||slug});
   loading=false;
   if(pending){var p=pending;pending=null;window.__mountViewer(p[0],p[1]);}
  }).catch(function(){loading=false;var ft=document.getElementById('gt3d-fallbackText');
   if(ft)ft.textContent='The 3D animation could not be loaded. Please check your connection and tap Play again.';
   var f=document.getElementById('gt3d-fallback');if(f)f.classList.remove('hidden');});
 };
 document.addEventListener('click',function(e){
  var chip=e.target.closest&&e.target.closest('.pchip4');
  if(chip){e.stopPropagation();e.preventDefault();
   document.querySelectorAll('.pchip4').forEach(function(c){c.classList.toggle('on',c===chip);});
   var nm=document.getElementById('gt3d-now-name')||document.getElementById('wp4-now-name');
   if(nm)nm.textContent=chip.getAttribute('data-pvname');
   window.__mountViewer(chip.getAttribute('data-pv'),chip.getAttribute('data-pvname'));return;}
  if(e.target.id==='gt3d-load'){e.stopPropagation();e.preventDefault();
   window.__mountViewer('barbell-back-squat','Barbell Back Squat');return;}
  var b=e.target.closest&&e.target.closest('[data-gt-fullscreen]');if(!b)return;
  var t=document.querySelector(b.getAttribute('data-gt-fullscreen'));if(!t)return;
  if(document.fullscreenElement)document.exitFullscreen();else if(t.requestFullscreen)t.requestFullscreen();
 },true);
})();
