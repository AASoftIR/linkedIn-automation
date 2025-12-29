/**
 * LinkedIn Automation Hub - Main Entry Point
 */

import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import cookie from '@fastify/cookie';
import jwt from '@fastify/jwt';
import formbody from '@fastify/formbody';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import websocket from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import path from 'path';
import { fileURLToPath } from 'url';

import { config } from './config/index.js';
import { initDatabase } from './database/index.js';
import { initLogger, logger } from './utils/logger.js';
import { LinkedInClient } from './linkedin/client.js';
import { CronManager } from './cron/manager.js';

// Routes
import authRoutes from './routes/auth.js';
import profileRoutes from './routes/profile.js';
import connectionRoutes from './routes/connections.js';
import messagingRoutes from './routes/messaging.js';
import postRoutes from './routes/posts.js';
import jobRoutes from './routes/jobs.js';
import searchRoutes from './routes/search.js';
import analyticsRoutes from './routes/analytics.js';
import automationRoutes from './routes/automation.js';
import exportRoutes from './routes/export.js';
import webhookRoutes from './routes/webhooks.js';
import settingsRoutes from './routes/settings.js';
import healthRoutes from './routes/health.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Fastify
const fastify = Fastify({
  logger: {
    level: config.logging.level,
    transport: {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'HH:MM:ss Z',
        ignore: 'pid,hostname',
      },
    },
  },
});

// Global LinkedIn client instance
let linkedInClient = null;
let cronManager = null;

async function bootstrap() {
  try {
    // Initialize logger
    await initLogger();
    logger.info('Starting LinkedIn Automation Hub...');

    // Initialize database
    await initDatabase();
    logger.info('Database initialized');

    // Register plugins
    await fastify.register(cors, {
      origin: true,
      credentials: true,
    });

    await fastify.register(helmet, {
      contentSecurityPolicy: false,
    });

    await fastify.register(rateLimit, {
      max: config.rateLimit.max,
      timeWindow: config.rateLimit.timeWindow,
    });

    await fastify.register(cookie);

    await fastify.register(jwt, {
      secret: config.jwt.secret,
    });

    await fastify.register(formbody);

    await fastify.register(multipart, {
      limits: {
        fileSize: 10 * 1024 * 1024, // 10MB
      },
    });

    await fastify.register(websocket);

    // Swagger documentation
    await fastify.register(swagger, {
      openapi: {
        info: {
          title: 'LinkedIn Automation Hub API',
          description: 'Comprehensive LinkedIn automation API with profile management, connections, messaging, jobs, and more',
          version: '1.0.0',
        },
        servers: [
          {
            url: `http://localhost:${config.server.port}`,
            description: 'Development server',
          },
        ],
        tags: [
          { name: 'Auth', description: 'Authentication endpoints' },
          { name: 'Profile', description: 'Profile management' },
          { name: 'Connections', description: 'Connection management' },
          { name: 'Messaging', description: 'LinkedIn messaging' },
          { name: 'Posts', description: 'Post management' },
          { name: 'Jobs', description: 'Job search and applications' },
          { name: 'Search', description: 'LinkedIn search' },
          { name: 'Analytics', description: 'Analytics and insights' },
          { name: 'Automation', description: 'Automation controls' },
          { name: 'Export', description: 'Data export' },
          { name: 'Webhooks', description: 'Webhook management' },
          { name: 'Settings', description: 'App settings' },
          { name: 'Health', description: 'Health checks' },
        ],
        components: {
          securitySchemes: {
            bearerAuth: {
              type: 'http',
              scheme: 'bearer',
              bearerFormat: 'JWT',
            },
          },
        },
      },
    });

    await fastify.register(swaggerUi, {
      routePrefix: '/docs',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: true,
      },
    });

    // Static files for exports
    await fastify.register(fastifyStatic, {
      root: config.paths.exports,
      prefix: '/exports/',
      decorateReply: false,
    });

    // Initialize LinkedIn client
    linkedInClient = new LinkedInClient(config);
    fastify.decorate('linkedin', linkedInClient);

    // Initialize Cron Manager
    cronManager = new CronManager(linkedInClient, config);
    fastify.decorate('cron', cronManager);

    // Register routes
    await fastify.register(healthRoutes, { prefix: '/api' });
    await fastify.register(authRoutes, { prefix: '/api/auth' });
    await fastify.register(profileRoutes, { prefix: '/api/profile' });
    await fastify.register(connectionRoutes, { prefix: '/api/connections' });
    await fastify.register(messagingRoutes, { prefix: '/api/messaging' });
    await fastify.register(postRoutes, { prefix: '/api/posts' });
    await fastify.register(jobRoutes, { prefix: '/api/jobs' });
    await fastify.register(searchRoutes, { prefix: '/api/search' });
    await fastify.register(analyticsRoutes, { prefix: '/api/analytics' });
    await fastify.register(automationRoutes, { prefix: '/api/automation' });
    await fastify.register(exportRoutes, { prefix: '/api/export' });
    await fastify.register(webhookRoutes, { prefix: '/api/webhooks' });
    await fastify.register(settingsRoutes, { prefix: '/api/settings' });

    // WebSocket endpoint for real-time updates
    fastify.get('/ws', { websocket: true }, (connection) => {
      connection.socket.on('message', (message) => {
        const data = JSON.parse(message.toString());
        logger.info('WebSocket message received:', data);
      });

      // Send status updates
      const statusInterval = setInterval(() => {
        if (connection.socket.readyState === 1) {
          connection.socket.send(JSON.stringify({
            type: 'status',
            connected: linkedInClient?.isLoggedIn || false,
            timestamp: new Date().toISOString(),
          }));
        }
      }, 30000);

      connection.socket.on('close', () => {
        clearInterval(statusInterval);
      });
    });

    // Root endpoint
    fastify.get('/', async () => {
      return {
        name: 'LinkedIn Automation Hub',
        version: '1.0.0',
        status: 'running',
        docs: '/docs',
        health: '/api/health',
      };
    });

    // Start server
    await fastify.listen({
      port: config.server.port,
      host: config.server.host,
    });

    logger.info(`Server running at http://${config.server.host}:${config.server.port}`);
    logger.info(`API Documentation: http://localhost:${config.server.port}/docs`);

    // Start cron jobs if enabled
    if (config.server.env !== 'test') {
      await cronManager.startAll();
      logger.info('Cron jobs started');
    }

  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
const gracefulShutdown = async (signal) => {
  logger.info(`${signal} received, shutting down gracefully...`);
  
  try {
    if (cronManager) {
      cronManager.stopAll();
    }
    
    if (linkedInClient) {
      await linkedInClient.close();
    }
    
    await fastify.close();
    logger.info('Server closed');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown:', error);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Start the application
bootstrap();

export { fastify, linkedInClient, cronManager };
