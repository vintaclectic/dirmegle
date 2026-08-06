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

### Charactoid Bots (packages/testbot/.env)
```env
SIGNALING_URL=http://localhost:4501
API_URL=http://localhost:4500
OPENAI_API_KEY=sk-...
BOT_COUNT=3
TTS_ENABLED=true
VIDEO_MODE=canvas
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
    },
    {
      name: 'dirmegle-charactoid',
      script: 'npm',
      args: 'run dev',
      cwd: './packages/testbot',
      instances: 1,
      env_production: {
        NODE_ENV: 'development',
        BOT_COUNT: 3,
        TTS_ENABLED: 'true',
        VIDEO_MODE: 'canvas'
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

# Frontend (Static + SEO optimized)
server {
    listen 443 ssl http2;
    server_name yourdomain.com;
    root /path/to/packages/frontend/dist;

    # Gzip compression (improves Core Web Vitals)
    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_min_length 256;
    gzip_types text/plain text/css text/xml text/javascript
               application/javascript application/json application/xml
               application/rss+xml application/atom+xml image/svg+xml font/woff2;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=self, microphone=self, geolocation=()" always;

    # Static assets - long cache with immutable
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot|webp|avif)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    # SEO files - serve directly
    location = /robots.txt { expires 1d; try_files $uri =404; }
    location = /sitemap.xml { expires 1d; add_header Content-Type "application/xml"; try_files $uri =404; }
    location = /manifest.json { expires 1d; try_files $uri =404; }
    location = /sw.js { expires -1; add_header Cache-Control "no-cache"; try_files $uri =404; }

    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
        location = /index.html {
            expires -1;
            add_header Cache-Control "no-cache, no-store, must-revalidate";
        }
    }
}
```

### SEO Infrastructure

The frontend Docker image (`packages/frontend/Dockerfile`) includes a production nginx config with:
- **Gzip compression** for all text-based assets
- **1-year immutable cache** for hashed static assets (JS, CSS, images, fonts)
- **No-cache for HTML** so crawlers always get fresh meta tags
- **Security headers** (X-Frame-Options, CSP, Referrer-Policy)
- **Direct serving** of `robots.txt`, `sitemap.xml`, `manifest.json`

### SEO Checklist for Deployment

- [ ] Verify `robots.txt` is accessible at `https://yourdomain.com/robots.txt`
- [ ] Verify `sitemap.xml` is accessible at `https://yourdomain.com/sitemap.xml`
- [ ] Submit sitemap to [Google Search Console](https://search.google.com/search-console)
- [ ] Submit sitemap to [Bing Webmaster Tools](https://www.bing.com/webmasters)
- [ ] Verify structured data with [Google Rich Results Test](https://search.google.com/test/rich-results)
- [ ] Test OpenGraph tags with [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/)
- [ ] Test Twitter Cards with [Twitter Card Validator](https://cards-dev.twitter.com/validator)
- [ ] Run [Google PageSpeed Insights](https://pagespeed.web.dev/) and aim for 90+ scores
- [ ] Update sitemap.xml URLs from `dirmegle.com` to your actual domain if different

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

---

## Troubleshooting

### The API is "online" in pm2 but nothing answers on :4500

Symptom: `pm2 list` shows `dirmegle-api` **online**, the process is holding
`data/dirmegle.db` open, but `curl localhost:4500/health` returns nothing and
`ss -ltn | grep 4500` shows no listener. Logs are **completely empty** — not
even the first startup line.

Since `v20260806-1300` this cannot happen silently: startup traces each step to
stderr, so the last line printed names the step that did not finish.

```bash
pm2 logs dirmegle-api --lines 20 --nostream --err | grep '\[boot\]'
# [boot] node=v22.22.0 NODE_ENV=production port=4500 env=/…/dirmegle/.env
# [boot] initializing database
# [boot] building server
# [boot] binding 0.0.0.0:4500
```

If the trace stops after `building server`, the logger transport is the cause:
`logger.transport` spawns a worker thread to load `pino-pretty`, and on this
repo's WSL 9P mount (`/mnt/c`) that worker can block forever. The logger is
constructed *before* the first log line, so the process wedges having printed
nothing. Pretty logs are therefore opt-in — set `PRETTY_LOGS=1` only for local
debugging, never in a service definition.

### `node dist/index.js` hangs, but pm2 runs the same code fine

Same root cause, reached a different way. pm2 injects `NODE_ENV=production`
(see `ecosystem.config.cjs`), but the root `.env` ships `NODE_ENV=development`,
and dotenv does not override a variable that is already set. So a bare
`node dist/index.js` used to take the pretty-logger path while pm2 did not —
identical code, opposite behaviour, depending only on how it was started.

The transport is no longer tied to `NODE_ENV`, so both paths now behave the
same. To run the API by hand next to a live pm2 instance, expect
`EADDRINUSE` — that is the pm2 process still serving, and the error now says so.

### A killed process leaves the SQLite WAL locked

If the API was killed with `SIGKILL`, stale `dirmegle.db-shm` / `dirmegle.db-wal`
files can remain and a fresh start blocks on the lock.

```bash
pm2 stop dirmegle-api
pkill -f "dirmegle/packages/api/dist/index.js"
sqlite3 packages/api/data/dirmegle.db "pragma wal_checkpoint(TRUNCATE);"
pm2 restart dirmegle-api --update-env
```

### Where the secrets actually live

The API loads **exactly one** env file: the **repo-root `.env`**, resolved
relative to `packages/api/src/env.ts` — *not* the working directory.
`packages/api/.env` is **never read**; real GitHub keys sat there unused for
months. That file is now `packages/api/.env.README` explaining the trap. Put
every secret in the root `.env`.
