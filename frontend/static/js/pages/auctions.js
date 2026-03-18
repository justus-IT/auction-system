/**
 * auctions.js — Browse/search auctions page with filters, sort, and pagination.
 */

const AuctionsPage = (() => {
  let state = {
    status:   'active',
    category: '',
    sort:     'ending_soon',
    q:        '',
    page:     1,
    per_page: 12,
  };
  let categories = [];
  let watchingIds = new Set();

  async function render(container, params = {}) {
    // Merge incoming params
    state = { ...state, ...params, page: 1 };

    container.innerHTML = `
      <div class="page">
        <div class="section-header">
          <div>
            <h1 class="section-title">Browse Auctions</h1>
            <p class="section-subtitle">Discover unique items from sellers worldwide</p>
          </div>
          ${Auth.isLoggedIn() ? `
            <button class="btn btn-primary" onclick="App.navigate('create-auction')">
              <i class="fas fa-plus"></i> List an Item
            </button>
          ` : ''}
        </div>

        <!-- Filters bar -->
        <div class="filters-bar">
          <!-- Search -->
          <div style="flex:1;min-width:200px;position:relative">
            <i class="fas fa-search" style="position:absolute;left:0.75rem;top:50%;transform:translateY(-50%);color:var(--text-muted)"></i>
            <input type="text" id="searchInput" class="form-control" placeholder="Search auctions…"
                   style="padding-left:2.2rem" value="${Utils.escapeHtml(state.q)}" />
          </div>

          <!-- Status tabs -->
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap">
            <button class="filter-chip ${state.status==='active'?'active':''}" onclick="AuctionsPage.setFilter('status','active')">Active</button>
            <button class="filter-chip ${state.status==='ended'?'active':''}" onclick="AuctionsPage.setFilter('status','ended')">Ended</button>
            <button class="filter-chip ${state.status==='all'?'active':''}" onclick="AuctionsPage.setFilter('status','all')">All</button>
          </div>

          <!-- Sort -->
          <select class="form-control" id="sortSelect" style="width:auto;min-width:160px">
            <option value="ending_soon" ${state.sort==='ending_soon'?'selected':''}>Ending Soon</option>
            <option value="newest"      ${state.sort==='newest'?'selected':''}>Newest First</option>
            <option value="price_asc"   ${state.sort==='price_asc'?'selected':''}>Price: Low → High</option>
            <option value="price_desc"  ${state.sort==='price_desc'?'selected':''}>Price: High → Low</option>
            <option value="popular"     ${state.sort==='popular'?'selected':''}>Most Popular</option>
          </select>
        </div>

        <!-- Category pills -->
        <div class="category-grid" id="catGrid" style="margin-bottom:1.5rem"></div>

        <!-- Results info -->
        <div id="resultsInfo" style="font-size:0.875rem;color:var(--text-muted);margin-bottom:1rem"></div>

        <!-- Auction grid -->
        <div class="auction-grid stagger-children" id="auctionGrid">
          ${Utils.skeletonCards(12)}
        </div>

        <!-- Pagination -->
        <div id="paginationContainer"></div>
      </div>
    `;

    // Load categories
    await loadCategories();

    // Bind events
    const searchInput = document.getElementById('searchInput');
    const debouncedSearch = Utils.debounce((val) => {
      state.q = val;
      state.page = 1;
      loadAuctions();
    }, 400);
    searchInput?.addEventListener('input', (e) => debouncedSearch(e.target.value));

    document.getElementById('sortSelect')?.addEventListener('change', (e) => {
      state.sort = e.target.value;
      state.page = 1;
      loadAuctions();
    });

    // Load watchlist
    if (Auth.isLoggedIn()) {
      try {
        const wl = await API.watchlist.list();
        watchingIds = new Set(wl.watchlist.map(w => w.id));
      } catch {}
    }

    await loadAuctions();
  }

  async function loadCategories() {
    try {
      const data = await API.auctions.categories();
      categories = data.categories;
      const grid = document.getElementById('catGrid');
      if (!grid) return;
      grid.innerHTML = `
        <div class="category-pill ${!state.category ? 'active' : ''}" onclick="AuctionsPage.setFilter('category','')">
          <span class="category-pill-icon"><i class="fas fa-tag" style="color:#6B7280"></i></span>
          <span class="category-pill-name">All</span>
        </div>
        ${categories.map(c => `
          <div class="category-pill ${state.category===c.name?'active':''}"
               onclick="AuctionsPage.setFilter('category','${Utils.escapeHtml(c.name)}')">
            <span class="category-pill-icon">${c.icon}</span>
            <span class="category-pill-name">${Utils.escapeHtml(c.name)}</span>
          </div>
        `).join('')}
      `;
    } catch {}
  }

  async function loadAuctions() {
    const grid = document.getElementById('auctionGrid');
    const info = document.getElementById('resultsInfo');
    if (!grid) return;

    grid.innerHTML = Utils.skeletonCards(state.per_page);

    try {
      const params = {
        status:   state.status,
        sort:     state.sort,
        page:     state.page,
        per_page: state.per_page,
      };
      if (state.q)        params.q        = state.q;
      if (state.category) params.category = state.category;

      const data = await API.auctions.list(params);

      if (info) {
        info.textContent = `Showing ${data.items.length} of ${data.total} auction${data.total !== 1 ? 's' : ''}`;
      }

      if (!data.items || data.items.length === 0) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1">
            <div class="empty-state-icon"><i class="fas fa-search" style="color:#6B7280;font-size:2.5rem"></i></div>
            <h3>No auctions found</h3>
            <p>Try adjusting your filters or search term</p>
            <button class="btn btn-primary" onclick="AuctionsPage.clearFilters()">Clear Filters</button>
          </div>
        `;
        document.getElementById('paginationContainer').innerHTML = '';
        return;
      }

      grid.innerHTML = data.items.map(a => Utils.auctionCardHtml(a, watchingIds)).join('');

      // Pagination
      renderPagination(
        document.getElementById('paginationContainer'),
        data.page,
        data.pages,
        `(p) => { AuctionsPage.goToPage(p); }`
      );

    } catch (err) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
        <p class="text-danger">${Utils.escapeHtml(err.message || 'Failed to load auctions')}</p>
      </div>`;
    }
  }

  function setFilter(key, value) {
    state[key] = value;
    state.page = 1;

    // Update UI chips
    if (key === 'status') {
      document.querySelectorAll('.filter-chip').forEach(c => {
        c.classList.toggle('active', c.textContent.toLowerCase().replace(' ', '_') === value ||
          (value === 'active' && c.textContent === 'Active') ||
          (value === 'ended' && c.textContent === 'Ended') ||
          (value === 'all' && c.textContent === 'All'));
      });
    }
    if (key === 'category') {
      document.querySelectorAll('#catGrid .category-pill').forEach((p, i) => {
        p.classList.toggle('active', i === 0 ? !value : categories[i-1]?.name === value);
      });
    }

    loadAuctions();
  }

  function goToPage(page) {
    state.page = page;
    loadAuctions();
    Utils.scrollTop();
  }

  function clearFilters() {
    state = { status: 'active', category: '', sort: 'ending_soon', q: '', page: 1, per_page: 12 };
    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';
    loadCategories();
    loadAuctions();
  }

  return { render, setFilter, goToPage, clearFilters };
})();
