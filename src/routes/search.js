/**
 * Search routes
 */

import { getDb } from '../database/index.js';
import { generateId } from '../utils/helpers.js';
import { logger } from '../utils/logger.js';

export default async function searchRoutes(fastify) {
  // Search people
  fastify.get('/people', {
    schema: {
      tags: ['Search'],
      summary: 'Search for people on LinkedIn',
      querystring: {
        type: 'object',
        required: ['keywords'],
        properties: {
          keywords: { type: 'string' },
          network: {
            type: 'string',
            enum: ['F', 'S', 'O'],
            description: 'F=1st degree, S=2nd degree, O=3rd+',
          },
          currentCompany: { type: 'string', description: 'Company ID' },
          geoUrn: { type: 'string', description: 'Location URN' },
          industryUrn: { type: 'string', description: 'Industry URN' },
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 10 },
          cache: { type: 'boolean', default: false },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { keywords, network, currentCompany, geoUrn, industryUrn, start = 0, count = 10, cache = false } = request.query;
      
      // Check cache
      if (cache) {
        const db = getDb();
        const cacheKey = JSON.stringify({ keywords, network, currentCompany, geoUrn, industryUrn, start, count });
        const cached = db.prepare(`
          SELECT results FROM search_cache 
          WHERE query = ? AND search_type = 'people' 
          AND created_at > datetime('now', '-1 hour')
        `).get(cacheKey);
        
        if (cached) {
          return { success: true, data: JSON.parse(cached.results), cached: true };
        }
      }
      
      const results = await fastify.linkedin.searchPeople(keywords, {
        network,
        currentCompany,
        geoUrn,
        industryUrn,
      }, start, count);
      
      // Store in cache
      if (cache) {
        const db = getDb();
        const cacheKey = JSON.stringify({ keywords, network, currentCompany, geoUrn, industryUrn, start, count });
        db.prepare(`
          INSERT OR REPLACE INTO search_cache (id, query, search_type, results)
          VALUES (?, ?, 'people', ?)
        `).run(generateId(), cacheKey, JSON.stringify(results));
      }
      
      return { success: true, data: results, cached: false };
    } catch (error) {
      logger.error('People search failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Search companies
  fastify.get('/companies', {
    schema: {
      tags: ['Search'],
      summary: 'Search for companies on LinkedIn',
      querystring: {
        type: 'object',
        required: ['keywords'],
        properties: {
          keywords: { type: 'string' },
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 10 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { keywords, start = 0, count = 10 } = request.query;
      
      // LinkedIn uses the same blended search for companies
      const response = await fastify.linkedin.voyagerRequest(
        `/search/blended?keywords=${encodeURIComponent(keywords)}&start=${start}&count=${count}&origin=GLOBAL_SEARCH_HEADER&q=all&filters=List(resultType->COMPANIES)`
      );
      
      return { success: true, data: response.data };
    } catch (error) {
      logger.error('Company search failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get company details
  fastify.get('/companies/:companyId', {
    schema: {
      tags: ['Search'],
      summary: 'Get company details',
      params: {
        type: 'object',
        properties: {
          companyId: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { companyId } = request.params;
      const company = await fastify.linkedin.getCompany(companyId);
      
      return { success: true, data: company };
    } catch (error) {
      logger.error('Failed to get company:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Follow company
  fastify.post('/companies/:companyId/follow', {
    schema: {
      tags: ['Search'],
      summary: 'Follow a company',
      params: {
        type: 'object',
        properties: {
          companyId: { type: 'string' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { companyId } = request.params;
      const result = await fastify.linkedin.followCompany(companyId);
      
      return { success: true, data: result };
    } catch (error) {
      logger.error('Failed to follow company:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Search content/posts
  fastify.get('/content', {
    schema: {
      tags: ['Search'],
      summary: 'Search for content/posts',
      querystring: {
        type: 'object',
        required: ['keywords'],
        properties: {
          keywords: { type: 'string' },
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 10 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { keywords, start = 0, count = 10 } = request.query;
      
      const response = await fastify.linkedin.voyagerRequest(
        `/search/blended?keywords=${encodeURIComponent(keywords)}&start=${start}&count=${count}&origin=GLOBAL_SEARCH_HEADER&q=all&filters=List(resultType->CONTENT)`
      );
      
      return { success: true, data: response.data };
    } catch (error) {
      logger.error('Content search failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Advanced search with multiple filters
  fastify.post('/advanced', {
    schema: {
      tags: ['Search'],
      summary: 'Advanced people search with multiple filters',
      body: {
        type: 'object',
        required: ['keywords'],
        properties: {
          keywords: { type: 'string' },
          filters: {
            type: 'object',
            properties: {
              network: { type: 'array', items: { type: 'string' } },
              locations: { type: 'array', items: { type: 'string' } },
              currentCompanies: { type: 'array', items: { type: 'string' } },
              pastCompanies: { type: 'array', items: { type: 'string' } },
              industries: { type: 'array', items: { type: 'string' } },
              schools: { type: 'array', items: { type: 'string' } },
              titles: { type: 'array', items: { type: 'string' } },
            },
          },
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 25 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { keywords, filters = {}, start = 0, count = 25 } = request.body;
      
      // Build filter string
      let filterParts = [];
      
      if (filters.network?.length) {
        filterParts.push(`network->List(${filters.network.join(',')})`);
      }
      if (filters.locations?.length) {
        filterParts.push(`geoUrn->List(${filters.locations.join(',')})`);
      }
      if (filters.currentCompanies?.length) {
        filterParts.push(`currentCompany->List(${filters.currentCompanies.join(',')})`);
      }
      if (filters.industries?.length) {
        filterParts.push(`industry->List(${filters.industries.join(',')})`);
      }
      
      const filterString = filterParts.length > 0 ? `&filters=List(${filterParts.join(',')})` : '';
      
      const response = await fastify.linkedin.voyagerRequest(
        `/search/blended?keywords=${encodeURIComponent(keywords)}&start=${start}&count=${count}&origin=GLOBAL_SEARCH_HEADER&q=all${filterString}`
      );
      
      return { success: true, data: response.data };
    } catch (error) {
      logger.error('Advanced search failed:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Save search criteria
  fastify.post('/saved', {
    schema: {
      tags: ['Search'],
      summary: 'Save search criteria for later use',
      body: {
        type: 'object',
        required: ['name', 'searchType', 'criteria'],
        properties: {
          name: { type: 'string' },
          searchType: { type: 'string', enum: ['people', 'companies', 'jobs', 'content'] },
          criteria: { type: 'object' },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { name, searchType, criteria } = request.body;
      const db = getDb();
      const id = generateId();
      
      db.prepare(`
        INSERT INTO target_lists (id, name, type, criteria, description)
        VALUES (?, ?, ?, ?, ?)
      `).run(id, name, `saved_search_${searchType}`, JSON.stringify(criteria), `Saved ${searchType} search`);
      
      return { success: true, data: { id, name, searchType, criteria } };
    } catch (error) {
      logger.error('Failed to save search:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Get saved searches
  fastify.get('/saved', {
    schema: {
      tags: ['Search'],
      summary: 'Get saved searches',
      querystring: {
        type: 'object',
        properties: {
          searchType: { type: 'string', enum: ['people', 'companies', 'jobs', 'content'] },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { searchType } = request.query;
      const db = getDb();
      
      let query = "SELECT * FROM target_lists WHERE type LIKE 'saved_search_%'";
      const params = [];
      
      if (searchType) {
        query += ' AND type = ?';
        params.push(`saved_search_${searchType}`);
      }
      
      query += ' ORDER BY created_at DESC';
      
      const searches = db.prepare(query).all(...params);
      
      // Parse criteria JSON
      const parsed = searches.map(s => ({
        ...s,
        criteria: JSON.parse(s.criteria || '{}'),
      }));
      
      return { success: true, data: parsed };
    } catch (error) {
      logger.error('Failed to get saved searches:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Delete saved search
  fastify.delete('/saved/:id', {
    schema: {
      tags: ['Search'],
      summary: 'Delete a saved search',
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const db = getDb();
      
      db.prepare("DELETE FROM target_lists WHERE id = ? AND type LIKE 'saved_search_%'").run(id);
      
      return { success: true, message: 'Saved search deleted' };
    } catch (error) {
      logger.error('Failed to delete saved search:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Execute saved search
  fastify.post('/saved/:id/execute', {
    schema: {
      tags: ['Search'],
      summary: 'Execute a saved search',
      params: {
        type: 'object',
        properties: {
          id: { type: 'string' },
        },
      },
      querystring: {
        type: 'object',
        properties: {
          start: { type: 'integer', default: 0 },
          count: { type: 'integer', default: 25 },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const { start = 0, count = 25 } = request.query;
      
      const db = getDb();
      const search = db.prepare("SELECT * FROM target_lists WHERE id = ?").get(id);
      
      if (!search) {
        reply.code(404);
        return { success: false, message: 'Saved search not found' };
      }
      
      const criteria = JSON.parse(search.criteria || '{}');
      const searchType = search.type.replace('saved_search_', '');
      
      let results;
      
      switch (searchType) {
        case 'people':
          results = await fastify.linkedin.searchPeople(
            criteria.keywords || '',
            criteria.filters || {},
            start,
            count
          );
          break;
        case 'jobs':
          results = await fastify.linkedin.searchJobs(
            criteria.keywords || '',
            criteria.filters || {},
            start,
            count
          );
          break;
        default:
          const response = await fastify.linkedin.voyagerRequest(
            `/search/blended?keywords=${encodeURIComponent(criteria.keywords || '')}&start=${start}&count=${count}&origin=GLOBAL_SEARCH_HEADER`
          );
          results = response.data;
      }
      
      return { success: true, data: results };
    } catch (error) {
      logger.error('Failed to execute saved search:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });

  // Clear search cache
  fastify.delete('/cache', {
    schema: {
      tags: ['Search'],
      summary: 'Clear search cache',
    },
  }, async (request, reply) => {
    try {
      const db = getDb();
      db.prepare('DELETE FROM search_cache').run();
      
      return { success: true, message: 'Search cache cleared' };
    } catch (error) {
      logger.error('Failed to clear cache:', error);
      reply.code(500);
      return { success: false, message: error.message };
    }
  });
}
