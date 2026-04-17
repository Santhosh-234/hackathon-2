# Thread-Based Conversations & Multi-Repo Support

## 🎯 New Features Implemented

### 1. **Thread-Based Context Isolation** 🧵
- Each Slack thread maintains its own conversation context
- New top-level messages start fresh conversations
- Follow-up questions in threads continue that conversation
- Enables parallel conversations across different threads

### 2. **Multi-Repository Support** 📚
- Switch between different codebases (KYC, OCR, etc.)
- Each user can set their active repository
- Repository context persists across conversations
- Easy to add new repositories via configuration

### 3. **Slash Commands** ⚡
- `/use [repo]` - Switch between repositories
- `/onboard <topic>` - Generate learning paths for specific areas
- `/graph-info` - Show graph statistics (existing)

---

## 📊 How Thread-Based Context Works

### Before (User-Based Context)
```
Problem: All messages from a user shared ONE context

User in #backend: "@bot What is AuthController?"
Bot: "AuthController handles authentication..."

User in #frontend: "@bot Tell me about the dashboard"
Bot: "Based on AuthController..." ❌ WRONG CONTEXT!
```

### After (Thread-Based Context)
```
Solution: Each thread has INDEPENDENT context

User in #backend: "@bot What is AuthController?"
Bot: [Creates thread] "AuthController handles authentication..."
    └─ User: "How does it connect to DB?"
       Bot: "AuthController connects via DatabaseService..." ✅

User in #frontend: "@bot Tell me about the dashboard"  
Bot: [NEW thread] "The admin dashboard provides..." ✅
    └─ User: "What frameworks does it use?"
       Bot: "The dashboard uses React and..." ✅
```

### Thread Key Structure

```javascript
// Thread identification
const threadKey = `${channel}-${thread_ts}`;

// Example:
// New message: "C01234567-1234567890.123456"
//               ↑          ↑
//            channel    message timestamp

// Reply in thread: "C01234567-1234567890.123456"
//                   ↑          ↑
//                channel    SAME thread timestamp
```

### Memory Architecture

```javascript
// OLD: One context per user
conversationHistory = Map {
  'U01234567' => [history] // Single conversation for user
}

// NEW: One context per thread
conversationHistory = Map {
  'C0123-1234.567' => [  // Thread 1: Auth discussion
    { role: 'user', content: 'What is AuthController?' },
    { role: 'assistant', content: 'AuthController...' },
    { role: 'user', content: 'How does it work?' },
    { role: 'assistant', content: 'It works by...' }
  ],
  'C0123-9876.543' => [  // Thread 2: Dashboard discussion
    { role: 'user', content: 'Tell me about dashboard' },
    { role: 'assistant', content: 'The dashboard...' }
  ]
}
```

---

## 🔄 Multi-Repository Support

### Configuration (`repositories.json`)

```json
{
  "repositories": {
    "kyc": {
      "name": "ID-Verification-OpenKYC",
      "displayName": "KYC (ID Verification)",
      "graphPath": "../ID-Verification-OpenKYC/graphify-out/graph.json",
      "description": "Identity verification system with document validation",
      "aliases": ["kyc", "id-verification", "verification", "idkit"]
    },
    "ocr": {
      "name": "OCR-Docs",
      "displayName": "OCR (Document Processing)",
      "graphPath": "../OCR-Docs/graphify-out/graph.json",
      "description": "Optical character recognition for documents",
      "aliases": ["ocr", "documents", "extraction", "text-recognition"]
    }
  },
  "default": "kyc"
}
```

### How It Works

1. **User switches repo**: `/use ocr`
2. **Bot loads graph**: If not already cached, loads `OCR-Docs/graphify-out/graph.json`
3. **Updates user context**: Stores `userRepositories.set(userId, graphService)`
4. **All questions use new context**: Future questions query OCR graph

### Architecture

```javascript
// Repository management
const graphServices = new Map();
graphServices.set('kyc', kycGraphService);
graphServices.set('ocr', ocrGraphService);

const userRepositories = new Map();
userRepositories.set('U01234567', {
  name: 'OCR (Document Processing)',
  graphService: ocrGraphService
});

// When answering questions
function getGraphService(userId) {
  const userRepo = userRepositories.get(userId);
  return userRepo ? userRepo.graphService : defaultGraphService;
}
```

---

## ⚡ Slash Commands

### `/use` - Repository Switcher

**Usage:**
```
/use                → Show current repo and list all available
/use kyc            → Switch to KYC repository
/use ocr            → Switch to OCR repository
/use verification   → Alias for KYC
```

**Example Flow:**
```
User: /use
Bot: 📚 Current Repository: KYC (ID Verification)
     
     Available Repositories:
     • /use kyc - KYC (ID Verification)
       Identity verification system with document validation
       Aliases: kyc, id-verification, verification, idkit
     
     • /use ocr - OCR (Document Processing)
       Optical character recognition for documents
       Aliases: ocr, documents, extraction

User: /use ocr
Bot: ✅ Switched to OCR (Document Processing)
     
     Optical character recognition for documents
     
     You can now ask questions about this codebase!

User: @bot What is this project?
Bot: [Answers about OCR, not KYC] ✅
```

**Implementation:**
```javascript
app.command('/use', async ({ command, ack, respond }) => {
  const repoName = command.text.trim().toLowerCase();
  
  // Find repo by name or alias
  const matchedRepo = findRepository(repoName);
  
  // Load graph if not cached
  if (!graphServices.has(repoName)) {
    const graphService = new GraphService(matchedRepo.graphPath);
    graphService.load();
    graphServices.set(repoName, graphService);
  }
  
  // Set as active for user
  setUserRepository(command.user_id, repoName, graphServices.get(repoName));
  
  await respond({ text: `✅ Switched to ${matchedRepo.displayName}` });
});
```

---

### `/onboard` - Learning Path Generator

**Usage:**
```
/onboard authentication    → Learn about auth system
/onboard verification flow → Understand verification
/onboard database          → Database architecture
/onboard frontend          → Frontend overview
```

**Example Output:**
```
User: /onboard authentication

Bot: 🎓 Onboarding Guide: authentication

     ## Overview
     The authentication system uses JWT tokens with role-based access control.
     It handles user login, session management, and permission verification.

     ## Start Here
     1. Read AuthController (src/auth/AuthController.js)
        - Entry point for all auth operations
        - Handles login, logout, token refresh
     
     2. Understand JWTService (src/auth/JWTService.js)
        - Token generation and validation
        - Signing/verification logic
     
     3. Study AuthMiddleware (src/middleware/AuthMiddleware.js)
        - Request interception
        - Token validation on each request

     ## Key Concepts
     • Token-based authentication (JWT)
     • Role-Based Access Control (RBAC)
     • Session management via Redis
     • Middleware chain for auth checks

     ## Common Tasks
     • Add new user role: Update RoleConfig
     • Change token expiry: Modify JWTService.EXPIRY
     • Add OAuth provider: Extend AuthController.loginWithProvider()
     • Debug auth failures: Check AuthMiddleware logs

     ## Related Reading
     • UserService - User data management
     • RoleService - Permission management
     • SessionService - Session storage
```

**How It Works:**
1. User specifies topic (e.g., "authentication")
2. Bot searches graph for relevant components
3. Finds: AuthController, JWTService, AuthMiddleware, etc.
4. Sends list to Claude with prompt: "Generate onboarding guide"
5. Claude creates structured learning path
6. Bot posts guide to channel (visible to everyone)

**Implementation:**
```javascript
app.command('/onboard', async ({ command, ack, respond }) => {
  const topic = command.text.trim();
  
  // Search graph for relevant components
  const relevantNodes = activeGraphService.searchNodes(topic, 15);
  
  // Build context for Claude
  let context = `Generate onboarding guide for: ${topic}\n\n`;
  context += `Relevant components:\n`;
  relevantNodes.forEach(node => {
    context += `• ${node.label} (${node.source_file})\n`;
  });
  
  // Query Claude
  const { answer } = await bedrockService.query(
    `Create structured onboarding guide`,
    context,
    [] // No conversation history
  );
  
  // Post to channel (everyone can see)
  await respond({
    text: `🎓 Onboarding Guide: ${topic}\n\n${answer}`,
    response_type: 'in_channel'
  });
});
```

---

## 🎨 User Experience Improvements

### Before: Single Global Context

**Problems:**
❌ Switching topics lost previous context  
❌ Multiple people asking questions interfered  
❌ Had to use "New Chat" button frequently  
❌ Couldn't have parallel conversations  

### After: Thread-Based Context

**Benefits:**
✅ Each thread maintains its own context  
✅ Multiple parallel conversations  
✅ Clean organization (related Q&A in threads)  
✅ No "New Chat" button needed  
✅ Multiple users don't interfere  

### Visual Comparison

**Old Behavior:**
```
Channel #engineering
│
├─ User1: @bot What is AuthController?
│  └─ Bot: AuthController handles authentication...
│
├─ User2: @bot Tell me about the database
│  └─ Bot: Based on AuthController... ❌ Wrong context!
│
└─ User1: How does it connect to DB?
   └─ Bot: Based on the database... ❌ Lost original context!
```

**New Behavior:**
```
Channel #engineering
│
├─ User1: @bot What is AuthController?
│  └─ [Thread 1] 🧵
│     ├─ Bot: AuthController handles authentication...
│     ├─ User1: How does it connect to DB?
│     └─ Bot: AuthController uses DatabaseService... ✅
│
└─ User2: @bot Tell me about the database
   └─ [Thread 2] 🧵
      ├─ Bot: DatabaseService manages connections... ✅
      └─ User2: What ORM does it use?
```

---

## 🧪 Testing Guide

### Test 1: Thread Context Isolation

```bash
# In Slack channel:
1. Message: "@bot What is the verification system?"
   Expected: Bot creates thread with answer

2. In SAME thread: "How does it handle errors?"
   Expected: Bot references "verification system" from context

3. NEW message (outside thread): "@bot What is the admin dashboard?"
   Expected: Bot creates NEW thread (no mention of verification)

4. Back to first thread: "What about rate limiting?"
   Expected: Bot still talks about verification system ✅
```

### Test 2: Parallel Conversations

```bash
1. Thread A: "@bot Explain authentication"
2. Thread B: "@bot Explain database"
3. In Thread A: "How does login work?"
   Expected: Answers about authentication, not database ✅
4. In Thread B: "What about transactions?"
   Expected: Answers about database, not auth ✅
```

### Test 3: Repository Switching

```bash
1. /use
   Expected: Shows current repo (KYC) and list

2. /use ocr
   Expected: "✅ Switched to OCR (Document Processing)"

3. @bot What is this project?
   Expected: Describes OCR system, not KYC ✅

4. /use kyc
   Expected: Switches back to KYC

5. @bot What is this project?
   Expected: Describes KYC system ✅
```

### Test 4: Onboarding Command

```bash
1. /onboard authentication
   Expected: 
   - Overview of auth system
   - Files to read (AuthController, JWTService)
   - Key concepts (JWT, RBAC)
   - Common tasks
   - Related components

2. /onboard database
   Expected: 
   - Similar structure for database
   - Different files and concepts
```

### Test 5: Cross-User Context Isolation

```bash
User A:
1. @bot What is AuthController?
2. In thread: "How does it work?"

User B:
3. @bot What is DatabaseService?
4. In thread: "What DB does it use?"

Result: 
- User A's thread only knows about AuthController ✅
- User B's thread only knows about DatabaseService ✅
- No interference between users
```

---

## 📈 Performance Impact

### Thread Memory Usage

**Per thread:** ~2KB (5 exchanges × 400 bytes)
**100 active threads:** ~200KB
**1000 threads:** ~2MB

**Cleanup:** Auto-expires after 30 minutes of inactivity

### Repository Loading

**First load:** ~2-3 seconds (loading graph.json)
**Subsequent loads:** Instant (cached in `graphServices` Map)

**Example:**
```
User A: /use ocr
  → Loads OCR graph (3s) ⏱️
  → Cached in memory

User B: /use ocr
  → Uses cached graph (instant) ⚡
```

---

## 🛠️ Adding New Repositories

### Step 1: Run Graphify

```bash
cd /path/to/new-repo
graphify analyze

# Output: new-repo/graphify-out/graph.json
```

### Step 2: Update Configuration

Edit `repositories.json`:

```json
{
  "repositories": {
    "kyc": { ... },
    "ocr": { ... },
    "payment": {
      "name": "Payment-Processing",
      "displayName": "Payment (Transaction Processing)",
      "graphPath": "../Payment-Processing/graphify-out/graph.json",
      "description": "Payment gateway integration and transaction management",
      "aliases": ["payment", "transactions", "billing", "stripe"]
    }
  }
}
```

### Step 3: Restart Bot

```bash
pkill -f "node index.js"
npm start
```

### Step 4: Test

```bash
/use payment
# → ✅ Switched to Payment (Transaction Processing)

@bot What payment gateways are supported?
# → Answers based on Payment-Processing repo
```

---

## 🔍 Debugging

### Enable Thread Logging

Already implemented! Look for these logs:

```bash
# New conversation started
✨ New conversation thread started: C0123-1234.567

# Continuing in thread
💬 Replying in thread: C0123-1234.567 (3 exchanges)

# Repository switch
🔄 User U0123 switched to OCR (Document Processing)

# Onboarding guide generated
📚 Generated onboarding guide for "authentication" (user: U0123)
```

### Check Thread Context

Add debug endpoint (optional):

```javascript
app.command('/debug-thread', async ({ command, ack, respond }) => {
  await ack();
  
  const threadKey = command.text;
  const history = conversationHistory.get(threadKey);
  
  await respond({
    text: `Thread ${threadKey}:\n${JSON.stringify(history, null, 2)}`,
    response_type: 'ephemeral'
  });
});
```

---

## ✅ Implementation Checklist

- [x] Thread-based context keys (`getThreadKey`)
- [x] Conversation history per thread
- [x] Auto-threading on bot replies
- [x] Repository configuration system
- [x] Graph service caching
- [x] `/use` command for repo switching
- [x] `/onboard` command for learning paths
- [x] User-specific repository tracking
- [x] Thread logging for debugging
- [x] Documentation and testing guide

---

## 🚀 Next Steps

### Immediate
1. Register slash commands in Slack App settings
2. Test thread-based conversations
3. Test repository switching
4. Verify onboarding guides work

### Future Enhancements
- `/search <component>` - Direct component lookup
- `/trace <A> <B>` - Path between components
- `/compare <repo1> <repo2>` - Cross-repo comparison
- Webhook integration for auto-updates
- Web UI for graph visualization

---

## 📚 Related Documentation

- [SLASH_COMMANDS_SETUP.md](./SLASH_COMMANDS_SETUP.md) - Setup guide for Slack
- [CONVERSATIONAL_FEATURES.md](./CONVERSATIONAL_FEATURES.md) - Original conversation memory
- [ARCHITECTURE.md](./ARCHITECTURE.md) - Technical architecture
- [README.md](./README.md) - Main project docs
