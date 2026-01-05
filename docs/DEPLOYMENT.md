# Dirmegle Deployment Documentation

## Overview

Dirmegle uses PM2 for process management in production environments.

## Prerequisites

- Node.js 18+
- Redis server
- PM2 (`npm install -g pm2`)

## Environment Variables

### API Server (packages/api/.env)
```env
PORT=4500
HOST=0.0.0.0
JWT_SECRET=your-secure-secret-key
NODE_ENV=production
REDIS_HOST=localhost
REDIS_PORT=6379
FRONTEND_URL=https://yourdomain.com
DATABASE_PATH=/path/to/dirmegle.db
```

### Signaling Server (packages/signaling/.env)
```env
PORT=4501
HOST=0.0.0.0
REDIS_HOST=localhost
REDIS_PORT=6379
NODE_ENV=production
```

### Frontend (packages/frontend/.env)
```env
VITE_API_URL=https://api.yourdomain.com
VITE_SOCKET_URL=https://socket.yourdomain.com
```

### Workers (packages/workers/.env)
```env
REDIS_HOST=localhost
REDIS_PORT=6379
DATABASE_PATH=/path/to/dirmegle.db
NODE_ENV=production
```

## PM2 Configuration

### ecosystem.config.cjs
```javascript
module.exports = {
  apps: [
    {
      name: 'dirmegle-api',
      script: 'dist/index.js',
      cwd: './packages/api',
      instances: 'max',
      exec_mode: 'cluster',
      env_production: {
        NODE_ENV: 'production',
        PORT: 4500
      }
    },
    {
      name: 'dirmegle-signaling',
      script: 'dist/index.js',
      cwd: './packages/signaling',
      instances: 1,
      env_production: {
        NODE_ENV: 'production',
        PORT: 4501
      }
    },
    {
      name: 'dirmegle-workers',
      script: 'dist/index.js',
      cwd: './packages/workers',
      instances: 2,
      env_production: {
        NODE_ENV: 'production'
      }
    }
  ]
};
```

## Deployment Steps

### 1. Build All Packages
```bash
npm run build
```

### 2. Start with PM2
```bash
pm2 start ecosystem.config.cjs --env production
```

### 3. Save PM2 Configuration
```bash
pm2 save
```

### 4. Enable Auto-Start
```bash
pm2 startup
```

## Nginx Configuration

```nginx
# API Server
server {
    listen 443 ssl http2;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://localhost:4500;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}

# Signaling Server (WebSocket)
server {
    listen 443 ssl http2;
    server_name socket.yourdomain.com;

    location / {
        proxy_pass http://localhost:4501;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
}

# Frontend (Static)
server {
    listen 443 ssl http2;
    server_name yourdomain.com;
    root /path/to/packages/frontend/dist;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## Monitoring

### PM2 Commands
```bash
pm2 status          # View all processes
pm2 logs            # View logs
pm2 monit           # Real-time monitoring
pm2 restart all     # Restart all processes
pm2 reload all      # Zero-downtime reload
```

### Health Check
```bash
curl http://localhost:4500/health
```

## Scaling

### Horizontal Scaling
- API: Use PM2 cluster mode (instances: 'max')
- Signaling: Single instance with sticky sessions
- Workers: Scale based on queue load

### Redis Cluster
For high traffic, consider Redis Cluster or Redis Sentinel.

## Backup

### Database Backup
```bash
# SQLite backup
cp /path/to/dirmegle.db /backup/dirmegle-$(date +%Y%m%d).db
```

### Scheduled Backup (Cron)
```bash
0 2 * * * /path/to/backup-script.sh
```
