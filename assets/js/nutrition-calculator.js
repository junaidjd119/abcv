
  /* GA4 deferred: the inline gtag() stub below still queues
     page_view + consent into window.dataLayer at parse time; this loader
     fetches gtag.js only after the page has loaded (or 3 s after parse,
     whichever is first) so the 183 KB download no longer competes with
     render-critical resources. Analytics ID unchanged. */
  (function () {
    var done = false;
    function loadGtag() {
      if (done) return;
      done = true;
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=G-J3YYRQ301T';
      document.head.appendChild(s);
    }
    window.addEventListener('load', loadGtag);
    setTimeout(loadGtag, 3000);
  })();

;

        window.dataLayer = window.dataLayer || [];
        function gtag() { dataLayer.push(arguments); }
        gtag('js', new Date());
        gtag('consent', 'default', { 'ad_storage': 'denied', 'analytics_storage': 'denied', 'wait_for_update': 500 });
        gtag('config', 'G-J3YYRQ301T');
        let consent = null;
        try { consent = localStorage.getItem('cookieConsent'); } catch (e) { /* private mode */ }
        if (consent === 'accepted') { gtag('consent', 'update', { 'ad_storage': 'granted', 'analytics_storage': 'granted' }); }
    
;

document.addEventListener('DOMContentLoaded',function(){
    const form=document.getElementById('nutForm'),result=document.getElementById('nutResult'),cal=document.getElementById('calories'),prot=document.getElementById('protein'),carb=document.getElementById('carbs'),fat=document.getElementById('fat'),fib=document.getElementById('fiber'),wat=document.getElementById('water');
    form.addEventListener('submit',function(e){e.preventDefault();const sex=document.getElementById('nutSex').value,age=parseInt(document.getElementById('nutAge').value),weight=parseFloat(document.getElementById('nutWeight').value),height=parseFloat(document.getElementById('nutHeight').value),act=parseFloat(document.getElementById('nutActivity').value);if(isNaN(age)||isNaN(weight)||isNaN(height)||isNaN(act)){result.classList.remove('active');return}const bmr=sex==='male'?10*weight+6.25*height-5*age+5:10*weight+6.25*height-5*age-161;const tdee=bmr*act;const p=weight*1.8;const f=tdee*0.25/9;const c=(tdee-p*4-f*9)/4;const fb=weight*0.5;const w=weight*0.035;cal.textContent=Math.round(tdee);prot.textContent=Math.round(p);carb.textContent=Math.round(c);fat.textContent=Math.round(f);fib.textContent=Math.round(fb);wat.textContent=w.toFixed(1);result.classList.add('active')});
    form.querySelector('.reset-btn').addEventListener('click',()=>{form.reset();result.classList.remove('active')});
});

;

/* GymTranning Nutrition v4 — interactive macro plate (no deps, no network).
   Updates donut chart, bars, grams and the CSS-3D plate from goal presets
   + calorie slider. Pointer tilt only on hover-capable, motion-ok devices. */
(function () {
  "use strict";
  var widget = document.querySelector(".nv-widget");
  if (!widget || widget.dataset.nvReady) return;
  widget.dataset.nvReady = "1";
  var range = widget.querySelector("#nv-kcal-range");
  var presets = Array.prototype.slice.call(widget.querySelectorAll(".nv-preset"));
  var plate = widget.querySelector('[data-nv="plate"]');
  var plateWrap = widget.querySelector('[data-nv="plate-wrap"]');
  var CIRC = 2 * Math.PI * 78; /* donut r=78 */
  var split = { p: 25, c: 45, f: 30 };
  function el(name) { return widget.querySelector('[data-nv="' + name + '"]'); }
  function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
  function render() {
    var kcal = parseInt(range.value, 10) || 2000;
    var grams = { p: kcal * split.p / 100 / 4, c: kcal * split.c / 100 / 4, f: kcal * split.f / 100 / 9 };
    el("kcal").textContent = fmt(kcal);
    el("kcal-center").textContent = fmt(kcal);
    var offset = 0;
    ["p", "c", "f"].forEach(function (k) {
      var pct = split[k];
      el("g-" + k).textContent = fmt(grams[k]) + " g";
      el("pct-" + k).textContent = pct + "%";
      el("bar-" + k).style.width = pct + "%";
      var seg = el("seg-" + k), len = Math.max(0, CIRC * pct / 100 - 3);
      seg.style.strokeDasharray = len + " " + (CIRC - len);
      seg.style.strokeDashoffset = String(-offset);
      offset += CIRC * pct / 100;
    });
    plate.style.setProperty("--nv-p", split.p + "%");
    plate.style.setProperty("--nv-c", split.c + "%");
    range.setAttribute("aria-valuetext", fmt(kcal) + " kilocalories per day, protein " +
      fmt(grams.p) + " grams, carbs " + fmt(grams.c) + " grams, fat " + fmt(grams.f) + " grams");
  }
  presets.forEach(function (btn) {
    btn.addEventListener("click", function () {
      presets.forEach(function (b) { b.setAttribute("aria-pressed", b === btn ? "true" : "false"); });
      split = { p: +btn.dataset.p, c: +btn.dataset.c, f: +btn.dataset.f };
      render();
    });
  });
  range.addEventListener("input", render);
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!reduced && canHover && plateWrap) {
    var stage = widget.querySelector(".nv-stage");
    stage.addEventListener("pointermove", function (e) {
      var r = stage.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      plateWrap.style.setProperty("--nv-ry", (px * 16).toFixed(2) + "deg");
      plateWrap.style.setProperty("--nv-rx", (-py * 10).toFixed(2) + "deg");
    });
    stage.addEventListener("pointerleave", function () {
      plateWrap.style.setProperty("--nv-ry", "0deg");
      plateWrap.style.setProperty("--nv-rx", "0deg");
    });
  }
  render();
})();


;
/* GymTranning calculator tools — Print / Save / Share for calculator results.
 *
 * Shared by every individual calculator page (wired with one line:
 *   <script defer src="js/calc-tools.js"></script>
 * placed right after the layout.js script tag).
 *
 * How it works (no per-page knowledge):
 * - Finds every result container on the page. All calculator templates use
 *   one of these classes and hide the container with `display: none` until
 *   the user calculates (shown via an `.active` class or inline
 *   `style.display = 'block'`):
 *     .result-box, .result-section, .results, .hba1c-result, .result-display
 * - Appends a small Print / Save / Share toolbar to each container. The
 *   buttons stay disabled until that container is actually showing a result.
 * - Print: marks only that container for printing and calls window.print().
 *   A print stylesheet injected by this file hides everything else.
 * - Save: stores the result text in localStorage (per page + container) and
 *   shows a "Saved ..." note with a Clear button. Nothing leaves the device.
 * - Share: Web Share API when available, otherwise copies the result text
 *   + page URL to the clipboard.
 * - Touches nothing else: no result IDs, no calculator logic, no globals
 *   (IIFE). Safe no-op on pages without a result container.
 */
(function () {
    'use strict';

    var SELECTOR = '.result-box, .result-section, .results, .hba1c-result, .result-display';
    var STORAGE_PREFIX = 'gymtranning-calc-save:';
    var SHARE_TEXT_LIMIT = 1500;

    /* ---------- small helpers ---------- */

    function $(selector, root) {
        return (root || document).querySelectorAll(selector);
    }

    function pageSlug() {
        return (window.location.pathname || 'calculator')
            .replace(/[^a-z0-9]+/gi, '-')
            .replace(/^-+|-+$/g, '') || 'calculator';
    }

    function toast(message) {
        var existing = document.querySelector('.calc-tools-toast');
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        var el = document.createElement('div');
        el.className = 'calc-tools-toast';
        el.setAttribute('role', 'status');
        el.textContent = message;
        document.body.appendChild(el);
        window.setTimeout(function () {
            if (el.parentNode) el.parentNode.removeChild(el);
        }, 3200);
    }

    /* Plain-text of a result container, excluding this toolbar and the
       saved-note (both live inside the container). */
    function resultText(container) {
        var parts = [];
        walk(container);
        function walk(node) {
            if (node.nodeType === 3) {
                parts.push(node.nodeValue);
                return;
            }
            if (node.nodeType !== 1) return;
            var cls = node.classList;
            if (cls && (cls.contains('calc-tools') || cls.contains('calc-tools-saved'))) return;
            var tag = node.tagName;
            if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return;
            var kids = node.childNodes;
            for (var i = 0; i < kids.length; i++) walk(kids[i]);
            if (tag === 'DIV' || tag === 'P' || tag === 'LI' || tag === 'TR' ||
                tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'SECTION') {
                parts.push('\n');
            }
        }
        return parts.join('')
            .replace(/[ \t\u00a0]+/g, ' ')
            .replace(/\n\s*\n+/g, '\n')
            .replace(/^\s+|\s+$/g, '');
    }

    /* A container counts as "has a result" when it is rendered (not
       display:none) and holds more than a bare placeholder dash. */
    function isResultReady(container) {
        var display = '';
        try {
            display = window.getComputedStyle(container).display;
        } catch (e) {
            display = container.style ? container.style.display : '';
        }
        if (display === 'none') return false;
        var text = resultText(container).replace(/[\u2014\u2013-]/g, '').replace(/\s+/g, '');
        return text.length > 0;
    }

    function storageKey(container, index) {
        return STORAGE_PREFIX + pageSlug() + ':' + (container.id || ('result-' + index));
    }

    function loadSaved(key) {
        try {
            var raw = window.localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    }

    function storeSaved(key, data) {
        try {
            window.localStorage.setItem(key, JSON.stringify(data));
            return true;
        } catch (e) {
            return false;
        }
    }

    function clearSaved(key) {
        try {
            window.localStorage.removeItem(key);
        } catch (e) { /* storage unavailable: nothing to clear */ }
    }

    /* ---------- actions ---------- */

    function printResult(container) {
        if (!isResultReady(container)) {
            toast('Calculate your result first.');
            return;
        }
        container.classList.add('calc-tools-print');
        var done = false;
        function cleanup() {
            if (done) return;
            done = true;
            container.classList.remove('calc-tools-print');
            window.removeEventListener('afterprint', cleanup);
        }
        window.addEventListener('afterprint', cleanup);
        window.print();
        window.setTimeout(cleanup, 1500);
    }

    function saveResult(container, key, noteEl) {
        if (!isResultReady(container)) {
            toast('Calculate your result first.');
            return;
        }
        var text = resultText(container);
        var ok = storeSaved(key, {
            title: document.title,
            text: text,
            url: window.location.href,
            savedAt: new Date().toISOString()
        });
        if (!ok) {
            toast('Could not save — browser storage is unavailable.');
            return;
        }
        renderSavedNote(container, key, noteEl);
        toast('Result saved on this device.');
    }

    function shareResult(container) {
        if (!isResultReady(container)) {
            toast('Calculate your result first.');
            return;
        }
        var text = resultText(container);
        if (text.length > SHARE_TEXT_LIMIT) text = text.slice(0, SHARE_TEXT_LIMIT) + '…';
        var shareText = document.title + '\n' + text + '\n' + window.location.href;
        var shareData = { title: document.title, text: shareText, url: window.location.href };

        if (navigator.share) {
            navigator.share(shareData).catch(function (err) {
                if (err && err.name === 'AbortError') return; /* user cancelled */
                copyToClipboard(shareText);
            });
            return;
        }
        copyToClipboard(shareText);
    }

    function copyToClipboard(text) {
        function fallback() {
            try {
                var ta = document.createElement('textarea');
                ta.value = text;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                document.body.removeChild(ta);
                toast('Result + link copied to clipboard.');
            } catch (e) {
                toast('Copy not supported in this browser.');
            }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () {
                toast('Result + link copied to clipboard.');
            }, fallback);
        } else {
            fallback();
        }
    }

    /* ---------- saved-note ---------- */

    function renderSavedNote(container, key, noteEl) {
        var saved = loadSaved(key);
        if (!saved) {
            noteEl.setAttribute('hidden', '');
            noteEl.textContent = '';
            return;
        }
        var date = saved.savedAt ? new Date(saved.savedAt) : null;
        var when = (date && !isNaN(date.getTime())) ? date.toLocaleString() : 'earlier';
        var snippet = (saved.text || '').replace(/\s+/g, ' ').trim();
        if (snippet.length > 120) snippet = snippet.slice(0, 120) + '…';
        noteEl.textContent = '';
        var label = document.createElement('span');
        label.textContent = 'Saved ' + when + ': ' + snippet + ' ';
        var clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'calc-tools-clear';
        clearBtn.textContent = 'Clear saved result';
        clearBtn.addEventListener('click', function () {
            clearSaved(key);
            renderSavedNote(container, key, noteEl);
        });
        noteEl.appendChild(label);
        noteEl.appendChild(clearBtn);
        noteEl.removeAttribute('hidden');
    }

    /* ---------- wiring ---------- */

    function injectStyles() {
        if (document.getElementById('calc-tools-style')) return;
        var style = document.createElement('style');
        style.id = 'calc-tools-style';
        style.textContent = [
            '.calc-tools{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}',
            '.calc-tools-btn{appearance:none;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;font-size:.9rem;font-weight:600;padding:.45rem .9rem;border-radius:999px;cursor:pointer}',
            '.calc-tools-btn:hover:not(:disabled){opacity:.75}',
            '.calc-tools-btn:disabled{opacity:.45;cursor:not-allowed}',
            '.calc-tools-saved{font-size:.85rem;margin-top:.6rem;opacity:.9}',
            '.calc-tools-clear{appearance:none;border:none;background:none;color:inherit;font:inherit;text-decoration:underline;cursor:pointer;padding:0}',
            '.calc-tools-toast{position:fixed;left:50%;bottom:1.5rem;transform:translateX(-50%);background:#111827;color:#fff;padding:.6rem 1rem;border-radius:8px;font-size:.9rem;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,.3);max-width:90vw;text-align:center}',
            '@media print{',
            '  body *{visibility:hidden !important}',
            '  .calc-tools-print,.calc-tools-print *{visibility:visible !important}',
            '  .calc-tools-print{position:absolute !important;left:0;top:0;width:100%}',
            '  .calc-tools,.calc-tools-saved,.calc-tools-toast{display:none !important}',
            '}'
        ].join('\n');
        document.head.appendChild(style);
    }

    function wireContainer(container, index) {
        var key = storageKey(container, index);

        var toolbar = document.createElement('div');
        toolbar.className = 'calc-tools';

        var actions = [
            { name: 'print', label: 'Print result', run: function () { printResult(container); } },
            { name: 'save', label: 'Save result', run: function () { saveResult(container, key, noteEl); } },
            { name: 'share', label: 'Share result', run: function () { shareResult(container); } }
        ];
        var buttons = actions.map(function (action) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'calc-tools-btn';
            btn.setAttribute('data-calc-action', action.name);
            btn.textContent = action.label;
            btn.disabled = true;
            btn.addEventListener('click', action.run);
            toolbar.appendChild(btn);
            return btn;
        });

        var noteEl = document.createElement('div');
        noteEl.className = 'calc-tools-saved';
        noteEl.setAttribute('hidden', '');

        container.appendChild(toolbar);
        container.appendChild(noteEl);

        function refresh() {
            var ready = isResultReady(container);
            buttons.forEach(function (btn) { btn.disabled = !ready; });
            renderSavedNote(container, key, noteEl);
        }

        /* Result boxes appear after the page's own calculator runs (submit,
           input, or auto-calc on load), so re-check whenever the container
           changes instead of only once at load. */
        if (window.MutationObserver) {
            var Observer = window.MutationObserver;
            var observer = new Observer(refresh);
            observer.observe(container, {
                attributes: true,
                attributeFilter: ['class', 'style'],
                childList: true,
                subtree: true
            });
        }
        refresh();
    }

    function init() {
        var containers = $(SELECTOR);
        if (!containers.length) return; /* no calculator on this page */
        injectStyles();
        for (var i = 0; i < containers.length; i++) {
            wireContainer(containers[i], i);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();

;
/* GymTranning calculator accent + visualization — presentation only.
   1) Sets body[data-gt-cat] from the page slug so the shared CSS gives
      each calculator category its own colour identity.
   2) Injects the pure-CSS 3D orb into the page header (pauses off-screen).
   3) Result visualization, with honest scales only:
      - a percentage result gets a 0-100 ring gauge,
      - sibling result/metric cards get relative bars (largest = full),
      - any other single value gets an animated gradient bar labelled
        with the value itself (no invented scale).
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
  var slug = (location.pathname.split('/').pop() || '').replace(/\.html$/, '');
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
    if (/%/.test(raw) || /%/.test((valueEl.nextElementSibling || {}).textContent || '')) {
      var pct = Math.max(0, Math.min(100, val));
      var circ = 2 * Math.PI * 62;
      viz.innerHTML = '<div class="gt-viz2-label">Result gauge</div>' +
        '<svg viewBox="0 0 150 150"><circle class="gt-ring-bg" cx="75" cy="75" r="62"></circle>' +
        '<circle class="gt-ring-fg" cx="75" cy="75" r="62" stroke-dasharray="' + circ.toFixed(1) +
        '" stroke-dashoffset="' + circ.toFixed(1) + '"></circle></svg>';
      var fg = viz.querySelector('.gt-ring-fg');
      requestAnimationFrame(function () {
        fg.style.strokeDashoffset = (circ * (1 - pct / 100)).toFixed(1);
      });
    } else {
      viz.innerHTML = '<div class="gt-viz2-label">Your result — ' + raw + '</div>' +
        '<div class="gt-viz2-track"><div class="gt-viz2-fill"></div></div>';
      var fill = viz.querySelector('.gt-viz2-fill');
      requestAnimationFrame(function () { fill.style.width = '100%'; });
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

  function init() { initOrb(); watchResults(); initReveal(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
