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
        window.gtag('config', 'G-J3YYRQ301T');
        window.gtag('consent', 'default', {
            'ad_storage': 'denied',
            'analytics_storage': 'denied',
            'wait_for_update': 500
        });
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
                    'navbar-container': '<nav aria-label="Site navigation"><a href="/">Home</a> | <a href="/workoutplanner.html">Workout Planner</a> | <a href="/dietplanner.html">Diet Planner</a> | <a href="/caloriecalculator.html">Calorie Calculator</a> | <a href="/nutrition.html">Nutrition</a> | <a href="/health-calculators.html">Health Calculators</a> | <a href="/blog.html">Blog</a> | <a href="/sitemap.html">All Pages</a> | <a href="/search.html">Search</a></nav>',
                    'footer-container': '<nav aria-label="Footer links"><a href="/about.html">About</a> | <a href="/contact.html">Contact</a> | <a href="/faq.html">FAQ</a> | <a href="/privacy.html">Privacy Policy</a> | <a href="/terms_of_service.html">Terms of Service</a> | <a href="/resources.html">Resources</a> | <a href="/sitemap.html">Site Map</a> | <a href="/search.html">Search</a></nav>'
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

        if (toggle && menu && overlay) {
            toggle.addEventListener('click', function () {
                const isOpen = menu.classList.contains('active');
                menu.classList.toggle('active', !isOpen);
                overlay.classList.toggle('active', !isOpen);
                toggle.classList.toggle('active', !isOpen);
                toggle.setAttribute('aria-expanded', String(!isOpen));
            });

            overlay.addEventListener('click', function () {
                menu.classList.remove('active');
                overlay.classList.remove('active');
                toggle.classList.remove('active');
                toggle.setAttribute('aria-expanded', 'false');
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

    // Load navbar
    const basePath = window.location.pathname.includes('/blog/') ? '../' : './';
    loadComponent('navbar-container', basePath + 'navbar.html', initNavbarScripts);

    // Load footer
    loadComponent('footer-container', basePath + 'footer.html', null);
})();

