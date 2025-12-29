/**
 * Messaging routes
 */

import { getDb } from '../database/index.js';
import { generateId } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function messagingRoutes(fastify) {
  // Get conversations
  fastify.get('/conversations', {
    schema: {
      tags: ['Messaging'],
      summary: 'Get your conversations',
      querystring: {
        type: 'object',
        properties: {
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 20 },
          sync: { type: 'boolean', default: false },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { start = 0, count = 20, sync = false } = request.query;
      
      if (sync) {
        const conversations = await fastify.linkedin.getConversations(start, count);
        
        // Store conversations
        const db = getDb();
        if (conversations?.elements) {
          for (const conv of conversations.elements) {
            const participant = conv.participants?.[0]?.miniProfile;
            db.prepare(`
              INSERT OR REPLACE INTO conversations 
              (id, participant_id, participant_name, last_message, last_message_at, updated_at)
              VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            `).run(
              conv.entityUrn?.split(':')?.pop() || generateId(),
              participant?.publicIdentifier || '',
              `${participant?.firstName || ''} ${participant?.lastName || ''}`.trim(),
              conv.lastActivityAt ? new Date(conv.lastActivityAt).toISOString() : null,
              conv.lastActivityAt ? new Date(conv.lastActivityAt).toISOString() : null
            );
          }
        }
        
        return { success: true, data: conversations, synced: true };
      }
      
      // Get from database
      const db = getDb();
      const stored = db.prepare(`
        SELECT * FROM conversations
        ORDER BY last_message_at DESC
        LIMIT ? OFFSET ?
      `).all(count, start);
      
      return { success: true, data: stored, synced: false };
    } catch (error) {
      logger.error('Failed to get conversations:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get messages in a conversation
  fastify.get('/conversations/:conversationId', {
    schema: {
      tags: ['Messaging'],
      summary: 'Get messages in a conversation',
      params: {
        type: 'object',
        properties: {
          conversationId: { type: 'string' },
        },
      },
      querystring: {
        type: 'object',
        properties: {
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 20 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { conversationId } = request.params;
      const { start = 0, count = 20 } = request.query;
      
      const messages = await fastify.linkedin.getMessages(conversationId, start, count);
      
      return { success: true, data: messages };
    } catch (error) {
      logger.error('Failed to get messages:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Send message to existing conversation
  fastify.post('/conversations/:conversationId/send', {
    schema: {
      tags: ['Messaging'],
      summary: 'Send a message to an existing conversation',
      params: {
        type: 'object',
        properties: {
          conversationId: { type: 'string' },
        },
      },
      body: {
        type: 'object',
        required: ['message'],
        properties: {
          message: { type: 'string', minLength: 1, maxLength: 8000 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { conversationId } = request.params;
      const { message } = request.body;
      
      const result = await fastify.linkedin.sendMessage(conversationId, message);
      
      // Store message
      const db = getDb();
      db.prepare(`
        INSERT INTO messages (id, conversation_id, content, is_outgoing, sent_at)
        VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)
      `).run(generateId(), conversationId, message);
      
      // Log activity
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, entity_id, details)
        VALUES (?, ?, ?, ?)
      `).run('send_message', 'conversation', conversationId, JSON.stringify({ messageLength: message.length }));
      
      // Update daily limits
      const today = new Date().toISOString().split('T')[0];
      db.prepare(`
        INSERT INTO daily_limits (date, action_type, count, max_limit)
        VALUES (?, 'messages', 1, ?)
        ON CONFLICT(date, action_type) DO UPDATE SET count = count + 1
      `).run(today, 50);
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to send message:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Start new conversation
  fastify.post('/new', {
    schema: {
      tags: ['Messaging'],
      summary: 'Start a new conversation with someone',
      body: {
        type: 'object',
        required: ['profileId', 'message'],
        properties: {
          profileId: { type: 'string', description: 'Profile ID to message' },
          subject: { type: 'string', description: 'Subject line (optional for connections)' },
          message: { type: 'string', minLength: 1, maxLength: 8000 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { profileId, subject, message } = request.body;
      
      const result = await fastify.linkedin.sendNewMessage(profileId, subject || '', message);
      
      // Log activity
      const db = getDb();
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, entity_id, details)
        VALUES (?, ?, ?, ?)
      `).run('new_conversation', 'profile', profileId, JSON.stringify({ subject, messageLength: message.length }));
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to start conversation:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Batch send messages
  fastify.post('/batch', {
    schema: {
      tags: ['Messaging'],
      summary: 'Send messages to multiple people',
      body: {
        type: 'object',
        required: ['recipients'],
        properties: {
          recipients: {
            type: 'array',
            items: {
              type: 'object',
              required: ['profileId', 'message'],
              properties: {
                profileId: { type: 'string' },
                message: { type: 'string' },
              },
            },
            maxItems: 10,
          },
          delay: { type: 'integer', default: 15000, description: 'Delay between messages in ms' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { recipients, delay = 15000 } = request.body;
      const results = [];
      
      // Check daily limit
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      const limitRow = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'messages'
      `).get(today);
      
      const currentCount = limitRow?.count || 0;
      const maxLimit = limitRow?.max_limit || 50;
      
      if (currentCount >= maxLimit) {
        reply.code(429);
        return { 
          success: false, 
          message: 'Daily message limit reached',
          limit: maxLimit,
          used: currentCount,
        };
      }
      
      const remaining = maxLimit - currentCount;
      const toProcess = recipients.slice(0, Math.min(recipients.length, remaining));
      
      for (const recipient of toProcess) {
        try {
          await fastify.linkedin.sendNewMessage(recipient.profileId, '', recipient.message);
          results.push({ profileId: recipient.profileId, success: true });
        } catch (err) {
          results.push({ profileId: recipient.profileId, success: false, error: err.message });
        }
        
        // Wait between messages
        if (toProcess.indexOf(recipient) < toProcess.length - 1) {
          await new Promise(r => setTimeout(r, delay));
        }
      }
      
      return { 
        success: true, 
        results,
        processed: toProcess.length,
        skipped: recipients.length - toProcess.length,
      };
    } catch (error) {
      logger.error('Batch message failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get message templates
  fastify.get('/templates', {
    schema: {
      tags: ['Messaging'],
      summary: 'Get saved message templates',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const templates = db.prepare(`
        SELECT * FROM templates WHERE type = 'message'
        ORDER BY created_at DESC
      `).all();
      
      return { success: true, data: templates };
    } catch (error) {
      logger.error('Failed to get templates:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Create message template
  fastify.post('/templates', {
    schema: {
      tags: ['Messaging'],
      summary: 'Create a message template',
      body: {
        type: 'object',
        required: ['name', 'content'],
        properties: {
          name: { type: 'string' },
          content: { type: 'string' },
          variables: { type: 'array', items: { type: 'string' }, description: 'Template variables like {name}, {company}' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { name, content, variables = [] } = request.body;
      const db = getDb();
      const id = generateId();
      
      db.prepare(`
        INSERT INTO templates (id, name, type, content, variables)
        VALUES (?, ?, 'message', ?, ?)
      `).run(id, name, content, JSON.stringify(variables));
      
      return { success: true, data: { id, name, content, variables } };
    } catch (error) {
      logger.error('Failed to create template:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Delete message template
  fastify.delete('/templates/:id', {
    schema: {
      tags: ['Messaging'],
      summary: 'Delete a message template',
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
      
      db.prepare('DELETE FROM templates WHERE id = ? AND type = ?').run(id, 'message');
      
      return { success: true, message: 'Template deleted' };
    } catch (error) {
      logger.error('Failed to delete template:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Apply template with variables
  fastify.post('/templates/:id/apply', {
    schema: {
      tags: ['Messaging'],
      summary: 'Apply template with variable substitution',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
      },
      body: {
        type: 'object',
        properties: {
          variables: {
            type: 'object',
            additionalProperties: { type: 'string' },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { variables = {} } = request.body;
      
      const db = getDb();
      const template = db.prepare('SELECT * FROM templates WHERE id = ?').get(id);
      
      if (!template) {
        reply.code(404);
        return { success: false, message: 'Template not found' };
      }
      
      let content = template.content;
      for (const [key, value] of Object.entries(variables)) {
        content = content.replace(new RegExp(`{${key}}`, 'g'), value);
      }
      
      return { success: true, data: { original: template.content, rendered: content } };
    } catch (error) {
      logger.error('Failed to apply template:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get unread messages count
  fastify.get('/unread', {
    schema: {
      tags: ['Messaging'],
      summary: 'Get unread messages count',
    },
  }, async (request, reply) => {
    try {
      const conversations = await fastify.linkedin.getConversations(0, 100);
      
      let unreadCount = 0;
      if (conversations?.elements) {
        for (const conv of conversations.elements) {
          if (conv.unreadCount) {
            unreadCount += conv.unreadCount;
          }
        }
      }
      
      return { success: true, unreadCount };
    } catch (error) {
      logger.error('Failed to get unread count:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get message limits
  fastify.get('/limits', {
    schema: {
      tags: ['Messaging'],
      summary: 'Get current daily message limits',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      
      const limitRow = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'messages'
      `).get(today);
      
      return { 
        success: true, 
        data: {
          date: today,
          used: limitRow?.count || 0,
          limit: limitRow?.max_limit || 50,
          remaining: (limitRow?.max_limit || 50) - (limitRow?.count || 0),
        },
      };
    } catch (error) {
      logger.error('Failed to get limits:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
