"""
bids.py — Bidding endpoints: place bid, bid history, and SocketIO events.
Validates bid amounts, prevents self-bidding, and sends notifications.
"""

from flask import Blueprint, request, jsonify, session
from backend.database import get_db
from backend.utils.helpers import now_utc_str, seconds_remaining
from backend.routes.auth import require_auth, current_user_id

bids_bp = Blueprint('bids', __name__, url_prefix='/api/bids')

# SocketIO instance will be injected from app.py
socketio = None


def init_socketio(sio):
    """Inject the SocketIO instance for real-time events."""
    global socketio
    socketio = sio


# ── Place a bid ────────────────────────────────────────────────────────────────
@bids_bp.route('/<int:auction_id>', methods=['POST'])
@require_auth
def place_bid(auction_id):
    uid  = current_user_id()
    data = request.get_json(silent=True) or {}

    try:
        amount = float(data.get('amount', 0))
    except (ValueError, TypeError):
        return jsonify({'error': 'Invalid bid amount'}), 400

    conn = get_db()
    auction = conn.execute("SELECT * FROM auctions WHERE id = ?", (auction_id,)).fetchone()

    # ── Validation checks ──────────────────────────────────────────────────────
    if not auction:
        conn.close()
        return jsonify({'error': 'Auction not found'}), 404

    if auction['status'] != 'active':
        conn.close()
        return jsonify({'error': 'This auction has ended'}), 400

    if seconds_remaining(auction['end_time']) == 0:
        conn.close()
        return jsonify({'error': 'This auction has expired'}), 400

    if auction['seller_id'] == uid:
        conn.close()
        return jsonify({'error': 'You cannot bid on your own auction'}), 403

    min_bid = auction['current_price'] + auction['min_increment']
    if amount < min_bid:
        conn.close()
        return jsonify({
            'error': f'Bid must be at least ${min_bid:,.2f} (current ${auction["current_price"]:,.2f} + increment ${auction["min_increment"]:,.2f})'
        }), 400

    # ── Find previous highest bidder for outbid notification ──────────────────
    prev_top = conn.execute(
        "SELECT bidder_id FROM bids WHERE auction_id = ? ORDER BY amount DESC LIMIT 1",
        (auction_id,)
    ).fetchone()

    # ── Record the bid ─────────────────────────────────────────────────────────
    cur = conn.execute(
        "INSERT INTO bids(auction_id, bidder_id, amount) VALUES (?, ?, ?)",
        (auction_id, uid, amount)
    )
    new_bid_id = cur.lastrowid
    # Mark previous winning bid as not winning
    conn.execute(
        "UPDATE bids SET is_winning=0 WHERE auction_id=?", (auction_id,)
    )
    # Mark new bid as winning
    conn.execute(
        "UPDATE bids SET is_winning=1 WHERE id=? AND auction_id=?",
        (new_bid_id, auction_id)
    )
    conn.execute(
        "UPDATE auctions SET current_price=? WHERE id=?",
        (amount, auction_id)
    )

    # ── Notify previous top bidder (outbid) ────────────────────────────────────
    if prev_top and prev_top['bidder_id'] != uid:
        conn.execute("""
            INSERT INTO notifications(user_id, type, message, auction_id)
            VALUES (?, 'outbid', ?, ?)
        """, (prev_top['bidder_id'],
              f'You have been outbid on "{auction["title"]}"! New price: ${amount:,.2f}',
              auction_id))

    # ── Notify seller of new bid ───────────────────────────────────────────────
    conn.execute("""
        INSERT INTO notifications(user_id, type, message, auction_id)
        VALUES (?, 'new_bid', ?, ?)
    """, (auction['seller_id'],
          f'New bid of ${amount:,.2f} on your auction "{auction["title"]}"',
          auction_id))

    conn.commit()

    # ── Fetch updated bid count ────────────────────────────────────────────────
    bid_count = conn.execute(
        "SELECT COUNT(*) FROM bids WHERE auction_id=?", (auction_id,)
    ).fetchone()[0]
    bidder_name = conn.execute("SELECT username FROM users WHERE id=?", (uid,)).fetchone()['username']
    conn.close()

    # ── Emit real-time event via SocketIO ──────────────────────────────────────
    if socketio:
        socketio.emit('bid_update', {
            'auction_id':    auction_id,
            'current_price': amount,
            'bid_count':     bid_count,
            'bidder':        bidder_name,
            'timestamp':     now_utc_str(),
        }, room=f'auction_{auction_id}')

    return jsonify({
        'message':       'Bid placed successfully!',
        'current_price': amount,
        'bid_count':     bid_count,
    }), 201


# ── Get bid history for an auction ────────────────────────────────────────────
@bids_bp.route('/<int:auction_id>/history', methods=['GET'])
def bid_history(auction_id):
    conn = get_db()
    bids = conn.execute("""
        SELECT b.id, b.amount, b.created_at, b.is_winning,
               u.username, u.avatar
        FROM bids b JOIN users u ON b.bidder_id = u.id
        WHERE b.auction_id = ?
        ORDER BY b.amount DESC
    """, (auction_id,)).fetchall()
    conn.close()
    return jsonify({'bids': [dict(b) for b in bids]}), 200
