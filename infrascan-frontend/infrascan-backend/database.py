import sqlite3
from pathlib import Path
from contextlib import contextmanager

DATABASE = Path(__file__).with_name("infrascan.db")


def init_db():
    """Create all tables if they don't exist."""
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS inspections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            inspection_id TEXT UNIQUE NOT NULL,
            structure_name TEXT NOT NULL,
            structure_type TEXT NOT NULL DEFAULT 'Building',
            location TEXT DEFAULT '',
            latitude REAL,
            longitude REAL,
            status TEXT DEFAULT 'In progress',
            severity TEXT DEFAULT 'Pending',
            damage_percentage REAL,
            confidence REAL,
            crack_count INTEGER DEFAULT 0,
            image_filename TEXT,
            result_image_filename TEXT,
            notes TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            user_id INTEGER,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)

    conn.commit()
    conn.close()
    print("InfraScan database initialized successfully!")


@contextmanager
def get_db():
    """Context manager for database connections."""
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


if __name__ == "__main__":
    init_db()
