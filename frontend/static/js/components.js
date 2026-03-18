/**
 * components.js — Reusable UI components: Toast, Modal, Confirm dialog.
 */

// ── Toast notification system ─────────────────────────────────────────────────
const Toast = (() => {
  const icons = {
    success: '<i class="fas fa-check-circle" style="color:var(--success)"></i>',
    error:   '<i class="fas fa-times-circle" style="color:var(--danger)"></i>',
    warning: '<i class="fas fa-exclamation-triangle" style="color:var(--warning)"></i>',
    info:    '<i class="fas fa-info-circle" style="color:var(--info)"></i>',
  };

  function show(message, type = 'info', title = null, duration = 4000) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const defaultTitles = { success: 'Success', error: 'Error', warning: 'Warning', info: 'Info' };
    const toastTitle = title || defaultTitles[type] || 'Notice';

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <div class="toast-icon">${icons[type] || icons.info}</div>
      <div class="toast-body">
        <div class="toast-title">${Utils.escapeHtml(toastTitle)}</div>
        <div class="toast-msg">${Utils.escapeHtml(message)}</div>
      </div>
      <button class="toast-close" onclick="this.parentElement.remove()">
        <i class="fas fa-times"></i>
      </button>
    `;

    container.appendChild(toast);

    // Auto-remove
    setTimeout(() => {
      toast.style.animation = 'slideInRight 0.3s ease reverse';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  return { show };
})();


// ── Modal system ──────────────────────────────────────────────────────────────
const Modal = (() => {
  function open(content, options = {}) {
    const overlay = document.getElementById('modalOverlay');
    const box     = document.getElementById('modalBox');
    const content_el = document.getElementById('modalContent');

    if (!overlay || !box) return;

    content_el.innerHTML = content;
    overlay.classList.remove('hidden');

    if (options.maxWidth) box.style.maxWidth = options.maxWidth;
    else box.style.maxWidth = '520px';

    // Close on overlay click
    overlay.onclick = (e) => { if (e.target === overlay) close(); };
    document.getElementById('modalClose').onclick = close;

    // Close on Escape
    document.addEventListener('keydown', _escHandler);
  }

  function close() {
    const overlay = document.getElementById('modalOverlay');
    overlay?.classList.add('hidden');
    document.removeEventListener('keydown', _escHandler);
  }

  function _escHandler(e) {
    if (e.key === 'Escape') Modal.close();
  }

  /** Show a confirmation dialog. Returns a Promise<boolean>. */
  function confirm(message, title = 'Confirm', danger = false) {
    return new Promise(resolve => {
      open(`
        <div class="modal-header">
          <h3 class="modal-title">${danger ? '⚠️ ' : ''}${Utils.escapeHtml(title)}</h3>
        </div>
        <div class="modal-body">
          <p>${Utils.escapeHtml(message)}</p>
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" onclick="Modal.close(); window._confirmResolve(false)">Cancel</button>
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" onclick="Modal.close(); window._confirmResolve(true)">
            ${danger ? 'Delete' : 'Confirm'}
          </button>
        </div>
      `);
      window._confirmResolve = resolve;
    });
  }

  return { open, close, confirm };
})();


// ── Pagination renderer ───────────────────────────────────────────────────────
function renderPagination(container, currentPage, totalPages, onPageChange) {
  if (!container || totalPages <= 1) {
    if (container) container.innerHTML = '';
    return;
  }

  let html = '<div class="pagination">';

  // Prev
  html += `<button class="page-btn" ${currentPage === 1 ? 'disabled' : ''} onclick="(${onPageChange})(${currentPage - 1})">
    <i class="fas fa-chevron-left"></i>
  </button>`;

  // Page numbers
  const range = _pageRange(currentPage, totalPages);
  for (const p of range) {
    if (p === '...') {
      html += `<span class="page-btn" style="cursor:default">…</span>`;
    } else {
      html += `<button class="page-btn ${p === currentPage ? 'active' : ''}" onclick="(${onPageChange})(${p})">${p}</button>`;
    }
  }

  // Next
  html += `<button class="page-btn" ${currentPage === totalPages ? 'disabled' : ''} onclick="(${onPageChange})(${currentPage + 1})">
    <i class="fas fa-chevron-right"></i>
  </button>`;

  html += '</div>';
  container.innerHTML = html;
}

function _pageRange(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [1];
  if (current > 3) pages.push('...');
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
  if (current < total - 2) pages.push('...');
  pages.push(total);
  return pages;
}


// ── Dropdown toggle helper ────────────────────────────────────────────────────
document.addEventListener('click', (e) => {
  // Close user dropdown
  const userMenu = document.getElementById('userMenu');
  const userDropdown = document.getElementById('userDropdown');
  if (userMenu && userDropdown && !userMenu.contains(e.target)) {
    userDropdown.classList.add('hidden');
  }

  // Close notif dropdown
  const notifWrapper = document.getElementById('notifWrapper');
  const notifDropdown = document.getElementById('notifDropdown');
  if (notifWrapper && notifDropdown && !notifWrapper.contains(e.target)) {
    notifDropdown.classList.add('hidden');
  }
});

document.getElementById('userAvatarBtn')?.addEventListener('click', () => {
  document.getElementById('userDropdown')?.classList.toggle('hidden');
});

document.getElementById('notifBtn')?.addEventListener('click', () => {
  document.getElementById('notifDropdown')?.classList.toggle('hidden');
});

// ── Mobile menu ───────────────────────────────────────────────────────────────
document.getElementById('mobileMenuBtn')?.addEventListener('click', () => {
  document.getElementById('mobileMenu')?.classList.toggle('hidden');
});

function closeMobileMenu() {
  document.getElementById('mobileMenu')?.classList.add('hidden');
}
