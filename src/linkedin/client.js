/**
 * LinkedIn Client - Core Browser Automation
 * Uses Playwright for robust browser automation
 */

import { chromium } from 'playwright';
import fs from 'fs/promises';
import path from 'path';
import { logger } from '../utils/logger.js';
import { delay, randomDelay } from '../utils/helpers.js';

export class LinkedInClient {
  constructor(config) {
    this.config = config;
    this.browser = null;
    this.context = null;
    this.page = null;
    this.isLoggedIn = false;
    this.cookies = [];
    this.csrfToken = null;
  }

  /**
   * Initialize browser instance
   */
  async init() {
    try {
      const launchOptions = {
        headless: this.config.browser.headless,
        slowMo: this.config.browser.slowMo,
      };

      // Add proxy if configured
      if (this.config.proxy.enabled) {
        launchOptions.proxy = {
          server: `${this.config.proxy.host}:${this.config.proxy.port}`,
          username: this.config.proxy.username,
          password: this.config.proxy.password,
        };
      }

      this.browser = await chromium.launch(launchOptions);
      
      // Create context with persistent cookies
      this.context = await this.browser.newContext({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport: { width: 1920, height: 1080 },
        locale: 'en-US',
      });

      this.page = await this.context.newPage();

      // Set default timeout
      this.page.setDefaultTimeout(this.config.browser.timeout);

      logger.info('Browser initialized successfully');
      return true;
    } catch (error) {
      logger.error('Failed to initialize browser:', error);
      throw error;
    }
  }

  /**
   * Login with email/password
   */
  async loginWithCredentials(email, password) {
    try {
      if (!this.page) await this.init();

      await this.page.goto(this.config.urls.login);
      await delay(2000);

      // Fill login form
      await this.page.fill('#username', email);
      await this.page.fill('#password', password);
      
      // Click sign in
      await this.page.click('button[type="submit"]');
      
      // Wait for navigation
      await this.page.waitForURL('**/feed/**', { timeout: 30000 });
      
      // Save cookies
      this.cookies = await this.context.cookies();
      await this.saveCookies();
      
      // Extract CSRF token
      await this.extractCsrfToken();
      
      this.isLoggedIn = true;
      logger.info('Successfully logged in with credentials');
      
      return { success: true };
    } catch (error) {
      logger.error('Login failed:', error);
      throw error;
    }
  }

  /**
   * Login with cookies (li_at and JSESSIONID)
   */
  async loginWithCookies(liAt, jsessionid) {
    try {
      if (!this.page) await this.init();

      const cookies = [
        {
          name: 'li_at',
          value: liAt,
          domain: '.linkedin.com',
          path: '/',
          httpOnly: true,
          secure: true,
        },
        {
          name: 'JSESSIONID',
          value: jsessionid.startsWith('"') ? jsessionid : `"${jsessionid}"`,
          domain: '.linkedin.com',
          path: '/',
          httpOnly: false,
          secure: true,
        },
      ];

      await this.context.addCookies(cookies);
      
      // Navigate to feed to verify login
      await this.page.goto(this.config.urls.feed);
      await delay(3000);

      // Check if logged in
      const isLoginPage = await this.page.url().includes('/login');
      if (isLoginPage) {
        throw new Error('Cookie authentication failed - redirected to login');
      }

      // Get all cookies
      this.cookies = await this.context.cookies();
      await this.saveCookies();
      
      // Extract CSRF token
      await this.extractCsrfToken();
      
      this.isLoggedIn = true;
      logger.info('Successfully logged in with cookies');
      
      return { success: true };
    } catch (error) {
      logger.error('Cookie login failed:', error);
      throw error;
    }
  }

  /**
   * Auto-login using saved cookies or environment config
   */
  async autoLogin() {
    try {
      // Try loading saved cookies first
      const savedCookies = await this.loadCookies();
      if (savedCookies && savedCookies.length > 0) {
        const liAt = savedCookies.find(c => c.name === 'li_at');
        const jsessionid = savedCookies.find(c => c.name === 'JSESSIONID');
        
        if (liAt && jsessionid) {
          try {
            await this.loginWithCookies(liAt.value, jsessionid.value);
            return { success: true, method: 'saved_cookies' };
          } catch (e) {
            logger.warn('Saved cookies expired, trying alternative methods');
          }
        }
      }

      // Try environment cookies
      if (this.config.linkedin.cookies.liAt && this.config.linkedin.cookies.jsessionid) {
        try {
          await this.loginWithCookies(
            this.config.linkedin.cookies.liAt,
            this.config.linkedin.cookies.jsessionid
          );
          return { success: true, method: 'env_cookies' };
        } catch (e) {
          logger.warn('Environment cookies failed, trying credentials');
        }
      }

      // Try email/password
      if (this.config.linkedin.email && this.config.linkedin.password) {
        await this.loginWithCredentials(
          this.config.linkedin.email,
          this.config.linkedin.password
        );
        return { success: true, method: 'credentials' };
      }

      throw new Error('No valid authentication method available');
    } catch (error) {
      logger.error('Auto-login failed:', error);
      throw error;
    }
  }

  /**
   * Extract CSRF token from cookies
   */
  async extractCsrfToken() {
    const jsessionid = this.cookies.find(c => c.name === 'JSESSIONID');
    if (jsessionid) {
      this.csrfToken = jsessionid.value.replace(/"/g, '');
    }
  }

  /**
   * Save cookies to file
   */
  async saveCookies() {
    try {
      const cookiesPath = path.join(this.config.paths.cookies, 'linkedin.cookies.json');
      await fs.mkdir(this.config.paths.cookies, { recursive: true });
      await fs.writeFile(cookiesPath, JSON.stringify(this.cookies, null, 2));
      logger.info('Cookies saved');
    } catch (error) {
      logger.error('Failed to save cookies:', error);
    }
  }

  /**
   * Load cookies from file
   */
  async loadCookies() {
    try {
      const cookiesPath = path.join(this.config.paths.cookies, 'linkedin.cookies.json');
      const data = await fs.readFile(cookiesPath, 'utf-8');
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  /**
   * Make Voyager API request (LinkedIn's internal API)
   */
  async voyagerRequest(endpoint, options = {}) {
    const url = `${this.config.urls.api.voyager}${endpoint}`;
    
    const headers = {
      'csrf-token': this.csrfToken,
      'x-li-lang': 'en_US',
      'x-li-page-instance': 'urn:li:page:feed_index;' + Math.random().toString(36).substr(2, 9),
      'x-restli-protocol-version': '2.0.0',
      ...options.headers,
    };

    const response = await this.page.evaluate(async ({ url, headers, method, body }) => {
      const res = await fetch(url, {
        method: method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: body ? JSON.stringify(body) : undefined,
        credentials: 'include',
      });
      
      const text = await res.text();
      try {
        return { status: res.status, data: JSON.parse(text) };
      } catch {
        return { status: res.status, data: text };
      }
    }, { url, headers, method: options.method, body: options.body });

    return response;
  }

  /**
   * Get own profile data
   */
  async getMyProfile() {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest('/identity/profiles/me');
    return response.data;
  }

  /**
   * Get profile by public identifier
   */
  async getProfile(publicIdentifier) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(`/identity/profiles/${publicIdentifier}`);
    return response.data;
  }

  /**
   * Get profile view stats
   */
  async getProfileViews() {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest('/identity/wvmpCards');
    return response.data;
  }

  /**
   * Get connections list
   */
  async getConnections(start = 0, count = 40) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/relationships/connections?start=${start}&count=${count}&sortType=RECENTLY_ADDED`
    );
    return response.data;
  }

  /**
   * Get pending connection requests
   */
  async getPendingInvitations(start = 0, count = 100) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/relationships/invitationViews?invitationType=RECEIVED&start=${start}&count=${count}`
    );
    return response.data;
  }

  /**
   * Send connection request
   */
  async sendConnectionRequest(profileId, message = '') {
    await this.ensureLoggedIn();
    
    const body = {
      inviteeProfileUrn: `urn:li:fsd_profile:${profileId}`,
      customMessage: message || undefined,
    };

    const response = await this.voyagerRequest('/relationships/invitations', {
      method: 'POST',
      body,
    });
    
    return response;
  }

  /**
   * Accept connection request
   */
  async acceptConnectionRequest(invitationId) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/relationships/invitations/${invitationId}?action=accept`,
      { method: 'POST' }
    );
    
    return response;
  }

  /**
   * Ignore/reject connection request
   */
  async rejectConnectionRequest(invitationId) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/relationships/invitations/${invitationId}?action=ignore`,
      { method: 'POST' }
    );
    
    return response;
  }

  /**
   * Remove connection
   */
  async removeConnection(profileId) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/relationships/connections/urn:li:fsd_profile:${profileId}`,
      { method: 'DELETE' }
    );
    
    return response;
  }

  /**
   * Get conversations
   */
  async getConversations(start = 0, count = 20) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/messaging/conversations?start=${start}&count=${count}`
    );
    return response.data;
  }

  /**
   * Get messages in a conversation
   */
  async getMessages(conversationId, start = 0, count = 20) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/messaging/conversations/${conversationId}/events?start=${start}&count=${count}`
    );
    return response.data;
  }

  /**
   * Send message
   */
  async sendMessage(conversationId, messageBody) {
    await this.ensureLoggedIn();
    
    const body = {
      eventCreate: {
        value: {
          'com.linkedin.voyager.messaging.create.MessageCreate': {
            body: messageBody,
            attachments: [],
            attributedBody: {
              text: messageBody,
              attributes: [],
            },
          },
        },
      },
    };

    const response = await this.voyagerRequest(
      `/messaging/conversations/${conversationId}/events`,
      { method: 'POST', body }
    );
    
    return response;
  }

  /**
   * Send InMail to new person
   */
  async sendNewMessage(profileId, subject, messageBody) {
    await this.ensureLoggedIn();
    
    const body = {
      recipients: [`urn:li:fsd_profile:${profileId}`],
      subject: subject,
      body: messageBody,
    };

    const response = await this.voyagerRequest('/messaging/conversations', {
      method: 'POST',
      body,
    });
    
    return response;
  }

  /**
   * Get feed posts
   */
  async getFeed(start = 0, count = 10) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/feed/updates?start=${start}&count=${count}&q=contextQuery`
    );
    return response.data;
  }

  /**
   * Create a post
   */
  async createPost(text, visibility = 'PUBLIC') {
    await this.ensureLoggedIn();
    
    const body = {
      author: `urn:li:member:${await this.getMyMemberId()}`,
      lifecycleState: 'PUBLISHED',
      specificContent: {
        'com.linkedin.ugc.ShareContent': {
          shareCommentary: {
            text: text,
          },
          shareMediaCategory: 'NONE',
        },
      },
      visibility: {
        'com.linkedin.ugc.MemberNetworkVisibility': visibility,
      },
    };

    // Use UGC Posts API
    const response = await this.page.evaluate(async ({ body, csrfToken }) => {
      const res = await fetch('https://www.linkedin.com/voyager/api/contentcreation/normShares', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'csrf-token': csrfToken,
          'x-restli-protocol-version': '2.0.0',
        },
        body: JSON.stringify({
          content: {
            'com.linkedin.voyager.feed.render.content.TextContent': {
              text: text,
            },
          },
          visibility: 'PUBLIC',
        }),
        credentials: 'include',
      });
      return { status: res.status, data: await res.text() };
    }, { body, csrfToken: this.csrfToken });

    return response;
  }

  /**
   * Like a post
   */
  async likePost(activityUrn) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/reactions?action=reactOnReactionSummary`,
      {
        method: 'POST',
        body: {
          reactionSummaryUrn: activityUrn,
          reactionType: 'LIKE',
        },
      }
    );
    
    return response;
  }

  /**
   * Comment on a post
   */
  async commentOnPost(activityUrn, comment) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest('/feed/comments', {
      method: 'POST',
      body: {
        activityUrn: activityUrn,
        comment: {
          values: [{
            value: {
              'com.linkedin.voyager.feed.shared.Comment': {
                text: comment,
              },
            },
          }],
        },
      },
    });
    
    return response;
  }

  /**
   * Search people
   */
  async searchPeople(keywords, filters = {}, start = 0, count = 10) {
    await this.ensureLoggedIn();
    
    let queryParams = `keywords=${encodeURIComponent(keywords)}&start=${start}&count=${count}&origin=GLOBAL_SEARCH_HEADER`;
    
    if (filters.connectionOf) {
      queryParams += `&connectionOf=${filters.connectionOf}`;
    }
    if (filters.network) {
      queryParams += `&network=${filters.network}`; // F = 1st, S = 2nd, O = 3rd+
    }
    if (filters.geoUrn) {
      queryParams += `&geoUrn=${filters.geoUrn}`;
    }
    if (filters.currentCompany) {
      queryParams += `&currentCompany=${filters.currentCompany}`;
    }
    if (filters.industryUrn) {
      queryParams += `&industryUrn=${filters.industryUrn}`;
    }

    const response = await this.voyagerRequest(`/search/blended?${queryParams}`);
    return response.data;
  }

  /**
   * Search jobs
   */
  async searchJobs(keywords, filters = {}, start = 0, count = 25) {
    await this.ensureLoggedIn();
    
    let queryParams = `keywords=${encodeURIComponent(keywords)}&start=${start}&count=${count}`;
    
    if (filters.location) {
      queryParams += `&locationId=${filters.location}`;
    }
    if (filters.datePosted) {
      queryParams += `&f_TPR=${filters.datePosted}`; // r86400 = past 24h, r604800 = past week
    }
    if (filters.experienceLevel) {
      queryParams += `&f_E=${filters.experienceLevel}`;
    }
    if (filters.jobType) {
      queryParams += `&f_JT=${filters.jobType}`; // F = Full-time, P = Part-time, C = Contract
    }
    if (filters.remote) {
      queryParams += `&f_WT=${filters.remote}`; // 1 = On-site, 2 = Remote, 3 = Hybrid
    }

    const response = await this.voyagerRequest(`/jobs/jobPostings?${queryParams}`);
    return response.data;
  }

  /**
   * Get job details
   */
  async getJobDetails(jobId) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(`/jobs/jobPostings/${jobId}`);
    return response.data;
  }

  /**
   * Save a job
   */
  async saveJob(jobId) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest('/jobs/savedJobs', {
      method: 'POST',
      body: {
        jobPosting: `urn:li:fsd_jobPosting:${jobId}`,
      },
    });
    
    return response;
  }

  /**
   * Get saved jobs
   */
  async getSavedJobs(start = 0, count = 20) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(`/jobs/savedJobs?start=${start}&count=${count}`);
    return response.data;
  }

  /**
   * Get notifications
   */
  async getNotifications(start = 0, count = 20) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/notifications?start=${start}&count=${count}`
    );
    return response.data;
  }

  /**
   * Get network info
   */
  async getNetworkInfo() {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest('/relationships/networkSizes');
    return response.data;
  }

  /**
   * Get company details
   */
  async getCompany(companyId) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(`/organization/companies/${companyId}`);
    return response.data;
  }

  /**
   * Follow a company
   */
  async followCompany(companyId) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest('/organization/followedCompanies', {
      method: 'POST',
      body: {
        companyUrn: `urn:li:fsd_company:${companyId}`,
      },
    });
    
    return response;
  }

  /**
   * Get people you may know suggestions
   */
  async getPeopleYouMayKnow(start = 0, count = 10) {
    await this.ensureLoggedIn();
    
    const response = await this.voyagerRequest(
      `/relationships/peopleYouMayKnow?start=${start}&count=${count}`
    );
    return response.data;
  }

  /**
   * View a profile (for triggering profile view)
   */
  async viewProfile(publicIdentifier) {
    await this.ensureLoggedIn();
    
    await this.page.goto(`${this.config.urls.profile}${publicIdentifier}`);
    await randomDelay(3000, 6000);
    
    return { success: true };
  }

  /**
   * Get analytics/insights
   */
  async getAnalytics() {
    await this.ensureLoggedIn();
    
    const [profileViews, searchAppearances, postImpressions] = await Promise.all([
      this.voyagerRequest('/identity/wvmpCards'),
      this.voyagerRequest('/identity/searchAppearances'),
      this.voyagerRequest('/identity/postAnalytics'),
    ]);

    return {
      profileViews: profileViews.data,
      searchAppearances: searchAppearances.data,
      postImpressions: postImpressions.data,
    };
  }

  /**
   * Get my member ID
   */
  async getMyMemberId() {
    const profile = await this.getMyProfile();
    return profile?.miniProfile?.entityUrn?.split(':')?.pop();
  }

  /**
   * Ensure logged in before making requests
   */
  async ensureLoggedIn() {
    if (!this.isLoggedIn) {
      await this.autoLogin();
    }
  }

  /**
   * Take screenshot (for debugging)
   */
  async screenshot(name) {
    if (this.page) {
      const screenshotPath = path.join(this.config.paths.screenshots, `${name}-${Date.now()}.png`);
      await fs.mkdir(this.config.paths.screenshots, { recursive: true });
      await this.page.screenshot({ path: screenshotPath, fullPage: true });
      logger.info(`Screenshot saved: ${screenshotPath}`);
      return screenshotPath;
    }
  }

  /**
   * Close browser
   */
  async close() {
    try {
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
        this.context = null;
        this.page = null;
        this.isLoggedIn = false;
        logger.info('Browser closed');
      }
    } catch (error) {
      logger.error('Error closing browser:', error);
    }
  }

  /**
   * Get current status
   */
  getStatus() {
    return {
      initialized: !!this.browser,
      loggedIn: this.isLoggedIn,
      hasCsrfToken: !!this.csrfToken,
    };
  }
}

export default LinkedInClient;
