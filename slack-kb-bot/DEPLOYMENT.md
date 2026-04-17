# Deployment Guide

Complete guide for deploying the Knowledge Base Slack Bot with automatic git webhook updates.

## Architecture Overview

```
┌─────────────────────┐
│   GitHub/GitLab     │
│      (Repo)         │
└──────────┬──────────┘
           │ push event
           ↓
┌─────────────────────┐
│  Webhook Handler    │ ← Port 3001 (HTTP)
│  (webhookHandler.js)│
└──────────┬──────────┘
           │ triggers
           ↓
┌─────────────────────┐
│   graphify --update │
│  (regenerate graph) │
└──────────┬──────────┘
           │ updates
           ↓
┌─────────────────────┐
│    graph.json       │
└──────────┬──────────┘
           │ loaded by
           ↓
┌─────────────────────┐        ┌──────────────┐
│   Slack Bot         │◄───────┤   Slack      │
│    (index.js)       │        │   (Users)    │
└──────────┬──────────┘        └──────────────┘
           │ queries
           ↓
┌─────────────────────┐
│   AWS Bedrock       │
│   (Claude API)      │
└─────────────────────┘
```

## Prerequisites

- Node.js 18+ installed
- Python 3.8+ with graphify installed
- AWS account with Bedrock access
- Slack workspace with bot permissions
- GitHub/GitLab repository cloned locally

## Part 1: Slack Bot Setup

### 1. Create Slack App

1. Go to https://api.slack.com/apps
2. Click **"Create New App"** → **"From scratch"**
3. Name: `Knowledge Base Bot`
4. Select your workspace

### 2. Configure OAuth & Permissions

Navigate to **OAuth & Permissions** and add these **Bot Token Scopes**:

```
app_mentions:read
chat:write
im:history
im:read
im:write
```

Click **"Install to Workspace"** and authorize.

Copy the **Bot User OAuth Token** (starts with `xoxb-`)

### 3. Enable Socket Mode

1. Go to **Socket Mode** in the sidebar
2. Toggle **"Enable Socket Mode"**
3. Generate an app-level token with `connections:write` scope
4. Copy the **App-Level Token** (starts with `xapp-`)

### 4. Subscribe to Events

1. Go to **Event Subscriptions**
2. Enable Events
3. Under **Subscribe to bot events**, add:
   - `app_mention`
   - `message.im`

### 5. Copy Signing Secret

Go to **Basic Information** → **App Credentials**

Copy the **Signing Secret**

## Part 2: AWS Bedrock Setup

### 1. Enable Bedrock Access

1. Log into AWS Console
2. Navigate to **Bedrock** service
3. Go to **Model access**
4. Request access to **Claude 3.5 Sonnet** if not already enabled

### 2. Create IAM User (or use existing)

Create an IAM user with this policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "bedrock:InvokeModel"
      ],
      "Resource": "arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-sonnet-4-5-*"
    }
  ]
}
```

Generate access keys for this user.

### 3. Verify Region

Check that `us-east-1` has Claude Sonnet 4.5 available. If using a different region, update the model ARN and `.env` accordingly.

## Part 3: Local Setup

### 1. Install Bot Dependencies

```bash
cd slack-kb-bot
npm install
```

### 2. Configure Environment

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Fill in your credentials in `.env`:

```env
# Slack
SLACK_BOT_TOKEN=xoxb-YOUR-BOT-TOKEN
SLACK_SIGNING_SECRET=your-signing-secret
SLACK_APP_TOKEN=xapp-YOUR-APP-TOKEN

# AWS Bedrock (replace with your actual credentials)
AWS_ACCESS_KEY_ID=AKIA...your-key-id-here
AWS_SECRET_ACCESS_KEY=your-secret-access-key-here
AWS_REGION=us-east-1

# Graph
GRAPH_PATH=../ID-Verification-OpenKYC/graphify-out/graph.json

# Webhook (optional, for Part 4)
REPO_PATH=../ID-Verification-OpenKYC
GITHUB_WEBHOOK_SECRET=your-webhook-secret
GITLAB_WEBHOOK_TOKEN=your-gitlab-token
WEBHOOK_PORT=3001
```

### 3. Test the Bot

Start the bot:

```bash
npm start
```

You should see:

```
✅ Knowledge graph loaded successfully
⚡️ Slack bot is running!
📊 Graph loaded with:
   - 4837 nodes
   - 62677 edges
   - 23 communities

💡 Ready to answer questions!
```

### 4. Test in Slack

1. Open Slack and DM your bot
2. Ask: `What is this codebase about?`
3. Or mention in a channel: `@KnowledgeBot explain the verification flow`

You should get a response referencing the knowledge graph!

## Part 4: Git Webhook Setup (Automatic Updates)

### Option A: GitHub Webhooks

#### 1. Start Webhook Server

In a new terminal:

```bash
cd slack-kb-bot
npm run webhook
```

This starts the webhook listener on port 3001.

#### 2. Expose Localhost (Development)

Use ngrok to expose your local server:

```bash
# Install ngrok if needed
brew install ngrok

# Start tunnel
ngrok http 3001
```

Copy the **https** forwarding URL (e.g., `https://abc123.ngrok.io`)

#### 3. Configure GitHub Webhook

1. Go to your repo → **Settings** → **Webhooks**
2. Click **Add webhook**
3. **Payload URL**: `https://abc123.ngrok.io/webhook/github`
4. **Content type**: `application/json`
5. **Secret**: Generate a random secret and add to `.env` as `GITHUB_WEBHOOK_SECRET`
6. **Events**: Select **Just the push event**
7. **Active**: ✅
8. Click **Add webhook**

#### 4. Test the Webhook

Make a commit and push to the repo. Check the webhook server logs:

```
📥 GitHub webhook received
Push to refs/heads/main with 1 commit(s)
🔄 Starting graph update...
  📥 Pulling latest changes...
  🔍 Running graphify --update...
  📊 Graphify output:
✅ Graph update complete
```

### Option B: GitLab Webhooks

Similar to GitHub, but:

1. Go to repo → **Settings** → **Webhooks**
2. **URL**: `https://abc123.ngrok.io/webhook/gitlab`
3. **Secret token**: Add to `.env` as `GITLAB_WEBHOOK_TOKEN`
4. **Trigger**: Check **Push events**
5. **SSL verification**: Enable
6. Click **Add webhook**

## Part 5: Production Deployment

For production, deploy to a server with a static IP/domain instead of ngrok.

### Option 1: Simple VM Deployment

```bash
# SSH into your server
ssh user@your-server.com

# Clone the bot
git clone <your-repo>
cd slack-kb-bot

# Install dependencies
npm install

# Install PM2 for process management
npm install -g pm2

# Configure .env (use environment variables or secrets manager)

# Start bot
pm2 start index.js --name slack-kb-bot

# Start webhook handler
pm2 start webhookHandler.js --name webhook-handler

# Save PM2 config
pm2 save
pm2 startup
```

Update your GitHub/GitLab webhook URL to `https://your-server.com:3001/webhook/github`

### Option 2: Docker Deployment

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3000 3001

CMD ["node", "index.js"]
```

Build and run:

```bash
docker build -t slack-kb-bot .
docker run -d \
  --name slack-kb-bot \
  -p 3000:3000 \
  -p 3001:3001 \
  --env-file .env \
  -v /path/to/repo:/repo:ro \
  slack-kb-bot
```

### Option 3: Kubernetes Deployment

See `k8s/` directory for manifests (if provided).

## Security Best Practices

### 1. Credential Management

**DO NOT commit `.env` file!**

Use one of:
- AWS Secrets Manager
- HashiCorp Vault
- Kubernetes Secrets
- Environment variables set by CI/CD

### 2. Rotate Keys

After testing, **rotate all credentials**:
- AWS Access Keys
- Slack tokens
- Webhook secrets

### 3. Network Security

- Use HTTPS only (no plain HTTP)
- Restrict webhook endpoint to GitHub/GitLab IPs
- Use firewall rules to limit access

### 4. IAM Least Privilege

Grant only `bedrock:InvokeModel` permission, not full Bedrock access.

### 5. Monitor Logs

Set up log aggregation (CloudWatch, Datadog, etc.) to monitor:
- Failed authentication attempts
- Bedrock API errors
- Webhook signature mismatches

## Monitoring & Maintenance

### Health Checks

The webhook server exposes `/health`:

```bash
curl http://localhost:3001/health
# {"status":"ok"}
```

### Logs

View bot logs:

```bash
pm2 logs slack-kb-bot
```

View webhook logs:

```bash
pm2 logs webhook-handler
```

### Cost Monitoring

Track Bedrock usage in AWS Cost Explorer:
- Filter by service: **Bedrock**
- Group by: **Operation** (InvokeModel)

Prompt caching should reduce costs 90%+ after the first query.

### Graph Freshness

Check when graph was last updated:

```bash
ls -lh ../ID-Verification-OpenKYC/graphify-out/graph.json
```

## Troubleshooting

### Bot Not Responding

**Check Socket Mode:**
```bash
# Logs should show: ⚡️ Slack bot is running!
```

**Verify OAuth scopes** in Slack app settings.

**Check network:**
```bash
curl -X POST -H 'Authorization: Bearer xoxb-YOUR-TOKEN' \
  https://slack.com/api/auth.test
```

### Bedrock Errors

**`AccessDeniedException`**
- Check IAM policy has `bedrock:InvokeModel`
- Verify model access is enabled in Bedrock console

**`ThrottlingException`**
- Implement exponential backoff
- Request quota increase in AWS console

**`ModelNotFoundException`**
- Verify model ID matches your region
- Check `us-east-1` or switch regions

### Webhook Not Triggering

**Check ngrok is running:**
```bash
curl https://your-ngrok-url.ngrok.io/health
```

**Verify webhook signature/token** in `.env` matches GitHub/GitLab.

**Check GitHub webhook deliveries:**
- Go to repo → Settings → Webhooks → Recent Deliveries
- Look for red X (failure) and review response

**Firewall blocking?**
- Ensure port 3001 is open
- Check server firewall rules

### Graph Update Failures

**Pull fails:**
```bash
cd ../ID-Verification-OpenKYC
git status
# Check for conflicts or uncommitted changes
```

**Graphify fails:**
```bash
cd ../ID-Verification-OpenKYC
python3 -m graphify --update
# Run manually to see errors
```

**Permissions:**
```bash
ls -l graphify-out/
# Ensure webhook process can write
```

## Next Steps

- [ ] Set up production deployment
- [ ] Configure log aggregation
- [ ] Set up CloudWatch alarms for errors
- [ ] Create runbook for common issues
- [ ] Add RBAC to restrict bot access by channel
- [ ] Implement usage quotas per user
- [ ] Add analytics dashboard
- [ ] Set up automated testing

## Support

For issues with:
- **Slack integration**: Check Slack API docs or #general
- **AWS Bedrock**: AWS Support or Bedrock forums
- **graphify**: https://github.com/your-repo/graphify/issues

