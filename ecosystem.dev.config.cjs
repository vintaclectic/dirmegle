const isWindows = process.platform === 'win32';

module.exports = {
  apps: [
    {
      name: 'dirmegle-api',
      cwd: './packages/api',
      script: isWindows ? 'npm.cmd' : 'npm',
      args: 'start',
      interpreter: 'none',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      watch: false,
      max_memory_restart: '500M',
      error_file: './logs/api-error.log',
      out_file: './logs/api-out.log',
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: 'development'
      }
    },
    {
      name: 'dirmegle-signaling',
      cwd: './packages/signaling',
      script: isWindows ? 'npm.cmd' : 'npm',
      args: 'start',
      interpreter: 'none',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      watch: false,
      max_memory_restart: '300M',
      error_file: './logs/signaling-error.log',
      out_file: './logs/signaling-out.log',
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: 'development'
      }
    },
    {
      name: 'dirmegle-workers',
      cwd: './packages/workers',
      script: isWindows ? 'npm.cmd' : 'npm',
      args: 'start',
      interpreter: 'none',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      watch: false,
      max_memory_restart: '400M',
      error_file: './logs/workers-error.log',
      out_file: './logs/workers-out.log',
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: 'development'
      }
    },
    {
      name: 'dirmegle-frontend',
      cwd: './packages/frontend',
      script: isWindows ? 'npm.cmd' : 'npm',
      args: 'run dev',
      interpreter: 'none',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      watch: false,
      max_memory_restart: '200M',
      error_file: './logs/frontend-error.log',
      out_file: './logs/frontend-out.log',
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: 'development'
      }
    },
    {
      name: 'dirmegle-charactoid',
      cwd: './packages/testbot',
      script: isWindows ? 'npm.cmd' : 'npm',
      args: 'run dev',
      interpreter: 'none',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      watch: false,
      max_memory_restart: '500M',
      error_file: './logs/charactoid-error.log',
      out_file: './logs/charactoid-out.log',
      merge_logs: true,
      time: true,
      env: {
        NODE_ENV: 'development',
        BOT_COUNT: '3',
        TTS_ENABLED: 'true',
        VIDEO_MODE: 'canvas'
      }
    }
  ]
};
