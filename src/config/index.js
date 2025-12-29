/**
 * LinkedIn Automation Hub - Main Configuration
 * Centralized configuration management
 */

import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

export const config = {
  // Server
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    host: process.env.HOST || '0.0.0.0',
    env: process.env.NODE_ENV || 'development',
  },

  // JWT
  jwt: {
    secret: process.env.JWT_SECRET || 'default-secret-change-me',
    expiresIn: '7d',
  },

  // Database
  database: {
    path: process.env.DATABASE_PATH || path.join(__dirname, '../../data/linkedin-hub.db'),
  },

  // LinkedIn Credentials
  linkedin: {
    email: process.env.LINKEDIN_EMAIL,
    password: process.env.LINKEDIN_PASSWORD,
    cookies: {
      liAt: process.env.LINKEDIN_LI_AT,
      jsessionid: process.env.LINKEDIN_JSESSIONID,
    },
  },

  // Browser
  browser: {
    headless: process.env.HEADLESS !== 'false',
    timeout: parseInt(process.env.BROWSER_TIMEOUT || '30000', 10),
    slowMo: parseInt(process.env.SLOW_MO || '50', 10),
    userDataDir: path.join(__dirname, '../../browser-data'),
  },

  // Rate Limiting
  rateLimit: {
    max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
    timeWindow: parseInt(process.env.RATE_LIMIT_WINDOW || '60000', 10),
  },

  // Automation Limits
  automation: {
    dailyLimits: {
      connections: parseInt(process.env.AUTO_CONNECT_DAILY_LIMIT || '25', 10),
      messages: parseInt(process.env.AUTO_MESSAGE_DAILY_LIMIT || '50', 10),
      likes: parseInt(process.env.AUTO_LIKE_DAILY_LIMIT || '100', 10),
      profileViews: parseInt(process.env.AUTO_PROFILE_VIEW_DAILY_LIMIT || '50', 10),
    },
  },

  // Cron Schedules
  cron: {
    connectionRequests: process.env.CRON_CONNECTION_REQUESTS || '0 9 * * 1-5',
    profileViews: process.env.CRON_PROFILE_VIEWS || '0 10 * * *',
    postEngagement: process.env.CRON_POST_ENGAGEMENT || '0 */4 * * *',
    birthdayWishes: process.env.CRON_BIRTHDAY_WISHES || '0 8 * * *',
    feedScrape: process.env.CRON_FEED_SCRAPE || '0 */2 * * *',
    analyticsUpdate: process.env.CRON_ANALYTICS_UPDATE || '0 0 * * *',
  },

  // Proxy
  proxy: {
    host: process.env.PROXY_HOST,
    port: process.env.PROXY_PORT,
    username: process.env.PROXY_USERNAME,
    password: process.env.PROXY_PASSWORD,
    enabled: !!process.env.PROXY_HOST,
  },

  // Webhooks
  webhooks: {
    newConnection: process.env.WEBHOOK_NEW_CONNECTION,
    newMessage: process.env.WEBHOOK_NEW_MESSAGE,
    jobAlert: process.env.WEBHOOK_JOB_ALERT,
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || path.join(__dirname, '../../logs/app.log'),
  },

  // Features
  features: {
    autoConnect: process.env.ENABLE_AUTO_CONNECT === 'true',
    autoMessage: process.env.ENABLE_AUTO_MESSAGE === 'true',
    autoLike: process.env.ENABLE_AUTO_LIKE === 'true',
    autoProfileView: process.env.ENABLE_AUTO_PROFILE_VIEW === 'true',
    jobAlerts: process.env.ENABLE_JOB_ALERTS === 'true',
    birthdayWishes: process.env.ENABLE_BIRTHDAY_WISHES === 'true',
  },

  // Paths
  paths: {
    root: path.join(__dirname, '../..'),
    data: path.join(__dirname, '../../data'),
    logs: path.join(__dirname, '../../logs'),
    exports: process.env.EXPORT_PATH || path.join(__dirname, '../../exports'),
    cookies: path.join(__dirname, '../../cookies'),
    screenshots: path.join(__dirname, '../../screenshots'),
  },

  // LinkedIn URLs
  urls: {
    base: 'https://www.linkedin.com',
    login: 'https://www.linkedin.com/login',
    feed: 'https://www.linkedin.com/feed',
    myNetwork: 'https://www.linkedin.com/mynetwork',
    messaging: 'https://www.linkedin.com/messaging',
    notifications: 'https://www.linkedin.com/notifications',
    jobs: 'https://www.linkedin.com/jobs',
    profile: 'https://www.linkedin.com/in/',
    search: 'https://www.linkedin.com/search/results/',
    api: {
      voyager: 'https://www.linkedin.com/voyager/api',
    },
  },
};

export default config;
