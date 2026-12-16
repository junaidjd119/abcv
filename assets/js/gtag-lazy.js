// GA4 lazy loader (Section E speed fix, 2026-12-16).
// Pehle gtag.js (~184 KB gzip) har page par head mein async load hota tha aur
// LCP ke saath bandwidth/CPU ke liye compete karta tha. Ab dataLayer queue
// foran ban jati hai (config + koi bhi gtag() call queue mein rehta hai),
// asal gtag.js pehli interaction par ya load ke baad idle time mein aata hai
// (zyada se zyada ~4 s baad). Pageview queue se hi bhejta hai jab script aaye.
(function () {
  'use strict';
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  if (!window.gtag) window.gtag = gtag;
  gtag('js', new Date());
  gtag('config', 'G-J3YYRQ301T');
  var loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=G-J3YYRQ301T';
    document.head.appendChild(s);
  }
  ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(function (e) {
    window.addEventListener(e, load, { once: true, passive: true });
  });
  function idle() {
    if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 4000 });
    else setTimeout(load, 2500);
  }
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
})();
