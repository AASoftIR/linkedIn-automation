# API Reference

Complete API documentation for LinkedIn Automation API.

## Base URL

```
http://localhost:3000/api
```

## Authentication

All endpoints (except `/health` and `/auth/login`) require JWT authentication.

Include the JWT token in the `Authorization` header:

```
Authorization: Bearer YOUR_JWT_TOKEN
```

---

## Health Endpoints

### GET /health

Check API health status.

**Response:**
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "uptime": 3600,
    "version": "1.0.0",
    "environment": "production"
  }
}
```

### GET /health/db

Check database connection.

### GET /health/linkedin

Check LinkedIn connection status.

---

## Authentication Endpoints

### POST /auth/login

Login with email and password.

**Request Body:**
```json
{
  "email": "your@email.com",
  "password": "your_password"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "jwt_token_here",
    "expiresIn": "7d"
  }
}
```

### POST /auth/login/cookies

Login with LinkedIn cookies (recommended).

**Request Body:**
```json
{
  "liAt": "your_li_at_cookie",
  "jsessionId": "optional_jsessionid"
}
```

### GET /auth/status

Check authentication status.

**Response:**
```json
{
  "success": true,
  "data": {
    "isAuthenticated": true,
    "profileId": "john-doe",
    "authMethod": "cookies"
  }
}
```

### POST /auth/logout

Logout and clear session.

### GET /auth/cookies

Get current cookies (for backup).

---

## Profile Endpoints

### GET /profile

Get your LinkedIn profile.

**Response:**
```json
{
  "success": true,
  "data": {
    "profileId": "john-doe",
    "firstName": "John",
    "lastName": "Doe",
    "headline": "Software Engineer",
    "location": "San Francisco, CA",
    "connections": 500,
    "summary": "..."
  }
}
```

### GET /profile/:profileId

Get any profile by ID.

**Parameters:**
- `profileId` - LinkedIn profile ID or URL slug

### PUT /profile

Update your profile.

**Request Body:**
```json
{
  "headline": "New headline",
  "summary": "Updated summary"
}
```

### GET /profile/views

Get who viewed your profile.

**Query Parameters:**
- `days` - Number of days to look back (default: 90)

---

## Connections Endpoints

### GET /connections

List all connections.

**Query Parameters:**
- `start` - Pagination start (default: 0)
- `count` - Number of results (default: 50)
- `sortBy` - Sort field (default: "RECENTLY_ADDED")

### POST /connections/request

Send a connection request.

**Request Body:**
```json
{
  "profileId": "target-profile-id",
  "message": "Optional connection message"
}
```

### POST /connections/:id/accept

Accept a pending connection request.

### DELETE /connections/:id

Remove a connection.

### POST /connections/:id/withdraw

Withdraw a pending request.

### GET /connections/pending

Get pending connection requests.

### GET /connections/sent

Get sent connection requests.

### GET /connections/suggestions

Get connection suggestions.

---

## Messaging Endpoints

### GET /messaging/conversations

List all conversations.

**Query Parameters:**
- `start` - Pagination start
- `count` - Number of results

### GET /messaging/conversation/:id

Get messages in a conversation.

### POST /messaging/send

Send a message.

**Request Body:**
```json
{
  "profileId": "recipient-profile-id",
  "message": "Your message content"
}
```

### POST /messaging/send/bulk

Send bulk messages.

**Request Body:**
```json
{
  "profileIds": ["id1", "id2", "id3"],
  "message": "Message content",
  "delay": 5000
}
```

### GET /messaging/templates

Get message templates.

### POST /messaging/templates

Create a message template.

**Request Body:**
```json
{
  "name": "Follow-up",
  "type": "general",
  "content": "Hi {{firstName}}, great connecting with you!",
  "variables": ["firstName"]
}
```

### PUT /messaging/templates/:id

Update a template.

### DELETE /messaging/templates/:id

Delete a template.

---

## Posts Endpoints

### GET /posts/feed

Get feed posts.

**Query Parameters:**
- `count` - Number of posts (default: 20)

### POST /posts

Create a new post.

**Request Body:**
```json
{
  "content": "Post content here",
  "visibility": "PUBLIC"
}
```

### PUT /posts/:id

Update a post.

### DELETE /posts/:id

Delete a post.

### POST /posts/:id/like

Like a post.

### POST /posts/:id/unlike

Unlike a post.

### POST /posts/:id/comment

Comment on a post.

**Request Body:**
```json
{
  "text": "Your comment"
}
```

### GET /posts/:id/comments

Get comments on a post.

### POST /posts/:id/share

Share a post.

---

## Jobs Endpoints

### GET /jobs/search

Search for jobs.

**Query Parameters:**
- `keywords` - Search keywords
- `location` - Job location
- `remote` - Remote jobs only (boolean)
- `experience` - Experience level
- `start` - Pagination start
- `count` - Number of results

### GET /jobs/:id

Get job details.

### POST /jobs/:id/save

Save a job.

### DELETE /jobs/:id/save

Unsave a job.

### POST /jobs/:id/apply

Apply using Easy Apply.

### GET /jobs/saved

Get saved jobs.

### GET /jobs/applications

Get your job applications.

### PUT /jobs/applications/:id

Update application status.

**Request Body:**
```json
{
  "status": "interviewing",
  "notes": "Phone screen scheduled"
}
```

---

## Search Endpoints

### GET /search/people

Search for people.

**Query Parameters:**
- `keywords` - Search keywords
- `location` - Location filter
- `company` - Company filter
- `industry` - Industry filter
- `start` - Pagination start
- `count` - Number of results

### GET /search/companies

Search for companies.

### GET /search/jobs

Search for jobs.

### GET /search/content

Search for posts/content.

---

## Analytics Endpoints

### GET /analytics/dashboard

Get dashboard overview.

**Response:**
```json
{
  "success": true,
  "data": {
    "connections": 500,
    "profileViews": 150,
    "searchAppearances": 45,
    "postImpressions": 1200
  }
}
```

### GET /analytics/profile

Get detailed profile analytics.

### GET /analytics/posts

Get post analytics.

### GET /analytics/history

Get historical analytics data.

**Query Parameters:**
- `days` - Number of days (default: 30)

---

## Automation Endpoints

### GET /automation/cron

List all cron jobs and their status.

**Response:**
```json
{
  "success": true,
  "data": {
    "autoConnect": {
      "schedule": "0 9 * * 1-5",
      "enabled": true,
      "lastRun": "2024-01-15T09:00:00Z",
      "lastStatus": "success"
    }
  }
}
```

### POST /automation/cron/:job/enable

Enable a cron job.

### POST /automation/cron/:job/disable

Disable a cron job.

### POST /automation/cron/:job/run

Run a cron job manually.

### PUT /automation/cron/:job/schedule

Update cron schedule.

**Request Body:**
```json
{
  "schedule": "0 10 * * 1-5"
}
```

### GET /automation/targets

Get automation targets.

### POST /automation/targets

Add automation targets.

**Request Body:**
```json
{
  "type": "connect",
  "targetIds": ["profile1", "profile2"],
  "message": "Custom message"
}
```

### GET /automation/counters

Get daily action counters.

### GET /automation/limits

Get and set daily limits.

---

## Export Endpoints

### GET /export/connections

Export connections.

**Query Parameters:**
- `format` - json or csv (default: json)

### GET /export/messages

Export messages.

### GET /export/jobs

Export saved jobs.

### GET /export/activity

Export activity log.

### GET /export/backup

Create full backup.

### POST /export/restore

Restore from backup.

---

## Webhooks Endpoints

### GET /webhooks

List configured webhooks.

### POST /webhooks

Create a webhook.

**Request Body:**
```json
{
  "name": "New Connection Alert",
  "url": "https://your-server.com/webhook",
  "events": ["connection.received", "message.received"]
}
```

### PUT /webhooks/:id

Update a webhook.

### DELETE /webhooks/:id

Delete a webhook.

### POST /webhooks/:id/test

Send test webhook.

### POST /webhooks/:id/regenerate-secret

Regenerate webhook secret.

---

## Settings Endpoints

### GET /settings

Get all settings.

### GET /settings/:key

Get specific setting.

### PUT /settings/:key

Set a setting.

### PATCH /settings

Batch update settings.

### GET /settings/automation

Get automation settings.

### PUT /settings/automation

Update automation settings.

### POST /settings/reset

Reset to defaults.

---

## Error Responses

All errors follow this format:

```json
{
  "success": false,
  "message": "Error description",
  "code": "ERROR_CODE"
}
```

### Common Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `UNAUTHORIZED` | 401 | Invalid or missing token |
| `FORBIDDEN` | 403 | Not allowed |
| `NOT_FOUND` | 404 | Resource not found |
| `RATE_LIMITED` | 429 | Too many requests |
| `LINKEDIN_ERROR` | 500 | LinkedIn API error |
| `SERVER_ERROR` | 500 | Internal server error |

---

## Rate Limits

API rate limits:
- 100 requests per minute per IP
- Daily LinkedIn action limits configurable in settings

---

## Webhooks Events

Available webhook events:

| Event | Description |
|-------|-------------|
| `connection.received` | New connection request received |
| `connection.accepted` | Connection was accepted |
| `message.received` | New message received |
| `profile.viewed` | Your profile was viewed |
| `job.alert` | New job matching criteria |
| `post.engagement` | Engagement on your post |

Webhook payload format:

```json
{
  "event": "connection.received",
  "timestamp": "2024-01-15T10:30:00Z",
  "data": {
    // Event-specific data
  }
}
```

Verify webhook signature using `X-Webhook-Secret` header.
