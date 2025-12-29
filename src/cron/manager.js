/**
 * Cron Job Manager
 * Manages scheduled tasks for LinkedIn automation
 */

import cron from 'node-cron';
import { logger } from '../utils/logger.js';
import { getDb } from '../database/index.js';
import { sleep, randomDelay } from '../utils/helpers.js';

export class CronManager {
  constructor(linkedInClient, config) {
    this.client = linkedInClient;
    this.config = config;
    this.jobs = new Map();
    this.isRunning = false;
    this.dailyCounters = {
      connections: 0,
      messages: 0,
      likes: 0,
      profileViews: 0,
    };
    this.lastResetDate = new Date().toDateString();
  }

  /**
   * Initialize all cron jobs
   */
  async initialize() {
    logger.info('Initializing cron manager...');
    
    // Reset daily counters at midnight
    this.scheduleJob('dailyReset', '0 0 * * *', () => this.resetDailyCounters());
    
    // Auto connect job
    this.scheduleJob('autoConnect', this.config.cron?.autoConnect || '0 9 * * 1-5', 
      () => this.runAutoConnect());
    
    // Auto message job
    this.scheduleJob('autoMessage', this.config.cron?.autoMessage || '30 9 * * 1-5',
      () => this.runAutoMessage());
    
    // Profile view job
    this.scheduleJob('profileView', this.config.cron?.profileView || '0 10 * * 1-5',
      () => this.runProfileViews());
    
    // Analytics snapshot
    this.scheduleJob('analyticsSnapshot', this.config.cron?.analyticsSnapshot || '0 23 * * *',
      () => this.takeAnalyticsSnapshot());
    
    // Birthday wishes
    this.scheduleJob('birthdayWishes', this.config.cron?.birthdayWishes || '0 8 * * *',
      () => this.sendBirthdayWishes());
    
    // Job alerts check
    this.scheduleJob('jobAlerts', this.config.cron?.jobAlerts || '0 */4 * * *',
      () => this.checkJobAlerts());
    
    // Feed engagement
    this.scheduleJob('feedEngagement', this.config.cron?.feedEngagement || '0 12 * * 1-5',
      () => this.runFeedEngagement());
    
    // Cleanup old data
    this.scheduleJob('cleanup', this.config.cron?.cleanup || '0 3 * * 0',
      () => this.cleanupOldData());
    
    this.isRunning = true;
    logger.info('Cron manager initialized with jobs:', Array.from(this.jobs.keys()));
  }

  /**
   * Schedule a cron job
   */
  scheduleJob(name, schedule, handler) {
    if (this.jobs.has(name)) {
      this.jobs.get(name).stop();
    }

    const job = cron.schedule(schedule, async () => {
      logger.info(`Running cron job: ${name}`);
      try {
        await handler();
        this.logJobExecution(name, 'success');
      } catch (error) {
        logger.error(`Cron job ${name} failed:`, error);
        this.logJobExecution(name, 'failed', error.message);
      }
    }, {
      scheduled: true,
      timezone: this.config.timezone || 'UTC',
    });

    this.jobs.set(name, {
      schedule,
      job,
      handler,
      enabled: true,
      lastRun: null,
      lastStatus: null,
    });
  }

  /**
   * Log job execution to database
   */
  logJobExecution(jobName, status, error = null) {
    try {
      const db = getDb();
      db.prepare(`
        INSERT INTO cron_logs (job_name, status, error, executed_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      `).run(jobName, status, error);

      const jobData = this.jobs.get(jobName);
      if (jobData) {
        jobData.lastRun = new Date().toISOString();
        jobData.lastStatus = status;
      }
    } catch (e) {
      logger.error('Failed to log job execution:', e);
    }
  }

  /**
   * Reset daily counters
   */
  resetDailyCounters() {
    this.dailyCounters = {
      connections: 0,
      messages: 0,
      likes: 0,
      profileViews: 0,
    };
    this.lastResetDate = new Date().toDateString();
    logger.info('Daily counters reset');
  }

  /**
   * Check if counter reset is needed
   */
  checkCounterReset() {
    if (new Date().toDateString() !== this.lastResetDate) {
      this.resetDailyCounters();
    }
  }

  /**
   * Get setting value from database
   */
  async getSetting(key, defaultValue = null) {
    try {
      const db = getDb();
      const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
      if (row) {
        try {
          return JSON.parse(row.value);
        } catch {
          return row.value;
        }
      }
      return defaultValue;
    } catch {
      return defaultValue;
    }
  }

  /**
   * Auto connect with target profiles
   */
  async runAutoConnect() {
    const enabled = await this.getSetting('auto_connect_enabled', false);
    if (!enabled) {
      logger.info('Auto connect is disabled');
      return;
    }

    this.checkCounterReset();
    const dailyLimit = await this.getSetting('auto_connect_daily_limit', 25);
    
    if (this.dailyCounters.connections >= dailyLimit) {
      logger.info('Daily connection limit reached');
      return;
    }

    try {
      const db = getDb();
      
      // Get pending targets
      const targets = db.prepare(`
        SELECT * FROM automation_targets 
        WHERE type = 'connect' AND status = 'pending'
        LIMIT ?
      `).all(dailyLimit - this.dailyCounters.connections);

      for (const target of targets) {
        if (this.dailyCounters.connections >= dailyLimit) break;

        try {
          await sleep(randomDelay(3000, 8000));
          
          const result = await this.client.sendConnectionRequest(
            target.target_id,
            target.custom_message
          );

          if (result.success) {
            db.prepare(`
              UPDATE automation_targets 
              SET status = 'completed', completed_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `).run(target.id);
            
            this.dailyCounters.connections++;
            logger.info(`Connection request sent to ${target.target_id}`);
          } else {
            db.prepare(`
              UPDATE automation_targets 
              SET status = 'failed', error = ?
              WHERE id = ?
            `).run(result.error || 'Unknown error', target.id);
          }
        } catch (error) {
          logger.error(`Failed to send connection to ${target.target_id}:`, error);
        }
      }

      logger.info(`Auto connect completed. Sent ${this.dailyCounters.connections} requests today.`);
    } catch (error) {
      logger.error('Auto connect job failed:', error);
      throw error;
    }
  }

  /**
   * Auto message contacts
   */
  async runAutoMessage() {
    const enabled = await this.getSetting('auto_message_enabled', false);
    if (!enabled) {
      logger.info('Auto message is disabled');
      return;
    }

    this.checkCounterReset();
    const dailyLimit = await this.getSetting('auto_message_daily_limit', 50);
    
    if (this.dailyCounters.messages >= dailyLimit) {
      logger.info('Daily message limit reached');
      return;
    }

    try {
      const db = getDb();
      
      // Get pending message targets
      const targets = db.prepare(`
        SELECT * FROM automation_targets 
        WHERE type = 'message' AND status = 'pending'
        LIMIT ?
      `).all(dailyLimit - this.dailyCounters.messages);

      for (const target of targets) {
        if (this.dailyCounters.messages >= dailyLimit) break;

        try {
          await sleep(randomDelay(5000, 15000));
          
          let message = target.custom_message;
          
          // Use template if specified
          if (target.template_id) {
            const template = db.prepare('SELECT * FROM message_templates WHERE id = ?').get(target.template_id);
            if (template) {
              message = template.content;
            }
          }

          const result = await this.client.sendMessage(target.target_id, message);

          if (result.success) {
            db.prepare(`
              UPDATE automation_targets 
              SET status = 'completed', completed_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `).run(target.id);
            
            this.dailyCounters.messages++;
            logger.info(`Message sent to ${target.target_id}`);
          } else {
            db.prepare(`
              UPDATE automation_targets 
              SET status = 'failed', error = ?
              WHERE id = ?
            `).run(result.error || 'Unknown error', target.id);
          }
        } catch (error) {
          logger.error(`Failed to send message to ${target.target_id}:`, error);
        }
      }

      logger.info(`Auto message completed. Sent ${this.dailyCounters.messages} messages today.`);
    } catch (error) {
      logger.error('Auto message job failed:', error);
      throw error;
    }
  }

  /**
   * Auto view profiles
   */
  async runProfileViews() {
    const enabled = await this.getSetting('auto_profile_view_enabled', true);
    if (!enabled) {
      logger.info('Auto profile view is disabled');
      return;
    }

    this.checkCounterReset();
    const dailyLimit = await this.getSetting('auto_profile_view_daily_limit', 50);
    
    if (this.dailyCounters.profileViews >= dailyLimit) {
      logger.info('Daily profile view limit reached');
      return;
    }

    try {
      const db = getDb();
      
      // Get profile view targets
      const targets = db.prepare(`
        SELECT * FROM automation_targets 
        WHERE type = 'view' AND status = 'pending'
        LIMIT ?
      `).all(dailyLimit - this.dailyCounters.profileViews);

      for (const target of targets) {
        if (this.dailyCounters.profileViews >= dailyLimit) break;

        try {
          await sleep(randomDelay(2000, 5000));
          
          const result = await this.client.getProfile(target.target_id);

          if (result.success) {
            db.prepare(`
              UPDATE automation_targets 
              SET status = 'completed', completed_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `).run(target.id);
            
            this.dailyCounters.profileViews++;
            logger.info(`Viewed profile: ${target.target_id}`);
          }
        } catch (error) {
          logger.error(`Failed to view profile ${target.target_id}:`, error);
        }
      }

      logger.info(`Profile views completed. Viewed ${this.dailyCounters.profileViews} profiles today.`);
    } catch (error) {
      logger.error('Profile view job failed:', error);
      throw error;
    }
  }

  /**
   * Take analytics snapshot
   */
  async takeAnalyticsSnapshot() {
    try {
      const analytics = await this.client.getAnalytics();
      
      if (analytics.success) {
        const db = getDb();
        db.prepare(`
          INSERT INTO analytics_snapshots (
            connections_count, profile_views, post_impressions, search_appearances, data
          ) VALUES (?, ?, ?, ?, ?)
        `).run(
          analytics.data.connectionsCount || 0,
          analytics.data.profileViews || 0,
          analytics.data.postImpressions || 0,
          analytics.data.searchAppearances || 0,
          JSON.stringify(analytics.data)
        );
        
        logger.info('Analytics snapshot saved');
      }
    } catch (error) {
      logger.error('Failed to take analytics snapshot:', error);
      throw error;
    }
  }

  /**
   * Send birthday wishes to connections
   */
  async sendBirthdayWishes() {
    const enabled = await this.getSetting('birthday_wishes_enabled', true);
    if (!enabled) {
      logger.info('Birthday wishes are disabled');
      return;
    }

    try {
      const db = getDb();
      
      // Get birthday template
      const template = db.prepare(`
        SELECT * FROM message_templates 
        WHERE type = 'birthday' AND is_active = 1
        ORDER BY created_at DESC LIMIT 1
      `).get();

      const birthdayMessage = template?.content || 
        'Happy birthday! 🎂 Wishing you a wonderful day filled with joy and success!';

      // Get birthdays from LinkedIn
      const birthdays = await this.client.getTodayBirthdays();
      
      if (birthdays.success && birthdays.data.length > 0) {
        for (const person of birthdays.data) {
          try {
            await sleep(randomDelay(10000, 30000));
            await this.client.sendMessage(person.profileId, birthdayMessage);
            
            db.prepare(`
              INSERT INTO activity_log (type, target_id, description, metadata)
              VALUES ('birthday_wish', ?, 'Sent birthday wish', ?)
            `).run(person.profileId, JSON.stringify(person));
            
            logger.info(`Birthday wish sent to ${person.name}`);
          } catch (error) {
            logger.error(`Failed to send birthday wish to ${person.name}:`, error);
          }
        }
      }
    } catch (error) {
      logger.error('Birthday wishes job failed:', error);
      throw error;
    }
  }

  /**
   * Check job alerts
   */
  async checkJobAlerts() {
    const enabled = await this.getSetting('job_alerts_enabled', true);
    if (!enabled) {
      logger.info('Job alerts are disabled');
      return;
    }

    try {
      const db = getDb();
      
      // Get saved job searches
      const savedSearches = db.prepare(`
        SELECT * FROM settings WHERE key LIKE 'job_alert_%'
      `).all();

      for (const search of savedSearches) {
        try {
          const searchParams = JSON.parse(search.value);
          const jobs = await this.client.searchJobs(searchParams);
          
          if (jobs.success && jobs.data.length > 0) {
            // Store new jobs
            const stmt = db.prepare(`
              INSERT OR IGNORE INTO jobs (job_id, title, company, location, posted_at, url, metadata)
              VALUES (?, ?, ?, ?, ?, ?, ?)
            `);

            for (const job of jobs.data) {
              stmt.run(
                job.id,
                job.title,
                job.company,
                job.location,
                job.postedAt,
                job.url,
                JSON.stringify(job)
              );
            }
            
            // Trigger webhook if configured
            await this.triggerWebhook('job_alert', {
              search: searchParams,
              newJobs: jobs.data.length,
              jobs: jobs.data,
            });
          }
        } catch (error) {
          logger.error('Failed to check job alert:', error);
        }
      }
    } catch (error) {
      logger.error('Job alerts job failed:', error);
      throw error;
    }
  }

  /**
   * Engage with feed posts
   */
  async runFeedEngagement() {
    const enabled = await this.getSetting('auto_like_enabled', true);
    if (!enabled) {
      logger.info('Auto like is disabled');
      return;
    }

    this.checkCounterReset();
    const dailyLimit = await this.getSetting('auto_like_daily_limit', 100);
    
    if (this.dailyCounters.likes >= dailyLimit) {
      logger.info('Daily like limit reached');
      return;
    }

    try {
      const feed = await this.client.getFeed(20);
      
      if (feed.success) {
        for (const post of feed.data) {
          if (this.dailyCounters.likes >= dailyLimit) break;
          
          // Skip already liked posts
          if (post.liked) continue;

          try {
            await sleep(randomDelay(2000, 5000));
            await this.client.likePost(post.id);
            this.dailyCounters.likes++;
            logger.info(`Liked post ${post.id}`);
          } catch (error) {
            logger.error(`Failed to like post ${post.id}:`, error);
          }
        }
      }

      logger.info(`Feed engagement completed. ${this.dailyCounters.likes} likes today.`);
    } catch (error) {
      logger.error('Feed engagement job failed:', error);
      throw error;
    }
  }

  /**
   * Cleanup old data
   */
  async cleanupOldData() {
    try {
      const db = getDb();
      const retentionDays = await this.getSetting('data_retention_days', 90);
      
      // Clean old activity logs
      db.prepare(`
        DELETE FROM activity_log 
        WHERE created_at < datetime('now', '-' || ? || ' days')
      `).run(retentionDays);

      // Clean old cron logs
      db.prepare(`
        DELETE FROM cron_logs 
        WHERE executed_at < datetime('now', '-30 days')
      `).run();

      // Clean completed automation targets
      db.prepare(`
        DELETE FROM automation_targets 
        WHERE status IN ('completed', 'failed') 
        AND completed_at < datetime('now', '-7 days')
      `).run();

      logger.info('Old data cleaned up');
    } catch (error) {
      logger.error('Cleanup job failed:', error);
      throw error;
    }
  }

  /**
   * Trigger webhook
   */
  async triggerWebhook(eventType, data) {
    try {
      const db = getDb();
      const webhooks = db.prepare(`
        SELECT * FROM webhooks 
        WHERE events LIKE ? AND is_active = 1
      `).all(`%${eventType}%`);

      for (const webhook of webhooks) {
        try {
          const response = await fetch(webhook.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Webhook-Secret': webhook.secret,
              'X-Event-Type': eventType,
            },
            body: JSON.stringify({
              event: eventType,
              timestamp: new Date().toISOString(),
              data,
            }),
          });

          logger.info(`Webhook triggered: ${webhook.name} - ${response.status}`);
        } catch (error) {
          logger.error(`Webhook ${webhook.name} failed:`, error);
        }
      }
    } catch (error) {
      logger.error('Failed to trigger webhooks:', error);
    }
  }

  /**
   * Enable a specific job
   */
  enableJob(name) {
    const jobData = this.jobs.get(name);
    if (jobData) {
      jobData.job.start();
      jobData.enabled = true;
      logger.info(`Job ${name} enabled`);
      return true;
    }
    return false;
  }

  /**
   * Disable a specific job
   */
  disableJob(name) {
    const jobData = this.jobs.get(name);
    if (jobData) {
      jobData.job.stop();
      jobData.enabled = false;
      logger.info(`Job ${name} disabled`);
      return true;
    }
    return false;
  }

  /**
   * Run a job manually
   */
  async runJob(name) {
    const jobData = this.jobs.get(name);
    if (jobData) {
      logger.info(`Manually running job: ${name}`);
      await jobData.handler();
      return true;
    }
    return false;
  }

  /**
   * Update job schedule
   */
  updateSchedule(name, schedule) {
    const jobData = this.jobs.get(name);
    if (jobData && cron.validate(schedule)) {
      jobData.job.stop();
      this.scheduleJob(name, schedule, jobData.handler);
      logger.info(`Job ${name} schedule updated to ${schedule}`);
      return true;
    }
    return false;
  }

  /**
   * Get status of all jobs
   */
  getStatus() {
    const status = {};
    for (const [name, data] of this.jobs) {
      status[name] = {
        schedule: data.schedule,
        enabled: data.enabled,
        lastRun: data.lastRun,
        lastStatus: data.lastStatus,
      };
    }
    return status;
  }

  /**
   * Get daily counters
   */
  getCounters() {
    return { ...this.dailyCounters };
  }

  /**
   * Stop all jobs
   */
  stop() {
    for (const [name, data] of this.jobs) {
      data.job.stop();
      logger.info(`Job ${name} stopped`);
    }
    this.isRunning = false;
    logger.info('Cron manager stopped');
  }

  /**
   * Start all jobs
   */
  start() {
    for (const [name, data] of this.jobs) {
      if (data.enabled) {
        data.job.start();
        logger.info(`Job ${name} started`);
      }
    }
    this.isRunning = true;
    logger.info('Cron manager started');
  }
}
