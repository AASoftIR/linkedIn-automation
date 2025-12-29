/**
 * Automation routes
 */

import { getDb } from '../database/index.js';
import { generateId } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function automationRoutes(fastify) {
  // Get automation status
  fastify.get('/status', {
    schema: {
      tags: ['Automation'],
      summary: 'Get automation status and running tasks',
    },
  }, async (request, reply) => {
    try {
      const cronStatus = fastify.cron?.getStatus() || {};
      const db = getDb();
      
      // Get pending tasks
      const pendingTasks = db.prepare(`
        SELECT * FROM automation_tasks 
        WHERE status = 'pending'
        ORDER BY scheduled_at ASC
        LIMIT 20
      `).all();
      
      // Get recent completed tasks
      const recentTasks = db.prepare(`
        SELECT * FROM automation_tasks 
        WHERE status IN ('completed', 'failed')
        ORDER BY executed_at DESC
        LIMIT 10
      `).all();
      
      return { 
        success: true, 
        data: {
          cron: cronStatus,
          pendingTasks,
          recentTasks,
        },
      };
    } catch (error) {
      logger.error('Failed to get automation status:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Start all cron jobs
  fastify.post('/cron/start', {
    schema: {
      tags: ['Automation'],
      summary: 'Start all cron jobs',
    },
  }, async (request, reply) => {
    try {
      await fastify.cron.startAll();
      return { success: true, message: 'Cron jobs started' };
    } catch (error) {
      logger.error('Failed to start cron jobs:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Stop all cron jobs
  fastify.post('/cron/stop', {
    schema: {
      tags: ['Automation'],
      summary: 'Stop all cron jobs',
    },
  }, async (request, reply) => {
    try {
      fastify.cron.stopAll();
      return { success: true, message: 'Cron jobs stopped' };
    } catch (error) {
      logger.error('Failed to stop cron jobs:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Start specific cron job
  fastify.post('/cron/:jobName/start', {
    schema: {
      tags: ['Automation'],
      summary: 'Start a specific cron job',
      params: {
        type: 'object',
        properties: {
          jobName: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { jobName } = request.params;
      fastify.cron.startJob(jobName);
      return { success: true, message: `Job ${jobName} started` };
    } catch (error) {
      logger.error('Failed to start job:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Stop specific cron job
  fastify.post('/cron/:jobName/stop', {
    schema: {
      tags: ['Automation'],
      summary: 'Stop a specific cron job',
      params: {
        type: 'object',
        properties: {
          jobName: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { jobName } = request.params;
      fastify.cron.stopJob(jobName);
      return { success: true, message: `Job ${jobName} stopped` };
    } catch (error) {
      logger.error('Failed to stop job:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Run job manually
  fastify.post('/cron/:jobName/run', {
    schema: {
      tags: ['Automation'],
      summary: 'Run a cron job manually',
      params: {
        type: 'object',
        properties: {
          jobName: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { jobName } = request.params;
      await fastify.cron.runJob(jobName);
      return { success: true, message: `Job ${jobName} executed` };
    } catch (error) {
      logger.error('Failed to run job:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Create target list
  fastify.post('/target-lists', {
    schema: {
      tags: ['Automation'],
      summary: 'Create a target list for automation',
      body: {
        type: 'object',
        required: ['name', 'type'],
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          type: { 
            type: 'string', 
            enum: ['connection', 'message', 'profile_view'],
          },
          criteria: {
            type: 'object',
            properties: {
              keywords: { type: 'string' },
              location: { type: 'string' },
              company: { type: 'string' },
              title: { type: 'string' },
              industry: { type: 'string' },
            },
          },
          profiles: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                profileId: { type: 'string' },
                name: { type: 'string' },
                message: { type: 'string' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { name, description, type, criteria, profiles } = request.body;
      const db = getDb();
      const id = generateId();
      
      db.prepare(`
        INSERT INTO target_lists (id, name, description, type, criteria, profiles)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        id, 
        name, 
        description || '', 
        type, 
        JSON.stringify(criteria || {}), 
        JSON.stringify(profiles || [])
      );
      
      return { success: true, data: { id, name, type } };
    } catch (error) {
      logger.error('Failed to create target list:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get target lists
  fastify.get('/target-lists', {
    schema: {
      tags: ['Automation'],
      summary: 'Get all target lists',
      querystring: {
        type: 'object',
        properties: {
          type: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { type } = request.query;
      const db = getDb();
      
      let query = "SELECT * FROM target_lists WHERE type NOT LIKE 'saved_search_%'";
      const params = [];
      
      if (type) {
        query += ' AND type = ?';
        params.push(type);
      }
      
      query += ' ORDER BY created_at DESC';
      
      const lists = db.prepare(query).all(...params);
      
      // Parse JSON fields
      const parsed = lists.map(l => ({
        ...l,
        criteria: JSON.parse(l.criteria || '{}'),
        profiles: JSON.parse(l.profiles || '[]'),
      }));
      
      return { success: true, data: parsed };
    } catch (error) {
      logger.error('Failed to get target lists:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Delete target list
  fastify.delete('/target-lists/:id', {
    schema: {
      tags: ['Automation'],
      summary: 'Delete a target list',
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      
      db.prepare('DELETE FROM target_lists WHERE id = ?').run(id);
      
      return { success: true, message: 'Target list deleted' };
    } catch (error) {
      logger.error('Failed to delete target list:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Execute target list
  fastify.post('/target-lists/:id/execute', {
    schema: {
      tags: ['Automation'],
      summary: 'Execute automation on a target list',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
      },
      body: {
        type: 'object',
        properties: {
          limit: { type: 'integer', default: 10 },
          delay: { type: 'integer', default: 10000 },
          message: { type: 'string', description: 'Message template for connections' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { limit = 10, delay = 10000, message } = request.body || {};
      
      const db = getDb();
      const list = db.prepare('SELECT * FROM target_lists WHERE id = ?').get(id);
      
      if (!list) {
        reply.code(404);
        return { success: false, message: 'Target list not found' };
      }
      
      const profiles = JSON.parse(list.profiles || '[]');
      const toProcess = profiles.slice(0, limit);
      const results = [];
      
      for (const profile of toProcess) {
        try {
          switch (list.type) {
            case 'connection':
              await fastify.linkedin.sendConnectionRequest(profile.profileId, message || profile.message);
              break;
            case 'message':
              await fastify.linkedin.sendNewMessage(profile.profileId, '', message || profile.message);
              break;
            case 'profile_view':
              await fastify.linkedin.viewProfile(profile.profileId);
              break;
          }
          
          results.push({ profileId: profile.profileId, success: true });
          
          // Log task
          db.prepare(`
            INSERT INTO automation_tasks (id, task_type, target_id, target_name, status, executed_at)
            VALUES (?, ?, ?, ?, 'completed', CURRENT_TIMESTAMP)
          `).run(generateId(), list.type, profile.profileId, profile.name || profile.profileId);
          
        } catch (err) {
          results.push({ profileId: profile.profileId, success: false, error: err.message });
          
          db.prepare(`
            INSERT INTO automation_tasks (id, task_type, target_id, target_name, status, error, executed_at)
            VALUES (?, ?, ?, ?, 'failed', ?, CURRENT_TIMESTAMP)
          `).run(generateId(), list.type, profile.profileId, profile.name || profile.profileId, err.message);
        }
        
        // Delay between actions
        if (toProcess.indexOf(profile) < toProcess.length - 1) {
          await new Promise(r => setTimeout(r, delay));
        }
      }
      
      return { success: true, results, processed: results.filter(r => r.success).length };
    } catch (error) {
      logger.error('Failed to execute target list:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Schedule automation task
  fastify.post('/tasks', {
    schema: {
      tags: ['Automation'],
      summary: 'Schedule an automation task',
      body: {
        type: 'object',
        required: ['taskType', 'targetId', 'scheduledAt'],
        properties: {
          taskType: { 
            type: 'string', 
            enum: ['connection', 'message', 'profile_view', 'post', 'like'],
          },
          targetId: { type: 'string' },
          targetName: { type: 'string' },
          scheduledAt: { type: 'string', format: 'date-time' },
          params: { type: 'object' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { taskType, targetId, targetName, scheduledAt, params } = request.body;
      const db = getDb();
      const id = generateId();
      
      db.prepare(`
        INSERT INTO automation_tasks (id, task_type, target_id, target_name, status, scheduled_at, result)
        VALUES (?, ?, ?, ?, 'pending', ?, ?)
      `).run(id, taskType, targetId, targetName || targetId, scheduledAt, JSON.stringify(params || {}));
      
      return { success: true, data: { id, taskType, targetId, scheduledAt } };
    } catch (error) {
      logger.error('Failed to schedule task:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get pending tasks
  fastify.get('/tasks', {
    schema: {
      tags: ['Automation'],
      summary: 'Get automation tasks',
      querystring: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['pending', 'completed', 'failed', 'cancelled'] },
          taskType: { type: 'string' },
          limit: { type: 'integer', default: 50 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { status, taskType, limit = 50 } = request.query;
      const db = getDb();
      
      let query = 'SELECT * FROM automation_tasks WHERE 1=1';
      const params = [];
      
      if (status) {
        query += ' AND status = ?';
        params.push(status);
      }
      if (taskType) {
        query += ' AND task_type = ?';
        params.push(taskType);
      }
      
      query += ' ORDER BY scheduled_at DESC LIMIT ?';
      params.push(limit);
      
      const tasks = db.prepare(query).all(...params);
      
      return { success: true, data: tasks };
    } catch (error) {
      logger.error('Failed to get tasks:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Cancel task
  fastify.delete('/tasks/:id', {
    schema: {
      tags: ['Automation'],
      summary: 'Cancel a pending task',
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      
      db.prepare("UPDATE automation_tasks SET status = 'cancelled' WHERE id = ? AND status = 'pending'").run(id);
      
      return { success: true, message: 'Task cancelled' };
    } catch (error) {
      logger.error('Failed to cancel task:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Run pending tasks
  fastify.post('/tasks/run', {
    schema: {
      tags: ['Automation'],
      summary: 'Execute pending tasks that are due',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const now = new Date().toISOString();
      
      const pendingTasks = db.prepare(`
        SELECT * FROM automation_tasks 
        WHERE status = 'pending' AND scheduled_at <= ?
        ORDER BY scheduled_at ASC
        LIMIT 10
      `).all(now);
      
      const results = [];
      
      for (const task of pendingTasks) {
        try {
          const params = JSON.parse(task.result || '{}');
          
          switch (task.task_type) {
            case 'connection':
              await fastify.linkedin.sendConnectionRequest(task.target_id, params.message);
              break;
            case 'message':
              await fastify.linkedin.sendNewMessage(task.target_id, '', params.message);
              break;
            case 'profile_view':
              await fastify.linkedin.viewProfile(task.target_id);
              break;
            case 'like':
              await fastify.linkedin.likePost(task.target_id);
              break;
            case 'scheduled_post':
              await fastify.linkedin.createPost(params.content, params.visibility);
              break;
          }
          
          db.prepare(`
            UPDATE automation_tasks 
            SET status = 'completed', executed_at = CURRENT_TIMESTAMP 
            WHERE id = ?
          `).run(task.id);
          
          results.push({ id: task.id, success: true });
        } catch (err) {
          db.prepare(`
            UPDATE automation_tasks 
            SET status = 'failed', error = ?, executed_at = CURRENT_TIMESTAMP 
            WHERE id = ?
          `).run(err.message, task.id);
          
          results.push({ id: task.id, success: false, error: err.message });
        }
        
        // Delay between tasks
        await new Promise(r => setTimeout(r, 5000));
      }
      
      return { success: true, results, executed: results.filter(r => r.success).length };
    } catch (error) {
      logger.error('Failed to run tasks:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Update daily limits
  fastify.patch('/limits', {
    schema: {
      tags: ['Automation'],
      summary: 'Update daily automation limits',
      body: {
        type: 'object',
        properties: {
          connections: { type: 'integer' },
          messages: { type: 'integer' },
          likes: { type: 'integer' },
          profileViews: { type: 'integer' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { connections, messages, likes, profileViews } = request.body;
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      
      if (connections !== undefined) {
        db.prepare(`
          INSERT INTO daily_limits (date, action_type, count, max_limit)
          VALUES (?, 'connections', 0, ?)
          ON CONFLICT(date, action_type) DO UPDATE SET max_limit = ?
        `).run(today, connections, connections);
      }
      
      if (messages !== undefined) {
        db.prepare(`
          INSERT INTO daily_limits (date, action_type, count, max_limit)
          VALUES (?, 'messages', 0, ?)
          ON CONFLICT(date, action_type) DO UPDATE SET max_limit = ?
        `).run(today, messages, messages);
      }
      
      if (likes !== undefined) {
        db.prepare(`
          INSERT INTO daily_limits (date, action_type, count, max_limit)
          VALUES (?, 'likes', 0, ?)
          ON CONFLICT(date, action_type) DO UPDATE SET max_limit = ?
        `).run(today, likes, likes);
      }
      
      if (profileViews !== undefined) {
        db.prepare(`
          INSERT INTO daily_limits (date, action_type, count, max_limit)
          VALUES (?, 'profile_views', 0, ?)
          ON CONFLICT(date, action_type) DO UPDATE SET max_limit = ?
        `).run(today, profileViews, profileViews);
      }
      
      return { success: true, message: 'Limits updated' };
    } catch (error) {
      logger.error('Failed to update limits:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
