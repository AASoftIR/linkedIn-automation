/**
 * Post management routes
 */

import { getDb } from '../database/index.js';
import { generateId } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function postRoutes(fastify) {
  // Get feed
  fastify.get('/feed', {
    schema: {
      tags: ['Posts'],
      summary: 'Get your LinkedIn feed',
      querystring: {
        type: 'object',
        properties: {
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 10 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { start = 0, count = 10 } = request.query;
      const feed = await fastify.linkedin.getFeed(start, count);
      
      return { success: true, data: feed };
    } catch (error) {
      logger.error('Failed to get feed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Create a post
  fastify.post('/', {
    schema: {
      tags: ['Posts'],
      summary: 'Create a new LinkedIn post',
      body: {
        type: 'object',
        required: ['content'],
        properties: {
          content: { type: 'string', minLength: 1, maxLength: 3000 },
          visibility: { 
            type: 'string', 
            enum: ['PUBLIC', 'CONNECTIONS', 'LOGGED_IN'],
            default: 'PUBLIC',
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { content, visibility = 'PUBLIC' } = request.body;
      
      const result = await fastify.linkedin.createPost(content, visibility);
      
      // Store post
      const db = getDb();
      db.prepare(`
        INSERT INTO posts (id, content, visibility, posted_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      `).run(generateId(), content, visibility);
      
      // Log activity
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, details)
        VALUES (?, ?, ?)
      `).run('create_post', 'post', JSON.stringify({ contentLength: content.length, visibility }));
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to create post:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Like a post
  fastify.post('/like', {
    schema: {
      tags: ['Posts'],
      summary: 'Like a post',
      body: {
        type: 'object',
        required: ['activityUrn'],
        properties: {
          activityUrn: { type: 'string', description: 'Activity URN of the post' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { activityUrn } = request.body;
      
      const result = await fastify.linkedin.likePost(activityUrn);
      
      // Log activity
      const db = getDb();
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, entity_id)
        VALUES (?, ?, ?)
      `).run('like_post', 'post', activityUrn);
      
      // Update daily limits
      const today = new Date().toISOString().split('T')[0];
      db.prepare(`
        INSERT INTO daily_limits (date, action_type, count, max_limit)
        VALUES (?, 'likes', 1, ?)
        ON CONFLICT(date, action_type) DO UPDATE SET count = count + 1
      `).run(today, 100);
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to like post:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Comment on a post
  fastify.post('/comment', {
    schema: {
      tags: ['Posts'],
      summary: 'Comment on a post',
      body: {
        type: 'object',
        required: ['activityUrn', 'comment'],
        properties: {
          activityUrn: { type: 'string' },
          comment: { type: 'string', minLength: 1, maxLength: 1250 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { activityUrn, comment } = request.body;
      
      const result = await fastify.linkedin.commentOnPost(activityUrn, comment);
      
      // Log activity
      const db = getDb();
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, entity_id, details)
        VALUES (?, ?, ?, ?)
      `).run('comment_post', 'post', activityUrn, JSON.stringify({ commentLength: comment.length }));
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to comment on post:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Batch like posts
  fastify.post('/like/batch', {
    schema: {
      tags: ['Posts'],
      summary: 'Like multiple posts',
      body: {
        type: 'object',
        required: ['activityUrns'],
        properties: {
          activityUrns: {
            type: 'array',
            items: { type: 'string' },
            maxItems: 20,
          },
          delay: { type: 'integer', default: 3000 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { activityUrns, delay = 3000 } = request.body;
      const results = [];
      
      // Check daily limit
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      const limitRow = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'likes'
      `).get(today);
      
      const currentCount = limitRow?.count || 0;
      const maxLimit = limitRow?.max_limit || 100;
      
      if (currentCount >= maxLimit) {
        reply.code(429);
        return { 
          success: false, 
          message: 'Daily like limit reached',
          limit: maxLimit,
          used: currentCount,
        };
      }
      
      const remaining = maxLimit - currentCount;
      const toProcess = activityUrns.slice(0, Math.min(activityUrns.length, remaining));
      
      for (const urn of toProcess) {
        try {
          await fastify.linkedin.likePost(urn);
          results.push({ activityUrn: urn, success: true });
        } catch (err) {
          results.push({ activityUrn: urn, success: false, error: err.message });
        }
        
        // Wait between likes
        if (toProcess.indexOf(urn) < toProcess.length - 1) {
          await new Promise(r => setTimeout(r, delay));
        }
      }
      
      return { 
        success: true, 
        results,
        processed: toProcess.length,
        skipped: activityUrns.length - toProcess.length,
      };
    } catch (error) {
      logger.error('Batch like failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get my posts
  fastify.get('/my', {
    schema: {
      tags: ['Posts'],
      summary: 'Get your posts from database',
      querystring: {
        type: 'object',
        properties: {
          limit: { type: 'integer', default: 20 },
          offset: { type: 'integer', default: 0 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { limit = 20, offset = 0 } = request.query;
      const db = getDb();
      
      const posts = db.prepare(`
        SELECT * FROM posts
        ORDER BY posted_at DESC
        LIMIT ? OFFSET ?
      `).all(limit, offset);
      
      return { success: true, data: posts };
    } catch (error) {
      logger.error('Failed to get posts:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get post templates
  fastify.get('/templates', {
    schema: {
      tags: ['Posts'],
      summary: 'Get saved post templates',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const templates = db.prepare(`
        SELECT * FROM templates WHERE type = 'post'
        ORDER BY created_at DESC
      `).all();
      
      return { success: true, data: templates };
    } catch (error) {
      logger.error('Failed to get templates:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Create post template
  fastify.post('/templates', {
    schema: {
      tags: ['Posts'],
      summary: 'Create a post template',
      body: {
        type: 'object',
        required: ['name', 'content'],
        properties: {
          name: { type: 'string' },
          content: { type: 'string' },
          variables: { type: 'array', items: { type: 'string' } },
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
        VALUES (?, ?, 'post', ?, ?)
      `).run(id, name, content, JSON.stringify(variables));
      
      return { success: true, data: { id, name, content, variables } };
    } catch (error) {
      logger.error('Failed to create template:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Delete post template
  fastify.delete('/templates/:id', {
    schema: {
      tags: ['Posts'],
      summary: 'Delete a post template',
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      
      db.prepare('DELETE FROM templates WHERE id = ? AND type = ?').run(id, 'post');
      
      return { success: true, message: 'Template deleted' };
    } catch (error) {
      logger.error('Failed to delete template:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Schedule a post
  fastify.post('/schedule', {
    schema: {
      tags: ['Posts'],
      summary: 'Schedule a post for later',
      body: {
        type: 'object',
        required: ['content', 'scheduledAt'],
        properties: {
          content: { type: 'string' },
          visibility: { type: 'string', enum: ['PUBLIC', 'CONNECTIONS'], default: 'PUBLIC' },
          scheduledAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { content, visibility = 'PUBLIC', scheduledAt } = request.body;
      const db = getDb();
      const id = generateId();
      
      db.prepare(`
        INSERT INTO automation_tasks (id, task_type, target_name, status, scheduled_at, result)
        VALUES (?, 'scheduled_post', ?, 'pending', ?, ?)
      `).run(id, `Post: ${content.substring(0, 50)}...`, scheduledAt, JSON.stringify({ content, visibility }));
      
      return { success: true, data: { id, content, visibility, scheduledAt } };
    } catch (error) {
      logger.error('Failed to schedule post:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get scheduled posts
  fastify.get('/scheduled', {
    schema: {
      tags: ['Posts'],
      summary: 'Get scheduled posts',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const scheduled = db.prepare(`
        SELECT * FROM automation_tasks 
        WHERE task_type = 'scheduled_post' AND status = 'pending'
        ORDER BY scheduled_at ASC
      `).all();
      
      return { success: true, data: scheduled };
    } catch (error) {
      logger.error('Failed to get scheduled posts:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Cancel scheduled post
  fastify.delete('/scheduled/:id', {
    schema: {
      tags: ['Posts'],
      summary: 'Cancel a scheduled post',
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      
      db.prepare(`
        UPDATE automation_tasks SET status = 'cancelled' 
        WHERE id = ? AND task_type = 'scheduled_post'
      `).run(id);
      
      return { success: true, message: 'Scheduled post cancelled' };
    } catch (error) {
      logger.error('Failed to cancel scheduled post:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Like limits
  fastify.get('/limits', {
    schema: {
      tags: ['Posts'],
      summary: 'Get current daily like limits',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      
      const limitRow = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'likes'
      `).get(today);
      
      return { 
        success: true, 
        data: {
          date: today,
          used: limitRow?.count || 0,
          limit: limitRow?.max_limit || 100,
          remaining: (limitRow?.max_limit || 100) - (limitRow?.count || 0),
        },
      };
    } catch (error) {
      logger.error('Failed to get limits:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Engage with feed (auto-like posts)
  fastify.post('/engage', {
    schema: {
      tags: ['Posts'],
      summary: 'Auto-engage with feed posts',
      body: {
        type: 'object',
        properties: {
          count: { type: 'integer', default: 5, maximum: 20 },
          keywords: { type: 'array', items: { type: 'string' }, description: 'Only engage with posts containing these keywords' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { count = 5, keywords = [] } = request.body || {};
      const results = [];
      
      // Get feed
      const feed = await fastify.linkedin.getFeed(0, count * 2);
      
      if (feed?.elements) {
        let engaged = 0;
        for (const item of feed.elements) {
          if (engaged >= count) break;
          
          const text = item.commentary?.text?.text || '';
          
          // Filter by keywords if specified
          if (keywords.length > 0) {
            const hasKeyword = keywords.some(kw => text.toLowerCase().includes(kw.toLowerCase()));
            if (!hasKeyword) continue;
          }
          
          const activityUrn = item.updateUrn || item.urn;
          if (activityUrn) {
            try {
              await fastify.linkedin.likePost(activityUrn);
              results.push({ urn: activityUrn, success: true });
              engaged++;
              
              // Delay between likes
              await new Promise(r => setTimeout(r, 2000 + Math.random() * 2000));
            } catch (err) {
              results.push({ urn: activityUrn, success: false, error: err.message });
            }
          }
        }
      }
      
      return { success: true, engaged: results.filter(r => r.success).length, results };
    } catch (error) {
      logger.error('Feed engagement failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
