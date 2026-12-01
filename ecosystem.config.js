module.exports = {
  apps: [
    {
      name: 'pxc-portal',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 4100',
      max_memory_restart: '16G',
      //! clear the admin flag, an admin terminal passes it and pm2 then fails with spawn EACCES
      env: { NODE_ENV: 'production', __COMPAT_LAYER: '' }
    }
  ]
}
