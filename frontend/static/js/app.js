/**
 * app.js — Main application router, initialization, and global event handlers.
 * Implements a client-side SPA router using hash-based navigation.
 */

const App = (() => {
  const content = document.getElementById('mainContent');
  const footer  = document.getElementById('appFooter');

  // Route map: route name → { page module, requiresAuth }
  const routes = {
    'home':           { render: (c, p) => HomePage.render(c, p) },
    'auctions':       { render: (c, p) => AuctionsPage.render(c, p) },
    'auction':        { render: (c, p) => AuctionDetailPage.render(c, p) },
    'create-auction': { render: (c, p) => CreateAuctionPage.render(c, p), auth: true },
    'profile':        { render: (c, p) => ProfilePage.render(c, p), auth: true },
    'user':           { render: (c, p) => ProfilePage.render(c, p) },
    'my-auctions':    { render: (c, p) => MyAuctionsPage.render(c, p), auth: true },
    'my-bids':        { render: (c, p) => MyBidsPage.render(c, p), auth: true },
    'watchlist':      { render: (c, p) => WatchlistPage.render(c, p), auth: true },
    'login':          { render: (c, p) => renderAuthPage(c, 'login') },
    'register':       { render: (c, p) => renderAuthPage(c, 'register') },
  };

  let _currentRoute = null;
  let _currentParams = {};

  /** Navigate to a named route with optional params. */
  function navigate(route, params = {}) {
    // Cleanup previous page if needed
    if (_currentRoute === 'auction') {
      AuctionDetailPage._cleanup?.();
    }

    _currentRoute = route;
    _currentParams = params;

    // Update URL hash (for bookmarking/back button)
    const hash = params && Object.keys(params).length
      ? `#${route}?${new URLSearchParams(params).toString()}`
      : `#${route}`;
    history.pushState({ route, params }, '', hash);

    _renderRoute(route, params);
    Utils.scrollTop();
  }

  async function _renderRoute(route, params) {
    const def = routes[route];
    if (!def) { navigate('home'); return; }

    // Auth guard
    if (def.auth && !Auth.isLoggedIn()) {
      navigate('login');
      return;
    }

    // Show loader
    content.innerHTML = `<div class="page-loader"><div class="loader-spinner"></div></div>`;

    // Hide footer on auth pages
    if (footer) {
      footer.style.display = (route === 'login' || route === 'register') ? 'none' : '';
    }

    try {
      await def.render(content, params);
    } catch (err) {
      content.innerHTML = `<div class="page">
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fas fa-exclamation-triangle" style="color:#EF4444;font-size:2.5rem"></i></div>
          <h3>Something went wrong</h3>
          <p>${Utils.escapeHtml(err.message || 'An unexpected error occurred')}</p>
          <button class="btn btn-primary" onclick="App.navigate('home')">Go Home</button>
        </div>
      </div>`;
    }
  }

  /** Render login or register auth page. */
  function renderAuthPage(container, type) {
    if (Auth.isLoggedIn()) { navigate('home'); return; }

    const isLogin = type === 'login';
    container.innerHTML = `
      <div class="auth-page">
        <div class="auth-card animate-scale-in">
          <div style="text-align:center;margin-bottom:1.5rem">
            <div style="font-size:2.5rem"><i class="fas fa-gavel" style="color:#3B82F6"></i></div>
            <h2 class="auth-title">${isLogin ? 'Welcome Back' : 'Join BidVault'}</h2>
            <p class="auth-subtitle">${isLogin
              ? 'Sign in to continue bidding and selling'
              : 'Create your free account and start bidding today'}</p>
          </div>

          <form id="authForm" onsubmit="App.submitAuth(event, '${type}')">
            ${!isLogin ? `
              <div class="form-group">
                <label class="form-label">Username <span>*</span></label>
                <input type="text" name="username" class="form-control" required
                       minlength="3" maxlength="30" placeholder="Choose a username"
                       autocomplete="username" />
                <div class="form-hint">3–30 characters, letters, numbers, _ or -</div>
              </div>
            ` : ''}

            <div class="form-group">
              <label class="form-label">Email Address <span>*</span></label>
              <input type="email" name="email" class="form-control" required
                     placeholder="you@example.com" autocomplete="email" />
            </div>

            <div class="form-group">
              <label class="form-label">Password <span>*</span></label>
              <div style="position:relative">
                <input type="password" name="password" id="passwordInput" class="form-control" required
                       minlength="6" placeholder="${isLogin ? 'Your password' : 'Min 6 characters'}"
                       autocomplete="${isLogin ? 'current-password' : 'new-password'}" />
                <button type="button" onclick="App.togglePassword()"
                        style="position:absolute;right:0.75rem;top:50%;transform:translateY(-50%);background:none;border:none;color:var(--text-muted);cursor:pointer">
                  <i class="fas fa-eye" id="pwToggleIcon"></i>
                </button>
              </div>
            </div>

            <div id="authError" class="alert alert-danger hidden">
              <i class="fas fa-exclamation-circle"></i>
              <span id="authErrorMsg"></span>
            </div>

            <button type="submit" class="btn btn-primary btn-full btn-lg" id="authBtn" style="margin-top:0.5rem">
              ${isLogin ? '<i class="fas fa-sign-in-alt"></i> Sign In' : '<i class="fas fa-user-plus"></i> Create Account'}
            </button>
          </form>

          <div class="auth-divider">or</div>

          <p style="text-align:center;font-size:0.875rem;color:var(--text-muted)">
            ${isLogin
              ? `Don't have an account? <a onclick="App.navigate('register')" style="color:var(--primary);font-weight:600">Sign up free</a>`
              : `Already have an account? <a onclick="App.navigate('login')" style="color:var(--primary);font-weight:600">Sign in</a>`}
          </p>


        </div>
      </div>
    `;

    // Auto-focus first input
    setTimeout(() => container.querySelector('input')?.focus(), 100);
  }

  async function submitAuth(event, type) {
    event.preventDefault();
    const form   = document.getElementById('authForm');
    const errEl  = document.getElementById('authError');
    const errMsg = document.getElementById('authErrorMsg');
    const btn    = document.getElementById('authBtn');

    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Please wait…';

    const fd = new FormData(form);

    try {
      if (type === 'login') {
        await Auth.login(fd.get('email'), fd.get('password'));
        Toast.show('Welcome back!', 'success');
        navigate('home');
      } else {
        await Auth.register(fd.get('username'), fd.get('email'), fd.get('password'));
        Toast.show('Account created! Welcome to BidVault.', 'success');
        navigate('home');
      }
    } catch (err) {
      errMsg.textContent = err.message || 'Authentication failed';
      errEl.classList.remove('hidden');
      btn.disabled = false;
      btn.innerHTML = type === 'login'
        ? '<i class="fas fa-sign-in-alt"></i> Sign In'
        : '<i class="fas fa-user-plus"></i> Create Account';
    }
  }

  function togglePassword() {
    const input = document.getElementById('passwordInput');
    const icon  = document.getElementById('pwToggleIcon');
    if (input.type === 'password') {
      input.type = 'text';
      icon.className = 'fas fa-eye-slash';
    } else {
      input.type = 'password';
      icon.className = 'fas fa-eye';
    }
  }

  /** macOS-style window controls (web-safe). */
  async function windowControl(action) {
    if (action === 'minimize') {
      document.body.classList.toggle('app-minimized');
      Toast.show(document.body.classList.contains('app-minimized') ? 'Minimized' : 'Restored', 'info');
      return;
    }

    if (action === 'maximize') {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
          Toast.show('Fullscreen enabled', 'success');
        } else {
          await document.exitFullscreen();
          Toast.show('Fullscreen disabled', 'info');
        }
      } catch {
        Toast.show('Fullscreen not available', 'warning');
      }
      return;
    }

    if (action === 'close') {
      // Try to close the tab/window (only works if opened by script).
      try { window.close(); } catch {}

      // Fallback: show a helpful dialog and navigate home.
      Modal.open(`
        <div class="modal-header">
          <h3 class="modal-title">Close BidVault</h3>
        </div>
        <div class="modal-body">
          <p>Your browser may block websites from closing tabs automatically.</p>
          <p style="margin-top:0.75rem;color:var(--text-secondary);font-size:0.9rem">
            You can close this tab manually, or go back to the home page.
          </p>
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" onclick="Modal.close()">Stay</button>
          <button class="btn btn-primary" onclick="Modal.close(); App.navigate('home')">Go Home</button>
        </div>
      `, { maxWidth: '560px' });
      return;
    }
  }

  /** Parse hash URL and navigate to the correct route. */
  function _handleHashChange() {
    const hash = window.location.hash.slice(1); // Remove '#'
    if (!hash) { navigate('home'); return; }

    const [routePart, queryPart] = hash.split('?');
    const params = queryPart ? Object.fromEntries(new URLSearchParams(queryPart)) : {};

    // Convert numeric params
    if (params.id) params.id = parseInt(params.id);
    if (params.edit) params.edit = parseInt(params.edit);

    _renderRoute(routePart, params);
  }

  /** Initialize the application. */
  async function init() {
    // Set up theme
    const savedTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeIcon(savedTheme);

    // Theme toggle
    document.getElementById('themeToggle')?.addEventListener('click', toggleTheme);

    // Global search
    const globalSearch = document.getElementById('globalSearch');
    const debouncedSearch = Utils.debounce((val) => {
      if (val.trim()) navigate('auctions', { q: val.trim() });
    }, 500);
    globalSearch?.addEventListener('input', (e) => debouncedSearch(e.target.value));
    globalSearch?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.value.trim()) {
        navigate('auctions', { q: e.target.value.trim() });
      }
    });

    // Browser back/forward
    window.addEventListener('popstate', _handleHashChange);

    // Scroll UI (progress + back-to-top)
    const progressBar = document.getElementById('scrollProgressBar');
    const backToTopBtn = document.getElementById('backToTopBtn');
    const onScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const progress = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      if (progressBar) progressBar.style.width = `${(progress * 100).toFixed(2)}%`;
      if (backToTopBtn) backToTopBtn.classList.toggle('hidden', scrollTop < 600);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    backToTopBtn?.addEventListener('click', () => Utils.scrollTop());

    // Init auth state
    await Auth.init();

    // Render initial route
    _handleHashChange();

    // Poll notifications every 30 seconds
    setInterval(() => {
      if (Auth.isLoggedIn()) Auth.loadNotifications();
    }, 30000);
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    updateThemeIcon(next);
  }

  function updateThemeIcon(theme) {
    const icon = document.querySelector('#themeToggle i');
    if (icon) icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
  }

  // Start the app
  document.addEventListener('DOMContentLoaded', init);

  return { navigate, submitAuth, togglePassword, toggleTheme, windowControl };
})();
