FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY packages/workers/package*.json ./packages/workers/
COPY packages/shared/package*.json ./packages/shared/

RUN npm ci --workspace=packages/workers --workspace=packages/shared

COPY packages/workers ./packages/workers
COPY packages/shared ./packages/shared

WORKDIR /app/packages/workers
RUN npm run build

FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/packages/workers/dist ./dist
COPY --from=builder /app/packages/workers/package*.json ./
COPY --from=builder /app/node_modules ./node_modules

CMD ["node", "dist/index.js"]
