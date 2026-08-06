const BASE = '/mnt/c/Users/VINTA/Documents/Code/dirmegle';

module.exports = {
  apps: [
    {
      name: 'dirmegle-api',
      cwd: `${BASE}/packages/api`,
      script: 'dist/index.js',
      // SINGLE fork instance, deliberately. The API is backed by better-sqlite3
      // against one local file (packages/api/data/dirmegle.db). Under
      // instances:'max' pm2 forked 8 cluster workers; only one can bind :4500,
      // so the other 7 died on EADDRINUSE and pm2 respawned them forever
      // (27 restarts observed 2026-08-06). Even had they bound, 8 processes
      // sharing one SQLite file over the /mnt/c 9P bridge is a write-lock
      // disaster. One process owns the port and the DB.
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 4500
      },
      // watch is OFF in production: it made every rebuild restart the API
      // mid-request, dropping live users. Deploys restart explicitly.
      watch: false,
      max_memory_restart: '500M',
      error_file: `${BASE}/logs/api-error.log`,
      out_file: `${BASE}/logs/api-out.log`,
      merge_logs: true,
      time: true
    },
    {
      name: 'dirmegle-signaling',
      cwd: `${BASE}/packages/signaling`,
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 4501
      },
      watch: ['dist'],
      watch_delay: 1000,
      ignore_watch: ['node_modules', 'logs', '*.log'],
      max_memory_restart: '300M',
      error_file: `${BASE}/logs/signaling-error.log`,
      out_file: `${BASE}/logs/signaling-out.log`,
      merge_logs: true,
      time: true
    },
    {
      name: 'dirmegle-workers',
      cwd: `${BASE}/packages/workers`,
      script: 'dist/index.js',
      instances: 2,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production'
      },
      watch: ['dist'],
      watch_delay: 1000,
      ignore_watch: ['node_modules', 'logs', '*.log'],
      max_memory_restart: '400M',
      error_file: `${BASE}/logs/workers-error.log`,
      out_file: `${BASE}/logs/workers-out.log`,
      merge_logs: true,
      time: true
    },
    {
      name: 'dirmegle-frontend',
      cwd: `${BASE}/packages/frontend`,
      script: `${BASE}/node_modules/vite/bin/vite.js`,
      args: 'preview',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production'
      },
      watch: false,
      max_memory_restart: '200M',
      error_file: `${BASE}/logs/frontend-error.log`,
      out_file: `${BASE}/logs/frontend-out.log`,
      merge_logs: true,
      time: true
    },
    {
      // Demand-driven host bots: summoned only when a real user would
      // otherwise wait alone, retired once humans can pair with each other.
      // This is what keeps "logged in ⇒ always matched" true at low traffic.
      name: 'dirmegle-hostbots',
      cwd: `${BASE}/packages/testbot`,
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      env: {
        NODE_ENV: 'production',
        SIGNALING_URL: 'http://localhost:4501',
        API_URL: 'http://localhost:4500',
        BOT_MODE: 'host',
        HOST_GRACE_MS: '6000',
        HOST_MAX: '8'
      },
      watch: false,
      // Each host runs a WebRTC peer + canvas video source, so the ceiling
      // scales with HOST_MAX rather than the old single-bot footprint.
      max_memory_restart: '600M',
      error_file: `${BASE}/logs/testbot-error.log`,
      out_file: `${BASE}/logs/testbot-out.log`,
      merge_logs: true,
      time: true
    }
  ]
};
