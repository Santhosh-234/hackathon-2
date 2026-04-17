# Quick Start Guide - Thread-Based Multi-Repo Bot

## 🚀 What Changed?

### Before: One Big Conversation Per User
```
You: "What is AuthController?"
Bot: "AuthController handles auth..."

You: "Tell me about the dashboard"  
Bot: "Based on AuthController..." ❌ Wrong context!
```

### After: Each Thread = Separate Conversation
```
Thread 1 🧵:
  You: "What is AuthController?"
  Bot: "AuthController handles auth..."
  You: "How does it work?"
  Bot: "AuthController uses..." ✅ Remembers context!

Thread 2 🧵:
  You: "Tell me about the dashboard"
  Bot: "The dashboard..." ✅ Fresh context!
  You: "What frameworks?"
  Bot: "The dashboard uses React..." ✅ Remembers this thread!
```

---

## 📝 Step-by-Step: Register Slash Commands

### 1. Go to Slack App Settings
Visit: https://api.slack.com/apps → Select your bot app

### 2. Add Three Slash Commands

Click **Slash Commands** → **Create New Command** (do this 3 times):

#### Command 1: `/use`
- **Command:** `/use`
- **Request URL:** (leave blank - Socket Mode)
- **Description:** Switch between repositories (KYC, OCR, etc.)
- **Usage Hint:** `[repo-name]`

#### Command 2: `/onboard`
- **Command:** `/onboard`
- **Request URL:** (leave blank)
- **Description:** Generate learning path for a topic
- **Usage Hint:** `<topic>`

#### Command 3: `/graph-info`
- **Command:** `/graph-info`
- **Request URL:** (leave blank)
- **Description:** Show graph statistics
- **Usage Hint:** (empty)

### 3. Save & Reinstall
If prompted, click **Reinstall App** → **Allow**

---

## 🧪 Test It Out!

### Test 1: Start a Conversation Thread
```
In Slack:
1. Type: @bot What is the verification system?
2. Bot replies IN A THREAD ← This is new!
3. Click the thread, reply: "How does it handle errors?"
4. Bot answers IN THE SAME THREAD about verification ✅
```

### Test 2: Start Another Thread (Parallel)
```
5. In the channel (NOT in the thread), type: @bot Tell me about the admin dashboard
6. Bot creates a NEW THREAD
7. In this new thread: "What components does it have?"
8. Bot talks about dashboard, NOT verification ✅
```

### Test 3: Switch Repositories
```
9. Type: /use
   → Shows: "Current: KYC" + list of repos

10. Type: /use ocr
    → Shows: "✅ Switched to OCR"

11. Type: @bot What is this project?
    → Bot answers about OCR, not KYC ✅

12. Type: /use kyc
    → Switches back to KYC
```

### Test 4: Generate Onboarding Guide
```
13. Type: /onboard authentication
    → Bot creates guide with:
      - Overview
      - Files to read first
      - Key concepts
      - Common tasks
```

---

## 📊 How Threads Work

### Visual Guide

```
Slack Channel #engineering
│
├─ Message 1: "@bot What is AuthController?"
│  │
│  └─ [Thread starts here] 🧵
│     ├─ Bot: "AuthController handles authentication..."
│     ├─ You: "How does it connect to the database?"
│     ├─ Bot: "AuthController uses DatabaseService..." ← Remembers context!
│     ├─ You: "What about error handling?"
│     └─ Bot: "AuthController has try-catch..." ← Still remembers!
│
├─ Message 2: "@bot Tell me about the dashboard"
│  │
│  └─ [NEW thread] 🧵  ← Separate context!
│     ├─ Bot: "The admin dashboard provides..."
│     ├─ You: "What frameworks does it use?"
│     └─ Bot: "The dashboard uses React..." ← Different context!
│
└─ Back to Thread 1:
   You: "Does AuthController validate tokens?"
   Bot: "Yes, AuthController validates..." ← Original context preserved!
```

### Key Points

✅ Each thread = isolated conversation  
✅ New top-level message = new thread  
✅ Reply in thread = continues that conversation  
✅ Multiple threads can exist simultaneously  
✅ Context doesn't leak between threads  

---

## 🎯 Common Use Cases

### Use Case 1: Learning a New Component

```
You: @bot What is VerificationService?
Bot: [Thread] "VerificationService handles identity verification..."

You: [In thread] "What methods does it have?"
Bot: "VerificationService has these methods:
      - verify()
      - checkDocument()
      - validateBiometrics()"

You: [In thread] "How does verify() work?"
Bot: "The verify() method:
      1. Validates document
      2. Checks biometrics
      3. Returns result"

✅ All related to VerificationService - perfect learning flow!
```

### Use Case 2: Comparing Components

```
Thread A:
  You: @bot What is AdminController?
  Bot: "AdminController manages admin operations..."
  You: "What permissions does it require?"
  Bot: "AdminController requires ADMIN_ROLE..."

Thread B:
  You: @bot What is ModeratorController?
  Bot: "ModeratorController handles moderation..."
  You: "What permissions does it require?"
  Bot: "ModeratorController requires MODERATOR_ROLE..."

✅ Compare both side-by-side in different threads!
```

### Use Case 3: Multi-Repo Workflow

```
You: /use kyc
Bot: "✅ Switched to KYC"

You: @bot How does authentication work here?
Bot: [About KYC auth system]

You: /use ocr
Bot: "✅ Switched to OCR"

You: @bot How does authentication work here?
Bot: [About OCR auth system - different!]

✅ Switch contexts easily without confusion
```

---

## 🔧 Troubleshooting

### Problem: Bot Not Creating Threads

**Symptom:** Bot replies in channel, not in thread

**Check:**
1. Restart bot: `pkill -f "node index.js" && npm start`
2. Look for log: `✨ New conversation thread started: ...`
3. Verify `event.thread_ts` is being captured

### Problem: Slash Commands Not Found

**Symptom:** `/use` shows "Command not found"

**Fix:**
1. Go to Slack App settings → Slash Commands
2. Verify commands are registered
3. Click **Reinstall App** if needed
4. Restart bot

### Problem: Bot Doesn't Remember Context in Thread

**Symptom:** Asking follow-up returns generic answer

**Check:**
1. Verify you're replying IN THE THREAD (not new message)
2. Look for log: `💬 Replying in thread: ... (X exchanges)`
3. If X is 0, context isn't being saved

**Fix:**
- Restart bot to clear stale state
- Check console for errors

### Problem: Repository Not Found

**Symptom:** `/use ocr` → "Graph not found"

**Fix:**
1. Check `repositories.json` has correct path
2. Verify graph exists: `ls ../OCR-Docs/graphify-out/graph.json`
3. If missing, run: `cd ../OCR-Docs && graphify analyze`

---

## 📚 Command Reference

### `/use` - Repository Switcher

```bash
/use              # Show current repo + list all
/use kyc          # Switch to KYC repo
/use ocr          # Switch to OCR repo
/use verification # Alias for KYC
```

### `/onboard` - Learning Path Generator

```bash
/onboard authentication      # Learn auth system
/onboard verification flow   # Learn verification
/onboard database           # Learn database
/onboard frontend           # Learn frontend
/onboard api                # Learn API layer
```

### `/graph-info` - Statistics

```bash
/graph-info       # Show node/edge counts, communities
```

---

## 💡 Pro Tips

### Tip 1: Organize by Thread
Use threads to organize related questions:
- Thread 1: Authentication questions
- Thread 2: Database questions
- Thread 3: Frontend questions

### Tip 2: Switch Repos Per Task
```
Morning: /use kyc → Work on KYC features
Afternoon: /use ocr → Work on OCR features
```

### Tip 3: Share Onboarding Guides
`/onboard` posts to channel (everyone sees it)
- New team member? `/onboard authentication`
- Code review? `/onboard api-endpoints`

### Tip 4: Parallel Learning
Open multiple threads to learn different areas simultaneously:
- Thread A: Learning backend
- Thread B: Learning frontend
- No context confusion!

---

## 🎉 You're Ready!

The bot is now running with:
✅ Thread-based conversations  
✅ Multi-repository support  
✅ Onboarding guides  
✅ Context isolation  

**Next:** Try the test scenarios above to verify everything works!

---

## 📖 More Info

- [THREAD_BASED_FEATURES.md](./THREAD_BASED_FEATURES.md) - Detailed technical docs
- [SLASH_COMMANDS_SETUP.md](./SLASH_COMMANDS_SETUP.md) - Complete setup guide
- [README.md](./README.md) - Main project documentation
