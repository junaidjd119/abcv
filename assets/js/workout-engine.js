
/* Section 4 — Workout Planner shell engine (stage 10)
   __META__ 500 source. Equipment buckets hard filter, goal/level programming,
   split coverage calves/glutes, compound-first, slug dedupe, swap/edit/log.
   Bands label truthful: 12 band exercises, mostly bodyweight.
   Challenge retired truthfully (fake 30-day stats removed from generated view). */
(function(){
"use strict";
var STAGE=12;
if(window.__gtWo)return;window.__gtWo=STAGE;
function $(id){return document.getElementById(id);}
function slug(){var m=location.pathname.match(/\/([\w-]+)\.html/);return m?m[1]:"";}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
var BUCKETS={gym:null,dumbbells:["Dumbbell","Bodyweight"],bodyweight:["Bodyweight"],bands:["Resistance band","Bodyweight"]};
/* Fix #4: Location and Equipment must agree. "Home" cannot use Full Gym
   equipment (cables/machines/barbells), so at home the equipment choice
   is limited to bodyweight/dumbbells/bands. Gym + bodyweight is fine
   (you can train bodyweight at a gym) and is left alone. */
var HOME_EQUIPMENT=["bodyweight","dumbbells","bands"];
var EQUIP_LABELS={gym:"Full Gym",dumbbells:"Dumbbells + Bodyweight",bodyweight:"Bodyweight / Home",bands:"Bodyweight + Bands (mostly bodyweight — only 12 band exercises in the library)"};
function locationLabel(loc){return loc==="home"?"Home":loc==="gym"?"Gym":"Not recorded (older saved plan)";}
/* Correct a contradictory Home + Full Gym pair. Returns the equipment
   to actually use; callers record equipmentCorrected when it changed. */
function correctedEquipment(location,equipment){
 if(location==="home"&&HOME_EQUIPMENT.indexOf(equipment)===-1)return "bodyweight";
 return equipment;
}
var GOALS={
 muscle_gain:{label:"Muscle Gain",compound:[4,"8-12"],isolation:[3,"10-15"],core:[3,"12-15"],rest:"60-90 sec",restSec:75},
 strength:{label:"Strength",compound:[5,"4-6"],isolation:[3,"8-10"],core:[3,"10-12"],rest:"2-3 min",restSec:150},
 fat_loss:{label:"Fat Loss / Conditioning",compound:[3,"12-15"],isolation:[3,"12-15"],core:[3,"12-15"],rest:"30-60 sec",restSec:45},
 endurance:{label:"Endurance / Athletic",compound:[3,"15-20"],isolation:[3,"15+"],core:[3,"30-45 sec"],rest:"30-45 sec",restSec:38},
 general:{label:"General Fitness",compound:[3,"10-12"],isolation:[3,"10-12"],core:[2,"10-12"],rest:"60 sec",restSec:60}
};
var LEVELS={beginner:{label:"Beginner",ex:6,setsDay:16,weekly:60,allow:["Beginner"]},
 intermediate:{label:"Intermediate",ex:6,setsDay:22,weekly:96,allow:["Beginner","Intermediate"]},
 advanced:{label:"Advanced",ex:7,setsDay:28,weekly:140,allow:["Beginner","Intermediate","Advanced"]}};
function metaList(){var M=window.__META__||[];return Array.isArray(M)?M:Object.entries(M).map(([slug,v])=>Object.assign({slug:slug},v));}
function metaBySlug(slug){return metaList().find(e=>e.slug===slug);}
function isMobility(ex){return /stretch|opener|child'?s pose|cat-cow/i.test(ex.name);}
function isHold(ex){return /\bhold\b|wall sit|dead hang/i.test(ex.name);}
function isPlank(ex){return /plank/i.test(ex.name)&&!/row|drag|tap|reach|leg lift|walkout|up-down|with lift/i.test(ex.name);}
/* Meta carries prescription as a string ("3 sets x 30 seconds per side"),
   not setsInfo: parse it so holds/mobility are timed, never reps. */
function timedRx(ex){
 var str=ex.sets||"",m=str.match(/(\d+)\s*seconds/i);
 if(m)return m[1]+" sec"+(/per (side|leg)/i.test(str)?" / "+RegExp.$1:"");
 if(isHold(ex)||isPlank(ex)||isMobility(ex))return "30 sec";
 return null;
}
function rxFor(ex,goal){
 var t=tier(ex);
 var rx=t==="compound"?goal.compound:(t==="core"||t==="conditioning")?goal.core:goal.isolation;
 var timed=timedRx(ex),reps=timed||rx[1];
 if(!timed&&/per (side|leg)/i.test(ex.sets||""))reps=reps+" / "+RegExp.$1;
 return {sets:t==="conditioning"?Math.min(rx[0],2):(timed?Math.min(rx[0],3):rx[0]),reps:String(reps),tier:t};
}
/* Near-identical variants share a family (Pike Push-Up / Pike Push-Up
   (Elevated), Calf Raise (Tempo) / (Single-Leg), bench-press variants). */
function family(ex){
 var n=ex.name.toLowerCase().replace(/\([^)]*\)/g," ");
 n=n.replace(/\b(dumbbell|barbell|cable|machine|smith|bodyweight|weighted|assisted|standard|alternating|tempo|elevated|seated|standing|incline|decline|wide|narrow|diamond|knee|close-grip|wide-grip|reverse-grip|conventional|sumo|romanian|deficit|single-leg|single-arm|one-arm|bent|straight|body|full|advanced|strict|slow|fast|paused|heavy|light|hold)\b/g," ");
 n=n.replace(/forearm plank/g,"plank").replace(/[^a-z]+/g," ").trim();
 return n||ex.slug;
}
function mainLiftKind(ex){
 if(!ex)return null;
 var n=ex.name.toLowerCase();
 if(/single-leg|hold|guillotine/.test(n))return null;
 if(/deadlift|hip thrust|good morning/.test(n)&&["Barbell","Machine","Smith machine","Dumbbell"].includes(ex.equip))return "hinge";
 if(!["Barbell","Machine","Smith machine"].includes(ex.equip))return null;
 if(/back squat|front squat|box squat|zercher squat|hack squat|leg press|smith machine squat/.test(n))return "squat";
 if(/bench press|chest press machine|overhead press|military press|machine shoulder press/.test(n)&&!/close-grip|reverse-grip|single-arm|alternating/.test(n))return "press";
 return null;
}
function tier(ex){
 if(isPlank(ex))return "core";
 if(isMobility(ex))return "conditioning";
 if(/sissy squat|scaption|shoulder tap|fire hydrant|frog pump|donkey kick|clamshell/i.test(ex.name))return "isolation";
 if(/prone [yt] raise|superman/i.test(ex.name))return "compound";
 if(ex.cat==="Core"||ex.cat==="Kegel")return "core";
 if(ex.cat==="Cardio/HIIT"||ex.cat==="Mobility/Stretching")return "conditioning";
 var n=ex.name.toLowerCase();
 if(/curl|extension|raise|fly|kickback|calf|shrug|pullover|abduction|adduction|wrist|forearm|rotation|twist|crunch|leg raise|face pull/.test(n))return "isolation";
 if(/squat|deadlift|press|row|pull-up|chin-up|dip|lunge|hip thrust|leg press|step-up|push-up|pulldown|bridge|good morning|swing|clean|snatch|thruster|split squat|bulgarian|hack/.test(n))return "compound";
 return ex.muscles.length>=3?"compound":"isolation";
}
function pattern(ex){
 var n=ex.name.toLowerCase();
 if(isPlank(ex)||ex.cat==="Core")return "core";
 if(isMobility(ex))return "mobility";
 if(/squat|lunge|leg press|step-up|split/.test(n))return "squat";
 if(/deadlift|hip thrust|bridge|good morning|swing|hinge|hamstring walkout|glute-ham/.test(n))return "hinge";
 if(/row|face pull|superman|prone [yt] raise|reverse snow|inverted/.test(n))return "pull-horizontal";
 if(/pull-up|chin-up|pulldown/.test(n))return "pull-vertical";
 if(/back extension|cobra/.test(n))return "hinge";
 if(/curl/.test(n))return "elbow-flexion";
 if(/extension|kickback/.test(n))return "elbow-extension";
 if(/overhead|shoulder press|military/.test(n))return "push-vertical";
 if(/press|push-up|dip|fly/.test(n))return "push-horizontal";
 if(/calf/.test(n))return "calf";
 return ex.cat.toLowerCase();
}
function secondary(ex){
 var n=ex.name.toLowerCase(),notes=[];
 if(/bench/.test(n)&&ex.equip!=="Bodyweight")notes.push("bench");
 if(/step-up|box/.test(n))notes.push("step/box");
 if(/chair|wall sit|wall/.test(n))notes.push("chair/wall");
 if(/incline push|decline push/.test(n))notes.push("raised surface");
 return notes;
}
function pool(equip,level){
 var allow=BUCKETS[equip],lv=LEVELS[level].allow;
 return metaList()
  .filter(ex=>["Chest","Back","Shoulders","Arms","Legs","Glutes","Core"].includes(ex.cat))
  .filter(ex=>!allow||allow.includes(ex.equip))
  .filter(ex=>lv.includes(ex.level));
}
function seeded(seed){var s=seed>>>0||1;return function(){s=(s*1664525+1013904223)>>>0;return s/4294967296;};}
function hashStr(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
/* day templates: [title, [[cat,tier,primaryMuscle?],...]] */
function templates(days,focus){
 if(focus){
  var f=focus;
  return Array.from({length:days},(_,i)=>({title:f+" Focus Day "+(i+1),slots:[[f,"compound"],[f,"compound"],[f,"isolation"],[f,"isolation"],["Core","core"]]}));
 }
 var full=[["Chest","compound"],["Back","compound"],["Legs","compound"],["Shoulders","compound"],["Core","core"],["Arms","isolation"]];
 var upper=[["Chest","compound"],["Back","compound"],["Shoulders","compound"],["Arms","isolation"],["Core","core"],["Back","isolation"]];
 var lower=[["Legs","compound"],["Glutes","compound"],["Legs","calf"],["Core","core"],["Glutes","isolation"],["Legs","isolation"]];
 var push=[["Chest","compound"],["Shoulders","compound"],["Chest","isolation"],["Arms","isolation"],["Core","core"],["Shoulders","isolation"]];
 var pull=[["Back","compound"],["Back","compound"],["Back","isolation"],["Arms","isolation"],["Core","core"],["Shoulders","isolation"]];
 var legs=[["Legs","compound"],["Glutes","compound"],["Legs","calf"],["Core","core"],["Glutes","isolation"],["Legs","isolation"]];
 var map={1:[["Full Body",full]],2:[["Full Body A",full],["Full Body B",full]],
  3:[["Full Body A",full],["Full Body B",full],["Full Body C",full]],
  4:[["Upper Body",upper],["Lower Body",lower],["Upper Body",upper],["Lower Body",lower]],
  5:[["Push",push],["Pull",pull],["Legs",legs],["Upper Body",upper],["Lower Body",lower]],
  6:[["Push",push],["Pull",pull],["Legs",legs],["Push",push],["Pull",pull],["Legs",legs]]};
 return (map[days]||map[3]).map(([title,slots])=>({title:title,slots:slots}));
}

/* Real Stretching / Warmup / HIIT modes. Previously these UI choices
   fell through focusMap/challenge handling and silently produced a
   generic strength plan. Each mode now draws only from its own
   category pool with timed prescriptions. */
var MODES={
 stretching:{label:"Stretching & Mobility",cats:["Mobility/Stretching"],sets:2,reps:"30 sec",rest:"15-30 sec",warmup:"Move gently into each stretch — no bouncing",cooldown:"Breathe slowly for 1-2 min when you finish"},
 warmup:{label:"Warm-Up",cats:["Mobility/Stretching","Cardio/HIIT"],sets:1,reps:"30 sec",rest:"15 sec",warmup:"Start easy and build up gradually",cooldown:"You are warm — start your main workout, or walk 2 min to cool down"},
 hiit:{label:"HIIT",cats:["Cardio/HIIT"],sets:3,reps:"40 sec",rest:"20 sec",warmup:"3 min easy marching + arm circles before round 1",cooldown:"Walk slowly 3-5 min until breathing settles"}
};
function modePool(mode,level){
 var allow=LEVELS[level].allow;
 return metaList().filter(ex=>MODES[mode].cats.includes(ex.cat)&&allow.includes(ex.level))
  .filter(ex=>{
   if(mode==="warmup")return /circles|cat-cow|sun salutation|thoracic|hip & ankle|full-body stretch|chest opener|jumping jack$|butt kicks|lateral shuffle|shadow boxing|high knees$/i.test(ex.name);
   return true;
  });
}
function generateMode(input){
 var cfg=MODES[input.mode],level=LEVELS[input.level]||LEVELS.beginner;
 var days=Math.min(6,Math.max(1,input.days||3));
 var all=modePool(input.mode,input.level);
 var rnd=seeded(hashStr(JSON.stringify(input)+Date.now()));
 var usedWeek={};
 var prog={version:2,meta:Object.assign({},input,{days:days}),title:days+"-Day "+cfg.label+" Plan",
  generatedAt:new Date().toISOString(),days:[],poolSize:all.length};
 for(var di=0;di<days;di++){
  var cands=all.slice().sort((a,b)=>((usedWeek[a.slug]||0)-(usedWeek[b.slug]||0))||(rnd()-0.5));
  var exercises=cands.slice(0,Math.min(6,cands.length)).map(pick=>{
   usedWeek[pick.slug]=(usedWeek[pick.slug]||0)+1;
   var sets=input.mode==="hiit"&&input.level==="beginner"?2:cfg.sets;
   var reps=input.mode==="hiit"&&input.level==="beginner"?"30 sec":cfg.reps;
   return {slug:pick.slug,name:pick.name,cat:pick.cat,equip:pick.equip,level:pick.level,
    tier:"conditioning",pattern:pattern(pick),sets:sets,reps:reps,
    rest:input.mode==="hiit"&&input.level==="beginner"?"30 sec":cfg.rest,
    mp4:!!pick.mp4,secondary:secondary(pick),note:"",done:false};
  });
  var total=exercises.reduce((sum,e)=>sum+e.sets,0);
  prog.days.push({title:cfg.label+" Day "+(di+1),exercises:exercises,totalSets:total,
   durationMin:Math.max(5,Math.round(total*0.75)+3),warmup:cfg.warmup,cooldown:cfg.cooldown});
 }
 prog.weeklySets=prog.days.reduce((sum,d)=>sum+d.totalSets,0);
 return prog;
}
function generate(input,seedExtra){
 if(input.mode&&MODES[input.mode])return generateMode(input);
 /* Fix #4 defensive: even if a contradictory pair reaches the engine
    (stale form, programmatic call), Home never generates a Full Gym
    cable/machine/barbell plan. meta keeps the corrected equipment. */
 var fixedEquip=correctedEquipment(input.location,input.equipment);
 if(fixedEquip!==input.equipment)input=Object.assign({},input,{equipment:fixedEquip,equipmentCorrected:true});
 var goal=GOALS[input.goal]||GOALS.general,level=LEVELS[input.level]||LEVELS.beginner;
 var days=Math.min(6,Math.max(1,input.days||3));
 var exPerDay=days>=5?Math.max(4,level.ex-1):level.ex;
 var setsCap=Math.min(level.setsDay,Math.floor(level.weekly/days));
 var all=pool(input.equipment,input.level);
 var rnd=seeded(hashStr(JSON.stringify(input)+(seedExtra||"")));
 var usedWeek={},usedFamily={},usedMainKind={};
 var prog={version:2,meta:Object.assign({},input,{days:days}),title:days+"-Day "+goal.label+" Plan",
  generatedAt:new Date().toISOString(),days:[]};
 templates(days,input.focus).forEach(function(tpl,di){
  var slots=tpl.slots.slice(0,exPerDay);
  /* ensure core last if present */
  var dayUsed=new Set(),dayFamily=new Set(),exercises=[];
  slots.forEach(function(slot){
   var cat=slot[0],want=slot[1];
   var cands=all.filter(ex=>ex.cat===cat&&!dayUsed.has(ex.slug));
   if(want==="calf")cands=cands.filter(ex=>ex.muscles[0]==="Calves");
   else if(want==="core")cands=cands.filter(ex=>tier(ex)==="core");
   else{
    var exact=cands.filter(ex=>tier(ex)===want);
    if(exact.length)cands=exact;
   }
   if(want!=="core"){
    var clean=cands.filter(ex=>!isPlank(ex)&&!isMobility(ex)&&(want!=="compound"||!isHold(ex)));
    if(clean.length)cands=clean;
   }
   if(!cands.length)cands=all.filter(ex=>!dayUsed.has(ex.slug));
   /* v11: tiny beginner pools (Shoulders/Arms bodyweight = 1 exercise) would
      repeat every day; relax one level up for that slot instead of repeating */
   if(cands.length&&cands.every(ex=>usedWeek[ex.slug])){
    var allow2=BUCKETS[input.equipment];
    var extra=metaList().filter(ex=>ex.cat===cat&&!dayUsed.has(ex.slug)&&
      (!allow2||allow2.includes(ex.equip))&&
      (ex.level==="Intermediate"||(all.includes(ex)&&want!=="core")));
    if(extra.length)cands=cands.concat(extra);
   }
   if(cands.length&&want!=="calf"&&cands.every(ex=>usedWeek[ex.slug])){
    var broad=all.filter(ex=>!dayUsed.has(ex.slug)&&!usedWeek[ex.slug]&&tier(ex)===want&&!isPlank(ex)&&!isMobility(ex));
    if(broad.length)cands=broad;
   }
   /* score: variety weekly repeat penalty, pattern balance, beginner friendly */
   var patterns=exercises.map(e=>e.pattern);
   cands=cands.map(ex=>{
    var score=rnd()*10;
    if(usedWeek[ex.slug])score-=400*usedWeek[ex.slug];
    /* Fix #5: near-identical variants count as repeats across the week,
       and never share a day (push-up + close-grip push-up, calf variants) */
    if(usedFamily[family(ex)])score-=45*usedFamily[family(ex)];
    if(dayFamily.has(family(ex)))score-=90;
    /* Fix #5: mobility/holds/planks are never main lifts */
    if(isMobility(ex)&&(want==="compound"||want==="isolation"))score-=80;
    if(isHold(ex)&&want==="compound")score-=50;
    if(isPlank(ex)&&want!=="core")score-=80;
    if(/guillotine/i.test(ex.name))score-=40;
    /* Fix #5: full-gym compound slots go to real squat/hinge/press mains
       (barbell/machine), not mostly dumbbell/bodyweight */
    if(input.equipment==="gym"&&want==="compound"){
     var mk=mainLiftKind(ex);
     if(mk)score+=(usedMainKind[mk]?5:40)+(["Barbell","Machine","Smith machine"].includes(ex.equip)?6:0);
     else if(ex.equip==="Bodyweight")score-=12;
     if(cat==="Back"&&/^pull/.test(pattern(ex)))score+=15;
    }
    /* Fix #5: home plans must pull - Back slot prefers a pull pattern
       (row / superman pull / prone Y-T) over bird-dog/cobra */
    if(input.equipment!=="gym"&&cat==="Back"){
     if(/^pull/.test(pattern(ex)))score+=30;
     if(/bird dog|cobra/i.test(ex.name))score-=30;
    }
    /* v10 level/slot quality: no stretches as working sets, no knee/incline
       push-ups as advanced strength mains, no wide/decline for beginners */
    if(/stretch|pose|childs|cat-cow|cobra/i.test(ex.name)&&(want==="compound"||want==="isolation"))score-=40;
    if(input.level!=="beginner"&&ex.level==="Beginner"&&want==="compound")score-=14;
    if((input.level==="advanced"||input.goal==="strength")&&/knee push|incline push/i.test(ex.name))score-=30;
    if(input.level==="beginner"&&/wide push|decline push|diamond push/i.test(ex.name))score-=25;
    if(secondary(ex).length&&input.equipment!=="gym")score-=18;
    if(patterns.includes(pattern(ex)))score-=6;
    if(ex.level==="Beginner")score+=2;
    if(input.equipment==="bands"&&ex.equip==="Resistance band")score+=8;
    return {ex:ex,score:score};
   }).sort((a,b)=>b.score-a.score);
   var pick=cands[0]&&cands[0].ex;
   if(!pick)return;
   dayUsed.add(pick.slug);dayFamily.add(family(pick));usedWeek[pick.slug]=(usedWeek[pick.slug]||0)+1;usedFamily[family(pick)]=(usedFamily[family(pick)]||0)+1;if(mainLiftKind(pick))usedMainKind[mainLiftKind(pick)]=1;
   var rx=rxFor(pick,goal),t=rx.tier,sets=rx.sets,reps=rx.reps;
   exercises.push({slug:pick.slug,name:pick.name,cat:pick.cat,equip:pick.equip,level:pick.level,
    tier:t,pattern:pattern(pick),sets:sets,reps:String(reps),rest:goal.rest,mp4:!!pick.mp4,
    secondary:secondary(pick),note:"",done:false});
  });
  /* compound first, isolation, core last */
  var order={compound:0,isolation:1,core:2,conditioning:3};
  exercises.sort((a,b)=>(order[a.tier]-order[b.tier])||
   ((mainLiftKind(metaBySlug(a.slug)||a)?0:1)-(mainLiftKind(metaBySlug(b.slug)||b)?0:1)));
  /* sets cap: trim isolation sets first */
  var total=exercises.reduce((s,e)=>s+e.sets,0);
  var guard=0;
  while(total>setsCap&&guard++<50){
   var cand=exercises.filter(e=>e.tier!=="compound"&&e.sets>2)
     .sort((a,b)=>b.sets-a.sets)[0]||
    exercises.filter(e=>e.sets>3).sort((a,b)=>b.sets-a.sets)[0]||
    [...exercises].reverse().find(e=>e.sets>2);
   if(!cand)break;cand.sets--;total--;
  }
  var duration=Math.round(exercises.reduce((s,e)=>s+e.sets*(45+goal.restSec),0)/60)+5;
  prog.days.push({title:tpl.title,exercises:exercises,totalSets:total,durationMin:duration,
   warmup:"5 min easy cardio + 1 light warm-up set of the first exercise",
   cooldown:"3-5 min easy breathing and gentle stretching for the muscles trained"});
 });
 prog.weeklySets=prog.days.reduce((s,d)=>s+d.totalSets,0);
 prog.poolSize=all.length;
 return prog;
}
var current=null;
function persist(){
 if(!current||STAGE<9)return;
 try{localStorage.setItem("gt_custom_routine",JSON.stringify(current));}catch(e){}
}
/* Record the generated plan in gt_workout_history (same key/shape the
   old planner used and the Progress Tracker reads: max 5 entries,
   {title, goal, date}). The engine previously saved only the routine,
   so the tracker showed 0 plans / "No plans recorded" after generating. */
function saveHistory(title,goal){
 try{
  var history=JSON.parse(localStorage.getItem("gt_workout_history")||"[]");
  if(!Array.isArray(history))history=[];
  if(history.length&&history[0]&&history[0].title===title)return;
  history.unshift({title:title,goal:goal,date:new Date().toLocaleDateString()});
  localStorage.setItem("gt_workout_history",JSON.stringify(history.slice(0,5)));
 }catch(e){}
}
function note(html,cls){
 var n=$("gtWoNote");
 if(!n){n=document.createElement("div");n.id="gtWoNote";var v=$("program-view");if(v)v.parentNode.insertBefore(n,v);}
 n.className="gt-wo-note "+(cls||"");n.innerHTML=html;n.style.display=html?"block":"none";
}
function alternatives(ex){
 if(current.meta.mode&&MODES[current.meta.mode])
  return modePool(current.meta.mode,current.meta.level).filter(c=>c.slug!==ex.slug).slice(0,30);
 return pool(current.meta.equipment,current.meta.level)
  .filter(c=>c.cat===ex.cat&&c.slug!==ex.slug&&!isMobility(c)&&!(isPlank(c)&&c.cat!=="Core")).slice(0,30);
}

/* v8: poster loading for plan cards (same lazy chunk system as exercise
   cards). Visible posters first, rest on scroll. */
var woPosterIO=null;
function loadWoPoster(img){
 if(!img||img.dataset.loading||img.classList.contains("loaded"))return;
 img.dataset.loading="1";img.style.display="block";
 var tries=0;
 (function go(){
  if(window.__posterUrl){
   window.__posterUrl(img.dataset.slug).then(function(u){
    img.onload=function(){img.classList.add("loaded");img.style.display="block";};
    img.src=u;
   }).catch(function(){img.classList.add("poster-failed");});
  }else if(tries++<300)setTimeout(go,200);
 })();
}
function bindWoPosters(host){
 var imgs=[].slice.call(host.querySelectorAll("img[data-slug]"));
 if(!("IntersectionObserver" in window)){imgs.forEach(loadWoPoster);return;}
 if(woPosterIO)woPosterIO.disconnect();
 woPosterIO=new IntersectionObserver(function(es){
  es.forEach(function(en){if(en.isIntersecting){loadWoPoster(en.target);woPosterIO.unobserve(en.target);}});
 },{rootMargin:"600px"});
 var vh=window.innerHeight||800,immediate=0;
 imgs.forEach(function(img){
  var r=img.getBoundingClientRect();
  if(r.bottom>-200&&r.top<vh+200&&immediate<14){immediate++;loadWoPoster(img);}
  else woPosterIO.observe(img);
 });
}
/* v8: one shared stage moves into the tapped card (blog Play-gate pattern).
   Nothing auto-plays on generate; voice stays muted until unmute tap. */
function playInCard(row,ex){
 var host=row.querySelector(".gt-wo-stage");if(!host)return;
 var stage=document.getElementById("stage");
 document.querySelectorAll(".gt-wo-stage").forEach(function(h){if(h!==host)h.hidden=true;});
 host.hidden=false;
 if(stage&&stage.parentElement!==host)host.appendChild(stage);
 if(window.__mountViewer)window.__mountViewer(ex.slug,true);
 /* v10: voice loads only on unmute */
 requestAnimationFrame(function(){window.dispatchEvent(new Event("resize"));});
 host.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function render(){
 if(!current)return;
 var view=$("program-view"),host=$("schedule-container");
 document.querySelectorAll("#wp4-rail-studio,.railsticky4").forEach(function(el){el.style.display="none";});
 if(view){view.classList.remove("hidden");view.style.display="block";}
 if($("prog-title"))$("prog-title").textContent=current.title;
 if($("prog-goal"))$("prog-goal").textContent=(GOALS[current.meta.goal]||{}).label||current.meta.goal;
 if($("prog-type"))$("prog-type").textContent=locationLabel(current.meta.location)+(current.meta.mode&&MODES[current.meta.mode]?" — "+MODES[current.meta.mode].label:current.meta.focus?" — "+current.meta.focus+" focus (coverage relaxed by your choice)":" Routine");
 if($("prog-level"))$("prog-level").textContent=(LEVELS[current.meta.level]||{}).label||current.meta.level;
 if($("prog-days"))$("prog-days").textContent=current.days.length+" workout days";
 var totalEx=current.days.reduce((s,d)=>s+d.exercises.length,0);
 if($("stat-total-ex"))$("stat-total-ex").textContent=totalEx;
 if($("stat-total-sets"))$("stat-total-sets").textContent=current.weeklySets+" / week";
 if($("stat-duration"))$("stat-duration").textContent="~"+Math.round(current.days.reduce((s,d)=>s+d.durationMin,0)/current.days.length)+" min / session";
 if($("stat-difficulty"))$("stat-difficulty").textContent=(LEVELS[current.meta.level]||{}).label||"";
 var equipLabel=EQUIP_LABELS[current.meta.equipment]||current.meta.equipment;
 note("<strong>Location: "+esc(locationLabel(current.meta.location))+" • Equipment: "+esc(equipLabel)+"</strong> • chosen from "+current.poolSize+" eligible exercises in the 500-exercise library (equipment + level filtered). "+
  (current.meta.equipmentCorrected?"<strong>Home + Full Gym do not go together</strong> — Full Gym equipment (cables, machines, barbells) is not available at home, so your equipment was corrected to "+esc(equipLabel)+" before generating. Pick Dumbbells or Bands above if you have them, or switch Location to Gym for a Full Gym plan. ":"")+
  "Weekly sets: "+current.weeklySets+". Rest: "+esc((GOALS[current.meta.goal]||GOALS.general).rest)+" between sets. "+
  (current.meta.focus?"Focus mode: full-body coverage is relaxed because you chose a single muscle.":""),"gt-wo-ok");
 if(!host)return;
 host.innerHTML=current.days.map(function(day,di){
  var doneCount=day.exercises.filter(function(e){return e.done;}).length;
  return '<article class="gt-wo-day daycard4"><div class="dayhead4 gt-wo-dayhead"><span class="daynum4">'+(di+1)+"</span><h3>"+esc(day.title)+
   '</h3><span class="badge4">'+day.totalSets+" sets • ~"+day.durationMin+" min</span>"+
   '<span class="badge4" data-gt-donecount>'+doneCount+"/"+day.exercises.length+" done</span>"+
   '<button type="button" class="gt-wo-customize" data-gt-customize aria-expanded="false">Customize</button></div>'+
   '<p class="gt-wo-warm"><strong>Warm-up:</strong> '+esc(day.warmup)+"</p>"+
   day.exercises.map(function(ex,ei){
    var alts=STAGE>=9?alternatives(ex):[];
    var meta=metaBySlug(ex.slug)||{};
    var muscle=isPlank(ex)?"Core":((meta.muscles&&meta.muscles[0])||ex.cat);
    var chips=[ex.cat,muscle,ex.equip].filter(function(v,i,a){
     return v&&a.findIndex(function(x){return String(x).toLowerCase()===String(v).toLowerCase();})===i;});
    return '<div class="gt-wo-row gt-wo-card'+(ex.done?" gt-done":"")+'" data-day="'+di+'" data-ex="'+ei+'">'+
     '<div class="gt-wo-main">'+
      '<button type="button" class="gt-wo-thumb" data-gt-play aria-label="Play Live 3D animation: '+esc(ex.name)+'">'+
       '<img data-slug="'+esc(ex.slug)+'" alt="'+esc(ex.name)+' 3D exercise preview" loading="lazy" decoding="async">'+
       '<span class="gt-wo-playdisc" aria-hidden="true">▶</span>'+
       '<span class="gt-wo-live" aria-hidden="true">● LIVE 3D</span></button>'+
      '<div class="gt-wo-info">'+
       '<div class="gt-wo-name"><span class="gt-wo-num">'+(ei+1)+'</span><a href="/exercises/'+esc(ex.slug)+'.html">'+esc(ex.name)+"</a></div>"+
       '<div class="gt-wo-chips">'+esc(chips.join(" • "))+
        (ex.secondary.length?" • needs "+esc(ex.secondary.join(", ")):"")+"</div>"+
       '<div class="gt-wo-rx"><strong>'+ex.sets+" × "+esc(ex.reps)+'</strong><span>'+(/sec/.test(ex.reps)?"sets \u00d7 time":"sets \u00d7 reps")+'</span>'+
        '<span class="gt-wo-rest">Rest '+esc(ex.rest)+"</span></div>"+
       (ex.note?'<div class="gt-wo-savednote">Note: '+esc(ex.note)+"</div>":"")+
       '<div class="gt-wo-actions">'+
        '<button type="button" class="gt-wo-playbtn" data-gt-play>▶ Live 3D</button>'+
        '<a class="gt-wo-guide" href="/exercises/'+esc(ex.slug)+'.html">Form guide</a>'+
        (ex.mp4?'<a class="gt-wo-guide" href="/exercises/'+esc(ex.slug)+'.html">Video</a>':"")+
        '<button type="button" class="gt-wo-donebtn" data-gt-donebtn aria-pressed="'+(ex.done?"true":"false")+'">'+(ex.done?"✓ Done":"Mark done")+"</button>"+
       "</div>"+
      "</div>"+
     "</div>"+
     '<div class="gt-wo-stage" hidden></div>'+
     (STAGE>=9?'<div class="gt-wo-edit"><div class="gt-wo-controls">'+
      '<label>Sets <input type="number" min="1" max="10" value="'+ex.sets+'" data-gt-sets aria-label="Sets for '+esc(ex.name)+'"></label>'+
      '<label>Reps <input type="text" value="'+esc(ex.reps)+'" data-gt-reps aria-label="Reps for '+esc(ex.name)+'"></label>'+
      '<select data-gt-swap aria-label="Swap '+esc(ex.name)+'"><option value="">Swap exercise…</option>'+
       alts.map(a=>'<option value="'+esc(a.slug)+'">'+esc(a.name)+" ("+esc(a.equip)+")</option>").join("")+"</select>"+
      '<button type="button" data-gt-up aria-label="Move up">↑</button>'+
      '<button type="button" data-gt-down aria-label="Move down">↓</button>'+
      '<button type="button" data-gt-remove>Remove</button>'+
      '<label><input type="checkbox" data-gt-done '+(ex.done?"checked":"")+'> Mark Done</label></div>'+
      '<input class="gt-wo-note-input" type="text" placeholder="Your note for this exercise (optional)" value="'+esc(ex.note||"")+'" data-gt-note aria-label="Note for '+esc(ex.name)+'"></div>':"")+
     "</div>";
   }).join("")+
   '<div class="gt-wo-dayfoot"><p><strong>Cool-down:</strong> '+esc(day.cooldown)+"</p>"+
   (STAGE>=10?'<button type="button" class="btn4" data-gt-log-day="'+di+'">Log This Day →</button>':"")+
   "</div></article>";
 }).join("");
 bindWoPosters(host);
 host.querySelectorAll("[data-gt-customize]").forEach(function(btn){
  btn.addEventListener("click",function(){
   var dayEl=btn.closest(".gt-wo-day");
   var on=dayEl.classList.toggle("gt-editing");
   btn.setAttribute("aria-expanded",on?"true":"false");
   btn.textContent=on?"Done editing":"Customize";
  });
 });
 host.querySelectorAll(".gt-wo-row").forEach(function(row){
  var di=+row.dataset.day,ei=+row.dataset.ex;
  function ex(){return current.days[di].exercises[ei];}
  var sets=row.querySelector("[data-gt-sets]"),reps=row.querySelector("[data-gt-reps]");
  if(sets)sets.addEventListener("change",function(){
   var v=parseInt(sets.value,10);
   if(!(v>=1&&v<=10)){sets.value=ex().sets;note("<strong>Sets must be 1–10.</strong> Invalid value was not saved.","");return;}
   ex().sets=v;recalc();persist();render();
  });
  if(reps)reps.addEventListener("change",function(){
   var v=reps.value.trim();
   if(!/^[\d][\d\s\-+a-z\/]*$/i.test(v)||v.length>24){reps.value=ex().reps;note("<strong>Reps format not recognised</strong> (example 8-12, 30 sec / side). Not saved.","");return;}
   ex().reps=v;persist();
  });
  var swap=row.querySelector("[data-gt-swap]");
  if(swap)swap.addEventListener("change",function(){
   var m=metaBySlug(swap.value);if(!m)return;
   var old=ex();
   var mm=Object.assign({slug:swap.value},m),rx=rxFor(mm,GOALS[current.meta.goal]||GOALS.general);
   current.days[di].exercises[ei]=Object.assign({},old,{slug:swap.value,name:m.name,cat:m.cat,equip:m.equip,level:m.level,mp4:!!m.mp4,tier:rx.tier,reps:rx.reps,pattern:pattern(mm),secondary:secondary(mm)});
   persist();render();
  });
  var up=row.querySelector("[data-gt-up]"),down=row.querySelector("[data-gt-down]"),rem=row.querySelector("[data-gt-remove]");
  if(up)up.addEventListener("click",function(){if(ei>0){var a=current.days[di].exercises;[a[ei-1],a[ei]]=[a[ei],a[ei-1]];persist();render();}});
  if(down)down.addEventListener("click",function(){var a=current.days[di].exercises;if(ei<a.length-1){[a[ei+1],a[ei]]=[a[ei],a[ei+1]];persist();render();}});
  if(rem)rem.addEventListener("click",function(){
   if(!confirm("Remove "+ex().name+" from this day?"))return;
   current.days[di].exercises.splice(ei,1);recalc();persist();render();
  });
  var done=row.querySelector("[data-gt-done]");
  function syncDone(){
   row.classList.toggle("gt-done",!!ex().done);
   var db=row.querySelector("[data-gt-donebtn]");
   if(db){db.setAttribute("aria-pressed",ex().done?"true":"false");db.textContent=ex().done?"✓ Done":"Mark done";}
   if(done)done.checked=!!ex().done;
   var dayEl=row.closest(".gt-wo-day"),dc=dayEl&&dayEl.querySelector("[data-gt-donecount]");
   if(dc){var d=current.days[di];dc.textContent=d.exercises.filter(function(e){return e.done;}).length+"/"+d.exercises.length+" done";}
  }
  if(done)done.addEventListener("change",function(){ex().done=done.checked;persist();syncDone();});
  var doneBtn=row.querySelector("[data-gt-donebtn]");
  if(doneBtn)doneBtn.addEventListener("click",function(){ex().done=!ex().done;persist();syncDone();});
  row.querySelectorAll("[data-gt-play]").forEach(function(pb){
   pb.addEventListener("click",function(){playInCard(row,ex());});
  });
  var noteInput=row.querySelector("[data-gt-note]");
  if(noteInput)noteInput.addEventListener("change",function(){ex().note=noteInput.value.slice(0,200);persist();});
 });
 host.querySelectorAll("[data-gt-log-day]").forEach(function(btn){
  btn.addEventListener("click",function(){
   var day=current.days[+btn.dataset.gtLogDay];
   var prefill={version:1,date:new Date().toISOString().slice(0,10),dayTitle:day.title,
    exercises:day.exercises.map(e=>({slug:e.slug,name:e.name,sets:e.sets,reps:e.reps}))};
   try{localStorage.setItem("gt_log_prefill_v1",JSON.stringify(prefill));}catch(err){}
   location.href="/workout-log.html";
  });
 });
}
function recalc(){
 current.days.forEach(d=>{d.totalSets=d.exercises.reduce((s,e)=>s+e.sets,0);
  var restSec=(GOALS[current.meta.goal]||GOALS.general).restSec||60;
  d.durationMin=Math.round(d.exercises.reduce((s,e)=>s+e.sets*(45+restSec),0)/60)+5;});
 current.weeklySets=current.days.reduce((s,d)=>s+d.totalSets,0);
}
function readInput(){
 var loc=$("wp-location")?$("wp-location").value:"gym";
 var equipment=$("gtWoEquipment")?$("gtWoEquipment").value:(loc==="home"?"bodyweight":"gym");
 var goalRaw=$("wp-goal")?$("wp-goal").value:"general";
 var goalMap={muscle_gain:"muscle_gain",strength:"strength",fat_loss:"fat_loss",weight_loss:"fat_loss",endurance:"endurance",general:"general",general_fitness:"general",athletic:"endurance"};
 var levelRaw=($("wp-experience")?$("wp-experience").value:"beginner").toLowerCase();
 var focus=null,mode=null;
 var targetType=$("target-type-select")?$("target-type-select").value:"";
 if(targetType==="challenge")mode="hiit";
 if(targetType==="muscle_focus"&&$("wp-target-muscle")){
  focus=$("wp-target-muscle").value;
  if(focus==="stretch"){mode="stretching";focus=null;}
  else if(focus==="warmup"){mode="warmup";focus=null;}
 }
 var focusMap={chest:"Chest",back:"Back",shoulders:"Shoulders",arms:"Arms",legs:"Legs",glutes:"Glutes",abs:"Core",core:"Core",biceps:"Arms",triceps:"Arms",calves:"Legs"};
 /* Fix #4: record the chosen location in meta (additive field, saved
    gt_custom_routine stays version 2) and correct Home + Full Gym
    before generation so the summary can restate what was used. */
 var fixed=correctedEquipment(loc,equipment);
 var input={goal:goalMap[goalRaw]||"general",
  level:["beginner","intermediate","advanced"].includes(levelRaw)?levelRaw:"beginner",
  location:loc==="home"?"home":"gym",
  equipment:fixed,days:$("days-slider")?+$("days-slider").value:4,
  focus:focus?(focusMap[String(focus).toLowerCase()]||null):null,mode:mode};
 if(fixed!==equipment||(equipmentWasCorrected&&loc==="home"))input.equipmentCorrected=true;
 return input;
}
/* Fix #4 UI sync: when Location = Home, the Full Gym equipment option
   is disabled and a contradictory selection is corrected to
   Bodyweight / Home with a visible warning. Switching back to Gym
   re-enables Full Gym (equipment itself is not auto-changed). */
var equipmentWasCorrected=false;
function syncLocationEquipment(){
 var locSel=$("wp-location"),equipSel=$("gtWoEquipment"),warn=$("gtWoEquipWarn");
 if(!locSel||!equipSel)return;
 var loc=locSel.value,gymOption=equipSel.querySelector('option[value="gym"]');
 if(loc==="home"){
  if(gymOption)gymOption.disabled=true;
  var corrected=false;
  if(HOME_EQUIPMENT.indexOf(equipSel.value)===-1){equipSel.value="bodyweight";corrected=true;equipmentWasCorrected=true;}
  if(warn){
   warn.innerHTML=corrected
    ?"<strong>Home + Full Gym do not go together.</strong> Cables, machines and barbells are gym equipment, so your equipment was set to <strong>Bodyweight / Home</strong>. Choose Dumbbells or Bands if you have them at home, or switch Location to Gym for a Full Gym plan."
    :"Home selected — equipment is limited to bodyweight, dumbbells or bands. Full Gym (cables, machines, barbells) needs Location = Gym.";
   warn.style.display="block";
  }
 }else{
  equipmentWasCorrected=false;
  if(gymOption)gymOption.disabled=false;
  if(warn){warn.innerHTML="";warn.style.display="none";}
 }
}
function inject(){
 if(slug()==="workout-log"){injectLog();return;}
 if(slug()!=="workoutplanner")return;
 var form=$("finder-form");if(!form||form.dataset.gtWo)return;
 form.dataset.gtWo=String(STAGE);
 /* equipment select (truthful bands label) */
 if(STAGE>=4&&!$("gtWoEquipment")){
  var wrap=document.createElement("div");wrap.className="field4";
  wrap.innerHTML='<label for="gtWoEquipment">Equipment you have</label>'+
   '<select id="gtWoEquipment" aria-label="Equipment you have">'+
   '<option value="gym">Full Gym</option><option value="dumbbells">Dumbbells Only (+ bodyweight)</option>'+
   '<option value="bodyweight">Bodyweight / Home</option>'+
   '<option value="bands">Bodyweight + Bands (mostly bodyweight)</option></select>'+
   "<small>Only 12 of 500 library exercises use a resistance band, so a bands plan is mostly bodyweight — labelled honestly.</small>"+
   '<p id="gtWoEquipWarn" role="status" style="display:none"></p>';
  var locField=$("wp-location")&&$("wp-location").closest(".field4");
  if(locField&&locField.parentNode)locField.parentNode.insertBefore(wrap,locField.nextSibling);
  else form.appendChild(wrap);
  /* gender input removed: engine does not use it, bekaar input nahi */
  document.querySelectorAll('input[name="gender"]').forEach(function(r){
   var f=r.closest(".field4")||r.parentNode;if(f)f.style.display="none";
  });
  /* Fix #4: keep Location and Equipment in agreement. The equipment
     cards (wp4SetLocation) set the select value without firing
     "change", so sync after their click as well. */
  var locSel=$("wp-location"),equipSel=$("gtWoEquipment");
  if(locSel)locSel.addEventListener("change",syncLocationEquipment);
  if(equipSel)equipSel.addEventListener("change",function(){equipmentWasCorrected=false;syncLocationEquipment();});
  ["equip-gym","equip-home"].forEach(function(id){
   var card=$(id);
   if(card)card.addEventListener("click",function(){setTimeout(syncLocationEquipment,0);});
  });
  syncLocationEquipment();
 }
 /* restore saved routine */
 if(STAGE>=9&&current&&$("schedule-container")&&!$("schedule-container").querySelector(".gt-wo-day")){render();}
 if(STAGE>=9&&!current){
  try{
   var raw=localStorage.getItem("gt_custom_routine");
   if(raw){var saved=JSON.parse(raw);
    if(saved&&saved.version===2&&Array.isArray(saved.days)&&saved.days.length){current=saved;render();}
    else if(saved&&Array.isArray(saved.days)&&saved.days.length){
     note("<strong>An older saved routine was found.</strong> It is kept in storage untouched; generate a new plan to use the new engine, or restore it from backup.","gt-wo-ok");
    }
   }
  }catch(e){note("<strong>Saved routine was corrupt</strong> and was ignored. Generate a new plan.","");}
 }
}
function injectLog(){
 if(STAGE<10)return;
 var heading=$("log-heading");if(!heading||$("gtLogPrefill"))return;
 var raw=null;try{raw=localStorage.getItem("gt_log_prefill_v1");}catch(e){}
 if(!raw)return;
 var pre=null;try{pre=JSON.parse(raw);}catch(e){return;}
 if(!pre||!Array.isArray(pre.exercises))return;
 var box=document.createElement("div");box.id="gtLogPrefill";box.className="gt-wo-note gt-wo-ok";
 box.innerHTML="<strong>From your plan: "+esc(pre.dayTitle||"Workout day")+"</strong> — tap an exercise to load it into the form below with its target sets/reps. Enter your actual weight, save, then tap the next one.<br>"+
  pre.exercises.map((e,i)=>'<button type="button" data-gt-prefill="'+i+'" style="min-height:44px;margin:4px">'+esc(e.name)+" ("+e.sets+" × "+esc(e.reps)+")</button>").join("");
 heading.parentNode.insertBefore(box,heading.nextSibling);
 box.querySelectorAll("[data-gt-prefill]").forEach(function(btn){
  btn.addEventListener("click",function(){
   var e=pre.exercises[+btn.dataset.gtPrefill];
   if($("exercise-name"))$("exercise-name").value=e.name;
   var add=$("add-set-btn");
   var repsNum=parseInt(e.reps,10)||10;
   /* ensure set rows */
   var guard=0;
   while(document.querySelectorAll(".set-row").length<e.sets&&add&&guard++<10)add.click();
   document.querySelectorAll(".set-row").forEach(function(row,i){
    var r=row.querySelector(".set-reps");if(r)r.value=i<e.sets?repsNum:"";
   });
   if($("form-msg"))$("form-msg").textContent=e.name+" loaded — enter the weight you actually used for each set, then Save workout.";
  });
 });
}
document.addEventListener("submit",function(e){
 if(slug()!=="workoutplanner"||e.target.id!=="finder-form")return;
 e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
 var input=readInput();
 syncLocationEquipment(); /* reflect any Home + Full Gym correction in the form too */
 current=generate(input,Date.now());
 render();persist();saveHistory(current.title,input.goal);
 var view=$("gtWoNote")||$("program-view");
 if(view)window.scrollTo({top:Math.max(0,view.getBoundingClientRect().top+window.scrollY-110),behavior:"smooth"});
},true);
document.addEventListener("click",function(e){
 if(slug()!=="workoutplanner")return;
 var btn=e.target.closest?e.target.closest("button"):null;if(!btn)return;
 var text=btn.textContent||"";
 if(STAGE>=10&&/adapt/i.test(text)){
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  if(!current){note("<strong>Generate or restore a plan first</strong> — Adapt adds one rep to compound exercises deterministically.","");return;}
  current.days.forEach(d=>d.exercises.forEach(ex=>{
   if(ex.tier==="compound"&&/^\d/.test(ex.reps)&&!/sec/.test(ex.reps)){
    ex.reps=ex.reps.replace(/^(\d+)(?:-(\d+))?/,function(m,a,b){return (+a+1)+(b?"-"+(+b+1):"");});
   }
  }));
  persist();render();
  note("<strong>Adapted deterministically:</strong> +1 rep on every compound exercise. Same rule every time — no random changes.","gt-wo-ok");
 }
 if(STAGE>=10&&/challenge/i.test(text)){
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  note("<strong>The old 30-Day Challenge was retired.</strong> It showed the same circuit every day with progress that was never saved, so its stats were not truthful. Use a generated plan above and Log This Day to track real progress.","gt-wo-ok");
 }
},true);
function tick(){inject();}
window.addEventListener("hashchange",function(){setTimeout(tick,80);setTimeout(tick,700);setTimeout(tick,1600);});
if(window.MutationObserver){var app=document.getElementById("app");if(app)new MutationObserver(tick).observe(app,{childList:true});}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",tick);else tick();
window.__gtWoEngine={generate:generate,pool:pool,tier:tier,pattern:pattern,current:function(){return current;},
 setCurrent:function(p){current=p;render();persist();}};
})();

