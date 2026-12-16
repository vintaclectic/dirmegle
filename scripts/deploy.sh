#!/usr/bin/env bash
# Ship origin/main to brain-srv and prove dirmegle.com serves it.
set -euo pipefail
HOST="${DIRMEGLE_HOST:-vinta@2.29.194.240}"
git fetch -q origin main
SHA=$(git rev-parse origin/main)
[ "$(git rev-parse HEAD)" = "$SHA" ] || { echo "HEAD is not origin/main: push first" >&2; exit 1; }
ssh "$HOST" bash -s "$SHA" <<'REMOTE'
set -euo pipefail
SHA=$1
export PATH=/home/vinta/.nvm/versions/node/v22.22.0/bin:$PATH
cd ~/dirmegle
[ -z "$(git status --porcelain)" ] || { echo "server checkout has local edits" >&2; exit 1; }
git fetch -q origin main && git merge -q --ff-only "$SHA"
W="-w @dirmegle/shared -w @dirmegle/api -w @dirmegle/signaling -w @dirmegle/testbot -w @dirmegle/frontend"
npm ci --no-audit --no-fund --include=dev $W >/dev/null
for p in shared api signaling testbot; do npm run -s build -w "@dirmegle/$p"; done
VITE_API_URL= VITE_SOCKET_URL= npm run -s build -w @dirmegle/frontend >/dev/null
echo "{\"commit\":\"$SHA\"}" > packages/frontend/dist/build.json
mkdir -p logs
pm2 startOrRestart ecosystem.config.cjs --update-env >/dev/null
pm2 save >/dev/null
REMOTE
for _ in $(seq 30); do
  LIVE=$(curl -sm 10 "https://dirmegle.com/build.json?$RANDOM" || true)
  [[ "$LIVE" == *"$SHA"* ]] && { echo "LIVE: dirmegle.com serves $SHA"; exit 0; }
  sleep 3
done
echo "NOT LIVE: got ${LIVE:0:200}" >&2; exit 1
