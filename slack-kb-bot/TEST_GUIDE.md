# Testing Guide

Quick guide to test all components before going to production.

## Prerequisites

✅ `.env` file configured with valid credentials  
✅ `graph.json` exists and is accessible  
✅ Dependencies installed (`npm install`)  

## Test 1: Graph Loading

```bash
node -e "
const GraphService = require('./graphService');
const graph = new GraphService(process.env.GRAPH_PATH || '../ID-Verification-OpenKYC/graphify-out/graph.json');
graph.load();
console.log('✅ Graph loaded:', graph.graph.nodes.length, 'nodes');
"
```

**Expected**: `✅ Graph loaded: 4837 nodes`

## Test 2: Graph Query

```bash
node -e "
const GraphService = require('./graphService');
const graph = new GraphService(process.env.GRAPH_PATH || '../ID-Verification-OpenKYC/graphify-out/graph.json');
graph.load();
const results = graph.searchNodes('verification', 5);
console.log('✅ Search results:', results.length);
results.forEach(n => console.log('  -', n.label || n.id));
"
```

**Expected**: List of nodes related to "verification"

## Test 3: AWS Bedrock Connection

```bash
node -e "
require('dotenv').config();
const BedrockService = require('./bedrockService');
const bedrock = new BedrockService({
  region: process.env.AWS_REGION,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
});

(async () => {
  try {
    const result = await bedrock.query(
      'Hello, can you respond with just OK?',
      'Test context'
    );
    console.log('✅ Bedrock response:', result.answer.substring(0, 50));
    console.log('✅ Token usage:', result.usage.input_tokens, 'in,', result.usage.output_tokens, 'out');
  } catch (e) {
    console.error('❌ Bedrock error:', e.message);
    process.exit(1);
  }
})();
"
```

**Expected**: Claude response + token counts

## Test 4: Full Integration (Without Slack)

```bash
node -e "
require('dotenv').config();
const GraphService = require('./graphService');
const BedrockService = require('./bedrockService');

const graph = new GraphService(process.env.GRAPH_PATH);
const bedrock = new BedrockService({
  region: process.env.AWS_REGION,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
});

(async () => {
  try {
    graph.load();
    const context = graph.buildContext('What is the verification system?');
    console.log('✅ Context built:', context.length, 'characters');
    
    const result = await bedrock.query('Explain the verification system in one sentence', context);
    console.log('✅ Answer:', result.answer);
  } catch (e) {
    console.error('❌ Error:', e.message);
    process.exit(1);
  }
})();
"
```

**Expected**: One-sentence explanation referencing graph components

## Test 5: Slack Bot (Live Test)

### Start the bot

```bash
npm start
```

**Expected output**:
```
Loading graph from ../ID-Verification-OpenKYC/graphify-out/graph.json...
Graph loaded: 4837 nodes, 62677 edges, 0 communities
✅ Knowledge graph loaded successfully
⚡️ Slack bot is running!
📊 Graph loaded with:
   - 4837 nodes
   - 62677 edges
   - 0 communities

💡 Ready to answer questions about the ID-Verification-OpenKYC codebase!
```

### Test in Slack

1. **DM Test**: Open Slack and send a DM to your bot
   ```
   What components are involved in verification?
   ```
   
2. **Mention Test**: In a channel where the bot is added:
   ```
   @KnowledgeBot explain the API service layer
   ```

**Expected**: Bot responds with context from the graph

## Test 6: Webhook Handler (Optional)

### Start webhook server

```bash
# Terminal 1
npm run webhook
```

**Expected**: `🌐 Webhook server listening on port 3001`

### Test with curl

```bash
# Terminal 2
curl -X POST http://localhost:3001/health
```

**Expected**: `{"status":"ok"}`

### Test GitHub webhook simulation

```bash
curl -X POST http://localhost:3001/webhook/github \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: push" \
  -d '{
    "ref": "refs/heads/main",
    "commits": [{"id": "test123", "message": "test commit"}]
  }'
```

**Expected**: `{"message":"Webhook received, update triggered"}`

**Note**: Real webhook will verify signature - this test will fail signature check but shows the endpoint is reachable.

## Common Issues

### Issue: "Graph not loaded"
**Fix**: Check `GRAPH_PATH` in `.env` points to correct location

### Issue: "AWS AccessDenied"
**Fix**: 
1. Verify IAM policy includes `bedrock:InvokeModel`
2. Check model access is enabled in Bedrock console
3. Confirm credentials are correct

### Issue: "Slack bot not responding"
**Fix**:
1. Verify Socket Mode is enabled
2. Check `SLACK_APP_TOKEN` is correct (starts with `xapp-`)
3. Ensure bot has required OAuth scopes
4. Check bot is added to the channel (for mentions)

### Issue: "Module not found"
**Fix**: Run `npm install` to install dependencies

### Issue: "Port already in use"
**Fix**: 
```bash
# Find process using port 3000
lsof -ti:3000 | xargs kill -9

# Or use different port
PORT=3001 npm start
```

## Smoke Test Script

Run all tests at once:

```bash
#!/bin/bash

echo "🧪 Running smoke tests..."

echo ""
echo "Test 1: Graph loading..."
node -e "const g = require('./graphService'); const gs = new g('../ID-Verification-OpenKYC/graphify-out/graph.json'); gs.load(); console.log('✅ Pass');" || echo "❌ Fail"

echo ""
echo "Test 2: Graph query..."
node -e "const g = require('./graphService'); const gs = new g('../ID-Verification-OpenKYC/graphify-out/graph.json'); gs.load(); const r = gs.searchNodes('api'); console.log('✅ Pass -', r.length, 'results');" || echo "❌ Fail"

echo ""
echo "Test 3: Bedrock connection..."
node -e "require('dotenv').config(); const B = require('./bedrockService'); const b = new B({region: process.env.AWS_REGION, accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY}); b.query('Say OK', 'test').then(() => console.log('✅ Pass')).catch(e => console.log('❌ Fail:', e.message));"

echo ""
echo "✅ Smoke tests complete"
```

Save as `test.sh`, make executable, and run:

```bash
chmod +x test.sh
./test.sh
```

## Load Testing (Optional)

To test Bedrock rate limits and caching:

```bash
# Install artillery
npm install -g artillery

# Create test config
cat > load-test.yml <<EOF
config:
  target: "http://localhost:3000"
  phases:
    - duration: 60
      arrivalRate: 5
scenarios:
  - name: "Slack query simulation"
    flow:
      - post:
          url: "/test-endpoint"
          json:
            question: "What is the verification system?"
EOF

# Run test
artillery run load-test.yml
```

**Expected**: ~5 queries/second with cached responses <500ms

## Performance Benchmarks

| Operation | Time | Notes |
|-----------|------|-------|
| Graph load | ~200ms | One-time on startup |
| Graph search | ~10ms | BFS traversal |
| Context build | ~50ms | 15 nodes + neighbors |
| Bedrock (uncached) | ~4s | 31k tokens |
| Bedrock (cached) | ~3s | 500 tokens (cache hit) |
| **Total (first)** | **~4.3s** | Cold start |
| **Total (cached)** | **~3.1s** | Warm queries |

## Security Testing

### Test 1: Webhook Signature Verification

```bash
# Should fail without signature
curl -X POST http://localhost:3001/webhook/github \
  -H "Content-Type: application/json" \
  -d '{"ref":"refs/heads/main"}'

# Expected: 401 Unauthorized
```

### Test 2: Input Sanitization

Test that malicious input doesn't break logging:

```bash
# Newline injection attempt
curl -X POST http://localhost:3001/webhook/github \
  -H "Content-Type: application/json" \
  -H "X-GitHub-Event: push\nMALICIOUS" \
  -d '{"ref":"refs/heads/main\nFAKE_LOG"}'

# Check logs don't contain fake entry
```

### Test 3: Graph Query Injection

Test that special characters in queries are handled safely:

In Slack, try:
```
@Bot what is ${process.env.AWS_SECRET_ACCESS_KEY}
@Bot <script>alert('xss')</script>
@Bot '; DROP TABLE users; --
```

All should be treated as normal queries, not executed.

## Pre-Deployment Checklist

Before deploying to production:

- [ ] All smoke tests pass
- [ ] Bedrock connection works
- [ ] Slack bot responds in <5s
- [ ] Webhook signature verification works
- [ ] `.env` file is NOT committed
- [ ] AWS IAM policy is least-privilege
- [ ] Logs don't contain sensitive data
- [ ] Error messages don't leak internals
- [ ] Rate limiting is configured
- [ ] Monitoring/alerts are set up
- [ ] Backup/restore procedure documented

## Next Steps

After all tests pass:

1. ✅ Run `npm start` in production environment
2. ✅ Invite team to Slack channel
3. ✅ Share usage examples
4. ✅ Monitor first week of usage
5. ✅ Collect feedback and iterate

---

**Need help?** Check `README.md` and `DEPLOYMENT.md` for more details.
