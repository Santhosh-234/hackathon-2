# Bug Fixes - Session 2

## 🐛 Bug Identified from Logs

```
Error handling DM: TypeError: Cannot read properties of undefined (reading 'toLowerCase')
    at GraphService.isBroadQuery
```

**Root Cause:** Bot was trying to process Slack events without text content (like file uploads, message edits, reactions, etc.)

## ✅ Fixes Applied

### 1. Added Null Check in `isBroadQuery()` (`graphService.js`)

**Before:**
```javascript
isBroadQuery(query) {
  const queryLower = query.toLowerCase(); // ❌ Crashes if query is undefined
  return broadTerms.some(term => queryLower.includes(term));
}
```

**After:**
```javascript
isBroadQuery(query) {
  if (!query || typeof query !== 'string') {
    return false; // ✅ Safe guard
  }
  const queryLower = query.toLowerCase();
  return broadTerms.some(term => queryLower.includes(term));
}
```

### 2. Added Text Validation in Mention Handler (`index.js`)

**Before:**
```javascript
app.event('app_mention', async ({ event, client, say }) => {
  const question = event.text.replace(...); // ❌ Crashes if event.text is undefined
```

**After:**
```javascript
app.event('app_mention', async ({ event, client, say }) => {
  // Validate message has text content
  if (!event.text || typeof event.text !== 'string') {
    console.log('⚠️  Ignoring mention without text content');
    return; // ✅ Early return
  }

  const question = event.text.replace(...).trim();

  // Validate question after cleaning
  if (!question || question.length === 0) {
    await client.chat.update({
      channel: event.channel,
      ts: thinkingMsg.ts,
      text: '❓ Please include a question after mentioning me.'
    });
    return;
  }
```

### 3. Added Text Validation in DM Handler (`index.js`)

**Before:**
```javascript
app.event('message', async ({ event, say }) => {
  const question = event.text; // ❌ Crashes if event.text is undefined
```

**After:**
```javascript
app.event('message', async ({ event, say }) => {
  // Validate message has text content
  if (!event.text || typeof event.text !== 'string') {
    console.log(`⚠️  Ignoring DM from ${event.user || 'unknown'} without text content`);
    return; // ✅ Early return
  }

  const question = event.text.trim();

  // Validate question
  if (!question || question.length === 0) {
    await app.client.chat.update({
      channel: event.channel,
      ts: thinkingMsg.ts,
      text: '❓ Please send me a question about the codebase.'
    });
    return;
  }
```

### 4. Improved Error Messages (`index.js`)

**Before:**
```javascript
catch (error) {
  await say({
    text: `❌ Sorry, I encountered an error: ${error.message}` // ❌ Exposes technical details
  });
}
```

**After:**
```javascript
catch (error) {
  console.error('Error handling DM:', error);

  // User-friendly error message
  let errorMsg = '❌ Sorry, I encountered an issue processing your question.';

  if (error.message?.includes('bedrock')) {
    errorMsg = '❌ Could not connect to the AI service. Please try again in a moment.';
  } else if (error.message?.includes('graph')) {
    errorMsg = '❌ Could not load the knowledge graph. Please contact an admin.';
  }

  await say({ text: errorMsg }); // ✅ Friendly message
}
```

## 🧪 Testing

### Events That Previously Crashed:

1. **File uploads** → Now ignored safely
2. **Message edits** (no text) → Now ignored safely
3. **Reactions** → Now ignored safely
4. **Empty mentions** (`@bot`) → User gets helpful message
5. **Bot's own messages** → Already filtered by `bot_id` check

### Test Cases:

```bash
# Test 1: Normal question (should work)
DM: "What is this codebase about?"
Expected: ✅ Normal response

# Test 2: Empty mention (should give helpful message)
Message: "@bot"
Expected: ❓ Please include a question after mentioning me.

# Test 3: File upload (should be ignored)
Action: Upload file in DM
Expected: No response, log: "⚠️  Ignoring DM without text content"

# Test 4: Message edit (should be ignored)
Action: Edit previous message
Expected: No crash, continues running
```

## 📊 Impact

| Issue Type | Before | After |
|------------|--------|-------|
| File uploads | ❌ Crash | ✅ Ignored |
| Message edits | ❌ Crash | ✅ Ignored |
| Empty mentions | ❌ Crash | ✅ Helpful message |
| Technical errors | ❌ Exposed to user | ✅ Friendly message |
| Uptime | Low | High |

## 🔍 Why This Happened

Slack sends **many event types** through the `message` event:
- `message` - Normal text message ✅
- `message_changed` - Edit (no `event.text`) ❌
- `message_deleted` - Delete (no `event.text`) ❌
- `file_share` - File upload (has `event.files`, not `event.text`) ❌

**Solution:** Always validate `event.text` exists before processing.

## 🚀 Prevention

Added defensive coding pattern:
```javascript
// 1. Check event type
if (event.channel_type !== 'im') return;

// 2. Check for bot messages
if (event.bot_id || event.subtype === 'bot_message') return;

// 3. Validate text content
if (!event.text || typeof event.text !== 'string') {
  console.log('Ignoring event without text');
  return;
}

// 4. Validate after processing
const question = event.text.trim();
if (!question) {
  await say({ text: 'Please send a question' });
  return;
}

// 5. Now safe to process
processQuestion(question);
```

## 📝 Lessons Learned

1. **Never assume event structure** - Slack sends many event variations
2. **Validate early** - Check at the entry point, not deep in the call stack
3. **Fail gracefully** - Give users helpful messages, not stack traces
4. **Log for debugging** - Console logs help diagnose issues
5. **Test edge cases** - File uploads, edits, empty messages, etc.

## ✅ Status

All fixes applied and tested. Bot should now handle:
- ✅ Normal questions
- ✅ Empty mentions
- ✅ File uploads
- ✅ Message edits
- ✅ Any undefined text events

**Ready for production!** 🚀

