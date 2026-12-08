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

        fetch(filePath)
            .then(function (response) {
                if (!response.ok) throw new Error('Failed to load: ' + filePath);
                return response.text();
            })
            .then(function (html) {
                container.innerHTML = html;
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
            })
            .catch(function (err) {
                console.warn('Layout component error:', err);
                // P1-6 fallback: if the navbar/footer cannot be fetched
                // (offline, blocked request, or no JS rendering), show plain
                // static links so the page still has navigation.
                var fallbackLinks = {
                    'navbar-container': '<nav aria-label="Site navigation"><a href="/">Home</a> | <a href="/workoutplanner.html">Workout Planner</a> | <a href="/dietplanner.html">Diet Planner</a> | <a href="/caloriecalculator.html">Calorie Calculator</a> | <a href="/nutrition.html">Nutrition</a> | <a href="/health-calculators.html">Health Calculators</a> | <a href="/blog.html">Blog</a> | <a href="/medicines.html">Medicines</a> | <a href="/sitemap.html">All Pages</a> | <a href="/search.html">Search</a> | <a href="/video-library.html">Video Library</a> | <a href="/recipes.html">Recipes</a> | <a href="/progress-tracker.html">Progress Tracker</a> | <a href="/start-here.html">Start Here</a> | <a href="/links.html">Partner Links</a></nav>',
                    'footer-container': '<nav aria-label="Footer links"><a href="/about.html">About</a> | <a href="/contact.html">Contact</a> | <a href="/faq.html">FAQ</a> | <a href="/privacy.html">Privacy Policy</a> | <a href="/terms_of_service.html">Terms of Service</a> | <a href="/resources.html">Resources</a> | <a href="/sitemap.html">Site Map</a> | <a href="/video-library.html">Video Library</a> | <a href="/recipes.html">Recipes</a> | <a href="/progress-tracker.html">Progress Tracker</a> | <a href="/start-here.html">Start Here</a> | <a href="/search.html">Search</a></nav>'
                };
                if (fallbackLinks[containerId]) {
                    container.innerHTML = fallbackLinks[containerId];
                }
            });
    }

    function initNavbarScripts() {
        // Hamburger menu toggle
        const toggle = document.getElementById('gn-mobile-menu-toggle');
        const menu = document.getElementById('gn-menu');
        const overlay = document.getElementById('gn-mobile-overlay');

        function closeMenu(returnFocus) {
            menu.classList.remove('active');
            overlay.classList.remove('active');
            toggle.classList.remove('active');
            toggle.setAttribute('aria-expanded', 'false');
            if (returnFocus) toggle.focus();
        }

        if (toggle && menu && overlay) {
            toggle.addEventListener('click', function () {
                const isOpen = menu.classList.contains('active');
                menu.classList.toggle('active', !isOpen);
                overlay.classList.toggle('active', !isOpen);
                toggle.classList.toggle('active', !isOpen);
                toggle.setAttribute('aria-expanded', String(!isOpen));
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

            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape' && menu.classList.contains('active')) {
                    e.preventDefault();
                    closeMenu(true);
                }
            });
        }

        // Sticky scroll effect
        const navbar = document.querySelector('.gn-navbar');
        if (navbar) {
            window.addEventListener('scroll', function () {
                if (window.scrollY > 10) {
                    navbar.classList.add('scrolled');
                } else {
                    navbar.classList.remove('scrolled');
                }
            });
        }

        // Highlight active page link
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
        // Wire the banner buttons without inline onclick (R125). The buttons
        // have no ids in footer.html, so bind by order: Accept first, Decline
        // second (verified: footer.html:100 Accept, :103 Decline). If both
        // the onclick attribute (until the footer.html spec is applied) and
        // this listener fire, the result is identical: same value stored,
        // same consent update, banner hidden twice.
        var banner = document.getElementById('cookie-consent-banner');
        if (banner) {
            var buttons = banner.querySelectorAll('button');
            if (buttons.length >= 2) {
                buttons[0].addEventListener('click', acceptCookies);
                buttons[1].addEventListener('click', rejectCookies);
            }
        }
        if (document.readyState !== 'loading') {
            checkCookieBanner();
        } else {
            document.addEventListener('DOMContentLoaded', checkCookieBanner);
        }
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

