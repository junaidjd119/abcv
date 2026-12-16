
/* Batch 6 — user data only (polish v7, 2026-12-15).
   Legacy workout/diet hooks retired: Section 4 owns routine persistence,
   Section 2 owns diet validation, structured persistence, swap keyboard
   access and the old-v1-snapshot notice. The batch-6 dietTick HTML-snapshot
   restore raced that engine, so it and every dead legacy branch are gone.
   What remains: corrupt-storage sanitising before page scripts run, and
   Progress/Log validated JSON backup export/import with preview. */
(function(){
  if(window.__gt6)return; window.__gt6=1;
  var DIET_KEY='gt_diet_plan_v1';
  var state={route:'',importData:null};
  function slug(){var m=location.pathname.match(/\/([\w-]+)\.html/);return m?m[1]:'';}
  function mainEl(){return document.querySelector('main#app');}
  function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
  function lsSet(k,v){try{localStorage.setItem(k,v);return true;}catch(e){return false;}}
  function lsDel(k){try{localStorage.removeItem(k);}catch(e){}}
  function parseJSON(s){try{return JSON.parse(s);}catch(e){return null;}}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  /* Storage integrity: a corrupt saved value must not break page init
     (the planner's own renderHistory JSON.parse throws on bad data).
     Runs in <head>, before any page script. Valid data is untouched. */
  (function sanitizeStorage(){
    function bad(k,check){
      var v=lsGet(k); if(v==null)return;
      var p=parseJSON(v);
      if(p===null||!check(p))lsDel(k);
    }
    bad('gt_custom_routine',function(p){return p&&Array.isArray(p.days)&&!!p.meta;});
    bad('gt_workout_history',function(p){return Array.isArray(p);});
    bad('gt_workout_log_v1',function(p){return p&&Array.isArray(p.sessions);});
    bad(DIET_KEY,function(p){return p&&((p.version===2&&Array.isArray(p.days))||(p.v===1&&!!p.days&&typeof p.activeDashHtml==='string'));});
    bad('gt_user_profile_v1',function(p){return p&&typeof p==='object'&&!Array.isArray(p)&&p.version===1;});
    bad('gt_nutrition_plate_v1',function(p){return p&&typeof p==='object'&&!Array.isArray(p)&&p.version===1&&Array.isArray(p.items);});
    var xp=lsGet('gt_user_xp');
    if(xp!=null&&!/^\d+(\.\d+)?$/.test(String(xp).trim()))lsDel('gt_user_xp');
  })();
  function visible(el){if(!el)return false;var r=el.getBoundingClientRect();
    return r.width>0&&r.height>0&&getComputedStyle(el).display!=='none';}

  /* Legacy A/B (workout restore, diet snapshot/validation/swap hooks)
     retired in polish v7 — Section 2/4 engines own those routes. */

  /* ================= C. Backup / restore ================= */
  var BACKUP_KEYS=['gt_workout_log_v1','gt_workout_history','gt_custom_routine','gt_user_xp',DIET_KEY,'gt_user_profile_v1','gt_nutrition_plate_v1','gt_hiit30_v1','gt_xp_awarded_v1','gt11_nut_preset'];
  function isBackupKey(k){
    return BACKUP_KEYS.indexOf(k)>=0||/^gt_note_\d+_\d+$/.test(k);
  }
  function collectBackup(){
    var keys={};
    for(var i=0;i<localStorage.length;i++){
      var k=localStorage.key(i);
      if(k&&isBackupKey(k))keys[k]=localStorage.getItem(k);
    }
    return keys;
  }
  function validateBackup(obj){
    var errs=[];
    if(!obj||typeof obj!=='object'||Array.isArray(obj))
      return {errs:['This file is not a GymTranning backup (expected a JSON object).']};
    if(obj.type!=='gymtranning-backup')
      errs.push('This file is not a GymTranning backup (missing type "gymtranning-backup").');
    if(obj.version!==1)
      errs.push('Unsupported backup version: '+String(obj.version)+' (this page reads version 1).');
    if(!obj.keys||typeof obj.keys!=='object'||Array.isArray(obj.keys)){
      errs.push('Backup has no saved-data section.');
      return {errs:errs};
    }
    var names=Object.keys(obj.keys);
    if(!names.length)errs.push('Backup contains no saved data.');
    names.forEach(function(k){
      if(!isBackupKey(k)){errs.push('Unknown data key "'+k+'" — file rejected.');return;}
      var v=obj.keys[k];
      if(typeof v!=='string'){errs.push(k+' must be stored as text.');return;}
      if(k==='gt_user_xp'){
        if(!/^\d+(\.\d+)?$/.test(v.trim()))errs.push('Saved XP is not a number.');
        return;
      }
      if(/^gt_note_/.test(k))return;
      var p=parseJSON(v);
      if(p===null){errs.push(k+' is not valid JSON.');return;}
      if(k==='gt_workout_log_v1'){
        if(!p||!Array.isArray(p.sessions))errs.push('Workout log has no sessions list.');
        else p.sessions.forEach(function(s,i){
          if(!s||typeof s.exercise!=='string'||!Array.isArray(s.sets))
            errs.push('Workout log session '+(i+1)+' is malformed.');
          else s.sets.forEach(function(set){
            if(!set||!isFinite(Number(set.reps))||!isFinite(Number(set.weight)))
              errs.push('Workout log session '+(i+1)+' has a set without numeric reps/weight.');
          });
        });
      }
      if(k==='gt_workout_history'){
        if(!Array.isArray(p))errs.push('Recent plans must be a list.');
        else p.forEach(function(h,i){
          if(!h||typeof h.title!=='string')
            errs.push('Recent plan '+(i+1)+' is malformed.');});
      }
      if(k==='gt_custom_routine'){
        if(!p||typeof p.title!=='string'||!p.meta||!Array.isArray(p.days)||!p.days.length)
          errs.push('Saved routine is malformed (needs title, meta and days).');
        else p.days.forEach(function(d,i){
          if(!d||!(Array.isArray(d.data)||Array.isArray(d.exercises)))
            errs.push('Saved routine day '+(i+1)+' has no exercise list.');
          else (d.data||d.exercises).forEach(function(ex){
            if(!ex||typeof ex.name!=='string'||ex.sets==null||ex.reps==null)
              errs.push('Saved routine day '+(i+1)+' has an exercise without name/sets/reps.');
          });
        });
      }
      if(k===DIET_KEY){
        if(!(p&&p.version===2&&Array.isArray(p.days))&&(!p||p.v!==1||!p.days||typeof p.days!=='object'||
           typeof p.activeDashHtml!=='string'))
          errs.push('Saved diet plan is malformed.');
        else if(p.activeDashHtml&&/<script/i.test(p.activeDashHtml))
          errs.push('Saved diet plan contains a script tag — file rejected.');
      }
      if(k==='gt_user_profile_v1'){
        if(!p||typeof p!=='object'||Array.isArray(p)||p.version!==1)
          errs.push('Saved calorie profile is malformed (needs version 1).');
      }
      if(k==='gt_hiit30_v1'){
        if(!p||typeof p!=='object'||Array.isArray(p)||!p.done||typeof p.done!=='object')
          errs.push('Saved HIIT challenge is malformed (needs a done list).');
      }
      if(k==='gt_xp_awarded_v1'||k==='gt11_nut_preset'){
        if(!p||typeof p!=='object'||Array.isArray(p))
          errs.push(k+' is malformed (expected an object).');
      }
      if(k==='gt_nutrition_plate_v1'){
        if(!p||typeof p!=='object'||Array.isArray(p)||p.version!==1||!Array.isArray(p.items))
          errs.push('Saved nutrition plate is malformed (needs version 1 and an items list).');
        else p.items.forEach(function(it,i){
          if(!it||typeof it.id!=='string'||!isFinite(Number(it.grams)))
            errs.push('Saved nutrition plate item '+(i+1)+' is malformed.');
        });
      }
    });
    return {errs:errs};
  }
  function backupSummary(keys){
    var lines=[];
    if(keys.gt_workout_log_v1){
      var log=parseJSON(keys.gt_workout_log_v1);
      lines.push('Workout log: '+(log&&log.sessions?log.sessions.length:0)+' session(s)');
    }
    if(keys.gt_custom_routine){
      var r=parseJSON(keys.gt_custom_routine);
      var ex=r&&r.days?r.days.reduce(function(a,d){return a+((d.data||d.exercises)?(d.data||d.exercises).length:0);},0):0;
      lines.push('Saved routine: "'+(r?r.title:'')+'" — '+(r?r.days.length:0)+
        ' day(s), '+ex+' exercise(s) with sets/reps');
    }
    if(keys.gt_workout_history){
      var h=parseJSON(keys.gt_workout_history);
      lines.push('Recent plans: '+(Array.isArray(h)?h.length:0));
    }
    if(keys.gt_user_xp!=null)lines.push('Progress XP: '+keys.gt_user_xp);
    if(keys[DIET_KEY]){
      var d=parseJSON(keys[DIET_KEY]);
      lines.push('Saved diet plan: '+(d&&d.days?Object.keys(d.days).length:0)+
        ' day(s)'+(d&&d.savedAt?', saved '+new Date(d.savedAt).toLocaleDateString():''));
    }
    if(keys.gt_user_profile_v1)lines.push('Calorie profile (stats + target)');
    if(keys.gt_nutrition_plate_v1)lines.push('Nutrition day plate');
    if(keys.gt_hiit30_v1){
      var hi=parseJSON(keys.gt_hiit30_v1);
      lines.push('30-Day HIIT Challenge: '+(hi&&hi.done?Object.keys(hi.done).length:0)+' / 30 days done');
    }
    if(keys.gt_xp_awarded_v1)lines.push('XP award guard (prevents double XP)');
    if(keys.gt11_nut_preset)lines.push('Nutrition goal preset');
    var notes=Object.keys(keys).filter(function(k){return /^gt_note_/.test(k);}).length;
    if(notes)lines.push('Exercise notes: '+notes);
    return lines;
  }
  function download(name,text,type){
    var blob=new Blob([text],{type:type});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');a.href=url;a.download=name;
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);},4000);
  }
  function buildBackupPanel(){
    var panel=document.createElement('section');
    panel.className='gt6-backup gt6-no-print';
    panel.setAttribute('aria-label','Backup and restore your saved data');
    panel.innerHTML=
      '<h3>Backup &amp; restore</h3>'+
      '<p>Your workout log, saved routine, recent plans, XP, 30-Day HIIT progress, exercise notes '+
      'saved diet plan, calorie profile and nutrition plate live only in this browser. Export a JSON backup '+
      'before clearing browser data or moving to a new phone, then import it '+
      'here to restore. The CSV export on the Workout Log page stays as it is.</p>'+
      '<div class="gt6-row">'+
      '<button type="button" class="gt6-btn gt6-primary" data-gt6="export">Export backup (JSON)</button>'+
      '<label>Import backup <input type="file" accept=".json,application/json" data-gt6="file"></label>'+
      '</div>'+
      '<div class="gt6-preview" data-gt6="preview" hidden></div>'+
      '<div class="gt6-row" data-gt6="confirm-row" hidden>'+
      '<button type="button" class="gt6-btn gt6-danger" data-gt6="replace">Replace my data with this backup</button>'+
      '<button type="button" class="gt6-btn" data-gt6="cancel">Cancel import</button>'+
      '</div>'+
      '<p class="gt6-status" data-gt6="status" aria-live="polite"></p>';
    var status=panel.querySelector('[data-gt6=status]');
    var preview=panel.querySelector('[data-gt6=preview]');
    var confirmRow=panel.querySelector('[data-gt6=confirm-row]');
    function setStatus(msg,cls){
      status.textContent=msg;
      status.className='gt6-status'+(cls?' '+cls:'');
    }
    panel.querySelector('[data-gt6=export]').addEventListener('click',function(){
      var keys=collectBackup();
      if(!Object.keys(keys).length){
        setStatus('Nothing to back up yet — generate a plan or log a workout first.','gt6-err');
        return;
      }
      var payload={app:'GymTranning',type:'gymtranning-backup',version:1,
        exportedAt:new Date().toISOString(),keys:keys};
      var date=new Date().toISOString().slice(0,10);
      download('gymtranning-backup-'+date+'.json',
        JSON.stringify(payload,null,2),'application/json');
      setStatus('Backup exported: '+backupSummary(keys).join('; ')+'.','gt6-ok');
    });
    panel.querySelector('[data-gt6=file]').addEventListener('change',function(e){
      var file=e.target.files&&e.target.files[0];
      state.importData=null;preview.hidden=true;confirmRow.hidden=true;
      if(!file)return;
      file.text().then(function(text){
        var obj=parseJSON(text);
        if(obj===null){
          setStatus('Import rejected: this file is not valid JSON. Nothing was changed.','gt6-err');
          return;
        }
        var res=validateBackup(obj);
        if(res.errs.length){
          setStatus('Import rejected: '+res.errs.join(' ')+' Nothing was changed.','gt6-err');
          return;
        }
        state.importData=obj;
        var existing=collectBackup();
        var replaced=Object.keys(obj.keys).filter(function(k){
          return existing[k]!=null;});
        preview.innerHTML='<strong>Backup preview</strong>'+
          (obj.exportedAt?' — exported '+esc(new Date(obj.exportedAt).toLocaleString()):'')+
          '<ul>'+backupSummary(obj.keys).map(function(l){
            return '<li>'+esc(l)+'</li>';}).join('')+'</ul>'+
          (replaced.length
            ?'<p><strong>Warning:</strong> importing will overwrite your current '+
             esc(replaced.join(', '))+' in this browser. Data not in the backup stays as it is.</p>'
            :'<p>No matching saved data was found in this browser for the items in this backup, so importing adds them. Anything else already saved here stays as it is.</p>');
        preview.hidden=false;confirmRow.hidden=false;
        setStatus('Backup looks valid. Review the preview, then confirm to replace your data.','gt6-ok');
      }).catch(function(){
        setStatus('Import rejected: the file could not be read. Nothing was changed.','gt6-err');
      });
    });
    panel.querySelector('[data-gt6=cancel]').addEventListener('click',function(){
      state.importData=null;preview.hidden=true;confirmRow.hidden=true;
      setStatus('Import cancelled. Nothing was changed.','');
    });
    panel.querySelector('[data-gt6=replace]').addEventListener('click',function(){
      if(!state.importData)return;
      if(!confirm('Replace your saved data in this browser with this backup? '+
        'This cannot be undone.'))return;
      var keys=state.importData.keys,failed=[];
      Object.keys(keys).forEach(function(k){
        if(!lsSet(k,keys[k]))failed.push(k);});
      if(failed.length){
        setStatus('Import partly failed (browser storage full?): '+failed.join(', '),'gt6-err');
        return;
      }
      setStatus('Backup imported. Refreshing this page so it shows your restored data…','gt6-ok');
      state.importData=null;
      /* v12: re-render the route in place instead of a full 43MB reload */
      setTimeout(function(){
        try{ if(window.route)window.route(); else location.reload(); }
        catch(e){ location.reload(); }
      },350);
    });
    return panel;
  }
  function progressTick(){
    var m=mainEl(); if(!m||m.querySelector('.gt6-backup'))return;
    var clearBtn=document.getElementById('clear-data-btn');
    if(clearBtn&&!m.querySelector('.gt6-clear-note')){
      var note=document.createElement('p');
      note.className='gt6-clear-note gt6-no-print';
      note.textContent='“Clear my progress data” deletes your XP, recent plans, '+
        'saved routine and exercise notes from this browser. Your workout log '+
        'and saved diet plan are not deleted here — clear the log on the '+
        'Workout Log page, and the diet plan with Clear Plan / Delete saved plan.';
      clearBtn.parentNode.insertBefore(note,clearBtn);
    }
    var panel=buildBackupPanel();
    if(clearBtn&&clearBtn.parentNode)
      clearBtn.parentNode.insertBefore(panel,clearBtn.nextSibling);
    else m.appendChild(panel);
  }
  function logTick(){
    var m=mainEl(); if(!m||m.querySelector('.gt6-backup'))return;
    var host=document.getElementById('main-content')||m;
    host.appendChild(buildBackupPanel());
  }

  /* ================= poll / route ================= */
  function tick(){
    var r=slug();
    if(r!==state.route){
      state.route=r;
      state.importData=null;
    }
    try{
      if(r==='progress-tracker')progressTick();
      else if(r==='workout-log')logTick();
    }catch(e){/* overlay must never break the page */}
  }
  /* Batch 9: no permanent polling — tick on hashchange (with delayed
     passes for async route render), on user interaction that can produce
     a plan/result, and once at boot. */
  var tickTimer=null;
  function scheduleTick(){clearTimeout(tickTimer);tickTimer=setTimeout(tick,250);}
  window.addEventListener('hashchange',function(){
    tick();[300,900,1800].forEach(function(t){setTimeout(tick,t);});});
  document.addEventListener('click',scheduleTick,true);
  document.addEventListener('change',scheduleTick,true);
  document.addEventListener('input',scheduleTick,true);
  if(document.readyState==='loading')
    document.addEventListener('DOMContentLoaded',tick);
  else tick();
})();
