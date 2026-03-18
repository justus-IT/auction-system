"""
database.py - SQLite database initialization and schema management.
Handles all table creation and provides a connection factory.
"""

import os
import sqlite3

DB_PATH = os.path.join(os.path.dirname(__file__), 'auction.db')


def get_db():
    """Return a new SQLite connection with row_factory for dict-like access."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


def init_db():
    """Create all tables if they do not already exist."""
    conn = get_db()
    cur = conn.cursor()

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            username    TEXT    NOT NULL UNIQUE,
            email       TEXT    NOT NULL UNIQUE,
            password    TEXT    NOT NULL,
            avatar      TEXT    DEFAULT NULL,
            bio         TEXT    DEFAULT '',
            is_admin    INTEGER DEFAULT 0,
            created_at  TEXT    DEFAULT (datetime('now'))
        )
    """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS categories (
            id    INTEGER PRIMARY KEY AUTOINCREMENT,
            name  TEXT    NOT NULL UNIQUE,
            icon  TEXT    DEFAULT 'tag'
        )
    """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS auctions (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            seller_id       INTEGER NOT NULL REFERENCES users(id),
            category_id     INTEGER REFERENCES categories(id),
            title           TEXT    NOT NULL,
            description     TEXT    NOT NULL,
            image           TEXT    DEFAULT NULL,
            starting_price  REAL    NOT NULL,
            current_price   REAL    NOT NULL,
            min_increment   REAL    NOT NULL DEFAULT 1.0,
            reserve_price   REAL    DEFAULT NULL,
            status          TEXT    NOT NULL DEFAULT 'active',
            start_time      TEXT    DEFAULT (datetime('now')),
            end_time        TEXT    NOT NULL,
            winner_id       INTEGER REFERENCES users(id),
            view_count      INTEGER DEFAULT 0,
            created_at      TEXT    DEFAULT (datetime('now'))
        )
    """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS auction_images (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            auction_id   INTEGER NOT NULL REFERENCES auctions(id) ON DELETE CASCADE,
            filename     TEXT    NOT NULL,
            sort_order   INTEGER NOT NULL DEFAULT 0,
            created_at   TEXT    DEFAULT (datetime('now'))
        )
    """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS bids (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            auction_id  INTEGER NOT NULL REFERENCES auctions(id),
            bidder_id   INTEGER NOT NULL REFERENCES users(id),
            amount      REAL    NOT NULL,
            is_winning  INTEGER DEFAULT 0,
            created_at  TEXT    DEFAULT (datetime('now'))
        )
    """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS notifications (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id     INTEGER NOT NULL REFERENCES users(id),
            type        TEXT    NOT NULL,
            message     TEXT    NOT NULL,
            auction_id  INTEGER REFERENCES auctions(id),
            is_read     INTEGER DEFAULT 0,
            created_at  TEXT    DEFAULT (datetime('now'))
        )
    """
    )

    cur.execute(
        """
        CREATE TABLE IF NOT EXISTS watchlist (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id     INTEGER NOT NULL REFERENCES users(id),
            auction_id  INTEGER NOT NULL REFERENCES auctions(id),
            created_at  TEXT    DEFAULT (datetime('now')),
            UNIQUE(user_id, auction_id)
        )
    """
    )

    cur.execute("CREATE INDEX IF NOT EXISTS idx_auctions_status ON auctions(status)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_auctions_end_time ON auctions(end_time)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_bids_auction ON bids(auction_id)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_bids_bidder ON bids(bidder_id)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id)")
    cur.execute("CREATE INDEX IF NOT EXISTS idx_auction_images_auction ON auction_images(auction_id, sort_order)")

    cur.execute(
        """
        INSERT INTO auction_images(auction_id, filename, sort_order)
        SELECT a.id, a.image, 0
        FROM auctions a
        WHERE a.image IS NOT NULL
          AND a.image != ''
          AND NOT EXISTS (
              SELECT 1 FROM auction_images ai
              WHERE ai.auction_id = a.id AND ai.filename = a.image
          )
    """
    )

    conn.commit()
    conn.close()
    print("[DB] Database initialized successfully.")


def seed_categories():
    """Insert default categories if the table is empty."""
    conn = get_db()
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*) FROM categories")
    if cur.fetchone()[0] == 0:
        categories = [
            ("Electronics", "fa-laptop"),
            ("Fashion", "fa-shirt"),
            ("Art & Collectibles", "fa-palette"),
            ("Vehicles", "fa-car"),
            ("Home & Garden", "fa-home"),
            ("Sports & Outdoors", "fa-basketball"),
            ("Jewelry & Watches", "fa-ring"),
            ("Books & Media", "fa-book"),
            ("Toys & Hobbies", "fa-gamepad"),
            ("Other", "fa-box"),
        ]
        cur.executemany("INSERT INTO categories(name, icon) VALUES (?, ?)", categories)
        conn.commit()
        print("[DB] Default categories seeded.")
    conn.close()


if __name__ == "__main__":
    init_db()
    seed_categories()
