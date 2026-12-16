/* GymTranning calculator accent + visualization — presentation only.
   1) Sets body[data-gt-cat] from the page slug so the shared CSS gives
      each calculator category its own colour identity.
   2) Injects the pure-CSS 3D orb into the page header (pauses off-screen).
   3) Result visualization, with honest scales only:
      - a percentage result gets a 0-100 ring gauge,
      - sibling result/metric cards get relative bars (largest = full),
      - BMI/eGFR get a marker on their labelled clinical scale;
      - other values get no bar (no invented scale).
      It never reads or writes form values and never changes result text.
   4) Gentle scroll-reveal for cards (skipped for reduced motion). */
(function () {
  'use strict';
  var CATS = {
    weight: ['bmi-calculator','bodyfat-calculator','caloriecalculator','ideal-weight-calculator','tdee-calculator','weight-metabolic-calculators'],
    nutrition: ['macro-calculator','nutrition-calculator','protein-calculator','water-intake-calculator'],
    heart: ['blood-pressure-calculator','cardiovascular-risk-calculator','heart-calculators','heart-rate-zones','max-heart-rate','mean-arterial-pressure-calculator','pulse-pressure-calculator','resting-heart-rate'],
    diabetes: ['blood-sugar-converter','diabetes-calculators','diabetes-nutrition','diabetes-risk-calculator','hba1c-calculator'],
    cholesterol: ['cholesterol-calculators','cholesterol-unit-converter','ldl-calculator','ldl-hdl-ratio-calculator','non-hdl-calculator','total-hdl-ratio-calculator'],
    kidney: ['creatinine-clearance-calculator','creatinine-unit-converter','egfr-calculator','kidney-calculators'],
    liver: ['ast-alt-ratio-calculator','fib4-calculator','liver-calculators','liver-unit-converter'],
    anemia: ['anemia-nutrition-calculators','hematocrit-converter','hemoglobin-converter','iron-intake-calculator'],
    pregnancy: ['gestational-age-calculator','pre-pregnancy-bmi-calculator','pregnancy-calculators','pregnancy-calorie-calculator','pregnancy-calorie-needs-trimester','pregnancy-due-date-calculator','pregnancy-weight-gain-calculator','trimester-calculator'],
    cancer: ['breast-cancer-risk','cancer-risk-calculators','cancer-risk-factors','colorectal-cancer-risk','lung-cancer-risk','skin-cancer-risk']
  };
  /* slug from the path (clone/live) or from the hash route
     (#/page/<slug>) in the single-file build, where pathname is
     the one big file — without this every calculator fell back to
     the default teal and BMI/eGFR lost their labelled scales. */
  var slug = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
  var hashSlug = (location.hash.match(/#\/page\/([\w-]+)/) || [])[1];
  if (hashSlug) slug = hashSlug;
  for (var cat in CATS) {
    if (CATS[cat].indexOf(slug) !== -1) { document.body.dataset.gtCat = cat; break; }
  }
  if (!document.body.dataset.gtCat) document.body.dataset.gtCat = 'health';

  function initOrb() {
    var header = document.querySelector('.calculator-header, .section-header, .hero-section');
    if (!header || header.querySelector('.gt-calc-accent')) return;
    var accent = document.createElement('div');
    accent.className = 'gt-calc-accent';
    accent.setAttribute('aria-hidden', 'true');
    accent.innerHTML = '<span class="ring"></span><span class="ring r2"></span><span class="orb"></span>';
    header.appendChild(accent);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { accent.classList.toggle('paused', !e.isIntersecting); });
      }).observe(accent);
    }
    document.addEventListener('visibilitychange', function () {
      accent.classList.toggle('paused', document.hidden);
    });
  }

  /* ---------- result visualization ---------- */
  var RESULT_SEL = '.result-box,.result-section,.results,.result-display,.hba1c-result,.conversion-result';
  var VALUE_SEL = '.result-score,.result-value,.conversion-value,.hba1c-value';
  function numOf(text) {
    var m = String(text || '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) : NaN;
  }
  function isShown(el) {
    return el && getComputedStyle(el).display !== 'none' && el.offsetParent !== null || (el && el.classList.contains('active'));
  }
  function addCardBars(container) {
    var cards = container.querySelectorAll('.result-card,.metric-card,.macro-card,.macro-grid>div,.result-grid>div,.metric-grid>div');
    if (cards.length < 2) return;
    var vals = [], units = [];
    cards.forEach(function (c) {
      var v = c.querySelector('.value,.macro-value,strong') || c;
      vals.push(Math.abs(numOf(v.textContent)));
      var um = String(v.textContent).match(/[\d,.]+\s*([a-zA-Z%µ/]+)/);
      units.push(um ? um[1].toLowerCase() : '');
    });
    /* only compare like with like: every card must share one unit */
    if (!units[0] || units.some(function (u) { return u !== units[0]; })) return;
    var max = Math.max.apply(null, vals.filter(isFinite));
    if (!isFinite(max) || max <= 0) return;
    cards.forEach(function (c, i) {
      var bar = c.querySelector('.gt-cardbar');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'gt-cardbar'; bar.setAttribute('aria-hidden', 'true');
        bar.innerHTML = '<i></i>'; c.appendChild(bar);
      }
      var pct = isFinite(vals[i]) ? Math.max(3, Math.round(vals[i] / max * 100)) : 0;
      if (bar.dataset.pct === String(pct)) return;
      bar.dataset.pct = String(pct);
      requestAnimationFrame(function () { bar.firstChild.style.width = pct + '%'; });
    });
  }
  function addMainViz(container) {
    var valueEl = container.querySelector(VALUE_SEL);
    if (!valueEl) return;
    var raw = valueEl.textContent.trim();
    var val = numOf(raw);
    if (!isFinite(val) || raw === '—' || raw === '-') return;
    if (container.dataset.gtVizVal === raw) return;
    container.dataset.gtVizVal = raw;
    var viz = container.querySelector('.gt-viz2');
    if (!viz) {
      viz = document.createElement('div');
      viz.className = 'gt-viz2'; viz.setAttribute('aria-hidden', 'true');
      container.appendChild(viz);
    }
    /* Honest scales only (v5): a % result gets a 0-100 ring with the
       value in the centre; BMI and eGFR get a marker on their labelled
       clinical scale; anything else gets NO bar — a full-width bar with
       no scale (the old behaviour) implied a maximum that does not exist. */
    var SCALES = {
      'bmi-calculator': { min: 14, max: 40, ticks: [18.5, 23, 25, 30], label: 'BMI scale (14–40)' },
      'pre-pregnancy-bmi-calculator': { min: 14, max: 40, ticks: [18.5, 25, 30], label: 'BMI scale (14–40)' },
      'egfr-calculator': { min: 0, max: 120, ticks: [15, 30, 45, 60, 90], label: 'eGFR scale (0–120 mL/min/1.73m²)' }
    };
    if (val >= 0 && val <= 100 && (/%/.test(raw) || /%/.test((valueEl.nextElementSibling || {}).textContent || ''))) {
      var pct = Math.max(0, Math.min(100, val));
      var circ = 2 * Math.PI * 62;
      viz.innerHTML = '<div class="gt-viz2-label">Result gauge — ' + raw + ' of 100%</div>' +
        '<div class="gt-ring-wrap"><svg viewBox="0 0 150 150"><circle class="gt-ring-bg" cx="75" cy="75" r="62"></circle>' +
        '<circle class="gt-ring-fg" cx="75" cy="75" r="62" stroke-dasharray="' + circ.toFixed(1) +
        '" stroke-dashoffset="' + circ.toFixed(1) + '"></circle></svg>' +
        '<div class="gt-ring-val">' + raw + '</div></div>';
      var fg = viz.querySelector('.gt-ring-fg');
      requestAnimationFrame(function () {
        fg.style.strokeDashoffset = (circ * (1 - pct / 100)).toFixed(1);
      });
    } else if (SCALES[slug]) {
      var sc = SCALES[slug];
      var pos = Math.max(0, Math.min(100, (val - sc.min) / (sc.max - sc.min) * 100));
      var ticks = sc.ticks.map(function (t) {
        return '<span style="left:' + ((t - sc.min) / (sc.max - sc.min) * 100).toFixed(1) + '%">' + t + '</span>';
      }).join('');
      viz.innerHTML = '<div class="gt-viz2-label">' + sc.label + '</div>' +
        '<div class="gt-scale' + (slug === 'egfr-calculator' ? ' gt-scale-rev' : '') + '"><div class="gt-marker" style="left:0%"></div></div>' +
        '<div class="gt-scale-ticks">' + ticks + '</div>';
      var marker = viz.querySelector('.gt-marker');
      requestAnimationFrame(function () { marker.style.left = pos.toFixed(1) + '%'; });
    } else {
      viz.innerHTML = '';
    }
  }
  function watchResults() {
    document.querySelectorAll(RESULT_SEL).forEach(function (el) {
      var update = function () {
        if (!isShown(el)) return;
        addMainViz(el); addCardBars(el);
      };
      new MutationObserver(update).observe(el,
        { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
      update();
    });
  }

  /* ---------- scroll reveal ---------- */
  function initReveal() {
    if (!('IntersectionObserver' in window)) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var els = document.querySelectorAll(
      '.educational-section,.calculator-info,.reference-ranges,.category-card,.related-calc-card,.faq-item');
    if (!els.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('gt-in2'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -4% 0px' });
    els.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top > innerHeight * 0.92) { el.classList.add('gt-reveal2'); io.observe(el); }
    });
  }

  /* hub filter: long card grids get a live search (presentation only) */
  function initHubFilter() {
    var grid = document.querySelector('.category-grid,.calculator-grid');
    if (!grid) return;
    var cards = document.querySelectorAll('.category-card,.related-calc-card');
    if (cards.length < 8 || document.querySelector('.gt-hub-filter')) return;
    var wrap = document.createElement('div');
    wrap.className = 'gt-hub-filter';
    wrap.innerHTML = '<input type="search" placeholder="Search calculators… e.g. BMI, kidney, pregnancy" ' +
      'aria-label="Search calculators"><div class="gt-hub-count" aria-live="polite"></div>';
    grid.parentNode.insertBefore(wrap, grid);
    var input = wrap.querySelector('input'), count = wrap.querySelector('.gt-hub-count');
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase(), shown = 0;
      cards.forEach(function (c) {
        var hit = !q || c.textContent.toLowerCase().indexOf(q) !== -1;
        c.classList.toggle('gt-hidden', !hit);
        if (hit) shown++;
      });
      count.textContent = q ? shown + ' of ' + cards.length + ' tools match' : '';
    });
  }

  /* Shared validation + stale-result guard (assets/js/validation.js) was
     never loaded on multipage calculator pages, so invalid input left the
     previous result standing with no warning. Load it here — this file is
     the one script every calculator page already includes. */
  function loadValidation() {
    if (window.__gt4 || document.querySelector('script[src$="validation.js"]')) return;
    var s = document.createElement('script');
    s.src = 'assets/js/validation.js';
    s.defer = true;
    document.head.appendChild(s);
  }

  function init() { initOrb(); watchResults(); initReveal(); initHubFilter(); loadValidation(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
