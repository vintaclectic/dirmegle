# Dirmegle Setup Guide

## Step-by-Step Installation

### 1. Install Docker Desktop

**Option A: Using winget (Recommended)**
```powershell
# Run PowerShell as Administrator
winget install Docker.DockerDesktop
```

**Option B: Manual Download**
https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe

**After Installation:**
- Restart your computer
- Wait for Docker Desktop to start (system tray icon)
- Verify: Open terminal and run `docker --version`

---

### 2. Test Dirmegle

```bash
cd C:\Users\VINTA\Documents\Code\Dirmegle

# Start Redis (first time)
.\start-dev.bat
```

This will:
- ✅ Start Redis in Docker
- ✅ Start Redis Web UI at http://localhost:8081
- ✅ Verify everything is working

**Then start your services:**

Open 4 separate terminals:

```bash
# Terminal 1 - API
cd packages\api
npm start

# Terminal 2 - Signaling
cd packages\signaling
npm start

# Terminal 3 - Workers
cd packages\workers
npm start

# Terminal 4 - Frontend
cd packages\frontend
npm run dev
```

**Access your app:**
- Frontend: http://localhost:5173
- API: http://localhost:4500
- Signaling: http://localhost:4501
- Redis UI: http://localhost:8081

---

### 3. Setup Autorun (Optional)

**Only after verifying everything works!**

```bash
# Enable autorun on Windows startup
.\setup-autorun.bat

# To disable later
.\remove-autorun.bat
```

This makes Redis start automatically when Windows boots.

---

## Troubleshooting

### Docker not starting?
```bash
# Check Docker status
docker ps

# Restart Docker Desktop
# Right-click Docker Desktop icon → Quit Docker Desktop
# Start Docker Desktop again
```

### Redis connection failed?
```bash
# Check if Redis is running
docker ps

# Restart Redis
docker compose -f docker-compose.dev.yml restart
```

### Port already in use?
```bash
# Check what's using the port
netstat -ano | findstr :6379
netstat -ano | findstr :4500

# Stop and restart
docker compose -f docker-compose.dev.yml down
docker compose -f docker-compose.dev.yml up -d
```

---

## Production Deployment

When ready to deploy:

```bash
# Build all services
docker compose build

# Start full stack
docker compose up -d

# Check logs
docker compose logs -f

# Stop everything
docker compose down
```

---

## Useful Commands

```bash
# View all running containers
docker ps

# View Redis logs
docker logs dirmegle-redis-dev -f

# Access Redis CLI
docker exec -it dirmegle-redis-dev redis-cli

# Stop all services
docker compose -f docker-compose.dev.yml down

# Clean up (removes data)
docker compose -f docker-compose.dev.yml down -v
```
