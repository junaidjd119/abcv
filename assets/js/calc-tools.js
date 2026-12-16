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
