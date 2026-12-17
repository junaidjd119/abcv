/* ==========================================================================
   Shared 3D viewer — Phase 1 foundation
   --------------------------------------------------------------------------
   Generic, config-driven adaptation of the proven v7 chest demo module
   (gymtranning-audit/character-demo-3d/work/el-chupacabra-chest-module.mjs
   + work/node-three/chest-pose-engine.mjs, 99/99 checks).

   Differences from the chest demo (deliberate):
   - NO embedded base64 GLB. The ONE shared model loads from `modelUrl`
     (assets/shared/el-chupacabra.glb). Exercise pages call initViewer()
     on demand after the visitor taps "Load 3D Animation"; the single-file
     shell calls it immediately on open. Either way the animation
     AUTO-PLAYS as soon as the model is ready — no second Play tap.
   - NO hard-coded exercises. One viewer serves every exercise page:
     animation comes from `animationUrl` (assets/animations/<slug>.json).
   - Voice: one MP3 per exercise (`voiceUrl`, assets/voice/<slug>.mp3),
     Chip ~20 s, auto with animation + mute icon (v4/v6 wiring kept:
     persistent gesture listeners, syncVoice(), src guard, load() after
     setting src). Voice is optional — a missing clip never blocks the
     animation.
   - NO character name and NO website name anywhere in visible text:
     the viewer only ever displays config.exerciseName.
   - If the animation file is missing/not ready, the viewer shows the
     poster + an "in progress" state — never a blank canvas or broken page.

   Animation JSON contract (see viewer-README.md for the full spec):
     { "slug", "loop": seconds-per-rep, "camera": {pos, target},
       "root": {"mode": "standing"|"bench"},
       "props": ["bench", "dumbbells"], "propData": {bar|bench|boxes|wall|cables|machines|bands},
       "keyframes": [ {"t": 0..1, "bones": {boneName: [x,y,z,w]}, "hips": [x,y,z]} ]
       — OR —
       "pose": {"module": "pose-engine-chest.mjs", "fn": "poseBenchPress"} }
     dumbbellMode: "both"|"right"|"left"|"single*" (two-hand, follows hand
     midpoint; "single-goblet" vertical) | "floor" (Phase 4 plank drag:
     one dumbbell stays on the floor, per-keyframe "dumbbell":
     {"pos":[x,y,z],"rotY":rad} drives it, Catmull-Rom like bar.center).
     Phase 6 bars/chair/weight (additive): propData.bars: [{id, center,
     dir, length, radius, posts:[offsetAlongDir,...]}] — extra static bars
     (neutral-grip handles under a pull-up bar, parallel dip bars with
     posts to the floor). propData.chair: {center:[x,0,z], seatHeight,
     seatSize:[w,d], backHeight, rotationY} — seat, legs, backrest behind
     local -Z. propData.hangingWeight: {attach:"hips", drop, plateRadius}
     — belt chain + plate that follows the attach point (weighted chin-up).
     Phase 7 props (additive): propData.plate {attach:"bothHands", radius,
     thickness, facing} — weight plate disc tracking the hand midpoint,
     plane vertical (front raise). propData.bar.shape:"ez" — wavy EZ curl
     bar instead of the straight cylinder (plates default to the shorter
     bar ends). Band anchor: bands attach may name "anchor" with
     cfg.anchor:[x,y,z] (fixed point, e.g. face-pull rack / pull-up bar)
     plus optional anchorMount post; attach also accepts "bothAnkles" /
     "bothKnees" midpoints (band-assisted pull-up loop under the feet).
     Phase 8 prop (additive): propData.ball {attach:"bothHands"|"handsKnees",
     radius, color, offset:[x,y,z]} — medicine/exercise ball sphere tracking
     the hand midpoint (Russian twist) or the hands+knees midpoint (dead bug
     ball squeeze). Absent = unchanged.
     Phase 5 band loop: propData.bands: [{id, attach:["leftThigh",
     "rightThigh"] (or leftAnkle/rightAnkle, or static points:[[..],[..]]),
     pad, radius, thickness, color}] — elastic loop rebuilt around the two
     attach points each frame it moves, so it stretches with the legs.
   Keyframe bones are LOCAL quaternions (x, y, z, w). Bones absent from a
   keyframe keep their rest pose. Hips is an armature-space offset in cm.
   ========================================================================== */
import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/meshopt_decoder.module.js';
import { buildRig, BENCH, normName } from './pose-engine-chest.mjs';

/* Live viewers by viewport element. Browsers cap the number of live
   WebGL contexts (often ~8-16 per tab/process); every viewer that is
   never torn down keeps its context, so after enough 3D pages/tabs
   `new THREE.WebGLRenderer()` starts throwing and the viewer falls
   back to a black box. Registering each viewer lets a second init on
   the same viewport replace the first instead of stacking contexts,
   and pagehide teardown (below) frees the context on navigation. */
const liveViewers = new WeakMap();
/* Set when a viewer is torn down by pagehide. Registered once at
   module level (not per viewer) because destroy() aborts the
   viewer's own listeners — including any pageshow handler it added. */
let tornDownOnPagehide = false;
window.addEventListener('pageshow', (e) => {
  if (e.persisted && tornDownOnPagehide) window.location.reload();
});

export function initViewer(cfgIn) {
  let cfg = cfgIn;
  const viewport = document.getElementById(cfg.viewportId);
  // Double-init guard: replace any viewer already on this viewport.
  if (viewport && liveViewers.has(viewport)) {
    try { liveViewers.get(viewport).destroy(); } catch (e) { /* already gone */ }
    liveViewers.delete(viewport);
  }
  /* Every listener this viewer adds goes through listen() so destroy()
     can remove them all with one abort() — no leaked window/document
     handlers accumulating across exercise pages. */
  const listenerAbort = new AbortController();
  const listen = (target, type, fn, opts) =>
    target.addEventListener(type, fn, { ...(opts || {}), signal: listenerAbort.signal });
  let destroyViewer = null; // assigned once the scene exists (below)
  // Free the WebGL context when the page goes away. If the page is
  // restored from the back/forward cache the viewer is already torn
  // down and callers still hold the old handle, so reload once to get
  // a clean, working viewer instead of a dead black box.
  listen(window, 'pagehide', () => {
    if (destroyViewer) { tornDownOnPagehide = true; destroyViewer(); }
  });
  const fallback = document.getElementById(cfg.fallbackId);
  const fallbackText = document.getElementById(cfg.fallbackTextId);
  const loading = document.getElementById(cfg.loadingId);
  const playBtn = document.getElementById(cfg.playBtnId);
  const scrub = document.getElementById(cfg.scrubId);
  const phaseLabel = document.getElementById(cfg.phaseLabelId);
  const repCountEl = document.getElementById(cfg.repCountId);
  const speed05 = document.getElementById(cfg.speed05Id);
  const speed10 = document.getElementById(cfg.speed10Id);
  const resetBtn = document.getElementById(cfg.resetBtnId);
  const muteBtn = document.getElementById(cfg.muteBtnId);

  // Clear any fallback/retry left by a previous viewer on this stage.
  if (fallback) {
    fallback.style.display = 'none';
    const staleRetry = fallback.querySelector('.gt-viewer-retry');
    if (staleRetry) staleRetry.remove();
  }
  if (loading) loading.style.display = '';
  const showFallback = (msg, onRetry) => {
    if (loading) loading.style.display = 'none';
    if (fallbackText) fallbackText.textContent = msg;
    if (fallback) {
      fallback.style.display = 'block';
      const old = fallback.querySelector('.gt-viewer-retry');
      if (old) old.remove();
      if (onRetry) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gt-viewer-retry';
        btn.textContent = 'Try again';
        btn.style.cssText = 'display:block;margin:12px auto 0;padding:8px 20px;' +
          'border-radius:999px;border:1px solid currentColor;background:transparent;' +
          'color:inherit;font:inherit;cursor:pointer;';
        btn.addEventListener('click', () => { btn.remove(); onRetry(); });
        fallback.appendChild(btn);
      }
    }
  };

  /* ---- Voice: auto-play is ALWAYS muted (user order 2026-12-14) ----
     One Audio element for the whole viewer life (exercise switches swap
     its src, so two clips can never overlap). The animation auto-plays
     silently; sound starts ONLY on an explicit unmute tap or an
     explicit Play press. A random tap (rotate/scroll/page) never starts
     sound, and any cfg.audioUnlocked handed in by a page/shell is
     ignored for this rule. Once the visitor unmutes, later exercise
     switches keep sound on (their choice persists); tapping mute
     silences again immediately. */
  const voiceAudio = cfg.voiceAudio || new Audio();
  voiceAudio.preload = 'auto';
  voiceAudio.muted = true; // auto-play muted, always
  voiceAudio.pause();
  let voiceMuted = true;
  let voiceFinished = false;
  let audioUnlocked = false; // only unmute / explicit Play sets this
  let voiceAvailable = Boolean(cfg.voiceUrl);
  let voiceSrc = null; // src we last assigned (guard against stale errors)
  function setVoiceSrc(url) {
    voiceAvailable = Boolean(url);
    voiceFinished = false;
    if (!url) { // no clip for this exercise: old voice must not keep playing
      voiceAudio.pause();
      voiceAudio.removeAttribute('src');
      voiceAudio.load();
      voiceSrc = null;
      return;
    }
    if (voiceSrc === url && voiceAudio.src) return; // already loading/loaded
    voiceAudio.pause();
    voiceSrc = url;
    // deploy-push: voice ships as base64 text; decode to a blob URL.
    fetch(url + '.b64', { cache: 'force-cache' }).then(r => {
      if (!r.ok) throw new Error('voice ' + r.status); return r.text();
    }).then(t => {
      if (voiceSrc !== url) return; // switched away meanwhile
      const bin = atob(t.trim()); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      voiceAudio.src = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
      voiceAudio.load();
      syncVoice(false);
    }).catch(() => { voiceAvailable = false; });
  }
  /* Deploy rule (Section D): voice file loads ONLY on unmute.
     Do NOT set src / download the MP3 when the 3D stage loads. */
  let voiceWanted = false;
  function loadVoiceOnUnmute() {
    if (!cfg.voiceUrl || voiceSrc === cfg.voiceUrl) return;
    voiceWanted = true;
    setVoiceSrc(cfg.voiceUrl);
  }
  const MUTE_SVG_ON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3z"/><path d="M16.5 8.7a4.5 4.5 0 0 1 0 6.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M19 6.2a8 8 0 0 1 0 11.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const MUTE_SVG_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3 9v6h4l5 5V4L7 9H3z"/><path d="M16 9l6 6M22 9l-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function updateMuteBtn() {
    if (!muteBtn) return;
    muteBtn.classList.toggle('muted', voiceMuted);
    muteBtn.setAttribute('aria-pressed', voiceMuted ? 'true' : 'false');
    muteBtn.setAttribute('aria-label', voiceMuted ? 'Unmute voice guide' : 'Mute voice guide');
    muteBtn.setAttribute('title', voiceMuted ? 'Unmute voice guide' : 'Mute voice guide');
    muteBtn.innerHTML = (voiceMuted ? MUTE_SVG_OFF : MUTE_SVG_ON) +
      '<span>' + (voiceMuted ? 'Sound off' : 'Sound on') + '</span>';
  }
  let playing = false; // set after load (respects prefers-reduced-motion)
  let wantPlaying = null; // explicit play/pause asked for before load finished
  let ready = false;      // model + animation set up, tick() running
  // restartFinished: only an explicit Play press (or exercise switch)
  // replays a finished clip. A random tap (rotate, scroll) must not.
  function syncVoice(restartFinished) {
    if (!voiceAvailable || !audioUnlocked) return;
    if (voiceMuted) { voiceAudio.muted = true; voiceAudio.pause(); return; }
    if (!voiceAudio.src) return; // v6 guard: never play() an empty element
    if (playing) {
      if (voiceFinished) {
        if (!restartFinished) return;
        voiceAudio.currentTime = 0; voiceFinished = false;
      }
      voiceAudio.muted = voiceMuted; // clear any priming mute
      if (!voiceAudio.paused) return; // already speaking; don't re-play()
      const pr = voiceAudio.play();
      if (pr) pr.catch((e) => {
        // NotAllowedError: gesture not counted (e.g. iOS) — next tap retries.
        // AbortError: a pause()/src swap interrupted play() — harmless.
        if (e && e.name === 'NotAllowedError') audioUnlocked = false;
      });
    } else {
      voiceAudio.pause();
    }
  }
  listen(voiceAudio, 'ended', () => { voiceFinished = true; });
  listen(voiceAudio, 'error', () => {
    // Ignore errors from a src we have already replaced (fast switching).
    if (voiceSrc && voiceAudio.currentSrc && voiceAudio.currentSrc !== voiceSrc &&
        !voiceSrc.startsWith('data:')) return;
    voiceAvailable = false; voiceAudio.pause();
  });
  // Background tab: rAF stops the animation, so the voice must stop too;
  // it resumes on return if the animation is still in playing state.
  listen(document, 'visibilitychange', () => {
    if (document.hidden) voiceAudio.pause();
    else syncVoice(false);
  });
  if (muteBtn) {
    listen(muteBtn, 'click', () => {
      voiceMuted = !voiceMuted;
      if (!voiceMuted) { audioUnlocked = true; voiceAudio.muted = false; loadVoiceOnUnmute(); }
      updateMuteBtn(); syncVoice(true);
    });
    updateMuteBtn();
  }
  // No global tap/key unlock: only the unmute button or an explicit
  // Play press may start sound (see voice rule above).
  function enableSound() {
    /* Section D: Play never unmutes. Sound only via the Sound button. */
    updateMuteBtn();
  }

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Play/scrub/speed/reset do nothing until the model is ready, so they
  // start disabled (pages + shell also render them disabled, with the
  // mute icon already drawn) and are enabled in finishSetup(). Mute is
  // live from the start: muting before load is honoured after load.
  const gatedControls = [playBtn, scrub, speed05, speed10, resetBtn].filter(Boolean);
  gatedControls.forEach((el) => { el.disabled = true; });

  /* ---- Renderer / scene (proven v7 setup) ---- */
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch (e) {
    // Renderer creation can fail on a fully WebGL-capable browser when
    // too many live WebGL contexts are already open (many 3D tabs or
    // pages). Say that, and offer a retry, instead of claiming the
    // browser lacks WebGL.
    const failed = {
      setPlaying: () => {}, pause: () => {},
      destroy: () => { listenerAbort.abort(); voiceAudio.pause(); },
    };
    if (viewport) liveViewers.set(viewport, failed);
    showFallback('The 3D animation could not start. This usually happens when ' +
      'many 3D tabs or pages are open at once — close a few, then try again.',
      () => initViewer(cfg));
    return failed;
  }
  // v5: cap pixel ratio harder on small screens — full DPR 2 on phones
  // costs battery/heat for little visible gain on the stage.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,
    window.innerWidth < 640 ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  viewport.appendChild(renderer.domElement);
  // GPU reset / context eviction: stop cleanly and offer a fresh
  // viewer instead of leaving a frozen black canvas.
  listen(renderer.domElement, 'webglcontextlost', (e) => {
    e.preventDefault();
    cancelAnimationFrame(rafId);
    voiceAudio.pause();
    showFallback('The 3D animation was interrupted (graphics context lost). ' +
      'Close other 3D tabs if this keeps happening, then try again.',
      () => { if (destroyViewer) destroyViewer(); initViewer(cfg); });
  });

  const scene = new THREE.Scene();
  {
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 640;
    const g = cv.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 640);
    grad.addColorStop(0, '#0d1c33');
    grad.addColorStop(0.55, '#081426');
    grad.addColorStop(1, '#050b16');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1024, 640);
    const glow = g.createRadialGradient(512, 270, 40, 512, 270, 470);
    glow.addColorStop(0, 'rgba(0,229,176,0.20)');
    glow.addColorStop(0.55, 'rgba(0,160,200,0.08)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 1024, 640);
    const bgTex = new THREE.CanvasTexture(cv);
    bgTex.colorSpace = THREE.SRGBColorSpace;
    scene.background = bgTex;
  }
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
  camera.position.set(1.5, 1.45, 2.9);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.92, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.enableRotate = true;   // orbit drag (mouse + one finger)
  controls.enableZoom = true;     // wheel + pinch zoom
  controls.rotateSpeed = 0.85;
  controls.zoomSpeed = 0.85;
  renderer.domElement.style.touchAction = 'none'; // orbit/pinch, no page scroll fight
  controls.minDistance = 1.2;
  controls.maxDistance = 5.5;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.update();
  controls.saveState();

  scene.fog = new THREE.Fog(0x050b16, 7, 15);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x0a1420, 0.8));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.5);
  key.position.set(2.5, 4.2, 2.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -2; key.shadow.camera.right = 2;
  key.shadow.camera.top = 3; key.shadow.camera.bottom = -1;
  key.shadow.camera.near = 0.5; key.shadow.camera.far = 12;
  key.shadow.bias = -0.0004;
  scene.add(key);
  const fill = new THREE.DirectionalLight(0x9fd8ff, 0.55);
  fill.position.set(-2.5, 2, 2.5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0x00e5b0, 1.7);
  rim.position.set(-1.8, 2.6, -3.2);
  scene.add(rim);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(9, 48),
    new THREE.MeshStandardMaterial({ color: 0x0c1a2e, roughness: 1.0 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.032;
  ground.receiveShadow = true;
  scene.add(ground);
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.03, 3.4),
    new THREE.MeshStandardMaterial({ color: 0x0f3049, roughness: 0.8 })); // deep teal mat on dark studio floor
  mat.position.set(0, -0.015, -0.6); // top surface exactly y=0
  mat.receiveShadow = true;
  scene.add(mat);

  /* Soft contact shadow: a radial-gradient blob that tracks the body's
     ground footprint (hips/hands/feet), so the character reads as
     grounded on the mat even where the directional shadow falls off
     the dark mat. Fades + spreads as the body leaves the floor
     (jumps, pull-ups). Purely visual; no asset copied from anywhere. */
  const contactShadow = (() => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 8, 128, 128, 126);
    grad.addColorStop(0, 'rgba(0,0,0,0.85)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(cv);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.42,
        depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.002; // just above the mat top (y=0)
    mesh.renderOrder = 1;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  })();
  let contactBones = null;
  const _cp = new THREE.Vector3();
  function updateContactShadow() {
    if (!rig) { contactShadow.visible = false; return; }
    if (!contactBones) {
      contactBones = ['Hips', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot',
                      'LeftToeBase', 'RightToeBase']
        .map((n) => rig.bones.get(normName('mixamorig_' + n))).filter(Boolean);
    }
    if (!contactBones.length) return;
    modelRoot.updateMatrixWorld(true);
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, minY = 1e9;
    for (const b of contactBones) {
      b.getWorldPosition(_cp);
      minX = Math.min(minX, _cp.x); maxX = Math.max(maxX, _cp.x);
      minZ = Math.min(minZ, _cp.z); maxZ = Math.max(maxZ, _cp.z);
      minY = Math.min(minY, _cp.y);
    }
    const lift = Math.max(0, minY); // lowest contact point above floor
    const spread = 1 + Math.min(lift, 1.2) * 0.18;
    const w = Math.min(1.55, Math.max(0.7, (maxX - minX) + 0.6)) * spread;
    const d = Math.min(2.4, Math.max(0.7, (maxZ - minZ) + 0.6)) * spread;
    const tx = (minX + maxX) / 2, tz = (minZ + maxZ) / 2;
    if (!contactShadow.visible) {
      contactShadow.position.set(tx, 0.002, tz);
      contactShadow.scale.set(w, d, 1);
      contactShadow.visible = true;
    } else {
      contactShadow.position.x += (tx - contactShadow.position.x) * 0.35;
      contactShadow.position.z += (tz - contactShadow.position.z) * 0.35;
      contactShadow.scale.x += (w - contactShadow.scale.x) * 0.35;
      contactShadow.scale.y += (d - contactShadow.scale.y) * 0.35;
    }
    contactShadow.material.opacity =
      Math.max(0.15, Math.min(0.44, 0.44 - lift * 0.16));
  }

  function makeDumbbell() {
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.35 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.34, 16), dark);
    handle.rotation.z = Math.PI / 2;
    handle.castShadow = true;
    g.add(handle);
    for (const x of [-0.16, 0.16]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.035, 24), dark);
      plate.rotation.z = Math.PI / 2;
      plate.position.x = x;
      plate.castShadow = true;
      g.add(plate);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0x00C9A7, roughness: 0.5 }));
      ring.rotation.y = Math.PI / 2;
      ring.position.x = x;
      g.add(ring);
    }
    return g;
  }
  const decorGroup = new THREE.Group(); scene.add(decorGroup);
  const db1 = makeDumbbell(); db1.position.set(-0.85, 0.085, -1.85); db1.rotation.y = 0.5; decorGroup.add(db1);
  const db2 = makeDumbbell(); db2.position.set(0.85, 0.085, 0.55); db2.rotation.y = -0.35; decorGroup.add(db2);
  const bottle = new THREE.Group();
  const bottleBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.05, 0.24, 20),
    new THREE.MeshStandardMaterial({ color: 0x00C9A7, roughness: 0.35 }));
  bottleBody.position.y = 0.12; bottleBody.castShadow = true;
  const bottleCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.04, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f172b, roughness: 0.5 }));
  bottleCap.position.y = 0.26;
  bottle.add(bottleBody, bottleCap);
  bottle.position.set(0.78, 0, -0.05);
  decorGroup.add(bottle);
  const towel = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.05, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x149a8a, roughness: 0.95 }));
  towel.position.set(0.75, 0.025, -0.55);
  towel.rotation.y = -0.15;
  towel.castShadow = true; towel.receiveShadow = true;
  decorGroup.add(towel);
  for (let i = 0; i < 2; i++) {
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.035, 28),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.2 }));
    plate.position.set(0.95, 0.018 + i * 0.036, -1.9);
    plate.castShadow = true; plate.receiveShadow = true;
    decorGroup.add(plate);
  }
  // Flat bench — visible only when the animation lists "bench" in props.
  const benchGroup = new THREE.Group();
  {
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f172b, roughness: 0.65, metalness: 0 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(BENCH.width, 0.07, BENCH.length), padMat);
    pad.position.set(0, BENCH.topY - 0.035, BENCH.centerZ);
    pad.castShadow = true; pad.receiveShadow = true;
    benchGroup.add(pad);
    const headPad = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.36), padMat);
    headPad.position.set(0, BENCH.topY + 0.07, -1.50);
    headPad.castShadow = true; headPad.receiveShadow = true;
    benchGroup.add(headPad);
    for (const z of [BENCH.centerZ - 0.45, BENCH.centerZ + 0.45]) {
      for (const x of [-0.14, 0.14]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, BENCH.topY - 0.07, 0.06), frameMat);
        leg.position.set(x, (BENCH.topY - 0.07) / 2, z);
        leg.castShadow = true;
        benchGroup.add(leg);
      }
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.05), frameMat);
    bar.position.set(0, 0.12, BENCH.centerZ);
    benchGroup.add(bar);
  }
  benchGroup.visible = false;
  scene.add(benchGroup);

  /* ---- Model + animation ---- */
  const modelRoot = new THREE.Group();
  scene.add(modelRoot);
  let rig = null;
  let skinned = null;
  let anim = null;      // parsed animation JSON (or null)
  let poseFn = null;    // procedural pose function (chest engine), if any
  let animReady = false;

  function gripFor(side) {
    const hand = rig.bones.get(normName('mixamorig_' + side + 'Hand'));
    const inv = hand.matrixWorld.clone().invert();
    const tipLocal = (name) => {
      const b = rig.bones.get(normName(name));
      if (!b) return null;
      const p = new THREE.Vector3();
      b.getWorldPosition(p);
      return p.applyMatrix4(inv).normalize();
    };
    // Rigs may lack Middle/Ring/Pinky fingers (41-joint exports) —
    // fall back to any fingertip that exists; never crash setup.
    const firstTip = (fingers) => {
      for (const f of fingers) {
        const d = tipLocal('mixamorig_' + side + 'Hand' + f + '4')
          || tipLocal('mixamorig_' + side + 'Hand' + f + '1');
        if (d) return d;
      }
      return new THREE.Vector3(0, 1, 0);
    };
    const fingerDir = firstTip(['Middle', 'Index', 'Ring', 'Pinky']);
    const thumbDir = firstTip(['Thumb', 'Index']);
    const palmN = new THREE.Vector3().crossVectors(fingerDir, thumbDir);
    if (palmN.lengthSq() < 1e-8) palmN.set(0, 0, 1); else palmN.normalize();
    const handle = new THREE.Vector3().crossVectors(palmN, fingerDir);
    if (handle.lengthSq() < 1e-8) handle.set(1, 0, 0); else handle.normalize();
    return { fingerDir, handle };
  }
  let singleDb = null;
  let floorDb = false; // Phase 4: dumbbellMode 'floor' (plank drag)
  const attachedDbs = [];
  function attachGripDumbbells(mode) {
    floorDb = mode === 'floor';
    if (floorDb) {
      singleDb = makeDumbbell();
      singleDb.position.set(0, 0.085, 0.35); // plate radius = resting on floor
      scene.add(singleDb);
      return;
    }
    if (mode && mode.startsWith('single')) {
      singleDb = makeDumbbell();
      scene.add(singleDb);
      return;
    }
    const sides = mode === 'right' ? ['Right'] : mode === 'left' ? ['Left'] : ['Left', 'Right'];
    for (const side of sides) {
      const hand = rig.bones.get(normName('mixamorig_' + side + 'Hand'));
      const { fingerDir, handle } = gripFor(side);
      const db = makeDumbbell();
      db.scale.setScalar(100); // counter-scale the skeleton's 0.01 root scale
      db.position.copy(fingerDir).multiplyScalar(6); // 6 cm along the fingers, into the palm
      db.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), handle);
      hand.add(db); attachedDbs.push(db);
    }
  }

  let barGroup = null;
  const propsGroup = new THREE.Group(); scene.add(propsGroup);
  // Orient a bar group: local +X along dir, local +Y as close to world
  // up as possible (posts hang DOWN -Y to the floor). A plain
  // setFromUnitVectors(X, dir) flips arbitrarily when dir ~= -X
  // (pull-up/chin-up bar dir is -X): the posts ended up angled in the
  // air with no supports (user phone screenshots 2026-12-11).
  function barQuat(dirArr) {
    const x = new THREE.Vector3(...dirArr).normalize();
    let y = new THREE.Vector3(0, 1, 0);
    if (Math.abs(x.dot(y)) > 0.95) y = new THREE.Vector3(0, 0, 1);
    const z = new THREE.Vector3().crossVectors(x, y).normalize();
    y = new THREE.Vector3().crossVectors(z, x).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(x, y, z));
  }
  /* ---- Phase 3 props: cables + machines (additive; Phase 1/2 propData
     without cables/machines renders exactly as before) ----
     Contract (quality-fix/phase3/PROPS.md):
       propData.cables:   [{id, pulley:[x,y,z], handle, attach, tower,
                            handlePos, handleLength, yaw}]
       keyframes[].cables:{<id>:{handle:[x,y,z], dir:[x,y,z]}}
       propData.machines: [{id, type, position, rotationY, scale, spread}]
       keyframes[].machines:{<id>:{offset:[x,y,z], rot:[rx,ry,rz]}}
     Cable handle resolution per frame: keyframed handle position wins;
     else the attach bone (hand/ankle/hips) world position; else the
     static handlePos. The cable is a real cylinder from pulley wheel to
     handle, re-aimed every frame, so it always shows tension. */
  const cableProps = [];
  const machineProps = [];
  const bandProps = []; // Phase 5 resistance-band loops (additive)
  const barProps = []; // Phase 6 extra static bars (additive)
  let chairProp = null; // Phase 6 chair (additive)
  let hangingWeight = null; // Phase 6 belt plate (additive, dynamic)
  let plateProp = null; // Phase 7 hand-held plate (additive, dynamic)
  let barShape = null; // Phase 7: 'ez' when propData.bar.shape === 'ez'
  let ballProp = null; // Phase 8 medicine/exercise ball (additive, dynamic)
  const PM = {
    frame: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.35 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.6 }),
    pad: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 }),
    accent: new THREE.MeshStandardMaterial({ color: 0x00C9A7, roughness: 0.5 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.4 }),
    plate: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7, metalness: 0.2 }),
  };
  function pBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || PM.frame);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function pCyl(parent, r, len, x, y, z, mat, axis = 'y') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14), mat || PM.steel);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function pSeg(parent, a, b, r, mat) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va), len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat || PM.frame);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = true; parent.add(m); return m;
  }
  function pSeat(g, y, z, w = 0.44, d = 0.42, h = 0.08) {
    pBox(g, w, h, d, 0, y, z, PM.pad);
    pBox(g, 0.08, y - 0.04, 0.08, 0, (y - 0.04) / 2, z, PM.frame);
    pBox(g, w, 0.05, 0.5, 0, 0.025, z, PM.frame);
  }
  function pBackPad(g, y, z, h = 0.62, pitch = 0, supBack = 0, w = 0.44) {
    pBox(g, w, h, 0.08, 0, y, z, PM.pad, pitch);
    pSeg(g, [0, 0.05, z - 0.1 - supBack], [0, y, z - 0.06 - supBack], 0.03, PM.frame);
  }
  function pStack(g, x, z, h = 1.05) {
    pBox(g, 0.36, h, 0.2, x, h / 2 + 0.04, z, PM.plate);
    pBox(g, 0.4, 0.05, 0.26, x, 0.025, z, PM.frame);
    pBox(g, 0.38, 0.04, 0.22, x, h + 0.06, z, PM.accent);
  }
  function makeHandleMesh(kind, len, geom) {
    const G = geom || {}; // residual-round pad/handle geometry overrides (defaults = original)
    const g = new THREE.Group();
    if (kind === 'rope') {
      const rsp = G.ropeSpread ?? 0.075, rlen = G.ropeLen ?? 0.17;
      pSeg(g, [0, 0, 0.03], [-rsp, 0, -rlen], 0.011, PM.cable);
      pSeg(g, [0, 0, 0.03], [rsp, 0, -rlen], 0.011, PM.cable);
      for (const x of [-rsp, rsp]) {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(G.ballR ?? 0.028, 14, 12), PM.pad);
        ball.position.set(x, 0, -(G.ballZ ?? 0.19)); ball.castShadow = true; g.add(ball);
      }
    } else if (kind === 'bar' || kind === 'straight-bar' || kind === 'lat-bar') {
      const L = len || (kind === 'lat-bar' ? 1.15 : 0.55);
      pCyl(g, 0.016, L, 0, 0, 0, PM.steel, 'x');
      for (const x of [-L / 2, L / 2]) pCyl(g, 0.024, 0.05, x, 0, 0, PM.pad, 'x');
      if (kind === 'lat-bar') for (const x of [-L / 2, L / 2])
        pSeg(g, [x * 0.82, 0, 0], [x, -0.07, 0], 0.014, PM.steel);
    } else if (kind === 'v-bar') {
      pSeg(g, [0, 0, 0.02], [-0.11, 0, -0.1], 0.015, PM.steel);
      pSeg(g, [0, 0, 0.02], [0.11, 0, -0.1], 0.015, PM.steel);
      pCyl(g, 0.017, 0.13, -0.13, 0, -0.1, PM.pad, 'z');
      pCyl(g, 0.017, 0.13, 0.13, 0, -0.1, PM.pad, 'z');
    } else if (kind === 'ankle-strap') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(G.strapR ?? 0.07, G.strapTube ?? 0.022, 10, 22), PM.pad);
      // batch5: ring axis = local Y (up with dir [1,0,0]) so the cuff wraps
      // a vertical shin; default torus axis local Z cut through the shin.
      ring.rotation.x = Math.PI / 2 + (G.strapTilt ?? 0);
      ring.rotation.y = G.strapYaw ?? 0;
      ring.castShadow = true; g.add(ring);
      const sb = G.strapBox ?? 0.05;
      pBox(g, sb, sb, sb, G.strapBoxX ?? 0, G.strapBoxY ?? 0.075, G.strapBoxZ ?? 0, PM.accent);
    } else { // d-handle (default)
      pCyl(g, 0.016, 0.14, 0, 0, 0, PM.pad, 'x');
      pSeg(g, [-0.07, 0, 0], [0, 0, 0.1], 0.007, PM.cable);
      pSeg(g, [0.07, 0, 0], [0, 0, 0.1], 0.007, PM.cable);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(G.eyeR ?? 0.018, 12, 10), PM.steel);
    eye.position.set(G.eyeX ?? 0, G.eyeY ?? 0,
      kind === 'ankle-strap' ? (G.eyeZ ?? 0.08) : (G.eyeZ ?? 0.03)); g.add(eye);
    return g;
  }
  function buildCable(cfg) {
    const g = new THREE.Group();
    const pulley = new THREE.Vector3(...(cfg.pulley || [0, 2, 0.8]));
    if (cfg.tower !== false) {
      const H = Math.max(0.35, pulley.y + 0.16);
      pBox(g, 0.1, H, 0.1, pulley.x, H / 2, pulley.z, PM.frame);
      pBox(g, 0.55, 0.05, 0.8, pulley.x, 0.025, pulley.z, PM.frame);
      pBox(g, 0.16, 0.06, 0.16, pulley.x, H + 0.02, pulley.z, PM.accent);
      const away = new THREE.Vector3(pulley.x, 0, pulley.z);
      if (away.lengthSq() < 0.01) away.set(0, 0, 1); away.normalize();
      const sx = pulley.x + away.x * 0.24, sz = pulley.z + away.z * 0.24;
      if (H > 0.7) pStack(g, sx, sz, Math.min(1.15, H * 0.55));
      // height-adjust holes strip on the column face
      for (let y = 0.25; y < H - 0.1; y += 0.18)
        pBox(g, 0.03, 0.03, 0.012, pulley.x, y, pulley.z - Math.sign(pulley.z || 1) * 0.055, PM.steel);
    } else {
      pBox(g, 0.08, 0.14, 0.08, pulley.x, pulley.y + 0.08, pulley.z, PM.frame);
    }
    const wheelGroup = new THREE.Group();
    wheelGroup.position.copy(pulley);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 20), PM.accent);
    wheel.rotation.z = Math.PI / 2; wheel.castShadow = true;
    wheelGroup.add(wheel); g.add(wheelGroup);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(cfg.radius || 0.006, cfg.radius || 0.006, 1, 8), PM.cable);
    line.castShadow = true; g.add(line);
    const handleMesh = makeHandleMesh(cfg.handle || 'd-handle', cfg.handleLength, cfg.geom);
    g.add(handleMesh);
    const entry = { cfg, id: cfg.id || ('cable' + cableProps.length), group: g,
      pulley, wheelGroup, line, handleMesh,
      handlePos: cfg.handlePos ? new THREE.Vector3(...cfg.handlePos) : null,
      kfHandle: null, kfDir: null, current: new THREE.Vector3() };
    cableProps.push(entry);
    return g;
  }
  function buildMachine(cfg) {
    const g = new THREE.Group();
    const movers = [];
    const mover = (x, y, z, mirrorOff = [1, 1, 1], mirrorRot = [1, 1, 1]) => {
      const o = new THREE.Group(); o.position.set(x, y, z); g.add(o);
      movers.push({ obj: o, basePos: o.position.clone(), baseRot: [0, 0, 0], mirrorOff, mirrorRot });
      return o;
    };
    const type = cfg.type || 'frame';
    const G = cfg.geom || {}; // residual-round pad geometry overrides; absent = original geometry
    if (type === 'pec-deck') {
      pBox(g, 0.9, 0.05, 0.9, 0, 0.025, -0.15, PM.frame);
      pBox(g, 0.1, 1.55, 0.1, 0, 0.78, -0.5, PM.frame); pStack(g, 0, -0.72, 1.0);
      pSeat(g, G.seatY ?? 0.46, G.seatZ ?? -0.05, G.seatW ?? 0.44, G.seatD ?? 0.42, G.seatH ?? 0.08);
      pBackPad(g, G.backY ?? 0.85, G.backZ ?? -0.3, 0.62, 0, G.backSupBack ?? 0, G.backW ?? 0.44);
      for (const s of [-1, 1]) {
        const arm = mover(s * (G.pivotX ?? 0.44), G.pivotY ?? 1.28, G.pivotZ ?? -0.32, [-1, 1, 1], [1, -s, 1]);
        pSeg(arm, [0, 0, 0], [s * (G.armEndOut ?? 0), G.armEndY ?? -0.05, G.armZ ?? 0.58], G.armR ?? 0.026, PM.frame);
        pBox(arm, G.padW ?? 0.07, G.padH ?? 0.38, G.padD ?? 0.24,
          s * (G.padOut ?? -0.04), G.padY ?? -0.08, G.padZ ?? 0.6, PM.pad, 0, -s * (G.padYaw ?? 0), 0);
        pCyl(arm, 0.016, G.handleLen ?? 0.2, s * (G.handleOut ?? -0.1), G.handleY ?? 0.12, G.handleZ ?? 0.58, PM.steel, 'y');
      }
    } else if (type === 'chest-press' || type === 'shoulder-press') {
      const hy = G.handleY ?? (type === 'chest-press' ? 1.12 : 1.38);
      const hx = G.handleX ?? (type === 'chest-press' ? 0.4 : 0.52); // shoulder-press handles wide of ears
      pBox(g, 1.25, 0.05, 0.95, 0, 0.025, -0.15, PM.frame);
      for (const s of [-1, 1]) pBox(g, 0.09, 1.6, 0.09, s * 0.58, 0.8, -0.42, PM.frame);
      pBox(g, 1.25, 0.08, 0.08, 0, 1.62, -0.42, PM.frame); pStack(g, 0, -0.68, 1.05);
      pSeat(g, G.seatY ?? 0.46, G.seatZ ?? -0.05, G.seatW ?? 0.44, G.seatD ?? 0.42, G.seatH ?? 0.08);
      pBackPad(g, G.backY ?? 0.88, G.backZ ?? -0.32, 0.62, 0, G.backSupBack ?? 0, G.backW ?? 0.44);
      for (const s of [-1, 1]) {
        const h = mover(s * hx, hy, G.moverZ ?? -0.08);
        pSeg(h, [s * (G.segX ?? 0.16), G.segY ?? 0.1, G.segZ ?? -0.3], [0, 0, 0], G.segR ?? 0.024, PM.frame);
        pCyl(h, 0.017, G.handleLen ?? 0.24, 0, 0, 0.02, PM.pad, type === 'chest-press' ? 'y' : 'x');
      }
    } else if (type === 'lat-pulldown') {
      pBox(g, 0.7, 0.05, 1.5, 0, 0.025, 0.25, PM.frame);
      pBox(g, 0.1, 2.25, 0.1, 0, 1.12, 0.72, PM.frame);
      pSeg(g, [0, 2.2, 0.72], [0, 2.12, 0.12], 0.035, PM.frame);
      pStack(g, 0, 0.95, 1.2);
      pSeat(g, 0.46, -0.05);
      pBox(g, 0.5, 0.09, 0.16, 0, 0.66, 0.22, PM.pad); // thigh pad
      pSeg(g, [0, 0.3, 0.45], [0, 0.64, 0.24], 0.028, PM.frame);
    } else if (type === 'seated-row') {
      pBox(g, 0.55, 0.05, 1.7, 0, 0.025, 0.15, PM.frame);
      pBox(g, 0.4, 0.08, 1.05, 0, 0.4, -0.15, PM.pad);
      for (const z of [-0.55, 0.25]) pBox(g, 0.36, 0.36, 0.07, 0, 0.18, z, PM.frame);
      for (const s of [-1, 1]) pBox(g, 0.2, 0.34, 0.05, s * 0.17, 0.24, 0.62, PM.plate, -0.35);
      pBox(g, 0.12, 0.55, 0.12, 0, 0.28, 0.92, PM.frame); pStack(g, 0, 1.15, 0.85);
    } else if (type === 'machine-row') {
      pBox(g, 1.1, 0.05, 1.15, 0, 0.025, 0.1, PM.frame);
      pSeat(g, 0.5, -0.18);
      pBox(g, 0.42, 0.55, 0.09, 0, 1.02, 0.3, PM.pad, 0.22); // chest pad
      pSeg(g, [0, 0.05, 0.5], [0, 0.95, 0.34], 0.035, PM.frame);
      pStack(g, 0, 0.78, 1.0);
      for (const s of [-1, 1]) {
        const h = mover(s * 0.42, 0.92, 0.38);
        pSeg(h, [0, -0.1, 0.3], [0, 0, 0], 0.024, PM.frame);
        pCyl(h, 0.017, 0.22, 0, 0, 0, PM.pad, 'y');
      }
    } else if (type === 'leg-press') {
      pBox(g, 1.0, 0.06, 2.0, 0, 0.03, 0.1, PM.frame);
      pBox(g, 0.55, 0.09, 0.5, 0, 0.42, -0.62, PM.pad, -0.5); // seat (batch3: pitch sign, front edge up)
      pBox(g, 0.55, 0.85, 0.09, 0, 0.72, -0.88, PM.pad, -0.5); // backrest (batch3: top reclines back)
      for (const s of [-1, 1]) {
        pSeg(g, [s * 0.44, 0.22, -0.35], [s * 0.44, 1.3, 0.95], 0.03, PM.steel);
        pSeg(g, [s * 0.44, 0.05, 0.95], [s * 0.44, 1.3, 0.95], 0.035, PM.frame);
      }
      const sled = mover(0, 0.82, 0.42);
      pBox(sled, 0.78, 0.85, 0.06, 0, 0, 0, PM.plate, 0.62); // batch3: plate top up-rail, face to user
      for (const s of [-1, 1]) pCyl(sled, 0.19, 0.05, s * 0.52, 0.18, 0.12, PM.pad, 'x');
    } else if (type === 'leg-curl-lying') {
      pBox(g, 0.7, 0.05, 1.9, 0, 0.025, 0, PM.frame);
      pBox(g, 0.5, 0.1, 1.45, 0, 0.56, -0.12, PM.pad, 0.06);
      for (const z of [-0.7, 0.45]) pBox(g, 0.44, 0.5, 0.07, 0, 0.25, z, PM.frame);
      pStack(g, 0.58, 0.55, 0.9);
      const lever = mover(0, 0.56, 0.68);
      pSeg(lever, [-0.3, 0, 0], [-0.3, 0, 0.3], 0.022, PM.frame);
      pSeg(lever, [0.3, 0, 0], [0.3, 0, 0.3], 0.022, PM.frame);
      pCyl(lever, 0.075, 0.58, 0, 0, 0.32, PM.pad, 'x');
    } else if (type === 'leg-curl-seated' || type === 'leg-extension') {
      pBox(g, 0.85, 0.05, 1.15, 0, 0.025, 0.05, PM.frame);
      pSeat(g, G.seatY ?? 0.55, G.seatZ ?? -0.12, G.seatW ?? 0.44, G.seatD ?? 0.42, G.seatH ?? 0.08);
      pBackPad(g, G.backY ?? 0.95, G.backZ ?? -0.38, 0.62, 0, G.backSupBack ?? 0, G.backW ?? 0.44);
      pStack(g, G.stackX ?? 0.62, G.stackZ ?? -0.3, 1.0);
      if (type === 'leg-curl-seated') pBox(g, G.thighPadW ?? 0.52, G.thighPadH ?? 0.1, G.thighPadD ?? 0.2,
        0, G.thighPadY ?? 0.74, G.thighPadZ ?? 0.16, PM.pad, G.thighPadPitch ?? 0);
      if (G.thighPadY !== undefined) for (const s of [-1, 1])
        pSeg(g, [s * 0.3, 0.35, (G.thighPadZ ?? 0.16) - 0.05], [s * ((G.thighPadW ?? 0.52) / 2), G.thighPadY, G.thighPadZ ?? 0.16], 0.02, PM.frame);
      const lever = mover(0, 0.52, 0.3);
      // batch3: seated-curl pad sits BEHIND the ankle (arm down, slight back);
      // extension pad stays in front of the shin. Shared rest pose could not
      // contact the calf at any rotation (arc radius/pivot mismatch).
      const armEnd = type === 'leg-curl-seated' ? [-0.26, 0.0] : [-0.28, 0.05]; // batch3: extension arm shortened so pad arc tracks ankle
      const padPos = type === 'leg-curl-seated' ? [-0.28, 0.02] : [-0.30, 0.06];
      pSeg(lever, [-0.28, 0, 0], [-0.28, armEnd[0], armEnd[1]], 0.022, PM.frame);
      pSeg(lever, [0.28, 0, 0], [0.28, armEnd[0], armEnd[1]], 0.022, PM.frame);
      pCyl(lever, 0.075, 0.56, 0, padPos[0], padPos[1], PM.pad, 'x');
    } else if (type === 'hack-squat') {
      pBox(g, 1.05, 0.06, 1.7, 0, 0.03, 0.05, PM.frame);
      pBox(g, 0.72, 0.05, 0.62, 0, 0.1, 0.48, PM.plate, -0.28); // foot plate
      for (const s of [-1, 1]) {
        pSeg(g, [s * 0.48, 0.15, 0.35], [s * 0.48, 1.95, -0.55], 0.03, PM.steel);
        pSeg(g, [s * 0.48, 0.05, -0.6], [s * 0.48, 1.95, -0.55], 0.035, PM.frame);
      }
      const sled = mover(0, 1.15, -0.18);
      pBox(sled, 0.52, 0.95, 0.09, 0, 0, 0, PM.pad, -0.46); // batch3: back pad top reclines back
      for (const s of [-1, 1]) {
        pBox(sled, 0.2, 0.09, 0.34, s * 0.2, 0.52, 0.1, PM.pad, -0.46);
        pCyl(sled, 0.19, 0.05, s * 0.58, 0.3, -0.05, PM.pad, 'x');
      }
    } else if (type === 'calf-seated') {
      pBox(g, 0.75, 0.05, 1.1, 0, 0.025, 0.05, PM.frame);
      pSeat(g, G.seatY ?? 0.5, G.seatZ ?? -0.2, G.seatW ?? 0.44, G.seatD ?? 0.42, G.seatH ?? 0.08);
      pBox(g, G.plateW ?? 0.55, G.plateH ?? 0.06, G.plateD ?? 0.3, 0, G.plateY ?? 0.09, G.plateZ ?? 0.38, PM.plate, G.platePitch ?? -0.2);
      pSeg(g, [0, 0.05, 0.55], [0, 0.62, 0.2], 0.03, PM.frame);
      const pad = mover(0, G.padBaseY ?? 0.7, G.padBaseZ ?? 0.12);
      pBox(pad, G.padW ?? 0.52, G.padH ?? 0.1, G.padD ?? 0.24, 0, 0, 0, PM.pad);
      for (const s of [-1, 1]) pCyl(pad, 0.16, 0.05, s * 0.36, 0.05, 0, PM.pad, 'x');
    } else if (type === 'calf-standing') {
      pBox(g, 0.9, 0.05, 0.85, 0, 0.025, 0, PM.frame);
      pBox(g, G.plateW ?? 0.55, G.plateH ?? 0.07, G.plateD ?? 0.32, 0, G.plateY ?? 0.1, G.plateZ ?? 0.05, PM.plate);
      for (const s of [-1, 1]) {
        pBox(g, 0.08, 1.85, 0.08, s * 0.42, 0.93, -0.3, PM.frame);
        pSeg(g, [s * (G.handleX ?? 0.42), G.handleY ?? 1.05, G.handleZ0 ?? -0.3],
          [s * (G.handleX ?? 0.42), G.handleY ?? 1.05, G.handleZ1 ?? 0.18], 0.018, PM.steel);
      }
      pStack(g, 0, -0.55, 1.1);
      const pads = mover(0, G.padBaseY ?? 1.52, G.padBaseZ ?? -0.05);
      for (const s of [-1, 1]) pBox(pads, G.padW ?? 0.2, G.padH ?? 0.09, G.padD ?? 0.36, s * (G.padX ?? 0.2), 0, 0, PM.pad);
      pBox(pads, 0.62, 0.07, 0.07, 0, 0.08, -0.2, PM.frame);
    } else if (type === 'abductor' || type === 'adductor') {
      const spread = cfg.spread || (type === 'abductor' ? 0.2 : 0.34);
      pBox(g, 0.95, 0.05, 1.0, 0, 0.025, 0, PM.frame);
      pSeat(g, G.seatY ?? 0.5, G.seatZ ?? -0.15, G.seatW ?? 0.44, G.seatD ?? 0.42, G.seatH ?? 0.08);
      pBackPad(g, G.backY ?? 0.92, G.backZ ?? -0.4, 0.62, 0, G.backSupBack ?? 0, G.backW ?? 0.44);
      pStack(g, 0, -0.68, 0.95);
      for (const s of [-1, 1]) {
        pSeg(g, [s * (G.handleX ?? 0.3), G.handleY ?? 0.68, G.handleZ0 ?? -0.25],
          [s * (G.handleX ?? 0.3), G.handleY ?? 0.68, G.handleZ1 ?? 0.15], G.handleR ?? 0.017, PM.steel);
        if (G.handleY !== undefined) pSeg(g, [s * (G.handleX ?? 0.3), G.handleY, G.handleZ0 ?? -0.25],
          [s * 0.3, 0.45, -0.3], 0.016, PM.frame);
        const pad = mover(s * spread, G.padBaseY ?? 0.48, G.padBaseZ ?? 0.1, [-1, 1, 1], [1, -s, 1]);
        pSeg(pad, [0, -0.42, -0.15], [0, 0, 0], 0.026, PM.frame);
        pBox(pad, G.padW ?? 0.08, G.padH ?? 0.42, G.padD ?? 0.3, s * (G.padOut ?? 0.1), G.padY ?? 0.08, G.padZ ?? 0.05, PM.pad);
      }
    } else if (type === 'kickback') {
      pBox(g, 0.85, 0.05, 1.15, 0, 0.025, 0.1, PM.frame);
      pBox(g, 0.5, 0.05, 0.5, 0, 0.05, 0.05, PM.plate);
      for (const s of [-1, 1]) {
        pBox(g, 0.08, 1.45, 0.08, s * 0.38, 0.73, 0.52, PM.frame);
        pSeg(g, [s * (G.handleX ?? 0.38), G.handleY ?? 1.28, G.handleZ0 ?? 0.52],
          [s * (G.handleX ?? 0.38), G.handleY ?? 1.28, G.handleZ1 ?? 0.12], 0.017, PM.steel);
      }
      pStack(g, 0, 0.78, 1.0);
      const lever = mover(0, G.leverY ?? 0.92, G.leverZ ?? 0.48);
      pSeg(lever, [0, 0, 0], [0, G.padY ?? -0.62, (G.padZ ?? -0.1) + 0.02], 0.028, PM.frame);
      pBox(lever, G.padW ?? 0.3, G.padH ?? 0.34, G.padD ?? 0.07, G.padX ?? 0, (G.padY ?? -0.68), G.padZ ?? -0.1, PM.pad, G.padPitch ?? 0);
    } else if (type === 'smith') {
      for (const s of [-1, 1]) {
        pCyl(g, 0.026, 2.3, s * 0.78, 1.15, 0, PM.steel, 'y');
        pBox(g, 0.09, 2.3, 0.09, s * 0.86, 1.15, -0.14, PM.frame);
        pBox(g, 0.12, 0.06, 1.0, s * 0.82, 0.03, 0, PM.frame);
        for (let y = 0.4; y < 2.1; y += 0.28) pBox(g, 0.05, 0.04, 0.14, s * 0.8, y, 0.02, PM.accent);
      }
      pBox(g, 1.8, 0.09, 0.09, 0, 2.32, -0.07, PM.frame);
      const bar = mover(0, cfg.barY || 1.45, 0);
      pCyl(bar, 0.021, 1.95, 0, 0, 0, PM.steel, 'x');
      for (const s of [-1, 1]) {
        pCyl(bar, 0.19, 0.05, s * 0.92, 0, 0, PM.pad, 'x');
        pBox(bar, 0.07, 0.12, 0.12, s * 0.78, 0, 0, PM.frame);
      }
    } else if (type === 'hip-thrust' || type === 'glute-bridge') {
      const benchY = G.benchY ?? (type === 'hip-thrust' ? 0.46 : 0.22);
      pBox(g, 1.0, 0.05, 1.7, 0, 0.025, 0, PM.frame);
      pBox(g, G.benchW ?? 0.55, G.benchH ?? 0.09, G.benchD ?? 0.55, 0, benchY, G.benchZ ?? -0.62, PM.pad, G.benchPitch ?? 0);
      pBox(g, 0.44, benchY, 0.07, 0, benchY / 2, G.benchZ ?? -0.62, PM.frame);
      pBox(g, 0.62, 0.05, 0.45, 0, 0.06, 0.55, PM.plate);
      for (const s of [-1, 1]) pSeg(g, [s * (G.postX ?? 0.48), 0.05, G.postZ ?? -0.15], [s * (G.postX ?? 0.48), G.postTopY ?? 0.5, G.postZ ?? -0.15], 0.03, PM.frame);
      const pad = mover(0, G.padBaseY ?? (benchY + 0.14), G.padBaseZ ?? -0.05);
      pCyl(pad, G.padR ?? 0.075, G.padLen ?? 0.72, 0, 0, 0, PM.pad, 'x');
      for (const s of [-1, 1]) pSeg(pad, [s * ((G.padLen ?? 0.72) / 2), 0, 0], [s * (G.postX ?? 0.48), -0.1, -0.1], 0.024, PM.frame);
    } else if (type === 'assisted-pull-up') {
      pBox(g, 1.35, 0.05, 0.95, 0, 0.025, 0, PM.frame);
      for (const s of [-1, 1]) pBox(g, 0.09, 2.35, 0.09, s * 0.62, 1.18, -0.18, PM.frame);
      pBox(g, 1.35, 0.08, 0.08, 0, 2.36, -0.18, PM.frame);
      pCyl(g, 0.018, 1.3, 0, 2.18, 0.02, PM.steel, 'x');
      for (const s of [-1, 1]) pSeg(g, [s * 0.62, 2.3, -0.18], [s * 0.45, 2.18, 0.02], 0.02, PM.frame);
      pStack(g, 0.85, -0.3, 1.15);
      const platform = mover(0, 0.38, 0.05);
      pBox(platform, 0.58, 0.06, 0.46, 0, 0, 0, PM.plate);
      pBox(platform, 0.5, 0.09, 0.3, 0, 0.08, 0, PM.pad);
      for (const s of [-1, 1]) pSeg(platform, [s * 0.29, 0, -0.15], [s * 0.62, 0.55, -0.2], 0.02, PM.frame);
    } else { // generic grounded frame fallback (unknown type never floats)
      pBox(g, 0.9, 0.05, 0.9, 0, 0.025, 0, PM.frame);
      for (const s of [-1, 1]) pBox(g, 0.08, 1.5, 0.08, s * 0.4, 0.75, -0.35, PM.frame);
      pSeat(g, 0.46, 0);
    }
    if (cfg.position) g.position.set(...cfg.position);
    if (cfg.rotationY) g.rotation.y = cfg.rotationY;
    if (cfg.scale) g.scale.setScalar(cfg.scale);
    const entry = { cfg, id: cfg.id || type, type, group: g, movers,
      kfOffset: null, kfRot: null };
    machineProps.push(entry);
    return g;
  }
  const _hp = new THREE.Vector3(), _hq = new THREE.Quaternion();
  function attachWorldPos(attach) {
    if (!rig || !attach) return null;
    const boneName = { leftHand: 'LeftHand', rightHand: 'RightHand',
      leftAnkle: 'LeftFoot', rightAnkle: 'RightFoot', hips: 'Hips',
      leftKnee: 'LeftLeg', rightKnee: 'RightLeg' }[attach];
    if (attach === 'leftThigh' || attach === 'rightThigh') {
      // Band above the knee: 62% of the way hip joint -> knee joint.
      const side = attach === 'leftThigh' ? 'Left' : 'Right';
      const hip = rig.bones.get(normName('mixamorig_' + side + 'UpLeg'));
      const knee = rig.bones.get(normName('mixamorig_' + side + 'Leg'));
      if (!hip || !knee) return null;
      modelRoot.updateMatrixWorld(true);
      return hip.getWorldPosition(new THREE.Vector3())
        .lerp(knee.getWorldPosition(new THREE.Vector3()), 0.62);
    }
    if (attach === 'bothHands') {
      const a = attachWorldPos('leftHand'), b = attachWorldPos('rightHand');
      return a && b ? a.add(b).multiplyScalar(0.5) : null;
    }
    if (attach === 'bothAnkles' || attach === 'bothKnees') {
      // Phase 7: band loop midpoint under both feet/knees (assisted pull-up).
      const side = attach === 'bothAnkles' ? 'Ankle' : 'Knee';
      const a = attachWorldPos('left' + side), b = attachWorldPos('right' + side);
      return a && b ? a.add(b).multiplyScalar(0.5) : null;
    }
    if (!boneName) return null;
    const bone = rig.bones.get(normName('mixamorig_' + boneName));
    if (!bone) return null;
    modelRoot.updateMatrixWorld(true);
    bone.getWorldPosition(_hp);
    const p = _hp.clone();
    if (boneName.endsWith('Hand')) {
      bone.getWorldQuaternion(_hq);
      const side = boneName.startsWith('Left') ? 'Left' : 'Right';
      const f = gripFor(side).fingerDir.clone().applyQuaternion(_hq).normalize();
      p.add(f.multiplyScalar(0.055)); // into the palm, like the dumbbell grip
    } else if (boneName.endsWith('Foot')) p.y += 0.08;
    return p;
  }
  /* ---- Phase 5 band loop (additive; no propData.bands = unchanged) ---- */
  function buildBand(cfg) {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ color: cfg.color || 0x00c9a7, roughness: 0.55 }));
    mesh.castShadow = true;
    const entry = { cfg, id: cfg.id || ('band' + bandProps.length), mesh,
      points: [new THREE.Vector3(), new THREE.Vector3()],
      center: new THREE.Vector3(), width: 0, lastA: null, lastB: null };
    bandProps.push(entry);
    if (cfg.anchor && cfg.anchorMount) {
      // Phase 7: rack/post the band is anchored to (face pull). Opt-in;
      // bands without anchorMount return the bare mesh exactly as before.
      const wrap = new THREE.Group(); wrap.add(mesh);
      const [ax, ay, az] = cfg.anchor;
      pBox(wrap, 0.09, ay, 0.09, ax, ay / 2, az, PM.frame);
      pBox(wrap, 0.5, 0.05, 0.5, ax, 0.025, az, PM.frame);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 12), PM.accent);
      knob.position.set(ax, ay, az); knob.castShadow = true; wrap.add(knob);
      return wrap;
    }
    return mesh;
  }
  function updateBand(e) {
    const cfg = e.cfg;
    // Phase 7: an "anchor" end resolves to the fixed cfg.anchor point
    // (rack/bar); every other attach name resolves exactly as before.
    const resolve = (name, point) =>
      (name === 'anchor' && cfg.anchor) ? new THREE.Vector3(...cfg.anchor)
        : (name && attachWorldPos(name)) ||
          (point && new THREE.Vector3(...point)) || null;
    const a = resolve(cfg.attach && cfg.attach[0], cfg.points && cfg.points[0]);
    const b = resolve(cfg.attach && cfg.attach[1], cfg.points && cfg.points[1]);
    if (!a || !b) { e.mesh.visible = false; return; }
    e.mesh.visible = true;
    e.points[0].copy(a); e.points[1].copy(b);
    e.center.copy(a).add(b).multiplyScalar(0.5);
    e.width = a.distanceTo(b);
    if (e.lastA && a.distanceTo(e.lastA) < 0.001 && b.distanceTo(e.lastB) < 0.001) return;
    e.lastA = a.clone(); e.lastB = b.clone();
    const dir = b.clone().sub(a);
    const half = Math.max(0.02, dir.length() / 2);
    dir.normalize();
    let side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
    if (side.lengthSq() < 0.01) side.set(0, 0, 1); else side.normalize();
    const pad = cfg.pad ?? 0.085;      // leg radius + clearance past each leg
    const radius = cfg.radius ?? 0.095; // front/back depth of the loop
    if (cfg.alignThigh && rig) {
      // Phase 5 hip-thrust-banded fix (2026-12-12 night): tilt the loop
      // plane perpendicular to the thigh direction instead of horizontal,
      // so the back segment follows the slanted thigh and clears the
      // glute/hip mass (was 14 mm band penetration into Hips). Opt-in per
      // band cfg; bands without alignThigh are unchanged.
      const boneW = n => { const b = rig.bones.get(normName('mixamorig_' + n));
        return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
      const lh = boneW('LeftUpLeg'), lk = boneW('LeftLeg');
      const rh = boneW('RightUpLeg'), rk = boneW('RightLeg');
      if (lh && lk && rh && rk) {
        const td = lk.sub(lh).add(rk.sub(rh)).normalize();
        let ax2 = new THREE.Vector3().crossVectors(td, dir).normalize();
        if (ax2.lengthSq() > 0.01) {
          if (ax2.dot(side) < 0) ax2.multiplyScalar(-1);
          side = ax2;
          e.center.addScaledVector(td, cfg.centerShift ?? 0);
        }
      }
    }
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2;
      pts.push(e.center.clone()
        .add(dir.clone().multiplyScalar(Math.cos(t) * (half + pad)))
        .add(side.clone().multiplyScalar(Math.sin(t) * radius)));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const geo = new THREE.TubeGeometry(curve, 48, cfg.thickness ?? 0.016, 8, true);
    e.mesh.geometry.dispose();
    e.mesh.geometry = geo;
  }
  function updateDynamicProps() {
    for (const c of cableProps) {
      const p = c.kfHandle || attachWorldPos(c.cfg.attach) || c.handlePos ||
        c.pulley.clone().add(new THREE.Vector3(0, -0.45, 0.35));
      c.current.copy(p);
      c.handleMesh.position.copy(p);
      const toPulley = c.pulley.clone().sub(p);
      if (c.kfDir && c.cfg.geom && c.cfg.geom.strapAxis) {
        // ankle-strap: kf dir = ring axis (shin direction), local Y along it
        const y = new THREE.Vector3(...c.kfDir).normalize();
        let x = new THREE.Vector3(1, 0, 0).addScaledVector(y, -y.x);
        if (x.lengthSq() < 0.01) x.set(0, 0, 1); x.normalize();
        const z = new THREE.Vector3().crossVectors(x, y).normalize();
        c.handleMesh.quaternion.setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(x, y, z));
      } else if (c.kfDir) c.handleMesh.quaternion.copy(barQuat(c.kfDir));
      else if (Math.abs(toPulley.clone().normalize().y) > 0.92)
        c.handleMesh.rotation.set(0, c.cfg.yaw || 0, 0);
      else c.handleMesh.lookAt(c.pulley);
      const dir = p.clone().sub(c.pulley), len = Math.max(0.02, dir.length());
      c.line.position.copy(c.pulley).add(p).multiplyScalar(0.5);
      c.line.scale.set(1, len, 1);
      c.line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      c.wheelGroup.lookAt(p);
    }
    for (const bd of bandProps) updateBand(bd);
    updateHangingWeight();
    updatePlate();
    updateBall();
    for (const mch of machineProps) {
      const off = mch.kfOffset || [0, 0, 0], rot = mch.kfRot || [0, 0, 0];
      for (const mv of mch.movers) {
        mv.obj.position.set(
          mv.basePos.x + off[0] * mv.mirrorOff[0],
          mv.basePos.y + off[1] * mv.mirrorOff[1],
          mv.basePos.z + off[2] * mv.mirrorOff[2]);
        mv.obj.rotation.set(
          mv.baseRot[0] + rot[0] * mv.mirrorRot[0],
          mv.baseRot[1] + rot[1] * mv.mirrorRot[1],
          mv.baseRot[2] + rot[2] * mv.mirrorRot[2]);
      }
    }
  }

  /* ---- Phase 6 bars / chair / hanging weight (additive; absent = unchanged) ---- */
  function buildExtraBar(cfg, dark) {
    const g = new THREE.Group();
    const dir = new THREE.Vector3(...(cfg.dir || [1, 0, 0])).normalize();
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.radius || 0.025, cfg.radius || 0.025, cfg.length || 0.7, 16), dark);
    bar.rotation.z = Math.PI / 2; bar.castShadow = true;
    g.add(bar);
    g.quaternion.copy(barQuat(cfg.dir || [1, 0, 0]));
    g.position.set(...cfg.center);
    const entry = { cfg, id: cfg.id || ('bar' + barProps.length), group: g };
    barProps.push(entry);
    // Posts are world-vertical (not bar-local), so they live outside g.
    const wrap = new THREE.Group(); wrap.add(g);
    for (const off of cfg.posts || []) {
      const px = cfg.center[0] + dir.x * off, pz = cfg.center[2] + dir.z * off;
      const h = cfg.center[1];
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 12), dark);
      post.position.set(px, h / 2, pz); post.castShadow = true;
      wrap.add(post);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.34), dark);
      foot.position.set(px, 0.02, pz); foot.castShadow = true;
      wrap.add(foot);
    }
    return wrap;
  }
  function buildChair(cfg, dark, boxMat) {
    const g = new THREE.Group();
    const seatH = cfg.seatHeight || 0.45;
    const [sw, sd] = cfg.seatSize || [0.46, 0.42];
    const backH = cfg.backHeight || 0.88;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.05, sd), boxMat);
    seat.position.set(0, seatH - 0.025, 0);
    seat.castShadow = true; seat.receiveShadow = true; g.add(seat);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, seatH - 0.05, 0.045), dark);
      leg.position.set(sx * (sw / 2 - 0.045), (seatH - 0.05) / 2, sz * (sd / 2 - 0.045));
      leg.castShadow = true; g.add(leg);
    }
    // Backrest behind local -Z: two posts + pad.
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, backH - seatH, 0.045), dark);
      post.position.set(sx * (sw / 2 - 0.045), seatH + (backH - seatH) / 2, -(sd / 2 - 0.045));
      post.castShadow = true; g.add(post);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(sw - 0.04, 0.3, 0.04), boxMat);
    back.position.set(0, backH - 0.17, -(sd / 2 - 0.045));
    back.castShadow = true; g.add(back);
    g.position.set(cfg.center[0], 0, cfg.center[2]);
    g.rotation.y = cfg.rotationY || 0;
    chairProp = { cfg, group: g };
    return g;
  }
  function buildHangingWeight(cfg, dark) {
    const g = new THREE.Group();
    const drop = cfg.drop || 0.45;
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, drop, 8), dark);
    chain.position.y = -drop / 2; chain.castShadow = true; g.add(chain);
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.plateRadius || 0.14, cfg.plateRadius || 0.14, 0.035, 28), dark);
    plate.rotation.x = Math.PI / 2; // disc faces forward, hangs between the legs
    plate.position.y = -drop; plate.castShadow = true; g.add(plate);
    hangingWeight = { cfg, group: g, drop };
    return g;
  }
  function updateHangingWeight() {
    if (!hangingWeight) return;
    const p = attachWorldPos(hangingWeight.cfg.attach || 'hips');
    if (!p) { hangingWeight.group.visible = false; return; }
    hangingWeight.group.visible = true;
    hangingWeight.group.position.copy(p);
  }

  /* ---- Phase 7 hand-held plate (additive; absent = unchanged) ---- */
  function buildPlate(cfg, dark) {
    const g = new THREE.Group();
    const r = cfg.radius || 0.19, t = cfg.thickness || 0.035;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, t, 36), dark);
    disc.rotation.x = Math.PI / 2; // disc faces local +Z
    disc.castShadow = true; disc.receiveShadow = true; g.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r - 0.012, 0.014, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.25 }));
    rim.castShadow = true; g.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, t + 0.012, 20),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.6 }));
    hub.rotation.x = Math.PI / 2; hub.castShadow = true; g.add(hub);
    plateProp = { cfg, group: g, radius: r };
    return g;
  }
  function updatePlate() {
    if (!plateProp) return;
    const p = attachWorldPos(plateProp.cfg.attach || 'bothHands');
    const l = attachWorldPos('leftHand'), r = attachWorldPos('rightHand');
    if (!p || !l || !r) { plateProp.group.visible = false; return; }
    plateProp.group.visible = true;
    plateProp.group.position.copy(p);
    // Grip diameter = hand-to-hand line; disc stays vertical, normal
    // horizontal (steering-wheel hold through a front raise). cfg.facing
    // flips the normal if the authored character faces -Z.
    const x = r.sub(l);
    if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
    let z = new THREE.Vector3().crossVectors(x, new THREE.Vector3(0, 1, 0));
    if (z.lengthSq() < 1e-6) z.set(0, 0, 1); z.normalize();
    if (plateProp.cfg.facing === -1) z.multiplyScalar(-1);
    const y = new THREE.Vector3().crossVectors(z, x).normalize();
    plateProp.group.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(x, y, z));
  }

  /* ---- Phase 8 ball (additive; absent = unchanged) ---- */
  function buildBall(cfg) {
    const r = cfg.radius || 0.14;
    const g = new THREE.Group();
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20),
      new THREE.MeshStandardMaterial({ color: cfg.color || 0x0e7490, roughness: 0.65 }));
    sphere.castShadow = true; sphere.receiveShadow = true; g.add(sphere);
    const seam = new THREE.Mesh(new THREE.TorusGeometry(r * 0.995, 0.004, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }));
    seam.rotation.x = Math.PI / 2; g.add(seam);
    ballProp = { cfg, group: g, radius: r };
    return g;
  }
  function updateBall() {
    if (!ballProp) return;
    const cfg = ballProp.cfg;
    let p = null;
    if (cfg.attach === 'handsKnees') {
      const h = attachWorldPos('bothHands'), k = attachWorldPos('bothKnees');
      p = h && k ? h.add(k).multiplyScalar(0.5) : null;
    } else p = attachWorldPos(cfg.attach || 'bothHands');
    if (!p) { ballProp.group.visible = false; return; }
    if (cfg.offset) p.add(new THREE.Vector3(...cfg.offset));
    ballProp.group.visible = true;
    ballProp.group.position.copy(p);
  }

  function buildProps(a) {
    while (propsGroup.children.length) propsGroup.remove(propsGroup.children[0]);
    barGroup = null;
    cableProps.length = 0; machineProps.length = 0; bandProps.length = 0;
    barProps.length = 0; chairProp = null; hangingWeight = null;
    plateProp = null; barShape = null; ballProp = null;
    const pd = (a && a.propData) || {};
    const dark = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.3 });
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    if (pd.bar) {
      barGroup = new THREE.Group();
      barShape = pd.bar.shape || null;
      if (pd.bar.shape === 'ez') {
        // Phase 7 EZ curl bar: wavy shaft (angled grip sections in plan
        // view), shorter than a straight bar. Keyframed bar.center/dir
        // drive it exactly like the straight bar.
        const L = pd.bar.length || 1.2, h = L / 2, bend = pd.bar.bend ?? 0.07;
        const pts = [[-h, 0], [-0.34, 0], [-0.24, bend], [-0.14, 0],
                     [0.14, 0], [0.24, bend], [0.34, 0], [h, 0]]
          .map(([x, z]) => [Math.max(-h, Math.min(h, x)), 0, z]);
        for (let i = 0; i + 1 < pts.length; i++)
          pSeg(barGroup, pts[i], pts[i + 1], pd.bar.radius || 0.02, dark);
      } else {
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(pd.bar.radius || 0.025, pd.bar.radius || 0.025, pd.bar.length || 1.3, 16), dark);
        bar.rotation.z = Math.PI / 2; bar.castShadow = true;
        barGroup.add(bar);
      }
      if (pd.bar.postX) {
        for (const x of pd.bar.postX) {
          const h = pd.bar.center[1];
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 12), dark);
          post.position.set(x - pd.bar.center[0], -h / 2, 0);
          post.castShadow = true;
          barGroup.add(post);
        }
      } else {
        // Plate positions along the bar (local X). Default both ends;
        // propData.bar.plateX overrides (e.g. landmine-press [0.72]:
        // single loaded plate at the grip end, anchor end bare, so the
        // bar can sit toward the anchor and the plate clears the chest).
        for (const x of (pd.bar.plateX ||
            (pd.bar.shape === 'ez' ? [-0.5, 0.5] : [-0.72, 0.72]))) {
          const pr = pd.bar.plateRadius || 0.19; // landmine uses 0.15
          const plate = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr, 0.04, 24), dark);
          plate.rotation.z = Math.PI / 2; plate.position.x = x; plate.castShadow = true;
          barGroup.add(plate);
        }
      }
      barGroup.position.set(...pd.bar.center);
      if (pd.bar.dir) {
        // Bar axis need not be world X (landmine pivot, suitcase
        // carry). Orient local +X along dir, posts kept downward.
        barGroup.quaternion.copy(barQuat(pd.bar.dir));
      }
      propsGroup.add(barGroup);
    }
    const boxList = pd.boxes || (pd.box ? [pd.box] : []);
    for (const b of boxList) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(...b.size), boxMat);
      box.position.set(...b.center);
      box.castShadow = true; box.receiveShadow = true;
      propsGroup.add(box);
    }
    if (pd.bench) {
      const bc = pd.bench.center || [0, 0.2, -0.55];
      const bs = pd.bench.size || [0.55, 0.4, 1.0];
      const pitch = pd.bench.pitch || 0;  // Phase 2 incline/decline bench
      const padY = (pd.bench.top || bs[1]) - 0.035;
      const bench = new THREE.Mesh(new THREE.BoxGeometry(bs[0], 0.07, bs[2]), boxMat);
      bench.position.set(bc[0], padY, bc[2]);
      bench.rotation.x = pitch;
      bench.castShadow = true; bench.receiveShadow = true;
      propsGroup.add(bench);
      for (const dz of [-bs[2] / 2 + 0.08, bs[2] / 2 - 0.08]) {
        const endY = Math.max(0.08, padY - Math.sin(pitch) * dz - 0.035);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(bs[0] - 0.1, endY, 0.06), dark);
        leg.position.set(bc[0], endY / 2, bc[2] + Math.cos(pitch) * dz);
        propsGroup.add(leg);
      }
    }
    if (pd.wall) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.2, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.95 }));
      wall.position.set(0, 1.1, pd.wall.planeZ - 0.04);
      wall.receiveShadow = true;
      propsGroup.add(wall);
    }
    for (const b of pd.bars || []) propsGroup.add(buildExtraBar(b, dark));
    if (pd.chair) propsGroup.add(buildChair(pd.chair, dark, boxMat));
    if (pd.hangingWeight) propsGroup.add(buildHangingWeight(pd.hangingWeight, dark));
    if (pd.plate) propsGroup.add(buildPlate(pd.plate, dark));
    if (pd.ball) propsGroup.add(buildBall(pd.ball));
    for (const c of pd.cables || []) propsGroup.add(buildCable(c));
    for (const bd of pd.bands || []) propsGroup.add(buildBand(bd));
    for (const mc of pd.machines || []) propsGroup.add(buildMachine(mc));
    updateDynamicProps();
  }

  // Keyframe driver: SQUAD quaternion splines + Catmull-Rom paths
  // between keyframes. Plain piecewise slerp/lerp over 3-5 sparse keys
  // creates a velocity-direction kink at every interior key, twice per
  // rep — on a phone that reads as trembling/shaking (Hunyuan squat
  // diagnosis 2026-12-11; user: "model kamp raha ha"). SQUAD through
  // the same keys (mirrored endpoints) removes the kink without
  // changing any authored pose.
  const _qa = new THREE.Quaternion();
  const _qb = new THREE.Quaternion();
  function depthOf(p) { return (1 - Math.cos(2 * Math.PI * p)) / 2; }
  function qLog(q) {
    const c = q.clone().normalize();
    if (c.w < 0) { c.x *= -1; c.y *= -1; c.z *= -1; c.w *= -1; }
    const s = Math.hypot(c.x, c.y, c.z);
    if (s < 1e-8) return new THREE.Vector3();
    return new THREE.Vector3(c.x, c.y, c.z).multiplyScalar(Math.acos(Math.min(1, c.w)) / s);
  }
  function qExp(v) {
    const th = v.length();
    if (th < 1e-8) return new THREE.Quaternion();
    const k = Math.sin(th) / th;
    return new THREE.Quaternion(v.x * k, v.y * k, v.z * k, Math.cos(th));
  }
  // Control quaternions for SQUAD through qs (one per key).
  function squadCtrl(qs) {
    const n = qs.length;
    const ext = [qs[0].clone().multiply(qs[1].clone().invert().multiply(qs[0])),
                 ...qs,
                 qs[n - 1].clone().multiply(qs[n - 2].clone().invert().multiply(qs[n - 1]))];
    const ctrl = [];
    for (let i = 1; i <= n; i++) {
      const inner = qLog(ext[i].clone().invert().multiply(ext[i + 1]))
        .add(qLog(ext[i].clone().invert().multiply(ext[i - 1])));
      ctrl.push(ext[i].clone().multiply(qExp(inner.multiplyScalar(-0.25))));
    }
    return ctrl;
  }
  function squadAt(qs, ctrl, i, f) {
    const a = qs[i].clone().slerp(qs[i + 1], f);
    const b = ctrl[i].clone().slerp(ctrl[i + 1], f);
    return a.slerp(b, 2 * f * (1 - f));
  }
  function catmullAt(pts, i, f) {
    const p1 = pts[i], p2 = pts[i + 1];
    const p0 = i > 0 ? pts[i - 1] : p1.clone().multiplyScalar(2).sub(p2);
    const p3 = i + 2 < pts.length ? pts[i + 2] : p2.clone().multiplyScalar(2).sub(p1);
    const f2 = f * f, f3 = f2 * f;
    return new THREE.Vector3(
      0.5 * ((2 * p1.x) + (-p0.x + p2.x) * f + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * f2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * f3),
      0.5 * ((2 * p1.y) + (-p0.y + p2.y) * f + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * f2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * f3),
      0.5 * ((2 * p1.z) + (-p0.z + p2.z) * f + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * f2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * f3));
  }
  function smoothCache() {
    if (anim._smooth) return anim._smooth;
    const kfs = anim.keyframes;
    const names = new Set();
    for (const kf of kfs) for (const n of Object.keys(kf.bones || {})) names.add(n);
    const bones = new Map();
    for (const name of names) {
      // Missing key = rest pose for that bone (viewer contract).
      const bone = rig.bones.get(normName(name));
      const rest = bone ? rig.restLocalQ.get(normName(name)) : new THREE.Quaternion();
      const qs = kfs.map(kf => kf.bones && kf.bones[name]
        ? new THREE.Quaternion(...kf.bones[name]).normalize() : rest.clone());
      // Hemisphere continuity so splines take the short way.
      for (let i = 1; i < qs.length; i++) {
        if (qs[i].dot(qs[i - 1]) < 0) { qs[i].x *= -1; qs[i].y *= -1; qs[i].z *= -1; qs[i].w *= -1; }
      }
      bones.set(name, { qs, ctrl: kfs.length > 2 ? squadCtrl(qs) : null });
    }
    let rootQ = null, rootP = null, hips = null, barC = null, barQ = null;
    if (kfs.every(kf => kf.root)) {
      const qs = kfs.map(kf => new THREE.Quaternion(...kf.root.q).normalize());
      for (let i = 1; i < qs.length; i++) {
        if (qs[i].dot(qs[i - 1]) < 0) { qs[i].x *= -1; qs[i].y *= -1; qs[i].z *= -1; qs[i].w *= -1; }
      }
      rootQ = { qs, ctrl: kfs.length > 2 ? squadCtrl(qs) : null };
      rootP = kfs.map(kf => new THREE.Vector3(...kf.root.p));
    }
    if (kfs.some(kf => kf.hips)) hips = kfs.map(kf => new THREE.Vector3(...(kf.hips || [0, 0, 0])));
    if (kfs.some(kf => kf.bar)) {
      barC = kfs.map(kf => new THREE.Vector3(...(kf.bar ? kf.bar.center : kfs.find(k => k.bar).bar.center)));
      const qs = kfs.map(kf => barQuat((kf.bar || kfs.find(k => k.bar).bar).dir || [1, 0, 0]));
      for (let i = 1; i < qs.length; i++) {
        if (qs[i].dot(qs[i - 1]) < 0) { qs[i].x *= -1; qs[i].y *= -1; qs[i].z *= -1; qs[i].w *= -1; }
      }
      barQ = { qs, ctrl: kfs.length > 2 ? squadCtrl(qs) : null };
    }
    const cableTracks = new Map(), machineTracks = new Map();
    for (const kf of kfs) {
      for (const [id, v] of Object.entries(kf.cables || {})) {
        if (!cableTracks.has(id)) cableTracks.set(id, { pts: [], dirs: [] });
        const tr = cableTracks.get(id);
        tr.pts.push(v && v.handle ? new THREE.Vector3(...v.handle) : null);
        tr.dirs.push(v && v.dir ? v.dir : null);
      }
      for (const [id, v] of Object.entries(kf.machines || {})) {
        if (!machineTracks.has(id)) machineTracks.set(id, { offs: [], rots: [] });
        const tr = machineTracks.get(id);
        tr.offs.push(new THREE.Vector3(...((v && v.offset) || [0, 0, 0])));
        tr.rots.push(new THREE.Vector3(...((v && v.rot) || [0, 0, 0])));
      }
    }
    // Fill gaps (keyframe without this cable) from the nearest authored key.
    for (const tr of cableTracks.values()) {
      const first = tr.pts.find(Boolean);
      let last = first;
      tr.pts = tr.pts.map(p => (p ? (last = p) : last));
      tr.pts = tr.pts.map(p => p || new THREE.Vector3());
    }
    for (const tr of machineTracks.values()) {
      while (tr.offs.length < kfs.length) { tr.offs.unshift(new THREE.Vector3()); tr.rots.unshift(new THREE.Vector3()); }
    }
    // Phase 4 floor dumbbell track (plank drag): kf.dumbbell.pos / rotY.
    let dbFloor = null;
    if (kfs.some(kf => kf.dumbbell)) {
      const first = kfs.find(kf => kf.dumbbell).dumbbell;
      dbFloor = { pts: kfs.map(kf => new THREE.Vector3(...((kf.dumbbell || first).pos || [0, 0.085, 0.35]))),
                  rotY: kfs.map(kf => (kf.dumbbell || first).rotY || 0) };
    }
    anim._smooth = { bones, rootQ, rootP, hips, barC, barQ, cableTracks, machineTracks, dbFloor };
    return anim._smooth;
  }
  function poseFromKeyframes(p) {
    const kfs = anim.keyframes;
    if (!kfs || kfs.length === 0) return;
    const d = anim.mode === 'sequence' ? p : depthOf(p);
    // keyframes are keyed by t in 0..1 across ONE rep (depth eased).
    let i = kfs.length - 2, f = 1;
    for (let j = 0; j < kfs.length - 1; j++) {
      if (d >= kfs[j].t && d <= kfs[j + 1].t) {
        i = j; f = (d - kfs[j].t) / Math.max(1e-6, kfs[j + 1].t - kfs[j].t);
        break;
      }
    }
    if (d <= kfs[0].t) { i = 0; f = 0; }
    const sm = smoothCache();
    const quatAt = (entry) => entry.ctrl
      ? squadAt(entry.qs, entry.ctrl, i, f)
      : entry.qs[i].clone().slerp(entry.qs[i + 1], f);
    // Reset to rest pose first, then apply the interpolated keyframe.
    for (const bone of rig.ordered) {
      bone.quaternion.copy(rig.restLocalQ.get(normName(bone.name)));
    }
    rig.hips.position.copy(rig.hipRestLocal);
    for (const [name, entry] of sm.bones) {
      const bone = rig.bones.get(normName(name));
      if (bone) bone.quaternion.copy(quatAt(entry));
    }
    if (sm.rootQ) {
      modelRoot.quaternion.copy(quatAt(sm.rootQ));
      modelRoot.position.copy(catmullAt(sm.rootP, i, f));
      const sa = kfs[i].root.s, sb = kfs[i + 1].root.s;
      modelRoot.scale.setScalar(sa + (sb - sa) * f);
    }
    if (sm.barC && barGroup) {
      barGroup.position.copy(catmullAt(sm.barC, i, f));
      barGroup.quaternion.copy(quatAt(sm.barQ));
    }
    for (const c of cableProps) {
      const tr = sm.cableTracks && sm.cableTracks.get(c.id);
      if (tr && tr.pts.length === kfs.length) {
        c.kfHandle = catmullAt(tr.pts, i, f);
        c.kfDir = tr.dirs[i] || tr.dirs[i + 1] || null;
      } else { c.kfHandle = null; c.kfDir = null; }
    }
    for (const mch of machineProps) {
      const tr = sm.machineTracks && sm.machineTracks.get(mch.id);
      if (tr && tr.offs.length === kfs.length) {
        mch.kfOffset = catmullAt(tr.offs, i, f).toArray();
        mch.kfRot = catmullAt(tr.rots, i, f).toArray();
      } else { mch.kfOffset = null; mch.kfRot = null; }
    }
    if (sm.dbFloor) {
      anim._dbFloorPos = catmullAt(sm.dbFloor.pts, i, f);
      anim._dbFloorRotY = sm.dbFloor.rotY[i] + (sm.dbFloor.rotY[i + 1] - sm.dbFloor.rotY[i]) * f;
    }
    if (sm.hips) {
      const h = catmullAt(sm.hips, i, f);
      // Keyframe hips offsets are in CM (viewer-README contract; every
      // converter writes hipsShiftCm). hipsParentLinearInv converts
      // armature METRES to hips-local cm, so cm must be scaled to metres
      // first — without the 0.01 the body was displaced 100x (pull-up
      // top landed ~32 m above the bar, squat ~30 m under the floor).
      rig.hips.position.add(h.multiplyScalar(0.01).applyMatrix3(rig.hipsParentLinearInv));
    }
  }
  function poseCurrent(p) {
    if (!rig) return;
    if (poseFn) { poseFn(rig, depthOf(p)); return; }
    if (animReady) poseFromKeyframes(p);
  }
  function applyRootFor(a) {
    const root = (a && a.root) || { mode: 'standing' };
    if (root.mode === 'baked') {
      benchGroup.visible = false;
      poseCurrent(0);
    } else if (root.mode === 'bench') {
      modelRoot.scale.setScalar(rig.displayScale);
      modelRoot.quaternion.setFromAxisAngle(rig.lateral, -Math.PI / 2);
      modelRoot.position.set(0, BENCH.posY, 0);
      benchGroup.visible = true;
    } else {
      modelRoot.scale.setScalar(rig.displayScale);
      modelRoot.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0),
        Math.atan2(-rig.fwd.x, rig.fwd.z));
      modelRoot.position.set(0, 0, 0);
      poseCurrent(0);
      modelRoot.updateMatrixWorld(true);
      skinned.computeBoundingBox();
      const bb = new THREE.Box3().copy(skinned.boundingBox).applyMatrix4(skinned.matrixWorld);
      const c = bb.getCenter(new THREE.Vector3());
      modelRoot.position.set(-c.x, 0 - bb.min.y, -c.z);
      benchGroup.visible = false;
    }
    const cam = (a && a.camera) || { pos: [1.5, 1.45, 2.9], target: [0, 0.92, 0] };
    controls.target.set(...cam.target);
    camera.position.set(...cam.pos).sub(controls.target)
      .multiplyScalar(0.89).add(controls.target);
    // Zoom range follows the authored framing: never clamp-jump on the
    // first wheel/pinch for far cameras, never dive inside the body.
    const camDist = camera.position.distanceTo(controls.target);
    controls.minDistance = Math.max(0.7, Math.min(1.2, camDist * 0.38));
    controls.maxDistance = Math.max(5.5, camDist * 1.7);
    controls.update();
    controls.saveState();
  }

  /* ---- Playback state + controls ---- */
  let phase = 0;
  let speed = 1;
  let reps = 0;
  let prevPhase = 0;
  let loopSeconds = (anim && anim.loop) || 3.0;
  const clock = new THREE.Clock();
  let rafId = 0;
  let destroyed = false;

  function setPlaying(next) {
    if (destroyed) return;
    if (!ready) wantPlaying = next; // e.g. Video tab pauses during load
    playing = next;
    if (playBtn) playBtn.innerHTML = playing ? '&#10074;&#10074; Pause' : '&#9654; Play';
    syncVoice(next); // explicit Play replays a finished clip from the start
  }
  if (playBtn) listen(playBtn, 'click', () => {
    if (!playing) enableSound(); // explicit Play tap = sound on
    setPlaying(!playing);
  });
  // Scrub slider: drag to seek the rep phase (% label follows). The
  // animation pauses WHILE scrubbing and resumes on release if it was
  // playing before the grab; a deliberately paused animation stays
  // paused. 'change' fires on release (pointer + keyboard), so a bare
  // programmatic 'input' (audit harnesses) still holds the pose.
  let scrubbing = false;
  let scrubWasPlaying = false;
  if (scrub) {
    listen(scrub, 'input', () => {
      if (!scrubbing) { scrubbing = true; scrubWasPlaying = playing; }
      phase = scrub.value / 1000;
      prevPhase = phase;
      if (playing) setPlaying(false); // voice pauses with the pose
      poseCurrent(phase);
      if (phaseLabel) phaseLabel.textContent = Math.round(phase * 100) + '%';
    });
    listen(scrub, 'change', () => {
      const resume = scrubbing && scrubWasPlaying;
      scrubbing = false; scrubWasPlaying = false;
      if (resume) setPlaying(true);
    });
  }
  function setSpeed(next, btnA, btnB) {
    speed = next;
    if (btnA) btnA.classList.add('active');
    if (btnB) btnB.classList.remove('active');
  }
  if (speed05 && speed10) {
    listen(speed05, 'click', () => setSpeed(0.5, speed05, speed10));
    listen(speed10, 'click', () => setSpeed(1, speed10, speed05));
  }
  if (resetBtn) listen(resetBtn, 'click', () => { controls.reset(); });
  listen(window, 'keydown', (e) => {
    if (e.code === 'Space' && !/INPUT|BUTTON/.test(document.activeElement.tagName)) {
      e.preventDefault();
      if (!playing) enableSound();
      setPlaying(!playing);
    }
  });

  function resize() {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  listen(window, 'resize', resize);
  /* Fullscreen (button in the controls row, wired by the shared
     fullscreen.js helper): entering/leaving must re-size the canvas
     and camera aspect without touching animation or voice. The
     helper fires gt-fullscreen-change + window resize; the
     ResizeObserver also catches the CSS-fallback layout, phone
     rotation, and the stage moving between slots (single-file). */
  const onFullscreenChange = () => {
    resize();
    requestAnimationFrame(resize);
    setTimeout(resize, 350);
  };
  listen(document, 'gt-fullscreen-change', onFullscreenChange);
  listen(document, 'fullscreenchange', onFullscreenChange);
  listen(document, 'webkitfullscreenchange', onFullscreenChange);
  listen(window, 'orientationchange', onFullscreenChange);
  let viewportRO = null;
  if ('ResizeObserver' in window) {
    viewportRO = new ResizeObserver(() => resize());
    viewportRO.observe(viewport);
  }
  resize();

  function tick() {
    if (destroyed) return;
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(clock.getDelta(), 0.05);
    // Pose-function exercises (dumbbell fly, bench press) have no
    // keyframes, so animReady is false for them — phase must still
    // advance or they freeze on the first pose (user phone bug
    // 2026-12-11: "dumbbell wali video chal hi nahi rahi").
    if (playing && rig && (animReady || poseFn)) {
      phase = (phase + (dt * speed) / loopSeconds) % 1;
      if (phase < prevPhase) {
        reps += 1;
        if (repCountEl) repCountEl.textContent = reps;
      }
      prevPhase = phase;
      if (scrub) scrub.value = String(Math.round(phase * 1000));
      if (phaseLabel) phaseLabel.textContent = Math.round(phase * 100) + '%';
    }
    if (rig) poseCurrent(phase);
    updateContactShadow();
    if (singleDb && rig && floorDb) {
      // Floor dumbbell: authored keyframe position only — never follows hands.
      if (anim && anim._dbFloorPos) singleDb.position.copy(anim._dbFloorPos);
      singleDb.rotation.set(0, (anim && anim._dbFloorRotY) || 0, 0);
    } else if (singleDb && rig) {
      modelRoot.updateMatrixWorld(true);
      const hl = new THREE.Vector3(), hr = new THREE.Vector3();
      rig.bones.get(normName('mixamorig_LeftHand')).getWorldPosition(hl);
      rig.bones.get(normName('mixamorig_RightHand')).getWorldPosition(hr);
      singleDb.position.copy(hl).add(hr).multiplyScalar(0.5);
      { // offset into the palms (wrist midpoint buried the handle in the hands)
        const q = new THREE.Quaternion();
        rig.bones.get(normName('mixamorig_LeftHand')).getWorldQuaternion(q);
        const f = gripFor('Left').fingerDir.clone().applyQuaternion(q).normalize();
        singleDb.position.add(f.multiplyScalar(0.055));
      }
      if (anim && anim.dumbbellMode === 'single-goblet') {
        singleDb.rotation.set(0, 0, Math.PI / 2);
        singleDb.position.y -= 0.05;
      } else {
        singleDb.rotation.set(0, 0, 0);
      }
    }
    updateDynamicProps();
    controls.update();
    renderer.render(scene, camera);
  }

  /* ---- Load animation data, then the model (both on demand only) ---- */
  async function loadAnimation() {
    if (!cfg.animationUrl) return null;
    try {
      const res = await fetch(cfg.animationUrl + '.b64', { cache: 'force-cache' });
      if (!res.ok) return null;
      const b64 = (await res.text()).trim();
      const bin = atob(b64); const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const data = JSON.parse(await new Response(stream).text());
      if (data.pose && data.pose.fn) {
        const mod = await import('./' + data.pose.module);
        poseFn = mod[data.pose.fn];
        if (typeof poseFn !== 'function') poseFn = null;
      }
      return data;
    } catch (e) {
      return null; // animation not ready yet — poster + in-progress state
    }
  }

  function finishSetup() {
    if (loading) loading.style.display = 'none';
    if (!animReady && !poseFn) {
      // Model loaded but no animation yet: show the poster state.
      voiceAudio.pause();
      showFallback('The 3D animation for this exercise is still being built. The video tab and the steps below already work — please check back soon.');
      return;
    }
    if (anim) {
      loopSeconds = anim.loop || 3.0;
      const props = anim.props || [];
      buildProps(anim);
      if (props.includes('dumbbells') && rig) attachGripDumbbells(anim.dumbbellMode);
      if (anim.hold && repCountEl && repCountEl.parentElement) {
        repCountEl.parentElement.style.display = 'none';
      }
    } else if (poseFn) {
      // Chest-engine exercises: bench press uses bench + dumbbells.
      attachGripDumbbells();
    }
    decorGroup.visible = false; // decor cluttered/clipped frame edges (recheck 2026-12-11) — clean scene
    applyRootFor(anim);
    if (voiceWanted && cfg.voiceUrl && voiceSrc !== cfg.voiceUrl) setVoiceSrc(cfg.voiceUrl);
    poseCurrent(0);
    ready = true;
    gatedControls.forEach((el) => { el.disabled = false; });
    // AUTO-PLAY: no Play tap needed after Load / shell open. Only an
    // explicit pause during load (Video tab) or prefers-reduced-motion
    // keeps it paused.
    setPlaying(wantPlaying !== null ? wantPlaying : !REDUCED);
    tick();
    if (pendingSwitch) { const next = pendingSwitch; pendingSwitch = null; setAnimation(next); }
  }

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loadAnimation().then((data) => {
    if (destroyed) return; // torn down while loading (navigation)
    anim = data;
    animReady = Boolean(data && data.keyframes && data.keyframes.length > 0);
    fetch(cfg.modelUrl + '.b64', { cache: 'force-cache' })
      .then(r => { if (!r.ok) throw new Error('model ' + r.status); return r.text(); })
      .then(async t => {
        const bin = atob(t.trim()); const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Response(stream).arrayBuffer();
      })
      .then(buf => { if (destroyed) return; loader.parse(buf, '', (gltf) => {
      try {
        const model = gltf.scene;
        modelRoot.add(model);
        skinned = null;
        model.traverse((o) => { if (o.isSkinnedMesh) skinned = o; });
        model.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            if (o.material && o.geometry.attributes.color) {
              o.material.vertexColors = true; o.material.needsUpdate = true;
            }
          }
        });
        if (!skinned || !skinned.skeleton) throw new Error('No skinned mesh / skeleton found in the GLB.');
        rig = buildRig(model, skinned);
        finishSetup();
      } catch (err) {
        showFallback('The 3D model could not be set up: ' + err.message);
      }
      }, (err) => {
        showFallback('The 3D model could not be loaded. Error: ' + (err && err.message ? err.message : err));
      }); })
      .catch(err => {
        showFallback('The 3D model could not be loaded. Error: ' + (err && err.message ? err.message : err));
      });
  });

  let pendingSwitch = null; // card tapped before the model finished loading
  let switchGen = 0;        // rapid switches: only the last one may apply
  async function setAnimation(next) {
    // next: {animationUrl, voiceUrl, exerciseName} — shell switching.
    if (!rig || !ready) { pendingSwitch = next; return true; }
    const gen = ++switchGen;
    voiceAudio.pause(); // old exercise voice stops NOW, not after the fetch
    cfg = { ...cfg, ...next };
    const data = await loadAnimation();
    if (gen !== switchGen) return false; // a newer switch superseded this one
    if (!data) { syncVoice(false); return false; }
    anim = data;
    animReady = Boolean(data.keyframes && data.keyframes.length > 0);
    if (!(data.pose && data.pose.fn)) poseFn = null;
    for (const db of attachedDbs) if (db.parent) db.parent.remove(db);
    attachedDbs.length = 0;
    if (singleDb) { scene.remove(singleDb); singleDb = null; }
    phase = 0; prevPhase = 0; reps = 0;
    scrubbing = false; scrubWasPlaying = false;
    if (scrub) scrub.value = '0';
    if (phaseLabel) phaseLabel.textContent = '0%';
    if (repCountEl) { repCountEl.textContent = '0'; if (repCountEl.parentElement) repCountEl.parentElement.style.display = ''; }
    loopSeconds = anim.loop || 3.0;
    const props = anim.props || [];
    buildProps(anim);
    if (props.includes('dumbbells')) attachGripDumbbells(anim.dumbbellMode);
    else if (poseFn) attachGripDumbbells();
    if (anim.hold && repCountEl && repCountEl.parentElement) repCountEl.parentElement.style.display = 'none';
    decorGroup.visible = false;
    applyRootFor(anim);
    if (voiceWanted) setVoiceSrc(cfg.voiceUrl || null); // swaps clip only after unmute
    poseCurrent(0);
    setPlaying(!REDUCED); // switched exercise auto-plays, voice follows
    return true;
  }
  /* Idempotent teardown: stop the loop, remove every listener this
     viewer added, dispose GPU resources and force-release the WebGL
     context so the next 3D page/tab can create one. Safe to call
     more than once and from pagehide. */
  let destroyDone = false;
  destroyViewer = () => {
    if (destroyDone) return;
    destroyDone = true;
    destroyed = true;
    playing = false;
    cancelAnimationFrame(rafId);
    listenerAbort.abort();
    if (viewportRO) viewportRO.disconnect();
    try { controls.dispose(); } catch (e) { /* already disposed */ }
    voiceAudio.pause();
    if (voiceAudio.src && voiceAudio.src.startsWith('blob:')) {
      URL.revokeObjectURL(voiceAudio.src);
    }
    voiceAudio.removeAttribute('src');
    try { voiceAudio.load(); } catch (e) { /* no src to reset */ }
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of mats) {
        for (const v of Object.values(m)) {
          if (v && v.isTexture) v.dispose();
        }
        m.dispose();
      }
      if (o.skeleton && o.skeleton.dispose) o.skeleton.dispose();
    });
    if (scene.background && scene.background.isTexture) scene.background.dispose();
    renderer.dispose();
    try { renderer.forceContextLoss(); } catch (e) { /* context already lost */ }
    renderer.domElement.remove();
    if (viewport && liveViewers.get(viewport) === api) liveViewers.delete(viewport);
  };
  const api = {
    setPlaying,
    setAnimation,
    getState: () => ({ phase, playing, reps, ready, voiceMuted,
      audioUnlocked, voicePaused: voiceAudio.paused,
      voiceReady: voiceAudio.readyState,
      fullscreen: Boolean(document.fullscreenElement ||
        document.webkitFullscreenElement ||
        document.querySelector('.gt-fs-fallback')) }),
    getPropState: () => ({
      dumbbell: { mode: floorDb ? 'floor' : (singleDb ? 'single' : (attachedDbs.length ? 'attached-' + attachedDbs.length : 'none')),
        pos: singleDb ? singleDb.position.toArray() : null },
      cables: cableProps.map(c => ({ id: c.id, pulley: c.pulley.toArray(),
        handle: c.current.toArray(), kf: Boolean(c.kfHandle) })),
      machines: machineProps.map(m => ({ id: m.id, type: m.type,
        offset: m.kfOffset, rot: m.kfRot, movers: m.movers.length })),
      bands: bandProps.map(b => ({ id: b.id, center: b.center.toArray(),
        width: b.width, points: b.points.map(p => p.toArray()) })),
      bars: barProps.map(b => ({ id: b.id, center: b.cfg.center,
        dir: b.cfg.dir || [1, 0, 0], length: b.cfg.length || 0.7,
        posts: (b.cfg.posts || []).length })),
      chair: chairProp ? { center: chairProp.cfg.center,
        seatHeight: chairProp.cfg.seatHeight || 0.45 } : null,
      hangingWeight: hangingWeight ? {
        pos: hangingWeight.group.position.toArray(),
        plateY: hangingWeight.group.position.y - hangingWeight.drop } : null,
      plate: plateProp ? { pos: plateProp.group.position.toArray(),
        radius: plateProp.radius } : null,
      bar: barGroup ? { shape: barShape } : null,
      ball: ballProp ? { pos: ballProp.group.position.toArray(),
        radius: ballProp.radius, attach: ballProp.cfg.attach || 'bothHands' } : null,
    }),
    pause() { setPlaying(false); },
    destroy() { destroyViewer(); },
  };
  if (viewport) liveViewers.set(viewport, api);
  return api;
}
