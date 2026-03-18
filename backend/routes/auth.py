"""
auth.py - Authentication routes: register, login, logout, profile management.
Uses session-based auth with bcrypt password hashing.
"""

import secrets
from functools import wraps

from flask import Blueprint, jsonify, request, session

from backend.database import get_db
from backend.utils.helpers import (
    check_password,
    delete_image,
    hash_password,
    sanitize_text,
    save_image,
    validate_email,
    validate_username,
)

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')


def current_user_id():
    """Return the logged-in user's ID from session, or None."""
    return session.get('user_id')


def require_auth(f):
    """Decorator: reject request if user is not logged in."""

    @wraps(f)
    def wrapper(*args, **kwargs):
        if not current_user_id():
            return jsonify({'error': 'Authentication required'}), 401
        return f(*args, **kwargs)

    return wrapper


def get_csrf_token():
    """Return the session CSRF token, creating one if needed."""
    token = session.get('csrf_token')
    if not token:
        token = secrets.token_urlsafe(32)
        session['csrf_token'] = token
    return token


@auth_bp.route('/register', methods=['POST'])
def register():
    data = request.get_json(silent=True) or {}
    username = sanitize_text(data.get('username', ''), 30)
    email = sanitize_text(data.get('email', ''), 120)
    password = data.get('password', '')

    if not validate_username(username):
        return jsonify({'error': 'Username must be 3-30 alphanumeric characters'}), 400
    if not validate_email(email):
        return jsonify({'error': 'Invalid email address'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400

    hashed = hash_password(password)
    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO users(username, email, password) VALUES (?, ?, ?)",
            (username, email.lower(), hashed),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email.lower(),)).fetchone()
        session['user_id'] = row['id']
        session['username'] = row['username']
        return jsonify({
            'message': 'Registration successful',
            'user': _user_dict(row),
            'csrf_token': get_csrf_token(),
        }), 201
    except Exception as exc:
        if 'UNIQUE' in str(exc):
            field = 'Username' if 'username' in str(exc) else 'Email'
            return jsonify({'error': f'{field} already in use'}), 409
        return jsonify({'error': 'Registration failed'}), 500
    finally:
        conn.close()


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    email = sanitize_text(data.get('email', ''), 120).lower()
    password = data.get('password', '')

    if not email or not password:
        return jsonify({'error': 'Email and password are required'}), 400

    conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
    conn.close()

    if not row or not check_password(password, row['password']):
        return jsonify({'error': 'Invalid email or password'}), 401

    session['user_id'] = row['id']
    session['username'] = row['username']
    return jsonify({
        'message': 'Login successful',
        'user': _user_dict(row),
        'csrf_token': get_csrf_token(),
    }), 200


@auth_bp.route('/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'message': 'Logged out successfully'}), 200


@auth_bp.route('/me', methods=['GET'])
def me():
    uid = current_user_id()
    if not uid:
        return jsonify({'user': None, 'csrf_token': None}), 200

    conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    conn.close()

    if not row:
        session.clear()
        return jsonify({'user': None, 'csrf_token': None}), 200

    return jsonify({'user': _user_dict(row), 'csrf_token': get_csrf_token()}), 200


@auth_bp.route('/profile', methods=['PUT'])
@require_auth
def update_profile():
    uid = current_user_id()
    bio = sanitize_text(request.form.get('bio', ''), 500)
    conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()

    avatar_filename = row['avatar']
    if 'avatar' in request.files:
        new_avatar = save_image(request.files['avatar'], subfolder='avatars')
        if new_avatar:
            delete_image(avatar_filename)
            avatar_filename = new_avatar

    conn.execute(
        "UPDATE users SET bio = ?, avatar = ? WHERE id = ?",
        (bio, avatar_filename, uid),
    )
    conn.commit()
    updated = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    conn.close()
    return jsonify({'message': 'Profile updated', 'user': _user_dict(updated)}), 200


@auth_bp.route('/change-password', methods=['POST'])
@require_auth
def change_password():
    uid = current_user_id()
    data = request.get_json(silent=True) or {}
    old_pw = data.get('old_password', '')
    new_pw = data.get('new_password', '')

    if len(new_pw) < 6:
        return jsonify({'error': 'New password must be at least 6 characters'}), 400

    conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    if not check_password(old_pw, row['password']):
        conn.close()
        return jsonify({'error': 'Current password is incorrect'}), 400

    conn.execute("UPDATE users SET password = ? WHERE id = ?", (hash_password(new_pw), uid))
    conn.commit()
    conn.close()
    return jsonify({'message': 'Password changed successfully'}), 200


@auth_bp.route('/user/<int:user_id>', methods=['GET'])
def public_profile(user_id):
    conn = get_db()
    row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not row:
        conn.close()
        return jsonify({'error': 'User not found'}), 404

    auctions = conn.execute(
        "SELECT id, title, current_price, status, end_time, image FROM auctions WHERE seller_id = ? ORDER BY created_at DESC LIMIT 10",
        (user_id,),
    ).fetchall()

    bids = conn.execute(
        """SELECT b.amount, b.created_at, a.id as auction_id, a.title as auction_title
           FROM bids b JOIN auctions a ON b.auction_id = a.id
           WHERE b.bidder_id = ? ORDER BY b.created_at DESC LIMIT 10""",
        (user_id,),
    ).fetchall()

    wins = conn.execute(
        "SELECT id, title, current_price, end_time FROM auctions WHERE winner_id = ? AND status = 'ended'",
        (user_id,),
    ).fetchall()

    conn.close()
    return jsonify({
        'user': _user_dict(row),
        'auctions': [dict(a) for a in auctions],
        'bids': [dict(b) for b in bids],
        'wins': [dict(w) for w in wins],
    }), 200


def _user_dict(row):
    """Convert a users row to a safe public dict (no password)."""
    return {
        'id': row['id'],
        'username': row['username'],
        'email': row['email'],
        'bio': row['bio'],
        'avatar': row['avatar'],
        'is_admin': bool(row['is_admin']),
        'created_at': row['created_at'],
    }
