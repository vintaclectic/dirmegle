#!/bin/bash

# Dirmegle Production Build Script

set -e

echo "🔨 Building Dirmegle for Production..."
echo ""

# Install dependencies
echo "📥 Installing dependencies..."
npm install

# Build all packages
echo "🏗️  Building packages..."

echo "  → Building shared..."
npm run -w @dirmegle/shared build

echo "  → Building API..."
npm run -w @dirmegle/api build

echo "  → Building Signaling..."
npm run -w @dirmegle/signaling build

echo "  → Building Workers..."
npm run -w @dirmegle/workers build

echo "  → Building Frontend..."
npm run -w @dirmegle/frontend build

echo ""
echo "✅ Build complete!"
echo ""
echo "To start with PM2:"
echo "  pm2 start ecosystem.config.cjs"
echo ""
echo "To view logs:"
echo "  pm2 logs"
