@echo off
REM Development startup script for Windows

echo.
echo Starting Dirmegle Development Environment
echo.

REM Check if Docker is installed
docker --version >nul 2>&1
if errorlevel 1 (
    echo Docker not found!
    echo.
    echo Please install Docker Desktop from: https://www.docker.com/products/docker-desktop/
    echo.
    echo Alternative: Use WSL2 with Redis
    echo   wsl sudo apt update ^&^& sudo apt install redis-server
    echo   wsl redis-server --daemonize yes
    exit /b 1
)

echo Docker found
echo.

REM Start Redis
echo Starting Redis...
docker compose -f docker-compose.dev.yml up -d

REM Wait for Redis
echo Waiting for Redis to be ready...
timeout /t 3 /nobreak >nul

REM Check if Redis is running
docker exec dirmegle-redis-dev redis-cli ping >nul 2>&1
if errorlevel 1 (
    echo Redis failed to start
    exit /b 1
)

echo Redis is running
echo    - Redis: redis://localhost:6379
echo    - Redis UI: http://localhost:8081
echo.
echo Development environment ready!
echo.
echo Now start your services in separate terminals:
echo   Terminal 1: cd packages\api ^&^& npm start
echo   Terminal 2: cd packages\signaling ^&^& npm start
echo   Terminal 3: cd packages\workers ^&^& npm start
echo   Terminal 4: cd packages\frontend ^&^& npm run dev
echo.
echo To stop Redis: docker compose -f docker-compose.dev.yml down
echo.
pause
