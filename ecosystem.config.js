module.exports = {
  apps: [
    {
      name: 'pxc-portal',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 4100',
      max_memory_restart: '16G',
      env: { NODE_ENV: 'production' }
    }
  ]
}
