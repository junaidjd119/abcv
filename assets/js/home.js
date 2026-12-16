// Homepage: hero live 3D lazy-loads on Play tap. Mute by default; voice only after unmute.
(function(){
  var loaded=false;
  function load3D(){
    if(loaded)return; loaded=true;
    var btn=document.getElementById('heroPlay');
    if(btn)btn.textContent='Loading 3D…';
    import('./exercise-viewer.js').then(function(m){
      var poster=document.getElementById('heroPoster');
      if(poster)poster.remove();
      if(btn)btn.remove();
      m.initViewer({viewportId:'viewport',fallbackId:'fallback',fallbackTextId:'fallbackText',
        loadingId:'loading',playBtnId:'playBtn',scrubId:'scrub',phaseLabelId:'phaseLabel',
        repCountId:'repCount',speed05Id:'speed05',speed10Id:'speed10',resetBtnId:'resetBtn',
        muteBtnId:'muteBtn',modelUrl:'assets/models/character.glb',
        animationUrl:'assets/anim/barbell-back-squat.json',
        voiceUrl:'assets/audio/barbell-back-squat.mp3',
        audioUnlocked:false,exerciseName:'Barbell Back Squat'});
    }).catch(function(e){
      loaded=false;
      var btn=document.getElementById('heroPlay');
      if(btn)btn.textContent='▶ Play live 3D (retry)';
      console.error(e);
    });
  }
  var b=document.getElementById('heroPlay');
  if(b)b.addEventListener('click',load3D);
  var fs=document.getElementById('fsBtn');
  if(fs)fs.addEventListener('click',function(){
    var stage=document.getElementById('stage');
    if(document.fullscreenElement)document.exitFullscreen();
    else if(stage&&stage.requestFullscreen)stage.requestFullscreen();
  });
})();
