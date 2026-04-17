#!/bin/bash

# Start both Slack bot and webhook server
# Run in project directory: ./start-all.sh

echo "🚀 Starting Slack KB Bot with Webhook Server..."

# Start webhook server in background
echo "📡 Starting webhook server on port 3001..."
node webhookHandler.js &
WEBHOOK_PID=$!
echo "   Webhook PID: $WEBHOOK_PID"

# Give webhook server time to start
sleep 2

# Start main Slack bot
echo "⚡ Starting Slack bot..."
node index.js &
BOT_PID=$!
echo "   Bot PID: $BOT_PID"

echo ""
echo "✅ Both services running!"
echo "   Webhook Server: http://localhost:3001"
echo "   Slack Bot: Connected via Socket Mode"
echo ""
echo "To stop: kill $WEBHOOK_PID $BOT_PID"
echo "Or press Ctrl+C to stop this script (services continue in background)"

# Wait for user interrupt
wait
