/**
 * Export routes
 */

import fs from 'fs/promises';
import path from 'path';
import { getDb } from '../database/index.js';
import { config } from '../config/index.js';
import { generateId } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function exportRoutes(fastify) {
  // Export connections
  fastify.get('/connections', {
    schema: {
      tags: ['Export'],
      summary: 'Export connections to JSON/CSV',
      querystring: {
        type: 'object',
        properties: {
          format: { type: 'string', enum: ['json', 'csv'], default: 'json' },
          sync: { type: 'boolean', default: false, description: 'Sync with LinkedIn first' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { format = 'json', sync = false } = request.query;
      const db = getDb();
      
      // Optionally sync first
      if (sync) {
        const connections = await fastify.linkedin.getConnections(0, 1000);
        if (connections?.elements) {
          for (const conn of connections.elements) {
            const profile = conn.miniProfile || conn;
            db.prepare(`
              INSERT OR REPLACE INTO connections 
              (id, profile_id, public_identifier, first_name, last_name, headline, company, connected_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            `).run(
              generateId(),
              profile.entityUrn || profile.publicIdentifier,
              profile.publicIdentifier,
              profile.firstName,
              profile.lastName,
              profile.occupation || profile.headline,
              profile.company?.name || '',
              conn.connectedAt || new Date().toISOString()
            );
          }
        }
      }
      
      const connections = db.prepare('SELECT * FROM connections ORDER BY connected_at DESC').all();
      
      // Generate filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `connections-${timestamp}.${format}`;
      const filepath = path.join(config.paths.exports, filename);
      
      // Ensure exports directory exists
      await fs.mkdir(config.paths.exports, { recursive: true });
      
      let content;
      if (format === 'csv') {
        const headers = ['profile_id', 'public_identifier', 'first_name', 'last_name', 'headline', 'company', 'connected_at'];
        const rows = connections.map(c => headers.map(h => `"${(c[h] || '').replace(/"/g, '""')}"`).join(','));
        content = [headers.join(','), ...rows].join('\n');
        reply.header('Content-Type', 'text/csv');
      } else {
        content = JSON.stringify(connections, null, 2);
        reply.header('Content-Type', 'application/json');
      }
      
      await fs.writeFile(filepath, content);
      
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      return content;
    } catch (error) {
      logger.error('Failed to export connections:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Export messages
  fastify.get('/messages', {
    schema: {
      tags: ['Export'],
      summary: 'Export messages to JSON/CSV',
      querystring: {
        type: 'object',
        properties: {
          format: { type: 'string', enum: ['json', 'csv'], default: 'json' },
          conversationId: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { format = 'json', conversationId } = request.query;
      const db = getDb();
      
      let query = 'SELECT * FROM messages';
      const params = [];
      
      if (conversationId) {
        query += ' WHERE conversation_id = ?';
        params.push(conversationId);
      }
      
      query += ' ORDER BY sent_at DESC';
      
      const messages = db.prepare(query).all(...params);
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `messages-${timestamp}.${format}`;
      const filepath = path.join(config.paths.exports, filename);
      
      await fs.mkdir(config.paths.exports, { recursive: true });
      
      let content;
      if (format === 'csv') {
        const headers = ['conversation_id', 'sender_id', 'content', 'is_outgoing', 'sent_at'];
        const rows = messages.map(m => headers.map(h => `"${(String(m[h] || '')).replace(/"/g, '""')}"`).join(','));
        content = [headers.join(','), ...rows].join('\n');
        reply.header('Content-Type', 'text/csv');
      } else {
        content = JSON.stringify(messages, null, 2);
        reply.header('Content-Type', 'application/json');
      }
      
      await fs.writeFile(filepath, content);
      
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      return content;
    } catch (error) {
      logger.error('Failed to export messages:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Export jobs
  fastify.get('/jobs', {
    schema: {
      tags: ['Export'],
      summary: 'Export saved/applied jobs to JSON/CSV',
      querystring: {
        type: 'object',
        properties: {
          format: { type: 'string', enum: ['json', 'csv'], default: 'json' },
          type: { type: 'string', enum: ['saved', 'applied', 'all'], default: 'all' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { format = 'json', type = 'all' } = request.query;
      const db = getDb();
      
      let query = 'SELECT * FROM jobs';
      
      if (type === 'saved') {
        query += ' WHERE saved = 1';
      } else if (type === 'applied') {
        query += ' WHERE applied = 1';
      }
      
      query += ' ORDER BY updated_at DESC';
      
      const jobs = db.prepare(query).all();
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `jobs-${type}-${timestamp}.${format}`;
      const filepath = path.join(config.paths.exports, filename);
      
      await fs.mkdir(config.paths.exports, { recursive: true });
      
      let content;
      if (format === 'csv') {
        const headers = ['job_id', 'title', 'company', 'location', 'job_type', 'saved', 'applied', 'applied_at', 'notes'];
        const rows = jobs.map(j => headers.map(h => `"${(String(j[h] || '')).replace(/"/g, '""')}"`).join(','));
        content = [headers.join(','), ...rows].join('\n');
        reply.header('Content-Type', 'text/csv');
      } else {
        content = JSON.stringify(jobs, null, 2);
        reply.header('Content-Type', 'application/json');
      }
      
      await fs.writeFile(filepath, content);
      
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      return content;
    } catch (error) {
      logger.error('Failed to export jobs:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Export activity log
  fastify.get('/activity', {
    schema: {
      tags: ['Export'],
      summary: 'Export activity log',
      querystring: {
        type: 'object',
        properties: {
          format: { type: 'string', enum: ['json', 'csv'], default: 'json' },
          days: { type: 'integer', default: 30 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { format = 'json', days = 30 } = request.query;
      const db = getDb();
      
      const activity = db.prepare(`
        SELECT * FROM activity_log
        WHERE created_at >= DATE('now', '-${days} days')
        ORDER BY created_at DESC
      `).all();
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `activity-${days}days-${timestamp}.${format}`;
      const filepath = path.join(config.paths.exports, filename);
      
      await fs.mkdir(config.paths.exports, { recursive: true });
      
      let content;
      if (format === 'csv') {
        const headers = ['action', 'entity_type', 'entity_id', 'details', 'created_at'];
        const rows = activity.map(a => headers.map(h => `"${(String(a[h] || '')).replace(/"/g, '""')}"`).join(','));
        content = [headers.join(','), ...rows].join('\n');
        reply.header('Content-Type', 'text/csv');
      } else {
        content = JSON.stringify(activity, null, 2);
        reply.header('Content-Type', 'application/json');
      }
      
      await fs.writeFile(filepath, content);
      
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      return content;
    } catch (error) {
      logger.error('Failed to export activity:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Export analytics
  fastify.get('/analytics', {
    schema: {
      tags: ['Export'],
      summary: 'Export analytics snapshots',
      querystring: {
        type: 'object',
        properties: {
          format: { type: 'string', enum: ['json', 'csv'], default: 'json' },
          days: { type: 'integer', default: 90 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { format = 'json', days = 90 } = request.query;
      const db = getDb();
      
      const snapshots = db.prepare(`
        SELECT * FROM analytics_snapshots
        WHERE date >= DATE('now', '-${days} days')
        ORDER BY date DESC
      `).all();
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `analytics-${days}days-${timestamp}.${format}`;
      const filepath = path.join(config.paths.exports, filename);
      
      await fs.mkdir(config.paths.exports, { recursive: true });
      
      let content;
      if (format === 'csv') {
        const headers = ['date', 'connections_count', 'profile_views', 'search_appearances', 'messages_sent', 'messages_received'];
        const rows = snapshots.map(s => headers.map(h => `"${(String(s[h] || '')).replace(/"/g, '""')}"`).join(','));
        content = [headers.join(','), ...rows].join('\n');
        reply.header('Content-Type', 'text/csv');
      } else {
        content = JSON.stringify(snapshots, null, 2);
        reply.header('Content-Type', 'application/json');
      }
      
      await fs.writeFile(filepath, content);
      
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      return content;
    } catch (error) {
      logger.error('Failed to export analytics:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // List exported files
  fastify.get('/files', {
    schema: {
      tags: ['Export'],
      summary: 'List exported files',
    },
  }, async (request, reply) => {
    try {
      await fs.mkdir(config.paths.exports, { recursive: true });
      const files = await fs.readdir(config.paths.exports);
      
      const fileDetails = await Promise.all(
        files.map(async (name) => {
          const filepath = path.join(config.paths.exports, name);
          const stats = await fs.stat(filepath);
          return {
            name,
            size: stats.size,
            created: stats.birthtime,
            url: `/exports/${name}`,
          };
        })
      );
      
      return { success: true, data: fileDetails.sort((a, b) => b.created - a.created) };
    } catch (error) {
      logger.error('Failed to list exports:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Delete exported file
  fastify.delete('/files/:filename', {
    schema: {
      tags: ['Export'],
      summary: 'Delete an exported file',
      params: {
        type: 'object',
        properties: {
          filename: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { filename } = request.params;
      const filepath = path.join(config.paths.exports, filename);
      
      await fs.unlink(filepath);
      
      return { success: true, message: 'File deleted' };
    } catch (error) {
      logger.error('Failed to delete file:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Full backup
  fastify.get('/backup', {
    schema: {
      tags: ['Export'],
      summary: 'Create full database backup',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      
      const backup = {
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        data: {
          connections: db.prepare('SELECT * FROM connections').all(),
          messages: db.prepare('SELECT * FROM messages').all(),
          conversations: db.prepare('SELECT * FROM conversations').all(),
          posts: db.prepare('SELECT * FROM posts').all(),
          jobs: db.prepare('SELECT * FROM jobs').all(),
          jobAlerts: db.prepare('SELECT * FROM job_alerts').all(),
          templates: db.prepare('SELECT * FROM templates').all(),
          targetLists: db.prepare('SELECT * FROM target_lists').all(),
          settings: db.prepare('SELECT * FROM settings').all(),
          activityLog: db.prepare('SELECT * FROM activity_log').all(),
          analyticsSnapshots: db.prepare('SELECT * FROM analytics_snapshots').all(),
        },
      };
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `backup-${timestamp}.json`;
      const filepath = path.join(config.paths.exports, filename);
      
      await fs.mkdir(config.paths.exports, { recursive: true });
      await fs.writeFile(filepath, JSON.stringify(backup, null, 2));
      
      reply.header('Content-Type', 'application/json');
      reply.header('Content-Disposition', `attachment; filename="${filename}"`);
      
      return backup;
    } catch (error) {
      logger.error('Failed to create backup:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Restore from backup
  fastify.post('/restore', {
    schema: {
      tags: ['Export'],
      summary: 'Restore from backup file',
      body: {
        type: 'object',
        required: ['data'],
        properties: {
          data: { type: 'object' },
          merge: { type: 'boolean', default: false, description: 'Merge with existing data instead of replacing' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { data, merge = false } = request.body;
      const db = getDb();
      
      if (!data || !data.data) {
        reply.code(400);
        return { success: false, message: 'Invalid backup format' };
      }
      
      const backupData = data.data;
      
      // If not merging, clear existing data
      if (!merge) {
        db.exec(`
          DELETE FROM connections;
          DELETE FROM messages;
          DELETE FROM conversations;
          DELETE FROM posts;
          DELETE FROM jobs;
          DELETE FROM job_alerts;
          DELETE FROM templates;
          DELETE FROM target_lists;
          DELETE FROM settings;
        `);
      }
      
      // Restore data
      let restored = 0;
      
      for (const table of Object.keys(backupData)) {
        const rows = backupData[table];
        if (Array.isArray(rows)) {
          for (const row of rows) {
            try {
              const columns = Object.keys(row);
              const placeholders = columns.map(() => '?').join(', ');
              const insertQuery = `INSERT OR REPLACE INTO ${table.replace(/([A-Z])/g, '_$1').toLowerCase()} (${columns.join(', ')}) VALUES (${placeholders})`;
              db.prepare(insertQuery).run(...Object.values(row));
              restored++;
            } catch (e) {
              // Skip invalid rows
            }
          }
        }
      }
      
      return { success: true, message: 'Backup restored', rowsRestored: restored };
    } catch (error) {
      logger.error('Failed to restore backup:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
