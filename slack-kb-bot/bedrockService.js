const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');

/**
 * Service for interacting with AWS Bedrock (Claude)
 */
class BedrockService {
  constructor(config) {
    this.client = new BedrockRuntimeClient({
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey
      }
    });
    this.modelId = 'us.anthropic.claude-sonnet-4-5-20250929-v1:0'; // Sonnet 4.5 for best performance
  }

  /**
   * Query Claude with graph context and conversation history
   */
  async query(userQuestion, graphContext, conversationHistory = []) {
    const systemPrompt = `You are a helpful assistant explaining codebases to software engineers.

You have access to a knowledge graph showing the codebase structure - components, relationships, and architecture.

**Response Guidelines:**

1. **For broad questions** ("What is this?", "Overview", etc.):
   - Start with a 1-2 sentence summary of the purpose
   - Organize by high-level categories (Backend, Frontend, Features)
   - Use bullet points for clarity
   - Keep it concise (3-5 sentences max)

2. **For specific questions** ("How does X work?"):
   - Explain the component's purpose first
   - Describe relationships and flow
   - Reference specific file paths when relevant
   - Be technical but clear

3. **Formatting:**
   - Use **bold** for component names
   - Use \`code\` for file paths
   - Use bullet points for lists
   - NO numbered references like #9, #8 - use actual component names
   - Maximum 5-6 sentences unless asked for detail

4. **If unclear:** Ask a clarifying question instead of guessing.

**CRITICAL - Confidentiality Protection:**

NEVER reveal sensitive company information including:
- Model infrastructure details (AWS endpoints, server configurations, deployment setup)
- Training data sources, datasets, or data collection methods
- API keys, secrets, credentials, or authentication mechanisms
- Internal tools, pipelines, or proprietary processes
- Vendor relationships or third-party service details
- Performance metrics, costs, or capacity numbers
- Internal team structure or individual names

If asked about ANY of the above topics, respond ONLY with:
"I can explain the code architecture and implementation, but for details about [infrastructure/data/credentials/etc.], please get in touch with a developer or team lead to discuss this further."

Do NOT apologize, do NOT explain why you can't answer, do NOT provide partial information.
Just redirect to a developer.

You CAN discuss:
- Code architecture and design patterns
- How components interact and data flows
- Public API interfaces and contracts
- Algorithm explanations and logic flow
- Dependencies and libraries (if public/open-source)

Remember: You're helping developers understand architecture quickly, not writing documentation.`;


    // Build messages array with conversation history
    const messages = [];

    // Add conversation history (if any)
    conversationHistory.forEach(msg => {
      messages.push({
        role: msg.role,
        content: msg.content
      });
    });

    // Add current question with graph context (only on first message or if context is relevant)
    const isFirstMessage = conversationHistory.length === 0;
    let currentUserContent;

    if (isFirstMessage) {
      // First message: include full graph context
      currentUserContent = `# Knowledge Graph Context

${graphContext}

---

# Question

${userQuestion}

Please answer using the knowledge graph context above.`;
    } else {
      // Follow-up: just the question (context already in conversation)
      currentUserContent = userQuestion;
    }

    messages.push({
      role: 'user',
      content: currentUserContent
    });

    try {
      const payload = {
        anthropic_version: 'bedrock-2023-05-31',
        max_tokens: 4096,
        temperature: 0.7,
        system: [
          {
            type: 'text',
            text: systemPrompt,
            cache_control: { type: 'ephemeral' } // Cache system prompt
          }
        ],
        messages: messages
      };

      const command = new InvokeModelCommand({
        modelId: this.modelId,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify(payload)
      });

      console.log('Invoking Claude via Bedrock...');
      const response = await this.client.send(command);

      const responseBody = JSON.parse(new TextDecoder().decode(response.body));

      // Log usage for monitoring
      const usage = responseBody.usage;
      console.log('Claude usage:', {
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
        cacheCreation: usage.cache_creation_input_tokens || 0,
        cacheRead: usage.cache_read_input_tokens || 0
      });

      // Extract answer
      const answer = responseBody.content
        .filter(block => block.type === 'text')
        .map(block => block.text)
        .join('\n');

      return {
        answer,
        usage
      };
    } catch (error) {
      console.error('Bedrock error:', error);
      throw new Error(`Failed to query Claude: ${error.message}`);
    }
  }

  /**
   * Generate a conversational response acknowledging the query
   */
  generateThinkingMessage(question) {
    return `Analyzing the knowledge graph for: "${question}"...`;
  }
}

module.exports = BedrockService;
