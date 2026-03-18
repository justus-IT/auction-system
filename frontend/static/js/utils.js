/**
 * utils.js — Shared utility functions: formatting, timers, DOM helpers.
 */

const Utils = (() => {

  /** Format a number as KSH currency. */
  function formatCurrency(amount) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'KES' }).format(amount);
  }

  /** Format a date string to human-readable. */
  function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + ' UTC');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  /** Return a "time ago" string from a UTC date string. */
  function timeAgo(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr + ' UTC');
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60)   return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400)return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }

  /** Escape HTML special characters to prevent XSS. */
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Build a countdown HTML string from seconds remaining. */
  function countdownHtml(seconds, compact = false) {
    if (seconds <= 0) return `<span class="tag tag-danger">Ended</span>`;
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    const urgent = seconds < 3600;

    if (compact) {
      if (d > 0) return `<span class="tag">${d}d ${h}h left</span>`;
      if (h > 0) return `<span class="tag tag-warning">${h}h ${m}m left</span>`;
      return `<span class="tag tag-danger">${m}m ${s}s left</span>`;
    }

    const units = d > 0
      ? [['d', d], ['h', h], ['m', m]]
      : [['h', h], ['m', m], ['s', s]];

    const html = units.map(([label, val]) => `
      <div class="countdown-unit">
        <span class="countdown-value">${String(val).padStart(2, '0')}</span>
        <span class="countdown-label">${label}</span>
      </div>
    `).join('<span class="countdown-sep">:</span>');

    return `<div class="countdown ${urgent ? 'urgent' : ''}">${html}</div>`;
  }

  /**
   * Start a live countdown timer on an element.
   * @param {HTMLElement} el - Element to update
   * @param {number} seconds - Initial seconds remaining
   * @param {Function} onEnd - Callback when timer reaches 0
   */
  function startCountdown(el, seconds, onEnd) {
    if (!el) return;
    let remaining = seconds;

    const tick = () => {
      if (remaining <= 0) {
        el.innerHTML = `<span class="tag tag-danger">Auction Ended</span>`;
        if (onEnd) onEnd();
        return;
      }
      el.innerHTML = countdownHtml(remaining);
      remaining--;
    };

    tick();
    const interval = setInterval(() => {
      remaining--;
      if (remaining <= 0) {
        clearInterval(interval);
        el.innerHTML = `<span class="tag tag-danger">Auction Ended</span>`;
        if (onEnd) onEnd();
      } else {
        el.innerHTML = countdownHtml(remaining);
      }
    }, 1000);

    return interval;
  }

  /** Get the image URL for an auction (with online fallback). */
  function auctionImageUrl(image, meta = {}) {
    if (Array.isArray(image)) {
      image = image[0] || '';
    }
    if (!image) return fallbackAuctionImage(meta);
    // If image is already a full URL (starts with http), return as-is
    if (image.startsWith('http://') || image.startsWith('https://')) {
      return image;
    }
    // Otherwise, treat as local file
    return `/uploads/${image}`;
  }

  function auctionImageUrls(auction, meta = {}) {
    const images = Array.isArray(auction?.images) && auction.images.length
      ? auction.images
      : (auction?.image ? [auction.image] : []);

    if (!images.length) {
      return [fallbackAuctionImage(meta)];
    }

    return images.map((image) => auctionImageUrl(image, meta));
  }

  function fallbackAuctionImage(meta = {}) {
    // Curated (stable) Unsplash images by category. Keeps UI attractive for items without uploads.
    const byCategory = {
      'Electronics': 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1200&q=70',
      'Fashion': 'https://images.unsplash.com/photo-1520975958225-4d7f6f3f7f4e?auto=format&fit=crop&w=1200&q=70',
      'Art & Collectibles': 'https://images.unsplash.com/photo-1541961017774-22349e4a1262?auto=format&fit=crop&w=1200&q=70',
      'Vehicles': 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=70',
      'Home & Garden': 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=70',
      'Sports & Outdoors': 'https://images.unsplash.com/photo-1521412644187-c49fa049e84d?auto=format&fit=crop&w=1200&q=70',
      'Jewelry & Watches': 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=1200&q=70',
      'Books & Media': 'https://images.unsplash.com/photo-1507842217343-583f7270bfba?auto=format&fit=crop&w=1200&q=70',
      'Toys & Hobbies': 'https://images.unsplash.com/photo-1611996575749-79a3a250f948?auto=format&fit=crop&w=1200&q=70',
      'Other': 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1200&q=70',
    };
    const cat = meta.category_name || meta.category || 'Other';
    return byCategory[cat] || byCategory['Other'];
  }

  /** Get a category icon (Font Awesome class). */
  function categoryIcon(name) {
    const icons = {
      'Electronics': '<i class="fas fa-laptop" style="color:#3B82F6"></i>',
      'Fashion': '<i class="fas fa-shirt" style="color:#EC4899"></i>',
      'Art & Collectibles': '<i class="fas fa-palette" style="color:#F59E0B"></i>',
      'Vehicles': '<i class="fas fa-car" style="color:#EF4444"></i>',
      'Home & Garden': '<i class="fas fa-home" style="color:#10B981"></i>',
      'Sports & Outdoors': '<i class="fas fa-basketball" style="color:#F97316"></i>',
      'Jewelry & Watches': '<i class="fas fa-ring" style="color:#A855F7"></i>',
      'Books & Media': '<i class="fas fa-book" style="color:#8B5CF6"></i>',
      'Toys & Hobbies': '<i class="fas fa-gamepad" style="color:#06B6D4"></i>',
      'Other': '<i class="fas fa-box" style="color:#6B7280"></i>',
    };
    return icons[name] || '<i class="fas fa-tag" style="color:#6B7280"></i>';
  }

  /** Debounce a function call. */
  function debounce(fn, delay = 300) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  /** Show/hide the page loader. */
  function setLoading(show) {
    const loader = document.getElementById('pageLoader');
    if (loader) loader.style.display = show ? 'flex' : 'none';
  }

  /** Render skeleton cards for loading state. */
  function skeletonCards(count = 6) {
    return Array(count).fill(0).map(() => `
      <div class="skeleton skeleton-card"></div>
    `).join('');
  }

  /** Scroll to top smoothly. */
  function scrollTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Get query param from URL. */
  function getParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  /** Build auction status badge HTML. */
  function statusBadge(auction) {
    if (auction.status === 'ended') {
      return `<span class="auction-card-badge badge-ended">Ended</span>`;
    }
    if (auction.seconds_remaining < 3600) {
      return `<span class="auction-card-badge badge-ending">Ending Soon</span>`;
    }
    return `<span class="auction-card-badge badge-active">Active</span>`;
  }

  /** Build an auction card HTML. */
  function auctionCardHtml(auction, watchingIds = new Set()) {
    const imgUrl = auctionImageUrl(auction.images?.length ? auction.images : auction.image, { category_name: auction.category_name, title: auction.title });
    const isWatching = watchingIds.has(auction.id);

    const imageHtml = imgUrl
      ? `<img src="${imgUrl}" alt="${escapeHtml(auction.title)}" loading="lazy" />`
      : `<div class="placeholder-img">${categoryIcon(auction.category_name)}</div>`;

    const user = Auth.getUser();
    const watchBtn = user ? `
      <button class="watchlist-btn ${isWatching ? 'active' : ''}"
              onclick="event.stopPropagation(); toggleWatch(${auction.id}, this)"
              title="${isWatching ? 'Remove from watchlist' : 'Add to watchlist'}">
        <i class="fa${isWatching ? 's' : 'r'} fa-heart"></i>
      </button>
    ` : '';

    return `
      <div class="auction-card" onclick="App.navigate('auction', {id: ${auction.id}})">
        <div class="auction-card-image">
          ${imageHtml}
          ${statusBadge(auction)}
          ${auction.category_name ? `<span class="badge-category">${categoryIcon(auction.category_name)} ${escapeHtml(auction.category_name)}</span>` : ''}
          ${watchBtn}
          ${Array.isArray(auction.images) && auction.images.length > 1
            ? `<span class="tag" style="position:absolute;bottom:0.75rem;right:0.75rem;background:rgba(15,23,42,0.8);color:#fff">${auction.images.length} photos</span>`
            : ''}
        </div>
        <div class="auction-card-body">
          <div class="auction-card-title">${escapeHtml(auction.title)}</div>
          <div class="auction-card-seller">
            <i class="fas fa-user-circle"></i> ${escapeHtml(auction.seller_name || '')}
            ${auction.bid_count > 5 ? `<span class="trending-badge"><i class="fas fa-fire" style="color:#FF6B35"></i> Hot</span>` : ''}
          </div>
          <div class="auction-card-price">
            <div>
              <div class="price-label">Current Bid</div>
              <div class="price-value">${formatCurrency(auction.current_price)}</div>
              <div class="bid-count">${auction.bid_count || 0} bid${auction.bid_count !== 1 ? 's' : ''}</div>
            </div>
            <div style="text-align:right">
              ${auction.status === 'ended'
                ? `<span class="tag tag-danger">Ended</span>`
                : countdownHtml(auction.seconds_remaining, true)}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  return {
    formatCurrency, formatDate, timeAgo, escapeHtml,
    countdownHtml, startCountdown, auctionImageUrl, auctionImageUrls, categoryIcon,
    debounce, setLoading, skeletonCards, scrollTop, getParam,
    statusBadge, auctionCardHtml,
  };
})();


/** Global watchlist toggle (used in auction cards) */
async function toggleWatch(auctionId, btn) {
  if (!Auth.isLoggedIn()) {
    App.navigate('login');
    return;
  }
  const isActive = btn.classList.contains('active');
  try {
    if (isActive) {
      await API.watchlist.remove(auctionId);
      btn.classList.remove('active');
      btn.innerHTML = '<i class="far fa-heart"></i>';
      Toast.show('Removed from watchlist', 'info');
    } else {
      await API.watchlist.add(auctionId);
      btn.classList.add('active');
      btn.innerHTML = '<i class="fas fa-heart"></i>';
      Toast.show('Added to watchlist! ❤️', 'success');
    }
  } catch (err) {
    Toast.show(err.message || 'Failed to update watchlist', 'error');
  }
}
