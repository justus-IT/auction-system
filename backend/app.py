"""
app.py - Main Flask application factory with SocketIO support.
Registers all blueprints, serves static files, and handles WebSocket rooms.
"""

import os
import secrets
import sys

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory, session
from flask_cors import CORS
from flask_socketio import SocketIO, join_room, leave_room

# Ensure the project root is in the Python path
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from backend.database import init_db, seed_categories
from backend.routes.ai import ai_bp
from backend.routes.auth import auth_bp
from backend.routes.auctions import auctions_bp
from backend.routes.bids import bids_bp, init_socketio
from backend.routes.notifications import notif_bp, watchlist_bp


def _parse_origins():
    raw = os.environ.get('FRONTEND_ORIGINS', 'http://localhost:5000,http://127.0.0.1:5000')
    return [origin.strip() for origin in raw.split(',') if origin.strip()]


def _is_csrf_exempt(path):
    return path in {
        '/api/auth/login',
        '/api/auth/register',
    }


def create_app():
    load_dotenv()

    frontend_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'frontend')
    static_dir = os.path.join(frontend_dir, 'static')
    template_dir = os.path.join(frontend_dir, 'templates')
    allowed_origins = _parse_origins()
    env_name = os.environ.get('FLASK_ENV', 'development').lower()
    is_production = env_name == 'production'
    secret_key = os.environ.get('SECRET_KEY')

    if not secret_key:
        if is_production:
            raise RuntimeError('SECRET_KEY must be set when FLASK_ENV=production')
        secret_key = secrets.token_urlsafe(32)

    app = Flask(
        __name__,
        static_folder=static_dir,
        static_url_path='/static',
        template_folder=template_dir,
    )

    app.config['SECRET_KEY'] = secret_key
    app.config['SESSION_TYPE'] = 'filesystem'
    app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024
    app.config['UPLOAD_FOLDER'] = os.path.join(os.path.dirname(__file__), 'uploads')
    app.config['SESSION_COOKIE_HTTPONLY'] = True
    app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
    app.config['SESSION_COOKIE_SECURE'] = os.environ.get('COOKIE_SECURE', 'false').lower() == 'true'

    CORS(app, supports_credentials=True, origins=allowed_origins)

    sio = SocketIO(app, cors_allowed_origins=allowed_origins, async_mode='threading')
    init_socketio(sio)

    app.register_blueprint(auth_bp)
    app.register_blueprint(ai_bp)
    app.register_blueprint(auctions_bp)
    app.register_blueprint(bids_bp)
    app.register_blueprint(notif_bp)
    app.register_blueprint(watchlist_bp)

    @app.before_request
    def ensure_csrf():
        if request.method in {'GET', 'HEAD', 'OPTIONS'}:
            return None

        if not request.path.startswith('/api/'):
            return None

        if _is_csrf_exempt(request.path):
            return None

        expected = session.get('csrf_token')
        if not session.get('user_id') or not expected:
            return None

        provided = request.headers.get('X-CSRF-Token', '')
        if not secrets.compare_digest(expected, provided):
            return jsonify({'error': 'Invalid or missing CSRF token'}), 403

        return None

    uploads_dir = os.path.join(os.path.dirname(__file__), 'uploads')

    @app.route('/uploads/<path:filename>')
    def uploaded_file(filename):
        return send_from_directory(uploads_dir, filename)

    @app.route('/', defaults={'path': ''})
    @app.route('/<path:path>')
    def serve_frontend(path):
        if path.startswith('api/') or path.startswith('uploads/'):
            return jsonify({'error': 'Not found'}), 404

        index_path = os.path.join(frontend_dir, 'index.html')
        if os.path.exists(index_path):
            return send_from_directory(frontend_dir, 'index.html')
        return jsonify({'error': 'Frontend not found'}), 404

    @sio.on('join_auction')
    def on_join(data):
        room = f"auction_{data.get('auction_id')}"
        join_room(room)

    @sio.on('leave_auction')
    def on_leave(data):
        room = f"auction_{data.get('auction_id')}"
        leave_room(room)

    @sio.on('connect')
    def on_connect():
        return None

    @sio.on('disconnect')
    def on_disconnect():
        return None

    return app, sio


if __name__ == '__main__':
    init_db()
    seed_categories()

    app, sio = create_app()
    print("\n" + "=" * 60)
    print("  BidVault - Online Auction System")
    print("  Running at: http://localhost:5000")
    print("=" * 60 + "\n")
    sio.run(app, host='0.0.0.0', port=5000, debug=True, use_reloader=False)
