/**
 * home.js — Homepage: hero, stats, featured auctions, categories.
 */

const HomePage = (() => {

  async function render(container) {
    container.innerHTML = `
      <!-- Hero Section -->
      <section class="hero">
        <div class="hero-content">
          <h1 class="hero-title hero-title-move">
            Discover & Win<br/>
            <span>Extraordinary Items</span>
          </h1>
          <p class="hero-subtitle">
            Join thousands of buyers and sellers on the most trusted online auction platform.
            Bid live, win big, sell smart.
          </p>
          <div class="hero-actions">
            <button class="btn btn-primary btn-lg" onclick="App.navigate('auctions')">
              <i class="fas fa-gavel"></i> Browse Auctions
            </button>
            <button class="btn btn-glass btn-lg" onclick="App.navigate('create-auction')">
              <i class="fas fa-plus"></i> Sell an Item
            </button>
          </div>
          <div class="hero-stats" id="heroStats">
            <div class="hero-stat"><div class="hero-stat-value">—</div><div class="hero-stat-label">Active Auctions</div></div>
            <div class="hero-stat"><div class="hero-stat-value">—</div><div class="hero-stat-label">Total Bids</div></div>
            <div class="hero-stat"><div class="hero-stat-value">—</div><div class="hero-stat-label">Registered Users</div></div>
            <div class="hero-stat"><div class="hero-stat-value">—</div><div class="hero-stat-label">Completed Auctions</div></div>
          </div>
        </div>
      </section>

      <div class="page">
        <!-- Stats -->
        <div class="stats-grid" id="statsGrid" style="margin-top:0"></div>

        <!-- Categories -->
        <div class="section-header mt-3">
          <div>
            <h2 class="section-title">Browse by Category</h2>
            <p class="section-subtitle">Find exactly what you're looking for</p>
          </div>
        </div>
        <div class="category-grid" id="categoryGrid">
          <div class="skeleton" style="height:80px;width:100px;border-radius:12px"></div>
          <div class="skeleton" style="height:80px;width:100px;border-radius:12px"></div>
          <div class="skeleton" style="height:80px;width:100px;border-radius:12px"></div>
        </div>

        <!-- Ending Soon -->
        <div class="section-header mt-3">
          <div>
            <h2 class="section-title"><i class="fas fa-hourglass-end" style="color:#F59E0B"></i> Ending Soon</h2>
            <p class="section-subtitle">Don't miss out — these auctions close soon</p>
          </div>
          <button class="btn btn-ghost" onclick="App.navigate('auctions', {sort:'ending_soon'})">
            View All <i class="fas fa-arrow-right"></i>
          </button>
        </div>
        <div class="auction-grid stagger-children" id="endingSoonGrid">
          ${Utils.skeletonCards(4)}
        </div>

        <!-- Featured / Newest -->
        <div class="section-header mt-3">
          <div>
            <h2 class="section-title"><i class="fas fa-star" style="color:#10B981"></i> Newly Listed</h2>
            <p class="section-subtitle">Fresh items just added to the platform</p>
          </div>
          <button class="btn btn-ghost" onclick="App.navigate('auctions', {sort:'newest'})">
            View All <i class="fas fa-arrow-right"></i>
          </button>
        </div>
        <div class="auction-grid stagger-children" id="newestGrid">
          ${Utils.skeletonCards(4)}
        </div>

        <!-- Popular -->
        <div class="section-header mt-3">
          <div>
            <h2 class="section-title"><i class="fas fa-fire" style="color:#FF6B35"></i> Most Popular</h2>
            <p class="section-subtitle">Auctions with the most bidding activity</p>
          </div>
          <button class="btn btn-ghost" onclick="App.navigate('auctions', {sort:'popular'})">
            View All <i class="fas fa-arrow-right"></i>
          </button>
        </div>
        <div class="auction-grid stagger-children" id="popularGrid">
          ${Utils.skeletonCards(4)}
        </div>
      </div>
    `;

    // Load data in parallel
    await Promise.all([
      loadStats(),
      loadCategories(),
      loadAuctions('endingSoonGrid', { sort: 'ending_soon', per_page: 4 }),
      loadAuctions('newestGrid',     { sort: 'newest',      per_page: 4 }),
      loadAuctions('popularGrid',    { sort: 'popular',     per_page: 4 }),
    ]);
  }

  async function loadStats() {
    try {
      const data = await API.auctions.stats();
      const heroStats = document.getElementById('heroStats');
      if (heroStats) {
        const vals = heroStats.querySelectorAll('.hero-stat-value');
        vals[0].textContent = data.active.toLocaleString();
        vals[1].textContent = data.total_bids.toLocaleString();
        vals[2].textContent = data.users.toLocaleString();
        vals[3].textContent = data.ended.toLocaleString();
      }

      const statsGrid = document.getElementById('statsGrid');
      if (statsGrid) {
        statsGrid.innerHTML = `
          <div class="stat-card">
            <div class="stat-icon purple"><i class="fas fa-gavel"></i></div>
            <div><div class="stat-value">${data.active}</div><div class="stat-label">Active Auctions</div></div>
          </div>
          <div class="stat-card">
            <div class="stat-icon orange"><i class="fas fa-hand-paper"></i></div>
            <div><div class="stat-value">${data.total_bids}</div><div class="stat-label">Total Bids Placed</div></div>
          </div>
          <div class="stat-card">
            <div class="stat-icon green"><i class="fas fa-trophy"></i></div>
            <div><div class="stat-value">${data.ended}</div><div class="stat-label">Completed Auctions</div></div>
          </div>
          <div class="stat-card">
            <div class="stat-icon blue"><i class="fas fa-users"></i></div>
            <div><div class="stat-value">${data.users}</div><div class="stat-label">Registered Users</div></div>
          </div>
        `;
      }
    } catch {}
  }

  async function loadCategories() {
    try {
      const data = await API.auctions.categories();
      const grid = document.getElementById('categoryGrid');
      if (!grid) return;
      grid.innerHTML = `
        <div class="category-pill" onclick="App.navigate('auctions')">
          <span class="category-pill-icon"><i class="fas fa-tag" style="color:#6B7280"></i></span>
          <span class="category-pill-name">All Items</span>
        </div>
        ${data.categories.map(c => `
          <div class="category-pill" onclick="App.navigate('auctions', {category: '${Utils.escapeHtml(c.name)}'})">
            <span class="category-pill-icon">${c.icon}</span>
            <span class="category-pill-name">${Utils.escapeHtml(c.name)}</span>
          </div>
        `).join('')}
      `;
    } catch {}
  }

  async function loadAuctions(gridId, params) {
    const grid = document.getElementById(gridId);
    if (!grid) return;
    try {
      // Get watchlist IDs for heart icons
      let watchingIds = new Set();
      if (Auth.isLoggedIn()) {
        try {
          const wl = await API.watchlist.list();
          watchingIds = new Set(wl.watchlist.map(w => w.id));
        } catch {}
      }

      const data = await API.auctions.list(params);
      if (!data.items || data.items.length === 0) {
        grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
          <div class="empty-state-icon"><i class="fas fa-search" style="color:#6B7280;font-size:2.5rem"></i></div>
          <h3>No auctions found</h3>
        </div>`;
        return;
      }
      grid.innerHTML = data.items.map(a => Utils.auctionCardHtml(a, watchingIds)).join('');
    } catch (err) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
        <p class="text-danger">Failed to load auctions</p>
      </div>`;
    }
  }

  return { render };
})();
