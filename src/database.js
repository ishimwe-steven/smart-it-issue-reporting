
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

function initializeDatabase(
    databasePath = process.env.DB_PATH ||
        path.join(__dirname, '../data/issues.db')
) {
    if (databasePath !== ':memory:') {
        fs.mkdirSync(path.dirname(databasePath), {
            recursive: true
        });
    }

    const db = new DatabaseSync(databasePath);

    db.exec(`
        CREATE TABLE IF NOT EXISTS issues (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            reporter_name TEXT NOT NULL,
            equipment TEXT NOT NULL,
            category TEXT NOT NULL,
            location TEXT NOT NULL,
            description TEXT NOT NULL,

            priority TEXT NOT NULL DEFAULT 'Medium'
                CHECK (
                    priority IN (
                        'Low', 'Medium', 'High', 'Critical'
                    )
                ),

            status TEXT NOT NULL DEFAULT 'Pending'
                CHECK (
                    status IN (
                        'Pending', 'In Progress', 'Resolved'
                    )
                ),

            created_at TEXT NOT NULL
                DEFAULT CURRENT_TIMESTAMP,

            updated_at TEXT NOT NULL
                DEFAULT CURRENT_TIMESTAMP
        );
    `);

    return db;
}

module.exports = { initializeDatabase };
