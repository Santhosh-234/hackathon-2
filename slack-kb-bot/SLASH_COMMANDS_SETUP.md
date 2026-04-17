# Slack Slash Commands Setup Guide

## Commands to Register

Go to your Slack App settings → **Slash Commands** and add these:

### 1. `/use` - Switch Repository Context

**Command:** `/use`
**Request URL:** Leave blank (Socket Mode handles it)
**Short Description:** Switch between different code repositories (KYC, OCR, etc.)
**Usage Hint:** `[repo-name]`

**Examples:**
```
/use              → Show current repo and list available repos
/use kyc          → Switch to ID-Verification-OpenKYC repo
/use ocr          → Switch to OCR-Docs repo
/use verification → Alias for KYC repo
```

---

### 2. `/onboard` - Generate Onboarding Guide

**Command:** `/onboard`
**Request URL:** Leave blank (Socket Mode handles it)
**Short Description:** Generate a learning path for a specific area of the codebase
**Usage Hint:** `<topic>`

**Examples:**
```
/onboard authentication    → Learn about the auth system
/onboard verification flow → Understand verification process
/onboard database          → Database architecture guide
/onboard frontend          → Frontend component overview
```

---

### 3. `/graph-info` - Graph Statistics (Already exists)

**Command:** `/graph-info`
**Request URL:** Leave blank (Socket Mode handles it)
**Short Description:** Show knowledge graph statistics
**Usage Hint:** (none)

---

## Setup Steps

### 1. Go to Slack App Dashboard
Visit: https://api.slack.com/apps

### 2. Select Your App
Click on your **KB Bot** app

### 3. Add Slash Commands
1. Click **Slash Commands** in the left sidebar
2. Click **Create New Command**
3. Fill in details for each command above
4. Click **Save**

### 4. Reinstall App (if needed)
If Slack prompts you to reinstall after adding commands:
1. Click **OAuth & Permissions**
2. Click **Reinstall to Workspace**
3. Authorize the app

---

## Repository Configuration

Repositories are configured in `repositories.json`:

```json
{
  "repositories": {
    "kyc": {
      "name": "ID-Verification-OpenKYC",
      "displayName": "KYC (ID Verification)",
      "graphPath": "../ID-Verification-OpenKYC/graphify-out/graph.json",
      "description": "Identity verification system...",
      "aliases": ["kyc", "id-verification", "verification"]
    },
    "ocr": {
      "name": "OCR-Docs",
      "displayName": "OCR (Document Processing)",
      "graphPath": "../OCR-Docs/graphify-out/graph.json",
      "description": "Optical character recognition...",
      "aliases": ["ocr", "documents", "extraction"]
    }
  },
  "default": "kyc"
}
```

### Adding a New Repository

1. **Run graphify** on the new repo:
   ```bash
   cd /path/to/new-repo
   graphify analyze
   ```

2. **Add to repositories.json**:
   ```json
   "new-repo": {
     "name": "NewRepo",
     "displayName": "New Repo (Description)",
     "graphPath": "../NewRepo/graphify-out/graph.json",
     "description": "What this repo does",
     "aliases": ["alias1", "alias2"]
   }
   ```

3. **Restart bot**:
   ```bash
   pkill -f "node index.js"
   npm start
   ```

---

## Thread-Based Conversations

### How It Works

**Before (Old Behavior):**
- Each user had ONE conversation context
- Asking a new question in a different channel overwrote context
- No way to have parallel conversations

**After (New Behavior):**
- Each **thread** has its own conversation context
- New top-level message = new conversation
- Replying in thread = continues that conversation
- Users can have multiple parallel conversations in different threads

### User Experience

**Starting a New Conversation:**
```
User: @bot What is the verification system?
Bot: [Creates thread automatically] 
     The verification system validates...
```

**Follow-up in Thread:**
```
User: (in thread) How does it handle errors?
Bot: (in same thread) Based on the verification system we discussed...
```

**New Topic (Different Thread):**
```
User: @bot Tell me about the admin dashboard
Bot: [Creates NEW thread]
     The admin dashboard provides...
```

### Benefits

✅ **Context Isolation** - Different topics don't interfere  
✅ **Parallel Conversations** - Ask about Auth in one thread, Database in another  
✅ **Clean History** - Each thread shows related Q&A together  
✅ **No "New Chat" Button Needed** - Just start a new message outside threads  

---

## Testing the New Features

### Test 1: Thread Context
```
1. In Slack channel: @bot What is AuthController?
2. Bot replies in thread
3. In SAME thread: "How does it connect to the database?"
4. Bot should reference AuthController from context
```

### Test 2: Parallel Conversations
```
1. In channel: @bot Tell me about the API service
2. In channel (NEW message): @bot What is the admin dashboard?
3. Both should create separate threads
4. Reply to first thread: "What endpoints does it have?"
5. Bot should answer about API service, not dashboard
```

### Test 3: Repository Switching
```
1. /use → Shows current repo (KYC by default)
2. /use ocr → Switches to OCR repo
3. @bot What is this codebase? → Answers about OCR
4. /use kyc → Switches back to KYC
5. @bot What is this codebase? → Answers about KYC
```

### Test 4: Onboarding Guide
```
1. /onboard authentication
2. Bot should generate:
   - Overview of auth system
   - Files to read first
   - Key concepts
   - Common tasks
```

---

## Troubleshooting

### Slash Commands Not Working

**Symptom:** `/use` or `/onboard` shows "Command not found"

**Fix:**
1. Verify commands are registered in Slack App settings
2. Check Socket Mode is enabled
3. Restart bot: `npm start`

### Repository Not Found

**Symptom:** `/use ocr` shows "Graph not found"

**Fix:**
1. Verify `graphPath` in `repositories.json` is correct
2. Check graph file exists: `ls ../OCR-Docs/graphify-out/graph.json`
3. Run graphify if missing: `cd ../OCR-Docs && graphify analyze`

### Thread Not Creating Context

**Symptom:** Bot doesn't remember previous messages in thread

**Fix:**
1. Check console logs for `threadKey` being logged
2. Verify `event.thread_ts` is being captured
3. Restart bot to clear old conversation state

---

## Architecture Notes

### Thread Key Format
```javascript
// New conversation (top-level message)
threadKey = "C01234567-1234567890.123456"
            ↑            ↑
         channel      message timestamp

// Reply in thread
threadKey = "C01234567-1234567890.123456"
            ↑            ↑
         channel      thread timestamp (not current message)
```

### Memory Structure
```javascript
conversationHistory = Map {
  'C0123-1234.567' => [
    { role: 'user', content: 'Q1', timestamp: ... },
    { role: 'assistant', content: 'A1', timestamp: ... },
    { role: 'user', content: 'Q2', timestamp: ... },
    { role: 'assistant', content: 'A2', timestamp: ... }
  ],
  'C0123-9876.543' => [
    // Different thread, different context
  ]
}

userRepositories = Map {
  'U01234567' => {
    name: 'OCR (Document Processing)',
    graphService: GraphService { ... }
  }
}
```

---

## Next Steps

1. ✅ Register slash commands in Slack
2. ✅ Test thread-based conversations
3. ✅ Test repository switching
4. ✅ Test onboarding command
5. 🔄 Add more repositories as needed
6. 🔄 Consider adding `/search` and `/trace` commands
7. 🔄 Set up webhook for automatic updates
