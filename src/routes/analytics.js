/**
 * Analytics routes
 */

import { getDb } from '../database/index.js';
import { generateId } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function analyticsRoutes(fastify) {
  // Get dashboard overview
  fastify.get('/dashboard', {
    schema: {
      tags: ['Analytics'],
      summary: 'Get analytics dashboard overview',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      
      // Get today's stats
      const today = new Date().toISOString().split('T')[0];
      
      // Activity counts
      const todayConnections = db.prepare(`
        SELECT COUNT(*) as count FROM activity_log 
        WHERE action = 'send_connection' AND DATE(created_at) = ?
      `).get(today);
      
      const todayMessages = db.prepare(`
        SELECT COUNT(*) as count FROM activity_log 
        WHERE action = 'send_message' AND DATE(created_at) = ?
      `).get(today);
      
      const todayLikes = db.prepare(`
        SELECT COUNT(*) as count FROM activity_log 
        WHERE action = 'like_post' AND DATE(created_at) = ?
      `).get(today);
      
      const todayProfileViews = db.prepare(`
        SELECT COUNT(*) as count FROM activity_log 
        WHERE action = 'view_profile' AND DATE(created_at) = ?
      `).get(today);
      
      // Total counts
      const totalConnections = db.prepare('SELECT COUNT(*) as count FROM connections').get();
      const totalMessages = db.prepare('SELECT COUNT(*) as count FROM messages WHERE is_outgoing = 1').get();
      const totalPosts = db.prepare('SELECT COUNT(*) as count FROM posts').get();
      
      // Get daily limits
      const connectionLimit = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'connections'
      `).get(today);
      
      const messageLimit = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'messages'
      `).get(today);
      
      const likeLimit = db.prepare(`
        SELECT count, max_limit FROM daily_limits 
        WHERE date = ? AND action_type = 'likes'
      `).get(today);
      
      return { 
        success: true, 
        data: {
          today: {
            connectionRequests: todayConnections.count,
            messagesSent: todayMessages.count,
            postsLiked: todayLikes.count,
            profilesViewed: todayProfileViews.count,
          },
          totals: {
            connections: totalConnections.count,
            messages: totalMessages.count,
            posts: totalPosts.count,
          },
          limits: {
            connections: {
              used: connectionLimit?.count || 0,
              max: connectionLimit?.max_limit || 25,
            },
            messages: {
              used: messageLimit?.count || 0,
              max: messageLimit?.max_limit || 50,
            },
            likes: {
              used: likeLimit?.count || 0,
              max: likeLimit?.max_limit || 100,
            },
          },
        },
      };
    } catch (error) {
      logger.error('Failed to get dashboard:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get LinkedIn analytics (from LinkedIn)
  fastify.get('/linkedin', {
    schema: {
      tags: ['Analytics'],
      summary: 'Get LinkedIn profile analytics',
    },
  }, async (request, reply) => {
    try {
      const analytics = await fastify.linkedin.getAnalytics();
      
      // Store snapshot
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      
      db.prepare(`
        INSERT OR REPLACE INTO analytics_snapshots (date, profile_views, search_appearances)
        VALUES (?, ?, ?)
      `).run(
        today,
        analytics.profileViews?.numViews || 0,
        analytics.searchAppearances?.numSearchAppearances || 0
      );
      
      return { success: true, data: analytics };
    } catch (error) {
      logger.error('Failed to get LinkedIn analytics:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get activity timeline
  fastify.get('/activity', {
    schema: {
      tags: ['Analytics'],
      summary: 'Get activity timeline',
      querystring: {
        type: 'object',
        properties: {
          days: { type: 'integer', default: 7 },
          action: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { days = 7, action } = request.query;
      const db = getDb();
      
      let query = `
        SELECT action, DATE(created_at) as date, COUNT(*) as count
        FROM activity_log
        WHERE created_at >= DATE('now', '-${days} days')
      `;
      const params = [];
      
      if (action) {
        query += ' AND action = ?';
        params.push(action);
      }
      
      query += ' GROUP BY action, DATE(created_at) ORDER BY date DESC';
      
      const activity = db.prepare(query).all(...params);
      
      return { success: true, data: activity };
    } catch (error) {
      logger.error('Failed to get activity:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get historical snapshots
  fastify.get('/history', {
    schema: {
      tags: ['Analytics'],
      summary: 'Get historical analytics snapshots',
      querystring: {
        type: 'object',
        properties: {
          days: { type: 'integer', default: 30 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { days = 30 } = request.query;
      const db = getDb();
      
      const snapshots = db.prepare(`
        SELECT * FROM analytics_snapshots
        WHERE date >= DATE('now', '-${days} days')
        ORDER BY date DESC
      `).all();
      
      return { success: true, data: snapshots };
    } catch (error) {
      logger.error('Failed to get history:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get connection growth
  fastify.get('/connections/growth', {
    schema: {
      tags: ['Analytics'],
      summary: 'Get connection growth over time',
      querystring: {
        type: 'object',
        properties: {
          days: { type: 'integer', default: 30 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { days = 30 } = request.query;
      const db = getDb();
      
      const growth = db.prepare(`
        SELECT DATE(connected_at) as date, COUNT(*) as count
        FROM connections
        WHERE connected_at >= DATE('now', '-${days} days')
        GROUP BY DATE(connected_at)
        ORDER BY date
      `).all();
      
      return { success: true, data: growth };
    } catch (error) {
      logger.error('Failed to get connection growth:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get engagement metrics
  fastify.get('/engagement', {
    schema: {
      tags: ['Analytics'],
      summary: 'Get engagement metrics',
      querystring: {
        type: 'object',
        properties: {
          days: { type: 'integer', default: 7 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { days = 7 } = request.query;
      const db = getDb();
      
      // Messages
      const messageStats = db.prepare(`
        SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN is_outgoing = 1 THEN 1 ELSE 0 END) as sent,
          SUM(CASE WHEN is_outgoing = 0 THEN 1 ELSE 0 END) as received
        FROM messages
        WHERE created_at >= DATE('now', '-${days} days')
      `).get();
      
      // Connection requests
      const connectionStats = db.prepare(`
        SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) as accepted,
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) as rejected
        FROM connection_requests
        WHERE sent_at >= DATE('now', '-${days} days')
      `).get();
      
      // Posts
      const postStats = db.prepare(`
        SELECT 
          COUNT(*) as total,
          SUM(likes_count) as totalLikes,
          SUM(comments_count) as totalComments
        FROM posts
        WHERE posted_at >= DATE('now', '-${days} days')
      `).get();
      
      return { 
        success: true, 
        data: {
          messages: messageStats,
          connections: connectionStats,
          posts: postStats,
        },
      };
    } catch (error) {
      logger.error('Failed to get engagement:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Generate report
  fastify.post('/report', {
    schema: {
      tags: ['Analytics'],
      summary: 'Generate analytics report',
      body: {
        type: 'object',
        properties: {
          startDate: { type: 'string', format: 'date' },
          endDate: { type: 'string', format: 'date' },
          includeLinkedIn: { type: 'boolean', default: false },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { startDate, endDate, includeLinkedIn = false } = request.body || {};
      const db = getDb();
      
      const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const end = endDate || new Date().toISOString().split('T')[0];
      
      // Activity summary
      const activitySummary = db.prepare(`
        SELECT action, COUNT(*) as count
        FROM activity_log
        WHERE DATE(created_at) BETWEEN ? AND ?
        GROUP BY action
      `).all(start, end);
      
      // Daily breakdown
      const dailyBreakdown = db.prepare(`
        SELECT DATE(created_at) as date, action, COUNT(*) as count
        FROM activity_log
        WHERE DATE(created_at) BETWEEN ? AND ?
        GROUP BY DATE(created_at), action
        ORDER BY date
      `).all(start, end);
      
      // Snapshots
      const snapshots = db.prepare(`
        SELECT * FROM analytics_snapshots
        WHERE date BETWEEN ? AND ?
        ORDER BY date
      `).all(start, end);
      
      let linkedInAnalytics = null;
      if (includeLinkedIn) {
        try {
          linkedInAnalytics = await fastify.linkedin.getAnalytics();
        } catch (e) {
          logger.warn('Could not fetch LinkedIn analytics:', e);
        }
      }
      
      const report = {
        period: { start, end },
        generated: new Date().toISOString(),
        summary: activitySummary,
        daily: dailyBreakdown,
        snapshots,
        linkedIn: linkedInAnalytics,
      };
      
      return { success: true, data: report };
    } catch (error) {
      logger.error('Failed to generate report:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Take analytics snapshot
  fastify.post('/snapshot', {
    schema: {
      tags: ['Analytics'],
      summary: 'Take an analytics snapshot',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const today = new Date().toISOString().split('T')[0];
      
      // Get current counts
      const connections = db.prepare('SELECT COUNT(*) as count FROM connections').get();
      const messagesSent = db.prepare('SELECT COUNT(*) as count FROM messages WHERE is_outgoing = 1').get();
      const messagesReceived = db.prepare('SELECT COUNT(*) as count FROM messages WHERE is_outgoing = 0').get();
      const connectionsSent = db.prepare('SELECT COUNT(*) as count FROM connection_requests').get();
      
      // Get LinkedIn data if available
      let profileViews = 0;
      let searchAppearances = 0;
      
      try {
        const analytics = await fastify.linkedin.getAnalytics();
        profileViews = analytics.profileViews?.numViews || 0;
        searchAppearances = analytics.searchAppearances?.numSearchAppearances || 0;
      } catch (e) {
        logger.warn('Could not fetch LinkedIn analytics for snapshot');
      }
      
      db.prepare(`
        INSERT OR REPLACE INTO analytics_snapshots 
        (date, connections_count, profile_views, search_appearances, messages_sent, messages_received, connection_requests_sent)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        today,
        connections.count,
        profileViews,
        searchAppearances,
        messagesSent.count,
        messagesReceived.count,
        connectionsSent.count
      );
      
      return { 
        success: true, 
        message: 'Snapshot taken',
        data: {
          date: today,
          connections: connections.count,
          profileViews,
          searchAppearances,
        },
      };
    } catch (error) {
      logger.error('Failed to take snapshot:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get top performers (most engaged connections, etc.)
  fastify.get('/top', {
    schema: {
      tags: ['Analytics'],
      summary: 'Get top performers and insights',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      
      // Most messaged connections
      const mostMessaged = db.prepare(`
        SELECT c.*, COUNT(m.id) as message_count
        FROM messages m
        JOIN conversations conv ON m.conversation_id = conv.id
        JOIN connections c ON c.public_identifier = conv.participant_profile
        WHERE m.is_outgoing = 1
        GROUP BY c.id
        ORDER BY message_count DESC
        LIMIT 10
      `).all();
      
      // Recent connection requests sent
      const recentRequests = db.prepare(`
        SELECT * FROM connection_requests
        ORDER BY sent_at DESC
        LIMIT 10
      `).all();
      
      return { 
        success: true, 
        data: {
          mostMessaged,
          recentRequests,
        },
      };
    } catch (error) {
      logger.error('Failed to get top performers:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
