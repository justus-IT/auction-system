/**
 * watchlist.js — User's saved/watched auctions page.
 */

const WatchlistPage = (() => {

  async function render(container) {
    if (!Auth.isLoggedIn()) { App.navigate('login'); return; }

    container.innerHTML = `<div class="page"><div class="page-loader"><div class="loader-spinner"></div></div></div>`;

    try {
      const data = await API.watchlist.list();
      const items = data.watchlist;

      container.innerHTML = `
        <div class="page">
          <div class="section-header">
            <div>
              <h1 class="section-title"><i class="fas fa-heart" style="color:#EF4444"></i> My Watchlist</h1>
              <p class="section-subtitle">Auctions you're keeping an eye on (${items.length} items)</p>
            </div>
            <button class="btn btn-ghost" onclick="App.navigate('auctions')">
              <i class="fas fa-search"></i> Find More
            </button>
          </div>

          ${items.length === 0 ? `
            <div class="empty-state">
              <div class="empty-state-icon"><i class="fas fa-heart" style="color:#EF4444;font-size:2.5rem"></i></div>
              <h3>Your watchlist is empty</h3>
              <p>Save auctions you're interested in by clicking the heart icon on any listing</p>
              <button class="btn btn-primary" onclick="App.navigate('auctions')">
                <i class="fas fa-search"></i> Browse Auctions
              </button>
            </div>
          ` : `
            <div class="auction-grid stagger-children" id="watchlistGrid">
              ${items.map(a => Utils.auctionCardHtml(a, new Set(items.map(i => i.id)))).join('')}
            </div>
          `}
        </div>
      `;
    } catch (err) {
      container.innerHTML = `<div class="page"><div class="empty-state">
        <p class="text-danger">${Utils.escapeHtml(err.message)}</p>
      </div></div>`;
    }
  }

  return { render };
})();
