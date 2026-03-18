# 🏛️ BidVault — Premium Online Auction System

BidVault is a fully functional, production-quality Online Auction System built with a modern tech stack. It features real-time bidding, user authentication, a beautiful responsive UI/UX, watchlist, notifications, and advanced auction management.

## 🚀 Features

* **User Management:** Secure registration, login, profile management, and avatars.
* **Auction Management:** Create, edit, and delete listings with image uploads, descriptions, categories, and timers.
* **Real-time Bidding:** Live bidding updates via WebSockets, automatic minimum bid calculations, and bid history tracking.
* **Smart Dashboard:** View active, ending soon, popular, and completed auctions.
* **Advanced Search & Filters:** Filter by category, status, sort by price/time, and global search.
* **Watchlist & Notifications:** Save favorite items and get notified when outbid or when an auction ends.
* **Premium UI/UX:** Clean, modern, responsive design with dark/light mode, skeleton loaders, toast notifications, and smooth animations.

## ⚙️ Tech Stack

* **Frontend:** HTML5, CSS3 (Custom Design System), Vanilla JavaScript (SPA Architecture)
* **Backend:** Python 3.11+, Flask, Flask-SocketIO (for real-time updates)
* **Database:** SQLite (Local storage, no external dependencies)
* **Authentication:** Flask-Login, Bcrypt password hashing

## 📦 Setup Instructions

The system is designed to run locally with zero external paid services.

### 1. Prerequisites

Ensure you have Python 3.11+ installed on your system.

### 2. Installation

Clone the repository or extract the project files, then navigate to the project directory:

```bash
cd auction_system
```

Install the required Python dependencies:

```bash
pip install -r requirements.txt
```

*(Optional but recommended: use a virtual environment `python -m venv venv` before installing dependencies).*

### 3. Running the Application

Start the server using the provided `run.py` script. This script will automatically initialize the SQLite database and seed it with categories and sample data on the first run.

```bash
python run.py
```

You should see output indicating the server is running:
```
============================================================
  🏛️  BidVault — Online Auction System
  🌐  Running at: http://localhost:5000
  📂  Database:   backend/auction.db
  📁  Uploads:    backend/uploads/
============================================================
```

### 4. Access the Application

Open your web browser and navigate to:
**http://localhost:5000**

## 🧪 Demo Accounts

The database comes pre-seeded with sample auctions, bids, and users. You can log in using any of the following demo accounts:

* **alice@example.com** / `password123`
* **edu@example.com** / `password123`
* **faith@example.com** / `password123`
* **dave@example.com** / `password123`

## 📁 Project Structure

```text
auction_system/
├── run.py                 # Main entry point to start the server
├── requirements.txt       # Python dependencies
├── README.md              # Setup instructions and documentation
├── backend/               # Flask backend application
│   ├── app.py             # Flask application factory and SocketIO setup
│   ├── database.py        # SQLite database schema and initialization
│   ├── seed_data.py       # Script to populate sample data
│   ├── routes/            # API endpoints (auth, auctions, bids, etc.)
│   └── utils/             # Helper functions (auth decorators, validators)
└── frontend/              # Frontend Single Page Application
    ├── index.html         # Main HTML shell
    └── static/
        ├── css/           # Stylesheets (main, components, animations)
        ├── js/            # JavaScript modules
        │   ├── app.js     # Router and main initialization
        │   ├── api.js     # Centralized API client
        │   ├── auth.js    # Authentication state management
        │   ├── utils.js   # Formatting, timers, and helpers
        │   ├── components.js # Modals, Toasts, Pagination
        │   └── pages/     # Individual page logic (home, auctions, detail, etc.)
        └── assets/        # Static assets (icons, placeholders)
```

## 🛡️ Security Features

* **Password Hashing:** Passwords are never stored in plain text (uses Bcrypt).
* **Input Validation:** Backend validation for all API inputs to prevent malformed data.
* **SQL Injection Prevention:** Uses parameterized queries and SQLAlchemy/SQLite best practices.
* **XSS Protection:** Frontend properly escapes all user-generated content before rendering.
* **Authorization:** Strict checks to prevent users from bidding on their own items, editing others' auctions, or accessing private endpoints.

---
*Built as a fully functional, modular, and visually attractive full-stack application.*
