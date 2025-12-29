/**
 * Job search and management routes
 */

import { getDb } from '../database/index.js';
import { generateId } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function jobRoutes(fastify) {
  // Search jobs
  fastify.get('/search', {
    schema: {
      tags: ['Jobs'],
      summary: 'Search for jobs',
      querystring: {
        type: 'object',
        required: ['keywords'],
        properties: {
          keywords: { type: 'string' },
          location: { type: 'string' },
          datePosted: { 
            type: 'string', 
            enum: ['r86400', 'r604800', 'r2592000'],
            description: 'r86400=past 24h, r604800=past week, r2592000=past month',
          },
          experienceLevel: {
            type: 'string',
            enum: ['1', '2', '3', '4', '5', '6'],
            description: '1=Internship, 2=Entry, 3=Associate, 4=Mid-Senior, 5=Director, 6=Executive',
          },
          jobType: {
            type: 'string',
            enum: ['F', 'P', 'C', 'T', 'V', 'I'],
            description: 'F=Full-time, P=Part-time, C=Contract, T=Temporary, V=Volunteer, I=Internship',
          },
          remote: {
            type: 'string',
            enum: ['1', '2', '3'],
            description: '1=On-site, 2=Remote, 3=Hybrid',
          },
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 25 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { keywords, location, datePosted, experienceLevel, jobType, remote, start = 0, count = 25 } = request.query;
      
      const jobs = await fastify.linkedin.searchJobs(keywords, {
        location,
        datePosted,
        experienceLevel,
        jobType,
        remote,
      }, start, count);
      
      return { success: true, data: jobs };
    } catch (error) {
      logger.error('Job search failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get job details
  fastify.get('/:jobId', {
    schema: {
      tags: ['Jobs'],
      summary: 'Get job details',
      params: {
        type: 'object',
        properties: {
          jobId: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const job = await fastify.linkedin.getJobDetails(jobId);
      
      return { success: true, data: job };
    } catch (error) {
      logger.error('Failed to get job details:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Save a job
  fastify.post('/:jobId/save', {
    schema: {
      tags: ['Jobs'],
      summary: 'Save a job',
      params: {
        type: 'object',
        properties: {
          jobId: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const result = await fastify.linkedin.saveJob(jobId);
      
      // Store in database
      const db = getDb();
      db.prepare(`
        INSERT OR REPLACE INTO jobs (id, job_id, saved, updated_at)
        VALUES (?, ?, 1, CURRENT_TIMESTAMP)
      `).run(generateId(), jobId);
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to save job:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get saved jobs
  fastify.get('/saved/list', {
    schema: {
      tags: ['Jobs'],
      summary: 'Get saved jobs',
      querystring: {
        type: 'object',
        properties: {
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 20 },
          source: { type: 'string', enum: ['linkedin', 'database'], default: 'linkedin' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { start = 0, count = 20, source = 'linkedin' } = request.query;
      
      if (source === 'linkedin') {
        const jobs = await fastify.linkedin.getSavedJobs(start, count);
        return { success: true, data: jobs };
      }
      
      // From database
      const db = getDb();
      const jobs = db.prepare(`
        SELECT * FROM jobs WHERE saved = 1
        ORDER BY updated_at DESC
        LIMIT ? OFFSET ?
      `).all(count, start);
      
      return { success: true, data: jobs };
    } catch (error) {
      logger.error('Failed to get saved jobs:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Create job alert
  fastify.post('/alerts', {
    schema: {
      tags: ['Jobs'],
      summary: 'Create a job alert',
      body: {
        type: 'object',
        required: ['keywords'],
        properties: {
          keywords: { type: 'string' },
          location: { type: 'string' },
          jobType: { type: 'string' },
          experienceLevel: { type: 'string' },
          remote: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { keywords, location, jobType, experienceLevel, remote } = request.body;
      const db = getDb();
      const id = generateId();
      
      db.prepare(`
        INSERT INTO job_alerts (id, keywords, location, job_type, experience_level, remote)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, keywords, location, jobType, experienceLevel, remote);
      
      return { success: true, data: { id, keywords, location, jobType, experienceLevel, remote } };
    } catch (error) {
      logger.error('Failed to create job alert:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get job alerts
  fastify.get('/alerts/list', {
    schema: {
      tags: ['Jobs'],
      summary: 'Get your job alerts',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const alerts = db.prepare('SELECT * FROM job_alerts ORDER BY created_at DESC').all();
      
      return { success: true, data: alerts };
    } catch (error) {
      logger.error('Failed to get job alerts:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Update job alert
  fastify.patch('/alerts/:id', {
    schema: {
      tags: ['Jobs'],
      summary: 'Update a job alert',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
      },
      body: {
        type: 'object',
        properties: {
          keywords: { type: 'string' },
          location: { type: 'string' },
          jobType: { type: 'string' },
          experienceLevel: { type: 'string' },
          remote: { type: 'string' },
          isActive: { type: 'boolean' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const updates = request.body;
      const db = getDb();
      
      const fields = [];
      const values = [];
      
      for (const [key, value] of Object.entries(updates)) {
        const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
        fields.push(`${dbKey} = ?`);
        values.push(value);
      }
      
      if (fields.length > 0) {
        values.push(id);
        db.prepare(`UPDATE job_alerts SET ${fields.join(', ')} WHERE id = ?`).run(...values);
      }
      
      return { success: true, message: 'Job alert updated' };
    } catch (error) {
      logger.error('Failed to update job alert:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Delete job alert
  fastify.delete('/alerts/:id', {
    schema: {
      tags: ['Jobs'],
      summary: 'Delete a job alert',
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      
      db.prepare('DELETE FROM job_alerts WHERE id = ?').run(id);
      
      return { success: true, message: 'Job alert deleted' };
    } catch (error) {
      logger.error('Failed to delete job alert:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Check job alerts (run manually)
  fastify.post('/alerts/check', {
    schema: {
      tags: ['Jobs'],
      summary: 'Check all job alerts for new matches',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      const alerts = db.prepare('SELECT * FROM job_alerts WHERE is_active = 1').all();
      
      const results = [];
      
      for (const alert of alerts) {
        const jobs = await fastify.linkedin.searchJobs(alert.keywords, {
          location: alert.location,
          jobType: alert.job_type,
          experienceLevel: alert.experience_level,
          remote: alert.remote,
          datePosted: 'r86400', // Past 24 hours
        }, 0, 10);
        
        results.push({
          alertId: alert.id,
          keywords: alert.keywords,
          newJobs: jobs?.elements?.length || 0,
          jobs: jobs?.elements || [],
        });
        
        // Update last checked
        db.prepare('UPDATE job_alerts SET last_checked = CURRENT_TIMESTAMP WHERE id = ?').run(alert.id);
        
        // Wait between searches
        await new Promise(r => setTimeout(r, 2000));
      }
      
      return { success: true, data: results };
    } catch (error) {
      logger.error('Failed to check job alerts:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Track job application
  fastify.post('/:jobId/applied', {
    schema: {
      tags: ['Jobs'],
      summary: 'Mark a job as applied',
      params: {
        type: 'object',
        properties: {
          jobId: { type: 'string' },
        },
      },
      body: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          company: { type: 'string' },
          notes: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const { title, company, notes } = request.body || {};
      const db = getDb();
      
      db.prepare(`
        INSERT INTO jobs (id, job_id, title, company, applied, applied_at, notes, updated_at)
        VALUES (?, ?, ?, ?, 1, CURRENT_TIMESTAMP, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(job_id) DO UPDATE SET 
          applied = 1, 
          applied_at = CURRENT_TIMESTAMP,
          notes = COALESCE(?, notes),
          updated_at = CURRENT_TIMESTAMP
      `).run(generateId(), jobId, title, company, notes, notes);
      
      // Log activity
      db.prepare(`
        INSERT INTO activity_log (action, entity_type, entity_id, details)
        VALUES (?, ?, ?, ?)
      `).run('job_application', 'job', jobId, JSON.stringify({ title, company }));
      
      return { success: true, message: 'Job marked as applied' };
    } catch (error) {
      logger.error('Failed to track application:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get applied jobs
  fastify.get('/applied/list', {
    schema: {
      tags: ['Jobs'],
      summary: 'Get jobs you applied to',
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
      
      const jobs = db.prepare(`
        SELECT * FROM jobs WHERE applied = 1
        ORDER BY applied_at DESC
        LIMIT ? OFFSET ?
      `).all(limit, offset);
      
      return { success: true, data: jobs };
    } catch (error) {
      logger.error('Failed to get applied jobs:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Update job notes
  fastify.patch('/:jobId/notes', {
    schema: {
      tags: ['Jobs'],
      summary: 'Update notes for a job',
      params: {
        type: 'object',
        properties: {
          jobId: { type: 'string' },
        },
      },
      body: {
        type: 'object',
        required: ['notes'],
        properties: {
          notes: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { jobId } = request.params;
      const { notes } = request.body;
      const db = getDb();
      
      db.prepare('UPDATE jobs SET notes = ?, updated_at = CURRENT_TIMESTAMP WHERE job_id = ?').run(notes, jobId);
      
      return { success: true, message: 'Notes updated' };
    } catch (error) {
      logger.error('Failed to update notes:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get job statistics
  fastify.get('/stats', {
    schema: {
      tags: ['Jobs'],
      summary: 'Get job search and application statistics',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      
      const totalSaved = db.prepare('SELECT COUNT(*) as count FROM jobs WHERE saved = 1').get();
      const totalApplied = db.prepare('SELECT COUNT(*) as count FROM jobs WHERE applied = 1').get();
      const activeAlerts = db.prepare('SELECT COUNT(*) as count FROM job_alerts WHERE is_active = 1').get();
      
      // Applications by week
      const weeklyApplications = db.prepare(`
        SELECT DATE(applied_at) as date, COUNT(*) as count 
        FROM jobs 
        WHERE applied = 1 AND applied_at >= DATE('now', '-7 days')
        GROUP BY DATE(applied_at)
        ORDER BY date
      `).all();
      
      return { 
        success: true, 
        data: {
          savedJobs: totalSaved.count,
          appliedJobs: totalApplied.count,
          activeAlerts: activeAlerts.count,
          weeklyApplications,
        },
      };
    } catch (error) {
      logger.error('Failed to get job stats:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
