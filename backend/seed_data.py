"""
seed_data.py — Populate the database with sample users, auctions, and bids.
Run once after init_db() to have demo data ready.
"""

import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from datetime import datetime, timezone, timedelta
from backend.database import get_db, init_db, seed_categories
from backend.utils.helpers import hash_password, now_utc_str


def seed():
    init_db()
    seed_categories()
    conn = get_db()

    # ── Users ──────────────────────────────────────────────────────────────────
    users = [
        ('alice',   'alice@example.com',   hash_password('password123'), 'Passionate collector and vintage enthusiast.'),
        ('edu',     'edu@example.com',     hash_password('password123'), 'Tech gadget lover and electronics dealer.'),
        ('faith',   'faith@example.com',   hash_password('password123'), 'Artist and antique jewelry specialist.'),
        ('dave',    'dave@example.com',    hash_password('password123'), 'Sports memorabilia and outdoor gear.'),
        ('admin',   'admin@example.com',   hash_password('admin123'),    'Platform administrator.'),
    ]
    for u in users:
        try:
            conn.execute(
                "INSERT INTO users(username, email, password, bio) VALUES (?,?,?,?)", u
            )
        except Exception:
            pass  # Skip if already exists

    # Make admin
    conn.execute("UPDATE users SET is_admin=1 WHERE username='admin'")
    conn.commit()

    # Fetch user IDs
    def uid(name):
        return conn.execute("SELECT id FROM users WHERE username=?", (name,)).fetchone()['id']

    alice_id = uid('alice')
    edu_id   = uid('edu')
    faith_id = uid('faith')
    dave_id  = uid('dave')

    # Fetch category IDs
    def cid(name):
        row = conn.execute("SELECT id FROM categories WHERE name=?", (name,)).fetchone()
        return row['id'] if row else None

    now = datetime.now(timezone.utc)

    # ── Auctions ───────────────────────────────────────────────────────────────
    auctions = [
        # (seller_id, cat, title, desc, starting, increment, hours_from_now, image_placeholder)
        (edu_id,   'Electronics',      'Apple MacBook Pro 16" M3 Max',
         'Barely used MacBook Pro with M3 Max chip, 36GB RAM, 1TB SSD. Comes with original box and charger. Perfect condition, no scratches.',
         1200.00, 50.00, 72,  'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=500&h=500&fit=crop'),

        (edu_id,   'Electronics',      'Sony PlayStation 5 Console Bundle',
         'PS5 disc edition with two DualSense controllers, 3 games (Spider-Man 2, God of War Ragnarök, Horizon Forbidden West). Mint condition.',
         400.00,  25.00, 48,  'https://images.unsplash.com/photo-1606841837239-c5a1a4a07af7?w=500&h=500&fit=crop'),

        (faith_id, 'Jewelry & Watches','Vintage Rolex Submariner 1969',
         'Authentic 1969 Rolex Submariner ref. 1680. Original dial, case, and bracelet. Recently serviced by certified watchmaker. Comes with papers.',
         8500.00, 250.00, 120, 'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?w=500&h=500&fit=crop'),

        (faith_id, 'Art & Collectibles','Original Oil Painting — Coastal Sunset',
         'Hand-painted original oil on canvas, 24"×36". Signed by emerging artist Maria Chen. Comes with certificate of authenticity and custom frame.',
         350.00,  25.00, 96,  'https://images.unsplash.com/photo-1578926078328-123456789abc?w=500&h=500&fit=crop'),

        (alice_id, 'Fashion',          'Hermès Birkin 30 Togo Leather',
         'Authentic Hermès Birkin 30 in Togo leather, Gold hardware. Color: Etain (grey). Comes with full set: box, dust bag, lock, keys, clochette.',
         9500.00, 500.00, 168, 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?w=500&h=500&fit=crop'),

        (dave_id,  'Sports & Outdoors','Trek Madone SLR 9 Road Bike 2023',
         'Top-of-the-line carbon road bike. Shimano Dura-Ace Di2 groupset, Bontrager Aeolus RSL 51 wheels. Size 56cm. Only 500 miles ridden.',
         3200.00, 100.00, 60,  'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=500&h=500&fit=crop'),

        (alice_id, 'Vehicles',         '2019 Porsche 911 Carrera S',
         'One owner, 18,000 miles. PDK transmission, Sport Chrono Package, Bose audio, panoramic roof. Full service history. Guards Red.',
         75000.00, 1000.00, 240, 'https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=500&h=500&fit=crop'),

        (edu_id,   'Electronics',      'DJI Mavic 3 Pro Drone',
         'DJI Mavic 3 Pro with Fly More Combo. Includes 3 batteries, charging hub, ND filter set, shoulder bag. Under 5 hours flight time.',
         1800.00, 50.00, 36,  'https://images.unsplash.com/photo-1579829366248-204fe8413f31?w=500&h=500&fit=crop'),

        (faith_id, 'Home & Garden',    'Antique Victorian Writing Desk',
         'Stunning Victorian mahogany writing desk circa 1880. Original brass hardware, leather inlay top. Fully restored. Dimensions: 54"W × 30"D × 31"H.',
         1200.00, 50.00, 144, 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=500&h=500&fit=crop'),

        (dave_id,  'Sports & Outdoors','Signed Michael Jordan Chicago Bulls Jersey',
         'Authentic game-worn jersey signed by Michael Jordan. COA from PSA/DNA. Framed in UV-protective display case. Rare collector\'s item.',
         2500.00, 100.00, 200, 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=500&h=500&fit=crop'),

        # Ending very soon (1 hour)
        (alice_id, 'Electronics',      'iPhone 15 Pro Max 256GB — ENDING SOON',
         'Factory unlocked iPhone 15 Pro Max in Natural Titanium. 256GB storage. AppleCare+ until 2026. Includes original accessories.',
         750.00,  25.00, 1,   'https://images.unsplash.com/photo-1511707267537-b85faf00021e?w=500&h=500&fit=crop'),

        # Already ended
        (edu_id,   'Books & Media',    'First Edition Harry Potter Collection',
         'Complete set of first edition Harry Potter books (1-7). All in excellent condition with original dust jackets. Signed by J.K. Rowling.',
         5000.00, 200.00, -1,  'https://images.unsplash.com/photo-1507842217343-583f7270bfba?w=500&h=500&fit=crop'),
    ]

    auction_ids = []
    for a in auctions:
        seller_id, cat_name, title, desc, start_price, increment, hours, img = a
        end_time = (now + timedelta(hours=hours)).strftime('%Y-%m-%d %H:%M:%S')
        status   = 'ended' if hours < 0 else 'active'

        try:
            cur = conn.execute("""
                INSERT INTO auctions(seller_id, category_id, title, description,
                                     starting_price, current_price, min_increment,
                                     end_time, status, image)
                VALUES (?,?,?,?,?,?,?,?,?,?)
            """, (seller_id, cid(cat_name), title, desc,
                  start_price, start_price, increment, end_time, status, img))
            auction_ids.append((cur.lastrowid, seller_id, start_price, increment, status))
        except Exception as e:
            print(f"Skipping auction '{title}': {e}")

    conn.commit()

    # ── Bids ───────────────────────────────────────────────────────────────────
    bidders = [alice_id, edu_id, faith_id, dave_id]

    for aid, seller_id, start_price, increment, status in auction_ids:
        if status == 'ended':
            # Add several bids to the ended auction
            price = start_price
            for i, bidder in enumerate([b for b in bidders if b != seller_id][:3]):
                price += increment * (i + 1)
                conn.execute(
                    "INSERT INTO bids(auction_id, bidder_id, amount) VALUES (?,?,?)",
                    (aid, bidder, price)
                )
            # Set winner
            winner = [b for b in bidders if b != seller_id][2]
            conn.execute(
                "UPDATE auctions SET current_price=?, winner_id=? WHERE id=?",
                (price, winner, aid)
            )
        else:
            # Add 1-3 bids to active auctions
            import random
            num_bids = random.randint(1, 4)
            price = start_price
            available_bidders = [b for b in bidders if b != seller_id]
            for i in range(num_bids):
                bidder = available_bidders[i % len(available_bidders)]
                price += increment * random.uniform(1, 3)
                price = round(price, 2)
                conn.execute(
                    "INSERT INTO bids(auction_id, bidder_id, amount) VALUES (?,?,?)",
                    (aid, bidder, price)
                )
            conn.execute("UPDATE auctions SET current_price=? WHERE id=?", (price, aid))

    conn.commit()

    # ── Notifications ──────────────────────────────────────────────────────────
    conn.execute("""
        INSERT INTO notifications(user_id, type, message, auction_id)
        VALUES (?, 'outbid', 'You have been outbid on "Apple MacBook Pro 16"! New price: $1,350.00', 1)
    """, (alice_id,))
    conn.execute("""
        INSERT INTO notifications(user_id, type, message, auction_id)
        VALUES (?, 'won', 'Congratulations! You won "First Edition Harry Potter Collection"!', 12)
    """, (faith_id,))

    conn.commit()
    conn.close()
    print("[Seed] Sample data inserted successfully!")
    print("\nDemo accounts:")
    print("  alice@example.com   / password123")
    print("  edu@example.com     / password123")
    print("  faith@example.com   / password123")
    print("  dave@example.com    / password123")
    print("  admin@example.com   / admin123")


if __name__ == '__main__':
    seed()
