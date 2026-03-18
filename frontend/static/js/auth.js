/**
 * auth.js - Frontend authentication state and UI management.
 * Manages current user state and updates navbar accordingly.
 */

const Auth = (() => {
  let _user = null;
  let _csrfToken = null;

  function getUser() { return _user; }
  function isLoggedIn() { return _user !== null; }
  function getCsrfToken() { return _csrfToken; }

  async function init() {
    try {
      const data = await API.auth.me();
      _user = data.user;
      _csrfToken = data.csrf_token || null;
    } catch {
      _user = null;
      _csrfToken = null;
    }
    updateNavbar();
    return _user;
  }

  function updateNavbar() {
    const authButtons = document.getElementById('authButtons');
    const userMenu = document.getElementById('userMenu');
    const notifWrapper = document.getElementById('notifWrapper');
    const navAvatar = document.getElementById('navAvatar');
    const navUsername = document.getElementById('navUsername');

    if (_user) {
      authButtons?.classList.add('hidden');
      userMenu?.classList.remove('hidden');
      notifWrapper?.classList.remove('hidden');
      if (navAvatar) {
        navAvatar.src = _user.avatar ? `/uploads/${_user.avatar}` : _makeAvatarSvg(_user.username);
        navAvatar.alt = _user.username;
      }
      if (navUsername) navUsername.textContent = _user.username;
      loadNotifications();
    } else {
      authButtons?.classList.remove('hidden');
      userMenu?.classList.add('hidden');
      notifWrapper?.classList.add('hidden');
    }
  }

  async function login(email, password) {
    const data = await API.auth.login({ email, password });
    _user = data.user;
    _csrfToken = data.csrf_token || null;
    updateNavbar();
    return data;
  }

  async function register(username, email, password) {
    const data = await API.auth.register({ username, email, password });
    _user = data.user;
    _csrfToken = data.csrf_token || null;
    updateNavbar();
    return data;
  }

  async function logout() {
    try {
      await API.auth.logout();
    } catch {}
    _user = null;
    _csrfToken = null;
    updateNavbar();
    App.navigate('home');
    Toast.show('Signed out successfully', 'info');
  }

  async function loadNotifications() {
    if (!isLoggedIn()) return;
    try {
      const data = await API.notifications.list();
      const badge = document.getElementById('notifBadge');
      const dropdown = document.getElementById('notifDropdown');

      if (badge) {
        if (data.unread_count > 0) {
          badge.textContent = data.unread_count > 9 ? '9+' : data.unread_count;
          badge.classList.remove('hidden');
        } else {
          badge.classList.add('hidden');
        }
      }

      if (dropdown) {
        dropdown.innerHTML = _renderNotifDropdown(data.notifications, data.unread_count);
      }
    } catch {}
  }

  function _renderNotifDropdown(notifs, unreadCount) {
    const iconMap = {
      outbid: { icon: 'fa-arrow-up', cls: 'outbid' },
      won: { icon: 'fa-trophy', cls: 'won' },
      new_bid: { icon: 'fa-gavel', cls: 'new_bid' },
      auction_ended: { icon: 'fa-flag-checkered', cls: 'auction_ended' },
      payment: { icon: 'fa-credit-card', cls: 'payment' },
    };

    const items = notifs.slice(0, 8).map((n) => {
      const { icon, cls } = iconMap[n.type] || { icon: 'fa-bell', cls: 'new_bid' };
      return `
        <div class="notif-item ${n.is_read ? '' : 'unread'}" onclick="Auth._onNotifClick(${n.id}, ${n.auction_id})">
          <div class="notif-icon ${cls}"><i class="fas ${icon}"></i></div>
          <div class="notif-body">
            <p>${Utils.escapeHtml(n.message)}</p>
            <time>${Utils.timeAgo(n.created_at)}</time>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="notif-header">
        <span>Notifications ${unreadCount > 0 ? `<span class="tag tag-danger">${unreadCount} new</span>` : ''}</span>
        ${unreadCount > 0 ? `<button class="btn btn-sm btn-ghost" onclick="Auth._markAllRead()">Mark all read</button>` : ''}
      </div>
      ${items || '<div class="empty-state" style="padding:1.5rem"><p>No notifications yet</p></div>'}
    `;
  }

  async function _onNotifClick(nid, auctionId) {
    await API.notifications.markRead(nid).catch(() => {});
    loadNotifications();
    if (auctionId) {
      App.navigate('auction', { id: auctionId });
      document.getElementById('notifDropdown')?.classList.add('hidden');
    }
  }

  async function _markAllRead() {
    await API.notifications.markRead().catch(() => {});
    loadNotifications();
  }

  function _makeAvatarSvg(username) {
    const letter = (username || '?')[0].toUpperCase();
    const colors = ['%236C63FF', '%23FF6B35', '%2310B981', '%23F59E0B', '%233B82F6'];
    const color = colors[letter.charCodeAt(0) % colors.length];
    return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Ccircle cx='20' cy='20' r='20' fill='${color}'/%3E%3Ctext x='20' y='26' text-anchor='middle' font-size='18' fill='white' font-family='Inter,sans-serif' font-weight='600'%3E${letter}%3C/text%3E%3C/svg%3E`;
  }

  return {
    init,
    getUser,
    isLoggedIn,
    getCsrfToken,
    login,
    register,
    logout,
    updateNavbar,
    loadNotifications,
    _onNotifClick,
    _markAllRead,
    _makeAvatarSvg,
  };
})();
