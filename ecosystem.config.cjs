// Runs on brain-srv (Hetzner) from ~/dirmegle. Everything binds to loopback;
// the only way in is the Cloudflare tunnel. Secrets come from the root .env.
const path = require('path');
const BASE = __dirname;

const app = (name, pkg, extra) => ({
  name: `dirmegle-${name}`,
  cwd: path.join(BASE, 'packages', pkg),
  script: 'dist/index.js',
  // One process each: the API owns one SQLite file, and signaling keeps live
  // rooms and sockets in memory.
  instances: 1,
  exec_mode: 'fork',
  watch: false,
  out_file: `${BASE}/logs/${name}-out.log`,
  error_file: `${BASE}/logs/${name}-error.log`,
  merge_logs: true,
  time: true,
  ...extra,
});

module.exports = {
  apps: [
    app('api', 'api', {
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',
        PORT: 4500,
        MODERATION_ALERT_SCRIPT: '/home/vinta/.claude/council-loop/bin/emergency-alert.js',
      },
      max_memory_restart: '500M',
    }),
    app('signaling', 'signaling', {
      env: { NODE_ENV: 'production', HOST: '127.0.0.1', PORT: 4501, REDIS_DB: '2' },
      max_memory_restart: '300M',
    }),
    app('frontend', 'frontend', {
      script: path.join(BASE, 'node_modules/vite/bin/vite.js'),
      args: 'preview --host 127.0.0.1',
      env: { NODE_ENV: 'production' },
      max_memory_restart: '300M',
    }),
    // AI hosts: summoned only when a person has waited HOST_GRACE_MS alone.
    app('hostbots', 'testbot', {
      env: {
        NODE_ENV: 'production',
        SIGNALING_URL: 'http://127.0.0.1:4501',
        API_URL: 'http://127.0.0.1:4500',
        BOT_MODE: 'host',
        HOST_GRACE_MS: '6000',
        HOST_MAX: '3',
        HOST_AI_BASE_URL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
        HOST_AI_MODEL: 'gemini-flash-lite-latest',
        TTS_ENABLED: 'false', // no working voice service; hosts type
      },
      max_memory_restart: '600M',
    }),
    {
      name: 'dirmegle-tunnel',
      script: '/usr/local/bin/cloudflared',
      args: 'tunnel --config /home/vinta/.cloudflared/dirmegle.yml run',
      interpreter: 'none',
    },
    // packages/workers is not started: nothing puts jobs on its queues.
  ],
};
