#!/bin/bash
# Development startup script

echo "🚀 Starting Dirmegle Development Environment"
echo ""

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo "❌ Docker not found!"
    echo ""
    echo "Please install Docker Desktop from: https://www.docker.com/products/docker-desktop/"
    echo ""
    echo "Alternative: Use WSL2 with Redis"
    echo "  sudo apt update && sudo apt install redis-server"
    echo "  redis-server --daemonize yes"
    exit 1
fi

echo "✅ Docker found"
echo ""

# Start Redis
echo "📦 Starting Redis..."
docker compose -f docker-compose.dev.yml up -d

# Wait for Redis
echo "⏳ Waiting for Redis to be ready..."
sleep 3

# Check if Redis is running
if docker exec dirmegle-redis-dev redis-cli ping > /dev/null 2>&1; then
    echo "✅ Redis is running"
    echo "   - Redis: redis://localhost:6379"
    echo "   - Redis UI: http://localhost:8081"
else
    echo "❌ Redis failed to start"
    exit 1
fi

echo ""
echo "🎉 Development environment ready!"
echo ""
echo "Now start your services:"
echo "  Terminal 1: cd packages/api && npm start"
echo "  Terminal 2: cd packages/signaling && npm start"
echo "  Terminal 3: cd packages/workers && npm start"
echo "  Terminal 4: cd packages/frontend && npm run dev"
echo ""
echo "To stop Redis: docker compose -f docker-compose.dev.yml down"
