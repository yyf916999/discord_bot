const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');

let db;

// Connect to the database and create tables if they don't exist
async function initializeDatabase() {
  db = await open({
    filename: './poll_bot.db',
    driver: sqlite3.Database
  });

  // Table for historical numbers
  await db.exec(`
    CREATE TABLE IF NOT EXISTS historical_numbers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      number INTEGER NOT NULL,
      date TEXT NOT NULL
    )
  `);

  // Table for user scores
  await db.exec(`
    CREATE TABLE IF NOT EXISTS user_scores (
      user_id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      total_votes INTEGER NOT NULL DEFAULT 0
    )
  `);

  // New table for total poll counts
  await db.exec(`
    CREATE TABLE IF NOT EXISTS poll_stats (
        total_polls INTEGER NOT NULL DEFAULT 0
        )
    `);

  console.log('Database connected and tables are ready.');
  return db;
}

// Function to get the database instance
function getDb() {
  if (!db) {
    throw new Error('Database not initialized. Call initializeDatabase first.');
  }
  return db;
}

module.exports = { initializeDatabase, getDb };