# Installation Guide

Complete guide to install and configure LinkedIn Automation API.

## Prerequisites

- **Node.js 18+** - [Download](https://nodejs.org/)
- **npm** or **yarn** - Comes with Node.js
- **Git** - [Download](https://git-scm.com/)

## Installation Methods

### Method 1: Using CLI (Recommended)

The easiest way to get started:

```bash
# Clone repository
git clone https://github.com/yourusername/linkedin-automation.git
cd linkedin-automation

# Install dependencies
npm install

# Run interactive setup wizard
npm run cli setup
```

The setup wizard will guide you through:
1. Server port configuration
2. LinkedIn authentication method
3. Cookie or credential input
4. JWT secret generation
5. Browser settings
6. Automation preferences

### Method 2: Manual Installation

For more control over the setup:

```bash
# Clone repository
git clone https://github.com/yourusername/linkedin-automation.git
cd linkedin-automation

# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit configuration
# Use your preferred editor
notepad .env  # Windows
nano .env     # Linux/Mac

# Install Playwright browser
npx playwright install chromium

# Create data directories
mkdir data logs

# Start the server
npm start
```

## Environment Configuration

### Required Settings

```env
# Server
PORT=3000
NODE_ENV=production

# JWT Secret (generate a strong random string)
JWT_SECRET=your_super_secret_key_here
```

### LinkedIn Authentication

Choose one method:

**Option A: Cookies (Recommended)**
```env
LINKEDIN_LI_AT=your_li_at_cookie_value
LINKEDIN_JSESSIONID=your_jsessionid_value
```

**Option B: Credentials**
```env
LINKEDIN_EMAIL=your@email.com
LINKEDIN_PASSWORD=your_password
```

### Browser Settings

```env
BROWSER_HEADLESS=true
BROWSER_SLOW_MO=50
BROWSER_TIMEOUT=30000
```

### Rate Limits

```env
RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW=60000
CONNECTION_DAILY_LIMIT=25
MESSAGE_DAILY_LIMIT=50
LIKE_DAILY_LIMIT=100
```

### Cron Schedules

```env
CRON_AUTO_CONNECT=0 9 * * 1-5
CRON_AUTO_MESSAGE=30 9 * * 1-5
CRON_PROFILE_VIEW=0 10 * * 1-5
CRON_ANALYTICS=0 23 * * *
CRON_BIRTHDAY_WISHES=0 8 * * *
CRON_JOB_ALERTS=0 */4 * * *
```

## Getting LinkedIn Cookies

### Chrome

1. Go to [LinkedIn](https://www.linkedin.com) and log in
2. Open Developer Tools (F12 or Ctrl+Shift+I)
3. Go to **Application** tab
4. In the left sidebar, expand **Cookies** → **https://www.linkedin.com**
5. Find and copy these cookies:
   - `li_at` (required)
   - `JSESSIONID` (recommended)

### Firefox

1. Go to LinkedIn and log in
2. Open Developer Tools (F12)
3. Go to **Storage** tab
4. Expand **Cookies** → **https://www.linkedin.com**
5. Find and copy the cookie values

### Tips

- Cookies expire periodically (usually 1 year for `li_at`)
- If authentication fails, get fresh cookies
- Don't share your cookies with anyone
- Cookies give full account access

## Verifying Installation

### Check API Health

```bash
curl http://localhost:3000/api/health
```

Expected response:
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "uptime": 10,
    "version": "1.0.0"
  }
}
```

### Check LinkedIn Connection

```bash
curl http://localhost:3000/api/auth/status
```

### Using CLI

```bash
npm run cli test
```

This will test:
- API health
- LinkedIn authentication
- Database connection

## Running as a Service

### Windows (using PM2)

```bash
# Install PM2
npm install -g pm2

# Start the server
pm2 start npm --name "linkedin-api" -- start

# Auto-start on boot
pm2 save
pm2 startup
```

### Linux (systemd)

Create `/etc/systemd/system/linkedin-api.service`:

```ini
[Unit]
Description=LinkedIn Automation API
After=network.target

[Service]
Type=simple
User=youruser
WorkingDirectory=/path/to/linkedin-automation
ExecStart=/usr/bin/npm start
Restart=on-failure
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl enable linkedin-api
sudo systemctl start linkedin-api
```

### Docker

```dockerfile
FROM node:18-slim

# Install Playwright dependencies
RUN apt-get update && apt-get install -y \
    chromium \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium

EXPOSE 3000
CMD ["npm", "start"]
```

Build and run:

```bash
docker build -t linkedin-automation .
docker run -d -p 3000:3000 --env-file .env linkedin-automation
```

## Troubleshooting

### Browser Issues

**Chromium not found:**
```bash
npx playwright install chromium
```

**Browser crashes:**
- Try `BROWSER_HEADLESS=true`
- Increase `BROWSER_TIMEOUT`
- Check system memory

### Authentication Issues

**Cookies invalid:**
- Get fresh cookies from browser
- Make sure `li_at` is complete
- Check for trailing spaces

**Login fails with credentials:**
- LinkedIn may require CAPTCHA
- Use cookie authentication instead
- Check for 2FA on your account

### Database Issues

**Cannot open database:**
```bash
# Reset database
rm -rf data/*
npm start
```

**Table errors:**
- Database is auto-migrated on startup
- If issues persist, delete `data/linkedin.db`

### Port Already in Use

```bash
# Find process using port
# Windows
netstat -ano | findstr :3000

# Linux/Mac
lsof -i :3000

# Kill process or use different port
PORT=3001 npm start
```

## Next Steps

After installation:

1. **Access API Documentation**: http://localhost:3000/docs
2. **Configure automation settings**: Use API or CLI
3. **Set up webhooks**: For notifications
4. **Create message templates**: For automation
5. **Add automation targets**: People to connect/message

See [API Reference](API.md) for complete endpoint documentation.
