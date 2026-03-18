/**
 * profile.js — User profile page (own profile + public profiles).
 */

const ProfilePage = (() => {

  async function render(container, params = {}) {
    const userId = params.id;

    // If no ID, show own profile (must be logged in)
    if (!userId && !Auth.isLoggedIn()) {
      App.navigate('login');
      return;
    }

    container.innerHTML = `<div class="page"><div class="page-loader"><div class="loader-spinner"></div></div></div>`;

    try {
      const targetId = userId || Auth.getUser().id;
      const data = await API.auth.publicProfile(targetId);
      const { user, auctions, bids, wins } = data;
      const isOwnProfile = Auth.isLoggedIn() && Auth.getUser().id === user.id;

      container.innerHTML = `
        <div class="page">
          <!-- Profile header -->
          <div class="profile-header">
            ${user.avatar
              ? `<img src="/uploads/${user.avatar}" class="profile-avatar" alt="${Utils.escapeHtml(user.username)}" />`
              : `<div class="profile-avatar-placeholder">${user.username[0].toUpperCase()}</div>`}
            <div style="flex:1">
              <div class="profile-name">${Utils.escapeHtml(user.username)}</div>
              <div class="profile-bio">${user.bio ? Utils.escapeHtml(user.bio) : '<em style="color:var(--text-muted)">No bio yet</em>'}</div>
              <div class="profile-meta">
                <span><i class="fas fa-calendar-alt"></i> Joined ${Utils.formatDate(user.created_at)}</span>
                <span><i class="fas fa-gavel"></i> ${auctions.length} listings</span>
                <span><i class="fas fa-hand-paper"></i> ${bids.length} bids</span>
                <span><i class="fas fa-trophy"></i> ${wins.length} wins</span>
              </div>
            </div>
            ${isOwnProfile ? `
              <button class="btn btn-ghost" onclick="ProfilePage.openEditModal()">
                <i class="fas fa-edit"></i> Edit Profile
              </button>
            ` : ''}
          </div>

          <!-- Tabs -->
          <div class="tabs">
            <button class="tab-btn active" onclick="ProfilePage.switchTab('listings', this)">
              <i class="fas fa-gavel"></i> Listings (${auctions.length})
            </button>
            <button class="tab-btn" onclick="ProfilePage.switchTab('bids', this)">
              <i class="fas fa-hand-paper"></i> Recent Bids
            </button>
            <button class="tab-btn" onclick="ProfilePage.switchTab('wins', this)">
              <i class="fas fa-trophy"></i> Wins (${wins.length})
            </button>
          </div>

          <!-- Tab content -->
          <div id="tabContent">
            ${_renderListings(auctions)}
          </div>
        </div>
      `;

      // Store data for tab switching
      window._profileData = { auctions, bids, wins };

    } catch (err) {
      container.innerHTML = `<div class="page"><div class="empty-state">
        <div class="empty-state-icon"><i class="fas fa-user-slash" style="color:#EF4444;font-size:2.5rem"></i></div>
        <h3>Profile not found</h3>
        <button class="btn btn-primary" onclick="App.navigate('home')">Go Home</button>
      </div></div>`;
    }
  }

  function switchTab(tab, btn) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const content = document.getElementById('tabContent');
    const { auctions, bids, wins } = window._profileData || {};
    if (tab === 'listings') content.innerHTML = _renderListings(auctions || []);
    if (tab === 'bids')     content.innerHTML = _renderBids(bids || []);
    if (tab === 'wins')     content.innerHTML = _renderWins(wins || []);
  }

  function _renderListings(auctions) {
    if (!auctions.length) return `<div class="empty-state"><div class="empty-state-icon"><i class="fas fa-tag" style="color:#6B7280;font-size:2.5rem"></i></div><h3>No listings yet</h3></div>`;
    return `<div class="auction-grid stagger-children">${auctions.map(a => Utils.auctionCardHtml(a)).join('')}</div>`;
  }

  function _renderBids(bids) {
    if (!bids.length) return `<div class="empty-state"><div class="empty-state-icon"><i class="fas fa-bullseye" style="color:#F59E0B;font-size:2.5rem"></i></div><h3>No bids yet</h3></div>`;
    return `
      <div class="card">
        <table class="bid-table">
          <thead><tr><th>Auction</th><th>Bid Amount</th><th>Time</th></tr></thead>
          <tbody>
            ${bids.map(b => `
              <tr onclick="App.navigate('auction', {id:${b.auction_id}})" style="cursor:pointer">
                <td><strong>${Utils.escapeHtml(b.auction_title)}</strong></td>
                <td class="text-primary fw-bold">${Utils.formatCurrency(b.amount)}</td>
                <td class="text-muted">${Utils.timeAgo(b.created_at)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function _renderWins(wins) {
    if (!wins.length) return `<div class="empty-state"><div class="empty-state-icon"><i class="fas fa-trophy" style="color:#F59E0B;font-size:2.5rem"></i></div><h3>No wins yet</h3><p>Start bidding to win!</p></div>`;
    return `<div class="auction-grid stagger-children">${wins.map(a => Utils.auctionCardHtml(a)).join('')}</div>`;
  }

  function openEditModal() {
    const user = Auth.getUser();
    Modal.open(`
      <div class="modal-header"><h3 class="modal-title">Edit Profile</h3></div>
      <div class="modal-body">
        <form id="editProfileForm" onsubmit="ProfilePage.saveProfile(event)">
          <div class="form-group">
            <label class="form-label">Avatar Image</label>
            <div class="image-upload-area" style="padding:1rem">
              <input type="file" name="avatar" accept="image/*" onchange="ProfilePage.previewAvatar(event)" />
              <div style="display:flex;align-items:center;gap:1rem">
                ${user.avatar
                  ? `<img src="/uploads/${user.avatar}" id="avatarPreview" style="width:60px;height:60px;border-radius:50%;object-fit:cover" />`
                  : `<div id="avatarPreview" style="width:60px;height:60px;border-radius:50%;background:var(--primary);display:flex;align-items:center;justify-content:center;color:#fff;font-size:1.5rem">${user.username[0].toUpperCase()}</div>`}
                <span style="font-size:0.875rem;color:var(--text-muted)">Click to change avatar</span>
              </div>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Bio</label>
            <textarea name="bio" class="form-control" rows="3" maxlength="500"
                      placeholder="Tell others about yourself…">${Utils.escapeHtml(user.bio || '')}</textarea>
          </div>
          <div id="editProfileError" class="alert alert-danger hidden"></div>
          <div class="modal-footer" style="padding:0;margin-top:1rem">
            <button type="button" class="btn btn-ghost" onclick="Modal.close()">Cancel</button>
            <button type="submit" class="btn btn-primary" id="saveProfileBtn">Save Changes</button>
          </div>
        </form>
      </div>
    `);
  }

  function previewAvatar(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const preview = document.getElementById('avatarPreview');
      if (preview) {
        preview.outerHTML = `<img src="${e.target.result}" id="avatarPreview" style="width:60px;height:60px;border-radius:50%;object-fit:cover" />`;
      }
    };
    reader.readAsDataURL(file);
  }

  async function saveProfile(event) {
    event.preventDefault();
    const form = document.getElementById('editProfileForm');
    const errEl = document.getElementById('editProfileError');
    const btn   = document.getElementById('saveProfileBtn');
    btn.disabled = true;
    btn.textContent = 'Saving…';
    errEl.classList.add('hidden');

    try {
      const fd = new FormData(form);
      const data = await API.auth.updateProfile(fd);
      // Update local user state
      const user = Auth.getUser();
      Object.assign(user, data.user);
      Auth.updateNavbar();
      Modal.close();
      Toast.show('Profile updated!', 'success');
      // Re-render profile
      render(document.getElementById('mainContent'));
    } catch (err) {
      errEl.textContent = err.message || 'Failed to update profile';
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Save Changes';
    }
  }

  return { render, switchTab, openEditModal, previewAvatar, saveProfile };
})();
