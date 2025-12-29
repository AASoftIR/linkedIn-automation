/**
 * Settings routes
 */

import { getDb } from '../database/index.js';
import { logger } from '../utils/logger.js';

export default async function settingsRoutes(fastify) {
  // Get all settings
  fastify.get('/', {
    schema: {
      tags: ['Settings'],
      summary: 'Get all settings',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const settings = db.prepare('SELECT * FROM settings').all();
      
      const settingsMap = {};
      for (const s of settings) {
        try {
          settingsMap[s.key] = JSON.parse(s.value);
        } catch {
          settingsMap[s.key] = s.value;
        }
      }
      
      return { success: true, data: settingsMap };
    } catch (error) {
      logger.error('Failed to get settings:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get specific setting
  fastify.get('/:key', {
    schema: {
      tags: ['Settings'],
      summary: 'Get a specific setting',
      params: {
        type: 'object',
        properties: {
          key: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const db = getDb();
      
      const setting = db.prepare('SELECT * FROM settings WHERE key = ?').get(key);
      
      if (!setting) {
        reply.code(404);
        return { success: false, message: 'Setting not found' };
      }
      
      let value;
      try {
        value = JSON.parse(setting.value);
      } catch {
        value = setting.value;
      }
      
      return { success: true, data: { key, value } };
    } catch (error) {
      logger.error('Failed to get setting:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Set a setting
  fastify.put('/:key', {
    schema: {
      tags: ['Settings'],
      summary: 'Set a setting value',
      params: {
        type: 'object',
        properties: {
          key: { type: 'string' },
        },
      },
      body: {
        type: 'object',
        required: ['value'],
        properties: {
          value: {},
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const { value } = request.body;
      const db = getDb();
      
      const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
      
      db.prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP
      `).run(key, stringValue, stringValue);
      
      return { success: true, message: 'Setting saved', data: { key, value } };
    } catch (error) {
      logger.error('Failed to set setting:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Delete a setting
  fastify.delete('/:key', {
    schema: {
      tags: ['Settings'],
      summary: 'Delete a setting',
    },
  }, async (request, reply) => {
    try {
      const { key } = request.params;
      const db = getDb();
      
      db.prepare('DELETE FROM settings WHERE key = ?').run(key);
      
      return { success: true, message: 'Setting deleted' };
    } catch (error) {
      logger.error('Failed to delete setting:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Batch update settings
  fastify.patch('/', {
    schema: {
      tags: ['Settings'],
      summary: 'Update multiple settings at once',
      body: {
        type: 'object',
        additionalProperties: true,
      },
    },
  }, async (request, reply) => {
    try {
      const settings = request.body;
      const db = getDb();
      
      const stmt = db.prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP
      `);
      
      for (const [key, value] of Object.entries(settings)) {
        const stringValue = typeof value === 'string' ? value : JSON.stringify(value);
        stmt.run(key, stringValue, stringValue);
      }
      
      return { success: true, message: 'Settings updated', count: Object.keys(settings).length };
    } catch (error) {
      logger.error('Failed to update settings:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get automation settings
  fastify.get('/automation', {
    schema: {
      tags: ['Settings'],
      summary: 'Get automation-related settings',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      
      const automationKeys = [
        'auto_connect_enabled',
        'auto_connect_daily_limit',
        'auto_message_enabled',
        'auto_message_daily_limit',
        'auto_like_enabled',
        'auto_like_daily_limit',
        'auto_profile_view_enabled',
        'auto_profile_view_daily_limit',
        'birthday_wishes_enabled',
        'job_alerts_enabled',
      ];
      
      const settings = {};
      for (const key of automationKeys) {
        const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
        if (row) {
          try {
            settings[key] = JSON.parse(row.value);
          } catch {
            settings[key] = row.value;
          }
        }
      }
      
      return { success: true, data: settings };
    } catch (error) {
      logger.error('Failed to get automation settings:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Update automation settings
  fastify.put('/automation', {
    schema: {
      tags: ['Settings'],
      summary: 'Update automation settings',
      body: {
        type: 'object',
        properties: {
          autoConnectEnabled: { type: 'boolean' },
          autoConnectDailyLimit: { type: 'integer' },
          autoMessageEnabled: { type: 'boolean' },
          autoMessageDailyLimit: { type: 'integer' },
          autoLikeEnabled: { type: 'boolean' },
          autoLikeDailyLimit: { type: 'integer' },
          autoProfileViewEnabled: { type: 'boolean' },
          autoProfileViewDailyLimit: { type: 'integer' },
          birthdayWishesEnabled: { type: 'boolean' },
          jobAlertsEnabled: { type: 'boolean' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const settings = request.body;
      const db = getDb();
      
      const keyMap = {
        autoConnectEnabled: 'auto_connect_enabled',
        autoConnectDailyLimit: 'auto_connect_daily_limit',
        autoMessageEnabled: 'auto_message_enabled',
        autoMessageDailyLimit: 'auto_message_daily_limit',
        autoLikeEnabled: 'auto_like_enabled',
        autoLikeDailyLimit: 'auto_like_daily_limit',
        autoProfileViewEnabled: 'auto_profile_view_enabled',
        autoProfileViewDailyLimit: 'auto_profile_view_daily_limit',
        birthdayWishesEnabled: 'birthday_wishes_enabled',
        jobAlertsEnabled: 'job_alerts_enabled',
      };
      
      const stmt = db.prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP
      `);
      
      for (const [key, value] of Object.entries(settings)) {
        const dbKey = keyMap[key];
        if (dbKey) {
          const stringValue = JSON.stringify(value);
          stmt.run(dbKey, stringValue, stringValue);
        }
      }
      
      return { success: true, message: 'Automation settings updated' };
    } catch (error) {
      logger.error('Failed to update automation settings:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get cron schedules
  fastify.get('/cron', {
    schema: {
      tags: ['Settings'],
      summary: 'Get cron job schedules',
    },
  }, async (request, reply) => {
    try {
      const cronStatus = fastify.cron?.getStatus() || {};
      return { success: true, data: cronStatus };
    } catch (error) {
      logger.error('Failed to get cron settings:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Reset to defaults
  fastify.post('/reset', {
    schema: {
      tags: ['Settings'],
      summary: 'Reset all settings to defaults',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      
      // Clear existing settings
      db.prepare('DELETE FROM settings').run();
      
      // Insert defaults
      const defaults = {
        auto_connect_enabled: false,
        auto_connect_daily_limit: 25,
        auto_message_enabled: false,
        auto_message_daily_limit: 50,
        auto_like_enabled: true,
        auto_like_daily_limit: 100,
        auto_profile_view_enabled: true,
        auto_profile_view_daily_limit: 50,
        birthday_wishes_enabled: true,
        job_alerts_enabled: true,
      };
      
      const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
      for (const [key, value] of Object.entries(defaults)) {
        stmt.run(key, JSON.stringify(value));
      }
      
      return { success: true, message: 'Settings reset to defaults' };
    } catch (error) {
      logger.error('Failed to reset settings:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
