# Configuration Guide

Complete configuration reference for LinkedIn Automation API.

## Environment Variables

All configuration is done through environment variables in the `.env` file.

### Server Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `HOST` | `0.0.0.0` | Server host |
| `NODE_ENV` | `development` | Environment (development/production) |
| `LOG_LEVEL` | `info` | Logging level (error/warn/info/debug) |

### JWT Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `JWT_SECRET` | (required) | Secret key for JWT tokens |
| `JWT_EXPIRES_IN` | `7d` | Token expiration time |

Generate a secure secret:
```bash
openssl rand -base64 32
```

### LinkedIn Authentication

#### Cookie Method (Recommended)

| Variable | Default | Description |
|----------|---------|-------------|
| `LINKEDIN_LI_AT` | - | li_at cookie value |
| `LINKEDIN_JSESSIONID` | - | JSESSIONID cookie value |

#### Credential Method

| Variable | Default | Description |
|----------|---------|-------------|
| `LINKEDIN_EMAIL` | - | LinkedIn email |
| `LINKEDIN_PASSWORD` | - | LinkedIn password |

### Browser Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `BROWSER_HEADLESS` | `true` | Run browser without GUI |
| `BROWSER_SLOW_MO` | `50` | Slow down operations (ms) |
| `BROWSER_TIMEOUT` | `30000` | Default timeout (ms) |
| `BROWSER_USER_AGENT` | auto | Custom user agent |

### Rate Limits

| Variable | Default | Description |
|----------|---------|-------------|
| `RATE_LIMIT_MAX` | `100` | Max requests per window |
| `RATE_LIMIT_WINDOW` | `60000` | Time window (ms) |
| `CONNECTION_DAILY_LIMIT` | `25` | Max connection requests/day |
| `MESSAGE_DAILY_LIMIT` | `50` | Max messages/day |
| `LIKE_DAILY_LIMIT` | `100` | Max likes/day |
| `PROFILE_VIEW_DAILY_LIMIT` | `50` | Max profile views/day |

### Cron Schedules

All schedules use cron syntax. Times are in UTC by default.

| Variable | Default | Description |
|----------|---------|-------------|
| `CRON_AUTO_CONNECT` | `0 9 * * 1-5` | Auto connect (weekdays 9am) |
| `CRON_AUTO_MESSAGE` | `30 9 * * 1-5` | Auto message (weekdays 9:30am) |
| `CRON_PROFILE_VIEW` | `0 10 * * 1-5` | Profile views (weekdays 10am) |
| `CRON_ANALYTICS` | `0 23 * * *` | Analytics snapshot (11pm daily) |
| `CRON_BIRTHDAY_WISHES` | `0 8 * * *` | Birthday wishes (8am daily) |
| `CRON_JOB_ALERTS` | `0 */4 * * *` | Job alerts (every 4 hours) |
| `CRON_FEED_ENGAGEMENT` | `0 12 * * 1-5` | Feed engagement (noon weekdays) |
| `CRON_CLEANUP` | `0 3 * * 0` | Data cleanup (3am Sunday) |
| `TIMEZONE` | `UTC` | Timezone for cron jobs |

### Automation Settings

| Variable | Default | Description |
|----------|---------|-------------|
| `AUTOMATION_ENABLED` | `true` | Enable automation features |
| `MIN_DELAY` | `2000` | Minimum delay between actions (ms) |
| `MAX_DELAY` | `5000` | Maximum delay between actions (ms) |

### Database

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_PATH` | `./data/linkedin.db` | SQLite database path |
| `DATA_RETENTION_DAYS` | `90` | Days to keep activity logs |

### Webhooks

| Variable | Default | Description |
|----------|---------|-------------|
| `WEBHOOK_TIMEOUT` | `5000` | Webhook request timeout (ms) |
| `WEBHOOK_RETRY_COUNT` | `3` | Retry failed webhooks |

---

## Runtime Settings

These settings are stored in the database and can be changed via API.

### Automation Settings

```json
{
  "auto_connect_enabled": false,
  "auto_connect_daily_limit": 25,
  "auto_message_enabled": false,
  "auto_message_daily_limit": 50,
  "auto_like_enabled": true,
  "auto_like_daily_limit": 100,
  "auto_profile_view_enabled": true,
  "auto_profile_view_daily_limit": 50,
  "birthday_wishes_enabled": true,
  "job_alerts_enabled": true
}
```

### Update via API

```bash
curl -X PUT http://localhost:3000/api/settings/automation \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "autoConnectEnabled": true,
    "autoConnectDailyLimit": 20
  }'
```

### Update via CLI

```bash
linkedin-cli config --edit
```

---

## Cron Schedule Syntax

```
┌───────────── minute (0 - 59)
│ ┌───────────── hour (0 - 23)
│ │ ┌───────────── day of month (1 - 31)
│ │ │ ┌───────────── month (1 - 12)
│ │ │ │ ┌───────────── day of week (0 - 7, 0 and 7 = Sunday)
│ │ │ │ │
* * * * *
```

### Examples

| Schedule | Description |
|----------|-------------|
| `0 9 * * 1-5` | 9am every weekday |
| `0 */4 * * *` | Every 4 hours |
| `30 8 * * *` | 8:30am every day |
| `0 0 * * 0` | Midnight every Sunday |
| `0 12 1 * *` | Noon on 1st of month |

---

## Configuration Best Practices

### Security

1. **Use strong JWT secret**: At least 32 random characters
2. **Never commit .env**: Add to `.gitignore`
3. **Use headless mode**: `BROWSER_HEADLESS=true` in production
4. **Rotate cookies**: Update periodically

### Rate Limits

1. **Stay conservative**: LinkedIn may detect automation
2. **Use random delays**: Vary timing between actions
3. **Monitor usage**: Check daily counters regularly
4. **Take breaks**: Don't run 24/7

### Performance

1. **Headless mode**: Faster and uses less memory
2. **Appropriate timeouts**: Don't set too low
3. **Regular cleanup**: Run cleanup job weekly
4. **Monitor logs**: Check for errors

### Recommended Production Settings

```env
# Production configuration
NODE_ENV=production
LOG_LEVEL=warn

# Security
JWT_SECRET=your_very_long_random_secret_key_here
BROWSER_HEADLESS=true

# Conservative limits
CONNECTION_DAILY_LIMIT=20
MESSAGE_DAILY_LIMIT=30
LIKE_DAILY_LIMIT=50
PROFILE_VIEW_DAILY_LIMIT=30

# Slower automation
MIN_DELAY=3000
MAX_DELAY=8000
BROWSER_SLOW_MO=100
```

---

## Environment-Specific Configuration

### Development

```env
NODE_ENV=development
LOG_LEVEL=debug
BROWSER_HEADLESS=false
RATE_LIMIT_MAX=1000
```

### Production

```env
NODE_ENV=production
LOG_LEVEL=warn
BROWSER_HEADLESS=true
RATE_LIMIT_MAX=100
```

### Testing

```env
NODE_ENV=test
LOG_LEVEL=error
BROWSER_HEADLESS=true
DATABASE_PATH=./data/test.db
```

---

## Validating Configuration

### Check with CLI

```bash
linkedin-cli config
```

### Check with API

```bash
curl http://localhost:3000/api/health
```

### Common Issues

**Invalid cron schedule:**
- Use [crontab.guru](https://crontab.guru/) to validate

**Authentication fails:**
- Check cookie values for spaces
- Get fresh cookies from browser

**Browser timeout:**
- Increase `BROWSER_TIMEOUT`
- Check network connectivity

**Rate limited:**
- Reduce daily limits
- Increase delays
