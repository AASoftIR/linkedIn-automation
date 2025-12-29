# LinkedIn Automation API

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Fastify](https://img.shields.io/badge/Fastify-5.0-000000?logo=fastify&logoColor=white)](https://fastify.io/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

> ⚠️ **Disclaimer**: This tool is for personal use and educational purposes only. Use responsibly and respect LinkedIn's Terms of Service. Excessive automation may result in account restrictions.

A comprehensive, feature-rich LinkedIn automation API built with Fastify for Node.js. This single-user tool provides powerful automation capabilities using browser automation and LinkedIn's internal APIs.

## 🌟 Features

### Core Features
- 🔐 **Cookie-based Authentication** - Bypass official API limitations
- 👤 **Profile Management** - View and update your LinkedIn profile
- 🤝 **Connection Management** - Send, accept, withdraw connection requests
- 💬 **Messaging** - Send and manage LinkedIn messages with templates
- 📝 **Post Management** - Create, edit, delete posts and articles
- 💼 **Job Search & Tracking** - Search jobs, save applications, track status
- 🔍 **Advanced Search** - Search people, companies, jobs with filters
- 📊 **Analytics Dashboard** - Profile views, search appearances, post metrics

### Automation Features
- ⏰ **Cron Jobs** - Scheduled automation tasks
- 🎂 **Birthday Wishes** - Automatic birthday messages
- 📈 **Auto Profile Views** - Strategic profile viewing
- 🔗 **Auto Connect** - Automated connection requests with limits
- 💬 **Auto Messaging** - Scheduled message campaigns
- ❤️ **Feed Engagement** - Automatic post likes
- 🔔 **Job Alerts** - New job notifications

### Developer Features
- 📚 **Swagger Documentation** - Interactive API docs
- 🪝 **Webhooks** - Event notifications to external services
- 📤 **Data Export** - Export to JSON/CSV
- 💾 **Backup/Restore** - Full data backup capability
- 🖥️ **CLI Tool** - Command-line interface for management

## 📋 Requirements

- Node.js 18 or higher
- npm or yarn
- Chromium browser (installed automatically)

## 🚀 Quick Start

### Using CLI (Recommended)

```bash
# Clone the repository
git clone https://github.com/yourusername/linkedin-automation.git
cd linkedin-automation

# Install dependencies
npm install

# Run interactive setup
npm run cli setup

# Start the server
npm start
```

### Manual Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your LinkedIn credentials
   ```

3. **Install Playwright browsers**
   ```bash
   npx playwright install chromium
   ```

4. **Start the server**
   ```bash
   npm start
   ```

5. **Access the API**
   - API: http://localhost:3000
   - Docs: http://localhost:3000/docs

## 🔐 Authentication

### Method 1: Cookie Authentication (Recommended)

Get your LinkedIn cookies from browser:

1. Log in to LinkedIn in your browser
2. Open Developer Tools (F12) → Application → Cookies
3. Find `li_at` and `JSESSIONID` values
4. Add to `.env` file:
   ```
   LINKEDIN_LI_AT=your_li_at_cookie
   LINKEDIN_JSESSIONID=your_jsessionid_cookie
   ```

### Method 2: Username/Password

```
LINKEDIN_EMAIL=your_email
LINKEDIN_PASSWORD=your_password
```

### API Authentication

All API endpoints require JWT authentication:

```bash
# Login to get token
curl -X POST http://localhost:3000/api/auth/login/cookies \
  -H "Content-Type: application/json" \
  -d '{"liAt": "your_cookie"}'

# Use token in requests
curl http://localhost:3000/api/profile \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## 📡 API Endpoints

### Health & Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/auth/login` | Login with credentials |
| POST | `/api/auth/login/cookies` | Login with cookies |
| GET | `/api/auth/status` | Check auth status |
| POST | `/api/auth/logout` | Logout |

### Profile
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/profile` | Get your profile |
| GET | `/api/profile/:id` | Get any profile |
| PUT | `/api/profile` | Update profile |
| GET | `/api/profile/views` | Get profile views |

### Connections
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/connections` | List connections |
| POST | `/api/connections/request` | Send connection |
| POST | `/api/connections/:id/accept` | Accept request |
| DELETE | `/api/connections/:id` | Remove connection |
| GET | `/api/connections/pending` | Pending requests |

### Messaging
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/messaging/conversations` | List conversations |
| GET | `/api/messaging/conversation/:id` | Get messages |
| POST | `/api/messaging/send` | Send message |
| GET | `/api/messaging/templates` | Get templates |
| POST | `/api/messaging/templates` | Create template |

### Posts
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/posts/feed` | Get feed |
| POST | `/api/posts` | Create post |
| PUT | `/api/posts/:id` | Update post |
| DELETE | `/api/posts/:id` | Delete post |
| POST | `/api/posts/:id/like` | Like post |
| POST | `/api/posts/:id/comment` | Comment |

### Jobs
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/jobs/search` | Search jobs |
| GET | `/api/jobs/:id` | Get job details |
| POST | `/api/jobs/:id/save` | Save job |
| POST | `/api/jobs/:id/apply` | Easy Apply |
| GET | `/api/jobs/applications` | My applications |

### Search
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/search/people` | Search people |
| GET | `/api/search/companies` | Search companies |
| GET | `/api/search/jobs` | Search jobs |
| GET | `/api/search/content` | Search posts |

### Analytics
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/analytics/dashboard` | Dashboard stats |
| GET | `/api/analytics/profile` | Profile analytics |
| GET | `/api/analytics/posts` | Post analytics |
| GET | `/api/analytics/history` | Historical data |

### Automation
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/automation/cron` | List cron jobs |
| POST | `/api/automation/cron/:job/enable` | Enable job |
| POST | `/api/automation/cron/:job/disable` | Disable job |
| POST | `/api/automation/cron/:job/run` | Run manually |
| GET | `/api/automation/targets` | Get targets |
| POST | `/api/automation/targets` | Add targets |

### Export
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/export/connections` | Export connections |
| GET | `/api/export/messages` | Export messages |
| GET | `/api/export/jobs` | Export jobs |
| GET | `/api/export/backup` | Full backup |
| POST | `/api/export/restore` | Restore backup |

### Webhooks
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/webhooks` | List webhooks |
| POST | `/api/webhooks` | Create webhook |
| DELETE | `/api/webhooks/:id` | Delete webhook |
| POST | `/api/webhooks/:id/test` | Test webhook |

## 🖥️ CLI Commands

```bash
# Interactive setup
linkedin-cli setup

# Quick init with defaults
linkedin-cli init

# Server management
linkedin-cli start         # Start server
linkedin-cli start --dev   # Start in dev mode
linkedin-cli stop          # Stop server
linkedin-cli status        # Show status

# Authentication
linkedin-cli login         # Login with credentials
linkedin-cli login --cookies  # Login with cookies

# Cron jobs
linkedin-cli cron list     # List all jobs
linkedin-cli cron enable <job>   # Enable job
linkedin-cli cron disable <job>  # Disable job
linkedin-cli cron run <job>      # Run manually

# Data management
linkedin-cli export connections --format csv
linkedin-cli backup
linkedin-cli restore backup.json

# Configuration
linkedin-cli config        # Show config
linkedin-cli config --edit # Edit config

# Logs
linkedin-cli logs          # View logs
linkedin-cli logs -f       # Follow logs
linkedin-cli clean         # Clean temp files
```

## ⏰ Cron Jobs

Default schedules (all times in UTC):

| Job | Schedule | Description |
|-----|----------|-------------|
| `autoConnect` | 0 9 * * 1-5 | Send connections (weekdays 9am) |
| `autoMessage` | 30 9 * * 1-5 | Send messages (weekdays 9:30am) |
| `profileView` | 0 10 * * 1-5 | View profiles (weekdays 10am) |
| `analyticsSnapshot` | 0 23 * * * | Save analytics (daily 11pm) |
| `birthdayWishes` | 0 8 * * * | Send birthday wishes (daily 8am) |
| `jobAlerts` | 0 */4 * * * | Check jobs (every 4 hours) |
| `feedEngagement` | 0 12 * * 1-5 | Like posts (weekdays noon) |
| `cleanup` | 0 3 * * 0 | Clean old data (Sunday 3am) |

## 🔒 Rate Limits

Default daily limits (configurable):

| Action | Default Limit |
|--------|---------------|
| Connection requests | 25/day |
| Messages sent | 50/day |
| Post likes | 100/day |
| Profile views | 50/day |

## 🪝 Webhooks

Supported events:
- `connection.received` - New connection request
- `connection.accepted` - Connection accepted
- `message.received` - New message
- `profile.viewed` - Profile was viewed
- `job.alert` - New job matching criteria
- `post.engagement` - Post liked/commented

## 📁 Project Structure

```
linkedin-automation/
├── cli/
│   └── index.js          # CLI tool
├── src/
│   ├── config/
│   │   └── index.js      # Configuration
│   ├── cron/
│   │   └── manager.js    # Cron job manager
│   ├── database/
│   │   └── index.js      # SQLite database
│   ├── linkedin/
│   │   └── client.js     # LinkedIn client
│   ├── routes/
│   │   ├── analytics.js
│   │   ├── auth.js
│   │   ├── automation.js
│   │   ├── connections.js
│   │   ├── export.js
│   │   ├── health.js
│   │   ├── jobs.js
│   │   ├── messaging.js
│   │   ├── posts.js
│   │   ├── profile.js
│   │   ├── search.js
│   │   ├── settings.js
│   │   └── webhooks.js
│   ├── utils/
│   │   ├── helpers.js
│   │   └── logger.js
│   └── index.js          # Main entry point
├── docs/                  # GitHub Pages docs
├── data/                  # SQLite database
├── logs/                  # Application logs
├── .env.example
├── package.json
└── README.md
```

## 🛡️ Security Best Practices

1. **Never commit `.env`** - Keep credentials out of version control
2. **Use strong JWT secret** - Generate with `openssl rand -base64 32`
3. **Run headless** - Set `BROWSER_HEADLESS=true` in production
4. **Monitor rate limits** - Stay within LinkedIn's acceptable use
5. **Regular backups** - Use `linkedin-cli backup` regularly
6. **Webhook secrets** - Always verify webhook signatures

## 🐛 Troubleshooting

### Browser not launching
```bash
# Reinstall Playwright browsers
npx playwright install chromium
```

### Cookie authentication fails
- Cookies expire periodically - get fresh ones from browser
- Make sure `li_at` cookie is complete

### Rate limited by LinkedIn
- Reduce daily limits in settings
- Add longer delays between actions
- Take breaks from automation

### Database errors
```bash
# Reset database
linkedin-cli clean --all
```

## 🤝 Contributing

Contributions are welcome! Please read our contributing guidelines first.

1. Fork the repository
2. Create a feature branch
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

## ⚠️ Legal Notice

This tool is provided for educational purposes. Users are responsible for:
- Complying with LinkedIn's Terms of Service
- Using reasonable rate limits
- Not using for spam or harassment
- Protecting their account credentials

The authors are not responsible for any account restrictions or bans resulting from the use of this tool.

---

Made with ❤️ for LinkedIn power users
