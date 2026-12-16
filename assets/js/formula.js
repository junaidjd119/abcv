
/* Section 1 — Calorie Calculator shell overlay (stage 10)
   Shared formula + profile live in shell (§14.2): any page alone can use them.
   Single-source live compute: preview, cards, results, projection, macros
   all render from one compute() result. No onload scroll/focus. */
(function(){
"use strict";
var STAGE=10;
if(window.__gtS1)return; window.__gtS1=STAGE;
/* Offline guard: page chunks try GA (batch7 blocks) + /sw.js registration.
   SW registration is answered locally, no network request ever. */
try{
 if(navigator.serviceWorker&&navigator.serviceWorker.register){
  navigator.serviceWorker.register=function(){return Promise.resolve({scope:location.href,unregister:function(){return Promise.resolve(true);}});};
 }
}catch(e){}
/* ---------- shared formula layer (C4; defined from C2, chunk delegates C4+) ---------- */
var TIERS={extreme:{label:"Extreme loss",delta:-750},safe:{label:"Safe loss",delta:-500},mild:{label:"Mild loss",delta:-250},maintain:{label:"Maintain",delta:0},lean:{label:"Lean bulk",delta:250},bulk:{label:"Bulk",delta:500},
 lose:{label:"Safe loss",delta:-500},lose2:{label:"Extreme loss",delta:-750},gain:{label:"Bulk",delta:500},gain2:{label:"Bulk",delta:500}};
var PRESETS={balanced:{p:30,c:45,f:25,label:"Balanced"},highprotein:{p:40,c:40,f:20,label:"High-protein"},"high-protein":{p:40,c:40,f:20,label:"High-protein"},lowcarb:{p:40,c:25,f:35,label:"Low-carb"},"low-carb":{p:40,c:25,f:35,label:"Low-carb"},keto:{p:25,c:10,f:65,label:"Keto-style"},endurance:{p:20,c:60,f:20,label:"Endurance"}};
function mifflin(gender,weightKg,heightCm,age){return 10*weightKg+6.25*heightCm-5*age+(gender==="female"?-161:5);}
function floorFor(gender){return gender==="female"?1200:1500;}
function macrosFor(kcal,presetKey){
 var pr=PRESETS[presetKey]||PRESETS.balanced;
 var p=Math.round(kcal*pr.p/100/4),f=Math.round(kcal*pr.f/100/9);
 var c=Math.round((kcal-p*4-f*9)/4); if(c<0)c=0;
 return {preset:presetKey,pct:{p:pr.p,c:pr.c,f:pr.f},proteinG:p,carbsG:c,fatG:f,kcalFromMacros:p*4+c*4+f*9};
}
function computeCal(o){
 var bmr=mifflin(o.gender,o.weightKg,o.heightCm,o.age);
 var tdee=Math.round(bmr*o.activity);
 var tier=TIERS[o.goalTier]||TIERS.maintain;
 var rawTarget=tdee+tier.delta;
 var fl=floorFor(o.gender);
 var target=Math.max(rawTarget,fl);
 var floored=target!==rawTarget;
 var shift=target-tdee; /* actual signed shift */
 var rate=shift*7/7700;
 return {bmr:bmr,bmrR:Math.round(bmr),tdee:tdee,tier:tier,rawTarget:rawTarget,target:target,floor:fl,floored:floored,shift:shift,rate:rate};
}
function projection(o,calc){
 var weeks=[4,8,12],out={},w=o.weightKg,hM=o.heightCm/100;
 var minW=18.5*hM*hM,stopped=false,stopWeek=null;
 if(calc.shift<0&&w<=minW){stopped=true;stopWeek=0;}
 for(var wk=1;wk<=12;wk++){
  if(!stopped){
   var tdeeW=mifflin(o.gender,w,o.heightCm,o.age)*o.activity;
   var dw=(calc.target-tdeeW)*7/7700;
   w+=dw;
   if(calc.shift<0&&w<=minW){w=minW;stopped=true;stopWeek=wk;}
  }
  if(weeks.indexOf(wk)>=0)out[wk]=Math.round(w*10)/10;
 }
 return {weeks:out,stopped:stopped,stopWeek:stopWeek,minHealthyKg:Math.round(minW*10)/10};
}
window.GTFormula={mifflin:mifflin,tdee:function(g,w,h,a,act){return Math.round(mifflin(g,w,h,a)*act);},
 floorFor:floorFor,TIERS:TIERS,PRESETS:PRESETS,macrosFor:macrosFor,computeCal:computeCal,projection:projection,
 bmi:function(w,hCm){var m=hCm/100;return w/(m*m);},
 lbToKg:function(lb){return lb/2.20462;},kgToLb:function(kg){return kg*2.20462;},
 ftInToCm:function(ft,inches){return (ft*12+inches)*2.54;}};
/* ---------- shared profile gt_user_profile_v1 (C9; helpers early for CTA) ---------- */
var PROFILE_KEY="gt_user_profile_v1";
function loadProfile(){
 try{var raw=localStorage.getItem(PROFILE_KEY);if(!raw)return null;
  var p=JSON.parse(raw);if(!p||p.version!==1||typeof p!=="object")return null;return p;
 }catch(e){return null;}
}
function saveProfile(partial){
 var cur=loadProfile()||{version:1};
 var next={};Object.keys(cur).forEach(function(k){next[k]=cur[k];});
 Object.keys(partial||{}).forEach(function(k){if(partial[k]!==undefined&&partial[k]!==null)next[k]=partial[k];});
 next.version=1;next.updatedAt=new Date().toISOString();
 try{localStorage.setItem(PROFILE_KEY,JSON.stringify(next));}catch(e){return null;}
 return next;
}
window.GTProfile={load:loadProfile,save:saveProfile,key:PROFILE_KEY};
})();
