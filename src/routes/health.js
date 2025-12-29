/**
 * Health check routes
 */

export default async function healthRoutes(fastify) {
  // Basic health check
  fastify.get('/health', {
    schema: {
      tags: ['Health'],
      summary: 'Health check endpoint',
      response: {
        200: {
          type: 'object',
          properties: {
            status: { type: 'string' },
            timestamp: { type: 'string' },
            uptime: { type: 'number' },
            linkedin: {
              type: 'object',
              properties: {
                connected: { type: 'boolean' },
                loggedIn: { type: 'boolean' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    const linkedInStatus = fastify.linkedin?.getStatus() || { initialized: false, loggedIn: false };
    
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      linkedin: {
        connected: linkedInStatus.initialized,
        loggedIn: linkedInStatus.loggedIn,
      },
    };
  });

  // Detailed status
  fastify.get('/health/detailed', {
    schema: {
      tags: ['Health'],
      summary: 'Detailed health status',
    },
  }, async (request, reply) => {
    const linkedInStatus = fastify.linkedin?.getStatus() || {};
    const cronJobs = fastify.cron?.getStatus() || {};
    
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      linkedin: linkedInStatus,
      cron: cronJobs,
      env: process.env.NODE_ENV,
    };
  });

  // Ready check
  fastify.get('/health/ready', {
    schema: {
      tags: ['Health'],
      summary: 'Readiness check',
    },
  }, async (request, reply) => {
    const isReady = fastify.linkedin?.isLoggedIn || false;
    
    if (!isReady) {
      reply.code(503);
      return { ready: false, message: 'LinkedIn not connected' };
    }
    
    return { ready: true };
  });
}
