"""
notifications.py — Notification and watchlist endpoints.
"""

from flask import Blueprint, request, jsonify
from backend.database import get_db
from backend.routes.auth import require_auth, current_user_id

notif_bp = Blueprint('notifications', __name__, url_prefix='/api/notifications')


# ── Get notifications for current user ────────────────────────────────────────
@notif_bp.route('/', methods=['GET'])
@require_auth
def get_notifications():
    uid    = current_user_id()
    unread_only = request.args.get('unread', 'false').lower() == 'true'
    conn   = get_db()

    query = "SELECT * FROM notifications WHERE user_id = ?"
    params = [uid]
    if unread_only:
        query += " AND is_read = 0"
    query += " ORDER BY created_at DESC LIMIT 50"

    rows = conn.execute(query, params).fetchall()
    unread_count = conn.execute(
        "SELECT COUNT(*) FROM notifications WHERE user_id=? AND is_read=0", (uid,)
    ).fetchone()[0]
    conn.close()
    return jsonify({'notifications': [dict(r) for r in rows], 'unread_count': unread_count}), 200


# ── Mark notification(s) as read ──────────────────────────────────────────────
@notif_bp.route('/read', methods=['POST'])
@require_auth
def mark_read():
    uid  = current_user_id()
    data = request.get_json(silent=True) or {}
    nid  = data.get('id')  # single ID or None for "mark all"

    conn = get_db()
    if nid:
        conn.execute(
            "UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?", (nid, uid)
        )
    else:
        conn.execute("UPDATE notifications SET is_read=1 WHERE user_id=?", (uid,))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Marked as read'}), 200


# ── Delete a notification ──────────────────────────────────────────────────────
@notif_bp.route('/<int:nid>', methods=['DELETE'])
@require_auth
def delete_notification(nid):
    uid  = current_user_id()
    conn = get_db()
    conn.execute("DELETE FROM notifications WHERE id=? AND user_id=?", (nid, uid))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Deleted'}), 200


# ══════════════════════════════════════════════════════════════════════════════
# Watchlist
# ══════════════════════════════════════════════════════════════════════════════

watchlist_bp = Blueprint('watchlist', __name__, url_prefix='/api/watchlist')


@watchlist_bp.route('/', methods=['GET'])
@require_auth
def get_watchlist():
    uid  = current_user_id()
    conn = get_db()
    rows = conn.execute("""
        SELECT a.id, a.title, a.current_price, a.status, a.end_time, a.image,
               a.min_increment, u.username as seller_name,
               c.name as category_name, c.icon as category_icon,
               (SELECT COUNT(*) FROM bids WHERE auction_id = a.id) as bid_count
        FROM watchlist w
        JOIN auctions a ON w.auction_id = a.id
        JOIN users u ON a.seller_id = u.id
        LEFT JOIN categories c ON a.category_id = c.id
        WHERE w.user_id = ?
        ORDER BY w.created_at DESC
    """, (uid,)).fetchall()
    conn.close()
    return jsonify({'watchlist': [dict(r) for r in rows]}), 200


@watchlist_bp.route('/<int:auction_id>', methods=['POST'])
@require_auth
def add_to_watchlist(auction_id):
    uid  = current_user_id()
    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO watchlist(user_id, auction_id) VALUES (?, ?)", (uid, auction_id)
        )
        conn.commit()
        msg = 'Added to watchlist'
    except Exception:
        msg = 'Already in watchlist'
    conn.close()
    return jsonify({'message': msg}), 200


@watchlist_bp.route('/<int:auction_id>', methods=['DELETE'])
@require_auth
def remove_from_watchlist(auction_id):
    uid  = current_user_id()
    conn = get_db()
    conn.execute(
        "DELETE FROM watchlist WHERE user_id=? AND auction_id=?", (uid, auction_id)
    )
    conn.commit()
    conn.close()
    return jsonify({'message': 'Removed from watchlist'}), 200
