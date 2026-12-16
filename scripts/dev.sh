#!/bin/bash

# Dirmegle Development Startup Script
# Starts all services in development mode

set -e

echo "🎮 Starting Dirmegle Development Environment..."
echo ""

# Check Redis
echo "📦 Checking Redis..."
if redis-cli ping > /dev/null 2>&1; then
    echo "✅ Redis is running"
else
    echo "❌ Redis is not running. Please start Redis first:"
    echo "   sudo service redis-server start"
    exit 1
fi

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "📥 Installing dependencies..."
    npm install
fi

# Build shared package first
echo "🔨 Building shared package..."
npm run -w @dirmegle/shared build

# Start all services
echo ""
echo "🚀 Starting all services..."
echo "   API Server:       http://localhost:4500"
echo "   Signaling Server: http://localhost:4501"
echo "   Frontend:         http://localhost:5173"
echo ""

# Run all services concurrently
npm run dev
