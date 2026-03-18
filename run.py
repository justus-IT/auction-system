"""
run.py - Entry point for the BidVault Auction System.
Run this file to start the server: python run.py
"""

import os
import sys

from dotenv import load_dotenv

# Ensure the project root is on the Python path
sys.path.insert(0, os.path.dirname(__file__))

from backend.app import create_app
from backend.database import init_db, seed_categories

if __name__ == '__main__':
    load_dotenv()

    print("[*] Initializing database...")
    init_db()
    seed_categories()

    app, sio = create_app()

    port = int(os.environ.get('PORT', 5000))
    debug = os.environ.get('DEBUG', 'true').lower() == 'true'

    print(f"\n{'=' * 60}")
    print("  BidVault - Online Auction System")
    print(f"  Running at: http://localhost:{port}")
    print("  Database:   backend/auction.db")
    print("  Uploads:    backend/uploads/")
    print(f"{'=' * 60}\n")

    sio.run(app, host='0.0.0.0', port=port, debug=debug, use_reloader=False)
