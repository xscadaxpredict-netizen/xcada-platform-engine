module.exports = {
  apps: [
    {
      name: 'platform-engine',
      script: 'index.js',
      cwd: '/var/www/platform-engine/server',  // ← Change this to your server path on Linux
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000
      },
      // Log files on Linux server
      out_file: '/var/log/platform-engine/out.log',
      error_file: '/var/log/platform-engine/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      merge_logs: true
    }
  ]
};
