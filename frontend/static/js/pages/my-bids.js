/**
 * my-bids.js — Bidder's bid history and wins dashboard.
 */

const MyBidsPage = (() => {

  async function render(container) {
    if (!Auth.isLoggedIn()) { App.navigate('login'); return; }

    container.innerHTML = `<div class="page"><div class="page-loader"><div class="loader-spinner"></div></div></div>`;

    try {
      const data = await API.auctions.myBids();
      const bids = data.bids;

      const winning = bids.filter(b => b.is_winning && b.status === 'active');
      const won     = bids.filter(b => b.winner_id === Auth.getUser().id && b.status === 'ended');
      const lost    = bids.filter(b => b.status === 'ended' && b.winner_id !== Auth.getUser().id);

      // Deduplicate by auction_id for summary
      const uniqueAuctions = [...new Map(bids.map(b => [b.auction_id, b])).values()];

      container.innerHTML = `
        <div class="page">
          <div class="section-header">
            <div>
              <h1 class="section-title">My Bids</h1>
              <p class="section-subtitle">Track your bidding activity and wins</p>
            </div>
            <button class="btn btn-primary" onclick="App.navigate('auctions')">
              <i class="fas fa-search"></i> Find Auctions
            </button>
          </div>

          <div class="stats-grid" style="margin-bottom:2rem">
            <div class="stat-card">
              <div class="stat-icon purple"><i class="fas fa-hand-paper"></i></div>
              <div><div class="stat-value">${bids.length}</div><div class="stat-label">Total Bids</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon green"><i class="fas fa-crown"></i></div>
              <div><div class="stat-value">${winning.length}</div><div class="stat-label">Currently Winning</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon orange"><i class="fas fa-trophy"></i></div>
              <div><div class="stat-value">${won.length}</div><div class="stat-label">Auctions Won</div></div>
            </div>
            <div class="stat-card">
              <div class="stat-icon blue"><i class="fas fa-gavel"></i></div>
              <div><div class="stat-value">${uniqueAuctions.length}</div><div class="stat-label">Auctions Bid On</div></div>
            </div>
          </div>

          <div class="tabs">
            <button class="tab-btn active" onclick="MyBidsPage.switchTab('all', this)">All Bids (${bids.length})</button>
            <button class="tab-btn" onclick="MyBidsPage.switchTab('winning', this)">Winning (${winning.length})</button>
            <button class="tab-btn" onclick="MyBidsPage.switchTab('won', this)">Won (${won.length})</button>
            <button class="tab-btn" onclick="MyBidsPage.switchTab('lost', this)">Lost (${lost.length})</button>
          </div>

          <div id="myBidsContent">
            ${_renderBidList(bids)}
          </div>
        </div>
      `;

      window._myBids = { all: bids, winning, won, lost };

    } catch (err) {
      container.innerHTML = `<div class="page"><div class="empty-state">
        <p class="text-danger">${Utils.escapeHtml(err.message)}</p>
      </div></div>`;
    }
  }

  function switchTab(tab, btn) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const content = document.getElementById('myBidsContent');
    const data = window._myBids || {};
    content.innerHTML = _renderBidList(data[tab] || []);
  }

  function _renderBidList(bids) {
    if (!bids.length) {
      return `<div class="empty-state">
        <div class="empty-state-icon"><i class="fas fa-bullseye" style="color:#F59E0B;font-size:2.5rem"></i></div>
        <h3>No bids here</h3>
        <p>Start bidding on auctions you love</p>
        <button class="btn btn-primary" onclick="App.navigate('auctions')">Browse Auctions</button>
      </div>`;
    }

    const uid = Auth.getUser().id;
    return `
      <div class="card">
        <table class="bid-table">
          <thead>
            <tr><th>Auction</th><th>Your Bid</th><th>Current Price</th><th>Status</th><th>Time</th></tr>
          </thead>
          <tbody>
            ${bids.map(b => {
              const isWinner = b.winner_id === uid;
              const isWinning = b.is_winning && b.status === 'active';
              return `
                <tr onclick="App.navigate('auction',{id:${b.auction_id}})" style="cursor:pointer">
                  <td>
                    <div style="display:flex;align-items:center;gap:0.75rem">
                      ${b.image ? `<img src="/uploads/${b.image}" style="width:40px;height:40px;object-fit:cover;border-radius:6px" />` : ''}
                      <strong>${Utils.escapeHtml(b.title)}</strong>
                    </div>
                  </td>
                  <td class="text-primary fw-bold">${Utils.formatCurrency(b.amount)}</td>
                  <td>${Utils.formatCurrency(b.current_price)}</td>
                  <td>
                    ${b.status === 'ended'
                      ? (isWinner
                          ? `<span class="winner-crown"><i class="fas fa-trophy" style="color:#F59E0B"></i> Won!</span>`
                          : `<span class="tag tag-danger">Lost</span>`)
                      : (isWinning
                          ? `<span class="status-pill status-active"><i class="fas fa-crown" style="color:#F59E0B"></i> Winning</span>`
                          : `<span class="tag tag-warning">Outbid</span>`)}
                  </td>
                  <td style="color:var(--text-muted);font-size:0.8rem">${Utils.timeAgo(b.created_at)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  return { render, switchTab };
})();
