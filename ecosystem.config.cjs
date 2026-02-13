module.exports = {
  apps: [
    {
      name: 'dirmegle-api',
      cwd: './packages/api',
      script: 'dist/index.js',
      instances: 'max',
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production',
        PORT: 4500
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: 4500
      },
      watch: ['dist'],
      watch_delay: 1000,
      ignore_watch: ['node_modules', 'logs', '*.log'],
      max_memory_restart: '500M',
      error_file: '../../logs/api-error.log',
      out_file: '../../logs/api-out.log',
      merge_logs: true,
      time: true
    },
    {
      name: 'dirmegle-signaling',
      cwd: './packages/signaling',
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: 4501
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: 4501
      },
      watch: ['dist'],
      watch_delay: 1000,
      ignore_watch: ['node_modules', 'logs', '*.log'],
      max_memory_restart: '300M',
      error_file: '../../logs/signaling-error.log',
      out_file: '../../logs/signaling-out.log',
      merge_logs: true,
      time: true
    },
    {
      name: 'dirmegle-workers',
      cwd: './packages/workers',
      script: 'dist/index.js',
      instances: 2,
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production'
      },
      env_development: {
        NODE_ENV: 'development'
      },
      watch: ['dist'],
      watch_delay: 1000,
      ignore_watch: ['node_modules', 'logs', '*.log'],
      max_memory_restart: '400M',
      error_file: '../../logs/workers-error.log',
      out_file: '../../logs/workers-out.log',
      merge_logs: true,
      time: true
    },
    {
      name: 'dirmegle-frontend',
      cwd: './packages/frontend',
      script: 'node_modules/.bin/serve',
      args: '-s dist -l 4502',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production'
      },
      watch: ['dist'],
      watch_delay: 1000,
      ignore_watch: ['node_modules', 'logs', '*.log'],
      max_memory_restart: '200M',
      error_file: '../../logs/frontend-error.log',
      out_file: '../../logs/frontend-out.log',
      merge_logs: true,
      time: true
    },
    {
      name: 'dirmegle-testbot',
      cwd: './packages/testbot',
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      env: {
        NODE_ENV: 'production',
        SIGNALING_URL: 'http://localhost:4501',
        API_URL: 'http://localhost:4500',
        BOT_COUNT: '1'
      },
      watch: false,
      max_memory_restart: '100M',
      error_file: '../../logs/testbot-error.log',
      out_file: '../../logs/testbot-out.log',
      merge_logs: true,
      time: true
    }
  ]
};
