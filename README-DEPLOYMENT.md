# Dirmegle - Deployment Guide

## Live site (since 2026-12-16)

dirmegle.com runs on brain-srv (Hetzner) in `~/dirmegle`, under pm2, behind the
`dirmegle-tunnel` Cloudflare tunnel. Nothing runs on the PC.

1. Commit and push to `main`.
2. `npm run test:safety` (reports, blocks, pauses, bans, forged logins).
3. `bash scripts/deploy.sh`. It builds on the server, restarts, and only
   succeeds once https://dirmegle.com/build.json shows your commit. A deploy
   drops calls in progress.

| Thing | Where |
|---|---|
| Secrets | `~/dirmegle/.env` and `packages/testbot/.env` on the server only |
| Data | `packages/api/data/dirmegle.db`, nightly copy in `~/db-backups/dirmegle` |
| Video relay | coturn, installed by `scripts/setup-turn.sh`. Every call uses it, because the site never shows people each other's IP address |
| Redis | database 2 (`REDIS_DB`), because the keys have no prefix |
| Reports | `bash scripts/moderation.sh` on the PC opens the report desk signed in |
| AI hosts | at most 3, named `AI_...`, `HOST_AI_*` in `ecosystem.config.cjs` |

Google and GitHub sign-in and payments are off until their keys are added to the
server's `.env`; the buttons stay hidden until then.


## Development Setup (Local)

### Option 1: Docker (Recommended for Long-term)

**Prerequisites:**
- Install [Docker Desktop for Windows](https://www.docker.com/products/docker-desktop/)

**Start Redis only:**
```bash
docker compose -f docker-compose.dev.yml up -d
```

Then run services normally:
```bash
# Terminal 1 - API
cd packages/api && npm start

# Terminal 2 - Signaling
cd packages/signaling && npm start

# Terminal 3 - Workers
cd packages/workers && npm start

# Terminal 4 - Frontend
cd packages/frontend && npm run dev
```

**Redis Web UI:** http://localhost:8081

### Option 2: WSL2 (Faster for Development)

```bash
# In WSL terminal
sudo apt update
sudo apt install redis-server
redis-server --daemonize yes

# Verify
redis-cli ping  # Should return PONG
```

## Production Deployment

### Full Stack with Docker Compose

**1. Set environment variables:**
```bash
cp .env.example .env
# Edit .env with production values
```

**2. Build and start all services:**
```bash
docker compose up -d --build
```

**3. Check status:**
```bash
docker compose ps
docker compose logs -f
```

### Cloud Deployment Options

#### AWS Deployment (Recommended for Scale)
```bash
# Use AWS ECS with Redis ElastiCache
- ECS Fargate for containers (auto-scaling)
- ElastiCache for Redis (managed, clustered)
- RDS PostgreSQL (when you outgrow SQLite)
- CloudFront + S3 for frontend
- Route53 for DNS
```

#### Cost-Effective Options
- **Render.com**: $7/month Redis, free web services
- **Railway.app**: $5/month per service
- **Fly.io**: $1.94/month Redis, free tier for apps

### Scaling Strategy

**Phase 1: Single Server (0-1k users)**
- Current setup works perfectly
- Use managed Redis (AWS ElastiCache $15/month)

**Phase 2: Horizontal Scale (1k-10k users)**
- Multiple API/Signaling instances behind load balancer
- Redis Cluster for sharding
- CDN for frontend assets

**Phase 3: Global Scale (10k+ users)**
- Regional deployments (US, EU, ASIA)
- Redis Cluster with geo-replication
- TURN servers for WebRTC (Twilio, Agora)
- PostgreSQL with read replicas

## Monitoring & Observability

**Add to docker-compose.yml:**
```yaml
  # Prometheus for metrics
  prometheus:
    image: prom/prometheus
    volumes:
      - ./prometheus.yml:/etc/prometheus/prometheus.yml
    ports:
      - "9090:9090"

  # Grafana for dashboards
  grafana:
    image: grafana/grafana
    ports:
      - "3000:3000"
```

## Cost Estimates (Monthly)

**Development:**
- Local: $0

**Production - Small (0-1k users):**
- Render: ~$20-30
- Railway: ~$25-35
- AWS: ~$40-60

**Production - Medium (1k-10k users):**
- AWS: $200-500
  - ECS Fargate: $100-200
  - ElastiCache: $50-100
  - RDS: $50-100
  - Data transfer: $50-100

**Production - Large (10k+ users):**
- AWS: $1000-3000+
- Consider enterprise Redis (Redis Cloud)
- Add CDN (CloudFlare, CloudFront)
