/**
 * Webhook management routes
 */

import { getDb } from '../database/index.js';
import { generateId, randomString } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function webhookRoutes(fastify) {
  // Create webhook
  fastify.post('/', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Create a webhook',
      body: {
        type: 'object',
        required: ['url', 'events'],
        properties: {
          url: { type: 'string', format: 'uri' },
          events: {
            type: 'array',
            items: {
              type: 'string',
              enum: [
                'connection.received',
                'connection.accepted',
                'message.received',
                'job.alert',
                'profile.viewed',
                'post.created',
                'automation.completed',
              ],
            },
          },
          secret: { type: 'string', description: 'Optional secret for signature verification' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { url, events, secret } = request.body;
      const db = getDb();
      const id = generateId();
      const webhookSecret = secret || randomString(32);
      
      db.prepare(`
        INSERT INTO webhooks (id, url, events, secret, is_active)
        VALUES (?, ?, ?, ?, 1)
      `).run(id, url, JSON.stringify(events), webhookSecret);
      
      return { 
        success: true, 
        data: { 
          id, 
          url, 
          events, 
          secret: webhookSecret,
        },
      };
    } catch (error) {
      logger.error('Failed to create webhook:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // List webhooks
  fastify.get('/', {
    schema: {
      tags: ['Webhooks'],
      summary: 'List all webhooks',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const webhooks = db.prepare('SELECT * FROM webhooks ORDER BY created_at DESC').all();
      
      const parsed = webhooks.map(w => ({
        ...w,
        events: JSON.parse(w.events || '[]'),
        is_active: !!w.is_active,
      }));
      
      return { success: true, data: parsed };
    } catch (error) {
      logger.error('Failed to list webhooks:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get webhook
  fastify.get('/:id', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Get webhook details',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      const webhook = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id);
      
      if (!webhook) {
        reply.code(404);
        return { success: false, message: 'Webhook not found' };
      }
      
      return { 
        success: true, 
        data: {
          ...webhook,
          events: JSON.parse(webhook.events || '[]'),
          is_active: !!webhook.is_active,
        },
      };
    } catch (error) {
      logger.error('Failed to get webhook:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Update webhook
  fastify.patch('/:id', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Update a webhook',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
      },
      body: {
        type: 'object',
        properties: {
          url: { type: 'string', format: 'uri' },
          events: { type: 'array', items: { type: 'string' } },
          isActive: { type: 'boolean' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { url, events, isActive } = request.body;
      const db = getDb();
      
      const updates = [];
      const params = [];
      
      if (url !== undefined) {
        updates.push('url = ?');
        params.push(url);
      }
      if (events !== undefined) {
        updates.push('events = ?');
        params.push(JSON.stringify(events));
      }
      if (isActive !== undefined) {
        updates.push('is_active = ?');
        params.push(isActive ? 1 : 0);
      }
      
      if (updates.length > 0) {
        params.push(id);
        db.prepare(`UPDATE webhooks SET ${updates.join(', ')} WHERE id = ?`).run(...params);
      }
      
      return { success: true, message: 'Webhook updated' };
    } catch (error) {
      logger.error('Failed to update webhook:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Delete webhook
  fastify.delete('/:id', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Delete a webhook',
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      
      db.prepare('DELETE FROM webhooks WHERE id = ?').run(id);
      
      return { success: true, message: 'Webhook deleted' };
    } catch (error) {
      logger.error('Failed to delete webhook:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Test webhook
  fastify.post('/:id/test', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Send a test webhook',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      const webhook = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id);
      
      if (!webhook) {
        reply.code(404);
        return { success: false, message: 'Webhook not found' };
      }
      
      const testPayload = {
        event: 'test',
        timestamp: new Date().toISOString(),
        data: {
          message: 'This is a test webhook from LinkedIn Automation Hub',
        },
      };
      
      // Send test webhook
      const response = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Secret': webhook.secret,
          'X-Webhook-Event': 'test',
        },
        body: JSON.stringify(testPayload),
      });
      
      // Update last triggered
      db.prepare('UPDATE webhooks SET last_triggered = CURRENT_TIMESTAMP WHERE id = ?').run(id);
      
      return { 
        success: true, 
        data: {
          sent: true,
          statusCode: response.status,
          statusText: response.statusText,
        },
      };
    } catch (error) {
      logger.error('Failed to test webhook:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Regenerate webhook secret
  fastify.post('/:id/regenerate-secret', {
    schema: {
      tags: ['Webhooks'],
      summary: 'Regenerate webhook secret',
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      
      const newSecret = randomString(32);
      db.prepare('UPDATE webhooks SET secret = ? WHERE id = ?').run(newSecret, id);
      
      return { success: true, data: { secret: newSecret } };
    } catch (error) {
      logger.error('Failed to regenerate secret:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}

/**
 * Helper function to trigger webhooks (used internally)
 */
export async function triggerWebhooks(event, data) {
  try {
    const db = getDb();
    const webhooks = db.prepare(`
      SELECT * FROM webhooks WHERE is_active = 1
    `).all();
    
    for (const webhook of webhooks) {
      const events = JSON.parse(webhook.events || '[]');
      
      if (events.includes(event)) {
        try {
          const payload = {
            event,
            timestamp: new Date().toISOString(),
            data,
          };
          
          await fetch(webhook.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Webhook-Secret': webhook.secret,
              'X-Webhook-Event': event,
            },
            body: JSON.stringify(payload),
          });
          
          db.prepare('UPDATE webhooks SET last_triggered = CURRENT_TIMESTAMP WHERE id = ?').run(webhook.id);
        } catch (e) {
          logger.error(`Failed to trigger webhook ${webhook.id}:`, e);
        }
      }
    }
  } catch (error) {
    logger.error('Failed to trigger webhooks:', error);
  }
}
