"""
auctions.py - Auction CRUD, search, filtering, and category endpoints.
Handles creation, editing, deletion, and listing of auctions.
"""

from datetime import datetime, timedelta, timezone

from flask import Blueprint, jsonify, request, session

from backend.database import get_db
from backend.routes.auth import current_user_id, require_auth
from backend.utils.helpers import (
    delete_image,
    delete_images,
    now_utc_str,
    paginate,
    sanitize_text,
    save_image,
    save_images,
    seconds_remaining,
)

auctions_bp = Blueprint('auctions', __name__, url_prefix='/api/auctions')


def _get_auction_images(conn, auction_id):
    rows = conn.execute(
        "SELECT filename FROM auction_images WHERE auction_id = ? ORDER BY sort_order ASC, id ASC",
        (auction_id,),
    ).fetchall()
    return [row['filename'] for row in rows]


def _set_auction_images(conn, auction_id, filenames):
    conn.execute("DELETE FROM auction_images WHERE auction_id = ?", (auction_id,))
    for index, filename in enumerate(filenames or []):
        conn.execute(
            "INSERT INTO auction_images(auction_id, filename, sort_order) VALUES (?, ?, ?)",
            (auction_id, filename, index),
        )
    primary = filenames[0] if filenames else None
    conn.execute("UPDATE auctions SET image = ? WHERE id = ?", (primary, auction_id))


@auctions_bp.route('/', methods=['GET'])
def list_auctions():
    """Return paginated, filtered list of auctions."""
    _close_expired_auctions()

    status = request.args.get('status', 'active')
    category = request.args.get('category', '')
    search = sanitize_text(request.args.get('q', ''), 100)
    sort = request.args.get('sort', 'ending_soon')
    page = max(1, int(request.args.get('page', 1)))
    per_page = min(24, int(request.args.get('per_page', 12)))

    conn = get_db()
    query = """
        SELECT a.*, u.username as seller_name, u.avatar as seller_avatar,
               c.name as category_name, c.icon as category_icon,
               (SELECT COUNT(*) FROM bids WHERE auction_id = a.id) as bid_count
        FROM auctions a
        JOIN users u ON a.seller_id = u.id
        LEFT JOIN categories c ON a.category_id = c.id
        WHERE 1=1
    """
    params = []

    if status != 'all':
        query += " AND a.status = ?"
        params.append(status)

    if category:
        query += " AND c.name = ?"
        params.append(category)

    if search:
        query += " AND (a.title LIKE ? OR a.description LIKE ?)"
        params.extend([f'%{search}%', f'%{search}%'])

    sort_map = {
        'ending_soon': 'a.end_time ASC',
        'newest': 'a.created_at DESC',
        'price_asc': 'a.current_price ASC',
        'price_desc': 'a.current_price DESC',
        'popular': 'bid_count DESC',
    }
    query += f" ORDER BY {sort_map.get(sort, 'a.end_time ASC')}"

    rows = conn.execute(query, params).fetchall()
    conn.close()

    items = [_auction_dict(r) for r in rows]
    return jsonify(paginate(items, page, per_page)), 200


@auctions_bp.route('/<int:auction_id>', methods=['GET'])
def get_auction(auction_id):
    _close_expired_auctions()
    conn = get_db()

    row = conn.execute(
        """
        SELECT a.*, u.username as seller_name, u.avatar as seller_avatar,
               c.name as category_name, c.icon as category_icon,
               (SELECT COUNT(*) FROM bids WHERE auction_id = a.id) as bid_count
        FROM auctions a
        JOIN users u ON a.seller_id = u.id
        LEFT JOIN categories c ON a.category_id = c.id
        WHERE a.id = ?
    """,
        (auction_id,),
    ).fetchone()

    if not row:
        conn.close()
        return jsonify({'error': 'Auction not found'}), 404

    bids = conn.execute(
        """
        SELECT b.amount, b.created_at, u.username, u.avatar
        FROM bids b JOIN users u ON b.bidder_id = u.id
        WHERE b.auction_id = ?
        ORDER BY b.amount DESC LIMIT 20
    """,
        (auction_id,),
    ).fetchall()

    uid = current_user_id()
    watching = False
    if uid:
        watching = conn.execute(
            "SELECT 1 FROM watchlist WHERE user_id = ? AND auction_id = ?",
            (uid, auction_id),
        ).fetchone() is not None

    auction_data = _auction_dict(row)
    auction_data['images'] = _get_auction_images(conn, auction_id)
    conn.close()
    return jsonify({
        'auction': auction_data,
        'bids': [dict(b) for b in bids],
        'watching': watching,
    }), 200


@auctions_bp.route('/<int:auction_id>/view', methods=['POST'])
def track_view(auction_id):
    """Increment the auction view count once per user session."""
    viewed = set(session.get('viewed_auctions', []))
    conn = get_db()

    row = conn.execute("SELECT id, view_count FROM auctions WHERE id = ?", (auction_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'Auction not found'}), 404

    if auction_id not in viewed:
        conn.execute("UPDATE auctions SET view_count = view_count + 1 WHERE id = ?", (auction_id,))
        conn.commit()
        viewed.add(auction_id)
        session['viewed_auctions'] = list(viewed)
        row = conn.execute("SELECT view_count FROM auctions WHERE id = ?", (auction_id,)).fetchone()
        view_count = row['view_count']
    else:
        view_count = row['view_count']

    conn.close()
    return jsonify({'view_count': view_count}), 200


@auctions_bp.route('/', methods=['POST'])
@require_auth
def create_auction():
    uid = current_user_id()

    title = sanitize_text(request.form.get('title', ''), 120)
    description = sanitize_text(request.form.get('description', ''), 3000)
    category_id = request.form.get('category_id')

    try:
        starting_price = float(request.form.get('starting_price', 0))
        min_increment = float(request.form.get('min_increment', 1.0))
        duration_hours = float(request.form.get('duration_hours', 24))
    except (TypeError, ValueError):
        return jsonify({'error': 'Invalid numeric values supplied'}), 400

    reserve_price = request.form.get('reserve_price')

    if not title:
        return jsonify({'error': 'Title is required'}), 400
    if not description:
        return jsonify({'error': 'Description is required'}), 400
    if starting_price <= 0:
        return jsonify({'error': 'Starting price must be positive'}), 400
    if min_increment <= 0:
        return jsonify({'error': 'Minimum increment must be positive'}), 400
    if duration_hours < 0.5 or duration_hours > 720:
        return jsonify({'error': 'Duration must be between 0.5 and 720 hours'}), 400

    reserve = None
    if reserve_price:
        try:
            reserve = float(reserve_price)
        except (TypeError, ValueError):
            return jsonify({'error': 'Reserve price must be a valid number'}), 400
        if reserve <= 0:
            return jsonify({'error': 'Reserve price must be positive'}), 400
        if reserve < starting_price:
            return jsonify({'error': 'Reserve price must be at least the starting price'}), 400

    image_filenames = save_images(request.files.getlist('images'), subfolder='auctions')
    if not image_filenames and 'image' in request.files:
        legacy_image = save_image(request.files['image'], subfolder='auctions')
        if legacy_image:
            image_filenames = [legacy_image]

    end_time = (datetime.now(timezone.utc) + timedelta(hours=duration_hours)).strftime('%Y-%m-%d %H:%M:%S')

    conn = get_db()
    cur = conn.execute(
        """
        INSERT INTO auctions(seller_id, category_id, title, description, image,
                             starting_price, current_price, min_increment,
                             reserve_price, end_time)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """,
        (
            uid,
            category_id or None,
            title,
            description,
            image_filenames[0] if image_filenames else None,
            starting_price,
            starting_price,
            min_increment,
            reserve,
            end_time,
        ),
    )
    conn.commit()
    auction_id = cur.lastrowid
    if image_filenames:
        _set_auction_images(conn, auction_id, image_filenames)
        conn.commit()

    row = conn.execute(
        """
        SELECT a.*, u.username as seller_name, u.avatar as seller_avatar,
               c.name as category_name, c.icon as category_icon,
               0 as bid_count
        FROM auctions a JOIN users u ON a.seller_id = u.id
        LEFT JOIN categories c ON a.category_id = c.id
        WHERE a.id = ?
    """,
        (auction_id,),
    ).fetchone()
    conn.close()

    return jsonify({'message': 'Auction created', 'auction': _auction_dict(row)}), 201


@auctions_bp.route('/<int:auction_id>', methods=['PUT'])
@require_auth
def update_auction(auction_id):
    uid = current_user_id()
    conn = get_db()
    row = conn.execute("SELECT * FROM auctions WHERE id = ?", (auction_id,)).fetchone()

    if not row:
        conn.close()
        return jsonify({'error': 'Auction not found'}), 404
    if row['seller_id'] != uid:
        conn.close()
        return jsonify({'error': 'Not authorized'}), 403
    if row['status'] != 'active':
        conn.close()
        return jsonify({'error': 'Cannot edit a closed auction'}), 400

    bid_count = conn.execute("SELECT COUNT(*) FROM bids WHERE auction_id = ?", (auction_id,)).fetchone()[0]
    if bid_count > 0:
        conn.close()
        return jsonify({'error': 'Cannot edit auction with existing bids'}), 400

    title = sanitize_text(request.form.get('title', row['title']), 120)
    description = sanitize_text(request.form.get('description', row['description']), 3000)
    category_id = request.form.get('category_id', row['category_id'])

    existing_images = _get_auction_images(conn, auction_id)
    image_filenames = list(existing_images)
    uploaded_images = save_images(request.files.getlist('images'), subfolder='auctions')
    if not uploaded_images and 'image' in request.files:
        legacy_image = save_image(request.files['image'], subfolder='auctions')
        if legacy_image:
            uploaded_images = [legacy_image]

    if uploaded_images:
        delete_images(existing_images)
        if row['image'] and row['image'] not in existing_images:
            delete_image(row['image'])
        image_filenames = uploaded_images

    conn.execute(
        """
        UPDATE auctions SET title=?, description=?, category_id=?, image=?
        WHERE id=?
    """,
        (title, description, category_id, image_filenames[0] if image_filenames else None, auction_id),
    )
    _set_auction_images(conn, auction_id, image_filenames)
    conn.commit()
    conn.close()
    return jsonify({'message': 'Auction updated'}), 200


@auctions_bp.route('/<int:auction_id>', methods=['DELETE'])
@require_auth
def delete_auction(auction_id):
    uid = current_user_id()
    conn = get_db()
    row = conn.execute("SELECT * FROM auctions WHERE id = ?", (auction_id,)).fetchone()

    if not row:
        conn.close()
        return jsonify({'error': 'Auction not found'}), 404
    if row['seller_id'] != uid:
        conn.close()
        return jsonify({'error': 'Not authorized'}), 403

    bid_count = conn.execute("SELECT COUNT(*) FROM bids WHERE auction_id = ?", (auction_id,)).fetchone()[0]
    if bid_count > 0:
        conn.close()
        return jsonify({'error': 'Cannot delete auction with existing bids'}), 400

    image_filenames = _get_auction_images(conn, auction_id)
    delete_images(image_filenames)
    if row['image'] and row['image'] not in image_filenames:
        delete_image(row['image'])
    conn.execute("DELETE FROM auctions WHERE id = ?", (auction_id,))
    conn.execute("DELETE FROM watchlist WHERE auction_id = ?", (auction_id,))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Auction deleted'}), 200


@auctions_bp.route('/meta/categories', methods=['GET'])
def get_categories():
    conn = get_db()
    cats = conn.execute("SELECT * FROM categories ORDER BY name").fetchall()
    conn.close()
    return jsonify({'categories': [dict(c) for c in cats]}), 200


@auctions_bp.route('/meta/stats', methods=['GET'])
def get_stats():
    _close_expired_auctions()
    conn = get_db()
    active = conn.execute("SELECT COUNT(*) FROM auctions WHERE status='active'").fetchone()[0]
    ended = conn.execute("SELECT COUNT(*) FROM auctions WHERE status='ended'").fetchone()[0]
    total_bids = conn.execute("SELECT COUNT(*) FROM bids").fetchone()[0]
    users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    conn.close()
    return jsonify({'active': active, 'ended': ended, 'total_bids': total_bids, 'users': users}), 200


@auctions_bp.route('/my/listings', methods=['GET'])
@require_auth
def my_listings():
    uid = current_user_id()
    conn = get_db()
    rows = conn.execute(
        """
        SELECT a.*, u.username as seller_name, u.avatar as seller_avatar,
               c.name as category_name, c.icon as category_icon,
               (SELECT COUNT(*) FROM bids WHERE auction_id = a.id) as bid_count
        FROM auctions a JOIN users u ON a.seller_id = u.id
        LEFT JOIN categories c ON a.category_id = c.id
        WHERE a.seller_id = ?
        ORDER BY a.created_at DESC
    """,
        (uid,),
    ).fetchall()
    conn.close()
    return jsonify({'auctions': [_auction_dict(r) for r in rows]}), 200


@auctions_bp.route('/my/bids', methods=['GET'])
@require_auth
def my_bids():
    uid = current_user_id()
    conn = get_db()
    rows = conn.execute(
        """
        SELECT b.amount, b.created_at, b.is_winning,
               a.id as auction_id, a.title, a.current_price, a.status,
               a.end_time, a.image, a.winner_id
        FROM bids b JOIN auctions a ON b.auction_id = a.id
        WHERE b.bidder_id = ?
        ORDER BY b.created_at DESC
    """,
        (uid,),
    ).fetchall()
    conn.close()
    return jsonify({'bids': [dict(r) for r in rows]}), 200


def _close_expired_auctions():
    """Mark expired active auctions as ended and assign winners."""
    conn = get_db()
    now = now_utc_str()
    expired = conn.execute(
        "SELECT id FROM auctions WHERE status='active' AND end_time <= ?",
        (now,),
    ).fetchall()

    for row in expired:
        aid = row['id']
        auction_row = conn.execute(
            "SELECT id, title, seller_id, reserve_price FROM auctions WHERE id=?",
            (aid,),
        ).fetchone()
        if not auction_row:
            continue

        top_bid = conn.execute(
            "SELECT bidder_id, amount FROM bids WHERE auction_id = ? ORDER BY amount DESC LIMIT 1",
            (aid,),
        ).fetchone()

        if not top_bid:
            conn.execute("UPDATE auctions SET status='ended' WHERE id=?", (aid,))
            _notify_once(
                conn,
                auction_row['seller_id'],
                'auction_ended',
                f'Your auction "{auction_row["title"]}" ended with no bids.',
                aid,
            )
            continue

        reserve_price = auction_row['reserve_price']
        if reserve_price is not None and top_bid['amount'] < reserve_price:
            conn.execute("UPDATE auctions SET status='ended', winner_id=NULL WHERE id=?", (aid,))
            _notify_once(
                conn,
                auction_row['seller_id'],
                'auction_ended',
                f'Your auction "{auction_row["title"]}" ended below the reserve price, so no winner was assigned.',
                aid,
            )
            _notify_once(
                conn,
                top_bid['bidder_id'],
                'auction_ended',
                f'Your highest bid on "{auction_row["title"]}" did not meet the reserve price.',
                aid,
            )
            continue

        winner_id = top_bid['bidder_id']
        conn.execute(
            "UPDATE auctions SET status='ended', winner_id=? WHERE id=?",
            (winner_id, aid),
        )
        winner_name_row = conn.execute("SELECT username FROM users WHERE id=?", (winner_id,)).fetchone()
        winner_name = winner_name_row['username'] if winner_name_row else 'the winner'

        _notify_once(
            conn,
            winner_id,
            'won',
            f'Congratulations! You won "{auction_row["title"]}"!',
            aid,
        )
        _notify_once(
            conn,
            winner_id,
            'payment',
            f'Next step for "{auction_row["title"]}": exchange details with the seller and arrange payment/delivery.',
            aid,
        )
        _notify_once(
            conn,
            auction_row['seller_id'],
            'auction_ended',
            f'Your auction "{auction_row["title"]}" ended. Winner: {winner_name}. Please exchange details and arrange payment/delivery.',
            aid,
        )

    if expired:
        conn.commit()
    conn.close()


def _notify_once(conn, user_id, notif_type, message, auction_id):
    exists = conn.execute(
        "SELECT 1 FROM notifications WHERE user_id=? AND auction_id=? AND type=? LIMIT 1",
        (user_id, auction_id, notif_type),
    ).fetchone()
    if exists:
        return

    conn.execute(
        """
        INSERT INTO notifications(user_id, type, message, auction_id)
        VALUES (?, ?, ?, ?)
    """,
        (user_id, notif_type, message, auction_id),
    )


def _auction_dict(row):
    data = dict(row)
    data['seconds_remaining'] = seconds_remaining(data.get('end_time', ''))
    data['is_ended'] = data['status'] == 'ended'
    data['images'] = [data['image']] if data.get('image') else []
    return data
