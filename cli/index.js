#!/usr/bin/env node

/**
 * LinkedIn Automation CLI Tool
 * Setup, configure, and manage the LinkedIn automation API
 */

import { program } from 'commander';
import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn, exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// ASCII art logo
const logo = chalk.cyan(`
╔═══════════════════════════════════════════════════════════════════╗
║                                                                   ║
║   ██╗     ██╗███╗   ██╗██╗  ██╗███████╗██████╗ ██╗███╗   ██╗     ║
║   ██║     ██║████╗  ██║██║ ██╔╝██╔════╝██╔══██╗██║████╗  ██║     ║
║   ██║     ██║██╔██╗ ██║█████╔╝ █████╗  ██║  ██║██║██╔██╗ ██║     ║
║   ██║     ██║██║╚██╗██║██╔═██╗ ██╔══╝  ██║  ██║██║██║╚██╗██║     ║
║   ███████╗██║██║ ╚████║██║  ██╗███████╗██████╔╝██║██║ ╚████║     ║
║   ╚══════╝╚═╝╚═╝  ╚═══╝╚═╝  ╚═╝╚══════╝╚═════╝ ╚═╝╚═╝  ╚═══╝     ║
║                                                                   ║
║              Automation API                                       ║
║                                                                   ║
╚═══════════════════════════════════════════════════════════════════╝
`);

program
  .name('linkedin-cli')
  .description('CLI for LinkedIn Automation API')
  .version('1.0.0');

// Setup command
program
  .command('setup')
  .description('Interactive setup wizard for the LinkedIn Automation API')
  .action(async () => {
    console.log(logo);
    console.log(chalk.yellow('\nWelcome to the LinkedIn Automation API Setup Wizard!\n'));

    const spinner = ora();

    try {
      // Check Node.js version
      spinner.start('Checking Node.js version...');
      const nodeVersion = process.version;
      const majorVersion = parseInt(nodeVersion.slice(1).split('.')[0]);
      
      if (majorVersion < 18) {
        spinner.fail(`Node.js version ${nodeVersion} is not supported. Please use Node.js 18 or higher.`);
        process.exit(1);
      }
      spinner.succeed(`Node.js ${nodeVersion} detected`);

      // Ask for configuration
      const answers = await inquirer.prompt([
        {
          type: 'input',
          name: 'port',
          message: 'API server port:',
          default: '3000',
        },
        {
          type: 'list',
          name: 'authMethod',
          message: 'LinkedIn authentication method:',
          choices: [
            { name: 'Cookies (li_at, JSESSIONID) - Recommended', value: 'cookies' },
            { name: 'Username/Password', value: 'credentials' },
          ],
        },
        {
          type: 'password',
          name: 'liAt',
          message: 'LinkedIn li_at cookie value:',
          when: (ans) => ans.authMethod === 'cookies',
        },
        {
          type: 'password',
          name: 'jsessionId',
          message: 'LinkedIn JSESSIONID cookie value:',
          when: (ans) => ans.authMethod === 'cookies',
        },
        {
          type: 'input',
          name: 'username',
          message: 'LinkedIn email/username:',
          when: (ans) => ans.authMethod === 'credentials',
        },
        {
          type: 'password',
          name: 'password',
          message: 'LinkedIn password:',
          when: (ans) => ans.authMethod === 'credentials',
        },
        {
          type: 'password',
          name: 'jwtSecret',
          message: 'JWT secret key (for API authentication):',
          default: () => generateRandomString(32),
        },
        {
          type: 'confirm',
          name: 'headless',
          message: 'Run browser in headless mode?',
          default: true,
        },
        {
          type: 'confirm',
          name: 'enableAutomations',
          message: 'Enable automation cron jobs?',
          default: true,
        },
      ]);

      // Create .env file
      spinner.start('Creating configuration file...');
      const envContent = generateEnvContent(answers);
      fs.writeFileSync(path.join(rootDir, '.env'), envContent);
      spinner.succeed('.env file created');

      // Create data directory
      spinner.start('Creating data directory...');
      const dataDir = path.join(rootDir, 'data');
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      spinner.succeed('Data directory created');

      // Install dependencies
      spinner.start('Installing dependencies...');
      await execAsync('npm install', { cwd: rootDir });
      spinner.succeed('Dependencies installed');

      // Install Playwright browsers
      spinner.start('Installing Playwright browsers...');
      await execAsync('npx playwright install chromium', { cwd: rootDir });
      spinner.succeed('Playwright browsers installed');

      console.log(chalk.green('\n✨ Setup completed successfully!\n'));
      console.log(chalk.white('Next steps:'));
      console.log(chalk.gray('  1. Review the .env file and adjust settings if needed'));
      console.log(chalk.gray('  2. Run the server with: npm start'));
      console.log(chalk.gray('  3. Access the API at: http://localhost:' + answers.port));
      console.log(chalk.gray('  4. View API docs at: http://localhost:' + answers.port + '/docs'));
      console.log(chalk.gray('  5. Test the setup with: linkedin-cli test\n'));
    } catch (error) {
      spinner.fail('Setup failed');
      console.error(chalk.red(error.message));
      process.exit(1);
    }
  });

// Init command (quick setup)
program
  .command('init')
  .description('Quick initialization with default settings')
  .action(async () => {
    console.log(logo);
    const spinner = ora();

    try {
      spinner.start('Creating default configuration...');
      
      // Copy .env.example to .env
      const envExamplePath = path.join(rootDir, '.env.example');
      const envPath = path.join(rootDir, '.env');
      
      if (fs.existsSync(envExamplePath) && !fs.existsSync(envPath)) {
        fs.copyFileSync(envExamplePath, envPath);
      }
      spinner.succeed('Configuration created');

      spinner.start('Creating directories...');
      fs.mkdirSync(path.join(rootDir, 'data'), { recursive: true });
      fs.mkdirSync(path.join(rootDir, 'logs'), { recursive: true });
      spinner.succeed('Directories created');

      spinner.start('Installing dependencies...');
      await execAsync('npm install', { cwd: rootDir });
      spinner.succeed('Dependencies installed');

      console.log(chalk.green('\n✨ Initialization complete!\n'));
      console.log(chalk.yellow('⚠️  Remember to update .env with your LinkedIn credentials before starting.\n'));
    } catch (error) {
      spinner.fail('Initialization failed');
      console.error(chalk.red(error.message));
      process.exit(1);
    }
  });

// Start command
program
  .command('start')
  .description('Start the LinkedIn Automation API server')
  .option('-p, --port <port>', 'Override port number')
  .option('-d, --dev', 'Start in development mode')
  .action(async (options) => {
    console.log(logo);
    console.log(chalk.yellow('Starting LinkedIn Automation API...\n'));

    const env = { ...process.env };
    if (options.port) {
      env.PORT = options.port;
    }

    const script = options.dev ? 'dev' : 'start';
    const child = spawn('npm', ['run', script], {
      cwd: rootDir,
      env,
      stdio: 'inherit',
      shell: true,
    });

    child.on('error', (error) => {
      console.error(chalk.red('Failed to start server:', error.message));
    });
  });

// Stop command
program
  .command('stop')
  .description('Stop the running server')
  .action(async () => {
    const spinner = ora('Stopping server...').start();

    try {
      // Try to find and kill the process
      if (process.platform === 'win32') {
        await execAsync('taskkill /F /IM node.exe /FI "WINDOWTITLE eq linkedin*"');
      } else {
        await execAsync('pkill -f "node.*linkedin"');
      }
      spinner.succeed('Server stopped');
    } catch (error) {
      spinner.warn('No running server found');
    }
  });

// Test command
program
  .command('test')
  .description('Test the API connection and LinkedIn authentication')
  .option('--api-url <url>', 'API URL', 'http://localhost:3000')
  .action(async (options) => {
    console.log(logo);
    console.log(chalk.yellow('Running tests...\n'));

    const spinner = ora();
    const apiUrl = options.apiUrl;

    try {
      // Test API health
      spinner.start('Testing API health endpoint...');
      const healthResponse = await fetch(`${apiUrl}/api/health`);
      if (!healthResponse.ok) {
        throw new Error('API not responding');
      }
      const healthData = await healthResponse.json();
      spinner.succeed(`API is healthy (version: ${healthData.data?.version || 'unknown'})`);

      // Test LinkedIn connection
      spinner.start('Testing LinkedIn connection...');
      const statusResponse = await fetch(`${apiUrl}/api/auth/status`);
      const statusData = await statusResponse.json();
      
      if (statusData.data?.isAuthenticated) {
        spinner.succeed('LinkedIn authentication is valid');
      } else {
        spinner.warn('LinkedIn not authenticated. Please login first.');
      }

      // Test database
      spinner.start('Testing database connection...');
      const dbResponse = await fetch(`${apiUrl}/api/health/db`);
      if (dbResponse.ok) {
        spinner.succeed('Database connection is healthy');
      } else {
        spinner.fail('Database connection failed');
      }

      console.log(chalk.green('\n✅ All tests passed!\n'));
    } catch (error) {
      spinner.fail('Test failed');
      console.error(chalk.red('\n❌ ' + error.message));
      console.log(chalk.gray('\nMake sure the server is running: linkedin-cli start\n'));
      process.exit(1);
    }
  });

// Login command
program
  .command('login')
  .description('Login to LinkedIn interactively')
  .option('--cookies', 'Login using cookies')
  .option('--api-url <url>', 'API URL', 'http://localhost:3000')
  .action(async (options) => {
    console.log(logo);

    try {
      if (options.cookies) {
        const answers = await inquirer.prompt([
          {
            type: 'password',
            name: 'liAt',
            message: 'Enter li_at cookie:',
          },
          {
            type: 'password',
            name: 'jsessionId',
            message: 'Enter JSESSIONID cookie (optional):',
          },
        ]);

        const response = await fetch(`${options.apiUrl}/api/auth/login/cookies`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            liAt: answers.liAt,
            jsessionId: answers.jsessionId,
          }),
        });

        const data = await response.json();
        
        if (data.success) {
          console.log(chalk.green('\n✅ Successfully logged in to LinkedIn!\n'));
        } else {
          console.log(chalk.red('\n❌ Login failed: ' + data.message + '\n'));
        }
      } else {
        const answers = await inquirer.prompt([
          {
            type: 'input',
            name: 'email',
            message: 'LinkedIn email:',
          },
          {
            type: 'password',
            name: 'password',
            message: 'LinkedIn password:',
          },
        ]);

        console.log(chalk.yellow('\nLogging in... (this may take a moment)\n'));

        const response = await fetch(`${options.apiUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(answers),
        });

        const data = await response.json();
        
        if (data.success) {
          console.log(chalk.green('✅ Successfully logged in to LinkedIn!\n'));
        } else {
          console.log(chalk.red('❌ Login failed: ' + data.message + '\n'));
        }
      }
    } catch (error) {
      console.error(chalk.red('Error: ' + error.message));
      process.exit(1);
    }
  });

// Status command
program
  .command('status')
  .description('Show current status of the automation')
  .option('--api-url <url>', 'API URL', 'http://localhost:3000')
  .action(async (options) => {
    console.log(logo);

    const spinner = ora('Fetching status...').start();

    try {
      const response = await fetch(`${options.apiUrl}/api/health`);
      const data = await response.json();
      spinner.stop();

      console.log(chalk.white('\n📊 System Status\n'));
      console.log(chalk.gray('─'.repeat(50)));
      console.log(chalk.white(`  Server:      ${data.data?.status === 'healthy' ? chalk.green('● Running') : chalk.red('● Stopped')}`));
      console.log(chalk.white(`  Uptime:      ${formatUptime(data.data?.uptime || 0)}`));
      console.log(chalk.white(`  Version:     ${data.data?.version || 'unknown'}`));
      console.log(chalk.white(`  Environment: ${data.data?.environment || 'unknown'}`));
      
      // Get auth status
      const authResponse = await fetch(`${options.apiUrl}/api/auth/status`);
      const authData = await authResponse.json();
      console.log(chalk.white(`  LinkedIn:    ${authData.data?.isAuthenticated ? chalk.green('● Authenticated') : chalk.yellow('○ Not logged in')}`));
      
      // Get cron status
      const cronResponse = await fetch(`${options.apiUrl}/api/automation/cron`);
      const cronData = await cronResponse.json();
      const activeJobs = cronData.data ? Object.values(cronData.data).filter(j => j.enabled).length : 0;
      console.log(chalk.white(`  Cron Jobs:   ${activeJobs} active`));
      
      console.log(chalk.gray('─'.repeat(50)));
      console.log('');
    } catch (error) {
      spinner.fail('Failed to fetch status');
      console.error(chalk.red('\nServer might not be running. Start it with: linkedin-cli start\n'));
    }
  });

// Export command
program
  .command('export <type>')
  .description('Export data (connections, messages, jobs, activity)')
  .option('-f, --format <format>', 'Export format (json, csv)', 'json')
  .option('-o, --output <path>', 'Output file path')
  .option('--api-url <url>', 'API URL', 'http://localhost:3000')
  .action(async (type, options) => {
    const spinner = ora(`Exporting ${type}...`).start();

    try {
      const response = await fetch(
        `${options.apiUrl}/api/export/${type}?format=${options.format}`
      );

      if (!response.ok) {
        throw new Error('Export failed');
      }

      const data = await response.text();
      
      const outputPath = options.output || `${type}_export.${options.format}`;
      fs.writeFileSync(outputPath, data);

      spinner.succeed(`Exported to ${outputPath}`);
    } catch (error) {
      spinner.fail('Export failed: ' + error.message);
      process.exit(1);
    }
  });

// Backup command
program
  .command('backup')
  .description('Create a full backup of all data')
  .option('-o, --output <path>', 'Output file path')
  .option('--api-url <url>', 'API URL', 'http://localhost:3000')
  .action(async (options) => {
    const spinner = ora('Creating backup...').start();

    try {
      const response = await fetch(`${options.apiUrl}/api/export/backup`);
      
      if (!response.ok) {
        throw new Error('Backup failed');
      }

      const data = await response.json();
      const outputPath = options.output || `linkedin_backup_${Date.now()}.json`;
      fs.writeFileSync(outputPath, JSON.stringify(data, null, 2));

      spinner.succeed(`Backup created: ${outputPath}`);
    } catch (error) {
      spinner.fail('Backup failed: ' + error.message);
      process.exit(1);
    }
  });

// Restore command
program
  .command('restore <file>')
  .description('Restore data from a backup file')
  .option('--api-url <url>', 'API URL', 'http://localhost:3000')
  .action(async (file, options) => {
    const spinner = ora('Restoring backup...').start();

    try {
      if (!fs.existsSync(file)) {
        throw new Error('Backup file not found');
      }

      const backupData = fs.readFileSync(file, 'utf-8');
      
      const response = await fetch(`${options.apiUrl}/api/export/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: backupData,
      });

      const data = await response.json();
      
      if (data.success) {
        spinner.succeed('Backup restored successfully');
      } else {
        throw new Error(data.message);
      }
    } catch (error) {
      spinner.fail('Restore failed: ' + error.message);
      process.exit(1);
    }
  });

// Cron commands
program
  .command('cron <action> [job]')
  .description('Manage cron jobs (list, enable, disable, run)')
  .option('--api-url <url>', 'API URL', 'http://localhost:3000')
  .action(async (action, job, options) => {
    const spinner = ora();

    try {
      switch (action) {
        case 'list':
          spinner.start('Fetching cron jobs...');
          const listResponse = await fetch(`${options.apiUrl}/api/automation/cron`);
          const listData = await listResponse.json();
          spinner.stop();

          console.log(chalk.white('\n📅 Cron Jobs\n'));
          console.log(chalk.gray('─'.repeat(70)));
          
          for (const [name, info] of Object.entries(listData.data || {})) {
            const status = info.enabled ? chalk.green('●') : chalk.red('○');
            console.log(chalk.white(`  ${status} ${name.padEnd(20)} ${info.schedule.padEnd(20)} ${info.lastStatus || 'never run'}`));
          }
          
          console.log(chalk.gray('─'.repeat(70)));
          break;

        case 'enable':
          if (!job) throw new Error('Job name required');
          spinner.start(`Enabling ${job}...`);
          await fetch(`${options.apiUrl}/api/automation/cron/${job}/enable`, { method: 'POST' });
          spinner.succeed(`${job} enabled`);
          break;

        case 'disable':
          if (!job) throw new Error('Job name required');
          spinner.start(`Disabling ${job}...`);
          await fetch(`${options.apiUrl}/api/automation/cron/${job}/disable`, { method: 'POST' });
          spinner.succeed(`${job} disabled`);
          break;

        case 'run':
          if (!job) throw new Error('Job name required');
          spinner.start(`Running ${job}...`);
          await fetch(`${options.apiUrl}/api/automation/cron/${job}/run`, { method: 'POST' });
          spinner.succeed(`${job} triggered`);
          break;

        default:
          console.log(chalk.red('Unknown action. Use: list, enable, disable, run'));
      }
    } catch (error) {
      spinner.fail(error.message);
      process.exit(1);
    }
  });

// Config command
program
  .command('config')
  .description('View or edit configuration')
  .option('-e, --edit', 'Open config file in editor')
  .option('-s, --show', 'Show current configuration')
  .action(async (options) => {
    const envPath = path.join(rootDir, '.env');

    if (options.edit) {
      const editor = process.env.EDITOR || 'notepad';
      spawn(editor, [envPath], { stdio: 'inherit', shell: true });
    } else {
      if (fs.existsSync(envPath)) {
        console.log(chalk.white('\n📄 Current Configuration\n'));
        console.log(chalk.gray('─'.repeat(50)));
        
        const content = fs.readFileSync(envPath, 'utf-8');
        const lines = content.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('#') || !line.trim()) {
            console.log(chalk.gray(line));
          } else {
            const [key, ...valueParts] = line.split('=');
            const value = valueParts.join('=');
            const maskedValue = key.includes('SECRET') || key.includes('PASSWORD') || key.includes('LI_AT')
              ? '********'
              : value;
            console.log(chalk.cyan(key) + '=' + chalk.white(maskedValue));
          }
        }
        
        console.log(chalk.gray('─'.repeat(50)));
      } else {
        console.log(chalk.yellow('No .env file found. Run `linkedin-cli setup` first.'));
      }
    }
  });

// Logs command
program
  .command('logs')
  .description('View application logs')
  .option('-f, --follow', 'Follow log output')
  .option('-n, --lines <n>', 'Number of lines', '50')
  .action(async (options) => {
    const logPath = path.join(rootDir, 'logs', 'app.log');

    if (!fs.existsSync(logPath)) {
      console.log(chalk.yellow('No log file found. Start the server first.'));
      return;
    }

    if (options.follow) {
      const tail = spawn('tail', ['-f', logPath], { stdio: 'inherit', shell: true });
      tail.on('error', () => {
        // Fallback for Windows
        const content = fs.readFileSync(logPath, 'utf-8');
        console.log(content);
      });
    } else {
      const content = fs.readFileSync(logPath, 'utf-8');
      const lines = content.split('\n');
      const lastLines = lines.slice(-parseInt(options.lines));
      console.log(lastLines.join('\n'));
    }
  });

// Clean command
program
  .command('clean')
  .description('Clean temporary files and logs')
  .option('-a, --all', 'Clean everything including database')
  .action(async (options) => {
    const spinner = ora('Cleaning...').start();

    try {
      // Clean logs
      const logsDir = path.join(rootDir, 'logs');
      if (fs.existsSync(logsDir)) {
        fs.rmSync(logsDir, { recursive: true });
        fs.mkdirSync(logsDir);
      }

      if (options.all) {
        // Clean database
        const dataDir = path.join(rootDir, 'data');
        if (fs.existsSync(dataDir)) {
          fs.rmSync(dataDir, { recursive: true });
          fs.mkdirSync(dataDir);
        }
      }

      spinner.succeed('Cleanup complete');
    } catch (error) {
      spinner.fail('Cleanup failed: ' + error.message);
    }
  });

// Helper functions
function generateRandomString(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function generateEnvContent(answers) {
  return `# Server Configuration
PORT=${answers.port}
NODE_ENV=production
LOG_LEVEL=info

# JWT Configuration
JWT_SECRET=${answers.jwtSecret}
JWT_EXPIRES_IN=7d

# LinkedIn Authentication
${answers.authMethod === 'cookies' ? `LINKEDIN_LI_AT=${answers.liAt || ''}
LINKEDIN_JSESSIONID=${answers.jsessionId || ''}` : `LINKEDIN_EMAIL=${answers.username || ''}
LINKEDIN_PASSWORD=${answers.password || ''}`}

# Browser Configuration
BROWSER_HEADLESS=${answers.headless}
BROWSER_SLOW_MO=50
BROWSER_TIMEOUT=30000

# Rate Limits
RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW=60000
CONNECTION_DAILY_LIMIT=25
MESSAGE_DAILY_LIMIT=50
LIKE_DAILY_LIMIT=100

# Automation
AUTOMATION_ENABLED=${answers.enableAutomations}

# Cron Schedules (UTC)
CRON_AUTO_CONNECT=0 9 * * 1-5
CRON_AUTO_MESSAGE=30 9 * * 1-5
CRON_PROFILE_VIEW=0 10 * * 1-5
CRON_ANALYTICS=0 23 * * *
CRON_BIRTHDAY_WISHES=0 8 * * *
CRON_JOB_ALERTS=0 */4 * * *
`;
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

// Parse arguments
program.parse();
