# Knowledge Base Slack Bot

A Slack bot that answers questions about your codebase using a graphified knowledge graph and Claude via AWS Bedrock.

## Features

- 🧠 **Graph-based Knowledge**: Uses graphify output for structural understanding
- 💬 **Natural Conversations**: Responds to DMs and @mentions
- ⚡ **Real-time Updates**: Socket Mode for instant responses
- 💾 **Prompt Caching**: Optimized Bedrock costs with ephemeral caching
- 🔍 **Smart Retrieval**: BFS traversal finds relevant context automatically

## Architecture

```
User Question (Slack)
    ↓
Load Graph Context (graphService.js)
    ↓
Query Claude (bedrockService.js via Bedrock)
    ↓
Return Answer (Slack)
```

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and fill in your credentials:

```bash
cp .env.example .env
```

Required variables:
- `SLACK_BOT_TOKEN` - Bot User OAuth Token (starts with `xoxb-`)
- `SLACK_SIGNING_SECRET` - Signing Secret from Slack app settings
- `SLACK_APP_TOKEN` - App-Level Token for Socket Mode (starts with `xapp-`)
- `AWS_ACCESS_KEY_ID` - AWS access key with Bedrock permissions
- `AWS_SECRET_ACCESS_KEY` - AWS secret key
- `AWS_REGION` - AWS region (e.g., `us-east-1`)
- `GRAPH_PATH` - Path to `graph.json` from graphify output

### 3. Slack App Configuration

Your Slack app needs these OAuth scopes:

**Bot Token Scopes:**
- `app_mentions:read` - Read mentions
- `chat:write` - Send messages
- `im:history` - Read DM history
- `im:read` - View DM info
- `im:write` - Send DMs

**Event Subscriptions:**
- Enable Socket Mode in your app settings
- Subscribe to events:
  - `app_mention`
  - `message.im`

### 4. Run the Bot

```bash
node index.js
```

You should see:
```
✅ Knowledge graph loaded successfully
⚡️ Slack bot is running!
📊 Graph loaded with:
   - 4837 nodes
   - 62677 edges
   - 23 communities

💡 Ready to answer questions about the codebase!
```

## Usage

### Ask Questions

**Via DM:**
Just message the bot directly with your question.

**Via Mention:**
Mention the bot in any channel: `@KnowledgeBot what does the verification service do?`

### Example Questions

- "How does the verification flow work?"
- "What are the main components of the admin dashboard?"
- "Explain the biometric verification system"
- "What security features are implemented?"
- "How do the API services connect to Firebase?"

### Slash Commands

- `/graph-info` - View knowledge graph statistics

## How It Works

### Graph Context Building

1. **Query Analysis**: Extracts key terms from user question
2. **Node Search**: Finds relevant components by label/filename matching
3. **BFS Traversal**: Expands to connected nodes (depth=2)
4. **Context Assembly**: Builds structured context with relationships

### Claude Reasoning

- Uses **Sonnet 4.5** for best quality/speed balance
- **Prompt caching**: System prompt + graph context cached for cost savings
- **Structured output**: References specific components and relationships

### Cost Optimization

Prompt caching reduces costs significantly:
- First query: ~30k input tokens
- Subsequent queries: ~500 input tokens (rest from cache)
- Cache TTL: 5 minutes

## File Structure

```
slack-kb-bot/
├── index.js              # Main Slack app
├── graphService.js       # Graph loading and querying
├── bedrockService.js     # AWS Bedrock/Claude integration
├── webhookHandler.js     # Git webhook handler (optional)
├── .env                  # Environment variables (DO NOT COMMIT)
├── .env.example          # Template for environment variables
├── .gitignore            # Git ignore rules
├── package.json          # Node.js dependencies
└── README.md             # This file
```

## Updating the Knowledge Graph

When the codebase changes, regenerate the graph:

```bash
cd /path/to/repo
/graphify --update
```

The bot will automatically pick up changes on next query (no restart needed if using file watching).

## Security Notes

⚠️ **IMPORTANT**: Never commit `.env` file with credentials!

- Store credentials in environment variables or secret manager
- Rotate AWS keys if exposed
- Use least-privilege IAM roles for Bedrock access
- Enable Slack audit logs for monitoring

## Troubleshooting

**Bot not responding:**
- Check Socket Mode is enabled in Slack app settings
- Verify `SLACK_APP_TOKEN` is correct
- Check bot has required OAuth scopes

**AWS Bedrock errors:**
- Verify IAM permissions for `bedrock:InvokeModel`
- Check region has Claude Sonnet 4.5 available
- Confirm model ID is correct for your region

**Graph loading errors:**
- Verify `GRAPH_PATH` points to valid `graph.json`
- Ensure graphify output is complete
- Check file permissions

## License

MIT
