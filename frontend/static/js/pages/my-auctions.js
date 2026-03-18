/**
 * my-auctions.js — Seller's auction management dashboard.
 */

const MyAuctionsPage = (() => {

  async function render(container) {
    if (!Auth.isLoggedIn()) { App.navigate('login'); return; }

    container.innerHTML = `<div class="page"><div class="page-loader"><div class="loader-spinner"></div></div></div>`;

    try {
      const data = await API.auctions.myListings();
      const auctions = data.auctions;

      const active  = auctions.filter(a => a.status === 'active');
      const ended   = auctions.filter(a => a.status === 'ended');

      container.innerHTML = `
        <div class="page">
          <div class="section-header">
            <div>
              <h1 class="section-title">My Auctions</h1>
              <p class="section-subtitle">Manage your listings and track performance</p>
            </div>
            <button class="btn btn-primary" onclick="App.navigate('create-auction')">
              <i class="fas fa-plus"></i> New Auction
            </button>
          </div>

          <!-- Summary stats -->
          <div class="stats-grid" style="margin-bottom:2rem">
            <div class="stat-card">
              <div class="stat-icon purple"><i class="fas fa-gavel"></i></div>
              <div><div class="stat-value">${auctions.length}</div><div class="stat-label">Total Listings</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon green"><i class="fas fa-check-circle"></i></div>
              <div><div class="stat-value">${active.length}</div><div class="stat-label">Active</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon orange"><i class="fas fa-flag-checkered"></i></div>
              <div><div class="stat-value">${ended.length}</div><div class="stat-label">Completed</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon blue"><i class="fas fa-hand-paper"></i></div>
              <div><div class="stat-value">${auctions.reduce((s,a) => s + (a.bid_count||0), 0)}</div><div class="stat-label">Total Bids</div></div>
            </div>
          </div>

          <div class="tabs">
            <button class="tab-btn active" onclick="MyAuctionsPage.switchTab('active', this)">
              Active (${active.length})
            </button>
            <button class="tab-btn" onclick="MyAuctionsPage.switchTab('ended', this)">
              Completed (${ended.length})
            </button>
            <button class="tab-btn" onclick="MyAuctionsPage.switchTab('all', this)">
              All (${auctions.length})
            </button>
          </div>

          <div id="myAuctionsContent">
            ${_renderAuctionList(active)}
          </div>
        </div>
      `;

      window._myAuctions = { active, ended, all: auctions };

    } catch (err) {
      container.innerHTML = `<div class="page"><div class="empty-state">
        <p class="text-danger">${Utils.escapeHtml(err.message)}</p>
      </div></div>`;
    }
  }

  function switchTab(tab, btn) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const content = document.getElementById('myAuctionsContent');
    const data = window._myAuctions || {};
    content.innerHTML = _renderAuctionList(data[tab] || []);
  }

  function _renderAuctionList(auctions) {
    if (!auctions.length) {
      return `<div class="empty-state">
        <div class="empty-state-icon"><i class="fas fa-tag" style="color:#6B7280;font-size:2.5rem"></i></div>
        <h3>No auctions here</h3>
        <p>Create your first auction listing to start selling</p>
        <button class="btn btn-primary" onclick="App.navigate('create-auction')">
          <i class="fas fa-plus"></i> Create Auction
        </button>
      </div>`;
    }

    return `
      <div class="card">
        <table class="bid-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Current Price</th>
              <th>Bids</th>
              <th>Status</th>
              <th>Ends</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${auctions.map(a => `
              <tr>
                <td>
                  <div style="display:flex;align-items:center;gap:0.75rem">
                    ${a.image
                      ? `<img src="/uploads/${a.image}" style="width:48px;height:48px;object-fit:cover;border-radius:8px" />`
                      : `<div style="width:48px;height:48px;background:var(--bg-input);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:1.5rem">${Utils.categoryIcon(a.category_name)}</div>`}
                    <div>
                      <div style="font-weight:600;cursor:pointer;color:var(--primary)"
                           onclick="App.navigate('auction',{id:${a.id}})">${Utils.escapeHtml(a.title)}</div>
                      <div style="font-size:0.75rem;color:var(--text-muted)">${a.category_name || 'Uncategorized'}</div>
                    </div>
                  </div>
                </td>
                <td class="text-primary fw-bold">${Utils.formatCurrency(a.current_price)}</td>
                <td>${a.bid_count || 0}</td>
                <td>
                  ${a.status === 'active'
                    ? (a.seconds_remaining < 3600
                        ? `<span class="status-pill status-ending">⏰ Ending Soon</span>`
                        : `<span class="status-pill status-active">● Active</span>`)
                    : `<span class="status-pill status-ended">✓ Ended</span>`}
                </td>
                <td style="font-size:0.8rem;color:var(--text-muted)">${Utils.formatDate(a.end_time)}</td>
                <td>
                  <div style="display:flex;gap:0.4rem">
                    <button class="btn btn-sm btn-ghost" onclick="App.navigate('auction',{id:${a.id}})" title="View">
                      <i class="fas fa-eye"></i>
                    </button>
                    ${a.status === 'active' && (a.bid_count || 0) === 0 ? `
                      <button class="btn btn-sm btn-ghost" onclick="App.navigate('create-auction',{edit:${a.id}})" title="Edit">
                        <i class="fas fa-edit"></i>
                      </button>
                      <button class="btn btn-sm btn-danger" onclick="MyAuctionsPage.deleteAuction(${a.id})" title="Delete">
                        <i class="fas fa-trash"></i>
                      </button>
                    ` : ''}
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async function deleteAuction(id) {
    const confirmed = await Modal.confirm('Delete this auction? This cannot be undone.', 'Delete Auction', true);
    if (!confirmed) return;
    try {
      await API.auctions.delete(id);
      Toast.show('Auction deleted', 'success');
      render(document.getElementById('mainContent'));
    } catch (err) {
      Toast.show(err.message || 'Cannot delete', 'error');
    }
  }

  return { render, switchTab, deleteAuction };
})();
