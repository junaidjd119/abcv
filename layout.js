// Centralized Layout Loader - Navbar & Footer
(function () {
    // Google Analytics (GA4) — shared install for every page that loads layout.js.
    // Pages with an inline gtag snippet (calculators, homepage) already define
    // window.gtag, so skip those to avoid double-counting pageviews. Pages
    // without an inline snippet get their GA install from this loader.
    if (!window.gtag) {
        window.dataLayer = window.dataLayer || [];
        window.gtag = function () { window.dataLayer.push(arguments); };
        window.gtag('js', new Date());
        // Consent Mode: 'consent default' MUST precede 'config' (R082).
        // Google replays the queued config (and its page_view) before a
        // later default is registered, so the old order (config first)
        // recorded pageviews before the denied default applied.
        window.gtag('consent', 'default', {
            'ad_storage': 'denied',
            'analytics_storage': 'denied',
            'wait_for_update': 500
        });
        window.gtag('config', 'G-J3YYRQ301T');
        var consent = null;
        try { consent = localStorage.getItem('cookieConsent'); } catch (e) { /* private mode */ }
        if (consent === 'accepted') {
            window.gtag('consent', 'update', {
                'ad_storage': 'granted',
                'analytics_storage': 'granted'
            });
        }
        var gaScript = document.createElement('script');
        gaScript.async = true;
        gaScript.src = 'https://www.googletagmanager.com/gtag/js?id=G-J3YYRQ301T';
        document.head.appendChild(gaScript);
    }
    function loadComponent(containerId, filePath, callback) {
        const container = document.getElementById(containerId);
        if (!container) return;

        // XMLHttpRequest, NOT fetch(): the arcade page replaces window.fetch
        // with a postMessage bridge to an embedding parent that does not
        // exist on the standalone site, so fetch() never resolves there and
        // the navbar/footer containers stay empty (R012/R013).
        // XMLHttpRequest is not overridden anywhere on the site.
        var xhr = new XMLHttpRequest();
        xhr.open('GET', filePath, true);
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status >= 200 && xhr.status < 300) {
                container.innerHTML = xhr.responseText;
                // Execute any scripts inside the loaded HTML
                const scripts = container.querySelectorAll('script');
                scripts.forEach(function (oldScript) {
                    const newScript = document.createElement('script');
                    Array.from(oldScript.attributes).forEach(function (attr) {
                        newScript.setAttribute(attr.name, attr.value);
                    });
                    newScript.textContent = oldScript.textContent;
                    oldScript.parentNode.replaceChild(newScript, oldScript);
                });
                if (callback) callback();
            } else {
                handleLoadError(new Error('Failed to load: ' + filePath + ' (HTTP ' + xhr.status + ')'));
            }
        };
        xhr.onerror = function () {
            handleLoadError(new Error('Failed to load: ' + filePath + ' (network error)'));
        };
        xhr.send();
        function handleLoadError(err) {
            console.warn('Layout component error:', err);
            // P1-6 fallback: if the navbar/footer cannot be fetched
            // (offline, blocked request, or no JS rendering), show plain
            // static links so the page still has navigation.
            // F6: the footer fallback also carries the consent banner (same
            // markup/ids as footer.html:106-117) plus a Cookie Settings
            // button, so a failed footer fetch no longer leaves the page
            // with no way to set/withdraw consent. The navbar fallback is
            // unchanged (links only — no consent UI belongs in the navbar).
            var footerFallback = '<nav aria-label="Footer links"><a href="/about.html">About</a> | <a href="/contact.html">Contact</a> | <a href="/faq.html">FAQ</a> | <a href="/privacy.html">Privacy Policy</a> | <a href="/terms_of_service.html">Terms of Service</a> | <a href="/resources.html">Resources</a> | <a href="/sitemap.html">Site Map</a> | <a href="/video-library.html">Video Library</a> | <a href="/recipes.html">Recipes</a> | <a href="/progress-tracker.html">Progress Tracker</a> | <a href="/start-here.html">Start Here</a> | <a href="/search.html">Search</a></nav>'
                + '<div id="cookie-consent-banner" role="region" aria-label="Cookie consent" aria-live="polite" aria-describedby="cookie-consent-text" style="display:none; position:fixed; bottom:0; left:0; width:100%; min-height:80px; background:#111; color:#fff; z-index:9999; padding:20px; text-align:center; flex-wrap:wrap; align-items:center; justify-content:center; gap:20px; box-shadow: 0 -4px 10px rgba(0,0,0,0.3);"><p id="cookie-consent-text" style="margin:0; font-size:14px; max-width:800px; text-align:left;">We use cookies to improve your experience. By clicking "Accept All", you agree to our <a href="/cookie_policy.html" style="color:#00C9A7; text-decoration:underline;">Cookie Policy</a>.</p><div style="display:flex; gap:10px;"><button id="cookie-accept-btn" style="background:#0F766E; color:#fff; border:none; padding:10px 20px; border-radius:5px; cursor:pointer; font-weight:bold;">Accept All</button><button id="cookie-decline-btn" style="background:transparent; color:#bbb; border:1px solid #777; padding:10px 20px; border-radius:5px; cursor:pointer;">Decline</button></div></div>'
                + '<button type="button" id="cookie-settings-btn">Cookie Settings</button>';
            var fallbackLinks = {
                'navbar-container': '<nav aria-label="Site navigation"><a href="/">Home</a> | <a href="/workoutplanner.html">Workout Planner</a> | <a href="/dietplanner.html">Diet Planner</a> | <a href="/caloriecalculator.html">Calorie Calculator</a> | <a href="/nutrition.html">Nutrition</a> | <a href="/health-calculators.html">Health Calculators</a> | <a href="/blog.html">Blog</a> | <a href="/medicines.html">Medicines</a> | <a href="/sitemap.html">All Pages</a> | <a href="/search.html">Search</a> | <a href="/video-library.html">Video Library</a> | <a href="/recipes.html">Recipes</a> | <a href="/progress-tracker.html">Progress Tracker</a> | <a href="/start-here.html">Start Here</a> | <a href="/links.html">Partner Links</a></nav>',
                'footer-container': footerFallback
            };
            if (fallbackLinks[containerId]) {
                container.innerHTML = fallbackLinks[containerId];
                if (containerId === 'footer-container') {
                    // The footer inline script never ran (fetch failed), so
                    // wire the fallback banner here, exactly as the success
                    // path does via the loadComponent callback below.
                    initCookieBanner();
                    wireCookieSettingsButton();
                }
            }
        }
    }

    function initNavbarScripts() {
        // Hamburger menu toggle
        const toggle = document.getElementById('gn-mobile-menu-toggle');
        const menu = document.getElementById('gn-menu');
        const overlay = document.getElementById('gn-mobile-overlay');
        const navbar = document.querySelector('.gn-navbar');
        const moreItem = document.querySelector('.gn-item--more');
        const moreMenu = document.getElementById('gn-more-menu');
        const moreToggle = document.getElementById('gn-more-toggle');
        // Secondary links live inside #gn-more-menu in the markup; keep them
        // in file order so relocation (wide <-> narrow) never reorders them.
        const secondaryItems = moreMenu
            ? Array.prototype.slice.call(moreMenu.children).filter(function (el) {
                return el.classList && el.classList.contains('gn-item');
            })
            : [];

        function lockBodyScroll(lock) {
            document.body.classList.toggle('gn-no-scroll', lock);
        }

        function closeMenu(returnFocus) {
            if (!menu) return;
            menu.classList.remove('active');
            if (overlay) overlay.classList.remove('active');
            if (toggle) {
                toggle.classList.remove('active');
                toggle.setAttribute('aria-expanded', 'false');
            }
            lockBodyScroll(false);
            if (returnFocus && toggle) toggle.focus();
        }

        // ---- "More" dropdown (desktop 1024-1599px) ----
        var moreOpen = false;
        function setMoreOpen(open) {
            moreOpen = open;
            if (moreItem) moreItem.classList.toggle('open', open);
            if (moreToggle) moreToggle.setAttribute('aria-expanded', String(open));
        }
        function closeMoreDropdown(refocusToggle) {
            if (!moreOpen) return;
            setMoreOpen(false);
            if (refocusToggle && moreToggle) moreToggle.focus();
        }

        // Wide layout (>=1600px): move the secondary items out of the
        // dropdown into the main menu (before the "More" item) and hide the
        // "More" button via .gn-wide on the <nav>. Below 1600px move them
        // back into the dropdown. Listens for breakpoint changes.
        var wideMQ = window.matchMedia('(min-width: 1600px)');
        function applyWideLayout(isWide) {
            if (!menu || !moreItem || !moreMenu) return;
            closeMoreDropdown(false);
            if (isWide) {
                secondaryItems.forEach(function (item) {
                    menu.insertBefore(item, moreItem);
                });
                if (navbar) navbar.classList.add('gn-wide');
            } else {
                secondaryItems.forEach(function (item) {
                    moreMenu.appendChild(item);
                });
                if (navbar) navbar.classList.remove('gn-wide');
            }
        }
        applyWideLayout(wideMQ.matches);
        if (typeof wideMQ.addEventListener === 'function') {
            wideMQ.addEventListener('change', function (e) { applyWideLayout(e.matches); });
        } else if (typeof wideMQ.addListener === 'function') {
            wideMQ.addListener(function (e) { applyWideLayout(e.matches); });
        }

        if (toggle && menu && overlay) {
            toggle.addEventListener('click', function () {
                const isOpen = menu.classList.contains('active');
                menu.classList.toggle('active', !isOpen);
                overlay.classList.toggle('active', !isOpen);
                toggle.classList.toggle('active', !isOpen);
                toggle.setAttribute('aria-expanded', String(!isOpen));
                lockBodyScroll(!isOpen);
                if (!isOpen) {
                    var firstLink = menu.querySelector('.gn-item a:not(.gn-menu-close), .gn-item button:not(.gn-menu-close)');
                    if (firstLink) firstLink.focus();
                }
            });

            overlay.addEventListener('click', function () {
                closeMenu(false);
            });

            var closeBtn = document.getElementById('gn-menu-close');
            if (closeBtn) {
                closeBtn.addEventListener('click', function () {
                    closeMenu(true);
                });
            }

            // Close the drawer when a navigation link is tapped (new: the
            // drawer previously stayed open over the new page).
            menu.addEventListener('click', function (e) {
                var link = e.target && e.target.closest ? e.target.closest('a') : null;
                if (link && menu.classList.contains('active')) {
                    closeMenu(false);
                }
            });

            // Auto-close the drawer when the viewport grows to desktop.
            window.addEventListener('resize', function () {
                if (window.innerWidth >= 1024 && menu.classList.contains('active')) {
                    closeMenu(false);
                }
            });

            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape') {
                    if (moreOpen) {
                        e.preventDefault();
                        closeMoreDropdown(true);
                        return;
                    }
                    if (menu.classList.contains('active')) {
                        e.preventDefault();
                        closeMenu(true);
                    }
                }
            });
        }

        // "More" dropdown wiring (desktop only in practice: below 1024px the
        // toggle is hidden and the items flatten into the drawer).
        if (moreToggle && moreItem && moreMenu) {
            moreToggle.addEventListener('click', function (e) {
                e.stopPropagation();
                setMoreOpen(!moreOpen);
            });
            moreMenu.addEventListener('click', function (e) {
                var link = e.target && e.target.closest ? e.target.closest('a') : null;
                if (link) setMoreOpen(false);
            });
            document.addEventListener('click', function (e) {
                if (moreOpen && !moreItem.contains(e.target)) setMoreOpen(false);
            });
        }

        // Sticky scroll effect
        if (navbar) {
            window.addEventListener('scroll', function () {
                if (window.scrollY > 10) {
                    navbar.classList.add('scrolled');
                } else {
                    navbar.classList.remove('scrolled');
                }
            });
        }

        // Highlight active page link (also works for relocated items: the
        // class travels with the <li> when it moves in/out of the dropdown).
        const currentPath = window.location.pathname;
        const links = document.querySelectorAll('.gn-item a');
        links.forEach(function (link) {
            const href = link.getAttribute('href');
            if (href && (currentPath === href || currentPath.endsWith(href))) {
                link.classList.add('active');
            }
        });
    }

    // ---- Cookie consent (R081 race fix + R125 handler migration) ----
    // The banner markup and its own script arrive with footer.html, which is
    // fetched asynchronously. The footer script only shows the banner inside
    // a DOMContentLoaded listener, so if the fetch resolves after that event
    // already fired, the banner never appears. initCookieBanner (called when
    // the footer is injected) runs the same check immediately when the
    // document is already loaded, and waits for DOMContentLoaded otherwise.
    function getStoredConsent() {
        try { return localStorage.getItem('cookieConsent'); } catch (e) { return null; }
    }
    function setStoredConsent(value) {
        try { localStorage.setItem('cookieConsent', value); } catch (e) { /* private mode */ }
    }
    function clearStoredConsent() {
        try { localStorage.removeItem('cookieConsent'); } catch (e) { /* private mode */ }
    }
    function updateConsent(granted) {
        if (typeof window.gtag === 'function') {
            window.gtag('consent', 'update', {
                'ad_storage': granted ? 'granted' : 'denied',
                'analytics_storage': granted ? 'granted' : 'denied'
            });
        }
    }
    function acceptCookies() {
        setStoredConsent('accepted');
        var banner = document.getElementById('cookie-consent-banner');
        if (banner) banner.style.display = 'none';
        updateConsent(true);
    }
    function rejectCookies() {
        setStoredConsent('rejected');
        var banner = document.getElementById('cookie-consent-banner');
        if (banner) banner.style.display = 'none';
        updateConsent(false);
    }
    window.acceptCookies = acceptCookies;
    window.rejectCookies = rejectCookies;
    function checkCookieBanner() {
        var banner = document.getElementById('cookie-consent-banner');
        if (!banner) return;
        var consent = getStoredConsent();
        if (!consent) {
            banner.style.display = 'flex';
        } else if (consent === 'accepted') {
            updateConsent(true);
        }
    }
    function initCookieBanner() {
        // Wire the banner buttons by id (R125, F11). The buttons DO have
        // ids in footer.html — cookie-accept-btn at footer.html:111 and
        // cookie-decline-btn at footer.html:114 — so bind by id instead of
        // by DOM order: order-based binding would silently mis-wire if the
        // banner ever gained a third button or reordered them. (The old
        // comment here wrongly claimed the buttons have no ids and cited
        // footer.html:100 Accept, :103 Decline.) addEventListener with the
        // same function reference is idempotent, so a second
        // initCookieBanner() call cannot double-wire a button.
        var acceptBtn = document.getElementById('cookie-accept-btn');
        if (acceptBtn) acceptBtn.addEventListener('click', acceptCookies);
        var declineBtn = document.getElementById('cookie-decline-btn');
        if (declineBtn) declineBtn.addEventListener('click', rejectCookies);
        if (document.readyState !== 'loading') {
            checkCookieBanner();
        } else {
            document.addEventListener('DOMContentLoaded', checkCookieBanner);
        }
    }
    // Re-open the banner (Cookie Settings): clear the stored choice, revoke
    // consent in GA, and show the banner again. Single implementation used
    // by the XHR-failure fallback wiring below (F6); the success path uses
    // the equivalent wiring in footer.html's inline script, which
    // re-executes on injection and cannot call these IIFE-local helpers.
    function reopenCookieBanner() {
        clearStoredConsent();
        updateConsent(false);
        var banner = document.getElementById('cookie-consent-banner');
        if (banner) banner.style.display = 'flex';
    }
    function wireCookieSettingsButton() {
        var btn = document.getElementById('cookie-settings-btn');
        if (btn) btn.addEventListener('click', reopenCookieBanner);
    }

    // ---- Service worker (R087) ----
    // Register once, from the shared loader, so every page that loads
    // layout.js gets offline caching — previously only blog.html and
    // workoutplanner.html registered inline. Registration is deferred to
    // window load so it never competes with first paint. (Kept the SW
    // instead of removing it: the cache is maintained in sw.js v3 and the
    // offline fallback is a real feature; removal would lose it.)
    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('/sw.js').catch(function (err) {
                console.warn('Service worker registration failed:', err);
            });
        });
    }
    registerServiceWorker();

    // Load navbar + footer from the site root on every page (R033).
    // The old depth-based basePath ('../' for /blog/ only, './' otherwise)
    // made every /medicines/* page fetch /medicines/navbar.html (404) and
    // fall back to plain links. Root-absolute paths work at any depth
    // (root, /blog/*, /medicines/*).
    loadComponent('navbar-container', '/navbar.html', initNavbarScripts);
    loadComponent('footer-container', '/footer.html', initCookieBanner);
})();

