FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY packages/signaling/package*.json ./packages/signaling/
COPY packages/shared/package*.json ./packages/shared/

RUN npm ci --workspace=packages/signaling --workspace=packages/shared

COPY packages/signaling ./packages/signaling
COPY packages/shared ./packages/shared

WORKDIR /app/packages/signaling
RUN npm run build

FROM node:20-alpine

WORKDIR /app

COPY --from=builder /app/packages/signaling/dist ./dist
COPY --from=builder /app/packages/signaling/package*.json ./
COPY --from=builder /app/node_modules ./node_modules

EXPOSE 4501

CMD ["node", "dist/index.js"]
