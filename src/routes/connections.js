/**
 * Connection management routes
 */

import { getDb } from '../database/index.js';
import { generateId, extractPublicIdentifier } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function connectionRoutes(fastify) {
  // Get all connections
  fastify.get('/', {
    schema: {
      tags: ['Connections'],
      summary: 'Get your connections list',
      querystring: {
        type: 'object',
        properties: {
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 40, maximum: 100 },
          sync: { type: 'boolean', default: false, description: 'Sync with LinkedIn' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { start = 0, count = 40, sync = false } = request.query;
      const db = getDb();
      
      if (sync) {
        // Fetch from LinkedIn and store
        const connections = await fastify.linkedin.getConnections(start, count);
        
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
        
        return { success: true, data: connections, synced: true };
      }
      
      // Get from database
      const stored = db.prepare(`
        SELECT * FROM connections
        ORDER BY connected_at DESC
        LIMIT ? OFFSET ?
      `).all(count, start);
      
      return { success: true, data: stored, synced: false };
    } catch (error) {
      logger.error('Failed to get connections:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get connection count
  fastify.get('/count', {
    schema: {
      tags: ['Connections'],
      summary: 'Get total connection count',
    },
  }, async (request, reply) => {
    try {
      const networkInfo = await fastify.linkedin.getNetworkInfo();
      const count = networkInfo?.firstDegreeSize || 0;
      
      return { success: true, count };
    } catch (error) {
      logger.error('Failed to get connection count:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get pending invitations
  fastify.get('/pending', {
    schema: {
      tags: ['Connections'],
      summary: 'Get pending connection invitations',
      querystring: {
        type: 'object',
        properties: {
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 100 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { start = 0, count = 100 } = request.query;
      const invitations = await fastify.linkedin.getPendingInvitations(start, count);
      
      return { success: true, data: invitations };
    } catch (error) {
      logger.error('Failed to get pending invitations:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Send connection request
  fastify.post('/request', {
    schema: {
      tags: ['Connections'],
      summary: 'Send a connection request',
      body: {
        type: 'object',
        required: ['profileId'],
        properties: {
          profileId: { type: 'string', description: 'Profile ID or public identifier' },
          message: { type: 'string', maxLength: 300, description: 'Optional connection message' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { profileId, message } = request.body;
      const result = await fastify.linkedin.sendConnectionRequest(profileId, message);
      
      // Store request in database
      const db = getDb();
      db.prepare(`
        INSERT INTO connection_requests (id, profile_id, message, status, sent_at)
        VALUES (?, ?, ?, 'pending', CURRENT_TIMESTAMP)
      `).run(generateId(), profileId, message || '');
      
      // Log activity
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, entity_id, details)
        VALUES (?, ?, ?, ?)
      `).run('send_connection', 'connection', profileId, JSON.stringify({ message: message || null }));
      
      // Update daily limits
      const today = new Date().toISOString().split('T')[0];
      db.prepare(`
        INSERT INTO daily_limits (date, action_type, count, max_limit)
        VALUES (?, 'connections', 1, ?)
        ON CONFLICT(date, action_type) DO UPDATE SET count = count + 1
      `).run(today, 25);
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to send connection request:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Accept connection request
  fastify.post('/accept/:invitationId', {
    schema: {
      tags: ['Connections'],
      summary: 'Accept a connection request',
      params: {
        type: 'object',
        properties: {
          invitationId: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { invitationId } = request.params;
      const result = await fastify.linkedin.acceptConnectionRequest(invitationId);
      
      // Log activity
      const db = getDb();
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, entity_id)
        VALUES (?, ?, ?)
      `).run('accept_connection', 'invitation', invitationId);
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to accept connection:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Reject connection request
  fastify.post('/reject/:invitationId', {
    schema: {
      tags: ['Connections'],
      summary: 'Reject/ignore a connection request',
      params: {
        type: 'object',
        properties: {
          invitationId: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { invitationId } = request.params;
      const result = await fastify.linkedin.rejectConnectionRequest(invitationId);
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to reject connection:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Remove connection
  fastify.delete('/:profileId', {
    schema: {
      tags: ['Connections'],
      summary: 'Remove a connection',
      params: {
        type: 'object',
        properties: {
          profileId: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { profileId } = request.params;
      const result = await fastify.linkedin.removeConnection(profileId);
      
      // Remove from database
      const db = getDb();
      db.prepare('DELETE FROM connections WHERE profile_id = ?').run(profileId);
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to remove connection:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get people you may know
  fastify.get('/suggestions', {
    schema: {
      tags: ['Connections'],
      summary: 'Get connection suggestions (People You May Know)',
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
      const suggestions = await fastify.linkedin.getPeopleYouMayKnow(start, count);
      
      return { success: true, data: suggestions };
    } catch (error) {
      logger.error('Failed to get suggestions:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Batch send connection requests
  fastify.post('/request/batch', {
    schema: {
      tags: ['Connections'],
      summary: 'Send multiple connection requests',
      body: {
        type: 'object',
        required: ['profiles'],
        properties: {
          profiles: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                profileId: { type: 'string' },
                message: { type: 'string' },
              },
            },
            maxItems: 10,
          },
          delay: { type: 'integer', default: 10000, description: 'Delay between requests in ms' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { profiles, delay = 10000 } = request.body;
      const results = [];
      
      // Check daily limit
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      const limitRow = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'connections'
      `).get(today);
      
      const currentCount = limitRow?.count || 0;
      const maxLimit = limitRow?.max_limit || 25;
      
      if (currentCount >= maxLimit) {
        reply.code(429);
        return { 
          success: false, 
          message: 'Daily connection request limit reached',
          limit: maxLimit,
          used: currentCount,
        };
      }
      
      const remaining = maxLimit - currentCount;
      const toProcess = profiles.slice(0, Math.min(profiles.length, remaining));
      
      for (const profile of toProcess) {
        try {
          await fastify.linkedin.sendConnectionRequest(profile.profileId, profile.message);
          results.push({ profileId: profile.profileId, success: true });
          
          // Store in database
          db.prepare(`
            INSERT INTO connection_requests (id, profile_id, message, status)
            VALUES (?, ?, ?, 'pending')
          `).run(generateId(), profile.profileId, profile.message || '');
          
        } catch (err) {
          results.push({ profileId: profile.profileId, success: false, error: err.message });
        }
        
        // Wait between requests
        if (toProcess.indexOf(profile) < toProcess.length - 1) {
          await new Promise(r => setTimeout(r, delay));
        }
      }
      
      return { 
        success: true, 
        results,
        processed: toProcess.length,
        skipped: profiles.length - toProcess.length,
      };
    } catch (error) {
      logger.error('Batch connection request failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Accept all pending requests
  fastify.post('/accept-all', {
    schema: {
      tags: ['Connections'],
      summary: 'Accept all pending connection requests',
      body: {
        type: 'object',
        properties: {
          limit: { type: 'integer', default: 50 },
          delay: { type: 'integer', default: 2000 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { limit = 50, delay = 2000 } = request.body || {};
      
      // Get pending invitations
      const invitations = await fastify.linkedin.getPendingInvitations(0, limit);
      const results = [];
      
      if (invitations?.elements) {
        for (const inv of invitations.elements) {
          try {
            const invitationId = inv.invitation?.entityUrn?.split(':')?.pop();
            if (invitationId) {
              await fastify.linkedin.acceptConnectionRequest(invitationId);
              results.push({ id: invitationId, success: true });
            }
          } catch (err) {
            results.push({ id: inv.invitation?.entityUrn, success: false, error: err.message });
          }
          
          // Wait between accepts
          await new Promise(r => setTimeout(r, delay));
        }
      }
      
      return { success: true, results, accepted: results.filter(r => r.success).length };
    } catch (error) {
      logger.error('Accept all failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get connection request history
  fastify.get('/requests/history', {
    schema: {
      tags: ['Connections'],
      summary: 'Get connection request history from database',
      querystring: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['pending', 'accepted', 'rejected', 'all'] },
          limit: { type: 'integer', default: 50 },
          offset: { type: 'integer', default: 0 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { status = 'all', limit = 50, offset = 0 } = request.query;
      const db = getDb();
      
      let query = 'SELECT * FROM connection_requests';
      const params = [];
      
      if (status !== 'all') {
        query += ' WHERE status = ?';
        params.push(status);
      }
      
      query += ' ORDER BY sent_at DESC LIMIT ? OFFSET ?';
      params.push(limit, offset);
      
      const requests = db.prepare(query).all(...params);
      
      return { success: true, data: requests };
    } catch (error) {
      logger.error('Failed to get request history:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get daily limits
  fastify.get('/limits', {
    schema: {
      tags: ['Connections'],
      summary: 'Get current daily connection request limits',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      
      const limitRow = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'connections'
      `).get(today);
      
      return { 
        success: true, 
        data: {
          date: today,
          used: limitRow?.count || 0,
          limit: limitRow?.max_limit || 25,
          remaining: (limitRow?.max_limit || 25) - (limitRow?.count || 0),
        },
      };
    } catch (error) {
      logger.error('Failed to get limits:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
