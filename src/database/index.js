/**
 * Database initialization and management using better-sqlite3
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

let db = null;

/**
 * Initialize the database
 */
export function initDatabase() {
  try {
    // Ensure data directory exists
    const dataDir = path.dirname(config.database.path);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    // Create database connection
    db = new Database(config.database.path);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    // Run migrations
    runMigrations();

    logger.info(`Database initialized at ${config.database.path}`);
    return db;
  } catch (error) {
    logger.error('Failed to initialize database:', error);
    throw error;
  }
}

/**
 * Run database migrations
 */
function runMigrations() {
  // Create tables
  db.exec(`
    -- Settings table
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Connections table
    CREATE TABLE IF NOT EXISTS connections (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL,
      public_identifier TEXT,
      first_name TEXT,
      last_name TEXT,
      headline TEXT,
      profile_picture TEXT,
      company TEXT,
      location TEXT,
      connected_at DATETIME,
      notes TEXT,
      tags TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Connection requests sent
    CREATE TABLE IF NOT EXISTS connection_requests (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL,
      public_identifier TEXT,
      name TEXT,
      message TEXT,
      status TEXT DEFAULT 'pending',
      sent_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      responded_at DATETIME
    );

    -- Messages table
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender_id TEXT,
      recipient_id TEXT,
      content TEXT,
      sent_at DATETIME,
      is_outgoing INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Conversations table
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      participant_id TEXT,
      participant_name TEXT,
      participant_profile TEXT,
      last_message TEXT,
      last_message_at DATETIME,
      unread_count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Posts table
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      activity_urn TEXT,
      content TEXT,
      visibility TEXT,
      likes_count INTEGER DEFAULT 0,
      comments_count INTEGER DEFAULT 0,
      shares_count INTEGER DEFAULT 0,
      posted_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Jobs table
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      title TEXT,
      company TEXT,
      company_id TEXT,
      location TEXT,
      description TEXT,
      job_type TEXT,
      experience_level TEXT,
      posted_at DATETIME,
      applied INTEGER DEFAULT 0,
      saved INTEGER DEFAULT 0,
      applied_at DATETIME,
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Job alerts table
    CREATE TABLE IF NOT EXISTS job_alerts (
      id TEXT PRIMARY KEY,
      keywords TEXT NOT NULL,
      location TEXT,
      job_type TEXT,
      experience_level TEXT,
      remote TEXT,
      is_active INTEGER DEFAULT 1,
      last_checked DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Profile views table
    CREATE TABLE IF NOT EXISTS profile_views (
      id TEXT PRIMARY KEY,
      viewer_id TEXT,
      viewer_name TEXT,
      viewer_headline TEXT,
      viewer_profile TEXT,
      viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Search results cache
    CREATE TABLE IF NOT EXISTS search_cache (
      id TEXT PRIMARY KEY,
      query TEXT NOT NULL,
      search_type TEXT NOT NULL,
      results TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Automation tasks table
    CREATE TABLE IF NOT EXISTS automation_tasks (
      id TEXT PRIMARY KEY,
      task_type TEXT NOT NULL,
      target_id TEXT,
      target_name TEXT,
      status TEXT DEFAULT 'pending',
      scheduled_at DATETIME,
      executed_at DATETIME,
      result TEXT,
      error TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Activity log
    CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      details TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Analytics snapshots
    CREATE TABLE IF NOT EXISTS analytics_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date DATE NOT NULL,
      connections_count INTEGER DEFAULT 0,
      profile_views INTEGER DEFAULT 0,
      post_impressions INTEGER DEFAULT 0,
      search_appearances INTEGER DEFAULT 0,
      messages_sent INTEGER DEFAULT 0,
      messages_received INTEGER DEFAULT 0,
      connection_requests_sent INTEGER DEFAULT 0,
      connection_requests_received INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(date)
    );

    -- Webhooks table
    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      events TEXT NOT NULL,
      secret TEXT,
      is_active INTEGER DEFAULT 1,
      last_triggered DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Templates table (for messages, posts)
    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      content TEXT NOT NULL,
      variables TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Target lists for automation
    CREATE TABLE IF NOT EXISTS target_lists (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      type TEXT NOT NULL,
      criteria TEXT,
      profiles TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- Daily limits tracking
    CREATE TABLE IF NOT EXISTS daily_limits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date DATE NOT NULL,
      action_type TEXT NOT NULL,
      count INTEGER DEFAULT 0,
      max_limit INTEGER NOT NULL,
      UNIQUE(date, action_type)
    );

    -- Create indexes
    CREATE INDEX IF NOT EXISTS idx_connections_profile_id ON connections(profile_id);
    CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
    CREATE INDEX IF NOT EXISTS idx_jobs_job_id ON jobs(job_id);
    CREATE INDEX IF NOT EXISTS idx_automation_tasks_status ON automation_tasks(status);
    CREATE INDEX IF NOT EXISTS idx_activity_log_action ON activity_log(action);
    CREATE INDEX IF NOT EXISTS idx_analytics_date ON analytics_snapshots(date);
  `);

  logger.info('Database migrations completed');
}

/**
 * Get database instance
 */
export function getDb() {
  if (!db) {
    throw new Error('Database not initialized');
  }
  return db;
}

/**
 * Close database connection
 */
export function closeDatabase() {
  if (db) {
    db.close();
    db = null;
    logger.info('Database connection closed');
  }
}

// Export database instance getter
export default { initDatabase, getDb, closeDatabase };
