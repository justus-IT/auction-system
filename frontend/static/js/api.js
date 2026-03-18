/**
 * api.js - Centralized API client for all backend requests.
 * Wraps fetch() with consistent error handling and JSON parsing.
 */

const API = (() => {
  const BASE = '/api';

  async function request(endpoint, options = {}) {
    const url = BASE + endpoint;
    const method = (options.method || 'GET').toUpperCase();
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };

    const csrfToken = globalThis.Auth?.getCsrfToken?.();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }

    const config = {
      credentials: 'include',
      ...options,
      method,
      headers,
    };

    if (options.body instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    try {
      const res = await fetch(url, config);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw { status: res.status, message: data.error || 'Request failed', data };
      }
      return data;
    } catch (err) {
      if (err.status) throw err;
      throw { status: 0, message: 'Network error - is the server running?' };
    }
  }

  const auth = {
    register: (data) => request('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
    login: (data) => request('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
    logout: () => request('/auth/logout', { method: 'POST' }),
    me: () => request('/auth/me'),
    updateProfile: (fd) => request('/auth/profile', { method: 'PUT', body: fd }),
    changePassword: (data) => request('/auth/change-password', { method: 'POST', body: JSON.stringify(data) }),
    publicProfile: (id) => request(`/auth/user/${id}`),
  };

  const auctions = {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/auctions/${qs ? `?${qs}` : ''}`);
    },
    get: (id) => request(`/auctions/${id}`),
    trackView: (id) => request(`/auctions/${id}/view`, { method: 'POST' }),
    create: (fd) => request('/auctions/', { method: 'POST', body: fd }),
    update: (id, fd) => request(`/auctions/${id}`, { method: 'PUT', body: fd }),
    delete: (id) => request(`/auctions/${id}`, { method: 'DELETE' }),
    categories: () => request('/auctions/meta/categories'),
    stats: () => request('/auctions/meta/stats'),
    myListings: () => request('/auctions/my/listings'),
    myBids: () => request('/auctions/my/bids'),
  };

  const bids = {
    place: (auctionId, amount) => request(`/bids/${auctionId}`, {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),
    history: (auctionId) => request(`/bids/${auctionId}/history`),
  };

  const notifications = {
    list: (unreadOnly = false) => request(`/notifications/?unread=${unreadOnly}`),
    markRead: (id = null) => request('/notifications/read', { method: 'POST', body: JSON.stringify({ id }) }),
    delete: (id) => request(`/notifications/${id}`, { method: 'DELETE' }),
  };

  const watchlist = {
    list: () => request('/watchlist/'),
    add: (id) => request(`/watchlist/${id}`, { method: 'POST' }),
    remove: (id) => request(`/watchlist/${id}`, { method: 'DELETE' }),
  };

  const ai = {
    generateListing: (data) => request('/ai/generate-listing', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  };

  return { auth, auctions, bids, notifications, watchlist, ai };
})();
