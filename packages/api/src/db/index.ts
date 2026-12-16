/**
 * Database initialization and connection management
 * Uses better-sqlite3 for synchronous SQLite operations
 */

import Database from 'better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCHEMA, INDEXES } from './schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Database file location
const DB_DIR = join(__dirname, '..', '..', 'data');
const DB_PATH = process.env.DATABASE_PATH || join(DB_DIR, 'dirmegle.db');

let db: Database.Database | null = null;

/**
 * Run migrations to add missing columns to existing tables
 */
function runMigrations(database: Database.Database): void {
  const migrations = [
    // Add OAuth columns to users table if they don't exist
    // Note: SQLite doesn't allow UNIQUE in ALTER TABLE, so we add columns without UNIQUE
    // and create unique indexes separately in the INDEXES array
    {
      check: `SELECT COUNT(*) as count FROM pragma_table_info('users') WHERE name = 'google_id'`,
      migrate: `ALTER TABLE users ADD COLUMN google_id TEXT`,
      description: 'Add google_id column to users'
    },
    {
      check: `SELECT COUNT(*) as count FROM pragma_table_info('users') WHERE name = 'github_id'`,
      migrate: `ALTER TABLE users ADD COLUMN github_id TEXT`,
      description: 'Add github_id column to users'
    },
    {
      check: `SELECT COUNT(*) as count FROM pragma_table_info('users') WHERE name = 'sex'`,
      migrate: `ALTER TABLE users ADD COLUMN sex TEXT DEFAULT NULL`,
      description: 'Add sex column to users'
    },
    {
      check: `SELECT COUNT(*) as count FROM pragma_table_info('users') WHERE name = 'country'`,
      migrate: `ALTER TABLE users ADD COLUMN country TEXT DEFAULT NULL`,
      description: 'Add country column to users'
    },
    {
      check: `SELECT COUNT(*) as count FROM pragma_table_info('users') WHERE name = 'country_code'`,
      migrate: `ALTER TABLE users ADD COLUMN country_code TEXT DEFAULT NULL`,
      description: 'Add country_code column to users'
    }
  ];

  for (const migration of migrations) {
    try {
      const result = database.prepare(migration.check).get() as { count: number };
      if (result.count === 0) {
        database.exec(migration.migrate);
        console.log(`[DB] Migration: ${migration.description}`);
      }
    } catch (error) {
      console.error(`[DB] Migration error (${migration.description}):`, error);
      // Don't throw - continue with other migrations
    }
  }
}

/**
 * Initialize the database connection and create tables
 */
export function initDatabase(): Database.Database {
  if (db) {
    return db;
  }

  // Ensure data directory exists
  const dbDir = dirname(DB_PATH);
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true });
  }

  // Create database connection with optimizations
  db = new Database(DB_PATH);

  // Enable WAL mode for better concurrency
  db.pragma('journal_mode = WAL');

  // Enable foreign keys
  db.pragma('foreign_keys = ON');

  // Performance optimizations
  db.pragma('synchronous = NORMAL');
  db.pragma('cache_size = -64000'); // 64MB cache
  db.pragma('temp_store = MEMORY');
  db.pragma('mmap_size = 268435456'); // 256MB memory-mapped I/O

  // Create tables
  for (const [tableName, createSQL] of Object.entries(SCHEMA)) {
    try {
      db.exec(createSQL);
      console.log(`[DB] Table '${tableName}' initialized`);
    } catch (error) {
      console.error(`[DB] Error creating table '${tableName}':`, error);
      throw error;
    }
  }

  // Run migrations to add missing columns to existing tables
  runMigrations(db);

  // Everything we count or show publicly reads these, not the raw tables, so AI
  // hosts never pass as people. Early hosts used <username><digits>@gmail.com
  // style addresses; current ones use @bots.dirmegle.com.
  db.exec(`
    DROP VIEW IF EXISTS people_matches;
    DROP VIEW IF EXISTS people;
    CREATE VIEW people AS SELECT * FROM users
      WHERE email NOT LIKE '%@bots.dirmegle.com'
        AND email NOT GLOB lower(username) || '[0-9]@*'
        AND email NOT GLOB lower(username) || '[0-9][0-9]@*'
        AND email NOT GLOB lower(username) || '[0-9][0-9][0-9]@*';
    CREATE VIEW people_matches AS SELECT * FROM matches m
      WHERE NOT EXISTS (
        SELECT 1 FROM json_each(m.participants) j
        WHERE j.value IN (SELECT id FROM users) AND j.value NOT IN (SELECT id FROM people)
      );
  `);

  // Create indexes
  for (const indexSQL of INDEXES) {
    try {
      db.exec(indexSQL);
    } catch (error) {
      // Ignore index errors for columns that might not exist yet
      const errorMsg = String(error);
      if (!errorMsg.includes('no such column')) {
        console.error(`[DB] Error creating index:`, error);
      }
    }
  }

  console.log(`[DB] Database initialized at ${DB_PATH}`);
  return db;
}

/**
 * Get the database connection
 * @throws Error if database is not initialized
 */
export function getDatabase(): Database.Database {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return db;
}

/**
 * Close the database connection gracefully
 */
export function closeDatabase(): void {
  if (db) {
    db.close();
    db = null;
    console.log('[DB] Database connection closed');
  }
}

/**
 * Execute a transaction with automatic rollback on error
 */
export function transaction<T>(fn: (db: Database.Database) => T): T {
  const database = getDatabase();
  return database.transaction(fn)(database);
}

/**
 * Generate a unique ID (UUID v4 format)
 */
export function generateId(): string {
  return crypto.randomUUID();
}

/**
 * Utility function to parse JSON fields from database
 */
export function parseJsonField<T>(value: string | null, defaultValue: T): T {
  if (!value) return defaultValue;
  try {
    return JSON.parse(value) as T;
  } catch {
    return defaultValue;
  }
}

/**
 * Utility function to stringify JSON fields for database
 */
export function stringifyJsonField<T>(value: T): string {
  return JSON.stringify(value);
}

// Export database types
export type { Database } from 'better-sqlite3';
