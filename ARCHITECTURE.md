# System Architecture

Complete technical architecture of the Knowledge Base Slack Bot system.

## High-Level Overview

```
┌─────────────────────────────────────────────────────────────┐
│                     YOUR CODEBASE                            │
│  (GitHub/GitLab: ID-Verification-OpenKYC)                   │
└────────────┬───────────────────────────────┬────────────────┘
             │                               │
             │ git clone                     │ git push (webhook)
             ↓                               ↓
    ┌────────────────┐            ┌──────────────────┐
    │  graphify CLI  │            │ Webhook Handler  │
    │   (Python)     │            │   (Node.js)      │
    └────────┬───────┘            └────────┬─────────┘
             │                             │
             │ generates                   │ triggers
             ↓                             ↓
    ┌─────────────────────────────────────────────┐
    │          graph.json                         │
    │   (4,837 nodes, 62,677 relationships)      │
    └──────────────────┬──────────────────────────┘
                       │
                       │ loaded by
                       ↓
    ┌───────────────────────────────────────────┐
    │          Slack Bot Core                    │
    │         (Node.js + Socket Mode)            │
    │                                            │
    │  ┌──────────────────────────────────┐    │
    │  │   graphService.js                │    │
    │  │   - Load graph                   │    │
    │  │   - Search nodes                 │    │
    │  │   - BFS traversal                │    │
    │  │   - Build context                │    │
    │  └──────────────────────────────────┘    │
    │                                            │
    │  ┌──────────────────────────────────┐    │
    │  │   bedrockService.js              │    │
    │  │   - Query Claude                 │    │
    │  │   - Prompt caching               │    │
    │  │   - Token tracking               │    │
    │  └──────────────────────────────────┘    │
    └───────────────────┬───────────────────────┘
                        │
                        │ queries
                        ↓
    ┌───────────────────────────────────────────┐
    │        AWS Bedrock (Claude API)           │
    │     (Sonnet 4.5 - us-east-1)             │
    └───────────────────┬───────────────────────┘
                        │
                        │ returns answer
                        ↓
    ┌───────────────────────────────────────────┐
    │              Slack Workspace               │
    │   Users ──> @mention or DM ──> Bot        │
    └───────────────────────────────────────────┘
```

## Component Details

### 1. Graph Generation (graphify)

**Tech**: Python 3.8+  
**Location**: ID-Verification-OpenKYC/graphify-out/  
**Process**:

```
1. File Detection
   ├─ Code files (.js, .py, .ts) → AST extraction
   ├─ Docs (.md, .txt) → Semantic extraction (Claude vision)
   ├─ Images (.png, .jpg) → Vision extraction (Claude vision)
   └─ PDFs → Text extraction + semantic parsing

2. Extraction
   ├─ AST: 7,939 nodes (imports, functions, classes)
   ├─ Semantic: 71 nodes (concepts, UI elements)
   └─ Relationships: 90,586 edges (calls, references, contains)

3. Graph Building
   ├─ Merge AST + Semantic
   ├─ Deduplicate nodes by ID
   └─ Build NetworkX graph

4. Clustering
   ├─ Louvain community detection
   ├─ 23 communities identified
   └─ Cohesion scoring (0.01-1.0)

5. Output
   ├─ graph.json (raw data)
   ├─ graph.html (interactive viz)
   └─ GRAPH_REPORT.md (analysis)
```

### 2. Slack Bot (Node.js)

**Tech**: @slack/bolt v4.7, Socket Mode  
**Port**: None (WebSocket)  
**Files**:
- `index.js` - Main app, event handlers
- `graphService.js` - Graph operations
- `bedrockService.js` - Claude integration

**Flow**:

```
User message
    ↓
1. Event received (Socket Mode)
    ↓
2. shouldProcessMessage()?
    ├─ DM? → Yes
    ├─ @mention? → Yes
    └─ Otherwise → No (ignore)
    ↓
3. Send "thinking..." message
    ↓
4. graphService.buildContext(question)
    ├─ searchNodes() - Find relevant nodes
    ├─ getNeighbors() - BFS depth=2
    └─ Format as markdown context
    ↓
5. bedrockService.query(question, context)
    ├─ Build prompt with system + user messages
    ├─ Set cache_control on system + context
    ├─ InvokeModelCommand → Bedrock
    └─ Parse response
    ↓
6. Update "thinking..." with answer
    ↓
7. Log token usage (cache hit/miss)
```

### 3. Graph Service

**API**:

```javascript
class GraphService {
  load()                    // Load graph.json
  getSummary()              // High-level overview
  searchNodes(query, limit) // Keyword search
  getNeighbors(id, depth)   // BFS traversal
  getCommunity(id)          // Cluster details
  buildContext(query)       // Full context assembly
}
```

**Search Algorithm**:

```
Input: "verification system"
    ↓
1. Tokenize: ["verification", "system"]
    ↓
2. Score each node:
   - Label match: +3 points
   - Source file match: +1 point
    ↓
3. Sort by score, take top 15
    ↓
4. For each node:
   - Get immediate neighbors (edges)
   - Include source file, type, relationships
    ↓
5. Return formatted context (~4KB)
```

### 4. Bedrock Service

**API**:

```javascript
class BedrockService {
  query(question, context)  // Send to Claude
  generateThinkingMessage() // Placeholder text
}
```

**Request Format**:

```json
{
  "anthropic_version": "bedrock-2023-05-31",
  "max_tokens": 4096,
  "temperature": 0.7,
  "system": [
    {
      "type": "text",
      "text": "You are a knowledge assistant...",
      "cache_control": {"type": "ephemeral"}
    }
  ],
  "messages": [
    {
      "role": "user",
      "content": [
        {
          "type": "text",
          "text": "# Context\n<graph>...\n\n# Question\n...",
          "cache_control": {"type": "ephemeral"}
        }
      ]
    }
  ]
}
```

**Caching**:
- System prompt (500 tokens) → Cached
- Graph context (30k tokens) → Cached
- User question (50 tokens) → Not cached
- **Cache TTL**: 5 minutes
- **Cache hit**: 95% cost reduction

### 5. Webhook Handler (Optional)

**Tech**: Express.js  
**Port**: 3001 (HTTP)  
**Endpoints**:
- `POST /webhook/github` - GitHub push events
- `POST /webhook/gitlab` - GitLab push events
- `GET /health` - Health check

**Security**:

```
Request
    ↓
1. Verify signature (HMAC-SHA256)
   GitHub: X-Hub-Signature-256
   GitLab: X-GitLab-Token
    ↓
2. Check event type
   GitHub: X-GitHub-Event == "push"
   GitLab: X-GitLab-Event == "Push Hook"
    ↓
3. Extract payload.ref (branch)
    ↓
4. Trigger graph update (async)
    ├─ git pull
    ├─ python3 -m graphify --update
    └─ Notify Slack on completion
```

## Data Flow

### Query Path (Detailed)

```
1. User: "What does the verification service do?"
   └─ Slack event: message.im or app_mention

2. index.js: app.event('message')
   └─ Extracts question text
   └─ Calls graphService.buildContext()

3. graphService.buildContext()
   ├─ searchNodes("verification service", 15)
   │  ├─ Tokenize: ["verification", "service"]
   │  ├─ Score 4,837 nodes
   │  ├─ Sort & filter top 15
   │  └─ Return: [
   │       {id: "verificationservice_constructor", label: "VerificationService", ...},
   │       {id: "verification_verifyidentity", label: "verifyIdentity()", ...},
   │       ...
   │     ]
   │
   ├─ For each node, get neighbors (BFS depth=2)
   │  ├─ Find edges where source=node or target=node
   │  ├─ Add neighbor nodes to subgraph
   │  └─ Track relationships (calls, implements, etc.)
   │
   └─ Format as markdown:
      ```
      # ID-Verification-OpenKYC Knowledge Graph
      
      ## Relevant Components
      
      ### VerificationService
      - Source: functions/src/services/verification.service.js
      - Type: code
      - Connected to:
        - ApiService (uses)
        - WebhookService (notifies)
        - verifyIdentity() (implements)
      ...
      ```

4. bedrockService.query(question, context)
   ├─ Build prompt:
   │  ├─ System: "You are a knowledge assistant..."
   │  └─ User: "<context>\n\n# Question\n<question>"
   │
   ├─ Add cache markers:
   │  ├─ System → cache_control: ephemeral
   │  └─ Context → cache_control: ephemeral
   │
   ├─ InvokeModelCommand
   │  ├─ modelId: "us.anthropic.claude-sonnet-4-5-..."
   │  ├─ body: JSON.stringify(payload)
   │  └─ Send to Bedrock us-east-1
   │
   └─ Parse response:
      ├─ Extract content[0].text
      ├─ Log token usage
      └─ Return answer

5. index.js: Update Slack message
   ├─ Replace "thinking..." with answer
   ├─ Add token usage footer
   └─ User sees final response

Total latency: ~3-5 seconds
```

### Update Path (Webhook)

```
1. Developer: git push origin main
   └─ GitHub triggers webhook

2. POST /webhook/github
   ├─ Verify HMAC signature
   ├─ Check X-GitHub-Event == "push"
   └─ Extract payload.ref

3. webhookHandler.updateGraph(payload)
   ├─ cd ID-Verification-OpenKYC
   ├─ git pull
   ├─ python3 -m graphify --update
   │  ├─ Detect changed files (diff vs manifest)
   │  ├─ Re-extract only changed files
   │  ├─ Merge with cached results
   │  └─ Write new graph.json
   └─ Notify Slack: "Graph updated"

4. Next query automatically uses new graph
   (graphService reloads on file change detection)

Update latency: ~2 minutes
```

## Scaling Considerations

### Current Limits

| Component | Limit | Bottleneck |
|-----------|-------|------------|
| Graph size | ~10k nodes | Memory (200MB for 10k nodes) |
| Concurrent queries | ~10/sec | Bedrock rate limit |
| Slack users | Unlimited | Bedrock throughput |
| Webhook updates | 1/min | graphify regeneration time |

### Horizontal Scaling

```
┌──────────────┐
│  Load Bal.   │
└──────┬───────┘
       ├─────────────┬─────────────┐
       ↓             ↓             ↓
   ┌─────┐      ┌─────┐      ┌─────┐
   │Bot 1│      │Bot 2│      │Bot 3│
   └──┬──┘      └──┬──┘      └──┬──┘
      └─────────────┴─────────────┘
                   ↓
           ┌──────────────┐
           │ Shared Graph │
           │   (S3/EFS)   │
           └──────────────┘
```

**Strategy**:
1. Move graph.json to shared storage (S3, EFS)
2. Deploy multiple bot instances
3. Use Redis for caching graph queries
4. Bedrock scales automatically (pay-per-use)

### Vertical Scaling

| Optimization | Improvement |
|--------------|-------------|
| Graph indexing (embeddings) | 10x faster search |
| Redis cache for graph queries | 100x faster repeats |
| Bedrock batch API | 2x throughput |
| Precompute common queries | Instant for FAQs |

## Security Architecture

```
┌─────────────────────────────────────────┐
│          Attack Surface                  │
├─────────────────────────────────────────┤
│ 1. Slack API                            │
│    ├─ OAuth tokens (bot, app)          │
│    ├─ Signing secret                    │
│    └─ Mitigation: Socket Mode (no HTTP)│
│                                         │
│ 2. AWS Bedrock                          │
│    ├─ Access keys                       │
│    └─ Mitigation: IAM least privilege   │
│                                         │
│ 3. Webhook endpoint                     │
│    ├─ HMAC signature required           │
│    ├─ Rate limiting                     │
│    └─ Input sanitization                │
│                                         │
│ 4. Graph data                           │
│    ├─ May contain sensitive file names  │
│    └─ Mitigation: .graphifyignore       │
└─────────────────────────────────────────┘
```

## Monitoring Points

```
1. Application Metrics
   ├─ Query latency (p50, p95, p99)
   ├─ Error rate (4xx, 5xx)
   ├─ Cache hit rate
   └─ Active users

2. Infrastructure Metrics
   ├─ Memory usage
   ├─ CPU usage
   └─ Disk I/O

3. Cost Metrics
   ├─ Bedrock API calls
   ├─ Token usage (input/output)
   └─ Cache read rate

4. Business Metrics
   ├─ Questions per day
   ├─ Unique users
   ├─ Top queried topics
   └─ User satisfaction (reactions)
```

## Disaster Recovery

### Backup Strategy

```
Daily:
  ├─ graph.json → S3 (versioned)
  ├─ .env (encrypted) → Secrets Manager
  └─ conversation logs → CloudWatch Logs

Weekly:
  └─ Full codebase snapshot → S3
```

### Recovery Procedures

**Scenario 1: Bot crashes**
```bash
pm2 restart slack-kb-bot
# Or: docker restart slack-kb-bot
```

**Scenario 2: Corrupted graph**
```bash
cd ID-Verification-OpenKYC
python3 -m graphify . --no-cache
# Regenerate from scratch
```

**Scenario 3: AWS credentials leaked**
```bash
# 1. Rotate immediately in AWS console
# 2. Update .env or Secrets Manager
# 3. Restart bot
pm2 restart slack-kb-bot
```

**Scenario 4: Complete server failure**
```bash
# 1. Provision new server
# 2. Restore .env from backup
# 3. Clone repo
# 4. Restore graph.json from S3
# 5. Deploy bot
```

**RTO (Recovery Time Objective)**: < 15 minutes  
**RPO (Recovery Point Objective)**: < 1 day

## Future Architecture

### Phase 2: Multi-Repo Support

```
┌──────────┐  ┌──────────┐  ┌──────────┐
│  Repo A  │  │  Repo B  │  │  Repo C  │
└────┬─────┘  └────┬─────┘  └────┬─────┘
     │            │            │
     └────────────┴────────────┘
                  ↓
          ┌──────────────┐
          │ Graph Merger │
          └──────┬───────┘
                 ↓
         ┌───────────────┐
         │ Unified Graph │
         └───────────────┘
```

### Phase 3: Interactive Graph Explorer

```
Slack → Bot → Answer + [Explore Button]
                        ↓
                  Opens modal with:
                  - Clickable graph view
                  - Zoom to node
                  - Filter by community
                  - Export subgraph
```

### Phase 4: CI/CD Integration

```
PR opened
    ↓
GitHub Action:
  1. graphify diff
  2. "This PR touches: AuthService, UserModel"
  3. Suggest reviewers with most commits in those areas
  4. Post to PR comments
```

---

**For implementation details, see:**
- `README.md` - Usage guide
- `DEPLOYMENT.md` - Production setup
- `TEST_GUIDE.md` - Testing procedures
- `SUMMARY.md` - Project overview

