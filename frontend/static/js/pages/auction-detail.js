/**
 * auction-detail.js - Full auction detail page with live bidding and countdown.
 */

const AuctionDetailPage = (() => {
  let _socket = null;
  let _auctionId = null;
  let _countdownInterval = null;
  let _pollInterval = null;
  let _galleryImages = [];
  let _galleryIndex = 0;

  async function render(container, params = {}) {
    _cleanup();
    _auctionId = params.id;
    if (!_auctionId) {
      App.navigate('auctions');
      return;
    }

    container.innerHTML = `<div class="page"><div class="page-loader"><div class="loader-spinner"></div></div></div>`;

    try {
      const data = await API.auctions.get(_auctionId);
      const { auction, bids, watching } = data;
      _renderPage(container, auction, bids, watching);
      _startRealtime(auction);
      _trackView(auction.id);
    } catch (err) {
      container.innerHTML = `<div class="page">
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fas fa-search-minus" style="color:#6B7280;font-size:2.5rem"></i></div>
          <h3>Auction not found</h3>
          <p>${Utils.escapeHtml(err.message || 'This auction may have been removed.')}</p>
          <button class="btn btn-primary" onclick="App.navigate('auctions')">Browse Auctions</button>
        </div>
      </div>`;
    }
  }

  function _renderPage(container, auction, bids, watching) {
    const user = Auth.getUser();
    const isOwner = user && user.id === auction.seller_id;
    const isEnded = auction.status === 'ended';
    const imgUrls = Utils.auctionImageUrls(auction, { category_name: auction.category_name, title: auction.title });
    _galleryImages = imgUrls;
    _galleryIndex = 0;
    const minNext = auction.current_price + auction.min_increment;

    container.innerHTML = `
      <div class="page">
        <div class="breadcrumb">
          <a onclick="App.navigate('home')">Home</a>
          <span class="sep">/</span>
          <a onclick="App.navigate('auctions')">Auctions</a>
          <span class="sep">/</span>
          ${auction.category_name ? `<a onclick="App.navigate('auctions',{category:'${Utils.escapeHtml(auction.category_name)}'})">
            ${auction.category_icon || ''} ${Utils.escapeHtml(auction.category_name)}</a><span class="sep">/</span>` : ''}
          <span class="current">${Utils.escapeHtml(auction.title)}</span>
        </div>

        <div class="auction-detail-grid">
          <div>
            ${imgUrls[0]
              ? `
                <img src="${imgUrls[0]}" alt="${Utils.escapeHtml(auction.title)}" class="auction-main-image" id="auctionMainImage" />
                ${imgUrls.length > 1 ? `
                  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:0.75rem;margin-top:0.75rem">
                    ${imgUrls.map((url, index) => `
                      <button type="button"
                              onclick="AuctionDetailPage.selectImage(${index})"
                              style="padding:0;border:${index === 0 ? '2px solid var(--primary)' : '1px solid var(--border-color)'};border-radius:10px;overflow:hidden;background:transparent;cursor:pointer"
                              id="auctionThumb${index}">
                        <img src="${url}" alt="${Utils.escapeHtml(auction.title)} photo ${index + 1}" style="width:100%;height:82px;object-fit:cover;display:block" />
                      </button>
                    `).join('')}
                  </div>
                ` : ''}
              `
              : `<div class="auction-placeholder-large">${Utils.categoryIcon(auction.category_name)}</div>`}

            <div class="card mt-2">
              <div class="card-header" style="display:flex;justify-content:space-between;align-items:center">
                <span>Item Description</span>
                <div style="display:flex;gap:0.5rem;align-items:center">
                  <span class="tag"><i class="fas fa-eye"></i> <span id="auctionViewCount">${auction.view_count || 0}</span> views</span>
                  ${auction.category_name ? `<span class="tag tag-primary">${auction.category_icon} ${Utils.escapeHtml(auction.category_name)}</span>` : ''}
                </div>
              </div>
              <div class="card-body">
                <p style="white-space:pre-wrap;line-height:1.7;color:var(--text-secondary)">${Utils.escapeHtml(auction.description)}</p>
                <hr class="divider" />
                <div style="display:flex;gap:1rem;flex-wrap:wrap;font-size:0.875rem;color:var(--text-muted)">
                  <span><i class="fas fa-user-circle"></i> Seller:
                    <a onclick="App.navigate('user', {id:${auction.seller_id}})" style="color:var(--primary)">
                      ${Utils.escapeHtml(auction.seller_name)}
                    </a>
                  </span>
                  <span><i class="fas fa-calendar"></i> Listed: ${Utils.formatDate(auction.created_at)}</span>
                  <span><i class="fas fa-clock"></i> Ends: ${Utils.formatDate(auction.end_time)}</span>
                </div>
              </div>
            </div>

            <div class="card mt-2">
              <div class="card-header" style="display:flex;justify-content:space-between;align-items:center">
                <span><i class="fas fa-history"></i> Bid History
                  <span class="tag tag-primary" style="margin-left:0.5rem" id="bidCountTag">${auction.bid_count} bids</span>
                </span>
                <span class="live-dot" id="liveDot">LIVE</span>
              </div>
              <div class="card-body" style="padding:0">
                <div id="bidHistoryContainer">
                  ${_renderBidTable(bids)}
                </div>
              </div>
            </div>
          </div>

          <div>
            <div class="bid-panel">
              <div style="display:flex;justify-content:space-between;gap:0.75rem;align-items:flex-start">
                <h1 style="font-size:1.2rem;font-weight:700;line-height:1.3">${Utils.escapeHtml(auction.title)}</h1>
                <button class="btn btn-ghost btn-sm" onclick="AuctionDetailPage.copyLink(${auction.id})" title="Copy link">
                  <i class="fas fa-link"></i>
                </button>
              </div>

              <div style="margin-top:1rem">
                <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em">
                  ${isEnded ? 'Final Price' : 'Current Bid'}
                </div>
                <div class="current-price-large" id="currentPrice">${Utils.formatCurrency(auction.current_price)}</div>
                <div style="font-size:0.8rem;color:var(--text-muted)">
                  Starting price: ${Utils.formatCurrency(auction.starting_price)} &bull;
                  Min increment: ${Utils.formatCurrency(auction.min_increment)}
                  ${auction.reserve_price ? ` &bull; Reserve: ${Utils.formatCurrency(auction.reserve_price)}` : ''}
                </div>
              </div>

              <div style="margin:1rem 0" id="countdownContainer">
                ${isEnded
                  ? `<span class="tag tag-danger" style="font-size:0.9rem">Auction Ended</span>`
                  : Utils.countdownHtml(auction.seconds_remaining)}
              </div>

              ${isEnded ? _renderEndedPanel(auction) : _renderBidForm(auction, user, isOwner, minNext, watching)}
            </div>

            ${isOwner && !isEnded ? `
              <div class="card mt-2">
                <div class="card-header">Manage Your Auction</div>
                <div class="card-body" style="display:flex;flex-direction:column;gap:0.5rem">
                  <button class="btn btn-ghost btn-full" onclick="AuctionDetailPage.editAuction(${auction.id})">
                    <i class="fas fa-edit"></i> Edit Auction
                  </button>
                  <button class="btn btn-danger btn-full" onclick="AuctionDetailPage.deleteAuction(${auction.id})">
                    <i class="fas fa-trash"></i> Delete Auction
                  </button>
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;

    if (!isEnded) {
      const countdownEl = document.getElementById('countdownContainer');
      _countdownInterval = Utils.startCountdown(countdownEl, auction.seconds_remaining, () => {
        setTimeout(() => render(document.getElementById('mainContent'), { id: _auctionId }), 2000);
      });
    }
  }

  function _renderBidForm(auction, user, isOwner, minNext, watching) {
    if (!user) {
      return `
        <div class="alert alert-info mt-2">
          <i class="fas fa-info-circle"></i>
          <div><strong>Sign in to bid</strong><br/>
          <a onclick="App.navigate('login')" style="color:var(--primary)">Sign in</a> or
          <a onclick="App.navigate('register')" style="color:var(--primary)">create an account</a> to place a bid.</div>
        </div>
      `;
    }
    if (isOwner) {
      return `<div class="alert alert-warning mt-2"><i class="fas fa-ban"></i> You cannot bid on your own auction.</div>`;
    }
    return `
      <div id="bidFormArea">
        <div class="bid-input-group">
          <input type="number" id="bidAmount" min="${minNext}" step="${auction.min_increment}"
                 value="${minNext.toFixed(2)}" placeholder="${minNext.toFixed(2)}" />
          <button class="btn btn-accent btn-lg" onclick="AuctionDetailPage.placeBid(${auction.id})" id="bidBtn">
            <i class="fas fa-gavel"></i> Bid
          </button>
        </div>
        <p style="font-size:0.78rem;color:var(--text-muted);margin-top:0.5rem">
          Minimum bid: <strong>${Utils.formatCurrency(minNext)}</strong>
        </p>
        <div id="bidError" class="form-error hidden"></div>
      </div>

      <hr class="divider" />

      <button class="btn btn-ghost btn-full" id="watchBtn"
              onclick="AuctionDetailPage.toggleWatch(${auction.id})"
              style="margin-top:0.5rem">
        <i class="fa${watching ? 's' : 'r'} fa-heart" style="color:var(--danger)"></i>
        ${watching ? 'Remove from Watchlist' : 'Add to Watchlist'}
      </button>
    `;
  }

  function _renderEndedPanel(auction) {
    if (auction.winner_id) {
      const user = Auth.getUser();
      const isWinner = user && user.id === auction.winner_id;
      return `
        <div class="winner-banner mt-2">
          <div style="font-size:1.5rem"><i class="fas fa-trophy" style="color:#F59E0B"></i></div>
          <div style="font-weight:700;font-size:1.1rem">${isWinner ? 'You Won!' : 'Auction Ended'}</div>
          <div style="font-size:0.875rem;opacity:.85">
            ${isWinner ? 'Congratulations on winning this auction!' : `Final price: ${Utils.formatCurrency(auction.current_price)}`}
          </div>
        </div>
      `;
    }

    if (auction.reserve_price) {
      return `<div class="alert alert-warning mt-2"><i class="fas fa-info-circle"></i> This auction ended without meeting the reserve price.</div>`;
    }

    return `<div class="alert alert-warning mt-2"><i class="fas fa-info-circle"></i> This auction ended with no bids.</div>`;
  }

  function _renderBidTable(bids) {
    if (!bids || bids.length === 0) {
      return `<div class="empty-state" style="padding:2rem">
        <div class="empty-state-icon"><i class="fas fa-bullseye" style="color:#F59E0B;font-size:2.5rem"></i></div>
        <p>No bids yet - be the first to bid!</p>
      </div>`;
    }

    const rows = bids.map((b, i) => `
      <tr>
        <td>${i === 0 ? '<span class="winner-crown"><i class="fas fa-crown" style="color:#F59E0B"></i> Leading</span>' : `#${i + 1}`}</td>
        <td><strong>${Utils.escapeHtml(b.username)}</strong></td>
        <td class="${i === 0 ? 'bid-winner' : ''}">${Utils.formatCurrency(b.amount)}</td>
        <td style="color:var(--text-muted)">${Utils.timeAgo(b.created_at)}</td>
      </tr>
    `).join('');

    return `
      <table class="bid-table">
        <thead><tr><th>Rank</th><th>Bidder</th><th>Amount</th><th>Time</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  async function placeBid(auctionId) {
    const input = document.getElementById('bidAmount');
    const errEl = document.getElementById('bidError');
    const btn = document.getElementById('bidBtn');
    if (!input) return;

    const amount = parseFloat(input.value);
    if (Number.isNaN(amount) || amount <= 0) {
      if (errEl) {
        errEl.textContent = 'Please enter a valid amount';
        errEl.classList.remove('hidden');
      }
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Placing...';
    if (errEl) errEl.classList.add('hidden');

    try {
      const data = await API.bids.place(auctionId, amount);
      Toast.show(data.message, 'success', 'Bid placed');

      const priceEl = document.getElementById('currentPrice');
      if (priceEl) {
        priceEl.textContent = Utils.formatCurrency(data.current_price);
        priceEl.classList.add('bid-flash');
        setTimeout(() => priceEl.classList.remove('bid-flash'), 600);
      }

      const countTag = document.getElementById('bidCountTag');
      if (countTag) countTag.textContent = `${data.bid_count} bids`;

      const auctionData = await API.auctions.get(auctionId);
      const newMin = auctionData.auction.current_price + auctionData.auction.min_increment;
      input.value = newMin.toFixed(2);
      input.min = newMin;

      const histEl = document.getElementById('bidHistoryContainer');
      if (histEl) {
        const histData = await API.bids.history(auctionId);
        histEl.innerHTML = _renderBidTable(histData.bids);
      }

      Auth.loadNotifications();
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Failed to place bid';
        errEl.classList.remove('hidden');
      }
      Toast.show(err.message || 'Failed to place bid', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-gavel"></i> Bid';
    }
  }

  async function toggleWatch(auctionId) {
    if (!Auth.isLoggedIn()) {
      App.navigate('login');
      return;
    }

    const btn = document.getElementById('watchBtn');
    const isWatching = btn?.innerHTML.includes('fa-heart') && btn.innerHTML.includes('fas');
    try {
      if (isWatching) {
        await API.watchlist.remove(auctionId);
        if (btn) btn.innerHTML = '<i class="far fa-heart" style="color:var(--danger)"></i> Add to Watchlist';
        Toast.show('Removed from watchlist', 'info');
      } else {
        await API.watchlist.add(auctionId);
        if (btn) btn.innerHTML = '<i class="fas fa-heart" style="color:var(--danger)"></i> Remove from Watchlist';
        Toast.show('Added to watchlist!', 'success');
      }
    } catch (err) {
      Toast.show(err.message || 'Failed to update watchlist', 'error');
    }
  }

  function editAuction(auctionId) {
    App.navigate('create-auction', { edit: auctionId });
  }

  async function deleteAuction(auctionId) {
    const confirmed = await Modal.confirm(
      'Are you sure you want to delete this auction? This action cannot be undone.',
      'Delete Auction',
      true,
    );
    if (!confirmed) return;

    try {
      await API.auctions.delete(auctionId);
      Toast.show('Auction deleted successfully', 'success');
      App.navigate('my-auctions');
    } catch (err) {
      Toast.show(err.message || 'Cannot delete auction', 'error');
    }
  }

  async function copyLink(auctionId) {
    const url = `${location.origin}#auction?id=${auctionId}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      Toast.show('Link copied to clipboard', 'success');
    } catch {
      Toast.show('Could not copy link', 'error');
    }
  }

  async function _trackView(auctionId) {
    try {
      const data = await API.auctions.trackView(auctionId);
      const viewEl = document.getElementById('auctionViewCount');
      if (viewEl && typeof data.view_count === 'number') {
        viewEl.textContent = data.view_count;
      }
    } catch {}
  }

  function _startRealtime(auction) {
    if (auction.status !== 'active') return;

    try {
      if (typeof io !== 'undefined') {
        _socket = io();
        _socket.emit('join_auction', { auction_id: auction.id });
        _socket.on('bid_update', (data) => {
          if (data.auction_id !== auction.id) return;

          const priceEl = document.getElementById('currentPrice');
          if (priceEl) {
            priceEl.textContent = Utils.formatCurrency(data.current_price);
            priceEl.classList.add('bid-flash');
            setTimeout(() => priceEl.classList.remove('bid-flash'), 600);
          }

          const countTag = document.getElementById('bidCountTag');
          if (countTag) countTag.textContent = `${data.bid_count} bids`;

          API.bids.history(auction.id).then((response) => {
            const histEl = document.getElementById('bidHistoryContainer');
            if (histEl) histEl.innerHTML = _renderBidTable(response.bids);
          }).catch(() => {});

          const input = document.getElementById('bidAmount');
          if (input) {
            const newMin = data.current_price + auction.min_increment;
            input.value = newMin.toFixed(2);
            input.min = newMin;
          }

          Toast.show(`${data.bidder} bid ${Utils.formatCurrency(data.current_price)}`, 'info', 'New bid');
          Auth.loadNotifications();
        });
      }
    } catch {}

    _pollInterval = setInterval(async () => {
      try {
        const response = await API.auctions.get(auction.id);
        const priceEl = document.getElementById('currentPrice');
        if (priceEl && response.auction.current_price !== auction.current_price) {
          priceEl.textContent = Utils.formatCurrency(response.auction.current_price);
          auction.current_price = response.auction.current_price;
        }
      } catch {}
    }, 15000);
  }

  function _cleanup() {
    if (_countdownInterval) {
      clearInterval(_countdownInterval);
      _countdownInterval = null;
    }
    if (_pollInterval) {
      clearInterval(_pollInterval);
      _pollInterval = null;
    }
    if (_socket) {
      try {
        _socket.emit('leave_auction', { auction_id: _auctionId });
        _socket.disconnect();
      } catch {}
      _socket = null;
    }
  }

  function selectImage(index) {
    const image = _galleryImages[index];
    const mainImage = document.getElementById('auctionMainImage');
    if (!image || !mainImage) return;

    _galleryIndex = index;
    mainImage.src = image;
    _galleryImages.forEach((_, thumbIndex) => {
      const thumb = document.getElementById(`auctionThumb${thumbIndex}`);
      if (thumb) {
        thumb.style.border = thumbIndex === index
          ? '2px solid var(--primary)'
          : '1px solid var(--border-color)';
      }
    });
  }

  return { render, placeBid, toggleWatch, editAuction, deleteAuction, copyLink, selectImage, _cleanup };
})();
