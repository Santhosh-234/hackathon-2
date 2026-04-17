require('dotenv').config();
const { App } = require('@slack/bolt');
const GraphService = require('./graphService');
const BedrockService = require('./bedrockService');
const fs = require('fs');
const path = require('path');

// Load repository configurations
const repoConfig = JSON.parse(fs.readFileSync(path.join(__dirname, 'repositories.json'), 'utf-8'));

// Initialize Bedrock service (no graph loaded yet)
const bedrockService = new BedrockService({
  region: process.env.AWS_REGION,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
});

// Repository graph services cache - graphs loaded on-demand via /use command
const graphServices = new Map();

// Initialize Slack app with Socket Mode
const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  socketMode: true,
  appToken: process.env.SLACK_APP_TOKEN,
  port: process.env.PORT || 3000
});

// Conversation memory - stores recent messages per thread
// Key: "channel-thread_ts" or "channel-ts" for new conversations
const conversationHistory = new Map(); // threadKey -> [{role, content, timestamp}]
const MAX_HISTORY = 5; // Keep last 5 exchanges (10 messages)

// Processing lock - prevents duplicate responses
const processingMessages = new Set(); // Set of message timestamps being processed

// Active repository per user - allows switching between repos
const userRepositories = new Map(); // userId -> { name, graphPath, graphService }

// Track threads where bot is participating (to respond without @mention in threads)
const activeThreads = new Set(); // Set of "channel-thread_ts" keys where bot has replied

// Track which repository each thread is using (for context consistency)
const threadRepositories = new Map(); // threadKey -> repoName

/**
 * Helper: Get thread key for conversation isolation
 * Each thread maintains its own conversation context
 */
function getThreadKey(event) {
  const channel = event.channel;
  const threadTs = event.thread_ts || event.ts; // Use thread_ts if in thread, else message ts
  return `${channel}-${threadTs}`;
}

/**
 * Helper: Get or create conversation history for thread
 */
function getConversationHistory(threadKey) {
  if (!conversationHistory.has(threadKey)) {
    conversationHistory.set(threadKey, []);
  }
  return conversationHistory.get(threadKey);
}

/**
 * Helper: Add message to conversation history
 */
function addToHistory(threadKey, role, content) {
  const history = getConversationHistory(threadKey);
  history.push({
    role,
    content,
    timestamp: Date.now()
  });

  // Keep only recent messages
  if (history.length > MAX_HISTORY * 2) { // *2 because each exchange is 2 messages
    history.splice(0, history.length - MAX_HISTORY * 2);
  }

  // Clean up old conversations (older than 30 minutes)
  const thirtyMinutesAgo = Date.now() - 30 * 60 * 1000;
  if (history[0]?.timestamp < thirtyMinutesAgo) {
    conversationHistory.delete(threadKey);
  }
}

/**
 * Helper: Get active graph service for user or thread
 * Threads use their creation-time repo context for consistency
 */
function getGraphService(userId, threadKey = null) {
  // If in a thread, check if thread has a locked repo context
  if (threadKey && threadRepositories.has(threadKey)) {
    const repoName = threadRepositories.get(threadKey);
    return graphServices.get(repoName);
  }

  // Otherwise use user's current repo selection
  const userRepo = userRepositories.get(userId);
  if (!userRepo) {
    return null; // No repo selected - user must run /use first
  }

  return userRepo.graphService;
}

/**
 * Helper: Set active repository for user
 */
function setUserRepository(userId, repoName, repoGraphService) {
  userRepositories.set(userId, {
    name: repoName,
    graphService: repoGraphService
  });
}

/**
 * Helper: Lock thread to specific repository (for context consistency)
 */
function lockThreadToRepo(threadKey, userId) {
  const userRepo = userRepositories.get(userId);
  if (userRepo) {
    // Find the repo key from graphServices
    for (const [key, service] of graphServices.entries()) {
      if (service === userRepo.graphService) {
        threadRepositories.set(threadKey, key);
        return;
      }
    }
  }
}

/**
 * Helper: Format answer for better Slack display
 */
function formatAnswer(answer) {
  // Ensure proper spacing and formatting
  let formatted = answer.trim();

  // Add emoji for better visual hierarchy
  formatted = formatted
    .replace(/^## /gm, '\n*') // Convert h2 to bold
    .replace(/\*\*/g, '*'); // Convert ** to * (Slack uses single asterisk)

  return formatted;
}

/**
 * Helper: Check if message should be processed
 */
function shouldProcessMessage(event) {
  // Ignore bot messages
  if (event.bot_id || event.subtype === 'bot_message') {
    return false;
  }

  // Process DMs
  if (event.channel_type === 'im') {
    return true;
  }

  // Process mentions
  if (event.text && event.text.includes(`<@${process.env.SLACK_BOT_USER_ID}>`)) {
    return true;
  }

  return false;
}

/**
 * Helper: Clean mention from message text
 * Using split/join to avoid regex with user input (prevents ReDoS)
 */
function cleanMessage(text, botUserId) {
  const mentionPattern = `<@${botUserId}>`;
  return text.split(mentionPattern).join('').trim();
}

/**
 * Handle app mentions
 */
app.event('app_mention', async ({ event, client, say }) => {
  console.log(`📩 Mention from ${event.user}: ${event.text}`);

  // Validate message has text content
  if (!event.text || typeof event.text !== 'string') {
    console.log('⚠️  Ignoring mention without text content');
    return;
  }

  // Prevent duplicate processing
  const messageKey = `${event.channel}-${event.ts}`;
  if (processingMessages.has(messageKey)) {
    console.log('⚠️  Already processing this message, skipping duplicate');
    return;
  }
  processingMessages.add(messageKey);

  try {
    // Determine if this is a new conversation or a thread reply
    const threadTs = event.thread_ts || event.ts;
    const isNewConversation = !event.thread_ts;

    // Send "thinking" message in thread
    const thinkingMsg = await say({
      text: '💭 Thinking...',
      thread_ts: threadTs // Always reply in thread
    });

    // Clean the question (remove bot mention)
    const question = event.text.replace(/<@[A-Z0-9]+>/g, '').trim();

    // Validate question after cleaning
    if (!question || question.length === 0) {
      await client.chat.update({
        channel: event.channel,
        ts: thinkingMsg.ts,
        text: '❓ Please include a question after mentioning me. Example: `@bot what is this codebase about?`'
      });
      processingMessages.delete(messageKey);
      return;
    }

    // Get thread-specific conversation history
    const threadKey = getThreadKey(event);
    const history = getConversationHistory(threadKey);

    // Get user's active graph service (thread-aware for context consistency)
    const activeGraphService = getGraphService(event.user, threadKey);

    // Check if user has selected a repository
    if (!activeGraphService) {
      await client.chat.update({
        channel: event.channel,
        ts: thinkingMsg.ts,
        text: '❓ Please select a repository first using `/use <repo>`.\n\nAvailable repositories:\n• `/use kyc` - ID Verification\n• `/use ocr` - Text Recognition\n\nType `/use` to see all options.'
      });
      processingMessages.delete(messageKey);
      return;
    }

    // Build context from graph
    const graphContext = activeGraphService.buildContext(question);

    // Query Claude with thread conversation history
    const { answer } = await bedrockService.query(question, graphContext, history);

    // Add to thread conversation history
    addToHistory(threadKey, 'user', question);
    addToHistory(threadKey, 'assistant', answer);

    // Format answer
    const formattedAnswer = formatAnswer(answer);

    // ALWAYS mark thread as active (not just new ones)
    // This ensures ALL threads auto-respond to replies without @mention
    activeThreads.add(threadKey);

    // If this is the first message in this thread, lock it to current repo
    if (isNewConversation) {
      lockThreadToRepo(threadKey, event.user);
      console.log(`✨ New conversation thread started: ${threadKey} (locked to current repo)`);
    } else {
      console.log(`💬 Replying in thread: ${threadKey} (${history.length / 2} exchanges)`);
    }

    // Update the thinking message with the answer (no token display)
    await client.chat.update({
      channel: event.channel,
      ts: thinkingMsg.ts,
      text: answer,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: formattedAnswer
          }
        }
      ]
    });

    console.log('✅ Response sent');
  } catch (error) {
    console.error('Error handling mention:', error);

    // User-friendly error message
    let errorMsg = '❌ Sorry, I encountered an issue processing your question.';

    if (error.message?.includes('bedrock')) {
      errorMsg = '❌ Could not connect to the AI service. Please try again in a moment.';
    } else if (error.message?.includes('graph')) {
      errorMsg = '❌ Could not load the knowledge graph. Please contact an admin.';
    }

    await say({
      text: errorMsg,
      thread_ts: event.thread_ts || event.ts
    });
  } finally {
    // Always remove from processing set
    processingMessages.delete(messageKey);
  }
});

/**
 * Handle direct messages AND thread replies in channels
 */
app.event('message', async ({ event, say }) => {
  // Ignore bot messages
  if (event.bot_id || event.subtype === 'bot_message') {
    return;
  }

  // Validate message has text content
  if (!event.text || typeof event.text !== 'string') {
    console.log(`⚠️  Ignoring message from ${event.user || 'unknown'} without text content`);
    return;
  }

  // Determine if we should process this message
  let shouldProcess = false;
  let messageType = '';

  // Handle DMs
  if (event.channel_type === 'im') {
    shouldProcess = true;
    messageType = 'DM';
    console.log(`💬 DM from ${event.user}: ${event.text}`);
  }
  // Handle thread replies in channels (where bot is active)
  else if (event.thread_ts && event.channel_type !== 'im') {
    const threadKey = `${event.channel}-${event.thread_ts}`;

    // Only respond if bot is active in this thread
    if (activeThreads.has(threadKey)) {
      shouldProcess = true;
      messageType = 'Thread';
      console.log(`🧵 Thread reply from ${event.user} in ${threadKey}: ${event.text}`);
    } else {
      return; // Not our thread, ignore
    }
  }
  // Ignore other channel messages (need @mention)
  else {
    return;
  }

  if (!shouldProcess) {
    return;
  }

  // Prevent duplicate processing
  const messageKey = `${event.channel}-${event.ts}`;
  if (processingMessages.has(messageKey)) {
    console.log('⚠️  Already processing this message, skipping duplicate');
    return;
  }
  processingMessages.add(messageKey);

  try {
    // DMs also support threads - maintain separate context per thread
    const threadTs = event.thread_ts || event.ts;
    const isNewConversation = !event.thread_ts;

    // Send "thinking" message
    const thinkingMsg = await say({
      text: '💭 Thinking...',
      thread_ts: threadTs
    });

    const question = event.text.trim();

    // Validate question
    if (!question || question.length === 0) {
      await app.client.chat.update({
        channel: event.channel,
        ts: thinkingMsg.ts,
        text: '❓ Please send me a question about the codebase.'
      });
      processingMessages.delete(messageKey);
      return;
    }

    // Get thread-specific conversation history
    const threadKey = getThreadKey(event);
    const history = getConversationHistory(threadKey);

    // Get user's active graph service (thread-aware)
    const activeGraphService = getGraphService(event.user, threadKey);

    // Check if user has selected a repository
    if (!activeGraphService) {
      await app.client.chat.update({
        channel: event.channel,
        ts: thinkingMsg.ts,
        text: '❓ Please select a repository first using `/use <repo>`.\n\nAvailable repositories:\n• `/use kyc` - ID Verification\n• `/use ocr` - Text Recognition\n\nType `/use` to see all options.'
      });
      processingMessages.delete(messageKey);
      return;
    }

    // Build context from graph
    const graphContext = activeGraphService.buildContext(question);

    // Query Claude with thread conversation history
    const { answer } = await bedrockService.query(question, graphContext, history);

    // Add to thread conversation history
    addToHistory(threadKey, 'user', question);
    addToHistory(threadKey, 'assistant', answer);

    // Log thread context
    if (isNewConversation) {
      console.log(`✨ New ${messageType} conversation: ${threadKey}`);
    } else {
      console.log(`💬 ${messageType} reply in thread: ${threadKey} (${history.length / 2} exchanges)`);
    }

    // Format answer
    const formattedAnswer = formatAnswer(answer);

    // Update the thinking message with the answer (no token display)
    await app.client.chat.update({
      channel: event.channel,
      ts: thinkingMsg.ts,
      text: answer,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: formattedAnswer
          }
        }
      ]
    });

    console.log('✅ Response sent:', messageType);
  } catch (error) {
    console.error('Error handling message:', { type: messageType, error: error.message });

    // User-friendly error message
    let errorMsg = '❌ Sorry, I encountered an issue processing your question.';

    if (error.message?.includes('bedrock')) {
      errorMsg = '❌ Could not connect to the AI service. Please try again in a moment.';
    } else if (error.message?.includes('graph')) {
      errorMsg = '❌ Could not load the knowledge graph. Please contact an admin.';
    }

    await say({
      text: errorMsg
    });
  } finally {
    // Always remove from processing set
    processingMessages.delete(messageKey);
  }
});

/**
 * Handle slash command for graph info
 */
app.command('/graph-info', async ({ command, ack, respond }) => {
  await ack();

  try {
    const summary = graphService.getSummary();

    await respond({
      text: summary,
      response_type: 'ephemeral'
    });
  } catch (error) {
    await respond({
      text: `Error: ${error.message}`,
      response_type: 'ephemeral'
    });
  }
});

/**
 * Slash command: /use <repo-name>
 * Switch between repositories (e.g., /use kyc, /use ocr)
 */
app.command('/use', async ({ command, ack, respond }) => {
  await ack();

  const repoName = (command.text || '').trim().toLowerCase();

  try {
    // If no argument, show current repo and list available
    if (!repoName) {
      const currentRepo = userRepositories.get(command.user_id);
      const currentName = currentRepo ? currentRepo.name : repoConfig.repositories[repoConfig.default].displayName;

      let response = `📚 **Current Repository:** ${currentName}\n\n`;
      response += `**Available Repositories:**\n`;

      Object.entries(repoConfig.repositories).forEach(([key, repo]) => {
        response += `• \`/use ${key}\` - ${repo.displayName}\n`;
        response += `  ${repo.description}\n`;
        response += `  Aliases: ${repo.aliases.join(', ')}\n\n`;
      });

      await respond({
        text: response,
        response_type: 'ephemeral'
      });
      return;
    }

    // Find matching repository by name or alias
    let matchedRepo = null;
    let matchedKey = null;

    for (const [key, repo] of Object.entries(repoConfig.repositories)) {
      if (key === repoName || repo.aliases.includes(repoName)) {
        matchedRepo = repo;
        matchedKey = key;
        break;
      }
    }

    if (!matchedRepo) {
      await respond({
        text: `❌ Repository "${repoName}" not found. Use \`/use\` to see available repositories.`,
        response_type: 'ephemeral'
      });
      return;
    }

    // Load graph service for this repo if not already loaded
    if (!graphServices.has(matchedKey)) {
      console.log(`📥 Loading graph for ${matchedRepo.displayName}...`);
      const repoGraphPath = path.join(__dirname, matchedRepo.graphPath);

      if (!fs.existsSync(repoGraphPath)) {
        await respond({
          text: `❌ Graph not found for ${matchedRepo.displayName} at ${matchedRepo.graphPath}. Please run graphify for this repository first.`,
          response_type: 'ephemeral'
        });
        return;
      }

      const repoGraphService = new GraphService(repoGraphPath);
      repoGraphService.load();
      graphServices.set(matchedKey, repoGraphService);
      console.log(`✅ Loaded ${matchedRepo.displayName} graph`);
    }

    // Set active repo for user
    setUserRepository(command.user_id, matchedRepo.displayName, graphServices.get(matchedKey));

    await respond({
      text: `✅ Switched to **${matchedRepo.displayName}**\n\n${matchedRepo.description}\n\nYou can now ask questions about this codebase!`,
      response_type: 'ephemeral'
    });

    console.log(`🔄 User ${command.user_id} switched to ${matchedRepo.displayName}`);
  } catch (error) {
    console.error('Error switching repository:', error);
    await respond({
      text: `❌ Error switching repository: ${error.message}`,
      response_type: 'ephemeral'
    });
  }
});

/**
 * Slash command: /onboard <topic>
 * Generate onboarding guide for specific area
 */
app.command('/onboard', async ({ command, ack, respond }) => {
  await ack();

  const topic = (command.text || '').trim();

  try {
    if (!topic) {
      await respond({
        text: `❓ **Usage:** \`/onboard <topic>\`\n\nExamples:\n• \`/onboard authentication\`\n• \`/onboard verification flow\`\n• \`/onboard database\`\n• \`/onboard frontend\``,
        response_type: 'ephemeral'
      });
      return;
    }

    // Get user's active graph
    const activeGraphService = getGraphService(command.user_id);

    // Search for relevant components
    const relevantNodes = activeGraphService.searchNodes(topic, 15);

    if (relevantNodes.length === 0) {
      await respond({
        text: `❌ No components found matching "${topic}". Try a different search term.`,
        response_type: 'ephemeral'
      });
      return;
    }

    // Build onboarding guide context
    let onboardingContext = `Generate an onboarding guide for a new developer learning about "${topic}" in this codebase.\n\n`;
    onboardingContext += `**Relevant Components:**\n\n`;

    relevantNodes.slice(0, 10).forEach(node => {
      onboardingContext += `• ${node.label || node.id}`;
      if (node.source_file) {
        onboardingContext += ` (\`${node.source_file}\`)`;
      }
      onboardingContext += '\n';
    });

    onboardingContext += `\n**Task:** Create a structured onboarding guide with:\n`;
    onboardingContext += `1. **Overview** - What is "${topic}" in this codebase?\n`;
    onboardingContext += `2. **Start Here** - Which files/components to read first\n`;
    onboardingContext += `3. **Key Concepts** - Important patterns and architecture\n`;
    onboardingContext += `4. **Common Tasks** - Typical changes developers make\n`;
    onboardingContext += `5. **Related Reading** - Connected systems to understand\n\n`;
    onboardingContext += `Keep it practical and focused on helping someone become productive quickly.`;

    // Query Claude for onboarding guide
    const { answer } = await bedrockService.query(
      `Generate an onboarding guide for: ${topic}`,
      onboardingContext,
      [] // No conversation history for slash commands
    );

    // Format and send response
    const formattedAnswer = formatAnswer(answer);

    await respond({
      text: `🎓 **Onboarding Guide: ${topic}**\n\n${formattedAnswer}`,
      response_type: 'in_channel' // Make it visible to everyone in the channel
    });

    console.log(`📚 Generated onboarding guide for "${topic}" (user: ${command.user_id})`);
  } catch (error) {
    console.error('Error generating onboarding guide:', error);
    await respond({
      text: `❌ Error generating guide: ${error.message}`,
      response_type: 'ephemeral'
    });
  }
});

/**
 * Start the app
 */
(async () => {
  await app.start();
  console.log('⚡️ Slack bot is running!');
  console.log('📊 Multi-repository mode enabled');
  console.log(`   - ${Object.keys(repoConfig.repositories).length} repositories available`);
  console.log('\n💡 Use /use <repo> to select a repository before asking questions!');
})();
