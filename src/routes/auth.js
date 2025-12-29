/**
 * Authentication routes
 */

import { getDb } from '../database/index.js';
import { generateId } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function authRoutes(fastify) {
  // Login with credentials
  fastify.post('/login', {
    schema: {
      tags: ['Auth'],
      summary: 'Login to LinkedIn with email and password',
      body: {
        type: 'object',
        required: ['email', 'password'],
        properties: {
          email: { type: 'string', format: 'email' },
          password: { type: 'string', minLength: 1 },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            token: { type: 'string' },
          },
        },
      },
    },
  }, async (request, reply) => {
    const { email, password } = request.body;
    
    try {
      await fastify.linkedin.loginWithCredentials(email, password);
      
      // Generate JWT token for API access
      const token = fastify.jwt.sign({ 
        userId: generateId(),
        email,
        loginTime: new Date().toISOString(),
      });

      // Log activity
      const db = getDb();
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, details)
        VALUES (?, ?, ?)
      `).run('login', 'auth', JSON.stringify({ method: 'credentials', email }));

      return { 
        success: true, 
        message: 'Successfully logged in',
        token,
      };
    } catch (error) {
      logger.error('Login failed:', error);
      reply.code(401);
      return { success: false, message: error.message };
    }
  });

  // Login with cookies
  fastify.post('/login/cookies', {
    schema: {
      tags: ['Auth'],
      summary: 'Login to LinkedIn with session cookies',
      body: {
        type: 'object',
        required: ['liAt', 'jsessionid'],
        properties: {
          liAt: { type: 'string', description: 'li_at cookie value' },
          jsessionid: { type: 'string', description: 'JSESSIONID cookie value' },
        },
      },
    },
  }, async (request, reply) => {
    const { liAt, jsessionid } = request.body;
    
    try {
      await fastify.linkedin.loginWithCookies(liAt, jsessionid);
      
      const token = fastify.jwt.sign({ 
        userId: generateId(),
        loginTime: new Date().toISOString(),
      });

      // Log activity
      const db = getDb();
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, details)
        VALUES (?, ?, ?)
      `).run('login', 'auth', JSON.stringify({ method: 'cookies' }));

      return { 
        success: true, 
        message: 'Successfully logged in with cookies',
        token,
      };
    } catch (error) {
      logger.error('Cookie login failed:', error);
      reply.code(401);
      return { success: false, message: error.message };
    }
  });

  // Auto-login
  fastify.post('/login/auto', {
    schema: {
      tags: ['Auth'],
      summary: 'Auto-login using saved cookies or environment config',
    },
  }, async (request, reply) => {
    try {
      const result = await fastify.linkedin.autoLogin();
      
      const token = fastify.jwt.sign({ 
        userId: generateId(),
        loginTime: new Date().toISOString(),
      });

      return { 
        success: true, 
        message: `Successfully logged in via ${result.method}`,
        method: result.method,
        token,
      };
    } catch (error) {
      logger.error('Auto-login failed:', error);
      reply.code(401);
      return { success: false, message: error.message };
    }
  });

  // Check login status
  fastify.get('/status', {
    schema: {
      tags: ['Auth'],
      summary: 'Check current login status',
    },
  }, async (request, reply) => {
    const status = fastify.linkedin.getStatus();
    return {
      loggedIn: status.loggedIn,
      initialized: status.initialized,
      hasCsrfToken: status.hasCsrfToken,
    };
  });

  // Logout
  fastify.post('/logout', {
    schema: {
      tags: ['Auth'],
      summary: 'Logout and close browser session',
    },
  }, async (request, reply) => {
    try {
      await fastify.linkedin.close();
      return { success: true, message: 'Successfully logged out' };
    } catch (error) {
      logger.error('Logout failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Refresh session
  fastify.post('/refresh', {
    schema: {
      tags: ['Auth'],
      summary: 'Refresh the LinkedIn session',
    },
  }, async (request, reply) => {
    try {
      // Close existing session
      await fastify.linkedin.close();
      
      // Re-login
      const result = await fastify.linkedin.autoLogin();
      
      return { 
        success: true, 
        message: 'Session refreshed successfully',
        method: result.method,
      };
    } catch (error) {
      logger.error('Session refresh failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Generate API token
  fastify.post('/token', {
    schema: {
      tags: ['Auth'],
      summary: 'Generate a new API access token',
      body: {
        type: 'object',
        properties: {
          expiresIn: { type: 'string', default: '7d' },
        },
      },
    },
  }, async (request, reply) => {
    const { expiresIn = '7d' } = request.body || {};
    
    if (!fastify.linkedin.isLoggedIn) {
      reply.code(401);
      return { success: false, message: 'Not logged in to LinkedIn' };
    }
    
    const token = fastify.jwt.sign(
      { 
        userId: generateId(),
        createdAt: new Date().toISOString(),
      },
      { expiresIn }
    );

    return { 
      success: true, 
      token,
      expiresIn,
    };
  });
}
