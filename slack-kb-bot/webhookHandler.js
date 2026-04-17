const express = require('express');
const crypto = require('crypto');
const { exec } = require('child_process');
const util = require('util');

const execAsync = util.promisify(exec);

/**
 * Sanitize string for safe logging (prevent log injection)
 * Removes newlines, carriage returns, and control characters
 */
function sanitizeForLog(str) {
  if (typeof str !== 'string') {
    return String(str);
  }
  return str.replace(/[\r\n\t\x00-\x1F\x7F]/g, '').slice(0, 200);
}

/**
 * GitHub/GitLab webhook handler for automatic graph updates
 * Note: CSRF protection not needed - webhooks use signature/token verification
 */
class WebhookHandler {
  constructor(config) {
    this.config = config;
    this.app = express();
    this.app.use(express.json());

    this.setupRoutes();
  }

  /**
   * Verify GitHub webhook signature
   */
  verifyGitHubSignature(req, secret) {
    const signature = req.headers['x-hub-signature-256'];
    if (!signature) {
      return false;
    }

    const hmac = crypto.createHmac('sha256', secret);
    const digest = 'sha256=' + hmac.update(JSON.stringify(req.body)).digest('hex');

    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(digest));
  }

  /**
   * Verify GitLab webhook token
   */
  verifyGitLabToken(req, token) {
    return req.headers['x-gitlab-token'] === token;
  }

  /**
   * Setup webhook routes
   */
  setupRoutes() {
    // GitHub webhook
    this.app.post('/webhook/github', async (req, res) => {
      console.log('📥 GitHub webhook received');

      // Verify signature
      if (this.config.githubSecret && !this.verifyGitHubSignature(req, this.config.githubSecret)) {
        console.warn('⚠️  Invalid GitHub signature');
        return res.status(401).json({ error: 'Invalid signature' });
      }

      // Only process push events
      const event = req.headers['x-github-event'];
      if (event !== 'push') {
        console.log(`Ignoring ${sanitizeForLog(event)} event`);
        return res.status(200).json({ message: 'Event ignored' });
      }

      const payload = req.body;
      const ref = sanitizeForLog(payload.ref || 'unknown');
      const commits = payload.commits || [];

      console.log(`Push to ${ref} with ${commits.length} commit(s)`);

      // Trigger graph update asynchronously
      this.updateGraph(payload)
        .then(() => console.log('✅ Graph update completed'))
        .catch(err => console.error('❌ Graph update failed:', err));

      res.status(200).json({ message: 'Webhook received, update triggered' });
    });

    // GitLab webhook
    this.app.post('/webhook/gitlab', async (req, res) => {
      console.log('📥 GitLab webhook received');

      // Verify token
      if (this.config.gitlabToken && !this.verifyGitLabToken(req, this.config.gitlabToken)) {
        console.warn('⚠️  Invalid GitLab token');
        return res.status(401).json({ error: 'Invalid token' });
      }

      // Only process push events
      const event = req.headers['x-gitlab-event'];
      if (event !== 'Push Hook') {
        console.log(`Ignoring ${sanitizeForLog(event)} event`);
        return res.status(200).json({ message: 'Event ignored' });
      }

      const payload = req.body;
      const ref = sanitizeForLog(payload.ref || 'unknown');
      const commits = payload.commits || [];

      console.log(`Push to ${ref} with ${commits.length} commit(s)`);

      // Trigger graph update asynchronously
      this.updateGraph(payload)
        .then(() => console.log('✅ Graph update completed'))
        .catch(err => console.error('❌ Graph update failed:', err));

      res.status(200).json({ message: 'Webhook received, update triggered' });
    });

    // Health check
    this.app.get('/health', (req, res) => {
      res.json({ status: 'ok' });
    });
  }

  /**
   * Update the knowledge graph
   */
  async updateGraph(payload) {
    const repoPath = this.config.repoPath;

    console.log('🔄 Starting graph update...');

    try {
      // Pull latest changes
      console.log('  📥 Pulling latest changes...');
      await execAsync('git pull', { cwd: repoPath });

      // Run graphify update
      console.log('  🔍 Running graphify --update...');
      const graphifyCmd = `python3 -m graphify --update`;
      const { stdout, stderr } = await execAsync(graphifyCmd, {
        cwd: repoPath,
        timeout: 300000 // 5 minute timeout
      });

      console.log('  📊 Graphify output:');
      console.log(sanitizeForLog(stdout));
      if (stderr) {
        console.warn('  ⚠️  Warnings:', sanitizeForLog(stderr));
      }

      // Notify Slack channel if configured
      if (this.config.notifyChannel && this.config.slackWebhook) {
        await this.notifySlack({
          channel: this.config.notifyChannel,
          text: `✅ Knowledge graph updated after push to ${sanitizeForLog(payload.ref)}`,
          commits: payload.commits?.length || 0
        });
      }

      console.log('✅ Graph update complete');
    } catch (error) {
      console.error('❌ Graph update failed:', error);

      // Notify Slack about failure
      if (this.config.notifyChannel && this.config.slackWebhook) {
        await this.notifySlack({
          channel: this.config.notifyChannel,
          text: `❌ Graph update failed: ${error.message}`,
          error: true
        });
      }

      throw error;
    }
  }

  /**
   * Send notification to Slack
   */
  async notifySlack(notification) {
    try {
      const fetch = (await import('node-fetch')).default;
      await fetch(this.config.slackWebhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: notification.text,
          blocks: notification.error ? undefined : [
            {
              type: 'section',
              text: {
                type: 'mrkdwn',
                text: notification.text
              }
            },
            {
              type: 'context',
              elements: [
                {
                  type: 'mrkdwn',
                  text: `${notification.commits} commit(s) processed`
                }
              ]
            }
          ]
        })
      });
    } catch (error) {
      console.error('Failed to send Slack notification:', error);
    }
  }

  /**
   * Start webhook server
   */
  start(port = 3001) {
    this.app.listen(port, () => {
      console.log(`🌐 Webhook server listening on port ${port}`);
      console.log(`   GitHub: http://localhost:${port}/webhook/github`);
      console.log(`   GitLab: http://localhost:${port}/webhook/gitlab`);
    });
  }
}

module.exports = WebhookHandler;

// Example usage (can be run standalone)
if (require.main === module) {
  require('dotenv').config();

  const handler = new WebhookHandler({
    repoPath: process.env.REPO_PATH || '../ID-Verification-OpenKYC',
    githubSecret: process.env.GITHUB_WEBHOOK_SECRET,
    gitlabToken: process.env.GITLAB_WEBHOOK_TOKEN,
    notifyChannel: process.env.SLACK_NOTIFY_CHANNEL,
    slackWebhook: process.env.SLACK_WEBHOOK_URL
  });

  handler.start(process.env.WEBHOOK_PORT || 3001);
}
