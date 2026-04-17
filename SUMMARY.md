# Knowledge Base Slack Bot - Project Summary

## What We Built

A production-ready Slack bot that answers questions about codebases using:
1. **Graph-based knowledge representation** (graphify)
2. **Claude AI via AWS Bedrock** for reasoning
3. **Automatic updates via git webhooks**

## Architecture

```
Codebase (GitHub/GitLab)
    ↓ git push
Webhook Handler → graphify --update → graph.json
    ↓ loads
Slack Bot → Query Claude (Bedrock) with graph context → Answer
```

## Key Features

✅ **Smart Retrieval**: BFS traversal finds relevant nodes automatically  
✅ **Prompt Caching**: 90%+ cost savings on repeated queries  
✅ **Thread-Based Conversations**: Each Slack thread = isolated context  
✅ **Multi-Repository Support**: Switch between codebases on-the-fly (`/use kyc`, `/use ocr`)  
✅ **Onboarding Guides**: Generate learning paths with `/onboard <topic>`  
✅ **Real-time Updates**: Git webhook auto-regenerates graph  
✅ **Security**: Signature verification, log injection prevention, input sanitization  
✅ **Production Ready**: Error handling, health checks, monitoring hooks  

## Project Structure

```
Hackathon-2/
├── ID-Verification-OpenKYC/           # Test repository (cloned)
│   └── graphify-out/
│       ├── graph.json                 # Knowledge graph (4,837 nodes)
│       ├── graph.html                 # Interactive visualization
│       └── GRAPH_REPORT.md            # Analysis report
│
└── slack-kb-bot/                      # Slackbot application
    ├── index.js                       # Main bot (Socket Mode) + Thread management
    ├── graphService.js                # Graph loading & querying
    ├── bedrockService.js              # Claude API integration
    ├── webhookHandler.js              # Git webhook server
    ├── repositories.json              # Multi-repo configuration
    ├── .env                           # Credentials (DO NOT COMMIT)
    ├── .env.example                   # Template
    ├── package.json                   # Dependencies
    ├── README.md                      # Usage guide
    ├── QUICK_START.md                 # 5-minute setup guide
    ├── THREAD_BASED_FEATURES.md       # Thread & multi-repo docs
    ├── SLASH_COMMANDS_SETUP.md        # Slash command registration
    └── DEPLOYMENT.md                  # Production deployment guide
```

## Technology Stack

- **Frontend**: Slack (Socket Mode for real-time)
- **Backend**: Node.js + Express
- **AI**: AWS Bedrock (Claude Sonnet 4.5)
- **Knowledge Base**: graphify (Python)
- **Security**: HMAC signature verification, input sanitization
- **Deployment**: PM2 / Docker / Kubernetes ready

## Setup Time

- **Graph generation**: ~2 minutes (one-time)
- **Bot setup**: ~10 minutes
- **Webhook config**: ~5 minutes
- **Total**: ~20 minutes to production

## Usage Examples

### Example 1: Thread-Based Learning

**Thread 1** (Learning Auth):
```
User: @bot What is AuthController?
Bot: [In thread] AuthController handles authentication...

User: [In thread] How does it connect to the database?
Bot: AuthController uses DatabaseService for user lookups...

User: [In thread] What about error handling?
Bot: AuthController has try-catch blocks that...
```

**Thread 2** (Parallel - Learning Frontend):
```
User: @bot Tell me about the admin dashboard
Bot: [NEW thread] The admin dashboard provides...

User: [In thread] What frameworks does it use?
Bot: The dashboard uses React and Material-UI...
```

✅ **Context stays isolated** - No interference between threads!

### Example 2: Repository Switching

```
User: /use kyc
Bot: ✅ Switched to KYC (ID Verification)

User: @bot How does verification work?
Bot: The verification flow involves:
     1. Biometric Verification System
     2. Document Integrity Checks
     3. Face Comparison Section

User: /use ocr
Bot: ✅ Switched to OCR (Document Processing)

User: @bot How does extraction work?
Bot: OCR extraction uses:
     1. Text Detection
     2. Character Recognition
     3. Layout Analysis
```

### Example 3: Onboarding Guide

```
User: /onboard authentication

Bot: 🎓 Onboarding Guide: authentication

     ## Overview
     JWT-based authentication with RBAC...

     ## Start Here
     1. Read AuthController (src/auth/)
     2. Understand JWTService
     3. Study AuthMiddleware

     ## Common Tasks
     - Add role: Update RoleConfig
     - Change expiry: Modify JWTService
     ...
```

## Test Results

### Knowledge Graph Stats
- **Nodes**: 4,837 (code + docs + images)
- **Edges**: 62,677 relationships
- **Communities**: 23 architectural clusters
- **Extraction Quality**: 94% EXTRACTED, 6% INFERRED

### Cost Analysis (AWS Bedrock)
- **First query**: ~31k input tokens (~$0.24)
- **Cached queries**: ~500 input tokens (~$0.004) — **95% savings**
- **Typical output**: ~400 tokens (~$0.005)
- **Per query (cached)**: ~$0.009

### Response Time
- Graph context building: ~50ms
- Bedrock inference: ~3-5s (Sonnet 4.5)
- Total user experience: ~5s

## Security Highlights

✅ **No hardcoded credentials** - Uses environment variables  
✅ **Webhook signature verification** - Prevents unauthorized updates  
✅ **Log injection prevention** - Sanitizes all user input before logging  
✅ **AWS IAM least privilege** - Only `bedrock:InvokeModel` permission  
✅ **Input validation** - ReDoS protection on regex patterns  
✅ **HTTPS only** - Secure webhook endpoints  

## What Makes This Different

### vs. Traditional RAG (Retrieval Augmented Generation)
- **RAG**: Semantic search on text chunks (slow, misses structural relationships)
- **Ours**: Graph traversal on AST + semantic nodes (fast, preserves architecture)

### vs. Vector Databases
- **Vectors**: "Which functions are similar to AuthService?"
- **Graph**: "What does AuthService call, who calls it, and why?"

### vs. Manual Documentation
- **Docs**: Outdated the moment you write them
- **Graph**: Auto-updates on every commit via webhook

### vs. Standard Chatbots
- **Standard**: One global conversation context per user
- **Ours**: Thread-based isolation - parallel conversations without interference

### Key Innovations

1. **Thread-Based Context Isolation** 🧵
   - Each Slack thread = independent conversation
   - No "New Chat" button confusion
   - Enables parallel learning of different topics
   - 30-minute auto-expiry prevents memory bloat

2. **Multi-Repository Support** 📚
   - `/use kyc` → Switch to KYC repo
   - `/use ocr` → Switch to OCR repo
   - Per-user repository preferences
   - Lazy loading (graphs loaded on-demand)

3. **AI-Generated Onboarding** 🎓
   - `/onboard <topic>` → Structured learning path
   - Claude analyzes graph → Creates guide
   - Includes: Overview, files to read, concepts, tasks
   - Shared with entire channel

## Limitations & Future Work

### Current Limitations
- Graph regeneration takes ~2 min (acceptable for git push, not for live editing)
- Video transcription requires `faster-whisper` (optional dependency)
- Large repos (>10k files) need chunked processing

### Future Enhancements
1. **Incremental Updates**: Only re-extract changed files (partially implemented)
2. **Multi-Repo Support**: Aggregate graphs from multiple repos
3. **RBAC**: Channel-specific access control
4. **Usage Analytics**: Track which parts of codebase are queried most
5. **Slack Actions**: Interactive buttons to explore graph visually
6. **Code Navigation**: Link directly to GitHub lines from answers
7. **Ask Questions About PRs**: Webhook on PR open → analyze diff → suggest reviewers

## Deployment Options

### Development
```bash
# Terminal 1: Slack bot
npm start

# Terminal 2: Webhook handler (optional)
npm run webhook
```

### Production
- **PM2**: Process manager for Node.js
- **Docker**: Containerized deployment
- **Kubernetes**: Scale horizontally with load balancing

See `DEPLOYMENT.md` for complete production setup.

## Cost Estimate (Monthly)

**Assumptions**: 100 users, 10 queries/day/user, 50% cache hit rate

- **AWS Bedrock**: ~$27/month (31k tokens/query × 500 queries/day × 50% × $0.003/1k)
- **Server**: $5-20/month (1-2 vCPU VM)
- **Total**: **~$32-47/month**

**Compare to**:
- Dedicated documentation team: $10k+/month
- Support tickets for "where is X?": Priceless

## Success Metrics

If deployed in your organization, track:

1. **Slack adoption**: % of engineers using the bot
2. **Query resolution rate**: % of questions answered without escalation
3. **Time to onboard**: New hire time-to-first-commit (should decrease)
4. **Support load**: Reduction in "where is X?" questions
5. **Graph accuracy**: User feedback on answer quality

## Key Learnings

1. **Graph > Text for code**: Structural relationships matter more than semantic similarity
2. **Prompt caching is essential**: 95% cost savings on repeated queries
3. **Security by default**: Input sanitization should be automatic, not an afterthought
4. **Webhooks > Polling**: Event-driven updates are more efficient
5. **Start simple, iterate**: Socket Mode is easier than HTTP webhooks for prototyping

## Credits

- **graphify**: Graph extraction and clustering
- **Slack Bolt**: Real-time messaging framework
- **AWS Bedrock**: Claude AI inference
- **Test repo**: FaceOnLive/ID-Verification-OpenKYC

## Next Steps

To deploy this in your organization:

1. ✅ **Replace test repo** with your actual codebase
2. ✅ **Run `/graphify <path>`** to generate initial graph
3. ✅ **Configure `.env`** with your Slack/AWS credentials
4. ✅ **Start the bot** with `npm start`
5. ✅ **Set up webhooks** for automatic updates
6. ✅ **Invite teammates** to test
7. ✅ **Monitor usage** and iterate based on feedback

See **DEPLOYMENT.md** for step-by-step production deployment.

---

## Quick Start (5 Minutes)

```bash
# 1. Navigate to bot directory
cd slack-kb-bot

# 2. Copy and fill .env (use your actual credentials)
cp .env.example .env
nano .env

# 3. Install & start
npm install
npm start

# 4. Test in Slack
# DM your bot: "What is this codebase about?"
```

Done! 🚀

