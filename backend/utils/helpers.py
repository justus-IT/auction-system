"""
helpers.py — Shared utility functions used across the application.
Covers password hashing, input sanitization, file handling, and auction expiry.
"""

import bcrypt
import re
import os
import uuid
from datetime import datetime, timezone
from werkzeug.utils import secure_filename
from PIL import Image

# Allowed image extensions for upload
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}
UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.dirname(__file__)), 'uploads')
MAX_IMAGE_SIZE = (1200, 900)  # Max dimensions for uploaded images


def hash_password(plain: str) -> str:
    """Hash a plain-text password using bcrypt."""
    return bcrypt.hashpw(plain.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')


def check_password(plain: str, hashed: str) -> bool:
    """Verify a plain-text password against a bcrypt hash."""
    return bcrypt.checkpw(plain.encode('utf-8'), hashed.encode('utf-8'))


def sanitize_text(text: str, max_len: int = 2000) -> str:
    """Strip dangerous characters and trim to max length."""
    if not text:
        return ''
    # Remove null bytes and control characters (except newlines/tabs)
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', text)
    return text.strip()[:max_len]


def validate_email(email: str) -> bool:
    """Basic email format validation."""
    pattern = r'^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$'
    return bool(re.match(pattern, email))


def validate_username(username: str) -> bool:
    """Username: 3–30 alphanumeric chars, underscores, hyphens."""
    return bool(re.match(r'^[a-zA-Z0-9_-]{3,30}$', username))


def allowed_file(filename: str) -> bool:
    """Check if a filename has an allowed image extension."""
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def save_image(file_obj, subfolder: str = '') -> str | None:
    """
    Save an uploaded image file, resize if needed, and return the stored filename.
    Returns None if the file is invalid.
    """
    if not file_obj or not allowed_file(file_obj.filename):
        return None

    filename = secure_filename(file_obj.filename)
    ext = filename.rsplit('.', 1)[1].lower()
    unique_name = f"{uuid.uuid4().hex}.{ext}"

    dest_dir = os.path.join(UPLOAD_FOLDER, subfolder)
    os.makedirs(dest_dir, exist_ok=True)
    dest_path = os.path.join(dest_dir, unique_name)

    # Open, optionally resize, and save
    try:
        img = Image.open(file_obj)
        img.thumbnail(MAX_IMAGE_SIZE, Image.LANCZOS)
        # Convert RGBA/P to RGB for JPEG compatibility
        if img.mode in ('RGBA', 'P') and ext in ('jpg', 'jpeg'):
            img = img.convert('RGB')
        img.save(dest_path, optimize=True, quality=85)
    except Exception:
        return None

    return os.path.join(subfolder, unique_name) if subfolder else unique_name


def save_images(file_objects, subfolder: str = '', max_files: int = 8) -> list[str]:
    """Save multiple uploaded images and return the stored filenames."""
    saved = []
    for file_obj in (file_objects or [])[:max_files]:
        filename = save_image(file_obj, subfolder=subfolder)
        if filename:
            saved.append(filename)
    return saved


def delete_image(filename: str):
    """Delete an uploaded image file if it exists."""
    if filename:
        path = os.path.join(UPLOAD_FOLDER, filename)
        if os.path.exists(path):
            os.remove(path)


def delete_images(filenames):
    """Delete multiple uploaded image files."""
    for filename in filenames or []:
        delete_image(filename)


def now_utc_str() -> str:
    """Return current UTC time as ISO string (SQLite-compatible)."""
    return datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')


def parse_dt(dt_str: str) -> datetime:
    """Parse a SQLite datetime string to a timezone-aware datetime."""
    try:
        dt = datetime.strptime(dt_str, '%Y-%m-%d %H:%M:%S')
        return dt.replace(tzinfo=timezone.utc)
    except (ValueError, TypeError):
        return datetime.min.replace(tzinfo=timezone.utc)


def seconds_remaining(end_time_str: str) -> int:
    """Return seconds remaining until end_time (0 if already past)."""
    end = parse_dt(end_time_str)
    now = datetime.now(timezone.utc)
    delta = (end - now).total_seconds()
    return max(0, int(delta))


def format_currency(amount: float) -> str:
    """Format a float as a KSH currency string."""
    return f"KSh {amount:,.2f}"


def paginate(query_results: list, page: int, per_page: int) -> dict:
    """Slice a list for pagination and return metadata."""
    total = len(query_results)
    start = (page - 1) * per_page
    end = start + per_page
    return {
        'items': query_results[start:end],
        'total': total,
        'page': page,
        'per_page': per_page,
        'pages': max(1, (total + per_page - 1) // per_page),
        'has_prev': page > 1,
        'has_next': end < total,
    }
