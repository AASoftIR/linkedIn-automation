/**
 * Profile management routes
 */

import { getDb } from '../database/index.js';
import { generateId, extractPublicIdentifier } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function profileRoutes(fastify) {
  // Get my profile
  fastify.get('/me', {
    schema: {
      tags: ['Profile'],
      summary: 'Get your LinkedIn profile',
    },
  }, async (request, reply) => {
    try {
      const profile = await fastify.linkedin.getMyProfile();
      return { success: true, data: profile };
    } catch (error) {
      logger.error('Failed to get profile:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get profile by public identifier
  fastify.get('/:identifier', {
    schema: {
      tags: ['Profile'],
      summary: 'Get a LinkedIn profile by public identifier',
      params: {
        type: 'object',
        properties: {
          identifier: { type: 'string', description: 'LinkedIn public identifier or profile URL' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const identifier = extractPublicIdentifier(request.params.identifier);
      const profile = await fastify.linkedin.getProfile(identifier);
      return { success: true, data: profile };
    } catch (error) {
      logger.error('Failed to get profile:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get profile views
  fastify.get('/views', {
    schema: {
      tags: ['Profile'],
      summary: 'Get who viewed your profile',
    },
  }, async (request, reply) => {
    try {
      const views = await fastify.linkedin.getProfileViews();
      
      // Store in database
      const db = getDb();
      if (views?.elements) {
        for (const view of views.elements) {
          db.prepare(`
            INSERT OR REPLACE INTO profile_views (id, viewer_id, viewer_name, viewer_headline, viewed_at)
            VALUES (?, ?, ?, ?, ?)
          `).run(
            generateId(),
            view.viewerProfile?.publicIdentifier || 'anonymous',
            view.viewerProfile?.firstName + ' ' + view.viewerProfile?.lastName || 'Anonymous',
            view.viewerProfile?.headline || '',
            new Date().toISOString()
          );
        }
      }
      
      return { success: true, data: views };
    } catch (error) {
      logger.error('Failed to get profile views:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // View a profile (trigger profile view)
  fastify.post('/view/:identifier', {
    schema: {
      tags: ['Profile'],
      summary: 'View a profile (triggers profile view notification)',
      params: {
        type: 'object',
        properties: {
          identifier: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const identifier = extractPublicIdentifier(request.params.identifier);
      await fastify.linkedin.viewProfile(identifier);
      
      // Log activity
      const db = getDb();
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, entity_id, details)
        VALUES (?, ?, ?, ?)
      `).run('view_profile', 'profile', identifier, JSON.stringify({ timestamp: new Date().toISOString() }));
      
      return { success: true, message: `Viewed profile: ${identifier}` };
    } catch (error) {
      logger.error('Failed to view profile:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get network info
  fastify.get('/network', {
    schema: {
      tags: ['Profile'],
      summary: 'Get your network statistics',
    },
  }, async (request, reply) => {
    try {
      const networkInfo = await fastify.linkedin.getNetworkInfo();
      return { success: true, data: networkInfo };
    } catch (error) {
      logger.error('Failed to get network info:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get profile analytics
  fastify.get('/analytics', {
    schema: {
      tags: ['Profile'],
      summary: 'Get profile analytics and insights',
    },
  }, async (request, reply) => {
    try {
      const analytics = await fastify.linkedin.getAnalytics();
      return { success: true, data: analytics };
    } catch (error) {
      logger.error('Failed to get analytics:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get stored profile views from database
  fastify.get('/views/history', {
    schema: {
      tags: ['Profile'],
      summary: 'Get historical profile views from database',
      querystring: {
        type: 'object',
        properties: {
          limit: { type: 'integer', default: 50 },
          offset: { type: 'integer', default: 0 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { limit = 50, offset = 0 } = request.query;
      const db = getDb();
      
      const views = db.prepare(`
        SELECT * FROM profile_views
        ORDER BY viewed_at DESC
        LIMIT ? OFFSET ?
      `).all(limit, offset);
      
      const total = db.prepare('SELECT COUNT(*) as count FROM profile_views').get();
      
      return { 
        success: true, 
        data: views,
        pagination: {
          total: total.count,
          limit,
          offset,
        },
      };
    } catch (error) {
      logger.error('Failed to get profile views history:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Batch view profiles
  fastify.post('/view/batch', {
    schema: {
      tags: ['Profile'],
      summary: 'View multiple profiles',
      body: {
        type: 'object',
        required: ['identifiers'],
        properties: {
          identifiers: {
            type: 'array',
            items: { type: 'string' },
            maxItems: 10,
          },
          delay: { type: 'integer', default: 5000, description: 'Delay between views in ms' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { identifiers, delay = 5000 } = request.body;
      const results = [];
      
      for (const id of identifiers) {
        const identifier = extractPublicIdentifier(id);
        try {
          await fastify.linkedin.viewProfile(identifier);
          results.push({ identifier, success: true });
        } catch (err) {
          results.push({ identifier, success: false, error: err.message });
        }
        
        // Wait between views
        if (identifiers.indexOf(id) < identifiers.length - 1) {
          await new Promise(r => setTimeout(r, delay));
        }
      }
      
      return { success: true, results };
    } catch (error) {
      logger.error('Batch view failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
